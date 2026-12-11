import { useState } from "react";

import { ChromePicker } from "react-color";

import { Box, Checkbox, IconButton, Popover, Typography } from "@mui/material";
import { Tune, Edit as EditIcon } from "@mui/icons-material";

import { TextFieldWithBlur } from "components/inputs";

import { rgbToHex } from "utils/colorUtils";

import { useChannelMetaDraft } from "../ChannelMetaDraftContext";

import type { ColorResult } from "react-color";

import type { ChannelMeta, ColorMap } from "core/entities";

const ColorPicker = ({
  colorMap,
  updateColorMap,
}: {
  colorMap: ColorMap;
  updateColorMap: (color: ColorMap) => void;
}) => {
  const [channelColorRef, setChannelColorRef] = useState<HTMLDivElement | null>(
    null,
  );
  const [showColorPicker, setShowColorPicker] = useState(false);
  const colorHex = rgbToHex(colorMap);
  const [draftColorMap, setDraftColorMap] = useState(colorHex);
  const [prevColorMap, setPrevColorMap] = useState(colorHex);
  if (colorHex !== prevColorMap) {
    setDraftColorMap(colorHex);
    setPrevColorMap(colorHex);
  }
  const handleOpenColorPicker = (
    event: React.MouseEvent<HTMLDivElement, MouseEvent>,
  ) => {
    setChannelColorRef(event.currentTarget);
    setShowColorPicker(true);
  };
  const handleCloseColorPicker = () => {
    setChannelColorRef(null);
    setShowColorPicker(false);
  };

  const handleColorChange = (color: ColorResult) => {
    if (channelColorRef) {
      setDraftColorMap(color.hex);
    }
  };

  const handleCommitColorChange = (color: ColorResult) => {
    const { r, g, b } = color.rgb;

    updateColorMap([r / 255, g / 255, b / 255]);
  };

  return (
    <>
      <Box
        onClick={handleOpenColorPicker}
        sx={{
          width: 20,
          height: 16,
          backgroundColor: rgbToHex(colorMap),
          borderRadius: 0.5,
          border: "1px solid var(--mui-palette-text-primary)",
          cursor: "pointer",
          mr: 2,
        }}
      />
      {showColorPicker && channelColorRef && (
        <Popover
          anchorEl={channelColorRef}
          open={showColorPicker}
          onClose={handleCloseColorPicker}
        >
          <ChromePicker
            color={draftColorMap}
            onChange={handleColorChange}
            onChangeComplete={handleCommitColorChange}
            disableAlpha
          />
        </Popover>
      )}
    </>
  );
};

export const ChannelHeader = ({
  channelMeta,
  toggleSettings,
}: {
  channelMeta: ChannelMeta;
  toggleSettings: () => void;
}) => {
  const { updateChannelMeta } = useChannelMetaDraft();

  const handleSetVisibility = (visible: boolean) => {
    updateChannelMeta(channelMeta.id, { visible });
  };

  const handleUpdateColorMap = (colorMap: ColorMap) => {
    updateChannelMeta(channelMeta.id, { colorMap });
  };

  const handleUpdateName = (name: string) => {
    updateChannelMeta(channelMeta.id, { name });
  };

  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        py: 1,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
        }}
      >
        <ColorPicker
          colorMap={channelMeta.colorMap}
          updateColorMap={handleUpdateColorMap}
        />
        <ChannelNameSection
          initName={channelMeta.name}
          updateName={handleUpdateName}
        />
      </Box>
      <Box
        sx={{
          display: "flex",

          alignItems: "center",
        }}
      >
        <Checkbox
          size="small"
          checked={channelMeta.visible}
          sx={{ p: 0, mr: 2 }}
          onChange={(event) => handleSetVisibility(event.target.checked)}
        />
        <IconButton onClick={toggleSettings} sx={{ p: 0 }}>
          <Tune fontSize="small" />
        </IconButton>
      </Box>
    </Box>
  );
};

const ChannelNameSection = ({
  initName,
  updateName,
}: {
  initName: string;
  updateName: (value: string) => void;
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState(initName);
  const handleChangeOutputName = (newDisplayName: string) => {
    updateName(newDisplayName);
  };
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <Box sx={{ display: "flex", flex: 1, alignItems: "center" }}>
        {isEditing && !Array.isArray(editedName) ? (
          <TextFieldWithBlur
            value={editedName}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              setEditedName(event.target.value);
            }}
            onBlur={() => {
              handleChangeOutputName(editedName);
              setIsEditing(false);
            }}
            size="small"
            sx={{
              width: "100%",
              maxWidth: 120,
              "& .MuiInputBase-input": { font: "var(--mui-font-caption)" },
            }}
            autoFocus
            slotProps={{
              htmlInput: { style: { padding: "0 4px" } },
            }}
          />
        ) : (
          <Typography
            variant="caption"
            data-doc="output-kind-name"
            sx={{ pl: 0.5 }}
          >
            {initName}
          </Typography>
        )}
      </Box>
      <EditIcon
        sx={{
          ml: 1,
          fontSize: "0.875rem",
          p: 0,
          "&:hover": {
            color: "var(--mui-palette-primary-main)",
            cursor: "pointer",
          },
        }}
        onClick={() => setIsEditing(true)}
      />
    </Box>
  );
};
