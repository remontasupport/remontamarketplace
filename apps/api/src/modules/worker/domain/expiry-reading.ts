// document-expiry U1: which worker documents Claude reads an expiry date from, and what is done with the reading (D2:
// safe write + flag). Pure: the outbox handler (outbox/document-expiry-reader.ts) does the reading and the writing.
//
// D1: every document type that carries an expiry is read, identity documents included; types without one (birth
// certificate, utility bill, bank statement, police check (D3), contract, Code of Conduct, most trainings) are never sent.
import * as z from 'zod'

/** Compliance types whose document carries a printed expiry (COMPLIANCE_DOCUMENTS keys). */
const COMPLIANCE_TYPES_WITH_EXPIRY: ReadonlySet<string> = new Set([
  'identity-passport',
  'identity-drivers-license',
  'identity-medicare-card',
  'identity-working-rights',
  'driver-license-vehicle',
  'right-to-work',
  'working-with-children',
  'ndis-worker-screening',
  'worker-screening-check',
])

/** Service document types (service-requirements.ts) whose document carries an expiry or renewal date (D4). */
const SERVICE_TYPES_WITH_EXPIRY: ReadonlySet<string> = new Set([
  'first-aid-cpr',
  'ahpra-registration',
  'professional-association-membership',
  'professional-indemnity-insurance',
  'public-liability-insurance',
  'trade-licence',
])

/**
 * Is this document read? A known type by the lists above; a catalogue document (the generic compliance step, Other
 * Documents) by the catalogue's own `hasExpiration`.
 */
export function expiryReadable(type: string, kind: 'compliance' | 'service', catalogueHasExpiration?: boolean | null): boolean {
  const known = kind === 'compliance' ? COMPLIANCE_TYPES_WITH_EXPIRY : SERVICE_TYPES_WITH_EXPIRY
  return known.has(type) || catalogueHasExpiration === true
}

/** What the reader returns (Claude's structured output, checked). `expiryDate` is YYYY-MM-DD. */
export const expiryReadSchema = z.object({
  found: z.boolean(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  confidence: z.enum(['high', 'medium', 'low']),
  documentKind: z.string().max(120),
  note: z.string().max(300),
})
export type ExpiryRead = z.infer<typeof expiryReadSchema>

/**
 * The stored outcome (metadata.expiryExtraction.outcome):
 * WRITTEN       the date went into expiresAt (EXPIRY_EXTRACTION=apply)
 * WOULD_WRITE   the same, in `report` mode: nothing written
 * CONFIRMED     expiresAt was already set (the worker or an admin) and the reading agrees
 * FLAGGED       for an admin: see `reason`
 * NOT_FOUND     no expiry on the document
 * UNREADABLE    the file could not be read (too large, undecodable, rejected by the api)
 * REFUSED       Claude declined to read it
 * SKIPPED       not read (the daily cap)
 */
export type ExpiryOutcome = 'WRITTEN' | 'WOULD_WRITE' | 'CONFIRMED' | 'FLAGGED' | 'NOT_FOUND' | 'UNREADABLE' | 'REFUSED' | 'SKIPPED'
export type FlagReason = 'expired' | 'low-confidence' | 'differs' | 'implausible'

/** A date more than this many years ahead is not believed (a misread year). */
export const MAX_YEARS_AHEAD = 15

const isRealDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00.000Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export interface ExpiryDecision {
  outcome: ExpiryOutcome
  reason?: FlagReason
  /** The date to put in expiresAt (only when outcome is WRITTEN). */
  write?: Date
}

/**
 * D2: expiresAt is written only when it is empty, the reading is high confidence and the date is a real future date
 * within MAX_YEARS_AHEAD. A date already there (typed by the worker, set by an admin) is never overwritten: an equal
 * reading confirms it, a different one is flagged. Everything else is kept for an admin.
 */
export function decideExpiry(read: ExpiryRead, current: Date | null, now: Date, mode: 'report' | 'apply'): ExpiryDecision {
  if (!read.found || !read.expiryDate) return { outcome: 'NOT_FOUND' }
  if (!isRealDate(read.expiryDate)) return { outcome: 'FLAGGED', reason: 'implausible' }
  const date = new Date(`${read.expiryDate}T00:00:00.000Z`)
  if (current) return current.toISOString().slice(0, 10) === read.expiryDate ? { outcome: 'CONFIRMED' } : { outcome: 'FLAGGED', reason: 'differs' }
  const today = now.toISOString().slice(0, 10)
  if (read.expiryDate <= today) return { outcome: 'FLAGGED', reason: 'expired' }
  const limit = new Date(now)
  limit.setUTCFullYear(limit.getUTCFullYear() + MAX_YEARS_AHEAD)
  if (date > limit) return { outcome: 'FLAGGED', reason: 'implausible' }
  if (read.confidence !== 'high') return { outcome: 'FLAGGED', reason: 'low-confidence' }
  return mode === 'apply' ? { outcome: 'WRITTEN', write: date } : { outcome: 'WOULD_WRITE' }
}
