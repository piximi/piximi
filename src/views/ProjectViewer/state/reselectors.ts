import { createSelector } from "@reduxjs/toolkit";
import { difference } from "lodash";

import { CATEGORY_COLORS, representsUnknown } from "core/entities";

import {
  selectAllCategories,
  selectAnnotatedImageIds,
  selectExtendedAnnotationsByKindId,
  selectExtendedImages,
  selectFullExtendedImages,
} from "store/data/selectors";

import { isFiltered } from "../utils";
import {
  selectActiveKindId,
  selectActiveView,
  selectFilterSelectedImages,
  selectImageAnnotationStatusFilter,
  selectImageFilters,
  selectKindStates,
  selectSelectedImageIds,
} from "./selectors";

import type { Partition } from "core/dl/enums";

import type { RootState } from "store/rootReducer";

// --- Images ---

export const selectSelectedImages = createSelector(
  selectSelectedImageIds,
  selectExtendedImages,
  (selectedIds, images) => {
    const selectedSet = new Set(selectedIds);
    return images.filter((images) => selectedSet.has(images.id));
  },
);

/* Selected images with hidden channels kept in `channelsRef` (segmenter input). */
export const selectSelectedFullImages = createSelector(
  selectSelectedImageIds,
  selectFullExtendedImages,
  (selectedIds, images) => {
    const selectedSet = new Set(selectedIds);
    return images.filter((image) => selectedSet.has(image.id));
  },
);

const selectSelectedImageIdSet = createSelector(
  selectSelectedImageIds,
  (selectedIds) => new Set(selectedIds),
);

// --- Categories ---

export const selectActiveCategories = createSelector(
  selectActiveView,
  selectActiveKindId,
  selectAllCategories,
  (view, kindId, categories) =>
    categories
      .filter((c) =>
        view === "images"
          ? c.type === "image"
          : c.type === "annotation" && c.kindId === kindId,
      )
      .sort((c) => (representsUnknown(c.id) ? -1 : 1)),
);

export const selectActiveKnownCategories = createSelector(
  selectActiveCategories,
  (activeCategories) => {
    return activeCategories.filter((cat) => !representsUnknown(cat.id));
  },
);
export const selectActiveUnknownCategory = createSelector(
  selectActiveCategories,
  (activeCategories) => {
    return activeCategories.find((cat) => representsUnknown(cat.id));
  },
);
export const selectAvaliableCategoryColors = createSelector(
  selectActiveCategories,
  (activeCategories): string[] => {
    const activeColors = activeCategories.map((cat) => cat.color.toUpperCase());
    const allCategoryColors = Object.values(CATEGORY_COLORS).map((color) =>
      color.toUpperCase(),
    );
    const availableColors = difference(allCategoryColors, activeColors);
    return availableColors;
  },
);

// --- Items pipeline ---

const selectActiveExtendedAnnotations = (state: RootState) =>
  selectExtendedAnnotationsByKindId(state, selectActiveKindId(state));

/** Every item of the active view, before any filtering. */
export const selectActiveItems = createSelector(
  selectActiveView,
  selectActiveExtendedAnnotations,
  selectExtendedImages,
  (view, annotations, images) => {
    if (view === "images") return images;
    return annotations;
  },
);

/*
 * The images the grid shows. `annotationStatus` is applied as its own stage
 * because "has annotations" is not a field on the image, so `isFiltered` — which
 * is keyed on entity fields — cannot express it.
 */
export const selectVisibleImages = createSelector(
  selectExtendedImages,
  selectImageFilters,
  selectImageAnnotationStatusFilter,
  selectAnnotatedImageIds,
  (images, filters, annotationStatus, annotatedImageIds) => {
    const visible = images.filter((image) => !isFiltered(image, filters ?? {}));
    if (annotationStatus === "all") return visible;

    const wantAnnotated = annotationStatus === "annotated";
    return visible.filter(
      (image) => annotatedImageIds.has(image.id) === wantAnnotated,
    );
  },
);

/*
 * The annotations one kind's grid shows: that kind's own filters, plus the
 * cross-kind "only from selected images" filter, which applies to every kind
 * rather than just the active one. An empty image selection with the filter on
 * is read literally and yields nothing.
 */
export const selectVisibleAnnotationsByKind = createSelector(
  selectExtendedAnnotationsByKindId,
  (state: RootState, kindId: string) =>
    selectKindStates(state)[kindId]?.filters,
  selectFilterSelectedImages,
  selectSelectedImageIdSet,
  (annotations, filters, onlySelectedImages, selectedImageIds) => {
    const visible = annotations.filter(
      (annotation) => !isFiltered(annotation, filters ?? {}),
    );
    if (!onlySelectedImages) return visible;

    return visible.filter((annotation) =>
      selectedImageIds.has(annotation.imageId),
    );
  },
);

/*
 * The active view's visible items. Both branches are memoized, so this needs no
 * memoization of its own. Bulk actions read this, which is what keeps their
 * scope identical to what the user can actually see.
 */
export const selectVisibleItems = (state: RootState) =>
  selectActiveView(state) === "images"
    ? selectVisibleImages(state)
    : selectVisibleAnnotationsByKind(state, selectActiveKindId(state));

export const selectActiveLabeledItems = createSelector(
  selectActiveItems,
  (activeItems) => {
    return activeItems.filter((item) => !representsUnknown(item.categoryId));
  },
);

export const selectActiveItemsByPartition = createSelector(
  selectActiveItems,
  (_: RootState, partition: Partition) => partition,
  (activeItems, partition) => {
    return activeItems.filter((item) => item.partition === partition);
  },
);

// --- Stats ---

export const selectTotalActiveUnlabeledItems = createSelector(
  selectActiveItems,
  (activeItems) => {
    return activeItems.reduce((total: number, item) => {
      if (representsUnknown(item.categoryId)) total++;
      return total;
    }, 0);
  },
);
