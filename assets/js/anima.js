/* ===========================================================
   ANIMA STUDIO — App logic
   Sistema vivo: Almas editables, módulos, LUMBRE,
   personalización y Cotizador. Local + nube (Supabase).
   =========================================================== */

const STORAGE = "anima_alpha_state_v2";

/* ---------- Estado ---------- */
let state = load();
function load(){
  try{ const s = JSON.parse(localStorage.getItem(STORAGE));
    if(s && s.almas && s.almas.length){
      /* Un Set guardado como JSON vuelve como {}: parece estar y no tiene .has(),
         y el Mundo se caía con "tuvo un tropiezo" hasta que la nube respondiera.
         Se descartan al cargar; loadFollows/loadPostSparks los rehacen. */
      ["following","followers","mySparkSet"].forEach(k=>{ if(s[k] && !(s[k] instanceof Set)) delete s[k]; });
      return s;
    } }catch(e){}
  return { almas: JSON.parse(JSON.stringify(SEED_ALMAS)), currentId:"guest", view:"hoy" };
}
function save(){ localStorage.setItem(STORAGE, JSON.stringify(state)); }
function reset(){ if(confirm("¿Restaurar ANIMA a las 10 Almas fundadoras? Se borrarán tus cambios locales.")){ localStorage.removeItem(STORAGE); location.reload(); } }

const me = () => state.almas.find(a => a.id === state.currentId) || state.almas[0];
const sum = arr => arr.reduce((t,x)=>t+x.a,0);
const esc = s => String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const MEDIA_URL_CACHE = new Map();
function mediaUrl(url){
  const key = String(url||"").trim();
  if(!key) return "";
  if(MEDIA_URL_CACHE.has(key)) return MEDIA_URL_CACHE.get(key);
  MEDIA_URL_CACHE.set(key, key);
  return key;
}

/* ---------- Avatar ---------- */
function initials(name){ return (name||"?").split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase(); }
function avatarHTML(a, cls=""){
  const url = mediaUrl(a && (a.photo || a.avatar_url));
  if(url) return `<span class="avatar ${cls}" style="background-image:url('${esc(url)}');background-size:cover;background-position:center"></span>`;
  return `<span class="avatar ${cls}" style="background:linear-gradient(145deg,${a.color},${shade(a.color,-22)})">${initials(a.name)}</span>`;
}
/* Avatar de una Alma de la comunidad (foto real si la tiene). Opcionalmente
   enlazable para visitar su Alma pública (data-pub). */
function cAvatar(au, cls, visitId){
  const url = mediaUrl(au && (au.photo || au.avatar_url));
  const link = visitId ? `data-pub="${visitId}" title="Visitar Alma"` : "";
  const klass = `avatar ${cls||"sm"} ${visitId?"pub-link":""}`;
  if(url) return `<span class="${klass}" ${link} style="background-image:url('${esc(url)}');background-size:cover;background-position:center"></span>`;
  const c=(au&&au.color)||"#888";
  return `<span class="${klass}" ${link} style="background:linear-gradient(145deg,${c},${shade(c,-22)})">${initials((au&&au.name)||"?")}</span>`;
}
function shade(hex,p){ hex=hex||"#111111"; const n=parseInt(hex.slice(1),16); let r=(n>>16)+p,g=(n>>8&255)+p,b=(n&255)+p;
  r=Math.max(0,Math.min(255,r));g=Math.max(0,Math.min(255,g));b=Math.max(0,Math.min(255,b));
  return "#"+(0x1000000+(r<<16)+(g<<8)+b).toString(16).slice(1); }

/* ===========================================================
   ESENCIA — la cuenta de lo que hace un Alma en ANIMA STUDIO
   -----------------------------------------------------------
   Aquí vivía el Camino del Alma: ocho niveles en pixel art, con
   bonificaciones y ventanas que se abrían al subir de rango. Se
   retiró. STUDIO es una herramienta de trabajo y lo que abre
   puertas es el plan contratado, no un nivel ganado.
   Queda la Esencia, y solo como lo que de verdad medía: cuánta
   actividad has registrado aquí. No otorga permisos ni bloquea
   nada. Los montos de cada hito los fija el Creador en la Consola
   (reward_config); estos son los de partida.
   =========================================================== */
const ESENCIA_WAYS = [
  ["○","Nacer en ANIMA","+200","al crear tu Alma"],
  ["✦","Completar tu Núcleo","+500","una sola vez"],
  ["✧","Subir tu primera obra","+200","luego +40 por obra"],
  ["▦","Crear tu primer Proyecto","+150","luego +60 por proyecto"],
  ["📜","Tu primera Huella en la Comunidad","+300","luego +150 por Huella"],
  ["🌱","Vincularte con otra Alma","+150","por cada Alma nueva"],
  ["🜂","Primer ingreso del día","+250","una vez al día"],
  ["✎","Memorias, hitos, tareas y documentos","+10 a +50","cada vez que registras"]
];
/* Lo que el Alma lleva hecho aquí, contado en piezas reales. `titulo` nombra la
   fila del detalle; `una`/`varias` arman la línea corta del Núcleo. */
function esenciaLedger(a){
  return [
    { n:(a.portfolio||[]).length,  titulo:"Obras en el portafolio", una:"obra",    varias:"obras" },
    { n:(a.projects||[]).length,   titulo:"Proyectos",              una:"proyecto",varias:"proyectos" },
    { n:(a.trajectory||[]).length, titulo:"Hitos de trayectoria",   una:"hito",    varias:"hitos" },
    { n:(a.memories||[]).length,   titulo:"Memorias",               una:"memoria", varias:"memorias" },
    { n:(a.tasks||[]).length,      titulo:"Tareas",                 una:"tarea",   varias:"tareas" },
    { n:(a.clients||[]).length,    titulo:"Vínculos",               una:"vínculo", varias:"vínculos" }
  ].filter(r=>r.n>0);
}
/* "3 obras · 1 proyecto" — el resumen de una línea. */
function esenciaResumen(led){ return led.map(r=>`${r.n} ${r.n===1?r.una:r.varias}`).join(" · "); }
function openEsencia(){
  const a=me(); const led=esenciaLedger(a); const regs=led.reduce((t,r)=>t+r.n,0);
  document.getElementById("esenciaBody").innerHTML=
    `<p class="muted" style="font-size:13px">La <b>Esencia</b> cuenta la actividad que registras dentro de ANIMA STUDIO: obras, proyectos, memorias, hitos y lo que compartes con la comunidad. No abre ni cierra ventanas —eso lo decide tu plan—: es la cuenta de lo que llevas hecho.</p>
     <div class="esencia-now"><span class="pixel-font" style="font-size:11px;color:#7b5920">${(a.xp||0).toLocaleString("es-CL")} Esencia</span><small class="muted">${regs?`${regs} registro${regs===1?"":"s"} en tu Alma`:"tu primera acción la enciende"}</small></div>
     ${led.length?`<div class="section-title" style="margin-top:6px"><h3 style="font-size:14px;margin:0">Lo que llevas registrado</h3></div>
     ${led.map(r=>`<div class="row"><div class="grow">${esc(r.titulo)}</div><b>${r.n}</b></div>`).join("")}`:""}
     <div class="section-title" style="margin-top:6px"><h3 style="font-size:14px;margin:0">Cuánto suma cada cosa</h3></div>
     ${ESENCIA_WAYS.map(([g,t,n,note])=>`<div class="row"><div style="width:30px;text-align:center;color:var(--gold-deep)">${g}</div><div class="grow"><b>${esc(t)}</b>${note?` <small class="muted">· ${esc(note)}</small>`:""}</div><b style="color:var(--gold-deep)">${esc(n)}</b></div>`).join("")}
     <p class="muted" style="font-size:11.5px;margin-top:12px">Cada hito se cuenta <b>una sola vez por Alma</b>, en cualquier dispositivo.</p>`;
  document.getElementById("esenciaModal").classList.add("open");
}
function closeEsencia(){ document.getElementById("esenciaModal").classList.remove("open"); }

/* ---------- Personalización (mostrar/ocultar) ---------- */

/* ---------- Personalización (mostrar/ocultar) ---------- */
const cfgKey = a => "anima_cfg_"+(a.almaId||a.id);
function getCfg(a){
  const def={ modules:{trayectoria:true,portafolio:true,proyectos:true,finanzas:true,clientes:true,cotizador:true,agenda:true,memoria:true,biblioteca:true},
              cards:{constelacion:true,kpis:true,esencia:true,graficos:true,hoy:true,memoria:true}, mapSize:"md", currency:"CLP" };
  try{ const c=JSON.parse(localStorage.getItem(cfgKey(a))); if(c){ return { modules:{...def.modules,...c.modules}, cards:{...def.cards,...c.cards}, mapSize:c.mapSize||def.mapSize, currency:c.currency||def.currency }; } }catch(e){}
  return def;
}
/* El Alma elige su moneda del Flujo de valores. Se guarda en su config (local
   + nube) y money() pasa a formatear con esa moneda en toda ANIMA. */
function setAlmaCurrency(code){ const a=me(); const c=getCfg(a); c.currency=code; setCfg(a,c); setAnimaCurrency(code); renderAll(); }
function curOptions(sel){ return Object.entries(CURRENCY_CATALOG).map(([k,c])=>`<option value="${k}" ${k===sel?'selected':''}>${k} · ${esc(c.name)}</option>`).join(""); }
/* Conversor (solo lectura): muestra los totales en otra moneda a la tasa que el
   Alma indique. No altera los montos guardados. */
function moneyIn(code,n){ const c=CURRENCY_CATALOG[code]||animaCur(); return c.sym+Number(n||0).toLocaleString(c.loc,{minimumFractionDigits:c.dec,maximumFractionDigits:c.dec}); }
function updateConvOut(){
  const curEl=document.getElementById("convCur"), rEl=document.getElementById("convRate"), out=document.getElementById("convOut");
  if(!out||!curEl) return;
  const a=me(), inc=sum(rootIncome(a)), exp=sum(a.finance.expense);
  const rate=parseFloat(String((rEl&&rEl.value)||"").replace(",",".")), code=curEl.value;
  if(!rate||rate<=0){ out.innerHTML='<span class="muted" style="font-size:12.5px">Escribe la tasa (1 '+ANIMA_CUR+' = ? '+esc(code)+') para ver tus totales convertidos.</span>'; return; }
  out.innerHTML='<div class="tl-stat" style="margin:8px 0 0">'+
    '<div><b class="num" style="color:var(--ok)">'+moneyIn(code,inc*rate)+'</b><span class="lbl">Abonos / pagos</span></div>'+
    '<div><b class="num" style="color:var(--danger)">'+moneyIn(code,exp*rate)+'</b><span class="lbl">Egresos</span></div>'+
    '<div><b class="num">'+moneyIn(code,(inc-exp)*rate)+'</b><span class="lbl">Ganancia</span></div></div>';
}
function setCfg(a,c){ localStorage.setItem(cfgKey(a), JSON.stringify(c)); if(a.live){ Cloud.savePrefs(a.almaId,c).catch(()=>{}); } }
function toggleCfg(path){ const a=me(); const c=getCfg(a); const [g,k]=path.split(":"); c[g][k]=(c[g][k]===false); setCfg(a,c); renderAll(); }

/* ---------- Navegación (3 capas: secciones › reinos › módulos) ---------- */
const CREATOR_EMAIL = "sarkgraff@gmail.com";
let isCreator = false;   // se activa en refreshAuth si la sesión es del Creador

/* ===========================================================
   PLANES Y ROLES (Fase 4) — los umbrales cobran vida
   -----------------------------------------------------------
   PLAN  = qué partes de ANIMA ve un Alma (umbral contratado).
   ROL   = qué puede HACER dentro de su Clan/Santuario.
   El Creador (correo) está por encima de todo: ve y edita todo,
   y solo él ve Consola + Personalizar. Ninguna otra Alma las ve. */
const PLAN_TIERS = [["ALMA","◆ Alma"],["CLAN","❂ Clan"],["SANTUARIO","🜁 Santuario"]];
/* Los tres planes de STUDIO. El nombre interno es el de siempre —Alma, Clan,
   Santuario— y el comercial es el que publica planes.html: Starter, Pro y Max.
   Los cupos son los del plan contratado, no un adorno: si aquí dicen otra cosa
   que la página, alguien va a reclamar con razón. */
const PLAN_META = {
  ALMA:      { ico:"◆", t:"Alma",      sub:"Starter · 1 persona",     nivel:1 },
  CLAN:      { ico:"❂", t:"Clan",      sub:"Pro · hasta 3",           nivel:2 },
  SANTUARIO: { ico:"🜁", t:"Santuario", sub:"Max · hasta 10",          nivel:3 }
};
const PLAN_ORDER = ["ALMA","CLAN","SANTUARIO"];
/* Vistas que cada plan DESBLOQUEA por encima del espacio individual.
   El espacio individual (esencia + taller) y la Comunidad/constelación
   los tienen TODOS los planes — ANIMA es una comunidad de Almas.
   Clan y Santuario añaden herramientas de equipo y el panel de la organización. */
const SANT_VIEWS = ["santuario","sant_almas","sant_tareas","sant_proyectos","sant_cal","sant_informes","sant_plan"];
const PLAN_UNLOCKS = {
  ALMA:      [],
  CLAN:      ["clanpanel","equipo","calendario","proyectos_clan","recordatorios"],
  SANTUARIO: ["clanpanel","equipo","calendario","proyectos_clan","recordatorios"].concat(SANT_VIEWS)
};
const GATED_VIEWS = ["clanpanel","equipo","calendario","proyectos_clan","recordatorios"].concat(SANT_VIEWS); // requieren plan (Comunidad NO se restringe)
/* Roles del Clan (definición ANIMA): Admin · Líder · Alma. Las Almas heredadas
   con MIEMBRO/COLABORADOR se tratan como ALMA. */
const ROLES = [["ADMIN","Admin"],["LIDER","Líder"],["ALMA","Alma"]];
const ROLE_RANK = { ALMA:2, MIEMBRO:2, COLABORADOR:2, LIDER:3, ADMIN:4, CREADOR:5 };
function roleRank(r){ return ROLE_RANK[r]||2; }
function normRole(r){ return (r==="ADMIN"||r==="LIDER")?r:"ALMA"; }   // MIEMBRO/COLABORADOR/null → ALMA
const ROLE_DESC = { ADMIN:"Representa al Clan · control total", LIDER:"Gestiona tareas, Almas, calendario y proyectos", ALMA:"Crea y participa en el Clan" };

function almaPlan(a){ return (a && PLAN_META[a.plan]) ? a.plan : "ALMA"; }
function almaRole(a){ if(isCreator && a===me()) return "CREADOR"; return normRole(a && a.team_role); }
/* Plan efectivo de la sesión: el Creador ve todo (SANTUARIO) salvo que
   esté previsualizando con "Ver como". El resto, su plan real. */
function effectivePlan(){
  if(state.viewAs) return state.viewAs;
  if(isCreator) return "SANTUARIO";
  return almaPlan(me());
}
function planAllows(view){
  if(!GATED_VIEWS.includes(view)) return true;            // espacio individual: todos
  return PLAN_UNLOCKS[effectivePlan()].includes(view);
}

/* ===========================================================
   QUÉ VE UN ALMA (Alpha 2026 · sin niveles)
   -----------------------------------------------------------
   Antes cada ventana pedía un nivel mínimo y el menú crecía al
   subir por el Camino del Alma. Retirado el camino, el menú está
   entero desde el primer día: lo único que reserva ventanas es el
   plan (ver planAllows) y, dentro del Clan, el rol.
   =========================================================== */
/* Fundar un Clan pide Pro o Max (migración 0141: la base lo exige y no sube
   el plan). El Starter ve «Mejorar plan» en vez de «Fundar». */
function canFound(){ return (isCreator && !state.viewAs) || (!!me().live && almaPlan(me())!=="ALMA"); }
const PLAN_ANCLA = { CLAN:"planes.html#studio-pro", SANTUARIO:"planes.html#studio-max" };
/* ¿La sesión puede gestionar el equipo? (Líder, Admin o Creador) */
function canLead(){
  if(isCreator && !state.viewAs) return true;
  const r=almaRole(me());
  return r==="LIDER" || r==="ADMIN" || r==="CREADOR";
}
/* ¿La sesión puede CREAR/EDITAR contenido del Clan? (Colaborador o superior) */
function canCollaborate(){ if(isCreator && !state.viewAs) return true; return roleRank(almaRole(me()))>=ROLE_RANK.COLABORADOR; }
/* ¿La sesión coordina el Santuario? (Admin o Creador) */
function canAdminSantuario(){ if(isCreator && !state.viewAs) return true; return almaRole(me())==="ADMIN"; }

/* ===========================================================
   MENÚ DEFINITIVO (Prompt Maestro Final)
   -----------------------------------------------------------
   Solo existen 5 entradas: MI ALMA · TALLER · CLAN · MUNDO · MI PLAN.
   Todo lo demás vive DENTRO. Esto es un reordenamiento visual:
   ninguna vista, dato, plan ni política cambia — solo cómo se agrupan.
   =========================================================== */
/* ===========================================================
   MENÚ (versión 2027): moradas con submenús.
   -----------------------------------------------------------
   El Taller es la matriz del trabajo: abre en su Pulso y ordena todo
   en cuatro submenús (Pulso · Vínculos · Obra · Difusión). Mi Alma
   guarda la identidad. Clan y Santuario aparecen solo con su plan.
   Cada submenú es una fila de pestañas dentro de la pantalla.
   =========================================================== */
const MORADAS = [
  { key:"taller", ico:"₵", ic:"taller", t:"Taller", grupos:[
    { key:"pulso",    t:"Pulso",    ico:"✦", ic:"nucleo",  kids:[
      {v:"hoy",        ico:"✦",ic:"nucleo",t:"Pulso"},
      {v:"taller",     ico:"₵",ic:"taller",t:"Resumen"},
      {v:"finanzas",   ico:"🌱",ic:"raiz",t:"Raíz"} ]},
    { key:"vinculos", t:"Vínculos", ico:"✉", ic:"enlace",  kids:[
      {v:"centro",     ico:"✉",ic:"enlace",t:"Centro de clientes"},
      {v:"clientes",   ico:"☺",ic:"constelacion",t:"Vínculos"} ]},
    { key:"obra",     t:"Obra",     ico:"◷", ic:"proceso", kids:[
      {v:"proyectos",  ico:"◷",ic:"proceso",t:"Proyectos"},
      {v:"tareas",     ico:"✓",ic:"obra",t:"Tareas"},
      {v:"cotizador",  ico:"₵",ic:"documento",t:"Cotizador"},
      {v:"agenda",     ico:"☰",ic:"agenda",t:"Calendario"} ]},
    { key:"difusion", t:"Difusión", ico:"◎", ic:"grafico", kids:[
      {v:"anuncios",   ico:"◎",ic:"grafico",t:"Anuncios"},
      {v:"tiktok",     ico:"♪",ic:"campana",t:"TikTok"},
      {v:"marketing",  ico:"⚙",ic:"proceso",t:"Marketing Machine"},
      {v:"tienda",     ico:"▤",ic:"panel",t:"Tienda web"} ]}
  ]},
  { key:"mialma", ico:"◆", ic:"alma", t:"Mi Alma", grupos:[
    { key:"alma", t:"Mi Alma", ico:"◆", ic:"alma", kids:[
      {v:"mialma",     ico:"◆",ic:"alma",t:"Identidad"},
      {v:"portafolio", ico:"▦",ic:"huellas",t:"Portafolio"},
      {v:"trayectoria",ico:"⤴",ic:"ruta",t:"Trayectoria"},
      {v:"miplan",     ico:"❖",ic:"forma",t:"Forma"} ]}
  ]},
  { key:"clan", ico:"❂", ic:"constelacion", t:"Clan", plan:"clanpanel", grupos:[
    { key:"clan", t:"Clan", ico:"❂", ic:"constelacion", kids:[
      {v:"clanpanel",     ico:"⬡",ic:"panel",t:"Panel"},
      {v:"equipo",        ico:"▦",ic:"obra",t:"Plan de trabajo"},
      {v:"calendario",    ico:"☷",ic:"agenda",t:"Calendario"},
      {v:"proyectos_clan",ico:"◷",ic:"proceso",t:"Proyectos"},
      {v:"recordatorios", ico:"⏰",ic:"susurro",t:"Recordatorios"} ]}
  ]},
  { key:"santuario", ico:"🜁", ic:"santuario", t:"Santuario", plan:"santuario", grupos:[
    { key:"santuario", t:"Santuario", ico:"🜁", ic:"santuario", kids:null }   // sus pestañas dependen de si ya tiene uno
  ]}
];
const GRUPOS = {}, VIEW_SECTION = {}, VIEW_MORADA = {};
MORADAS.forEach(m=>m.grupos.forEach(g=>{ g.morada=m.key; GRUPOS[g.key]=g; (g.kids||[]).forEach(c=>{ VIEW_SECTION[c.v]=g.key; VIEW_MORADA[c.v]=m.key; }); }));
SANT_VIEWS.forEach(v=>{ VIEW_SECTION[v]="santuario"; VIEW_MORADA[v]="santuario"; });
/* El Centro de clientes lleva el contador de solicitudes nuevas (centro-clientes.js). */
function navBadge(v){ if(v==="centro" && typeof leadsBadge==="function") return leadsBadge(); if(v==="hoy" && typeof hoyBadge==="function") return hoyBadge(); return ""; }
/* data-sec: el pigmento del submenú (firma.css). Consola y Personalizar llevan el del Creador. */
function navSec(v){ return VIEW_SECTION[v] || ((v==="consola"||v==="config")?"creador":""); }
function navItem(n, sub){ return `<div class="nav-item ${sub?'sub':''} ${state.view===n.v?'active':''}" data-view="${n.v}" data-sec="${navSec(n.v)}"><span class="ico">${ANIMA_ICON(n.ic, n.ico)}</span>${n.t}${navBadge(n.v)}</div>`; }
/* ¿A qué submenú (sección) y a qué morada pertenece una vista? */
function sectionOfView(v){ return VIEW_SECTION[v] || null; }
function moradaOfView(v){ return VIEW_MORADA[v] || null; }
const SECTION_DEFAULT={pulso:"hoy",vinculos:"centro",obra:"proyectos",difusion:"anuncios",alma:"mialma",clan:"clanpanel",santuario:"santuario"};
/* Portada de cada submenú: su primera pestaña visible (Personalizar puede ocultar alguna). */
function sectionDefault(key){ const k=moradaKids(key); return (k[0]&&k[0].v) || SECTION_DEFAULT[key]; }
/* Moradas visibles para esta sesión, en orden. */
function moradasVisibles(){ return MORADAS.filter(m=>!m.plan || planAllows(m.plan)); }
/* Submenús visibles, en orden (los usa el buscador). */
function navSections(){ const out=[]; moradasVisibles().forEach(m=>m.grupos.forEach(g=>out.push(g.key))); return out; }
function navMeta(key){ return GRUPOS[key]; }
/* Número junto a un submenú: solicitudes nuevas en Vínculos, urgentes en Pulso. */
function sectionBadge(key){
  if(key==="vinculos") return navBadge("centro");
  if(key==="pulso") return navBadge("hoy");
  return "";
}
/* Moradas desplegables: arrancan abiertas y recuerdan si el Alma las cierra. */
function reinoOpen(key){ if(!state.navOpen) state.navOpen={}; return state.navOpen[key]!==false; }
function toggleReino(key){ if(!state.navOpen) state.navOpen={}; state.navOpen[key]=!reinoOpen(key); save(); renderNav(); }
function navMorada(m){
  const grupos=m.grupos.map(g=>({ g, kids:moradaKids(g.key) })).filter(x=>x.kids.length);
  if(!grupos.length) return "";
  const activa=moradaOfView(state.view)===m.key, open=reinoOpen(m.key)||activa;
  const dentro=grupos.map(({g,kids})=>(grupos.length>1?`<div class="nav-sublabel" data-sec="${g.key}"><span>${ANIMA_ICON(g.ic,g.ico)}</span>${esc(g.t)}${sectionBadge(g.key)&&!open?sectionBadge(g.key):""}</div>`:"")+kids.map(c=>navItem(c,true)).join("")).join("");
  return `<div class="nav-group ${open?'open':''} ${activa?'has-active':''}" data-reino="${m.key}" data-sec="${grupos.length>1?m.key:grupos[0].g.key}" role="button" tabindex="0" aria-expanded="${open}">
      <span class="ico">${ANIMA_ICON(m.ic, m.ico)}</span><span class="rt">${m.t}</span><span class="caret">⌄</span></div>`
    + `<div class="nav-sub ${open?'open':''}"><div class="nav-sub-inner">${dentro}</div></div>`;
}
function renderNav(){
  let h = `<button type="button" class="nav-search" data-buscar title="Buscar (Ctrl+K)"><span class="ico">${ANIMA_ICON("vista","⌕")}</span>Buscar<kbd>Ctrl K</kbd></button>`;
  h += moradasVisibles().map(navMorada).join("");
  // El bloque Creador se oculta mientras se previsualiza un plan (vista fiel).
  if(isCreator && !state.viewAs){
    h+=`<div class="nav-label">Creador</div>`
      +navItem({v:"consola",ico:"⬡",ic:"panel",t:"Consola"})
      +navItem({v:"config",ico:"⚙",ic:"config",t:"Personalizar"});
  }
  document.getElementById("nav").innerHTML=h;
  renderBottomNav();
}
/* ===========================================================
   BARRA INFERIOR (móvil): los submenús del Taller y Mi Alma.
   Clan y Santuario viven en el menú de tu Alma (arriba) y en el buscador.
   =========================================================== */
const BOTNAV = ["pulso","vinculos","obra","difusion","alma"];
function renderBottomNav(){
  const bn=document.getElementById("botnav"); if(!bn) return;
  const cur=sectionOfView(state.view);
  bn.innerHTML=BOTNAV.map(k=>{ const m=navMeta(k);
    return `<button type="button" class="botnav-item ${cur===k?'on':''}" data-view="${sectionDefault(k)}" data-sec="${k}"><span class="bi">${ANIMA_ICON(m.ic,m.ico)}</span><span class="bl">${esc(m.t)}</span>${sectionBadge(k)?'<span class="pronto-dot" aria-hidden="true"></span>':''}</button>`;
  }).join("");
}
/* Aviso sereno (no intrusivo) — mensajes del mundo, nunca "+XP". */
function animaToast(msg){
  let t=document.getElementById("animaToast");
  if(!t){ t=document.createElement("div"); t.id="animaToast"; t.className="anima-toast"; document.body.appendChild(t); }
  t.textContent=msg; t.classList.add("show");
  clearTimeout(animaToast._t); animaToast._t=setTimeout(function(){ t.classList.remove("show"); }, 4400);
}

/* ---------- Sidebar identidad ---------- */
function renderWho(){
  const a=me(); const oficio=a.discipline||a.role||"";
  document.getElementById("who").innerHTML = `${avatarHTML(a)}<div class="meta"><b>${esc(a.name)}</b><small>${esc([oficio,a.city].filter(Boolean).join(" · "))}</small></div>`;
}

/* ---------- Topbar ---------- */
const TITLES = {
  hoy:["Pulso del Taller","El latido de tu trabajo: lo que pide atención, el flujo de tus obras y los rituales que trabajan solos."],
  mialma:["Mi Alma","Tu espacio privado: identidad, actividad y pulso de hoy."],
  trayectoria:["Trayectoria","La historia de tu Alma, hito a hito."],
  portafolio:["Portafolio","Las obras que te representan."],
  taller:["Taller","Proyectos, vínculos, dinero y agenda de un vistazo."],
  anuncios:["Anuncios","Cada anuncio de Meta, de la inversión al trabajo ganado."],
  marketing:["Marketing Machine","El ciclo diario: investigar, producir, subir, calificar y escalar anuncios."],
  tiktok:["TikTok","Tus anuncios de TikTok: inversión, video, comentarios y formularios, hasta el trabajo ganado."],
  tienda:["Tienda web","Tu tienda en vivo (sarkpew1.com/tienda): pedidos, pagos de Mercado Pago, stock y clientes, con control de despacho y stock."],
  centro:["Centro de clientes","Las solicitudes de tus anuncios llegan aquí: léelas, confírmalas y conversa por WhatsApp."],
  proyectos:["Proyectos","Lo que está vivo ahora mismo."],
  tareas:["Tareas","Lo que hay que hacer, por prioridad."],
  finanzas:["Raíz","Abonos, pagos realizados, egresos y ganancia — privado. El sustento del Alma."],
  clientes:["Vínculos","Tu cartera de vínculos y contactos."],
  cotizador:["Centro documental","Cotizaciones, propuestas y documentos profesionales · exporta en PDF."],
  agenda:["Calendario","Citas, entregas, recordatorios y tu iPhone o Google en un solo lugar."],
  memoria:["Memorias","Ideas, frases y referencias que no quieres perder."],
  biblioteca:["Biblioteca","Tus documentos y archivos."],
  cronologia:["Cronología","Porque ANIMA recordará. La historia viva de tu Alma."],
  insignias:["Insignias","No se anuncian. Se descubren."],
  estadisticas:["Estadísticas","La huella de tu Alma, en números."],
  visibilidad:["Visibilidad","Tú decides qué ve el mundo de tu Alma."],
  consejo:["Consejo de Almas","Las primeras Almas escriben la historia de ANIMA."],
  sant_plan:["Planificación del Santuario","Coordina a toda la organización."],
  sant_almas:["Almas del Santuario","Suma, organiza y asigna roles a gran escala."],
  sant_tareas:["Tareas del Santuario","Designa tareas a las Almas de la organización."],
  sant_proyectos:["Proyectos del Santuario","Encargos colectivos de la organización."],
  sant_cal:["Calendario del Santuario","Eventos y entregas, sincronizados."],
  sant_informes:["Informes","Informes de actividad de cada Alma."],
  config:["Personalizar","Tú decides qué muestra tu Alma."],
  consola:["Consola del Creador","Planes, roles, Esencia y clan · vista omnipresente."],
  miplan:["Mi Plan","Elige tu umbral y desbloquea sus funciones."],
  clanpanel:["Panel del Clan","Miembros, roles y códigos de invitación."],
  equipo:["Plan de trabajo","Tablero del Clan: tareas y responsables."],
  calendario:["Calendario","Eventos y turnos sincronizados del Clan."],
  proyectos_clan:["Proyectos del Clan","Encargos compartidos y su avance."],
  recordatorios:["Recordatorios","Lo que el Clan no puede olvidar."],
  mundo:["Mundo","La constelación de Almas y el Árbol vivo."],
  comunidad:["Mundo","La constelación de Almas, el Árbol vivo y los Ecos del mundo."],
  world_wandering_traces:["Huellas Errantes","Obras del mundo, una a la vez."],
  cronica:["Crónica de ANIMA","Lo que vamos integrando y mejorando — para que tu Alma esté al tanto."],
  santuario:["Santuario","La organización completa de ANIMA."]
};
function renderTop(){ const [t,s]=TITLES[state.view]||["ANIMA",""]; document.getElementById("topTitle").innerHTML=`<h1>${t}</h1><div class="sub">${s}</div>`; renderDiscreetBtn(); if(typeof avPintarBoton==="function") avPintarBoton(); }
/* Ocultar montos — vive arriba, a mano en todas las pantallas (antes estaba
   solo en la cabecera de Mi Alma, con un mono 🙈 por icono). El icono dice lo
   que hace el botón: ojo tachado para ocultar, ojo abierto para volver a ver. */
function renderDiscreetBtn(){
  const b=document.getElementById("discreetBtn"); if(!b) return;
  b.hidden=!me().live;
  const on=!!ANIMA_DISCREET, lbl=on?"Mostrar montos":"Ocultar montos";
  b.innerHTML=`${ANIMA_ICON(on?"vista":"oculto","")}<span class="tb-lbl">${lbl}</span>`;
  b.title=on?"Los montos están ocultos. Toca para mostrarlos":"Ocultar montos (privacidad)";
  b.setAttribute("aria-label",lbl); b.setAttribute("aria-pressed",on?"true":"false");
  b.classList.toggle("on",on);
}
function toggleDiscreet(){
  ANIMA_DISCREET=!ANIMA_DISCREET;
  try{ localStorage.setItem("anima_discreet",ANIMA_DISCREET?"1":"0"); }catch(e){}
  renderAll();
  animaToast(ANIMA_DISCREET?"Montos ocultos en pantalla.":"Montos visibles de nuevo.");
}

function postDate(iso){ if(!iso) return ""; const d=new Date(iso); if(isNaN(d)) return ""; const days=(Date.now()-d.getTime())/86400000;
  return days<7 ? timeAgo(iso) : d.toLocaleDateString("es-CL",{day:"numeric",month:"short",year:"numeric"}); }
function timeAgo(iso){ if(!iso) return ""; const d=(Date.now()-new Date(iso).getTime())/1000;
  if(isNaN(d)) return ""; if(d<60) return "ahora"; if(d<3600) return Math.floor(d/60)+" min"; if(d<86400) return Math.floor(d/3600)+" h"; return Math.floor(d/86400)+" d"; }
const deburr=s=>(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[\u{1F1E6}-\u{1F1FF}]/gu,"").replace(/[.\-]/g," ").replace(/\s+/g," ").trim().toLowerCase();
/* Normaliza el pa\u00eds de un Alma a una forma can\u00f3nica (nombre + bandera) para que
   el conteo y el mapa agrupen bien las variantes ("EE.UU.", "USA", "United States"). */
const COUNTRY_CANON=[
  {key:"chile",name:"Chile",flag:"\ud83c\udde8\ud83c\uddf1",aliases:["chile"]},
  {key:"argentina",name:"Argentina",flag:"\ud83c\udde6\ud83c\uddf7",aliases:["argentina"]},
  {key:"mexico",name:"M\u00e9xico",flag:"\ud83c\uddf2\ud83c\uddfd",aliases:["mexico"]},
  {key:"colombia",name:"Colombia",flag:"\ud83c\udde8\ud83c\uddf4",aliases:["colombia"]},
  {key:"peru",name:"Per\u00fa",flag:"\ud83c\uddf5\ud83c\uddea",aliases:["peru"]},
  {key:"espana",name:"Espa\u00f1a",flag:"\ud83c\uddea\ud83c\uddf8",aliases:["espana","spain"]},
  {key:"usa",name:"Estados Unidos",flag:"\ud83c\uddfa\ud83c\uddf8",aliases:["usa","us","ee uu","eeuu","ee uu ","estados unidos","estados unidos de america","united states","united states of america"]},
  {key:"brasil",name:"Brasil",flag:"\ud83c\udde7\ud83c\uddf7",aliases:["brasil","brazil"]},
  {key:"ecuador",name:"Ecuador",flag:"\ud83c\uddea\ud83c\udde8",aliases:["ecuador"]},
  {key:"uruguay",name:"Uruguay",flag:"\ud83c\uddfa\ud83c\uddfe",aliases:["uruguay"]},
  {key:"venezuela",name:"Venezuela",flag:"\ud83c\uddfb\ud83c\uddea",aliases:["venezuela"]},
  {key:"bolivia",name:"Bolivia",flag:"\ud83c\udde7\ud83c\uddf4",aliases:["bolivia"]},
  {key:"paraguay",name:"Paraguay",flag:"\ud83c\uddf5\ud83c\uddfe",aliases:["paraguay"]},
  {key:"guatemala",name:"Guatemala",flag:"\ud83c\uddec\ud83c\uddf9",aliases:["guatemala"]},
  {key:"costa rica",name:"Costa Rica",flag:"\ud83c\udde8\ud83c\uddf7",aliases:["costa rica"]},
  {key:"panama",name:"Panam\u00e1",flag:"\ud83c\uddf5\ud83c\udde6",aliases:["panama"]},
  {key:"republica dominicana",name:"Rep. Dominicana",flag:"\ud83c\udde9\ud83c\uddf4",aliases:["republica dominicana","dominican republic"]},
  {key:"puerto rico",name:"Puerto Rico",flag:"\ud83c\uddf5\ud83c\uddf7",aliases:["puerto rico"]},
  {key:"francia",name:"Francia",flag:"\ud83c\uddeb\ud83c\uddf7",aliases:["francia","france"]},
  {key:"alemania",name:"Alemania",flag:"\ud83c\udde9\ud83c\uddea",aliases:["alemania","germany"]},
  {key:"italia",name:"Italia",flag:"\ud83c\uddee\ud83c\uddf9",aliases:["italia","italy"]},
  {key:"reino unido",name:"Reino Unido",flag:"\ud83c\uddec\ud83c\udde7",aliases:["reino unido","united kingdom","uk"]},
  {key:"canada",name:"Canad\u00e1",flag:"\ud83c\udde8\ud83c\udde6",aliases:["canada"]},
  {key:"portugal",name:"Portugal",flag:"\ud83c\uddf5\ud83c\uddf9",aliases:["portugal"]}
];
function canonCountry(raw){
  const d=deburr(raw); if(!d) return null;
  for(const c of COUNTRY_CANON){ if(c.aliases.indexOf(d)>-1) return c; }
  return { key:d, name:String(raw).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[\u{1F1E6}-\u{1F1FF}]/gu,"").trim()||String(raw).trim(), flag:"\ud83c\udf0d" };
}
function countryLabel(raw){ const c=canonCountry(raw); return c?`${c.flag} ${c.name}`:""; }
function setMapSize(s){ const a=me(); const c=getCfg(a); c.mapSize=s; setCfg(a,c); renderAll(); }

/* ---------- Acciones de ítem (editar/eliminar) ---------- */
function acts(kind,i){ return `<span class="acts"><button class="ia" data-edit="${kind}:${i}" title="Editar">✎</button><button class="ia danger" data-del="${kind}:${i}" title="Eliminar">✕</button></span>`; }

/* ===========================================================
   VISTAS
   =========================================================== */
/* Submenú de la morada como PESTAÑAS dentro del dashboard.
   Al entrar a una morada ves sus sub-secciones en pestañas (no solo en la
   barra). Navegan con go() (data-view). */
/* Sub-pestañas de una morada (con icono), filtradas por plan/módulos. */
function moradaKids(sec){
  const cfg=getCfg(me()); let kids=[];
  if(sec==="santuario"){
    kids.push({v:"santuario",t:"Fogón",ico:"🜁",ic:"santuario"});
    if(me().santuario){ kids.push({v:"sant_almas",t:"Almas",ico:"☺",ic:"constelacion"},{v:"sant_tareas",t:"Tareas",ico:"▦",ic:"obra"},{v:"sant_proyectos",t:"Proyectos",ico:"◷",ic:"proceso"},{v:"sant_cal",t:"Calendario",ico:"☷",ic:"agenda"},{v:"sant_informes",t:"Informes",ico:"📄",ic:"documento"}); }
  } else if(GRUPOS[sec]) kids=GRUPOS[sec].kids.slice();
  return kids.filter(c=>planAllows(c.v) && cfg.modules[c.v]!==false);
}
/* Rótulo de la fila de pestañas: la morada y su submenú ("Taller · Obra"). */
const MORADA_LABEL={pulso:"Taller · Pulso",vinculos:"Taller · Vínculos",obra:"Taller · Obra",difusion:"Taller · Difusión",alma:"Mi Alma",clan:"Clan",santuario:"Santuario"};
function moradaTabs(view){
  const sec=sectionOfView(view); if(!sec) return "";
  const kids=moradaKids(sec);
  if(kids.length<2) return "";
  const label=MORADA_LABEL[sec]||"";
  /* Una sola fila de pestañas para escritorio y móvil. En el teléfono se
     desliza con el dedo y se ven todas a la vez: antes había un paso a paso
     ‹ 1/10 › que obligaba a tocar nueve veces para llegar a la última. */
  return `<nav class="morada-tabs" aria-label="${esc(label)}" data-sec="${sec}"><span class="morada-tabs-label">${esc(label)}</span><div class="morada-tabs-row">`+
    kids.map(c=>`<button type="button" class="morada-tab ${state.view===c.v?'on':''}" data-view="${c.v}"${state.view===c.v?' aria-current="page"':''}><span class="mt-ico">${ANIMA_ICON(c.ic,c.ico||"◆")}</span>${esc(c.t)}${navBadge(c.v)}</button>`).join("")+
    `<span class="mt-trazo" aria-hidden="true"></span></div></nav>`;
}
/* Deja la pestaña activa a la vista, centrada en su fila. Se mueve la fila y no
   la página: scrollIntoView también desplazaba la ventana hacia arriba. */
/* El trazo: una sola marca de pigmento bajo la pestaña elegida (en el teléfono,
   la ficha de tinta). Recuerda dónde estaba: al cambiar de pestaña dentro del
   mismo submenú se ve viajar hasta la nueva en vez de aparecer. En un redibujo
   silencioso se queda quieta en su lugar. */
function colocarTrazo(animar){
  const nav=document.querySelector("#view .morada-tabs"), row=nav&&nav.querySelector(".morada-tabs-row"),
        tr=row&&row.querySelector(".mt-trazo"), on=row&&row.querySelector(".morada-tab.on");
  if(!tr||!on){ colocarTrazo._ant=null; return; }
  const sec=nav.getAttribute("data-sec"), ant=colocarTrazo._ant;
  const fin={sec, l:on.offsetLeft, w:on.offsetWidth, t:on.offsetTop, h:on.offsetHeight};
  const pon=p=>{ tr.style.setProperty("--tl",p.l+"px"); tr.style.setProperty("--tw",p.w+"px"); tr.style.setProperty("--tt",p.t+"px"); tr.style.setProperty("--th",p.h+"px"); };
  row.classList.add("con-trazo");
  if(animar && ant && ant.sec===sec && (ant.l!==fin.l || ant.w!==fin.w)){
    pon(ant); void tr.offsetWidth; tr.classList.add("va"); pon(fin);
  } else {
    pon(fin); if(animar) tr.classList.add("brota");
  }
  colocarTrazo._ant=fin;
}
try{
  let rz=null;
  window.addEventListener("resize",()=>{ clearTimeout(rz); rz=setTimeout(()=>{ colocarTrazo._ant=null; colocarTrazo(false); },120); },{passive:true});
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>colocarTrazo(false));
}catch(e){}
/* El pigmento del lugar donde estás tiñe la app entera (fondo, barra superior). */
function marcarPigmento(){
  const s=navSec(state.view)||"pulso";
  if(document.documentElement.getAttribute("data-sec")!==s) document.documentElement.setAttribute("data-sec", s);
}
function centerActiveTab(){
  const row=document.querySelector(".morada-tabs-row"), on=row&&row.querySelector(".morada-tab.on");
  if(!row||!on||row.scrollWidth<=row.clientWidth) return;
  row.scrollLeft=Math.max(0, on.offsetLeft-(row.clientWidth-on.offsetWidth)/2);
}
/* Transición suave: el cuerpo "abre los ojos" solo cuando cambias de pantalla.
   Filtrar, buscar o marcar algo dentro de la misma pantalla redibuja sin
   animar: antes cada toque hacía parpadear la vista entera. */
function animaWrap(html, animate){ return `<div class="${animate===false?'anima-page':'anima-page anima-page-transition'}">${html}</div>`; }
function screenKey(){ return [state.view, state.projOpen, state.vinOpen, state.almaTab, state.cotMode, state.pfEdit].join("|"); }
/* Los paneles de negocio (Anuncios, TikTok, Marketing Machine, Tienda web,
   Calendario y Panorama) son ~330 KB que casi nunca se usan en el primer
   segundo. Se cargan después de mostrar la pantalla, en orden y una sola vez;
   si se abre una de esas pantallas antes, se pide la carga en ese momento. */
const NEGOCIO_JS = ["assets/js/anuncios.js?v=v2-1","assets/js/marketing-machine.js?v=v2-1","assets/js/tiktok.js?v=v2-1",
  "assets/js/tienda-propia.js?v=v2-3","assets/js/tienda-visitas.js?v=v2-1","assets/js/calendario.js?v=v2-1","assets/js/dashboard.js?v=v2-3"];
const NEGOCIO_VIEWS = ["taller","centro","anuncios","marketing","tiktok","tienda","agenda"];
let _negocio=null;
function negocioListo(){ return typeof vTaller==="function" && typeof vMiTienda==="function"; }
function cargarNegocio(){
  if(_negocio) return _negocio;
  _negocio=new Promise(res=>{
    let faltan=NEGOCIO_JS.length;
    NEGOCIO_JS.forEach(src=>{ const s=document.createElement("script"); s.src=src; s.async=false;
      s.onload=s.onerror=()=>{ if(--faltan===0) res(); }; document.body.appendChild(s); });
  }).then(()=>{ if(NEGOCIO_VIEWS.includes(state.view) || state.view==="hoy") renderSuave(); });
  return _negocio;
}
function vCargando(){ cargarNegocio(); return `<div class="grid"><div class="card s12 ld-cargando"><span class="ld-spin"></span>Abriendo…</div></div>`; }
/* Vistas que ya no existen (Mundo, LUMBRE y pestañas viejas de Mi Alma):
   quien las tenía guardadas vuelve a una que sí existe. */
const VISTAS_RETIRADAS = { mundo:"hoy", comunidad:"hoy", world_wandering_traces:"hoy", cronica:"hoy", consejo:"hoy",
  cronologia:"trayectoria", insignias:"mialma", estadisticas:"taller", visibilidad:"mialma", memoria:"mialma", biblioteca:"mialma" };
const VIEWS = { hoy:a=>(typeof vHoy==="function"?vHoy(a):vMiAlma(a)), mialma:vMiAlma, taller:a=>vTaller(a), miplan:vMiPlan, trayectoria:vTrayectoria, portafolio:vPortafolio, proyectos:vProyectos,
  finanzas:vFinanzas, clientes:vClientes, centro:a=>vCentro(a), anuncios:a=>vAnuncios(a), marketing:a=>vMarketing(a), tienda:a=>vTiendaWeb(a), tiktok:a=>vTiktok(a), cotizador:vCotizador, agenda:a=>vCalTaller(a), tareas:vTareas,
  config:vConfig, consola:vConsola, clanpanel:vClanPanel, equipo:vEquipo, calendario:vCalendario, proyectos_clan:vProyectosClan,
  recordatorios:vRecordatorios, santuario:vSantuario,
  sant_almas:vSantAlmas, sant_tareas:vSantTareas, sant_proyectos:vSantProyectos, sant_cal:vSantCalendario, sant_informes:vSantInformes,
  sant_plan:vSantTareas };
function renderView(silencioso){
  if(silencioso !== true) silencioso = false;          // como manejador de eventos llega un Event
  if(state.viewAs && !isCreator) state.viewAs=null;              // "Ver como" es solo del Creador
  if(VISTAS_RETIRADAS[state.view]) state.view=VISTAS_RETIRADAS[state.view];
  if(!VIEWS[state.view]) state.view="hoy";
  // Consola y Personalizar: SOLO el Creador, y nunca durante una vista previa.
  if((state.view==="config"||state.view==="consola") && (!isCreator || state.viewAs)) state.view="hoy";
  // Gating por plan: si el plan (real o previsualizado) no incluye la vista, vuelve a Hoy.
  if(!planAllows(state.view)) state.view="hoy";
  const fn = (NEGOCIO_VIEWS.includes(state.view) && !negocioListo()) ? vCargando : VIEWS[state.view];
  const key=screenKey(), animate=key!==renderView._key; renderView._key=key;
  let bodyHTML;
  try{ bodyHTML = animaWrap(fn(me()), animate); }
  catch(err){
    console.error("ANIMA · error al dibujar la vista", state.view, err);
    bodyHTML = animaWrap(`<div class="grid"><div class="card s12"><p class="muted">Esta ventana tuvo un tropiezo al cargar. Intenta de nuevo o vuelve a <button class="btn sm" data-view="hoy">Hoy</button>.</p></div></div>`, animate);
  }
  const html = previewBanner() + moradaTabs(state.view) + bodyHTML;
  const el = document.getElementById("view");
  if(silencioso){
    if(html === renderView._html) return false;      // nada cambió: no se toca la pantalla
    const pos = posicionPantalla(el);
    el.innerHTML = html; renderView._html = html;
    volverPosicion(el, pos);
    colocarTrazo(false);
  } else {
    marcarPigmento();
    el.innerHTML = html; renderView._html = html;
    centerActiveTab();
    colocarTrazo(true);
  }
  marcarFicha();
  if(state.view==="clientes" && state.vinQuery) filterVinculos();
  if(typeof dshEnPanel==="function" && dshEnPanel()) setTimeout(dshMapaMontar,0);
  if(state.view==="finanzas"){ requestAnimationFrame(updateConvOut); if(isCreator && !state.viewAs && state.flowLiq===undefined) requestAnimationFrame(loadFlowLiq); }
  if(state.view==="consola"){ if(state.creatorClans==null && state.creatorSantuarios==null) requestAnimationFrame(loadCreatorGroups); requestAnimationFrame(loadWorldMonitor); requestAnimationFrame(loadRewardPanel); }
  return true;
}

/* ---------- Redibujo silencioso ----------
   Lo que llega solo (las revisiones del Taller, los sondeos de la tienda, los
   paneles que terminan de cargar) no debe sentirse como una recarga. En el
   teléfono, cambiar la pantalla bajo el dedo hace saltar el lugar y corta el
   desplazamiento. renderSuave espera a que el dedo y la inercia se detengan,
   a que nadie esté escribiendo, junta varios pedidos en uno, no toca nada si
   la pantalla quedaría igual y, si cambia, deja todo donde estaba (página,
   listas, pestañas y fichas con su propio desplazamiento). Lo que hace el
   Alma con un toque sigue usando renderView: eso sí debe verse al instante. */
const SUAVE = { t:null, tocando:false, mov:0 };
try{
  window.addEventListener("touchstart",()=>{ SUAVE.tocando=true; },{passive:true,capture:true});
  const fin=()=>{ SUAVE.tocando=false; };
  window.addEventListener("touchend",fin,{passive:true,capture:true});
  window.addEventListener("touchcancel",fin,{passive:true,capture:true});
  window.addEventListener("touchmove",()=>{ SUAVE.mov=Date.now(); },{passive:true,capture:true});
  window.addEventListener("scroll",()=>{ SUAVE.mov=Date.now(); },{passive:true,capture:true});   // capture: también listas internas
}catch(e){}
function gestoEnCurso(){ return SUAVE.tocando || Date.now()-SUAVE.mov < 600; }
function escribiendoEnVista(){
  const f=document.activeElement;
  return !!(f && f.closest && f.closest("#view") && (/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) || f.isContentEditable));
}
function renderSuave(){
  if(SUAVE.t) return;                                  // ya hay uno en camino: se juntan
  const intentar=()=>{
    if(!document.hidden && (gestoEnCurso() || escribiendoEnVista())){ SUAVE.t=setTimeout(intentar, 350); return; }
    SUAVE.t=null; renderView(true);
  };
  SUAVE.t=setTimeout(intentar, 30);
}
/* Dónde está cada cosa que se desplaza dentro de la vista, por su lugar en el
   árbol: tras un redibujo con los mismos datos casi idénticos, el elemento
   en esa posición es el mismo panel. */
function posicionPantalla(el){
  const out={ y:pantallaY(), inner:[] };
  try{ const all=el.getElementsByTagName("*");
    for(let i=0;i<all.length;i++){ const n=all[i]; if(n.scrollTop||n.scrollLeft) out.inner.push([i, n.className||"", n.scrollTop, n.scrollLeft]); } }catch(e){}
  return out;
}
function volverPosicion(el, pos){
  const aplicar=()=>{
    try{ const all=el.getElementsByTagName("*");
      pos.inner.forEach(([i,c,t,l])=>{ const n=all[i]; if(n && (n.className||"")===c){ n.scrollTop=t; n.scrollLeft=l; } }); }catch(e){}
    if(Math.abs(pantallaY()-pos.y)>1) scrollTopNow(pos.y);
  };
  aplicar(); requestAnimationFrame(aplicar);           // de nuevo cuando ya se midió el alto nuevo
}
/* --- Mi Alma --- */
function vMiAlma(a){
  let tab=state.almaTab||"identidad"; if(tab==="resumen" || (tab==="ajustes"&&!isCreator)) tab="identidad";
  const idline=[a.discipline||a.role, a.specialty].filter(Boolean).join(" · ");
  const bannerUrl=mediaUrl(a.banner);
  const bannerHTML=(bannerUrl && isImgUrl(bannerUrl))?`<div class="alma-hero-banner" style="background-image:url('${esc(bannerUrl)}')"></div>`:"";
  const header=`<div class="card s12 ${bannerHTML?'has-banner':''}">
    ${bannerHTML}
    <div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap">
      ${avatarHTML(a,"lg")}
      <div style="flex:1;min-width:200px">
        <h2 style="font-size:30px;letter-spacing:-.05em;margin:10px 0 2px">${esc(a.name)}${almaBadges(a)}</h2>
        <div class="muted">${esc(idline||"")}${(a.territory||a.country)?" · "+esc(a.territory||a.country):""}</div>
        ${a.handle?`<div class="muted" style="font-size:12.5px;margin-top:2px">${esc(a.handle)}</div>`:""}
      </div>
      <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end;opacity:.7">
        <span class="pixel-font" style="font-size:8.5px;color:#7b5920;display:inline-flex;align-items:center;gap:5px">${(a.xp||0).toLocaleString("es-CL")} Esencia <button class="ia" id="esenciaInfo" title="¿Qué cuenta la Esencia?" style="font-size:10px;width:24px;height:24px">ⓘ</button></span>
      </div>
    </div>
    ${a.bio?`<p style="margin:14px 0 0">${esc(a.bio)}</p>`:""}
    <div style="margin-top:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      ${(a.tags||[]).map(t=>`<span class="chip">${esc(t)}</span>`).join("")}
      ${linksHTML(a)}<span style="flex:1"></span>
      ${a.live?`<button class="btn ghost sm" id="sharePf">↗ Compartir portafolio</button>`:""}
      <button class="btn ghost sm" data-export>⤓ PDF</button>
    </div>
  </div>`;
  const tabs=[["identidad","Identidad"],["publica","Vista pública"]];
  if(isCreator) tabs.push(["ajustes","Ajustes"]);
  const tabbar=`<div class="card s12 tabbar">${tabs.map(([k,l])=>`<button class="tabbtn ${tab===k?'on':''}" data-tab="${k}">${l}</button>`).join("")}</div>`;
  const body = tab==="publica"?vAlmaPublica(a) : tab==="ajustes"?vConfigBody(a) : vAlmaIdentidad(a);
  return `<div class="grid">${header}${tabbar}${body}</div>`;
}
/* Insignias muy discretas (símbolos, no medallas):
   ◉ Primera Alma (el Creador) · ✦ Alma Fundadora (Consejo del Origen). */
function almaBadges(a){
  if(!a) return "";
  const b=[];
  if(isCreator && a.live && a.id===me().id) b.push(`<span class="alma-sigil" title="Primera Alma">◉</span>`);
  if(a.council || a.origin_soul) b.push(`<span class="alma-sigil" title="Alma Fundadora">✦</span>`);
  return b.length?`<span class="alma-sigils">${b.join("")}</span>`:"";
}
function linksHTML(a){
  const L=[]; if(a.website)L.push(["Sitio",a.website]); if(a.instagram)L.push(["Instagram",a.instagram.startsWith("http")?a.instagram:"https://instagram.com/"+a.instagram.replace("@","")]);
  if(a.portfolio_url)L.push(["Portafolio",a.portfolio_url]); if(a.shop_url)L.push(["Tienda",a.shop_url]);
  return L.map(([t,u])=>`<a class="chip" href="${esc(u)}" target="_blank" rel="noopener">${t} ↗</a>`).join("");
}
/* vAlmaResumen (el Núcleo) vive en dashboard.js. */
function vAlmaIdentidad(a){
  if(!a.live) return `<div class="card s12"><p class="muted">Entra o crea tu Alma para editar tu identidad. <button class="btn sm" id="createAlmaBtn" style="margin-left:8px">Crear mi Alma</button></p></div>`;
  const f=(id,l,v,ph="")=>`<div class="field"><label>${l}</label><input id="${id}" value="${esc(v||"")}" placeholder="${ph}"></div>`;
  return `<div class="card s8">
    <div class="section-title"><h2>Identidad creativa</h2></div>
    ${f("id_name","Nombre creativo",a.name)}
    <div style="display:flex;gap:10px"><div style="flex:1">${f("id_disc","Rama artística",a.discipline||a.role,"Muralismo, tattoo…")}</div><div style="flex:1">${f("id_spec","Especialidad",a.specialty)}</div></div>
    <div style="display:flex;gap:10px"><div style="flex:1">${f("id_handle","Alias público",a.handle,"@tualias")}</div><div style="flex:1">${f("id_terr","Territorio",a.territory||a.country,"Ciudad, país")}</div></div>
    <div class="field"><label>Bio</label><textarea id="id_bio" rows="3">${esc(a.bio||"")}</textarea></div>
    ${f("id_tags","Etiquetas (separadas por coma)",(a.tags||[]).join(", "))}
    <div class="section-title" style="margin-top:8px"><h2 style="font-size:16px">Enlaces</h2></div>
    <div style="display:flex;gap:10px"><div style="flex:1">${f("id_web","Sitio web",a.website)}</div><div style="flex:1">${f("id_ig","Instagram",a.instagram)}</div></div>
    <div style="display:flex;gap:10px"><div style="flex:1">${f("id_port","Portafolio",a.portfolio_url)}</div><div style="flex:1">${f("id_shop","Tienda / catálogo",a.shop_url)}</div></div>
    <button class="btn" id="idSave" style="width:100%;margin-top:6px">Guardar identidad</button>
  </div>
  <div class="card s4" style="align-self:start">
    <div class="section-title"><h2 style="font-size:16px">Foto del Alma</h2></div>
    <div style="text-align:center;margin:4px 0 14px">${avatarHTML(a,"lg")}</div>
    ${imgUpField("id_photo","Foto del Alma", a.photo, "perfil")}
    <p class="muted" style="font-size:11.5px;margin-top:4px">Súbela en <b>alta calidad</b>. El <b>banner</b> de tu portafolio se edita en la ventana <b>Portafolio → ✎ Personalizar</b>.</p>
  </div>`;
}
function vAlmaPublica(a){
  if(!a.live) return `<div class="card s12"><p class="muted">Entra a tu Alma para configurar tu vista pública.</p></div>`;
  const v=a.visibility||{}; const on=k=>v[k]!==false;
  const rows=[["bio","Mostrar mi bio"],["tags","Mostrar mis etiquetas"],["location","Mostrar mi ubicación"],["trajectory","Mostrar mi trayectoria"],["portfolio","Mostrar mi portafolio"],["links","Mostrar mis enlaces"]];
  return `<div class="card s12"><span class="pill gold">Vista pública</span>
    <p class="muted" style="max-width:640px">Controla qué ven las demás Almas cuando visitan tu Alma en la comunidad. Tu Raíz, agenda, memorias y vínculos <b>siempre son privados</b>.</p>
    <div class="row"><div class="grow"><b>Portafolio público</b><br><small class="muted">Público por defecto: otras Almas y visitantes pueden ver tus obras. Apágalo para mantenerlo privado.</small></div>
      <button class="pf-pubtoggle ${isPublicPf(a)?'on':''}" data-vistoggle="public"><span class="toggle ${isPublicPf(a)?'on':''}"></span>${isPublicPf(a)?'Visible':'Oculto'}</button></div>
    ${isPublicPf(a)?`<div class="row"><div class="grow"><b>Tu enlace público</b><br><small class="muted">Compártelo: muestra solo tu cara pública.</small></div><a class="btn ghost sm" href="portfolio.html?alma=${a.almaId}" target="_blank" rel="noopener">Ver público ↗</a></div>`:""}
    ${rows.map(([k,l])=>`<div class="row"><div class="grow"><b>${l}</b></div><button class="toggle ${on(k)?'on':''}" data-pubcfg="${k}"><span></span></button></div>`).join("")}
  </div>`;
}
/* Gráficos simples */
/* Raíz por mes — análisis: promedio, mejor mes, variación y tendencia. */
const MON_ABBR=["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
async function saveIdentity(){
  const a=me(); if(!a.live) return;
  const g=id=>{const e=document.getElementById(id);return e?e.value.trim():"";};
  const patch={ name:g("id_name"), discipline:g("id_disc"), specialty:g("id_spec"), handle:g("id_handle"),
    territory:g("id_terr"), bio:g("id_bio"), avatar_url:g("id_photo"), website:g("id_web"),
    instagram:g("id_ig"), portfolio_url:g("id_port"), shop_url:g("id_shop"),
    tags:g("id_tags").split(",").map(s=>s.trim()).filter(Boolean) };
  try{ await Cloud.updateAlma(a.almaId,patch);
    a.name=patch.name; a.discipline=patch.discipline; a.specialty=patch.specialty; a.handle=patch.handle;
    a.territory=patch.territory; a.bio=patch.bio; a.photo=patch.avatar_url; a.website=patch.website;
    a.instagram=patch.instagram; a.portfolio_url=patch.portfolio_url; a.shop_url=patch.shop_url; a.tags=patch.tags;
    a.role=patch.discipline||a.role;
    // Esencia: completar el perfil con lo esencial (una sola vez)
    if(patch.bio && patch.discipline && (patch.tags||[]).length){
      rewardOnce("completar_nucleo",150,"Completaste tu Núcleo");
    }
    renderAll(); updateAuthUI(await Cloud.session()); alert("Identidad guardada ✓");
  }catch(e){ alert("No se pudo guardar (¿aplicaste la migración 0003?): "+(e.message||e)); }
}
async function togglePublic(key){
  const a=me(); if(!a.live) return; a.visibility=a.visibility||{}; a.visibility[key]=(a.visibility[key]===false);
  try{ await Cloud.updateAlma(a.almaId,{visibility:a.visibility}); }catch(e){}
  renderAll();
}

/* --- Trayectoria --- */
function vTrayectoria(a){
  return `<div class="grid"><div class="card s12">
    <div class="section-title"><h2>Trayectoria</h2><div class="spacer"></div><button class="btn sm" data-add="hito">+ Hito</button></div>
    <div class="tl">${a.trajectory.map((n,i)=>`<div class="node"><div style="display:flex;align-items:flex-start"><div class="grow"><div class="yr">${esc(n.y)}</div><b>${esc(n.t)}</b><p class="muted" style="margin:4px 0 0">${esc(n.d)}</p></div>${acts("hito",i)}</div></div>`).join("")||`<p class="muted">Aún no hay hitos.</p>`}</div>
  </div></div>`;
}

/* --- Portafolio (galería tipo Behance) --- */
function isImgUrl(u){ return u && (/\.(jpg|jpeg|png|webp|gif|avif)(\?|$)/i.test(u) || /\/storage\/v1\/object\/public\/media\//.test(u)); }

/* Campo de subida de imagen en ALTA CALIDAD (Supabase Storage, bucket "media").
   Reutilizable: portada de obra, foto de perfil y banner. Permite subir archivo
   o pegar un enlace; muestra vista previa en vivo. */
function imgUpField(inputId, label, val, folder){
  const u = mediaUrl(val);
  const has = u && isImgUrl(u);
  return `<div class="field"><label>${label}</label>
    <div class="img-up">
      <div class="img-prev ${has?'has':''}" id="prev_${inputId}" style="${has?`background-image:url('${esc(u)}')`:''}">${has?'':'Sin imagen'}</div>
      <label class="btn sm secondary img-pick">⤒ Subir foto<input type="file" accept="image/*" hidden data-imgfield="1" data-imgfolder="${folder||'obra'}" data-imgtarget="${inputId}" data-imgprev="prev_${inputId}" data-imgstatus="up_${inputId}"></label>
      <input id="${inputId}" data-imgurl="prev_${inputId}" type="text" placeholder="o pega el enlace de una imagen" value="${esc(u||'')}">
    </div>
    <small class="muted img-hint" id="up_${inputId}">JPG · PNG · WebP — avatar 1 MB · imagen visible 2 MB.</small></div>`;
}
/* Buckets separados (Alpha 2026): cada tipo de archivo en su sitio.
   Solo limita nuevas subidas; no toca archivos existentes ni rutas actuales. */
const UPLOAD_BUCKETS = {
  perfil:{ bucket:"avatars",   maxMB:1, folder:"avatar", edge:900 },
  obra:  { bucket:"portfolio", maxMB:2, folder:"obra", edge:1600 },
  banner:{ bucket:"media",     maxMB:2, folder:"banner", edge:1800 },
  huella:{ bucket:"media",     maxMB:2, folder:"huella", edge:1400 }   // fotos de Huellas/Ritual (no cuentan al límite del portafolio)
};
function fileFromBlob(blob, file){
  try{ return new File([blob], file.name, { type:blob.type||file.type, lastModified:Date.now() }); }
  catch(e){ blob.name=file.name; return blob; }
}
function optimizeImageForUpload(file, dest){
  return new Promise(resolve=>{
    if(!file || !/^image\/(jpeg|jpg|png|webp)$/i.test(file.type||"") || file.size<280*1024) return resolve(file);
    const img=new Image();
    const url=URL.createObjectURL(file);
    img.onload=()=>{
      try{
        const max=dest.edge||1600;
        let w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;
        if(!w || !h){ URL.revokeObjectURL(url); return resolve(file); }
        const scale=Math.min(1, max/Math.max(w,h));
        w=Math.max(1, Math.round(w*scale)); h=Math.max(1, Math.round(h*scale));
        const canvas=document.createElement("canvas"); canvas.width=w; canvas.height=h;
        const ctx=canvas.getContext("2d"); if(!ctx){ URL.revokeObjectURL(url); return resolve(file); }
        ctx.drawImage(img,0,0,w,h);
        const type=/png/i.test(file.type) ? "image/png" : (file.type||"image/jpeg");
        canvas.toBlob(blob=>{
          URL.revokeObjectURL(url);
          if(!blob || blob.size>=file.size) return resolve(file);
          resolve(fileFromBlob(blob, file));
        }, type, /png/i.test(type)?undefined:0.82);
      }catch(e){ URL.revokeObjectURL(url); resolve(file); }
    };
    img.onerror=()=>{ URL.revokeObjectURL(url); resolve(file); };
    img.src=url;
  });
}
async function uploadImgField(fileInput){
  const file = fileInput.files && fileInput.files[0]; if(!file) return;
  const a = me();
  const status = document.getElementById(fileInput.dataset.imgstatus||"");
  const setS = t => { if(status) status.textContent = t; };
  const done = ()=>{ try{ fileInput.value=""; }catch(e){} };
  if(!a.live || !Cloud.enabled){ setS("Para subir fotos en alta calidad entra a tu Alma en la nube. También puedes pegar un enlace."); return done(); }
  if(!/^image\//.test(file.type||"")){ setS("Elige un archivo de imagen."); return done(); }
  const dest = UPLOAD_BUCKETS[fileInput.dataset.imgfolder] || UPLOAD_BUCKETS.banner;
  let uploadFile = file;
  if(file.size > dest.maxMB*1024*1024){
    setS("Optimizando imagen antes de subir…");
    uploadFile = await optimizeImageForUpload(file, dest);
  }
  if(uploadFile.size > dest.maxMB*1024*1024){ setS(`La imagen supera ${dest.maxMB} MB. Sube una versión más liviana.`); return done(); }
  // Límite de obras por plan: una nueva huella no debe exceder el umbral del Alma.
  if(fileInput.dataset.imgfolder==="obra"){
    const lim = storageLimit(a.plan).images;
    const isNew = !(recordCtx && recordCtx.idx!=null);
    if(isNew && (a.portfolio||[]).length >= lim){
      setS(`Has alcanzado el límite de ${lim} obras de tu plan. Amplía tu plan para guardar más.`);
      return done();
    }
  }
  setS(uploadFile!==file?"Subiendo versión optimizada…":"Subiendo en alta calidad…");
  try{
    const url = dest.bucket==="media"
      ? await Cloud.uploadMedia(uploadFile, dest.folder)
      : await Cloud.uploadTo(dest.bucket, uploadFile, dest.folder);
    MEDIA_URL_CACHE.set(url, url);
    const inp = document.getElementById(fileInput.dataset.imgtarget); if(inp) inp.value = url;
    const prev = document.getElementById(fileInput.dataset.imgprev); if(prev){ prev.style.backgroundImage = `url('${url}')`; prev.textContent = ""; prev.classList.add("has"); prev.hidden = false; }
    setS("Listo ✓ Imagen en alta calidad.");
  }catch(err){ setS("No se pudo subir: "+(err.message||err)); }
  done();
}
const AVAIL_OPTS=[
  ["","Sin indicar"],
  ["Disponible para proyectos","🟢 Disponible para proyectos"],
  ["Disponible (freelance)","🟢 Disponible · freelance"],
  ["Agenda limitada","🟡 Agenda limitada"],
  ["No disponible por ahora","⚪ No disponible por ahora"]
];
function availBadge(v){ if(!v) return ""; const dot=v.startsWith("No")?"⚪":v.startsWith("Agenda")?"🟡":"🟢";
  const cls=v.startsWith("No")?"":v.startsWith("Agenda")?"warn":"ok"; return `<span class="pill ${cls} pf-avail">${dot} ${esc(v)}</span>`; }
function pfLinks(a){ const L=[]; if(a.website)L.push(["Sitio web",a.website]);
  if(a.instagram)L.push(["Instagram",a.instagram.startsWith("http")?a.instagram:"https://instagram.com/"+a.instagram.replace("@","")]);
  if(a.portfolio_url)L.push(["Portafolio",a.portfolio_url]); if(a.shop_url)L.push(["Tienda",a.shop_url]); return L; }
/* Portafolio público POR DEFECTO: solo es privado si el Alma lo apaga. */
function isPublicPf(a){ return !(a.visibility && a.visibility.public===false); }

function pfHero(a){
  const bannerUrl = mediaUrl(a.banner);
  const banner = (bannerUrl && isImgUrl(bannerUrl))
    ? `background-image:url('${esc(bannerUrl)}')`
    : `background:linear-gradient(135deg,${a.color||'#b8a892'},${shade(a.color||'#b8a892',-40)})`;
  const pub=isPublicPf(a);
  return `<div class="card s12 pf-hero">
      <div class="pf-hero-banner" style="${banner}"></div>
      <div class="pf-hero-bar">
        <div class="pf-hero-id">${avatarHTML(a,"lg")}
          <div><h2 style="margin:0;font-size:24px;letter-spacing:-.04em">${esc(a.name)}</h2>
            <small class="muted">${esc([a.discipline||a.role,a.specialty].filter(Boolean).join(" · ")||"Tu portafolio")} · ${a.portfolio.length} obra${a.portfolio.length===1?"":"s"}</small></div>
        </div>
        <div class="pf-hero-acts">
          <button class="pf-pubtoggle ${pub?'on':''}" data-pfpublic title="Activa o desactiva tu portafolio público"><span class="toggle ${pub?'on':''}"></span>${pub?'Público':'Privado'}</button>
          ${a.live&&pub?`<a class="btn ghost sm" href="portfolio.html?alma=${a.almaId}" target="_blank" rel="noopener">Ver público ↗</a>`:""}
          <button class="btn secondary sm" data-pfedit>✎ Personalizar</button>
          <button class="btn gold sm" data-add="obra">＋ Subir obra</button>
        </div>
      </div>
    </div>`;
}
function memberSince(a){ if(!a.created_at) return ""; const d=new Date(a.created_at); return isNaN(d)?"":d.toLocaleDateString("es-CL",{year:"numeric",month:"long"}); }
function pfInfoCard(a){
  const loc=a.territory||a.country||""; const services=a.tags||[]; const links=pfLinks(a);
  const head=a.headline||[a.discipline||a.role,a.specialty].filter(Boolean).join(" · ");
  const since=memberSince(a);
  return `<div class="card s4 pf-info">
    <div class="pf-info-top">${avatarHTML(a,"lg")}
      <h3>${esc(a.name)}</h3>
      ${head?`<p class="pf-headline">${esc(head)}</p>`:""}
      <div class="pf-info-loc">${loc?`⌖ ${esc(loc)}`:""}</div>
      ${availBadge(a.availability)}
    </div>
    <div class="pf-info-stats">
      <div><b>✦ ${(a.sparks||0).toLocaleString("es-CL")}</b><small>Chispas</small></div>
      <div><b>${a.portfolio.length}</b><small>Obras</small></div>
      <div><b>${(a.xp||0).toLocaleString("es-CL")}</b><small>Esencia</small></div>
    </div>
    ${a.bio?`<div class="pf-info-sec"><span class="pf-info-h">Sobre mí</span><p>${esc(a.bio)}</p></div>`:""}
    ${services.length?`<div class="pf-info-sec"><span class="pf-info-h">Servicios</span><div class="pf-chips">${services.map(t=>`<span class="chip">${esc(t)}</span>`).join("")}</div></div>`:""}
    ${links.length?`<div class="pf-info-sec"><span class="pf-info-h">Enlaces</span><div class="pf-links">${links.map(([t,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener">${t} ↗</a>`).join("")}</div></div>`:""}
    <div class="pf-info-foot">${since?`En ANIMA desde ${esc(since)} · `:""}${isPublicPf(a)?"Portafolio público":"Portafolio privado"}</div>
    <button class="btn secondary sm" data-pfedit style="width:100%;margin-top:12px">✎ Editar tarjeta y portada</button>
  </div>`;
}
function pfEditor(a){
  const f=(id,l,v,ph="")=>`<div class="field"><label>${l}</label><input id="${id}" value="${esc(v||"")}" placeholder="${ph}"></div>`;
  const availSel=`<div class="field"><label>Disponibilidad</label><select id="pf_avail">${AVAIL_OPTS.map(([val,lab])=>`<option value="${esc(val)}" ${val===(a.availability||"")?'selected':''}>${lab}</option>`).join("")}</select></div>`;
  return `<div class="card s12">
    <div class="section-title"><h2 style="font-size:18px">Personaliza tu portafolio</h2><div class="spacer"></div>
      <button class="btn ghost sm" data-pfcancel>Cancelar</button><button class="btn sm" id="pfSave">Guardar</button></div>
    <div class="row" style="border:0;padding:2px 0 12px"><div class="grow"><b>Portafolio público</b><br><small class="muted">${a.live?"Si lo apagas, tu enlace muestra tu Alma como privada para las demás Almas.":"Entra a tu Alma en la nube para publicar tu portafolio."}</small></div>
      <button class="toggle ${isPublicPf(a)?'on':''}" data-pfpublic></button></div>
    <div style="display:flex;gap:16px;flex-wrap:wrap">
      <div style="flex:2;min-width:240px">${imgUpField("pf_banner","Banner / portada", a.banner, "banner")}
        <small class="muted">Medidas recomendadas: <b>1600 × 400 px</b> (proporción 4:1). JPG o PNG, máximo recomendado 2 MB. Deja el centro despejado: en móvil se recorta a los lados.</small></div>
      <div style="flex:1;min-width:180px">${imgUpField("pf_photo","Foto del Alma", a.photo, "perfil")}
        <small class="muted">Recomendado: <b>400 × 400 px</b>, cuadrada.</small></div>
    </div>
    <div class="section-title" style="margin-top:12px"><h2 style="font-size:16px">Tarjeta de información</h2></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><div style="flex:2;min-width:200px">${f("pf_headline2","Titular (ej: Artista visual · Muralista)",a.headline)}</div><div style="flex:1;min-width:160px">${f("pf_loc","Ubicación",a.territory||a.country,"Ciudad, país")}</div></div>
    ${availSel}
    <div class="field"><label>Sobre mí</label><textarea id="pf_bio" rows="3" placeholder="Quién eres, qué haces y qué te mueve como creador.">${esc(a.bio||"")}</textarea></div>
    ${f("pf_tags","Servicios / habilidades (separados por coma)",(a.tags||[]).join(", "),"Muralismo, Fotografía, Dirección creativa")}
    <div class="section-title" style="margin-top:8px"><h2 style="font-size:15px">Enlaces</h2></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><div style="flex:1;min-width:160px">${f("pf_web","Sitio web",a.website)}</div><div style="flex:1;min-width:160px">${f("pf_ig","Instagram",a.instagram)}</div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><div style="flex:1;min-width:160px">${f("pf_port","Portafolio externo",a.portfolio_url)}</div><div style="flex:1;min-width:160px">${f("pf_shop","Tienda / catálogo",a.shop_url)}</div></div>
  </div>`;
}
function pfWorks(a){
  const total=(a.portfolio||[]).length;
  const limit=Math.max(6, state.pfLimit||6);
  const visible=(a.portfolio||[]).slice(0, limit);
  if(a.portfolio.length){
    const more = total>visible.length ? `<div class="card s8" style="text-align:center"><button class="btn secondary sm" data-pfmore>Mostrar ${Math.min(6,total-visible.length)} obra${Math.min(6,total-visible.length)===1?"":"s"} más</button><div class="muted" style="font-size:12px;margin-top:8px">${visible.length} de ${total}</div></div>` : "";
    return `<div class="card s8"><div class="section-title"><h2 style="font-size:18px">Obras</h2><div class="spacer"></div><button class="btn sm" data-add="obra">＋ Subir obra</button></div>
        <div class="pf-grid">${visible.map((p,i)=>{
          const link=mediaUrl(p.link);
          const cover=isImgUrl(link)?`background-image:url('${esc(link)}');background-size:cover;background-position:center`
            :`background:linear-gradient(145deg,${p.c},${shade(p.c,-28)})`;
          return `<div class="pf-card">
            <div class="pf-cover" style="${cover}">${isImgUrl(link)?"":`<span>${initials(p.t)}</span>`}<div class="pf-acts">${acts("obra",i)}</div></div>
            <div class="pf-cap"><b>${esc(p.t)}</b><small>${esc([p.k,p.year].filter(Boolean).join(" · "))}</small>${p.desc?`<p>${esc(p.desc)}</p>`:""}${link&&!isImgUrl(link)?`<a href="${esc(link)}" target="_blank" rel="noopener" class="pf-link">Ver →</a>`:""}</div>
          </div>`; }).join("")}</div></div>`
        + more;
  }
  return `<div class="card s8 pf-empty">
        <span class="pf-empty-ico">▦</span>
        <h2 style="margin:10px 0 4px;letter-spacing:-.03em">Tu portafolio empieza aquí</h2>
        <p class="muted" style="max-width:440px;margin:0 auto 18px">Sube tus obras en <b>alta calidad</b> — se verán en tu Alma pública, profesional como en Behance. Cada obra suma Esencia.</p>
        <button class="btn gold" data-add="obra">＋ Subir mi primera obra</button>
      </div>`;
}
function vPortafolio(a){
  if(state.pfEdit) return `<div class="grid">${pfHero(a)}${pfEditor(a)}</div>`;
  return `<div class="grid">${pfHero(a)}${pfInfoCard(a)}${pfWorks(a)}</div>`;
}
function portfolioEdit(){ const a=me(); if(!a.live){ if(Cloud.enabled){ openAuth(); } else { alert("Entra a tu Alma para personalizar tu portafolio."); } return; } state.pfEdit=true; renderView(); }
function portfolioCancel(){ state.pfEdit=false; renderView(); }
async function togglePortfolioPublic(){
  const a=me(); if(!a.live){ alert("Entra a tu Alma en la nube para publicar tu portafolio."); return; }
  a.visibility=a.visibility||{}; a.visibility.public=!isPublicPf(a);
  try{ await Cloud.updateAlma(a.almaId,{visibility:a.visibility}); }catch(e){ alert("No se pudo cambiar la visibilidad: "+(e.message||e)); }
  renderView();
}
async function savePortfolioProfile(){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para guardar tu portafolio."); return; }
  const g=id=>{const e=document.getElementById(id);return e?e.value.trim():"";};
  const patch={ banner_url:g("pf_banner"), avatar_url:g("pf_photo"), headline:g("pf_headline2"),
    availability:g("pf_avail"), territory:g("pf_loc"), bio:g("pf_bio"), website:g("pf_web"),
    instagram:g("pf_ig"), portfolio_url:g("pf_port"), shop_url:g("pf_shop"),
    tags:g("pf_tags").split(",").map(s=>s.trim()).filter(Boolean) };
  try{ await Cloud.updateAlma(a.almaId,patch);
    a.banner=patch.banner_url; a.photo=patch.avatar_url; a.headline=patch.headline; a.availability=patch.availability;
    a.territory=patch.territory; a.bio=patch.bio; a.website=patch.website; a.instagram=patch.instagram;
    a.portfolio_url=patch.portfolio_url; a.shop_url=patch.shop_url; a.tags=patch.tags;
    state.pfEdit=false; renderAll(); alert("Portafolio actualizado ✓");
  }catch(e){ alert("No se pudo guardar: "+(e.message||e)); }
}

/* --- Proyectos: Flujo de trabajo (kanban) --- */
const FLOW=["Cotizando","Aprobado","En producción","Revisión","Entregado","Cerrado"];
/* Color personalizado de la tarjeta (p.color). Ayuda a encontrar cada
   proyecto de un vistazo en tarjetas, lista y kanban. */
const PROJECT_COLORS=["#d0aa63","#3a8a5f","#3a6e8a","#7b5a8a","#c96b8e","#d2493f","#e08a3c","#5a5a5e"];
function projColorAttrs(p){ return p.color?` style="--pc:${esc(p.color)}"`:""; }
/* Selector de color: puntos de la paleta + opción "sin color".
   target = "i" (índice del proyecto, guarda al instante) */
function projColorPicker(p,i){
  return `<div class="pc-pick" title="Color de la tarjeta">
    ${PROJECT_COLORS.map(c=>`<button type="button" class="pc-sw ${p.color===c?'on':''}" data-projcolor="${i}:${c}" style="--sw:${c}" title="Color de la tarjeta"></button>`).join("")}
    <button type="button" class="pc-sw pc-none ${!p.color?'on':''}" data-projcolor="${i}:" title="Sin color">✕</button>
  </div>`;
}
function flowOf(st){ if(FLOW.includes(st)) return st; if(st==="En curso") return "En producción"; if(st==="Terminado"||st==="Cerrado") return "Cerrado"; return "Cotizando"; }
function clampPct(v){ return Math.max(0, Math.min(100, Math.round(+v || 0))); }
/* --- Abonos por trabajo: historial de pagos parciales (payments jsonb) --- */
function projectAbonos(p){ return Array.isArray(p.abonos)?p.abonos:[]; }
function projectPaidTotal(p){
  const ab=projectAbonos(p);
  if(ab.length) return ab.reduce((t,x)=>t+Math.max(0,+x.a||0),0);
  return Math.max(0, +p.paid || 0);
}
/* El "Abono realizado" antiguo (número suelto) se convierte en el primer
   abono del historial para no perderlo. */
function migrateLegacyPaid(p){
  if(!Array.isArray(p.abonos)) p.abonos=[];
  const legacy=Math.max(0,+p.paid||0);
  if(!p.abonos.length && legacy>0)
    p.abonos.push({ a:legacy, on:p.start||new Date().toISOString().slice(0,10), method:"", note:"Abono registrado antes del historial" });
}
function projectMoney(p){
  const budget=+p.budget || 0;
  const paid=projectPaidTotal(p);
  return { budget, paid, balance:Math.max(0, budget-paid) };
}
/* Una cotización no es plata contratada: es una oferta que el cliente todavía
   no acepta. Mezclarlas infla el total y ensucia el saldo con dinero que nadie
   debe. Por eso lo que está Cotizando se cuenta aparte, y contratado, abonado
   y saldo hablan sólo de lo aprobado. */
function projectAprobado(p){ return flowOf(p.st)!=="Cotizando"; }
function projectSummary(projects){
  const cotizando=projects.filter(p=>!projectAprobado(p));
  const aprobados=projects.filter(projectAprobado);
  const enCotizacion=cotizando.reduce((t,p)=>t+projectMoney(p).budget,0);
  const totalBudget=aprobados.reduce((t,p)=>t+projectMoney(p).budget,0);
  const totalPaid=aprobados.reduce((t,p)=>t+projectMoney(p).paid,0);
  const avgPct=projects.length?Math.round(projects.reduce((t,p)=>t+clampPct(p.pct),0)/projects.length):0;
  return { enCotizacion, nCotizando:cotizando.length, nAprobados:aprobados.length,
           totalBudget, totalPaid, balance:Math.max(0,totalBudget-totalPaid), avgPct };
}
const PROJECT_CONTEXTS=["Personal","Clan","Santuario"];
const PROJECT_TEMPLATES={
  Creatividad:["Mural","Diseño","Fotografía","Video","Música","Ilustración","Escultura","Branding"],
  Empresa:["Cliente","Cotización","Campaña","Consultoría","Proyecto interno"],
  Educación:["Planificación","Clase","Taller","Informe","Investigación"],
  Administración:["Documento","Acta","Licitación","Expediente","Reunión"],
  Tecnología:["Desarrollo Web","Aplicación","Sprint","Feature","Bug"],
  Vacío:["Proyecto sin plantilla"]
};
const PROJECT_TEMPLATE_OPTIONS=Object.entries(PROJECT_TEMPLATES).flatMap(([group,items])=>items.map(x=>`${group} · ${x}`));
function projectContext(p){ return PROJECT_CONTEXTS.includes(p.context) ? p.context : (p.owner_type==="Clan"?"Clan":"Personal"); }
function projectOwner(a,p){ const ctx=projectContext(p); return p.owner || (ctx==="Clan" ? (a.clan||"Clan") : ctx==="Santuario" ? (a.santuario||"Santuario") : "Mi Taller"); }
/* Cerrado es el final del flujo: el trabajo se entregó y se cerró. Vale la
   pena distinguirlo de "Archivado" —guardar algo a mano, en cualquier etapa—
   porque lo terminado se mira: es el historial de lo que ya se hizo. Los dos
   siguen saliendo del tablero activo; lo que cambia es que ahora se pueden
   pedir por separado. */
function projectClosed(p){ return flowOf(p.st)==="Cerrado" || p.archive==="Cerrado"; }
function projectArchived(p){ return p.archive==="Archivado" || projectClosed(p); }
function projectContextBadge(a,p){
  const ctx=projectContext(p), owner=projectOwner(a,p);
  const label=ctx==="Personal"?"Mi Taller":ctx==="Clan"?owner:"Santuario";
  return `<span class="pill ${ctx==="Clan"?'gold':''}" style="font-size:10.5px;padding:4px 8px">${esc(label)}</span>`;
}
function projectVisibleForFilter(a,p){
  const f=state.projFilter||"todos", ctx=projectContext(p), archived=projectArchived(p);
  if(f==="personal") return ctx==="Personal" && !archived;
  if(f==="clan") return ctx==="Clan" && !archived;
  if(f==="cerrados") return projectClosed(p);
  if(f==="archivados") return archived;
  return !archived;
}
/* Con qué fecha se mide una unidad. La de creación la tiene toda —nace con
   ella—; inicio y entrega se escriben a mano y la mayoría quedan vacías, así
   que filtrar por esas esconde justo lo que nadie llenó. Por eso creación es
   la de partida y las otras dos se piden a propósito. */
/* Las tres fechas cuentan la vida comercial de un trabajo, y dos de ellas las
   escribe el dinero, no la mano:

     · Creación  nace la cotización.
     · Inicio    entra el primer abono — el trabajo arrancó cuando alguien pagó.
     · Entrega   se completa el total — el trabajo se cierra cuando está pagado.

   Por eso inicio y entrega se deducen de los abonos siempre que los haya, y el
   mes por el que se ordena es el de inicio. Lo escrito a mano queda de
   respaldo para los trabajos viejos, cargados sin historial de pagos, que no
   tienen de dónde deducirlas. */
const PROJECT_DATE_FIELDS=[{k:"created",t:"Creación",d:"nace la cotización"},{k:"start",t:"Inicio",d:"primer abono"},{k:"due",t:"Entrega",d:"pago total"}];
function projectDateField(){ const k=(state.projDetailFilter||{}).dateField; return PROJECT_DATE_FIELDS.some(f=>f.k===k)?k:"start"; }
/* Los abonos se guardan en el orden en que se anotaron, que no es el orden en
   que ocurrieron: quien registra ayer un pago de marzo los deja desordenados.
   Para saber cuál fue el primero hay que ordenarlos por su fecha. */
function projectAbonosPorFecha(p){
  return projectAbonos(p).filter(x=>x.on).slice().sort((x,y)=>String(x.on).localeCompare(String(y.on)));
}
function projectInicioAbono(p){
  const ab=projectAbonosPorFecha(p);
  return ab.length?String(ab[0].on).slice(0,10):"";
}
/* La entrega es el abono que completa el total, no el último que haya. Sin
   valor total no hay nada que completar, y con saldo pendiente tampoco. */
function projectEntregaPago(p){
  const budget=+p.budget||0; if(budget<=0) return "";
  const ab=projectAbonosPorFecha(p);
  let acc=0;
  for(let i=0;i<ab.length;i++){
    acc+=Math.max(0,+ab[i].a||0);
    if(acc>=budget) return String(ab[i].on).slice(0,10);
  }
  return "";
}
/* Si la fecha la puso el dinero o la puso una persona — la ficha lo dice en
   vez de ofrecer un campo que no se va a respetar. */
function projectDateSource(p,campo){
  if(campo==="start"){
    if(projectInicioAbono(p)) return "abono";
    return String(p.start||"").trim() ? "mano" : "creacion";
  }
  if(campo==="due" && projectEntregaPago(p)) return "pago";
  return "mano";
}
/* Dos formas distintas de fecha conviven aquí y se tratan distinto a propósito:

   · inicio y entrega son fechas sin hora ("2026-07-31"). Pasarlas por Date
     las lee como medianoche UTC y en Chile retroceden un día: el 31 se
     convierte en 30. Se cortan como texto y no se tocan.
   · creación es un instante con hora y zona. Ahí sí hay que convertir: una
     cotización guardada a las 22:15 en Chile queda como 01:15 UTC del día
     siguiente, y sin convertir se iría al mes que no es. */
function projectDate(p,campo){
  if(campo==="start"){
    const d=projectInicioAbono(p); if(d) return d;
    /* Sin abonos ni fecha escrita, el inicio vale la creación. Dejarlo vacío
       sacaba del mes a todo el historial viejo, cargado sin registrar pago a
       pago: un trabajo sin fecha no cae en ningún tramo y desaparece. */
    if(!String(p.start||"").trim()) campo="created";
  }
  else if(campo==="due"){ const d=projectEntregaPago(p); if(d) return d; }
  const s=String((campo==="start"?p.start:campo==="due"?p.due:p.created)||"");
  if(!s) return "";
  if(!/[T ]\d{2}:/.test(s)) return s.slice(0,10);
  const d=new Date(s.replace(" ","T"));
  if(isNaN(d)) return s.slice(0,10);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
/* Se comparan textos ISO, no objetos Date: new Date("2026-07-01") se lee en
   UTC y en Chile retrocede un día, así que el 1 se caía del rango que empieza
   el 1. Como texto, "2026-07-01" >= "2026-07-01" y no hay huso que valga. */
function projectInPeriod(p){
  const f=state.projDetailFilter||{};
  if(!f.desde && !f.hasta) return true;
  const on=projectDate(p,projectDateField());
  if(!on) return false;                       // sin esa fecha no puede caer en el tramo
  if(f.desde && on<f.desde) return false;
  if(f.hasta && on>f.hasta) return false;
  return true;
}
function fechaCorta(d){ const x=String(d||"").slice(0,10).split("-"); return x.length===3?`${x[2]}-${x[1]}-${x[0]}`:String(d||""); }
function projectMatchesDetail(p){
  const f=state.projDetailFilter||{};
  if(f.template && p.template!==f.template) return false;
  if(f.category && p.category!==f.category) return false;
  if(f.responsible && (p.responsible||p.owner||"")!==f.responsible) return false;
  if(f.comuna && String(p.comuna||"").trim()!==f.comuna) return false;
  if(f.status && flowOf(p.st)!==f.status) return false;
  if(!projectInPeriod(p)) return false;
  return true;
}
/* ===========================================================
   TRAMOS DE FECHA — compartidos por el Taller
   -----------------------------------------------------------
   Un tramo son dos textos ISO ("AAAA-MM-DD"): desde y hasta. Se
   comparan como texto y nunca con Date, por lo mismo que ya se
   explicó arriba: new Date("2026-09-01") se lee en UTC y en Chile
   retrocede un día, así que el 1 se caía del tramo que empieza el 1.
   Por eso el "hoy" de los atajos también se arma a mano, con la
   fecha local, y no con toISOString().
   =========================================================== */
function isoDay(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
const PERIOD_PRESETS=[{k:"todo",t:"Todo"},{k:"7d",t:"7 días"},{k:"30d",t:"30 días"},{k:"mes",t:"Este mes"},{k:"ano",t:"Este año"}];
function periodRange(k){
  const hoy=new Date(), hasta=isoDay(hoy);
  if(k==="7d"||k==="30d"){ const x=new Date(hoy); x.setDate(x.getDate()-(k==="7d"?6:29)); return {desde:isoDay(x),hasta}; }
  if(k==="mes") return {desde:isoDay(new Date(hoy.getFullYear(),hoy.getMonth(),1)),hasta};
  if(k==="ano") return {desde:isoDay(new Date(hoy.getFullYear(),0,1)),hasta};
  return {desde:"",hasta:""};
}
/* Qué atajo describe el tramo actual: enciende el botón correcto y distingue
   un tramo escrito a mano ("A medida"). */
function periodPreset(desde,hasta){
  if(!desde && !hasta) return "todo";
  const hit=PERIOD_PRESETS.find(p=>{ if(p.k==="todo") return false; const r=periodRange(p.k); return r.desde===desde && r.hasta===hasta; });
  return hit?hit.k:"custom";
}
function inRange(iso,desde,hasta){
  if(!desde && !hasta) return true;
  const s=String(iso||"").slice(0,10);
  if(!s) return false;                        // sin fecha no se puede ubicar en el tramo
  if(desde && s<desde) return false;
  if(hasta && s>hasta) return false;
  return true;
}
/* Raíz guarda el día exacto (`on`) o sólo el mes (`d`). Con día se compara
   día; con mes, el mes entero cuenta como dentro si toca el tramo. */
function finInRange(x,desde,hasta){
  if(!desde && !hasta) return true;
  if(x.on && /^\d{4}-\d{2}-\d{2}/.test(x.on)) return inRange(x.on,desde,hasta);
  const m=finMonthKey(x); if(!m) return false;
  if(desde && m<desde.slice(0,7)) return false;
  if(hasta && m>hasta.slice(0,7)) return false;
  return true;
}
/* Un mes entero como tramo: es como se mira el trabajo cerrado —"lo de
   marzo"—, y el último día lo pone el calendario (día 0 del mes siguiente). */
function monthBounds(ym){
  const [y,m]=String(ym||"").split("-").map(Number);
  if(!y||!m||m<1||m>12) return {desde:"",hasta:""};
  const fin=new Date(y,m,0).getDate();
  return {desde:`${ym}-01`, hasta:`${ym}-${String(fin).padStart(2,"0")}`};
}
/* Si el tramo es exactamente un mes completo, el selector lo muestra. */
function periodMonth(desde,hasta){
  if(!desde||!hasta) return "";
  const ym=desde.slice(0,7), b=monthBounds(ym);
  return (b.desde===desde&&b.hasta===hasta)?ym:"";
}
function periodMonthPicker(ns,desde,hasta){
  return `<label class="per-date"><span>Mes</span><input type="month" data-${ns}month value="${esc(periodMonth(desde,hasta))}"></label>`;
}
/* Atajos de tramo. `ns` separa los data-attr para que el Resumen y las
   Unidades de Trabajo no se escuchen los clics entre sí. */
function periodQuick(ns,desde,hasta){
  const cur=periodPreset(desde,hasta);
  return `<div class="per-quick">${PERIOD_PRESETS.map(p=>`<button class="per-b ${cur===p.k?'on':''}" data-${ns}preset="${p.k}">${esc(p.t)}</button>`).join("")}${cur==="custom"&&!periodMonth(desde,hasta)?`<span class="per-b on">A medida</span>`:""}</div>`;
}
/* Las fechas a medida (mes, desde, hasta) se piden con un botón: casi siempre
   basta un atajo, y en el teléfono esos tres campos ocupaban media pantalla.
   Si el tramo actual es a medida, se muestran abiertas para que se vea cuál es. */
function perCustomOpen(ns){
  const f=ns==="tl"?(state.tallerPeriod||{}):(state.projDetailFilter||{});
  if((f.desde||f.hasta) && periodPreset(f.desde||"",f.hasta||"")==="custom") return true;
  return !!(state.perOpen||{})[ns];
}
function periodCustomToggle(ns){
  const open=perCustomOpen(ns);
  return `<button type="button" class="per-more ${open?'on':''}" data-pertoggle="${ns}" aria-expanded="${open}">${ANIMA_ICON("agenda","")}<span>Fechas</span></button>`;
}
function periodCustomFields(ns,desde,hasta,withRange){
  if(!perCustomOpen(ns)) return "";
  return `<div class="per-custom">${periodMonthPicker(ns,desde,hasta)}${withRange?`
      <label class="per-date"><span>Desde</span><input type="date" data-${ns}date="desde" value="${esc(desde||"")}"></label>
      <label class="per-date"><span>Hasta</span><input type="date" data-${ns}date="hasta" value="${esc(hasta||"")}"></label>`:""}</div>`;
}
/* Barra completa: atajos + tramo a mano. */
function periodBar(ns,desde,hasta){
  return `<div class="per-bar">${periodQuick(ns,desde,hasta)}${periodCustomToggle(ns)}
      ${(desde||hasta)?`<button class="btn ghost sm" data-${ns}clear>Limpiar</button>`:""}</div>
      ${periodCustomFields(ns,desde,hasta,true)}`;
}
/* El tramo dicho en palabras — las cifras tienen que decir de qué periodo
   hablan o mienten por omisión. */
function periodWords(desde,hasta){
  if(!desde && !hasta) return "";
  return desde&&hasta?`del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`
        :desde?`desde el ${fechaCorta(desde)}`:`hasta el ${fechaCorta(hasta)}`;
}
/* Buscar una unidad no es lo mismo que filtrar. Quien escribe "mural Teno"
   quiere encontrarla esté donde esté —cerrada, archivada o fuera del tramo—,
   así que la búsqueda pasa por encima de los demás filtros en vez de sumarse
   a ellos, y la pantalla lo dice. Cada palabra tiene que aparecer en algún
   campo, sin tildes ni mayúsculas de por medio: "teno" encuentra "Teño" y
   "MURAL" encuentra "Mural". */
function projectSearchText(p){
  return deburr([p.t,p.client,p.comuna,p.city,p.category,p.responsible,p.template,p.owner,p.desc].filter(Boolean).join(" "));
}
function projectMatchesQuery(p){
  const q=deburr(state.projQuery||""); if(!q) return true;
  const texto=projectSearchText(p);
  return q.split(" ").filter(Boolean).every(w=>texto.includes(w));
}
/* Lo que distingue a una unidad de otra. La plantilla "Vacío · Proyecto sin
   plantilla" no dice nada, y el responsable solo aporta si no eres tú. */
function projectMetaLine(a,p){
  const tpl=/^Vacío/.test(String(p.template||""))?"":String(p.template||"");
  const resp=(p.responsible && deburr(p.responsible)!==deburr(a&&a.name))?p.responsible:"";
  // "Creatividad · Mural" con categoría "Mural" no debe leerse "Mural · Mural".
  const seen=new Set();
  return [...tpl.split(" · "), p.category, resp].map(x=>String(x||"").trim()).filter(x=>{ const k=deburr(x); if(!k||seen.has(k)) return false; seen.add(k); return true; }).map(esc).join(" · ");
}
/* Ubicación del trabajo (Ciudad, Comuna) — para mapear dónde está cada
   cotización y cada mural. */
function projectLocation(p){
  return [p.city,p.comuna].map(x=>String(x||"").trim()).filter(Boolean).join(", ");
}
function openProjectRecord(context){
  state.projectContext=context||null;
  openRecord("proyecto");
}
/* TALLER — portada/resumen de la morada: un panel por sub-pestaña
   (Proyectos, Vínculos, Cotizador, Raíz) con acceso directo a cada una. */
function tallerSaludo(){ const h=new Date().getHours(); return h<6?"Buenas noches":h<13?"Buenos días":h<20?"Buenas tardes":"Buenas noches"; }
/* vTaller (Resumen del Taller, con el mapa de Chile) vive en dashboard.js. */
/* Una fecha sin hora ("2026-10-01") se arma como día local. new Date() la lee
   como medianoche UTC y en Chile retrocede un día: toda entrega aparecía un día
   antes en las tarjetas, el resumen y la ficha. */
function tallerDate(d){ try{ const s=String(d||""), m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const x=m?new Date(+m[1],+m[2]-1,+m[3]):new Date(d); if(isNaN(x)) return s;
  return x.toLocaleDateString("es-CL",{day:"numeric",month:"short"}); }catch(e){ return String(d); } }

/* ===========================================================
   TAREAS — Lista / Kanban. Conectadas al Alma (privadas).
   =========================================================== */
const TASK_STATES=["Pendiente","En proceso","Bloqueada","Finalizada","Archivada"];
function taskPrioClass(pr){ return ({"Baja":"pr-baja","Media":"pr-media","Alta":"pr-alta","Urgente":"pr-urg"})[pr||"Media"]||"pr-media"; }
function taskStateClass(st){ return ({"Pendiente":"ts-pend","En proceso":"ts-proc","Bloqueada":"ts-block","Finalizada":"ts-fin","Archivada":"ts-arch"})[st||"Pendiente"]||"ts-pend"; }
async function setTaskStatus(i, st){ const a=me(); const t=(a.tasks||[])[i]; if(!t) return; t.st=st;
  if(a.live && t._id){ try{ await Cloud.updateRow("tasks",t._id,{status:st}); }catch(e){ alert("No se pudo actualizar: "+(e.message||e)); } }
  save(); renderView(); }
function vTareas(a){
  const tasks=a.tasks||[]; const view=state.tareaView==="kanban"?"kanban":"lista";
  const head=`<div class="card s12"><div class="section-title"><h2>Tareas</h2><div class="spacer"></div>
      <span class="muted" style="font-size:12.5px">${tasks.length}</span>
      <div class="seg"><button class="seg-b ${view==='lista'?'on':''}" data-tareaview="lista">Lista</button><button class="seg-b ${view==='kanban'?'on':''}" data-tareaview="kanban">Kanban</button></div>
      <button class="btn sm ph-new" data-add="tarea">＋ Nueva tarea</button></div></div>`;
  if(!tasks.length){
    return `<div class="grid">${head}<div class="card s12"><p class="muted">Sin tareas todavía. Crea la primera con el botón ＋.</p></div></div>
      <button class="fab" data-add="tarea" title="Nueva Tarea">＋<span>Nueva Tarea</span></button>`;
  }
  let body;
  if(view==="kanban"){
    const cols=TASK_STATES.slice(0,4);
    body=`<div class="card s12"><div class="kanban tk-kanban">${cols.map(st=>{ const items=tasks.map((t,i)=>({t,i})).filter(o=>(o.t.st||"Pendiente")===st);
      return `<div class="kcol"><div class="kcol-h">${st.toUpperCase()}<span>${items.length||""}</span></div>
        ${items.map(({t,i})=>`<div class="tk-card"><div class="tk-top"><span class="tk-prio ${taskPrioClass(t.pr)}"></span><b>${esc(t.t)}</b></div>
          ${(t.project||t.due)?`<small class="muted">${[t.project?esc(t.project):"",t.due?("⌛ "+esc(tallerDate(t.due))):""].filter(Boolean).join(" · ")}</small>`:""}
          <select class="tk-status" data-tstatus="${i}">${TASK_STATES.map(s=>`<option ${s===(t.st||"Pendiente")?'selected':''}>${s}</option>`).join("")}</select>
          <div class="kacts">${acts("tarea",i)}</div></div>`).join("")||`<div class="kempty">—</div>`}
      </div>`; }).join("")}</div></div>`;
  } else {
    const order={"Urgente":0,"Alta":1,"Media":2,"Baja":3};
    const sorted=tasks.map((t,i)=>({t,i})).sort((x,y)=>{ const fx=x.t.st==="Finalizada"||x.t.st==="Archivada"?1:0, fy=y.t.st==="Finalizada"||y.t.st==="Archivada"?1:0; if(fx!==fy) return fx-fy; return (order[x.t.pr]??2)-(order[y.t.pr]??2); });
    body=`<div class="card s12">${sorted.map(({t,i})=>`<div class="tk-row">
        <button class="tk-check ${t.st==="Finalizada"?'on':''}" data-tdone="${i}" title="Marcar finalizada">${t.st==="Finalizada"?"✓":""}</button>
        <span class="tk-prio ${taskPrioClass(t.pr)}" title="${esc(t.pr||"Media")}"></span>
        <div class="grow"><b style="${t.st==="Finalizada"?'text-decoration:line-through;opacity:.6':''}">${esc(t.t)}</b>${(t.project||t.due)?`<br><small class="muted">${[t.project?esc(t.project):"",t.due?("⌛ "+esc(tallerDate(t.due))):""].filter(Boolean).join(" · ")}</small>`:""}</div>
        <span class="tk-badge ${taskStateClass(t.st)}">${esc(t.st||"Pendiente")}</span>
        ${acts("tarea",i)}
      </div>`).join("")}</div>`;
  }
  return `<div class="grid">${head}${body}</div><button class="fab" data-add="tarea" title="Nueva Tarea">＋<span>Nueva Tarea</span></button>`;
}
/* Marcar finalizada / reabrir desde la lista. */
function toggleTaskDone(i){ const a=me(); const t=(a.tasks||[])[i]; if(!t) return; setTaskStatus(i, t.st==="Finalizada"?"Pendiente":"Finalizada"); }
/* Etapa → clase de color del badge. */
function projStageClass(st){ const s=flowOf(st);
  return ({"Cotizando":"st-cot","Aprobado":"st-apr","En producción":"st-pro","Revisión":"st-rev","Entregado":"st-ent","Cerrado":"st-cer"})[s]||"st-cot"; }
function projectLate(p){ const s=flowOf(p.st); return !!(p.due && p.due<isoDay(new Date()) && s!=="Entregado" && s!=="Cerrado"); }
/* La plata de una tarjeta en una línea: lo cotizado si aún no se aprueba; lo
   abonado y lo que falta si ya se aprobó; "Pagado" cuando no falta nada. */
function projectMoneyChips(p){
  const f=projectMoney(p);
  if(!f.budget && !f.paid) return "";
  if(!projectAprobado(p)) return `<span>Cotizado ${esc(money(f.budget))}</span>`;
  if(!f.budget) return `<span>Abonado ${esc(money(f.paid))}</span>`;
  if(f.balance<=0) return `<span class="pm-ok">Pagado ✓</span>`;
  return `<span>Abonado ${esc(money(f.paid))}</span><span class="pm-due">Saldo ${esc(money(f.balance))}</span>`;
}
/* Solo se marca el contexto cuando no es el tuyo: "Mi Taller" en cada tarjeta
   era ruido, un Clan o un Santuario sí conviene verlo. */
function projectCtxMark(a,p){ return projectContext(p)==="Personal" ? "" : projectContextBadge(a,p); }
/* ---- Barra de filtros de Proyectos ----
   Una sola fila: buscar, qué mostrar, periodo, estado y «Más filtros».
   Lo que está puesto se ve como chips que se quitan con un toque. */
const MESES_ES=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
function projPeriodValue(){
  const d=state.projDetailFilter||{};
  if(!d.desde && !d.hasta) return state.projPeriodCustom?"custom":"todo";
  /* Lo que se eligió manda: el 30 de septiembre «Septiembre 2026», «Este mes»
     y «Últimos 30 días» son el mismo tramo, y el menú debe decir el elegido. */
  const sel=state.projPeriodSel;
  if(sel && sel!=="custom"){ const r=sel.startsWith("m:")?monthBounds(sel.slice(2)):periodRange(sel); if(r.desde===d.desde && r.hasta===d.hasta) return sel; }
  if(state.projPeriodCustom) return "custom";
  const k=periodPreset(d.desde||"",d.hasta||"");
  if(k!=="custom") return k;
  const m=periodMonth(d.desde||"",d.hasta||"");
  return m?"m:"+m:"custom";
}
/* Los meses que de verdad tienen trabajos (por la fecha elegida), del más nuevo al más viejo. */
function projMesesOpciones(all){
  const campo=projectDateField();
  const set=new Set(all.map(p=>projectDate(p,campo).slice(0,7)).filter(Boolean));
  const cur=projPeriodValue(); if(cur.startsWith("m:")) set.add(cur.slice(2));
  return [...set].sort().reverse().slice(0,18).map(ym=>{ const [y,m]=ym.split("-"); return [ym, MESES_ES[+m-1]+" "+y]; });
}
/* Cuántos de los filtros escondidos en «Más filtros» están puestos. */
function projectMoreCount(){ const d=state.projDetailFilter||{}; return ["template","category","responsible","comuna"].filter(k=>d[k]).length; }
function projectMoreFilters(ps){
  const d=state.projDetailFilter||{};
  const lista=f=>[...new Set(ps.map(f).map(x=>String(x||"").trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y,"es"));
  const sel=(k,label,vals)=>vals.length||d[k]?`<label class="ph-f"><span>${label}</span><select data-projfilter2="${k}"><option value="">Todas</option>${vals.map(x=>`<option value="${esc(x)}" ${d[k]===x?"selected":""}>${esc(x)}</option>`).join("")}</select></label>`:"";
  const campos=[
    sel("category","Categoría",lista(p=>p.category)),
    sel("comuna","Comuna",lista(p=>p.comuna)),
    sel("responsible","Responsable",lista(p=>p.responsible||p.owner)),
    sel("template","Plantilla",lista(p=>p.template))
  ].join("");
  return `<div class="ph-adv-in">${campos||`<span class="muted" style="font-size:12.5px">Tus unidades aún no tienen categoría, comuna ni responsable para filtrar.</span>`}
    <label class="ph-f"><span>El periodo cuenta por</span><select data-projfilter2="dateField">${PROJECT_DATE_FIELDS.map(f=>`<option value="${f.k}" ${projectDateField()===f.k?'selected':''}>Fecha de ${f.t.toLowerCase()} · ${esc(f.d)}</option>`).join("")}</select></label></div>`;
}
function projectActiveChips(n, total, buscando){
  const d=state.projDetailFilter||{}, out=[];
  const chip=(k,t)=>out.push(`<button class="ph-chip" data-projchip="${k}" aria-label="Quitar filtro ${esc(t)}">${esc(t)}<i aria-hidden="true">✕</i></button>`);
  const ctx={personal:"Mi Taller",clan:"Clanes",cerrados:"Cerrados",archivados:"Archivados"}[state.projFilter||""];
  if(ctx) chip("ctx",ctx);
  if(d.desde||d.hasta){
    const pv=projPeriodValue(), campo=(PROJECT_DATE_FIELDS.find(x=>x.k===projectDateField())||{}).t||"";
    const t=pv.startsWith("m:")?(()=>{ const [y,m]=pv.slice(2).split("-"); return MESES_ES[+m-1]+" "+y; })()
      :({"7d":"Últimos 7 días","30d":"Últimos 30 días",mes:"Este mes",ano:"Este año"})[pv]||periodWords(d.desde,d.hasta);
    chip("periodo",t+" · "+campo.toLowerCase());
  }
  if(d.status) chip("status",d.status);
  for(const [k,l] of [["category",""],["comuna","⌖ "],["responsible",""],["template",""]]) if(d[k]) chip(k,l+d[k]);
  if(buscando) return `<div class="ph-chips"><span class="ph-note">Buscando <b>${esc(state.projQuery)}</b> en las ${total} unidades, también cerradas y archivadas.</span><button class="ph-clear" data-projqclear>Borrar búsqueda</button></div>`;
  if(!out.length) return "";
  const ocultas=total-n;
  return `<div class="ph-chips">${out.join("")}<button class="ph-clear" data-projclear>Limpiar todo</button>${ocultas>0?`<span class="ph-note">${n} de ${total} unidades</span>`:""}</div>`;
}
function vProyectos(a){
  // Vista de detalle cuando hay un proyecto abierto.
  if(state.projOpen!=null && a.projects[state.projOpen]) return vProyectoDetalle(a, state.projOpen);
  if(state.projFilter==="papelera") return vPapeleraProyectos(a);
  const view=state.projView||"tarjetas"; const all=a.projects||[];
  const q=String(state.projQuery||"").trim(), buscando=!!q;
  const entries=buscando
    ? all.map((p,i)=>({p,i})).filter(x=>projectMatchesQuery(x.p))
    : all.map((p,i)=>({p,i})).filter(x=>projectVisibleForFilter(a,x.p)).filter(x=>projectMatchesDetail(x.p));
  const ps=entries.map(x=>x.p);
  const summary=projectSummary(ps);
  const pagadoPct=summary.totalBudget>0?Math.round(summary.totalPaid/summary.totalBudget*100):0;
  /* El dinero en una franja, dentro de la misma tarjeta: antes eran cuatro
     tarjetas sueltas sobre los filtros y la pantalla empezaba por los montos. */
  const stat=(cls,v,k,s)=>`<div class="ph-stat"><span>${k}</span><b class="${cls}">${v}</b><small>${s}</small></div>`;
  const summaryCards=`<div class="ph-stats">
      ${stat("ph-cot",money(summary.enCotizacion),"En cotización",summary.nCotizando?`${summary.nCotizando} esperando aprobación`:"Nada esperando")}
      ${stat("",money(summary.totalBudget),"Contratado",summary.nAprobados?`${summary.nAprobados} aprobada${summary.nAprobados===1?"":"s"}`:"Sin aprobadas")}
      ${stat("ph-ok",money(summary.totalPaid),"Abonado",summary.totalBudget?`${pagadoPct}% de lo contratado`:"—")}
      ${stat("ph-due",money(summary.balance),"Saldo pendiente","De las aprobadas")}
    </div>`;
  const fab=`<button class="fab" data-addproject="Personal" title="Nueva unidad" aria-label="Nueva unidad">＋<span>Nueva unidad</span></button>`;
  const segBtn=(k,t,ic)=>`<button class="seg-b ${view===k?'on':''}" data-projview="${k}" title="${t}" aria-label="Ver como ${t}">${ic}<span>${t}</span></button>`;
  const fOpen=!!state.projFiltersOpen;
  const d=state.projDetailFilter||{};
  const opt=(v,t,cur)=>`<option value="${esc(v)}" ${v===cur?"selected":""}>${esc(t)}</option>`;
  const ctx=state.projFilter||"todos";
  const nPap=(a.projectsTrash||[]).length;
  const CTX=[["todos","Activos"],["personal","Mi Taller"],["clan","Clanes"],["cerrados","Cerrados"],["archivados","Archivados"],["papelera",`Eliminados${nPap?` (${nPap})`:""}`]];
  const per=projPeriodValue();
  const meses=projMesesOpciones(all);
  const toolbar=`<div class="ph-bar">
      <label class="ph-q"><span aria-hidden="true">⌕</span><input class="proj-search" type="search" data-projquery placeholder="Buscar por nombre, cliente o comuna" value="${esc(q)}" autocomplete="off" enterkeyhint="search"></label>
      <div class="ph-sels">
        <select class="ph-sel ${ctx!=="todos"?"on":""}" data-projctx aria-label="Mostrar">${CTX.map(([k,t])=>opt(k,t,ctx)).join("")}</select>
        <select class="ph-sel ${per!=="todo"?"on":""}" data-projperiod aria-label="Periodo">
          ${opt("todo","Cualquier fecha",per)}${opt("7d","Últimos 7 días",per)}${opt("30d","Últimos 30 días",per)}${opt("mes","Este mes",per)}${opt("ano","Este año",per)}
          ${meses.length?`<optgroup label="Por mes">${meses.map(([k,t])=>opt("m:"+k,t,per)).join("")}</optgroup>`:""}
          ${opt("custom","Elegir fechas…",per)}</select>
        <select class="ph-sel ${d.status?"on":""}" data-projfilter2="status" aria-label="Estado">${opt("","Estado",d.status||"")}${FLOW.map(x=>opt(x,x,d.status||"")).join("")}</select>
        <button type="button" class="ph-more ${fOpen?'on':''} ${projectMoreCount()?'has':''}" data-projftoggle aria-expanded="${fOpen}">${ANIMA_ICON("config","")}<span>Más filtros</span>${projectMoreCount()?`<i>${projectMoreCount()}</i>`:""}</button>
      </div>
    </div>
    ${per==="custom"?`<div class="ph-fechas"><label><span>Desde</span><input type="date" data-projfilter2="desde" value="${esc(d.desde||"")}"></label><label><span>Hasta</span><input type="date" data-projfilter2="hasta" value="${esc(d.hasta||"")}"></label></div>`:""}
    <div class="ph-adv"${fOpen?"":" hidden"}>${projectMoreFilters(all)}</div>`;
  const chips=projectActiveChips(ps.length, all.length, buscando);
  const head=`<div class="card s12 proj-head">
      <div class="ph-top">
        <div class="ph-title"><h2>Proyectos</h2><span class="ph-count">${ps.length} ${ps.length===1?"unidad":"unidades"}${ps.length?` · avance promedio ${summary.avgPct}%`:""}</span></div>
        <div class="seg ph-views">${segBtn("tarjetas","Tarjetas","▦")}${segBtn("lista","Lista","☰")}${segBtn("kanban","Kanban","▥")}</div>
        <button class="btn sm ph-new" data-addproject="Personal">＋ Nueva unidad</button>
      </div>
      ${toolbar}${chips}${summaryCards}</div>`;
  if(!ps.length){
    const hasProjects=all.length>0;
    const vacio=buscando
      ? `Ninguna de tus ${all.length} unidades dice <b>${esc(q)}</b>. Puede estar escrito de otra forma, o la comuna quedó vacía al crearla.`
      : (hasProjects?"Hay proyectos guardados, pero el filtro actual no los muestra. Limpia filtros o revisa Cerrados y Archivados.":"No hay unidades todavía. Crea la primera con <b>＋ Nueva unidad</b>.");
    return `<div class="grid">${head}<div class="card s12"><p class="muted">${vacio}</p>${buscando?`<button class="btn sm secondary" data-projqclear>Borrar búsqueda</button>`:(hasProjects?`<button class="btn sm secondary" data-projclear>Limpiar filtros</button>`:"")}</div></div>${fab}`;
  }
  const pct=p=>clampPct(p.pct);
  const dueTxt=p=>p.due?`<span class="${projectLate(p)?'pd-late':''}">⌛ ${esc(tallerDate(p.due))}</span>`:`<span>Sin fecha</span>`;
  const metaOf=p=>[projectMetaLine(a,p), projectLocation(p)?"⌖ "+esc(projectLocation(p)):""].filter(Boolean).join(" · ");
  let body;
  if(view==="lista"){
    body=`<div class="card s12 proj-list">${entries.map(({p,i})=>`<div class="tk-row proj-litem ${p.color?'has-pc':''}"${projColorAttrs(p)} data-projopen="${i}" role="button" tabindex="0">
        <span class="proj-badge ${projStageClass(p.st)}">${esc(flowOf(p.st))}</span>
        <div class="grow"><b>${esc(p.t)}</b> ${projectCtxMark(a,p)}<small class="muted pl-meta">${esc(p.client||"Sin vínculo")}${metaOf(p)?" · "+metaOf(p):""}</small></div>
        <div class="pl-right"><b>${p.budget?esc(money(p.budget)):"—"}</b><small class="muted">${dueTxt(p)} · ${pct(p)}%</small>
          <div class="proj-bar"><span style="width:${pct(p)}%"></span></div></div>
      </div>`).join("")}</div>`;
  } else if(view==="kanban"){
    const cols=FLOW.map(s=>({s,items:[]}));
    entries.forEach(({p,i})=>{ const col=cols.find(c=>c.s===flowOf(p.st)); (col||cols[0]).items.push({p,i}); });
    body=`<div class="card s12 proj-kanban"><div class="kanban">${cols.map(c=>`<div class="kcol"><div class="kcol-h">${c.s.toUpperCase()}<span>${c.items.length||""}</span></div>
        ${c.items.map(({p,i})=>`<div class="kcard ${p.color?'has-pc':''}" data-projopen="${i}" style="cursor:pointer${p.color?`;--pc:${esc(p.color)}`:''}">
          <b>${esc(p.t)}</b><small>${esc(p.client||"Sin vínculo")}</small>${projectLocation(p)?`<small>⌖ ${esc(projectLocation(p))}</small>`:""}
          ${projectMoneyChips(p)?`<div class="proj-money">${projectMoneyChips(p)}</div>`:""}
          <div class="proj-bar" style="margin-top:9px"><span style="width:${pct(p)}%"></span></div>
          <select class="kstatus" data-pstatus="${i}" aria-label="Estado">${FLOW.map(s=>`<option ${s===flowOf(p.st)?'selected':''}>${s}</option>`).join("")}</select>
        </div>`).join("")||`<div class="kempty">—</div>`}
      </div>`).join("")}</div></div>`;
  } else {
    body=`<div class="proj-grid s12">${entries.map(({p,i})=>`<button class="proj-card ${p.color?'has-pc':''}"${projColorAttrs(p)} data-projopen="${i}">
        <div class="proj-top"><b>${esc(p.t)}</b><span class="proj-badge ${projStageClass(p.st)}">${esc(flowOf(p.st))}</span></div>
        <div class="proj-client">${esc(p.client||"Sin vínculo")} ${projectCtxMark(a,p)}</div>
        ${metaOf(p)?`<div class="proj-loc">${metaOf(p)}</div>`:""}
        <div class="proj-bar"><span style="width:${pct(p)}%"></span></div>
        <div class="proj-foot"><span class="muted">${dueTxt(p)} · ${pct(p)}%</span><b>${p.budget?esc(money(p.budget)):""}</b></div>
        ${projectMoneyChips(p)?`<div class="proj-money">${projectMoneyChips(p)}</div>`:""}
      </button>`).join("")}</div>`;
  }
  return `<div class="grid">${head}${body}</div>${fab}`;
}
function vProyectoDetalle(a, i){
  const p=a.projects[i]; const pct=clampPct(p.pct), fin=projectMoney(p);
  const hist=Array.isArray(p.hist)?p.hist:[];
  const payPct=fin.budget>0?Math.min(100,Math.round(fin.paid/fin.budget*100)):0;
  const hoy=new Date().toISOString().slice(0,10);
  const tpl=(p.template&&!/^Vacío/.test(p.template))?p.template:"";
  const subLine=[p.client?"Cliente · "+p.client:"", tpl, projectLocation(p)?"⌖ "+projectLocation(p):"", projectOwner(a,p)].filter(Boolean).map(esc).join("  ·  ");
  const link=String(p.link||"").trim();
  const linkOk=/^https?:\/\//i.test(link);
  /* Cabecera: qué es, en qué estado está y cuánto falta, con las acciones a la
     vista. Antes Editar y Eliminar estaban al fondo de la ficha, bajo las
     fechas, y el estado y el avance había que buscarlos en otra tarjeta. */
  const head=`<div class="card s12 pd-head ${p.color?'has-pc':''}"${projColorAttrs(p)}>
      <div class="pd-bar">
        <button class="btn ghost sm" data-projback>← Proyectos</button>
        <div class="pd-acts">
          <button class="btn secondary sm" data-edit="proyecto:${i}">✎ Editar</button>
          <button class="btn ghost sm pd-del" data-del="proyecto:${i}" title="Eliminar esta unidad" aria-label="Eliminar esta unidad">🗑<span> Eliminar</span></button>
        </div>
      </div>
      <div class="pd-head-main">
        <h2 class="pd-title">${esc(p.t)}</h2>
        ${subLine?`<div class="pd-subline">${subLine}</div>`:""}
      </div>
      <div class="pd-ctrl">
        <label class="pd-ctl"><span class="pd-k">Estado</span>
          <select class="pd-select ${projStageClass(p.st)}" data-pstatus="${i}">${FLOW.map(s=>`<option ${s===flowOf(p.st)?'selected':''}>${s}</option>`).join("")}</select></label>
        <div class="pd-ctl pd-prog"><div class="pd-prog-h"><span class="pd-k">Avance del trabajo</span><b data-pct-label="${i}">${pct}%</b></div>
          <input class="kpct" data-pct="${i}" type="range" min="0" max="100" step="5" value="${pct}" aria-label="Avance del trabajo" style="--v:${pct}%"></div>
        <div class="pd-ctl pd-owe"><span class="pd-k">${fin.budget&&fin.balance===0?"Pagado":"Saldo pendiente"}</span>
          <b style="color:${fin.budget&&fin.balance>0?'var(--danger)':'var(--ok)'}">${fin.budget?esc(money(fin.balance)):"—"}</b>
          <small class="muted">${fin.budget?`${payPct}% pagado de ${esc(money(fin.budget))}`:"Sin valor total"}</small></div>
      </div>
    </div>`;
  // Ficha — los datos del trabajo, sus fechas y su historia.
  const pCli=(a.clients||[]).find(c=>(p.client_id&&c._id===p.client_id)||(p.client&&String(c.name||"").toLowerCase()===String(p.client).toLowerCase()));
  const pLead=(typeof leadDeProyecto==="function")?leadDeProyecto(p):null;
  const pWa=(typeof waBoton==="function")?waBoton((pCli&&pCli.phone)||(pLead&&pLead.phone),p.client,"sm"):"";
  const side=`<div class="card proj-info">
      ${pLead?leadOrigenHTML(pLead):""}
      <div class="pd-sec">Ficha</div>
      <div class="pd-grid2">
        <div><span class="pd-k">Contexto</span><b>${projectContextBadge(a,p)}</b></div>
        <div><span class="pd-k">Cliente</span><b>${esc(p.client||"—")}</b>${pWa?`<div style="margin-top:6px">${pWa}</div>`:""}</div>
        <div><span class="pd-k">Plantilla</span><b>${esc(tpl||"Sin plantilla")}</b></div>
        <div><span class="pd-k">Categoría</span><b>${esc(p.category||"—")}</b></div>
        <div><span class="pd-k">Responsable</span><b>${esc(p.responsible||"—")}</b></div>
        <div><span class="pd-k">Vínculo externo</span><b>${linkOk?`<a href="${esc(link)}" target="_blank" rel="noopener" style="color:inherit">Abrir ↗</a>`:"—"}</b></div>
        <div><span class="pd-k">Ciudad</span><b>${esc(p.city||"—")}</b></div>
        <div><span class="pd-k">Comuna</span><b>${esc(p.comuna||"—")}</b></div>
      </div>

      ${typeof leadAnunciosHTML==="function"?leadAnunciosHTML(a,p,pLead):""}
      ${typeof avRecordatoriosHTML==="function"?avRecordatoriosHTML(p):""}
      <div class="pd-sec">Fechas</div>
      <div class="pd-dates">
        ${PROJECT_DATE_FIELDS.map(f=>{
          const val=projectDate(p,f.k), src=projectDateSource(p,f.k);
          if(src!=="abono" && src!=="pago") return `<label class="pd-date"><span class="pd-k">${esc(f.t)}</span>
            <input type="date" data-pdate="${i}:${f.k}" value="${esc(val)}">
            ${src==="creacion"?`<small class="pd-hint">sin abonos: vale la creación</small>`:""}</label>`;
          return `<div class="pd-date"><span class="pd-k">${esc(f.t)}</span>
            <div class="pd-auto"><b>${esc(tallerDate(val))}</b><small>${src==="abono"?"primer abono":"pago total"}</small></div></div>`;
        }).join("")}
      </div>
      <details class="pd-help"><summary>¿De dónde salen estas fechas?</summary>
        <p>El <b>inicio</b> es el primer abono y la <b>entrega</b> es el pago que completa el total: los pone el dinero, no la mano. Sin abonos, el inicio vale la <b>creación</b> —así el trabajo viejo no se cae del mes— y puedes escribirlo a mano, igual que la creación. Se guardan al instante.</p></details>

      ${hist.length?`<div class="pd-sec">Historial de estado</div>
        <div class="pd-hist">${hist.slice(-5).reverse().map(h=>`<div class="pd-hist-row"><span class="proj-badge ${projStageClass(h.st)}">${esc(h.st)}</span><small class="muted">${h.at?esc(tallerDate(h.at)):""}</small></div>`).join("")}</div>`:""}
      ${p.desc?`<div class="pd-sec">Entregables / notas</div><p style="margin:0;font-size:14px;line-height:1.55">${esc(p.desc)}</p>`:""}
      <div class="pd-sec">Color de la tarjeta</div>
      ${projColorPicker(p,i)}
    </div>`;
  // Abonos & Pagos — historial de pagos parciales del trabajo.
  const ab=projectAbonos(p);
  const half=Math.round(fin.balance/2);
  const abonoRow=(x,j)=>`<div class="row"><span style="color:var(--ok);font-size:16px">✦</span>
      <div class="grow"><b>${money(+x.a||0)}</b><br><small class="muted">${[x.on?tallerDate(x.on):"",x.method,x.note].filter(Boolean).map(esc).join(" · ")||"—"}</small></div>
      ${j!=null?`<button class="ia" data-abdel="${i}:${j}" title="Eliminar abono" aria-label="Eliminar abono">✕</button>`:""}</div>`;
  const abonos=`<div class="card proj-pay">
      <div class="section-title"><h2 style="font-size:15px">Abonos & Pagos</h2><div class="spacer"></div>
        <span class="pill ${fin.budget&&fin.balance===0?'gold':''}">${fin.budget?(fin.balance===0?"Pagado ✓":payPct+"% pagado"):"Sin valor total"}</span></div>
      <div class="pd-grid3" style="margin-bottom:8px">
        <div><span class="pd-k">Valor total</span><b>${fin.budget?esc(money(fin.budget)):"—"}</b></div>
        <div><span class="pd-k">Abonado</span><b style="color:var(--ok)">${esc(money(fin.paid))}</b></div>
        <div><span class="pd-k">Saldo</span><b style="color:${fin.balance>0?'var(--danger)':'var(--ok)'}">${fin.budget?esc(money(fin.balance)):"—"}</b></div>
      </div>
      <div class="proj-bar" style="height:9px;margin:0 0 14px"><span style="width:${payPct}%;background:linear-gradient(90deg,#3a8a5f,#2e7d52)"></span></div>
      ${ab.length?ab.map((x,j)=>abonoRow(x,j)).join("")
        :(+p.paid>0?abonoRow({a:+p.paid,note:"Abono registrado antes del historial"},null)
        :`<p class="muted" style="font-size:13px">Aún no registras abonos para este trabajo.</p>`)}
      <div class="ab-form">
        <div class="field"><label for="ab_amount">Monto</label><input id="ab_amount" type="number" inputmode="numeric" min="0" step="1000" placeholder="0"></div>
        <div class="field"><label for="ab_date">Fecha</label><input id="ab_date" type="date" value="${hoy}"></div>
        <div class="field"><label for="ab_method">Método</label><select id="ab_method"><option value="">—</option><option>Transferencia</option><option>Efectivo</option><option>Tarjeta</option><option>Otro</option></select></div>
        <div class="field"><label for="ab_note">Nota</label><input id="ab_note" placeholder="Opcional"></div>
      </div>
      <div class="ab-btns">
        <button class="btn sm" data-abadd="${i}">＋ Registrar abono</button>
        ${fin.budget&&fin.balance>0?`<button class="btn ghost sm" data-abfill="${fin.balance}">Saldo total (${money(fin.balance)})</button>${half>0?`<button class="btn ghost sm" data-abfill="${half}">50% (${money(half)})</button>`:""}`:""}
      </div>
      <p class="muted" style="font-size:11.5px;margin:10px 0 0">Cada abono se refleja solo en tu Raíz, en el mes de su fecha.</p>
    </div>`;
  // Control del proceso — etapas del trabajo (checklist).
  const ck=projectChecklist(p); const ckDone=ck.filter(x=>x.done).length;
  const ckGroup=String(p.template||"").split(" · ")[0]||"Vacío";
  const proceso=`<div class="card proj-process">
      <div class="section-title"><h2 style="font-size:15px">Control del proceso</h2><div class="spacer"></div>
        <span class="pill ${ck.length&&ckDone===ck.length?'gold':''}">${ck.length?ckDone+" / "+ck.length+" etapas":"Sin etapas"}</span></div>
      ${ck.length?`<div class="proj-bar" style="height:8px;margin:0 0 12px"><span style="width:${Math.round(ckDone/ck.length*100)}%"></span></div>`:""}
      ${ck.map((x,j)=>`<div class="row ck-row"><button class="task-dot" data-cktoggle="${i}:${j}" style="--tc:${x.done?'#3a8a5f':'#c0703a'}" title="Marcar etapa" aria-label="Marcar etapa">${x.done?'✓':''}</button>
          <div class="grow"><b style="${x.done?'text-decoration:line-through;opacity:.55':''}">${esc(x.t)}</b></div>
          <button class="ia" data-ckdel="${i}:${j}" title="Eliminar etapa" aria-label="Eliminar etapa">✕</button></div>`).join("")
        ||`<p class="muted" style="font-size:13px">Divide este trabajo en etapas para saber siempre dónde está.</p>`}
      <div class="ck-add">
        <input id="ck_new" placeholder="Nueva etapa (ej: Aprobación del boceto)" enterkeyhint="done">
        <button class="btn sm" data-ckadd="${i}">＋ Etapa</button>
      </div>
      ${!ck.length?`<button class="btn secondary sm" data-ckseed="${i}" style="margin-top:10px">✦ Usar etapas sugeridas${ckGroup!=="Vacío"?` (${esc(ckGroup)})`:""}</button>`:""}
      <p class="muted" style="font-size:11.5px;margin:10px 0 0">Al completar etapas, el avance % del trabajo se actualiza solo.</p>
    </div>`;
  const files=`<div class="card proj-files">
      <div class="section-title"><h2 style="font-size:15px">Archivos & Comentarios</h2></div>
      <div class="pd-soon"><span class="pd-soon-ico">❏</span>
        <p>Aquí vivirán las <b>imágenes, PDFs, videos y comentarios</b> del proyecto.<br>Se conectará con <b>Biblioteca</b> en la siguiente fase del Taller.</p>
        <button class="btn ghost sm" data-go="biblioteca">Ir a Biblioteca →</button></div>
    </div>`;
  /* Dos columnas que no se esperan entre sí: a la izquierda lo que se hace
     (cobrar, avanzar), a la derecha la ficha. En el teléfono va primero lo que
     se hace. */
  return `<div class="grid">${head}
    <div class="s12 pd-cols"><div class="pd-main">${abonos}${proceso}${files}</div><aside class="pd-side">${side}</aside></div>
  </div>`;
}
/* Parcha el proyecto en la nube con reintento a un parche mínimo si el
   esquema no tiene aún las columnas nuevas. */
async function patchProject(p, patch, fallback){
  const a=me(); if(!(a.live && p._id)) return;
  try{ await Cloud.updateRow("projects", p._id, patch); }
  catch(e){
    if(fallback){ try{ await Cloud.updateRow("projects", p._id, fallback); return; }catch(_){} }
    alert("No se pudo sincronizar el proyecto: "+(e.message||e));
  }
}
async function setProjectStatus(i,st){
  const a=me(); const p=a.projects[i]; if(!p) return; p.st=st;
  if(!Array.isArray(p.hist)) p.hist=[];
  if(!p.hist.length || p.hist[p.hist.length-1].st!==st) p.hist.push({ st, at:new Date().toISOString().slice(0,10) });
  await patchProject(p, {status:st, history:p.hist}, {status:st});
  if(typeof leadTrasProyecto==="function") await leadTrasProyecto(p);   // Centro de clientes: aprobado → ganada
  save(); renderAll();
}
const PROJECT_DATE_COLUMN={created:"created_at",start:"started_at",due:"due_at"};
/* Cambiar la fecha de un trabajo —también de uno ya entregado o cerrado—, que
   es lo que permite ordenarlos por el mes al que de verdad corresponden: la
   creación en la base es el día en que se anotó, no el día en que se hizo.

   Inicio y entrega son fechas sin hora y se guardan tal cual. La creación es
   timestamptz: guardar "2026-03-15" a secas lo deja a medianoche UTC y en
   Chile se lee como el 14. Por eso se ancla al mediodía UTC, que cae en el
   mismo día del calendario en todo el huso donde vive ANIMA. */
async function setProjectDate(i,campo,valor){
  const a=me(); const p=a.projects[i]; if(!p) return;
  const col=PROJECT_DATE_COLUMN[campo]; if(!col) return;
  const dia=String(valor||"").slice(0,10);
  p[campo]= campo==="created" ? (dia?dia+"T12:00:00Z":"") : dia;
  await patchProject(p, {[col]: dia ? (campo==="created"?dia+"T12:00:00Z":dia) : null});
  save(); renderAll();
}
async function updateProjectField(i,field,value){
  const a=me(); const p=a.projects[i]; if(!p) return;
  if(field==="pct") value=clampPct(value);
  p[field]=value;
  await patchProject(p, {[field]:value});
  save(); renderAll();
}
function previewProjectField(i,field,value){
  const a=me(); const p=a.projects[i]; if(!p) return;
  if(field==="pct"){
    const pct=clampPct(value);
    p.pct=pct;
    document.querySelectorAll(`.kpct[data-pct="${i}"]`).forEach(el=>{ el.style.setProperty("--v",pct+"%"); });
    document.querySelectorAll(`[data-pct-label="${i}"]`).forEach(el=>{ el.textContent=pct+"%"; });
    document.querySelectorAll(`[data-pct-bar="${i}"]`).forEach(el=>{ el.style.width=pct+"%"; });
  }
}
/* --- Abonos: registrar / eliminar pagos parciales de un trabajo --- */
async function addProjectAbono(i){
  const a=me(); const p=a.projects[i]; if(!p) return;
  const g=id=>document.getElementById(id);
  const amt=Math.round(+(g("ab_amount")||{}).value||0);
  if(amt<=0){ alert("Ingresa un monto mayor a 0."); return; }
  const on=(g("ab_date")||{}).value||new Date().toISOString().slice(0,10);
  const method=(g("ab_method")||{}).value||"";
  const note=String((g("ab_note")||{}).value||"").trim();
  migrateLegacyPaid(p);
  p.abonos.push({ a:amt, on, method, note });
  p.paid=projectPaidTotal(p);
  await patchProject(p, {payments:p.abonos, paid:p.paid}, {paid:p.paid});
  save(); renderAll();
}
async function delProjectAbono(i,j){
  const a=me(); const p=a.projects[i]; if(!p||!Array.isArray(p.abonos)) return;
  const x=p.abonos[j]; if(!x) return;
  if(!confirm("¿Eliminar el abono de "+money(+x.a||0)+"?")) return;
  p.abonos.splice(j,1);
  p.paid=projectPaidTotal(p);
  await patchProject(p, {payments:p.abonos, paid:p.paid}, {paid:p.paid});
  save(); renderAll();
}
/* --- Control del proceso: etapas (checklist) por trabajo --- */
const PROCESS_SUGGESTIONS={
  Creatividad:["Boceto / diseño","Aprobación del cliente","Materiales listos","Producción","Detalles y acabado","Entrega"],
  Empresa:["Brief","Propuesta enviada","Aprobación","Ejecución","Cierre"],
  Educación:["Planificación","Preparación de material","Sesión / clase","Evaluación","Informe final"],
  Administración:["Borrador","Revisión","Firmas / aprobación","Archivo"],
  Tecnología:["Definición","Desarrollo","Pruebas","Revisión","Publicación"],
  Vacío:["Inicio","En desarrollo","Revisión","Entrega"]
};
function projectChecklist(p){ return Array.isArray(p.checklist)?p.checklist:[]; }
function checklistPct(p){ const c=projectChecklist(p); if(!c.length) return null; return Math.round(c.filter(x=>x.done).length/c.length*100); }
async function saveChecklist(p, alsoPct){
  const patch={checklist:p.checklist}; let fallback=null;
  if(alsoPct){ const cp=checklistPct(p); if(cp!=null){ p.pct=cp; patch.pct=cp; fallback={pct:cp}; } }
  await patchProject(p, patch, fallback);
  save(); renderAll();
}
async function addChecklistStep(i){
  const a=me(); const p=a.projects[i]; if(!p) return;
  const el=document.getElementById("ck_new"); const t=String(el&&el.value||"").trim();
  if(!t) return;
  if(!Array.isArray(p.checklist)) p.checklist=[];
  p.checklist.push({ t, done:false });
  await saveChecklist(p, true);
}
async function toggleChecklistStep(i,j){
  const a=me(); const p=a.projects[i]; const it=projectChecklist(p)[j]; if(!it) return;
  it.done=!it.done;
  await saveChecklist(p, true);
}
async function delChecklistStep(i,j){
  const a=me(); const p=a.projects[i]; if(!p||!Array.isArray(p.checklist)||!p.checklist[j]) return;
  p.checklist.splice(j,1);
  await saveChecklist(p, true);
}
async function seedChecklist(i){
  const a=me(); const p=a.projects[i]; if(!p) return;
  const group=String(p.template||"").split(" · ")[0]||"Vacío";
  p.checklist=(PROCESS_SUGGESTIONS[group]||PROCESS_SUGGESTIONS["Vacío"]).map(t=>({t,done:false}));
  await saveChecklist(p, true);
}

/* --- Finanzas --- */
// Mes (AAAA-MM) de una entrada: usa la fecha, o el periodo si está bien formado.
function finMonthKey(x){ if(x.on&&/^\d{4}-\d{2}/.test(x.on)) return x.on.slice(0,7); if(x.d&&/^\d{4}-\d{2}/.test(x.d)) return x.d.slice(0,7); return ""; }
function finFmtMonth(k){ try{ return new Date(k+"-01T00:00").toLocaleDateString("es-CL",{month:"short",year:"numeric"}); }catch(e){ return k; } }
function isEstimatedProjectIncome(x){
  return String(x.t||"").startsWith("Proyecto: ") && String(x.cat||"").startsWith("Proyecto");
}
function projectPaidIncome(a){
  const period=new Date().toISOString().slice(0,7);
  const out=[];
  (a.projects||[]).forEach((p,i)=>{
    const ab=projectAbonos(p);
    if(ab.length){
      ab.forEach(x=>{
        const amt=Math.max(0,+x.a||0); if(amt<=0) return;
        out.push({ _projectPaid:true, _projectIndex:i, t:"Abono: "+(p.t||"Proyecto"), a:amt,
          on:x.on||"", d:(String(x.on||"").slice(0,7))||period, cat:"Abonos de proyectos",
          method:x.method||"", notes:[p.client||"",x.note||""].filter(Boolean).join(" · ") });
      });
    } else {
      const paid=Math.max(0,+p.paid||0);
      if(paid>0) out.push({ _projectPaid:true, _projectIndex:i, t:"Abono: "+(p.t||"Proyecto"), a:paid, d:period, cat:"Abonos de proyectos", notes:p.client||"" });
    }
  });
  return out;
}
function rootIncome(a){
  const manual=(a.finance.income||[]).filter(x=>!isEstimatedProjectIncome(x));
  return manual.concat(projectPaidIncome(a));
}
/* --- Etiquetas de categoría (Raíz) ---
   Guían y ordenan: primero las categorías que el Alma ya usa (sólidas),
   luego sugerencias (punteadas). Elegir una etiqueta evita duplicados
   tipo "materiales" / "Materiales" / "material". */
const EXPENSE_CAT_SUGGESTIONS=["Materiales","Herramientas","Transporte","Arriendo / Taller","Servicios","Marketing","Comida","Impuestos","Otros"];
const INCOME_CAT_SUGGESTIONS=["Abonos de proyectos","Venta de obra","Mural","Clases / talleres","Comisión","Otros"];
function knownCats(a,kind){
  const src=kind==="ingreso"?(a.finance.income||[]):(a.finance.expense||[]);
  const used=[...new Set(src.map(x=>String(x.cat||"").trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y,"es"));
  const base=kind==="ingreso"?INCOME_CAT_SUGGESTIONS:EXPENSE_CAT_SUGGESTIONS;
  const sugg=base.filter(c=>!used.some(u=>u.toLowerCase()===c.toLowerCase()));
  return {used,sugg};
}
function vFinanzas(a){
  const cfg=getCfg(a); const cur=cfg.currency||"CLP"; const curName=(CURRENCY_CATALOG[cur]||{}).name||cur;
  const allInc=rootIncome(a), allExp=a.finance.expense, allEntries=allInc.concat(allExp);
  // Filtros
  const fp=state.finPeriod||"all", fc=state.finCat||"all";
  const months=[...new Set(allEntries.map(finMonthKey).filter(Boolean))].sort().reverse();
  const cats=[...new Set(allEntries.map(x=>x.cat||"").filter(Boolean))].sort();
  const match=x=>(fp==="all"||finMonthKey(x)===fp)&&(fc==="all"||(x.cat||"")===fc);
  const inc=allInc.filter(match), exp=allExp.filter(match);
  const sumI=sum(inc), sumE=sum(exp), neta=sumI-sumE;
  // Valor en cotización (pipeline): unidades activas del Flujo de trabajo en "Cotizando".
  const cotPs=(a.projects||[]).filter(p=>!p.archive&&flowOf(p.st)==="Cotizando");
  const cotMonto=cotPs.reduce((t,p)=>t+(+p.budget||0),0);
  const margen=sumI>0?Math.round(neta/sumI*100):0;
  const filtered=fp!=="all"||fc!=="all";
  // Tendencia mensual (respeta filtro de categoría, ignora el de periodo) — hasta 6 meses.
  const trendMonths=months.slice(0,6).reverse();
  const byMonth=k=>({i:sum(allInc.filter(x=>finMonthKey(x)===k&&(fc==="all"||(x.cat||"")===fc))),e:sum(allExp.filter(x=>finMonthKey(x)===k&&(fc==="all"||(x.cat||"")===fc)))});
  const trendData=trendMonths.map(k=>({k,...byMonth(k)}));
  const tMax=Math.max(1,...trendData.map(d=>Math.max(d.i,d.e)));
  const trend=trendData.length?`<div class="fin-trend">${trendData.map(d=>`<div class="ft-col"><div class="ft-bars"><span class="ft-i" style="height:${Math.round(d.i/tMax*100)}%" title="Abonos / pagos ${money(d.i)}"></span><span class="ft-e" style="height:${Math.round(d.e/tMax*100)}%" title="Egresos ${money(d.e)}"></span></div><small>${esc(finFmtMonth(d.k).replace(".",""))}</small></div>`).join("")}</div>`:`<p class="muted" style="font-size:12.5px">Agrega fechas a tus movimientos para ver la tendencia mensual.</p>`;
  // Desglose de egresos por categoría (sobre el filtro actual).
  const catMap={}; exp.forEach(x=>{ const c=x.cat||"Sin categoría"; catMap[c]=(catMap[c]||0)+(+x.a||0); });
  const catRows=Object.entries(catMap).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const catBreak=catRows.length?catRows.map(([c,v])=>`<div class="fin-cat"><div class="fin-cat-h"><span>${esc(c)}</span><b>${money(v)}</b></div><div class="proj-bar"><span style="width:${sumE>0?Math.round(v/sumE*100):0}%;background:linear-gradient(90deg,#e08a3c,#d2493f)"></span></div></div>`).join(""):`<p class="muted" style="font-size:12.5px">Sin egresos en este filtro.</p>`;
  // Etiquetas de categoría de egresos: un toque filtra, otro toque limpia.
  const tagCount={}; allExp.forEach(x=>{ const c=String(x.cat||"").trim(); if(c) tagCount[c]=(tagCount[c]||0)+1; });
  const expTags=Object.entries(tagCount).sort((a,b)=>b[1]-a[1]).map(([c,n])=>`<button type="button" class="cat-tag ${fc===c?'on':''}" data-fintag="${esc(c)}" title="Filtrar por ${esc(c)}">${esc(c)}<span>${n}</span></button>`).join("");
  const list=(arr,kind,cls,sign)=>arr.map(x=>{
      const sourceArr=kind==="ingreso"?(a.finance.income||[]):allExp;
      const i=sourceArr.indexOf(x);
      const controls=x._projectPaid?`<button class="ia" data-projgo="${x._projectIndex}" title="Ver proyecto">↗</button>`:acts(kind,i);
      return `<div class="row"><div class="grow"><b>${esc(x.t)}</b><br><small>${[x.cat,finMonthKey(x)?finFmtMonth(finMonthKey(x)):x.d,x.notes].filter(Boolean).map(esc).join(" · ")||"—"}</small></div><span class="amt ${cls}">${sign}${money(x.a)}</span>${controls}</div>`; }).join("");
  const flowCard=(isCreator&&!state.viewAs)?flowLiqCard():"";
  return `<div class="grid">
    <div class="card s12 cur-bar"><div class="section-title"><h2 style="font-size:16px">Flujo de valores</h2><div class="spacer"></div>
      <label class="cur-pick"><span class="muted" style="font-size:12px">Moneda</span>
        <select data-cursel id="almaCur">${curOptions(cur)}</select></label></div>
      <div class="muted" style="font-size:12px;margin-top:4px">Tus montos se muestran en <b>${esc(cur)} · ${esc(curName)}</b>. Cámbiala cuando quieras; abajo puedes ver la conversión a otra moneda.</div>
    </div>
    <div class="card s12 fin-filters"><span class="fin-flabel">Filtrar</span>
      <select data-finperiod><option value="all" ${fp==="all"?"selected":""}>Todo el tiempo</option>${months.map(m=>`<option value="${m}" ${fp===m?"selected":""}>${esc(finFmtMonth(m))}</option>`).join("")}</select>
      <select data-fincat><option value="all" ${fc==="all"?"selected":""}>Todas las categorías</option>${cats.map(c=>`<option value="${esc(c)}" ${fc===c?"selected":""}>${esc(c)}</option>`).join("")}</select>
      ${filtered?`<button class="btn ghost sm" data-finclear>✕ Limpiar</button>`:""}
      <div class="spacer"></div><span class="muted" style="font-size:12px">${inc.length+exp.length} movimiento${inc.length+exp.length===1?"":"s"}</span>
    </div>
    <div class="card s3"><div class="stat"><span class="num" style="color:var(--ok)">${money(sumI)}</span><span class="lbl">Abonos / pagos${filtered?" (filtro)":""}</span></div></div>
    <div class="card s3"><div class="stat"><span class="num" style="color:var(--danger)">${money(sumE)}</span><span class="lbl">Egresos${filtered?" (filtro)":""}</span></div></div>
    <div class="card s3"><div class="stat"><span class="num">${money(neta)}</span><span class="lbl">Ganancia neta</span></div></div>
    <div class="card s3"><div class="stat"><span class="num" style="color:${margen>=0?'var(--ok)':'var(--danger)'}">${margen}%</span><span class="lbl">Margen / rentabilidad</span></div></div>
    <div class="card s12" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <span class="proj-badge st-cot">Cotizando</span><b style="font-size:17px">${money(cotMonto)}</b>
      <span class="muted" style="font-size:12.5px">valor total en cotización · ${cotPs.length} unidad${cotPs.length===1?"":"es"} del Flujo de trabajo — pasa a Ingresos cuando se apruebe y cobre</span>
    </div>
    <div class="card s7"><div class="section-title"><h2 style="font-size:15px">Rentabilidad</h2><div class="spacer"></div><span class="pill ${margen>=40?'gold':''}">${margen>=40?"Saludable":margen>=15?"Estable":margen>=0?"Ajustado":"En rojo"}</span></div>
      <div class="proj-bar" style="height:10px;margin:4px 0 12px"><span style="width:${Math.max(0,Math.min(100,margen))}%;background:linear-gradient(90deg,#3a8a5f,#2e7d52)"></span></div>
      <h3 style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 8px">Tendencia mensual</h3>
      ${trend}
    </div>
    <div class="card s5"><div class="section-title"><h2 style="font-size:15px">Egresos por categoría</h2></div>${catBreak}</div>
    <div class="card s6"><div class="section-title"><h2>Abonos y pagos realizados</h2><div class="spacer"></div><button class="btn sm" data-add="ingreso">+ Pago manual</button></div>
      ${list(inc,"ingreso","in","+")||`<p class="muted">${filtered?"Sin pagos en este filtro.":"Sin abonos o pagos realizados."}</p>`}</div>
    <div class="card s6"><div class="section-title"><h2>Egresos</h2><div class="spacer"></div><button class="btn sm secondary" data-add="egreso">+ Egreso</button></div>
      ${expTags?`<div class="cat-tags" style="margin:-2px 0 12px">${expTags}</div>`:""}
      ${list(exp,"egreso","out","−")||`<p class="muted">${filtered?"Sin egresos en este filtro.":"Sin egresos."}</p>`}</div>
    <div class="card s12 conv-card"><div class="section-title"><h2 style="font-size:15px">Conversor de moneda</h2><div class="spacer"></div><span class="pill">Solo lectura</span></div>
      <div class="conv-controls">
        <label>Convertir a <select id="convCur">${curOptions(cur==="USD"?"EUR":"USD")}</select></label>
        <label>Tasa · 1 ${esc(cur)} = <input id="convRate" type="text" inputmode="decimal" placeholder="0.00" style="width:110px"></label>
      </div>
      <div id="convOut"></div>
      <div class="muted" style="font-size:11.5px;margin-top:8px">La conversión es solo una vista. Tus montos guardados no cambian.</div>
    </div>
    ${flowCard}
    <div class="card s12 muted" style="font-size:12.5px">🔒 Tu Raíz es privada. Mi Alma ≠ Mi Clan. Nada se comparte automáticamente.</div>
  </div>`;
}

/* --- Ventas Flow (solo el Creador) ---
   Registro histórico de liquidaciones de Flow.cl (links de pago de
   murales y obras, 2021→hoy). Vive en la tabla flow_liquidaciones
   (RLS: solo el Fundador). "detalle" se anota a mano desde aquí para
   recordar qué obra o mural fue cada venta. */
function flowLiqCard(){
  const L=state.flowLiq;
  const head=`<div class="section-title"><h2 style="font-size:15px">Ventas Flow · registro histórico</h2><div class="spacer"></div><span class="pill">Privado · Fundador</span></div>`;
  if(L===undefined) return `<div class="card s12">${head}<p class="muted">Cargando historial…</p></div>`;
  if(L===null) return `<div class="card s12">${head}<p class="muted">No se pudo cargar el historial. <button class="btn ghost sm" data-flowretry>Reintentar</button></p></div>`;
  if(!L.length) return `<div class="card s12">${head}<p class="muted">Sin liquidaciones registradas.</p></div>`;
  const dep=L.reduce((t,x)=>t+(+x.monto_depositado||0),0), com=L.reduce((t,x)=>t+(+x.monto_facturado||0),0), pag=L.reduce((t,x)=>t+(+x.pagos||0),0);
  // Depositado por año (barras al estilo "Egresos por categoría").
  const years={}; L.forEach(x=>{ const y=String(x.fecha_liquidacion||"").slice(0,4); years[y]=(years[y]||0)+(+x.monto_depositado||0); });
  const yMax=Math.max(1,...Object.values(years));
  const yRows=Object.entries(years).sort((a,b)=>b[0].localeCompare(a[0])).map(([y,v])=>`<div class="fin-cat"><div class="fin-cat-h"><span>${esc(y)}</span><b>${money(v)}</b></div><div class="proj-bar"><span style="width:${Math.round(v/yMax*100)}%;background:linear-gradient(90deg,#3a8a5f,#2e7d52)"></span></div></div>`).join("");
  const fmtD=d=>{ try{ return new Date(d+"T00:00").toLocaleDateString("es-CL",{day:"2-digit",month:"short",year:"numeric"}); }catch(e){ return d; } };
  const lim=state.flowLimit||8;
  const rows=L.slice(0,lim).map(x=>{
    const ajuste=!(+x.pagos);  // depósitos sin pagos = remanentes/ajustes de Flow
    const meta=[`Liq. ${x.id}`, ajuste?"ajuste/remanente":`${x.pagos} pago${+x.pagos===1?"":"s"}`, (+x.monto_facturado?`comisión ${money(x.monto_facturado)}`:"")].filter(Boolean).join(" · ");
    return `<div class="row"><div class="grow"><b>${esc(fmtD(x.fecha_liquidacion))}</b>${x.detalle?` — ${esc(x.detalle)}`:""}<br><small>${esc(meta)}</small></div><span class="amt in" ${ajuste?'style="opacity:.55"':''}>+${money(x.monto_depositado)}</span><button class="ia" data-flowdet="${x.id}" title="Anotar qué obra o mural fue">✎</button></div>`;
  }).join("");
  const more=L.length>lim?`<button class="btn ghost sm" data-flowmore style="margin-top:8px">Ver más (${L.length-lim} restantes)</button>`:"";
  return `<div class="card s12">${head}
    <div class="muted" style="font-size:12.5px;margin:-2px 0 10px">Liquidaciones de links de pago Flow.cl · ${L.length} depósitos · ${pag} pagos · comisión total ${money(com)} · <b style="color:var(--ok)">${money(dep)} depositado</b></div>
    ${yRows?`<div style="margin-bottom:10px">${yRows}</div>`:""}
    ${rows}${more}
  </div>`;
}
async function loadFlowLiq(){
  if(!isCreator || !Cloud.enabled || !Cloud.client) return;
  try{
    const { data, error } = await Cloud.client.from("flow_liquidaciones").select("*").order("fecha_liquidacion",{ascending:false});
    if(error) throw error;
    state.flowLiq=data||[];
  }catch(e){ console.error("ANIMA · ventas Flow", e); state.flowLiq=null; }
  if(state.view==="finanzas") renderView();
}
async function editFlowDetalle(id){
  const row=(state.flowLiq||[]).find(x=>String(x.id)===String(id)); if(!row) return;
  const det=prompt("¿Qué obra o mural fue esta venta?", row.detalle||""); if(det===null) return;
  try{
    const { error } = await Cloud.client.from("flow_liquidaciones").update({ detalle: det.trim()||null }).eq("id", row.id);
    if(error) throw error;
    row.detalle=det.trim()||null; renderView();
  }catch(e){ alert("No se pudo guardar el detalle: "+(e.message||e)); }
}

/* --- Agenda --- */



/* --- Personalizar --- */
function vConfigBody(a){
  const cfg=getCfg(a);
  const mod=[["trayectoria","Trayectoria"],["portafolio","Portafolio"],["proyectos","Flujo de trabajo"],["finanzas","Raíz"],["clientes","Vínculos"],["cotizador","Cotizador"],["agenda","Calendario"],["tareas","Tareas"],["anuncios","Anuncios"],["tiktok","TikTok"],["marketing","Marketing Machine"],["tienda","Tienda web"]];
  const card=[["kpis","Indicadores rápidos"],["esencia","Esencia (línea de actividad)"],["graficos","Gráficos"],["hoy","Agenda y tareas de hoy"],["memoria","Última memoria"]];
  const tg=(g,k,l,on)=>`<div class="row"><div class="grow"><b>${l}</b></div><button class="toggle ${on?'on':''}" data-cfg="${g}:${k}"><span></span></button></div>`;
  return `<div class="card s12"><span class="pill gold">Personalización</span>
      <p class="muted" style="max-width:640px">Configura tu espacio: qué módulos aparecen en tu menú y qué secciones se muestran en tu panel.</p></div>
    <div class="card s6"><div class="section-title"><h2>Módulos del menú</h2></div>${mod.map(([k,l])=>tg("modules",k,l,cfg.modules[k]!==false)).join("")}</div>
    <div class="card s6"><div class="section-title"><h2>Secciones de Mi Alma</h2></div>${card.map(([k,l])=>tg("cards",k,l,cfg.cards[k]!==false)).join("")}</div>`;
}
function vConfig(a){ return `<div class="grid">${vConfigBody(a)}</div>`; }

/* --- Consola del Creador (Fase 3) --- */
function previewBanner(){
  if(!state.viewAs) return "";
  const l=(PLAN_TIERS.find(t=>t[0]===state.viewAs)||["",state.viewAs])[1];
  return `<div class="viewas-banner">Viendo ANIMA como <b>${l}</b> — vista previa, no se modifica ningún dato.
    <button class="btn sm" data-viewas="">Salir de la vista ✕</button></div>`;
}
function setViewAs(tier){
  if(!isCreator) return;
  state.viewAs = tier || null;
  if(state.viewAs && !planAllows(state.view)) state.view="mialma";
  save(); renderAll(); closeSide();
}
function vConsola(a){
  const va=state.viewAs;
  const omni=`<div class="card s12">
      <div class="section-title"><h2>Omnipresencia · Ver como</h2></div>
      <p class="muted" style="max-width:640px">Previsualiza ANIMA tal como la vería cada umbral. Es solo una vista del Studio: <b>no cambia ningún dato real</b>.</p>
      <div class="viewas-row">
        ${PLAN_TIERS.map(([k,l])=>`<button class="btn sm ${va===k?'gold':''}" data-viewas="${k}">${l}</button>`).join("")}
        <button class="btn sm ${!va?'gold':''}" data-viewas="">Creador (todo)</button>
      </div></div>`;

  const note=`<div class="card s12" style="background:linear-gradient(145deg,rgba(58,138,95,.12),rgba(255,255,255,.6))">
      <span class="pill" style="background:rgba(58,138,95,.16);border:1px solid rgba(58,138,95,.4);color:#2f7a52">Backend conectado ✓</span>
      <p class="muted" style="max-width:680px;margin-top:8px">Estás conectado a Supabase. Puedes asignar <b>Plan</b>, <b>Rol</b>, Esencia, rol-crew y clan a cualquier Alma; se guarda en la nube al instante.
        Para gestionar Almas necesitas haber entrado con el correo del Creador (<b>${esc(CREATOR_EMAIL)}</b>).</p></div>`;

  const almas=state.cloudAlmas||[];
  const rows = almas.length ? almas.map(x=>{
    const popts=PLAN_TIERS.map(([k,l])=>`<option value="${k}" ${k===(x.plan||'ALMA')?'selected':''}>${l}</option>`).join("");
    const ropts=ROLES.map(([k,l])=>`<option value="${k}" ${k===(x.team_role||'MIEMBRO')?'selected':''}>${l}</option>`).join("");
    const pm=PLAN_META[x.plan||'ALMA']||PLAN_META.ALMA;
    return `<div class="card s12 cs-row">
        <div class="row" style="align-items:flex-start;margin-bottom:10px">
          <span class="avatar sm" style="background:linear-gradient(145deg,${x.color||'#888'},${shade(x.color||'#888',-22)})">${initials(x.name)}</span>
          <div class="grow"><b>${esc(x.name)}</b> ${planBadge(x.plan||'ALMA')} ${roleBadge(x.team_role||'MIEMBRO')}<br><small class="muted">✦ ${(x.xp||0).toLocaleString("es-CL")} Esencia${x.clan?` · ${esc(x.clan)}`:""}${x.crew_role?` · ${esc(x.crew_role)}`:""}</small></div>
        </div>
        <div class="cs-fields">
          <label class="fld"><span>Plan</span><select id="cs_plan_${x.id}">${popts}</select></label>
          <label class="fld"><span>Rol</span><select id="cs_trole_${x.id}">${ropts}</select></label>
          <label class="fld"><span>Esencia</span><input id="cs_xp_${x.id}" type="number" min="0" value="${x.xp||0}"></label>
          <label class="fld"><span>Rol (crew)</span><input id="cs_role_${x.id}" type="text" value="${esc(x.crew_role||'')}" placeholder="rol interno"></label>
          <label class="fld"><span>Clan</span><input id="cs_clan_${x.id}" type="text" value="${esc(x.clan||'')}" placeholder="slug del clan"></label>
          <label class="fld"><span>Acceso al Mundo</span><select id="cs_world_${x.id}"><option value="no" ${!x.world_access?'selected':''}>No</option><option value="si" ${x.world_access?'selected':''}>Sí — ve el resumen general</option></select></label>
          <button class="btn sm gold cs-save" id="cs_save_${x.id}" data-cssave="${x.id}">Guardar</button>
        </div>
      </div>`;
  }).join("") : `<div class="card s12"><p class="muted">Aún no hay Almas reales. Cuando alguien cruce el umbral aparecerá aquí.</p></div>`;

  const groups=creatorGroupsPanel(almas);
  const monitor=`<div class="card s12" id="worldMonitor">
      <div class="section-title"><h2>Monitor del Mundo</h2><div class="spacer"></div><button class="btn ghost sm" id="monitorReload">↻ Actualizar</button></div>
      <p class="muted" style="font-size:12.5px;margin:-4px 0 12px">Monitoreo total del Mundo, en tiempo real. Para ver en qué seguir mejorando.</p>
      <div id="monitorBody" class="muted" style="font-size:13px">Cargando métricas…</div></div>`;

  const exp=`<div class="card s12" id="expPanel">
      <div class="section-title"><h2>Esencia · cuánto suma cada actividad</h2><div class="spacer"></div><button class="btn ghost sm" id="expReload">↻ Actualizar</button></div>
      <p class="muted" style="font-size:12.5px;margin:-4px 0 12px">Define cuánta Esencia suma cada hito registrado en STUDIO. Los cambios aplican a <b>todo el Mundo</b> al instante. Cada hito se cuenta <b>una sola vez por Alma</b> (en cualquier dispositivo, sin repetir). La Esencia no otorga permisos: es la cuenta de la actividad.</p>
      <div id="expBody" class="muted" style="font-size:13px">Cargando la tabla de actividad…</div></div>`;
  return `<div class="grid">${omni}${groups}${monitor}${exp}${note}${rows}</div>`;
}
function creatorGroupsPanel(almas){
  const sort=state.creatorGroupSort||"name";
  const q=(state.creatorGroupSearch||"").toLowerCase();
  const byName=(a,b)=>String(a.name||"").localeCompare(String(b.name||""),"es");
  const countFor=(kind,name)=>almas.filter(a=>kind==="clan" ? a.clan===name : a.santuario===name).length;
  const sortRows=(rows,kind)=>rows.filter(x=>!q || [x.name,x.description,x.emoji].some(v=>String(v||"").toLowerCase().includes(q)))
    .sort((a,b)=>sort==="members" ? countFor(kind,b.name)-countFor(kind,a.name) || byName(a,b) : byName(a,b));
  const clans=sortRows(state.creatorClans||[],"clan");
  const sants=sortRows(state.creatorSantuarios||[],"santuario");
  const row=(x,kind)=>{
    const id=String(x.name||"").replace(/[^a-z0-9_-]/gi,"_");
    const n=countFor(kind,x.name);
    const prefix=kind==="clan"?"cg_clan":"cg_sant";
    const del=kind==="clan" ? "data-cgdelclan" : "data-cgdelsant";
    const save=kind==="clan" ? "data-cgsaveclan" : "data-cgsavesant";
    return `<div class="row cg-row" style="align-items:flex-end;gap:10px;flex-wrap:wrap;border-top:1px solid var(--line);padding:12px 0">
      <label class="fld" style="width:64px"><span>Símbolo</span><input id="${prefix}_emoji_${id}" maxlength="3" value="${esc(x.emoji|| (kind==="clan"?"❂":"🜁"))}"></label>
      <label class="fld" style="min-width:210px;flex:1"><span>Nombre</span><input id="${prefix}_name_${id}" value="${esc(x.name||"")}"></label>
      <label class="fld" style="min-width:260px;flex:2"><span>Descripción</span><input id="${prefix}_desc_${id}" value="${esc(x.description||"")}"></label>
      <span class="pill">${n} Alma(s)</span>
      <button class="btn sm gold" ${save}="${esc(x.name||"")}" data-cgid="${esc(id)}">Guardar</button>
      <button class="btn ghost sm" ${del}="${esc(x.name||"")}" style="color:var(--danger);border-color:var(--danger)">Eliminar</button>
    </div>`;
  };
  return `<div class="card s12" id="creatorGroups">
    <div class="section-title"><h2>Grupos · Clanes y Santuarios</h2><div class="spacer"></div><button class="btn ghost sm" id="cgReload">↻ Actualizar</button></div>
    <p class="muted" style="font-size:12.5px;margin:-4px 0 12px">Control del Creador sobre las estructuras colectivas. Crear, editar, eliminar y ordenar sin salir de la Consola.</p>
    <div class="cs-fields" style="margin-bottom:14px">
      <label class="fld"><span>Buscar</span><input id="cgSearch" value="${esc(state.creatorGroupSearch||"")}" placeholder="Clan, Santuario, descripción…"></label>
      <label class="fld"><span>Orden</span><select id="cgSort"><option value="name" ${sort==="name"?"selected":""}>Nombre</option><option value="members" ${sort==="members"?"selected":""}>Almas</option></select></label>
      <button class="btn sm" id="cgNewClan">+ Clan</button>
      <button class="btn sm gold" id="cgNewSantuario">+ Santuario</button>
    </div>
    <div class="grid" style="gap:12px">
      <div class="card s6"><div class="section-title"><h2 style="font-size:15px">Clanes</h2><span class="pill">${clans.length}</span></div>${clans.length?clans.map(x=>row(x,"clan")).join(""):`<p class="muted">No hay Clanes para este filtro.</p>`}</div>
      <div class="card s6"><div class="section-title"><h2 style="font-size:15px">Santuarios</h2><span class="pill">${sants.length}</span></div>${sants.length?sants.map(x=>row(x,"santuario")).join(""):`<p class="muted">No hay Santuarios para este filtro.</p>`}</div>
    </div>
    <div id="cgMsg" class="muted" style="font-size:12.5px;margin-top:10px;min-height:16px"></div>
  </div>`;
}
async function loadCreatorGroups(){
  if(!isCreator || !Cloud.enabled) return;
  try{
    const [clans,sants]=await Promise.all([Cloud.clans().catch(()=>[]), Cloud.santuarios().catch(()=>[])]);
    state.creatorClans=clans||[];
    state.creatorSantuarios=sants||[];
    if(state.view==="consola") renderView();
  }catch(e){ const m=document.getElementById("cgMsg"); if(m) m.textContent="No se pudieron cargar grupos: "+(e.message||e); }
}
function cgMsg(t){ const m=document.getElementById("cgMsg"); if(m) m.textContent=t||""; }
function cgInput(prefix, key, id){ const el=document.getElementById(`${prefix}_${key}_${id}`); return (el&&el.value||"").trim(); }
async function creatorNewClan(){
  if(!isCreator || !Cloud.enabled) return;
  const name=(prompt("Nombre del nuevo Clan:")||"").trim(); if(!name) return;
  const emoji=(prompt("Símbolo:", "❂")||"❂").trim();
  const desc=(prompt("Descripción:", "")||"").trim();
  try{ await Cloud.clanCreate(name, emoji, desc); cgMsg("Clan creado."); await loadCreatorGroups(); }
  catch(e){ alert("No se pudo crear el Clan: "+(e.message||e)); }
}
async function creatorNewSantuario(){
  if(!isCreator || !Cloud.enabled) return;
  const name=(prompt("Nombre del nuevo Santuario:")||"").trim(); if(!name) return;
  const emoji=(prompt("Símbolo:", "🜁")||"🜁").trim();
  const desc=(prompt("Descripción:", "")||"").trim();
  try{ await Cloud.santuarioCreate(name, emoji, desc); cgMsg("Santuario creado."); await loadCreatorGroups(); }
  catch(e){ alert("No se pudo crear el Santuario: "+(e.message||e)); }
}
async function creatorSaveClan(oldName,id){
  if(!isCreator || !Cloud.enabled) return;
  const name=cgInput("cg_clan","name",id), emoji=cgInput("cg_clan","emoji",id), desc=cgInput("cg_clan","desc",id);
  if(!name){ alert("El Clan necesita nombre."); return; }
  try{ await Cloud.clanUpdate(oldName, emoji, desc); if(name!==oldName) await Cloud.clanRename(oldName, name); cgMsg("Clan guardado."); await loadCreatorGroups(); try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){} }
  catch(e){ alert("No se pudo guardar el Clan: "+(e.message||e)); }
}
async function creatorDeleteClan(name){
  if(!isCreator || !Cloud.enabled) return;
  if(!confirm("¿Eliminar el Clan «"+name+"»? Sus Almas quedarán sin Clan.")) return;
  try{ await Cloud.clanDelete(name); cgMsg("Clan eliminado."); await loadCreatorGroups(); try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){} }
  catch(e){ alert("No se pudo eliminar el Clan: "+(e.message||e)); }
}
async function creatorSaveSantuario(oldName,id){
  if(!isCreator || !Cloud.enabled) return;
  const name=cgInput("cg_sant","name",id), emoji=cgInput("cg_sant","emoji",id), desc=cgInput("cg_sant","desc",id);
  if(!name){ alert("El Santuario necesita nombre."); return; }
  try{
    if(name!==oldName){
      const { error:e1 } = await Cloud.client.from("almas").update({ santuario:name }).eq("santuario", oldName);
      if(e1) throw e1;
      const { error:e2 } = await Cloud.client.from("santuarios").update({ name, emoji:emoji||null, description:desc||null }).eq("name", oldName);
      if(e2) throw e2;
    }else await Cloud.santuarioUpdate(oldName, emoji, desc);
    cgMsg("Santuario guardado."); await loadCreatorGroups(); try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
  }catch(e){ alert("No se pudo guardar el Santuario: "+(e.message||e)); }
}
async function creatorDeleteSantuario(name){
  if(!isCreator || !Cloud.enabled) return;
  if(!confirm("¿Eliminar el Santuario «"+name+"»? Sus Almas quedarán sin Santuario.")) return;
  try{ await Cloud.santuarioDelete(name); cgMsg("Santuario eliminado."); await loadCreatorGroups(); try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){} }
  catch(e){ alert("No se pudo eliminar el Santuario: "+(e.message||e)); }
}
/* Panel de Experiencia (Creador): edita montos de Esencia y ve cuántas Almas
   cobraron cada recompensa. Aplica a todo el Mundo vía reward_config. */
async function loadRewardPanel(){
  const body=document.getElementById("expBody"); if(!body) return;
  if(!isCreator || !Cloud.enabled){ body.textContent="Disponible solo para el Creador conectado."; return; }
  try{
    const [cfg, stats]=await Promise.all([Cloud.rewardConfig(), Cloud.rewardStats().catch(()=>[])]);
    const smap={}; (stats||[]).forEach(s=>{ smap[s.key]=s; });
    body.innerHTML = cfg.map(c=>{ const st=smap[c.key]||{claims:0,total:0};
      return `<div class="row exp-row" style="gap:10px;align-items:flex-end;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:10px 0">
        <div class="grow" style="min-width:190px"><b>${esc(c.label)}</b><br><small class="muted">${esc(c.key)} · ${st.claims||0} cobros · ${(st.total||0).toLocaleString("es-CL")} Esencia repartida</small></div>
        <label class="fld" style="width:120px"><span>Esencia</span><input id="exp_amt_${esc(c.key)}" type="number" min="0" value="${c.amount}"></label>
        <label class="fld" style="width:110px"><span>Activa</span><select id="exp_on_${esc(c.key)}"><option value="1" ${c.enabled?"selected":""}>Sí</option><option value="0" ${!c.enabled?"selected":""}>No</option></select></label>
        <button class="btn sm gold" data-expsave="${esc(c.key)}">Guardar</button>
      </div>`; }).join("") || `<p class="muted">Sin parámetros de experiencia.</p>`;
  }catch(e){ body.textContent="No se pudo cargar: "+(e.message||e); }
}
async function saveRewardConfig(key){
  if(!isCreator || !Cloud.enabled) return;
  const amtEl=document.getElementById("exp_amt_"+key), onEl=document.getElementById("exp_on_"+key);
  const amt=parseInt((amtEl||{}).value,10); const on=((onEl||{}).value)==="1";
  try{
    await Cloud.rewardConfigSet(key, isNaN(amt)?null:amt, on);
    await loadRewardConfig(); await loadRewardPanel();
    toast("✦ Experiencia actualizada.");
  }catch(e){ alert("No se pudo guardar: "+(e.message||e)); }
}
/* Monitor del Mundo (Creador): agregados de monitoreo desde la nube. */
async function loadWorldMonitor(){
  const body=document.getElementById("monitorBody"); if(!body) return;
  if(!isCreator || !Cloud.enabled){ body.textContent="Disponible solo para el Creador conectado."; return; }
  try{
    const m=await Cloud.worldMonitor(); if(!m){ body.textContent="Sin datos."; return; }
    const tile=(n,l)=>`<div class="mon-tile"><div class="n">${(n??0).toLocaleString("es-CL")}</div><span class="l">${l}</span></div>`;
    const ts=treeStage(m.souls||0);
    const stageBanner=`<div class="mon-stage"><span class="ms-g">${ts.glyph}</span><div class="grow"><b>Estado del Árbol: ${esc(ts.label)}</b><div class="ebar" style="margin:7px 0 4px"><span style="width:${ts.pct}%"></span></div><small class="muted">${ts.next?`${ts.pct}% hacia ${esc(ts.next.label)} · faltan ${Math.max(0,ts.next.min-(m.souls||0))} Almas`:"Santuario Vivo · forma máxima ∞"}</small></div></div>`;
    const grid=stageBanner+`<div class="mon-grid">
      ${tile(m.souls,"Almas / 100")}${tile(m.awakened,"Despertadas")}${tile(m.origin,"del Origen / 50")}${tile(m.new_week,"Nuevas (7d)")}
      ${tile(m.active_today,"Activas hoy")}${tile(m.active_week,"Activas (7d)")}${tile(m.with_photo,"Con foto")}${tile(m.with_country,"Con país")}
      ${tile(m.posts,"Huellas")}${tile(m.posts_week,"Huellas (7d)")}${tile(m.rituals,"Rituales")}${tile(m.sparks,"Chispas")}
      ${tile(m.follows,"Vínculos")}${tile(m.constellations,"Constelaciones")}${tile(m.echoes_today,"Ecos hoy")}${tile(m.works,"Obras")}
    </div>`;
    const co=Array.isArray(m.by_country)?m.by_country.filter(c=>c&&c.country&&c.country!=="En tránsito"):[];
    const coMax=co.reduce((mx,c)=>Math.max(mx,c.n||0),1);
    const coBars=co.length?`<div class="section-title" style="margin-top:14px"><h3 style="font-size:14px;margin:0">Almas por país</h3></div>
      <div class="wt-bars">${co.slice(0,8).map(c=>`<div class="wt-bar"><span>${esc(countryLabel(c.country))}</span><span class="track"><span class="fill" style="width:${Math.max(6,Math.round((c.n||0)/coMax*100))}%"></span></span><b>${c.n}</b></div>`).join("")}</div>`:"";
    body.innerHTML=grid+coBars;
  }catch(e){ body.textContent="No se pudo cargar el monitor: "+(e.message||e); }
}
async function consolaSave(almaId){
  if(!isCreator || !Cloud.enabled) return;
  const g=id=>document.getElementById(id);
  const core={
    crew_role: (g("cs_role_"+almaId).value||"").trim() || null,
    clan: (g("cs_clan_"+almaId).value||"").trim() || null,
    world_access: g("cs_world_"+almaId).value==="si"
  };
  const xpv=g("cs_xp_"+almaId).value;
  if(xpv!=="") core.xp=Math.max(0, parseInt(xpv,10)||0);
  const planRole={ plan:g("cs_plan_"+almaId).value, team_role:g("cs_trole_"+almaId).value||null };
  const btn=g("cs_save_"+almaId); if(btn){ btn.disabled=true; btn.textContent="Guardando…"; }
  try{
    const rows=await Cloud.adminUpdateAlma(almaId, core);
    if(!rows.length) throw new Error("No se aplicó el cambio. Asegúrate de haber entrado con el correo del Creador ("+CREATOR_EMAIL+").");
    // Plan y rol se guardan aparte para no bloquear el resto si algo falla.
    let planWarn="";
    try{ await Cloud.adminUpdateAlma(almaId, planRole); }
    catch(e2){ planWarn=" (No se pudo guardar Plan/Rol: "+(e2.message||e2)+")"; }
    state.cloudAlmas=await Cloud.allAlmas();
    renderView();
    alert("Alma actualizada ✓"+planWarn);
  }catch(e){
    alert("No se pudo guardar: "+(e.message||e));
    if(btn){ btn.disabled=false; btn.textContent="Guardar"; }
  }
}

/* --- Clientes --- */
const vinIsColab=c=>String(c.kind||"").toLowerCase()==="colaborador";
// Proyectos y cotizaciones enlazados a un vínculo (por nombre / id).
function vinLinks(a,c){
  const nm=(c.name||"").toLowerCase();
  const projs=(a.projects||[]).map((p,i)=>({p,i})).filter(o=>(o.p.client||"").toLowerCase()===nm);
  const quotes=a.live?(state.cloudQuotes||[]).filter(q=>(c._id&&q.client_id===c._id)||((q.client_name||"").toLowerCase()===nm))
    :(typeof loadQuotes==="function"?loadQuotes(a):[]).filter(q=>(q.client||"").toLowerCase()===nm);
  const billed=projs.reduce((t,o)=>t+(+o.p.budget||0),0);
  return {projs,quotes,billed};
}
function vClientes(a){
  const list=a.clients||[];
  if(state.vinOpen!=null && list[state.vinOpen]) return vVinculoDetalle(a, state.vinOpen);
  const view=state.vinView||"todos";
  const filtered=list.map((c,i)=>({c,i})).filter(o=>view==="todos"||(view==="colab"?vinIsColab(o.c):!vinIsColab(o.c)));
  const nClient=list.filter(c=>!vinIsColab(c)).length, nColab=list.filter(vinIsColab).length;
  const seg=(k,t,n)=>`<button class="seg-b ${view===k?'on':''}" data-vinview="${k}">${t}${n!=null?` <span class="seg-n">${n}</span>`:""}</button>`;
  const fab=`<button class="fab" data-add="cliente" title="Nuevo vínculo">＋<span>Nuevo Vínculo</span></button>`;
  const head=`<div class="card s12 vin-head"><div class="section-title"><h2>Vínculos</h2><div class="spacer"></div>
      <div class="seg">${seg("todos","Todos",list.length)}${seg("client","Clientes",nClient)}${seg("colab","Colaboradores",nColab)}</div>
      <button class="btn sm ph-new" data-add="cliente">＋ Nuevo vínculo</button></div>
      ${list.length>6?`<input class="proj-search" type="search" data-vinquery placeholder="Buscar por nombre, correo o teléfono…" value="${esc(state.vinQuery||"")}" autocomplete="off" enterkeyhint="search">
      <p class="muted vin-none" hidden style="font-size:13px;margin:10px 2px 0">Ningún vínculo coincide con la búsqueda.</p>`:""}</div>`;
  if(!list.length) return `<div class="grid">${head}<div class="card s12"><p class="muted">Aún no tienes vínculos. Se crean solos al guardar una cotización, o agrégalos con ＋.</p></div></div>${fab}`;
  const cards=filtered.map(({c,i})=>{ const L=vinLinks(a,c); const colab=vinIsColab(c);
    return `<button class="vin-card" data-vinopen="${i}" data-vinname="${esc(deburr([c.name,c.email,c.phone,c.role].filter(Boolean).join(" ")))}">
      <span class="avatar sm vin-av ${colab?'is-colab':''}" style="${colab?'':`background:linear-gradient(145deg,${a.color},${shade(a.color,-22)})`}">${initials(c.name)}</span>
      <div class="vin-main"><div class="vin-top"><b>${esc(c.name)}</b><span class="vin-badge ${colab?'vb-colab':'vb-client'}">${colab?"Colaborador":"Cliente"}</span></div>
        <small class="muted">${esc(c.role||c.email||c.phone||"Sin contacto")}</small>
        <small class="vin-stat">${L.projs.length} proyecto${L.projs.length===1?"":"s"}${L.billed?" · "+esc(money(L.billed)):""}${L.quotes.length?" · "+L.quotes.length+" cot.":""}</small>
      </div></button>`; }).join("")||`<div class="card s12"><p class="muted">Sin vínculos en este filtro.</p></div>`;
  return `<div class="grid">${head}<div class="vin-grid s12">${cards}</div></div>${fab}`;
}
/* Buscar un vínculo filtra en el sitio, sin redibujar: el campo y el teclado
   no se mueven mientras escribes. */
function filterVinculos(){
  const q=deburr(state.vinQuery||"").split(" ").filter(Boolean); let n=0;
  document.querySelectorAll(".vin-card[data-vinname]").forEach(el=>{ const ok=q.every(w=>el.dataset.vinname.includes(w)); el.hidden=!ok; if(ok) n++; });
  const none=document.querySelector(".vin-none"); if(none) none.hidden=n>0;
}
function vVinculoDetalle(a, i){
  const c=a.clients[i]; const colab=vinIsColab(c); const L=vinLinks(a,c);
  const lead=(typeof leadDeVinculo==="function")?leadDeVinculo(c):null;
  const wa=(typeof waBoton==="function")?waBoton(c.phone,c.name):"";
  const contact=[c.email?`<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`:"",c.phone?esc(c.phone):""].filter(Boolean).join(" · ")||"Sin datos de contacto";
  const projRows=L.projs.length?L.projs.map(({p,i})=>`<div class="tk-row proj-litem" data-projgo="${i}">
      <span class="proj-badge ${projStageClass(p.st)}">${esc(flowOf(p.st))}</span>
      <div class="grow"><b>${esc(p.t)}</b></div><b>${p.budget?esc(money(p.budget)):""}</b></div>`).join(""):`<p class="muted" style="font-size:13px">Sin proyectos enlazados.</p>`;
  const qRows=L.quotes.length?L.quotes.map(q=>`<div class="row"><div class="grow"><b>${esc(q.title||"Documento")}</b><br><small class="muted">${esc((q.created_at||q.date||"").slice(0,10))}</small></div>${q.total!=null?`<b>${esc(money(q.total))}</b>`:""}</div>`).join(""):`<p class="muted" style="font-size:13px">Sin cotizaciones.</p>`;
  return `<div class="grid">
    <div class="card s12 pd-head">
      <button class="btn ghost sm" data-vinback>← Vínculos</button>
      <span class="avatar sm vin-av ${colab?'is-colab':''}" style="${colab?'':`background:linear-gradient(145deg,${a.color},${shade(a.color,-22)})`}">${initials(c.name)}</span>
      <h2 style="font-size:22px;letter-spacing:-.03em;margin:0;flex:1;min-width:140px">${esc(c.name)}</h2>
      <span class="vin-badge ${colab?'vb-colab':'vb-client'}">${colab?"Colaborador":"Cliente"}</span>
      <div class="pd-acts"><button class="btn secondary sm" data-edit="cliente:${i}">✎ Editar</button><button class="btn ghost sm pd-del" data-del="cliente:${i}" title="Eliminar este vínculo">✕<span> Eliminar</span></button></div>
    </div>
    <div class="card s5 proj-info">
      ${c.role?`<div class="pd-block"><span class="pd-k">Rol / oficio</span><b>${esc(c.role)}</b></div>`:""}
      <div class="pd-block"><span class="pd-k">Contacto</span><b style="font-size:14px">${contact}</b>${wa?`<div style="margin-top:8px">${wa}</div>`:""}</div>
      ${lead?leadOrigenHTML(lead):""}
      <div class="pd-grid3"><div><span class="pd-k">Proyectos</span><b>${L.projs.length}</b></div><div><span class="pd-k">Facturado</span><b>${esc(money(L.billed))}</b></div><div><span class="pd-k">Cotizaciones</span><b>${L.quotes.length}</b></div></div>
      ${c.notes?`<div class="pd-block" style="margin-top:6px"><span class="pd-k">Notas</span><p style="margin:4px 0 0;font-size:14px">${esc(c.notes)}</p></div>`:""}
    </div>
    <div class="card s7">
      <div class="section-title"><h2 style="font-size:15px">Proyectos</h2><div class="spacer"></div><button class="btn ghost sm" data-add="proyecto">＋ Proyecto</button></div>
      ${projRows}
      <div class="section-title" style="margin-top:18px"><h2 style="font-size:15px">Cotizaciones</h2></div>
      ${qRows}
    </div>
  </div>`;
}

/* ===========================================================
   COTIZADOR — presupuestos profesionales + PDF
   =========================================================== */
const CURRENCIES={CLP:"$",USD:"US$",EUR:"€",MXN:"MX$",ARS:"AR$",COP:"CO$",PEN:"S/"};
const fmtq=(n,c)=>(CURRENCIES[c]||"$")+Number(n||0).toLocaleString("es-CL");
function blankQuote(){ return { id:null, client_id:null, project_id:null, docType:"cotizacion", title:"Cotización", client:"", date:new Date().toISOString().slice(0,10),
  discipline:"", currency:"CLP", taxPct:0, notes:"", items:[{desc:"",qty:1,price:0,unit:"unidad"}],
  theme:"papel", accent:"#d0aa63", font:"mixta", cover:true, showLogo:true }; }
const QD_THEMES=[{k:"claro",t:"Claro"},{k:"papel",t:"Papel"},{k:"oscuro",t:"Oscuro"},{k:"tinta",t:"Tinta"}];
const QD_ACCENTS=["#d0aa63","#c8543f","#3a8a5f","#3a6e8a","#6a4a78","#b23b8a","#111111"];
const QD_FONTS=[{k:"mixta",t:"Mixta"},{k:"serif",t:"Serif"},{k:"sans",t:"Sans"}];
function animaMark(c){ c=c||"#111"; return `<svg viewBox="0 0 100 100" fill="none"><path d="M50 7 89 91H72L61 66H39L28 91H11L50 7Z" stroke="${c}" stroke-width="6.5" stroke-linejoin="round"/><circle cx="50" cy="49" r="5.5" fill="${c}"/></svg>`; }

/* ---------- Centro documental: formatos + plantillas (estilo Canva, identidad ANIMA) ---------- */
const DOC_FORMATS=[
  {id:"cotizacion", t:"Cotización",         ico:"₵", d:"Presupuesto detallado, ítem por ítem."},
  {id:"propuesta",  t:"Propuesta",          ico:"✦", d:"Concepto + inversión. La obra se explica con palabras."},
  {id:"factura",    t:"Factura · Honorarios", ico:"$", d:"Cobro formal de un trabajo entregado."},
  {id:"orden",      t:"Orden de trabajo",    ico:"◷", d:"Lo acordado, listo para producción."},
  {id:"anticipo",   t:"Recibo de anticipo",  ico:"⛨", d:"Comprobante del anticipo para iniciar."},
  {id:"acuerdo",    t:"Acuerdo breve",       ico:"❏", d:"Alcance, plazos y condiciones en una página."}
];
const docFmt=id=>DOC_FORMATS.find(f=>f.id===id)||DOC_FORMATS[0];
const TEMPLATES=[
  {id:"mural_pub", t:"Mural publicitario", ico:"🜂", disc:"Muralismo · Marca", fmt:"propuesta",
   note:"Anticipo 50% para iniciar (cubre materiales, pre-producción y boceto). Saldo contra entrega. Incluye documentación fotográfica del proceso. Validez 15 días.",
   items:[["Concepto + boceto (dirección creativa)",1,"proyecto"],["Intervención mural",1,"m²"],["Materiales (aerosol / acrílico)",1,"global"],["Jornadas de ejecución",1,"jornada"],["Documentación foto + video",1,"global"]]},
  {id:"mural_dec", t:"Mural decorativo", ico:"◈", disc:"Muralismo · Espacio", fmt:"cotizacion",
   note:"El concepto parte del espacio y de quién lo vive. Anticipo 50%. Validez 15 días.",
   items:[["Visita y lectura del espacio",1,"visita"],["Concepto y paleta",1,"proyecto"],["Intervención mural",1,"m²"],["Materiales",1,"global"]]},
  {id:"foto", t:"Sesión fotográfica", ico:"❍", disc:"Fotografía", fmt:"cotizacion",
   note:"Incluye edición de seleccionados y entrega digital en alta resolución. Anticipo 50%.",
   items:[["Pre-producción y dirección",1,"sesión"],["Jornada de fotografía",1,"jornada"],["Edición y retoque",1,"global"],["Entrega Fine Art (opcional)",1,"global"]]},
  {id:"taller", t:"Taller / Workshop", ico:"✲", disc:"Educación · Arte urbano", fmt:"propuesta",
   note:"Incluye materiales para participantes. Cupo según espacio. Anticipo para reservar la fecha.",
   items:[["Diseño del taller",1,"global"],["Sesión / clase",1,"sesión"],["Materiales por participante",1,"persona"]]},
  {id:"direccion", t:"Dirección creativa", ico:"✦", disc:"Conceptual", fmt:"propuesta",
   note:"Honorarios por desarrollo conceptual y supervisión artística. No incluye ejecución de terceros.",
   items:[["Investigación y concepto",1,"global"],["Desarrollo de narrativa visual",1,"global"],["Supervisión artística",1,"jornada"]]},
  {id:"tattoo", t:"Sesión de tatuaje", ico:"❂", disc:"Tatuaje", fmt:"cotizacion",
   note:"Incluye diseño personalizado. El abono reserva la fecha y cubre el diseño.",
   items:[["Diseño personalizado",1,"diseño"],["Sesión de tatuaje",1,"sesión"]]},
  {id:"diseno", t:"Diseño / Branding", ico:"▦", disc:"Diseño", fmt:"cotizacion",
   note:"Incluye 2 rondas de ajustes y entrega de archivos editables. Anticipo 50%.",
   items:[["Investigación de marca",1,"global"],["Propuesta de identidad",1,"global"],["Entrega de archivos",1,"global"]]},
  {id:"musica", t:"Producción musical", ico:"♪", disc:"Música", fmt:"cotizacion",
   note:"Incluye mezcla. Masterización opcional. Entrega de stems a pedido.",
   items:[["Producción / arreglo",1,"tema"],["Grabación",1,"jornada"],["Mezcla",1,"tema"],["Masterización (opcional)",1,"tema"]]},
  {id:"obra", t:"Obra original · Fine Art", ico:"◆", disc:"Coleccionismo", fmt:"factura",
   note:"Obra única con certificado de autenticidad. Embalaje y envío según destino.",
   items:[["Obra original",1,"pieza"],["Certificado de autenticidad",1,"global"],["Embalaje y envío",1,"global"]]}
];
const tplKey = a => "anima_templates_"+(a.almaId||a.id);
function loadTpls(a){ try{ return JSON.parse(localStorage.getItem(tplKey(a)))||[]; }catch(e){ return []; } }
function saveTpls(a,t){ localStorage.setItem(tplKey(a), JSON.stringify(t)); }
function normItem(it){ return Array.isArray(it)?{desc:it[0]||"",qty:it[1]||1,unit:it[2]||"unidad",price:it[3]||0}:{desc:it.desc||"",qty:it.qty||1,unit:it.unit||"unidad",price:it.price||0}; }
function applyTemplate(tpl){
  quoteDraft=blankQuote();
  quoteDraft.docType=tpl.fmt||"cotizacion"; quoteDraft.title=tpl.t||docFmt(quoteDraft.docType).t;
  quoteDraft.discipline=tpl.disc||""; quoteDraft.notes=tpl.note||"";
  const its=(tpl.items||[]).map(normItem); quoteDraft.items=its.length?its:[{desc:"",qty:1,price:0,unit:"unidad"}];
}
function cotUseFormat(id){ quoteDraft=blankQuote(); quoteDraft.docType=id; quoteDraft.title=docFmt(id).t; state.cotMode="editor"; state.cotTab="contenido"; renderView(); }
function cotUseTemplate(id){ const a=me(); const tpl=TEMPLATES.find(t=>t.id===id)||loadTpls(a).find(t=>t.id===id); if(!tpl) return; applyTemplate(tpl); state.cotMode="editor"; state.cotTab="contenido"; renderView(); }
function cotBlank(){ quoteDraft=blankQuote(); state.cotMode="editor"; state.cotTab="contenido"; renderView(); }
function cotGallery(){ state.cotMode="galeria"; renderView(); }
function cotSaveTemplate(){
  readQuoteForm(); const a=me();
  const name=prompt("Nombre de la plantilla:", quoteDraft.title||"Mi plantilla"); if(!name) return;
  const list=loadTpls(a);
  list.unshift({ id:"t"+Date.now(), t:name, ico:"✶", disc:quoteDraft.discipline||"", fmt:quoteDraft.docType||"cotizacion",
    note:quoteDraft.notes||"", items:quoteDraft.items.map(it=>({desc:it.desc,qty:it.qty,unit:it.unit,price:it.price})), custom:true });
  saveTpls(a,list); alert("Plantilla guardada ✓ Aparecerá en «Mis plantillas».");
}
function cotDelTemplate(id){ const a=me(); if(!confirm("¿Eliminar esta plantilla?"))return; saveTpls(a,loadTpls(a).filter(t=>t.id!==id)); renderView(); }
let quoteDraft = blankQuote();
const quotesKey = a => "anima_quotes_"+(a.almaId||a.id);
function loadQuotes(a){ try{ return JSON.parse(localStorage.getItem(quotesKey(a)))||[]; }catch(e){ return []; } }
function saveQuotes(a,q){ localStorage.setItem(quotesKey(a), JSON.stringify(q)); }
function quoteTotals(){ const sub=quoteDraft.items.reduce((t,it)=>t+(+it.qty||0)*(+it.price||0),0); const tax=sub*(+quoteDraft.taxPct||0)/100; return {sub,tax,total:sub+tax}; }
// Lee sólo los campos presentes en el DOM (cada pestaña del inspector
// muestra un subconjunto), así cambiar de pestaña nunca borra datos.
function readQuoteForm(){
  const el=id=>document.getElementById(id); const g=id=>{const e=el(id);return e?e.value:null;};
  const set=(k,id)=>{ const v=g(id); if(v!==null) quoteDraft[k]=v; };
  set("title","q_title"); set("client","q_client"); set("date","q_date");
  set("discipline","q_disc"); set("currency","q_cur"); set("notes","q_notes");
  set("accent","q_accent"); set("font","q_font");
  const tax=g("q_tax"); if(tax!==null) quoteDraft.taxPct=+tax||0;
  const fmt=g("q_fmt"); if(fmt!==null) quoteDraft.docType=fmt;
  const cv=el("q_cover"); if(cv) quoteDraft.cover=cv.checked;
  const lg=el("q_logo"); if(lg) quoteDraft.showLogo=lg.checked;
  if(el("qi_desc_0")){ const items=[]; let i=0; while(el("qi_desc_"+i)){ items.push({desc:g("qi_desc_"+i)||"",qty:+g("qi_qty_"+i)||0,price:+g("qi_price_"+i)||0,unit:g("qi_unit_"+i)||"unidad"}); i++; } quoteDraft.items=items; }
}
function vCotizador(a){ return state.cotMode==="editor" ? vCotEditor(a) : vCotGaleria(a); }

function vCotGaleria(a){
  const saved = a.live
    ? (state.cloudQuotes||[]).map(q=>({id:q.id,title:q.title,client:q.client_name,date:(q.created_at||"").slice(0,10)}))
    : loadQuotes(a);
  const mine = loadTpls(a);
  const fmtStrip = DOC_FORMATS.map(f=>`<button class="doc-fmt" data-cotfmt="${f.id}"><span class="df-ico">${f.ico}</span><b>${f.t}</b><small>${f.d}</small></button>`).join("");
  const tplCard = (t,custom)=>`<div class="tpl-card" data-cottpl="${t.id}">
      ${custom?`<button class="ia danger tpl-del" data-cottpldel="${t.id}" title="Eliminar">✕</button>`:``}
      <span class="tpl-ico">${t.ico||"✶"}</span>
      <b>${esc(t.t)}</b>
      <small class="muted">${esc(t.disc||docFmt(t.fmt).t)}</small>
      <span class="pill" style="margin-top:8px;width:max-content">${docFmt(t.fmt).ico} ${docFmt(t.fmt).t}</span>
      <span class="tpl-use">Usar plantilla →</span>
    </div>`;
  return `<div class="grid">
    <div class="card s12 cot-hero">
      <div><span class="pill gold">Centro documental</span>
        <h2 style="font-size:clamp(24px,4vw,34px);letter-spacing:-.05em;margin:12px 0 4px">¿Qué vas a crear hoy?</h2>
        <p class="muted" style="max-width:560px;margin:0">Elige un formato o parte de una plantilla pensada para tu oficio. Todo se exporta en PDF con la identidad de tu Alma.</p>
      </div>
      <button class="btn" data-cotblank>＋ Documento en blanco</button>
    </div>

    <div class="card s12">
      <div class="section-title"><h2 style="font-size:18px">Formatos</h2><div class="spacer"></div><span class="muted" style="font-size:12.5px">El documento que necesitas</span></div>
      <div class="doc-fmts">${fmtStrip}</div>
    </div>

    <div class="card s12">
      <div class="section-title"><h2 style="font-size:18px">Plantillas por oficio</h2><div class="spacer"></div><span class="muted" style="font-size:12.5px">ANIMA es para todo creador</span></div>
      <div class="tpl-grid">${TEMPLATES.map(t=>tplCard(t,false)).join("")}</div>
    </div>

    ${mine.length?`<div class="card s12">
      <div class="section-title"><h2 style="font-size:18px">Mis plantillas</h2><div class="spacer"></div><span class="pill gold">${mine.length}</span></div>
      <div class="tpl-grid">${mine.map(t=>tplCard(t,true)).join("")}</div>
    </div>`:``}

    <div class="card s12">
      <div class="section-title"><h2 style="font-size:18px">Documentos guardados</h2><div class="spacer"></div><span class="muted" style="font-size:12.5px">${saved.length}</span></div>
      ${saved.length?saved.map(q=>`<div class="row"><div class="grow"><b>${esc(q.title)}</b><br><small>${esc(q.client||"—")} · ${esc(q.date)}</small></div>
        <button class="btn ghost sm" data-qload="${q.id}">Abrir</button><button class="ia danger" data-qdelete="${q.id}">✕</button></div>`).join(""):`<p class="muted">Aún no guardas documentos. Crea el primero desde un formato o plantilla.</p>`}
    </div>
  </div>`;
}

// Editor visual: panel de edición (izquierda) + lienzo del documento en vivo (derecha).
function vCotEditor(a){
  const fmt=docFmt(quoteDraft.docType), cur=quoteDraft.currency, tab=state.cotTab||"contenido";
  const tabBtn=(k,t)=>`<button class="cot-tab ${tab===k?'on':''}" data-cottab="${k}">${t}</button>`;
  let panel="";
  if(tab==="contenido"){
    panel=`
      <div class="field"><label>Formato</label><select id="q_fmt">${DOC_FORMATS.map(f=>`<option value="${f.id}" ${f.id===quoteDraft.docType?'selected':''}>${f.ico} ${f.t}</option>`).join("")}</select></div>
      <div class="field"><label>Título del documento</label><input id="q_title" value="${esc(quoteDraft.title)}" placeholder="Cotización mural…"></div>
      <div class="cot-row2">
        <div class="field"><label>Fecha</label><input id="q_date" type="date" value="${esc(quoteDraft.date)}"></div>
        <div class="field"><label>Disciplina</label><input id="q_disc" value="${esc(quoteDraft.discipline)}" placeholder="Mural, tattoo, branding…"></div>
      </div>
      <div class="field"><label>Vínculo <small class="muted">(se sincroniza)</small></label>
        <input id="q_client" list="q_clients" value="${esc(quoteDraft.client)}" placeholder="Nombre del cliente / vínculo">
        <datalist id="q_clients">${(a.clients||[]).map(c=>`<option value="${esc(c.name)}">`).join("")}</datalist></div>
      <div class="field"><label>Notas / condiciones</label><textarea id="q_notes" rows="4" placeholder="Validez, anticipo, plazos, formas de pago…">${esc(quoteDraft.notes)}</textarea></div>`;
  } else if(tab==="items"){
    const itemsRows=quoteDraft.items.map((it,i)=>`<div class="qitem">
        <input id="qi_desc_${i}" placeholder="Concepto / obra / servicio" value="${esc(it.desc)}">
        <input id="qi_qty_${i}" type="number" min="0" step="any" value="${it.qty}" title="Cantidad">
        <input id="qi_unit_${i}" placeholder="unidad" value="${esc(it.unit)}" title="Unidad">
        <input id="qi_price_${i}" type="number" min="0" step="any" value="${it.price}" title="Precio unitario">
        <button class="ia danger" data-qdel="${i}" title="Quitar">✕</button>
      </div>`).join("");
    panel=`<div class="qhead"><span>Concepto</span><span>Cant.</span><span>Unidad</span><span>Precio</span><span></span></div>
      ${itemsRows||`<p class="muted">Agrega tu primer ítem.</p>`}
      <button class="btn sm" data-qadd style="margin-top:10px">+ Ítem</button>
      <div class="cot-row2" style="margin-top:14px">
        <div class="field"><label>Moneda</label><select id="q_cur">${Object.keys(CURRENCIES).map(c=>`<option ${c===cur?'selected':''}>${c}</option>`).join("")}</select></div>
        <div class="field"><label>Impuesto %</label><input id="q_tax" type="number" min="0" step="any" value="${quoteDraft.taxPct}"></div>
      </div>`;
  } else { // diseño
    panel=`
      <div class="field"><label>Tema</label><div class="qd-swatches">${QD_THEMES.map(th=>`<button class="qd-theme ${(quoteDraft.theme||'papel')===th.k?'on':''}" data-qtheme="${th.k}"><span class="qd-prev qd-${th.k}"></span>${th.t}</button>`).join("")}</div></div>
      <div class="field"><label>Color de acento</label><div class="qd-accents">
        ${QD_ACCENTS.map(c=>`<button class="qd-acc ${(quoteDraft.accent||'').toLowerCase()===c?'on':''}" data-qacc="${c}" style="background:${c}"></button>`).join("")}
        <input id="q_accent" type="color" value="${esc(quoteDraft.accent||'#d0aa63')}" title="Color personalizado"></div></div>
      <div class="field"><label>Tipografía</label><select id="q_font">${QD_FONTS.map(f=>`<option value="${f.k}" ${(quoteDraft.font||'mixta')===f.k?'selected':''}>${f.t}</option>`).join("")}</select></div>
      <label class="cot-toggle"><input id="q_cover" type="checkbox" ${quoteDraft.cover!==false?'checked':''}> Portada con banda de color</label>
      <label class="cot-toggle"><input id="q_logo" type="checkbox" ${quoteDraft.showLogo!==false?'checked':''}> Mostrar marca ANIMA + nombre del Alma</label>`;
  }
  return `<div class="grid">
    <div class="card s12 cot-bar">
      <button class="btn ghost sm" data-cotback>← Centro</button>
      <b style="flex:1;font-size:15px;letter-spacing:-.02em">${fmt.ico} ${esc(quoteDraft.title||fmt.t)}</b>
      <button class="btn ghost sm" id="q_tpl" title="Guardar como plantilla">✶ Plantilla</button>
      <button class="btn secondary sm" id="q_save">Guardar</button>
      <button class="btn sm" id="q_export">⤓ PDF</button>
    </div>
    <div class="cot-editor s12">
      <div class="card cot-inspector">
        <div class="cot-tabs">${tabBtn("contenido","Contenido")}${tabBtn("items","Ítems")}${tabBtn("diseno","Diseño")}</div>
        <div class="cot-panel">${panel}</div>
      </div>
      <div class="cot-canvas"><div id="qdoc">${renderQDoc(a)}</div></div>
    </div>
  </div>`;
}
// Renderiza el documento (lienzo en vivo y base del PDF).
function renderQDoc(a, opt){
  opt=opt||{}; const t=quoteTotals(), cur=quoteDraft.currency, fmt=docFmt(quoteDraft.docType);
  const ac=quoteDraft.accent||"#d0aa63"; const theme=opt.print?"claro":(quoteDraft.theme||"papel");
  const font="qf-"+(quoteDraft.font||"mixta");
  const cover=quoteDraft.cover!==false?`<div class="qd-cover"><div class="qd-cover-tx"><span class="qd-kicker">${esc(fmt.t)}</span><h1>${esc(quoteDraft.title||"Sin título")}</h1>${quoteDraft.discipline?`<p>${esc(quoteDraft.discipline)}</p>`:""}</div>${quoteDraft.showLogo!==false?`<span class="qd-mark">${animaMark("#fff")}</span>`:""}</div>`:"";
  const head=quoteDraft.showLogo!==false?`<div class="qd-brand"><span class="qd-bmark">${animaMark(ac)}</span><b>${esc(a.name)}</b><small>ANIMA</small></div>`:"";
  const meta=`<div class="qd-meta"><div><span>Para</span><b>${esc(quoteDraft.client||"—")}</b></div><div><span>Fecha</span><b>${esc(quoteDraft.date||"")}</b></div><div><span>Documento</span><b>${esc(fmt.t)}</b></div></div>`;
  const rows=quoteDraft.items.filter(it=>it.desc||it.price).map(it=>`<tr><td>${esc(it.desc||"—")}</td><td>${it.qty}</td><td>${esc(it.unit)}</td><td>${fmtq(it.price,cur)}</td><td>${fmtq((+it.qty||0)*(+it.price||0),cur)}</td></tr>`).join("")||`<tr><td colspan="5" style="opacity:.5">Agrega ítems en la pestaña «Ítems»…</td></tr>`;
  const notes=quoteDraft.notes?`<div class="qd-notes"><h3>Notas y condiciones</h3><p>${esc(quoteDraft.notes)}</p></div>`:"";
  return `<div class="qdoc qd-${theme} ${font}" style="--qa:${esc(ac)}">
    ${cover}
    <div class="qd-body">
      ${head}${meta}
      <table class="qd-table"><thead><tr><th>Concepto</th><th>Cant.</th><th>Unidad</th><th>P. unit.</th><th>Subtotal</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="qd-totals"><div><span>Subtotal</span><b>${fmtq(t.sub,cur)}</b></div><div><span>Impuesto (${quoteDraft.taxPct||0}%)</span><b>${fmtq(t.tax,cur)}</b></div><div class="qd-grand"><span>Total</span><b>${fmtq(t.total,cur)}</b></div></div>
      ${notes}
      <div class="qd-foot">${esc(a.name)}${a.city?" · "+esc(a.city):""}${a.country?" "+esc(a.country):""} · ANIMA — Technology System Connection</div>
    </div>
  </div>`;
}
function qSetTab(k){ readQuoteForm(); state.cotTab=k; renderView(); }
function qSetTheme(k){ readQuoteForm(); quoteDraft.theme=k; renderView(); }
function qSetAccent(c){ readQuoteForm(); quoteDraft.accent=c; renderView(); }
// Refresca sólo el lienzo (sin re-render del inspector → conserva el foco al escribir).
function qLive(){ const el=document.getElementById("qdoc"); if(el){ readQuoteForm(); el.innerHTML=renderQDoc(me()); } }
function qAddItem(){ readQuoteForm(); quoteDraft.items.push({desc:"",qty:1,price:0,unit:"unidad"}); renderView(); }
function qDelItem(i){ readQuoteForm(); quoteDraft.items.splice(i,1); if(!quoteDraft.items.length) quoteDraft.items.push({desc:"",qty:1,price:0,unit:"unidad"}); renderView(); }
function qNew(){ quoteDraft=blankQuote(); renderView(); }
async function qSave(){
  readQuoteForm(); const a=me();
  if(a.live) return qSaveCloud(a);
  const list=loadQuotes(a);
  if(!quoteDraft.id){ quoteDraft.id="q"+Date.now(); list.unshift(JSON.parse(JSON.stringify(quoteDraft))); }
  else { const i=list.findIndex(x=>x.id===quoteDraft.id); if(i>=0) list[i]=JSON.parse(JSON.stringify(quoteDraft)); else list.unshift(JSON.parse(JSON.stringify(quoteDraft))); }
  saveQuotes(a,list); renderView(); alert("Cotización guardada.");
}
async function qSaveCloud(a){
  const t=quoteTotals();
  const wasNew=!quoteDraft.id;
  try{
    let clientId=quoteDraft.client_id||null;
    if(quoteDraft.client){
      let c=(a.clients||[]).find(x=>(x.name||"").toLowerCase()===quoteDraft.client.toLowerCase());
      if(!c){ const row=await Cloud.insertRow("clients",{alma_id:a.almaId,name:quoteDraft.client}); c={_id:row.id,name:row.name}; (a.clients||(a.clients=[])).unshift(c); }
      clientId=c._id;
    }
    let projectId=quoteDraft.project_id||null;
    if(!projectId && quoteDraft.title){
      const total=Math.round(t.total);
      const prow=await Cloud.insertRow("projects",{alma_id:a.almaId,title:quoteDraft.title,client:quoteDraft.client||null,status:"Planificado",pct:0,budget:total,paid:0,client_id:clientId});
      projectId=prow.id; a.projects.unshift({_id:prow.id,t:quoteDraft.title,st:"Planificado",pct:0,budget:total,paid:0,client:quoteDraft.client||""});
    }
    const payload={ alma_id:a.almaId, client_id:clientId, project_id:projectId, title:quoteDraft.title, client_name:quoteDraft.client,
      discipline:quoteDraft.discipline, currency:quoteDraft.currency, tax_pct:quoteDraft.taxPct, notes:quoteDraft.notes,
      items:quoteDraft.items, subtotal:Math.round(t.sub), total:Math.round(t.total), doc_type:quoteDraft.docType,
      design:{ theme:quoteDraft.theme, accent:quoteDraft.accent, font:quoteDraft.font, cover:quoteDraft.cover, showLogo:quoteDraft.showLogo } };
    if(quoteDraft.id){ await Cloud.updateRow("quotes",quoteDraft.id,payload); }
    else { const qrow=await Cloud.insertRow("quotes",payload); quoteDraft.id=qrow.id; }
    quoteDraft.client_id=clientId; quoteDraft.project_id=projectId;
    if(typeof leadTrasCotizar==="function") await leadTrasCotizar(quoteDraft, Math.round(t.total));   // Centro de clientes: queda cotizada
    state.cloudQuotes=await Cloud.quotes(a.almaId);
    // LUMBRE · Obsidian (Etapa 1): solo la primera vez que nace la cotización.
    if(wasNew && (typeof LumbrePermissions!=="undefined") && LumbrePermissions.canUseRealLumbre()
      && (typeof ObsidianService!=="undefined") && ObsidianService.isConnected()){
      ObsidianService.saveQuote({ id:quoteDraft.id, title:quoteDraft.title, client_name:quoteDraft.client,
        total:Math.round(t.total), currency:quoteDraft.currency, status:quoteDraft.status||"" }, a.name).catch(()=>{});
    }
    renderAll(); alert("Cotización guardada en la nube ✓ Vínculo y proyecto enlazados.");
  }catch(e){ alert("No se pudo guardar la cotización: "+(e.message||e)); }
}
function qLoad(id){
  const a=me(); state.cotMode="editor"; state.cotTab="contenido"; const D=blankQuote();
  if(a.live){ const q=(state.cloudQuotes||[]).find(x=>x.id===id); const dz=q&&q.design||{};
    if(q){ quoteDraft={ id:q.id, client_id:q.client_id, project_id:q.project_id, docType:q.doc_type||"cotizacion", title:q.title||"Cotización", client:q.client_name||"",
      date:(q.created_at||"").slice(0,10), discipline:q.discipline||"", currency:q.currency||"CLP", taxPct:+q.tax_pct||0, notes:q.notes||"",
      items:(q.items&&q.items.length)?q.items:[{desc:"",qty:1,price:0,unit:"unidad"}],
      theme:dz.theme||D.theme, accent:dz.accent||D.accent, font:dz.font||D.font, cover:dz.cover!==false, showLogo:dz.showLogo!==false }; renderView(); }
    return;
  }
  const ql=loadQuotes(a).find(x=>x.id===id); if(ql){ quoteDraft=Object.assign(D,JSON.parse(JSON.stringify(ql))); renderView(); }
}
async function qDeleteSaved(id){
  if(!confirm("¿Eliminar esta cotización?"))return; const a=me();
  if(a.live){ try{ await Cloud.deleteRow("quotes",id); state.cloudQuotes=await Cloud.quotes(a.almaId); renderView(); }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); } return; }
  saveQuotes(a,loadQuotes(a).filter(x=>x.id!==id)); renderView();
}
function qExport(){
  readQuoteForm();
  // El PDF usa el mismo lienzo que ves, en variante para impresión (fondo claro).
  document.getElementById("printArea").innerHTML=renderQDoc(me(),{print:true});
  window.print();
}

/* --- Comunidad --- */
function roster(){ return (state.cloudAlmas && state.cloudAlmas.length) ? state.cloudAlmas : state.almas; }
const liveMode = () => !!(state.cloudAlmas && state.cloudAlmas.length);
function authorOf(id){ return (state.cloudAlmas||[]).find(x=>x.id===id) || {name:"Alma",color:"#888"}; }
/* ESTADO DEL ÁRBOL — evoluciona según cuántas Almas lo habitan.
   Semilla → Brote → Raíz → Tronco → Bosque → Santuario Vivo. */
const TREE_STAGES=[
  {key:"semilla",  label:"Semilla",        glyph:"🌰", min:0},
  {key:"brote",    label:"Brote",          glyph:"🌱", min:10},
  {key:"raiz",     label:"Raíz",           glyph:"🌿", min:25},
  {key:"tronco",   label:"Tronco",         glyph:"🪴", min:50},
  {key:"bosque",   label:"Bosque",         glyph:"🌳", min:75},
  {key:"santuario",label:"Santuario Vivo", glyph:"🜁", min:100}
];
function treeStage(n){ let s=TREE_STAGES[0]; for(const t of TREE_STAGES){ if((n||0)>=t.min) s=t; }
  const idx=TREE_STAGES.indexOf(s), next=TREE_STAGES[idx+1]||null;
  const lo=s.min, hi=next?next.min:100; const pct=Math.max(0,Math.min(100,Math.round(((n-lo)/Math.max(1,hi-lo))*100)));
  return { ...s, idx, next, pct }; }
/* Categorías de Huella — lenguaje de ANIMA (no nombres tradicionales).
   Obra=comparto un trabajo · Semilla=idea/inspiración · Búsqueda=pregunta ·
   Hito=logro · Llamado=anuncio. (Las Huellas del Ritual llevan su propio sello.) */
const POST_CATS = [
  { key:"obra",     label:"Obra",     glyph:"▦" },
  { key:"semilla",  label:"Semilla",  glyph:"🌱" },
  { key:"busqueda", label:"Búsqueda", glyph:"✧" },
  { key:"hito",     label:"Hito",     glyph:"✷" },
  { key:"llamado",  label:"Llamado",  glyph:"➶" }
];
function catMeta(k){ return POST_CATS.find(c=>c.key===k); }
function catBadge(p){
  if(p.kind==="ritual") return `<span class="post-cat ritual">🜂 Ritual</span>`;
  const c=catMeta(p.category)||POST_CATS[0];
  return `<span class="post-cat cat-${c.key}">${c.glyph} ${esc(c.label)}</span>`;
}


/* ===========================================================
   HUELLAS ERRANTES (world_wandering_traces)
   -----------------------------------------------------------
   Un visualizador contemplativo de portafolios: muestra obras
   individuales tomadas al azar de los portafolios PÚBLICOS de
   las Almas. No es un feed: no hay scroll infinito, ni orden por
   popularidad/fecha. Una señal creativa a la vez (o una pequeña
   Constelación). Identidad blanca, minimalista; pixel solo detalle.
   =========================================================== */
function wtShuffle(arr){ const a=arr.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const t=a[i];a[i]=a[j];a[j]=t; } return a; }
function wtDistinctAlmas(pool){ return new Set((pool||[]).map(t=>t.alma&&t.alma.id)).size; }
/* Elige UNA Huella: prioriza un Alma que no se haya visto recién (diversidad). */
function wtPickOne(){
  const pool=state.wtPool||[]; if(!pool.length){ state.wtCurrent=null; return; }
  const recent=state.wtRecent||[];
  const shuffled=wtShuffle(pool);
  const pick = shuffled.find(t=> !recent.includes(t.alma.id)) || shuffled[0];
  state.wtCurrent=pick;
  const cap=Math.max(1, Math.min(6, wtDistinctAlmas(pool)-1));
  state.wtRecent=[pick.alma.id, ...recent.filter(id=>id!==pick.alma.id)].slice(0,cap);
}
/* Rejilla "Otras Huellas": 6–9 obras (sin la destacada), una por Alma cuando
   se pueda, para explorar diversidad de disciplinas/países. */
function wtPickConstel(){
  const curId = state.wtCurrent && state.wtCurrent.id;
  const pool=(state.wtPool||[]).filter(t=>t.id!==curId);
  const target=Math.max(6, Math.min(9, pool.length||0));
  const shuffled=wtShuffle(pool); const byAlma=new Set(); const out=[];
  for(const t of shuffled){ if(out.length>=target) break; if(byAlma.has(t.alma.id)) continue; byAlma.add(t.alma.id); out.push(t); }
  if(out.length<target){ for(const t of shuffled){ if(out.length>=target) break; if(out.indexOf(t)<0) out.push(t); } }
  state.wtConstel=out;
}
async function wtSaveHuella(id){
  const a=me(); if(!a.live){ toast("Entra a tu Alma para guardar Huellas."); return; }
  const t=(state.wtPool||[]).find(x=>x.id===id); if(!t) return;
  state.wtSaved=state.wtSaved||new Set(); if(state.wtSaved.has(id)) return;
  const al=t.alma||{};
  const title="Huella · "+(t.title||("Obra de "+(al.name||"un Alma")));
  const detail=(al.name||"Alma")+(al.role?(" · "+al.role):"")+(t.title?(" — “"+t.title+"”"):"")+(al.country?(" · "+countryLabel(al.country)):"");
  try{
    const item={t:title,d:detail};
    if(a.live){ const row=await Cloud.insertRow("memories",{title:title,detail:detail,alma_id:a.almaId}); item._id=row.id; }
    (a.memories||(a.memories=[])).unshift(item);
    state.wtSaved.add(id); save(); toast("✦ Huella guardada en tus Memorias");
    if(state.view==="world_wandering_traces") renderView();
  }catch(e){ toast("No se pudo guardar la Huella."); }
}
/* Chispa: gesto sutil, sin contador público competitivo. */
function wtSendChispa(id){
  state.wtSparked=state.wtSparked||new Set(); if(state.wtSparked.has(id)) return;
  state.wtSparked.add(id);
  const t=(state.wtPool||[]).find(x=>x.id===id), al=t&&t.alma||{};
  try{ const a=me(); if(a.live && t){ Cloud.emitEcho("senal","✦ Una Chispa viajó hacia una Huella de "+(al.name||"un Alma")).catch(()=>{}); } }catch(e){}
  toast("✦ Chispa enviada");
  const card=document.querySelector('[data-wtcard]'); if(card){ card.classList.add("he-pulse"); setTimeout(()=>card.classList.remove("he-pulse"),700); }
  document.querySelectorAll('[data-wtchispa]').forEach(b=>{ if(b.dataset.wtchispa===id){ b.classList.add("wt-sent"); b.innerHTML="✦ Chispa enviada"; } });
}
function wtScrollTop(){ try{ const el=document.querySelector(".he-stage"); if(el&&el.scrollIntoView){ el.scrollIntoView({behavior:"smooth",block:"start"}); } else { window.scrollTo({top:0,behavior:"smooth"}); } }catch(e){} }
async function addWorldNotice(){
  if(!isCreator) return; const g=x=>document.getElementById(x);
  const title=(g("ntTitle").value||"").trim(); if(!title) return;
  const body=(g("ntBody").value||"").trim(); const link=(g("ntLink").value||"").trim();
  try{ await Cloud.worldNoticeAdd(title, body, link); state.cloudNotices=await Cloud.worldNotices(); renderView(); toast("✦ Aviso fijado en la Voz del Mundo."); }
  catch(e){ alert("No se pudo fijar: "+(e.message||e)); }
}
async function delWorldNotice(id){
  if(!isCreator) return; if(!confirm("¿Quitar este aviso?")) return;
  try{ await Cloud.worldNoticeDelete(id); state.cloudNotices=(state.cloudNotices||[]).filter(n=>n.id!==id); renderView(); }
  catch(e){ alert("No se pudo quitar: "+(e.message||e)); }
}
/* Aviso breve y suave (no satura la pantalla). */
function toast(msg){
  let t=document.getElementById("wtToast");
  if(!t){ t=document.createElement("div"); t.id="wtToast"; t.style.cssText="position:fixed;left:50%;bottom:"+(window.innerWidth<=960?"96px":"26px")+";transform:translateX(-50%);z-index:9999;background:rgba(18,16,24,.92);color:#f5ecd2;padding:11px 18px;border-radius:14px;font-size:14px;box-shadow:0 8px 30px rgba(0,0,0,.3);opacity:0;transition:opacity .3s,transform .3s"; document.body.appendChild(t); }
  t.textContent=msg; requestAnimationFrame(()=>{ t.style.opacity="1"; t.style.transform="translateX(-50%) translateY(-4px)"; });
  clearTimeout(t._h); t._h=setTimeout(()=>{ t.style.opacity="0"; t.style.transform="translateX(-50%)"; },2600);
}
/* El tope del plan lo aplica la base, no esta pantalla. supabase.js avisa por
   un evento en cuanto una inserción choca, y el aviso se da aquí una sola vez
   para todo el Taller: sin esto, la persona ve que "no pasó nada" y no sabe
   por qué. */
document.addEventListener("anima:cupo", function(e){
  toast((e.detail && e.detail.mensaje) || "Tu plan llegó a su tope.");
});

/* Uso y tope de cada cuota. Se pide una vez y se repinta Mi Plan si es la
   ventana abierta — el mismo patrón de loadSantMeta. */
async function loadCuotas(){
  if(!Cloud.enabled || state.cuotas) return;
  try{
    state.cuotas = await Cloud.cuotas();
    if(state.view === "miplan") renderView();
  }catch(e){ state.cuotas = []; }
}

/* ===========================================================
   ESENCIA — Recompensas de crecimiento (primeros pasos).
   Otorgan Esencia visible (xp) por hitos para que el Alma sienta pronto
   "estoy creciendo dentro de ANIMA". Las de "primera vez" se cobran una
   sola vez por Alma; el ingreso diario, una vez por día. Registro durable
   en el dispositivo; los hitos por conteo (1ª obra/proyecto) son además
   idempotentes por naturaleza. Aditivo: se suma a la xp por acción.
   =========================================================== */
/* Config de la experiencia (montos por acción). El Creador la edita en la
   Consola; el cobro real usa SIEMPRE el valor del servidor. */
async function loadRewardConfig(){
  if(!Cloud.enabled) return;
  try{ const rows=await Cloud.rewardConfig(); state.rewardCfg={}; rows.forEach(r=>state.rewardCfg[r.key]=r); }catch(e){}
}
function rewardAmt(key, def){ const c=state.rewardCfg&&state.rewardCfg[key]; if(!c) return def; if(c.enabled===false) return 0; return (typeof c.amount==="number")?c.amount:def; }
/* Registro local de respaldo (solo cuando no hay nube). */
function rewardKey(){ return "anima_rewards_"+(me().almaId||me().id||"local"); }
function rewardStore(){ try{ return JSON.parse(localStorage.getItem(rewardKey()))||{}; }catch(e){ return {}; } }
function rewardSave(s){ try{ localStorage.setItem(rewardKey(), JSON.stringify(s)); }catch(e){} }
function esenciaToast(amount, reason){ toast("✦ +"+amount+" Esencia"+(reason?" · "+reason:"")); }
/* Suma de Esencia repetible (no se rastrea). Atómica si hay nube. */
async function grantEsencia(amount, reason, opts){
  const a=me(); if(!amount || amount<=0 || !a) return;
  a.xp=(a.xp||0)+amount;
  if(a.live){ try{ await Cloud.setXP(a.almaId, a.xp); }catch(e){} }
  save();
  if(!(opts&&opts.silent)) esenciaToast(amount, reason);
}
/* Otorga una sola vez por clave (durable y CROSS-DEVICE vía servidor). El monto
   lo decide el servidor (reward_config). 'amount' es solo respaldo offline/toast.
   Devuelve true si se otorgó ahora. */
async function rewardOnce(key, amount, reason){
  const a=me();
  if(a && a.live && Cloud.enabled){
    try{
      const r=await Cloud.claimReward(key);
      if(typeof (r&&r.xp)==="number"){ a.xp=r.xp; save(); }
      if(r && r.granted){ esenciaToast(r.amount||amount, reason); return true; }
      return false;   // ya cobrada (otro dispositivo / sesión anterior) o deshabilitada
    }catch(e){ /* sin red: respaldo local */ }
  }
  const s=rewardStore(); if(s[key]) return false;
  s[key]=Date.now(); rewardSave(s);
  await grantEsencia(amount, reason);
  return true;
}
/* Otorga una vez por día (clave + fecha → única por jornada). */
async function rewardDaily(key, amount, reason){
  const today=new Date().toISOString().slice(0,10);
  if(me() && me().live && Cloud.enabled) return rewardOnce(key+":"+today, amount, reason);
  const s=rewardStore(); if(s[key]===today) return false;
  s[key]=today; rewardSave(s);
  await grantEsencia(amount, reason);
  return true;
}
async function loadPosts(){ if(!Cloud.enabled) return; try{ state.cloudPosts=await Cloud.posts(); await loadPostSparks(); await loadCommentCounts(); if(state.view==="comunidad") renderView(); }catch(e){} }
/* Filtro del muro por categoría — muestra/oculta sin re-render (no pierde texto). */
function applyWallFilter(cat){
  state.wallFilter=cat;
  document.querySelectorAll(".wall-filter .wf-pill").forEach(b=>b.classList.toggle("on", b.dataset.wallfilter===cat));
  document.querySelectorAll("#wallList .post").forEach(p=>{ p.style.display=(cat==="all"||p.dataset.cat===cat)?"":"none"; });
}
/* Conteo de Ecos (comentarios) por Huella. */
async function loadCommentCounts(){
  if(!Cloud.enabled){ state.commentCount={}; return; }
  try{ const rows=await Cloud.allCommentCounts(); const cnt={}; (rows||[]).forEach(r=>{ cnt[r.post_id]=(cnt[r.post_id]||0)+1; }); state.commentCount=cnt; }
  catch(e){ state.commentCount=state.commentCount||{}; }
}
/* Chispas por Huella: conteo por post + las que dio mi Alma. */
async function loadPostSparks(){
  if(!Cloud.enabled){ state.postSparkCount={}; state.mySparkSet=new Set(); return; }
  try{
    const rows=await Cloud.allPostSparks(); const cnt={}; const mine=new Set(); const myId=me().almaId;
    rows.forEach(r=>{ cnt[r.post_id]=(cnt[r.post_id]||0)+1; if(myId && r.alma_id===myId) mine.add(r.post_id); });
    state.postSparkCount=cnt; state.mySparkSet=mine;
  }catch(e){ state.postSparkCount=state.postSparkCount||{}; state.mySparkSet=state.mySparkSet||new Set(); }
}
/* Vínculos: a quién sigo (vinculo) y quién me sigue → Constelaciones (mutuos). */
async function loadFollows(){
  const a=me();
  if(!Cloud.enabled || !a.live){ state.following=new Set(); state.followers=new Set(); return; }
  try{
    const f=await Cloud.myFollowing(a.almaId); state.following=new Set((f||[]).map(r=>r.following_alma_id));
    const r=await Cloud.myFollowers(a.almaId); state.followers=new Set((r||[]).map(x=>x.follower_alma_id));
  }catch(e){ state.following=state.following||new Set(); state.followers=state.followers||new Set(); }
}
/* Pinta el estado de la Chispa SOLO en sus botones (feed + modal), sin
   re-renderizar la vista: así el muro no salta al inicio al dar una Chispa. */
function paintSpark(postId){
  const on=!!(state.mySparkSet && state.mySparkSet.has(postId));
  const sc=(state.postSparkCount && state.postSparkCount[postId])||0;
  document.querySelectorAll('[data-spark="'+String(postId).replace(/"/g,'')+'"]').forEach(function(btn){
    btn.classList.toggle("on", on);
    btn.title = on ? "Quitar tu Chispa" : "Dar una Chispa";
    const b=btn.querySelector("b"); if(b) b.textContent=sc;
  });
}
/* Dar / quitar una Chispa a una Huella (máx. 1 por Alma). Optimista. */
async function doSpark(postId){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para dar una Chispa."); return; }
  state.mySparkSet=state.mySparkSet||new Set(); state.postSparkCount=state.postSparkCount||{};
  const had=state.mySparkSet.has(postId);
  if(had){ state.mySparkSet.delete(postId); state.postSparkCount[postId]=Math.max(0,(state.postSparkCount[postId]||1)-1); }
  else { state.mySparkSet.add(postId); state.postSparkCount[postId]=(state.postSparkCount[postId]||0)+1; }
  paintSpark(postId);   // actualización en sitio (conserva el scroll del muro)
  try{
    const n=await Cloud.togglePostSpark(postId);
    if(n!=null){ state.postSparkCount[postId]=n; paintSpark(postId); }
    if(!had && window.WorldTree) WorldTree.onEco({ almaName:a.name, country:a.country });
  }catch(e){ await loadPostSparks(); paintSpark(postId); }
}
/* Vincular / desvincular a otra Alma. Si es mutuo, nace una Constelación. */
async function doFollow(id){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para vincularte."); return; }
  if(id===a.almaId) return;
  try{
    const nowFollowing=await Cloud.toggleFollow(id);
    state.following=state.following||new Set();
    if(nowFollowing) state.following.add(id); else state.following.delete(id);
    if(nowFollowing && state.followers && state.followers.has(id)){
      const other=authorOf(id); const nick=(a.name||"Alma").split(" ")[0]; const onick=((other&&other.name)||"otra Alma").split(" ")[0];
      toast("✦ Nació una Constelación con "+((other&&other.name)||"otra Alma"));
      try{ Cloud.emitEcho("eco","✦ "+nick+" y "+onick+" forman una nueva Constelación"); }catch(_){}
    }
    // Esencia: +100 por cada Alma nueva con la que te vinculas (sin re-farmeo).
    if(nowFollowing) await rewardOnce("vinculo:"+id,100,"Te vinculaste con un Alma");
    openPublic(id);
    if(state.view==="comunidad"||state.view==="mundo") renderView();
  }catch(e){ alert("No se pudo vincular: "+(e.message||e)); }
}
async function publishChangelog(){
  if(!isCreator) return; const msg=document.getElementById("chMsg");
  const title=(document.getElementById("chTitle").value||"").trim();
  const body=(document.getElementById("chBody").value||"").trim();
  const tag=(document.getElementById("chTag").value||"").trim();
  if(!title){ if(msg) msg.textContent="Escribe un título."; return; }
  if(msg) msg.textContent="Publicando…";
  try{ await Cloud.addChangelog({ title, body:body||null, tag:tag||null }); state.cloudChangelog=await Cloud.changelog(); renderView(); }
  catch(e){ if(msg) msg.textContent="No se pudo publicar: "+(e.message||e); }
}
async function deleteChangelogEntry(id){
  if(!isCreator) return; if(!confirm("¿Eliminar esta entrada de la Crónica?")) return;
  try{ await Cloud.deleteChangelog(id); state.cloudChangelog=(state.cloudChangelog||[]).filter(c=>c.id!==id); renderView(); }
  catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}
async function sendPost(){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para publicar."); return; }
  const title=document.getElementById("postTitle").value.trim(), body=document.getElementById("postBody").value.trim();
  const image_url=(document.getElementById("postImg")||{}).value||"";
  const catEl=document.querySelector(".cat-pick.on"); const category=(catEl&&catEl.dataset.postcat)||state.postCat||"obra";
  if(!title && !body && !image_url) return;
  try{ await Cloud.insertRow("posts",{author_alma_id:a.almaId,kind:"post",title,body,image_url:image_url||null,category});
    // Esencia: 1ª Huella en la Comunidad +300; luego +150 por cada publicación.
    const firstHuella=await rewardOnce("primera_huella",300,"Tu primera Huella en la Comunidad");
    if(!firstHuella) await grantEsencia(rewardAmt("huella",150),"Nueva Huella en la Comunidad");
    if(window.WorldTree) WorldTree.onHuella({ almaName:a.name, branch:branchOf(a), country:a.country, targetId:a.almaId });
    await loadPosts(); }
  catch(e){ alert("No se pudo publicar: "+(e.message||e)); }
}
/* La Rama creativa del Alma (camino) a partir de su disciplina. */
function branchOf(a){
  const d=((a&&(a.discipline||a.role))||"").toLowerCase();
  if(/mural/.test(d)) return "Muralismo";
  if(/foto/.test(d)) return "Fotografía";
  if(/ilustr|dibuj/.test(d)) return "Ilustración";
  if(/m[uú]sic|sonid/.test(d)) return "Música";
  if(/moda|dise[nñ]o|streetwear|textil/.test(d)) return "Moda";
  if(/escrit|poes|letra|guion/.test(d)) return "Escritura";
  if(/3d|render|model/.test(d)) return "3D";
  return (window.WorldTree && WorldTree.branches[Math.floor(Math.random()*WorldTree.branches.length)]) || "Muralismo";
}
function openPost(id){
  const p=(state.cloudPosts||[]).find(x=>x.id===id); if(!p) return; const au=authorOf(p.author_alma_id);
  document.getElementById("postModal").classList.add("open");
  const visitId=(au.id && au.id!==me().almaId)?au.id:"";
  const sc=(state.postSparkCount&&state.postSparkCount[p.id])||0;
  const sparked=state.mySparkSet && state.mySparkSet.has(p.id);
  document.getElementById("postModalBody").innerHTML=`
    <div style="display:flex;gap:10px;align-items:center">
      ${cAvatar(au,"sm",visitId)}
      <div style="flex:1"><b ${visitId?'class="pub-link" data-pub="'+visitId+'"':""}>${esc(au.name)}</b><br><small class="muted">${esc(postDate(p.created_at))}</small></div>
      <button class="spark-btn ${sparked?'on':''}" data-spark="${p.id}" title="${sparked?'Quitar tu Chispa':'Dar una Chispa'}">✦ <b>${sc}</b></button></div>
    <div style="margin-top:10px">${catBadge(p)}</div>
    ${p.title?`<h2 style="margin:10px 0 4px;letter-spacing:-.03em">${esc(p.title)}</h2>`:""}
    ${p.body?`<p style="white-space:pre-wrap">${esc(p.body||"")}</p>`:""}
    ${p.image_url?`<img class="post-modal-img" src="${esc(mediaUrl(p.image_url))}" alt="" loading="lazy" decoding="async">`:""}
    <div class="section-title" style="margin-top:14px"><h3 style="font-size:14px;margin:0">Ecos</h3></div>
    <div id="postComments" class="muted">Cargando…</div>
    <div class="lum-input" style="margin-top:10px"><input id="commentInput" placeholder="Escribe un Eco…"><button class="btn" id="commentSend" data-post="${id}">↑</button></div>`;
  loadComments(id);
}
async function loadComments(postId){
  try{ const cs=await Cloud.comments(postId); const box=document.getElementById("postComments"); if(!box) return;
    box.innerHTML=cs.length?cs.map(c=>{ const au=authorOf(c.author_alma_id);
      const visitId=(au.id && au.id!==me().almaId)?au.id:"";
      return `<div class="row">${cAvatar(au,"sm",visitId)}<div class="grow"><b>${esc(au.name)}</b> <small class="muted">${timeAgo(c.created_at)}</small><br>${esc(c.body)}</div></div>`;
    }).join(""):`<p class="muted">Sé la primera Alma en dejar un Eco.</p>`;
  }catch(e){}
}
async function sendComment(postId){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para dejar un Eco."); return; }
  const el=document.getElementById("commentInput"); const body=el.value.trim(); if(!body) return; el.value="";
  try{ await Cloud.insertRow("comments",{post_id:postId,author_alma_id:a.almaId,body});
    grantEsencia(5,"Dejar un Eco en comunidad");
    if(window.WorldTree) WorldTree.onEco({ almaName:a.name, country:a.country });
    // Alpha 2026: ayudar/responder a otra Alma descubre la insignia Guardián y emite una señal.
    const post=(state.cloudPosts||[]).find(x=>x.id===postId);
    if(post && post.author_alma_id!==a.almaId){
      try{
        const nick=(a.name||"Alma").split(" ")[0];
        Cloud.awardBadge("guardian").then(g=>{ if(g) state.cloudBadges=null; });
        Cloud.log("comentario", { post:postId });
        Cloud.emitEcho("senal", "✦ "+nick+" envió una señal").catch(()=>{});
      }catch(e){}
    }
    loadComments(postId); }catch(e){ alert("No se pudo comentar: "+(e.message||e)); }
}
function closePost(){ document.getElementById("postModal").classList.remove("open"); }




async function toggleVisibility(key){
  const a=me(); if(!a.live) return;
  a.visibility=a.visibility||{};
  if(key==="public") a.visibility.public=!isPublicPf(a);
  else a.visibility[key]=(a.visibility[key]===false); // por defecto visible → al togglear, oculta/restaura
  try{ await Cloud.updateAlma(a.almaId,{visibility:a.visibility}); Cloud.log("visibilidad",{key}); }
  catch(e){ alert("No se pudo guardar: "+(e.message||e)); }
  save(); renderView();
}

async function sendProposal(){
  const a=me(); if(!(a.council||isCreator)){ alert("Solo el Consejo de Almas puede proponer."); return; }
  const title=(document.getElementById("propTitle")||{}).value, body=(document.getElementById("propBody")||{}).value;
  if(!title || !title.trim()){ alert("Escribe un título para tu propuesta."); return; }
  try{
    await Cloud.createProposal(title.trim(), (body||"").trim());
    grantEsencia(20,"Proponer al Consejo");
    state.cloudProposals=null; state.cloudTimeline=null; renderView();
  }catch(e){ alert("No se pudo proponer: "+(e.message||e)); }
}
async function vote(id, val){
  const a=me(); if(!(a.council||isCreator)){ alert("Solo el Consejo de Almas puede votar."); return; }
  try{ await Cloud.castVote(id, val); state.cloudProposals=await Cloud.proposals(); renderView(); }
  catch(e){ alert("No se pudo votar: "+(e.message||e)); }
}

/* --- Santuario --- */
function vSantuario(a){
  if(a.live && a.santuario) return vFogon(a);     // EL FOGÓN — panel principal
  if(a.live && !a.santuario) return vSantCreate(a); // fundar o unirse
  const S=SEED_SANCTUARY, list=roster(), live=liveMode();
  const full=state.almas.filter(x=>x.finance);
  const totalInc=full.reduce((t,x)=>t+sum(rootIncome(x)),0), totalExp=full.reduce((t,x)=>t+sum(x.finance.expense),0);
  const totalProj=full.reduce((t,x)=>t+x.projects.length,0), activeProj=full.reduce((t,x)=>t+x.projects.filter(p=>p.st==="En curso").length,0);
  const top=[...list].sort((x,y)=>(y.xp||0)-(x.xp||0)).slice(0,5);
  const terrMap={}; list.forEach(m=>{ const c=m.territory||m.country; if(c) terrMap[c]=(terrMap[c]||0)+1; });
  const territorios=Object.entries(terrMap).sort((x,y)=>y[1]-x[1]).slice(0,8);
  return `<div class="grid">
    <div class="card s12" style="background:linear-gradient(145deg,rgba(208,170,99,.16),rgba(255,255,255,.7))">
      <span class="pill gold">🜁 Santuario</span><h2 style="font-size:30px;letter-spacing:-.05em;margin:10px 0 4px">${S.emoji} ${S.name}</h2>
      <p class="muted" style="max-width:680px">${S.desc}</p></div>
    <div class="card s3"><div class="stat"><span class="num">${list.length}</span><span class="lbl">Almas</span></div></div>
    <div class="card s3"><div class="stat"><span class="num">${S.clans.length}</span><span class="lbl">Clanes</span></div></div>
    <div class="card s3"><div class="stat"><span class="num">${activeProj}/${totalProj}</span><span class="lbl">Proyectos ${live?'(míos)':'activos'}</span></div></div>
    <div class="card s3"><div class="stat"><span class="num">${money(totalInc-totalExp)}</span><span class="lbl">Ganancia ${live?'(mía)':'general'}</span></div></div>
    <div class="card s7"><div class="section-title"><h2>Clanes del Santuario</h2></div>
      ${S.clans.map(id=>{const c=SEED_CLANS.find(x=>x.id===id); const n=list.filter(m=>m.clan===c.name).length;
        return `<div class="row"><span style="font-size:22px">${c.emoji}</span><div class="grow"><b>${c.name}</b><br><small>${n} Almas · ${c.desc}</small></div></div>`;}).join("")}</div>
    <div class="card s5"><div class="section-title"><h2>Departamentos</h2></div>
      ${S.departments.map(d=>{const l=list.find(x=>x.slug===d.lead)||state.almas.find(x=>x.id===d.lead);return `<div class="row"><div class="grow"><b>${d.t}</b><br><small>Lidera: ${l?esc(l.name):"—"}</small></div></div>`;}).join("")}</div>
    <div class="card s7"><div class="section-title"><h2>Raíz general</h2><div class="spacer"></div><span class="pill">${live?'Privadas':'Agregado'}</span></div>
      ${live?`<p class="muted" style="font-size:13px">🔒 En el sistema vivo la Raíz de cada Alma es <b>privada</b>. Estos números corresponden sólo a tu Alma.</p>`:``}
      <div class="grid" style="gap:14px;margin-top:${live?'10px':'0'}">
        <div class="s4"><div class="stat"><span class="num" style="color:var(--ok);font-size:22px">${money(totalInc)}</span><span class="lbl">Abonos / pagos</span></div></div>
        <div class="s4"><div class="stat"><span class="num" style="color:var(--danger);font-size:22px">${money(totalExp)}</span><span class="lbl">Egresos</span></div></div>
        <div class="s4"><div class="stat"><span class="num" style="font-size:22px">${money(totalInc-totalExp)}</span><span class="lbl">Neto</span></div></div></div></div>
    <div class="card s5"><div class="section-title"><h2>Almas por territorio</h2></div>
      ${territorios.length?territorios.map(([c,n])=>`<div class="row"><div class="grow"><b>${esc(c)}</b></div><span class="chip">${n}</span></div>`).join(""):`<p class="muted" style="font-size:13px">Aún sin territorios declarados.</p>`}</div>
    <div class="card s12"><div class="section-title"><h2>Almas destacadas (Esencia)</h2></div>
      ${top.map((m,i)=>`<div class="row"><b style="color:var(--gold);width:24px">${i+1}</b>${avatarHTML(m,"sm")}<div class="grow"><b>${esc(m.name)}</b><br><small>${esc(m.role||"")}</small></div><span class="chip">${(m.xp||0).toLocaleString("es-CL")} Esencia</span></div>`).join("")}</div>
  </div>`;
}

/* ===========================================================
   CLAN — Equipo, roles y recordatorios (Fase 4)
   Local-first (localStorage por clan) + sincronización en la nube
   best-effort si existen las tablas de la migración 0006.
   =========================================================== */
function roleBadge(role){
  const m={CREADOR:["👑","Creador","#d0aa63"],ADMIN:["◆","Admin","#7b3a8a"],LIDER:["✦","Líder","#3a6f8a"],ALMA:["•","Alma","#8a8170"],COLABORADOR:["•","Alma","#8a8170"],MIEMBRO:["•","Alma","#8a8170"]};
  const [i,l,c]=m[role]||m.ALMA; return `<span class="role-badge" style="--rc:${c}">${i} ${l}</span>`;
}
function planBadge(plan){ const p=PLAN_META[plan]||PLAN_META.ALMA; return `<span class="plan-badge">${p.ico} ${esc(p.t)}</span>`; }
function clanMembers(clan){ return clan ? roster().filter(m=>m.clan===clan) : []; }

function teamKey(clan){ return "anima_team_"+(clan||"_none"); }
function teamLocal(clan){ try{ const d=JSON.parse(localStorage.getItem(teamKey(clan))); if(d&&d.tasks&&d.reminders) return d; }catch(e){} return {tasks:[],reminders:[]}; }
function teamSaveLocal(clan,d){ try{ localStorage.setItem(teamKey(clan), JSON.stringify(d)); }catch(e){} }
function teamCache(clan){ if(!state.teamCache) state.teamCache={}; if(!state.teamCache[clan]) state.teamCache[clan]=teamLocal(clan); const d=state.teamCache[clan]; d.tasks=d.tasks||[]; d.reminders=d.reminders||[]; d.events=d.events||[]; d.projects=d.projects||[]; return d; }

/* Identidad del Clan (nombre/emoji/descripción) — caché por nombre. */
function clanMeta(clan){ return (state.clanMeta && state.clanMeta[clan]) || null; }
async function loadClanMeta(clan){
  if(!clan || !Cloud.enabled) return;
  try{ const c=await Cloud.clan(clan); if(c){ state.clanMeta=state.clanMeta||{}; state.clanMeta[clan]=c; if(state.view==="clanpanel") renderView(); } }catch(e){}
}
async function syncTeam(clan){
  if(!clan || !(Cloud.enabled && me().live)) return;   // sin nube/clan → modo local
  loadClanMeta(clan);
  try{
    const [tasks,reminders,events,projects]=await Promise.all([
      Cloud.teamTasks(clan),Cloud.reminders(clan),
      Cloud.clanEvents(clan).catch(()=>[]),Cloud.clanProjects(clan).catch(()=>[])
    ]);
    if(!state.teamCache) state.teamCache={};
    const prev=state.teamCache[clan]||{};
    state.teamCache[clan]={
      tasks: tasks.map(t=>({id:t.id,title:t.title,assignee:t.assignee,status:t.status||"Pendiente",description:t.description,work_type:t.work_type,priority:t.priority,start:t.start_date,due:t.due_at,notes:t.notes,_cloud:true})),
      reminders: reminders.map(r=>({id:r.id,title:r.title,due:r.due_at,assignee:r.assignee,done:!!r.done,_cloud:true})),
      events: events.map(e=>({id:e.id,title:e.title,date:e.at_date,time:e.at_time,kind:e.kind,notes:e.notes,_cloud:true})),
      projects: projects.map(p=>({id:p.id,title:p.title,assignee:p.assignee,status:p.status||"Pendiente",pct:p.pct||0,due:p.due_at,notes:p.notes,_cloud:true})),
      invites: prev.invites||null, _cloud:true
    };
    if(["equipo","recordatorios","calendario","proyectos_clan","clanpanel"].includes(state.view)) renderView();
  }catch(e){ /* tablas aún no creadas → se mantiene lo local */ }
}

/* Plan de trabajo profesional: formulario completo (crear/editar tarea). */
let taskCtx=null;
function addTeamTask(){ openTaskModal(null,"clan"); }
function openTaskModal(id, scope){
  scope=scope||"clan"; const isSantTask=scope==="sant", isSantProj=scope==="santproj", isSant=isSantTask||isSantProj;
  if(isSant ? !santCanEdit() : !canCollaborate()){ alert(isSant?"Solo el Admin o un Líder del Santuario asigna trabajo.":"Tu rol es de solo lectura en el Clan."); return; }
  const scopeId = isSant ? me().santuario : me().clan;
  if(!scopeId){ alert(isSant?"Necesitas pertenecer a un Santuario.":"Necesitas pertenecer a un Clan."); return; }
  const d = isSant ? santCache(scopeId) : teamCache(scopeId);
  const list = isSantProj ? d.projects : d.tasks;
  const t=id?list.find(x=>x.id===id):null; taskCtx=t?{id,scope}:{scope};
  const g=x=>document.getElementById(x);
  g("taskTitle").textContent=t?(isSantProj?"Editar proyecto":"Editar tarea"):(isSantProj?"Nuevo proyecto del Santuario":isSantTask?"Nueva tarea del Santuario":"Nueva tarea");
  g("tk_title").value=t?(t.title||""):""; g("tk_desc").value=t?(t.description||""):"";
  g("tk_type").value=t?(t.work_type||t.area||""):""; g("tk_start").value=t?(t.start||""):""; g("tk_due").value=t?(t.due||""):"";
  g("tk_priority").value=t?(t.priority||"Media"):"Media"; g("tk_status").value=t?(t.status||"Pendiente"):"Pendiente";
  g("tk_notes").value=t?(t.notes||""):"";
  const members = isSant ? santMembers(scopeId) : clanMembers(scopeId);
  g("tk_assignee").innerHTML=`<option value="">Sin asignar</option>`+members.map(m=>`<option value="${esc(m.name)}" ${t&&t.assignee===m.name?'selected':''}>${esc(m.name)}</option>`).join("");
  g("tk_msg").textContent="";
  g("taskModal").classList.add("open");
}
function closeTaskModal(){ document.getElementById("taskModal").classList.remove("open"); }
async function saveTask(){
  const scope=(taskCtx&&taskCtx.scope)||"clan"; const isSantTask=scope==="sant", isSantProj=scope==="santproj", isSant=isSantTask||isSantProj;
  const scopeId = isSant ? me().santuario : me().clan; if(!scopeId) return;
  const g=x=>document.getElementById(x);
  const title=(g("tk_title").value||"").trim(); const msg=g("tk_msg");
  if(!title){ if(msg) msg.textContent=(isSantProj?"El proyecto":"La tarea")+" necesita un título."; return; }
  const row={ title, description:(g("tk_desc").value||"").trim()||null, work_type:(g("tk_type").value||"").trim()||null,
    assignee:(g("tk_assignee").value||"").trim()||null, start_date:g("tk_start").value||null, due_at:g("tk_due").value||null,
    priority:g("tk_priority").value||"Media", status:g("tk_status").value||"Pendiente", notes:(g("tk_notes").value||"").trim()||null };
  if(msg) msg.textContent="Guardando…";
  try{
    if(isSantProj){
      const prow={ title:row.title, description:row.description, area:row.work_type, assignee:row.assignee,
        due_at:row.due_at, status:row.status, notes:row.notes };
      if(taskCtx && taskCtx.id) await Cloud.updateSantProject(taskCtx.id, prow); else await Cloud.addSantProject(scopeId, {...prow, pct:0});
      await loadSant(scopeId);
    }else if(isSantTask){
      const srow={ title:row.title, description:row.description, area:row.work_type, assignee:row.assignee,
        start_date:row.start_date, due_at:row.due_at, priority:row.priority, status:row.status, notes:row.notes };
      if(taskCtx && taskCtx.id) await Cloud.updateSantTask(taskCtx.id, srow); else await Cloud.addSantTask(scopeId, srow);
      await loadSant(scopeId);
    }else if(Cloud.enabled && me().live){
      if(taskCtx && taskCtx.id) await Cloud.updateTeamTask(taskCtx.id, row); else await Cloud.addTeamTask(scopeId, row);
      await syncTeam(scopeId);
    }else{
      const d=teamCache(scopeId); const local={title,assignee:row.assignee,status:row.status,description:row.description,work_type:row.work_type,priority:row.priority,start:row.start_date,due:row.due_at,notes:row.notes};
      if(taskCtx&&taskCtx.id){ const t=d.tasks.find(x=>x.id===taskCtx.id); if(t) Object.assign(t,local); }
      else d.tasks.unshift({id:"l"+Date.now(),...local});
      teamSaveLocal(scopeId,d);
    }
    closeTaskModal(); renderView();
  }catch(e){ if(msg) msg.textContent="No se pudo guardar: "+(e.message||e); }
}
async function cycleTask(id){
  if(!canCollaborate()){ alert("Solo Colaboradores o Líderes pueden mover tareas."); return; }
  const clan=me().clan; const d=teamCache(clan); const t=d.tasks.find(x=>x.id===id); if(!t) return;
  const order=["Pendiente","En curso","Hecho"]; t.status=order[(order.indexOf(t.status)+1)%order.length];
  if(t._cloud && Cloud.enabled){ try{ await Cloud.updateTeamTask(id,{status:t.status}); }catch(e){} }
  teamSaveLocal(clan,d); renderView();
}
async function delTeamTask(id){
  if(!canLead()){ alert("Solo el Líder puede eliminar tareas."); return; }
  const clan=me().clan; const d=teamCache(clan); const t=d.tasks.find(x=>x.id===id);
  d.tasks=d.tasks.filter(x=>x.id!==id);
  if(t&&t._cloud&&Cloud.enabled){ try{ await Cloud.deleteTeamTask(id); }catch(e){} }
  teamSaveLocal(clan,d); renderView();
}
async function addReminder(){
  const clan=me().clan; if(!clan){ alert("Necesitas pertenecer a un Clan."); return; }
  const title=prompt("Recordatorio del Clan:"); if(!title||!title.trim()) return;
  const due=(prompt("Fecha (AAAA-MM-DD, opcional):","")||"").trim()||null;
  const assignee=(prompt("¿Para quién? (opcional):","")||"").trim()||null;
  const row={title:title.trim(),due_at:due,assignee,done:false};
  if(Cloud.enabled && me().live){ try{ await Cloud.addReminder(clan,row); await syncTeam(clan); return; }catch(e){} }
  const d=teamCache(clan); d.reminders.unshift({id:"l"+Date.now(),title:row.title,due:row.due_at,assignee:row.assignee,done:false}); teamSaveLocal(clan,d); renderView();
}
async function toggleReminder(id){
  const clan=me().clan; const d=teamCache(clan); const r=d.reminders.find(x=>x.id===id); if(!r) return; r.done=!r.done;
  if(r._cloud&&Cloud.enabled){ try{ await Cloud.updateReminder(id,{done:r.done}); }catch(e){} }
  teamSaveLocal(clan,d); renderView();
}
async function delReminder(id){
  if(!canLead()){ alert("Solo el Líder puede eliminar recordatorios."); return; }
  const clan=me().clan; const d=teamCache(clan); const r=d.reminders.find(x=>x.id===id);
  d.reminders=d.reminders.filter(x=>x.id!==id);
  if(r&&r._cloud&&Cloud.enabled){ try{ await Cloud.deleteReminder(id); }catch(e){} }
  teamSaveLocal(clan,d); renderView();
}

function fmtDay(d){ if(!d) return "—"; try{ return new Date(d+"T00:00:00").toLocaleDateString("es-CL",{day:"2-digit",month:"short"}); }catch(e){ return d; } }
function joinCodeBox(){ return `<div class="join-box"><input id="joinCode" placeholder="Código de invitación (ej: CLAN-AB12)"><button class="btn sm" id="joinBtn">Unirme</button></div>`; }
function clanEmpty(title, sub){
  return `<div class="grid"><div class="card s12">
    <span class="pill gold">${esc(title)}</span>
    <h2 style="letter-spacing:-.03em;margin:8px 0">Aún no perteneces a un Clan</h2>
    <p class="muted" style="max-width:620px">${esc(sub)} Únete con un código de tu Líder, o activa el plan <b>Clan</b> en <b>Mi Plan</b>.</p>
    <div style="margin-top:12px">${joinCodeBox()}</div>
    <div style="margin-top:10px"><button class="btn secondary sm" data-view="miplan">Ir a Mi Plan →</button></div>
  </div></div>`;
}
function clanHeader(a,clan,title,sub){
  const seed=SEED_CLANS.find(c=>c.name===clan); const members=clanMembers(clan);
  return `<div class="card s12" style="background:linear-gradient(145deg,rgba(208,170,99,.14),rgba(255,255,255,.7))">
    <div class="section-title"><h2>${seed?seed.emoji:'❂'} ${esc(clan)} · ${esc(title)}</h2><div class="spacer"></div>${planBadge(a.plan||'CLAN')}${roleBadge(almaRole(me()))}<span class="pill">${members.length||1} Alma(s)</span></div>
    <p class="muted" style="font-size:13px">${esc(sub)}</p></div>`;
}
const PRIO_META={ Urgente:["🔴","urgente"], Alta:["🟠","alta"], Media:["🟡","media"], Baja:["🟢","baja"] };
function taskOverdue(t){ if(!t.due || (t.status==="Hecho")) return false; return t.due < new Date().toISOString().slice(0,10); }
function vEquipo(a){
  const clan=a.clan; if(!clan) return clanEmpty("Plan de trabajo","El tablero de tareas es compartido por el Clan.");
  const d=teamCache(clan); const can=canCollaborate(); const COLS=["Pendiente","En curso","Revisión","Hecho"];
  const card=t=>{ const pr=PRIO_META[t.priority||"Media"]||PRIO_META.Media; const over=taskOverdue(t);
    return `<div class="kcard ${over?'overdue':''}" ${can?`data-taskedit="${t.id}" style="cursor:pointer"`:""}>
      <div class="kc-top"><b>${esc(t.title)}</b>${t.priority?`<span class="prio prio-${pr[1]}" title="Prioridad ${esc(t.priority)}">${pr[0]}</span>`:""}</div>
      ${t.work_type?`<span class="kc-type">${esc(t.work_type)}</span>`:""}
      <small class="kc-meta">${esc(t.assignee||'Sin asignar')}${t.due?` · ${over?'⚠ ':''}${fmtDay(t.due)}`:""}</small>
      ${t.description?`<p class="kc-desc">${esc(t.description.slice(0,90))}${t.description.length>90?'…':''}</p>`:""}
      <div class="kacts">${can?`<button class="ia" data-taskcycle="${t.id}" title="Avanzar estado">→</button>`:''}${canLead()?`<button class="ia danger" data-taskdel="${t.id}" title="Eliminar">✕</button>`:''}</div></div>`; };
  return `<div class="grid">
    ${clanHeader(a,clan,"Plan de trabajo",can?"Tablero compartido: crea, asigna y mueve tareas. Toca una tarjeta para editarla.":"Tablero del Clan (tu rol es de solo lectura).")}
    ${clanStatsCard(a,clan)}
    <div class="card s12"><div class="section-title"><h2>Tablero</h2><div class="spacer"></div>${can?`<button class="btn sm gold" data-teamadd="1">+ Tarea</button>`:`<span class="pill">Solo lectura</span>`}</div>
      <div class="kanban">${COLS.map(s=>`<div class="kcol"><div class="kcol-h">${s.toUpperCase()}<span>${d.tasks.filter(t=>(t.status||'Pendiente')===s).length||""}</span></div>${d.tasks.filter(t=>(t.status||'Pendiente')===s).map(card).join("")||`<div class="kempty">—</div>`}</div>`).join("")}</div></div>
  </div>`;
}
/* Estadísticas del Clan: Almas, proyectos activos, tareas, eventos, Huellas, actividad. */
function clanStatsCard(a,clan){
  const d=teamCache(clan); const members=clanMembers(clan);
  const tareasAct=d.tasks.filter(t=>(t.status||"Pendiente")!=="Hecho").length;
  const projAct=d.projects.filter(p=>(p.status||"Pendiente")!=="Hecho").length;
  const today=new Date().toISOString().slice(0,10);
  const evProx=d.events.filter(e=>!e.date||e.date>=today).length;
  const memIds=new Set(members.map(m=>m.id||m.almaId));
  const huellas=(state.cloudPosts||[]).filter(p=>memIds.has(p.author_alma_id)).length;
  const monthAgo=Date.now()-30*864e5;
  const actMes=d.tasks.length + d.projects.length + d.events.length; // pulso del Clan
  const cell=(n,l)=>`<div><div class="num">${n}</div><span class="lbl">${l}</span></div>`;
  return `<div class="card s12"><div class="section-title"><h2 style="font-size:15px">Estadísticas del Clan</h2></div>
    <div class="clan-stats">${cell(members.length,"Almas")}${cell(projAct,"Proyectos activos")}${cell(tareasAct,"Tareas activas")}${cell(evProx,"Eventos próximos")}${cell(huellas,"Huellas")}${cell(actMes,"Actividad")}</div></div>`;
}
function vClanPanel(a){
  const clan=a.clan;
  // Sin Clan: el Alma puede crear uno (o unirse por código).
  if(!clan) return vClanCreate(a);
  const meta=clanMeta(clan)||{emoji:"❂",description:""};
  const members=clanMembers(clan); const lead=canLead();
  const isAdmin=(isCreator&&!state.viewAs)||almaRole(me())==="ADMIN";
  const q=(state.clanSearch||"").toLowerCase();
  const shown=members.filter(m=>!q || (m.name||"").toLowerCase().includes(q) || (m.role||"").toLowerCase().includes(q));
  const roleCtrl=m=>{ const r=(m.id===me().almaId&&isCreator)?'CREADOR':almaRole(m===me()?me():m);
    if(!isAdmin || r==='CREADOR') return roleBadge(r);
    return `<select class="role-sel" data-roleset="${m.id}">${ROLES.map(([k,l])=>`<option value="${k}" ${k===normRole(m.team_role)?'selected':''}>${l}</option>`).join("")}</select>`; };
  const roster=shown.length?shown.map(m=>{
    return `<div class="row clan-member" data-mname="${esc((m.name||'').toLowerCase())}">${cAvatar(m,"sm",(liveMode()&&m.id!==a.almaId)?m.id:"")}
      <div class="grow"><b>${esc(m.name)}</b><br><small class="muted">${esc(m.role||m.country||'')}</small></div>
      ${roleCtrl(m)}${(isAdmin && m.id!==a.almaId)?`<button class="ia danger" data-clanremove="${m.id}" title="Quitar del Clan">✕</button>`:""}</div>`; }).join(""):`<p class="muted" style="font-size:13px">Ninguna Alma coincide.</p>`;
  // Identidad del Clan (editable por el Admin).
  const identity=`<div class="card s12 clan-identity">
      <div class="ci-top"><span class="ci-emoji">${esc(meta.emoji||"❂")}</span>
        <div class="grow"><h2 style="margin:0;letter-spacing:-.03em">${esc(clan)}</h2>${meta.description?`<p class="muted" style="margin:4px 0 0">${esc(meta.description)}</p>`:`<p class="muted" style="margin:4px 0 0;font-style:italic">Sin descripción aún.</p>`}</div>
        <span class="pill">${members.length} Alma${members.length===1?"":"s"}</span></div>
      ${isAdmin?`<div class="ci-edit"><input id="clanEmoji" maxlength="3" value="${esc(meta.emoji||"❂")}" title="Símbolo" style="width:54px;text-align:center">
        <input id="clanName" value="${esc(clan)}" placeholder="Nombre del Clan">
        <input id="clanDesc" value="${esc(meta.description||"")}" placeholder="Descripción">
        <button class="btn sm gold" id="clanSave">Guardar</button></div>`:""}</div>`;
  // Panel de Almas.
  const panel=`<div class="card s7" id="clanPanelCard"><div class="section-title"><h2>Panel de Almas</h2><div class="spacer"></div><span class="pill">${members.length}</span></div>
      <div class="field" style="margin-bottom:10px"><input id="clanSearch" placeholder="Buscar Alma…" value="${esc(state.clanSearch||"")}"></div>
      ${roster}
      ${isAdmin?`<div class="clan-add"><button class="btn secondary sm" id="clanAddBtn">+ Sumar un Alma</button><span class="muted" style="font-size:11.5px">o comparte un código de invitación</span></div>`:""}</div>`;
  const legend=`<div class="card s5"><div class="section-title"><h2 style="font-size:15px">Roles</h2></div>
      ${ROLES.map(([k])=>`<div class="row"><span class="grow">${roleBadge(k)} <small class="muted">${ROLE_DESC[k]}</small></span><span class="chip">${members.filter(m=>almaRole(m)===k).length}</span></div>`).join("")}
      <p class="muted" style="font-size:12px;margin-top:8px">${lead?'Cambia el rol de cada Alma con el selector.':'Los roles definen quién organiza al Clan.'}</p></div>`;
  const inv=(teamCache(clan).invites)||[];
  const invitesCard = lead
    ? `<div class="card s12"><div class="section-title"><h2>Códigos de invitación</h2><div class="spacer"></div>
        <select id="inviteRole" class="role-sel">${ROLES.filter(r=>r[0]!=='ADMIN').map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select>
        <button class="btn sm gold" id="genInvite">+ Generar código</button></div>
        <p class="muted" style="font-size:12.5px">Comparte un código para que un Alma se una a <b>${esc(clan)}</b> con el rol elegido. Lo ingresa en su <b>Mi Plan</b>.</p>
        ${inv.length?inv.map(c=>`<div class="row"><code class="invite-code">${esc(c.code)}</code><div class="grow"><small class="muted">Rol al unirse: <b>${esc((ROLES.find(r=>r[0]===c.role)||['',c.role])[1])}</b></small></div>
          <button class="btn ghost sm" data-copycode="${esc(c.code)}">Copiar</button><button class="ia danger" data-delinvite="${c.id}">✕</button></div>`).join(""):`<p class="muted">Aún no generaste códigos.</p>`}</div>`
    : "";
  // Abandonar el Clan: derecho de toda Alma (la RPC transfiere o disuelve si es Admin).
  const leaveBtn=`<button class="btn ghost sm" id="clanLeaveBtn" style="color:var(--danger);border-color:var(--danger)">Abandonar Clan</button>`;
  const leaveNote=(almaRole(me())==="ADMIN")
    ? `Si abandonas el Clan siendo Admin, el liderazgo pasa a otra Alma; si eres la única, el Clan se disuelve.`
    : `Quedarás libre para crear tu propio Clan o unirte a otro.`;
  const danger = isAdmin
    ? `<div class="card s12 clan-danger"><div class="section-title"><h2 style="font-size:15px">Zona del Admin</h2></div>
      <p class="muted" style="font-size:12.5px">Eliminar el Clan libera a todas sus Almas y borra su Plan, Calendario y Proyectos. No se puede deshacer.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">${leaveBtn}<button class="btn ghost sm" id="clanDeleteBtn" style="color:var(--danger);border-color:var(--danger)">Eliminar Clan</button></div>
      <p class="muted" style="font-size:11.5px;margin-top:6px">${leaveNote}</p></div>`
    : `<div class="card s12 clan-danger"><div class="section-title"><h2 style="font-size:15px">Abandonar el Clan</h2></div>
      <p class="muted" style="font-size:12.5px">${leaveNote}</p>${leaveBtn}</div>`;
  return `<div class="grid">
    ${clanHeader(a,clan,"Panel",isAdmin?"Eres Admin: personaliza el Clan y gestiona a sus Almas.":lead?"Eres Líder: organiza al Clan.":"Tu Clan y sus Almas.")}
    ${identity}${panel}${legend}${(isAdmin&&state.clanAddOpen)?clanAddPicker(clan):""}${invitesCard}${danger}
  </div>`;
}
/* Crear Clan (cuando el Alma aún no tiene uno). */
function vClanCreate(a){
  if(!a.live) return clanEmpty("Clan","Entra a tu Alma para crear o unirte a un Clan.");
  const create = canFound()
    ? `<div class="card s7"><div class="section-title"><h2>Crear un Clan</h2></div>
      <p class="muted" style="font-size:13px;margin-top:-4px">Una constelación de 2 a 8 Almas que crean juntas. Tú serás su <b>Admin</b>.</p>
      <div class="ci-edit" style="margin-top:10px"><input id="newClanEmoji" maxlength="3" value="❂" title="Símbolo" style="width:54px;text-align:center">
        <input id="newClanName" placeholder="Nombre del Clan"></div>
      <div class="field" style="margin-top:10px"><textarea id="newClanDesc" rows="2" placeholder="Descripción (opcional)"></textarea></div>
      <button class="btn gold" id="clanCreateBtn">✦ Crear Clan</button>
      <div id="clanCreateMsg" class="muted" style="font-size:12.5px;margin-top:8px;min-height:14px"></div></div>`
    : `<div class="card s7"><div class="section-title"><h2>Crear un Clan</h2></div>
      <p class="muted" style="font-size:13px;margin-top:-4px">Una constelación de 2 a 8 Almas que crean juntas, guiada por un <b>Admin</b>.</p>
      <div class="lock-card" style="margin-top:10px;padding:14px;border:1px dashed var(--line);border-radius:14px;text-align:center">
        <div style="font-size:30px">❂</div>
        <p style="margin:6px 0 2px"><b>Entra a tu Alma para fundar un Clan.</b></p>
        <p class="muted" style="font-size:12.5px;margin:0">Fundar una constelación necesita un Alma viva en la nube. Entra o crea la tuya y podrás reunir a las demás.</p>
      </div></div>`;
  return `<div class="grid">
    ${clanHeader(a,null,"Clan","Crea tu Clan o únete a uno por código.")}
    ${create}
    <div class="card s5"><div class="section-title"><h2 style="font-size:15px">Unirme por código</h2></div>
      <p class="muted" style="font-size:13px">¿Te invitaron? Ingresa el código del Clan.</p>
      <div class="field"><input id="joinCode" placeholder="CLAN-XXXX"></div>
      <button class="btn" id="joinBtn">Unirme al Clan</button></div>
  </div>`;
}
/* ===========================================================
   CALENDARIO tipo iPhone — Día · Semana · Mes · Año.
   Unifica eventos del Clan y tareas con fecha de entrega (sincronización).
   =========================================================== */
const CAL_DOW=["L","M","M","J","V","S","D"];
const CAL_MON=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
function ymd(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function clanCalItems(clan){
  const d=teamCache(clan); const items=[];
  d.events.forEach(e=>{ if(e.date) items.push({date:e.date,time:e.time||"",title:e.title,kind:e.kind||"Evento",type:"evento",id:e.id,notes:e.notes}); });
  d.tasks.forEach(t=>{ if(t.due) items.push({date:t.due,time:"",title:t.title,kind:t.priority||"",type:"tarea",id:t.id,status:t.status}); });
  return items;
}
function calItemsOn(items,iso){ return items.filter(x=>x.date===iso).sort((a,b)=>String(a.time).localeCompare(String(b.time))); }
function vCalendario(a){
  const clan=a.clan; if(!clan) return clanEmpty("Calendario","Los eventos y turnos son del Clan.");
  const can=canCollaborate(); const items=clanCalItems(clan);
  const mode=state.calMode||"mes"; const todayIso=ymd(new Date());
  const cur=state.calCursor?new Date(state.calCursor+"T00:00:00"):new Date();
  const sel=state.calSel||ymd(cur);
  let title="", body="";
  if(mode==="ano"){
    title=String(cur.getFullYear());
    body=`<div class="cal-year">${CAL_MON.map((mn,mi)=>{ const c=items.filter(x=>x.date.slice(0,7)===cur.getFullYear()+"-"+String(mi+1).padStart(2,"0")).length;
      return `<button class="cal-ym" data-calmonth="${cur.getFullYear()}-${String(mi+1).padStart(2,"0")}"><b>${mn.slice(0,3)}</b>${c?`<span class="cal-dot">${c}</span>`:""}</button>`; }).join("")}</div>`;
  } else if(mode==="dia"){
    const dd=new Date(sel+"T00:00:00"); title=dd.getDate()+" "+CAL_MON[dd.getMonth()]+" "+dd.getFullYear();
    body=calDayList(items,sel,can);
  } else if(mode==="semana"){
    const base=new Date(cur); const dow=(base.getDay()+6)%7; base.setDate(base.getDate()-dow);
    const days=[...Array(7)].map((_,i)=>{ const x=new Date(base); x.setDate(base.getDate()+i); return ymd(x); });
    title=CAL_MON[new Date(days[0]+"T00:00:00").getMonth()];
    body=`<div class="cal-week">${days.map(iso=>{ const dd=new Date(iso+"T00:00:00"); const its=calItemsOn(items,iso);
      return `<button class="cal-wday ${iso===todayIso?'today':''} ${iso===sel?'sel':''}" data-calday="${iso}"><span class="cw-dow">${CAL_DOW[(dd.getDay()+6)%7]}</span><span class="cw-n">${dd.getDate()}</span>${its.slice(0,3).map(it=>`<span class="cw-it ${it.type}">${esc(it.title.slice(0,14))}</span>`).join("")}${its.length>3?`<span class="cw-more">+${its.length-3}</span>`:""}</button>`; }).join("")}</div>
      ${calDayList(items,sel,can)}`;
  } else { // mes
    title=CAL_MON[cur.getMonth()]+" "+cur.getFullYear();
    const first=new Date(cur.getFullYear(),cur.getMonth(),1); const start=(first.getDay()+6)%7;
    const dim=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
    let cells=""; for(let i=0;i<start;i++) cells+=`<div class="cal-cell empty"></div>`;
    for(let dn=1;dn<=dim;dn++){ const iso=ymd(new Date(cur.getFullYear(),cur.getMonth(),dn)); const its=calItemsOn(items,iso);
      cells+=`<button class="cal-cell ${iso===todayIso?'today':''} ${iso===sel?'sel':''}" data-calday="${iso}"><span class="cc-n">${dn}</span>${its.length?`<span class="cc-dots">${its.slice(0,3).map(it=>`<i class="cc-dot ${it.type}"></i>`).join("")}</span>`:""}</button>`; }
    body=`<div class="cal-grid"><div class="cal-head">${CAL_DOW.map(x=>`<span>${x}</span>`).join("")}</div><div class="cal-cells">${cells}</div></div>${calDayList(items,sel,can)}`;
  }
  const modes=[["dia","Día"],["semana","Semana"],["mes","Mes"],["ano","Año"]];
  return `<div class="grid">
    ${clanHeader(a,clan,"Calendario",can?"Eventos del Clan y entregas de tareas, en un solo lugar.":"Calendario del Clan (solo lectura).")}
    <div class="card s12">
      <div class="cal-bar">
        <div class="cal-modes">${modes.map(([k,l])=>`<button class="cal-mode ${mode===k?'on':''}" data-calmode="${k}">${l}</button>`).join("")}</div>
        <div class="spacer" style="flex:1"></div>
        <button class="ia" data-calnav="prev">‹</button><b class="cal-title">${esc(title)}</b><button class="ia" data-calnav="next">›</button>
        ${can?`<button class="btn sm gold" data-eventadd="1" style="margin-left:8px">+ Evento</button>`:""}
      </div>
      ${body}
    </div>
  </div>`;
}
function calDayList(items,iso,can){
  const its=calItemsOn(items,iso); const dd=new Date(iso+"T00:00:00");
  const head=`<div class="section-title" style="margin-top:16px"><h2 style="font-size:15px">${dd.getDate()} ${CAL_MON[dd.getMonth()]}</h2><div class="spacer"></div>${can?`<button class="btn ghost sm" data-caladd="${iso}">+ Evento aquí</button>`:""}</div>`;
  if(!its.length) return head+`<p class="muted" style="font-size:13px">Sin eventos ni entregas este día.</p>`;
  return head+its.map(it=>`<div class="row ev-row"><div class="ev-date"><b>${it.time||(it.type==="tarea"?"⚑":"·")}</b></div>
    <div class="grow"><b>${esc(it.title)}</b> <span class="chip">${it.type==="tarea"?"Entrega":esc(it.kind||"Evento")}</span>${it.notes?`<br><small class="muted">${esc(it.notes)}</small>`:""}</div>
    ${(it.type==="evento"&&canLead())?`<button class="ia danger" data-eventdel="${it.id}">✕</button>`:(it.type==="tarea"?`<button class="ia" data-taskedit="${it.id}" title="Ver tarea">→</button>`:"")}</div>`).join("");
}
function vProyectosClan(a){
  const clan=a.clan; if(!clan) return clanEmpty("Proyectos del Clan","Los encargos compartidos son del Clan.");
  const can=canCollaborate();
  const list=(a.projects||[]).map((p,i)=>({p,i})).filter(x=>projectContext(x.p)==="Clan" && projectOwner(a,x.p)===clan && !projectArchived(x.p));
  const card=({p,i})=>`<div class="kcard" data-projgo="${i}" style="cursor:pointer"><b>${esc(p.t)}</b><small>${esc(p.responsible||'Sin responsable')}${p.due?' · '+fmtDay(p.due):''}</small>${p.desc?`<p>${esc(p.desc)}</p>`:""}
      <div class="proj-bar" style="margin-top:9px"><span style="width:${Math.max(0,Math.min(100,+p.pct||0))}%"></span></div>
      <div class="kacts">${can?`<button class="ia" data-cprojcycle="${i}" title="Avanzar">→</button>`:''}${canLead()?`<button class="ia danger" data-cprojdel="${i}">✕</button>`:''}</div></div>`;
  return `<div class="grid">
    ${clanHeader(a,clan,"Proyectos",can?"Unidades compartidas del mismo Taller. Se ven aquí y también en Taller > Proyectos > Clanes.":"Proyectos del Clan (solo lectura).")}
    <div class="card s12"><div class="section-title"><h2>Unidades de Trabajo</h2><div class="spacer"></div>${can?`<button class="btn sm gold" data-cprojadd="1">+ Proyecto</button>`:`<span class="pill">Solo lectura</span>`}</div>
      <div class="kanban">${FLOW.map(s=>`<div class="kcol"><div class="kcol-h">${s.toUpperCase()}<span>${list.filter(x=>flowOf(x.p.st)===s).length||""}</span></div>${list.filter(x=>flowOf(x.p.st)===s).map(card).join("")||`<div class="kempty">—</div>`}</div>`).join("")}</div></div>
  </div>`;
}
const PLAN_PICK_FEATURES={
  ALMA:["Tu espacio individual completo","Portafolio público + Chispas","Centro documental y Raíz privada","Comunidad y constelación"],
  CLAN:["Todo lo de Alma para cada miembro","Panel: miembros, roles y códigos","Plan de trabajo y calendario sincronizados","Proyectos y recordatorios del Clan"],
  SANTUARIO:["Todo lo de Clan a gran escala","Varios Clanes y departamentos","Panel del Santuario con métricas","Coordinación con rol Admin"]
};
function vMiPlan(a){
  const cur=almaPlan(a); const admin=(isCreator&&!state.viewAs);
  loadCuotas();
  /* Hasta dónde llega el plan contratado. Se enseña antes de chocar: un tope
     que se descubre al chocar hace perder el trabajo que se estaba haciendo.
     Quien no tiene topes no ve nada — la base le devuelve la lista vacía. */
  const cuotas = state.cuotas || [];
  const barras = cuotas.length ? `<div class="card s12">
      <span class="pill">Tu plan</span>
      <h2 style="font-size:22px;letter-spacing:-.03em;margin:10px 0 4px">Hasta dónde llega</h2>
      <p class="muted" style="font-size:12.5px;margin:0 0 14px">Los topes son de volumen, no de funciones:
        ninguna ventana está apagada y nada se borra al llegar al límite.</p>
      ${cuotas.map(c=>{
        const lleno = c.uso >= c.tope, cerca = !lleno && c.pct >= 80;
        const col = lleno ? "#b23b3b" : cerca ? "#b8862f" : "#3a3733";
        return `<div style="margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:13px">
            <span>${esc(c.etiqueta)}</span>
            <span style="font-variant-numeric:tabular-nums;color:${col};font-weight:600">${c.uso}
              <span class="muted" style="font-weight:400">/ ${c.tope}</span></span>
          </div>
          <div style="height:5px;border-radius:99px;background:rgba(0,0,0,.08);overflow:hidden;margin-top:5px">
            <div style="height:100%;width:${Math.max(c.pct, c.uso>0?3:0)}%;background:${col};transition:width .3s"></div>
          </div>
        </div>`;
      }).join("")}
    </div>` : "";
  const card=k=>{ const m=PLAN_META[k]; const on=cur===k;
    return `<div class="card s4 plan-pick ${on?'on':''}">
      <span class="lvl" style="font-size:34px;line-height:1">${m.ico}</span>
      <h2 style="font-size:24px;letter-spacing:-.04em;margin:8px 0 0">${m.t}</h2>
      <small class="muted">${m.sub}</small>
      <ul class="feat">${PLAN_PICK_FEATURES[k].map(f=>`<li><span class="ck">✦</span> ${f}</li>`).join("")}</ul>
      ${on?`<span class="pill ok" style="width:max-content">Tu Forma actual</span>`
          :k==='ALMA'?`<span class="pill" style="width:max-content">Tu Forma de origen</span>`
          :admin
              ?`<button class="btn ${k==='CLAN'?'gold':'secondary'}" data-pickplan="${k}">Asignar ${m.t}</button>`
              :PLAN_ORDER.indexOf(k)>PLAN_ORDER.indexOf(cur)
                ?`<a class="btn ${k==='CLAN'?'gold':'secondary'}" href="${PLAN_ANCLA[k]}">Mejorar a ${m.sub.split(" ·")[0]} →</a>`
                :`<span class="pill" style="width:max-content">Incluido en tu plan</span>`}
    </div>`; };
  const intro = admin
    ? `<p class="muted" style="max-width:640px">Como Creador, asignas la Forma de cada Alma desde la <b>Consola</b>. Aquí puedes asignar la tuya.</p>`
    : `<p class="muted" style="max-width:640px">Tu Forma define cómo habitas ANIMA y la da tu plan. Toda Alma nace como <b>Alma</b> (Starter). El <b>Clan</b> viene con el plan Pro y el <b>Santuario</b> con el Max.</p>`;
  return `<div class="grid">
    ${barras}
    <div class="card s12" style="background:linear-gradient(145deg,rgba(208,170,99,.14),rgba(255,255,255,.7))">
      <span class="pill gold">Forma</span>
      <h2 style="font-size:26px;letter-spacing:-.04em;margin:10px 0 4px">Cómo habitas ANIMA</h2>
      ${intro}
      ${a.clan?`<p class="muted" style="font-size:12.5px;margin-top:8px">Tu Clan: <b>${esc(a.clan)}</b>${a.santuario?` · Santuario: <b>${esc(a.santuario)}</b>`:""} · Rol: ${roleBadge(almaRole(me()))}</p>`:""}
    </div>
    ${["ALMA","CLAN","SANTUARIO"].map(card).join("")}
  </div>`;
}
/* --- Santuario: membresía, identidad y permisos --- */
function santMembers(s){ return s ? roster().filter(x=>x.santuario===s) : []; }
function santMeta(s){ return (state.santMeta && state.santMeta[s]) || null; }
async function loadSantMeta(s){
  if(!s || !Cloud.enabled) return;
  try{ const r=await Cloud.santuario(s); if(r){ state.santMeta=state.santMeta||{}; state.santMeta[s]=r; if(sectionOfView(state.view)==="santuario") renderView(); } }catch(e){}
}
/* ¿La sesión organiza el Santuario? (Admin/Líder o Creador). */
function santCanEdit(){ if(isCreator && !state.viewAs) return true; const a=me(); return !!a.santuario && (almaRole(me())==="ADMIN"||almaRole(me())==="LIDER"); }
function santHeader(a,s,title,sub){
  const meta=santMeta(s)||{emoji:"🜁"}; const members=santMembers(s);
  return `<div class="card s12" style="background:linear-gradient(145deg,rgba(208,170,99,.16),rgba(255,255,255,.7))">
    <div class="section-title"><h2>${esc(meta.emoji||"🜁")} ${esc(s)} · ${esc(title)}</h2><div class="spacer"></div>${planBadge('SANTUARIO')}${roleBadge(almaRole(me()))}<span class="pill">${members.length} Alma${members.length===1?"":"s"}</span></div>
    <p class="muted" style="font-size:13px">${esc(sub)}</p></div>`;
}

/* ===========================================================
   EL FOGÓN — panel principal del Santuario (la reunión).
   Resumen vivo de toda la organización; todo se sincroniza con
   las pestañas Almas · Tareas · Proyectos · Calendario · Informes.
   =========================================================== */
function vFogon(a){
  const s=a.santuario; const d=santCache(s); const meta=santMeta(s)||{emoji:"🜁",description:""};
  const admin=canAdminSantuario(); const members=santMembers(s);
  const clans=[...new Set(members.map(x=>x.clan).filter(Boolean))];
  const lideres=members.filter(x=>x.team_role==='LIDER'||x.team_role==='ADMIN').length;
  const tOpen=d.tasks.filter(t=>t.status!=='Hecho').length, tDone=d.tasks.filter(t=>t.status==='Hecho').length;
  const pOpen=d.projects.filter(p=>p.status!=='Hecho').length;
  const need=Math.max(0,8-members.length);
  const today=new Date().toISOString().slice(0,10);
  const agenda=[...d.events.filter(e=>e.date&&e.date>=today).map(e=>({d:e.date,t:e.title,k:'Evento'})),
                ...d.tasks.filter(t=>t.due&&t.status!=='Hecho').map(t=>({d:t.due,t:t.title,k:'Entrega'}))]
                .sort((x,y)=>String(x.d).localeCompare(String(y.d))).slice(0,6);
  const goal = need>0
    ? `<div class="card s12" style="border:1px dashed var(--gold)"><div class="row"><span style="font-size:26px">🜁</span><div class="grow"><b>El Fogón crece</b><br><small class="muted">Un Santuario es el espacio para <b>8+ Almas</b>. Faltan <b>${need}</b> para encenderlo a pleno. Suma Almas en la pestaña <b>Almas</b> (código o invitación directa).</small></div><span class="pill gold">${members.length}/8</span></div></div>`
    : `<div class="card s12" style="border:1px solid rgba(58,138,95,.4)"><div class="row"><span style="font-size:26px">🔥</span><div class="grow"><b>Fogón encendido</b><br><small class="muted">${members.length} Almas reunidas alrededor del Fogón.</small></div><span class="pill ok">8+ ✓</span></div></div>`;
  const clanRow=c=>{ const mem=members.filter(x=>x.clan===c); const lead=mem.find(x=>x.team_role==='LIDER'||x.team_role==='ADMIN');
    return `<div class="row"><span style="font-size:18px">❂</span><div class="grow"><b>${esc(c)}</b><br><small class="muted">${mem.length} Alma(s)${lead?` · ${esc(lead.name)}`:""}</small></div></div>`; };
  return `<div class="grid">
    ${santHeader(a,s,"Fogón",admin?"Eres Admin: reúne, organiza y coordina a toda la organización.":"La reunión viva del Santuario.")}
    ${meta.description?`<div class="card s12"><p class="muted" style="margin:0">${esc(meta.description)}</p></div>`:""}
    ${goal}
    <div class="card s3"><div class="stat"><span class="num">${members.length}</span><span class="lbl">Almas</span></div></div>
    <div class="card s3"><div class="stat"><span class="num">${clans.length}</span><span class="lbl">Clanes</span></div></div>
    <div class="card s3"><div class="stat"><span class="num">${tOpen}<small style="font-size:13px">/${tOpen+tDone}</small></span><span class="lbl">Tareas activas</span></div></div>
    <div class="card s3"><div class="stat"><span class="num">${pOpen}</span><span class="lbl">Proyectos</span></div></div>
    <div class="card s7"><div class="section-title"><h2 style="font-size:15px">Próximo en la agenda</h2><div class="spacer"></div><button class="btn ghost sm" data-view="sant_cal">Calendario →</button></div>
      ${agenda.length?agenda.map(x=>`<div class="row"><div class="ev-date" style="min-width:54px"><b>${fmtDay(x.d)}</b></div><div class="grow"><b>${esc(x.t)}</b></div><span class="chip">${x.k}</span></div>`).join(""):`<p class="muted" style="font-size:13px">Sin eventos ni entregas próximas.</p>`}</div>
    <div class="card s5"><div class="section-title"><h2 style="font-size:15px">Clanes del Santuario</h2></div>
      ${clans.length?clans.map(clanRow).join(""):`<p class="muted" style="font-size:13px">Aún sin Clanes internos. Las Almas pueden pertenecer directo al Santuario.</p>`}</div>
    <div class="card s7"><div class="section-title"><h2 style="font-size:15px">Últimos informes</h2><div class="spacer"></div><button class="btn ghost sm" data-view="sant_informes">Informes →</button></div>
      ${d.reports.length?d.reports.slice(0,4).map(r=>`<div class="row"><div class="grow"><b>${esc(r.title)}</b><br><small class="muted">${esc(r.author||'Alma')}${r.period?` · ${esc(r.period)}`:''}</small></div><span class="chip">${fmtDay((r.at||'').slice(0,10))}</span></div>`).join(""):`<p class="muted" style="font-size:13px">Sin informes aún.</p>`}</div>
    <div class="card s5"><div class="section-title"><h2 style="font-size:15px">Almas destacadas</h2></div>
      ${[...members].sort((x,y)=>(y.xp||0)-(x.xp||0)).slice(0,5).map((m,i)=>`<div class="row"><b style="color:var(--gold);width:20px">${i+1}</b>${cAvatar(m,"sm")}<div class="grow"><b>${esc(m.name)}</b><br><small class="muted">${esc(m.clan||'—')}</small></div><span class="chip">${(m.xp||0).toLocaleString("es-CL")}</span></div>`).join("")||`<p class="muted">—</p>`}</div>
  </div>`;
}

/* Fundar un Santuario (como un Clan) o unirse por código. */
function vSantCreate(a){
  if(!a.live) return clanEmpty("Santuario","Entra a tu Alma para fundar o unirte a un Santuario.");
  const create = canFound()
    ? `<div class="card s7"><div class="section-title"><h2>Fundar un Santuario</h2></div>
      <p class="muted" style="font-size:13px;margin-top:-4px">Una organización viva para <b>8+ Almas</b>: varios grupos, tareas colectivas e informes. Tú serás su <b>Admin</b>.</p>
      <div class="ci-edit" style="margin-top:10px"><input id="newSantEmoji" maxlength="3" value="🜁" title="Símbolo" style="width:54px;text-align:center">
        <input id="newSantName" placeholder="Nombre del Santuario"></div>
      <div class="field" style="margin-top:10px"><textarea id="newSantDesc" rows="2" placeholder="Su propósito (opcional)"></textarea></div>
      <button class="btn gold" id="santCreateBtn">🜁 Fundar Santuario</button>
      <div id="santCreateMsg" class="muted" style="font-size:12.5px;margin-top:8px;min-height:14px"></div></div>`
    : `<div class="card s7"><div class="section-title"><h2>Fundar un Santuario</h2></div>
      <p class="muted" style="font-size:13px;margin-top:-4px">Una organización viva para <b>8+ Almas</b>, guiada por un <b>Admin</b>.</p>
      <div class="lock-card" style="margin-top:10px;padding:14px;border:1px dashed var(--line);border-radius:14px;text-align:center">
        <div style="font-size:30px">🜁</div>
        <p style="margin:6px 0 2px"><b>Entra a tu Alma para fundar un Santuario.</b></p>
        <p class="muted" style="font-size:12.5px;margin:0">Un Santuario reúne varios Clanes; para fundarlo necesitas un Alma viva en la nube.</p>
      </div></div>`;
  return `<div class="grid">
    <div class="card s12" style="background:linear-gradient(145deg,rgba(208,170,99,.16),rgba(255,255,255,.7))">
      <span class="pill gold">🜁 Santuario</span><h2 style="font-size:24px;letter-spacing:-.04em;margin:8px 0 4px">El espacio de los grupos grandes</h2>
      <p class="muted" style="max-width:640px">El Santuario reúne a <b>muchas Almas</b> bajo una misma visión. Se funda como un Clan y se ingresa por <b>código</b> o por <b>invitación directa del Admin</b>.</p></div>
    ${create}
    <div class="card s5"><div class="section-title"><h2 style="font-size:15px">Unirme por código</h2></div>
      <p class="muted" style="font-size:13px">¿Te invitaron a un Santuario? Ingresa su código.</p>
      <div class="field"><input id="santJoinCode" placeholder="SANT-XXXX"></div>
      <button class="btn" id="santJoinBtn">Unirme al Santuario</button></div>
  </div>`;
}

/* PESTAÑA ALMAS — panel de membresía para grupos grandes. */
function vSantAlmas(a){
  const s=a.santuario; const admin=canAdminSantuario(); const members=santMembers(s);
  const q=(state.santSearch||"").toLowerCase();
  const shown=members.filter(m=>!q || (m.name||"").toLowerCase().includes(q) || (m.clan||"").toLowerCase().includes(q) || (m.role||"").toLowerCase().includes(q));
  const roleCtrl=m=>{ const r=almaRole(m); if(!admin || r==='CREADOR') return roleBadge(r);
    return `<select class="role-sel" data-santroleset="${m.id}">${ROLES.map(([k,l])=>`<option value="${k}" ${k===normRole(m.team_role)?'selected':''}>${l}</option>`).join("")}</select>`; };
  // Agrupar por Clan para organizar grandes volúmenes.
  const groups={}; shown.forEach(m=>{ const g=m.clan||"Sin Clan"; (groups[g]=groups[g]||[]).push(m); });
  const groupHTML=Object.keys(groups).sort().map(g=>{
    const rows=groups[g].map(m=>{
      return `<div class="row clan-member" data-mname="${esc((m.name||'').toLowerCase())} ${esc((m.clan||'').toLowerCase())}">${cAvatar(m,"sm",(liveMode()&&m.id!==a.almaId)?m.id:"")}
        <div class="grow"><b>${esc(m.name)}</b><br><small class="muted">${esc(m.role||m.country||'')}</small></div>
        ${roleCtrl(m)}${(admin && m.id!==a.almaId)?`<button class="ia danger" data-santremove="${m.id}" title="Quitar del Santuario">✕</button>`:""}</div>`; }).join("");
    return `<div class="sant-group"><div class="section-title" style="margin-top:6px"><h3 style="font-size:13.5px;margin:0">${g==='Sin Clan'?'◦ Sin Clan':'❂ '+esc(g)}</h3><div class="spacer"></div><span class="chip">${groups[g].length}</span></div>${rows}</div>`;
  }).join("");
  const inv=(santCache(s).invites)||[];
  const invitesCard = admin
    ? `<div class="card s12"><div class="section-title"><h2 style="font-size:15px">Códigos de invitación</h2><div class="spacer"></div>
        <select id="santInviteRole" class="role-sel">${ROLES.filter(r=>r[0]!=='ADMIN').map(([k,l])=>`<option value="${k}">${l}</option>`).join("")}</select>
        <button class="btn sm gold" id="santGenInviteBtn">+ Generar código</button></div>
        <p class="muted" style="font-size:12.5px">Comparte un código para que un Alma entre a <b>${esc(s)}</b> con el rol elegido.</p>
        ${inv.length?inv.map(c=>`<div class="row"><code class="invite-code">${esc(c.code)}</code><div class="grow"><small class="muted">Rol: <b>${esc((ROLES.find(r=>r[0]===c.role)||['',c.role])[1])}</b></small></div>
          <button class="btn ghost sm" data-copycode="${esc(c.code)}">Copiar</button><button class="ia danger" data-santdelinvite="${c.id}">✕</button></div>`).join(""):`<p class="muted">Aún no generaste códigos.</p>`}</div>`
    : "";
  return `<div class="grid">
    ${santHeader(a,s,"Almas",admin?"Suma, organiza y asigna roles a las Almas del Santuario.":"Las Almas que habitan el Santuario.")}
    <div class="card s12" id="santPanelCard"><div class="section-title"><h2>Panel de Almas</h2><div class="spacer"></div><span class="pill">${members.length}</span></div>
      <div class="field" style="margin-bottom:10px"><input id="santSearch" placeholder="Buscar Alma, Clan o rol…" value="${esc(state.santSearch||"")}"></div>
      ${shown.length?groupHTML:`<p class="muted" style="font-size:13px">Ninguna Alma coincide.</p>`}
      ${admin?`<div class="clan-add"><button class="btn secondary sm" id="santAddBtn">+ Sumar un Alma</button><span class="muted" style="font-size:11.5px">de cualquier parte del Mundo, o por código</span></div>`:""}</div>
    ${(admin&&state.santAddOpen)?santAddPicker(s):""}
    ${invitesCard}
    <div class="card s12 clan-danger"><div class="section-title"><h2 style="font-size:15px">Abandonar el Santuario</h2></div>
      <p class="muted" style="font-size:12.5px">Conservarás tu Clan; saldrás de la organización.</p>
      <button class="btn ghost sm" id="santLeaveBtn" style="color:var(--danger);border-color:var(--danger)">Abandonar Santuario</button></div>
  </div>`;
}
function santAddPicker(s){
  const cand=(state.cloudAlmas||[]).filter(m=>m.id && m.santuario!==s)
    .sort((a,b)=>(a.santuario?1:0)-(b.santuario?1:0) || String(a.name||"").localeCompare(String(b.name||"")))
    .slice(0,150);
  const row=m=>{
    const where=m.santuario?`<span class="chip">🜁 ${esc(m.santuario)}</span>`:(m.clan?`<span class="chip">❂ ${esc(m.clan)}</span>`:`<span class="chip ok">Libre</span>`);
    return `<div class="row" data-mname="${esc((m.name||'').toLowerCase())} ${esc((m.clan||'').toLowerCase())} ${esc((m.santuario||'').toLowerCase())}">${cAvatar(m,"sm")}
      <div class="grow"><b>${esc(m.name)}</b><br><small class="muted">${esc(m.role||m.country||'')}</small></div>
      ${where}<button class="btn sm" data-santadd="${m.id}">${m.santuario?'Trasladar':'Sumar'}</button></div>`; };
  return `<div class="card s12" id="santAddCard"><div class="section-title"><h2 style="font-size:15px">Sumar un Alma a ${esc(s)}</h2><div class="spacer"></div><button class="ia" id="santAddClose">✕</button></div>
    <p class="muted" style="font-size:12.5px;margin:-2px 0 8px">Invita a <b>cualquier Alma del Mundo</b>. Si ya está en otro Santuario, se trasladará a <b>${esc(s)}</b>.</p>
    <div class="field"><input id="santAddSearch" placeholder="Buscar cualquier Alma…" autocomplete="off"></div>
    ${cand.length?cand.map(row).join(""):`<p class="muted" style="font-size:13px">No hay otras Almas en el Mundo todavía.</p>`}</div>`;
}

/* --- Acciones del Santuario: fundar, unirse, membresía, roles, invitaciones --- */
async function createSantuario(){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para fundar un Santuario."); return; }
  if(!canFound()){ const m=document.getElementById("santCreateMsg"); if(m) m.textContent="Entra a tu Alma para fundar un Santuario."; return; }
  const name=(document.getElementById("newSantName").value||"").trim();
  const emoji=(document.getElementById("newSantEmoji").value||"").trim();
  const desc=(document.getElementById("newSantDesc").value||"").trim();
  const msg=document.getElementById("santCreateMsg");
  if(!name){ if(msg) msg.textContent="El Santuario necesita un nombre."; return; }
  if(msg) msg.textContent="Fundando…";
  try{
    await Cloud.santuarioCreate(name, emoji, desc);
    a.santuario=name; a.team_role="ADMIN"; a.plan="SANTUARIO";
    try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
    await loadSantMeta(name); await loadSant(name);
    state.view="santuario"; save(); renderAll();
  }catch(e){ if(msg) msg.textContent="No se pudo fundar: "+(e.message||e); }
}
async function joinSantuarioCode(){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para unirte."); return; }
  const el=document.getElementById("santJoinCode"); const code=(el?el.value:"").trim(); if(!code) return;
  try{ const s=await Cloud.santuarioJoinByCode(code);
    try{ state.cloudAlmas=await Cloud.allAlmas(); const meRow=(state.cloudAlmas||[]).find(x=>x.id===a.almaId); if(meRow){ a.santuario=meRow.santuario; a.team_role=meRow.team_role; a.plan=meRow.plan; } }catch(e){}
    a.santuario=a.santuario||s; await loadSant(a.santuario); save(); state.view="santuario"; renderAll(); toast("✦ Te uniste al Santuario "+s);
  }catch(e){ alert("No se pudo unir: "+(e.message||e)); }
}
async function santSetRole(almaId, role){
  try{ await Cloud.santuarioSetRole(almaId, role); state.cloudAlmas=await Cloud.allAlmas(); renderView(); }
  catch(e){ alert("No se pudo cambiar el rol: "+(e.message||e)); }
}
async function santAddMember(almaId){
  const s=me().santuario; if(!s) return;
  const target=(state.cloudAlmas||[]).find(x=>x.id===almaId);
  if(target && target.santuario && target.santuario!==s){ if(!confirm("«"+(target.name||"Esta Alma")+"» ya está en el Santuario «"+target.santuario+"». ¿Trasladarla a «"+s+"»?")) return; }
  try{ await Cloud.santuarioAddMember(almaId, s); state.cloudAlmas=await Cloud.allAlmas(); state.santAddOpen=false; renderView(); }
  catch(e){ alert("No se pudo sumar: "+(e.message||e)); }
}
async function santRemoveMember(almaId){
  if(!confirm("¿Quitar a esta Alma del Santuario?")) return;
  try{ await Cloud.santuarioRemoveMember(almaId); state.cloudAlmas=await Cloud.allAlmas(); renderView(); }
  catch(e){ alert("No se pudo quitar: "+(e.message||e)); }
}
async function santGenInvite(){
  const s=me().santuario; if(!s||!canAdminSantuario()) return;
  const role=(document.getElementById("santInviteRole")||{}).value||"ALMA";
  try{ await Cloud.santuarioGenInvite(s, role); await loadSant(s); }catch(e){ alert("No se pudo generar: "+(e.message||e)); }
}
async function santDelInvite(id){ const s=me().santuario; try{ await Cloud.deleteSantInvite(id); await loadSant(s); }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); } }
/* ===========================================================
   PLANIFICACIÓN DEL SANTUARIO (Alpha 2026)
   Igual que el Panel de Clan, pero a escala de organización.
   Lectura: cualquier Alma del Santuario. Edición: ADMIN (o Creador).
   =========================================================== */
function santCache(s){ if(!state.santCache) state.santCache={}; if(!state.santCache[s]) state.santCache[s]={tasks:[],projects:[],events:[],reports:[],invites:[]}; const d=state.santCache[s]; d.tasks=d.tasks||[]; d.projects=d.projects||[]; d.events=d.events||[]; d.reports=d.reports||[]; d.invites=d.invites||[]; return d; }
async function loadSant(s){
  if(!s || !(Cloud.enabled && me().live)) return;
  loadSantMeta(s);
  try{
    const [tasks,projects,events,reports]=await Promise.all([
      Cloud.santTasks(s).catch(()=>[]), Cloud.santProjects(s).catch(()=>[]), Cloud.santEvents(s).catch(()=>[]), Cloud.santReports(s).catch(()=>[])
    ]);
    state.santCache=state.santCache||{};
    const prev=state.santCache[s]||{};
    state.santCache[s]={
      tasks:tasks.map(t=>({id:t.id,title:t.title,assignee:t.assignee,status:t.status||'Pendiente',description:t.description,area:t.area,priority:t.priority,start:t.start_date,due:t.due_at,notes:t.notes,_cloud:true})),
      projects:projects.map(p=>({id:p.id,title:p.title,assignee:p.assignee,due:p.due_at,status:p.status||'Pendiente',pct:p.pct||0,description:p.description,area:p.area,notes:p.notes,_cloud:true})),
      events:events.map(e=>({id:e.id,title:e.title,date:e.at_date,time:e.at_time,notes:e.notes,_cloud:true})),
      reports:reports.map(r=>({id:r.id,alma_id:r.alma_id,author:r.author,title:r.title,body:r.body,period:r.period,status:r.status,at:r.created_at,_cloud:true})),
      invites:prev.invites||[]
    };
    if(canAdminSantuario()){ try{ state.santCache[s].invites=(await Cloud.santuarioInvites(s)).map(i=>({id:i.id,code:i.code,role:i.role})); }catch(e){} }
    if(sectionOfView(state.view)==="santuario") renderView();
  }catch(e){}
}
/* PESTAÑA TAREAS — tablero profesional, asignable a Almas del Santuario. */
function vSantTareas(a){
  const s=a.santuario; const d=santCache(s); const can=santCanEdit(); const COLS=["Pendiente","En curso","Revisión","Hecho"];
  const card=t=>{ const pr=PRIO_META[t.priority||"Media"]||PRIO_META.Media; const over=taskOverdue(t);
    return `<div class="kcard ${over?'overdue':''}" ${can?`data-santtaskopen="${t.id}" style="cursor:pointer"`:""}>
      <div class="kc-top"><b>${esc(t.title)}</b>${t.priority?`<span class="prio prio-${pr[1]}" title="Prioridad ${esc(t.priority)}">${pr[0]}</span>`:""}</div>
      <small>${esc(t.assignee||'Sin asignar')}${t.due?` · ${fmtDay(t.due)}`:''}${t.area?` · ${esc(t.area)}`:''}</small>
      ${t.description?`<p>${esc(t.description)}</p>`:""}
      <div class="kacts">${can?`<button class="ia" data-santtaskcycle="${t.id}" title="Avanzar">→</button><button class="ia danger" data-santtaskdel="${t.id}" title="Eliminar">✕</button>`:''}</div></div>`; };
  return `<div class="grid">
    ${santHeader(a,s,"Tareas",can?"Designa tareas a las Almas del Santuario. Se sincronizan con el Calendario y el Fogón.":"Tablero de tareas del Santuario (solo lectura).")}
    <div class="card s12"><div class="section-title"><h2>Tablero de tareas</h2><div class="spacer"></div>${can?`<button class="btn sm gold" data-santtaskadd="1">+ Tarea</button>`:`<span class="pill">Solo lectura</span>`}</div>
      <div class="kanban">${COLS.map(c=>`<div class="kcol"><div class="kcol-h">${c.toUpperCase()}<span>${d.tasks.filter(t=>(t.status||'Pendiente')===c).length||""}</span></div>${d.tasks.filter(t=>(t.status||'Pendiente')===c).map(card).join("")||`<div class="kempty">—</div>`}</div>`).join("")}</div></div>
  </div>`;
}
/* PESTAÑA PROYECTOS — encargos colectivos del Santuario. */
function vSantProyectos(a){
  const s=a.santuario; const d=santCache(s); const can=santCanEdit(); const COLS=["Pendiente","En curso","Revisión","Hecho"];
  const card=p=>`<div class="kcard" ${can?`data-santprojopen="${p.id}" style="cursor:pointer"`:""}>
      <div class="kc-top"><b>${esc(p.title)}</b></div>
      <small>${esc(p.assignee||'Sin asignar')}${p.due?` · ${fmtDay(p.due)}`:''}${p.area?` · ${esc(p.area)}`:''}</small>
      ${p.description?`<p>${esc(p.description)}</p>`:""}
      <div class="kacts">${can?`<button class="ia" data-santprojcycle="${p.id}" title="Avanzar">→</button><button class="ia danger" data-santprojdel="${p.id}" title="Eliminar">✕</button>`:''}</div></div>`;
  return `<div class="grid">
    ${santHeader(a,s,"Proyectos",can?"Proyectos colectivos de la organización; asígnalos a Almas del Santuario.":"Proyectos del Santuario (solo lectura).")}
    <div class="card s12"><div class="section-title"><h2>Encargos colectivos</h2><div class="spacer"></div>${can?`<button class="btn sm gold" data-santprojadd="1">+ Proyecto</button>`:`<span class="pill">Solo lectura</span>`}</div>
      <div class="kanban">${COLS.map(c=>`<div class="kcol"><div class="kcol-h">${c.toUpperCase()}<span>${d.projects.filter(p=>(p.status||'Pendiente')===c).length||""}</span></div>${d.projects.filter(p=>(p.status||'Pendiente')===c).map(card).join("")||`<div class="kempty">—</div>`}</div>`).join("")}</div></div>
  </div>`;
}
/* PESTAÑA CALENDARIO — eventos + entregas de tareas/proyectos (sincronizado). */
function santCalItems(s){ const d=santCache(s); const items=[];
  d.events.forEach(e=>{ if(e.date) items.push({date:e.date,time:e.time||"",title:e.title,type:"evento",id:e.id,notes:e.notes}); });
  d.tasks.forEach(t=>{ if(t.due) items.push({date:t.due,time:"",title:t.title,type:"tarea",id:t.id}); });
  d.projects.forEach(p=>{ if(p.due) items.push({date:p.due,time:"",title:p.title,type:"proyecto",id:p.id}); });
  return items;
}
function vSantCalendario(a){
  const s=a.santuario; const can=santCanEdit(); const items=santCalItems(s);
  const todayIso=ymd(new Date());
  const cur=state.scalCursor?new Date(state.scalCursor+"T00:00:00"):new Date();
  const sel=state.scalSel||todayIso;
  const title=CAL_MON[cur.getMonth()]+" "+cur.getFullYear();
  const first=new Date(cur.getFullYear(),cur.getMonth(),1); const start=(first.getDay()+6)%7;
  const dim=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
  let cells=""; for(let i=0;i<start;i++) cells+=`<div class="cal-cell empty"></div>`;
  for(let dn=1;dn<=dim;dn++){ const iso=ymd(new Date(cur.getFullYear(),cur.getMonth(),dn)); const its=calItemsOn(items,iso);
    cells+=`<button class="cal-cell ${iso===todayIso?'today':''} ${iso===sel?'sel':''}" data-scalday="${iso}"><span class="cc-n">${dn}</span>${its.length?`<span class="cc-dots">${its.slice(0,3).map(it=>`<i class="cc-dot ${it.type}"></i>`).join("")}</span>`:""}</button>`; }
  const its=calItemsOn(items,sel); const dd=new Date(sel+"T00:00:00");
  const dayList=`<div class="section-title" style="margin-top:16px"><h2 style="font-size:15px">${dd.getDate()} ${CAL_MON[dd.getMonth()]}</h2><div class="spacer"></div>${can?`<button class="btn ghost sm" data-santeventadd="${sel}">+ Evento aquí</button>`:""}</div>`+
    (its.length?its.map(it=>`<div class="row ev-row"><div class="ev-date"><b>${it.time||(it.type==='evento'?'·':'⚑')}</b></div><div class="grow"><b>${esc(it.title)}</b> <span class="chip">${it.type==='evento'?'Evento':it.type==='tarea'?'Entrega':'Proyecto'}</span></div>${(it.type==='evento'&&can)?`<button class="ia danger" data-santeventdel="${it.id}">✕</button>`:""}</div>`).join(""):`<p class="muted" style="font-size:13px">Sin eventos ni entregas este día.</p>`);
  return `<div class="grid">
    ${santHeader(a,s,"Calendario",can?"Eventos del Santuario y entregas, en un mismo lugar.":"Calendario del Santuario (solo lectura).")}
    <div class="card s12">
      <div class="cal-bar"><b class="cal-title">${esc(title)}</b><div class="spacer" style="flex:1"></div>
        <button class="ia" data-scalnav="prev">‹</button><button class="ia" data-scalnav="next">›</button>
        ${can?`<button class="btn sm gold" data-santeventadd="1" style="margin-left:8px">+ Evento</button>`:""}</div>
      <div class="cal-grid"><div class="cal-head">${CAL_DOW.map(x=>`<span>${x}</span>`).join("")}</div><div class="cal-cells">${cells}</div></div>
      ${dayList}
    </div>
  </div>`;
}
/* PESTAÑA INFORMES — informes de actividad de cada Alma. */
function vSantInformes(a){
  const s=a.santuario; const d=santCache(s); const admin=canAdminSantuario(); const meId=a.almaId;
  const list=(admin? d.reports : d.reports.filter(r=>r.alma_id===meId));
  const composer=`<div class="card s12"><div class="section-title"><h2 style="font-size:15px">Nuevo informe de actividad</h2></div>
    <div class="cs-fields"><label class="fld"><span>Título</span><input id="rep_title" placeholder="Resumen de la semana"></label>
      <label class="fld"><span>Período</span><input id="rep_period" placeholder="Junio · Semana 3"></label></div>
    <div class="field" style="margin-top:8px"><textarea id="rep_body" rows="3" placeholder="¿En qué avanzaste? Logros, bloqueos y próximos pasos…"></textarea></div>
    <button class="btn gold" id="repSendBtn">Enviar informe</button><div id="repMsg" class="muted" style="font-size:12px;margin-top:6px"></div></div>`;
  const card=r=>`<div class="card s6"><div class="section-title"><h2 style="font-size:14px;margin:0">${esc(r.title)}</h2><div class="spacer"></div><span class="chip">${fmtDay((r.at||'').slice(0,10))}</span></div>
    <small class="muted">${esc(r.author||'Alma')}${r.period?` · ${esc(r.period)}`:''}</small>
    ${r.body?`<p style="font-size:13px;margin:8px 0 0;white-space:pre-wrap">${esc(r.body)}</p>`:""}
    ${(admin||r.alma_id===meId)?`<div style="margin-top:8px"><button class="ia danger" data-santrepdel="${r.id}">✕ Eliminar</button></div>`:""}</div>`;
  return `<div class="grid">
    ${santHeader(a,s,"Informes",admin?"Informes de actividad de cada Alma. Como Admin, ves todos.":"Comparte tu actividad. Ves tus informes; el Admin ve los de todas las Almas.")}
    ${composer}
    ${list.length?list.map(card).join(""):`<div class="card s12"><p class="muted">Aún no hay informes.</p></div>`}
  </div>`;
}

/* --- Acciones del Santuario: trabajo, calendario e informes --- */
function addSantTask(){ openTaskModal(null,"sant"); }
async function cycleSantTask(id){
  if(!santCanEdit()) return; const s=me().santuario; const d=santCache(s); const t=d.tasks.find(x=>x.id===id); if(!t) return;
  const order=["Pendiente","En curso","Revisión","Hecho"]; t.status=order[(order.indexOf(t.status)+1)%order.length];
  try{ await Cloud.updateSantTask(id,{status:t.status}); }catch(e){} renderView();
}
async function delSantTask(id){
  if(!santCanEdit()) return; const s=me().santuario;
  try{ await Cloud.deleteSantTask(id); await loadSant(s); }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}
function addSantProject(){ openTaskModal(null,"santproj"); }
async function cycleSantProject(id){
  if(!santCanEdit()) return; const s=me().santuario; const d=santCache(s); const p=d.projects.find(x=>x.id===id); if(!p) return;
  const order=["Pendiente","En curso","Revisión","Hecho"]; p.status=order[(order.indexOf(p.status)+1)%order.length];
  try{ await Cloud.updateSantProject(id,{status:p.status}); }catch(e){} renderView();
}
async function delSantProject(id){
  if(!santCanEdit()) return; const s=me().santuario;
  try{ await Cloud.deleteSantProject(id); await loadSant(s); }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}
async function addSantEvent(preDate){
  if(!santCanEdit()){ alert("Solo el Admin o un Líder del Santuario organiza el calendario."); return; }
  const s=me().santuario; if(!s) return;
  const title=(prompt("Evento del Santuario:")||"").trim(); if(!title) return;
  const at_date=(typeof preDate==="string"?preDate:(prompt("Fecha (AAAA-MM-DD):", state.scalSel||"")||"").trim())||null;
  const at_time=(prompt("Hora (opcional, ej 15:00):","")||"").trim()||null;
  const notes=(prompt("Nota (opcional):","")||"").trim()||null;
  try{ await Cloud.addSantEvent(s,{title,at_date,at_time,notes}); await loadSant(s); }catch(e){ alert("No se pudo guardar: "+(e.message||e)); }
}
async function delSantEvent(id){
  if(!santCanEdit()) return; const s=me().santuario;
  try{ await Cloud.deleteSantEvent(id); await loadSant(s); }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}
async function sendSantReport(){
  const s=me().santuario; if(!s) return; const g=x=>document.getElementById(x);
  const title=(g("rep_title").value||"").trim(); const msg=g("repMsg");
  if(!title){ if(msg) msg.textContent="El informe necesita un título."; return; }
  const row={ alma_id:me().almaId, author:me().name, title, body:(g("rep_body").value||"").trim()||null, period:(g("rep_period").value||"").trim()||null, status:"Enviado" };
  if(msg) msg.textContent="Enviando…";
  try{ await Cloud.addSantReport(s,row); await loadSant(s); renderView(); toast("✦ Informe enviado."); }
  catch(e){ if(msg) msg.textContent="No se pudo enviar: "+(e.message||e); }
}
async function delSantReport(id){
  const s=me().santuario; if(!confirm("¿Eliminar este informe?")) return;
  try{ await Cloud.deleteSantReport(id); await loadSant(s); }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}

/* --- Acciones de planes, roles y herramientas de Clan --- */
async function pickPlan(plan){
  const a=me(); if(!a.live){ alert("Entra a tu Alma en la nube para activar tu Forma."); return; }
  // El plan lo asigna ANIMA (Consola). Un Alma que pide uno superior va a la página de planes.
  if(!(isCreator && !state.viewAs) && PLAN_ORDER.indexOf(plan)>PLAN_ORDER.indexOf(almaPlan(a))){ location.href=PLAN_ANCLA[plan]||"planes.html"; return; }
  // Fundar un Clan o Santuario requiere un Alma viva (o ser el Creador).
  if((plan==="CLAN"||plan==="SANTUARIO") && !canFound()){
    alert("Entra a tu Alma para fundar un "+(plan==="SANTUARIO"?"Santuario":"Clan")+"."); return;
  }
  try{
    if(plan==="SANTUARIO" && !a.santuario){
      // Funda un Santuario real (entidad + rol Admin) vía RPC. No fuerza Clan.
      const name=(prompt("Nombre de tu Santuario:","")||"").trim(); if(!name) return;
      await Cloud.santuarioCreate(name);
      a.santuario=name; a.team_role="ADMIN"; a.plan="SANTUARIO";
      await loadSantMeta(name); await loadSant(name);
    } else if(plan==="CLAN" && !a.clan){
      // Funda un Clan real (entidad + rol Admin) vía RPC.
      const name=(prompt("Nombre de tu Clan:","")||"").trim(); if(!name) return;
      await Cloud.clanCreate(name);
      a.clan=name; a.team_role="ADMIN"; a.plan="CLAN";
      await loadClanMeta(name);
    } else {
      await Cloud.updateAlma(a.almaId,{plan});
      a.plan=plan;
    }
    try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
    if(a.clan) await syncTeam(a.clan);
    save(); renderAll(); toast("✦ Forma "+PLAN_META[plan].t+" activada.");
  }catch(e){ alert("No se pudo activar tu Forma: "+(e.message||e)); }
}
async function joinClanCode(){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para unirte a un Clan."); return; }
  const el=document.getElementById("joinCode"); const code=(el?el.value:"").trim(); if(!code) return;
  try{ const clan=await Cloud.joinByCode(code);
    try{ state.cloudAlmas=await Cloud.allAlmas(); const meRow=(state.cloudAlmas||[]).find(x=>x.id===a.almaId);
      if(meRow){ a.clan=meRow.clan; a.team_role=meRow.team_role; a.santuario=meRow.santuario; a.plan=meRow.plan; } }catch(e){}
    a.clan=a.clan||clan;
    // El asiento del Clan (plan CLAN) lo asigna join_clan_by_code en la base.
    await syncTeam(a.clan); save(); state.view="clanpanel"; renderAll(); alert("Te uniste al Clan "+clan+" ✓");
  }catch(e){ alert("No se pudo unir: "+(e.message||e)); }
}
async function setMemberRole(almaId, role){
  try{ await Cloud.clanSetRole(almaId, role); state.cloudAlmas=await Cloud.allAlmas(); renderView(); }
  catch(e){ alert("No se pudo cambiar el rol: "+(e.message||e)); }
}
/* ----- Gestión del Clan (Admin) ----- */
async function createClan(){
  const a=me(); if(!a.live){ alert("Entra a tu Alma para crear un Clan."); return; }
  if(!canFound()){ const m=document.getElementById("clanCreateMsg"); if(m) m.textContent="Entra a tu Alma para fundar un Clan."; return; }
  const name=(document.getElementById("newClanName").value||"").trim();
  const emoji=(document.getElementById("newClanEmoji").value||"").trim();
  const desc=(document.getElementById("newClanDesc").value||"").trim();
  const msg=document.getElementById("clanCreateMsg");
  if(!name){ if(msg) msg.textContent="El Clan necesita un nombre."; return; }
  if(msg) msg.textContent="Creando…";
  try{
    await Cloud.clanCreate(name, emoji, desc);
    a.clan=name; a.team_role="ADMIN";
    try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
    await loadClanMeta(name); await syncTeam(name);
    state.view="clanpanel"; save(); renderAll();
  }catch(e){ if(msg) msg.textContent="No se pudo crear: "+(e.message||e); }
}
async function saveClanIdentity(){
  const a=me(), clan=a.clan; if(!clan) return;
  const emoji=(document.getElementById("clanEmoji").value||"").trim();
  const desc=(document.getElementById("clanDesc").value||"").trim();
  const newName=(document.getElementById("clanName").value||"").trim();
  try{
    await Cloud.clanUpdate(clan, emoji, desc);
    let active=clan;
    if(newName && newName!==clan){ active=(await Cloud.clanRename(clan,newName))||newName; a.clan=active; if(state.clanMeta) delete state.clanMeta[clan]; }
    try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
    await loadClanMeta(active); await syncTeam(active); save(); renderView();
    toast("✦ Clan actualizado.");
  }catch(e){ alert("No se pudo guardar: "+(e.message||e)); }
}
async function deleteClan(){
  const a=me(), clan=a.clan; if(!clan) return;
  if(!confirm("¿Eliminar el Clan «"+clan+"»? Libera a todas sus Almas y borra su Plan, Calendario y Proyectos. No se puede deshacer.")) return;
  try{ await Cloud.clanDelete(clan); a.clan=null; a.team_role=null; try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){} save(); state.view="clanpanel"; renderAll(); }
  catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}
async function removeClanMember(almaId){
  if(!confirm("¿Quitar a esta Alma del Clan?")) return;
  try{ await Cloud.clanRemoveMember(almaId); state.cloudAlmas=await Cloud.allAlmas(); renderView(); }
  catch(e){ alert("No se pudo quitar: "+(e.message||e)); }
}
/* Toda Alma puede abandonar su Clan. Si es Admin, el liderazgo se transfiere
   (o el Clan se disuelve si queda vacío) — la RPC lo resuelve en el servidor. */
async function leaveClan(){
  const a=me(), clan=a.clan; if(!clan){ return; }
  const admin=almaRole(me())==="ADMIN";
  const others=clanMembers(clan).filter(m=>m.id!==a.almaId).length;
  let msg="¿Abandonar el Clan «"+clan+"»? Dejarás de ver su Plan, Calendario y Proyectos.";
  if(admin && others>0) msg="Eres el Admin de «"+clan+"». Al abandonarlo, el liderazgo pasará a otra Alma. ¿Continuar?";
  if(admin && others===0) msg="Eres la única Alma de «"+clan+"». Al abandonarlo, el Clan se disolverá por completo. ¿Continuar?";
  if(!confirm(msg)) return;
  try{
    await Cloud.clanLeave();
    a.clan=null; a.team_role=null; if(a.santuario===clan) a.santuario=null;
    try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
    save(); state.view="clanpanel"; renderAll();
    toast("✦ Has abandonado el Clan.");
  }catch(e){ alert("No se pudo abandonar: "+(e.message||e)); }
}
/* Toda Alma puede abandonar su Santuario (conserva su Clan). */
async function leaveSantuario(){
  const a=me(), s=a.santuario; if(!s) return;
  if(!confirm("¿Abandonar el Santuario «"+s+"»? Seguirás en tu Clan, pero saldrás de la organización.")) return;
  try{
    await Cloud.santuarioLeave();
    a.santuario=null;
    try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
    save(); renderAll();
    toast("✦ Has abandonado el Santuario.");
  }catch(e){ alert("No se pudo abandonar: "+(e.message||e)); }
}
async function addClanMember(almaId){
  const clan=me().clan; if(!clan) return;
  const target=(state.cloudAlmas||[]).find(x=>x.id===almaId);
  if(target && target.clan && target.clan!==clan){
    if(!confirm("«"+(target.name||"Esta Alma")+"» ya pertenece al Clan «"+target.clan+"». ¿Trasladarla a «"+clan+"»?")) return;
  }
  try{ await Cloud.clanAddMember(almaId, clan); state.cloudAlmas=await Cloud.allAlmas(); state.clanAddOpen=false; renderView(); }
  catch(e){ alert("No se pudo sumar: "+(e.message||e)); }
}
function clanAddPicker(clan){
  // Invitar a cualquier Alma del MUNDO: libres primero, luego las que ya tienen Clan
  // (sumarlas las traslada a este Clan). Excluye a quien ya está aquí.
  const cand=(state.cloudAlmas||[]).filter(m=>m.id && m.clan!==clan)
    .sort((a,b)=>(a.clan?1:0)-(b.clan?1:0) || String(a.name||"").localeCompare(String(b.name||"")))
    .slice(0,120);
  const row=m=>{
    const where=m.clan?`<span class="chip" title="Ya pertenece a otro Clan">${esc(meta_emoji(m.clan))} ${esc(m.clan)}</span>`:`<span class="chip ok">Libre</span>`;
    return `<div class="row" data-mname="${esc((m.name||'').toLowerCase())} ${esc((m.clan||'').toLowerCase())}">${cAvatar(m,"sm")}
      <div class="grow"><b>${esc(m.name)}</b><br><small class="muted">${esc(m.role||m.country||'')}</small></div>
      ${where}<button class="btn sm" data-clanadd="${m.id}"${m.clan?' data-moved="1"':''}>${m.clan?'Trasladar':'Añadir'}</button></div>`; };
  return `<div class="card s12" id="clanAddCard"><div class="section-title"><h2 style="font-size:15px">Sumar un Alma a ${esc(clan)}</h2><div class="spacer"></div><button class="ia" id="clanAddClose">✕</button></div>
    <p class="muted" style="font-size:12.5px;margin:-2px 0 8px">Puedes invitar a <b>cualquier Alma del Mundo</b>. Si ya pertenece a otro Clan, se trasladará a <b>${esc(clan)}</b>.</p>
    <div class="field"><input id="clanAddSearch" placeholder="Buscar cualquier Alma…" autocomplete="off"></div>
    ${cand.length?cand.map(row).join(""):`<p class="muted" style="font-size:13px">No hay otras Almas en el Mundo todavía.</p>`}</div>`;
}
function meta_emoji(clan){ const m=clanMeta(clan); return (m&&m.emoji)||"❂"; }
async function loadInvites(clan){
  if(!(Cloud.enabled && me().live && clan && canLead())) return;
  try{ const inv=await Cloud.clanInvites(clan); const d=teamCache(clan); d.invites=inv.map(c=>({id:c.id,code:c.code,role:c.role})); if(state.view==='clanpanel') renderView(); }catch(e){}
}
async function genInvite(){
  const a=me(), clan=a.clan; if(!clan||!canLead()) return;
  const role=(document.getElementById("inviteRole")||{}).value||"ALMA";
  const code="CLAN-"+Math.random().toString(36).slice(2,6).toUpperCase();
  try{ await Cloud.createInvite({code,clan,santuario:a.santuario||null,role}); await loadInvites(clan); }
  catch(e){ alert("No se pudo generar el código: "+(e.message||e)); }
}
async function delInvite(id){ const clan=me().clan; try{ await Cloud.deleteInvite(id); await loadInvites(clan); }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); } }
function copyCode(code){ if(navigator.clipboard){ navigator.clipboard.writeText(code).then(()=>alert("Código copiado: "+code)); } else { prompt("Copia el código:",code); } }
/* Navegación del calendario (Día/Semana/Mes/Año). */
function calNav(dir){
  const mode=state.calMode||"mes"; const s=dir==="next"?1:-1;
  const base=new Date((state.calCursor||state.calSel||ymd(new Date()))+"T00:00:00");
  if(mode==="dia"){ base.setDate(base.getDate()+s); state.calSel=ymd(base); }
  else if(mode==="semana"){ base.setDate(base.getDate()+7*s); }
  else if(mode==="ano"){ base.setFullYear(base.getFullYear()+s); }
  else { base.setMonth(base.getMonth()+s); }
  state.calCursor=ymd(base); renderView();
}
async function addClanEvent(preDate){
  if(!canCollaborate()){ alert("Tu rol es de solo lectura. Pide a tu Líder el rol de Líder."); return; }
  const clan=me().clan; if(!clan) return;
  const title=(prompt("Evento / turno:")||"").trim(); if(!title) return;
  const at_date=(typeof preDate==="string"?preDate:(prompt("Fecha (AAAA-MM-DD):", state.calSel||"")||"").trim())||null;
  const at_time=(prompt("Hora (opcional, ej 15:00):","")||"").trim()||null;
  const notes=(prompt("Nota (opcional):","")||"").trim()||null;
  const row={title,at_date,at_time,notes};
  if(Cloud.enabled&&me().live){ try{ await Cloud.addClanEvent(clan,row); await syncTeam(clan); return; }catch(e){ alert("No se pudo guardar: "+(e.message||e)); return; } }
  const d=teamCache(clan); d.events.unshift({id:"l"+Date.now(),title,date:at_date,time:at_time,notes}); teamSaveLocal(clan,d); renderView();
}
async function delClanEvent(id){
  if(!canLead()){ alert("Solo el Líder elimina eventos."); return; }
  const clan=me().clan; const d=teamCache(clan); const e=d.events.find(x=>x.id===id); d.events=d.events.filter(x=>x.id!==id);
  if(e&&e._cloud&&Cloud.enabled){ try{ await Cloud.deleteClanEvent(id); }catch(err){} }
  teamSaveLocal(clan,d); renderView();
}
async function addClanProject(){
  if(!canCollaborate()){ alert("Tu rol es de solo lectura. Pide a tu Líder el rol de Colaborador."); return; }
  if(!me().clan) return;
  openProjectRecord("Clan");
}
async function cycleClanProject(id){
  if(!canCollaborate()){ alert("Solo Colaboradores o Líderes avanzan proyectos."); return; }
  const a=me(); const p=(a.projects||[])[+id]; if(!p) return;
  const order=FLOW; const next=order[(order.indexOf(flowOf(p.st))+1)%order.length];
  await setProjectStatus(+id,next);
}
async function delClanProject(id){
  if(!canLead()){ alert("Solo el Líder elimina proyectos."); return; }
  await deleteRecord("proyecto",+id);
}
function vRecordatorios(a){
  const clan=a.clan;
  if(!clan){ return `<div class="grid"><div class="card s12"><span class="pill gold">Recordatorios</span><h2 style="margin:8px 0;letter-spacing:-.03em">Sin Clan</h2><p class="muted" style="max-width:600px">Los recordatorios son compartidos por el Clan. Únete a un Clan para usarlos.</p></div></div>`; }
  const d=teamCache(clan); const pend=d.reminders.filter(r=>!r.done), done=d.reminders.filter(r=>r.done);
  const item=r=>`<div class="row rem-row"><button class="task-dot" data-remtoggle="${r.id}" style="--tc:${r.done?'#3a8a5f':'#c0703a'}" title="Marcar">${r.done?'✓':''}</button>
      <div class="grow"><b style="${r.done?'text-decoration:line-through;opacity:.6':''}">${esc(r.title)}</b><br><small class="muted">${r.due?'⏰ '+esc(r.due):'Sin fecha'}${r.assignee?' · '+esc(r.assignee):''}</small></div>
      ${canLead()?`<button class="icon-btn" data-remdel="${r.id}" title="Eliminar">✕</button>`:''}</div>`;
  const sub=(Cloud.enabled&&me().live)?'Se sincronizan por Clan en la nube si aplicaste la migración 0006; si no, quedan en este dispositivo.':'Guardados en este dispositivo.';
  return `<div class="grid">
    <div class="card s12"><div class="section-title"><h2>⏰ Recordatorios · ${esc(clan)}</h2><div class="spacer"></div><button class="btn sm gold" data-remadd="1">+ Recordatorio</button></div>
      <p class="muted" style="font-size:12.5px">Compartidos por todo el Clan. ${sub}</p></div>
    <div class="card s12"><div class="section-title"><h2>Pendientes</h2><div class="spacer"></div><span class="pill">${pend.length}</span></div>
      ${pend.length?pend.map(item).join(""):`<p class="muted">Nada pendiente. ✨</p>`}</div>
    ${done.length?`<div class="card s12"><div class="section-title"><h2>Hechos</h2><div class="spacer"></div><span class="pill">${done.length}</span></div>${done.map(item).join("")}</div>`:''}</div>`;
}

/* ===========================================================
   EDITOR UNIVERSAL DE REGISTROS (crear / editar / eliminar)
   =========================================================== */
const EDITORS = {
  proyecto:{ title:"Trabajo", table:"projects", get:a=>a.projects, push:"unshift", xp:60,
    fields:[{k:"context",l:"Contexto",sel:["Personal","Clan","Santuario"]},{k:"template",l:"Plantilla",sel:PROJECT_TEMPLATE_OPTIONS},{k:"t",l:"Nombre"},{k:"category",l:"Categoría"},{k:"color",l:"Color de la tarjeta (para encontrarla rápido)",swatch:true},{k:"client",l:"Cliente / Vínculo opcional",clients:true},{k:"city",l:"Ciudad"},{k:"comuna",l:"Comuna"},{k:"responsible",l:"Responsable"},{k:"link",l:"Vínculo externo opcional"},{k:"st",l:"Estado",sel:["Cotizando","Aprobado","En producción","Revisión","Entregado","Cerrado"]},{k:"pct",l:"Avance %",num:true},{k:"budget",l:"Valor total",num:true},{k:"paid",l:"Abono inicial (los siguientes se registran dentro del trabajo)",num:true},{k:"start",l:"Inicio",date:true},{k:"due",l:"Entrega",date:true},{k:"desc",l:"Entregables / notas",ta:true}],
    toRow:v=>({title:v.t,client:v.client,status:v.st,pct:clampPct(v.pct),budget:v.budget?+v.budget:null,paid:+v.paid||0,payments:Array.isArray(v.abonos)?v.abonos:undefined,started_at:v.start||null,due_at:v.due||null,description:v.desc,context:v.context,owner_type:v.owner_type,owner:v.owner,template:v.template,category:v.category,responsible:v.responsible,deliverables:v.desc,archive:v.archive||null,color:v.color||null,city:v.city||null,comuna:v.comuna||null}) },
  memoria:{ title:"Memoria", table:"memories", get:a=>a.memories, push:"unshift", xp:40,
    fields:[{k:"t",l:"Título"},{k:"d",l:"Descripción",ta:true}], toRow:v=>({title:v.t,detail:v.d}) },
  ingreso:{ title:"Ingreso", table:"finance_entries", get:a=>a.finance.income, push:"unshift", xp:20,
    fields:[{k:"t",l:"Concepto"},{k:"a",l:"Monto",num:true},{k:"cat",l:"Categoría (elige una etiqueta o crea una nueva)",cats:"ingreso"},{k:"on",l:"Fecha",date:true},{k:"method",l:"Método (efectivo, transferencia…)"},{k:"d",l:"Periodo (AAAA-MM)"},{k:"notes",l:"Notas",ta:true}],
    toRow:v=>({title:v.t,amount:+v.a||0,period:v.d,kind:"income",category:v.cat,occurred_at:v.on||null,method:v.method,notes:v.notes}) },
  egreso:{ title:"Egreso", table:"finance_entries", get:a=>a.finance.expense, push:"unshift", xp:0,
    fields:[{k:"t",l:"Concepto"},{k:"a",l:"Monto",num:true},{k:"cat",l:"Categoría (elige una etiqueta o crea una nueva)",cats:"egreso"},{k:"on",l:"Fecha",date:true},{k:"method",l:"Método (efectivo, transferencia…)"},{k:"d",l:"Periodo (AAAA-MM)"},{k:"notes",l:"Notas",ta:true}],
    toRow:v=>({title:v.t,amount:+v.a||0,period:v.d,kind:"expense",category:v.cat,occurred_at:v.on||null,method:v.method,notes:v.notes}) },
  hito:{ title:"Hito", table:"trajectory", get:a=>a.trajectory, push:"push", xp:50,
    fields:[{k:"y",l:"Año"},{k:"t",l:"Título"},{k:"d",l:"Descripción",ta:true}], toRow:v=>({year:v.y,title:v.t,detail:v.d}) },
  obra:{ title:"Obra", table:"portfolio", get:a=>a.portfolio, push:"push", xp:40,
    fields:[{k:"t",l:"Título"},{k:"k",l:"Tipo / técnica"},{k:"year",l:"Año"},{k:"c",l:"Color de respaldo",color:true},{k:"link",l:"Imagen de la obra (alta calidad)",img:true,folder:"obra"},{k:"desc",l:"Descripción",ta:true}],
    toRow:v=>({title:v.t,kind:v.k,color:v.c,year:v.year,link:v.link,description:v.desc}) },
  tarea:{ title:"Tarea", table:"tasks", get:a=>(a.tasks||(a.tasks=[])), push:"unshift", xp:10,
    fields:[{k:"t",l:"Tarea"},{k:"pr",l:"Prioridad",sel:["Baja","Media","Alta","Urgente"]},{k:"st",l:"Estado",sel:["Pendiente","En proceso","Bloqueada","Finalizada","Archivada"]},{k:"due",l:"Fecha",date:true},{k:"project",l:"Proyecto (opcional)"},{k:"notes",l:"Notas",ta:true}],
    toRow:v=>({title:v.t,priority:v.pr||"Media",status:v.st||"Pendiente",due_at:v.due||null,project:v.project||null,notes:v.notes}) },
  cita:{ title:"Cita", table:"agenda", get:a=>a.agenda, push:"push", xp:0,
    fields:[{k:"h",l:"Hora (ej: 15:00)"},{k:"t",l:"Actividad"},{k:"date",l:"Fecha",date:true},{k:"notes",l:"Notas",ta:true}], toRow:v=>({at_time:v.h,title:v.t,on_date:v.date||null,notes:v.notes}) },
  doc:{ title:"Documento", table:"library", get:a=>a.library, push:"push", xp:0,
    fields:[{k:"t",l:"Nombre"},{k:"k",l:"Tipo (Contrato, Brief…)"},{k:"url",l:"Enlace / URL"},{k:"notes",l:"Notas",ta:true}], toRow:v=>({title:v.t,kind:v.k,url:v.url,notes:v.notes}) },
  cliente:{ title:"Vínculo", table:"clients", get:a=>(a.clients||(a.clients=[])), push:"unshift", xp:0,
    fields:[{k:"name",l:"Nombre"},{k:"kind",l:"Tipo",sel:["Cliente","Colaborador"]},{k:"role",l:"Rol / oficio (opcional)"},{k:"email",l:"Correo"},{k:"phone",l:"Teléfono"},{k:"notes",l:"Notas",ta:true}],
    toRow:v=>({name:v.name,kind:(v.kind||"Cliente").toLowerCase(),role:v.role,email:v.email,phone:v.phone,notes:v.notes}) }
};
let recordCtx=null;
function basicProjectRow(v){
  return {
    title:v.t,
    client:v.client||null,
    status:v.st||"Cotizando",
    pct:clampPct(v.pct),
    budget:v.budget?+v.budget:null,
    paid:+v.paid||0,
    started_at:v.start||null,
    due_at:v.due||null,
    description:v.desc||null
  };
}
async function insertRecordRow(cfg, v, almaId){
  try{
    return await Cloud.insertRow(cfg.table, {...cfg.toRow(v), alma_id:almaId});
  }catch(e){
    if(cfg.table!=="projects") throw e;
    console.warn("ANIMA: guardado completo de proyecto falló; usando campos básicos.", e);
    return await Cloud.insertRow("projects", {...basicProjectRow(v), alma_id:almaId});
  }
}
async function updateRecordRow(cfg, id, v){
  try{
    return await Cloud.updateRow(cfg.table, id, cfg.toRow(v));
  }catch(e){
    if(cfg.table!=="projects") throw e;
    console.warn("ANIMA: actualización completa de proyecto falló; usando campos básicos.", e);
    return await Cloud.updateRow("projects", id, basicProjectRow(v));
  }
}
function openRecord(kind, idx=null, prefill=null){
  const cfg=EDITORS[kind]; if(!cfg) return; recordCtx={kind,idx};
  const a=me(); const item=(idx!=null)?cfg.get(a)[idx]:Object.assign({}, prefill||{});
  if(kind==="proyecto" && idx==null){
    item.context=state.projectContext || "Personal";
    item.owner=item.context==="Clan" ? (a.clan||"") : item.context==="Santuario" ? (a.santuario||"") : "Mi Taller";
    item.template=PROJECT_TEMPLATE_OPTIONS[PROJECT_TEMPLATE_OPTIONS.length-1];
    item.st="Cotizando";
    item.pct=0;
    item.responsible=a.name||"";
  }
  document.getElementById("recTitle").textContent=(idx!=null?"Editar ":"Nuevo/a ")+cfg.title;
  document.getElementById("recFields").innerHTML=cfg.fields.map(f=>{
    const val=(item[f.k]!=null)?item[f.k]:"";
    if(f.sel) return `<div class="field"><label>${f.l}</label><select id="rec_${f.k}">${f.sel.map(o=>`<option ${o==val?'selected':''}>${o}</option>`).join("")}</select></div>`;
    if(f.ta)  return `<div class="field"><label>${f.l}</label><textarea id="rec_${f.k}" rows="3">${esc(val)}</textarea></div>`;
    if(f.color) return `<div class="field"><label>${f.l}</label><input type="color" id="rec_${f.k}" value="${val||a.color||'#b8a892'}"></div>`;
    if(f.swatch) return `<div class="field"><label>${f.l}</label><input type="hidden" id="rec_${f.k}" value="${esc(val)}">
      <div class="pc-pick">${PROJECT_COLORS.map(c=>`<button type="button" class="pc-sw ${val===c?'on':''}" data-swatch="rec_${f.k}:${c}" style="--sw:${c}"></button>`).join("")}
      <button type="button" class="pc-sw pc-none ${!val?'on':''}" data-swatch="rec_${f.k}:" title="Sin color">✕</button></div></div>`;
    if(f.cats){ const kc=knownCats(a,f.cats);
      const chip=(c,cls)=>`<button type="button" class="cat-tag ${cls} ${val===c?'on':''}" data-tagfill="rec_${f.k}" data-tagval="${esc(c)}">${esc(c)}</button>`;
      return `<div class="field"><label>${f.l}</label><input id="rec_${f.k}" value="${esc(val)}" autocomplete="off" placeholder="Toca una etiqueta o escribe una nueva">
        <div class="cat-tags">${kc.used.map(c=>chip(c,"")).join("")}${kc.sugg.map(c=>chip(c,"sugg")).join("")}</div>
        ${kc.used.length?`<small class="muted" style="font-size:11px;display:block;margin-top:6px">Sólidas: etiquetas que ya usas · punteadas: sugerencias.</small>`:""}</div>`; }
    if(f.img) return imgUpField("rec_"+f.k, f.l, val, f.folder||"obra");
    if(f.clients){ const opts=(a.clients||[]).map(c=>`<option value="${esc(c.name)}"></option>`).join("");
      return `<div class="field"><label>${f.l}</label><input id="rec_${f.k}" list="rec_clientlist" value="${esc(val)}" autocomplete="off" placeholder="Escribe un nombre nuevo o elige uno"><datalist id="rec_clientlist">${opts}</datalist></div>`; }
    if(f.date) return `<div class="field"><label>${f.l}</label><input id="rec_${f.k}" type="date" value="${esc(val)}"></div>`;
    return `<div class="field"><label>${f.l}</label><input id="rec_${f.k}" type="${f.num?'number':'text'}" value="${esc(val)}"></div>`;
  }).join("");
  document.getElementById("recDel").style.display=(idx!=null)?"inline-flex":"none";
  document.getElementById("recMsg").textContent="";
  document.getElementById("recordModal").classList.add("open");
}
function closeRecord(){ document.getElementById("recordModal").classList.remove("open"); recordCtx=null; }
async function saveRecord(){
  if(!recordCtx) return; const {kind,idx}=recordCtx; const cfg=EDITORS[kind]; const a=me();
  const v={}; cfg.fields.forEach(f=>{ const el=document.getElementById("rec_"+f.k); v[f.k]=f.num?(+el.value||0):el.value; });
  if(kind==="proyecto"){
    v.context=PROJECT_CONTEXTS.includes(v.context) ? v.context : "Personal";
    if(v.context==="Clan" && !a.clan){ document.getElementById("recMsg").textContent="Únete o crea un Clan antes de usar ese contexto."; return; }
    if(v.context==="Santuario" && !a.santuario){ document.getElementById("recMsg").textContent="Únete o crea un Santuario antes de usar ese contexto."; return; }
    v.owner_type=v.context;
    v.owner=v.context==="Clan" ? (a.clan||"Clan") : v.context==="Santuario" ? (a.santuario||"Santuario") : "Mi Taller";
    v.template=v.template||"Vacío · Proyecto sin plantilla";
    if(idx==null){
      // Abono inicial → primer registro del historial de abonos.
      if(+v.paid>0) v.abonos=[{ a:Math.round(+v.paid), on:v.start||new Date().toISOString().slice(0,10), method:"", note:"Abono inicial" }];
    }else{
      // Al editar, el historial de abonos manda: no se pisa desde el modal.
      const existing=cfg.get(a)[idx];
      if(existing && projectAbonos(existing).length){ v.paid=projectPaidTotal(existing); delete v.abonos; }
    }
  }
  const first=kind==="proyecto" ? cfg.fields.find(f=>f.k==="t") : cfg.fields[0];
  if(first && !String(v[first.k]).trim()){ document.getElementById("recMsg").textContent="Completa: "+first.l; return; }
  const arr=cfg.get(a);
  // Límite de obras por plan: la nueva huella no excede el umbral contratado.
  if(kind==="obra" && idx==null){
    const lim = storageLimit(a.plan).images;
    if((a.portfolio||[]).length >= lim){
      document.getElementById("recMsg").textContent = `Límite de ${lim} obras de tu plan. Amplía tu plan para guardar más.`;
      return;
    }
  }
  try{
    if(idx==null){
      const item={...v};
      if(a.live){ const row=await insertRecordRow(cfg, v, a.almaId); item._id=row.id; }
      arr[cfg.push==="push"?"push":"unshift"](item);
      // Esencia: la PRIMERA obra/proyecto otorga el bono grande (reemplaza la xp
      // normal de la acción); las siguientes suman la xp por acción de siempre.
      const milestone = (kind==="obra" && arr.length===1) ? ["primera_obra",200,"Tu primera obra"]
                      : (kind==="proyecto" && arr.length===1) ? ["primer_proyecto",150,"Tu primer Proyecto"] : null;
      let claimed=false;
      if(milestone) claimed=await rewardOnce(milestone[0],milestone[1],milestone[2]);
      if(!claimed && cfg.xp){ a.xp=(a.xp||0)+cfg.xp; if(a.live){ try{await Cloud.setXP(a.almaId,a.xp);}catch(e){} } }
      if(a.live) recordAlphaEvents(kind, v, arr);
      if(kind==="proyecto") await interconnectProject(a, v);   // Proyecto ↔ Cliente ↔ Raíz ↔ Flujo
    }else{
      const item=arr[idx]; Object.assign(item,v);
      if(a.live && item._id){ await updateRecordRow(cfg,item._id,v); }
    }
    save(); closeRecord(); renderAll();
  }catch(e){ document.getElementById("recMsg").textContent="No se pudo guardar: "+(e.message||e); }
}

/* ===========================================================
   EVENTOS ALPHA 2026 — log + cronología + insignias + ecos.
   Se dispara al crear algo en la nube. Silencioso (fire-and-forget).
   =========================================================== */
function recordAlphaEvents(kind, v, arr){
  try{
    const a=me(); const nick=(a.name||"Alma").split(" ")[0];
    Cloud.log(kind+"_creado", { titulo: v.t || v.name || v.title || "" });
    if(kind==="obra"){
      const first = (arr||[]).length===1;
      Cloud.log("obra_subida", { titulo:v.t||"" });
      Cloud.logTimeline("obra", first?"Dejaste tu primera huella":"Dejaste una nueva huella", v.t||"");
      if(first) Cloud.awardBadge("primer_latido");
      Cloud.emitEcho("huella", "✦ "+nick+(first?" dejó su primera huella":" dejó una nueva huella")).catch(()=>{});
      if(window.WorldTree) WorldTree.onHuella({ almaName:a.name, branch:branchOf(a), country:a.country });
    } else if(kind==="memoria"){
      if(window.WorldTree) WorldTree.onMemoria({ almaName:a.name, country:a.country });
    } else if(kind==="hito"){
      Cloud.logTimeline("nivel", "Sumaste un hito a tu trayectoria", v.t||"");
    }
    // Invalida cachés para que Cronología e Insignias se refresquen al entrar.
    state.cloudTimeline=null; state.cloudBadges=null;
    // LUMBRE · Obsidian (Etapa 1): solo eventos reales de creación, nunca sync
    // constante — y solo si el Creador conectó su Vault en esta sesión.
    if((typeof LumbrePermissions!=="undefined") && LumbrePermissions.canUseRealLumbre()
      && (typeof ObsidianService!=="undefined") && ObsidianService.isConnected()){
      if(kind==="proyecto" && arr[0]) ObsidianService.saveProject(arr[0], a.name).catch(()=>{});
      else if(kind==="cliente" && arr[0]) ObsidianService.saveClient(arr[0], a.name).catch(()=>{});
    }
  }catch(e){}
}
/* ===========================================================
   INTERCONEXIÓN — al crear un Proyecto, ANIMA enlaza todo:
   · Vínculo (cliente): se crea si es nuevo, o se enlaza el existente.
   · Raíz (finanzas): sólo suma pagos reales desde abonos/pagos realizados.
   · Flujo de trabajo: el proyecto entra a tu kanban (su estado).
   Reusa tablas existentes (clients, finance_entries). Sin tocar esquema.
   =========================================================== */
async function interconnectProject(a, v){
  const notes=[];
  // 1 · Vínculo (cliente)
  const cname=(v.client||"").trim();
  if(cname){
    a.clients=a.clients||[];
    const exists=a.clients.some(c=>String(c.name||"").trim().toLowerCase()===cname.toLowerCase());
    if(!exists){
      const item={ name:cname };
      if(a.live){ try{ const row=await Cloud.insertRow("clients",{ name:cname, alma_id:a.almaId }); item._id=row.id; }catch(e){} }
      a.clients.unshift(item); notes.push("Vínculo creado");
    } else { notes.push("Vínculo enlazado"); }
  }
  // 2 · Raíz: no se crea ingreso estimado. El valor total no es pago recibido.
  // Raíz se alimenta desde Abono realizado (paid) y pagos manuales reales.
  // 3 · Flujo de trabajo: ya entró a tu kanban.
  notes.push("En tu Flujo de trabajo");
  save();
  animaToast("Proyecto creado · " + notes.join(" · "));
}
async function deleteRecord(kind,idx){
  const cfg=EDITORS[kind]; const a=me(); const arr=cfg.get(a); const item=arr[idx];
  /* Un proyecto no se borra: va a la papelera (migración 0140) y se restaura
     desde Proyectos → Mostrar → Eliminados. El 1 oct 2026 se perdió así el
     valor y los abonos de «BILIGAY». */
  const papelera=kind==="proyecto";
  if(!confirm(papelera?`¿Mover «${item&&item.t||"este proyecto"}» a la papelera?\n\nPodrás restaurarlo desde Proyectos → Mostrar → Eliminados.`:"¿Eliminar este elemento?")) return;
  try{
    if(papelera){
      const ahora=new Date().toISOString();
      if(a.live && item && item._id) await Cloud.updateRow("projects",item._id,{deleted_at:ahora});
      (a.projectsTrash||(a.projectsTrash=[])).unshift(Object.assign(item,{deleted:ahora}));
    }
    else if(a.live && item && item._id){ await Cloud.deleteRow(cfg.table,item._id); }
    arr.splice(idx,1);
    /* Borrar desde la ficha abierta: se vuelve a la lista. Antes el índice
       abierto seguía apuntando al mismo número y la ficha pasaba a mostrar,
       sin aviso, la unidad que venía después. */
    const openKey=kind==="proyecto"?"projOpen":kind==="cliente"?"vinOpen":null;
    if(openKey && state[openKey]!=null){
      if(state[openKey]===idx){ state[openKey]=null; if(_detailPushed){ _detailPushed=false; try{ history.back(); }catch(_){} } requestAnimationFrame(()=>scrollTopNow(_listScroll)); }
      else if(state[openKey]>idx) state[openKey]--;
    }
    save(); closeRecord(); renderAll();
    if(papelera) animaToast(`«${item.t}» quedó en la papelera de Proyectos.`);
  }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}
/* ---- Papelera de proyectos ---- */
async function restaurarProyecto(i){
  const a=me(), p=(a.projectsTrash||[])[i]; if(!p) return;
  try{
    if(a.live && p._id) await Cloud.updateRow("projects",p._id,{deleted_at:null});
    a.projectsTrash.splice(i,1); delete p.deleted; a.projects.unshift(p);
    if(!a.projectsTrash.length) state.projFilter="todos";     // papelera vacía: de vuelta a Proyectos
    save(); renderAll(); animaToast(`↺ «${p.t}» volvió a Proyectos.`);
  }catch(e){ alert("No se pudo restaurar: "+(e.message||e)); }
}
async function borrarProyectoParaSiempre(i){
  const a=me(), p=(a.projectsTrash||[])[i]; if(!p) return;
  if(!confirm(`¿Eliminar «${p.t}» para siempre?\n\nSe pierden su valor, abonos, etapas e historial. Esto no se puede deshacer.`)) return;
  try{
    if(a.live && p._id) await Cloud.deleteRow("projects",p._id);
    a.projectsTrash.splice(i,1); save(); renderView();
  }catch(e){ alert("No se pudo eliminar: "+(e.message||e)); }
}
function vPapeleraProyectos(a){
  const L=a.projectsTrash||[];
  const filas=L.map((p,i)=>`<div class="tk-row pap-row">
      <span class="proj-badge ${projStageClass(p.st)}">${esc(flowOf(p.st))}</span>
      <div class="grow"><b>${esc(p.t)}</b><small class="muted pl-meta">${esc(p.client||"Sin vínculo")}${p.budget?" · "+esc(money(p.budget)):""} · eliminado ${esc(p.deleted?"hace "+timeAgo(p.deleted):"")}</small></div>
      <button class="btn sm" data-projrestore="${i}">↺ Restaurar</button>
      <button class="btn ghost sm pd-del" data-projpurge="${i}" title="Eliminar para siempre">✕<span> Para siempre</span></button>
    </div>`).join("");
  return `<div class="grid"><div class="card s12 proj-head">
      <div class="ph-top"><div class="ph-title"><h2>Papelera</h2><span class="ph-count">${L.length} proyecto${L.length===1?"":"s"} eliminado${L.length===1?"":"s"}</span></div>
        <button class="btn ghost sm" data-projctxset="todos">← Volver a Proyectos</button></div>
      <p class="muted" style="font-size:13px;margin:10px 0 0">Lo que eliminas de Proyectos queda aquí con todos sus datos —valor, abonos, etapas— hasta que lo restaures o lo elimines para siempre.</p>
    </div>
    <div class="card s12 proj-list">${filas||`<p class="muted" style="margin:6px 0">La papelera está vacía.</p>`}</div></div>`;
}
/* ===========================================================
   EXPORTAR PDF — Dossier del Alma
   =========================================================== */
function exportPDF(){
  const a=me(), inc=sum(rootIncome(a)), exp=sum(a.finance.expense);
  document.getElementById("printArea").innerHTML=`
    <div class="p-head"><div class="brand"><span class="mark"><svg viewBox="0 0 100 100" fill="none"><path d="M50 7 89 91H72L61 66H39L28 91H11L50 7Z" stroke="#111" stroke-width="6.5" stroke-linejoin="round"/><circle cx="50" cy="49" r="5.5" fill="#111"/></svg></span>ANIMA TSC</div><small>Dossier de Alma · ${new Date().toLocaleDateString("es-CL")}</small></div>
    <h1 class="p-name">${esc(a.name)}</h1>
    <div class="p-sub">✦ ${(a.xp||0).toLocaleString("es-CL")} Esencia — ${esc(a.role||"")} · ${esc(a.country||"")}</div>
    <p>${esc(a.bio||"")}</p>
    <div class="p-tags">${(a.tags||[]).map(t=>`<span>${esc(t)}</span>`).join("")}</div>
    <h2>Trayectoria</h2>${a.trajectory.map(n=>`<p><b>${esc(n.y)} · ${esc(n.t)}</b> — ${esc(n.d)}</p>`).join("")||"<p>—</p>"}
    <h2>Proyectos</h2>${a.projects.map(p=>`<p><b>${esc(p.t)}</b> (${esc(p.st)}, ${p.pct}%) — ${esc(p.client)}</p>`).join("")||"<p>—</p>"}
    <h2>Portafolio</h2><p>${a.portfolio.map(p=>esc(p.t)+" ("+esc(p.k)+")").join(" · ")||"—"}</p>
    <h2>Raíz</h2><p>Abonos / pagos: ${money(inc)} · Egresos: ${money(exp)} · <b>Ganancia: ${money(inc-exp)}</b></p>
    <div class="p-foot">ANIMA TSC — Technology System Connection</div>`;
  window.print();
}


/* ===========================================================
   AUTH (Supabase)
   =========================================================== */
async function refreshAuth(){
  if(!Cloud.enabled){ updateAuthUI(null); return; }
  try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(e){}
  const s=await Cloud.session();
  isCreator = !!(s && s.user && (s.user.email||"").toLowerCase() === CREATOR_EMAIL);
  if(s){ const pend=localStorage.getItem("anima_pending_invite"); if(pend){ try{await Cloud.redeemInvite(pend);}catch(e){} localStorage.removeItem("anima_pending_invite"); }
    await loadMyAlma(); updateAuthUI(s);
  }else{
    // Sin sesión: ya no existe la "Invitada". El Alma vuelve al HOME principal
    // (elige ALMA · CLAN · SANTUARIO / Entrar · Crear).
    location.replace("home.html");
  }
}
/* Recargar (tirar hacia abajo, F5 o el botón del navegador) vuelve a la misma
   pantalla: al salir se anota en sessionStorage —vive solo en esta pestaña y no
   sobrevive a cerrar la app— y loadMyAlma la retoma en vez de ir a Mi Alma.
   Los permisos de la vista los sigue revisando renderView. */
const RESUME_KEY="anima_resume";
function guardarPantalla(){
  try{ sessionStorage.setItem(RESUME_KEY, JSON.stringify({ view:state.view, almaTab:state.almaTab, projOpen:state.projOpen, vinOpen:state.vinOpen,
    leadOpen:state.leadOpen, y:pantallaY(), at:Date.now() })); }catch(e){}
}
window.addEventListener("pagehide", guardarPantalla);
function retomarPantalla(){
  let r=null; try{ r=JSON.parse(sessionStorage.getItem(RESUME_KEY)||"null"); sessionStorage.removeItem(RESUME_KEY); }catch(e){}
  if(!r || !r.view || r.view==="mialma" && !r.almaTab || Date.now()-(r.at||0)>30*60000) return null;
  state.view=r.view; if(r.almaTab) state.almaTab=r.almaTab;
  if(r.view==="cotizador") state.cotMode="galeria";
  if(r.view==="centro" && r.leadOpen) state.leadOpen=r.leadOpen;
  return ()=>{
    const a=me();
    if(r.projOpen!=null && a.projects && a.projects[r.projOpen]) openDetail("proj", r.projOpen);
    else if(r.vinOpen!=null && a.clients && a.clients[r.vinOpen]) openDetail("vin", r.vinOpen);
    requestAnimationFrame(()=>requestAnimationFrame(()=>scrollTopNow(r.y||0)));
  };
}
async function loadMyAlma(){
  const row=await Cloud.myAlma(); if(!row) return;
  /* El rito del Despertar ya no existe (la cuenta se crea en /app/). Un Alma
     que aún no lo tenía marcado se marca aquí, sin pantallas de por medio. */
  if(row.awakening_completed === false){ try{ await Cloud.completeAwakening(); }catch(e){} }
  const mods=await Cloud.loadModules(row.id); const a=dbAlmaToState(row,mods);
  try{ a.clients=(await Cloud.clients(row.id)).map(c=>({_id:c.id,name:c.name,email:c.email,phone:c.phone,notes:c.notes,kind:((c.kind||"cliente").toLowerCase()==="colaborador"?"Colaborador":"Cliente"),role:c.role||"",created:c.created_at})); }catch(e){ a.clients=[]; }
  try{ state.cloudQuotes=await Cloud.quotes(row.id); }catch(e){ state.cloudQuotes=[]; }
  try{ const p=await Cloud.getPrefs(row.id); if(p) localStorage.setItem("anima_cfg_"+row.id, JSON.stringify(p)); }catch(e){}
  state.almas=[a];   // tu Alma viva, limpia (las de muestra no se mezclan)
  state.currentId=a.id; state.view="hoy";
  const volver=retomarPantalla();   // recargar deja en la misma pantalla, no en Mi Alma
  renderAll();
  if(volver) volver();
  // Venir tocando una notificación: el aviso puede abrir un pedido de la tienda,
  // que vive en los paneles de negocio, así que se espera a que estén.
  if(typeof avDeepLink==="function"){ if(/[?&]ir=/.test(location.search)) cargarNegocio().then(avDeepLink); }
  if(typeof avCargar==="function") avCargar();          // estado de los avisos en este dispositivo
  // Experiencia: carga montos y otorga Esencia de bienvenida + ingreso diario.
  await loadRewardConfig();
  rewardOnce("crear_alma",100,"Naciste en ANIMA");        // servidor: 1 sola vez por Alma
  rewardDaily("ingreso_diario",30,"Primer ingreso del día");
  // Sistema de logs (Alpha 2026): registra el inicio de sesión una vez por sesión.
  try{ if(!sessionStorage.getItem("anima_logged_login")){ Cloud.log("login"); sessionStorage.setItem("anima_logged_login","1"); } }catch(e){}
  // Insignia Persistencia: 30 días habitando ANIMA (best-effort).
  try{ Cloud.claimTimeBadges().then(g=>{ if(g) state.cloudBadges=null; }); }catch(e){}
  // Puente con el camino ceremonial (Esencia + Afinidad del rito de entrada)
  if(window.AnimaState){ try{
    const st=AnimaState.get(); if(a.name) st.name=a.name; if(a.affinity) st.affinity=a.affinity; AnimaState.save(st);
    AnimaState.syncCloud(row);   // sube/reconciliar Esencia y Afinidad (best-effort)
  }catch(e){} }
  applyHashView();               // entrada directa a Clan/Santuario desde el Home
  ensureLocation(a);             // sincroniza la ubicación del Alma (automática)
  loadFollows();                 // mis vínculos y Constelaciones (mutuos)
  loadWhispers();                // susurros (notificaciones) del Alma
  if(typeof loadLeads==="function") loadLeads();   // Centro de clientes: contador + solicitudes en directo
  maybeAutoTour();               // tutorial único por Alma (solo la primera vez)
}
/* ===========================================================
   UBICACIÓN AUTOMÁTICA DEL ALMA
   Cada Alma aparece en el Mundo según su ubicación. Si todavía no
   tiene país, lo detectamos una vez (por IP, en el navegador del Alma)
   y lo guardamos. Es editable en Identidad y se puede ocultar en la
   Vista pública. Best-effort: si la red lo bloquea, no pasa nada.
   =========================================================== */
async function ensureLocation(a){
  if(!a || !a.live || !a.almaId) return;
  if(a.country && String(a.country).trim()) return;
  if(localStorage.getItem("anima_geo_"+a.almaId)) return;   // ya intentado
  try{
    let country="", city="";
    try{ const r=await fetch("https://ipapi.co/json/"); if(r.ok){ const j=await r.json(); country=j.country_name||""; city=j.city||""; } }catch(_){}
    if(!country){ try{ const r2=await fetch("https://ipwho.is/"); if(r2.ok){ const j2=await r2.json(); if(j2 && j2.success!==false){ country=j2.country||""; city=j2.city||""; } } }catch(_){}}
    localStorage.setItem("anima_geo_"+a.almaId,"1");
    if(country){
      const patch={ country }; if(city && !a.city) patch.city=city;
      try{ await Cloud.updateAlma(a.almaId, patch); }catch(_){}
      Object.assign(a, patch);
      // Registrar en el Mundo el país que ingresa (visible en los Ecos, sin
      // afectar el conteo de Almas). Una sola vez, al detectar la ubicación.
      try{ const nick=(a.name||"Alma").split(" ")[0]; await Cloud.emitEcho("senal","➶ "+nick+" se suma desde "+countryLabel(country)); }catch(_){}
      try{ state.cloudAlmas=await Cloud.allAlmas(); }catch(_){}
      renderAll();
    }
  }catch(e){}
}
function updateAuthUI(session){
  const btn=document.getElementById("authBtn"); if(!btn) return;
  if(session){ const a=state.almas.find(x=>x.live); btn.textContent=a?("● "+a.name.split(" ")[0]):"● Mi cuenta"; btn.dataset.in="1"; }
  else { btn.textContent=Cloud.enabled?"Entrar":"Modo local"; btn.dataset.in=""; }
}
function openAuth(){ if(!Cloud.enabled){ alert("Conexión a la nube no disponible. ANIMA funciona en modo Fundadores local."); return; }
  document.getElementById("authModal").classList.add("open"); document.getElementById("authMsg").textContent=""; }
function closeAuth(){ document.getElementById("authModal").classList.remove("open"); }

/* ---------- Menú del Alma (cabecera, junto a LUMBRE) ---------- */
/* El menú de la cuenta.
   ---------------------------------------------------------------------------
   Se abre pinchando tu nombre y es EL MISMO que el de COMPANY —mismo orden,
   mismas cinco cosas al fondo: idioma, ayuda, mejorar plan, instalar y salir—.
   Que coincidan no es capricho: quien usa las dos plataformas no tiene por qué
   aprender dos veces dónde se cierra la sesión.

   Lo de arriba sí cambia, porque cambia el lugar: aquí se entra a tu Alma, a
   tu Clan y a tu Santuario; allá, al espacio de la empresa. */
const IDIOMAS_ANIMA = [
  { codigo:"es", nombre:"Español", listo:true },
  { codigo:"en", nombre:"English", listo:false }
];

function renderAlmaMenu(){
  const pop=document.getElementById("almaPop"); if(!pop) return;
  const a=me();
  const perfil=state.perfil||null;
  const nombre=(perfil&&perfil.full_name)||a.name||"Mi cuenta";
  const correo=(perfil&&perfil.email)||a.email||"";
  const idioma=IDIOMAS_ANIMA.find(i=>i.codigo===((perfil&&perfil.locale)||"es"))||IDIOMAS_ANIMA[0];

  const items=[];
  items.push(`<div class="apop-head"><b>${esc(nombre)}</b>${correo?`<span>${esc(correo)}</span>`:""}</div>`);
  items.push(`<div class="apop-sep"></div>`);

  /* Dónde entro */
  items.push(`<button class="apop-item" data-almago="mialma">✦ Mi Alma</button>`);
  items.push(`<button class="apop-item" data-almago="portafolio">▦ Portafolio</button>`);
  if(planAllows("clanpanel")) items.push(`<button class="apop-item" data-almago="clanpanel">❂ Mi Clan</button>`);
  if(planAllows("santuario")) items.push(`<button class="apop-item" data-almago="santuario">🜁 Santuario</button>`);
  items.push(`<button class="apop-item" data-almago="miplan">❖ Mi plan</button>`);
  items.push(`<a class="apop-item" href="planes.html" target="_blank" rel="noreferrer">↑ Mejorar plan</a>`);
  /* Moverse a COMPANY sin cerrar sesión. Solo si de verdad hay a dónde ir:
     ofrecerle cambiar de plataforma a quien solo tiene una es ruido. */
  if((state.lineas||[]).length > 1) items.push(`<a class="apop-item" href="app/">⇄ Cambiar de plataforma</a>`);
  items.push(`<div class="apop-sep"></div>`);

  /* Ajustes de la cuenta — los mismos cinco que en COMPANY */
  items.push(`<button class="apop-item" id="almaIdioma">🌐 Idioma<span class="apop-pista">${esc(idioma.nombre)}</span></button>`);
  if(state.menuIdioma){
    items.push(IDIOMAS_ANIMA.map(i=>
      `<button class="apop-sub${i.codigo===idioma.codigo?" on":""}" data-idioma="${i.codigo}"${i.listo?"":" disabled"}>`+
      `${i.nombre}${i.listo?"":" · aún no traducido"}${i.codigo===idioma.codigo?" ✓":""}</button>`).join(""));
  }
  items.push(`<button class="apop-item" id="almaAyuda">✉ Obtener ayuda</button>`);
  items.push(`<button class="apop-item" id="almaInstall">⤓ Instalar aplicación</button>`);
  items.push(`<div class="apop-sep"></div>`);

  /* En móvil el menú lateral está oculto: sus acciones secundarias viven aquí
     para mantener la app limpia sin perder el acceso. */
  if(window.innerWidth<=960){
    items.push(`<button class="apop-item" id="almaTour">✦ Ver tutorial</button>`);
    if(isCreator && !state.viewAs){
      items.push(`<button class="apop-item" data-almago="consola">⬡ Consola</button>`);
      items.push(`<button class="apop-item" data-almago="config">⚙ Personalizar</button>`);
    }
    items.push(`<div class="apop-sep"></div>`);
  }

  items.push(`<a class="apop-item" href="home.html">⌂ Volver al HOME</a>`);
  if(a.live) items.push(`<button class="apop-item" id="almaPass">🔑 Cambiar contraseña</button>`);
  items.push(`<button class="apop-item" id="almaSwitch">⤿ Cambiar de Alma</button>`);
  items.push(`<button class="apop-item danger" id="almaLogout">⏻ Cerrar sesión</button>`);
  pop.innerHTML=items.join("");
}

/* El perfil y las puertas se piden una vez, al abrir el menú por primera vez. */
async function loadPerfil(){
  if(!Cloud.enabled || state.perfil) return;
  try{
    const [perfil, lineas] = await Promise.all([Cloud.perfil(), Cloud.lineas()]);
    state.perfil = perfil;
    /* Una respuesta vacía no borra lo que ya se sabía. */
    if((lineas||[]).length) state.lineas = lineas;
    renderAlmaMenu();
  }catch(e){}
}

async function elegirIdiomaAlma(codigo){
  state.perfil = Object.assign({}, state.perfil||{}, { locale:codigo });
  state.menuIdioma = false;
  renderAlmaMenu();
  try{ await Cloud.fijarIdioma(codigo); }catch(e){}
}

function toggleAlmaMenu(){ const pop=document.getElementById("almaPop"); if(!pop) return;
  if(pop.classList.contains("open")){ pop.classList.remove("open"); return; }
  state.menuIdioma=false; renderAlmaMenu(); loadPerfil(); pop.classList.add("open"); }
function closeAlmaMenu(){ const pop=document.getElementById("almaPop"); if(pop) pop.classList.remove("open"); }

/* ===========================================================
   SUSURROS — notificaciones del Alma (lo importante, nada de ruido)
   Panel junto al nombre (arriba a la derecha): vínculos, Chispas y señales.
   =========================================================== */
const WHISPER_ICON={ vinculo:"✦", constelacion:"❂", chispa:"✦", senal:"✉" };
function whisperUnread(){ return (state.whispers||[]).filter(w=>!w.read).length; }
function renderWhisperBell(){
  const wrap=document.getElementById("whisperWrap"); if(!wrap) return;
  const live=!!me().live; wrap.hidden=!live; if(!live){ closeWhisperPanel(); return; }
  const ico=wrap.querySelector(".wb-ico"); if(ico && !ico.innerHTML) ico.innerHTML=ANIMA_ICON("susurro","✦");
  const dot=document.getElementById("whisperDot"); const n=whisperUnread();
  if(dot){ if(n>0){ dot.hidden=false; dot.textContent=n>9?"9+":String(n); } else dot.hidden=true; }
}
async function loadWhispers(){
  if(!Cloud.enabled || !me().live){ state.whispers=[]; renderWhisperBell(); return; }
  try{ state.whispers=await Cloud.myWhispers(); }catch(e){ state.whispers=state.whispers||[]; }
  renderWhisperBell(); ensureWhisperRealtime();
}
function ensureWhisperRealtime(){
  if(window.__whisperSub) return;
  window.__whisperSub=Cloud.subscribeWhispers(function(w){
    if(!w || !me().live || w.recipient_alma_id!==me().almaId) return;   // solo los míos
    const cur=state.whispers||[]; if(cur.some(x=>x.id===w.id)) return;
    state.whispers=[w,...cur].slice(0,40); renderWhisperBell();
    const pop=document.getElementById("whisperPop"); if(pop && pop.classList.contains("open")) renderWhisperPanel();
    toast("✦ Un nuevo susurro");
  });
}
function renderWhisperPanel(){
  const pop=document.getElementById("whisperPop"); if(!pop) return;
  const list=state.whispers||[];
  const body=list.length
    ? list.map(w=>{ const au=authorOf(w.actor_alma_id); const ico=WHISPER_ICON[w.kind]||"✦";
        const act = (w.kind==="chispa" && w.post_id) ? `data-wpost="${w.post_id}"` : (w.actor_alma_id?`data-wpub="${w.actor_alma_id}"`:"");
        return `<button class="whisper-item ${w.read?'':'unread'}" ${act}>${cAvatar(au,"sm")}
          <div class="grow"><div class="wi-text">${esc(w.text||(au.name+" te susurró"))}</div><small class="muted">${esc(timeAgo(w.created_at))}</small></div>
          <span class="wi-ico">${ico}</span></button>`;
      }).join("")
    : `<div class="whisper-empty">Aún no hay susurros. Cuando alguien se vincule, te dé una Chispa o te envíe una señal, aparecerá aquí.</div>`;
  pop.innerHTML=`<div class="whisper-head"><b>Susurros</b></div><div class="whisper-list">${body}</div>`;
}
function toggleWhisperPanel(){
  const pop=document.getElementById("whisperPop"); if(!pop) return;
  if(pop.classList.contains("open")){ pop.classList.remove("open"); return; }
  closeAlmaMenu(); renderWhisperPanel(); pop.classList.add("open");
  if(whisperUnread()>0){ (state.whispers||[]).forEach(w=>w.read=true); renderWhisperBell(); Cloud.markWhispersRead(); }
}
function closeWhisperPanel(){ const pop=document.getElementById("whisperPop"); if(pop) pop.classList.remove("open"); }
/* Enviar una señal (mensaje privado de Alma a Alma) desde la tarjeta pública. */
async function sendSignalTo(id){
  const el=document.getElementById("signalText"), msg=document.getElementById("signalMsg");
  const text=((el&&el.value)||"").trim(); if(!text){ if(msg) msg.textContent="Escribe un mensaje."; return; }
  if(msg) msg.textContent="Enviando…";
  try{ await Cloud.sendSignal(id, text); if(el) el.value=""; if(msg) msg.textContent="✦ Señal enviada."; }
  catch(e){ if(msg) msg.textContent="No se pudo enviar: "+(e.message||e); }
}

/* ---------- Entrada directa a una vista desde el Home (#go=vista) ---------- */
function applyHashView(){
  const m=(location.hash||"").match(/go=([a-z_]+)/i); if(!m) return;
  const v=m[1]; history.replaceState(null,"",location.pathname+location.search);
  if(planAllows(v)) go(v);
}


/* ---------- Tirar para refrescar (móvil) ----------
   Recargar la página entera solo cuando el gesto lo pide de verdad. Antes
   bastaba con arrastrar 70 px hacia abajo con la página arriba, y eso pasaba
   sin querer: al subir con un golpe de dedo hasta el inicio, al bajar dentro
   de una ficha o del menú lateral (la página detrás sigue arriba), al mover
   el mapa o al deslizar de lado con el dedo un poco torcido. Ahora tiene que
   empezar con la página quieta arriba, fuera de cualquier ventana o zona que
   se desplace sola, ir derecho hacia abajo, recorrer más y durar lo que dura
   un tirón a propósito (no un golpe rápido). */
function setupPullToRefresh(){
  if(document.querySelector(".ptr")) return;
  const ind=document.createElement("div"); ind.className="ptr";
  ind.innerHTML='<div style="display:grid;place-items:center"><span class="ring"></span><span class="lbl">Tira para actualizar</span></div>';
  document.body.appendChild(ind); const lbl=ind.querySelector(".lbl");
  const TRIG=130, LENTO=280, QUIETO=300;      // px de dedo, ms de gesto, ms de página quieta
  let x0=0,y0=0,t0=0,pulling=false,listo=false,ultimoScroll=0;
  window.addEventListener("scroll",()=>{ ultimoScroll=Date.now(); },{passive:true,capture:true});   // capture: en el móvil se desplaza #view
  const arriba=()=>pantallaY()<=0;
  const ventanaAbierta=()=>document.querySelector('[id$="Modal"].open, #drawer.open, #side.open, #tour.open, .alma-pop.open, .whisper-pop.open, .auth-modal.open, .ld-drawer, .tw-drawer')!=null;
  const zonaPropia=el=>{
    for(let n=el; n && n.id!=="view" && n!==document.body && n!==document.documentElement; n=n.parentElement){
      if(n.matches && n.matches('input,textarea,select,[contenteditable="true"],[data-noptr],.leaflet-container,canvas,iframe,video')) return true;
      if(n.scrollHeight>n.clientHeight+2){ const oy=getComputedStyle(n).overflowY; if(oy==="auto"||oy==="scroll") return true; }
    }
    return false;
  };
  const soltar=()=>{ pulling=false; listo=false; ind.style.height="0px"; if(lbl) lbl.textContent="Tira para actualizar"; };
  window.addEventListener("touchstart",e=>{
    pulling=false; listo=false;
    if(e.touches.length!==1 || !arriba() || Date.now()-ultimoScroll<QUIETO || ventanaAbierta() || zonaPropia(e.target)) return;
    x0=e.touches[0].clientX; y0=e.touches[0].clientY; t0=Date.now(); pulling=true;
  },{passive:true});
  window.addEventListener("touchmove",e=>{
    if(!pulling) return;
    if(e.touches.length!==1 || !arriba()){ soltar(); return; }
    const dx=e.touches[0].clientX-x0, dy=e.touches[0].clientY-y0;
    if(Math.abs(dx)>24 && Math.abs(dx)>dy*0.6){ soltar(); return; }   // de lado: es otro gesto
    if(dy<=0){ ind.style.height="0px"; listo=false; return; }
    const h=Math.min(90,dy*0.5); ind.style.height=h+"px";
    listo = dy>=TRIG && Date.now()-t0>=LENTO;
    if(lbl) lbl.textContent=listo?"Suelta para actualizar":"Tira para actualizar";
  },{passive:true});
  const fin=()=>{
    if(!pulling) return; const ok=listo; pulling=false; listo=false;
    if(ok && !ventanaAbierta()){ ind.classList.add("spin"); ind.style.height="52px"; if(lbl) lbl.textContent="Actualizando…";
      guardarPantalla(); setTimeout(()=>location.reload(),450); }
    else soltar();
  };
  window.addEventListener("touchend",fin,{passive:true});
  window.addEventListener("touchcancel",soltar,{passive:true});
}

/* ---------- Deslizar para navegar entre moradas (móvil) ----------
   Igual orden que la barra inferior: Mi Alma · Taller · Mundo (+ Clan/Santuario
   si el plan da acceso). La ventana sigue el dedo y, al soltar, completa el
   cambio con una transición suave (tipo Instagram) o vuelve a su sitio. Solo
   navega entre las moradas del menú inferior; en los bordes rebota y NUNCA
   sale al HOME. */
function swipeTargetView(dir){
  const list=BOTNAV.slice(), cur=list.indexOf(sectionOfView(state.view));
  const ni=(cur<0?0:cur)+dir;
  if(ni<0||ni>=list.length) return null;   // borde: no hay sección → rebota
  return sectionDefault(list[ni]);
}
function setupSwipeNav(){
  const view=()=>document.getElementById("view");
  const overlayOpen=()=>document.querySelector('[id$="Modal"].open, #drawer.open, #side.open, #tour.open, .alma-pop.open, .whisper-pop.open, .auth-modal.open, .bq-modal.open, .ld-drawer, .dsh-map-card.is-full')!=null;
  const EASE="transform .3s cubic-bezier(.33,0,.2,1)";
  let x0=0,y0=0,dx=0,axis=null,active=false,animating=false;
  const setX=px=>{ const v=view(); if(v) v.style.transform = px ? "translateX("+px+"px)" : ""; };
  const reset=()=>{ const v=view(); if(v){ v.style.transition=""; v.style.transform=""; } };

  /* Deslizamiento de dos paneles: el contenido saliente (un clon-fantasma) y el
     entrante se mueven juntos en un solo gesto continuo, como una app nativa. */
  function commitSlide(target, dir, startDx){
    const v=view(); if(!v){ animating=false; return; }
    animating=true;
    const w=window.innerWidth;
    v.style.transition="none"; v.style.transform="none";
    const base=v.getBoundingClientRect();
    const ghost=v.cloneNode(true); ghost.removeAttribute("id");
    const gs=ghost.style;
    gs.position="fixed"; gs.left=base.left+"px"; gs.top=base.top+"px";
    gs.width=base.width+"px"; gs.height=base.height+"px";
    gs.margin="0"; gs.overflow="hidden"; gs.zIndex="15"; gs.pointerEvents="none";
    gs.transition="none"; gs.transform="translateX("+startDx+"px)";
    document.body.appendChild(ghost); ghost.scrollTop=v.scrollTop;   // el clon nace arriba: se deja donde ibas
    go(target);                                  // el view real pasa a la nueva morada
    const inFrom = dir>0 ? w : -w, outTo = dir>0 ? -w : w;
    v.style.transition="none"; v.style.transform="translateX("+inFrom+"px)";
    void v.offsetWidth;                          // fuerza reflow antes de animar
    requestAnimationFrame(()=>{
      ghost.style.transition=EASE; v.style.transition=EASE;
      ghost.style.transform="translateX("+outTo+"px)";
      v.style.transform="translateX(0)";
    });
    setTimeout(()=>{ ghost.remove(); reset(); animating=false; }, 340);
  }

  /* Un gesto que empieza sobre algo que se desliza de lado (pestañas, kanban,
     filtros, un control deslizante, un campo) le pertenece a eso, no al cambio
     de morada: antes, mover el kanban o la fila de pestañas te sacaba del Taller. */
  const ownsSwipe=el=>{
    for(let n=el; n && n!==document.body; n=n.parentElement){
      if(n.matches && n.matches('input,textarea,select,[contenteditable="true"],[data-noswipe]')) return true;
      if(n.scrollWidth>n.clientWidth+2){ const ox=getComputedStyle(n).overflowX; if(ox==="auto"||ox==="scroll") return true; }
    }
    return false;
  };
  window.addEventListener("touchstart",e=>{
    /* Dentro de un proyecto o vínculo, y siempre en el borde izquierdo, deslizar
       es el "atrás" del teléfono: no cambia de sección. */
    if(animating || window.innerWidth>960 || e.touches.length!==1 || overlayOpen() || ownsSwipe(e.target)
       || state.projOpen!=null || state.vinOpen!=null || e.touches[0].clientX<24){ active=false; return; }
    x0=e.touches[0].clientX; y0=e.touches[0].clientY; dx=0; axis=null; active=true;
    const v=view(); if(v) v.style.transition="none";
  },{passive:true});

  window.addEventListener("touchmove",e=>{
    if(!active) return;
    const t=e.touches[0], mx=t.clientX-x0, my=t.clientY-y0;
    if(axis===null){
      if(Math.abs(mx)<14 && Math.abs(my)<14) return;        // aún sin decidir el eje
      axis = Math.abs(mx) > Math.abs(my)*1.8 ? "x" : "y";   // de lado de verdad, no un scroll torcido
    }
    if(axis!=="x"){ active=false; reset(); return; }         // vertical → deja scroll / refresco
    e.preventDefault();                                      // bloquea el "atrás" del navegador
    dx = mx;
    if(!swipeTargetView(dx<0?1:-1)) dx = mx*0.32;            // resistencia elástica en el borde
    setX(dx);
  },{passive:false});

  window.addEventListener("touchend",()=>{
    if(!active) return; active=false;
    if(axis!=="x") return;
    const w=Math.min(window.innerWidth,560), target=swipeTargetView(dx<0?1:-1);
    if(target && Math.abs(dx) > w*0.22){
      commitSlide(target, dx<0?1:-1, dx);
    } else {
      const v=view(); if(v){ v.style.transition=EASE; v.style.transform="translateX(0)"; setTimeout(reset,300); }
    }
  },{passive:true});
}
async function doAuth(mode){
  const g=id=>document.getElementById(id).value, email=g("authEmail").trim(), pass=g("authPass"),
    code=(g("authCode")||"").trim().toUpperCase(), msg=document.getElementById("authMsg");
  const remember=document.getElementById("authRemember"); try{ localStorage.setItem("anima_remember",(remember&&!remember.checked)?"0":"1"); sessionStorage.setItem("anima_tab","1"); }catch(e){}
  if(!email||!pass){ msg.textContent="Ingresa correo y contraseña."; return; }
  msg.textContent="…";
  try{
    if(mode==="up"){
      if(!code){ msg.textContent="Necesitas un Código del Origen (beta cerrada)."; return; }
      if(!await Cloud.checkInvite(code)){ msg.textContent="Código inválido o ya usado."; return; }
      localStorage.setItem("anima_pending_invite",code);
      // El nombre del Alma se elige después, dentro de ANIMA (parte del correo por ahora).
      const {data,error}=await Cloud.signUp(email,pass,email.split("@")[0]); if(error) throw error;
      if(!data.session){ msg.textContent="Alma creada. Revisa tu correo para confirmar y vuelve a entrar."; return; }
    }else{ const {error}=await Cloud.signIn(email,pass); if(error) throw error; }
    closeAuth(); await refreshAuth();
  }catch(e){ msg.textContent=e.message||"No se pudo completar."; }
}
/* Cambiar contraseña (sesión iniciada) — usa updateUser. */
function openChangePass(){
  if(!me().live){ alert("Entra a tu Alma para cambiar la contraseña."); return; }
  const m=document.getElementById("cpModal"); if(!m) return;
  document.getElementById("cpMsg").textContent="";
  document.getElementById("cpP1").value=""; document.getElementById("cpP2").value="";
  m.classList.add("open");
}
function closeChangePass(){ const m=document.getElementById("cpModal"); if(m) m.classList.remove("open"); }
async function doChangePass(){
  const msg=document.getElementById("cpMsg");
  const p1=document.getElementById("cpP1").value, p2=document.getElementById("cpP2").value;
  if(p1.length<6){ msg.textContent="La contraseña debe tener al menos 6 caracteres."; return; }
  if(p1!==p2){ msg.textContent="Las contraseñas no coinciden."; return; }
  msg.textContent="Guardando…";
  try{
    const { error }=await Cloud.updatePassword(p1); if(error) throw error;
    try{ Cloud.log("cambio_contrasena"); Cloud.logTimeline("seguridad","Cambiaste tu contraseña"); }catch(e){}
    msg.textContent="✦ Contraseña actualizada.";
    setTimeout(closeChangePass, 900);
  }catch(e){ msg.textContent=e.message||"No se pudo cambiar la contraseña."; }
}

/* Recuperar contraseña desde el modal: usa el correo escrito (si lo hay)
   y envía el enlace; si no, lleva a la página de recuperación. */
async function doForgot(){
  const msg=document.getElementById("authMsg");
  const email=(document.getElementById("authEmail").value||"").trim();
  if(!email){ location.href="recuperar.html"; return; }
  if(!Cloud.enabled){ msg.textContent="No hay conexión con la nube."; return; }
  msg.textContent="Enviando enlace de recuperación…";
  try{
    const redirect=location.origin + location.pathname.replace(/[^/]*$/, "") + "recuperar.html";
    const { error }=await Cloud.resetPassword(email, redirect); if(error) throw error;
    msg.textContent="✦ Te enviamos un enlace para crear una contraseña nueva. Revisa tu correo.";
  }catch(e){ msg.textContent=e.message||"No se pudo enviar el enlace."; }
}
/* Cerrar sesión → vuelve al Home de ANIMA (la página principal por defecto). */
async function logout(){ if(!confirm("¿Cerrar sesión de tu Alma?"))return; try{await Cloud.log("logout");}catch(e){} try{await Cloud.signOut();}catch(e){} try{sessionStorage.removeItem("anima_logged_login");}catch(e){} try{localStorage.removeItem("anima_awakened");}catch(e){} location.href="home.html"; }
/* Cambiar de Alma → cierra sesión y abre el acceso para entrar con otra. */
async function switchAlmaSession(){ try{sessionStorage.removeItem("anima_logged_login");}catch(e){} try{await Cloud.signOut();}catch(e){}
  isCreator=false; state.viewAs=null; location.href="home.html"; }

function closeEdit(){ document.getElementById("editModal").classList.remove("open"); }
async function saveEdit(){ const a=me(); const g=id=>document.getElementById(id).value.trim();
  const patch={name:g("edName"),role:g("edRole"),city:g("edCity"),country:g("edCountry"),bio:g("edBio"),tags:g("edTags").split(",").map(s=>s.trim()).filter(Boolean)};
  try{ await Cloud.updateAlma(a.almaId,patch); Object.assign(a,patch); closeEdit(); renderAll(); updateAuthUI(await Cloud.session()); }
  catch(e){ alert("No se pudo guardar: "+(e.message||e)); } }

/* --- Visitar otra Alma: solo sus ventanas públicas ---
   Resumen general (ubicación, oficio, desde cuándo) + portafolio +
   trayectoria, respetando lo que cada Alma decidió hacer público en su
   Vista pública. La Raíz, agenda, memorias y vínculos NUNCA se muestran. */
async function openPublic(id){
  const row=(state.cloudAlmas||[]).find(x=>x.id===id); if(!row) return;
  const vis=row.visibility||{}; const show=k=>vis[k]!==false;
  const av=row.avatar_url?`background-image:url('${esc(row.avatar_url)}');background-size:cover;background-position:center`:`background:linear-gradient(145deg,${row.color},${shade(row.color,-22)})`;
  const loc=show("location")?(row.territory||(row.city&&row.country?row.city+", "+row.country:(row.country||row.city||""))):"";
  const since=row.created_at?new Date(row.created_at).toLocaleDateString("es-CL",{month:"long",year:"numeric"}):"";
  const meLive=me().live && me().almaId, isMe=meLive && id===me().almaId;
  const following=state.following && state.following.has(id);
  const followsMe=state.followers && state.followers.has(id);
  const mutual=following && followsMe;
  const summary=`<div class="pub-summary">
      ${loc?`<span class="chip">📍 ${esc(loc)}</span>`:""}
      ${row.sparks?`<span class="chip">✦ ${row.sparks} Chispas</span>`:""}
      ${mutual?`<span class="chip" style="border-color:rgba(208,170,99,.5);color:var(--gold-deep,#7b5920)">✦ Constelación</span>`:(followsMe?`<span class="chip">Te vincula</span>`:"")}
      ${since?`<span class="chip">Alma desde ${esc(since)}</span>`:""}
    </div>`;
  const followBtn = (meLive && !isMe)
    ? `<button class="btn ${following?'secondary':''} sm" data-follow="${id}" style="margin-right:8px">${following?'✓ Vinculada':'✦ Vincular'}</button>`
    : "";
  document.getElementById("publicModal").classList.add("open");
  document.getElementById("pubBody").innerHTML=`<div style="text-align:center">
      <span class="avatar lg" style="margin:0 auto 10px;${av}">${row.avatar_url?"":initials(row.name)}</span>
      <h2 style="margin:0;letter-spacing:-.04em">${esc(row.name)}</h2><div class="muted">${esc([row.discipline||row.role,row.specialty].filter(Boolean).join(" · "))}${loc?" · "+esc(loc):""}</div>
      ${summary}
      ${mutual?`<p class="muted" style="font-size:12px;margin:8px 0 0">✦ Tú y ${esc((row.name||"").split(" ")[0])} forman una Constelación.</p>`:""}
      <div style="margin-top:12px">${followBtn}<a class="btn sm" href="portfolio.html?alma=${id}" target="_blank" rel="noopener">Ver portafolio →</a></div></div>
    ${show("bio")&&row.bio?`<p style="margin-top:14px">${esc(row.bio||"")}</p>`:""}${show("tags")?`<div>${(row.tags||[]).map(t=>`<span class="chip">${esc(t)}</span>`).join("")}</div>`:""}
    ${(meLive && !isMe)?`<details class="signal-box"><summary>✉ Enviar una señal</summary>
      <div class="signal-form"><textarea id="signalText" rows="2" placeholder="Un mensaje privado para ${esc((row.name||"").split(" ")[0])}…"></textarea>
      <div style="display:flex;align-items:center;gap:10px"><button class="btn sm" data-signal="${id}">Enviar señal</button><span id="signalMsg" class="muted" style="font-size:12px"></span></div></div></details>`:""}
    <div id="pubExtra" class="muted" style="font-size:12.5px;margin-top:12px">Cargando…</div>`;
  try{ const m=Cloud.publicProfileModules ? await Cloud.publicProfileModules(id) : await Cloud.loadModules(id);
    const tj=show("trajectory")?(m.trajectory||[]).map(x=>`<div class="node"><div class="yr">${esc(x.year)}</div><b>${esc(x.title)}</b><p class="muted" style="margin:2px 0 0">${esc(x.detail||"")}</p></div>`).join(""):"";
    const pf=show("portfolio")?(m.portfolio||[]).map(x=>`<span class="chip">${esc(x.title)} · ${esc(x.kind)}</span>`).join(""):"";
    document.getElementById("pubExtra").innerHTML=(tj?`<h3 style="font-size:15px;margin:8px 0 4px">Trayectoria</h3><div class="tl">${tj}</div>`:"")+(pf?`<h3 style="font-size:15px;margin:14px 0 6px">Portafolio</h3><div>${pf}</div>`:"")||"Esta Alma aún no ha hecho público su portafolio.";
  }catch(e){ document.getElementById("pubExtra").textContent=""; }
}
function closePublic(){ document.getElementById("publicModal").classList.remove("open"); }

/* --- Feedback --- */
let _fbRating=0;
function openFeedback(){ if(!Cloud.enabled||!me().live){ alert("Entra a tu Alma para enviar feedback."); return; }
  _fbRating=0; document.getElementById("fbMsg").value=""; document.getElementById("fbStatus").textContent=""; renderStars();
  document.getElementById("feedbackModal").classList.add("open"); }
function closeFeedback(){ document.getElementById("feedbackModal").classList.remove("open"); }
function renderStars(){ document.getElementById("fbStars").innerHTML=[1,2,3,4,5].map(n=>`<span data-star="${n}" style="cursor:pointer;font-size:26px;color:${n<=_fbRating?'#d0aa63':'#ccc'}">★</span>`).join(""); }
async function sendFeedback(){ const message=document.getElementById("fbMsg").value.trim(), st=document.getElementById("fbStatus");
  if(!message&&!_fbRating){ st.textContent="Escribe algo o deja una estrella."; return; } st.textContent="Enviando…";
  try{ await Cloud.sendFeedback({rating:_fbRating||null,message,context:state.view,almaName:me().name}); st.textContent="¡Gracias! Tu voz construye ANIMA. 🜂"; setTimeout(closeFeedback,1100); }
  catch(e){ st.textContent="No se pudo enviar: "+(e.message||e); } }

/* ===========================================================
   RENDER + EVENTOS
   =========================================================== */
function renderAll(){ try{ setAnimaCurrency(getCfg(me()).currency); }catch(e){} renderNav(); renderWho(); renderTop(); renderView(); renderWhisperBell(); if(typeof hideBootLoader==="function") hideBootLoader(); }
/* Arriba de la página sin animar: html tiene scroll-behavior:smooth y un
   scrollTo normal hacía viajar la vista nueva desde donde quedó la anterior. */
function scrollTopNow(y){ const z=zonaScroll();
  try{ z.scrollTo({top:y||0,left:0,behavior:"instant"}); }catch(e){ z.scrollTop=y||0; } }
/* Qué se desplaza: en el teléfono solo #view (la página está quieta, ver
   assets/css/movil.css); en el computador, la página. */
const MOVIL=window.matchMedia("(max-width:960px)");
function zonaScroll(){ return (MOVIL.matches && document.getElementById("view")) || document.scrollingElement || document.documentElement; }
function pantallaY(){ return zonaScroll().scrollTop||0; }

/* ---------- La pantalla en su sitio (iOS) ----------
   Al abrir el teclado, iOS corre la pantalla visible sobre la página y al
   cerrarlo no siempre la devuelve; menos aún si el campo desaparece porque
   navegaste mientras escribías. Como en el teléfono la página no se desplaza,
   sin teclado cualquier corrimiento es un resto: se devuelve a cero, y lo que
   iOS no suelte se descuenta con --desfase. */
function campoActivo(){ const f=document.activeElement;
  return f && (f.isContentEditable || f.tagName==="TEXTAREA" || (f.tagName==="INPUT" && !/^(checkbox|radio|button|submit|range|file|color)$/.test(f.type))) ? f : null; }
function soltarTeclado(){ const f=campoActivo(); if(f && MOVIL.matches) f.blur(); }
function ajustarPantalla(){
  const raiz=document.documentElement, vv=window.visualViewport;
  const pon=(k,v)=>{ if(raiz.style.getPropertyValue(k)!==v) raiz.style.setProperty(k,v); };
  if(!MOVIL.matches){ raiz.classList.remove("teclado"); pon("--desfase","0px"); return; }
  const sinZoom=!!vv && Math.abs(vv.scale-1)<.02, tapado=sinZoom ? window.innerHeight-vv.height : 0;
  const teclado=tapado>120 && !!campoActivo();
  raiz.classList.toggle("teclado",teclado); pon("--teclado",(teclado?Math.round(tapado):0)+"px");
  if(teclado){ pon("--desfase","0px"); return; }        // mientras escribes manda iOS
  if(tapado>120) return;                                // el teclado aún se está cerrando
  if(window.scrollY||raiz.scrollTop||document.body.scrollTop){
    try{ window.scrollTo({top:0,left:0,behavior:"instant"}); }catch(e){ window.scrollTo(0,0); }
    document.body.scrollTop=0;
  }
  pon("--desfase",(sinZoom ? Math.max(0,Math.round(vv.offsetTop)) : 0)+"px");
}
/* El cierre del teclado dura ~300 ms y iOS avisa a destiempo: se revisa al
   momento y otra vez cuando ya terminó. */
function revisarPantalla(){ ajustarPantalla(); clearTimeout(revisarPantalla._a); clearTimeout(revisarPantalla._b);
  revisarPantalla._a=setTimeout(ajustarPantalla,120); revisarPantalla._b=setTimeout(ajustarPantalla,500); }
["focusin","focusout"].forEach(ev=>document.addEventListener(ev,()=>setTimeout(revisarPantalla,0)));
["pageshow","orientationchange","resize"].forEach(ev=>window.addEventListener(ev,revisarPantalla));
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) revisarPantalla(); });
window.addEventListener("scroll",()=>{ if(MOVIL.matches && window.scrollY) revisarPantalla(); },{passive:true});
if(window.visualViewport) ["resize","scroll"].forEach(ev=>window.visualViewport.addEventListener(ev,revisarPantalla));

/* Dentro de un proyecto o vínculo, el botón de arriba a la izquierda es "atrás". */
function marcarFicha(){
  const f=state.projOpen!=null||state.vinOpen!=null, b=document.getElementById("homeLogo");
  document.documentElement.classList.toggle("con-ficha",f);
  if(b){ b.title=f?"Atrás":"Inicio"; b.setAttribute("aria-label",b.title); }
}
/* Una ficha (proyecto o vínculo) se abre como una pantalla más: el botón atrás
   del teléfono la cierra en vez de sacarte de ANIMA, y al volver a la lista
   quedas donde estabas, no arriba de todo. Las marcas viven fuera de `state`
   a propósito: `state` se guarda en el navegador y una marca de historial
   que sobreviva a una recarga haría que "atrás" saliera de la app. */
let _detailPushed=false, _listScroll=0, _popPropio=0;
/* La ficha se cierra al momento y el historial se empareja después. Antes se
   esperaba el aviso del navegador para cerrar: si tardaba o no llegaba, "atrás"
   parecía bloqueado. El aviso que provocamos nosotros no cierra nada más. */
function soltarHistorial(){ if(!_detailPushed) return; _detailPushed=false; _popPropio=Date.now(); try{ history.back(); }catch(e){} }
function openDetail(kind, idx){
  soltarTeclado(); _listScroll=pantallaY();
  if(kind==="vin") state.vinOpen=idx; else state.projOpen=idx;
  if(!_detailPushed){ try{ history.pushState({animaDetail:kind},""); _detailPushed=true; }catch(e){} }
  renderView(); scrollTopNow(0);
}
function closeDetail(fromHistory){
  soltarTeclado();
  if(fromHistory) _detailPushed=false; else soltarHistorial();
  const y=_listScroll; state.projOpen=null; state.vinOpen=null;
  renderView(); requestAnimationFrame(()=>scrollTopNow(y));
}
/* La posición la maneja ANIMA (la lista vuelve a donde estabas). Si el
   navegador también la restaura al ir atrás, las dos se pisan y la pantalla
   nueva aparece a media altura. */
try{ if("scrollRestoration" in history) history.scrollRestoration="manual"; }catch(e){}
window.addEventListener("popstate", ()=>{
  const propio=Date.now()-_popPropio<1000; _popPropio=0; if(propio) return;
  if(state.projOpen!=null || state.vinOpen!=null){ closeDetail(true); return; }
  _detailPushed=false;
});
function go(view){ soltarTeclado(); soltarHistorial();
  state.view=view; if(view==="cotizador") state.cotMode="galeria"; state.pfEdit=false; state.projOpen=null; state.vinOpen=null; save(); renderAll(); scrollTopNow(0); closeSide(); closeAlmaMenu(); if(sectionOfView(view)==="santuario") loadSant(me().santuario); if(["equipo","recordatorios","calendario","proyectos_clan","clanpanel"].includes(view)){ syncTeam(me().clan); if(view==="clanpanel") loadInvites(me().clan); } }
function switchAlma(id){ state.currentId=id; state.view="hoy"; save(); renderAll(); }
function closeSide(){ document.getElementById("side").classList.remove("open"); }
/* El logo (arriba a la izquierda): cierra la ventana/menú abierto si lo hay
   (actúa como "atrás"); si no, vuelve al HOME. */
function homeOrBack(){
  const m=document.querySelector(".auth-modal.open"); if(m){ m.classList.remove("open"); return; }
  const pop=document.getElementById("almaPop"); if(pop && pop.classList.contains("open")){ closeAlmaMenu(); return; }
  if(state.projOpen!=null || state.vinOpen!=null){ closeDetail(); return; }
  if(state.view!=="hoy"){ go("hoy"); return; }
  scrollTopNow(0);
}

/* ===========================================================
   CIERRE DE MODALES SIN BUGS
   El click sobre el fondo cierra el modal, pero SOLO si el gesto empezó
   en el fondo. Antes, al rellenar un campo y arrastrar el cursor fuera
   (p. ej. seleccionando texto) el "click" caía sobre el fondo y cerraba
   la ventana perdiendo lo escrito. Ahora recordamos dónde empezó el gesto.
   =========================================================== */
let _downTarget=null;
document.addEventListener("mousedown", e=>{ _downTarget=e.target; }, true);
document.addEventListener("touchstart", e=>{ _downTarget=(e.touches&&e.touches[0])?document.elementFromPoint(e.touches[0].clientX,e.touches[0].clientY):e.target; }, true);
/* ¿Click legítimo sobre el fondo del modal `id`? (empezó y terminó en el fondo) */
function bdClose(e, id){ return e.target.id===id && (!_downTarget || _downTarget===e.target || _downTarget.id===id); }

document.addEventListener("click", e=>{
  const rn=e.target.closest("[data-reino]"); if(rn){ toggleReino(rn.dataset.reino); return; }
  // Chispa a una Huella y Vínculo entre Almas tienen prioridad (van dentro de
  // tarjetas que abren la Huella o visitan el Alma).
  const spk=e.target.closest("[data-spark]"); if(spk){ doSpark(spk.dataset.spark); return; }
  const flw=e.target.closest("[data-follow]"); if(flw){ doFollow(flw.dataset.follow); return; }
  const sig=e.target.closest("[data-signal]"); if(sig){ sendSignalTo(sig.dataset.signal); return; }
  // Categoría al componer (toggle sin re-render, para no perder el texto).
  const cpk=e.target.closest("[data-postcat]"); if(cpk){ state.postCat=cpk.dataset.postcat; document.querySelectorAll(".cat-pick").forEach(b=>b.classList.toggle("on", b===cpk)); return; }
  // Filtro del muro (muestra/oculta sin re-render).
  const wf=e.target.closest("[data-wallfilter]"); if(wf){ applyWallFilter(wf.dataset.wallfilter); return; }
  if(e.target.closest("[data-pfmore]")){ state.pfLimit=(state.pfLimit||6)+6; renderView(); return; }
  // Ventas Flow (Raíz del Creador): ver más, reintentar carga, anotar detalle.
  if(e.target.closest("[data-flowmore]")){ state.flowLimit=(state.flowLimit||8)+12; renderView(); return; }
  if(e.target.closest("[data-flowretry]")){ state.flowLiq=undefined; renderView(); return; }
  const fld=e.target.closest("[data-flowdet]"); if(fld){ editFlowDetalle(fld.dataset.flowdet); return; }
  // Susurros (notificaciones)
  if(e.target.closest("#whisperBtn")){ toggleWhisperPanel(); return; }
  const wpu=e.target.closest("[data-wpub]"); if(wpu){ closeWhisperPanel(); openPublic(wpu.dataset.wpub); return; }
  const wpo=e.target.closest("[data-wpost]"); if(wpo){ closeWhisperPanel(); openPost(wpo.dataset.wpost); return; }
  if(!e.target.closest("#whisperPop") && !e.target.closest("#whisperBtn")) closeWhisperPanel();
  // Visitar otra Alma tiene prioridad (p. ej. el avatar dentro de una Huella).
  const pvEarly=e.target.closest("[data-pub]"); if(pvEarly){ openPublic(pvEarly.dataset.pub); return; }
  const va=e.target.closest("[data-viewas]"); if(va){ setViewAs(va.dataset.viewas); return; }
  if(e.target.closest("#monitorReload")){ loadWorldMonitor(); return; }
  if(e.target.closest("#expReload")){ loadRewardPanel(); return; }
  const xs=e.target.closest("[data-expsave]"); if(xs){ saveRewardConfig(xs.dataset.expsave); return; }
  if(e.target.closest("#chSend")){ publishChangelog(); return; }
  if(e.target.closest("#ntAddBtn")){ addWorldNotice(); return; }
  const ndl=e.target.closest("[data-noticedel]"); if(ndl){ delWorldNotice(ndl.dataset.noticedel); return; }
  const ntg=e.target.closest("[data-noticetoggle]"); if(ntg){ const id=ntg.dataset.noticetoggle; state.noticeOpen=state.noticeOpen||{}; state.noticeOpen[id]=!state.noticeOpen[id]; renderView(); return; }
  const chd=e.target.closest("[data-chdel]"); if(chd){ deleteChangelogEntry(chd.dataset.chdel); return; }
  const cs=e.target.closest("[data-cssave]"); if(cs){ consolaSave(cs.dataset.cssave); return; }
  if(e.target.closest("#cgReload")){ loadCreatorGroups(); return; }
  if(e.target.closest("#cgNewClan")){ creatorNewClan(); return; }
  if(e.target.closest("#cgNewSantuario")){ creatorNewSantuario(); return; }
  const cgsC=e.target.closest("[data-cgsaveclan]"); if(cgsC){ creatorSaveClan(cgsC.dataset.cgsaveclan, cgsC.dataset.cgid); return; }
  const cgdC=e.target.closest("[data-cgdelclan]"); if(cgdC){ creatorDeleteClan(cgdC.dataset.cgdelclan); return; }
  const cgsS=e.target.closest("[data-cgsavesant]"); if(cgsS){ creatorSaveSantuario(cgsS.dataset.cgsavesant, cgsS.dataset.cgid); return; }
  const cgdS=e.target.closest("[data-cgdelsant]"); if(cgdS){ creatorDeleteSantuario(cgdS.dataset.cgdelsant); return; }
  if(e.target.closest("[data-teamadd]")){ addTeamTask(); return; }
  const tcy=e.target.closest("[data-taskcycle]"); if(tcy){ cycleTask(tcy.dataset.taskcycle); return; }
  const tdl=e.target.closest("[data-taskdel]"); if(tdl){ delTeamTask(tdl.dataset.taskdel); return; }
  if(e.target.closest("#tk_save")){ saveTask(); return; }
  if(e.target.closest("#taskClose")||bdClose(e,"taskModal")){ closeTaskModal(); return; }
  const ted=e.target.closest("[data-taskedit]"); if(ted){ openTaskModal(ted.dataset.taskedit); return; }
  const pkp=e.target.closest("[data-pickplan]"); if(pkp){ pickPlan(pkp.dataset.pickplan); return; }
  if(e.target.closest("#joinBtn")){ joinClanCode(); return; }
  if(e.target.closest("#genInvite")){ genInvite(); return; }
  if(e.target.closest("#clanCreateBtn")){ createClan(); return; }
  if(e.target.closest("#clanSave")){ saveClanIdentity(); return; }
  if(e.target.closest("#clanDeleteBtn")){ deleteClan(); return; }
  if(e.target.closest("#clanLeaveBtn")){ leaveClan(); return; }
  if(e.target.closest("#santLeaveBtn")){ leaveSantuario(); return; }
  if(e.target.closest("#clanAddBtn")){ state.clanAddOpen=true; renderView(); return; }
  if(e.target.closest("#clanAddClose")){ state.clanAddOpen=false; renderView(); return; }
  const crm=e.target.closest("[data-clanremove]"); if(crm){ removeClanMember(crm.dataset.clanremove); return; }
  const cad=e.target.closest("[data-clanadd]"); if(cad){ addClanMember(cad.dataset.clanadd); return; }
  const cpc=e.target.closest("[data-copycode]"); if(cpc){ copyCode(cpc.dataset.copycode); return; }
  const din=e.target.closest("[data-delinvite]"); if(din){ delInvite(din.dataset.delinvite); return; }
  if(e.target.closest("[data-eventadd]")){ addClanEvent(); return; }
  const cmd=e.target.closest("[data-calmode]"); if(cmd){ state.calMode=cmd.dataset.calmode; renderView(); return; }
  const cnv=e.target.closest("[data-calnav]"); if(cnv){ calNav(cnv.dataset.calnav); return; }
  const cdy=e.target.closest("[data-calday]"); if(cdy){ state.calSel=cdy.dataset.calday; if((state.calMode||"mes")==="dia") state.calCursor=cdy.dataset.calday; renderView(); return; }
  const cmo=e.target.closest("[data-calmonth]"); if(cmo){ state.calCursor=cmo.dataset.calmonth+"-01"; state.calMode="mes"; renderView(); return; }
  const cae=e.target.closest("[data-caladd]"); if(cae){ addClanEvent(cae.dataset.caladd); return; }
  const evd=e.target.closest("[data-eventdel]"); if(evd){ delClanEvent(evd.dataset.eventdel); return; }
  if(e.target.closest("[data-cprojadd]")){ addClanProject(); return; }
  const cpcy=e.target.closest("[data-cprojcycle]"); if(cpcy){ cycleClanProject(cpcy.dataset.cprojcycle); return; }
  const cpd=e.target.closest("[data-cprojdel]"); if(cpd){ delClanProject(cpd.dataset.cprojdel); return; }
  if(e.target.closest("[data-remadd]")){ addReminder(); return; }
  const rtg=e.target.closest("[data-remtoggle]"); if(rtg){ toggleReminder(rtg.dataset.remtoggle); return; }
  const rdl=e.target.closest("[data-remdel]"); if(rdl){ delReminder(rdl.dataset.remdel); return; }
  // Santuario PRO
  if(e.target.closest("#santCreateBtn")){ createSantuario(); return; }
  if(e.target.closest("#santJoinBtn")){ joinSantuarioCode(); return; }
  if(e.target.closest("#santAddBtn")){ state.santAddOpen=true; renderView(); return; }
  if(e.target.closest("#santAddClose")){ state.santAddOpen=false; renderView(); return; }
  const sad=e.target.closest("[data-santadd]"); if(sad){ santAddMember(sad.dataset.santadd); return; }
  const srm=e.target.closest("[data-santremove]"); if(srm){ santRemoveMember(srm.dataset.santremove); return; }
  if(e.target.closest("#santGenInviteBtn")){ santGenInvite(); return; }
  const sdi=e.target.closest("[data-santdelinvite]"); if(sdi){ santDelInvite(sdi.dataset.santdelinvite); return; }
  if(e.target.closest("[data-santtaskadd]")){ addSantTask(); return; }
  const sto=e.target.closest("[data-santtaskopen]"); if(sto){ openTaskModal(sto.dataset.santtaskopen,"sant"); return; }
  const stc=e.target.closest("[data-santtaskcycle]"); if(stc){ cycleSantTask(stc.dataset.santtaskcycle); return; }
  const std=e.target.closest("[data-santtaskdel]"); if(std){ delSantTask(std.dataset.santtaskdel); return; }
  if(e.target.closest("[data-santprojadd]")){ addSantProject(); return; }
  const spo=e.target.closest("[data-santprojopen]"); if(spo){ openTaskModal(spo.dataset.santprojopen,"santproj"); return; }
  const spc=e.target.closest("[data-santprojcycle]"); if(spc){ cycleSantProject(spc.dataset.santprojcycle); return; }
  const spd=e.target.closest("[data-santprojdel]"); if(spd){ delSantProject(spd.dataset.santprojdel); return; }
  const sea=e.target.closest("[data-santeventadd]"); if(sea){ const v=sea.dataset.santeventadd; addSantEvent(v&&v!=="1"?v:undefined); return; }
  const sed=e.target.closest("[data-santeventdel]"); if(sed){ delSantEvent(sed.dataset.santeventdel); return; }
  const scd=e.target.closest("[data-scalday]"); if(scd){ state.scalSel=scd.dataset.scalday; renderView(); return; }
  const scn=e.target.closest("[data-scalnav]"); if(scn){ const b=new Date((state.scalCursor||state.scalSel||ymd(new Date()))+"T00:00:00"); b.setMonth(b.getMonth()+(scn.dataset.scalnav==="next"?1:-1)); state.scalCursor=ymd(b); renderView(); return; }
  if(e.target.closest("#repSendBtn")){ sendSantReport(); return; }
  const srd=e.target.closest("[data-santrepdel]"); if(srd){ delSantReport(srd.dataset.santrepdel); return; }
  const vtg=e.target.closest("[data-vistoggle]"); if(vtg){ toggleVisibility(vtg.dataset.vistoggle); return; }
  const ed=e.target.closest("[data-edit]"); if(ed){ const [k,i]=ed.dataset.edit.split(":"); openRecord(k,+i); return; }
  const dl=e.target.closest("[data-del]"); if(dl){ const [k,i]=dl.dataset.del.split(":"); deleteRecord(k,+i); return; }
  const st=e.target.closest("[data-star]"); if(st){ _fbRating=+st.dataset.star; renderStars(); return; }
  const cf=e.target.closest("[data-cfg]"); if(cf){ toggleCfg(cf.dataset.cfg); return; }
  const tb=e.target.closest("[data-tab]"); if(tb){ state.almaTab=tb.dataset.tab; state.view="mialma"; renderAll(); return; }
  const pcf=e.target.closest("[data-pubcfg]"); if(pcf){ togglePublic(pcf.dataset.pubcfg); return; }
  const mz=e.target.closest("[data-mapsize]"); if(mz){ setMapSize(mz.dataset.mapsize); return; }
  const op=e.target.closest("[data-openpost]"); if(op){ openPost(op.dataset.openpost); return; }
  const pv=e.target.closest("[data-projview]"); if(pv){ state.projView=pv.dataset.projview; save(); renderView(); return; }
  /* Plegar/desplegar los filtros sin redibujar: la lista no se mueve. */
  const pft=e.target.closest("[data-projftoggle]"); if(pft){ const open=!state.projFiltersOpen; state.projFiltersOpen=open; save();
    const adv=document.querySelector(".ph-adv"); if(adv) adv.hidden=!open;
    pft.classList.toggle("on",open); pft.setAttribute("aria-expanded",String(open)); return; }
  const ptg=e.target.closest("[data-pertoggle]"); if(ptg){ const ns=ptg.dataset.pertoggle; state.perOpen=Object.assign({},state.perOpen,{[ns]:!perCustomOpen(ns)}); save(); renderView(); return; }
  const pf=e.target.closest("[data-projfilter]"); if(pf){ state.projFilter=pf.dataset.projfilter; state.projOpen=null; renderView(); return; }
  // Atajos de tramo: sólo escriben desde/hasta; el filtrado sigue siendo el mismo.
  const tlp=e.target.closest("[data-tlpreset]"); if(tlp){ state.tallerPeriod=periodRange(tlp.dataset.tlpreset); renderView(); return; }
  if(e.target.closest("[data-tlclear]")){ state.tallerPeriod={desde:"",hasta:""}; renderView(); return; }
  const pjp=e.target.closest("[data-pjpreset]"); if(pjp){ const r=periodRange(pjp.dataset.pjpreset);
    state.projDetailFilter=Object.assign({},state.projDetailFilter,{desde:r.desde,hasta:r.hasta}); state.projOpen=null; renderView(); return; }
  if(e.target.closest("[data-projclear]")){ state.projFilter="todos"; state.projDetailFilter={dateField:(state.projDetailFilter||{}).dateField}; state.projPeriodCustom=false; state.projOpen=null; renderView(); return; }
  /* Quitar un filtro desde su chip. */
  const prs=e.target.closest("[data-projrestore]"); if(prs){ restaurarProyecto(+prs.dataset.projrestore); return; }
  const ppg=e.target.closest("[data-projpurge]"); if(ppg){ borrarProyectoParaSiempre(+ppg.dataset.projpurge); return; }
  const pcs=e.target.closest("[data-projctxset]"); if(pcs){ state.projFilter=pcs.dataset.projctxset; save(); renderView(); return; }
  const pch=e.target.closest("[data-projchip]"); if(pch){ const k=pch.dataset.projchip, d=Object.assign({},state.projDetailFilter);
    if(k==="ctx") state.projFilter="todos";
    else if(k==="periodo"){ d.desde=""; d.hasta=""; state.projPeriodCustom=false; }
    else d[k]="";
    state.projDetailFilter=d; state.projOpen=null; save(); renderView(); return; }
  if(e.target.closest("[data-projqclear]")){ state.projQuery=""; state.projOpen=null; renderView(); return; }
  const pa=e.target.closest("[data-addproject]"); if(pa){ openProjectRecord(pa.dataset.addproject); return; }
  if(e.target.closest("[data-finclear]")){ state.finPeriod="all"; state.finCat="all"; renderView(); return; }
  const po=e.target.closest("[data-projopen]"); if(po && !e.target.closest("select,option")){ openDetail("proj", +po.dataset.projopen); return; }
  if(e.target.closest("[data-projback]")){ closeDetail(); return; }
  const abAdd=e.target.closest("[data-abadd]"); if(abAdd){ addProjectAbono(+abAdd.dataset.abadd); return; }
  const abDel=e.target.closest("[data-abdel]"); if(abDel){ const [pi,ai]=abDel.dataset.abdel.split(":").map(Number); delProjectAbono(pi,ai); return; }
  const abFill=e.target.closest("[data-abfill]"); if(abFill){ const el=document.getElementById("ab_amount"); if(el){ el.value=+abFill.dataset.abfill||0; el.focus(); } return; }
  // Color de la tarjeta del proyecto (desde el detalle): guarda al instante.
  const pcx=e.target.closest("[data-projcolor]"); if(pcx){ const s=pcx.dataset.projcolor, k=s.indexOf(":"); updateProjectField(+s.slice(0,k), "color", s.slice(k+1)||null); return; }
  // Selector de color dentro del modal de registro (campo oculto).
  const sw=e.target.closest("[data-swatch]"); if(sw){ const s=sw.dataset.swatch, k=s.lastIndexOf(":"); const inp=document.getElementById(s.slice(0,k)); if(inp) inp.value=s.slice(k+1);
    sw.closest(".pc-pick").querySelectorAll(".pc-sw").forEach(b=>b.classList.toggle("on",b===sw)); return; }
  // Etiqueta de categoría dentro del modal: rellena el input.
  const tf=e.target.closest("[data-tagfill]"); if(tf){ const inp=document.getElementById(tf.dataset.tagfill); if(inp) inp.value=tf.dataset.tagval||"";
    tf.closest(".cat-tags").querySelectorAll(".cat-tag").forEach(b=>b.classList.toggle("on",b===tf)); return; }
  // Etiqueta de categoría en Raíz: filtra egresos (toque de nuevo = limpiar).
  const ftg=e.target.closest("[data-fintag]"); if(ftg){ state.finCat=state.finCat===ftg.dataset.fintag?"all":ftg.dataset.fintag; renderView(); return; }
  const ckT=e.target.closest("[data-cktoggle]"); if(ckT){ const [pi,ci]=ckT.dataset.cktoggle.split(":").map(Number); toggleChecklistStep(pi,ci); return; }
  const ckD=e.target.closest("[data-ckdel]"); if(ckD){ const [pi,ci]=ckD.dataset.ckdel.split(":").map(Number); delChecklistStep(pi,ci); return; }
  const ckA=e.target.closest("[data-ckadd]"); if(ckA){ addChecklistStep(+ckA.dataset.ckadd); return; }
  const ckS=e.target.closest("[data-ckseed]"); if(ckS){ seedChecklist(+ckS.dataset.ckseed); return; }
  const vv=e.target.closest("[data-vinview]"); if(vv){ state.vinView=vv.dataset.vinview; renderView(); return; }
  const vo=e.target.closest("[data-vinopen]"); if(vo){ openDetail("vin", +vo.dataset.vinopen); return; }
  if(e.target.closest("[data-vinback]")){ closeDetail(); return; }
  /* Del vínculo a uno de sus proyectos: la entrada de historial que abrió el
     vínculo pasa a ser la del proyecto, así "atrás" vuelve a la lista. */
  const pg=e.target.closest("[data-projgo]"); if(pg){ state.view="proyectos"; state.vinOpen=null; state.projOpen=+pg.dataset.projgo; save(); renderAll(); scrollTopNow(0); return; }
  const tv=e.target.closest("[data-tareaview]"); if(tv){ state.tareaView=tv.dataset.tareaview; renderView(); return; }
  const td=e.target.closest("[data-tdone]"); if(td){ toggleTaskDone(+td.dataset.tdone); return; }
  if(e.target.closest("[data-wtnext]")){ wtPickOne(); wtPickConstel(); renderView(); wtScrollTop(); return; }
  if(e.target.closest("[data-wtmore]")){ wtPickConstel(); renderView(); return; }
  const wto=e.target.closest("[data-wtopen]"); if(wto){ const t=(state.wtPool||[]).find(x=>x.id===wto.dataset.wtopen); if(t){ state.wtCurrent=t; wtPickConstel(); renderView(); wtScrollTop(); } return; }
  const wsv=e.target.closest("[data-wtsave]"); if(wsv){ wtSaveHuella(wsv.dataset.wtsave); return; }
  const wch=e.target.closest("[data-wtchispa]"); if(wch){ wtSendChispa(wch.dataset.wtchispa); return; }
  if(e.target.closest("[data-pfedit]")){ portfolioEdit(); return; }
  if(e.target.closest("[data-pfcancel]")){ portfolioCancel(); return; }
  if(e.target.closest("[data-pfpublic]")){ togglePortfolioPublic(); return; }
  const cfmt=e.target.closest("[data-cotfmt]"); if(cfmt){ cotUseFormat(cfmt.dataset.cotfmt); return; }
  const ctd=e.target.closest("[data-cottpldel]"); if(ctd){ cotDelTemplate(ctd.dataset.cottpldel); return; }
  const ctp=e.target.closest("[data-cottpl]"); if(ctp){ cotUseTemplate(ctp.dataset.cottpl); return; }
  if(e.target.closest("[data-cotblank]")){ cotBlank(); return; }
  if(e.target.closest("[data-cotback]")){ cotGallery(); return; }
  const ctab=e.target.closest("[data-cottab]"); if(ctab){ qSetTab(ctab.dataset.cottab); return; }
  const qth=e.target.closest("[data-qtheme]"); if(qth){ qSetTheme(qth.dataset.qtheme); return; }
  const qac=e.target.closest("[data-qacc]"); if(qac){ qSetAccent(qac.dataset.qacc); return; }
  const ql=e.target.closest("[data-qload]"); if(ql){ qLoad(ql.dataset.qload); return; }
  const qx=e.target.closest("[data-qdelete]"); if(qx){ qDeleteSaved(qx.dataset.qdelete); return; }
  const qd=e.target.closest("[data-qdel]"); if(qd){ qDelItem(+qd.dataset.qdel); return; }
  if(e.target.closest("[data-qadd]")){ qAddItem(); return; }
  const t=e.target.closest("[data-view],[data-alma],[data-pub],[data-go],[data-add],[data-mode]");
  if(t){ if(t.dataset.view) go(t.dataset.view);
    else if(t.dataset.go) go(t.dataset.go);
    else if(t.dataset.alma) switchAlma(t.dataset.alma);
    else if(t.dataset.pub) openPublic(t.dataset.pub);
    else if(t.dataset.add) t.dataset.add==="proyecto" ? openProjectRecord(null) : openRecord(t.dataset.add,null);
    return; }
  if(e.target.closest("#q_new")) qNew();
  if(e.target.closest("#pfSave")) savePortfolioProfile();
  if(e.target.closest("#q_tpl")) cotSaveTemplate();
  if(e.target.closest("#q_save")) qSave();
  if(e.target.closest("#q_export")) qExport();
  if(e.target.closest("#createAlmaBtn")) openAuth();
  if(e.target.closest("#enterAlmaBtn")) openAuth();
  if(e.target.closest("#idSave")) saveIdentity();
  if(e.target.closest("#edSave")) saveEdit();
  if(e.target.closest("#edClose")||bdClose(e,"editModal")) closeEdit();
  if(e.target.closest("#recSave")) saveRecord();
  if(e.target.closest("#recDel")){ if(recordCtx) deleteRecord(recordCtx.kind,recordCtx.idx); }
  if(e.target.closest("#recClose")||bdClose(e,"recordModal")) closeRecord();
  if(e.target.closest("#pubClose")||bdClose(e,"publicModal")) closePublic();
  if(e.target.closest("#postSend")) sendPost();
  if(e.target.closest("#propSend")) sendProposal();
  const vt=e.target.closest("[data-vote]"); if(vt){ vote(vt.dataset.vote, +vt.dataset.val||1); return; }
  if(e.target.closest("#commentSend")){ const b=e.target.closest("#commentSend"); sendComment(b.dataset.post); }
  if(e.target.closest("#postClose")||bdClose(e,"postModal")) closePost();
  if(e.target.closest("#feedbackBtn")) openFeedback();
  if(e.target.closest("#homeLogo")||e.target.closest("#brandHome")){ homeOrBack(); return; }
  if(e.target.closest("#fbSend")) sendFeedback();
  if(e.target.closest("#fbClose")||bdClose(e,"feedbackModal")) closeFeedback();
  if(e.target.closest("#whoBox")) go("mialma");
  if(e.target.closest("#installBtn")) installApp();
  if(e.target.closest("#tourBtn")) startTour();
  if(e.target.closest("#tourNext")) tourNext();
  if(e.target.closest("#tourSkip")) endTour();
  if(e.target.closest("#esenciaInfo")||e.target.closest("#esenciaInfoCard")) openEsencia();
  if(e.target.closest("#esenciaClose")||bdClose(e,"esenciaModal")) closeEsencia();
  if(e.target.closest("#discreetBtn")){ toggleDiscreet(); return; }
  if(e.target.closest("#sharePf")) sharePortfolio();
  if(e.target.closest("[data-export]")) exportPDF();
  const ag=e.target.closest("[data-almago]"); if(ag){ closeAlmaMenu(); go(ag.dataset.almago); return; }
  if(e.target.closest("#almaTour")){ closeAlmaMenu(); startTour(); return; }
  if(e.target.closest("#almaFeedback")){ closeAlmaMenu(); openFeedback(); return; }
  if(e.target.closest("#almaIdioma")){ state.menuIdioma=!state.menuIdioma; renderAlmaMenu(); return; }
  if(e.target.closest("[data-idioma]")){ elegirIdiomaAlma(e.target.closest("[data-idioma]").dataset.idioma); return; }
  if(e.target.closest("#almaAyuda")){ closeAlmaMenu(); openFeedback(); return; }
  if(e.target.closest("#almaInstall")){ closeAlmaMenu(); installApp(); return; }
  if(e.target.closest("#almaPass")){ closeAlmaMenu(); openChangePass(); return; }
  if(e.target.closest("#almaSwitch")){ closeAlmaMenu(); switchAlmaSession(); return; }
  if(e.target.closest("#almaLogout")){ closeAlmaMenu(); logout(); return; }
  if(e.target.closest("#cpSave")) doChangePass();
  if(e.target.closest("#cpClose")||bdClose(e,"cpModal")) closeChangePass();
  if(e.target.closest("#authBtn")){ const b=e.target.closest("#authBtn"); b.dataset.in?toggleAlmaMenu():openAuth(); return; }
  else if(!e.target.closest("#almaPop")) closeAlmaMenu();
  if(e.target.closest("#authClose")||bdClose(e,"authModal")) closeAuth();
  if(e.target.closest("#authSignIn")) doAuth("in");
  if(e.target.closest("#authSignUp")) doAuth("up");
  if(e.target.closest("#authForgot")) doForgot();
});
document.addEventListener("keydown", e=>{
  if(e.key==="Enter" && e.target.id==="joinCode") joinClanCode();
  if(e.key==="Enter" && e.target.id==="commentInput"){ const b=document.getElementById("commentSend"); if(b) sendComment(b.dataset.post); }
});
document.addEventListener("change", e=>{
  const cur=e.target.closest("[data-cursel]"); if(cur){ setAlmaCurrency(cur.value); return; }
  if(e.target.id==="convCur"){ updateConvOut(); return; }
  if(e.target.id==="cgSort"){ state.creatorGroupSort=e.target.value; renderView(); return; }
  const ks=e.target.closest(".kstatus"); if(ks){ setProjectStatus(+ks.dataset.pstatus, ks.value); return; }
  const kp=e.target.closest(".kpct"); if(kp){ updateProjectField(+kp.dataset.pct, "pct", kp.value); return; }
  const tks=e.target.closest(".tk-status"); if(tks){ setTaskStatus(+tks.dataset.tstatus, tks.value); return; }
  const pctx=e.target.closest("[data-projctx]"); if(pctx){ state.projFilter=pctx.value; state.projOpen=null; save(); renderView(); return; }
  const pper=e.target.closest("[data-projperiod]"); if(pper){ const v=pper.value, d=Object.assign({},state.projDetailFilter);
    state.projPeriodSel=v;
    if(v==="custom"){ state.projPeriodCustom=true; }
    else { state.projPeriodCustom=false; const r=v.startsWith("m:")?monthBounds(v.slice(2)):periodRange(v); d.desde=r.desde; d.hasta=r.hasta; }
    state.projDetailFilter=d; state.projOpen=null; save(); renderView(); return; }
  const pf2=e.target.closest("[data-projfilter2]"); if(pf2){ state.projDetailFilter=state.projDetailFilter||{}; state.projDetailFilter[pf2.dataset.projfilter2]=pf2.value; state.projOpen=null; renderView(); return; }
  const pdt=e.target.closest("[data-pdate]"); if(pdt){ const [pi,campo]=pdt.dataset.pdate.split(":"); setProjectDate(+pi,campo,pdt.value); return; }
  const tlm=e.target.closest("[data-tlmonth]"); if(tlm){ state.tallerPeriod=monthBounds(tlm.value); renderView(); return; }
  const pjm=e.target.closest("[data-pjmonth]"); if(pjm){ const r=monthBounds(pjm.value);
    state.projDetailFilter=Object.assign({},state.projDetailFilter,{desde:r.desde,hasta:r.hasta}); state.projOpen=null; renderView(); return; }
  const tld=e.target.closest("[data-tldate]"); if(tld){ state.tallerPeriod=Object.assign({desde:"",hasta:""},state.tallerPeriod,{[tld.dataset.tldate]:tld.value}); renderView(); return; }
  const fpr=e.target.closest("[data-finperiod]"); if(fpr){ state.finPeriod=fpr.value; renderView(); return; }
  const fca=e.target.closest("[data-fincat]"); if(fca){ state.finCat=fca.value; renderView(); return; }
  const qf=e.target.closest("#q_fmt"); if(qf){ readQuoteForm(); renderView(); return; }
  if(e.target.closest(".cot-inspector")){ qLive(); return; }
  const fu=e.target.closest("input[type=file][data-imgfield]"); if(fu){ uploadImgField(fu); return; }
  const rs=e.target.closest("[data-roleset]"); if(rs){ setMemberRole(rs.dataset.roleset, rs.value); return; }
  const srs=e.target.closest("[data-santroleset]"); if(srs){ santSetRole(srs.dataset.santroleset, srs.value); return; }
});
document.addEventListener("focusout", e=>{
  const kp=e.target.closest(".kpct"); if(kp){ updateProjectField(+kp.dataset.pct, "pct", kp.value); return; }
});
document.addEventListener("keydown", e=>{
  if(e.key==="Enter" && e.target && e.target.id==="ck_new"){ e.preventDefault(); const b=document.querySelector("[data-ckadd]"); if(b) b.click(); return; }
  if(e.key==="Enter" && e.target && e.target.id==="ab_amount"){ e.preventDefault(); const b=document.querySelector("[data-abadd]"); if(b) b.click(); return; }
});
let _projQueryT=null;
/* Buscar actualiza solo los resultados —las cifras, los avisos y las
   tarjetas— y deja quieto el campo donde escribes. Redibujarlo entero cerraba
   el teclado del iPhone con cada búsqueda y el predictivo perdía letras. */
function refreshProjectResults(){
  const grid=document.querySelector("#view .anima-page > .grid"), head=grid&&grid.querySelector(":scope > .proj-head");
  if(!head || state.view!=="proyectos" || state.projOpen!=null){ renderView(); return; }
  const tmp=document.createElement("div"); tmp.innerHTML=vProyectos(me());
  const ng=tmp.querySelector(".grid"), nh=ng&&ng.querySelector(":scope > .proj-head");
  if(!nh){ renderView(); return; }
  const oldK=grid.querySelectorAll(":scope > .kpi-card"), newK=ng.querySelectorAll(":scope > .kpi-card");
  oldK.forEach((k,j)=>{ if(newK[j]) k.replaceWith(newK[j]); });
  [".ph-count",".proj-notes"].forEach(sel=>{ const o=head.querySelector(sel), n=nh.querySelector(sel); if(o&&n) o.replaceWith(n); });
  while(head.nextSibling) head.nextSibling.remove();
  const frag=document.createDocumentFragment(); let n=nh.nextSibling;
  while(n){ const nx=n.nextSibling; frag.appendChild(n); n=nx; }
  grid.appendChild(frag);
}
function queueProjectSearch(){ clearTimeout(_projQueryT); _projQueryT=setTimeout(refreshProjectResults, 200); }
document.addEventListener("compositionend", e=>{ const pq=e.target.closest&&e.target.closest("[data-projquery]"); if(pq){ state.projQuery=pq.value; queueProjectSearch(); } });
/* Enter o espacio sobre una fila que abre algo (lista de proyectos). */
document.addEventListener("keydown", e=>{
  if((e.key==="Enter"||e.key===" ") && e.target && e.target.matches && e.target.matches('[role="button"][data-projopen]')){ e.preventDefault(); e.target.click(); }
});
document.addEventListener("input", e=>{
  const kp=e.target.closest(".kpct"); if(kp){ previewProjectField(+kp.dataset.pct, "pct", kp.value); return; }
  if(e.target.id==="convRate"){ updateConvOut(); return; }
  if(e.target.id==="cgSearch"){ state.creatorGroupSearch=e.target.value; renderView(); return; }
  /* Buscar redibuja cuando dejas de escribir, no con cada letra, y conserva el
     mismo campo (con su cursor y el teclado del teléfono abiertos): antes cada
     tecla reconstruía la pantalla y el teclado predictivo perdía letras. */
  const pq=e.target.closest("[data-projquery]"); if(pq){ state.projQuery=pq.value;
    if(!e.isComposing) queueProjectSearch();
    return; }
  const vq=e.target.closest("[data-vinquery]"); if(vq){ state.vinQuery=vq.value; filterVinculos(); return; }
  if(e.target.closest(".cot-inspector")){ qLive(); return; }
  // Búsqueda en vivo del Panel de Almas / picker (sin re-render, conserva foco).
  if(e.target.id==="clanSearch" || e.target.id==="clanAddSearch"){
    const q=(e.target.value||"").toLowerCase();
    const scope=e.target.id==="clanAddSearch"?document.getElementById("clanAddCard"):document.getElementById("clanPanelCard");
    (scope||document).querySelectorAll("[data-mname]").forEach(r=>{ r.style.display=(!q||(r.dataset.mname||"").includes(q))?"":"none"; });
    return;
  }
  if(e.target.id==="santSearch" || e.target.id==="santAddSearch"){
    const q=(e.target.value||"").toLowerCase();
    const scope=e.target.id==="santAddSearch"?document.getElementById("santAddCard"):document.getElementById("santPanelCard");
    (scope||document).querySelectorAll("[data-mname]").forEach(r=>{ r.style.display=(!q||(r.dataset.mname||"").includes(q))?"":"none"; });
    return;
  }
  const iu=e.target.closest("input[data-imgurl]"); if(!iu) return;
  const prev=document.getElementById(iu.dataset.imgurl); if(!prev) return;
  if(isImgUrl(iu.value)){ prev.style.backgroundImage=`url('${iu.value}')`; prev.textContent=""; prev.classList.add("has"); }
  else { prev.style.backgroundImage=""; prev.textContent="Sin imagen"; prev.classList.remove("has"); }
});

/* ---------- Compartir portafolio ---------- */
function portfolioURL(a){ const base=location.origin+location.pathname.replace(/[^/]*$/,""); return base+"portfolio.html?alma="+a.almaId; }
function sharePortfolio(){ const a=me(); if(!a.live){ alert("Crea tu Alma para tener tu portafolio público compartible."); return; }
  const url=portfolioURL(a);
  if(navigator.share){ navigator.share({title:"Portafolio · "+a.name, url}).catch(()=>{}); }
  else if(navigator.clipboard){ navigator.clipboard.writeText(url).then(()=>alert("Enlace de tu portafolio copiado:\n"+url)); }
  else prompt("Tu portafolio:",url);
}

/* ---------- Tutorial guiado por LUMBRE ---------- */
const TOUR=[
  {sel:"#nav", selMobile:".botnav", title:"Tu menú", text:"El Taller es la matriz de tu trabajo: Pulso, Vínculos, Obra y Difusión viven dentro, cada uno con sus pestañas. Mi Alma guarda tu identidad. En el celular están abajo y puedes deslizar."},
  {sel:".hoy-flujo", title:"El flujo del Taller", text:"Cada trabajo avanza de la solicitud al cobro. Aquí ves cuántos hay en cada tramo; toca uno para ir ahí."},
  {sel:".hoy-sug", title:"Lo que pide tu Taller", text:"El Taller revisa tus solicitudes, obras, cobros, tienda y anuncios, y te deja aquí lo que pide atención. Ábrelo, conviértelo en tarea o déjalo para mañana."},
  {sel:".hoy-auto", title:"Rituales del Taller", text:"Las revisiones que el Taller hace solo mientras ANIMA está abierta. Puedes apagar las que no quieras."},
  {sel:"#nav [data-buscar]", selMobile:"#buscarBtn", title:"Buscar", text:"Ctrl K (o el botón Buscar) salta a cualquier pantalla, trabajo o vínculo en segundos."}
];
function startTour(){ closeSide(); state.view="hoy"; renderAll(); setTimeout(()=>tourStep(0),360); }
function tourStep(i){
  if(i>=TOUR.length) return endTour();
  state.tourI=i; const step=TOUR[i];
  const isMob=window.innerWidth<=960;
  const sel=(isMob && step.selMobile)?step.selMobile:step.sel;
  let el=document.querySelector(sel);
  if((!el || el.getBoundingClientRect().width===0) && step.selMobile && step.selMobile!==sel) el=document.querySelector(step.selMobile);
  if((!el || el.getBoundingClientRect().width===0) && sel!==step.sel) el=document.querySelector(step.sel);
  document.getElementById("tour").classList.add("open");
  if(!el){ return tourStep(i+1); }
  el.scrollIntoView({block:"center",behavior:"smooth"});
  setTimeout(()=>{
    const r=el.getBoundingClientRect();
    const ring=document.getElementById("tourRing");
    ring.style.cssText=`top:${r.top-6}px;left:${Math.max(6,r.left-6)}px;width:${Math.min(r.width+12,window.innerWidth-12)}px;height:${r.height+12}px`;
    const bub=document.getElementById("tourBub");
    bub.innerHTML=`<img class="lumbre" src="assets/img/lumbre.svg" width="42" height="50" alt="">
      <div style="flex:1"><b>${step.title}</b><p>${step.text}</p>
      <div class="trow"><span class="muted" style="font-size:11px">${i+1}/${TOUR.length}</span><span style="flex:1"></span>
      <button class="btn ghost sm" id="tourSkip">Saltar</button><button class="btn sm" id="tourNext">${i===TOUR.length-1?"¡Listo!":"Siguiente"}</button></div></div>`;
    let top=r.bottom+12; if(top> window.innerHeight-170) top=Math.max(12,r.top-170);
    let left=Math.max(12,Math.min(window.innerWidth-330, r.left));
    bub.style.cssText=`top:${top}px;left:${left}px`;
  },380);
}
function tourNext(){ tourStep((state.tourI||0)+1); }
/* El tutorial es ÚNICO POR ALMA: se descubre una sola vez y no se repite al
   volver a entrar. La marca se guarda por almaId (o "guest" si no hay sesión). */
function tourKey(){ return "anima_tour_done_"+(me().almaId||me().id||"guest"); }
function endTour(){ document.getElementById("tour").classList.remove("open"); try{ localStorage.setItem(tourKey(),"1"); }catch(e){} }
/* El tutorial inicial ya NO se lanza solo: el menú está descubierto al entrar.
   Sigue disponible bajo demanda desde el menú del nombre ("Ver tutorial"). */
function maybeAutoTour(){ /* sin auto-tutorial */ }

/* ---------- PWA (instalable) ---------- */
let deferredPrompt=null;
window.addEventListener("beforeinstallprompt", e=>{ e.preventDefault(); deferredPrompt=e; const b=document.getElementById("installBtn"); if(b) b.hidden=false; });
window.addEventListener("appinstalled", ()=>{ deferredPrompt=null; const b=document.getElementById("installBtn"); if(b) b.hidden=true; });
async function installApp(){
  if(deferredPrompt){ deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt=null; const b=document.getElementById("installBtn"); if(b) b.hidden=true; }
  else { alert("Cómo instalar ANIMA en tu dispositivo:\n\n• iPhone/iPad (Safari): toca Compartir ⬆️ → \"Agregar a inicio\".\n• Android (Chrome): menú ⋮ → \"Agregar a pantalla principal\".\n• Computador (Chrome/Edge): ícono de instalar ⊕ en la barra de direcciones.\n\nANIMA abrirá siempre en tu HOME, lista para habitar."); }
}

/* ---------- Pantalla de carga ----------
   La misma en todo ANIMA: la marca ∧ dibujándose y el nombre. La plataforma
   (React) repite esta figura, así que esperar se ve igual en cualquier parte
   del sistema. Cubre la pantalla hasta que lo real esté listo (o se redirija).
   Estilos en assets/css/studio.css (#animaBoot). */
function showBootLoader(){
  let el=document.getElementById("animaBoot");
  if(!el){ el=document.createElement("div"); el.id="animaBoot";
    el.setAttribute("role","status"); el.setAttribute("aria-live","polite");
    el.innerHTML=
      '<svg class="ab-mark" viewBox="0 0 100 100" aria-hidden="true"><path d="M18 82 L50 20 L82 82"/></svg>'+
      '<div class="ab-name">ANIMA</div>'+
      '<div class="ab-label">Cargando</div>';
    document.body.appendChild(el); }
  el.classList.remove("fade");
}
function hideBootLoader(){ const el=document.getElementById("animaBoot"); if(!el) return; el.classList.add("fade"); setTimeout(()=>{ if(el.parentNode) el.parentNode.removeChild(el); }, 650); }

/* Bloquear zoom por pellizco en móvil (iOS ignora user-scalable). Solo afecta
   el gesto multi-dedo de pinch; no toca el scroll, los taps ni el desktop. */
["gesturestart","gesturechange","gestureend"].forEach(ev=>document.addEventListener(ev, e=>e.preventDefault(), { passive:false }));

/* ---------- Boot ----------
   Con nube: mostramos el Despertar y dejamos que refreshAuth decida (cargar el
   Alma o, si no hay sesión, llevar al HOME). Sin nube: modo local.
   "Recordar sesión": si el Alma marcó NO recordar (anima_remember="0") y esto es
   un arranque nuevo (la pestaña se cerró → sessionStorage limpio), cerramos sesión.
   Por defecto (sin marca) SIEMPRE recuerda — no toca a las Almas actuales. */
(async function boot(){
  try{
    if(Cloud.enabled && localStorage.getItem("anima_remember")==="0" && !sessionStorage.getItem("anima_tab")){
      await Cloud.signOut();
    }
    sessionStorage.setItem("anima_tab","1");
  }catch(e){}
  if(Cloud.enabled){ showBootLoader(); } else { renderAll(); }
  setupPullToRefresh();
  setupSwipeNav();
  if(typeof hoyIniciar==="function") hoyIniciar();
  refreshAuth();
  /* Los paneles de negocio se traen cuando la pantalla ya se mostró. */
  const idle=window.requestIdleCallback||(f=>setTimeout(f,1500));
  window.addEventListener("load", ()=>idle(()=>cargarNegocio(), { timeout:4000 }));
})();
if("serviceWorker" in navigator){ window.addEventListener("load", ()=>navigator.serviceWorker.register("sw.js").catch(()=>{})); }
/* Auto-tutorial: SOLO para un Alma con sesión (lo dispara loadMyAlma una vez por
   Alma). No se muestra a la Invitada para no repetirlo en cada apertura. */
