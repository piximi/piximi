import { useCallback } from "react";

import { batch, useDispatch, useSelector, useStore } from "react-redux";

import { generateKind, generateUUID } from "core/entities";
import { useSegmenterApi } from "core/dl/segmentation";
import { sanitizeOptions } from "core/dl/segmentation/optionUtils";
import { toInferenceInput } from "core/dl/utils";
import { CancelSource } from "core/dl/cancel";

import { applicationSettingsSlice } from "store/applicationSettings";
import { dataSlice } from "store/data";
import { appTasksSlice } from "store/appTasks/appTasksSlice";
import { taskCancelRegistry } from "store/appTasks/taskCancelRegistry";
import {
  selectAllKinds,
  selectAnnotationEntities,
  selectAnnotationVolumeEntities,
  selectFullExtendedImages,
} from "store/data/selectors";

import { createCachedDecoder, isDuplicate } from "utils/iouUtils";
import { getStackTraceFromError } from "utils/logUtils";
import { AlertType } from "utils/enums";
import { useMeasurementsApi } from "utils/measurements/hooks/useMeasurementsApi";
import { pluralize } from "utils/stringUtils";

import { selectSelectedFullImages } from "@ProjectViewer/state/reselectors";

import { useSegmenter } from "./useSegmenter";

import type {
  AnnotationCategory,
  AnnotationObject,
  AnnotationVolume,
  Kind,
  Shape,
} from "core/entities";
import type {
  PredictedAnnotationObject,
  SegmentationFailure,
  SegmentationModelDetails,
} from "core/dl/segmentation/types";

import type { RootState } from "store/rootReducer";

import type { AlertState, LoadCB } from "utils/types";

export const usePredictSegmenter = () => {
  const dispatch = useDispatch();
  const store = useStore<RootState>();
  const allImages = useSelector(selectFullExtendedImages);
  const selectedImages = useSelector(selectSelectedFullImages);
  const kinds = useSelector(selectAllKinds);

  const {
    setModelStatus,
    loadedModel,
    channelSelection,
    optionValues,
    error,
    kindName,
  } = useSegmenter();
  const segApi = useSegmenterApi();
  const measurementsApi = useMeasurementsApi();

  const handleError = useCallback(
    async (error: Error, name: string, taskId: string) => {
      const stackTrace = await getStackTraceFromError(error);
      const errorMessage = `${error.name}:\n${error.message}`;

      const alertState: AlertState = {
        alertType: AlertType.Error,
        name: name,
        description: errorMessage,
        stackTrace: stackTrace,
      };
      if (import.meta.env.NODE_ENV !== "production") {
        console.error(
          alertState.name,
          "\n",
          alertState.description,
          "\n",
          alertState.stackTrace,
        );
      }
      dispatch(
        appTasksSlice.actions.taskFailed({ id: taskId, error: errorMessage }),
      );
      dispatch(
        applicationSettingsSlice.actions.updateAlertState({
          alertState: alertState,
        }),
      );
      setModelStatus("idle");
    },
    [dispatch, setModelStatus],
  );

  const predictSegmenter = async () => {
    if (!loadedModel || error) return;
    const Cancel = new CancelSource();
    Cancel.reset();
    const taskId = generateUUID();
    dispatch(
      appTasksSlice.actions.taskRegistered({
        id: taskId,
        type: "image-segmentation",
        progress: 0,
        status: "running",
        label: "Beginning Segmentation",
        cancellable: true,
        startedAt: Date.now(),
      }),
    );
    taskCancelRegistry.register(taskId, async () => {
      Cancel.signal();
      dispatch(
        appTasksSlice.actions.taskUpdated({
          id: taskId,
          progress: 100,
          status: "stopping",
          label: "Stopping...",
        }),
      );
    });
    const modelInfoResult = await segApi.getModelInfo(loadedModel.name);
    let modelDetails: SegmentationModelDetails;
    if (modelInfoResult.success) modelDetails = modelInfoResult.data;
    else {
      await handleError(
        new Error(
          `[predictSegmenter] ${modelInfoResult.reason.code}: ${modelInfoResult.reason.message}`,
          { cause: modelInfoResult.reason.cause },
        ),
        "fetch details error",
        taskId,
      );
      return;
    }

    if (!modelDetails.modelLoaded) {
      const loadResult = await segApi.loadModel(loadedModel.name);
      if (!loadResult.success) {
        await handleError(
          new Error(
            `[predictSegmenter] ${loadResult.reason.code}: ${loadResult.reason.message}`,
            { cause: loadResult.reason.cause },
          ),
          "fetch details error",
          taskId,
        );
      }
    }

    const inferenceImages =
      selectedImages.length > 0 ? selectedImages : allImages;

    if (inferenceImages.length === 0) {
      await handleError(
        new Error("Inference set is empty"),
        `There are no images to segment.`,
        taskId,
      );

      return;
    }

    /* PREDICT */
    setModelStatus("predicting");

    const progressCb: LoadCB = (
      progressPercent: number,
      progressMessage: string,
    ) => {
      dispatch(
        appTasksSlice.actions.taskUpdated({
          id: taskId,
          progress: progressPercent,
          label: progressMessage,
        }),
      );
    };

    progressCb(-1, "starting inference...");

    let predictedAnnotations: PredictedAnnotationObject[][];
    let predictionCancelled: boolean = false;
    let failures: SegmentationFailure[] = [];
    try {
      const channelIds = channelSelection;
      const inferenceInput = inferenceImages.map((item) =>
        toInferenceInput(item, channelIds),
      );
      const predictionResult = await segApi.predict(
        loadedModel.name,
        inferenceInput,
        Cancel.token,
        progressCb,
        sanitizeOptions(loadedModel.optionSchema, optionValues),
        kindName,
      );
      if (predictionResult.success) {
        predictedAnnotations = predictionResult.data.annotations;
        predictionCancelled = !!predictionResult.data.cancelled;
        failures = predictionResult.data.failures ?? [];
        for (let i = 0; i < predictedAnnotations.length; i++) {
          for (let j = 0; j < predictedAnnotations[i].length; j++) {
            const bbox = predictedAnnotations[i][j].boundingBox;
            let xDiff = 0;
            let yDiff = 0;

            if (bbox[0] < 0) {
              xDiff = Math.abs(bbox[0]);
            }
            if (bbox[1] < 0) {
              yDiff = Math.abs(bbox[1]);
            }
            predictedAnnotations[i][j].boundingBox = [
              bbox[0] + xDiff,
              bbox[1] + yDiff,
              bbox[2] + xDiff,
              bbox[3] + yDiff,
            ];
          }
        }
      } else
        throw new Error(
          `[predictSegmenter] ${predictionResult.reason.code}: ${predictionResult.reason.message}`,
          { cause: predictionResult.reason.cause },
        );
    } catch (error) {
      await handleError(error as Error, "Error in running predictions", taskId);
      taskCancelRegistry.unregister(taskId);
      return;
    }
    let addedCount = 0;
    let skippedCount = 0;
    try {
      const uniquePredictedKindNames = [
        ...new Set(
          predictedAnnotations.flatMap((imAnns) =>
            imAnns.map((ann) => ann.kindName as string),
          ),
        ),
      ];

      const addKindPayload: Array<{
        kind: Kind;
        category: AnnotationCategory;
      }> = [];

      const predictedKinds: Record<string, Kind> = {};
      uniquePredictedKindNames.forEach((kindName) => {
        const existingKind = kinds.find((k) => k.name === kindName);
        if (!existingKind) {
          const generated = generateKind(kindName);
          predictedKinds[generated.kind.name] = generated.kind;
          addKindPayload.push({
            kind: generated.kind,
            category: generated.unknownCategory,
          });
          return;
        }
        predictedKinds[existingKind.name] = existingKind;
      });

      dispatch(dataSlice.actions.batchAddKind(addKindPayload));
      // Snapshot after inference: the user may have edited annotations while it ran
      const state = store.getState();
      const annotationEntities = selectAnnotationEntities(state);
      const volumeEntities = selectAnnotationVolumeEntities(state);

      const annVolumes: AnnotationVolume[] = [];
      const annotations: AnnotationObject[] = [];
      const intensityBatches: Array<{
        channelRefs: Array<{ id: string }>;
        objs: AnnotationObject[];
      }> = [];

      const totalAnnotations = predictedAnnotations.reduce(
        (cnt: number, anns) => {
          cnt += anns.length;
          return cnt;
        },
        0,
      );
      dispatch(
        appTasksSlice.actions.taskUpdated({
          id: taskId,
          progress: -1,
          label: `Processing ${totalAnnotations} annotations`,
        }),
      );
      for await (const [i, _annotations] of predictedAnnotations.entries()) {
        const image = inferenceImages[i];
        const imageAnns: AnnotationObject[] = [];
        const existingByKind: Record<string, AnnotationObject[]> = {};
        for (const ann of Object.values(annotationEntities)) {
          if (
            !ann ||
            ann.imageId !== image.id ||
            ann.planeId !== image.activePlaneId
          )
            continue;
          const kindId = volumeEntities[ann.volumeId]?.kindId;
          if (!kindId) continue;
          (existingByKind[kindId] ??= []).push(ann);
        }
        const decodeCached = createCachedDecoder();

        for (let j = 0; j < _annotations.length; j++) {
          const { kindName, ...predictedAnn } = _annotations[j];
          const bbox = predictedAnn.boundingBox!;
          const width = bbox[2] - bbox[0];
          const height = bbox[3] - bbox[1];

          if (bbox[1] + height > image.shape.height) {
            continue;
          }

          const shape: Shape = {
            planes: 1,
            channels: image.shape.channels,
            width,
            height,
          };

          const annKind = predictedKinds[kindName];

          if (!annKind) {
            console.error("cannot find kind for annotation");
            continue;
          }
          if (
            isDuplicate(
              predictedAnn,
              existingByKind[annKind.id] ?? [],
              decodeCached,
            )
          ) {
            skippedCount++;
            continue;
          }
          const annVol: AnnotationVolume = {
            id: generateUUID(),
            kindId: annKind.id,
            imageId: image.id,
            categoryId: annKind.unknownCategoryId,
          };
          const finalAnn: AnnotationObject = {
            ...predictedAnn,
            shape,
            imageId: image.id,
            planeId: image.activePlaneId,
            volumeId: annVol.id,
          };
          annVolumes.push(annVol);
          annotations.push(finalAnn);
          imageAnns.push(finalAnn);
        }

        if (imageAnns.length > 0) {
          intensityBatches.push({
            channelRefs: image.channelsRef.map((c) => ({ id: c.id })),
            objs: imageAnns,
          });
        }
      }

      if (annotations.length > 0) {
        try {
          const [featureResults, intensityResults] = await Promise.all([
            measurementsApi.computeFeatures(annotations),
            measurementsApi.computeIntensityMeasurements(intensityBatches),
          ]);
          for (const ann of annotations) {
            if (featureResults[ann.id]) ann.features = featureResults[ann.id];
            if (intensityResults[ann.id])
              ann.intensityMeasurements = intensityResults[ann.id];
          }
        } catch (error) {
          console.warn(
            "[predictSegmenter] measurement computation failed; annotations will be added without features/intensityMeasurements",
            error,
          );
          dispatch(
            applicationSettingsSlice.actions.updateAlertState({
              alertState: {
                alertType: AlertType.Warning,
                name: "Measurement computation failed",
                description:
                  "Predicted annotations were added, but their measurements could not be computed.",
                stackTrace: await getStackTraceFromError(error as Error),
              },
            }),
          );
        }
      }

      batch(() => {
        dispatch(dataSlice.actions.batchAddAnnotationVolume(annVolumes));
        dispatch(dataSlice.actions.batchAddAnnotation(annotations));
      });
      addedCount = annotations.length;
    } catch (error) {
      await handleError(
        error as Error,
        "Error converting predictions to Piximi types",
        taskId,
      );

      taskCancelRegistry.unregister(taskId);

      return;
    }
    const addedSummary =
      skippedCount > 0
        ? `${addedCount} ${pluralize("annotation", addedCount)} added, ${skippedCount} skipped as duplicates`
        : `${addedCount} ${pluralize("annotation", addedCount)} added`;

    if (predictionCancelled)
      dispatch(appTasksSlice.actions.taskCancelled({ id: taskId }));
    else if (failures.length > 0) {
      /*
       * Any failed image ends the task as an error: a success toast closes
       * itself after a few seconds, and the failure must not go unseen. The
       * annotations from the images that did segment are kept.
       */
      const segmented = inferenceImages.length - failures.length;
      dispatch(
        appTasksSlice.actions.taskFailed({
          id: taskId,
          label: `${segmented} of ${inferenceImages.length} images segmented: ${addedSummary}`,
          error: `${failures.length} ${pluralize("image", failures.length)} failed to segment`,
          details: failures.map(({ index, message, technical }) => ({
            subject: inferenceImages[index]?.name ?? `Image ${index + 1}`,
            message,
            technical,
          })),
        }),
      );
    } else
      dispatch(
        appTasksSlice.actions.taskCompleted({
          id: taskId,
          label: `Segmentation finished: ${addedSummary}`,
        }),
      );
    setModelStatus("idle");

    taskCancelRegistry.unregister(taskId);
  };
  return predictSegmenter;
};
