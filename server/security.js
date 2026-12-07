const db = require('./db');

// Browsers may call the API from the app's own origin, from localhost while developing,
// and from any origin listed in TILLBOOK_ALLOWED_ORIGINS (comma separated).
const EXTRA_ORIGINS = new Set(
  String(process.env.TILLBOOK_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
);
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function corsOrigin(origin, callback) {
  callback(null, !origin || EXTRA_ORIGINS.has(origin) || LOCAL_ORIGIN.test(origin));
}

function clientKey(req) {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 128);
}

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX = Number(process.env.TILLBOOK_LOGIN_MAX || 8);

// Counts sign-in attempts per address in the database, so the limit also holds on serverless hosts.
async function tooManyLogins(req) {
  const key = clientKey(req);
  const now = Date.now();
  const rec = await db.get('SELECT count, started_at FROM login_attempts WHERE ip = ?', [key]).catch(() => null);
  let start = rec?.started_at ? new Date(rec.started_at).getTime() : now;
  let count = Number(rec?.count || 0);
  if (!Number.isFinite(start) || now - start > LOGIN_WINDOW_MS) {
    count = 0;
    start = now;
  }
  count += 1;
  const startedAt = new Date(start).toISOString();
  try {
    if (rec) {
      await db.run('UPDATE login_attempts SET count = ?, started_at = ? WHERE ip = ?', [count, startedAt, key]);
    } else {
      await db.run('INSERT INTO login_attempts (ip, count, started_at) VALUES (?, ?, ?)', [key, count, startedAt]);
    }
  } catch (_error) {
    // Two requests racing on the first insert: the next attempt is still counted.
  }
  return count > LOGIN_MAX;
}

async function clearLoginHits(req) {
  await db.run('DELETE FROM login_attempts WHERE ip = ?', [clientKey(req)]).catch(() => {});
}

function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }
  next();
}

module.exports = { corsOrigin, tooManyLogins, clearLoginHits, securityHeaders };
