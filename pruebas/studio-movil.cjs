/* Navegación móvil de STUDIO, probada en un teléfono emulado y con datos falsos.
   No toca Supabase ni sale a internet: todo lo que no sea este repo se corta.

     node pruebas/studio-movil.cjs [raíz-del-sitio] [carpeta-para-capturas]

   Necesita Playwright con Chromium. Chromium no abre el teclado de iOS: el
   desfase que deja se imita con un visualViewport falso (ver "teclado"). */
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const raiz = path.resolve(process.argv[2] || path.join(__dirname, "..")), fotos = process.argv[3];
const TIPO = { ".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".svg":"image/svg+xml", ".png":"image/png" };

let malas = 0;
const anotar = (nombre, bien, detalle) => { if(!bien) malas++; console.log((bien ? "✓ " : "✗ ") + nombre + (bien || detalle === undefined ? "" : "  → " + JSON.stringify(detalle))); };

/* Corre dentro de la página: ¿el centro de este botón recibe de verdad el toque? */
const tocable = sel => {
  const b = [...document.querySelectorAll(sel)].find(x => x.getBoundingClientRect().width);
  if(!b) return { ok:false, falta:sel };
  const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
  return { ok: !!e && b.contains(e) && r.top >= 0 && r.bottom <= innerHeight, y: Math.round(r.y), alto: Math.round(r.height), tapa: e && (e.id || String(e.className)) };
};
const barra = () => {
  const r = document.getElementById("botnav").getBoundingClientRect(), t = document.querySelector(".topbar").getBoundingClientRect();
  return { hueco: Math.round(innerHeight - r.bottom), arriba: Math.round(t.top), ventana: Math.round(scrollY) };
};
const enSuLugar = b => b.hueco >= 0 && b.hueco <= 50 && b.arriba === 0 && b.ventana === 0;

(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(raiz, decodeURIComponent(q.url.split("?")[0])), (e, d) => {
    if(e){ r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TIPO[path.extname(q.url.split("?")[0])] || "application/octet-stream" }); r.end(d);
  }));
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + srv.address().port, nav = await chromium.launch();

  await Promise.all(["iPhone SE", "iPhone 15 Pro", "iPhone 15 Pro Max"].map(async equipo => {
    const ok = (n, b, d) => anotar(equipo + " · " + n, b, d);
    const ctx = await nav.newContext({ ...devices[equipo], serviceWorkers:"block" });
    await ctx.route("**/*", r => r.request().url().startsWith(url) ? r.continue() : r.abort());
    const p = await ctx.newPage(), errores = [];
    p.on("pageerror", e => errores.push(e.message));
    const foto = n => fotos && equipo === "iPhone 15 Pro" ? p.screenshot({ path: path.join(fotos, n + ".png") }) : null;
    const espera = ms => p.waitForTimeout(ms);
    await p.goto(url + "/studio.html"); await espera(600);
    await p.evaluate(() => cargarNegocio());
    await p.evaluate(() => {
      const a = me(); a.live = true; a.almaId = CC.almaId = "x"; Cloud.enabled = true; CC.conn = null;
      a.projects = Array.from({ length:25 }, (_, i) => ({ t:"Mural de prueba " + i, client:"Cliente " + i, st:"En curso", pct:40, budget:100000, paid:0, tags:[] }));
      a.clients = Array.from({ length:25 }, (_, i) => ({ name:"Vínculo " + i, kind:"Cliente", phone:"", email:"", notes:"" }));
      CC.leads = Array.from({ length:40 }, (_, i) => ({ id:"l" + i, alma_id:"x", full_name:"Cliente " + i, phone:"+56900000" + (100 + i), email:"", status:"contactado", city:"Temuco", lead_created_at:new Date().toISOString(), notes:"" }));
    });

    /* 1. La barra y la cabecera no se mueven, en ninguna pantalla y a cualquier altura. */
    for(const v of ["hoy", "centro", "clientes", "proyectos", "finanzas", "agenda", "taller", "mialma"]){
      await p.evaluate(v => go(v), v); await espera(260);
      const antes = await p.evaluate(barra);
      await p.mouse.move(180, 400); await p.mouse.wheel(0, 1500); await espera(200);
      const b = await p.evaluate(barra);
      ok("barra fija en " + v, enSuLugar(antes) && enSuLugar(b), { antes, b });
      ok("sin desborde lateral en " + v, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById("view").scrollWidth <= innerWidth));
      if(v === "centro") await foto("centro");
    }

    /* 2. Entrar a un proyecto y volver, desde el botón y desde arriba. */
    for(const [atras, nombre] of [["[data-projback]", "← Proyectos"], ["#homeLogo", "botón de arriba"]]){
      await p.evaluate(() => go("proyectos")); await espera(260);
      await p.mouse.move(180, 400); await p.mouse.wheel(0, 900); await espera(250);
      const y = await p.evaluate(() => Math.round(document.getElementById("view").scrollTop || scrollY));
      await p.evaluate(() => { const c = [...document.querySelectorAll("[data-projopen]")].find(x => { const r = x.getBoundingClientRect(); return r.top > 100 && r.bottom < innerHeight - 100; }); c.click(); });
      await espera(260);
      const t = await p.evaluate(tocable, atras); ok("proyecto: " + nombre + " se puede tocar", t.ok, t);
      if(atras === "#homeLogo"){ await p.mouse.wheel(0, 700); await espera(200); const t2 = await p.evaluate(tocable, atras); ok("proyecto: " + nombre + " sigue a mano al bajar", t2.ok, t2); }
      await foto("proyecto-" + (atras === "#homeLogo" ? "bajado" : "arriba"));
      if(t.ok) await p.tap(atras);
      await espera(350);
      const v = await p.evaluate(() => ({ abierto: state.projOpen, y: Math.round(document.getElementById("view").scrollTop || scrollY) }));
      ok("proyecto: vuelve a la lista donde estaba", v.abierto == null && y > 0 && Math.abs(v.y - y) <= 2, { y, v });
    }

    /* 3. La X de una ficha lateral, abierta de golpe y con la pantalla recién entrada. */
    for(const [caso, abrir] of [["desde la lista", () => { go("centro"); return new Promise(r => setTimeout(() => { CC_open("l5"); r(); }, 300)); }], ["recién entrada", () => { go("hoy"); state.view = "centro"; state.leadOpen = "l5"; renderAll(); }]]){
      await p.evaluate(abrir); await espera(500);
      const t = await p.evaluate(tocable, ".ld-dh button[data-leadback]"); ok("ficha " + caso + ": la X se puede tocar", t.ok, t);
      await foto("ficha-" + caso.replace(/\W+/g, "-"));
      const y = await p.evaluate(() => document.getElementById("view").scrollTop);
      await p.mouse.move(180, 400); await p.mouse.wheel(0, 3000); await espera(200);
      const t2 = await p.evaluate(tocable, ".ld-dh button[data-leadback]"); ok("ficha " + caso + ": la X sigue a mano al bajar", t2.ok, t2);
      ok("ficha " + caso + ": la lista de atrás no se mueve", y === await p.evaluate(() => document.getElementById("view").scrollTop));
      if(t2.ok) await p.tap(".ld-dh button[data-leadback]");
      await espera(400);
      ok("ficha " + caso + ": se cierra", !await p.evaluate(() => document.querySelector(".ld-drawer")));
      await p.evaluate(() => { state.leadOpen = null; });
    }

    /* 4. Ventanas (editar proyecto): la X a la vista arriba y al final del formulario. */
    await p.evaluate(() => { go("proyectos"); openDetail("proj", 3); document.querySelector('[data-edit^="proyecto"]').click(); }); await espera(300);
    await p.evaluate(() => { const b = document.querySelector("#recordModal .auth-box"); b.scrollTop = b.scrollHeight; }); await espera(100);
    const x = await p.evaluate(tocable, "#recClose"); ok("ventana: la X sigue a mano al final", x.ok, x); await foto("ventana");
    if(x.ok) await p.tap("#recClose"); else await p.evaluate(() => closeRecord());

    /* 5. Teclado de iOS: al irse deja la ventana corrida. Tiene que volver sola. */
    if(await p.evaluate(() => typeof ajustarPantalla === "function")){
      await p.evaluate(() => { go("clientes"); });
      await p.evaluate(() => {
        window.__vv = { offsetTop:0, height:innerHeight, scale:1 };
        ["offsetTop", "height", "scale"].forEach(k => Object.defineProperty(visualViewport, k, { configurable:true, get:() => window.__vv[k] }));
        document.querySelector("#view [data-vinquery]").focus();
        window.__vv = { offsetTop:200, height:innerHeight - 336, scale:1 };
        visualViewport.dispatchEvent(new Event("resize"));
      }); await espera(100);
      ok("teclado: la barra se aparta mientras escribes", await p.evaluate(() => document.documentElement.classList.contains("teclado")));
      /* Se navega con el teclado abierto y iOS devuelve el alto, pero no el desfase. */
      await p.evaluate(() => { go("proyectos"); window.__vv = { offsetTop:24, height:innerHeight - 24, scale:1 }; visualViewport.dispatchEvent(new Event("resize")); }); await espera(900);
      const d = await p.evaluate(() => ({ clase: document.documentElement.classList.contains("teclado"), top: document.querySelector(".topbar").getBoundingClientRect().top, hueco: innerHeight - document.getElementById("botnav").getBoundingClientRect().bottom, foco: document.activeElement.tagName }));
      ok("teclado: con desfase pegado, la cabecera baja a lo visible y la barra sigue abajo", !d.clase && d.top === 24 && d.hueco <= 50 && d.foco === "BODY", d);
      await p.evaluate(() => { window.__vv = { offsetTop:0, height:innerHeight, scale:1 }; visualViewport.dispatchEvent(new Event("resize")); }); await espera(900);
      /* La ventana corrida a la fuerza (lo que hace iOS al mostrar un campo). */
      await p.evaluate(() => { document.body.style.minHeight = "200vh"; document.documentElement.scrollTop = 294; }); await espera(900);
      await p.evaluate(() => { document.body.style.minHeight = ""; });
      const b = await p.evaluate(barra); ok("teclado: la ventana corrida vuelve a su sitio", enSuLugar(b), b);
    } else ok("teclado: hay quien devuelva la pantalla a su sitio", false);

    /* 6. Deslizar de lado cambia de sección, pero no dentro de una ficha. */
    const deslizar = async () => { const c = await ctx.newCDPSession(p); const P = x => [{ x, y:420 }];
      await c.send("Input.dispatchTouchEvent", { type:"touchStart", touchPoints:P(320) });
      for(let x = 300; x >= 60; x -= 30) await c.send("Input.dispatchTouchEvent", { type:"touchMove", touchPoints:P(x) });
      await c.send("Input.dispatchTouchEvent", { type:"touchEnd", touchPoints:[] }); await espera(600); };
    await p.evaluate(() => { go("centro"); CC_open("l5"); }); await espera(400); await deslizar();
    ok("deslizar dentro de una ficha no cambia de pantalla", await p.evaluate(() => state.view === "centro" && !!document.querySelector(".ld-drawer") && !document.getElementById("view").style.transform));
    ok("sin errores de JS", !errores.length, errores);
    await ctx.close();
  }));

  /* 7. En el computador todo sigue igual: se desplaza la página, no la vista. */
  const d = await (await nav.newContext({ viewport:{ width:1280, height:800 }, serviceWorkers:"block" })).newPage();
  await d.route("**/*", r => r.request().url().startsWith(url) ? r.continue() : r.abort());
  await d.goto(url + "/studio.html"); await d.waitForTimeout(600);
  await d.evaluate(() => { me().projects = Array.from({ length:60 }, (_, i) => ({ t:"P" + i, client:"C", st:"En curso", pct:1, tags:[] })); go("proyectos"); });
  await d.mouse.move(700, 400); await d.mouse.wheel(0, 500); await d.waitForTimeout(300);
  anotar("Escritorio · se desplaza la página", await d.evaluate(() => scrollY > 0 && getComputedStyle(document.getElementById("botnav")).display === "none"));
  await nav.close(); srv.close();
  console.log(malas ? "\n" + malas + " fallas" : "\nTodo bien"); process.exit(malas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
