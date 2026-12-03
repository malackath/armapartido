// T-14/T-33: las dos instalaciones de la demo comercial (03/12/2026).
// Jugador en rambla.armapartido.com (Inicio) y "Armá Partido Club" en club-demo.armapartido.com (/?tab=staff, Mostrador).
// Simula los dos dominios desviando *.armapartido.com al servidor local (no toca internet). Mismo motor y mismos datos.
// Uso (emuladores con la demo y el escenario de Rambla cargados): node scripts/verify-instalaciones.cjs http://127.0.0.1:5173 <carpeta>
// No es una prueba en un iPhone real: el "iPhone" es una ventana de 390 px con agente de Safari.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const OUT = process.argv[3] || './capturas-instalaciones';
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, bad = 0;
const check = (label, cond, info = '') => { console.log(`${cond ? 'OK ' : 'FALLA'} ${label}${info ? ' · ' + info : ''}`); cond ? ok++ : bad++; };
const IPHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
const MAC = { viewport: { width: 1440, height: 900 } };

(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults'] });
  const open = async (opts) => {
    const ctx = await b.newContext({ ...opts, locale: 'es-UY', timezoneId: 'America/Montevideo' });
    await ctx.route(/^https?:\/\/[a-z0-9-]+\.armapartido\.com\//, async (route) => {
      const u = new URL(route.request().url());
      try { await route.fulfill({ response: await route.fetch({ url: BASE + u.pathname + u.search }) }); } catch { await route.abort(); }
    });
    return { ctx, p: await ctx.newPage() };
  };
  const manifestOf = async (p) => {
    const href = await p.evaluate(() => document.querySelector('link[rel="manifest"]')?.getAttribute('href'));
    const m = await p.evaluate(async (h) => (await fetch(h)).json(), href);
    return { href, m, apple: await p.evaluate(() => document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content) };
  };
  const enter = async (p, who) => { await p.getByText(`Entrar como ${who}`).click({ timeout: 40000 }); await p.waitForTimeout(7000); };
  const inMostrador = async (p) => (await p.getByTestId('boton-leer-cuponera').count()) > 0;

  // 1. Jugador: abre el start_url de su manifiesto en rambla.armapartido.com.
  {
    const { ctx, p } = await open(IPHONE);
    await p.goto('http://rambla.armapartido.com/');
    await p.waitForTimeout(1500);
    const { href, m, apple } = await manifestOf(p);
    check('Jugador: manifiesto de Rambla', href === '/clubes/rambla/manifest.webmanifest', href);
    check('Jugador: id, start_url y scope', m.id === '/?club=rambla' && m.start_url === '/?club=rambla' && m.scope === '/', `id=${m.id} start_url=${m.start_url} scope=${m.scope}`);
    check('Jugador: nombre e ícono', m.name === 'Rambla · Armá Partido' && m.short_name === 'Rambla' && m.icons.every((i) => i.src.startsWith('/clubes/rambla/')), `${m.name} / ${m.short_name}`);
    check('Jugador: nombre debajo del ícono en el iPhone', apple === 'Rambla', apple);
    await p.goto('http://rambla.armapartido.com' + m.start_url);
    await enter(p, 'jugador (5ta)');
    const title = await p.title();
    const txt = await p.locator('body').innerText();
    check('Jugador: entra a Inicio de Club Rambla Pádel', !(await inMostrador(p)) && /Rambla/.test(title + txt) && /Inicio/.test(txt), `título "${title}"`);
    await p.screenshot({ path: `${OUT}/1-jugador-inicio-390.png` });
    await ctx.close();
  }

  // 2. Computadora del club: club-demo.armapartido.com, "Armá Partido Club", entra al Mostrador.
  for (const [who, expectStaff] of [['dueña del club', true], ['encargado de mostrador', true], ['jugador (5ta)', false]]) {
    const { ctx, p } = await open(MAC);
    await p.goto('http://club-demo.armapartido.com/');
    await p.waitForTimeout(1500);
    const { href, m, apple } = await manifestOf(p);
    if (who === 'dueña del club') {
      check('Club: manifiesto propio', href === '/clubes/clubdemo/manifest.webmanifest', href);
      check('Club: id, start_url y scope', m.id === '/?tab=staff' && m.start_url === '/?tab=staff' && m.scope === '/', `id=${m.id} start_url=${m.start_url} scope=${m.scope}`);
      check('Club: nombre e ícono propios', m.name === 'Armá Partido Club' && m.icons.every((i) => i.src.startsWith('/clubes/clubdemo/')), `${m.name} / ${m.short_name}`);
      check('Club: distinto del jugador', m.id !== '/?club=rambla' && apple === 'AP Club', `nombre iPhone=${apple}`);
    }
    await p.goto('http://club-demo.armapartido.com' + m.start_url);
    await enter(p, who);
    const title = await p.title();
    const staff = await inMostrador(p);
    const txt = await p.locator('body').innerText();
    if (expectStaff) check(`Club (${who}): entra al Mostrador de Rambla`, staff && /Rambla/.test(txt), `título "${title}"`);
    else check('Club (jugador): instalar no da permisos, vuelve a Inicio sin Mostrador', !staff && /Inicio/.test(txt), `título "${title}"`);
    await p.screenshot({ path: `${OUT}/2-club-${who.split(' ')[0]}-1440.png` });
    await ctx.close();
  }

  // 3. Los Jacarandás y Padel Club siguen con su manifiesto de siempre.
  for (const [host, want] of [['losjacarandas', '/clubes/losjacarandas/manifest.webmanifest'], ['padelclub', '/clubes/padelclub/manifest.webmanifest']]) {
    const { ctx, p } = await open(IPHONE);
    await p.goto(`http://${host}.armapartido.com/`);
    await p.waitForTimeout(1500);
    const { href, m } = await manifestOf(p);
    check(`${host}: sin cambios`, href === want && m.start_url === `/?club=${host}`, `${href} start_url=${m.start_url}`);
    await ctx.close();
  }
  await b.close();
  console.log(`\n${ok} OK, ${bad} con falla`);
  process.exit(bad ? 1 : 0);
})();
