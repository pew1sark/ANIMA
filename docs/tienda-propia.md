# Tienda web con la tienda propia (STUDIO → Taller → Tienda web)

La página **Tienda web** del Taller muestra solo la tienda propia de PEW1
(`https://www.sarkpew1.com/tienda/`). La vista de Shopify ya no se carga en
STUDIO (`assets/js/tienda.js` quedó en el repo, sin usar): si el puente no está
conectado, la página lo dice en vez de caer a Shopify.

Panel de administración de la tienda propia de PEW1 (`sarkpew1.com/tienda`,
cobro con Mercado Pago Checkout Pro). La tienda y sus datos viven en **otro**
proyecto de Supabase (el de la tienda); STUDIO no guarda copia: lee y cambia en
vivo a través de un puente.

```
navegador (JWT del Alma)
  └─▶ tienda-propia  (Supabase de STUDIO)   ¿el usuario es dueño del Alma y es la dueña de la tienda?
        └─llave─▶ tienda-admin (Supabase de la tienda, repo PEW1-2.0-WEB)
              └─service_role─▶ tienda_productos · tienda_variantes · tienda_pedidos · tienda_pedido_items · tienda_suscriptores
```

El cobro (`tienda-pagos`) no se toca: el panel solo usa una función nueva.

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
   y el secreto `TIENDA_ADMIN_LLAVE` (una llave larga al azar, 32+ caracteres).
2. Supabase de STUDIO: `supabase functions deploy tienda-propia --no-verify-jwt`
   y los secretos `TIENDA_ADMIN_URL` (URL de `tienda-admin`), `TIENDA_ADMIN_LLAVE`
   (la misma llave) y `TIENDA_PROPIA_ALMA` (id del Alma dueña).
3. Publicar STUDIO (merge a `main`).

El resumen de la tienda en el Inicio (dashboard.js) también lee la tienda propia.

Sin secretos, el panel dice que la tienda no está conectada y no muestra nada.
