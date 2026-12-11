import { useCallback, useState } from "react";

import { FolderOpen as FolderOpenIcon } from "@mui/icons-material";

import { TooltipTextButton } from "components/inputs";

import { HelpItem } from "help/HelpContent";

import { OpenMenu } from "./OpenMenu";

export const OpenProjectButton = () => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  const [open, setOpen] = useState<boolean>(false);

  const onClose = useCallback(() => {
    setOpen(false);
    setAnchorEl(null);
  }, []);

  const onOpen = useCallback(
    (event: React.MouseEvent<HTMLElement> | HTMLElement) => {
      setOpen(true);
      if (event instanceof HTMLElement) {
        setAnchorEl(event);
        return;
      }

      setAnchorEl(event.currentTarget);
    },
    [],
  );

  return (
    <>
      <TooltipTextButton
        sx={{ font: "caption" }}
        dataHelp={HelpItem.OpenMenu}
        startIcon={<FolderOpenIcon />}
        label="Open"
        tooltipText="Open an example or previously saved project"
        onClick={onOpen}
      />
      <OpenMenu anchorEl={anchorEl} onClose={onClose} open={open} />
    </>
  );
};
