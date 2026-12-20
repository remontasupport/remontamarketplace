// client-intake U2: the intake runs inside a modal on the marketing site (an iframe of /get-started?embed=1).
// The page tells the modal its height and when it is done; the modal (apps/web, U3) checks that a message comes from
// this app's origin. The messages carry no personal data, so they are posted to any parent ("*").

export const EMBED_PARAM = "embed";
export const isEmbedded = (params: { get(name: string): string | null }) => params.get(EMBED_PARAM) === "1";
export const withEmbed = (path: string, embedded: boolean) => (embedded ? `${path}${path.includes("?") ? "&" : "?"}${EMBED_PARAM}=1` : path);

/** `close`: Escape pressed inside the frame (the parent page never sees those keys). */
export type IntakeFrameMessage = { type: "remonta-intake:height"; height: number } | { type: "remonta-intake:done" } | { type: "remonta-intake:close" };

export function postToParent(message: IntakeFrameMessage): void {
  if (typeof window === "undefined" || window.parent === window) return;
  window.parent.postMessage(message, "*");
}
