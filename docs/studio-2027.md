# ANIMA STUDIO · versión 2027

Renovación pedida por SARK el 25 de diciembre de 2026: quitar lo que no se usa,
dejar lo importante, navegación rápida y una app que se sienta viva.

## Menú: moradas con submenús

Ajuste pedido por SARK el mismo día: rediseño de la interfaz manteniendo el
lenguaje de ANIMA, menú ordenado en submenús y el Taller como matriz del trabajo.

| Morada | Submenú | Pestañas |
|---|---|---|
| Taller | Pulso | Pulso (portada) · Resumen · Raíz |
| | Vínculos | Centro de clientes · Vínculos |
| | Obra | Proyectos · Tareas · Cotizador · Calendario |
| | Difusión | Anuncios · TikTok · Marketing Machine · Tienda web |
| Mi Alma | | Identidad · Portafolio · Trayectoria · Forma |
| Clan / Santuario | | igual que antes, solo con plan Pro / Max |

En la barra lateral cada morada se despliega con sus submenús (se recuerda si el
Alma la cierra). En el celular la barra inferior muestra Pulso, Vínculos, Obra,
Difusión y Mi Alma; Clan y Santuario están en el menú del Alma y en el buscador.
Ctrl K (o Buscar) abre el buscador de pantallas, trabajos, vínculos y tareas.

## Pulso del Taller (`assets/js/hoy.js`)

- **Flujo del Taller:** cuántos trabajos hay en cada tramo, de la solicitud al cobro
  (Solicitudes · Cotizando · Aprobado · En producción · Revisión · Entregado · Por cobrar).
- **Lo que pide tu Taller:** sugerencias que se abren, se vuelven tarea o se dejan para mañana.
- **Rituales del Taller:** siete revisiones que corren solas al abrir STUDIO, cada
  10 minutos y al volver a la pestaña: solicitudes sin responder, entregas
  atrasadas o próximas, cotizaciones de más de 5 días, cobros de trabajos
  entregados, tareas vencidas, tienda web y anuncios con alertas fuertes. Solo leen
  lo que ya está cargado: no escriben en la base. Se apagan una por una.

## Qué se quitó

- Mundo (Árbol, Muro, Huellas Errantes, Crónica, Consejo), LUMBRE (y con ella la
  conexión al Vault de Obsidian), Ritual del Eco, Códice y el "Descubrir" progresivo.
- Pestañas de Mi Alma: Núcleo, Cronología, Insignias, Estadísticas, Memorias y
  Biblioteca. El interruptor de portafolio público pasó a Identidad → Vista pública.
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
