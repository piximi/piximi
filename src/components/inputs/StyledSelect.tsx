import { Select, useTheme } from "@mui/material";

import type { CSSProperties } from "react";

import type { SelectProps } from "@mui/material";

export type StyledSelectProps = SelectProps &
  Partial<Pick<CSSProperties, "fontSize">>;
export const StyledSelect = (props: StyledSelectProps) => {
  const theme = useTheme();

  return (
    <Select
      SelectDisplayProps={{
        style: {
          fontSize: props.fontSize ?? theme.typography.body2.fontSize,
          paddingBlock: "4px",
        },
      }}
      inputProps={{
        sx: {
          fontSize: props.fontSize ?? theme.typography.body2.fontSize,
        },
      }}
      MenuProps={{
        sx: {
          py: 0,
          "& li": {
            minHeight: "1rem",
            borderRadius: 0,
          },
          "& ul": {
            py: 0,
          },
        },
        slotProps: {
          list: {
            dense: true,
            sx: {
              py: 0,
            },
          },
          paper: {
            sx: {
              borderRadius: "0 0 4px 4px",
            },
          },
        },
      }}
      {...props}
      sx={{
        fontSize: props.fontSize ?? theme.typography.body2.fontSize,
        minHeight: "1rem",
        ...props.sx,
      }}
    >
      {props.children}
    </Select>
  );
};
