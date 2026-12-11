import { useRef, useState } from "react";

import { useDispatch, useSelector } from "react-redux";

import { Button, Divider, Typography } from "@mui/material";
import { Box } from "@mui/system";
import { Edit as EditIcon, Add as AddIcon } from "@mui/icons-material";

import { useFileLoader } from "hooks";

import { TextFieldWithBlur, TooltipTextButton } from "components/inputs";

import { HelpItem } from "help/HelpContent";
import {
  selectChannelMetaEntities,
  selectExperiment,
  selectExtendedImageEntities,
} from "store/data/selectors";
import { dataSlice } from "store/data";

import { TooltipWithDisable } from "views/ProjectViewer/components";
import { TiffConfigDialog } from "views/ProjectViewer/components/dialogs";

import { ChannelConfigDialog } from "./ChannelConfig/ChannelConfigDialog";

export const ExperimentDetails = () => {
  const experiment = useSelector(selectExperiment);
  const images = useSelector(selectExtendedImageEntities);

  const channelMetas = useSelector(selectChannelMetaEntities);
  const [showChannels, setShowChannels] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const {
    upload,
    tiffDialogOpen,
    pendingTiffAnalysis,
    handleConfirmTiffConfig,
    handleCancelTiffConfig,
  } = useFileLoader();
  const onOpenImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.currentTarget.files) return;
    const files: FileList = Object.assign([], event.currentTarget.files);

    await upload(files);
  };

  const handleClick = () => {
    if (inputRef.current) inputRef.current.click();
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
      }}
    >
      <ProjectNameSection initName={experiment.name} />
      <Divider flexItem sx={{ my: 1 }} />
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <TooltipTextButton
          sx={{
            font: "caption",
            color: "var(--mui-palette-primary-main)",
            justifySelf: "center",
          }}
          dataHelp={HelpItem.OpenImage}
          startIcon={<AddIcon />}
          label="Add Images"
          tooltipText="Upload images from computer"
          onClick={handleClick}
        />
        <TooltipWithDisable
          title="Adjust Channel Settings"
          disabledTitle="No Channels in Project"
        >
          <Button
            variant="text"
            disabled={Object.keys(channelMetas).length === 0}
            onClick={() => setShowChannels((value) => !value)}
            sx={{ font: "var(--mui-font-caption)" }}
          >
            configure channels
          </Button>
        </TooltipWithDisable>
      </Box>

      <input
        ref={inputRef}
        accept="image/*,.dcm"
        hidden
        multiple
        id="open-image"
        onChange={onOpenImage}
        type="file"
      />
      {pendingTiffAnalysis !== null && (
        <TiffConfigDialog
          open={tiffDialogOpen}
          analysisResult={pendingTiffAnalysis}
          onCancel={handleCancelTiffConfig}
          onConfirm={handleConfirmTiffConfig}
        />
      )}

      {/* Mounted only while open, so each open starts a fresh draft */}
      {showChannels && (
        <ChannelConfigDialog
          channelMetas={channelMetas}
          images={images}
          onClose={() => setShowChannels(false)}
        />
      )}
    </Box>
  );
};
const ProjectNameSection = ({ initName }: { initName: string }) => {
  const dispatch = useDispatch();

  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState(initName);
  const handleChangeOutputName = (newDisplayName: string) => {
    dispatch(dataSlice.actions.updateExperimentName(newDisplayName));
  };
  return (
    <Box
      data-help={HelpItem.ExperimentName}
      sx={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        width: "100%",
      }}
    >
      <Box sx={{ display: "flex", flex: 1, alignItems: "center" }}>
        {isEditing && !Array.isArray(editedName) ? (
          <TextFieldWithBlur
            variant="standard"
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
              "& .MuiInputBase-input": { font: "var(--mui-font-body1)" },
            }}
            autoFocus
            slotProps={{
              htmlInput: { style: { padding: "0px 4px" } },
            }}
          />
        ) : (
          <Typography
            variant="body1"
            data-doc="project-name"
            sx={{
              ml: 0.5,
            }}
          >
            {initName}
          </Typography>
        )}
      </Box>
      <EditIcon
        sx={{
          fontSize: "1rem",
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

export const ExperimentDetailRow = ({
  name,
  count,
}: {
  name: string;
  count: number;
}) => {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        my: 0.25,
        "& > span": { color: "var(--mui-palette-text-primary)" },
      }}
    >
      <Typography variant="caption">{name}</Typography>
      <Typography variant="caption">{count}</Typography>
    </Box>
  );
};
