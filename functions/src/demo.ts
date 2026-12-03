// Demo comercial (DEMO_PLAN, AI_AGENT §5–§6). Todo esto responde solo si las funciones corren con DEMO_ENV=1
// y el club tiene isDemo: true. Producción nunca tiene DEMO_ENV.
// - Carga de escenarios del Club Rambla Pádel (borra y vuelve a cargar solo ese club).
// - Jugadores virtuales: la DECISIÓN de aceptar o no es simulada (con semilla); la acción usa claimSeat /
//   declineInvite reales, igual que la app.
import { HttpsError } from 'firebase-functions/v2/https';
import type { Club, FillInvite, FillSearch } from '../../src/types/padel';
import type { DemoConfig, DemoScenario, VirtualConfig } from '../../src/types/demo';
import { buildRamblaWorld, DEMO_SCENARIOS, RAMBLA_CLUB_ID, RAMBLA_SUBCOLLECTIONS, type RamblaHumans } from '../../src/demo/escenarios/rambla';
import { buildVirtualPlayers } from '../../src/demo/escenarios/jugadores';
import { DEFAULT_VIRTUAL, virtualAnswer } from '../../src/demo/escenarios/virtuales';
import { db, now } from './admin';
import { claimSeat, declineInvite, dropFromMatch } from './fill';
import { runAgent, syncAgentDecisions, updateLiveKpis } from './agente';

export const demoEnvOn = () => process.env.DEMO_ENV === '1';

/** El club existe, es de demo y las funciones corren en modo demo. */
export async function requireDemoClub(clubId: string): Promise<Club> {
  if (!demoEnvOn()) throw new HttpsError('failed-precondition', 'Las funciones de demo están apagadas en este entorno.');
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clubId)) throw new HttpsError('invalid-argument', 'Club inválido.');
  const snap = await db.doc(`clubs/${clubId}`).get();
  // El único club que se puede cargar de cero es Rambla; los demás tienen que estar marcados como demo.
  if (!snap.exists && clubId === RAMBLA_CLUB_ID) return { id: clubId, isDemo: true } as Club;
  if (!snap.exists || snap.get('isDemo') !== true) throw new HttpsError('failed-precondition', 'Ese club no es de demo.');
  return { ...(snap.data() as Club), id: clubId };
}

async function readConfig(clubId: string): Promise<DemoConfig | null> {
  return ((await db.doc(`clubs/${clubId}/demo/config`).get()).data() as DemoConfig | undefined) ?? null;
}

async function listDocPaths(clubId: string): Promise<string[]> {
  const out: string[] = [];
  for (const sub of RAMBLA_SUBCOLLECTIONS) {
    const snap = await db.collection(`clubs/${clubId}/${sub}`).select().get();
    out.push(...snap.docs.map((d) => d.ref.path));
  }
  return out;
}

/** Uids de las cuentas de entrada de la demo (los guarda scripts/seed-demo.ts en demo/meta). */
export async function demoHumans(): Promise<RamblaHumans> {
  const uids = ((await db.doc('demo/meta').get()).get('uids') ?? {}) as Record<string, string>;
  if (!uids.dueno || !uids.mostrador || !uids.jugador) throw new HttpsError('failed-precondition', 'Faltan las cuentas de la demo (correr scripts/seed-demo.ts).');
  return { dueno: uids.dueno, mostrador: uids.mostrador, jugador: uids.jugador };
}

/**
 * Borra y vuelve a cargar el Club Rambla Pádel. Escribe primero y borra después (quien mira no ve el club vacío).
 * No toca ningún otro club ni los perfiles de las cuentas de entrada (solo les reinicia el tope de avisos).
 */
export async function loadScenario(p: { clubId: string; scenario: DemoScenario; seed: number; nowDate?: Date }) {
  if (p.clubId !== RAMBLA_CLUB_ID) throw new HttpsError('invalid-argument', 'Solo el Club Rambla Pádel tiene escenarios.');
  if (!DEMO_SCENARIOS.includes(p.scenario)) throw new HttpsError('invalid-argument', 'Escenario inválido.');
  const nowDate = p.nowDate ?? new Date();
  const humans = await demoHumans();
  const existing = await listDocPaths(p.clubId);
  const world = buildRamblaWorld({ humans, scenario: p.scenario, seed: p.seed, now: nowDate });
  for (let i = 0; i < world.docs.length; i += 400) {
    const batch = db.batch();
    for (const d of world.docs.slice(i, i + 400)) batch.set(db.doc(d.path), { createdAt: now(), ...d.data, updatedAt: now() });
    await batch.commit();
  }
  const keep = new Set(world.docs.map((d) => d.path));
  const removeStale = async (paths: string[]) => {
    const stale = paths.filter((x) => !keep.has(x));
    for (let i = 0; i < stale.length; i += 400) {
      const batch = db.batch();
      for (const x of stale.slice(i, i + 400)) batch.delete(db.doc(x));
      await batch.commit();
    }
    return stale.length;
  };
  let deleted = await removeStale(existing);
  // Segunda pasada (ensayo del 03/12): un "Me sumo" virtual de la corrida anterior que estaba en vuelo cuando se
  // listó el club puede dejar una reserva retenida huérfana (con Martín adentro) que después lo marca "ocupado".
  deleted += await removeStale(await listDocPaths(p.clubId));
  // El jugador de Ber vuelve a tener todos sus avisos de la semana (si no, el tope lo deja afuera en los ensayos).
  await db.doc(`users/${humans.jugador}`).set({ fillCounter: { week: '', weekCount: 0, day: '', dayCount: 0 } }, { merge: true });
  await db.doc(`clubs/${p.clubId}/demoFeed/${nowDate.toISOString()}_carga`).set({
    id: `${nowDate.toISOString()}_carga`, at: nowDate.toISOString(), actor: 'system', text: `Escenario "${p.scenario}" cargado (semilla ${p.seed})`, createdAt: now(),
  });
  await db.doc(`clubs/${p.clubId}/demo/config`).set({ cancelCandidate: world.cancelCandidate ?? null }, { merge: true });
  // Primero el agente (el turno del guion), después la baja: así la búsqueda de reemplazo no gasta el aviso del día de Ber.
  const agent = await runAgent(p.clubId, nowDate, 'scenario');
  // Partido de mañana que queda 3/4: se baja uno por el camino real (abre la búsqueda de reemplazo).
  if (world.dropAfterLoad) {
    try {
      await dropFromMatch({ clubId: p.clubId, matchId: world.dropAfterLoad.matchId, uid: world.dropAfterLoad.uid, nowDate });
    } catch {
      // Si no se pudo (por ejemplo en silencio nocturno), el escenario sigue igual.
    }
  }
  await syncAgentDecisions(p.clubId, nowDate);
  await updateLiveKpis(p.clubId, nowDate);
  return { written: world.docs.length, deleted, target: world.target ?? null, opened: agent.opened.length };
}

// -----------------------------------------------------------------------------
// Jugadores virtuales
// -----------------------------------------------------------------------------

/** Procesa las respuestas virtuales que ya vencieron. Devuelve cuántas se ejecutaron. */
export async function processVirtuals(clubId: string, nowDate = new Date()): Promise<{ accepted: number; declined: number; waiting: number }> {
  const out = { accepted: 0, declined: 0, waiting: 0 };
  if (!demoEnvOn()) return out;
  const cRef = db.doc(`clubs/${clubId}`);
  const club = (await cRef.get()).data() as Club | undefined;
  if (!club?.isDemo) return out;
  const cfgDoc = await readConfig(clubId);
  const cfg: Required<VirtualConfig> = { ...DEFAULT_VIRTUAL, ...(cfgDoc?.virtual ?? {}) } as Required<VirtualConfig>;
  const players = new Map(buildVirtualPlayers(cfgDoc?.seed ?? cfg.seed).map((v) => [v.uid, v]));
  const you = cfgDoc?.youUid ?? '';
  const sent = (await cRef.collection('fillInvites').where('status', '==', 'sent').get()).docs.map((d) => d.data() as FillInvite);
  const searches = new Map<string, FillSearch | undefined>();
  const getSearch = async (id: string) => {
    if (!searches.has(id)) searches.set(id, (await cRef.collection('fillSearches').doc(id).get()).data() as FillSearch | undefined);
    return searches.get(id);
  };
  // En orden de envío, para que el primero que "tocó" sea el primero que entra.
  const due = sent
    .filter((i) => players.has(i.uid))
    .map((i) => ({ i, a: virtualAnswer(players.get(i.uid)!, i.id, i.startMinute, cfg) }))
    .filter((x) => x.a.kind !== 'silent')
    .map((x) => ({ ...x, at: Date.parse(x.i.sentAt) + (x.a as { afterSeconds: number }).afterSeconds * 1000 }))
    .sort((a, b) => a.at - b.at);
  for (const { i, a, at } of due) {
    if (at > nowDate.getTime()) {
      out.waiting++;
      continue;
    }
    const s = await getSearch(i.searchId);
    if (!s || s.status !== 'searching') continue;
    if (a.kind === 'accept') {
      // Regla de la simulación (se ve en el centro de control): si "Vos" tiene la invitación sin contestar,
      // los virtuales le dejan el último lugar un rato.
      const left = s.seatsNeeded - s.seatsFilled;
      const youInvite = you && s.invitedUids.includes(you) ? sent.find((x) => x.searchId === s.id && x.uid === you) : undefined;
      if (left === 1 && youInvite && nowDate.getTime() - Date.parse(youInvite.sentAt) < cfg.leaveSeatForYouSeconds * 1000) {
        out.waiting++;
        continue;
      }
      const r = await claimSeat({ clubId, searchId: i.searchId, uid: i.uid, nowDate });
      if (r === 'won') {
        out.accepted++;
        searches.delete(i.searchId);
      }
    } else {
      await declineInvite({ clubId, searchId: i.searchId, uid: i.uid, nowDate });
      out.declined++;
    }
  }
  return out;
}

/** El virtual dado contesta ya (botón "Forzar" del guion). */
export async function forceVirtual(p: { clubId: string; inviteId: string; decision: 'accept' | 'decline'; nowDate?: Date }) {
  const inv = (await db.doc(`clubs/${p.clubId}/fillInvites/${p.inviteId}`).get()).data() as FillInvite | undefined;
  if (!inv || !inv.uid.startsWith('demo-')) throw new HttpsError('not-found', 'No es la invitación de un jugador virtual.');
  if (inv.status !== 'sent') throw new HttpsError('failed-precondition', 'Esa invitación ya se contestó.');
  if (p.decision === 'accept') return { result: await claimSeat({ clubId: p.clubId, searchId: inv.searchId, uid: inv.uid, nowDate: p.nowDate }) };
  await declineInvite({ clubId: p.clubId, searchId: inv.searchId, uid: inv.uid, nowDate: p.nowDate });
  return { result: 'declined' };
}

/** "Simular cancelación": un jugador del partido elegido (o del que dejó el escenario) se baja por el camino real. */
export async function simulateCancel(p: { clubId: string; matchId?: string; uid?: string; nowDate?: Date }) {
  let matchId = p.matchId;
  let uid = p.uid;
  if (!matchId) {
    const c = ((await readConfig(p.clubId)) as (DemoConfig & { cancelCandidate?: { matchId: string; uid: string } | null }) | null)?.cancelCandidate;
    if (!c) throw new HttpsError('failed-precondition', 'No hay un partido armado para simular la cancelación.');
    matchId = c.matchId;
    uid = c.uid;
  }
  if (!uid) {
    const m = (await db.doc(`clubs/${p.clubId}/proposedMatches/${matchId}`).get()).data() as { slots?: { uid: string }[] } | undefined;
    uid = m?.slots?.find((s) => s.uid.startsWith('demo-'))?.uid;
    if (!uid) throw new HttpsError('failed-precondition', 'Ese partido no tiene jugadores virtuales.');
  }
  const r = await dropFromMatch({ clubId: p.clubId, matchId: matchId!, uid, nowDate: p.nowDate });
  await db.doc(`clubs/${p.clubId}/demo/config`).set({ cancelCandidate: null }, { merge: true });
  await syncAgentDecisions(p.clubId, p.nowDate);
  return r;
}

export async function saveVirtualConfig(clubId: string, raw: Record<string, unknown>) {
  const num = (v: unknown, lo: number, hi: number, name: string) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new HttpsError('invalid-argument', `Dato inválido: ${name}.`);
    return v;
  };
  const d = Array.isArray(raw.delaySeconds) ? raw.delaySeconds : [];
  const virtual: Required<VirtualConfig> = {
    acceptRate: num(raw.acceptRate, 0, 1, 'aceptación'),
    noAnswerRate: num(raw.noAnswerRate, 0, 1, 'no contestan'),
    delaySeconds: [num(d[0], 0, 600, 'demora mínima'), num(d[1], 0, 600, 'demora máxima')],
    seed: Math.round(num(raw.seed ?? 42, 1, 1_000_000, 'semilla')),
    leaveSeatForYouSeconds: Math.round(num(raw.leaveSeatForYouSeconds ?? 180, 0, 1800, 'lugar para vos')),
  };
  if (virtual.delaySeconds[1] < virtual.delaySeconds[0]) virtual.delaySeconds = [virtual.delaySeconds[1], virtual.delaySeconds[0]];
  await db.doc(`clubs/${clubId}/demo/config`).set({ virtual, updatedAt: now() }, { merge: true });
  return { virtual };
}
