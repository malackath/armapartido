import './tz';
import { setGlobalOptions, logger } from 'firebase-functions';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { linkOrCreateClient } from './clientes';
import type { Booking, Club, Court, MatchRequest, Modality } from '../../src/types/padel';
import { calculateSlotPrice, canCancelFree, formatCategory, formatDateFriendly, formatMinutes, getDayName, getDayOfWeekFromISO, getTodayISO, requestsOverlap } from '../../src/lib/padelUtils';
import { db, isFakePlayer, makeId, now } from './admin';
import { notifyWaitlist, respondToMatch, sweepClub } from './engine';
import { runClock } from './clock';
import { demoReiniciarMuestra as reiniciarMuestraCallable, entornoDeMuestra, reiniciarMuestra } from './muestra';
import { cancelStandby, offerStandby } from './guardia';
import { confirmResult, decideSuggestion, reportResult } from './resultados';
import { authorizeGuest, removeGuestPass } from './invitados';
import { runAutoFillNow } from './autofill';
import { notify } from './notify';
import { openFreeSlot, previewFreeSlot, simulateAnswers } from './hueco';
import { cleanRows, importClients } from './importar';
import { requestJoin, resolveJoin } from './sumarse';
import { cambiarPaquete, guardarMarca, revisarMarca, subirImagen } from './marca';
import { chooseUnfilled, claimFromLink, claimSeat, declineInvite, dropFromMatch, publicFillLink, stopSearch } from './fill';
import type { FillChoice } from '../../src/types/padel';
import { alCambiarCuponera, GOOGLE_ON, APPLE_ON, appUrl, asegurarApple, cuponeraPase, SECRETOS_BILLETERA } from './wallet';
import { servicioApple } from './wallet/appleServicio';
import { leerNombreTira, tiraPng } from './wallet/tira';
import { answerPair, endPair, invitePair, savePair } from './parejaFija';
import { cancelarReservaConCandadoEnTx, reservarConCandadoEnTx } from './reservas';
import { runAgent, syncAgentDecisions, updateLiveKpis } from './agente';
import { forceVirtual, loadScenario, processVirtuals, requireDemoClub, saveVirtualConfig, simulateCancel } from './demo';
import { esPlataforma } from './marca';
import type { DemoScenario } from '../../src/types/demo';
import { defineSecret } from 'firebase-functions/params';
import { cambiarAjustes, crearCodigo, firmaValida, procesarEntrada, type WaEntrada } from './whatsapp';

import { getAuth } from 'firebase-admin/auth';
import { MAIL_SOLO_A, RESEND_API_KEY, sendMail } from './mail';
import { APP_URL, confirmAccountMail, noticeMail } from './mailTemplates';

// São Paulo: misma región que Firestore de la demo. Tope de instancias para que un error no dispare costos.
// Los secretos de Resend van en todas: cualquier aviso puede llevar mail (notify.ts).
setGlobalOptions({ region: 'southamerica-east1', maxInstances: 3, memory: '256MiB', secrets: [RESEND_API_KEY, MAIL_SOLO_A] });

const MODALITIES: Modality[] = ['masculino', 'femenino', 'mixto'];

function requireUid(req: CallableRequest): string {
  if (!req.auth?.uid) throw new HttpsError('unauthenticated', 'Tenés que entrar con tu cuenta.');
  return req.auth.uid;
}

function str(v: unknown, max = 128): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function int(v: unknown, min: number, max: number, name: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw new HttpsError('invalid-argument', `Dato inválido: ${name}.`);
  }
  return v;
}

async function requireMember(clubId: string, uid: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clubId)) throw new HttpsError('invalid-argument', 'Club inválido.');
  const snap = await db.doc(`clubs/${clubId}/memberships/${uid}`).get();
  if (!snap.exists) throw new HttpsError('permission-denied', 'No sos jugador de este club.');
  return snap;
}

/** Reserva directa o de mostrador; toda cancha viva nace con sus slotLocks. */
export const reservaCrear = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const courtId = str(d.courtId);
  const date = str(d.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpsError('invalid-argument', 'Fecha inválida.');
  const startMinute = int(d.startMinute, 0, 1439, 'hora de inicio');
  const endMinute = int(d.endMinute, 1, 1440, 'hora de fin');
  if (endMinute <= startMinute) throw new HttpsError('invalid-argument', 'La franja está al revés.');
  const kind = d.kind === 'counter' ? 'counter' : d.kind === 'direct' ? 'direct' : null;
  if (!kind) throw new HttpsError('invalid-argument', 'Tipo de reserva inválido.');

  const [member, clubSnap, courtSnap, profile] = await Promise.all([
    requireMember(clubId, uid),
    db.doc(`clubs/${clubId}`).get(),
    db.doc(`clubs/${clubId}/courts/${courtId}`).get(),
    db.doc(`users/${uid}`).get(),
  ]);
  if (!clubSnap.exists) throw new HttpsError('not-found', 'Club inexistente.');
  if (!courtSnap.exists || courtSnap.get('active') === false) throw new HttpsError('not-found', 'Cancha inexistente.');
  const club = { ...(clubSnap.data() as Club), id: clubId };
  const court = { ...(courtSnap.data() as Court), id: courtId };
  const role = member.get('role');
  if (kind === 'counter' && role !== 'staff' && role !== 'admin' && club.ownerUid !== uid) {
    throw new HttpsError('permission-denied', 'Solo el club puede cargar reservas de mostrador.');
  }

  const paymentChoice = d.paymentChoice === 'mercadopago' ? 'mercadopago' : 'club';
  const totalPrice = calculateSlotPrice(club, date, startMinute);
  const peakDeposit = typeof d.peakDeposit === 'number' && d.peakDeposit > 0 ? Math.min(d.peakDeposit, totalPrice) : 0;
  const directDeposit = kind === 'direct' && paymentChoice === 'mercadopago' && (peakDeposit > 0 || club.mpMode === 'deposit');
  const directPaid = kind === 'direct' && paymentChoice === 'mercadopago'
    ? peakDeposit || (directDeposit ? Math.round((totalPrice * club.mpDepositPercent) / 100) : totalPrice)
    : 0;
  const paidNow = kind === 'counter' && d.paidNow === true;
  const paidAmount = kind === 'counter' ? (paidNow ? totalPrice : 0) : directPaid;
  const guestName = kind === 'direct'
    ? (str(profile.get('displayName'), 80) || str(member.get('displayName'), 80) || 'Jugador')
    : str(d.guestName, 80).trim();
  if (kind === 'counter' && !guestName) throw new HttpsError('invalid-argument', 'Falta el nombre de la reserva.');
  const phone = str(d.phone, 20).trim();
  const storedName = kind === 'counter' && phone ? `${guestName.slice(0, 55)} · ${phone}` : guestName;
  const bookingId = makeId('bk');
  const booking: Booking & Record<string, unknown> = {
    id: bookingId,
    clubId,
    courtId,
    courtName: court.name,
    date,
    startMinute,
    endMinute,
    type: kind,
    status: 'confirmed',
    createdByUid: uid,
    playerUids: kind === 'direct' ? [uid] : [],
    guestName: storedName,
    totalPrice,
    paidAmount,
    paymentMethod: paymentChoice,
    paymentStatus: paidAmount > 0 ? (directDeposit ? 'deposit_paid' : 'paid') : 'pending',
    holdExpiresAt: '',
    ...(str(d.clientId) ? { clientId: str(d.clientId) } : {}),
  };
  const paymentMethod = str(d.method, 30) || paymentChoice;
  await db.runTransaction(async (tx) => {
    await reservarConCandadoEnTx(tx, { club, booking, by: kind === 'direct' ? 'player' : 'counter' });
    if (paidAmount > 0) {
      const payId = makeId('pay');
      tx.set(db.doc(`clubs/${clubId}/payments/${payId}`), {
        id: payId,
        clubId,
        uid,
        clubOwnerUid: club.ownerUid,
        payerName: guestName,
        referenceId: bookingId,
        amount: paidAmount,
        method: paymentMethod,
        kind: directDeposit ? 'booking_deposit' : 'booking_full',
        ...(kind === 'counter' ? { rubro: 'cancha' } : {}),
        ...(booking.clientId ? { clientId: booking.clientId } : {}),
        status: 'completed',
        createdAt: now(),
      });
    }
  });
  await notify({
    clubId,
    recipientUid: kind === 'direct' ? uid : booking.createdByUid,
    eventType: 'booking_confirmed',
    title: `Reserva confirmada · ${club.name}`,
    body: `${court.name} el ${formatDateFriendly(date, false)} a las ${formatMinutes(startMinute)} hs.`,
  });
  return { booking };
});

/** Cancela la reserva y libera sus slotLocks en la misma transacción. */
export const reservaCancelar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const bookingId = str(d.bookingId);
  if (!bookingId) throw new HttpsError('invalid-argument', 'Reserva inválida.');
  const [member, clubSnap, bookingSnap] = await Promise.all([
    requireMember(clubId, uid),
    db.doc(`clubs/${clubId}`).get(),
    db.doc(`clubs/${clubId}/bookings/${bookingId}`).get(),
  ]);
  if (!clubSnap.exists) throw new HttpsError('not-found', 'Club inexistente.');
  if (!bookingSnap.exists) throw new HttpsError('not-found', 'La reserva ya no existe.');
  const club = { ...(clubSnap.data() as Club), id: clubId };
  const booking = { ...(bookingSnap.data() as Booking), id: bookingId };
  const role = member.get('role');
  if (booking.createdByUid !== uid && role !== 'staff' && role !== 'admin' && club.ownerUid !== uid) {
    throw new HttpsError('permission-denied', 'No podés cancelar esa reserva.');
  }
  if (booking.status === 'cancelled') return { refunded: 0, notifiedWaitlistCount: 0 };
  const refundAmount = canCancelFree(club, booking.date, booking.startMinute) ? booking.paidAmount : 0;
  const cancelled = await db.runTransaction(async (tx) => {
    const didCancel = await cancelarReservaConCandadoEnTx(tx, {
      club,
      booking,
      patch: { paymentStatus: refundAmount > 0 ? 'refunded' : booking.paymentStatus },
    });
    if (!didCancel) return false;
    if (refundAmount > 0) {
      const payId = makeId('pay');
      tx.set(db.doc(`clubs/${clubId}/payments/${payId}`), {
        id: payId,
        clubId,
        uid: booking.createdByUid,
        clubOwnerUid: club.ownerUid,
        payerName: booking.guestName || 'Jugador',
        referenceId: booking.id,
        amount: -refundAmount,
        method: 'mercadopago',
        kind: 'refund',
        status: 'completed',
        createdAt: now(),
      });
    }
    return true;
  });
  if (!cancelled) return { refunded: 0, notifiedWaitlistCount: 0 };
  await notify({
    clubId,
    recipientUid: booking.createdByUid,
    eventType: 'booking_cancelled',
    title: `Reserva cancelada · ${club.name}`,
    body: refundAmount > 0
      ? `Se canceló ${booking.courtName} (${booking.date} ${formatMinutes(booking.startMinute)}) con devolución automática.`
      : `Se canceló ${booking.courtName} (${booking.date} ${formatMinutes(booking.startMinute)}).`,
  });
  const notifiedWaitlistCount = await notifyWaitlist(clubId, booking);
  return { refunded: refundAmount, notifiedWaitlistCount };
});

/** Carga un pedido para jugar y prueba armar el partido en el momento. */
export const armadoCrearPedido = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const member = await requireMember(clubId, uid);
  const profile = await db.doc(`users/${uid}`).get();

  const modality = str(d.modality) as Modality;
  if (!MODALITIES.includes(modality)) throw new HttpsError('invalid-argument', 'Modalidad inválida.');
  const requestType = d.requestType === 'priority' ? 'priority' : 'weekly';
  const date = str(d.date, 10);
  if (requestType === 'priority' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpsError('invalid-argument', 'Fecha inválida.');
  const dayOfWeek = int(d.dayOfWeek, 0, 6, 'día');
  const startMinute = int(d.startMinute, 0, 1440, 'hora de inicio');
  const endMinute = int(d.endMinute, 0, 1440, 'hora de fin');
  if (endMinute <= startMinute) throw new HttpsError('invalid-argument', 'La franja está al revés.');
  const partnerUid = str(d.partnerUid);
  const partnerName = str(d.partnerName, 80);

  const creatorName = (str(profile.get('displayName'), 80) || str(member.get('displayName'), 80) || 'Jugador');
  const category = Number(profile.get('category') ?? member.get('category'));
  const autoAccept = !partnerUid || isFakePlayer(partnerUid);
  // Un jugador no puede tener dos pedidos que se pisen (ni él ni su pareja fija).
  const asked = { requestType, date: requestType === 'priority' ? date : '', dayOfWeek: requestType === 'priority' ? getDayOfWeekFromISO(date) : dayOfWeek, startMinute, endMinute } as const;
  const people = [uid, partnerUid].filter((u) => u && !isFakePlayer(u));
  const reqsCol = db.collection(`clubs/${clubId}/matchRequests`);
  const open = (
    await Promise.all(
      people.flatMap((u) => [
        reqsCol.where('creatorUid', '==', u).get(),
        reqsCol.where('partnerUid', '==', u).get(),
      ])
    )
  )
    .flatMap((q) => q.docs.map((x) => x.data() as MatchRequest))
    .filter((r) => r.status === 'waiting' || r.status === 'proposed');
  const clash = open.find((r) => (r.requestType === 'weekly' || r.date >= getTodayISO()) && requestsOverlap(asked, r));
  if (clash) {
    const who = clash.creatorUid === uid || clash.partnerUid === uid ? 'Ya tenés' : `${partnerName || 'Tu pareja'} ya tiene`;
    const when = clash.requestType === 'priority' ? formatDateFriendly(clash.date, false) : `cada ${getDayName(clash.dayOfWeek).toLowerCase()}`;
    throw new HttpsError(
      'already-exists',
      `${who} un pedido ${when} de ${formatMinutes(clash.startMinute)} a ${formatMinutes(clash.endMinute)} que se pisa con este. Cambiá el horario o cancelá el otro.`
    );
  }

  const reqId = makeId('mreq');
  const newReq: MatchRequest = {
    id: reqId,
    clubId,
    clubIds: [clubId],
    creatorUid: uid,
    creatorName,
    partnerUid,
    partnerName,
    partnerAccepted: autoAccept,
    category,
    modality,
    requestType,
    date: requestType === 'priority' ? date : '',
    dayOfWeek,
    startMinute,
    endMinute,
    isSameDay: requestType === 'priority' && date === getTodayISO(),
    status: 'waiting',
    unfilledAlertSent: false,
  };
  await db.doc(`clubs/${clubId}/matchRequests/${reqId}`).set({ ...newReq, createdAt: now(), updatedAt: now() });

  if (partnerUid && !autoAccept) {
    const clubName = ((await db.doc(`clubs/${clubId}`).get()).get('name') as string) || 'tu club';
    await notify({
      clubId,
      recipientUid: partnerUid,
      eventType: 'pair_invite',
      title: `Invitación de pareja fija · ${clubName}`,
      body: `${creatorName} te invitó a buscar rivales (${modality}, ${formatCategory(category)}).`,
    });
  }

  const proposedMatch = await sweepClub(clubId, uid, requestType === 'priority' ? date : undefined);
  return { request: newReq, proposedMatch };
});

/** Botón "buscar partidos": vuelve a correr el armado del club. */
export const armadoBuscar = onCall(async (req) => {
  const uid = requireUid(req);
  const clubId = str((req.data as Record<string, unknown>)?.clubId);
  await requireMember(clubId, uid);
  return { proposedMatch: await sweepClub(clubId, uid) };
});

/** Aceptar o rechazar un lugar en un partido propuesto. */
export const armadoResponder = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const matchId = str(d.matchId);
  const slotUid = str(d.slotUid);
  const decision = d.decision === 'declined' ? 'declined' : d.decision === 'accepted' ? 'accepted' : null;
  if (!matchId || !slotUid || !decision) throw new HttpsError('invalid-argument', 'Faltan datos.');
  const member = await requireMember(clubId, uid);
  const role = member.get('role');
  // Cada uno responde por su lugar. En la demo se puede "simular" por los jugadores ficticios.
  // El mostrador y el administrador del club pueden responder por cualquiera (por ejemplo, si llaman por teléfono).
  const allowed = slotUid === uid || isFakePlayer(slotUid) || role === 'admin' || role === 'staff';
  if (!allowed) throw new HttpsError('permission-denied', 'Solo podés responder por tu lugar.');
  const result = await respondToMatch({ clubId, matchId, slotUid, decision, actorUid: uid });
  return { result };
});

/** La pareja fija acepta la invitación y se prueba armar el partido. */
export const armadoAceptarPareja = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const requestId = str(d.requestId);
  await requireMember(clubId, uid);
  const ref = db.doc(`clubs/${clubId}/matchRequests/${requestId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ese pedido ya no existe.');
  const r = snap.data() as MatchRequest;
  if (r.partnerUid !== uid) throw new HttpsError('permission-denied', 'La invitación no es para vos.');
  await ref.update({ partnerAccepted: true, updatedAt: now() });
  const clubName = ((await db.doc(`clubs/${clubId}`).get()).get('name') as string) || 'tu club';
  await notify({
    clubId,
    recipientUid: r.creatorUid,
    eventType: 'pair_invite',
    title: `Pareja confirmada · ${clubName}`,
    body: `${r.partnerName || 'Tu compañero'} aceptó tu invitación de pareja fija (${r.modality}).`,
    tab: 'matchmaking',
  });
  const proposedMatch = await sweepClub(clubId, uid, r.requestType === 'priority' ? r.date : undefined);
  return { proposedMatch };
});

/** Reloj: cada minuto, hora de Montevideo. */
export const armadoReloj = onSchedule({ schedule: 'every 1 minutes', timeZone: 'America/Montevideo' }, async () => {
  // T-15b: en la demo, la muestra (Los Jacarandás y Club del Parque) se rearma sola cada 2 h desde el servidor.
  if (entornoDeMuestra()) {
    try {
      const r = await reiniciarMuestra({ forzar: false, motivo: 'reloj' });
      if (r.hecho) logger.info('muestra rearmada', r);
    } catch (e) {
      logger.error('muestra: no se pudo rearmar', e);
    }
  }
  const report = await runClock();
  if (report.expiredMatches || report.releasedHolds || report.unfilledAlerts || report.expiredRequests) {
    logger.info('reloj', report);
  }
});

// -----------------------------------------------------------------------------
// Pareja fija sin torneo (20/11/2026): src/lib/parejaFija.ts y functions/src/parejaFija.ts
// -----------------------------------------------------------------------------

export const parejaInvitar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  return { pair: await invitePair(clubId, uid, str(d.partnerUid)) };
});

export const parejaResponder = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  return { pair: await answerPair(clubId, str(d.pairId), uid, d.accept === true) };
});

export const parejaGuardar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  return { pair: await savePair(clubId, str(d.pairId), uid, { cells: d.cells, searching: d.searching, perWeek: d.perWeek, modality: d.modality }) };
});

export const parejaTerminar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  await endPair(clubId, str(d.pairId), uid);
  return { ok: true };
});

// -----------------------------------------------------------------------------
// "Falta uno" automático
// -----------------------------------------------------------------------------

function canActFor(uid: string, target: string, role: unknown): boolean {
  return target === uid || isFakePlayer(target) || role === 'admin' || role === 'staff';
}

/** "No puedo ir": salir de un partido armado. Se busca reemplazo solo. */
export const faltaUnoBajarme = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const matchId = str(d.matchId);
  const target = str(d.uid) || uid;
  const member = await requireMember(clubId, uid);
  if (!canActFor(uid, target, member.get('role'))) throw new HttpsError('permission-denied', 'Solo podés bajarte vos.');
  return dropFromMatch({ clubId, matchId, uid: target });
});

/** "Me sumo": el primero que confirma entra. */
export const faltaUnoMeSumo = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const searchId = str(d.searchId);
  await requireMemberOrGuest(clubId, uid, searchId);
  return { result: await claimSeat({ clubId, searchId, uid }) };
});

/** Socio del club, o invitado (etapa 6b) con una invitación de invitado para esa búsqueda. */
async function requireMemberOrGuest(clubId: string, uid: string, searchId: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clubId) || !/^[a-zA-Z0-9_-]{1,128}$/.test(searchId)) throw new HttpsError('invalid-argument', 'Datos inválidos.');
  const m = await db.doc(`clubs/${clubId}/memberships/${uid}`).get();
  if (m.exists) return;
  const inv = await db.doc(`clubs/${clubId}/fillInvites/${searchId}_${uid}`).get();
  if (!inv.get('guest')) throw new HttpsError('permission-denied', 'No sos jugador de este club.');
}

/** Página pública del link de "Falta uno": no pide cuenta y no devuelve datos de los jugadores. */
export const faltaUnoLink = onCall(async (req) => {
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const searchId = str(d.searchId);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clubId) || !/^[a-zA-Z0-9_-]{1,128}$/.test(searchId)) throw new HttpsError('invalid-argument', 'Link inválido.');
  const info = await publicFillLink(clubId, searchId);
  if (!info) throw new HttpsError('not-found', 'Este link no existe.');
  return info;
});

/** "Quiero jugar" desde el link compartido. */
export const faltaUnoSumarmePorLink = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  return { result: await claimFromLink({ clubId, searchId: str(d.searchId), uid }) };
});

// -----------------------------------------------------------------------------
// Llenar un turno libre con un toque (Mostrador, 16/11)
// -----------------------------------------------------------------------------

async function requireStaff(clubId: string, uid: string) {
  const member = await requireMember(clubId, uid);
  const role = member.get('role');
  if (role !== 'admin' && role !== 'staff') throw new HttpsError('permission-denied', 'Solo el mostrador o el administrador.');
}

function slotArgs(d: Record<string, unknown>) {
  const date = str(d.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpsError('invalid-argument', 'Fecha inválida.');
  const courtId = str(d.courtId);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(courtId)) throw new HttpsError('invalid-argument', 'Cancha inválida.');
  return { clubId: str(d.clubId), courtId, date, startMinute: int(d.startMinute, 0, 24 * 60 - 1, 'hora') };
}

/** Cuántos pueden a esa hora, por modalidad, para mostrar antes de tocar "Llenar con la app". */
export const huecoVistaPrevia = onCall(async (req) => {
  const uid = requireUid(req);
  const a = slotArgs((req.data ?? {}) as Record<string, unknown>);
  await requireStaff(a.clubId, uid);
  return previewFreeSlot(a);
});

export const huecoLlenar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const a = slotArgs(d);
  await requireStaff(a.clubId, uid);
  const modality = str(d.modality) as Modality;
  if (!MODALITIES.includes(modality)) throw new HttpsError('invalid-argument', 'Modalidad inválida.');
  return openFreeSlot({ ...a, modality, discountPct: int(d.discountPct ?? 0, 0, 30, 'descuento'), staffUid: uid });
});

/** Admin → Falta uno → "Revisar ahora": corre la revisión de turnos libres en el momento. */
export const turnosLibresRevisar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const member = await requireMember(clubId, uid);
  if (member.get('role') !== 'admin') throw new HttpsError('permission-denied', 'Solo el administrador del club.');
  return runAutoFillNow(clubId);
});

/** Solo para la demo de venta: los jugadores ficticios invitados contestan. */
export const huecoSimular = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireStaff(clubId, uid);
  return { won: await simulateAnswers({ clubId, searchId: str(d.searchId), n: int(d.n ?? 1, 1, 4, 'cantidad') }) };
});

// -----------------------------------------------------------------------------
// Importar la planilla de jugadores (Admin → Clientes, 16/11)
// -----------------------------------------------------------------------------

export const clientesImportar = onCall({ timeoutSeconds: 300, memory: '512MiB' }, async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const member = await requireMember(clubId, uid);
  if (member.get('role') !== 'admin') throw new HttpsError('permission-denied', 'Solo el dueño o el administrador del club.');
  const permission = str(d.permission, 300).trim();
  if (permission.length < 10) throw new HttpsError('invalid-argument', 'Falta el permiso de los jugadores (Ley 18.331).');
  return importClients({
    clubId,
    staffUid: uid,
    staffName: String(member.get('displayName') ?? 'Administrador'),
    rows: cleanRows(d.rows),
    permission,
    sourceFile: str(d.sourceFile, 120),
    fileRows: int(d.fileRows ?? 0, 0, 100000, 'filas'),
    merged: int(d.merged ?? 0, 0, 100000, 'repetidos'),
    discarded: int(d.discarded ?? 0, 0, 100000, 'descartadas'),
  });
});

// -----------------------------------------------------------------------------
// Sumarse a un club con "Solo mis jugadores" (17/11)
// -----------------------------------------------------------------------------

/** El jugador se suma al club: entra directo si su mail está en Clientes; si no, queda un pedido. */
export const clubSumarme = onCall(async (req) => {
  const uid = requireUid(req);
  const clubId = str((req.data as Record<string, unknown> | undefined)?.clubId);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clubId)) throw new HttpsError('invalid-argument', 'Club inválido.');
  return requestJoin(clubId, uid);
});

/** Dueño, administrador o encargado: aprueba, une a una ficha o rechaza un pedido para sumarse. */
export const clubPedidoResolver = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clubId)) throw new HttpsError('invalid-argument', 'Club inválido.');
  const action = str(d.action, 10);
  if (action !== 'aprobar' && action !== 'unir' && action !== 'rechazar') throw new HttpsError('invalid-argument', 'Acción inválida.');
  const target = str(d.uid);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(target)) throw new HttpsError('invalid-argument', 'Jugador inválido.');
  const [club, member] = await Promise.all([db.doc(`clubs/${clubId}`).get(), db.doc(`clubs/${clubId}/memberships/${uid}`).get()]);
  const isOwner = club.get('ownerUid') === uid;
  const role = member.get('role');
  if (!isOwner && role !== 'admin' && role !== 'staff') throw new HttpsError('permission-denied', 'Solo el dueño, el administrador o el encargado.');
  return resolveJoin({ clubId, uid: target, action, byUid: uid, byName: String(member.get('displayName') ?? 'El club') });
});

/** Suplente de guardia (etapa 4): "si se baja alguien en ese horario, contá conmigo". */
export const suplenteOfrecer = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  const date = str(d.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpsError('invalid-argument', 'Fecha inválida.');
  const startMinute = int(d.startMinute, 0, 1440, 'hora de inicio');
  const endMinute = int(d.endMinute, 0, 1440, 'hora de fin');
  return { standby: await offerStandby({ clubId, uid, date, startMinute, endMinute }) };
});

export const suplenteCancelar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  await cancelStandby({ clubId, uid, id: str(d.id) });
  return { result: 'ok' };
});

/** "No puedo" en una invitación. */
export const faltaUnoNoPuedo = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMemberOrGuest(clubId, uid, str(d.searchId));
  await declineInvite({ clubId, searchId: str(d.searchId), uid });
  return { result: 'ok' };
});

/** Sin cuarto: jugar igual, seguir buscando o cancelar. */
export const faltaUnoElegir = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  const choice = str(d.choice) as FillChoice;
  if (!['keep_searching', 'play_as_three', 'cancel'].includes(choice)) throw new HttpsError('invalid-argument', 'Opción inválida.');
  return chooseUnfilled({ clubId, searchId: str(d.searchId), uid, choice });
});

/** Mostrador: dejar de buscar. */
export const faltaUnoDejarDeBuscar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const member = await requireMember(clubId, uid);
  const role = member.get('role');
  if (role !== 'admin' && role !== 'staff') throw new HttpsError('permission-denied', 'Solo el mostrador o el administrador.');
  await stopSearch(clubId, str(d.searchId));
  return { result: 'ok' };
});

// -----------------------------------------------------------------------------
// Clientes: ficha del club al sumarse desde la app (une por mail verificado o crea una nueva)
// -----------------------------------------------------------------------------

// En la nube de pruebas de Claude el emulador no puede registrar disparadores de Firestore (el proxy
// corta esa llamada local): ahí se corre con SIN_DISPARADORES=1 y la prueba llama la función directo.
export const clientesAlSumarse = process.env.SIN_DISPARADORES === '1' ? undefined : onDocumentCreated('clubs/{clubId}/memberships/{uid}', async (event) => {
  const res = await linkOrCreateClient(event.params.clubId, event.params.uid);
  logger.info('clientes', { clubId: event.params.clubId, uid: event.params.uid, ...res });
});

/** Resultados (etapa 6a): uno de los 4 carga, uno de la otra pareja confirma en 48 h. */
export const resultadoCargar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  const bookingId = str(d.bookingId);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(bookingId)) throw new HttpsError('invalid-argument', 'Partido inválido.');
  if (d.winner !== 'A' && d.winner !== 'B') throw new HttpsError('invalid-argument', 'Elegí quién ganó.');
  const partnerUid = str(d.partnerUid) || undefined;
  return { result: await reportResult({ clubId, uid, bookingId, winner: d.winner, score: str(d.score, 40), partnerUid }) };
});

export const resultadoConfirmar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  return { status: await confirmResult({ clubId, uid, bookingId: str(d.bookingId), agree: d.agree === true }) };
});

/** El club (dueño o encargado) acepta o descarta una sugerencia de categoría. */
export const categoriaDecidir = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireStaff(clubId, uid);
  await decideSuggestion({ clubId, byUid: uid, uid: str(d.uid), accept: d.accept === true });
  return { ok: true };
});

/** Modo invitados (etapa 6b): un socio autoriza a un amigo suyo a jugar como invitado en el club. */
export const invitadoAutorizar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  await requireMember(clubId, uid);
  const friendUid = str(d.friendUid);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(friendUid)) throw new HttpsError('invalid-argument', 'Jugador inválido.');
  return { pass: await authorizeGuest({ clubId, byUid: uid, friendUid }) };
});

export const invitadoQuitar = onCall(async (req) => {
  const uid = requireUid(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const clubId = str(d.clubId);
  const member = await requireMember(clubId, uid);
  const role = member.get('role');
  await removeGuestPass({ clubId, byUid: uid, friendUid: str(d.friendUid), isStaff: role === 'admin' || role === 'staff' });
  return { ok: true };
});

// Marca del club (Configuración > Apariencia): el club guarda, la plataforma revisa y marca el paquete.
export const marcaGuardar = onCall((req) => guardarMarca(req));
export const marcaRevisar = onCall((req) => revisarMarca(req));
export const marcaPaquete = onCall((req) => cambiarPaquete(req));
export const marcaSubirImagen = onCall({ memory: '512MiB' }, (req) => subirImagen(req));

// ---------- Cuponera en la billetera del celular (19/11/2026) ----------
// Google Wallet y Apple Wallet se prenden con GOOGLE_WALLET=1 / APPLE_WALLET=1 en functions/.env y sus secretos.
export const cuponeraBilletera = onCall({ secrets: SECRETOS_BILLETERA }, (req) => cuponeraPase(req));
export const cuponeraBilleteraAlCambiar =
  process.env.SIN_DISPARADORES === '1' || !SECRETOS_BILLETERA.length
    ? undefined
    : onDocumentUpdated({ document: 'clubs/{clubId}/clientPacks/{packId}', secrets: SECRETOS_BILLETERA }, async (event) => {
        const antes = event.data?.before.data();
        const despues = event.data?.after.data();
        if (!antes || !despues) return;
        await alCambiarCuponera(event.params.clubId, antes as any, despues as any);
      });
export const walletApple = APPLE_ON
  ? onRequest({ secrets: SECRETOS_BILLETERA }, (req, res) => {
      asegurarApple();
      return servicioApple(appUrl())(req, res);
    })
  : undefined;

/** Tira de cupones (PNG) que baja la Billetera de Google: /walletCupones/<usados>-<total>-<colores>.png.
 *  No lleva datos personales; la URL cambia en cada uso, así que se puede guardar en caché para siempre. */
export const walletCupones = GOOGLE_ON
  ? onRequest({ memory: '256MiB', maxInstances: 5 }, (req, res) => {
      const t = leerNombreTira(req.path.split('/').filter(Boolean).pop() || '');
      if (!t) return void res.status(404).send('No existe.');
      res.set('Content-Type', 'image/png').set('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(tiraPng(t.usados, t.total, t.colores));
    })
  : undefined;

// ─── Mails (Resend) ───────────────────────────────────────────────────────────

/** Manda el mail "Confirmá tu cuenta" al mail de quien lo pide (para el registro). Máximo uno cada 2 minutos. */
export const mailConfirmarCuenta = onCall(async (req) => {
  const uid = requireUid(req);
  const user = await getAuth().getUser(uid);
  if (!user.email) throw new HttpsError('failed-precondition', 'Tu cuenta no tiene mail.');
  if (user.emailVerified) return { status: 'ya_confirmada' };
  const stateRef = db.doc(`mailState/${uid}`);
  const last = (await stateRef.get()).get('confirmSentAt');
  if (last && Date.now() - last.toMillis() < 2 * 60 * 1000) {
    throw new HttpsError('resource-exhausted', 'Ya te mandamos el mail hace un ratito. Revisá tu casilla (y el correo no deseado).');
  }
  const link = await getAuth().generateEmailVerificationLink(user.email, { url: APP_URL });
  const firstName = (user.displayName || '').split(' ')[0] || '';
  const clubId = str(req.data?.clubId);
  let clubName: string | undefined;
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(clubId)) {
    const club = await db.doc(`clubs/${clubId}`).get();
    if (typeof club.get('name') === 'string') clubName = club.get('name');
  }
  const r = await sendMail(user.email, confirmAccountMail({ firstName, link, clubName }), 'confirmar-cuenta');
  await stateRef.set({ confirmSentAt: now() }, { merge: true });
  return { status: r.status };
});

/** Prueba de mails para la plataforma: manda las plantillas al mail indicado (igual pasa por MAIL_SOLO_A). */
export const mailPrueba = onCall(async (req) => {
  requireUid(req);
  // Misma prueba que el resto de la plataforma (mail confirmado o cuenta sembrada de la demo), auditoría 03/12/2026.
  if (!(await esPlataforma(req))) throw new HttpsError('permission-denied', 'Solo la plataforma puede mandar mails de prueba.');
  const to = str(req.data?.to, 254);
  const confirm = await sendMail(
    to,
    confirmAccountMail({ firstName: 'Ber', link: `${APP_URL}/?prueba=confirmar`, clubName: 'Club de prueba' }),
    'prueba:confirmar-cuenta'
  );
  const notice = await sendMail(
    to,
    noticeMail({
      title: 'Tu partido está confirmado',
      body: 'Sábado 21 a las 19:30 en la Cancha 2. Ya son 4 de la misma categoría. (Mail de prueba)',
      url: `${APP_URL}/?tab=matchmaking`,
      clubName: 'Club de prueba',
    }),
    'prueba:aviso'
  );
  logger.info('mailPrueba', { by: req.auth?.uid, confirm, notice });
  return { confirm, notice };
});

// -----------------------------------------------------------------------------
// Agente y demo comercial (03/12/2026, DEMO_PLAN y AI_AGENT). Las callables demo* exigen DEMO_ENV=1 y club de demo.
// -----------------------------------------------------------------------------

/** Dueño o administrador del club, o la plataforma. Para Rambla recién creado, también la cuenta "dueno" de la demo. */
async function requireClubAdminOrPlatform(req: CallableRequest, clubId: string) {
  const uid = requireUid(req);
  if (await esPlataforma(req)) return uid;
  const club = await db.doc(`clubs/${clubId}`).get();
  if (club.exists && club.get('ownerUid') === uid) return uid;
  const m = await db.doc(`clubs/${clubId}/memberships/${uid}`).get();
  if (m.exists && m.get('role') === 'admin') return uid;
  if (!club.exists && ((await db.doc('demo/meta').get()).get('uids.dueno') as string | undefined) === uid) return uid;
  throw new HttpsError('permission-denied', 'Solo el dueño del club o la plataforma.');
}

/** "Ejecutar ahora" del agente (también fuera de la demo, para el administrador). */
export const agenteRevisar = onCall({ timeoutSeconds: 120 }, async (req) => {
  const clubId = str(req.data?.clubId);
  await requireClubAdminOrPlatform(req, clubId);
  const report = await runAgent(clubId, new Date(), 'manual');
  await syncAgentDecisions(clubId);
  await updateLiveKpis(clubId);
  return report;
});

export const demoEscenarioCargar = onCall({ timeoutSeconds: 300, memory: '512MiB' }, async (req) => {
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  await requireClubAdminOrPlatform(req, clubId);
  const scenario = str(req.data?.escenario || 'base') as DemoScenario;
  const seed = req.data?.seed === undefined ? 42 : int(req.data.seed, 1, 1_000_000, 'semilla');
  return loadScenario({ clubId, scenario, seed });
});

/** T-15b: reinicio de la muestra (Los Jacarandás y Club del Parque) desde el servidor. */
export const demoReiniciarMuestra = onCall({ timeoutSeconds: 300, memory: '512MiB' }, (req) => reiniciarMuestraCallable(req));

export const demoConfigGuardar = onCall(async (req) => {
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  await requireClubAdminOrPlatform(req, clubId);
  return saveVirtualConfig(clubId, (req.data?.virtual ?? {}) as Record<string, unknown>);
});

export const demoEjecutar = onCall({ timeoutSeconds: 300 }, async (req) => {
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  await requireClubAdminOrPlatform(req, clubId);
  const que = str(req.data?.que);
  const nowDate = new Date();
  let result: unknown;
  if (que === 'agente') result = await runAgent(clubId, nowDate, 'manual');
  else if (que === 'reloj') result = await runClock(nowDate, clubId);
  else if (que === 'armado') result = { proposed: (await sweepClub(clubId, 'system_demo')) ? 1 : 0 };
  else if (que === 'virtuales') result = await processVirtuals(clubId, nowDate);
  else throw new HttpsError('invalid-argument', 'Qué ejecutar: agente, reloj, armado o virtuales.');
  await syncAgentDecisions(clubId, nowDate);
  await updateLiveKpis(clubId, nowDate);
  return result;
});

export const demoCancelar = onCall(async (req) => {
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  await requireClubAdminOrPlatform(req, clubId);
  const r = await simulateCancel({ clubId, matchId: str(req.data?.matchId) || undefined, uid: str(req.data?.uid) || undefined });
  await updateLiveKpis(clubId);
  return r;
});

/** Lo llama el centro de control cada 5 s: respuestas virtuales vencidas, decisiones e indicadores al día. */
export const demoLatido = onCall(async (req) => {
  const uid = requireUid(req);
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  if (!(await esPlataforma(req))) await requireStaff(clubId, uid);
  const nowDate = new Date();
  const v = await processVirtuals(clubId, nowDate);
  const changed = await syncAgentDecisions(clubId, nowDate);
  if (v.accepted || v.declined || changed) await updateLiveKpis(clubId, nowDate);
  return { ...v, changed };
});

export const demoForzarRespuesta = onCall(async (req) => {
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  await requireClubAdminOrPlatform(req, clubId);
  const decision = str(req.data?.decision) === 'decline' ? 'decline' : 'accept';
  const r = await forceVirtual({ clubId, inviteId: str(req.data?.inviteId, 256), decision });
  await syncAgentDecisions(clubId);
  await updateLiveKpis(clubId);
  return r;
});

/** "Aviso de prueba al iPhone": un aviso real (bandeja + push) a la cuenta "Vos" de la demo. */
export const demoAvisoPrueba = onCall(async (req) => {
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  await requireClubAdminOrPlatform(req, clubId);
  const you = ((await db.doc(`clubs/${clubId}/demo/config`).get()).get('youUid') as string) || '';
  if (!you) throw new HttpsError('failed-precondition', 'Falta cargar el escenario.');
  await notify({ clubId, recipientUid: you, eventType: 'fill_update', title: 'Aviso de prueba · Club Rambla Pádel', body: 'Si ves esto en el iPhone, los avisos funcionan. Tocalo para abrir la app.', tab: 'home' });
  return { sent: true };
});


// ─── WhatsApp (docs/WHATSAPP.md, D-06) ───────────────────────────────────────
// La entrada desde el Worker se prende con WHATSAPP=1 en functions/.env y el secreto WA_PUENTE_SECRET
// (mismo valor en el Worker). Apagada, la función no se publica y nada cambia.
const WA_ON = process.env.WHATSAPP === '1';
const WA_PUENTE_SECRET = WA_ON ? defineSecret('WA_PUENTE_SECRET') : null;

/** Código de 6 dígitos para vincular el WhatsApp del jugador (Perfil → Avisos → WhatsApp). */
export const whatsappCodigo = onCall(async (req) => {
  const uid = requireUid(req);
  const clubId = str(req.data?.clubId);
  return crearCodigo(uid, clubId);
});

export const whatsappAjustes = onCall(async (req) => {
  const uid = requireUid(req);
  const accion = str(req.data?.accion);
  if (accion !== 'prender' && accion !== 'apagar' && accion !== 'desvincular') throw new HttpsError('invalid-argument', 'Acción: prender, apagar o desvincular.');
  return cambiarAjustes(uid, accion);
});

export const waEntrada = WA_ON
  ? onRequest({ secrets: WA_PUENTE_SECRET ? [WA_PUENTE_SECRET] : [], maxInstances: 5, timeoutSeconds: 60 }, async (req, res) => {
      if (req.method !== 'POST') return void res.status(405).send('Solo POST.');
      const crudo = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
      if (!firmaValida(crudo, req.get('X-AP-Firma') ?? undefined, WA_PUENTE_SECRET?.value())) return void res.status(401).send('Firma inválida.');
      try {
        const r = await procesarEntrada(req.body as WaEntrada);
        res.json({ enviar: r.enviar });
      } catch (err) {
        logger.error('waEntrada', { err: String(err) });
        res.status(err instanceof HttpsError ? 400 : 500).json({ enviar: [{ tipo: 'text', texto: 'Uy, algo falló de nuestro lado. Probá en un rato o usá la app.' }] });
      }
    })
  : undefined;

/**
 * Probador de WhatsApp del centro de control (solo demo): manda un mensaje como si lo escribiera "Vos" desde su
 * WhatsApp y devuelve lo que contestaría la app. Usa el mismo procesarEntrada que el puente real; la pantalla lo
 * etiqueta como probador porque no pasa por Meta.
 */
export const demoWhatsapp = onCall(async (req) => {
  const clubId = str(req.data?.clubId);
  await requireDemoClub(clubId);
  await requireClubAdminOrPlatform(req, clubId);
  const you = ((await db.doc(`clubs/${clubId}/demo/config`).get()).get('youUid') as string) || '';
  if (!you) throw new HttpsError('failed-precondition', 'Falta cargar el escenario.');
  const est = await db.doc(`users/${you}/whatsapp/estado`).get();
  let waId = (est.get('waId') as string | undefined) ?? '';
  if (!waId) {
    // Sin vínculo real: vincula un número de prueba (no existe en WhatsApp, nunca recibe nada).
    const c = await crearCodigo(you, clubId);
    waId = '5980000' + you.replace(/\D/g, '').slice(-4).padStart(4, '0');
    await procesarEntrada({ waId, tipo: 'text', texto: `ARMA ${c.codigo}`, mensajeId: `probador_${Date.now()}_link` });
    await db.doc(`users/${you}/whatsapp/estado`).set({ simulado: true }, { merge: true });
  }
  const r = await procesarEntrada({ waId, tipo: str(req.data?.botonId) ? 'interactive' : 'text', texto: str(req.data?.texto, 300), botonId: str(req.data?.botonId, 120) || undefined, mensajeId: `probador_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` });
  return r;
});
