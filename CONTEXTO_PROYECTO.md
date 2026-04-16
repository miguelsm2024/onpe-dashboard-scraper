# CONTEXTO VIVO DEL PROYECTO — ONPE Dashboard
> Última actualización: 2026-04-14
> Este documento se actualiza con cada decisión relevante.

---

## 1. PERFIL TÉCNICO DEL PROYECTO

- **Dominio**: Automatización y scraping de datos electorales públicos (ONPE, Perú)
- **Stack actual**: Node.js + Puppeteer (browser automation)
- **Entorno de ejecución**: Windows (XAMPP local), desarrollo en `c:/xampp/htdocs/________ONPE/`
- **Target URL**: `https://resultadoelectoral.onpe.gob.pe/main/resumen`
- **Framework detectado en target**: Angular (Material components: mat-select, mat-option, mat-bottom-sheet)
- **Modo de vista**: Mobile (viewport 768px activa `.version-movil`)

---

## 2. ESTADO ACTUAL DEL CÓDIGO

### Estructura de carpetas
```
________ONPE/
├── CONTEXTO_PROYECTO.md          ← Este documento
└── dashboard-scraper/
    ├── package.json              ← Dependencia: puppeteer ^24.0.0
    ├── index.js                  ← Script principal (Puppeteer, mobile flow)
    ├── EJECUTAR.bat              ← Launcher Windows (copia a disco local)
    ├── diagnostico.js            ← Diagnóstico DOM #1 (exploración general)
    ├── diagnostico2.js           ← Diagnóstico DOM #2 (interacción btn_migapan)
    ├── diagnostico3.js           ← Diagnóstico DOM #3 (bottom-sheet + opciones)
    └── diagnostico4.js           ← Diagnóstico DOM #4 (flujo completo PERÚ→Dep)
```

### Lo que hace el código actual (index.js)
1. Lanza Chromium visible (headless: false) con viewport 768×1365 (ratio 9:16)
2. Navega al dashboard público de resultados ONPE
3. Acepta departamento como parámetro CLI (case insensitive, con/sin tildes)
4. Abre bottom-sheet → selecciona PERÚ → selecciona departamento → clic FILTRAR
5. El browser queda **abierto indefinidamente** para visualización/streaming

### Uso
```bash
node index.js                    # Dashboard general (sin filtro)
node index.js AMAZONAS           # Filtra por AMAZONAS
node index.js lambayeque         # Filtra por LAMBAYEQUE (case insensitive)
node index.js "san martín"       # Filtra por SAN MARTÍN (con tildes)
node index.js "san martin"       # También funciona sin tildes
```

### Técnicas implementadas
- Simulación anti-detección (user-agent, `navigator.webdriver = false`)
- Delays aleatorios humanizados
- Sistema de reintentos con manejo de contextos destruidos
- Espera de estabilización de red + renderizado Angular
- Fallback para clics fallidos (`el.click()` nativo como backup)
- Normalización de departamentos (sin tildes, parcial, case insensitive)
- Selectores CSS robustos (clases/tags, NO IDs auto-generados)
- Modo persistente (browser abierto, proceso vivo con `await new Promise(() => {})`)

---

## 3. DECISIONES DE ARQUITECTURA

| # | Decisión | Justificación | Fecha |
|---|----------|---------------|-------|
| 1 | Puppeteer con `headless: false` | Navegador visible para streaming TikTok Live | Pre-existente |
| 2 | Viewport 768×1365 (9:16) | Formato vertical TikTok; activa `.version-movil` en la web ONPE | Pre-existente |
| 3 | Script monolítico (index.js) | MVP funcional, flujo lineal | Pre-existente |
| 4 | EJECUTAR.bat copia a disco local | Evitar errores de paths largos/Google Drive | Pre-existente |
| 5 | **Navegación via bottom-sheet (mobile)** | A 768px la web ONPE usa `.version-movil` donde mat-selects inline son INVISIBLES; la navegación se hace via `btn_migapan` → `mat-bottom-sheet` → `app-popup-filtro-ubigeo` | 2026-04-14 |
| 6 | **Selectores por clase/tag, NO por ID** | Los IDs de mat-select son auto-generados por Angular (mat-select-0, mat-select-5, etc.) y cambian entre sesiones; usamos selectores estables como `mat-bottom-sheet-container mat-select` | 2026-04-14 |
| 7 | **Flujo jerárquico: Ámbito → Región** | Primer mat-select tiene 3 opciones (TODOS/PERÚ/EXTRANJERO); al seleccionar PERÚ aparecen dinámicamente Región (25 deps), Provincia y Distrito | 2026-04-14 |
| 8 | **Browser persistente** | El browser NO se cierra después de filtrar; queda abierto para visualización continua y futuras búsquedas automáticas desde TikTok Live | 2026-04-14 |
| 9 | **Departamento como argumento CLI** | Se pasa como `process.argv` en la línea de comando; normalización flexible (sin tildes, parcial, case insensitive) | 2026-04-14 |

---

## 4. CONVENCIONES DEL PROYECTO

### Nomenclatura
- **Variables/funciones**: camelCase en español (`delayAleatorio`, `clicHumano`, `filtrarPorDepartamento`)
- **Constantes globales**: SCREAMING_SNAKE_CASE agrupadas en objeto `CONFIG`
- **Logs**: Función centralizada `log(mensaje, tipo)` con iconos emoji y timestamp
- **Comentarios**: En español, con bloques JSDoc para funciones principales

### Estilo de código
- Punto y coma obligatorio
- Comillas simples para strings
- `const` por defecto, `let` solo cuando sea necesario reasignar
- `async/await` (nunca callbacks ni `.then()` anidados)
- Template literals para interpolación

### Commits y ramas
- (Por definir según evolución del proyecto)

---

## 5. PRINCIPIOS INVIOLABLES

1. **Separación de responsabilidades**: Cada función hace una sola cosa bien definida
2. **No duplicación de lógica**: Reutilizar utilidades (`delayAleatorio`, `clicHumano`, `conReintentos`)
3. **Resiliencia ante fallos**: Siempre manejar errores, nunca dejar que un fallo silencioso corrompa el flujo
4. **Configuración centralizada**: Todo valor configurable va en `CONFIG`, nunca hardcodeado en funciones
5. **Logging trazable**: Toda acción significativa se registra con timestamp y categoría
6. **Interacción humanizada**: Delays aleatorios entre acciones, nunca timing robótico
7. **Selectores estables**: Nunca depender de IDs auto-generados; usar clases CSS, tags y estructura DOM

---

## 6. PATRONES DE DISEÑO ADOPTADOS

- **Configuración centralizada** (objeto `CONFIG` único)
- **Retry pattern** (`conReintentos` con backoff adaptativo)
- **Graceful degradation** (fallbacks para selectores, timeout warnings sin crash)
- **Pipeline secuencial** (pasos numerados en ejecución principal)
- **Normalización de entrada** (`normalizarDepartamento` con match flexible)
- **Persistent process** (browser abierto indefinidamente con `await new Promise(() => {})`)

---

## 7. DEPENDENCIAS Y VERSIONES

| Paquete | Versión | Propósito |
|---------|---------|-----------|
| puppeteer | ^24.0.0 | Browser automation (Chromium embebido) |
| Node.js | (por confirmar) | Runtime |

---

## 8. REGLAS DE NEGOCIO Y RESTRICCIONES DEL DOMINIO

### Estructura DOM (Mobile, 768px)
- A 768px, la web ONPE muestra **`.version-movil`** (NO `.version-pc`)
- Los mat-selects inline de `.version-pc` están **completamente ocultos** en mobile
- La navegación mobile usa **`button.btn_migapan`** → abre **`mat-bottom-sheet-container`**
- El bottom-sheet contiene **`app-popup-filtro-ubigeo`** con:
  - Título: "Elige el lugar que deseas ver"
  - mat-select "Ámbito": TODOS | PERÚ | EXTRANJERO
  - Al seleccionar PERÚ → aparecen dinámicamente:
    - mat-select "Región" (25 departamentos)
    - mat-select "Provincia" (cascada)
    - mat-select "Distrito" (cascada)
  - Botón "FILTRAR" (clase `estilo2`) — **obligatorio en mobile**
  - Botón cerrar (clase `cerrar_menu`)

### Jerarquía de ubicación
```
Ámbito (TODOS/PERÚ/EXTRANJERO)
└── Región (25 departamentos)
    └── Provincia (cascada según región)
        └── Distrito (cascada según provincia)
```

### IDs dinámicos (NO confiar en ellos)
- Los mat-select del popup tienen IDs como `mat-select-5`, `mat-select-6`, etc.
- Estos IDs **cambian entre sesiones** y dependen del orden de renderizado Angular
- Siempre usar selectores posicionales: `mat-bottom-sheet-container mat-select` + índice

### Secciones de la página
- Hay **5 secciones `app-seccion-actas-resumen`** en la página
- Cada una tiene su propio `btn_migapan` (breadcrumb independiente)
- Solo interactuamos con la **primera** (índice 0)

### Otros
- La URL **NO cambia** al filtrar (es SPA Angular)
- La red puede tardar en estabilizarse tras cada selección de filtro
- Las opciones de mat-option incluyen un placeholder (ej: "Región") como primera opción

---

## 9. GLOSARIO

| Término | Significado |
|---------|-------------|
| ONPE | Oficina Nacional de Procesos Electorales (Perú) |
| mat-select | Componente dropdown de Angular Material |
| mat-option | Opción individual dentro de un mat-select |
| mat-bottom-sheet | Componente Angular Material que sube desde abajo (popup mobile) |
| app-popup-filtro-ubigeo | Componente Angular custom dentro del bottom-sheet para filtrar ubicación |
| breadcrumb / migapan | Navegación jerárquica de ubicación; en mobile abre bottom-sheet al hacer clic |
| btn_migapan | Clase CSS del botón breadcrumb que abre el bottom-sheet en mobile |
| version-pc / version-movil | Clases CSS que diferencian layout desktop/mobile en la web ONPE |
| cdk-overlay-container | Contenedor Angular CDK donde se renderizan overlays/modales |
| headless | Modo de navegador sin interfaz gráfica (aquí desactivado) |
| ubigeo | Código de ubicación geográfica (departamento/provincia/distrito) en Perú |

---

## 10. DEUDAS TÉCNICAS Y PUNTOS DE FRICCIÓN IDENTIFICADOS

| # | Issue | Severidad | Estado |
|---|-------|-----------|--------|
| 1 | Script monolítico — todo en un solo archivo | Media | Pendiente |
| 2 | Sin gestión de errores granular (todo cae al catch global) | Media | Pendiente |
| 3 | Sin configuración externa (todo hardcodeado en CONFIG) | Baja | Pendiente |
| 4 | EJECUTAR.bat asume ruta fija `%USERPROFILE%\onpe-scraper` | Baja | Pendiente |
| 5 | User-agent hardcodeado — puede quedar desactualizado | Baja | Pendiente |
| 6 | Sin tests | Media | Pendiente |
| 7 | ~~Selectores CSS frágiles (IDs auto-generados)~~ | ~~Alta~~ | **Resuelto** — Ahora usa clases/tags estables |
| 8 | Solo filtra primer sección (5 secciones tienen breadcrumbs independientes) | Baja | Pendiente (por diseño) |
| 9 | Sin integración con TikTok Live (detección de comentarios) | Media | Pendiente (futuro) |
| 10 | Sin soporte para provincia/distrito (solo departamento por ahora) | Media | Pendiente (futuro) |
| 11 | Archivos de diagnóstico (diagnostico*.js) pueden limpiarse | Baja | Pendiente |

---

## 11. REGISTRO DE CAMBIOS

| Fecha | Cambio | Archivos afectados |
|-------|--------|--------------------|
| 2026-04-14 | Creación del documento de contexto vivo | CONTEXTO_PROYECTO.md |
| 2026-04-14 | Diagnóstico DOM #1: exploración general mobile | diagnostico.js |
| 2026-04-14 | Diagnóstico DOM #2: interacción con btn_migapan | diagnostico2.js |
| 2026-04-14 | Diagnóstico DOM #3: bottom-sheet y opciones mat-select | diagnostico3.js |
| 2026-04-14 | Diagnóstico DOM #4: flujo completo PERÚ→departamento→FILTRAR | diagnostico4.js |
| 2026-04-14 | Reescritura completa de index.js: navegación mobile via bottom-sheet, parametrización por departamento, modo persistente, selectores estables | index.js |
| 2026-04-14 | Actualización de contexto con hallazgos DOM y nuevas decisiones de arquitectura | CONTEXTO_PROYECTO.md |
