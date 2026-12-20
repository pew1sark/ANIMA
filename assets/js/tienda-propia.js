/* ===========================================================
   ANIMA STUDIO — Tienda web (Taller), tienda propia
   -----------------------------------------------------------
   Panel de administración de la tienda propia de PEW1
   (sarkpew1.com/tienda, cobro con Mercado Pago).

   DE DÓNDE SALE CADA DATO
   - Todo vive en el Supabase de la tienda (anima-company, tablas
     tienda_*). STUDIO no guarda copia: la Edge Function
     `tienda-propia` comprueba que eres el Alma dueña y le pide los
     datos EN VIVO a `tienda-admin`. Lo que ves es lo que cobra la
     tienda; se actualiza solo cada minuto mientras la pestaña está
     abierta.
   - «Disponible» = stock − lo apartado por quien está pagando
     (35 minutos), la misma cuenta que usa el carrito.

   QUÉ SE PUEDE HACER DESDE AQUÍ
   - Pedidos: marcar despachado / entregado, deshacer, cancelar
     (con opción de reponer el stock) y dejar notas internas.
     Cancelar NO devuelve el dinero: eso se hace en Mercado Pago.
   - Productos: subir o bajar stock, pausar una variante, ocultar o
     mostrar un producto.
   - El precio no se cambia aquí: la vitrina lo lee de
     tienda/catalogo.json (repo PEW1-2.0-WEB).

   La página «Tienda web» del Taller muestra solo esta tienda: la
   vista de Shopify (tienda.js) ya no se carga en STUDIO.

   Vive en `TP`, en memoria, como `AD`.
   =========================================================== */

const TP = { datos: null, conectada: undefined, cargando: false, error: "", almaId: null, hora: 0,
             rango: "30", filtro: "atencion", buscar: "", open: null, busy: "", pestana: "resumen", timer: null,
             metrica: "ventas", comprasVistas: null, comprasNuevas: [] };

const TP_ESTADO = {
  creado:     ["Pagando", "ad-rev", "Abrió el pago de Mercado Pago; el stock queda apartado 35 minutos"],
  pendiente:  ["Pago en proceso", "ad-rev", "Mercado Pago todavía no confirma el pago"],
  pagado:     ["Pagado · por despachar", "ad-bad", "Cobrado: falta despacharlo"],
  revisar:    ["Revisar", "ad-bad", "Se pagó, pero el monto no calza con el total"],
  despachado: ["Despachado", "ad-on", ""],
  entregado:  ["Entregado", "ad-on", ""],
  rechazado:  ["Pago rechazado", "ad-off", "Mercado Pago rechazó el pago"],
  expirado:   ["Sin pagar", "ad-off", "Abrió el pago y no lo terminó"],
  cancelado:  ["Cancelado", "ad-off", ""]
};
const TP_PAGADOS = ["pagado", "revisar", "despachado", "entregado"];
/* Los mismos pasos que permite tienda-admin. */
const TP_PASOS = {
  pagado:     [["despachado", "Marcar despachado", "primary"], ["cancelado", "Cancelar pedido", "danger"]],
  revisar:    [["pagado", "El pago está bien", "primary"], ["cancelado", "Cancelar pedido", "danger"]],
  despachado: [["entregado", "Marcar entregado", "primary"], ["pagado", "Deshacer despacho", ""]],
  entregado:  [["despachado", "Deshacer entrega", ""]]
};
const TP_FILTROS = [["atencion", "Pide atención"], ["pagados", "Ventas"], ["todos", "Todos"], ["sinpagar", "Sin pagar"]];
const TP_RANGOS = [["7", "7 días"], ["30", "30 días"], ["90", "90 días"], ["365", "Un año"]];
const TP_STOCK_BAJO = 2;
const TP_URL = "https://www.sarkpew1.com/tienda/";
const TP_ADMIN = "https://sraphjbllkxhuuzydfkb.supabase.co/functions/v1/tienda-admin";

/* ---------- formato ---------- */
const tpPeso = n => "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");
const tpNum = n => (typeof adNum === "function" ? adNum(n) : Number(n || 0).toLocaleString("es-CL"));
function tpHora(iso){ return iso ? new Date(iso).toLocaleString("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(".", "") : ""; }
function tpHace(ms){ const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "recién" : m < 60 ? "hace " + m + " min" : "hace " + Math.round(m / 60) + " h"; }
const tpCli = p => (p && p.comprador) || {};
const tpItems = p => (p && p.tienda_pedido_items) || [];
const tpUnidades = p => tpItems(p).reduce((s, i) => s + (i.cantidad || 0), 0);

/* ---------- datos ---------- */
/* La página habla directo con `tienda-admin` (Supabase de la tienda): esa
   función valida la sesión de STUDIO y solo deja pasar a las cuentas
   autorizadas en su tabla tienda_admins. Sin secretos en STUDIO. */
async function tpFn(body, sesion){
  const s = sesion || await Cloud.session();
  if(!s) throw Object.assign(new Error("Tu sesión expiró. Vuelve a entrar."), { status: 401 });
  const r = await fetch(TP_ADMIN, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + s.access_token },
    body: JSON.stringify(body), ...(body.accion === "suscriptores" ? { cache: "no-store" } : {})
  });
  const j = await r.json().catch(() => ({}));
  if(j.conectada === false || r.status === 404) return { conectada: false, msg: j.msg, usuario: j.usuario };
  if(!r.ok || j.ok === false){
    const err = new Error(j.msg || ("Error " + r.status));
    err.status = r.status;
    throw err;
  }
  return j;
}
async function tpCargar(silencioso){
  const a = me();
  if(TP.cargando) return;
  if(!Cloud.enabled || !Cloud.client || !a || !a.live || !a.almaId){ TP.conectada = false; return; }
  if(TP.almaId !== a.almaId) tpOtraAlma(a.almaId);
  TP.cargando = true;
  try{
    const j = await tpFn({ accion: "resumen", desde: new Date(Date.now() - 400 * 86400000).toISOString() });
    if(me()?.almaId !== a.almaId) return;
    if(j.conectada !== false){
      TP.datos = j; TP.conectada = true; TP.error = ""; TP.hora = Date.now();
      tpAvisarCompras();
      return true;
    }else{
      TP.conectada = false; TP.aviso = j.msg || ""; TP.usuario = j.usuario || "";
      tpSusCerrar();
      TP.datos = null; TP.open = null; TP.comprasVistas = null; TP.comprasNuevas = [];
    }
  }catch(e){
    if(me()?.almaId !== a.almaId) return;
    console.error("ANIMA · tienda propia", e);
    TP.error = e.message || String(e);
    if(e.status === 401 || e.status === 403){
      tpSusCerrar();
      TP.datos = null; TP.open = null; TP.conectada = false; TP.aviso = TP.error;
      TP.comprasVistas = null; TP.comprasNuevas = [];
    }
    if(TP.conectada === undefined) TP.conectada = true;   // conectada, pero falló esta vez
    if(!silencioso) toast("Tienda: " + TP.error);
  }finally{
    TP.cargando = false;
    tpRefrescar();
  }
}
function tpRefrescar(){
  if(state.view !== "tienda") return;
  const f = document.activeElement;
  if(f && f.closest && f.closest("#view") && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return;
  const d = document.querySelector(".tw-drawer"), y = d ? d.scrollTop : 0;
  renderView();
  const d2 = document.querySelector(".tw-drawer"); if(d2 && y) d2.scrollTop = y;
}
/* Mientras la pestaña está abierta, se vuelve a preguntar cada minuto. */
function tpVigilar(){
  if(TP.timer) return;
  TP.timer = setInterval(() => {
    if(state.view !== "tienda" || me()?.almaId !== TP.almaId){ clearInterval(TP.timer); TP.timer = null; return; }
    tpCargar(true);
  }, 60000);
}

/* ---------- avisos de compras confirmadas ---------- */
function tpOtraAlma(almaId){
  tpSusCerrar();
  clearInterval(TP.timer);
  Object.assign(TP, { almaId, datos: null, conectada: undefined, open: null, error: "", timer: null,
    comprasVistas: null, comprasNuevas: [] });
}

function tpCompraConfirmada(p){
  return p.numero && p.pagado_at && ["pagado", "despachado", "entregado"].includes(p.estado);
}

function tpAvisarCompras(){
  const pagados = tpPedidos().filter(tpCompraConfirmada);
  // Primera carga = referencia, nunca una ráfaga de avisos históricos.
  if(!TP.comprasVistas){
    TP.comprasVistas = new Set(pagados.map(p => p.numero));
    return;
  }
  const nuevos = pagados.filter(p => !TP.comprasVistas.has(p.numero));
  if(!nuevos.length) return;
  for(const p of nuevos) TP.comprasVistas.add(p.numero);
  nuevos.sort((a, b) => Date.parse(b.pagado_at) - Date.parse(a.pagado_at));
  TP.comprasNuevas = [...nuevos.map(p => p.numero), ...TP.comprasNuevas].slice(0, 10);
  if(state.view !== "tienda") return;

  const titulo = nuevos.length === 1 ? "Nueva compra pagada" : "Nuevas compras pagadas";
  toast(titulo + " · Tienda PEW1");
}

async function tpAbrirDesdeAviso(numero){
  const alma = me()?.almaId;
  if(!alma || !/^PEW-[A-F0-9]{6}$/.test(numero)) return;
  TP.pestana = "pedidos";
  go("tienda");
  let verificado = await tpCargar(true);
  for(let i=0; TP.cargando && i<40 && state.view === "tienda" && me()?.almaId === alma; i++){
    await new Promise(r => setTimeout(r, 250));
  }
  if(!verificado && state.view === "tienda" && me()?.almaId === alma) verificado = await tpCargar(true);
  if(!verificado || state.view !== "tienda" || me()?.almaId !== alma || TP.almaId !== alma || !TP.conectada || TP.error) return;
  if(!tpPedidos().some(p => p.numero === numero)){ toast("No se encontró el pedido. Revisa la lista de pedidos."); return; }
  TP.open = numero;
  renderView();
  requestAnimationFrame(() => document.querySelector(".tw-drawer")?.focus());
}

function tpAvisosComprasHTML(){
  const nums = new Set(TP.comprasNuevas);
  const compras = tpPedidos().filter(p => nums.has(p.numero) && tpCompraConfirmada(p)).sort((a, b) => Date.parse(b.pagado_at) - Date.parse(a.pagado_at));
  const lista = compras.length ? `<ul class="tp2-atn">${compras.map(p => {
    const productos = tpItems(p).map(i => (i.cantidad > 1 ? tpNum(i.cantidad) + "× " : "") + [i.titulo, i.variante_titulo].filter(Boolean).join(" · ")).join(", ") || "Ver productos en el pedido";
    const c = tpCli(p), lugar = [c.comuna, c.region].filter(Boolean).join(", ") || "Ubicación no indicada";
    return `<li><button class="tp2-atn-i" data-tppedido="${esc(p.numero)}"><span class="ad-st ad-on">Pagado</span>
      <span class="tp2-atn-d"><b>${esc(productos)}</b><br><small>${esc(lugar)}</small></span><span class="tp2-atn-go" aria-hidden="true">›</span></button></li>`;
  }).join("")}</ul>` : '<p class="muted ad-nota">Las compras nuevas aparecerán aquí cuando se confirme el pago.</p>';
  return `<section class="card s12 tp2-atn-card" aria-label="Avisos de compra">
    <div class="ad-h"><h3>Avisos de compra</h3><button class="btn ghost sm" data-avisosopen>Avisos del teléfono</button></div>
    <p class="muted ad-nota">Activa los avisos de ANIMA en tu teléfono para recibirlos aunque cierres la tienda.</p><div aria-live="polite">${lista}</div></section>`;
}

/* ---------- cálculos ---------- */
function tpPedidos(){ return (TP.datos && TP.datos.pedidos) || []; }
function tpProductos(){ return (TP.datos && TP.datos.productos) || []; }
function tpEnRango(p, dias){ return new Date(p.created_at).getTime() >= Date.now() - dias * 86400000; }
function tpResumen(dias){
  const ped = tpPedidos().filter(p => tpEnRango(p, dias));
  const prev = tpPedidos().filter(p => { const t = new Date(p.created_at).getTime(); return t < Date.now() - dias * 86400000 && t >= Date.now() - 2 * dias * 86400000; });
  const pag = ped.filter(p => TP_PAGADOS.includes(p.estado)), pag0 = prev.filter(p => TP_PAGADOS.includes(p.estado));
  const ventas = pag.reduce((s, p) => s + (p.total || 0), 0), ventas0 = pag0.reduce((s, p) => s + (p.total || 0), 0);
  const intentos = ped.filter(p => p.estado !== "creado" || !tpEnRango(p, 0.025)).length;
  return { ped, pag, ventas, ventas0, pedidos: pag.length, pedidos0: pag0.length, intentos,
           conversion: intentos ? pag.length / intentos : NaN,
           rechazados: ped.filter(p => p.estado === "rechazado").length, sinPagar: ped.filter(p => p.estado === "expirado").length };
}
function tpAtencion(){
  const out = [];
  const ped = tpPedidos();
  ped.filter(p => p.estado === "pagado").sort((a, b) => String(a.pagado_at || a.created_at).localeCompare(String(b.pagado_at || b.created_at)))
    .forEach(p => out.push({ tipo: "despachar", p, txt: "Por despachar", det: (tpCli(p).nombre || "Cliente") + " · " + tpPeso(p.total) + (p.envio_cotizar ? " · envío por cotizar" : "") }));
  ped.filter(p => p.estado === "revisar").forEach(p => out.push({ tipo: "revisar", p, txt: "Revisar el pago", det: "El monto pagado no calza con el total · " + p.numero }));
  ped.filter(p => p.sin_stock && ["pagado", "revisar"].includes(p.estado)).forEach(p => out.push({ tipo: "sinstock", p, txt: "Se vendió sin stock", det: p.numero + " · reponer o devolver" }));
  ped.filter(p => p.estado === "pendiente").forEach(p => out.push({ tipo: "pendiente", p, txt: "Pago en proceso", det: p.numero + " · " + tpPeso(p.total) }));
  for(const pr of tpProductos()) for(const v of pr.tienda_variantes || []){
    if(!pr.activo || !v.activo || v.stock == null) continue;
    if(v.stock === 0) out.push({ tipo: "agotado", v, pr, txt: "Agotado", det: pr.titulo + (v.titulo ? " · " + v.titulo : "") });
    else if(v.stock <= TP_STOCK_BAJO) out.push({ tipo: "bajo", v, pr, txt: "Queda" + (v.stock === 1 ? " 1" : "n " + v.stock), det: pr.titulo + (v.titulo ? " · " + v.titulo : "") });
  }
  return out;
}
function tpClientes(){
  const m = new Map();
  for(const p of tpPedidos()){
    const c = tpCli(p), k = String(c.email || c.telefono || c.nombre || "").trim().toLowerCase();
    if(!k) continue;
    const x = m.get(k) || { nombre: c.nombre, email: c.email, telefono: c.telefono, comuna: c.comuna, compras: 0, gastado: 0, intentos: 0, ultima: p.created_at };
    x.intentos++;
    if(TP_PAGADOS.includes(p.estado)){ x.compras++; x.gastado += p.total || 0; }
    if(p.created_at > x.ultima) x.ultima = p.created_at;
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => (b.gastado - a.gastado) || String(b.ultima).localeCompare(String(a.ultima)));
}

/* ---------- análisis del periodo (pestaña Resumen) ----------
   Todo sale de los mismos pedidos que ya trae `resumen`: no hay otra
   consulta. Con un año se agrupa por semana para que el gráfico se lea. */
const tpCorto = n => { n = Math.round(Number(n) || 0); const a = Math.abs(n);
  return a >= 1e6 ? "$" + (n / 1e6).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + "M"
       : a >= 1e3 ? "$" + Math.round(n / 1e3).toLocaleString("es-CL") + "k" : "$" + n.toLocaleString("es-CL"); };
const tpPct = (a, b) => b ? Math.round(a / b * 100) + "%" : "—";
const TP_DIAS_SEM = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function tpSerie(dias){
  const paso = dias > 120 ? 7 : 1, n = Math.ceil(dias / paso), DIA = 86400000;
  /* Ventana móvil desde ahora, la misma que usan los indicadores de arriba. */
  const fin = Date.now(), ini = fin - n * paso * DIA;
  const mk = () => Array.from({ length: n }, () => ({ ventas: 0, pedidos: 0, unidades: 0 }));
  const act = mk(), ant = mk();
  for(const p of tpPedidos()){
    if(!TP_PAGADOS.includes(p.estado)) continue;
    const t = new Date(p.created_at).getTime();
    const dst = t >= ini && t < fin ? act : t >= ini - n * paso * DIA && t < ini ? ant : null;
    if(!dst) continue;
    const i = Math.floor((t - (dst === act ? ini : ini - n * paso * DIA)) / (paso * DIA));
    if(!dst[i]) continue;
    dst[i].ventas += p.total || 0; dst[i].pedidos++; dst[i].unidades += tpUnidades(p);
  }
  const etiquetas = act.map((_, i) => new Date(ini + i * paso * DIA));
  return { act, ant, etiquetas, paso };
}

function tpAnalisis(dias){
  const ped = tpPedidos().filter(p => tpEnRango(p, dias));
  const pag = ped.filter(p => TP_PAGADOS.includes(p.estado));
  const prods = new Map(), zonas = new Map(), sem = Array(7).fill(0), horas = Array(24).fill(0), estados = {};
  for(const p of ped) estados[p.estado] = (estados[p.estado] || 0) + 1;
  for(const p of pag){
    const d = new Date(p.pagado_at || p.created_at); sem[d.getDay()] += p.total || 0; horas[d.getHours()]++;
    const c = tpCli(p), z = c.region || c.comuna || "Sin región";
    const zz = zonas.get(z) || { n: z, ventas: 0, pedidos: 0 }; zz.ventas += p.total || 0; zz.pedidos++; zonas.set(z, zz);
    for(const i of tpItems(p)){
      const k = i.titulo || "Producto";
      const x = prods.get(k) || { n: k, ventas: 0, unidades: 0 };
      x.ventas += (i.precio_final || i.precio || 0) * (i.cantidad || 0); x.unidades += i.cantidad || 0; prods.set(k, x);
    }
  }
  /* Clientes nuevos = su primer pedido pagado cae dentro del periodo. */
  const primera = new Map();
  for(const p of tpPedidos()) if(TP_PAGADOS.includes(p.estado)){
    const k = String(tpCli(p).email || tpCli(p).telefono || "").toLowerCase(); if(!k) continue;
    if(!primera.has(k) || p.created_at < primera.get(k)) primera.set(k, p.created_at);
  }
  const compradores = new Set(pag.map(p => String(tpCli(p).email || tpCli(p).telefono || "").toLowerCase()).filter(Boolean));
  let nuevos = 0; for(const k of compradores) if(tpEnRango({ created_at: primera.get(k) }, dias)) nuevos++;
  /* Tiempo de despacho: solo si la base guarda cuándo se despachó. */
  const tiempos = pag.filter(p => p.despachado_at && p.pagado_at).map(p => (new Date(p.despachado_at) - new Date(p.pagado_at)) / 3600000).filter(h => h >= 0);
  const despachados = pag.filter(p => ["despachado", "entregado"].includes(p.estado)).length;
  const entregados = pag.filter(p => p.estado === "entregado").length;
  const descuentos = pag.reduce((s, p) => s + (p.descuento || 0), 0), envios = pag.reduce((s, p) => s + (p.envio || 0), 0);
  const cupones = new Map(); for(const p of pag) if(p.cupon){ const x = cupones.get(p.cupon) || { n: p.cupon, usos: 0, ahorro: 0 }; x.usos++; x.ahorro += p.descuento || 0; cupones.set(p.cupon, x); }
  let stockValor = 0, agotados = 0, bajos = 0, variantes = 0, sinLimite = 0;
  for(const pr of tpProductos()) if(pr.activo) for(const v of pr.tienda_variantes || []) if(v.activo){
    variantes++;
    if(v.stock == null){ sinLimite++; continue; }
    stockValor += v.stock * (v.precio || 0);
    if(v.stock === 0) agotados++; else if(v.stock <= TP_STOCK_BAJO) bajos++;
  }
  const orden = m => [...m.values()].sort((a, b) => b.ventas - a.ventas);
  return { ped, pag, estados, sem, horas, prods: orden(prods), zonas: orden(zonas), cupones: [...cupones.values()].sort((a, b) => b.usos - a.usos),
           compradores: compradores.size, nuevos, recurrentes: compradores.size - nuevos,
           despacho: tiempos.length ? tiempos.reduce((s, h) => s + h, 0) / tiempos.length : NaN,
           despachados, entregados, descuentos, envios, stockValor, agotados, bajos, variantes, sinLimite,
           unidades: pag.reduce((s, p) => s + tpUnidades(p), 0) };
}

/* ---------- gráficos (SVG sin librerías) ---------- */
function tpSpark(vals, cls){
  if(!vals.length || !vals.some(v => v)) return `<svg class="tp2-spark ${cls || ""}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="26" x2="100" y2="26"/></svg>`;
  const max = Math.max(...vals, 1), dx = 100 / Math.max(vals.length - 1, 1);
  const pts = vals.map((v, i) => `${(i * dx).toFixed(1)},${(26 - v / max * 22).toFixed(1)}`);
  return `<svg class="tp2-spark ${cls || ""}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
    <path class="a" d="M0,28 L${pts.join(" L")} L100,28 Z"/><polyline points="${pts.join(" ")}"/></svg>`;
}
function tpGrafico(s, metrica){
  /* En pantallas angostas el lienzo es más chico para que el texto se lea. */
  const movil = typeof innerWidth === "number" && innerWidth < 700;
  const W = movil ? 420 : 1100, H = movil ? 240 : 280, L = movil ? 46 : 56, R = 10, T = 14, B = 28, iw = W - L - R, ih = H - T - B;
  const val = x => x[metrica], fmt = metrica === "ventas" ? tpCorto : tpNum;
  const va = s.act.map(val), vb = s.ant.map(val), n = va.length;
  const max = Math.max(...va, ...vb, 1), escala = Math.pow(10, Math.floor(Math.log10(max))), techo = Math.ceil(max / escala) * escala || 1;
  const x = i => L + (n === 1 ? iw / 2 : i * iw / (n - 1)), y = v => T + ih - v / techo * ih;
  const linea = arr => arr.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const grid = [0, .25, .5, .75, 1].map(f => `<line class="g" x1="${L}" x2="${W - R}" y1="${y(techo * f)}" y2="${y(techo * f)}"/><text class="yl" x="${L - 8}" y="${y(techo * f) + 4}">${esc(fmt(techo * f))}</text>`).join("");
  const cada = Math.max(1, Math.ceil(n / (movil ? 4 : 7)));
  const fechas = s.etiquetas.map((d, i) => i % cada && i !== n - 1 ? "" : `<text class="xl" x="${x(i)}" y="${H - 8}">${esc(d.toLocaleDateString("es-CL", { day: "numeric", month: "short" }).replace(".", ""))}</text>`).join("");
  const bw = iw / n;
  const hits = va.map((v, i) => { const d = s.etiquetas[i];
    const tit = (s.paso > 1 ? "Semana del " : "") + d.toLocaleDateString("es-CL", { weekday: s.paso > 1 ? undefined : "short", day: "numeric", month: "short" }) + " · " + fmt(v) + (metrica !== "pedidos" ? " · " + tpNum(s.act[i].pedidos) + " pedidos" : "") + " (antes " + fmt(vb[i]) + ")";
    return `<g class="h"><rect x="${(x(i) - bw / 2).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${ih}"/><line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${T + ih}"/><circle cx="${x(i)}" cy="${y(v)}" r="4"/><title>${esc(tit)}</title></g>`; }).join("");
  return `<svg class="tp2-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de ${esc(metrica)} en el periodo">
    <defs><linearGradient id="tp2g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--tp2-acc)" stop-opacity=".32"/><stop offset="1" stop-color="var(--tp2-acc)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${fechas}
    <polyline class="prev" points="${linea(vb)}"/>
    <path class="area" d="M${x(0)},${T + ih} L${linea(va).replace(/ /g, " L")} L${x(n - 1)},${T + ih} Z"/>
    <polyline class="cur" points="${linea(va)}"/>${hits}</svg>`;
}
function tpBarras(lista, total, fmt, vacio){
  if(!lista.length) return `<p class="muted tp2-vacio">${esc(vacio)}</p>`;
  const max = Math.max(...lista.map(x => x.v), 1);
  return `<ol class="tp2-bars">${lista.map((x, i) => `<li><span class="tp2-bn"><i>${i + 1}</i>${esc(x.n)}${x.s ? `<small>${esc(x.s)}</small>` : ""}</span>
    <span class="tp2-bv"><b>${esc(fmt(x.v))}</b>${total ? `<small>${tpPct(x.v, total)}</small>` : ""}</span>
    <span class="tp2-bt"><span style="width:${(x.v / max * 100).toFixed(1)}%"></span></span></li>`).join("")}</ol>`;
}

function tpResumenHTML(dias){
  const s = tpSerie(dias), A = tpAnalisis(dias), r = tpResumen(dias);
  const met = [["ventas", "Ventas"], ["pedidos", "Pedidos"], ["unidades", "Unidades"]];
  const tot = s.act.reduce((t, x) => t + x[TP.metrica], 0), tot0 = s.ant.reduce((t, x) => t + x[TP.metrica], 0);
  const fmtM = TP.metrica === "ventas" ? tpPeso : tpNum;
  const mejor = s.act.reduce((b, x, i) => x[TP.metrica] > (b ? s.act[b.i][TP.metrica] : 0) ? { i } : b, null);

  /* Embudo: de abrir el pago a recibir el pedido. */
  const embudo = [["Abrieron el pago", r.intentos], ["Pagaron", A.pag.length], ["Despachados", A.despachados], ["Entregados", A.entregados]];
  const emb = `<div class="tp2-funnel">${embudo.map(([k, v], i) => `<div class="tp2-fs" style="--w:${embudo[0][1] ? Math.max(6, v / embudo[0][1] * 100) : 6}%">
      <span class="tp2-fl">${esc(k)}</span><span class="tp2-fbar"><span></span></span><b>${tpNum(v)}</b><small>${i ? tpPct(v, embudo[i - 1][1]) + " del paso anterior" : "100%"}</small></div>`).join("")}</div>`;

  /* Estados del periodo como una barra apilada. */
  const totalEst = A.ped.length || 1;
  const est = Object.entries(A.estados).sort((a, b) => b[1] - a[1]);
  const pila = `<div class="tp2-stack" role="img" aria-label="Pedidos por estado">${est.map(([k, v]) => `<span class="tp2-e-${esc(k)}" style="width:${(v / totalEst * 100).toFixed(2)}%" title="${esc((TP_ESTADO[k] || [k])[0])}: ${tpNum(v)}"></span>`).join("")}</div>
    <ul class="tp2-leg">${est.map(([k, v]) => `<li><i class="tp2-e-${esc(k)}"></i>${esc((TP_ESTADO[k] || [k])[0])}<b>${tpNum(v)}</b></li>`).join("")}</ul>`;

  const maxSem = Math.max(...A.sem, 1), maxH = Math.max(...A.horas, 1);
  const semana = `<div class="tp2-week">${[1, 2, 3, 4, 5, 6, 0].map(d => `<div title="${TP_DIAS_SEM[d]}: ${tpPeso(A.sem[d])}"><span style="height:${Math.max(3, A.sem[d] / maxSem * 100)}%"></span><small>${TP_DIAS_SEM[d]}</small></div>`).join("")}</div>`;
  const horas = `<div class="tp2-hours" aria-label="Pedidos pagados por hora">${A.horas.map((v, h) => `<span style="--o:${v ? .15 + v / maxH * .85 : .05}" title="${h}:00 · ${tpNum(v)} pedido${v === 1 ? "" : "s"}"></span>`).join("")}</div>
    <div class="tp2-hl"><small>0 h</small><small>6 h</small><small>12 h</small><small>18 h</small><small>23 h</small></div>`;

  const mini = (k, v, sub) => `<div class="tp2-mini"><span>${esc(k)}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const hh = A.despacho;
  const tDesp = !isFinite(hh) ? "—" : hh < 24 ? Math.round(hh) + " h" : (hh / 24).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " días";

  return `<div class="tp2-grid">
    <section class="tp2-card tp2-span">
      <div class="tp2-ch"><div><h3>Evolución</h3><p class="muted">${esc(fmtM(tot))} en el periodo · antes ${esc(fmtM(tot0))}${mejor && s.act[mejor.i][TP.metrica] ? ` · mejor ${s.paso > 1 ? "semana" : "día"}: ${esc(s.etiquetas[mejor.i].toLocaleDateString("es-CL", { day: "numeric", month: "short" }).replace(".", ""))}` : ""}</p></div>
        <div class="tp2-seg" role="tablist">${met.map(([v, t]) => `<button role="tab" aria-selected="${TP.metrica === v}" class="${TP.metrica === v ? "on" : ""}" data-tpmetrica="${v}">${t}</button>`).join("")}</div></div>
      ${tpGrafico(s, TP.metrica)}
      <div class="tp2-key"><span><i class="cur"></i>Este periodo</span><span><i class="prev"></i>Periodo anterior</span></div>
    </section>
    <section class="tp2-card"><div class="tp2-ch"><h3>Embudo de compra</h3></div>${emb}</section>
    <section class="tp2-card"><div class="tp2-ch"><h3>Pedidos por estado</h3><small class="muted">${tpNum(A.ped.length)} en el periodo</small></div>${pila}</section>
    <section class="tp2-card"><div class="tp2-ch"><h3>Productos más vendidos</h3></div>
      ${tpBarras(A.prods.slice(0, 6).map(x => ({ n: x.n, v: x.ventas, s: tpNum(x.unidades) + " u." })), A.pag.reduce((s, p) => s + (p.total || 0), 0), tpPeso, "Todavía no hay ventas en este periodo.")}</section>
    <section class="tp2-card"><div class="tp2-ch"><h3>Dónde compran</h3></div>
      ${tpBarras(A.zonas.slice(0, 6).map(x => ({ n: x.n, v: x.ventas, s: tpNum(x.pedidos) + " pedido" + (x.pedidos === 1 ? "" : "s") })), A.pag.reduce((s, p) => s + (p.total || 0), 0), tpPeso, "Sin ventas con dirección en este periodo.")}</section>
    <section class="tp2-card"><div class="tp2-ch"><h3>Cuándo compran</h3><small class="muted">ventas por día · pedidos por hora</small></div>${semana}${horas}</section>
    <section class="tp2-card"><div class="tp2-ch"><h3>Clientes y operación</h3></div><div class="tp2-minis">
      ${mini("Compradores", tpNum(A.compradores), A.compradores ? tpNum(A.nuevos) + " nuevos · " + tpNum(A.recurrentes) + " vuelven" : "")}
      ${mini("Unidades vendidas", tpNum(A.unidades), A.pag.length ? (A.unidades / A.pag.length).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " por pedido" : "")}
      ${mini("Tiempo a despacho", tDesp, isFinite(hh) ? "desde que se paga" : "aún sin datos de despacho")}
      ${mini("Envíos cobrados", tpPeso(A.envios), "")}
      ${mini("Descuentos", tpPeso(A.descuentos), A.cupones.length ? A.cupones.slice(0, 2).map(c => esc(c.n) + " ×" + c.usos).join(" · ") : "sin cupones")}
      ${mini("Valor del stock", tpPeso(A.stockValor), tpNum(A.agotados) + " agotada" + (A.agotados === 1 ? "" : "s") + " · " + tpNum(A.bajos) + " por agotarse")}
    </div></section>
  </div>`;
}

/* ---------- suscripciones PEW1 (solo lectura, con la sesión del dueño) ---------- */
const TPS_LIMITE = 25;
const TPS_ESTADOS = {
  todos: ["Todos", ""],
  activo: ["Activos", "ad-on"],
  baja: ["Bajas", "ad-bad"],
  sin_opt_in: ["Sin consentimiento", "ad-rev"],
  sin_email: ["Sin correo", "ad-off"]
};
const TPS = { estado: "activo", pagina: 1, buscar: "", carga: false, error: "", datos: null, auth: null, rev: 0, instalados: false };
const tpSusVisible = () => state.view === "tienda" && TP.pestana === "suscriptores" && !!TP.conectada
  && !!me()?.live && me()?.almaId === TP.almaId;
function tpSusCerrar(){
  Object.assign(TPS, { estado: "activo", pagina: 1, buscar: "", carga: false, error: "", datos: null, auth: null, rev: TPS.rev + 1 });
}
function tpSusInstalar(){
  if(TPS.instalados) return;
  TPS.instalados = true;
  if(typeof Cloud.onAuth === "function") Cloud.onAuth(s => {
    if(!TPS.auth || s?.user?.id === TPS.auth) return;
    tpSusCerrar(); TPS.error = "Vuelve a entrar con la cuenta autorizada de PEW1 para ver sus suscripciones.";
    tpSusPintar();
  });
  // Si el taller navega a otra vista, no conservar la página de correos en memoria.
  const vista = document.getElementById("view");
  if(vista && typeof MutationObserver === "function") new MutationObserver(() => {
    if((TPS.auth || TPS.carga) && !tpSusVisible()) tpSusCerrar();
  }).observe(vista, { childList: true });
}
function tpSusNumero(v){
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}
function tpSusFecha(s){
  const ms = Date.parse(s || "");
  return Number.isFinite(ms)
    ? new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Santiago" }).format(ms)
    : "—";
}
function tpSusOrigen(s){
  if(typeof s !== "string" || !s.trim()) return "Sin origen";
  const k = s.trim().toLowerCase();
  const nombres = { popup: "Web PEW1", "popup-bienvenida": "Web PEW1", web: "Web PEW1", tienda: "Web PEW1", shopify: "Shopify", shopify_csv: "Shopify", importacion: "Importación" };
  return Object.hasOwn(nombres, k) ? nombres[k] : s.trim().slice(0, 80);
}
function tpSusFiltros(){
  const c = TPS.datos?.conteos;
  return Object.entries(TPS_ESTADOS).map(([k,[label]]) => {
    const n = c ? tpNum(tpSusNumero(c[k === "todos" ? "total" : k])) : "—";
    return `<button type="button" class="tp-sus-filtro${TPS.estado === k ? " on" : ""}" aria-pressed="${TPS.estado === k}" data-tpsestado="${k}"><span>${label}</span><b>${n}</b></button>`;
  }).join("");
}
function tpSusResultados(){
  if(!tpSusVisible()) return "";
  if(TPS.carga || (!TPS.datos && !TPS.error)) return '<div class="ld-cargando" role="status"><span class="ld-spin" aria-hidden="true"></span>Cargando suscripciones…</div>';
  if(TPS.error) return `<div class="ld-empty" role="status"><b>No se pudo cargar la lista.</b><span>${esc(TPS.error)}</span><button type="button" class="btn ghost sm" data-tpsreload>Reintentar</button></div>`;
  const { suscriptores, total } = TPS.datos;
  const paginas = Math.max(1, Math.ceil(total / TPS_LIMITE));
  const rango = total ? `${tpNum((TPS.pagina - 1) * TPS_LIMITE + 1)}–${tpNum(Math.min(TPS.pagina * TPS_LIMITE, total))} de ${tpNum(total)}` : "0 resultados";
  const lista = suscriptores.map(s => {
    const email = s.estado !== "sin_email" && typeof s.email === "string" ? s.email.trim() : "";
    const [,clase] = TPS_ESTADOS[s.estado];
    const estado = { activo: "Activo", baja: "Baja", sin_opt_in: "Sin consentimiento", sin_email: "Sin correo" }[s.estado];
    return `<tr><td class="tp-sus-correo" data-label="Correo">${email ? `<b>${esc(email)}</b>` : '<span class="muted">Sin correo</span>'}</td>
      <td data-label="Estado"><span class="ad-st ${clase}">${estado}</span></td><td data-label="Origen">${esc(tpSusOrigen(s.origen))}</td><td data-label="Fecha">${esc(tpSusFecha(s.created_at))}</td></tr>`;
  }).join("");
  if(!lista) return `<div class="ld-empty" role="status"><b>${TPS.buscar ? "No hay coincidencias." : "No hay registros en este estado."}</b><span>${TPS.buscar ? "Prueba con otro correo o limpia la búsqueda." : "Puedes cambiar el filtro para ver otros registros."}</span></div>`;
  return `<p class="muted tp-sus-rango" role="status">${rango} registros</p>
    <table class="tp-sus-tabla" aria-label="Lista de suscripciones PEW1"><thead><tr><th scope="col">Correo</th><th scope="col">Estado</th><th scope="col">Origen</th><th scope="col">Fecha de registro</th></tr></thead><tbody>${lista}</tbody></table>
    ${paginas > 1 ? `<nav class="tp-sus-pag" aria-label="Páginas de suscripciones"><span class="muted">Página ${tpNum(TPS.pagina)} de ${tpNum(paginas)}</span>
    <button type="button" class="btn ghost sm" data-tpspag="${TPS.pagina - 1}" ${TPS.pagina <= 1 ? "disabled" : ""}>Anterior</button>
    <button type="button" class="btn ghost sm" data-tpspag="${TPS.pagina + 1}" ${TPS.pagina >= paginas ? "disabled" : ""}>Siguiente</button></nav>` : ""}`;
}
function tpSusPintar(){
  const resultados = document.querySelector("[data-tpsresultados]");
  const filtros = document.querySelector("[data-tpsfiltros]");
  if(!tpSusVisible()){ if(resultados) resultados.replaceChildren(); return; }
  if(!resultados || !filtros) return;
  const estadoFoco = document.activeElement?.dataset?.tpsestado;
  resultados.setAttribute("aria-busy", String(TPS.carga)); resultados.innerHTML = tpSusResultados();
  filtros.innerHTML = tpSusFiltros();
  if(estadoFoco && Object.hasOwn(TPS_ESTADOS, estadoFoco)) filtros.querySelector(`[data-tpsestado="${estadoFoco}"]`)?.focus({ preventScroll: true });
  const reload = document.querySelector("[data-tpsrefresh]");
  if(reload) reload.disabled = TPS.carga;
}
async function tpSusCargar(){
  if(!tpSusVisible()) return;
  const revision = ++TPS.rev, alma = TP.almaId;
  const filtros = { estado: TPS.estado, pagina: TPS.pagina, limite: TPS_LIMITE, buscar: TPS.buscar };
  const aunVigente = () => TPS.rev === revision && TP.almaId === alma && tpSusVisible();
  // Se conserva el recuento para no distraer, jamás las filas de otro filtro mientras se consulta.
  TPS.datos = TPS.datos ? { conteos: TPS.datos.conteos, suscriptores: [], total: 0 } : null;
  TPS.carga = true; TPS.error = ""; tpSusPintar();
  try{
    const s = await Cloud.session();
    if(!aunVigente()) return;
    if(!s?.access_token || !s?.user?.id) throw Object.assign(new Error(), { status: 401 });
    if(TPS.auth && TPS.auth !== s.user.id) TPS.datos = null;
    TPS.auth = s.user.id;
    const j = await tpFn({ accion: "suscriptores", ...filtros }, s);
    const actual = await Cloud.session();
    if(!aunVigente()) return;
    if(actual?.user?.id !== s.user.id || j.conectada === false) throw Object.assign(new Error(), { status: 403 });
    if(j.ok !== true || !Array.isArray(j.suscriptores) || !j.conteos) throw new Error();
    TPS.datos = { conteos: j.conteos, total: tpSusNumero(j.total),
      suscriptores: j.suscriptores.filter(x => x && x.estado !== "todos" && Object.hasOwn(TPS_ESTADOS, x.estado)).slice(0,TPS_LIMITE) };
    TPS.pagina = Math.max(1, tpSusNumero(j.pagina) || filtros.pagina);
  }catch(e){
    if(!aunVigente()) return;
    TPS.datos = null; TPS.auth = null;
    TPS.error = [401,403].includes(e.status)
      ? "Vuelve a entrar con la cuenta autorizada de PEW1 para ver sus suscripciones."
      : "No se pudo consultar la tienda en este momento. Intenta actualizar.";
  }finally{
    if(!aunVigente()) return;
    TPS.carga = false; tpSusPintar();
  }
}
function tpSusHTML(){
  tpSusInstalar();
  if(!TPS.carga && !TPS.datos && !TPS.error) setTimeout(() => {
    if(tpSusVisible() && !TPS.carga && !TPS.datos && !TPS.error) tpSusCargar();
  },0);
  return `<section class="tp-sus" aria-labelledby="tp-sus-titulo">
    <div class="tp-sus-cabeza"><div><h3 id="tp-sus-titulo" tabindex="-1">Suscriptores PEW1</h3><p class="muted">Revisa el estado de los contactos. Esta vista no envía correos.</p></div>
    <button type="button" class="btn ghost sm" data-tpsrefresh ${TPS.carga ? "disabled" : ""}>Actualizar lista</button></div>
    <div class="tp-sus-filtros" data-tpsfiltros role="group" aria-label="Filtrar por estado">${tpSusFiltros()}</div>
    <form class="tp-sus-buscar" data-tpsbuscar><input type="search" class="campo" name="correo" placeholder="Buscar por correo" value="${esc(TPS.buscar)}" maxlength="160" autocomplete="off" spellcheck="false" aria-label="Buscar por correo">
      <button type="submit" class="btn ghost sm">Buscar</button><button type="button" class="btn ghost sm" data-tpslimpiar>Limpiar</button></form>
    <div data-tpsresultados aria-busy="${TPS.carga}">${tpSusResultados()}</div>
  </section>`;
}
function tpSusManejar(t){
  if(!tpSusVisible()) return false;
  if(t.closest("[data-tpsrefresh],[data-tpsreload]")){ tpSusCargar(); return true; }
  const filtro = t.closest("[data-tpsestado]");
  if(filtro && Object.hasOwn(TPS_ESTADOS, filtro.dataset.tpsestado)){
    TPS.estado = filtro.dataset.tpsestado; TPS.pagina = 1; tpSusCargar(); return true;
  }
  if(t.closest("[data-tpslimpiar]")){
    TPS.buscar = ""; TPS.pagina = 1;
    const campo = document.querySelector("[data-tpsbuscar] input");
    if(campo){ campo.value = ""; campo.focus(); }
    tpSusCargar(); return true;
  }
  const pagina = t.closest("[data-tpspag]");
  if(pagina && !pagina.disabled){
    const n = tpSusNumero(pagina.dataset.tpspag);
    if(!n || n > Math.ceil((TPS.datos?.total || 0) / TPS_LIMITE)) return true;
    TPS.pagina = n;
    const titulo = document.getElementById("tp-sus-titulo");
    if(titulo){ titulo.focus({ preventScroll: true }); titulo.scrollIntoView({ block: "start" }); }
    tpSusCargar(); return true;
  }
  return false;
}
document.addEventListener("submit", e => {
  if(!tpSusVisible() || !e.target.matches("[data-tpsbuscar]")) return;
  e.preventDefault();
  TPS.buscar = e.target.elements.correo.value.trim().slice(0,160);
  TPS.pagina = 1; tpSusCargar();
});

/* ---------- vista ---------- */
/* La página «Tienda web» es solo la tienda propia: Shopify ya no se usa en STUDIO. */
function vTiendaWeb(a){ return vMiTienda(a); }

function vMiTienda(a){
  if(!a.live || !Cloud.enabled) return `<div class="grid"><div class="card s12"><p class="muted">La tienda web necesita tu sesión en la nube de ANIMA.</p></div></div>`;
  if(TP.almaId !== a.almaId) tpOtraAlma(a.almaId);
  if(TP.conectada === undefined){ setTimeout(() => tpCargar(), 0); return `<div class="grid"><div class="card s12 ld-cargando"><span class="ld-spin"></span>Cargando tu tienda…</div></div>`; }
  if(TP.conectada === false) return `<div class="grid ad tw"><div class="card s12"><div class="ld-empty"><b>${esc(TP.aviso || "Tu tienda propia todavía no está conectada a ANIMA.")}</b>
      <span>${TP.usuario ? `Para autorizar esta cuenta, el id es <code>${esc(TP.usuario)}</code> (ver docs/tienda-propia.md).` : "Cuando se conecte la tienda (ver docs/tienda-propia.md), aquí verás pedidos, pagos, stock y clientes en vivo."}</span>
      <button class="btn ghost sm" data-tpreintentar>Reintentar</button></div></div></div>`;
  tpVigilar();
  if(!TP.datos) return `<div class="grid ad tw"><div class="card s12"><div class="ld-empty"><b>No se pudo leer la tienda.</b><span>${esc(TP.error)}</span><button class="btn ghost sm" data-tpsync>Reintentar</button></div></div></div>`;

  const dias = Number(TP.rango) || 30;
  const r = tpResumen(dias);
  const atencion = tpAtencion();
  const delta = (x, y) => {
    if(!isFinite(x) || !isFinite(y) || !y) return `<small class="ad-d">—</small>`;
    const v = (x - y) / Math.abs(y); if(Math.abs(v) < 0.005) return `<small class="ad-d">= igual</small>`;
    return `<small class="ad-d ${v > 0 ? "ad-up" : "ad-down"}">${v > 0 ? "▲" : "▼"} ${Math.round(Math.abs(v) * 100)}%</small>`;
  };
  const porDespachar = tpPedidos().filter(p => p.estado === "pagado").length;
  const stockTotal = tpProductos().filter(p => p.activo).reduce((s, p) => s + (p.tienda_variantes || []).filter(v => v.activo && v.stock != null).reduce((t, v) => t + v.stock, 0), 0);
  const serie = tpSerie(dias);
  const sv = k => serie.act.map(x => x[k]);
  const ticketSerie = serie.act.map(x => x.pedidos ? x.ventas / x.pedidos : 0);
  /* Tarjeta de indicador: valor grande, variación y una línea de tendencia. */
  const kpi = (k, v, d, spark, ayuda, tono) => `<div class="tp2-kpi ${tono || ""}" ${ayuda ? `title="${esc(ayuda)}"` : ""}>
      <span class="tp2-k">${esc(k)}</span><b class="tp2-v">${v}</b><span class="tp2-d">${d || ""}</span>${spark || ""}</div>`;
  const sub = s => `<small class="ad-d">${s}</small>`;
  const sus = TP.datos.suscriptores || [];
  const susNuevos = sus.filter(x => tpEnRango(x, dias)).length;

  const cabeza = `<header class="tp2-head">
      <div class="tp2-title"><span class="tp2-live ${TP.error ? "err" : ""}" aria-hidden="true"></span>
        <div><h2>Tienda web</h2><p class="muted">sarkpew1.com/tienda · ${TP.error ? "⚠ " + esc(TP.error) : "en vivo · actualizado " + esc(tpHace(TP.hora))}</p></div></div>
      <div class="tp2-tools">
        <div class="tp2-seg" role="group" aria-label="Periodo">${TP_RANGOS.map(([k, x]) => `<button class="${TP.rango === k ? "on" : ""}" aria-pressed="${TP.rango === k}" data-tprangob="${k}">${esc(x)}</button>`).join("")}</div>
        <button class="btn ghost sm" data-tpsync ${TP.cargando ? "disabled" : ""}>${TP.cargando ? "Actualizando…" : "↻ Actualizar"}</button>
        <button type="button" class="btn ghost sm" data-tptab="suscriptores" data-tpsjump>Suscriptores</button>
        <a class="btn ghost sm" href="${TP_URL}" target="_blank" rel="noopener">Abrir la tienda ↗</a>
      </div>
    </header>`;
  const kpis = `<div class="tp2-kpis">
      ${kpi("Ventas", tpPeso(r.ventas), delta(r.ventas, r.ventas0), tpSpark(sv("ventas")), "Pedidos pagados del periodo (pagado, despachado, entregado o por revisar)", "hero")}
      ${kpi("Pedidos pagados", tpNum(r.pedidos), delta(r.pedidos, r.pedidos0), tpSpark(sv("pedidos")))}
      ${kpi("Ticket promedio", r.pedidos ? tpPeso(r.ventas / r.pedidos) : "—", r.pedidos0 ? delta(r.ventas / r.pedidos, r.ventas0 / r.pedidos0) : "", tpSpark(ticketSerie))}
      ${kpi("Conversión del pago", isFinite(r.conversion) ? Math.round(r.conversion * 100) + "%" : "—", sub(tpNum(r.intentos) + " intentos · " + tpNum(r.rechazados) + " rechazados"), "", "De quienes abrieron el pago de Mercado Pago, cuántos terminaron pagando")}
      ${kpi("Por despachar", tpNum(porDespachar), porDespachar ? sub("pagados, sin despachar") : sub("todo al día"), "", "", porDespachar ? "warn" : "ok")}
      ${kpi("Unidades vendidas", tpNum(sv("unidades").reduce((a, b) => a + b, 0)), "", tpSpark(sv("unidades")))}
      ${kpi("Unidades en stock", tpNum(stockTotal), "", "", "Suma del stock de las variantes activas (las obras sin límite no cuentan)")}
      ${kpi("Suscriptores", tpNum(sus.length), susNuevos ? sub("+" + tpNum(susNuevos) + " en el periodo") : "", "", "Correos del pop-up de bienvenida")}
    </div>`;

  const atn = atencion.length ? `<ul class="tp2-atn">${atencion.slice(0, 12).map(x => `<li><button class="tp2-atn-i tp2-t-${esc(x.tipo)}" ${x.p ? `data-tppedido="${esc(x.p.numero)}"` : `data-tpprod="${esc(x.pr.id)}"`}>
        <span class="ad-st ${x.tipo === "bajo" || x.tipo === "pendiente" ? "ad-rev" : "ad-bad"}">${esc(x.txt)}</span><span class="tp2-atn-d">${esc(x.det)}</span><span class="tp2-atn-go" aria-hidden="true">›</span></button></li>`).join("")}</ul>`
    : `<div class="tp2-ok"><span aria-hidden="true">✓</span><div><b>Todo al día</b><small class="muted">No hay pedidos por despachar ni productos agotados.</small></div></div>`;

  const pestanas = [["resumen", "Resumen"], ["suscriptores", "Suscriptores"], ["vivo", "En vivo"], ["pedidos", "Pedidos"], ["productos", "Productos y stock"], ["clientes", "Clientes"],
    ...(typeof teHTML === "function" ? [["comunidad", "Comunidad"], ["esencia", "Esencia"], ["canjes", "Canjes"]] : [])];
  /* «En vivo» (tienda-visitas.js): se pide una vez al abrir la tienda para que la pestaña muestre cuántos hay ahora. */
  if(typeof tvCargar === "function" && !TV.datos && !TV.cargando && !TV.error) setTimeout(tvCargar, 0);
  const cuentaTab = { vivo: typeof TV !== "undefined" && TV.datos ? (TV.datos.vivos || []).length : 0, pedidos: tpPedidos().filter(p => ["pagado", "revisar", "pendiente"].includes(p.estado)).length, productos: tpProductos().length, clientes: tpClientes().length, canjes: typeof TE !== "undefined" && TE.resumen ? TE.resumen.canjes_por_aprobar : 0 };
  const tabs = `<nav class="tp2-tabs" role="tablist">${pestanas.map(([v, x]) => `<button role="tab" aria-selected="${TP.pestana === v}" class="${TP.pestana === v ? "on" : ""}" data-tptab="${v}">${esc(x)}${cuentaTab[v] ? `<i>${tpNum(cuentaTab[v])}</i>` : ""}</button>`).join("")}</nav>`;
  const cuerpo = ["comunidad", "esencia", "canjes"].includes(TP.pestana) && typeof teHTML === "function" ? teHTML(TP.pestana) : TP.pestana === "vivo" && typeof tvHTML === "function" ? tvHTML() : TP.pestana === "productos" ? tpProductosHTML() : TP.pestana === "clientes" ? tpClientesHTML() : TP.pestana === "pedidos" ? tpPedidosHTML(dias) : TP.pestana === "suscriptores" ? tpSusHTML() : tpResumenHTML(dias);

  return `<div class="grid ad tw tp tp2">
    <div class="card s12 tp2-top">${cabeza}${kpis}</div>
    ${tpAvisosComprasHTML()}
    <div class="card s12 tp2-atn-card"><div class="ad-h"><h3>Pide atención</h3><small class="muted">${tpNum(atencion.length)} cosa${atencion.length === 1 ? "" : "s"}</small></div>${atn}</div>
    <div class="card s12 tp2-body">${tabs}<div class="tp2-panel ${TP.pestana === "resumen" || TP.pestana === "vivo" ? "tp2-sinpad" : ""}">${cuerpo}</div></div>
    ${TP.open ? tpCajonHTML(TP.open) : ""}
  </div>`;
}

function tpPedidosHTML(dias){
  const q = TP.buscar.trim().toLowerCase();
  let lista = tpPedidos();
  if(TP.filtro === "atencion") lista = lista.filter(p => ["pagado", "revisar", "pendiente"].includes(p.estado));
  else if(TP.filtro === "pagados") lista = lista.filter(p => TP_PAGADOS.includes(p.estado) && tpEnRango(p, dias));
  else if(TP.filtro === "sinpagar") lista = lista.filter(p => ["expirado", "rechazado", "creado"].includes(p.estado) && tpEnRango(p, dias));
  else lista = lista.filter(p => tpEnRango(p, dias));
  if(q) lista = lista.filter(p => [p.numero, tpCli(p).nombre, tpCli(p).email, tpCli(p).comuna].some(s => String(s || "").toLowerCase().includes(q)));
  const filtros = `<div class="ad-filtros">${TP_FILTROS.map(([v, x]) => `<button class="ld-camp ${TP.filtro === v ? "on" : ""}" data-tpfiltro="${v}">${esc(x)}</button>`).join("")}
      <input class="campo tp-buscar" type="search" placeholder="Buscar pedido, nombre o correo" value="${esc(TP.buscar)}" data-tpbuscar aria-label="Buscar"></div>`;
  const cols = ["Pedido", "Cliente", "Estado", "Productos", "Total", "Fecha"];
  const head = `<div class="ad-tr tp-tr ad-thr" role="row">${cols.map(c => `<span class="ad-th" role="columnheader">${esc(c)}</span>`).join("")}</div>`;
  const filas = lista.slice(0, 200).map(p => { const e = TP_ESTADO[p.estado] || [p.estado, "ad-off", ""]; const c = tpCli(p);
    return `<div class="ad-tr tp-tr" role="row" tabindex="0" data-tppedido="${esc(p.numero)}">
      <span class="ad-td" role="cell"><b>${esc(p.numero)}</b></span>
      <span class="ad-td ad-td-n" role="cell"><span><b>${esc(c.nombre || "—")}</b><small>${esc(c.comuna || c.email || "")}</small></span></span>
      <span class="ad-td" role="cell"><span class="ad-st ${e[1]}" title="${esc(e[2])}">${esc(e[0])}</span>${p.sin_stock ? ` <span class="ad-st ad-bad">sin stock</span>` : ""}</span>
      <span class="ad-td" role="cell">${tpNum(tpUnidades(p))}</span>
      <span class="ad-td" role="cell">${tpPeso(p.total)}</span>
      <span class="ad-td" role="cell">${esc(tpHora(p.created_at))}</span>
    </div>`; }).join("");
  return filtros + (lista.length ? `<div class="ad-tabla" role="table" aria-label="Pedidos">${head}${filas}</div>${lista.length > 200 ? `<p class="muted ad-nota">Se muestran los 200 más recientes.</p>` : ""}`
    : `<div class="ld-empty"><b>Sin pedidos aquí.</b><span>Prueba otro filtro o periodo.</span></div>`);
}

function tpProductosHTML(){
  const q = TP.buscar.trim().toLowerCase();
  const lista = tpProductos().filter(p => !q || [p.titulo, p.coleccion, p.handle].some(s => String(s || "").toLowerCase().includes(q)))
    .sort((a, b) => (b.activo - a.activo) || String(a.titulo).localeCompare(String(b.titulo)));
  const dias = Number(TP.rango) || 30, vend = tpVendidas(dias);
  const vendProd = p => (p.tienda_variantes || []).reduce((s, v) => s + (vend.get(v.id) || 0), 0) || vend.get(p.titulo) || 0;
  const filas = lista.map(p => `<div class="tp-prod ${p.activo ? "" : "tp-off"}" id="tp-p-${esc(p.id)}">
      <div class="tp-prod-h"><span><b>${esc(p.titulo)}</b><small>${esc([p.coleccion, p.envio === "cotizar" ? "envío por cotizar" : "", vendProd(p) ? tpNum(vendProd(p)) + " vendida" + (vendProd(p) === 1 ? "" : "s") + " en " + (TP_RANGOS.find(x => x[0] === TP.rango) || ["", ""])[1] : ""].filter(Boolean).join(" · "))}</small></span>
        <button class="btn ghost sm" data-tpactivo="${esc(p.id)}" data-v="${p.activo ? "0" : "1"}" ${TP.busy ? "disabled" : ""}>${p.activo ? "Ocultar de la tienda" : "Mostrar en la tienda"}</button></div>
      <div class="tp-vars">${(p.tienda_variantes || []).map(v => `<div class="tp-var ${v.activo ? "" : "tp-off"}">
          <span class="tp-var-n">${esc(v.titulo || "Única")}<small>${tpPeso(v.precio)}${v.sku ? " · " + esc(v.sku) : ""}</small></span>
          <span class="tp-var-s">${v.stock == null ? `<small class="muted">sin límite</small>` : `<button class="btn ghost sm" data-tpstock="${esc(v.id)}" data-d="-1" aria-label="Uno menos" ${TP.busy || !v.stock ? "disabled" : ""}>−</button>
            <b class="${v.stock === 0 ? "tp-cero" : v.stock <= TP_STOCK_BAJO ? "tp-bajo" : ""}">${tpNum(v.stock)}</b>
            <button class="btn ghost sm" data-tpstock="${esc(v.id)}" data-d="1" aria-label="Uno más" ${TP.busy ? "disabled" : ""}>+</button>
            <button class="btn ghost sm" data-tpstockfijo="${esc(v.id)}" data-actual="${v.stock}" ${TP.busy ? "disabled" : ""}>Fijar</button>`}
            ${v.reservado ? `<small class="muted">${tpNum(v.reservado)} apartado${v.reservado === 1 ? "" : "s"}</small>` : ""}</span>
          <button class="btn ghost sm" data-tpvaractivo="${esc(v.id)}" data-v="${v.activo ? "0" : "1"}" ${TP.busy ? "disabled" : ""}>${v.activo ? "Pausar" : "Activar"}</button>
        </div>`).join("")}</div></div>`).join("");
  return `<div class="ad-filtros"><input class="campo tp-buscar" type="search" placeholder="Buscar producto" value="${esc(TP.buscar)}" data-tpbuscar aria-label="Buscar producto">
      <span class="muted">${tpNum(tpProductos().filter(p => p.activo).length)} de ${tpNum(tpProductos().length)} productos a la venta</span></div>
    ${filas || `<div class="ld-empty"><b>Sin productos.</b></div>`}
    <p class="muted ad-nota">El precio se cambia en tienda/catalogo.json y en la base a la vez, para que la vitrina y el cobro digan lo mismo.</p>`;
}

function tpClientesHTML(){
  const q = TP.buscar.trim().toLowerCase();
  const lista = tpClientes().filter(c => !q || [c.nombre, c.email, c.comuna].some(s => String(s || "").toLowerCase().includes(q)));
  const cols = ["Cliente", "Compras", "Gastado", "Intentos", "Última vez"];
  const head = `<div class="ad-tr tp-trc ad-thr" role="row">${cols.map(c => `<span class="ad-th" role="columnheader">${esc(c)}</span>`).join("")}</div>`;
  const filas = lista.map(c => `<div class="ad-tr tp-trc" role="row">
      <span class="ad-td ad-td-n" role="cell"><span><b>${esc(c.nombre || "—")}</b><small>${esc([c.email, c.telefono, c.comuna].filter(Boolean).join(" · "))}</small></span></span>
      <span class="ad-td" role="cell">${tpNum(c.compras)}</span>
      <span class="ad-td" role="cell">${tpPeso(c.gastado)}</span>
      <span class="ad-td" role="cell">${tpNum(c.intentos)}</span>
      <span class="ad-td" role="cell">${esc(tpHora(c.ultima))}</span></div>`).join("");
  const sus = (TP.datos.suscriptores || []);
  return `<div class="ad-filtros"><input class="campo tp-buscar" type="search" placeholder="Buscar cliente" value="${esc(TP.buscar)}" data-tpbuscar aria-label="Buscar cliente"></div>
    ${lista.length ? `<div class="ad-tabla" role="table" aria-label="Clientes">${head}${filas}</div>` : `<div class="ld-empty"><b>Todavía no hay clientes.</b><span>Aparecen aquí cuando alguien llega al pago.</span></div>`}
    <p class="muted ad-nota">${tpNum(sus.length)} suscriptor${sus.length === 1 ? "" : "es"} del pop-up de bienvenida${sus.length ? " · último " + esc(tpHora(sus[0].created_at)) : ""}.</p>`;
}

function tpCajonHTML(numero){
  const p = tpPedidos().find(x => x.numero === numero);
  if(!p) return "";
  const e = TP_ESTADO[p.estado] || [p.estado, "ad-off", ""], c = tpCli(p);
  const kv = (k, v) => v ? `<div class="ld-kv"><span>${esc(k)}</span><b>${v}</b></div>` : "";
  const pasos = (TP_PASOS[p.estado] || []).map(([dest, txt, est]) => `<button class="btn sm ${est === "primary" ? "" : "ghost"} ${est === "danger" ? "tp-peligro" : ""}" data-tpestado="${dest}" ${TP.busy ? "disabled" : ""}>${esc(txt)}</button>`).join("");
  return `<div class="ld-scrim" data-tpback></div>
  <aside class="ld-drawer ad-drawer tw-drawer" tabindex="-1" role="dialog" aria-modal="true" aria-label="Pedido ${esc(p.numero)}">
    <header class="ld-dh">
      <div class="ld-dh-t"><small>Pedido ${esc(p.numero)}</small><h3>${esc(c.nombre || "Cliente sin nombre")}</h3>
        <small><span class="ad-st ${e[1]}">${esc(e[0])}</span> ${esc(tpHora(p.created_at))}</small></div>
      <button class="ld-x" data-tpback aria-label="Cerrar">✕</button>
    </header>
    ${pasos ? `<div class="ld-quick">${pasos}</div>` : `<p class="muted ad-nota" style="padding:0 18px">${esc(e[2] || "Este pedido no tiene pasos manuales.")}</p>`}
    ${tpLineaTiempo(p)}
    <div class="ld-dsec"><div class="ad-kpis ad-kpis-s">
      <div class="ad-kpi"><span>Total</span><b>${tpPeso(p.total)}</b></div>
      <div class="ad-kpi"><span>Subtotal</span><b>${tpPeso(p.subtotal)}</b></div>
      <div class="ad-kpi"><span>Envío</span><b>${p.envio_cotizar && !p.envio ? "Por cotizar" : tpPeso(p.envio)}</b></div>
      ${p.descuento ? `<div class="ad-kpi"><span>Descuento ${esc(p.cupon || "")}</span><b>−${tpPeso(p.descuento)}</b></div>` : ""}
    </div></div>
    <div class="ld-dsec"><span class="ld-lbl">Qué compró</span>
      <ul class="tw-lineas">${tpItems(p).map(i => `<li><span>${i.cantidad > 1 ? tpNum(i.cantidad) + "× " : ""}${esc(i.titulo)}${i.variante_titulo ? `<small>${esc(i.variante_titulo)}</small>` : ""}</span><b>${tpPeso((i.precio_final || i.precio) * i.cantidad)}</b></li>`).join("")}</ul></div>
    <div class="ld-dsec"><span class="ld-lbl">Despacho</span>
      ${kv("Nombre", esc(c.nombre || ""))}
      ${kv("Correo", c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "")}
      ${kv("Teléfono", esc(c.telefono || ""))}
      ${kv("Dirección", esc([c.direccion, c.comuna, c.region].filter(Boolean).join(", ")))}
      ${kv("Notas del cliente", esc(c.notas || ""))}</div>
    <div class="ld-dsec"><span class="ld-lbl">Pago (Mercado Pago)</span>
      ${kv("Estado", esc([p.mp_status, p.mp_detail].filter(Boolean).join(" · ") || "sin pago"))}
      ${kv("N° de pago", esc(p.mp_payment_id || ""))}
      ${kv("Pagado", esc(tpHora(p.pagado_at)))}
      ${p.sin_stock ? `<p class="ad-nota"><span class="ad-st ad-bad">Se vendió algo que ya no había</span> Repón el stock o coordina la devolución.</p>` : ""}</div>
    <div class="ld-dsec"><span class="ld-lbl">Notas internas</span>
      ${p.notas_internas ? `<pre class="tp-notas">${esc(p.notas_internas)}</pre>` : `<p class="muted">Sin notas.</p>`}
      <textarea class="campo" rows="2" maxlength="500" placeholder="Ej.: enviado por Starken, seguimiento 123…" data-tpnota></textarea>
      <button class="btn ghost sm" data-tpguardarnota ${TP.busy ? "disabled" : ""} style="margin-top:6px">Guardar nota</button></div>
  </aside>`;
}

/* Recorrido del pedido. Las fechas de despacho y entrega se muestran solo
   si la base las guarda; si no, el paso se marca según el estado. */
function tpLineaTiempo(p){
  if(["rechazado", "expirado", "cancelado"].includes(p.estado) && !p.pagado_at) return "";
  const orden = ["creado", "pagado", "despachado", "entregado"];
  const nivel = { creado: 0, pendiente: 0, pagado: 1, revisar: 1, despachado: 2, entregado: 3, cancelado: -1 }[p.estado] ?? 0;
  const fechas = [p.created_at, p.pagado_at, p.despachado_at, p.entregado_at];
  const txt = ["Abrió el pago", "Pagado", "Despachado", "Entregado"];
  return `<div class="ld-dsec"><ol class="tp2-time">${orden.map((_, i) => `<li class="${i <= nivel ? "on" : ""} ${i === nivel ? "now" : ""}"><span></span><b>${txt[i]}</b><small>${fechas[i] ? esc(tpHora(fechas[i])) : i <= nivel ? "hecho" : "pendiente"}</small></li>`).join("")}</ol>
    ${p.estado === "cancelado" ? `<p class="ad-nota"><span class="ad-st ad-off">Cancelado</span></p>` : ""}</div>`;
}
/* Unidades vendidas por variante en el periodo, para la pestaña de stock. */
function tpVendidas(dias){
  const m = new Map();
  for(const p of tpPedidos()) if(TP_PAGADOS.includes(p.estado) && tpEnRango(p, dias))
    for(const i of tpItems(p)){ const k = i.variante_id || i.titulo; m.set(k, (m.get(k) || 0) + (i.cantidad || 0)); }
  return m;
}

/* ---------- acciones ---------- */
async function tpAccion(body, ok){
  TP.busy = body.accion; tpRefrescar();
  try{ await tpFn(body); toast("✓ " + ok); TP.busy = ""; await tpCargar(true); }
  catch(err){ toast("No se pudo: " + err.message); }
  finally{ TP.busy = ""; tpRefrescar(); }
}
function tpCambiarEstado(dest){
  const p = tpPedidos().find(x => x.numero === TP.open); if(!p) return;
  let reponer = false;
  if(dest === "cancelado"){
    if(!confirm("¿Cancelar el pedido " + p.numero + "?\n\nEsto NO devuelve el dinero: si ya se cobró, haz la devolución en Mercado Pago.")) return;
    reponer = confirm("¿Devolver al stock los productos de este pedido?");
  }
  const nota = (document.querySelector("[data-tpnota]") || {}).value || "";
  tpAccion({ accion: "pedido", numero: p.numero, estado: dest, nota, reponer }, (TP_ESTADO[dest] || [dest])[0]);
}
function tpVariante(id){ for(const p of tpProductos()) for(const v of p.tienda_variantes || []) if(v.id === id) return v; return null; }

document.addEventListener("click", e => {
  if(state.view !== "tienda") return;
  const t = e.target;

  if(t.closest("[data-tpsync]")){ tpCargar(); if(tpSusVisible()) tpSusCargar(); return; }
  if(tpSusManejar(t)) return;
  if(t.closest("[data-tpreintentar]")){ TP.conectada = undefined; TP.aviso = ""; TP.usuario = ""; renderView(); return; }
  const tab = t.closest("[data-tptab]");
  if(tab){
    if(TP.pestana === "suscriptores" && tab.dataset.tptab !== TP.pestana) tpSusCerrar();
    TP.pestana = tab.dataset.tptab; TP.buscar = ""; renderView();
    if(tab.hasAttribute("data-tpsjump")) requestAnimationFrame(() => {
      const titulo = document.getElementById("tp-sus-titulo");
      if(titulo){ titulo.focus({ preventScroll: true }); titulo.scrollIntoView({ block: "start" }); }
    });
    return;
  }
  const fi = t.closest("[data-tpfiltro]"); if(fi){ TP.filtro = fi.dataset.tpfiltro; renderView(); return; }
  const rb = t.closest("[data-tprangob]"); if(rb){ TP.rango = rb.dataset.tprangob; renderView(); return; }
  const me2 = t.closest("[data-tpmetrica]"); if(me2){ TP.metrica = me2.dataset.tpmetrica; renderView(); return; }
  if(t.closest("[data-tpback]")){ TP.open = null; renderView(); return; }
  const es = t.closest("[data-tpestado]"); if(es){ tpCambiarEstado(es.dataset.tpestado); return; }
  if(t.closest("[data-tpguardarnota]")){
    const nota = ((document.querySelector("[data-tpnota]") || {}).value || "").trim();
    if(!nota) return toast("Escribe la nota primero.");
    tpAccion({ accion: "pedido", numero: TP.open, nota }, "Nota guardada"); return;
  }
  const st = t.closest("[data-tpstock]");
  if(st){ const v = tpVariante(st.dataset.tpstock); if(!v || v.stock == null) return;
    tpAccion({ accion: "variante", id: v.id, stock: Math.max(0, v.stock + Number(st.dataset.d)) }, "Stock actualizado"); return; }
  const sf = t.closest("[data-tpstockfijo]");
  if(sf){ const r = prompt("¿Cuántas unidades hay?", sf.dataset.actual); if(r == null) return;
    const n = Number(String(r).trim()); if(!Number.isInteger(n) || n < 0) return toast("Escribe un número entero desde 0.");
    tpAccion({ accion: "variante", id: sf.dataset.tpstockfijo, stock: n }, "Stock actualizado"); return; }
  const va = t.closest("[data-tpvaractivo]");
  if(va){ tpAccion({ accion: "variante", id: va.dataset.tpvaractivo, activo: va.dataset.v === "1" }, va.dataset.v === "1" ? "Variante activa" : "Variante pausada"); return; }
  const pa = t.closest("[data-tpactivo]");
  if(pa){ const mostrar = pa.dataset.v === "1";
    if(!mostrar && !confirm("¿Ocultar este producto? En la tienda se verá como agotado.")) return;
    tpAccion({ accion: "producto", id: pa.dataset.tpactivo, activo: mostrar }, mostrar ? "Producto a la venta" : "Producto oculto"); return; }
  const pe = t.closest("[data-tppedido]"); if(pe){ TP.open = pe.dataset.tppedido; renderView(); requestAnimationFrame(() => { const d = document.querySelector(".tw-drawer"); if(d) d.focus(); }); return; }
  const pr = t.closest("[data-tpprod]"); if(pr){ TP.pestana = "productos"; renderView(); requestAnimationFrame(() => { const el = document.getElementById("tp-p-" + pr.dataset.tpprod); if(el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }); return; }
});
document.addEventListener("change", e => {
  if(state.view !== "tienda") return;
  if(e.target.matches("[data-tprango]")){ TP.rango = e.target.value; renderView(); }
});
document.addEventListener("input", e => {
  if(state.view !== "tienda" || !e.target.matches("[data-tpbuscar]")) return;
  TP.buscar = e.target.value;
  clearTimeout(TP._b); TP._b = setTimeout(() => { renderView(); const i = document.querySelector("[data-tpbuscar]"); if(i){ i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250);
});
document.addEventListener("keydown", e => {
  if(state.view !== "tienda") return;
  if(e.key === "Escape" && TP.open){ TP.open = null; renderView(); return; }
  if(e.key === "Enter" && e.target.matches && e.target.matches("[data-tppedido]") && e.target.tagName !== "BUTTON"){ TP.open = e.target.dataset.tppedido; renderView(); }
});
