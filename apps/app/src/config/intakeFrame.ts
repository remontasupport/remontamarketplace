// client-intake U2: who may show /get-started in a frame (the marketing site's modal). Plain data with no imports:
// next.config.ts turns it into a Content-Security-Policy header; src/config/intakeFrame.test.ts pins it.

/** The marketing site's origins. */
export const MARKETING_ORIGINS = ['https://www.remontaservices.com.au', 'https://remontaservices.com.au'] as const

/**
 * `frame-ancestors` for the intake pages. Production: the app itself and the marketing site only. Every other build
 * (a Vercel preview, local development) also admits Vercel previews and localhost, so the marketing site's preview can
 * show the app's preview.
 */
export function intakeFrameAncestors(vercelEnv: string | undefined): string {
  const sources = ["'self'", ...MARKETING_ORIGINS]
  if (vercelEnv !== 'production') sources.push('https://*.vercel.app', 'http://localhost:*')
  return `frame-ancestors ${sources.join(' ')}`
}
