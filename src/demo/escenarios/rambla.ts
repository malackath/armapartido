// Club Rambla Pádel (ficticio): club aislado de la demo comercial (DEMO_PLAN §2–§5).
// Arma todos los documentos del club para un escenario, relativo a "ahora", con semilla fija.
// Puro: no escribe nada. Lo usa la callable demoEscenarioCargar (servidor) para borrar y volver a cargar.
import type { AvailabilityWindow, Booking, Club, ClubMembership, ClubRole, Court, Gender, ProposedMatch, UserProfile } from '../../types/padel';
import type { AgentConfig, DemoConfig, DemoScenario } from '../../types/demo';
import { addDaysISO, calculateSlotPrice, generateDaySlots, getDayOfWeekFromISO } from '../../lib/padelUtils';
import { buildVirtualPlayers, rng, type VirtualPlayer } from './jugadores';

export const RAMBLA_CLUB_ID = 'rambla_padel';
export const RAMBLA_SLUG = 'rambla';
export const DEMO_SCENARIOS: DemoScenario[] = ['base', 'hora_pico', 'cancelacion', 'lluvia'];

/** Subcolecciones que el reinicio del club Rambla borra (además de lo que vuelve a escribir). */
export const RAMBLA_SUBCOLLECTIONS = [
  'courts', 'memberships', 'bookings', 'slotLocks', 'matchRequests', 'proposedMatches', 'fillSearches', 'fillInvites',
  'recoveries', 'notifications', 'agentDecisions', 'kpis', 'demoFeed', 'demo', 'autoFillRuns', 'standbys', 'gameResults',
  'categorySuggestions', 'waitlist', 'clients', 'payments', 'fixedPairs', 'fixedBookings', 'consumptions', 'cashDays',
];

/** Plazo mínimo para que el agente abra: 2 h de cierre de la búsqueda + 30 min para juntar 4. */
export const RAMBLA_MIN_LEAD = 150;

export interface RamblaHumans {
  dueno: string;
  mostrador: string;
  /** La cuenta con la que Ber juega en el iPhone ("Vos"). */
  jugador: string;
}

export interface RamblaDoc {
  path: string;
  data: Record<string, unknown>;
}

export interface RamblaWorld {
  docs: RamblaDoc[];
  /** Turno vacío del guion (Cancha 3), si el escenario lo tiene. */
  target?: { courtId: string; date: string; startMinute: number };
  /** Partido de mañana al que se le baja un jugador después de cargar (lo hace el servidor con dropFromMatch real). */
  dropAfterLoad?: { matchId: string; uid: string };
  /** Partido que el botón "Simular cancelación" usa primero. */
  cancelCandidate?: { matchId: string; uid: string };
}

const H = (h: number, m = 0) => h * 60 + m;
const SLOT = 90;

export const RAMBLA_COURTS: Court[] = [
  { id: 'cancha_1', clubId: RAMBLA_CLUB_ID, name: 'Cancha 1', roof: 'techada', surface: 'cristal', hasLights: true, active: true },
  { id: 'cancha_2', clubId: RAMBLA_CLUB_ID, name: 'Cancha 2', roof: 'techada', surface: 'cristal', hasLights: true, active: true },
  { id: 'cancha_3', clubId: RAMBLA_CLUB_ID, name: 'Cancha 3', roof: 'aire_libre', surface: 'cristal', hasLights: true, active: true },
  { id: 'cancha_4', clubId: RAMBLA_CLUB_ID, name: 'Cancha 4', roof: 'aire_libre', surface: 'muro', hasLights: true, active: true },
];

export const RAMBLA_AGENT: AgentConfig = {
  enabled: true,
  // Hasta las 21: el turno de las 21:30 lo deja para los pedidos de los jugadores (WhatsApp o la app).
  bands: [{ days: [0, 1, 2, 3, 4, 5, 6], fromMinute: H(8), toMinute: H(21) }],
  maxPerRun: 4,
  minCandidates: 6,
  minLeadMinutes: RAMBLA_MIN_LEAD,
};

/** Turno que el escenario base deja libre fuera de la franja del agente: lo abre un pedido ("quiero jugar a la noche"). */
export const RAMBLA_PEDIDO_SLOT = { courtId: 'cancha_2', startMinute: H(21) + 30 };

export function ramblaClub(ownerUid: string, horizonDays: 1 | 2): Club {
  return {
    id: RAMBLA_CLUB_ID,
    name: 'Club Rambla Pádel',
    slug: RAMBLA_SLUG,
    primaryColor: '#0a5761',
    accentColor: '#172123',
    address: 'Dirección ficticia (club de demostración)',
    neighborhood: 'Punta Gorda',
    city: 'Montevideo',
    lat: -34.897,
    lng: -56.068,
    ownerUid,
    slotDurationMinutes: SLOT,
    openHour: 8,
    closeHour: 24,
    basePrice: 1800,
    nightFromHour: 19,
    nightPrice: 2400,
    weekendPrice: 2200,
    cancellationHours: 6,
    maxNoShowsBeforeBlock: 3,
    mpEnabled: false,
    mpMode: 'full',
    mpDepositPercent: 30,
    subscriptionStatus: 'trial',
    monthlyPricePerCourt: 0,
    fillEnabled: true,
    fillMaxGap: 1,
    courtCount: 4,
    plan: 'estandar',
    active: true,
    isDemo: true,
    agent: { ...RAMBLA_AGENT, horizonDays },
  };
}

const ALL_DAY: AvailabilityWindow[] = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, startMinute: H(8), endMinute: H(24) }));

function covers(av: AvailabilityWindow[], date: string, start: number, end: number) {
  const dow = getDayOfWeekFromISO(date);
  return av.some((w) => w.dayOfWeek === dow && w.startMinute <= start && w.endMinute >= end);
}

/**
 * El turno vacío del guion: el primero de la grilla que empieza al menos `lead` minutos después de ahora (hoy o
 * mañana) y en el que hay gente para armarlo (`hayGente`, ver GENTE_TURNO_GUION). A media tarde de un día de semana
 * casi nadie puede (solo los "flexibles"): un club real tampoco esperaría llenar esa cancha.
 */
export function targetSlot(club: Club, today: string, nowMinute: number, lead = RAMBLA_MIN_LEAD, hayGente: (date: string, startMinute: number) => boolean = () => true): { date: string; startMinute: number } {
  const slots = generateDaySlots(club);
  const t = slots.find((s) => s.startMinute >= nowMinute + lead && s.startMinute < H(21) && hayGente(today, s.startMinute));
  if (t) return { date: today, startMinute: t.startMinute };
  // Tarde a la noche: el primer turno de la tarde de mañana (de día, fuera del silencio de 23 a 8).
  const tomorrow = addDaysISO(today, 1);
  const tomorrowStart = slots.find((s) => s.startMinute >= H(17) && hayGente(tomorrow, s.startMinute)) ?? slots.find((s) => s.startMinute >= H(17)) ?? slots[0];
  return { date: tomorrow, startMinute: tomorrowStart.startMinute };
}

/**
 * Cuántos jugadores tienen que poder a esa hora para elegirla como turno del guion (04/12/2026, ensayos de Ber):
 * virtuales del género de Martín, de su categoría o la de al lado hacia arriba (4ta y 5ta). Con menos, a esa hora los
 * que pueden son tan pocos que la ventana del motor depende de quién ya juega en las otras canchas, y Martín puede
 * quedar fuera de la 1ra tanda. El motor decide igual que siempre; esto solo elige qué cancha queda vacía.
 */
export const GENTE_TURNO_GUION = 16;

/**
 * Arma el club. `now` es la hora de Montevideo (el servidor corre con TZ America/Montevideo).
 * Las cuentas de entrada solo reciben su membresía en este club: su perfil (users/{uid}) no se toca,
 * así Los Jacarandás queda igual.
 */
export function buildRamblaWorld(p: { humans: RamblaHumans; scenario: DemoScenario; seed: number; now: Date }): RamblaWorld {
  const { humans, scenario, seed } = p;
  const today = `${p.now.getFullYear()}-${String(p.now.getMonth() + 1).padStart(2, '0')}-${String(p.now.getDate()).padStart(2, '0')}`;
  const nowMinute = p.now.getHours() * 60 + p.now.getMinutes();
  const r = rng(seed * 7919 + 13);
  const C = RAMBLA_CLUB_ID;
  const base = `clubs/${C}`;
  const docs: RamblaDoc[] = [];
  const put = (path: string, data: object) => docs.push({ path, data: { ...data } as Record<string, unknown> });

  const probe = ramblaClub(humans.dueno, 1);
  const virtualsForTarget = buildVirtualPlayers(seed);
  const hayGente = (date: string, start: number) =>
    virtualsForTarget.filter((v) => v.gender === 'masculino' && (v.category === 4 || v.category === 5) && covers(v.weeklyAvailability, date, start, start + SLOT)).length >= GENTE_TURNO_GUION;
  const target = scenario === 'base' || scenario === 'cancelacion' ? targetSlot(probe, today, nowMinute, RAMBLA_MIN_LEAD, hayGente) : undefined;
  const horizonDays: 1 | 2 = target && target.date !== today ? 2 : 1;
  const club = ramblaClub(humans.dueno, horizonDays);
  put(base, club);
  RAMBLA_COURTS.forEach((c) => put(`${base}/courts/${c.id}`, c));

  // ---------- Personas ----------
  const virtuals = buildVirtualPlayers(seed);
  const people: { uid: string; name: string; category: number; gender: Gender; role: ClubRole; av: AvailabilityWindow[]; v?: VirtualPlayer }[] = [
    { uid: humans.dueno, name: 'Sofía Rodríguez', category: 3, gender: 'femenino', role: 'admin', av: [] },
    { uid: humans.mostrador, name: 'Diego Fernández', category: 6, gender: 'masculino', role: 'staff', av: [] },
    // Ber juega en 5ta (D-03), puede todos los días de 8 a 24 y lleva 12 días sin jugar (lo elige el motor por eso).
    { uid: humans.jugador, name: 'Martín Silva', category: 5, gender: 'masculino', role: 'player', av: ALL_DAY },
    ...virtuals.map((v) => ({ uid: v.uid, name: v.displayName, category: v.category, gender: v.gender, role: 'player' as ClubRole, av: v.weeklyAvailability, v })),
  ];
  for (const per of people) {
    const m: ClubMembership = {
      uid: per.uid,
      clubId: C,
      displayName: per.name,
      role: per.role,
      category: per.category,
      gender: per.gender,
      preferredModality: per.v?.preferredModality ?? 'mixto',
      weeklyAvailability: per.av,
      noShowCount: 0,
      blocked: false,
      isDiscoverable: per.role === 'player',
      ...(per.v ? { courtSide: per.v.courtSide, hand: per.v.hand } : {}),
    };
    put(`${base}/memberships/${per.uid}`, m);
  }
  for (const v of virtuals) {
    const profile: UserProfile & Record<string, unknown> = {
      uid: v.uid,
      displayName: v.displayName,
      photoUrl: '',
      category: v.category,
      gender: v.gender,
      preferredModality: v.preferredModality,
      weeklyAvailability: v.weeklyAvailability,
      activeClubIds: [C],
      alertPrefs: v.alertPrefs,
      avoidUids: v.avoidUids,
      courtSide: v.courtSide,
      hand: v.hand,
      signupDone: true,
      virtual: true,
    };
    put(`users/${v.uid}`, profile);
    for (const f of v.friends) {
      const fr = virtuals.find((x) => x.uid === f)!;
      put(`users/${v.uid}/friends/${f}`, { uid: f, ownerUid: v.uid, displayName: fr.displayName, category: fr.category, gender: fr.gender, preferredModality: fr.preferredModality, primaryClubId: C, primaryClubName: club.name });
    }
  }

  // ---------- Reservas ----------
  const slots = generateDaySlots(club);
  const bookings: Booking[] = [];
  const matches: ProposedMatch[] = [];
  let n = 0;
  const busy = new Map<string, Set<string>>(); // `${date}_${start}` -> uids
  const nameOf = (uid: string) => people.find((x) => x.uid === uid)?.name ?? 'Jugador';
  const catOf = (uid: string) => people.find((x) => x.uid === uid)?.category ?? 5;
  const genOf = (uid: string) => people.find((x) => x.uid === uid)?.gender ?? 'masculino';

  /** Cuatro virtuales libres a esa hora, que pueden a esa hora, de categoría pareja (±1). */
  const pickFour = (date: string, start: number, include: string[] = []): string[] | null => {
    const key = `${date}_${start}`;
    const taken = busy.get(key) ?? new Set<string>();
    const pool = virtuals.filter((v) => !taken.has(v.uid) && !include.includes(v.uid) && covers(v.weeklyAvailability, date, start, start + SLOT));
    if (pool.length + include.length < 4) return null;
    const anchorCat = include.length ? catOf(include[0]) : pool[Math.floor(r() * pool.length)].category;
    const anchorGen = include.length ? genOf(include[0]) : r() < 0.62 ? 'masculino' : 'femenino';
    const fit = pool.filter((v) => Math.abs(v.category - anchorCat) <= 1 && (v.gender === anchorGen || v.preferredModality === 'mixto'));
    const src = fit.length + include.length >= 4 ? fit : pool;
    const out = [...include];
    const copy = [...src];
    while (out.length < 4 && copy.length) out.push(copy.splice(Math.floor(r() * copy.length), 1)[0].uid);
    return out.length === 4 ? out : null;
  };

  const addBooking = (date: string, courtId: string, start: number, uids: string[], opts: Partial<Booking> = {}): Booking => {
    const court = RAMBLA_COURTS.find((c) => c.id === courtId)!;
    const id = `rb_${date.replace(/-/g, '')}_${courtId.slice(-1)}_${start}_${++n}`;
    const total = calculateSlotPrice(club, date, start);
    const played = date < today || (date === today && start + SLOT <= nowMinute);
    const b: Booking = {
      id,
      clubId: C,
      courtId,
      courtName: court.name,
      date,
      startMinute: start,
      endMinute: start + SLOT,
      // Lo cargado por el escenario es reserva común: "partidos generados" cuenta solo lo que arma la app.
      type: 'direct',
      status: 'confirmed',
      createdByUid: uids[0] ?? humans.mostrador,
      playerUids: uids,
      guestName: '',
      totalPrice: total,
      paidAmount: played ? total : 0,
      paymentMethod: 'club',
      paymentStatus: played ? 'paid' : 'pending',
      holdExpiresAt: '',
      ...opts,
    };
    bookings.push(b);
    const key = `${date}_${start}`;
    if (!busy.has(key)) busy.set(key, new Set());
    for (const u of b.playerUids) busy.get(key)!.add(u);
    return b;
  };

  const fill = (date: string, start: number, courtId: string, odds: number) => {
    if (r() >= odds) return;
    const four = pickFour(date, start);
    if (four) addBooking(date, courtId, start, four);
  };

  // Historial de 4 semanas (para "días sin jugar", caras repetidas y ocupación de la semana).
  for (let d = -28; d < 0; d++) {
    const date = addDaysISO(today, d);
    const dow = getDayOfWeekFromISO(date);
    for (const s of slots) {
      const peak = s.startMinute >= H(18, 30) || dow === 0 || dow === 6;
      for (const c of RAMBLA_COURTS) fill(date, s.startMinute, c.id, peak ? 0.85 : 0.45);
    }
  }
  // Ber jugó hace 12 días (y no después): es el que lleva más días sin jugar de su categoría.
  {
    const date = addDaysISO(today, -12);
    const start = H(20);
    const key = `${date}_${start}`;
    const court = RAMBLA_COURTS.find((c) => !bookings.some((b) => b.date === date && b.startMinute === start && b.courtId === c.id))?.id ?? 'cancha_4';
    for (let i = bookings.length - 1; i >= 0; i--) {
      const b = bookings[i];
      if (b.date === date && b.startMinute === start && b.courtId === court) bookings.splice(i, 1);
    }
    busy.get(key)?.delete(humans.jugador);
    const mates = pickFour(date, start)?.filter((u) => catOf(u) >= 4 && catOf(u) <= 6).slice(0, 3) ?? [];
    addBooking(date, court, start, [humans.jugador, ...mates]);
  }

  // Hoy y mañana según el escenario.
  const tomorrow = addDaysISO(today, 1);
  const future = (date: string, start: number) => date > today || start >= nowMinute;
  let dropAfterLoad: RamblaWorld['dropAfterLoad'];
  let cancelCandidate: RamblaWorld['cancelCandidate'];

  const matchFor = (b: Booking): ProposedMatch => {
    const m: ProposedMatch = {
      id: `pm_${b.id}`,
      clubId: C,
      bookingId: b.id,
      courtId: b.courtId,
      courtName: b.courtName,
      date: b.date,
      startMinute: b.startMinute,
      endMinute: b.endMinute,
      modality: new Set(b.playerUids.map(genOf)).size > 1 ? 'mixto' : genOf(b.playerUids[0]),
      minCategory: Math.min(...b.playerUids.map(catOf)),
      maxCategory: Math.max(...b.playerUids.map(catOf)),
      pricePerPlayer: Math.round(b.totalPrice / 4),
      playerUids: b.playerUids,
      slots: b.playerUids.map((u) => ({ uid: u, displayName: nameOf(u), category: catOf(u), gender: genOf(u), status: 'accepted', paid: false, requestId: '' })),
      expiresAt: '',
      status: 'confirmed',
      createdByUid: 'system_clock',
    };
    b.type = 'matched';
    matches.push(m);
    return m;
  };

  for (const date of [today, tomorrow]) {
    for (const s of slots) {
      for (const c of RAMBLA_COURTS) {
        const start = s.startMinute;
        const isTarget = target && target.date === date && target.startMinute === start && c.id === 'cancha_3';
        if (isTarget) continue;
        if (scenario === 'base' && date === tomorrow && c.id === 'cancha_4' && start === H(20)) continue; // se arma abajo, siempre 4/4
        if (scenario === 'base' && c.id === RAMBLA_PEDIDO_SLOT.courtId && start === RAMBLA_PEDIDO_SLOT.startMinute && future(date, start)) continue;
        if (!future(date, start)) {
          fill(date, start, c.id, 0.7); // la mañana ya jugada
          continue;
        }
        const inHorizon = date === today || horizonDays === 2;
        if (scenario === 'lluvia' && c.roof === 'aire_libre' && date === today) {
          // Llovió: las canchas al aire libre quedaron vacías (las reservas se cancelaron).
          const four = pickFour(date, start);
          if (four) addBooking(date, c.id, start, four, { status: 'cancelled' });
          continue;
        }
        if (scenario === 'hora_pico' && date === today) {
          fill(date, start, c.id, 0.85);
          continue;
        }
        // base y cancelación: todo lo que mira el agente está ocupado, salvo el turno del guion.
        fill(date, start, c.id, inHorizon ? 1.01 : 0.6);
      }
    }
  }
  // Partido de 4 mañana en Cancha 4 a la noche: después de cargar se baja uno (dropFromMatch real) y queda 3/4.
  if (scenario === 'base') {
    const st = H(20);
    const four = pickFour(tomorrow, st);
    if (four) addBooking(tomorrow, 'cancha_4', st, four);
    const b = bookings.find((x) => x.date === tomorrow && x.courtId === 'cancha_4' && x.startMinute === st && x.status === 'confirmed');
    if (b && b.playerUids.length === 4) {
      const m = matchFor(b);
      dropAfterLoad = { matchId: m.id, uid: b.playerUids[3] };
    }
  }
  // Cancelación: el partido confirmado más próximo (dentro de 2 a 3 h) es el que se baja con el botón.
  if (scenario === 'cancelacion' && target) {
    const b = bookings.find((x) => x.date === target.date && x.startMinute === target.startMinute && x.courtId === 'cancha_1' && x.status === 'confirmed');
    if (b) {
      const m = matchFor(b);
      cancelCandidate = { matchId: m.id, uid: b.playerUids[1] };
    }
    // En este escenario la Cancha 3 también está ocupada: el foco es el reemplazo.
    const four = pickFour(target.date, target.startMinute);
    if (four) addBooking(target.date, 'cancha_3', target.startMinute, four);
  }
  // Para "Simular cancelación" en cualquier escenario: algún partido armado de mañana.
  if (!cancelCandidate) {
    const b = bookings.find((x) => x.date === tomorrow && x.status === 'confirmed' && x.playerUids.length === 4 && !matches.some((m) => m.bookingId === x.id) && x.startMinute >= H(17));
    if (b) {
      const m = matchFor(b);
      cancelCandidate = { matchId: m.id, uid: b.playerUids[2] };
    }
  }

  for (const b of bookings) {
    put(`${base}/bookings/${b.id}`, b);
    if (b.status === 'confirmed' && b.date >= today) {
      put(`${base}/slotLocks/${b.courtId}_${b.date}_${b.startMinute}`, {
        courtId: b.courtId, date: b.date, startMinute: b.startMinute, endMinute: b.endMinute, bookingId: b.id, status: 'confirmed', by: b.type === 'matched' ? 'match' : 'player',
      });
    }
  }
  for (const m of matches) put(`${base}/proposedMatches/${m.id}`, m);

  const config: DemoConfig & Record<string, unknown> = {
    scenario,
    seed,
    youUid: humans.jugador,
    virtual: { acceptRate: 0.65, noAnswerRate: 0.1, delaySeconds: [15, 60], seed, leaveSeatForYouSeconds: 180 },
    loadedAt: p.now.toISOString(),
    target: target ? { ...target, courtId: 'cancha_3' } : null,
  };
  put(`${base}/demo/config`, config);

  return { docs, target: target ? { ...target, courtId: 'cancha_3' } : undefined, dropAfterLoad, cancelCandidate };
}
