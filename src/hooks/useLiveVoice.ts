import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveWebSource } from '../types';
import { playBase64AudioWithEnvelope, speakWithNativeBritishVoice, stopJarvisSpeech } from '../services/audioAlerts';

export interface LiveTranscriptEntry {
  id: string;
  speaker: 'user' | 'jarvis';
  text: string;
  timestamp: string;
  sources?: LiveWebSource[];
}

export interface LiveVoiceStartOptions {
  mode: 'assistant' | 'screener';
  voiceName: string;
  ownerName: string;
  honorific: string;
  businessName: string;
  habitsText: string;
  workspaceContext: string;
  screenerGreeting?: string;
  callerNumber?: string;
  onToolCall?: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>> | Record<string, unknown>;
}

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function downsampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000 || sourceRate <= 0) return input;
  const ratio = sourceRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
  }
  return result;
}

function floatTo16BitPcmBase64(float32: Float32Array, sourceSampleRate = 16000): string {
  const resampled = downsampleTo16k(float32, sourceSampleRate);
  const int16 = new Int16Array(resampled.length);
  for (let i = 0; i < resampled.length; i++) {
    const s = Math.max(-1, Math.min(1, resampled[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(new ArrayBuffer(int16.length * 4));
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function useLiveVoice() {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [activeMode, setActiveMode] = useState<'assistant' | 'screener'>('assistant');
  const [transportMode, setTransportMode] = useState<'idle' | 'websocket' | 'http-relay'>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<LiveTranscriptEntry[]>([]);
  const [webSources, setWebSources] = useState<LiveWebSource[]>([]);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [activeVoiceName, setActiveVoiceName] = useState<string>('Charon');

  const wsRef = useRef<WebSocket | null>(null);
  const wsPingRef = useRef<number | null>(null);
  const wsOpenedRef = useRef<boolean>(false);
  const httpRelayActiveRef = useRef<boolean>(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const lastOptsRef = useRef<LiveVoiceStartOptions | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const mutedRef = useRef<boolean>(false);
  const levelRef = useRef<number>(0);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserDataRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const onToolCallRef = useRef<LiveVoiceStartOptions['onToolCall']>(undefined);
  const pendingTextQueueRef = useRef<string[]>([]);

  mutedRef.current = isMuted;

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (e: string, cb: () => void) => void }> };
      };
      if (!nav.wakeLock?.request) return;
      if (wakeLockRef.current) return;
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        wakeLockRef.current = null;
        setWakeLockActive(false);
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      await wakeLockRef.current?.release();
    } catch {
      // ignore release errors
    } finally {
      wakeLockRef.current = null;
      setWakeLockActive(false);
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && (status === 'live' || status === 'connecting')) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [acquireWakeLock, status]);

  const stopOutputPlayback = useCallback(() => {
    stopJarvisSpeech();
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already ended
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    setIsSpeaking(false);
  }, []);

  const cleanupResources = useCallback(() => {
    httpRelayActiveRef.current = false;
    setTransportMode('idle');
    stopOutputPlayback();

    if (wsPingRef.current !== null) {
      window.clearInterval(wsPingRef.current);
      wsPingRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    try {
      outputAnalyserRef.current?.disconnect();
    } catch {
      // ignore
    }
    outputAnalyserRef.current = null;
    outputAnalyserDataRef.current = null;
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    pendingTextQueueRef.current = [];
    releaseWakeLock();
    levelRef.current = 0;
    setIsSpeaking(false);
  }, [releaseWakeLock, stopOutputPlayback]);

  const stop = useCallback(() => {
    cleanupResources();
    setStatus('idle');
  }, [cleanupResources]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const appendTranscript = useCallback((speaker: 'user' | 'jarvis', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && Date.now() - new Date(last.timestamp).getTime() < 4000) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.replace(/\s+/g, ' ').trim(),
          timestamp: new Date().toISOString(),
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `${speaker}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          speaker,
          text: clean,
          timestamp: new Date().toISOString(),
        },
      ];
    });
  }, []);

  const schedulePcmChunk = useCallback((base64: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const float32 = base64PcmToFloat32(base64);
    if (float32.length === 0) return;

    let peak = 0;
    for (let i = 0; i < float32.length; i += 8) {
      const v = Math.abs(float32[i]);
      if (v > peak) peak = v;
    }
    levelRef.current = Math.min(1, peak * 1.8);

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (!outputAnalyserRef.current) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.25;
      analyser.connect(ctx.destination);
      outputAnalyserRef.current = analyser;
      outputAnalyserDataRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    }
    source.connect(outputAnalyserRef.current);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    setIsSpeaking(true);

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
      if (activeSourcesRef.current.length === 0) {
        setIsSpeaking(false);
        levelRef.current = 0;
      }
    };
  }, []);

  const runHttpRelayTurn = useCallback(
    async (spokenText: string) => {
      const opts = lastOptsRef.current;
      const clean = spokenText.trim();
      if (!opts || !clean) return;

      appendTranscript('user', clean);
      try {
        const res = await fetch('/api/voice/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            mode: opts.mode,
            voiceName: opts.voiceName,
            ownerName: opts.ownerName,
            honorific: opts.honorific,
            businessName: opts.businessName,
            habitsText: opts.habitsText,
            workspaceContext: opts.workspaceContext,
            screenerGreeting: opts.screenerGreeting,
            callerNumber: opts.callerNumber,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          replyText?: string;
          audioBase64?: string | null;
          mimeType?: string;
          error?: string;
        };

        if (!res.ok) {
          setError(data.error || 'Voice response unavailable. Please check your API key in Settings > Secrets.');
          setStatus('error');
          return;
        }

        if (data.replyText) {
          appendTranscript('jarvis', data.replyText);
          setIsSpeaking(true);
          try {
            if (data.audioBase64) {
              await playBase64AudioWithEnvelope(data.audioBase64, data.mimeType || 'audio/wav');
            } else {
              await speakWithNativeBritishVoice(data.replyText);
            }
          } finally {
            setIsSpeaking(false);
          }
        }
      } catch {
        setError('Network connection interrupted. Tap microphone to retry.');
        setStatus('error');
      }
    },
    [appendTranscript]
  );

  const activateHttpRelayFallback = useCallback(
    (opts: LiveVoiceStartOptions) => {
      httpRelayActiveRef.current = true;
      setTransportMode('http-relay');
      setActiveVoiceName(opts.voiceName || 'Charon');
      setError(null);
      setStatus('live');

      if (pendingTextQueueRef.current.length > 0) {
        const queued = [...pendingTextQueueRef.current];
        pendingTextQueueRef.current = [];
        for (const q of queued) {
          void runHttpRelayTurn(q);
        }
      }

      const Win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const RecognitionCtor = Win.SpeechRecognition || Win.webkitSpeechRecognition;
      if (RecognitionCtor) {
        try {
          const rec = new RecognitionCtor();
          rec.continuous = true;
          rec.interimResults = false;
          rec.lang = 'en-GB';
          rec.onresult = (ev) => {
            if (mutedRef.current || !httpRelayActiveRef.current) return;
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const r = ev.results[i];
              if (r?.isFinal && r[0]?.transcript) {
                void runHttpRelayTurn(r[0].transcript);
              }
            }
          };
          rec.onerror = () => {};
          rec.onend = () => {
            if (httpRelayActiveRef.current && !mutedRef.current) {
              try {
                rec.start();
              } catch {
                // ignore restart race
              }
            }
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // SpeechRecognition unavailable — quiet commands still work seamlessly
        }
      }
    },
    [runHttpRelayTurn]
  );

  const start = useCallback(
    async (opts: LiveVoiceStartOptions) => {
      stop();
      lastOptsRef.current = opts;
      setError(null);
      setTranscript([]);
      setWebSources([]);
      setActiveMode(opts.mode);
      setStatus('connecting');
      onToolCallRef.current = opts.onToolCall;
      acquireWakeLock();

      try {
        let serverHealthy = false;
        try {
          const ctrl = new AbortController();
          const t = window.setTimeout(() => ctrl.abort(), 4000);
          const healthRes = await fetch('/api/health', { signal: ctrl.signal });
          window.clearTimeout(t);
          serverHealthy = healthRes.ok;
        } catch {
          serverHealthy = false;
        }

        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = micStream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

        let inputCtx: AudioContext;
        try {
          inputCtx = new AudioCtx({ sampleRate: 16000 });
        } catch {
          inputCtx = new AudioCtx();
        }
        let outputCtx: AudioContext;
        try {
          outputCtx = new AudioCtx({ sampleRate: 24000 });
        } catch {
          outputCtx = new AudioCtx();
        }

        if (inputCtx.state === 'suspended') {
          await inputCtx.resume().catch(() => {});
        }
        if (outputCtx.state === 'suspended') {
          await outputCtx.resume().catch(() => {});
        }

        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const connectWebSocket = (attempt: number) => {
          wsOpenedRef.current = false;
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
          wsRef.current = ws;

          ws.onopen = () => {
            wsOpenedRef.current = true;
            setTransportMode('websocket');
            ws.send(
              JSON.stringify({
                type: 'init',
                mode: opts.mode,
                voiceName: opts.voiceName,
                ownerName: opts.ownerName,
                honorific: opts.honorific,
                businessName: opts.businessName,
                habitsText: opts.habitsText,
                workspaceContext: opts.workspaceContext,
                screenerGreeting: opts.screenerGreeting,
                callerNumber: opts.callerNumber,
              })
            );

            if (wsPingRef.current !== null) window.clearInterval(wsPingRef.current);
            wsPingRef.current = window.setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'ping' }));
              }
            }, 18000);
          };

          ws.onmessage = async (event) => {
            try {
              const msg = JSON.parse(event.data);
              if (msg.type === 'pong') return;

              if (msg.type === 'ready') {
                setActiveVoiceName(msg.voiceName || opts.voiceName);
                setStatus('live');

                if (pendingTextQueueRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
                  for (const queued of pendingTextQueueRef.current) {
                    ws.send(JSON.stringify({ type: 'text', text: queued }));
                    appendTranscript('user', queued);
                  }
                  pendingTextQueueRef.current = [];
                }

                const source = inputCtx.createMediaStreamSource(micStream);
                const processor = inputCtx.createScriptProcessor(4096, 1, 1);
                const silentGain = inputCtx.createGain();
                silentGain.gain.value = 0;
                processorRef.current = processor;
                source.connect(processor);
                processor.connect(silentGain);
                silentGain.connect(inputCtx.destination);

                processor.onaudioprocess = (e) => {
                  if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
                  const channel = e.inputBuffer.getChannelData(0);
                  let rms = 0;
                  for (let i = 0; i < channel.length; i += 8) {
                    rms += channel[i] * channel[i];
                  }
                  const micLevel = Math.min(1, Math.sqrt(rms / (channel.length / 8)) * 5);
                  if (activeSourcesRef.current.length === 0) {
                    levelRef.current = micLevel;
                  }
                  const b64 = floatTo16BitPcmBase64(channel, inputCtx.sampleRate);
                  ws.send(JSON.stringify({ type: 'audio', data: b64 }));
                };
              } else if (msg.type === 'audio' && msg.data) {
                schedulePcmChunk(msg.data);
              } else if (msg.type === 'inputTranscript' && msg.text) {
                appendTranscript('user', msg.text);
              } else if (msg.type === 'outputTranscript' && msg.text) {
                appendTranscript('jarvis', msg.text);
              } else if (msg.type === 'interrupted') {
                stopOutputPlayback();
              } else if (msg.type === 'toolCall' && Array.isArray(msg.calls)) {
                const responses = await Promise.all(
                  msg.calls.map(async (call: { id?: string; name: string; args?: Record<string, unknown> }) => {
                    let result: Record<string, unknown> = { status: 'ok' };
                    if (onToolCallRef.current) {
                      try {
                        result = await onToolCallRef.current(call.name, call.args ?? {});
                      } catch (toolErr) {
                        result = { error: toolErr instanceof Error ? toolErr.message : 'Tool failed' };
                      }
                    }
                    return {
                      id: call.id,
                      name: call.name,
                      response: result,
                    };
                  })
                );
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ type: 'toolResponse', functionResponses: responses }));
                }
              } else if (msg.type === 'error') {
                setError(msg.message || 'Voice session error.');
                setStatus('error');
              } else if (msg.type === 'closed') {
                setStatus('idle');
              }
            } catch (parseErr) {
              console.error('WS parse error:', parseErr);
            }
          };

          ws.onerror = () => {
            if (!wsOpenedRef.current) {
              if (attempt === 0) {
                window.setTimeout(() => {
                  if (wsRef.current === ws) {
                    connectWebSocket(1);
                  }
                }, 550);
                return;
              }
              if (serverHealthy) {
                activateHttpRelayFallback(opts);
                return;
              }
            }
            setError('Live voice connection interrupted. Tap Retry to reconnect.');
            setStatus('error');
          };

          ws.onclose = () => {
            if (wsPingRef.current !== null) {
              window.clearInterval(wsPingRef.current);
              wsPingRef.current = null;
            }
            if (httpRelayActiveRef.current) return;
            setStatus((prev) => (prev === 'error' || prev === 'connecting' ? prev : 'idle'));
          };
        };

        connectWebSocket(0);
      } catch (err) {
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission was denied. Please enable microphone access to speak with M.O.E.'
            : err instanceof Error
              ? err.message
              : 'Failed to start live voice session.';
        setError(message);
        cleanupResources();
        setStatus('error');
      }
    },
    [
      acquireWakeLock,
      activateHttpRelayFallback,
      appendTranscript,
      cleanupResources,
      schedulePcmChunk,
      stop,
      stopOutputPlayback,
    ]
  );

  const sendTextPrompt = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      if (httpRelayActiveRef.current) {
        void runHttpRelayTurn(clean);
        return;
      }
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && status === 'live') {
        ws.send(JSON.stringify({ type: 'text', text: clean }));
        appendTranscript('user', clean);
      } else {
        pendingTextQueueRef.current.push(clean);
      }
    },
    [appendTranscript, runHttpRelayTurn, status]
  );

  const appendWebSources = useCallback((query: string, sources: Array<{ url: string; title?: string }>) => {
    if (!sources.length) return;
    const tagged: LiveWebSource[] = sources.map((s) => ({
      url: s.url,
      title: s.title,
      query,
    }));
    setWebSources((prev) => {
      const seen = new Set(prev.map((p) => p.url));
      const fresh = tagged.filter((t) => !seen.has(t.url));
      return [...fresh, ...prev].slice(0, 12);
    });
    setTranscript((prev) => [
      ...prev,
      {
        id: `web_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speaker: 'jarvis',
        text: `Web sources for “${query}”`,
        timestamp: new Date().toISOString(),
        sources: tagged,
      },
    ]);
  }, []);

  const getSpeechLevel = useCallback(() => {
    const analyser = outputAnalyserRef.current;
    const data = outputAnalyserDataRef.current;
    if (!analyser || !data || activeSourcesRef.current.length === 0) return 0;
    analyser.getFloatTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      sumSq += data[i] * data[i];
    }
    const rms = Math.sqrt(sumSq / data.length);
    return Math.min(1, rms * 4.2);
  }, []);

  return {
    status,
    activeMode,
    transportMode,
    isMuted,
    setIsMuted,
    isSpeaking,
    error,
    transcript,
    webSources,
    wakeLockActive,
    activeVoiceName,
    levelRef,
    getSpeechLevel,
    start,
    stop,
    sendTextPrompt,
    appendWebSources,
  };
}
