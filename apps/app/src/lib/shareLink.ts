// The short share link, /p/<first name>-<last initial>-<shareCode> (share-profile-resume U4, 2026-12-17). Only the code
// opens a profile: worker_profiles."shareCode", 14 random hex digits the database makes. The name is for the reader, so
// a link still opens after the worker changes theirs. n8n builds the same link for Zoho.

export interface ShareLinkWorker { firstName: string; lastName: string; shareCode: string }

const words = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** "/p/clent-b-8f3a91c07be24d" */
export function sharePath(worker: ShareLinkWorker): string {
  return `/p/${[words(worker.firstName), words(worker.lastName).charAt(0), worker.shareCode].filter(Boolean).join("-")}`;
}

/** The code at the end of a short link's last part; null when it has none. */
export function shareCodeOf(slug: string): string | null {
  return /(?:^|-)([0-9a-f]{14})$/.exec(slug.toLowerCase())?.[1] ?? null;
}
