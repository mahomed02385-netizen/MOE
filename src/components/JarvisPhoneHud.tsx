import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Clock,
  ExternalLink,
  Globe,
  LayoutGrid,
  MessageSquareText,
  Mic,
  MicOff,
  Moon,
  PhoneIncoming,
  Radio,
  RotateCcw,
  Send,
  Share2,
  Shield,
  Shirt,
  Shuffle,
  Sparkles,
  Sunrise,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { LiveTranscriptEntry } from '../hooks/useLiveVoice';
import { getTtsSpeechLevel, speakAsJarvis, triggerHaptic } from '../services/audioAlerts';
import { useMoeBackgroundRuntime } from '../services/moeBackgroundEngine';
import {
  buildEndOfDayCloseoutBrief,
  buildInstantCeoBriefText,
  buildMorningBossBrief,
  buildTopInvoiceChaser,
  getProactiveExecutiveAction,
  runInstantMoeCommand,
  type MoeSuperpowerResult,
} from '../services/moeSuperpowers';
import { MOE_POSES, useMoeWardrobe, type MoePoseId } from '../services/moeWardrobe';
import type { JarvisEngineState, LiveWebSource, LocalWorkspaceState, WorkspaceSection } from '../types';
import { JarvisCoreCanvas } from './JarvisCoreCanvas';
import { MoeHologramPortrait, type MoeLivingMood, type MoeReactionKind } from './MoeHologramPortrait';
import { MoeWardrobeSheet } from './MoeWardrobeSheet';

interface JarvisPhoneHudProps {
  isOpen: boolean;
  workspace: LocalWorkspaceState;
  jarvisState?: JarvisEngineState;
  status: 'idle' | 'connecting' | 'live' | 'error';
  mode: 'assistant' | 'screener';
  callerNumber?: string;
  voiceName: string;
  isMuted: boolean;
  isSpeaking: boolean;
  wakeLockActive?: boolean;
  error: string | null;
  transcript: LiveTranscriptEntry[];
  webSources?: LiveWebSource[];
  levelRef: React.RefObject<number>;
  getSpeechLevel?: () => number;
  onStartVoice: (mode: 'assistant' | 'screener', callerNum?: string) => void;
  onToggleMute: () => void;
  onStopVoice: () => void;
  onSendText: (text: string) => void;
  onFinishScreening?: () => void;
  isFinalizingScreen?: boolean;
  onPlayBriefing: () => void;
  onOpenCameraVision?: () => void;
  onNavigateWorkspace: (section: WorkspaceSection) => void;
  onExecuteSuperpower?: (result: MoeSuperpowerResult) => void;
  onClose: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const WAVEFORM_BARS = 31;
const TAP_REACTIONS: MoeReactionKind[] = ['wink', 'smile', 'nod', 'wave'];
const WAKE_WORD_KEY = 'moe_hey_wake_word_v1';

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function JarvisPhoneHud({
  isOpen,
  workspace,
  jarvisState,
  status,
  mode,
  callerNumber,
  voiceName,
  isMuted,
  isSpeaking,
  wakeLockActive,
  error,
  transcript,
  webSources = [],
  levelRef,
  getSpeechLevel,
  onStartVoice,
  onToggleMute,
  onStopVoice,
  onSendText,
  onFinishScreening,
  isFinalizingScreen,
  onPlayBriefing,
  onOpenCameraVision,
  onNavigateWorkspace,
  onExecuteSuperpower,
  onClose,
}: JarvisPhoneHudProps) {
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const { outfit, rayBanSilhouettes, selectByRayBan, pickRandomDay } = useMoeWardrobe();
  const { bgStatus, toggleBackgroundMode } = useMoeBackgroundRuntime(workspace, false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showCloset, setShowCloset] = useState(false);
  const [showPowers, setShowPowers] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [powerInput, setPowerInput] = useState('');
  const [instantReply, setInstantReply] = useState<string | null>(null);
  const [instantActionLink, setInstantActionLink] = useState<string | null>(null);
  const [isSpeakingInstant, setIsSpeakingInstant] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [reaction, setReaction] = useState<{ kind: MoeReactionKind; seq: number } | null>(null);
  const [selectedPose, setSelectedPose] = useState<MoePoseId>('outfit');
  const [wakeWordEnabled, setWakeWordEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(WAKE_WORD_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [wakeWordSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));

  const triggerReaction = useCallback((kind: MoeReactionKind) => {
    setReaction((prev) => ({ kind, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const topChaser = useMemo(() => buildTopInvoiceChaser(workspace), [workspace]);
  const proactiveAction = useMemo(() => getProactiveExecutiveAction(workspace), [workspace]);

  const speakInstantLine = useCallback(
    async (line: string) => {
      setInstantReply(line);
      setIsSpeakingInstant(true);
      try {
        await speakAsJarvis(line, workspace.settings.liveVoiceId, workspace.settings.speakingRate);
      } finally {
        setIsSpeakingInstant(false);
      }
    },
    [workspace.settings.liveVoiceId, workspace.settings.speakingRate]
  );

  const executeHudCommand = useCallback(
    async (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      triggerHaptic('light');

      const instant = runInstantMoeCommand(trimmed, workspace);
      if (instant.handled) {
        if (instant.pose) setSelectedPose(instant.pose);
        onExecuteSuperpower?.(instant);
        if (instant.navigateTo) {
          onClose();
          onNavigateWorkspace(instant.navigateTo);
        }
        if (instant.whatsappUrl) {
          setInstantActionLink(instant.whatsappUrl);
        } else {
          setInstantActionLink(null);
        }
        setShowPowers(false);
        await speakInstantLine(instant.replyText);
        return;
      }

      setShowPowers(false);
      if (status !== 'live' && status !== 'connecting') {
        onStartVoice('assistant');
      }
      onSendText(trimmed);
    },
    [
      onClose,
      onExecuteSuperpower,
      onNavigateWorkspace,
      onSendText,
      onStartVoice,
      speakInstantLine,
      status,
      workspace,
    ]
  );

  const executeHudCommandRef = useRef(executeHudCommand);
  useEffect(() => {
    executeHudCommandRef.current = executeHudCommand;
  }, [executeHudCommand]);

  // Hands-Free "Hey M.O.E." Passive Wake-Word Listener (pauses automatically when live voice is active)
  useEffect(() => {
    if (!isOpen || !wakeWordEnabled || status === 'live' || status === 'connecting' || isSpeakingInstant) {
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;
    let restartTimer = 0;
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-GB';

    recognition.onresult = (ev) => {
      if (cancelled) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (!res?.isFinal) continue;
        const spoken = (res[0]?.transcript || '').trim();
        const wakeMatch = spoken.match(/\b(?:hey|ok|okay|yo)?\s*(?:m\.?\s*o\.?\s*e\.?|moe|mo)\b[\s,]*(.*)$/i);
        if (!wakeMatch) continue;

        triggerHaptic('medium');
        triggerReaction('wave');
        const commandPart = (wakeMatch[1] || '').trim();
        if (commandPart.length >= 2) {
          void executeHudCommandRef.current(commandPart);
        } else {
          const h = workspace.settings.honorific || 'sir';
          void speakInstantLine(`Yes, ${h}? Standing by for your command.`);
        }
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setWakeWordEnabled(false);
        try {
          localStorage.setItem(WAKE_WORD_KEY, '0');
        } catch {
          // ignore
        }
      }
    };

    recognition.onend = () => {
      if (cancelled) return;
      restartTimer = window.setTimeout(() => {
        if (!cancelled) {
          try {
            recognition.start();
          } catch {
            // ignore restart race
          }
        }
      }, 450);
    };

    try {
      recognition.start();
    } catch {
      // ignore initial start conflict
    }

    return () => {
      cancelled = true;
      window.clearTimeout(restartTimer);
      try {
        recognition.stop();
      } catch {
        // ignore stop errors
      }
    };
  }, [isOpen, wakeWordEnabled, status, isSpeakingInstant, speakInstantLine, triggerReaction, workspace.settings.honorific]);

  // Real-time 60fps Apple Siri-inspired audio waveform synced to live speech
  useEffect(() => {
    if (!isOpen) return;
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let smoothAmp = 0.06;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 232;
    const height = 34;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const render = () => {
      const speechAmp = Math.max(getSpeechLevel ? getSpeechLevel() : 0, getTtsSpeechLevel());
      const target =
        isSpeaking || speechAmp > 0.03
          ? Math.max(0.32, speechAmp, levelRef.current ?? 0)
          : status === 'live'
            ? Math.max(0.14, levelRef.current ?? 0)
            : status === 'connecting'
              ? 0.24
              : 0.06;
      smoothAmp += (target - smoothAmp) * 0.2;
      phase += 0.08 + smoothAmp * 0.16;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const rgb = mode === 'screener' ? '255, 159, 10' : '90, 200, 250';
      const midY = height / 2;
      const spacing = width / (WAVEFORM_BARS + 2);

      for (let i = 0; i < WAVEFORM_BARS; i++) {
        const norm = (i / (WAVEFORM_BARS - 1)) * 2 - 1;
        const envelope = Math.exp(-norm * norm * 3.0);
        const osc =
          0.42 +
          0.36 * Math.sin(i * 0.65 + phase) +
          0.22 * Math.cos(i * 1.25 - phase * 1.3);
        const barH = Math.max(2.5, envelope * osc * (6 + smoothAmp * 30));
        const x = (i + 1.5) * spacing;

        ctx.strokeStyle = `rgba(${rgb}, ${(0.28 + envelope * 0.72).toFixed(2)})`;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, midY - barH / 2);
        ctx.lineTo(x, midY + barH / 2);
        ctx.stroke();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, isSpeaking, levelRef, mode, status, getSpeechLevel]);

  const metrics = useMemo(() => {
    const newOrders = workspace.orders.filter((o) => o.status === 'new').length;
    const pendingScreen = workspace.screened.filter(
      (s) => s.status === 'awaiting_identity' || s.status === 'screened_ready'
    ).length;
    const openReminders = workspace.reminders.filter((r) => !r.completed).length;
    return { newOrders, pendingScreen, openReminders };
  }, [workspace]);

  if (!isOpen) return null;

  const isScreener = mode === 'screener';
  const accentText = isScreener ? 'text-[#FFD60A]' : 'text-[#5AC8FA]';
  const latestLine = transcript.length > 0 ? transcript[transcript.length - 1] : null;
  const honorific = workspace.settings.honorific || 'Sir';

  const livingMood: MoeLivingMood = isSpeaking
    ? 'speaking'
    : jarvisState === 'PLANNING' || jarvisState === 'UNDERSTANDING' || jarvisState === 'EXECUTING' || status === 'connecting'
      ? 'thinking'
      : (status === 'live' && !isMuted) || wakeWordEnabled
        ? 'listening'
        : 'idle';

  const statusHeadline =
    jarvisState === 'AWAITING_APPROVAL'
      ? 'Awaiting Approval'
      : jarvisState === 'PLANNING'
        ? 'Planning…'
        : jarvisState === 'EXECUTING'
          ? 'Executing…'
          : jarvisState === 'VERIFYING'
            ? 'Verifying…'
            : isSpeaking || isSpeakingInstant
              ? 'Speaking'
              : status === 'connecting'
                ? 'Connecting…'
                : status === 'live'
                  ? isMuted
                    ? 'Mic Muted'
                    : isScreener
                      ? 'Screening Caller'
                      : 'Listening'
                  : status === 'error'
                    ? 'Voice Paused'
                    : wakeWordEnabled
                      ? 'Hey M.O.E. Ready'
                      : jarvisState === 'UNDERSTANDING'
                        ? 'Understanding…'
                        : 'Ready';

  const statusQuote = instantReply
    ? `“${instantReply.slice(0, 128)}${instantReply.length > 128 ? '…' : ''}”`
    : latestLine
      ? `“${latestLine.text.slice(0, 108)}${latestLine.text.length > 108 ? '…' : ''}”`
      : status === 'live'
        ? isScreener
          ? `“Screening ${callerNumber || 'unknown caller'} — awaiting response.”`
          : `“At your service, ${honorific}.”`
        : wakeWordEnabled
          ? `“Say ‘Hey M.O.E.’ anytime, ${honorific} — wearing ${outfit.brandHouse} & ${outfit.rayBanModel.replace('Ray-Ban ', '')}.”`
          : `“Day ${outfit.dayOfYear}/365 · ${outfit.brandHouse} & Ray-Ban ${outfit.rayBanCode}. Tap me or press mic, ${honorific}.”`;

  const toggleWakeWord = () => {
    triggerHaptic('light');
    const next = !wakeWordEnabled;
    setWakeWordEnabled(next);
    try {
      localStorage.setItem(WAKE_WORD_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
    if (next) {
      triggerReaction('nod');
      void speakInstantLine(`Hands-free Hey M.O.E. wake word active, ${honorific}.`);
    }
  };

  const handlePrimaryMicTap = () => {
    triggerHaptic('medium');
    if (status === 'live' || status === 'connecting') {
      onToggleMute();
    } else {
      triggerReaction('nod');
      onStartVoice('assistant');
    }
  };

  const handleMemojiTap = () => {
    triggerHaptic('light');
    if (status === 'live') {
      triggerReaction('nod');
      onToggleMute();
      return;
    }
    setSelectedPose((prev) => {
      const idx = MOE_POSES.findIndex((p) => p.id === prev);
      return MOE_POSES[(idx + 1) % MOE_POSES.length].id;
    });
    setReaction((prev) => {
      const nextSeq = (prev?.seq ?? 0) + 1;
      return { kind: TAP_REACTIONS[nextSeq % TAP_REACTIONS.length], seq: nextSeq };
    });
  };

  const handleSend = () => {
    const trimmed = typedInput.trim();
    if (!trimmed) return;
    setTypedInput('');
    void executeHudCommand(trimmed);
  };

  const isActiveHalo = status === 'live' || status === 'connecting' || isSpeaking || isSpeakingInstant;

  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] w-full items-center justify-center ios-wallpaper text-[#F5F7FA] overflow-hidden">
      {/* Subtle Apple Spatial Ambient Halo */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 38%, ${
            isScreener ? 'rgba(255,159,10,0.16)' : 'rgba(10,132,255,0.16)'
          } 0%, rgba(0,0,0,0.92) 72%)`,
        }}
      />

      {/* Full-Bleed Universal iPhone Stage */}
      <div className="relative z-10 flex h-[100dvh] w-full max-w-[440px] flex-col justify-between bg-[#06080E] pt-safe pb-safe px-safe sm:my-3 sm:h-[min(94dvh,892px)] sm:rounded-[50px] sm:border sm:border-white/20 sm:shadow-[0_32px_96px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.28)] overflow-hidden">
        {/* Soft Studio Radial Backdrop inside iPhone Canvas */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: isScreener
              ? 'radial-gradient(75% 55% at 50% 36%, rgba(255, 159, 10, 0.16) 0%, rgba(16, 14, 10, 0.85) 62%, #050608 100%)'
              : 'radial-gradient(75% 55% at 50% 36%, rgba(10, 132, 255, 0.18) 0%, rgba(14, 18, 28, 0.82) 62%, #05070B 100%)',
          }}
        />

        {/* TOP BAR: Apple Dynamic Island + 365-Day Closet & Superpowers */}
        <header className="relative z-20 flex items-center justify-between gap-2 px-4 pt-3 pb-1 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="ios-glass-btn flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-100"
              title="Return to Workspace Dashboard"
              aria-label="Close MOE HUD"
            >
              <LayoutGrid className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setShowTranscript(false);
                setShowPowers(false);
                setShowCloset((v) => !v);
              }}
              className={`ios-glass-btn flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ${
                showCloset ? 'text-white ring-1 ring-[#5AC8FA]/60' : 'text-[#D4AF37] hover:text-white'
              }`}
              title="365-Day Luxury Closet & Ray-Ban Eyewear"
              aria-label="Open 365-Day Luxury Closet"
            >
              <Shirt className="h-[18px] w-[18px]" />
            </button>
          </div>

          {/* Dynamic Island Identity Pill */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setShowTranscript(false);
              setShowPowers(false);
              setShowCloset((v) => !v);
            }}
            className="ios-dynamic-island flex min-w-0 flex-col items-center rounded-full px-4 py-2 text-center transition-transform active:scale-95"
            title="Tap to open M.O.E.'s 365-Day Luxury Closet"
          >
            <h1 className="font-display text-xs sm:text-sm font-bold tracking-[0.2em] leading-none text-white">
              M.O.E.
            </h1>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-[10px] text-slate-300/90">
              <span className="truncate max-w-[92px]">
                {status === 'live' ? voiceName : outfit.brandHouse}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className={status === 'live' ? 'text-[#30D158] font-semibold' : 'text-[#D4AF37]'}>
                {status === 'live' ? 'Live' : `Day ${outfit.dayOfYear}/365`}
              </span>
              {wakeLockActive && status === 'live' && (
                <>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="text-[#5AC8FA]">Awake</span>
                </>
              )}
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setShowCloset(false);
                setShowTranscript(false);
                setShowPowers((v) => !v);
              }}
              className={`ios-glass-btn flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ${
                showPowers
                  ? 'text-white ring-1 ring-[#5AC8FA]/60'
                  : wakeWordEnabled
                    ? 'text-[#30D158] ring-1 ring-[#30D158]/40'
                    : 'text-[#5AC8FA] hover:text-white'
              }`}
              title="M.O.E. Executive Powers & Hey M.O.E."
              aria-label="Open M.O.E. Executive Powers"
            >
              <Zap className="h-[18px] w-[18px]" />
            </button>
            {onOpenCameraVision && (
              <button
                type="button"
                onClick={onOpenCameraVision}
                className="ios-glass-btn hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#5AC8FA] hover:text-white"
                title="M.O.E. Camera Vision"
                aria-label="Open MOE Camera Vision"
              >
                <Camera className="h-[18px] w-[18px]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setShowCloset(false);
                setShowPowers(false);
                setShowTranscript((v) => !v);
              }}
              className={`ios-glass-btn flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ${
                showTranscript ? 'text-white ring-1 ring-[#5AC8FA]/60' : 'text-[#5AC8FA] hover:text-white'
              }`}
              title="Toggle live transcript"
              aria-label="Toggle live transcript"
            >
              <MessageSquareText className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {/* CENTER FRAMELESS LIVING 3D M.O.E. STAGE (No Circular Frame — Floats Seamlessly in Spatial Air) */}
        <section className="relative z-20 flex flex-1 flex-col items-center justify-center min-h-0 px-3 py-1">
          <button
            type="button"
            onClick={handleMemojiTap}
            aria-label={status === 'live' ? 'Mute or unmute MOE microphone' : 'Tap M.O.E. to interact'}
            className="group relative flex items-center justify-center transition-transform duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] rounded-3xl"
          >
            {/* Soft Atmospheric Spatial Backlight Behind M.O.E.'s Silhouette (Zero Circular Border) */}
            <span
              className={`pointer-events-none absolute -inset-6 rounded-full blur-3xl transition-all duration-500 ${
                isScreener
                  ? 'bg-[#FF9F0A]/28'
                  : 'bg-[radial-gradient(circle,rgba(10,132,255,0.38)_0%,rgba(90,200,250,0.14)_52%,transparent_76%)]'
              } ${isActiveHalo ? 'opacity-100 scale-110' : 'opacity-50 scale-100'}`}
            />

            <span className="relative flex h-[min(76vw,300px)] w-[min(76vw,300px)] max-h-[41dvh] max-w-[41dvh] items-center justify-center overflow-visible">
              {!imageFailed ? (
                <MoeHologramPortrait
                  isSpeaking={isSpeaking || isSpeakingInstant}
                  levelRef={levelRef}
                  getSpeechLevel={getSpeechLevel}
                  mode={mode}
                  mood={isSpeakingInstant ? 'speaking' : livingMood}
                  pose={selectedPose}
                  autoPose={selectedPose === 'outfit'}
                  reactionSignal={reaction}
                  interactiveGaze
                  seamless
                  objectPositionY={0.34}
                  onImageError={() => setImageFailed(true)}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <JarvisCoreCanvas
                    levelRef={levelRef}
                    status={status}
                    isSpeaking={isSpeaking}
                    mode={mode}
                    size={210}
                  />
                </div>
              )}
            </span>
          </button>

          {/* Compact 1-Tap Pose Strip */}
          <div className="mt-2.5 flex max-w-full items-center justify-center gap-1 overflow-x-auto px-1">
            {MOE_POSES.map((p) => {
              const active = selectedPose === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setSelectedPose(p.id);
                  }}
                  className={`min-h-[32px] shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition active:scale-95 ${
                    active
                      ? 'bg-[#0A84FF]/28 text-[#70D7FF] ring-1 ring-[#5AC8FA]/55'
                      : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12] hover:text-white'
                  }`}
                >
                  {p.id === 'outfit' ? `Day ${outfit.dayOfYear}` : p.label === 'Peace & Wink' ? 'Peace' : p.label}
                </button>
              );
            })}
          </div>

          {/* Waveform & Spoken Status */}
          <div className="mt-2 sm:mt-3 flex flex-col items-center justify-center max-w-[320px]">
            <canvas
              ref={waveformCanvasRef}
              style={{ width: 232, height: 34 }}
              className="max-w-full"
            />
            <div className={`mt-1 font-display text-xs font-semibold tracking-[0.16em] uppercase ${accentText}`}>
              {statusHeadline}
            </div>
            <p className="mt-1 text-center text-xs sm:text-[13px] leading-relaxed text-slate-200/95 line-clamp-2">
              {statusQuote}
            </p>
            {instantActionLink && (
              <a
                href={instantActionLink}
                target="_blank"
                rel="noreferrer"
                onClick={() => setInstantActionLink(null)}
                className="mt-1.5 inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#30D158]/20 border border-[#30D158]/45 px-3 py-1 text-[11px] font-semibold text-[#30D158] hover:bg-[#30D158]/30 whitespace-nowrap"
              >
                Open WhatsApp Follow-Up
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {/* M.O.E. 365-Day Luxury Closet & Ray-Ban Eyewear Sheet */}
          <MoeWardrobeSheet
            isOpen={showCloset}
            onClose={() => setShowCloset(false)}
            onTriggerReaction={triggerReaction}
            activePose={selectedPose}
            onSelectPose={setSelectedPose}
            honorific={honorific}
            voiceId={workspace.settings.liveVoiceId}
            speakingRate={workspace.settings.speakingRate}
            variant="embedded"
          />

          {/* M.O.E. Executive Powers Sheet (Proactive Autonomy + Hey M.O.E. + Multi-Step Chains) */}
          {showPowers && (
            <div className="absolute inset-x-3.5 top-1 bottom-1 z-30 flex flex-col rounded-[30px] ios-glass-strong p-4">
              <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25 shrink-0" />
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5 shrink-0">
                <div className="min-w-0">
                  <span className="font-display text-sm font-semibold text-white">
                    M.O.E. Executive Powers
                  </span>
                  <p className="text-[11px] text-white/55">
                    Proactive autopilot · Hands-free wake word
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPowers(false)}
                  className="ios-glass-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-200"
                  aria-label="Close superpowers"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto py-3 space-y-3">
                {/* Installed PWA Background Mode Toggle */}
                <div className="flex items-center justify-between gap-2.5 rounded-[18px] ios-glass-inset px-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Activity className={`h-4 w-4 shrink-0 ${bgStatus.backgroundEnabled ? 'text-[#30D158]' : 'text-[#5AC8FA]'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        Run in Background {bgStatus.isInstalled ? '· Installed' : ''}
                      </p>
                      <p className="text-[10px] text-white/55 truncate">
                        {bgStatus.backgroundEnabled
                          ? 'SW reminders, icon badge & lock-screen keep-alive active'
                          : 'Auto-activates once installed to Home Screen'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={bgStatus.backgroundEnabled}
                    onClick={() => {
                      triggerHaptic('light');
                      void toggleBackgroundMode();
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      bgStatus.backgroundEnabled ? 'bg-[#30D158]' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        bgStatus.backgroundEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Hands-Free "Hey M.O.E." Wake-Word Toggle */}
                {wakeWordSupported && (
                  <div className="flex items-center justify-between gap-2.5 rounded-[18px] ios-glass-inset px-3 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Radio className={`h-4 w-4 shrink-0 ${wakeWordEnabled ? 'text-[#30D158]' : 'text-[#5AC8FA]'}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white">Hands-Free “Hey M.O.E.”</p>
                        <p className="text-[10px] text-white/55 truncate">
                          Wake by voice: “Hey M.O.E., wear Hermès”
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={wakeWordEnabled}
                      onClick={toggleWakeWord}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        wakeWordEnabled ? 'bg-[#30D158]' : 'bg-white/20'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          wakeWordEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {/* Proactive Live Autonomy Card */}
                <div className="rounded-[20px] border border-[#5AC8FA]/30 bg-[#0A84FF]/12 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#70D7FF]">
                      Proactive Next Move · {proactiveAction.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-white">{proactiveAction.title}</p>
                  <p className="mt-0.5 text-[11px] text-white/70">{proactiveAction.detail}</p>
                  <div className="mt-2">
                    {proactiveAction.whatsappUrl ? (
                      <a
                        href={proactiveAction.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => {
                          setShowPowers(false);
                          setSelectedPose('thumbsup');
                          void speakInstantLine(proactiveAction.spokenNote);
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#30D158]/22 border border-[#30D158]/45 px-3 py-1 text-[11px] font-semibold text-[#30D158] hover:bg-[#30D158]/32 whitespace-nowrap"
                      >
                        {proactiveAction.ctaLabel}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setShowPowers(false);
                          setSelectedPose('thumbsup');
                          if (proactiveAction.navigateTo) {
                            onClose();
                            onNavigateWorkspace(proactiveAction.navigateTo);
                          }
                          void speakInstantLine(proactiveAction.spokenNote);
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#0A84FF]/30 border border-[#5AC8FA]/45 px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0A84FF]/45 whitespace-nowrap"
                      >
                        {proactiveAction.ctaLabel}
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub-20ms Executive Command Input */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={powerInput}
                    onChange={(e) => setPowerInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && powerInput.trim()) {
                        const cmd = powerInput;
                        setPowerInput('');
                        void executeHudCommand(cmd);
                      }
                    }}
                    placeholder="Try: “Day 210”, “Wear Aviators”, “Remind me…”"
                    className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-2.5 text-xs text-white placeholder-slate-400 outline-none focus:border-[#0A84FF]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!powerInput.trim()) return;
                      const cmd = powerInput;
                      setPowerInput('');
                      void executeHudCommand(cmd);
                    }}
                    className="ios-primary-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                    aria-label="Run command"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* 1-Tap Multi-Step Executive Chains */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPowers(false);
                      setSelectedPose('glasses');
                      void speakInstantLine(buildMorningBossBrief(workspace));
                    }}
                    className="flex flex-col items-start rounded-[18px] ios-glass-inset p-3 text-left hover:bg-white/10 active:scale-[0.98] transition"
                  >
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFD60A]">
                      <Sunrise className="h-3.5 w-3.5" />
                      Morning Boss
                    </span>
                    <span className="mt-0.5 text-[10px] text-white/60">
                      Full day brief + Day {outfit.dayOfYear} look + #1 move
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowPowers(false);
                      setSelectedPose('glasses');
                      void speakInstantLine(buildEndOfDayCloseoutBrief(workspace));
                    }}
                    className="flex flex-col items-start rounded-[18px] ios-glass-inset p-3 text-left hover:bg-white/10 active:scale-[0.98] transition"
                  >
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5AC8FA]">
                      <Moon className="h-3.5 w-3.5" />
                      EOD Closeout
                    </span>
                    <span className="mt-0.5 text-[10px] text-white/60">
                      Unconfirmed orders, EFT chases &amp; carry-overs
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowPowers(false);
                      setSelectedPose('glasses');
                      void speakInstantLine(buildInstantCeoBriefText(workspace));
                    }}
                    className="flex flex-col items-start rounded-[18px] ios-glass-inset p-3 text-left hover:bg-white/10 active:scale-[0.98] transition"
                  >
                    <span className="text-xs font-semibold text-white">Instant CEO Pulse</span>
                    <span className="mt-0.5 text-[10px] text-white/60">
                      Spoken ZAR orders, invoices &amp; priorities
                    </span>
                  </button>

                  {topChaser ? (
                    <a
                      href={topChaser.href}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        setShowPowers(false);
                        setSelectedPose('thumbsup');
                        void speakInstantLine(topChaser.spokenNote);
                      }}
                      className="flex flex-col items-start rounded-[18px] bg-[#30D158]/14 border border-[#30D158]/35 p-3 text-left hover:bg-[#30D158]/22 active:scale-[0.98] transition"
                    >
                      <span className="text-xs font-semibold text-[#30D158] truncate max-w-full">
                        {topChaser.label}
                      </span>
                      <span className="mt-0.5 text-[10px] text-white/75 truncate max-w-full">
                        {topChaser.detail}
                      </span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPowers(false);
                        onClose();
                        onNavigateWorkspace('finance');
                      }}
                      className="flex flex-col items-start rounded-[18px] ios-glass-inset p-3 text-left hover:bg-white/10 active:scale-[0.98] transition"
                    >
                      <span className="text-xs font-semibold text-white">Create ZAR Quote</span>
                      <span className="mt-0.5 text-[10px] text-white/60">
                        15% VAT garment quote &amp; PDF
                      </span>
                    </button>
                  )}

                  {onOpenCameraVision && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPowers(false);
                        onOpenCameraVision();
                      }}
                      className="flex flex-col items-start rounded-[18px] ios-glass-inset p-3 text-left hover:bg-white/10 active:scale-[0.98] transition"
                    >
                      <span className="text-xs font-semibold text-white">Camera Vision</span>
                      <span className="mt-0.5 text-[10px] text-white/60">
                        Inspect fabrics, tags &amp; receipts
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowPowers(false);
                      onClose();
                      onNavigateWorkspace('studio');
                    }}
                    className="flex flex-col items-start rounded-[18px] ios-glass-inset p-3 text-left hover:bg-white/10 active:scale-[0.98] transition"
                  >
                    <span className="text-xs font-semibold text-white">Apparel Studio</span>
                    <span className="mt-0.5 text-[10px] text-white/60">
                      XS–3XL spec sheets &amp; mockups
                    </span>
                  </button>
                </div>

                {/* 1-Tap Ray-Ban Exclusive Switcher */}
                <div className="space-y-1.5">
                  <span className="px-1 text-[11px] font-semibold text-white/75">
                    Quick Ray-Ban &amp; 365-Day Switch
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {rayBanSilhouettes.map((rb) => (
                      <button
                        key={rb.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          const next = selectByRayBan(rb.id);
                          setSelectedPose('outfit');
                          setShowPowers(false);
                          void speakInstantLine(
                            `Switched to Day ${next.dayOfYear} — ${next.brandHouse} ${next.colorwayName} with ${rb.modelName}, ${honorific}.`
                          );
                        }}
                        className="min-h-[32px] rounded-full bg-white/[0.08] border border-white/15 px-3 py-1 text-[11px] font-medium text-white hover:bg-white/18 whitespace-nowrap active:scale-95 transition"
                      >
                        {rb.shortName}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        const next = pickRandomDay();
                        setSelectedPose('outfit');
                        setShowPowers(false);
                        void speakInstantLine(
                          `Day ${next.dayOfYear} of 365 — ${next.brandHouse} ${next.colorwayName} with ${next.rayBanModel}, ${honorific}.`
                        );
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#D4AF37]/22 border border-[#D4AF37]/45 px-3 py-1 text-[11px] font-medium text-[#FFD60A] hover:bg-[#D4AF37]/32 whitespace-nowrap active:scale-95 transition"
                    >
                      <Shuffle className="h-3 w-3" />
                      Random Day
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Apple Liquid Glass Live Conversation Sheet */}
          {showTranscript && (
            <div className="absolute inset-x-3.5 top-1 bottom-1 z-30 flex flex-col rounded-[30px] ios-glass-strong p-4">
              <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25" />
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="font-display text-sm font-semibold text-white">
                  Live Conversation
                </span>
                <button
                  type="button"
                  onClick={() => setShowTranscript(false)}
                  className="ios-glass-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-200"
                  aria-label="Close transcript"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-2.5 overflow-y-auto py-3 text-xs">
                {transcript.length === 0 ? (
                  <p className="py-10 text-center text-slate-400">
                    Speak to M.O.E. or type a quiet command below.
                  </p>
                ) : (
                  transcript.map((entry) => {
                    const isMoe = entry.speaker === 'jarvis';
                    return (
                      <div
                        key={entry.id}
                        className={`flex flex-col ${isMoe ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-[20px] px-3.5 py-2.5 ${
                            isMoe
                              ? 'rounded-tl-md bg-white/10 text-slate-100 border border-white/12'
                              : 'rounded-tr-md bg-[#0A84FF] text-white shadow-[0_6px_18px_rgba(10,132,255,0.3)]'
                          }`}
                        >
                          <div className={`mb-0.5 text-[10px] font-medium ${isMoe ? 'text-[#5AC8FA]' : 'text-blue-100'}`}>
                            {isMoe ? 'M.O.E.' : isScreener ? 'Caller' : 'You'}
                          </div>
                          <p className="leading-relaxed">{entry.text}</p>
                          {entry.sources && entry.sources.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/15 pt-2">
                              {entry.sources.map((src, sIdx) => (
                                <a
                                  key={`${entry.id}_s_${sIdx}`}
                                  href={src.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/35 px-2.5 py-1 text-[10px] text-[#5AC8FA] hover:text-white"
                                >
                                  <Globe className="h-2.5 w-2.5 shrink-0" />
                                  <span className="max-w-[150px] truncate">
                                    {src.title || src.url.replace(/^https?:\/\//, '')}
                                  </span>
                                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="flex items-center gap-2 border-t border-white/10 pt-2.5">
                <input
                  type="text"
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSend();
                  }}
                  placeholder="Type a quiet command to M.O.E.…"
                  className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.07] px-4 py-2.5 text-sm text-white placeholder-slate-400 outline-none focus:border-[#0A84FF]"
                />
                <button
                  type="button"
                  onClick={handleSend}
                  className="ios-primary-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                  aria-label="Send command"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* LOWER CONSOLE: Web Sources + 4-Metric Quick Jump Capsule + Contextual Stop / Retry */}
        <section className="relative z-20 px-4 pb-1.5 shrink-0 space-y-2">
          {webSources.length > 0 && (
            <div className="rounded-[20px] ios-glass-capsule px-3.5 py-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[#5AC8FA]">
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3 w-3" />
                  Web Sources ({webSources.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowTranscript(true)}
                  className="text-slate-300 hover:text-white"
                >
                  View Log
                </button>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {webSources.slice(0, 5).map((src, idx) => (
                  <a
                    key={`${src.url}_${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="ios-glass-btn inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-slate-100"
                  >
                    <span className="max-w-[140px] truncate">
                      {src.title || src.url.replace(/^https?:\/\/(www\.)?/, '')}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-[#5AC8FA]" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Apple Liquid Glass 4-Metric Quick Jump Capsule */}
          <div className="grid grid-cols-4 divide-x divide-white/10 rounded-[22px] ios-glass-capsule overflow-hidden">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('orders');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-white/10 transition active:scale-95"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-[#5AC8FA]">
                {metrics.newOrders}
              </span>
              <span className="text-[10px] text-slate-300">Orders</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('schedule');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-white/10 transition active:scale-95"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-[#5AC8FA]">
                {metrics.openReminders}
              </span>
              <span className="text-[10px] text-slate-300">Tasks</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('crm');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-white/10 transition active:scale-95"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-[#5AC8FA]">
                {workspace.contacts.length}
              </span>
              <span className="text-[10px] text-slate-300">Contacts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('screener');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-white/10 transition active:scale-95"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-white">
                {metrics.pendingScreen}
              </span>
              <span className="text-[10px] text-slate-300">Screener</span>
            </button>
          </div>

          {error && (
            <div className="flex items-center justify-between gap-2.5 rounded-[18px] border border-[#FF453A]/45 bg-[#FF453A]/15 px-3.5 py-2 text-xs text-red-100 backdrop-blur-md">
              <span className="leading-snug">{error}</span>
              <button
                type="button"
                onClick={() => onStartVoice(mode, callerNumber)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}

          {status === 'live' && (
            <div className="flex items-center justify-center gap-2">
              {isScreener && onFinishScreening ? (
                <button
                  type="button"
                  onClick={onFinishScreening}
                  disabled={isFinalizingScreen}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#FF9F0A] px-5 py-2 text-xs font-semibold text-slate-950 hover:brightness-110 disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isFinalizingScreen ? 'Evaluating Caller…' : 'End & Get Verdict'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopVoice}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#FF453A]/45 bg-[#FF453A]/18 px-4 py-1.5 text-xs font-medium text-red-100 hover:bg-[#FF453A]/30 whitespace-nowrap"
                >
                  End Live Session
                </button>
              )}
            </div>
          )}
        </section>

        {/* BOTTOM THUMB-ZONE APPLE FLOATING LIQUID GLASS CONTROL CAPSULE */}
        <footer className="relative z-20 shrink-0 px-3.5 pb-2.5 pt-1">
          <div className="mx-auto max-w-sm rounded-[32px] ios-glass-capsule px-2 py-2">
            <div className="grid grid-cols-5 items-center">
              <button
                type="button"
                onClick={onPlayBriefing}
                className="flex min-h-[46px] flex-col items-center justify-center gap-1 text-slate-200 hover:text-white transition active:scale-95"
                title="Play Spoken Briefing"
                aria-label="Play spoken briefing"
              >
                <span className="ios-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#5AC8FA]">
                  <Clock className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-medium text-slate-300">Briefing</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateWorkspace('orders');
                }}
                className="flex min-h-[46px] flex-col items-center justify-center gap-1 text-slate-200 hover:text-white transition active:scale-95"
                title="WhatsApp Orders"
                aria-label="Open WhatsApp orders"
              >
                <span className="ios-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#5AC8FA]">
                  <Share2 className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-medium text-slate-300">Orders</span>
              </button>

              <div className="flex flex-col items-center justify-center -my-2">
                <button
                  type="button"
                  onClick={handlePrimaryMicTap}
                  aria-label={
                    status === 'live'
                      ? isMuted
                        ? 'Unmute microphone'
                        : 'Mute microphone'
                      : 'Start MOE Voice'
                  }
                  className={`relative flex h-14 w-14 items-center justify-center rounded-full transition-transform active:scale-95 ${
                    status === 'live'
                      ? isMuted
                        ? 'bg-gradient-to-b from-[#FFD60A] to-[#FF9F0A] text-slate-950 shadow-[0_0_28px_rgba(255,159,10,0.55)] ring-2 ring-white/40'
                        : 'bg-gradient-to-b from-[#5AC8FA] via-[#0A84FF] to-[#0060DF] text-white shadow-[0_0_34px_rgba(90,200,250,0.75)] ring-2 ring-white/50'
                      : 'ios-primary-btn text-white ring-2 ring-white/30'
                  }`}
                >
                  {status === 'live' && isMuted ? (
                    <MicOff className="h-6 w-6" />
                  ) : (
                    <Mic className="h-6 w-6" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => onStartVoice('screener', 'Unknown Caller')}
                className="flex min-h-[46px] flex-col items-center justify-center gap-1 text-slate-200 hover:text-[#FF9F0A] transition active:scale-95"
                title="Screen Unknown Caller"
                aria-label="Screen unknown caller"
              >
                <span className="ios-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#5AC8FA]">
                  <PhoneIncoming className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-medium text-slate-300">Screen</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="flex min-h-[46px] flex-col items-center justify-center gap-1 text-slate-200 hover:text-white transition active:scale-95"
                title="Open Full Dashboard"
                aria-label="Open full dashboard"
              >
                <span className="ios-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#5AC8FA]">
                  {isSpeaking ? <Volume2 className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                </span>
                <span className="text-[10px] font-medium text-slate-300">Deck</span>
              </button>
            </div>
          </div>

          <div className="mx-auto mt-2.5 h-1 w-32 rounded-full bg-white/30" />
        </footer>
      </div>
    </div>
  );
}
