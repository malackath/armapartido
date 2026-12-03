/**
 * Reglas de la demo Rambla (T-15, 03/12/2026): qué puede leer y escribir cada rol.
 *
 * Carga en emuladores el mundo REAL de la demo (Los Jacarandás + Club del Parque con buildDemoWorld y el
 * Club Rambla Pádel con buildRamblaWorld) en dos proyectos locales:
 *   - demo-armapartido      → reglas PROPUESTAS (docs/reglas-demo-rambla/firestore.demo.rules)
 *   - demo-armapartido-hoy  → reglas que HOY tiene la demo publicada (copia en docs/reglas-demo-rambla/firestore.demo.HOY.rules)
 * y corre la misma lista de casos contra los dos. Falla (sale con 1) si la propuesta no da lo esperado.
 * También prueba storage.rules (fotos de perfil y marca del club).
 *
 * Correr (puertos propios, no chocan con otros emuladores): bash scripts/reglas/demo-rambla.sh
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { buildDemoWorld, type DemoUids } from '../../src/demo/demoWorld';
import { buildRamblaWorld } from '../../src/demo/escenarios/rambla';

const FS_PORT = Number(process.env.FS_PORT ?? 8181);
const ST_PORT = Number(process.env.ST_PORT ?? 9198);
const PROPUESTA = readFileSync('docs/reglas-demo-rambla/firestore.demo.rules', 'utf8');
const HOY = readFileSync('docs/reglas-demo-rambla/firestore.demo.HOY.rules', 'utf8');
const STORAGE = readFileSync('docs/reglas-demo-rambla/storage.demo.rules', 'utf8');
const SALIDA = process.argv[2];

const R = 'rambla_padel';
const J = 'los_jacarandas';
const P = 'club_del_parque';
const uids: DemoUids = {
  plataforma: 'u_plataforma', dueno: 'u_dueno', mostrador: 'u_mostrador', cantina: 'u_cantina', jugador: 'u_jugador', jugadora: 'u_jugadora',
} as DemoUids;
const ts = new Date('2026-12-01T12:00:00Z');

const world = [
  ...buildDemoWorld(uids),
  ...buildRamblaWorld({ humans: { dueno: uids.dueno, mostrador: uids.mostrador, jugador: uids.jugador }, scenario: 'base', seed: 1, now: new Date() }).docs,
];
const find = (re: RegExp, f: (d: Record<string, unknown>) => boolean = () => true) => {
  const d = world.find((x) => re.test(x.path) && f(x.data));
  if (!d) throw new Error('No encuentro en el mundo de demo: ' + re);
  return d;
};

// Documentos de referencia (salen del mundo real, así los casos usan la forma de datos de verdad)
const rBooking = find(/^clubs\/rambla_padel\/bookings\//, (d) => d.status === 'confirmed');
const jBooking = find(/^clubs\/los_jacarandas\/bookings\//, (d) => d.status === 'confirmed' && (d.playerUids as string[]).includes(uids.jugador));
const jRequest = find(/^clubs\/los_jacarandas\/matchRequests\//);
const jCourt = find(/^clubs\/los_jacarandas\/courts\//);
const pCourt = find(/^clubs\/club_del_parque\/courts\//);
const jProduct = find(/^clubs\/los_jacarandas\/products\//);
const jMember = find(/^clubs\/los_jacarandas\/memberships\//, (d) => d.role === 'player');

// Cuentas: las 6 de la demo no confirman el mail (como en armapartido-demo); las nuevas, sí o no.
const cuentas: Record<string, { uid: string; token?: Record<string, unknown> }> = {
  'Sin sesión': { uid: '' },
  'Cuenta nueva sin confirmar': { uid: 'u_nuevo_sin', token: { email: 'alguien@gmail.com', email_verified: false } },
  'Cuenta nueva confirmada': { uid: 'u_nuevo', token: { email: 'otro@gmail.com', email_verified: true } },
  'Jugador (Martín)': { uid: uids.jugador, token: { email: 'jugador@demo.armapartido.com', email_verified: false } },
  'Encargado (Diego)': { uid: uids.mostrador, token: { email: 'mostrador@demo.armapartido.com', email_verified: false } },
  'Cantina (Romina)': { uid: uids.cantina, token: { email: 'cantina@demo.armapartido.com', email_verified: false } },
  'Dueña (Sofía)': { uid: uids.dueno, token: { email: 'dueno@demo.armapartido.com', email_verified: false } },
  'Plataforma (Equipo)': { uid: uids.plataforma, token: { email: 'plataforma@demo.armapartido.com', email_verified: false } },
  // Otra cuenta con el mail de Equipo y un uid que demo/meta no nombra (= cuenta nueva con ese mail; T-D17, PR #13).
  'Mail de Equipo, otro uid': { uid: 'u_equipo_falso', token: { email: 'plataforma@demo.armapartido.com', email_verified: false } },
};

type Caso = { rol: keyof typeof cuentas; zona: string; que: string; esperado: boolean; run: (db: Firestore) => Promise<unknown> };
const sí = true;
const no = false;
const upd = (extra: Record<string, unknown>) => ({ ...extra, updatedAt: serverTimestamp() });
const newBooking = (clubId: string, id: string, by: string, type = 'direct') => ({
  ...(clubId === R ? rBooking.data : jBooking.data), id, clubId, createdByUid: by, playerUids: [by], type, status: 'confirmed',
  startMinute: 1350, endMinute: 1440, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
const newRequest = (clubId: string, id: string, by: string) => ({
  ...jRequest.data, id, clubId, clubIds: [clubId], creatorUid: by, partnerUid: '', partnerName: '', partnerAccepted: false,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
const membership = (clubId: string, uid: string, role = 'player') => ({
  uid, clubId, displayName: 'Persona nueva', role, category: 5, gender: 'masculino', preferredModality: 'mixto', weeklyAvailability: [],
  noShowCount: 0, blocked: false, isDiscoverable: true, categoryReview: 'pendiente', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
const profile = (uid: string) => ({
  uid, displayName: 'Persona nueva', category: 5, gender: 'masculino', preferredModality: 'mixto', weeklyAvailability: [], activeClubIds: [],
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
const cantinaPayment = (clubId: string, id: string, by: string) => ({
  id, clubId, uid: by, clubOwnerUid: uids.dueno, payerName: 'Venta', referenceId: 'v', kind: 'cantina', rubro: 'cantina', amount: 90, method: 'efectivo', status: 'completed',
  createdAt: serverTimestamp(),
});

const casos: Caso[] = [
  // --- Sin sesión ---
  { rol: 'Sin sesión', zona: 'Rambla', que: 'Leer el club', esperado: no, run: (db) => getDoc(doc(db, `clubs/${R}`)) },
  { rol: 'Sin sesión', zona: 'Jacarandás', que: 'Leer las reservas', esperado: no, run: (db) => getDocs(query(collection(db, `clubs/${J}/bookings`), where('clubId', '==', J), limit(5))) },
  { rol: 'Sin sesión', zona: 'Jacarandás', que: 'Borrar una cancha', esperado: no, run: (db) => deleteDoc(doc(db, jCourt.path)) },

  // --- Cuenta nueva (cualquiera que se registre) ---
  { rol: 'Cuenta nueva sin confirmar', zona: 'Su cuenta', que: 'Crear su perfil', esperado: sí, run: (db) => setDoc(doc(db, 'users/u_nuevo_sin'), profile('u_nuevo_sin')) },
  { rol: 'Cuenta nueva sin confirmar', zona: 'Rambla', que: 'Sumarse como jugador (sin mail confirmado)', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/memberships/u_nuevo_sin`), membership(R, 'u_nuevo_sin')) },
  { rol: 'Cuenta nueva confirmada', zona: 'Rambla', que: 'Leer el club y sus reservas', esperado: sí, run: (db) => getDocs(query(collection(db, `clubs/${R}/bookings`), where('clubId', '==', R), limit(5))) },
  { rol: 'Cuenta nueva confirmada', zona: 'Rambla', que: 'Sumarse como jugador', esperado: sí, run: (db) => setDoc(doc(db, `clubs/${R}/memberships/u_nuevo`), membership(R, 'u_nuevo')) },
  { rol: 'Cuenta nueva confirmada', zona: 'Rambla', que: 'Sumarse como administrador', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/memberships/u_nuevo`), membership(R, 'u_nuevo', 'admin')) },
  { rol: 'Cuenta nueva confirmada', zona: 'Jacarandás', que: 'Sumarse como jugador', esperado: no, run: (db) => setDoc(doc(db, `clubs/${J}/memberships/u_nuevo`), membership(J, 'u_nuevo')) },
  { rol: 'Cuenta nueva confirmada', zona: 'Otra persona', que: 'Leer el perfil de Martín', esperado: no, run: (db) => getDoc(doc(db, `users/${uids.jugador}`)) },
  { rol: 'Cuenta nueva confirmada', zona: 'Plataforma', que: 'Darse permisos de plataforma (admins)', esperado: no, run: (db) => setDoc(doc(db, 'admins/u_nuevo'), { uid: 'u_nuevo', createdAt: serverTimestamp() }) },

  // --- Jugador ---
  { rol: 'Jugador (Martín)', zona: 'Su cuenta', que: 'Leer y cambiar su nombre', esperado: sí, run: (db) => updateDoc(doc(db, `users/${uids.jugador}`), upd({ displayName: 'Martín S.' })) },
  { rol: 'Jugador (Martín)', zona: 'Rambla', que: 'Ver las reservas del club', esperado: sí, run: (db) => getDocs(query(collection(db, `clubs/${R}/bookings`), where('clubId', '==', R), limit(5))) },
  { rol: 'Jugador (Martín)', zona: 'Rambla', que: 'Pedir partido (pedido propio)', esperado: sí, run: (db) => setDoc(doc(db, `clubs/${R}/matchRequests/t_req_martin`), newRequest(R, 't_req_martin', uids.jugador)) },
  { rol: 'Jugador (Martín)', zona: 'Rambla', que: 'Reservar directo sin pasar por el servidor', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/bookings/t_bk_martin`), newBooking(R, 't_bk_martin', uids.jugador)) },
  { rol: 'Jugador (Martín)', zona: 'Rambla', que: 'Ver Decisiones de la IA', esperado: no, run: (db) => getDocs(collection(db, `clubs/${R}/agentDecisions`)) },
  { rol: 'Jugador (Martín)', zona: 'Rambla', que: 'Escribir una invitación de Falta uno', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/fillInvites/t_inv`), { uid: uids.jugador, clubId: R, status: 'accepted' }) },
  { rol: 'Jugador (Martín)', zona: 'Rambla', que: 'Pagar su parte del partido (Mercado Pago de prueba)', esperado: sí, run: (db) => setDoc(doc(db, `clubs/${R}/payments/t_mp`), { ...cantinaPayment(R, 't_mp', uids.jugador), kind: 'match_share', rubro: 'cancha', method: 'mercadopago', payerName: 'Martín', referenceId: 'm1' }) },
  { rol: 'Jugador (Martín)', zona: 'Rambla', que: 'Anotarse un turno entero como pagado en efectivo', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/payments/t_fake`), { ...cantinaPayment(R, 't_fake', uids.jugador), kind: 'booking_full', rubro: 'cancha', payerName: 'Martín', referenceId: 'b1' }) },
  { rol: 'Jugador (Martín)', zona: 'Jacarandás', que: 'Ver sus reservas', esperado: sí, run: (db) => getDoc(doc(db, jBooking.path)) },
  { rol: 'Jugador (Martín)', zona: 'Jacarandás', que: 'Cancelar su reserva', esperado: no, run: (db) => updateDoc(doc(db, jBooking.path), upd({ status: 'cancelled' })) },
  { rol: 'Jugador (Martín)', zona: 'Jacarandás', que: 'Pedir partido', esperado: no, run: (db) => setDoc(doc(db, `clubs/${J}/matchRequests/t_req_j`), newRequest(J, 't_req_j', uids.jugador)) },

  // --- Encargado de mostrador ---
  { rol: 'Encargado (Diego)', zona: 'Rambla', que: 'Cargar una reserva del mostrador', esperado: sí, run: (db) => setDoc(doc(db, `clubs/${R}/bookings/t_bk_diego`), newBooking(R, 't_bk_diego', uids.mostrador)) },
  { rol: 'Encargado (Diego)', zona: 'Rambla', que: 'Marcar una reserva como pagada', esperado: sí, run: (db) => updateDoc(doc(db, rBooking.path), upd({ paymentStatus: 'paid', paidAmount: 1800 })) },
  { rol: 'Encargado (Diego)', zona: 'Rambla', que: 'Ver el centro de control (indicadores)', esperado: sí, run: (db) => getDocs(collection(db, `clubs/${R}/kpis`)) },
  { rol: 'Encargado (Diego)', zona: 'Rambla', que: 'Cambiar precios del club', esperado: no, run: (db) => updateDoc(doc(db, `clubs/${R}`), upd({ basePrice: 10 })) },
  { rol: 'Encargado (Diego)', zona: 'Rambla', que: 'Inventar indicadores', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/kpis/t`), { recovered: 999999 }) },
  { rol: 'Encargado (Diego)', zona: 'Jacarandás', que: 'Cargar una reserva', esperado: no, run: (db) => setDoc(doc(db, `clubs/${J}/bookings/t_bk_j`), newBooking(J, 't_bk_j', uids.mostrador)) },

  // --- Cantina ---
  { rol: 'Cantina (Romina)', zona: 'Jacarandás', que: 'Ver los productos', esperado: sí, run: (db) => getDoc(doc(db, jProduct.path)) },
  { rol: 'Cantina (Romina)', zona: 'Jacarandás', que: 'Cobrar una venta de cantina', esperado: no, run: (db) => setDoc(doc(db, `clubs/${J}/payments/t_pay`), cantinaPayment(J, 't_pay', uids.cantina)) },
  { rol: 'Cantina (Romina)', zona: 'Jacarandás', que: 'Descontar stock', esperado: no, run: (db) => updateDoc(doc(db, jProduct.path), upd({ stock: 0 })) },
  { rol: 'Cantina (Romina)', zona: 'Rambla', que: 'Cobrar (no es del club Rambla)', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/payments/t_pay`), cantinaPayment(R, 't_pay', uids.cantina)) },

  // --- Dueña ---
  { rol: 'Dueña (Sofía)', zona: 'Rambla', que: 'Cambiar el precio base', esperado: sí, run: (db) => updateDoc(doc(db, `clubs/${R}`), upd({ basePrice: 1900 })) },
  { rol: 'Dueña (Sofía)', zona: 'Rambla', que: 'Apagar una cancha', esperado: sí, run: (db) => updateDoc(doc(db, `clubs/${R}/courts/cancha_4`), upd({ active: false })) },
  { rol: 'Dueña (Sofía)', zona: 'Rambla', que: 'Ver Decisiones de la IA', esperado: sí, run: (db) => getDocs(collection(db, `clubs/${R}/agentDecisions`)) },
  { rol: 'Dueña (Sofía)', zona: 'Rambla', que: 'Sacarle la marca de demo (isDemo)', esperado: no, run: (db) => updateDoc(doc(db, `clubs/${R}`), upd({ isDemo: false })) },
  { rol: 'Dueña (Sofía)', zona: 'Rambla', que: 'Escribir Decisiones de la IA', esperado: no, run: (db) => setDoc(doc(db, `clubs/${R}/agentDecisions/t`), { text: 'inventada' }) },
  { rol: 'Dueña (Sofía)', zona: 'Jacarandás', que: 'Ver el club', esperado: sí, run: (db) => getDoc(doc(db, `clubs/${J}`)) },
  { rol: 'Dueña (Sofía)', zona: 'Jacarandás', que: 'Cambiar el precio base', esperado: no, run: (db) => updateDoc(doc(db, `clubs/${J}`), upd({ basePrice: 1 })) },
  { rol: 'Dueña (Sofía)', zona: 'Jacarandás', que: 'Bloquear a un jugador', esperado: no, run: (db) => updateDoc(doc(db, jMember.path), upd({ blocked: true })) },
  { rol: 'Dueña (Sofía)', zona: 'Jacarandás', que: 'Activarle la marca de demo (isDemo) para que el agente lo use', esperado: no, run: (db) => updateDoc(doc(db, `clubs/${J}`), upd({ isDemo: true })) },
  { rol: 'Dueña (Sofía)', zona: 'Club del Parque', que: 'Apagar una cancha', esperado: no, run: (db) => updateDoc(doc(db, pCourt.path), upd({ active: false })) },

  // --- Plataforma (cuenta Equipo de la demo, clave pública) ---
  { rol: 'Plataforma (Equipo)', zona: 'Todos', que: 'Listar los clubes', esperado: sí, run: (db) => getDocs(query(collection(db, 'clubs'), where('active', '==', true))) },
  { rol: 'Plataforma (Equipo)', zona: 'Rambla', que: 'Cambiar el precio base', esperado: no, run: (db) => updateDoc(doc(db, `clubs/${R}`), upd({ basePrice: 1 })) },
  { rol: 'Plataforma (Equipo)', zona: 'Jacarandás', que: 'Cambiar el precio base', esperado: no, run: (db) => updateDoc(doc(db, `clubs/${J}`), upd({ basePrice: 1 })) },
  { rol: 'Plataforma (Equipo)', zona: 'Otra persona', que: 'Leer el perfil de Martín', esperado: no, run: (db) => getDoc(doc(db, `users/${uids.jugador}`)) },

  // --- Fuentes de autorización de esPlataforma: admins/{uid} y demo/meta (PR #13, T-D17) ---
  { rol: 'Plataforma (Equipo)', zona: 'Plataforma', que: 'Listar datos privados de un jugador (solo lectura de plataforma, uid sembrado)', esperado: sí, run: (db) => getDocs(collection(db, `users/${uids.jugador}/private`)) },
  { rol: 'Mail de Equipo, otro uid', zona: 'Plataforma', que: 'Listar datos privados de un jugador (mismo mail, uid no sembrado)', esperado: no, run: (db) => getDocs(collection(db, `users/${uids.jugador}/private`)) },
  { rol: 'Jugador (Martín)', zona: 'Plataforma', que: 'Leer demo/meta (la app la usa para la cuenta Equipo)', esperado: sí, run: (db) => getDoc(doc(db, 'demo/meta')) },
  { rol: 'Jugador (Martín)', zona: 'Plataforma', que: 'Crearse su marcador admins/{uid}', esperado: no, run: (db) => setDoc(doc(db, `admins/${uids.jugador}`), { uid: uids.jugador, createdAt: serverTimestamp() }) },
  { rol: 'Jugador (Martín)', zona: 'Plataforma', que: 'Poner su uid en demo/meta.uids.plataforma', esperado: no, run: (db) => updateDoc(doc(db, 'demo/meta'), { 'uids.plataforma': uids.jugador }) },
  { rol: 'Mail de Equipo, otro uid', zona: 'Plataforma', que: 'Poner su uid en demo/meta.uids.plataforma', esperado: no, run: (db) => updateDoc(doc(db, 'demo/meta'), { 'uids.plataforma': 'u_equipo_falso' }) },
  { rol: 'Plataforma (Equipo)', zona: 'Plataforma', que: 'Escribir demo/meta (la escribe solo la carga o el servidor)', esperado: no, run: (db) => updateDoc(doc(db, 'demo/meta'), { refreshingAt: serverTimestamp() }) },
  { rol: 'Plataforma (Equipo)', zona: 'Plataforma', que: 'Crearse un marcador admins/{uid} (su clave es pública)', esperado: no, run: (db) => setDoc(doc(db, `admins/${uids.plataforma}`), { uid: uids.plataforma, createdAt: serverTimestamp() }) },

  // --- Destructivos al final (en "hoy" cambian los datos) ---
  { rol: 'Jugador (Martín)', zona: 'Jacarandás', que: 'Borrar una cancha', esperado: no, run: (db) => deleteDoc(doc(db, jCourt.path)) },
  { rol: 'Cuenta nueva sin confirmar', zona: 'Jacarandás', que: 'Borrar el club entero', esperado: no, run: (db) => deleteDoc(doc(db, `clubs/${J}`)) },
  { rol: 'Cuenta nueva sin confirmar', zona: 'Club del Parque', que: 'Borrar el club entero', esperado: no, run: (db) => deleteDoc(doc(db, `clubs/${P}`)) },
];

async function seed(env: RulesTestEnvironment) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    for (let i = 0; i < world.length; i += 450) {
      const b = writeBatch(db);
      for (const d of world.slice(i, i + 450)) b.set(doc(db, d.path), { createdAt: ts, ...d.data, updatedAt: ts });
      await b.commit();
    }
    // El Club Rambla y los de muestra con sus campos de club (createdAt/updatedAt como en la demo).
    // demo/meta como la deja scripts/seed-demo.ts (fuente de autorización de la cuenta Equipo).
    await setDoc(doc(db, 'demo/meta'), { uids, resetAt: ts });
  });
}

const dbFor = (env: RulesTestEnvironment, rol: string) => {
  const c = cuentas[rol];
  return (c.uid ? env.authenticatedContext(c.uid, c.token) : env.unauthenticatedContext()).firestore() as unknown as Firestore;
};

const motivos: Record<number, string> = {};
async function correr(env: RulesTestEnvironment) {
  const out: (boolean | string)[] = [];
  for (const c of casos) {
    try {
      await c.run(dbFor(env, c.rol));
      out.push(true);
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (env === envProp) motivos[out.length] = String((e as Error).message ?? e).replace(/\s+/g, ' ').slice(0, 400);
      out.push(code === 'permission-denied' || /PERMISSION_DENIED/.test(String(e)) ? false : `error: ${String(e).slice(0, 120)}`);
    }
  }
  return out;
}

const envProp = await initializeTestEnvironment({
  projectId: 'demo-armapartido',
  firestore: { host: '127.0.0.1', port: FS_PORT, rules: PROPUESTA },
  storage: { host: '127.0.0.1', port: ST_PORT, rules: STORAGE },
});
const envHoy = await initializeTestEnvironment({ projectId: 'demo-armapartido-hoy', firestore: { host: '127.0.0.1', port: FS_PORT, rules: HOY } });
await envProp.clearFirestore();
await envHoy.clearFirestore();
console.log(`Mundo de demo: ${world.length} documentos (Los Jacarandás, Club del Parque y Club Rambla Pádel)`);
await seed(envProp);
await seed(envHoy);

const prop = await correr(envProp);
const hoy = await correr(envHoy);

const fmt = (v: boolean | string) => (v === true ? 'SÍ' : v === false ? 'no' : v);
let bad = 0;
const filas: string[] = [];
console.log('\nFIRESTORE · rol · club · acción → hoy | propuesta (esperado)');
casos.forEach((c, i) => {
  const ok = prop[i] === c.esperado;
  if (!ok) bad++;
  const line = `${ok ? 'OK ' : 'MAL'} ${String(i + 1).padStart(2)}. ${c.rol} · ${c.zona} · ${c.que} → hoy ${fmt(hoy[i])} | propuesta ${fmt(prop[i])}${ok ? '' : ` (esperado ${fmt(c.esperado)})`}`;
  console.log(line);
  if (!ok && motivos[i]) console.log('      motivo:', motivos[i]);
  filas.push(`| ${i + 1} | ${c.rol} | ${c.zona} | ${c.que} | ${fmt(hoy[i])} | ${fmt(prop[i])} | ${ok ? 'OK' : 'MAL'} |`);
});

// ---------------- Storage ----------------
const webp = (n: number) => new Uint8Array(n);
type CasoSt = { rol: string; que: string; esperado: boolean; run: (st: any) => Promise<unknown> };
await envProp.withSecurityRulesDisabled(async (ctx) => {
  await ctx.storage().ref(`clubs/${J}/marca/logo.png`).put(webp(10), { contentType: 'image/png' });
  await ctx.storage().ref(`avatars/${uids.jugador}.webp`).put(webp(10), { contentType: 'image/webp' });
});
const stFor = (rol: string) => {
  const c = cuentas[rol];
  return c.uid ? envProp.authenticatedContext(c.uid, c.token).storage() : envProp.unauthenticatedContext().storage();
};
const casosSt: CasoSt[] = [
  { rol: 'Sin sesión', que: 'Ver el logo de Los Jacarandás (sale en la entrada)', esperado: sí, run: (st) => st.ref(`clubs/${J}/marca/logo.png`).getMetadata() },
  { rol: 'Sin sesión', que: 'Ver la foto de perfil de Martín', esperado: no, run: (st) => st.ref(`avatars/${uids.jugador}.webp`).getMetadata() },
  { rol: 'Jugador (Martín)', que: 'Subir su foto (webp chica)', esperado: sí, run: (st) => st.ref(`avatars/${uids.jugador}.webp`).put(webp(1000), { contentType: 'image/webp' }) },
  { rol: 'Jugador (Martín)', que: 'Subir una foto de más de 300 KB', esperado: no, run: (st) => st.ref(`avatars/${uids.jugador}.webp`).put(webp(400 * 1024), { contentType: 'image/webp' }) },
  { rol: 'Jugador (Martín)', que: 'Cambiar la foto de otro', esperado: no, run: (st) => st.ref(`avatars/${uids.jugadora}.webp`).put(webp(1000), { contentType: 'image/webp' }) },
  { rol: 'Cuenta nueva confirmada', que: 'Subir cualquier archivo fuera de avatars', esperado: no, run: (st) => st.ref('otros/virus.exe').put(webp(10), { contentType: 'application/octet-stream' }) },
  { rol: 'Dueña (Sofía)', que: 'Cambiar el logo de Los Jacarandás directo', esperado: no, run: (st) => st.ref(`clubs/${J}/marca/logo.png`).put(webp(10), { contentType: 'image/png' }) },
  { rol: 'Dueña (Sofía)', que: 'Subir el logo de Rambla directo (va por el servidor)', esperado: no, run: (st) => st.ref(`clubs/${R}/marca/logo.png`).put(webp(10), { contentType: 'image/png' }) },
  { rol: 'Plataforma (Equipo)', que: 'Borrar el logo de Los Jacarandás', esperado: no, run: (st) => st.ref(`clubs/${J}/marca/logo.png`).delete() },
];
console.log('\nSTORAGE · rol · acción → propuesta (esperado)');
const filasSt: string[] = [];
for (const [i, c] of casosSt.entries()) {
  let v: boolean | string;
  try {
    await c.run(stFor(c.rol));
    v = true;
  } catch (e) {
    v = /unauthorized|permission|403/i.test(String((e as { code?: string }).code ?? e)) ? false : `error: ${String(e).slice(0, 120)}`;
  }
  const ok = v === c.esperado;
  if (!ok) bad++;
  console.log(`${ok ? 'OK ' : 'MAL'} S${i + 1}. ${c.rol} · ${c.que} → ${fmt(v)}${ok ? '' : ` (esperado ${fmt(c.esperado)})`}`);
  filasSt.push(`| S${i + 1} | ${c.rol} | ${c.que} | ${fmt(v)} | ${ok ? 'OK' : 'MAL'} |`);
}

const total = casos.length + casosSt.length;
const abiertosHoy = casos.filter((c, i) => c.esperado === false && hoy[i] === true).length;
console.log(`\nPropuesta: ${total - bad} de ${total} bien. Hoy en la demo publicada: ${abiertosHoy} de ${casos.filter((c) => !c.esperado).length} cosas que deberían estar prohibidas están PERMITIDAS.`);
if (SALIDA) {
  writeFileSync(SALIDA, [
    '| # | Rol | Club | Acción | Hoy | Propuesta | |', '|---|---|---|---|---|---|---|', ...filas, '',
    '| # | Rol | Acción (Storage) | Propuesta | |', '|---|---|---|---|---|', ...filasSt, '',
  ].join('\n'));
}
await envProp.cleanup();
await envHoy.cleanup();
process.exit(bad ? 1 : 0);
