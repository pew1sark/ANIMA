# Tienda web con la tienda propia (STUDIO → Taller → Tienda web)

La página **Tienda web** del Taller muestra solo la tienda propia de PEW1
(`https://www.sarkpew1.com/tienda/`). La vista de Shopify ya no se carga en
STUDIO (`assets/js/tienda.js` quedó en el repo, sin usar): si el puente no está
conectado, la página lo dice en vez de caer a Shopify.

Panel de administración de la tienda propia de PEW1 (`sarkpew1.com/tienda`,
cobro con Mercado Pago Checkout Pro). La tienda y sus datos viven en **otro**
proyecto de Supabase (el de la tienda); STUDIO no guarda copia: lee y cambia en
vivo.

```
navegador de STUDIO (sesión de STUDIO)
  └─▶ tienda-admin (Supabase de la tienda, repo PEW1-2.0-WEB)
        ├─ pregunta a la autenticación de STUDIO quién es (llave pública de STUDIO)
        ├─ ¿ese usuario está en public.tienda_admins?  si no → 403 «sin permiso»
        └─service_role─▶ tienda_productos · tienda_variantes · tienda_pedidos · tienda_pedido_items · tienda_suscriptores
```

No hay secretos en STUDIO ni hace falta la función `tienda-propia` (queda en el
repo como alternativa servidor a servidor con `TIENDA_ADMIN_LLAVE`).
El cobro (`tienda-pagos`) no se toca.

## Qué muestra

- KPIs del periodo: ventas pagadas, pedidos pagados, ticket promedio, por despachar,
  intentos de pago y cuántos terminaron pagando, rechazados, stock total, suscriptores.
- **Pide atención**: pedidos pagados sin despachar (el más antiguo primero), pagos
  por revisar (monto que no calza), ventas sin stock, pagos en proceso, variantes
  agotadas o con 2 o menos.
- **Pedidos**: filtros (pide atención, ventas, todos, sin pagar) y búsqueda. Cada
  pedido abre su ficha: productos, despacho, estado en Mercado Pago, notas internas.
- **Productos y stock**: stock por variante (± y fijar), apartado por quien está
  pagando, pausar variante, ocultar/mostrar producto.
- **Clientes**: agrupados por correo, con compras, gastado e intentos.

Se actualiza solo cada minuto mientras la pestaña está abierta.

## Qué se puede cambiar

| Estado actual | Pasos permitidos |
|---|---|
| pagado | despachado · cancelado |
| revisar | pagado · cancelado |
| despachado | entregado · pagado (deshacer) |
| entregado | despachado (deshacer) |

Los demás estados (creado, pendiente, rechazado, expirado) los decide Mercado Pago.
Cancelar **no devuelve el dinero** (eso se hace en Mercado Pago); se puede reponer el
stock al cancelar. Cada cambio queda como una línea en `notas_internas`.

El **precio** no se cambia desde aquí: la vitrina lo lee de `tienda/catalogo.json`.

## Puesta en marcha

1. Supabase de la tienda: `supabase functions deploy tienda-admin --no-verify-jwt`
   y la tabla `tienda_admins` (migración `tienda_admins_studio`).
2. Publicar STUDIO (merge a `main`).
3. Abrir Taller → Tienda web con la cuenta dueña: dice «sin permiso» y muestra
   el id de la cuenta. Autorizarla en el Supabase de la tienda:
   `insert into tienda_admins (studio_user_id, nota) values ('<id>', 'dueño');`
   y pulsar «Reintentar».

El resumen de la tienda en el Inicio (dashboard.js) también lee la tienda propia.

## En vivo (visitas en tiempo real)

Pestaña **En vivo** de la Tienda web (`assets/js/tienda-visitas.js`): quién está
ahora en sarkpew1.com, un mapa del mundo con un punto por persona (color según
si mira, tiene carrito, está pagando o compró), embudo visita → obra → carrito →
pago → compra, canales (Instagram, Facebook, WhatsApp, Google…), campañas UTM,
obras que se miran y no se venden, carritos y pagos abandonados de las últimas
24 h, visitas por hora, países, ciudades y aparatos. Se pregunta cada 10 s
mientras la pestaña está abierta y avisa (toast y notificación del navegador si
se permite) cuando alguien entra al pago o compra.

De dónde sale: el sitio (`assets/visitas.js`, repo PEW1-2.0-WEB) manda las
señales a la Edge Function `tienda-visitas` del Supabase de la tienda, que las
guarda en `tienda_visitas` / `tienda_visitas_vivo`. La pestaña lee de la misma
función con la sesión de STUDIO (misma puerta que `tienda-admin`).

Privacidad: sesión anónima al azar que dura lo que la pestaña, sin cookies; la
IP solo se usa para ubicar la ciudad (GeoJS) y no se guarda; respeta Do Not
Track / GPC; no cuenta robots.

Puesta en marcha: migración `supabase/migrations/20261218_tienda_visitas.sql` y
`supabase functions deploy tienda-visitas --no-verify-jwt` (repo PEW1-2.0-WEB),
publicar el sitio y luego STUDIO.
