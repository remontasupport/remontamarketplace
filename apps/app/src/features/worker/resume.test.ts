// The Apply's resume content (2026-12-14): what the profile preview becomes on the resume page.
import { describe, expect, it } from "vitest";
import type { ProfilePreview } from "./preview";
import { categoryLabel, experienceAreaName, formatTime, jobYears, resumeContent, rolesLine, yearsLabel } from "./resume";

const info = (over: Partial<ProfilePreview["additionalInfo"]> = {}): ProfilePreview["additionalInfo"] => ({
  languages: [], culturalBackground: [], religion: [], interests: [], workPreferences: [], lgbtqiaSupport: null,
  uniqueService: [], funFact: null, personality: null, nonSmoker: null, petFriendly: null, jobHistory: [], education: [],
  experience: {}, availability: {}, ...over,
});
const profile = (over: Partial<ProfilePreview["profile"]> = {}): ProfilePreview["profile"] => ({
  firstName: "Pemba", lastName: "Sherpa", mobile: "0400000000", photos: "https://img/p.jpg", introduction: " Hello ",
  city: "Melton West", state: "VIC", postalCode: "3337", hasVehicle: "Yes", ...over,
});
const service = (categoryName: string, subs: string[], categoryId = categoryName.toLowerCase()) =>
  ({ categoryId, categoryName, subcategories: subs.map((n, i) => ({ subcategoryId: `s${i}`, subcategoryName: n })) });

describe("resumeContent", () => {
  it("the sidebar: the name with the last initial, the roles, the details, the lists; never the mobile", () => {
    const c = resumeContent({
      profile: profile(),
      services: [service("Cleaning Services", ["General Cleaning"]), service("Support Worker", ["Light massage"])],
      additionalInfo: info({ languages: ["English", "Nepali"], interests: ["Cooking"], culturalBackground: ["Asian"], religion: ["Buddhist"], personality: "Calm", nonSmoker: true, petFriendly: true }),
    });
    expect(c.name).toBe("Pemba S.");
    expect(c.initials).toBe("PS");
    expect(c.photo).toBe("https://img/p.jpg");
    expect(c.roles).toBe("Cleaning Services / Support Worker");
    expect(c.about).toBe("Hello");
    expect(c.details).toEqual([
      { label: "Location", value: "Melton West, VIC 3337" },
      { label: "Drive access", value: "Yes" },
      { label: "Cultural background", value: "Asian" },
      { label: "Religion", value: "Buddhist" },
      { label: "Personality", value: "Calm" },
    ]);
    expect(c.languages).toEqual(["English", "Nepali"]);
    expect(c.goodToKnow).toEqual(["Non-smoker", "Pet friendly"]);
    expect(JSON.stringify(c)).not.toContain("0400000000");
  });

  it("the main column: experience with a description, jobs in years, services by short name (not Therapeutic), education dates", () => {
    const c = resumeContent({
      profile: profile(),
      services: [service("Support Worker", ["Light massage"], "support-worker"), service("Therapeutic Supports", ["Physiotherapy"]), service("Nursing Services", [])],
      additionalInfo: info({
        experience: {
          "aged-care": { isProfessional: true, isPersonal: false, specificAreas: ["Dementia"], otherAreas: ["Parkinson's"], description: "Strengths" },
          disability: { isProfessional: true, isPersonal: false, specificAreas: ["Autism"], otherAreas: [], description: "" },
        },
        jobHistory: [{ jobTitle: "Supervisor", company: "Compass", startMonth: "January", startYear: "2020", endMonth: "December", endYear: "2022", currentlyWorking: false }],
        education: [
          { qualification: "Certificate III", institution: "Intercare", startMonth: "April", startYear: "2025", endMonth: "September", endYear: "2025", currentlyStudying: false },
          { qualification: "Diploma", institution: "TAFE", startMonth: "", startYear: "2026", endMonth: "", endYear: "", currentlyStudying: true },
        ],
        uniqueService: ["Fishing trips"],
        funFact: "From Nepal",
      }),
    });
    expect(c.experience).toEqual([{ area: "Aged care", description: "Strengths", knowsAbout: ["Dementia", "Parkinson's"] }]);
    expect(c.jobs).toEqual([{ title: "Supervisor", company: "Compass", years: "3 years" }]);
    expect(c.services).toEqual([{ category: "Support Work", items: ["Light massage"] }]);
    expect(c.roles).toBe("Support Worker / Physiotherapy / Nursing Services");
    expect(c.education).toEqual([
      { title: "Certificate III", institution: "Intercare", dates: "Apr 2025 - Sep 2025" },
      { title: "Diploma", institution: "TAFE", dates: "2026 - Present" },
    ]);
    expect(c.uniqueServices).toEqual(["Fishing trips"]);
    expect(c.funFact).toBe("From Nepal");
  });

  it("working hours in week order, each day's times joined", () => {
    const c = resumeContent({ profile: profile(), services: [], additionalInfo: info({ availability: {
      Wednesday: [{ startTime: "09:00", endTime: "17:30" }],
      Monday: [{ startTime: "00:00", endTime: "12:00" }, { startTime: "13:00", endTime: "23:55" }],
    } }) });
    expect(c.hours).toEqual([
      { day: "Monday", times: "12am - 12pm, 1pm - 11:55pm" },
      { day: "Wednesday", times: "9am - 5:30pm" },
    ]);
  });

  it("an empty profile prints nothing it does not have", () => {
    const c = resumeContent({ profile: profile({ photos: null as never, introduction: null as never, city: null, state: null, postalCode: null, hasVehicle: null as never }), services: [], additionalInfo: info() });
    expect(c.photo).toBeNull();
    expect(c.about).toBe("");
    expect(c.details).toEqual([]);
    expect(c.roles).toBe("Support Worker");
    expect([c.experience, c.jobs, c.services, c.education, c.hours, c.goodToKnow]).toEqual([[], [], [], [], [], []]);
  });
});

describe("the shared wording", () => {
  it("names, years, times", () => {
    expect(categoryLabel("Home and Yard Maintenance")).toBe("Home & Yard Maintenance");
    expect(categoryLabel("Other")).toBe("Other");
    expect(experienceAreaName("working-with-children")).toBe("Working with Children");
    expect(experienceAreaName("some-new-area")).toBe("Some New Area");
    expect(experienceAreaName("support-worker", [{ categoryId: "support-worker", categoryName: "Support Worker" }])).toBe("Support Worker");
    expect(yearsLabel(1.2)).toBe("1 year");
    expect(yearsLabel(2.6)).toBe("3 years");
    expect(formatTime("00:00")).toBe("12am");
    expect(formatTime("12:15")).toBe("12:15pm");
    expect(rolesLine([])).toBe("Support Worker");
  });

  it("a job without a start year is left out; one without an end runs to today", () => {
    const today = new Date(2026, 0, 1);
    expect(jobYears([{ jobTitle: "A", startYear: "" }], today)).toEqual([]);
    expect(jobYears([{ jobTitle: "", company: "C", startMonth: "January", startYear: "2024" }], today)).toEqual([{ jobTitle: "Position", company: "C", years: 2 }]);
  });
});
