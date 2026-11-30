import { useCallback, useRef, useState } from "react";

import { useDispatch, useStore } from "react-redux";

import { generateUUID } from "core/entities";
import { FileLoader } from "core/file-io/file-loader";
import { FILE } from "core/file-io/file-loader/types";
import {
  interpretFiles,
  reconcileChannelMetas,
} from "core/file-io/file-loader/fileInputUtils";
import { prepareTiffConfigs } from "core/file-io/file-loader/readers/TiffReader";

import { taskCancelRegistry } from "store/appTasks/taskCancelRegistry";
import { selectAllChannelMetas, selectExperiment } from "store/data/selectors";
import { dataSlice } from "store/data";
import { appTasksSlice } from "store/appTasks/appTasksSlice";

import { pluralize } from "utils/stringUtils";

import type { ImageSeries } from "core/entities";
import type {
  FileLoadWarning,
  TiffAnalysisResult,
  TiffDialogCallbackResult,
  TiffImportConfig,
  UploadOptionswithCallbacks,
} from "core/file-io/file-loader/types";

import type { RootState } from "store/rootReducer";
import type { AppTask } from "store/appTasks/types";

type UseFileLoaderReturn = {
  upload: (
    files: FileList,
    options?: UploadOptionswithCallbacks,
  ) => Promise<void>;
  isUploading: boolean;
  tiffDialogOpen: boolean;
  pendingTiffAnalysis: TiffAnalysisResult[] | null;

  handleConfirmTiffConfig: (config: TiffDialogCallbackResult) => void;
  handleCancelTiffConfig: () => void;
};

/**
 * Hook that orchestrates the upload pipeline
 *
 * Calls DataPipelineService for worker-based processing,
 * then dispatches the results to Redux
 */
export function useFileLoader(): UseFileLoaderReturn {
  const dispatch = useDispatch();
  const store = useStore<RootState>();
  const [isUploading, setIsUploading] = useState(false);
  const [tiffDialogOpen, setTiffDialogOpen] = useState(false);
  const [pendingTiffAnalysis, setPendingTiffAnalysis] = useState<
    TiffAnalysisResult[] | null
  >(null);
  const tiffResolverRef = useRef<
    ((config: TiffDialogCallbackResult | null) => void) | null
  >(null);

  const handleConfirmTiffConfig = useCallback(
    (config: TiffDialogCallbackResult) => {
      tiffResolverRef.current?.(config);
      setTiffDialogOpen(false);
      setPendingTiffAnalysis(null);
    },
    [],
  );
  const handleCancelTiffConfig = useCallback(() => {
    tiffResolverRef.current?.(null);
    setTiffDialogOpen(false);
    setPendingTiffAnalysis(null);
  }, []);

  const upload = useCallback(
    async (files: FileList): Promise<void> => {
      setIsUploading(true);
      const taskId = generateUUID();

      const uploadLabel = (processed: number) =>
        files.length === 1
          ? `Processing ${files[0].name}`
          : `Processed ${processed} of ${files.length} files`;

      const newTask: AppTask = {
        id: taskId,
        type: "file-upload",
        status: "running",
        progress: 0,
        label: uploadLabel(0),
        startedAt: Date.now(),
      };
      dispatch(appTasksSlice.actions.taskRegistered(newTask));
      const experiment = selectExperiment(store.getState());
      try {
        // 1. Run the pipeline (workers + IndexDB)
        const interpretationResults = interpretFiles(files);
        // TIFF-specific pre-analysis (the only format that needs a dialog)
        let tiffConfigs: Map<string, TiffImportConfig> | undefined;
        let cachedBuffers: Map<string, ArrayBuffer> | undefined;
        let tiffWarnings: FileLoadWarning[] = [];
        if (interpretationResults.imageType === FILE.TIFF) {
          const tiffPrep = await prepareTiffConfigs(
            files,
            (progress: { overallProgress: number }) => {
              dispatch(
                appTasksSlice.actions.taskUpdated({
                  id: taskId,
                  progress: progress.overallProgress,
                }),
              );
            },
            async (
              analysis: TiffAnalysisResult[],
            ): Promise<TiffDialogCallbackResult | null> => {
              return new Promise((resolve) => {
                setPendingTiffAnalysis(analysis);
                tiffResolverRef.current = resolve;
                setTiffDialogOpen(true);
              });
            },
          );
          if (tiffPrep === null) {
            dispatch(appTasksSlice.actions.taskCancelled({ id: taskId }));
            return;
          }
          tiffConfigs = tiffPrep.configs;
          cachedBuffers = tiffPrep.buffers;
          tiffWarnings = tiffPrep.warnings;
        }
        const fileLoader = new FileLoader(
          interpretationResults,
          tiffConfigs,
          cachedBuffers,
          experiment.channels,
        );
        taskCancelRegistry.register(taskId, () => fileLoader.cancel());

        // Only dispatch when the displayed percentage or label changes
        let lastKey = "";
        fileLoader.onProgress((progress) => {
          const label = uploadLabel(progress.processedCount);
          const key = `${progress.overallProgress}:${label}`;
          if (key === lastKey) return;
          lastKey = key;
          dispatch(
            appTasksSlice.actions.taskUpdated({
              id: taskId,
              progress: progress.overallProgress,
              label,
            }),
          );
        });
        const result = await fileLoader.uploadFiles(files);
        if (!result.success) {
          if (result.cancelled) {
            dispatch(appTasksSlice.actions.taskCancelled({ id: taskId }));
          } else {
            dispatch(
              appTasksSlice.actions.taskFailed({
                id: taskId,
                error: result.error.message,
              }),
            );
          }
          return;
        }

        const { imageSeries, images, planes, channels, channelMetas } =
          result.data[0];

        const reduxImageSeries: ImageSeries[] = [];
        imageSeries.forEach((series) => {
          reduxImageSeries.push({ ...series, experimentId: experiment.id });
        });

        if (!experiment.channels)
          dispatch(
            dataSlice.actions.setExperimentChannels(images[0].shape.channels),
          );

        // ChannelMetas are shared project-wide (one per channel index). Reconcile
        // the freshly-loaded per-series metas against any that already exist:
        // reuse + widen existing metas, or add the canonical set on first load.
        // Read state now (not via useSelector) so we see metas as they are at
        // reconcile time, not at render time.
        const {
          metasToAdd,
          metaUpdates,
          channels: reconciledChannels,
        } = reconcileChannelMetas(
          selectAllChannelMetas(store.getState()),
          channelMetas,
          channels,
          images[0].shape.channels,
        );

        dispatch(
          dataSlice.actions.addImageSeries({
            imageSeries: reduxImageSeries,
            images,
            planes,
            channels: reconciledChannels,
            channelMetas: metasToAdd,
          }),
        );
        if (metaUpdates.length > 0)
          dispatch(dataSlice.actions.batchUpdateChannelMeta(metaUpdates));

        const failures = result.failures ?? [];
        // A file that also failed to load is reported as a failure only.
        const failed = new Set(failures.map(({ fileName }) => fileName));
        const warnings = tiffWarnings
          .filter(({ fileName }) => !failed.has(fileName))
          .map(({ fileName, message, technical }) => ({
            subject: fileName,
            message,
            technical,
          }));

        if (failures.length > 0) {
          // As with segmentation, a partial failure ends the task as an error
          // so it can't auto-dismiss unseen; the loaded images are kept.
          const loaded = files.length - failures.length;
          dispatch(
            appTasksSlice.actions.taskFailed({
              id: taskId,
              label: `${loaded} of ${files.length} files loaded`,
              error: `${failures.length} ${pluralize("file", failures.length)} failed to load`,
              details: [
                ...failures.map(({ fileName, message }) => ({
                  subject: fileName,
                  message,
                })),
                ...warnings,
              ],
            }),
          );
        } else {
          dispatch(
            appTasksSlice.actions.taskCompleted({
              id: taskId,
              ...(warnings.length > 0 && {
                label: `${warnings.length} ${pluralize("TIFF", warnings.length)} imported as a single plane`,
                details: warnings,
              }),
            }),
          );
        }

        return;
      } catch (err) {
        dispatch(
          appTasksSlice.actions.taskFailed({
            id: taskId,
            error:
              err instanceof Error ? err.message : "Failed to upload files",
          }),
        );
        return;
      } finally {
        taskCancelRegistry.unregister(taskId);
        setIsUploading(false);
      }
    },
    [dispatch, store],
  );

  return {
    upload,
    isUploading,
    tiffDialogOpen,
    pendingTiffAnalysis,
    handleConfirmTiffConfig,
    handleCancelTiffConfig,
  };
}
