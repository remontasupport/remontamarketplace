// The dashboard Apply on apps/api (apply-profile-image U2): the profile image staged by the document ticket, then the
// application. No React here. Under a burst the api answers "busy" (503 + Retry-After, its load shedding); each call
// waits that long plus a random part and tries again, so a thousand workers pressing Apply together are all saved
// within the minute rather than refused (staging run 2, 2026-12-13: 1,000/1,000, the last at 24.5 s).
// The image never stops an application (D7): any problem with it and the application goes without it.
import type { ApiOutcome } from "@/lib/api/outcome";
import { workerApi, type WorkerApi } from "./api";
import { stageDocument } from "./services";

export const APPLY_MESSAGES = {
  busy: "We're very busy right now and couldn't send your application. Please try again in a minute.",
  unavailable: "We couldn't send your application right now. Please check your connection and try again.",
  gone: "This job is no longer available.",
  closed: "This job is no longer accepting applications.",
  limit: "You've sent a lot of applications in the last hour. Please try again later.",
  impersonating: "Applying isn't available while you are viewing as this worker.",
  session: "Your session has ended. Please sign in again.",
  failed: "Something went wrong sending your application. Please try again.",
} as const;

export interface ApplyClock {
  now(): number;
  sleep(ms: number): Promise<void>;
  /** 0..1 */
  random(): number;
}
const realClock: ApplyClock = { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)), random: Math.random };

/** How long the whole Apply may take: the image's retries stop earlier, so the application keeps most of it. */
export const APPLY_DEADLINE_MS = 75_000;
export const IMAGE_DEADLINE_MS = 20_000;

/** The wait before trying a busy call again: the api's Retry-After (1 s when absent, at most 30) plus up to 2 s. */
export function busyWaitMs(retryAfterSeconds: number | undefined, random01: number): number {
  const s = retryAfterSeconds !== undefined && retryAfterSeconds > 0 ? Math.min(retryAfterSeconds, 30) : 1;
  return s * 1000 + Math.round(random01 * 2000);
}

/** The call again while the api answers busy (503) or not at all, until the deadline; any other answer at once. */
export async function retryWhileBusy<T>(call: () => Promise<ApiOutcome<T>>, deadline: number, clock: ApplyClock): Promise<ApiOutcome<T>> {
  for (;;) {
    const r = await call();
    if (r.kind !== "unavailable") return r;
    const wait = busyWaitMs(r.retryAfterSeconds, clock.random());
    if (clock.now() + wait > deadline) return r;
    await clock.sleep(wait);
  }
}

export function applyMessageOf(r: Exclude<ApiOutcome<unknown>, { kind: "ok" }>, busy: boolean): string {
  switch (r.kind) {
    case "unavailable":
      return busy ? APPLY_MESSAGES.busy : APPLY_MESSAGES.unavailable;
    case "rateLimited":
      return APPLY_MESSAGES.limit;
    case "forbidden":
      return APPLY_MESSAGES.impersonating;
    case "unauthenticated":
      return APPLY_MESSAGES.session;
    case "failed":
      if (r.status === 404) return APPLY_MESSAGES.gone;
      if (r.status === 409) return APPLY_MESSAGES.closed;
      return Object.values(r.fields ?? {})[0]?.[0] ?? APPLY_MESSAGES.failed;
  }
}

/** The image as a staged upload's id, or undefined: tried once, its ticket retried while the api is busy. */
async function stageImage(image: Blob, api: WorkerApi, deadline: number, clock: ApplyClock): Promise<string | undefined> {
  try {
    const patient: WorkerApi = { ...api, createServiceDocumentTicket: (body) => retryWhileBusy(() => api.createServiceDocumentTicket(body), deadline, clock) };
    const staged = await stageDocument(new File([image], "profile.jpg", { type: "image/jpeg" }), { api: patient });
    if (staged.ok) return staged.uploadId;
    console.warn("[Apply] profile image not uploaded; applying without it:", staged.message);
  } catch (error) {
    console.warn("[Apply] profile image not uploaded; applying without it", error);
  }
  return undefined;
}

/** One application, the whole way. `image`: the profile JPEG, or null when it could not be made. */
export async function applyForJob(
  jobId: string,
  image: Blob | null,
  opts: { api?: WorkerApi; clock?: ApplyClock } = {},
): Promise<{ ok: true; imageAttached: boolean } | { ok: false; message: string }> {
  const api = opts.api ?? workerApi;
  const clock = opts.clock ?? realClock;
  const started = clock.now();
  const imageUploadId = image ? await stageImage(image, api, started + IMAGE_DEADLINE_MS, clock) : undefined;
  let busy = false;
  const r = await retryWhileBusy(
    async () => {
      const answer = await api.applyForJob(jobId, imageUploadId ? { imageUploadId } : {});
      if (answer.kind === "unavailable" && answer.retryAfterSeconds !== undefined) busy = true;
      return answer;
    },
    started + APPLY_DEADLINE_MS,
    clock,
  );
  return r.kind === "ok" ? { ok: true, imageAttached: r.body.imageAttached } : { ok: false, message: applyMessageOf(r, busy) };
}
