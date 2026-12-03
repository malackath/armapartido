// Sincronización jugador ↔ computadora del club en el Club Rambla Pádel (emuladores locales, nada publicado).
// Dos sesiones independientes (dos navegadores separados, cada uno con su propia sesión):
//   - Computadora del club: Diego (encargado de mostrador), 1440 px, en el Mostrador.
//   - Celular del jugador: Martín (jugador 5ta), 390 px, en Reservar.
// Comprueba que:
//   A. Lo que reserva el jugador aparece en el Mostrador sin recargar, y una sola vez.
//   B. Lo que cancela el jugador se libera en el Mostrador sin recargar.
//   C. Lo que carga el club aparece "Ocupada" en el celular sin recargar.
//   D. Lo que cancela el club vuelve a quedar libre en el celular sin recargar.
//   E. El mismo turno pedido a la vez por el jugador y el club (callables reales) entra una sola vez.
// Y que todas las escrituras de reservas pasan por las callables reservaCrear / reservaCancelar: se registran las
// llamadas a funciones y se revisa que ningún navegador escriba en bookings ni slotLocks por el canal de Firestore.
//
// Uso (con emuladores + app en http://127.0.0.1:5173, demo sembrada y escenario Rambla cargado):
//   node scripts/verify-sync-rambla.cjs http://127.0.0.1:5173 <carpeta-capturas> [contraseña-demo]
const { chromium } = require('playwright');
const fs = require('node:fs');

const URL = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = process.argv[3] || './capturas-sync-rambla';
const PW = process.argv[4] || 'prueba-local-123';
const PROJECT = 'demo-armapartido';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const FN = `http://127.0.0.1:5001/${PROJECT}/southamerica-east1`;
const CLUB = 'rambla_padel';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0, fail = 0;
const log = [];
const say = (s) => { console.log(s); log.push(s); };
const check = (cond, msg) => { say(`${cond ? 'OK   ' : 'FALLA'} ${msg}`); cond ? ok++ : fail++; return cond; };
const until = async (fn, ms = 20000, every = 250) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { if (await fn()) return Date.now() - t0; } catch { /* reintenta */ }
    await sleep(every);
  }
  return -1;
};

// ---------- Firestore del emulador (solo lectura, como dueño del emulador) ----------
const ownerHdr = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const val = (v) => (v == null ? undefined : v.stringValue ?? (v.integerValue != null ? Number(v.integerValue) : v.doubleValue ?? v.booleanValue ?? v.timestampValue));
async function bookingsAt(courtId, date, startMinute) {
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'bookings' }],
      where: { compositeFilter: { op: 'AND', filters: [
        { fieldFilter: { field: { fieldPath: 'courtId' }, op: 'EQUAL', value: { stringValue: courtId } } },
        { fieldFilter: { field: { fieldPath: 'date' }, op: 'EQUAL', value: { stringValue: date } } },
        { fieldFilter: { field: { fieldPath: 'startMinute' }, op: 'EQUAL', value: { integerValue: String(startMinute) } } },
      ] } },
    },
  };
  const r = await fetch(`${FS}/clubs/${CLUB}:runQuery`, { method: 'POST', headers: ownerHdr, body: JSON.stringify(body) });
  const rows = await r.json();
  return rows.filter((x) => x.document).map((x) => {
    const f = x.document.fields;
    return { id: x.document.name.split('/').pop(), status: val(f.status), kind: val(f.type), createdByUid: val(f.createdByUid), guestName: val(f.guestName), userUid: val(f.userUid) };
  });
}
async function lockAt(courtId, date, startMinute) {
  const r = await fetch(`${FS}/clubs/${CLUB}/slotLocks/${courtId}_${date}_${startMinute}`, { headers: ownerHdr });
  if (r.status === 404) return null;
  const d = await r.json();
  return { bookingId: val(d.fields?.bookingId), status: val(d.fields?.status), by: val(d.fields?.by) };
}
const live = (bs) => bs.filter((b) => b.status !== 'cancelled');

// ---------- Llamadas reales a las callables (para la prueba de carrera) ----------
async function idToken(email) {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }),
  });
  return (await r.json()).idToken;
}
async function callable(name, token, data) {
  const r = await fetch(`${FN}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, result: j.result, error: j.error };
}

// ---------- Registro de red de cada navegador ----------
function watchNetwork(page, who, net) {
  page.on('request', (req) => {
    const u = req.url();
    if (u.startsWith(FN)) net.calls.push({ who, fn: u.slice(FN.length + 1).split('?')[0], at: new Date().toISOString() });
    if (/google\.firestore\.v1\.Firestore\/Write\/channel/.test(u) && req.method() === 'POST') {
      let body = '';
      try { body = decodeURIComponent((req.postData() || '').replace(/\+/g, ' ')); } catch { body = req.postData() || ''; }
      const paths = [...body.matchAll(/documents\/(clubs\/[^"\\]+)/g)].map((m) => m[1]);
      for (const p of paths) net.writes.push({ who, path: p });
    }
  });
}

// ---------- Pantallas ----------
const dayISO = (offset) => {
  const uy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Montevideo' }));
  uy.setDate(uy.getDate() + offset);
  return `${uy.getFullYear()}-${String(uy.getMonth() + 1).padStart(2, '0')}-${String(uy.getDate()).padStart(2, '0')}`;
};
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const OFFSET = 2; // pasado mañana: lejos del agente (hoy y mañana) y con más de 6 h para cancelar gratis
const DATE = dayISO(OFFSET);
const dateObj = new Date(`${DATE}T12:00:00`);
const DIA = `${DIAS[dateObj.getDay()]} ${dateObj.getDate()}`; // "Sáb 5"
const H20 = 20 * 60; // 20:00

async function entrar(page, boton) {
  await page.goto(`${URL}/?club=rambla`);
  await page.getByText(boton).click({ timeout: 40000 });
  await page.waitForTimeout(8000);
}
const mostradorDia = (club) => club.locator('main button').filter({ hasText: new RegExp(`^${DIA}\\s*\\d+ de \\d+ turnos`) }).first();
async function turnosOcupados(club) {
  const t = (await mostradorDia(club).innerText()).replace(/\s+/g, ' ');
  return Number((t.match(/(\d+) de \d+ turnos/) || [])[1]);
}
const courtSection = (ph, cancha) => ph.locator('main').locator('div,section').filter({ has: ph.getByText(cancha, { exact: true }) }).filter({ hasText: /08:00/ }).last();
async function estadoCelular(ph, cancha, hora) {
  const btn = (await courtSection(ph, cancha).locator('button').filter({ hasText: new RegExp(`^${hora}`) }).first().innerText()).replace(/\s+/g, ' ');
  return btn;
}

(async () => {
  const net = { calls: [], writes: [] };
  // Dos navegadores separados = dos sesiones totalmente independientes.
  const bClub = await chromium.launch();
  const bPhone = await chromium.launch();
  const ctxOpts = { locale: 'es-UY', timezoneId: 'America/Montevideo' };
  const club = await (await bClub.newContext({ ...ctxOpts, viewport: { width: 1440, height: 1000 } })).newPage();
  const ph = await (await bPhone.newContext({ ...ctxOpts, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = [];
  club.on('pageerror', (e) => errs.push(`club: ${e.message}`));
  ph.on('pageerror', (e) => errs.push(`celular: ${e.message}`));
  watchNetwork(club, 'club', net);
  watchNetwork(ph, 'celular', net);
  // La compu del club en página completa: la grilla del día (con la reserva de la noche) queda abajo de las canchas en vivo.
  const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png`, fullPage: p === club });

  say(`Día de prueba: ${DATE} (${DIA}). Turno: 20:00.`);
  await Promise.all([entrar(club, 'Entrar como encargado de mostrador'), entrar(ph, 'Entrar como jugador (5ta)')]);
  check(/Canchas de hoy/.test(await club.locator('main').innerText()), 'la computadora del club abre el Mostrador de Club Rambla Pádel');
  await mostradorDia(club).click();
  await sleep(1500);
  // La línea de tiempo arranca en 08:00–16:00: se corre a la noche para que el turno de las 20:00 salga en las capturas.
  for (let i = 0; i < 3; i++) {
    const tarde = club.getByRole('button', { name: 'Ver más tarde' }).last();
    if (await tarde.isEnabled().catch(() => false)) { await tarde.click(); await sleep(400); }
  }
  await ph.locator('nav').last().getByText('Reservar', { exact: true }).click();
  await sleep(2000);
  await ph.locator('main button').filter({ hasText: /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom)\s*\d+$/ }).filter({ hasText: new RegExp(`${DIAS[dateObj.getDay()]}\\s*0?${dateObj.getDate()}$`) }).first().click();
  await sleep(1500);

  const base = await turnosOcupados(club);
  const pre = live(await bookingsAt('cancha_1', DATE, H20));
  say(`Antes: Mostrador ${DIA} = ${base} turnos ocupados; reservas vivas en Cancha 1 20:00 = ${pre.length}`);
  check(pre.length === 0, 'Cancha 1 20:00 arranca libre');
  await shot(club, '00-club-antes-1440');
  await shot(ph, '00-celular-antes-390');

  // ---------- A. El jugador reserva ----------
  say('\nA. El jugador reserva Cancha 1 20:00 desde el celular');
  await courtSection(ph, 'Cancha 1').locator('button:not([disabled])').filter({ hasText: /^20:00/ }).first().click();
  await sleep(600);
  await ph.getByText('Confirmar y pagar en el club').click();
  const tConf = await until(async () => /Reserva confirmada/.test(await ph.locator('body').innerText()), 20000);
  check(tConf >= 0, `el celular muestra "Reserva confirmada" (${tConf} ms)`);
  await shot(ph, 'A1-celular-reserva-confirmada-390');
  const tA = await until(async () => (await turnosOcupados(club)) === base + 1, 20000);
  check(tA >= 0, `el Mostrador pasa de ${base} a ${base + 1} turnos en ${DIA} sin recargar (${tA} ms)`);
  const tA2 = await until(async () => /Martín S/.test(await club.locator('main').innerText()), 10000);
  check(tA2 >= 0, 'la grilla del Mostrador muestra la reserva a nombre de Martín');
  await shot(club, 'A2-club-ve-reserva-del-jugador-1440');
  let bs = live(await bookingsAt('cancha_1', DATE, H20));
  let lock = await lockAt('cancha_1', DATE, H20);
  check(bs.length === 1, `una sola reserva viva en la base para Cancha 1 20:00 (hay ${bs.length})`);
  check(bs[0]?.kind === 'direct', `tipo "direct" (del jugador): ${JSON.stringify(bs[0])}`);
  check(lock && lock.bookingId === bs[0]?.id && lock.by === 'player', `candado del turno apunta a esa reserva: ${JSON.stringify(lock)}`);
  const idA = bs[0]?.id;

  // El club ya no puede cargar ese turno: el selector lo marca ocupado y la callable lo rechaza.
  await club.getByRole('button', { name: /^\+?\s*Nueva reserva$/ }).first().click();
  await sleep(800);
  await club.getByRole('tab', { name: 'Reservar a mano' }).click();
  const selects = club.locator('form select');
  await selects.nth(0).selectOption('cancha_1');
  const opt = selects.nth(1).locator(`option[value="${H20}"]`);
  const optTxt = await opt.innerText();
  const optOff = await opt.evaluate((o) => o.disabled);
  check(optOff && /ocupado/.test(optTxt), `en "Nueva reserva" del club, Cancha 1 ${optTxt.trim()} aparece deshabilitado`);
  await shot(club, 'A3-club-turno-ocupado-en-nueva-reserva-1440');
  await club.locator('form').getByRole('button', { name: 'Volver', exact: true }).last().click();
  await sleep(500);
  const tokClub = await idToken('mostrador@demo.armapartido.com');
  const dup = await callable('reservaCrear', tokClub, { clubId: CLUB, courtId: 'cancha_1', date: DATE, startMinute: H20, endMinute: H20 + 90, kind: 'counter', guestName: 'Intento duplicado', paidNow: false, method: 'efectivo', paymentChoice: 'club' });
  check(dup.status !== 200 && !!dup.error, `reservaCrear del club sobre el mismo turno es rechazada: ${dup.error?.status} "${dup.error?.message}"`);
  check(live(await bookingsAt('cancha_1', DATE, H20)).length === 1, 'sigue habiendo una sola reserva viva (sin duplicar)');

  // ---------- B. El jugador cancela ----------
  say('\nB. El jugador cancela desde Mis reservas');
  const sec = ph.locator('section').filter({ has: ph.getByRole('heading', { name: /Mis reservas/ }) }).first();
  await sec.scrollIntoViewIfNeeded();
  check(/20:00/.test(await sec.innerText()), 'la reserva de las 20:00 está en Mis reservas del celular');
  await sec.getByRole('button', { name: /Cancelar/ }).last().click();
  await sleep(600);
  const si = ph.getByRole('button', { name: /Sí, cancelar|Confirmar|Cancelar reserva/ });
  if (await si.count()) await si.first().click();
  const tCanc = await until(async () => /Reserva cancelada/.test(await ph.locator('body').innerText()), 20000);
  check(tCanc >= 0, `el celular muestra "Reserva cancelada" (${tCanc} ms)`);
  await shot(ph, 'B1-celular-cancelada-390');
  const tB = await until(async () => (await turnosOcupados(club)) === base, 20000);
  check(tB >= 0, `el Mostrador vuelve a ${base} turnos en ${DIA} sin recargar (${tB} ms)`);
  await shot(club, 'B2-club-turno-liberado-1440');
  bs = await bookingsAt('cancha_1', DATE, H20);
  check(live(bs).length === 0 && bs.find((b) => b.id === idA)?.status === 'cancelled', `la reserva ${idA} quedó "cancelled" y no hay otra viva`);
  check((await lockAt('cancha_1', DATE, H20)) === null, 'el candado del turno se liberó');

  // ---------- C. El club carga una reserva ----------
  say('\nC. El club carga una reserva a mano en Cancha 2 20:00');
  await club.getByRole('button', { name: /^\+?\s*Nueva reserva$/ }).first().click();
  await sleep(800);
  await club.getByRole('tab', { name: 'Reservar a mano' }).click();
  await club.locator('form select').nth(0).selectOption('cancha_2');
  await club.locator('form select').nth(1).selectOption(String(H20));
  await club.getByLabel('Buscar cliente').fill('Pedro Sincro');
  await sleep(800);
  const nuevo = club.getByRole('button', { name: /Nuevo cliente|Crear ficha|Agregar/ }).first();
  await nuevo.click();
  await club.getByLabel('Nombre y apellido').fill('Pedro Sincro');
  await club.getByLabel('Celular', { exact: true }).fill('099 555 123');
  await club.getByText('Le avisé que sus datos quedan').click();
  await club.getByRole('button', { name: 'Guardar ficha' }).click();
  await sleep(1500);
  await shot(club, 'C1-club-nueva-reserva-1440');
  await club.getByRole('button', { name: 'Confirmar reserva' }).click();
  const tC0 = await until(async () => /Reserva cargada/.test(await club.locator('body').innerText()), 20000);
  check(tC0 >= 0, `el Mostrador muestra "Reserva cargada" (${tC0} ms)`);
  const tC = await until(async () => /Ocupada/.test(await estadoCelular(ph, 'Cancha 2', '20:00')), 20000);
  check(tC >= 0, `el celular muestra Cancha 2 20:00 "Ocupada" sin recargar (${tC} ms)`);
  await ph.locator('main').getByText('Cancha 2', { exact: true }).first().scrollIntoViewIfNeeded();
  await shot(ph, 'C2-celular-ve-reserva-del-club-390');
  await shot(club, 'C3-club-reserva-cargada-1440');
  bs = live(await bookingsAt('cancha_2', DATE, H20));
  lock = await lockAt('cancha_2', DATE, H20);
  check(bs.length === 1 && bs[0].kind === 'counter', `una sola reserva viva, tipo "counter": ${JSON.stringify(bs)}`);
  check(lock && lock.bookingId === bs[0]?.id && lock.by === 'counter', `candado del turno apunta a esa reserva: ${JSON.stringify(lock)}`);
  const idC = bs[0]?.id;
  const tokPh = await idToken('jugador@demo.armapartido.com');
  const dup2 = await callable('reservaCrear', tokPh, { clubId: CLUB, courtId: 'cancha_2', date: DATE, startMinute: H20, endMinute: H20 + 90, kind: 'direct', paymentChoice: 'club', peakDeposit: 0 });
  check(dup2.status !== 200 && !!dup2.error, `reservaCrear del jugador sobre ese turno es rechazada: ${dup2.error?.status} "${dup2.error?.message}"`);
  check(live(await bookingsAt('cancha_2', DATE, H20)).length === 1, 'sigue habiendo una sola reserva viva (sin duplicar)');

  // ---------- D. El club cancela ----------
  say('\nD. El club cancela esa reserva desde el Mostrador');
  await club.locator('main button').filter({ hasText: /^Pedro S\./ }).first().click(); // bloque de la línea de tiempo
  await sleep(1000);
  await club.getByRole('button', { name: /Cancelar reserva/ }).first().click();
  await club.getByRole('button', { name: 'Sí, cancelar' }).click();
  const tD0 = await until(async () => /Reserva cancelada/.test(await club.locator('body').innerText()), 20000);
  check(tD0 >= 0, `el Mostrador muestra "Reserva cancelada" (${tD0} ms)`);
  const tD = await until(async () => !/Ocupada/.test(await estadoCelular(ph, 'Cancha 2', '20:00')), 20000);
  check(tD >= 0, `el celular vuelve a mostrar Cancha 2 20:00 libre sin recargar (${tD} ms): "${await estadoCelular(ph, 'Cancha 2', '20:00')}"`);
  await shot(ph, 'D1-celular-turno-liberado-390');
  await shot(club, 'D2-club-cancelada-1440');
  bs = await bookingsAt('cancha_2', DATE, H20);
  check(live(bs).length === 0 && bs.find((b) => b.id === idC)?.status === 'cancelled', `la reserva ${idC} quedó "cancelled" y no hay otra viva`);
  check((await lockAt('cancha_2', DATE, H20)) === null, 'el candado del turno se liberó');

  // ---------- E. Carrera: jugador y club piden el mismo turno a la vez ----------
  say('\nE. Jugador y club piden Cancha 3 20:00 al mismo tiempo (callables reales)');
  const [rP, rC] = await Promise.all([
    callable('reservaCrear', tokPh, { clubId: CLUB, courtId: 'cancha_3', date: DATE, startMinute: H20, endMinute: H20 + 90, kind: 'direct', paymentChoice: 'club', peakDeposit: 0 }),
    callable('reservaCrear', tokClub, { clubId: CLUB, courtId: 'cancha_3', date: DATE, startMinute: H20, endMinute: H20 + 90, kind: 'counter', guestName: 'Carrera mostrador', paidNow: false, method: 'efectivo', paymentChoice: 'club' }),
  ]);
  const wins = [rP, rC].filter((r) => r.status === 200).length;
  check(wins === 1, `entra uno solo (jugador ${rP.status}, club ${rC.status}${rP.error ? ` "${rP.error.message}"` : ''}${rC.error ? ` "${rC.error.message}"` : ''})`);
  bs = live(await bookingsAt('cancha_3', DATE, H20));
  check(bs.length === 1, `una sola reserva viva en la base (hay ${bs.length})`);
  // Si gana el jugador, su celular lo muestra como suyo (no "Ocupada"): alcanza con que deje de ofrecerse con precio.
  const tE = await until(async () => !/\$/.test(await estadoCelular(ph, 'Cancha 3', '20:00')) && (await turnosOcupados(club)) === base + 1, 20000);
  check(tE >= 0, `el ganador se ve en las dos pantallas: celular "${await estadoCelular(ph, 'Cancha 3', '20:00')}" y Mostrador ${await turnosOcupados(club)} turnos (${tE} ms)`);
  await shot(club, 'E1-club-carrera-1440');
  await shot(ph, 'E2-celular-carrera-390');
  // Limpieza por el camino real: cancela quien ganó.
  const winTok = rP.status === 200 ? tokPh : tokClub;
  const winId = (rP.status === 200 ? rP : rC).result?.booking?.id;
  const cE = await callable('reservaCancelar', winTok, { clubId: CLUB, bookingId: winId });
  check(cE.status === 200, `reservaCancelar de la reserva ganadora: ${cE.status}`);
  const tE2 = await until(async () => (await turnosOcupados(club)) === base && /\$/.test(await estadoCelular(ph, 'Cancha 3', '20:00')), 20000);
  check(tE2 >= 0, `y se libera en las dos pantallas (${tE2} ms)`);

  // ---------- Camino de las escrituras ----------
  say('\nCamino de las escrituras');
  const fnCalls = net.calls.map((c) => `${c.who}→${c.fn}`);
  say(`Llamadas a funciones desde los navegadores: ${JSON.stringify(fnCalls)}`);
  check(net.calls.some((c) => c.who === 'celular' && c.fn === 'reservaCrear'), 'el celular reservó por reservaCrear');
  check(net.calls.some((c) => c.who === 'celular' && c.fn === 'reservaCancelar'), 'el celular canceló por reservaCancelar');
  check(net.calls.some((c) => c.who === 'club' && c.fn === 'reservaCrear'), 'el club cargó por reservaCrear');
  check(net.calls.some((c) => c.who === 'club' && c.fn === 'reservaCancelar'), 'el club canceló por reservaCancelar');
  const direct = net.writes.filter((w) => /\/(bookings|slotLocks)\//.test(w.path));
  say(`Escrituras directas a Firestore desde los navegadores (todas): ${JSON.stringify([...new Set(net.writes.map((w) => `${w.who}:${w.path.replace(/\/[^/]+$/, '/…')}`))])}`);
  check(direct.length === 0, `ningún navegador escribió bookings ni slotLocks directo${direct.length ? ': ' + JSON.stringify(direct) : ''}`);

  check(errs.length === 0, `sin errores de página${errs.length ? ': ' + [...new Set(errs)].slice(0, 5).join(' | ') : ''}`);
  say(`\n${ok} OK, ${fail} fallas`);
  fs.writeFileSync(`${OUT}/resultado.txt`, log.join('\n') + '\n');
  await bClub.close();
  await bPhone.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FALLÓ:', e.message); fs.writeFileSync(`${OUT}/resultado.txt`, log.join('\n') + `\nFALLÓ: ${e.message}\n`); process.exit(1); });
