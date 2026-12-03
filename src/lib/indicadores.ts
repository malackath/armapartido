// Indicadores del Panel en vivo (API_CONTRACTS §2.6). Puro: el servidor junta los datos y llama a esto.
import type { Booking, FillInvite, FillSearch, RecoveryRecord } from '../types/padel';
import type { LiveKpis } from '../types/demo';

export interface KpiInput {
  today: string;
  /** Lunes a domingo de esta semana (AAAA-MM-DD), incluye hoy. */
  weekDates: string[];
  openMinute: number;
  closeMinute: number;
  activeCourts: number;
  bookings: Booking[];
  recoveries: RecoveryRecord[];
  /** Invitaciones mandadas hoy. */
  invites: FillInvite[];
  searches: FillSearch[];
  /** Segundos que tardó en llenarse cada búsqueda llena (de las decisiones). */
  secondsToFill: number[];
  agentDecisionsToday: number;
}

const live = (b: Booking) => b.status === 'confirmed';

function bookedMinutes(bookings: Booking[], date: string, open: number, close: number): number {
  let total = 0;
  for (const b of bookings) {
    if (b.date !== date || !live(b)) continue;
    total += Math.max(0, Math.min(b.endMinute, close) - Math.max(b.startMinute, open));
  }
  return total;
}

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function computeLiveKpis(p: KpiInput): Omit<LiveKpis, 'updatedAt'> {
  const dayMinutes = Math.max(0, p.closeMinute - p.openMinute) * p.activeCourts;
  const occToday = bookedMinutes(p.bookings, p.today, p.openMinute, p.closeMinute);
  const occWeek = p.weekDates.reduce((a, d) => a + bookedMinutes(p.bookings, d, p.openMinute, p.closeMinute), 0);
  const month = p.today.slice(0, 7);
  const counted = p.recoveries.filter((r) => r.status === 'counted');
  const todays = (d: string) => d === p.today;
  // El servidor pasa solo las invitaciones mandadas hoy.
  const invitesToday = p.invites;
  const closed = p.searches.filter((s) => s.status === 'filled' || s.status === 'unfilled' || (s.status === 'cancelled' && s.auto));
  return {
    date: p.today,
    occupancyPct: pct(occToday, dayMinutes),
    occupancyPctWeek: pct(occWeek, dayMinutes * p.weekDates.length),
    recoveredAmountToday: counted.filter((r) => todays(r.date)).reduce((a, r) => a + (r.amountRecovered || 0), 0),
    recoveredAmountPendingToday: p.recoveries.filter((r) => r.status === 'pending' && todays(r.date)).reduce((a, r) => a + (r.amountRecovered || 0), 0),
    recoveredAmountMonth: counted.filter((r) => r.date.startsWith(month)).reduce((a, r) => a + (r.amountRecovered || 0), 0),
    matchesGeneratedToday: p.bookings.filter((b) => b.date === p.today && b.type === 'matched' && live(b)).length,
    invitesSent: invitesToday.length,
    invitesWon: invitesToday.filter((i) => i.status === 'won').length,
    invitesDeclined: invitesToday.filter((i) => i.status === 'declined').length,
    invitesNoAnswer: invitesToday.filter((i) => i.status === 'expired').length,
    fillRatePct: pct(closed.filter((s) => s.status === 'filled').length, closed.length),
    medianSecondsToFill: median(p.secondsToFill),
    agentDecisionsToday: p.agentDecisionsToday,
  };
}
