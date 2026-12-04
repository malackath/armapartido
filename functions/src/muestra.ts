/**
 * T-15b (04/12/2026): el reinicio de los clubes de MUESTRA de la demo (Los Jacarandás y Club del Parque) pasa al
 * servidor. Antes lo hacía el celular (`src/demo/resetDemo.ts`: botón "Reiniciar demo" y `refreshDemoIfStale` al
 * entrar), escribiendo el club, los perfiles de los jugadores ficticios y `demo/meta`. Con las reglas cerradas de la
 * demo (PR #11) eso ya no se puede desde el celular, y así tiene que ser: `demo/meta` es una fuente de autorización
 * (uid de la cuenta Equipo, T-D17).
 *
 * Mismo mundo que antes (`buildDemoWorld`, armado alrededor de la hora de Montevideo), escrito con el Admin SDK:
 * primero escribe y después borra lo que sobra, así quien mira nunca ve el club vacío.
 *
 * Solo toca: clubs/los_jacarandas/*, clubs/club_del_parque/* (las subcolecciones de DEMO_CLUB_SUBCOLLECTIONS), los
 * documentos que arma buildDemoWorld (perfiles de jugadores ficticios, etc.), users/{cuenta de entrada}/matchResults y
 * demo/meta (solo resetAt y el candado; los uids sembrados no cambian). Nunca toca Rambla ni otros clubes.
 */
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { buildDemoWorld, DEMO_CLUB_ID, DEMO_CLUB_SUBCOLLECTIONS, type DemoUids } from '../../src/demo/demoWorld';
import { DEMO_CLUB_2_ID } from '../../src/demo/demoInvitados';
import { montevideoNow } from '../../src/demo/demoHoy';
import { db } from './admin';
import { demoEnvOn } from './demo';
import { esPlataforma } from './marca';

/** Los únicos clubes que este reinicio puede escribir. */
export const CLUBES_DE_MUESTRA = [DEMO_CLUB_ID, DEMO_CLUB_2_ID] as const;
/** Horas que la muestra se considera "en hora" (igual que antes en el celular). */
export const HORAS_EN_HORA = 2;
/** Candado: si otro reinicio empezó hace menos de esto, no se arranca otro. */
export const CANDADO_MS = 3 * 60 * 1000;

const META = 'demo/meta';

/** Entorno autorizado: DEMO_ENV=1 y el proyecto de la demo o los emuladores. Nunca en un proyecto de clubes reales. */
export function entornoDeMuestra(): boolean {
  const proyectoDemo = process.env.GCLOUD_PROJECT === 'armapartido-demo' || process.env.FUNCTIONS_EMULATOR === 'true' || !!process.env.FIRESTORE_EMULATOR_HOST;
  return demoEnvOn() && proyectoDemo;
}

/** ¿Hay que rearmar? Más de 2 h desde el último armado, otro día en Montevideo o nunca armada. */
export function muestraVencida(resetAtMs: number | null, nowMs: number): boolean {
  if (!resetAtMs) return true;
  if (montevideoNow(new Date(resetAtMs)).date !== montevideoNow(new Date(nowMs)).date) return true;
  return nowMs - resetAtMs >= HORAS_EN_HORA * 3600 * 1000;
}

export type ResultadoMuestra =
  | { hecho: true; escritos: number; borrados: number; motivo: string }
  | { hecho: false; razon: 'en_hora' | 'ocupado' | 'sin_meta' };

async function listar(path: string): Promise<{ path: string; createdMs: number }[]> {
  const snap = await db.collection(path).select().get();
  return snap.docs.map((d) => ({ path: d.ref.path, createdMs: d.createTime?.toMillis() ?? 0 }));
}

async function listarMuestra(uids: DemoUids) {
  const out: { path: string; createdMs: number }[] = [];
  for (const clubId of CLUBES_DE_MUESTRA) for (const sub of DEMO_CLUB_SUBCOLLECTIONS) out.push(...(await listar(`clubs/${clubId}/${sub}`)));
  for (const uid of Object.values(uids)) out.push(...(await listar(`users/${uid}/matchResults`)));
  return out;
}

/**
 * Rearma Los Jacarandás y Club del Parque. `forzar` = botón "Reiniciar demo" (no mira la hora, sí el candado).
 * Sin `forzar` (al entrar a la demo o desde el reloj) solo rearma si la muestra está vencida.
 */
export async function reiniciarMuestra(opts: { forzar: boolean; motivo: string; nowDate?: Date }): Promise<ResultadoMuestra> {
  const nowDate = opts.nowDate ?? new Date();
  const nowMs = nowDate.getTime();
  // Candado y decisión en una transacción: dos visitas a la vez no rearman dos veces.
  const tomado = await db.runTransaction(async (tx) => {
    const snap = await tx.get(db.doc(META));
    type Toma = { uids?: DemoUids; razon?: 'en_hora' | 'ocupado' | 'sin_meta' };
    if (!snap.exists || !snap.get('uids')) return { razon: 'sin_meta' } as Toma;
    const resetAt = (snap.get('resetAt') as Timestamp | undefined)?.toMillis?.() ?? null;
    const candado = (snap.get('refreshingAt') as Timestamp | undefined)?.toMillis?.() ?? null;
    if (candado && nowMs - candado < CANDADO_MS) return { razon: 'ocupado' } as Toma;
    if (!opts.forzar && !muestraVencida(resetAt, nowMs)) return { razon: 'en_hora' } as Toma;
    tx.set(db.doc(META), { refreshingAt: Timestamp.fromMillis(nowMs) }, { merge: true });
    return { uids: snap.get('uids') as DemoUids } as Toma;
  });
  if (!tomado.uids) return { hecho: false, razon: tomado.razon ?? 'sin_meta' };
  const uids: DemoUids = tomado.uids;

  try {
    const antes = await listarMuestra(uids);
    const { date, minute } = montevideoNow(nowDate);
    const docs = buildDemoWorld(uids, date, minute);
    // Defensa: el mundo de muestra nunca escribe en otro club.
    const fuera = docs.find((d) => d.path.startsWith('clubs/') && !CLUBES_DE_MUESTRA.some((c) => d.path.startsWith(`clubs/${c}/`) || d.path === `clubs/${c}`));
    if (fuera) throw new Error(`El mundo de muestra quiso escribir fuera de sus clubes: ${fuera.path}`);

    let escritoMs = 0;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = db.batch();
      for (const d of docs.slice(i, i + 400)) batch.set(db.doc(d.path), { createdAt: FieldValue.serverTimestamp(), ...d.data, updatedAt: FieldValue.serverTimestamp() });
      for (const r of await batch.commit()) escritoMs = Math.max(escritoMs, r.writeTime.toMillis());
    }
    const keep = new Set(docs.map((d) => d.path));
    // Lo que había antes y no es del mundo nuevo; más lo que alguien creó MIENTRAS se escribía (misma idea que
    // loadScenario de Rambla). Lo creado después de terminar de escribir no se toca.
    const sobra = new Set(antes.map((d) => d.path).filter((p) => !keep.has(p)));
    for (const d of await listarMuestra(uids)) if (!keep.has(d.path) && d.createdMs > 0 && d.createdMs <= escritoMs) sobra.add(d.path);
    const lista = [...sobra];
    for (let i = 0; i < lista.length; i += 400) {
      const batch = db.batch();
      for (const p of lista.slice(i, i + 400)) batch.delete(db.doc(p));
      await batch.commit();
    }
    // Los uids sembrados quedan como estaban (fuente de autorización de la cuenta Equipo): solo se anota la hora.
    await db.doc(META).set({ clubId: DEMO_CLUB_ID, resetAt: FieldValue.serverTimestamp(), resetBy: opts.motivo, refreshingAt: FieldValue.delete() }, { merge: true });
    return { hecho: true, escritos: docs.length, borrados: lista.length, motivo: opts.motivo };
  } catch (e) {
    // Si falló a mitad, se suelta el candado para que el próximo intento (reloj o visita) lo complete.
    await db.doc(META).set({ refreshingAt: FieldValue.delete() }, { merge: true }).catch(() => undefined);
    throw e;
  }
}

/** Quién puede forzar el reinicio: la plataforma (esPlataforma) o la dueña de Los Jacarandás (como el botón de antes). */
export async function puedeForzar(req: CallableRequest): Promise<boolean> {
  const uid = req.auth?.uid;
  if (!uid) return false;
  if (await esPlataforma(req)) return true;
  const club = await db.doc(`clubs/${DEMO_CLUB_ID}`).get();
  return club.exists && club.get('ownerUid') === uid;
}

/** Callable `demoReiniciarMuestra` ({ forzar?: boolean }). */
export async function demoReiniciarMuestra(req: CallableRequest): Promise<ResultadoMuestra> {
  if (!req.auth?.uid) throw new HttpsError('unauthenticated', 'Tenés que entrar con tu cuenta.');
  if (!entornoDeMuestra()) throw new HttpsError('failed-precondition', 'El reinicio de la demo está apagado en este entorno.');
  const forzar = req.data?.forzar === true;
  if (forzar && !(await puedeForzar(req))) throw new HttpsError('permission-denied', 'Solo la dueña del club de muestra o el equipo de Armá Partido reinician la demo.');
  return reiniciarMuestra({ forzar, motivo: forzar ? `manual:${req.auth.uid}` : `al_entrar:${req.auth.uid}` });
}
