import React, { useMemo, useState } from 'react';
import {
  Brain,
  Search,
  Plus,
  Pin,
  Trash2,
  Download,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  Check,
  X,
  RefreshCw,
} from 'lucide-react';
import type { ConfirmActionState, MemoryCategory, PersonalMemoryItem } from '../types';

interface MemoryAuditIssue {
  memoryId: string;
  severity: 'low' | 'medium' | 'high';
  issueType: 'conflict' | 'assumption' | 'outdated' | 'sensitive_unflagged';
  explanation: string;
  suggestedFix: string;
}

interface PersonalMemoryViewProps {
  memories: PersonalMemoryItem[];
  onAddMemory: (item: Omit<PersonalMemoryItem, 'id' | 'updatedAt'>) => void;
  onUpdateMemory: (id: string, patch: Partial<PersonalMemoryItem>) => void;
  onDeleteMemory: (id: string) => void;
  onRequestConfirm: (action: ConfirmActionState) => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: Array<{ id: MemoryCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'personal', label: 'Personal' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'business', label: 'Business' },
  { id: 'projects', label: 'Projects' },
  { id: 'goals', label: 'Goals' },
  { id: 'dates', label: 'Important Dates' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'travel', label: 'Travel' },
  { id: 'decisions', label: 'Decisions' },
  { id: 'instructions', label: 'Work Rules' },
];

export const PersonalMemoryView: React.FC<PersonalMemoryViewProps> = ({
  memories,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onRequestConfirm,
  onNotify,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<MemoryCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preferences');
  const [newFact, setNewFact] = useState('');
  const [newKind, setNewKind] = useState<'fact' | 'assumption'>('fact');
  const [newSensitive, setNewSensitive] = useState(false);
  const [newPinned, setNewPinned] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFact, setEditFact] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('preferences');
  const [editKind, setEditKind] = useState<'fact' | 'assumption'>('fact');

  const [auditing, setAuditing] = useState(false);
  const [auditSummary, setAuditSummary] = useState<string | null>(null);
  const [auditIssues, setAuditIssues] = useState<MemoryAuditIssue[]>([]);

  const stats = useMemo(() => {
    const facts = memories.filter((m) => m.kind === 'fact').length;
    const assumptions = memories.filter((m) => m.kind === 'assumption').length;
    const pinned = memories.filter((m) => m.pinned).length;
    const sensitive = memories.filter((m) => m.sensitive).length;
    return { total: memories.length, facts, assumptions, pinned, sensitive };
  }, [memories]);

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...memories]
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
      .filter((m) => {
        if (selectedCategory !== 'all' && m.category !== selectedCategory) return false;
        if (!q) return true;
        return `${m.category} ${m.fact} ${m.kind}`.toLowerCase().includes(q);
      });
  }, [memories, selectedCategory, searchQuery]);

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFact.trim();
    if (!cleaned) return;

    const commit = () => {
      onAddMemory({
        category: newCategory,
        fact: cleaned,
        kind: newKind,
        source: 'user_stated',
        sensitive: newSensitive,
        pinned: newPinned,
      });
      setNewFact('');
      setNewSensitive(false);
      setNewPinned(false);
    };

    if (newSensitive) {
      onRequestConfirm({
        title: 'Store Sensitive Personal Memory',
        description:
          'You marked this entry as sensitive. Confirm that you want MOE to retain it inside your encrypted local device vault.',
        details: [
          { label: 'Category', value: newCategory },
          { label: 'Classification', value: `${newKind === 'fact' ? 'Verified Fact' : 'Assumption'} · Sensitive` },
          { label: 'Memory', value: cleaned },
        ],
        confirmLabel: 'Approve & Store Locally',
        onConfirm: commit,
      });
    } else {
      commit();
    }
  };

  const handleStartEdit = (m: PersonalMemoryItem) => {
    setEditingId(m.id);
    setEditFact(m.fact);
    setEditCategory(m.category);
    setEditKind(m.kind);
  };

  const handleCommitEdit = (id: string) => {
    if (!editFact.trim()) return;
    onUpdateMemory(id, {
      fact: editFact.trim(),
      category: editCategory,
      kind: editKind,
    });
    setEditingId(null);
  };

  const handleRunAudit = async () => {
    if (memories.length === 0) {
      onNotify('Add at least one memory before running a conflict audit.');
      return;
    }
    setAuditing(true);
    setAuditSummary(null);
    setAuditIssues([]);
    try {
      const res = await fetch('/api/memory/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memories: memories.map((m) => ({
            id: m.id,
            category: m.category,
            fact: m.fact,
            kind: m.kind,
            sensitive: m.sensitive,
            updatedAt: m.updatedAt,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audit failed');
      setAuditSummary(data.summary || 'Memory audit completed.');
      setAuditIssues(Array.isArray(data.issues) ? data.issues : []);
      onNotify(
        data.issues?.length
          ? `Memory audit flagged ${data.issues.length} item(s) for review.`
          : 'Memory audit complete — zero conflicts detected.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to audit memory.');
    } finally {
      setAuditing(false);
    }
  };

  const handleExportMemory = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      totalMemories: memories.length,
      memories,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moe-personal-memory-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Personal memory exported to JSON.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-100">Personal Memory Engine</h2>
          <p className="mt-1 text-sm text-slate-400">
            Shared structured memory across voice, chat, planner, and automations. Sensitive entries always require your approval.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunAudit}
            disabled={auditing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${auditing ? 'animate-spin' : ''}`} />
            {auditing ? 'Auditing...' : 'Audit Conflicts'}
          </button>
          <button
            type="button"
            onClick={handleExportMemory}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1F2A3E] bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/40"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Total Memories</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-100">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Verified Facts</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-400">{stats.facts}</div>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Assumptions</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-400">{stats.assumptions}</div>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Pinned Priority</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-cyan-400">{stats.pinned}</div>
        </div>
      </div>

      {/* Audit Results Panel */}
      {auditSummary && (
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
              {auditIssues.length > 0 ? (
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              )}
              <span>{auditSummary}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAuditSummary(null);
                setAuditIssues([]);
              }}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Dismiss
            </button>
          </div>

          {auditIssues.length > 0 && (
            <div className="divide-y divide-[#1F2A3E] border-t border-[#1F2A3E] pt-2">
              {auditIssues.map((issue, idx) => (
                <div key={`${issue.memoryId}-${idx}`} className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-amber-300 uppercase tracking-wider">
                      {issue.issueType.replace('_', ' ')} · {issue.severity} priority
                    </div>
                    <p className="text-sm text-slate-200">{issue.explanation}</p>
                    <p className="text-xs text-slate-400">Suggested resolution: {issue.suggestedFix}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {issue.issueType === 'assumption' && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateMemory(issue.memoryId, { kind: 'fact', conflictNote: undefined });
                          setAuditIssues((prev) => prev.filter((i) => i.memoryId !== issue.memoryId));
                        }}
                        className="min-h-[38px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                      >
                        Verify as Fact
                      </button>
                    )}
                    {issue.issueType === 'sensitive_unflagged' && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateMemory(issue.memoryId, { sensitive: true });
                          setAuditIssues((prev) => prev.filter((i) => i.memoryId !== issue.memoryId));
                        }}
                        className="min-h-[38px] rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                      >
                        Mark Sensitive
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Memory Form */}
      <form onSubmit={handleSaveNew} className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Brain className="h-4 w-4 text-cyan-400" />
          Store New Memory
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
            className="sm:col-span-3 min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500/50 focus:outline-none"
          >
            {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newFact}
            onChange={(e) => setNewFact(e.target.value)}
            placeholder="e.g., Client Apex Streetwear prefers matte black woven neck labels and 320 GSM heavyweight blanks"
            className="sm:col-span-9 min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <div className="inline-flex rounded-lg border border-[#1F2A3E] bg-[#090D16] p-0.5">
              <button
                type="button"
                onClick={() => setNewKind('fact')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  newKind === 'fact' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Verified Fact
              </button>
              <button
                type="button"
                onClick={() => setNewKind('assumption')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  newKind === 'assumption' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Assumption
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={newSensitive}
                onChange={(e) => setNewSensitive(e.target.checked)}
                className="h-4 w-4 rounded border-[#1F2A3E] bg-[#090D16] accent-amber-400"
              />
              <span>Sensitive (require approval)</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={newPinned}
                onChange={(e) => setNewPinned(e.target.checked)}
                className="h-4 w-4 rounded border-[#1F2A3E] bg-[#090D16] accent-cyan-400"
              />
              <span>Pin to active context</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={!newFact.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            Save Memory
          </button>
        </div>
      </form>

      {/* Search & Category Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search personal facts, project details, client preferences, travel notes..."
            className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#0B111E] pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                    : 'border-[#1F2A3E] bg-[#0B111E] text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Memory List */}
      <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] divide-y divide-[#1F2A3E]">
        {filteredMemories.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-300">No stored memories match this filter yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Tell MOE by voice (“Remember that my client prefers matte black packaging”) or add an entry above.
            </p>
          </div>
        ) : (
          filteredMemories.map((m) => {
            const isEditing = editingId === m.id;
            return (
              <div key={m.id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                {isEditing ? (
                  <div className="flex-1 space-y-2.5">
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                        className="rounded-lg border border-[#1F2A3E] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-100"
                      >
                        {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editKind}
                        onChange={(e) => setEditKind(e.target.value as 'fact' | 'assumption')}
                        className="rounded-lg border border-[#1F2A3E] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-100"
                      >
                        <option value="fact">Verified Fact</option>
                        <option value="assumption">Assumption</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={editFact}
                      onChange={(e) => setEditFact(e.target.value)}
                      className="w-full rounded-lg border border-cyan-500/40 bg-[#090D16] p-2.5 text-sm text-slate-100 focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCommitEdit(m.id)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
                      >
                        <Check className="h-3.5 w-3.5" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#1F2A3E] px-3 py-1.5 text-xs text-slate-300"
                      >
                        <X className="h-3.5 w-3.5" /> Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <span className="font-medium uppercase tracking-wider text-cyan-400">{m.category}</span>
                      <span>·</span>
                      <span className={m.kind === 'fact' ? 'text-emerald-400' : 'text-amber-400'}>
                        {m.kind === 'fact' ? 'Verified Fact' : 'Assumption'}
                      </span>
                      {m.sensitive && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <ShieldAlert className="h-3 w-3" /> Sensitive
                          </span>
                        </>
                      )}
                      {m.pinned && (
                        <>
                          <span>·</span>
                          <span className="text-cyan-300">Pinned</span>
                        </>
                      )}
                      <span>·</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {new Date(m.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-100">{m.fact}</p>
                  </div>
                )}

                {!isEditing && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMemory(m.id, { kind: m.kind === 'fact' ? 'assumption' : 'fact' })
                      }
                      title={m.kind === 'fact' ? 'Mark as assumption' : 'Confirm as verified fact'}
                      className="min-h-[38px] rounded-lg border border-[#1F2A3E] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                    >
                      {m.kind === 'fact' ? 'Fact' : 'Verify'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateMemory(m.id, { pinned: !m.pinned })}
                      title={m.pinned ? 'Unpin memory' : 'Pin memory'}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                        m.pinned
                          ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                          : 'border-[#1F2A3E] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(m)}
                      title="Edit memory"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1F2A3E] text-slate-400 hover:text-slate-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(m.id)}
                      title="Delete memory"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1F2A3E] text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
