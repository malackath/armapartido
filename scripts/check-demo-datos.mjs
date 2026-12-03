// Después de verify-demo-ia.cjs (03/12/2026): revisa en el emulador que no haya reservas duplicadas ni jugadores en dos
// lugares a la vez en Club Rambla Pádel, y muestra los indicadores en vivo. Solo emuladores (proyecto demo-armapartido).
// Uso: cd functions/test && node ../../scripts/check-demo-datos.mjs
import { createRequire } from 'node:module';
const require = createRequire(new URL('../functions/test/x.mjs', import.meta.url));
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const admin = require('../node_modules/firebase-admin/lib/app/index.js');
const { getFirestore } = require('../node_modules/firebase-admin/lib/firestore/index.js');
if (!admin.getApps().length) admin.initializeApp({ projectId: 'demo-armapartido' });
const db = getFirestore();
const club = db.doc('clubs/rambla_padel');
const vivas = (await club.collection('bookings').get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((b) => !/cancel/.test(b.status || ''));
// Se pisan dos reservas vivas de la misma cancha, o dos reservas de un mismo jugador, si sus horarios se cruzan.
const cruces = (grupos) => {
  const out = [];
  for (const [k, list] of grupos) {
    const l = [...list].sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 1; i < l.length; i++) if (l[i].startMinute < l[i - 1].endMinute) out.push([k, l[i - 1].id, l[i].id]);
  }
  return out;
};
const agrupar = (keyOf) => {
  const m = new Map();
  for (const b of vivas) for (const k of keyOf(b)) m.set(k, [...(m.get(k) || []), b]);
  return m;
};
const dupTurno = cruces(agrupar((b) => [`${b.date} ${b.courtId}`]));
const dupJugador = cruces(agrupar((b) => (b.playerUids || []).map((u) => `${b.date} ${u}`)));
const conJugadores = vivas.filter((b) => (b.playerUids || []).length).length;
const kpis = (await club.collection('kpis').doc('live').get()).data() || {};
const { updatedAt, ...k } = kpis;
console.log(`Reservas vivas: ${vivas.length} (${conJugadores} con jugadores)`);
console.log(`Canchas con reservas que se pisan: ${dupTurno.length}${dupTurno.length ? ' → ' + JSON.stringify(dupTurno.slice(0, 5)) : ''}`);
console.log(`Jugadores en dos reservas que se pisan: ${dupJugador.length}${dupJugador.length ? ' → ' + JSON.stringify(dupJugador.slice(0, 5)) : ''}`);
console.log(`Indicadores (kpis/live): ${JSON.stringify(k)}`);
process.exit(dupTurno.length || dupJugador.length ? 1 : 0);
