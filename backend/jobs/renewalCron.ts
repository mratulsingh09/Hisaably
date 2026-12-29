import cron from 'node-cron';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../config/db.js';
import { advanceRenewalDate, getTodayIST } from '../utils/dates.js';
import type { BillingCycle } from '../../shared/types.js';

/**
 * Processes all active subscriptions whose next_renewal_date <= today (IST).
 * Catches up missed cycles one by one, inserting into expenses with INSERT IGNORE
 * (relying on UNIQUE(subscription_id, date) to never double-charge) and advancing
 * next_renewal_date using billing_day.
 */
export async function processDueRenewals(todayStr: string = getTodayIST()): Promise<number> {
  let processedCount = 0;

  const [dueSubs] = await pool.execute<RowDataPacket[]>(
    `SELECT id, user_id, service_name, amount, billing_cycle, next_renewal_date, billing_day
     FROM subscriptions
     WHERE is_active = TRUE AND next_renewal_date <= ?`,
    [todayStr]
  );

  for (const sub of dueSubs) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      let currentDue = String(sub.next_renewal_date);
      const billingCycle = sub.billing_cycle as BillingCycle;
      const billingDay = Number(sub.billing_day);

      while (currentDue <= todayStr) {
        await conn.execute(
          `INSERT IGNORE INTO expenses (user_id, title, category, amount, date, payment_mode, notes, subscription_id)
           VALUES (?, ?, 'Subscriptions', ?, ?, 'Auto-Debit', 'Auto-logged from subscription renewal', ?)`,
          [sub.user_id, sub.service_name, sub.amount, currentDue, sub.id]
        );
        currentDue = advanceRenewalDate(currentDue, billingCycle, billingDay);
        processedCount++;
      }

      await conn.execute(
        'UPDATE subscriptions SET next_renewal_date = ? WHERE id = ?',
        [currentDue, sub.id]
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      console.error(`Failed to process renewal for subscription ${sub.id}:`, err);
    } finally {
      conn.release();
    }
  }

  return processedCount;
}

export function startRenewalCron(): void {
  // Run once at startup to catch up any missed cycles
  processDueRenewals()
    .then((count) => {
      if (count > 0) {
        console.log(`[RenewalCron] Startup catch-up processed ${count} renewal(s).`);
      }
    })
    .catch((err) => {
      console.error('[RenewalCron] Startup catch-up failed:', err);
    });

  // Schedule daily at 00:00 Asia/Kolkata
  cron.schedule(
    '0 0 * * *',
    () => {
      processDueRenewals()
        .then((count) => {
          console.log(`[RenewalCron] Midnight run processed ${count} renewal(s).`);
        })
        .catch((err) => {
          console.error('[RenewalCron] Midnight run failed:', err);
        });
    },
    { timezone: 'Asia/Kolkata' }
  );
}
