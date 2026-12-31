let currentAudio: HTMLAudioElement | null = null;
let currentBlobUrl: string | null = null;
let currentFinishResolve: (() => void) | null = null;
let sharedAudioCtx: AudioContext | null = null;
let currentEnvelope: Float32Array | null = null;
const ENVELOPE_FPS = 60;

function buildWavEnvelope(bytes: Uint8Array): Float32Array | null {
  try {
    if (bytes.byteLength < 44) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Verify RIFF/WAVE header; if MP3 or other encoded format, return null for fallback modulation
    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (riff !== 'RIFF') return null;

    const channels = Math.max(1, view.getUint16(22, true));
    const sampleRate = view.getUint32(24, true) || 24000;
    const bitsPerSample = view.getUint16(34, true) || 16;

    // Locate "data" subchunk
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
  if (!currentAudio || currentAudio.paused || currentAudio.ended) return 0;
  if (currentEnvelope && currentEnvelope.length > 0) {
    const idx = Math.floor(currentAudio.currentTime * ENVELOPE_FPS);
    if (idx >= 0 && idx < currentEnvelope.length) {
      return currentEnvelope[idx];
    }
    return 0;
  }
  // Fallback cadence if audio format is non-WAV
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

export async function speakAsJarvis(text: string, voice?: string, speakingRate = 1.0): Promise<void> {
  if (!text.trim()) return;
  stopJarvisSpeech();
  const res = await fetch('/api/voice/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to generate MOE speech.');
  }
  const data = (await res.json()) as { audioBase64: string; mimeType?: string };
  const mime = data.mimeType || 'audio/wav';

  // Convert base64 WAV to Blob URL for reliable iPhone Safari playback
  const binary = atob(data.audioBase64);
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
