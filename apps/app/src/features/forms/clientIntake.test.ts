// client-intake U2: the intake definition against its contract entry.
import { intakeContract } from "@remonta/api-contract";
import { defaultsOf, formSchemaFor, keysOfStep, toRequestBody } from "@remonta/form-engine";
import { describe, expect, it } from "vitest";
import { clientIntakeForm, INTAKE_THANK_YOU } from "./definitions/clientIntake";
import { isEmbedded, withEmbed } from "../intake/embed";

const filled = {
  submittedBy: "COORDINATOR",
  organisationName: "Care Co",
  participantFirstName: "Sam",
  participantLastName: "Lee",
  firstName: "Mary",
  lastName: "O'Connor",
  mobile: "0412 345 678",
  email: "mary@example.test",
  localityId: { id: 1234, name: "Parramatta", state: "NSW", postcode: "2150" },
  services: ["support-worker"],
  serviceSubcategories: [],
  fundingType: "NDIS",
  startTiming: "ASAP",
  note: "",
  consentContact: true,
};

describe("the client intake form", () => {
  it("what the form accepts, the contract accepts", () => {
    const values = { ...defaultsOf(clientIntakeForm), ...filled };
    expect(formSchemaFor(clientIntakeForm).safeParse(values).success).toBe(true);
    const body = { ...toRequestBody(clientIntakeForm, values, new URLSearchParams()), captchaToken: "t" };
    expect(intakeContract.entries.submitClientIntake.body!.schema.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({ localityId: 1234, organisationName: "Care Co", participantFirstName: "Sam" });
  });

  it("asks who it is for first, and the participant's name only when someone else fills it in", () => {
    expect(keysOfStep(clientIntakeForm, 0)).toEqual(["submittedBy", "organisationName", "participantFirstName", "participantLastName"]);
    const self = toRequestBody(clientIntakeForm, { ...defaultsOf(clientIntakeForm), ...filled, submittedBy: "SELF" }, new URLSearchParams());
    expect(self).not.toHaveProperty("participantFirstName");
    expect(self).not.toHaveProperty("organisationName");
  });

  it("is not a sign-up: Submit, and says no account is needed", () => {
    expect(clientIntakeForm.submitLabel).toBe("Submit");
    expect(clientIntakeForm.lead).toMatch(/No account needed/);
  });

  it("keeps the modal's ?embed=1 through to the thank-you page", () => {
    expect(withEmbed(INTAKE_THANK_YOU, true)).toBe("/get-started/thank-you?embed=1");
    expect(withEmbed(INTAKE_THANK_YOU, false)).toBe("/get-started/thank-you");
    expect(isEmbedded(new URLSearchParams("embed=1"))).toBe(true);
    expect(isEmbedded(new URLSearchParams(""))).toBe(false);
  });
});
