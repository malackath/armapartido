// T-03b: la app y el mostrador reservan por el servidor (reservaCrear / reservaCancelar, con candado por turno).
// Dos jugadores tocan el MISMO turno libre al mismo tiempo: entra uno solo y el otro ve "Ese turno se acaba de ocupar".
// Después el jugador que ganó cancela y el turno vuelve a quedar libre.
// Uso: node scripts/verify-reservas.cjs <url> <contraseña> [carpeta-capturas]
// (emuladores con la demo cargada: FIREBASE_EMULATORS=1 DEMO_PASSWORD=... npx tsx scripts/seed-demo.ts)
const { chromium } = require('playwright');
const URL = process.argv[2], PW = process.argv[3], OUT = process.argv[4] || '.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0, fail = 0;
const check = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'FALLA'} ${msg}`); cond ? ok++ : fail++; };

async function login(p, who) {
  await p.goto(URL);
  await p.waitForSelector('text=/Probá la demo|Entrá a tu club/', { timeout: 30000 });
  const entrar = p.getByText('Ya tengo cuenta, entrar');
  if (await entrar.count()) await entrar.click();
  await p.fill('input[type=email]', `${who}@demo.armapartido.com`);
  await p.fill('input[type=password]', PW);
  await p.keyboard.press('Enter');
  await p.waitForSelector('text=/Reservá una cancha|Canchas de hoy|Canchas y horarios/', { timeout: 30000 });
  await sleep(2500);
}
async function irAReservar(p) {
  await p.locator('nav').last().getByText('Reservar', { exact: true }).click();
  await sleep(2000);
}
async function elegirDia(p, n) {
  await p.locator('main button').filter({ hasText: /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom)\s*\d+$/ }).nth(n).click();
  await sleep(1500);
}
const slotBtn = (p, hora) => p.locator('main button:not([disabled])').filter({ hasText: new RegExp(`^${hora}\\s*\\$`) });

(async () => {
  const b = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
  const ctxA = await b.newContext({ viewport: { width: 390, height: 844 } });
  const ctxB = await b.newContext({ viewport: { width: 390, height: 844 } });
  const a = await ctxA.newPage(), c = await ctxB.newPage();
  const errs = [];
  for (const p of [a, c]) p.on('pageerror', (e) => errs.push(e.message));
  await Promise.all([login(a, 'jugador'), login(c, 'jugadora')]);
  await Promise.all([irAReservar(a), irAReservar(c)]);
  await Promise.all([elegirDia(a, 3), elegirDia(c, 3)]);

  // El primer turno libre que ven los dos (misma cancha y hora).
  const first = a.locator('main button:not([disabled])').filter({ hasText: /^\d\d:\d\d\s*\$/ }).first();
  const hora = (await first.innerText()).split('\n')[0].trim();
  const idx = await a.locator('main button:not([disabled])').filter({ hasText: /^\d\d:\d\d\s*\$/ }).evaluateAll((els, h) => els.findIndex((e) => e.innerText.startsWith(h)), hora);
  await a.locator('main button:not([disabled])').filter({ hasText: /^\d\d:\d\d\s*\$/ }).nth(idx).click();
  await c.locator('main button:not([disabled])').filter({ hasText: /^\d\d:\d\d\s*\$/ }).nth(idx).click();
  await sleep(800);
  console.log(`Turno elegido por los dos: ${hora}`);

  // Los dos confirman a la vez.
  await Promise.all([
    a.getByText('Confirmar y pagar en el club').click(),
    c.getByText('Confirmar y pagar en el club').click(),
  ]);
  await sleep(5000);
  const ta = (await a.innerText('body')).replace(/\s+/g, ' ');
  const tc = (await c.innerText('body')).replace(/\s+/g, ' ');
  await a.screenshot({ path: `${OUT}/r1-martin.png` });
  await c.screenshot({ path: `${OUT}/r1-lucia.png` });
  const okA = /Reserva confirmada/.test(ta), okC = /Reserva confirmada/.test(tc);
  const ocupA = /se acaba de ocupar/.test(ta), ocupC = /se acaba de ocupar/.test(tc);
  check((okA ? 1 : 0) + (okC ? 1 : 0) === 1, `entra uno solo (Martín: ${okA ? 'confirmada' : 'no'}, Lucía: ${okC ? 'confirmada' : 'no'})`);
  check(ocupA || ocupC, 'el otro ve "Ese turno se acaba de ocupar"');

  // El que ganó cancela desde Mis reservas y el turno vuelve a quedar libre.
  const winner = okA ? a : c;
  await winner.reload();
  await winner.waitForSelector('text=/Reservá una cancha/', { timeout: 30000 });
  await sleep(2000);
  await irAReservar(winner);
  const sec = winner.locator('section').filter({ has: winner.getByRole('heading', { name: /Mis reservas/ }) }).first();
  const antes = (await sec.innerText()).replace(/\s+/g, ' ');
  check(antes.includes(hora), `la reserva de las ${hora} aparece en Mis reservas`);
  const cancelar = sec.getByRole('button', { name: /Cancelar/ }).last();
  await cancelar.click();
  await sleep(600);
  const si = winner.getByRole('button', { name: /Sí, cancelar|Confirmar|Cancelar reserva/ });
  if (await si.count()) await si.first().click();
  await sleep(4000);
  const tw = (await winner.innerText('body')).replace(/\s+/g, ' ');
  check(/Reserva cancelada/.test(tw), 'cancelar por el servidor muestra "Reserva cancelada"');
  await winner.screenshot({ path: `${OUT}/r2-cancelada.png` });

  // El perdedor recarga y vuelve a ver el turno libre.
  const loser = okA ? c : a;
  await loser.reload();
  await loser.waitForSelector('text=/Reservá una cancha/', { timeout: 30000 });
  await sleep(2000);
  await irAReservar(loser);
  await elegirDia(loser, 3);
  check((await slotBtn(loser, hora).count()) > 0, `el turno de las ${hora} vuelve a estar libre`);

  check(errs.length === 0, `sin errores de página${errs.length ? ': ' + errs.join(' | ') : ''}`);
  console.log(`\n${ok} OK, ${fail} fallas`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FALLÓ:', e.message); process.exit(1); });
