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

export type TaskDetailGroup = {
  message: string;
  technical?: string;
  subjects: string[];
};

/**
 * Groups details that share a reason, most common first, so a batch that
 * failed for one reason reads as one reason rather than a repeated list.
 * Groups of equal size keep the order their reason first appeared in.
 *
 * A reason is the message *and* its technical text: two different raw errors
 * can translate to the same sentence, and merging them would hide one.
 */
export const groupTaskDetails = (details: TaskDetail[]): TaskDetailGroup[] => {
  const groups = new Map<string, TaskDetailGroup>();
  for (const { subject, message, technical } of details) {
    // NUL can't appear in either string, so the key can't collide.
    const key = `${message}\u0000${technical ?? ""}`;
    const group = groups.get(key);
    if (group) group.subjects.push(subject);
    else
      groups.set(key, {
        message,
        ...(technical ? { technical } : {}),
        subjects: [subject],
      });
  }
  // Array.prototype.sort is stable, so ties keep insertion order.
  return [...groups.values()].sort(
    (a, b) => b.subjects.length - a.subjects.length,
  );
};

/** Plain-text form of the grouped details, for copying into a bug report. */
export const formatTaskDetails = (groups: TaskDetailGroup[]): string =>
  groups
    .map(({ message, technical, subjects }) =>
      [message, ...(technical ? [`(${technical})`] : []), ...subjects].join(
        "\n  ",
      ),
    )
    .join("\n\n");
