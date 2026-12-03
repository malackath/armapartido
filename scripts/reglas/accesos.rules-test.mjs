// Auditoría de accesos por rol (03/12/2026): nadie se da un rol que no tiene escribiendo desde el celular.
// Correr (desde scripts/reglas, con @firebase/rules-unit-testing y firebase instalados):
//   npx -y firebase-tools@15 emulators:exec --only firestore "node accesos.rules-test.mjs ../../firestore.rules"
// Prueba las reglas del repositorio (firestore.rules), no las de la demo publicada.
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
const env = await initializeTestEnvironment({ projectId: 'demo-accesos', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync(process.argv[2] ?? 'firestore.rules', 'utf8') } });
const ts = new Date('2026-12-03T12:00:00Z');
const club = (id, extra = {}) => ({
  id, name: 'Club de prueba', slug: id.replace(/_/g, '-'), primaryColor: '#0a5761', accentColor: '#7ff7f7', address: 'Calle 123', city: 'Montevideo',
  lat: -34.9, lng: -56.1, ownerUid: 'dueno', slotDurationMinutes: 90, openHour: 8, closeHour: 24, basePrice: 1200, nightFromHour: 19, nightPrice: 1500,
  weekendPrice: 1500, cancellationHours: 6, maxNoShowsBeforeBlock: 3, mpEnabled: false, mpMode: 'full', mpDepositPercent: 50, subscriptionStatus: 'active',
  monthlyPricePerCourt: 0, courtCount: 4, active: true, createdAt: ts, updatedAt: ts, ...extra,
});
const member = (C, uid, extra = {}) => ({ uid, clubId: C, displayName: 'Jugador', role: 'player', category: 5, gender: 'masculino', preferredModality: 'mixto', weeklyAvailability: [], noShowCount: 0, blocked: false, isDiscoverable: true, createdAt: ts, updatedAt: ts, ...extra });
const C = 'rambla';
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, `clubs/${C}`), club(C));
  await setDoc(doc(db, 'clubs/otro'), club('otro', { ownerUid: 'otro_dueno' }));
  await setDoc(doc(db, `clubs/${C}/memberships/admin`), member(C, 'admin', { role: 'admin' }));
  await setDoc(doc(db, `clubs/${C}/memberships/mostrador`), member(C, 'mostrador', { role: 'staff', isDiscoverable: false }));
  await setDoc(doc(db, `clubs/${C}/memberships/romina`), member(C, 'romina', { role: 'cantina' }));
  await setDoc(doc(db, `clubs/${C}/memberships/martin`), member(C, 'martin'));
  for (const col of ['agentDecisions', 'kpis', 'demoFeed', 'demo', 'recoveries', 'autoFillRuns'])
    await setDoc(doc(db, `clubs/${C}/${col}/x`), { clubId: C, nota: 'solo personal del club' });
  await setDoc(doc(db, `clubs/${C}/payments/p1`), { id: 'p1', clubId: C, uid: 'otro', clubOwnerUid: 'dueno', kind: 'booking', amount: 1200 });
  await setDoc(doc(db, `clubs/${C}/clients/c1`), { id: 'c1', clubId: C, name: 'Cliente', phone: '099000000' });
  await setDoc(doc(db, `clubs/${C}/joinRequests/pide`), { uid: 'pide', clubId: C, status: 'pendiente' });
  await setDoc(doc(db, 'demo/meta'), { uids: { plataforma: 'equipo', jugador: 'martin' }, resetAt: ts });
  await setDoc(doc(db, 'admins/autorizado'), { uid: 'autorizado', createdAt: ts });
});
const as = (uid, extra = {}) => env.authenticatedContext(uid, { email: `${uid}@x.uy`, email_verified: true, ...extra }).firestore();
let n = 0, bad = 0;
const t = async (name, p) => { n++; try { await p; console.log('OK  ', name); } catch (e) { bad++; console.log('MAL ', name, e.message.split('\n')[0]); } };
const up = (db, path, data) => updateDoc(doc(db, path), { ...data, updatedAt: serverTimestamp() });

console.log('— Jugador (Martín, miembro con rol player)');
await t('J1. No se cambia el rol a admin en su membresía', assertFails(up(as('martin'), `clubs/${C}/memberships/martin`, { role: 'admin' })));
await t('J2. Tampoco a staff ni cantina', assertFails(up(as('martin'), `clubs/${C}/memberships/martin`, { role: 'staff' })));
await t('J3. Se puede editar su nombre (control: la regla no está cerrada de más)', assertSucceeds(up(as('martin'), `clubs/${C}/memberships/martin`, { displayName: 'Martín S.' })));
await t('J4. No se crea membresía con rol admin en otro club', assertFails(setDoc(doc(as('martin'), 'clubs/otro/memberships/martin'), member('otro', 'martin', { role: 'admin', createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))));
await t('J5. No crea la membresía de otra persona', assertFails(setDoc(doc(as('martin'), 'clubs/otro/memberships/lucia'), member('otro', 'lucia', { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))));
await t('J6. No se pone admin de la plataforma (admins/{uid})', assertFails(setDoc(doc(as('martin'), 'admins/martin'), { uid: 'martin', createdAt: serverTimestamp() })));
await t('J7. No cambia datos del club', assertFails(up(as('martin'), `clubs/${C}`, { name: 'Club tomado' })));
await t('J8. No se queda con el club (ownerUid)', assertFails(up(as('martin'), `clubs/${C}`, { ownerUid: 'martin' })));
for (const col of ['agentDecisions', 'kpis', 'demoFeed', 'demo', 'recoveries', 'autoFillRuns'])
  await t(`J9. No lee ${col} (centro de control / informes)`, assertFails(getDoc(doc(as('martin'), `clubs/${C}/${col}/x`))));
await t('J10. No lee cobros ajenos', assertFails(getDoc(doc(as('martin'), `clubs/${C}/payments/p1`))));
await t('J11. No lee fichas de Clientes ajenas', assertFails(getDoc(doc(as('martin'), `clubs/${C}/clients/c1`))));
await t('J12. No lista pedidos para sumarse', assertFails(getDocs(collection(as('martin'), `clubs/${C}/joinRequests`))));
await t('J13. No cambia la falta ni el bloqueo de otro jugador', assertFails(up(as('martin'), `clubs/${C}/memberships/romina`, { noShowCount: 3 })));

console.log('— Encargado de mostrador (staff)');
await t('E1. No se sube a admin', assertFails(up(as('mostrador'), `clubs/${C}/memberships/mostrador`, { role: 'admin' })));
await t('E2. No sube a un jugador a admin', assertFails(up(as('mostrador'), `clubs/${C}/memberships/martin`, { role: 'admin' })));
await t('E3. Sí carga una falta a un jugador (control)', assertSucceeds(up(as('mostrador'), `clubs/${C}/memberships/martin`, { noShowCount: 1 })));
await t('E4. No cambia datos del club', assertFails(up(as('mostrador'), `clubs/${C}`, { joinPolicy: 'solo_clientes' })));
await t('E5. Lee las decisiones de la IA (control)', assertSucceeds(getDoc(doc(as('mostrador'), `clubs/${C}/agentDecisions/x`))));

console.log('— Cantina');
await t('K1. No se sube a staff', assertFails(up(as('romina'), `clubs/${C}/memberships/romina`, { role: 'staff' })));
await t('K2. No lee las decisiones de la IA', assertFails(getDoc(doc(as('romina'), `clubs/${C}/agentDecisions/x`))));

console.log('— Mail de la plataforma sin confirmar');
const falso = env.authenticatedContext('impostor', { email: 'bernardo@awalabs.com', email_verified: false }).firestore();
await t('P1. Con el mail de la plataforma sin confirmar no cambia clubes ajenos', assertFails(up(falso, `clubs/${C}`, { name: 'Tomado' })));
await t('P2. Ni se crea admins/{uid}', assertFails(setDoc(doc(falso, 'admins/impostor'), { uid: 'impostor', createdAt: serverTimestamp() })));
await t('P3. Ni lee el centro de control', assertFails(getDoc(doc(falso, `clubs/${C}/agentDecisions/x`))));

console.log('— Fuentes de autorización de esPlataforma: admins/{uid} y demo/meta (03/12, PR #13)');
await t('F1. Un jugador NO crea su marcador admins/{uid}', assertFails(setDoc(doc(as('martin'), 'admins/martin'), { uid: 'martin', createdAt: serverTimestamp() })));
await t('F2. Ni con una cuenta nueva sin confirmar', assertFails(setDoc(doc(env.authenticatedContext('nueva', { email: 'nueva@x.uy', email_verified: false }).firestore(), 'admins/nueva'), { uid: 'nueva', createdAt: serverTimestamp() })));
await t('F3. Un jugador NO cambia el uid de plataforma en demo/meta', assertFails(updateDoc(doc(as('martin'), 'demo/meta'), { 'uids.plataforma': 'martin' })));
await t('F4. Ni reemplaza demo/meta entera', assertFails(setDoc(doc(as('martin'), 'demo/meta'), { uids: { plataforma: 'martin' } })));
const equipoFalso = env.authenticatedContext('impostor2', { email: 'plataforma@demo.armapartido.com', email_verified: false }).firestore();
await t('F5. Una cuenta nueva con el mail de Equipo tampoco escribe demo/meta', assertFails(updateDoc(doc(equipoFalso, 'demo/meta'), { 'uids.plataforma': 'impostor2' })));
await t('F6. Ni se crea admins/{uid}', assertFails(setDoc(doc(equipoFalso, 'admins/impostor2'), { uid: 'impostor2', createdAt: serverTimestamp() })));
await t('F7. No borra el marcador de otro administrador', assertFails(deleteDoc(doc(as('martin'), 'admins/autorizado'))));
await t('F8. Con sesión se lee demo/meta (control: la app la necesita para la cuenta Equipo)', assertSucceeds(getDoc(doc(as('martin'), 'demo/meta'))));
await t('F9. Sin sesión no se lee demo/meta', assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'demo/meta'))));
await t('F10. Un administrador autorizado lee su propio marcador (control: la app lo usa)', assertSucceeds(getDoc(doc(as('autorizado'), 'admins/autorizado'))));
await t('F11. Un jugador no lee el marcador de otro', assertFails(getDoc(doc(as('martin'), 'admins/autorizado'))));
await t('F12. Un administrador autorizado (mail confirmado) sí crea otro marcador (control: por diseño)', assertSucceeds(setDoc(doc(as('autorizado'), 'admins/nuevo_admin'), { uid: 'nuevo_admin', createdAt: serverTimestamp() })));

console.log('— Observaciones (no son escalada; se registran en HANDOFF)');
await t('O1. Cualquiera con sesión lee la membresía de otro, aunque no sea visible (rol del encargado)', assertSucceeds(getDoc(doc(as('martin'), `clubs/${C}/memberships/mostrador`))));
await t('O2. Un admin del club puede nombrar admin a otro (por diseño)', assertSucceeds(up(as('admin'), `clubs/${C}/memberships/martin`, { role: 'admin' })));
await t('O3. Cualquier cuenta con mail confirmado crea un club propio y queda de dueña (alta de clubes)', assertSucceeds(setDoc(doc(as('nuevo'), 'clubs/club_nuevo'), club('club_nuevo', { ownerUid: 'nuevo', createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))));
await t('O4. ...y puede crearlo ya con paquete completo y marca, sin la revisión de la plataforma', assertSucceeds(setDoc(doc(as('nuevo2'), 'clubs/club_nuevo2'), club('club_nuevo2', { ownerUid: 'nuevo2', paquete: 'completo', marca: { principal: '#000000' }, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))));

console.log(`\n${n - bad} de ${n} bien`);
await env.cleanup();
process.exit(bad ? 1 : 0);
