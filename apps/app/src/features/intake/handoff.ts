// client-intake: after an intake, "Create your account" opens the client sign-up (/registration/clients) with what the
// person already told us, so they are not asked again. The answers stay in this browser tab (sessionStorage), never in
// a link or on the server, and expire after an hour; the sign-up clears them once the account is made.
import type { ClientFormData } from "@remonta/schemas/schema/clientFormSchema";

const KEY = "remonta:intake-handoff";
const MAX_AGE_MS = 60 * 60 * 1000;

/** The sign-up fields an intake can fill. */
export type IntakeHandoff = Pick<ClientFormData, "completingFormAs" | "firstName" | "lastName" | "email" | "phoneNumber" | "organisationName" | "fundingType">;

type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const WHO: Record<string, IntakeHandoff["completingFormAs"]> = { SELF: "self", FAMILY: "client", COORDINATOR: "coordinator" };
const FUNDING: Record<string, NonNullable<IntakeHandoff["fundingType"]>> = { NDIS: "ndis", AGED_CARE: "aged-care", INSURANCE: "insurance", PRIVATE: "private", OTHER: "other" };
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The intake's values, in the sign-up's words. Null when the intake did not say who is filling it in. */
export function handoffFromIntake(values: Record<string, unknown>): IntakeHandoff | null {
  const completingFormAs = WHO[text(values.submittedBy)];
  if (!completingFormAs) return null;
  return {
    completingFormAs,
    firstName: text(values.firstName),
    lastName: text(values.lastName),
    email: text(values.email),
    phoneNumber: text(values.mobile),
    organisationName: completingFormAs === "coordinator" ? text(values.organisationName) : "",
    fundingType: FUNDING[text(values.fundingType)],
  };
}

export function saveIntakeHandoff(storage: KeyValue, values: Record<string, unknown>, now = Date.now()): void {
  const handoff = handoffFromIntake(values);
  try {
    if (handoff) storage.setItem(KEY, JSON.stringify({ savedAt: now, handoff }));
  } catch {
    // Storage full or blocked: the sign-up simply starts empty.
  }
}

export function loadIntakeHandoff(storage: KeyValue, now = Date.now()): IntakeHandoff | null {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const { savedAt, handoff } = JSON.parse(raw) as { savedAt?: number; handoff?: IntakeHandoff };
    if (typeof savedAt !== "number" || now - savedAt > MAX_AGE_MS || !handoff || !Object.values(WHO).includes(handoff.completingFormAs)) {
      storage.removeItem(KEY);
      return null;
    }
    return handoff;
  } catch {
    return null;
  }
}

export function clearIntakeHandoff(storage: KeyValue): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}

/**
 * Where the sign-up opens: step 3 on every path. For someone acting for another person that is funding and
 * relationship (the intake does not ask the relationship); for the others it is the account step.
 */
export const HANDOFF_START_STEP = 3;
