/* ===========================================================
   ANIMA STUDIO · Pulso del Taller (portada de la versión 2027)

   Lo que pide atención hoy, armado solo a partir de tus datos:
   - Tareas sugeridas: cada "revisión" (automatización) mira una parte
     del negocio (solicitudes, entregas, cotizaciones, cobros, tareas,
     tienda, anuncios) y propone qué hacer. Cada sugerencia se abre,
     se convierte en tarea o se deja para mañana.
   - Rituales (automatizaciones): las revisiones corren solas al abrir la app,
     cada 10 minutos mientras está abierta y al volver a la pestaña.
     Cada una se puede apagar. No escriben nada en la base: solo leen
     lo que ya está cargado. Crear una tarea siempre lo decide el Alma.
   - Buscador (Ctrl K): salta a cualquier pantalla, trabajo o vínculo.

   Se carga ANTES que anima.js: aquí solo se declaran funciones y
   escuchas; nada corre hasta que anima.js dibuja.
   =========================================================== */

const HOY = { corridas: {}, ultima: 0, firma: "", timer: null, buscar: { abierto: false, q: "", sel: 0 } };

/* ---------- preferencias locales (por Alma) ---------- */
function hoyKey(k){ const a = me(); return "anima_hoy_" + k + "_" + (a.almaId || a.id || "guest"); }
function hoyLeer(k, def){ try{ const v = JSON.parse(localStorage.getItem(hoyKey(k))); return v == null ? def : v; }catch(e){ return def; } }
function hoyGuardar(k, v){ try{ localStorage.setItem(hoyKey(k), JSON.stringify(v)); }catch(e){} }
function hoyIsoHoy(){ return isoDay(new Date()); }
function hoyDiasEntre(desde, hasta){ return Math.round((new Date(hasta + "T12:00:00") - new Date(desde + "T12:00:00")) / 864e5); }
function hoyCorto(iso){ try{ return tallerDate(iso); }catch(e){ return iso; } }
const hoyPlural = (n, una, varias) => n + " " + (n === 1 ? una : varias);

/* ---------- las revisiones ----------
   Cada una devuelve sugerencias { id, nivel, ico, t, d, ir, abrir, tarea }.
   nivel: "alto" (rojo), "medio" (ámbar), "bajo" (gris).
   ir: vista a la que lleva · abrir: ["proj", índice] para abrir el trabajo.
   tarea: datos para precargar "Crear tarea". */
const HOY_REVISIONES = [
  { k: "solicitudes", t: "Solicitudes sin responder", d: "Avisa cuando llegan formularios nuevos al Centro de clientes.",
    correr(a){
      if(typeof leadsList !== "function" || typeof CC === "undefined" || !Array.isArray(CC.leads)) return null;
      const nuevas = leadsList().filter(l => l.status === "nuevo");
      if(!nuevas.length) return { res: "Al día: ninguna solicitud nueva.", sug: [] };
      const vieja = nuevas.reduce((m, l) => { const t = new Date(l.lead_created_at || l.created_at || Date.now()).getTime(); return t < m.t ? { t, l } : m; }, { t: Date.now(), l: nuevas[0] });
      const horas = Math.max(0, Math.round((Date.now() - vieja.t) / 36e5));
      const espera = horas >= 48 ? "hace " + Math.round(horas / 24) + " días" : horas >= 1 ? "hace " + horas + " h" : "recién";
      const nombre = (vieja.l.full_name || vieja.l.name || vieja.l.nombre || "").split(" ")[0];
      return { res: hoyPlural(nuevas.length, "solicitud nueva", "solicitudes nuevas") + ".",
        sug: [{ id: "leads", nivel: horas >= 24 ? "alto" : "medio", ico: "✉",
          t: hoyPlural(nuevas.length, "solicitud espera", "solicitudes esperan") + " respuesta",
          d: "La más antigua" + (nombre ? ", de " + nombre + "," : "") + " llegó " + espera + ". Responder rápido sube las opciones de cerrar.",
          ir: "centro", tarea: { t: "Responder " + hoyPlural(nuevas.length, "solicitud", "solicitudes"), pr: horas >= 24 ? "Urgente" : "Alta" } }] };
    } },
  { k: "entregas", t: "Vigilar entregas", d: "Trabajos atrasados y entregas de los próximos 3 días.",
    correr(a){
      const hoy = hoyIsoHoy(), sug = [];
      (a.projects || []).forEach((p, i) => {
        if(projectArchived(p)) return;
        const f = flowOf(p.st); if(f === "Entregado" || f === "Cerrado" || f === "Cotizando" || !p.due) return;
        const dias = hoyDiasEntre(hoy, String(p.due).slice(0, 10));
        if(dias < 0) sug.push({ id: "late:" + (p._id || p.id || i), nivel: "alto", ico: "⌛", t: "“" + (p.t || "Trabajo") + "” está atrasado",
          d: "La entrega era el " + hoyCorto(p.due) + (p.client ? " · " + p.client : "") + ". Mueve la fecha o avisa al cliente.", abrir: ["proj", i],
          tarea: { t: "Ponerse al día con " + (p.t || "el trabajo"), pr: "Urgente", project: p.t || "" } });
        else if(dias <= 3) sug.push({ id: "soon:" + (p._id || p.id || i) + ":" + p.due, nivel: "medio", ico: "◷",
          t: "“" + (p.t || "Trabajo") + "” se entrega " + (dias === 0 ? "hoy" : dias === 1 ? "mañana" : "en " + dias + " días"),
          d: "Avance " + clampPct(p.pct) + "%" + (p.client ? " · " + p.client : "") + ".", abrir: ["proj", i],
          tarea: { t: "Terminar " + (p.t || "el trabajo"), pr: "Alta", due: String(p.due).slice(0, 10), project: p.t || "" } });
      });
      const late = sug.filter(s => s.nivel === "alto").length;
      return { res: sug.length ? (late ? hoyPlural(late, "atrasado", "atrasados") + " · " : "") + hoyPlural(sug.length - late, "entrega cerca", "entregas cerca") + "." : "Sin atrasos ni entregas próximas.", sug };
    } },
  { k: "cotizaciones", t: "Seguimiento de cotizaciones", d: "Trabajos en Cotizando hace más de 5 días sin respuesta.",
    correr(a){
      const hoy = hoyIsoHoy(), sug = [];
      (a.projects || []).forEach((p, i) => {
        if(projectArchived(p) || flowOf(p.st) !== "Cotizando") return;
        const c = projectDate(p, "created"); if(!c) return;
        const dias = hoyDiasEntre(String(c).slice(0, 10), hoy);
        if(dias >= 5 && dias <= 60) sug.push({ id: "cot:" + (p._id || p.id || i), nivel: dias >= 14 ? "medio" : "bajo", ico: "₵",
          t: "Pregunta por la cotización de “" + (p.t || "Trabajo") + "”",
          d: "Lleva " + dias + " días cotizando" + (p.client ? " con " + p.client : "") + (projectMoney(p).budget ? " · " + money(projectMoney(p).budget) : "") + ".",
          abrir: ["proj", i], tarea: { t: "Seguimiento a la cotización de " + (p.client || p.t || "cliente"), pr: "Media", project: p.t || "" } });
      });
      return { res: sug.length ? hoyPlural(sug.length, "cotización espera", "cotizaciones esperan") + " seguimiento." : "Ninguna cotización estancada.", sug };
    } },
  { k: "cobros", t: "Recordar cobros", d: "Trabajos entregados con saldo por cobrar.",
    correr(a){
      const sug = []; let total = 0;
      (a.projects || []).forEach((p, i) => {
        const f = flowOf(p.st); if(!projectAprobado(p) || (f !== "Entregado" && f !== "Cerrado") || p.archive === "Archivado") return;
        const m = projectMoney(p); if(m.balance <= 0) return;
        total += m.balance;
        sug.push({ id: "cobro:" + (p._id || p.id || i), nivel: "medio", ico: "🌱", t: "Cobra el saldo de “" + (p.t || "Trabajo") + "”",
          d: "Faltan " + money(m.balance) + " de " + money(m.budget) + (p.client ? " · " + p.client : "") + ".", abrir: ["proj", i],
          tarea: { t: "Cobrar saldo de " + (p.t || "trabajo"), pr: "Alta", project: p.t || "" } });
      });
      return { res: sug.length ? money(total) + " por cobrar en " + hoyPlural(sug.length, "trabajo", "trabajos") + "." : "Nada por cobrar de trabajos entregados.", sug };
    } },
  { k: "tareas", t: "Tareas vencidas", d: "Tareas con fecha pasada que siguen abiertas.",
    correr(a){
      const hoy = hoyIsoHoy();
      const venc = (a.tasks || []).filter(t => t.due && String(t.due).slice(0, 10) < hoy && t.st !== "Finalizada" && t.st !== "Archivada");
      if(!venc.length) return { res: "Ninguna tarea vencida.", sug: [] };
      return { res: hoyPlural(venc.length, "tarea vencida", "tareas vencidas") + ".",
        sug: [{ id: "tareas:" + venc.length, nivel: "medio", ico: "✓", t: hoyPlural(venc.length, "tarea quedó", "tareas quedaron") + " con la fecha pasada",
          d: venc.slice(0, 3).map(t => t.t).join(" · ") + (venc.length > 3 ? " y más" : "") + ". Termínalas o dales fecha nueva.", ir: "tareas" }] };
    } },
  { k: "tienda", t: "Tienda web", d: "Pedidos pagados por despachar, pagos por revisar y stock bajo.",
    correr(a){
      if(typeof tpAtencion !== "function" || typeof TP === "undefined" || !TP.datos) return null;
      const at = tpAtencion(), sug = [];
      const desp = at.filter(x => x.tipo === "despachar"), rev = at.filter(x => x.tipo === "revisar" || x.tipo === "sinstock"), stock = at.filter(x => x.tipo === "agotado" || x.tipo === "bajo");
      if(desp.length) sug.push({ id: "tp-desp:" + desp.map(x => x.p.numero).join(","), nivel: "alto", ico: "▤", t: hoyPlural(desp.length, "pedido pagado espera", "pedidos pagados esperan") + " despacho",
        d: desp.slice(0, 2).map(x => x.det).join(" · ") + ".", ir: "tienda", tarea: { t: "Despachar " + hoyPlural(desp.length, "pedido", "pedidos") + " de la tienda", pr: "Alta" } });
      if(rev.length) sug.push({ id: "tp-rev:" + rev.length, nivel: "alto", ico: "!", t: hoyPlural(rev.length, "pedido necesita", "pedidos necesitan") + " revisión", d: rev.slice(0, 2).map(x => x.txt + ": " + x.det).join(" · ") + ".", ir: "tienda" });
      if(stock.length) sug.push({ id: "tp-stock:" + stock.length, nivel: "bajo", ico: "▦", t: hoyPlural(stock.length, "producto con poco stock", "productos con poco stock"), d: stock.slice(0, 3).map(x => x.det).join(" · ") + ".", ir: "tienda" });
      return { res: at.length ? hoyPlural(desp.length, "pedido por despachar", "pedidos por despachar") + (stock.length ? " · " + hoyPlural(stock.length, "aviso", "avisos") + " de stock" : "") + "." : "Tienda al día.", sug };
    } },
  { k: "anuncios", t: "Anuncios", d: "Anuncios rechazados, con fatiga o que gastan sin traer clientes (últimos 7 días).",
    correr(a){
      if(typeof adAlertas !== "function" || typeof AD === "undefined" || !AD.con) return null;
      let al = [];
      try{ al = adAlertas(adPeriodo({ rango: "7" })).filter(x => x.id && (x.nivel === "critico" || x.nivel === "alto")); }catch(e){ return null; }
      return { res: al.length ? hoyPlural(al.length, "anuncio pide", "anuncios piden") + " atención." : "Anuncios sin alertas fuertes.",
        sug: al.slice(0, 3).map(x => ({ id: "ad:" + x.id + ":" + x.t, nivel: x.nivel === "critico" ? "alto" : "medio", ico: "◎", t: x.t, d: x.d, ir: "anuncios" })) };
    } }
];

function hoyActiva(k){ const off = hoyLeer("apagadas", []); return !off.includes(k); }
function hoyToggle(k){ const off = hoyLeer("apagadas", []); const i = off.indexOf(k); if(i >= 0) off.splice(i, 1); else off.push(k); hoyGuardar("apagadas", off); hoyCorrer(true); }

/* Corre las revisiones activas. Rápido: solo lee lo que ya está en memoria. */
function hoyCorrer(redibujar){
  const a = me(); HOY.corridas = {};
  for(const r of HOY_REVISIONES){
    if(!hoyActiva(r.k)) continue;
    let out = null;
    try{ out = r.correr(a); }catch(e){ console.warn("ANIMA · revisión", r.k, e); }
    HOY.corridas[r.k] = out ? { ...out, hora: Date.now() } : { res: "Esperando datos…", sug: [], hora: Date.now(), espera: true };
  }
  HOY.ultima = Date.now();
  if(redibujar && state.view === "hoy") renderView();
  try{ renderNav(); }catch(e){}
}
/* Sugerencias visibles: las activas que no se dejaron para después. */
function hoySugerencias(){
  const pos = hoyLeer("pospuestas", {}), hoy = hoyIsoHoy(), out = [];
  let limpio = false;
  for(const k in pos) if(pos[k] < hoy){ delete pos[k]; limpio = true; }
  if(limpio) hoyGuardar("pospuestas", pos);
  for(const r of HOY_REVISIONES){ const c = HOY.corridas[r.k]; if(c && c.sug) c.sug.forEach(s => { if(!pos[s.id]) out.push({ ...s, rev: r.k }); }); }
  const orden = { alto: 0, medio: 1, bajo: 2 };
  return out.sort((x, y) => orden[x.nivel] - orden[y.nivel]);
}
function hoyBadge(){
  if(!HOY.ultima) return "";
  const n = hoySugerencias().filter(s => s.nivel === "alto").length;
  return n ? `<span class="nav-badge hoy-badge" title="${n} urgente${n === 1 ? "" : "s"}">${n > 9 ? "9+" : n}</span>` : "";
}
function hoyPosponer(id){ const pos = hoyLeer("pospuestas", {}); const d = new Date(); d.setDate(d.getDate() + 1); pos[id] = isoDay(d); hoyGuardar("pospuestas", pos); renderView(); renderNav(); toast("Listo, te lo vuelvo a mostrar mañana."); }

/* Trae en segundo plano lo que la portada necesita y aún no está. */
function hoyTraer(){
  const a = me(); if(!a.live || !Cloud.enabled) return;
  const esperar = [];
  if(typeof TP !== "undefined" && TP.conectada === undefined && !TP.cargando && typeof tpCargar === "function") esperar.push(tpCargar(true));
  if(typeof AD !== "undefined" && AD.con === undefined && !AD.loading && typeof loadAds === "function") esperar.push(loadAds());
  if(esperar.length) Promise.allSettled(esperar).then(() => hoyCorrer(true));
}
/* Flujo del Taller: el camino de cada trabajo, de la solicitud al cobro.
   Cada tramo muestra cuántos hay ahí ahora y lleva a su pantalla. */
function hoyFlujo(a){
  const ps = (a.projects || []).filter(p => !projectArchived(p) || flowOf(p.st) === "Entregado");
  const en = st => ps.filter(p => flowOf(p.st) === st).length;
  const cobrar = (a.projects || []).filter(p => projectAprobado(p) && ["Entregado", "Cerrado"].includes(flowOf(p.st)) && p.archive !== "Archivado" && projectMoney(p).balance > 0).length;
  const nuevas = (typeof leadsPendientes === "function") ? leadsPendientes() : 0;
  const tramos = [["Solicitudes", nuevas, "centro"], ["Cotizando", en("Cotizando"), "proyectos"], ["Aprobado", en("Aprobado"), "proyectos"],
    ["En producción", en("En producción"), "proyectos"], ["Revisión", en("Revisión"), "proyectos"], ["Entregado", en("Entregado"), "proyectos"], ["Por cobrar", cobrar, "finanzas"]];
  return `<div class="card s12 hoy-flujo"><div class="section-title"><h2>Flujo del Taller</h2><div class="spacer"></div><small class="muted">De la solicitud al cobro</small></div>
    <div class="hf-row">${tramos.map(([t, n, go], i) => `<button type="button" class="hf-step ${n ? "on" : ""}" data-view="${go}" style="--i:${i}"><b>${n}</b><span>${esc(t)}</span></button>`).join('<span class="hf-line" aria-hidden="true"></span>')}</div></div>`;
}
/* Pulso: cuatro cifras del momento. */
function hoyPulso(a){
  const activos = (a.projects || []).filter(p => projectAprobado(p) && !projectArchived(p) && !["Entregado", "Cerrado"].includes(flowOf(p.st)));
  const porCobrar = (a.projects || []).filter(p => projectAprobado(p) && p.archive !== "Archivado").reduce((s, p) => s + projectMoney(p).balance, 0);
  const cotiz = (a.projects || []).filter(p => !projectAprobado(p) && !projectArchived(p));
  const nuevas = (typeof leadsPendientes === "function") ? leadsPendientes() : 0;
  const tile = (v, l, go) => `<button type="button" class="hoy-tile" data-view="${go}"><b>${v}</b><span>${esc(l)}</span></button>`;
  return `<div class="card s12 hoy-pulso">${tile(nuevas, nuevas === 1 ? "solicitud nueva" : "solicitudes nuevas", "centro")}${tile(activos.length, activos.length === 1 ? "trabajo en curso" : "trabajos en curso", "proyectos")}${tile(cotiz.length, "cotizando", "proyectos")}${tile(esc(money(porCobrar)), "por cobrar", "finanzas")}</div>`;
}
function hoyTareasDelDia(a){
  const hoy = hoyIsoHoy(), order = { "Urgente": 0, "Alta": 1, "Media": 2, "Baja": 3 };
  const abiertas = (a.tasks || []).map((t, i) => ({ t, i })).filter(o => o.t.st !== "Finalizada" && o.t.st !== "Archivada");
  const foco = abiertas.filter(o => (o.t.due && String(o.t.due).slice(0, 10) <= hoy) || o.t.pr === "Urgente" || o.t.pr === "Alta")
    .sort((x, y) => (order[x.t.pr] ?? 2) - (order[y.t.pr] ?? 2)).slice(0, 6);
  const filas = foco.map(({ t, i }) => `<div class="tk-row"><button class="tk-check" data-tdone="${i}" title="Marcar finalizada"></button><span class="tk-prio ${taskPrioClass(t.pr)}"></span><div class="grow"><b>${esc(t.t)}</b>${t.due ? `<br><small class="muted">⌛ ${esc(tallerDate(t.due))}</small>` : ""}</div></div>`).join("");
  return `<div class="card s6 hoy-tareas"><div class="section-title"><h2>Tus tareas para hoy</h2><div class="spacer"></div><button class="btn ghost sm" data-view="tareas">Ver todas</button></div>
    ${filas || `<p class="muted" style="font-size:13px">${abiertas.length ? "Nada urgente ni con fecha de hoy." : "Sin tareas abiertas."}</p>`}
    <button class="btn sm" data-add="tarea" style="margin-top:10px">＋ Nueva tarea</button></div>`;
}
function hoyHace(t){ const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? "recién" : m < 60 ? "hace " + m + " min" : "hace " + Math.round(m / 60) + " h"; }
function hoyAutomatizaciones(){
  const filas = HOY_REVISIONES.map(r => { const on = hoyActiva(r.k), c = HOY.corridas[r.k];
    return `<div class="hoy-auto-row ${on ? "" : "off"}"><div class="grow"><b>${esc(r.t)}</b><small class="muted">${esc(on ? (c ? c.res : "Esperando datos…") : r.d)}</small></div>
      <label class="hoy-switch" title="${on ? "Apagar" : "Encender"}"><input type="checkbox" data-hoyauto="${r.k}" ${on ? "checked" : ""}><span></span></label></div>`; }).join("");
  const vivas = HOY_REVISIONES.filter(r => hoyActiva(r.k)).length;
  return `<div class="card s6 hoy-auto"><div class="section-title"><h2>Rituales del Taller</h2><div class="spacer"></div><span class="hoy-vivo" title="${HOY.ultima ? "Última vuelta " + hoyHace(HOY.ultima) : ""}"><i></i>${vivas} en marcha</span><button class="ia" data-hoyrecorrer title="Revisar ahora">↻</button></div>
    <p class="muted" style="font-size:12.5px;margin:0 0 8px">Revisiones que el Taller hace solo al abrir ANIMA y cada 10 minutos${HOY.ultima ? " (la última, " + hoyHace(HOY.ultima) + ")" : ""}. Solo leen: nada cambia sin ti.</p>${filas}</div>`;
}
function hoySugHTML(s, i){
  const abrir = s.abrir ? `data-hoyabrir="${i}"` : `data-view="${s.ir || "hoy"}"`;
  return `<div class="hoy-item n-${s.nivel}"><span class="hoy-ico">${esc(s.ico || "•")}</span>
    <div class="grow"><b>${esc(s.t)}</b><small>${esc(s.d || "")}</small></div>
    <div class="hoy-acts"><button class="btn sm" ${abrir}>Abrir</button>${s.tarea ? `<button class="btn ghost sm" data-hoytarea="${i}" title="Convertir en tarea">＋ Tarea</button>` : ""}<button class="btn ghost sm" data-hoyposp="${i}" title="Volver a mostrar mañana">Mañana</button></div></div>`;
}
function vHoy(a){
  if(!HOY.ultima || Date.now() - HOY.ultima > 6e4) hoyCorrer(false);
  if(typeof cargarNegocio === "function") cargarNegocio().then(hoyTraer);
  const nombre = (a.name || "Alma").split(" ")[0];
  const fecha = new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
  const sug = hoySugerencias(); HOY.vistas = sug;
  const alto = sug.filter(s => s.nivel === "alto").length;
  const resto = sug.length - alto;
  const linea = !sug.length ? "Tu Taller está al día. Buen momento para crear."
    : alto ? hoyPlural(alto, "cosa urgente", "cosas urgentes") + (resto ? " y " + hoyPlural(resto, "sugerencia más", "sugerencias más") : "") + " para hoy."
    : hoyPlural(resto, "sugerencia", "sugerencias") + " para hoy.";
  const head = `<div class="card s12 hoy-head"><div><small class="muted" style="text-transform:capitalize">${esc(fecha)}</small><h2>Hola, ${esc(nombre)}</h2><p class="muted">${esc(linea)}</p></div>
    <div class="hoy-head-acts"><button class="btn ghost sm" data-buscar>⌕ Buscar</button><button class="btn sm" data-add="proyecto">＋ Trabajo</button></div></div>`;
  const lista = `<div class="card s12 hoy-sug"><div class="section-title"><h2>Lo que pide tu Taller</h2><div class="spacer"></div><small class="muted">${sug.length || ""}</small></div>
    ${sug.length ? sug.map(hoySugHTML).join("") : `<p class="muted" style="font-size:13px">Tu Taller está en calma. Cuando llegue una solicitud, se acerque una entrega o falte un cobro, aparecerá aquí.</p>`}</div>`;
  const nuevo = !(a.projects || []).length && !(a.tasks || []).length
    ? `<div class="card s12"><h2 style="font-size:15px">Para empezar</h2><p class="muted" style="font-size:13px">Crea tu primer trabajo o tu primera tarea, y el Taller empezará a sugerirte qué hacer cada día.</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn sm" data-add="proyecto">＋ Primer trabajo</button><button class="btn ghost sm" data-add="tarea">＋ Primera tarea</button><button class="btn ghost sm" data-view="portafolio">Subir obras</button></div></div>` : "";
  return `<div class="grid hoy">${head}${nuevo}${hoyFlujo(a)}${hoyPulso(a)}${lista}${hoyTareasDelDia(a)}${hoyAutomatizaciones()}</div>`;
}

/* Revisión periódica: cada 10 minutos y al volver a la pestaña. Redibuja
   solo si cambió algo y nadie está escribiendo. */
function hoyFirma(){ return hoySugerencias().map(s => s.id).join("|") + "#" + Object.values(HOY.corridas).map(c => c.res).join("|"); }
function hoyLatido(){
  const antes = HOY.firma; hoyCorrer(false); HOY.firma = hoyFirma();
  if(state.view !== "hoy" || antes === HOY.firma) return;
  const f = document.activeElement;
  if(f && f.closest && f.closest("#view") && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return;
  renderView();
}
function hoyIniciar(){
  if(HOY.timer) return;
  HOY.timer = setInterval(hoyLatido, 10 * 60 * 1000);
  setTimeout(hoyLatido, 4000);           // primera pasada cuando ya llegaron las solicitudes
  document.addEventListener("visibilitychange", () => { if(!document.hidden && Date.now() - HOY.ultima > 6e4) hoyLatido(); });
}

/* ===========================================================
   BUSCADOR (Ctrl K): pantallas, trabajos, vínculos y tareas.
   =========================================================== */
function hoyBuscables(){
  const a = me(), out = [];
  navSections().forEach(k => moradaKids(k).forEach(c => out.push({ t: c.t, s: MORADA_LABEL[k] || navMeta(k).t, ico: c.ico, go: c.v })));
  if(isCreator && !state.viewAs){ out.push({ t: "Consola", s: "Creador", ico: "⬡", go: "consola" }, { t: "Personalizar", s: "Creador", ico: "⚙", go: "config" }); }
  (a.projects || []).forEach((p, i) => { if(p.t) out.push({ t: p.t, s: "Trabajo · " + flowOf(p.st) + (p.client ? " · " + p.client : ""), ico: "◷", proj: i }); });
  (a.clients || []).forEach((c, i) => { const n = c.name || c.n; if(n) out.push({ t: n, s: "Vínculo", ico: "☺", vin: i }); });
  (a.tasks || []).forEach(t => { if(t.t && t.st !== "Archivada") out.push({ t: t.t, s: "Tarea · " + (t.st || "Pendiente"), ico: "✓", go: "tareas" }); });
  return out;
}
const hoyNorm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function hoyResultados(){
  const q = hoyNorm(HOY.buscar.q).trim(), todo = hoyBuscables();
  if(!q) return todo.filter(x => x.go).slice(0, 12);
  return todo.map(x => { const t = hoyNorm(x.t), s = hoyNorm(x.s); const p = t.startsWith(q) ? 0 : t.includes(q) ? 1 : s.includes(q) ? 2 : -1; return { x, p }; })
    .filter(o => o.p >= 0).sort((a, b) => a.p - b.p).slice(0, 14).map(o => o.x);
}
function hoyBuscarPintar(){
  const box = document.getElementById("buscarLista"); if(!box) return;
  const r = hoyResultados(); HOY.buscar.res = r; HOY.buscar.sel = Math.min(HOY.buscar.sel, Math.max(0, r.length - 1));
  box.innerHTML = r.length ? r.map((x, i) => `<button type="button" class="bq-item ${i === HOY.buscar.sel ? "on" : ""}" data-bqi="${i}"><span class="bq-ico">${esc(x.ico || "•")}</span><span class="grow"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span></button>`).join("")
    : `<p class="muted" style="padding:14px;font-size:13px">Nada con “${esc(HOY.buscar.q)}”.</p>`;
}
function hoyBuscarAbrir(){
  let m = document.getElementById("buscarModal");
  if(!m){ m = document.createElement("div"); m.id = "buscarModal"; m.className = "bq-modal";
    m.innerHTML = `<div class="bq-box" role="dialog" aria-label="Buscar"><input id="buscarQ" placeholder="Busca una pantalla, trabajo, vínculo o tarea…" autocomplete="off"><div class="bq-lista" id="buscarLista"></div><small class="muted bq-pie">↑ ↓ para moverte · Enter para abrir · Esc para cerrar</small></div>`;
    document.body.appendChild(m); }
  HOY.buscar = { abierto: true, q: "", sel: 0 }; m.classList.add("open");
  const i = document.getElementById("buscarQ"); i.value = ""; hoyBuscarPintar(); setTimeout(() => i.focus(), 20);
}
function hoyBuscarCerrar(){ const m = document.getElementById("buscarModal"); if(m) m.classList.remove("open"); HOY.buscar.abierto = false; }
function hoyBuscarIr(i){
  const x = (HOY.buscar.res || [])[i]; if(!x) return; hoyBuscarCerrar();
  if(x.proj != null){ go("proyectos"); openDetail("proj", x.proj); }
  else if(x.vin != null){ go("clientes"); openDetail("vin", x.vin); }
  else go(x.go);
}
function hoyAbrirSug(i){ const s = (HOY.vistas || [])[i]; if(!s) return;
  if(s.abrir && s.abrir[0] === "proj"){ go("proyectos"); openDetail("proj", s.abrir[1]); } else go(s.ir || "hoy"); }
function hoyCrearTarea(i){ const s = (HOY.vistas || [])[i]; if(!s || !s.tarea) return; openRecord("tarea", null, { st: "Pendiente", ...s.tarea }); }

document.addEventListener("click", e => {
  const t = e.target; if(!t.closest) return;
  if(t.closest("[data-buscar]")){ e.preventDefault(); hoyBuscarAbrir(); return; }
  const bq = t.closest("[data-bqi]"); if(bq){ hoyBuscarIr(+bq.dataset.bqi); return; }
  if(t.id === "buscarModal"){ hoyBuscarCerrar(); return; }
  const ab = t.closest("[data-hoyabrir]"); if(ab){ hoyAbrirSug(+ab.dataset.hoyabrir); return; }
  const ta = t.closest("[data-hoytarea]"); if(ta){ hoyCrearTarea(+ta.dataset.hoytarea); return; }
  const po = t.closest("[data-hoyposp]"); if(po){ const s = (HOY.vistas || [])[+po.dataset.hoyposp]; if(s) hoyPosponer(s.id); return; }
  if(t.closest("[data-hoyrecorrer]")){ hoyCorrer(true); hoyTraer(); toast("Revisado recién."); return; }
});
document.addEventListener("change", e => { const el = e.target; if(el && el.matches && el.matches("[data-hoyauto]")) hoyToggle(el.dataset.hoyauto); });
document.addEventListener("input", e => { if(e.target && e.target.id === "buscarQ"){ HOY.buscar.q = e.target.value; HOY.buscar.sel = 0; hoyBuscarPintar(); } });
document.addEventListener("keydown", e => {
  if((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches("[data-reino]")){ e.preventDefault(); e.target.click(); return; }
  if((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")){ e.preventDefault(); HOY.buscar.abierto ? hoyBuscarCerrar() : hoyBuscarAbrir(); return; }
  if(!HOY.buscar.abierto) return;
  if(e.key === "Escape"){ hoyBuscarCerrar(); return; }
  const n = (HOY.buscar.res || []).length; if(!n) return;
  if(e.key === "ArrowDown"){ e.preventDefault(); HOY.buscar.sel = (HOY.buscar.sel + 1) % n; hoyBuscarPintar(); }
  else if(e.key === "ArrowUp"){ e.preventDefault(); HOY.buscar.sel = (HOY.buscar.sel - 1 + n) % n; hoyBuscarPintar(); }
  else if(e.key === "Enter"){ e.preventDefault(); hoyBuscarIr(HOY.buscar.sel); }
});
