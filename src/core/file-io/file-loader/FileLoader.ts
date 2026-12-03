import * as Comlink from "comlink";

import {
  type Channel,
  type ChannelMeta,
  type Plane,
  type ImageObject,
  STORES,
} from "core/entities";
import { DataConnector } from "core/data-connector";

import { parseError } from "utils/logUtils";

import { overallProgress } from "./progress";

import type { Progress, TaskError } from "utils/types";
import type { CancelToken } from "utils/workers/types";

import type {
  ChannelResult,
  FileInterpretationResult,
  FileUploadResult,
  IFileLoader,
  ImageSeriesResult,
  ImportImageInput,
  LoadAndPrepareOutput,
  ReaderResult,
  StageName,
  TiffImportConfig,
  UploadStage,
} from "./types";

const initialProgress = (): Progress => ({
  stage: "idle",
  stageProgress: 0,
  overallProgress: 0,
  processedCount: 0,
  totalCount: 0,
  errors: new Map<string, TaskError[]>(),
  warnings: [],
});

type OnProgressCallback = (args: { value: number; stage: StageName }) => void;
interface LoadImageWorkerAPI {
  loadImage(
    payload: ImportImageInput,
    cancelToken: CancelToken,
    onProgress: OnProgressCallback,
    requiredChannels?: number,
  ): Promise<LoadAndPrepareOutput>;
}
/**
 * FileLoader
 *
 * Central orchestrator for all data ingestion operations in Piximi.
 * Coordinates between workers (for heavy processing), IndexedDB (for storage),
 * and Redux (for state management).
 *
 * Key principles:
 * - All heavy work happens in workers
 * - Data is fully prepared before entering Redux
 * - Progress is reported at each stage
 * - Operations are cancellable
 */
export class FileLoader implements IFileLoader {
  private activeWorkers: Worker[] = [];
  private storage: DataConnector;
  private progress: Progress = initialProgress();
  private progressListeners: Set<(progress: Progress) => void> = new Set();
  private abortController: AbortController | null = null;
  private tiffConfigs?: Map<string, TiffImportConfig>;
  private cachedBuffers?: Map<string, ArrayBuffer>;
  private fileIntepretation: FileInterpretationResult;
  private requiredChannels?: number;

  public constructor(
    fileIntepretation: FileInterpretationResult,
    tiffConfigs?: Map<string, TiffImportConfig>,
    cachedBuffers?: Map<string, ArrayBuffer>,
    requiredChannels?: number,
  ) {
    this.storage = DataConnector.getInstance();
    this.fileIntepretation = fileIntepretation;
    this.tiffConfigs = tiffConfigs;
    this.cachedBuffers = cachedBuffers;
    this.requiredChannels = requiredChannels;
  }

  // ============================================================
  // Main Entry Points
  // ============================================================

  /**
   * Upload and process files
   *
   * 1. Analyze files to detect types
   * 2. Handle time series grouping
   * 3. Dispatch to workers for loading + preparation
   * 4. Store tensors in IndexedDB
   * 5. Return data ready for Redux dispatch
   */

  async uploadFiles(files: FileList): Promise<FileUploadResult> {
    this.resetProgress();

    try {
      // Analysis (the TIFF pre-pass) has already run in the caller, so start
      // at the load stage — reporting analyze(0) here would drop the bar back
      // to 0 after the pre-pass filled it.
      this.updateProgress({
        stage: "Loading Images",
        totalCount: files.length,
        overallProgress: overallProgress("load", 0),
      });
      const imageResults = await this.dispatchFiles(
        files,
        this.fileIntepretation.fileResults,
        this.tiffConfigs,
        this.cachedBuffers,
      );

      if (!imageResults.success) {
        if (imageResults.cancelled) {
          return { success: false, cancelled: true };
        }
        return {
          success: false,
          cancelled: false,
          error: imageResults.error,
        };
      }

      this.updateProgress({
        overallProgress: overallProgress("store", 0),
      });
      const storageResult = await this.storeAndAttach(
        imageResults.data.channelData,
      );

      if (!storageResult.success) {
        this.updateProgress({ stage: "error" });
        return {
          success: false,
          cancelled: false,
          error: storageResult.error,
        };
      }

      // Collect results — to be dispatched by the caller
      // (DataPipelineService does NOT dispatch to Redux directly;
      //  it returns data that the React component dispatches)

      this.updateProgress({
        overallProgress: overallProgress("finalize", 1),
      });
      this.updateProgress({ stage: "idle" });

      // Files that failed while others loaded. Without these the upload
      // would read as a full success with the failed files silently missing.
      const failures = [...this.progress.errors.values()]
        .flat()
        .map(({ source, error }) => ({
          fileName: source,
          message: error.message,
        }));

      return {
        success: true,
        cancelled: false,
        ...(failures.length > 0 && { failures }),
        data: [
          {
            fileName: files[0].name,
            imageSeries: imageResults.data.imageSeries,
            images: imageResults.data.images,
            planes: imageResults.data.planes,
            channelMetas: imageResults.data.channelMetas,
            channels: storageResult.channels,
          },
        ],
      };
    } catch (err) {
      this.updateProgress({ stage: "error" });
      throw err;
    }
  }

  async dispatchFiles(
    files: FileList,
    fileAnalyses: FileInterpretationResult["fileResults"],
    tiffConfigs?: Map<string, TiffImportConfig>,
    cachedBuffers?: Map<string, ArrayBuffer>,
  ): Promise<ReaderResult> {
    const workerTasks: Array<{
      fileName: string;
      promise: Promise<LoadAndPrepareOutput>;
    }> = [];
    let completed = 0;
    const inFlight = new Map<number, number>(); // file index → worker fraction 0..1

    const reportLoad = () => {
      let partial = 0;
      for (const f of inFlight.values()) partial += f;
      this.updateProgress({
        processedCount: completed,
        overallProgress: overallProgress(
          "load",
          (completed + partial) / files.length,
        ),
      });
    };
    for (let i = 0; i < files.length; i++) {
      if (this.abortController?.signal.aborted) {
        return { success: false, cancelled: true };
      }

      const file = files[i];
      try {
        const fileData =
          cachedBuffers?.get(file.name) ?? (await file.arrayBuffer());
        // The buffer is transferred below, which detaches it here. Drop the
        // cache entry so nothing can reach the empty husk; a second file with
        // the same name then reads its own bytes instead.
        cachedBuffers?.delete(file.name);
        const worker = new Worker(
          new URL("./worker/loadImageWorker.ts", import.meta.url),
          { type: "module" },
        );
        this.activeWorkers.push(worker);
        const proxy = Comlink.wrap<LoadImageWorkerAPI>(worker);
        const abortController = this.abortController;
        const promise = proxy
          .loadImage(
            // Move the buffer rather than structured-clone it: a copy would
            // hold each file in memory twice (2 GB for a 1 GB image).
            Comlink.transfer(
              {
                fileData,
                fileName: file.name,
                mimeType: fileAnalyses[file.name].mimeType,
                dimConfig: tiffConfigs?.get(file.name),
              },
              [fileData],
            ),
            {
              get cancelled() {
                return abortController?.signal.aborted ?? false;
              },
            },
            Comlink.proxy(({ value, stage }) => {
              inFlight.set(i, overallProgress(stage, value) / 100);
              reportLoad();
            }),
            this.requiredChannels,
          )
          .finally(() => {
            worker.terminate();
            this.activeWorkers = this.activeWorkers.filter((w) => w !== worker);
            inFlight.delete(i);
            completed++;
            reportLoad();
          });

        workerTasks.push({ fileName: file.name, promise });
      } catch (err) {
        this.updateErrors({
          source: file.name,
          error: parseError(err),
          recoverable: true,
        });
      }
    }

    return this.processImages(workerTasks);
  }

  async processImages(
    workerTasks: {
      fileName: string;
      promise: Promise<LoadAndPrepareOutput>;
    }[],
  ): Promise<ReaderResult> {
    // --  Await all worker tasks
    const results: Array<{
      fileName: string;
      output: LoadAndPrepareOutput;
    }> = [];

    for (const { fileName, promise } of workerTasks) {
      if (this.abortController?.signal.aborted) {
        return { success: false, cancelled: true };
      }
      try {
        const output = await promise;
        results.push({ fileName, output });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          // Cancelled -- don't count as error
          continue;
        }
        this.updateErrors({
          source: fileName,
          error: parseError(err),
          recoverable: true,
        });
      }
    }

    if (results.length === 0) {
      this.updateProgress({ stage: "error" });
      return {
        success: false,
        cancelled: false,
        error: this.collectErrors("Failed to load any files"),
      };
    }

    const channelCounts = new Set(
      results.flatMap((result) =>
        result.output.images.map((image) => image.shape.channels),
      ),
    );
    if (channelCounts.size !== 1) {
      this.updateProgress({ stage: "error" });
      return {
        success: false,
        cancelled: false,
        error: new Error(
          `All images must have the same number of channels (found ${[...channelCounts].join(", ")})`,
        ),
      };
    }
    const channelData: ChannelResult[] = [];
    const imageSeries: ImageSeriesResult[] = [];
    const images: ImageObject[] = [];
    const planes: Plane[] = [];
    const channelMetas: ChannelMeta[] = [];

    results.forEach((result) => {
      imageSeries.push(...result.output.imageSeries);
      images.push(...result.output.images);
      planes.push(...result.output.planes);
      channelMetas.push(...result.output.channelMetas);
      channelData.push(...result.output.channels);
    });
    return {
      success: true,
      data: { imageSeries, channelMetas, images, planes, channelData },
    };
  }
  async storeAndAttach(
    channelData: ChannelResult[],
  ): Promise<
    { success: false; error: Error } | { success: true; channels: Channel[] }
  > {
    const storageItems = channelData.map((channel) => ({
      id: channel.id,
      storeName: STORES.CHANNEL_DATA,
      data: channel,
    }));
    const storageResult = await this.storage.storeBatch(storageItems);

    if (!storageResult.success) {
      this.updateErrors({
        source: "indexedDB",
        error: storageResult.error,
        recoverable: true,
      });
      return { success: false, error: storageResult.error };
    }

    // -- Stage 4: Build Redux-ready payload
    const refsById = new Map(
      storageResult.data.map((ref) => [ref.storageId, ref]),
    );
    const channels: Channel[] = channelData.map((item) => {
      const { data: _data, histogram: _histogram, ...rest } = item;
      return {
        ...rest,
        storageReference: refsById.get(rest.id)!,
      };
    });
    this.updateProgress({
      overallProgress: overallProgress("store", 1),
    });

    return { success: true, channels: channels };
  }

  // ============================================================
  // Progress Management
  // ============================================================

  /**
   * Subscribe to progress updates
   * Returns unsubscribe function
   */
  onProgress(callback: (progress: Progress) => void): () => void {
    this.progressListeners.add(callback);
    // Immediately send current progress
    callback(this.progress);
    return () => {
      this.progressListeners.delete(callback);
    };
  }

  /**
   * Get current progress
   */
  getProgress(): Progress {
    return { ...this.progress };
  }

  /**
   * Get current stage
   */
  getStatus(): UploadStage {
    return this.progress.stage as UploadStage;
  }

  /**
   * Cancel current operation
   */
  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
      for (const worker of this.activeWorkers) {
        worker.terminate();
      }
      this.activeWorkers = [];
      this.updateProgress({ stage: "cancelled" });
    }
  }

  // ============================================================
  // PUBLIC -- END
  // ============================================================
  // ============================================================
  // PRIVATE -- START
  // ============================================================

  private updateProgress(updates: Partial<Progress>): void {
    this.progress = { ...this.progress, ...updates };
    this.notifyProgressListeners();
  }
  private updateErrors(error: TaskError): void {
    const sourceErrors = this.progress.errors.get(error.source);
    if (sourceErrors === undefined) {
      this.progress.errors.set(error.source, [error]);
      return;
    }
    this.progress.errors.set(error.source, [...sourceErrors, error]);
  }
  private collectErrors(fallback: string): Error {
    const all = [...this.progress.errors.values()].flat();
    if (all.length === 0) return new Error(fallback);
    if (all.length === 1) return all[0].error;
    return new Error(
      all.map(({ source, error }) => `${source}: ${error.message}`).join("\n"),
    );
  }

  private notifyProgressListeners(): void {
    for (const listener of this.progressListeners) {
      listener(this.progress);
    }
  }

  private resetProgress(): void {
    this.progress = initialProgress();
    this.abortController = new AbortController();
  }

  // ============================================================
  // PRIVATE -- END
  // ============================================================
}
