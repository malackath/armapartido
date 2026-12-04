// Toque en el push de una invitación (04/12/2026, iPhone de Ber): abre la invitación exacta con "Me sumo" a la vista,
// con la app cerrada (link del push), con la app abierta (mensaje del service worker de avisos) y al volver del
// segundo plano (destino guardado), y muestra su
// estado cuando ya no está abierta. Solo emuladores: lee la invitación de Martín del emulador de Firestore.
// Uso: con los emuladores y la app levantados (bash scripts/abrir-demo-local.sh), en otra terminal:
//   node scripts/verify-push-invitacion.cjs [http://127.0.0.1:5173] [carpeta-capturas]
const { chromium } = require('playwright');
const fs = require('node:fs');

const URL_APP = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = process.argv[3] || './capturas-push-invitacion';
const FS = 'http://127.0.0.1:8080/v1/projects/demo-armapartido/databases/(default)/documents';
fs.mkdirSync(OUT, { recursive: true });
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(URL_APP)) {
  console.log('Esta prueba es solo para los emuladores.');
  process.exit(2);
}

let ok = 0, bad = 0;
const step = async (name, fn) => {
  try { await fn(); ok++; console.log('OK  ', name); } catch (e) { bad++; console.log('FALLA', name, '-', e.message.split('\n')[0]); }
};
const get = (path) => fetch(`${FS}/${path}`, { headers: { Authorization: 'Bearer owner' } }).then((r) => r.json());
const runQuery = (parent, structuredQuery) =>
  fetch(`${FS}${parent}:runQuery`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ structuredQuery }) }).then((r) => r.json());

(async () => {
  const meta = await get('demo/meta');
  const uid = meta.fields?.uids?.mapValue?.fields?.jugador?.stringValue;
  if (!uid) throw new Error('no encuentro demo/meta.uids.jugador: ¿está sembrada la demo?');
  const rows = await runQuery('/clubs/rambla_padel', {
    from: [{ collectionId: 'fillInvites' }],
    where: { compositeFilter: { op: 'AND', filters: [
      { fieldFilter: { field: { fieldPath: 'uid' }, op: 'EQUAL', value: { stringValue: uid } } },
      { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'sent' } } },
    ] } },
  });
  const inv = rows.map((r) => r.document).filter(Boolean)[0];
  const sid = inv?.fields?.searchId?.stringValue;
  if (!sid) throw new Error('Martín no tiene una invitación abierta en Rambla: cargá el escenario base');
  console.log(`Invitación de Martín: búsqueda ${sid}`);
  const link = `/?tab=matchmaking&clubId=rambla_padel&invite=${encodeURIComponent(sid)}`;

  const b = await chromium.launch();
  const phone = await (await b.newContext({
    locale: 'es-UY', timezoneId: 'America/Montevideo', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  })).newPage();
  const errs = [];
  phone.on('pageerror', (e) => errs.push(e.message));
  const meSumoALaVista = async () => {
    const card = phone.getByTestId('invitacion-pedida');
    await card.waitFor({ timeout: 20000 });
    await phone.waitForTimeout(800); // el scroll suave
    const btn = card.getByRole('button', { name: 'Me sumo' });
    const box = await btn.boundingBox();
    if (!box) throw new Error('no está el botón "Me sumo" en la invitación pedida');
    if (box.y < 0 || box.y + box.height > 844) throw new Error(`"Me sumo" fuera de la pantalla (y=${Math.round(box.y)})`);
  };
  const mensajeDelSW = (url) => phone.evaluate((u) => {
    navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'armapartido:abrir', url: u } }));
  }, `${URL_APP}${url}`);

  await phone.goto(`${URL_APP}/?club=rambla`);
  await phone.getByText('Entrar como jugador (5ta)').click({ timeout: 40000 });
  await phone.waitForTimeout(6000);

  await step('PI1. App cerrada: el link del push abre Armar partido con la invitación pedida y "Me sumo" a la vista', async () => {
    await phone.goto(`${URL_APP}${link}`.replace('/?', '/?club=rambla&'));
    await meSumoALaVista();
    await phone.screenshot({ path: `${OUT}/01-link-del-push.png` });
  });
  await step('PI2. La dirección ya no lleva la invitación (recargar no la repite)', async () => {
    if (/[?&]invite=/.test(phone.url())) throw new Error(phone.url());
  });
  await step('PI3. App abierta en Inicio: el mensaje del service worker la lleva a la invitación pedida', async () => {
    await phone.goto(`${URL_APP}/?club=rambla&tab=home`);
    await phone.waitForTimeout(4000);
    await phone.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await mensajeDelSW(link);
    await meSumoALaVista();
    await phone.screenshot({ path: `${OUT}/02-app-abierta.png` });
  });
  await step('PI3b. App que vuelve del segundo plano (iPhone: el mensaje se pierde): levanta el destino guardado', async () => {
    await phone.goto(`${URL_APP}/?club=rambla&tab=home`);
    await phone.waitForTimeout(4000);
    await phone.evaluate(async (u) => {
      const c = await caches.open('armapartido-push-destino');
      await c.put('/__push-destino', new Response(JSON.stringify({ url: u, at: Date.now() }), { headers: { 'content-type': 'application/json' } }));
      document.dispatchEvent(new Event('visibilitychange'));
    }, `${URL_APP}${link}`);
    await meSumoALaVista();
    const quedo = await phone.evaluate(async () => !!(await (await caches.open('armapartido-push-destino')).match('/__push-destino')));
    if (quedo) throw new Error('el destino guardado no se consumió');
    await phone.screenshot({ path: `${OUT}/02b-vuelve-del-segundo-plano.png` });
  });
  await step('PI4. "Me sumo" en la invitación pedida → entra', async () => {
    await phone.getByTestId('invitacion-pedida').getByRole('button', { name: 'Me sumo' }).click();
    await phone.getByText('¡Adentro!').waitFor({ timeout: 20000 });
    await phone.screenshot({ path: `${OUT}/03-adentro.png` });
  });
  await step('PI5. Tocar de nuevo el mismo push → "Ya estás en este partido" (no una invitación vacía)', async () => {
    await phone.goto(`${URL_APP}/?club=rambla&tab=home`);
    await phone.waitForTimeout(4000);
    await mensajeDelSW(link);
    const estado = phone.getByTestId('invitacion-estado');
    await estado.waitFor({ timeout: 20000 });
    const txt = await estado.innerText();
    if (!/Ya estás en este partido/.test(txt)) throw new Error(txt);
    if ((await estado.getAttribute('role')) !== 'dialog') throw new Error('el estado no está en una ventana (modal)');
    await phone.screenshot({ path: `${OUT}/04-ya-estas.png` });
  });
  await step('PI5b. "Cerrar" saca la ventana del estado', async () => {
    await phone.getByTestId('invitacion-estado').getByRole('button', { name: 'Cerrar' }).click();
    await phone.getByTestId('invitacion-estado').waitFor({ state: 'detached', timeout: 5000 });
  });
  await step('PI6. Sin errores de la página', async () => {
    if (errs.length) throw new Error(errs.join(' | '));
  });
  await b.close();
  console.log(`\nPush e invitación: ${ok} OK, ${bad} fallas`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
