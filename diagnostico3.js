/**
 * DIAGNÓSTICO DOM #3 — Abrir bottom-sheet y listar opciones del mat-select
 * Ejecutar: node diagnostico3.js
 */
const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: { width: 768, height: 1365 },
    args: [
      '--window-size=788,1515',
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

  console.log('Navegando a la web ONPE...');
  await page.goto('https://resultadoelectoral.onpe.gob.pe/main/resumen', {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });

  // Esperar Angular
  try {
    await page.waitForFunction(() => {
      const appRoot = document.querySelector('app-root');
      return appRoot && appRoot.children.length > 0 && appRoot.innerHTML.length > 100;
    }, { timeout: 20000 });
  } catch {}

  await new Promise(r => setTimeout(r, 5000));

  console.log('\n' + '='.repeat(70));
  console.log('  DIAGNÓSTICO #3 — Bottom-sheet completo + opciones mat-select');
  console.log('='.repeat(70));

  // PASO 1: Hacer clic en el PRIMER btn_migapan visible
  console.log('\n--- PASO 1: Clic en primer btn_migapan ---');
  const primerBtn = await page.$('.version-movil .btn_migapan');
  if (!primerBtn) {
    console.log('ERROR: No se encontró btn_migapan');
    await browser.close();
    return;
  }

  const textoBtn = await page.evaluate(el => el.textContent?.trim(), primerBtn);
  console.log(`  Haciendo clic en btn_migapan: "${textoBtn}"`);
  await primerBtn.click();
  await new Promise(r => setTimeout(r, 3000));

  // PASO 2: Verificar que se abrió el bottom-sheet
  console.log('\n--- PASO 2: Verificando bottom-sheet ---');
  const bottomSheetInfo = await page.evaluate(() => {
    const bs = document.querySelector('mat-bottom-sheet-container');
    if (!bs) return null;
    return {
      visible: bs.offsetParent !== null,
      texto: bs.textContent?.trim()?.substring(0, 200),
      html: bs.innerHTML?.substring(0, 500),
    };
  });

  if (!bottomSheetInfo) {
    console.log('ERROR: No se abrió el bottom-sheet');
    await browser.close();
    return;
  }
  console.log(`  Bottom-sheet visible: ${bottomSheetInfo.visible}`);
  console.log(`  Contenido: "${bottomSheetInfo.texto?.substring(0, 100)}"`);

  // PASO 3: Identificar TODOS los mat-select dentro del bottom-sheet
  console.log('\n--- PASO 3: Mat-selects dentro del bottom-sheet ---');
  const selectsEnPopup = await page.evaluate(() => {
    const bs = document.querySelector('mat-bottom-sheet-container');
    if (!bs) return [];
    return Array.from(bs.querySelectorAll('mat-select')).map((el, i) => ({
      index: i,
      id: el.id,
      texto: el.textContent?.trim(),
      visible: el.offsetParent !== null,
      ariaLabel: el.getAttribute('aria-label'),
      rect: {
        top: Math.round(el.getBoundingClientRect().top),
        left: Math.round(el.getBoundingClientRect().left),
        width: Math.round(el.getBoundingClientRect().width),
        height: Math.round(el.getBoundingClientRect().height),
      },
    }));
  });

  console.log(`  Encontrados: ${selectsEnPopup.length} mat-selects en el popup`);
  selectsEnPopup.forEach(s => {
    console.log(`  [${s.index}] id="${s.id}" | "${s.texto}" | visible=${s.visible}`);
    console.log(`       rect: top=${s.rect.top} left=${s.rect.left} w=${s.rect.width} h=${s.rect.height}`);
  });

  // PASO 4: Abrir el mat-select del popup y listar opciones
  if (selectsEnPopup.length > 0) {
    const targetId = selectsEnPopup[0].id;
    console.log(`\n--- PASO 4: Abriendo mat-select "${targetId}" ---`);

    const matSelect = await page.$(`#${targetId}`);
    if (matSelect) {
      await matSelect.click();
      await new Promise(r => setTimeout(r, 2000));

      // Listar todas las opciones
      const opciones = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('mat-option, .mat-mdc-option, [role="option"]'))
          .map((el, i) => ({
            index: i,
            texto: el.textContent?.trim(),
            value: el.getAttribute('value') || el.getAttribute('ng-reflect-value'),
            id: el.id,
            visible: el.offsetParent !== null,
          }));
      });

      console.log(`\n--- OPCIONES DISPONIBLES (${opciones.length}) ---`);
      opciones.forEach(o => {
        console.log(`  [${o.index}] "${o.texto}" | value="${o.value}" | id="${o.id}" | visible=${o.visible}`);
      });

      // Screenshot con dropdown abierto
      await page.screenshot({ path: 'diagnostico3-opciones.png', fullPage: false });
      console.log('\n  Screenshot: diagnostico3-opciones.png');

      // PASO 5: Seleccionar una opción (ej: AMAZONAS) y ver qué pasa
      const opcionAmazonas = opciones.find(o => o.texto?.toUpperCase().includes('AMAZONAS'));
      if (opcionAmazonas) {
        console.log(`\n--- PASO 5: Seleccionando "${opcionAmazonas.texto}" ---`);
        const opcionesEls = await page.$$('mat-option, .mat-mdc-option, [role="option"]');
        await opcionesEls[opcionAmazonas.index].click();
        await new Promise(r => setTimeout(r, 2000));

        // ¿Apareció un segundo mat-select (provincia)?
        const selectsPost = await page.evaluate(() => {
          const bs = document.querySelector('mat-bottom-sheet-container');
          if (!bs) return [];
          return Array.from(bs.querySelectorAll('mat-select')).map((el, i) => ({
            index: i,
            id: el.id,
            texto: el.textContent?.trim(),
            visible: el.offsetParent !== null,
          }));
        });

        console.log(`\n--- MAT-SELECTS DESPUÉS DE SELECCIONAR AMAZONAS (${selectsPost.length}) ---`);
        selectsPost.forEach(s => {
          console.log(`  [${s.index}] id="${s.id}" | "${s.texto}" | visible=${s.visible}`);
        });

        // ¿Hay labels/categorías nuevas?
        const labelsPost = await page.evaluate(() => {
          const bs = document.querySelector('mat-bottom-sheet-container');
          if (!bs) return [];
          return Array.from(bs.querySelectorAll('label, .mat-mdc-form-field-label, .conte_select_movil'))
            .map(el => ({
              tag: el.tagName,
              texto: el.textContent?.trim(),
              clase: el.className?.toString()?.substring(0, 60),
            }));
        });

        console.log(`\n--- LABELS/CATEGORÍAS EN POPUP (${labelsPost.length}) ---`);
        labelsPost.forEach(l => {
          console.log(`  <${l.tag}> "${l.texto}" | clase="${l.clase}"`);
        });

        // Screenshot después de seleccionar
        await page.screenshot({ path: 'diagnostico3-despues-seleccion.png', fullPage: false });
        console.log('  Screenshot: diagnostico3-despues-seleccion.png');

        // PASO 6: Buscar y hacer clic en FILTRAR
        const btnFiltrar = await page.evaluate(() => {
          const bs = document.querySelector('mat-bottom-sheet-container');
          if (!bs) return null;
          const botones = Array.from(bs.querySelectorAll('button'));
          for (let i = 0; i < botones.length; i++) {
            const texto = botones[i].textContent?.trim();
            if (texto && texto.toUpperCase().includes('FILTRAR')) {
              return { index: i, texto, clase: botones[i].className?.substring(0, 60) };
            }
          }
          return null;
        });

        if (btnFiltrar) {
          console.log(`\n--- PASO 6: Haciendo clic en "${btnFiltrar.texto}" (clase="${btnFiltrar.clase}") ---`);
          const botonesBS = await page.$$('mat-bottom-sheet-container button');
          await botonesBS[btnFiltrar.index].click();
          await new Promise(r => setTimeout(r, 5000));

          // Verificar que el bottom-sheet se cerró
          const bsCerrado = await page.evaluate(() => {
            const bs = document.querySelector('mat-bottom-sheet-container');
            return !bs || bs.offsetParent === null;
          });
          console.log(`  Bottom-sheet cerrado: ${bsCerrado}`);

          // ¿Qué muestra el dashboard ahora?
          const estadoFinal = await page.evaluate(() => {
            const breadcrumbs = Array.from(document.querySelectorAll('.version-movil .btn_migapan'))
              .filter(el => el.offsetParent !== null)
              .map(el => el.textContent?.trim());
            const url = window.location.href;
            return { breadcrumbs, url };
          });

          console.log(`\n--- ESTADO FINAL DEL DASHBOARD ---`);
          console.log(`  URL: ${estadoFinal.url}`);
          console.log(`  Breadcrumbs: ${estadoFinal.breadcrumbs.join(' | ')}`);

          await page.screenshot({ path: 'diagnostico3-resultado-final.png', fullPage: false });
          console.log('  Screenshot: diagnostico3-resultado-final.png');
        } else {
          console.log('\n  No se encontró botón FILTRAR en el popup');
        }
      } else {
        console.log('\n  AMAZONAS no encontrado en las opciones');
        // Cerrar dropdown
        await page.keyboard.press('Escape');
        await new Promise(r => setTimeout(r, 1000));
      }
    }
  }

  // EXTRA: Verificar las 5 secciones de btn_migapan (¿qué tipo de elección es cada una?)
  console.log('\n--- EXTRA: SECCIONES DE RESULTADOS EN LA PÁGINA ---');
  const secciones = await page.evaluate(() => {
    const result = [];
    const containers = Array.from(document.querySelectorAll('app-seccion-actas-resumen'));
    containers.forEach((c, i) => {
      const titulo = c.querySelector('h2, h3, .titulo, [class*="titulo"]')?.textContent?.trim();
      const breadcrumb = c.querySelector('.btn_migapan')?.textContent?.trim();
      const visible = c.offsetParent !== null;
      result.push({ index: i, titulo, breadcrumb, visible });
    });
    return result;
  });

  secciones.forEach(s => {
    console.log(`  [${s.index}] titulo="${s.titulo}" | breadcrumb="${s.breadcrumb}" | visible=${s.visible}`);
  });

  console.log('\n' + '='.repeat(70));
  console.log('  DIAGNÓSTICO #3 COMPLETO');
  console.log('='.repeat(70));

  await new Promise(r => setTimeout(r, 15000));
  await browser.close();
})();
