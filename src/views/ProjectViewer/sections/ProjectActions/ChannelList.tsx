import { useMemo } from "react";

import { Box } from "@mui/material";

import { HelpItem } from "help/HelpContent";

import { ChannelConfig } from "./ChannelConfig";

import type { ChannelMeta, ExtendedChannel } from "core/entities";

/**
 * One row per channel meta, so every channel is listed even without a
 * sample image. `channels` are the sample plane's channels (empty until a
 * plane is picked); a row only shows its histogram when it has one.
 */
export const ChannelList = ({
  channelMetas,
  channels,
}: {
  channelMetas: ChannelMeta[];
  channels: ExtendedChannel[];
}) => {
  const channelsByMetaId = useMemo(
    () => new Map(channels.map((ch) => [ch.channelMetaId, ch])),
    [channels],
  );

  return channelMetas.length > 0 ? (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        width: "100%",
      }}
      data-help={HelpItem.ChannelAdjustment}
    >
      {channelMetas.map((meta) => (
        <ChannelConfig
          key={meta.id}
          channelMetaId={meta.id}
          channel={channelsByMetaId.get(meta.id)}
        />
      ))}
    </Box>
  ) : null;
};
