// A shared job link: `?apply=<job>` opens that job's Apply modal on the worker dashboard.
//
// The value is either the jobs row's id (a uuid) or the job's Zoho id (digits, or FAKE- for seeded rows), so a link
// can be built from either side: the app's own job list or the Zoho record n8n works from. The two never collide.
//
// The parameter is carried through login and the worker sign-up (login -> sign-up -> success -> login -> dashboard),
// so a worker without an account still lands on the job after registering.

export const APPLY_PARAM = "apply";

/** True when `applyId` names this job, by its id or its Zoho id. */
export function isApplyJob(job: { id: string; zohoId: string }, applyId: string): boolean {
  return job.id === applyId || job.zohoId === applyId;
}

/** `path` with `?apply=<applyId>` added (or `&apply=` when it has a query already); `path` unchanged without an id. */
export function withApply(path: string, applyId: string | null | undefined): string {
  if (!applyId) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${APPLY_PARAM}=${encodeURIComponent(applyId)}`;
}
