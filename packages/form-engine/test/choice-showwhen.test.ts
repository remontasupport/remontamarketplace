// client-intake U2: the `choice` and `longText` kinds, and `showWhen` (a field shown, checked and sent only for some
// options of a choice), on the real intake contract.
import { intakeContract } from "@remonta/api-contract";
import { INTAKE_CONSENT_WORDING_VERSION } from "@remonta/schemas/schema/clientIntakeSchema";
import { describe, expect, it } from "vitest";
import { defaultsOf, defineForm, formSchemaFor, isShown, keysOfStep, toRequestBody, type FieldDef } from "../src/index";

const whoOptions = [
  { value: "SELF", label: "Myself" },
  { value: "FAMILY", label: "Family" },
  { value: "COORDINATOR", label: "Coordinator" },
];
const who: FieldDef = { kind: "choice", name: "submittedBy", options: whoOptions };
const someoneElse = { field: "submittedBy", in: ["FAMILY", "COORDINATOR"] } as const;

function form(extra: Partial<Record<"who" | "org", FieldDef>> = {}) {
  return defineForm({
    id: "intake-test",
    contract: intakeContract,
    submitEntry: "submitClientIntake",
    constants: { consentWordingVersion: INTAKE_CONSENT_WORDING_VERSION },
    steps: [
      {
        fields: [
          extra.who ?? who,
          extra.org ?? { kind: "text", name: "organisationName", showWhen: { field: "submittedBy", in: ["COORDINATOR"] } },
          { kind: "text", name: "participantFirstName", showWhen: someoneElse },
          { kind: "text", name: "participantLastName", showWhen: someoneElse },
          { kind: "longText", name: "note", maxLength: 1000 },
        ],
      },
      { fields: [{ kind: "locality", name: "localityId" }] },
    ],
    successRedirect: "/done",
  });
}

const errorsOn = (def: ReturnType<typeof form>, values: Record<string, unknown>, step: number) => {
  const r = formSchemaFor(def).safeParse({ ...defaultsOf(def), ...values });
  const keys = keysOfStep(def, step);
  return [...new Set((r.error?.issues ?? []).map((i) => String(i.path[0])).filter((k) => keys.includes(k)))].sort();
};

describe("choice", () => {
  it("starts empty and is refused until picked, with the contract's message", () => {
    const def = form();
    expect(defaultsOf(def).submittedBy).toBe("");
    const r = formSchemaFor(def).safeParse(defaultsOf(def));
    expect(r.error?.issues.find((i) => i.path[0] === "submittedBy")?.message).toBe("Please tell us who is filling in this form");
  });

  it("refuses a definition whose option the contract would refuse, or a showWhen on what is not a choice", () => {
    expect(() => form({ who: { kind: "choice", name: "submittedBy", options: [...whoOptions, { value: "FRIEND", label: "A friend" }] } })).toThrow(/the contract refuses FRIEND/);
    expect(() => form({ org: { kind: "text", name: "organisationName", showWhen: { field: "note", in: ["x"] } } })).toThrow(/showWhen note is not a choice/);
    expect(() => form({ org: { kind: "text", name: "organisationName", showWhen: { field: "submittedBy", in: ["BOSS"] } } })).toThrow(/BOSS is not an option/);
  });
});

describe("showWhen", () => {
  it("checks the participant's name only when someone else fills it in -- even while a later step is still empty", () => {
    const def = form();
    expect(errorsOn(def, { submittedBy: "SELF" }, 0)).toEqual([]);
    expect(errorsOn(def, { submittedBy: "FAMILY" }, 0)).toEqual(["participantFirstName", "participantLastName"]);
    expect(errorsOn(def, { submittedBy: "FAMILY", participantFirstName: "Sam", participantLastName: "Lee" }, 0)).toEqual([]);
    expect(errorsOn(def, { submittedBy: "FAMILY", participantFirstName: "Sam1", participantLastName: "Lee" }, 0)).toEqual(["participantFirstName"]);
  });

  it("gives the contract's own message for a hidden-then-shown field", () => {
    const r = formSchemaFor(form()).safeParse({ ...defaultsOf(form()), submittedBy: "COORDINATOR" });
    expect(r.error?.issues.find((i) => i.path[0] === "participantFirstName")?.message).toMatch(/first name/i);
  });

  it("sends nothing for a hidden field, whatever was typed before it was hidden", () => {
    const def = form();
    const typed = { ...defaultsOf(def), organisationName: "Care Co", participantFirstName: "Sam", participantLastName: "Lee", note: "hi" };
    const self = toRequestBody(def, { ...typed, submittedBy: "SELF" }, new URLSearchParams());
    expect(self).not.toHaveProperty("organisationName");
    expect(self).not.toHaveProperty("participantFirstName");
    expect(self).toMatchObject({ submittedBy: "SELF", note: "hi", consentWordingVersion: INTAKE_CONSENT_WORDING_VERSION });
    expect(toRequestBody(def, { ...typed, submittedBy: "FAMILY" }, new URLSearchParams())).toMatchObject({ participantFirstName: "Sam" });
    expect(toRequestBody(def, { ...typed, submittedBy: "FAMILY" }, new URLSearchParams())).not.toHaveProperty("organisationName");
    expect(toRequestBody(def, { ...typed, submittedBy: "COORDINATOR" }, new URLSearchParams())).toMatchObject({ organisationName: "Care Co" });
  });

  it("isShown: always for a field without the rule", () => {
    expect(isShown({ kind: "text", name: "x" }, {})).toBe(true);
    expect(isShown({ kind: "text", name: "x", showWhen: someoneElse }, { submittedBy: "SELF" })).toBe(false);
  });
});

describe("longText", () => {
  it("takes the contract's limit and treats blank as not given", () => {
    const def = form();
    expect(errorsOn(def, { submittedBy: "SELF", note: "a".repeat(1001) }, 0)).toEqual(["note"]);
    expect(errorsOn(def, { submittedBy: "SELF", note: "   " }, 0)).toEqual([]);
  });
});
