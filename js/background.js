// Background service worker: polls signed-in Google account alerts and stores
// browser notifications raised inside Chrome or Microsoft Edge for New Tab review.
const NOTIF_KEY = 'mytabs:notifications';
const SEEN_KEY = 'mytabs:notifSeenGoogle';
const ALARM_NAME = 'mytabs:pollGoogle';
const MAX_NOTIFS = 50;
const MAX_SEEN_IDS = 300;
const MAX_SLOTS = 10;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const toastUrls = new Map();

function detectBrowser() {
  const ua = globalThis.navigator?.userAgent || '';
  return /\bEdg\//.test(ua) ? 'Microsoft Edge' : 'Google Chrome';
}

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d) || 32))
    .replace(/<[^>]*>/g, '')
    .trim();
}

export function parseAtomFeed(xml, slotIndex = 0) {
  const titleMatch = xml.match(/<title>([\s\S]*?)<\/title>/i);
  const email = ((titleMatch?.[1] || '').match(EMAIL_RE) || xml.match(EMAIL_RE) || [])[0];
  if (!email) return null;

  const entries = [];
  const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
  let m;
  while ((m = entryRe.exec(xml)) !== null && entries.length < 10) {
    const block = m[1];
    const id = decodeXml((block.match(/<id>([\s\S]*?)<\/id>/i) || [])[1]);
    const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]) || '(No subject)';
    const summary = decodeXml((block.match(/<summary>([\s\S]*?)<\/summary>/i) || [])[1]);
    const authorName = decodeXml((block.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i) || [])[1]);
    const authorEmail = decodeXml((block.match(/<author>[\s\S]*?<email>([\s\S]*?)<\/email>[\s\S]*?<\/author>/i) || [])[1]);
    const issued = decodeXml((block.match(/<issued>([\s\S]*?)<\/issued>/i) || [])[1]);
    const hrefRaw = (block.match(/<link[^>]+href=["']([^"']+)["']/i) || [])[1] || '';
    const link = decodeXml(hrefRaw) || `https://mail.google.com/mail/u/${slotIndex}/#inbox`;
    if (!id) continue;
    entries.push({
      id,
      title,
      summary,
      sender: authorName || authorEmail || 'Google',
      time: Date.parse(issued) || Date.now(),
      link,
    });
  }
  return { index: slotIndex, email, entries };
}

async function getNotifSettings() {
  const got = await chrome.storage.local.get('state');
  const s = got.state?.settings || {};
  return {
    notificationsOn: s.notificationsOn !== false,
    notifWebOn: s.notifWebOn !== false,
    notifGoogleOn: s.notifGoogleOn !== false,
    notifDesktopToast: s.notifDesktopToast !== false,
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

function showWindowsNotification(item) {
  if (!chrome.notifications?.create) return;
  const notifId = `mytabs_${item.id}_${Date.now()}`;
  if (item.url) toastUrls.set(notifId, { url: item.url, itemId: item.id });
  chrome.notifications.create(notifId, {
    type: 'basic',
    iconUrl: 'assets/icon128.png',
    title: item.title || 'MyTabs Notification',
    message: item.body || item.source || 'Open Chrome or Edge to view details',
    contextMessage: `${item.source || detectBrowser()} · MyTabs`,
  }).catch(() => {});
}

async function fetchSlotAtom(u) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://mail.google.com/mail/u/${u}/feed/atom`, {
      credentials: 'include',
      redirect: 'manual',
      cache: 'no-store',
      signal: ctrl.signal,
    });
    if (res.type === 'opaqueredirect' || !res.ok) return null;
    const xml = await res.text();
    return parseAtomFeed(xml, u);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function pollGoogleNotifications() {
  const cfg = await getNotifSettings();
  if (!cfg.notificationsOn || !cfg.notifGoogleOn) return 0;

  const feeds = [];
  const seenEmails = new Set();
  for (let u = 0; u < MAX_SLOTS; u++) {
    const slot = await fetchSlotAtom(u);
    if (!slot || seenEmails.has(slot.email.toLowerCase())) break;
    seenEmails.add(slot.email.toLowerCase());
    feeds.push(slot);
  }
  if (!feeds.length) return 0;

  const got = await chrome.storage.local.get(SEEN_KEY);
  const seenState = got[SEEN_KEY] && typeof got[SEEN_KEY] === 'object'
    ? got[SEEN_KEY]
    : { initialized: false, ids: [] };
  const seenSet = new Set(Array.isArray(seenState.ids) ? seenState.ids : []);
  const browser = detectBrowser();
  const newItems = [];

  for (const feed of feeds) {
    for (const entry of feed.entries) {
      const uid = `g:${feed.email.toLowerCase()}:${entry.id}`;
      if (seenSet.has(uid)) continue;
      seenSet.add(uid);
      newItems.push({
        id: uid,
        kind: 'google',
        source: `Google (${feed.email})`,
        accountEmail: feed.email,
        accountIndex: feed.index,
        browser,
        title: `${entry.sender}: ${entry.title}`,
        body: entry.summary || `New unread message for ${feed.email}`,
        url: entry.link,
        icon: 'https://www.google.com/s2/favicons?domain=mail.google.com&sz=64',
        time: entry.time,
        unread: true,
      });
    }
  }

  const nextIds = [...seenSet].slice(-MAX_SEEN_IDS);
  if (!seenState.initialized) {
    // First sync: silently show up to 5 recent unread alerts inside MyTabs without spamming OS popups.
    const recentCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const seedRecent = newItems
      .filter((x) => x.time >= recentCutoff)
      .sort((a, b) => b.time - a.time)
      .slice(0, 5);
    await chrome.storage.local.set({ [SEEN_KEY]: { initialized: true, ids: nextIds } });
    if (seedRecent.length) await appendNotifications(seedRecent);
    return seedRecent.length;
  }

  await chrome.storage.local.set({ [SEEN_KEY]: { initialized: true, ids: nextIds } });
  if (newItems.length) {
    await appendNotifications(newItems);
    if (cfg.notifDesktopToast) {
      for (const item of newItems.slice(0, 3)) showWindowsNotification(item);
    }
  }
  return newItems.length;
}

async function handleWebNotification(payload) {
  const cfg = await getNotifSettings();
  if (!cfg.notificationsOn || !cfg.notifWebOn) return;
  const title = String(payload?.title || '').trim();
  if (!title) return;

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
  await appendNotifications([{
    id: `w:${host}:${payload?.tag || title}:${Math.floor((payload?.time || Date.now()) / 5000)}`,
    kind: isGoogle ? 'google' : 'web',
    source: host || detectBrowser(),
    browser: detectBrowser(),
    title,
    body: String(payload?.body || '').trim(),
    url: /^https?:/i.test(payload?.url || '') ? payload.url : '',
    icon,
    time: Number(payload?.time) || Date.now(),
    unread: true,
  }]);
}

function ensureAlarm() {
  if (!chrome.alarms?.create) return;
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 3 });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
  chrome.runtime.onInstalled.addListener(() => {
    ensureAlarm();
    pollGoogleNotifications().catch(() => {});
  });

  chrome.runtime.onStartup?.addListener(() => {
    ensureAlarm();
    pollGoogleNotifications().catch(() => {});
  });

  chrome.alarms?.onAlarm?.addListener((alarm) => {
    if (alarm?.name === ALARM_NAME) pollGoogleNotifications().catch(() => {});
  });

  chrome.notifications?.onClicked?.addListener(async (notifId) => {
    const meta = toastUrls.get(notifId);
    chrome.notifications.clear(notifId).catch(() => {});
    if (!meta) return;
    toastUrls.delete(notifId);
    if (meta.itemId) {
      const got = await chrome.storage.local.get(NOTIF_KEY);
      if (Array.isArray(got[NOTIF_KEY])) {
        const next = got[NOTIF_KEY].map((x) => (x.id === meta.itemId ? { ...x, unread: false } : x));
        await chrome.storage.local.set({ [NOTIF_KEY]: next });
      }
    }
    if (meta.url) chrome.tabs.create({ url: meta.url }).catch(() => {});
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'mytabs:webNotif') {
      handleWebNotification(msg.payload).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (msg.type === 'mytabs:refreshGoogleNotifs') {
      pollGoogleNotifications().then((count) => sendResponse({ ok: true, count })).catch(() => sendResponse({ ok: false, count: 0 }));
      return true;
    }
    if (msg.type === 'mytabs:testNotif') {
      const browser = detectBrowser();
      const item = {
        id: `test:${Date.now()}`,
        kind: 'browser',
        source: browser,
        browser,
        title: 'MyTabs Notifications Active',
        body: `Your missed ${browser} and Google alerts appear here with a red dot.`,
        url: '',
        icon: 'assets/icon48.png',
        time: Date.now(),
        unread: true,
      };
      appendNotifications([item])
        .then(() => {
          showWindowsNotification(item);
          sendResponse({ ok: true });
        })
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    return false;
  });

  ensureAlarm();
}
