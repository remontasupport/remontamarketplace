// share-profile-resume U3 on PostGIS: the database gives every worker their own share code, whoever writes the profile.
// Runs only when TEST_DATABASE_URL points at localhost (CI).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, type Db } from '../../src/platform/persistence/db'

const url = process.env.TEST_DATABASE_URL
const local = !!url && /@(localhost|127\.0\.0\.1)[:/]/.test(url)
const DOMAIN = 'share-code.test'

describe.skipIf(!local)('worker_profiles.shareCode', () => {
  let db: Db
  const cleanup = () => db.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } }) // profiles cascade

  beforeAll(async () => {
    db = createDb(url!)
    await cleanup()
  })
  afterAll(async () => {
    await cleanup()
    await db.$disconnect()
  })

  it('a profile written without one gets 14 random hex digits, different for each worker, and kept on an update', async () => {
    const ids: string[] = []
    for (let i = 0; i < 5; i++) {
      const u = await db.user.create({
        data: { email: `w${i}@${DOMAIN}`, passwordHash: 'x', role: 'WORKER', status: 'ACTIVE', updatedAt: new Date(), workerProfile: { create: { firstName: 'S', lastName: 'C', mobile: `041111110${i}`, updatedAt: new Date() } } },
        select: { workerProfile: { select: { id: true } } },
      })
      ids.push(u.workerProfile!.id)
    }
    const codes = async () => (await db.$queryRaw<{ shareCode: string }[]>`SELECT "shareCode" FROM worker_profiles WHERE id = ANY(${ids}) ORDER BY id`).map((r) => r.shareCode)
    const before = await codes()
    expect(new Set(before).size).toBe(5)
    for (const c of before) expect(c).toMatch(/^[0-9a-f]{14}$/)
    await db.workerProfile.updateMany({ where: { id: { in: ids } }, data: { firstName: 'Changed' } })
    expect(await codes()).toEqual(before)
  })
})
