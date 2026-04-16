/**
 * DIAGNÓSTICO DOM #2 — Captura qué pasa al hacer clic en btn_migapan
 * Ejecutar: node diagnostico2.js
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
  console.log('  DIAGNÓSTICO #2 — Interacción con btn_migapan en mobile');
  console.log('='.repeat(70));

  // Primero, mapear TODOS los btn_migapan visibles en version-movil
  const breadcrumbsAntes = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('.version-movil .btn_migapan'));
    return btns.map((el, i) => ({
      index: i,
      texto: el.textContent?.trim(),
      visible: el.offsetParent !== null,
      rect: {
        top: Math.round(el.getBoundingClientRect().top),
        left: Math.round(el.getBoundingClientRect().left),
        width: Math.round(el.getBoundingClientRect().width),
        height: Math.round(el.getBoundingClientRect().height),
      },
      tagName: el.tagName,
      tipo: el.getAttribute('type'),
      claseCompleta: el.className,
    }));
  });

  console.log(`\n--- BREADCRUMBS btn_migapan EN version-movil (${breadcrumbsAntes.length}) ---`);
  breadcrumbsAntes.forEach(b => {
    console.log(`  [${b.index}] "${b.texto}" | visible=${b.visible} | tag=${b.tagName} | tipo=${b.tipo}`);
    console.log(`       rect: top=${b.rect.top} left=${b.rect.left} w=${b.rect.width} h=${b.rect.height}`);
    console.log(`       clase="${b.claseCompleta}"`);
  });

  // Capturar la estructura de TODAS las secciones de breadcrumbs
  const seccionesBC = await page.evaluate(() => {
    // Buscar contenedores de breadcrumbs en version-movil
    const containers = Array.from(document.querySelectorAll('.version-movil'));
    return containers.map((c, i) => {
      const btns = Array.from(c.querySelectorAll('.btn_migapan'));
      const parent = c.parentElement;
      return {
        index: i,
        containerClass: c.className?.substring(0, 80),
        parentTag: parent?.tagName,
        parentClass: parent?.className?.substring(0, 80),
        botones: btns.map(b => ({
          texto: b.textContent?.trim(),
          visible: b.offsetParent !== null,
        })),
      };
    });
  });

  console.log(`\n--- SECCIONES version-movil (${seccionesBC.length}) ---`);
  seccionesBC.forEach(s => {
    console.log(`  [${s.index}] parent=<${s.parentTag}> clase="${s.parentClass}"`);
    console.log(`       container clase="${s.containerClass}"`);
    s.botones.forEach((b, i) => {
      console.log(`       btn[${i}]: "${b.texto}" visible=${b.visible}`);
    });
  });

  // Ahora, hacer clic en el PRIMER btn_migapan visible (debería ser el de mayor nivel)
  const primerBtnVisible = breadcrumbsAntes.find(b => b.visible);
  if (primerBtnVisible) {
    console.log(`\n--- HACIENDO CLIC EN btn_migapan[${primerBtnVisible.index}]: "${primerBtnVisible.texto}" ---`);

    const btns = await page.$$('.version-movil .btn_migapan');
    const btn = btns[primerBtnVisible.index];

    if (btn) {
      await btn.click();
      await new Promise(r => setTimeout(r, 3000));

      // Ver qué cambió después del clic
      // ¿Aparecieron mat-selects visibles?
      const matSelectsPost = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('mat-select'))
          .map((el, i) => ({
            index: i,
            id: el.id,
            texto: el.textContent?.trim()?.substring(0, 60),
            visible: el.offsetParent !== null,
            enVersionPC: !!el.closest('.version-pc'),
            enVersionMovil: !!el.closest('.version-movil'),
            rect: {
              top: Math.round(el.getBoundingClientRect().top),
              left: Math.round(el.getBoundingClientRect().left),
              width: Math.round(el.getBoundingClientRect().width),
              height: Math.round(el.getBoundingClientRect().height),
            },
          }));
      });

      console.log(`\n--- MAT-SELECTS DESPUÉS DEL CLIC (${matSelectsPost.length}) ---`);
      matSelectsPost.forEach(s => {
        console.log(`  [${s.index}] id="${s.id}" | "${s.texto}" | visible=${s.visible} | PC=${s.enVersionPC} | MOVIL=${s.enVersionMovil}`);
        console.log(`       rect: top=${s.rect.top} left=${s.rect.left} w=${s.rect.width} h=${s.rect.height}`);
      });

      // ¿Aparecieron opciones, listas, o cualquier overlay?
      const overlaysPost = await page.evaluate(() => {
        const result = [];
        // CDK overlays
        document.querySelectorAll('.cdk-overlay-container *, .mat-mdc-dialog-container, mat-dialog-container, mat-bottom-sheet-container, .mat-mdc-menu-panel, mat-option, [role="listbox"], [role="dialog"], [role="menu"]').forEach(el => {
          if (el.offsetParent !== null || getComputedStyle(el).display !== 'none') {
            result.push({
              tag: el.tagName.toLowerCase(),
              texto: el.textContent?.trim()?.substring(0, 100),
              clase: el.className?.toString()?.substring(0, 80),
              visible: el.offsetParent !== null,
            });
          }
        });
        return result;
      });

      console.log(`\n--- OVERLAYS/OPCIONES DESPUÉS DEL CLIC (${overlaysPost.length}) ---`);
      overlaysPost.forEach(o => {
        console.log(`  <${o.tag}> visible=${o.visible} | "${o.texto?.substring(0, 60)}"`);
        console.log(`       clase="${o.clase}"`);
      });

      // ¿Cambió la URL?
      console.log(`\n  URL después del clic: ${page.url()}`);

      // Capturar screenshot después del clic
      await page.screenshot({ path: 'diagnostico2-despues-clic.png', fullPage: false });
      console.log('  Screenshot: diagnostico2-despues-clic.png');

      // Si aparecieron mat-selects visibles en version-movil, intentar abrir uno
      const matSelectMovilVisible = matSelectsPost.find(s => s.visible && s.enVersionMovil);
      if (matSelectMovilVisible) {
        console.log(`\n--- ABRIENDO mat-select MOVIL: ${matSelectMovilVisible.id} ---`);
        const sel = await page.$(`#${matSelectMovilVisible.id}`);
        if (sel) {
          await sel.click();
          await new Promise(r => setTimeout(r, 2000));

          const opciones = await page.evaluate(() => {
            return Array.from(document.querySelectorAll('mat-option, .mat-mdc-option, [role="option"]'))
              .map(el => ({
                texto: el.textContent?.trim(),
                value: el.getAttribute('value') || el.getAttribute('ng-reflect-value'),
                id: el.id,
                visible: el.offsetParent !== null,
              }));
          });

          console.log(`\n--- OPCIONES DEL DROPDOWN MOVIL (${opciones.length}) ---`);
          opciones.forEach((o, i) => {
            console.log(`  [${i}] "${o.texto}" | value="${o.value}" | id="${o.id}" | visible=${o.visible}`);
          });

          await page.screenshot({ path: 'diagnostico2-dropdown-abierto.png', fullPage: false });
          console.log('  Screenshot: diagnostico2-dropdown-abierto.png');

          // Cerrar
          await page.keyboard.press('Escape');
          await new Promise(r => setTimeout(r, 1000));
        }
      } else {
        // Tal vez los breadcrumbs cambiaron - buscar mat-selects que ahora sean visibles
        console.log('\nNo hay mat-selects visibles en version-movil después del clic.');
        console.log('Buscando cualquier mat-select visible...');

        const cualquierVisible = matSelectsPost.find(s => s.visible);
        if (cualquierVisible) {
          console.log(`Encontrado: ${cualquierVisible.id} en PC=${cualquierVisible.enVersionPC}`);
        } else {
          console.log('Ningún mat-select visible en toda la página.');

          // Buscar qué hay de nuevo en el DOM - quizás la versión mobile usa otro mecanismo
          const nuevosBotones = await page.evaluate(() => {
            const btns = Array.from(document.querySelectorAll('.version-movil button, .version-movil a, .version-movil [role="button"], .version-movil select'));
            return btns.filter(b => b.offsetParent !== null).map(b => ({
              tag: b.tagName,
              texto: b.textContent?.trim()?.substring(0, 60),
              clase: b.className?.toString()?.substring(0, 80),
              href: b.getAttribute('href'),
            }));
          });

          console.log(`\n--- BOTONES/LINKS VISIBLES EN version-movil (${nuevosBotones.length}) ---`);
          nuevosBotones.forEach(b => {
            console.log(`  <${b.tag}> "${b.texto}" | clase="${b.clase}" | href="${b.href}"`);
          });
        }
      }
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log('  DIAGNÓSTICO #2 COMPLETO');
  console.log('='.repeat(70));

  // Mantener abierto para inspección visual
  await new Promise(r => setTimeout(r, 15000));
  await browser.close();
})();
