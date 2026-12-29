import { useEffect, useState, type FormEvent } from 'react';
import { Download, Plus, Pencil, Trash2, Receipt, Target } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, getCurrentMonth, getTodayISO } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { SkeletonRow } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_MODES,
  type BudgetWithSpend,
  type Expense,
} from '../../../shared/types';

export function TransactionsPage() {
  const { showToast } = useToast();
  const [month, setMonth] = useState(getCurrentMonth());
  const [categoryFilter, setCategoryFilter] = useState('');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgets, setBudgets] = useState<BudgetWithSpend[]>([]);
  const [loading, setLoading] = useState(true);

  // Expense form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [paymentMode, setPaymentMode] = useState<string>(PAYMENT_MODES[0]);
  const [notes, setNotes] = useState('');

  // Budget form state
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [budgetCategory, setBudgetCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [budgetLimit, setBudgetLimit] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (month) params.set('month', month);
      if (categoryFilter) params.set('category', categoryFilter);

      const [expRes, budRes] = await Promise.all([
        api.get<Expense[]>(`/expenses?${params.toString()}`),
        api.get<BudgetWithSpend[]>(`/budgets?month=${month}`),
      ]);
      setExpenses(expRes.data);
      setBudgets(budRes.data);
    } catch {
      showToast('Failed to load transactions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, categoryFilter]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount('');
    setDate(getTodayISO());
    setPaymentMode(PAYMENT_MODES[0]);
    setNotes('');
    setShowForm(false);
  };

  const handleEdit = (exp: Expense) => {
    setEditingId(exp.id);
    setTitle(exp.title);
    setCategory(exp.category);
    setAmount(String(exp.amount));
    setDate(exp.date);
    setPaymentMode(exp.payment_mode);
    setNotes(exp.notes ?? '');
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      title,
      category,
      amount: Number(amount),
      date,
      payment_mode: paymentMode,
      notes: notes.trim() || null,
    };

    try {
      if (editingId) {
        await api.put(`/expenses/${editingId}`, payload);
        showToast('Expense updated', 'success');
      } else {
        await api.post('/expenses', payload);
        showToast('Expense added', 'success');
      }
      resetForm();
      loadData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Failed to save expense';
      showToast(msg, 'error');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.delete(`/expenses/${id}`);
      showToast('Expense deleted', 'success');
      loadData();
    } catch {
      showToast('Failed to delete expense', 'error');
    }
  };

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/budgets', {
        category: budgetCategory,
        monthly_limit: Number(budgetLimit),
      });
      showToast('Budget saved', 'success');
      setShowBudgetForm(false);
      setBudgetLimit('');
      loadData();
    } catch {
      showToast('Failed to save budget', 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get(`/expenses/export?month=${month}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `hisaably-expenses-${month}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('CSV exported', 'success');
    } catch {
      showToast('Failed to export CSV', 'error');
    }
  };

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Transactions</h1>
          <p className="text-xs text-zinc-400">Track expenses, category budgets &amp; CSV exports</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBudgetForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#16161a] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800/60"
          >
            <Target className="h-3.5 w-3.5 text-amber-400" />
            Set Budget
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#16161a] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800/60"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Expense
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#27272a] bg-[#16161a] p-4">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-zinc-400">Month</label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-1.5 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-zinc-400">Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-1.5 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {budgets.length > 0 && (
          <div className="ml-auto text-right">
            <p className="text-[11px] text-zinc-400">Active Budgets</p>
            <p className="tabular-nums text-xs font-medium text-zinc-200">
              {budgets.length} categories tracked
            </p>
          </div>
        )}
      </div>

      {/* Budget Form */}
      {showBudgetForm && (
        <form
          onSubmit={handleSaveBudget}
          className="animate-fade-up grid gap-3 rounded-xl border border-[#27272a] bg-[#16161a] p-4 sm:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Category</label>
            <select
              value={budgetCategory}
              onChange={(e) => setBudgetCategory(e.target.value)}
              className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-xs text-zinc-100"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Monthly Limit (₹)</label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              placeholder="5000"
              className="tabular-nums w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
            >
              Save Budget
            </button>
            <button
              type="button"
              onClick={() => setShowBudgetForm(false)}
              className="rounded-lg border border-[#27272a] px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Expense Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="animate-fade-up space-y-4 rounded-xl border border-[#27272a] bg-[#16161a] p-5"
        >
          <h2 className="text-sm font-semibold text-zinc-100">
            {editingId ? 'Edit Expense' : 'New Expense'}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Swiggy Dinner"
                className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Amount (₹)</label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450.00"
                className="tabular-nums w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Notes (optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
            >
              {editingId ? 'Update Expense' : 'Save Expense'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-[#27272a] px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Expense List */}
      <div className="overflow-hidden rounded-xl border border-[#27272a] bg-[#16161a]">
        {loading ? (
          <div>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="No expenses found"
            description="Add an expense or adjust your month/category filters."
          />
        ) : (
          <div className="divide-y divide-[#27272a]">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-zinc-900/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-zinc-100">{exp.title}</p>
                    <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                      {exp.category}
                    </span>
                    {exp.subscription_id && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                        Auto
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {formatDate(exp.date)} · {exp.payment_mode}
                    {exp.notes ? ` · ${exp.notes}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-sm font-semibold text-zinc-100">
                    {formatINR(Number(exp.amount))}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleEdit(exp)}
                    className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                    aria-label="Edit expense"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(exp.id)}
                    className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                    aria-label="Delete expense"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
