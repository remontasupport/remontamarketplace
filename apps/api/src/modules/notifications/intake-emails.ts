// client-intake U1: the two emails of a client intake, from the outbox (the payload carries the id only; the answers are
// read here, at send time). The client care team gets every answer, reply-to the person; the person gets a short receipt.
// Each send is idempotent on the event: a retry after a delivered send sends no second copy.
import {
  INTAKE_FUNDING_LABELS,
  INTAKE_START_LABELS,
  INTAKE_SUBMITTER_LABELS,
} from '@remonta/schemas/schema/clientIntakeSchema'
import type { Mailer } from '../../platform/email/mailer'
import { PermanentFailure } from '../../platform/errors'
import type { OutboxHandler } from '../../platform/outbox/outbox'
import type { Db } from '../../platform/persistence/db'
import { clientIntakeReceivedPayload } from '../intake/domain/events'
import { button, escapeHtml, layout, type RenderedEmail } from './templates'

export interface IntakeEmailDeps {
  db: Db
  mailer: Mailer
  /** The client care inbox (INTAKE_NOTIFY_TO). */
  notifyTo: string
  /** Put before the team's subject: "[STAGING]" on staging (O3), empty in production. */
  subjectPrefix: string
  appBaseUrl: string
}

/** An intake as the emails show it: names resolved, nothing else. */
export interface IntakeView {
  id: string
  submittedBy: keyof typeof INTAKE_SUBMITTER_LABELS
  organisationName: string | null
  firstName: string
  lastName: string
  email: string
  mobile: string
  participantFirstName: string | null
  participantLastName: string | null
  suburb: string
  services: { name: string; subcategories: string[] }[]
  fundingType: keyof typeof INTAKE_FUNDING_LABELS
  startTiming: keyof typeof INTAKE_START_LABELS
  note: string | null
  createdAt: Date
}

/** +61412345678 -> 0412 345 678; anything else as stored. */
export function displayMobile(e164: string): string {
  const m = /^\+614(\d{2})(\d{3})(\d{3})$/.exec(e164)
  return m ? `04${m[1]} ${m[2]} ${m[3]}` : e164
}

const sydneyTime = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', dateStyle: 'medium', timeStyle: 'short' })

/** The rows of the team's email, in the order of the form. */
function rows(i: IntakeView): [string, string][] {
  const r: [string, string][] = [['Filled in by', INTAKE_SUBMITTER_LABELS[i.submittedBy]]]
  if (i.organisationName) r.push(['Organisation', i.organisationName])
  r.push(['Name', `${i.firstName} ${i.lastName}`], ['Email', i.email], ['Mobile', displayMobile(i.mobile)])
  if (i.participantFirstName) r.push(['Participant', `${i.participantFirstName} ${i.participantLastName ?? ''}`.trim()])
  r.push(
    ['Suburb', i.suburb],
    ['Support needed', i.services.map((s) => (s.subcategories.length ? `${s.name} (${s.subcategories.join(', ')})` : s.name)).join('; ')],
    ['Funding', INTAKE_FUNDING_LABELS[i.fundingType]],
    ['Start', INTAKE_START_LABELS[i.startTiming]],
    ['Note', i.note ?? '-'],
    ['Received', `${sydneyTime.format(i.createdAt)} (Sydney)`],
    ['Reference', i.id],
  )
  return r
}

export function intakeTeamEmail(i: IntakeView, subjectPrefix: string): RenderedEmail {
  const who = i.participantFirstName ? `${i.participantFirstName} ${i.participantLastName ?? ''}`.trim() : `${i.firstName} ${i.lastName}`
  const subject = `${subjectPrefix ? `${subjectPrefix} ` : ''}New client intake: ${who}, ${i.suburb}`
  const table = rows(i)
    .map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;vertical-align:top;color:#78716c;white-space:nowrap">${escapeHtml(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`)
    .join('\n')
  return {
    subject,
    html: layout(
      'New client intake',
      `<h1 style="font-size:22px">New client intake</h1>
<p>Left on the website's intake form. Reply to this email to answer ${escapeHtml(i.firstName)} directly.</p>
<table style="border-collapse:collapse;font-size:14px">
${table}
</table>`,
      'Replies to this email go to the person who filled in the form.',
    ),
    text: `New client intake (reply to this email to answer ${i.firstName} directly)

${rows(i).map(([k, v]) => `${k}: ${v}`).join('\n')}`,
  }
}

export function intakeConfirmation(firstName: string, appBaseUrl: string): RenderedEmail {
  const signUp = `${appBaseUrl}/registration/clients`
  return {
    subject: "We've received your request -- Remonta",
    html: layout(
      "We've received your request",
      `<h1 style="font-size:22px">Thank you, ${escapeHtml(firstName)}</h1>
<p>We've received your request. Our client care team will contact you within 1 business day.</p>
<p>If you'd like to see support workers near you and message them yourself, you can create a free account:</p>
${button(signUp, 'Create your account')}
<p>If you did not fill in this form, you can ignore this email.</p>`,
    ),
    text: `Thank you, ${firstName}.

We've received your request. Our client care team will contact you within 1 business day.

If you'd like to see support workers near you and message them yourself, you can create a free account:
${signUp}

If you did not fill in this form, you can ignore this email.`,
  }
}

/** The intake with its suburb and service names, or null if it is gone. */
export async function loadIntakeView(db: Db, intakeId: string): Promise<IntakeView | null> {
  const row = await db.clientIntake.findUnique({ where: { id: intakeId }, include: { locality: { select: { suburb: true, state: true, postcode: true } } } })
  if (!row) return null
  const categories = await db.category.findMany({
    where: { id: { in: row.services } },
    select: { id: true, name: true, subcategories: { where: { id: { in: row.serviceSubcategories } }, select: { id: true, name: true } } },
  })
  return {
    ...row,
    suburb: `${row.locality.suburb} ${row.locality.state} ${row.locality.postcode}`,
    // In the order chosen; a category deleted since is shown by its id.
    services: row.services.map((id) => {
      const c = categories.find((x) => x.id === id)
      return { name: c?.name ?? id, subcategories: c?.subcategories.map((s) => s.name) ?? [] }
    }),
  }
}

export function intakeReceivedHandler(deps: IntakeEmailDeps): OutboxHandler {
  return async (event) => {
    const p = clientIntakeReceivedPayload.safeParse(event.payload)
    if (!p.success) throw new PermanentFailure(`${event.type} ${event.id}: malformed payload`)
    const intake = await loadIntakeView(deps.db, p.data.intakeId)
    if (!intake) throw new PermanentFailure(`intake ${p.data.intakeId} no longer exists`)
    await deps.mailer.send({ to: deps.notifyTo, replyTo: intake.email, ...intakeTeamEmail(intake, deps.subjectPrefix), idempotencyKey: `intake-team/${event.id}` })
    await deps.mailer.send({ to: intake.email, ...intakeConfirmation(intake.firstName, deps.appBaseUrl), idempotencyKey: `intake-confirmation/${event.id}` })
  }
}
