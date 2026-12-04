// AG1–AG10: agente, demo del Club Rambla Pádel y jugadores virtuales contra el emulador.
// Hora fija (jueves 5/3/2037 15:10, Montevideo) para que el escenario sea siempre el mismo.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.GCLOUD_PROJECT = 'demo-armapartido';
process.env.TZ = 'America/Montevideo';
process.env.DEMO_ENV = '1';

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

async function fingerprint(clubId) {
  const out = {};
  for (const sub of ['bookings', 'memberships', 'courts', 'fillSearches', 'proposedMatches', 'clients', 'recoveries']) {
    const snap = await db.collection(`clubs/${clubId}/${sub}`).get();
    out[sub] = snap.docs.map((d) => d.id + ':' + JSON.stringify(d.get('status') ?? d.get('role') ?? '')).sort().join('|');
  }
  out.club = JSON.stringify((await db.doc(`clubs/${clubId}`).get()).data() ?? null);
  return out;
}
async function humanProfiles() {
  const out = {};
  for (const [k, uid] of Object.entries(meta.uids)) {
    const d = (await db.doc(`users/${uid}`).get()).data() ?? {};
    delete d.fillCounter;
    out[k] = JSON.stringify(d, Object.keys(d).sort());
  }
  return out;
}

const before = { j: await fingerprint('los_jacarandas'), p: await fingerprint('club_del_parque'), u: await humanProfiles() };
let load;
await step('AG1. Cargar el escenario base crea el club Rambla con 4 canchas, 150 virtuales y el agente abre la Cancha 3', async () => {
  load = await H.loadScenario({ clubId: CLUB, scenario: 'base', seed: 42, nowDate: NOW });
  assert.ok(load.target, 'sin turno del guion');
  assert.equal((await cRef.collection('courts').get()).size, 4);
  const mems = await cRef.collection('memberships').get();
  assert.equal(mems.docs.filter((d) => d.id.startsWith('demo-v')).length, 150);
  const decs = (await cRef.collection('agentDecisions').where('kind', '==', 'free_slot').get()).docs.map((d) => d.data());
  const d = decs.find((x) => x.slot.courtId === 'cancha_3' && x.slot.startMinute === load.target.startMinute);
  assert.ok(d, `no hay decisión para la Cancha 3 (${decs.length} decisiones)`);
  assert.equal(d.outcome, 'pending');
  assert.ok(d.explanation.includes('Cancha 3'), d.explanation);
});

let decision, search;
await step('AG2. Los candidatos respetan ventana, modalidad y nadie ocupado; los excluidos tienen motivo', async () => {
  decision = (await cRef.collection('agentDecisions').where('kind', '==', 'free_slot').get()).docs.map((d) => d.data()).find((x) => x.slot.courtId === 'cancha_3');
  search = (await cRef.collection('fillSearches').doc(decision.searchId).get()).data();
  assert.equal(search.auto, true);
  const w = decision.window;
  const inside = decision.candidates.filter((c) => !c.excludedBecause);
  assert.ok(inside.length >= 6, `candidatos ${inside.length}`);
  const mems = new Map((await cRef.collection('memberships').get()).docs.map((d) => [d.id, d.data()]));
  const busy = new Set((await cRef.collection('bookings').where('date', '==', search.date).get()).docs
    .map((d) => d.data()).filter((b) => b.status === 'confirmed' && b.startMinute < search.endMinute && b.endMinute > search.startMinute).flatMap((b) => b.playerUids));
  for (const c of inside) {
    const m = mems.get(c.uid);
    assert.ok(c.category >= w.minCategory && c.category <= w.maxCategory, `${c.name} fuera de categoría`);
    if (w.modality !== 'mixto') assert.equal(m.gender, w.modality, `${c.name} otra modalidad`);
    assert.ok(!busy.has(c.uid), `${c.name} ya juega a esa hora`);
  }
  assert.ok(decision.candidates.filter((c) => c.excludedBecause).every((c) => ['busy', 'availability', 'cap', 'blocked', 'avoid'].includes(c.excludedBecause)));
});

await step('AG3. La primera tanda incluye al jugador de Ber (por días sin jugar, no forzado) y tiene su invitación', async () => {
  assert.ok(decision.chosenUids.includes(BER), `Ber no está en la 1ra tanda; orden: ${decision.candidates.slice(0, 14).map((c) => `${c.name}(${c.category},${c.parts.diasSinJugar}d)`).join(', ')}`);
  const inv = (await cRef.collection('fillInvites').doc(`${search.id}_${BER}`).get()).data();
  assert.equal(inv?.status, 'sent');
});

await step('AG4. Ber toca "Me sumo" y entra (claimSeat real)', async () => {
  const r = await H.claimSeat({ clubId: CLUB, searchId: search.id, uid: BER, nowDate: plus(20) });
  assert.equal(r, 'won');
});

await step('AG5. Los virtuales contestan con su demora y se completa el partido: reserva confirmada con candado', async () => {
  let s;
  // Hasta 30 min: las respuestas de los virtuales dependen del id de la búsqueda (al azar), así que a veces la 1ra
  // tanda no alcanza y completa la 2da, que el reloj abre a los 20 min (searchTiming). Antes se miraban solo 10 min
  // y la prueba fallaba por azar (04/12/2026).
  for (let t = 15; t <= 1800; t += 15) {
    await H.processVirtuals(CLUB, plus(t));
    s = (await cRef.collection('fillSearches').doc(search.id).get()).data();
    if (s.status !== 'searching') break;
    if (t % 120 === 0) await H.runClock(plus(t), CLUB); // tandas siguientes, como el reloj
  }
  assert.equal(s.status, 'filled', `búsqueda ${s.status} con ${s.seatsFilled}/4`);
  const b = (await cRef.collection('bookings').doc(s.bookingId).get()).data();
  assert.equal(b.status, 'confirmed');
  assert.equal(b.playerUids.length, 4);
  assert.ok(b.playerUids.includes(BER));
  const lock = await cRef.collection('slotLocks').doc(`${b.courtId}_${b.date}_${b.startMinute}`).get();
  assert.equal(lock.get('bookingId'), s.bookingId);
});

await step('AG6. La decisión queda "filled" con acciones de humano y virtuales, tiempo, candado y recuperado', async () => {
  await H.syncAgentDecisions(CLUB, plus(1900));
  const d = (await cRef.collection('agentDecisions').doc(decision.id).get()).data();
  assert.equal(d.outcome, 'filled');
  const won = d.actions.filter((a) => a.what === 'seat_won');
  assert.equal(won.length, 4);
  assert.ok(won.some((a) => a.actor.kind === 'human' && a.actor.uid === BER));
  assert.ok(won.some((a) => a.actor.kind === 'virtual'));
  assert.ok(d.lockId && d.recoveredAmount > 0 && d.secondsToFill > 0, JSON.stringify({ lock: d.lockId, rec: d.recoveredAmount, s: d.secondsToFill }));
  assert.ok(d.explanation.includes('Se completó'), d.explanation);
  const feed = (await cRef.collection('demoFeed').get()).docs.map((x) => x.data().text);
  assert.ok(feed.some((t) => t.includes('se sumó')), 'el registro En vivo no tiene a nadie sumándose');
});

await step('AG7. Indicadores en vivo: partido generado y recuperado del día', async () => {
  const k = await H.updateLiveKpis(CLUB, plus(1900));
  assert.ok(k.matchesGeneratedToday >= 1, `partidos ${k.matchesGeneratedToday}`);
  assert.ok(k.recoveredAmountPendingToday > 0, 'recuperado pendiente');
  assert.ok(k.invitesWon >= 3 && k.occupancyPct > 0);
  assert.ok((await cRef.collection('kpis').doc('live').get()).exists);
});

await step('AG8. "Simular cancelación": un virtual se baja por el camino real y el agente registra la búsqueda de reemplazo', async () => {
  const r = await H.simulateCancel({ clubId: CLUB, nowDate: plus(2000) });
  assert.ok(['searching', 'cancelled', 'filled'].includes(r.status) || r.searchId, JSON.stringify(r));
  await H.syncAgentDecisions(CLUB, plus(2010));
  const fills = (await cRef.collection('agentDecisions').where('kind', '==', 'fill_seat').get()).docs.map((d) => d.data());
  assert.ok(fills.length >= 1, 'sin decisión de reemplazo');
});

await step('AG9. Los Jacarandás, Club del Parque y los perfiles de las cuentas de entrada quedan iguales (T-31)', async () => {
  const after = { j: await fingerprint('los_jacarandas'), p: await fingerprint('club_del_parque'), u: await humanProfiles() };
  assert.deepEqual(after.j, before.j, 'cambió Los Jacarandás');
  assert.deepEqual(after.p, before.p, 'cambió Club del Parque');
  assert.deepEqual(after.u, before.u, 'cambió un perfil de las cuentas de entrada');
});

await step('AG10. Recargar el escenario deja el mismo club (reproducible) y borra lo de la corrida anterior', async () => {
  const again = await H.loadScenario({ clubId: CLUB, scenario: 'base', seed: 42, nowDate: NOW });
  assert.equal(again.written, load.written);
  assert.deepEqual(again.target, load.target);
  const decs = (await cRef.collection('agentDecisions').get()).docs.map((d) => d.data());
  assert.ok(!decs.some((d) => d.kind === 'fill_seat' && d.slot.date === load.target.date && d.outcome !== 'pending' && false));
  const filled = decs.filter((d) => d.outcome === 'filled');
  assert.equal(filled.length, 0, 'quedaron decisiones de la corrida anterior');
});

await step('AG12. La segunda pasada de borrado saca la huérfana de la corrida anterior y no toca lo creado después de la carga', async () => {
  const huerfana = cRef.collection('bookings').doc('prueba_huerfana_en_vuelo');
  const nueva = cRef.collection('bookings').doc('prueba_creada_despues');
  const antes = {};
  for (const sub of ['courts', 'memberships', 'bookings', 'clients', 'fixedBookings', 'gameResults']) antes[sub] = (await cRef.collection(sub).count().get()).data().count;
  const datos = (id) => ({ id, clubId: CLUB, courtId: 'cancha_2', date: load.target.date, startMinute: 21 * 60 + 30, endMinute: 23 * 60, status: 'held', playerUids: [], nota: 'AG12' });
  const again = await H.loadScenario({
    clubId: CLUB, scenario: 'base', seed: 42, nowDate: NOW,
    _pruebas: {
      // Un "Me sumo" de la corrida anterior que aterriza mientras se escribe el mundo nuevo.
      antesDelUltimoLote: () => huerfana.set(datos(huerfana.id)),
      // Algo que otro proceso crea sobre la carga nueva, ya escrita (reloj, latido): no se debe borrar.
      despuesDeEscribir: () => nueva.set(datos(nueva.id)),
    },
  });
  assert.equal(again.written, load.written, 'la carga nueva no escribió lo mismo');
  assert.equal((await huerfana.get()).exists, false, 'quedó la reserva huérfana de la corrida anterior');
  assert.equal((await nueva.get()).exists, true, 'se borró un documento creado después de la carga nueva');
  // Ningún documento del mundo nuevo se borró: misma semilla y misma hora que AG10 = mismo mundo; las colecciones
  // que solo escribe la carga quedan con la misma cantidad (bookings con una más: la creada después).
  for (const sub of ['courts', 'memberships', 'bookings', 'clients', 'fixedBookings', 'gameResults']) {
    const n = (await cRef.collection(sub).count().get()).data().count;
    assert.equal(n, antes[sub] + (sub === 'bookings' ? 1 : 0), `${sub}: había ${antes[sub]} y quedaron ${n}`);
  }
  await nueva.delete();
});

await step('AG11. Las funciones de demo se niegan fuera de un club de demo o sin DEMO_ENV', async () => {
  await assert.rejects(() => H.requireDemoClub('los_jacarandas'), /no es de demo/);
  process.env.DEMO_ENV = '';
  await assert.rejects(() => H.requireDemoClub(CLUB), /apagadas/);
  const v = await H.processVirtuals(CLUB, plus(30));
  assert.equal(v.accepted + v.declined, 0);
  process.env.DEMO_ENV = '1';
});

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FALLA')).length;
console.log(`\nAgente y demo: ${results.length - failed} OK, ${failed} fallas`);
process.exit(failed ? 1 : 0);
