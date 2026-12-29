import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  Flame,
  CalendarClock,
  Scale,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Plus,
} from 'lucide-react';
import { api } from '../lib/api';
import { daysUntil, formatDate, formatINR, getCurrentMonth } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { SkeletonCard } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import type {
  BudgetWithSpend,
  Expense,
  ExpenseGroup,
  GroupDetail,
  Subscription,
} from '../../../shared/types';

export function OverviewPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budgets, setBudgets] = useState<BudgetWithSpend[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [netGroupBalance, setNetGroupBalance] = useState(0);

  const month = getCurrentMonth();

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [expRes, budRes, subRes, grpRes] = await Promise.all([
          api.get<Expense[]>(`/expenses?month=${month}`),
          api.get<BudgetWithSpend[]>(`/budgets?month=${month}`),
          api.get<Subscription[]>('/subscriptions'),
          api.get<ExpenseGroup[]>('/groups'),
        ]);

        if (!active) return;
        setExpenses(expRes.data);
        setBudgets(budRes.data);
        setSubscriptions(subRes.data);

        // Compute net group balance for current user across all groups
        const details = await Promise.all(
          grpRes.data.map((g) => api.get<GroupDetail>(`/groups/${g.id}`).then((r) => r.data))
        );
        if (!active) return;

        let net = 0;
        for (const g of details) {
          for (const d of g.simplified_debts) {
            if (d.to_user_id === user?.id) net += d.amount;
            if (d.from_user_id === user?.id) net -= d.amount;
          }
        }
        setNetGroupBalance(net);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [month, user?.id]);

  const now = new Date();
  const dayOfMonth = Math.max(1, now.getDate());
  const daysInCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  const spentThisMonth = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const dailyBurnRate = spentThisMonth / dayOfMonth;
  const projectedMonthSpend = dailyBurnRate * daysInCurrentMonth;
  const monthlyIncome = Number(user?.monthly_income ?? 0);

  const activeSubs = subscriptions.filter((s) => s.is_active);
  const renewalsIn7Days = activeSubs.filter((s) => {
    const d = daysUntil(s.next_renewal_date);
    return d >= 0 && d <= 7;
  });
  const renewalsIn30Days = activeSubs
    .filter((s) => {
      const d = daysUntil(s.next_renewal_date);
      return d >= 0 && d <= 30;
    })
    .sort((a, b) => a.next_renewal_date.localeCompare(b.next_renewal_date));

  const renewals7Total = renewalsIn7Days.reduce((s, r) => s + Number(r.amount), 0);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <SkeletonCard className="h-64" />
          <SkeletonCard className="h-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Welcome back, {user?.name?.split(' ')[0] ?? 'there'}
          </h1>
          <p className="text-xs text-zinc-400">Financial pulse for {month}</p>
        </div>
        <Link
          to="/transactions"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-zinc-950 transition-colors hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Expense
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Spent this month</span>
            <TrendingUp className="h-4 w-4 text-zinc-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-zinc-100">
            {formatINR(spentThisMonth)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">{expenses.length} transactions</p>
        </div>

        <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Daily burn rate</span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-zinc-100">
            {formatINR(dailyBurnRate)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Day {dayOfMonth} of {daysInCurrentMonth}</p>
        </div>

        <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Renewals in 7 days</span>
            <CalendarClock className="h-4 w-4 text-zinc-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-zinc-100">
            {formatINR(renewals7Total)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {renewalsIn7Days.length} upcoming {renewalsIn7Days.length === 1 ? 'renewal' : 'renewals'}
          </p>
        </div>

        <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Net group balance</span>
            <Scale className="h-4 w-4 text-zinc-500" />
          </div>
          <p
            className={`tabular-nums mt-2 text-2xl font-semibold ${
              netGroupBalance > 0
                ? 'text-emerald-400'
                : netGroupBalance < 0
                  ? 'text-rose-400'
                  : 'text-zinc-100'
            }`}
          >
            {netGroupBalance >= 0 ? '+' : ''}
            {formatINR(netGroupBalance)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {netGroupBalance > 0
              ? 'Owed to you'
              : netGroupBalance < 0
                ? 'You owe groups'
                : 'All settled'}
          </p>
        </div>
      </div>

      {/* Projected Spend vs Monthly Income */}
      <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Projected Month Spend vs Income</h2>
            <p className="text-xs text-zinc-400">
              Based on your current daily burn rate of {formatINR(dailyBurnRate)}/day
            </p>
          </div>
          <div className="tabular-nums text-right text-sm">
            <span className="font-semibold text-zinc-100">{formatINR(projectedMonthSpend)}</span>
            <span className="text-zinc-500"> / {formatINR(monthlyIncome)}</span>
          </div>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              monthlyIncome > 0 && projectedMonthSpend > monthlyIncome
                ? 'bg-rose-500'
                : monthlyIncome > 0 && projectedMonthSpend >= monthlyIncome * 0.8
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
            }`}
            style={{
              width: `${
                monthlyIncome > 0 ? Math.min(100, (projectedMonthSpend / monthlyIncome) * 100) : 0
              }%`,
            }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Budget vs Actual */}
        <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
          <h2 className="mb-4 text-sm font-semibold text-zinc-100">Budget vs Actual</h2>
          {budgets.length === 0 ? (
            <EmptyState
              icon={<AlertTriangle className="h-5 w-5" />}
              title="No budgets set"
              description="Set category budgets in Transactions to track spending limits."
            />
          ) : (
            <div className="space-y-4">
              {budgets.map((b) => {
                const limit = Number(b.monthly_limit);
                const spent = Number(b.spent);
                const pct = limit > 0 ? (spent / limit) * 100 : 0;
                const isOver = pct > 100;
                const isWarn = !isOver && pct >= 80;

                return (
                  <div key={b.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-zinc-200">{b.category}</span>
                        {isOver ? (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-400">
                            <XCircle className="h-3 w-3" /> Over budget
                          </span>
                        ) : isWarn ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
                            <AlertTriangle className="h-3 w-3" /> {Math.round(pct)}% used
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> On track
                          </span>
                        )}
                      </div>
                      <span className="tabular-nums text-zinc-400">
                        {formatINR(spent)} / {formatINR(limit)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isOver ? 'bg-rose-500' : isWarn ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 30-Day Renewal Timeline */}
        <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
          <h2 className="mb-4 text-sm font-semibold text-zinc-100">30-Day Renewal Timeline</h2>
          {renewalsIn30Days.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-5 w-5" />}
              title="No upcoming renewals"
              description="Active subscriptions renewing in the next 30 days will appear here."
            />
          ) : (
            <div className="space-y-3">
              {renewalsIn30Days.map((sub) => {
                const days = daysUntil(sub.next_renewal_date);
                return (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-zinc-200">{sub.service_name}</p>
                      <p className="text-xs text-zinc-500">
                        {formatDate(sub.next_renewal_date)} ·{' '}
                        <span className={days <= 3 ? 'text-amber-400' : 'text-zinc-400'}>
                          {days === 0 ? 'Due today' : `Due in ${days} ${days === 1 ? 'day' : 'days'}`}
                        </span>
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-semibold text-zinc-100">
                      {formatINR(Number(sub.amount))}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
