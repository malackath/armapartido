// Escenario base de Rambla a distintas horas (04/12/2026, ensayos de Ber): con la hora inyectada, ¿Martín (la
// cuenta "Vos", 5ta) entra en la 1ra tanda de la Cancha 3? Carga el escenario real y corre el agente real.
// Uso: dentro de emulators:exec (auth, firestore, functions) con la demo sembrada: node functions/test/escenario-hora.emulator.mjs [--diagnostico]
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
const diagnostico = process.argv.includes('--diagnostico');

const you = (await db.doc('demo/meta').get()).get('uids').jugador;
// Viernes (como el 04/12), lunes y sábado; horario de presentación de 8 a 20.
const DIAS = ['2026-12-11', '2026-12-14', '2026-12-12'];
const HORAS = ['08:01', '09:00', '10:30', '12:00', '14:00', '16:30', '18:00', '20:00'];
// ¿Se completa con la 1ra tanda? Las respuestas de los virtuales dependen del id de la búsqueda (al azar en cada
// corrida), así que se estima con 2000 ids distintos: hacen falta 3 virtuales que acepten, además de Martín.
const VIRT = new Map(H.buildVirtualPlayers(42).map((v) => [v.uid, v]));
const MIN_COMPLETA = 0.85; // el resto es el azar propio de la simulación (DEMO_PLAN §4); si no alcanza, completa la 2da tanda
function chanceCompleta(chosen, startMinute) {
  const vs = chosen.filter((u) => VIRT.has(u));
  let ok = 0;
  for (let k = 0; k < 2000; k++) {
    const sid = `fs_${k}_prueba`;
    if (vs.filter((u) => H.virtualAnswer(VIRT.get(u), `${sid}_${u}`, startMinute, H.DEFAULT_VIRTUAL).kind === 'accept').length >= 3) ok++;
  }
  return ok / 2000;
}
const results = [];
for (const dia of DIAS) for (const hora of HORAS) {
  const nowDate = new Date(`${dia}T${hora}:00-03:00`);
  const r = await H.loadScenario({ clubId: 'rambla_padel', scenario: 'base', seed: 42, nowDate });
  const t = r.target;
  const decs = (await db.collection('clubs/rambla_padel/agentDecisions').get()).docs.map((d) => d.data())
    .filter((d) => d.slot?.courtId === t.courtId && d.slot?.date === t.date && d.slot?.startMinute === t.startMinute && d.searchId);
  const d = decs[0];
  const rank = d ? d.candidates.findIndex((c) => c.uid === you) + 1 : 0;
  const enTanda = !!d && (d.chosenUids ?? []).includes(you);
  const completa = d ? chanceCompleta(d.chosenUids ?? [], t.startMinute) : 0;
  const mudos = (d?.chosenUids ?? []).filter((u) => VIRT.get(u)?.silent).length;
  const linea = `${dia} ${hora} → turno ${t.date} ${String(Math.floor(t.startMinute / 60)).padStart(2, '0')}:${String(t.startMinute % 60).padStart(2, '0')} · ventana ${d?.window?.minCategory}–${d?.window?.maxCategory} (${d?.window?.modality}) · Martín puesto ${rank || '-'} de ${d?.candidates?.length ?? 0} · 1ra tanda ${d?.chosenUids?.length ?? 0} · ${enTanda ? 'INVITADO' : 'NO invitado'} · no contestan nunca ${mudos} · se completa con la 1ra tanda ${Math.round(completa * 100)} %`;
  results.push({ ok: enTanda && completa >= MIN_COMPLETA, linea });
}
for (const r of results) console.log(`${r.ok ? 'OK   ' : 'FALLA'} ${r.linea}`);
const fallas = results.filter((r) => !r.ok).length;
console.log(`\nEscenario por hora: ${results.length - fallas} OK, ${fallas} fallas`);
process.exit(diagnostico ? 0 : fallas ? 1 : 0);
