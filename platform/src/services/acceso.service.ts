import { supabase } from '@/lib/supabase';
import { env } from '@/config/env';

/* Todo lo que ocurre antes de tener sesión: activar una invitación, recuperar
   la contraseña y pedir acceso. Son las tres únicas cosas que alguien sin
   sesión puede hacer aquí. */

export interface Solicitud {
  email: string;
  nombre?: string | null;
  organizacion?: string | null;
  telefono?: string | null;
  linea: 'studio' | 'company';
  mensaje?: string | null;
  /** Dónde se llenó el formulario. La portada tiene el suyo desde sep 2026. */
  fuente?: 'login' | 'portada';
  /** La oferta con la que entró, si entró con una. */
  promo?: 'mes-extra' | null;
}

/* Invitación a STUDIO: animatsc.com/app/?invitacion=CÓDIGO
   ---------------------------------------------------------------------------
   El código NO se compara aquí: vive en `studio_invitaciones` (migración 0149)
   y lo decide la base dos veces. Antes de mostrar el formulario,
   `invitacion_studio_vigente` dice si vale la pena abrir «Crear cuenta». Al
   crear la cuenta, handle_new_user lo vuelve a mirar, lo gasta y solo entonces
   despierta el Alma. La primera es por cortesía; la segunda es la cerradura.
   Sin un código vigente, la cuenta nace sin Alma y no tiene por dónde entrar. */
export function codigoDeInvitacion(): string | null {
  const q = new URLSearchParams(location.search);
  const codigo = (q.get('invitacion') ?? q.get('codigo') ?? '').trim().toUpperCase();
  return codigo === '' ? null : codigo;
}

export const accesoService = {
  /* Crea la cuenta de quien llegó con el enlace de invitación a STUDIO.
     Devuelve si quedó con sesión: si el proyecto pide confirmar el correo, no
     la hay todavía, y el enlace del correo vuelve a /app/ ya con sesión. */
  async crearCuentaStudio(email: string, password: string, nombre: string, invitacion: string) {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        /* `invitacion` viaja en la metadata porque es lo único que
           handle_new_user puede leer al crear la cuenta. */
        data: { name: nombre.trim() || null, invitacion },
        emailRedirectTo: location.origin + env.sitio + 'app/'
      }
    });
    if (error) throw error;
    /* Ya no hay rito de bienvenida: el Alma queda despierta de una vez, para
       que STUDIO no la mande a una pantalla que ya no existe. */
    if (data.session) await supabase.rpc('complete_awakening').then(() => {}, () => {});
    return { conSesion: !!data.session };
  },


  /* Solo sí o no: la base no dice si el código venció, se agotó o nunca
     existió. Un fallo de red cuenta como «no», y la pantalla lo dice. */
  async invitacionVigente(codigo: string): Promise<boolean> {
    const { data, error } = await supabase.rpc('invitacion_studio_vigente', { p_codigo: codigo });
    if (error) return false;
    return data === true;
  },

  /* Supabase manda el correo. Vuelve a esta misma app con una sesión de
     recuperación en la URL, y ahí se fija la contraseña nueva. */
  async pedirEnlace(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: location.origin + env.sitio + 'app/'
    });
    if (error) throw error;
  },

  /* Convierte una invitación en cuenta. La invitación ya existe —alguien dio
     de alta a esta persona—; lo que falta es el usuario de `auth.users`, y eso
     solo lo crea la API de administración, con una clave que no puede vivir en
     el navegador. Por eso pasa por una función edge.

     Nunca falla hacia fuera ni distingue casos: haya invitación o no, la
     respuesta es la misma. Contestar distinto convertiría esta pantalla en un
     buscador de quién trabaja con ANIMA. */
  async activarInvitacion(email: string) {
    const { error } = await supabase.functions.invoke('activar-invitacion', {
      body: { email: email.trim().toLowerCase() }
    });
    if (error) throw error;
  },

  async fijarContrasena(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  },

  /* No crea cuenta: deja la petición anotada. Alguien la revisa en la consola
     y abre la puerta a mano. Es deliberado — el acceso es por invitación. */
  async pedirAcceso(s: Solicitud) {
    const limpio = (v?: string | null) => { const x = (v ?? '').trim(); return x === '' ? null : x; };
    const { error } = await supabase.from('access_requests').insert({
      email: s.email.trim().toLowerCase(),
      nombre: limpio(s.nombre),
      organizacion: limpio(s.organizacion),
      telefono: limpio(s.telefono),
      linea: s.linea,
      mensaje: limpio(s.mensaje),
      fuente: s.fuente ?? 'login',
      /* La oferta viaja con la fila. Un mes gratis prometido en una pantalla y
         no escrito en la base es un mes que nadie va a honrar. */
      promo: s.promo ?? null
    });
    /* Índice único sobre los pendientes: pedir dos veces no es un error que
       haya que mostrar en rojo, es que ya está pedido. */
    if (error && !/duplicate key|unique/i.test(error.message)) throw error;
  }
};

/* ¿Volvió del correo de invitación? La marca va en la QUERY y no en el hash a
   propósito: supabase-js lee el fragmento del enlace al arrancar y lo borra,
   así que cualquier marcador puesto ahí sería una carrera contra la carga de
   la aplicación. La query sobrevive, y esto se puede leer cuando haga falta.

   Importa acertar: el enlace de invitación abre una sesión de verdad. Sin esta
   señal, alguien recién invitado entraría a ANIMA sin haber puesto nunca una
   contraseña —y no podría volver a entrar nunca más. */
export function vieneDeInvitacion(): boolean {
  return new URLSearchParams(location.search).get('activar') === '1';
}

/* Lo mismo para quien vuelve del correo de RECUPERACIÓN. Son dos marcas y no
   una porque la pantalla dice cosas distintas —«elige tu contraseña» a quien
   estrena, «nueva contraseña» a quien la perdió— pero llevan al mismo paso.

   Mira DOS señales, y el orden importa:

     1 · `?recuperar=1`, que pone la portada al reenviar el enlace. Sobrevive a
         supabase-js y es la que se puede leer cuando haga falta.
     2 · el hash del propio enlace, por si alguien llega derecho a /app/ sin
         pasar por la portada.

   La segunda sola no basta, y eso costó un bucle en producción: supabase-js
   procesa el enlace —y BORRA el hash— al crearse el cliente, que es al importar
   el módulo, antes de que React monte nada. Quien perdía esa carrera entraba
   con sesión válida sin pasar por la pantalla de contraseña, y acababa
   probando una que nunca había puesto. */
export function vieneDeRecuperacion(): boolean {
  if (new URLSearchParams(location.search).get('recuperar') === '1') return true;
  const h = location.hash || '';
  return /[#&]type=recovery/.test(h);
}

/** Vuelve del correo, por cualquiera de los dos caminos. */
export function vieneDelCorreo(): boolean {
  return vieneDeInvitacion() || vieneDeRecuperacion();
}

/* Un enlace que abre DIRECTO el formulario de recuperar, con el correo puesto.
   ---------------------------------------------------------------------------
   Existe por un caso concreto y repetido: alguien no puede entrar, y por correo
   o por teléfono hay que explicarle «anda a la aplicación, pulsa ¿la olvidaste?,
   escribe tu correo». Son tres pasos donde se pierde gente, y el más fácil de
   equivocar es el último —el correo con el que está dado de alta no siempre es
   el que usa a diario—.

   Con `?clave=alguien@dominio.com` la pantalla abre en el formulario correcto y
   con la dirección correcta. NO envía nada sola: enviar al cargar convertiría
   cualquier recarga —y cualquiera que tenga el enlace— en un correo más a una
   bandeja ajena. Queda a un clic, que es lo que se quería ahorrar. */
export function correoParaRecuperar(): string | null {
  const v = new URLSearchParams(location.search).get('clave');
  if (!v) return null;
  const limpio = v.trim();
  return limpio.includes('@') ? limpio : '';
}

/* Se llama al terminar de fijar la contraseña. Sin esto, recargar volvería a
   la misma pantalla porque la marca sigue en la barra de direcciones. */
export function limpiarMarcaDeInvitacion() {
  const q = new URLSearchParams(location.search);
  if (!q.has('activar') && !q.has('recuperar')) return location.pathname + location.search;
  q.delete('activar');
  q.delete('recuperar');
  const s = q.toString();
  return location.pathname + (s ? '?' + s : '');
}
