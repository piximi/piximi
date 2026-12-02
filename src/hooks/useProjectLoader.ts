import { useCallback, useState } from "react";

import { batch, useDispatch } from "react-redux";

import { generateUUID } from "core/entities";
import { ProjectLoader } from "core/file-io/project-loader/ProjectLoader";

import { applicationSettingsSlice } from "store/applicationSettings";
import { appTasksSlice } from "store/appTasks/appTasksSlice";
import { classifierSlice } from "store/classifier";
import { dataSlice } from "store/data";
import { segmenterSlice } from "store/segmenter";
import { hydrateSegmenterState } from "store/segmenter/hydrate";
import { taskCancelRegistry } from "store/appTasks/taskCancelRegistry";
import { projectReset } from "store/actions";

import { AlertType } from "utils/enums";
import { clearCache } from "utils/renderedSrcsCache";

import type { AppTask } from "store/appTasks/types";

import type { AlertState } from "utils/types";

type UseProjectLoaderReturn = {
  loadExample: (examplePath: string, projectName: string) => Promise<void>;
  loadProject: (files: FileList) => Promise<void>;
  isLoading: boolean;
};

async function fetchExample(
  examplePath: string,
  projectName: string,
): Promise<File[]> {
  return fetch(examplePath)
    .then((res) => res.blob())
    .then((blob) => [new File([blob], projectName, blob)])
    .catch((err: any) => {
      import.meta.env.PROD &&
        import.meta.env.VITE_APP_LOG_LEVEL === "1" &&
        console.error(err);
      throw err;
    });
}

/**
 * Hook that loads a project (from the user's files or a bundled example)
 * through ProjectLoader, then replaces the store with the result.
 */
export function useProjectLoader(): UseProjectLoaderReturn {
  const dispatch = useDispatch();
  const [isLoading, setIsLoading] = useState(false);

  /**
   * The load path both entry points share: run the loader on the files
   * `getFiles` produces, apply the project to the store and settle the task.
   * The caller registers the task first.
   */
  const runLoad = useCallback(
    async (taskId: string, getFiles: () => Promise<File[]>): Promise<void> => {
      let projectLoader: ProjectLoader;
      try {
        projectLoader = new ProjectLoader();
        taskCancelRegistry.register(taskId, () => projectLoader.cancel());
      } catch (err) {
        dispatch(
          appTasksSlice.actions.taskFailed({
            id: taskId,
            error:
              err instanceof Error
                ? err.message
                : "Failed to initialize loader",
          }),
        );
        return;
      }

      try {
        const files = await getFiles();

        projectLoader.onProgress((progress) => {
          dispatch(
            appTasksSlice.actions.taskUpdated({
              id: taskId,
              progress: Math.round(progress.overallProgress * 100),
            }),
          );
        });
        const result = await projectLoader.uploadProject(files);
        if (!result.success) {
          if (result.cancelled) {
            dispatch(appTasksSlice.actions.taskCancelled({ id: taskId }));
          } else {
            dispatch(
              appTasksSlice.actions.taskFailed({
                id: taskId,
                error: `Error while parsing the project file: ${result.error.name}\n${result.error.message}`,
              }),
            );
            const warning: AlertState = {
              alertType: AlertType.Warning,
              name: "Could not parse project file",
              description: `Error while parsing the project file: ${result.error.name}\n${result.error.message}`,
            };

            dispatch(
              applicationSettingsSlice.actions.updateAlertState({
                alertState: warning,
              }),
            );
          }
          return;
        }
        const { data, classifier, segmenter } = result.project;
        clearCache();
        batch(() => {
          dispatch(projectReset());
          dispatch(
            classifierSlice.actions.setClassifier({
              classifier: classifier,
            }),
          );
          dispatch(dataSlice.actions.setState(data));
          // After projectReset, which wipes the slice back to defaults.
          dispatch(
            segmenterSlice.actions.setSegmenter({
              segmenter: hydrateSegmenterState(
                segmenter,
                data.channelMetas.map((meta) => meta.id),
              ),
            }),
          );
        });

        dispatch(appTasksSlice.actions.taskCompleted({ id: taskId }));
      } catch (err) {
        dispatch(
          appTasksSlice.actions.taskFailed({
            id: taskId,
            error:
              err instanceof Error ? err.message : "Failed to load project",
          }),
        );
        throw err;
      } finally {
        taskCancelRegistry.unregister(taskId);
        setIsLoading(false);
      }
    },
    [dispatch],
  );

  const loadProject = useCallback(
    async (files: FileList): Promise<void> => {
      setIsLoading(true);
      const taskId = generateUUID();
      const newTask: AppTask = {
        id: taskId,
        type: "project-load",
        status: "running",
        progress: -1,
        label: "Loading Project",
        cancellable: true,
        startedAt: Date.now(),
      };
      dispatch(appTasksSlice.actions.taskRegistered(newTask));

      if (
        files.length > 1 &&
        files[0].webkitRelativePath.split("/")[0].split(".").at(-1) !== "zarr"
      ) {
        dispatch(
          appTasksSlice.actions.taskFailed({
            id: taskId,
            error: "Uploaded folder must be .zarr",
          }),
        );
        return;
      }

      await runLoad(taskId, async () => [...files]);
    },
    [dispatch, runLoad],
  );

  const loadExample = useCallback(
    async (examplePath: string, projectName: string): Promise<void> => {
      setIsLoading(true);
      const taskId = generateUUID();
      const newTask: AppTask = {
        id: taskId,
        type: "project-load",
        status: "running",
        progress: 0,
        label: "Loading Project",
        startedAt: Date.now(),
      };
      dispatch(appTasksSlice.actions.taskRegistered(newTask));

      await runLoad(taskId, () => fetchExample(examplePath, projectName));
    },
    [dispatch, runLoad],
  );

  return {
    loadExample,
    loadProject,
    isLoading,
  };
}
