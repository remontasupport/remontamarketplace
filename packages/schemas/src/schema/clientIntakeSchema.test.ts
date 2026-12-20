import { describe, expect, it } from 'vitest'
import {
  clientIntakeFormSchema,
  clientIntakeSchema,
  INTAKE_CONSENT_WORDING_VERSION,
  INTAKE_FUNDING_LABELS,
  INTAKE_FUNDING_TYPES,
  INTAKE_NOTE_MAX,
  INTAKE_START_LABELS,
  INTAKE_START_TIMINGS,
  INTAKE_SUBMITTER_LABELS,
  INTAKE_SUBMITTERS,
} from './clientIntakeSchema'

const self = {
  submittedBy: 'SELF',
  firstName: ' Mary-Jane ',
  lastName: "O'Connor",
  email: ' Mary@Example.COM ',
  mobile: '0412 345 678',
  localityId: 1234,
  services: ['support-worker'],
  serviceSubcategories: ['personal-care'],
  fundingType: 'NDIS',
  startTiming: 'ASAP',
  consentContact: true,
  consentWordingVersion: INTAKE_CONSENT_WORDING_VERSION,
  captchaToken: 'token',
}

const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) => r.error?.issues.map((i) => i.path.join('.')) ?? []

describe('clientIntakeSchema', () => {
  it('accepts a person asking for themselves, normalised like the worker sign-up', () => {
    const r = clientIntakeSchema.parse(self)
    expect(r.firstName).toBe('Mary-Jane')
    expect(r.email).toBe('mary@example.com')
    expect(r.mobile).toBe('+61412345678')
    expect(r.note).toBeUndefined()
  })

  it("needs the participant's name when a family member or coordinator fills it in, on the right fields", () => {
    for (const submittedBy of ['FAMILY', 'COORDINATOR']) {
      const r = clientIntakeSchema.safeParse({ ...self, submittedBy })
      expect(issues(r).sort()).toEqual(['participantFirstName', 'participantLastName'])
      expect(clientIntakeSchema.safeParse({ ...self, submittedBy, participantFirstName: 'Sam', participantLastName: 'Lee' }).success).toBe(true)
    }
  })

  it('treats a blank note or organisation as not given, and limits the note', () => {
    const r = clientIntakeSchema.parse({ ...self, note: '   ', organisationName: ' ' })
    expect(r.note).toBeUndefined()
    expect(r.organisationName).toBeUndefined()
    expect(clientIntakeSchema.parse({ ...self, note: ` ${'a'.repeat(INTAKE_NOTE_MAX)} ` }).note).toHaveLength(INTAKE_NOTE_MAX)
    expect(issues(clientIntakeSchema.safeParse({ ...self, note: 'a'.repeat(INTAKE_NOTE_MAX + 1) }))).toEqual(['note'])
  })

  it('refuses unknown choices, unknown fields, no consent, no service, repeated services and a missing token', () => {
    expect(issues(clientIntakeSchema.safeParse({ ...self, submittedBy: 'FRIEND' }))).toEqual(['submittedBy'])
    expect(issues(clientIntakeSchema.safeParse({ ...self, fundingType: 'CASH' }))).toEqual(['fundingType'])
    expect(issues(clientIntakeSchema.safeParse({ ...self, startTiming: 'NEVER' }))).toEqual(['startTiming'])
    expect(issues(clientIntakeSchema.safeParse({ ...self, consentContact: false }))).toEqual(['consentContact'])
    expect(issues(clientIntakeSchema.safeParse({ ...self, services: [] }))).toEqual(['services'])
    expect(issues(clientIntakeSchema.safeParse({ ...self, services: ['a', 'a'] }))).toEqual(['services'])
    expect(clientIntakeSchema.safeParse({ ...self, ndisNumber: '430000000' }).success).toBe(false)
    const { captchaToken: _, ...form } = self
    expect(issues(clientIntakeSchema.safeParse(form))).toEqual(['captchaToken'])
    expect(clientIntakeFormSchema.safeParse(form).success).toBe(true)
  })

  it('has words for every choice', () => {
    expect(Object.keys(INTAKE_SUBMITTER_LABELS).sort()).toEqual([...INTAKE_SUBMITTERS].sort())
    expect(Object.keys(INTAKE_FUNDING_LABELS).sort()).toEqual([...INTAKE_FUNDING_TYPES].sort())
    expect(Object.keys(INTAKE_START_LABELS).sort()).toEqual([...INTAKE_START_TIMINGS].sort())
  })
})
