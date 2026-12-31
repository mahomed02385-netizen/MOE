import React, { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Trash2,
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  Copy,
  ChevronDown,
  ChevronUp,
  Workflow,
  Smartphone,
} from 'lucide-react';
import type { JarvisAutomation } from '../types';

interface AutomationsViewProps {
  automations: JarvisAutomation[];
  runningAutomationId: string | null;
  onAddAutomation: (auto: Omit<JarvisAutomation, 'id' | 'createdAt' | 'runHistory'>) => void;
  onTogglePause: (id: string) => void;
  onDeleteAutomation: (id: string) => void;
  onRunAutomation: (automation: JarvisAutomation) => Promise<void>;
  onNotify: (msg: string) => void;
}

const STARTER_ROUTINES = [
  {
    label: 'Weekday Morning Executive Briefing',
    instruction:
      'Every weekday morning at 08:00, prepare my schedule, summarise my important emails, check pending apparel orders, remind me of my outstanding tasks, and read the summary aloud.',
  },
  {
    label: 'Studio Arrival Check-In',
    instruction:
      'When I arrive at the studio, check urgent WhatsApp orders, pull pinned project memories, and brief me on today’s deadlines.',
  },
  {
    label: 'Evening Wrap & Next-Day Prep',
    instruction:
      'Every evening at 18:30, summarise unread client emails, verify outstanding reminders, and generate my executive briefing.',
  },
  {
    label: 'Apparel Fabric & Trend Pulse',
    instruction:
      'Every Monday morning, search the web for current heavyweight cotton blank and streetwear manufacturing pricing trends and read a brief summary aloud.',
  },
];

export const AutomationsView: React.FC<AutomationsViewProps> = ({
  automations,
  runningAutomationId,
  onAddAutomation,
  onTogglePause,
  onDeleteAutomation,
  onRunAutomation,
  onNotify,
}) => {
  const [instruction, setInstruction] = useState('');
  const [creating, setCreating] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const active = automations.filter((a) => a.status === 'active').length;
    const paused = automations.filter((a) => a.status === 'paused').length;
    const completedRuns = automations.reduce(
      (sum, a) => sum + a.runHistory.filter((r) => r.status === 'completed').length,
      0
    );
    const failedRuns = automations.reduce(
      (sum, a) => sum + a.runHistory.filter((r) => r.status === 'failed').length,
      0
    );
    return { active, paused, completedRuns, failedRuns };
  }, [automations]);

  const handleBuildAutomation = async (textToParse: string) => {
    const cleaned = textToParse.trim();
    if (!cleaned) return;
    setCreating(true);
    try {
      const res = await fetch('/api/automations/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not parse automation.');

      onAddAutomation({
        name: data.name || 'Custom MOE Workflow',
        instruction: cleaned,
        triggerType: data.triggerType || 'manual',
        triggerSchedule: data.triggerSchedule || 'On Demand',
        condition: data.condition || undefined,
        status: 'active',
        steps: Array.isArray(data.steps) ? data.steps : [],
      });
      setInstruction('');
      onNotify(`Automation "${data.name || 'Custom MOE Workflow'}" created and ready to run.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to build automation.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyShortcutUrl = (auto: JarvisAutomation) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/?action=run_automation&id=${encodeURIComponent(auto.id)}`;
    navigator.clipboard?.writeText(url);
    onNotify(`Apple Shortcut trigger URL copied for "${auto.name}".`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-100">Automation & Workflow Engine</h2>
        <p className="mt-1 text-sm text-slate-400">
          Describe routines in plain English. Execute multi-step workflows on demand or trigger them automatically from iPhone Apple Shortcuts.
        </p>
      </div>

      {/* Status Dashboard */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Active</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-cyan-400">{metrics.active}</div>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Paused</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-300">{metrics.paused}</div>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Completed Runs</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
            {metrics.completedRuns}
          </div>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4">
          <div className="text-xs font-medium text-slate-400">Failed Runs</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-400">{metrics.failedRuns}</div>
        </div>
      </div>

      {/* Natural-Language Builder */}
      <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Workflow className="h-4 w-4 text-cyan-400" />
          Natural-Language Automation Builder
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && instruction.trim() && !creating) {
                handleBuildAutomation(instruction);
              }
            }}
            placeholder="e.g., Every weekday morning, prepare my schedule, summarise my important emails and remind me of my outstanding tasks."
            className="flex-1 min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
          />
          <button
            type="button"
            disabled={creating || !instruction.trim()}
            onClick={() => handleBuildAutomation(instruction)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            {creating ? 'Building...' : 'Build Workflow'}
          </button>
        </div>

        <div className="pt-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-2">
            One-Tap Starter Workflows
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {STARTER_ROUTINES.map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={creating}
                onClick={() => handleBuildAutomation(preset.instruction)}
                className="text-left rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3 transition hover:border-cyan-500/40 disabled:opacity-50"
              >
                <div className="text-xs font-semibold text-slate-200">{preset.label}</div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-400">{preset.instruction}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Transparent iOS Scheduling Note */}
      <div className="rounded-xl border border-[#1F2A3E] bg-[#090D16] p-4 flex items-start gap-3">
        <Smartphone className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
        <p className="text-xs leading-relaxed text-slate-400">
          <span className="font-medium text-slate-200">iPhone Background Scheduling:</span> Apple iOS restricts browser web apps from running hidden background timers when closed. Tap <strong className="text-slate-200">Run Now</strong> anytime, or copy any workflow’s <strong className="text-slate-200">Shortcut URL</strong> into iPhone <strong className="text-slate-200">Shortcuts → Automation → Time of Day / Arrive / CarPlay → Open URLs</strong> so MOE executes it automatically on schedule.
        </p>
      </div>

      {/* Workflows List */}
      <div className="space-y-3">
        {automations.length === 0 ? (
          <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-8 text-center">
            <p className="text-sm text-slate-300">No automations configured yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Select a starter workflow above or describe your own routine in plain English.
            </p>
          </div>
        ) : (
          automations.map((auto) => {
            const isRunning = runningAutomationId === auto.id;
            const historyExpanded = expandedHistoryId === auto.id;
            const statusColor =
              auto.status === 'active'
                ? 'text-cyan-400'
                : auto.status === 'paused'
                  ? 'text-slate-400'
                  : auto.status === 'failed'
                    ? 'text-rose-400'
                    : 'text-emerald-400';

            return (
              <div key={auto.id} className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-base font-semibold text-slate-100">{auto.name}</h3>
                      <span className="text-slate-600">·</span>
                      <span className={`text-xs font-medium uppercase tracking-wider ${statusColor}`}>
                        {auto.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-500" />
                        {auto.triggerSchedule}
                      </span>
                      <span>·</span>
                      <span className="capitalize">{auto.triggerType} trigger</span>
                      {auto.lastRunAt && (
                        <>
                          <span>·</span>
                          <span>Last run {new Date(auto.lastRunAt).toLocaleString()}</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 pt-0.5">{auto.instruction}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isRunning || runningAutomationId !== null}
                      onClick={() => onRunAutomation(auto)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-40"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {isRunning ? 'Executing...' : 'Run Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePause(auto.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
                    >
                      {auto.status === 'paused' ? (
                        <>
                          <Play className="h-3.5 w-3.5 text-emerald-400" /> Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-3.5 w-3.5 text-amber-400" /> Pause
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyShortcutUrl(auto)}
                      title="Copy Apple Shortcuts Trigger URL"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3 py-2 text-xs font-medium text-slate-300 hover:border-cyan-500/40"
                    >
                      <Copy className="h-3.5 w-3.5 text-slate-400" />
                      Shortcut URL
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAutomation(auto.id)}
                      title="Delete automation"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#1F2A3E] text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Pipeline Steps */}
                <div className="border-t border-[#1F2A3E] pt-3">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-2">
                    Execution Pipeline ({auto.steps.length} steps)
                  </div>
                  <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {auto.steps.map((step, i) => (
                      <li
                        key={step.id}
                        className="flex items-start gap-2.5 rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3 py-2 text-xs"
                      >
                        <span className="font-mono text-[11px] text-cyan-400 mt-0.5">{i + 1}.</span>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-200">{step.label}</div>
                          <div className="text-[11px] text-slate-500">
                            {step.action.replace(/_/g, ' ')}
                            {step.requiresPermission ? ` · Requires ${step.requiresPermission}` : ''}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Last Outcome + Run History */}
                {auto.runHistory.length > 0 && (
                  <div className="border-t border-[#1F2A3E] pt-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(historyExpanded ? null : auto.id)}
                      className="flex w-full items-center justify-between text-xs text-slate-300 hover:text-cyan-300"
                    >
                      <span className="truncate">
                        Latest Run: {auto.lastOutcome || auto.runHistory[0]?.summary}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0 ml-2 text-slate-400">
                        History ({auto.runHistory.length})
                        {historyExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </span>
                    </button>

                    {historyExpanded && (
                      <div className="mt-3 space-y-2.5">
                        {auto.runHistory.slice(0, 5).map((run) => (
                          <div
                            key={run.id}
                            className="rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                                {run.status === 'completed' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5 text-rose-400" />
                                )}
                                {run.status === 'completed' ? 'Verified Completed' : 'Failed'}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {new Date(run.timestamp).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 whitespace-pre-wrap">{run.summary}</p>
                            <div className="space-y-1 pt-1 border-t border-[#1F2A3E]">
                              {run.stepResults.map((sr, idx) => (
                                <div key={idx} className="text-[11px] text-slate-400 flex items-start gap-2">
                                  <span className={sr.ok ? 'text-emerald-400' : 'text-rose-400'}>
                                    {sr.ok ? 'OK' : 'ERR'}
                                  </span>
                                  <span>
                                    <strong className="text-slate-300">{sr.label}:</strong> {sr.detail}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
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
