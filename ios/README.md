# ANIMA para iOS — widget

Widget de pantalla de inicio (WidgetKit + SwiftUI, iOS 17+) para ANIMA COMPANY.
Minimalista, configurable y de solo lectura.

## Qué muestra

Mantén presionado el widget → **Editar widget**:

| Opción | Valores |
|---|---|
| Qué mostrar | **Panel general** · Clientes · Ventas · Proyectos · Actividades |
| Acento | Grafito · Ámbar · Salvia · Cielo |
| Mostrar lista | sí / no (solo tamaño grande) |

El **Panel general** es el monitoreo: de cada módulo sube la cifra que pide
atención (deuda, tareas vencidas) o, si no hay, la principal.

Tamaños: pequeño (una cifra + una nota), mediano (cifra principal + 3 secundarias),
grande (+ lista: quién compra más, tareas por vencer, proyectos en curso…).
Tocarlo abre `animatsc.com/app/` (la plataforma no tiene router: no hay enlace
profundo a un módulo todavía).

## Cómo obtiene los datos

Sin migraciones ni endpoints nuevos: llama a `resumen_modulo(p_company, p_modulo)`
(la misma función de los resúmenes de la web) con el JWT de la persona. Qué ve lo
decide RLS y el nivel de rol (`has_company_level(…, 40)`), como en la web. La app
solo inicia sesión y elige la empresa; la sesión vive en el Keychain compartido y
el widget la renueva solo. Refresca cada ~30 min (iOS decide el momento exacto).

## Instalarlo en tu iPhone

Necesitas un **Mac con Xcode 15+**, tu iPhone (iOS 17+) y un Apple ID. Con el
ID gratuito la app dura 7 días y hay que reinstalarla; con Apple Developer
(US$99/año) dura un año y se puede repartir por TestFlight.

1. `cd ios && ./instalar.sh` — la primera vez crea `Config.xcconfig` y se detiene.
2. Complétalo: host y clave anónima de **staging** (Supabase → Settings → API),
   tu Team ID y un identificador propio (`ANIMA_BUNDLE_PREFIX`, `ANIMA_APP_GROUP`).
3. `./instalar.sh` otra vez: instala XcodeGen si falta, genera `ANIMA.xcodeproj` y lo abre.
4. En Xcode elige tu iPhone, ▶. En el teléfono: Ajustes → General → VPN y gestión
   de dispositivos → confiar en tu perfil.
5. Abre ANIMA, inicia sesión, elige la empresa. Pantalla de inicio → mantén
   presionado → **+** → ANIMA → tamaño. Mantenla sobre el widget → Editar widget
   para cambiar qué muestra.

Si Xcode se queja de las capacidades, entra al target → Signing & Capabilities y
confirma que **App Groups** y **Keychain Sharing** están en ambos targets.

## Reglas

- Apunta a **staging**. Producción solo si SARK lo pide.
- `Config.xcconfig` no se versiona (entra en `.gitignore`). La clave anónima es
  pública por diseño, pero el repo no lleva claves de ningún ambiente.
- Verificado solo por lectura: este código se escribió sin Xcode a mano; el primer
  build en un Mac puede pedir ajustes menores.

## CarPlay y Siri (proyectos de STUDIO)

La app también muestra, en la pantalla del auto, el estado de los proyectos del
Taller de ANIMA STUDIO (tabla `projects`; RLS devuelve solo los de tu Alma).
Es solo lectura y no necesita migraciones.

- **Pantalla CarPlay** (`AnimaApp/CarPlay/`): pestaña *Panel* (proyectos por etapa
  y cuántos tienen la entrega vencida) y pestaña *Proyectos* (activos, vencidos
  primero; al tocar uno se ve su ficha).
- **Siri** (`AnimaApp/Siri.swift`): «Estado de mis proyectos en ANIMA» lo lee en
  voz alta. Funciona en CarPlay y en el iPhone **sin** permiso de Apple.

### Lo que depende de Apple

CarPlay solo muestra apps con un *entitlement* aprobado por categoría, y no hay
una de «dashboard». La más cercana es **Driving Task**: se pide en
developer.apple.com/contact/carplay y la aprobación no está garantizada.

- **Probar sin aprobación:** agrega `com.apple.developer.carplay-driving-task`
  (`<true/>`) a `AnimaApp/AnimaApp.entitlements` y abre el simulador de CarPlay
  (Simulator → I/O → External Displays → CarPlay). No se agrega por defecto
  porque Xcode no firma para un iPhone real con un entitlement sin aprobar.
- **En el auto:** cuando Apple lo apruebe, el mismo entitlement va en el perfil de
  aprovisionamiento.

Verificado solo por lectura: sin Mac ni Xcode a mano; el primer build puede pedir
ajustes menores (frases de Siri en español, nombres de plantillas CarPlay).
