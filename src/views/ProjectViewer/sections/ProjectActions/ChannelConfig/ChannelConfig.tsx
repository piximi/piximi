import { useState } from "react";

import { Box, Collapse, Typography } from "@mui/material";

import { useChannelMetaDraft } from "../ChannelMetaDraftContext";
import { ChannelHeader } from "./ChannelHeader";
import { PlotOptions } from "./PlotOptions";
import { ChannelOptions } from "./ChannelOptions";

import type { ExtendedChannel } from "core/entities";

export const ChannelConfig = ({
  channelMetaId,
  channel,
}: {
  channelMetaId: string;
  /** The sample plane's channel for this meta; undefined until one is picked */
  channel?: ExtendedChannel;
}) => {
  const { channelMetas } = useChannelMetaDraft();
  const channelMeta = channelMetas[channelMetaId];

  const [showSettings, setShowSettings] = useState(false);

  const handleToggleSettings = () => {
    setShowSettings((v) => !v);
  };

  return (
    <Box
      key={channelMeta.id}
      sx={{
        display: "flex",
        flexDirection: "column",
        borderBottom: 2,
        borderColor: "divider",
        px: 1,
        pb: 1,
        mb: 1,
      }}
    >
      <ChannelHeader
        channelMeta={channelMeta}
        toggleSettings={handleToggleSettings}
      />
      <Collapse in={showSettings}>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Plot limits, presets and histogram all depend on the sample
              plane's histogram, so they only appear once one is picked */}
          {channel ? (
            <>
              <PlotOptions
                channelMetaId={channelMeta.id}
                bitDepth={channelMeta.bitDepth}
                plotMin={channelMeta.rampMinLimit}
                plotMax={channelMeta.rampMaxLimit}
              />
              <ChannelOptions
                channel={channel}
                rampMin={channelMeta.rampMin}
                rampMax={channelMeta.rampMax}
                plotMin={channelMeta.rampMinLimit}
                plotMax={channelMeta.rampMaxLimit}
                minChannelValue={channel.minValue}
                maxChannelValue={channel.maxValue}
                globalMin={channelMeta.minValue}
                globalMax={channelMeta.maxValue}
              />
            </>
          ) : (
            <Typography
              variant="caption"
              sx={{ px: 1, color: "text.secondary" }}
            >
              Select a sample image to view the histogram
            </Typography>
          )}
        </Box>
      </Collapse>
    </Box>
  );
};
