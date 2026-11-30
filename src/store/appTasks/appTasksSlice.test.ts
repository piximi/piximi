import { describe, expect, it } from "vitest";

import { appTasksSlice } from "./appTasksSlice";

import type { AppTask, AppTasksState } from "./types";

const { reducer, actions } = appTasksSlice;

const withTask = (overrides: Partial<AppTask> = {}): AppTasksState => ({
  tasks: {
    t1: {
      id: "t1",
      type: "file-upload",
      status: "running",
      progress: 40,
      label: "Processing",
      startedAt: 0,
      ...overrides,
    },
  },
});

describe("taskCompleted", () => {
  it("finishes as success without details", () => {
    const state = reducer(withTask(), actions.taskCompleted({ id: "t1" }));

    expect(state.tasks.t1.status).toBe("success");
    expect(state.tasks.t1.details).toBeUndefined();
  });

  it("treats an empty details list as success", () => {
    const state = reducer(
      withTask(),
      actions.taskCompleted({ id: "t1", details: [] }),
    );

    expect(state.tasks.t1.status).toBe("success");
  });

  it("finishes as warning with details, and shows a hidden task again", () => {
    const details = [{ subject: "a.tif", message: "Layout unknown" }];
    const state = reducer(
      withTask({ dismissed: true }),
      actions.taskCompleted({ id: "t1", label: "Done", details }),
    );

    expect(state.tasks.t1).toMatchObject({
      status: "warning",
      progress: 100,
      label: "Done",
      details,
      dismissed: false,
    });
  });
});
