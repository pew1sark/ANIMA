/* ===========================================================
   ANIMA STUDIO — Tienda web (Taller) · pestaña «En vivo»
   -----------------------------------------------------------
   Quién está ahora en sarkpew1.com, desde dónde, qué obra mira y
   si está pagando, con un mapa del mundo que se mueve solo.

   DE DÓNDE SALE CADA DATO
   - El sitio (assets/visitas.js del repo PEW1-2.0-WEB) manda cada
     página, obra vista, carrito, pago y compra a la Edge Function
     `tienda-visitas` del Supabase de la tienda (anima-company). La
     sesión es anónima y vive lo que dura la pestaña; no hay cookies.
   - Esta pestaña le pide el resumen a la misma función, con la
     sesión de STUDIO (misma puerta que tienda-admin: tienda_admins).
   - «En el sitio ahora» = sesiones con señal en los últimos 3 minutos
     (el sitio late cada 45 s mientras la pestaña está a la vista).
   - Ubicación: ciudad aproximada por la IP de la primera señal; la IP
     no se guarda. Por eso los puntos caen en el centro de la ciudad.

   Mientras la pestaña está abierta se pregunta cada 10 s, y avisa con
   un toast (y con una notificación del navegador si se permite) cuando
   alguien entra al pago o compra.

   Vive en `TV`, en memoria. Se apoya en TP (tienda-propia.js).
   =========================================================== */

const TV = { datos: null, cargando: false, error: "", hora: 0, timer: null, capa: "ahora",
             mapa: null, mapaEl: null, marcas: null, visto: {}, primera: true };
const TV_FN = "https://sraphjbllkxhuuzydfkb.supabase.co/functions/v1/tienda-visitas";
const TV_CADA_MS = 10000;
const TV_CANAL = {
  instagram: ["Instagram", "#c13584"], facebook: ["Facebook", "#1877f2"], whatsapp: ["WhatsApp", "#25a35a"],
  google: ["Google", "#ea8a00"], tiktok: ["TikTok", "#111111"], directo: ["Directo", "#8a8378"],
  buscadores: ["Otros buscadores", "#6b8fb5"], youtube: ["YouTube", "#d62f2f"], pinterest: ["Pinterest", "#bd2a2a"],
  x: ["X", "#444"], linktree: ["Linktree", "#43b02a"], correo: ["Correo", "#7a5414"], otros: ["Otros sitios", "#b0a593"]
};
const TV_ESTADO = { navegando: ["Mirando", "ad-on"], carrito: ["Con carrito", "ad-rev"], pago: ["Pagando", "ad-bad"], compro: ["Compró", "ad-on"] };
const TV_APARATO = { movil: "móvil", tablet: "tablet", escritorio: "computador" };

const tvCanal = c => TV_CANAL[c || "directo"] || [c || "Otro", "#b0a593"];
function tvBandera(cc){
  if(!cc || !/^[A-Z]{2}$/.test(cc)) return "";
  return String.fromCodePoint(...[...cc].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
}
/* El servicio de ubicación entrega el país en inglés: se muestra en español con el código. */
let tvPaises = null; try{ tvPaises = new Intl.DisplayNames(["es"], { type: "region" }); }catch(e){}
function tvPais(cc, nombre){ try{ if(tvPaises && cc && /^[A-Z]{2}$/.test(cc)) return tvPaises.of(cc); }catch(e){} return nombre || cc || ""; }
function tvDonde(v){ return [v.ciudad, tvPais(v.pais, v.pais_nombre)].filter(Boolean).join(", ") || "Ubicación desconocida"; }
function tvMinutos(desde){ const m = Math.max(0, Math.round((Date.now() - new Date(desde).getTime()) / 60000)); return m < 1 ? "recién llegó" : m < 60 ? m + " min en el sitio" : Math.floor(m / 60) + " h " + (m % 60) + " min"; }
function tvQueMira(v){
  if(v.producto_titulo) return (v.estado === "pago" ? "Pagando: " : v.estado === "carrito" ? "Carrito: " : "Mira: ") + v.producto_titulo;
  const r = v.ruta || "";
  if(/#\/carrito/.test(r)) return v.estado === "pago" ? "En el pago" : "En el carrito";
  if(/^\/tienda\/gracias/.test(r)) return "Página de gracias";
  if(/#\/p\//.test(r)) return "Obra · " + decodeURIComponent(r.split("#/p/")[1] || "").replace(/-/g, " ");
  if(/^\/tienda/.test(r)) return /#\/c\//.test(r) ? "Tienda · " + decodeURIComponent(r.split("#/c/")[1] || "").replace(/-/g, " ") : "Tienda";
  if(/^\/animal-interior/.test(r)) return "Animal Interior";
  return r === "/" || !r ? "Inicio" : r;
}

/* ---------- datos ---------- */
async function tvCargar(){
  if(TV.cargando || !Cloud.enabled || !Cloud.client) return;
  TV.cargando = true;
  try{
    const s = await Cloud.session();
    if(!s) throw new Error("Tu sesión expiró. Vuelve a entrar.");
    const r = await fetch(TV_FN, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + s.access_token },
      body: JSON.stringify({ accion: "panel", dias: Number(TP.rango) || 30 }) });
    const j = await r.json().catch(() => ({}));
    if(!r.ok || j.ok === false) throw new Error(j.msg || ("Error " + r.status));
    tvAvisar(j);
    TV.datos = j; TV.error = ""; TV.hora = Date.now();
  }catch(e){
    console.error("ANIMA · visitas", e);
    TV.error = e.message || String(e);
  }
  TV.cargando = false;
  if(state.view === "tienda") tpRefrescar();
}
function tvVigilar(){
  if(TV.timer) return;
  TV.timer = setInterval(() => {
    if(state.view !== "tienda" || TP.pestana !== "vivo"){ clearInterval(TV.timer); TV.timer = null; return; }
    if(!document.hidden) tvCargar();
  }, TV_CADA_MS);
}

/* Aviso cuando una sesión pasa a «pagando» o «compró». La primera carga no
   avisa: solo lo que cambia mientras miras. */
function tvAvisar(j){
  const nuevos = [];
  for(const v of j.vivos || []){
    const antes = TV.visto[v.sesion];
    if(!TV.primera && (v.estado === "pago" || v.estado === "compro") && antes !== v.estado) nuevos.push(v);
    TV.visto[v.sesion] = v.estado;
  }
  TV.primera = false;
  for(const v of nuevos.slice(0, 3)){
    const txt = (v.estado === "compro" ? "¡Venta! " : "Alguien está pagando: ") + (v.producto_titulo || "tu carrito") + " · " + tvDonde(v);
    if(typeof toast === "function") toast(txt);
    try{ if(window.Notification && Notification.permission === "granted") new Notification("Tienda PEW1", { body: txt, tag: "tv-" + v.sesion + v.estado }); }catch(e){}
  }
}

/* ---------- mapa ----------
   El mapa se crea una vez y su contenedor se vuelve a poner en su sitio
   después de cada dibujo de la pantalla, para que no parpadee cada 10 s. */
function tvMapaMontar(){
  const slot = document.getElementById("tvMapSlot");
  if(!slot) return;
  if(TV.mapaEl){ slot.replaceWith(TV.mapaEl); if(TV.mapa){ TV.mapa.invalidateSize(); tvMapaPintar(); } return; }
  const el = document.createElement("div"); el.id = "tvMap"; el.className = "tv-map";
  el.innerHTML = `<div class="dsh-map-load"><span class="ld-spin"></span>Cargando mapa…</div>`;
  slot.replaceWith(el); TV.mapaEl = el;
  const cargar = typeof dshLeaflet === "function" ? dshLeaflet() : Promise.reject(new Error("No se pudo cargar el mapa"));
  cargar.then(L => {
    el.innerHTML = "";
    const m = L.map(el, { zoomControl: true, scrollWheelZoom: false, worldCopyJump: true, minZoom: 1, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 12,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(m);
    m.on("click focus", () => m.scrollWheelZoom.enable());
    m.on("mouseout", () => m.scrollWheelZoom.disable());
    m.setView([-20, -60], 2);
    TV.mapa = m; TV.marcas = L.layerGroup().addTo(m); TV.encuadre = "";
    setTimeout(() => { m.invalidateSize(); tvMapaPintar(); }, 300);
  }).catch(err => { el.innerHTML = `<div class="dsh-map-load">${esc(err.message || "No se pudo cargar el mapa")}</div>`; TV.mapaEl = null; });
}
function tvMapaPintar(){
  if(!TV.mapa || !window.L || !TV.datos) return;
  const L = window.L, capa = TV.marcas; capa.clearLayers();
  const puntos = [];
  if(TV.capa === "periodo"){
    const max = Math.max(1, ...(TV.datos.ciudades || []).map(c => c.sesiones));
    for(const c of TV.datos.ciudades || []){
      if(c.lat == null) continue;
      const r = 5 + Math.sqrt(c.sesiones / max) * 18;
      L.circleMarker([c.lat, c.lon], { radius: r, color: "#c38a2e", weight: 1.5, fillColor: "#c38a2e", fillOpacity: .28 })
        .bindTooltip(`<b>${esc(c.ciudad)}</b><br>${tpNum(c.sesiones)} visita${c.sesiones === 1 ? "" : "s"}${c.compras ? " · " + tpNum(c.compras) + " compra" + (c.compras === 1 ? "" : "s") : ""}`).addTo(capa);
      puntos.push([c.lat, c.lon]);
    }
  }else{
    /* Varias personas en la misma ciudad: un punto con el número. */
    const grupos = {};
    for(const v of TV.datos.vivos || []){
      if(v.lat == null) continue;
      const k = v.lat + "," + v.lon; (grupos[k] = grupos[k] || []).push(v);
    }
    for(const k in grupos){
      const vs = grupos[k], v = vs[0];
      const est = vs.some(x => x.estado === "pago") ? "pago" : vs.some(x => x.estado === "compro") ? "compro" : vs.some(x => x.estado === "carrito") ? "carrito" : "navegando";
      const icon = L.divIcon({ className: "tv-mk-w", iconSize: [22, 22], iconAnchor: [11, 11],
        html: `<span class="tv-mk tv-mk-${est}">${vs.length > 1 ? vs.length : ""}</span>` });
      L.marker([v.lat, v.lon], { icon, keyboard: false })
        .bindTooltip(`<b>${esc(tvDonde(v))}</b><br>${vs.slice(0, 5).map(x => esc(tvQueMira(x)) + " · " + esc(tvCanal(x.canal)[0])).join("<br>")}`).addTo(capa);
      puntos.push([v.lat, v.lon]);
    }
  }
  /* Se encuadra solo cuando cambian los lugares, no en cada consulta. */
  const firma = TV.capa + "|" + puntos.map(p => p.join(",")).sort().join(";");
  if(firma !== TV.encuadre){
    TV.encuadre = firma;
    if(puntos.length === 1) TV.mapa.setView(puntos[0], 5);
    else if(puntos.length) TV.mapa.fitBounds(puntos, { padding: [40, 40], maxZoom: 6 });
  }
}

/* ---------- pantalla ---------- */
function tvKpi(k, v, d, tono, ayuda){
  return `<div class="tp2-kpi ${tono || ""}" ${ayuda ? `title="${esc(ayuda)}"` : ""}><span class="tp2-k">${esc(k)}</span><b class="tp2-v">${v}</b><span class="tp2-d">${d || ""}</span></div>`;
}
function tvDelta(x, y){
  if(!y) return x ? `<small class="ad-d ad-up">nuevo hoy</small>` : `<small class="ad-d">—</small>`;
  const v = (x - y) / y; if(Math.abs(v) < 0.005) return `<small class="ad-d">= que ayer a esta hora</small>`;
  return `<small class="ad-d ${v > 0 ? "ad-up" : "ad-down"}">${v > 0 ? "▲" : "▼"} ${Math.round(Math.abs(v) * 100)}% vs ayer a esta hora</small>`;
}
function tvHoras(horas){
  /* Las últimas 24 h, hora de Chile; las horas sin visitas también se ven. */
  const mapa = {}; for(const h of horas || []) mapa[h.h] = h.sesiones;
  const fmt = d => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).format(d).replace(" ", "T").slice(0, 13);
  const lista = []; for(let i = 23; i >= 0; i--){ const d = new Date(Date.now() - i * 3600000); const k = fmt(d); lista.push({ k, h: k.slice(11, 13), n: mapa[k] || 0 }); }
  const max = Math.max(1, ...lista.map(x => x.n));
  return `<div class="tv-horas" role="img" aria-label="Visitas por hora en las últimas 24 horas">${lista.map((x, i) =>
    `<span title="${esc(x.h)}:00 · ${tpNum(x.n)} visita${x.n === 1 ? "" : "s"}"><i style="height:${Math.max(x.n ? 6 : 2, x.n / max * 100).toFixed(0)}%"></i>${i % 6 === 0 || i === 23 ? `<em>${esc(x.h)}h</em>` : ""}</span>`).join("")}</div>`;
}

function tvHTML(){
  if(!TV.datos && !TV.cargando && !TV.error) setTimeout(tvCargar, 0);
  tvVigilar();
  setTimeout(tvMapaMontar, 0);
  if(!TV.datos){
    return TV.error
      ? `<div class="ld-empty"><b>No se pudieron leer las visitas.</b><span>${esc(TV.error)}</span><button class="btn ghost sm" data-tvsync>Reintentar</button></div>`
      : `<div class="ld-cargando"><span class="ld-spin"></span>Buscando quién está en tu sitio…</div>`;
  }
  /* Cambió el periodo arriba: se vuelve a pedir con el nuevo. */
  if(TV.datos.dias !== (Number(TP.rango) || 30) && !TV.cargando) setTimeout(tvCargar, 0);
  const ORDEN = { pago: 0, compro: 1, carrito: 2, navegando: 3 };
  const D = TV.datos, vivos = (D.vivos || []).slice().sort((x, y) => (ORDEN[x.estado] ?? 9) - (ORDEN[y.estado] ?? 9) || new Date(y.ultimo) - new Date(x.ultimo)), P = D.periodo || {}, H = D.hoy || {}, A = D.ayer || {};
  const pagando = vivos.filter(v => v.estado === "pago").length, carrito = vivos.filter(v => v.estado === "carrito").length;
  const dias = Number(TP.rango) || 30;
  const sinDatos = !D.ultima_visita;

  const kpis = `<div class="tp2-kpis">
    ${tvKpi("En el sitio ahora", `<span class="tv-dot ${vivos.length ? "" : "off"}" aria-hidden="true"></span>${tpNum(vivos.length)}`, `<small class="ad-d">${vivos.length ? tpNum(vivos.filter(v => v.dispositivo === "movil").length) + " en el móvil" : "nadie en este momento"}</small>`, "hero", "Personas con la página abierta en los últimos 3 minutos")}
    ${tvKpi("En el pago o con carrito", tpNum(pagando + carrito), `<small class="ad-d">${tpNum(pagando)} pagando · ${tpNum(carrito)} con carrito</small>`, pagando ? "warn" : "")}
    ${tvKpi("Visitas hoy", tpNum(H.sesiones || 0), tvDelta(H.sesiones || 0, A.sesiones || 0), "", "Sesiones que empezaron hoy (hora de Chile), comparadas con ayer hasta la misma hora")}
    ${tvKpi("Conversión " + (dias === 365 ? "del año" : dias + " días"), P.sesiones ? (P.compro / P.sesiones * 100).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + "%" : "—", `<small class="ad-d">${tpNum(P.compro || 0)} compra${P.compro === 1 ? "" : "s"} de ${tpNum(P.sesiones || 0)} visitas</small>`, "", "Visitas que terminaron en una compra pagada")}
  </div>`;

  const lista = vivos.length ? `<ul class="tv-vivos">${vivos.slice(0, 30).map(v => {
      const [cn, cc] = tvCanal(v.canal), [et, ec] = TV_ESTADO[v.estado] || TV_ESTADO.navegando;
      return `<li class="tv-v tv-v-${esc(v.estado)}"><span class="tv-flag" aria-hidden="true">${tvBandera(v.pais) || "·"}</span>
        <span class="tv-who"><b>${esc(tvDonde(v))}</b><small><i style="background:${cc}"></i>${esc(cn)}${v.pagado ? " · anuncio" : ""} · ${esc(TV_APARATO[v.dispositivo] || "aparato desconocido")} · ${esc(tvMinutos(v.inicio))}${v.paginas > 1 ? " · " + tpNum(v.paginas) + " páginas" : ""}</small></span>
        <span class="tv-what">${esc(tvQueMira(v))}</span><span class="ad-st ${ec}">${esc(et)}</span></li>`; }).join("")}</ul>`
    : `<p class="muted tp2-vacio">${sinDatos ? "Todavía no llega ninguna visita. Aparecerán aquí apenas alguien abra sarkpew1.com." : "Nadie en el sitio en este momento. La última visita fue " + esc(tpHace(new Date(D.ultima_visita).getTime())) + "."}</p>`;

  const paso = (n, v, base, nota) => `<div class="tp2-fs" style="--w:${base ? Math.max(2, v / base * 100).toFixed(1) : 0}%"><span class="tp2-fl">${esc(n)}</span><span class="tp2-fbar"><span></span></span><b>${tpNum(v)}</b><small>${nota || ""}</small></div>`;
  const emb = `<div class="tp2-funnel">
      ${paso("Entraron", P.sesiones || 0, P.sesiones, (P.paginas_media || 0).toLocaleString("es-CL") + " páginas por visita")}
      ${paso("Vieron una obra", P.vio || 0, P.sesiones, tpPct(P.vio, P.sesiones) + " de las visitas")}
      ${paso("Agregaron al carrito", P.carro || 0, P.sesiones, tpPct(P.carro, P.vio) + " de quienes vieron una obra")}
      ${paso("Fueron a pagar", P.pago || 0, P.sesiones, tpPct(P.pago, P.carro) + " de los carritos")}
      ${paso("Compraron", P.compro || 0, P.sesiones, tpPct(P.compro, P.pago) + " de quienes fueron a pagar")}
    </div>`;

  const canales = tpBarras((D.canales || []).slice(0, 8).map(c => ({ n: tvCanal(c.canal)[0], v: c.sesiones,
      s: [c.pagadas ? tpNum(c.pagadas) + " por anuncio" : "", c.compras ? tpNum(c.compras) + " compra" + (c.compras === 1 ? "" : "s") : (c.carro ? tpNum(c.carro) + " con carrito" : "")].filter(Boolean).join(" · ") })),
    P.sesiones, tpNum, "Todavía no hay visitas en este periodo.");
  const paises = tpBarras((D.paises || []).slice(0, 8).map(p => ({ n: (tvBandera(p.pais) + " " + tvPais(p.pais, p.nombre)).trim(), v: p.sesiones, s: p.compras ? tpNum(p.compras) + " compra" + (p.compras === 1 ? "" : "s") : "" })),
    P.sesiones, tpNum, "Sin ubicación todavía.");
  const ciudades = tpBarras((D.ciudades || []).slice(0, 8).map(c => ({ n: c.ciudad, v: c.sesiones, s: [c.region, c.pais].filter(Boolean).join(", ") })), P.sesiones, tpNum, "Sin ubicación todavía.");

  const obras = D.obras || [];
  /* «Miran y no compran»: muchas vistas y ninguna compra. Ahí puede faltar
     una foto, un precio más claro o un empujón (cupón, historia en Instagram). */
  const tabla = obras.length ? `<table class="tabla tv-obras"><thead><tr><th>Obra</th><th>Vistas</th><th>Personas</th><th>Carrito</th><th>Pago</th><th>Compras</th></tr></thead><tbody>
      ${obras.slice(0, 12).map(o => `<tr${!o.compras && o.personas >= 8 ? ` class="tv-frio" title="Mucha gente la mira y nadie la compra"` : ""}><td><b>${esc(o.titulo || o.producto)}</b>${!o.compras && o.personas >= 8 ? ` <span class="ad-st ad-rev">miran y no compran</span>` : ""}</td>
        <td>${tpNum(o.vistas)}</td><td>${tpNum(o.personas)}</td><td>${tpNum(o.carro)}</td><td>${tpNum(o.pago)}</td><td>${o.compras ? `<b>${tpNum(o.compras)}</b>` : "0"}</td></tr>`).join("")}</tbody></table>`
    : `<p class="muted tp2-vacio">Todavía nadie ha abierto una obra en este periodo.</p>`;

  const aband = (D.abandonos || []).length ? `<ul class="tv-aband">${D.abandonos.slice(0, 8).map(x => `<li><span class="ad-st ${x.etapa === "pago" ? "ad-bad" : "ad-rev"}">${x.etapa === "pago" ? "Dejó el pago" : "Dejó el carrito"}</span>
      <span><b>${esc(x.obras || "Carrito")}</b>${x.valor ? " · " + esc(tpPeso(x.valor)) : ""}<small>${esc([tvDonde(x), tvCanal(x.canal)[0], TV_APARATO[x.dispositivo]].filter(Boolean).join(" · "))} · ${esc(tpHace(new Date(x.fin).getTime()))}</small></span></li>`).join("")}</ul>`
    : `<p class="muted tp2-vacio">Nadie dejó un carrito ni un pago a medias en las últimas 24 horas.</p>`;

  const camp = (D.campanas || []).length ? tpBarras(D.campanas.slice(0, 6).map(c => ({ n: c.campana, v: c.sesiones, s: tvCanal(c.canal)[0] + (c.compras ? " · " + tpNum(c.compras) + " compra" + (c.compras === 1 ? "" : "s") : "") })), P.sesiones, tpNum, "")
    : `<p class="muted tp2-vacio">Ninguna visita trae UTM. Si tus anuncios llevan utm_source, utm_campaign y utm_content, aquí ves cuál trae gente y cuál vende.</p>`;
  const disp = D.dispositivos || [], totD = disp.reduce((s, d) => s + d.sesiones, 0);
  const pila = totD ? `<div class="tp2-stack">${disp.map((d, i) => `<span style="width:${(d.sesiones / totD * 100).toFixed(1)}%;background:${["#c38a2e", "#17161a", "#b0a593", "#e6bd72"][i % 4]}" title="${esc(TV_APARATO[d.dispositivo] || d.dispositivo)}"></span>`).join("")}</div>
      <ul class="tp2-leg">${disp.map((d, i) => `<li><i style="background:${["#c38a2e", "#17161a", "#b0a593", "#e6bd72"][i % 4]}"></i>${esc(TV_APARATO[d.dispositivo] || d.dispositivo)}<b>${tpPct(d.sesiones, totD)}</b></li>`).join("")}</ul>` : `<p class="muted tp2-vacio">Sin datos.</p>`;
  const paginas = tpBarras((D.paginas || []).slice(0, 6).map(p => ({ n: tvQueMira({ ruta: p.ruta }), v: p.vistas, s: tpNum(p.personas) + " personas" })), 0, tpNum, "Sin páginas vistas todavía.");
  const notif = window.Notification && Notification.permission === "default"
    ? `<button class="btn ghost sm" data-tvnotif>🔔 Avisarme en el navegador</button>` : "";

  return `<div class="tv">
    <div class="tv-bar"><small class="muted">${TV.error ? "⚠ " + esc(TV.error) : "Se actualiza cada 10 s · " + esc(tpHace(TV.hora))}</small>${notif}</div>
    ${kpis}
    <div class="tp2-grid tv-grid">
      <section class="tp2-card tp2-span tv-mapcard">
        <div class="tp2-ch"><div><h3>${TV.capa === "periodo" ? "De dónde te visitan" : "Dónde están ahora"}</h3><p class="muted">${TV.capa === "periodo" ? "Ciudades del periodo; el tamaño es la cantidad de visitas" : "Cada punto es una persona con tu sitio abierto (ciudad aproximada)"}</p></div>
          <div class="tp2-seg" role="group" aria-label="Qué mostrar en el mapa"><button class="${TV.capa === "ahora" ? "on" : ""}" aria-pressed="${TV.capa === "ahora"}" data-tvcapa="ahora">Ahora</button><button class="${TV.capa === "periodo" ? "on" : ""}" aria-pressed="${TV.capa === "periodo"}" data-tvcapa="periodo">Periodo</button></div></div>
        <div class="tv-mapbox"><div id="tvMapSlot"></div>
          <div class="tv-legend"><span><i class="tv-mk tv-mk-navegando"></i>Mirando</span><span><i class="tv-mk tv-mk-carrito"></i>Con carrito</span><span><i class="tv-mk tv-mk-pago"></i>Pagando</span><span><i class="tv-mk tv-mk-compro"></i>Compró</span></div></div>
      </section>
      <section class="tp2-card tp2-span"><div class="tp2-ch"><div><h3>Quién está ahora</h3><p class="muted">Anónimo: se ve la ciudad, de dónde llegó y qué está mirando, nunca quién es</p></div><small class="muted">${tpNum(vivos.length)} en línea</small></div>${lista}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>Embudo de compra</h3><small class="muted">visitas del periodo</small></div>${emb}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>De dónde llegan</h3></div>${canales}</section>
      <section class="tp2-card tp2-span"><div class="tp2-ch"><div><h3>Obras: qué miran y qué compran</h3><p class="muted">Personas distintas en cada paso</p></div></div>${tabla}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>Se fueron sin comprar</h3><small class="muted">últimas 24 h</small></div>${aband}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>Visitas por hora</h3><small class="muted">últimas 24 h · hora de Chile</small></div>${tvHoras(D.horas)}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>Países</h3></div>${paises}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>Ciudades</h3></div>${ciudades}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>Campañas (UTM)</h3></div>${camp}</section>
      <section class="tp2-card"><div class="tp2-ch"><h3>Aparatos y páginas</h3></div>${pila}<div style="margin-top:14px">${paginas}</div></section>
    </div>
  </div>`;
}

document.addEventListener("click", e => {
  if(state.view !== "tienda") return;
  const t = e.target;
  const c = t.closest("[data-tvcapa]"); if(c){ TV.capa = c.dataset.tvcapa; TV.encuadre = ""; tpRefrescar(); return; }
  if(t.closest("[data-tvsync]")){ TV.error = ""; tvCargar(); return; }
  if(t.closest("[data-tvnotif]")){ try{ Notification.requestPermission().then(() => tpRefrescar()); }catch(err){} return; }
});
