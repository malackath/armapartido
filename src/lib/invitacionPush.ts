// Push de invitaciones de "Falta uno" (04/12/2026, prueba de Ber en el iPhone): el toque en la notificación tiene que
// abrir la invitación exacta. Lo usan el servidor (functions/src/notify.ts), el service worker de avisos (misma forma
// de link, public/firebase-messaging-sw.js), App.tsx y FaltaUno.tsx. Sin Firebase: se prueba con scripts/test-push.ts.
import type { FillInvite, FillSearch } from '../types/padel';

/** Link que abre la app al tocar el push: pantalla, club y, si hay, la invitación (`invite` = id de la búsqueda). */
export function pushLink(tab: string, clubId: string, searchId?: string): string {
  return `/?tab=${encodeURIComponent(tab)}&clubId=${encodeURIComponent(clubId)}${searchId ? `&invite=${encodeURIComponent(searchId)}` : ''}`;
}

/** Estado de una invitación que ya no se puede aceptar (la que pidió ver un push). Null = sigue abierta. */
export function closedInviteState(
  invite: Pick<FillInvite, 'status' | 'date'>,
  search: Pick<FillSearch, 'status'> | undefined,
  today: string
): { title: string; text: string; tone: 'ok' | 'wait' } | null {
  if (invite.status === 'won') return { title: 'Ya estás en este partido', text: 'Entraste con "Me sumo". Les avisamos a los demás.', tone: 'ok' };
  if (invite.status === 'declined') return { title: 'Dijiste que no podés', text: 'Te tenemos en cuenta para la próxima.', tone: 'wait' };
  if (invite.status === 'late' || search?.status === 'filled') {
    return { title: 'Este partido ya se completó', text: 'Entraron otros antes. No te descontamos este aviso: te avisamos en el próximo.', tone: 'wait' };
  }
  if (invite.status === 'expired' || invite.date < today || (search && search.status !== 'searching')) {
    return { title: 'Esta invitación venció', text: 'La búsqueda ya cerró. Te tenemos en cuenta para la próxima.', tone: 'wait' };
  }
  return null;
}
