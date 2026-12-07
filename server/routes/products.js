const express = require('express');
const db = require('../db');
const auth = require('../auth');
const { mapProductForViewer, roundMoney } = require('../mappers');
const { normalizeUnit } = require('../units');

const { isOwner } = auth;
const { recordMovement } = require('../stock');

const router = express.Router();

const PRODUCT_SELECT = `
  SELECT
    p.id, p.name, p.description, p.category_id, p.price, p.cost_price,
    p.profit_percent, p.quantity, p.unit, p.min_quantity, p.created_at,
    c.name AS category_name
  FROM products p
  LEFT JOIN categories c ON p.category_id = c.id
`;

function profitPercent(cost, price, explicit) {
  if (explicit != null && explicit !== '' && Number.isFinite(Number(explicit))) {
    return Number(explicit);
  }
  if (cost > 0 && Number.isFinite(price)) {
    return roundMoney(((price - cost) / cost) * 100);
  }
  return null;
}

function productFields(body) {
  const costPrice = body.costPrice == null && body.cost_price == null
    ? null
    : Number(body.costPrice ?? body.cost_price);
  const price = Number(body.price);
  return {
    name: String(body.name || '').trim().slice(0, 160),
    description: String(body.description || '').trim().slice(0, 500),
    categoryId: body.categoryId || body.category_id || null,
    price,
    costPrice: Number.isFinite(costPrice) ? costPrice : null,
    profitPercent: profitPercent(costPrice, price, body.profitPercent ?? body.profit_percent),
    quantity: Number(body.quantity),
    unit: normalizeUnit(body.unit),
    minQuantity: Number(body.minQuantity ?? body.min_quantity ?? 0),
  };
}

function validateProduct(data, { requireQuantity = true } = {}) {
  if (!data.name) return 'Product name is required';
  if (!Number.isFinite(data.price) || data.price < 0) return 'Valid price is required';
  if (requireQuantity && (!Number.isFinite(data.quantity) || data.quantity < 0)) {
    return 'Valid quantity is required';
  }
  return null;
}

router.get('/', async (req, res, next) => {
  try {
    const rows = await db.all(`${PRODUCT_SELECT} ORDER BY p.name`);
    res.json(rows.map((row) => mapProductForViewer(row, isOwner(req))));
  } catch (error) {
    next(error);
  }
});

router.get('/:id/movements', async (req, res, next) => {
  try {
    const rows = await db.all(
      'SELECT * FROM stock_movements WHERE product_id = ? ORDER BY created_at DESC, id DESC LIMIT 100',
      [req.params.id]
    );
    if (isOwner(req)) return res.json(rows);
    res.json(rows.map((row) => {
      const next = { ...row };
      delete next.unit_cost;
      return next;
    }));
  } catch (error) {
    next(error);
  }
});

router.post('/:id/stock', async (req, res, next) => {
  try {
    const type = String(req.body.type || '').trim();
    if (!['receive', 'remove', 'adjust'].includes(type)) {
      return res.status(400).json({ error: 'Invalid stock movement' });
    }
    const quantity = Number(req.body.quantity);
    const rawCost = req.body.unitCost ?? req.body.unit_cost;
    const unitCost = isOwner(req) && rawCost != null && rawCost !== '' && Number.isFinite(Number(rawCost))
      ? Number(rawCost)
      : null;
    const note = String(req.body.note || req.body.reason || '').trim().slice(0, 200);
    const row = await db.withTransaction(() => recordMovement({
      productId: req.params.id,
      type,
      quantity,
      unitCost,
      note,
    }));
    res.json(mapProductForViewer(row, isOwner(req)));
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const row = await db.get(`${PRODUCT_SELECT} WHERE p.id = ?`, [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Product not found' });
    res.json(mapProductForViewer(row, isOwner(req)));
  } catch (error) {
    next(error);
  }
});

router.post('/', auth.requireOwner, async (req, res, next) => {
  try {
    const data = productFields(req.body);
    const error = validateProduct(data);
    if (error) return res.status(400).json({ error });
    if (data.categoryId) {
      const category = await db.get('SELECT id FROM categories WHERE id = ?', [data.categoryId]);
      if (!category) return res.status(400).json({ error: 'Invalid category' });
    }
    const created = await db.withTransaction(async () => {
      const result = await db.run(
        `INSERT INTO products
          (name, description, category_id, price, cost_price, profit_percent, quantity, unit, min_quantity)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [data.name, data.description, data.categoryId, data.price, data.costPrice, data.profitPercent, data.unit, data.minQuantity]
      );
      if (data.quantity > 0) {
        await recordMovement({
          productId: result.lastID,
          type: 'receive',
          quantity: data.quantity,
          unitCost: data.costPrice,
          note: 'Initial stock',
        });
      }
      return result.lastID;
    });
    const row = await db.get(`${PRODUCT_SELECT} WHERE p.id = ?`, [created]);
    res.status(201).json(mapProductForViewer(row, isOwner(req)));
  } catch (error) {
    next(error);
  }
});

router.put('/:id', auth.requireOwner, async (req, res, next) => {
  try {
    const data = productFields(req.body);
    const error = validateProduct(data, { requireQuantity: false });
    if (error) return res.status(400).json({ error });
    const result = await db.run(
      `UPDATE products SET
        name = ?, description = ?, category_id = ?, price = ?, cost_price = ?,
        profit_percent = ?, unit = ?, min_quantity = ?
       WHERE id = ?`,
      [data.name, data.description, data.categoryId, data.price, data.costPrice, data.profitPercent, data.unit, data.minQuantity, req.params.id]
    );
    if (!result.changes) return res.status(404).json({ error: 'Product not found' });
    const row = await db.get(`${PRODUCT_SELECT} WHERE p.id = ?`, [req.params.id]);
    res.json(mapProductForViewer(row, isOwner(req)));
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', auth.requireOwner, async (req, res, next) => {
  try {
    const result = await db.withTransaction(async () => {
      await db.run('DELETE FROM stock_movements WHERE product_id = ?', [req.params.id]);
      await db.run('UPDATE order_items SET product_id = NULL WHERE product_id = ?', [req.params.id]);
      return db.run('DELETE FROM products WHERE id = ?', [req.params.id]);
    });
    if (!result.changes) return res.status(404).json({ error: 'Product not found' });
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
