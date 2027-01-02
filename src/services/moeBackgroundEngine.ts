import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocalWorkspaceState } from '../types';

const BG_MODE_PREF_KEY = 'moe_bg_runtime_enabled_v1';
const BG_EVENT = 'moe-bg-runtime-changed';

export interface MoeBackgroundStatus {
  isInstalled: boolean;
  backgroundEnabled: boolean;
  serviceWorkerReady: boolean;
  periodicSyncActive: boolean;
  wakeLockActive: boolean;
  mediaAnchorActive: boolean;
  notificationsPermission: NotificationPermission | 'unsupported';
  lastHeartbeatAt: string | null;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function readBackgroundModeEnabled(): boolean {
  try {
    const raw = localStorage.getItem(BG_MODE_PREF_KEY);
    // Auto-enable once installed as a standalone PWA unless the user explicitly turned it off
    if (raw === null) return detectStandalone();
    return raw === '1';
  } catch {
    return detectStandalone();
  }
}

export function setBackgroundModeEnabledGlobal(enabled: boolean) {
  try {
    localStorage.setItem(BG_MODE_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(BG_EVENT));
}

// Create a tiny in-memory silent WAV data URI for iOS/Android MediaSession lock-screen anchor
function createSilentWavDataUrl(): string {
  // 1-second 8kHz 8-bit PCM silent WAV (pure silence = 0x80)
  const sampleRate = 8000;
  const numSamples = sampleRate;
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);
  for (let i = 0; i < numSamples; i++) view.setUint8(44 + i, 128);
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

let silentWavUrlCache: string | null = null;
function getSilentWavUrl(): string {
  if (!silentWavUrlCache) silentWavUrlCache = createSilentWavDataUrl();
  return silentWavUrlCache;
}

export async function postStateToServiceWorker(workspace: LocalWorkspaceState): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const worker = reg.active || navigator.serviceWorker.controller;
    if (!worker) return false;

    const newOrders = workspace.orders.filter((o) => o.status === 'new').length;
    const openHighTasks = workspace.reminders.filter((r) => !r.completed && r.priority === 'high').length;
    const pendingScreens = workspace.screened.filter(
      (s) => s.status === 'awaiting_identity' || s.status === 'screened_ready'
    ).length;

    worker.postMessage({
      type: 'MOE_SYNC_BG_STATE',
      honorific: workspace.settings.honorific || 'sir',
      pendingCount: newOrders + openHighTasks + pendingScreens,
      reminders: workspace.reminders
        .filter((r) => !r.completed && r.dueAt)
        .map((r) => ({ id: r.id, title: r.title, dueAt: r.dueAt, completed: r.completed })),
    });
    return true;
  } catch {
    return false;
  }
}

export async function registerBackgroundPeriodicSync(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void> };
      sync?: { register: (tag: string) => Promise<void> };
    };
    let ok = false;
    if (reg.periodicSync) {
      try {
        await reg.periodicSync.register('moe-background-pulse', {
          minInterval: 15 * 60 * 1000, // 15 minutes
        });
        ok = true;
      } catch {
        // Requires installed PWA + permission grant on Chromium
      }
    }
    if (reg.sync) {
      try {
        await reg.sync.register('moe-background-sync');
        ok = true;
      } catch {
        // Ignore if sync is restricted
      }
    }
    return ok;
  } catch {
    return false;
  }
}

/**
 * Installed PWA Background Runtime Engine:
 * - Auto-activates once M.O.E. is installed to Home Screen (standalone mode)
 * - Syncs due reminders & pending order badge counts to the Service Worker
 * - Registers Periodic Background Sync & Background Sync
 * - Maintains Screen Wake Lock + optional Silent MediaSession Lock-Screen Keep-Alive Anchor
 * - Supports native Notifications so M.O.E. alerts you even when backgrounded
 */
export function useMoeBackgroundRuntime(workspace: LocalWorkspaceState, attachEngine = true) {
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [backgroundEnabled, setBackgroundEnabled] = useState<boolean>(() => readBackgroundModeEnabled());
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [periodicSyncActive, setPeriodicSyncActive] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [mediaAnchorActive, setMediaAnchorActive] = useState(false);
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<string | null>(null);
  const [notificationsPermission, setNotificationsPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const audioAnchorRef = useRef<HTMLAudioElement | null>(null);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  // Sync preference changes across components & detect appinstalled
  useEffect(() => {
    const syncPref = () => {
      setIsInstalled(detectStandalone());
      setBackgroundEnabled(readBackgroundModeEnabled());
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setBackgroundModeEnabledGlobal(true);
    };
    window.addEventListener(BG_EVENT, syncPref);
    window.addEventListener('appinstalled', onInstalled);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', syncPref);

    return () => {
      window.removeEventListener(BG_EVENT, syncPref);
      window.removeEventListener('appinstalled', onInstalled);
      mq?.removeEventListener?.('change', syncPref);
    };
  }, []);

  // Keep Service Worker & Home Screen App Badge synced whenever workspace changes
  useEffect(() => {
    if (!attachEngine) return;
    const pendingCount =
      workspace.orders.filter((o) => o.status === 'new').length +
      workspace.reminders.filter((r) => !r.completed && r.priority === 'high').length +
      workspace.screened.filter(
        (s) => s.status === 'awaiting_identity' || s.status === 'screened_ready'
      ).length;

    const navBadge = navigator as Navigator & {
      setAppBadge?: (n: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (backgroundEnabled) {
      if (pendingCount > 0 && typeof navBadge.setAppBadge === 'function') {
        navBadge.setAppBadge(pendingCount).catch(() => {});
      } else if (pendingCount === 0 && typeof navBadge.clearAppBadge === 'function') {
        navBadge.clearAppBadge().catch(() => {});
      }
    }

    void postStateToServiceWorker(workspace).then((ok) => {
      if (ok) setServiceWorkerReady(true);
    });
  }, [workspace, backgroundEnabled, attachEngine]);

  // Listen for Service Worker background pulse confirmations
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready
      .then(() => setServiceWorkerReady(true))
      .catch(() => {});

    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'MOE_BG_PULSE_COMPLETED') {
        setLastHeartbeatAt(ev.data.at || new Date().toISOString());
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  // Activate Background Persistence (Wake Lock + Periodic Sync + MediaSession Keep-Alive + Visibility Sync)
  useEffect(() => {
    if (!attachEngine) return;
    if (!backgroundEnabled) {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
        setWakeLockActive(false);
      }
      if (audioAnchorRef.current) {
        audioAnchorRef.current.pause();
        audioAnchorRef.current = null;
        setMediaAnchorActive(false);
      }
      return;
    }

    let cancelled = false;

    const acquireWakeLock = async () => {
      const navLock = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (!navLock.wakeLock || document.visibilityState !== 'visible') return;
      try {
        const sentinel = await navLock.wakeLock.request('screen');
        if (cancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
      } catch {
        setWakeLockActive(false);
      }
    };

    void acquireWakeLock();
    void registerBackgroundPeriodicSync().then((ok) => {
      if (!cancelled) setPeriodicSyncActive(ok);
    });

    // Silent MediaSession Anchor (helps iPhone/Android keep M.O.E. alive when backgrounded or screen-locked)
    const startMediaAnchor = async () => {
      try {
        if (!audioAnchorRef.current) {
          const audio = new Audio(getSilentWavUrl());
          audio.loop = true;
          audio.volume = 0.001;
          audio.setAttribute('playsinline', 'true');
          audioAnchorRef.current = audio;
        }
        await audioAnchorRef.current.play();
        if (!cancelled) {
          setMediaAnchorActive(true);
          if ('mediaSession' in navigator) {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: 'M.O.E. Executive Assistant',
              artist: 'Running in Background · Standing By',
              album: 'M.O.E. iOS Companion',
              artwork: [
                { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
                { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
              ],
            });
            navigator.mediaSession.playbackState = 'playing';
          }
        }
      } catch {
        // Requires a user gesture first; will auto-start on next tap
        if (!cancelled) setMediaAnchorActive(false);
      }
    };

    void startMediaAnchor();

    const onFirstTap = () => {
      if (!mediaAnchorActive && audioAnchorRef.current?.paused) {
        void startMediaAnchor();
      }
    };
    window.addEventListener('pointerdown', onFirstTap, { passive: true });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void postStateToServiceWorker(workspaceRef.current);
        void registerBackgroundPeriodicSync();
      } else {
        void acquireWakeLock();
        setLastHeartbeatAt(new Date().toISOString());
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Periodic in-app heartbeat to keep SW reminder checks fresh
    const heartbeat = window.setInterval(() => {
      void postStateToServiceWorker(workspaceRef.current);
      setLastHeartbeatAt(new Date().toISOString());
    }, 60_000);

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', onFirstTap);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(heartbeat);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      if (audioAnchorRef.current) {
        audioAnchorRef.current.pause();
        audioAnchorRef.current = null;
      }
    };
  }, [backgroundEnabled, mediaAnchorActive]);

  const toggleBackgroundMode = useCallback(async (enable?: boolean) => {
    const next = typeof enable === 'boolean' ? enable : !readBackgroundModeEnabled();
    setBackgroundModeEnabledGlobal(next);

    if (next && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        setNotificationsPermission(perm);
      } catch {
        // ignore permission error
      }
    }
    if (next) {
      await postStateToServiceWorker(workspaceRef.current);
      const syncOk = await registerBackgroundPeriodicSync();
      setPeriodicSyncActive(syncOk);
    }
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported' as const;
    try {
      const perm = await Notification.requestPermission();
      setNotificationsPermission(perm);
      return perm;
    } catch {
      return Notification.permission;
    }
  }, []);

  const status: MoeBackgroundStatus = {
    isInstalled,
    backgroundEnabled,
    serviceWorkerReady,
    periodicSyncActive,
    wakeLockActive,
    mediaAnchorActive,
    notificationsPermission,
    lastHeartbeatAt,
  };

  return {
    bgStatus: status,
    toggleBackgroundMode,
    requestNotificationPermission,
  };
}
