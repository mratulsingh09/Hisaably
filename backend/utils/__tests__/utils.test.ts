import { describe, it, expect } from 'vitest';
import { simplifyDebt } from '../simplifyDebt.js';
import { splitEquallyInPaise, toPaise, fromPaise } from '../money.js';
import { advanceRenewalDate } from '../dates.js';
import { escapeCsvCell } from '../csv.js';

describe('simplifyDebt', () => {
  it('simplifies circular and multi-person debts greedily', () => {
    // A paid 300 for B, B paid 300 for C, C paid 300 for A -> net 0 for all
    const circular = simplifyDebt([
      { paid_by: 1, user_id: 2, amount_owed: 300 },
      { paid_by: 2, user_id: 3, amount_owed: 300 },
      { paid_by: 3, user_id: 1, amount_owed: 300 },
    ]);
    expect(circular).toEqual([]);
  });

  it('reduces multiple debts into minimal transfers', () => {
    const names = new Map<number, string>([
      [1, 'Aarav'],
      [2, 'Diya'],
      [3, 'Kabir'],
    ]);
    // Aarav paid 600 for Diya; Diya paid 200 for Kabir; Aarav paid 100 for Kabir
    // Net: Aarav +700, Diya -400, Kabir -300
    const result = simplifyDebt(
      [
        { paid_by: 1, user_id: 2, amount_owed: 600 },
        { paid_by: 2, user_id: 3, amount_owed: 200 },
        { paid_by: 1, user_id: 3, amount_owed: 100 },
      ],
      names
    );

    expect(result).toEqual([
      { from_user_id: 2, from_name: 'Diya', to_user_id: 1, to_name: 'Aarav', amount: 400 },
      { from_user_id: 3, from_name: 'Kabir', to_user_id: 1, to_name: 'Aarav', amount: 300 },
    ]);
  });

  it('ignores self-shares and zero amounts', () => {
    const result = simplifyDebt([
      { paid_by: 1, user_id: 1, amount_owed: 500 },
      { paid_by: 1, user_id: 2, amount_owed: 0 },
    ]);
    expect(result).toEqual([]);
  });
});

describe('splitEquallyInPaise (split rounding)', () => {
  it('distributes remainder paise so shares sum exactly to total', () => {
    const totalPaise = toPaise(100); // 10000 paise
    const shares = splitEquallyInPaise(totalPaise, 3);
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(totalPaise);
    expect(fromPaise(shares[0]!)).toBe(33.34);
  });

  it('handles odd paise totals like 10.01 across 4 people', () => {
    const totalPaise = toPaise(10.01); // 1001 paise
    const shares = splitEquallyInPaise(totalPaise, 4);
    expect(shares).toEqual([251, 250, 250, 250]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1001);
  });
});

describe('advanceRenewalDate', () => {
  it('handles month-end clamping and restores billing_day in longer months', () => {
    // Jan 31 -> Feb 28 (non-leap 2026) -> Mar 31
    const feb = advanceRenewalDate('2026-01-31', 'monthly', 31);
    expect(feb).toBe('2026-02-28');
    const mar = advanceRenewalDate(feb, 'monthly', 31);
    expect(mar).toBe('2026-03-31');
  });

  it('handles leap year Feb 29 for monthly and yearly', () => {
    const febLeap = advanceRenewalDate('2024-01-31', 'monthly', 31);
    expect(febLeap).toBe('2024-02-29');

    const nextYear = advanceRenewalDate('2024-02-29', 'yearly', 29);
    expect(nextYear).toBe('2025-02-28');
  });

  it('rolls over December to January', () => {
    expect(advanceRenewalDate('2026-12-15', 'monthly', 15)).toBe('2027-01-15');
  });
});

describe('escapeCsvCell', () => {
  it('escapes formula injection and quotes', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(escapeCsvCell('Lunch, "special"')).toBe('"Lunch, ""special"""');
  });
});
