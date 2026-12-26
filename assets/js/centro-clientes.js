/* ===========================================================
   ANIMA STUDIO — Centro de clientes (Taller)
   -----------------------------------------------------------
   Las solicitudes que la gente deja en los formularios de los
   anuncios de Meta entran solas aquí (tabla client_leads,
   migración 0134). El Alma lee la solicitud, la confirma y abre
   WhatsApp con el mensaje ya escrito; al confirmar, la persona
   queda también como Vínculo.

   CÓMO LLEGAN
   - Edge Function `meta-leads`: el cron de la base la llama cada
     5 min, el botón «Traer ahora» también, y si se configura el
     webhook de Meta llega al instante.
   - STUDIO escucha los INSERT por Realtime: aviso, contador en el
     menú y la lista al día sin recargar.
   - Plan B sin conexión: importar el CSV que descarga el Centro de
     clientes potenciales de Meta (UTF-16 con tabulaciones).

   LO QUE NO SE GUARDA EN EL TELÉFONO
   `save()` vuelca todo `state` a localStorage. Por eso las
   solicitudes (datos personales de terceros) y la conexión viven
   en `CC`, en memoria, y el token que se pega al conectar va
   directo a la función y no se guarda en ninguna parte del
   navegador. En `state` solo quedan filtros de la pantalla.

   PERSONAS Y ETIQUETAS
   Quien llenó el formulario varias veces (mismo teléfono, correo o nombre
   completo) se ve como una sola persona, con su historial de envíos; en la
   base cada envío sigue siendo su fila. Las etiquetas son de la persona y
   se guardan en `tags` de cada envío (migración 0150).

   Se carga ANTES que anima.js: aquí solo se declaran funciones.
   =========================================================== */

const CC = { leads: undefined, conn: undefined, loading: false, busy: "", pick: null, draft: null, connectOpen: false, tplOpen: false,
             q: "", ciudad: "", origen: "", fecha: "", campana: "", etiqueta: "", desde: "", hasta: "",
             edit: false, nuevo: false, propios: new Set(),
             sel: new Set(), alias: new Map(), resto: [], vincPedidos: new Set(), campEdit: null, atrib: null, ver: 0, pers: null };

/* Rango de días: se mide en días del calendario local, no en horas. */
const LEAD_FECHAS = [
  ["hoy", "Hoy"], ["ayer", "Ayer"], ["3", "Últimos 3 días"], ["7", "Últimos 7 días"], ["14", "Últimos 14 días"],
  ["30", "Últimos 30 días"], ["90", "Últimos 90 días"], ["mes", "Este mes"], ["mesant", "Mes pasado"],
  ["anio", "Este año"], ["rango", "Elegir fechas…"]
];
/* Cuántas filas se dibujan de una vez: con miles de solicitudes la lista entera
   haría lenta la pantalla en el teléfono. «Ver más» suma otro tramo. */
const LEAD_TRAMO = 200;
/* La base entrega como mucho 1000 filas por consulta: se piden por páginas. */
const LEAD_PAGINA = 1000, LEAD_MAX = 50000;
/* Los periodos que se ven como botones, siempre a la vista (los demás siguen
   funcionando si quedaron guardados). */
const LEAD_FECHAS_BOTONES = [
  ["", "Todo"], ["hoy", "Hoy"], ["ayer", "Ayer"], ["7", "7 días"], ["30", "30 días"],
  ["mes", "Este mes"], ["mesant", "Mes pasado"], ["anio", "Este año"], ["rango", "📅 Elegir fechas"]
];
const LEAD_SIN_CAMPANA = "__sin";

/* Etapas como en el Centro de clientes potenciales de Meta (migración 0135). */
const LEAD_ETAPAS = [
  ["nuevo",      "Nueva",         "lb-nuevo"],
  ["revisado",   "Por responder", "lb-rev"],
  ["contactado", "Contactada",    "lb-con"],
  ["cotizado",   "Cotizada",      "lb-cot"],
  ["ganado",     "Ganada",        "lb-won"],
  ["descartado", "Descartada",    "lb-off"]
];
const LEAD_ESTADOS = Object.fromEntries(LEAD_ETAPAS.map(([k, t, cls], i) => [k, { t, cls, i }]));
/* Pestañas de arriba: filtran por etapa. «Activas» es todo menos lo descartado. */
const LEAD_TABS = [
  ["activas", "Activas", l => l.status !== "descartado"],
  ["nuevo", "Nuevas", l => l.status === "nuevo"],
  ["revisado", "Por responder", l => l.status === "revisado"],
  ["contactado", "Contactadas", l => l.status === "contactado"],
  ["cotizado", "Cotizadas", l => l.status === "cotizado"],
  ["ganado", "Ganadas", l => l.status === "ganado"],
  ["descartado", "Descartadas", l => l.status === "descartado"]
];
const LEAD_ORDEN = [
  ["recientes", "Más recientes"], ["actividad", "Última actividad"], ["antiguas", "Más antiguas"],
  ["envios", "Más envíos primero"], ["etapa", "Etapa"], ["etiqueta", "Etiqueta A–Z"],
  ["nombre", "Nombre A–Z"], ["ciudad", "Ciudad A–Z"]
];
const LEAD_SIN_ETIQUETA = "__sin";
/* Una etiqueta es corta y cada persona lleva pocas: así siguen cabiendo en la fila. */
const LEAD_TAG_LARGO = 30, LEAD_TAG_MAX = 12;
/* Al pasar a una etapa se anota cuándo (si aún no estaba anotado). */
const LEAD_SELLO = { revisado:"reviewed_at", contactado:"contacted_at", cotizado:"quoted_at", ganado:"won_at" };

const WA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35M12.05 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41"/></svg>';

const LEAD_TPL_DEFAULT =
  "¡Hola, {nombre}! ¿Cómo estás? 🙌🏼 Soy Nicolás, muralista de PEW1.\n\n" +
  "Ya estuve revisando tu solicitud. ¿Me podrías enviar algunas fotos del espacio que quieres intervenir? Así puedo evaluar la superficie y prepararte una cotización personalizada.";

/* ---------- datos ---------- */
function leadsList(){ return Array.isArray(CC.leads) ? CC.leads : []; }
function leadsPendientes(){ return leadsList().filter(l => l.status === "nuevo").length; }
/* Lo mismo se calcula para miles de filas en cada redibujo (fechas, tildes,
   teléfonos): se recuerda por texto de entrada. Solo en memoria, como CC. */
function leadMemo(fn){
  const m = new Map();
  return s => { let v = m.get(s); if(v === undefined){ v = fn(s); if(m.size > LEAD_MAX) m.clear(); m.set(s, v); } return v; };
}
const leadMs = leadMemo(iso => new Date(iso).getTime());
const leadSinTildes = leadMemo(t => deburr(t));
const LEAD_ABC = new Intl.Collator("es");
function leadById(id){ return leadsList().find(l => String(l.id) === String(id)); }

async function loadLeads(){
  const a = me();
  if(CC.loading) return;
  if(!Cloud.enabled || !Cloud.client || !a || !a.live || !a.almaId){ CC.leads = []; CC.conn = null; return; }
  CC.loading = true;
  try{
    const [l, c, n] = await Promise.all([
      leadTraerTodas(a.almaId),
      Cloud.client.from("meta_lead_connections").select("*").eq("alma_id", a.almaId).maybeSingle(),
      Cloud.client.from("lead_campaign_names").select("campaign_name,alias").eq("alma_id", a.almaId)
    ]);
    CC.leads = l;
    CC.conn = c.data || null;
    CC.alias = new Map((n && !n.error && n.data || []).map(r => [r.campaign_name, r.alias]));
    CC.almaId = a.almaId;
  }catch(e){ console.error("ANIMA · centro de clientes", e); CC.leads = null; }
  CC.loading = false;
  CC.vincPedidos.clear();
  leadsRefresh();
  ensureLeadsRealtime();
  leadTraerVinculos();
}
/* Todas las solicitudes, no solo las últimas: antes se pedían 300 y las más
   antiguas desaparecían de la lista, de los contadores y del filtro de fechas.
   El orden incluye el id para que ninguna se repita ni se salte entre páginas. */
async function leadTraerTodas(almaId){
  const pagina = (desde, paso, contar) => Cloud.client.from("client_leads").select("*", contar ? { count:"exact" } : undefined).eq("alma_id", almaId)
    .order("lead_created_at", { ascending:false }).order("id", { ascending:false })
    .range(desde, desde + paso - 1).then(r => { if(r.error) throw r.error; return r; });
  const vistas = new Map(), sumar = r => (r.data || []).forEach(l => vistas.set(l.id, l));
  /* La primera página dice cuántas hay y de a cuántas entrega el servidor (su
     tope puede ser menor que LEAD_PAGINA); el resto se pide de a 4 a la vez. */
  const p1 = await pagina(0, LEAD_PAGINA, true); sumar(p1);
  const paso = vistas.size, total = p1.count == null ? null : Math.min(p1.count, LEAD_MAX);
  if(!paso) return [];
  if(total != null){
    const desdes = []; for(let i = paso; i < total; i += paso) desdes.push(i);
    for(let i = 0; i < desdes.length; i += 4) (await Promise.all(desdes.slice(i, i + 4).map(d => pagina(d, paso)))).forEach(sumar);
    if(vistas.size >= total) return [...vistas.values()];
  }
  /* Sin total, o si algo se movió entre páginas: una por una hasta la página
     vacía, avanzando por lo que llegó y no por lo pedido. */
  vistas.clear(); sumar(p1);
  for(let desde = paso; desde < LEAD_MAX;){
    const r = await pagina(desde, LEAD_PAGINA); if(!r.data || !r.data.length) break;
    sumar(r); desde += r.data.length;
  }
  return [...vistas.values()];
}
/* Redibuja la pantalla, salvo que estés escribiendo en ella: Realtime puede
   traer una solicitud nueva a mitad de una nota y no hay que borrártela. */
function leadsRefresh(force, pos){
  try{ renderNav(); }catch(e){}
  if(state.view !== "centro") return;
  const f = document.activeElement;
  if(!force && f && f.closest && f.closest("#view") && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)){ CC.pendiente = true; return; }
  const p = pos || leadPosicion();
  renderView();
  CC.pendiente = false;
  leadVolver(p);
}
/* Redibujar reemplaza todo el HTML de la pantalla: el panel de la ficha nacía
   de nuevo con su scroll en cero y el selector que tenías en la mano se perdía,
   así que cambiar una etapa te mandaba arriba. Se anota dónde estabas (la
   página, el panel y el campo con el foco) y se vuelve ahí después de dibujar. */
function leadPosicion(){
  const d = document.querySelector(".ld-drawer"), f = document.activeElement;
  let foco = null;
  if(f && f.closest && f.closest("#view")){
    for(const at of ["data-leadstage", "data-leadfiltro", "data-leadorden"]){
      if(!f.hasAttribute(at)) continue;
      const v = f.getAttribute(at);
      foco = "[" + at + (v ? '="' + (window.CSS && CSS.escape ? CSS.escape(v) : v) + '"' : "") + "]";
      break;
    }
  }
  /* Las filas que se deslizan de lado (etapas, campañas) también vuelven a su sitio. */
  const lados = [".ld-tabs", ".ld-camps"].map(q => [q, (document.querySelector(q) || {}).scrollLeft || 0]).filter(x => x[1]);
  return { lados, y: window.scrollY || 0, d: d ? d.scrollTop : null, foco, enPanel: !!(f && f.closest && f.closest(".ld-drawer")) };
}
function leadVolver(p){
  if(!p) return;
  const poner = () => {
    if(Math.abs((window.scrollY || 0) - p.y) > 1){ try{ window.scrollTo({ top: p.y, left: 0, behavior: "instant" }); }catch(e){ window.scrollTo(0, p.y); } }
    const d = document.querySelector(".ld-drawer");
    if(d && p.d != null && Math.abs(d.scrollTop - p.d) > 1) d.scrollTop = p.d;
  };
  poner();
  (p.lados || []).forEach(([q, x]) => { const el = document.querySelector(q); if(el) el.scrollLeft = x; });
  if(p.foco){ const el = document.querySelector((p.enPanel ? ".ld-drawer " : "#view ") + p.foco); if(el && el.focus) try{ el.focus({ preventScroll: true }); }catch(e){} }
  requestAnimationFrame(poner);
}
/* renderView del Centro, sin perder el lugar. */
function leadVista(){ const p = leadPosicion(); renderView(); leadVolver(p); }

/* Para lo que llega por Realtime: una ráfaga (mover 50 de una vez, o una
   sincronización) se junta en un solo redibujo. */
let leadsProntoT = 0;
function leadsRefreshPronto(){
  if(leadsProntoT) return;
  leadsProntoT = setTimeout(() => { leadsProntoT = 0; leadsRefresh(); leadTraerVinculos(); }, 150);
}
/* ¿Lo que avisa Realtime ya está en pantalla? Cada cambio propio vuelve como
   eco; las fechas se comparan por instante porque la base las escribe distinto. */
function leadSinCambios(l, row){
  return Object.keys(row).every(k => {
    if(k === "updated_at") return true;
    const x = l[k] == null ? null : l[k], y = row[k] == null ? null : row[k];
    if(x === y) return true;
    if(x === null || y === null) return false;
    if(/_at$/.test(k)) return leadMs(x) === leadMs(y);
    return typeof x === "object" && JSON.stringify(x) === JSON.stringify(y);
  });
}

/* En directo: cada INSERT de una solicitud mía aparece sola. */
function ensureLeadsRealtime(){
  const a = me();
  if(window.__leadsSub || !Cloud.client || !a || !a.almaId) return;
  try{
    window.__leadsSub = Cloud.client.channel("client-leads-live")
      .on("postgres_changes", { event:"INSERT", schema:"public", table:"client_leads", filter:"alma_id=eq."+a.almaId }, p => {
        const row = p.new; if(!row || row.alma_id !== me().almaId) return;
        if(!Array.isArray(CC.leads)){ loadLeads(); return; }
        if(CC.leads.some(x => x.id === row.id)) return;
        CC.leads.unshift(row);
        if(CC.propios.has(row.id)){ leadsRefresh(); return; }
        const quien = row.full_name || "alguien";
        toast("✦ Nueva solicitud de " + quien);
        leadAvisoDispositivo(quien, row);
        leadsRefreshPronto();
      })
      .on("postgres_changes", { event:"UPDATE", schema:"public", table:"client_leads", filter:"alma_id=eq."+a.almaId }, p => {
        const row = p.new; if(!row || !Array.isArray(CC.leads)) return;
        const i = CC.leads.findIndex(x => x.id === row.id); if(i < 0) return;
        const igual = leadSinCambios(CC.leads[i], row);
        Object.assign(CC.leads[i], row);
        CC.pers = null;
        if(!igual) leadsRefreshPronto();
      })
      .subscribe();
  }catch(e){ window.__leadsSub = null; }
}
function leadAvisoDispositivo(quien, row){
  try{
    if(!("Notification" in window) || Notification.permission !== "granted" || !document.hidden) return;
    if(typeof AV !== "undefined" && AV.sub) return;     // ya llega por push: no avisar dos veces
    const n = new Notification("ANIMA · Nueva solicitud", { body: [quien, row.city].filter(Boolean).join(" · "), tag: "lead-"+row.id });
    n.onclick = () => { window.focus(); state.view = "centro"; CC_open(row.id); };
  }catch(e){}
}

/* La Edge Function, con la sesión del Alma. */
async function leadFn(body){
  const s = await Cloud.session();
  if(!s) throw new Error("Tu sesión expiró. Vuelve a entrar.");
  const r = await fetch(SB_URL + "/functions/v1/meta-leads", {
    method: "POST",
    headers: { "Content-Type":"application/json", "Authorization":"Bearer " + s.access_token, "apikey": SB_KEY },
    body: JSON.stringify({ ...body, alma_id: me().almaId })
  });
  const j = await r.json().catch(() => ({}));
  if(!r.ok && !j.elegir) throw new Error(j.msg || ("Error " + r.status));
  return j;
}

async function leadPatch(id, patch){
  const l = leadById(id); if(!l) return;
  Object.assign(l, patch); CC.pers = null;
  const { error } = await Cloud.client.from("client_leads").update(patch).eq("id", id);
  if(error) throw error;
}

/* ---------- mensaje de confirmación ---------- */
const leadTplKey = () => "anima_leadtpl_" + (me().almaId || me().id);
function leadTpl(){ try{ return localStorage.getItem(leadTplKey()) || LEAD_TPL_DEFAULT; }catch(e){ return LEAD_TPL_DEFAULT; } }
function leadTplSet(t){ try{ if(t && t.trim() && t.trim() !== LEAD_TPL_DEFAULT) localStorage.setItem(leadTplKey(), t); else localStorage.removeItem(leadTplKey()); }catch(e){} }
function leadPrimerNombre(n){ return String(n || "").trim().split(/\s+/)[0] || ""; }
/* Rellena la plantilla. Una línea cuyo dato no llegó se quita entera en vez
   de quedar "📐 " colgando; si la línea tiene más texto, solo se vacía el dato. */
function leadMensaje(l, tpl){
  const v = { nombre: leadPrimerNombre(l.full_name), ciudad: l.city || "", medidas: l.measures || "", idea: l.idea || "", fotos: l.photos_via || "" };
  return String(tpl || leadTpl()).split("\n").map(line => {
    const vars = line.match(/\{(\w+)\}/g) || [];
    const vacias = vars.filter(x => !v[x.slice(1, -1)]);
    let out = line.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m);
    if(vacias.length && !out.replace(/[\s\p{Extended_Pictographic}\uFE0F:·,.\-«»"]/gu, "")) return null;
    /* Sin nombre, «¡Hola, {nombre}!» debe quedar «¡Hola!» y no «¡Hola,!». */
    return out.replace(/\s+([,.!?])/g, "$1").replace(/,+([.!?])/g, "$1").replace(/ {2,}/g, " ");
  }).filter(x => x !== null).join("\n").trim();
}
/* Número para wa.me: solo dígitos y con código de país (Chile por defecto). */
const leadWaNumero = leadMemo(p => {
  let d = String(p || "").replace(/^p:/, "").replace(/\D/g, "");
  if(d.startsWith("00")) d = d.slice(2);
  if(d.length === 9 && d[0] === "9") d = "56" + d;
  else if(d.length === 8) d = "569" + d;
  return d;
});

/* ---------- filtros y orden ---------- */
function leadCiudad(l){ return String(l.city || "").split(/[,·]/)[0].trim(); }
/* Los «Chat automático» de Messenger/Instagram no traen nombre ni teléfono:
   la persona está en la conversación de Meta, no en un formulario. */
function leadEsChat(l){ return /chat/i.test(l.form_name || "") && !l.phone && !l.email; }
function leadNombre(l){ return l.full_name || (leadEsChat(l) ? "Chat de Messenger" : "Sin nombre"); }
const LEAD_INBOX = "https://business.facebook.com/latest/inbox/all";
/* Claves de nombre, teléfono y correo en cualquier idioma (la base ya las copia a sus columnas, migración 0142). */
const LEAD_CLAVE_CONTACTO = /^(full_name|first_name|last_name|nombre(_completo|_y_apellidos?|_de_pila)?|apellidos?|name|phone(_number)?|numero_de_(telefono|celular|whatsapp|movil)|telefono|celular|whatsapp|movil|e?_?mail|work_email|correo(_electronico)?)$/;
const leadClaveNorm = k => deburr(String(k || "")).replace(/[\s-]+/g, "_");
/* Los Vínculos que la base crea sola (0142) aún no están en a.clients si STUDIO ya estaba abierto. */
async function leadTraerVinculos(){
  const a = me(); if(!a || !a.live || !Cloud.client) return;
  /* Cada uno se pide una sola vez: un Vínculo borrado no va a aparecer por insistir. */
  const tengo = new Set((a.clients || []).map(c => c._id));
  const faltan = [...new Set(leadsList().map(l => l.client_id))].filter(id => id && !tengo.has(id) && !CC.vincPedidos.has(id));
  if(!faltan.length) return;
  faltan.forEach(id => CC.vincPedidos.add(id));
  /* De a 200 ids: la lista va en la URL de la consulta y no puede ser enorme. */
  let nuevos = 0;
  for(let i = 0; i < faltan.length; i += 200){
    const ids = faltan.slice(i, i + 200);
    const { data, error } = await Cloud.client.from("clients").select("id,name,email,phone,notes,kind,role,created_at").in("id", ids);
    if(error) ids.forEach(id => CC.vincPedidos.delete(id));
    for(const c of data || []){ if((a.clients || []).some(x => x._id === c.id)) continue; nuevos++;
      (a.clients || (a.clients = [])).push({ _id:c.id, name:c.name, email:c.email, phone:c.phone, notes:c.notes,
        kind:(String(c.kind || "cliente").toLowerCase() === "colaborador" ? "Colaborador" : "Cliente"), role:c.role || "", created:c.created_at }); }
  }
  if(nuevos) leadsRefresh();
}
function leadOrigen(l){ return l.source === "csv" ? "csv" : l.source === "manual" ? "manual" : l.source === "tiktok" ? "tiktok" : (l.platform === "ig" ? "ig" : "fb"); }
const LEAD_ORIGEN_T = { ig:"Instagram", fb:"Facebook", tiktok:"TikTok", csv:"CSV de Meta", manual:"Manual" };
/* «Solo de anuncios»: lo mismo que cuenta el Administrador de anuncios de Meta,
   formularios que llegaron desde un anuncio pagado. Quedan fuera los
   orgánicos (sin anuncio), los chats de Messenger, TikTok y los creados a mano. */
const LEAD_ANUNCIOS = "anuncios";
function leadDeAnuncio(l){
  const o = leadOrigen(l);
  return (o === "fb" || o === "ig" || o === "csv") && !leadEsChat(l) && !!(l.ad_id || l.campaign_name);
}
const LEAD_TEXTOS = new WeakMap();
function leadTexto(l){
  const crudo = [l.full_name, l.phone, l.email, l.city, l.idea, l.measures, l.campaign_name, leadCampana(l), l.ad_name, ...leadTags(l)].filter(Boolean).join(" ");
  let t = LEAD_TEXTOS.get(l);
  if(!t || t.crudo !== crudo) LEAD_TEXTOS.set(l, t = { crudo, q: deburr(crudo) });
  return t.q;
}
/* La campaña tal como llega de Meta, y el nombre propio que le puso el Alma.
   Todo lo que se muestra o se filtra usa el propio: dos campañas con el
   mismo nombre propio se ven como una sola. */
function leadCampanaMeta(l){ return String(l.campaign_name || "").trim(); }
function leadCampana(l){ const k = leadCampanaMeta(l); return k ? (CC.alias.get(k) || k) : ""; }
function leadCampanasMeta(nombre){ return [...new Set(leadsList().map(leadCampanaMeta).filter(k => k && (CC.alias.get(k) || k) === nombre))]; }

/* ---------- personas: quien escribió más de una vez ----------
   Meta trae una fila por cada vez que alguien llena el formulario. Aquí se
   juntan las que comparten teléfono, correo o nombre completo, SOLO para
   verlas juntas: en la base cada envío sigue siendo su propia fila y nada se
   fusiona ni se borra. Un nombre de una sola palabra («María») no alcanza para
   juntar, porque hay muchas; con nombre y apellido sí. */
const leadT = l => leadMs(l.lead_created_at) || 0;
const leadNombreClave = leadMemo(n => deburr(n).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim());
function leadActividad(l){
  return Math.max(...[l.lead_created_at, l.reviewed_at, l.contacted_at, l.quoted_at, l.won_at].map(f => f ? leadMs(f) || 0 : 0));
}
function leadClavesPersona(l){
  const k = [];
  const tel = leadWaNumero(l.phone); if(tel.length >= 8) k.push("t:" + tel);
  const mail = String(l.email || "").trim().toLowerCase(); if(mail.includes("@")) k.push("m:" + mail);
  const nom = leadNombreClave(l.full_name || "");
  if(nom.split(" ").length >= 2) k.push("n:" + nom);
  return k;
}
/* Une los envíos que comparten alguna clave (si A y B tienen el mismo teléfono
   y B y C el mismo correo, los tres son la misma persona). La principal es la
   más reciente: su etapa es la de la persona; las anteriores son su historial. */
function leadPersonasCalcular(){
  const L = leadsList(), padre = L.map((_, i) => i);
  const raiz = i => { while(padre[i] !== i){ padre[i] = padre[padre[i]]; i = padre[i]; } return i; };
  const visto = new Map();
  L.forEach((l, i) => leadClavesPersona(l).forEach(k => {
    if(!visto.has(k)){ visto.set(k, i); return; }
    const a = raiz(visto.get(k)), b = raiz(i); if(a !== b) padre[b] = a;
  }));
  const grupos = new Map();
  L.forEach((l, i) => { const r = raiz(i); if(!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(l); });
  const deLead = new Map(), personas = [];
  for(const xs of grupos.values()){
    xs.sort((a, b) => leadT(b) - leadT(a) || String(b.id).localeCompare(String(a.id)));
    const pe = { id: String(xs[0].id), leads: xs, principal: xs[0], tags: leadTagsUnion(xs),
                 actividad: Math.max(...xs.map(leadActividad)) };
    pe.texto = xs.map(leadTexto).join(" ") + " " + pe.tags.map(deburr).join(" ");
    personas.push(pe); xs.forEach(l => deLead.set(String(l.id), pe));
  }
  return { personas, deLead, src: L, n: L.length };
}
/* Se calcula una vez por dibujo (vCentro); si la lista cambió desde entonces, de nuevo. */
function leadPersonasAlDia(){
  const L = leadsList();
  if(!CC.pers || CC.pers.src !== L || CC.pers.n !== L.length) CC.pers = leadPersonasCalcular();
  return CC.pers;
}
function leadPersona(l){
  if(!l) return null;
  return leadPersonasAlDia().deLead.get(String(l.id)) || { id: String(l.id), leads: [l], principal: l, tags: leadTags(l), actividad: leadActividad(l), texto: leadTexto(l) };
}
const leadAgrupado = () => state.leadAgrupar !== false;
/* Por qué se juntaron: lo que comparten con la solicitud abierta. */
function leadPorQueJuntas(l, otra){
  const a = new Set(leadClavesPersona(l)), b = leadClavesPersona(otra).filter(k => a.has(k)).map(k => k[0]);
  return [b.includes("t") && "teléfono", b.includes("m") && "correo", b.includes("n") && "nombre"].filter(Boolean).join(" y ");
}

/* ---------- etiquetas ----------
   Son de la persona: se guardan en cada uno de sus envíos (columna `tags`,
   migración 0150), así el filtro y la búsqueda las encuentran vengan de donde
   vengan. Se comparan sin tildes ni mayúsculas para que «Urgente» y «urgente»
   sean la misma. */
function leadTags(l){ return Array.isArray(l && l.tags) ? l.tags.filter(t => t && String(t).trim()) : []; }
function leadTagNorm(t){ return String(t || "").replace(/\s+/g, " ").trim().slice(0, LEAD_TAG_LARGO); }
function leadTagsUnion(xs){
  const out = [], vistos = new Set();
  xs.forEach(l => leadTags(l).forEach(t => { const k = deburr(t); if(k && !vistos.has(k)){ vistos.add(k); out.push(t); } }));
  return out.sort((a, b) => a.localeCompare(b, "es"));
}
/* Todas las etiquetas en uso, con cuántas personas (o solicitudes) llevan cada una. */
function leadEtiquetasEnUso(){
  const m = new Map(), agr = leadAgrupado();
  const contar = tags => tags.forEach(t => { const k = deburr(t), c = m.get(k) || { t, n: 0 }; c.n++; m.set(k, c); });
  if(agr) leadPersonasAlDia().personas.forEach(pe => contar(pe.tags));
  else leadsList().forEach(l => contar(leadPersona(l).tags));
  return [...m.entries()].sort((x, y) => y[1].n - x[1].n || LEAD_ABC.compare(x[1].t, y[1].t));
}
/* Un color estable por etiqueta, sacado de su nombre. */
function leadTagTono(t){ let h = 0; for(const ch of deburr(t)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h % 360; }
function leadTagHTML(t, attrs){
  return `<span class="ld-tag" style="--h:${leadTagTono(t)}" ${attrs || ""}>${esc(t)}</span>`;
}
/* Agrega o quita una etiqueta a varias personas. Cada envío de una persona
   queda con el mismo juego de etiquetas. Un error devuelve todo como estaba. */
async function leadEtiquetasCambiar(personas, cambio){
  const tag = leadTagNorm(cambio.mas || cambio.menos), k = deburr(tag);
  if(!k) return 0;
  const porJuego = new Map(), antes = [];
  let llenas = 0;
  for(const pe of personas){
    let tags = leadTagsUnion(pe.leads);
    if(cambio.mas && !tags.some(t => deburr(t) === k)){
      if(tags.length >= LEAD_TAG_MAX){ llenas++; continue; }
      tags = [...tags, tag].sort((a, b) => a.localeCompare(b, "es"));
    }
    if(cambio.menos) tags = tags.filter(t => deburr(t) !== k);
    const clave = JSON.stringify(tags);
    pe.leads.forEach(l => {
      if(JSON.stringify(leadTags(l)) === clave) return;
      antes.push({ l, tags: l.tags, nuevo: tags });
      if(!porJuego.has(clave)) porJuego.set(clave, []);
      porJuego.get(clave).push(l.id);
    });
  }
  if(llenas) toast(`${llenas === 1 ? "Una persona ya tiene" : llenas + " personas ya tienen"} ${LEAD_TAG_MAX} etiquetas: quita alguna primero.`);
  if(!porJuego.size) return 0;
  antes.forEach(x => { x.l.tags = x.nuevo; });
  CC.pers = null;
  try{
    for(const [clave, ids] of porJuego){
      /* De a 200: la lista de ids va en la dirección de la consulta. */
      for(let i = 0; i < ids.length; i += 200){
        const r = await Cloud.client.from("client_leads").update({ tags: JSON.parse(clave) }).in("id", ids.slice(i, i + 200));
        if(r.error) throw r.error;
      }
    }
  }catch(err){
    antes.forEach(x => { x.l.tags = x.tags; }); CC.pers = null;
    const falta = /tags/i.test(String(err.message || "")) || err.code === "PGRST204" || err.code === "42703";
    toast(falta ? "Las etiquetas aún no están activas en la base: falta aplicar la migración 0150." : "No se pudo guardar la etiqueta: " + (err.message || err));
    leadsRefresh(true);
    return -1;
  }
  leadsRefresh(true);
  return personas.length - llenas;
}
async function leadEtiquetarAbierta(tag, quitar){
  const l = leadById(state.leadOpen); if(!l) return;
  tag = leadTagNorm(tag); if(!tag) return;
  const n = await leadEtiquetasCambiar([leadPersona(l)], quitar ? { menos: tag } : { mas: tag });
  if(n > 0 && !quitar) requestAnimationFrame(() => { const i = document.getElementById("ldTagIn"); if(i){ i.value = ""; i.focus({ preventScroll: true }); } });
}
async function leadEtiquetarSeleccion(tag){
  tag = leadTagNorm(tag); if(!tag) return;
  const personas = [...new Map([...CC.sel].map(leadById).filter(Boolean).map(l => { const pe = leadPersona(l); return [pe.id, pe]; })).values()];
  if(!personas.length) return;
  const n = await leadEtiquetasCambiar(personas, { mas: tag });
  if(n > 0) toast(`✓ «${tag}» en ${n} persona${n === 1 ? "" : "s"}`);
  else if(n === 0) toast(`Ya tenían «${tag}».`);
}

function leadElegirFecha(k){
  CC.fecha = k; CC.ver = 0;
  /* «Elegir fechas» abre con el último mes puesto, para no partir de cero. */
  if(k === "rango" && !CC.desde && !CC.hasta){
    const d = new Date(); CC.hasta = leadYmd(d); d.setDate(d.getDate() - 29); CC.desde = leadYmd(d); }
  leadVista();
}
/* Primer y último día (AAAA-MM-DD, calendario local) del filtro de fecha elegido;
   null si no hay filtro. Una sola definición para la lista y para el ROAS. */
const leadYmd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function leadRangoDias(){
  const f = CC.fecha; if(!f) return null;
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const off = n => { const d = new Date(hoy); d.setDate(d.getDate() + n); return leadYmd(d); };
  if(f === "hoy")    return [off(0), off(0)];
  if(f === "ayer")   return [off(-1), off(-1)];
  if(f === "mes")    return [leadYmd(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), off(0)];
  if(f === "mesant") return [leadYmd(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)), leadYmd(new Date(hoy.getFullYear(), hoy.getMonth(), 0))];
  if(f === "anio")   return [hoy.getFullYear() + "-01-01", off(0)];
  if(f === "rango")  return [CC.desde || "", CC.hasta || ""];
  return [off(1 - Number(f)), off(0)];   // «últimos 7 días» = hoy y los 6 anteriores
}
/* [desde, hasta) en milisegundos. «Hasta» incluye el día entero. */
function leadVentana(){
  const r = leadRangoDias(); if(!r) return null;
  const dia = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d).getTime(); };
  const fin = r[1] ? (() => { const [y, m, d] = r[1].split("-").map(Number); return new Date(y, m - 1, d + 1).getTime(); })() : Infinity;
  return [r[0] ? dia(r[0]) : -Infinity, fin];
}
/* «del 3 mar al 9 mar 2026», para que se lea qué tramo está mirando. */
function leadRangoTexto(){
  const r = leadRangoDias(); if(!r) return "";
  const fmt = (s, anio) => { const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("es", anio ? { day:"numeric", month:"short", year:"numeric" } : { day:"numeric", month:"short" }); };
  if(!r[0] && !r[1]) return "";
  if(!r[0]) return "hasta el " + fmt(r[1], true);
  if(!r[1]) return "desde el " + fmt(r[0], true);
  if(r[0] === r[1]) return "el " + fmt(r[0], true);
  return "del " + fmt(r[0], r[0].slice(0, 4) !== r[1].slice(0, 4)) + " al " + fmt(r[1], true);
}

/* Lo que se lista es una «unidad»: { l: la solicitud que se muestra, p: su persona }.
   Agrupado, hay una unidad por persona y se muestra su envío más reciente; sin
   agrupar, una por solicitud. Así las pestañas, el orden y la lista cuentan lo mismo. */
function leadPasaFiltros(l, w){          // w: leadVentana(), calculada una vez por lista
  if(CC.ciudad && leadSinTildes(leadCiudad(l)) !== CC.ciudad) return false;
  if(CC.origen && !(CC.origen === LEAD_ANUNCIOS ? leadDeAnuncio(l) : leadOrigen(l) === CC.origen)) return false;
  if(CC.campana && !(CC.campana === LEAD_SIN_CAMPANA ? !leadCampana(l) : leadCampana(l) === CC.campana)) return false;
  if(w){ const t = leadT(l); if(!(t >= w[0] && t < w[1])) return false; }
  return true;
}
function leadEtiquetaPasa(tags){
  if(!CC.etiqueta) return true;
  if(CC.etiqueta === LEAD_SIN_ETIQUETA) return !tags.length;
  return tags.some(t => deburr(t) === CC.etiqueta);
}
/* Todos los filtros menos la pestaña: así las pestañas cuentan lo del periodo elegido.
   Una persona entra si alguno de sus envíos cumple el filtro. */
function leadsSinPestana(){
  const w = leadVentana();
  if(leadAgrupado()){
    return leadPersonasAlDia().personas.filter(pe => leadEtiquetaPasa(pe.tags) && pe.leads.some(l => leadPasaFiltros(l, w)))
      .map(pe => ({ l: pe.principal, p: pe }));
  }
  return leadsList().filter(l => leadPasaFiltros(l, w)).map(l => ({ l, p: leadPersona(l) })).filter(u => leadEtiquetaPasa(u.p.tags));
}
function leadsFiltrados(){
  const tab = LEAD_TABS.find(t => t[0] === (state.leadTab || "activas")) || LEAD_TABS[0];
  const U = leadsSinPestana().filter(u => tab[2](u.l));
  const t = u => leadT(u.l), agr = leadAgrupado();
  const act = u => agr ? u.p.actividad : leadActividad(u.l);
  const tag1 = u => (u.p.tags[0] || "").toLocaleLowerCase("es");
  const cmp = {
    recientes: (a, b) => t(b) - t(a),
    actividad: (a, b) => act(b) - act(a) || t(b) - t(a),
    antiguas:  (a, b) => t(a) - t(b),
    envios:    (a, b) => b.p.leads.length - a.p.leads.length || t(b) - t(a),
    nombre:    (a, b) => LEAD_ABC.compare(a.l.full_name || "~", b.l.full_name || "~"),
    ciudad:    (a, b) => LEAD_ABC.compare(leadCiudad(a.l) || "~", leadCiudad(b.l) || "~") || t(b) - t(a),
    etapa:     (a, b) => ((LEAD_ESTADOS[a.l.status] || {}).i - (LEAD_ESTADOS[b.l.status] || {}).i) || t(b) - t(a),
    etiqueta:  (a, b) => (!tag1(a) - !tag1(b)) || LEAD_ABC.compare(tag1(a), tag1(b)) || t(b) - t(a)
  }[state.leadOrden || "recientes"] || ((a, b) => t(b) - t(a));
  return U.slice().sort(cmp);
}
/* «12 personas» agrupado, «12 solicitudes» sin agrupar. */
function leadCuentaTexto(n){
  const per = CC.fecha ? leadRangoTexto() : "";
  const nom = leadAgrupado() ? (n === 1 ? " persona" : " personas") : (n === 1 ? " solicitud" : " solicitudes");
  return n.toLocaleString("es") + nom + (per ? " " + per : "");
}
/* Buscar mira todas las solicitudes en memoria y dibuja solo un tramo de las que
   coinciden. El campo queda fuera de lo que se redibuja: el teclado no se mueve. */
function leadBuscar(U){
  const q = deburr(CC.q || "").split(" ").filter(Boolean), agr = leadAgrupado();
  return q.length ? U.filter(u => { const t = agr ? u.p.texto : leadTexto(u.l) + " " + u.p.tags.map(deburr).join(" "); return q.every(w => t.includes(w)); }) : U;
}

/* Pintar por partes: cambiar de etapa, buscar o abrir una ficha no necesita
   rehacer filtros, campañas y ROAS. Si la pantalla no está, se redibuja entera. */
function leadPintarTabs(){
  const n = document.querySelector(".ld-tabs"); if(!n) return;
  const x = n.scrollLeft; n.innerHTML = leadTabsHTML(); n.scrollLeft = x;
}
function leadPintarLista(){
  const caja = document.getElementById("ldLista"); if(!caja){ leadsRefresh(true); return; }
  caja.innerHTML = leadListaHTML();
  leadSelPintar();
}
function leadPintarMarca(){
  try{ renderNav(); }catch(e){}
  const t = document.querySelector('.morada-tab[data-view="centro"]'); if(!t) return;
  const b = t.querySelector(".nav-badge"); if(b) b.remove();
  t.insertAdjacentHTML("beforeend", leadsBadge());
}
function leadFilaDe(id){ return [...document.querySelectorAll(".ld-row[data-leadopen]")].find(el => el.dataset.leadopen === String(id)); }
function leadPintarPanel(pos){
  const caja = document.getElementById("ldPanel");
  if(!caja || CC.pendiente || state.view !== "centro"){ leadsRefresh(true, pos); return; }
  caja.innerHTML = leadPanelHTML(me());
  document.querySelectorAll(".ld-row.is-open").forEach(el => el.classList.remove("is-open"));
  const f = state.leadOpen && leadFilaDe(state.leadOpen); if(f) f.classList.add("is-open");
}
/* «Ver más»: agrega el tramo que sigue sin rehacer lo que ya está. */
function leadVerMas(todas){
  const tabla = document.querySelector(".ld-table"); if(!tabla) return;
  const sigue = todas ? CC.resto : CC.resto.slice(0, LEAD_TRAMO);
  CC.ver = todas ? Infinity : Math.max(CC.ver || 0, LEAD_TRAMO) + LEAD_TRAMO;
  CC.resto = CC.resto.slice(sigue.length);
  tabla.insertAdjacentHTML("beforeend", sigue.map(leadFilaHTML).join(""));
  const m = document.getElementById("ldMas"); if(m) m.outerHTML = leadMasHTML();
  leadSelPintar();
}

/* ---------- selección de varias ---------- */
function leadFilasVisibles(){ return [...document.querySelectorAll(".ld-row[data-leadopen]")].filter(el => !el.hidden).map(el => el.dataset.leadopen); }
function leadSelPintar(){
  const bar = document.getElementById("ldSelBar"); if(!bar) return;
  const vis = leadFilasVisibles(), n = CC.sel.size, todas = vis.length > 0 && vis.every(id => CC.sel.has(id));
  document.querySelectorAll("[data-leadsel]").forEach(i => { const on = CC.sel.has(i.dataset.leadsel); i.checked = on; const r = i.closest(".ld-row"); if(r) r.classList.toggle("is-sel", on); });
  const all = document.querySelector("[data-leadselall]");
  if(all){ all.checked = todas; all.indeterminate = n > 0 && !todas; }
  document.querySelector(".ld-table") && document.querySelector(".ld-table").classList.toggle("is-selecting", n > 0);
  bar.hidden = !n;
  if(!n){ bar.innerHTML = ""; return; }
  if(CC.busy === "masivo") return;
  bar.innerHTML = `<b>${n} seleccionada${n===1?"":"s"}${leadAgrupado() ? ` <small class="muted">· cambia el envío más reciente de cada persona</small>` : ""}</b>
    ${!todas && vis.length > n ? `<button class="ld-selbtn" data-leadselvis>Seleccionar las ${vis.length}</button>` : ""}
    <label class="ld-selmove"><span>Mover a</span><select data-leadselstage aria-label="Cambiar la etapa de las seleccionadas"><option value="">Elegir etapa…</option>${LEAD_ETAPAS.map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select></label>
    <label class="ld-selmove"><span>Etiquetar</span><select data-leadseltag aria-label="Poner una etiqueta a las seleccionadas"><option value="">Elegir etiqueta…</option>${leadEtiquetasEnUso().map(([k, c]) => `<option value="${esc(c.t)}">${esc(c.t)}</option>`).join("")}<option value="__nueva">＋ Nueva etiqueta…</option></select></label>
    <button class="ld-selbtn is-out" data-leadseldescartar>Descartar</button>
    <button class="ld-selbtn is-x" data-leadselnone aria-label="Quitar la selección">✕</button>`;
}

/* Cambia la etapa de todas juntas. Cotizada y ganada siguen creando su
   proyecto en el Taller, como cuando se cambia una sola. */
async function leadEtapaVarias(ids, st){
  const ls = ids.map(leadById).filter(l => l && l.status !== st);
  if(!ls.length || !LEAD_ESTADOS[st]){ toast("Ya estaban en «" + (LEAD_ESTADOS[st] || {}).t + "»."); return; }
  const taller = (st === "cotizado" || st === "ganado") ? ls.filter(l => !leadProyecto(me(), l)).length : 0;
  if(taller > 1 && !confirm(`Se crearán ${taller} proyectos en el Taller (uno por cliente). ¿Seguir?`)) return;
  const antes = ls.map(l => ({ id: l.id, status: l.status }));
  const pos = leadPosicion();
  CC.busy = "masivo";
  const bar = document.getElementById("ldSelBar"); if(bar) bar.innerHTML = `<b><span class="ld-spin"></span>Moviendo ${ls.length}…</b>`;
  try{
    const sello = LEAD_SELLO[st], ahora = new Date().toISOString();
    const conSello = sello ? ls.filter(l => !l[sello]).map(l => l.id) : [];
    const sinSello = ls.map(l => l.id).filter(id => !conSello.includes(id));
    ls.forEach(l => { l.status = st; if(sello && !l[sello]) l[sello] = ahora; });
    const up = (xs, patch) => xs.length ? Cloud.client.from("client_leads").update(patch).in("id", xs).then(r => { if(r.error) throw r.error; }) : null;
    await Promise.all([up(conSello, { status: st, [sello]: ahora }), up(sinSello, { status: st })]);
    for(const l of ls){
      if(st === "cotizado" && !leadProyecto(me(), l)) await leadAProyecto(l);
      if(st === "ganado"){
        const pr = leadProyecto(me(), l) || (await leadAProyecto(l), leadProyecto(me(), l));
        if(pr && flowOf(pr.p.st) === "Cotizando") await setProjectStatus(pr.i, "Aprobado");
      }
    }
    CC.sel.clear(); CC.busy = "";
    leadsRefresh(true, pos);
    leadToastDeshacer(`✓ ${ls.length} movida${ls.length===1?"":"s"} a «${LEAD_ESTADOS[st].t}»${taller ? " · " + taller + " proyecto" + (taller===1?"":"s") + " en el Taller" : ""}`, taller ? null : antes);
  }catch(err){ CC.busy = ""; toast("No se pudieron mover: " + (err.message || err)); loadLeads(); }
}
/* Deshacer un cambio masivo: vuelve cada una a la etapa que tenía. */
function leadToastDeshacer(msg, antes){
  toast(msg);
  if(!antes) return;
  const t = document.getElementById("wtToast"); if(!t) return;
  const b = document.createElement("button"); b.className = "ld-undo"; b.textContent = "Deshacer";
  b.style.cssText = "margin-left:12px;font:inherit;font-weight:600;color:#d0aa63;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline";
  clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = "0"; t.style.transform = "translateX(-50%)"; b.remove(); }, 7000);
  b.onclick = async () => {
    b.disabled = true;
    try{
      const grupos = new Map(); antes.forEach(x => { if(!grupos.has(x.status)) grupos.set(x.status, []); grupos.get(x.status).push(x.id); });
      for(const [st, ids] of grupos){ ids.forEach(id => { const l = leadById(id); if(l) l.status = st; });
        const r = await Cloud.client.from("client_leads").update({ status: st }).in("id", ids); if(r.error) throw r.error; }
      leadsRefresh(true); toast("↺ Listo, quedaron como estaban");
    }catch(err){ toast("No se pudo deshacer: " + (err.message || err)); }
  };
  t.appendChild(b);
}

/* ---------- nombre propio de una campaña ---------- */
async function leadCampRenombrar(nombre, nuevo){
  const meta = leadCampanasMeta(nombre); nuevo = String(nuevo || "").trim().slice(0, 80);
  if(!meta.length) return;
  const a = me(), quitar = [], poner = [];
  meta.forEach(m => (!nuevo || nuevo === m) ? quitar.push(m) : poner.push(m));
  const otra = nuevo && nuevo !== nombre && [...new Set(leadsList().map(leadCampana))].includes(nuevo);
  try{
    if(poner.length){ const r = await Cloud.client.from("lead_campaign_names").upsert(poner.map(m => ({ alma_id: a.almaId, campaign_name: m, alias: nuevo, updated_at: new Date().toISOString() })), { onConflict: "alma_id,campaign_name" }); if(r.error) throw r.error; }
    if(quitar.length){ const r = await Cloud.client.from("lead_campaign_names").delete().eq("alma_id", a.almaId).in("campaign_name", quitar); if(r.error) throw r.error; }
    poner.forEach(m => CC.alias.set(m, nuevo)); quitar.forEach(m => CC.alias.delete(m));
    if(CC.campana === nombre) CC.campana = nuevo || (meta.length === 1 ? meta[0] : "");
    CC.campEdit = null; leadVista();
    toast(otra ? `✓ Unida con «${nuevo}»` : nuevo && poner.length ? `✓ Ahora se llama «${nuevo}»` : "✓ Volvió al nombre de Meta");
  }catch(err){ toast("No se pudo guardar el nombre: " + (err.message || err)); }
}

/* Tiempo promedio entre que llega y se contacta: el dato que Meta pone arriba. */
function leadRespuestaMedia(){
  const xs = leadsList().filter(l => l.contacted_at).map(l => new Date(l.contacted_at) - new Date(l.lead_created_at)).filter(x => x > 0);
  if(!xs.length) return "";
  const m = xs.reduce((s, x) => s + x, 0) / xs.length / 60000;
  return m < 60 ? Math.round(m) + " min" : m < 1440 ? (m / 60).toFixed(1).replace(".0", "") + " h" : (m / 1440).toFixed(1).replace(".0", "") + " d";
}

/* ROAS en el resumen del Centro de clientes: lo que dejaron las solicitudes que vienen de
   anuncios (incluidos los proyectos que ya existían y se marcaron «Ganado por anuncios»)
   frente a lo invertido en Meta, en el mismo tramo de fechas que el filtro de la lista.
   Es el mismo cálculo del panel Anuncios (adResumenCuenta), así no pueden diferir. */
function leadResumenRoasHTML(){
  if(!leadAnunciosPedir() || !AD.con) return "";
  const f = CC.fecha, rd = leadRangoDias() || ["", ""];
  const r = adResumenCuenta(rd[0] || "0000-01-01", rd[1] || "9999-12-31");
  if(!r || (!r.spend && !r.ganadas)) return "";
  const tile = (k, v, d, ayuda) => `<div class="ad-kpi" ${ayuda ? `title="${esc(ayuda)}"` : ""}><span>${esc(k)}</span><b>${v}</b>${d || ""}</div>`;
  const cur = adCur(), ANIMA = typeof ANIMA_CUR !== "undefined" ? ANIMA_CUR : "CLP";
  return `<div class="ld-roas" aria-label="Retorno de los anuncios">
    <div class="ad-kpis ad-kpis-r">
      ${tile("Ganadas por anuncios", adNum(r.ganadas), r.solicitudes ? `<small class="ad-d">de ${adNum(r.solicitudes)} solicitud${r.solicitudes === 1 ? "" : "es"}</small>` : "")}
      ${tile("Valor ganado", money(r.valorGanado), "", "Presupuesto de los proyectos ganados por anuncios")}
      ${tile("Inversión en Meta", adMoney(r.spend), r.fx !== 1 ? `<small class="ad-d">1 ${esc(cur)} = ${esc(adNum(r.fx))} ${esc(ANIMA)}</small>` : "")}
      ${tile("Retorno (ROAS)", isFinite(r.roas) && r.spend ? adDec(r.roas, 1) + "×" : "—", "", "Valor ganado / inversión")}
    </div>
    <p class="ld-roas-n muted">Periodo: ${esc(f ? (leadRangoTexto() || "fechas elegidas") : "todo el tiempo")}. Un cliente que ya tenías se suma desde la ficha de su proyecto → «Ganado por anuncios». <button class="ld-mini" data-go="anuncios">Ver Anuncios →</button></p>
  </div>`;
}

function leadEtapaSelect(l, extra){
  const est = LEAD_ESTADOS[l.status] || LEAD_ESTADOS.nuevo;
  return `<select class="ld-stage ${est.cls} ${extra||""}" data-leadstage="${esc(l.id)}" aria-label="Etapa de ${esc(l.full_name || "la solicitud")}">` +
    LEAD_ETAPAS.map(([k, t]) => `<option value="${k}" ${k===l.status?"selected":""}>${t}</option>`).join("") + `</select>`;
}

/* Una fila de la lista (también la usa «Ver más», sin redibujar todo).
   Recibe una unidad { l, p } (o una solicitud suelta). */
function leadFilaHTML(u){
  const l = u.l || u, pe = u.p || leadPersona(l);
  const wa = leadWaNumero(l.phone);
  const sel = CC.sel.has(String(l.id));
  const envios = pe.leads.length;
  /* Las anteriores de esa persona: ¿ya se cotizó o ganó alguna? Sirve para reconocer a quien vuelve. */
  const previas = pe.leads.filter(x => x !== l);
  const antes = previas.find(x => x.status === "ganado") ? "ya ganada antes" : previas.find(x => x.status === "cotizado") ? "ya cotizada antes" : "";
  const badge = envios > 1 ? `<span class="ld-envios" title="${esc("Escribió " + envios + " veces" + (antes ? " · " + antes : ""))}">${envios} envíos${antes ? " · " + esc(antes) : ""}</span>` : "";
  const tags = pe.tags.length ? `<span class="ld-tags">${pe.tags.map(t => leadTagHTML(t, `data-leadtagfiltro="${esc(deburr(t))}" role="button" tabindex="0" title="Ver solo «${esc(t)}»"`)).join("")}</span>` : "";
  return `<div class="ld-row ${l.status==='nuevo'?'is-new':''} ${String(state.leadOpen)===String(l.id)?'is-open':''} ${sel?'is-sel':''}" role="row" tabindex="0" data-leadopen="${esc(l.id)}">
      <div class="ld-c ld-name" role="cell"><label class="ld-chk" data-leadchk title="Seleccionar"><input type="checkbox" data-leadsel="${esc(l.id)}" ${sel?"checked":""} aria-label="Seleccionar a ${esc(leadNombre(l))}"></label><span class="ld-av ${leadEsChat(l) ? "is-chat" : ""}">${leadEsChat(l) ? "💬" : initials(l.full_name || "?")}</span><div><b>${esc(leadNombre(l))}</b><small>${esc(l.phone || l.email || (leadEsChat(l) ? "Responde en el chat de Meta" : "Sin contacto"))}</small>${badge || tags ? `<span class="ld-meta">${badge}${tags}</span>` : ""}</div></div>
      <div class="ld-c ld-etapa" role="cell">${leadEtapaSelect(l)}</div>
      <div class="ld-c ld-city" role="cell" data-med="${l.measures ? " · " + esc(l.measures) : ""}">${esc(l.city || "—")}</div>
      <div class="ld-c ld-med" role="cell">${esc(l.measures || "—")}</div>
      <div class="ld-c ld-idea" role="cell">${esc(l.idea || "")}</div>
      <div class="ld-c ld-when" role="cell"><b>${esc(postDate(l.lead_created_at))}</b><small title="${esc(leadCampana(l))}">${esc(leadCampana(l) || LEAD_ORIGEN_T[leadOrigen(l)])}</small></div>
      <div class="ld-c ld-acts" role="cell">${wa ? `<button class="ld-wa" data-leadwago="${esc(l.id)}" title="Escribir a ${esc(leadPrimerNombre(l.full_name) || "este cliente")} por WhatsApp">${WA_SVG}<span>WhatsApp</span></button>` : leadEsChat(l) ? `<a class="ld-wa is-chat" href="${LEAD_INBOX}" target="_blank" rel="noopener" title="Responder en la bandeja de Meta">💬<span>Messenger</span></a>`
         : `<button class="ld-wa is-add" data-leadedit="${esc(l.id)}" title="Agregar el teléfono">${WA_SVG}<span>＋ Teléfono</span></button>`}</div>
    </div>`;
}

/* ---------- vistas ---------- */
function leadTabsHTML(){
  const actual = state.leadTab || "activas", enFiltro = leadsSinPestana();
  return LEAD_TABS.map(([k, t, f]) => { const n = enFiltro.filter(u => f(u.l)).length;
    return `<button class="ld-tab ${actual===k?'on':''}" data-leadtab="${k}" ${actual===k?'aria-current="true"':''}>${t}<span>${n}</span></button>`; }).join("");
}
function leadMasHTML(){
  const quedan = CC.resto.length;
  return quedan ? `<div class="ld-mas" id="ldMas"><button class="btn ghost sm" data-leadmas>Ver ${Math.min(quedan, LEAD_TRAMO).toLocaleString("es")} más</button><button class="ld-clear" data-leadtodas>Ver todas</button><span class="muted">Quedan ${quedan.toLocaleString("es")}</span></div>` : "";
}
function leadListaHTML(){
  const lista = leadsFiltrados();
  /* Solo quedan seleccionadas las que siguen en esta lista. */
  const enLista = new Set(lista.map(u => String(u.l.id)));
  CC.sel.forEach(id => { if(!enLista.has(id)) CC.sel.delete(id); });
  if(!lista.length){
    CC.resto = [];
    return !leadsList().length
      ? `<div class="ld-empty"><b>Todavía no llega ninguna solicitud.</b><span>${CC.conn ? "Cuando alguien llene el formulario de tu anuncio aparecerá aquí, sola." : "Conecta tu página de Facebook o importa el CSV de Meta."}</span></div>`
      : `<div class="ld-empty"><b>Nada con estos filtros.</b><span>Prueba otra etapa o quita los filtros.</span></div>`;
  }
  /* Se dibuja un tramo; el resto queda en CC.resto para «Ver más». */
  const halladas = leadBuscar(lista), n = halladas.length, ver = Math.max(CC.ver || 0, LEAD_TRAMO);
  CC.resto = halladas.slice(ver);
  return `<div class="ld-table" role="table" aria-label="Solicitudes">
        <div class="ld-row ld-th" role="row"><span role="columnheader" class="ld-th-name"><label class="ld-chk" data-leadchk title="Seleccionar todas las que se ven"><input type="checkbox" data-leadselall aria-label="Seleccionar todas las que se ven"></label>Nombre</span><span role="columnheader">Etapa</span><span role="columnheader">Ubicación</span><span role="columnheader">Medidas</span><span role="columnheader">Idea</span><span role="columnheader">Llegó</span><span role="columnheader"></span></div>
        ${halladas.slice(0, ver).map(leadFilaHTML).join("")}</div>
        <div class="ld-selbar" id="ldSelBar" hidden></div>
        ${leadMasHTML()}
        <div class="ld-foot"><span id="ldCount">${esc(leadCuentaTexto(n))}</span><span id="ldNone" class="muted" ${n ? "hidden" : ""}>· ninguna coincide con la búsqueda</span></div>`;
}
function leadPanelHTML(a){
  if(CC.nuevo) return vLeadPanel(a, null);
  const l = state.leadOpen && leadById(state.leadOpen);
  return l ? vLeadPanel(a, l) : "";
}
function vCentro(a){
  if(!a.live || !Cloud.enabled){
    return `<div class="grid"><div class="card s12"><p class="muted">El Centro de clientes necesita tu sesión en la nube de ANIMA.</p></div></div>`;
  }
  if(CC.almaId && CC.almaId !== a.almaId){ CC.leads = undefined; CC.conn = undefined; state.leadOpen = null; }
  if(CC.leads === undefined){ setTimeout(loadLeads, 0); return `<div class="grid"><div class="card s12 ld-cargando"><span class="ld-spin"></span>Cargando solicitudes…</div></div>`; }
  if(CC.leads === null){
    return `<div class="grid"><div class="card s12"><p class="muted">No se pudieron cargar las solicitudes.</p><button class="btn sm" data-leadreload>Reintentar</button></div></div>`;
  }
  const L = leadsList();
  CC.pers = leadPersonasCalcular();
  const agr = leadAgrupado();
  const hoy0 = new Date(); hoy0.setHours(0,0,0,0);
  const nHoy = L.filter(l => leadMs(l.lead_created_at) >= hoy0.getTime()).length;
  const resp = leadRespuestaMedia();
  const nPers = CC.pers.personas.length, nRepiten = CC.pers.personas.filter(pe => pe.leads.length > 1).length;
  const resumen = [`${L.length.toLocaleString("es")} solicitud${L.length===1?"":"es"}`,
    nPers < L.length ? `${nPers.toLocaleString("es")} persona${nPers===1?"":"s"} (${nRepiten} escribieron más de una vez)` : "",
    nHoy ? `${nHoy} hoy` : "", resp ? `respondes en ${resp} en promedio` : ""].filter(Boolean).join(" · ");

  /* Ciudades sin importar mayúsculas ni tildes, las con más solicitudes primero. */
  const porCiudad = new Map();
  L.forEach(l => { const t = leadCiudad(l), k = leadSinTildes(t); if(!k) return;
    const c = porCiudad.get(k) || { t, n: 0 }; c.n++; porCiudad.set(k, c); });
  const ciudades = [...porCiudad.entries()].sort((x, y) => y[1].n - x[1].n || LEAD_ABC.compare(x[1].t, y[1].t));
  const nAnuncios = L.filter(leadDeAnuncio).length;
  const opt = (v, t, cur) => `<option value="${esc(v)}" ${v===cur?"selected":""}>${esc(t)}</option>`;
  const porCampana = new Map();
  L.forEach(l => { const k = leadCampana(l); if(k){ if(!porCampana.has(k)) porCampana.set(k, []); porCampana.get(k).push(l); } });
  const campanas = [...porCampana.entries()].sort((x, y) => y[1].length - x[1].length);
  const sinCampana = L.some(l => !leadCampana(l));
  const hayFiltro = CC.ciudad || CC.origen || CC.fecha || CC.campana || CC.etiqueta;
  const etiquetas = leadEtiquetasEnUso();
  const sinEtiqueta = (agr ? CC.pers.personas.filter(pe => !pe.tags.length).length : L.filter(l => !leadPersona(l).tags.length).length);
  const fechaBtn = ([k, t]) => `<button class="ld-chip ${CC.fecha===k?'on':''}" data-leadfecha="${k}" ${CC.fecha===k?'aria-pressed="true"':'aria-pressed="false"'}>${esc(t)}</button>`;
  const filtros = `<div class="ld-filters">
      <label class="ld-search"><span aria-hidden="true">⌕</span><input id="leadQ" type="search" placeholder="Buscar por nombre, teléfono o ciudad" value="${esc(CC.q)}" autocomplete="off" enterkeyhint="search"></label>
      <div class="ld-fechas" role="group" aria-label="Periodo">
        <span class="ld-flabel">Periodo</span>
        ${LEAD_FECHAS_BOTONES.map(fechaBtn).join("")}
        ${CC.fecha && !LEAD_FECHAS_BOTONES.some(([k]) => k === CC.fecha) ? `<button class="ld-chip on" data-leadfecha="${esc(CC.fecha)}">${esc((LEAD_FECHAS.find(x => x[0] === CC.fecha) || [])[1] || "")}</button>` : ""}
        ${CC.fecha === "rango" ? `<span class="ld-rango"><label>Desde <input type="date" data-leadrango="desde" value="${esc(CC.desde)}" max="${esc(CC.hasta || leadYmd(new Date()))}"></label><label>Hasta <input type="date" data-leadrango="hasta" value="${esc(CC.hasta)}" min="${esc(CC.desde || "")}" max="${esc(leadYmd(new Date()))}"></label></span>` : ""}
      </div>
      <div class="ld-selects">
        <label class="ld-fsel"><span>📍 Ciudad</span><select class="ld-sel ${CC.ciudad?'on':''}" data-leadfiltro="ciudad">${opt("", "Todas (" + ciudades.length + ")", CC.ciudad)}${ciudades.map(([k, c]) => opt(k, c.t + " · " + c.n, CC.ciudad)).join("")}</select></label>
        <label class="ld-fsel"><span>Origen</span><select class="ld-sel ${CC.origen?'on':''}" data-leadfiltro="origen">${opt("", "Todo", CC.origen)}${opt(LEAD_ANUNCIOS, "Solo de anuncios de Meta · " + nAnuncios, CC.origen)}${Object.entries(LEAD_ORIGEN_T).map(([k, t]) => opt(k, t, CC.origen)).join("")}</select></label>
        ${campanas.length ? `<label class="ld-fsel"><span>Campaña</span><select class="ld-sel ${CC.campana?'on':''}" data-leadfiltro="campana">${opt("", "Todas", CC.campana)}${campanas.map(([k]) => opt(k, k, CC.campana)).join("")}${sinCampana ? opt(LEAD_SIN_CAMPANA, "Sin campaña", CC.campana) : ""}</select></label>` : ""}
        <label class="ld-fsel"><span>🏷 Etiqueta</span><select class="ld-sel ${CC.etiqueta?'on':''}" data-leadfiltro="etiqueta">${opt("", etiquetas.length ? "Todas (" + etiquetas.length + ")" : "Aún no hay", CC.etiqueta)}${etiquetas.map(([k, c]) => opt(k, c.t + " · " + c.n, CC.etiqueta)).join("")}${etiquetas.length && sinEtiqueta ? opt(LEAD_SIN_ETIQUETA, "Sin etiqueta · " + sinEtiqueta, CC.etiqueta) : ""}</select></label>
        <label class="ld-fsel"><span>Orden</span><select class="ld-sel" data-leadorden>${LEAD_ORDEN.map(([k, t]) => opt(k, t, state.leadOrden || "recientes")).join("")}</select></label>
        <button class="ld-chip ${agr?'on':''}" data-leadagrupar aria-pressed="${agr}" title="${agr ? "Ver cada envío por separado" : "Juntar los envíos de la misma persona (mismo teléfono, correo o nombre)"}">👥 Agrupar por persona</button>
        ${hayFiltro ? `<button class="ld-clear" data-leadlimpiar>Quitar filtros</button>` : ""}
      </div>
      ${CC.origen === LEAD_ANUNCIOS ? `<p class="ld-fnota muted">Solo formularios que llegaron desde un anuncio pagado, como los cuenta el Administrador de anuncios de Meta. Para comparar, elige el mismo periodo que tienes allá.</p>` : ""}
    </div>`;
  /* Rendimiento por campaña: cuántas llegaron, cuántas se cotizaron y ganaron.
     Tocar una la deja como filtro. */
  const camps = campanas.length ? `<div class="ld-camps" aria-label="Campañas de Meta">${campanas.map(([k, xs]) => {
      const cot = xs.filter(l => ["cotizado","ganado"].includes(l.status)).length, won = xs.filter(l => l.status === "ganado").length;
      const meta = [...new Set(xs.map(leadCampanaMeta))], propio = meta.some(m => CC.alias.has(m));
      const orig = meta.join(" + ");
      if(CC.campEdit === k) return `<form class="ld-camp ld-camp-form" data-leadcampform="${esc(k)}">
          <input id="ldCampName" value="${esc(k)}" maxlength="80" aria-label="Nombre de la campaña" autocomplete="off" enterkeyhint="done">
          <small title="${esc(orig)}">En Meta: ${esc(orig)}</small>
          <span class="ld-camp-btns"><button type="submit" class="btn sm">Guardar</button>${propio ? `<button type="button" class="btn ghost sm" data-leadcamporig="${esc(k)}">Volver al de Meta</button>` : ""}<button type="button" class="btn ghost sm" data-leadcampcancel>Cancelar</button></span>
        </form>`;
      return `<div class="ld-camp-w ${CC.campana===k?'on':''}"><button class="ld-camp ${CC.campana===k?'on':''}" data-leadcamp="${esc(k)}" title="${esc(propio ? "En Meta: " + orig : "Filtrar por esta campaña")}"><b>${esc(k)}</b><span>${xs.length} solicitud${xs.length===1?"":"es"}${cot ? " · " + cot + " cotizada" + (cot===1?"":"s") : ""}${won ? " · " + won + " ganada" + (won===1?"":"s") : ""}</span></button><button class="ld-camp-ed" data-leadcampedit="${esc(k)}" title="Ponerle tu nombre a esta campaña" aria-label="Renombrar ${esc(k)}">✎</button></div>`;
    }).join("")}</div>` : "";

  requestAnimationFrame(leadSelPintar);
  return `<div class="grid ld">
    <div class="card s12 ld-card">
      <div class="ld-head">
        <div class="ld-title"><h2>Centro de clientes</h2><p>${esc(resumen)}</p></div>
        <div class="ld-tools">
          <button class="btn sm" data-leadnuevo>＋ Nuevo cliente</button>
          ${CC.conn ? `<button class="btn ghost sm" data-leadsync ${CC.busy?'disabled':''}>${CC.busy==="sync"?"Trayendo…":"↻ Traer ahora"}</button>` : `<button class="btn sm" data-leadconnect>Conectar Meta</button>`}
          <button class="btn ghost sm" data-leadtpl>✎ Mensaje</button>
          <details class="ld-more"><summary class="btn ghost sm" aria-label="Más opciones">⋯</summary><div class="ld-menu">
            <button data-leadcsv>⇪ Importar CSV de Meta</button>
            <button data-leadconnect>⚙ Conexión con Meta</button>
            <button data-avisosopen>🔔 Avisos al teléfono</button>
          </div></details>
        </div>
      </div>
      ${leadConexionHTML()}
      ${leadResumenRoasHTML()}
      <nav class="ld-tabs" aria-label="Etapas">${leadTabsHTML()}</nav>
      ${filtros}
      ${camps}
      ${CC.connectOpen ? leadConectarHTML() : ""}
      ${CC.tplOpen ? leadPlantillaHTML() : ""}
      <div id="ldLista">${leadListaHTML()}</div>
    </div>
  </div>
  <div id="ldPanel">${leadPanelHTML(a)}</div>
  <input type="file" id="leadCsv" accept=".csv,.tsv,text/csv,text/plain" hidden>`;
}

function leadConexionHTML(){
  const c = CC.conn;
  if(!c) return `<p class="ld-conn"><span class="ld-dot off"></span>Meta sin conectar · los formularios llegarán solos cuando conectes tu página.</p>`;
  const mal = c.last_sync_ok === false;
  const cuando = c.last_sync_at ? "hace " + timeAgo(c.last_sync_at) : "aún sin sincronizar";
  return `<p class="ld-conn ${mal?'is-bad':''}"><span class="ld-dot"></span>Meta · <b>${esc(c.page_name || c.page_id)}</b> · ${esc(mal ? "Error: " + (c.last_sync_msg || "") : (c.last_sync_msg || "Conectada"))} · ${esc(cuando)}</p>`;
}

function leadConectarHTML(){
  if(CC.pick){
    return `<div class="ld-panel"><h3>¿Qué página conecto?</h3>
      ${CC.pick.map(p => `<button class="btn secondary sm" data-leadpage="${esc(p.id)}" style="margin:0 8px 8px 0">${esc(p.name)}</button>`).join("")}
      <div><button class="btn ghost sm" data-leadcancel>Cancelar</button></div></div>`;
  }
  const c = CC.conn;
  return `<div class="ld-panel">
    <h3>${c ? "Conexión con Meta" : "Conectar tu página de Facebook"}</h3>
    <ol class="lead-pasos">
      <li>En <b>developers.facebook.com</b> abre tu app (tipo <b>Negocios</b>).</li>
      <li>En el <b>Explorador de la API Graph</b> elige la app y pide <code>leads_retrieval</code>, <code>ads_management</code>, <code>pages_manage_ads</code>, <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_manage_metadata</code> y <code>business_management</code>. Genera el token y, en la ventana de Facebook, marca tu página.</li>
      <li>Pega aquí el token, con el <b>ID</b> y la <b>clave secreta</b> de la app (Configuración → Básica): ANIMA lo cambia por uno que no vence.</li>
    </ol>
    <label class="lead-f">Token de acceso<textarea id="leadTok" rows="3" autocomplete="off" spellcheck="false" placeholder="EAAB…"></textarea></label>
    <div class="lead-f2">
      <label class="lead-f">ID de la app<input id="leadAppId" autocomplete="off" inputmode="numeric" placeholder="1234567890"></label>
      <label class="lead-f">Clave secreta de la app<input id="leadAppSecret" type="password" autocomplete="off" placeholder="••••••••"></label>
    </div>
    <p class="muted" style="font-size:12px;margin:6px 0 12px">El token viaja una vez a tu servidor de ANIMA y queda cifrado ahí. No se guarda en este dispositivo.</p>
    <button class="btn sm" data-leaddoconnect ${CC.busy?'disabled':''}>${CC.busy==="connect"?"Conectando…":(c?"Reconectar":"Conectar")}</button>
    <button class="btn ghost sm" data-leadcancel>Cancelar</button>
    ${c ? `<button class="btn ghost sm" data-leadwebhook>Datos del webhook</button><button class="btn ghost sm pd-del" data-leaddisconnect>Desconectar</button>` : ""}
    <div id="leadWebhookBox"></div>
  </div>`;
}

function leadPlantillaHTML(){
  return `<div class="ld-panel">
    <h3>Mensaje de confirmación</h3>
    <p class="muted" style="font-size:12.5px;margin-top:0">Es el que se abre en WhatsApp. Puedes escribir <code>{nombre}</code>, <code>{ciudad}</code>, <code>{medidas}</code>, <code>{idea}</code> y <code>{fotos}</code>; si la persona no dejó ese dato, la línea se omite.</p>
    <textarea id="leadTplText" rows="7" class="lead-msg">${esc(leadTpl())}</textarea>
    <div style="margin-top:10px"><button class="btn sm" data-leadtplsave>Guardar</button> <button class="btn ghost sm" data-leadtplreset>Volver al original</button> <button class="btn ghost sm" data-leadcancel>Cerrar</button></div>
  </div>`;
}

/* Formulario para editar (o crear a mano) nombre, contacto y datos del muro. */
const LEAD_CAMPOS = [
  ["full_name", "Nombre", "text", "Nombre y apellido", "name"],
  ["phone", "WhatsApp / teléfono", "tel", "+56 9 1234 5678", "tel"],
  ["email", "Correo", "email", "nombre@correo.cl", "email"],
  ["city", "Ubicación del muro", "text", "Ciudad, comuna", "off"],
  ["measures", "Medidas", "text", "Ej: 4 × 2,5 m", "off"],
  ["idea", "Idea del diseño", "textarea", "Qué quiere pintar", "off"],
  ["campaign_name", "Campaña / origen", "text", "Ej: Murales Oct 2026, Instagram, recomendado", "off"]
];
function leadFormHTML(l){
  const v = l || {};
  const camps = [...new Set(leadsList().map(leadCampanaMeta).filter(Boolean))];
  return `<div class="ld-dsec ld-form">
    ${LEAD_CAMPOS.map(([k, t, tipo, ph, ac]) => tipo === "textarea"
      ? `<label class="lead-f">${t}<textarea id="ldf_${k}" rows="3" placeholder="${esc(ph)}">${esc(v[k] || "")}</textarea></label>`
      : `<label class="lead-f">${t}<input id="ldf_${k}" type="${tipo}" value="${esc(v[k] || "")}" placeholder="${esc(ph)}" autocomplete="${ac}" ${k==="campaign_name"?'list="ldCampList"':""} ${tipo==="tel"?'inputmode="tel"':""}></label>`).join("")}
    <datalist id="ldCampList">${camps.map(c => `<option value="${esc(c)}">`).join("")}</datalist>
    ${l && l.client_id ? `<p class="muted" style="font-size:12px;margin:2px 0 10px">El nombre y el contacto también se actualizan en su Vínculo${l.project_id ? " y en el proyecto" : ""}.</p>` : ""}
    <div class="ld-form-acts"><button class="btn sm" data-leadsave="${esc(v.id || "")}" ${CC.busy==="save"?"disabled":""}>${CC.busy==="save" ? "Guardando…" : (l ? "Guardar cambios" : "Crear cliente")}</button>
    <button class="btn ghost sm" data-leadeditcancel>Cancelar</button></div>
  </div>`;
}

/* Lo que la solicitud ya tiene en el Taller: Vínculo, Proyecto y Cotización. */
function leadTallerHTML(a, l){
  const cli = leadVinculo(a, l), pr = leadProyecto(a, l), q = leadCotizacion(l);
  const fila = (ico, t, v, attr) => `<button class="ld-link" ${attr}><span class="ld-link-i" aria-hidden="true">${ico}</span><span class="ld-link-t"><small>${t}</small><b>${v}</b></span><span aria-hidden="true">›</span></button>`;
  return `<div class="ld-dsec"><span class="ld-lbl">En el Taller</span>
    <div class="ld-links">
      ${cli ? fila("◉", "Vínculo", esc(cli.c.name), `data-leadgovin="${cli.i}"`) : ""}
      ${pr ? fila("▣", "Proyecto · " + esc(flowOf(pr.p.st)), esc(pr.p.t) + (pr.p.budget ? " · " + esc(money(pr.p.budget)) : ""), `data-leadgoproj="${pr.i}"`) : ""}
      ${q ? fila("✎", "Cotización", esc(q.title || "Cotización") + (q.total != null ? " · " + esc(money(q.total)) : ""), `data-leadgoquote="${esc(q.id)}"`) : ""}
    </div>
    <div class="ld-taller-acts">
      <button class="btn sm" data-leadcotizar="${esc(l.id)}" ${CC.busy==="cotizar"?"disabled":""}>${CC.busy==="cotizar" ? "Preparando…" : (q ? "✎ Abrir cotización" : "✎ Cotizar")}</button>
      ${!pr ? `<button class="btn ghost sm" data-leadproyecto="${esc(l.id)}" ${CC.busy?"disabled":""}>▣ Crear proyecto</button>` : ""}
      ${!cli ? `<button class="btn ghost sm" data-leadvinculo="${esc(l.id)}" ${CC.busy?"disabled":""}>◉ Guardar en Vínculos</button>` : ""}
    </div>
    <small class="muted">${pr ? "Cuando el proyecto pase a «Aprobado», la solicitud queda como ganada." : "Cotizar crea el Vínculo y el proyecto en «Cotizando», con los datos del muro."}</small>
  </div>`;
}

/* Etiquetas de la persona en la ficha: se quitan con ✕ y se agregan escribiendo
   (con las que ya usas como sugerencia, a un toque). */
function leadEtiquetasPanelHTML(l){
  const pe = leadPersona(l), mias = new Set(pe.tags.map(deburr));
  const otras = leadEtiquetasEnUso().filter(([k]) => !mias.has(k)).slice(0, 12);
  return `<div class="ld-dsec"><span class="ld-lbl">Etiquetas${pe.leads.length > 1 ? " · de la persona" : ""}</span>
    <div class="ld-tags ld-tags-ed">${pe.tags.length ? pe.tags.map(t => `<span class="ld-tag" style="--h:${leadTagTono(t)}">${esc(t)}<button type="button" class="ld-tag-x" data-leadtagquitar="${esc(t)}" aria-label="Quitar ${esc(t)}">✕</button></span>`).join("") : `<span class="muted" style="font-size:13px">Sin etiquetas.</span>`}</div>
    <div class="ld-tag-add"><input id="ldTagIn" maxlength="${LEAD_TAG_LARGO}" placeholder="Nueva etiqueta: urgente, volver a llamar, empresa…" autocomplete="off" enterkeyhint="done" aria-label="Nueva etiqueta"><button type="button" class="btn ghost sm" data-leadtagadd>Agregar</button></div>
    ${otras.length ? `<div class="ld-tags ld-tags-sug">${otras.map(([k, c]) => `<button type="button" class="ld-tag is-sug" style="--h:${leadTagTono(c.t)}" data-leadtagsug="${esc(c.t)}">＋ ${esc(c.t)}</button>`).join("")}</div>` : ""}
  </div>`;
}
/* Todos los envíos de esa persona, del más reciente al más antiguo. */
function leadEnviosHTML(l){
  const pe = leadPersona(l); if(pe.leads.length < 2) return "";
  return `<div class="ld-dsec"><span class="ld-lbl">Escribió ${pe.leads.length} veces</span>
    <div class="ld-envlist">${pe.leads.map(x => {
      const est = LEAD_ESTADOS[x.status] || LEAD_ESTADOS.nuevo, esta = String(x.id) === String(l.id);
      const por = esta ? "" : leadPorQueJuntas(l, x);
      return `<button type="button" class="ld-env ${esta ? "is-cur" : ""}" ${esta ? "disabled" : `data-leadenvio="${esc(x.id)}"`}>
        <span class="ld-env-t"><b>${esc(postDate(x.lead_created_at))}${esta ? " · esta" : ""}</b><small>${esc([leadCampana(x) || LEAD_ORIGEN_T[leadOrigen(x)], x.idea, por && "mismo " + por].filter(Boolean).join(" · "))}</small></span>
        <span class="lb ${est.cls}">${esc(est.t)}</span></button>`;
    }).join("")}</div>
    <small class="muted">Se ven juntas porque comparten teléfono, correo o nombre completo. Cada envío sigue guardado por separado.</small>
  </div>`;
}

/* Detalle en un panel lateral (hoja completa en el teléfono): la lista
   queda detrás, como en Meta. Con l = null es el alta manual. */
function vLeadPanel(a, l){
  const nuevo = !l;
  const editando = nuevo || CC.edit;
  const cab = `<header class="ld-dh">
      <span class="ld-av lg">${initials((l && l.full_name) || "+")}</span>
      <div class="ld-dh-t"><h3>${nuevo ? "Nuevo cliente" : esc(leadNombre(l))}</h3><small>${nuevo ? "Alguien que te escribió por otro lado: Instagram, WhatsApp, una recomendación…" : esc([l.phone, l.email].filter(Boolean).join(" · ") || "Sin contacto")}</small></div>
      ${!nuevo && !CC.edit ? `<button class="ld-x ld-ed" data-leadedit="${esc(l.id)}" aria-label="Editar datos" title="Editar nombre y contacto">✎</button>` : ""}
      <button class="ld-x" data-leadback aria-label="Cerrar">✕</button>
    </header>`;
  const marco = inner => `<div class="ld-scrim ${CC.anim?'entra':''}" data-leadback></div>
  <aside class="ld-drawer ${CC.anim?'entra':''}" tabindex="-1" role="dialog" aria-modal="true" aria-label="${nuevo ? "Nuevo cliente" : "Solicitud de " + esc(l.full_name || "cliente")}">${cab}${inner}</aside>`;
  if(editando) return marco(leadFormHTML(l));

  const wa = leadWaNumero(l.phone);
  const dato = (k, v) => v ? `<div class="ld-kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>` : "";
  const extra = (l.answers || []).filter(x => !LEAD_CLAVE_CONTACTO.test(leadClaveNorm(x.key)) && !LEAD_CLAVE_CONTACTO.test(leadClaveNorm(x.label)))
    .map(x => `<div class="ld-kv"><span>${esc(x.label || x.key)}</span><b>${esc(x.value || "—")}</b></div>`).join("");
  const hito = (t, f) => f ? `<li><b>${esc(t)}</b><span>${esc(postDate(f))}</span></li>` : "";
  const puedeConfirmar = l.status === "nuevo" || l.status === "revisado";
  return marco(`
    <div class="ld-quick">
      ${wa ? `<button class="ld-wa big" data-leadwa="${esc(l.id)}">${WA_SVG}<span>${puedeConfirmar ? "Confirmar por WhatsApp" : "Abrir WhatsApp"}</span></button>`
           : `<button class="ld-wa big is-add" data-leadedit="${esc(l.id)}">${WA_SVG}<span>Agregar WhatsApp</span></button>`}
      ${l.phone ? `<a class="btn ghost sm" href="tel:${esc(l.phone)}">☎ Llamar</a>` : ""}
      ${l.email ? `<a class="btn ghost sm" href="mailto:${esc(l.email)}">✉ Correo</a>` : ""}
    </div>
    <div class="ld-dsec"><span class="ld-lbl">Etapa</span>${leadEtapaSelect(l, "wide")}</div>
    ${leadEtiquetasPanelHTML(l)}
    ${leadEnviosHTML(l)}
    ${leadTallerHTML(a, l)}
    <div class="ld-dsec"><span class="ld-lbl">El muro <button class="ld-mini" data-leadedit="${esc(l.id)}">✎ Editar</button></span>
      ${dato("Ubicación", l.city)}${dato("Medidas", l.measures)}${dato("Idea del diseño", l.idea)}${dato("Fotos", l.photos_via)}
      ${!(l.city||l.measures||l.idea||l.photos_via) ? `<p class="muted" style="margin:4px 0 0;font-size:13px">No dejó datos del muro.</p>` : ""}
    </div>
    <div class="ld-dsec"><span class="ld-lbl">Mensaje de WhatsApp</span>
      <textarea id="leadMsg" rows="7" class="lead-msg">${esc(!puedeConfirmar && l.message ? l.message : leadMensaje(l))}</textarea>
      <small class="muted">Se abre en WhatsApp para que lo envíes tú. ${puedeConfirmar ? "Al confirmar, pasa a «Contactada» y queda en Vínculos." : ""}</small>
    </div>
    <div class="ld-dsec"><span class="ld-lbl">Notas internas</span>
      <textarea id="leadNotes" rows="3" class="lead-msg" data-leadnotes="${esc(l.id)}" placeholder="Solo las ves tú: presupuesto, fechas, lo que conversaron…">${esc(l.notes || "")}</textarea>
    </div>
    ${extra ? `<div class="ld-dsec"><span class="ld-lbl">Respuestas del formulario</span>${extra}</div>` : ""}
    <div class="ld-dsec"><span class="ld-lbl">Historial</span><ul class="ld-time">
      ${hito("Llegó", l.lead_created_at)}${hito("La leíste", l.reviewed_at)}${hito("Contactada", l.contacted_at)}${hito("Cotizada", l.quoted_at)}${hito("Ganada", l.won_at)}
    </ul>
      <p class="muted" style="font-size:12px;margin:8px 0 0">${esc([LEAD_ORIGEN_T[leadOrigen(l)], l.campaign_name, l.ad_name].filter(Boolean).join(" · "))}</p>
    </div>`);
}

/* ---------- acciones ---------- */
/* Abrir una solicitud nueva la da por leída (el contador baja al tiro). */
function CC_open(id){
  const l = leadById(id); if(!l) return;
  const eraNueva = l.status === "nuevo";
  if(eraNueva){
    leadPatch(id, { status:"revisado", reviewed_at:new Date().toISOString() }).catch(e => console.error(e));
  }
  CC.edit = false; CC.nuevo = false;
  /* La lista se queda donde estaba; el panel de otra solicitud parte arriba. */
  const pos = leadPosicion(); pos.d = null; pos.foco = null;
  CC.anim = !document.querySelector(".ld-drawer"); state.leadOpen = id; leadPintarPanel(pos); CC.anim = false;
  if(eraNueva){
    /* Pasó a «Por responder»: cambian los contadores y su fila, no la pantalla. */
    leadPintarTabs(); leadPintarMarca();
    const f = leadFilaDe(id), sigue = (state.leadTab || "activas") === "activas" && !["etapa", "actividad"].includes(state.leadOrden);
    if(f && sigue) f.outerHTML = leadFilaHTML(l); else leadPintarLista();
  }
  requestAnimationFrame(() => { const d = document.querySelector(".ld-drawer"); if(d) d.focus && d.focus(); });
}
function CC_close(){
  const d = document.querySelector(".ld-drawer"), s = document.querySelector(".ld-scrim");
  const cerrar = () => { state.leadOpen = null; CC.edit = false; CC.nuevo = false; leadPintarPanel(); };
  if(!d || matchMedia("(prefers-reduced-motion: reduce)").matches){ cerrar(); return; }
  d.classList.add("sale"); if(s) s.classList.add("sale");
  setTimeout(cerrar, 180);
}

async function leadCambiarEtapa(id, st){
  const l = leadById(id); if(!l || !LEAD_ESTADOS[st]) return;
  /* Se anota antes: pasar a ganada aprueba el proyecto y eso redibuja todo STUDIO. */
  const pos = leadPosicion();
  const patch = { status: st }, sello = LEAD_SELLO[st];
  if(sello && !l[sello]) patch[sello] = new Date().toISOString();
  try{
    await leadPatch(id, patch);
    /* El Taller sigue a la etapa: cotizada abre su proyecto en «Cotizando»,
       ganada lo pasa a «Aprobado» si aún esperaba. */
    if(st === "cotizado" && !leadProyecto(me(), l)){ await leadAProyecto(l); toast("✓ Cotizada · proyecto creado en el Taller"); }
    if(st === "ganado"){
      const pr = leadProyecto(me(), l) || (await leadAProyecto(l), leadProyecto(me(), l));
      if(pr && flowOf(pr.p.st) === "Cotizando"){ await setProjectStatus(pr.i, "Aprobado"); toast("✓ Ganada · el proyecto pasó a «Aprobado»"); }
    }
    leadsRefresh(true, pos);
  }
  catch(err){ toast("No se pudo guardar: " + (err.message || err)); leadsRefresh(true, pos); }
}

/* WhatsApp desde la fila: si la solicitud aún espera respuesta abre el
   mensaje de confirmación y la marca como contactada; si ya se conversó,
   solo abre el chat. */
async function leadWhatsappRapido(id){
  const l = leadById(id); if(!l) return;
  const num = leadWaNumero(l.phone);
  if(!num){ toast("Esta solicitud no trae un teléfono válido."); return; }
  if(l.status === "nuevo" || l.status === "revisado"){ leadConfirmar(id, leadMensaje(l)); return; }
  window.open("https://wa.me/" + num, "_blank", "noopener");
}

/* Confirmar: abre WhatsApp (en el mismo toque, para que el navegador no lo
   bloquee), marca la solicitud como contactada y deja a la persona en Vínculos. */
async function leadConfirmar(id, msgDado){
  const l = leadById(id); if(!l) return;
  const msg = msgDado || (document.getElementById("leadMsg") || {}).value || leadMensaje(l);
  const num = leadWaNumero(l.phone);
  if(!num){ toast("Esta solicitud no trae un teléfono válido."); return; }
  window.open("https://wa.me/" + num + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
  try{
    const client_id = await leadAVinculo(l);
    // Confirmar no retrocede una solicitud que ya iba más adelante (cotizada, ganada).
    const patch = { message:msg, client_id: client_id || l.client_id || null };
    if(l.status === "nuevo" || l.status === "revisado"){ patch.status = "contactado"; if(!l.contacted_at) patch.contacted_at = new Date().toISOString(); }
    await leadPatch(id, patch);
    toast("✓ " + (l.full_name || "Solicitud") + (patch.status ? " quedó como contactada" : ": WhatsApp abierto"));
    leadsRefresh(true);
  }catch(e){ console.error(e); toast("Se abrió WhatsApp, pero no se pudo guardar el estado: " + (e.message || e)); }
}

/* La persona pasa a Vínculos (si ya estaba, por teléfono o correo, se reusa). */
async function leadAVinculo(l){
  const a = me();
  if(l.client_id) return l.client_id;
  const tel = leadWaNumero(l.phone), mail = String(l.email || "").toLowerCase();
  const ya = (a.clients || []).find(c => (tel && leadWaNumero(c.phone) === tel) || (mail && String(c.email || "").toLowerCase() === mail));
  if(ya) return ya._id;
  const notas = ["Solicitud desde anuncio de Meta", l.city && "Muro: " + l.city, l.measures && "Medidas: " + l.measures, l.idea && "Idea: " + l.idea].filter(Boolean).join("\n");
  const row = await Cloud.insertRow("clients", { alma_id:a.almaId, name:l.full_name || "Cliente sin nombre", phone:l.phone || null, email:l.email || null, notes:notas, kind:"cliente" });
  (a.clients || (a.clients = [])).unshift({ _id:row.id, name:row.name, email:row.email, phone:row.phone, notes:row.notes, kind:"Cliente", role:"", created:row.created_at });
  return row.id;
}

/* ---------- conexión con el Taller ---------- */
function leadVinculo(a, l){
  const L = a.clients || [];
  let i = l.client_id ? L.findIndex(c => c._id === l.client_id) : -1;
  if(i < 0){ const tel = leadWaNumero(l.phone); if(tel) i = L.findIndex(c => leadWaNumero(c.phone) === tel); }
  return i >= 0 ? { c: L[i], i } : null;
}
function leadProyecto(a, l){
  if(!l.project_id) return null;
  const i = (a.projects || []).findIndex(p => p._id === l.project_id);
  return i >= 0 ? { p: a.projects[i], i } : null;
}
function leadCotizacion(l){
  const Q = state.cloudQuotes || [];
  return (l.quote_id && Q.find(q => q.id === l.quote_id)) || (l.project_id && Q.find(q => q.project_id === l.project_id)) || null;
}
/* Desde Vínculos y Proyectos: la solicitud que los originó. */
function leadDeVinculo(c){ return c && leadsList().find(l => (c._id && l.client_id === c._id) || (c.phone && leadWaNumero(l.phone) && leadWaNumero(l.phone) === leadWaNumero(c.phone))) || null; }
function leadDeProyecto(p){ return p && p._id && leadsList().find(l => l.project_id === p._id) || null; }

/* Botón de WhatsApp reutilizable (Vínculos, Proyectos). */
function waBoton(phone, nombre, cls){
  const n = leadWaNumero(phone); if(!n) return "";
  return `<a class="ld-wa ${cls||""}" href="https://wa.me/${n}" target="_blank" rel="noopener" title="Escribir a ${esc(leadPrimerNombre(nombre) || "este contacto")} por WhatsApp">${WA_SVG}<span>WhatsApp</span></a>`;
}
/* Línea «Llegó por…» con enlace a la solicitud, para las fichas del Taller. */
function leadOrigenHTML(l){
  if(!l) return "";
  const est = LEAD_ESTADOS[l.status] || LEAD_ESTADOS.nuevo;
  return `<button class="ld-origen" data-leadgo="${esc(l.id)}"><span class="ld-origen-i" aria-hidden="true">✦</span><span><small>Llegó por el Centro de clientes · ${esc(postDate(l.lead_created_at))}</small><b>${esc(leadCampana(l) || LEAD_ORIGEN_T[leadOrigen(l)])}</b></span><span class="lb ${est.cls}">${esc(est.t)}</span></button>`;
}
function leadIrA(id){
  state.leadOpen = null; CC.edit = CC.nuevo = false;
  go("centro"); setTimeout(() => CC_open(id), 0);
}

/* ---------- proyectos que ya existían, ganados por anuncios ----------
   Un cliente que llegó por un anuncio pero nunca pasó por el formulario (le escribió
   por WhatsApp, o es anterior a conectar Meta) no tiene solicitud. Desde la ficha del
   proyecto se le crea una solicitud manual enlazada a ese proyecto y a una campaña de
   Meta; el panel Anuncios la cuenta porque nombra una campaña real (adAnima) y su valor
   ganado es el presupuesto del proyecto. Sin cambios en la base: usa las columnas de siempre. */

/* Campañas de Meta que ANIMA conoce (panel Anuncios): solo una de estas entra al ROAS. */
function leadCampanasReales(){
  if(typeof AD === "undefined" || !AD.con) return [];
  return [...new Set(AD.objs.filter(o => o.level === "campaign" && o.name).map(o => String(o.name).trim()))]
    .sort((x, y) => x.localeCompare(y, "es"));
}
/* Una solicitud anotada a mano cuenta como «de anuncios» si nombra una campaña real. */
function leadAtribuida(l){ return !!l && l.source === "manual" && leadCampanasReales().includes(String(l.campaign_name || "").trim()); }

/* Las campañas se cargan una vez, la primera vez que hacen falta (ficha de un
   proyecto o resumen del Centro). Devuelve true si ya se sabe si hay cuenta conectada. */
function leadAnunciosPedir(){
  if(typeof AD === "undefined" || !Cloud.enabled || !me().live || !me().almaId) return false;
  if(AD.con === undefined && !AD.loading && !leadAnunciosPedir._pedido){
    leadAnunciosPedir._pedido = true;
    setTimeout(() => { Promise.resolve(loadAds()).catch(() => {}).then(() => leadVistaAlDia()); }, 0);
  }
  return AD.con !== undefined;
}
/* Redibuja lo que dependía de los anuncios, salvo que estés escribiendo. */
function leadVistaAlDia(){
  if(!["centro", "proyectos"].includes(state.view)) return;
  const f = document.activeElement;
  if(f && f.closest && f.closest("#view") && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return;
  leadVista();
}

/* Tarjeta de la ficha del proyecto: marcar de qué campaña vino, o ver y quitar la marca. */
function leadAnunciosHTML(a, p, l){
  if(!Cloud.enabled || !a.live || !a.almaId || !p._id) return "";
  if(l && l.source !== "manual") return "";                  // ya llegó por un formulario: el origen se ve arriba
  const listo = leadAnunciosPedir();
  const camps = leadCampanasReales();
  const atrib = leadAtribuida(l);
  const f = CC.atrib && CC.atrib.pid === p._id ? CC.atrib : null;
  const titulo = `<div class="pd-sec">Anuncios</div>`;

  if(f){
    /* Por defecto llegó cuando nació el proyecto (su «Creación» en Fechas); si ya estaba marcado, la fecha que se eligió. */
    const dia = f.fecha || (atrib && l.lead_created_at ? adYmd(new Date(l.lead_created_at)) : (projectDate(p, "created") || adYmd(new Date())));
    const camp = f.camp || (atrib ? String(l.campaign_name).trim() : "");
    if(!listo) return `${titulo}<div class="la-box"><span class="muted">Cargando campañas de Meta…</span></div>`;
    if(!camps.length) return `${titulo}<div class="la-box"><p class="la-nota">No hay campañas de Meta para elegir. Conecta tu cuenta publicitaria y vuelve.</p>
      <button class="btn secondary sm" data-go="anuncios">Ir a Anuncios →</button> <button class="btn ghost sm" data-leadatribcancel>Cancelar</button></div>`;
    return `${titulo}<div class="la-box">
      <label class="lead-f">Campaña de Meta
        <select id="laCamp" data-leadatribf="camp"><option value="">Elige la campaña…</option>${camps.map(k => `<option value="${esc(k)}" ${k === camp ? "selected" : ""}>${esc(CC.alias.get(k) || k)}</option>`).join("")}</select></label>
      <label class="lead-f">Cuándo llegó el cliente
        <input id="laFecha" type="date" value="${esc(dia)}" max="${esc(adYmd(new Date()))}" data-leadatribf="fecha"></label>
      <p class="la-nota">Propongo la creación del proyecto; cámbiala si el cliente llegó antes. La fecha decide en qué periodo del ROAS cuenta. ${+p.budget > 0 ? "Aporta " + esc(money(p.budget)) + " de valor ganado." : "<b>Este proyecto no tiene valor total</b>: pon su valor en «Editar» para que sume al ROAS."}</p>
      <div class="la-acts"><button class="btn sm" data-leadatribsave="${esc(p._id)}" ${CC.busy === "atrib" ? "disabled" : ""}>${CC.busy === "atrib" ? "Guardando…" : "Guardar"}</button>
      <button class="btn ghost sm" data-leadatribcancel>Cancelar</button></div></div>`;
  }

  if(atrib){
    const ganada = l.status === "ganado";
    return `${titulo}<div class="la-box is-ok">
      <div class="la-ok"><span class="ld-origen-i" aria-hidden="true">◎</span><span><small>Ganado por anuncios · llegó ${esc(postDate(l.lead_created_at))}</small><b>${esc(leadCampana(l))}</b></span></div>
      <p class="la-nota">${ganada ? (+p.budget > 0 ? "Suma " + esc(money(p.budget)) + " al valor ganado y al ROAS." : "No tiene valor total: no suma al ROAS todavía.") : "Contará como ganado cuando el proyecto pase a «Aprobado»."}</p>
      <div class="la-acts"><button class="btn secondary sm" data-leadatrib="${esc(p._id)}">Cambiar</button>
      <button class="btn ghost sm" data-leadatribquitar="${esc(p._id)}">Quitar</button></div></div>`;
  }

  const hoyFigura = l && l.campaign_name ? ` Hoy figura como «${esc(leadCampana(l))}» y no cuenta en el ROAS.` : "";
  return `${titulo}<div class="la-box">
    <p class="la-nota" style="margin-top:0">¿Este cliente llegó por un anuncio de Meta? Márcalo y su valor suma al ROAS de Anuncios y del Centro de clientes.${hoyFigura}</p>
    <button class="btn secondary sm" data-leadatrib="${esc(p._id)}">◎ Ganado por anuncios</button></div>`;
}

function leadProyectoPorId(id){ return (me().projects || []).find(p => p._id === id); }

async function leadAtribuirProyecto(pid, campana, dia){
  const a = me(), p = leadProyectoPorId(pid); if(!p) return;
  if(!campana || !leadCampanasReales().includes(campana)){ toast("Elige una campaña de Meta de la lista."); return; }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dia || "")){ toast("Pon la fecha en que llegó el cliente."); return; }
  if(dia > adYmd(new Date())){ toast("La fecha en que llegó no puede ser futura."); return; }
  const l = leadDeProyecto(p);
  if(l && l.source !== "manual"){ toast("Este proyecto ya viene de un formulario de Meta."); return; }
  /* Mediodía local: así la fecha no cambia de día según el huso al leerla. */
  const llegada = new Date(dia + "T12:00:00").toISOString();
  const aprobado = projectAprobado(p);
  CC.busy = "atrib"; leadVista();
  try{
    if(l){
      const patch = { campaign_name: campana, lead_created_at: llegada };
      if(aprobado && l.status !== "ganado") patch.status = "ganado";    // marcarlo «ganado por anuncios» es decir que se ganó
      await leadPatch(l.id, patch);
    } else {
      const cli = (a.clients || []).find(c => (p.client_id && c._id === p.client_id) || (p.client && String(c.name || "").toLowerCase() === String(p.client).toLowerCase()));
      const nid = crypto.randomUUID(); CC.propios.add(nid);
      const row = { id: nid, alma_id: a.almaId, source: "manual", status: aprobado ? "ganado" : "cotizado",
        lead_created_at: llegada, campaign_name: campana, project_id: p._id, client_id: (cli && cli._id) || p.client_id || null,
        full_name: p.client || (cli && cli.name) || p.t || "Cliente", phone: (cli && cli.phone) || null, email: (cli && cli.email) || null,
        city: p.city || null, notes: "Atribuido a anuncios desde la ficha del proyecto." };
      const { data, error } = await Cloud.client.from("client_leads").insert(row).select().single();
      if(error) throw error;
      if(!leadById(nid)) (CC.leads || (CC.leads = [])).unshift(data);
    }
    CC.atrib = null;
    toast("✓ " + (p.client || p.t) + " cuenta como ganado por anuncios" + (+p.budget > 0 ? "" : " (sin valor total aún)"));
  }catch(e){ console.error("ANIMA · atribuir a anuncios", e); toast("No se pudo guardar: " + (e.message || e)); }
  CC.busy = ""; leadVista(); try{ renderNav(); }catch(e){}
}

/* Quitar la marca: la solicitud queda (sigue siendo del Taller) pero ya no nombra una campaña. */
async function leadQuitarAtribucion(pid){
  const p = leadProyectoPorId(pid), l = p && leadDeProyecto(p); if(!l || l.source !== "manual") return;
  try{ await leadPatch(l.id, { campaign_name: null }); toast("Ya no cuenta como ganado por anuncios"); }
  catch(e){ toast("No se pudo quitar: " + (e.message || e)); }
  leadVista();
}

/* Crea la Unidad de Trabajo de la solicitud (en «Cotizando») y la enlaza. */
async function leadAProyecto(l){
  const a = me();
  const ya = leadProyecto(a, l); if(ya) return ya.p._id;
  const client_id = await leadAVinculo(l);
  const cli = (a.clients || []).find(c => c._id === client_id);
  const nombre = (cli && cli.name) || l.full_name || "Cliente";
  const desc = [l.measures && "Medidas: " + l.measures, l.idea && "Idea: " + l.idea, l.city && "Ubicación: " + l.city,
                leadCampana(l) && "Origen: " + leadCampana(l)].filter(Boolean).join("\n");
  const hoy = new Date().toISOString().slice(0, 10);
  const v = { t: nombre + (leadCiudad(l) ? " · " + leadCiudad(l) : ""), client: nombre, st: "Cotizando", pct: 0, paid: 0, desc,
              city: leadCiudad(l) || null, context: "Personal", owner: "Mi Taller", responsible: a.name || "" };
  let row;
  try{ row = await Cloud.insertRow("projects", { ...EDITORS.proyecto.toRow(v), client_id, history: [{ st: "Cotizando", at: hoy }], alma_id: a.almaId }); }
  catch(e){ row = await insertRecordRow(EDITORS.proyecto, v, a.almaId); }
  (a.projects || (a.projects = [])).unshift({ _id: row.id, t: v.t, st: "Cotizando", pct: 0, client: nombre, client_id, desc, city: v.city,
    context: "Personal", owner: "Mi Taller", responsible: v.responsible, created: row.created_at, paid: 0, abonos: [], checklist: [], hist: [{ st: "Cotizando", at: hoy }] });
  const patch = { project_id: row.id, client_id };
  if(LEAD_ESTADOS[l.status].i < LEAD_ESTADOS.cotizado.i){ patch.status = "cotizado"; if(!l.quoted_at) patch.quoted_at = new Date().toISOString(); }
  await leadPatch(l.id, patch);
  try{ save(); }catch(e){}
  return row.id;
}

/* Cotizar: Vínculo + proyecto listos y el Cotizador abierto con todo puesto. */
async function leadCotizar(id){
  const l = leadById(id); if(!l) return;
  const q = leadCotizacion(l);
  CC.busy = "cotizar"; leadsRefresh(true);
  try{
    const project_id = await leadAProyecto(l);
    const a = me(), cli = (a.clients || []).find(c => c._id === l.client_id);
    state.leadOpen = null; CC.busy = "";
    go("cotizador");
    if(q){ qLoad(q.id); quoteDraft.lead_id = l.id; return; }
    quoteDraft = blankQuote();
    Object.assign(quoteDraft, {
      client: (cli && cli.name) || l.full_name || "", client_id: l.client_id || null, project_id, lead_id: l.id,
      title: "Cotización · " + ((cli && cli.name) || l.full_name || "cliente"),
      notes: [l.city && "Ubicación: " + l.city, l.measures && "Medidas: " + l.measures, l.idea && "Idea: " + l.idea].filter(Boolean).join("\n")
    });
    state.cotMode = "editor"; state.cotTab = "contenido";
    renderAll();
  }catch(e){ CC.busy = ""; toast("No se pudo preparar la cotización: " + (e.message || e)); leadsRefresh(true); }
}

/* Lo llama el Cotizador al guardar: la solicitud de ese cliente queda
   cotizada y enlazada a la cotización y al proyecto. */
async function leadTrasCotizar(d, total){
  if(!d || !d.id) return;
  /* Mientras el proyecto está en «Cotizando», su valor total es el de la cotización. */
  const a = me(), pi = d.project_id ? (a.projects || []).findIndex(p => p._id === d.project_id) : -1;
  if(pi >= 0 && total > 0 && flowOf(a.projects[pi].st) === "Cotizando" && +a.projects[pi].budget !== total){
    a.projects[pi].budget = total; await patchProject(a.projects[pi], { budget: total });
  }
  if(!Array.isArray(CC.leads)) return;
  const l = (d.lead_id && leadById(d.lead_id)) || (d.project_id && leadsList().find(x => x.project_id === d.project_id))
         || (d.client_id && leadsList().find(x => x.client_id === d.client_id && x.status !== "descartado"));
  if(!l) return;
  const patch = {};
  if(l.quote_id !== d.id) patch.quote_id = d.id;
  if(d.project_id && !l.project_id) patch.project_id = d.project_id;
  if(d.client_id && !l.client_id) patch.client_id = d.client_id;
  if(LEAD_ESTADOS[l.status].i < LEAD_ESTADOS.cotizado.i){ patch.status = "cotizado"; if(!l.quoted_at) patch.quoted_at = new Date().toISOString(); }
  if(!Object.keys(patch).length) return;
  try{ await leadPatch(l.id, patch); try{ renderNav(); }catch(e){} }catch(e){ console.error("ANIMA · lead tras cotizar", e); }
}
/* Lo llama setProjectStatus: si el proyecto se aprueba, la solicitud se gana. */
async function leadTrasProyecto(p){
  const l = leadDeProyecto(p); if(!l) return;
  if(flowOf(p.st) === "Cotizando" || l.status === "ganado" || l.status === "descartado") return;
  try{ await leadPatch(l.id, { status: "ganado", won_at: l.won_at || new Date().toISOString() }); try{ renderNav(); }catch(e){} }
  catch(e){ console.error("ANIMA · lead tras proyecto", e); }
}

/* Guardar la edición (o el alta manual). Nombre y contacto se copian al
   Vínculo y al proyecto enlazados, para que no queden dos versiones. */
async function leadGuardar(id){
  const a = me(), g = k => ((document.getElementById("ldf_" + k) || {}).value || "").trim();
  const f = {}; LEAD_CAMPOS.forEach(([k]) => f[k] = g(k) || null);
  if(!f.full_name && !f.phone && !f.email){ toast("Escribe al menos un nombre o un contacto."); return; }
  if(f.phone && leadWaNumero(f.phone).length < 10){ toast("Ese teléfono no parece válido para WhatsApp (ej: +56 9 1234 5678)."); return; }
  CC.busy = "save"; leadsRefresh(true);
  try{
    if(!id){
      const nid = crypto.randomUUID(); CC.propios.add(nid);
      const row = { id: nid, alma_id: a.almaId, source: "manual", status: "revisado", reviewed_at: new Date().toISOString(), ...f };
      const { data, error } = await Cloud.client.from("client_leads").insert(row).select().single();
      if(error) throw error;
      if(!leadById(nid)) (CC.leads || (CC.leads = [])).unshift(data);
      CC.nuevo = false; state.leadOpen = nid;
      toast("✓ " + (f.full_name || "Cliente") + " quedó en el Centro de clientes");
    } else {
      const l = leadById(id); if(!l) return;
      const antes = l.full_name;
      await leadPatch(id, f);
      const cli = leadVinculo(a, l);
      if(cli && l.client_id){
        const cp = { name: f.full_name || cli.c.name, phone: f.phone, email: f.email };
        await Cloud.updateRow("clients", cli.c._id, cp);
        Object.assign(cli.c, cp);
      }
      const pr = leadProyecto(a, l);
      if(pr && f.full_name && f.full_name !== antes && pr.p.client === antes){
        pr.p.client = f.full_name; await patchProject(pr.p, { client: f.full_name });
      }
      try{ save(); }catch(e){}
      toast("✓ Datos guardados" + (cli && l.client_id ? " · también en Vínculos" : ""));
    }
    CC.edit = false;
  }catch(e){ toast("No se pudo guardar: " + (e.message || e)); }
  CC.busy = ""; leadsRefresh(true);
}

async function leadSync(){
  CC.busy = "sync"; leadVista();
  try{ const r = await leadFn({ action:"sync" }); toast(r.ok ? (r.msg || "Al día") : ("Meta: " + (r.msg || "no respondió"))); }
  catch(e){ toast("No se pudo traer: " + (e.message || e)); }
  CC.busy = ""; await loadLeads();
}

async function leadConectar(pageId){
  const tok = pageId ? CC.draft && CC.draft.token : ((document.getElementById("leadTok") || {}).value || "").trim();
  const app_id = pageId ? CC.draft && CC.draft.app_id : ((document.getElementById("leadAppId") || {}).value || "").trim();
  const app_secret = pageId ? CC.draft && CC.draft.app_secret : ((document.getElementById("leadAppSecret") || {}).value || "").trim();
  if(!tok){ toast("Pega el token de acceso."); return; }
  CC.busy = "connect"; leadVista();
  try{
    const r = await leadFn({ action:"connect", token:tok, app_id, app_secret, page_id:pageId || undefined });
    if(r.elegir){ CC.pick = r.elegir; CC.draft = { token:tok, app_id, app_secret }; }
    else if(r.ok){
      CC.pick = null; CC.draft = null; CC.connectOpen = false;
      const s = r.sync || {};
      toast("✓ Conectada: " + r.page.name + (s.ok ? " · " + (s.msg || "") : "") + (r.vence === "nunca" ? " · el token no vence" : ""));
    }
    else toast(r.msg || "No se pudo conectar.");
  }catch(e){ toast("Meta: " + (e.message || e)); }
  CC.busy = ""; await loadLeads();
}

async function leadDesconectar(){
  if(!confirm("¿Desconectar la página? Las solicitudes que ya llegaron se quedan.")) return;
  try{ await leadFn({ action:"disconnect" }); CC.connectOpen = false; toast("Página desconectada."); }
  catch(e){ toast("No se pudo desconectar: " + (e.message || e)); }
  await loadLeads();
}

async function leadWebhookInfo(){
  const box = document.getElementById("leadWebhookBox"); if(!box) return;
  try{
    const r = await leadFn({ action:"webhook_info" });
    box.innerHTML = `<div class="lead-webhook">
      <p style="margin:0 0 6px"><b>Para que lleguen al instante</b> (opcional): en tu app de Meta → <i>Webhooks</i> → objeto <b>Page</b> → campo <code>leadgen</code>.</p>
      <p style="margin:0">URL de devolución de llamada<br><code>${esc(r.callback_url)}</code></p>
      <p style="margin:6px 0 0">Token de verificación<br><code>${esc(r.verify_token)}</code></p>
      <p class="muted" style="margin:6px 0 0;font-size:12px">${r.firma_lista ? "La firma de Meta ya se puede comprobar." : "Falta la clave secreta de la app: reconecta con ella para abrir el webhook."} Sin webhook igual llegan cada 5 minutos.</p></div>`;
  }catch(e){ box.innerHTML = `<p class="muted">${esc(e.message || e)}</p>`; }
}

/* ---------- plan B: CSV de Meta ---------- */
function leadParseDelim(txt, sep){
  const rows = []; let row = [], cur = "", q = false;
  for(let i = 0; i < txt.length; i++){
    const ch = txt[i];
    if(q){ if(ch === '"'){ if(txt[i+1] === '"'){ cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if(ch === '"'){ q = true; continue; }
    if(ch === sep){ row.push(cur); cur = ""; continue; }
    if(ch === "\n" || ch === "\r"){ if(ch === "\r" && txt[i+1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; continue; }
    cur += ch;
  }
  if(cur || row.length){ row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim()));
}
const LEAD_CSV_META = new Set(["id","created_time","ad_id","ad_name","adset_id","adset_name","campaign_id","campaign_name","form_id","form_name","is_organic","platform","lead_status","inbox_url","full_name","first_name","last_name","phone_number","email"]);
async function leadImportarCsv(file){
  const a = me();
  try{
    const buf = await file.arrayBuffer(), b = new Uint8Array(buf);
    let txt = (b[0] === 0xFF && b[1] === 0xFE) ? new TextDecoder("utf-16le").decode(buf)
            : (b[0] === 0xFE && b[1] === 0xFF) ? new TextDecoder("utf-16be").decode(buf)
            : new TextDecoder("utf-8").decode(buf);
    txt = txt.replace(/^\uFEFF/, "");
    const first = txt.split(/\r?\n/)[0] || "";
    const cuenta = s => first.split(s).length;
    const sep = cuenta("\t") > cuenta(",") ? "\t" : (cuenta(";") > cuenta(",") ? ";" : ",");
    const rows = leadParseDelim(txt, sep);
    if(rows.length < 2){ toast("El archivo no trae solicitudes."); return; }
    const head = rows[0].map(h => String(h).trim());
    const col = n => head.indexOf(n);
    const sinPref = v => String(v || "").trim().replace(/^[a-z]{1,3}:/, "");
    const filas = rows.slice(1).map(r => {
      const g = n => { const i = col(n); return i < 0 ? "" : String(r[i] || "").trim(); };
      const answers = head.map((h, i) => ({ key:h, label:h.replace(/_/g, " "), value:String(r[i] || "").trim() }))
        .filter(x => x.value && !LEAD_CSV_META.has(x.key));
      const f = {
        alma_id:a.almaId, source:"csv", external_id:sinPref(g("id")) || null,
        form_id:sinPref(g("form_id")) || null, form_name:g("form_name") || null,
        ad_id:sinPref(g("ad_id")) || null, ad_name:g("ad_name") || null, campaign_name:g("campaign_name") || null,
        platform:g("platform") || null,
        full_name:g("full_name") || [g("first_name"), g("last_name")].filter(Boolean).join(" ") || null,
        phone:sinPref(g("phone_number")) || null, email:g("email") || null,
        answers, lead_created_at:g("created_time") ? new Date(g("created_time").replace(/([+-]\d{2})(\d{2})$/, "$1:$2")).toISOString() : new Date().toISOString()
      };
      for(const x of answers){
        const t = deburr(x.key + " " + x.label);
        if(/foto/.test(t)) f.photos_via = x.value;
        else if(/ciudad|comuna|ubicacion|donde esta|direccion|city/.test(t)) f.city = f.city ? f.city + " · " + x.value : x.value;
        else if(/medida|dimension|metro|alto|ancho|m2|tamano/.test(t)) f.measures = x.value;
        else if(/idea|diseno|tematica|referencia/.test(t)) f.idea = x.value;
      }
      return f;
    }).filter(f => f.full_name || f.phone || f.email);
    if(!filas.length){ toast("No encontré solicitudes con nombre o teléfono en el archivo."); return; }
    const { data, error } = await Cloud.client.from("client_leads")
      .upsert(filas, { onConflict:"alma_id,external_id", ignoreDuplicates:true }).select("id");
    if(error) throw error;
    const n = (data || []).length;
    toast(n ? `✓ ${n} solicitud${n===1?"":"es"} importada${n===1?"":"s"}` : "Todas esas solicitudes ya estaban.");
  }catch(e){ console.error(e); toast("No se pudo importar: " + (e.message || e)); }
  await loadLeads();
}

/* Contador en el menú (lo pinta navItem en anima.js). */
function leadsBadge(){ const n = leadsPendientes(); return n ? `<span class="nav-badge" title="${n} solicitud${n===1?"":"es"} nueva${n===1?"":"s"}">${n > 9 ? "9+" : n}</span>` : ""; }

document.addEventListener("click", e => {
  const t = e.target;
  if(t.closest("[data-leadstage]")) return;                 // el selector de etapa no abre la ficha
  if(t.closest("[data-leadchk]")) return;                   // ni la casilla de selección
  if(t.closest("[data-leadselvis]")){ leadFilasVisibles().forEach(id => CC.sel.add(id)); leadSelPintar(); return; }
  if(t.closest("[data-leadselnone]")){ CC.sel.clear(); leadSelPintar(); return; }
  if(t.closest("[data-leadseldescartar]")){ leadEtapaVarias([...CC.sel], "descartado"); return; }
  if(t.closest("[data-leadselstage]") || t.closest("[data-leadseltag]") || t.closest("#ldSelBar")) return;
  /* Una etiqueta en la fila filtra por ella (y no abre la ficha). */
  const tf = t.closest("[data-leadtagfiltro]"); if(tf){ CC.etiqueta = CC.etiqueta === tf.dataset.leadtagfiltro ? "" : tf.dataset.leadtagfiltro; CC.ver = 0; CC.sel.clear(); leadVista(); return; }
  const tq = t.closest("[data-leadtagquitar]"); if(tq){ leadEtiquetarAbierta(tq.dataset.leadtagquitar, true); return; }
  const tsg = t.closest("[data-leadtagsug]"); if(tsg){ leadEtiquetarAbierta(tsg.dataset.leadtagsug); return; }
  if(t.closest("[data-leadtagadd]")){ leadEtiquetarAbierta((document.getElementById("ldTagIn") || {}).value); return; }
  const env = t.closest("[data-leadenvio]"); if(env){ CC_open(env.dataset.leadenvio); return; }
  if(t.closest("[data-leadagrupar]")){ state.leadAgrupar = !leadAgrupado(); save(); CC.sel.clear(); CC.ver = 0; leadVista(); return; }
  const ce = t.closest("[data-leadcampedit]"); if(ce){ CC.campEdit = ce.dataset.leadcampedit; leadVista();
    requestAnimationFrame(() => { const i = document.getElementById("ldCampName"); if(i){ i.focus(); i.select(); } }); return; }
  if(t.closest("[data-leadcampcancel]")){ CC.campEdit = null; leadVista(); return; }
  const co = t.closest("[data-leadcamporig]"); if(co){ leadCampRenombrar(co.dataset.leadcamporig, ""); return; }
  if(t.closest("[data-leadreload]")){ CC.leads = undefined; leadVista(); return; }
  const lf = t.closest("[data-leadfecha]"); if(lf){ leadElegirFecha(lf.dataset.leadfecha); return; }
  if(t.closest("[data-leadmas]")){ leadVerMas(false); return; }
  if(t.closest("[data-leadtodas]")){ leadVerMas(true); return; }
  const lt = t.closest("[data-leadtab]"); if(lt){ state.leadTab = lt.dataset.leadtab; CC.sel.clear(); CC.ver = 0; leadPintarTabs(); leadPintarLista(); return; }
  const lwg = t.closest("[data-leadwago]"); if(lwg){ leadWhatsappRapido(lwg.dataset.leadwago); return; }
  const lw = t.closest("[data-leadwa]"); if(lw){ leadConfirmar(lw.dataset.leadwa); return; }
  const le = t.closest("[data-leadedit]"); if(le){
    if(String(state.leadOpen) !== String(le.dataset.leadedit)){ CC_open(le.dataset.leadedit); }
    CC.edit = true; leadPintarPanel();
    requestAnimationFrame(() => { const i = document.getElementById(leadById(le.dataset.leadedit) && !leadById(le.dataset.leadedit).phone ? "ldf_phone" : "ldf_full_name"); if(i) i.focus(); });
    return; }
  const lo = t.closest("[data-leadopen]"); if(lo){ CC_open(lo.dataset.leadopen); return; }
  if(t.closest("[data-leadback]")){ CC_close(); return; }
  if(t.closest("[data-leadlimpiar]")){ CC.ciudad = CC.origen = CC.fecha = CC.campana = CC.etiqueta = CC.desde = CC.hasta = ""; CC.ver = 0; leadVista(); return; }
  const lc = t.closest("[data-leadcamp]"); if(lc){ CC.campana = CC.campana === lc.dataset.leadcamp ? "" : lc.dataset.leadcamp; CC.ver = 0; leadVista(); return; }
  if(t.closest("[data-leadnuevo]")){ state.leadOpen = null; CC.edit = false; CC.nuevo = true; CC.anim = true; leadPintarPanel(); CC.anim = false;
    setTimeout(() => { const i = document.getElementById("ldf_full_name"); if(i) i.focus(); }, 60); return; }
  if(t.closest("[data-leadeditcancel]")){ if(CC.nuevo){ CC_close(); return; } CC.edit = false; leadPintarPanel(); return; }
  const ls = t.closest("[data-leadsave]"); if(ls){ leadGuardar(ls.dataset.leadsave); return; }
  const lq = t.closest("[data-leadcotizar]"); if(lq){ leadCotizar(lq.dataset.leadcotizar); return; }
  const lpr = t.closest("[data-leadproyecto]"); if(lpr){ const l = leadById(lpr.dataset.leadproyecto); if(!l) return;
    CC.busy = "proyecto"; leadsRefresh(true);
    leadAProyecto(l).then(() => toast("✓ Proyecto creado en «Cotizando»")).catch(err => toast("No se pudo crear el proyecto: " + (err.message || err)))
      .finally(() => { CC.busy = ""; leadsRefresh(true); }); return; }
  const lvi = t.closest("[data-leadvinculo]"); if(lvi){ const l = leadById(lvi.dataset.leadvinculo); if(!l) return;
    leadAVinculo(l).then(cid => leadPatch(l.id, { client_id: cid })).then(() => { toast("✓ Guardado en Vínculos"); leadsRefresh(true); })
      .catch(err => toast("No se pudo guardar el vínculo: " + (err.message || err))); return; }
  /* Ficha del proyecto → «Ganado por anuncios» (proyectos que ya existían). */
  const at = t.closest("[data-leadatrib]"); if(at){ CC.atrib = { pid: at.dataset.leadatrib, camp: "", fecha: "" }; leadAnunciosPedir(); leadVista(); return; }
  if(t.closest("[data-leadatribcancel]")){ CC.atrib = null; leadVista(); return; }
  const ats = t.closest("[data-leadatribsave]"); if(ats){ leadAtribuirProyecto(ats.dataset.leadatribsave, (document.getElementById("laCamp") || {}).value, (document.getElementById("laFecha") || {}).value); return; }
  const atq = t.closest("[data-leadatribquitar]"); if(atq){ leadQuitarAtribucion(atq.dataset.leadatribquitar); return; }
  const gv = t.closest("[data-leadgovin]"); if(gv){ state.leadOpen = null; go("clientes"); openDetail("vin", +gv.dataset.leadgovin); return; }
  const gp = t.closest("[data-leadgoproj]"); if(gp){ state.leadOpen = null; go("proyectos"); openDetail("proj", +gp.dataset.leadgoproj); return; }
  const gq = t.closest("[data-leadgoquote]"); if(gq){ state.leadOpen = null; go("cotizador"); qLoad(gq.dataset.leadgoquote); return; }
  const lg = t.closest("[data-leadgo]"); if(lg){ leadIrA(lg.dataset.leadgo); return; }
  const mm = t.closest(".ld-menu button"); if(mm){ const d = mm.closest("details"); if(d) d.open = false; }
  if(t.closest("[data-leadsync]")){ leadSync(); return; }
  if(t.closest("[data-leadconnect]")){ CC.connectOpen = !CC.connectOpen; CC.tplOpen = false; CC.pick = null; leadVista(); return; }
  if(t.closest("[data-leaddoconnect]")){ leadConectar(); return; }
  const lp = t.closest("[data-leadpage]"); if(lp){ leadConectar(lp.dataset.leadpage); return; }
  if(t.closest("[data-leadcancel]")){ CC.connectOpen = false; CC.tplOpen = false; CC.pick = null; CC.draft = null; leadVista(); return; }
  if(t.closest("[data-leaddisconnect]")){ leadDesconectar(); return; }
  if(t.closest("[data-leadwebhook]")){ leadWebhookInfo(); return; }
  if(t.closest("[data-leadtpl]")){ CC.tplOpen = !CC.tplOpen; CC.connectOpen = false; leadVista(); return; }
  if(t.closest("[data-leadtplsave]")){ leadTplSet((document.getElementById("leadTplText") || {}).value || ""); CC.tplOpen = false; toast("✓ Mensaje guardado"); leadVista(); return; }
  if(t.closest("[data-leadtplreset]")){ leadTplSet(""); const ta = document.getElementById("leadTplText"); if(ta) ta.value = LEAD_TPL_DEFAULT; return; }
  if(t.closest("[data-leadcsv]")){ const f = document.getElementById("leadCsv"); if(f) f.click(); return; }
  /* Un clic fuera del menú «⋯» lo cierra. */
  document.querySelectorAll(".ld-more[open]").forEach(d => { if(!d.contains(t)) d.open = false; });
});
document.addEventListener("change", e => {
  const el = e.target; if(!el || !el.closest) return;
  const st = el.closest("[data-leadstage]"); if(st){ leadCambiarEtapa(st.dataset.leadstage, st.value); return; }
  const af = el.closest("[data-leadatribf]"); if(af){ if(CC.atrib) CC.atrib[af.dataset.leadatribf] = af.value; return; }
  const cs = el.closest("[data-leadsel]"); if(cs){ cs.checked ? CC.sel.add(cs.dataset.leadsel) : CC.sel.delete(cs.dataset.leadsel); leadSelPintar(); return; }
  if(el.closest("[data-leadselall]")){ const vis = leadFilasVisibles(); el.checked ? vis.forEach(id => CC.sel.add(id)) : vis.forEach(id => CC.sel.delete(id)); leadSelPintar(); return; }
  const sst = el.closest("[data-leadselstage]"); if(sst){ const v = sst.value; sst.value = ""; if(v) leadEtapaVarias([...CC.sel], v); return; }
  const stg = el.closest("[data-leadseltag]"); if(stg){ let v = stg.value; stg.value = "";
    if(v === "__nueva") v = prompt("Nombre de la etiqueta (por ejemplo: urgente, volver a llamar, empresa)") || "";
    if(v.trim()) leadEtiquetarSeleccion(v); return; }
  const fi = el.closest("[data-leadfiltro]"); if(fi){ CC[fi.dataset.leadfiltro] = fi.value; CC.ver = 0; leadVista(); return; }
  const fr = el.closest("[data-leadrango]"); if(fr){ CC[fr.dataset.leadrango] = fr.value;
    if(CC.desde && CC.hasta && CC.desde > CC.hasta){ if(fr.dataset.leadrango === "desde") CC.hasta = CC.desde; else CC.desde = CC.hasta; }
    CC.ver = 0; leadVista(); return; }
  if(el.closest("[data-leadorden]")){ state.leadOrden = el.value; save(); leadPintarLista(); return; }
  const nt = el.closest("[data-leadnotes]"); if(nt){
    leadPatch(nt.dataset.leadnotes, { notes: nt.value.trim() || null }).then(() => toast("✓ Nota guardada")).catch(err => toast("No se pudo guardar la nota: " + (err.message || err)));
    return; }
  if(el.id === "leadCsv" && el.files && el.files[0]){ leadImportarCsv(el.files[0]); el.value = ""; }
});
document.addEventListener("submit", e => {
  const f = e.target.closest && e.target.closest("[data-leadcampform]"); if(!f) return;
  e.preventDefault(); leadCampRenombrar(f.dataset.leadcampform, (document.getElementById("ldCampName") || {}).value);
});
/* Se espera un respiro entre letras para no redibujar en cada tecla. */
let leadBuscarT = 0;
document.addEventListener("input", e => {
  if(!e.target || e.target.id !== "leadQ") return;
  CC.q = e.target.value; CC.ver = 0;
  clearTimeout(leadBuscarT); leadBuscarT = setTimeout(() => { if(state.view === "centro") leadPintarLista(); }, 80);
});
document.addEventListener("keydown", e => {
  if(state.view !== "centro") return;
  if(e.key === "Enter" && e.target && e.target.id === "ldTagIn"){ e.preventDefault(); leadEtiquetarAbierta(e.target.value); return; }
  if((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches("[data-leadtagfiltro]")){ e.preventDefault(); e.target.click(); return; }
  if(e.key === "Escape" && CC.campEdit){ CC.campEdit = null; leadVista(); return; }
  if(e.key === "Escape" && CC.sel.size && !state.leadOpen && !CC.nuevo){ CC.sel.clear(); leadSelPintar(); return; }
  if(e.key === "Escape" && CC.edit && !CC.nuevo){ CC.edit = false; leadPintarPanel(); return; }
  if(e.key === "Escape" && (state.leadOpen || CC.nuevo)){ CC_close(); return; }
  if(e.key === "Enter" && e.target.matches && e.target.matches(".ld-row[data-leadopen]")) CC_open(e.target.dataset.leadopen);
});
/* Si llegó algo nuevo mientras escribías, la lista se redibuja al soltar el campo. */
document.addEventListener("focusout", () => {
  if(!CC.pendiente) return;
  setTimeout(() => { const f = document.activeElement; if(!(f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))){ CC.pendiente = false; leadsRefresh(true); } }, 0);
});
