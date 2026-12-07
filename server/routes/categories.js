const express = require('express');
const db = require('../db');
const auth = require('../auth');
const { mapCategory } = require('../mappers');

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const rows = await db.all('SELECT * FROM categories ORDER BY name');
    res.json(rows.map(mapCategory));
  } catch (error) {
    next(error);
  }
});

router.post('/', auth.requireOwner, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim().slice(0, 80);
    const description = String(req.body.description || '').trim().slice(0, 240);
    if (!name) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    const existing = await db.get('SELECT id FROM categories WHERE name = ?', [name]);
    if (existing) {
      return res.status(400).json({ error: 'Category already exists' });
    }
    const result = await db.run(
      'INSERT INTO categories (name, description) VALUES (?, ?)',
      [name, description]
    );
    const row = await db.get('SELECT * FROM categories WHERE id = ?', [result.lastID]);
    res.status(201).json(mapCategory(row));
  } catch (error) {
    next(error);
  }
});

router.put('/:id', auth.requireOwner, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim().slice(0, 80);
    const description = String(req.body.description || '').trim().slice(0, 240);
    if (!name) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    const result = await db.run(
      'UPDATE categories SET name = ?, description = ? WHERE id = ?',
      [name, description, req.params.id]
    );
    if (!result.changes) {
      return res.status(404).json({ error: 'Category not found' });
    }
    const row = await db.get('SELECT * FROM categories WHERE id = ?', [req.params.id]);
    res.json(mapCategory(row));
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', auth.requireOwner, async (req, res, next) => {
  try {
    const used = await db.get(
      'SELECT COUNT(*) AS count FROM products WHERE category_id = ?',
      [req.params.id]
    );
    if (used.count > 0) {
      return res.status(400).json({ error: 'Cannot delete category with products' });
    }
    const result = await db.run('DELETE FROM categories WHERE id = ?', [req.params.id]);
    if (!result.changes) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
