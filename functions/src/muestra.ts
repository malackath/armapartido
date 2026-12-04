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
 * demo/meta (solo resetAt, resetBy, clubId y el candado; los uids sembrados no cambian). Nunca toca Rambla ni otros clubes.
 *
 * Por qué cualquier cuenta con sesión puede pedir la puesta en hora SIN forzar: es lo mismo que hace el reloj cada
 * minuto, solo rearma si la muestra está vencida (2 h u otro día), el candado impide dos a la vez, y la entrada no elige
 * nada: de `data` solo se lee `forzar === true` (que exige dueña o plataforma); clubes y rutas están fijos en el código.
 * Es lo mismo que hacía antes el celular de cualquier visitante al entrar, ahora sin darle permiso de escritura.
 */
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { randomUUID } from 'node:crypto';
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
/**
 * Candado con dueño (revisión de Ber al PR #14, 04/12): cada ejecución tiene un token y un vencimiento
 * (`refreshUntil`) que renueva antes de cada lote. Dura más que el tiempo máximo de cualquiera que la llame
 * (callable 300 s, reloj 60 s): mientras una ejecución viva trabaja, nunca vence. Si la función se cae, el candado
 * vence solo y el próximo intento (reloj o visita) la completa. Solo el dueño del token lo renueva o lo suelta.
 */
export const CANDADO_MS = 10 * 60 * 1000;

const META = 'demo/meta';

/** La ejecución perdió el candado (venció y lo tomó otra): deja de escribir y no toca el candado nuevo. */
export class CandadoPerdido extends Error {
  constructor() { super('El reinicio de la muestra perdió el candado: otra ejecución lo tomó.'); }
}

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

const ms = (v: unknown): number | null => (v as Timestamp | undefined)?.toMillis?.() ?? null;

/** ¿Hay un candado vivo? Con token: hasta `refreshUntil`. Sin token (formato anterior): `refreshingAt` + CANDADO_MS. */
export function candadoVivo(meta: Record<string, unknown> | undefined, ahoraMs: number): boolean {
  if (!meta) return false;
  if (meta.refreshToken) {
    const hasta = ms(meta.refreshUntil);
    return hasta !== null && hasta > ahoraMs;
  }
  const desde = ms(meta.refreshingAt);
  return desde !== null && ahoraMs - desde < CANDADO_MS;
}

const LIBRE = { refreshingAt: FieldValue.delete(), refreshToken: FieldValue.delete(), refreshUntil: FieldValue.delete() };

/** Renueva el candado si sigue siendo de este token; si no, CandadoPerdido. */
export async function renovarCandado(token: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(db.doc(META));
    if (snap.get('refreshToken') !== token) throw new CandadoPerdido();
    tx.set(db.doc(META), { refreshUntil: Timestamp.fromMillis(Date.now() + CANDADO_MS) }, { merge: true });
  });
}

/** Suelta el candado SOLO si es de este token (con `extra` en la misma escritura). Devuelve si lo soltó. */
export async function soltarCandado(token: string, extra: Record<string, unknown> = {}): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(db.doc(META));
    if (snap.get('refreshToken') !== token) return false;
    tx.set(db.doc(META), { ...extra, ...LIBRE }, { merge: true });
    return true;
  });
}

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

/** Solo para las pruebas: se llama antes de cada lote ('escribir' n / 'borrar' n). Nadie de afuera lo puede pasar. */
export type GanchoDePrueba = (etapa: 'escribir' | 'borrar', lote: number) => Promise<void> | void;

/**
 * Rearma Los Jacarandás y Club del Parque. `forzar` = botón "Reiniciar demo" (no mira la hora, sí el candado).
 * Sin `forzar` (al entrar a la demo o desde el reloj) solo rearma si la muestra está vencida.
 * No recibe clubes ni rutas: escribe siempre el mismo mundo de muestra, en CLUBES_DE_MUESTRA.
 * Corre solo en el entorno de demo, la llame quien la llame (callable, reloj, seed-demo o pruebas).
 */
export async function reiniciarMuestra(opts: { forzar: boolean; motivo: string; nowDate?: Date; gancho?: GanchoDePrueba }): Promise<ResultadoMuestra> {
  if (!entornoDeMuestra()) throw new Error('El reinicio de la demo está apagado en este entorno.');
  const nowDate = opts.nowDate ?? new Date();
  const nowMs = nowDate.getTime();
  const token = randomUUID();
  // Candado y decisión en una transacción: dos visitas a la vez no rearman dos veces.
  const tomado = await db.runTransaction(async (tx) => {
    const snap = await tx.get(db.doc(META));
    type Toma = { uids?: DemoUids; razon?: 'en_hora' | 'ocupado' | 'sin_meta' };
    if (!snap.exists || !snap.get('uids')) return { razon: 'sin_meta' } as Toma;
    const ahora = Date.now();
    if (candadoVivo(snap.data(), ahora)) return { razon: 'ocupado' } as Toma;
    if (!opts.forzar && !muestraVencida(ms(snap.get('resetAt')), nowMs)) return { razon: 'en_hora' } as Toma;
    tx.set(db.doc(META), { refreshingAt: Timestamp.fromMillis(ahora), refreshToken: token, refreshUntil: Timestamp.fromMillis(ahora + CANDADO_MS) }, { merge: true });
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
      await opts.gancho?.('escribir', i / 400);
      await renovarCandado(token); // si otra ejecución tomó el candado, esta deja de escribir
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
      await opts.gancho?.('borrar', i / 400);
      await renovarCandado(token);
      const batch = db.batch();
      for (const p of lista.slice(i, i + 400)) batch.delete(db.doc(p));
      await batch.commit();
    }
    // Los uids sembrados quedan como estaban (fuente de autorización de la cuenta Equipo): solo se anota la hora,
    // y solo si el candado sigue siendo de esta ejecución.
    const fin = await soltarCandado(token, { clubId: DEMO_CLUB_ID, resetAt: FieldValue.serverTimestamp(), resetBy: opts.motivo });
    if (!fin) throw new CandadoPerdido();
    return { hecho: true, escritos: docs.length, borrados: lista.length, motivo: opts.motivo };
  } catch (e) {
    // Si falló a mitad, suelta SU candado (nunca el de otra ejecución) para que el próximo intento lo complete.
    await soltarCandado(token).catch(() => false);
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
  // De `data` solo se usa `forzar === true`; cualquier otro campo (clubId, rutas…) se ignora.
  try {
    return await reiniciarMuestra({ forzar, motivo: forzar ? `manual:${req.auth.uid}` : `al_entrar:${req.auth.uid}` });
  } catch (e) {
    if (e instanceof CandadoPerdido) return { hecho: false, razon: 'ocupado' };
    throw e;
  }
}
