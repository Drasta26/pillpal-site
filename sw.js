// PillPal offline support. Network first, so a new version is always used when online;
// the saved copy is used only when there is no connection. No data leaves the device.
const CACHE = 'pillpal-shell-v22';
const SHELL = ['./','index.html','manifest.webmanifest','assets/pillpal-logo-144.png','assets/icon-192.png','access-controller.mjs','account-client.mjs','account-config.mjs','account-ui.mjs','adherence.mjs','app.js','asneeded.mjs','assist-model.mjs','assisted-entry.js','care-model.mjs','companion.js','guest-access.mjs','health-facts.mjs','history.mjs','local-speech.mjs','me-time.js','mobile.css','model.mjs','native-bridge.js','reminders.js','screens.js','storage/account-session.mjs','storage/indexeddb-store.mjs','storage/native-key.mjs','storage/plan-ownership.mjs','storage/plan-session.mjs','storage/protected-storage.mjs','storage/vault.mjs','storage/web-key.mjs','styles.css','support-model.mjs','support.js','v16.css','design.css','backup.mjs','beta-gate.css','beta-gate.js'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
