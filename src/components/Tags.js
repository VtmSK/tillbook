import React from 'react';
import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { t } from '../strings';
import { useStore } from '../contexts/StoreContext';

function Tag({ tone, children }) {
  return (
    <Box
      component="span"
      sx={(theme) => {
        const c = theme.palette.book;
        const tones = {
          canary: { bgcolor: alpha(c.canary, 0.2), color: c.canaryInk },
          ink: { bgcolor: alpha(c.ballpoint, 0.12), color: c.ballpoint },
          stamp: { bgcolor: alpha(c.stamp, 0.12), color: c.stamp },
          plain: { color: c.carbon },
        };
        return {
          display: 'inline-flex',
          alignItems: 'center',
          px: tone === 'plain' ? 0 : 1,
          py: 0.25,
          borderRadius: 999,
          fontSize: '0.8125rem',
          fontWeight: 600,
          lineHeight: 1.5,
          whiteSpace: 'nowrap',
          ...tones[tone],
        };
      }}
    >
      {children}
    </Box>
  );
}

// Unpaid bills are amber: money still to come in.
export function StatusTag({ status }) {
  const tone = { unpaid: 'canary', paid: 'ink', cancelled: 'stamp' }[status] || 'plain';
  return <Tag tone={tone}>{t(`status_${status}`)}</Tag>;
}

export function StockTag({ product }) {
  const { qty } = useStore();
  if (product.quantity <= 0) return <Tag tone="stamp">{t('outOfStock')}</Tag>;
  const amount = `${qty(product.quantity)} ${product.unit}`;
  if (product.quantity <= product.minQuantity) return <Tag tone="canary">{amount}, {t('low')}</Tag>;
  return <Tag tone="plain">{amount}</Tag>;
}
