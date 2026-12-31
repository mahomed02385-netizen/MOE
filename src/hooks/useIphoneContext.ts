import { useCallback, useEffect, useRef, useState } from 'react';
import type { IphoneLiveContext } from '../types';

interface UseIphoneContextOptions {
  onForegroundResume?: () => void;
  minResumeIntervalMs?: number;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function readNetworkType(): string | undefined {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; type?: string };
  };
  return nav.connection?.effectiveType || nav.connection?.type || undefined;
}

export function useIphoneContext(options: UseIphoneContextOptions = {}) {
  const { onForegroundResume, minResumeIntervalMs = 60_000 } = options;
  const onResumeRef = useRef(onForegroundResume);
  onResumeRef.current = onForegroundResume;
  const lastSyncRef = useRef<number>(0);

  const [context, setContext] = useState<IphoneLiveContext>(() => ({
    isInstalledPwa: detectStandalone(),
    isIOS: detectIOS(),
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    networkType: typeof navigator !== 'undefined' ? readNetworkType() : undefined,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local',
  }));

  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const markSyncedNow = useCallback(() => {
    const now = Date.now();
    lastSyncRef.current = now;
    setContext((prev) => ({
      ...prev,
      lastForegroundSyncAt: new Date(now).toISOString(),
    }));
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setContext((prev) => ({ ...prev, isOnline: true, networkType: readNetworkType() }));
    };
    const handleOffline = () => {
      setContext((prev) => ({ ...prev, isOnline: false, networkType: undefined }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayMode = () => {
      setContext((prev) => ({ ...prev, isInstalledPwa: detectStandalone() }));
    };
    mediaQuery?.addEventListener?.('change', handleDisplayMode);

    // Optional Battery API (supported on Android/Chrome; Safari omits gracefully)
    let batteryRef: any = null;
    const updateBattery = () => {
      if (!batteryRef) return;
      setContext((prev) => ({
        ...prev,
        batteryLevel: typeof batteryRef.level === 'number' ? batteryRef.level : undefined,
        batteryCharging: typeof batteryRef.charging === 'boolean' ? batteryRef.charging : undefined,
      }));
    };
    const navAny = navigator as Navigator & { getBattery?: () => Promise<any> };
    if (typeof navAny.getBattery === 'function') {
      navAny
        .getBattery()
        .then((bat) => {
          batteryRef = bat;
          updateBattery();
          bat.addEventListener?.('levelchange', updateBattery);
          bat.addEventListener?.('chargingchange', updateBattery);
        })
        .catch(() => {
          // Ignore unsupported environments
        });
    }

    // Automatic foreground sync whenever the user switches back to the installed iPhone app
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      setContext((prev) => ({
        ...prev,
        isInstalledPwa: detectStandalone(),
        isOnline: navigator.onLine,
        networkType: readNetworkType(),
      }));
      const now = Date.now();
      if (now - lastSyncRef.current >= minResumeIntervalMs) {
        lastSyncRef.current = now;
        setContext((prev) => ({ ...prev, lastForegroundSyncAt: new Date(now).toISOString() }));
        onResumeRef.current?.();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      mediaQuery?.removeEventListener?.('change', handleDisplayMode);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (batteryRef) {
        batteryRef.removeEventListener?.('levelchange', updateBattery);
        batteryRef.removeEventListener?.('chargingchange', updateBattery);
      }
    };
  }, [minResumeIntervalMs]);

  const requestLocation = useCallback(async (): Promise<{ ok: boolean; label?: string; error?: string }> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'Geolocation is not supported on this device.';
      setLocationError(msg);
      return { ok: false, error: msg };
    }
    setLocationLoading(true);
    setLocationError(null);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(4));
          const lng = Number(pos.coords.longitude.toFixed(4));
          const label = `${lat}°, ${lng}° (±${Math.round(pos.coords.accuracy)}m)`;
          setContext((prev) => ({
            ...prev,
            latitude: lat,
            longitude: lng,
            locationLabel: label,
          }));
          setLocationLoading(false);
          resolve({ ok: true, label });
        },
        (err) => {
          const msg =
            err.code === 1
              ? 'Location permission was declined. Enable Location for Safari/MOE in iPhone Settings to share GPS context.'
              : 'Could not read current GPS coordinates.';
          setLocationError(msg);
          setLocationLoading(false);
          resolve({ ok: false, error: msg });
        },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 }
      );
    });
  }, []);

  return {
    iphoneContext: context,
    locationLoading,
    locationError,
    requestLocation,
    markSyncedNow,
  };
}
