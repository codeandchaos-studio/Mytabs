// Relays captured tab notifications from notif-main.js to the extension service worker.
(() => {
  if (globalThis.__mytabsNotifBridge) return;
  globalThis.__mytabsNotifBridge = true;

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.__mytabsNotif !== 1) return;
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    chrome.runtime.sendMessage({
      type: 'mytabs:webNotif',
      payload: {
        title: String(data.title || '').slice(0, 200),
        body: String(data.body || '').slice(0, 400),
        icon: String(data.icon || '').slice(0, 500),
        tag: String(data.tag || '').slice(0, 120),
        url: String(data.url || '').slice(0, 500),
        origin: String(data.origin || '').slice(0, 200),
        time: Number(data.time) || Date.now(),
      },
    }).catch(() => {});
  });
})();
