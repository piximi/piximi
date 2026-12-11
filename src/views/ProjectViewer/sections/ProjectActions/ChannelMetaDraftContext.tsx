/**
 * PROOF OF CONCEPT — a local, uncommitted copy of the channel metas for the
 * ChannelSettings dialog. Components inside the dialog read and write this
 * draft instead of the store, so changes can be previewed before applying.
 *
 * `updateChannelMeta` deliberately mirrors the store action's
 * `{ id, changes }` shape so the ChannelConfig components barely change.
 */
import { createContext, useContext } from "react";

import type { ChannelMeta } from "core/entities";

import type { dataSlice } from "store/data";

export type ChannelMetaChanges = Parameters<
  typeof dataSlice.actions.updateChannelMeta
>[0]["changes"];

type ChannelMetaDraft = {
  channelMetas: Record<string, ChannelMeta>;
  updateChannelMeta: (id: string, changes: ChannelMetaChanges) => void;
};

export const ChannelMetaDraftContext = createContext<ChannelMetaDraft | null>(
  null,
);

export const useChannelMetaDraft = (): ChannelMetaDraft => {
  const draft = useContext(ChannelMetaDraftContext);
  if (!draft)
    throw new Error(
      "useChannelMetaDraft must be used inside ChannelMetaDraftContext",
    );
  return draft;
};
