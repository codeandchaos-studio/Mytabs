// Background service worker: captures browser notifications raised inside Chrome
// or Microsoft Edge tabs so missed banners stay available on the New Tab page.
const NOTIF_KEY = 'mytabs:notifications';
const LEGACY_SEEN_KEY = 'mytabs:notifSeenGoogle';
const LEGACY_ALARM_NAME = 'mytabs:pollGoogle';
const MAX_NOTIFS = 50;

function detectBrowser() {
  const ua = globalThis.navigator?.userAgent || '';
  return /\bEdg\//.test(ua) ? 'Microsoft Edge' : 'Google Chrome';
}

async function getNotifSettings() {
  const got = await chrome.storage.local.get('state');
  const s = got.state?.settings || {};
  return {
    notificationsOn: s.notificationsOn !== false,
    notifWebOn: s.notifWebOn !== false,
  };
}

export async function normalizeCapturedNotification(payload, browser = detectBrowser()) {
  const title = String(payload?.title || '').trim();
  if (!title) return null;

  let host = '';
  try {
    host = new URL(payload.origin || payload.url || '').hostname.replace(/^www\./, '');
  } catch {
    host = '';
  }

  const icon = /^https?:/i.test(payload?.icon || '')
    ? payload.icon
    : (host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : '');

  const isGoogle = /(^|\.)(google\.com|gmail\.com|youtube\.com)$/i.test(host);
  return {
    id: `w:${host}:${payload?.tag || title}:${Math.floor((payload?.time || Date.now()) / 5000)}`,
    kind: isGoogle ? 'google' : 'web',
    source: host || browser,
    browser,
    title,
    body: String(payload?.body || '').trim(),
    url: /^https?:/i.test(payload?.url || '') ? payload.url : '',
    icon,
    time: Number(payload?.time) || Date.now(),
    unread: true,
  };
}

async function appendNotifications(incoming) {
  if (!incoming.length) return [];
  const got = await chrome.storage.local.get(NOTIF_KEY);
  const existing = Array.isArray(got[NOTIF_KEY]) ? got[NOTIF_KEY] : [];
  const merged = [...existing];

  for (const item of incoming) {
    const dup = merged.find((x) =>
      x.id === item.id ||
      (x.source === item.source && x.title === item.title && Math.abs((x.time || 0) - (item.time || 0)) < 15000)
    );
    if (!dup) merged.unshift(item);
  }

  merged.sort((a, b) => (b.time || 0) - (a.time || 0));
  const trimmed = merged.slice(0, MAX_NOTIFS);
  await chrome.storage.local.set({ [NOTIF_KEY]: trimmed });
  return trimmed;
}

async function handleWebNotification(payload) {
  const cfg = await getNotifSettings();
  if (!cfg.notificationsOn || !cfg.notifWebOn) return;
  const item = await normalizeCapturedNotification(payload);
  if (item) await appendNotifications([item]);
}

function clearLegacyPolling() {
  if (chrome.alarms?.clear) chrome.alarms.clear(LEGACY_ALARM_NAME).catch(() => {});
  if (chrome.storage?.local?.remove) chrome.storage.local.remove(LEGACY_SEEN_KEY).catch(() => {});
}

if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
  chrome.runtime.onInstalled.addListener(() => clearLegacyPolling());
  chrome.runtime.onStartup?.addListener(() => clearLegacyPolling());

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'mytabs:webNotif') {
      handleWebNotification(msg.payload).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
      return true;
    }
    return false;
  });

  clearLegacyPolling();
}
