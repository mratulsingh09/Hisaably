export type BillingCycle = 'monthly' | 'yearly';
export type SplitType = 'equal' | 'exact';

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Utilities',
  'Rent & Housing',
  'Subscriptions',
  'Entertainment',
  'Shopping',
  'Healthcare',
  'Education',
  'Travel',
  'Other',
] as const;

export const PAYMENT_MODES = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Cash',
  'Wallet',
] as const;

export interface User {
  id: number;
  name: string;
  email: string;
  monthly_income: number;
  created_at?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Expense {
  id: number;
  user_id: number;
  title: string;
  category: string;
  amount: number;
  date: string; // YYYY-MM-DD
  payment_mode: string;
  notes: string | null;
  subscription_id: number | null;
}

export interface Subscription {
  id: number;
  user_id: number;
  service_name: string;
  amount: number;
  billing_cycle: BillingCycle;
  next_renewal_date: string; // YYYY-MM-DD
  billing_day: number;
  is_active: boolean;
}

export interface BudgetWithSpend {
  id: number;
  user_id: number;
  category: string;
  monthly_limit: number;
  spent: number;
}

export interface GroupMember {
  id: number;
  name: string;
  email: string;
}

export interface ExpenseGroup {
  id: number;
  name: string;
  created_by: number;
  members: GroupMember[];
}

export interface SplitShare {
  id: number;
  split_expense_id: number;
  user_id: number;
  user_name?: string;
  amount_owed: number;
  is_settled: boolean;
}

export interface SplitExpense {
  id: number;
  group_id: number;
  paid_by: number;
  paid_by_name?: string;
  description: string;
  total_amount: number;
  split_type: SplitType;
  date: string; // YYYY-MM-DD
  shares: SplitShare[];
}

export interface SimplifiedDebt {
  from_user_id: number;
  from_name?: string;
  to_user_id: number;
  to_name?: string;
  amount: number;
}

export interface GroupDetail extends ExpenseGroup {
  splits: SplitExpense[];
  simplified_debts: SimplifiedDebt[];
}
