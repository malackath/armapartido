/**
 * Borra los datos del club de demo y los vuelve a cargar con `buildDemoWorld`.
 * Solo en Node (scripts/seed-demo.ts). En la app, el reinicio lo hace el servidor (T-15b, functions/src/muestra.ts).
 * Las cuentas de entrada no se tocan: sus uids se leen de demo/meta.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { buildDemoWorld, DEMO_CLUB_ID, DEMO_CLUB_SUBCOLLECTIONS, type DemoUids } from './demoWorld';
import { DEMO_CLUB_2_ID } from './demoInvitados';

export const DEMO_META_PATH = ['demo', 'meta'] as const;

export async function readDemoUids(db: Firestore): Promise<DemoUids | null> {
  const snap = await getDoc(doc(db, ...DEMO_META_PATH));
  if (!snap.exists()) return null;
  return (snap.data().uids as DemoUids) ?? null;
}

async function listPaths(db: Firestore, path: string[]) {
  const snap = await getDocs(collection(db, path[0], ...path.slice(1)));
  return snap.docs.map((d) => d.ref.path);
}

/**
 * Vuelve a cargar el club de demo. Primero escribe el mundo nuevo encima (los ids son fijos) y
 * después borra lo que sobra, así quien está mirando nunca ve el club vacío.
 */
export async function resetDemoWorld(db: Firestore, uids: DemoUids, onProgress?: (msg: string) => void) {
  const existing: string[] = [];
  // Los dos clubes de la demo: Los Jacarandás y el segundo club del modo invitados (Club del Parque).
  for (const clubId of [DEMO_CLUB_ID, DEMO_CLUB_2_ID])
    for (const sub of DEMO_CLUB_SUBCOLLECTIONS) existing.push(...(await listPaths(db, ['clubs', clubId, sub])));
  for (const uid of Object.values(uids)) existing.push(...(await listPaths(db, ['users', uid, 'matchResults'])));

  const docs = buildDemoWorld(uids);
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => {
      const parts = d.path.split('/');
      batch.set(doc(db, parts[0], ...parts.slice(1)), { createdAt: serverTimestamp(), ...d.data, updatedAt: serverTimestamp() });
    });
    await batch.commit();
  }
  onProgress?.(`Cargados ${docs.length} documentos`);

  const keep = new Set(docs.map((d) => d.path));
  const stale = existing.filter((p) => !keep.has(p));
  for (let i = 0; i < stale.length; i += 400) {
    const batch = writeBatch(db);
    stale.slice(i, i + 400).forEach((p) => {
      const parts = p.split('/');
      batch.delete(doc(db, parts[0], ...parts.slice(1)));
    });
    await batch.commit();
  }
  onProgress?.(`Borrados ${stale.length} documentos viejos`);
  await writeBatchMeta(db, uids);
  return { deleted: stale.length, written: docs.length };
}

// refreshDemoIfStale (rearmar desde el celular al entrar) se pasó al servidor el 04/12/2026 (T-15b):
// functions/src/muestra.ts, callable demoReiniciarMuestra y el reloj. resetDemoWorld queda solo para
// scripts/seed-demo.ts en Node (emuladores, o con SEMBRAR_CON_ADMIN=1 sin pasar por las reglas).

async function writeBatchMeta(db: Firestore, uids: DemoUids) {
  const batch = writeBatch(db);
  batch.set(doc(db, ...DEMO_META_PATH), { uids, clubId: DEMO_CLUB_ID, resetAt: serverTimestamp() });
  await batch.commit();
}
