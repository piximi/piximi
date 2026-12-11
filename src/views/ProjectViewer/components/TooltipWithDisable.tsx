import { Tooltip } from "@mui/material";

import type { TooltipProps } from "@mui/material";

type TooltipWithDisableProps = { disabledTitle?: string } & TooltipProps;
export const TooltipWithDisable = (tooltipProps: TooltipWithDisableProps) => {
  return (
    <Tooltip
      {...tooltipProps}
      title={tooltipProps.disabledTitle ?? tooltipProps.title}
    >
      <span style={{ width: "max-content" }}>{tooltipProps.children}</span>
    </Tooltip>
  );
};
