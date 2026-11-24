import { describe, expect, it, vi } from "vitest";

import { CancelSource } from "core/dl/cancel";

import { segmentEach } from "./segmentEach";

import type { PredictedAnnotationObject } from "../../types";

// Each "annotation list" is tagged with its source item so order is checkable.
const annots = (tag: string) =>
  [{ tag }] as unknown as PredictedAnnotationObject[];

describe("segmentEach", () => {
  it("segments every item in order", async () => {
    const source = new CancelSource();
    const result = await segmentEach(
      ["a", "b", "c"],
      async (item) => annots(item),
      { cancelToken: source.token, loadCb: vi.fn() },
    );

    expect(result.cancelled).toBeUndefined();
    expect(result.annotations).toEqual([annots("a"), annots("b"), annots("c")]);
  });

  it("keeps results aligned with items when one fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const source = new CancelSource();
    const loadCb = vi.fn();
    const result = await segmentEach(
      ["a", "b", "c"],
      async (item) => {
        if (item === "b") throw new Error("boom");
        return annots(item);
      },
      { cancelToken: source.token, loadCb, labelPrefix: "2/2 " },
    );

    // The failed item keeps its slot, so "c" stays paired with index 2.
    expect(result.annotations).toEqual([annots("a"), [], annots("c")]);
    expect(result.failures).toEqual([{ index: 1, message: "boom" }]);
    // Failures are returned, not smuggled through the progress label.
    expect(loadCb).not.toHaveBeenCalledWith(
      100,
      expect.stringContaining("Error"),
    );
  });

  it("omits failures when every item succeeds", async () => {
    const source = new CancelSource();
    const result = await segmentEach(["a"], async (item) => annots(item), {
      cancelToken: source.token,
      loadCb: vi.fn(),
    });

    expect(result).not.toHaveProperty("failures");
  });

  it("stops before the next item once cancelled", async () => {
    const source = new CancelSource();
    const segmentOne = vi.fn(async (item: string) => {
      source.signal();
      return annots(item);
    });
    const result = await segmentEach(["a", "b"], segmentOne, {
      cancelToken: source.token,
      loadCb: vi.fn(),
    });

    expect(segmentOne).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ cancelled: true, annotations: [annots("a")] });
  });

  it("maps per-item progress onto the whole batch", async () => {
    const source = new CancelSource();
    const loadCb = vi.fn();
    await segmentEach(
      ["a", "b"],
      async (item, _idx, progress) => {
        progress(0.5, "tile 1/2");
        return annots(item);
      },
      { cancelToken: source.token, loadCb },
    );

    expect(loadCb.mock.calls).toEqual([
      [0, "Segmenting image 1 of 2"],
      [25, "Segmenting image 1 of 2 — tile 1/2"],
      [50, "Segmenting image 2 of 2"],
      [75, "Segmenting image 2 of 2 — tile 1/2"],
    ]);
  });
});
