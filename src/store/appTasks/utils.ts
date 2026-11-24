import type { AppTaskType, TaskDetail } from "./types";

export const taskTypeDisplayLookup: Record<AppTaskType, string> = {
  "file-upload": "Image Upload",
  "project-load": "Uploading Project",
  "project-download": "Downloading Project",
  "classifier-download": "Downloading Classifiers",
  "classifier-clone": "Cloning Classifier",
  "image-classification": "Image Classification",
  "image-segmentation": "Image Segmentation",
  measurement: "Computing Measurements",
};

export type TaskDetailGroup = { message: string; subjects: string[] };

/**
 * Groups details that share a message, most common message first, so a batch
 * that failed for one reason reads as one reason rather than a repeated list.
 * Groups of equal size keep the order their message first appeared in.
 */
export const groupTaskDetails = (details: TaskDetail[]): TaskDetailGroup[] => {
  const groups = new Map<string, string[]>();
  for (const { subject, message } of details) {
    const subjects = groups.get(message);
    if (subjects) subjects.push(subject);
    else groups.set(message, [subject]);
  }
  // Array.prototype.sort is stable, so ties keep insertion order.
  return [...groups.entries()]
    .map(([message, subjects]) => ({ message, subjects }))
    .sort((a, b) => b.subjects.length - a.subjects.length);
};

/** Plain-text form of the grouped details, for copying into a bug report. */
export const formatTaskDetails = (groups: TaskDetailGroup[]): string =>
  groups
    .map(({ message, subjects }) => `${message}\n  ${subjects.join("\n  ")}`)
    .join("\n\n");
