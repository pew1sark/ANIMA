/* ANIMA — Service Worker (PWA)
   Las páginas (HTML) van primero a la red, con 3 segundos de paciencia: así
   una publicación nueva se ve al recargar. Si la red tarda o no hay señal,
   se abre lo guardado. El resto (JS, CSS, imágenes) se sirve al instante
   desde la caché y se pone al día por detrás: los archivos que cambian
   llevan ?v= en la página, así que una versión nueva nunca queda pegada.
   No intercepta Supabase ni CDNs. */
const CACHE = "anima-v205";
const ASSETS = [
  "./", "index.html", "studio.html", "portfolio.html", "legal.html", "manifest.webmanifest",
  "umbral.html", "despertar.html", "home.html", "planes.html",
  "assets/css/anima.css", "assets/css/studio.css?v=v2-2", "assets/css/home.css", "assets/css/umbral.css", "assets/css/identity.css", "assets/css/hoy.css?v=v2-2", "assets/css/firma.css?v=f2", "assets/css/movil.css?v=m1", "assets/css/centro.css?v=c1",
  "assets/js/seed.js?v=nucleo-v12", "assets/js/supabase.js?v=nucleo-v30", "assets/js/centro-clientes.js?v=nucleo-v42", "assets/js/centro-resumen.js?v=c1", "assets/js/avisos.js?v=nucleo-v29", "assets/js/portfolio.js",
  "assets/js/anima-state.js?v=nucleo-v12", "assets/js/rite.js", "assets/js/icons.js?v=nucleo-v26",
  "assets/js/hoy.js?v=v2-3", "assets/js/anima.js?v=v2-5",
  "assets/js/anuncios.js?v=v2-1", "assets/js/marketing-machine.js?v=v2-1", "assets/js/tiktok.js?v=v2-1", "assets/js/tienda-propia.js?v=v2-3",
  "assets/js/tienda-visitas.js?v=v2-1", "assets/js/calendario.js?v=v2-1", "assets/js/dashboard.js?v=v2-3",
  "assets/img/icon.svg", "assets/img/icon-app.svg", "assets/img/apple-touch-icon.png", "assets/img/icon-192.png", "assets/img/badge-96.png", "assets/img/icon-512.png", "assets/img/og-anima.png"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // deja pasar Supabase/CDN/fuentes

  /* La plataforma (/app/) NO pasa por aquí, y es a propósito.
     ---------------------------------------------------------------------
     Su index.html apunta a un bundle cuyo nombre lleva un hash que cambia
     en cada build. Cachear ESE html es lo que deja a alguien pidiendo un
     JavaScript que ya no existe en el servidor: el documento viejo sobrevive
     en la caché, el archivo al que apunta se borró con el despliegue nuevo,
     y /app/ queda en blanco sin decir por qué. Ya pasó una vez (#79).

     Los archivos con hash en el nombre no necesitan este service worker: no
     cambian nunca de contenido, así que la caché del navegador ya los sirve
     bien y para siempre. Lo único que esta capa aportaba sobre /app/ era la
     posibilidad de servir una versión vieja.

     El sitio —la portada, STUDIO, el Árbol— sigue igual: ahí los archivos
     tienen nombre fijo y la caché sí sirve para que funcione sin conexión. */
  if (url.pathname.startsWith("/app/")) return;
  const esPagina = e.request.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/");
  const guardar = r => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; };
  if (esPagina) {
    e.respondWith(new Promise(resolve => {
      let listo = false;
      const red = fetch(e.request).then(guardar);
      const t = setTimeout(() => caches.match(e.request).then(m => { if (m && !listo) { listo = true; resolve(m); } }), 3000);
      red.then(r => { if (!listo) { listo = true; clearTimeout(t); resolve(r); } })
         .catch(() => caches.match(e.request).then(m => { if (!listo) { listo = true; clearTimeout(t); resolve(m || caches.match("home.html")); } }));
    }));
    return;
  }
  e.respondWith(caches.match(e.request).then(m => {
    const red = fetch(e.request).then(guardar).catch(() => m);
    if (m) { e.waitUntil(red); return m; }
    return red;
  }));
});

/* ---------- Avisos (Web Push, migración 0138) ----------
   La Edge Function `push` manda {title, body, url, tag}. Tocar el aviso
   enfoca STUDIO si ya está abierto (y le dice adónde ir) o lo abre. */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: "ANIMA", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "ANIMA", {
    body: d.body || "", icon: "assets/img/icon-192.png", badge: "assets/img/badge-96.png",
    tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || "studio.html" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "studio.html";
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of abiertas) {
      if (c.url.includes("studio.html")) { await c.focus(); c.postMessage({ type: "anima-ir", url }); return; }
    }
    await self.clients.openWindow(url);
  })());
});
