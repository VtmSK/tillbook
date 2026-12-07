import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Grid,
  InputAdornment,
  MenuItem,
  Snackbar,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import LogoutIcon from '@mui/icons-material/Logout';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import {
  changePassword,
  createUser,
  deleteUser,
  downloadBackup,
  getUsers,
  resetUserPassword,
} from '../services/api';
import api from '../services/api';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { useColorMode } from '../contexts/ColorModeContext';
import PageHeader from '../components/PageHeader';
import { Sheet } from '../components/Paper';

const LOCALES = [
  ['en-GB', 'English (UK)'],
  ['en-US', 'English (US)'],
  ['en-IE', 'English (Ireland)'],
  ['en-AU', 'English (Australia)'],
  ['de-DE', 'German'],
  ['fr-FR', 'French'],
  ['es-ES', 'Spanish'],
  ['it-IT', 'Italian'],
  ['nl-NL', 'Dutch'],
  ['pl-PL', 'Polish'],
  ['pt-PT', 'Portuguese'],
  ['pt-BR', 'Portuguese (Brazil)'],
  ['sv-SE', 'Swedish'],
  ['ro-RO', 'Romanian'],
  ['bg-BG', 'Bulgarian'],
  ['el-GR', 'Greek'],
  ['tr-TR', 'Turkish'],
];

const TIME_ZONES = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];

function Section({ title, help, children }) {
  return (
    <Box
      component="section"
      sx={(theme) => ({ px: { xs: 2.5, sm: 4 }, py: { xs: 3, sm: 4 }, '& + &': { borderTop: `1px solid ${theme.palette.book.rule}` } })}
    >
      <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
          <Typography variant="h6" component="h2">{title}</Typography>
          {help && <Typography variant="body2" color="text.secondary" mt={0.5}>{help}</Typography>}
        </Grid>
        <Grid item xs={12} md={8}>{children}</Grid>
      </Grid>
    </Box>
  );
}

function Accounts({ me, onToast, onError }) {
  const { t } = useStore();
  const [users, setUsers] = useState([]);
  const [draft, setDraft] = useState({ displayName: '', role: 'staff', password: '' });
  const [resets, setResets] = useState({});

  const load = useCallback(() => getUsers().then(setUsers).catch((err) => onError(err.message)), [onError]);
  useEffect(() => { load(); }, [load]);

  const add = async (event) => {
    event.preventDefault();
    onError('');
    try {
      await createUser(draft);
      setDraft({ displayName: '', role: 'staff', password: '' });
      onToast(t('accountAdded'));
      load();
    } catch (err) {
      onError(err.message);
    }
  };

  const reset = async (user) => {
    onError('');
    try {
      await resetUserPassword(user.id, resets[user.id]);
      setResets((prev) => ({ ...prev, [user.id]: '' }));
      onToast(t('passwordChanged'));
    } catch (err) {
      onError(err.message);
    }
  };

  const remove = async (user) => {
    if (!window.confirm(`${t('confirmRemoveAccount')} ${user.displayName}?`)) return;
    try {
      await deleteUser(user.id);
      load();
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <Box>
      {users.map((user) => (
        <Box
          key={user.id}
          display="flex"
          flexWrap="wrap"
          alignItems="center"
          gap={1.5}
          py={1.5}
          sx={(theme) => ({ borderBottom: `1px solid ${theme.palette.book.rule}` })}
        >
          <Box flex="1 1 160px" minWidth={0}>
            <Typography fontWeight={600}>{user.displayName}{user.id === me.id ? ` (${t('you')})` : ''}</Typography>
            <Typography variant="body2" color="text.secondary">{t(`role_${user.role}`)}</Typography>
          </Box>
          {user.id !== me.id && (
            <>
              <TextField
                size="small"
                type="password"
                autoComplete="new-password"
                label={t('newPassword')}
                value={resets[user.id] || ''}
                onChange={(e) => setResets((prev) => ({ ...prev, [user.id]: e.target.value }))}
                sx={{ width: 180 }}
              />
              <Button variant="outlined" size="small" disabled={(resets[user.id] || '').length < 8} onClick={() => reset(user)}>{t('setPassword')}</Button>
              <Button color="error" size="small" onClick={() => remove(user)}>{t('remove')}</Button>
            </>
          )}
        </Box>
      ))}
      <Box component="form" onSubmit={add} mt={3}>
        <Typography fontWeight={600} mb={1.5}>{t('addAccount')}</Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={5}>
            <TextField label={t('name')} value={draft.displayName} onChange={(e) => setDraft({ ...draft, displayName: e.target.value })} fullWidth required />
          </Grid>
          <Grid item xs={12} sm={3}>
            <TextField select label={t('role')} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} fullWidth>
              <MenuItem value="staff">{t('role_staff')}</MenuItem>
              <MenuItem value="owner">{t('role_owner')}</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField type="password" autoComplete="new-password" label={t('password')} value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} helperText={t('passwordRule')} fullWidth required />
          </Grid>
          <Grid item xs={12}>
            <Button type="submit" variant="contained" disabled={!draft.displayName || draft.password.length < 8}>{t('addAccount')}</Button>
          </Grid>
        </Grid>
      </Box>
    </Box>
  );
}

export default function Settings() {
  const { t, settings, saveSettings, money } = useStore();
  const { user, isOwner, logout } = useAuth();
  const { mode, toggle } = useColorMode();
  const [form, setForm] = useState(settings);
  const [info, setInfo] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const desktop = window.tillbookDesktop;

  useEffect(() => setForm(settings), [settings]);

  useEffect(() => {
    api.get('/info').then((response) => setInfo(response.data)).catch(() => {});
    if (desktop) desktop.getConfig().then((config) => setRemoteUrl(config.serverUrl || ''));
  }, [desktop]);

  const field = (key, props = {}) => (
    <TextField label={t(key)} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} fullWidth {...props} />
  );

  const save = async (keys) => {
    setError('');
    try {
      await saveSettings(Object.fromEntries(keys.map((key) => [key, form[key]])));
      setToast(t('settingsSaved'));
    } catch (err) {
      setError(err.message);
    }
  };

  let preview = '';
  try {
    preview = new Intl.NumberFormat(form.locale, { style: 'currency', currency: String(form.currency).toUpperCase() }).format(1234.5);
  } catch (_error) {
    preview = money(1234.5);
  }

  return (
    <Box maxWidth={1000}>
      <PageHeader title={t('settings')} />
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      <Sheet>
        <Section title={t('yourAccount')} help={`${user.displayName}, ${t(`role_${user.role}`).toLowerCase()}`}>
          <Box
            component="form"
            display="flex"
            flexDirection="column"
            gap={2}
            maxWidth={420}
            onSubmit={async (event) => {
              event.preventDefault();
              setError('');
              try {
                await changePassword(currentPassword, password);
                setToast(t('passwordChanged'));
                setCurrentPassword('');
                setPassword('');
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            <TextField type="password" autoComplete="current-password" label={t('currentPassword')} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            <TextField type="password" autoComplete="new-password" label={t('newPassword')} helperText={t('passwordRule')} value={password} onChange={(e) => setPassword(e.target.value)} />
            <Box><Button type="submit" variant="contained" disabled={!currentPassword || password.length < 8}>{t('changePassword')}</Button></Box>
          </Box>
        </Section>

        {isOwner && (
          <Section title={t('storeProfile')} help={t('storeProfileHelp')}>
            <Grid container spacing={2}>
              <Grid item xs={12}>{field('storeName')}</Grid>
              <Grid item xs={12}>{field('storeAddress', { label: t('address') })}</Grid>
              <Grid item xs={12} sm={6}>{field('storePhone', { label: t('phone') })}</Grid>
              <Grid item xs={12} sm={6}>{field('storeEmail', { label: t('email') })}</Grid>
              <Grid item xs={12} sm={6}>{field('storeVatNumber', { label: t('vatNumber') })}</Grid>
              <Grid item xs={12}>{field('invoiceFooter', { multiline: true })}</Grid>
              <Grid item xs={12}>
                <Button variant="contained" onClick={() => save(['storeName', 'storeAddress', 'storePhone', 'storeEmail', 'storeVatNumber', 'invoiceFooter'])}>
                  {t('save')}
                </Button>
              </Grid>
            </Grid>
          </Section>
        )}

        {isOwner && (
          <Section title={t('moneyAndTax')} help={t('vatRateHelp')}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                {field('currency', { helperText: t('currencyHelp'), inputProps: { maxLength: 3, style: { textTransform: 'uppercase' } } })}
              </Grid>
              <Grid item xs={12} sm={4}>
                {field('locale', {
                  select: true,
                  helperText: preview,
                  children: LOCALES.map(([code, label]) => <MenuItem key={code} value={code}>{label}</MenuItem>),
                })}
              </Grid>
              <Grid item xs={12} sm={4}>
                {field('vatRate', {
                  inputProps: { inputMode: 'decimal' },
                  InputProps: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
                })}
              </Grid>
              <Grid item xs={12} sm={8}>
                {field('timeZone', {
                  select: TIME_ZONES.length > 0,
                  helperText: t('timeZoneHelp'),
                  SelectProps: { MenuProps: { PaperProps: { sx: { maxHeight: 360 } } } },
                  children: TIME_ZONES.length ? TIME_ZONES.map((zone) => <MenuItem key={zone} value={zone}>{zone.replace(/_/g, ' ')}</MenuItem>) : undefined,
                })}
              </Grid>
              <Grid item xs={12}>
                <Button variant="contained" onClick={() => save(['currency', 'locale', 'vatRate', 'timeZone'])}>{t('save')}</Button>
              </Grid>
            </Grid>
          </Section>
        )}

        {isOwner && (
          <Section title={t('accounts')} help={t('accountsHelp')}>
            <Accounts me={user} onToast={setToast} onError={setError} />
          </Section>
        )}

        <Section title={t('appearance')}>
          <Box display="flex" alignItems="center" justifyContent="space-between" maxWidth={420}>
            <Typography>{t('darkMode')}</Typography>
            <Switch checked={mode === 'dark'} onChange={toggle} inputProps={{ 'aria-label': t('darkMode') }} />
          </Box>
        </Section>

        {(info?.localUrl || desktop) && (
          <Section title={t('accessUrls')} help={t('accessUrlsHelp')}>
            {info?.localUrl && (
              <Box display="flex" flexDirection="column" gap={1.5}>
                <Box>
                  <Typography variant="body2" color="text.secondary">{t('localUrl')}</Typography>
                  <Typography fontWeight={550}>{info.localUrl}</Typography>
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">{t('lanUrls')}</Typography>
                  {info.lanUrls.length === 0 && <Typography color="text.secondary">{t('noNetwork')}</Typography>}
                  {info.lanUrls.map((url) => <Typography key={url} fontWeight={550}>{url}</Typography>)}
                </Box>
              </Box>
            )}
            {desktop && (
              <Box mt={3} display="flex" gap={1} alignItems="flex-start" flexDirection={{ xs: 'column', sm: 'row' }}>
                <TextField
                  fullWidth
                  size="small"
                  label={t('remoteUrl')}
                  helperText={t('remoteUrlHelp')}
                  placeholder="https://"
                  value={remoteUrl}
                  onChange={(e) => setRemoteUrl(e.target.value)}
                />
                <Button
                  variant="outlined"
                  sx={{ flexShrink: 0 }}
                  onClick={async () => {
                    await desktop.setServerUrl(remoteUrl);
                    setToast(t('remoteUrlSaved'));
                  }}
                >
                  {t('saveRemoteUrl')}
                </Button>
              </Box>
            )}
          </Section>
        )}

        {isOwner && (
          <Section title={t('backup')} help={t('backupHelp')}>
            <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => downloadBackup().catch((err) => setError(err.message))}>
              {t('downloadBackup')}
            </Button>
          </Section>
        )}
      </Sheet>

      <Box mt={3}>
        <Button color="error" startIcon={<LogoutIcon />} onClick={logout}>{t('logout')}</Button>
      </Box>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={3000}
        onClose={() => setToast('')}
        message={toast}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 88, md: 24 } }}
      />
    </Box>
  );
}
