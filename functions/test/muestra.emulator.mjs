// T-15b (04/12/2026): reinicio de la muestra (Los Jacarandás y Club del Parque) desde el servidor. Corre con `npm test`.
// MU1–MU12: quién puede, cuándo rearma, candado, qué toca y qué no (Rambla, uids sembrados), y el camino del reloj.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.GCLOUD_PROJECT = 'demo-armapartido';
process.env.TZ = 'America/Montevideo';
process.env.DEMO_ENV = '1';

const { initializeApp } = await import('firebase/app');
const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = await import('firebase/auth');
const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import('firebase/functions');
const admin = require('../node_modules/firebase-admin/lib/app/index.js');
const { getFirestore, Timestamp, FieldValue } = require('../node_modules/firebase-admin/lib/firestore/index.js');
if (!admin.getApps().length) admin.initializeApp({ projectId: 'demo-armapartido' });
const db = getFirestore();
const H = require('../lib-test/harness.js');
const pw = process.env.DEMO_PASSWORD || 'prueba-local-123';

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(`OK   ${name}`); }
  catch (e) { results.push(`FALLA ${name}: ${e.message}`); }
}
async function login(name, email) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-armapartido' }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const fns = getFunctions(app, 'southamerica-east1');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  const cred = await signInWithEmailAndPassword(auth, email, pw);
  const call = (fn, data) => httpsCallable(fns, fn, { timeout: 300000 })(data).then((r) => r.data);
  return { uid: cred.user.uid, call };
}
const code = async (p) => { try { await p; return 'ok'; } catch (e) { return String(e.code || e.message).replace(/^functions\//, ''); } };
const META = db.doc('demo/meta');
const setResetAt = (ms) => META.set({ resetAt: Timestamp.fromMillis(ms), refreshingAt: FieldValue.delete() }, { merge: true });
async function huella(clubId) {
  const out = {};
  for (const sub of ['bookings', 'memberships', 'courts', 'clients']) {
    const s = await db.collection(`clubs/${clubId}/${sub}`).select().get();
    out[sub] = s.docs.map((d) => d.id).sort().join('|');
  }
  return out;
}

const metaAntes = (await META.get()).data();
const ordenado = (o) => JSON.stringify(Object.fromEntries(Object.entries(o ?? {}).sort()));
const uidsAntes = ordenado(metaAntes.uids);
const jugador = await login('mu-jugador', 'jugador@demo.armapartido.com');
const duena = await login('mu-duena', 'dueno@demo.armapartido.com');
const equipo = await login('mu-equipo', 'plataforma@demo.armapartido.com');
const mostrador = await login('mu-mostrador', 'mostrador@demo.armapartido.com');

await step('MU1. Un jugador NO puede forzar el reinicio', async () => {
  assert.equal(await code(jugador.call('demoReiniciarMuestra', { forzar: true })), 'permission-denied');
});
await step('MU2. El encargado tampoco (solo dueña de la muestra o plataforma)', async () => {
  assert.equal(await code(mostrador.call('demoReiniciarMuestra', { forzar: true })), 'permission-denied');
});
await step('MU3. Al entrar con la muestra en hora no rearma (cualquier cuenta)', async () => {
  await setResetAt(Date.now() - 10 * 60 * 1000);
  const r = await jugador.call('demoReiniciarMuestra', { forzar: false });
  assert.deepEqual(r, { hecho: false, razon: 'en_hora' });
});
await step('MU4. Al entrar con la muestra vencida (más de 2 h) la rearma el servidor', async () => {
  await setResetAt(Date.now() - 3 * 3600 * 1000);
  const r = await jugador.call('demoReiniciarMuestra', { forzar: false });
  assert.equal(r.hecho, true, JSON.stringify(r));
  assert.ok(r.escritos > 1000, `escribió ${r.escritos}`);
  assert.match(r.motivo, /^al_entrar:/);
  const m = (await META.get()).data();
  assert.ok(Date.now() - m.resetAt.toMillis() < 120000, 'resetAt no se actualizó');
  assert.equal(m.refreshingAt, undefined, 'quedó el candado puesto');
});
await step('MU5. La dueña fuerza el reinicio aunque esté en hora', async () => {
  const r = await duena.call('demoReiniciarMuestra', { forzar: true });
  assert.equal(r.hecho, true, JSON.stringify(r));
  assert.match(r.motivo, /^manual:/);
});
await step('MU6. La cuenta Equipo (plataforma sembrada) también puede', async () => {
  const r = await equipo.call('demoReiniciarMuestra', { forzar: true });
  assert.equal(r.hecho, true, JSON.stringify(r));
});
await step('MU7. Con otro uid en demo/meta, Equipo ya no es plataforma y se le niega', async () => {
  await META.set({ uids: { ...metaAntes.uids, plataforma: 'otro-uid' } }, { merge: true });
  try {
    assert.equal(await code(equipo.call('demoReiniciarMuestra', { forzar: true })), 'permission-denied');
  } finally {
    await META.set({ uids: metaAntes.uids }, { merge: true });
  }
});
await step('MU8. El candado: si otro reinicio empezó hace menos de 3 min, no arranca otro', async () => {
  await META.set({ refreshingAt: Timestamp.fromMillis(Date.now() - 30 * 1000) }, { merge: true });
  const r = await H.reiniciarMuestra({ forzar: true, motivo: 'prueba' });
  assert.deepEqual(r, { hecho: false, razon: 'ocupado' });
  await META.set({ refreshingAt: FieldValue.delete() }, { merge: true });
});
await step('MU9. Los uids sembrados de demo/meta no cambian con el reinicio', async () => {
  assert.equal(ordenado((await META.get()).get('uids')), uidsAntes);
});
await step('MU10. Rambla y otros clubes no se tocan', async () => {
  const antes = await huella('rambla_padel');
  await H.reiniciarMuestra({ forzar: true, motivo: 'prueba' });
  assert.deepEqual(await huella('rambla_padel'), antes);
});
await step('MU11. Rearmar dos veces deja el mismo club (lo viejo se borra, nada se duplica)', async () => {
  await H.reiniciarMuestra({ forzar: true, motivo: 'prueba' });
  const a = await huella('los_jacarandas');
  const extra = db.doc('clubs/los_jacarandas/bookings/prueba_mu11_vieja');
  await extra.set({ id: extra.id, clubId: 'los_jacarandas', status: 'confirmed', nota: 'MU11' });
  await H.reiniciarMuestra({ forzar: true, motivo: 'prueba' });
  assert.equal((await extra.get()).exists, false, 'quedó una reserva vieja');
  assert.deepEqual(await huella('los_jacarandas'), a);
  for (const c of H.CLUBES_DE_MUESTRA) assert.ok((await db.doc(`clubs/${c}`).get()).exists, `falta ${c}`);
});
await step('MU12. Reloj: sin forzar solo rearma vencida; hora y día de Montevideo', async () => {
  const ahora = Date.now();
  assert.equal(H.muestraVencida(null, ahora), true);
  assert.equal(H.muestraVencida(ahora - 30 * 60 * 1000, ahora), false);
  assert.equal(H.muestraVencida(ahora - 2 * 3600 * 1000, ahora), true);
  // 23:50 y 00:10 de Montevideo: otro día aunque pasaron 20 minutos.
  const noche = new Date(2037, 2, 5, 23, 50).getTime();
  assert.equal(H.muestraVencida(noche, noche + 20 * 60 * 1000), true);
  await setResetAt(ahora - 5 * 3600 * 1000);
  const r = await H.reiniciarMuestra({ forzar: false, motivo: 'reloj' });
  assert.equal(r.hecho, true);
  const r2 = await H.reiniciarMuestra({ forzar: false, motivo: 'reloj' });
  assert.deepEqual(r2, { hecho: false, razon: 'en_hora' });
});
await step('MU13. Sin DEMO_ENV la callable se niega (entorno no autorizado)', async () => {
  // Las funciones del emulador corren con DEMO_ENV=1; esto prueba la regla en el proceso de la prueba.
  process.env.DEMO_ENV = '';
  try {
    await assert.rejects(() => H.demoReiniciarMuestraCallable({ auth: { uid: 'x', token: {} }, data: { forzar: false } }), /apagado/);
  } finally { process.env.DEMO_ENV = '1'; }
});

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FALLA')).length;
console.log(`\nMuestra (T-15b): ${results.length - failed} OK, ${failed} fallas`);
process.exit(failed ? 1 : 0);
