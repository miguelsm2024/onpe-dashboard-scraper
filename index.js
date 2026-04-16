/**
 * =============================================================================
 * ONPE Dashboard - Automatización de Navegación con Puppeteer (Mobile)
 * =============================================================================
 *
 * Script que simula la interacción humana con el dashboard público de
 * resultados electorales de la ONPE (Perú) en viewport mobile (9:16).
 *
 * URL objetivo: https://resultadoelectoral.onpe.gob.pe/main/resumen
 *
 * Uso:
 *   node index.js                    → Muestra el dashboard general (sin filtro)
 *   node index.js AMAZONAS           → Filtra por departamento AMAZONAS
 *   node index.js lambayeque         → Filtra por LAMBAYEQUE (case insensitive)
 *   node index.js "san martín"       → Filtra por SAN MARTÍN (con espacios/tildes)
 *
 * Flujo mobile (viewport 768x1365):
 *   1. Abre navegador visible con viewport 9:16
 *   2. Navega al dashboard y espera estabilización Angular
 *   3. Clic en btn_migapan (breadcrumb) → abre bottom-sheet
 *   4. Selecciona "PERÚ" en Ámbito → aparecen Región/Provincia/Distrito
 *   5. Selecciona el departamento en Región
 *   6. Clic en "FILTRAR" → bottom-sheet se cierra, dashboard se actualiza
 *   7. Browser queda ABIERTO para visualización continua (streaming)
 *
 * Estructura DOM (mobile):
 *   - .version-movil es la vista activa a 768px
 *   - .btn_migapan son botones de breadcrumb (abren bottom-sheet)
 *   - mat-bottom-sheet-container contiene app-popup-filtro-ubigeo
 *   - Dentro del popup: mat-selects dinámicos (Ámbito, Región, Provincia, Distrito)
 *   - Botón "FILTRAR" (clase "estilo2") aplica la selección
 *   - Los IDs de mat-select son dinámicos — NO se hardcodean
 * =============================================================================
 */

const puppeteer = require('puppeteer');

// =============================================================================
// CONFIGURACIÓN
// =============================================================================

const CONFIG = {
  URL_OBJETIVO: 'https://resultadoelectoral.onpe.gob.pe/main/resumen',
  // Proporción basada en captura enviada por usuario (ej: 465x866) pero responsiva
  VIEWPORT: { width: 465, height: 866 },

  DELAY: {
    MIN: 500,
    MAX: 1500,
    FAST: 100,
    ENTRE_BUSQUEDAS: 15000,
    POST_FILTRAR: 5000,
  },

  TIMEOUT: {
    NAVEGACION: 60000,
    SELECTOR: 15000,
    RED_IDLE: 10000,
    BOTTOM_SHEET: 10000,
    OPCIONES: 10000,
  },

  // Selectores CSS basados en análisis del DOM real (mobile)
  // Ninguno usa IDs auto-generados — todos son clases/tags estables
  SELECTORES: {
    BREADCRUMB: '.version-movil .btn_migapan',
    BOTTOM_SHEET: 'mat-bottom-sheet-container',
    POPUP_FILTRO: 'mat-bottom-sheet-container app-popup-filtro-ubigeo',
    MAT_SELECT_EN_POPUP: 'mat-bottom-sheet-container mat-select',
    OPCIONES: 'mat-option',
    BTN_FILTRAR: 'mat-bottom-sheet-container button.estilo2',
    BTN_CERRAR_POPUP: 'mat-bottom-sheet-container button.cerrar_menu',
  },

  // Lista canónica de departamentos para normalización y validación
  DEPARTAMENTOS: [
    'AMAZONAS', 'ÁNCASH', 'APURÍMAC', 'AREQUIPA', 'AYACUCHO',
    'CAJAMARCA', 'CALLAO', 'CUSCO', 'HUANCAVELICA', 'HUÁNUCO',
    'ICA', 'JUNÍN', 'LA LIBERTAD', 'LAMBAYEQUE', 'LIMA',
    'LORETO', 'MADRE DE DIOS', 'MOQUEGUA', 'PASCO', 'PIURA',
    'PUNO', 'SAN MARTÍN', 'TACNA', 'TUMBES', 'UCAYALI',
  ],
};

// =============================================================================
// UTILIDADES
// =============================================================================

/**
 * Delay aleatorio entre min y max milisegundos (humanización).
 */
function delayAleatorio(min = CONFIG.DELAY.MIN, max = CONFIG.DELAY.MAX) {
  const ms = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Logger centralizado con timestamp e iconos por categoría.
 */
function log(mensaje, tipo = 'INFO') {
  const timestamp = new Date().toLocaleTimeString('es-PE');
  const iconos = {
    INFO: '📋',
    OK: '✅',
    CLICK: '🖱️',
    ESPERA: '⏳',
    ERROR: '❌',
    WARN: '⚠️',
    FILTRO: '🔍',
  };
  console.log(`[${timestamp}] ${iconos[tipo] || '📋'} [${tipo}] ${mensaje}`);
}

/**
 * Espera estabilización de red (no más requests pendientes).
 */
async function esperarEstabilizacionRed(page) {
  try {
    await page.waitForNetworkIdle({ idleTime: 1500, timeout: CONFIG.TIMEOUT.RED_IDLE });
    log('Red estabilizada', 'OK');
  } catch {
    log('Timeout de red alcanzado, continuando...', 'WARN');
  }
}

/**
 * Espera que Angular termine de renderizar app-root.
 */
async function esperarAngularListo(page) {
  log('Esperando que Angular termine de renderizar...', 'ESPERA');
  try {
    await page.waitForFunction(() => {
      const appRoot = document.querySelector('app-root');
      return appRoot && appRoot.children.length > 0 && appRoot.innerHTML.length > 100;
    }, { timeout: 20000 });
    log('Angular renderizado', 'OK');
  } catch {
    log('Timeout esperando Angular, continuando...', 'WARN');
  }
  await delayAleatorio(2000, 3500);
}

/**
 * Hace clic en un elemento con delay humanizado.
 * Usa evaluate para asegurar que funcione incluso si el elemento está oculto (stealth).
 */
async function clicHumano(elementHandle, descripcion = '') {
  await delayAleatorio(100, 400);
  try {
    // Forzamos clic vía JS para que funcione en modo oculto/stealth
    await elementHandle.evaluate(el => el.click());
  } catch {
    await elementHandle.click().catch(() => {});
  }
  log(`Clic en: ${descripcion}`, `CLICK`);
}

/**
 * Reintentos con manejo de contexto destruido (DOM re-renderizado por Angular).
 */
async function conReintentos(fn, descripcion, maxIntentos = 3) {
  for (let intento = 1; intento <= maxIntentos; intento++) {
    try {
      return await fn();
    } catch (error) {
      const esContexto = error.message.includes('context') || error.message.includes('detached');
      if (intento < maxIntentos) {
        log(`Error en "${descripcion}" (intento ${intento}/${maxIntentos}): ${error.message.substring(0, 80)}`, 'WARN');
        await delayAleatorio(esContexto ? 3000 : 1000, esContexto ? 5000 : 2000);
      } else {
        throw error;
      }
    }
  }
}

/**
 * Normaliza un nombre de departamento: quita espacios extra, tildes opcionales,
 * y busca coincidencia parcial contra la lista canónica.
 *
 * @param {string} input - Texto del usuario (ej: "lambayeque", "san martin", "ancash")
 * @returns {string|null} - Nombre canónico del departamento o null si no hay match
 */
function normalizarDepartamento(input) {
  if (!input || typeof input !== 'string') return null;

  const normalizado = input.trim().toUpperCase();
  if (!normalizado) return null;

  // Búsqueda exacta primero
  const exacto = CONFIG.DEPARTAMENTOS.find(d => d === normalizado);
  if (exacto) return exacto;

  // Función para quitar tildes (para comparación flexible)
  const sinTildes = (str) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Búsqueda sin tildes
  const sinTildesInput = sinTildes(normalizado);
  const porTildes = CONFIG.DEPARTAMENTOS.find(d => sinTildes(d) === sinTildesInput);
  if (porTildes) return porTildes;

  // Búsqueda parcial (contiene)
  const parcial = CONFIG.DEPARTAMENTOS.find(d =>
    d.includes(normalizado) || sinTildes(d).includes(sinTildesInput)
  );
  if (parcial) return parcial;

  return null;
}

// =============================================================================
// FUNCIONES DE NAVEGACIÓN MOBILE
// =============================================================================

/**
 * Iniciar navegador y navegar a la URL objetivo.
 * Retorna { browser, page } para uso posterior.
 */
async function iniciarNavegador() {
  log('Iniciando navegador en modo visible...');

  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null, // Permite que la vista sea responsiva (se ajusta a la ventana)
    args: [
      `--window-size=${CONFIG.VIEWPORT.width + 20},${CONFIG.VIEWPORT.height + 150}`,
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
    ],
    ignoreDefaultArgs: ['--enable-automation'],
  });

  const page = await browser.newPage();

  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );

  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
  });

  log(`Navegando a: ${CONFIG.URL_OBJETIVO}`);
  await page.goto(CONFIG.URL_OBJETIVO, {
    waitUntil: 'networkidle2',
    timeout: CONFIG.TIMEOUT.NAVEGACION,
  });

  log('Página cargada, esperando estabilización...', 'ESPERA');
  await esperarEstabilizacionRed(page);
  await esperarAngularListo(page);

  log(`URL actual: ${page.url()}`, 'INFO');
  log('Navegador listo', 'OK');
  return { browser, page };
}

/**
 * Abre el bottom-sheet haciendo clic en el PRIMER btn_migapan visible.
 * El bottom-sheet contiene el popup de filtro de ubicación (app-popup-filtro-ubigeo).
 *
 * @param {Page} page
 * @returns {boolean} true si el bottom-sheet se abrió correctamente
 */
async function abrirBottomSheet(page) {
  log('Abriendo bottom-sheet de filtro de ubicación...', 'ESPERA');

  // Obtener el primer btn_migapan visible en version-movil
  const primerBtn = await page.$(CONFIG.SELECTORES.BREADCRUMB);
  if (!primerBtn) {
    log('No se encontró btn_migapan en version-movil', 'ERROR');
    return false;
  }

  const textoBreadcrumb = await page.evaluate(el => el.textContent?.trim(), primerBtn);
  log(`Breadcrumb actual: "${textoBreadcrumb}"`, 'INFO');

  await clicHumano(primerBtn, `btn_migapan "${textoBreadcrumb}"`);

  // Esperar a que aparezca el bottom-sheet
  try {
    await page.waitForSelector(CONFIG.SELECTORES.BOTTOM_SHEET, {
      visible: true,
      timeout: CONFIG.TIMEOUT.BOTTOM_SHEET,
    });
    log('Bottom-sheet abierto', 'OK');
    await delayAleatorio(500, 1000);
    return true;
  } catch {
    log('Bottom-sheet no apareció después del clic', 'ERROR');
    return false;
  }
}

/**
 * Dentro del bottom-sheet, selecciona una opción en un mat-select por su posición.
 * Los mat-selects dentro del popup aparecen dinámicamente según la selección jerárquica.
 *
 * @param {Page} page
 * @param {number} indiceSelect - Índice del mat-select dentro del bottom-sheet (0=Ámbito, 1=Región, etc.)
 * @param {string} valorObjetivo - Texto de la opción a seleccionar (case insensitive)
 * @param {string} descripcion - Nombre descriptivo para logs
 * @returns {boolean} true si se seleccionó correctamente
 */
async function seleccionarEnPopup(page, indiceSelect, valorObjetivo, descripcion) {
  log(`Seleccionando "${valorObjetivo}" en ${descripcion} (select[${indiceSelect}])...`, 'FILTRO');

  // Obtener todos los mat-select dentro del bottom-sheet
  const selects = await page.$$(CONFIG.SELECTORES.MAT_SELECT_EN_POPUP);
  if (indiceSelect >= selects.length) {
    log(`Solo hay ${selects.length} mat-selects, se pidió índice ${indiceSelect}`, 'ERROR');
    return false;
  }

  const select = selects[indiceSelect];

  // Leer valor actual
  const valorActual = await page.evaluate(el => el.textContent?.trim(), select);
  log(`  Valor actual: "${valorActual}"`, 'INFO');

  // Si ya tiene el valor correcto, no hacer nada
  if (valorActual?.toUpperCase() === valorObjetivo.toUpperCase()) {
    log(`  Ya seleccionado: "${valorActual}"`, 'OK');
    return true;
  }

  // Abrir el mat-select
  await clicHumano(select, `Abrir ${descripcion}`);

  // Esperar opciones
  try {
    await page.waitForSelector(CONFIG.SELECTORES.OPCIONES, {
      visible: true,
      timeout: CONFIG.TIMEOUT.OPCIONES,
    });
  } catch {
    log('  Opciones no aparecieron, reintentando...', 'WARN');
    await clicHumano(select, `Reintento: abrir ${descripcion}`);
    await page.waitForSelector(CONFIG.SELECTORES.OPCIONES, {
      visible: true,
      timeout: CONFIG.TIMEOUT.OPCIONES,
    });
  }

  await delayAleatorio(300, 600);

  // Listar opciones disponibles
  const opcionesTexto = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('mat-option'))
      .map(el => el.textContent?.trim())
      .filter(Boolean);
  });
  log(`  ${opcionesTexto.length} opciones disponibles`, 'INFO');

  // Función para quitar tildes (usada en comparación flexible)
  const sinTildes = (str) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Buscar la opción deseada (comparación flexible: sin tildes, parcial)
  const indiceOpcion = await page.evaluate((valor) => {
    const quitarTildes = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const valorNorm = quitarTildes(valor.toUpperCase());
    const opciones = document.querySelectorAll('mat-option');
    for (let i = 0; i < opciones.length; i++) {
      const texto = opciones[i].textContent?.trim();
      if (!texto) continue;
      const textoNorm = quitarTildes(texto.toUpperCase());
      // Match exacto sin tildes
      if (textoNorm === valorNorm) return i;
    }
    // Fallback: match parcial
    for (let i = 0; i < opciones.length; i++) {
      const texto = opciones[i].textContent?.trim();
      if (!texto) continue;
      const textoNorm = quitarTildes(texto.toUpperCase());
      if (textoNorm.includes(valorNorm) || valorNorm.includes(textoNorm)) return i;
    }
    return -1;
  }, valorObjetivo);

  if (indiceOpcion === -1) {
    log(`  "${valorObjetivo}" NO encontrado. Opciones:`, 'WARN');
    opcionesTexto.forEach(t => log(`     → "${t}"`, 'INFO'));
    await page.keyboard.press('Escape');
    await delayAleatorio(300, 500);
    return false;
  }

  // Seleccionar la opción
  const opciones = await page.$$(CONFIG.SELECTORES.OPCIONES);
  const opcionElegida = opciones[indiceOpcion];
  const textoElegido = await page.evaluate(el => el.textContent?.trim(), opcionElegida);

  log(`  Seleccionando: "${textoElegido}"`, 'OK');
  await clicHumano(opcionElegida, `Opción "${textoElegido}"`);
  await delayAleatorio(800, 1500);

  return true;
}

/**
 * Hace clic en el botón FILTRAR dentro del bottom-sheet.
 *
 * @param {Page} page
 * @returns {boolean} true si se hizo clic correctamente
 */
async function clicFiltrarEnPopup(page) {
  log('Buscando botón FILTRAR en el popup...', 'ESPERA');

  // Buscar el botón FILTRAR por texto (más robusto que por clase)
  const indiceFiltrar = await page.evaluate((selectorBS) => {
    const bs = document.querySelector(selectorBS);
    if (!bs) return -1;
    const botones = Array.from(bs.querySelectorAll('button'));
    for (let i = 0; i < botones.length; i++) {
      const texto = botones[i].textContent?.trim();
      if (texto && texto.toUpperCase().includes('FILTRAR')) return i;
    }
    return -1;
  }, CONFIG.SELECTORES.BOTTOM_SHEET);

  if (indiceFiltrar === -1) {
    log('No se encontró botón FILTRAR en el popup', 'ERROR');
    return false;
  }

  const botonesPopup = await page.$$(`${CONFIG.SELECTORES.BOTTOM_SHEET} button`);
  const btnFiltrar = botonesPopup[indiceFiltrar];
  const textoBtn = await page.evaluate(el => el.textContent?.trim(), btnFiltrar);

  await clicHumano(btnFiltrar, `Botón "${textoBtn}"`);
  log('FILTRAR aplicado', 'OK');

  // Esperar a que el bottom-sheet se cierre y el dashboard se actualice
  await delayAleatorio(1000, 2000);
  await esperarEstabilizacionRed(page);
  await delayAleatorio(CONFIG.DELAY.POST_FILTRAR, CONFIG.DELAY.POST_FILTRAR + 2000);

  return true;
}

/**
 * Cierra el bottom-sheet sin aplicar filtro (botón cerrar o Escape).
 */
async function cerrarBottomSheet(page) {
  const btnCerrar = await page.$(CONFIG.SELECTORES.BTN_CERRAR_POPUP);
  if (btnCerrar) {
    await clicHumano(btnCerrar, 'Cerrar popup');
  } else {
    await page.keyboard.press('Escape');
    log('Popup cerrado con Escape', 'CLICK');
  }
  await delayAleatorio(500, 1000);
}

/**
 * Verifica el estado actual del dashboard (breadcrumbs).
 */
async function verificarEstado(page) {
  const estado = await page.evaluate((selectorBC) => {
    const breadcrumbs = Array.from(document.querySelectorAll(selectorBC))
      .filter(el => el.offsetParent !== null)
      .map(el => el.textContent?.trim());
    return { breadcrumbs, url: window.location.href };
  }, CONFIG.SELECTORES.BREADCRUMB);

  // Mostrar solo el primer breadcrumb (la sección principal)
  const principal = estado.breadcrumbs[0] || 'N/A';
  log(`Dashboard mostrando: "${principal}"`, 'INFO');
  return estado;
}

// =============================================================================
// FLUJO PRINCIPAL: FILTRAR POR UBICACIÓN
// =============================================================================

/**
 * Filtra el dashboard en cascada (Región -> Provincia -> Distrito).
 * Flujo completo: btn_migapan → bottom-sheet → PERÚ → Región → [Provincia] → [Distrito] → FILTRAR
 *
 * @param {Page} page
 * @param {string} region - Nombre del departamento (case insensitive)
 * @param {string} [provincia] - Nombre de la provincia (opcional)
 * @param {string} [distrito] - Nombre del distrito (opcional)
 * @returns {boolean} true si el filtro se aplicó correctamente
 */
async function filtrarUbicacion(page, region, provincia, distrito) {
  const depNormalizado = normalizarDepartamento(region);
  if (!depNormalizado) {
    log(`Departamento no reconocido: "${region}"`, 'ERROR');
    log('Departamentos válidos:', 'INFO');
    CONFIG.DEPARTAMENTOS.forEach(d => log(`  → ${d}`, 'INFO'));
    return false;
  }

  let filtroEtiqueta = depNormalizado;
  if (provincia) filtroEtiqueta += ` > ${provincia}`;
  if (distrito) filtroEtiqueta += ` > ${distrito}`;

  log(`=== FILTRANDO POR: ${filtroEtiqueta} ===`, 'FILTRO');

  // Paso 1: Abrir bottom-sheet
  const bottomSheetAbierto = await conReintentos(
    () => abrirBottomSheet(page),
    'Abrir bottom-sheet'
  );
  if (!bottomSheetAbierto) return false;

  // Paso 2: Seleccionar "PERÚ" en Ámbito (select[0])
  const peruOk = await conReintentos(
    () => seleccionarEnPopup(page, 0, 'PERÚ', 'Ámbito'),
    'Seleccionar PERÚ'
  );
  if (!peruOk) {
    await cerrarBottomSheet(page);
    return false;
  }

  // Esperar a que aparezcan los selects dinámicos (Región)
  await delayAleatorio(1000, 2000);

  // Paso 3: Seleccionar departamento en Región (select[1])
  const regionOk = await conReintentos(
    () => seleccionarEnPopup(page, 1, depNormalizado, 'Región'),
    `Seleccionar Región: ${depNormalizado}`
  );
  if (!regionOk) {
    await cerrarBottomSheet(page);
    return false;
  }

  // Paso 4: Seleccionar Provincia si se especificó (select[2])
  if (provincia) {
    await delayAleatorio(1000, 2000);
    const provinciaOk = await conReintentos(
      () => seleccionarEnPopup(page, 2, provincia, 'Provincia'),
      `Seleccionar Provincia: ${provincia}`
    );
    if (!provinciaOk) {
      await cerrarBottomSheet(page);
      return false;
    }

    // Paso 5: Seleccionar Distrito si se especificó (select[3])
    if (distrito) {
      await delayAleatorio(1000, 2000);
      const distritoOk = await conReintentos(
        () => seleccionarEnPopup(page, 3, distrito, 'Distrito'),
        `Seleccionar Distrito: ${distrito}`
      );
      if (!distritoOk) {
        await cerrarBottomSheet(page);
        return false;
      }
    }
  }

  // Paso Final: Hacer clic en FILTRAR
  const filtrarOk = await clicFiltrarEnPopup(page);
  if (!filtrarOk) {
    await cerrarBottomSheet(page);
    return false;
  }

  // Verificar resultado
  const estado = await verificarEstado(page);
  log(`=== FILTRO APLICADO: ${filtroEtiqueta} ===`, `OK`);
  log(`Breadcrumbs: ${estado.breadcrumbs.join(` | `)}`, `INFO`);

  return true;
}

/**
 * Cambia el departamento dinámicamente sin que la interacción sea visible.
 * Útil para streaming donde no se quiere mostrar el menú de selección.
 *
 * @param {Page} page
 * @param {string} nombreDep - Nombre del departamento
 * @returns {Promise<boolean>}
 */
async function cambiarDepartamento(page, nombreDep) {
  log(`Solicitud cambio departamento (SIGILOSO): "${nombreDep}"`, `FILTRO`);

  try {
    // 1. Ocultar UI de filtro mediante CSS agresivo
    await page.addStyleTag({
      content: `
        mat-bottom-sheet-container, 
        .cdk-overlay-container, 
        .cdk-overlay-backdrop { 
          opacity: 0 !important; 
          visibility: visible !important;
          transition: none !important;
          z-index: -1000 !important;
        }
      `,
      id: `stealth-filter-css`
    });

    // 2. Ejecutar flujo de filtrado (ahora los clics son vía JS)
    const exito = await filtrarUbicacion(page, nombreDep);

    // 3. Eliminar rastro de CSS y asegurar estado limpio
    await page.evaluate(() => {
      const el = document.getElementById(`stealth-filter-css`);
      if (el) el.remove();
    });

    if (exito) {
      log(`Cambio sigiloso exitoso a ${nombreDep}`, `OK`);
    } else {
      log(`No se pudo cambiar sigilosamente a ${nombreDep}`, `ERROR`);
    }

    return exito;
  } catch (error) {
    log(`Error en cambio sigiloso: ${error.message}`, `ERROR`);
    await page.evaluate(() => {
      const el = document.getElementById(`stealth-filter-css`);
      if (el) el.remove();
    });
    await page.keyboard.press(`Escape`);
    return false;
  }
}

// =============================================================================
// EJECUCIÓN PRINCIPAL
// =============================================================================

(async () => {
  let browser = null;

  try {
    // Leer ubicación de los argumentos de línea de comando posicionales (Region, Provincia, Distrito)
    const args = process.argv.slice(2);
    const argRegion = args[0] || null;
    const argProvincia = args[1] || null;
    const argDistrito = args[2] || null;

    console.log('\n' + '='.repeat(65));
    console.log('  ONPE Dashboard - Navegación Automatizada (Mobile)');
    console.log('  Viewport Responsivo — Modo persistente');
    console.log('='.repeat(65));

    if (argRegion) {
      const depNormalizado = normalizarDepartamento(argRegion);
      if (depNormalizado) {
        let textUbicacion = depNormalizado;
        if (argProvincia) textUbicacion += ` > ${argProvincia}`;
        if (argDistrito) textUbicacion += ` > ${argDistrito}`;
        console.log(`  Filtro objetivo: ${textUbicacion}`);
      } else {
        console.log(`  ⚠️  Departamento no reconocido: "${argRegion}"`);
        console.log('  Departamentos válidos:');
        CONFIG.DEPARTAMENTOS.forEach(d => console.log(`    → ${d}`));
        process.exit(1);
      }
    } else {
      console.log('  Modo: Sin filtro (dashboard general)');
      console.log('  Tip: node index.js "SAN MARTIN" MOYOBAMBA');
    }
    console.log('='.repeat(65) + '\n');

    // Paso 1: Iniciar navegador y navegar
    const resultado = await iniciarNavegador();
    browser = resultado.browser;
    const page = resultado.page;

    // EXPOSICIÓN A CONSOLA WEB
    // Esto permite ejecutar window.cambiarDepartamento('DEPARTAMENTO') desde F12
    await page.exposeFunction(`cambiarDepartamento`, async (nombre) => {
      return await cambiarDepartamento(page, nombre);
    });
    log(`Función "cambiarDepartamento" expuesta a la consola del navegador`, `OK`);

    // Paso 2: Verificar estado inicial
    await verificarEstado(page);

    // Paso 3: Filtrar por ubicación (si se proporcionó)
    if (argRegion) {
      const exito = await filtrarUbicacion(page, argRegion, argProvincia, argDistrito);
      if (!exito) {
        log('No se pudo aplicar el filtro', 'ERROR');
      }
    }

    // Paso 4: Mantener navegador abierto indefinidamente
    log('Browser abierto para visualización continua. Ctrl+C para cerrar.', 'OK');
    log(`Tiempo entre búsquedas configurado: ${CONFIG.DELAY.ENTRE_BUSQUEDAS / 1000}s`, 'INFO');

    // Mantener el proceso vivo hasta que se cierre manualmente
    await new Promise(() => {});

  } catch (error) {
    log(`Error fatal: ${error.message}`, 'ERROR');
    console.error('\nStack trace:', error.stack);

    if (browser) {
      log('Manteniendo navegador abierto 15s para diagnóstico visual...', 'WARN');
      await new Promise(resolve => setTimeout(resolve, 15000));
      await browser.close();
    }

    process.exit(1);
  }
})();
