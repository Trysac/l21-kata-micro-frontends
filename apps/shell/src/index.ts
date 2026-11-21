// Async boundary: shared modules (react, react-dom, @katajam/ds) are negotiated by the Module
// Federation runtime before the app code runs.
// The core (L13 in a service worker) starts installing now, while the app chunks download; the
// registry is preloaded from index.html. Both used to wait for bootstrap (devlog E013).
if ('serviceWorker' in navigator)
  void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
void import('./bootstrap');
