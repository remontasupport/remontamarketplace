// The client intake (client-intake U1; docs/intake/README.md): a request left without an account.
//
//   R1 checked: the suburb is current and every service and subcategory is in the catalogue (the worker sign-up's rules).
//   R2 atomic: the row, the audit row and the outbox event commit together or not at all.
//   R3 what the person did not mean to send is not kept: the organisation only for a coordinator, the participant's
//      name only when someone else filled it in.
//   The emails (the team's and the person's) go from the outbox: notifications/intake-emails.ts.
import { INTAKE_ACCEPTED_MESSAGE } from '@remonta/api-contract'
import type { ClientIntake } from '@remonta/schemas/schema/clientIntakeSchema'
import type { AuditRecorder } from '../../../platform/audit'
import { systemClock, type Clock } from '../../../platform/clock'
import { ApiError } from '../../../platform/errors'
import { enqueue } from '../../../platform/outbox/outbox'
import { unitOfWork, type Db } from '../../../platform/persistence/db'
import { resolveServices } from '../../registration/application/resolve-services'
import { CLIENT_INTAKE_RECEIVED, type ClientIntakeReceivedPayload } from '../domain/events'

export interface IntakeDeps {
  db: Db
  now?: Clock
}

export const INTAKE_ACCEPTED = { status: 202, body: { status: 'accepted', message: INTAKE_ACCEPTED_MESSAGE } } as const

export async function submitIntake(input: ClientIntake, deps: IntakeDeps, ctx: { audit: AuditRecorder }) {
  const now = (deps.now ?? systemClock)()
  const services = await resolveServices(deps.db, input.services, input.serviceSubcategories ?? [], { services: 'services', subcategories: 'serviceSubcategories' })
  const forSomeoneElse = input.submittedBy !== 'SELF'

  await unitOfWork(deps.db, async (tx) => {
    const locality = await tx.auLocality.findFirst({ where: { id: input.localityId, retiredAt: null }, select: { id: true } })
    if (!locality) throw new ApiError(400, `locality ${input.localityId} unknown or retired`, { localityId: ['Please choose a suburb from the list'] })

    const intake = await tx.clientIntake.create({
      data: {
        submittedBy: input.submittedBy,
        organisationName: input.submittedBy === 'COORDINATOR' ? (input.organisationName ?? null) : null,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        mobile: input.mobile,
        participantFirstName: forSomeoneElse ? (input.participantFirstName ?? null) : null,
        participantLastName: forSomeoneElse ? (input.participantLastName ?? null) : null,
        localityId: locality.id,
        services: services.map((s) => s.categoryId),
        serviceSubcategories: services.flatMap((s) => s.subcategoryIds),
        fundingType: input.fundingType,
        startTiming: input.startTiming,
        note: input.note ?? null,
        consentWordingVersion: input.consentWordingVersion,
        createdAt: now,
      },
      select: { id: true },
    })
    await ctx.audit.record(tx, { action: 'CLIENT_INTAKE_RECEIVED', metadata: { intakeId: intake.id, submittedBy: input.submittedBy } })
    const payload: ClientIntakeReceivedPayload = { intakeId: intake.id }
    await enqueue(tx, { type: CLIENT_INTAKE_RECEIVED, payload }, now)
  })
  return INTAKE_ACCEPTED
}
