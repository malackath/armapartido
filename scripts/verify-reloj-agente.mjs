// Agente de canchas vacías con la app del club CERRADA (pedido de Ber, 04/12/2026): el reloj programado del servidor
// (armadoReloj → runClock, sin club elegido) detecta la cancha vacía, abre la búsqueda, manda la 1ra tanda y las
// siguientes, y cierra la búsqueda. Sin Centro de control, sin latidos (demoLatido) y sin llamadas manuales
// (agenteRevisar, demoEjecutar, turnosLibresRevisar): solo runClock(hora) como lo llama Cloud Scheduler.
// Los "Me sumo" los hace la prueba con claimSeat (el mismo camino que faltaUnoMeSumo), NO los virtuales: DEMO_ENV se
// apaga después de cargar el escenario, así runClock no corre processVirtuals.
// Hora inyectada (jueves 5/3/2037, Montevideo). Solo emuladores. Valida la lógica, no que Cloud Scheduler corra en
// producción.
// Uso (desde la raíz): cd functions && npm run build && npx esbuild test/harness.ts --bundle --platform=node --target=node22 \
//   --format=cjs --outfile=lib-test/harness.js --external:firebase-functions --external:firebase-admin && cd .. && \
//   npx -y firebase-tools@15 emulators:exec --project demo-armapartido --only auth,firestore \
//   "FIREBASE_EMULATORS=1 DEMO_PASSWORD=prueba-local-123 npx tsx scripts/seed-demo.ts && node scripts/verify-reloj-agente.mjs"
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.GCLOUD_PROJECT = 'demo-armapartido';
process.env.TZ = 'America/Montevideo';
process.env.DEMO_ENV = '1'; // solo para cargar el escenario; se apaga antes del reloj

const admin = require('../functions/node_modules/firebase-admin/lib/app/index.js');
const { getFirestore } = require('../functions/node_modules/firebase-admin/lib/firestore/index.js');
if (!admin.getApps().length) admin.initializeApp({ projectId: 'demo-armapartido' });
const db = getFirestore();
const H = require('../functions/lib-test/harness.js');

const CLUB = 'rambla_padel';
const cRef = db.doc(`clubs/${CLUB}`);
const at = (d, h, m) => new Date(2037, 2, d, h, m); // marzo 2037
const LOAD = at(5, 15, 10);
const results = [];
const log = [];
async function step(name, fn) {
  try { await fn(); results.push(`OK    ${name}`); }
  catch (e) { results.push(`FALLA ${name}: ${e.message}`); }
}
const clock = async (d) => {
  const r = await H.runClock(d); // sin onlyClubId: igual que el reloj programado
  log.push(`${d.toTimeString().slice(0, 5)} ${d.getDate()}/3  reloj: agente abrió ${r.agentOpened}, avisos ${r.invitesSent}, cerradas ${r.searchesClosed}, respuestas virtuales ${r.virtualAnswers}`);
  return r;
};
const autoSearches = async () => (await cRef.collection('fillSearches').where('auto', '==', true).get()).docs.map((d) => ({ ...d.data(), id: d.id }));
const decisions = async () => (await cRef.collection('agentDecisions').get()).docs.map((d) => d.data());
async function wipe(col, filter = () => true) {
  const snap = await cRef.collection(col).get();
  const docs = snap.docs.filter((d) => filter(d.data()));
  for (let i = 0; i < docs.length; i += 400) {
    const b = db.batch();
    docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
  return docs.length;
}
/** Deja Rambla sin lo que abrió la carga del escenario (la carga llama al agente: eso no cuenta como reloj). */
async function limpiarLoAbierto() {
  const autos = await autoSearches();
  const matchIds = new Set(autos.map((s) => s.matchId));
  await wipe('fillInvites', (i) => autos.some((s) => s.id === i.searchId));
  await wipe('proposedMatches', (m) => matchIds.has(m.id));
  await wipe('bookings', (b) => b.createdByUid === 'system_autofill');
  await wipe('fillSearches', (s) => s.auto === true);
  await wipe('agentDecisions', (d) => d.kind !== 'fill_seat');
  await wipe('notifications', (n) => n.eventType === 'fill_invite');
}
const setAgent = (patch) => cRef.set({ agent: patch }, { merge: true });

const load = await H.loadScenario({ clubId: CLUB, scenario: 'base', seed: 42, nowDate: LOAD });
delete process.env.DEMO_ENV; // de acá en más el reloj no hace contestar a los virtuales
const base = (await cRef.get()).get('agent');
log.push(`Escenario base cargado ${LOAD.toTimeString().slice(0, 5)}; agente de Rambla: ${JSON.stringify(base)}`);
await limpiarLoAbierto();

await step('R1. Agente apagado: el reloj de las 15:15 no abre nada', async () => {
  await setAgent({ enabled: false });
  await clock(at(5, 15, 15));
  assert.equal((await autoSearches()).length, 0);
  assert.equal((await decisions()).filter((d) => d.kind !== 'fill_seat').length, 0);
});

await step('R2. Fuera de franja (franja 8 a 9): el reloj no abre nada', async () => {
  await setAgent({ enabled: true, bands: [{ days: [0, 1, 2, 3, 4, 5, 6], fromMinute: 480, toMinute: 540 }] });
  await clock(at(5, 15, 20));
  assert.equal((await autoSearches()).length, 0);
});

await step('R3. Pocos candidatos (mínimo 999): no abre, deja UNA decisión "pocos jugadores" por turno', async () => {
  await setAgent({ bands: base.bands, minCandidates: 999 });
  await clock(at(5, 15, 25));
  await clock(at(5, 15, 30));
  assert.equal((await autoSearches()).length, 0);
  const skips = (await decisions()).filter((d) => d.kind === 'skipped');
  assert.ok(skips.length > 0, 'sin decisión de "no abrí"');
  assert.ok(skips.every((d) => d.skipReason === 'few_players'));
  const ids = skips.map((d) => `${d.slot.date}_${d.slot.startMinute}`);
  assert.equal(new Set(ids).size, ids.length, 'decisiones repetidas para el mismo turno');
  await wipe('agentDecisions');
  await wipe('demoFeed', (f) => f.actor === 'agent');
});

let s1;
await step('R4. Frecuencia: a las 15:32 (minuto no múltiplo de 5) el reloj no corre el agente', async () => {
  await setAgent({ minCandidates: base.minCandidates });
  const r = await clock(at(5, 15, 32));
  assert.equal(r.agentOpened, 0);
  assert.equal((await autoSearches()).length, 0);
});

await step('R5. Agente encendido: a las 15:35 el reloj detecta canchas vacías, abre búsquedas y manda la 1ra tanda', async () => {
  const r = await clock(at(5, 15, 35));
  assert.ok(r.agentOpened > 0, 'no abrió nada');
  assert.ok(r.agentOpened <= base.maxPerRun, `abrió ${r.agentOpened} (máximo ${base.maxPerRun})`);
  const autos = await autoSearches();
  assert.equal(autos.length, r.agentOpened);
  for (const s of autos) {
    const left = (new Date(2037, 2, Number(s.date.slice(8)), 0, s.startMinute) - at(5, 15, 35)) / 60000;
    assert.ok(left >= Math.max(base.minLeadMinutes, 135), `abrió ${s.date} ${s.startMinute} con ${left} min de anticipación`);
  }
  s1 = autos.sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute)[0];
  assert.ok(s1.invitedUids.length > 0 && s1.invitedUids.length <= 12, `tanda 1 = ${s1.invitedUids.length}`);
  const inv = await cRef.collection('fillInvites').where('searchId', '==', s1.id).get();
  assert.equal(inv.size, s1.invitedUids.length);
  const notifs = await cRef.collection('notifications').where('searchId', '==', s1.id).get();
  assert.equal(notifs.size, s1.invitedUids.length, `avisos escritos ${notifs.size}`);
  const dec = (await cRef.collection('agentDecisions').doc(`dec_${s1.id}`).get()).data();
  assert.equal(dec.trigger, 'clock');
  log.push(`Búsqueda ${s1.id}: ${s1.courtName} ${s1.date} ${Math.floor(s1.startMinute / 60)}:${String(s1.startMinute % 60).padStart(2, '0')}, tanda 1 = ${s1.invitedUids.length}, próxima ${s1.nextWaveAt}, cierra ${s1.closesAt}`);
});

await step('R6. El mismo horario no se abre dos veces (reloj de las 15:40)', async () => {
  const before = (await autoSearches()).length;
  await clock(at(5, 15, 40));
  const autos = await autoSearches();
  const keys = autos.map((s) => `${s.date}_${s.startMinute}`);
  assert.equal(new Set(keys).size, keys.length, 'dos búsquedas para el mismo horario');
  assert.ok(autos.length >= before);
});

await step('R7. Sin respuestas, el reloj manda la 2da tanda a otros cuando llega la hora (nextWaveAt)', async () => {
  const next = new Date(s1.nextWaveAt);
  await clock(new Date(next.getTime() + 60000));
  const s = (await cRef.collection('fillSearches').doc(s1.id).get()).data();
  assert.ok(s.invitedUids.length > s1.invitedUids.length, `sigue con ${s.invitedUids.length} avisados`);
  const nuevos = s.invitedUids.filter((u) => !s1.invitedUids.includes(u));
  assert.ok(nuevos.length > 0);
  log.push(`Tanda 2 a las ${new Date(next.getTime() + 60000).toTimeString().slice(0, 5)}: +${nuevos.length} (total ${s.invitedUids.length})`);
  s1 = { ...s, id: s1.id };
});

await step('R8. Cuatro "Me sumo" (claimSeat, como faltaUnoMeSumo): búsqueda completa y UNA sola reserva confirmada', async () => {
  const t = at(5, 16, 0); // antes del cierre (2 h antes del turno)
  for (const uid of s1.invitedUids.slice(0, 4)) {
    const r = await H.claimSeat({ clubId: CLUB, searchId: s1.id, uid, nowDate: t });
    assert.equal(r, 'won', `${uid}: ${r}`);
  }
  const s = (await cRef.collection('fillSearches').doc(s1.id).get()).data();
  assert.equal(s.status, 'filled', `estado ${s.status} con ${s.seatsFilled}`);
  const bks = (await cRef.collection('bookings').where('date', '==', s1.date).get()).docs.map((d) => d.data())
    .filter((b) => b.courtId === s1.courtId && b.startMinute === s1.startMinute && b.status !== 'cancelled');
  assert.equal(bks.length, 1, `${bks.length} reservas vivas en esa cancha y hora`);
  assert.equal(bks[0].status, 'confirmed');
  assert.equal(bks[0].playerUids.length, 4);
});

await step('R9. Un 5to "Me sumo" llega tarde y el reloj siguiente no duplica la reserva ni reabre el horario', async () => {
  const s = (await cRef.collection('fillSearches').doc(s1.id).get()).data();
  const quinto = s.invitedUids.find((u) => !s.filledUids.includes(u));
  const r = await H.claimSeat({ clubId: CLUB, searchId: s1.id, uid: quinto, nowDate: at(5, 16, 10) });
  assert.notEqual(r, 'won');
  await clock(at(5, 16, 15));
  const bks = (await cRef.collection('bookings').where('date', '==', s1.date).get()).docs.map((d) => d.data())
    .filter((b) => b.courtId === s1.courtId && b.startMinute === s1.startMinute && b.status !== 'cancelled');
  assert.equal(bks.length, 1);
  const again = (await autoSearches()).filter((x) => x.date === s1.date && x.startMinute === s1.startMinute);
  assert.equal(again.length, 1);
});

await step('R11. Silencio nocturno: a las 23:30 abre la búsqueda de mañana sin avisos; la 1ra tanda sale a las 8:00', async () => {
  await limpiarLoAbierto();
  await setAgent({ horizonDays: 2, bands: [{ days: [0, 1, 2, 3, 4, 5, 6], fromMinute: 480, toMinute: 1260 }] });
  const r = await clock(at(5, 23, 30));
  const autos = (await autoSearches()).filter((s) => s.date === '2037-03-06');
  assert.ok(r.agentOpened > 0 && autos.length > 0, 'no abrió la de mañana');
  assert.ok(autos.every((s) => s.invitedUids.length === 0), 'mandó avisos de noche');
  assert.equal((await cRef.collection('notifications').where('eventType', '==', 'fill_invite').get()).size, 0);
  await clock(at(6, 7, 55));
  assert.ok((await autoSearches()).every((s) => s.invitedUids.length === 0), 'mandó avisos antes de las 8');
  await clock(at(6, 8, 0));
  const despues = (await autoSearches()).filter((s) => s.date === '2037-03-06');
  assert.ok(despues.some((s) => s.invitedUids.length > 0), 'a las 8:00 no salió la 1ra tanda');
  log.push(`Noche: ${autos.length} búsquedas abiertas a las 23:30 sin avisos; 8:00 → ${despues.filter((s) => s.invitedUids.length).length} con tanda 1`);
});

await step('R10. Cierre: a la hora límite (2 h antes del turno) el reloj cierra sin cuarto las que no se llenaron', async () => {
  const abiertas = (await autoSearches()).filter((s) => s.status === 'searching');
  assert.ok(abiertas.length > 0, 'no quedó ninguna abierta para probar el cierre');
  const s2 = abiertas.sort((a, b) => a.closesAt.localeCompare(b.closesAt))[0];
  const t = new Date(new Date(s2.closesAt).getTime() + 60000);
  await clock(t);
  const s = (await cRef.collection('fillSearches').doc(s2.id).get()).data();
  assert.notEqual(s.status, 'searching', `sigue buscando después de ${s2.closesAt}`);
  const held = (await cRef.collection('bookings').where('date', '==', s2.date).get()).docs.map((d) => d.data())
    .filter((b) => b.courtId === s2.courtId && b.startMinute === s2.startMinute && b.status !== 'cancelled');
  assert.equal(held.length, 0, 'quedó la cancha retenida');
  log.push(`Cierre ${s2.id} a las ${t.toTimeString().slice(0, 5)}: ${s.status}`);
});

await step('R12. Nada de esto lo hizo un virtual: el reloj no registró respuestas virtuales', async () => {
  assert.ok(log.filter((l) => l.includes('reloj:')).every((l) => l.endsWith('respuestas virtuales 0')));
});

await setAgent(base); // deja el agente como lo dejó el escenario
console.log(log.join('\n'));
console.log('');
console.log(results.join('\n'));
const bad = results.filter((r) => r.startsWith('FALLA')).length;
console.log(`\nReloj y agente: ${results.length - bad} OK, ${bad} fallas`);
process.exit(bad ? 1 : 0);
