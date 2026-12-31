import { useEffect, useRef, useState } from 'react';
import {
  Brain,
  ExternalLink,
  Globe,
  ListChecks,
  Mic,
  Paperclip,
  PhoneCall,
  PhoneIncoming,
  Send,
  Shirt,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Workflow,
} from 'lucide-react';
import type {
  ChatMessage,
  JarvisEngineState,
  LocalWorkspaceState,
  ProactiveSuggestion,
  WorkspaceSection,
} from '../types';
import { formatCurrency } from '../services/localVault';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  workspace: LocalWorkspaceState;
  jarvisState: JarvisEngineState;
  briefingScript: string | null;
  isGeneratingBriefing: boolean;
  isSpeakingAudio: boolean;
  onPlayBriefing: () => void;
  onStopSpeech: () => void;
  onSpeakText: (text: string) => void;
  onStartLiveVoice: () => void;
  onStartQuickScreen: () => void;
  onSendChat: (message: string, useWebSearch: boolean) => Promise<void>;
  onClearChat: () => void;
  isSendingChat: boolean;
  chatError: string | null;
  onScanFile: (file: File) => Promise<string>;
  onTranscribeVoiceMemo: (blob: Blob) => Promise<string>;
  onNavigate: (section: WorkspaceSection) => void;
  onRunSuggestion: (s: ProactiveSuggestion) => void;
  onDistillHabits: () => void;
  isDistillingHabits: boolean;
}

export function CommandDeckView({
  workspace,
  jarvisState,
  briefingScript,
  isGeneratingBriefing,
  isSpeakingAudio,
  onPlayBriefing,
  onStopSpeech,
  onSpeakText,
  onStartLiveVoice,
  onStartQuickScreen,
  onSendChat,
  onClearChat,
  isSendingChat,
  chatError,
  onScanFile,
  onTranscribeVoiceMemo,
  onNavigate,
  onRunSuggestion,
  onDistillHabits,
  isDistillingHabits,
}: Props) {
  const [input, setInput] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [isRecordingMemo, setIsRecordingMemo] = useState(false);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const [mediaStatus, setMediaStatus] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [workspace.chatHistory]);

  const newOrdersCount = workspace.orders.filter((o) => o.status === 'new').length;
  const pendingScreenedCount = workspace.screened.filter(
    (s) => s.status === 'awaiting_identity' || s.status === 'screened_ready'
  ).length;
  const openRemindersCount = workspace.reminders.filter((r) => !r.completed).length;
  const unpaidTotal = workspace.invoices
    .filter((i) => i.status !== 'paid')
    .reduce((sum, i) => sum + i.total, 0);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isSendingChat) return;
    setInput('');
    await onSendChat(trimmed, useWebSearch);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setIsProcessingMedia(true);
    setMediaStatus(`Scanning ${file.name}...`);
    try {
      const summary = await onScanFile(file);
      setMediaStatus(summary);
    } catch (err) {
      setMediaStatus(err instanceof Error ? err.message : 'File scan failed.');
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const toggleVoiceMemo = async () => {
    if (isRecordingMemo && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecordingMemo(false);
      return;
    }
    try {
      setMediaStatus(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const resolvedMime = recorder.mimeType || preferredMime || 'audio/mp4';
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        setIsProcessingMedia(true);
        setMediaStatus('Transcribing voice memo and extracting action items...');
        try {
          const summary = await onTranscribeVoiceMemo(blob);
          setMediaStatus(summary);
        } catch (err) {
          setMediaStatus(err instanceof Error ? err.message : 'Transcription failed.');
        } finally {
          setIsProcessingMedia(false);
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      setIsRecordingMemo(true);
    } catch {
      setMediaStatus('Microphone access denied. Please allow microphone access to record a voice memo.');
    }
  };

  const quickPrompts = [
    'Browse the web for 400gsm blank heavyweight hoodie wholesale suppliers',
    'Give me a quick overview of my unpaid invoices and pending orders',
    'Remind me to follow up with fabric suppliers tomorrow at 10 AM',
    'Remember that I prefer brief 2-sentence WhatsApp replies',
  ];

  return (
    <div className="space-y-6">
      {/* Executive Briefing Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:flex-row lg:items-center">
        <div className="max-w-2xl space-y-1.5">
          <h2 className="font-display text-2xl font-semibold text-white">
            Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}
            {workspace.settings.ownerName ? `, ${workspace.settings.ownerName}` : `, ${workspace.settings.honorific || 'sir'}`}.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            {briefingScript ||
              'All local business records are on-device and ready. Start a live voice session, screen an unknown caller, or play your spoken executive briefing.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isSpeakingAudio ? (
            <button
              type="button"
              onClick={onStopSpeech}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5" />
              Stop Audio
            </button>
          ) : (
            <button
              type="button"
              onClick={onPlayBriefing}
              disabled={isGeneratingBriefing}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2D3C56] bg-[#161F30] px-4 py-2.5 text-xs font-semibold text-slate-100 hover:border-cyan-500/50 hover:text-white disabled:opacity-60 whitespace-nowrap"
            >
              <Volume2 className="h-4 w-4 text-cyan-400" />
              {isGeneratingBriefing ? 'Preparing Briefing...' : 'Play Spoken Briefing'}
            </button>
          )}

          <button
            type="button"
            onClick={onStartLiveVoice}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
          >
            <Mic className="h-4 w-4" />
            Speak with MOE
          </button>
        </div>
      </section>

      {/* 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4 text-left transition-colors hover:border-amber-500/40"
        >
          <p className="text-xs text-slate-400">New WhatsApp Orders</p>
          <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${newOrdersCount > 0 ? 'text-amber-400' : 'text-white'}`}>
            {newOrdersCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('screener')}
          className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4 text-left transition-colors hover:border-cyan-500/40"
        >
          <p className="text-xs text-slate-400">Unknown Callers Pending</p>
          <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${pendingScreenedCount > 0 ? 'text-amber-300' : 'text-white'}`}>
            {pendingScreenedCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4 text-left transition-colors hover:border-cyan-500/40"
        >
          <p className="text-xs text-slate-400">Open Reminders</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
            {openRemindersCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4 text-left transition-colors hover:border-cyan-500/40"
        >
          <p className="text-xs text-slate-400">Unpaid Invoices</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-cyan-400">
            {formatCurrency(unpaidTotal, workspace.settings.currency)}
          </p>
        </button>
      </div>

      {/* Main Split: Conversational Command Deck + Right Rail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Jarvis Chat & Multimodal Intake */}
        <section className="flex flex-col rounded-xl border border-[#1F2A3E] bg-[#111827] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#1F2A3E] px-5 py-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h3 className="font-display text-base font-semibold text-white">
                  MOE Command Console
                </h3>
                <span className="text-slate-600">·</span>
                <span
                  className={`font-mono text-[11px] font-medium uppercase tracking-wider ${
                    jarvisState === 'FAILED'
                      ? 'text-rose-400'
                      : jarvisState === 'AWAITING_APPROVAL'
                        ? 'text-amber-300'
                        : jarvisState === 'COMPLETED'
                          ? 'text-emerald-400'
                          : jarvisState === 'IDLE'
                            ? 'text-slate-400'
                            : 'text-cyan-400'
                  }`}
                >
                  {jarvisState.replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Stateless AI · {workspace.memories?.length || 0} personal memories · {workspace.habits.filter((h) => h.active).length} active habits
              </p>
            </div>
            {workspace.chatHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          <div className="min-h-[340px] max-h-[460px] flex-1 space-y-4 overflow-y-auto p-5">
            {workspace.chatHistory.length === 0 ? (
              <div className="space-y-4 py-6">
                <p className="text-sm text-slate-300">
                  Ask MOE anything about your business, drop a receipt or WhatsApp screenshot, record a voice memo, or issue a direct command:
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onSendChat(prompt, useWebSearch)}
                      className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-2.5 text-left text-xs text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-white"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              workspace.chatHistory.map((msg: ChatMessage) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl border px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-50'
                        : 'border-[#1F2A3E] bg-[#0B111E] text-slate-100'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-4 text-[11px] text-slate-400">
                      <span className="font-medium">{msg.role === 'user' ? 'You' : 'MOE'}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {msg.role === 'assistant' && (
                          <button
                            type="button"
                            onClick={() => onSpeakText(msg.text)}
                            className="text-slate-400 hover:text-cyan-400"
                            title="Speak aloud as MOE"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {msg.toolActions && msg.toolActions.length > 0 && (
                      <div className="mt-2.5 space-y-1 border-t border-[#1F2A3E] pt-2 text-xs text-emerald-400">
                        {msg.toolActions.map((act, idx) => (
                          <p key={idx}>✓ {act}</p>
                        ))}
                      </div>
                    )}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-[#1F2A3E] pt-2 text-xs">
                        {msg.sources.map((src, idx) => (
                          <a
                            key={idx}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-cyan-400 hover:underline"
                          >
                            {src.title || new URL(src.url).hostname}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {mediaStatus && (
            <div className="mx-5 mb-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-200">
              {mediaStatus}
            </div>
          )}
          {chatError && (
            <div className="mx-5 mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
              {chatError}
            </div>
          )}

          {/* Command Input Bar */}
          <div className="border-t border-[#1F2A3E] p-4 space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask MOE, browse the web, paste a URL, say 'call Alex', or log an order..."
                className="flex-1 rounded-lg border border-[#24324B] bg-[#0B111E] px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={isSendingChat || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                {isSendingChat ? 'Thinking...' : 'Send'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUseWebSearch((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap ${
                    useWebSearch
                      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                      : 'border-[#24324B] bg-[#0B111E] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  Web Browse: {useWebSearch ? 'On' : 'Off'}
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isProcessingMedia}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-1.5 font-medium text-slate-300 hover:border-cyan-500/40 hover:text-white whitespace-nowrap"
                >
                  <Paperclip className="h-3.5 w-3.5 text-cyan-400" />
                  Scan Receipt / Screenshot
                </button>

                <button
                  type="button"
                  disabled={isProcessingMedia}
                  onClick={toggleVoiceMemo}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap ${
                    isRecordingMemo
                      ? 'border-red-500/50 bg-red-500/15 text-red-300'
                      : 'border-[#24324B] bg-[#0B111E] text-slate-300 hover:border-cyan-500/40 hover:text-white'
                  }`}
                >
                  {isRecordingMemo ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-cyan-400" />}
                  {isRecordingMemo ? 'Stop & Transcribe' : 'Voice Memo'}
                </button>
              </div>
              <span className="text-[11px] text-slate-500">Press Cmd+K for quick actions</span>
            </div>
          </div>
        </section>

        {/* Right Rail: Quick Gatekeeper + Adaptive Habit Suggestions */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white">Rapid Actions</h3>
            <button
              type="button"
              onClick={onStartQuickScreen}
              className="flex w-full items-center justify-between rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-left transition-colors hover:bg-amber-500/20"
            >
              <div className="flex items-center gap-2.5">
                <PhoneIncoming className="h-4 w-4 text-amber-400" />
                <div>
                  <p className="text-xs font-semibold text-amber-200">Screen Unknown Caller Live</p>
                  <p className="text-[11px] text-amber-300/75">Ask who they are &amp; get verdict</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="flex w-full items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-left transition-colors hover:border-cyan-500/40"
            >
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-4 w-4 text-cyan-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">Check WhatsApp Message for Order</p>
                  <p className="text-[11px] text-slate-400">Extract garment specs, sizes &amp; alert</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="flex w-full items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-left transition-colors hover:border-cyan-500/40"
            >
              <div className="flex items-center gap-2.5">
                <Shirt className="h-4 w-4 text-cyan-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">Inspect Artwork &amp; Price Batch</p>
                  <p className="text-[11px] text-slate-400">Print readiness, tech packs &amp; margins</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="flex w-full items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-left transition-colors hover:border-cyan-500/40"
            >
              <div className="flex items-center gap-2.5">
                <ListChecks className="h-4 w-4 text-cyan-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">Task Planner &amp; Intelligence Hub</p>
                  <p className="text-[11px] text-slate-400">Multi-step plans, docs, proposals &amp; travel</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('automations')}
              className="flex w-full items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-left transition-colors hover:border-cyan-500/40"
            >
              <div className="flex items-center gap-2.5">
                <Workflow className="h-4 w-4 text-cyan-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">Automations &amp; Workflows</p>
                  <p className="text-[11px] text-slate-400">
                    {workspace.automations?.filter((a) => a.status === 'active').length || 0} active routines &amp; iPhone triggers
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="flex w-full items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-left transition-colors hover:border-cyan-500/40"
            >
              <div className="flex items-center gap-2.5">
                <Brain className="h-4 w-4 text-cyan-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">Personal Memory Vault</p>
                  <p className="text-[11px] text-slate-400">
                    {workspace.memories?.length || 0} stored facts, preferences &amp; conflict audit
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('crm')}
              className="flex w-full items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3 text-left transition-colors hover:border-emerald-500/40"
            >
              <div className="flex items-center gap-2.5">
                <PhoneCall className="h-4 w-4 text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">Phone Book &amp; Quick Dial</p>
                  <p className="text-[11px] text-slate-400">Sync Google/iPhone contacts &amp; call out</p>
                </div>
              </div>
            </button>

            <PWAInstallButton />
          </div>

          {/* Proactive Habit Intelligence */}
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-cyan-400" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Habit Intelligence
                </h3>
              </div>
              <button
                type="button"
                onClick={onDistillHabits}
                disabled={isDistillingHabits}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                {isDistillingHabits ? 'Learning...' : 'Refresh'}
              </button>
            </div>

            {workspace.proactiveSuggestions.length > 0 ? (
              <div className="space-y-2.5">
                {workspace.proactiveSuggestions.map((s) => (
                  <div key={s.id} className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3">
                    <p className="text-xs font-semibold text-slate-100">{s.title}</p>
                    <p className="mt-1 text-xs text-slate-400">{s.detail}</p>
                    <button
                      type="button"
                      onClick={() => onRunSuggestion(s)}
                      className="mt-2 text-xs font-medium text-cyan-400 hover:text-cyan-300"
                    >
                      {s.actionLabel} →
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-slate-400">
                MOE observes your local actions ({workspace.signals.length} signals recorded). Click Refresh to distill new habits and personalized routine nudges.
              </p>
            )}

            {workspace.habits.filter((h) => h.active).length > 0 && (
              <div className="border-t border-[#1F2A3E] pt-3 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">Top Learned Habits</p>
                {workspace.habits
                  .filter((h) => h.active)
                  .slice(0, 3)
                  .map((h) => (
                    <p key={h.id} className="text-xs text-slate-300">
                      · {h.rule}
                    </p>
                  ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
