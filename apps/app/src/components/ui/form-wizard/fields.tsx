"use client";

// Presentational field components for the form engine, one per field KIND.
// Props in, callbacks out: no fetching, no validation rules, no form library.
// The rules live in @remonta/form-engine; the wiring in features/forms.
import { useState } from "react";
import { AlertTriangle, Eye, EyeOff, Info, Loader2, Search, Check } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import PhotoUpload from "@/components/forms/fields/PhotoUpload";
import { ACCEPTED_IMAGE_TYPES } from "@remonta/schemas/image-type";
import type { UploadProgress } from "@remonta/form-engine";
import { CategorySubcategoriesDialog } from "@/components/forms/workerRegistration/CategorySubcategoriesDialog";
import { serviceLabel } from "@/lib/serviceLabel";

export function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-red-500 text-sm font-poppins mt-1">{message}</p> : null;
}

// ---- text, email, phone ------------------------------------------------------------

export interface TextFieldProps {
  label: string;
  hint?: string;
  type?: "text" | "email" | "tel";
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  error?: string;
  autoComplete?: string;
  /** e.g. the password until the email is verified. */
  disabled?: boolean;
  disabledHint?: string;
}

export function TextField({ label, hint, type = "text", value, onChange, onBlur, error, autoComplete, disabled }: TextFieldProps) {
  return (
    <div>
      <Label className="text-base font-poppins font-semibold text-gray-900">{label}</Label>
      {hint && <p className="text-sm text-gray-600 font-poppins mt-1">{hint}</p>}
      <Input type={type} className="text-base font-poppins mt-2" value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={!!error} disabled={disabled} />
      <FieldError message={error} />
    </div>
  );
}

// ---- choice (client-intake U2) ------------------------------------------------------

export interface ChoiceFieldProps {
  label: string;
  hint?: string;
  options: readonly { value: string; label: string; hint?: string }[];
  value: string;
  onChange: (v: string) => void;
  error?: string;
  name: string;
}

/** One of a few options, as cards: a radio group, so the arrow keys move between them and a screen reader says which is picked. */
export function ChoiceField({ label, hint, options, value, onChange, error, name }: ChoiceFieldProps) {
  return (
    <fieldset aria-invalid={!!error}>
      <legend className="text-base font-poppins font-semibold text-gray-900">{label}</legend>
      {hint && <p className="text-sm text-gray-600 font-poppins mt-1">{hint}</p>}
      <div role="radiogroup" className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const picked = o.value === value;
          return (
            <label
              key={o.value}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-poppins transition-colors ${picked ? "border-[#0C1628] bg-[#0C1628]/5" : "border-gray-200 hover:border-gray-400"}`}
            >
              <input type="radio" name={name} value={o.value} checked={picked} onChange={() => onChange(o.value)} className="mt-1 accent-[#0C1628]" />
              <span>
                <span className="block text-sm font-medium text-gray-900">{o.label}</span>
                {o.hint && <span className="block text-xs text-gray-600 mt-0.5">{o.hint}</span>}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError message={error} />
    </fieldset>
  );
}

// ---- long text (client-intake U2) --------------------------------------------------

export function LongTextField({ label, hint, value, onChange, onBlur, error, maxLength, placeholder }: Omit<TextFieldProps, "type" | "autoComplete" | "disabled" | "disabledHint"> & { maxLength: number; placeholder?: string }) {
  const over = value.length > maxLength;
  return (
    <div>
      <Label className="text-base font-poppins font-semibold text-gray-900">{label}</Label>
      {hint && <p className="text-sm text-gray-600 font-poppins mt-1">{hint}</p>}
      <Textarea className="text-base font-poppins mt-2 min-h-28" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={!!error || over} />
      <p className={`text-xs font-poppins mt-1 text-right ${over ? "text-red-500" : "text-gray-500"}`} aria-live="polite">
        {value.length} / {maxLength}
      </p>
      <FieldError message={error} />
    </div>
  );
}

// ---- password ----------------------------------------------------------------------

/** Display-only strength estimate; the real rule is the schema's. */
export function passwordStrength(pwd: string): number {
  if (!pwd) return 0;
  let s = 0;
  if (pwd.length >= 8) s += 25;
  if (/[a-z]/.test(pwd)) s += 25;
  if (/[A-Z]/.test(pwd)) s += 25;
  if (/[0-9]/.test(pwd)) s += 12.5;
  if (/[@!#$%^&*(),.?":{}|<>]/.test(pwd)) s += 12.5;
  return Math.min(s, 100);
}

export function PasswordField({ label, hint, value, onChange, onBlur, error, strengthMeter, disabled, disabledHint }: Omit<TextFieldProps, "type"> & { strengthMeter?: boolean }) {
  const [show, setShow] = useState(false);
  const strength = passwordStrength(value);
  return (
    <div>
      <Label className="text-base font-poppins font-semibold text-gray-900">{label}</Label>
      {hint && <p className="text-sm text-gray-600 font-poppins mt-1">{hint}</p>}
      {disabled && disabledHint && (
        <p role="status" className="text-sm text-amber-700 font-poppins mt-1">
          {disabledHint}
        </p>
      )}
      <div className="relative mt-2">
        <Input type={show ? "text" : "password"} autoComplete="new-password" className="text-base font-poppins pr-12" value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={!!error} disabled={disabled} />
        <button
          type="button"
          onClick={() => setShow(!show)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-600 hover:text-purple-700 flex items-center gap-1 text-sm font-poppins font-medium"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span>{show ? "Hide" : "Show"}</span>
        </button>
      </div>
      {strengthMeter && value && (
        <div className="mt-2">
          <span className="text-sm font-poppins text-gray-700">Strength:</span>
          <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
            <div className={`h-2 rounded-full transition-all duration-300 ${strength < 50 ? "bg-red-500" : strength < 75 ? "bg-yellow-500" : "bg-green-500"}`} style={{ width: `${strength}%` }} />
          </div>
        </div>
      )}
      {value && value.length < 8 && (
        <div className="flex items-start gap-2 mt-2 text-gray-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <p className="text-sm font-poppins">Use 8 characters or more for your password.</p>
        </div>
      )}
      <FieldError message={error} />
    </div>
  );
}

// ---- locality ----------------------------------------------------------------------

export interface LocalityOption {
  id: number | null;
  name: string;
  state: string;
  postcode: string;
}

export const localityLabel = (l: LocalityOption) => `${l.name}, ${l.state} ${l.postcode}`;

/**
 * What the suburb box shows (fix 2026-10-14): while the person is typing, exactly what they typed -- empty
 * included, so a chosen suburb can be cleared to search again (it used to jump back the moment the text was
 * empty); otherwise the chosen suburb, or the search text when none is chosen. Pure, tested.
 */
export function localityInputText(state: { editing: boolean; query: string; value: LocalityOption | null }): string {
  if (state.editing) return state.query;
  return state.value ? localityLabel(state.value) : state.query;
}

export interface LocalityFieldProps {
  label: string;
  /** The picked suburb, or null. */
  value: LocalityOption | null;
  query: string;
  onQueryChange: (q: string) => void;
  suggestions: LocalityOption[];
  loading: boolean;
  onPick: (l: LocalityOption) => void;
  error?: string;
  placeholder?: string;
  /** No required mark. */
  optional?: boolean;
}

export function LocalityField({ label, value, query, onQueryChange, suggestions, loading, onPick, error, placeholder = "Search", optional = false }: LocalityFieldProps) {
  const [open, setOpen] = useState(false);
  /** Typing since the last pick or since the box was left: the box shows the typed text, not the chosen suburb. */
  const [editing, setEditing] = useState(false);
  return (
    <div>
      <Label className="text-lg font-poppins font-medium">
        {label}
        {!optional && <span className="text-red-500">*</span>}
      </Label>
      <div
        className="relative mt-2"
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setOpen(false);
          // Left without picking: the chosen suburb stands (nothing changed), and the next search starts empty.
          if (editing && value) onQueryChange("");
          setEditing(false);
        }}
      >
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 z-10" />
        {loading && <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5 animate-spin z-10" />}
        <Input
          placeholder={placeholder}
          className="text-lg font-poppins pl-10 pr-10"
          value={localityInputText({ editing, query, value })}
          onChange={(e) => {
            setEditing(true);
            onQueryChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          aria-invalid={!!error}
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
        />
        {open && suggestions.length > 0 && (
          <div role="listbox" className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
            {suggestions.map((s, i) => (
              <button
                key={`${s.name}-${s.postcode}-${i}`}
                type="button"
                role="option"
                aria-selected={false}
                className="w-full text-left px-4 py-3 hover:bg-gray-100 transition-colors border-b last:border-b-0 font-poppins"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setOpen(false);
                  setEditing(false);
                  onPick(s);
                }}
              >
                <span className="text-gray-900 font-medium">{localityLabel(s)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <FieldError message={error} />
    </div>
  );
}

// ---- services ----------------------------------------------------------------------

export interface ServiceOption {
  id: string;
  title: string;
  description: string;
  hasSubServices?: boolean;
}
export interface ServiceCategory {
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
}

/** One group of a service's requirements, as the dashboard names it (Compliance, Trainings, ...). */
export interface ServiceRequirementGroup {
  title: string;
  items: { name: string; ifApplicable: boolean }[];
}

/** One service only (the sign-up, 2026-11-19): with one picked, every other option is off until it is un-picked. */
export function optionLocked(single: boolean | undefined, services: readonly string[], optionId: string): boolean {
  return !!single && services.length > 0 && !services.includes(optionId);
}

export interface ServicesFieldProps {
  title: string;
  hint?: string;
  options: ServiceOption[];
  categories?: ServiceCategory[];
  services: string[];
  subcategories: string[];
  onChange: (services: string[], subcategories: string[]) => void;
  error?: string;
  /** Notes shown under the list while any of their service ids is ticked (worker-tools UR-10). */
  notes?: readonly { whenAny: readonly string[]; text: string }[];
  /** One service only: with one picked, the others are dimmed and cannot be picked. */
  single?: boolean;
  /** Shown when a picked service has required documents; `{service}` in `text` is its name. */
  documentsNotice?: { title: string; text: string; after: string; unavailable: string; button: string };
  /**
   * What a service with its chosen sub-categories will ask for, in the dashboard's groups (the glue asks apps/api).
   * null: unknown (the notice then points to the dashboard without a list).
   */
  requirementsOf?: (category: ServiceCategory, subcategories: readonly string[]) => Promise<ServiceRequirementGroup[] | null>;
}

/** The notes to show for the ticked services, in their declared order. */
export function notesFor(notes: ServicesFieldProps["notes"], services: readonly string[]): string[] {
  return (notes ?? []).filter((n) => n.whenAny.some((id) => services.includes(id))).map((n) => n.text);
}

/** Ticking or unticking a service; null = open the sub-category dialog instead. */
export function toggleService(option: ServiceOption, category: ServiceCategory | undefined, services: string[], subcategories: string[]): { services: string[]; subcategories: string[] } | null {
  const picked = services.includes(option.id);
  if (option.hasSubServices && category && category.subcategories.length > 0) {
    if (!picked) return null;
    return { services: services.filter((s) => s !== option.id), subcategories: subcategories.filter((id) => !category.subcategories.some((c) => c.id === id)) };
  }
  return { services: picked ? services.filter((s) => s !== option.id) : [...services, option.id], subcategories };
}

/** Saving the dialog: the service is picked exactly when at least one of its sub-categories is. */
export function saveSubcategories(category: ServiceCategory, chosen: string[], services: string[], subcategories: string[]): { services: string[]; subcategories: string[] } {
  const others = subcategories.filter((id) => !category.subcategories.some((c) => c.id === id));
  const withoutIt = services.filter((s) => s !== category.id);
  return { services: chosen.length > 0 ? [...withoutIt, category.id] : withoutIt, subcategories: [...others, ...chosen] };
}

/**
 * Which sub-categories belong to which service is derived from the value, so
 * nothing is duplicated in local state: a service with sub-categories is picked
 * through its dialog, and un-picking it drops its sub-categories.
 */
/** A field whose options are still arriving: a spinner, with the label for screen readers only. */
export function FieldLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="flex justify-center py-8">
      <Loader2 className="w-8 h-8 text-primary animate-spin" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ServicesField({ title, hint, options, categories, services, subcategories, onChange, error, notes, single, documentsNotice, requirementsOf }: ServicesFieldProps) {
  const [dialogFor, setDialogFor] = useState<ServiceCategory | null>(null);
  // The notice: "loading" while apps/api answers, null groups when it could not.
  const [notice, setNotice] = useState<{ service: string; groups: ServiceRequirementGroup[] | null | "loading" } | null>(null);
  const subsOf = (c: ServiceCategory) => subcategories.filter((id) => c.subcategories.some((s) => s.id === id));

  /** Applies a change; when it adds a service, the notice lists what the dashboard will ask for it. */
  const apply = (next: { services: string[]; subcategories: string[] }) => {
    onChange(next.services, next.subcategories);
    const added = next.services.find((s) => !services.includes(s));
    const category = added ? categories?.find((c) => c.id === added) : undefined;
    if (!documentsNotice || !category || !requirementsOf) return;
    setNotice({ service: serviceLabel(category.name), groups: "loading" });
    void requirementsOf(category, next.subcategories.filter((id) => category.subcategories.some((s) => s.id === id))).then((groups) =>
      // Nothing to ask for: no notice. Otherwise the list (or, when unknown, the pointer to the dashboard).
      setNotice((n) => (n?.service !== serviceLabel(category.name) ? n : groups && groups.length === 0 ? null : { service: serviceLabel(category.name), groups })),
    );
  };

  const toggle = (option: ServiceOption) => {
    if (optionLocked(single, services, option.id)) return;
    const category = categories?.find((c) => c.id === option.id);
    const next = toggleService(option, category, services, subcategories);
    if (!next) return setDialogFor(category ?? null);
    apply(next);
  };

  const saveDialog = (chosen: string[]) => {
    if (!dialogFor) return;
    apply(saveSubcategories(dialogFor, chosen, services, subcategories));
  };

  return (
    <>
      <div className="mb-6">
        <h3 className="text-xl font-poppins font-semibold text-gray-900">{title}</h3>
        {hint && <p className="text-sm text-gray-600 font-poppins">{hint}</p>}
      </div>
      <div className="space-y-4">
        {options.map((option) => {
          const category = categories?.find((c) => c.id === option.id);
          const count = option.hasSubServices && category ? subsOf(category).length : 0;
          const locked = optionLocked(single, services, option.id);
          return (
            <div key={option.id} className={`border-b border-gray-200 pb-4 last:border-b-0 transition-opacity ${locked ? "opacity-40" : ""}`} aria-disabled={locked || undefined}>
              <div className="flex items-start space-x-3">
                <Checkbox id={option.id} checked={services.includes(option.id)} disabled={locked} onCheckedChange={() => toggle(option)} className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor={option.id} className={`text-base font-poppins font-semibold text-gray-900 ${locked ? "cursor-not-allowed" : "cursor-pointer"}`}>
                    {serviceLabel(option.title)}
                  </Label>
                  <p className="text-sm text-gray-600 font-poppins mt-1 leading-relaxed">{option.description}</p>
                  {count > 0 && (
                    <div className="mt-2 text-sm text-teal-700 font-poppins">
                      Selected: {count} {count === 1 ? "service" : "services"}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {notesFor(notes, services).map((text) => (
        <div key={text} role="note" className="mt-4 flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm font-poppins text-blue-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{text}</span>
        </div>
      ))}
      <FieldError message={error} />
      {dialogFor && (
        <CategorySubcategoriesDialog
          open={!!dialogFor}
          onOpenChange={(o) => !o && setDialogFor(null)}
          categoryName={serviceLabel(dialogFor.name)}
          subcategories={dialogFor.subcategories as never}
          selectedSubcategories={subsOf(dialogFor)}
          onSave={saveDialog}
        />
      )}
      {documentsNotice && (
        <Dialog open={notice !== null} onOpenChange={(o) => !o && setNotice(null)}>
          {/* The sign-up's notices fade in from just above (as the ABN notice). */}
          <DialogContent className="sm:max-w-md data-[state=open]:[--tw-enter-translate-x:0]! data-[state=open]:[--tw-enter-translate-y:-1.5rem]! data-[state=open]:[--tw-enter-scale:1]! data-[state=closed]:[--tw-exit-translate-x:0]! data-[state=closed]:[--tw-exit-translate-y:-1.5rem]! data-[state=closed]:[--tw-exit-scale:1]! duration-300">
            <DialogTitle className="font-cooper text-2xl text-gray-900">{documentsNotice.title}</DialogTitle>
            <DialogDescription className="font-poppins text-base text-[#0C1628]">
              {(notice?.groups === null ? documentsNotice.unavailable : documentsNotice.text).replace("{service}", notice?.service ?? "")}
            </DialogDescription>
            {notice?.groups === "loading" ? (
              <div className="flex justify-center py-4" role="status" aria-label="Loading the required documents">
                <Loader2 className="h-6 w-6 animate-spin text-gray-500" aria-hidden="true" />
              </div>
            ) : (
              <div className="max-h-[50vh] overflow-y-auto space-y-3">
                {notice?.groups?.map((g) => (
                  <div key={g.title}>
                    <p className="font-poppins text-sm font-semibold text-gray-900">{g.title}</p>
                    <ul className="list-disc pl-6 space-y-0.5 font-poppins text-sm text-gray-900">
                      {g.items.map((i) => (
                        <li key={i.name}>
                          {i.name}
                          {i.ifApplicable && <span className="text-gray-500"> (if applicable)</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            {notice?.groups !== null && <p className="font-poppins text-sm text-gray-600">{documentsNotice.after}</p>}
            <DialogFooter>
              <button type="button" onClick={() => setNotice(null)} className="bg-[#0C1628] hover:bg-[#1a2740] text-white px-4 py-2 rounded-lg font-poppins font-medium text-sm">
                {documentsNotice.button}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

// ---- photo -------------------------------------------------------------------------

export interface PhotoFieldProps {
  label: string;
  hint?: string;
  /** A displayable URL, if there is one (the wizard passes the kept thumbnail). */
  previewUrl?: string;
  /** Uploads and returns the value to keep. The wizard always passes the apps/api stager; omitted = PhotoUpload's own default, used by other screens. */
  upload?: (file: File) => Promise<string>;
  onChange: (value: string | null) => void;
  onUploadStart?: () => void;
  onUploadEnd?: () => void;
  /** A value exists but there is no preview (e.g. restored after a reload). */
  alreadyUploaded?: boolean;
  error?: string;
  /** The direct upload's progress (U3): bytes during the transfer, indeterminate around it, null when idle. */
  progress?: UploadProgress | null;
}

/** The sign-up accepts these; HEIC is not listed, so iPhones hand over JPEG instead (R7.5). */
export const SIGNUP_PHOTO_ACCEPT = ACCEPTED_IMAGE_TYPES.join(",");
export const SIGNUP_PHOTO_TYPE_MESSAGE = "Please choose a JPEG, PNG or WebP photo.";

export function PhotoField({ label, hint, previewUrl, upload, onChange, onUploadStart, onUploadEnd, alreadyUploaded, error, progress }: PhotoFieldProps) {
  return (
    <div>
      <Label className="text-lg font-poppins font-medium">
        {label} <span className="text-red-500">*</span>
      </Label>
      {hint && <p className="text-sm font-poppins text-gray-600 mt-1 mb-3">{hint}</p>}
      <PhotoUpload
        currentPhoto={previewUrl || null}
        onPhotoChange={onChange}
        onUploadStart={onUploadStart}
        onUploadEnd={onUploadEnd}
        maxSizeMB={10}
        error={error}
        upload={upload}
        accept={SIGNUP_PHOTO_ACCEPT}
        allowedTypes={ACCEPTED_IMAGE_TYPES}
        typeErrorMessage={SIGNUP_PHOTO_TYPE_MESSAGE}
        progress={progress ?? null}
      />
      {alreadyUploaded && !previewUrl && <p className="text-sm font-poppins text-green-700 mt-2">Your photo is already uploaded. You can choose a different one if you like.</p>}
    </div>
  );
}

// ---- consent -----------------------------------------------------------------------

export interface ConsentFieldProps {
  label: string;
  paragraphs?: string[];
  statement: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  id: string;
}

export function ConsentField({ label, paragraphs = [], statement, checked, onChange, error, id }: ConsentFieldProps) {
  return (
    <div>
      <Label className="text-lg font-poppins font-medium">
        {label} <span className="text-red-500">*</span>
      </Label>
      <Card className="mt-2 p-4 border border-gray-200">
        {paragraphs.map((p, i) => (
          <p key={i} className="text-sm font-poppins text-gray-700 mb-3">
            {p}
          </p>
        ))}
        <div className="flex items-start space-x-2">
          <Checkbox id={id} checked={checked} onCheckedChange={(c) => onChange(!!c)} />
          <Label htmlFor={id} className="text-sm font-poppins">
            {statement}
          </Label>
        </div>
      </Card>
      <FieldError message={error} />
    </div>
  );
}

// ---- email code --------------------------------------------------------------------

export type EmailCodeStatus = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; resendInSeconds: number } | { kind: "verifying" } | { kind: "verified" };
/** Whether the address can sign up: asked when the field loses focus. "unavailable" = the check itself failed (fail open). */
export type EmailAvailability = "unknown" | "checking" | "available" | "taken" | "unavailable";

export interface EmailCodeFieldProps {
  label: string;
  hint?: string;
  /** The address the code goes to; the button is disabled while it is empty. */
  email: string;
  status: EmailCodeStatus;
  code: string;
  onCodeChange: (code: string) => void;
  onSend: () => void;
  onVerify: () => void;
  /** The last outcome to show: a wrong code, a send failure. */
  message?: string | null;
  /** The form's own validation message ("Please verify your email address"). */
  error?: string;
  availability?: EmailAvailability;
  /** Where "sign in instead" goes when the address is taken. */
  signInHref?: string;
}

export function EmailCodeField({ label, hint, email, status, code, onCodeChange, onSend, onVerify, message, error, availability = "available", signInHref = "/login" }: EmailCodeFieldProps) {
  const busy = status.kind === "sending" || status.kind === "verifying";
  const canSend = availability === "available" || availability === "unavailable";
  const button = "bg-[#0C1628] hover:bg-[#A3DEDE] text-white px-4 py-2 rounded-lg font-poppins font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed";
  return (
    <div>
      <Label className="text-base font-poppins font-semibold text-gray-900">{label}</Label>
      {hint && <p className="text-sm text-gray-600 font-poppins mt-1">{hint}</p>}
      {status.kind === "verified" ? (
        <p role="status" className="mt-2 flex items-center gap-2 text-sm font-poppins text-green-700">
          <Check className="w-4 h-4" /> Email verified
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          {(status.kind === "sent" || status.kind === "verifying") && (
            <div className="flex gap-2">
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit code"
                className="text-base font-poppins tracking-widest max-w-[12rem]"
                value={code}
                onChange={(e) => onCodeChange(e.target.value.replace(/[^0-9 ]/g, "").slice(0, 7))}
                aria-invalid={!!message}
                aria-label="Verification code"
              />
              <button type="button" className={button} disabled={busy || code.replace(/\s/g, "").length !== 6} onClick={onVerify}>
                {status.kind === "verifying" ? "Checking..." : "Verify"}
              </button>
            </div>
          )}
          <div className="flex items-center gap-3">
            <button type="button" className={button} disabled={busy || !email || !canSend || (status.kind === "sent" && status.resendInSeconds > 0)} onClick={onSend}>
              {status.kind === "sending" ? "Sending..." : status.kind === "idle" ? "Send code" : status.kind === "sent" && status.resendInSeconds > 0 ? `Resend in ${status.resendInSeconds}s` : "Resend code"}
            </button>
            {status.kind === "sent" && (
              <span className="text-sm text-gray-600 font-poppins">
                We emailed a code to {email}. Can&apos;t see it? Check your Spam or Junk folder.
              </span>
            )}
            {status.kind === "idle" && availability === "checking" && <span className="text-sm text-gray-600 font-poppins">Checking this address...</span>}
          </div>
        </div>
      )}
      {message && (
        <p className="text-red-500 text-sm font-poppins mt-1">
          {message}
          {availability === "taken" && (
            <>
              {" "}
              <a href={signInHref} className="underline">
                Sign in
              </a>
            </>
          )}
        </p>
      )}
      <FieldError message={error} />
    </div>
  );
}
