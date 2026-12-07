import React, { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { t } from '../strings';
import { Slip } from './Paper';
import Logo from './Logo';

function Desk({ children }) {
  return (
    <Box
      minHeight="100vh"
      display="flex"
      alignItems="center"
      justifyContent="center"
      px={2}
      py={4}
      
    >
      <Box width="100%" maxWidth={420}>{children}</Box>
    </Box>
  );
}

function SetupForm() {
  const { setup } = useAuth();
  const [form, setForm] = useState({ storeName: '', displayName: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await setup(form);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Box component="form" onSubmit={submit} display="flex" flexDirection="column" gap={2}>
      <TextField label={t('storeName')} value={form.storeName} onChange={set('storeName')} autoFocus />
      <TextField label={t('yourName')} value={form.displayName} onChange={set('displayName')} required />
      <TextField
        type="password"
        label={t('password')}
        value={form.password}
        onChange={set('password')}
        helperText={t('passwordRule')}
        autoComplete="new-password"
        required
      />
      {error && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" size="large" disabled={busy || !form.displayName || form.password.length < 8}>
        {t('setupButton')}
      </Button>
    </Box>
  );
}

function LoginForm({ users }) {
  const { login } = useAuth();
  const [userId, setUserId] = useState(users.length === 1 ? users[0].id : null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef(null);

  useEffect(() => {
    setPassword('');
    setError('');
    if (userId) passwordRef.current?.focus();
  }, [userId]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(userId, password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Box>
      <Box display="flex" flexWrap="wrap" gap={1} mb={2.5} role="radiogroup" aria-label={t('whoIsThis')}>
        {users.map((account) => {
          const selected = account.id === userId;
          return (
            <Button
              key={account.id}
              role="radio"
              aria-checked={selected}
              variant={selected ? 'contained' : 'outlined'}
              onClick={() => setUserId(account.id)}
              sx={{ minWidth: 96 }}
            >
              {account.displayName}
            </Button>
          );
        })}
      </Box>
      <Box component="form" onSubmit={submit} display="flex" flexDirection="column" gap={2}>
        <TextField
          type="password"
          label={t('password')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          disabled={!userId}
          inputRef={passwordRef}
          fullWidth
        />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy || !userId || !password}>
          {t('login')}
        </Button>
      </Box>
    </Box>
  );
}

export default function AuthGate({ children }) {
  const { loading, error, user, users, setupComplete, refresh } = useAuth();

  if (loading) {
    return (
      <Box minHeight="100vh" display="flex" alignItems="center" justifyContent="center" >
        <CircularProgress />
      </Box>
    );
  }

  if (user) return children;

  return (
    <Desk>
      <Slip sx={{ p: { xs: 3, sm: 4 } }}>
        <Logo size={36} fontSize="1.5rem" />
        <Typography variant="h5" component="h1" mt={4}>
          {setupComplete ? t('loginTitle') : t('setupTitle')}
        </Typography>
        <Typography color="text.secondary" variant="body2" sx={{ mt: 0.75, mb: 3 }}>
          {setupComplete ? t('loginBody') : t('setupBody')}
        </Typography>
        {error ? (
          <Box>
            <Alert severity="error" sx={{ mb: 2 }}>{t('serverUnreachable')} ({error})</Alert>
            <Button variant="outlined" onClick={refresh}>{t('tryAgain')}</Button>
          </Box>
        ) : setupComplete ? <LoginForm users={users} /> : <SetupForm />}
      </Slip>
      <Typography variant="body2" color="text.secondary" textAlign="center" mt={3}>
        {t('tagline')}
      </Typography>
    </Desk>
  );
}
