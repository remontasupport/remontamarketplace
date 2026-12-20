// The client intake (client-intake U2), as DATA: a person looking for support, or someone acting for them, leaves basic
// details without an account. The rules come from apps/api's contract entry (`submitClientIntake`); the words for each
// choice from @remonta/schemas, which the team's email repeats. Docs: docs/intake/README.md.
import { intakeContract } from "@remonta/api-contract";
import { defineForm, type ChoiceOption } from "@remonta/form-engine";
import {
  INTAKE_CONSENT_WORDING_VERSION,
  INTAKE_FUNDING_LABELS,
  INTAKE_FUNDING_TYPES,
  INTAKE_NOTE_MAX,
  INTAKE_START_LABELS,
  INTAKE_START_TIMINGS,
  INTAKE_SUBMITTER_LABELS,
  INTAKE_SUBMITTERS,
} from "@remonta/schemas/schema/clientIntakeSchema";

const options = <T extends string>(values: readonly T[], labels: Readonly<Record<T, string>>): ChoiceOption[] => values.map((value) => ({ value, label: labels[value] }));

const forSomeoneElse = { field: "submittedBy", in: ["FAMILY", "COORDINATOR"] } as const;

export const INTAKE_THANK_YOU = "/get-started/thank-you";

export const clientIntakeForm = defineForm({
  id: "client-intake-v1",
  contract: intakeContract,
  submitEntry: "submitClientIntake",
  captcha: "client_intake",
  constants: { consentWordingVersion: INTAKE_CONSENT_WORDING_VERSION },
  successRedirect: INTAKE_THANK_YOU,
  // Not a sign-up: no account, no password. The answers go to the client care team.
  submitLabel: "Submit",
  lead: "No account needed. Tell us what support you need and our client care team will contact you within 1 business day.",
  steps: [
    {
      title: "Who is this support for?",
      fields: [
        { name: "submittedBy", kind: "choice", label: "I'm filling this in as", options: options(INTAKE_SUBMITTERS, INTAKE_SUBMITTER_LABELS) },
        { name: "organisationName", kind: "text", label: "Organisation (optional)", showWhen: { field: "submittedBy", in: ["COORDINATOR"] } },
        { name: "participantFirstName", kind: "text", label: "Participant's first name", showWhen: forSomeoneElse },
        { name: "participantLastName", kind: "text", label: "Participant's last name", showWhen: forSomeoneElse },
      ],
    },
    {
      title: "Your contact details",
      fields: [
        { name: "firstName", kind: "text", label: "First name" },
        { name: "lastName", kind: "text", label: "Last name" },
        { name: "mobile", kind: "phone", label: "Mobile number", hint: "e.g. 0412 345 678" },
        { name: "email", kind: "email", label: "Email" },
      ],
    },
    {
      title: "What support is needed?",
      fields: [
        { name: "localityId", kind: "locality", label: "Suburb where support is needed", placeholder: "Search suburb or postcode" },
        { name: "services", kind: "services", subcategoriesName: "serviceSubcategories", title: "Services", hint: "Choose every service you're interested in." },
        { name: "fundingType", kind: "choice", label: "How is the support funded?", options: options(INTAKE_FUNDING_TYPES, INTAKE_FUNDING_LABELS) },
        { name: "startTiming", kind: "choice", label: "When would you like support to start?", options: options(INTAKE_START_TIMINGS, INTAKE_START_LABELS) },
      ],
    },
    {
      title: "Anything else?",
      fields: [
        {
          name: "note",
          kind: "longText",
          label: "Anything else we should know? (optional)",
          hint: "For example, days and times, preferences for a worker, or access needs. Please don't include medical details.",
          maxLength: INTAKE_NOTE_MAX,
        },
        {
          name: "consentContact",
          kind: "consent",
          label: "Consent to be contacted",
          paragraphs: ["Remonta's client care team will use these details to contact you about this request, as described in our Privacy Policy (remontaservices.com.au/policy)."],
          statement: "I agree to Remonta contacting me about this request.",
        },
      ],
    },
  ],
});
