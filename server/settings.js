const db = require('./db');

// Store profile and money settings, kept as key/value rows in the `settings` table.
// Keys are prefixed so they never collide with other keys.
const PREFIX = 'store.';

const DEFAULTS = {
  storeName: 'My Store',
  storeAddress: '',
  storeVatNumber: '',
  storePhone: '',
  storeEmail: '',
  currency: 'EUR',
  locale: 'en-GB',
  vatRate: 20,
  // Decides where "today" and "this month" start in the statistics.
  timeZone: process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  invoiceFooter: 'Thank you for your business.',
};

const NUMBER_KEYS = new Set(['vatRate']);

function isValidCurrency(code) {
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return /^[A-Z]{3}$/.test(code);
  } catch (_error) {
    return false;
  }
}

function isValidTimeZone(zone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch (_error) {
    return false;
  }
}

function isValidLocale(locale) {
  try {
    return Intl.NumberFormat.supportedLocalesOf([locale]).length > 0;
  } catch (_error) {
    return false;
  }
}

async function getSettings() {
  const rows = await db.all('SELECT key, value FROM settings WHERE key LIKE ?', [`${PREFIX}%`]);
  const result = { ...DEFAULTS };
  rows.forEach((row) => {
    const key = row.key.slice(PREFIX.length);
    if (!(key in DEFAULTS)) return;
    result[key] = NUMBER_KEYS.has(key) ? Number(row.value) : row.value;
  });
  return result;
}

function validate(input) {
  const clean = {};
  for (const key of Object.keys(DEFAULTS)) {
    if (!(key in input)) continue;
    const raw = input[key];
    if (NUMBER_KEYS.has(key)) {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        return { error: 'VAT rate must be between 0 and 100' };
      }
      clean[key] = value;
    } else {
      clean[key] = String(raw ?? '').trim();
    }
  }
  if ('storeName' in clean && !clean.storeName) return { error: 'Store name is required' };
  if ('currency' in clean) {
    clean.currency = clean.currency.toUpperCase();
    if (!isValidCurrency(clean.currency)) return { error: 'Currency must be a 3-letter ISO code such as EUR or USD' };
  }
  if ('locale' in clean && !isValidLocale(clean.locale)) {
    return { error: 'Unknown locale' };
  }
  if ('timeZone' in clean && !isValidTimeZone(clean.timeZone)) {
    return { error: 'Unknown time zone' };
  }
  return { clean };
}

async function updateSettings(input) {
  const { clean, error } = validate(input || {});
  if (error) return { error };
  for (const [key, value] of Object.entries(clean)) {
    await db.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [`${PREFIX}${key}`, String(value)]
    );
  }
  return { settings: await getSettings() };
}

module.exports = { DEFAULTS, getSettings, updateSettings };
