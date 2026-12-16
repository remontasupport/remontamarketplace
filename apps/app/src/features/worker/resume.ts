// The worker's profile as a resume (apply-profile-image, 2026-12-14): the profile turned into what
// components/profile/ProfileResume.tsx prints, for the dashboard Apply's image and the shared profile link. No React here. The wording rules the profile page uses too
// (category and experience names, years per job, times, the roles line) live here once.
import type { ProfilePreview } from "./preview";

type Service = ProfilePreview["services"][number];

/** What the resume reads of a profile: a worker's own preview has all of it, and the share link's read is only this. */
export interface ResumeSource {
  profile: Omit<ProfilePreview["profile"], "mobile">;
  services: ReadonlyArray<Service>;
  additionalInfo: Omit<ProfilePreview["additionalInfo"], "workPreferences">;
}

const CATEGORY_NAMES: Record<string, string> = {
  "Support Worker": "Support Work",
  "Nursing Services": "Nursing",
  "Cleaning Services": "Cleaning",
  "Therapeutic Supports": "Therapeutic",
  "Fitness and Rehabilitation": "Fitness & Rehabilitation",
  "Home and Yard Maintenance": "Home & Yard Maintenance",
};

/** A service category's shorter name ("Support Worker" -> "Support Work"). */
export function categoryLabel(categoryName: string): string {
  return CATEGORY_NAMES[categoryName] ?? categoryName;
}

const EXPERIENCE_NAMES: Record<string, string> = {
  "aged-care": "Aged care",
  "chronic-medical": "Chronic medical conditions",
  disability: "Disability",
  "mental-health": "Mental health",
  "working-with-children": "Working with Children",
};

/** An experience area's name: its service's, else the known name, else the id in words ("aged-care" -> "Aged Care"). */
export function experienceAreaName(areaId: string, services: ReadonlyArray<{ categoryId?: string; categoryName: string }> = []): string {
  return services.find((s) => s.categoryId === areaId)?.categoryName
    ?? EXPERIENCE_NAMES[areaId]
    ?? areaId.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface JobLine { jobTitle: string; company: string; years: number }

/** Each job with a start year, and how long it lasted in years (one decimal; to today when it has no end). */
export function jobYears(jobHistory: ReadonlyArray<{ jobTitle?: string; company?: string; startMonth?: string; startYear?: string; endMonth?: string; endYear?: string }> | undefined, today = new Date()): JobLine[] {
  const lines: JobLine[] = [];
  for (const job of jobHistory ?? []) {
    const startYear = job.startYear ? parseInt(job.startYear) : NaN;
    if (!startYear) continue;
    const month = (name: string | undefined, fallback: number) => { const i = MONTHS.indexOf(name ?? ""); return i < 0 ? fallback : i; };
    const start = new Date(startYear, month(job.startMonth, 0), 1);
    const end = job.endYear ? new Date(parseInt(job.endYear), month(job.endMonth, 11), 1) : today;
    const years = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
    lines.push({ jobTitle: job.jobTitle || "Position", company: job.company || "", years: Math.max(0, Math.round(years * 10) / 10) });
  }
  return lines;
}

/** "3 years", "1 year" (rounded to a whole year). */
export function yearsLabel(years: number): string {
  const n = Math.round(years);
  return `${n} ${n === 1 ? "year" : "years"}`;
}

/** "09:30" -> "9:30am", "13:00" -> "1pm", "00:00" -> "12am". */
export function formatTime(time: string): string {
  const [hours = "0", minutes = "00"] = time.split(":");
  const hour = parseInt(hours);
  const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${displayHour}${minutes !== "00" ? ":" + minutes : ""}${hour >= 12 ? "pm" : "am"}`;
}

/** The line under the worker's name: the categories, or a Therapeutic Supports worker's therapies, joined by " / ". */
export function rolesLine(services: ReadonlyArray<Service> | undefined): string {
  if (!services?.length) return "Support Worker";
  return services
    .flatMap((s) => (s.categoryName === "Therapeutic Supports" && s.subcategories.length > 0 ? s.subcategories.map((sub) => sub.subcategoryName) : [s.categoryName]))
    .join(" / ");
}

export interface ResumeContent {
  name: string;
  initials: string;
  photo: string | null;
  roles: string;
  about: string;
  details: Array<{ label: string; value: string }>;
  languages: string[];
  interests: string[];
  goodToKnow: string[];
  hours: Array<{ day: string; times: string }>;
  experience: Array<{ area: string; description: string; knowsAbout: string[] }>;
  jobs: Array<{ title: string; company: string; years: string }>;
  services: Array<{ category: string; items: string[] }>;
  uniqueServices: string[];
  education: Array<{ title: string; institution: string; dates: string }>;
  funFact: string;
}

const WEEK = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const dayName = (day: string) => day.charAt(0).toUpperCase() + day.slice(1).toLowerCase();
const monthYear = (month: string, year: string) => (month && year ? `${month.slice(0, 3)} ${year}` : year);

/** The resume of a profile preview: only what has something in it (an empty list or text prints nothing). */
export function resumeContent({ profile, services, additionalInfo: info }: ResumeSource): ResumeContent {
  const place = [profile.city, [profile.state, profile.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const details = [
    place && { label: "Location", value: place },
    profile.hasVehicle && { label: "Drive access", value: profile.hasVehicle },
    info.culturalBackground.length > 0 && { label: "Cultural background", value: info.culturalBackground.join(", ") },
    info.religion.length > 0 && { label: "Religion", value: info.religion.join(", ") },
    info.personality && { label: "Personality", value: info.personality },
  ].filter((d): d is { label: string; value: string } => !!d);

  return {
    name: [profile.firstName, profile.lastName ? `${profile.lastName.charAt(0)}.` : ""].filter(Boolean).join(" "),
    initials: `${profile.firstName?.charAt(0) ?? ""}${profile.lastName?.charAt(0) ?? ""}` || "U",
    photo: profile.photos || null,
    roles: rolesLine(services),
    about: profile.introduction?.trim() ?? "",
    details,
    languages: info.languages,
    interests: info.interests,
    goodToKnow: [info.lgbtqiaSupport && "LGBTQIA+ friendly", info.nonSmoker && "Non-smoker", info.petFriendly && "Pet friendly"].filter((g): g is string => !!g),
    hours: Object.entries(info.availability)
      .sort(([a], [b]) => WEEK.indexOf(a.toUpperCase()) - WEEK.indexOf(b.toUpperCase()))
      .map(([day, slots]) => ({ day: dayName(day), times: slots.map((s) => `${formatTime(s.startTime)} - ${formatTime(s.endTime)}`).join(", ") })),
    experience: Object.entries(info.experience)
      .filter(([, e]) => e.description)
      .map(([areaId, e]) => ({ area: experienceAreaName(areaId, services), description: e.description, knowsAbout: [...e.specificAreas, ...e.otherAreas].filter(Boolean) })),
    jobs: jobYears(info.jobHistory).map((j) => ({ title: j.jobTitle, company: j.company, years: yearsLabel(j.years) })),
    services: services
      .filter((s) => s.subcategories.length > 0 && s.categoryName !== "Therapeutic Supports")
      .map((s) => ({ category: categoryLabel(s.categoryName), items: s.subcategories.map((sub) => sub.subcategoryName) })),
    uniqueServices: info.uniqueService,
    education: info.education
      .filter((e) => e.qualification || e.institution)
      .map((e) => ({
        title: e.qualification,
        institution: e.institution,
        dates: e.startYear ? [monthYear(e.startMonth, e.startYear), e.currentlyStudying ? "Present" : monthYear(e.endMonth, e.endYear)].filter(Boolean).join(" - ") : "",
      })),
    funFact: info.funFact?.trim() ?? "",
  };
}
