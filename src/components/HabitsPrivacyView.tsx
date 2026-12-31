import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Battery,
  Bell,
  Brain,
  Check,
  Cloud,
  Copy,
  Download,
  Landmark,
  MapPin,
  Pin,
  Plus,
  Radio,
  RefreshCw,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wifi,
} from 'lucide-react';
import type {
  AssistantSettings,
  BehaviorSignal,
  ConfirmActionState,
  HabitCategory,
  IphoneActivityEvent,
  IphoneLiveContext,
  LearnedHabit,
  LocalWorkspaceState,
  ModelRoutingProfile,
  ProactiveSuggestion,
  VoiceOption,
  WorkspaceSection,
} from '../types';
import { createId, formatBytes, getLocalVaultByteSize } from '../services/localVault';
import { requestBrowserNotificationPermission } from '../services/audioAlerts';
import { PWAInstallButton } from './PWAInstallButton';

interface HabitsProps {
  habits: LearnedHabit[];
  signals: BehaviorSignal[];
  suggestions: ProactiveSuggestion[];
  isDistilling: boolean;
  onDistillHabits: () => void;
  onAddHabit: (habit: LearnedHabit) => void;
  onUpdateHabit: (id: string, patch: Partial<LearnedHabit>) => void;
  onDeleteHabit: (id: string) => void;
  onRunSuggestion: (s: ProactiveSuggestion) => void;
}

const CATEGORY_LABELS: Record<HabitCategory, string> = {
  communication: 'Communication Style',
  schedule: 'Daily Schedule & Rhythms',
  business: 'Business & Orders',
  screening: 'Call Screening Rules',
  personal: 'Personal Preferences',
};

export function HabitsView({
  habits,
  signals,
  suggestions,
  isDistilling,
  onDistillHabits,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
  onRunSuggestion,
}: HabitsProps) {
  const [rule, setRule] = useState('');
  const [category, setCategory] = useState<HabitCategory>('communication');
  const [catFilter, setCatFilter] = useState<'all' | HabitCategory>('all');

  const filteredHabits = useMemo(
    () =>
      habits
        .filter((h) => (catFilter === 'all' ? true : h.category === catFilter))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    [catFilter, habits]
  );

  const handleTeach = () => {
    if (!rule.trim()) return;
    onAddHabit({
      id: createId('hab'),
      category,
      rule: rule.trim(),
      source: 'taught',
      evidence: 'Taught directly by you',
      active: true,
      pinned: true,
      usageCount: 0,
      updatedAt: new Date().toISOString(),
    });
    setRule('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Teach Habit + Distill Engine */}
        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">
                Teach MOE a Habit
              </h2>
              <span className="text-xs text-cyan-400">100% local memory</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              MOE passively observes your local actions—and you can also teach rules directly. Active habits shape every voice reply, email/WhatsApp draft, call screening verdict, and daily briefing.
            </p>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as HabitCategory)}
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-200 outline-none"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <textarea
              rows={3}
              value={rule}
              onChange={(e) => setRule(e.target.value)}
              placeholder='Example: "Never interrupt me with non-order calls before 10 AM" or "Keep WhatsApp replies under 2 sentences and friendly."'
              className="w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] p-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleTeach}
                disabled={!rule.trim()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Save Habit Rule
              </button>
              <button
                type="button"
                onClick={onDistillHabits}
                disabled={isDistilling}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" />
                {isDistilling ? 'Analyzing...' : 'Learn from Activity'}
              </button>
            </div>
          </div>

          {/* Proactive Routine Suggestions */}
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white">
              Proactive Routine Suggestions
            </h3>
            {suggestions.length === 0 ? (
              <p className="text-xs text-slate-400">
                Click “Learn from Activity” above to generate time-aware proactive suggestions based on your local patterns and workload.
              </p>
            ) : (
              suggestions.map((s) => (
                <div key={s.id} className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-slate-100">{s.title}</p>
                  <p className="text-xs text-slate-400">{s.detail}</p>
                  <button
                    type="button"
                    onClick={() => onRunSuggestion(s)}
                    className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                  >
                    {s.actionLabel} →
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Local Signal Telemetry (Transparent Privacy Log) */}
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">
                Observed Local Signals
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                {signals.length} stored on device
              </span>
            </div>
            <div className="max-h-40 space-y-1.5 overflow-y-auto">
              {signals.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Signals appear here as you draft messages, log orders, screen callers, and schedule tasks.
                </p>
              ) : (
                signals.slice(0, 12).map((sig) => (
                  <div key={sig.id} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="truncate">{sig.summary}</span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                      {String(sig.hourOfDay).padStart(2, '0')}:00
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Learned Habit Rules List */}
        <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3E] pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Active Habit Memory
              </h2>
              <p className="text-xs text-slate-400">
                {habits.filter((h) => h.active).length} active rules shaping MOE
              </p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-lg bg-[#0B111E] p-1">
              {(['all', 'communication', 'schedule', 'business', 'screening', 'personal'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatFilter(c)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                    catFilter === c ? 'bg-[#1B273D] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {filteredHabits.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#24324B] py-14 text-center">
              <Brain className="mx-auto h-7 w-7 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-200">No habit rules recorded yet</p>
              <p className="mt-1 text-xs text-slate-400">
                Teach MOE a rule on the left, say “Remember that I always…” in voice mode, or click Learn from Activity.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredHabits.map((h) => (
                <div
                  key={h.id}
                  className="flex items-start justify-between gap-4 rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-medium text-cyan-400">{CATEGORY_LABELS[h.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{h.source === 'taught' ? 'Taught by you' : 'Observed pattern'}</span>
                      {h.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-400">Pinned priority</span>
                        </>
                      )}
                    </div>
                    <p className={`text-sm ${h.active ? 'text-slate-100' : 'text-slate-500 line-through'}`}>
                      {h.rule}
                    </p>
                    <p className="text-xs text-slate-500">{h.evidence}</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateHabit(h.id, { pinned: !h.pinned })}
                      className={`rounded-lg border p-1.5 ${
                        h.pinned
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                          : 'border-[#24324B] text-slate-400 hover:text-white'
                      }`}
                      title="Pin priority habit"
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateHabit(h.id, { active: !h.active })}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        h.active
                          ? 'border-emerald-500/40 text-emerald-300'
                          : 'border-[#24324B] text-slate-400'
                      }`}
                    >
                      {h.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHabit(h.id)}
                      className="rounded-lg border border-[#24324B] p-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                      title="Delete habit"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

interface PrivacyProps {
  workspace: LocalWorkspaceState;
  voices: VoiceOption[];
  iphoneContext: IphoneLiveContext;
  locationLoading: boolean;
  locationError?: string | null;
  onRequestLocation: () => void;
  onAddIphoneEvent: (ev: Omit<IphoneActivityEvent, 'id' | 'timestamp'>) => void;
  onClearIphoneEvents: () => void;
  onUpdateSettings: (patch: Partial<AssistantSettings>) => void;
  onImportBackup: (state: LocalWorkspaceState) => void;
  onWipeLocalVault: () => void;
  onRequestConfirm: (action: ConfirmActionState) => void;
  onTestVoice: (voiceId: string) => void;
  isTestingVoice: boolean;
  googleEmail?: string | null;
  onConnectGoogle: () => void;
  onSignOutGoogle: () => void;
  onClearAuditLog?: () => void;
  onNavigate?: (s: WorkspaceSection) => void;
  cloudSyncStatus?: {
    state: 'signed_out' | 'syncing' | 'synced' | 'error';
    syncedCount: number;
    lastSyncedAt?: string;
    email?: string | null;
    error?: string;
  };
  onSyncCloudNow?: () => void;
}

export function PrivacySettingsView({
  workspace,
  voices,
  iphoneContext,
  locationLoading,
  locationError,
  onRequestLocation,
  onAddIphoneEvent,
  onClearIphoneEvents,
  onUpdateSettings,
  onImportBackup,
  onWipeLocalVault,
  onRequestConfirm,
  onTestVoice,
  isTestingVoice,
  googleEmail,
  onConnectGoogle,
  onSignOutGoogle,
  onClearAuditLog,
  cloudSyncStatus,
  onSyncCloudNow,
}: PrivacyProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedShortcut, setCopiedShortcut] = useState<string | null>(null);
  const [quickEventText, setQuickEventText] = useState('');
  const { settings } = workspace;

  const iphoneBridgeAutomations = [
    {
      id: 'bridge_msg',
      label: 'Automation: Forward Incoming iPhone Message',
      url: `${window.location.origin}/?action=iphone_event&type=message&from=Client&text=Message`,
    },
    {
      id: 'bridge_arrive',
      label: 'Automation: Arrived at Studio / Workshop',
      url: `${window.location.origin}/?action=iphone_event&type=location&title=Arrived+at+Studio&text=At+design+studio+and+ready+for+production+briefing`,
    },
    {
      id: 'bridge_leave',
      label: 'Automation: Left Studio (Mobile Mode)',
      url: `${window.location.origin}/?action=iphone_event&type=location&title=Left+Studio&text=Away+from+studio`,
    },
    {
      id: 'bridge_carplay',
      label: 'Automation: CarPlay / Driving Connected',
      url: `${window.location.origin}/?action=iphone_event&type=carplay&title=CarPlay+Connected&text=Driving+hands-free+mode`,
    },
    {
      id: 'bridge_call',
      label: 'Automation: Log Missed iPhone Call',
      url: `${window.location.origin}/?action=iphone_event&type=call&from=Unknown+Caller&text=Missed+call+on+iPhone`,
    },
  ];

  const shortcutLinks = [
    { id: 'hud', label: 'Action Button: Open Animated M.O.E. HUD', url: `${window.location.origin}/?action=hud` },
    { id: 'voice', label: 'Action Button: Instant Live Voice HUD', url: `${window.location.origin}/?action=voice` },
    { id: 'screen', label: 'Siri Shortcut: Screen Unknown Caller', url: `${window.location.origin}/?action=screen` },
    { id: 'orders', label: 'Quick Launch: WhatsApp Orders & Production Board', url: `${window.location.origin}/?action=orders` },
    { id: 'studio', label: 'Quick Launch: Design & Apparel Studio', url: `${window.location.origin}/?action=studio` },
    { id: 'crm', label: 'Quick Launch: Phone Book & Dialer', url: `${window.location.origin}/?action=crm` },
    { id: 'briefing', label: 'Morning Automation: Play Spoken Briefing', url: `${window.location.origin}/?action=briefing` },
  ];

  const handleCopyShortcut = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShortcut(id);
      setTimeout(() => setCopiedShortcut(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const vaultSize = formatBytes(getLocalVaultByteSize());

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moe-local-vault-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Exported encrypted-ready JSON backup to your downloads folder.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as LocalWorkspaceState;
        if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
          throw new Error('Invalid MOE backup file.');
        }
        onImportBackup(parsed);
        setStatusMsg('Local vault restored from JSON backup.');
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Failed to import backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleEnableBrowserNotifications = async () => {
    const perm = await requestBrowserNotificationPermission();
    onUpdateSettings({ browserNotificationsEnabled: perm === 'granted' });
    setStatusMsg(
      perm === 'granted'
        ? 'Browser notifications enabled for WhatsApp orders, reminders, and screened callers.'
        : 'Browser notifications were blocked by your browser settings.'
    );
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Voice Persona & Alert Config */}
      <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            MOE British Voice &amp; Alert Preferences
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Personalize how MOE addresses you, sounds in live voice and spoken alerts, and routes WhatsApp order notifications.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-300">Your Name</label>
            <input
              type="text"
              value={settings.ownerName}
              onChange={(e) => onUpdateSettings({ ownerName: e.target.value })}
              placeholder="e.g. Alex or Sam"
              className="mt-1.5 w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">How MOE Addresses You</label>
            <input
              type="text"
              value={settings.honorific}
              onChange={(e) => onUpdateSettings({ honorific: e.target.value })}
              placeholder="sir, ma'am, boss..."
              className="mt-1.5 w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Business Name</label>
            <input
              type="text"
              value={settings.businessName}
              onChange={(e) => onUpdateSettings({ businessName: e.target.value })}
              placeholder="Your business name"
              className="mt-1.5 w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Default Currency</label>
            <select
              value={settings.currency}
              onChange={(e) => onUpdateSettings({ currency: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-200 outline-none"
            >
              <option value="ZAR">ZAR (R) — South African Rand</option>
              <option value="GBP">GBP (£)</option>
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="AED">AED</option>
              <option value="CAD">CAD ($)</option>
              <option value="AUD">AUD ($)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">
            Your Personal WhatsApp Alert Number (for instant Order &amp; Caller notifications)
          </label>
          <input
            type="tel"
            value={settings.alertWhatsAppNumber}
            onChange={(e) => onUpdateSettings({ alertWhatsAppNumber: e.target.value })}
            placeholder="+27 82 123 4567 (include country code)"
            className="mt-1.5 w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-cyan-500"
          />
        </div>

        {/* South African 15% VAT & EFT Banking Details */}
        <div className="rounded-xl border border-[#24324B] bg-[#0B111E] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-cyan-400" />
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  South African VAT (15%) &amp; EFT Banking Details
                </h3>
                <p className="text-[11px] text-slate-400">
                  Automatically shown on printable Tax Invoices, Client Quote Approval Sheets, and WhatsApp/Gmail payment nudges.
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.vatEnabled)}
                onChange={(e) => onUpdateSettings({ vatEnabled: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
              <span>Default 15% VAT On</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] text-slate-400">VAT Rate (%)</label>
              <input
                type="number"
                min={0}
                max={30}
                step="0.5"
                value={settings.vatRate ?? 15}
                onChange={(e) => onUpdateSettings({ vatRate: Number(e.target.value) || 0 })}
                className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">SARS VAT Registration No. (Optional)</label>
              <input
                type="text"
                value={settings.vatNumber || ''}
                onChange={(e) => onUpdateSettings({ vatNumber: e.target.value })}
                placeholder="e.g. 4120289310"
                className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">Bank Name</label>
              <input
                type="text"
                value={settings.bankName || ''}
                onChange={(e) => onUpdateSettings({ bankName: e.target.value })}
                placeholder="e.g. FNB / Capitec Business / Standard Bank"
                className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">Account Holder Name</label>
              <input
                type="text"
                value={settings.bankAccountHolder || ''}
                onChange={(e) => onUpdateSettings({ bankAccountHolder: e.target.value })}
                placeholder="e.g. Studio Apparel (Pty) Ltd"
                className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400">Account Number</label>
              <input
                type="text"
                value={settings.bankAccountNumber || ''}
                onChange={(e) => onUpdateSettings({ bankAccountNumber: e.target.value })}
                placeholder="e.g. 6281 4409 123"
                className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400">Branch Code</label>
                <input
                  type="text"
                  value={settings.bankBranchCode || ''}
                  onChange={(e) => onUpdateSettings({ bankBranchCode: e.target.value })}
                  placeholder="250655"
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400">Account Type</label>
                <input
                  type="text"
                  value={settings.bankAccountType || ''}
                  onChange={(e) => onUpdateSettings({ bankAccountType: e.target.value })}
                  placeholder="Business Cheque"
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400">Payment Reference Instruction</label>
            <input
              type="text"
              value={settings.bankPaymentReferenceHint || ''}
              onChange={(e) => onUpdateSettings({ bankPaymentReferenceHint: e.target.value })}
              placeholder="Use Invoice / Quote Number as EFT Reference"
              className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">
            British M.O.E. Voice Profile
          </label>
          <div className="mt-1.5 flex gap-2">
            <select
              value={settings.liveVoiceId}
              onChange={(e) => onUpdateSettings({ liveVoiceId: e.target.value })}
              className="flex-1 rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-200 outline-none"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.displayName} {v.accent ? `(${v.accent})` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isTestingVoice}
              onClick={() => onTestVoice(settings.liveVoiceId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {isTestingVoice ? 'Speaking...' : 'Test Voice'}
            </button>
          </div>
        </div>

        {/* Adjustable Speaking Speed & AI Model Routing Profile */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Speaking Speed</span>
              <span className="font-mono font-semibold tabular-nums text-cyan-400">
                {(settings.speakingRate ?? 1.0).toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min="0.75"
              max="1.40"
              step="0.05"
              value={settings.speakingRate ?? 1.0}
              onChange={(e) => onUpdateSettings({ speakingRate: Number(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>0.75× Measured</span>
              <span>1.0× Standard</span>
              <span>1.4× Brisk</span>
            </div>
          </div>

          <div className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3.5 space-y-2">
            <label className="block text-xs font-medium text-slate-300">AI Model Routing Profile</label>
            <select
              value={settings.routingProfile || 'balanced'}
              onChange={(e) =>
                onUpdateSettings({ routingProfile: e.target.value as ModelRoutingProfile })
              }
              className="w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500"
            >
              <option value="balanced">Balanced (Gemini Helium · Adaptive Thinking)</option>
              <option value="deep_reasoning">Deep Reasoning (Gemini Helium · High Thinking)</option>
              <option value="fast_low_latency">Fast Low-Latency (Gemini 3.5 Flash-Lite)</option>
            </select>
            <p className="text-[11px] text-slate-500">
              Server-side routing with automatic fallback and zero client key exposure.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">
            Unknown Caller Receptionist Greeting
          </label>
          <textarea
            rows={2}
            value={settings.screenerGreeting}
            onChange={(e) => onUpdateSettings({ screenerGreeting: e.target.value })}
            className="mt-1.5 w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] p-3 text-xs text-slate-100 outline-none focus:border-cyan-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
            <span>Spoken MOE Order &amp; Caller Alerts</span>
            <input
              type="checkbox"
              checked={settings.spokenAlertsEnabled}
              onChange={(e) => onUpdateSettings({ spokenAlertsEnabled: e.target.checked })}
              className="h-4 w-4 accent-cyan-500"
            />
          </label>
          <label className="flex items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
            <span>Audio Chime on New Order</span>
            <input
              type="checkbox"
              checked={settings.soundAlertsEnabled}
              onChange={(e) => onUpdateSettings({ soundAlertsEnabled: e.target.checked })}
              className="h-4 w-4 accent-cyan-500"
            />
          </label>
          <label className="flex items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-xs text-slate-200 cursor-pointer">
            <span>Passive Local Habit Learning</span>
            <input
              type="checkbox"
              checked={settings.autoLearnHabits}
              onChange={(e) => onUpdateSettings({ autoLearnHabits: e.target.checked })}
              className="h-4 w-4 accent-cyan-500"
            />
          </label>
          <button
            type="button"
            onClick={handleEnableBrowserNotifications}
            className="flex items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-xs text-slate-200 hover:border-cyan-500/40"
          >
            <span className="inline-flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 text-amber-400" />
              Desktop Push Alerts
            </span>
            <span className={settings.browserNotificationsEnabled ? 'text-emerald-400' : 'text-cyan-400'}>
              {settings.browserNotificationsEnabled ? 'Enabled' : 'Enable'}
            </span>
          </button>
        </div>

        {/* Transparent Integrations & Platform Matrix */}
        <div className="border-t border-[#1F2A3E] pt-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Integrations &amp; Capability Status
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Honest status of every active AI engine and external integration. Unavailable native iOS or third-party links are clearly marked and never simulated.
            </p>
          </div>
          <div className="divide-y divide-[#1F2A3E] rounded-lg border border-[#1F2A3E] bg-[#0B111E] text-xs">
            {[
              { name: 'Gemini Live British Voice, Planner & Document AI', status: 'Active (Server-Routed)', ok: true },
              {
                name: 'Google Workspace (Gmail, Calendar & Contacts Read/Write)',
                status: googleEmail ? `Connected (${googleEmail})` : 'Available — Sign In to Enable',
                ok: Boolean(googleEmail),
              },
              { name: 'iPhone Home Screen PWA, Share Sheet & Apple Shortcuts', status: 'Active', ok: true },
              { name: 'Live Web Search, URL Reader & Apple/Google Maps Hand-Off', status: 'Active', ok: true },
              { name: 'Native iOS EventKit / Apple Home / On-Device Whisper Binary', status: 'Requires Native macOS/Xcode Build', ok: false },
              { name: 'External LLM Providers (OpenAI / Anthropic / Local Ollama)', status: 'Not Configured', ok: false },
            ].map((row) => (
              <div key={row.name} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <span className="text-slate-200">{row.name}</span>
                <span className={row.ok ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                  {row.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Central Action Execution Audit History */}
        <div className="border-t border-[#1F2A3E] pt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Action Execution Audit Log ({workspace.auditLog?.length || 0})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Every tool call, memory write, automation run, and confirmation gate is logged locally for full transparency.
              </p>
            </div>
            {(workspace.auditLog?.length || 0) > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(workspace.auditLog, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `moe-audit-log-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="rounded-lg border border-[#24324B] px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 hover:border-cyan-500/40"
                >
                  Export JSON
                </button>
                {onClearAuditLog && (
                  <button
                    type="button"
                    onClick={onClearAuditLog}
                    className="rounded-lg border border-[#24324B] px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-rose-400"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {workspace.auditLog && workspace.auditLog.length > 0 ? (
            <div className="max-h-60 divide-y divide-[#1F2A3E] overflow-y-auto rounded-lg border border-[#1F2A3E] bg-[#0B111E]">
              {workspace.auditLog.slice(0, 30).map((rec) => (
                <div key={rec.id} className="px-3.5 py-2.5 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="font-mono font-semibold text-slate-100">{rec.toolName}</span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={
                          rec.permissionLevel === 'sensitive'
                            ? 'text-amber-300'
                            : rec.permissionLevel === 'reversible'
                              ? 'text-cyan-400'
                              : 'text-slate-400'
                        }
                      >
                        {rec.permissionLevel}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={
                          rec.status === 'completed'
                            ? 'text-emerald-400'
                            : rec.status === 'awaiting_approval'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                        }
                      >
                        {rec.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                      {new Date(rec.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-slate-300">{rec.outcome}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No actions recorded yet. Tool calls from Voice, Chat, Task Planner, and Automations appear here with verified outcomes.
            </p>
          )}
        </div>
      </section>

      {/* Local Privacy Vault & Google Account Controls */}
      <section className="space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-white">Local Data Privacy Vault</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            All orders, screened numbers, CRM contacts, reminders, notes, habits, invoices, and chat logs remain strictly inside this browser. AI requests run statelessly with zero server-side prompt storage.
          </p>

          <div className="divide-y divide-[#1F2A3E] rounded-lg border border-[#1F2A3E] bg-[#0B111E] text-xs">
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-slate-400">Local Vault Size</span>
              <span className="font-mono tabular-nums text-white">{vaultSize}</span>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-slate-400">Cross-Device Cloud Sync</span>
              <span
                className={
                  cloudSyncStatus?.state === 'synced'
                    ? 'text-emerald-400 font-medium'
                    : cloudSyncStatus?.state === 'syncing'
                      ? 'text-cyan-400 font-medium'
                      : cloudSyncStatus?.state === 'error'
                        ? 'text-amber-300 font-medium'
                        : 'text-slate-400'
                }
              >
                {cloudSyncStatus?.state === 'synced'
                  ? `Active (${cloudSyncStatus.syncedCount} items)`
                  : cloudSyncStatus?.state === 'syncing'
                    ? 'Syncing...'
                    : cloudSyncStatus?.state === 'error'
                      ? 'Attention needed'
                      : 'Local only (Sign in to sync)'}
              </span>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-slate-400">AI Prompt Retention</span>
              <span className="text-emerald-400">Disabled (stateless)</span>
            </div>
          </div>

          {/* Cross-Device Cloud Sync Control Card */}
          <div className="rounded-lg border border-[#24324B] bg-[#0B111E] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-cyan-400" />
                <span className="text-xs font-semibold text-white">iPhone ↔ Desktop Cloud Sync</span>
              </div>
              {cloudSyncStatus?.lastSyncedAt && (
                <span className="font-mono text-[10px] text-slate-400">
                  {new Date(cloudSyncStatus.lastSyncedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {cloudSyncStatus?.state === 'signed_out'
                ? 'Sign in with Google to automatically sync your production batches, invoices, SA VAT & EFT settings, contacts, memories, and meeting notes privately between your iPhone and desktop.'
                : `Private Firestore sync active for ${cloudSyncStatus?.email || googleEmail || 'your Google account'}. Protected by strict owner-only security rules.`}
            </p>
            {cloudSyncStatus?.error && (
              <p className="text-[11px] text-amber-300">{cloudSyncStatus.error}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {cloudSyncStatus?.state === 'signed_out' ? (
                <button
                  type="button"
                  onClick={onConnectGoogle}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Sign In to Sync Devices
                </button>
              ) : (
                onSyncCloudNow && (
                  <button
                    type="button"
                    onClick={onSyncCloudNow}
                    disabled={cloudSyncStatus?.state === 'syncing'}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${cloudSyncStatus?.state === 'syncing' ? 'animate-spin' : ''}`} />
                    {cloudSyncStatus?.state === 'syncing' ? 'Syncing Vault...' : 'Sync Now'}
                  </button>
                )
              )}
            </div>
          </div>

          {statusMsg && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
              {statusMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#24324B] bg-[#161F30] px-3 py-2.5 text-xs font-medium text-slate-100 hover:border-cyan-500/50"
            >
              <Download className="h-3.5 w-3.5 text-cyan-400" />
              Export Backup
            </button>
            <input ref={fileRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#24324B] bg-[#161F30] px-3 py-2.5 text-xs font-medium text-slate-100 hover:border-cyan-500/50"
            >
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
              Import Backup
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onRequestConfirm({
                title: 'Wipe All Local Vault Data?',
                description:
                  'This permanently deletes every locally stored order, screened caller, CRM contact, habit, note, reminder, invoice, and chat message on this device.',
                details: [
                  { label: 'Records Affected', value: `${workspace.orders.length} orders · ${workspace.contacts.length} CRM · ${workspace.habits.length} habits · ${workspace.invoices.length} invoices` },
                ],
                confirmLabel: 'Erase Local Vault',
                destructive: true,
                onConfirm: () => {
                  onWipeLocalVault();
                  setStatusMsg('Local device vault completely wiped.');
                },
              })
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Wipe All Local Data
          </button>
        </div>

        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 space-y-3">
          <h3 className="font-display text-sm font-semibold text-white">Google Workspace Session</h3>
          <p className="text-xs text-slate-400">
            {googleEmail
              ? `Connected as ${googleEmail}. Access token is cached strictly in memory and cleared on sign-out.`
              : 'Not connected. Connect Google to enable live Gmail, Google Calendar, and Google Contacts access.'}
          </p>
          {googleEmail ? (
            <button
              type="button"
              onClick={onSignOutGoogle}
              className="inline-flex items-center gap-2 rounded-lg border border-[#24324B] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-red-500/40 hover:text-red-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Disconnect Google Session
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Connect Gmail, Calendar &amp; Contacts
            </button>
          )}
        </div>
        {/* iPhone Home Screen & Action Button / Siri Shortcuts */}
        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                iPhone App &amp; Action Button Shortcuts
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Install MOE to your iPhone Home Screen or map any deep-link below to your Action Button / Apple Shortcuts app (“Open URL”).
              </p>
            </div>
          </div>

          <PWAInstallButton />

          <div className="space-y-2">
            {shortcutLinks.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200 truncate">{item.label}</p>
                  <p className="font-mono text-[11px] text-slate-500 truncate">{item.url}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyShortcut(item.id, item.url)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#24324B] px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 hover:border-cyan-500/50"
                >
                  {copiedShortcut === item.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedShortcut === item.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Installed iPhone Live Awareness & Apple Shortcuts Automation Bridge */}
        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <Radio className="h-5 w-5 shrink-0 text-cyan-400 mt-0.5" />
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                iPhone Live Awareness &amp; Apple Shortcuts Bridge
              </h3>
              <p className="text-xs leading-relaxed text-slate-400 mt-1">
                Apple iOS protects other apps in the background so no web app can silently spy on SMS or calls. Instead, MOE stays continuously aware of your iPhone through{' '}
                <span className="text-slate-200">auto-sync whenever you open the installed app</span>,{' '}
                <span className="text-slate-200">iOS Share Sheet</span>, opt-in GPS, and{' '}
                <span className="text-slate-200">Apple Shortcuts Personal Automations</span> below.
              </p>
            </div>
          </div>

          {/* Live iPhone Device Status */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3">
              <span className="text-[11px] text-slate-400">App Mode</span>
              <p className={`mt-0.5 font-medium ${iphoneContext.isInstalledPwa ? 'text-emerald-400' : 'text-cyan-300'}`}>
                {iphoneContext.isInstalledPwa ? 'Installed PWA' : iphoneContext.isIOS ? 'iPhone Safari' : 'Desktop Web'}
              </p>
            </div>
            <div className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Wifi className="h-3 w-3" />
                Network
              </span>
              <p className={`mt-0.5 font-medium ${iphoneContext.isOnline ? 'text-emerald-400' : 'text-amber-400'}`}>
                {iphoneContext.isOnline
                  ? `Online${iphoneContext.networkType ? ` (${iphoneContext.networkType.toUpperCase()})` : ''}`
                  : 'Offline'}
              </p>
            </div>
            <div className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Battery className="h-3 w-3" />
                Battery
              </span>
              <p className="mt-0.5 font-mono tabular-nums text-slate-200">
                {iphoneContext.batteryLevel !== undefined
                  ? `${Math.round(iphoneContext.batteryLevel * 100)}%${iphoneContext.batteryCharging ? ' · Charging' : ''}`
                  : 'Managed by iOS'}
              </p>
            </div>
            <div className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3">
              <span className="text-[11px] text-slate-400">Foreground Sync</span>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-200">
                {iphoneContext.lastForegroundSyncAt
                  ? new Date(iphoneContext.lastForegroundSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : 'Auto on resume'}
              </p>
            </div>
          </div>

          {/* Opt-in GPS Location Context */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                {iphoneContext.locationLabel ? 'GPS Context Active' : 'Share Live GPS Context (Optional)'}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-400 truncate">
                {iphoneContext.locationLabel || 'Off — tap Enable so MOE knows your current coordinates'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestLocation}
              disabled={locationLoading}
              className="shrink-0 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
            >
              {locationLoading ? 'Locating...' : iphoneContext.locationLabel ? 'Refresh GPS' : 'Enable GPS'}
            </button>
          </div>
          {locationError && (
            <p className="text-[11px] text-amber-300">{locationError}</p>
          )}

          {/* Apple Shortcuts Personal Automation URLs */}
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-slate-300">
              Apple Shortcuts → Automation → + → Open URL (feeds live events straight to MOE):
            </p>
            {iphoneBridgeAutomations.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200 truncate">{item.label}</p>
                  <p className="font-mono text-[11px] text-slate-500 truncate">{item.url}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyShortcut(item.id, item.url)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#24324B] px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 hover:border-cyan-500/50"
                >
                  {copiedShortcut === item.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedShortcut === item.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
          </div>

          {/* Live iPhone Activity Feed */}
          <div className="space-y-2.5 border-t border-[#1F2A3E] pt-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <Activity className="h-3.5 w-3.5 text-cyan-400" />
                Live iPhone Activity Feed ({workspace.iphoneEvents?.length || 0})
              </span>
              {(workspace.iphoneEvents?.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={onClearIphoneEvents}
                  className="text-[11px] text-slate-400 hover:text-red-300"
                >
                  Clear Feed
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={quickEventText}
                onChange={(e) => setQuickEventText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && quickEventText.trim()) {
                    onAddIphoneEvent({
                      type: 'shortcut',
                      source: 'iPhone Quick Update',
                      title: quickEventText.trim(),
                      detail: 'Logged directly from device',
                    });
                    setQuickEventText('');
                  }
                }}
                placeholder="Push quick status to MOE (e.g. Heading to print shop)..."
                className="flex-1 rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                disabled={!quickEventText.trim()}
                onClick={() => {
                  if (!quickEventText.trim()) return;
                  onAddIphoneEvent({
                    type: 'shortcut',
                    source: 'iPhone Quick Update',
                    title: quickEventText.trim(),
                    detail: 'Logged directly from device',
                  });
                  setQuickEventText('');
                }}
                className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
              >
                Push Update
              </button>
            </div>

            {workspace.iphoneEvents && workspace.iphoneEvents.length > 0 ? (
              <div className="max-h-44 space-y-1.5 overflow-y-auto">
                {workspace.iphoneEvents.slice(0, 12).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-200 truncate">{ev.title}</span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                        {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {ev.source}{ev.detail ? ` · ${ev.detail}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                No iPhone automation events logged yet. Copy any Shortcut URL above or push a quick update to test—MOE immediately reads this feed in Voice &amp; Chat.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
