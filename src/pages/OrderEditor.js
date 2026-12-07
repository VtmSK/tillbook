import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { createOrder, getCompanies, getOrder, getProducts, updateOrder } from '../services/api';
import { useStore } from '../contexts/StoreContext';
import { OrderNo, Sheet } from '../components/Paper';
import { width } from '../theme';

function SummaryRow({ label, value, strong }) {
  return (
    <Box display="flex" justifyContent="space-between" alignItems="baseline" gap={2} py={0.5}>
      <Typography color={strong ? 'text.primary' : 'text.secondary'} sx={strong ? { fontWeight: 650, fontSize: '1.125rem' } : null}>
        {label}
      </Typography>
      <Typography sx={strong ? { fontWeight: 650, letterSpacing: '-0.03em', fontSize: '2rem', lineHeight: 1.1 } : { fontWeight: 500 }}>
        {value}
      </Typography>
    </Box>
  );
}

// One bill being written. Lives inside the bill window (see BillDialogContext), one per open tab.
export default function OrderEditor({
  active = true,
  orderId = null,
  productId = null,
  incoming = null,
  onIncomingConsumed,
  onDraftChange,
  onClose,
  onSaved,
}) {
  const { t, money, qty, settings } = useStore();
  const editing = Boolean(orderId);
  const [loaded, setLoaded] = useState(false);
  const [products, setProducts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [vatIncluded, setVatIncluded] = useState(true);
  const [vatRate, setVatRate] = useState(null);
  const [status, setStatus] = useState('unpaid');
  const [lines, setLines] = useState([]);
  const [reserved, setReserved] = useState({});
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const searchRef = useRef(null);
  const draftRef = useRef(onDraftChange);
  draftRef.current = onDraftChange;

  useEffect(() => {
    let alive = true;
    Promise.all([getProducts(), getCompanies(), editing ? getOrder(orderId) : null])
      .then(([productRows, companyRows, order]) => {
        if (!alive) return;
        setProducts(productRows);
        setCompanies(companyRows);
        if (order) {
          setCustomerName([order.companyName, 'Walk-in customer'].includes(order.customerName) ? '' : order.customerName);
          setCompanyId(order.companyId || '');
          setDiscount(String(order.discountPercent || 0));
          setNotes(order.notes || '');
          setVatIncluded(order.vatIncluded);
          setVatRate(order.vatRate);
          setStatus(order.status === 'cancelled' ? 'unpaid' : order.status);
          const held = {};
          setLines(order.items.map((item) => {
            if (item.productId) held[item.productId] = (held[item.productId] || 0) + item.quantity;
            const product = productRows.find((row) => row.id === item.productId)
              || { id: `gone-${item.id}`, name: item.name, unit: item.unit, quantity: 0, price: item.price };
            return { product, quantity: item.quantity, price: item.price };
          }));
          // A cancelled bill already gave its goods back, so nothing is held for it.
          setReserved(order.status === 'cancelled' ? {} : held);
        } else if (productId) {
          const product = productRows.find((row) => row.id === productId);
          if (product && product.quantity > 0) setLines([{ product, quantity: 1, price: product.price }]);
        }
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
    return () => { alive = false; };
  }, [editing, orderId, productId]);

  const available = (product) => Number(product.quantity || 0) + Number(reserved[product.id] || 0);
  const company = companies.find((row) => String(row.id) === String(companyId));
  const discountValue = Math.min(100, Math.max(0, Number(discount) || 0));
  const rate = vatRate ?? Number(settings.vatRate) ?? 0;

  const totals = useMemo(() => {
    const subtotal = lines.reduce((sum, line) => sum + Number(line.price || 0) * Number(line.quantity || 0), 0);
    const discountAmount = subtotal * (discountValue / 100);
    const after = subtotal - discountAmount;
    const vatAmount = vatIncluded ? after * (rate / 100) : 0;
    return { subtotal, discountAmount, vatAmount, totalAmount: after + vatAmount };
  }, [lines, discountValue, vatIncluded, rate]);

  // Tell the bill window what to show on this bill's tab.
  useEffect(() => {
    draftRef.current?.({
      title: (customerName.trim() || company?.name || '').slice(0, 40),
      total: Math.round(totals.totalAmount * 100) / 100,
      lines: lines.length,
    });
  }, [customerName, company, totals.totalAmount, lines.length]);

  useEffect(() => {
    if (active && loaded && !editing) searchRef.current?.focus();
  }, [active, loaded, editing]);

  const addProduct = (product) => {
    if (!product) return;
    setError('');
    setLines((prev) => {
      const existing = prev.find((line) => line.product.id === product.id);
      const nextQty = existing ? Number(existing.quantity) + 1 : 1;
      if (nextQty > available(product)) {
        setError(`${t('notEnoughStock')}: ${product.name} (${qty(available(product))} ${product.unit})`);
        return prev;
      }
      if (existing) return prev.map((line) => (line === existing ? { ...line, quantity: nextQty } : line));
      return [...prev, { product, quantity: 1, price: product.price }];
    });
  };

  // A product picked elsewhere (the Products page) while this bill was open.
  useEffect(() => {
    if (!incoming || !loaded) return;
    const product = products.find((row) => row.id === incoming.productId);
    if (product) addProduct(product);
    onIncomingConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming, loaded]);

  const setLine = (id, patch) => setLines((prev) => prev.map((line) => (line.product.id === id ? { ...line, ...patch } : line)));
  const stepQty = (line, step) => {
    const next = Math.max(0, Math.min(available(line.product), Number(line.quantity || 0) + step));
    if (next === 0) setLines((prev) => prev.filter((row) => row !== line));
    else setLine(line.product.id, { quantity: next });
  };

  const pickCompany = (value) => {
    setCompanyId(value);
    const picked = companies.find((row) => String(row.id) === String(value));
    setDiscount(String(picked ? picked.discount || 0 : 0));
  };

  const save = async (nextStatus) => {
    setError('');
    if (!lines.length) return setError(t('noLinesYet'));
    if (nextStatus === 'unpaid' && !customerName.trim() && !company) return setError(t('payLaterNeedsName'));
    const oversold = lines.find((line) => Number(line.quantity) > available(line.product));
    if (oversold) {
      return setError(`${t('notEnoughStock')}: ${oversold.product.name} (${qty(available(oversold.product))} ${oversold.product.unit})`);
    }
    if (lines.some((line) => !(Number(line.quantity) > 0))) return setError(t('quantityNeeded'));
    const body = {
      customerName: customerName.trim(),
      companyId: companyId || null,
      discountPercent: discountValue,
      vatIncluded,
      notes,
      status: nextStatus,
      items: lines.map((line) => (typeof line.product.id === 'number'
        ? { productId: line.product.id, quantity: Number(line.quantity), price: Number(line.price) }
        : { name: line.product.name, unit: line.product.unit, quantity: Number(line.quantity), price: Number(line.price) })),
    };
    setBusy(true);
    try {
      const order = editing ? await updateOrder(orderId, body) : await createOrder(body);
      onSaved?.(order);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const options = products.filter((product) => available(product) > 0);

  return (
    <Box>
      <Grid container spacing={{ xs: 2, md: 3 }} alignItems="flex-start">
        <Grid item xs={12} md={7}>
          <Autocomplete
            options={options}
            value={null}
            inputValue={query}
            autoHighlight
            openOnFocus={false}
            blurOnSelect={false}
            clearOnBlur={false}
            onInputChange={(_e, value, reason) => setQuery(reason === 'reset' ? '' : value)}
            onChange={(_e, value) => { addProduct(value); setQuery(''); }}
            filterOptions={(list, state) => {
              const needle = state.inputValue.trim().toLowerCase();
              const matches = needle
                ? list.filter((row) => row.name.toLowerCase().includes(needle) || (row.categoryName || '').toLowerCase().includes(needle))
                : list;
              return matches.slice(0, 40);
            }}
            getOptionLabel={(option) => option.name}
            renderOption={(props, option) => (
              <Box component="li" {...props} key={option.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                <span>{option.name}</span>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {money(option.price)}, {qty(available(option))} {option.unit}
                </Typography>
              </Box>
            )}
            noOptionsText={t('noMatches')}
            renderInput={(params) => (
              <TextField
                {...params}
                inputRef={searchRef}
                placeholder={t('addToBillPlaceholder')}
                inputProps={{ ...params.inputProps, enterKeyHint: 'search', 'aria-label': t('addToBill') }}
              />
            )}
          />

          <Sheet sx={{ mt: 2 }}>
            <Box display="flex" justifyContent="space-between" alignItems="baseline" px={{ xs: 2, sm: 3 }} pt={2.5} pb={1.5}>
              <Typography variant="h6" component="h2">{editing ? t('editBill') : t('bill')}</Typography>
              {editing && <OrderNo id={orderId} />}
            </Box>
            {lines.length === 0 ? (
              <Typography color="text.secondary" px={{ xs: 2, sm: 3 }} pb={3}>{loaded ? t('noLinesYet') : t('loading')}</Typography>
            ) : (
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, pb: 1 }}>
                {lines.map((line) => {
                  const over = Number(line.quantity) > available(line.product);
                  return (
                    <Box
                      component="li"
                      key={line.product.id}
                      sx={(theme) => ({
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr auto', sm: 'minmax(0,1fr) auto 112px 96px auto' },
                        alignItems: 'center',
                        columnGap: 1.5,
                        rowGap: 1,
                        px: { xs: 2, sm: 3 },
                        py: 1.25,
                        borderTop: `1px solid ${theme.palette.book.rule}`,
                      })}
                    >
                      <Box minWidth={0} gridColumn={{ xs: '1 / 2', sm: 'auto' }}>
                        <Typography fontWeight={550} noWrap>{line.product.name}</Typography>
                        <Typography variant="body2" color={over ? 'error' : 'text.secondary'} sx={{ fontStretch: width.narrow }}>
                          {qty(available(line.product))} {line.product.unit} {t('available')}
                        </Typography>
                      </Box>
                      <Box display="flex" alignItems="center" gridRow={{ xs: 2, sm: 'auto' }}>
                        <IconButton size="small" onClick={() => stepQty(line, -1)} aria-label={t('less')}><RemoveIcon fontSize="small" /></IconButton>
                        <TextField
                          size="small"
                          value={line.quantity}
                          error={over}
                          onChange={(e) => setLine(line.product.id, { quantity: e.target.value })}
                          inputProps={{ inputMode: 'decimal', 'aria-label': `${t('quantity')}, ${line.product.name}`, style: { textAlign: 'center' } }}
                          sx={{ width: 64 }}
                        />
                        <IconButton size="small" onClick={() => stepQty(line, 1)} aria-label={t('more')}><AddIcon fontSize="small" /></IconButton>
                      </Box>
                      <TextField
                        size="small"
                        value={line.price}
                        onChange={(e) => setLine(line.product.id, { price: e.target.value })}
                        inputProps={{ inputMode: 'decimal', 'aria-label': `${t('unitPrice')}, ${line.product.name}` }}
                        sx={{ display: { xs: 'none', sm: 'block' } }}
                      />
                      <Typography fontWeight={600} textAlign="right" gridRow={{ xs: 2, sm: 'auto' }}>
                        {money(Number(line.price || 0) * Number(line.quantity || 0))}
                      </Typography>
                      <IconButton
                        size="small"
                        onClick={() => setLines((prev) => prev.filter((row) => row !== line))}
                        aria-label={`${t('remove')} ${line.product.name}`}
                        sx={{ gridRow: { xs: 1, sm: 'auto' }, gridColumn: { xs: 2, sm: 'auto' }, justifySelf: 'end' }}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  );
                })}
              </Box>
            )}
          </Sheet>
        </Grid>

        <Grid item xs={12} md={5}>
          <Box display="flex" flexDirection="column" gap={2}>
            <TextField
              select
              label={t('company')}
              value={companyId}
              onChange={(e) => pickCompany(e.target.value)}
              SelectProps={{ displayEmpty: true }}
              InputLabelProps={{ shrink: true }}
            >
              <MenuItem value="">{t('noCompany')}</MenuItem>
              {companies.map((row) => (
                <MenuItem key={row.id} value={row.id}>{row.name}{row.discount ? `, ${row.discount}% ${t('off')}` : ''}</MenuItem>
              ))}
            </TextField>
            <TextField
              label={t('customerName')}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              helperText={company ? t('customerNameCompanyHelp') : t('customerNameHelp')}
            />
            <Box display="flex" gap={2} alignItems="center">
              <TextField
                label={t('discount')}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                onBlur={() => setDiscount(String(discountValue))}
                InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                inputProps={{ inputMode: 'decimal' }}
                sx={{ width: 120 }}
              />
              <FormControlLabel
                control={<Switch checked={vatIncluded} onChange={(e) => setVatIncluded(e.target.checked)} />}
                label={`${t('addVat')} ${rate}%`}
              />
            </Box>

            <Box sx={(theme) => ({ borderTop: `1px solid ${theme.palette.book.rule}`, pt: 1.5 })}>
              <SummaryRow label={t('subtotal')} value={money(totals.subtotal)} />
              {discountValue > 0 && <SummaryRow label={`${t('discount')} ${discountValue}%`} value={`−${money(totals.discountAmount)}`} />}
              {vatIncluded && <SummaryRow label={`${t('vat')} ${rate}%`} value={money(totals.vatAmount)} />}
              <Box sx={(theme) => ({ borderTop: `1.5px solid ${theme.palette.book.carbon}`, mt: 1, pt: 1 })}>
                <SummaryRow label={t('total')} value={money(totals.totalAmount)} strong />
              </Box>
            </Box>

            <TextField label={t('notes')} value={notes} onChange={(e) => setNotes(e.target.value)} multiline minRows={2} />
            {error && <Alert severity="error">{error}</Alert>}

            <Box display="flex" flexDirection="column" gap={1}>
              {editing && (
                <Button variant="contained" size="large" disabled={busy || !lines.length} onClick={() => save(status)}>
                  {t('saveChanges')}
                </Button>
              )}
              <Box display="flex" gap={1}>
                <Button
                  variant={editing ? 'outlined' : 'contained'}
                  size="large"
                  disabled={busy || !lines.length}
                  onClick={() => save('paid')}
                  sx={{ flex: 1 }}
                >
                  {editing && status === 'paid' ? t('saveAsPaid') : t('payNow')}
                </Button>
                <Button
                  variant="outlined"
                  size="large"
                  disabled={busy || !lines.length}
                  onClick={() => save('unpaid')}
                  sx={(theme) => ({
                    flex: 1,
                    borderColor: 'transparent',
                    bgcolor: theme.palette.book.canary,
                    color: '#2A1F00',
                    boxShadow: `inset 0 1px 0 rgba(255,255,255,.35), 0 8px 18px -8px ${theme.palette.book.canary}`,
                    '&:hover': { borderColor: 'transparent', bgcolor: '#FFA700' },
                  })}
                >
                  {t('payLater')}
                </Button>
              </Box>
              <Typography variant="body2" color="text.secondary">{t('payLaterHelp')}</Typography>
              <Button color="inherit" onClick={onClose} sx={{ alignSelf: 'flex-start', ml: -1 }}>{editing ? t('closeWithoutSaving') : t('discardBill')}</Button>
            </Box>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
