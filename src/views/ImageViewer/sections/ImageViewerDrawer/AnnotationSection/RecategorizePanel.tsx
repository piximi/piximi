import { useMemo, useState } from "react";

import { useDispatch } from "react-redux";

import { Box, Button, Divider, MenuItem, Typography } from "@mui/material";

import { StyledSelect } from "components/inputs";

import { dataSlice } from "store/data";

import { ScopePicker } from "./ScopePicker";

import type { SelectChangeEvent } from "@mui/material";

import type { KindNode, OpScope, ScopeId } from "./types";

interface RecategorizePanelProps {
  scopes: OpScope[];
  scopeToAnnotations: (scope: ScopeId) => Set<string>;
  onCategorized: () => void;
  groups: KindNode[];
}

/**
 * The scope + target-category picker behind the selection footer's
 * "Categorize" action: moves every annotation in the chosen scope to the
 * chosen category.
 */
export const RecategorizePanel = ({
  scopes,
  scopeToAnnotations,
  onCategorized,
  groups,
}: RecategorizePanelProps) => {
  const dispatch = useDispatch();
  const [selectedOption, setSelectedOption] = useState<string>("");

  const [scope, setScope] = useState<ScopeId>("selected");

  const options = useMemo(() => {
    const options: { catId: string; name: string }[] = [];
    groups.forEach((kg) => {
      kg.cats.forEach((c) =>
        options.push({ catId: c.id, name: `${c.name} (${kg.name})` }),
      );
    });
    return options;
  }, [groups]);
  const handleCategorize = () => {
    if (!selectedOption) return;
    const updates = [...scopeToAnnotations(scope)].map((id) => ({
      id,
      categoryId: selectedOption,
    }));
    dispatch(dataSlice.actions.batchBubbleUpdateAnnotationCategory(updates));
  };
  const handleCategoryChange = (event: SelectChangeEvent<unknown>) => {
    setSelectedOption(event.target.value as string);
  };

  return (
    <Box sx={{ width: 236, py: 1 }}>
      <Typography
        sx={{
          px: 2,
          pb: 0.5,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: ".6px",
          textTransform: "uppercase",
          color: "text.secondary",
        }}
      >
        Categorize scope
      </Typography>
      <ScopePicker scopes={scopes} value={scope} onChange={setScope} />
      <Divider sx={{ my: 0.75 }} />
      <Typography
        sx={{
          px: 2,
          pb: 0.75,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: ".6px",
          textTransform: "uppercase",
          color: "text.secondary",
        }}
      >
        Category
      </Typography>
      <Box
        sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, px: 1.5, pb: 1 }}
      >
        <StyledSelect
          value={selectedOption}
          onChange={handleCategoryChange}
          fullWidth
          displayEmpty
        >
          <MenuItem disabled value="" dense>
            <em>Select a category</em>
          </MenuItem>
          {options.map((option) => (
            <MenuItem key={option.catId} value={option.catId} dense>
              {option.name}
            </MenuItem>
          ))}
        </StyledSelect>
      </Box>
      <Box sx={{ px: 1.5, pt: 0.5 }}>
        <Button
          fullWidth
          variant="contained"
          size="small"
          onClick={() => {
            onCategorized();
            handleCategorize();
          }}
        >
          Categorize
        </Button>
      </Box>
    </Box>
  );
};
