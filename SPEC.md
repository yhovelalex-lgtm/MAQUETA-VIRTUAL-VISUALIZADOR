# SPEC.md — Contrato Maestro de Arquitectura (`BIM.AR` / Maqueta Virtual Visualizador)

## 1. Visión General del Sistema

**Maqueta Virtual Visualizador (`BIM.AR`)** es una plataforma gratuita de publicación arquitectónica que transforma modelos BIM de Autodesk Revit (`.rvt` separados por especialidad o vínculo: Arquitectura, Estructuras, Instalaciones, etc.) en **maquetas virtuales interactivas a escala**, accesibles instantáneamente desde cualquier teléfono móvil escaneando un código QR impreso en láminas, paneles de entrega o portafolios.

El sistema separa estrictamente dos entornos desacoplados por contratos JSON y activos `.glb` estáticos:

1. **`viewer/` (Frontend Público 100% Estático — Cloudflare Pages):**
   - Cero bundlers, cero paso de compilación (`Build command: none`, `Build output directory: viewer`).
   - Basado en HTML5, CSS3 editorial y ES Modules nativos mediante `<script type="importmap">` consumiendo **Three.js `v0.170.0`** y **`qrcodejs`** desde CDN estable.
   - Rutas **100% relativas** (`./css/...`, `./js/...`, `./models/...`) para operar de forma idéntica en un servidor local y en subrutas o dominios de Cloudflare Pages.
2. **`publisher/` (Motor Local de Publicación BIM — Node.js 20+):**
   - Ejecutado localmente en la estación de trabajo del arquitecto (sin costos de backend en la nube 24/7).
   - Conecta con **Autodesk Platform Services (APS)** para traducir vínculos `.rvt` a `.glb` comprimidos con **Draco**, escribe los activos y manifiestos directamente en `viewer/models/<proyecto>/` y genera el código QR PNG listo para diagramación.

---

## 2. Estructura Maestra del Repositorio

```text
.
├── .gitignore                  # Ignorar node_modules, publisher/.env, archivos temporales
├── SPEC.md                     # Contrato maestro de los 4 lotes y esquemas JSON
├── publisher/                  # [Reservado Lote 3 y 4] Backend local Node 20+ (APS + GLB Draco + QR)
│   └── README.md               # Marcador indicando que se implementará en Lote 3
└── viewer/                     # Carpeta 100% estática para Cloudflare Pages (Build output: viewer)
    ├── index.html              # Portal editorial de proyectos + modal QR descargable
    ├── visor.html              # Visor móvil 3D / AR (?p=nombre-proyecto)
    ├── assets/                 # Visuales arquitectónicos locales para Hero y láminas del portal
    ├── css/
    │   ├── theme.css           # Tokens visuales, tipografía y grilla arquitectónica vertical
    │   ├── portal.css          # Layout editorial del portal
    │   └── visor.css           # HUD minimalista translúcido mobile-first (compatible DOM Overlay)
    ├── js/
    │   ├── portal.js           # Carga catalog.json, slider hero, grilla y modal QR PNG
    │   ├── sceneManager.js     # Escena Three.js, luces de estudio, ShadowMaterial, Iso/Persp
    │   ├── modelLoader.js      # Carga GLB Draco o demo procedural + alineación global masterBox
    │   ├── toolsController.js  # Estilos (Clay/Especialidad/Texturas), Cortes X/Y/Z, Despiece
    │   └── arController.js     # Cámara AR (WebXR Hit-Test + DOM Overlay + iOS USDZ + QR/WebView)
    └── models/
        ├── catalog.json        # Índice maestro de proyectos para el portal
        └── demo-pabellon/
            └── manifest.json   # Contrato de especialidades del proyecto de prueba
```

---

## 3. Sistema de Diseño Editorial (`viewer/css/theme.css`)

Tanto el Portal como el HUD del Visor comparten una identidad editorial arquitectónica oscura, sobria y de alto contraste:

| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--bg-primary` | `#272727` | Fondo grafito mate principal (Portal y escena 3D) |
| `--bg-deep` | `#1D1D1D` | Rail lateral, tarjetas técnicas oscuras y caras interiores de corte (`BackSide`) |
| `--bg-glass` | `rgba(29, 29, 29, 0.86)` | Paneles flotantes del HUD del visor con `backdrop-filter: blur(12px)` |
| `--accent-gold` | `#C5A47E` | Dorado arena/champán para índices (`01`), sliders, iconos SVG, bordes activos y CTAs |
| `--accent-gold-hover` | `#D8BA97` | Estado hover de botones píldora e interactivos dorados |
| `--text-primary` | `#FFFFFF` | Titulares y valores activos |
| `--text-secondary` | `#9E9E9E` | Subtítulos, cotas y metadatos técnicos |
| `--grid-line` | `rgba(255, 255, 255, 0.055)` | 4 líneas verticales fijas de `1px` que dividen el viewport en columnas arquitectónicas |

- **Tipografía:**
  - `'Oswald', sans-serif` (`300, 400, 500`) en **MAYÚSCULAS** con `letter-spacing: 0.22em` a `0.34em` para títulos, navegación, botones y numeración.
  - `'Montserrat', sans-serif` (`300, 400, 600`) para cuerpo editorial, fichas técnicas y valores de sliders.
- **Componentes identitarios:**
  - **Rail lateral izquierdo fijo** (`~100px` en escritorio, compacto en móvil) con logotipo `BIM.AR`, contador (`01` en `#C5A47E` + `/ NN` en `#6E6E6E`), filete vertical y rótulo rotado `ARQUITECTURA · MAQUETA`.
  - **Marcas de agua tipográficas** de gran escala (`clamp(5rem, 13vw, 12rem)`, `rgba(255,255,255,0.025)`).
  - **CTAs píldora** (`border-radius: 999px`, fondo `#C5A47E`, texto blanco en `Oswald`) e **iconografía SVG inline** de trazo fino (`stroke-width: 1.25`, `#C5A47E`).

---

## 4. Contratos de Datos JSON

### 4.1 Índice del Portal (`viewer/models/catalog.json`)

Consumido por `viewer/js/portal.js` y como índice de respaldo en `viewer/visor.html`.

```json
{
  "projects": [
    {
      "id": "demo-pabellon",
      "index": "01",
      "title": "PABELLÓN MODULAR DEMO",
      "subtitle": "Maqueta interactiva de validación por especialidades BIM",
      "category": "ARQUITECTURA",
      "scale": "1:100",
      "location": "Puno, Perú",
      "disciplines": ["ARQ", "EST", "MEP"],
      "manifest": "./models/demo-pabellon/manifest.json"
    }
  ]
}
```

**Reglas del contrato `catalog.json`:**
- `id` (`string`, kebab-case único): Identificador de ruta usado en `?p=<id>` y nombre de carpeta bajo `viewer/models/<id>/`.
- `index` (`string`, 2 dígitos): Numeración editorial mostrada en el rail lateral y en las tarjetas (`"01"`, `"02"`, ...).
- `scale` (`string`): Escala nominal de maqueta mostrada en ficha (`"1:100"`, `"1:50"`, etc.).
- `disciplines` (`string[]`): Códigos cortos de vínculos disponibles para previsualización rápida en el portal.
- `manifest` (`string`): Ruta **relativa** a `viewer/` hacia el `manifest.json` del proyecto.

### 4.2 Manifiesto de Proyecto por Especialidades (`viewer/models/<id>/manifest.json`)

Consumido por `viewer/visor.html` (`modelLoader.js`, `toolsController.js` y `arController.js`).

```json
{
  "id": "demo-pabellon",
  "title": "PABELLÓN MODULAR DEMO",
  "defaultScale": 100,
  "usdz": null,
  "disciplines": [
    { "code": "ARQ", "name": "Arquitectura", "file": "procedural", "color": "#EAE4DA", "ghostOpacity": 0.42, "explodeOrder": 1 },
    { "code": "EST", "name": "Estructuras", "file": "procedural", "color": "#7A8490", "ghostOpacity": 1.0, "explodeOrder": 0 },
    { "code": "MEP", "name": "Instalaciones", "file": "procedural", "color": "#C5A47E", "ghostOpacity": 1.0, "explodeOrder": 2 }
  ]
}
```

**Reglas del contrato `manifest.json`:**
- `defaultScale` (`number`): Denominador de la escala física inicial para AR en Lote 2 (`100` equivale a escala `1:100`, factor `0.01`).
- `usdz` (`string | null`, opcional para Lote 2/3): Ruta relativa opcional a un paquete `.usdz` pregenerado; si es `null` o no está definido, el Lote 2 podrá generarlo en memoria con `USDZExporter`.
- `disciplines[]`:
  - `code` (`string`): Código corto de vínculo (`"ARQ"`, `"EST"`, `"MEP"`, `"SAN"`, `"ELE"`, etc.).
  - `name` (`string`): Nombre legible en UI.
  - `file` (`string`): `"procedural"` (solo para la maqueta integrada de validación) o ruta relativa/nombre del archivo `.glb` comprimido con Draco dentro de la carpeta del proyecto (ej. `"./models/mi-proyecto/ARQ.glb"` o `"ARQ.glb"` resuelto respecto al `manifest.json`).
  - `color` (`string` hex): Color sólido de la disciplina en el estilo `ESPECIALIDAD` e indicador cromático de su chip.
  - `ghostOpacity` (`number`, `0.0–1.0`): Opacidad aplicada en estilo `ESPECIALIDAD` cuando la disciplina actúa como envolvente fantasma (`< 1.0`, típicamente `ARQ = 0.42` cuando `EST` o `MEP` están visibles).
  - `explodeOrder` (`number`, entero `>= 0`): Orden de desplazamiento vertical en la herramienta `DESPIECE` (`0` permanece apoyado en `Y = 0`).

---

## 5. Invariantes Espaciales y Contratos de Módulos JS (`viewer/js/`)

### 5.1 Jerarquía del Grafo de Escena (Invariante Lote 1 → Lote 2)

```text
THREE.Scene
 ├── HemisphereLight + DirectionalLight (estudio + sombras PCFSoftShadowMap)
 └── maquetteRoot (THREE.Group)            <-- Ancla física para mesa AR (posición + escala 1:N en Lote 2)
      ├── shadowFloor (THREE.Mesh)         <-- PlaneGeometry en Y = 0 con THREE.ShadowMaterial({ opacity: 0.34 })
      └── modelContainer (THREE.Group)     <-- Alineado UNA SOLA VEZ mediante masterBox
           ├── THREE.Group [code="EST"]    <-- Desplazado en Y según explodeOrder * factor
           ├── THREE.Group [code="ARQ"]
           └── THREE.Group [code="MEP"]
```

### 5.2 Regla Inquebrantable de Alineación `masterBox`
Los vínculos exportados desde Revit comparten un origen de proyecto/coordenadas compartidas. Por tanto:
1. **Jamás** se centra ni apoya en `Y = 0` cada especialidad por separado (causaría desalineación entre columnas, muros y ductos).
2. Todos los grupos de especialidades se cargan en `modelContainer` respetando sus coordenadas originales en metros (`1 unidad Three.js = 1 metro`).
3. Con `modelContainer.position.set(0, 0, 0)`, se calcula una única caja envolvente maestra `masterBox = new THREE.Box3().setFromObject(modelContainer)`.
4. Se traslada únicamente `modelContainer.position` a `(-center.x, -masterBox.min.y, -center.z)`, dejando la huella centrada en `(0, 0)` y la cota inferior exacta apoyada sobre `Y = 0` (`shadowFloor`).

### 5.3 Cortes Seccionales Macizos, Transformación `maquetteRoot.matrixWorld` y Presupuesto Móvil
- **Aristas técnicas (`EdgesGeometry`):** Umbral de `28°`, color `#1D1D1D`, opacidad `0.24`. Se generan automáticamente **solo si** el conteo total de triángulos del proyecto es `< 150,000` para proteger la fluidez en GPUs móviles.
- **Cortes X / Y (Planta) / Z sincronizados con AR:** Los 3 planos locales se calculan en el espacio de `maquetteRoot` (incorporando el centrado de `modelContainer` y el desplazamiento vertical de `DESPIECE`) y se proyectan a coordenadas de mundo mediante `maquetteRoot.updateMatrixWorld(true)` y `worldPlane.copy(localPlane).applyMatrix4(maquetteRoot.matrixWorld)` (con margen `+2%` al `100%`). Así los cortes siguen alineados exactamente con los muros tras posar, escalar (`1:50`–`1:500`) o rotar (`0°–360°`) la maqueta sobre una mesa física.
- **Relleno de sección (`BackSide` Poché):** Cada malla sólida no vidriada referencia su misma `BufferGeometry` en un nodo hijo `side: THREE.BackSide` con material mate oscuro `#1D1D1D` (`roughness: 1`, `polygonOffset: true`). Este pase permanece sincronizado con transformaciones, visibilidad por especialidad y despiece, y se desactiva en vidrios o cuando `ARQ` entra en modo fantasma (`opacity < 1`).

### 5.4 Contrato de Integración AR (`viewer/js/arController.js`)
Firma activa consumida por `visor.html`:

```js
export function initAR({
  renderer,          // THREE.WebGLRenderer (xr.enabled = true)
  scene,             // THREE.Scene
  maquetteRoot,      // THREE.Group (ancla física en mesa: posición, rotación Y y escala 1:N)
  modelContainer,    // THREE.Group (contenedor de disciplinas alineadas por masterBox)
  overlayEl,         // HTMLElement (#visor-overlay para WebXR dom-overlay)
  onUpdateClipping,  // () => void (recalcula planos de corte vía maquetteRoot.matrixWorld)
  sceneMgr,          // Controlador de escena (setARBackgroundMode + updateShadowForAR + onTick)
  manifest           // Objeto manifest.json activo (defaultScale / id)
})
```

**Eventos y Garantías del Módulo AR:**
- **Protección `beforexrselect`:** Todos los paneles, chips, botones y sliders dentro de `#visor-overlay` interceptan el evento `beforexrselect` ejecutando `event.preventDefault()` (además de guarda temporal táctil) para impedir que manipular herramientas del HUD dispare un `select` XR que reubique la maqueta por error.
- **Sombra realista a escala (`updateShadowForAR`):** `sceneManager.js` reajusta el frustum y `normalBias` de la luz direccional principal al radio escalado y posición de `maquetteRoot` sobre la mesa, manteniendo sombras de contacto nítidas sobre `shadowFloor` incluso a escalas `1:200` o `1:500`.
- **Exportación limpia iOS (`buildUSDZArrayBuffer`):** Clona únicamente los `THREE.Mesh` primarios visibles con su estilo activo (`Clay`, `Especialidad` o `Texturas`) y despiece actual, excluyendo `LineSegments` y mallas auxiliares `BackSide` incompatibles con USDZ, y lanza AR Quick Look vía `<a rel="ar" download="<id>.usdz"><img/></a>`.

---

## 6. Plan Maestro por Lotes Secuenciales

### Lote 0 — Especificación y Cimientos del Repositorio ✅ *[COMPLETADO]*
- Creación de `SPEC.md` maestro, `.gitignore` y marcador `publisher/README.md`.
- Congelación de contratos `catalog.json`, `manifest.json` y firmas entre módulos ES.

### Lote 1 — Portal Editorial + Visor 3D Isométrico Completo ✅ *[COMPLETADO]*
- **Portal (`viewer/index.html`, `portal.css`, `portal.js`):** Diseño editorial estilo `go.arch` con esquina superior izquierda escalonada, Hero arquitectónico full-screen, sección `SOBRE EL SISTEMA` en 3 columnas sobre grilla vertical, tira de 4 láminas verticales `CATÁLOGO PROYECTOS` y modal generador de QR con descarga PNG y copiado de URL hacia `visor.html?p=<id>`.
- **Visor 3D Mobile-First (`viewer/visor.html`, `visor.css`, `sceneManager.js`, `modelLoader.js`, `toolsController.js`):**
  - `> 85%` del viewport libre en móvil al abrir; panel inferior colapsado expandible con un toque.
  - Carga GLB Draco + generador procedural del **Pabellón Modular Demo** (`~14m × 10m × 7m`, 2 niveles en `EST`, `ARQ`, `MEP`) alineado globalmente con `masterBox`.
  - Cámara inicial Ortográfica Isométrica real `(1, 1, 1)`, conmutador `ISO / PERSP` preservando `controls.target`, vistas rápidas (`ISO`, `PLANTA`, `ALZADO`, `RESET`), 3 estilos (`MAQUETA BLANCA`, `ESPECIALIDAD` con rayos X en `ARQ`, `TEXTURAS`), cortes X/Y/Z macizos `#1D1D1D`, `DESPIECE` vertical y chips por especialidad.

### Lote 2 — Cámara AR sobre Mesa Vacía (Android WebXR + iPhone USDZ) ✅ *[COMPLETADO]*
- **WebXR `immersive-ar` (Android / Chrome):**
  - Sesión `immersive-ar` con `requiredFeatures: ['hit-test']` y `optionalFeatures: ['dom-overlay']` sobre `#visor-overlay`, fondo transparente (`scene.background = null`, `setClearAlpha(0)`) y `OrbitControls` desactivados durante la sesión.
  - Retícula arquitectónica en `#C5A47E` (doble anillo + cruz axial XZ) con píldora de estado dinámica (*"Apunta a una mesa iluminada..."* → *"Toca la mesa para posar la maqueta"*), anclaje con `select` y botón `REUBICAR`.
  - Protección `beforexrselect` en todo el HUD, sombra de contacto realista sobre `shadowFloor` escalada en vivo, botones rápidos de escala física (`1:50`, `1:100`, `1:200`, `1:500`), slider de rotación sobre mesa (`0°–360°`), cortes X/Y/Z sincronizados vía `maquetteRoot.matrixWorld` y botón `SALIR AR` con restauración íntegra del visor 3D.
- **Respaldo Nativo iPhone / iPad Safari (`USDZExporter` + AR Quick Look):**
  - Detección de iOS e iPadOS (`MacIntel` + `maxTouchPoints > 1`), clonado selectivo en memoria de `THREE.Mesh` visibles (respetando vínculos encendidos, despiece y estilo visual, excluyendo `LineSegments` y mallas `BackSide`), escalado arquitectónico y disparo directo de AR Quick Look mediante `<a rel="ar">` con `<img>` hijo invisible y limpieza de memoria.
- **Navegadores Integrados (WebViews) y Escritorio PC:**
  - Detector de WebViews sociales (WhatsApp, Instagram, Facebook, Messenger, TikTok) con modal editorial y botón `COPIAR ENLACE` hacia Chrome/Safari.
  - Modal QR compacto en escritorio para escanear la maqueta actual desde el celular y proyectarla sobre la mesa.

### Lote 3 — Publicador Local Autodesk APS (`publisher/` Core Node.js 20+)
- Inicialización de paquete Node.js 20+ (`publisher/package.json`, `publisher/.env.example`).
- Pipeline automatizado por línea de comandos:
  1. Autenticación OAuth 2.0 (`client_credentials`) con Autodesk Platform Services (`APS_CLIENT_ID`, `APS_CLIENT_SECRET`).
  2. Creación/uso de bucket temporal OSS, subida de archivos `.rvt` por vínculo (`ARQ.rvt`, `EST.rvt`, `MEP.rvt`).
  3. Disparo y monitoreo de trabajo Model Derivative API y conversión de geometría/materiales a `.glb` normalizado en metros.
  4. Post-procesado con `@gltf-transform/core` (dedup, weld, prune y compresión de malla **Draco**) reduciendo el tamaño de descarga móvil en un `70%–90%`.
  5. Escritura automática de `viewer/models/<slug>/*.glb`, generación de `manifest.json`, inserción/actualización en `viewer/models/catalog.json` y renderizado de `qr-<slug>.png` con URL pública configurada.

### Lote 4 — Gestión de Catálogo, Auditoría QA y Publicación Continua
- Asistente interactivo / UI local en `publisher/` para administrar proyectos publicados (crear, editar metadatos/escalas/colores, reordenar índices `01..NN`, eliminar proyectos antiguos).
- Validador técnico pre-publicación: conteo de triángulos por especialidad, peso total en MB para redes móviles 4G, verificación de coordenadas compartidas (`masterBox` outlier check) y servidor de previsualización local integrado.
- Automatización opcional de despliegue hacia Cloudflare Pages (`git commit/push` o `wrangler pages deploy ../viewer`).
