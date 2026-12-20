// The form engine's vocabulary (S1 step 9 revision, 2026-09-25). A form is DATA:
// steps of fields, each field of a KIND, submitted to a CONTRACT ENTRY. The web app
// renders any definition with one wizard and one component per field kind; the
// validation comes from the contract entry's schema. No UI framework here (P-7).
import type { Contract, ContractDef } from "@remonta/api-contract";

/** Where a form is sent: apps/api, and the reCAPTCHA site key its public entries need. */
export type Backend = { apiBaseUrl: string; recaptchaSiteKey: string };

interface FieldBase {
  /** The contract body field this fills (also the key in the form state). */
  name: string;
  label?: string;
  hint?: string;
  /** Never written to the draft kept on the device (passwords). */
  neverSaved?: boolean;
  /** Disabled until this form-state key holds a value. */
  enabledWhen?: string;
  /** Not shown at all until this form-state key holds a value, e.g. the password until the email is verified. */
  visibleWhen?: string;
  /**
   * Shown only while `field` (a choice) holds one of `in` (client-intake U2): e.g. the participant's name unless the
   * person fills the form in for themselves. A hidden field is neither validated nor sent.
   */
  showWhen?: { field: string; in: readonly string[] };
}

/** One option of a `choice` field: `value` is what the contract receives. */
export interface ChoiceOption {
  value: string;
  label: string;
  hint?: string;
}

export type FieldDef =
  | (FieldBase & { kind: "text" })
  | (FieldBase & { kind: "email" })
  | (FieldBase & { kind: "phone" })
  | (FieldBase & { kind: "password"; strengthMeter?: boolean })
  | (FieldBase & { kind: "locality"; placeholder?: string })
  /** One of a fixed list (client-intake U2); every option value must be one the contract accepts. */
  | (FieldBase & { kind: "choice"; options: readonly ChoiceOption[] })
  /** Free text over several lines (client-intake U2); `maxLength` shows a counter (the contract holds the rule). */
  | (FieldBase & { kind: "longText"; maxLength: number; placeholder?: string })
  /** Services, and the sub-categories chosen for them (a second contract field). */
  | (FieldBase & {
      kind: "services";
      subcategoriesName: string;
      title?: string;
      /** Words shown under the list while any of `whenAny` (service ids) is ticked; display only, never sent (worker-tools UR-10). */
      notes?: readonly { whenAny: readonly string[]; text: string }[];
      /** At most this many services on this form (the contract may allow more): 1 = once one is picked, the others are off until it is un-picked. */
      max?: number;
      /**
       * Shown when a picked service has required documents (the platform's list, the one its dashboard asks for):
       * `text` (`{service}` is the service's name), the documents, then `after`; `unavailable` in place of `text` and
       * the list when they cannot be loaded.
       */
      documentsNotice?: { title: string; text: string; after: string; unavailable: string; button: string };
    })
  /**
   * A photo uploaded straight to storage (U3): `ticketEntry` names the key the browser
   * may fill, `confirmEntry` checks what landed; the staged id is the value.
   */
  | (FieldBase & { kind: "photo"; ticketEntry: string; confirmEntry: string })
  | (FieldBase & { kind: "consent"; statement: string; paragraphs?: string[] })
  /**
   * The signed Contractor Agreement (signup-abn-agreement U2): the platform draws the dashboard's agreement, builds the
   * signed PDF and uploads it by `ticketEntry` (no confirm); the value is `{ uploadId, fileName, abn }`. `nameFrom`:
   * the fields whose values start the agreement's name (first, last).
   */
  | (FieldBase & { kind: "agreement"; ticketEntry: string; nameFrom: readonly [string, string] })
  /**
   * A code emailed to the `for` field's address and checked before the step can
   * continue. The value is the proof the sign-up sends: the code and its signed
   * ticket. Changing the address resets it.
   */
  | (FieldBase & {
      kind: "emailCode";
      for: string;
      sendEntry: string;
      verifyEntry: string;
      /** Asked when typing pauses on a valid address or the field loses focus; the code can be sent only for an available address. */
      availabilityEntry?: string;
    });

export type FieldKind = FieldDef["kind"];

/** What the ticket entry answers: where to POST the file and the signed form fields to send with it. */
export interface UploadTarget {
  url: string;
  method: "POST";
  fields: Record<string, string>;
  fileField: string;
}

export type UploadProgress = { sent: number; total: number } | "indeterminate";

/** A transport failure the engine may retry; `policyRefused` = storage rejected the ticket (expired or constraint). */
export class UploadError extends Error {
  constructor(
    readonly status: number,
    readonly policyRefused: boolean,
    message = `upload failed (${status || "network"})`,
  ) {
    super(message);
    this.name = "UploadError";
  }
}

/** The browser transport (apps/app implements it with XMLHttpRequest; the engine stays DOM-free, P-7). */
export interface Uploader {
  upload(file: Blob, target: UploadTarget, opts: { onProgress?: (sent: number, total: number) => void; signal?: AbortSignal }): Promise<void>;
}

export interface StepDef {
  /** Shown as the step heading; omit when the fields carry their own headings. */
  title?: string;
  fields: FieldDef[];
}

export type SubmitResult =
  | { ok: true }
  | { ok: false; kind: "invalid"; fields: Record<string, string[]> }
  | { ok: false; kind: "failed"; message: string };

export interface FormDefinition<C extends ContractDef = ContractDef> {
  /** Stable id: the draft key, analytics. Bump the suffix when the steps change shape. */
  id: string;
  contract: Contract<C>;
  /** The entry that receives the submission. Its body schema is the validation. */
  submitEntry: keyof C & string;
  /** reCAPTCHA v3 action, fetched fresh for every attempt. */
  captcha?: string;
  /** Body fields the form sets itself, e.g. the consent wording version. */
  constants?: Record<string, unknown>;
  /** Body fields taken from the page URL: { zohoLeadId: "id" } reads ?id=. */
  fromQuery?: Record<string, string>;
  /** `notice`: shown in a dialog when the intro's button is pressed; `proceed` starts the form, `cancel` closes it. */
  intro?: { title: string; text: string; button: string; notice?: { title: string; text: string; proceed: string; cancel: string } };
  steps: StepDef[];
  successRedirect: string;
  /** The last step's button (client-intake U2: "Submit"); the renderer's default is the sign-up's. */
  submitLabel?: string;
  /** One line above every step, e.g. that no account is needed. */
  lead?: string;
}
