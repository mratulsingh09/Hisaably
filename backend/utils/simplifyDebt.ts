import { fromPaise, toPaise } from './money.js';
import type { SimplifiedDebt } from '../../shared/types.js';

export interface UnsettledShareInput {
  paid_by: number;
  user_id: number;
  amount_owed: number;
}

/**
 * Greedy debt simplification from unsettled split shares.
 * Calculates net balance per user in integer paise, then matches largest
 * debtor with largest creditor until all balances are settled.
 */
export function simplifyDebt(
  shares: UnsettledShareInput[],
  nameMap?: Map<number, string>
): SimplifiedDebt[] {
  const netPaise = new Map<number, number>();

  for (const share of shares) {
    if (share.paid_by === share.user_id) continue;
    const paise = toPaise(share.amount_owed);
    if (paise <= 0) continue;

    // Payer is owed (+), participant owes (-)
    netPaise.set(share.paid_by, (netPaise.get(share.paid_by) ?? 0) + paise);
    netPaise.set(share.user_id, (netPaise.get(share.user_id) ?? 0) - paise);
  }

  const debtors: Array<{ userId: number; amount: number }> = [];
  const creditors: Array<{ userId: number; amount: number }> = [];

  for (const [userId, balance] of netPaise.entries()) {
    if (balance < 0) {
      debtors.push({ userId, amount: -balance });
    } else if (balance > 0) {
      creditors.push({ userId, amount: balance });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount || a.userId - b.userId);
  creditors.sort((a, b) => b.amount - a.amount || a.userId - b.userId);

  const result: SimplifiedDebt[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]!;
    const creditor = creditors[j]!;
    const settled = Math.min(debtor.amount, creditor.amount);

    if (settled > 0) {
      result.push({
        from_user_id: debtor.userId,
        from_name: nameMap?.get(debtor.userId),
        to_user_id: creditor.userId,
        to_name: nameMap?.get(creditor.userId),
        amount: fromPaise(settled),
      });
    }

    debtor.amount -= settled;
    creditor.amount -= settled;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return result;
}
