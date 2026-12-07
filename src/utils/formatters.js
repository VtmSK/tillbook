const formatterCache = new Map();

function currencyFormatter(currency, locale) {
  const key = `${locale}|${currency}`;
  if (!formatterCache.has(key)) {
    let formatter;
    try {
      formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
    } catch (_error) {
      formatter = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' });
    }
    formatterCache.set(key, formatter);
  }
  return formatterCache.get(key);
}

export function formatPrice(amount, currency = 'EUR', locale = 'en-GB') {
  const value = typeof amount === 'number' ? amount : parseFloat(amount) || 0;
  return currencyFormatter(currency, locale).format(value);
}

export function currencySymbol(currency = 'EUR', locale = 'en-GB') {
  const part = currencyFormatter(currency, locale).formatToParts(0).find((p) => p.type === 'currency');
  return part ? part.value : currency;
}

// SQLite's CURRENT_TIMESTAMP is UTC but carries no zone marker; treat it as UTC.
export function parseDate(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return new Date(`${value.replace(' ', 'T')}Z`);
  }
  return new Date(value);
}

export function formatDate(value, locale = 'en-GB') {
  const date = parseDate(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatQuantity(value, locale = 'en-GB') {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(Number(value) || 0);
}

// Short money for chart axes: €1,200 → €1.2K
export function formatCompactMoney(amount, currency = 'EUR', locale = 'en-GB') {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1,
    }).format(Number(amount) || 0);
  } catch (_error) {
    return formatPrice(amount, currency, locale);
  }
}

// "2026-12-07" → "7 Dec" (the date is already in the shop's time zone, so format it as UTC)
export function formatDay(ymd, locale = 'en-GB', options = { day: 'numeric', month: 'short' }) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)));
}

// "2026-12" → "Dec"
export function formatMonth(ym, locale = 'en-GB', options = { month: 'short' }) {
  const [year, month] = String(ym).split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)));
}
