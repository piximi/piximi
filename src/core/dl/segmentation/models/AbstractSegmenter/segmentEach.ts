import { CancelSource, type Token } from "core/dl/cancel";

import { describeSegmentationError } from "../../describeError";

import type { LoadCB } from "utils/types";

import type {
  PredictedAnnotationObject,
  SegmentationFailure,
  SegmentationResults,
} from "../../types";

/**
 * Reports progress within the image currently being segmented. `fraction` is
 * in [0, 1]; `detail` is appended to the per-image label.
 */
export type ItemProgress = (fraction: number, detail?: string) => void;

type SegmentEachOptions = {
  cancelToken: Token;
  loadCb: LoadCB;
  /*
   * Prepended to every label, e.g. "2/2 " for models that preprocess the whole
   * batch as stage 1 before segmenting.
   */
  labelPrefix?: string;
};

/**
 * The per-image loop shared by every segmenter: checks for cancellation before
 * each image, reports progress, and keeps one image's failure from aborting the
 * rest of the batch.
 */
export async function segmentEach<T>(
  items: readonly T[],
  segmentOne: (
    item: T,
    idx: number,
    progress: ItemProgress,
  ) => Promise<PredictedAnnotationObject[]>,
  { cancelToken, loadCb, labelPrefix = "" }: SegmentEachOptions,
): Promise<SegmentationResults> {
  const n = items.length;
  const annotations: Array<PredictedAnnotationObject[]> = [];
  const failures: SegmentationFailure[] = [];
  const withFailures = (results: SegmentationResults): SegmentationResults =>
    failures.length > 0 ? { ...results, failures } : results;

  try {
    for (const [idx, item] of items.entries()) {
      await CancelSource.throwIfSignaled(cancelToken);

      const label = `${labelPrefix}Segmenting image ${idx + 1} of ${n}`;
      loadCb(Math.round((idx / n) * 100), label);
      const progress: ItemProgress = (fraction, detail) =>
        loadCb(
          Math.round(((idx + fraction) / n) * 100),
          detail ? `${label} — ${detail}` : label,
        );

      try {
        annotations.push(await segmentOne(item, idx, progress));
      } catch (e) {
        console.error(e);
        const raw = e instanceof Error ? e.message : String(e);
        const friendly = describeSegmentationError(raw);
        failures.push(
          friendly
            ? { index: idx, message: friendly, technical: raw }
            : { index: idx, message: raw },
        );
        /*
         * Callers pair `annotations[i]` with `items[i]` by position, so a
         * failed image still needs an entry — skipping it would shift every
         * later image's annotations onto its predecessor.
         */
        annotations.push([]);
      }
    }
  } catch (err) {
    // Identified by name: Comlink rebuilds errors as plain `Error`s.
    if ((err as Error).name === "TaskCancelledError")
      return withFailures({ cancelled: true, annotations });
    throw err;
  }

  // Failures are returned, not reported as progress, so the caller decides
  // how the task ends.
  return withFailures({ annotations });
}
