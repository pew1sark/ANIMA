/* ===========================================================
   ANIMA STUDIO — Centro de clientes · Resumen
   -----------------------------------------------------------
   Qué meses funcionaron mejor y peor los anuncios, y qué pasó con
   las solicitudes: cuáles se concretaron, cuáles no y cuáles siguen
   abiertas. Todo sale de lo que ya está en memoria:
   - `CC` (centro-clientes.js): una fila por solicitud.
   - `AD` (anuncios.js): lo invertido en Meta por día. El valor ganado
     y el ROAS son los de adResumenCuenta, para que nunca difieran del
     panel Anuncios.

   CÓMO SE CUENTA
   - Se cuentan solicitudes (como Meta), no personas.
   - Cada una pertenece al mes en que LLEGÓ, aunque se concrete después:
     así el resultado cae donde estaba la inversión.
   - Concretada = etapa «Concretada». No concretada = la que se marcó así.
     El resto sigue abierta: no se da por perdida sola.
   - Meta entrega la inversión desde cierto día. Antes de ese día no hay
     dato y se dice «sin dato»: nunca se muestra como cero.

   Solo declara funciones; se carga después de centro-clientes.js.
   =========================================================== */

const CR_DIAS_VIEJA = 60, CR_TRAMO = 8;
const CR_TIPOS = [["ganado", "Concretadas", "ok"], ["abierta", "Abiertas", "open"], ["descartado", "No concretadas", "no"]];
const crTipo = l => l.status === "ganado" ? "ganado" : l.status === "descartado" ? "descartado" : "abierta";
const crDia = l => leadYmd(new Date(l.lead_created_at));
const crN = n => Number(n || 0).toLocaleString("es");
const crPct = (a, b) => !b ? "—" : (a / b * 100).toLocaleString("es", { maximumFractionDigits: a / b < .1 ? 1 : 0 }) + "%";
const crPlural = (n, uno, varios) => crN(n) + " " + (n === 1 ? uno : varios);

function crBase(){ return CC.alcance === "todas" ? leadsList() : leadsList().filter(leadPorAnuncio); }
function crContar(L){
  const c = { n: L.length, ganado: 0, abierta: 0, descartado: 0, contactadas: 0, cotizadas: 0 };
  for(const l of L){
    c[crTipo(l)]++;
    /* Por las fechas anotadas y no solo por la etapa: una cotizada que no se concretó también se cotizó. */
    const cot = l.status === "ganado" || l.status === "cotizado" || l.quoted_at || l.quote_id;
    if(cot) c.cotizadas++;
    if(cot || l.status === "contactado" || l.contacted_at) c.contactadas++;
  }
  return c;
}
/* Inversión entre dos días, desde el primer día con datos de Meta. null = sin dato. */
function crInversion(desde, hasta, L){
  if(CC.alcance === "todas" || typeof AD === "undefined" || !AD.con || !AD.daily.length) return null;
  const min = AD.daily[0].day, d = desde > min ? desde : min;
  if(d > hasta) return null;
  const r = adResumenCuenta(d, hasta), M = L.filter(l => { const x = crDia(l); return x >= d && x <= hasta; });
  const won = M.filter(l => l.status === "ganado").length;
  return { spend: r.spend, roas: r.roas, porSolicitud: M.length && r.spend ? r.spend / M.length : null,
           porConcretada: won && r.spend ? r.spend / won : null, desde: d, parcial: d > desde };
}
/* Presupuesto de los proyectos de lo concretado (cada proyecto una vez). */
function crValor(L, desde, hasta){
  if(CC.alcance !== "todas" && typeof AD !== "undefined" && AD.con) return adResumenCuenta(desde, hasta).valorGanado;
  const ids = new Set(L.filter(l => l.status === "ganado" && l.project_id).map(l => l.project_id));
  return (me().projects || []).filter(p => ids.has(p._id)).reduce((s, p) => s + Number(p.budget || 0), 0);
}
function crSumarMes(ym, n){ const [y, m] = ym.split("-").map(Number); return leadYmd(new Date(y, m - 1 + n, 1)).slice(0, 7); }

/* Los meses que muestran los gráficos: los últimos 12, o el año del periodo
   elegido si es más antiguo. Parte en el primer mes con solicitudes. */
function crVentana(base){
  const hoy = leadYmd(new Date()).slice(0, 7), r = leadRangoDias();
  let fin = hoy, ini = crSumarMes(hoy, -11);
  const ref = CC.fecha.startsWith("a:") ? CC.fecha.slice(2) + "-01" : r && r[0] ? r[0].slice(0, 7) : "";
  if(ref && (ref < ini || CC.fecha.startsWith("a:"))){ ini = ref.slice(0, 4) + "-01"; fin = ref.slice(0, 4) + "-12"; if(fin > hoy) fin = hoy; }
  const primero = base.reduce((m, l) => { const k = leadMes(l); return k < m ? k : m; }, hoy);
  if(ini < primero && primero <= fin) ini = primero;
  const out = []; for(let m = ini; m <= fin; m = crSumarMes(m, 1)) out.push(m);
  return out;
}
function crMeses(base){
  const por = new Map(); base.forEach(l => { const k = leadMes(l); if(!por.has(k)) por.set(k, []); por.get(k).push(l); });
  const hoy = leadYmd(new Date()).slice(0, 7);
  return crVentana(base).map(ym => {
    const L = por.get(ym) || [], [y, m] = ym.split("-").map(Number), d = ym + "-01", h = leadYmd(new Date(y, m, 0));
    return { ym, enCurso: ym === hoy, ...crContar(L), inv: crInversion(d, h, L), valor: crValor(L, d, h) };
  });
}
/* Mejor y peor: primero por lo concretado, después por el porcentaje y después
   por cuántas llegaron. El mes en curso no puede ser el peor: no ha terminado. */
function crRanking(M){
  const con = M.filter(m => m.n), cmp = (a, b) => b.ganado - a.ganado || b.ganado / b.n - a.ganado / a.n || b.n - a.n;
  const cerrados = con.filter(m => !m.enCurso).sort(cmp), todos = con.slice().sort(cmp);
  if(con.length < 2 || !cerrados.length) return null;
  const mejor = todos[0], peor = cerrados[cerrados.length - 1];
  return { mejor, peor: peor === mejor ? null : peor, sinConcretar: !mejor.ganado };
}

/* ---------- piezas ---------- */
function crElegido(ym){ return CC.fecha === "m:" + ym; }
/* Columnas por mes. `partes(m)` da los tramos de abajo hacia arriba; `null` = sin dato.
   Tocar un mes lo elige como periodo; tocarlo de nuevo lo suelta. */
function crColumnas(id, M, partes, fmt, detalle, todas){
  const val = M.map(m => { const p = partes(m); return p ? p.reduce((s, x) => s + x[1], 0) : null; });
  const max = Math.max(...val.map(v => v || 0), 0), hay = M.some(m => crElegido(m.ym));
  return `<div class="cr-cols ${hay ? "hay" : ""}" style="--n:${M.length}">${M.map((m, i) => {
    const v = val[i], on = crElegido(m.ym), nombre = leadMesNombre(m.ym), tip = nombre + ": " + (v == null ? "sin dato" : detalle(m));
    const rotulo = v == null ? "" : todas || on || (v && v === max) ? fmt(v) : "";
    const tramos = v ? partes(m).filter(x => x[1]).reverse().map(([c, n]) => `<i class="${c}" style="flex-grow:${n / v * 100}"></i>`).join("") : "";
    return `<button class="cr-col ${on ? "on" : ""} ${v == null ? "sin" : ""}" data-cr="${id}|${m.ym}" data-crmes="${m.ym}" data-tip="${esc(tip)}" aria-label="${esc(tip)}" aria-pressed="${on}">
        <span class="cr-plot"><em>${esc(rotulo)}</em><span class="cr-pila" style="height:${v ? Math.max(2, v / max * 100) : 0}%">${tramos}</span></span>
        <span class="cr-x">${esc(leadMesNombre(m.ym, true))}${i === 0 || m.ym.endsWith("-01") ? `<small>${m.ym.slice(0, 4)}</small>` : ""}</span></button>`;
  }).join("")}</div>`;
}
function crFigura(titulo, sub, cuerpo, cls){ return `<figure class="cr-fig ${cls || ""}"><figcaption><b>${esc(titulo)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</figcaption>${cuerpo}<div class="cr-tip" hidden></div></figure>`; }
function crLeyenda(){ return `<div class="cr-ley">${CR_TIPOS.map(([, t, c]) => `<span><i class="${c}"></i>${t}</span>`).join("")}</div>`; }
function crBarra(c, max){
  return `<span class="cr-barra" style="width:${Math.max(3, c.n / max * 100)}%" aria-hidden="true">${CR_TIPOS.map(([k, , cls]) => c[k] ? `<i class="${cls}" style="flex-grow:${c[k]}"></i>` : "").join("")}</span>`;
}
function crDetalle(m){ return `${crPlural(m.n, "solicitud", "solicitudes")} · ${crPlural(m.ganado, "concretada", "concretadas")} · ${crPlural(m.abierta, "abierta", "abiertas")} · ${crPlural(m.descartado, "no concretada", "no concretadas")}`; }
/* Ranking de campañas o ciudades, con lo mismo que el gráfico de meses. */
function crRanked(titulo, grupos, campana){
  const G = [...grupos.entries()].map(([k, L]) => ({ k, ...crContar(L) })).sort((a, b) => b.ganado - a.ganado || b.n - a.n);
  if(!G.length) return "";
  const max = Math.max(...G.map(g => g.n));
  return `<section class="cr-sec"><h3>${esc(titulo)}</h3><ul class="cr-rank">${G.slice(0, 6).map(g => {
    if(campana && CC.campEdit === g.k){
      const meta = leadCampanasMeta(g.k), orig = meta.join(" + ");
      return `<li><form class="ld-camp ld-camp-form cr-form" data-leadcampform="${esc(g.k)}">
          <input id="ldCampName" value="${esc(g.k)}" maxlength="80" aria-label="Nombre de la campaña" autocomplete="off" enterkeyhint="done">
          <small title="${esc(orig)}">En Meta: ${esc(orig)}</small>
          <span class="ld-camp-btns"><button type="submit" class="btn sm">Guardar</button>${meta.some(m => CC.alias.has(m)) ? `<button type="button" class="btn ghost sm" data-leadcamporig="${esc(g.k)}">Volver al de Meta</button>` : ""}<button type="button" class="btn ghost sm" data-leadcampcancel>Cancelar</button></span></form></li>`;
    }
    return `<li><div class="cr-rank-h"><b>${esc(g.k)}</b>${campana ? `<button class="cr-ed" data-leadcampedit="${esc(g.k)}" aria-label="Cambiar el nombre de ${esc(g.k)}">✎</button>` : ""}<span>${crPlural(g.n, "solicitud", "solicitudes")}</span></div>
      ${crBarra(g, max)}<small>${crPlural(g.ganado, "concretada", "concretadas")} (${crPct(g.ganado, g.n)}) · ${g.descartado} no · ${crPlural(g.abierta, "abierta", "abiertas")}</small></li>`;
  }).join("")}</ul>${G.length > 6 ? `<p class="cr-nota">Las 6 con mejor resultado, de ${G.length}.</p>` : ""}</section>`;
}
function crCuales(a, P){
  const k = CC.cuales, xs = P.filter(l => crTipo(l) === k).sort((x, y) => k === "abierta" ? leadT(x) - leadT(y) : leadT(y) - leadT(x));
  const ver = CC.cualesVer || CR_TRAMO;
  const vacio = { ganado: "Ninguna concretada en este periodo.", descartado: "Ninguna marcada como no concretada en este periodo.", abierta: "No queda ninguna abierta." }[k];
  return `<section class="cr-sec"><h3>Cuáles se concretaron y cuáles no</h3>
    <div class="seg cr-seg3" role="group" aria-label="Resultado">${CR_TIPOS.map(([t, n]) => `<button class="seg-b ${k === t ? "on" : ""}" data-crcuales="${t}" aria-pressed="${k === t}">${n}</button>`).join("")}</div>
    ${xs.length ? `<ul class="cr-lista">${xs.slice(0, ver).map(l => {
      const pr = leadProyecto(a, l), valor = k === "ganado" ? (pr && +pr.p.budget > 0 ? money(pr.p.budget) : "Sin valor") : k === "abierta" ? LEAD_ESTADOS[l.status].t : "";
      const dia = new Date(l.lead_created_at).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
      return `<li><button data-leadopen="${esc(l.id)}"><span><b>${esc(leadNombre(l))}</b><small>${esc([leadCiudad(l), "llegó el " + dia].filter(Boolean).join(" · "))}</small></span>${valor ? `<em>${esc(valor)}</em>` : ""}</button></li>`;
    }).join("")}</ul>${xs.length > ver ? `<button class="btn ghost sm" data-crmas>Ver más (quedan ${crN(xs.length - ver)})</button>` : ""}` : `<p class="cr-nota">${vacio}</p>`}
  </section>`;
}
/* Los mismos números de los gráficos, en tabla. */
function crTabla(M, conInv){
  return `<details class="cr-tabla" ${CC.tablaAbierta ? "open" : ""}><summary>Ver los números mes a mes</summary><div class="cr-scroll" tabindex="0" role="region" aria-label="Números mes a mes"><table>
    <thead><tr><th scope="col">Mes</th><th scope="col">Solicitudes</th><th scope="col">Contactadas</th><th scope="col">Cotizadas</th><th scope="col">Concretadas</th><th scope="col">% concretado</th><th scope="col">No concretadas</th><th scope="col">Abiertas</th><th scope="col">Valor ganado</th>${conInv ? `<th scope="col">Inversión</th><th scope="col">Costo por solicitud</th><th scope="col">ROAS</th>` : ""}</tr></thead>
    <tbody>${M.slice().reverse().map(m => `<tr><th scope="row">${esc(leadMesNombre(m.ym))}${m.enCurso ? " (en curso)" : ""}</th><td>${crN(m.n)}</td><td>${crN(m.contactadas)}</td><td>${crN(m.cotizadas)}</td><td>${crN(m.ganado)}</td><td>${crPct(m.ganado, m.n)}</td><td>${crN(m.descartado)}</td><td>${crN(m.abierta)}</td><td>${esc(money(m.valor))}</td>${
      conInv ? `<td>${m.inv ? esc(adMoney(m.inv.spend)) + (m.inv.parcial ? "*" : "") : "sin dato"}</td><td>${m.inv && m.inv.porSolicitud != null ? esc(adMoney(m.inv.porSolicitud)) : "—"}</td><td>${m.inv && m.inv.spend ? adDec(m.inv.roas, 1) + "×" : "—"}</td>` : ""}</tr>`).join("")}</tbody></table></div></details>`;
}

/* ---------- la pantalla ---------- */
function ccResumenHTML(a){
  const anuncios = CC.alcance !== "todas", adsListo = leadAnunciosPedir();
  const alcance = `<div class="cr-alcance" role="group" aria-label="Qué solicitudes contar">
      <button class="ld-chip ${anuncios ? "on" : ""}" data-cralcance="anuncios" aria-pressed="${anuncios}">De anuncios</button>
      <button class="ld-chip ${anuncios ? "" : "on"}" data-cralcance="todas" aria-pressed="${!anuncios}">Todas</button></div>`;
  const base = crBase();
  if(!base.length) return alcance + `<div class="ld-empty"><b>Todavía no hay solicitudes ${anuncios ? "de anuncios" : ""}.</b><span>Cuando lleguen, aquí verás qué meses funcionan mejor.</span></div>`;

  const r = leadRangoDias(), desde = r && r[0] || "0000-01-01", hasta = r && r[1] || "9999-12-31";
  const P = base.filter(l => { const d = crDia(l); return d >= desde && d <= hasta; }), c = crContar(P);
  const inv = crInversion(desde, hasta, P), valor = crValor(P, desde, hasta);
  const M = crMeses(base), rk = crRanking(M), conInv = M.some(m => m.inv);

  /* Comparar con el mes anterior solo si el elegido ya terminó. */
  const ym = CC.fecha.startsWith("m:") ? CC.fecha.slice(2) : "", act = M.find(m => m.ym === ym), ant = ym && M.find(m => m.ym === crSumarMes(ym, -1));
  const dif = k => { if(!act || !ant || act.enCurso) return ""; const d = act[k] - ant[k];
    return `<small>${d ? (d > 0 ? "▲ " : "▼ ") + crN(Math.abs(d)) + (d > 0 ? " más" : " menos") : "igual"} que en ${esc(leadMesNombre(ant.ym).split(" ")[0].toLowerCase())}</small>`; };
  const kpi = (t, v, d, cls) => `<div class="cr-kpi"><span>${cls ? `<i class="${cls}"></i>` : ""}${esc(t)}</span><b>${esc(v)}</b>${d || ""}</div>`;
  const sub = t => `<small>${esc(t)}</small>`, resp = leadRespuestaMedia(P);
  const titulo = CC.fecha ? (t => t ? t.charAt(0).toUpperCase() + t.slice(1) : "Fechas elegidas")(leadRangoTexto()) : "Todo el tiempo";

  const cifras = `<section class="cr-sec"><h3>${esc(titulo)}</h3><div class="cr-kpis">
      ${kpi("Solicitudes", crN(c.n), dif("n") || (resp ? sub("respondes en " + resp + " en promedio") : ""))}
      ${kpi("Concretadas", crN(c.ganado), sub(crPct(c.ganado, c.n) + " del total") + dif("ganado"), "ok")}
      ${kpi("Abiertas", crN(c.abierta), sub(crPct(c.abierta, c.n) + " del total"), "open")}
      ${kpi("No concretadas", crN(c.descartado), sub(crPct(c.descartado, c.n) + " del total"), "no")}
      ${kpi("Valor ganado", money(valor), sub("proyectos concretados"))}
      ${anuncios && (inv || conInv) ? kpi("Inversión en Meta", inv ? adMoney(inv.spend) : "Sin dato", inv && inv.parcial ? sub("desde el " + adFechaCorta(inv.desde)) : "")
        + kpi("Costo por solicitud", inv && inv.porSolicitud != null ? adMoney(inv.porSolicitud) : "—", inv && inv.porConcretada != null ? sub(adMoney(inv.porConcretada) + " por concretada") : "")
        + kpi("Retorno (ROAS)", inv && inv.spend ? adDec(inv.roas, 1) + "×" : "—", sub("valor ganado ÷ inversión")) : ""}
    </div></section>`;

  const dato = m => `${crN(m.ganado)} de ${crPlural(m.n, "solicitud", "solicitudes")} (${crPct(m.ganado, m.n)})`;
  const tarjeta = (t, m, cls) => `<button class="cr-mes ${cls}" data-crmes="${m.ym}" aria-pressed="${crElegido(m.ym)}"><span>${t}</span><b>${esc(leadMesNombre(m.ym))}</b><small>${rk.sinConcretar ? crPlural(m.n, "solicitud", "solicitudes") : "Concretadas: " + dato(m)}${m.inv && m.inv.porSolicitud != null ? " · " + esc(adMoney(m.inv.porSolicitud)) + " por solicitud" : ""}</small></button>`;
  const mejores = rk ? `<div class="cr-mejor">${tarjeta("Mejor mes", rk.mejor, "ok")}${rk.peor ? tarjeta("Mes más flojo", rk.peor, "no") : ""}</div>
    <p class="cr-nota">${rk.sinConcretar ? "Todavía no hay concretadas: se comparan por solicitudes recibidas." : "Se comparan por solicitudes concretadas; si empatan, por el porcentaje."} El mes en curso no cuenta como flojo.</p>` : "";

  const pila = m => CR_TIPOS.map(([k, , cls]) => [cls, m[k]]);
  const graficos = `<section class="cr-sec"><h3>Mes a mes</h3>${mejores}
    ${crFigura("Qué pasó con las solicitudes", "Toca un mes para verlo solo", crLeyenda() + crColumnas("sol", M, pila, crN, crDetalle, true), "alta")}
    <div class="cr-figs">
      ${crFigura("Concretadas", "", crColumnas("won", M, m => [["ok", m.ganado]], crN, m => dato(m) + " concretadas", true))}
      ${anuncios && conInv ? crFigura("Inversión en Meta", M.some(m => !m.inv) ? "Rayado: sin dato" : "", crColumnas("inv", M, m => m.inv && [["tinta", m.inv.spend]], v => adMoney(v, 0), m => adMoney(m.inv.spend) + (m.inv.parcial ? " desde el " + adFechaCorta(m.inv.desde) : "")))
        + crFigura("Costo por solicitud", "Más bajo es mejor", crColumnas("cpl", M, m => m.inv && m.inv.porSolicitud != null ? [["tinta", m.inv.porSolicitud]] : null, v => adMoney(v), m => adMoney(m.inv.porSolicitud))) : ""}
    </div>
    ${crTabla(M, anuncios && conInv)}</section>`;

  const pasos = [["Llegaron", c.n], ["Contactadas", c.contactadas], ["Cotizadas", c.cotizadas], ["Concretadas", c.ganado]];
  const embudo = c.n ? `<section class="cr-sec"><h3>De la solicitud al trabajo</h3><ol class="cr-embudo">${pasos.map(([t, n]) =>
    `<li><span>${t}</span><span class="cr-riel"><i style="width:${n ? Math.max(1.5, n / c.n * 100) : 0}%"></i></span><b>${crN(n)}</b><small>${crPct(n, c.n)}</small></li>`).join("")}</ol></section>` : "";

  const limite = Date.now() - CR_DIAS_VIEJA * 864e5, viejas = P.filter(l => crTipo(l) === "abierta" && leadT(l) < limite).length;
  const aviso = viejas ? `<div class="cr-aviso"><p><b>${crPlural(viejas, "solicitud sigue abierta", "solicitudes siguen abiertas")} hace más de ${CR_DIAS_VIEJA} días.</b> Márcalas como concretadas o no concretadas para que el resumen sea exacto.</p><button class="btn secondary sm" data-crviejas>Revisarlas</button></div>` : "";

  const grupo = f => { const m = new Map(); P.forEach(l => { const k = f(l); if(!k) return; if(!m.has(k)) m.set(k, []); m.get(k).push(l); }); return m; };
  const ciudades = new Map(); P.forEach(l => { const t = leadCiudad(l), k = deburr(t); if(!k) return; const x = ciudades.get(k) || { t, L: [] }; x.L.push(l); ciudades.set(k, x); });
  const porCiudad = new Map([...ciudades.values()].map(x => [x.t, x.L]));

  const notas = [
    "Cada solicitud cuenta en el mes en que llegó, aunque se concrete después.",
    anuncios && !adsListo ? "Cargando la inversión de Meta…" : "",
    anuncios && adsListo && !conInv ? "No hay datos de inversión de Meta: conecta la cuenta publicitaria en Anuncios para ver costos y retorno." : "",
    anuncios && conInv ? "Meta entrega la inversión desde el " + adFechaCorta(AD.daily[0].day) + " de " + AD.daily[0].day.slice(0, 4) + "; costos y ROAS se calculan desde ese día. La inversión es la de toda la cuenta publicitaria." : "",
    anuncios && conInv && adFx() !== 1 ? "ROAS con 1 " + adCur() + " = " + adNum(adFx()) + " " + (typeof ANIMA_CUR !== "undefined" ? ANIMA_CUR : "CLP") + "." : ""
  ].filter(Boolean);

  return `<div class="cr">${alcance}${cifras}${graficos}
    <div class="cr-dos"><div>${embudo}${aviso}</div>${crCuales(a, P)}</div>
    <div class="cr-dos">${crRanked("Por campaña", grupo(leadCampana), true)}${crRanked("Por ciudad", porCiudad)}</div>
    <div class="cr-notas">${notas.map(n => `<p>${esc(n)}</p>`).join("")}${anuncios && adsListo ? `<button class="ld-clear" data-go="anuncios">Ver el panel de Anuncios</button>` : ""}</div></div>`;
}

document.addEventListener("click", e => {
  const t = e.target; if(!t.closest || state.view !== "centro") return;
  const m = t.closest("[data-crmes]"); if(m){ CC.cualesVer = 0; leadElegirFecha(crElegido(m.dataset.crmes) ? "" : "m:" + m.dataset.crmes); return; }
  const al = t.closest("[data-cralcance]"); if(al){ CC.alcance = al.dataset.cralcance; CC.cualesVer = 0; leadVista(); return; }
  const cu = t.closest("[data-crcuales]"); if(cu){ CC.cuales = cu.dataset.crcuales; CC.cualesVer = 0; leadVista(); return; }
  if(t.closest("[data-crmas]")){ CC.cualesVer = (CC.cualesVer || CR_TRAMO) + 20; leadVista(); return; }
  if(t.closest("[data-crviejas]")){ CC.cuales = "abierta"; CC.cualesVer = 0; leadVista();
    const s = document.querySelector(".cr-seg3"); if(s) s.scrollIntoView({ block: "center" }); return; }
  /* La tabla abierta sobrevive a los redibujos. */
  const s = t.closest(".cr-tabla>summary"); if(s) CC.tablaAbierta = !s.parentElement.open;
});
/* El detalle de una columna: con el mouse encima o al llegar con el teclado. En el
   teléfono el toque elige el mes y las cifras de arriba muestran lo mismo. */
function crTip(e){
  const b = e.target.closest && e.target.closest(".cr-col"), fig = b && b.closest(".cr-fig");
  document.querySelectorAll(".cr-tip").forEach(x => { if(!fig || !fig.contains(x)) x.hidden = true; });
  if(!b || !fig || (e.type === "pointerover" ? e.pointerType !== "mouse" : !b.matches(":focus-visible"))) return;
  const tip = fig.querySelector(".cr-tip"); tip.textContent = b.dataset.tip; tip.hidden = false;
  const f = fig.getBoundingClientRect(), c = b.getBoundingClientRect(), w = tip.offsetWidth / 2;
  tip.style.left = Math.min(Math.max(c.left - f.left + c.width / 2, w), Math.max(w, f.width - w)) + "px";
  tip.style.top = (c.top - f.top - tip.offsetHeight - 4) + "px";
}
document.addEventListener("pointerover", crTip);
document.addEventListener("focusin", crTip);
