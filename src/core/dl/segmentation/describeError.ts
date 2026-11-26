/**
 * Turns a low-level error from TF.js, ONNX Runtime or cellpose-js into a
 * sentence a user can act on. The caller keeps the original message as the
 * technical detail, so a rule only has to explain, not preserve.
 */
export type ErrorRule = {
  pattern: RegExp;
  describe: (match: RegExpMatchArray) => string;
};

/*
 * Checked in order; the first match wins, so put specific patterns before
 * general ones. Real messages these models throw:
 *
 * - tfjs-converter, wrong input shape:
 *   "The shape of dict['input_1'] provided in model.execute(dict) must be
 *    [-1,-1,-1,3], but was [1,512,512,4]"
 * - tfjs-backend-webgl, image too large or GPU out of memory:
 *   "Requested texture size [20000,20000] is invalid."
 *   "Unable to create WebGLTexture."
 *   "Failed to compile fragment shader."
 * - cellpose-js, diameter rescale too large:
 *   "diameterResize: requested output 30000x30000 (scale 4.00) ..."
 */
export const SEGMENTATION_ERROR_RULES: ErrorRule[] = [
  {
    pattern: /must be \[([^\]]*)\], but was \[([^\]]*)\]/,
    describe: ([, expected, actual]) => describeShapeMismatch(expected, actual),
  },
  {
    pattern:
      /diameterResize: requested output (\d+)x(\d+).*diameter is (\d+(?:\.\d+)?)/,
    describe: ([, w, h, diameter]) =>
      `With a cell diameter of ${diameter}, this image would be resized to ${w}×${h} pixels, which is too large. Increase the diameter or use a smaller image.`,
  },
  {
    pattern: /Requested texture size \[?(\d+),\s*(\d+)\]? is invalid/,
    describe: () =>
      "The image is too large for this device's GPU. Try cropping or downsampling it.",
  },
  {
    // Shader compilation also fails for other reasons (driver bugs), so this
    // says "likely" rather than claiming the cause.
    pattern: /Unable to create WebGLTexture|Failed to compile fragment shader/,
    describe: () =>
      "The GPU likely ran out of memory. Try fewer or smaller images, or close other GPU-heavy tabs.",
  },
  {
    pattern: /out of memory|Array buffer allocation failed/i,
    describe: () =>
      "There wasn't enough memory to segment this image. Try a smaller image or fewer images at once.",
  },
];

/*
 * tfjs-converter prints both shapes as comma lists; `-1` means "any size".
 * Models here take [batch, height, width, channels], so a mismatch in the last
 * position is a channel problem and one in the middle is a size problem.
 * Anything else falls back to a generic sentence rather than guessing.
 */
const describeShapeMismatch = (expected: string, actual: string): string => {
  const exp = expected.split(",").map((d) => Number(d.trim()));
  const act = actual.split(",").map((d) => Number(d.trim()));
  const generic = "This image's dimensions don't match what the model expects.";

  if (exp.length !== act.length || [...exp, ...act].some(Number.isNaN))
    return generic;

  const fits = (e: number, a: number) => e === -1 || e === a;
  const last = exp.length - 1;

  if (
    !fits(exp[last], act[last]) &&
    exp.slice(0, last).every((e, i) => fits(e, act[i]))
  )
    return `This model expects ${exp[last]}-channel images; this image has ${act[last]}. Check the channel selection for the model.`;

  if (exp.length === 4 && (!fits(exp[1], act[1]) || !fits(exp[2], act[2]))) {
    const size = (h: number, w: number) =>
      `${h === -1 ? "any" : h}×${w === -1 ? "any" : w}`;
    return `This model expects images of ${size(exp[1], exp[2])} pixels; this image is ${act[1]}×${act[2]}.`;
  }

  return generic;
};

export const describeSegmentationError = (
  raw: string,
  rules: ErrorRule[] = SEGMENTATION_ERROR_RULES,
): string | undefined => {
  for (const { pattern, describe } of rules) {
    const match = raw.match(pattern);
    if (match) return describe(match);
  }
  return undefined;
};
