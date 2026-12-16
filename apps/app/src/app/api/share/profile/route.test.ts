// The public share link's data (share-profile-resume, 2026-12-16): the resume and nothing more. Anyone with the link
// can read this response.
import { createCipheriv, createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const findUnique = vi.fn();
vi.mock("@/lib/w1/read", () => ({ readAllPromoted: async () => ({ jobHistory: [], education: [], experience: {}, availability: {} }) }));
vi.mock("@/lib/auth-prisma", () => ({
  authPrisma: { workerProfile: { findUnique: (a: unknown) => findUnique(a) }, workerService: { findMany: async () => [] } },
}));

import { shareTokenFor } from "@/lib/shareToken";
import { GET } from "./route";

const row = { id: "wp1", firstName: "Pemba", lastName: "Sherpa", photos: null, introduction: "Hello", locations: [], hasVehicle: "Yes", workerAdditionalInfo: null };
const get = (token: string) => GET(new NextRequest(`http://localhost/api/share/profile?token=${encodeURIComponent(token)}`));

/** A link from before 2026-12-16, as lib/shareToken.ts made it. */
function oldToken(userId: string, expiresAt: number): string {
  const iv = Buffer.alloc(12, 1);
  const key = createHash("sha256").update(process.env.NEXTAUTH_SECRET || "your-secret-key-change-this").digest();
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(`${userId}|${expiresAt}`), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}
const whereRead = () => (findUnique.mock.calls[0]![0] as { where: unknown }).where;

beforeEach(() => {
  vi.stubEnv("SHARE_LINK_KEY", "a-test-key-of-at-least-32-characters");
  vi.spyOn(console, "error").mockImplementation(() => {});
  findUnique.mockReset().mockResolvedValue(row);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/share/profile", () => {
  it("a worker with no additional info has a resume; the full last name is not in it", async () => {
    const response = await get(shareTokenFor("wp1")!);
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toMatchObject({ name: "Pemba S.", about: "Hello", languages: [], uniqueServices: [] });
    expect(JSON.stringify(data)).not.toContain("Sherpa");
  });

  it("only an active worker's profile is read; none is a 404", async () => {
    findUnique.mockResolvedValue(null);
    expect((await get(shareTokenFor("wp1")!)).status).toBe(404);
    expect(whereRead()).toEqual({ id: "wp1", user: { status: "ACTIVE" } });
  });

  it("the id alone, another worker's code, a changed code: refused, and nothing is read", async () => {
    const token = shareTokenFor("wp1")!;
    const changed = token.slice(0, -1) + (token.endsWith("0") ? "1" : "0");
    for (const bad of ["", "wp1", token.replace("wp1", "wp2"), changed, "not-a-token"]) {
      expect((await get(bad)).status, bad).toBe(401);
    }
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("without a usable key no link is made and none opens", async () => {
    const token = shareTokenFor("wp1")!;
    for (const key of ["", "too-short"]) {
      vi.stubEnv("SHARE_LINK_KEY", key);
      expect(shareTokenFor("wp1")).toBeNull();
      expect((await get(token)).status).toBe(401);
    }
  });

  it("a link from before 2026-12-16 opens until it expires", async () => {
    expect((await get(oldToken("user-a", Date.now() - 1))).status).toBe(401);
    expect(findUnique).not.toHaveBeenCalled();
    expect((await get(oldToken("user-a", Date.now() + 60_000))).status).toBe(200);
    expect(whereRead()).toEqual({ userId: "user-a", user: { status: "ACTIVE" } });
  });
});

describe("shareTokenFor", () => {
  it("the recipe n8n follows: the id, a hyphen, HMAC-SHA256 of the id in lower-case hex", () => {
    vi.stubEnv("SHARE_LINK_KEY", "example-key-do-not-use-0123456789abcdef");
    expect(shareTokenFor("cmexample0000abcd1234wxyz")).toBe("cmexample0000abcd1234wxyz-680eaebf3037b13e9fbfa96468cef6c21fe3950ecbd14fd4494cee20ba70f19e");
  });
});
