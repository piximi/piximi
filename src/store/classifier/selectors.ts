import { shallowEqual } from "react-redux";

import { createSelector, lruMemoize } from "@reduxjs/toolkit";

import type {
  ModelLifecycleStatus,
  ModelInfo,
  Run,
  EvaluationResult,
} from "core/dl/classification/types";

import type { RootState } from "store/rootReducer";

import type {
  ClassifierState,
  KindClassifier,
  KindClassifierDict,
  SoftmaxById,
} from "./types";

/*
 * Kind Classifier Record
 */
const selectKindClassifierDict = ({
  classifier,
}: {
  classifier: ClassifierState;
}): KindClassifierDict => {
  return classifier.kindClassifiers;
};
export const selectAllCreatedModelNames = createSelector(
  selectKindClassifierDict,
  (kcd): string[] =>
    Object.values(kcd).flatMap((kc) => Object.keys(kc.modelInfoDict)),
  {
    memoize: lruMemoize,
    memoizeOptions: { resultEqualityCheck: shallowEqual },
  },
);

/*
 * Kind Classifier
 */
export const selectKindClassifier = createSelector(
  selectKindClassifierDict,
  (_state: RootState, kindId: string) => kindId,
  (kci, kindId): KindClassifier => {
    const kc = kci[kindId];
    if (!kc) {
      throw new Error(`No classifiers for kind ${kindId}`);
    }
    return kc;
  },
);
export const selectModelLifecycleStatus = createSelector(
  selectKindClassifier,
  (kc): ModelLifecycleStatus => kc.status,
);
export const selectIsModelTrained = createSelector(
  selectKindClassifier,
  (kc) => {
    const activeModel = kc.activeModel;
    if (!activeModel) return false;
    return !!kc.modelInfoDict[activeModel].trained;
  },
);
export const selectActiveSoftmaxById = createSelector(
  selectKindClassifier,
  (kc): SoftmaxById | undefined => kc.activeSoftmaxById,
);
export const selectActiveModelName = createSelector(
  selectKindClassifier,
  (kc): string | undefined => {
    return kc.activeModel;
  },
);

export const selectKindModelNames = createSelector(selectKindClassifier, (kc) =>
  Object.keys(kc.modelInfoDict),
);

/*
 * Model Info
 */
const selectModelInfo = createSelector(
  selectKindClassifier,
  (kc): ModelInfo | undefined => {
    const modelName = kc.activeModel;
    if (!modelName) return;
    return kc.modelInfoDict[modelName];
  },
);

export const selectModelIsValid = createSelector(
  selectModelInfo,
  (info): boolean | undefined => info?.valid,
);
/**
 * Fitting now would keep training the active model's weights rather than start
 * a new model. Mirrors the init/continue branch in useFitClassifier, which
 * only reinitialises when there is no active model or it is invalid; a
 * selected model that was never trained still behaves like a fresh fit.
 */
export const selectFitContinuesTraining = createSelector(
  selectModelInfo,
  (info): boolean => !!info?.valid && !!info?.trained,
);
export const selectModelIsTrained = createSelector(
  selectModelInfo,
  (info): boolean | undefined => info?.trained,
);
export const selectModelPreprocessSettings = createSelector(
  selectModelInfo,
  (info) => info?.preprocessSettings,
);
export const selectModelOptimizerSettings = createSelector(
  selectModelInfo,
  (info) => info?.optimizerSettings,
);
export const selectModelTargetName = createSelector(
  selectKindClassifier,
  (kc) => kc.modelTargetName,
);
export const selectNewModelArch = createSelector(
  selectKindClassifier,
  (kc) => kc.newModelArch,
);

/*
 * Active Runs
 */
export const selectRunsForActiveModel = createSelector(
  selectModelInfo,
  (info): Run[] => {
    return info?.runs ?? [];
  },
);
export const selectModelEvaluationResults = createSelector(
  [selectRunsForActiveModel],
  (runs): EvaluationResult[] => {
    const evalResults: EvaluationResult[] = [];
    for (const run of runs) {
      if (!run.evalResults) continue;
      evalResults.push(run.evalResults);
    }
    return evalResults;
  },
);
