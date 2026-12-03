// Auditoría de accesos por rol (03/12/2026): las funciones del servidor rechazan a quien no tiene el rol.
// Uso (emuladores auth + firestore + functions con DEMO_ENV=1, la demo sembrada y el escenario de Rambla):
//   node scripts/verify-accesos-servidor.mjs
// Cada llamada debe terminar en "permission-denied" (o "unauthenticated"); si una funciona, es una falla.
// Las del "impostor" usan una cuenta NUEVA con el mail de la plataforma SIN confirmar.
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions';

const PASS = process.env.DEMO_PASSWORD || 'prueba-local-123';
const CLUB = process.env.CLUB || 'rambla_padel';
const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-armapartido', authDomain: 'demo-armapartido.firebaseapp.com' });
const auth = getAuth(app);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
const fns = getFunctions(app, 'southamerica-east1');
connectFunctionsEmulator(fns, '127.0.0.1', 5001);

let ok = 0, bad = 0;
const check = (label, cond, info = '') => { console.log(`${cond ? 'OK ' : 'FALLA'} ${label}${info ? ' · ' + info : ''}`); cond ? ok++ : bad++; };
const call = async (fn, data) => {
  try { await httpsCallable(fns, fn, { timeout: 120000 })(data); return 'funcionó'; }
  catch (e) { return String(e.code || e.message).replace(/^functions\//, ''); }
};
const denied = (r) => r === 'permission-denied' || r === 'unauthenticated';

const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' });
const slot = { clubId: CLUB, courtId: 'cancha_1', date: hoy, startMinute: 23 * 60 };
// Funciones de gestión: [nombre, datos, quiénes pueden].
const GESTION = [
  ['reservaCrear', { ...slot, endMinute: 23 * 60 + 30, kind: 'counter', guestName: 'Prueba' }, ['staff']],
  ['huecoVistaPrevia', slot, ['staff']],
  ['huecoLlenar', { ...slot, discount: 0 }, ['staff']],
  ['categoriaDecidir', { clubId: CLUB, uid: 'nadie', accept: false }, ['staff']],
  ['turnosLibresRevisar', { clubId: CLUB }, []],
  ['clientesImportar', { clubId: CLUB, permission: 'prueba de auditoría 03/12', rows: [] }, []],
  ['clubPedidoResolver', { clubId: CLUB, uid: 'nadie', action: 'rechazar' }, ['staff']],
  ['agenteRevisar', { clubId: CLUB }, []],
  ['demoConfigGuardar', { clubId: CLUB, config: {} }, []],
  ['demoCancelar', { clubId: CLUB }, []],
  ['demoForzarRespuesta', { clubId: CLUB }, []],
  ['demoLatido', { clubId: CLUB }, ['staff']],
  ['marcaGuardar', { clubId: CLUB }, []],
  ['marcaRevisar', { clubId: CLUB, aprobar: false, motivo: 'auditoría' }, []],
  ['marcaPaquete', { clubId: CLUB, paquete: 'basico' }, []],
  ['mailPrueba', { to: 'nadie@example.com' }, []],
];

const as = async (email) => { await signOut(auth); await signInWithEmailAndPassword(auth, email, PASS); };

// Solo emuladores: tocar Auth y Firestore como administrador ("Bearer owner") para armar cada caso y dejarlo como estaba.
const PROJ = 'demo-armapartido';
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const FS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`;
const setVerified = async (uid, v) => {
  const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJ}/accounts:update`, { method: 'POST', headers: OWNER, body: JSON.stringify({ localId: uid, emailVerified: v }) });
  if (!r.ok) throw new Error(`accounts:update ${r.status}`);
};
const seededPlatformUid = async () => (await (await fetch(`${FS}/demo/meta`, { headers: OWNER })).json())?.fields?.uids?.mapValue?.fields?.plataforma?.stringValue ?? null;
const setSeededPlatformUid = async (v) => {
  const r = await fetch(`${FS}/demo/meta?updateMask.fieldPaths=uids.plataforma`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: { uids: { mapValue: { fields: { plataforma: { stringValue: v } } } } } }) });
  if (!r.ok) throw new Error(`demo/meta ${r.status}`);
};
const setAdminDoc = async (uid, on) => {
  const r = on
    ? await fetch(`${FS}/admins/${uid}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: { uid: { stringValue: uid }, createdAt: { timestampValue: new Date().toISOString() } } }) })
    : await fetch(`${FS}/admins/${uid}`, { method: 'DELETE', headers: OWNER });
  if (!r.ok) throw new Error(`admins ${r.status}`);
};

console.log('— Jugador (jugador@demo, Martín)');
await as('jugador@demo.armapartido.com');
for (const [fn, data] of GESTION) {
  const r = await call(fn, data);
  check(`Jugador → ${fn}: rechazado`, denied(r), r);
}

console.log('— Encargado de mostrador (mostrador@demo, Diego)');
await as('mostrador@demo.armapartido.com');
for (const [fn, data, who] of GESTION) {
  if (who.includes('staff')) continue; // el encargado sí puede (o la regla de negocio lo frena después)
  const r = await call(fn, data);
  check(`Encargado → ${fn}: rechazado`, denied(r), r);
}
{
  const r = await call('huecoVistaPrevia', slot);
  check('Encargado → huecoVistaPrevia: permitido (control)', r === 'funcionó', r);
}

console.log('— Cuenta nueva con el mail de la plataforma SIN confirmar (impostor)');
await signOut(auth);
const impostor = process.env.IMPOSTOR_EMAIL || 'bernardo@awalabs.com';
try { await createUserWithEmailAndPassword(auth, impostor, 'impostor-123456'); }
catch { await signInWithEmailAndPassword(auth, impostor, 'impostor-123456'); }
// Si una corrida anterior quedó a medias con el mail confirmado, lo vuelve a "sin confirmar".
if (auth.currentUser?.emailVerified) { await setVerified(auth.currentUser.uid, false); await signOut(auth); await signInWithEmailAndPassword(auth, impostor, 'impostor-123456'); }
check('Impostor: el mail figura SIN confirmar', auth.currentUser?.emailVerified === false, `emailVerified=${auth.currentUser?.emailVerified}`);
// Solo funciones de plataforma que no cambian datos si se rechazan; marcaPaquete con el mismo paquete si pasara.
for (const [fn, data] of [
  ['marcaRevisar', { clubId: CLUB, aprobar: false, motivo: 'auditoría' }],
  ['marcaPaquete', { clubId: CLUB, paquete: 'basico' }],
  ['agenteRevisar', { clubId: CLUB }],
  ['demoLatido', { clubId: CLUB }],
  ['mailPrueba', { to: 'nadie@example.com' }],
]) {
  const r = await call(fn, data);
  check(`Impostor → ${fn}: rechazado`, denied(r), r);
}

console.log('— Dueño de la plataforma con el mail CONFIRMADO (control positivo)');
{
  const uid = auth.currentUser.uid;
  await setVerified(uid, true);
  try {
    await signOut(auth); await signInWithEmailAndPassword(auth, impostor, 'impostor-123456');
    check('Dueño: el mail figura confirmado', auth.currentUser?.emailVerified === true, `emailVerified=${auth.currentUser?.emailVerified}`);
    const r = await call('demoLatido', { clubId: CLUB });
    check('Dueño con mail confirmado → demoLatido: permitido', r === 'funcionó', r);
  } finally { await setVerified(uid, false); }
}

console.log('— Cuenta "Equipo" sembrada de la demo (control: la plataforma de la demo sigue andando)');
await as('plataforma@demo.armapartido.com');
{
  const r = await call('demoLatido', { clubId: CLUB });
  check('Equipo de la demo → demoLatido: permitido', r === 'funcionó', r);
}

console.log('— La misma cuenta Equipo cuando demo/meta NO la nombra (como una cuenta nueva con ese mail)');
{
  const original = await seededPlatformUid();
  check('demo/meta tiene uids.plataforma = uid de Equipo', original === auth.currentUser?.uid, `${original}`);
  await setSeededPlatformUid('otro-uid-sembrado');
  try {
    await as('plataforma@demo.armapartido.com');
    for (const fn of ['demoLatido', 'agenteRevisar']) {
      const r = await call(fn, { clubId: CLUB });
      check(`Equipo NO sembrado → ${fn}: rechazado`, denied(r), r);
    }
  } finally { if (original) await setSeededPlatformUid(original); }
  check('demo/meta quedó como estaba', (await seededPlatformUid()) === original);
}

console.log('— Administrador autorizado por admins/{uid} (Lucía, jugadora de la demo)');
await as('jugadora@demo.armapartido.com');
{
  const uid = auth.currentUser.uid;
  const sin = await call('demoLatido', { clubId: CLUB });
  check('Sin admins/{uid} → demoLatido: rechazado (cuenta sin permiso)', denied(sin), sin);
  await setAdminDoc(uid, true);
  try {
    const con = await call('demoLatido', { clubId: CLUB });
    check('Con admins/{uid} → demoLatido: permitido', con === 'funcionó', con);
  } finally { await setAdminDoc(uid, false); }
  const despues = await call('demoLatido', { clubId: CLUB });
  check('Al quitar admins/{uid} → vuelve a rechazado', denied(despues), despues);
}

console.log(`\n${ok} OK, ${bad} con falla`);
process.exit(bad ? 1 : 0);
