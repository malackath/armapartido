// Riesgo que SIGUE en la demo publicada (03/12/2026, PR #13): con reglas abiertas ("cualquiera con sesión lee y
// escribe todo", como las que la documentación describe para armapartido-demo) un jugador común puede escribir las
// dos FUENTES DE AUTORIZACIÓN de esPlataforma: admins/{uid} y demo/meta.uids.plataforma.
// Esta prueba NO mira la demo publicada: reproduce esas reglas en el emulador para mostrar el riesgo.
// Cada línea "RIESGO" que pasa = el ataque funciona con esas reglas. Con firestore.rules (accesos.rules-test.mjs,
// F1–F7) y con la propuesta del PR #11 los mismos pasos fallan.
// Correr como accesos.rules-test.mjs (emulators:exec --only firestore).
import { initializeTestEnvironment, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
const ABIERTAS = `rules_version = '2';
service cloud.firestore { match /databases/{database}/documents { match /{document=**} { allow read, write: if request.auth != null; } } }`;
const env = await initializeTestEnvironment({ projectId: 'demo-riesgo', firestore: { host: '127.0.0.1', port: 8085, rules: ABIERTAS } });
await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'demo/meta'), { uids: { plataforma: 'equipo' } }); });
const martin = env.authenticatedContext('martin', { email: 'jugador@demo.armapartido.com', email_verified: false }).firestore();
let n = 0, reproducido = 0;
const t = async (name, p) => { n++; try { await p; reproducido++; console.log('RIESGO', name); } catch (e) { console.log('no   ', name, e.message.split('\n')[0]); } };
await t('R1. Un jugador crea su propio admins/{uid} → el servidor lo toma como plataforma', assertSucceeds(setDoc(doc(martin, 'admins/martin'), { uid: 'martin', createdAt: serverTimestamp() })));
await t('R2. Un jugador cambia demo/meta.uids.plataforma por su uid', assertSucceeds(updateDoc(doc(martin, 'demo/meta'), { 'uids.plataforma': 'martin' })));
console.log(`\n${reproducido} de ${n} pasos del ataque funcionan con reglas abiertas`);
await env.cleanup();
process.exit(0);
