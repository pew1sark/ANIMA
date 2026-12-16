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

   La página «Tienda web» del Taller muestra esta tienda cuando el
   puente está conectado; si no, sigue mostrando la vista de Shopify
   de tienda.js (y desde aquí se puede abrir esa vista antigua).

   Vive en `TP`, en memoria, como `TW` y `AD`.
   =========================================================== */

const TP = { datos: null, conectada: undefined, cargando: false, error: "", almaId: null, hora: 0,
             rango: "30", verShopify: false, filtro: "atencion", buscar: "", open: null, busy: "", pestana: "pedidos", timer: null };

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

/* ---------- formato ---------- */
const tpPeso = n => "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");
const tpNum = n => (typeof adNum === "function" ? adNum(n) : Number(n || 0).toLocaleString("es-CL"));
function tpHora(iso){ return iso ? new Date(iso).toLocaleString("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(".", "") : ""; }
function tpHace(ms){ const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "recién" : m < 60 ? "hace " + m + " min" : "hace " + Math.round(m / 60) + " h"; }
const tpCli = p => (p && p.comprador) || {};
const tpItems = p => (p && p.tienda_pedido_items) || [];
const tpUnidades = p => tpItems(p).reduce((s, i) => s + (i.cantidad || 0), 0);

/* ---------- datos ---------- */
async function tpFn(body){
  const s = await Cloud.session();
  if(!s) throw new Error("Tu sesión expiró. Vuelve a entrar.");
  const r = await fetch(SB_URL + "/functions/v1/tienda-propia", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + s.access_token, "apikey": SB_KEY },
    body: JSON.stringify({ ...body, alma_id: me().almaId })
  });
  const j = await r.json().catch(() => ({}));
  if(j.conectada === false || r.status === 404){ TP.conectada = false; return { conectada: false }; }
  if(!r.ok || j.ok === false) throw new Error(j.msg || ("Error " + r.status));
  return j;
}
async function tpCargar(silencioso){
  const a = me();
  if(TP.cargando) return;
  if(!Cloud.enabled || !Cloud.client || !a || !a.live || !a.almaId){ TP.conectada = false; return; }
  TP.cargando = true; TP.almaId = a.almaId;
  try{
    const j = await tpFn({ accion: "resumen", desde: new Date(Date.now() - 400 * 86400000).toISOString() });
    if(j.conectada !== false){ TP.datos = j; TP.conectada = true; TP.error = ""; TP.hora = Date.now(); }
  }catch(e){
    console.error("ANIMA · tienda propia", e);
    TP.error = e.message || String(e);
    if(TP.conectada === undefined) TP.conectada = true;   // conectada, pero falló esta vez
    if(!silencioso) toast("Tienda: " + TP.error);
  }
  TP.cargando = false;
  tpRefrescar();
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
    if(state.view !== "tienda" || document.hidden){ clearInterval(TP.timer); TP.timer = null; return; }
    tpCargar(true);
  }, 60000);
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

/* ---------- vista ---------- */
/* La página «Tienda web»: la tienda propia si el puente está conectado;
   si no, la vista de Shopify de siempre (tienda.js). */
function vTiendaWeb(a){
  if(!a.live || !Cloud.enabled || typeof vTienda !== "function") return vMiTienda(a);
  if(TP.almaId && TP.almaId !== a.almaId) Object.assign(TP, { datos: null, conectada: undefined, open: null, error: "", verShopify: false });
  if(TP.conectada === undefined){ setTimeout(() => tpCargar(), 0); return `<div class="grid"><div class="card s12 ld-cargando"><span class="ld-spin"></span>Cargando tu tienda…</div></div>`; }
  if(TP.conectada === false) return vTienda(a);
  if(TP.verShopify) return `<div class="grid"><div class="card s12"><button class="btn ghost sm" data-tpvolver>← Volver a la tienda (sarkpew1.com/tienda)</button></div></div>` + vTienda(a);
  if(typeof TW !== "undefined" && TW.con === undefined && typeof twCargar === "function") setTimeout(twCargar, 0);
  return vMiTienda(a);
}

function vMiTienda(a){
  if(!a.live || !Cloud.enabled) return `<div class="grid"><div class="card s12"><p class="muted">La tienda web necesita tu sesión en la nube de ANIMA.</p></div></div>`;
  if(TP.almaId && TP.almaId !== a.almaId) Object.assign(TP, { datos: null, conectada: undefined, open: null, error: "" });
  if(TP.conectada === undefined){ setTimeout(() => tpCargar(), 0); return `<div class="grid"><div class="card s12 ld-cargando"><span class="ld-spin"></span>Cargando tu tienda…</div></div>`; }
  if(TP.conectada === false) return `<div class="grid ad tw"><div class="card s12"><div class="ld-empty"><b>Tu tienda propia todavía no está conectada a ANIMA.</b>
      <span>Cuando se configure el puente con la tienda (ver docs/tienda-propia.md), aquí verás pedidos, pagos, stock y clientes en vivo.</span></div></div></div>`;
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
  const sub = s => `<small class="ad-d">${s}</small>`;
  const tile = (k, v, d, ayuda) => `<div class="ad-kpi" ${ayuda ? `title="${esc(ayuda)}"` : ""}><span>${esc(k)}</span><b>${v}</b>${d || ""}</div>`;
  const porDespachar = tpPedidos().filter(p => p.estado === "pagado").length;
  const stockTotal = tpProductos().filter(p => p.activo).reduce((s, p) => s + (p.tienda_variantes || []).filter(v => v.activo && v.stock != null).reduce((t, v) => t + v.stock, 0), 0);
  const opt = (v, txt, cur) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(txt)}</option>`;

  const cabeza = `<div class="ad-filtros">
      <select class="ld-sel on" data-tprango aria-label="Periodo">${TP_RANGOS.map(([k, x]) => opt(k, x, TP.rango)).join("")}</select>
      <span class="ad-per muted">Datos en vivo de sarkpew1.com/tienda · ${esc(tpHace(TP.hora))}${TP.error ? " · ⚠ " + esc(TP.error) : ""}</span>
      <button class="btn ghost sm" data-tpsync ${TP.cargando ? "disabled" : ""}>${TP.cargando ? "Actualizando…" : "↻ Actualizar"}</button>
      <a class="btn ghost sm" href="${TP_URL}" target="_blank" rel="noopener">Abrir la tienda ↗</a>
      ${typeof TW !== "undefined" && TW.con ? `<button class="btn ghost sm" data-tpshopify>Ver Shopify (antigua)</button>` : ""}
    </div>`;
  const kpis = `<div class="ad-kpis">
      ${tile("Ventas", tpPeso(r.ventas), delta(r.ventas, r.ventas0), "Pedidos pagados del periodo (pagado, despachado, entregado o por revisar)")}
      ${tile("Pedidos pagados", tpNum(r.pedidos), delta(r.pedidos, r.pedidos0))}
      ${tile("Ticket promedio", r.pedidos ? tpPeso(r.ventas / r.pedidos) : "—", "")}
      ${tile("Por despachar", tpNum(porDespachar), porDespachar ? sub("pagados, sin despachar") : sub("todo al día"))}
      ${tile("Intentos de pago", tpNum(r.intentos), isFinite(r.conversion) ? sub(Math.round(r.conversion * 100) + "% terminó pagando") : "", "Veces que alguien abrió el pago de Mercado Pago")}
      ${tile("Rechazados", tpNum(r.rechazados), r.sinPagar ? sub(tpNum(r.sinPagar) + " sin terminar") : "", "Mercado Pago rechazó el pago")}
      ${tile("Unidades en stock", tpNum(stockTotal), "", "Suma del stock de las variantes activas (las obras sin límite no cuentan)")}
      ${tile("Suscriptores", tpNum((TP.datos.suscriptores || []).length), "", "Correos del pop-up de bienvenida")}
    </div>`;

  const atn = atencion.length ? `<ul class="tp-atn">${atencion.slice(0, 12).map(x => `<li><button class="tw-cli" ${x.p ? `data-tppedido="${esc(x.p.numero)}"` : `data-tpprod="${esc(x.pr.id)}"`}>
        <span class="ad-st ${x.tipo === "bajo" || x.tipo === "pendiente" ? "ad-rev" : "ad-bad"}">${esc(x.txt)}</span> <span>${esc(x.det)}</span></button></li>`).join("")}</ul>`
    : `<p class="muted">Nada pendiente: no hay pedidos por despachar ni productos agotados.</p>`;

  const tabs = `<div class="ad-seg">${[["pedidos", "Pedidos"], ["productos", "Productos y stock"], ["clientes", "Clientes"]].map(([v, x]) => `<button class="ld-camp ${TP.pestana === v ? "on" : ""}" data-tptab="${v}">${esc(x)}</button>`).join("")}</div>`;
  const cuerpo = TP.pestana === "productos" ? tpProductosHTML() : TP.pestana === "clientes" ? tpClientesHTML() : tpPedidosHTML(dias);

  return `<div class="grid ad tw tp">
    <div class="card s12">${cabeza}${kpis}</div>
    <div class="card s12"><div class="ad-h"><h3>Pide atención</h3><small class="muted">${tpNum(atencion.length)} cosa${atencion.length === 1 ? "" : "s"}</small></div>${atn}</div>
    <div class="card s12">${tabs}${cuerpo}</div>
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
  const filas = lista.map(p => `<div class="tp-prod ${p.activo ? "" : "tp-off"}" id="tp-p-${esc(p.id)}">
      <div class="tp-prod-h"><span><b>${esc(p.titulo)}</b><small>${esc([p.coleccion, p.envio === "cotizar" ? "envío por cotizar" : ""].filter(Boolean).join(" · "))}</small></span>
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
  if(t.closest("[data-tpsync]")){ tpCargar(); return; }
  if(t.closest("[data-tpshopify]")){ TP.verShopify = true; TP.open = null; renderView(); return; }
  if(t.closest("[data-tpvolver]")){ TP.verShopify = false; renderView(); return; }
  const tab = t.closest("[data-tptab]"); if(tab){ TP.pestana = tab.dataset.tptab; TP.buscar = ""; renderView(); return; }
  const fi = t.closest("[data-tpfiltro]"); if(fi){ TP.filtro = fi.dataset.tpfiltro; renderView(); return; }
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
