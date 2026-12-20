// client-intake U1: the two emails and their outbox handler, without a database.
import { describe, expect, it } from 'vitest'
import { displayMobile, intakeConfirmation, intakeReceivedHandler, intakeTeamEmail, type IntakeView } from '../../src/modules/notifications/intake-emails'
import { ResendMailer, type Email } from '../../src/platform/email/mailer'
import { SafeHttpClient } from '../../src/platform/http/safe-http-client'
import { PermanentFailure } from '../../src/platform/errors'
import type { OutboxEvent } from '../../src/platform/outbox/outbox'
import type { Db } from '../../src/platform/persistence/db'

const intake: IntakeView = {
  id: 'cl_intake_1',
  submittedBy: 'FAMILY',
  organisationName: null,
  firstName: 'Mary',
  lastName: "O'Connor",
  email: 'mary@example.test',
  mobile: '+61412345678',
  participantFirstName: 'Sam',
  participantLastName: "O'Connor",
  suburb: 'Parramatta NSW 2150',
  services: [{ name: 'Support Worker', subcategories: ['Personal care'] }, { name: 'Cleaning', subcategories: [] }],
  fundingType: 'NDIS',
  startTiming: 'WITHIN_MONTH',
  note: 'Mornings <b>only</b>',
  createdAt: new Date('2026-12-20T01:30:00Z'),
}

describe('the team email', () => {
  it('names the participant and suburb in the subject, with the stage prefix only when set', () => {
    expect(intakeTeamEmail(intake, '').subject).toBe("New client intake: Sam O'Connor, Parramatta NSW 2150")
    expect(intakeTeamEmail(intake, '[STAGING]').subject).toBe("[STAGING] New client intake: Sam O'Connor, Parramatta NSW 2150")
    expect(intakeTeamEmail({ ...intake, submittedBy: 'SELF', participantFirstName: null, participantLastName: null }, '').subject).toBe("New client intake: Mary O'Connor, Parramatta NSW 2150")
  })

  it('carries every answer in words, the mobile as dialled, Sydney time and the reference', () => {
    const { text } = intakeTeamEmail(intake, '')
    for (const line of [
      'Filled in by: A family member or carer',
      "Name: Mary O'Connor",
      'Email: mary@example.test',
      'Mobile: 0412 345 678',
      "Participant: Sam O'Connor",
      'Suburb: Parramatta NSW 2150',
      'Support needed: Support Worker (Personal care); Cleaning',
      'Funding: NDIS',
      'Start: Within a month',
      'Note: Mornings <b>only</b>',
      'Received: 20 Dec 2026, 12:30 pm (Sydney)',
      'Reference: cl_intake_1',
    ])
      expect(text).toContain(line)
    expect(text).not.toContain('Organisation')
  })

  it('escapes what the person typed, and says replies reach them', () => {
    const { html } = intakeTeamEmail({ ...intake, firstName: '<img src=x onerror=alert(1)>' }, '')
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('<b>only</b>')
    expect(html).toContain('Mornings &lt;b&gt;only&lt;/b&gt;')
    expect(html).toContain('Replies to this email go to the person who filled in the form.')
  })
})

describe('the confirmation', () => {
  it('says the team will be in touch and offers the sign-up, escaped', () => {
    const m = intakeConfirmation('<Mary>', 'https://app.example')
    expect(m.text).toContain('within 1 business day')
    expect(m.text).toContain('https://app.example/registration/clients')
    expect(m.html).toContain('&lt;Mary&gt;')
  })
})

describe('displayMobile', () => {
  it('shows an Australian mobile as dialled and leaves anything else alone', () => {
    expect(displayMobile('+61412345678')).toBe('0412 345 678')
    expect(displayMobile('+6421123456')).toBe('+6421123456')
  })
})

describe('intakeReceivedHandler', () => {
  const event = (payload: unknown) => ({ id: 'evt-1', type: 'ClientIntakeReceived', payload }) as unknown as OutboxEvent
  function handler(found: boolean) {
    const sent: Email[] = []
    const row = { ...intake, services: ['support-worker'], serviceSubcategories: [], locality: { suburb: 'Parramatta', state: 'NSW', postcode: '2150' } }
    const db = {
      clientIntake: { findUnique: async () => (found ? row : null) },
      category: { findMany: async () => [{ id: 'support-worker', name: 'Support Worker', subcategories: [] }] },
    } as unknown as Db
    const h = intakeReceivedHandler({ db, mailer: { send: async (e) => (sent.push(e), { id: 'm' }) }, notifyTo: 'clientcare@example.test', subjectPrefix: '', appBaseUrl: 'https://app.example' })
    return { h, sent }
  }

  it('emails the team, reply-to the person, then the person; each send keyed on the event', async () => {
    const { h, sent } = handler(true)
    await h(event({ intakeId: 'cl_intake_1' }), new AbortController().signal)
    expect(sent.map((e) => [e.to, e.replyTo, e.idempotencyKey])).toEqual([
      ['clientcare@example.test', 'mary@example.test', 'intake-team/evt-1'],
      ['mary@example.test', undefined, 'intake-confirmation/evt-1'],
    ])
    expect(sent[0]!.text).toContain('Support needed: Support Worker')
  })

  it('gives up for good on a malformed payload or a deleted intake (retrying cannot help)', async () => {
    await expect(handler(true).h(event({}), new AbortController().signal)).rejects.toBeInstanceOf(PermanentFailure)
    await expect(handler(false).h(event({ intakeId: 'gone' }), new AbortController().signal)).rejects.toBeInstanceOf(PermanentFailure)
  })
})

describe('ResendMailer reply-to', () => {
  it('sends reply_to only when the email has one', async () => {
    const bodies: Record<string, unknown>[] = []
    const fetch = (async (_url: URL | string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>)
      return new Response(JSON.stringify({ id: 'msg_1' }), { status: 200 })
    }) as unknown as typeof globalThis.fetch
    const m = new ResendMailer(new SafeHttpClient({ allowedHosts: ['api.resend.com'], fetch }), { apiKey: 're_test_key', from: 'Remonta <noreply@example.test>' })
    const email = { to: 'team@example.test', subject: 's', html: 'h', text: 't', idempotencyKey: 'k' }
    await m.send({ ...email, replyTo: 'mary@example.test' })
    await m.send(email)
    expect(bodies[0]).toMatchObject({ reply_to: 'mary@example.test' })
    expect(bodies[1]).not.toHaveProperty('reply_to')
  })
})
