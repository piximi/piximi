import { useRef } from "react";

import { ListItemText, Menu, MenuItem } from "@mui/material";

import { useDialogHotkey, useProjectLoader } from "hooks";

import { ExampleProjectDialog } from "components/dialogs";

import { HotkeyContext } from "utils/enums";

import { useConfirmReplaceDialog } from "views/ProjectViewer/hooks";

import type React from "react";

type OpenMenuProps = {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  open: boolean;
};

export const OpenMenu = ({ anchorEl, onClose, open }: OpenMenuProps) => {
  const zarrInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const {
    onClose: handleCloseCloseExampleProjectDialog,
    onOpen: handleOpenExampleProjectDialog,
    open: ExampleProjectOpen,
  } = useDialogHotkey(HotkeyContext.ExampleProjectDialog);
  const { getConfirmation } = useConfirmReplaceDialog();
  const { loadProject } = useProjectLoader();

  const handleConfirmedOpenExampleProjectDialog = async () => {
    const confirmation = await getConfirmation({});
    if (!confirmation) return;
    handleOpenExampleProjectDialog();
  };
  const handleCloseDialog = () => {
    handleCloseCloseExampleProjectDialog();
    onClose();
  };
  const handleOpenProject = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    event.persist();
    if (!event.currentTarget.files) return;
    const files = event.currentTarget.files;
    await loadProject(files);

    event.target.value = "";
  };

  const handleOpenFilePicker = async (
    ref: React.RefObject<HTMLInputElement | null>,
  ) => {
    const confirmation = await getConfirmation({});
    if (confirmation && ref.current) ref.current.click();
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onClose();
    handleOpenProject(event);
  };
  return (
    <Menu
      anchorEl={anchorEl}
      anchorReference={"anchorEl"}
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            border: "1px solid var(--mui-palette-text-primary)",
            backgroundColor: "var(--mui-palette-background-paper)",
            backgroundImage: "none",
          },
        },
        list: {
          dense: true,
          sx: { py: 0, "& li": { px: 1, minHeight: 0, borderRadius: 0 } },
        },
      }}
      sx={{ border: "1px solid var(--mui-palette-text-primary)" }}
    >
      <MenuItem dense onClick={() => handleOpenFilePicker(zarrInputRef)}>
        <ListItemText primary="Upload .zarr" />
      </MenuItem>
      <MenuItem onClick={() => handleOpenFilePicker(zipInputRef)} dense>
        <ListItemText primary="Upload .zip or .piximi" />
      </MenuItem>
      <MenuItem onClick={handleConfirmedOpenExampleProjectDialog} dense>
        Load Example
      </MenuItem>
      <input
        ref={zarrInputRef}
        accept=".zarr"
        hidden
        id="open-project-zarr"
        onChange={handleInputChange}
        type="file"
        // @ts-expect-error -- `webkitdirectory` makes the picker select a folder
        // (a `.zarr` project is a directory, not a single file). Browsers support it,
        // but @types/react@17 doesn't declare it on InputHTMLAttributes.
        webkitdirectory=""
      />
      <input
        ref={zipInputRef}
        accept=".piximi,.zip,application/zip,application/x-zip-compressed"
        hidden
        id="open-project-zip"
        onChange={handleInputChange}
        type="file"
      />
      <ExampleProjectDialog
        onClose={handleCloseDialog}
        open={ExampleProjectOpen}
      />
    </Menu>
  );
};
