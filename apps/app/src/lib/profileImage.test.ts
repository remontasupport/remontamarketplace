// The profile image capture puts the element back as it was, whether html-to-image succeeds or fails.
import { beforeEach, describe, expect, it, vi } from "vitest";

const toJpeg = vi.fn();
vi.mock("html-to-image", () => ({ toJpeg: (...a: unknown[]) => toJpeg(...a), toPng: vi.fn() }));

const { APPLY_IMAGE_ATTEMPTS, captureElementImage, captureProfileJpeg, RESUME_CLASSES, resumeColumns, resumeWidth, dataUrlToBlob, fittedPixelRatio, MAX_CANVAS_PIXELS, profileFileName } = await import("./profileImage");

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
    getBoundingClientRect: () => ({ width: 800, height: 2000 }),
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

  it("fits the pixel ratio to the element as captured (its size with the changes made)", async () => {
    const { element, raw } = fakeElement();
    raw.getBoundingClientRect = () => (raw.style.getPropertyValue("width") === "1200px" ? { width: 1200, height: 9000 } : { width: 400, height: 2000 });
    toJpeg.mockResolvedValue("data:image/jpeg;base64,AA==");
    await captureElementImage(element, { width: 1200, pixelRatio: 2, settleMs: 0 });
    const { pixelRatio } = toJpeg.mock.calls[0]![1] as { pixelRatio: number };
    expect(pixelRatio).toBeLessThan(2);
    expect(1200 * 9000 * pixelRatio ** 2).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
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

describe("captureProfileJpeg: the Apply's tries", () => {
  beforeEach(() => { toJpeg.mockReset(); });
  const JPEG_URL = "data:image/jpeg;base64,/9j/4A==";

  it("the first try that works: a failed one moves to the next, lighter one", async () => {
    const { element } = fakeElement();
    toJpeg.mockRejectedValueOnce(new Error("tainted canvas")).mockResolvedValueOnce(JPEG_URL);
    const blob = await captureProfileJpeg(element);
    expect(blob?.type).toBe("image/jpeg");
    expect(toJpeg).toHaveBeenCalledTimes(2);
    expect(toJpeg.mock.calls[1]![1]).toMatchObject({ pixelRatio: 1, quality: 0.8, imagePlaceholder: expect.stringMatching(/^data:image\/gif/) });
  });

  it("the last try leaves out the pictures and the web fonts; none working gives null", async () => {
    const { element } = fakeElement();
    toJpeg.mockRejectedValue(new Error("canvas"));
    expect(await captureProfileJpeg(element)).toBeNull();
    expect(toJpeg).toHaveBeenCalledTimes(APPLY_IMAGE_ATTEMPTS.length);
    const last = toJpeg.mock.calls.at(-1)![1] as { skipFonts: boolean; filter: (n: { tagName?: string }) => boolean };
    expect(last.skipFonts).toBe(true);
    expect(last.filter({ tagName: "IMG" })).toBe(false);
    expect(last.filter({ tagName: "DIV" })).toBe(true);
  });

  it("captures the resume page, whatever the device, and puts the element back", async () => {
    const { element, raw, classes } = fakeElement();
    toJpeg.mockImplementation(async () => {
      expect(raw.style.getPropertyValue("width")).toMatch(/^\d+px$/);
      expect(raw.style.getPropertyValue("--resume-columns")).toMatch(/^[234]$/);
      for (const name of RESUME_CLASSES) expect(classes.has(name)).toBe(true);
      return JPEG_URL;
    });
    expect(await captureProfileJpeg(element)).not.toBeNull();
    expect(raw.style.getPropertyValue("width")).toBe("50%");
    expect(raw.style.values.has("--resume-columns")).toBe(false);
    for (const name of RESUME_CLASSES) expect(classes.has(name)).toBe(false);
  });

  it("an empty or non-JPEG answer is not an image", async () => {
    const { element } = fakeElement();
    toJpeg.mockResolvedValue("data:,");
    expect(await captureProfileJpeg(element)).toBeNull();
  });
});

describe("resumeColumns", () => {
  /** A profile whose content keeps the same area at any width: the wider, the shorter (as columns are added). */
  function profileOfArea(area: number) {
    const { element, raw } = fakeElement();
    raw.getBoundingClientRect = () => {
      const width = parseFloat(raw.style.getPropertyValue("width")) || 800;
      return { width, height: area / width };
    };
    return { element, raw };
  }
  const a4Area = (columns: number) => resumeWidth(columns) ** 2 * Math.SQRT2;

  it("chooses the column count whose page comes closest to A4: more columns for a longer profile", async () => {
    expect(await resumeColumns(profileOfArea(a4Area(2)).element)).toBe(2);
    expect(await resumeColumns(profileOfArea(a4Area(3)).element)).toBe(3);
    expect(await resumeColumns(profileOfArea(a4Area(4) * 3).element)).toBe(4);
  });

  it("puts the element back after measuring", async () => {
    const { element, raw } = profileOfArea(a4Area(3));
    await resumeColumns(element);
    expect(raw.style.getPropertyValue("width")).toBe("50%");
    expect(raw.style.values.has("--resume-columns")).toBe(false);
  });
});

describe("fittedPixelRatio", () => {
  it("keeps the wanted ratio when it fits one canvas, and lowers it for a very long profile", () => {
    expect(fittedPixelRatio(800, 2000, 2)).toBe(2);
    const r = fittedPixelRatio(800, 12_000, 2);
    expect(r).toBeLessThan(2);
    expect(800 * r * 12_000 * r).toBeLessThanOrEqual(MAX_CANVAS_PIXELS + 1);
  });
});
