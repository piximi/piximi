import { MenuItem, MenuList, Typography } from "@mui/material";
import RadioButtonCheckedIcon from "@mui/icons-material/RadioButtonChecked";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";

import type { OpScope, ScopeId } from "./types";

interface ScopePickerProps {
  scopes: OpScope[];
  value: ScopeId;
  onChange: (scope: ScopeId) => void;
}

/**
 * Pick which annotations an operation applies to (selected, in view, …),
 * each with its current count. Shared by the export and recategorize panels.
 *
 * The items sit in a MenuList because MUI's MenuItem requires the
 * MenuListContext it provides; they are radio-style (exactly one is chosen),
 * hence `menuitemradio` + `aria-checked`.
 */
export const ScopePicker = ({ scopes, value, onChange }: ScopePickerProps) => (
  <MenuList dense disablePadding>
    {scopes.map((s) => (
      <MenuItem
        key={s.id}
        role="menuitemradio"
        aria-checked={value === s.id}
        onClick={() => onChange(s.id)}
        sx={{ py: 0, minHeight: 24, minWidth: 150, borderRadius: 0 }}
        disabled={s.count === 0}
      >
        {value === s.id ? (
          <RadioButtonCheckedIcon
            color="primary"
            sx={{ fontSize: 16, mr: 1 }}
          />
        ) : (
          <RadioButtonUncheckedIcon
            sx={{ fontSize: 16, mr: 1, color: "action.active" }}
          />
        )}
        {s.label}
        <Typography
          component="span"
          variant="caption"
          sx={{ ml: "auto", color: "text.disabled" }}
        >
          ({s.count})
        </Typography>
      </MenuItem>
    ))}
  </MenuList>
);
