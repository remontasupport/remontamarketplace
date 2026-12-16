// The share links (share-profile-resume U4): the short one, the long ones still out there, and who each opens. Anyone
// with a link can read what it opens.
import { createCipheriv, createHash, createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
vi.mock("@/lib/w1/read", () => ({ readAllPromoted: async () => ({ jobHistory: [], education: [], experience: {}, availability: {} }) }));
vi.mock("@/lib/auth-prisma", () => ({
  authPrisma: { workerProfile: { findUnique: (a: unknown) => findUnique(a) }, workerService: { findMany: async () => [] } },
}));

import { resumeContent } from "@/features/worker/resume";
import { fetchSharedProfile, sharePathFor } from "./profileData";
import { shareCodeOf, sharePath } from "./shareLink";
import { verifyShareToken } from "./shareToken";

const CODE = "8f3a91c07be24d";
const KEY = "a-test-key-of-at-least-32-characters";
const row = { id: "wp1", firstName: "Pemba", lastName: "Sherpa", shareCode: CODE, photos: null, introduction: "Hello", locations: [], hasVehicle: "Yes", workerAdditionalInfo: null };
const whereRead = () => (findUnique.mock.calls[0]![0] as { where: unknown }).where;
const permanent = (id: string, key = KEY) => `${id}-${createHmac("sha256", key).update(id).digest("hex")}`;
function expiring(userId: string, expiresAt: number): string {
  const iv = Buffer.alloc(12, 1);
  const cipher = createCipheriv("aes-256-gcm", createHash("sha256").update(process.env.NEXTAUTH_SECRET || "your-secret-key-change-this").digest(), iv);
  const body = Buffer.concat([cipher.update(`${userId}|${expiresAt}`), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

beforeEach(() => {
  vi.stubEnv("SHARE_LINK_KEY", KEY);
  vi.spyOn(console, "error").mockImplementation(() => {});
  findUnique.mockReset().mockResolvedValue(row);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the short link", () => {
  it("is the first name, the last initial and the code; the code is read back whatever the name", () => {
    expect(sharePath(row)).toBe(`/p/pemba-s-${CODE}`);
    for (const [firstName, lastName] of [["Mary Anne", "O'Neil"], ["José", "Ñandú"], ["李", "王"], ["abc", "def"], ["", ""]] as const) {
      const path = sharePath({ firstName, lastName, shareCode: CODE });
      expect(path).toMatch(/^\/p\/[a-z0-9-]+$/);
      expect(shareCodeOf(path.slice(3))).toBe(CODE);
    }
  });

  it("without a whole code there is none", () => {
    for (const bad of ["", "invalid", "pemba-s", CODE.slice(1), `a${CODE}`, `pemba-s-${CODE}-x`, `pemba-s-${CODE.slice(0, 13)}g`]) expect(shareCodeOf(bad), bad).toBeNull();
  });

  it("only an active worker's profile is read; the resume has no full last name", async () => {
    const profile = await fetchSharedProfile({ shareCode: CODE });
    expect(whereRead()).toEqual({ shareCode: CODE, user: { status: "ACTIVE" } });
    expect(resumeContent(profile!)).toMatchObject({ name: "Pemba S.", about: "Hello" });
    expect(JSON.stringify(resumeContent(profile!))).not.toContain("Sherpa");
  });
});

describe("the long links", () => {
  it("a permanent one leads to the worker's short link, an active worker's only", async () => {
    const target = verifyShareToken(permanent("wp1"))!;
    expect(target).toEqual({ id: "wp1" });
    expect(await sharePathFor(target)).toBe(`/p/pemba-s-${CODE}`);
    expect(whereRead()).toEqual({ id: "wp1", user: { status: "ACTIVE" } });
    findUnique.mockResolvedValue(null);
    expect(await sharePathFor(target)).toBeNull();
  });

  it("the id alone, another worker's code, another key, the short code: refused", () => {
    for (const bad of ["", "wp1", permanent("wp1").replace("wp1", "wp2"), permanent("wp1", "another-key-of-at-least-32-characters"), `wp1-${CODE}`]) expect(verifyShareToken(bad), bad).toBeNull();
  });

  it("without a usable key none opens", () => {
    for (const key of ["", "too-short"]) {
      vi.stubEnv("SHARE_LINK_KEY", key);
      expect(verifyShareToken(permanent("wp1", key))).toBeNull();
    }
  });

  it("one from before 2026-12-16 opens until it expires", () => {
    expect(verifyShareToken(expiring("user-a", Date.now() + 60_000))).toEqual({ userId: "user-a" });
    expect(verifyShareToken(expiring("user-a", Date.now() - 1))).toBeNull();
  });
});
