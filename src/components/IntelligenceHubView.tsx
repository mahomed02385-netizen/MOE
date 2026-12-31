import React, { useRef, useState } from 'react';
import {
  ListChecks,
  FileText,
  Briefcase,
  MapPin,
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Upload,
  Download,
  BookmarkPlus,
  ExternalLink,
  Navigation,
  ShieldAlert,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type {
  ExecutionPlan,
  IphoneLiveContext,
  ModelRoutingProfile,
  PlanStep,
  VaultFolder,
} from '../types';

type HubTab = 'planner' | 'documents' | 'business' | 'travel';

interface AnalysisResult {
  title: string;
  content: string;
  mapQueries?: Array<{ label: string; query: string }>;
  sources?: Array<{ url: string; title?: string }>;
  modelUsed?: string;
}

interface IntelligenceHubViewProps {
  honorific: string;
  routingProfile: ModelRoutingProfile;
  workspaceContext: string;
  iphoneContext: IphoneLiveContext;
  onRequestLocation: () => void;
  onExecutePlanStep: (step: PlanStep) => Promise<{ ok: boolean; status: PlanStep['status']; detail: string }>;
  onSaveToVault: (title: string, folder: VaultFolder, content: string) => void;
  onNotify: (msg: string) => void;
}

const PLAN_EXAMPLES = [
  'Plan my client fitting meeting tomorrow afternoon: check my schedule, search recent emails, prepare a fitting checklist note, and draft a confirmation email.',
  'Prepare a 300-unit heavyweight hoodie production run: search memory for client preferences, check blank pricing online, and set a sampling reminder.',
  'Organise my week: inspect my upcoming calendar events, pull unread client emails, and add a high-priority reminder for unpaid invoices.',
];

const BUSINESS_PRESETS = [
  {
    mode: 'business' as const,
    label: 'Complete Business Proposal',
    prompt:
      'Prepare a complete executive clothing manufacturing & graphic design partnership proposal for an emerging luxury streetwear brand ordering 500 cut-and-sew pieces (320 GSM hoodies & 260 GSM tees), including timeline, 50% deposit terms, QC milestones, and margin structure.',
  },
  {
    mode: 'business' as const,
    label: 'Competitor & Blank Pricing Research',
    prompt:
      'Research current wholesale pricing, MOQs, and lead times for premium heavyweight 400-500 GSM French terry hoodie blanks and compare Portugal vs UK vs Los Angeles manufacturing options.',
  },
  {
    mode: 'creative' as const,
    label: 'Apparel Drop Brand Brief',
    prompt:
      'Design a complete creative direction brief for an Autumn/Winter monochrome streetwear capsule (6 silhouettes), including fabric pairings, print/embroidery techniques, packaging concept, and launch campaign angles.',
  },
  {
    mode: 'creative' as const,
    label: 'Client Pitch Presentation Outline',
    prompt:
      'Create a 10-slide client presentation outline showcasing our end-to-end graphic design, tech pack, sampling, and garment manufacturing studio.',
  },
];

const TRAVEL_PRESETS = [
  'Find top-rated restaurants and quiet client lunch spots near my current location.',
  'Find wholesale fabric stores, print supply shops, or garment trim suppliers near my current location.',
  'Plan a 3-day clothing manufacturing supplier sourcing trip to Porto, Portugal with realistic daily itinerary and budget estimate.',
];

function downloadAsFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function buildWordCompatibleHtml(title: string, body: string): string {
  const escaped = body
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Calibri,Arial,sans-serif;line-height:1.5;color:#111827;padding:24px;}</style></head><body><h1>${title}</h1><div>${escaped}</div></body></html>`;
}

export const IntelligenceHubView: React.FC<IntelligenceHubViewProps> = ({
  honorific,
  routingProfile,
  workspaceContext,
  iphoneContext,
  onRequestLocation,
  onExecutePlanStep,
  onSaveToVault,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('planner');

  // Task Planner State
  const [goalInput, setGoalInput] = useState('');
  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState<ExecutionPlan | null>(null);
  const [executingStepId, setExecutingStepId] = useState<string | null>(null);

  // Document Intelligence State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [docFileName, setDocFileName] = useState('');
  const [docMimeType, setDocMimeType] = useState('');
  const [docBase64, setDocBase64] = useState('');
  const [docTextContent, setDocTextContent] = useState('');
  const [compareText, setCompareText] = useState('');
  const [docPrompt, setDocPrompt] = useState(
    'Summarise key findings, extract all pricing/dates/tables, and highlight any risks or action items.'
  );
  const [docLoading, setDocLoading] = useState(false);
  const [docResult, setDocResult] = useState<AnalysisResult | null>(null);

  // Business & Creative State
  const [studioMode, setStudioMode] = useState<'business' | 'creative'>('business');
  const [studioPrompt, setStudioPrompt] = useState('');
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioResult, setStudioResult] = useState<AnalysisResult | null>(null);

  // Travel & Nearby State
  const [travelPrompt, setTravelPrompt] = useState('');
  const [travelLoading, setTravelLoading] = useState(false);
  const [travelResult, setTravelResult] = useState<AnalysisResult | null>(null);

  const handleCreatePlan = async (customGoal?: string) => {
    const goal = (customGoal ?? goalInput).trim();
    if (!goal) return;
    setPlanning(true);
    setPlan(null);
    try {
      const res = await fetch('/api/plan/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal, workspaceContext, honorific }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate execution plan.');
      setPlan({
        id: `plan-${Date.now()}`,
        goal,
        summary: data.summary || 'Execution plan ready.',
        riskLevel: data.riskLevel || 'low',
        missingInfo: Array.isArray(data.missingInfo) ? data.missingInfo : [],
        steps: Array.isArray(data.steps) ? data.steps : [],
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Planning failed.');
    } finally {
      setPlanning(false);
    }
  };

  const handleRunSingleStep = async (step: PlanStep) => {
    if (!plan) return;
    setExecutingStepId(step.id);
    setPlan((prev) =>
      prev
        ? {
            ...prev,
            steps: prev.steps.map((s) => (s.id === step.id ? { ...s, status: 'executing' } : s)),
          }
        : prev
    );
    try {
      const outcome = await onExecutePlanStep(step);
      setPlan((prev) =>
        prev
          ? {
              ...prev,
              steps: prev.steps.map((s) =>
                s.id === step.id ? { ...s, status: outcome.status, result: outcome.detail } : s
              ),
            }
          : prev
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Step execution failed.';
      setPlan((prev) =>
        prev
          ? {
              ...prev,
              steps: prev.steps.map((s) => (s.id === step.id ? { ...s, status: 'failed', result: msg } : s)),
            }
          : prev
      );
    } finally {
      setExecutingStepId(null);
    }
  };

  const handleRunSafeSteps = async () => {
    if (!plan) return;
    for (const step of plan.steps) {
      if (step.status === 'pending' && step.actionType !== 'sensitive') {
        await handleRunSingleStep(step);
      }
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    setDocMimeType(file.type || 'text/plain');
    setDocBase64('');
    setDocTextContent('');

    const isBinary = file.type === 'application/pdf' || file.type.startsWith('image/');
    const reader = new FileReader();
    reader.onload = () => {
      if (isBinary && typeof reader.result === 'string') {
        const commaIdx = reader.result.indexOf(',');
        setDocBase64(commaIdx !== -1 ? reader.result.slice(commaIdx + 1) : reader.result);
      } else if (typeof reader.result === 'string') {
        setDocTextContent(reader.result);
      }
    };
    if (isBinary) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  };

  const runIntelligenceQuery = async (
    mode: 'document' | 'business' | 'creative' | 'travel',
    payload: Record<string, unknown>,
    setLoading: (v: boolean) => void,
    setResult: (r: AnalysisResult | null) => void
  ) => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/intelligence/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          honorific,
          routingProfile,
          workspaceContext,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Intelligence request failed.');
      setResult({
        title: data.title || 'MOE Report',
        content: data.content || '',
        mapQueries: Array.isArray(data.mapQueries) ? data.mapQueries : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
        modelUsed: data.modelUsed,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to complete analysis.');
    } finally {
      setLoading(false);
    }
  };

  const renderResultCard = (result: AnalysisResult, defaultFolder: VaultFolder) => (
    <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1F2A3E] pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-100">{result.title}</h3>
          {result.modelUsed && (
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">Engine: {result.modelUsed}</div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onSaveToVault(result.title, defaultFolder, result.content);
              onNotify(`Saved "${result.title}" to Knowledge Vault (${defaultFolder}).`);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
          >
            <BookmarkPlus className="h-3.5 w-3.5" /> Save to Vault
          </button>
          <button
            type="button"
            onClick={() =>
              downloadAsFile(
                `${result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                `# ${result.title}\n\n${result.content}`,
                'text/markdown;charset=utf-8'
              )
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" /> .MD
          </button>
          <button
            type="button"
            onClick={() =>
              downloadAsFile(
                `${result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.doc`,
                buildWordCompatibleHtml(result.title, result.content),
                'application/msword;charset=utf-8'
              )
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" /> .DOC
          </button>
        </div>
      </div>

      <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{result.content}</div>

      {result.mapQueries && result.mapQueries.length > 0 && (
        <div className="border-t border-[#1F2A3E] pt-3 space-y-2">
          <div className="text-xs font-medium uppercase tracking-wider text-cyan-400">
            One-Tap Navigation Hand-Off
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {result.mapQueries.map((loc, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3 py-2"
              >
                <span className="truncate text-xs font-medium text-slate-200">{loc.label}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={`https://maps.apple.com/?q=${encodeURIComponent(loc.query)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20"
                  >
                    <Navigation className="h-3 w-3" /> Apple Maps
                  </a>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.query)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#1F2A3E] px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-500/40"
                  >
                    Google
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {result.sources && result.sources.length > 0 && (
        <div className="border-t border-[#1F2A3E] pt-3 space-y-1.5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Verified Web Sources</div>
          <div className="flex flex-wrap gap-2">
            {result.sources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
              >
                <ExternalLink className="h-3 w-3" />
                {src.title || src.url}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-100">Intelligence & Planning Hub</h2>
        <p className="mt-1 text-sm text-slate-400">
          Multi-step command planning, document & file analysis, business & creative studio, and GPS-aware travel intelligence.
        </p>
      </div>

      {/* Segmented Navigation */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-1.5">
        {[
          { id: 'planner' as const, label: 'Task Planner', icon: ListChecks },
          { id: 'documents' as const, label: 'Document Intel', icon: FileText },
          { id: 'business' as const, label: 'Business & Creative', icon: Briefcase },
          { id: 'travel' as const, label: 'Travel & Nearby', icon: MapPin },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: MULTI-STEP TASK PLANNER */}
      {activeTab === 'planner' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3">
            <label className="block text-sm font-semibold text-slate-100">
              Complex Goal or Multi-Step Request
            </label>
            <textarea
              rows={3}
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              placeholder="e.g., Plan my business meeting for tomorrow: check my calendar availability, review saved client preferences, prepare a meeting agenda note, and draft an invitation email."
              className="w-full rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {PLAN_EXAMPLES.map((ex, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setGoalInput(ex)}
                    className="rounded-lg border border-[#1F2A3E] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-400 hover:border-cyan-500/40 hover:text-slate-200"
                  >
                    Example {i + 1}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={planning || !goalInput.trim()}
                onClick={() => handleCreatePlan()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-40"
              >
                {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {planning ? 'Planning...' : 'Generate Execution Plan'}
              </button>
            </div>
          </div>

          {plan && (
            <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[#1F2A3E] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="font-medium uppercase tracking-wider text-cyan-400">Execution Plan</span>
                    <span>·</span>
                    <span
                      className={
                        plan.riskLevel === 'high'
                          ? 'text-rose-400'
                          : plan.riskLevel === 'medium'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }
                    >
                      {plan.riskLevel.toUpperCase()} RISK
                    </span>
                    <span>·</span>
                    <span className="font-mono">{plan.steps.length} steps</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-100">{plan.summary}</p>
                </div>

                <button
                  type="button"
                  disabled={executingStepId !== null}
                  onClick={handleRunSafeSteps}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" /> Run Safe Steps
                </button>
              </div>

              {plan.missingInfo.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" /> Missing Information Before Finalising
                  </div>
                  <ul className="list-disc pl-5 text-xs text-amber-200/90 space-y-0.5">
                    {plan.missingInfo.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2.5">
                {plan.steps.map((step, index) => {
                  const isSensitive = step.actionType === 'sensitive';
                  const isExecuting = executingStepId === step.id || step.status === 'executing';
                  return (
                    <div
                      key={step.id}
                      className="rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3.5 space-y-2"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className="font-mono text-cyan-400">Step {index + 1}</span>
                            <span className="text-slate-600">·</span>
                            <span
                              className={
                                isSensitive
                                  ? 'inline-flex items-center gap-1 font-medium text-amber-300'
                                  : 'text-slate-400 capitalize'
                              }
                            >
                              {isSensitive && <ShieldAlert className="h-3 w-3" />}
                              {step.actionType}
                            </span>
                            {step.toolName && (
                              <>
                                <span className="text-slate-600">·</span>
                                <span className="font-mono text-[11px] text-slate-500">{step.toolName}</span>
                              </>
                            )}
                          </div>
                          <div className="text-sm font-medium text-slate-100">{step.title}</div>
                          <p className="text-xs text-slate-400">{step.rationale}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {step.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" /> Verified
                            </span>
                          ) : step.status === 'awaiting_approval' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
                              <ShieldAlert className="h-4 w-4" /> Approval Opened
                            </span>
                          ) : step.status === 'failed' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                              <XCircle className="h-4 w-4" /> Failed
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isExecuting || executingStepId !== null}
                              onClick={() => handleRunSingleStep(step)}
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                                isSensitive
                                  ? 'border border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                                  : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                              }`}
                            >
                              {isExecuting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                              {isSensitive ? 'Review & Approve' : 'Execute'}
                            </button>
                          )}
                        </div>
                      </div>

                      {step.result && (
                        <div className="border-t border-[#1F2A3E] pt-2 text-xs text-slate-300 whitespace-pre-wrap">
                          {step.result}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOCUMENT & FILE INTELLIGENCE */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Upload or Paste Document</h3>
                <p className="text-xs text-slate-400">
                  Supports PDF, images, CSV spreadsheets, TXT, Markdown, and JSON. Untrusted files are sandboxed against prompt injection.
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.csv,.json,image/*"
                  onChange={handleFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
                >
                  <Upload className="h-4 w-4" />
                  {docFileName ? `Loaded: ${docFileName}` : 'Choose File'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Primary Document Text (optional if file uploaded)</label>
                <textarea
                  rows={4}
                  value={docTextContent}
                  onChange={(e) => setDocTextContent(e.target.value)}
                  placeholder="Paste contract, supplier quote, CSV table, or tech pack notes..."
                  className="w-full rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Second Document to Compare (optional)</label>
                <textarea
                  rows={4}
                  value={compareText}
                  onChange={(e) => setCompareText(e.target.value)}
                  placeholder="Paste a second supplier quote or contract revision to compare side-by-side..."
                  className="w-full rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={docPrompt}
                onChange={(e) => setDocPrompt(e.target.value)}
                className="flex-1 min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#090D16] px-3.5 text-sm text-slate-100 focus:border-cyan-500/50 focus:outline-none"
              />
              <button
                type="button"
                disabled={docLoading || (!docBase64 && !docTextContent.trim())}
                onClick={() =>
                  runIntelligenceQuery(
                    'document',
                    {
                      prompt: docPrompt,
                      fileBase64: docBase64 || undefined,
                      fileMimeType: docMimeType || undefined,
                      fileName: docFileName || undefined,
                      textContent: docTextContent,
                      compareText,
                    },
                    setDocLoading,
                    setDocResult
                  )
                }
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
              >
                {docLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                {docLoading ? 'Analysing...' : 'Analyse Document'}
              </button>
            </div>
          </div>

          {docResult && renderResultCard(docResult, 'SOP')}
        </div>
      )}

      {/* TAB 3: BUSINESS & CREATIVE STUDIO */}
      {activeTab === 'business' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-[#1F2A3E] bg-[#090D16] p-0.5">
                <button
                  type="button"
                  onClick={() => setStudioMode('business')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    studioMode === 'business' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Business & Market Research (Live Web)
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('creative')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    studioMode === 'creative' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Creative & Brand Briefs
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              value={studioPrompt}
              onChange={(e) => setStudioPrompt(e.target.value)}
              placeholder={
                studioMode === 'business'
                  ? 'e.g., Prepare a complete business proposal, competitor analysis, or garment margin breakdown...'
                  : 'e.g., Draft a luxury streetwear capsule brand brief, lookbook direction, or marketing campaign...'
              }
              className="w-full rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {BUSINESS_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setStudioMode(p.mode);
                      setStudioPrompt(p.prompt);
                    }}
                    className="rounded-lg border border-[#1F2A3E] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500/40"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={studioLoading || !studioPrompt.trim()}
                onClick={() =>
                  runIntelligenceQuery(
                    studioMode,
                    { prompt: studioPrompt },
                    setStudioLoading,
                    setStudioResult
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
              >
                {studioLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Briefcase className="h-4 w-4" />}
                {studioLoading ? 'Generating...' : 'Generate Report'}
              </button>
            </div>
          </div>

          {studioResult && renderResultCard(studioResult, studioMode === 'business' ? 'Pricing' : 'Clients')}
        </div>
      )}

      {/* TAB 4: TRAVEL & NEARBY LOCATION INTELLIGENCE */}
      {activeTab === 'travel' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1F2A3E] pb-3">
              <div className="text-xs text-slate-300">
                <span className="font-semibold text-slate-100">Location Context: </span>
                {typeof iphoneContext.latitude === 'number' && typeof iphoneContext.longitude === 'number' ? (
                  <span className="text-emerald-400 font-mono">
                    {iphoneContext.locationLabel || `${iphoneContext.latitude.toFixed(4)}, ${iphoneContext.longitude.toFixed(4)}`}
                  </span>
                ) : (
                  <span className="text-slate-400">Opt-in GPS not enabled yet (city names still work)</span>
                )}
              </div>
              <button
                type="button"
                onClick={onRequestLocation}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
              >
                <MapPin className="h-3.5 w-3.5" />
                {typeof iphoneContext.latitude === 'number' ? 'Refresh iPhone GPS' : 'Enable Opt-In GPS'}
              </button>
            </div>

            <textarea
              rows={3}
              value={travelPrompt}
              onChange={(e) => setTravelPrompt(e.target.value)}
              placeholder="e.g., Find a quiet restaurant near my current location for a client meeting, or plan a 3-day garment sourcing trip to Portugal with budget..."
              className="w-full rounded-lg border border-[#1F2A3E] bg-[#090D16] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {TRAVEL_PRESETS.map((tp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setTravelPrompt(tp)}
                    className="rounded-lg border border-[#1F2A3E] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500/40"
                  >
                    Preset {idx + 1}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={travelLoading || !travelPrompt.trim()}
                onClick={() =>
                  runIntelligenceQuery(
                    'travel',
                    {
                      prompt: travelPrompt,
                      locationLabel: iphoneContext.locationLabel,
                      latitude: iphoneContext.latitude,
                      longitude: iphoneContext.longitude,
                    },
                    setTravelLoading,
                    setTravelResult
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
              >
                {travelLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
                {travelLoading ? 'Searching...' : 'Find & Plan'}
              </button>
            </div>
          </div>

          {travelResult && renderResultCard(travelResult, 'Personal')}
        </div>
      )}
    </div>
  );
};
