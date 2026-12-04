// WA1–WA12: canal WhatsApp de Armá Partido contra el emulador (sin Meta y sin el Worker: se prueba procesarEntrada,
// que es lo mismo que ejecuta waEntrada después de verificar la firma). Hora fija: jueves 5/3/2037 15:10.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.GCLOUD_PROJECT = 'demo-armapartido';
process.env.TZ = 'America/Montevideo';
process.env.DEMO_ENV = '1';
delete process.env.WA_PUENTE_URL;
delete process.env.WA_PUENTE_SECRET;

const admin = require('../node_modules/firebase-admin/lib/app/index.js');
const { getFirestore } = require('../node_modules/firebase-admin/lib/firestore/index.js');
if (!admin.getApps().length) admin.initializeApp({ projectId: 'demo-armapartido' });
const db = getFirestore();
const H = require('../lib-test/harness.js');

const CLUB = 'rambla_padel';
const cRef = db.doc(`clubs/${CLUB}`);
const NOW = new Date(2037, 2, 5, 15, 10);
const plus = (s) => new Date(NOW.getTime() + s * 1000);
const results = [];
async function step(name, fn) {
  try { await fn(); results.push(`OK   ${name}`); }
  catch (e) { results.push(`FALLA ${name}: ${e.message}`); }
}
const meta = (await db.doc('demo/meta').get()).data();
const BER = meta.uids.jugador;
const WA = '59899000111';
let n = 0;
const msg = (texto, nowDate = NOW, extra = {}) => H.procesarEntrada({ waId: WA, tipo: 'text', texto, mensajeId: `wamid.test${++n}`, ...extra }, nowDate);
const boton = (botonId, nowDate = NOW) => H.procesarEntrada({ waId: WA, tipo: 'interactive', botonId, mensajeId: `wamid.test${++n}` }, nowDate);
const textos = (r) => r.enviar.map((m) => m.texto).join(' | ');

async function fingerprint(clubId) {
  const out = {};
  for (const sub of ['bookings', 'memberships', 'fillSearches', 'proposedMatches']) {
    const snap = await db.collection(`clubs/${clubId}/${sub}`).get();
    out[sub] = snap.docs.map((d) => d.id + ':' + JSON.stringify(d.get('status') ?? d.get('role') ?? '')).sort().join('|');
  }
  return out;
}
const jac = await fingerprint('los_jacarandas');

// Limpieza de corridas anteriores
for (const c of ['waLinks', 'waLinkCodes', 'waEntradas', 'waSalidas']) {
  const s = await db.collection(c).get();
  await Promise.all(s.docs.map((d) => d.ref.delete()));
}
await db.doc(`users/${BER}/whatsapp/estado`).delete();
const load = await H.loadScenario({ clubId: CLUB, scenario: 'base', seed: 42, nowDate: NOW });

await step('WA1. Firma HMAC: válida con el secreto, inválida con otro cuerpo, otro secreto o sin secreto', async () => {
  const body = JSON.stringify({ waId: WA, mensajeId: 'x' });
  const f = H.firmar(body, 'secreto-prueba');
  assert.ok(f.startsWith('sha256='));
  assert.equal(H.firmaValida(body, f, 'secreto-prueba'), true);
  assert.equal(H.firmaValida(body + ' ', f, 'secreto-prueba'), false);
  assert.equal(H.firmaValida(body, f, 'otro'), false);
  assert.equal(H.firmaValida(body, f, undefined), false);
  assert.equal(H.firmaValida(body, undefined, 'secreto-prueba'), false);
});

await step('WA2. Un número sin vincular no puede hacer nada: se le explica cómo vincular', async () => {
  const r = await msg('me sumo');
  assert.match(textos(r), /vincul/i);
  assert.equal((await cRef.collection('fillInvites').where('uid', '==', BER).where('status', '==', 'won').get()).size, 0);
});

let codigo;
await step('WA3. Código de la app + "ARMA 123456" vincula el WhatsApp a Martín (y el código se usa una sola vez)', async () => {
  const c = await H.crearCodigo(BER, CLUB, NOW);
  codigo = c.codigo;
  assert.match(c.codigo, /^\d{6}$/);
  assert.equal(c.link, `https://wa.me/59894202607?text=ARMA%20${c.codigo}`);
  const r = await msg(`ARMA ${c.codigo}`);
  assert.match(textos(r), /vinculado/);
  const est = (await db.doc(`users/${BER}/whatsapp/estado`).get()).data();
  assert.equal(est.waId, WA);
  assert.equal(est.enabled, true);
  assert.equal((await db.doc(`waLinks/${WA}`).get()).get('uid'), BER);
  assert.equal((await db.doc(`waLinkCodes/${c.codigo}`).get()).exists, false);
  const again = await H.procesarEntrada({ waId: '59899000222', tipo: 'text', texto: `ARMA ${c.codigo}`, mensajeId: 'wamid.otro' }, NOW);
  assert.match(textos(again), /venció|no existe/);
});

await step('WA4. Mismo mensaje dos veces (Meta reintenta): se ejecuta una sola vez y contesta lo mismo', async () => {
  const a = await H.procesarEntrada({ waId: WA, tipo: 'text', texto: 'hola', mensajeId: 'wamid.dup' }, NOW);
  const b = await H.procesarEntrada({ waId: WA, tipo: 'text', texto: 'hola', mensajeId: 'wamid.dup' }, NOW);
  assert.deepEqual(a.enviar, b.enviar);
  assert.equal(a.enviar.at(-1).botones.length, 3);
  assert.equal((await db.collection('waEntradas').where('texto', '==', 'hola').get()).size, 1);
});

let search;
await step('WA5. "Me sumo" por WhatsApp gana el lugar de verdad: la búsqueda, la decisión de la IA y el feed lo muestran', async () => {
  const d = (await cRef.collection('agentDecisions').where('kind', '==', 'free_slot').get()).docs.map((x) => x.data()).find((x) => x.slot.courtId === 'cancha_3');
  search = (await cRef.collection('fillSearches').doc(d.searchId).get()).data();
  assert.ok((await cRef.collection('fillInvites').doc(`${search.id}_${BER}`).get()).exists, 'Martín no tiene invitación');
  const r = await msg('dale, me sumo', plus(30));
  assert.match(textos(r), /Adentro/);
  const s = (await cRef.collection('fillSearches').doc(search.id).get()).data();
  assert.ok(s.filledUids.includes(BER));
  const inv = (await cRef.collection('fillInvites').doc(`${search.id}_${BER}`).get()).data();
  assert.equal(inv.status, 'won');
  assert.equal(inv.channel, 'whatsapp');
  const dec = (await cRef.collection('agentDecisions').doc(d.id).get()).data();
  assert.ok(dec.actions.some((a) => a.what === 'seat_won' && a.actor.uid === BER && a.detail === 'por WhatsApp'), JSON.stringify(dec.actions));
  const feed = (await cRef.collection('demoFeed').get()).docs.map((x) => x.get('text'));
  assert.ok(feed.some((t) => /se sumó por WhatsApp/.test(t)), feed.join(' / '));
});

await step('WA6. "Me sumo" otra vez no lo duplica; "No puedo" sin invitaciones abiertas avisa', async () => {
  const r = await boton(`sumo:${search.id}`, plus(40));
  assert.match(textos(r), /Adentro|No pude/);
  const s = (await cRef.collection('fillSearches').doc(search.id).get()).data();
  assert.equal(s.filledUids.filter((u) => u === BER).length, 1);
  // Premisa del caso: sin otras invitaciones abiertas. Desde el escenario del 04/12 Martín también puede estar invitado
  // al suplente de mañana (sube en el orden); se cierran a mano para probar el aviso.
  for (const d of (await cRef.collection('fillInvites').where('uid', '==', BER).where('status', '==', 'sent').get()).docs) await d.ref.update({ status: 'expired' });
  const r2 = await msg('no puedo', plus(45));
  assert.match(textos(r2), /No tenés invitaciones abiertas/);
});

await step('WA7. "Mis partidos" muestra el partido de la Cancha 3', async () => {
  const r = await msg('mis partidos', plus(50));
  assert.match(textos(r), /Cancha 3/);
});

await step('WA8. "Me bajo" pide confirmación; con "Sí, me bajo" sale del partido y la app busca reemplazo', async () => {
  const r = await msg('me bajo', plus(60));
  const b = r.enviar.at(-1).botones;
  assert.ok(b && b[0].id.startsWith('bajarok:'), JSON.stringify(r.enviar));
  const ok = await boton(b[0].id, plus(70));
  assert.match(textos(ok), /te bajaste/i);
  const s = (await cRef.collection('fillSearches').doc(search.id).get()).data();
  assert.ok(!s.filledUids.includes(BER), 'sigue adentro');
});

await step('WA9. "Quiero jugar" sin hora: lista de franjas con ids válidos', async () => {
  const r = await msg('quiero jugar', plus(80));
  const l = r.enviar.at(-1);
  assert.equal(l.tipo, 'lista');
  assert.ok(l.botones.length >= 1 && l.botones.every((x) => x.id.startsWith('jugar:')), JSON.stringify(l));
  assert.ok(l.botones.some((x) => x.titulo === 'Hoy noche'), 'falta la noche de hoy (Cancha 2 21:30 libre)');
});

await step('WA9b. "Quiero jugar hoy a la noche": el agente abre la Cancha 2 a las 21:30 con Martín adentro', async () => {
  const r = await msg('quiero jugar hoy a la noche', plus(85));
  assert.match(textos(r), /armé Cancha 2, hoy a las 21:30/, textos(r));
  const s = (await cRef.collection('fillSearches').where('date', '==', load.target.date).get()).docs.map((d) => d.data()).find((x) => x.courtId === 'cancha_2' && x.startMinute === 1290);
  assert.ok(s && s.filledUids.includes(BER) && s.auto === true, JSON.stringify(s));
  const dec = (await cRef.collection('agentDecisions').doc(`dec_${s.id}`).get()).data();
  assert.equal(dec.trigger, 'player_request');
});

let pedido;
await step('WA10. Pedido de partido: el agente abre un turno libre con Martín adentro, avisa a otros y registra la decisión', async () => {
  const date = H.addDaysISO(load.target.date, 2);
  pedido = await H.pedirPartido({ clubId: CLUB, uid: BER, date, fromMinute: 18 * 60 + 30, toMinute: 19 * 60 + 30, channel: 'whatsapp', nowDate: plus(90) });
  assert.equal(pedido.status, 'joined', JSON.stringify(pedido));
  assert.equal(pedido.opened, true);
  assert.equal(pedido.seatsFilled, 1);
  assert.ok(pedido.invited >= 3, `avisó a ${pedido.invited}`);
  const dec = (await cRef.collection('agentDecisions').doc(`dec_${pedido.searchId}`).get()).data();
  assert.equal(dec.trigger, 'player_request');
  assert.equal(dec.requestedBy.channel, 'whatsapp');
  assert.match(dec.explanation, /pidió partido por WhatsApp/);
  const s = (await cRef.collection('fillSearches').doc(pedido.searchId).get()).data();
  assert.ok(s.filledUids.includes(BER));
  const mem = (await cRef.collection('memberships').doc(BER).get()).data();
  assert.ok(s.minCategory <= mem.category && mem.category <= s.maxCategory, 'la ventana no incluye a Martín');
});

await step('WA11. Pedir otra vez la misma franja no lo pone en dos lugares; otro jugador que pide esa franja se suma al que ya existe', async () => {
  const again = await H.pedirPartido({ clubId: CLUB, uid: BER, date: pedido.date, fromMinute: 18 * 60 + 30, toMinute: 19 * 60 + 30, channel: 'whatsapp', nowDate: plus(100) });
  assert.equal(again.status, 'busy', JSON.stringify(again));
  const open = (await cRef.collection('fillSearches').where('date', '==', pedido.date).get()).docs.map((d) => d.data()).filter((s) => s.status === 'searching' && s.filledUids.includes(BER));
  assert.equal(open.length, 1);
  const dec = (await cRef.collection('agentDecisions').doc(`dec_${pedido.searchId}`).get()).data();
  const otro = dec.candidates.find((c) => !c.excludedBecause && c.uid !== BER);
  const r = await H.pedirPartido({ clubId: CLUB, uid: otro.uid, date: pedido.date, fromMinute: 18 * 60, toMinute: 20 * 60, channel: 'app', nowDate: plus(110) });
  assert.equal(r.status, 'joined', JSON.stringify(r));
  assert.equal(r.opened, false);
  assert.equal(r.searchId, pedido.searchId);
  assert.equal(r.seatsFilled, 2);
});

await step('WA11b. Último lugar: "Me sumo" por WhatsApp y "Me sumo" en la app al mismo tiempo → entra uno solo y queda una sola reserva', async () => {
  const dec = (await cRef.collection('agentDecisions').doc(`dec_${pedido.searchId}`).get()).data();
  const s0 = (await cRef.collection('fillSearches').doc(pedido.searchId).get()).data();
  const libres = dec.candidates.filter((c) => !c.excludedBecause && !s0.filledUids.includes(c.uid));
  // Tercero entra por la app; quedan dos para el último lugar.
  const tercero = await H.pedirPartido({ clubId: CLUB, uid: libres[0].uid, date: pedido.date, fromMinute: 18 * 60, toMinute: 20 * 60, channel: 'app', nowDate: plus(120) });
  assert.equal(tercero.seatsFilled, 3, JSON.stringify(tercero));
  const [porWa, porApp] = [libres[1].uid, libres[2].uid];
  for (const u of [porWa, porApp]) {
    await cRef.collection('fillInvites').doc(`${pedido.searchId}_${u}`).set({ id: `${pedido.searchId}_${u}`, clubId: CLUB, searchId: pedido.searchId, uid: u, wave: 9, date: s0.date, startMinute: s0.startMinute, endMinute: s0.endMinute, courtName: s0.courtName, pricePerPlayer: s0.pricePerPlayer, status: 'sent', countsForCap: false, sentAt: plus(125).toISOString() });
  }
  const WA2 = '59899000333';
  const c = await H.crearCodigo(porWa, CLUB, plus(126));
  await H.procesarEntrada({ waId: WA2, tipo: 'text', texto: `ARMA ${c.codigo}`, mensajeId: 'wamid.link2' }, plus(126));
  const [rWa, rApp] = await Promise.all([
    H.procesarEntrada({ waId: WA2, tipo: 'interactive', botonId: `sumo:${pedido.searchId}`, mensajeId: 'wamid.race' }, plus(130)),
    H.claimSeat({ clubId: CLUB, searchId: pedido.searchId, uid: porApp, nowDate: plus(130) }),
  ]);
  const ganoWa = /Adentro/.test(rWa.enviar[0].texto);
  assert.ok(ganoWa !== (rApp === 'won'), `ganaron los dos o ninguno: wa=${rWa.enviar[0].texto} app=${rApp}`);
  const s = (await cRef.collection('fillSearches').doc(pedido.searchId).get()).data();
  assert.equal(s.seatsFilled, 4);
  assert.equal(s.status, 'filled');
  const vivas = (await cRef.collection('bookings').where('date', '==', s.date).get()).docs.map((d) => d.data()).filter((b) => b.courtId === s.courtId && b.startMinute === s.startMinute && b.status !== 'cancelled');
  assert.equal(vivas.length, 1, `reservas vivas: ${vivas.length}`);
  await H.cambiarAjustes(porWa, 'desvincular');
});

await step('WA12. Avisos de salida: sin puente quedan "sin_puente" (no se simula el envío); fuera de 24 h, apagado y virtuales no salen', async () => {
  await H.notify({ clubId: CLUB, recipientUid: BER, eventType: 'fill_invite', title: 'Prueba', body: 'Prueba de canal', wa: H.botonesInvitacion('fs_x') });
  let sal = (await db.collection('waSalidas').get()).docs.map((d) => d.data());
  assert.ok(sal.some((x) => x.uid === BER && x.status === 'sin_puente' && x.mensajes[0].botones?.length === 2), JSON.stringify(sal));
  assert.ok(sal.every((x) => !JSON.stringify(x).includes(WA)), 'el registro no debe guardar el número completo');
  await db.doc(`waLinks/${WA}`).update({ lastInboundAt: '2000-01-01T00:00:00.000Z' });
  assert.equal(await H.enviarWhatsApp(BER, [{ tipo: 'text', texto: 'x' }], { clubId: CLUB, motivo: 'prueba' }), 'fuera_de_ventana');
  await H.cambiarAjustes(BER, 'apagar');
  const before = (await db.collection('waSalidas').get()).size;
  assert.equal(await H.enviarWhatsApp(BER, [{ tipo: 'text', texto: 'x' }], { clubId: CLUB, motivo: 'prueba' }), 'apagado');
  assert.equal(await H.enviarWhatsApp('demo-v001', [{ tipo: 'text', texto: 'x' }], { clubId: CLUB, motivo: 'prueba' }), 'apagado');
  assert.equal((await db.collection('waSalidas').get()).size, before);
  await H.cambiarAjustes(BER, 'desvincular');
  assert.equal((await db.doc(`waLinks/${WA}`).get()).exists, false);
  assert.equal((await db.doc(`users/${BER}/whatsapp/estado`).get()).exists, false);
});

await step('WA13. Los Jacarandás quedó igual', async () => {
  assert.deepEqual(await fingerprint('los_jacarandas'), jac);
});

console.log(results.join('\n'));
const bad = results.filter((r) => r.startsWith('FALLA')).length;
console.log(`\nWhatsApp: ${results.length - bad}/${results.length} OK`);
process.exit(bad ? 1 : 0);
