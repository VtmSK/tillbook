const db = require('./db');
const { roundMoney } = require('./mappers');

const TYPES = new Set(['receive', 'remove', 'adjust', 'sale', 'sale_return']);

async function recordMovement({ productId, type, quantity, unitCost = null, note = '', orderId = null }) {
  if (!TYPES.has(type)) throw Object.assign(new Error('Invalid stock movement'), { status: 400 });
  const qty = Number(quantity);
  if (!Number.isFinite(qty)) throw Object.assign(new Error('Quantity is required'), { status: 400 });

  const product = await db.get('SELECT * FROM products WHERE id = ?', [productId]);
  if (!product) throw Object.assign(new Error('Product not found'), { status: 404 });
  if (qty === 0) {
    if (type !== 'adjust') throw Object.assign(new Error('Quantity is required'), { status: 400 });
    return db.get(
      `SELECT p.*, c.name AS category_name
       FROM products p LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ?`,
      [productId]
    );
  }

  let delta = qty;
  if (type === 'remove' || type === 'sale') delta = -Math.abs(qty);
  if (type === 'receive' || type === 'sale_return') delta = Math.abs(qty);
  if (type === 'adjust') delta = qty;

  const nextQty = roundMoney(Number(product.quantity || 0) + delta);
  if (nextQty < 0) throw Object.assign(new Error('Not enough stock'), { status: 400 });

  let nextCost = product.cost_price == null ? null : Number(product.cost_price);
  let nextPrice = Number(product.price || 0);
  let nextPercent = product.profit_percent == null ? null : Number(product.profit_percent);

  if (type === 'receive' && unitCost != null && Number.isFinite(Number(unitCost))) {
    const incomingCost = Number(unitCost);
    const incomingQty = Math.abs(qty);
    const oldQty = Number(product.quantity || 0);
    if (oldQty > 0 && nextCost != null) {
      nextCost = roundMoney(((oldQty * nextCost) + (incomingQty * incomingCost)) / (oldQty + incomingQty));
    } else {
      nextCost = roundMoney(incomingCost);
    }
    if (nextPercent != null) {
      nextPrice = roundMoney(nextCost * (1 + nextPercent / 100));
    }
  }

  await db.run(
    `INSERT INTO stock_movements (product_id, type, quantity, unit_cost, note, order_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [productId, type, delta, unitCost, note || '', orderId]
  );
  await db.run(
    'UPDATE products SET quantity = ?, cost_price = ?, price = ? WHERE id = ?',
    [nextQty, nextCost, nextPrice, productId]
  );

  return db.get(
    `SELECT p.*, c.name AS category_name
     FROM products p LEFT JOIN categories c ON p.category_id = c.id
     WHERE p.id = ?`,
    [productId]
  );
}

module.exports = { recordMovement };
