// Keep private household data on the network; only provide a simple offline fallback.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Sin conexión · PlanMeal2Go</title><body style="font-family:system-ui;background:#f7f5ef;color:#20362e;padding:2rem"><h1>Estás sin conexión</h1><p>Conéctate a internet y vuelve a intentarlo para acceder a tu hogar.</p><button onclick="location.reload()">Reintentar</button></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  )));
});
