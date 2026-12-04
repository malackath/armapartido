// Datos del centro de control, decisiones de la IA y panel en vivo (solo lectura; todo lo escribe el servidor).
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../lib/firebase';
import type { AgentDecision, DemoConfig, DemoFeedItem, DemoScenario, LiveKpis, VirtualConfig } from '../types/demo';
import type { FillInvite, FillSearch } from '../types/padel';
import { callArmado } from './firestoreService';

function useDoc<T>(path: string | null): T | null {
  const [v, setV] = useState<T | null>(null);
  useEffect(() => {
    if (!path) return setV(null);
    const parts = path.split('/');
    return onSnapshot(doc(db, parts[0], ...parts.slice(1)), (s) => setV(s.exists() ? (s.data() as T) : null), () => setV(null));
  }, [path]);
  return v;
}

export const useLiveKpis = (clubId?: string) => useDoc<LiveKpis>(clubId ? `clubs/${clubId}/kpis/live` : null);
export const useDemoConfig = (clubId?: string) => useDoc<DemoConfig & { cancelCandidate?: { matchId: string; uid: string } | null }>(clubId ? `clubs/${clubId}/demo/config` : null);

export function useDemoFeed(clubId?: string, max = 60): DemoFeedItem[] {
  const [items, setItems] = useState<DemoFeedItem[]>([]);
  useEffect(() => {
    if (!clubId) return setItems([]);
    const q = query(collection(db, 'clubs', clubId, 'demoFeed'), orderBy('at', 'desc'), limit(max));
    return onSnapshot(q, (s) => setItems(s.docs.map((d) => d.data() as DemoFeedItem)), () => setItems([]));
  }, [clubId, max]);
  return items;
}

export function useAgentDecisions(clubId?: string, fromDate?: string): AgentDecision[] {
  const [items, setItems] = useState<AgentDecision[]>([]);
  useEffect(() => {
    if (!clubId) return setItems([]);
    const base = collection(db, 'clubs', clubId, 'agentDecisions');
    const q = fromDate ? query(base, where('slot.date', '>=', fromDate)) : base;
    return onSnapshot(q, (s) => {
      const list = s.docs.map((d) => d.data() as AgentDecision);
      const ts = (d: AgentDecision) => (d.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      setItems(list.sort((a, b) => ts(b) - ts(a)));
    }, () => setItems([]));
  }, [clubId, fromDate]);
  return items;
}

/** Búsquedas abiertas y sus invitaciones (para "Forzar respuesta"). */
export function useOpenInvites(clubId?: string): { searches: FillSearch[]; invites: FillInvite[] } {
  const [searches, setSearches] = useState<FillSearch[]>([]);
  const [invites, setInvites] = useState<FillInvite[]>([]);
  useEffect(() => {
    if (!clubId) return;
    const u1 = onSnapshot(query(collection(db, 'clubs', clubId, 'fillSearches'), where('clubId', '==', clubId), where('status', '==', 'searching')), (s) => setSearches(s.docs.map((d) => d.data() as FillSearch)), () => setSearches([]));
    const u2 = onSnapshot(query(collection(db, 'clubs', clubId, 'fillInvites'), where('clubId', '==', clubId), where('status', '==', 'sent')), (s) => setInvites(s.docs.map((d) => d.data() as FillInvite)), () => setInvites([]));
    return () => { u1(); u2(); };
  }, [clubId]);
  return { searches, invites };
}

const P = (clubId: string) => `clubs/${clubId}/demo`;
// T-15b (04/12/2026): Los Jacarandás y Club del Parque los rearma el servidor (`demoReiniciarMuestra`); el celular ya no
// escribe esos clubes ni demo/meta (las reglas cerradas de la demo no lo dejan).
export type ReinicioMuestra =
  | { hecho: true; escritos: number; borrados: number; motivo: string }
  | { hecho: false; razon: 'en_hora' | 'ocupado' | 'sin_meta' };
/** Botón "Reiniciar demo" (dueña de la muestra o plataforma). */
export const demoReiniciarMuestra = () => callArmado<ReinicioMuestra>('demoReiniciarMuestra', { forzar: true }, 'demo/meta');
/** Al entrar a la demo: el servidor la rearma solo si pasaron más de 2 h (o es otro día). */
export const demoPonerMuestraEnHora = () => callArmado<ReinicioMuestra>('demoReiniciarMuestra', { forzar: false }, 'demo/meta');

export const demoCargarEscenario = (clubId: string, escenario: DemoScenario, seed = 42) =>
  callArmado<{ written: number; deleted: number; opened: number }>('demoEscenarioCargar', { clubId, escenario, seed }, P(clubId));
export const demoEjecutar = (clubId: string, que: 'agente' | 'reloj' | 'armado' | 'virtuales') => callArmado<unknown>('demoEjecutar', { clubId, que }, P(clubId));
export const demoLatido = (clubId: string) => callArmado<{ accepted: number; declined: number; waiting: number; changed: number }>('demoLatido', { clubId }, P(clubId));
export const demoCancelar = (clubId: string, matchId?: string, uid?: string) => callArmado<unknown>('demoCancelar', { clubId, ...(matchId ? { matchId } : {}), ...(uid ? { uid } : {}) }, P(clubId));
export const demoForzar = (clubId: string, inviteId: string, decision: 'accept' | 'decline') => callArmado<unknown>('demoForzarRespuesta', { clubId, inviteId, decision }, P(clubId));
export const demoGuardarVirtuales = (clubId: string, virtual: VirtualConfig) => callArmado<unknown>('demoConfigGuardar', { clubId, virtual }, P(clubId));
export const demoAvisoPrueba = (clubId: string) => callArmado<{ sent: boolean }>('demoAvisoPrueba', { clubId }, P(clubId));
export const agenteRevisar = (clubId: string) => callArmado<{ opened: string[]; skipped: number }>('agenteRevisar', { clubId }, `clubs/${clubId}/agentDecisions`);

export const isVirtualUid = (uid: string) => uid.startsWith('demo-v');

export interface WaMensaje { tipo: 'text' | 'botones' | 'lista'; texto: string; botones?: { id: string; titulo: string }[]; boton?: string }
/** Probador de WhatsApp (solo demo): misma lógica que el puente real, sin pasar por Meta. */
export const demoWhatsapp = (clubId: string, m: { texto?: string; botonId?: string }) =>
  callArmado<{ enviar: WaMensaje[]; intencion?: string }>('demoWhatsapp', { clubId, ...m }, 'demo');
