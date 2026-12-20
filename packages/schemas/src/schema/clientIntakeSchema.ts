import * as z from 'zod'
import { accountEmailSchema, auMobileSchema, captchaTokenSchema, catalogueIdSchema, personName } from './workerRegistrationSchema'

/**
 * The client intake (client-intake U1): a person looking for support, or someone acting for them, leaves basic details
 * without an account. POST /v1/intakes/client. Docs: docs/intake/README.md.
 */

/** The consent wording shown on the intake form. Bump it when the wording changes. */
export const INTAKE_CONSENT_WORDING_VERSION = 'client-intake-contact-v1'

export const INTAKE_SUBMITTERS = ['SELF', 'FAMILY', 'COORDINATOR'] as const
export type IntakeSubmitter = (typeof INTAKE_SUBMITTERS)[number]

/** The `FundingType` values of the database. */
export const INTAKE_FUNDING_TYPES = ['NDIS', 'AGED_CARE', 'INSURANCE', 'PRIVATE', 'OTHER'] as const
export type IntakeFundingType = (typeof INTAKE_FUNDING_TYPES)[number]

export const INTAKE_START_TIMINGS = ['ASAP', 'WITHIN_MONTH', 'EXPLORING'] as const
export type IntakeStartTiming = (typeof INTAKE_START_TIMINGS)[number]

export const INTAKE_NOTE_MAX = 1000

/** Optional free text: trimmed; empty is "not given". */
const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .max(max * 4) // raw bound before trimming; the real rule follows
    .transform((s) => s.trim())
    .pipe(z.string().max(max, tooLong))
    .transform((s) => (s === '' ? undefined : s))
    .optional()

const intakeFields = {
  submittedBy: z.enum(INTAKE_SUBMITTERS, 'Please tell us who is filling in this form'),
  /** Coordinators only; ignored otherwise. */
  organisationName: optionalText(100, 'Organisation name must be 100 characters or fewer'),
  firstName: personName('First name'),
  lastName: personName('Last name'),
  email: accountEmailSchema,
  mobile: auMobileSchema,
  /** Required unless the person fills it in for themselves; ignored for SELF. */
  participantFirstName: personName("Participant's first name").optional(),
  participantLastName: personName("Participant's last name").optional(),
  /** An au_localities id picked from GET /v1/localities; the server checks it is current. */
  localityId: z.number('Please choose a suburb').int().positive(),
  /** Category ids; the server checks each exists. */
  services: z
    .array(catalogueIdSchema)
    .min(1, 'Please select at least one service')
    .max(10)
    .refine((s) => new Set(s).size === s.length, 'Each service can be selected once'),
  /** Subcategory ids; the server checks each belongs to a chosen service. */
  serviceSubcategories: z
    .array(catalogueIdSchema)
    .max(30)
    .refine((s) => new Set(s).size === s.length, 'Each category can be selected once')
    .optional(),
  fundingType: z.enum(INTAKE_FUNDING_TYPES, 'Please tell us how the support is funded'),
  startTiming: z.enum(INTAKE_START_TIMINGS, 'Please tell us when you would like support to start'),
  note: optionalText(INTAKE_NOTE_MAX, `Please keep this to ${INTAKE_NOTE_MAX} characters or fewer`),
  consentContact: z.literal(true, 'Please agree to be contacted'),
  consentWordingVersion: z.literal(INTAKE_CONSENT_WORDING_VERSION),
}

/** Rules across fields: who the participant is, when someone else fills it in. */
function participantNamed(v: { submittedBy: IntakeSubmitter; participantFirstName?: string; participantLastName?: string }, ctx: z.RefinementCtx) {
  if (v.submittedBy === 'SELF') return
  if (!v.participantFirstName) ctx.addIssue({ code: 'custom', path: ['participantFirstName'], message: "Participant's first name is required" })
  if (!v.participantLastName) ctx.addIssue({ code: 'custom', path: ['participantLastName'], message: "Participant's last name is required" })
}

/** What the person fills in on the form. */
export const clientIntakeFormSchema = z.strictObject(intakeFields).superRefine(participantNamed)

/** The request the form sends: the form plus the reCAPTCHA v3 token. */
export const clientIntakeSchema = z.strictObject({ ...intakeFields, captchaToken: captchaTokenSchema }).superRefine(participantNamed)

export type ClientIntakeRequest = z.input<typeof clientIntakeSchema>
/** What the server works with, after normalisation. */
export type ClientIntake = z.output<typeof clientIntakeSchema>

/** The words for each choice: the form shows them and the team's email repeats them. */
export const INTAKE_SUBMITTER_LABELS: Readonly<Record<IntakeSubmitter, string>> = {
  SELF: 'Myself',
  FAMILY: 'A family member or carer',
  COORDINATOR: 'A support coordinator',
}

export const INTAKE_FUNDING_LABELS: Readonly<Record<IntakeFundingType, string>> = {
  NDIS: 'NDIS',
  AGED_CARE: 'Aged care',
  INSURANCE: 'Insurance (e.g. TAC, icare, WorkCover)',
  PRIVATE: 'Private (self-funded)',
  OTHER: 'Other',
}

export const INTAKE_START_LABELS: Readonly<Record<IntakeStartTiming, string>> = {
  ASAP: 'As soon as possible',
  WITHIN_MONTH: 'Within a month',
  EXPLORING: 'Just exploring options',
}
