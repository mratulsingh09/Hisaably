import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { pool } from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();
router.use(authMiddleware);

const subscriptionSchema = z.object({
  service_name: z.string().trim().min(1).max(150),
  amount: z.number().positive().max(9999999999.99),
  billing_cycle: z.enum(['monthly', 'yearly']),
  next_renewal_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  billing_day: z.number().int().min(1).max(31).optional(),
  is_active: z.boolean().optional().default(true),
});

router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, user_id, service_name, amount, billing_cycle, next_renewal_date, billing_day, is_active
       FROM subscriptions
       WHERE user_id = ?
       ORDER BY is_active DESC, next_renewal_date ASC`,
      [req.user!.id]
    );
    res.json(rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
  } catch (err) {
    console.error('List subscriptions error:', err);
    res.status(500).json({ error: 'Failed to fetch subscriptions' });
  }
});

router.post('/', async (req, res) => {
  const parsed = subscriptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const { service_name, amount, billing_cycle, next_renewal_date, is_active } = parsed.data;
  const derivedDay = Number(next_renewal_date.split('-')[2] ?? 1);
  const billing_day = parsed.data.billing_day ?? derivedDay;

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO subscriptions (user_id, service_name, amount, billing_cycle, next_renewal_date, billing_day, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user!.id, service_name, amount, billing_cycle, next_renewal_date, billing_day, is_active]
    );
    res.status(201).json({
      id: result.insertId,
      user_id: req.user!.id,
      service_name,
      amount,
      billing_cycle,
      next_renewal_date,
      billing_day,
      is_active,
    });
  } catch (err) {
    console.error('Create subscription error:', err);
    res.status(500).json({ error: 'Failed to create subscription' });
  }
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid subscription ID' });
    return;
  }

  const parsed = subscriptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const { service_name, amount, billing_cycle, next_renewal_date, is_active } = parsed.data;
  const derivedDay = Number(next_renewal_date.split('-')[2] ?? 1);
  const billing_day = parsed.data.billing_day ?? derivedDay;

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE subscriptions
       SET service_name = ?, amount = ?, billing_cycle = ?, next_renewal_date = ?, billing_day = ?, is_active = ?
       WHERE id = ? AND user_id = ?`,
      [service_name, amount, billing_cycle, next_renewal_date, billing_day, is_active, id, req.user!.id]
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Subscription not found' });
      return;
    }
    res.json({
      id,
      user_id: req.user!.id,
      service_name,
      amount,
      billing_cycle,
      next_renewal_date,
      billing_day,
      is_active,
    });
  } catch (err) {
    console.error('Update subscription error:', err);
    res.status(500).json({ error: 'Failed to update subscription' });
  }
});

router.patch('/:id/toggle', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid subscription ID' });
    return;
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE subscriptions SET is_active = NOT is_active WHERE id = ? AND user_id = ?',
      [id, req.user!.id]
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Subscription not found' });
      return;
    }
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT is_active FROM subscriptions WHERE id = ? AND user_id = ?',
      [id, req.user!.id]
    );
    res.json({ id, is_active: Boolean(rows[0]?.is_active) });
  } catch (err) {
    console.error('Toggle subscription error:', err);
    res.status(500).json({ error: 'Failed to toggle subscription' });
  }
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid subscription ID' });
    return;
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'DELETE FROM subscriptions WHERE id = ? AND user_id = ?',
      [id, req.user!.id]
    );
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Subscription not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    console.error('Delete subscription error:', err);
    res.status(500).json({ error: 'Failed to delete subscription' });
  }
});

export default router;
