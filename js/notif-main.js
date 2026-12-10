// Captures web notifications raised inside open Chrome or Edge tabs while letting
// the normal browser and Windows notification popup behave untouched.
(() => {
  if (globalThis.__mytabsNotifHooked) return;
  globalThis.__mytabsNotifHooked = true;

  function emit(title, opts) {
    try {
      const o = opts && typeof opts === 'object' ? opts : {};
      globalThis.postMessage({
        __mytabsNotif: 1,
        title: String(title || '').slice(0, 200),
        body: String(o.body || '').slice(0, 400),
        icon: typeof o.icon === 'string' ? o.icon.slice(0, 500) : '',
        tag: typeof o.tag === 'string' ? o.tag.slice(0, 120) : '',
        url: String(globalThis.location?.href || '').slice(0, 500),
        origin: String(globalThis.location?.origin || '').slice(0, 200),
        time: Date.now(),
      }, '*');
    } catch {
      // Ignore pages that restrict postMessage
    }
  }

  const OrigNotification = globalThis.Notification;
  if (typeof OrigNotification === 'function') {
    const WrappedNotification = new Proxy(OrigNotification, {
      construct(target, args, newTarget) {
        emit(args?.[0], args?.[1]);
        return Reflect.construct(target, args, newTarget);
      },
    });
    try {
      globalThis.Notification = WrappedNotification;
    } catch {
      // Non-configurable in restricted contexts
    }
  }

  const swProto = globalThis.ServiceWorkerRegistration?.prototype;
  if (swProto && typeof swProto.showNotification === 'function') {
    const origShow = swProto.showNotification;
    swProto.showNotification = function showNotification(title, options) {
      emit(title, options);
      return origShow.apply(this, arguments);
    };
  }
})();
