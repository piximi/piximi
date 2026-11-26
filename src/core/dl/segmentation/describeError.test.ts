import { describe, expect, it } from "vitest";

import { describeSegmentationError } from "./describeError";

const shapeError = (expected: string, actual: string) =>
  `The shape of dict['input_1'] provided in model.execute(dict) must be [${expected}], but was [${actual}]`;

describe("describeSegmentationError", () => {
  it("returns undefined for errors it doesn't recognise", () => {
    expect(describeSegmentationError("boom")).toBeUndefined();
  });

  describe("input shape mismatches", () => {
    it("explains a channel count mismatch", () => {
      expect(
        describeSegmentationError(shapeError("-1,-1,-1,3", "1,512,512,4")),
      ).toBe(
        "This model expects 3-channel images; this image has 4. Check the channel selection for the model.",
      );
    });

    it("explains a fixed-size mismatch", () => {
      expect(
        describeSegmentationError(shapeError("-1,256,256,3", "1,512,512,3")),
      ).toBe(
        "This model expects images of 256×256 pixels; this image is 512×512.",
      );
    });

    it("does not blame channels when the size is also wrong", () => {
      expect(
        describeSegmentationError(shapeError("-1,256,256,3", "1,512,512,4")),
      ).toBe(
        "This model expects images of 256×256 pixels; this image is 512×512.",
      );
    });

    it("falls back to a generic sentence when the ranks differ", () => {
      expect(
        describeSegmentationError(shapeError("-1,-1,-1,3", "512,512")),
      ).toBe("This image's dimensions don't match what the model expects.");
    });
  });

  it("explains a Cellpose diameter that upscales too far", () => {
    const raw =
      "diameterResize: requested output 8192x8192 (scale 4.00) exceeds the safe limit (4096x4096). Source is 2048x2048; estimated diameter is 7.5. Increase diameter to downscale less aggressively.";

    expect(describeSegmentationError(raw)).toBe(
      "With a cell diameter of 7.5, this image would be resized to 8192×8192 pixels, which is too large. Increase the diameter or use a smaller image.",
    );
  });

  it.each([
    ["Requested texture size [20000,20000] is invalid.", "too large"],
    ["Unable to create WebGLTexture.", "ran out of memory"],
    ["Failed to compile fragment shader.", "ran out of memory"],
    ["Array buffer allocation failed", "enough memory"],
    ["Out of Memory", "enough memory"],
  ])("explains %s", (raw, expected) => {
    expect(describeSegmentationError(raw)).toContain(expected);
  });
});
