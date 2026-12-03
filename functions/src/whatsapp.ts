// Canal WhatsApp de Armá Partido (docs/WHATSAPP.md §2–§4, decisión D-06).
// WhatsApp no tiene estado propio: cada mensaje se convierte en una llamada a las MISMAS funciones del servidor
// (claimSeat, declineInvite, dropFromMatch, pedirPartido), así la app y WhatsApp quedan siempre sincronizados.
//
// Entrada: el Worker correo-malackath (otro proyecto, sin cambios hasta que Ber lo autorice) reenvía los mensajes
// de los chats de Armá Partido a la función waEntrada, firmados con HMAC (X-AP-Firma). Esta función contesta con
// los mensajes a mandar; el Worker los manda por la API de Meta (el token queda en un solo lugar).
// Salida (avisos): enviarWhatsApp() hace POST firmado a WA_PUENTE_URL/wa/enviar. Si el puente no está configurado,
// NO simula el envío: deja el registro en waSalidas con status 'sin_puente' (se ve así en el centro de control).
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { logger } from 'firebase-functions';
import { HttpsError } from 'firebase-functions/v2/https';
import type { FillInvite, FillSearch, ProposedMatch } from '../../src/types/padel';
import { addDaysISO, formatCategory, formatMinutes } from '../../src/lib/padelUtils';
import { db, isFakePlayer, now } from './admin';
import { claimSeat, declineInvite, dropFromMatch } from './fill';
import { isoDate } from './fillRules';
import { franjasConLugar, pedirPartido, syncAgentDecisions, updateLiveKpis } from './agente';
import { BOTON, franjasParaElegir, interpretar, type Intencion } from './conversacion/reglas';

/** Número de WhatsApp de la demo (público: es el que escribe el jugador). */
export const WA_NUMERO = (process.env.WA_NUMERO || '59894202607').replace(/\D/g, '');
const CODIGO_MIN = 10;
const VENTANA_HORAS = 24;

export interface WaBoton { id: string; titulo: string }
export interface WaMensaje { tipo: 'text' | 'botones' | 'lista'; texto: string; botones?: WaBoton[]; boton?: string }
export interface WaEntrada { waId: string; numeroId?: string; tipo: 'text' | 'interactive'; texto?: string; botonId?: string; mensajeId: string; fecha?: string }

// ─── Firma (HMAC SHA-256 del cuerpo crudo, mismo secreto en los dos lados) ────

export function firmar(cuerpo: string | Buffer, secreto: string): string {
  return `sha256=${createHmac('sha256', secreto).update(cuerpo).digest('hex')}`;
}

export function firmaValida(cuerpo: string | Buffer, firma: string | undefined, secreto: string | undefined): boolean {
  if (!secreto || !firma) return false;
  const a = Buffer.from(firmar(cuerpo, secreto));
  const b = Buffer.from(firma);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ─── Vinculación (código de 6 dígitos que el jugador manda desde su WhatsApp) ─

/** Lo pide la app (Perfil → Avisos → WhatsApp). Devuelve el código y el link wa.me listo para tocar. */
export async function crearCodigo(uid: string, clubId: string, nowDate = new Date()) {
  const member = await db.doc(`clubs/${clubId}/memberships/${uid}`).get();
  if (!member.exists) throw new HttpsError('permission-denied', 'No sos jugador de este club.');
  // Borra los códigos viejos de este jugador (uno vivo por vez).
  const viejos = await db.collection('waLinkCodes').where('uid', '==', uid).get();
  await Promise.all(viejos.docs.map((d) => d.ref.delete()));
  let codigo = '';
  for (let i = 0; i < 5 && !codigo; i++) {
    const c = String(randomInt(100000, 1000000));
    if (!(await db.doc(`waLinkCodes/${c}`).get()).exists) codigo = c;
  }
  if (!codigo) throw new HttpsError('unavailable', 'Probá de nuevo en un momento.');
  const expiresAt = new Date(nowDate.getTime() + CODIGO_MIN * 60000).toISOString();
  await db.doc(`waLinkCodes/${codigo}`).set({ uid, clubId, expiresAt, createdAt: now() });
  return { codigo, expiresAt, numero: WA_NUMERO, link: `https://wa.me/${WA_NUMERO}?text=${encodeURIComponent(`ARMA ${codigo}`)}` };
}

/** Prender o apagar los avisos por WhatsApp, o desvincular. */
export async function cambiarAjustes(uid: string, accion: 'prender' | 'apagar' | 'desvincular') {
  const ref = db.doc(`users/${uid}/whatsapp/estado`);
  const cur = await ref.get();
  if (!cur.exists) return { linked: false };
  const waId = cur.get('waId') as string;
  if (accion === 'desvincular') {
    await Promise.all([ref.delete(), db.doc(`waLinks/${waId}`).delete()]);
    return { linked: false };
  }
  await ref.set({ enabled: accion === 'prender', updatedAt: now() }, { merge: true });
  return { linked: true, enabled: accion === 'prender' };
}

function ultimos4(waId: string) {
  return waId.replace(/\D/g, '').slice(-4);
}

async function vincular(waId: string, codigo: string, nowDate: Date): Promise<WaMensaje[]> {
  const ref = db.doc(`waLinkCodes/${codigo}`);
  const snap = await ref.get();
  if (!snap.exists || (snap.get('expiresAt') as string) < nowDate.toISOString()) {
    return [{ tipo: 'text', texto: 'Ese código no existe o ya venció (dura 10 minutos). Pedí uno nuevo en la app: Perfil → Avisos → WhatsApp.' }];
  }
  const uid = snap.get('uid') as string;
  const clubId = snap.get('clubId') as string;
  // Un WhatsApp = un jugador. Si este número estaba con otra cuenta, se pasa a la nueva.
  const anterior = await db.doc(`waLinks/${waId}`).get();
  if (anterior.exists && anterior.get('uid') !== uid) await db.doc(`users/${anterior.get('uid')}/whatsapp/estado`).delete();
  const viejo = await db.doc(`users/${uid}/whatsapp/estado`).get();
  if (viejo.exists && viejo.get('waId') !== waId) await db.doc(`waLinks/${viejo.get('waId')}`).delete();
  const at = nowDate.toISOString();
  await Promise.all([
    db.doc(`waLinks/${waId}`).set({ uid, clubId, linkedAt: at, lastInboundAt: at }),
    db.doc(`users/${uid}/whatsapp/estado`).set({ waId, ultimos4: ultimos4(waId), enabled: true, clubId, linkedAt: at, updatedAt: now() }),
    ref.delete(),
  ]);
  const [m, club] = await Promise.all([db.doc(`clubs/${clubId}/memberships/${uid}`).get(), db.doc(`clubs/${clubId}`).get()]);
  const nombre = ((m.get('displayName') as string) || '').split(' ')[0] || 'Hola';
  return [
    { tipo: 'text', texto: `¡Listo, ${nombre}! Tu WhatsApp quedó vinculado a tu cuenta de ${club.get('name') || 'tu club'}. Lo que hagas acá se ve en la app y al revés. Para apagarlo: Perfil → Avisos → WhatsApp.` },
    menu(),
  ];
}

// ─── Mensajes ─────────────────────────────────────────────────────────────────

function menu(): WaMensaje {
  return {
    tipo: 'botones',
    texto: '¿Qué querés hacer?',
    botones: [
      { id: BOTON.jugar, titulo: 'Quiero jugar' },
      { id: BOTON.partidos, titulo: 'Mis partidos' },
      { id: BOTON.bajar, titulo: 'Bajarme' },
    ],
  };
}

function cuandoTexto(date: string, start: number, hoy: string) {
  const dia = date === hoy ? 'hoy' : date === addDaysISO(hoy, 1) ? 'mañana' : date.split('-').reverse().slice(0, 2).join('/');
  return `${dia} a las ${formatMinutes(start)}`;
}

/** Botones de la invitación (los usa notify al mandar un fill_invite por WhatsApp). */
export function botonesInvitacion(searchId: string): WaBoton[] {
  return [
    { id: BOTON.sumo(searchId), titulo: 'Me sumo' },
    { id: BOTON.noPuedo(searchId), titulo: 'No puedo' },
  ];
}

// ─── Entrada ─────────────────────────────────────────────────────────────────

/**
 * Procesa un mensaje del jugador y devuelve lo que hay que contestarle. Idempotente por mensajeId (Meta puede
 * mandar el mismo mensaje dos veces): la segunda vez devuelve lo mismo sin volver a ejecutar.
 */
export async function procesarEntrada(e: WaEntrada, nowDate = new Date()): Promise<{ enviar: WaMensaje[]; intencion?: Intencion['tipo'] }> {
  const waId = String(e.waId || '').replace(/\D/g, '').slice(0, 20);
  const mensajeId = String(e.mensajeId || '').slice(0, 200);
  if (!waId || !mensajeId) throw new HttpsError('invalid-argument', 'Faltan waId o mensajeId.');
  const idemRef = db.doc(`waEntradas/${encodeURIComponent(mensajeId).slice(0, 400)}`);
  const ya = await idemRef.get();
  if (ya.exists) return { enviar: (ya.get('enviar') as WaMensaje[]) ?? [], intencion: ya.get('intencion') };

  const hoy = isoDate(nowDate);
  const manana = addDaysISO(hoy, 1);
  const intencion = interpretar({ texto: e.texto, botonId: e.botonId }, hoy, manana);
  let enviar: WaMensaje[];
  let uid = '';
  let clubId = '';
  if (intencion.tipo === 'vincular') {
    enviar = await vincular(waId, intencion.codigo, nowDate);
  } else {
    const link = await db.doc(`waLinks/${waId}`).get();
    if (!link.exists) {
      enviar = [{ tipo: 'text', texto: 'Hola. Para usar Armá Partido por WhatsApp, vinculá tu cuenta: en la app entrá a Perfil → Avisos → WhatsApp y tocá "Vincular". Te va a abrir este chat con un código.' }];
    } else {
      uid = link.get('uid') as string;
      clubId = link.get('clubId') as string;
      await link.ref.update({ lastInboundAt: nowDate.toISOString() });
      enviar = await ejecutar(intencion, { uid, clubId, hoy, manana, nowDate });
    }
  }
  await idemRef.set({ waId, uid, clubId, intencion: intencion.tipo, texto: (e.texto ?? '').slice(0, 300), botonId: e.botonId ?? '', enviar, at: nowDate.toISOString(), createdAt: now() });
  return { enviar, intencion: intencion.tipo };
}

interface Ctx { uid: string; clubId: string; hoy: string; manana: string; nowDate: Date }

async function invitacionesAbiertas(c: Ctx) {
  const snap = await db.collection(`clubs/${c.clubId}/fillInvites`).where('uid', '==', c.uid).where('status', '==', 'sent').get();
  return snap.docs
    .map((d) => d.data() as FillInvite)
    .filter((i) => i.date >= c.hoy)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

async function misPartidos(c: Ctx) {
  const snap = await db.collection(`clubs/${c.clubId}/proposedMatches`).where('playerUids', 'array-contains', c.uid).get();
  const nowMin = c.nowDate.getHours() * 60 + c.nowDate.getMinutes();
  return snap.docs
    .map((d) => ({ ...(d.data() as ProposedMatch), id: d.id }))
    .filter((m) => m.status !== 'cancelled' && (m.date > c.hoy || (m.date === c.hoy && m.endMinute > nowMin)))
    .sort((a, b) => (a.date + String(a.startMinute).padStart(4, '0')).localeCompare(b.date + String(b.startMinute).padStart(4, '0')));
}

async function despues(clubId: string, nowDate: Date) {
  try {
    await syncAgentDecisions(clubId, nowDate);
    await updateLiveKpis(clubId, nowDate);
  } catch (err) {
    logger.warn('wa: no se pudo poner al día el panel', { err: String(err) });
  }
}

async function ejecutar(i: Intencion, c: Ctx): Promise<WaMensaje[]> {
  switch (i.tipo) {
    case 'menu':
    case 'no_entiendo':
      return [...(i.tipo === 'no_entiendo' ? [{ tipo: 'text' as const, texto: 'No te entendí. Podés escribir, por ejemplo, "quiero jugar hoy a las 19", o tocar una opción.' }] : []), menu()];

    case 'me_sumo':
    case 'no_puedo': {
      let searchId = i.searchId;
      if (!searchId) {
        const abiertas = await invitacionesAbiertas(c);
        if (!abiertas.length) return [{ tipo: 'text', texto: 'No tenés invitaciones abiertas ahora. Si querés jugar, escribí "quiero jugar".' }, menu()];
        searchId = abiertas[0].searchId;
      }
      const s = (await db.doc(`clubs/${c.clubId}/fillSearches/${searchId}`).get()).data() as FillSearch | undefined;
      if (!s) return [{ tipo: 'text', texto: 'Esa búsqueda ya no existe.' }];
      const cuando = `${s.courtName}, ${cuandoTexto(s.date, s.startMinute, c.hoy)}`;
      if (i.tipo === 'no_puedo') {
        await declineInvite({ clubId: c.clubId, searchId, uid: c.uid, nowDate: c.nowDate });
        await db.doc(`clubs/${c.clubId}/fillInvites/${searchId}_${c.uid}`).set({ channel: 'whatsapp' }, { merge: true });
        await despues(c.clubId, c.nowDate);
        return [{ tipo: 'text', texto: `Listo, no te guardo lugar en ${cuando}. Gracias por avisar.` }];
      }
      const r = await claimSeat({ clubId: c.clubId, searchId, uid: c.uid, nowDate: c.nowDate });
      if (r === 'won') {
        await db.doc(`clubs/${c.clubId}/fillInvites/${searchId}_${c.uid}`).set({ channel: 'whatsapp' }, { merge: true });
        await despues(c.clubId, c.nowDate);
        const s2 = (await db.doc(`clubs/${c.clubId}/fillSearches/${searchId}`).get()).data() as FillSearch;
        const lleno = s2.seatsFilled >= s2.seatsNeeded;
        return [{ tipo: 'text', texto: lleno ? `¡Adentro! ${cuando}. Ya son 4: el partido quedó confirmado y la cancha reservada. Pagás tu parte ($${s.pricePerPlayer}) en el club.` : `¡Adentro! ${cuando}. Van ${s2.seatsFilled} de ${s2.seatsNeeded}; te aviso cuando se complete. Tu parte: $${s.pricePerPlayer}.` }];
      }
      const motivo = r === 'busy' ? 'ya tenés otro partido a esa hora' : r === 'late' ? 'se completó justo antes' : 'esa búsqueda ya cerró';
      return [{ tipo: 'text', texto: `No pude sumarte a ${cuando}: ${motivo}.` }];
    }

    case 'mis_partidos': {
      const ms = await misPartidos(c);
      if (!ms.length) return [{ tipo: 'text', texto: 'No tenés partidos por jugar. Escribí "quiero jugar" y te busco uno.' }];
      const lineas = ms.slice(0, 6).map((m) => `• ${m.courtName}, ${cuandoTexto(m.date, m.startMinute, c.hoy)}: ${m.status === 'confirmed' ? 'confirmado' : `${m.playerUids.length} de 4`}`);
      return [{ tipo: 'text', texto: `Tus partidos:\n${lineas.join('\n')}\n\nTambién los ves en la app, en Inicio.` }];
    }

    case 'bajarme': {
      const ms = await misPartidos(c);
      if (!ms.length) return [{ tipo: 'text', texto: 'No tenés partidos por jugar, no hay de qué bajarse.' }];
      if (i.matchId || ms.length === 1) {
        const m = ms.find((x) => x.id === i.matchId) ?? ms[0];
        return [{ tipo: 'botones', texto: `¿Te bajás de ${m.courtName}, ${cuandoTexto(m.date, m.startMinute, c.hoy)}? La app busca reemplazo enseguida.`, botones: [{ id: BOTON.bajarOk(m.id), titulo: 'Sí, me bajo' }, { id: BOTON.menu, titulo: 'No, sigo' }] }];
      }
      return [{ tipo: 'lista', texto: '¿De qué partido te bajás?', boton: 'Elegir', botones: ms.slice(0, 10).map((m) => ({ id: BOTON.bajarPartido(m.id), titulo: `${m.courtName} ${cuandoTexto(m.date, m.startMinute, c.hoy)}`.slice(0, 24) })) }];
    }

    case 'bajarme_ok': {
      try {
        const r = await dropFromMatch({ clubId: c.clubId, matchId: i.matchId, uid: c.uid, nowDate: c.nowDate });
        await despues(c.clubId, c.nowDate);
        if (r.status === 'searching') return [{ tipo: 'text', texto: `Listo, te bajaste. La app ya está buscando reemplazo${r.late ? ' (como faltaba poco, si no aparece nadie puede contar como falta)' : ''}. Los demás ven el cambio en la app.` }];
        if (r.status === 'cancelled') return [{ tipo: 'text', texto: 'Listo, te bajaste. Eras el último del partido, así que se canceló y la cancha quedó libre.' }];
        return [{ tipo: 'text', texto: 'Listo, te bajaste del partido.' }];
      } catch (err) {
        return [{ tipo: 'text', texto: err instanceof HttpsError ? err.message : 'No pude bajarte. Probá desde la app.' }];
      }
    }

    case 'quiero_jugar': {
      if (!i.franja) {
        const nowMin = c.nowDate.getHours() * 60 + c.nowDate.getMinutes();
        const club = await db.doc(`clubs/${c.clubId}`).get();
        const todas = franjasParaElegir(c.hoy, c.manana, nowMin, ((club.get('openHour') as number) ?? 8) * 60, ((club.get('closeHour') as number) ?? 24) * 60)
          .filter((f) => !i.dia || (i.dia === 'hoy' ? f.date === c.hoy : f.date === c.manana));
        const fr = await franjasConLugar(c.clubId, todas, c.nowDate);
        if (!fr.length) return [{ tipo: 'text', texto: todas.length ? 'No hay canchas libres en esos horarios. Probá más tarde o escribí otro día.' : 'Hoy ya no queda tiempo para armar. Probá "quiero jugar mañana".' }];
        return [{ tipo: 'lista', texto: '¿Cuándo querés jugar? También podés escribir la hora, por ejemplo "hoy a las 19".', boton: 'Elegir horario', botones: fr.map((f) => ({ id: BOTON.franja(f), titulo: f.titulo })) }];
      }
      const r = await pedirPartido({ clubId: c.clubId, uid: c.uid, date: i.franja.date, fromMinute: i.franja.fromMinute, toMinute: i.franja.toMinute, channel: 'whatsapp', nowDate: c.nowDate });
      await despues(c.clubId, c.nowDate);
      if (r.status === 'joined') {
        const cuando = `${r.courtName}, ${cuandoTexto(r.date, r.startMinute, c.hoy)}`;
        if (!r.opened) return [{ tipo: 'text', texto: `¡Hay uno armándose! Te sumé a ${cuando}. Van ${r.seatsFilled} de ${r.seatsNeeded}; te aviso cuando se complete.` }];
        const avisos = r.quiet ? 'De 23 a 8 la app no manda avisos: la primera tanda sale a las 8.' : `Ya avisé a ${r.invited} jugadores de tu categoría.`;
        return [{ tipo: 'text', texto: `Listo: armé ${cuando} y ya estás adentro (${r.seatsFilled} de ${r.seatsNeeded}). ${avisos} Te escribo cuando se complete.` }];
      }
      if (r.status === 'busy') return [{ tipo: 'text', texto: 'Ya tenés un partido a esa hora. Escribí "mis partidos" para verlo.' }];
      if (r.status === 'few_players') return [{ tipo: 'text', texto: `En esa franja hay pocos jugadores de tu categoría libres (${r.detail}), no alcanza para armar. Probá otro horario.` }, { tipo: 'botones', texto: '¿Otro horario?', botones: [{ id: BOTON.jugar, titulo: 'Ver horarios' }] }];
      if (r.status === 'not_member') return [{ tipo: 'text', texto: 'No encuentro tu cuenta en el club. Revisá en la app.' }];
      return [{ tipo: 'text', texto: `${r.detail ?? 'No hay canchas libres en esa franja.'} Tocá "Ver horarios" y te muestro solo los que tienen lugar.` }, { tipo: 'botones', texto: '¿Otro horario?', botones: [{ id: BOTON.jugar, titulo: 'Ver horarios' }] }];
    }
    default:
      return [menu()];
  }
}

// ─── Salida (avisos) ─────────────────────────────────────────────────────────

export type WaSalidaStatus = 'enviado' | 'sin_puente' | 'fuera_de_ventana' | 'apagado' | 'error';

/**
 * Manda un aviso por WhatsApp si el jugador lo vinculó y lo tiene prendido. Nunca tira error.
 * Solo dentro de las 24 h desde su último mensaje (fuera de eso Meta pide plantillas pagas: decisión de Ber).
 * Cada intento queda en waSalidas con su resultado real.
 */
export async function enviarWhatsApp(uid: string, mensajes: WaMensaje[], meta: { clubId: string; motivo: string }, nowDate = new Date()): Promise<WaSalidaStatus> {
  if (isFakePlayer(uid)) return 'apagado';
  try {
    const est = await db.doc(`users/${uid}/whatsapp/estado`).get();
    if (!est.exists || est.get('enabled') !== true) return 'apagado';
    const waId = est.get('waId') as string;
    const link = await db.doc(`waLinks/${waId}`).get();
    const last = (link.get('lastInboundAt') as string | undefined) ?? '';
    let status: WaSalidaStatus;
    const url = process.env.WA_PUENTE_URL;
    const secreto = process.env.WA_PUENTE_SECRET;
    if (!last || nowDate.getTime() - Date.parse(last) > VENTANA_HORAS * 3600000) status = 'fuera_de_ventana';
    else if (!url || !secreto) status = 'sin_puente';
    else {
      const cuerpo = JSON.stringify({ waId, mensajes });
      try {
        const res = await fetch(`${url.replace(/\/$/, '')}/wa/enviar`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AP-Firma': firmar(cuerpo, secreto) }, body: cuerpo });
        status = res.ok ? 'enviado' : 'error';
      } catch {
        status = 'error';
      }
    }
    await db.collection('waSalidas').add({ uid, waUltimos4: ultimos4(waId), clubId: meta.clubId, motivo: meta.motivo, mensajes, status, at: nowDate.toISOString(), createdAt: now() });
    return status;
  } catch (err) {
    logger.error('wa: aviso falló', { uid, err: String(err) });
    return 'error';
  }
}
