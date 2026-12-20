// client-intake U1 end to end on PostGIS: HTTP in, rows out. The real pipeline, handler and transaction; fakes only for
// the CAPTCHA and the rate limiter (testApp). Runs only when TEST_DATABASE_URL points at localhost.
import { randomUUID } from 'node:crypto'
import { contracts, intakeContract, type PublicEndpoint } from '@remonta/api-contract'
import publicEndpoints from '@remonta/api-contract/public-endpoints.json'
import { INTAKE_CONSENT_WORDING_VERSION } from '@remonta/schemas/schema/clientIntakeSchema'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { intakeHandlers } from '../../src/modules/intake/intake.handlers'
import { loadIntakeView } from '../../src/modules/notifications/intake-emails'
import { createDb, type Db } from '../../src/platform/persistence/db'
import { testApp, unreachableHandlers, type TestApp } from '../helpers'

const url = process.env.TEST_DATABASE_URL
const local = url ? ['localhost', '127.0.0.1'].includes(new URL(url).hostname) : false
if (url && !local) throw new Error('TEST_DATABASE_URL must point at localhost')

const DOMAIN = 'intake-test.example'
const PREFIX = 'intake-test-'

describe.skipIf(!local)('client intake on PostGIS', () => {
  let db: Db
  let t: TestApp
  let parramatta: number
  let retired: number | null

  async function cleanup() {
    const rows = await db.clientIntake.findMany({ where: { email: { endsWith: `@${DOMAIN}` } }, select: { id: true } })
    const ids = rows.map((r) => r.id)
    await db.$executeRaw`DELETE FROM outbox_events WHERE type = 'ClientIntakeReceived' AND payload->>'intakeId' = ANY(${ids}::text[])`
    await db.$executeRaw`DELETE FROM audit_logs WHERE action = 'CLIENT_INTAKE_RECEIVED' AND metadata->>'intakeId' = ANY(${ids}::text[])`
    await db.clientIntake.deleteMany({ where: { id: { in: ids } } })
    await db.subcategory.deleteMany({ where: { id: { startsWith: PREFIX } } })
    await db.category.deleteMany({ where: { id: { startsWith: PREFIX } } })
  }

  beforeAll(async () => {
    db = createDb(url!)
    await cleanup()
    await db.category.create({ data: { id: `${PREFIX}support`, name: 'Intake Support', subcategories: { create: [{ id: `${PREFIX}care`, name: 'Intake Care' }] } } })
    await db.category.create({ data: { id: `${PREFIX}cleaning`, name: 'Intake Cleaning', subcategories: { create: [{ id: `${PREFIX}deep`, name: 'Deep clean' }] } } })
    parramatta = (await db.auLocality.findFirstOrThrow({ where: { searchName: 'parramatta', postcode: '2150', retiredAt: null }, select: { id: true } })).id
    retired = (await db.auLocality.findFirst({ where: { retiredAt: { not: null } }, select: { id: true } }))?.id ?? null
    t = await testApp({
      contracts,
      handlerSets: [...contracts.filter((c) => c !== intakeContract).map(unreachableHandlers), intakeHandlers({ db })],
      publicEndpoints: publicEndpoints as PublicEndpoint[],
    })
  })

  afterAll(async () => {
    await cleanup()
    await t?.close()
    await db?.$disconnect()
  })

  const body = (patch: Record<string, unknown> = {}) => ({
    submittedBy: 'SELF',
    firstName: 'Mary',
    lastName: "O'Connor",
    email: `Person-${randomUUID().slice(0, 8)}@${DOMAIN}`,
    mobile: '0412 345 678',
    localityId: parramatta,
    services: [`${PREFIX}support`],
    serviceSubcategories: [`${PREFIX}care`],
    fundingType: 'NDIS',
    startTiming: 'ASAP',
    consentContact: true,
    consentWordingVersion: INTAKE_CONSENT_WORDING_VERSION,
    captchaToken: 'test-token',
    ...patch,
  })
  const submit = (payload: unknown) => t.fastify.inject({ method: 'POST', url: '/v1/intakes/client', payload: payload as never })
  const fieldErrors = (res: Awaited<ReturnType<typeof submit>>) => Object.keys((res.json() as { error?: { fields?: Record<string, unknown> } }).error?.fields ?? {})

  it('stores the request, its audit row and one outbox event that carries the id only (R2)', async () => {
    const b = body({ note: 'Mornings, please' })
    const res = await submit(b)
    expect(res.statusCode).toBe(202)
    expect(res.json()).toEqual({ status: 'accepted', message: 'Thank you. Our client care team will contact you within 1 business day.' })
    expect(t.captcha.calls.at(-1)).toMatchObject({ action: 'client_intake' })

    const row = await db.clientIntake.findFirstOrThrow({ where: { email: (b.email as string).toLowerCase() } })
    expect(row).toMatchObject({ submittedBy: 'SELF', mobile: '+61412345678', localityId: parramatta, services: [`${PREFIX}support`], serviceSubcategories: [`${PREFIX}care`], fundingType: 'NDIS', startTiming: 'ASAP', note: 'Mornings, please', consentWordingVersion: INTAKE_CONSENT_WORDING_VERSION })

    const events = await db.$queryRaw<{ payload: unknown }[]>`SELECT payload FROM outbox_events WHERE type = 'ClientIntakeReceived' AND payload->>'intakeId' = ${row.id}`
    expect(events.map((e) => e.payload)).toEqual([{ intakeId: row.id }])
    expect(await db.auditLog.count({ where: { action: 'CLIENT_INTAKE_RECEIVED', metadata: { path: ['intakeId'], equals: row.id } } })).toBe(1)

    const view = await loadIntakeView(db, row.id)
    expect(view).toMatchObject({ suburb: expect.stringMatching(/^Parramatta NSW 2150$/), services: [{ name: 'Intake Support', subcategories: ['Intake Care'] }] })
  })

  it('keeps the organisation only for a coordinator, and the participant only when someone else fills it in (R3)', async () => {
    const coordinator = body({ submittedBy: 'COORDINATOR', organisationName: 'Care Co', participantFirstName: 'Sam', participantLastName: 'Lee' })
    const family = body({ submittedBy: 'FAMILY', organisationName: 'Not kept', participantFirstName: 'Ana', participantLastName: 'Lee' })
    const self = body({ organisationName: 'Not kept' })
    for (const b of [coordinator, family, self]) expect((await submit(b)).statusCode).toBe(202)
    const by = async (b: Record<string, unknown>) => db.clientIntake.findFirstOrThrow({ where: { email: (b.email as string).toLowerCase() } })
    expect(await by(coordinator)).toMatchObject({ organisationName: 'Care Co', participantFirstName: 'Sam', participantLastName: 'Lee' })
    expect(await by(family)).toMatchObject({ organisationName: null, participantFirstName: 'Ana' })
    expect(await by(self)).toMatchObject({ organisationName: null, participantFirstName: null, participantLastName: null })
  })

  it('refuses what is not in the catalogue or not a current suburb, on the right field, storing nothing (R1)', async () => {
    const before = await db.clientIntake.count({ where: { email: { endsWith: `@${DOMAIN}` } } })
    expect(fieldErrors(await submit(body({ services: [`${PREFIX}nope`] })))).toEqual(['services'])
    expect(fieldErrors(await submit(body({ serviceSubcategories: [`${PREFIX}deep`] })))).toEqual(['serviceSubcategories'])
    expect(fieldErrors(await submit(body({ localityId: 2_000_000_000 })))).toEqual(['localityId'])
    if (retired !== null) expect(fieldErrors(await submit(body({ localityId: retired })))).toEqual(['localityId'])
    expect(fieldErrors(await submit(body({ submittedBy: 'FAMILY' }))).sort()).toEqual(['participantFirstName', 'participantLastName'])
    expect(await db.clientIntake.count({ where: { email: { endsWith: `@${DOMAIN}` } } })).toBe(before)
  })

  it('needs the CAPTCHA token and stores nothing without it', async () => {
    const { captchaToken: _, ...noToken } = body()
    const res = await submit(noToken)
    expect(res.statusCode).toBeGreaterThanOrEqual(400)
    expect(await db.clientIntake.count({ where: { email: (noToken.email as string).toLowerCase() } })).toBe(0)
  })
})
