/* eslint-disable no-restricted-globals */
// M.O.E. Installed PWA Background Service Worker Extension
// Handles Periodic Background Sync, Background Sync, Push Notifications,
// Scheduled Reminder Checks, App Icon Badging, and Tap-to-Launch Deep Links.

const MOE_BG_CACHE = 'moe-bg-state-v1';
const MOE_BG_STATE_URL = '/__moe_bg_state__.json';

async function readBgState() {
  try {
    const cache = await caches.open(MOE_BG_CACHE);
    const res = await cache.match(MOE_BG_STATE_URL);
    if (!res) return { reminders: [], pendingCount: 0, honorific: 'sir', notifiedIds: [] };
    return await res.json();
  } catch {
    return { reminders: [], pendingCount: 0, honorific: 'sir', notifiedIds: [] };
  }
}

async function writeBgState(state) {
  try {
    const cache = await caches.open(MOE_BG_CACHE);
    await cache.put(
      MOE_BG_STATE_URL,
      new Response(JSON.stringify(state), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // ignore cache quota errors
  }
}

async function updateAppBadge(count) {
  try {
    if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
      if (count > 0) {
        await self.navigator.setAppBadge(count);
      } else if (typeof self.navigator.clearAppBadge === 'function') {
        await self.navigator.clearAppBadge();
      }
    }
  } catch {
    // Badge API unsupported in this context
  }
}

async function runBackgroundPulseCheck() {
  const state = await readBgState();
  const now = Date.now();
  const notified = new Set(state.notifiedIds || []);
  let changed = false;

  for (const rem of state.reminders || []) {
    if (!rem || rem.completed || !rem.dueAt || notified.has(rem.id)) continue;
    const dueMs = Date.parse(rem.dueAt);
    if (Number.isFinite(dueMs) && dueMs <= now) {
      notified.add(rem.id);
      changed = true;
      try {
        await self.registration.showNotification('M.O.E. Reminder', {
          body: `${rem.title} — Standing by, ${state.honorific || 'sir'}.`,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `moe-rem-${rem.id}`,
          renotify: true,
          data: { url: '/?action=voice' },
        });
      } catch {
        // Notification permission not granted
      }
    }
  }

  if (changed) {
    state.notifiedIds = Array.from(notified).slice(-100);
    await writeBgState(state);
  }

  await updateAppBadge(Number(state.pendingCount || 0));

  // Notify any open client windows so they refresh immediately
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    client.postMessage({ type: 'MOE_BG_PULSE_COMPLETED', at: new Date(now).toISOString() });
  }
}

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'MOE_SYNC_BG_STATE') {
    event.waitUntil(
      (async () => {
        const prev = await readBgState();
        const next = {
          reminders: Array.isArray(msg.reminders) ? msg.reminders.slice(0, 60) : prev.reminders,
          pendingCount: typeof msg.pendingCount === 'number' ? msg.pendingCount : prev.pendingCount,
          honorific: typeof msg.honorific === 'string' ? msg.honorific : prev.honorific,
          notifiedIds: prev.notifiedIds || [],
          updatedAt: new Date().toISOString(),
        };
        await writeBgState(next);
        await updateAppBadge(next.pendingCount);
      })()
    );
  } else if (msg.type === 'MOE_RUN_BG_PULSE') {
    event.waitUntil(runBackgroundPulseCheck());
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'moe-background-pulse') {
    event.waitUntil(runBackgroundPulseCheck());
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'moe-background-sync') {
    event.waitUntil(runBackgroundPulseCheck());
  }
});

self.addEventListener('push', (event) => {
  let payload = { title: 'M.O.E.', body: 'New executive update ready.', url: '/?action=voice' };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      data: { url: payload.url || '/?action=voice' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/?action=voice';
  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client && targetUrl) {
            try {
              await client.navigate(targetUrl);
            } catch {
              // ignore cross-origin navigate errors
            }
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
