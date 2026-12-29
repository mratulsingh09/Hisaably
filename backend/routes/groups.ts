import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { pool } from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';
import { fromPaise, splitEquallyInPaise, toPaise } from '../utils/money.js';
import { simplifyDebt } from '../utils/simplifyDebt.js';

const router = Router();
router.use(authMiddleware);

const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(150),
});

const addMemberSchema = z.object({
  email: z.string().trim().email(),
});

const createSplitSchema = z.object({
  description: z.string().trim().min(1).max(255),
  total_amount: z.number().positive().max(9999999999.99),
  split_type: z.enum(['equal', 'exact']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  paid_by: z.number().int().positive().optional(),
  member_ids: z.array(z.number().int().positive()).min(1).optional(),
  exact_shares: z
    .array(
      z.object({
        user_id: z.number().int().positive(),
        amount_owed: z.number().nonnegative(),
      })
    )
    .optional(),
});

async function isGroupMember(groupId: number, userId: number): Promise<boolean> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?',
    [groupId, userId]
  );
  return rows.length > 0;
}

router.get('/', async (req, res) => {
  const userId = req.user!.id;
  try {
    const [groups] = await pool.execute<RowDataPacket[]>(
      `SELECT g.id, g.name, g.created_by
       FROM expense_groups g
       INNER JOIN group_members gm ON gm.group_id = g.id
       WHERE gm.user_id = ?
       ORDER BY g.id DESC`,
      [userId]
    );

    if (groups.length === 0) {
      res.json([]);
      return;
    }

    const groupIds = groups.map((g) => Number(g.id));
    const placeholders = groupIds.map(() => '?').join(',');
    const [members] = await pool.execute<RowDataPacket[]>(
      `SELECT gm.group_id, u.id, u.name, u.email
       FROM group_members gm
       INNER JOIN users u ON u.id = gm.user_id
       WHERE gm.group_id IN (${placeholders})`,
      groupIds
    );

    const membersByGroup = new Map<number, Array<{ id: number; name: string; email: string }>>();
    for (const m of members) {
      const gid = Number(m.group_id);
      const list = membersByGroup.get(gid) ?? [];
      list.push({ id: Number(m.id), name: String(m.name), email: String(m.email) });
      membersByGroup.set(gid, list);
    }

    res.json(
      groups.map((g) => ({
        id: Number(g.id),
        name: String(g.name),
        created_by: Number(g.created_by),
        members: membersByGroup.get(Number(g.id)) ?? [],
      }))
    );
  } catch (err) {
    console.error('List groups error:', err);
    res.status(500).json({ error: 'Failed to fetch groups' });
  }
});

router.post('/', async (req, res) => {
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      'INSERT INTO expense_groups (name, created_by) VALUES (?, ?)',
      [parsed.data.name, req.user!.id]
    );
    const groupId = result.insertId;
    await conn.execute(
      'INSERT INTO group_members (group_id, user_id) VALUES (?, ?)',
      [groupId, req.user!.id]
    );
    await conn.commit();

    res.status(201).json({
      id: groupId,
      name: parsed.data.name,
      created_by: req.user!.id,
    });
  } catch (err) {
    await conn.rollback();
    console.error('Create group error:', err);
    res.status(500).json({ error: 'Failed to create group' });
  } finally {
    conn.release();
  }
});

router.get('/:id', async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    res.status(400).json({ error: 'Invalid group ID' });
    return;
  }

  if (!(await isGroupMember(groupId, req.user!.id))) {
    res.status(403).json({ error: 'You are not a member of this group' });
    return;
  }

  try {
    const [groupRows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, created_by FROM expense_groups WHERE id = ?',
      [groupId]
    );
    const group = groupRows[0];
    if (!group) {
      res.status(404).json({ error: 'Group not found' });
      return;
    }

    const [members] = await pool.execute<RowDataPacket[]>(
      `SELECT u.id, u.name, u.email
       FROM group_members gm
       INNER JOIN users u ON u.id = gm.user_id
       WHERE gm.group_id = ?
       ORDER BY u.name ASC`,
      [groupId]
    );

    const nameMap = new Map<number, string>();
    for (const m of members) {
      nameMap.set(Number(m.id), String(m.name));
    }

    const [splits] = await pool.execute<RowDataPacket[]>(
      `SELECT se.id, se.group_id, se.paid_by, u.name AS paid_by_name, se.description, se.total_amount, se.split_type, se.date
       FROM split_expenses se
       INNER JOIN users u ON u.id = se.paid_by
       WHERE se.group_id = ?
       ORDER BY se.date DESC, se.id DESC`,
      [groupId]
    );

    const [shares] = await pool.execute<RowDataPacket[]>(
      `SELECT ss.id, ss.split_expense_id, ss.user_id, u.name AS user_name, ss.amount_owed, ss.is_settled
       FROM split_shares ss
       INNER JOIN split_expenses se ON se.id = ss.split_expense_id
       INNER JOIN users u ON u.id = ss.user_id
       WHERE se.group_id = ?`,
      [groupId]
    );

    const sharesBySplit = new Map<number, Array<{
      id: number;
      split_expense_id: number;
      user_id: number;
      user_name: string;
      amount_owed: number;
      is_settled: boolean;
    }>>();

    const unsettledForSimplify: Array<{ paid_by: number; user_id: number; amount_owed: number }> = [];
    const payerBySplit = new Map<number, number>();
    for (const sp of splits) {
      payerBySplit.set(Number(sp.id), Number(sp.paid_by));
    }

    for (const sh of shares) {
      const splitId = Number(sh.split_expense_id);
      const isSettled = Boolean(sh.is_settled);
      const list = sharesBySplit.get(splitId) ?? [];
      list.push({
        id: Number(sh.id),
        split_expense_id: splitId,
        user_id: Number(sh.user_id),
        user_name: String(sh.user_name),
        amount_owed: Number(sh.amount_owed),
        is_settled: isSettled,
      });
      sharesBySplit.set(splitId, list);

      if (!isSettled) {
        const paidBy = payerBySplit.get(splitId);
        if (paidBy !== undefined) {
          unsettledForSimplify.push({
            paid_by: paidBy,
            user_id: Number(sh.user_id),
            amount_owed: Number(sh.amount_owed),
          });
        }
      }
    }

    res.json({
      id: Number(group.id),
      name: String(group.name),
      created_by: Number(group.created_by),
      members: members.map((m) => ({
        id: Number(m.id),
        name: String(m.name),
        email: String(m.email),
      })),
      splits: splits.map((sp) => ({
        id: Number(sp.id),
        group_id: Number(sp.group_id),
        paid_by: Number(sp.paid_by),
        paid_by_name: String(sp.paid_by_name),
        description: String(sp.description),
        total_amount: Number(sp.total_amount),
        split_type: sp.split_type,
        date: String(sp.date),
        shares: sharesBySplit.get(Number(sp.id)) ?? [],
      })),
      simplified_debts: simplifyDebt(unsettledForSimplify, nameMap),
    });
  } catch (err) {
    console.error('Get group detail error:', err);
    res.status(500).json({ error: 'Failed to fetch group details' });
  }
});

router.post('/:id/members', async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    res.status(400).json({ error: 'Invalid group ID' });
    return;
  }

  if (!(await isGroupMember(groupId, req.user!.id))) {
    res.status(403).json({ error: 'You are not a member of this group' });
    return;
  }

  const parsed = addMemberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email is required' });
    return;
  }

  try {
    const [users] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email FROM users WHERE email = ?',
      [parsed.data.email.toLowerCase()]
    );
    const targetUser = users[0];
    if (!targetUser) {
      res.status(404).json({ error: 'No registered user found with that email' });
      return;
    }

    await pool.execute(
      'INSERT IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)',
      [groupId, targetUser.id]
    );

    res.status(201).json({
      id: Number(targetUser.id),
      name: String(targetUser.name),
      email: String(targetUser.email),
    });
  } catch (err) {
    console.error('Add member error:', err);
    res.status(500).json({ error: 'Failed to add member' });
  }
});

router.post('/:id/splits', async (req, res) => {
  const groupId = Number(req.params.id);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    res.status(400).json({ error: 'Invalid group ID' });
    return;
  }

  if (!(await isGroupMember(groupId, req.user!.id))) {
    res.status(403).json({ error: 'You are not a member of this group' });
    return;
  }

  const parsed = createSplitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  const { description, total_amount, split_type, date } = parsed.data;
  const paidBy = parsed.data.paid_by ?? req.user!.id;
  const totalPaise = toPaise(total_amount);

  if (!(await isGroupMember(groupId, paidBy))) {
    res.status(400).json({ error: 'Payer must be a member of the group' });
    return;
  }

  try {
    const [memberRows] = await pool.execute<RowDataPacket[]>(
      'SELECT user_id FROM group_members WHERE group_id = ?',
      [groupId]
    );
    const groupMemberIds = new Set(memberRows.map((m) => Number(m.user_id)));

    const computedShares: Array<{ user_id: number; amount_owed: number; is_settled: boolean }> = [];

    if (split_type === 'equal') {
      const targetIds = parsed.data.member_ids ?? Array.from(groupMemberIds);
      for (const uid of targetIds) {
        if (!groupMemberIds.has(uid)) {
          res.status(400).json({ error: `User ${uid} is not a member of this group` });
          return;
        }
      }
      const paiseShares = splitEquallyInPaise(totalPaise, targetIds.length);
      targetIds.forEach((uid, idx) => {
        computedShares.push({
          user_id: uid,
          amount_owed: fromPaise(paiseShares[idx]!),
          is_settled: uid === paidBy,
        });
      });
    } else {
      const exactShares = parsed.data.exact_shares;
      if (!exactShares || exactShares.length === 0) {
        res.status(400).json({ error: 'exact_shares is required for exact split' });
        return;
      }
      let sumPaise = 0;
      for (const s of exactShares) {
        if (!groupMemberIds.has(s.user_id)) {
          res.status(400).json({ error: `User ${s.user_id} is not a member of this group` });
          return;
        }
        sumPaise += toPaise(s.amount_owed);
      }
      if (sumPaise !== totalPaise) {
        res.status(400).json({
          error: `Exact shares (${fromPaise(sumPaise)}) must sum to total amount (${fromPaise(totalPaise)})`,
        });
        return;
      }
      for (const s of exactShares) {
        computedShares.push({
          user_id: s.user_id,
          amount_owed: fromPaise(toPaise(s.amount_owed)),
          is_settled: s.user_id === paidBy || toPaise(s.amount_owed) === 0,
        });
      }
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [splitRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO split_expenses (group_id, paid_by, description, total_amount, split_type, date)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [groupId, paidBy, description, fromPaise(totalPaise), split_type, date]
      );
      const splitExpenseId = splitRes.insertId;

      for (const share of computedShares) {
        await conn.execute(
          `INSERT INTO split_shares (split_expense_id, user_id, amount_owed, is_settled)
           VALUES (?, ?, ?, ?)`,
          [splitExpenseId, share.user_id, share.amount_owed, share.is_settled]
        );
      }

      await conn.commit();
      res.status(201).json({ id: splitExpenseId });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error('Create split error:', err);
    res.status(500).json({ error: 'Failed to create split expense' });
  }
});

router.patch('/splits/:shareId/settle', async (req, res) => {
  const shareId = Number(req.params.shareId);
  if (!Number.isInteger(shareId) || shareId <= 0) {
    res.status(400).json({ error: 'Invalid share ID' });
    return;
  }

  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT ss.id, se.paid_by
       FROM split_shares ss
       INNER JOIN split_expenses se ON se.id = ss.split_expense_id
       WHERE ss.id = ?`,
      [shareId]
    );
    const share = rows[0];
    if (!share) {
      res.status(404).json({ error: 'Split share not found' });
      return;
    }

    if (Number(share.paid_by) !== req.user!.id) {
      res.status(403).json({ error: 'Only the payer of this expense can mark shares as settled' });
      return;
    }

    await pool.execute('UPDATE split_shares SET is_settled = TRUE WHERE id = ?', [shareId]);
    res.json({ id: shareId, is_settled: true });
  } catch (err) {
    console.error('Settle share error:', err);
    res.status(500).json({ error: 'Failed to settle share' });
  }
});

export default router;
