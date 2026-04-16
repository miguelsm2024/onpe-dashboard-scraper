/**
 * =============================================================================
 * TikTok Live Chat Scraper
 * =============================================================================
 *
 * Script que escucha y captura mensajes del chat en vivo de TikTok.
 * Usa Puppeteer para abrir un live y monitorizar los mensajes en tiempo real.
 *
 * Uso:
 *   node tiktok-live-scraper.js <username>
 *
 * Ejemplo:
 *   node tiktok-live-scraper.js khaby.lame
 *
 * =============================================================================
 */

const puppeteer = require('puppeteer');

const CONFIG = {
  // URL de TikTok Live - usar el username del creator
  URL_BASE: 'https://www.tiktok.com/live',

  VIEWPORT: { width: 800, height: 600 },

  DELAY: {
    MIN: 500,
    MAX: 1500,
    CHECK_MESSAGES: 2000,
  },

  // Selectores típicos del chat de TikTok Live (verificar en cada sesión)
  SELECTORES: {
    CHAT_CONTAINER: '[data-e2e="live-chat"]',
    MENSAJE: '.tiktok-live-chat-item, [class*="chat-message"]',
    USUARIO: '[class*="chat-user-name"], [class*="user-name"]',
    TEXTO: '[class*="chat-text"], [class*="message-content"]',
  },
};

function log(mensaje, tipo = 'INFO') {
  const timestamp = new Date().toLocaleTimeString('es-PE');
  const iconos = {
    INFO: '📋',
    OK: '✅',
    ERROR: '❌',
    MSG: '💬',
    WARN: '⚠️',
  };
  console.log(`[${timestamp}] ${iconos[tipo] || '📋'} [${tipo}] ${mensaje}`);
}

function delayAleatorio(min = CONFIG.DELAY.MIN, max = CONFIG.DELAY.MAX) {
  const ms = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function iniciarNavegador(username) {
  log(`Iniciando navegador para @${username}...`);

  const browser = await puppeteer.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport(CONFIG.VIEWPORT);

  // Navegar al live del usuario
  const urlLive = `${CONFIG.URL_BASE}/${username}`;
  log(`Navegando a: ${urlLive}`);
  await page.goto(urlLive, { waitUntil: 'networkidle2' });

  await delayAleatorio();
  return { browser, page };
}

async function esperarQueLiveEmpiece(page) {
  log('Esperando que el live comience...', 'INFO');

  try {
    // Buscar indicador de live activo
    await page.waitForSelector('[data-e2e="live-badge"], [class*="live-indicator"]', {
      timeout: 30000
    });
    log('¡Live detectado! Comenzando a escuchar mensajes...', 'OK');
    return true;
  } catch {
    // Puede que el live ya esté activo y no tenga ese indicador
    log('No se encontró indicador de live, verificando contenido...', 'WARN');
    await delayAleatorio(2000, 4000);
    return true;
  }
}

async function capturarMensajes(page, mensajesAnteriores = []) {
  // Intentar encontrar mensajes en el chat
  const mensajes = await page.evaluate((selectores) => {
    const resultado = [];

    // Intentar múltiples selectores
    const elementos = document.querySelectorAll(selectores.MENSAJE);

    elementos.forEach((el) => {
      try {
        const usuario = el.querySelector(selectores.USUARIO)?.textContent?.trim();
        const texto = el.querySelector(selectores.TEXTO)?.textContent?.trim();

        if (usuario && texto) {
          resultado.push({ usuario, texto });
        }
      } catch (e) {
        // Ignorar errores en elementos individuales
      }
    });

    return resultado;
  }, CONFIG.SELECTORES);

  // Filtrar solo mensajes nuevos
  const nuevos = mensajes.filter(m =>
    !mensajesAnteriores.some(prev => prev.usuario === m.usuario && prev.texto === m.texto)
  );

  return nuevos;
}

async function monitorearLive(page) {
  log('Iniciando monitoreo del chat en vivo...', 'INFO');

  let mensajesRegistrados = [];
  let contadorCiclos = 0;

  while (true) {
    try {
      await delayAleatorio(CONFIG.DELAY.CHECK_MESSAGES - 500, CONFIG.DELAY.CHECK_MESSAGES + 500);

      const nuevosMensajes = await capturarMensajes(page, mensajesRegistrados);

      if (nuevosMensajes.length > 0) {
        nuevosMensajes.forEach(m => {
          log(`💬 ${m.usuario}: ${m.texto}`, 'MSG');
          mensajesRegistrados.push(m);
        });
      }

      contadorCiclos++;
      if (contadorCiclos % 10 === 0) {
        log(`Checkpoint: ${mensajesRegistrados.length} mensajes capturados`, 'INFO');
      }

    } catch (error) {
      log(`Error capturando mensajes: ${error.message}`, 'ERROR');
      await delayAleatorio(3000, 6000);
    }
  }
}

(async () => {
  const args = process.argv.slice(2);
  const username = args[0];

  if (!username) {
    console.log('\nUso: node tiktok-live-scraper.js <username>');
    console.log('Ejemplo: node tiktok-live-scraper.js khaby.lame\n');
    process.exit(1);
  }

  console.log('\n' + '='.repeat(60));
  console.log('  TikTok Live Chat Scraper');
  console.log('  Usuario: @' + username);
  console.log('='.repeat(60) + '\n');

  let browser = null;

  try {
    const resultado = await iniciarNavegador(username);
    browser = resultado.browser;
    const page = resultado.page;

    // Esperar a que el live comience
    await esperarQueLiveEmpiece(page);

    // Monitorear mensajes
    await monitorearLive(page);

  } catch (error) {
    log(`Error fatal: ${error.message}`, 'ERROR');
    console.error(error.stack);

    if (browser) {
      await browser.close();
    }

    process.exit(1);
  }
})();