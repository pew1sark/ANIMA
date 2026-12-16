// ===========================================================
// ANIMA STUDIO — Edge Function: tienda-propia
//
// El panel «Mi tienda» (Taller) administra la tienda propia de PEW1
// (sarkpew1.com/tienda), cuyos pedidos, productos y stock viven en
// OTRO proyecto de Supabase (anima-company). Esta función es el puente:
//
//   navegador (JWT del Alma) ──▶ aquí: ¿el usuario es dueño del Alma y
//   ese Alma es la dueña de la tienda? ──llave──▶ tienda-admin (anima-company)
//
// Los datos NO se copian a STUDIO: cada vista los pide en vivo, así que
// el panel siempre muestra lo mismo que cobra la tienda.
//
// ACCIONES (POST JSON, con alma_id): resumen · pedido · variante · producto
// (se reenvían tal cual; tienda-admin valida cada una).
//
// Secretos (Supabase de STUDIO → Edge Functions → Secrets):
//   TIENDA_ADMIN_URL    https://<anima-company>.supabase.co/functions/v1/tienda-admin
//   TIENDA_ADMIN_LLAVE  la misma llave que tiene tienda-admin
//   TIENDA_PROPIA_ALMA  id del Alma que administra la tienda (solo ese Alma la ve)
//
// Deploy: supabase functions deploy tienda-propia --no-verify-jwt
// ===========================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const ACCIONES = new Set(["resumen", "pedido", "variante", "producto"]);

async function almaDelUsuario(req: Request, almaId: string): Promise<boolean> {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt || !almaId) return false;
  const { data: u } = await admin.auth.getUser(jwt);
  if (!u?.user) return false;
  const { data } = await admin.from("almas").select("id").eq("id", almaId).eq("user_id", u.user.id).maybeSingle();
  return !!data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, msg: "Método no permitido" }, 405);
  let b: any = {};
  try { b = JSON.parse((await req.text()) || "{}"); } catch { b = {}; }

  const url = Deno.env.get("TIENDA_ADMIN_URL") || "";
  const llave = Deno.env.get("TIENDA_ADMIN_LLAVE") || "";
  const dueña = Deno.env.get("TIENDA_PROPIA_ALMA") || "";
  const almaId = String(b.alma_id || "");

  if (!(await almaDelUsuario(req, almaId))) return json({ ok: false, msg: "No autorizado" }, 401);
  // Sin configurar, o un Alma que no es la dueña: el panel muestra «no conectada».
  if (!url.startsWith("https://") || !llave || !dueña) return json({ ok: false, conectada: false, msg: "La tienda propia no está conectada" });
  if (almaId !== dueña) return json({ ok: false, conectada: false, msg: "Esta Alma no administra la tienda" });
  if (!ACCIONES.has(b.accion)) return json({ ok: false, msg: "Acción desconocida" }, 400);

  const { alma_id: _, ...cuerpo } = b;
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tienda-llave": llave },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({ ok: false, msg: "Respuesta inválida de la tienda" }));
    return json({ conectada: r.status !== 401, ...j }, r.status === 401 ? 502 : r.status);
  } catch (e) {
    console.error("tienda-propia", b.accion, (e as Error).message);
    return json({ ok: false, conectada: true, msg: "La tienda no respondió" }, 502);
  }
});
