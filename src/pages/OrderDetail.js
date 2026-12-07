import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PrintIcon from '@mui/icons-material/PrintOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { getOrder, updateOrderStatus } from '../services/api';
import { useStore } from '../contexts/StoreContext';
import { useBillDialog } from '../contexts/BillDialogContext';
import InvoicePrint from '../components/InvoicePrint';
import { OrderNo, Slip, Stamp } from '../components/Paper';
import { StatusTag } from '../components/Tags';

function Line({ label, value, strong, muted }) {
  return (
    <Box display="flex" justifyContent="space-between" gap={3} py={0.5}>
      <Typography color={muted ? 'text.secondary' : 'text.primary'} sx={strong ? { fontWeight: 650, fontSize: '1.125rem' } : null}>
        {label}
      </Typography>
      <Typography sx={strong ? { fontWeight: 650, letterSpacing: '-0.03em', fontSize: '1.75rem', lineHeight: 1.15 } : { fontWeight: 500 }}>
        {value}
      </Typography>
    </Box>
  );
}

export default function OrderDetail() {
  const { t, money, date, qty } = useStore();
  const { openEditBill } = useBillDialog();
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [justStamped, setJustStamped] = useState(false);

  useEffect(() => {
    setLoading(true);
    setJustStamped(false);
    getOrder(id)
      .then(setOrder)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  // When this bill is edited in the bill window, show the saved version.
  const onSaved = useCallback((event) => {
    if (String(event.detail?.id) !== String(id)) return;
    setOrder((prev) => {
      if (prev && prev.status !== event.detail.status) setJustStamped(true);
      return event.detail;
    });
  }, [id]);

  useEffect(() => {
    window.addEventListener('tillbook-bill-saved', onSaved);
    return () => window.removeEventListener('tillbook-bill-saved', onSaved);
  }, [onSaved]);

  if (loading) {
    return <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>;
  }
  if (error && !order) return <Alert severity="error">{error}</Alert>;
  if (!order) return null;

  const changeStatus = async (status) => {
    if (status === 'cancelled' && !window.confirm(t('confirmCancelBill'))) return;
    setError('');
    try {
      setOrder(await updateOrderStatus(order.id, status));
      setJustStamped(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const customerLines = [
    order.companyName,
    order.vatNumber && `${t('vatNumber')} ${order.vatNumber}`,
    [order.address, order.city].filter(Boolean).join(', '),
    order.phone,
    order.email,
  ].filter(Boolean);

  return (
    <Box maxWidth={820}>
      <Button component={RouterLink} to="/orders" startIcon={<ArrowBackIcon />} color="inherit" sx={{ mb: 2, ml: -1.5 }}>
        {t('back')}
      </Button>

      <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5} mb={3}>
        <Typography variant="h5" component="h1">{order.customerName}</Typography>
        <Box display="flex" gap={1} flexWrap="wrap">
          {order.status !== 'cancelled' && (
            <Button color="error" onClick={() => changeStatus('cancelled')}>{t('cancelBill')}</Button>
          )}
          <Button variant="outlined" startIcon={<EditIcon />} onClick={() => openEditBill(order.id)}>{t('edit')}</Button>
          {order.status === 'unpaid' && (
            <Button variant="outlined" onClick={() => changeStatus('paid')}>{t('markPaid')}</Button>
          )}
          <Button variant="contained" startIcon={<PrintIcon />} onClick={() => window.print()}>{t('printInvoice')}</Button>
        </Box>
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Slip sx={{ px: { xs: 2.5, sm: 5 }, pt: { xs: 3, sm: 4 }, pb: { xs: 3, sm: 5 } }}>
        <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={2} mb={4}>
          <Box>
            <OrderNo id={order.id} size="large" />
            <Typography variant="body2" color="text.secondary" mt={0.5}>
              {date(order.createdAt)}{order.createdByName ? `, ${t('by')} ${order.createdByName}` : ''}
            </Typography>
          </Box>
          {order.status === 'unpaid' && <StatusTag status="unpaid" />}
          <Box sx={{ display: { xs: 'block', sm: 'none' }, pt: 1, pr: 0.5 }}>
            <Stamp status={order.status} animate={justStamped} small />
          </Box>
        </Box>

        <Box mb={4}>
          <Typography fontWeight={650}>{order.customerName}</Typography>
          {customerLines.map((line) => (
            <Typography key={line} variant="body2" color="text.secondary">{line}</Typography>
          ))}
        </Box>

        <Box sx={{ overflowX: 'auto', mx: { xs: -1, sm: 0 } }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ pl: 0 }}>{t('name')}</TableCell>
                <TableCell align="right">{t('quantity')}</TableCell>
                <TableCell align="right">{t('price')}</TableCell>
                <TableCell align="right" sx={{ pr: 0 }}>{t('total')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {order.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell sx={{ pl: 0 }}>{item.name}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{qty(item.quantity)} {item.unit}</TableCell>
                  <TableCell align="right">{money(item.price)}</TableCell>
                  <TableCell align="right" sx={{ pr: 0 }}>{money(item.price * item.quantity)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>

        <Box
          mt={3}
          display="flex"
          flexDirection={{ xs: 'column-reverse', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'flex-end' }}
          gap={3}
        >
          <Box minHeight={72} sx={{ display: { xs: 'none', sm: 'flex' } }} alignItems="center" pl={2}>
            <Stamp status={order.status} animate={justStamped} />
          </Box>
          <Box width={{ xs: '100%', sm: 320 }}>
            <Line label={t('subtotal')} value={money(order.subtotal)} muted />
            {order.discountPercent > 0 && <Line label={`${t('companyDiscount')} ${order.discountPercent}%`} value={`−${money(order.discountAmount)}`} muted />}
            {order.vatIncluded && <Line label={`${t('vat')} ${order.vatRate}%`} value={money(order.vatAmount)} muted />}
            <Box sx={(theme) => ({ borderTop: `1.5px solid ${theme.palette.book.carbon}`, mt: 1, pt: 1 })}>
              <Line label={t('total')} value={money(order.totalAmount)} strong />
            </Box>
          </Box>
        </Box>

        {order.notes && (
          <Box mt={4} pt={2} sx={(theme) => ({ borderTop: `1px dashed ${theme.palette.book.rule}` })}>
            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{order.notes}</Typography>
          </Box>
        )}
      </Slip>
      <InvoicePrint order={order} page />
    </Box>
  );
}
