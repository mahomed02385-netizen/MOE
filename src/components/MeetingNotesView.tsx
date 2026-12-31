import { useEffect, useRef, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Clock,
  FileAudio,
  Loader2,
  Mic,
  Package,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AssistantSettings,
  MeetingNoteRecord,
  MemoryCategory,
  PersonalMemoryItem,
  ReminderTask,
  WhatsAppOrder,
} from '../types';
import { createId, formatCurrency } from '../services/localVault';

interface MeetingNotesViewProps {
  meetings: MeetingNoteRecord[];
  settings: AssistantSettings;
  onAddMeeting: (meeting: MeetingNoteRecord) => void;
  onMarkApplied: (id: string) => void;
  onDeleteMeeting: (id: string) => void;
  onAddReminder: (task: ReminderTask) => void;
  onAddMemory: (mem: PersonalMemoryItem) => void;
  onAddOrder: (order: WhatsAppOrder) => void;
  onLogSignal: (eventType: string, summary: string) => void;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return '';
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MeetingNotesView({
  meetings,
  settings,
  onAddMeeting,
  onMarkApplied,
  onDeleteMeeting,
  onAddReminder,
  onAddMemory,
  onAddOrder,
  onLogSignal,
}: MeetingNotesViewProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [clientHint, setClientHint] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const durationRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const processAudioBlob = async (blob: Blob, recordedSeconds: number) => {
    setProcessing(true);
    setError(null);
    setNotice(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          resolve(raw.includes(',') ? raw.split(',')[1] : raw);
        };
        reader.onerror = () => reject(new Error('Failed to read audio recording.'));
        reader.readAsDataURL(blob);
      });

      const cleanMime = (blob.type || 'audio/mp4').split(';')[0];
      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: cleanMime,
          clientHint: clientHint.trim(),
          currency: settings.currency || 'ZAR',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to transcribe meeting audio.');

      const record: MeetingNoteRecord = {
        id: createId('mtg'),
        title: data.meetingTitle || (clientHint.trim() ? `Meeting with ${clientHint.trim()}` : 'Client Meeting Note'),
        clientName: data.clientName || clientHint.trim() || 'Client',
        durationSec: recordedSeconds,
        transcript: data.transcript || '',
        summary: data.summary || 'Transcription completed.',
        actionItems: Array.isArray(data.actionItems)
          ? data.actionItems.map((a: unknown) =>
              typeof a === 'string'
                ? { title: a, priority: 'normal' as const }
                : {
                    title: String((a as Record<string, unknown>).title || ''),
                    dueAt: (a as Record<string, unknown>).dueAt
                      ? String((a as Record<string, unknown>).dueAt)
                      : undefined,
                    priority:
                      (a as Record<string, unknown>).priority === 'high'
                        ? ('high' as const)
                        : ('normal' as const),
                  }
            ).filter((a: { title: string }) => Boolean(a.title.trim()))
          : [],
        memories: Array.isArray(data.memories)
          ? data.memories
              .map((m: Record<string, unknown>) => ({
                category: (m.category as MemoryCategory) || 'business',
                fact: String(m.fact || '').trim(),
              }))
              .filter((m: { fact: string }) => Boolean(m.fact))
          : [],
        isOrder: Boolean(data.isOrder),
        orderSummary: data.orderSummary || undefined,
        orderItems: Array.isArray(data.orderItems) ? data.orderItems : undefined,
        estimatedTotal: typeof data.estimatedTotal === 'number' ? data.estimatedTotal : undefined,
        appliedToVault: false,
        createdAt: new Date().toISOString(),
      };

      onAddMeeting(record);
      onLogSignal('meeting_recorded', `Transcribed meeting: ${record.title}`);
      setClientHint('');
      setNotice('Meeting transcribed and action items extracted. Review and apply to your vault below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process meeting recording.');
    } finally {
      setProcessing(false);
    }
  };

  const handleStartRecording = async () => {
    setError(null);
    setNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'audio/mp4';
        const blob = new Blob(chunksRef.current, { type: finalType });
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        if (blob.size > 0) {
          processAudioBlob(blob, durationRef.current);
        }
      };

      durationRef.current = 0;
      setElapsedSec(0);
      recorder.start(1000);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        durationRef.current += 1;
        setElapsedSec(durationRef.current);
      }, 1000);
    } catch {
      setError('Microphone permission denied or unavailable. You can upload a voice memo file instead.');
    }
  };

  const handleStopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processAudioBlob(file, 0);
    e.target.value = '';
  };

  const handleApplyAll = (m: MeetingNoteRecord) => {
    let addedTasks = 0;
    let addedMemories = 0;
    let addedOrder = false;

    for (const item of m.actionItems) {
      onAddReminder({
        id: createId('rem'),
        title: item.title,
        notes: `From meeting: ${m.title}`,
        dueAt: item.dueAt || new Date(Date.now() + 86400000).toISOString(),
        priority: item.priority || 'normal',
        category: 'business',
        completed: false,
        notified: false,
        createdAt: new Date().toISOString(),
      });
      addedTasks++;
    }

    for (const mem of m.memories) {
      onAddMemory({
        id: createId('mem'),
        category: mem.category || 'business',
        fact: `${m.clientName ? `[${m.clientName}] ` : ''}${mem.fact}`,
        kind: 'fact',
        source: 'conversation',
        sensitive: false,
        pinned: false,
        updatedAt: new Date().toISOString(),
      });
      addedMemories++;
    }

    if (m.isOrder) {
      onAddOrder({
        id: createId('ord'),
        source: 'whatsapp_paste',
        customerName: m.clientName || m.title,
        phone: '',
        items:
          m.orderItems && m.orderItems.length > 0
            ? m.orderItems
            : [{ name: m.orderSummary || m.title, qty: 1, unitPrice: m.estimatedTotal || 0 }],
        estimatedTotal: m.estimatedTotal || 0,
        currency: settings.currency || 'ZAR',
        deliveryNotes: m.orderSummary || m.summary,
        urgency: 'normal',
        status: 'new',
        rawMessage: m.transcript.slice(0, 600),
        alertAcknowledged: true,
        createdAt: new Date().toISOString(),
      });
      addedOrder = true;
    }

    onMarkApplied(m.id);
    onLogSignal(
      'meeting_applied',
      `Applied meeting "${m.title}" (${addedTasks} tasks, ${addedMemories} memories${addedOrder ? ', 1 order' : ''})`
    );
    setNotice(
      `Applied to vault: ${addedTasks} task(s), ${addedMemories} memory item(s)${addedOrder ? ', and 1 new order' : ''}.`
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <FileAudio className="h-5 w-5 text-cyan-400" />
          Voice Meeting Notes &amp; Auto-Extractor
        </h1>
        <p className="mt-0.5 text-xs text-slate-400">
          Record in-person client consultations on your iPhone or upload voice memos—MOE transcribes and pulls out orders, preferences, and deadlines automatically.
        </p>
      </div>

      {/* Live Recorder Studio Card */}
      <div className="rounded-2xl border border-[#1F2A3E] bg-[#111827] p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={clientHint}
            onChange={(e) => setClientHint(e.target.value)}
            placeholder="Client or meeting topic (optional, e.g. 'Apex Streetwear Sample Review')"
            className="rounded-xl border border-[#24324B] bg-[#0B111E] px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />

          <div className="flex items-center gap-2">
            {!isRecording ? (
              <button
                type="button"
                onClick={handleStartRecording}
                disabled={processing}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                <Mic className="h-4 w-4" />
                Start Recording Meeting
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop &amp; Transcribe ({formatDuration(elapsedSec)})
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isRecording || processing}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#24324B] bg-[#161F30] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-cyan-400" />
              Upload Audio
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleUploadFile}
              className="hidden"
            />
          </div>
        </div>

        {isRecording && (
          <div className="flex items-center justify-between rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
            <span className="flex items-center gap-2 font-medium">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
              Recording client meeting...
            </span>
            <span className="font-mono font-semibold tabular-nums">{formatDuration(elapsedSec)}</span>
          </div>
        )}

        {processing && (
          <div className="flex items-center gap-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200">
            <Loader2 className="h-4 w-4 animate-spin" />
            MOE is transcribing audio and extracting orders, client preferences, and deadlines...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
            {notice}
          </div>
        )}
      </div>

      {/* Saved Meeting Notes Archive */}
      {meetings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#24324B] bg-[#0E1525] p-8 text-center">
          <Mic className="mx-auto mb-2.5 h-8 w-8 text-cyan-400/60" />
          <p className="text-sm font-medium text-slate-200">No recorded meetings yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Tap “Start Recording Meeting” before a client briefing or upload an iPhone Voice Memo to auto-extract tasks and orders.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {meetings.map((m) => (
            <div key={m.id} className="rounded-2xl border border-[#1F2A3E] bg-[#111827] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-semibold text-white">{m.title}</h3>
                    {m.appliedToVault && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Applied to Vault
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {m.clientName} · {new Date(m.createdAt).toLocaleString()}
                    {m.durationSec > 0 ? ` · ${formatDuration(m.durationSec)}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {!m.appliedToVault && (
                    <button
                      type="button"
                      onClick={() => handleApplyAll(m)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Apply All to Vault
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteMeeting(m.id)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                    aria-label="Delete meeting note"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-200">{m.summary}</p>

              {/* Extracted Cards */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {/* Action Items / Reminders */}
                <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                    <Clock className="h-3.5 w-3.5" />
                    Tasks &amp; Deadlines ({m.actionItems.length})
                  </div>
                  {m.actionItems.length === 0 ? (
                    <p className="text-[11px] text-slate-500">None detected</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {m.actionItems.map((it, idx) => (
                        <li key={idx} className="leading-snug">
                          • {it.title}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Extracted Client Preferences / Memories */}
                <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-violet-300">
                    <Brain className="h-3.5 w-3.5" />
                    Client Preferences ({m.memories.length})
                  </div>
                  {m.memories.length === 0 ? (
                    <p className="text-[11px] text-slate-500">None detected</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {m.memories.map((mem, idx) => (
                        <li key={idx} className="leading-snug">
                          • {mem.fact}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Detected Order */}
                <div className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                    <Package className="h-3.5 w-3.5" />
                    Order Detection
                  </div>
                  {m.isOrder ? (
                    <div className="space-y-1 text-xs text-slate-200">
                      <p>{m.orderSummary || 'Order intent detected in conversation.'}</p>
                      {typeof m.estimatedTotal === 'number' && m.estimatedTotal > 0 && (
                        <p className="font-mono font-semibold text-emerald-300">
                          Est. {formatCurrency(m.estimatedTotal, settings.currency || 'ZAR')}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">No purchase order mentioned</p>
                  )}
                </div>
              </div>

              {/* Collapsible Full Transcript */}
              {m.transcript && (
                <details className="rounded-xl border border-[#1F2A3E] bg-[#0A101C] px-3.5 py-2.5 text-xs">
                  <summary className="cursor-pointer font-medium text-slate-400 hover:text-slate-200">
                    View Full Transcript
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap leading-relaxed text-slate-300">{m.transcript}</p>
                </details>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
