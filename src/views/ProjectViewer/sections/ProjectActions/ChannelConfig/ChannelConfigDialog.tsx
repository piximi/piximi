import { useCallback, useMemo, useState } from "react";

import { useDispatch } from "react-redux";

import { Box, Grid } from "@mui/system";
import { MenuItem } from "@mui/material";

import { ConfirmationDialog } from "components/dialogs";
import { StyledSelect } from "components/inputs";

import { dataSlice } from "store/data";
import { useParameterizedSelector } from "store/hooks";
import {
  selectChannelsByPlaneId,
  selectPlanesByImageId,
} from "store/data/selectors";

import { ChannelMetaDraftContext } from "../ChannelMetaDraftContext";
import { ChannelList } from "../ChannelList";
import { ChannelPreview } from "../ChannelPreview";

import type {
  ChannelMeta,
  ExtendedChannel,
  ExtendedImageObject,
  Plane,
} from "core/entities";

import type { ChannelMetaChanges } from "../ChannelMetaDraftContext";

/**
 * Owns the draft copy of the channel metas. Everything inside the dialog
 * edits the draft through ChannelMetaDraftContext; the store is only
 * touched when the user confirms.
 */
export const ChannelConfigDialog = ({
  channelMetas,
  images,
  onClose,
}: {
  channelMetas: Record<string, ChannelMeta>;
  images: Record<string, ExtendedImageObject>;
  onClose: () => void;
}) => {
  const dispatch = useDispatch();
  const [draftMetas, setDraftMetas] = useState(channelMetas);

  const updateChannelMeta = useCallback(
    (id: string, changes: ChannelMetaChanges) => {
      setDraftMetas((prev) =>
        prev[id] ? { ...prev, [id]: { ...prev[id], ...changes } } : prev,
      );
    },
    [],
  );
  const draft = useMemo(
    () => ({ channelMetas: draftMetas, updateChannelMeta }),
    [draftMetas, updateChannelMeta],
  );

  const handleApply = () => {
    dispatch(
      dataSlice.actions.batchUpdateChannelMeta(
        Object.values(draftMetas).map((dm) => ({
          id: dm.id,
          changes: {
            visible: dm.visible,
            colorMap: dm.colorMap,
            rampMin: dm.rampMin,
            rampMax: dm.rampMax,
            rampMinLimit: dm.rampMinLimit,
            rampMaxLimit: dm.rampMaxLimit,
            name: dm.name,
          },
        })),
      ),
    );
  };

  return (
    <ConfirmationDialog
      title="Channel Settings"
      isOpen
      onClose={onClose}
      onConfirm={handleApply}
      confirmText="Apply"
      disableHotkeyOnInput
      content={
        <ChannelMetaDraftContext.Provider value={draft}>
          <ChannelSettings channelMetas={draftMetas} images={images} />
        </ChannelMetaDraftContext.Provider>
      }
      sx={{
        "& .MuiPaper-root": {
          maxWidth: "800px",
        },
        "& .MuiDialogContent-root": {
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        },
      }}
    />
  );
};

const ChannelSettings = ({
  channelMetas,
  images,
}: {
  channelMetas: Record<string, ChannelMeta>;
  images: Record<string, ExtendedImageObject>;
}) => {
  const [sampleImageId, setSampleImageId] = useState<string>("");
  const [sampleImagePlane, setSampleImagePlane] = useState<string>("");
  const planes = useParameterizedSelector(selectPlanesByImageId, sampleImageId);
  const sampleImage = images[sampleImageId];
  const planeChannels = useParameterizedSelector(
    selectChannelsByPlaneId,
    sampleImagePlane,
  );

  const previewChannels: ExtendedChannel[] = useMemo(() => {
    return planeChannels.flatMap((ch) => {
      const meta = channelMetas[ch.channelMetaId];
      if (!meta) return [];
      return [
        {
          ...ch,
          colorMap: meta.colorMap,
          rampMin: meta.rampMin,
          rampMax: meta.rampMax,
          visible: meta.visible,
        },
      ];
    });
  }, [planeChannels, channelMetas]);

  return (
    <Grid container spacing={2} wrap="nowrap" sx={{ minHeight: 0 }}>
      <Grid
        size={6}
        sx={{
          overflowY: "auto",
          borderRight: "1px solid var(--mui-palette-text-primary)",
        }}
      >
        <ChannelList
          channelMetas={Object.values(channelMetas)}
          channels={previewChannels}
        />
      </Grid>
      <Grid size={6} sx={{ overflowY: "auto" }}>
        <SampleImageSelection
          sampleImageId={sampleImageId}
          setSampleImageId={setSampleImageId}
          sampleImagePlane={sampleImagePlane}
          setSampleImagePlane={setSampleImagePlane}
          images={images}
          planes={planes}
        />
        {sampleImage && sampleImagePlane !== "" && (
          <ChannelPreview
            image={sampleImage}
            previewChannels={previewChannels}
          />
        )}
      </Grid>
    </Grid>
  );
};

const SampleImageSelection = ({
  sampleImageId,
  setSampleImageId,
  sampleImagePlane,
  setSampleImagePlane,
  images,
  planes,
}: {
  sampleImageId: string;
  setSampleImageId: (value: string) => void;
  sampleImagePlane: string;
  setSampleImagePlane: (value: string) => void;
  images: Record<string, ExtendedImageObject>;
  planes: Plane[];
}) => {
  return (
    <Box
      sx={{
        display: "flex",
        gap: 1,
        justifyContent: "space-between",
        width: "100%",
        overflowX: "initial",
      }}
    >
      <StyledSelect
        value={sampleImageId}
        onChange={(event) => {
          setSampleImagePlane("");
          setSampleImageId(event.target.value as string);
        }}
        displayEmpty
        renderValue={(value) => {
          return value === "" ? (
            <em>Select Sample Image</em>
          ) : (
            images[value as string].name
          );
        }}
        sx={{ minWidth: 0 }}
      >
        <MenuItem disabled value="">
          <em>Select Sample Image</em>
        </MenuItem>
        {Object.values(images).map((image) => (
          <MenuItem key={image.id} value={image.id}>
            {image.name}
          </MenuItem>
        ))}
      </StyledSelect>
      <StyledSelect
        value={sampleImagePlane}
        displayEmpty
        autoWidth
        disabled={sampleImageId === ""}
        onChange={(event) => setSampleImagePlane(event.target.value as string)}
        renderValue={(value) => {
          return value === "" ? (
            <em>Select Z-Index</em>
          ) : (
            planes.find((pl) => pl.id === (value as string))?.zIndex
          );
        }}
        sx={{ flexShrink: 0 }}
      >
        <MenuItem disabled value="">
          <em>Select Z-Index</em>
        </MenuItem>
        {planes.map((plane) => (
          <MenuItem key={plane.id} value={plane.id}>
            {plane.zIndex}
          </MenuItem>
        ))}
      </StyledSelect>
    </Box>
  );
};
