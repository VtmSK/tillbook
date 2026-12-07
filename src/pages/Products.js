import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCartOutlined';
import MoreIcon from '@mui/icons-material/MoreVert';
import InventoryIcon from '@mui/icons-material/Inventory2Outlined';
import LabelIcon from '@mui/icons-material/LabelOutlined';
import { useSearchParams } from 'react-router-dom';
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  getCategories,
  getProductMovements,
  getProducts,
  moveStock,
  updateCategory,
  updateProduct,
} from '../services/api';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { useBillDialog } from '../contexts/BillDialogContext';
import PageHeader from '../components/PageHeader';
import SearchField from '../components/SearchField';
import EmptyState from '../components/EmptyState';
import { Sheet } from '../components/Paper';
import { StockTag } from '../components/Tags';
import { UNITS, markupFromPrices, priceFromCost, roundMoney } from '../utils/units';

const emptyForm = {
  name: '',
  description: '',
  categoryId: '',
  costPrice: '',
  profitPercent: '25',
  price: '',
  quantity: '',
  unit: 'pcs',
  minQuantity: '',
};

const hideOnMobile = { display: { xs: 'none', md: 'table-cell' } };

export default function Products() {
  const { t, money, qty, date, currencySymbol } = useStore();
  const { isOwner } = useAuth();
  const { openNewBill } = useBillDialog();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'categories' ? 'categories' : 'products';
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(null);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [stock, setStock] = useState(null);
  const [history, setHistory] = useState(null);
  const [categoryForm, setCategoryForm] = useState(null);

  const load = useCallback(async () => {
    try {
      const [productRows, categoryRows] = await Promise.all([getProducts(), getCategories()]);
      setProducts(productRows);
      setCategories(categoryRows);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener('tillbook-bill-saved', load);
    return () => window.removeEventListener('tillbook-bill-saved', load);
  }, [load]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return products.filter((product) => (
      (!needle || product.name.toLowerCase().includes(needle) || (product.categoryName || '').toLowerCase().includes(needle))
      && (!categoryId || String(product.categoryId) === String(categoryId))
    ));
  }, [products, search, categoryId]);

  const usedCategories = categories.filter((category) => products.some((product) => product.categoryId === category.id));

  const setTab = (value) => setParams(value === 'categories' ? { tab: 'categories' } : {}, { replace: true });

  const addToBill = (product) => {
    if (product.quantity > 0) openNewBill({ productId: product.id, productName: product.name });
  };

  // Product form: cost, markup and price move together; change any one and the others follow.
  const openForm = (product = null) => {
    setFormError('');
    setForm(product ? {
      id: product.id,
      name: product.name,
      description: product.description || '',
      categoryId: product.categoryId || '',
      costPrice: product.costPrice ?? '',
      profitPercent: product.profitPercent ?? '',
      price: product.price,
      quantity: product.quantity,
      unit: product.unit,
      minQuantity: product.minQuantity,
      current: product,
    } : { ...emptyForm, categoryId: categoryId || '' });
  };
  const setField = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));
  const setCost = (event) => {
    const costPrice = event.target.value;
    setForm((prev) => ({
      ...prev,
      costPrice,
      price: costPrice === '' || prev.profitPercent === '' ? prev.price : String(priceFromCost(costPrice, prev.profitPercent)),
    }));
  };
  const setMarkup = (event) => {
    const profitPercent = event.target.value;
    setForm((prev) => ({
      ...prev,
      profitPercent,
      price: prev.costPrice === '' ? prev.price : String(priceFromCost(prev.costPrice, profitPercent)),
    }));
  };
  const setPrice = (event) => {
    const price = event.target.value;
    setForm((prev) => ({
      ...prev,
      price,
      profitPercent: prev.costPrice === '' ? prev.profitPercent : String(markupFromPrices(prev.costPrice, price)),
    }));
  };

  const saveProduct = async (event) => {
    event.preventDefault();
    setFormError('');
    const body = {
      name: form.name,
      description: form.description,
      categoryId: form.categoryId || null,
      price: Number(form.price),
      costPrice: form.costPrice === '' ? null : Number(form.costPrice),
      profitPercent: form.profitPercent === '' ? null : Number(form.profitPercent),
      quantity: Number(form.quantity || 0),
      unit: form.unit,
      minQuantity: Number(form.minQuantity || 0),
    };
    try {
      if (form.id) await updateProduct(form.id, body);
      else await createProduct(body);
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const removeProduct = async (product) => {
    if (!window.confirm(t('confirmDeleteProduct'))) return;
    try {
      await deleteProduct(product.id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const openHistory = async (product) => {
    try {
      setHistory({ product, rows: await getProductMovements(product.id) });
    } catch (err) {
      setError(err.message);
    }
  };

  const saveCategory = async (event) => {
    event.preventDefault();
    setFormError('');
    try {
      if (categoryForm.id) await updateCategory(categoryForm.id, categoryForm);
      else await createCategory(categoryForm);
      setCategoryForm(null);
      await load();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const removeCategory = async (category) => {
    if (!window.confirm(t('confirmDeleteCategory'))) return;
    try {
      await deleteCategory(category.id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const menuActions = (product) => [
    { label: t('receiveDelivery'), run: () => setStock({ product, type: 'receive', quantity: '', unitCost: product.costPrice ?? '', note: '' }) },
    { label: t('writeOff'), run: () => setStock({ product, type: 'remove', quantity: '', note: 'Damaged' }) },
    { label: t('countStock'), run: () => setStock({ product, type: 'adjust', quantity: String(product.quantity), note: 'Stock count' }) },
    { label: t('stockHistory'), run: () => openHistory(product) },
    ...(isOwner ? [
      { label: t('edit'), run: () => openForm(product) },
      { label: t('delete'), run: () => removeProduct(product), danger: true },
    ] : []),
  ];

  const preview = form && {
    perUnit: form.costPrice === '' ? null : roundMoney(Number(form.price || 0) - Number(form.costPrice || 0)),
  };

  return (
    <Box>
      <PageHeader title={t('products')} subtitle={tab === 'products' ? t('productsHelp') : t('categoriesHelp')}>
        {isOwner && tab === 'products' && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => openForm()}>{t('addProduct')}</Button>
        )}
        {isOwner && tab === 'categories' && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setFormError(''); setCategoryForm({ name: '', description: '' }); }}>
            {t('addCategory')}
          </Button>
        )}
      </PageHeader>

      <Tabs value={tab} onChange={(_e, value) => setTab(value)} sx={{ mb: 2 }}>
        <Tab value="products" label={t('products')} />
        <Tab value="categories" label={t('categories')} />
      </Tabs>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {tab === 'products' && (
        <>
          <Box maxWidth={420} mb={1.5}>
            <SearchField placeholder={t('searchProducts')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </Box>
          {usedCategories.length > 1 && (
            <Box display="flex" gap={1} mb={2} sx={{ overflowX: 'auto', pb: 0.5 }}>
              {[{ id: '', name: t('allCategories') }, ...usedCategories].map((category) => {
                const activeChip = String(categoryId) === String(category.id);
                return (
                  <Chip
                    key={category.id || 'all'}
                    label={category.name}
                    onClick={() => setCategoryId(category.id)}
                    color={activeChip ? 'primary' : 'default'}
                    variant={activeChip ? 'filled' : 'outlined'}
                    sx={{ fontWeight: 600, flexShrink: 0 }}
                  />
                );
              })}
            </Box>
          )}

          <Sheet sx={{ overflow: 'hidden' }}>
            {loaded && filtered.length === 0 ? (
              <EmptyState
                icon={<InventoryIcon />}
                title={products.length ? t('noMatches') : t('noProducts')}
                body={products.length ? null : (isOwner ? t('noProductsHelp') : t('noProductsStaff'))}
                action={!products.length && isOwner ? <Button variant="contained" startIcon={<AddIcon />} onClick={() => openForm()}>{t('addProduct')}</Button> : null}
              />
            ) : (
              <Box sx={{ overflowX: 'auto' }}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ pl: { xs: 2, sm: 3 } }}>{t('name')}</TableCell>
                      {isOwner && <TableCell align="right" sx={hideOnMobile}>{t('costPrice')}</TableCell>}
                      {isOwner && <TableCell align="right" sx={hideOnMobile}>{t('markup')}</TableCell>}
                      <TableCell align="right">{t('price')}</TableCell>
                      <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{t('inStockHeading')}</TableCell>
                      <TableCell sx={{ width: 96 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filtered.map((product) => (
                      <TableRow key={product.id} hover>
                        <TableCell sx={{ pl: { xs: 2, sm: 3 } }}>
                          <Typography fontWeight={550}>{product.name}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {product.categoryName || t('uncategorized')}, {t('per')} {product.unit}
                          </Typography>
                          <Box sx={{ display: { sm: 'none' }, mt: 0.5 }}><StockTag product={product} /></Box>
                        </TableCell>
                        {isOwner && (
                          <TableCell align="right" sx={{ ...hideOnMobile, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                            {product.costPrice == null ? '—' : money(product.costPrice)}
                          </TableCell>
                        )}
                        {isOwner && (
                          <TableCell align="right" sx={(th) => ({ ...hideOnMobile, whiteSpace: 'nowrap', color: product.profitPercent < 0 ? th.palette.book.stamp : 'text.secondary' })}>
                            {product.profitPercent == null ? '—' : `${product.profitPercent}%`}
                          </TableCell>
                        )}
                        <TableCell align="right" sx={{ fontWeight: 650, whiteSpace: 'nowrap' }}>{money(product.price)}</TableCell>
                        <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}><StockTag product={product} /></TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap', pr: { xs: 1, sm: 2 } }}>
                          <Tooltip title={t('addToBill')}>
                            <span>
                              <IconButton
                                onClick={() => addToBill(product)}
                                disabled={product.quantity <= 0}
                                aria-label={`${t('addToBill')}: ${product.name}`}
                                color="primary"
                              >
                                <AddShoppingCartIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <IconButton onClick={(event) => setMenu({ anchor: event.currentTarget, product })} aria-label={`${t('moreActions')}: ${product.name}`}>
                            <MoreIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Sheet>
        </>
      )}

      {tab === 'categories' && (
        <Sheet sx={{ overflow: 'hidden' }}>
          {loaded && categories.length === 0 ? (
            <EmptyState icon={<LabelIcon />} title={t('noCategories')} body={t('noCategoriesHelp')} />
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ pl: { xs: 2, sm: 3 } }}>{t('name')}</TableCell>
                  <TableCell sx={hideOnMobile}>{t('description')}</TableCell>
                  <TableCell align="right">{t('products')}</TableCell>
                  {isOwner && <TableCell sx={{ width: 120 }} />}
                </TableRow>
              </TableHead>
              <TableBody>
                {categories.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell sx={{ pl: { xs: 2, sm: 3 }, fontWeight: 550 }}>{category.name}</TableCell>
                    <TableCell sx={{ ...hideOnMobile, color: 'text.secondary' }}>{category.description}</TableCell>
                    <TableCell align="right">{products.filter((product) => product.categoryId === category.id).length}</TableCell>
                    {isOwner && (
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap', pr: 2 }}>
                        <Button size="small" onClick={() => { setFormError(''); setCategoryForm({ ...category }); }}>{t('edit')}</Button>
                        <Button size="small" color="error" onClick={() => removeCategory(category)}>{t('delete')}</Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Sheet>
      )}

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}>
        {menu && menuActions(menu.product).map((action) => (
          <MenuItem
            key={action.label}
            onClick={() => { setMenu(null); action.run(); }}
            sx={action.danger ? (th) => ({ color: th.palette.book.stamp }) : null}
          >
            {action.label}
          </MenuItem>
        ))}
      </Menu>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="sm" fullScreen={phone}>
        {form && (
          <Box component="form" onSubmit={saveProduct}>
            <DialogTitle>{form.id ? t('editProduct') : t('addProduct')}</DialogTitle>
            <DialogContent>
              {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
              <Grid container spacing={2} sx={{ pt: 1 }}>
                <Grid item xs={12}>
                  <TextField label={t('name')} value={form.name} onChange={setField('name')} required autoFocus fullWidth />
                </Grid>
                <Grid item xs={12} sm={7}>
                  <TextField select label={t('category')} value={form.categoryId} onChange={setField('categoryId')} fullWidth SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
                    <MenuItem value="">{t('uncategorized')}</MenuItem>
                    {categories.map((category) => <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={5}>
                  <TextField select label={t('soldPer')} value={form.unit} onChange={setField('unit')} fullWidth>
                    {UNITS.map((unit) => <MenuItem key={unit} value={unit}>{unit}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    label={t('costPrice')}
                    value={form.costPrice}
                    onChange={setCost}
                    fullWidth
                    inputProps={{ inputMode: 'decimal' }}
                    InputProps={{ startAdornment: <InputAdornment position="start">{currencySymbol}</InputAdornment> }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    label={t('markup')}
                    value={form.profitPercent}
                    onChange={setMarkup}
                    fullWidth
                    inputProps={{ inputMode: 'decimal' }}
                    InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    label={t('sellingPrice')}
                    value={form.price}
                    onChange={setPrice}
                    required
                    fullWidth
                    inputProps={{ inputMode: 'decimal' }}
                    InputProps={{ startAdornment: <InputAdornment position="start">{currencySymbol}</InputAdornment> }}
                  />
                </Grid>
                {preview.perUnit != null && (
                  <Grid item xs={12}>
                    <Typography variant="body2" color="text.secondary">
                      {t('profitPerUnit')}: <Box component="span" fontWeight={650} color="text.primary">{money(preview.perUnit)}</Box>
                    </Typography>
                  </Grid>
                )}
                <Grid item xs={12} sm={6}>
                  {form.id ? (
                    <TextField label={t('inStockHeading')} value={`${qty(form.current.quantity)} ${form.current.unit}`} helperText={t('stockChangeHelp')} disabled fullWidth />
                  ) : (
                    <TextField label={t('openingStock')} value={form.quantity} onChange={setField('quantity')} inputProps={{ inputMode: 'decimal' }} fullWidth />
                  )}
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label={t('minQuantity')} value={form.minQuantity} onChange={setField('minQuantity')} helperText={t('minQuantityHelp')} inputProps={{ inputMode: 'decimal' }} fullWidth />
                </Grid>
                <Grid item xs={12}>
                  <TextField label={t('description')} value={form.description} onChange={setField('description')} multiline minRows={2} fullWidth />
                </Grid>
              </Grid>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setForm(null)} color="inherit">{t('cancel')}</Button>
              <Button type="submit" variant="contained">{t('save')}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>

      <StockDialog stock={stock} setStock={setStock} phone={phone} onSaved={load} />

      <Dialog open={Boolean(history)} onClose={() => setHistory(null)} fullWidth maxWidth="sm" fullScreen={phone}>
        <DialogTitle>{history?.product.name}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={1}>{t('stockHistoryHelp')}</Typography>
          {history?.rows.length === 0 && <Typography>{t('noMovements')}</Typography>}
          {history?.rows.map((row) => (
            <Box key={row.id} display="flex" justifyContent="space-between" gap={2} py={1.25} sx={(th) => ({ borderTop: `1px solid ${th.palette.book.rule}` })}>
              <Box minWidth={0}>
                <Typography fontWeight={550}>{t(`movement_${row.type}`)}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {date(row.created_at)}
                  {row.note ? `, ${row.note}` : ''}
                  {isOwner && row.unit_cost != null && row.type === 'receive' ? `, ${money(row.unit_cost)} ${t('each')}` : ''}
                </Typography>
              </Box>
              <Typography fontWeight={650} sx={(th) => ({ whiteSpace: 'nowrap', color: row.quantity < 0 ? th.palette.book.stamp : th.palette.book.ballpoint })}>
                {row.quantity > 0 ? '+' : '−'}{qty(Math.abs(row.quantity))} {history.product.unit}
              </Typography>
            </Box>
          ))}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setHistory(null)}>{t('close')}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(categoryForm)} onClose={() => setCategoryForm(null)} fullWidth maxWidth="xs">
        {categoryForm && (
          <Box component="form" onSubmit={saveCategory}>
            <DialogTitle>{categoryForm.id ? t('editCategory') : t('addCategory')}</DialogTitle>
            <DialogContent>
              {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
              <Box display="flex" flexDirection="column" gap={2} pt={1}>
                <TextField label={t('name')} value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} required autoFocus />
                <TextField label={t('description')} value={categoryForm.description} onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })} />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setCategoryForm(null)} color="inherit">{t('cancel')}</Button>
              <Button type="submit" variant="contained">{t('save')}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}

const REASONS = ['Damaged', 'Expired', 'Returned to supplier', 'Used in the shop', 'Stock count', 'Other'];

// Receive a delivery, write something off, or set the count after counting the shelf.
function StockDialog({ stock, setStock, phone, onSaved }) {
  const { t, qty, currencySymbol } = useStore();
  const { isOwner } = useAuth();
  const [error, setError] = useState('');
  useEffect(() => setError(''), [stock?.product?.id, stock?.type]);
  if (!stock) return null;

  const current = Number(stock.product.quantity);
  const amount = Number(stock.quantity);
  let next = current;
  if (stock.type === 'receive') next = current + Math.abs(amount || 0);
  if (stock.type === 'remove') next = current - Math.abs(amount || 0);
  if (stock.type === 'adjust' && stock.quantity !== '' && Number.isFinite(amount)) next = amount;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    const body = { type: stock.type, note: stock.note };
    if (stock.type === 'adjust') {
      body.quantity = roundMoney(amount - current);
      if (!body.quantity) return setStock(null);
    } else {
      body.quantity = amount;
    }
    if (stock.type === 'receive' && isOwner && stock.unitCost !== '') body.unitCost = Number(stock.unitCost);
    try {
      await moveStock(stock.product.id, body);
      setStock(null);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  };

  const titles = { receive: t('receiveDelivery'), remove: t('writeOff'), adjust: t('countStock') };
  const set = (key) => (event) => setStock({ ...stock, [key]: event.target.value });

  return (
    <Dialog open onClose={() => setStock(null)} fullWidth maxWidth="xs" fullScreen={phone}>
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{titles[stock.type]}</DialogTitle>
        <DialogContent>
          <Typography fontWeight={550}>{stock.product.name}</Typography>
          <Typography variant="body2" color="text.secondary" mb={2}>
            {t('nowInStock')}: {qty(current)} {stock.product.unit}
          </Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Box display="flex" flexDirection="column" gap={2}>
            <TextField
              label={stock.type === 'adjust' ? t('countedQuantity') : t('quantity')}
              value={stock.quantity}
              onChange={set('quantity')}
              autoFocus
              required
              inputProps={{ inputMode: 'decimal' }}
              InputProps={{ endAdornment: <InputAdornment position="end">{stock.product.unit}</InputAdornment> }}
            />
            {stock.type === 'receive' && isOwner && (
              <TextField
                label={t('unitCost')}
                value={stock.unitCost}
                onChange={set('unitCost')}
                helperText={t('unitCostHelp')}
                inputProps={{ inputMode: 'decimal' }}
                InputProps={{ startAdornment: <InputAdornment position="start">{currencySymbol}</InputAdornment> }}
              />
            )}
            {stock.type === 'receive' ? (
              <TextField label={t('note')} value={stock.note} onChange={set('note')} placeholder={t('supplierPlaceholder')} />
            ) : (
              <TextField select label={t('reason')} value={stock.note} onChange={set('note')}>
                {REASONS.map((reason) => <MenuItem key={reason} value={reason}>{reason}</MenuItem>)}
              </TextField>
            )}
            <Typography>
              {t('afterThis')}: <Box component="span" fontWeight={700}>{qty(roundMoney(next))} {stock.product.unit}</Box>
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setStock(null)} color="inherit">{t('cancel')}</Button>
          <Button type="submit" variant="contained" disabled={next < 0}>{t('save')}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
