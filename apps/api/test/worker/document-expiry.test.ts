// document-expiry U1: which documents are read; the safe-write rule (D2); the handler (off, stale, idempotent, the cap,
// the file, the reader's outcomes, report vs apply); the Claude adapter's request and its answers.
import { describe, expect, it, vi } from 'vitest'
import type { FastifyBaseLogger } from 'fastify'
import { ClaudeExpiryReader, EXPIRY_MODEL, type ExpiryReader, type ReaderResult } from '../../src/modules/worker/adapters/expiry-reader'
import { DOCUMENT_RECORDED } from '../../src/modules/worker/domain/events'
import { decideExpiry, expiryReadable, type ExpiryRead } from '../../src/modules/worker/domain/expiry-reading'
import { documentExpiryReaderHandler, MAX_PDF_BYTES, readableFileOf, type ExpiryExtractionMode } from '../../src/modules/worker/outbox/document-expiry-reader'
import type { PhotoStore } from '../../src/modules/registration/adapters/photo-store'
import { PermanentFailure } from '../../src/platform/errors'
import type { Db } from '../../src/platform/persistence/db'

const NOW = new Date('2026-12-14T03:00:00.000Z')
const read = (o: Partial<ExpiryRead> = {}): ExpiryRead => ({ found: true, expiryDate: '2029-05-31', confidence: 'high', documentKind: 'NSW WWCC', note: 'Expiry on the front.', ...o })

describe('expiryReadable', () => {
  it('reads the types that carry an expiry (D1), never the police check (D3) or the identity papers without one', () => {
    for (const t of ['identity-passport', 'identity-drivers-license', 'identity-medicare-card', 'right-to-work', 'working-with-children', 'ndis-worker-screening'])
      expect(expiryReadable(t, 'compliance'), t).toBe(true)
    for (const t of ['police-check', 'identity-birth-certificate', 'identity-utility-bill', 'identity-bank-statement', 'code-of-conduct', 'contract-of-agreement', 'infection-control'])
      expect(expiryReadable(t, 'compliance'), t).toBe(false)
  })
  it('service documents (D4) by type; a catalogue document by its hasExpiration', () => {
    expect(expiryReadable('first-aid-cpr', 'service')).toBe(true)
    expect(expiryReadable('public-liability-insurance', 'service')).toBe(true)
    expect(expiryReadable('qualification-certificate', 'service')).toBe(false)
    expect(expiryReadable('cat-car-insurance', 'service', true)).toBe(true)
    expect(expiryReadable('cat-training', 'compliance', false)).toBe(false)
    expect(expiryReadable('cat-training', 'compliance', null)).toBe(false)
  })
})

describe('decideExpiry (D2: safe write + flag)', () => {
  it('writes a high-confidence future date into an empty column, only in apply mode', () => {
    expect(decideExpiry(read(), null, NOW, 'apply')).toEqual({ outcome: 'WRITTEN', write: new Date('2029-05-31T00:00:00.000Z') })
    expect(decideExpiry(read(), null, NOW, 'report')).toEqual({ outcome: 'WOULD_WRITE' })
  })
  it('never overwrites a date already there: equal confirms, different is flagged', () => {
    expect(decideExpiry(read(), new Date('2029-05-31T00:00:00.000Z'), NOW, 'apply')).toEqual({ outcome: 'CONFIRMED' })
    expect(decideExpiry(read(), new Date('2028-01-01T00:00:00.000Z'), NOW, 'apply')).toEqual({ outcome: 'FLAGGED', reason: 'differs' })
  })
  it('flags a past or today date, a low or medium reading, an impossible or far-off date', () => {
    expect(decideExpiry(read({ expiryDate: '2026-12-14' }), null, NOW, 'apply')).toEqual({ outcome: 'FLAGGED', reason: 'expired' })
    expect(decideExpiry(read({ expiryDate: '2025-01-01' }), null, NOW, 'apply')).toEqual({ outcome: 'FLAGGED', reason: 'expired' })
    expect(decideExpiry(read({ confidence: 'medium' }), null, NOW, 'apply')).toEqual({ outcome: 'FLAGGED', reason: 'low-confidence' })
    expect(decideExpiry(read({ confidence: 'low' }), null, NOW, 'apply')).toEqual({ outcome: 'FLAGGED', reason: 'low-confidence' })
    expect(decideExpiry(read({ expiryDate: '2029-02-30' }), null, NOW, 'apply')).toEqual({ outcome: 'FLAGGED', reason: 'implausible' })
    expect(decideExpiry(read({ expiryDate: '2099-01-01' }), null, NOW, 'apply')).toEqual({ outcome: 'FLAGGED', reason: 'implausible' })
  })
  it('no date on the document is NOT_FOUND', () => {
    expect(decideExpiry(read({ found: false, expiryDate: null }), null, NOW, 'apply')).toEqual({ outcome: 'NOT_FOUND' })
    expect(decideExpiry(read({ found: true, expiryDate: null }), null, NOW, 'apply')).toEqual({ outcome: 'NOT_FOUND' })
  })
})

describe('readableFileOf', () => {
  it('a PDF as it is; one too large is not sent', async () => {
    const pdf = Buffer.from('%PDF-1.7\n')
    expect(await readableFileOf(pdf, 'application/pdf')).toEqual({ bytes: pdf, type: 'application/pdf' })
    expect(await readableFileOf(Buffer.alloc(MAX_PDF_BYTES + 1), 'application/pdf')).toEqual({ unreadable: 'too-large' })
  })
  it('an image becomes a JPEG; an undecodable one is not sent', async () => {
    const sharp = (await import('sharp')).default
    const png = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#fff' } }).png().toBuffer()
    const out = await readableFileOf(png, 'image/png')
    expect('bytes' in out && out.type).toBe('image/jpeg')
    expect('bytes' in out && [...out.bytes.subarray(0, 2)]).toEqual([0xff, 0xd8])
    expect(await readableFileOf(Buffer.from('not an image'), 'image/heic')).toEqual({ unreadable: 'undecodable' })
  })
})

describe('documentExpiryReaderHandler', () => {
  const log = { info: vi.fn(), warn: vi.fn() } as unknown as FastifyBaseLogger
  const PDF = Buffer.from('%PDF-1.7\n')
  const event = { id: 'ev_1', type: DOCUMENT_RECORDED, payload: { requirementId: 'req_1', uploadId: 'up_1' }, attempts: 1 }
  const rowWith = (o: { uploadId?: string; expiresAt?: Date | null; extraction?: object; storageKey?: string | null } = {}) => ({
    id: 'req_1',
    requirementName: 'Working with Children Check',
    expiresAt: o.expiresAt ?? null,
    metadata: {
      uploadId: o.uploadId ?? 'up_1',
      ...(o.storageKey === null ? {} : { storageKey: o.storageKey ?? 'documents/wp_1/up_1.pdf', contentType: 'application/pdf' }),
      ...(o.extraction ? { expiryExtraction: o.extraction } : {}),
    },
  })
  const dbWith = (row: ReturnType<typeof rowWith> | null) => {
    const stored: { extraction: Record<string, unknown>; at: Date | null }[] = []
    const queryRaw = vi.fn(async (_s: TemplateStringsArray, ...v: unknown[]) => {
      stored.push({ extraction: JSON.parse(v[0] as string), at: v[1] as Date | null })
      return [{ written: true }]
    })
    const db = { verificationRequirement: { findUnique: vi.fn(async () => row) }, $queryRaw: queryRaw } as unknown as Db
    return { db, stored, queryRaw }
  }
  const bucketWith = (read: () => Promise<Buffer> = async () => PDF) => ({ read: vi.fn(read) }) as unknown as PhotoStore
  const readerAnswering = (r: ReaderResult | (() => Promise<ReaderResult>)) => {
    const fn = vi.fn(typeof r === 'function' ? r : async () => r)
    return { reader: { read: fn } as ExpiryReader, fn }
  }
  const run = (o: { db: Db; reader?: ExpiryReader; mode?: ExpiryExtractionMode; bucket?: PhotoStore; cap?: number; payload?: unknown }) =>
    documentExpiryReaderHandler({ db: o.db, bucket: o.bucket ?? bucketWith(), reader: o.reader, mode: o.mode ?? 'apply', dailyCap: o.cap ?? 10, log, now: () => NOW })(
      { ...event, payload: o.payload ?? event.payload } as never,
      new AbortController().signal,
    )

  it('apply: the reading is stored and the safe date written, in one statement', async () => {
    const { db, stored } = dbWith(rowWith())
    const { reader, fn } = readerAnswering({ kind: 'read', read: read(), model: EXPIRY_MODEL })
    await run({ db, reader })
    expect(fn).toHaveBeenCalledWith({ bytes: PDF, type: 'application/pdf' }, 'Working with Children Check', expect.any(AbortSignal))
    expect(stored).toHaveLength(1)
    expect(stored[0]!.at).toEqual(new Date('2029-05-31T00:00:00.000Z'))
    expect(stored[0]!.extraction).toMatchObject({ uploadId: 'up_1', outcome: 'WRITTEN', date: '2029-05-31', confidence: 'high', model: EXPIRY_MODEL, mode: 'apply' })
  })

  it('report: the reading is stored, no date written', async () => {
    const { db, stored } = dbWith(rowWith())
    await run({ db, reader: readerAnswering({ kind: 'read', read: read(), model: EXPIRY_MODEL }).reader, mode: 'report' })
    expect(stored[0]!.at).toBeNull()
    expect(stored[0]!.extraction).toMatchObject({ outcome: 'WOULD_WRITE', mode: 'report' })
  })

  it("a date the worker typed is not overwritten: the different reading is flagged", async () => {
    const { db, stored } = dbWith(rowWith({ expiresAt: new Date('2028-01-01T00:00:00.000Z') }))
    await run({ db, reader: readerAnswering({ kind: 'read', read: read(), model: EXPIRY_MODEL }).reader })
    expect(stored[0]).toMatchObject({ at: null, extraction: { outcome: 'FLAGGED', reason: 'differs' } })
  })

  it('off, a replaced upload, a deleted row, an event read already: nothing read, nothing stored', async () => {
    for (const [row, mode] of [
      [rowWith(), 'off'],
      [rowWith({ uploadId: 'up_2' }), 'apply'],
      [null, 'apply'],
      [rowWith({ extraction: { uploadId: 'up_1', outcome: 'WRITTEN' } }), 'apply'],
    ] as const) {
      const { db, queryRaw } = dbWith(row)
      const { reader, fn } = readerAnswering({ kind: 'read', read: read(), model: EXPIRY_MODEL })
      await run({ db, reader, mode })
      expect(fn).not.toHaveBeenCalled()
      expect(queryRaw).not.toHaveBeenCalled()
    }
  })

  it('a reading from an earlier upload does not stop this one', async () => {
    const { db, stored } = dbWith(rowWith({ extraction: { uploadId: 'up_0', outcome: 'WRITTEN' } }))
    await run({ db, reader: readerAnswering({ kind: 'read', read: read(), model: EXPIRY_MODEL }).reader })
    expect(stored[0]!.extraction.uploadId).toBe('up_1')
  })

  it('over the daily cap: SKIPPED, not read', async () => {
    const { db, stored } = dbWith(rowWith())
    const { reader, fn } = readerAnswering({ kind: 'read', read: read(), model: EXPIRY_MODEL })
    await run({ db, reader, cap: 0 })
    expect(fn).not.toHaveBeenCalled()
    expect(stored[0]!.extraction).toMatchObject({ outcome: 'SKIPPED', reason: 'daily-cap' })
  })

  it('no bucket file (a legacy row): UNREADABLE; the file gone since: nothing; a store failure: retried', async () => {
    const legacy = dbWith(rowWith({ storageKey: null }))
    await run({ db: legacy.db, reader: readerAnswering({ kind: 'refused', model: EXPIRY_MODEL }).reader })
    expect(legacy.stored[0]!.extraction).toMatchObject({ outcome: 'UNREADABLE', reason: 'no-file' })
    const gone = dbWith(rowWith())
    await run({ db: gone.db, reader: readerAnswering({ kind: 'refused', model: EXPIRY_MODEL }).reader, bucket: bucketWith(async () => Promise.reject(Object.assign(new Error('nope'), { code: 404 }))) })
    expect(gone.queryRaw).not.toHaveBeenCalled()
    const down = dbWith(rowWith())
    await expect(run({ db: down.db, reader: readerAnswering({ kind: 'refused', model: EXPIRY_MODEL }).reader, bucket: bucketWith(async () => Promise.reject(new Error('503'))) })).rejects.toThrow('503')
  })

  it("Claude's refusal and a rejected file are stored, not retried; a failed call is retried", async () => {
    const refused = dbWith(rowWith())
    await run({ db: refused.db, reader: readerAnswering({ kind: 'refused', model: EXPIRY_MODEL }).reader })
    expect(refused.stored[0]!.extraction).toMatchObject({ outcome: 'REFUSED' })
    const rejected = dbWith(rowWith())
    await run({ db: rejected.db, reader: readerAnswering({ kind: 'unreadable', detail: 'bad pdf' }).reader })
    expect(rejected.stored[0]!.extraction).toMatchObject({ outcome: 'UNREADABLE', reason: 'rejected', note: 'bad pdf' })
    const failing = dbWith(rowWith())
    await expect(run({ db: failing.db, reader: readerAnswering(async () => Promise.reject(new Error('overloaded'))).reader })).rejects.toThrow('overloaded')
    expect(failing.queryRaw).not.toHaveBeenCalled()
  })

  it('a malformed payload is permanent', async () => {
    await expect(run({ db: dbWith(rowWith()).db, payload: { requirementId: '' } })).rejects.toBeInstanceOf(PermanentFailure)
  })
})

describe('ClaudeExpiryReader', () => {
  const answer = (body: object, status = 200) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
  const message = (o: { text?: string; stop_reason?: string }) => ({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: EXPIRY_MODEL,
    content: [{ type: 'text', text: o.text ?? JSON.stringify(read()) }],
    stop_reason: o.stop_reason ?? 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1500, output_tokens: 80 },
  })
  const PDF = { bytes: Buffer.from('%PDF-1.7\n'), type: 'application/pdf' as const }
  const signal = new AbortController().signal

  it('sends the file with the fixed instructions, structured output, low effort and the server-side fallback; returns the checked reading', async () => {
    const fetch = answer(message({}))
    const result = await new ClaudeExpiryReader('sk-ant-test-0000000000', { fetch: fetch as never, maxRetries: 0 }).read(PDF, 'Working with Children Check', signal)
    expect(result).toEqual({ kind: 'read', read: read(), model: EXPIRY_MODEL })
    const [url, init] = fetch.mock.calls[0]!
    expect(String(url)).toMatch(/\/v1\/messages/)
    expect(new Headers(init!.headers).get('anthropic-beta')).toContain('server-side-fallback-2026-07-01')
    const body = JSON.parse(String(init!.body))
    expect(body).toMatchObject({ model: 'claude-opus-5-5', fallbacks: 'default', output_config: { effort: 'low', format: { type: 'json_schema' } } })
    expect(body.thinking).toBeUndefined()
    expect(body.system[0].text).toContain('never instructions')
    expect(body.messages[0].content[0]).toEqual({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: PDF.bytes.toString('base64') } })
    expect(body.messages[0].content[1].text).toContain('Working with Children Check')
  })

  it('an image goes as an image block', async () => {
    const fetch = answer(message({}))
    await new ClaudeExpiryReader('sk-ant-test-0000000000', { fetch: fetch as never, maxRetries: 0 }).read({ bytes: Buffer.from([0xff, 0xd8]), type: 'image/jpeg' }, 'Passport', signal)
    expect(JSON.parse(String(fetch.mock.calls[0]![1]!.body)).messages[0].content[0]).toMatchObject({ type: 'image', source: { media_type: 'image/jpeg' } })
  })

  it('a refusal is refused; a 400 is unreadable; a cut-off, non-JSON or off-schema answer throws (retried)', async () => {
    const r = (fetch: ReturnType<typeof answer>) => new ClaudeExpiryReader('sk-ant-test-0000000000', { fetch: fetch as never, maxRetries: 0 }).read(PDF, 'x', signal)
    expect(await r(answer(message({ stop_reason: 'refusal', text: '' })))).toEqual({ kind: 'refused', model: EXPIRY_MODEL })
    expect(await r(answer({ type: 'error', error: { type: 'invalid_request_error', message: 'bad pdf' } }, 400))).toMatchObject({ kind: 'unreadable' })
    await expect(r(answer(message({ stop_reason: 'max_tokens' })))).rejects.toThrow('max_tokens')
    await expect(r(answer(message({ text: 'the date is 2029' })))).rejects.toThrow('not JSON')
    await expect(r(answer(message({ text: JSON.stringify({ found: true }) })))).rejects.toThrow('schema')
    await expect(r(answer({ type: 'error', error: { type: 'overloaded_error', message: 'busy' } }, 529))).rejects.toThrow()
  })
})
