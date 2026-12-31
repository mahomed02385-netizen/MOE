import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  ExternalLink,
  Globe,
  LayoutGrid,
  MessageSquareText,
  Mic,
  MicOff,
  PhoneIncoming,
  Send,
  Share2,
  Shield,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { LiveTranscriptEntry } from '../hooks/useLiveVoice';
import { getTtsSpeechLevel } from '../services/audioAlerts';
import type { JarvisEngineState, LiveWebSource, LocalWorkspaceState, WorkspaceSection } from '../types';
import { JarvisCoreCanvas } from './JarvisCoreCanvas';
import { MoeHologramPortrait } from './MoeHologramPortrait';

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
  onClose: () => void;
}

const WAVEFORM_BARS = 37;

const HOLOGRAM_PARTICLES = Array.from({ length: 58 }, (_, i) => ({
  xNorm: 0.06 + ((i * 37) % 88) / 100,
  yOffset: (i * 0.061) % 1,
  speed: 0.09 + (i % 6) * 0.024,
  size: 1.05 + (i % 3) * 0.78,
  phase: (i * 1.17) % (Math.PI * 2),
  drift: 0.014 + (i % 4) * 0.006,
}));

const HOLOGRAM_DATA_TICKS = Array.from({ length: 14 }, (_, i) => ({
  side: i % 2 === 0 ? -1 : 1,
  yNorm: 0.22 + ((i * 19) % 52) / 100,
  width: 14 + (i % 4) * 9,
  phase: i * 0.85,
  speed: 0.7 + (i % 3) * 0.35,
}));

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
  onClose,
}: JarvisPhoneHudProps) {
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hologramFxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const portraitLayerRef = useRef<HTMLDivElement | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [imageFailed, setImageFailed] = useState(false);

  // 60fps Audio-Reactive Hologram Projection Overlay (emitter rings, rising particles, speaking glow)
  useEffect(() => {
    if (!isOpen) return;
    const canvas = hologramFxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let t = 0;
    let smoothAmp = 0.06;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(500, Math.round(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      return { w, h, dpr };
    };

    const render = () => {
      const { w, h, dpr } = syncCanvasSize();
      const speechAmp = Math.max(getSpeechLevel ? getSpeechLevel() : 0, getTtsSpeechLevel());
      const target =
        isSpeaking || speechAmp > 0.03
          ? Math.max(0.32, speechAmp, levelRef.current ?? 0)
          : status === 'live'
            ? Math.max(0.18, levelRef.current ?? 0)
            : status === 'connecting'
              ? 0.32
              : 0.11;
      smoothAmp += (target - smoothAmp) * 0.16;
      t += prefersReduced ? 0.004 : 0.018 * (1 + smoothAmp * 1.55);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const rgb = mode === 'screener' ? '255, 184, 0' : '64, 228, 255';
      const brightRgb = mode === 'screener' ? '255, 228, 150' : '195, 250, 255';
      const cx = w * 0.5;
      const emitterY = h * 0.785;

      // 1. Volumetric upward holographic light cone + animated shafts from base projector
      const beamGrad = ctx.createRadialGradient(cx, emitterY + 26, 8, cx, h * 0.52, w * 0.76);
      beamGrad.addColorStop(0, `rgba(${brightRgb}, ${(0.34 + smoothAmp * 0.34).toFixed(3)})`);
      beamGrad.addColorStop(0.38, `rgba(${rgb}, ${(0.14 + smoothAmp * 0.16).toFixed(3)})`);
      beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.48, h * 0.28);
      ctx.lineTo(cx + w * 0.48, h * 0.28);
      ctx.lineTo(cx + w * 0.14, h * 0.98);
      ctx.lineTo(cx - w * 0.14, h * 0.98);
      ctx.closePath();
      ctx.fill();

      // Animated volumetric projector light rays rising upward from emitter core
      for (let r = 0; r < 5; r++) {
        const rayOffset = (r - 2) * 0.17 + Math.sin(t * 0.8 + r * 1.4) * 0.035;
        const topX = cx + w * rayOffset * 1.55;
        const botX = cx + w * rayOffset * 0.32;
        const rayAlpha = (0.06 + (0.05 + smoothAmp * 0.1) * (0.5 + 0.5 * Math.sin(t * 1.6 + r * 1.9)));
        const rayGrad = ctx.createLinearGradient(botX, emitterY + 28, topX, h * 0.32);
        rayGrad.addColorStop(0, `rgba(${brightRgb}, ${rayAlpha.toFixed(3)})`);
        rayGrad.addColorStop(0.6, `rgba(${rgb}, ${(rayAlpha * 0.45).toFixed(3)})`);
        rayGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(topX - w * 0.055, h * 0.32);
        ctx.lineTo(topX + w * 0.055, h * 0.32);
        ctx.lineTo(botX + w * 0.018, emitterY + 34);
        ctx.lineTo(botX - w * 0.018, emitterY + 34);
        ctx.closePath();
        ctx.fill();
      }

      // 2. Four counter-rotating 3D-projected concentric hologram emitter rings at MOE's pedestal
      const ringSpecs = [
        { rx: w * 0.16, speed: 0.72, dash: [], width: 2.4, bright: true },
        { rx: w * 0.24, speed: -0.5, dash: [22, 10, 6, 10], width: 1.7, bright: false },
        { rx: w * 0.33, speed: 0.34, dash: [42, 16], width: 1.4, bright: true },
        { rx: w * 0.42, speed: -0.22, dash: [14, 18, 28, 18], width: 1.1, bright: false },
      ];
      ringSpecs.forEach((spec, idx) => {
        ctx.save();
        ctx.translate(cx, emitterY);
        ctx.scale(1, 0.24);
        ctx.rotate(t * spec.speed + idx * 1.1);

        const rExpanded = spec.rx + smoothAmp * (7 + idx * 5) + Math.sin(t * 1.5 + idx) * 2.5;
        ctx.beginPath();
        ctx.setLineDash(spec.dash);
        ctx.arc(0, 0, rExpanded, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${spec.bright ? brightRgb : rgb}, ${(0.34 + smoothAmp * 0.44 - idx * 0.05).toFixed(3)})`;
        ctx.lineWidth = spec.width;
        ctx.shadowColor = `rgba(${rgb}, 0.9)`;
        ctx.shadowBlur = 12;
        ctx.stroke();

        // Orbiting bright emitter node dot on each ring
        const nodeAngle = t * (spec.speed * 1.4) + idx * 2.1;
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(${brightRgb}, ${(0.75 + smoothAmp * 0.25).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(Math.cos(nodeAngle) * rExpanded, Math.sin(nodeAngle) * rExpanded, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 3. Continuous expanding holographic sonar pulses (calm in standby, rapid when speaking/listening)
      const pulseCount = status === 'live' ? 2 : 1;
      for (let p = 0; p < pulseCount; p++) {
        const pulseProg = (t * (status === 'live' ? 0.56 : 0.28) + p * 0.5) % 1;
        ctx.save();
        ctx.translate(cx, emitterY);
        ctx.scale(1, 0.24);
        ctx.beginPath();
        ctx.arc(0, 0, w * (0.12 + pulseProg * 0.38), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${brightRgb}, ${((1 - pulseProg) * (0.28 + smoothAmp * 0.52)).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // 4. Voice-reactive luminous collar/vocal energy core when MOE is speaking
      if (isSpeaking || status === 'live') {
        const vocalY = h * 0.55;
        const vocalRadius = w * (0.16 + smoothAmp * 0.14);
        const vocalGrad = ctx.createRadialGradient(cx, vocalY, 4, cx, vocalY, vocalRadius);
        vocalGrad.addColorStop(0, `rgba(${brightRgb}, ${(smoothAmp * (isSpeaking ? 0.36 : 0.14)).toFixed(3)})`);
        vocalGrad.addColorStop(0.55, `rgba(${rgb}, ${(smoothAmp * (isSpeaking ? 0.16 : 0.06)).toFixed(3)})`);
        vocalGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = vocalGrad;
        ctx.beginPath();
        ctx.arc(cx, vocalY, vocalRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Floating holographic micro-telemetry ticks on far left & right flanks (matching artwork aesthetic)
      for (const tick of HOLOGRAM_DATA_TICKS) {
        const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * tick.speed + tick.phase));
        const tx = tick.side < 0 ? w * 0.06 : w * 0.94 - tick.width;
        const ty = h * tick.yNorm + Math.sin(t * 0.5 + tick.phase) * 4;
        ctx.fillStyle = `rgba(${rgb}, ${(pulse * (0.22 + smoothAmp * 0.25)).toFixed(3)})`;
        ctx.fillRect(tx, ty, tick.width, 1.5);
        ctx.fillRect(tx + (tick.side < 0 ? tick.width + 4 : -8), ty, 4, 1.5);
      }

      // 6. Rising holographic embers & glowing cyan dust (keeps eyes & glasses razor sharp)
      for (const p of HOLOGRAM_PARTICLES) {
        const prog = (p.yOffset + t * p.speed) % 1;
        const py = h * (0.9 - prog * 0.84);
        const px = w * p.xNorm + Math.sin(t * 1.5 + p.phase) * w * p.drift;
        const dxCenter = Math.abs(px - cx) / (w * 0.5);
        const inFaceZone = py > h * 0.18 && py < h * 0.54 && dxCenter < 0.42;
        const edgeBoost = inFaceZone ? 0.14 : 1;
        const fade = Math.sin(prog * Math.PI) * edgeBoost;
        const alpha = Math.min(0.92, fade * (0.36 + smoothAmp * 0.52));
        if (alpha > 0.03) {
          ctx.fillStyle = `rgba(${brightRgb}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, isSpeaking, levelRef, mode, status]);

  // Real-time 60fps horizontal audio waveform synced to levelRef
  useEffect(() => {
    if (!isOpen) return;
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let smoothAmp = 0.08;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 260;
    const height = 44;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const render = () => {
      const speechAmp = Math.max(getSpeechLevel ? getSpeechLevel() : 0, getTtsSpeechLevel());
      const target =
        isSpeaking || speechAmp > 0.03
          ? Math.max(0.34, speechAmp, levelRef.current ?? 0)
          : status === 'live'
            ? Math.max(0.14, levelRef.current ?? 0)
            : status === 'connecting'
              ? 0.24
              : 0.09;
      smoothAmp += (target - smoothAmp) * 0.2;
      phase += 0.09 + smoothAmp * 0.18;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const rgb = mode === 'screener' ? '255, 184, 0' : '64, 228, 255';
      const midY = height / 2;

      const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
      lineGrad.addColorStop(0, `rgba(${rgb}, 0)`);
      lineGrad.addColorStop(0.5, `rgba(${rgb}, 0.5)`);
      lineGrad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      const spacing = width / (WAVEFORM_BARS + 2);
      ctx.shadowColor = `rgba(${rgb}, 0.85)`;
      ctx.shadowBlur = 8;

      for (let i = 0; i < WAVEFORM_BARS; i++) {
        const norm = (i / (WAVEFORM_BARS - 1)) * 2 - 1;
        const envelope = Math.exp(-norm * norm * 3.1);
        const osc =
          0.42 +
          0.36 * Math.sin(i * 0.62 + phase) +
          0.22 * Math.cos(i * 1.28 - phase * 1.35);
        const barH = Math.max(2, envelope * osc * (8 + smoothAmp * 38));
        const x = (i + 1.5) * spacing;

        ctx.strokeStyle = `rgba(${rgb}, ${(0.35 + envelope * 0.65).toFixed(2)})`;
        ctx.lineWidth = 2.2;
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
  }, [isOpen, isSpeaking, levelRef, mode, status]);

  // Real metrics derived strictly from the user's local workspace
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
  const accentText = isScreener ? 'text-[#FFB800]' : 'text-[#67ECFF]';
  const accentBorder = isScreener ? 'border-[#FFB800]/45' : 'border-[#40E4FF]/35';

  const latestLine = transcript.length > 0 ? transcript[transcript.length - 1] : null;
  const honorific = workspace.settings.honorific || 'Sir';

  const statusHeadline =
    jarvisState === 'AWAITING_APPROVAL'
      ? 'Awaiting Approval'
      : jarvisState === 'PLANNING'
        ? 'Planning...'
        : jarvisState === 'EXECUTING'
          ? 'Executing...'
          : jarvisState === 'VERIFYING'
            ? 'Verifying...'
            : isSpeaking
              ? 'Speaking...'
              : status === 'connecting'
                ? 'Connecting...'
                : status === 'live'
                  ? isMuted
                    ? 'Mic Muted'
                    : isScreener
                      ? 'Screening Caller...'
                      : 'Listening...'
                  : status === 'error'
                    ? 'Voice Link Paused'
                    : jarvisState === 'UNDERSTANDING'
                      ? 'Understanding...'
                      : 'Ready';

  const statusQuote = latestLine
    ? `“${latestLine.text.slice(0, 104)}${latestLine.text.length > 104 ? '…' : ''}”`
    : status === 'live'
      ? isScreener
        ? `“Screening ${callerNumber || 'unknown caller'} — awaiting response.”`
        : `“At your service, ${honorific}.”`
      : `“Tap MOE or the microphone below to speak, ${honorific}.”`;

  const handlePrimaryMicTap = () => {
    if (status === 'live' || status === 'connecting') {
      onToggleMute();
    } else {
      onStartVoice('assistant');
    }
  };

  const handleSend = () => {
    const trimmed = typedInput.trim();
    if (!trimmed) return;
    if (status !== 'live' && status !== 'connecting') {
      onStartVoice('assistant');
    }
    onSendText(trimmed);
    setTypedInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#01070C] text-slate-100 overflow-hidden">
      {/* Ambient outer backdrop glow on desktop screens */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 42%, ${
            isScreener ? 'rgba(255,184,0,0.14)' : 'rgba(34,211,238,0.14)'
          } 0%, rgba(1,7,12,0.98) 70%)`,
        }}
      />

      {/* Full-Bleed iPhone Holographic Stage (Full-screen on iPhone, sculpted iPhone canvas on desktop) */}
      <div className="relative z-10 flex h-full w-full max-w-[450px] flex-col justify-between bg-[#020A10] pt-safe pb-safe sm:my-3 sm:h-[min(95vh,896px)] sm:rounded-[38px] sm:border sm:border-[#40E4FF]/25 sm:shadow-[0_0_90px_rgba(34,211,238,0.18)] overflow-hidden">
        {/* LAYER 1: Full-Bleed Animated GPU Holographic MOE Portrait */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#020A10]">
          {!imageFailed ? (
            <div ref={portraitLayerRef} className="absolute inset-0">
              <MoeHologramPortrait
                isSpeaking={isSpeaking}
                levelRef={levelRef}
                getSpeechLevel={getSpeechLevel}
                mode={mode}
                objectPositionY={0.14}
                onImageError={() => setImageFailed(true)}
              />
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center pb-24">
              <JarvisCoreCanvas
                levelRef={levelRef}
                status={status}
                isSpeaking={isSpeaking}
                mode={mode}
                size={290}
              />
            </div>
          )}

          {/* Subtle holographic CRT scanlines + dual energy sweep ribbons */}
          <div className="moe-scanlines pointer-events-none absolute inset-0 opacity-65 mix-blend-screen" />
          <div
            className={`moe-scan-beam pointer-events-none absolute inset-x-0 top-0 h-24 ${
              isScreener
                ? 'bg-gradient-to-b from-transparent via-[#FFB800]/22 to-transparent'
                : 'bg-gradient-to-b from-transparent via-[#40E4FF]/22 to-transparent'
            }`}
          />
          <div
            className={`moe-scan-beam-up pointer-events-none absolute inset-x-0 top-0 h-16 ${
              isScreener
                ? 'bg-gradient-to-b from-transparent via-[#FFE38F]/16 to-transparent'
                : 'bg-gradient-to-b from-transparent via-[#A3F5FF]/16 to-transparent'
            }`}
          />

          {/* Breathing glowing pedestal core matching the hologram emitter beam */}
          <div
            className={`moe-emitter-breath pointer-events-none absolute bottom-0 left-1/2 h-40 w-72 -translate-x-1/2 rounded-full blur-2xl ${
              isScreener ? 'bg-[#FFB800]/20' : 'bg-[#38E8FF]/22'
            }`}
          />

          {/* LAYER 2: 60fps Audio-Reactive Projection Rings, Light Shafts & Particles */}
          <canvas
            ref={hologramFxCanvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full mix-blend-screen"
          />

          {/* LAYER 3: Light Measured Scrims (Portrait & Glowing Base Emitter Rings Shine Through) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#02090F]/80 via-[#02090F]/35 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-[#02090F]/92 via-[#020A10]/60 to-transparent" />
        </div>

        {/* TOP BAR: Clean 3-Zone Mobile Header */}
        <header className="relative z-20 flex items-center justify-between gap-3 px-4 pt-3 pb-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#40E4FF]/25 bg-[#03131E]/75 text-slate-200 backdrop-blur-md hover:border-[#67ECFF] hover:text-white transition"
            title="Return to Workspace Dashboard"
            aria-label="Close MOE HUD"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>

          <div className="min-w-0 text-center">
            <h1
              className={`font-display text-2xl font-bold tracking-[0.26em] leading-none ${accentText} drop-shadow-[0_0_16px_rgba(64,228,255,0.55)]`}
            >
              M.O.E.
            </h1>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-300/90">
              <span className="truncate max-w-[140px]">{voiceName}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className={status === 'live' ? 'text-emerald-300 font-medium' : 'text-slate-300'}>
                {status === 'live' ? 'Live' : 'Standby'}
              </span>
              {wakeLockActive && status === 'live' && (
                <>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="text-cyan-300">Awake</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenCameraVision && (
              <button
                type="button"
                onClick={onOpenCameraVision}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border ${accentBorder} bg-[#03131E]/75 text-cyan-200 backdrop-blur-md hover:border-[#67ECFF] hover:text-white transition`}
                title="MOE Camera Vision — Inspect fabric, print, sketch or receipt"
                aria-label="Open MOE Camera Vision"
              >
                <Camera className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border ${accentBorder} bg-[#03131E]/75 text-cyan-200 backdrop-blur-md hover:border-[#67ECFF] hover:text-white transition`}
              title="Toggle live transcript"
              aria-label="Toggle live transcript"
            >
              <MessageSquareText className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* CENTER INTERACTIVE HOLOGRAM STAGE (Tap MOE directly to start/mute voice) */}
        <section className="relative z-20 flex flex-1 flex-col items-center justify-center min-h-0">
          <button
            type="button"
            onClick={handlePrimaryMicTap}
            aria-label={status === 'live' ? 'Mute or unmute MOE microphone' : 'Tap MOE to start voice'}
            className="h-full w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400/60"
          />

          {/* Glassmorphic Live Transcript & Quiet Command Overlay */}
          {showTranscript && (
            <div className="absolute inset-x-4 top-1 bottom-2 z-30 flex flex-col rounded-2xl border border-[#40E4FF]/35 bg-[#030E17]/92 p-4 backdrop-blur-xl shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#40E4FF]/20 pb-2.5">
                <span className="font-display text-xs font-semibold tracking-wider text-[#67ECFF]">
                  Live Conversation
                </span>
                <button
                  type="button"
                  onClick={() => setShowTranscript(false)}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800/70 hover:text-white"
                  aria-label="Close transcript"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-2.5 overflow-y-auto py-3 text-xs">
                {transcript.length === 0 ? (
                  <p className="py-10 text-center text-slate-400">
                    Speak to MOE or type a quiet command below.
                  </p>
                ) : (
                  transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-xl border px-3 py-2.5 ${
                        entry.speaker === 'jarvis'
                          ? 'border-[#40E4FF]/25 bg-[#061D2C]/90 text-slate-100'
                          : 'border-slate-700/80 bg-[#0A1524]/90 text-cyan-100'
                      }`}
                    >
                      <div className="mb-0.5 text-[10px] font-medium text-slate-400">
                        {entry.speaker === 'jarvis' ? 'MOE' : isScreener ? 'Caller' : 'You'}
                      </div>
                      <p className="leading-relaxed">{entry.text}</p>
                      {entry.sources && entry.sources.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#40E4FF]/15 pt-2">
                          {entry.sources.map((src, sIdx) => (
                            <a
                              key={`${entry.id}_s_${sIdx}`}
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-[#40E4FF]/30 bg-[#061824] px-2 py-1 text-[10px] text-[#7CF3FF] hover:border-[#7CF3FF]"
                            >
                              <Globe className="h-2.5 w-2.5 shrink-0" />
                              <span className="max-w-[160px] truncate">
                                {src.title || src.url.replace(/^https?:\/\//, '')}
                              </span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2 border-t border-[#40E4FF]/20 pt-2.5">
                <input
                  type="text"
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSend();
                  }}
                  placeholder="Type a quiet command to MOE..."
                  className="flex-1 rounded-xl border border-[#40E4FF]/30 bg-[#061824] px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-[#67ECFF]"
                />
                <button
                  type="button"
                  onClick={handleSend}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-[#22D3EE] text-slate-950 hover:bg-[#67ECFF] transition"
                  aria-label="Send command"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* LOWER HOLOGRAPHIC CONSOLE (Thumb-Zone Telemetry, Waveform & Status) */}
        <section className="relative z-20 px-4 pb-2 shrink-0 space-y-2.5">
          {/* Tappable Web Links returned by MOE Live Voice browsing */}
          {webSources.length > 0 && (
            <div className="rounded-xl border border-[#40E4FF]/30 bg-[#041522]/85 px-3 py-2 backdrop-blur-md">
              <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-[#67ECFF]">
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
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#40E4FF]/30 bg-[#082233] px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:border-[#7CF3FF] hover:text-white"
                  >
                    <span className="max-w-[140px] truncate">
                      {src.title || src.url.replace(/^https?:\/\/(www\.)?/, '')}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-[#67ECFF]" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Center Waveform & Spoken Status */}
          <div className="flex flex-col items-center justify-center">
            <canvas
              ref={waveformCanvasRef}
              style={{ width: 250, height: 42 }}
              className="max-w-full"
            />
            <div className={`mt-0.5 font-display text-xs font-semibold tracking-[0.2em] uppercase ${accentText}`}>
              {statusHeadline}
            </div>
            <p className="mt-1 text-center text-xs text-slate-200/95 line-clamp-2 max-w-[310px]">
              {statusQuote}
            </p>
          </div>

          {/* Clean Hairline 4-Metric Quick Jump Strip (Translucent so emitter rings glow behind) */}
          <div className="grid grid-cols-4 divide-x divide-[#40E4FF]/15 rounded-xl border border-[#40E4FF]/25 bg-[#020E17]/55 backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('orders');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-[#072133]/70 transition rounded-l-xl"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-[#67ECFF]">
                {metrics.newOrders}
              </span>
              <span className="text-[10px] text-slate-400">Orders</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('schedule');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-[#072133]/70 transition"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-[#67ECFF]">
                {metrics.openReminders}
              </span>
              <span className="text-[10px] text-slate-400">Tasks</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('crm');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-[#072133]/70 transition"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-[#67ECFF]">
                {workspace.contacts.length}
              </span>
              <span className="text-[10px] text-slate-400">Contacts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('screener');
              }}
              className="flex min-h-[44px] flex-col items-center justify-center px-1 py-1.5 hover:bg-[#072133]/70 transition rounded-r-xl"
            >
              <span className="font-mono text-xs font-semibold tabular-nums text-white">
                {metrics.pendingScreen}
              </span>
              <span className="text-[10px] text-slate-400">Screener</span>
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/75 px-3 py-2 text-center text-xs text-red-200 backdrop-blur-md">
              {error}
            </div>
          )}

          {/* Contextual Screener Verdict CTA or Live Stop Button */}
          {status === 'live' && (
            <div className="flex items-center justify-center gap-2">
              {isScreener && onFinishScreening ? (
                <button
                  type="button"
                  onClick={onFinishScreening}
                  disabled={isFinalizingScreen}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FFB800] px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isFinalizingScreen ? 'Evaluating Caller...' : 'End & Get Verdict'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopVoice}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-1.5 text-xs font-medium text-red-200 hover:bg-red-900/50 whitespace-nowrap"
                >
                  End Live Session
                </button>
              )}
            </div>
          )}
        </section>

        {/* BOTTOM THUMB-ZONE IPHONE DOCK */}
        <footer className="relative z-20 shrink-0 px-3 pb-3 pt-1">
          <div className="pointer-events-none absolute inset-x-4 top-1 h-[1px] bg-gradient-to-r from-transparent via-[#40E4FF]/55 to-transparent" />

          <div className="mx-auto grid max-w-sm grid-cols-5 items-center pt-2">
            {/* 1. Spoken Briefing */}
            <button
              type="button"
              onClick={onPlayBriefing}
              className="flex min-h-[48px] flex-col items-center justify-center gap-1 text-[#67ECFF]/85 hover:text-white transition"
              title="Play Spoken Briefing"
              aria-label="Play spoken briefing"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#40E4FF]/35 bg-[#041826]/85 backdrop-blur-md">
                <Clock className="h-4 w-4" />
              </span>
              <span className="text-[10px] font-medium text-slate-300">Briefing</span>
            </button>

            {/* 2. WhatsApp Orders */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspace('orders');
              }}
              className="flex min-h-[48px] flex-col items-center justify-center gap-1 text-[#67ECFF]/85 hover:text-white transition"
              title="WhatsApp Orders"
              aria-label="Open WhatsApp orders"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#40E4FF]/35 bg-[#041826]/85 backdrop-blur-md">
                <Share2 className="h-4 w-4" />
              </span>
              <span className="text-[10px] font-medium text-slate-300">Orders</span>
            </button>

            {/* 3. Center Glowing Mic Orb (Start / Mute Voice) */}
            <div className="flex flex-col items-center justify-center -mt-3">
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
                className={`relative flex h-16 w-16 items-center justify-center rounded-full border-2 transition-transform active:scale-95 ${
                  status === 'live'
                    ? isMuted
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_26px_rgba(255,184,0,0.5)]'
                      : 'border-[#7CF3FF] bg-[#00D8FF]/30 text-white shadow-[0_0_34px_rgba(64,228,255,0.7)]'
                    : 'border-[#5CEEFF] bg-[#062233]/95 text-[#7CF3FF] shadow-[0_0_26px_rgba(64,228,255,0.45)] hover:bg-[#0A344B]'
                }`}
              >
                <span className="pointer-events-none absolute inset-1.5 rounded-full border border-[#67ECFF]/45" />
                {status === 'live' && isMuted ? (
                  <MicOff className="h-6 w-6" />
                ) : (
                  <Mic className="h-6 w-6" />
                )}
              </button>
            </div>

            {/* 4. Screen Unknown Caller */}
            <button
              type="button"
              onClick={() => onStartVoice('screener', 'Unknown Caller')}
              className="flex min-h-[48px] flex-col items-center justify-center gap-1 text-[#67ECFF]/85 hover:text-[#FFB800] transition"
              title="Screen Unknown Caller"
              aria-label="Screen unknown caller"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#40E4FF]/35 bg-[#041826]/85 backdrop-blur-md">
                <PhoneIncoming className="h-4 w-4" />
              </span>
              <span className="text-[10px] font-medium text-slate-300">Screen</span>
            </button>

            {/* 5. Full Workspace Deck */}
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[48px] flex-col items-center justify-center gap-1 text-[#67ECFF]/85 hover:text-white transition"
              title="Open Full Dashboard"
              aria-label="Open full dashboard"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#40E4FF]/35 bg-[#041826]/85 backdrop-blur-md">
                {isSpeaking ? <Volume2 className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
              </span>
              <span className="text-[10px] font-medium text-slate-300">Deck</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
