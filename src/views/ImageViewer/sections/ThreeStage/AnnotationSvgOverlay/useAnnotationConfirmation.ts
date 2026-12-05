import { useCallback } from "react";

import { useDispatch, useSelector } from "react-redux";

import { useSound } from "use-sound";

import { generateUUID, representsUnknown } from "core/entities";
import { Partition } from "core/dl/enums";

import { dataSlice } from "store/data";
import { selectActiveChannels } from "store/data/selectors";
import { selectSoundEnabled } from "store/applicationSettings/selectors";

import { computeObjectFeatures } from "utils/measurements/computeObjectFeatures";
import { computeObjectIntensityMeasurements } from "utils/measurements/computeObjectIntensityMeasurements";
import { rleEncodeArray } from "utils/image";

import createAnnotationSoundEffect from "data/sounds/pop-up-on.mp3";
import deleteAnnotationSoundEffect from "data/sounds/pop-up-off.mp3";

import { selectActiveViewerImage } from "@ImageViewer/state/imageViewerData/reselectors";
import { selectSelectedCategory } from "@ImageViewer/state/imageViewerData/selectors";
import { imageViewerDataSlice } from "@ImageViewer/state/imageViewerData";
import {
  selectOverlapCandidateIds,
  selectPendingOperation,
  selectSelectionOperandIds,
  selectSelectionOverlaps,
} from "@ImageViewer/state/operations/reselectors";
import { selectWorkingAnnotationEntity } from "@ImageViewer/state/annotator/selectors";
import { annotatorSlice } from "@ImageViewer/state/annotator";

import type { AnnotationObject, AnnotationVolume } from "core/entities";

import type { RootState } from "store/rootReducer";

import type { AnnotationTool } from "@ImageViewer/core/annotation-tools";

export const useAnnotationConfirmation = (annotationTool: AnnotationTool) => {
  const dispatch = useDispatch();
  const activeImage = useSelector(selectActiveViewerImage);
  /*
   * Every channel on the active plane, hidden ones included. `activeImage`'s
   * own `channelsRef` drops hidden channels (it drives rendering), but
   * intensity measurements should not depend on what is currently displayed.
   */
  const measuredChannels = useSelector((state: RootState) =>
    selectActiveChannels(state, activeImage?.id ?? ""),
  );
  const selectedCategory = useSelector(selectSelectedCategory);
  const workingAnnotation = useSelector(selectWorkingAnnotationEntity);
  const pendingOperation = useSelector(selectPendingOperation);
  const workingAnnotationEntity = useSelector(selectWorkingAnnotationEntity);
  const overlapCandidates = useSelector(selectOverlapCandidateIds);
  const selectionOperands = useSelector(selectSelectionOperandIds);
  const selectionOverlaps = useSelector(selectSelectionOverlaps);
  const soundEnabled = useSelector(selectSoundEnabled);
  const [playCreate] = useSound(createAnnotationSoundEffect);
  const [playDelete] = useSound(deleteAnnotationSoundEffect);

  const clearAnnotation = useCallback(() => {
    annotationTool.deselect();

    dispatch(annotatorSlice.actions.setWorkingAnnotation(undefined));
    dispatch(annotatorSlice.actions.clearPendingOperation());
  }, [annotationTool, dispatch]);

  /**
   * Rewrite each changed annotation's geometry in place and delete the operands
   * folded into it. Identity is deliberately untouched: keeping `volumeId`
   * preserves category, kind and prediction metadata, which live on the volume.
   * Features are recomputed because they are mask-derived and would otherwise
   * go stale and corrupt feature-range filtering.
   */
  const applyOperation = useCallback(async () => {
    if (!pendingOperation || pendingOperation.empty || !activeImage) return;
    const entries = Object.entries(pendingOperation.updates);
    if (entries.length === 0) return;

    const objs = entries.map(([id, region]) => ({
      id,
      boundingBox: region.bbox,
      decodedMask: region.mask,
      encodedMask: [],
    }));
    const features = computeObjectFeatures(
      objs.map((o) => ({ ...o, features: undefined })),
    );
    const intensities = await computeObjectIntensityMeasurements([
      { channelRefs: measuredChannels, objs },
    ]);

    for (const [id, region] of entries) {
      dispatch(
        dataSlice.actions.updateAnnotationMask({
          id,
          boundingBox: region.bbox,
          encodedMask: rleEncodeArray(region.mask),
          features: features[id],
          intensityMeasurements: intensities[id],
        }),
      );
    }
    if (pendingOperation.absorbedIds.length) {
      dispatch(
        dataSlice.actions.batchDeleteAnnotation(pendingOperation.absorbedIds),
      );
      dispatch(
        imageViewerDataSlice.actions.forgetAnnotationIds(
          pendingOperation.absorbedIds,
        ),
      );
    }
    if (soundEnabled) playCreate();
    clearAnnotation();
  }, [
    pendingOperation,
    dispatch,
    clearAnnotation,
    soundEnabled,
    playCreate,
    activeImage,
    measuredChannels,
  ]);

  const confirmAnnotation = useCallback(async () => {
    if (!activeImage || !workingAnnotation.saved || !selectedCategory) return;
    const wAnn = workingAnnotation.saved;
    const volume: AnnotationVolume = {
      id: generateUUID(),
      imageId: wAnn.imageId,
      kindId: selectedCategory.kindId,
      categoryId: selectedCategory.id,
    };
    const bboxW = wAnn.boundingBox[2] - wAnn.boundingBox[0];
    const bboxH = wAnn.boundingBox[3] - wAnn.boundingBox[1];
    const annotation: AnnotationObject = {
      id: generateUUID(),
      imageId: wAnn.imageId,
      planeId: wAnn.planeId,
      volumeId: volume.id,
      partition: Partition.Unassigned,
      shape: { planes: 1, width: bboxW, height: bboxH, channels: 1 },
      boundingBox: wAnn.boundingBox,
      encodedMask: rleEncodeArray(wAnn.decodedMask),
    };
    const features = computeObjectFeatures([
      { ...annotation, decodedMask: wAnn.decodedMask },
    ]);
    const channelMeasurements = await computeObjectIntensityMeasurements([
      {
        channelRefs: measuredChannels,
        objs: [
          {
            ...annotation,
            decodedMask: wAnn.decodedMask,
          },
        ],
      },
    ]);
    annotation.features = features[annotation.id];
    annotation.intensityMeasurements = channelMeasurements[annotation.id];

    dispatch(dataSlice.actions.addAnnotationVolume(volume));
    dispatch(dataSlice.actions.addAnnotation(annotation));

    if (soundEnabled) playCreate();

    clearAnnotation();
  }, [
    activeImage,
    measuredChannels,
    workingAnnotation,
    selectedCategory,
    soundEnabled,
    dispatch,
    clearAnnotation,
    playCreate,
  ]);

  const cancel = useCallback(() => {
    clearAnnotation();
    if (soundEnabled) playDelete();
  }, [clearAnnotation, soundEnabled, playDelete]);

  const staged = !!pendingOperation && !pendingOperation.empty;
  const hasUpdates = !!pendingOperation || !!workingAnnotation.saved;
  const confirm = staged ? applyOperation : confirmAnnotation;
  const canConfirm = staged || !!workingAnnotation.saved;
  const unknownKind = representsUnknown(selectedCategory.kindId);

  const hasStroke = !!workingAnnotationEntity.saved;

  // Combining needs a second operand from somewhere: an overlapped annotation
  // when there is a stroke, or a second click-selected annotation when not.
  const canCombine = hasStroke
    ? overlapCandidates.length > 0
    : selectionOperands.length >= 2;

  const canIntertract = hasStroke
    ? overlapCandidates.length > 0
    : selectionOverlaps;

  const numOverlapping = overlapCandidates.length;

  return {
    confirm,
    cancel,
    canConfirm,
    hasUpdates,
    canCombine,
    hasStroke,
    numOverlapping,
    canIntertract,
    unknownKind,
  };
};
