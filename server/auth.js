// Accounts and sessions.
// There are no built-in accounts: the first person to open Tillbook creates the owner,
// and the owner adds staff from Settings. Owners see costs, profit and statistics;
// staff can sell, take deliveries and manage customers.
const crypto = require('crypto');
const db = require('./db');

const TOKEN_DAYS = 30;
const MIN_PASSWORD = 8;
const ROLES = new Set(['owner', 'staff']);

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

// Compared against when the account does not exist, so a wrong name takes as long as a wrong password.
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

function verifyPassword(password, stored) {
  const source = stored && String(stored).includes(':') ? stored : DUMMY_HASH;
  const [salt, hash] = source.split(':');
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(String(password || ''), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual) && Boolean(stored);
}

function passwordProblem(password) {
  if (String(password || '').length < MIN_PASSWORD) {
    return `Password must be at least ${MIN_PASSWORD} characters`;
  }
  return null;
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
  };
}

// What the sign-in screen may show before anyone is signed in: a name to tap, nothing else.
function publicAccount(row) {
  return { id: row.id, displayName: row.displayName || row.display_name };
}

async function listUsers() {
  const rows = await db.all('SELECT id, username, display_name, role FROM users ORDER BY id');
  return rows.map(mapUser);
}

async function countUsers() {
  const row = await db.get('SELECT COUNT(*) AS count FROM users');
  return Number(row?.count || 0);
}

async function findUser(id) {
  if (id == null || id === '' || !Number.isFinite(Number(id))) return null;
  return db.get('SELECT * FROM users WHERE id = ?', [Number(id)]);
}

function cleanUserFields(body, { requirePassword }) {
  const displayName = String(body.displayName || '').trim().slice(0, 60);
  const username = String(body.username || displayName).trim().toLowerCase().replace(/\s+/g, '.').slice(0, 40);
  const role = ROLES.has(body.role) ? body.role : 'staff';
  if (!displayName) return { error: 'Name is required' };
  if (!username) return { error: 'Username is required' };
  if (requirePassword) {
    const problem = passwordProblem(body.password);
    if (problem) return { error: problem };
  }
  return { user: { displayName, username, role, password: body.password } };
}

async function createUser(body) {
  const { user, error } = cleanUserFields(body, { requirePassword: true });
  if (error) return { error };
  const taken = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [user.username]);
  if (taken) return { error: 'That username is already used' };
  const result = await db.run(
    'INSERT INTO users (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)',
    [user.username, user.displayName, hashPassword(user.password), user.role]
  );
  return { user: mapUser(await findUser(result.lastID)) };
}

async function setUserPassword(userId, password) {
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(password), userId]);
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + TOKEN_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await db.run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', [token, userId, expires]);
  return { token, expiresAt: expires };
}

async function sessionUser(token) {
  if (!token) return null;
  const row = await db.get(
    `SELECT u.* FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
    [token, new Date().toISOString()]
  );
  return row || null;
}

async function destroySession(token) {
  if (token) await db.run('DELETE FROM sessions WHERE token = ?', [token]);
}

async function destroySessionsForUser(userId, exceptToken) {
  if (exceptToken) {
    await db.run('DELETE FROM sessions WHERE user_id = ? AND token != ?', [userId, exceptToken]);
  } else {
    await db.run('DELETE FROM sessions WHERE user_id = ?', [userId]);
  }
}

async function pruneSessions() {
  await db.run('DELETE FROM sessions WHERE expires_at <= ?', [new Date().toISOString()]);
}

function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  if (req.headers['x-tillbook-token']) return String(req.headers['x-tillbook-token']);
  return null;
}

function authMiddleware(req, _res, next) {
  req.token = readToken(req);
  next();
}

async function requireAuth(req, res, next) {
  try {
    const row = await sessionUser(req.token);
    if (!row) return res.status(401).json({ error: 'Please sign in', code: 'UNAUTHORIZED' });
    req.user = mapUser(row);
    next();
  } catch (error) {
    next(error);
  }
}

function requireOwner(req, res, next) {
  if (req.user?.role !== 'owner') return res.status(403).json({ error: 'Only an owner can do this' });
  next();
}

function isOwner(req) {
  return req.user?.role === 'owner';
}

module.exports = {
  MIN_PASSWORD,
  hashPassword,
  verifyPassword,
  passwordProblem,
  mapUser,
  publicAccount,
  listUsers,
  countUsers,
  findUser,
  createUser,
  setUserPassword,
  createSession,
  sessionUser,
  destroySession,
  destroySessionsForUser,
  pruneSessions,
  authMiddleware,
  requireAuth,
  requireOwner,
  isOwner,
};
