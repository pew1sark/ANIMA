/* ===========================================================
   ANIMA STUDIO — Tienda web (Taller) · pestaña «Ruta del sitio»
   -----------------------------------------------------------
   Edita la sección Ruta de sarkpew1.com (el mapa de viajes):
   agrega viajes y encuentros, sube fotos reales de los murales,
   pone el enlace al post o la página de cada evento y publica.

   DE DÓNDE SALE CADA DATO
   - La Edge Function `ruta-admin` del Supabase de la tienda
     (anima-company), con la misma puerta que tienda-admin
     (tabla tienda_admins). Lee y publica `ruta.json` en el bucket
     público «ruta»; el mapa del sitio (assets/ruta-mapa.js del repo
     PEW1-2.0-WEB) lee ese archivo y, si no existe, /data/ruta.json.
   - Las fotos se achican aquí mismo (grande de 1800 px y miniatura de
     640 px, JPG) y se suben con una URL firmada de un solo uso.

   Lo que cambias queda como borrador en este navegador hasta que
   tocas «Publicar en el sitio». Cada publicación deja una copia en
   historial/ del bucket.

   Vive en `TR`, en memoria. Se apoya en TP (tienda-propia.js).
   =========================================================== */

const TR = { datos: null, borrador: null, origen: "", actualizado: null, cargando: false, error: "",
             abierta: null, filtro: "todas", sucio: false, guardando: false, subiendo: 0,
             mapa: null, mapaEl: null, pin: null };
const TR_FN = "https://sraphjbllkxhuuzydfkb.supabase.co/functions/v1/ruta-admin";
const TR_FOTOS = "https://sraphjbllkxhuuzydfkb.supabase.co/storage/v1/object/public/ruta/fotos/";
const TR_PORTAFOLIO = "https://www.sarkpew1.com/assets/portafolio/";
const TR_SITIO = "https://www.sarkpew1.com/#ruta";
const TR_LLAVE = "anima_ruta_borrador_v1";
const TR_TIPOS = ["Encuentro de muralismo", "Encuentro de graffiti", "Festival", "Mural", "Encargos", "Taller o charla", "Exposición"];
const TR_PAISES = ["Chile", "Argentina", "Brasil", "Perú", "Colombia", "Bolivia", "Ecuador", "Uruguay", "Paraguay", "Venezuela", "México"];

/* ---------- utilidades ---------- */
const trCopia = o => JSON.parse(JSON.stringify(o));
const trParadas = () => (TR.borrador && TR.borrador.paradas) || [];
const trParada = id => trParadas().find(p => p.id === id) || null;
const trPrimero = p => Math.min(...(p.eventos || []).map(e => Number(e.anio) || 9999));
const trOrden = () => trParadas().slice().sort((a, b) => trPrimero(a) - trPrimero(b) || String(a.ciudad).localeCompare(String(b.ciudad)));
function trThumb(img, grande){
  const s = String(img || "");
  if(/^blob:/.test(s)) return s;
  if(s.indexOf(TR_FOTOS) === 0) return grande ? s : s.replace(/\.jpg$/, "-sm.jpg");
  return TR_PORTAFOLIO + (grande ? "" : "sm/") + encodeURIComponent(s) + ".jpg";
}
const trFotos = p => (p.fotos || []).length + (p.eventos || []).filter(e => e.foto).length;
const trSinEnlace = p => (p.eventos || []).filter(e => !e.enlace).length;
function trSlug(t){
  return (String(t || "parada").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "parada")
    + "-" + Math.random().toString(36).slice(2, 6);
}
function trHttps(u){ const s = String(u || "").trim(); return !s || /^https:\/\/[^\s]+$/i.test(s); }

/* ---------- datos ---------- */
async function trFn(body){
  const s = await Cloud.session();
  if(!s) throw new Error("Tu sesión expiró. Vuelve a entrar.");
  const r = await fetch(TR_FN, { method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + s.access_token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if(!r.ok || j.ok === false) throw new Error(j.msg || ("Error " + r.status));
  return j;
}
async function trCargar(){
  if(TR.cargando || !Cloud.enabled || !Cloud.client) return;
  TR.cargando = true; TR.error = "";
  try{
    const j = await trFn({ accion: "leer" });
    TR.datos = j.ruta; TR.origen = j.origen; TR.actualizado = j.actualizado;
    const g = trBorradorLeer();
    if(g && g.ruta && Array.isArray(g.ruta.paradas)){ TR.borrador = g.ruta; TR.sucio = true; }
    else { TR.borrador = trCopia(j.ruta); TR.sucio = false; }
  }catch(e){
    console.error("ANIMA · ruta", e);
    TR.error = e.message || String(e);
  }
  TR.cargando = false;
  if(state.view === "tienda") tpRefrescar();
}
function trBorradorLeer(){ try{ return JSON.parse(localStorage.getItem(TR_LLAVE) || "null"); }catch(e){ return null; } }
function trCambio(){
  TR.sucio = true;
  try{ localStorage.setItem(TR_LLAVE, JSON.stringify({ guardado: new Date().toISOString(), ruta: TR.borrador })); }catch(e){}
}
function trDescartar(){
  if(!confirm("¿Descartar los cambios que no has publicado?")) return;
  try{ localStorage.removeItem(TR_LLAVE); }catch(e){}
  TR.borrador = trCopia(TR.datos); TR.sucio = false; TR.abierta = null; tpRefrescar();
}
function trProblemas(){
  const out = [];
  for(const p of trParadas()){
    const n = p.ciudad || "Parada sin nombre";
    if(!String(p.ciudad || "").trim()) out.push(n + ": falta la ciudad");
    if(!String(p.pais || "").trim()) out.push(n + ": falta el país");
    if(!isFinite(Number(p.lat)) || !isFinite(Number(p.lon)) || (Number(p.lat) === 0 && Number(p.lon) === 0)) out.push(n + ": falta ubicarla en el mapa");
    if(!(p.eventos || []).length) out.push(n + ": necesita al menos un encuentro o mural");
    for(const e of p.eventos || []){
      if(!String(e.nombre || "").trim()) out.push(n + ": un encuentro no tiene nombre");
      if(!(Number(e.anio) >= 1990 && Number(e.anio) <= 2100)) out.push(n + ": revisa el año de «" + (e.nombre || "un encuentro") + "»");
      if(!trHttps(e.enlace)) out.push(n + ": el enlace de «" + (e.nombre || "un encuentro") + "» tiene que empezar con https://");
    }
  }
  for(const e of (TR.borrador && TR.borrador.enLinea) || []){
    if(!String(e.nombre || "").trim()) out.push("En línea: un encuentro no tiene nombre");
    if(!trHttps(e.enlace)) out.push("En línea: el enlace de «" + (e.nombre || "un encuentro") + "» tiene que empezar con https://");
  }
  return out;
}
async function trPublicar(){
  const prob = trProblemas();
  if(prob.length){ toast(prob[0]); return; }
  if(TR.subiendo) return toast("Espera a que terminen de subir las fotos.");
  if(!confirm("¿Publicar la ruta en sarkpew1.com?\n\nEl mapa de la sección Ruta mostrará estos cambios en un minuto.")) return;
  TR.guardando = true; tpRefrescar();
  try{
    const ruta = trCopia(TR.borrador);
    for(const p of ruta.paradas) for(const e of p.eventos) e.anio = Number(e.anio);
    const j = await trFn({ accion: "guardar", ruta });
    try{ localStorage.removeItem(TR_LLAVE); }catch(e){}
    TR.datos = trCopia(ruta); TR.borrador = trCopia(ruta); TR.actualizado = j.actualizado; TR.origen = "consola"; TR.sucio = false;
    toast("Ruta publicada · se ve en sarkpew1.com en un minuto");
  }catch(e){ toast("No se pudo publicar: " + (e.message || e)); }
  TR.guardando = false; tpRefrescar();
}

/* ---------- fotos ---------- */
function trAchicar(bmp, lado){
  const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error("No se pudo preparar la foto")), "image/jpeg", 0.86));
}
async function trSubirFoto(file){
  if(!file || !/^image\//.test(file.type)) throw new Error("Ese archivo no es una foto");
  let bmp;
  try{ bmp = await createImageBitmap(file); }catch(e){ throw new Error("No pude abrir «" + file.name + "». Prueba con JPG o PNG."); }
  const [grande, chica] = [await trAchicar(bmp, 1800), await trAchicar(bmp, 640)];
  const j = await trFn({ accion: "foto" });
  const partes = [grande, chica];
  for(let i = 0; i < 2; i++){
    const fd = new FormData(); fd.append("cacheControl", "31536000"); fd.append("", partes[i]);
    const r = await fetch(j.subidas[i].url, { method: "PUT", body: fd, headers: { "x-upsert": "false" } });
    if(!r.ok) throw new Error("La foto no se pudo subir (" + r.status + ")");
  }
  return j.img;
}
async function trElegirFotos(destino){
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/jpeg,image/png,image/webp"; inp.multiple = destino.tipo === "parada";
  inp.onchange = async () => {
    const files = [...(inp.files || [])].slice(0, 12);
    for(const f of files){
      TR.subiendo++; tpRefrescar();
      try{
        const img = await trSubirFoto(f);
        const p = trParada(destino.id); if(!p) continue;
        const titulo = (destino.tipo === "evento" ? (p.eventos[destino.i] || {}).nombre : "") || "";
        if(destino.tipo === "evento" && p.eventos[destino.i]) p.eventos[destino.i].foto = { img, titulo };
        else (p.fotos = p.fotos || []).push({ img, titulo: "" });
        trCambio();
      }catch(e){ toast(e.message || String(e)); }
      TR.subiendo--; tpRefrescar();
    }
  };
  inp.click();
}

/* ---------- ubicación ---------- */
async function trUbicar(p){
  const q = [p.region || p.ciudad, p.pais].filter(Boolean).join(", ");
  if(!q.trim()) return toast("Escribe primero la ciudad y el país.");
  /* Dos buscadores abiertos de OpenStreetMap: si uno no responde, se prueba el otro. */
  const buscar = async () => {
    try{
      const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=es&q=" + encodeURIComponent(q));
      const j = await r.json(); if(j.length) return [Number(j[0].lat), Number(j[0].lon)];
    }catch(e){}
    const r2 = await fetch("https://photon.komoot.io/api/?limit=1&q=" + encodeURIComponent(q));
    const j2 = await r2.json(); const c = j2.features && j2.features[0] && j2.features[0].geometry.coordinates;
    return c ? [Number(c[1]), Number(c[0])] : null;
  };
  try{
    const ll = await buscar();
    if(!ll) return toast("No encontré «" + q + "». Toca el mapa para marcar el lugar.");
    p.lat = Math.round(ll[0] * 1000) / 1000; p.lon = Math.round(ll[1] * 1000) / 1000;
    trCambio(); tpRefrescar();
    if(TR.mapa) TR.mapa.setView([p.lat, p.lon], p.zona ? 6 : 9);
  }catch(e){ toast("No pude buscar el lugar. Toca el mapa para marcarlo."); }
}
function trMapaMontar(){
  const slot = document.getElementById("trMapSlot");
  const p = trParada(TR.abierta);
  if(!slot || !p) return;
  if(TR.mapaEl){ slot.replaceWith(TR.mapaEl); if(TR.mapa){ TR.mapa.invalidateSize(); trPin(p, false); } return; }
  const el = document.createElement("div"); el.className = "tr-map";
  el.innerHTML = `<div class="dsh-map-load"><span class="ld-spin"></span>Cargando mapa…</div>`;
  slot.replaceWith(el); TR.mapaEl = el;
  const cargar = typeof dshLeaflet === "function" ? dshLeaflet() : Promise.reject(new Error("No se pudo cargar el mapa"));
  cargar.then(L => {
    el.innerHTML = "";
    const m = L.map(el, { zoomControl: true, scrollWheelZoom: false, minZoom: 2 });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 14,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(m);
    m.on("click", ev => { const q = trParada(TR.abierta); if(!q) return;
      q.lat = Math.round(ev.latlng.lat * 1000) / 1000; q.lon = Math.round(ev.latlng.lng * 1000) / 1000; trCambio(); trPin(q, false);
      const a = document.querySelector('[data-tr-f="lat"]'), b = document.querySelector('[data-tr-f="lon"]'); if(a) a.value = q.lat; if(b) b.value = q.lon; });
    m.on("focus click", () => m.scrollWheelZoom.enable()); m.on("mouseout", () => m.scrollWheelZoom.disable());
    TR.mapa = m;
    setTimeout(() => { m.invalidateSize(); trPin(trParada(TR.abierta), true); }, 200);
  }).catch(err => { el.innerHTML = `<div class="dsh-map-load">${esc(err.message || "No se pudo cargar el mapa")}</div>`; TR.mapaEl = null; });
}
function trPin(p, centrar){
  if(!TR.mapa || !window.L || !p) return;
  const ok = isFinite(Number(p.lat)) && isFinite(Number(p.lon)) && !(Number(p.lat) === 0 && Number(p.lon) === 0);
  if(TR.pin){ TR.mapa.removeLayer(TR.pin); TR.pin = null; }
  if(!ok){ if(centrar) TR.mapa.setView([-15, -62], 3); return; }
  TR.pin = L.marker([p.lat, p.lon], { draggable: true, icon: L.divIcon({ className: "tr-pin", html: "<span></span>", iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(TR.mapa);
  TR.pin.on("dragend", () => { const ll = TR.pin.getLatLng(); const q = trParada(TR.abierta); if(!q) return;
    q.lat = Math.round(ll.lat * 1000) / 1000; q.lon = Math.round(ll.lng * 1000) / 1000; trCambio();
    const a = document.querySelector('[data-tr-f="lat"]'), b = document.querySelector('[data-tr-f="lon"]'); if(a) a.value = q.lat; if(b) b.value = q.lon; });
  if(centrar) TR.mapa.setView([p.lat, p.lon], p.zona ? 5 : 8);
}

/* ---------- pantalla ---------- */
function trHTML(){
  if(!TR.borrador){
    if(!TR.cargando && !TR.error) setTimeout(trCargar, 0);
    return `<div class="tr"><p class="muted tp2-vacio">${TR.error ? "⚠ " + esc(TR.error) + ` <button class="btn ghost sm" data-tr-recargar>Reintentar</button>` : "Cargando la ruta del sitio…"}</p></div>`;
  }
  return TR.abierta && trParada(TR.abierta) ? trEditorHTML(trParada(TR.abierta)) : trListaHTML();
}
function trBarraHTML(){
  const est = TR.guardando ? "Publicando…" : TR.subiendo ? "Subiendo " + TR.subiendo + " foto" + (TR.subiendo === 1 ? "" : "s") + "…"
    : TR.sucio ? "Tienes cambios sin publicar (quedan guardados en este navegador)"
    : TR.origen === "consola" && TR.actualizado ? "Publicada " + tpHace(new Date(TR.actualizado).getTime()) + " · igual a lo que se ve en el sitio"
    : "Igual a lo que se ve hoy en sarkpew1.com";
  return `<div class="tr-bar"><small class="${TR.sucio ? "tr-sucio" : "muted"}">${esc(est)}</small>
    <div class="tr-acc">${TR.sucio ? `<button class="btn ghost sm" data-tr-descartar>Descartar cambios</button>` : ""}
      <a class="btn ghost sm" href="${TR_SITIO}" target="_blank" rel="noopener">Ver en el sitio ↗</a>
      <button class="btn sm" data-tr-publicar ${!TR.sucio || TR.guardando || TR.subiendo ? "disabled" : ""}>Publicar en el sitio</button></div></div>`;
}
function trListaHTML(){
  const todas = trOrden();
  const sinFoto = todas.filter(p => !trFotos(p)), sinEnlace = todas.filter(p => trSinEnlace(p));
  const lista = TR.filtro === "sinfoto" ? sinFoto : TR.filtro === "sinenlace" ? sinEnlace : todas;
  const enc = todas.reduce((s, p) => s + (p.eventos || []).length, 0);
  const chips = [["todas", "Todas", todas.length], ["sinfoto", "Sin foto", sinFoto.length], ["sinenlace", "Sin enlace al evento", sinEnlace.length]];
  const filas = lista.map(p => {
    const anios = [...new Set((p.eventos || []).map(e => e.anio))].sort().join(" · ");
    const f = (p.fotos || [])[0] || ((p.eventos || []).find(e => e.foto) || {}).foto;
    return `<li><button class="tr-fila" data-tr-abrir="${esc(p.id)}">
      <span class="tr-fila-img">${f ? `<img src="${esc(trThumb(f.img))}" alt="" loading="lazy">` : `<i aria-hidden="true">＋</i>`}</span>
      <span class="tr-fila-t"><b>${esc(p.region || p.ciudad || "Parada sin nombre")}</b><small>${esc(p.pais || "")}${p.zona ? " · región" : ""}${p.casa ? " · casa" : ""} · ${esc(anios)}</small></span>
      <span class="tr-fila-ev">${(p.eventos || []).length} encuentro${(p.eventos || []).length === 1 ? "" : "s"}</span>
      <span class="tr-fila-est">${trFotos(p) ? `<span class="ad-st ad-on">${trFotos(p)} foto${trFotos(p) === 1 ? "" : "s"}</span>` : `<span class="ad-st ad-rev">Sin foto</span>`}
        ${trSinEnlace(p) ? `<span class="ad-st ad-off">${trSinEnlace(p)} sin enlace</span>` : ""}</span>
      <span class="tp2-atn-go" aria-hidden="true">›</span></button></li>`; }).join("");
  const linea = (TR.borrador.enLinea || []).map((e, i) => `<div class="tr-ev tr-ev-linea">
      <label class="tr-c tr-c-anio"><span>Año</span><input class="campo" type="number" min="1990" max="2100" value="${esc(e.anio)}" data-tr-l="${i}.anio"></label>
      <label class="tr-c tr-c-nom"><span>Nombre</span><input class="campo" value="${esc(e.nombre)}" maxlength="160" data-tr-l="${i}.nombre"></label>
      <label class="tr-c"><span>Países</span><input class="campo" value="${esc(e.pais || "")}" maxlength="80" data-tr-l="${i}.pais"></label>
      <label class="tr-c tr-c-url"><span>Enlace al post o página</span><input class="campo" type="url" placeholder="https://" value="${esc(e.enlace || "")}" data-tr-l="${i}.enlace"></label>
      <button class="tr-x" data-tr-quitarlinea="${i}" aria-label="Quitar ${esc(e.nombre)}">✕</button></div>`).join("");
  return `<div class="tr">
    ${trBarraHTML()}
    <div class="tr-intro"><div><h3>Ruta por Latinoamérica</h3>
      <p class="muted">${todas.length} paradas · ${enc} encuentros y murales. Agrega los viajes que faltan, sube fotos reales de tus murales y pega el enlace al post de cada evento. Nada cambia en el sitio hasta que tocas «Publicar en el sitio».</p></div>
      <button class="btn sm" data-tr-nueva>＋ Agregar viaje</button></div>
    <div class="ad-filtros">${chips.map(([v, x, n]) => `<button class="ld-camp ${TR.filtro === v ? "on" : ""}" data-tr-filtro="${v}">${esc(x)} <b>${n}</b></button>`).join("")}</div>
    <ul class="tr-lista">${filas || `<li class="muted tp2-vacio">Nada por aquí.</li>`}</ul>
    <section class="tp2-card tr-linea"><div class="tp2-ch"><div><h3>Encuentros en línea</h3><p class="muted">Salen en la cronología, sin punto en el mapa</p></div>
      <button class="btn ghost sm" data-tr-nuevalinea>＋ Agregar</button></div>${linea || `<p class="muted tp2-vacio">Ninguno.</p>`}</section>
  </div>`;
}
function trEditorHTML(p){
  setTimeout(trMapaMontar, 0);
  const n = trOrden().findIndex(x => x.id === p.id) + 1;
  const fotos = (p.fotos || []).map((f, i) => `<figure class="tr-foto">
      <img src="${esc(trThumb(f.img))}" alt="" loading="lazy">
      <input class="campo" placeholder="Título del mural" maxlength="120" value="${esc(f.titulo || "")}" data-tr-f="fotos.${i}.titulo" aria-label="Título de la foto ${i + 1}">
      <div class="tr-foto-acc">${i ? `<button class="tr-x" data-tr-mover="${i}" title="Usar como foto principal" aria-label="Usar como foto principal">★</button>` : `<span class="tr-ppal">Principal</span>`}
        <button class="tr-x" data-tr-quitarfoto="${i}" aria-label="Quitar foto ${i + 1}">✕</button></div></figure>`).join("");
  const eventos = (p.eventos || []).map((e, i) => `<div class="tr-ev">
      <label class="tr-c tr-c-anio"><span>Año</span><input class="campo" type="number" min="1990" max="2100" value="${esc(e.anio)}" data-tr-f="eventos.${i}.anio"></label>
      <label class="tr-c tr-c-nom"><span>Nombre del encuentro o mural</span><input class="campo" maxlength="160" value="${esc(e.nombre || "")}" data-tr-f="eventos.${i}.nombre"></label>
      <label class="tr-c"><span>Tipo</span><select class="campo" data-tr-f="eventos.${i}.tipo">${[...new Set(TR_TIPOS.concat(e.tipo ? [e.tipo] : []))].map(t => `<option ${t === e.tipo ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <label class="tr-c tr-c-url"><span>Enlace al post o página del evento</span><input class="campo ${trHttps(e.enlace) ? "" : "tr-mal"}" type="url" placeholder="https://www.instagram.com/p/…" value="${esc(e.enlace || "")}" data-tr-f="eventos.${i}.enlace"></label>
      <div class="tr-ev-foto">${e.foto ? `<img src="${esc(trThumb(e.foto.img))}" alt=""><button class="tr-x" data-tr-quitarevfoto="${i}" aria-label="Quitar foto del encuentro">✕</button>`
        : `<button class="btn ghost sm" data-tr-evfoto="${i}">Foto del encuentro</button>`}</div>
      <button class="tr-x tr-ev-x" data-tr-quitarev="${i}" aria-label="Quitar ${esc(e.nombre || "encuentro")}" ${p.eventos.length < 2 ? "disabled" : ""}>✕</button></div>`).join("");
  return `<div class="tr">
    ${trBarraHTML()}
    <div class="tr-ed-h"><button class="btn ghost sm" data-tr-volver>← Volver a la ruta</button><small class="muted">Parada ${n} de ${trParadas().length}</small></div>
    <div class="tp2-grid">
      <section class="tp2-card"><div class="tp2-ch"><h3>Lugar</h3></div>
        <div class="tr-form">
          <label class="tr-c"><span>Ciudad</span><input class="campo" maxlength="80" value="${esc(p.ciudad || "")}" data-tr-f="ciudad"></label>
          <label class="tr-c"><span>País</span><input class="campo" maxlength="40" list="trPaises" value="${esc(p.pais || "")}" data-tr-f="pais"></label>
          <datalist id="trPaises">${TR_PAISES.map(x => `<option value="${esc(x)}">`).join("")}</datalist>
          <label class="tr-c tr-c-ancho"><span>Región que se muestra (opcional)</span><input class="campo" maxlength="80" placeholder="Por ejemplo: Todo Chile" value="${esc(p.region || "")}" data-tr-f="region"></label>
          <label class="tr-chk"><input type="checkbox" ${p.zona ? "checked" : ""} data-tr-f="zona"> Es una región, no una ciudad exacta</label>
          <div class="tr-c-ancho tr-coord"><label class="tr-c"><span>Latitud</span><input class="campo" type="number" step="0.001" value="${esc(p.lat)}" data-tr-f="lat"></label>
            <label class="tr-c"><span>Longitud</span><input class="campo" type="number" step="0.001" value="${esc(p.lon)}" data-tr-f="lon"></label>
            <button class="btn ghost sm" data-tr-ubicar>Ubicar ciudad</button></div>
        </div></section>
      <section class="tp2-card"><div class="tp2-ch"><div><h3>Mapa</h3><p class="muted">Toca el mapa o arrastra el punto para afinar el lugar</p></div></div><div id="trMapSlot"></div></section>
      <section class="tp2-card tp2-span"><div class="tp2-ch"><div><h3>Fotos del mural</h3><p class="muted">Solo fotos reales de tus murales. La primera es la que se ve en la ficha.</p></div>
        <button class="btn sm" data-tr-fotos ${TR.subiendo ? "disabled" : ""}>${TR.subiendo ? "Subiendo…" : "Subir fotos"}</button></div>
        ${fotos ? `<div class="tr-fotos">${fotos}</div>` : `<p class="muted tp2-vacio">Esta parada todavía no tiene foto. En el sitio sale «Foto del mural en camino».</p>`}</section>
      <section class="tp2-card tp2-span"><div class="tp2-ch"><div><h3>Encuentros y murales</h3><p class="muted">El enlace activa el botón «Ver evento» en el sitio</p></div>
        <button class="btn ghost sm" data-tr-nuevoev>＋ Agregar encuentro</button></div>${eventos}</section>
    </div>
    <div class="tr-borrar">${p.casa ? "" : `<button class="btn ghost sm tr-peligro" data-tr-borrar>Eliminar esta parada</button>`}</div>
  </div>`;
}

/* ---------- edición ---------- */
function trPoner(obj, ruta, valor){
  const k = ruta.split("."); let o = obj;
  for(let i = 0; i < k.length - 1; i++){ o = o[k[i]]; if(o == null) return; }
  const ult = k[k.length - 1];
  if(valor === "" && ["region", "enlace"].includes(ult)){ if(ult === "region") delete o[ult]; else o[ult] = ""; return; }
  o[ult] = valor;
}
document.addEventListener("input", e => {
  if(state.view !== "tienda" || TP.pestana !== "ruta") return;
  const t = e.target;
  if(t.matches("[data-tr-f]")){
    const p = trParada(TR.abierta); if(!p) return;
    const f = t.dataset.trF;
    let v = t.type === "checkbox" ? t.checked : t.value;
    if(f === "lat" || f === "lon") v = t.value === "" ? "" : Number(t.value);
    if(/\.anio$/.test(f)) v = t.value === "" ? "" : Number(t.value);
    if(t.type === "checkbox" && !v) { delete p[f]; } else trPoner(p, f, v);
    if(/\.enlace$/.test(f)) t.classList.toggle("tr-mal", !trHttps(t.value));
    if((f === "lat" || f === "lon") && TR.mapa) trPin(p, false);
    trCambio();
    const bar = document.querySelector(".tr-bar"); if(bar && !bar.querySelector(".tr-sucio")) tpRefrescarSuave();
  } else if(t.matches("[data-tr-l]")){
    const [i, campo] = t.dataset.trL.split(".");
    const e2 = (TR.borrador.enLinea || [])[+i]; if(!e2) return;
    e2[campo] = campo === "anio" ? (t.value === "" ? "" : Number(t.value)) : t.value;
    trCambio();
    const bar = document.querySelector(".tr-bar"); if(bar && !bar.querySelector(".tr-sucio")) tpRefrescarSuave();
  }
});
/* Redibuja solo la barra (estado y botón Publicar) sin perder el foco del campo. */
function tpRefrescarSuave(){
  const bar = document.querySelector(".tr-bar"); if(!bar) return;
  const tmp = document.createElement("div"); tmp.innerHTML = trBarraHTML(); bar.replaceWith(tmp.firstElementChild);
}
document.addEventListener("change", e => {
  if(state.view !== "tienda" || TP.pestana !== "ruta") return;
  if(e.target.matches('[data-tr-f="zona"]')) tpRefrescar();
});
document.addEventListener("click", e => {
  if(state.view !== "tienda" || TP.pestana !== "ruta") return;
  const t = e.target, p = trParada(TR.abierta);
  if(t.closest("[data-tr-recargar]")){ TR.error = ""; trCargar(); return; }
  if(t.closest("[data-tr-publicar]")){ trPublicar(); return; }
  if(t.closest("[data-tr-descartar]")){ trDescartar(); return; }
  const fi = t.closest("[data-tr-filtro]"); if(fi){ TR.filtro = fi.dataset.trFiltro; tpRefrescar(); return; }
  const ab = t.closest("[data-tr-abrir]"); if(ab){ TR.abierta = ab.dataset.trAbrir; TR.encuadre = true; tpRefrescar(); window.scrollTo({ top: 0, behavior: "smooth" }); if(TR.mapa) setTimeout(() => trPin(trParada(TR.abierta), true), 250); return; }
  if(t.closest("[data-tr-volver]")){ TR.abierta = null; tpRefrescar(); return; }
  if(t.closest("[data-tr-nueva]")){
    const id = trSlug("viaje");
    TR.borrador.paradas.push({ id, ciudad: "", pais: "", lat: "", lon: "", eventos: [{ anio: new Date().getFullYear(), nombre: "", tipo: "Encuentro de muralismo", enlace: "" }] });
    TR.abierta = id; trCambio(); tpRefrescar();
    if(TR.mapa) setTimeout(() => trPin(trParada(id), true), 250);
    requestAnimationFrame(() => { const i = document.querySelector('[data-tr-f="ciudad"]'); if(i) i.focus(); });
    return;
  }
  if(t.closest("[data-tr-nuevalinea]")){ (TR.borrador.enLinea = TR.borrador.enLinea || []).push({ anio: new Date().getFullYear(), nombre: "", pais: "" }); trCambio(); tpRefrescar(); return; }
  const ql = t.closest("[data-tr-quitarlinea]"); if(ql){ const e2 = TR.borrador.enLinea[+ql.dataset.trQuitarlinea];
    if(!confirm("¿Quitar «" + ((e2 && e2.nombre) || "este encuentro") + "»?")) return; TR.borrador.enLinea.splice(+ql.dataset.trQuitarlinea, 1); trCambio(); tpRefrescar(); return; }
  if(!p) return;
  if(t.closest("[data-tr-ubicar]")){ trUbicar(p); return; }
  if(t.closest("[data-tr-fotos]")){ trElegirFotos({ tipo: "parada", id: p.id }); return; }
  const ev = t.closest("[data-tr-evfoto]"); if(ev){ trElegirFotos({ tipo: "evento", id: p.id, i: +ev.dataset.trEvfoto }); return; }
  const qe = t.closest("[data-tr-quitarevfoto]"); if(qe){ delete p.eventos[+qe.dataset.trQuitarevfoto].foto; trCambio(); tpRefrescar(); return; }
  const qf = t.closest("[data-tr-quitarfoto]"); if(qf){ if(!confirm("¿Quitar esta foto de la parada?")) return; p.fotos.splice(+qf.dataset.trQuitarfoto, 1); if(!p.fotos.length) delete p.fotos; trCambio(); tpRefrescar(); return; }
  const mv = t.closest("[data-tr-mover]"); if(mv){ const [f] = p.fotos.splice(+mv.dataset.trMover, 1); p.fotos.unshift(f); trCambio(); tpRefrescar(); return; }
  if(t.closest("[data-tr-nuevoev]")){ p.eventos.push({ anio: new Date().getFullYear(), nombre: "", tipo: "Encuentro de muralismo", enlace: "" }); trCambio(); tpRefrescar(); return; }
  const qv = t.closest("[data-tr-quitarev]"); if(qv){ const e2 = p.eventos[+qv.dataset.trQuitarev];
    if(p.eventos.length < 2 || !confirm("¿Quitar «" + (e2.nombre || "este encuentro") + "»?")) return; p.eventos.splice(+qv.dataset.trQuitarev, 1); trCambio(); tpRefrescar(); return; }
  if(t.closest("[data-tr-borrar]")){
    if(!confirm("¿Eliminar la parada «" + (p.region || p.ciudad || "sin nombre") + "» con todos sus encuentros?\n\nEn el sitio desaparece cuando publiques.")) return;
    TR.borrador.paradas = TR.borrador.paradas.filter(x => x.id !== p.id); TR.abierta = null; trCambio(); tpRefrescar(); return;
  }
});
