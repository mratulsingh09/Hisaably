import type { BillingCycle } from '../../shared/types.js';

/**
 * Returns today's date in Asia/Kolkata as YYYY-MM-DD.
 */
export function getTodayIST(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Returns the number of days in a given (1-indexed) month and year.
 */
export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/**
 * Advances a YYYY-MM-DD renewal date by one billing cycle, clamping to the
 * last day of the target month when `billingDay` exceeds that month's length
 * (e.g. billingDay=31 in Feb -> Feb 28/29, then Mar 31).
 */
export function advanceRenewalDate(
  currentDateStr: string,
  billingCycle: BillingCycle,
  billingDay: number
): string {
  const parts = currentDateStr.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;

  let targetYear = year;
  let targetMonth = month;

  if (billingCycle === 'monthly') {
    targetMonth += 1;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
  } else {
    targetYear += 1;
  }

  const maxDay = daysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(Math.max(1, billingDay), maxDay);

  const yyyy = String(targetYear).padStart(4, '0');
  const mm = String(targetMonth).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
