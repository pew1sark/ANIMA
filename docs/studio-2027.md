# ANIMA STUDIO · versión 2027

Renovación pedida por SARK el 25 de diciembre de 2026: quitar lo que no se usa,
dejar lo importante, navegación rápida y una app que se sienta viva.

## Menú

| Sección | Pestañas |
|---|---|
| Hoy | Hoy (portada) · Panorama (el antiguo Resumen del Taller) |
| Clientes | Solicitudes (Centro de clientes) · Vínculos |
| Trabajo | Proyectos · Tareas · Cotizador · Calendario |
| Crecer | Anuncios · TikTok · Marketing Machine · Tienda web |
| Dinero | Raíz |
| Mi Alma | Perfil · Portafolio · Trayectoria · Plan |
| Clan / Santuario | igual que antes, solo con plan Pro / Max |

En el celular la barra inferior muestra Hoy, Clientes, Trabajo, Crecer y Dinero;
Mi Alma, Clan y Santuario están en el menú del Alma (arriba a la derecha) y en el
buscador. Ctrl K (o el botón Buscar) abre el buscador de pantallas, trabajos,
vínculos y tareas.

## Hoy: tareas sugeridas y automatizaciones (`assets/js/hoy.js`)

Siete revisiones corren solas al abrir STUDIO, cada 10 minutos y al volver a la
pestaña: solicitudes sin responder, entregas atrasadas o próximas, cotizaciones
de más de 5 días, cobros de trabajos entregados, tareas vencidas, tienda web
(pedidos por despachar, pagos por revisar, stock) y anuncios con alertas fuertes.
Solo leen lo que ya está cargado: no escriben en la base. Cada sugerencia se abre,
se convierte en tarea (abre el editor precargado) o se deja para mañana. Las
revisiones se apagan una por una; la preferencia queda en el navegador.

## Qué se quitó

- Mundo (Árbol, Muro, Huellas Errantes, Crónica, Consejo), LUMBRE (y con ella la
  conexión al Vault de Obsidian), Ritual del Eco, Códice y el "Descubrir" progresivo.
- Pestañas de Mi Alma: Núcleo, Cronología, Insignias, Estadísticas, Memorias y
  Biblioteca. El interruptor de portafolio público pasó a Perfil → Vista pública.
- `assets/js/tienda.js` (panel viejo de Shopify, ya no se cargaba).
- Unas 400 reglas de CSS que no usaba ninguna página.

**No se borró nada de la base.** Las tablas de esas funciones siguen igual.

## Velocidad

- Al abrir se cargan ~600 KB de JS en vez de ~1 MB. Anuncios, TikTok, Marketing
  Machine, Tienda web, Calendario y Panorama se traen después de mostrar la
  pantalla (`cargarNegocio` en `anima.js`).
- El service worker sirve JS/CSS/imágenes desde la caché al instante y los pone al
  día por detrás; las páginas van primero a la red (3 s de paciencia).
  **Por eso, al cambiar un archivo de STUDIO hay que subir su `?v=` en
  `studio.html` y en `sw.js`**, o se verá una carga más tarde.
