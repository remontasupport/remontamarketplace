// Turning a definition into what a renderer needs: defaults, the validation
// schema, which step owns which field, and the api request body.
import type { ContractDef, EntryDef } from "@remonta/api-contract";
import * as z from "zod";
import { KINDS } from "./kinds";
import type { FieldDef, FormDefinition } from "./types";

/**
 * Validates a definition once, when it is declared.
 *
 * Typed against the specific contract while it is written (so `submitEntry` and
 * friends are checked), and returned as the general FormDefinition that the
 * renderer accepts: `keyof C` makes FormDefinition contravariant in C, so the
 * widening is done here, once, instead of as a cast at every use.
 */
export function defineForm<C extends ContractDef>(def: FormDefinition<C>): FormDefinition {
  const problems: string[] = [];
  const entry = def.contract.entries[def.submitEntry] as EntryDef | undefined;
  if (!entry) problems.push(`${def.submitEntry} is not in the ${def.contract.area} contract`);
  const shape = entry ? bodyShape(entry) : {};
  const keys = def.steps.flatMap((s) => s.fields.flatMap(ownedKeys));
  const dup = keys.find((k, i) => keys.indexOf(k) !== i);
  if (dup) problems.push(`${dup} appears twice`);
  for (const k of keys) if (entry && !(k in shape)) problems.push(`field ${k} is not in the ${def.submitEntry} body`);
  for (const k of [...Object.keys(def.constants ?? {}), ...Object.keys(def.fromQuery ?? {})]) {
    if (entry && !(k in shape)) problems.push(`${k} is not in the ${def.submitEntry} body`);
  }
  def.steps.forEach((s, stepIndex) => {
    for (const f of s.fields) {
      if (f.kind === "photo") {
        for (const e of [f.ticketEntry, f.confirmEntry]) if (!(e in def.contract.entries)) problems.push(`photo ${f.name}: ${e} is not in the contract`);
      }
      if (f.kind === "agreement") {
        if (!(f.ticketEntry in def.contract.entries)) problems.push(`agreement ${f.name}: ${f.ticketEntry} is not in the contract`);
        const earlier = def.steps.slice(0, stepIndex + 1).flatMap((x) => x.fields.map((y) => y.name));
        for (const n of f.nameFrom) if (!earlier.includes(n)) problems.push(`agreement ${f.name}: ${n} is not a field on this or an earlier step`);
      }
      if (f.kind === "emailCode") {
        for (const e of [f.sendEntry, f.verifyEntry, ...(f.availabilityEntry ? [f.availabilityEntry] : [])]) {
          if (!(e in def.contract.entries)) problems.push(`emailCode ${f.name}: ${e} is not in the contract`);
        }
        // The address must exist by the time the code is requested: this step or an earlier one.
        const target = def.steps.slice(0, stepIndex + 1).flatMap((x) => x.fields).find((x) => x.name === f.for);
        if (!target || target.kind !== "email") problems.push(`emailCode ${f.name}: ${f.for} is not an email field on this or an earlier step`);
      }
      if (f.kind === "choice") {
        if (f.options.length < 2) problems.push(`choice ${f.name}: needs at least two options`);
        const rule = shape[f.name];
        for (const o of f.options) if (rule && !rule.safeParse(o.value).success) problems.push(`choice ${f.name}: the contract refuses ${o.value}`);
      }
      if (f.showWhen) {
        const control = def.steps.slice(0, stepIndex + 1).flatMap((x) => x.fields).find((x) => x.name === f.showWhen!.field);
        if (!control || control.kind !== "choice") problems.push(`${f.name}: showWhen ${f.showWhen.field} is not a choice on this or an earlier step`);
        else for (const v of f.showWhen.in) if (!control.options.some((o) => o.value === v)) problems.push(`${f.name}: showWhen ${v} is not an option of ${control.name}`);
      }
      if (f.enabledWhen && !keys.includes(f.enabledWhen)) problems.push(`${f.name}: enabledWhen ${f.enabledWhen} is not a field`);
      if (f.visibleWhen && !keys.includes(f.visibleWhen)) problems.push(`${f.name}: visibleWhen ${f.visibleWhen} is not a field`);
    }
  });
  if (problems.length) throw new Error(`form ${def.id}: ${problems.join("; ")}`);
  return def as unknown as FormDefinition;
}

export function ownedKeys(f: FieldDef): string[] {
  return f.kind === "services" ? [f.name, f.subcategoriesName] : [f.name];
}

export function bodyShape(entry: EntryDef): Record<string, z.ZodType> {
  const schema = entry.body?.kind === "json" ? entry.body.schema : undefined;
  const shape = (schema as unknown as { shape?: Record<string, z.ZodType> } | undefined)?.shape;
  if (!shape) throw new Error(`${entry.path}: the body is not an object schema`);
  return shape;
}

export function defaultsOf(def: FormDefinition): Record<string, unknown> {
  return Object.assign({}, ...def.steps.flatMap((s) => s.fields.map((f) => KINDS[f.kind].defaults(f))));
}

/** Whether a field is on the form for these values (`showWhen`); a field without the rule always is. */
export function isShown(field: FieldDef, values: Record<string, unknown>): boolean {
  return !field.showWhen || field.showWhen.in.includes(values[field.showWhen.field] as string);
}

/**
 * The form-state schema: the contract's rules, field by field. A `showWhen` field is checked only while shown: its keys
 * take anything in the object, and a refinement applies its rules when the controlling choice says so. `when: () => true`
 * because Zod skips an object's refinements once any field has a type error (an empty suburb on a later step), and the
 * step being left must still see this field's message.
 */
export function formSchemaFor(def: FormDefinition): z.ZodObject {
  const contractShape = bodyShape(def.contract.entries[def.submitEntry] as EntryDef);
  const fields = def.steps.flatMap((s) => s.fields);
  const always = fields.filter((f) => !f.showWhen).map((field) => KINDS[field.kind].schemas({ field, contractShape }));
  const conditional = fields.filter((f) => f.showWhen).map((field) => ({ field, rules: KINDS[field.kind].schemas({ field, contractShape }) }));
  const loose = conditional.flatMap(({ rules }) => Object.keys(rules).map((k) => ({ [k]: z.unknown() })));
  let schema = z.object(Object.assign({}, ...always, ...loose));
  for (const { field, rules } of conditional) {
    for (const [key, rule] of Object.entries(rules)) {
      const message = (v: Record<string, unknown>) => rule.safeParse(v[key]).error?.issues[0]?.message;
      schema = schema.refine((v) => !isShown(field, v) || rule.safeParse(v[key]).success, {
        path: [key],
        when: () => true,
        error: (issue) => message(issue.input as Record<string, unknown>) ?? "Please check this field",
      });
    }
  }
  return schema;
}

/** The keys validated when leaving step `index` (0-based). */
export function keysOfStep(def: FormDefinition, index: number): string[] {
  return def.steps[index]?.fields.flatMap(ownedKeys) ?? [];
}

/** The step (0-based) that owns a key, e.g. to go back to a field the server rejected. */
export function stepOfKey(def: FormDefinition, key: string): number {
  const i = def.steps.findIndex((s) => s.fields.some((f) => ownedKeys(f).includes(key)));
  return i < 0 ? def.steps.length - 1 : i;
}

/** Keys never kept in the on-device draft. */
export function neverSavedKeys(def: FormDefinition): string[] {
  return def.steps.flatMap((s) => s.fields.filter((f) => f.neverSaved).flatMap(ownedKeys));
}

/**
 * Values that no longer hold once another changes: an email verification is for
 * one address, so editing the address clears it (and disables what depended on it).
 */
export function resetsOf(def: FormDefinition): { when: string; reset: string }[] {
  return def.steps.flatMap((s) => s.fields.filter((f) => f.kind === "emailCode").map((f) => ({ when: (f as Extract<FieldDef, { kind: "emailCode" }>).for, reset: f.name })));
}

/** The api request body: constants, URL values, then each field's contribution. */
export function toRequestBody(def: FormDefinition, values: Record<string, unknown>, query: URLSearchParams): Record<string, unknown> {
  const fromQuery = Object.fromEntries(
    Object.entries(def.fromQuery ?? {})
      .map(([key, param]) => [key, query.get(param)] as const)
      .filter(([, v]) => v !== null && v !== ""),
  );
  // A hidden field sends nothing, whatever was typed before it was hidden.
  const fields = def.steps.flatMap((s) => s.fields.filter((f) => isShown(f, values)).map((f) => KINDS[f.kind].toBody(f, values)));
  return Object.assign({}, def.constants ?? {}, fromQuery, ...fields);
}
