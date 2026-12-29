import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import type { ResultSetHeader } from 'mysql2';
import { pool } from './config/db.js';

dotenv.config();

async function seed() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const passwordHash = await bcrypt.hash('password123', 10);

    const [u1] = await conn.execute<ResultSetHeader>(
      `INSERT INTO users (name, email, password_hash, monthly_income)
       VALUES ('Aarav Sharma', 'aarav@example.com', ?, 95000.00)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [passwordHash]
    );
    const [u2] = await conn.execute<ResultSetHeader>(
      `INSERT INTO users (name, email, password_hash, monthly_income)
       VALUES ('Diya Patel', 'diya@example.com', ?, 82000.00)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [passwordHash]
    );
    const [u3] = await conn.execute<ResultSetHeader>(
      `INSERT INTO users (name, email, password_hash, monthly_income)
       VALUES ('Kabir Verma', 'kabir@example.com', ?, 76000.00)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [passwordHash]
    );

    const aaravId = u1.insertId;
    const diyaId = u2.insertId;
    const kabirId = u3.insertId;

    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const monthPrefix = `${yyyy}-${mm}`;

    // Sample expenses for Aarav
    const expenses = [
      ['Swiggy Dinner', 'Food & Dining', 640.0, `${monthPrefix}-03`, 'UPI', 'Biryani & dessert'],
      ['BigBasket Groceries', 'Groceries', 2450.5, `${monthPrefix}-05`, 'Credit Card', 'Weekly essentials'],
      ['Uber Airport Ride', 'Transport', 890.0, `${monthPrefix}-07`, 'UPI', null],
      ['BESCOM Electricity', 'Utilities', 1850.0, `${monthPrefix}-10`, 'Net Banking', 'Monthly bill'],
      ['BookMyShow IMAX', 'Entertainment', 1100.0, `${monthPrefix}-12`, 'Credit Card', 'Weekend movie'],
    ];

    for (const [title, category, amount, date, paymentMode, notes] of expenses) {
      await conn.execute(
        `INSERT INTO expenses (user_id, title, category, amount, date, payment_mode, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [aaravId, title, category, amount, date, paymentMode, notes]
      );
    }

    // Sample budgets for Aarav
    const budgets = [
      ['Food & Dining', 6000.0],
      ['Groceries', 8000.0],
      ['Transport', 3000.0],
      ['Entertainment', 1200.0],
    ];
    for (const [category, limit] of budgets) {
      await conn.execute(
        `INSERT INTO budgets (user_id, category, monthly_limit)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE monthly_limit = VALUES(monthly_limit)`,
        [aaravId, category, limit]
      );
    }

    // Sample subscriptions for Aarav
    const nextWeek = new Date(today.getTime() + 4 * 86400000);
    const nextWeekStr = nextWeek.toISOString().slice(0, 10);
    const nextMonth = new Date(today.getTime() + 18 * 86400000);
    const nextMonthStr = nextMonth.toISOString().slice(0, 10);

    await conn.execute(
      `INSERT INTO subscriptions (user_id, service_name, amount, billing_cycle, next_renewal_date, billing_day, is_active)
       VALUES (?, 'Netflix', 649.00, 'monthly', ?, ?, TRUE),
              (?, 'Spotify Duo', 149.00, 'monthly', ?, ?, TRUE),
              (?, 'Cult.fit', 1499.00, 'monthly', ?, ?, FALSE)`,
      [
        aaravId,
        nextWeekStr,
        nextWeek.getDate(),
        aaravId,
        nextMonthStr,
        nextMonth.getDate(),
        aaravId,
        nextMonthStr,
        nextMonth.getDate(),
      ]
    );

    // Sample group & split expenses
    const [grp] = await conn.execute<ResultSetHeader>(
      'INSERT INTO expense_groups (name, created_by) VALUES (?, ?)',
      ['Indiranagar Flat', aaravId]
    );
    const groupId = grp.insertId;

    await conn.execute(
      'INSERT INTO group_members (group_id, user_id) VALUES (?, ?), (?, ?), (?, ?)',
      [groupId, aaravId, groupId, diyaId, groupId, kabirId]
    );

    const [sp1] = await conn.execute<ResultSetHeader>(
      `INSERT INTO split_expenses (group_id, paid_by, description, total_amount, split_type, date)
       VALUES (?, ?, 'ACT Fibernet Wi-Fi', 1500.00, 'equal', ?)`,
      [groupId, aaravId, `${monthPrefix}-04`]
    );
    await conn.execute(
      `INSERT INTO split_shares (split_expense_id, user_id, amount_owed, is_settled)
       VALUES (?, ?, 500.00, TRUE), (?, ?, 500.00, FALSE), (?, ?, 500.00, FALSE)`,
      [sp1.insertId, aaravId, sp1.insertId, diyaId, sp1.insertId, kabirId]
    );

    await conn.commit();
    console.log('Seed completed! Demo login: aarav@example.com / password123');
  } catch (err) {
    await conn.rollback();
    console.error('Seed failed:', err);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

seed();
