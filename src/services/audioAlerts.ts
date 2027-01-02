let currentAudio: HTMLAudioElement | null = null;
let currentBlobUrl: string | null = null;
let currentFinishResolve: (() => void) | null = null;
let sharedAudioCtx: AudioContext | null = null;
let currentEnvelope: Float32Array | null = null;
let nativeSpeechActive = false;
let nativeSpeechStartedAt = 0;
const ENVELOPE_FPS = 60;

function buildWavEnvelope(bytes: Uint8Array): Float32Array | null {
  try {
    if (bytes.byteLength < 44) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (riff !== 'RIFF') return null;

    const channels = Math.max(1, view.getUint16(22, true));
    const sampleRate = view.getUint32(24, true) || 24000;
    const bitsPerSample = view.getUint16(34, true) || 16;

    let offset = 12;
    let dataStart = 44;
    let dataSize = bytes.byteLength - 44;
    while (offset + 8 <= bytes.byteLength) {
      const chunkId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 'data') {
        dataStart = offset + 8;
        dataSize = Math.min(chunkSize, bytes.byteLength - dataStart);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }

    if (bitsPerSample !== 16 || dataSize <= 0) return null;
    const bytesPerFrame = 2 * channels;
    const totalFrames = Math.floor(dataSize / bytesPerFrame);
    const samplesPerBucket = Math.max(1, Math.floor(sampleRate / ENVELOPE_FPS));
    const bucketCount = Math.max(1, Math.ceil(totalFrames / samplesPerBucket));
    const env = new Float32Array(bucketCount);

    for (let b = 0; b < bucketCount; b++) {
      const startFrame = b * samplesPerBucket;
      const endFrame = Math.min(totalFrames, startFrame + samplesPerBucket);
      let sumSq = 0;
      let count = 0;
      const step = Math.max(1, Math.floor((endFrame - startFrame) / 48));
      for (let f = startFrame; f < endFrame; f += step) {
        const byteIdx = dataStart + f * bytesPerFrame;
        if (byteIdx + 1 >= bytes.byteLength) break;
        const s = view.getInt16(byteIdx, true) / 32768;
        sumSq += s * s;
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      env[b] = Math.min(1, rms * 3.6);
    }
    return env;
  } catch {
    return null;
  }
}

export function getTtsSpeechLevel(): number {
  if (nativeSpeechActive) {
    const t = (performance.now() - nativeSpeechStartedAt) / 1000;
    const syllables = 0.42 + 0.36 * Math.abs(Math.sin(t * 11.2)) + 0.18 * Math.sin(t * 19.4);
    return Math.min(1, Math.max(0.08, syllables));
  }
  if (!currentAudio || currentAudio.paused || currentAudio.ended) return 0;
  if (currentEnvelope && currentEnvelope.length > 0) {
    const idx = Math.floor(currentAudio.currentTime * ENVELOPE_FPS);
    if (idx >= 0 && idx < currentEnvelope.length) {
      return currentEnvelope[idx];
    }
    return 0;
  }
  const t = currentAudio.currentTime;
  return 0.35 + 0.3 * Math.abs(Math.sin(t * 10.5));
}

function getSharedAudioContext(): AudioContext | null {
  try {
    if (!sharedAudioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function triggerHaptic(kind: 'light' | 'medium' | 'success' = 'light'): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (kind === 'success') navigator.vibrate([12, 35, 18]);
      else if (kind === 'medium') navigator.vibrate(18);
      else navigator.vibrate(8);
    }
  } catch {
    // ignore unsupported browsers
  }
}

// Call on first user touch/click so iPhone Safari unlocks audio playback for spoken alerts
export function unlockIOSAudio(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore
  }
}

export function stopJarvisSpeech(): void {
  nativeSpeechActive = false;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = null;
  }
  currentEnvelope = null;
  if (currentFinishResolve) {
    const r = currentFinishResolve;
    currentFinishResolve = null;
    r();
  }
}

export function playAlertChime(kind: 'order' | 'screener' | 'reminder' = 'order'): void {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes =
      kind === 'order'
        ? [587.33, 880, 1174.66]
        : kind === 'screener'
          ? [523.25, 659.25]
          : [659.25, 783.99];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.35);
    });
  } catch {
    // Ignore autoplay blocks
  }
}

export async function playBase64AudioWithEnvelope(
  audioBase64: string,
  mime = 'audio/wav',
  speakingRate = 1.0
): Promise<void> {
  stopJarvisSpeech();
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const audio = new Audio(blobUrl);
  audio.setAttribute('playsinline', 'true');
  audio.playbackRate = Math.min(1.4, Math.max(0.75, Number(speakingRate) || 1.0));
  currentAudio = audio;
  currentBlobUrl = blobUrl;
  currentEnvelope = buildWavEnvelope(bytes);

  await new Promise<void>((resolve, reject) => {
    currentFinishResolve = resolve;
    const cleanup = () => {
      if (currentAudio === audio) {
        currentAudio = null;
        currentEnvelope = null;
      }
      if (currentBlobUrl === blobUrl) {
        URL.revokeObjectURL(blobUrl);
        currentBlobUrl = null;
      }
      if (currentFinishResolve === resolve) currentFinishResolve = null;
    };
    audio.onended = () => {
      cleanup();
      resolve();
    };
    audio.onerror = () => {
      cleanup();
      resolve();
    };
    audio.play().catch((err) => {
      cleanup();
      reject(err);
    });
  });
}

/** Native iOS/macOS British English SpeechSynthesis (prioritizes refined London male baritone voices like Arthur/Daniel/Oliver for J.A.R.V.I.S. cadence) */
export async function speakWithNativeBritishVoice(text: string, speakingRate = 1.0): Promise<void> {
  if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  stopJarvisSpeech();

  let voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    await new Promise<void>((r) => {
      const done = () => {
        window.speechSynthesis.onvoiceschanged = null;
        r();
      };
      window.speechSynthesis.onvoiceschanged = done;
      window.setTimeout(done, 250);
    });
    voices = window.speechSynthesis.getVoices();
  }

  const pickJarvisVoice = (list: SpeechSynthesisVoice[]) => {
    const score = (v: SpeechSynthesisVoice) => {
      const name = v.name.toLowerCase();
      const lang = v.lang.toLowerCase();
      let s = 0;
      if (lang === 'en-gb' || lang === 'en_gb') s += 10;
      else if (lang.startsWith('en')) s += 2;
      if (/arthur|daniel|oliver|malcolm|george|google uk english male|ryan|alfie|james/.test(name)) s += 12;
      if (/enhanced|premium|siri|natural/.test(name)) s += 5;
      if (/male/.test(name)) s += 4;
      if (/female|martha|serena|kate|stephanie|fiona|moira|samantha|victoria|karen/.test(name)) s -= 15;
      return s;
    };
    const sorted = [...list].sort((a, b) => score(b) - score(a));
    return sorted[0] && score(sorted[0]) > 5 ? sorted[0] : undefined;
  };

  await new Promise<void>((resolve) => {
    currentFinishResolve = resolve;
    const utter = new SpeechSynthesisUtterance(text.trim().slice(0, 600));
    utter.lang = 'en-GB';
    utter.rate = Math.min(1.25, Math.max(0.82, (Number(speakingRate) || 1.0) * 0.96));
    utter.pitch = 0.91;

    const jarvisVoice = pickJarvisVoice(voices);
    if (jarvisVoice) utter.voice = jarvisVoice;

    utter.onstart = () => {
      nativeSpeechActive = true;
      nativeSpeechStartedAt = performance.now();
    };
    const finish = () => {
      nativeSpeechActive = false;
      if (currentFinishResolve === resolve) currentFinishResolve = null;
      resolve();
    };
    utter.onend = finish;
    utter.onerror = finish;

    nativeSpeechActive = true;
    nativeSpeechStartedAt = performance.now();
    window.speechSynthesis.speak(utter);
  });
}

export async function speakAsJarvis(text: string, voice?: string, speakingRate = 1.0): Promise<void> {
  if (!text.trim()) return;
  stopJarvisSpeech();
  const res = await fetch('/api/voice/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice }),
  });
  if (!res.ok) {
    await speakWithNativeBritishVoice(text, speakingRate);
    return;
  }
  const data = (await res.json()) as { audioBase64: string; mimeType?: string };
  await playBase64AudioWithEnvelope(data.audioBase64, data.mimeType || 'audio/wav', speakingRate);
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return await Notification.requestPermission();
}

export function showBrowserNotification(title: string, body: string): void {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // ignore sandbox notification errors
    }
  }
}
