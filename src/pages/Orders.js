import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  IconButton,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableSortLabel,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/EditOutlined';
import ReceiptIcon from '@mui/icons-material/ReceiptLongOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getOrders } from '../services/api';
import { useStore } from '../contexts/StoreContext';
import { useBillDialog } from '../contexts/BillDialogContext';
import PageHeader from '../components/PageHeader';
import SearchField from '../components/SearchField';
import EmptyState from '../components/EmptyState';
import { OrderNo, Sheet } from '../components/Paper';
import { StatusTag } from '../components/Tags';

const TABS = ['all', 'unpaid', 'paid', 'cancelled'];
const hideOnMobile = { display: { xs: 'none', md: 'table-cell' } };

export default function Orders() {
  const { t, tf, money, date } = useStore();
  const navigate = useNavigate();
  const { openNewBill, openEditBill } = useBillDialog();
  const [params, setParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const status = TABS.includes(params.get('status')) ? params.get('status') : 'all';
  const sort = params.get('sort') || 'date';
  const dir = params.get('dir') === 'asc' ? 'asc' : 'desc';

  const load = useCallback(() => {
    getOrders({ sort, dir, ...(status !== 'all' && { status }) })
      .then(setOrders)
      .catch((err) => setError(err.message))
      .finally(() => setLoaded(true));
  }, [status, sort, dir]);

  useEffect(() => {
    load();
    window.addEventListener('tillbook-bill-saved', load);
    return () => window.removeEventListener('tillbook-bill-saved', load);
  }, [load]);

  const setParam = (next) => {
    const copy = new URLSearchParams(params);
    Object.entries(next).forEach(([key, value]) => (value && value !== 'all' ? copy.set(key, value) : copy.delete(key)));
    setParams(copy, { replace: true });
  };

  const sortBy = (column) => {
    if (sort === column) setParam({ dir: dir === 'asc' ? 'desc' : 'asc' });
    else setParam({ sort: column, dir: column === 'customer' ? 'asc' : 'desc' });
  };

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase().replace(/^no\.?\s*0*/, '');
    if (!needle) return orders;
    return orders.filter((order) => `${order.customerName} ${order.companyName} ${order.id}`.toLowerCase().includes(needle));
  }, [orders, search]);

  const owed = status === 'unpaid' ? orders.reduce((sum, order) => sum + order.totalAmount, 0) : 0;

  const header = (column, label, align) => (
    <TableSortLabel
      active={sort === column}
      direction={sort === column ? dir : (column === 'customer' ? 'asc' : 'desc')}
      onClick={() => sortBy(column)}
      sx={{ flexDirection: align === 'right' ? 'row-reverse' : 'row' }}
    >
      {label}
    </TableSortLabel>
  );

  return (
    <Box>
      <PageHeader
        title={status === 'unpaid' ? t('unpaidBills') : t('orders')}
        subtitle={status === 'unpaid' && orders.length ? tf('owedLine', { amount: money(owed), count: orders.length }) : null}
      >
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => openNewBill({ forceNew: true })}>{t('newBill')}</Button>
      </PageHeader>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Tabs value={status} onChange={(_e, value) => setParam({ status: value })} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        {TABS.map((tab) => <Tab key={tab} value={tab} label={tab === 'all' ? t('allBills') : t(`status_${tab}`)} />)}
      </Tabs>

      <Box mb={2} maxWidth={420}>
        <SearchField placeholder={t('searchOrders')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </Box>

      <Sheet sx={{ overflow: 'hidden' }}>
        {loaded && filtered.length === 0 ? (
          <EmptyState
            icon={<ReceiptIcon />}
            title={search ? t('noMatches') : status === 'unpaid' ? t('nothingOwed') : t('noOrders')}
            body={search || status !== 'all' ? null : t('noOrdersHelp')}
            action={!search && status === 'all' ? (
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => openNewBill({ forceNew: true })}>{t('newBill')}</Button>
            ) : null}
          />
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ pl: { xs: 2, sm: 3 }, width: 96, ...hideOnMobile }}>{header('id', t('number'))}</TableCell>
                  <TableCell sx={{ pl: { xs: 2, md: 2 } }}>{header('customer', t('customer'))}</TableCell>
                  <TableCell sx={hideOnMobile}>{header('date', t('date'))}</TableCell>
                  <TableCell>{header('status', t('status'))}</TableCell>
                  <TableCell align="right">{header('total', t('total'), 'right')}</TableCell>
                  <TableCell sx={{ width: 56, pr: { xs: 1, sm: 2 } }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((order) => (
                  <TableRow key={order.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/orders/${order.id}`)}>
                    <TableCell sx={{ pl: { xs: 2, sm: 3 }, ...hideOnMobile }}><OrderNo id={order.id} /></TableCell>
                    <TableCell>
                      <Typography fontWeight={550}>{order.customerName}</Typography>
                      {order.companyName && order.companyName !== order.customerName && (
                        <Typography variant="body2" color="text.secondary">{order.companyName}</Typography>
                      )}
                      <Typography variant="body2" color="text.secondary" sx={{ display: { md: 'none' } }}>{date(order.createdAt)}</Typography>
                    </TableCell>
                    <TableCell sx={{ ...hideOnMobile, whiteSpace: 'nowrap', color: 'text.secondary' }}>{date(order.createdAt)}</TableCell>
                    <TableCell><StatusTag status={order.status} /></TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        fontWeight: 650,
                        whiteSpace: 'nowrap',
                        textDecoration: order.status === 'cancelled' ? 'line-through' : 'none',
                        color: order.status === 'cancelled' ? 'text.secondary' : 'text.primary',
                      }}
                    >
                      {money(order.totalAmount)}
                    </TableCell>
                    <TableCell sx={{ pr: { xs: 1, sm: 2 } }}>
                      <Tooltip title={t('editBill')}>
                        <IconButton
                          size="small"
                          aria-label={`${t('editBill')} ${order.id}`}
                          onClick={(event) => { event.stopPropagation(); openEditBill(order.id); }}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Sheet>
    </Box>
  );
}
