// Enterprise Topbar Controls:
// 1. Account Switcher: auto-syncs signed-in accounts (/u/0, /u/1, ...) with live refresh on open & return.
// 2. My Apps launcher: Google 9-dot grid on Chrome Edition, Microsoft 365 waffle on Edge Edition.
import * as store from './store.js';
import { loadGoogleAccounts } from './google-widget.js';
import { normalizeUrl, prettyName } from './icons.js';

const MYAPPS_KEY_FOR = (ed) => `mytabs:myapps:${ed === 'edge' ? 'edge' : 'chrome'}`;
const ACC_PREF_KEY = 'mytabs:account';

const SVG_ATTRS = 'viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"';

export const MY_APPS_CATALOG = [
  // Google Workspace
  { id: 'search', name: 'Search', iconType: 'google', url: () => 'https://www.google.com/' },
  { id: 'gmail', name: 'Gmail', iconType: 'gmail', url: (u) => `https://mail.google.com/mail/u/${u}/#inbox` },
  { id: 'drive', name: 'Drive', iconType: 'drive', url: (u) => `https://drive.google.com/drive/u/${u}/my-drive` },
  { id: 'calendar', name: 'Calendar', iconType: 'calendar', url: (u) => `https://calendar.google.com/calendar/u/${u}/r` },
  { id: 'docs', name: 'Docs', iconType: 'docs', url: (u) => `https://docs.google.com/document/u/${u}/` },
  { id: 'sheets', name: 'Sheets', iconType: 'sheets', url: (u) => `https://docs.google.com/spreadsheets/u/${u}/` },
  { id: 'slides', name: 'Slides', iconType: 'slides', url: (u) => `https://docs.google.com/presentation/u/${u}/` },
  { id: 'meet', name: 'Meet', iconType: 'meet', url: (u) => `https://meet.google.com/?authuser=${u}` },
  { id: 'maps', name: 'Maps', iconType: 'maps', url: () => 'https://maps.google.com/' },
  { id: 'youtube', name: 'YouTube', iconType: 'youtube', url: (u) => `https://www.youtube.com/?authuser=${u}` },
  { id: 'photos', name: 'Photos', iconType: 'photos', url: (u) => `https://photos.google.com/u/${u}/` },
  { id: 'keep', name: 'Keep', iconType: 'keep', url: (u) => `https://keep.google.com/u/${u}/` },
  { id: 'translate', name: 'Translate', iconType: 'translate', url: () => 'https://translate.google.com/' },
  { id: 'contacts', name: 'Contacts', iconType: 'contacts', url: (u) => `https://contacts.google.com/u/${u}/` },
  { id: 'classroom', name: 'Classroom', iconType: 'classroom', url: (u) => `https://classroom.google.com/u/${u}/` },
  // Microsoft 365 & Edge Essentials
  { id: 'bing', name: 'Bing', iconType: 'bing', url: () => 'https://www.bing.com/' },
  { id: 'outlook', name: 'Outlook', iconType: 'outlook', url: () => 'https://outlook.live.com/mail/' },
  { id: 'onedrive', name: 'OneDrive', iconType: 'onedrive', url: () => 'https://onedrive.live.com/' },
  { id: 'word', name: 'Word', iconType: 'word', url: () => 'https://www.office.com/launch/word' },
  { id: 'excel', name: 'Excel', iconType: 'excel', url: () => 'https://www.office.com/launch/excel' },
  { id: 'powerpoint', name: 'PowerPoint', iconType: 'powerpoint', url: () => 'https://www.office.com/launch/powerpoint' },
  { id: 'teams', name: 'Teams', iconType: 'teams', url: () => 'https://teams.microsoft.com/' },
  { id: 'onenote', name: 'OneNote', iconType: 'onenote', url: () => 'https://www.onenote.com/notebooks' },
  { id: 'todo', name: 'To Do', iconType: 'todo', url: () => 'https://to-do.live.com/' },
  { id: 'm365', name: 'Microsoft 365', iconType: 'm365', url: () => 'https://www.microsoft365.com/' },
  { id: 'linkedin', name: 'LinkedIn', iconType: 'linkedin', url: () => 'https://www.linkedin.com/' },
  { id: 'github', name: 'GitHub', iconType: 'github', url: () => 'https://github.com/' },
];

const DEFAULT_CHROME_IDS = [
  'search', 'gmail', 'drive', 'calendar',
  'docs', 'sheets', 'slides', 'meet',
  'maps', 'youtube', 'photos', 'keep',
];

const DEFAULT_EDGE_IDS = [
  'bing', 'outlook', 'onedrive', 'm365',
  'word', 'excel', 'powerpoint', 'teams',
  'onenote', 'todo', 'linkedin', 'github',
];

const LAUNCHER_ICON = {
  chrome: '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><g fill="currentColor"><circle cx="6" cy="6" r="1.75"/><circle cx="12" cy="6" r="1.75"/><circle cx="18" cy="6" r="1.75"/><circle cx="6" cy="12" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="18" cy="12" r="1.75"/><circle cx="6" cy="18" r="1.75"/><circle cx="12" cy="18" r="1.75"/><circle cx="18" cy="18" r="1.75"/></g></svg>',
  edge: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="currentColor"><rect x="4" y="4" width="4.2" height="4.2" rx="1"/><rect x="9.9" y="4" width="4.2" height="4.2" rx="1"/><rect x="15.8" y="4" width="4.2" height="4.2" rx="1"/><rect x="4" y="9.9" width="4.2" height="4.2" rx="1"/><rect x="9.9" y="9.9" width="4.2" height="4.2" rx="1"/><rect x="15.8" y="9.9" width="4.2" height="4.2" rx="1"/><rect x="4" y="15.8" width="4.2" height="4.2" rx="1"/><rect x="9.9" y="15.8" width="4.2" height="4.2" rx="1"/><rect x="15.8" y="15.8" width="4.2" height="4.2" rx="1"/></g></svg>',
};

const ICONS = {
  google: '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.61 20.08H42V20H24v8h11.3A12 12 0 1 1 24 12c3.06 0 5.84 1.15 7.96 3.04l5.66-5.66A20 20 0 1 0 44 24c0-1.34-.14-2.65-.39-3.92z"/><path fill="#FF3D00" d="M6.31 14.69l6.57 4.82A12 12 0 0 1 24 12c3.06 0 5.84 1.15 7.96 3.04l5.66-5.66A19.9 19.9 0 0 0 24 4C16.32 4 9.66 8.34 6.31 14.69z"/><path fill="#4CAF50" d="M24 44c5.17 0 9.86-1.98 13.41-5.19l-6.19-5.24A12 12 0 0 1 12.72 28.05l-6.52 5.03A19.96 19.96 0 0 0 24 44z"/><path fill="#1976D2" d="M43.61 20.08H42V20H24v8h11.3a12.04 12.04 0 0 1-4.09 5.57l6.19 5.24C40.97 35.4 44 30.2 44 24c0-1.34-.14-2.65-.39-3.92z"/></svg>',
  gmail: '<svg viewBox="0 0 48 36"><path fill="#4285f4" d="M3.3 36h7.6V17.5L0 9.4v23.3C0 34.5 1.5 36 3.3 36z"/><path fill="#34a853" d="M37.1 36h7.6c1.8 0 3.3-1.5 3.3-3.3V9.4l-10.9 8.1z"/><path fill="#fbbc04" d="M37.1 3.4v14.1L48 9.4V5c0-4.1-4.6-6.4-7.9-4z"/><path fill="#ea4335" d="M10.9 17.5V3.4L24 13.2l13.1-9.8v14.1L24 27.3z"/><path fill="#c5221f" d="M0 5v4.4l10.9 8.1V3.4L7.9 1C4.6-1.4 0 .9 0 5z"/></svg>',
  drive: '<svg viewBox="0 0 87.3 78"><path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z"/><path fill="#00ac47" d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44A9.06 9.06 0 0 0 0 53h27.5z"/><path fill="#ea4335" d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z"/><path fill="#00832d" d="M43.65 25 57.4 1.2A9.03 9.03 0 0 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z"/><path fill="#2684fc" d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"/><path fill="#ffba00" d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z"/></svg>',
  calendar: '<svg viewBox="0 0 48 48"><rect x="6" y="6" width="36" height="36" rx="6" fill="#fff"/><path fill="#1976D2" d="M6 16h36v-4a6 6 0 0 0-6-6H12a6 6 0 0 0-6 6v4z"/><path fill="#1E88E5" d="M18.5 34.5v-11l-3.5 2.5-1.5-2.3 5.3-3.8h3v14.6zM26 32.5l1.9-2.2c1.1 1 2.2 1.6 3.5 1.6 1.5 0 2.5-.8 2.5-2 0-1.3-1-2-2.7-2h-1.6v-2.4h1.5c1.4 0 2.3-.7 2.3-1.8s-.9-1.8-2.2-1.8c-1.1 0-2.1.5-3 1.4l-1.8-2.1c1.3-1.3 3-2 5-2 3.1 0 5.3 1.7 5.3 4.3 0 1.7-1 3-2.5 3.6v.2c1.8.6 2.9 2 2.9 3.9 0 2.8-2.3 4.8-5.7 4.8-2.3 0-4.3-.9-5.4-2.5z"/><path fill="#34A853" d="M6 36v-4h36v4a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z"/><path fill="#FBBC04" d="M36 6h6v36h-6z" opacity=".9"/></svg>',
  docs: `<svg ${SVG_ATTRS}><path fill="#4285F4" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path fill="#A1C2FA" d="M14 2v6h6z"/><path fill="#fff" d="M7.5 12h9v1.6h-9zm0 3.2h9v1.6h-9zm0 3.2h6v1.6h-6z"/></svg>`,
  sheets: `<svg ${SVG_ATTRS}><path fill="#0F9D58" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path fill="#87CEAC" d="M14 2v6h6z"/><path fill="#fff" d="M7 11.5h10v7H7zm1.5 1.5v1.8h3V13zm4.5 0v1.8h2.5V13zm-4.5 3v1.5h3V16zm4.5 0v1.5h2.5V16z"/></svg>`,
  slides: `<svg ${SVG_ATTRS}><path fill="#F4B400" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path fill="#FCE8B2" d="M14 2v6h6z"/><path fill="#fff" d="M7 11.5h10v7H7zm1.6 1.6v3.8h6.8v-3.8z"/></svg>`,
  meet: `<svg ${SVG_ATTRS}><rect x="2.5" y="5" width="13.5" height="14" rx="2.5" fill="#00832d"/><path fill="#0066da" d="M16 9.5l5.5-3.8v12.6L16 14.5z"/><path fill="#00ac47" d="M2.5 12h13.5v4.5a2.5 2.5 0 0 1-2.5 2.5H5a2.5 2.5 0 0 1-2.5-2.5z"/><path fill="#ffba00" d="M2.5 7.5A2.5 2.5 0 0 1 5 5h4v7H2.5z"/></svg>`,
  maps: `<svg ${SVG_ATTRS}><path fill="#EA4335" d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5c0 4.6 6.5 12.5 6.5 12.5S18.5 13.6 18.5 9A6.5 6.5 0 0 0 12 2.5z"/><circle cx="12" cy="9" r="2.6" fill="#fff"/></svg>`,
  youtube: `<svg ${SVG_ATTRS}><rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000"/><path fill="#fff" d="M10 9l5.8 3-5.8 3z"/></svg>`,
  photos: `<svg ${SVG_ATTRS}><path fill="#EA4335" d="M12 12H5a3.5 3.5 0 0 1 3.5-3.5H12z"/><path fill="#FBBC04" d="M12 12V5a3.5 3.5 0 0 1 3.5 3.5V12z"/><path fill="#34A853" d="M12 12h7a3.5 3.5 0 0 1-3.5 3.5H12z"/><path fill="#4285F4" d="M12 12v7a3.5 3.5 0 0 1-3.5-3.5V12z"/></svg>`,
  keep: `<svg ${SVG_ATTRS}><rect x="4" y="2.5" width="16" height="19" rx="3" fill="#FBBC04"/><path fill="#fff" d="M9.5 14.5h5v1.6h-5zm.5-7a3.2 3.2 0 0 1 2 5.7v.8h-4v-.8A3.2 3.2 0 0 1 10 7.5z" transform="translate(2,0)"/></svg>`,
  translate: `<svg ${SVG_ATTRS}><rect x="3" y="3" width="11" height="11" rx="2.5" fill="#4285F4"/><rect x="10" y="10" width="11" height="11" rx="2.5" fill="#E8EAED"/><path fill="#fff" d="M8.5 6l-2.5 6h1.3l.5-1.3h2.4l.5 1.3H12L9.5 6zm-.3 3.6L9 7.5l.8 2.1z"/><path fill="#5F6368" d="M15.5 12.5v1h2.8v1h-1.2c-.3 1-.9 1.9-1.7 2.6.6.5 1.3.9 2 1.1l-.5 1a6.4 6.4 0 0 1-2.2-1.3c-.7.6-1.5 1-2.4 1.3l-.5-1c.8-.2 1.5-.6 2.1-1.1-.6-.6-1.1-1.4-1.4-2.2h1.2c.2.6.6 1.1 1 1.5.5-.5.9-1.2 1.1-1.9h-3.6v-1h2.4v-1z"/></svg>`,
  contacts: `<svg ${SVG_ATTRS}><rect x="3.5" y="3.5" width="17" height="17" rx="8.5" fill="#1A73E8"/><circle cx="12" cy="9.5" r="3" fill="#fff"/><path fill="#fff" d="M6.8 17c.9-2.2 2.9-3.3 5.2-3.3s4.3 1.1 5.2 3.3a7.2 7.2 0 0 1-10.4 0z"/></svg>`,
  classroom: `<svg ${SVG_ATTRS}><rect x="3" y="4" width="18" height="16" rx="2.5" fill="#0F9D58"/><rect x="5" y="6" width="14" height="10" rx="1" fill="#1E8E3E"/><circle cx="12" cy="9.5" r="1.8" fill="#fff"/><path fill="#fff" d="M8.5 14.5c.6-1.4 1.9-2.1 3.5-2.1s2.9.7 3.5 2.1z"/><rect x="13" y="15.2" width="4" height="1" fill="#F4B400"/></svg>`,
  bing: `<svg ${SVG_ATTRS}><path fill="#008373" d="M5 3v15.2l4.4 2.8 8.8-5.1v-4.2l-5.7-2.2 1.8 4.4-5.1 2.9V5.4z"/><path fill="#00A4EF" d="M9.2 16.8l9-5.1v4.2l-8.8 5.1z" opacity=".8"/></svg>`,
  outlook: `<svg ${SVG_ATTRS}><rect x="2.5" y="5" width="12" height="14" rx="2" fill="#0078D4"/><path fill="#fff" d="M8.5 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8zm0 5.2a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6z"/><path fill="#28A8EA" d="M14.5 7.5h7v9h-7z"/><path fill="#0364B8" d="M14.5 12l3.5 2.5L21.5 12v4.5h-7z"/></svg>`,
  onedrive: `<svg ${SVG_ATTRS}><path fill="#0364B8" d="M9.5 8.5a5 5 0 0 1 9.1 1.5A4 4 0 0 1 18 18H7a4.5 4.5 0 0 1-1.3-8.8A5 5 0 0 1 9.5 8.5z"/><path fill="#28A8EA" d="M13 11.5a4.5 4.5 0 0 1 5 6.5H7.5a3.5 3.5 0 0 1-.8-6.9z"/></svg>`,
  word: `<svg ${SVG_ATTRS}><rect x="4" y="3" width="16" height="18" rx="2.5" fill="#185ABD"/><path fill="#fff" d="M7.5 8.5h1.6l1.3 4.6 1.4-4.6h1.4l1.4 4.6 1.3-4.6h1.6l-2.1 7h-1.6l-1.3-4.3-1.3 4.3H9.6z"/></svg>`,
  excel: `<svg ${SVG_ATTRS}><rect x="4" y="3" width="16" height="18" rx="2.5" fill="#107C41"/><path fill="#fff" d="M8.5 8.5h1.9l1.6 2.5 1.6-2.5h1.9l-2.5 3.5 2.6 3.5h-1.9l-1.7-2.6-1.7 2.6H8.4l2.6-3.5z"/></svg>`,
  powerpoint: `<svg ${SVG_ATTRS}><rect x="4" y="3" width="16" height="18" rx="2.5" fill="#C43E1C"/><path fill="#fff" d="M9 8.5h3.5a2.5 2.5 0 0 1 0 5H10.8v2H9zm1.8 1.5v2h1.6a1 1 0 1 0 0-2z"/></svg>`,
  teams: `<svg ${SVG_ATTRS}><rect x="3" y="6" width="12" height="12" rx="2.5" fill="#5059C9"/><circle cx="17.5" cy="7.5" r="2.2" fill="#7B83EB"/><path fill="#7B83EB" d="M15.5 10.5h4.5a1.5 1.5 0 0 1 1.5 1.5v3.5a3 3 0 0 1-3 3h-3z"/><path fill="#fff" d="M6.5 9.5h5v1.4H9.7v4.6H8.3v-4.6H6.5z"/></svg>`,
  onenote: `<svg ${SVG_ATTRS}><rect x="4" y="3" width="16" height="18" rx="2.5" fill="#7719AA"/><path fill="#fff" d="M8.5 8.5h1.6l3.2 4.3V8.5H15v7h-1.6l-3.2-4.3v4.3H8.5z"/></svg>`,
  todo: `<svg ${SVG_ATTRS}><path fill="#2564CF" d="M4.5 12.8l4.2 4.2a1.2 1.2 0 0 0 1.7 0l9.1-9.1a1.2 1.2 0 0 0 0-1.7l-1.4-1.4a1.2 1.2 0 0 0-1.7 0L9.5 11.7l-2-2a1.2 1.2 0 0 0-1.7 0l-1.3 1.4a1.2 1.2 0 0 0 0 1.7z"/></svg>`,
  m365: `<svg ${SVG_ATTRS}><path fill="#0078D4" d="M4 5.5l8-3 8 3v13l-8 3-8-3zm4 2.2v8.6l4 1.5 4-1.5V7.7l-4-1.5z"/></svg>`,
  linkedin: `<svg ${SVG_ATTRS}><rect x="3" y="3" width="18" height="18" rx="3.5" fill="#0A66C2"/><path fill="#fff" d="M7 10h2.2v7H7zm1.1-3.5a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zM11.2 10h2.1v1c.4-.7 1.3-1.2 2.3-1.2 1.9 0 2.9 1.2 2.9 3.4V17h-2.2v-3.4c0-1.1-.4-1.8-1.4-1.8-.9 0-1.5.6-1.5 1.8V17h-2.2z"/></svg>`,
  github: `<svg ${SVG_ATTRS}><path fill="#fff" d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.2-3.4-1.2-.5-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.5 9.5 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.7.7 1 1.6 1 2.7 0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A9.8 9.8 0 0 0 12 2.2z"/></svg>`,
};

const AVATAR_COLORS = ['#1a73e8', '#0078d4', '#8e24aa', '#00897b', '#e65100', '#c2185b'];
function avatarBg(email) {
  let h = 2166136261;
  for (const ch of String(email || '')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return AVATAR_COLORS[(h >>> 0) % AVATAR_COLORS.length];
}
function initialsOf(email, name) {
  const src = (name || email || 'U').trim();
  const parts = src.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}
function displayNameOf(acc) {
  if (acc.name) return acc.name;
  const local = (acc.email || '').split('@')[0] || 'Account';
  return local.split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function faviconFor(url) {
  try {
    const u = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`;
  } catch {
    return '';
  }
}

export function initEnterpriseTopbar({ getSettings, save, getEdition = () => 'chrome', onVisibilityChange, onOpenPopover, onHideAccount }) {
  const myAppsBtn = document.getElementById('myAppsBtn');
  const myAppsPop = document.getElementById('myAppsPop');
  const accountBtn = document.getElementById('accountBtn');
  const accountPop = document.getElementById('accountPop');
  if (!myAppsBtn || !myAppsPop || !accountBtn || !accountPop) return {};

  let myAppsState = {
    enabledIds: [...DEFAULT_CHROME_IDS],
    customApps: [],
  };
  let editMode = false;

  let accState = {
    activeIndex: 0,
    accounts: [],
    lastFetchedAt: 0,
  };

  function defaultIds() {
    return getEdition() === 'edge' ? DEFAULT_EDGE_IDS : DEFAULT_CHROME_IDS;
  }

  function updateLauncherGlyph() {
    const ed = getEdition();
    myAppsBtn.innerHTML = ed === 'edge' ? LAUNCHER_ICON.edge : LAUNCHER_ICON.chrome;
    myAppsBtn.title = ed === 'edge' ? 'Microsoft 365 & Apps' : 'My Apps';
  }

  async function loadMyApps() {
    const key = MYAPPS_KEY_FOR(getEdition());
    const saved = (await store.get(key))[key];
    if (saved && Array.isArray(saved.enabledIds)) {
      myAppsState = {
        enabledIds: saved.enabledIds,
        customApps: Array.isArray(saved.customApps) ? saved.customApps : [],
      };
    } else {
      myAppsState = {
        enabledIds: [...defaultIds()],
        customApps: [],
      };
    }
    updateLauncherGlyph();
    renderMyApps();
  }
  async function saveMyApps() {
    await store.set({ [MYAPPS_KEY_FOR(getEdition())]: myAppsState });
  }

  async function loadAccounts(fresh = false) {
    const saved = (await store.get(ACC_PREF_KEY))[ACC_PREF_KEY] || {};
    if (typeof saved.activeIndex === 'number') accState.activeIndex = saved.activeIndex;
    const live = await loadGoogleAccounts({ fresh }).catch(() => []);
    accState.accounts = live.length ? live : [];
    accState.lastFetchedAt = Date.now();
    if (!accState.accounts.some((a) => a.index === accState.activeIndex)) {
      accState.activeIndex = accState.accounts[0]?.index ?? 0;
    }
    renderAccountTrigger();
    if (!accountPop.hidden) renderAccountPopover();
  }
  async function saveAccountPref() {
    await store.set({ [ACC_PREF_KEY]: { activeIndex: accState.activeIndex } });
  }

  function activeAccount() {
    return accState.accounts.find((a) => a.index === accState.activeIndex) || accState.accounts[0] || { index: 0, email: 'Sign in to Google', name: 'Guest', guest: true };
  }

  function allAppsMap() {
    const m = new Map();
    for (const a of MY_APPS_CATALOG) m.set(a.id, a);
    for (const c of myAppsState.customApps) {
      m.set(c.id, {
        id: c.id,
        name: c.name,
        custom: true,
        rawUrl: c.url,
        url: () => c.url,
      });
    }
    return m;
  }

  function renderIconNode(app) {
    if (app.iconType && ICONS[app.iconType]) {
      const span = document.createElement('span');
      span.innerHTML = ICONS[app.iconType];
      return span.firstElementChild || span;
    }
    const fav = faviconFor(app.rawUrl || '');
    const letter = (app.name || 'A')[0].toUpperCase();
    const fallback = () => Object.assign(document.createElement('span'), { className: 'ma-letter', textContent: letter });
    if (!fav) return fallback();
    const img = document.createElement('img');
    img.src = fav;
    img.alt = '';
    img.addEventListener('error', () => img.replaceWith(fallback()));
    return img;
  }

  function makeAvatarNode(acc, sizeCls = '') {
    const wrap = document.createElement('span');
    wrap.className = `acc-avatar ${sizeCls}`.trim();
    const bg = acc.guest ? '#4b5563' : avatarBg(acc.email);
    const ini = acc.guest ? '?' : initialsOf(acc.email, acc.name);
    wrap.style.background = bg;

    const letter = document.createElement('span');
    letter.className = 'acc-avatar-ini';
    letter.textContent = ini;
    wrap.append(letter);

    if (!acc.guest && acc.avatar) {
      const img = document.createElement('img');
      img.className = 'acc-avatar-img';
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.src = acc.avatar;
      letter.hidden = true;
      img.addEventListener('error', () => {
        img.remove();
        letter.hidden = false;
      });
      wrap.append(img);
    }
    return wrap;
  }

  function renderMyApps() {
    const ed = getEdition();
    const map = allAppsMap();
    const u = activeAccount().index || 0;
    const activeApps = myAppsState.enabledIds.map((id) => map.get(id)).filter(Boolean);
    const availableCatalog = MY_APPS_CATALOG.filter((a) => !myAppsState.enabledIds.includes(a.id));

    myAppsPop.classList.toggle('is-editing', editMode);
    myAppsPop.innerHTML = `
      <div class="ep-head">
        <div class="ep-title-wrap">
          <span class="ep-title">${ed === 'edge' ? 'Microsoft 365 & Apps' : 'My Apps'}</span>
          <span class="ep-sub">${editMode ? 'Add or remove apps with + and -' : `${activeApps.length} ${ed === 'edge' ? 'Edge' : 'workspace'} apps`}</span>
        </div>
        <button type="button" class="ep-pill-btn ${editMode ? 'active' : ''}" id="maEditToggle">
          ${editMode ? 'Done' : 'Customize'}
        </button>
      </div>
      <div class="ma-grid" role="list"></div>
      <div class="ma-catalog" ${editMode ? '' : 'hidden'}>
        <div class="ma-cat-head">Add apps</div>
        <div class="ma-cat-list"></div>
        <form class="ma-custom-form" id="maCustomForm" autocomplete="off">
          <input type="text" id="maCustomUrl" placeholder="Add custom link (e.g. notion.so)" aria-label="Custom app URL">
          <input type="text" id="maCustomName" placeholder="Name" maxlength="20" aria-label="Custom app name">
          <button type="submit" class="ep-add-btn" title="Add custom app">+</button>
        </form>
      </div>
      <div class="ep-foot">
        <span class="ep-foot-note">Account /u/${u}</span>
        <button type="button" class="ep-link-btn" id="maResetBtn" ${editMode ? '' : 'hidden'}>Reset defaults</button>
      </div>
    `;

    const grid = myAppsPop.querySelector('.ma-grid');
    if (!activeApps.length) {
      grid.innerHTML = '<div class="ma-empty">No apps selected. Use Customize (+) below to add apps.</div>';
    } else {
      for (let idx = 0; idx < activeApps.length; idx++) {
        const app = activeApps[idx];
        const item = document.createElement('div');
        item.className = 'ma-item';
        item.setAttribute('role', 'listitem');

        const link = document.createElement(editMode ? 'div' : 'a');
        link.className = 'ma-tile';
        if (!editMode) {
          link.href = app.url(u);
          link.target = '_blank';
          link.rel = 'noopener';
        }
        link.innerHTML = '<span class="ma-ico"></span><span class="ma-name"></span>';
        link.querySelector('.ma-ico').append(renderIconNode(app));
        link.querySelector('.ma-name').textContent = app.name;
        item.append(link);

        if (editMode) {
          const minus = document.createElement('button');
          minus.type = 'button';
          minus.className = 'ma-badge minus';
          minus.textContent = '-';
          minus.title = `Remove ${app.name}`;
          minus.setAttribute('aria-label', `Remove ${app.name}`);
          minus.addEventListener('click', (e) => {
            e.stopPropagation();
            myAppsState.enabledIds = myAppsState.enabledIds.filter((x) => x !== app.id);
            if (app.custom) myAppsState.customApps = myAppsState.customApps.filter((x) => x.id !== app.id);
            saveMyApps();
            renderMyApps();
          });
          item.append(minus);

          if (idx > 0) {
            const left = document.createElement('button');
            left.type = 'button';
            left.className = 'ma-move left';
            left.textContent = '<';
            left.title = 'Move earlier';
            left.addEventListener('click', (e) => {
              e.stopPropagation();
              const arr = myAppsState.enabledIds;
              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
              saveMyApps();
              renderMyApps();
            });
            item.append(left);
          }
        }
        grid.append(item);
      }
    }

    const catList = myAppsPop.querySelector('.ma-cat-list');
    if (!availableCatalog.length) {
      catList.innerHTML = '<div class="ma-cat-done">All built-in apps are in your grid.</div>';
    } else {
      for (const app of availableCatalog) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ma-cat-chip';
        chip.title = `Add ${app.name}`;
        chip.innerHTML = '<span class="ma-cat-ico"></span><span class="ma-cat-name"></span><span class="ma-cat-plus">+</span>';
        chip.querySelector('.ma-cat-ico').append(renderIconNode(app));
        chip.querySelector('.ma-cat-name').textContent = app.name;
        chip.addEventListener('click', () => {
          myAppsState.enabledIds.push(app.id);
          saveMyApps();
          renderMyApps();
        });
        catList.append(chip);
      }
    }

    myAppsPop.querySelector('#maEditToggle').addEventListener('click', () => {
      editMode = !editMode;
      renderMyApps();
    });

    myAppsPop.querySelector('#maResetBtn')?.addEventListener('click', () => {
      myAppsState = { enabledIds: [...defaultIds()], customApps: [] };
      saveMyApps();
      renderMyApps();
    });

    myAppsPop.querySelector('#maCustomForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const urlInput = myAppsPop.querySelector('#maCustomUrl');
      const nameInput = myAppsPop.querySelector('#maCustomName');
      const normalized = normalizeUrl(urlInput.value);
      if (!normalized) { urlInput.focus(); return; }
      const name = (nameInput.value.trim() || prettyName(normalized)).slice(0, 20);
      const id = 'c_' + Math.random().toString(36).slice(2, 8);
      myAppsState.customApps.push({ id, name, url: normalized });
      myAppsState.enabledIds.push(id);
      saveMyApps();
      renderMyApps();
    });
  }

  function renderAccountTrigger() {
    const acc = activeAccount();
    accountBtn.title = acc.guest ? 'Account Switcher (Sign in)' : `${displayNameOf(acc)} (${acc.email})`;
    accountBtn.setAttribute('aria-label', acc.guest ? 'Sign in to account' : `Switch account (${acc.email})`);
    const ring = document.createElement('span');
    ring.className = 'acc-ring';
    ring.append(makeAvatarNode(acc));
    accountBtn.replaceChildren(ring);
  }

  function renderAccountPopover() {
    const ed = getEdition();
    const active = activeAccount();
    const u = active.index || 0;
    const quickLinks = ed === 'edge'
      ? `
        <a class="ac-qbtn" href="https://outlook.live.com/mail/" target="_blank" rel="noopener">${ICONS.outlook}<span>Outlook</span></a>
        <a class="ac-qbtn" href="https://onedrive.live.com/" target="_blank" rel="noopener">${ICONS.onedrive}<span>OneDrive</span></a>
        <a class="ac-qbtn" href="https://mail.google.com/mail/u/${u}/#inbox" target="_blank" rel="noopener">${ICONS.gmail}<span>Gmail</span></a>
        <a class="ac-qbtn" href="https://myaccount.google.com/u/${u}/" target="_blank" rel="noopener">${ICONS.m365}<span>Account</span></a>`
      : `
        <a class="ac-qbtn" href="https://mail.google.com/mail/u/${u}/#inbox" target="_blank" rel="noopener">${ICONS.gmail}<span>Gmail</span></a>
        <a class="ac-qbtn" href="https://drive.google.com/drive/u/${u}/my-drive" target="_blank" rel="noopener">${ICONS.drive}<span>Drive</span></a>
        <a class="ac-qbtn" href="https://calendar.google.com/calendar/u/${u}/r" target="_blank" rel="noopener">${ICONS.calendar}<span>Calendar</span></a>
        <a class="ac-qbtn" href="https://myaccount.google.com/u/${u}/" target="_blank" rel="noopener">${ICONS.google}<span>Account</span></a>`;

    accountPop.innerHTML = `
      <div class="ac-hero">
        <span class="acc-ring lg" id="acHeroRing"></span>
        <div class="ac-hero-meta">
          <div class="ac-hero-name"></div>
          <div class="ac-hero-email"></div>
          <div class="ac-hero-badges">
            <span class="ac-slot">Session /u/${u}</span>
            <span class="ac-slot">Auto-sync on</span>
          </div>
        </div>
      </div>
      <div class="ac-quick">${quickLinks}</div>
      <div class="ac-sec-label">Signed-in accounts</div>
      <div class="ac-sync-note">Automatically refreshes when you add a Google account and return to New Tab.</div>
      <div class="ac-list" role="listbox" aria-label="Switch Google account"></div>
      <div class="ac-actions">
        <a class="ac-act-btn" href="https://accounts.google.com/AddSession" target="_blank" rel="noopener">+ Add another account</a>
        <button type="button" class="ac-act-btn subtle" id="acRefreshBtn">Refresh</button>
      </div>
      <div class="ep-foot">
        <span class="ep-foot-note">MyTabs ${ed === 'edge' ? 'Edge' : 'Chrome'} Switcher</span>
        <button type="button" class="ep-link-btn" id="acHideBtn">Hide button</button>
      </div>
    `;

    accountPop.querySelector('#acHeroRing')?.append(makeAvatarNode(active, 'lg'));
    accountPop.querySelector('.ac-hero-name').textContent = displayNameOf(active);
    accountPop.querySelector('.ac-hero-email').textContent = active.email;

    const list = accountPop.querySelector('.ac-list');
    if (!accState.accounts.length) {
      list.innerHTML = '<div class="ac-empty">No browser Google accounts detected yet. Sign in to Gmail or Google to switch accounts here.</div>';
    }
    for (const acc of accState.accounts) {
      const isCur = acc.index === active.index;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'ac-row' + (isCur ? ' active' : '');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(isCur));
      row.innerHTML = `
        <span class="ac-row-meta"><b></b><span></span></span>
        <span class="ac-row-u">/u/${acc.index}</span>
        ${isCur ? '<span class="ac-check" aria-hidden="true">&#10003;</span>' : ''}
      `;
      row.prepend(makeAvatarNode(acc, 'sm'));
      row.querySelector('b').textContent = displayNameOf(acc);
      row.querySelector('.ac-row-meta span').textContent = acc.email;
      row.addEventListener('click', () => {
        accState.activeIndex = acc.index;
        saveAccountPref();
        renderAccountTrigger();
        renderAccountPopover();
        renderMyApps();
      });
      list.append(row);
    }

    accountPop.querySelector('#acRefreshBtn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Checking...';
      await loadAccounts(true);
      btn.disabled = false;
      btn.textContent = 'Refresh';
    });

    accountPop.querySelector('#acHideBtn').addEventListener('click', () => {
      const st = getSettings();
      st.accountSwitcherOn = false;
      save();
      closeAll();
      syncVisibility();
      onVisibilityChange?.();
      onHideAccount?.();
    });
  }

  function setPop(pop, btn, open) {
    pop.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) requestAnimationFrame(() => pop.classList.add('in'));
    else pop.classList.remove('in');
  }

  function closeAll() {
    setPop(myAppsPop, myAppsBtn, false);
    setPop(accountPop, accountBtn, false);
  }

  function syncVisibility() {
    const st = getSettings();
    const showApps = st.myAppsOn !== false;
    const showAcc = st.accountSwitcherOn !== false;
    myAppsBtn.hidden = !showApps;
    accountBtn.hidden = !showAcc;
    if (!showApps) setPop(myAppsPop, myAppsBtn, false);
    if (!showAcc) setPop(accountPop, accountBtn, false);
  }

  myAppsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = myAppsPop.hidden;
    closeAll();
    onOpenPopover?.('myapps');
    if (next) {
      renderMyApps();
      setPop(myAppsPop, myAppsBtn, true);
    }
  });

  accountBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = accountPop.hidden;
    closeAll();
    onOpenPopover?.('account');
    if (next) {
      renderAccountPopover();
      setPop(accountPop, accountBtn, true);
      if (Date.now() - accState.lastFetchedAt > 12000) loadAccounts(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && getSettings().accountSwitcherOn !== false) loadAccounts(true);
  });

  document.addEventListener('pointerdown', (e) => {
    if (myAppsPop.contains(e.target) || accountPop.contains(e.target)) return;
    if (myAppsBtn.contains(e.target) || accountBtn.contains(e.target)) return;
    closeAll();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAll();
  });

  loadMyApps();
  loadAccounts(true);

  return {
    syncVisibility,
    closeAll,
    refreshAccounts: () => loadAccounts(true),
    refreshEdition: () => loadMyApps().then(() => { if (!accountPop.hidden) renderAccountPopover(); }),
  };
}
