const express = require('express');
const db = require('../db');
const auth = require('../auth');
const { mapCompany } = require('../mappers');

const router = express.Router();

function clampDiscount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 100) / 100));
}

function companyFields(body) {
  return {
    name: String(body.name || '').trim().slice(0, 160),
    vatNumber: String(body.vatNumber || body.vat_number || '').trim().slice(0, 40),
    address: String(body.address || '').trim().slice(0, 200),
    city: String(body.city || '').trim().slice(0, 80),
    contactPerson: String(body.contactPerson || body.contact_person || '').trim().slice(0, 120),
    phone: String(body.phone || '').trim().slice(0, 40),
    email: String(body.email || '').trim().slice(0, 120),
    discount: clampDiscount(body.discount),
  };
}

router.get('/', async (_req, res, next) => {
  try {
    const rows = await db.all('SELECT * FROM companies ORDER BY name');
    res.json(rows.map(mapCompany));
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = companyFields(req.body);
    if (!data.name) {
      return res.status(400).json({ error: 'Company name is required' });
    }
    if (!auth.isOwner(req)) data.discount = 0;
    const result = await db.run(
      `INSERT INTO companies
        (name, vat_number, address, city, contact_person, phone, email, discount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [data.name, data.vatNumber, data.address, data.city, data.contactPerson, data.phone, data.email, data.discount]
    );
    const row = await db.get('SELECT * FROM companies WHERE id = ?', [result.lastID]);
    res.status(201).json(mapCompany(row));
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const data = companyFields(req.body);
    if (!data.name) {
      return res.status(400).json({ error: 'Company name is required' });
    }
    if (!auth.isOwner(req)) {
      const existing = await db.get('SELECT discount FROM companies WHERE id = ?', [req.params.id]);
      data.discount = existing ? Number(existing.discount || 0) : 0;
    }
    const result = await db.run(
      `UPDATE companies SET
        name = ?, vat_number = ?, address = ?, city = ?, contact_person = ?,
        phone = ?, email = ?, discount = ?
       WHERE id = ?`,
      [data.name, data.vatNumber, data.address, data.city, data.contactPerson, data.phone, data.email, data.discount, req.params.id]
    );
    if (!result.changes) {
      return res.status(404).json({ error: 'Company not found' });
    }
    const row = await db.get('SELECT * FROM companies WHERE id = ?', [req.params.id]);
    res.json(mapCompany(row));
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', auth.requireOwner, async (req, res, next) => {
  try {
    const result = await db.run('DELETE FROM companies WHERE id = ?', [req.params.id]);
    if (!result.changes) {
      return res.status(404).json({ error: 'Company not found' });
    }
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
