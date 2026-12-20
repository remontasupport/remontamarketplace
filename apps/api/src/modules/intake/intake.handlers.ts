// The intake area: one handler per entry of intake.contract.ts.
import { intakeContract } from '@remonta/api-contract'
import { defineHandlers } from '../../platform/contract/handlers'
import { submitIntake, type IntakeDeps } from './application/submit-intake'

export function intakeHandlers(deps: IntakeDeps) {
  return defineHandlers(intakeContract, {
    // captchaToken was verified by the pipeline; the use case never sees it.
    submitClientIntake: async (req, ctx) => submitIntake(req.body, deps, { audit: ctx.audit }),
  })
}
