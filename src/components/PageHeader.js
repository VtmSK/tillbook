import React from 'react';
import { Box, Typography } from '@mui/material';

export default function PageHeader({ title, subtitle, children }) {
  return (
    <Box
      display="flex"
      justifyContent="space-between"
      alignItems={{ xs: 'flex-start', sm: 'flex-end' }}
      flexDirection={{ xs: 'column', sm: 'row' }}
      gap={1.5}
      mb={3}
    >
      <Box minWidth={0}>
        <Typography variant="h5" component="h1">{title}</Typography>
        {subtitle && <Typography color="text.secondary" variant="body2" mt={0.5}>{subtitle}</Typography>}
      </Box>
      {children && <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">{children}</Box>}
    </Box>
  );
}
