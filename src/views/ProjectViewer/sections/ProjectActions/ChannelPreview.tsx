/**
 * PROOF OF CONCEPT — renders one plane of an image with the same three.js
 * composite shader the ImageViewer uses, so channel settings can be previewed
 * live from the ChannelSettings dialog.
 */
import { Box, Typography } from "@mui/material";

import { useRawImageData } from "hooks";

import { useChannelPreviewRenderer } from "./useChannelPreviewRenderer";

import type { ExtendedChannel, ExtendedImageObject } from "core/entities";

export const ChannelPreview = ({
  image,
  previewChannels,
}: {
  image: ExtendedImageObject;
  previewChannels: ExtendedChannel[];
}) => {
  const { channelData, loading } = useRawImageData(previewChannels);

  const { width, height } = image.shape;
  const { mountRef } = useChannelPreviewRenderer({
    imageWidth: width,
    imageHeight: height,
    channels: previewChannels,
    channelData,
  });

  return (
    <Box sx={{ mt: 1 }}>
      <Box
        ref={mountRef}
        sx={{ width: "100%", aspectRatio: `${width} / ${height}` }}
      />
      {loading && <Typography variant="caption">Loading…</Typography>}
    </Box>
  );
};
