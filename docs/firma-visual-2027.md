# Firma visual de ANIMA STUDIO (2027)

Pedido de SARK (27 dic 2026): la interfaz y los menús se veían genéricos.
Se rediseña cómo se ve, sin tocar estructura, nombres ni funciones.

Todo vive en `assets/css/firma.css`, que se carga después de `studio.css` y
`hoy.css`. Quitar esa línea de `studio.html` devuelve el aspecto anterior.

## Materia

| Token | Valor | Uso |
|---|---|---|
| `--muro` | `#f3f0e9` | fondo: muro encalado con grano (SVG de ruido al 7 %) |
| `--papel` | `#fffdf8` | tarjetas, píldoras, campos |
| `--tinta` | `#16130e` | texto y estado activo (negro cálido) |
| `--grafito` / `--niebla` | `#6b6458` / `#a39b8c` | texto secundario |
| `--oro` / `--oro-hondo` | `#cfa457` / `#7a571c` | marca; `--oro-vivo` es el degradado del botón dorado |

Los tokens antiguos (`--bg`, `--text`, `--gold`, `--line`…) apuntan a estos.

## Pigmento por submenú

Cada submenú tiene su color y lo presta a todo lo que lo nombra mediante
`data-sec` (menú lateral, rótulo, pestañas, barra inferior, contadores, foco).
`<html data-sec>` lleva el del lugar actual: tiñe la luz del fondo y la línea
de la barra superior.

| Submenú | Pigmento |
|---|---|
| Taller (morada) | `#c08a2a` |
| Pulso | `#cf861c` ámbar |
| Vínculos | `#c4493a` bermellón |
| Obra | `#2c7a63` pátina |
| Difusión | `#3a5bc0` ultramar |
| Mi Alma | `#7a4cc2` violeta |
| Clan | `#b5417a` frambuesa |
| Santuario | `#45698c` pizarra |
| Creador (Consola) | `#9a7430` |

No se mezcla con los colores de etapas de `dashboard.js`.

## Firma del estado activo

En toda la app lo elegido es **tinta + un trazo de pigmento**: ítem del menú
(barra interna de pigmento y nodo que late), chips y segmentos (raya inferior),
pestañas (el trazo). Los marcadores son cuadrados, como los íconos pixel 9×9.

## Componentes

- **Menú lateral**: cada morada con loseta de pigmento; los submenús cuelgan de
  un hilo con nodos cuadrados y rombos por sección.
- **Pestañas del submenú**: un solo trazo que viaja entre pestañas
  (`colocarTrazo()` en `anima.js`); en el teléfono es una ficha de tinta que se
  desliza. Sin JS queda el subrayado de antes.
- **Sellos** (`.pill`): radio 6, marcador cuadrado, borde interior del color.
- **Chips y filtros**, **segmentos**, **pestañas internas**: misma regla.
- **Barra inferior**: muelle flotante; el submenú elegido llena su cápsula
  con su pigmento.
- **Botones**: tinta con brillo interior; dorado con barrido de luz al pasar.

## Movimiento

Curva `cubic-bezier(.22,.61,.36,1)`. Vivo pero quieto: el nodo activo late,
la línea de la barra superior fluye despacio, el sello de la marca brilla cada
9 s, el trazo se desliza (.42 s). `prefers-reduced-motion` apaga todo eso.
Los redibujos silenciosos (PR #136) no animan nada: el trazo se queda quieto.
