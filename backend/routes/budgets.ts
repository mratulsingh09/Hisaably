import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { pool } from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';
import { getTodayIST } from '../utils/dates.js';

const router = Router();
router.use(authMiddleware);

const budgetSchema = z.object({
  category: z.string().trim().min(1).max(80),
  monthly_limit: z.number().positive().max(9999999999.99),
});

router.get('/', async (req, res) => {
  const userId = req.user!.id;
  const monthParam = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : getTodayIST().slice(0, 7);

  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT
         b.id,
         b.user_id,
         b.category,
         b.monthly_limit,
         COALESCE(SUM(e.amount), 0) AS spent
       FROM budgets b
       LEFT JOIN expenses e
         ON e.user_id = b.user_id
         AND e.category = b.category
         AND DATE_FORMAT(e.date, '%Y-%m') = ?
       WHERE b.user_id = ?
       GROUP BY b.id, b.user_id, b.category, b.monthly_limit
       ORDER BY b.category ASC`,
      [monthParam, userId]
    );
    res.json(rows);
  } catch (err) {
    console.error('List budgets error:', err);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
});

router.post('/', async (req, res) => {
  const parsed = budgetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const { category, monthly_limit } = parsed.data;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO budgets (user_id, category, monthly_limit)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE monthly_limit = VALUES(monthly_limit)`,
      [req.user!.id, category, monthly_limit]
    );
    res.status(201).json({
      id: result.insertId,
      user_id: req.user!.id,
      category,
      monthly_limit,
    });
  } catch (err) {
    console.error('Create budget error:', err);
    res.status(500).json({ error: 'Failed to save budget' });
  }
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid budget ID' });
    return;
  }

  const parsed = z.object({ monthly_limit: z.number().positive().max(9999999999.99) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE budgets SET monthly_limit = ? WHERE id = ? AND user_id = ?',
      [parsed.data.monthly_limit, id, req.user!.id]
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Budget not found' });
      return;
    }
    res.json({ id, monthly_limit: parsed.data.monthly_limit });
  } catch (err) {
    console.error('Update budget error:', err);
    res.status(500).json({ error: 'Failed to update budget' });
  }
});

export default router;
