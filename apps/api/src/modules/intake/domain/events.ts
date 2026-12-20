// The outbox event a client intake produces, declared once for the producer (submit-intake) and the consumer
// (notifications/intake-emails). The payload carries the id only: no personal data sits in the outbox.
import * as z from 'zod'

export const CLIENT_INTAKE_RECEIVED = 'ClientIntakeReceived'
export const clientIntakeReceivedPayload = z.object({ intakeId: z.string().min(1) })
export type ClientIntakeReceivedPayload = { intakeId: string }
