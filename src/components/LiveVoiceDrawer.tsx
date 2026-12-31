import { useEffect, useRef, useState } from 'react';
import { Maximize2, Mic, MicOff, PhoneOff, Send, Sparkles, X } from 'lucide-react';
import type { LiveTranscriptEntry } from '../hooks/useLiveVoice';
import { JarvisCoreCanvas } from './JarvisCoreCanvas';
import { MoeHologramPortrait } from './MoeHologramPortrait';

interface Props {
  isOpen: boolean;
  status: 'idle' | 'connecting' | 'live' | 'error';
  mode: 'assistant' | 'screener';
  callerNumber?: string;
  voiceName: string;
  isMuted: boolean;
  isSpeaking: boolean;
  error: string | null;
  transcript: LiveTranscriptEntry[];
  levelRef: React.RefObject<number>;
  getSpeechLevel?: () => number;
  onToggleMute: () => void;
  onStop: () => void;
  onClose: () => void;
  onOpenFullHud?: () => void;
  onSendText: (text: string) => void;
  onFinishScreening?: () => void;
  isFinalizingScreen?: boolean;
}

export function LiveVoiceDrawer({
  isOpen,
  status,
  mode,
  callerNumber,
  voiceName,
  isMuted,
  isSpeaking,
  error,
  transcript,
  levelRef,
  getSpeechLevel,
  onToggleMute,
  onStop,
  onClose,
  onOpenFullHud,
  onSendText,
  onFinishScreening,
  isFinalizingScreen,
}: Props) {
  const [typedInput, setTypedInput] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  if (!isOpen) return null;

  const handleSend = () => {
    if (!typedInput.trim()) return;
    onSendText(typedInput);
    setTypedInput('');
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-[#24324B] bg-[#0B111E] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#1F2A3E] px-5 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            {mode === 'screener' ? 'Live Unknown Caller Screener' : 'MOE Live Voice'}
          </h2>
          <p className="text-xs text-slate-400">
            {mode === 'screener' && callerNumber ? `${callerNumber} · ` : ''}
            Voice: {voiceName} ·{' '}
            {status === 'connecting'
              ? 'Connecting...'
              : status === 'live'
                ? isSpeaking
                  ? 'MOE speaking'
                  : isMuted
                    ? 'Microphone muted'
                    : 'Listening'
                : status === 'error'
                  ? 'Connection error'
                  : 'Ended'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {onOpenFullHud && (
            <button
              type="button"
              onClick={onOpenFullHud}
              className="rounded-lg p-1.5 text-cyan-400 hover:bg-slate-800 hover:text-cyan-300"
              title="Expand to iPhone HUD Animation"
              aria-label="Expand to full-screen MOE HUD"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onStop();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close voice console"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Reactive MOE Holographic Portrait Medallion */}
      <div className="flex flex-col items-center justify-center border-b border-[#1F2A3E] bg-[#020A10] px-6 py-5">
        <div
          className={`relative flex h-44 w-44 items-center justify-center rounded-full p-1 transition-shadow duration-300 ${
            mode === 'screener'
              ? 'border border-amber-400/60 shadow-[0_0_38px_rgba(255,184,0,0.32)]'
              : isSpeaking
                ? 'border border-cyan-300/80 shadow-[0_0_46px_rgba(64,228,255,0.5)]'
                : 'border border-cyan-400/45 shadow-[0_0_28px_rgba(34,211,238,0.28)]'
          }`}
        >
          {!imageFailed ? (
            <div className="relative h-full w-full overflow-hidden rounded-full bg-[#03111B]">
              <MoeHologramPortrait
                isSpeaking={isSpeaking}
                levelRef={levelRef}
                getSpeechLevel={getSpeechLevel}
                mode={mode}
                objectPositionY={0.18}
                onImageError={() => setImageFailed(true)}
              />
              <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-cyan-300/35" />
            </div>
          ) : (
            <JarvisCoreCanvas
              levelRef={levelRef}
              status={status}
              isSpeaking={isSpeaking}
              mode={mode}
              size={168}
            />
          )}
        </div>
        <p className="mt-3 text-center text-xs text-slate-400">
          {mode === 'screener'
            ? 'Place your phone on speaker near the mic. MOE will ask who is calling and why.'
            : 'Speak naturally. Ask MOE to add reminders, log orders, learn a habit, or brief your day.'}
        </p>
        {error && (
          <div className="mt-3 w-full rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-center text-xs text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Live Transcript */}
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {transcript.length === 0 ? (
          <p className="pt-8 text-center text-xs text-slate-500">
            {status === 'connecting'
              ? 'Establishing encrypted audio bridge...'
              : 'Live transcript will appear here as you speak.'}
          </p>
        ) : (
          transcript.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
                entry.speaker === 'jarvis'
                  ? 'border-[#1F2A3E] bg-[#111827] text-slate-100'
                  : 'border-cyan-500/25 bg-cyan-500/10 text-cyan-100'
              }`}
            >
              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-medium">
                  {entry.speaker === 'jarvis'
                    ? 'MOE'
                    : mode === 'screener'
                      ? 'Unknown Caller'
                      : 'You'}
                </span>
                <span className="font-mono tabular-nums">
                  {new Date(entry.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p>{entry.text}</p>
            </div>
          ))
        )}
        <div ref={transcriptEndRef} />
      </div>

      {/* Controls */}
      <div className="space-y-3 border-t border-[#1F2A3E] bg-[#111827] p-4">
        {status === 'live' && (
          <div className="flex gap-2">
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSend();
              }}
              placeholder={
                mode === 'screener'
                  ? 'Type what the caller said (optional)...'
                  : 'Type a quiet command into the live session...'
              }
              className="flex-1 rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={handleSend}
              className="rounded-lg bg-[#1B273D] px-3 py-2 text-cyan-300 hover:bg-[#243452]"
              aria-label="Send message to voice session"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleMute}
            disabled={status !== 'live'}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              isMuted
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-[#24324B] bg-[#161F30] text-slate-200 hover:border-cyan-500/50'
            } disabled:opacity-50`}
          >
            {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-cyan-400" />}
            {isMuted ? 'Unmute Mic' : 'Mute Mic'}
          </button>

          {mode === 'screener' && onFinishScreening ? (
            <button
              type="button"
              onClick={onFinishScreening}
              disabled={isFinalizingScreen}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              {isFinalizingScreen ? 'Generating Verdict...' : 'End & Get Verdict'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onStop();
                onClose();
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap"
            >
              <PhoneOff className="h-4 w-4" />
              End Voice
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
