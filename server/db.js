// One small data layer over two engines:
// - SQLite (default): a single file, great for one shop computer or a desktop install.
// - Postgres: for hosting online. The usual setup is Vercel + Supabase, where connecting
//   Supabase to the Vercel project sets POSTGRES_URL by itself. Neon works the same way.
// Queries are written once with `?` placeholders; they are rewritten for Postgres here.
const path = require('path');
const fs = require('fs');
const { AsyncLocalStorage } = require('async_hooks');

// DATABASE_URL wins if set by hand; otherwise use what the Vercel Supabase (or Neon) integration provides.
const DATABASE_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
const usePostgres = Boolean(DATABASE_URL);
const engine = usePostgres ? 'postgres' : 'sqlite';

const txStorage = new AsyncLocalStorage();
const dataDir = path.join(__dirname, 'data');
const dbPath = process.env.TILLBOOK_DB_PATH || path.join(dataDir, 'tillbook.sqlite');

let sqliteDb = null;
let pgPool = null;
let ready = null;

const INSERT_RETURNING = /insert\s+into\s+(users|categories|companies|products|orders|order_items|stock_movements)\b/i;

function toPg(sql) {
  let n = 0;
  return sql
    .replace(/\s+COLLATE NOCASE/gi, '')
    .replace(/\?/g, () => `$${++n}`);
}

function withReturning(sql) {
  if (!INSERT_RETURNING.test(sql) || /\breturning\b/i.test(sql)) return sql;
  return `${sql.replace(/\s*;\s*$/, '')} RETURNING id`;
}

function sqlite() {
  if (!sqliteDb) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const sqlite3 = require('sqlite3').verbose();
    sqliteDb = new sqlite3.Database(dbPath);
  }
  return sqliteDb;
}

// Neon databases get Neon's serverless driver; everything else (Supabase, any Postgres) gets node-postgres.
function isNeon(url) {
  try {
    return new URL(url).hostname.endsWith('.neon.tech');
  } catch (_error) {
    return false;
  }
}

// Supabase's pooler serves a certificate node-postgres cannot verify from the URL alone,
// and node-postgres reads sslmode=require as "verify fully". Keep the connection encrypted,
// drop the URL's SSL flags, and decide here. Local databases connect without SSL.
function pgConfig(url) {
  const parsed = new URL(url);
  const local = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  const sslmode = parsed.searchParams.get('sslmode');
  ['sslmode', 'sslrootcert', 'supa', 'pgbouncer'].forEach((key) => parsed.searchParams.delete(key));
  const noSsl = sslmode === 'disable' || (local && !sslmode);
  return {
    connectionString: parsed.toString(),
    ssl: noSsl ? false : { rejectUnauthorized: process.env.TILLBOOK_PG_VERIFY_SSL === 'true' },
    // Serverless functions each hold a few connections; the Supabase pooler shares them out.
    max: Number(process.env.TILLBOOK_PG_POOL_MAX || 3),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  };
}

function ensurePool() {
  if (pgPool) return pgPool;
  if (isNeon(DATABASE_URL)) {
    const { Pool, neonConfig } = require('@neondatabase/serverless');
    if (typeof WebSocket === 'undefined') {
      neonConfig.webSocketConstructor = require('ws');
    }
    pgPool = new Pool({ connectionString: DATABASE_URL, max: 1 });
  } else {
    const { Pool } = require('pg');
    pgPool = new Pool(pgConfig(DATABASE_URL));
  }
  // A dropped idle connection must not crash the server; the pool replaces it.
  pgPool.on('error', (error) => console.error('Database connection error:', error.message));
  return pgPool;
}

function pgClient() {
  return txStorage.getStore() || ensurePool();
}

function pgQuery(sql, params = []) {
  return pgClient().query(toPg(withReturning(sql)), params);
}

function run(sql, params = []) {
  if (usePostgres) {
    return pgQuery(sql, params).then((result) => ({
      lastID: result.rows[0] ? result.rows[0].id : undefined,
      changes: result.rowCount || 0,
    }));
  }
  return new Promise((resolve, reject) => {
    sqlite().run(sql, params, function onRun(err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  if (usePostgres) {
    return pgQuery(sql, params).then((result) => result.rows[0] || undefined);
  }
  return new Promise((resolve, reject) => {
    sqlite().get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}

function all(sql, params = []) {
  if (usePostgres) {
    return pgQuery(sql, params).then((result) => result.rows || []);
  }
  return new Promise((resolve, reject) => {
    sqlite().all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
  });
}

function exec(sql) {
  if (usePostgres) {
    const parts = sql
      .split(/;\s*(?:\n|$)/)
      .map((part) => part.trim())
      .filter(Boolean);
    return parts.reduce((chain, part) => chain.then(() => pgClient().query(part)), Promise.resolve());
  }
  return new Promise((resolve, reject) => {
    sqlite().exec(sql, (err) => (err ? reject(err) : resolve()));
  });
}

async function withTransaction(fn) {
  if (usePostgres) {
    if (txStorage.getStore()) return fn();
    const client = await ensurePool().connect();
    try {
      await client.query('BEGIN');
      const result = await txStorage.run(client, fn);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch((rollbackError) => console.error('Rollback failed:', rollbackError));
      throw error;
    } finally {
      client.release();
    }
  }

  await run('BEGIN IMMEDIATE');
  try {
    const result = await fn();
    await run('COMMIT');
    return result;
  } catch (error) {
    await run('ROLLBACK').catch((rollbackError) => console.error('Rollback failed:', rollbackError));
    throw error;
  }
}

async function doInit() {
  if (usePostgres) {
    ensurePool();
    await exec(fs.readFileSync(path.join(__dirname, 'schema.pg.sql'), 'utf8'));
    return;
  }
  await run('PRAGMA foreign_keys = ON');
  await run('PRAGMA journal_mode = WAL');
  await run('PRAGMA busy_timeout = 5000');
  await run('PRAGMA synchronous = NORMAL');
  await exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
}

function init() {
  if (!ready) ready = doInit();
  return ready;
}

function close() {
  ready = null;
  if (usePostgres) {
    if (!pgPool) return Promise.resolve();
    const pool = pgPool;
    pgPool = null;
    return pool.end();
  }
  return new Promise((resolve, reject) => {
    if (!sqliteDb) return resolve();
    sqliteDb.close((err) => {
      sqliteDb = null;
      if (err) reject(err);
      else resolve();
    });
  });
}

module.exports = { dbPath, dataDir, engine, run, get, all, exec, withTransaction, init, close };
