// Intérprete de mensajes de WhatsApp para Armá Partido (versión 1: reglas, sin IA y sin costo).
// Puro: no toca Firebase. Lo usa functions/src/whatsapp.ts. La capa con un modelo de lenguaje queda apagada
// (CONVERSACION_LLM=apagado): si algún día se prende, solo cambia cómo se llega a una Intencion, no lo que se hace.

export type Franja = { date: string; fromMinute: number; toMinute: number };

export type Intencion =
  | { tipo: 'vincular'; codigo: string }
  | { tipo: 'menu' }
  | { tipo: 'quiero_jugar'; franja?: Franja; dia?: 'hoy' | 'manana' }
  | { tipo: 'me_sumo'; searchId?: string }
  | { tipo: 'no_puedo'; searchId?: string }
  | { tipo: 'mis_partidos' }
  | { tipo: 'bajarme'; matchId?: string }
  | { tipo: 'bajarme_ok'; matchId: string }
  | { tipo: 'no_entiendo' };

/** Ids de los botones y filas que manda la app (el Worker los devuelve tal cual en botonId). */
export const BOTON = {
  jugar: 'menu:jugar',
  partidos: 'menu:partidos',
  bajar: 'menu:bajar',
  menu: 'menu',
  sumo: (searchId: string) => `sumo:${searchId}`,
  noPuedo: (searchId: string) => `nopuedo:${searchId}`,
  franja: (f: Franja) => `jugar:${f.date}:${f.fromMinute}-${f.toMinute}`,
  bajarPartido: (matchId: string) => `bajar:${matchId}`,
  bajarOk: (matchId: string) => `bajarok:${matchId}`,
};

const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

function sinTildes(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function interpretarBoton(botonId: string): Intencion | null {
  if (botonId === BOTON.jugar) return { tipo: 'quiero_jugar' };
  if (botonId === BOTON.partidos) return { tipo: 'mis_partidos' };
  if (botonId === BOTON.bajar) return { tipo: 'bajarme' };
  if (botonId === BOTON.menu) return { tipo: 'menu' };
  const [k, ...rest] = botonId.split(':');
  const v = rest.join(':');
  if (k === 'sumo' && ID_RE.test(v)) return { tipo: 'me_sumo', searchId: v };
  if (k === 'nopuedo' && ID_RE.test(v)) return { tipo: 'no_puedo', searchId: v };
  if (k === 'bajar' && ID_RE.test(v)) return { tipo: 'bajarme', matchId: v };
  if (k === 'bajarok' && ID_RE.test(v)) return { tipo: 'bajarme_ok', matchId: v };
  if (k === 'jugar') {
    const m = v.match(/^(\d{4}-\d{2}-\d{2}):(\d{1,4})-(\d{1,4})$/);
    if (m) {
      const fromMinute = Number(m[2]);
      const toMinute = Number(m[3]);
      if (fromMinute < toMinute && toMinute <= 24 * 60) return { tipo: 'quiero_jugar', franja: { date: m[1], fromMinute, toMinute } };
    }
  }
  return null;
}

/** Hora suelta en el texto: "a las 19", "19:30", "19.30", "19 hs", "7 de la tarde". Devuelve minutos o null. */
export function horaDelTexto(t: string): number | null {
  const m = t.match(/\b(?:a las |tipo |a eso de )?([01]?\d|2[0-3])(?:[:.h]([0-5]\d))?\s*(hs|h|horas)?\b(\s*de la (tarde|noche|manana))?/);
  if (!m) return null;
  // Un número solo ("2") sin "a las", sin minutos y sin "hs" no es una hora (puede ser "somos 2").
  const explicita = /a las|tipo|a eso de/.test(m[0]) || m[2] !== undefined || m[3] !== undefined || m[4] !== undefined;
  if (!explicita) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if ((m[5] === 'tarde' || m[5] === 'noche') && h < 12) h += 12;
  // "a las 7" en un club que abre de 8 a 24: lo más probable es 19.
  if (!m[5] && h >= 1 && h <= 7) h += 12;
  return h * 60 + min;
}

/** Franja aproximada por palabra: mañana (de día), mediodía, tarde, noche. */
function franjaPorPalabra(t: string): { fromMinute: number; toMinute: number } | null {
  if (/\bnoche\b/.test(t)) return { fromMinute: 20 * 60, toMinute: 24 * 60 };
  if (/\btarde\b/.test(t)) return { fromMinute: 17 * 60, toMinute: 20 * 60 + 30 };
  if (/\bmediodia\b/.test(t)) return { fromMinute: 12 * 60, toMinute: 15 * 60 };
  if (/\bde manana\b|\bpor la manana\b|\ba la manana\b/.test(t)) return { fromMinute: 8 * 60, toMinute: 12 * 60 };
  return null;
}

/**
 * Lee un mensaje de texto. `hoy` y `manana` son fechas ISO de Montevideo (las pone quien llama).
 * "mañana" ambiguo: "mañana a las 19" = el día siguiente; "hoy de mañana" = la franja de la mañana.
 */
export function interpretarTexto(texto: string, hoy: string, manana: string): Intencion {
  const t = sinTildes(texto).replace(/[¿?¡!,]/g, ' ').replace(/\s+/g, ' ').trim();
  const cod = t.match(/^arma\s*(\d{6})$/);
  if (cod) return { tipo: 'vincular', codigo: cod[1] };
  if (!t || /^(hola|buenas|menu|inicio|ayuda|opciones|holi|buen dia|buenas tardes|buenas noches)\b/.test(t)) return { tipo: 'menu' };
  if (/\bmis partidos\b|\bmis reservas\b|\bcuando juego\b|\btengo partido\b/.test(t)) return { tipo: 'mis_partidos' };
  if (/\bme bajo\b|\bbajarme\b|\bme tengo que bajar\b|\bno voy a poder ir\b|\bcancelar mi partido\b/.test(t)) return { tipo: 'bajarme' };
  if (/^(no puedo|no|paso|esta vez no|no me da)\b/.test(t)) return { tipo: 'no_puedo' };
  if (/^(me sumo|voy|dale|si|me anoto|anotame|sumame|de una)\b/.test(t)) return { tipo: 'me_sumo' };
  if (/\bjugar\b|\bpartido\b|\bfalta(n)? (uno|jugadores)\b|\barmar\b|\bcancha\b/.test(t)) {
    // Día: "manana" seguido de hora o "de manana"/"por la manana" (franja) vs. el día siguiente.
    const diaSiguiente = /\bpasado\b/.test(t) ? null : /\bmanana\b/.test(t.replace(/\b(de|por la|a la) manana\b/g, ''));
    const date = diaSiguiente ? manana : hoy;
    const dia = diaSiguiente ? 'manana' : /\bhoy\b/.test(t) ? 'hoy' : undefined;
    const h = horaDelTexto(t);
    if (h !== null) return { tipo: 'quiero_jugar', franja: { date, fromMinute: Math.max(0, h - 30), toMinute: Math.min(24 * 60, h + 30) }, ...(dia ? { dia } : {}) };
    const p = franjaPorPalabra(t);
    if (p) return { tipo: 'quiero_jugar', franja: { date, ...p }, ...(dia ? { dia } : {}) };
    return { tipo: 'quiero_jugar', ...(dia ? { dia } : {}) };
  }
  return { tipo: 'no_entiendo' };
}

export function interpretar(m: { texto?: string; botonId?: string }, hoy: string, manana: string): Intencion {
  if (m.botonId) {
    const b = interpretarBoton(m.botonId);
    if (b) return b;
  }
  return interpretarTexto(m.texto ?? '', hoy, manana);
}

/** Franjas para elegir de una lista (máximo 10 filas en WhatsApp). Solo las que empiezan con al menos 1 h por delante. */
export function franjasParaElegir(hoy: string, manana: string, minutoAhora: number, abre = 8 * 60, cierra = 24 * 60): (Franja & { titulo: string })[] {
  const tramos: [number, number, string][] = [
    [8 * 60, 12 * 60, 'mañana'],
    [12 * 60, 17 * 60, 'mediodía y tarde'],
    [17 * 60, 20 * 60 + 30, 'tarde'],
    [20 * 60 + 30, 24 * 60, 'noche'],
  ];
  const out: (Franja & { titulo: string })[] = [];
  for (const [date, etiqueta, desde] of [[hoy, 'Hoy', minutoAhora + 60], [manana, 'Mañana', 0]] as const) {
    for (const [a, b, nombre] of tramos) {
      const from = Math.max(a, abre);
      const to = Math.min(b, cierra);
      if (to - from < 90 || from < desde) continue;
      out.push({ date, fromMinute: from, toMinute: to, titulo: `${etiqueta} ${nombre}` });
    }
  }
  return out.slice(0, 10);
}
