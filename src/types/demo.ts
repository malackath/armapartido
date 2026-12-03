// Tipos de la demo comercial con agente (API_CONTRACTS §2). Contratos compartidos entre la app y el servidor.
import type { AutoFillBand, Modality } from './padel';

export type AgentDecisionKind = 'free_slot' | 'fill_seat' | 'match_built' | 'skipped';
/** player_request: un jugador pidió partido (por WhatsApp o la app) y el agente le abrió un turno. */
export type AgentTrigger = 'clock' | 'manual' | 'booking_cancelled' | 'player_dropped' | 'scenario' | 'player_request';
export type AgentOutcome = 'pending' | 'filled' | 'unfilled' | 'taken' | 'skipped';
export type AgentActorKind = 'agent' | 'human' | 'virtual' | 'system';
export type AgentExclusion = 'avoid' | 'busy' | 'cap' | 'category' | 'gender' | 'quiet' | 'blocked' | 'availability';

export interface AgentCandidate {
  uid: string;
  name: string;
  category: number;
  score: number;
  virtual: boolean;
  /** Desglose del orden: días sin jugar, distancia de categoría, amigos, etc. */
  parts: Record<string, number>;
  excludedBecause?: AgentExclusion;
}

export interface AgentAction {
  at: string;
  what: 'search_opened' | 'wave_sent' | 'seat_won' | 'declined' | 'booking_confirmed' | 'closed';
  actor: { kind: AgentActorKind; uid?: string; name?: string };
  detail?: string;
}

export interface AgentSlotRef {
  courtId: string;
  courtName: string;
  date: string;
  startMinute: number;
  endMinute: number;
}

/** clubs/{club}/agentDecisions/{id}: una por cada cosa que el agente decidió (solo servidor). */
export interface AgentDecision {
  id: string;
  clubId: string;
  kind: AgentDecisionKind;
  trigger: AgentTrigger;
  slot: AgentSlotRef;
  window?: { minCategory: number; maxCategory: number; modality: Modality };
  /** Candidatos ordenados (máx. 40) y los que quedaron afuera con el motivo. */
  candidates: AgentCandidate[];
  /** Cuántos había en total en la ventana elegida (puede ser más que los guardados). */
  candidateCount: number;
  /** Lugares a llenar (4 en un turno libre, 1 si se bajó uno). Sin dato = 4. */
  seatsNeeded?: number;
  /** Mínimo de candidatos que pide el club para abrir. */
  minCandidates: number;
  /** A quién se avisó en la primera tanda. */
  chosenUids: string[];
  actions: AgentAction[];
  outcome: AgentOutcome;
  /** Por qué no se abrió (kind 'skipped'). */
  skipReason?: 'few_players' | 'too_late' | 'limit';
  recoveredAmount?: number;
  secondsToFill?: number;
  /** Uids de los que terminaron jugando (en orden de llegada). */
  filledUids?: string[];
  filledNames?: string[];
  searchId?: string;
  bookingId?: string;
  lockId?: string;
  explanation: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  /** Quién pidió el partido (trigger player_request) y por dónde. */
  requestedBy?: { uid: string; name: string; channel: 'whatsapp' | 'app' };
}

/** Configuración del agente del club (`Club.agent`). Sin dato = apagado. */
export interface AgentConfig {
  enabled: boolean;
  bands: AutoFillBand[];
  maxPerRun: number;
  minCandidates: number;
  /** Minutos mínimos entre ahora y el turno para abrir (se suma al cierre de 2 h de la búsqueda automática). */
  minLeadMinutes: number;
  /** Días que mira: 1 = solo hoy, 2 = hoy y mañana (sin dato = 2). */
  horizonDays?: 1 | 2;
}

/** Reglas de los jugadores virtuales de la demo (`clubs/{club}/demo/config`). */
export interface VirtualConfig {
  acceptRate: number;
  noAnswerRate: number;
  delaySeconds: [number, number];
  seed: number;
  /**
   * Mientras "Vos" tiene la invitación sin contestar, los virtuales dejan el último lugar libre durante estos
   * segundos (se muestra en el centro de control: es una regla de la simulación, no del motor).
   */
  leaveSeatForYouSeconds?: number;
}

export interface DemoConfig {
  scenario: DemoScenario;
  seed: number;
  virtual: VirtualConfig;
  /** Cuenta del jugador que maneja Ber en el iPhone ("Vos"). */
  youUid?: string;
  /** Turno vacío del guion. */
  target?: { courtId: string; date: string; startMinute: number } | null;
  /** Última carga del escenario. */
  loadedAt?: string;
  updatedAt?: unknown;
}

export type DemoScenario = 'base' | 'hora_pico' | 'cancelacion' | 'lluvia';

/** Perfil de comportamiento de un jugador virtual (en `clubs/{club}/demoVirtuals/{uid}`, solo servidor). */
export interface VirtualProfile {
  uid: string;
  acceptRate: number;
  /** Nunca contesta. */
  silent: boolean;
  /** Demora típica en segundos. */
  delaySeconds: number;
  /** Horas de inicio que evita ("20" = 20:00). */
  avoidHours: number[];
}

/** clubs/{club}/kpis/live (solo servidor). */
export interface LiveKpis {
  date: string;
  occupancyPct: number;
  occupancyPctWeek: number;
  recoveredAmountToday: number;
  recoveredAmountMonth: number;
  /** Recuperado hoy en turnos que todavía no se jugaron (se cuenta cuando termina el turno). */
  recoveredAmountPendingToday: number;
  matchesGeneratedToday: number;
  invitesSent: number;
  invitesWon: number;
  invitesDeclined: number;
  invitesNoAnswer: number;
  fillRatePct: number;
  medianSecondsToFill: number;
  agentDecisionsToday: number;
  updatedAt?: unknown;
}

/** Línea del registro "En vivo" del centro de control (clubs/{club}/demoFeed, solo servidor). */
export interface DemoFeedItem {
  id: string;
  at: string;
  actor: AgentActorKind;
  uid?: string;
  name?: string;
  text: string;
  decisionId?: string;
}
