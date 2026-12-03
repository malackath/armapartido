// Explicación en español de una decisión del agente (AI_AGENT §4). Pura: solo usa los datos guardados en la
// decisión, nunca inventa motivos. La usan el servidor (al guardar) y la pantalla "Decisiones de la IA".
import type { AgentDecision, AgentExclusion } from '../types/demo';
import { formatCategory, formatMinutes } from './padelUtils';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "hoy", "mañana" o "el jueves 10/12", relativo a `today`. */
export function cuando(date: string, today: string): string {
  if (date === today) return 'hoy';
  const d = new Date(`${date}T12:00:00`);
  const t = new Date(`${today}T12:00:00`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86400000);
  if (diff === 1) return 'mañana';
  if (diff === -1) return 'ayer';
  return `el ${DIAS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function rangoCategorias(min: number, max: number): string {
  return min === max ? formatCategory(min) : `${formatCategory(min)} a ${formatCategory(max)}`;
}

export function duracion(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r ? `${m} min ${r} s` : `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

export function pesos(n: number): string {
  return `$ ${Math.round(n).toLocaleString('es-UY')}`;
}

const MOTIVOS: Record<AgentExclusion, [string, string]> = {
  avoid: ['por "prefiero no"', 'por "prefiero no"'],
  busy: ['porque ya juega a esa hora', 'porque ya juegan a esa hora'],
  cap: ['porque llegó a su tope de avisos', 'porque llegaron a su tope de avisos'],
  category: ['por categoría', 'por categoría'],
  gender: ['por la modalidad', 'por la modalidad'],
  quiet: ['por el horario de silencio', 'por el horario de silencio'],
  blocked: ['porque está bloqueado', 'porque están bloqueados'],
  availability: ['porque no dijo que puede a esa hora', 'porque no dijeron que pueden a esa hora'],
};

const MODALIDAD: Record<string, string> = { masculino: 'masculino', femenino: 'femenino', mixto: 'mixto' };

function lista(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Texto de la decisión. `today` en formato AAAA-MM-DD (hora de Montevideo). */
export function explicarDecision(d: AgentDecision, today: string): string {
  const s = d.slot;
  const titulo = `${s.courtName}, ${cuando(s.date, today)} ${formatMinutes(s.startMinute)}`;
  const partes: string[] = [];

  if (d.kind === 'skipped') {
    if (d.skipReason === 'few_players') {
      partes.push(`${titulo}: estaba libre pero no abrí la búsqueda. Había ${d.candidateCount} jugador${d.candidateCount === 1 ? '' : 'es'} que pueden a esa hora y el club pide al menos ${d.minCandidates}, para no gastar avisos.`);
    } else if (d.skipReason === 'too_late') {
      partes.push(`${titulo}: estaba libre pero ya no daba el tiempo para juntar 4 antes del cierre.`);
    } else {
      partes.push(`${titulo}: estaba libre pero esta revisión ya abrió el máximo de búsquedas que permite el club.`);
    }
    return partes.join(' ');
  }

  const w = d.window;
  const rango = w ? rangoCategorias(w.minCategory, w.maxCategory) : '';
  if (d.kind === 'fill_seat') {
    partes.push(`${titulo}: se bajó un jugador de un partido armado. Busqué reemplazo${rango ? ` de ${rango}` : ''}.`);
  } else if (d.trigger === 'player_request' && d.requestedBy) {
    partes.push(
      `${d.requestedBy.name} pidió partido${d.requestedBy.channel === 'whatsapp' ? ' por WhatsApp' : ''}. ${titulo} estaba libre y había ${d.candidateCount} jugadores${rango ? ` de ${rango}` : ''} que pueden a esa hora: abrí la búsqueda con ${d.requestedBy.name} adentro.`
    );
  } else {
    partes.push(
      `${titulo} estaba libre. Abrí la búsqueda porque había ${d.candidateCount} jugadores${rango ? ` de ${rango}` : ''}${w && w.modality !== 'mixto' ? ` (${MODALIDAD[w.modality]})` : ''} que dijeron que pueden a esa hora (mínimo ${d.minCandidates}).`
    );
  }

  const elegidos = d.chosenUids
    .map((uid) => d.candidates.find((c) => c.uid === uid))
    .filter((c): c is NonNullable<typeof c> => !!c);
  if (elegidos.length) {
    const muestra = elegidos.slice(0, 3).map((c) => {
      const dias = c.parts.diasSinJugar;
      const nombre = c.name.split(' ')[0];
      return dias !== undefined && dias < 99 ? `${nombre} ${dias} día${dias === 1 ? '' : 's'}` : nombre;
    });
    partes.push(`Avisé primero a ${d.chosenUids.length}: los de categoría más cercana y que llevan más días sin jugar (${muestra.join(', ')}${elegidos.length > 3 ? '…' : ''}).`);
  }

  const conteo = new Map<string, number>();
  for (const c of d.candidates) if (c.excludedBecause) conteo.set(c.excludedBecause, (conteo.get(c.excludedBecause) ?? 0) + 1);
  if (conteo.size) {
    const motivos = [...conteo.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `a ${n} ${MOTIVOS[k as AgentExclusion][n === 1 ? 0 : 1]}`);
    partes.push(`No avisé ${lista(motivos)}.`);
  }

  const sumados = d.actions.filter((a) => a.what === 'seat_won');
  const rechazos = d.actions.filter((a) => a.what === 'declined').length;
  if (d.outcome === 'filled') {
    const quienes = sumados.map((a) => `${(a.actor.name ?? 'Jugador').split(' ')[0]} (${a.actor.kind === 'virtual' ? 'virtual' : 'con cuenta'})`);
    partes.push(`Se completó${d.secondsToFill !== undefined ? ` en ${duracion(d.secondsToFill)}` : ''}: ${lista(quienes)}.`);
    if (rechazos) partes.push(`${rechazos} dijo${rechazos === 1 ? '' : 'eron'} que no.`);
    if (d.bookingId) partes.push(`Cancha reservada sin choques${d.lockId ? ` (candado ${d.lockId})` : ''}.`);
    if (d.recoveredAmount) partes.push(`Recuperado: ${pesos(d.recoveredAmount)}.`);
  } else if (d.outcome === 'pending') {
    if (!d.chosenUids.length) partes.push('Todavía no avisé a nadie: de 23 a 8 la app no manda avisos, la primera tanda sale a las 8.');
    else partes.push(`Van ${sumados.length} de ${d.seatsNeeded ?? 4}${rechazos ? `, ${rechazos} dijo${rechazos === 1 ? '' : 'eron'} que no` : ''}. Sigo esperando respuestas.`);
  } else if (d.outcome === 'taken') {
    partes.push('Alguien reservó la cancha antes de que se juntaran los 4: apagué la búsqueda y avisé a los que se habían sumado.');
  } else if (d.outcome === 'unfilled') {
    partes.push(`Cerré la búsqueda sin llenarla: se sumaron ${sumados.length} de ${d.seatsNeeded ?? 4}.`);
  }
  return partes.join(' ');
}
