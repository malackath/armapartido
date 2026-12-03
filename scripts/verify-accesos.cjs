// Auditoría de accesos por rol (03/12/2026): app del jugador (rambla) y "Armá Partido Club" (club-demo).
// Completa a verify-instalaciones.cjs (PR #8) con lo que no cubría:
//  - cambio de sesión arrancando en Admin y en Centro de control (no solo en Mostrador), en la misma pestaña;
//  - el menú de la cuenta del jugador no ofrece Mostrador, Cantina, Admin, Plataforma ni Centro de control;
//  - "Atrás" del navegador después de cerrar sesión y recargar con la sesión guardada;
//  - encargado y cantina con ?tab= de pantallas que no les tocan.
// Uso (emuladores con la demo y el escenario base de Rambla cargados):
//   node scripts/verify-accesos.cjs http://127.0.0.1:5173 <carpeta>
// Solo mira pantallas: los permisos de datos se prueban aparte (scripts/reglas/accesos.rules-test.mjs y
// functions/test/accesos.emulator.mjs).
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const OUT = process.argv[3] || './capturas-accesos';
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, bad = 0;
const check = (label, cond, info = '') => { console.log(`${cond ? 'OK ' : 'FALLA'} ${label}${info ? ' · ' + info : ''}`); cond ? ok++ : bad++; };
const MAC = { viewport: { width: 1440, height: 900 } };
const IPHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
const GESTION_MENU = ['Mostrador', 'Cantina', 'Admin del club', 'Plataforma', 'Centro de control'];
// Solo emuladores: arma cada caso de la sección D como administrador ("Bearer owner") y lo deja como estaba.
const PROJ = 'demo-armapartido';
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const FS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`;
const seededUid = async (key) => (await (await fetch(`${FS}/demo/meta`, { headers: OWNER })).json())?.fields?.uids?.mapValue?.fields?.[key]?.stringValue ?? null;
const setSeededPlatformUid = async (v) => {
  const r = await fetch(`${FS}/demo/meta?updateMask.fieldPaths=uids.plataforma`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: { uids: { mapValue: { fields: { plataforma: { stringValue: v } } } } } }) });
  if (!r.ok) throw new Error(`demo/meta ${r.status}`);
};
const setAdminDoc = async (uid, on) => {
  const r = on
    ? await fetch(`${FS}/admins/${uid}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: { uid: { stringValue: uid }, createdAt: { timestampValue: new Date().toISOString() } } }) })
    : await fetch(`${FS}/admins/${uid}`, { method: 'DELETE', headers: OWNER });
  if (!r.ok) throw new Error(`admins ${r.status}`);
};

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
  const enter = async (p, who) => { await p.getByText(`Entrar como ${who}`).click({ timeout: 40000 }); await p.waitForTimeout(7000); };
  const body = (p) => p.locator('body').innerText().catch(() => '');
  const inMostrador = async (p) => (await p.getByTestId('boton-leer-cuponera').count()) > 0;
  const inControl = async (p) => (await p.getByTestId('centro-de-control').count()) > 0;
  const inGestion = async (p) =>
    (await inMostrador(p)) || (await inControl(p)) || /Estás en la gestión del club|Plataforma ·|Marcas de los clubes/.test(await body(p));
  const watchGestion = async (p, ms) => { const end = Date.now() + ms; let seen = false; while (Date.now() < end) { if (await inGestion(p).catch(() => false)) seen = true; await p.waitForTimeout(120); } return seen; };
  const openMenu = async (p) => { await p.locator('header button[aria-expanded]').first().click(); await p.waitForTimeout(600); };
  const closeMenu = async (p) => { await p.keyboard.press('Escape'); await p.mouse.click(5, 880); await p.waitForTimeout(300); };
  // Entradas de gestión visibles en el encabezado y en el menú de la cuenta.
  const gestionEntries = async (p) => {
    await openMenu(p);
    const found = [];
    for (const label of GESTION_MENU) {
      const n = await p.locator('header').getByText(label, { exact: true }).count();
      if (n) found.push(label);
    }
    await closeMenu(p);
    return found;
  };
  const logout = async (p) => {
    await openMenu(p);
    await p.getByText('Cerrar sesión').click();
    await p.waitForSelector('text=/Probá la demo|Entrá a tu club/', { timeout: 20000 });
  };

  // A. Dueña en Admin → cerrar sesión → jugador (misma pestaña, mismo club). Lo mismo desde Centro de control.
  for (const [tab, isIn, name] of [['admin', async (p) => /Estás en la gestión del club/.test(await body(p)), 'Admin'], ['control', inControl, 'Centro de control']]) {
    for (const host of ['rambla', 'club-demo']) {
      const { ctx, p } = await open(MAC);
      await p.goto(`http://${host}.armapartido.com/?tab=${tab}`);
      await enter(p, 'dueña del club');
      const before = await isIn(p);
      const menuDuena = await gestionEntries(p);
      await p.screenshot({ path: `${OUT}/A-${host}-${tab}-1-duena.png` });
      await logout(p);
      await p.getByText('Entrar como jugador (5ta)').click({ timeout: 40000 });
      const leaked = await watchGestion(p, 9000);
      const txt = await body(p);
      const menuJugador = await gestionEntries(p);
      await p.screenshot({ path: `${OUT}/A-${host}-${tab}-2-jugador.png` });
      check(`${host} · dueña en ${name} → cerrar sesión → jugador: nunca ve gestión y queda en Inicio`,
        before && !leaked && /Inicio/.test(txt) && !(await inGestion(p)),
        `antes en ${name}=${before}, apareció gestión=${leaked}`);
      check(`${host} · menú del jugador sin entradas de gestión (dueña tenía: ${menuDuena.join(', ')})`,
        menuDuena.length > 0 && menuJugador.length === 0, `jugador ve: [${menuJugador.join(', ')}]`);

      // A2. "Atrás" del navegador y recarga con la sesión del jugador guardada.
      await p.goBack().catch(() => {});
      const leakBack = await watchGestion(p, 5000);
      await p.goto(`http://${host}.armapartido.com/?tab=${tab}`);
      const leakReload = await watchGestion(p, 9000);
      check(`${host} · jugador: Atrás y recarga con ?tab=${tab} y sesión guardada no muestran gestión`, !leakBack && !leakReload,
        `atrás=${leakBack}, recarga=${leakReload}`);
      await ctx.close();
    }
  }

  // B. Encargado y cantina con pantallas que no les tocan.
  for (const [who, tabs, allowed] of [
    // El encargado usa el Mostrador; la pantalla Cantina es de admin o del rol cantina (App.tsx canAccessCantina).
    ['encargado de mostrador', ['admin', 'control', 'platform', 'cantina'], []],
    // Romina es cantina de Los Jacarandás; en Rambla no tiene rol: no ve ninguna pantalla de gestión.
    ['encargada de cantina', ['staff', 'cantina', 'admin', 'control', 'platform'], []],
  ]) {
    for (const tab of tabs) {
      const { ctx, p } = await open(MAC);
      await p.goto(`http://club-demo.armapartido.com/?tab=${tab}`);
      await p.getByText('Entrar como').first().waitFor({ timeout: 40000 }).catch(() => {});
      const label = (await p.getByText(`Entrar como ${who}`, { exact: false }).count()) ? who : null;
      if (!label) { check(`${who} con ?tab=${tab}`, false, 'no encontré el botón de entrada'); await ctx.close(); continue; }
      await p.getByText(`Entrar como ${who}`).first().click({ timeout: 40000 });
      await p.waitForTimeout(8000);
      const txt = await body(p);
      const wrong =
        (tab === 'admin' && /Estás en la gestión del club/.test(txt) && !(await inMostrador(p)) && !/Cantina/.test(txt.slice(0, 400))) ||
        (tab === 'control' && (await inControl(p))) ||
        (tab === 'platform' && /Plataforma ·|Marcas de los clubes/.test(txt)) ||
        (tab === 'staff' && (await inMostrador(p))) ||
        (tab === 'cantina' && !allowed.includes('cantina') && /Estás en la gestión del club/.test(txt));
      const entries = await gestionEntries(p);
      await p.screenshot({ path: `${OUT}/B-${who.split(' ')[0]}-${tab}.png` });
      const expectEntries = who === 'encargada de cantina' ? [] : ['Mostrador'];
      check(`${who} con ?tab=${tab}: ${allowed.includes(tab) ? 'puede' : 'no entra'}; menú = [${expectEntries.join(' + ')}]`,
        !wrong && JSON.stringify(entries) === JSON.stringify(expectEntries), `menú [${entries.join(', ')}]`);
      await ctx.close();
    }
  }

  // C. App del club en el celular (390 px): dueña en Mostrador → jugador.
  {
    const { ctx, p } = await open(IPHONE);
    await p.goto('http://club-demo.armapartido.com/?tab=staff');
    await enter(p, 'dueña del club');
    const before = await inMostrador(p);
    await logout(p);
    await p.getByText('Entrar como jugador (5ta)').click({ timeout: 40000 });
    const leaked = await watchGestion(p, 9000);
    const entries = await gestionEntries(p);
    await p.screenshot({ path: `${OUT}/C-celular-club-jugador.png` });
    check('Celular · app del club: dueña → jugador sin gestión ni entradas de gestión', before && !leaked && entries.length === 0, `antes=${before}, gestión=${leaked}, menú=[${entries.join(', ')}]`);
    await ctx.close();
  }

  // D. Quién ve la gestión de la PLATAFORMA (PR #13, corrección 03/12): misma regla que esPlataforma del servidor.
  const platformCase = async (who, shot) => {
    const { ctx, p } = await open(MAC);
    await p.goto(`${BASE}/?tab=platform`);
    await enter(p, who);
    await p.waitForTimeout(3000);
    const txt = await body(p);
    const sees = /Plataforma ·|Marcas de los clubes/.test(txt);
    const entries = await gestionEntries(p);
    await p.screenshot({ path: `${OUT}/D-${shot}.png` });
    await ctx.close();
    return { sees: sees || entries.includes('Plataforma'), entries };
  };
  {
    const r = await platformCase('dueño de la plataforma', 'equipo-sembrado');
    check('D1. Equipo sembrado (uid = demo/meta.uids.plataforma) ve Plataforma', r.sees, `menú [${r.entries.join(', ')}]`);
  }
  {
    const original = await seededUid('plataforma');
    await setSeededPlatformUid('otro-uid-sembrado');
    try {
      const r = await platformCase('dueño de la plataforma', 'equipo-no-sembrado');
      check('D2. Mismo mail de Equipo con un uid que demo/meta no nombra (= cuenta nueva) NO ve Plataforma', !r.sees, `menú [${r.entries.join(', ')}]`);
    } finally { if (original) await setSeededPlatformUid(original); }
    check('D2b. demo/meta quedó como estaba', (await seededUid('plataforma')) === original);
  }
  {
    const lucia = await seededUid('jugadora');
    const sin = await platformCase('jugadora (4ta)', 'jugadora-sin-permiso');
    check('D3. Cuenta sin permiso (jugadora) con ?tab=platform NO ve Plataforma', !sin.sees, `menú [${sin.entries.join(', ')}]`);
    await setAdminDoc(lucia, true);
    try {
      const con = await platformCase('jugadora (4ta)', 'jugadora-con-admins');
      check('D4. La misma cuenta con admins/{uid} (administrador autorizado) SÍ ve Plataforma', con.sees, `menú [${con.entries.join(', ')}]`);
    } finally { await setAdminDoc(lucia, false); }
  }

  await b.close();
  console.log(`\n${ok} OK, ${bad} con falla`);
  process.exit(bad ? 1 : 0);
})();
