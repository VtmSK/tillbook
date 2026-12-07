import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { visuallyHidden } from '@mui/utils';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import EditIcon from '@mui/icons-material/EditOutlined';
import BusinessIcon from '@mui/icons-material/BusinessOutlined';
import { createCompany, deleteCompany, getCompanies, updateCompany } from '../services/api';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import SearchField from '../components/SearchField';
import EmptyState from '../components/EmptyState';
import { Sheet } from '../components/Paper';

const empty = {
  name: '',
  vatNumber: '',
  address: '',
  city: '',
  contactPerson: '',
  phone: '',
  email: '',
  discount: 0,
};

const hideOnMobile = { display: { xs: 'none', md: 'table-cell' } };

export default function Companies() {
  const { t } = useStore();
  const { isOwner } = useAuth();
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [loaded, setLoaded] = useState(false);

  const load = async () => {
    try {
      setRows(await getCompanies());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(
    () => rows.filter((row) => `${row.name} ${row.city} ${row.contactPerson}`.toLowerCase().includes(search.toLowerCase())),
    [rows, search]
  );

  const openForm = (row = null) => {
    setEditing(row);
    setForm(row ? { ...empty, ...row } : empty);
    setFormError('');
    setOpen(true);
  };

  const submit = async (event) => {
    event?.preventDefault();
    setFormError('');
    try {
      if (editing) await updateCompany(editing.id, form);
      else await createCompany(form);
      setOpen(false);
      load();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(t('confirmDeleteCompany'))) return;
    try {
      await deleteCompany(row.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const field = (key, props = {}) => (
    <TextField
      label={t(key)}
      value={form[key] || ''}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      fullWidth
      {...props}
    />
  );

  return (
    <Box>
      <PageHeader title={t('companies')} subtitle={t('noCompaniesHelp')}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => openForm()}>
          {t('addCompany')}
        </Button>
      </PageHeader>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <SearchField placeholder={t('searchCompanies')} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 2 }} />
      <Sheet sx={{ overflowX: 'auto' }}>
        {loaded && filtered.length === 0 ? (
          <EmptyState
            icon={<BusinessIcon />}
            title={rows.length ? t('noMatches') : t('noCompanies')}
            action={!rows.length && <Button variant="outlined" startIcon={<AddIcon />} onClick={() => openForm()}>{t('addCompany')}</Button>}
          />
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableCell sx={{ pl: 3 }}>{t('name')}</TableCell>
                <TableCell sx={hideOnMobile}>{t('contactPerson')}</TableCell>
                <TableCell sx={hideOnMobile}>{t('phone')}</TableCell>
                <TableCell align="right">{t('discount')}</TableCell>
                <TableCell align="right" width={104} sx={{ pr: 2 }}><Box component="span" sx={visuallyHidden}>{t('actions')}</Box></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map((row) => (
                <TableRow sx={{ '&:last-child td': { borderBottom: 0 } }} key={row.id} hover>
                  <TableCell sx={{ pl: 3 }}>
                    <Typography fontWeight={550}>{row.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {[row.city, row.vatNumber].filter(Boolean).join(', ')}
                    </Typography>
                  </TableCell>
                  <TableCell sx={hideOnMobile}>{row.contactPerson}</TableCell>
                  <TableCell sx={hideOnMobile}>{row.phone}</TableCell>
                  <TableCell align="right">
                    {row.discount > 0 ? <Typography fontWeight={600} color="primary">{row.discount}%</Typography> : <Typography color="text.secondary">0%</Typography>}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', pr: 2 }}>
                    <Tooltip title={t('edit')}>
                      <IconButton size="small" onClick={() => openForm(row)} aria-label={t('edit')}><EditIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    {isOwner && (
                      <Tooltip title={t('delete')}>
                        <IconButton size="small" onClick={() => remove(row)} aria-label={t('delete')}><DeleteIcon fontSize="small" /></IconButton>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Sheet>

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={submit}>
          <DialogTitle>{editing ? t('editCompany') : t('addCompany')}</DialogTitle>
          <DialogContent>
            {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
            <Grid container spacing={2} sx={{ pt: 1 }}>
              <Grid item xs={12} sm={8}>{field('name', { required: true, autoFocus: true })}</Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label={t('discount')}
                  type="number"
                  fullWidth
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value === '' ? '' : Number(e.target.value) })}
                  inputProps={{ min: 0, max: 100, step: 'any' }}
                  disabled={!isOwner}
                  helperText={isOwner ? null : t('ownerSetsDiscount')}
                  InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={12} sm={6}>{field('vatNumber')}</Grid>
              <Grid item xs={12} sm={6}>{field('contactPerson')}</Grid>
              <Grid item xs={12} sm={8}>{field('address')}</Grid>
              <Grid item xs={12} sm={4}>{field('city')}</Grid>
              <Grid item xs={12} sm={6}>{field('phone', { type: 'tel' })}</Grid>
              <Grid item xs={12} sm={6}>{field('email', { type: 'email' })}</Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setOpen(false)} color="inherit">{t('cancel')}</Button>
            <Button type="submit" variant="contained">{t('save')}</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
