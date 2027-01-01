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
import { buildWhatsAppLink, formatCurrency } from '../services/localVault';
import { triggerHaptic } from '../services/audioAlerts';
import { useMoeWardrobe } from '../services/moeWardrobe';
import { PWAInstallButton } from './PWAInstallButton';
import { MoeMemojiAvatar } from './MoeHologramPortrait';
import { MoeWardrobeSheet } from './MoeWardrobeSheet';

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
  const [closetOpen, setClosetOpen] = useState(false);
  const { outfit } = useMoeWardrobe();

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
  const unpaidInvoices = workspace.invoices.filter((i) => i.status !== 'paid');
  const unpaidTotal = unpaidInvoices.reduce((sum, i) => sum + i.total, 0);

  // One-of-a-kind Smart Follow-Up Radar: surfaces real pending orders & unpaid ZAR invoices with 1-tap WhatsApp follow-ups
  const followUpTargets = [
    ...unpaidInvoices.slice(0, 2).map((inv) => {
      const contact = workspace.contacts.find(
        (c) => c.name.toLowerCase() === inv.clientName.toLowerCase()
      );
      const eftHint = workspace.settings.bankAccountNumber
        ? ` EFT: ${workspace.settings.bankName || 'Bank'} Acc ${workspace.settings.bankAccountNumber} (Ref: ${inv.invoiceNumber}).`
        : '';
      const message = `Good day ${inv.clientName}, hope you're well! Quick follow-up on invoice ${inv.invoiceNumber} (${formatCurrency(inv.total, inv.currency)}) from ${workspace.settings.businessName || 'our studio'}.${eftHint} Please let us know if you need anything else.`;
      return {
        id: `inv_${inv.id}`,
        title: `${inv.clientName} · ${inv.invoiceNumber}`,
        detail: `Unpaid ${formatCurrency(inv.total, inv.currency)}`,
        href: buildWhatsAppLink(contact?.whatsappPhone || '', message),
        kind: 'invoice' as const,
      };
    }),
    ...workspace.orders
      .filter((o) => o.status === 'new' || o.status === 'quoted')
      .slice(0, 2)
      .map((ord) => {
        const itemsText = ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ');
        const message = `Good day ${ord.customerName}, checking in from ${workspace.settings.businessName || 'our studio'} regarding your order (${itemsText}, est. ${formatCurrency(ord.estimatedTotal, ord.currency)}). Ready to lock in your sizes and start production whenever you give the green light!`;
        return {
          id: `ord_${ord.id}`,
          title: `${ord.customerName} · Order`,
          detail: `${itemsText} · ${formatCurrency(ord.estimatedTotal, ord.currency)}`,
          href: buildWhatsAppLink(ord.customerPhone || '', message),
          kind: 'order' as const,
        };
      }),
  ].slice(0, 3);

  const handleInstantCeoPulse = () => {
    triggerHaptic('medium');
    const honorific = workspace.settings.honorific || 'sir';
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const parts = [
      `${greet}, ${honorific}. Today I'm wearing my ${outfit.outfitName} for ${outfit.dayLabel}.`,
      newOrdersCount > 0
        ? `You have ${newOrdersCount} new WhatsApp ${newOrdersCount === 1 ? 'order' : 'orders'} awaiting review.`
        : 'Your WhatsApp order queue is clear.',
      unpaidTotal > 0
        ? `Unpaid receivables currently stand at ${formatCurrency(unpaidTotal, workspace.settings.currency)} across ${unpaidInvoices.length} ${unpaidInvoices.length === 1 ? 'invoice' : 'invoices'}.`
        : 'All invoices are settled.',
      openRemindersCount > 0
        ? `There ${openRemindersCount === 1 ? 'is' : 'are'} ${openRemindersCount} open ${openRemindersCount === 1 ? 'reminder' : 'reminders'} on your schedule.`
        : 'No overdue reminders.',
      'All systems nominal and standing by.',
    ];
    onSpeakText(parts.join(' '));
  };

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
    <div className="space-y-5">
      {/* Executive Briefing Liquid Glass Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-[28px] ios-glass p-4 sm:p-6 lg:flex-row lg:items-center">
        <div className="flex items-start gap-3.5 sm:gap-4 max-w-2xl min-w-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setClosetOpen(true);
            }}
            className="group relative shrink-0 rounded-full mt-0.5 transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
            title={`M.O.E. is wearing ${outfit.outfitName} (${outfit.garmentDetail}) — tap to open Daily Closet`}
            aria-label="Open M.O.E. Daily Closet"
          >
            <MoeMemojiAvatar sizeClass="h-12 w-12 sm:h-14 sm:w-14 ring-2 ring-white/25 group-hover:ring-[#5AC8FA]" />
          </button>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.025em] text-white">
              Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}
              {workspace.settings.ownerName ? `, ${workspace.settings.ownerName}` : `, ${workspace.settings.honorific || 'sir'}`}.
            </h2>
            <p className="text-[13.5px] sm:text-sm leading-relaxed text-white/70">
              {briefingScript ||
                'All business records are synced and ready. Start a live voice session, screen an unknown caller, or play your spoken executive briefing.'}
            </p>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setClosetOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5AC8FA] hover:text-white pt-0.5"
            >
              <span>
                {outfit.dayLabel} Look: {outfit.outfitName} ({outfit.garmentDetail})
              </span>
              <span className="text-white/40">·</span>
              <span className="underline underline-offset-2">Daily Closet</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSpeakingAudio ? (
            <button
              type="button"
              onClick={onStopSpeech}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#FF9F0A]/45 bg-[#FF9F0A]/20 px-4 py-2 text-xs font-semibold text-[#FFD60A] hover:bg-[#FF9F0A]/30 whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5" />
              Stop Audio
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleInstantCeoPulse}
                className="ios-glass-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                title="Instant spoken ZAR & operations CEO pulse"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#30D158]" />
                CEO Pulse
              </button>
              <button
                type="button"
                onClick={onPlayBriefing}
                disabled={isGeneratingBriefing}
                className="ios-glass-btn inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 whitespace-nowrap"
              >
                <Volume2 className="h-4 w-4 text-[#5AC8FA]" />
                {isGeneratingBriefing ? 'Preparing…' : 'AI Briefing'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onStartLiveVoice}
            className="ios-primary-btn inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Mic className="h-4 w-4" />
            Speak with M.O.E.
          </button>
        </div>
      </section>

      {/* 4-Column iOS 28 Liquid Glass Widget KPI Tiles */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="rounded-[24px] ios-glass p-4.5 text-left transition-all hover:border-white/25 active:scale-[0.98]"
        >
          <p className="text-xs font-medium text-slate-300/80">New WhatsApp Orders</p>
          <p className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${newOrdersCount > 0 ? 'text-[#FF9F0A]' : 'text-white'}`}>
            {newOrdersCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('screener')}
          className="rounded-[24px] ios-glass p-4.5 text-left transition-all hover:border-white/25 active:scale-[0.98]"
        >
          <p className="text-xs font-medium text-slate-300/80">Unknown Callers Pending</p>
          <p className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${pendingScreenedCount > 0 ? 'text-[#FFD60A]' : 'text-white'}`}>
            {pendingScreenedCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="rounded-[24px] ios-glass p-4.5 text-left transition-all hover:border-white/25 active:scale-[0.98]"
        >
          <p className="text-xs font-medium text-slate-300/80">Open Reminders</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
            {openRemindersCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="rounded-[24px] ios-glass p-4.5 text-left transition-all hover:border-white/25 active:scale-[0.98]"
        >
          <p className="text-xs font-medium text-slate-300/80">Unpaid Invoices</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#5AC8FA]">
            {formatCurrency(unpaidTotal, workspace.settings.currency)}
          </p>
        </button>
      </div>

      {/* Main Split: iMessage-Style Liquid Glass Console + Grouped Apple Settings Right Rail */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* M.O.E. Command Console */}
        <section className="flex flex-col rounded-[28px] ios-glass overflow-hidden lg:col-span-8">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h3 className="font-display text-base font-semibold text-white">
                  M.O.E. Command Console
                </h3>
                <span className="text-white/25">·</span>
                <span
                  className={`font-mono text-[11px] font-medium uppercase tracking-wider ${
                    jarvisState === 'FAILED'
                      ? 'text-[#FF453A]'
                      : jarvisState === 'AWAITING_APPROVAL'
                        ? 'text-[#FF9F0A]'
                        : jarvisState === 'COMPLETED'
                          ? 'text-[#30D158]'
                          : jarvisState === 'IDLE'
                            ? 'text-slate-400'
                            : 'text-[#5AC8FA]'
                  }`}
                >
                  {jarvisState.replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {workspace.memories?.length || 0} personal memories · {workspace.habits.filter((h) => h.active).length} active habits
              </p>
            </div>
            {workspace.chatHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                className="ios-glass-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-slate-300 hover:text-[#FF453A]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          <div className="min-h-[340px] max-h-[460px] flex-1 space-y-3.5 overflow-y-auto p-5">
            {workspace.chatHistory.length === 0 ? (
              <div className="space-y-4 py-6">
                <p className="text-sm text-slate-300">
                  Ask M.O.E. anything about your business, drop a receipt or WhatsApp screenshot, record a voice memo, or issue a direct command:
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onSendChat(prompt, useWebSearch)}
                      className="ios-glass-inset rounded-[20px] px-4 py-3 text-left text-xs leading-relaxed text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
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
                    className={`max-w-[88%] rounded-[22px] px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'rounded-tr-md bg-[#0A84FF] text-white shadow-[0_8px_22px_rgba(10,132,255,0.28)]'
                        : 'rounded-tl-md bg-white/[0.08] border border-white/12 text-slate-100'
                    }`}
                  >
                    <div
                      className={`mb-1 flex items-center justify-between gap-4 text-[11px] ${
                        msg.role === 'user' ? 'text-blue-100/90' : 'text-slate-400'
                      }`}
                    >
                      <span className="font-semibold">{msg.role === 'user' ? 'You' : 'M.O.E.'}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {msg.role === 'assistant' && (
                          <button
                            type="button"
                            onClick={() => onSpeakText(msg.text)}
                            className="text-slate-300 hover:text-[#5AC8FA]"
                            title="Speak aloud as M.O.E."
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {msg.toolActions && msg.toolActions.length > 0 && (
                      <div className="mt-2.5 space-y-1 border-t border-white/15 pt-2 text-xs text-[#30D158]">
                        {msg.toolActions.map((act, idx) => (
                          <p key={idx}>✓ {act}</p>
                        ))}
                      </div>
                    )}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-white/15 pt-2 text-xs">
                        {msg.sources.map((src, idx) => (
                          <a
                            key={idx}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#5AC8FA] hover:underline"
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
            <div className="mx-5 mb-2 rounded-2xl border border-[#5AC8FA]/35 bg-[#5AC8FA]/12 px-4 py-2 text-xs text-cyan-100">
              {mediaStatus}
            </div>
          )}
          {chatError && (
            <div className="mx-5 mb-2 rounded-2xl border border-[#FF453A]/35 bg-[#FF453A]/12 px-4 py-2 text-xs text-red-200">
              {chatError}
            </div>
          )}

          {/* Apple Liquid Glass Composer Bar */}
          <div className="border-t border-white/10 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center gap-2 min-w-0">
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
                placeholder="Ask M.O.E., browse the web, or log an order…"
                className="min-w-0 flex-1 rounded-full! border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm text-white placeholder-white/40 outline-none focus:border-[#5AC8FA]"
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={isSendingChat || !input.trim()}
                className="ios-primary-btn inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 sm:px-5 py-2 text-sm font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                <span>{isSendingChat ? 'Thinking…' : 'Send'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUseWebSearch((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                    useWebSearch
                      ? 'border-[#5AC8FA]/50 bg-[#0A84FF]/20 text-[#5AC8FA]'
                      : 'ios-glass-btn text-slate-300'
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
                  className="ios-glass-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-slate-200 whitespace-nowrap"
                >
                  <Paperclip className="h-3.5 w-3.5 text-[#5AC8FA]" />
                  Scan Receipt / Screenshot
                </button>

                <button
                  type="button"
                  disabled={isProcessingMedia}
                  onClick={toggleVoiceMemo}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                    isRecordingMemo
                      ? 'border-[#FF453A]/55 bg-[#FF453A]/20 text-red-200'
                      : 'ios-glass-btn text-slate-200'
                  }`}
                >
                  {isRecordingMemo ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-[#5AC8FA]" />}
                  {isRecordingMemo ? 'Stop & Transcribe' : 'Voice Memo'}
                </button>
              </div>
              <span className="text-[11px] text-slate-400">Press ⌘K for Spotlight</span>
            </div>
          </div>
        </section>

        {/* Right Rail: Apple iOS 28 Grouped Inset Action List + Habit Intelligence */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-[28px] ios-glass overflow-hidden">
            <div className="px-5 pt-4 pb-2.5 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Rapid Actions</h3>
            </div>

            <div className="divide-y divide-white/[0.08] px-2 pb-2">
              <button
                type="button"
                onClick={onStartQuickScreen}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.07]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF9F0A]/20 text-[#FF9F0A]">
                  <PhoneIncoming className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#FFD60A]">Screen Unknown Caller Live</p>
                  <p className="text-[11px] text-slate-300/80 truncate">Ask who they are &amp; get verdict</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.07]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/20 text-[#5AC8FA]">
                  <ShoppingBag className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Check WhatsApp Order</p>
                  <p className="text-[11px] text-slate-400 truncate">Extract garment specs, sizes &amp; alert</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.07]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/20 text-[#5AC8FA]">
                  <Shirt className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Inspect Artwork &amp; Price Batch</p>
                  <p className="text-[11px] text-slate-400 truncate">Print readiness, tech packs &amp; margins</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('intelligence')}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.07]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/20 text-[#5AC8FA]">
                  <ListChecks className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Task Planner &amp; Intelligence</p>
                  <p className="text-[11px] text-slate-400 truncate">Multi-step plans, docs &amp; proposals</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('automations')}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.07]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/20 text-[#5AC8FA]">
                  <Workflow className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Automations &amp; Workflows</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {workspace.automations?.filter((a) => a.status === 'active').length || 0} active routines &amp; iPhone triggers
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('memory')}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.07]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/20 text-[#5AC8FA]">
                  <Brain className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Personal Memory Vault</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {workspace.memories?.length || 0} stored facts &amp; preferences
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('crm')}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.07]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#30D158]/20 text-[#30D158]">
                  <PhoneCall className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Phone Book &amp; Quick Dial</p>
                  <p className="text-[11px] text-slate-400 truncate">Sync Google/iPhone contacts &amp; call out</p>
                </div>
              </button>
            </div>

            <div className="px-4 pb-4">
              <PWAInstallButton />
            </div>
          </div>

          {/* Proactive Habit Intelligence */}
          <div className="rounded-[28px] ios-glass p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-[#5AC8FA]" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Habit Intelligence
                </h3>
              </div>
              <button
                type="button"
                onClick={onDistillHabits}
                disabled={isDistillingHabits}
                className="ios-glass-btn inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-[#5AC8FA] disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                {isDistillingHabits ? 'Learning…' : 'Refresh'}
              </button>
            </div>

            {workspace.proactiveSuggestions.length > 0 ? (
              <div className="divide-y divide-white/10 rounded-[20px] ios-glass-inset">
                {workspace.proactiveSuggestions.map((s) => (
                  <div key={s.id} className="p-3.5">
                    <p className="text-xs font-semibold text-white">{s.title}</p>
                    <p className="mt-1 text-xs text-slate-300/80">{s.detail}</p>
                    <button
                      type="button"
                      onClick={() => onRunSuggestion(s)}
                      className="mt-2 text-xs font-semibold text-[#5AC8FA] hover:text-white"
                    >
                      {s.actionLabel} →
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-slate-300/80">
                M.O.E. observes your local actions ({workspace.signals.length} signals recorded). Tap Refresh to distill new habits and routine nudges.
              </p>
            )}

            {workspace.habits.filter((h) => h.active).length > 0 && (
              <div className="border-t border-white/10 pt-3 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">Top Learned Habits</p>
                {workspace.habits
                  .filter((h) => h.active)
                  .slice(0, 3)
                  .map((h) => (
                    <p key={h.id} className="text-xs text-slate-200">
                      · {h.rule}
                    </p>
                  ))}
              </div>
            )}
          </div>

          {/* One-of-a-Kind Smart WhatsApp Follow-Up Radar */}
          {followUpTargets.length > 0 && (
            <div className="rounded-[28px] ios-glass p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-white">
                  Smart Follow-Up Radar
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[#30D158]">
                  {followUpTargets.length} ready
                </span>
              </div>
              <div className="divide-y divide-white/10 rounded-[20px] ios-glass-inset">
                {followUpTargets.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2.5 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-white/60 truncate">{item.detail}</p>
                    </div>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-[#30D158]/20 border border-[#30D158]/40 px-3 py-1 text-[11px] font-semibold text-[#30D158] hover:bg-[#30D158]/30 whitespace-nowrap"
                    >
                      WhatsApp
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      <MoeWardrobeSheet
        isOpen={closetOpen}
        onClose={() => setClosetOpen(false)}
        honorific={workspace.settings.honorific || 'sir'}
        voiceId={workspace.settings.liveVoiceId}
        speakingRate={workspace.settings.speakingRate}
        variant="modal"
      />
    </div>
  );
}
