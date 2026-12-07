const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const auth = require('./auth');
const { lanAddresses } = require('./lan');
const { getSettings, updateSettings } = require('./settings');
const { UNITS } = require('./units');
const { buildStats, staffView } = require('./stats');
const { corsOrigin, tooManyLogins, clearLoginHits, securityHeaders } = require('./security');
const productsRouter = require('./routes/products');
const ordersRouter = require('./routes/orders');
const companiesRouter = require('./routes/companies');
const categoriesRouter = require('./routes/categories');

const app = express();
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

// Behind a hosting proxy (Vercel, a reverse proxy) the client address comes from X-Forwarded-For.
// Only trust that header when we know a proxy sets it, or the login limit could be dodged.
if (process.env.VERCEL || process.env.TILLBOOK_TRUST_PROXY) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '256kb' }));
app.use(auth.authMiddleware);

const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'Tillbook' });
});

app.get('/api/auth/status', handle(async (req, res) => {
  const users = await auth.listUsers();
  const row = await auth.sessionUser(req.token);
  res.json({
    setupComplete: users.length > 0,
    authenticated: Boolean(row),
    user: auth.mapUser(row),
    users: users.map(auth.publicAccount),
  });
}));

// First run only: creates the owner account and signs them in.
app.post('/api/auth/setup', handle(async (req, res) => {
  if ((await auth.countUsers()) > 0) return res.status(400).json({ error: 'Tillbook is already set up' });
  const { user, error } = await auth.createUser({ ...req.body, role: 'owner' });
  if (error) return res.status(400).json({ error });
  if (req.body.storeName) await updateSettings({ storeName: req.body.storeName });
  const session = await auth.createSession(user.id);
  res.status(201).json({ ...session, user });
}));

app.post('/api/auth/login', handle(async (req, res) => {
  if (await tooManyLogins(req)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }
  const user = await auth.findUser(req.body.userId);
  if (!auth.verifyPassword(String(req.body.password || ''), user ? user.password_hash : null)) {
    return res.status(401).json({ error: 'Wrong password' });
  }
  await clearLoginHits(req);
  await auth.pruneSessions();
  const session = await auth.createSession(user.id);
  res.json({ ...session, user: auth.mapUser(user) });
}));

app.post('/api/auth/logout', handle(async (req, res) => {
  await auth.destroySession(req.token);
  res.json({ success: true });
}));

app.use('/api', auth.requireAuth);

app.get('/api/auth/me', (req, res) => res.json(req.user));

app.post('/api/auth/password', handle(async (req, res) => {
  const row = await auth.findUser(req.user.id);
  if (!auth.verifyPassword(String(req.body.currentPassword || ''), row.password_hash)) {
    return res.status(401).json({ error: 'Current password is wrong' });
  }
  const problem = auth.passwordProblem(req.body.password);
  if (problem) return res.status(400).json({ error: problem });
  await auth.setUserPassword(req.user.id, req.body.password);
  await auth.destroySessionsForUser(req.user.id, req.token);
  res.json({ success: true });
}));

// Addresses other devices on the same network can use. Not meaningful on a hosted server.
app.get('/api/info', (req, res) => {
  const hosted = Boolean(process.env.VERCEL);
  const port = req.socket.localPort;
  res.json({
    name: 'Tillbook',
    engine: db.engine,
    localUrl: hosted ? null : `http://127.0.0.1:${port}`,
    lanUrls: hosted ? [] : lanAddresses(port),
  });
});

app.get('/api/settings', handle(async (_req, res) => {
  res.json(await getSettings());
}));

app.put('/api/settings', auth.requireOwner, handle(async (req, res) => {
  const { settings, error } = await updateSettings(req.body);
  if (error) return res.status(400).json({ error });
  res.json(settings);
}));

// Accounts (owner only)
app.get('/api/users', auth.requireOwner, handle(async (_req, res) => {
  res.json(await auth.listUsers());
}));

app.post('/api/users', auth.requireOwner, handle(async (req, res) => {
  const { user, error } = await auth.createUser(req.body);
  if (error) return res.status(400).json({ error });
  res.status(201).json(user);
}));

app.post('/api/users/:id/password', auth.requireOwner, handle(async (req, res) => {
  const user = await auth.findUser(req.params.id);
  if (!user) return res.status(404).json({ error: 'Account not found' });
  const problem = auth.passwordProblem(req.body.password);
  if (problem) return res.status(400).json({ error: problem });
  await auth.setUserPassword(user.id, req.body.password);
  await auth.destroySessionsForUser(user.id, req.user.id === user.id ? req.token : null);
  res.json({ success: true });
}));

app.delete('/api/users/:id', auth.requireOwner, handle(async (req, res) => {
  const user = await auth.findUser(req.params.id);
  if (!user) return res.status(404).json({ error: 'Account not found' });
  if (user.id === req.user.id) return res.status(400).json({ error: 'You cannot remove your own account' });
  await db.withTransaction(async () => {
    await auth.destroySessionsForUser(user.id);
    await db.run('DELETE FROM users WHERE id = ?', [user.id]);
  });
  res.json({ success: true });
}));

app.get('/api/backup', auth.requireOwner, handle(async (_req, res) => {
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', `attachment; filename="tillbook-backup-${stamp}.json"`);
  res.json({
    app: 'Tillbook',
    exportedAt: new Date().toISOString(),
    settings: await getSettings(),
    categories: await db.all('SELECT * FROM categories ORDER BY id'),
    companies: await db.all('SELECT * FROM companies ORDER BY id'),
    products: await db.all('SELECT * FROM products ORDER BY id'),
    orders: await db.all('SELECT * FROM orders ORDER BY id'),
    orderItems: await db.all('SELECT * FROM order_items ORDER BY id'),
    stockMovements: await db.all('SELECT * FROM stock_movements ORDER BY id'),
    users: await db.all('SELECT id, username, display_name, role FROM users ORDER BY id'),
  });
}));

app.get('/api/units', (_req, res) => res.json(UNITS));

app.get('/api/dashboard', handle(async (req, res) => {
  const stats = await buildStats();
  res.json(auth.isOwner(req) ? { role: 'owner', ...stats } : staffView(stats));
}));

app.use('/api/products', productsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/companies', companiesRouter);
app.use('/api/categories', categoriesRouter);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

const buildDir = path.join(__dirname, '..', 'build');
const indexFile = path.join(buildDir, 'index.html');
if (fs.existsSync(indexFile)) {
  app.use(express.static(buildDir));
  app.get('*', (_req, res) => res.sendFile(indexFile));
} else {
  app.get('/', (_req, res) => res.json({ ok: true, name: 'Tillbook', hint: 'Run "npm run build" to serve the app from here.' }));
}

app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    console.error('Error:', err);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  }
  res.status(status).json({ error: err.message || 'Request failed' });
});

async function start() {
  await db.init();
  return new Promise((resolve, reject) => {
    const server = app.listen(PORT, HOST, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : PORT;
      console.log(`Tillbook is running (${db.engine})`);
      [`http://127.0.0.1:${port}`, ...lanAddresses(port)].forEach((url) => console.log(`  ${url}`));
      resolve(server);
    });
    server.on('error', reject);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}

module.exports = { app, start, PORT };
