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

  const isActive = status === 'live' || status === 'connecting' || isSpeaking;

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex h-[100dvh] w-full max-w-md flex-col sm:rounded-l-[32px] ios-glass-strong pt-safe pb-safe overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-white truncate">
            {mode === 'screener' ? 'Live Caller Screener' : 'M.O.E. Live Voice'}
          </h2>
          <p className="text-xs text-slate-300/80 truncate">
            {mode === 'screener' && callerNumber ? `${callerNumber} · ` : ''}
            {voiceName} ·{' '}
            {status === 'connecting'
              ? 'Connecting…'
              : status === 'live'
                ? isSpeaking
                  ? 'Speaking'
                  : isMuted
                    ? 'Mic muted'
                    : 'Listening'
                : status === 'error'
                  ? 'Connection paused'
                  : 'Ended'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenFullHud && (
            <button
              type="button"
              onClick={onOpenFullHud}
              className="ios-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#5AC8FA] hover:text-white"
              title="Expand to full-screen Memoji HUD"
              aria-label="Expand to full-screen M.O.E. HUD"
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
            className="ios-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-slate-300 hover:text-white"
            aria-label="Close voice console"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Reactive M.O.E. 3D Memoji Medallion */}
      <div className="flex flex-col items-center justify-center border-b border-white/10 bg-black/25 px-6 py-5">
        <div
          className={`relative flex h-40 w-40 items-center justify-center rounded-full p-[3px] transition-all duration-300 ${
            isActive
              ? mode === 'screener'
                ? 'bg-gradient-to-tr from-[#FF9F0A] via-[#FFD60A] to-[#FF9F0A] shadow-[0_0_32px_rgba(255,159,10,0.35)]'
                : 'apple-siri-ring shadow-[0_0_36px_rgba(10,132,255,0.35)]'
              : 'bg-white/15 shadow-2xl'
          }`}
        >
          {!imageFailed ? (
            <div className="relative h-full w-full overflow-hidden rounded-full bg-[#191B1E] ring-1 ring-inset ring-white/15">
              <MoeHologramPortrait
                isSpeaking={isSpeaking}
                levelRef={levelRef}
                getSpeechLevel={getSpeechLevel}
                mode={mode}
                mood={
                  isSpeaking
                    ? 'speaking'
                    : status === 'connecting'
                      ? 'thinking'
                      : status === 'live' && !isMuted
                        ? 'listening'
                        : 'idle'
                }
                interactiveGaze
                objectPositionY={0.38}
                onImageError={() => setImageFailed(true)}
              />
            </div>
          ) : (
            <JarvisCoreCanvas
              levelRef={levelRef}
              status={status}
              isSpeaking={isSpeaking}
              mode={mode}
              size={152}
            />
          )}
        </div>
        <p className="mt-3 text-center text-xs text-slate-300/80 max-w-xs">
          {mode === 'screener'
            ? 'Place your phone on speaker near the mic. M.O.E. will ask who is calling and why.'
            : 'Speak naturally. Ask M.O.E. to add reminders, log orders, learn a habit, or brief your day.'}
        </p>
        {error && (
          <div className="mt-3 w-full rounded-2xl border border-[#FF453A]/40 bg-[#FF453A]/15 px-3.5 py-2 text-center text-xs text-red-200">
            {error}
          </div>
        )}
      </div>

      {/* Live iMessage-Style Transcript */}
      <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
        {transcript.length === 0 ? (
          <p className="pt-8 text-center text-xs text-slate-400">
            {status === 'connecting'
              ? 'Establishing live audio bridge…'
              : 'Live transcript will appear here as you speak.'}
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
                  className={`max-w-[88%] rounded-[20px] px-3.5 py-2.5 text-xs leading-relaxed ${
                    isMoe
                      ? 'rounded-tl-md border border-white/12 bg-white/[0.08] text-slate-100'
                      : 'rounded-tr-md bg-[#0A84FF] text-white shadow-[0_6px_18px_rgba(10,132,255,0.28)]'
                  }`}
                >
                  <div
                    className={`mb-1 flex items-center justify-between gap-3 text-[10px] ${
                      isMoe ? 'text-slate-400' : 'text-blue-100'
                    }`}
                  >
                    <span className="font-semibold">
                      {isMoe ? 'M.O.E.' : mode === 'screener' ? 'Unknown Caller' : 'You'}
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
              </div>
            );
          })
        )}
        <div ref={transcriptEndRef} />
      </div>

      {/* Controls */}
      <div className="space-y-3 border-t border-white/10 bg-black/25 p-4">
        {status === 'live' && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSend();
              }}
              placeholder={
                mode === 'screener'
                  ? 'Type what the caller said (optional)…'
                  : 'Type a quiet command into the live session…'
              }
              className="flex-1 rounded-full border border-white/15 bg-white/[0.07] px-4 py-2.5 text-sm text-white placeholder-slate-400 outline-none focus:border-[#0A84FF]"
            />
            <button
              type="button"
              onClick={handleSend}
              className="ios-primary-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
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
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition whitespace-nowrap ${
              isMuted
                ? 'border border-[#FF9F0A]/45 bg-[#FF9F0A]/20 text-[#FFD60A]'
                : 'ios-glass-btn text-white'
            } disabled:opacity-50`}
          >
            {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#5AC8FA]" />}
            {isMuted ? 'Unmute Mic' : 'Mute Mic'}
          </button>

          {mode === 'screener' && onFinishScreening ? (
            <button
              type="button"
              onClick={onFinishScreening}
              disabled={isFinalizingScreen}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#FF9F0A] px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              {isFinalizingScreen ? 'Generating Verdict…' : 'End & Verdict'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onStop();
                onClose();
              }}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#FF453A] px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 whitespace-nowrap"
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
