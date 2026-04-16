/**
 * DIAGNÓSTICO DOM #4 — Flujo completo: PERÚ → departamento → FILTRAR
 * Ejecutar: node diagnostico4.js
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

  try {
    await page.waitForFunction(() => {
      const appRoot = document.querySelector('app-root');
      return appRoot && appRoot.children.length > 0 && appRoot.innerHTML.length > 100;
    }, { timeout: 20000 });
  } catch {}

  await new Promise(r => setTimeout(r, 5000));

  console.log('\n' + '='.repeat(70));
  console.log('  DIAGNÓSTICO #4 — Flujo completo PERÚ → Departamento');
  console.log('='.repeat(70));

  // ============================================================
  // PASO 1: Abrir bottom-sheet (clic en btn_migapan)
  // ============================================================
  console.log('\n--- PASO 1: Abrir bottom-sheet ---');
  const primerBtn = await page.$('.version-movil .btn_migapan');
  await primerBtn.click();
  await new Promise(r => setTimeout(r, 3000));

  // Verificar bottom-sheet abierto
  const bsAbierto = await page.evaluate(() => {
    const bs = document.querySelector('mat-bottom-sheet-container');
    return bs && bs.offsetParent !== null;
  });
  console.log(`  Bottom-sheet abierto: ${bsAbierto}`);

  // ============================================================
  // PASO 2: Abrir mat-select y seleccionar "PERÚ"
  // ============================================================
  console.log('\n--- PASO 2: Seleccionando PERÚ en el mat-select ---');
  const matSelectBS = await page.$('mat-bottom-sheet-container mat-select');
  if (!matSelectBS) {
    console.log('ERROR: No se encontró mat-select en bottom-sheet');
    await browser.close();
    return;
  }

  await matSelectBS.click();
  await new Promise(r => setTimeout(r, 1500));

  // Buscar opción PERÚ
  const opciones = await page.$$('mat-option');
  let peruSeleccionado = false;
  for (const opcion of opciones) {
    const texto = await page.evaluate(el => el.textContent?.trim(), opcion);
    if (texto === 'PERÚ') {
      console.log(`  Haciendo clic en: "${texto}"`);
      await opcion.click();
      peruSeleccionado = true;
      break;
    }
  }

  if (!peruSeleccionado) {
    console.log('ERROR: No se encontró opción PERÚ');
    await browser.close();
    return;
  }

  await new Promise(r => setTimeout(r, 3000));

  // ============================================================
  // PASO 3: ¿Qué cambió en el bottom-sheet después de seleccionar PERÚ?
  // ============================================================
  console.log('\n--- PASO 3: Estado del bottom-sheet después de PERÚ ---');

  const estadoPost = await page.evaluate(() => {
    const bs = document.querySelector('mat-bottom-sheet-container');
    if (!bs) return { abierto: false };

    const selects = Array.from(bs.querySelectorAll('mat-select')).map((el, i) => ({
      index: i,
      id: el.id,
      texto: el.textContent?.trim(),
      visible: el.offsetParent !== null,
    }));

    const labels = Array.from(bs.querySelectorAll('label')).map(el => ({
      texto: el.textContent?.trim(),
    }));

    const botones = Array.from(bs.querySelectorAll('button')).map(el => ({
      texto: el.textContent?.trim(),
      clase: el.className?.substring(0, 60),
    }));

    const textoCompleto = bs.textContent?.trim()?.substring(0, 300);

    return { abierto: true, selects, labels, botones, textoCompleto };
  });

  console.log(`  Bottom-sheet aún abierto: ${estadoPost.abierto}`);
  console.log(`  Texto completo: "${estadoPost.textoCompleto}"`);

  console.log(`\n  Mat-selects (${estadoPost.selects?.length || 0}):`);
  estadoPost.selects?.forEach(s => {
    console.log(`    [${s.index}] id="${s.id}" | "${s.texto}" | visible=${s.visible}`);
  });

  console.log(`\n  Labels (${estadoPost.labels?.length || 0}):`);
  estadoPost.labels?.forEach(l => {
    console.log(`    "${l.texto}"`);
  });

  console.log(`\n  Botones (${estadoPost.botones?.length || 0}):`);
  estadoPost.botones?.forEach(b => {
    console.log(`    "${b.texto}" | clase="${b.clase}"`);
  });

  await page.screenshot({ path: 'diagnostico4-post-peru.png', fullPage: false });
  console.log('\n  Screenshot: diagnostico4-post-peru.png');

  // ============================================================
  // PASO 4: Si hay un segundo mat-select, abrirlo para ver departamentos
  // ============================================================
  if (estadoPost.selects && estadoPost.selects.length >= 2) {
    const segundoSelect = estadoPost.selects[1];
    console.log(`\n--- PASO 4: Abriendo segundo mat-select: "${segundoSelect.id}" ("${segundoSelect.texto}") ---`);

    const sel2 = await page.$(`#${segundoSelect.id}`);
    if (sel2) {
      await sel2.click();
      await new Promise(r => setTimeout(r, 2000));

      const opcionesDep = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('mat-option, [role="option"]'))
          .map((el, i) => ({
            index: i,
            texto: el.textContent?.trim(),
            value: el.getAttribute('value'),
            id: el.id,
          }));
      });

      console.log(`\n--- OPCIONES DEPARTAMENTOS (${opcionesDep.length}) ---`);
      opcionesDep.forEach(o => {
        console.log(`  [${o.index}] "${o.texto}" | value="${o.value}" | id="${o.id}"`);
      });

      await page.screenshot({ path: 'diagnostico4-departamentos.png', fullPage: false });
      console.log('  Screenshot: diagnostico4-departamentos.png');

      // Seleccionar AMAZONAS
      const amazonasOp = opcionesDep.find(o => o.texto?.toUpperCase().includes('AMAZONAS'));
      if (amazonasOp) {
        console.log(`\n--- PASO 5: Seleccionando "${amazonasOp.texto}" ---`);
        const opcionesEls = await page.$$('mat-option, [role="option"]');
        await opcionesEls[amazonasOp.index].click();
        await new Promise(r => setTimeout(r, 2000));

        // ¿Apareció un tercer mat-select (provincia)?
        const selectsPost2 = await page.evaluate(() => {
          const bs = document.querySelector('mat-bottom-sheet-container');
          if (!bs) return [];
          return Array.from(bs.querySelectorAll('mat-select')).map((el, i) => ({
            index: i,
            id: el.id,
            texto: el.textContent?.trim(),
            visible: el.offsetParent !== null,
          }));
        });

        console.log(`\n--- MAT-SELECTS DESPUÉS DE AMAZONAS (${selectsPost2.length}) ---`);
        selectsPost2.forEach(s => {
          console.log(`  [${s.index}] id="${s.id}" | "${s.texto}" | visible=${s.visible}`);
        });

        // Labels actualizadas
        const labelsPost2 = await page.evaluate(() => {
          const bs = document.querySelector('mat-bottom-sheet-container');
          if (!bs) return [];
          return Array.from(bs.querySelectorAll('label')).map(el => el.textContent?.trim());
        });
        console.log(`  Labels: ${labelsPost2.join(' | ')}`);

        await page.screenshot({ path: 'diagnostico4-post-amazonas.png', fullPage: false });

        // PASO 6: Hacer clic en FILTRAR
        console.log('\n--- PASO 6: Haciendo clic en FILTRAR ---');
        const btnFiltrarIdx = await page.evaluate(() => {
          const bs = document.querySelector('mat-bottom-sheet-container');
          if (!bs) return -1;
          const botones = Array.from(bs.querySelectorAll('button'));
          for (let i = 0; i < botones.length; i++) {
            if (botones[i].textContent?.trim().toUpperCase().includes('FILTRAR')) return i;
          }
          return -1;
        });

        if (btnFiltrarIdx >= 0) {
          const botonesBS = await page.$$('mat-bottom-sheet-container button');
          await botonesBS[btnFiltrarIdx].click();
          console.log('  Clic en FILTRAR realizado');
          await new Promise(r => setTimeout(r, 5000));

          // Estado final del dashboard
          const final = await page.evaluate(() => {
            const breadcrumbs = Array.from(document.querySelectorAll('.version-movil .btn_migapan'))
              .filter(el => el.offsetParent !== null)
              .map(el => el.textContent?.trim());
            const url = window.location.href;
            const bsCerrado = !document.querySelector('mat-bottom-sheet-container') ||
              document.querySelector('mat-bottom-sheet-container').offsetParent === null;
            return { breadcrumbs, url, bsCerrado };
          });

          console.log(`\n--- ESTADO FINAL ---`);
          console.log(`  URL: ${final.url}`);
          console.log(`  Bottom-sheet cerrado: ${final.bsCerrado}`);
          console.log(`  Breadcrumbs: ${final.breadcrumbs.join(' | ')}`);

          await page.screenshot({ path: 'diagnostico4-final.png', fullPage: false });
          console.log('  Screenshot: diagnostico4-final.png');
        }
      } else {
        console.log('  AMAZONAS no encontrado en opciones de departamento');
        await page.keyboard.press('Escape');
      }
    }
  } else {
    console.log('\n  Solo hay 1 mat-select. Puede que el segundo aparezca dinámicamente.');
    console.log('  Verificando todo el contenido del popup...');

    const htmlPopup = await page.evaluate(() => {
      const bs = document.querySelector('mat-bottom-sheet-container');
      return bs?.innerHTML?.substring(0, 2000) || 'N/A';
    });
    console.log(`\n  HTML del popup (primeros 2000 chars):\n${htmlPopup}`);
  }

  console.log('\n' + '='.repeat(70));
  console.log('  DIAGNÓSTICO #4 COMPLETO');
  console.log('='.repeat(70));

  await new Promise(r => setTimeout(r, 15000));
  await browser.close();
})();
