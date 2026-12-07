import React from 'react';
import { Box, Typography } from '@mui/material';

export default function EmptyState({ icon, title, body, action }) {
  return (
    <Box py={6} px={3} display="flex" flexDirection="column" alignItems="center" textAlign="center">
      {icon && <Box sx={{ color: 'text.secondary', mb: 1.5, '& svg': { fontSize: 32 } }}>{icon}</Box>}
      <Typography variant="subtitle1">{title}</Typography>
      {body && <Typography color="text.secondary" variant="body2" mt={0.5} maxWidth={380}>{body}</Typography>}
      {action && <Box mt={2.5}>{action}</Box>}
    </Box>
  );
}
