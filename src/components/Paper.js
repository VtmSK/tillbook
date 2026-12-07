import React from 'react';
import { Box } from '@mui/material';
import { alpha, keyframes } from '@mui/system';
import CheckIcon from '@mui/icons-material/CheckRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import { glass } from '../theme';

const merge = (base, sx) => [base, ...(Array.isArray(sx) ? sx : [sx])];

// A frosted pane: the surface every block of content sits on.
export function Sheet({ sx, children, ...props }) {
  return (
    <Box sx={merge((theme) => ({ ...glass(theme), borderRadius: '22px' }), sx)} {...props}>
      {children}
    </Box>
  );
}

// A pane that sits above the others (sign-in, the printed bill). Same glass, a little more solid.
export function Slip({ sx, children, ...props }) {
  return (
    <Box sx={merge((theme) => ({ ...glass(theme, 'strong'), borderRadius: '26px' }), sx)} {...props}>
      {children}
    </Box>
  );
}

// The bill number, quiet and tabular.
export function OrderNo({ id, size = 'body2', sx }) {
  return (
    <Box
      component="span"
      sx={merge((theme) => ({
        color: theme.palette.text.secondary,
        fontWeight: 550,
        fontSize: size === 'large' ? '1.125rem' : '0.875rem',
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
      }), sx)}
    >
      No.&nbsp;{String(id).padStart(4, '0')}
    </Box>
  );
}

const settle = keyframes`
  0%   { transform: scale(0.6); opacity: 0; }
  70%  { transform: scale(1.06); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
`;

// The settled state of a bill: a tinted capsule with a mark, which pops in when a bill is just paid.
export function Stamp({ status, animate = false, small = false, sx }) {
  if (status !== 'paid' && status !== 'cancelled') return null;
  const text = status === 'paid' ? 'Paid' : 'Cancelled';
  const Icon = status === 'paid' ? CheckIcon : CloseIcon;
  return (
    <Box
      aria-label={text}
      role="img"
      sx={merge((theme) => {
        const c = theme.palette.book;
        const color = status === 'paid' ? c.ballpoint : c.stamp;
        return {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          px: small ? 1 : 1.5,
          py: small ? 0.25 : 0.625,
          color,
          bgcolor: alpha(color, 0.12),
          border: `1px solid ${alpha(color, 0.25)}`,
          borderRadius: 999,
          fontWeight: 650,
          fontSize: small ? '0.8125rem' : '1rem',
          userSelect: 'none',
          animation: animate ? `${settle} 320ms cubic-bezier(0.2, 0.8, 0.2, 1)` : 'none',
          '& svg': { fontSize: small ? 16 : 20 },
        };
      }, sx)}
    >
      <Icon aria-hidden="true" />
      {text}
    </Box>
  );
}
