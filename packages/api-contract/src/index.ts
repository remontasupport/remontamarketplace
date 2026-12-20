/**
 * @remonta/api-contract -- every apps/api endpoint, declared once.
 *
 * One file per area (*.contract.ts). apps/api binds a handler to every entry and
 * builds its security pipeline from each entry's meta(); apps/app calls through
 * createClient(); openapi.json is generated from the same declarations.
 *
 * Boundary (P-6): declarations only -- no Nest, Prisma, React/Next or Node
 * built-ins in src/. Enforced by ESLint; test/boundary.test.ts proves it rejects.
 */
import type { Contract } from './define'
import { accountContract } from './account.contract'
import { adminContract } from './admin.contract'
import { intakeContract } from './intake.contract'
import { platformContract } from './platform.contract'
import { registrationContract } from './registration.contract'
import { searchContract } from './search.contract'
import { workerContract } from './worker.contract'

export * from './define'
export * from './job-applications'
export * from './account.contract'
export * from './auth'
export * from './canonical'
export * from './admin.contract'
export * from './meta'
export * from './errors'
export * from './intake.contract'
export * from './messages'
export * from './checks'
export * from './client'
export * from './openapi'
export * from './photos'
export * from './platform.contract'
export * from './rates'
export * from './registration.contract'
export * from './search.contract'
export * from './worker.contract'
export * from './worker.sections'

/** Every area's contract. apps/api must bind all of them. */
export const contracts: readonly Contract[] = [platformContract, registrationContract, adminContract, workerContract, accountContract, searchContract, intakeContract]
