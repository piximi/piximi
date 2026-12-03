// types.ts
export type AppTaskType =
  | "file-upload"
  | "project-load"
  | "project-download"
  | "classifier-download"
  | "classifier-clone"
  | "image-classification"
  | "image-segmentation"
  | "measurement";

export type AppTaskStatus =
  | "pending"
  | "running"
  | "stopping"
  | "success"
  /** Finished, but some items need the user's attention (see `details`). */
  | "warning"
  | "error"
  | "cancelled";

/**
 * One item a task could not process, or processed with a caveat, e.g. an image
 * that failed to segment. `subject` names the item; `message` says why, and
 * `technical` holds the original error when `message` is a plain-language
 * translation of it.
 */
export type TaskDetail = {
  subject: string;
  message: string;
  technical?: string;
};

export interface AppTask {
  id: string; // random id
  type: AppTaskType;
  status: AppTaskStatus;
  progress: number; // 0–100
  label: string; // Human-readable: "Uploading project.zip"
  entityId?: string; // e.g. projectId, imageId — for filtering
  error?: string;
  /*
   * Per-item reasons behind `error` or a warning, shown in the task details
   * dialog. Plain data, so it can live in the store and survive minimising
   * the toast.
   */
  details?: TaskDetail[];
  startedAt: number;
  completedAt?: number;
  cancellable?: boolean;
  dismissed?: boolean;
  meta?: Record<string, unknown>; // anything extra (file size, model name, etc.)
}

export interface AppTasksState {
  tasks: Record<string, AppTask>;
}
