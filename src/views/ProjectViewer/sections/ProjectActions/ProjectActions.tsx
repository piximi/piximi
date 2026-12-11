import { Box, Divider } from "@mui/material";

import { ConfirmReplaceDialogProvider } from "@ProjectViewer/hooks/useConfirmReplaceProjectDialog";

import { NewProjectButton } from "./NewProjectButton";
import { OpenProjectButton } from "./OpenProjectButton";
import { SaveProjectButton } from "./SaveProjectButton";
import { ExperimentDetails } from "./ExperimentDetails";

export const ProjectActions = () => {
  return (
    <Box>
      <ConfirmReplaceDialogProvider>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            width: "100%",
            px: 2,
          }}
        >
          <NewProjectButton />
          <OpenProjectButton />
          <SaveProjectButton />
        </Box>
      </ConfirmReplaceDialogProvider>
      <Box sx={{ px: 2 }}>
        <Divider sx={{ my: 1 }} />
        <ExperimentDetails />
      </Box>
    </Box>
  );
};
