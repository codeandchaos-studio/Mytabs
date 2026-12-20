// Search bar: one box for your apps and Google search with local recent search suggestions.
// Focusing shows up to 4 recent Google searches above the bar; typing filters up to 4 matching
// recent searches alongside matching pinned apps.
import * as store from './store.js';

export const ENGINES = [
  { id: 'google', ph: 'Search Google or jump to an app', name: 'Google', host: 'google.com', url: (q) => `https://www.google.com/search?q=${q}` },
  { id: 'bing', ph: 'Search Bing or jump to an app', name: 'Bing', host: 'bing.com', url: (q) => `https://www.bing.com/search?q=${q}` },
];

const BING_MARK = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="#008373" d="M5 3v15.2l4.4 2.8 8.8-5.1v-4.2l-5.7-2.2 1.8 4.4-5.1 2.9V5.4z"/><path fill="#00A4EF" d="M9.2 16.8l9-5.1v4.2l-8.8 5.1z" opacity=".8"/></svg>';

const HISTORY_KEY = 'mytabs:searchHistory';
const HISTORY_REMOVED_KEY = 'mytabs:searchRemoved';
const HISTORY_CLEAN_V11_KEY = 'mytabs:searchCleanV11';
const MAX_HISTORY = 40;
const MAX_REMOVED = 80;
const MAX_SUGGESTIONS = 4;
const LEGACY_SEED_SET = new Set([
  'code and chaos',
  'chrome extension manifest v3',
  '4k landscape wallpapers',
  'github actions release workflow',
  'css backdrop filter glass',
]);

export function extractGoogleSearchQuery(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    if (!/^https?:$/i.test(u.protocol)) return '';
    if (!/(^|\.)google\.[a-z.]+$/i.test(u.hostname)) return '';
    if (!/^\/search/i.test(u.pathname)) return '';
    const q = (u.searchParams.get('q') || '').replace(/\s+/g, ' ').trim();
    if (!q || q.length > 160) return '';
    return q;
  } catch {
    return '';
  }
}

export function mergeRecentSearches({ localTerms = [], browserTerms = [], removedTerms = [], limit = MAX_HISTORY } = {}) {
  const blocked = new Set(removedTerms.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean));
  const seen = new Set();
  const merged = [];
  for (const raw of [...localTerms, ...browserTerms]) {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const low = clean.toLowerCase();
    if (blocked.has(low) || seen.has(low)) continue;
    seen.add(low);
    merged.push(clean);
    if (merged.length >= limit) break;
  }
  return merged;
}

const ICON = {
  search: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.5 4.5"/></g></svg>',
  history: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5"/><path d="M3.5 4.5v4h4"/><path d="M12 7.5v4.8l3.2 1.8"/></g></svg>',
  close: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>',
  chev: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7 10l5 5 5-5"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M5 12h13M13 6l6 6-6 6"/></svg>',
};

const GOOGLE_MARK = '<svg viewBox="0 0 48 48" width="15" height="15" aria-hidden="true"><path fill="#FFC107" d="M43.61 20.08H42V20H24v8h11.3A12 12 0 1 1 24 12c3.06 0 5.84 1.15 7.96 3.04l5.66-5.66A20 20 0 1 0 44 24c0-1.34-.14-2.65-.39-3.92z"/><path fill="#FF3D00" d="M6.31 14.69l6.57 4.82A12 12 0 0 1 24 12c3.06 0 5.84 1.15 7.96 3.04l5.66-5.66A19.9 19.9 0 0 0 24 4C16.32 4 9.66 8.34 6.31 14.69z"/><path fill="#4CAF50" d="M24 44c5.17 0 9.86-1.98 13.41-5.19l-6.19-5.24A12 12 0 0 1 12.72 28.05l-6.52 5.03A19.96 19.96 0 0 0 24 44z"/><path fill="#1976D2" d="M43.61 20.08H42V20H24v8h11.3a12.04 12.04 0 0 1-4.09 5.57l6.19 5.24C40.97 35.4 44 30.2 44 24c0-1.34-.14-2.65-.39-3.92z"/></svg>';

/** How well an app matches what's typed (0 = no match). */
function score(app, q) {
  const n = app.name.toLowerCase();
  if (!q) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 90 - (n.length - q.length) * 0.1;
  const words = n.split(/[\s\-_.]+/);
  if (words.some((w) => w.startsWith(q))) return 80;
  let host = '';
  try { host = new URL(app.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
  if (host.startsWith(q)) return 72;
  if (n.includes(q)) return 60;
  if (words.map((w) => w[0]).join('').startsWith(q)) return 55;
  let i = 0;
  for (const ch of n) if (ch === q[i]) i++;
  return i === q.length ? 30 : 0;
}

export function createSearch({ root, getApps, iconFor, getEngine, setEngine, getEdition = () => 'chrome', getOptions = () => ({}) }) {
  const availableEngines = () => (getEdition() === 'edge' ? [ENGINES[1], ENGINES[0]] : [ENGINES[0]]);
  root.innerHTML = `
    <div class="sr-results" id="srResults" aria-live="polite">
      <div class="sr-history-wrap" id="srHistoryWrap" hidden>
        <div class="sr-label">Recent searches</div>
        <div class="sr-history" id="srHistory" role="listbox" aria-label="Recent searches"></div>
      </div>
      <div class="sr-apps-wrap" id="srAppsWrap" hidden>
        <div class="sr-label">Apps</div>
        <div class="sr-apps" role="listbox"></div>
      </div>
    </div>
    <div class="sr-menu" id="srMenu" role="listbox" aria-label="Search with"></div>
    <div class="sr-bar">
      <span class="sr-glass-icon">${ICON.search}</span><button type="button" class="sr-engine" aria-label="Choose where to search" aria-haspopup="listbox"><span class="sr-emark"></span><span class="sr-ename"></span><span class="sr-chev">${ICON.chev}</span></button>
      <input type="text" class="sr-input" placeholder="Search" spellcheck="false" autocomplete="off" aria-label="Search apps and the web">
      <span class="sr-go" aria-hidden="true">${ICON.arrow}</span>
    </div>
    <div class="sr-hint"><div class="sr-hint-inner"></div></div>`;

  const bar = root.querySelector('.sr-bar');
  const input = root.querySelector('.sr-input');
  const engineBtn = root.querySelector('.sr-engine');
  const engineMark = engineBtn.querySelector('.sr-emark');
  const engineName = engineBtn.querySelector('.sr-ename');
  const engineChev = engineBtn.querySelector('.sr-chev');
  const menu = root.querySelector('.sr-menu');
  const results = root.querySelector('.sr-results');
  const appsWrap = results.querySelector('#srAppsWrap');
  const appsBox = results.querySelector('.sr-apps');
  const histWrap = results.querySelector('#srHistoryWrap');
  const histBox = results.querySelector('#srHistory');
  const hint = root.querySelector('.sr-hint-inner');

  let matches = [];
  let histMatches = [];
  let sel = 0;            // selected app index
  let histSel = -1;       // selected recent search index (-1 = none)
  let lastKey = '';
  let historyList = [];
  let removedList = [];

  async function readBrowserGoogleHistory() {
    if (typeof chrome === 'undefined' || !chrome.history?.search) return [];
    try {
      const items = await chrome.history.search({
        text: 'google.',
        maxResults: 120,
        startTime: Date.now() - 60 * 24 * 60 * 60 * 1000,
      });
      const sorted = [...(items || [])].sort((a, b) => (b.lastVisitTime || 0) - (a.lastVisitTime || 0));
      const out = [];
      for (const item of sorted) {
        const q = extractGoogleSearchQuery(item.url);
        if (q) out.push(q);
      }
      return out;
    } catch {
      return [];
    }
  }

  async function loadHistory() {
    const got = await store.get([HISTORY_KEY, HISTORY_REMOVED_KEY, HISTORY_CLEAN_V11_KEY]);
    let savedLocal = Array.isArray(got[HISTORY_KEY]) ? got[HISTORY_KEY] : [];
    removedList = Array.isArray(got[HISTORY_REMOVED_KEY]) ? got[HISTORY_REMOVED_KEY] : [];

    if (!got[HISTORY_CLEAN_V11_KEY]) {
      savedLocal = savedLocal.filter((term) => !LEGACY_SEED_SET.has(String(term || '').trim().toLowerCase()));
      await store.set({ [HISTORY_KEY]: savedLocal, [HISTORY_CLEAN_V11_KEY]: true });
    }

    const browserTerms = await readBrowserGoogleHistory();
    // Order freshest browser searches alongside saved MyTabs searches so latest searches appear first.
    historyList = mergeRecentSearches({
      localTerms: [...browserTerms.slice(0, 8), ...savedLocal],
      browserTerms,
      removedTerms: removedList,
      limit: MAX_HISTORY,
    });
    if (root.classList.contains('open')) update();
  }
  loadHistory();

  async function saveHistoryTerm(term) {
    const clean = term.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    removedList = removedList.filter((h) => h.toLowerCase() !== lower);
    historyList = mergeRecentSearches({
      localTerms: [clean, ...historyList],
      removedTerms: removedList,
      limit: MAX_HISTORY,
    });
    await store.set({
      [HISTORY_KEY]: historyList,
      [HISTORY_REMOVED_KEY]: removedList,
      [HISTORY_CLEAN_V11_KEY]: true,
    });
  }

  async function removeHistoryTerm(term) {
    const clean = String(term || '').trim();
    const lower = clean.toLowerCase();
    historyList = historyList.filter((h) => h.toLowerCase() !== lower);
    removedList = [clean, ...removedList.filter((h) => h.toLowerCase() !== lower)].slice(0, MAX_REMOVED);
    await store.set({
      [HISTORY_KEY]: historyList,
      [HISTORY_REMOVED_KEY]: removedList,
      [HISTORY_CLEAN_V11_KEY]: true,
    });
    update();
  }

  const engine = () => {
    const list = availableEngines();
    return list.find((e) => e.id === getEngine()) || list[0];
  };

  function paintEngine() {
    const list = availableEngines();
    const multi = list.length > 1;
    const e = engine();
    engineMark.innerHTML = e.id === 'bing' ? BING_MARK : GOOGLE_MARK;
    engineName.textContent = e.name;
    engineBtn.classList.toggle('sr-engine-static', !multi);
    if (engineChev) engineChev.hidden = !multi;
    engineBtn.title = `Searching with ${e.name}`;
    input.placeholder = root.classList.contains('open') ? e.ph : 'Search';
  }

  let phTimer;
  function hidePlaceholder() {
    root.classList.add('ph-wait');
    clearTimeout(phTimer);
    phTimer = setTimeout(() => root.classList.remove('ph-wait'), 380);
  }
  function open() {
    if (!root.classList.contains('open')) {
      hidePlaceholder();
      root.classList.add('open');
      bar.classList.remove('squish');
      void bar.offsetWidth;
      bar.classList.add('squish');
      paintEngine();
    }
    update();
  }
  function close(force = false) {
    if (!force && input.value.trim()) return;
    hidePlaceholder();
    root.classList.remove('open', 'menu-open', 'has-results');
    if (force) input.value = '';
    matches = [];
    histMatches = [];
    histSel = -1;
    paintEngine();
    renderHint();
  }

  function renderMenu() {
    menu.innerHTML = '';
    for (const e of availableEngines()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sr-opt';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(e.id === engine().id));
      b.innerHTML = `<span></span>${e.id === engine().id ? ICON.check : ''}`;
      b.querySelector('span').textContent = e.name;
      b.addEventListener('click', () => {
        setEngine(e.id);
        root.classList.remove('menu-open');
        paintEngine(); update();
        input.focus();
      });
      menu.append(b);
    }
  }
  engineBtn.addEventListener('click', (ev) => {
    if (availableEngines().length <= 1) return;
    ev.stopPropagation();
    const on = !root.classList.contains('menu-open');
    if (on) renderMenu();
    root.classList.toggle('menu-open', on);
    if (on) menu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  });

  function filterHistory(q) {
    if (!q) return historyList.slice(0, MAX_SUGGESTIONS);
    const starts = [];
    const contains = [];
    for (const item of historyList) {
      const low = item.toLowerCase();
      if (low.startsWith(q)) starts.push(item);
      else if (low.includes(q)) contains.push(item);
    }
    return [...starts, ...contains].slice(0, MAX_SUGGESTIONS);
  }

  function renderHistoryRows() {
    histWrap.hidden = histMatches.length === 0;
    histBox.replaceChildren(...histMatches.map((term, i) => {
      const row = document.createElement('div');
      row.className = 'sr-hist-item' + (i === histSel ? ' sel' : '');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(i === histSel));

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sr-hist-btn';
      btn.innerHTML = `<span class="sr-hist-ico">${ICON.history}</span><span class="sr-hist-text"></span>`;
      btn.querySelector('.sr-hist-text').textContent = term;
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => search(term));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'sr-hist-del';
      del.title = 'Remove from recent searches';
      del.setAttribute('aria-label', `Remove ${term}`);
      del.innerHTML = ICON.close;
      del.addEventListener('mousedown', (e) => e.preventDefault());
      del.addEventListener('click', (e) => { e.stopPropagation(); removeHistoryTerm(term); });

      row.append(btn, del);
      return row;
    }));
  }

  function update() {
    const q = input.value.trim().toLowerCase();
    const key = q;
    matches = q && getOptions().apps !== false ? getApps()
      .map((a) => ({ a, s: score(a, q) }))
      .filter((x) => x.s > 0)
      .sort((x, y) => y.s - x.s)
      .slice(0, 7)
      .map((x) => x.a) : [];
    histMatches = root.classList.contains('open') ? filterHistory(q) : [];

    if (key !== lastKey) {
      sel = 0;
      histSel = -1;
    }
    lastKey = key;

    const showPopup = matches.length > 0 || histMatches.length > 0;
    root.classList.toggle('has-results', showPopup);
    appsWrap.hidden = matches.length === 0;

    const prev = new Map([...appsBox.children].map((el, i) => [el.dataset.url, { el, i }]));
    const next = matches.map((a, i) => {
      const had = prev.get(a.url);
      let b = had?.el;
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'option');
        b.dataset.url = a.url;
        b.innerHTML = '<img alt=""><span></span>';
        b.querySelector('img').src = iconFor(a);
        b.querySelector('span').textContent = a.name;
        b.addEventListener('mousedown', (e) => e.preventDefault());
        b.addEventListener('click', () => go(a.url));
        b.addEventListener('animationend', () => b.classList.remove('enter'));
      }
      const moved = !had || had.i !== i;
      const playing = !moved && b.classList.contains('enter');
      b.className = 'sr-app' + (i === sel && histSel < 0 ? ' sel' : '') + (playing ? ' enter' : '');
      if (moved) { b.style.setProperty('--i', had ? 0 : i); void b.offsetWidth; b.classList.add('enter'); }
      return b;
    });
    appsBox.replaceChildren(...next);
    renderHistoryRows();
    renderHint();
  }

  function renderHint() {
    const q = input.value.trim();
    const e = engine();
    if (!q || getOptions().hints === false) { hint.innerHTML = ''; root.classList.remove('has-hint'); return; }
    root.classList.add('has-hint');
    const app = histSel < 0 ? matches[sel] : null;
    hint.innerHTML = app
      ? `Press <kbd>Enter</kbd> to open <b></b><span class="sr-sep">·</span><kbd>Shift</kbd> <kbd>Enter</kbd> to search ${e.name}`
      : `Press <kbd>Enter</kbd> to search ${e.name}`;
    if (app) hint.querySelector('b').textContent = app.name;
  }

  function go(url) {
    if (getOptions().newTab) { window.open(url, '_blank', 'noopener'); close(true); input.blur(); } else location.assign(url);
  }
  async function search(overrideTerm = null) {
    const q = (overrideTerm ?? input.value).trim();
    if (!q) return;
    await saveHistoryTerm(q);
    const e = engine();
    if (e.copy) { try { await navigator.clipboard.writeText(q); } catch { /* no clipboard */ } }
    go(e.url(encodeURIComponent(q)));
  }

  input.addEventListener('focus', () => { open(); loadHistory(); });
  if (typeof chrome !== 'undefined' && chrome.history?.onVisited) {
    chrome.history.onVisited.addListener((item) => {
      if (extractGoogleSearchQuery(item?.url)) loadHistory();
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadHistory();
  });
  bar.addEventListener('click', () => input.focus());
  input.addEventListener('input', () => { root.classList.remove('menu-open'); update(); });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      if (histSel >= 0 && histMatches[histSel]) { search(histMatches[histSel]); return; }
      const app = matches[sel];
      if (app && !ev.shiftKey) go(app.url); else search();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      if (root.classList.contains('menu-open')) { root.classList.remove('menu-open'); return; }
      close(true); input.blur();
    } else if (ev.key === 'ArrowDown' && histMatches.length) {
      ev.preventDefault();
      histSel = histSel < histMatches.length - 1 ? histSel + 1 : -1;
      update();
    } else if (ev.key === 'ArrowUp' && histMatches.length) {
      ev.preventDefault();
      histSel = histSel <= 0 ? (histSel === -1 ? histMatches.length - 1 : -1) : histSel - 1;
      update();
    } else if ((ev.key === 'ArrowRight' && input.selectionStart === input.value.length && matches.length) || (ev.key === 'Tab' && !ev.shiftKey && matches.length)) {
      ev.preventDefault();
      histSel = -1;
      sel = (sel + 1) % (matches.length + 1); update();
    } else if ((ev.key === 'ArrowLeft' && input.selectionStart === input.value.length && sel > 0) || (ev.key === 'Tab' && ev.shiftKey && matches.length)) {
      ev.preventDefault();
      histSel = -1;
      sel = (sel - 1 + matches.length + 1) % (matches.length + 1); update();
    }
  });
  input.addEventListener('blur', () => setTimeout(() => {
    if (!root.contains(document.activeElement)) { root.classList.remove('menu-open'); close(); }
  }, 120));
  document.addEventListener('pointerdown', (e) => {
    if (!root.contains(e.target) && root.classList.contains('open')) { input.blur(); close(true); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('dialog[open], .notes-overlay:not([hidden])') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === '/' || (getOptions().anywhere !== false && e.key.length === 1 && /\S/.test(e.key))) {
      if (e.key === '/') e.preventDefault();
      input.focus();
    }
  });

  paintEngine();
  return { refresh: () => { paintEngine(); if (root.classList.contains('open')) update(); } };
}
