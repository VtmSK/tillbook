const express = require('express');
const db = require('../db');
const { isOwner } = require('../auth');
const { getSettings } = require('../settings');
const { mapOrder, mapOrderForViewer, roundMoney } = require('../mappers');
const { recordMovement } = require('../stock');

const router = express.Router();
const MAX_LINES = 80;
const WALK_IN = 'Walk-in customer';

const ORDER_SELECT = `
  SELECT o.*, c.name AS company_name, u.display_name AS created_by_name
  FROM orders o
  LEFT JOIN companies c ON o.company_id = c.id
  LEFT JOIN users u ON o.created_by = u.id
`;

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function send(res, req, order, status = 200) {
  res.status(status).json(mapOrderForViewer(order, isOwner(req)));
}

async function attachItems(rows) {
  if (!rows.length) return [];
  const items = await db.all(
    `SELECT * FROM order_items WHERE order_id IN (${rows.map(() => '?').join(',')}) ORDER BY id`,
    rows.map((row) => row.id)
  );
  const byOrder = new Map();
  items.forEach((item) => byOrder.set(item.order_id, [...(byOrder.get(item.order_id) || []), item]));
  return rows.map((row) => mapOrder(row, byOrder.get(row.id) || []));
}

async function orderWithItems(orderId) {
  const row = await db.get(`${ORDER_SELECT} WHERE o.id = ?`, [orderId]);
  if (!row) return null;
  return mapOrder(row, await db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [orderId]));
}

function readDiscount(body, fallback) {
  if (!Object.prototype.hasOwnProperty.call(body, 'discountPercent')) return fallback;
  const value = Number(body.discountPercent);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(0, roundMoney(value)));
}

function computeTotals(items, discountPercent, vatIncluded, vatRate) {
  const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
  const discountAmount = subtotal * (Number(discountPercent || 0) / 100);
  const afterDiscount = subtotal - discountAmount;
  const vatAmount = vatIncluded ? afterDiscount * (Number(vatRate) / 100) : 0;
  return {
    subtotal: roundMoney(subtotal),
    discountAmount: roundMoney(discountAmount),
    vatAmount: roundMoney(vatAmount),
    totalAmount: roundMoney(afterDiscount + vatAmount),
  };
}

function normalizeStatus(value) {
  const raw = String(value || '').trim();
  if (raw === 'paid' || raw === 'completed') return 'paid';
  if (raw === 'unpaid' || raw === 'pending') return 'unpaid';
  if (raw === 'cancelled') return 'cancelled';
  return null;
}

function quantitiesByProduct(items) {
  const map = new Map();
  items.forEach((item) => {
    const id = item.productId || item.product_id;
    if (id) map.set(id, (map.get(id) || 0) + Number(item.quantity || 0));
  });
  return map;
}

function costOf(productId, items) {
  const item = items.find((row) => (row.productId || row.product_id) === productId);
  if (!item) return null;
  return item.costAtSale ?? item.cost_at_sale ?? null;
}

// Moves stock so it always matches the bills: a live bill holds its goods, a cancelled one gives them back.
async function syncOrderStock({ current, next, oldItems, newItems, orderId }) {
  const wasActive = current !== 'cancelled';
  const isActive = next !== 'cancelled';
  const before = quantitiesByProduct(oldItems);
  const after = quantitiesByProduct(newItems);
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const oldQty = before.get(id) || 0;
    const newQty = after.get(id) || 0;
    let delta = 0;
    if (wasActive && isActive) delta = newQty - oldQty;
    else if (wasActive && !isActive) delta = -oldQty;
    else if (!wasActive && isActive) delta = newQty;
    if (!delta) continue;
    await recordMovement({
      productId: id,
      type: delta > 0 ? 'sale' : 'sale_return',
      quantity: Math.abs(delta),
      unitCost: costOf(id, delta > 0 ? newItems : oldItems),
      note: `Order #${orderId}`,
      orderId,
    });
  }
}

async function normalizeItems(items) {
  const result = [];
  for (const item of items) {
    const productId = item.productId || item.product_id;
    const product = productId ? await db.get('SELECT * FROM products WHERE id = ?', [productId]) : null;
    const quantity = Number(item.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw badRequest('Each line needs a quantity greater than 0');
    const explicitPrice = item.price != null && item.price !== '' ? Number(item.price) : null;
    const line = {
      productId: product ? product.id : null,
      name: product ? product.name : String(item.name || '').trim().slice(0, 160),
      unit: product ? product.unit : String(item.unit || '').slice(0, 20),
      quantity,
      price: Number.isFinite(explicitPrice) ? explicitPrice : (product ? Number(product.price) : NaN),
      costAtSale: product && product.cost_price != null ? Number(product.cost_price) : null,
    };
    if (!line.name) throw badRequest('Each line needs a product');
    if (!Number.isFinite(line.price) || line.price < 0) throw badRequest('Each line needs a price');
    result.push(line);
  }
  return result;
}

async function resolveCompany(body) {
  if (!body.companyId) return null;
  const company = await db.get('SELECT * FROM companies WHERE id = ?', [body.companyId]);
  if (!company) throw badRequest('Company not found');
  return company;
}

async function writeItems(orderId, items) {
  await db.run('DELETE FROM order_items WHERE order_id = ?', [orderId]);
  for (const item of items) {
    await db.run(
      'INSERT INTO order_items (order_id, product_id, name, unit, quantity, price, cost_at_sale) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [orderId, item.productId, item.name, item.unit, item.quantity, item.price, item.costAtSale]
    );
  }
}

function readLines(body, { required }) {
  if (!Array.isArray(body.items)) {
    if (required) throw badRequest('Add at least one product');
    return null;
  }
  if (body.items.length > MAX_LINES) throw badRequest(`A bill can have at most ${MAX_LINES} lines`);
  if (!body.items.length) throw badRequest('Add at least one product');
  return body.items;
}

const SORT_COLUMNS = {
  date: 'o.created_at',
  total: 'o.total_amount',
  customer: 'o.customer_name',
  status: 'o.status',
  id: 'o.id',
};

router.get('/', async (req, res, next) => {
  try {
    const status = normalizeStatus(req.query.status);
    const sort = SORT_COLUMNS[String(req.query.sort || 'date')] || 'o.created_at';
    const dir = String(req.query.dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const rows = await db.all(
      `${ORDER_SELECT} ${status ? 'WHERE o.status = ?' : ''} ORDER BY ${sort} ${dir}, o.id DESC`,
      status ? [status] : []
    );
    res.json((await attachItems(rows)).map((order) => mapOrderForViewer(order, isOwner(req))));
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const order = await orderWithItems(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    send(res, req, order);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const lines = readLines(req.body, { required: true });
    const customerName = String(req.body.customerName || '').trim().slice(0, 120);
    const company = await resolveCompany(req.body);
    const discountPercent = readDiscount(req.body, company ? Number(company.discount || 0) : 0);
    const vatIncluded = req.body.vatIncluded !== false;
    const status = normalizeStatus(req.body.status) || 'unpaid';
    if (status === 'cancelled') throw badRequest('A new bill is either paid now or paid later');
    if (status === 'unpaid' && !customerName && !company) throw badRequest('Add a customer name so you know who owes this');
    const { vatRate } = await getSettings();

    const id = await db.withTransaction(async () => {
      const items = await normalizeItems(lines);
      const totals = computeTotals(items, discountPercent, vatIncluded, vatRate);
      const now = new Date().toISOString();
      const result = await db.run(
        `INSERT INTO orders (
          customer_name, company_id, status, subtotal, discount_percent, discount_amount,
          vat_included, vat_rate, vat_amount, total_amount, vat_number, address, city,
          contact_person, phone, email, notes, created_by, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          customerName || company?.name || WALK_IN,
          company ? company.id : null,
          status,
          totals.subtotal,
          discountPercent,
          totals.discountAmount,
          vatIncluded ? 1 : 0,
          vatRate,
          totals.vatAmount,
          totals.totalAmount,
          company?.vat_number || null,
          company?.address || null,
          company?.city || null,
          company?.contact_person || null,
          company?.phone || null,
          company?.email || null,
          String(req.body.notes || '').trim().slice(0, 2000),
          req.user.id,
          req.user.id,
          now,
        ]
      );
      await writeItems(result.lastID, items);
      await syncOrderStock({ current: 'cancelled', next: status, oldItems: [], newItems: items, orderId: result.lastID });
      return result.lastID;
    });

    send(res, req, await orderWithItems(id), 201);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const existing = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Order not found' });
    const lines = readLines(req.body, { required: false });
    const company = Object.prototype.hasOwnProperty.call(req.body, 'companyId')
      ? await resolveCompany(req.body)
      : (existing.company_id ? await db.get('SELECT * FROM companies WHERE id = ?', [existing.company_id]) : null);
    const customerName = req.body.customerName != null
      ? String(req.body.customerName).trim().slice(0, 120)
      : existing.customer_name;
    const status = normalizeStatus(req.body.status) || existing.status;
    if (status === 'unpaid' && !customerName && !company) throw badRequest('Add a customer name so you know who owes this');
    const vatIncluded = req.body.vatIncluded != null ? req.body.vatIncluded !== false : Boolean(existing.vat_included);
    const notes = req.body.notes != null ? String(req.body.notes).trim().slice(0, 2000) : existing.notes;
    // A bill keeps the VAT rate it was made with, even if the shop's rate changes later.
    const vatRate = Number(existing.vat_rate ?? (await getSettings()).vatRate);

    await db.withTransaction(async () => {
      const oldItems = await db.all('SELECT * FROM order_items WHERE order_id = ?', [existing.id]);
      const items = lines
        ? await normalizeItems(lines)
        : oldItems.map((item) => ({
          productId: item.product_id,
          name: item.name,
          unit: item.unit,
          quantity: Number(item.quantity),
          price: Number(item.price),
          costAtSale: item.cost_at_sale,
        }));
      const discountPercent = readDiscount(req.body, Number(existing.discount_percent || 0));
      const totals = computeTotals(items, discountPercent, vatIncluded, vatRate);
      await syncOrderStock({ current: existing.status, next: status, oldItems, newItems: items, orderId: existing.id });
      await db.run(
        `UPDATE orders SET
          customer_name = ?, company_id = ?, status = ?, subtotal = ?, discount_percent = ?,
          discount_amount = ?, vat_included = ?, vat_amount = ?, total_amount = ?,
          vat_number = ?, address = ?, city = ?, contact_person = ?, phone = ?, email = ?,
          notes = ?, updated_by = ?, updated_at = ?
         WHERE id = ?`,
        [
          customerName || company?.name || WALK_IN,
          company ? company.id : null,
          status,
          totals.subtotal,
          discountPercent,
          totals.discountAmount,
          vatIncluded ? 1 : 0,
          totals.vatAmount,
          totals.totalAmount,
          company ? company.vat_number : null,
          company ? company.address : null,
          company ? company.city : null,
          company ? company.contact_person : null,
          company ? company.phone : null,
          company ? company.email : null,
          notes || '',
          req.user.id,
          new Date().toISOString(),
          existing.id,
        ]
      );
      await writeItems(existing.id, items);
    });

    send(res, req, await orderWithItems(existing.id));
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', async (req, res, next) => {
  try {
    const status = normalizeStatus(req.body.status);
    if (!status) return res.status(400).json({ error: 'Unknown status' });
    const existing = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Order not found' });
    if (existing.status !== status) {
      await db.withTransaction(async () => {
        const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [existing.id]);
        await syncOrderStock({ current: existing.status, next: status, oldItems: items, newItems: items, orderId: existing.id });
        await db.run(
          'UPDATE orders SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?',
          [status, req.user.id, new Date().toISOString(), existing.id]
        );
      });
    }
    send(res, req, await orderWithItems(existing.id));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
module.exports.computeTotals = computeTotals;
