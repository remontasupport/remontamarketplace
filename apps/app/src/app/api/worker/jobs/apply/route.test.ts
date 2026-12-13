// The dashboard Apply (apply-profile-image, 2026-12-13): the application is saved, then the server sends the n8n
// webhook with the worker's details and the JPEG of the profile they saw. Neither the image nor n8n can fail it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getServerSession = vi.fn();
const jobFind = vi.fn();
const upsert = vi.fn();
const profileFind = vi.fn();
const pending: Promise<unknown>[] = [];

vi.mock("next-auth", () => ({ getServerSession: (...a: unknown[]) => getServerSession(...a) }));
vi.mock("@/lib/auth.config", () => ({ authOptions: {} }));
vi.mock("@/lib/auth-prisma", () => ({
  authPrisma: {
    job: { findUnique: (...a: unknown[]) => jobFind(...a) },
    jobApplication: { upsert: (...a: unknown[]) => upsert(...a) },
    workerProfile: { findUnique: (...a: unknown[]) => profileFind(...a) },
  },
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<unknown>) => { pending.push(task()); },
}));

const { POST } = await import("./route");
const { MAX_PROFILE_IMAGE_BYTES } = await import("@/lib/profileImage");

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const WEBHOOK = "https://n8n.example/webhook/apply";
const fetchMock = vi.fn();

function multipart(fields: Record<string, string | Blob>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  // @ts-expect-error -- NextRequest is only read for headers/body here
  return POST(new Request("http://x/api/worker/jobs/apply", { method: "POST", body: form }));
}
const settle = async () => { await Promise.all(pending.splice(0)); };
const sentForm = () => fetchMock.mock.calls[0]?.[1]?.body as FormData;

describe("POST /api/worker/jobs/apply", () => {
  beforeEach(() => {
    getServerSession.mockResolvedValue({ user: { id: "u1", email: "w@example.com", role: "WORKER" } });
    jobFind.mockResolvedValue({ id: "j1", active: true, zohoId: "z1" });
    upsert.mockResolvedValue({ id: "a1" });
    profileFind.mockResolvedValue({ firstName: "Ann", lastName: "Lee", mobile: "0400000000" });
    fetchMock.mockReset().mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("N8N_JOB_APPLY_WEBHOOK_URL", WEBHOOK);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("saves the application, then sends n8n the worker's details and the JPEG as a file", async () => {
    const res = await multipart({ jobId: "j1", profileImage: new Blob([JPEG], { type: "image/jpeg" }) });
    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledOnce();
    await settle();
    expect(fetchMock).toHaveBeenCalledWith(WEBHOOK, expect.objectContaining({ method: "POST" }));
    const form = sentForm();
    expect(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"))).toEqual({
      fullName: "Ann Lee", email: "w@example.com", mobile: "0400000000", userId: "u1", zohoId: "z1",
    });
    const file = form.get("profileImage") as File;
    expect(file.type).toBe("image/jpeg");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(JPEG);
  });

  it("without an image (capture failed in the browser) still applies and sends the details", async () => {
    expect((await multipart({ jobId: "j1" })).status).toBe(200);
    await settle();
    expect(sentForm().get("profileImage")).toBeNull();
    expect(sentForm().get("zohoId")).toBe("z1");
  });

  it.each([
    ["not a JPEG type", new Blob([JPEG], { type: "image/png" })],
    ["a JPEG type without the JPEG signature", new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/jpeg" })],
    ["over the size limit", new Blob([JPEG, new Uint8Array(MAX_PROFILE_IMAGE_BYTES)], { type: "image/jpeg" })],
  ])("an image %s is left out; the application and the webhook go ahead", async (_, image) => {
    expect((await multipart({ jobId: "j1", profileImage: image })).status).toBe(200);
    await settle();
    expect(sentForm().get("profileImage")).toBeNull();
  });

  it("a failing n8n does not fail the application, and is logged", async () => {
    fetchMock.mockResolvedValue(new Response("down", { status: 500 }));
    expect((await multipart({ jobId: "j1" })).status).toBe(200);
    await settle();
    expect(console.error).toHaveBeenCalledWith("[Job apply] webhook failed", expect.objectContaining({ jobId: "j1", userId: "u1" }));
  });

  it("without the webhook URL, applies and logs", async () => {
    vi.stubEnv("N8N_JOB_APPLY_WEBHOOK_URL", "");
    expect((await multipart({ jobId: "j1" })).status).toBe(200);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it("a JSON apply (a page loaded before this release, which posts the webhook itself) sends no webhook", async () => {
    // @ts-expect-error -- see multipart()
    const res = await POST(new Request("http://x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: "j1" }) }));
    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledOnce();
    expect(pending).toHaveLength(0);
  });

  it("refuses a signed-out caller and a non-worker; an inactive job sends nothing", async () => {
    getServerSession.mockResolvedValueOnce(null);
    expect((await multipart({ jobId: "j1" })).status).toBe(401);
    getServerSession.mockResolvedValueOnce({ user: { id: "u2", role: "ADMIN" } });
    expect((await multipart({ jobId: "j1" })).status).toBe(403);
    jobFind.mockResolvedValueOnce({ id: "j1", active: false, zohoId: "z1" });
    expect((await multipart({ jobId: "j1" })).status).toBe(410);
    expect(upsert).not.toHaveBeenCalled();
    expect(pending).toHaveLength(0);
  });
});
