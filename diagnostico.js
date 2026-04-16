/**
 * DIAGNÓSTICO DOM — Captura la estructura real de la web ONPE en viewport mobile (9:16)
 * Ejecutar: node diagnostico.js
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
  console.log('  DIAGNÓSTICO DOM — ONPE Dashboard (viewport 768x1365 mobile)');
  console.log('='.repeat(70));

  const diagnostico = await page.evaluate(() => {
    const result = {
      url: window.location.href,
      viewportWidth: window.innerWidth,
      versionPC_visible: false,
      versionMovil_visible: false,
      matSelects: [],
      breadcrumbs: [],
      botones: [],
      hamburger: null,
      tabs: [],
      navLinks: [],
      dropdowns: [],
      angularComponents: [],
    };

    // Detectar qué versión está visible
    const vPC = document.querySelector('.version-pc');
    const vMov = document.querySelector('.version-movil');
    result.versionPC_visible = vPC ? vPC.offsetParent !== null || getComputedStyle(vPC).display !== 'none' : false;
    result.versionMovil_visible = vMov ? vMov.offsetParent !== null || getComputedStyle(vMov).display !== 'none' : false;

    // Todos los mat-select con contexto completo
    document.querySelectorAll('mat-select').forEach((el, i) => {
      const rect = el.getBoundingClientRect();
      const computedDisplay = getComputedStyle(el).display;
      const parentClasses = [];
      let parent = el.parentElement;
      for (let j = 0; j < 5 && parent; j++) {
        if (parent.className) parentClasses.push(parent.className.toString().substring(0, 80));
        parent = parent.parentElement;
      }

      result.matSelects.push({
        index: i,
        id: el.id,
        texto: el.textContent?.trim()?.substring(0, 60),
        visible: el.offsetParent !== null,
        display: computedDisplay,
        rect: { top: Math.round(rect.top), left: Math.round(rect.left), width: Math.round(rect.width), height: Math.round(rect.height) },
        enVersionPC: !!el.closest('.version-pc'),
        enVersionMovil: !!el.closest('.version-movil'),
        ariaLabel: el.getAttribute('aria-label'),
        ariaLabelledby: el.getAttribute('aria-labelledby'),
        role: el.getAttribute('role'),
        padres: parentClasses,
      });
    });

    // Breadcrumbs
    document.querySelectorAll('.btn_migapan, [class*="migapan"], [class*="breadcrumb"]').forEach(el => {
      result.breadcrumbs.push({
        tag: el.tagName,
        texto: el.textContent?.trim()?.substring(0, 60),
        clase: el.className?.toString()?.substring(0, 80),
        visible: el.offsetParent !== null,
        enVersionPC: !!el.closest('.version-pc'),
        enVersionMovil: !!el.closest('.version-movil'),
      });
    });

    // Botones relevantes
    document.querySelectorAll('button, [role="button"], .mat-button, .mat-icon-button').forEach(el => {
      const texto = el.textContent?.trim();
      if (texto && texto.length < 80) {
        result.botones.push({
          tag: el.tagName,
          texto: texto.substring(0, 60),
          clase: el.className?.toString()?.substring(0, 80),
          visible: el.offsetParent !== null,
          ariaLabel: el.getAttribute('aria-label'),
        });
      }
    });

    // Hamburger menu
    const hamburger = document.querySelector('.hamburger, .menu-toggle, [class*="hamburger"], button[aria-label*="menu"], .mat-icon-button');
    if (hamburger) {
      result.hamburger = {
        tag: hamburger.tagName,
        texto: hamburger.textContent?.trim()?.substring(0, 40),
        clase: hamburger.className?.toString()?.substring(0, 80),
        visible: hamburger.offsetParent !== null,
      };
    }

    // Tabs (mat-tab)
    document.querySelectorAll('mat-tab-group, .mat-tab-label, [role="tab"]').forEach(el => {
      result.tabs.push({
        tag: el.tagName,
        texto: el.textContent?.trim()?.substring(0, 60),
        clase: el.className?.toString()?.substring(0, 80),
        visible: el.offsetParent !== null,
      });
    });

    // Detectar componentes Angular personalizados en la página
    const customElements = new Set();
    document.querySelectorAll('*').forEach(el => {
      const tag = el.tagName.toLowerCase();
      if (tag.includes('app-') || tag.includes('mat-') || tag.includes('cdk-')) {
        customElements.add(tag);
      }
    });
    result.angularComponents = Array.from(customElements).sort();

    // Links de navegación
    document.querySelectorAll('a[routerlink], a[href*="main"]').forEach(el => {
      result.navLinks.push({
        texto: el.textContent?.trim()?.substring(0, 60),
        href: el.getAttribute('href') || el.getAttribute('routerlink'),
        visible: el.offsetParent !== null,
      });
    });

    return result;
  });

  // Imprimir resultados
  console.log(`\nURL: ${diagnostico.url}`);
  console.log(`Viewport width: ${diagnostico.viewportWidth}px`);
  console.log(`version-pc visible: ${diagnostico.versionPC_visible}`);
  console.log(`version-movil visible: ${diagnostico.versionMovil_visible}`);

  console.log(`\n--- COMPONENTES ANGULAR (${diagnostico.angularComponents.length}) ---`);
  diagnostico.angularComponents.forEach(c => console.log(`  ${c}`));

  console.log(`\n--- MAT-SELECTS (${diagnostico.matSelects.length}) ---`);
  diagnostico.matSelects.forEach(s => {
    console.log(`  [${s.index}] id="${s.id}" | texto="${s.texto}"`);
    console.log(`       visible=${s.visible} | display=${s.display} | PC=${s.enVersionPC} | MOVIL=${s.enVersionMovil}`);
    console.log(`       rect: top=${s.rect.top} left=${s.rect.left} w=${s.rect.width} h=${s.rect.height}`);
    console.log(`       aria-label="${s.ariaLabel}" | role="${s.role}"`);
    console.log(`       padres: ${s.padres.join(' > ')}`);
  });

  console.log(`\n--- BREADCRUMBS (${diagnostico.breadcrumbs.length}) ---`);
  diagnostico.breadcrumbs.forEach(b => {
    console.log(`  <${b.tag}> "${b.texto}" | visible=${b.visible} | PC=${b.enVersionPC} | MOVIL=${b.enVersionMovil}`);
    console.log(`       clase="${b.clase}"`);
  });

  console.log(`\n--- BOTONES (${diagnostico.botones.length}) ---`);
  diagnostico.botones.forEach(b => {
    if (b.visible) {
      console.log(`  <${b.tag}> "${b.texto}" | visible=${b.visible} | aria="${b.ariaLabel}"`);
    }
  });

  console.log(`\n--- TABS (${diagnostico.tabs.length}) ---`);
  diagnostico.tabs.forEach(t => {
    console.log(`  <${t.tag}> "${t.texto?.substring(0, 50)}" | visible=${t.visible}`);
  });

  console.log(`\n--- NAV LINKS (${diagnostico.navLinks.length}) ---`);
  diagnostico.navLinks.forEach(l => {
    console.log(`  "${l.texto}" → ${l.href} | visible=${l.visible}`);
  });

  // Ahora intentar abrir el primer mat-select visible para ver las opciones
  console.log('\n--- INTENTANDO ABRIR PRIMER MAT-SELECT VISIBLE ---');

  const primerSelectVisible = diagnostico.matSelects.find(s => s.visible && s.enVersionMovil);
  if (!primerSelectVisible) {
    console.log('No se encontró mat-select visible en version-movil');
    const cualquiera = diagnostico.matSelects.find(s => s.visible);
    if (cualquiera) {
      console.log(`Usando mat-select visible: ${cualquiera.id}`);
    }
  }

  const targetSelect = primerSelectVisible || diagnostico.matSelects.find(s => s.visible);

  if (targetSelect) {
    console.log(`Abriendo mat-select: ${targetSelect.id} ("${targetSelect.texto}")`);

    const sel = await page.$(`#${targetSelect.id}`);
    if (sel) {
      await sel.click();
      await new Promise(r => setTimeout(r, 2000));

      const opciones = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('mat-option, .mat-mdc-option, [role="option"]'))
          .map(el => ({
            texto: el.textContent?.trim(),
            value: el.getAttribute('value') || el.getAttribute('ng-reflect-value'),
            id: el.id,
          }));
      });

      console.log(`\n--- OPCIONES DEL DROPDOWN (${opciones.length}) ---`);
      opciones.forEach((o, i) => {
        console.log(`  [${i}] "${o.texto}" | value="${o.value}" | id="${o.id}"`);
      });

      // Cerrar
      await page.keyboard.press('Escape');
      await new Promise(r => setTimeout(r, 1000));
    }
  }

  // Capturar screenshot
  await page.screenshot({ path: 'diagnostico-mobile.png', fullPage: false });
  console.log('\nScreenshot guardado: diagnostico-mobile.png');

  console.log('\n' + '='.repeat(70));
  console.log('  DIAGNÓSTICO COMPLETO');
  console.log('='.repeat(70));

  // Mantener abierto 10 segundos para inspección visual
  await new Promise(r => setTimeout(r, 10000));
  await browser.close();
})();
