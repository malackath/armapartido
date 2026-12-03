// Pruebas puras de la demo comercial: 150 jugadores (JG), club Rambla (RB), respuestas virtuales (DV),
// explicación de decisiones (EX) e indicadores (KP). Uso: npx tsx scripts/test-demo-agente.ts
import { buildVirtualPlayers, CATEGORY_SHARE, isVirtualUid } from '../src/demo/escenarios/jugadores';
import { buildRamblaWorld, DEMO_SCENARIOS, RAMBLA_CLUB_ID, RAMBLA_PEDIDO_SLOT, targetSlot, ramblaClub } from '../src/demo/escenarios/rambla';
import { slotInBands } from '../functions/src/autofill';
import { DEFAULT_VIRTUAL, virtualAnswer } from '../src/demo/escenarios/virtuales';
import { explicarDecision } from '../src/lib/explicarDecision';
import { computeLiveKpis, median } from '../src/lib/indicadores';
import type { AgentDecision } from '../src/types/demo';
import type { Booking } from '../src/types/padel';

let ok = 0, fail = 0;
const check = (cond: boolean, msg: string) => {
  console.log(`${cond ? 'OK  ' : 'FALLA'} ${msg}`);
  cond ? ok++ : fail++;
};

// ---------- JG: jugadores ----------
const a = buildVirtualPlayers(42), b = buildVirtualPlayers(42), c = buildVirtualPlayers(7);
check(a.length === 150 && a.every((p) => isVirtualUid(p.uid)), 'JG1 150 jugadores demo-v001…v150');
check(JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) !== JSON.stringify(c), 'JG2 misma semilla = mismos jugadores; otra semilla cambia');
const byCat = [1, 2, 3, 4, 5, 6, 7].map((k) => a.filter((p) => p.category === k).length);
check(byCat.every((n, i) => Math.abs(n - (CATEGORY_SHARE[i] * 150) / 100) <= 2), `JG3 categorías según la distribución (${byCat.join('/')})`);
const masc = a.filter((p) => p.gender === 'masculino').length;
check(masc > 75 && masc < 115, `JG4 género cerca de 62 % masculino (${masc})`);
check(new Set(a.map((p) => p.displayName)).size === 150, 'JG5 nombres sin repetir');
check(a.every((p) => p.friends.every((f) => f !== p.uid)) && a.filter((p) => p.avoidUids.length).length <= 20, 'JG6 amigos sin uno mismo y "prefiero no" en pocos');
const silent = a.filter((p) => p.silent).length;
check(silent >= 5 && silent <= 30, `JG7 alrededor de 10 % no contesta nunca (${silent})`);

// ---------- RB: club Rambla ----------
const humans = { dueno: 'u_dueno', mostrador: 'u_mostrador', jugador: 'u_ber' };
const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m); // jueves 3/12
for (const sc of DEMO_SCENARIOS) {
  const w = buildRamblaWorld({ humans, scenario: sc, seed: 42, now: at(15, 10) });
  const outside = w.docs.filter((d) => !d.path.startsWith(`clubs/${RAMBLA_CLUB_ID}`) && !/^users\/demo-v\d{3}(\/friends\/demo-v\d{3})?$/.test(d.path));
  check(outside.length === 0, `RB1 [${sc}] solo escribe en el club Rambla y en los virtuales (fuera: ${outside.length})`);
  const bookings = w.docs.filter((d) => d.path.includes('/bookings/')).map((d) => d.data as unknown as Booking).filter((x) => x.status === 'confirmed');
  const keyCourt = new Set<string>();
  let dupCourt = 0, dupPlayer = 0;
  const playerAt = new Set<string>();
  for (const bk of bookings) {
    const k = `${bk.courtId}_${bk.date}_${bk.startMinute}`;
    if (keyCourt.has(k)) dupCourt++;
    keyCourt.add(k);
    for (const u of bk.playerUids) {
      const pk = `${u}_${bk.date}_${bk.startMinute}`;
      if (playerAt.has(pk)) dupPlayer++;
      playerAt.add(pk);
    }
  }
  check(dupCourt === 0 && dupPlayer === 0, `RB2 [${sc}] ni canchas dobles ni jugadores en dos canchas a la vez (${dupCourt}/${dupPlayer})`);
  const locks = w.docs.filter((d) => d.path.includes('/slotLocks/')).length;
  const liveFuture = bookings.filter((x) => x.date >= '2026-12-03').length;
  check(locks === liveFuture, `RB3 [${sc}] cada reserva viva desde hoy tiene su candado (${locks}/${liveFuture})`);
}
const base = buildRamblaWorld({ humans, scenario: 'base', seed: 42, now: at(15, 10) });
const b2 = buildRamblaWorld({ humans, scenario: 'base', seed: 42, now: at(15, 10) });
check(JSON.stringify(base.docs) === JSON.stringify(b2.docs), 'RB4 mismo escenario + semilla + hora = mismos documentos');
const lead = (base.target?.startMinute ?? 0) - (15 * 60 + 10);
check(!!base.target && base.target.date === '2026-12-03' && lead >= 150 && lead <= 240, `RB5 turno del guion hoy, dentro de 2,5 a 4 h (${base.target?.date} ${base.target?.startMinute})`);
const bk = base.docs.filter((d) => d.path.includes('/bookings/')).map((d) => d.data as unknown as Booking);
const tgt = base.target!;
check(!bk.some((x) => x.courtId === 'cancha_3' && x.date === tgt.date && x.startMinute === tgt.startMinute && x.status === 'confirmed'), 'RB6 la Cancha 3 está libre en el turno del guion');
const berGames = bk.filter((x) => x.playerUids.includes('u_ber')).map((x) => x.date);
check(berGames.length === 1 && berGames[0] === '2026-11-21', `RB7 Ber jugó una sola vez, hace 12 días (${berGames.join(',')})`);
check(!!base.dropAfterLoad && !!base.cancelCandidate, 'RB8 el escenario base deja un partido 4/4 para bajar a uno y otro para "Simular cancelación"');
const late = targetSlot(ramblaClub('x', 1), '2026-12-03', 22 * 60);
check(late.date === '2026-12-04' && late.startMinute >= 17 * 60, `RB9 a la noche el turno del guion pasa a mañana a la tarde (${late.date} ${late.startMinute})`);
const club = base.docs.find((d) => d.path === `clubs/${RAMBLA_CLUB_ID}`)!.data as Record<string, any>;
check(club.isDemo === true && club.agent?.enabled === true && club.slug === 'rambla', 'RB10 club marcado demo, con el agente encendido y slug rambla');
const mems = base.docs.filter((d) => d.path.includes('/memberships/')).map((d) => d.data as Record<string, any>);
check(mems.find((m) => m.uid === 'u_dueno')?.role === 'admin' && mems.find((m) => m.uid === 'u_mostrador')?.role === 'staff' && mems.find((m) => m.uid === 'u_ber')?.category === 5, 'RB11 dueña admin, encargado staff y Ber en 5ta');
check(!base.docs.some((d) => d.path === 'users/u_ber' || d.path === 'users/u_dueno'), 'RB12 no toca los perfiles de las cuentas de entrada (Los Jacarandás igual)');
{
  const todayB = base.target!.date;
  const libre = !base.docs.some((d) => d.path.includes('/bookings/') && (d.data as any).date === todayB && (d.data as any).courtId === RAMBLA_PEDIDO_SLOT.courtId && (d.data as any).startMinute === RAMBLA_PEDIDO_SLOT.startMinute && (d.data as any).status !== 'cancelled');
  check(libre && !slotInBands(club.agent.bands, todayB, RAMBLA_PEDIDO_SLOT.startMinute) && slotInBands(club.agent.bands, todayB, base.target!.startMinute), 'RB13 el base deja la Cancha 2 a las 21:30 libre y fuera de la franja del agente, para los pedidos por WhatsApp');
}

// ---------- DV: virtuales ----------
const pl = a[0];
const r1 = virtualAnswer(pl, 'fs_1_demo-v001', 20 * 60, DEFAULT_VIRTUAL);
const r2 = virtualAnswer(pl, 'fs_1_demo-v001', 20 * 60, DEFAULT_VIRTUAL);
check(JSON.stringify(r1) === JSON.stringify(r2), 'DV1 misma invitación + semilla = misma respuesta');
check(virtualAnswer({ ...pl, silent: true }, 'x', 600, DEFAULT_VIRTUAL).kind === 'silent', 'DV2 el que nunca contesta no contesta');
let acc = 0, dec = 0, sil = 0;
for (let i = 0; i < 400; i++) {
  const r = virtualAnswer({ acceptRate: 0.6, silent: false, delaySeconds: 30, avoidHours: [] }, `inv${i}`, 600, DEFAULT_VIRTUAL);
  r.kind === 'accept' ? acc++ : r.kind === 'decline' ? dec++ : sil++;
}
check(acc > 180 && acc < 300 && sil > 15 && sil < 70, `DV3 con 65 % de aceptación y 10 % sin contestar: ${acc} sí, ${dec} no, ${sil} sin respuesta de 400`);
const delays = Array.from({ length: 50 }, (_, i) => virtualAnswer({ acceptRate: 0.9, silent: false, delaySeconds: 30, avoidHours: [] }, `d${i}`, 600, { ...DEFAULT_VIRTUAL, noAnswerRate: 0 })).map((r) => (r as { afterSeconds: number }).afterSeconds);
check(delays.every((d) => d >= 15 && d <= 60), 'DV4 demoras dentro de 15 a 60 s');

// ---------- EX: explicación ----------
const dec0: AgentDecision = {
  id: 'dec_x', clubId: 'rambla_padel', kind: 'free_slot', trigger: 'clock',
  slot: { courtId: 'cancha_3', courtName: 'Cancha 3', date: '2026-12-03', startMinute: 18 * 60 + 30, endMinute: 20 * 60 },
  window: { minCategory: 5, maxCategory: 6, modality: 'masculino' },
  candidates: [
    { uid: 'u_ber', name: 'Martín Silva', category: 5, score: 10, virtual: false, parts: { diasSinJugar: 12 } },
    { uid: 'demo-v001', name: 'Paula Martínez', category: 6, score: 9, virtual: true, parts: { diasSinJugar: 9 } },
    { uid: 'demo-v002', name: 'Gonzalo Viera', category: 6, score: 0, virtual: true, parts: {}, excludedBecause: 'busy' },
    { uid: 'demo-v003', name: 'Hernán Silveira', category: 5, score: 0, virtual: true, parts: {}, excludedBecause: 'busy' },
    { uid: 'demo-v004', name: 'Ana', category: 5, score: 0, virtual: true, parts: {}, excludedBecause: 'cap' },
  ],
  candidateCount: 14, minCandidates: 6, chosenUids: ['u_ber', 'demo-v001'], actions: [], outcome: 'pending', explanation: '',
};
const t0 = explicarDecision(dec0, '2026-12-03');
check(t0.includes('Cancha 3, hoy 18:30') && t0.includes('14 jugadores') && t0.includes('5ta a 6ta') && t0.includes('mínimo 6'), 'EX1 dice qué turno, cuántos candidatos, la ventana y el mínimo');
check(t0.includes('Martín 12 días') && t0.includes('a 2 porque ya juegan a esa hora') && t0.includes('a 1 porque llegó a su tope'), 'EX2 dice a quién avisó primero y por qué dejó afuera a otros (solo con datos guardados)');
const filled: AgentDecision = {
  ...dec0, outcome: 'filled', secondsToFill: 260, bookingId: 'b1', lockId: 'cancha_3_2026-12-03_1110', recoveredAmount: 2400,
  actions: [
    { at: '1', what: 'seat_won', actor: { kind: 'human', uid: 'u_ber', name: 'Martín Silva' } },
    { at: '2', what: 'seat_won', actor: { kind: 'virtual', uid: 'demo-v001', name: 'Paula Martínez' } },
    { at: '3', what: 'declined', actor: { kind: 'virtual', uid: 'demo-v009', name: 'X' } },
  ],
};
const t1 = explicarDecision(filled, '2026-12-03');
check(t1.includes('Se completó en 4 min 20 s') && t1.includes('Martín (con cuenta)') && t1.includes('Paula (virtual)') && t1.includes('$ 2.400') && t1.includes('cancha_3_2026-12-03_1110'), 'EX3 al completarse: tiempo, quiénes (virtual o con cuenta), candado y recuperado');
const sk = explicarDecision({ ...dec0, kind: 'skipped', outcome: 'skipped', skipReason: 'few_players', candidateCount: 3 }, '2026-12-03');
check(sk.includes('no abrí') && sk.includes('3 jugadores') && sk.includes('al menos 6'), 'EX4 explica por qué no abrió');

// ---------- KP: indicadores ----------
const B = (o: Partial<Booking>): Booking => ({ id: 'b', clubId: 'c', courtId: 'c1', courtName: 'C1', date: '2026-12-03', startMinute: 480, endMinute: 570, type: 'direct', status: 'confirmed', createdByUid: 'u', playerUids: [], guestName: '', totalPrice: 0, paidAmount: 0, paymentMethod: 'club', paymentStatus: 'pending', holdExpiresAt: '', ...o });
const k = computeLiveKpis({
  today: '2026-12-03', weekDates: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'],
  openMinute: 480, closeMinute: 1440, activeCourts: 4,
  bookings: [B({}), B({ courtId: 'c2', type: 'matched' }), B({ status: 'cancelled' }), B({ date: '2026-12-01' })],
  recoveries: [
    { amountRecovered: 600, status: 'counted', date: '2026-12-03' }, { amountRecovered: 600, status: 'pending', date: '2026-12-03' },
    { amountRecovered: 600, status: 'voided', date: '2026-12-03' }, { amountRecovered: 1000, status: 'counted', date: '2026-12-01' },
  ] as never,
  invites: [{ status: 'won' }, { status: 'won' }, { status: 'declined' }, { status: 'expired' }, { status: 'sent' }] as never,
  searches: [{ status: 'filled' }, { status: 'unfilled' }, { status: 'searching' }, { status: 'cancelled', auto: true }] as never,
  secondsToFill: [100, 300, 200], agentDecisionsToday: 5,
});
check(k.occupancyPct === Math.round((180 / (960 * 4)) * 100), `KP1 ocupación de hoy con reservas confirmadas (${k.occupancyPct} %)`);
check(k.recoveredAmountToday === 600 && k.recoveredAmountPendingToday === 600 && k.recoveredAmountMonth === 1600, 'KP2 recuperado: solo los contados (y aparte los que faltan jugar)');
check(k.invitesSent === 5 && k.invitesWon === 2 && k.invitesDeclined === 1 && k.invitesNoAnswer === 1 && k.fillRatePct === 33, 'KP3 efectividad de invitaciones y de búsquedas cerradas');
check(k.medianSecondsToFill === 200 && median([1, 2, 3, 4]) === 3 && k.matchesGeneratedToday === 1 && k.agentDecisionsToday === 5, 'KP4 mediana, partidos generados y decisiones del día');

console.log(`\n${ok} OK, ${fail} fallas`);
process.exit(fail ? 1 : 0);
