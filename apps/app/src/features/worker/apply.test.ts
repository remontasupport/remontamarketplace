// The dashboard Apply on apps/api (apply-profile-image U2): the image staged then the application; a busy api retried
// after its Retry-After until the deadline; the image never stops the application; the words for each refusal.
// The browser transport is stubbed and the clock is a fake one (no real waits).
import { beforeEach, describe, expect, it, vi } from "vitest";

const upload = vi.fn(async () => undefined);
vi.mock("@/features/forms/adapters/xhrUploader", () => ({ xhrUploader: { upload: (...a: unknown[]) => (upload as (...b: unknown[]) => Promise<void>)(...a) } }));

import type { WorkerApi } from "./api";
import { APPLY_DEADLINE_MS, APPLY_MESSAGES, applyForJob, busyWaitMs, type ApplyClock } from "./apply";

const UPLOAD_ID = "6f1c1a52-5d38-4a3c-9c55-2a1b9b8c7d10";
const ticket = { kind: "ok", body: { uploadId: UPLOAD_ID, upload: { url: "https://b", method: "POST", fields: {}, fileField: "file" }, expiresAt: "2026-12-13T00:00:00.000Z" } } as const;
const JPEG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1])], { type: "image/jpeg" });
const saved = (imageAttached: boolean) => ({ kind: "ok", body: { applicationId: "app1", status: "PENDING", imageAttached } }) as const;
const busy = { kind: "unavailable", retryAfterSeconds: 2 } as const;

function fakeClock(): ApplyClock & { waits: number[] } {
  let t = 0;
  const waits: number[] = [];
  return { waits, now: () => t, sleep: async (ms) => void (waits.push(ms), (t += ms)), random: () => 0.5 };
}

function api(over: Partial<WorkerApi>): WorkerApi {
  return { createServiceDocumentTicket: vi.fn(async () => ticket), applyForJob: vi.fn(async () => saved(true)), ...over } as unknown as WorkerApi;
}

beforeEach(() => {
  upload.mockReset();
  upload.mockResolvedValue(undefined);
});

describe("applyForJob", () => {
  it("stages the image by the document ticket, then applies with its upload id", async () => {
    const a = api({});
    expect(await applyForJob("job1", JPEG, { api: a, clock: fakeClock() })).toEqual({ ok: true, imageAttached: true });
    expect(a.createServiceDocumentTicket).toHaveBeenCalledWith({ contentType: "image/jpeg", sizeBytes: JPEG.size });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(a.applyForJob).toHaveBeenCalledWith("job1", { imageUploadId: UPLOAD_ID });
  });

  it("applies without an image when none could be made", async () => {
    const a = api({ applyForJob: vi.fn(async () => saved(false)) });
    expect(await applyForJob("job1", null, { api: a, clock: fakeClock() })).toEqual({ ok: true, imageAttached: false });
    expect(a.createServiceDocumentTicket).not.toHaveBeenCalled();
    expect(a.applyForJob).toHaveBeenCalledWith("job1", {});
  });

  it("applies without the image when its upload fails, or its ticket is refused", async () => {
    upload.mockRejectedValueOnce(new Error("network"));
    const a = api({});
    expect((await applyForJob("job1", JPEG, { api: a, clock: fakeClock() })).ok).toBe(true);
    expect(a.applyForJob).toHaveBeenCalledWith("job1", {});

    const b = api({ createServiceDocumentTicket: vi.fn(async () => ({ kind: "rateLimited", retryAfterSeconds: 30 }) as const) });
    expect((await applyForJob("job1", JPEG, { api: b, clock: fakeClock() })).ok).toBe(true);
    expect(b.applyForJob).toHaveBeenCalledWith("job1", {});
  });

  it("retries a busy api after its Retry-After plus jitter, and is saved", async () => {
    const answers = [busy, busy, saved(true)];
    const a = api({ applyForJob: vi.fn(async () => answers.shift()!) });
    const clock = fakeClock();
    expect(await applyForJob("job1", null, { api: a, clock })).toEqual({ ok: true, imageAttached: true });
    expect(a.applyForJob).toHaveBeenCalledTimes(3);
    expect(clock.waits).toEqual([3000, 3000]); // 2 s + half of the 2 s jitter
  });

  it("retries a busy ticket too, so the image survives a burst", async () => {
    const answers = [busy, ticket];
    const a = api({ createServiceDocumentTicket: vi.fn(async () => answers.shift()!) });
    await applyForJob("job1", JPEG, { api: a, clock: fakeClock() });
    expect(a.createServiceDocumentTicket).toHaveBeenCalledTimes(2);
    expect(a.applyForJob).toHaveBeenCalledWith("job1", { imageUploadId: UPLOAD_ID });
  });

  it("gives up at the deadline with the busy message", async () => {
    const a = api({ applyForJob: vi.fn(async () => busy) });
    const clock = fakeClock();
    expect(await applyForJob("job1", null, { api: a, clock })).toEqual({ ok: false, message: APPLY_MESSAGES.busy });
    expect(clock.now()).toBeLessThanOrEqual(APPLY_DEADLINE_MS);
    expect((a.applyForJob as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(20);
  });

  it("never retries a refusal, and says why", async () => {
    const cases = [
      [{ kind: "failed", status: 404 }, APPLY_MESSAGES.gone],
      [{ kind: "failed", status: 409 }, APPLY_MESSAGES.closed],
      [{ kind: "rateLimited", retryAfterSeconds: 600 }, APPLY_MESSAGES.limit],
      [{ kind: "forbidden" }, APPLY_MESSAGES.impersonating],
      [{ kind: "unauthenticated" }, APPLY_MESSAGES.session],
      [{ kind: "failed", status: 400, fields: { imageUploadId: ["Bad id."] } }, "Bad id."],
      [{ kind: "failed", status: 500 }, APPLY_MESSAGES.failed],
    ] as const;
    for (const [answer, message] of cases) {
      const a = api({ applyForJob: vi.fn(async () => answer as never) });
      expect(await applyForJob("job1", null, { api: a, clock: fakeClock() })).toEqual({ ok: false, message });
      expect(a.applyForJob).toHaveBeenCalledTimes(1);
    }
  });

  it("no answer at all (offline): retried, then the connection message", async () => {
    const a = api({ applyForJob: vi.fn(async () => ({ kind: "unavailable" }) as const) });
    expect(await applyForJob("job1", null, { api: a, clock: fakeClock() })).toEqual({ ok: false, message: APPLY_MESSAGES.unavailable });
  });
});

describe("busyWaitMs", () => {
  it("is the Retry-After (1 s when absent, at most 30) plus up to 2 s", () => {
    expect(busyWaitMs(2, 0)).toBe(2000);
    expect(busyWaitMs(2, 1)).toBe(4000);
    expect(busyWaitMs(undefined, 0)).toBe(1000);
    expect(busyWaitMs(600, 0)).toBe(30_000);
  });
});
