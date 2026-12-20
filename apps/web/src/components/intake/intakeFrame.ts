// client-intake U3: the intake form is the app's /get-started page, shown in a modal here. Which app, and what it may
// tell us. The app's own side: apps/app/src/features/intake/embed.ts (the messages) and src/config/intakeFrame.ts
// (frame-ancestors: only this site, in production).

/** The app that serves the form. NEXT_PUBLIC_INTAKE_APP_URL overrides it (local development: http://localhost:3000). */
export const INTAKE_APP_ORIGIN = new URL(process.env.NEXT_PUBLIC_INTAKE_APP_URL || 'https://app.remontaservices.com.au').origin

export const INTAKE_FRAME_URL = `${INTAKE_APP_ORIGIN}/get-started?embed=1`

/** Where a "Find support" link goes without JavaScript, or opened in a new tab. */
export const FIND_SUPPORT_PATH = '/find-support'

/** Where a plain click on "Find support" goes: the Get in Touch page, with the intake modal opening once it shows. */
export const INTAKE_MODAL_PAGE = '/contact'

export type IntakeFrameMessage = { type: 'remonta-intake:height'; height: number } | { type: 'remonta-intake:done' } | { type: 'remonta-intake:close' }

/** A message from the intake frame, or null for anything else (another origin, another shape). */
export function intakeMessage(event: Pick<MessageEvent, 'origin' | 'data'>): IntakeFrameMessage | null {
  if (event.origin !== INTAKE_APP_ORIGIN) return null
  const d = event.data as { type?: unknown; height?: unknown } | null
  if (d?.type === 'remonta-intake:done') return { type: 'remonta-intake:done' }
  if (d?.type === 'remonta-intake:close') return { type: 'remonta-intake:close' }
  if (d?.type === 'remonta-intake:height' && typeof d.height === 'number' && Number.isFinite(d.height) && d.height > 0) {
    return { type: 'remonta-intake:height', height: Math.min(Math.ceil(d.height), 10_000) }
  }
  return null
}
