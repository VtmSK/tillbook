// Keep in step with server/units.js.
export const UNITS = [
  'pcs', 'pack', 'box', 'case', 'bag', 'pallet', 'bundle', 'set', 'pair', 'roll',
  'kg', 'g', 't', 'm', 'cm', 'mm', 'm²', 'm³', 'l', 'ml',
];

export function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

// Price from cost and markup: cost 10, markup 25% → 12.50
export function priceFromCost(cost, markup) {
  return roundMoney((Number(cost) || 0) * (1 + (Number(markup) || 0) / 100));
}

// Markup from cost and price: cost 10, price 12.50 → 25
export function markupFromPrices(cost, price) {
  const c = Number(cost);
  const p = Number(price);
  if (!(c > 0) || !Number.isFinite(p)) return 0;
  return roundMoney(((p - c) / c) * 100);
}
