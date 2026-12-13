// The profile image capture puts the element back as it was, whether html-to-image succeeds or fails.
import { beforeEach, describe, expect, it, vi } from "vitest";

const toJpeg = vi.fn();
vi.mock("html-to-image", () => ({ toJpeg: (...a: unknown[]) => toJpeg(...a), toPng: vi.fn() }));

const { captureElementImage, dataUrlToBlob, profileFileName } = await import("./profileImage");

/** Just enough of an element for the capture (node test environment, no DOM). */
function fakeElement() {
  const style = () => {
    const values = new Map<string, string>();
    return {
      getPropertyValue: (p: string) => values.get(p) ?? "",
      setProperty: (p: string, v: string) => (v ? values.set(p, v) : values.delete(p)),
      values,
    };
  };
  const child = { style: style() };
  const classes = new Set<string>();
  const element = {
    style: style(),
    classList: { contains: (c: string) => classes.has(c), add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
    querySelectorAll: () => [child],
    getBoundingClientRect: () => ({}),
  };
  element.style.setProperty("width", "50%");
  return { element: element as unknown as HTMLElement, raw: element, child, classes };
}

describe("captureElementImage", () => {
  beforeEach(() => { toJpeg.mockReset(); }); // a block: a function returned from beforeEach runs as its teardown

  it("applies the changes during the capture and restores them after", async () => {
    const { element, raw, child, classes } = fakeElement();
    toJpeg.mockImplementation(async () => {
      expect(raw.style.getPropertyValue("width")).toBe("1600px");
      expect(classes.has("downloading")).toBe(true);
      expect(child.style.getPropertyValue("display")).toBe("none");
      expect(raw.style.getPropertyValue("box-shadow")).toBe("none");
      return "data:image/jpeg;base64,AA==";
    });
    const url = await captureElementImage(element, {
      width: 1600, className: "downloading", hide: [".x"], styles: [[element, { "box-shadow": "none" }]], settleMs: 0,
    });
    expect(url).toBe("data:image/jpeg;base64,AA==");
    expect(raw.style.getPropertyValue("width")).toBe("50%");
    expect(raw.style.values.has("max-width")).toBe(false);
    expect(raw.style.values.has("box-shadow")).toBe(false);
    expect(child.style.values.has("display")).toBe(false);
    expect(classes.has("downloading")).toBe(false);
  });

  it("restores them when the capture fails", async () => {
    const { element, raw, child, classes } = fakeElement();
    toJpeg.mockRejectedValue(new Error("canvas"));
    await expect(captureElementImage(element, { width: 1600, className: "downloading", hide: [".x"], settleMs: 0 })).rejects.toThrow("canvas");
    expect(raw.style.getPropertyValue("width")).toBe("50%");
    expect(child.style.values.has("display")).toBe(false);
    expect(classes.has("downloading")).toBe(false);
  });
});

describe("helpers", () => {
  it("dataUrlToBlob decodes the bytes and the type", async () => {
    const blob = dataUrlToBlob("data:image/jpeg;base64,/9j/");
    expect(blob.type).toBe("image/jpeg");
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([0xff, 0xd8, 0xff]);
  });

  it("profileFileName is FirstL_Profile.<ext>", () => {
    expect(profileFileName("Ann", "Lee", "jpeg")).toBe("AnnL_Profile.jpeg");
  });
});
