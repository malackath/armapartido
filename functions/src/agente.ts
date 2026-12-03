// Agente que llena turnos libres (AI_AGENT §3): detectar → evaluar → decidir → actuar → observar → registrar.
// Es el mismo motor de "Llenar turnos libres" (autofill.ts) pero corre a cualquier hora para los clubes que
// lo encienden (club.agent), y deja una decisión por cada cosa que hizo en clubs/{club}/agentDecisions,
// con candidatos, puntajes, excluidos, acciones y una explicación en español (src/lib/explicarDecision.ts).
// No inventa nada: cada acción sale de los documentos reales (búsquedas, invitaciones, reservas, recuperados).
import type { Booking, Club, ClubMembership, Court, FillInvite, FillSearch, MatchRequest, Modality, RecoveryRecord } from '../../src/types/padel';
import type { AgentAction, AgentCandidate, AgentConfig, AgentDecision, AgentExclusion, AgentTrigger, DemoFeedItem } from '../../src/types/demo';
import { addDaysISO, formatMinutes, generateDaySlots, getDayOfWeekFromISO } from '../../src/lib/padelUtils';
import { explicarDecision, rangoCategorias } from '../../src/lib/explicarDecision';
import { computeLiveKpis } from '../../src/lib/indicadores';
import { db, now } from './admin';
import { AUTO_FILL_UID } from './fill';
import { AUTO_CLOSE_BEFORE_MIN, bestCategoryWindow, counterFor, genderFits, isoDate, isQuietHour, lastPlayedFrom, minutesUntil, prefsOf, rankCandidates, weeklyLimit, type InviteCounter } from './fillRules';
import { slotInBands } from './autofill';
import { liveFreeSlotSearch, openFreeSlot } from './hueco';
import { slotLockId } from './reservas';
import { claimSeat, type ClaimResult } from './fill';
import { MIN_LEAD_MINUTES } from './fillRules';

const MODALITIES: Modality[] = ['masculino', 'femenino', 'mixto'];
const MAX_SAVED_CANDIDATES = 40;

export function agentOn(cfg: AgentConfig | undefined): cfg is AgentConfig {
  return !!cfg && cfg.enabled === true && Array.isArray(cfg.bands) && cfg.bands.length > 0;
}

const isVirtual = (uid: string) => uid.startsWith('demo-');

function overlaps(b: Booking, start: number, end: number) {
  return b.status !== 'cancelled' && b.status !== 'no_show' && b.startMinute < end && b.endMinute > start;
}

function covers(m: ClubMembership, date: string, start: number, end: number) {
  const dow = getDayOfWeekFromISO(date);
  return (m.weeklyAvailability ?? []).some((w) => w.dayOfWeek === dow && w.startMinute <= start && w.endMinute >= end);
}

async function feed(clubId: string, item: Omit<DemoFeedItem, 'id'> & { id?: string }) {
  const id = item.id ?? `${item.at}_${Math.random().toString(36).slice(2, 7)}`;
  await db.doc(`clubs/${clubId}/demoFeed/${id}`).set({ ...item, id, createdAt: now() }, { merge: true });
}

interface SlotContext {
  club: Club;
  members: ClubMembership[];
  bookings: Booking[];
  requests: MatchRequest[];
  prefsByUid: Map<string, ReturnType<typeof prefsOf>>;
  counters: Map<string, InviteCounter | undefined>;
  avoid: Map<string, Set<string>>;
  lastPlayed: Map<string, string>;
}

async function loadSlotContext(clubId: string, club: Club, date: string): Promise<SlotContext> {
  const cRef = db.doc(`clubs/${clubId}`);
  const [membersSnap, bookingsSnap, reqSnap, pastSnap] = await Promise.all([
    cRef.collection('memberships').get(),
    cRef.collection('bookings').where('date', '==', date).get(),
    cRef.collection('matchRequests').where('status', '==', 'waiting').get(),
    cRef.collection('bookings').where('date', '>=', addDaysISO(date, -28)).where('date', '<', date).get(),
  ]);
  const members = membersSnap.docs.map((d) => d.data() as ClubMembership);
  const users = [];
  const refs = members.map((m) => db.doc(`users/${m.uid}`));
  for (let i = 0; i < refs.length; i += 100) users.push(...(await db.getAll(...refs.slice(i, i + 100))));
  return {
    club,
    members,
    bookings: bookingsSnap.docs.map((d) => d.data() as Booking),
    requests: reqSnap.docs.map((d) => d.data() as MatchRequest),
    prefsByUid: new Map(users.map((u) => [u.id, prefsOf(u.get('alertPrefs'))])),
    counters: new Map(users.map((u) => [u.id, u.get('fillCounter') as InviteCounter | undefined])),
    avoid: new Map(users.map((u) => [u.id, new Set((u.get('avoidUids') as string[] | undefined) ?? [])])),
    lastPlayed: lastPlayedFrom(pastSnap.docs.map((d) => d.data() as Booking), date),
  };
}

function ranked(ctx: SlotContext, p: { date: string; startMinute: number; endMinute: number; modality: Modality; nowDate: Date; window?: { min: number; max: number } }) {
  const search = {
    date: p.date, startMinute: p.startMinute, endMinute: p.endMinute, modality: p.modality, genderNeeded: '',
    excludedUids: [], invitedUids: [], filledUids: [],
    ...(p.window ? { minCategory: p.window.min, maxCategory: p.window.max } : {}),
  } as unknown as FillSearch;
  return rankCandidates({
    search, clubGap: 7, current: [],
    targetCategory: p.window ? Math.round((p.window.min + p.window.max) / 2) : 5,
    members: ctx.members, prefsByUid: ctx.prefsByUid, counters: ctx.counters, bookings: ctx.bookings, requests: ctx.requests,
    now: p.nowDate, lastPlayed: ctx.lastPlayed, random: () => 0.5,
  });
}

/** Por qué cada jugador de la ventana quedó afuera (para la decisión). Mismo orden de reglas que rankCandidates. */
function exclusionsFor(ctx: SlotContext, p: { date: string; startMinute: number; endMinute: number; modality: Modality; nowDate: Date; window: { min: number; max: number } }, inside: Set<string>): AgentCandidate[] {
  const busy = new Set<string>();
  for (const b of ctx.bookings) {
    if (b.date !== p.date || !overlaps(b, p.startMinute, p.endMinute)) continue;
    for (const u of b.playerUids ?? []) busy.add(u);
    if (b.createdByUid) busy.add(b.createdByUid);
  }
  const out: AgentCandidate[] = [];
  for (const m of ctx.members) {
    if (inside.has(m.uid) || m.role === 'cantina') continue;
    if (m.category < p.window.min || m.category > p.window.max) continue;
    let why: AgentExclusion | null = null;
    if (m.blocked) why = 'blocked';
    else if (!genderFits(p.modality, '', m.gender)) why = 'gender';
    else if (busy.has(m.uid)) why = 'busy';
    else if (!covers(m, p.date, p.startMinute, p.endMinute)) why = 'availability';
    else {
      const prefs = ctx.prefsByUid.get(m.uid) ?? prefsOf(undefined);
      const c = counterFor(ctx.counters.get(m.uid), p.nowDate);
      const lim = weeklyLimit(prefs);
      if (c.weekCount >= lim.week || c.dayCount >= lim.day) why = 'cap';
    }
    if (!why || why === 'gender') continue; // los de la otra modalidad no cuentan como excluidos
    out.push({ uid: m.uid, name: m.displayName, category: m.category, score: 0, virtual: isVirtual(m.uid), parts: {}, excludedBecause: why });
  }
  return out;
}

export interface AgentRunReport {
  ranAt: string;
  trigger: AgentTrigger;
  enabled: boolean;
  checkedSlots: number;
  opened: string[];
  skipped: number;
}

/** Revisa los turnos libres de hoy (y mañana si el club lo pide) y abre búsquedas con decisión registrada. */
export async function runAgent(clubId: string, nowDate = new Date(), trigger: AgentTrigger = 'clock'): Promise<AgentRunReport> {
  const cRef = db.doc(`clubs/${clubId}`);
  const club = { ...((await cRef.get()).data() as Club), id: clubId };
  const report: AgentRunReport = { ranAt: nowDate.toISOString(), trigger, enabled: agentOn(club.agent), checkedSlots: 0, opened: [], skipped: 0 };
  if (!agentOn(club.agent)) return report;
  const cfg = club.agent;
  const courts = (await cRef.collection('courts').get()).docs
    .map((d) => ({ ...(d.data() as Court), id: d.id }))
    .filter((c) => c.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  const today = isoDate(nowDate);
  const dates = (cfg.horizonDays ?? 2) === 1 ? [today] : [today, addDaysISO(today, 1)];
  const slots = generateDaySlots(club);

  for (const date of dates) {
    const [bookingsSnap, searchesSnap] = await Promise.all([
      cRef.collection('bookings').where('date', '==', date).get(),
      cRef.collection('fillSearches').where('date', '==', date).get(),
    ]);
    const bookings = bookingsSnap.docs.map((d) => d.data() as Booking);
    const searches = searchesSnap.docs.map((d) => d.data() as FillSearch);
    let ctx: SlotContext | null = null;
    for (const slot of slots) {
      if (!slotInBands(cfg.bands, date, slot.startMinute)) continue;
      const left = minutesUntil(date, slot.startMinute, nowDate);
      if (left < Math.max(cfg.minLeadMinutes, AUTO_CLOSE_BEFORE_MIN + 15)) continue;
      report.checkedSlots++;
      // Nunca dos veces el mismo horario: no se avisa dos veces a los mismos.
      if (searches.some((s) => s.auto && s.startMinute === slot.startMinute)) continue;
      const court = courts.find(
        (c) => !bookings.some((b) => b.courtId === c.id && overlaps(b, slot.startMinute, slot.endMinute)) && !liveFreeSlotSearch(searches, c.id, slot.startMinute, slot.endMinute)
      );
      if (!court) continue;
      const slotRef = { courtId: court.id, courtName: court.name, date, startMinute: slot.startMinute, endMinute: slot.endMinute };
      ctx = ctx ?? (await loadSlotContext(clubId, club, date));
      const gap = club.fillMaxGap ?? 1;
      const options = MODALITIES.map((modality) => {
        const cands = ranked(ctx!, { date, startMinute: slot.startMinute, endMinute: slot.endMinute, modality, nowDate });
        return { modality, ...bestCategoryWindow(cands.map((c) => c.category), gap) };
      });
      const gendered = options.filter((o) => o.modality !== 'mixto').sort((a, b) => b.count - a.count)[0];
      const mixto = options.find((o) => o.modality === 'mixto')!;
      const pick = gendered.count >= cfg.minCandidates ? gendered : mixto;
      const window = { min: pick.min, max: pick.max };
      const list = ranked(ctx, { date, startMinute: slot.startMinute, endMinute: slot.endMinute, modality: pick.modality, nowDate, window });
      const candidates: AgentCandidate[] = list.slice(0, MAX_SAVED_CANDIDATES).map((c, i) => ({
        uid: c.uid, name: c.displayName, category: c.category, score: list.length - i, virtual: isVirtual(c.uid),
        parts: { diasSinJugar: c.daysSincePlayed, distanciaCategoria: c.catDistance, avisosSemana: c.weekCount, faltas: c.noShows, pedido: c.hasRequest ? 1 : 0 },
      }));
      const excluded = exclusionsFor(ctx, { date, startMinute: slot.startMinute, endMinute: slot.endMinute, modality: pick.modality, nowDate, window }, new Set(list.map((c) => c.uid)));
      const base: Omit<AgentDecision, 'id' | 'explanation'> = {
        clubId, kind: 'free_slot', trigger, slot: slotRef,
        window: { minCategory: window.min, maxCategory: window.max, modality: pick.modality },
        candidates: [...candidates, ...excluded.slice(0, MAX_SAVED_CANDIDATES)],
        candidateCount: pick.count, minCandidates: cfg.minCandidates, chosenUids: [], actions: [], outcome: 'pending',
      };

      if (pick.count < cfg.minCandidates || report.opened.length >= cfg.maxPerRun) {
        // Una sola decisión "no abrí" por turno y día (no se repite cada minuto).
        const id = `skip_${date}_${slot.startMinute}`;
        const ref = cRef.collection('agentDecisions').doc(id);
        if (!(await ref.get()).exists) {
          const d: AgentDecision = { ...base, id, kind: 'skipped', outcome: 'skipped', skipReason: pick.count < cfg.minCandidates ? 'few_players' : 'limit', explanation: '' };
          d.explanation = explicarDecision(d, today);
          await ref.set({ ...d, createdAt: now(), updatedAt: now() });
          await feed(clubId, { id: `${id}_0`, at: nowDate.toISOString(), actor: 'agent', text: `${court.name} ${formatMinutes(slot.startMinute)} libre: no abrí, hay ${pick.count} que pueden (mínimo ${cfg.minCandidates})`, decisionId: id });
        }
        report.skipped++;
        continue;
      }
      try {
        const r = await openFreeSlot({ clubId, courtId: court.id, date, startMinute: slot.startMinute, modality: pick.modality, discountPct: 0, staffUid: AUTO_FILL_UID, nowDate, auto: true, window });
        const s = (await cRef.collection('fillSearches').doc(r.searchId).get()).data() as FillSearch;
        const at = nowDate.toISOString();
        const id = `dec_${r.searchId}`;
        const actions: AgentAction[] = [
          { at, what: 'search_opened', actor: { kind: 'agent' }, detail: `${rangoCategorias(window.min, window.max)} · ${pick.count} candidatos` },
          ...(s.invitedUids.length ? [{ at, what: 'wave_sent' as const, actor: { kind: 'agent' as const }, detail: `Tanda 1: ${s.invitedUids.length} avisos` }] : []),
        ];
        const d: AgentDecision = { ...base, id, searchId: r.searchId, chosenUids: s.invitedUids, actions, explanation: '' };
        d.explanation = explicarDecision(d, today);
        await cRef.collection('agentDecisions').doc(id).set({ ...d, createdAt: now(), updatedAt: now() });
        await feed(clubId, { id: `${id}_0`, at, actor: 'agent', text: `${court.name} ${formatMinutes(slot.startMinute)} libre → busca ${rangoCategorias(window.min, window.max)} (${pick.count} candidatos)`, decisionId: id });
        if (s.invitedUids.length) await feed(clubId, { id: `${id}_1`, at, actor: 'agent', text: `Avisó a ${s.invitedUids.length} (1ra tanda): los de categoría más cercana y más días sin jugar`, decisionId: id });
        else await feed(clubId, { id: `${id}_1`, at, actor: 'agent', text: 'Sin avisos por ahora: de 23 a 8 la app no manda avisos (la 1ra tanda sale a las 8)', decisionId: id });
        report.opened.push(r.searchId);
        searches.push({ auto: true, kind: 'free_slot', status: 'searching', courtId: court.id, startMinute: slot.startMinute, endMinute: slot.endMinute } as FillSearch);
      } catch {
        // Se ocupó justo en este momento: sigue con el próximo.
      }
    }
  }
  return report;
}

// -----------------------------------------------------------------------------
// Observar y registrar: pone al día las decisiones abiertas con lo que pasó de verdad.
// -----------------------------------------------------------------------------

function tsToISO(v: unknown, fallback: string): string {
  const t = v as { toDate?: () => Date } | undefined;
  return t?.toDate ? t.toDate().toISOString() : fallback;
}

/** Crea decisiones "fill_seat" para las búsquedas de reemplazo (alguien se bajó) que todavía no tienen. */
async function registerReplacementSearches(clubId: string, today: string) {
  const cRef = db.doc(`clubs/${clubId}`);
  const snap = await cRef.collection('fillSearches').where('date', '>=', today).get();
  for (const sd of snap.docs) {
    const s = sd.data() as FillSearch;
    if (s.kind === 'free_slot') continue;
    const id = `dec_${s.id}`;
    const ref = cRef.collection('agentDecisions').doc(id);
    if ((await ref.get()).exists) continue;
    const members = new Map((await cRef.collection('memberships').get()).docs.map((d) => [d.id, d.data() as ClubMembership]));
    const opened = s.openedAt || new Date().toISOString();
    const d: AgentDecision = {
      id, clubId, kind: 'fill_seat', trigger: 'player_dropped',
      slot: { courtId: s.courtId, courtName: s.courtName, date: s.date, startMinute: s.startMinute, endMinute: s.endMinute },
      ...(s.minCategory ? { window: { minCategory: s.minCategory, maxCategory: s.maxCategory ?? s.minCategory, modality: s.modality } } : {}),
      candidates: s.invitedUids.slice(0, MAX_SAVED_CANDIDATES).map((u, i) => {
        const m = members.get(u);
        return { uid: u, name: m?.displayName ?? 'Jugador', category: m?.category ?? 0, score: s.invitedUids.length - i, virtual: isVirtual(u), parts: {} };
      }),
      candidateCount: s.invitedUids.length, minCandidates: 1, seatsNeeded: s.seatsNeeded, chosenUids: s.invitedUids.slice(),
      actions: [
        { at: opened, what: 'search_opened', actor: { kind: 'system' }, detail: s.lateDropUid ? 'Se bajó un jugador' : 'Falta uno' },
        ...(s.invitedUids.length ? [{ at: opened, what: 'wave_sent' as const, actor: { kind: 'agent' as const }, detail: `Tanda 1: ${s.invitedUids.length} avisos` }] : []),
      ],
      outcome: 'pending', searchId: s.id, bookingId: s.bookingId, explanation: '',
    };
    d.explanation = explicarDecision(d, today);
    await ref.set({ ...d, createdAt: now(), updatedAt: now() });
    await feed(clubId, { id: `${id}_0`, at: opened, actor: 'system', text: `${s.courtName} ${formatMinutes(s.startMinute)}: se bajó un jugador → busca reemplazo`, decisionId: id });
  }
}

/** Pone al día las decisiones pendientes (llamado por el reloj, el latido de la demo y después de cada acción). */
export async function syncAgentDecisions(clubId: string, nowDate = new Date()): Promise<number> {
  const cRef = db.doc(`clubs/${clubId}`);
  const today = isoDate(nowDate);
  await registerReplacementSearches(clubId, today);
  const pending = await cRef.collection('agentDecisions').where('outcome', '==', 'pending').get();
  let changed = 0;
  for (const dd of pending.docs) {
    const d = dd.data() as AgentDecision;
    if (!d.searchId) continue;
    const s = (await cRef.collection('fillSearches').doc(d.searchId).get()).data() as FillSearch | undefined;
    if (!s) continue;
    const invites = (await cRef.collection('fillInvites').where('searchId', '==', d.searchId).get()).docs.map((x) => ({ ...(x.data() as FillInvite), _at: (x.get('answeredAt') as string | undefined) ?? tsToISO(x.get('updatedAt'), (x.get('sentAt') as string) || '') }));
    const uids = [...new Set(invites.map((i) => i.uid))];
    const names = new Map(uids.length ? (await db.getAll(...uids.map((u) => cRef.collection('memberships').doc(u)))).map((m) => [m.id, (m.get('displayName') as string) || 'Jugador'] as [string, string]) : []);
    const actions: AgentAction[] = d.actions.filter((a) => a.what === 'search_opened');
    const waves = new Map<number, { at: string; n: number }>();
    for (const i of invites) {
      if (!i.wave) continue; // tanda 0 = el que pidió el partido (no es un aviso)
      const w = waves.get(i.wave) ?? { at: i.sentAt, n: 0 };
      w.n++;
      waves.set(i.wave, w);
    }
    const chosen = d.chosenUids.length ? d.chosenUids : invites.filter((i) => i.wave === 1).map((i) => i.uid);
    for (const [w, info] of [...waves.entries()].sort((a, b) => a[0] - b[0])) actions.push({ at: info.at, what: 'wave_sent', actor: { kind: 'agent' }, detail: `Tanda ${w}: ${info.n} avisos` });
    const answered = invites.filter((i) => i.status === 'won' || i.status === 'declined').map((i) => ({ ...i, at: i._at })).sort((a, b) => a.at.localeCompare(b.at));
    for (const i of answered) {
      actions.push({
        at: i.at,
        what: i.status === 'won' ? 'seat_won' : 'declined',
        actor: { kind: isVirtual(i.uid) ? 'virtual' : 'human', uid: i.uid, name: names.get(i.uid) ?? 'Jugador' },
        ...(i.channel === 'whatsapp' ? { detail: 'por WhatsApp' } : {}),
      });
    }
    let outcome: AgentDecision['outcome'] = 'pending';
    const extra: Partial<AgentDecision> = {};
    if (s.status === 'filled') {
      outcome = 'filled';
      const won = answered.filter((i) => i.status === 'won');
      const lastAt = won.length ? won[won.length - 1].at : nowDate.toISOString();
      extra.secondsToFill = Math.max(0, Math.round((Date.parse(lastAt) - Date.parse(s.openedAt)) / 1000));
      extra.filledUids = won.map((i) => i.uid);
      extra.filledNames = won.map((i) => names.get(i.uid) ?? 'Jugador');
      extra.bookingId = s.bookingId;
      const b = (await cRef.collection('bookings').doc(s.bookingId).get()).data() as Booking | undefined;
      if (b?.status === 'confirmed') {
        extra.lockId = slotLockId(b.courtId, b.date, b.startMinute);
        actions.push({ at: lastAt, what: 'booking_confirmed', actor: { kind: 'system' }, detail: `${b.courtName} reservada` });
      }
      const recs = (await cRef.collection('recoveries').where('searchId', '==', s.id).get()).docs.map((x) => x.data() as RecoveryRecord);
      extra.recoveredAmount = recs.filter((r) => r.status !== 'voided').reduce((a, r) => a + (r.amountRecovered || 0), 0);
    } else if (s.status === 'unfilled' || s.status === 'cancelled') {
      outcome = s.endReason === 'taken' ? 'taken' : 'unfilled';
      actions.push({ at: nowDate.toISOString(), what: 'closed', actor: { kind: 'system' }, detail: outcome === 'taken' ? 'Reservaron la cancha' : 'Sin completar' });
    }
    // Todo en orden de hora: lo nuevo siempre queda al final (así el registro En vivo no repite líneas).
    actions.sort((a, b) => a.at.localeCompare(b.at));
    const sameActions = actions.length === d.actions.length;
    if (outcome === 'pending' && sameActions) continue;
    const next: AgentDecision = { ...d, ...extra, chosenUids: chosen, actions, outcome };
    next.explanation = explicarDecision(next, today);
    await dd.ref.set({ ...next, updatedAt: now() });
    changed++;
    // Registro "En vivo": una línea por cada acción nueva.
    for (let k = d.actions.length; k < actions.length; k++) {
      const a = actions[k];
      const filledSoFar = actions.slice(0, k + 1).filter((x) => x.what === 'seat_won').length;
      const text =
        a.what === 'seat_won' ? `${a.actor.name} se sumó${a.detail ? ` ${a.detail}` : ''} (${filledSoFar}/${s.seatsNeeded})`
          : a.what === 'declined' ? `${a.actor.name} no puede${a.detail ? ` (${a.detail})` : ''}`
            : a.what === 'wave_sent' ? a.detail ?? 'Nueva tanda'
              : a.what === 'booking_confirmed' ? `${s.courtName} ${formatMinutes(s.startMinute)} reservada · candado OK${extra.recoveredAmount ? ` · +$${extra.recoveredAmount.toLocaleString('es-UY')} recuperado` : ''}`
                : a.what === 'closed' ? (outcome === 'taken' ? 'Reservaron la cancha: búsqueda apagada' : 'Búsqueda cerrada sin completar')
                  : a.detail ?? '';
      await feed(clubId, { id: `${d.id}_${k}`, at: a.at, actor: a.actor.kind, ...(a.actor.uid ? { uid: a.actor.uid } : {}), ...(a.actor.name ? { name: a.actor.name } : {}), text, decisionId: d.id });
    }
  }
  return changed;
}

// -----------------------------------------------------------------------------
// Indicadores del Panel en vivo
// -----------------------------------------------------------------------------

function mondayOf(dateISO: string): string {
  const dow = getDayOfWeekFromISO(dateISO);
  return addDaysISO(dateISO, -((dow + 6) % 7));
}

export async function updateLiveKpis(clubId: string, nowDate = new Date()) {
  const cRef = db.doc(`clubs/${clubId}`);
  const club = (await cRef.get()).data() as Club | undefined;
  if (!club) return null;
  const today = isoDate(nowDate);
  const monday = mondayOf(today);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i));
  const startOfDay = new Date(`${today}T00:00:00`).toISOString();
  const [courts, bookings, recs, invites, searches, decisions] = await Promise.all([
    cRef.collection('courts').get(),
    cRef.collection('bookings').where('date', '>=', monday).where('date', '<=', weekDates[6]).get(),
    cRef.collection('recoveries').where('date', '>=', `${today.slice(0, 7)}-01`).get(),
    cRef.collection('fillInvites').where('sentAt', '>=', startOfDay).get(),
    cRef.collection('fillSearches').where('openedAt', '>=', startOfDay).get(),
    cRef.collection('agentDecisions').where('slot.date', '>=', today).get(),
  ]);
  const decs = decisions.docs.map((d) => d.data() as AgentDecision);
  const k = computeLiveKpis({
    today,
    weekDates,
    openMinute: club.openHour * 60,
    closeMinute: club.closeHour * 60,
    activeCourts: courts.docs.filter((d) => d.get('active') !== false).length,
    bookings: bookings.docs.map((d) => d.data() as Booking),
    recoveries: recs.docs.map((d) => d.data() as RecoveryRecord),
    invites: invites.docs.map((d) => d.data() as FillInvite),
    searches: searches.docs.map((d) => d.data() as FillSearch),
    secondsToFill: decs.filter((d) => d.outcome === 'filled' && typeof d.secondsToFill === 'number').map((d) => d.secondsToFill!),
    agentDecisionsToday: decs.filter((d) => tsToISO((d as unknown as { createdAt?: unknown }).createdAt, '') >= startOfDay).length,
  });
  await cRef.collection('kpis').doc('live').set({ ...k, updatedAt: now() });
  return k;
}

// -----------------------------------------------------------------------------
// Pedido de un jugador ("Quiero jugar hoy a las 19", por WhatsApp o la app)
// -----------------------------------------------------------------------------

export type PedidoResultado =
  | { status: 'joined'; searchId: string; courtName: string; date: string; startMinute: number; seatsFilled: number; seatsNeeded: number; opened: boolean; invited: number; quiet: boolean }
  | { status: 'busy' | 'no_slot' | 'few_players' | 'not_member'; detail?: string };

/**
 * El agente atiende el pedido de un jugador en una franja: 1) si ya hay un turno libre buscando gente de su
 * categoría en esa franja, lo suma; 2) si no, elige la primera cancha libre de la franja con al menos 3 jugadores
 * compatibles, abre la búsqueda (las mismas reglas del agente: tandas, topes, silencio de 23 a 8) y lo deja adentro.
 * Nunca lo pone en dos lugares a la vez (claimSeat lo vuelve a controlar dentro de la transacción).
 */
export async function pedirPartido(p: {
  clubId: string;
  uid: string;
  date: string;
  fromMinute: number;
  toMinute: number;
  channel: 'whatsapp' | 'app';
  nowDate?: Date;
}): Promise<PedidoResultado> {
  const nowDate = p.nowDate ?? new Date();
  const cRef = db.doc(`clubs/${p.clubId}`);
  const [clubSnap, memberSnap] = await Promise.all([cRef.get(), cRef.collection('memberships').doc(p.uid).get()]);
  if (!clubSnap.exists || !memberSnap.exists) return { status: 'not_member' };
  const club = { ...(clubSnap.data() as Club), id: p.clubId };
  const me = memberSnap.data() as ClubMembership;
  const today = isoDate(nowDate);
  const slots = generateDaySlots(club).filter(
    (s) => s.startMinute >= p.fromMinute && s.startMinute < p.toMinute && minutesUntil(p.date, s.startMinute, nowDate) >= MIN_LEAD_MINUTES + 15
  );
  if (!slots.length) return { status: 'no_slot', detail: 'Ya no quedan turnos con tiempo para armar en esa franja.' };

  const [bookingsSnap, searchesSnap, myPendingSnap] = await Promise.all([
    cRef.collection('bookings').where('date', '==', p.date).get(),
    cRef.collection('fillSearches').where('date', '==', p.date).get(),
    cRef.collection('proposedMatches').where('playerUids', 'array-contains', p.uid).get(),
  ]);
  const bookings = bookingsSnap.docs.map((d) => d.data() as Booking);
  const searches = searchesSnap.docs.map((d) => d.data() as FillSearch);
  const myPending = myPendingSnap.docs.map((d) => d.data() as ProposedMatchLite).filter((m) => m.date === p.date && m.status !== 'cancelled');
  const imBusy = (start: number, end: number) =>
    bookings.some((b) => overlaps(b, start, end) && (b.playerUids ?? []).includes(p.uid)) || myPending.some((m) => m.startMinute < end && m.endMinute > start);

  const join = async (searchId: string, opened: boolean, invited: number): Promise<PedidoResultado> => {
    const iRef = cRef.collection('fillInvites').doc(`${searchId}_${p.uid}`);
    const s0 = (await cRef.collection('fillSearches').doc(searchId).get()).data() as FillSearch;
    if (!(await iRef.get()).exists) {
      const inv: FillInvite = {
        id: `${searchId}_${p.uid}`, clubId: p.clubId, searchId, uid: p.uid, wave: 0, date: s0.date, startMinute: s0.startMinute,
        endMinute: s0.endMinute, courtName: s0.courtName, pricePerPlayer: s0.pricePerPlayer, status: 'sent', countsForCap: false,
        sentAt: nowDate.toISOString(), channel: p.channel,
      };
      await iRef.set({ ...inv, createdAt: now(), updatedAt: now() });
    }
    const r: ClaimResult = await claimSeat({ clubId: p.clubId, searchId, uid: p.uid, nowDate });
    if (r !== 'won') return { status: r === 'busy' ? 'busy' : 'no_slot', detail: r };
    await iRef.set({ channel: p.channel }, { merge: true });
    const s = (await cRef.collection('fillSearches').doc(searchId).get()).data() as FillSearch;
    return { status: 'joined', searchId, courtName: s.courtName, date: s.date, startMinute: s.startMinute, seatsFilled: s.seatsFilled, seatsNeeded: s.seatsNeeded, opened, invited, quiet: isQuietHour(nowDate) };
  };

  // 1) Un turno libre que ya está buscando gente de su categoría en esa franja.
  const abierto = searches
    .filter((s) => s.kind === 'free_slot' && s.status === 'searching' && s.seatsFilled < s.seatsNeeded)
    .filter((s) => slots.some((x) => x.startMinute === s.startMinute))
    .filter((s) => (s.minCategory ?? 1) <= me.category && me.category <= (s.maxCategory ?? 7) && genderFits(s.modality, s.genderNeeded, me.gender))
    .filter((s) => !s.filledUids.includes(p.uid) && !imBusy(s.startMinute, s.endMinute))
    .sort((a, b) => b.seatsFilled - a.seatsFilled || a.startMinute - b.startMinute)[0];
  if (abierto) return join(abierto.id, false, 0);

  // 2) Abrir un turno libre nuevo con el jugador adentro.
  const courts = (await cRef.collection('courts').get()).docs
    .map((d) => ({ ...(d.data() as Court), id: d.id }))
    .filter((c) => c.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  const ctx = await loadSlotContext(p.clubId, club, p.date);
  const gap = club.fillMaxGap ?? 1;
  const windows: { min: number; max: number }[] = [];
  for (let k = 0; k <= gap; k++) {
    const min = Math.max(1, me.category - k);
    const max = Math.min(7, min + gap);
    if (min <= me.category && me.category <= max && !windows.some((w) => w.min === min && w.max === max)) windows.push({ min, max });
  }
  const own: Modality = me.gender === 'femenino' ? 'femenino' : me.gender === 'masculino' ? 'masculino' : 'mixto';
  let sawBusy = false;
  let best = 0;
  for (const slot of slots) {
    if (imBusy(slot.startMinute, slot.endMinute)) { sawBusy = true; continue; }
    const court = courts.find((c) => !bookings.some((b) => b.courtId === c.id && overlaps(b, slot.startMinute, slot.endMinute)) && !liveFreeSlotSearch(searches, c.id, slot.startMinute, slot.endMinute));
    if (!court) continue;
    let pick: { modality: Modality; window: { min: number; max: number }; list: ReturnType<typeof ranked> } | null = null;
    for (const modality of own === 'mixto' ? (['mixto'] as Modality[]) : ([own, 'mixto'] as Modality[])) {
      for (const window of windows) {
        const list = ranked(ctx, { date: p.date, startMinute: slot.startMinute, endMinute: slot.endMinute, modality, nowDate, window }).filter((c) => c.uid !== p.uid);
        if (!pick || list.length > pick.list.length) pick = { modality, window, list };
      }
      if (pick && pick.list.length >= 3) break;
    }
    best = Math.max(best, pick?.list.length ?? 0);
    if (!pick || pick.list.length < 3) continue;
    const auto = minutesUntil(p.date, slot.startMinute, nowDate) >= AUTO_CLOSE_BEFORE_MIN + 15;
    let r: Awaited<ReturnType<typeof openFreeSlot>>;
    try {
      r = await openFreeSlot({ clubId: p.clubId, courtId: court.id, date: p.date, startMinute: slot.startMinute, modality: pick.modality, discountPct: 0, staffUid: AUTO_FILL_UID, nowDate, auto, window: pick.window });
    } catch {
      continue; // se ocupó justo ahora: prueba el próximo turno
    }
    const s = (await cRef.collection('fillSearches').doc(r.searchId).get()).data() as FillSearch;
    const at = nowDate.toISOString();
    const id = `dec_${r.searchId}`;
    const candidates: AgentCandidate[] = pick.list.slice(0, MAX_SAVED_CANDIDATES).map((c, i) => ({
      uid: c.uid, name: c.displayName, category: c.category, score: pick!.list.length - i, virtual: isVirtual(c.uid),
      parts: { diasSinJugar: c.daysSincePlayed, distanciaCategoria: c.catDistance, avisosSemana: c.weekCount, faltas: c.noShows, pedido: c.hasRequest ? 1 : 0 },
    }));
    const d: AgentDecision = {
      id, clubId: p.clubId, kind: 'free_slot', trigger: 'player_request',
      requestedBy: { uid: p.uid, name: me.displayName, channel: p.channel },
      slot: { courtId: court.id, courtName: court.name, date: p.date, startMinute: slot.startMinute, endMinute: slot.endMinute },
      window: { minCategory: pick.window.min, maxCategory: pick.window.max, modality: pick.modality },
      candidates, candidateCount: pick.list.length, minCandidates: 3, chosenUids: s.invitedUids.filter((u) => u !== p.uid),
      actions: [
        { at, what: 'search_opened', actor: { kind: 'human', uid: p.uid, name: me.displayName }, detail: `Pedido${p.channel === 'whatsapp' ? ' por WhatsApp' : ''} · ${rangoCategorias(pick.window.min, pick.window.max)} · ${pick.list.length} candidatos` },
      ],
      outcome: 'pending', searchId: r.searchId, explanation: '',
    };
    d.explanation = explicarDecision(d, today);
    await cRef.collection('agentDecisions').doc(id).set({ ...d, createdAt: now(), updatedAt: now() });
    await feed(p.clubId, { id: `${id}_0`, at, actor: 'human', uid: p.uid, name: me.displayName, text: `${me.displayName} pidió partido${p.channel === 'whatsapp' ? ' por WhatsApp' : ''} → abrí ${court.name} ${formatMinutes(slot.startMinute)} (${rangoCategorias(pick.window.min, pick.window.max)})`, decisionId: id });
    return join(r.searchId, true, s.invitedUids.filter((u) => u !== p.uid).length);
  }
  if (sawBusy && best === 0) return { status: 'busy' };
  if (best > 0) return { status: 'few_players', detail: String(best) };
  return { status: 'no_slot' };
}

type ProposedMatchLite = { date: string; startMinute: number; endMinute: number; status: string };

/** De una lista de franjas, deja las que tienen lugar: una cancha libre o un turno libre buscando gente (para no ofrecer franjas vacías). */
export async function franjasConLugar<T extends { date: string; fromMinute: number; toMinute: number }>(clubId: string, franjas: T[], nowDate = new Date()): Promise<T[]> {
  if (!franjas.length) return [];
  const cRef = db.doc(`clubs/${clubId}`);
  const club = { ...((await cRef.get()).data() as Club), id: clubId };
  const courts = (await cRef.collection('courts').get()).docs.map((d) => ({ ...(d.data() as Court), id: d.id })).filter((c) => c.active !== false);
  const slots = generateDaySlots(club);
  const byDate = new Map<string, { bookings: Booking[]; searches: FillSearch[] }>();
  for (const date of [...new Set(franjas.map((f) => f.date))]) {
    const [b, s] = await Promise.all([cRef.collection('bookings').where('date', '==', date).get(), cRef.collection('fillSearches').where('date', '==', date).get()]);
    byDate.set(date, { bookings: b.docs.map((d) => d.data() as Booking), searches: s.docs.map((d) => d.data() as FillSearch) });
  }
  return franjas.filter((f) => {
    const { bookings, searches } = byDate.get(f.date)!;
    return slots.some((sl) => {
      if (sl.startMinute < f.fromMinute || sl.startMinute >= f.toMinute || minutesUntil(f.date, sl.startMinute, nowDate) < MIN_LEAD_MINUTES + 15) return false;
      if (searches.some((s) => s.kind === 'free_slot' && s.status === 'searching' && s.startMinute === sl.startMinute && s.seatsFilled < s.seatsNeeded)) return true;
      return courts.some((c) => !bookings.some((b) => b.courtId === c.id && overlaps(b, sl.startMinute, sl.endMinute)) && !liveFreeSlotSearch(searches, c.id, sl.startMinute, sl.endMinute));
    });
  });
}
