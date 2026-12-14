// document-expiry U1: after a worker's document that carries an expiry is recorded (DocumentRecorded), Claude reads the
// date and the outcome is stored on the row (metadata.expiryExtraction); expiresAt is written only as decideExpiry
// allows (D2: safe write + flag) and only with EXPIRY_EXTRACTION=apply. The worker's upload never waits for this.
//
// Runs on its own dispatcher (main.ts): a reading takes seconds, longer than the main dispatcher's 15 s handler
// timeout allows for, and the batch size there is the number of readings in flight per instance.
import type { FastifyBaseLogger } from 'fastify'
import { PermanentFailure } from '../../../platform/errors'
import type { OutboxEvent, OutboxHandler } from '../../../platform/outbox/outbox'
import type { Db, Prisma } from '../../../platform/persistence/db'
import { isNotFound } from '../../registration/adapters/gcs-photo-store'
import type { PhotoStore } from '../../registration/adapters/photo-store'
import type { ExpiryReader, ReadableFile } from '../adapters/expiry-reader'
import { documentRecordedPayload } from '../domain/events'
import { decideExpiry, type ExpiryDecision, type ExpiryRead } from '../domain/expiry-reading'

export type ExpiryExtractionMode = 'off' | 'report' | 'apply'

/** A PDF above this is not sent (Claude's request limit is 32 MB, and base64 adds a third). */
export const MAX_PDF_BYTES = 20 * 1024 * 1024
/** Images are sent as JPEG with this longest edge: enough to read a date, and Claude scales larger ones down anyway. */
export const IMAGE_MAX_EDGE = 2000

export interface ExpiryExtraction {
  uploadId: string
  outcome: ExpiryDecision['outcome']
  reason?: string
  /** The date read (YYYY-MM-DD), whatever was done with it. */
  date?: string | null
  confidence?: ExpiryRead['confidence']
  documentKind?: string
  note?: string
  model?: string
  mode: 'report' | 'apply'
  readAt: string
}

export interface DocumentExpiryReaderDeps {
  db: Db
  bucket: PhotoStore
  /** Absent: mode must be `off` (config enforces it). */
  reader: ExpiryReader | undefined
  mode: ExpiryExtractionMode
  /** Readings per instance per UTC day; the rest are stored as SKIPPED (the backfill can read them later). */
  dailyCap: number
  log: FastifyBaseLogger
  now?: () => Date
}

const metaOf = (m: Prisma.JsonValue | null | undefined): Record<string, unknown> => (m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {})

/** The file as the reader takes it: a PDF as it is, an image turned upright into a JPEG; null when it cannot be sent. */
export async function readableFileOf(bytes: Buffer, contentType: string): Promise<ReadableFile | { unreadable: string }> {
  if (contentType === 'application/pdf') return bytes.byteLength > MAX_PDF_BYTES ? { unreadable: 'too-large' } : { bytes, type: 'application/pdf' }
  try {
    const sharp = (await import('sharp')).default
    const jpeg = await sharp(bytes, { failOn: 'error' })
      .rotate()
      .resize({ width: IMAGE_MAX_EDGE, height: IMAGE_MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .toColorspace('srgb')
      .jpeg({ quality: 85 })
      .toBuffer()
    return { bytes: jpeg, type: 'image/jpeg' }
  } catch {
    // HEIC from an iPhone where this build of the image library cannot decode it, or a damaged file.
    return { unreadable: 'undecodable' }
  }
}

/** Per-instance count of readings in the current UTC day. */
class DailyCount {
  private day = ''
  private n = 0
  take(now: Date, cap: number): boolean {
    const d = now.toISOString().slice(0, 10)
    if (d !== this.day) {
      this.day = d
      this.n = 0
    }
    if (this.n >= cap) return false
    this.n += 1
    return true
  }
}

/**
 * Stores the outcome on the row, and the date when there is one to write -- in one statement, and only while the row
 * still holds this upload and expiresAt is still empty (a re-upload or an admin's date in the meantime wins).
 */
async function store(db: Db, requirementId: string, extraction: ExpiryExtraction, write: Date | undefined, now: Date): Promise<boolean> {
  const at = write ?? null
  const rows = await db.$queryRaw<{ written: boolean }[]>`
    UPDATE verification_requirements
       SET metadata = jsonb_set(COALESCE(metadata, '{}'::jsonb), '{expiryExtraction}', ${JSON.stringify(extraction)}::jsonb),
           "expiresAt" = CASE WHEN ${at}::timestamp IS NOT NULL AND "expiresAt" IS NULL THEN ${at}::timestamp ELSE "expiresAt" END,
           "updatedAt" = CASE WHEN ${at}::timestamp IS NOT NULL AND "expiresAt" IS NULL THEN ${now}::timestamp ELSE "updatedAt" END
     WHERE id = ${requirementId} AND metadata->>'uploadId' = ${extraction.uploadId}
    RETURNING ("expiresAt" IS NOT DISTINCT FROM ${at}::timestamp) AS written`
  return rows.length > 0 && (at === null || rows[0]!.written)
}

export function documentExpiryReaderHandler(deps: DocumentExpiryReaderDeps): OutboxHandler {
  const count = new DailyCount()
  const clock = deps.now ?? (() => new Date())
  return async (event: OutboxEvent, signal: AbortSignal) => {
    const p = documentRecordedPayload.safeParse(event.payload)
    if (!p.success) throw new PermanentFailure(`${event.type} ${event.id}: malformed payload`)
    const { requirementId, uploadId } = p.data
    if (deps.mode === 'off' || !deps.reader) {
      deps.log.info({ eventId: event.id, requirementId }, 'expiry extraction off: not read')
      return
    }
    const mode = deps.mode
    const row = await deps.db.verificationRequirement.findUnique({ where: { id: requirementId }, select: { id: true, requirementName: true, expiresAt: true, metadata: true } })
    const meta = metaOf(row?.metadata)
    // Deleted, or another file replaced this upload: that file has its own event.
    if (!row || meta.uploadId !== uploadId) return
    // Idempotent: an event delivered twice is read once.
    if (metaOf(meta.expiryExtraction as Prisma.JsonValue).uploadId === uploadId) return
    const base = { uploadId, mode, readAt: clock().toISOString() }
    const log = (extraction: ExpiryExtraction, written: boolean) =>
      deps.log.info({ eventId: event.id, requirementId, outcome: extraction.outcome, reason: extraction.reason, confidence: extraction.confidence, written }, 'document-expiry')

    if (!count.take(clock(), deps.dailyCap)) {
      const e: ExpiryExtraction = { ...base, outcome: 'SKIPPED', reason: 'daily-cap' }
      log(e, await store(deps.db, requirementId, e, undefined, clock()))
      return
    }
    const key = meta.storageKey
    const contentType = meta.contentType
    if (typeof key !== 'string' || typeof contentType !== 'string') {
      // A legacy row (a Vercel Blob URL, no bucket key): the backfill's business, not a new upload's.
      const e: ExpiryExtraction = { ...base, outcome: 'UNREADABLE', reason: 'no-file' }
      log(e, await store(deps.db, requirementId, e, undefined, clock()))
      return
    }
    let bytes: Buffer
    try {
      bytes = await deps.bucket.read(key)
    } catch (err) {
      if (isNotFound(err)) return // removed since: nothing to read
      throw err
    }
    const file = await readableFileOf(bytes, contentType)
    if ('unreadable' in file) {
      const e: ExpiryExtraction = { ...base, outcome: 'UNREADABLE', reason: file.unreadable }
      log(e, await store(deps.db, requirementId, e, undefined, clock()))
      return
    }
    const result = await deps.reader.read(file, row.requirementName, signal)
    if (result.kind !== 'read') {
      const e: ExpiryExtraction =
        result.kind === 'refused' ? { ...base, outcome: 'REFUSED', model: result.model } : { ...base, outcome: 'UNREADABLE', reason: 'rejected', note: result.detail }
      log(e, await store(deps.db, requirementId, e, undefined, clock()))
      return
    }
    const now = clock()
    const decision = decideExpiry(result.read, row.expiresAt, now, mode)
    const e: ExpiryExtraction = {
      ...base,
      outcome: decision.outcome,
      ...(decision.reason ? { reason: decision.reason } : {}),
      date: result.read.expiryDate,
      confidence: result.read.confidence,
      documentKind: result.read.documentKind,
      note: result.read.note,
      model: result.model,
    }
    log(e, await store(deps.db, requirementId, e, decision.write, now))
  }
}
