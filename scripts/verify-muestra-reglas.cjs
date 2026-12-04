// T-15b (04/12/2026): la demo con las REGLAS CERRADAS propuestas (PR #11) y el reinicio de la muestra por el servidor.
// Correr con los emuladores levantados con esas reglas (firebase.demo-cerrada.json), la demo sembrada con
// `FIREBASE_EMULATORS=1 DEMO_PASSWORD=... npx tsx scripts/seed-demo.ts` (Admin SDK: no abre reglas) y la app en 5173:
//   node scripts/verify-muestra-reglas.cjs http://127.0.0.1:5173 <carpeta>
// Solo emuladores (usa "Bearer owner" para preparar la hora de la muestra y leer el resultado).
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const OUT = process.argv[3] || './capturas-muestra';
const PW = process.env.DEMO_PASSWORD || 'prueba-local-123';
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, bad = 0;
const check = (label, cond, info = '') => { console.log(`${cond ? 'OK ' : 'FALLA'} ${label}${info ? ' · ' + info : ''}`); cond ? ok++ : bad++; };

const PROJ = 'demo-armapartido';
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const FS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`;
const meta = async () => (await (await fetch(`${FS}/demo/meta`, { headers: OWNER })).json()).fields ?? {};
const setResetAt = async (iso) => {
  const r = await fetch(`${FS}/demo/meta?updateMask.fieldPaths=resetAt&updateMask.fieldPaths=refreshingAt`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: { resetAt: { timestampValue: iso } } }) });
  if (!r.ok) throw new Error(`demo/meta ${r.status}`);
};
// Cliente REST "como el celular": token de la cuenta y escrituras que pasan por las reglas.
const signIn = async (email) => {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) });
  const j = await r.json();
  if (!j.idToken) throw new Error(`no entra ${email}`);
  return j;
};
const asUser = (tok) => ({ Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' });
const patch = (tok, path, fields, mask) => fetch(`${FS}/${path}?${mask.map((m) => `updateMask.fieldPaths=${m}`).join('&')}`, { method: 'PATCH', headers: asUser(tok), body: JSON.stringify({ fields }) });
const call = async (tok, fn, data) => {
  const r = await fetch(`http://127.0.0.1:5001/${PROJ}/southamerica-east1/${fn}`, { method: 'POST', headers: asUser(tok), body: JSON.stringify({ data }) });
  const j = await r.json();
  return j.error ? { error: j.error.status } : j.result;
};

(async () => {
  const jugador = await signIn('jugador@demo.armapartido.com');
  const duena = await signIn('dueno@demo.armapartido.com');
  const equipo = await signIn('plataforma@demo.armapartido.com');

  console.log('— Reglas cerradas: el celular ya no puede rearmar la muestra por su cuenta');
  {
    const r = await patch(jugador.idToken, 'demo/meta', { refreshingAt: { timestampValue: new Date().toISOString() } }, ['refreshingAt']);
    check('R1. Un jugador no escribe demo/meta (lo que hacía refreshDemoIfStale)', r.status === 403, `HTTP ${r.status}`);
    const r2 = await patch(duena.idToken, 'clubs/los_jacarandas', { basePrice: { integerValue: '1' } }, ['basePrice']);
    check('R2. La dueña no escribe Los Jacarandás directo (lo que hacía el botón viejo)', r2.status === 403, `HTTP ${r2.status}`);
    const r3 = await patch(equipo.idToken, 'demo/meta', { 'uids': { mapValue: { fields: { plataforma: { stringValue: 'x' } } } } }, ['uids.plataforma']);
    check('R3. La cuenta Equipo tampoco cambia demo/meta', r3.status === 403, `HTTP ${r3.status}`);
    const r4 = await fetch(`${FS}/demo/meta`, { headers: asUser(jugador.idToken) });
    check('R4. Con sesión se lee demo/meta (control)', r4.status === 200, `HTTP ${r4.status}`);
  }

  console.log('— Reinicio manual (servidor)');
  {
    const r = await call(jugador.idToken, 'demoReiniciarMuestra', { forzar: true });
    check('M1. Jugador → reinicio forzado: rechazado', r.error === 'PERMISSION_DENIED', JSON.stringify(r));
    const r2 = await call(duena.idToken, 'demoReiniciarMuestra', { forzar: true });
    check('M2. Dueña → reinicio forzado con reglas cerradas: hecho', r2.hecho === true && r2.escritos > 1000, JSON.stringify(r2));
    const r3 = await call(equipo.idToken, 'demoReiniciarMuestra', { forzar: true });
    check('M3. Equipo (uid sembrado) → reinicio forzado: hecho', r3.hecho === true, JSON.stringify(r3));
  }

  console.log('— Reinicio automático al entrar (pantalla real)');
  const b = await chromium.launch({ args: ['--no-proxy-server', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults'] });
  {
    await setResetAt(new Date(Date.now() - 3 * 3600 * 1000).toISOString());
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' });
    const p = await ctx.newPage();
    const errores = [];
    p.on('console', (m) => { if (m.type() === 'warning' && /demo en hora/.test(m.text())) errores.push(m.text()); });
    await p.goto(BASE);
    await p.getByText('Entrar como jugador (5ta)').click({ timeout: 40000 });
    let m = null;
    for (let i = 0; i < 40; i++) { await p.waitForTimeout(1000); m = await meta(); if (m.resetBy?.stringValue?.startsWith('al_entrar:')) break; }
    await p.screenshot({ path: `${OUT}/A-al-entrar.png` });
    const hace = Date.now() - Date.parse(m?.resetAt?.timestampValue ?? 0);
    check('A1. Muestra vencida (3 h) + entrar como jugador → el servidor la rearma', /^al_entrar:/.test(m?.resetBy?.stringValue ?? '') && hace < 120000, `resetBy=${m?.resetBy?.stringValue} hace ${Math.round(hace / 1000)} s`);
    check('A2. Sin errores de permisos en el celular al ponerla en hora', errores.length === 0, errores.join(' | '));
    await ctx.close();
  }
  {
    const antes = (await meta()).resetAt?.timestampValue;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-UY', timezoneId: 'America/Montevideo' });
    const p = await ctx.newPage();
    await p.goto(BASE);
    await p.getByText('Entrar como jugador (5ta)').click({ timeout: 40000 });
    await p.waitForTimeout(8000);
    check('A3. Entrar de nuevo con la muestra en hora no la rearma', (await meta()).resetAt?.timestampValue === antes);
    await ctx.close();
  }

  console.log('— Botón "Reiniciar demo" de la dueña (pantalla real, Los Jacarandás)');
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-UY', timezoneId: 'America/Montevideo' });
    const p = await ctx.newPage();
    p.on('dialog', (d) => d.accept()); // el botón pide confirmación con window.confirm
    await p.goto(`${BASE}/?club=losjacarandas`);
    await p.getByText('Entrar como dueña del club').click({ timeout: 40000 });
    await p.waitForTimeout(7000);
    const antes = (await meta()).resetAt?.timestampValue;
    await p.locator('header button[aria-expanded]').first().click();
    await p.waitForTimeout(600);
    const boton = p.getByText('Reiniciar demo', { exact: false }).first();
    const hay = await boton.count();
    if (hay) await boton.click();
    let txt = '';
    for (let i = 0; i < 40 && !/Demo reiniciada|No se pudo|esperá/.test(txt); i++) { await p.waitForTimeout(1000); txt = await p.locator('body').innerText(); }
    await p.screenshot({ path: `${OUT}/B-boton-duena.png` });
    const m = await meta();
    check('B1. La dueña ve "Reiniciar demo" y el servidor rearma la muestra', hay > 0 && /Demo reiniciada/.test(txt) && m.resetAt?.timestampValue !== antes && /^manual:/.test(m.resetBy?.stringValue ?? ''), `botón=${hay}, resetBy=${m.resetBy?.stringValue}`);
    await ctx.close();
  }
  await b.close();
  console.log(`\n${ok} OK, ${bad} con falla`);
  process.exit(bad ? 1 : 0);
})();
