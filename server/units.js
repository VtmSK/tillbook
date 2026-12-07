// Units a product can be sold in. Kept short on purpose; add your own here if you need them.
const UNITS = [
  'pcs', 'pack', 'box', 'case', 'bag', 'pallet', 'bundle', 'set', 'pair', 'roll',
  'kg', 'g', 't', 'm', 'cm', 'mm', 'm²', 'm³', 'l', 'ml',
];

const UNIT_VALUES = new Set(UNITS);

function normalizeUnit(value) {
  const unit = String(value || '').trim();
  return UNIT_VALUES.has(unit) ? unit : 'pcs';
}

module.exports = { UNITS, UNIT_VALUES, normalizeUnit };
