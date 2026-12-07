import React, { useId } from 'react';
import { Box, Typography } from '@mui/material';

// The Tillbook mark: a receipt on a lit glass tile.
export function LogoMark({ size = 32 }) {
  const id = useId().replace(/:/g, '');
  return (
    <Box component="svg" viewBox="0 0 32 32" width={size} height={size} sx={{ flexShrink: 0, display: 'block' }} aria-hidden="true">
      <defs>
        <linearGradient id={`tile-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5B7BFF" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id={`shine-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.35" />
          <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#tile-${id})`} />
      <rect width="32" height="32" rx="9" fill={`url(#shine-${id})`} />
      <path d="M10 8.5Q10 7.5 11 7.5H21Q22 7.5 22 8.5V24.5L20 23.2L18 24.5L16 23.2L14 24.5L12 23.2L10 24.5Z" fill="#FFFFFF" />
      <rect x="13" y="11.5" width="6" height="1.6" rx="0.8" fill="#6C6CFA" opacity="0.45" />
      <rect x="13" y="14.8" width="4" height="1.6" rx="0.8" fill="#6C6CFA" opacity="0.45" />
      <rect x="13" y="18.2" width="6" height="2.2" rx="1.1" fill="#6C6CFA" />
    </Box>
  );
}

export default function Logo({ size = 32, showName = true, fontSize = '1.25rem' }) {
  return (
    <Box display="flex" alignItems="center" gap={1.25}>
      <LogoMark size={size} />
      {showName && (
        <Typography component="span" sx={{ fontSize, fontWeight: 650, letterSpacing: '-0.03em', color: 'text.primary' }}>
          Tillbook
        </Typography>
      )}
    </Box>
  );
}
