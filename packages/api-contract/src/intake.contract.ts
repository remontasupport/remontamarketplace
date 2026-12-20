/**
 * The client intake (client-intake U1): a person looking for support, or someone acting for them, leaves basic
 * details without an account; the client care team is emailed. Docs: docs/intake/README.md.
 */
import { clientIntakeSchema } from '@remonta/schemas/schema/clientIntakeSchema'
import * as z from 'zod'
import { defineContract } from './define'
import { meta } from './meta'

export const INTAKE_ACCEPTED_MESSAGE = 'Thank you. Our client care team will contact you within 1 business day.'

export const intakeContract = defineContract('intake', {
  submitClientIntake: {
    method: 'POST',
    path: '/v1/intakes/client',
    summary: 'Leave basic details for the client care team, without an account. Saved, then emailed to the team and the person.',
    body: { kind: 'json', schema: clientIntakeSchema },
    responses: {
      202: z.strictObject({ status: z.literal('accepted'), message: z.literal(INTAKE_ACCEPTED_MESSAGE) }),
    },
    meta: meta({
      access: 'public',
      bot: { captcha: { action: 'client_intake' } },
      rateLimit: [
        { per: 'ip', limit: 5, window: '1h' },
        { per: 'global', limit: 300, window: '1h' },
      ],
      maxBodyKb: 8,
      audit: 'CLIENT_INTAKE_RECEIVED',
    }),
  },
})
