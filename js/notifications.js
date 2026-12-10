// Notifications Center: displays missed Chrome-only / Edge-only web notifications
// and signed-in Google account alerts with a clean red dot indicator (no counters).
import * as store from './store.js';

const NOTIF_KEY = 'mytabs:notifications';
const ICON_X = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_BELL = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M6.8 9.8a5.2 5.2 0 0 1 10.4 0c0 4.6 1.8 6.1 1.8 6.1H5s1.8-1.5 1.8-6.1Z"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M10 19a2 2 0 0 0 4 0"/></svg>';

function currentBrowserName() {
  const ua = globalThis.navigator?.userAgent || '';
  return /\bEdg\//.test(ua) ? 'Microsoft Edge' : 'Chrome';
}

function relativeTime(ts) {
  const diff = Math.max(0, Date.now() - (Number(ts) || Date.now()));
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export function initNotifications({ getSettings, onOpenPopover, onOpenSettings }) {
  const btn = document.getElementById('notifBtn');
  const dot = document.getElementById('notifDot');
  const pop = document.getElementById('notifPop');
  if (!btn || !pop) return {};

  const browserLabel = currentBrowserName();
  let items = [];

  async function load() {
    const got = await store.get(NOTIF_KEY);
    items = Array.isArray(got[NOTIF_KEY]) ? got[NOTIF_KEY] : [];
    renderIndicator();
    if (!pop.hidden) renderPopover();
  }

  async function saveItems(next) {
    items = next;
    await store.set({ [NOTIF_KEY]: items });
    renderIndicator();
    if (!pop.hidden) renderPopover();
  }

  function renderIndicator() {
    const enabled = getSettings().notificationsOn !== false;
    const hasUnread = enabled && items.some((x) => x.unread);
    if (dot) dot.hidden = !hasUnread;
    btn.classList.toggle('has-unread', hasUnread);
    btn.title = hasUnread ? 'Notifications (unread)' : 'Notifications';
    btn.setAttribute('aria-label', hasUnread ? 'Notifications, unread items' : 'Notifications');
  }

  function makeIconNode(item) {
    const wrap = document.createElement('span');
    wrap.className = 'nf-ico';
    const fallback = () => Object.assign(document.createElement('span'), {
      className: 'nf-ico-letter',
      textContent: (item.source || browserLabel)[0].toUpperCase(),
    });
    if (item.icon) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = item.icon;
      img.addEventListener('error', () => img.replaceWith(fallback()));
      wrap.append(img);
    } else {
      wrap.append(fallback());
    }
    return wrap;
  }

  function renderPopover() {
    const st = getSettings();
    const hideBody = !!st.notifHidePreview;
    const hasUnread = items.some((x) => x.unread);

    pop.innerHTML = `
      <div class="ep-head">
        <div class="ep-title-wrap">
          <span class="ep-title">Notifications</span>
          <span class="ep-sub">${browserLabel} &amp; Google alerts</span>
        </div>
        <div class="nf-head-acts">
          ${hasUnread ? '<button type="button" class="ep-pill-btn" id="nfReadAllBtn">Read all</button>' : ''}
          ${items.length ? '<button type="button" class="ep-pill-btn" id="nfClearBtn">Clear</button>' : ''}
        </div>
      </div>
      <div class="nf-list" role="list"></div>
      <div class="ep-foot">
        <span class="ep-foot-note">Only ${browserLabel} notifications</span>
        <div class="nf-foot-links">
          <button type="button" class="ep-link-btn" id="nfRefreshBtn">Refresh</button>
          <button type="button" class="ep-link-btn" id="nfSettingsBtn">Settings</button>
        </div>
      </div>
    `;

    const list = pop.querySelector('.nf-list');
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'nf-empty';
      empty.innerHTML = `<span class="nf-empty-ico">${ICON_BELL}</span><b>All caught up</b><span>Google alerts and ${browserLabel} notifications you receive will show here if you miss the Windows banner.</span>`;
      list.append(empty);
    } else {
      for (const item of items) {
        const row = document.createElement('div');
        row.className = 'nf-row' + (item.unread ? ' unread' : '');
        row.setAttribute('role', 'listitem');

        const main = document.createElement('button');
        main.type = 'button';
        main.className = 'nf-main';
        main.append(makeIconNode(item));

        const meta = document.createElement('span');
        meta.className = 'nf-meta';

        const top = document.createElement('span');
        top.className = 'nf-top';
        const src = document.createElement('span');
        src.className = 'nf-src';
        src.textContent = item.source || browserLabel;
        const when = document.createElement('span');
        when.className = 'nf-time';
        when.textContent = relativeTime(item.time);
        top.append(src, when);

        const title = document.createElement('span');
        title.className = 'nf-title';
        title.textContent = item.title || 'Notification';
        meta.append(top, title);

        if (!hideBody && item.body) {
          const body = document.createElement('span');
          body.className = 'nf-body';
          body.textContent = item.body;
          meta.append(body);
        }

        main.append(meta);
        if (item.unread) {
          const udot = document.createElement('span');
          udot.className = 'nf-unread-dot';
          udot.setAttribute('aria-hidden', 'true');
          main.append(udot);
        }

        main.addEventListener('click', async () => {
          if (item.unread) {
            await saveItems(items.map((x) => (x.id === item.id ? { ...x, unread: false } : x)));
          }
          if (item.url) window.open(item.url, '_blank', 'noopener');
        });

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'nf-dismiss';
        del.title = 'Remove notification';
        del.setAttribute('aria-label', 'Remove notification');
        del.innerHTML = ICON_X;
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          saveItems(items.filter((x) => x.id !== item.id));
        });

        row.append(main, del);
        list.append(row);
      }
    }

    pop.querySelector('#nfReadAllBtn')?.addEventListener('click', () => {
      saveItems(items.map((x) => ({ ...x, unread: false })));
    });
    pop.querySelector('#nfClearBtn')?.addEventListener('click', () => {
      saveItems([]);
    });
    pop.querySelector('#nfRefreshBtn')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      b.textContent = 'Checking...';
      await refreshFromBrowser();
      b.disabled = false;
      b.textContent = 'Refresh';
    });
    pop.querySelector('#nfSettingsBtn')?.addEventListener('click', () => {
      close();
      onOpenSettings?.('notifications');
    });
  }

  async function refreshFromBrowser() {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      await chrome.runtime.sendMessage({ type: 'mytabs:refreshGoogleNotifs' }).catch(() => {});
    }
    await load();
  }

  function setOpen(open) {
    pop.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) requestAnimationFrame(() => pop.classList.add('in'));
    else pop.classList.remove('in');
  }

  function close() {
    setOpen(false);
  }

  function syncVisibility() {
    const show = getSettings().notificationsOn !== false;
    btn.hidden = !show;
    if (!show) close();
    renderIndicator();
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = pop.hidden;
    onOpenPopover?.('notifications');
    if (next) {
      renderPopover();
      setOpen(true);
    } else {
      close();
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (pop.contains(e.target) || btn.contains(e.target)) return;
    close();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && getSettings().notificationsOn !== false) refreshFromBrowser();
  });

  store.onChange((changes) => {
    if (changes[NOTIF_KEY]) load();
  });

  load();
  refreshFromBrowser();

  return {
    close,
    syncVisibility,
    refresh: load,
  };
}
