import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { pool } from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';
import { escapeCsvCell } from '../utils/csv.js';

const router = Router();
router.use(authMiddleware);

const expenseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(80),
  amount: z.number().positive().max(9999999999.99),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  payment_mode: z.string().trim().min(1).max(60),
  notes: z.string().trim().max(1000).nullable().optional(),
});

router.get('/', async (req, res) => {
  const userId = req.user!.id;
  const { category, month } = req.query;

  const conditions: string[] = ['user_id = ?'];
  const params: Array<string | number> = [userId];

  if (typeof category === 'string' && category.trim() !== '') {
    conditions.push('category = ?');
    params.push(category.trim());
  }

  if (typeof month === 'string' && /^\d{4}-\d{2}$/.test(month)) {
    conditions.push("DATE_FORMAT(date, '%Y-%m') = ?");
    params.push(month);
  }

  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, user_id, title, category, amount, date, payment_mode, notes, subscription_id
       FROM expenses
       WHERE ${conditions.join(' AND ')}
       ORDER BY date DESC, id DESC`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error('List expenses error:', err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

router.get('/export', async (req, res) => {
  const userId = req.user!.id;
  const month = typeof req.query.month === 'string' ? req.query.month : '';

  const conditions: string[] = ['user_id = ?'];
  const params: Array<string | number> = [userId];

  if (/^\d{4}-\d{2}$/.test(month)) {
    conditions.push("DATE_FORMAT(date, '%Y-%m') = ?");
    params.push(month);
  }

  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT date, title, category, amount, payment_mode, notes
       FROM expenses
       WHERE ${conditions.join(' AND ')}
       ORDER BY date DESC, id DESC`,
      params
    );

    const filename = month ? `hisaably-expenses-${month}.csv` : 'hisaably-expenses.csv';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    res.write('Date,Title,Category,Amount (INR),Payment Mode,Notes\n');
    for (const row of rows) {
      const line = [
        escapeCsvCell(row.date),
        escapeCsvCell(row.title),
        escapeCsvCell(row.category),
        escapeCsvCell(Number(row.amount).toFixed(2)),
        escapeCsvCell(row.payment_mode),
        escapeCsvCell(row.notes ?? ''),
      ].join(',');
      res.write(`${line}\n`);
    }
    res.end();
  } catch (err) {
    console.error('Export CSV error:', err);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
});

router.post('/', async (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const { title, category, amount, date, payment_mode, notes } = parsed.data;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO expenses (user_id, title, category, amount, date, payment_mode, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user!.id, title, category, amount, date, payment_mode, notes ?? null]
    );
    res.status(201).json({
      id: result.insertId,
      user_id: req.user!.id,
      title,
      category,
      amount,
      date,
      payment_mode,
      notes: notes ?? null,
      subscription_id: null,
    });
  } catch (err) {
    console.error('Create expense error:', err);
    res.status(500).json({ error: 'Failed to create expense' });
  }
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid expense ID' });
    return;
  }

  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const { title, category, amount, date, payment_mode, notes } = parsed.data;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE expenses
       SET title = ?, category = ?, amount = ?, date = ?, payment_mode = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [title, category, amount, date, payment_mode, notes ?? null, id, req.user!.id]
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Expense not found' });
      return;
    }
    res.json({ id, user_id: req.user!.id, title, category, amount, date, payment_mode, notes: notes ?? null });
  } catch (err) {
    console.error('Update expense error:', err);
    res.status(500).json({ error: 'Failed to update expense' });
  }
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid expense ID' });
    return;
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'DELETE FROM expenses WHERE id = ? AND user_id = ?',
      [id, req.user!.id]
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Expense not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    console.error('Delete expense error:', err);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

export default router;
