import { describe, expect, it } from "vitest";
import { isApplyJob, withApply } from "./applyLink";

const job = { id: "d053632f-e3bb-4144-affe-561a4fee36ad", zohoId: "87697000011279245" };

describe("isApplyJob", () => {
  it("matches the jobs row id", () => expect(isApplyJob(job, job.id)).toBe(true));
  it("matches the Zoho id", () => expect(isApplyJob(job, job.zohoId)).toBe(true));
  it("matches nothing else", () => {
    expect(isApplyJob(job, "87697000011279246")).toBe(false);
    expect(isApplyJob(job, "")).toBe(false);
  });
});

describe("withApply", () => {
  it("adds the job to a path", () => expect(withApply("/login", "123")).toBe("/login?apply=123"));
  it("appends to an existing query", () => expect(withApply("/a?x=1", "123")).toBe("/a?x=1&apply=123"));
  it("encodes the id", () => expect(withApply("/login", "a b&c")).toBe("/login?apply=a%20b%26c"));
  it("leaves the path alone without an id", () => {
    expect(withApply("/login", null)).toBe("/login");
    expect(withApply("/login", undefined)).toBe("/login");
    expect(withApply("/login", "")).toBe("/login");
  });
});
