// Respuestas de los jugadores virtuales de la demo (AI_AGENT §6). Puro y con semilla.
// La DECISIÓN es simulada; la acción la ejecuta el servidor con claimSeat / declineInvite reales.
import type { VirtualConfig } from '../../types/demo';
import { hash01, type VirtualPlayer } from './jugadores';

export const DEFAULT_VIRTUAL: Required<VirtualConfig> = { acceptRate: 0.65, noAnswerRate: 0.1, delaySeconds: [15, 60], seed: 42, leaveSeatForYouSeconds: 180 };

export type VirtualAnswer = { kind: 'accept' | 'decline'; afterSeconds: number } | { kind: 'silent' };

/**
 * Qué contesta un virtual a una invitación. Puro y con semilla: misma invitación + misma semilla = misma respuesta.
 * Base = aceptación individual del jugador escalada por la del centro de control; baja a la mitad si es una hora que evita.
 */
export function virtualAnswer(player: Pick<VirtualPlayer, 'acceptRate' | 'silent' | 'delaySeconds' | 'avoidHours'>, inviteId: string, startMinute: number, cfg: VirtualConfig): VirtualAnswer {
  const roll = (salt: string) => hash01(`${cfg.seed}|${inviteId}|${salt}`);
  if (player.silent || roll('silencio') < cfg.noAnswerRate) return { kind: 'silent' };
  let p = Math.min(0.95, player.acceptRate * (cfg.acceptRate / 0.6));
  if (player.avoidHours.includes(Math.floor(startMinute / 60))) p *= 0.5;
  const [lo, hi] = cfg.delaySeconds;
  const afterSeconds = Math.round(lo + (hi - lo) * roll('demora') * 0.6 + (hi - lo) * 0.4 * Math.min(1, player.delaySeconds / 60));
  return { kind: roll('acepta') < p ? 'accept' : 'decline', afterSeconds };
}

