/* ===========================================================
   ANIMA STUDIO — Tienda web: Comunidad, Esencia y Canjes
   -----------------------------------------------------------
   Pestañas de la página «Tienda web» para la Esencia de sarkpew1.com:
   - Comunidad: miembros, su ficha, suspender, sumar o restar Esencia.
   - Esencia: cifras del programa y sus reglas (topes), editables.
   - Canjes: cola por aprobar con señales de riesgo; aprobar, rechazar
     (devuelve la Esencia), despachar y entregar. Y qué obras se canjean.

   Todo vive en el Supabase de la tienda (anima-company). Esta página
   habla con la Edge Function `esencia-admin`, que valida la sesión de
   STUDIO igual que `tienda-admin` (tabla tienda_admins).

   Vive en `TE`, en memoria, como `TP`.
   =========================================================== */

const TE = { resumen: null, miembros: null, ficha: null, canjes: null, catalogo: null, alertas: null,
             filtro: "todos", buscar: "", estadoCanje: "por_aprobar", cargando: {}, error: "" };
const TE_FN = "https://sraphjbllkxhuuzydfkb.supabase.co/functions/v1/esencia-admin";
const TE_CANJE = {
  pagando_envio: ["Pagando envío", "ad-rev"], por_aprobar: ["Por aprobar", "ad-bad"], aprobado: ["Aprobado · por despachar", "ad-rev"],
  despachado: ["Despachado", "ad-on"], entregado: ["Entregado", "ad-on"], rechazado: ["Rechazado", "ad-off"], cancelado: ["Cancelado", "ad-off"]
};
const TE_PASOS = {
  por_aprobar: [["aprobado", "Aprobar canje", "primary"], ["rechazado", "Rechazar", "danger"]],
  aprobado: [["despachado", "Marcar despachado", "primary"], ["cancelado", "Cancelar", "danger"]],
  despachado: [["entregado", "Marcar entregado", "primary"], ["aprobado", "Deshacer despacho", ""]],
  entregado: [["despachado", "Deshacer entrega", ""]]
};
const TE_RIESGO = {
  direccion_en_otras_cuentas: "Misma dirección en otras cuentas", rut_en_otras_cuentas: "Mismo RUT en otras cuentas",
  misma_red: "Cuentas desde la misma red", mismo_dispositivo: "Cuentas desde el mismo dispositivo", nunca_vio_una_obra: "Nunca miró una obra"
};
const TE_ALERTA = {
  saldo_negativo: "Saldo negativo por una devolución", registro_limite_red: "Muchas cuentas desde una red",
  mismo_dispositivo: "Varias cuentas en un dispositivo", reclamo_robotico: "Reclama siempre a la misma hora"
};
const TE_REGLAS = [
  ["activo", "Esencia activa", "bool"], ["diaria_puntos", "Esencia por día"], ["diaria_tope_mes", "Tope de Esencia diaria al mes"],
  ["diaria_min_paginas", "Páginas mínimas para reclamar"], ["diaria_min_segundos", "Segundos mínimos en el sitio"],
  ["diaria_vence_dias", "La diaria vence a los (días)"], ["cashback_pct", "Cashback (%)"], ["esencia_valor_clp", "Valor de 1 Esencia ($)"],
  ["cashback_espera_dias", "Días de espera del cashback"], ["cashback_vence_dias", "El cashback vence a los (días)"],
  ["cashback_retro_dias", "Compras anteriores que suman (días)"], ["canje_costo", "Costo de un canje"],
  ["canje_cada_dias", "Días entre canjes (cuenta, dirección y RUT)"], ["canje_edad_min_dias", "Edad mínima de la cuenta (días)"],
  ["canje_cupo_mes", "Canjes al mes en total"], ["registro_por_red_dia", "Cuentas nuevas por red al día"]
];

async function teFn(body){
  const s = await Cloud.session();
  if(!s) throw new Error("Tu sesión expiró. Vuelve a entrar.");
  const r = await fetch(TE_FN, { method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + s.access_token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if(!r.ok || j.ok === false) throw new Error(j.msg || ("Error " + r.status));
  return j;
}
async function teCargar(que, cuerpo){
  if(TE.cargando[que]) return;
  TE.cargando[que] = true;
  try{ TE[que] = await teFn(cuerpo); TE.error = ""; }
  catch(e){ TE.error = e.message || String(e); console.error("ANIMA · esencia", e); }
  finally{ TE.cargando[que] = false; if(typeof tpRefrescar === "function") tpRefrescar(); }
}
const teMiembros = () => teCargar("miembros", { accion: "miembros", filtro: TE.filtro, buscar: TE.buscar });
const teCanjes = () => teCargar("canjes", { accion: "canjes", estado: TE.estadoCanje });
async function teAccion(body, ok){
  try{ await teFn(body); toast(ok); }
  catch(e){ toast(e.message); return; }
  TE.resumen = null; TE.canjes = null; TE.miembros = null; TE.alertas = null;
  if(TE.ficha && TE.ficha.miembro) await teCargar("ficha", { accion: "miembro", id: TE.ficha.miembro.id });
  else if(typeof tpRefrescar === "function") tpRefrescar();
}

const teN = n => (typeof tpNum === "function" ? tpNum(n) : Number(n || 0).toLocaleString("es-CL"));
const teF = s => (typeof tpHora === "function" ? tpHora(s) : s);
const teKpi = (k, v, d, tono) => `<div class="tp2-kpi ${tono || ""}"><span class="tp2-k">${esc(k)}</span><b class="tp2-v">${v}</b><span class="tp2-d">${d || ""}</span></div>`;
const teCargando = t => `<p class="muted" style="padding:16px">${esc(t)}</p>`;

/* Lo que pinta cada pestaña. tienda-propia.js la llama con TP.pestana. */
function teHTML(p){
  if(TE.error) return `<p class="muted" style="padding:16px">⚠ ${esc(TE.error)} <button class="btn ghost sm" data-tereint>Reintentar</button></p>`;
  if(p === "comunidad") return TE.ficha ? teFichaHTML() : teComunidadHTML();
  if(p === "esencia") return teEsenciaHTML();
  return teCanjesHTML();
}
function teComunidadHTML(){
  if(!TE.miembros){ setTimeout(teMiembros, 0); return teCargando("Cargando miembros…"); }
  const filtros = [["todos", "Todos"], ["nuevos", "Nuevos (7 días)"], ["alertas", "Con alertas"], ["suspendidos", "Suspendidos"]];
  const head = `<div class="ad-filtros">${filtros.map(([v, x]) => `<button class="ld-camp ${TE.filtro === v ? "on" : ""}" data-tefiltro="${v}">${esc(x)}</button>`).join("")}
    <input class="campo tp-buscar" type="search" placeholder="Buscar nombre o correo" value="${esc(TE.buscar)}" data-tebuscar aria-label="Buscar miembro"></div>`;
  const cols = ["Miembro", "Esencia", "Pendiente", "Compras", "Última visita", "Estado"];
  const filas = (TE.miembros.miembros || []).map(m => `<div class="ad-tr tp-tr" role="row" tabindex="0" data-temiembro="${esc(m.id)}">
      <span><b>${esc(m.nombre || "Sin nombre")}</b><small class="ad-d">${esc(m.email)} · desde ${esc(teF(m.desde))}</small></span>
      <span>✦ ${teN(m.saldo)}</span><span>${m.pendiente ? "✦ " + teN(m.pendiente) : "—"}</span><span>${teN(m.compras)}</span>
      <span>${esc(teF(m.ultima_visita) || "—")}</span>
      <span>${m.alertas ? `<span class="ad-st ad-bad">${teN(m.alertas)} alerta${m.alertas === 1 ? "" : "s"}</span>` : ""}<span class="ad-st ${m.estado === "activo" ? "ad-on" : "ad-off"}">${m.estado === "activo" ? "Activo" : "Suspendido"}</span></span></div>`).join("");
  return `${head}<p class="muted">${teN(TE.miembros.total)} miembro${TE.miembros.total === 1 ? "" : "s"}</p>
    <div class="ad-tbl" role="table"><div class="ad-tr tp-tr ad-thr" role="row">${cols.map(c => `<span class="ad-th" role="columnheader">${esc(c)}</span>`).join("")}</div>
    ${filas || `<p class="muted" style="padding:16px">Todavía no hay miembros con este filtro.</p>`}</div>`;
}
function teFichaHTML(){
  const f = TE.ficha, m = f.miembro || {}, s = f.saldo || {};
  const mov = (f.movimientos || []).map(x => `<li><span>${esc(x.motivo || x.tipo)} <small class="ad-d">${esc(teF(x.created_at))} · ${esc(x.autor)}${x.estado !== "disponible" ? " · " + esc(x.estado) : ""}</small></span><b>${x.puntos > 0 ? "+" : ""}${teN(x.puntos)}</b></li>`).join("");
  const ped = (f.pedidos || []).map(p => `<li><span>${esc(p.numero)} <small class="ad-d">${esc(p.estado)}</small></span><b>$${teN(p.total)}</b></li>`).join("");
  const ale = (f.alertas || []).filter(a => !a.resuelta_at).map(a => `<li><span class="ad-st ad-bad">${esc(TE_ALERTA[a.tipo] || a.tipo)}</span> <small class="ad-d">${esc(teF(a.created_at))}</small> <button class="btn ghost sm" data-tealerta="${esc(a.id)}">Revisada</button></li>`).join("");
  return `<button class="btn ghost sm" data-teback>← Miembros</button>
    <div class="tp2-kpis" style="margin-top:12px">${teKpi("Esencia", "✦ " + teN(s.disponible))}${teKpi("Pendiente", "✦ " + teN(s.pendiente))}
      ${teKpi("Misma red", teN(f.misma_red), "otras cuentas", f.misma_red ? "warn" : "")}${teKpi("Mismo dispositivo", teN(f.mismo_dispositivo), "otras cuentas", f.mismo_dispositivo ? "warn" : "")}</div>
    <h3 style="margin:16px 0 4px">${esc(m.nombre || "Sin nombre")}</h3><p class="muted">${esc(m.email)} · desde ${esc(teF(m.created_at))} · ${m.estado === "activo" ? "Activo" : "Suspendido"}</p>
    <div class="ad-filtros">
      <button class="btn ${m.estado === "activo" ? "danger" : "primary"} sm" data-teestadomiembro="${m.estado === "activo" ? "suspendido" : "activo"}">${m.estado === "activo" ? "Suspender cuenta" : "Reactivar cuenta"}</button>
      <button class="btn ghost sm" data-teajustar>Sumar o restar Esencia</button></div>
    ${ale ? `<h4>Alertas</h4><ul class="tp2-atn">${ale}</ul>` : ""}
    <h4>Historial de Esencia</h4><ul class="tp2-atn">${mov || "<li class='muted'>Sin movimientos.</li>"}</ul>
    <h4>Compras con su correo</h4><ul class="tp2-atn">${ped || "<li class='muted'>Sin compras.</li>"}</ul>`;
}
function teEsenciaHTML(){
  if(!TE.resumen){ setTimeout(() => teCargar("resumen", { accion: "resumen" }), 0); return teCargando("Cargando la Esencia…"); }
  const r = TE.resumen, c = r.config || {};
  const valor = n => "$" + teN(Math.round((n || 0) * (c.esencia_valor_clp || 150)));
  const kpis = `<div class="tp2-kpis">
    ${teKpi("Miembros", teN(r.miembros), "+" + teN(r.miembros_nuevos_7d) + " en 7 días", "hero")}
    ${teKpi("Activos hoy", teN(r.activos_hoy))}
    ${teKpi("Entregada hoy", "✦ " + teN(r.entregada_hoy))}
    ${teKpi("Entregada este mes", "✦ " + teN(r.entregada_mes))}
    ${teKpi("En circulación", "✦ " + teN(r.en_circulacion), "≈ " + valor(r.en_circulacion) + " en obra", r.en_circulacion > 2000 ? "warn" : "")}
    ${teKpi("Pendiente de cashback", "✦ " + teN(r.pendiente))}
    ${teKpi("Canjeada este mes", "✦ " + teN(r.canjeada_mes), teN(r.canjes_mes) + " de " + teN(c.canje_cupo_mes) + " canjes")}
    ${teKpi("Vencida este mes", "✦ " + teN(r.vencida_mes))}
  </div>`;
  const filas = TE_REGLAS.map(([k, x, tipo]) => `<label class="ad-tr" style="grid-template-columns:1fr 160px"><span>${esc(x)}</span>${tipo === "bool"
      ? `<select class="campo" data-teregla="${k}"><option value="true" ${c[k] ? "selected" : ""}>Sí</option><option value="false" ${!c[k] ? "selected" : ""}>En pausa</option></select>`
      : `<input class="campo" type="number" min="0" step="${k === "cashback_pct" ? "0.5" : "1"}" value="${esc(c[k])}" data-teregla="${k}">`}</label>`).join("");
  return `${kpis}<h4 style="margin-top:18px">Reglas y topes</h4>
    <p class="muted">Cambian al guardar, sin publicar código. Último cambio: ${esc(teF(c.updated_at))}${c.updated_by ? " · " + esc(c.updated_by) : ""}.</p>
    <div class="ad-tbl">${filas}</div><p><button class="btn primary sm" data-teguardarreglas>Guardar reglas</button></p>`;
}
function teCanjesHTML(){
  if(!TE.canjes){ setTimeout(teCanjes, 0); return teCargando("Cargando canjes…"); }
  if(!TE.catalogo && !TE.cargando.catalogo) setTimeout(() => teCargar("catalogo", { accion: "catalogo" }), 0);
  const estados = [["por_aprobar", "Por aprobar"], ["aprobado", "Por despachar"], ["despachado", "Despachados"], ["", "Todos"]];
  const filtros = `<div class="ad-filtros">${estados.map(([v, x]) => `<button class="ld-camp ${TE.estadoCanje === v ? "on" : ""}" data-teestadocanje="${v}">${esc(x)}</button>`).join("")}</div>`;
  const filas = (TE.canjes.canjes || []).map(k => { const e = TE_CANJE[k.estado] || [k.estado, "ad-off"]; const en = k.envio || {};
    const riesgo = (k.riesgo || []).map(x => `<span class="ad-st ad-bad">${esc(TE_RIESGO[x.tipo] || x.tipo)}${x.cuentas ? " (" + teN(x.cuentas) + ")" : ""}</span>`).join(" ");
    const pasos = (TE_PASOS[k.estado] || []).map(([dest, txt, tono]) => `<button class="btn ${tono || "ghost"} sm" data-tecanje="${esc(k.id)}" data-a="${dest}">${esc(txt)}</button>`).join(" ");
    return `<div class="card" style="margin:10px 0;padding:14px">
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><b>${esc(k.titulo)} · ✦ ${teN(k.costo)}</b><span class="ad-st ${e[1]}">${esc(e[0])}</span></div>
      <p class="muted" style="margin:6px 0">${esc(k.nombre || "")} · ${esc(k.email)} · cuenta desde ${esc(teF(k.miembro_desde))} · pedido ${esc(teF(k.created_at))}</p>
      <p style="margin:6px 0">${esc(en.nombre)} · RUT ${esc(en.rut || "—")} · ${esc(en.telefono)}<br>${esc(en.direccion)}, ${esc(en.comuna)}${en.region ? ", " + esc(en.region) : ""}${en.notas ? "<br><small class='ad-d'>" + esc(en.notas) + "</small>" : ""}</p>
      ${riesgo ? `<p style="margin:6px 0">${riesgo}</p>` : `<p class="muted" style="margin:6px 0">Sin señales de riesgo.</p>`}
      ${k.motivo ? `<p class="muted">Motivo: ${esc(k.motivo)}</p>` : ""}<div>${pasos}</div></div>`; }).join("");
  const cat = TE.catalogo ? (TE.catalogo.items || []).map(o => `<div class="ad-tr" style="grid-template-columns:1fr 120px 120px 120px">
      <span>${esc(o.titulo)} <small class="ad-d">${esc(o.variante_id)}</small></span><span>✦ ${o.costo == null ? "general" : teN(o.costo)}</span>
      <span>${o.cupo_mes == null ? "sin cupo propio" : teN(o.cupo_mes) + " al mes"}</span>
      <button class="btn ${o.activo ? "ghost" : "primary"} sm" data-tecatalogo="${esc(o.variante_id)}" data-v="${o.activo ? "0" : "1"}">${o.activo ? "Quitar del canje" : "Volver a canjear"}</button></div>`).join("") : "";
  return `${filtros}${filas || `<p class="muted" style="padding:16px">No hay canjes con este estado.</p>`}
    <h4 style="margin-top:18px">Obras que se pueden canjear</h4><div class="ad-tbl">${cat || "<p class='muted'>Cargando…</p>"}</div>
    <p class="muted">Al aprobar, coordina el envío con la persona. Rechazar o cancelar devuelve la Esencia a su cuenta.</p>`;
}

document.addEventListener("click", async e => {
  if(typeof state === "undefined" || state.view !== "tienda") return;
  const t = e.target;
  if(t.closest("[data-tereint]")){ TE.error = ""; TE.resumen = TE.miembros = TE.canjes = TE.catalogo = null; tpRefrescar(); return; }
  const fi = t.closest("[data-tefiltro]"); if(fi){ TE.filtro = fi.dataset.tefiltro; TE.miembros = null; tpRefrescar(); return; }
  const ec = t.closest("[data-teestadocanje]"); if(ec){ TE.estadoCanje = ec.dataset.teestadocanje; TE.canjes = null; tpRefrescar(); return; }
  const mi = t.closest("[data-temiembro]"); if(mi){ TE.ficha = { miembro: { id: mi.dataset.temiembro } }; await teCargar("ficha", { accion: "miembro", id: mi.dataset.temiembro }); return; }
  if(t.closest("[data-teback]")){ TE.ficha = null; tpRefrescar(); return; }
  const em = t.closest("[data-teestadomiembro]");
  if(em){ const v = em.dataset.teestadomiembro;
    if(v === "suspendido" && !confirm("¿Suspender esta cuenta? Su Esencia queda guardada pero no puede juntar ni canjear.")) return;
    teAccion({ accion: "estado_miembro", id: TE.ficha.miembro.id, estado: v }, v === "activo" ? "Cuenta reactivada" : "Cuenta suspendida"); return; }
  if(t.closest("[data-teajustar]")){
    const p = prompt("¿Cuánta Esencia? Usa un número negativo para restar.", "10"); if(p == null) return;
    const n = Math.trunc(Number(p)); if(!n) return toast("Escribe un número distinto de 0.");
    const motivo = prompt("Motivo (queda en su historial):", ""); if(!motivo || motivo.trim().length < 3) return toast("Escribe un motivo.");
    teAccion({ accion: "ajustar", id: TE.ficha.miembro.id, puntos: n, motivo }, "Esencia ajustada"); return; }
  const al = t.closest("[data-tealerta]"); if(al){ teAccion({ accion: "alerta", id: al.dataset.tealerta }, "Alerta revisada"); return; }
  const cj = t.closest("[data-tecanje]");
  if(cj){ const a = cj.dataset.a; let motivo = "";
    if(a === "rechazado" || a === "cancelado"){ motivo = prompt("Motivo (lo verá en su historial):", ""); if(!motivo || motivo.trim().length < 3) return toast("Escribe un motivo."); }
    teAccion({ accion: "canje", id: cj.dataset.tecanje, estado: a, motivo }, (TE_CANJE[a] || [a])[0]); return; }
  const ca = t.closest("[data-tecatalogo]");
  if(ca){ teAccion({ accion: "catalogo_item", variante: ca.dataset.tecatalogo, activo: ca.dataset.v === "1" }, ca.dataset.v === "1" ? "Obra canjeable" : "Obra fuera del canje");
    TE.catalogo = null; return; }
  if(t.closest("[data-teguardarreglas]")){
    const cambios = {};
    document.querySelectorAll("[data-teregla]").forEach(i => { const k = i.dataset.teregla; cambios[k] = i.tagName === "SELECT" ? i.value === "true" : Number(i.value); });
    if(!confirm("¿Guardar las reglas? Se aplican de inmediato en sarkpew1.com.")) return;
    teAccion({ accion: "reglas", cambios }, "Reglas guardadas"); return; }
});
document.addEventListener("input", e => {
  if(typeof state === "undefined" || state.view !== "tienda" || !e.target.matches("[data-tebuscar]")) return;
  TE.buscar = e.target.value;
  clearTimeout(TE._b); TE._b = setTimeout(() => { TE.miembros = null; teMiembros(); }, 350);
});
