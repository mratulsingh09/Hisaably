import { useEffect, useState, type FormEvent } from 'react';
import { Users, Plus, UserPlus, CheckCircle2, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, getTodayISO } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SkeletonCard } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import type { ExpenseGroup, GroupDetail, SplitType } from '../../../shared/types';

export function GroupsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [groups, setGroups] = useState<ExpenseGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [groupDetail, setGroupDetail] = useState<GroupDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [newGroupName, setNewGroupName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');

  // Split form
  const [showSplitForm, setShowSplitForm] = useState(false);
  const [description, setDescription] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [splitDate, setSplitDate] = useState(getTodayISO());
  const [exactAmounts, setExactAmounts] = useState<Record<number, string>>({});

  const loadGroups = async (selectId?: number) => {
    setLoading(true);
    try {
      const res = await api.get<ExpenseGroup[]>('/groups');
      setGroups(res.data);
      const targetId = selectId ?? selectedGroupId ?? res.data[0]?.id ?? null;
      setSelectedGroupId(targetId);
      if (targetId) {
        const detail = await api.get<GroupDetail>(`/groups/${targetId}`);
        setGroupDetail(detail.data);
      } else {
        setGroupDetail(null);
      }
    } catch {
      showToast('Failed to load groups', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectGroup = async (id: number) => {
    setSelectedGroupId(id);
    try {
      const detail = await api.get<GroupDetail>(`/groups/${id}`);
      setGroupDetail(detail.data);
    } catch {
      showToast('Failed to load group details', 'error');
    }
  };

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    try {
      const res = await api.post<{ id: number }>('/groups', { name: newGroupName.trim() });
      setNewGroupName('');
      showToast('Group created', 'success');
      await loadGroups(res.data.id);
    } catch {
      showToast('Failed to create group', 'error');
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !memberEmail.trim()) return;
    try {
      await api.post(`/groups/${selectedGroupId}/members`, { email: memberEmail.trim() });
      setMemberEmail('');
      showToast('Member added to group', 'success');
      await handleSelectGroup(selectedGroupId);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Failed to add member';
      showToast(msg, 'error');
    }
  };

  const handleCreateSplit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !groupDetail) return;

    const payload: Record<string, unknown> = {
      description,
      total_amount: Number(totalAmount),
      split_type: splitType,
      date: splitDate,
    };

    if (splitType === 'exact') {
      payload.exact_shares = groupDetail.members.map((m) => ({
        user_id: m.id,
        amount_owed: Number(exactAmounts[m.id] || 0),
      }));
    }

    try {
      await api.post(`/groups/${selectedGroupId}/splits`, payload);
      showToast('Split expense added', 'success');
      setDescription('');
      setTotalAmount('');
      setExactAmounts({});
      setShowSplitForm(false);
      await handleSelectGroup(selectedGroupId);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Failed to create split';
      showToast(msg, 'error');
    }
  };

  const handleSettleShare = async (shareId: number) => {
    if (!selectedGroupId) return;
    try {
      await api.patch(`/groups/splits/${shareId}/settle`);
      showToast('Share marked as settled', 'success');
      await handleSelectGroup(selectedGroupId);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        'Failed to settle share';
      showToast(msg, 'error');
    }
  };

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-3">
        <SkeletonCard className="h-48" />
        <SkeletonCard className="h-64 lg:col-span-2" />
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Groups &amp; Splits</h1>
          <p className="text-xs text-zinc-400">Split bills and simplify group settlements</p>
        </div>

        <form onSubmit={handleCreateGroup} className="flex items-center gap-2">
          <input
            type="text"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="New group name"
            className="rounded-lg border border-[#27272a] bg-[#16161a] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Group
          </button>
        </form>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No groups yet"
          description="Create a group above to start splitting bills with friends or roommates."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Group List */}
          <div className="space-y-2 rounded-xl border border-[#27272a] bg-[#16161a] p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Your Groups
            </h2>
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => handleSelectGroup(g.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                  selectedGroupId === g.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200'
                }`}
              >
                <span className="font-medium">{g.name}</span>
                <span className="text-xs text-zinc-500">{g.members.length} members</span>
              </button>
            ))}
          </div>

          {/* Group Detail */}
          {groupDetail && (
            <div className="space-y-6 lg:col-span-2">
              {/* Members & Add Member */}
              <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">{groupDetail.name}</h2>
                    <p className="text-xs text-zinc-400">
                      Members: {groupDetail.members.map((m) => m.name).join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSplitForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Split Expense
                  </button>
                </div>

                <form onSubmit={handleAddMember} className="mt-4 flex items-center gap-2">
                  <input
                    type="email"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="Add registered user by email"
                    className="flex-1 rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </form>
              </div>

              {/* Split Expense Form */}
              {showSplitForm && (
                <form
                  onSubmit={handleCreateSplit}
                  className="animate-fade-up space-y-4 rounded-xl border border-[#27272a] bg-[#16161a] p-5"
                >
                  <h3 className="text-sm font-semibold text-zinc-100">New Split Expense</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Description</label>
                      <input
                        type="text"
                        required
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Electricity Bill"
                        className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Total Amount (₹)</label>
                      <input
                        type="number"
                        required
                        min="0.01"
                        step="0.01"
                        value={totalAmount}
                        onChange={(e) => setTotalAmount(e.target.value)}
                        placeholder="1500"
                        className="tabular-nums w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Split Type</label>
                      <select
                        value={splitType}
                        onChange={(e) => setSplitType(e.target.value as SplitType)}
                        className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
                      >
                        <option value="equal">Equal</option>
                        <option value="exact">Exact</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Date</label>
                      <input
                        type="date"
                        required
                        value={splitDate}
                        onChange={(e) => setSplitDate(e.target.value)}
                        className="w-full rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2 text-sm text-zinc-100"
                      />
                    </div>
                  </div>

                  {splitType === 'exact' && (
                    <div className="space-y-2 rounded-lg border border-[#27272a] bg-[#0d0d0f] p-3">
                      <p className="text-xs font-medium text-zinc-400">Exact share per member (₹)</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {groupDetail.members.map((m) => (
                          <div key={m.id} className="flex items-center justify-between gap-2">
                            <span className="text-xs text-zinc-300">{m.name}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={exactAmounts[m.id] ?? ''}
                              onChange={(e) =>
                                setExactAmounts((prev) => ({ ...prev, [m.id]: e.target.value }))
                              }
                              placeholder="0.00"
                              className="tabular-nums w-28 rounded border border-[#27272a] bg-[#16161a] px-2 py-1 text-xs text-zinc-100"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
                    >
                      Save Split
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSplitForm(false)}
                      className="rounded-lg border border-[#27272a] px-4 py-2 text-xs text-zinc-400"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Settlement Map + Text List */}
              <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
                <h3 className="mb-3 text-sm font-semibold text-zinc-100">Settlement Map</h3>
                {groupDetail.simplified_debts.length === 0 ? (
                  <p className="text-xs text-emerald-400">
                    All balances are settled in this group.
                  </p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {/* Visual Node-Arrow SVG Map */}
                    <div className="flex items-center justify-center rounded-lg border border-[#27272a] bg-[#0d0d0f] p-3">
                      <svg viewBox="0 0 320 220" className="h-52 w-full max-w-xs">
                        <defs>
                          <marker
                            id="arrow"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="6"
                            markerHeight="6"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
                          </marker>
                        </defs>
                        {(() => {
                          const members = groupDetail.members;
                          const cx = 160;
                          const cy = 110;
                          const r = 74;
                          const pos = new Map<number, { x: number; y: number }>();
                          members.forEach((m, idx) => {
                            const angle = (2 * Math.PI * idx) / Math.max(1, members.length) - Math.PI / 2;
                            pos.set(m.id, {
                              x: cx + r * Math.cos(angle),
                              y: cy + r * Math.sin(angle),
                            });
                          });

                          return (
                            <>
                              {groupDetail.simplified_debts.map((d, i) => {
                                const from = pos.get(d.from_user_id);
                                const to = pos.get(d.to_user_id);
                                if (!from || !to) return null;
                                const mx = (from.x + to.x) / 2;
                                const my = (from.y + to.y) / 2;
                                return (
                                  <g key={i}>
                                    <line
                                      x1={from.x}
                                      y1={from.y}
                                      x2={to.x}
                                      y2={to.y}
                                      stroke="#34d399"
                                      strokeWidth="1.5"
                                      strokeOpacity="0.7"
                                      markerEnd="url(#arrow)"
                                    />
                                    <rect
                                      x={mx - 26}
                                      y={my - 9}
                                      width="52"
                                      height="18"
                                      rx="4"
                                      fill="#16161a"
                                      stroke="#27272a"
                                    />
                                    <text
                                      x={mx}
                                      y={my + 3}
                                      textAnchor="middle"
                                      fill="#e4e4e7"
                                      fontSize="9"
                                    >
                                      {formatINR(d.amount)}
                                    </text>
                                  </g>
                                );
                              })}
                              {members.map((m) => {
                                const p = pos.get(m.id)!;
                                return (
                                  <g key={m.id}>
                                    <circle
                                      cx={p.x}
                                      cy={p.y}
                                      r="18"
                                      fill="#16161a"
                                      stroke="#3f3f46"
                                      strokeWidth="1.5"
                                    />
                                    <text
                                      x={p.x}
                                      y={p.y + 3}
                                      textAnchor="middle"
                                      fill="#f4f4f5"
                                      fontSize="9"
                                      fontWeight="600"
                                    >
                                      {m.name.split(' ')[0]}
                                    </text>
                                  </g>
                                );
                              })}
                            </>
                          );
                        })()}
                      </svg>
                    </div>

                    {/* Text List */}
                    <div className="space-y-2">
                      {groupDetail.simplified_debts.map((d, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg border border-[#27272a] bg-[#0d0d0f] px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5 text-zinc-200">
                            <span className="font-medium text-rose-400">{d.from_name}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                            <span className="font-medium text-emerald-400">{d.to_name}</span>
                          </div>
                          <span className="tabular-nums font-semibold text-zinc-100">
                            {formatINR(d.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Split Expenses History */}
              <div className="rounded-xl border border-[#27272a] bg-[#16161a] p-5">
                <h3 className="mb-3 text-sm font-semibold text-zinc-100">Split Expenses</h3>
                {groupDetail.splits.length === 0 ? (
                  <p className="text-xs text-zinc-500">No split expenses recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {groupDetail.splits.map((sp) => (
                      <div
                        key={sp.id}
                        className="rounded-lg border border-[#27272a] bg-[#0d0d0f] p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-zinc-100">{sp.description}</p>
                            <p className="text-xs text-zinc-500">
                              Paid by {sp.paid_by_name} · {formatDate(sp.date)} · {sp.split_type}
                            </p>
                          </div>
                          <span className="tabular-nums text-sm font-semibold text-zinc-100">
                            {formatINR(Number(sp.total_amount))}
                          </span>
                        </div>

                        <div className="mt-3 space-y-1.5 border-t border-[#27272a] pt-2.5">
                          {sp.shares.map((sh) => (
                            <div
                              key={sh.id}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-zinc-300">{sh.user_name}</span>
                              <div className="flex items-center gap-2">
                                <span className="tabular-nums text-zinc-400">
                                  {formatINR(Number(sh.amount_owed))}
                                </span>
                                {sh.is_settled ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                                    <CheckCircle2 className="h-3 w-3" /> Settled
                                  </span>
                                ) : sp.paid_by === user?.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleSettleShare(sh.id)}
                                    className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-200 hover:bg-emerald-500 hover:text-zinc-950"
                                  >
                                    Mark Settled
                                  </button>
                                ) : (
                                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-400">
                                    Unsettled
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
