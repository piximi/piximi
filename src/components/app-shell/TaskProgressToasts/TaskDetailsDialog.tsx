import { useEffect, useMemo, useState } from "react";

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  Stack,
  Typography,
} from "@mui/material";

import { DialogTitleBar } from "components/ui/DialogTitleBar";

import {
  formatTaskDetails,
  groupTaskDetails,
  taskTypeDisplayLookup,
} from "store/appTasks/utils";

import type { AppTask } from "store/appTasks/types";

type CopyState = "idle" | "copied" | "failed";

const COPY_LABEL: Record<CopyState, string> = {
  idle: "Copy",
  copied: "Copied",
  failed: "Copy failed",
};

/**
 * Per-item reasons behind a task's error, grouped so that items failing for
 * the same reason are listed under that reason once.
 */
export const TaskDetailsDialog = ({
  task,
  open,
  onClose,
}: {
  task: AppTask;
  open: boolean;
  onClose: () => void;
}) => {
  const groups = useMemo(
    () => groupTaskDetails(task.details ?? []),
    [task.details],
  );
  const [copyState, setCopyState] = useState<CopyState>("idle");

  useEffect(() => {
    if (copyState === "idle") return;
    const timer = setTimeout(() => setCopyState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copyState]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        `${task.label}\n\n${formatTaskDetails(groups)}`,
      );
      setCopyState("copied");
    } catch {
      // Clipboard access can be denied (permissions, insecure context).
      setCopyState("failed");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      // The toasts sit at the snackbar layer, above MUI's modal layer, so the
      // dialog opened from one must go above them or it is drawn underneath.
      sx={{ zIndex: (theme) => theme.zIndex.snackbar + 1 }}
    >
      <DialogTitleBar
        title={`${taskTypeDisplayLookup[task.type]}: details`}
        closeDialog={onClose}
      />
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          {task.label}
        </Typography>
        <Stack spacing={2}>
          {groups.map(({ message, technical, subjects }) => (
            // One message can head several groups (different technical text).
            <Box key={`${message}\u0000${technical ?? ""}`}>
              <Typography
                variant="body2"
                sx={{ fontWeight: 500, whiteSpace: "pre-wrap" }}
              >
                {message}
              </Typography>
              {technical && (
                <Typography
                  variant="caption"
                  component="p"
                  sx={{
                    mt: 0.25,
                    fontFamily: "monospace",
                    color: "text.secondary",
                    overflowWrap: "anywhere",
                  }}
                >
                  {technical}
                </Typography>
              )}
              <Box
                component="ul"
                sx={{ m: 0, mt: 0.5, pl: 3, color: "text.secondary" }}
              >
                {subjects.map((subject, i) => (
                  // Subjects may repeat (two images with one name), so the
                  // position is part of the key.
                  <Typography
                    key={`${subject}-${i}`}
                    component="li"
                    variant="caption"
                  >
                    {subject}
                  </Typography>
                ))}
              </Box>
            </Box>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleCopy} color="primary">
          {COPY_LABEL[copyState]}
        </Button>
        <Button onClick={onClose} color="primary" variant="contained">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};
