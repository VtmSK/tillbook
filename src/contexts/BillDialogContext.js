import React, { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  IconButton,
  Snackbar,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import MinimizeIcon from '@mui/icons-material/Minimize';
import PrintIcon from '@mui/icons-material/PrintOutlined';
import { getOrder } from '../services/api';
import { useStore } from './StoreContext';
import InvoicePrint from '../components/InvoicePrint';
import { alpha } from '@mui/material/styles';
import { glass, width } from '../theme';

const OrderEditor = React.lazy(() => import('../pages/OrderEditor'));

const BillDialogContext = createContext(null);

let counter = 0;
function makeKey() {
  counter += 1;
  return `bill-${Date.now()}-${counter}`;
}

function newBill(extra) {
  return { key: makeKey(), mode: 'new', orderId: null, productId: null, title: '', total: 0, lines: 0, incoming: null, ...extra };
}

// The name on a bill tab: the customer once typed, otherwise its number or "New bill".
function billLabel(bill, bills, t) {
  if (bill.title) return bill.title;
  if (bill.mode === 'edit') return `${t('bill')} ${String(bill.orderId).padStart(4, '0')}`;
  const fresh = bills.filter((row) => row.mode === 'new' && !row.title);
  return fresh.length > 1 ? `${t('newBill')} ${fresh.indexOf(bill) + 1}` : t('newBill');
}

// One bill as a small torn-off slip: used for tabs in the window and for the dock when minimised.
function BillTab({ bill, label, active, docked, onSelect, onClose, money, t }) {
  return (
    <Box
      sx={(theme) => {
        const c = theme.palette.book;
        // A bubble per bill. Amber dot: something is on it and not yet saved.
        return {
          position: 'relative',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'stretch',
          maxWidth: docked ? 230 : 250,
          color: c.carbon,
          borderRadius: '16px',
          transition: 'background-color 160ms, box-shadow 160ms',
          ...(docked ? glass(theme, 'strong') : {
            bgcolor: active ? c.sheet : 'transparent',
            border: '1px solid',
            borderColor: active ? alpha(c.ballpoint, 0.45) : 'transparent',
            boxShadow: active ? `0 6px 16px -8px ${c.shadow}` : 'none',
            '&:hover': { bgcolor: active ? c.sheet : alpha(c.carbon, 0.05) },
          }),
          '&::before': bill.lines ? {
            content: '""',
            position: 'absolute',
            top: 10,
            left: 10,
            width: 7,
            height: 7,
            borderRadius: 999,
            bgcolor: c.canary,
          } : undefined,
        };
      }}
    >
      <ButtonBase
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        sx={{ display: 'block', textAlign: 'left', pl: bill.lines ? 3 : 1.75, pr: onClose ? 0.5 : 1.75, py: 0.875, minWidth: 0, flex: 1, borderRadius: '16px' }}
      >
        <Typography noWrap fontWeight={650} fontSize="0.875rem">{label}</Typography>
        <Typography noWrap variant="body2" color="text.secondary" sx={{ fontStretch: width.narrow }}>
          {bill.lines ? `${bill.lines} ${bill.lines === 1 ? t('lineOne') : t('lineMany')}, ${money(bill.total)}` : t('empty')}
        </Typography>
      </ButtonBase>
      {onClose && (
        <IconButton size="small" onClick={onClose} aria-label={`${t('close')} ${label}`} sx={{ alignSelf: 'center', mr: 0.5 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}

export function BillDialogProvider({ children }) {
  const { t, money } = useStore();
  const [bills, setBills] = useState([]);
  const [activeKey, setActiveKey] = useState(null);
  const [minimized, setMinimized] = useState(false);
  const [notice, setNotice] = useState(null);
  const [printOrder, setPrintOrder] = useState(null);
  const activeKeyRef = useRef(null);
  const billsRef = useRef([]);
  activeKeyRef.current = activeKey;
  billsRef.current = bills;

  const removeBill = useCallback((key) => {
    setBills((prev) => {
      const index = prev.findIndex((bill) => bill.key === key);
      const next = prev.filter((bill) => bill.key !== key);
      if (!next.length) {
        setActiveKey(null);
        setMinimized(false);
      } else if (activeKeyRef.current === key) {
        setActiveKey(next[Math.min(index, next.length - 1)].key);
      }
      return next;
    });
  }, []);

  // Closing a bill that has lines on it throws work away, so ask first.
  const discardBill = useCallback((key) => {
    const bill = billsRef.current.find((row) => row.key === key);
    if (bill?.lines && !window.confirm(t('confirmDiscardBill'))) return;
    removeBill(key);
  }, [removeBill, t]);

  const openNewBill = useCallback((opts = {}) => {
    const open = billsRef.current;
    if (opts.productId && open.length && !opts.forceNew) {
      // Picking a product while a bill is open adds it to that bill, even while the bills are tucked away.
      const target = open.find((bill) => bill.key === activeKeyRef.current) || open[open.length - 1];
      setBills((prev) => prev.map((bill) => (bill.key === target.key
        ? { ...bill, incoming: { productId: opts.productId, nonce: Date.now() } }
        : bill)));
      setActiveKey(target.key);
      if (opts.productName) {
        setNotice({ kind: 'added', text: `${opts.productName} → ${billLabel(target, open, t)}` });
      }
      return;
    }
    const bill = newBill({ productId: opts.productId || null });
    setBills((prev) => [...prev, bill]);
    setActiveKey(bill.key);
    setMinimized(false);
  }, [t]);

  const openEditBill = useCallback((orderId) => {
    const existing = billsRef.current.find((bill) => bill.mode === 'edit' && String(bill.orderId) === String(orderId));
    if (existing) {
      setActiveKey(existing.key);
    } else {
      const bill = newBill({ mode: 'edit', orderId });
      setBills((prev) => [...prev, bill]);
      setActiveKey(bill.key);
    }
    setMinimized(false);
  }, []);

  const restore = useCallback((key) => {
    if (key) setActiveKey(key);
    setMinimized(false);
  }, []);

  const finishBill = useCallback((key, order) => {
    setNotice({ kind: 'saved', order });
    removeBill(key);
    window.dispatchEvent(new CustomEvent('tillbook-bill-saved', { detail: order }));
  }, [removeBill]);

  const printSaved = useCallback(async () => {
    if (notice?.kind !== 'saved') return;
    setPrintOrder(await getOrder(notice.order.id).catch(() => null));
  }, [notice]);

  useEffect(() => {
    if (!printOrder) return undefined;
    document.body.classList.add('printing-saved-bill');
    const timer = window.setTimeout(() => window.print(), 250);
    const done = () => setPrintOrder(null);
    window.addEventListener('afterprint', done);
    return () => {
      document.body.classList.remove('printing-saved-bill');
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [printOrder]);

  const updateBill = useCallback((key, patch) => {
    setBills((prev) => {
      const bill = prev.find((row) => row.key === key);
      if (!bill || Object.keys(patch).every((name) => bill[name] === patch[name])) return prev;
      return prev.map((row) => (row.key === key ? { ...row, ...patch } : row));
    });
  }, []);

  const value = useMemo(() => ({
    bills,
    minimized,
    openNewBill,
    openEditBill,
    restore,
  }), [bills, minimized, openNewBill, openEditBill, restore]);

  const savedText = notice?.kind === 'saved'
    ? `${t('bill')} ${String(notice.order.id).padStart(4, '0')} ${t('savedAs')} ${t(`status_${notice.order.status}`).toLowerCase()}.`
    : notice?.text;

  return (
    <BillDialogContext.Provider value={value}>
      {children}

      <Dialog
        open={bills.length > 0 && !minimized}
        keepMounted={bills.length > 0}
        disableEnforceFocus
        disableRestoreFocus
        onClose={(_event, reason) => {
          if (reason === 'backdropClick' || reason === 'escapeKeyDown') setMinimized(true);
        }}
        fullWidth
        maxWidth={false}
        className="no-print"
        aria-label={t('bills')}
        PaperProps={{
          sx: (theme) => ({
            width: { xs: 'calc(100vw - 16px)', sm: 'min(1120px, calc(100vw - 48px))' },
            height: { xs: 'calc(100dvh - 16px)', sm: 'min(860px, calc(100dvh - 48px))' },
            maxWidth: '100%',
            maxHeight: '100%',
            m: { xs: 1, sm: 3 },
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }),
        }}
      >
        <Box display="flex" alignItems="center" gap={0.75} pl={1.25} pr={1} py={1.25} sx={(theme) => ({ borderBottom: `1px solid ${theme.palette.book.rule}` })}>
          <Box display="flex" alignItems="center" gap={0.75} flex={1} minWidth={0} sx={{ overflowX: 'auto' }}>
            {bills.map((bill) => (
              <BillTab
                key={bill.key}
                bill={bill}
                label={billLabel(bill, bills, t)}
                active={bill.key === activeKey}
                onSelect={() => setActiveKey(bill.key)}
                onClose={() => discardBill(bill.key)}
                money={money}
                t={t}
              />
            ))}
            <Tooltip title={t('anotherBill')}>
              <IconButton onClick={() => openNewBill({ forceNew: true })} aria-label={t('anotherBill')} sx={(theme) => ({ flexShrink: 0, bgcolor: alpha(theme.palette.book.ballpoint, 0.12), color: theme.palette.book.ballpoint, '&:hover': { bgcolor: alpha(theme.palette.book.ballpoint, 0.2) } })}>
                <AddIcon />
              </IconButton>
            </Tooltip>
          </Box>
          <Box display="flex" alignSelf="center" flexShrink={0}>
            <Tooltip title={t('minimizeBills')}>
              <IconButton onClick={() => setMinimized(true)} aria-label={t('minimizeBills')}><MinimizeIcon /></IconButton>
            </Tooltip>
          </Box>
        </Box>
        <Box flex={1} overflow="auto" p={{ xs: 1.5, sm: 3 }}>
          <Suspense fallback={<Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>}>
            {bills.map((bill) => (
              <Box key={bill.key} sx={{ display: bill.key === activeKey ? 'block' : 'none' }}>
                <OrderEditor
                  active={bill.key === activeKey && !minimized}
                  orderId={bill.mode === 'edit' ? bill.orderId : null}
                  productId={bill.productId}
                  incoming={bill.incoming}
                  onIncomingConsumed={() => updateBill(bill.key, { incoming: null })}
                  onDraftChange={(meta) => updateBill(bill.key, meta)}
                  onClose={() => discardBill(bill.key)}
                  onSaved={(order) => finishBill(bill.key, order)}
                />
              </Box>
            ))}
          </Suspense>
        </Box>
      </Dialog>

      {minimized && bills.length > 0 && (
        <Box
          className="no-print"
          role="region"
          aria-label={t('openBills')}
          sx={{
            position: 'fixed',
            right: { xs: 8, sm: 24 },
            bottom: { xs: 'calc(72px + env(safe-area-inset-bottom))', md: 0 },
            zIndex: 1250,
            display: 'flex',
            alignItems: 'flex-end',
            gap: 1,
            maxWidth: { xs: 'calc(100vw - 16px)', sm: 'calc(100vw - 48px)' },
            overflowX: 'auto',
            pt: 1.5,
            pb: { xs: 1, md: 1.5 },
            px: 0.5,
          }}
        >
          {bills.map((bill) => (
            <BillTab
              key={bill.key}
              bill={bill}
              label={billLabel(bill, bills, t)}
              active={false}
              docked
              onSelect={() => restore(bill.key)}
              money={money}
              t={t}
            />
          ))}
        </Box>
      )}

      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={notice?.kind === 'saved' ? 10000 : 3000}
        onClose={(_event, reason) => { if (reason !== 'clickaway') setNotice(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 'calc(88px + env(safe-area-inset-bottom)) !important', md: '24px !important' } }}
        className="no-print"
      >
        <Alert
          severity={notice?.kind === 'saved' ? 'success' : 'info'}
          variant="filled"
          onClose={() => setNotice(null)}
          sx={{ alignItems: 'center' }}
          action={notice?.kind === 'saved' ? (
            <Button color="inherit" size="small" startIcon={<PrintIcon />} onClick={printSaved}>{t('print')}</Button>
          ) : undefined}
        >
          {savedText}
        </Alert>
      </Snackbar>
      <InvoicePrint order={printOrder} />
    </BillDialogContext.Provider>
  );
}

export function useBillDialog() {
  const context = useContext(BillDialogContext);
  if (!context) throw new Error('useBillDialog must be used within a BillDialogProvider');
  return context;
}
