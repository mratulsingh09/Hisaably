import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Pause, Play, Trash2, Repeat } from 'lucide-react';
import { api } from '../lib/api';
import { daysUntil, formatDate, formatINR, getTodayISO } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { SkeletonCard } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import type { BillingCycle, Subscription } from '../../../shared/types';

export function SubscriptionsPage() {
  const { showToast } = useToast();
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [serviceName, setServiceName] = useState('');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState(getTodayISO());

  const loadSubs = async () => {
    setLoading(true);
    try {
      const res = await api.get<Subscription[]>('/subscriptions');
      setSubs(res.data);
    } catch {
      showToast('Failed to load subscriptions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/subscriptions', {
        service_name: serviceName,
        amount: Number(amount),
        billing_cycle: billingCycle,
        next_renewal_date: nextRenewalDate,
      });
      showToast('Subscription added', 'success');
      setServiceName('');
      setAmount('');
      setShowForm(false);
      loadSubs();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Failed to add subscription';
      showToast(msg, 'error');
    }
  };

  const handleToggle = async (id: number) => {
    try {
      const res = await api.patch<{ id: number; is_active: boolean }>(`/subscriptions/${id}/toggle`);
      showToast(res.data.is_active ? 'Subscription resumed' : 'Subscription paused', 'info');
      loadSubs();
    } catch {
      showToast('Failed to toggle subscription', 'error');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.delete(`/subscriptions/${id}`);
      showToast('Subscription deleted', 'success');
      loadSubs();
    } catch {
      showToast('Failed to delete subscription', 'error');
    }
  };

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Subscriptions</h1>
          <p className="text-xs text-zinc-400">
            Recurring bills auto-logged at midnight IST on renewal
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Subscription
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="animate-fade-up grid gap-4 rounded-xl border border-[#27272a] bg-[#16161a] p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Service Name</label>
            <input
              type="text"
              required
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              placeholder="Netflix"
              className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Amount (₹)</label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="649"
              className="tabular-nums w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Billing Cycle</label>
            <select
              value={billingCycle}
              onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
              className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Next Renewal Date</label>
            <input
              type="date"
              required
              value={nextRenewalDate}
              onChange={(e) => setNextRenewalDate(e.target.value)}
              className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
            >
              Save Subscription
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-[#27272a] px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : subs.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-5 w-5" />}
          title="No subscriptions yet"
          description="Add your recurring SaaS, OTT, or utility subscriptions to track renewals."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subs.map((sub) => {
            const days = daysUntil(sub.next_renewal_date);
            return (
              <div
                key={sub.id}
                className={`rounded-xl border border-[#27272a] bg-[#16161a] p-5 transition-opacity ${
                  sub.is_active ? 'opacity-100' : 'opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-zinc-100">{sub.service_name}</h3>
                    <p className="text-xs capitalize text-zinc-500">{sub.billing_cycle}</p>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                      sub.is_active
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {sub.is_active ? 'Active' : 'Paused'}
                  </span>
                </div>

                <p className="tabular-nums mt-4 text-2xl font-semibold text-zinc-100">
                  {formatINR(Number(sub.amount))}
                </p>

                <p className="mt-1 text-xs text-zinc-400">
                  Next: {formatDate(sub.next_renewal_date)} ·{' '}
                  {days === 0 ? 'Due today' : days > 0 ? `Due in ${days}d` : `${Math.abs(days)}d ago`}
                </p>

                <div className="mt-4 flex items-center gap-2 border-t border-[#27272a] pt-3">
                  <button
                    type="button"
                    onClick={() => handleToggle(sub.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#27272a] px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
                  >
                    {sub.is_active ? (
                      <>
                        <Pause className="h-3 w-3" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" /> Resume
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(sub.id)}
                    className="ml-auto rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                    aria-label="Delete subscription"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
