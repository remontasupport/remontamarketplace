import { describe, expect, it } from "vitest";
import { clientFormSchema, clientFormDefaults } from "@remonta/schemas/schema/clientFormSchema";
import { clearIntakeHandoff, handoffFromIntake, loadIntakeHandoff, saveIntakeHandoff } from "./handoff";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};
const intake = { submittedBy: "FAMILY", firstName: " Mary ", lastName: "Lee", email: "mary@example.test", mobile: "0412 345 678", organisationName: "Care Co", fundingType: "AGED_CARE" };

describe("the intake -> client sign-up handoff", () => {
  it("speaks the sign-up's words, and keeps the organisation only for a coordinator", () => {
    expect(handoffFromIntake(intake)).toEqual({ completingFormAs: "client", firstName: "Mary", lastName: "Lee", email: "mary@example.test", phoneNumber: "0412 345 678", organisationName: "", fundingType: "aged-care" });
    expect(handoffFromIntake({ ...intake, submittedBy: "COORDINATOR" })).toMatchObject({ completingFormAs: "coordinator", organisationName: "Care Co" });
    expect(handoffFromIntake({ ...intake, submittedBy: "SELF" })?.completingFormAs).toBe("self");
    expect(handoffFromIntake({ ...intake, submittedBy: "" })).toBeNull();
  });

  it("fills values the sign-up's own schema accepts (apart from what only the sign-up asks)", () => {
    for (const submittedBy of ["SELF", "FAMILY", "COORDINATOR"]) {
      const values = { ...clientFormDefaults, ...handoffFromIntake({ ...intake, submittedBy }), relationshipToClient: "parent" as const, password: "Abcdefg1", consent: true };
      expect(clientFormSchema.safeParse(values).success).toBe(true);
    }
  });

  it("is read back within the hour, then forgotten; clearing removes it", () => {
    const s = memory();
    saveIntakeHandoff(s, intake, 1_000);
    expect(loadIntakeHandoff(s, 1_000 + 59 * 60_000)?.firstName).toBe("Mary");
    expect(loadIntakeHandoff(s, 1_000 + 61 * 60_000)).toBeNull();
    expect(s.m.size).toBe(0);
    saveIntakeHandoff(s, intake);
    clearIntakeHandoff(s);
    expect(loadIntakeHandoff(s)).toBeNull();
  });

  it("ignores anything it did not write", () => {
    const s = memory();
    s.setItem("remonta:intake-handoff", "not json");
    expect(loadIntakeHandoff(s)).toBeNull();
    s.setItem("remonta:intake-handoff", JSON.stringify({ savedAt: Date.now(), handoff: { completingFormAs: "admin" } }));
    expect(loadIntakeHandoff(s)).toBeNull();
  });
});
