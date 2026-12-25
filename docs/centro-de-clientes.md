# Centro de clientes (STUDIO → Taller)

Los formularios de los anuncios de clientes potenciales de Meta entran solos a STUDIO.
El Alma lee la solicitud, la confirma y abre WhatsApp con el mensaje ya escrito; al
confirmar, la persona queda también en Vínculos.

## Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| `client_leads` | migración 0134 | Una fila por solicitud. RLS `owns_alma`. Único `(alma_id, external_id)`: un lead nunca entra dos veces. En `supabase_realtime`. |
| `meta_lead_connections` | migración 0134 | Qué página alimenta a qué Alma y cómo le fue a la última sincronización. El Alma solo lee. |
| `meta_secret_set/get/forget` | migración 0134 | Token de la página, secreto de la app y llaves en **Vault**. Solo `service_role`, solo nombres `meta_*`. |
| cron `meta-leads-5min` | migración 0134 | `pg_net` llama a la función cada 5 min con `x-cron-key`. |
| Edge Function `meta-leads` | `supabase/functions/meta-leads` | `connect`, `sync`, `disconnect`, `webhook_info` (con el JWT del Alma), `cron` y el webhook `leadgen` firmado. `verify_jwt=false`: cada puerta se autentica sola. |
| Pantalla | `assets/js/centro-clientes.js` | Lista, detalle, mensaje de confirmación, importación CSV, avisos en directo. Se carga antes que `anima.js`. |

Las solicitudes viven en memoria (`CC`), no en `state`: `save()` vuelca `state` a
localStorage y no queremos datos de terceros guardados en el teléfono.

## Conectado al Taller (migración 0136)

Cada solicitud guarda `client_id` (Vínculo), `project_id` (Proyecto) y `quote_id`
(Cotización). El recorrido es de ida y vuelta:

| Acción | Qué pasa |
|---|---|
| Confirmar por WhatsApp | Abre `wa.me` con el mensaje, pasa a «Contactada» y crea/enlaza el Vínculo. |
| **✎ Cotizar** (panel) | Vínculo + Proyecto en «Cotizando» (título `Nombre · Ciudad`, notas con medidas e idea) y abre el Cotizador con cliente, proyecto y notas puestos. |
| Guardar la cotización | La solicitud queda «Cotizada» con `quote_id`; si el proyecto sigue en «Cotizando», su valor total pasa a ser el de la cotización. |
| Etapa «Cotizada» a mano | Si no tenía proyecto, se crea. |
| Etapa «Ganada» a mano | El proyecto pasa de «Cotizando» a «Aprobado». |
| Proyecto a «Aprobado» o más | La solicitud queda «Ganada» (`leadTrasProyecto`, desde `setProjectStatus`). |
| Editar nombre/contacto | Se copia al Vínculo enlazado y al nombre de cliente del proyecto. |

Las fichas de Vínculo y de Proyecto muestran de qué solicitud (y campaña) vinieron,
con botón de WhatsApp; tocarla vuelve al Centro de clientes con la solicitud abierta.

**＋ Nuevo cliente** crea una solicitud `source='manual'` (Instagram, WhatsApp,
recomendado…) con el mismo formulario de edición. Filtros: campaña de Meta (y
tarjetas de rendimiento por campaña: llegadas, cotizadas, ganadas), días (hoy,
ayer, 3/7/14/30/90 días) o un rango de fechas.

## Proyectos que ya existían, ganados por anuncios

Un cliente que llegó por un anuncio pero nunca pasó por el formulario (escribió por
WhatsApp, o es anterior a conectar Meta) no tiene solicitud, y su proyecto no sumaba al
ROAS. Desde la ficha del proyecto (**Proyectos → el proyecto → Anuncios → ◎ Ganado por
anuncios**) se elige la **campaña de Meta** de la lista y la **fecha en que llegó el cliente**.

| Qué pasa | Detalle |
|---|---|
| Se crea (o se reutiliza) una solicitud `source='manual'` | Enlazada al proyecto y al Vínculo, con `campaign_name` = la campaña elegida y `lead_created_at` = la fecha. Proyecto aprobado → «Ganada»; en «Cotizando» → «Cotizada» y pasa a «Ganada» sola al aprobarse. |
| Cuenta en el ROAS | `adAnima` acepta las solicitudes manuales que nombran una campaña real de Meta. **Valor ganado** = presupuesto del proyecto. |
| Periodo | Cuenta en el periodo de la **fecha de llegada**, no en el de hoy: así el retorno cae donde estaba la inversión. |
| **Quitar** | Borra la campaña de la solicitud: sigue en el Taller pero deja de contar. |

Sin migración: usa columnas que ya existían. Una solicitud manual cuyo origen es texto
libre («Instagram», «recomendado») sigue sin contar; solo cuenta si nombra una campaña
sincronizada. Un proyecto sin valor total suma 0 al valor ganado: la ficha lo avisa.

## ROAS en el resumen

Bajo el encabezado del Centro de clientes: **ganadas por anuncios, valor ganado,
inversión en Meta y ROAS**, en el mismo tramo de fechas que el filtro «Días» de la lista
(sin filtro, todo el historial sincronizado). Aparece solo con la cuenta publicitaria
conectada. Es el mismo número del panel Anuncios, sin su filtro de campaña.

## Conectar la página (una vez)

1. developers.facebook.com → Mis apps → crear app tipo **Negocios**.
2. Explorador de la API Graph → elegir la app → permisos `leads_retrieval`,
   `ads_management`, `pages_show_list`, `pages_read_engagement`,
   `pages_manage_metadata` → generar token.
3. STUDIO → Taller → Centro de clientes → **Conectar Meta**: pegar el token + ID y
   clave secreta de la app. La función canjea el token por uno largo; el token de
   página que sale de ahí no vence. Trae los últimos 90 días al conectar.

Con eso ya llegan cada 5 minutos. **Al instante (opcional):** en la app de Meta →
Webhooks → objeto Page → campo `leadgen`, con la URL y el token de verificación que
muestra «Conexión → Datos del webhook». El webhook queda cerrado (503) hasta que se
conecta con la clave secreta de la app, porque sin ella no se puede comprobar la firma.

## Plan B

Meta → Centro de clientes potenciales → descargar CSV → «Importar CSV». Acepta el
formato de Meta (UTF-16, tabulaciones, prefijos `l:` / `p:`). Si luego el mismo lead
llega por la API, no se duplica.

## Rendimiento

- La carga pide la primera página con el total y el resto de a 4 páginas a la vez.
- Abrir una ficha, cambiar de pestaña, ordenar, buscar y «Ver más» pintan solo su parte
  (`leadPintarPanel`, `leadPintarLista`, `leadPintarTabs`); lo demás usa `leadRedibujar`, que
  conserva los desplazamientos.
- El eco de Realtime de un cambio propio no redibuja, y una ráfaga se junta en un solo redibujo.
- La búsqueda filtra en memoria y dibuja 200 filas como máximo. «Seleccionar todas» marca las
  dibujadas: para abarcar más, primero «Ver todas».

## Límites conocidos

- Los formularios instantáneos de Meta no aceptan archivos: las fotos se piden por
  WhatsApp en el mismo mensaje de confirmación.
- El mensaje se abre en WhatsApp con `wa.me`; ANIMA no envía nada solo.
