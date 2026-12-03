import { HttpsError } from 'firebase-functions/v2/https';
import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import type { Booking, Club, ProposedMatch } from '../../src/types/padel';
import { busyUidsAt } from '../../src/lib/padelUtils';
import { db, now } from './admin';

export type SlotLockBy = 'player' | 'counter' | 'agent' | 'match';

export interface SlotLock {
  courtId: string;
  date: string;
  startMinute: number;
  endMinute: number;
  bookingId: string;
  status: 'held' | 'confirmed';
  by: SlotLockBy;
  createdAt: unknown;
}

type SafeBooking = Booking & Record<string, unknown>;

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/** Todos los inicios de la grilla que toca una reserva, incluso si empieza fuera de la grilla. */
export function slotLockStarts(club: Pick<Club, 'openHour' | 'closeHour' | 'slotDurationMinutes'>, booking: Pick<Booking, 'startMinute' | 'endMinute'>): number[] {
  const duration = club.slotDurationMinutes || 90;
  const first = Number.isFinite(club.openHour) ? club.openHour * 60 : 0;
  const close = Number.isFinite(club.closeHour) ? club.closeHour * 60 : 24 * 60;
  const starts: number[] = [];
  for (let start = first; start < close; start += duration) {
    if (overlaps(start, start + duration, booking.startMinute, booking.endMinute)) starts.push(start);
  }
  // Datos históricos o excepcionales fuera del horario del club igual reciben un candado estable.
  return starts.length ? starts : [booking.startMinute];
}

export function slotLockId(courtId: string, date: string, startMinute: number): string {
  return `${courtId}_${date}_${startMinute}`;
}

function lockRefs(clubId: string, club: Pick<Club, 'openHour' | 'closeHour' | 'slotDurationMinutes'>, booking: Pick<Booking, 'courtId' | 'date' | 'startMinute' | 'endMinute'>): DocumentReference[] {
  const locks = db.collection(`clubs/${clubId}/slotLocks`);
  return slotLockStarts(club, booking).map((start) => locks.doc(slotLockId(booking.courtId, booking.date, start)));
}

/**
 * Única escritura válida de una reserva viva en el servidor.
 * Las consultas, candados y la reserva quedan en la misma transacción.
 */
export async function reservarConCandadoEnTx(
  tx: Transaction,
  p: {
    club: Club;
    booking: SafeBooking;
    by: SlotLockBy;
    proposedMatchId?: string;
  }
): Promise<void> {
  const { club, booking } = p;
  const cRef = db.doc(`clubs/${club.id}`);
  const refs = lockRefs(club.id, club, booking);
  const [lockSnaps, sameCourt, sameDay, pendingSameDay] = await Promise.all([
    tx.getAll(...refs),
    tx.get(cRef.collection('bookings').where('courtId', '==', booking.courtId).where('date', '==', booking.date)),
    tx.get(cRef.collection('bookings').where('date', '==', booking.date)),
    tx.get(cRef.collection('proposedMatches').where('date', '==', booking.date)),
  ]);

  // Una importación vieja o una limpieza administrativa puede haber borrado/cancelado la reserva sin su lock.
  // Esos candados huérfanos se recuperan de forma segura dentro de esta misma transacción.
  const foreignBookingIds = [...new Set(
    lockSnaps
      .filter((s) => s.exists && s.get('bookingId') !== booking.id)
      .map((s) => s.get('bookingId') as string)
      .filter(Boolean)
  )];
  const foreignBookings = foreignBookingIds.length
    ? await tx.getAll(...foreignBookingIds.map((id) => cRef.collection('bookings').doc(id)))
    : [];
  const liveForeignIds = new Set(
    foreignBookings
      .filter((s) => s.exists && (s.get('status') === 'held' || s.get('status') === 'confirmed'))
      .map((s) => s.id)
  );
  const lockTaken = lockSnaps.some((s) => s.exists && s.get('bookingId') !== booking.id && liveForeignIds.has(s.get('bookingId')));
  const legacyTaken = sameCourt.docs.some((d) => {
    if (d.id === booking.id) return false;
    const b = d.data() as Booking;
    return (b.status === 'held' || b.status === 'confirmed') && overlaps(b.startMinute, b.endMinute, booking.startMinute, booking.endMinute);
  });
  if (lockTaken || legacyTaken) throw new HttpsError('already-exists', 'Ese turno se acaba de ocupar.');

  const bookings = sameDay.docs
    .filter((d) => d.id !== booking.id)
    .map((d) => ({ ...(d.data() as Booking), id: d.id }));
  const pending = pendingSameDay.docs
    .filter((d) => d.id !== p.proposedMatchId)
    .map((d) => ({ ...(d.data() as ProposedMatch), id: d.id }));
  const busy = busyUidsAt(bookings, pending, booking.date, booking.startMinute, booking.endMinute);
  if ((booking.playerUids ?? []).some((uid) => uid && busy.has(uid))) {
    throw new HttpsError('failed-precondition', 'Ya tenés un partido a esa hora.');
  }

  const lockStatus = booking.status === 'held' ? 'held' : 'confirmed';
  lockSnaps.forEach((snap, index) => {
    const lock: SlotLock = {
      courtId: booking.courtId,
      date: booking.date,
      startMinute: Number(refs[index].id.slice(refs[index].id.lastIndexOf('_') + 1)),
      endMinute: booking.endMinute,
      bookingId: booking.id,
      status: lockStatus,
      by: p.by,
      createdAt: snap.exists ? (snap.get('createdAt') ?? now()) : now(),
    };
    if (snap.exists) tx.set(refs[index], lock, { merge: true });
    else tx.create(refs[index], lock);
  });
  tx.set(cRef.collection('bookings').doc(booking.id), { ...booking, updatedAt: now(), ...(sameCourt.docs.some((d) => d.id === booking.id) ? {} : { createdAt: now() }) }, { merge: true });
}

export async function reservarConCandado(p: {
  club: Club;
  booking: SafeBooking;
  by: SlotLockBy;
  proposedMatchId?: string;
}): Promise<Booking> {
  await db.runTransaction((tx) => reservarConCandadoEnTx(tx, p));
  return p.booking;
}

/** Cancela y libera solamente los candados que pertenecen a esa reserva. */
export async function cancelarReservaConCandadoEnTx(
  tx: Transaction,
  p: { club: Club; booking: Booking; patch?: Record<string, unknown> }
): Promise<boolean> {
  const refs = lockRefs(p.club.id, p.club, p.booking);
  const bookingRef = db.doc(`clubs/${p.club.id}/bookings/${p.booking.id}`);
  const [bookingSnap, ...snaps] = await tx.getAll(bookingRef, ...refs);
  if (!bookingSnap.exists || bookingSnap.get('status') === 'cancelled') return false;
  tx.update(bookingRef, {
    status: 'cancelled',
    ...p.patch,
    updatedAt: now(),
  });
  snaps.forEach((snap, index) => {
    if (snap.exists && snap.get('bookingId') === p.booking.id) tx.delete(refs[index]);
  });
  return true;
}

export async function cancelarReservaConCandado(p: { club: Club; booking: Booking; patch?: Record<string, unknown> }): Promise<boolean> {
  return db.runTransaction((tx) => cancelarReservaConCandadoEnTx(tx, p));
}
