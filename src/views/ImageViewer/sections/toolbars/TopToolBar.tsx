import {
  Box,
  Divider,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import {
  FitScreen as FitScreenIcon,
  AspectRatio as AspectRatioIcon,
  ControlCamera as ControlCameraIcon,
} from "@mui/icons-material";

import { useTranslation } from "hooks";

import { ToolButton } from "components/inputs";
import { Key } from "components/ui";

import { HelpItem } from "help/HelpContent";

import { DIMENSIONS } from "utils/constants";

import { CursorZoom, StageZoom } from "icons";

import { useThreeViewport } from "@ImageViewer/contexts/ThreeViewportProvider";
import { ImageViewerLogo } from "@ImageViewer/components";

const ZoomTools = () => {
  const {
    fitToScreen,
    zoomToActualSize,
    resetPosition,
    automaticCentering,
    setAutomaticCentering,
  } = useThreeViewport();
  const theme = useTheme();
  const t = useTranslation();

  const handleSetCenteringOption = (
    _e: React.MouseEvent<HTMLElement, MouseEvent>,
    value: "stage" | "cursor",
  ) => {
    if (
      (value === "stage" && automaticCentering) ||
      (value === "cursor" && !automaticCentering)
    )
      return;
    setAutomaticCentering(value === "stage");
  };

  return (
    <Stack data-help={HelpItem.ZoomAndPosition} direction="row">
      <Tooltip
        title={t(
          `Toggle Zoom Center: ${automaticCentering ? "Image" : "Cursor"}`,
        )}
      >
        <ToggleButtonGroup
          size="small"
          exclusive
          onChange={handleSetCenteringOption}
          sx={{ my: "4px", mr: 1 }}
        >
          <ToggleButton
            value="stage"
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              py: "4px",
              px: "7px",
            }}
          >
            <StageZoom
              width="20px"
              height="20px"
              color={
                automaticCentering
                  ? theme.palette.primary.main
                  : theme.palette.action.active
              }
            />
          </ToggleButton>
          <ToggleButton
            value="cursor"
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              py: "4px",
              px: "7px",
            }}
          >
            <CursorZoom
              width="20px"
              height="20px"
              color={
                automaticCentering
                  ? theme.palette.action.active
                  : theme.palette.primary.main
              }
            />
          </ToggleButton>
        </ToggleButtonGroup>
      </Tooltip>
      <Divider orientation="vertical" flexItem />
      <ToolButton
        name={t("Actual Size")}
        onClick={zoomToActualSize}
        icon={<AspectRatioIcon />}
      />
      <ToolButton
        name={t("Fit Screen")}
        onClick={fitToScreen}
        icon={<FitScreenIcon />}
      />

      <ToolButton
        name={t("ResetPosition")}
        onClick={resetPosition}
        icon={<ControlCameraIcon />}
      />
    </Stack>
  );
};

export const TopToolBar = () => {
  const t = useTranslation();
  return (
    <Stack
      direction="row"
      sx={(theme) => ({
        justifyContent: "space-between",
        backgroundColor: theme.palette.background.paper,
        position: "relative",
        gridArea: "top-tools",
        height: DIMENSIONS.toolDrawerWidth,
        overflowY: "visible",
        zIndex: 1002,
      })}
    >
      <ImageViewerLogo />
      <Box
        sx={(theme) => ({
          backgroundColor: theme.palette.background.paper,
          position: "relative",
          display: "flex",
          flexGrow: 1,
          justifyContent: "center",
          height: DIMENSIONS.toolDrawerWidth,
          overflowY: "visible",
          zIndex: 1002,
        })}
      >
        <Box
          sx={{ position: "relative", display: "flex", alignItems: "center" }}
        >
          <ZoomTools />
          <Stack
            direction="row"
            sx={{
              alignItems: "center",
              gap: 0.75,
              color: "text.secondary",
              fontSize: "0.75rem",
              whiteSpace: "nowrap",
              position: "absolute",
              left: "100%",
              ml: 1.5,
              pointerEvents: "none",
              userSelect: "none",
            }}
          >
            <Key hkey="Alt/Option" />
            <Typography variant="caption">{t("+ drag to pan")}</Typography>
          </Stack>
        </Box>
      </Box>
    </Stack>
  );
};
