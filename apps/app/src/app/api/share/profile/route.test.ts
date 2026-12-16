// The public share link's data (share-profile-resume, 2026-12-16): the resume and nothing more. Anyone with the link
// can read this response.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const findUnique = vi.fn();
vi.mock("@/lib/w1/read", () => ({ readAllPromoted: async () => ({ jobHistory: [], education: [], experience: {}, availability: {} }) }));
vi.mock("@/lib/auth-prisma", () => ({
  authPrisma: { workerProfile: { findUnique: (a: unknown) => findUnique(a) }, workerService: { findMany: async () => [] } },
}));

import { generateShareToken } from "@/lib/shareToken";
import { GET } from "./route";

const row = { id: "wp1", firstName: "Pemba", lastName: "Sherpa", photos: null, introduction: "Hello", locations: [], hasVehicle: "Yes", workerAdditionalInfo: null };
const get = (token: string) => GET(new NextRequest(`http://localhost/api/share/profile?token=${encodeURIComponent(token)}`));

beforeEach(() => {
  findUnique.mockReset().mockResolvedValue(row);
});

describe("GET /api/share/profile", () => {
  it("a worker with no additional info has a resume; the full last name is not in it", async () => {
    const response = await get(await generateShareToken("worker-a"));
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toMatchObject({ name: "Pemba S.", about: "Hello", languages: [], uniqueServices: [] });
    expect(JSON.stringify(data)).not.toContain("Sherpa");
  });

  it("an invalid or expired token is refused, and nothing is read", async () => {
    expect((await get("not-a-token")).status).toBe(401);
    expect((await get(await generateShareToken("worker-a", "-1d"))).status).toBe(401);
    expect(findUnique).not.toHaveBeenCalled();
  });
});
