// RC1–RC6: reservas y candados contra el emulador de Firestore.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.GCLOUD_PROJECT = 'demo-armapartido';
process.env.TZ = 'America/Montevideo';

const admin = require('../node_modules/firebase-admin/lib/app/index.js');
const { getFirestore } = require('../node_modules/firebase-admin/lib/firestore/index.js');
if (!admin.getApps().length) admin.initializeApp({ projectId: 'demo-armapartido' });
const db = getFirestore();
const H = require('../lib-test/harness.js');

const CLUB = 'los_jacarandas';
const cRef = db.doc(`clubs/${CLUB}`);
const club = { ...(await cRef.get()).data(), id: CLUB };
const court1 = (await cRef.collection('courts').get()).docs[0];
const court2 = (await cRef.collection('courts').get()).docs[1];
const results = [];

async function step(name, fn) {
  try { await fn(); results.push(`OK   ${name}`); }
  catch (e) { results.push(`FALLA ${name}: ${e.message}`); }
}

function booking(id, { date, start = 1200, end = 1290, court = court1, uid = `uid_${id}`, status = 'confirmed' } = {}) {
  return {
    id, clubId: CLUB, courtId: court.id, courtName: court.get('name') || 'Cancha', date, startMinute: start, endMinute: end,
    type: 'direct', status, createdByUid: uid, playerUids: [uid], guestName: uid, totalPrice: 2400, paidAmount: 0,
    paymentMethod: 'club', paymentStatus: 'pending', holdExpiresAt: status === 'held' ? '2037-01-01T00:00:00.000Z' : '',
  };
}

async function clearDate(date) {
  for (const name of ['bookings', 'slotLocks', 'proposedMatches']) {
    const snap = name === 'slotLocks'
      ? await cRef.collection(name).where('date', '==', date).get()
      : await cRef.collection(name).where('date', '==', date).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
}

await step('RC1. 50 intentos concurrentes por app/mostrador/agente/partido dejan exactamente una reserva viva', async () => {
  const date = '2037-01-10';
  await clearDate(date);
  const by = ['player', 'counter', 'agent', 'match'];
  const attempts = Array.from({ length: 50 }, (_, i) => H.reservarConCandado({
    club,
    booking: booking(`rc1_${i}`, { date, uid: `rc1_uid_${i}` }),
    by: by[i % by.length],
  }));
  const settled = await Promise.allSettled(attempts);
  assert.equal(settled.filter((x) => x.status === 'fulfilled').length, 1, 'ganadores');
  assert.equal(settled.filter((x) => x.status === 'rejected').length, 49, 'rechazos');
  const live = (await cRef.collection('bookings').where('date', '==', date).get()).docs.filter((d) => ['held', 'confirmed'].includes(d.get('status')));
  assert.equal(live.length, 1, `reservas vivas: ${live.length}`);
});

await step('RC2. Una reserva retenida crea slotLocks held y al confirmar pasan a confirmed', async () => {
  const date = '2037-01-11';
  await clearDate(date);
  const held = booking('rc2', { date, status: 'held' });
  await H.reservarConCandado({ club, booking: held, by: 'match' });
  let locks = await cRef.collection('slotLocks').where('bookingId', '==', held.id).get();
  assert.ok(locks.size >= 1);
  assert.ok(locks.docs.every((d) => d.get('status') === 'held'));
  await H.reservarConCandado({ club, booking: { ...held, status: 'confirmed', holdExpiresAt: '' }, by: 'match' });
  locks = await cRef.collection('slotLocks').where('bookingId', '==', held.id).get();
  assert.ok(locks.docs.every((d) => d.get('status') === 'confirmed'));
});

await step('RC3. Horarios fuera de grilla que se pisan comparten al menos un candado', async () => {
  const date = '2037-01-12';
  await clearDate(date);
  await H.reservarConCandado({ club, booking: booking('rc3_a', { date, start: 1215, end: 1275 }), by: 'counter' });
  await assert.rejects(
    H.reservarConCandado({ club, booking: booking('rc3_b', { date, start: 1245, end: 1305 }), by: 'agent' }),
    /Ese turno se acaba de ocupar/
  );
});

await step('RC4. Cancelar libera los candados y permite reservar el mismo turno', async () => {
  const date = '2037-01-13';
  await clearDate(date);
  const first = booking('rc4_a', { date });
  await H.reservarConCandado({ club, booking: first, by: 'player' });
  await H.cancelarReservaConCandado({ club, booking: first });
  assert.equal((await cRef.collection('slotLocks').where('bookingId', '==', first.id).get()).size, 0);
  await H.reservarConCandado({ club, booking: booking('rc4_b', { date }), by: 'counter' });
  assert.equal((await cRef.collection('bookings').doc('rc4_b').get()).get('status'), 'confirmed');
});

await step('RC5. Un jugador no puede quedar en dos reservas que se superponen', async () => {
  const date = '2037-01-14';
  const uid = 'rc5_player';
  await clearDate(date);
  await H.reservarConCandado({ club, booking: booking('rc5_a', { date, court: court1, uid }), by: 'player' });
  await assert.rejects(
    H.reservarConCandado({ club, booking: booking('rc5_b', { date, court: court2, uid, start: 1230, end: 1320 }), by: 'counter' }),
    /Ya tenés un partido a esa hora/
  );
});

await step('RC6. Un jugador en un partido pendiente tampoco puede reservar un horario superpuesto', async () => {
  const date = '2037-01-15';
  const uid = 'rc6_player';
  await clearDate(date);
  await cRef.collection('proposedMatches').doc('rc6_pm').set({
    id: 'rc6_pm', clubId: CLUB, bookingId: '', courtId: court1.id, courtName: court1.get('name'), date,
    startMinute: 1200, endMinute: 1290, modality: 'mixto', minCategory: 4, maxCategory: 6, pricePerPlayer: 600,
    playerUids: [uid], slots: [], expiresAt: '2037-01-01T00:00:00.000Z', status: 'pending', createdByUid: 'system',
  });
  await assert.rejects(
    H.reservarConCandado({ club, booking: booking('rc6', { date, court: court2, uid }), by: 'player' }),
    /Ya tenés un partido a esa hora/
  );
});

console.log('\nRESERVAS RC1–RC6');
for (const r of results) console.log(r);
const failed = results.filter((r) => r.startsWith('FALLA'));
if (failed.length) process.exit(1);
