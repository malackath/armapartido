// Prueba de punta a punta de la demo comercial (Club Rambla Pádel): los 10 escenarios del pedido del 03/12/2026,
// con dos navegadores a la vez: la Mac del club (dueña, 1440 px) y el iPhone del jugador (Martín, 390 px).
// Uso: node scripts/verify-demo-ia.cjs <url> <carpeta-capturas>
//   url: http://127.0.0.1:5173 (emuladores con VITE_DEMO_MODE=1) o la demo publicada.
// Hay que correrla entre las 8 y las 20 (hora de Uruguay): de 23 a 8 la app no manda avisos y el turno del guion
// tiene que tener al menos 2 h 30 por delante. Antes de las 8 la prueba lo dice y termina.
// Los jugadores "Virtual" contestan solos (decisión simulada y etiquetada); todo lo demás es real.
const { chromium } = require('playwright');
const fs = require('node:fs');

const URL = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = process.argv[3] || './capturas-demo-ia';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push(`OK    ${name}`);
  } catch (e) {
    results.push(`FALLA ${name}: ${e.message.split('\n')[0]}`);
    // Para saber en qué estaba la pantalla cuando falló.
    const n = name.split('.')[0];
    for (const [who, p] of [['mac', globalThis.__mac], ['iphone', globalThis.__phone]]) await p?.screenshot({ path: `${OUT}/falla-${n}-${who}.png` }).catch(() => undefined);
  }
};
const until = async (fn, ms = 60000, every = 1500) => {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < ms) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, every));
  }
  throw new Error(`no pasó en ${ms / 1000} s`);
};

(async () => {
  const uy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Montevideo' }));
  if (uy.getHours() < 8 || uy.getHours() >= 20) {
    console.log(`Son las ${uy.getHours()}:${String(uy.getMinutes()).padStart(2, '0')} en Uruguay: los avisos salen de 8 a 23 y el guion necesita 2 h 30 por delante. Correla entre las 8 y las 20.`);
    process.exit(2);
  }
  const b = await chromium.launch();
  const ctxOpts = { locale: 'es-UY', timezoneId: 'America/Montevideo' };
  const mac = await (await b.newContext({ ...ctxOpts, viewport: { width: 1440, height: 1000 } })).newPage();
  const phone = await (await b.newContext({ ...ctxOpts, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })).newPage();
  globalThis.__mac = mac;
  globalThis.__phone = phone;
  const errs = [];
  for (const p of [mac, phone]) p.on('pageerror', (e) => errs.push(e.message));
  const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });

  // Entrar: la dueña en la Mac, Martín en el iPhone (botones "Entrar como…" de la demo).
  await mac.goto(`${URL}/?club=rambla`);
  await mac.getByText('Entrar como dueña del club').click({ timeout: 40000 });
  await mac.waitForTimeout(6000);
  await phone.goto(`${URL}/?club=rambla`);
  await phone.getByText('Entrar como jugador (5ta)').click({ timeout: 40000 });
  await phone.waitForTimeout(6000);

  await mac.goto(`${URL}/?club=rambla&tab=control`);
  // Base recién cargada (seed-demo.ts solo trae Los Jacarandás y Club del Parque): Rambla todavía no existe y el
  // centro de control no aparece. En emuladores se crea con la misma función del botón (demoEscenarioCargar, la
  // única que puede crear Rambla de cero), entrando como la dueña. Contra la demo publicada no se hace nada.
  if (!(await mac.waitForSelector('[data-testid=centro-de-control]', { timeout: 15000 }).catch(() => null))) {
    if (!/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(URL)) throw new Error('No aparece el centro de control: ¿existe el club Rambla (rambla_padel) en esta base?');
    console.log('Rambla no existe en esta base: lo creo con demoEscenarioCargar (escenario base) en los emuladores.');
    const pass = process.env.DEMO_PASSWORD || 'prueba-local-123';
    const login = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'dueno@demo.armapartido.com', password: pass, returnSecureToken: true }),
    }).then((r) => r.json());
    if (!login.idToken) throw new Error(`no pude entrar como la dueña en el emulador: ${JSON.stringify(login).slice(0, 200)}`);
    const r = await fetch('http://127.0.0.1:5001/demo-armapartido/southamerica-east1/demoEscenarioCargar', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${login.idToken}` },
      body: JSON.stringify({ data: { clubId: 'rambla_padel', escenario: 'base' } }),
    }).then((x) => x.json());
    if (!r.result) throw new Error(`demoEscenarioCargar falló: ${JSON.stringify(r).slice(0, 300)}`);
    console.log(`Rambla creado: ${r.result.written} documentos.`);
    await mac.goto(`${URL}/?club=rambla&tab=control`);
    await mac.waitForSelector('[data-testid=centro-de-control]', { timeout: 30000 });
  }
  await mac.selectOption('select >> nth=0', 'base').catch(() => undefined);
  await mac.getByTestId('cargar-escenario').click();
  // Esperar a que termine ESTA carga: el botón vuelve a estar activo y En vivo ya tiene la Cancha 3 libre (si no, se
  // confunde con el "Escenario cargado" de la corrida anterior).
  await mac.waitForTimeout(2000);
  await until(async () => {
    if (await mac.getByTestId('cargar-escenario').isDisabled()) return false;
    const feed = await mac.getByTestId('en-vivo').innerText();
    return /Escenario "base" cargado/.test(feed) && /Cancha 3 .* libre → busca/.test(feed);
  }, 120000);
  await mac.waitForTimeout(3000);

  await step('8. La IA detecta la cancha vacía y abre la búsqueda (decisión con explicación)', async () => {
    const feed = await mac.getByTestId('en-vivo').innerText();
    if (!/Cancha 3 .* libre → busca/.test(feed)) throw new Error('no está "Cancha 3 … libre → busca" en En vivo');
    // El "Ver por qué" de la línea de la Cancha 3 (en el feed puede haber otras decisiones de la misma hora).
    const idx = await mac.getByTestId('en-vivo').evaluate((feed) => {
      const links = [...feed.querySelectorAll('a,button')].filter((el) => /Ver por qué/.test(el.textContent || ''));
      // La línea de cada link: el ancestro más alto que contiene un solo "Ver por qué".
      const lineOf = (el) => {
        let row = el;
        while (row.parentElement && row.parentElement !== feed && [...row.parentElement.querySelectorAll('a,button')].filter((x) => /Ver por qué/.test(x.textContent || '')).length === 1) row = row.parentElement;
        return row.textContent || '';
      };
      return links.findIndex((el) => /Cancha 3 .* libre → busca/.test(lineOf(el)));
    });
    if (idx < 0) throw new Error('no encontré "Ver por qué" en la línea de la Cancha 3');
    await mac.getByTestId('en-vivo').getByText('Ver por qué').nth(idx).click();
    await mac.waitForSelector('[data-testid=decision-explicacion]');
    await shot(mac, '08-decision-cancha-libre');
  });

  await step('2. La IA revisa horarios y elige jugadores compatibles (candidatos en orden, excluidos con motivo)', async () => {
    const t = await mac.getByTestId('decision-detalle').innerText();
    if (!/Candidatos en orden/i.test(t)) throw new Error('sin lista de candidatos');
    if (!/No los avisó/i.test(t)) throw new Error('sin excluidos');
  });

  // Índice del botón "Me sumo" cuya tarjeta (el ancestro más alto con un solo "Me sumo") nombra la Cancha 3; -1 si no hay.
  const meSumoCancha3 = () => phone.evaluate(() => {
    const bs = [...document.querySelectorAll('button')].filter((b) => (b.textContent || '').trim() === 'Me sumo');
    const cardOf = (el) => {
      let c = el;
      while (c.parentElement && [...c.parentElement.querySelectorAll('button')].filter((b) => (b.textContent || '').trim() === 'Me sumo').length === 1) c = c.parentElement;
      return c.textContent || '';
    };
    return bs.findIndex((b) => /Cancha 3/.test(cardOf(b)));
  });

  await step('3. La IA manda las invitaciones (1ra tanda) y le llega a Martín en el iPhone', async () => {
    await phone.goto(`${URL}/?club=rambla&tab=home`);
    await until(async () => (await meSumoCancha3()) >= 0, 60000);
    await shot(phone, '03-invitacion-iphone');
  });

  await step('4. Martín confirma con "Me sumo" (gana el lugar de verdad)', async () => {
    // El "Me sumo" de la invitación de la Cancha 3 (puede haber otras invitaciones, p. ej. el suplente de mañana).
    const idx = await meSumoCancha3();
    if (idx < 0) throw new Error('no está la invitación de la Cancha 3');
    await phone.getByRole('button', { name: 'Me sumo' }).nth(idx).click();
    // Después del "Me sumo", Inicio muestra el partido en "Tu próximo partido" (Cancha 3, buscando a los que faltan).
    await until(async () => /Tus? próximos? partidos?[\s\S]*Cancha 3/i.test(await phone.locator('main').innerText()), 30000);
    await shot(phone, '04-me-sume');
  });

  await step('5. Se completa con jugadores virtuales y la cancha queda reservada (candado contra duplicados)', async () => {
    await until(async () => /reservada · candado OK/.test(await mac.getByTestId('en-vivo').innerText()), 240000, 3000);
    await shot(mac, '05-reservada');
  });

  await step('6. El calendario del club se actualiza (Mostrador muestra la Cancha 3 reservada)', async () => {
    const estado = await mac.getByTestId('canchas-estado').innerText();
    if (!/Cancha 3[\s\S]*reservada/.test(estado)) throw new Error(`estado: ${estado.replace(/\n/g, ' ')}`);
    await mac.goto(`${URL}/?club=rambla&tab=staff`);
    await mac.waitForTimeout(5000);
    await shot(mac, '06-mostrador');
    await mac.goto(`${URL}/?club=rambla&tab=control`);
    await mac.waitForSelector('[data-testid=centro-de-control]');
  });

  await step('7. Un jugador cancela y la IA busca suplente', async () => {
    await mac.getByTestId('simular-cancelacion').click();
    await until(async () => /se bajó un jugador → busca reemplazo/.test(await mac.getByTestId('en-vivo').innerText()), 60000);
    await shot(mac, '07-reemplazo');
  });

  await step('1. El jugador pide partido por WhatsApp (probador) y la IA arma la Cancha 2 a las 21:30', async () => {
    const box = mac.getByLabel('Mensaje de WhatsApp');
    await box.fill('quiero jugar hoy a la noche');
    await mac.keyboard.press('Enter');
    await until(async () => /armé Cancha 2|Hay uno armándose/.test(await mac.getByTestId('probador-whatsapp').innerText()), 30000);
    await mac.getByTestId('probador-whatsapp').screenshot({ path: `${OUT}/01-whatsapp.png` });
  });

  await step('9. La dueña supervisa la IA: Decisiones de la IA y Panel en vivo en el Admin', async () => {
    await mac.goto(`${URL}/?club=rambla&tab=admin`);
    await mac.getByRole('button', { name: 'Decisiones de la IA' }).first().click();
    await mac.waitForSelector('[data-testid=decisiones-lista]', { timeout: 20000 });
    await shot(mac, '09-decisiones');
    await mac.getByRole('button', { name: 'Panel en vivo' }).first().click();
    await mac.waitForTimeout(2500);
    await shot(mac, '09-panel');
  });

  await step('10. Martín ve sus partidos en el iPhone (el de la Cancha 3 y el pedido por WhatsApp)', async () => {
    await phone.goto(`${URL}/?club=rambla&tab=home`);
    await until(async () => /Tus? próximos? partidos?/i.test(await phone.locator('main').innerText()), 30000);
    await phone.screenshot({ path: `${OUT}/10-mis-partidos.png`, fullPage: true }); // página entera: los partidos quedan más abajo
  });

  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('OK')).length}/${results.length} OK`);
  if (errs.length) console.log('Errores de la página:', [...new Set(errs)].slice(0, 5).join(' | '));
  await b.close();
  process.exit(results.some((r) => r.startsWith('FALLA')) ? 1 : 0);
})().catch((e) => {
  console.error('FALLA', e.message);
  process.exit(1);
});
