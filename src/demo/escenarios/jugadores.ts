// Los 150 jugadores virtuales del Club Rambla Pádel (DEMO_PLAN §4). Generador puro con semilla:
// misma semilla = mismos jugadores. Nombres inventados de una lista fija, sin datos reales.
import type { AlertPrefs, AvailabilityWindow, CourtSide, Gender, Hand, Modality } from '../../types/padel';

export const VIRTUAL_COUNT = 150;
export const virtualUid = (n: number) => `demo-v${String(n).padStart(3, '0')}`;
export const isVirtualUid = (uid: string) => /^demo-v\d{3}$/.test(uid);

/** Generador de números al azar con semilla (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Número entre 0 y 1 fijo para un texto (para decisiones que no dependen del orden). */
export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1_000_000) / 1_000_000;
}

const NOMBRES_M = ['Agustín', 'Bruno', 'Diego', 'Emiliano', 'Facundo', 'Federico', 'Gastón', 'Gonzalo', 'Ignacio', 'Joaquín', 'Juan Pablo', 'Leandro', 'Lucas', 'Marcelo', 'Martín', 'Matías', 'Maximiliano', 'Nicolás', 'Pablo', 'Rodrigo', 'Santiago', 'Sebastián', 'Thiago', 'Tomás', 'Andrés', 'Álvaro', 'Germán', 'Hernán', 'Mauricio', 'Felipe'];
const NOMBRES_F = ['Agustina', 'Camila', 'Carolina', 'Cecilia', 'Daniela', 'Florencia', 'Jimena', 'Josefina', 'Laura', 'Lucía', 'Magdalena', 'Manuela', 'María José', 'Micaela', 'Natalia', 'Paula', 'Romina', 'Sofía', 'Valentina', 'Victoria'];
const APELLIDOS = ['Acosta', 'Álvarez', 'Arrieta', 'Barreto', 'Bentancur', 'Bianchi', 'Cabrera', 'Cardozo', 'Castro', 'Correa', 'Da Rosa', 'De León', 'Díaz', 'Echeverría', 'Fagúndez', 'Fernández', 'Ferreira', 'García', 'Giménez', 'Gómez', 'González', 'Hernández', 'Laborde', 'Larrañaga', 'López', 'Machado', 'Martínez', 'Méndez', 'Morales', 'Núñez', 'Olivera', 'Ortiz', 'Pereira', 'Pintos', 'Ramírez', 'Rocha', 'Rodríguez', 'Sánchez', 'Silva', 'Sosa', 'Suárez', 'Techera', 'Vázquez', 'Viera', 'Zubiaurre'];

/** Distribución de categorías (1ra a 7ma), en porcentaje. */
export const CATEGORY_SHARE = [4, 7, 12, 18, 22, 20, 17];

/** Fracción de hombres en cada categoría (1ra a 7ma). Total: 62 % (DEMO_PLAN §4). */
/** Parte de los virtuales que no contesta nunca (DEMO_PLAN §4: 10 %). */
export const SILENT_SHARE = 0.1;
export const MASCULINO_POR_CATEGORIA = [0.65, 0.6, 0.6, 0.78, 0.72, 0.4, 0.6];

export type AvailabilityProfile = 'oficina' | 'mananero' | 'flexible' | 'fin_de_semana' | 'mediodia';
const PROFILE_SHARE: [AvailabilityProfile, number][] = [
  ['oficina', 35],
  ['flexible', 25],
  ['fin_de_semana', 15],
  ['mananero', 12],
  ['mediodia', 13],
];

const H = (h: number, m = 0) => h * 60 + m;
const days = (ds: number[], from: number, to: number): AvailabilityWindow[] => ds.map((d) => ({ dayOfWeek: d, startMinute: from, endMinute: to }));
const WEEKDAYS = [1, 2, 3, 4, 5];
const ALL = [0, 1, 2, 3, 4, 5, 6];

export function availabilityFor(profile: AvailabilityProfile): AvailabilityWindow[] {
  switch (profile) {
    case 'oficina':
      return [...days(WEEKDAYS, H(18, 30), H(24)), ...days([6], H(9), H(14))];
    case 'mananero':
      return [...days(WEEKDAYS, H(7), H(12, 30)), ...days([0, 6], H(8), H(12, 30))];
    case 'mediodia':
      return [...days(WEEKDAYS, H(11), H(15, 30)), ...days([6], H(11), H(17))];
    case 'fin_de_semana':
      return [...days([0, 6], H(8), H(23)), ...days([5], H(19), H(24))];
    case 'flexible':
    default:
      return days(ALL, H(8), H(24));
  }
}

export interface VirtualPlayer {
  uid: string;
  displayName: string;
  category: number;
  gender: Gender;
  preferredModality: Modality;
  profile: AvailabilityProfile;
  weeklyAvailability: AvailabilityWindow[];
  courtSide: CourtSide;
  hand: Hand;
  alertPrefs: AlertPrefs;
  friends: string[];
  avoidUids: string[];
  /** Comportamiento simulado (DEMO_PLAN §4: aceptación individual, horas que evita, demora, 10 % que no contesta). */
  acceptRate: number;
  silent: boolean;
  delaySeconds: number;
  avoidHours: number[];
}

function pickWeighted<T>(r: () => number, items: [T, number][]): T {
  const total = items.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [it, w] of items) {
    if ((x -= w) < 0) return it;
  }
  return items[items.length - 1][0];
}

/** Arma los 150 jugadores. Las categorías salen exactas según la distribución (no al azar). */
export function buildVirtualPlayers(seed = 42, count = VIRTUAL_COUNT): VirtualPlayer[] {
  const r = rng(seed);
  // Categorías exactas: 4 % de 150 = 6 de 1ra, etc. El resto (redondeo) va a 5ta.
  const cats: number[] = [];
  CATEGORY_SHARE.forEach((pct, i) => {
    for (let k = 0; k < Math.floor((pct * count) / 100); k++) cats.push(i + 1);
  });
  while (cats.length < count) cats.push(5);
  // Mezcla con semilla.
  for (let i = cats.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cats[i], cats[j]] = [cats[j], cats[i]];
  }
  // Género por categoría (04/12/2026, ensayos de Ber): el total sigue siendo 62 % masculino (DEMO_PLAN §4), pero
  // repartido como en un club real, con más hombres en 4ta y 5ta y más mujeres en 6ta. Así, a cualquier hora de 8 a 20,
  // la ventana masculina con más jugadores es 4ta–5ta, la de Martín (D-03). Antes el género salía al azar por jugador y
  // a la mañana ganaba 5ta–6ta, que deja a Martín detrás de los de 6ta.
  const generos: Gender[] = Array(cats.length).fill('femenino');
  const hombres = Math.round(count * 0.62);
  const porCat = MASCULINO_POR_CATEGORIA.map((f, i) => Math.round(f * cats.filter((c) => c === i + 1).length));
  porCat[6] += hombres - porCat.reduce((a, b) => a + b, 0); // el redondeo se ajusta en 7ma
  const vistos = Array(7).fill(0);
  cats.forEach((c, i) => { if (vistos[c - 1]++ < porCat[c - 1]) generos[i] = 'masculino'; });
  const used = new Set<string>();
  const players: VirtualPlayer[] = [];
  const silencioRoll: number[] = [];
  for (let i = 0; i < count; i++) {
    r(); // antes el género salía de acá; se consume igual para no mover el resto del azar
    const gender: Gender = generos[i];
    let displayName = '';
    for (let t = 0; t < 50 && (!displayName || used.has(displayName)); t++) {
      const first = gender === 'masculino' ? NOMBRES_M[Math.floor(r() * NOMBRES_M.length)] : NOMBRES_F[Math.floor(r() * NOMBRES_F.length)];
      displayName = `${first} ${APELLIDOS[Math.floor(r() * APELLIDOS.length)]}`;
    }
    used.add(displayName);
    const profile = pickWeighted(r, PROFILE_SHARE);
    const sideRoll = r();
    const courtSide: CourtSide = sideRoll < 0.45 ? 'drive' : sideRoll < 0.85 ? 'reves' : 'indistinto';
    const invitesRoll = r();
    const silenceRoll = r();
    silencioRoll.push(silenceRoll);
    const silent = silenceRoll < 0.1;
    const avoidHours = r() < 0.3 ? [[8, 9], [12, 14], [21, 22]][Math.floor(r() * 3)] : [];
    players.push({
      uid: virtualUid(i + 1),
      displayName,
      category: cats[i],
      gender,
      preferredModality: r() < 0.25 ? 'mixto' : gender,
      profile,
      weeklyAvailability: availabilityFor(profile),
      courtSide,
      hand: r() < 0.1 ? 'izquierda' : 'derecha',
      // Los virtuales aceptan todas las invitaciones de la semana: el tope no corta el ensayo de la demo.
      alertPrefs: { weeklyInvites: invitesRoll < 0.15 ? 6 : -1, maxCategoryGap: r() < 0.85 ? 1 : 2 },
      friends: [],
      avoidUids: [],
      acceptRate: Math.round((0.3 + r() * 0.6) * 100) / 100,
      silent,
      delaySeconds: Math.round(10 + r() * 50),
      avoidHours,
    });
  }
  // Amigos: 1 a 4, de categoría parecida. "Prefiero no": 5 %.
  for (const p of players) {
    const near = players.filter((q) => q.uid !== p.uid && Math.abs(q.category - p.category) <= 1);
    const n = 1 + Math.floor(r() * 4);
    for (let k = 0; k < n && near.length; k++) {
      const f = near[Math.floor(r() * near.length)];
      if (!p.friends.includes(f.uid)) p.friends.push(f.uid);
    }
    if (r() < 0.05 && near.length) p.avoidUids.push(near[Math.floor(r() * near.length)].uid);
  }
  // Horarios repartidos parejo dentro de cada categoría y género (04/12/2026): así, a cualquier hora, los que pueden
  // jugar siguen la misma distribución de categorías que el club. Antes el horario salía al azar por jugador y a
  // ciertas horas quedaban casi sin 5ta. El azar de arriba se consume igual: nombres y géneros no cambian.
  const groups = new Map<string, VirtualPlayer[]>();
  for (const p of players) groups.set(`${p.category}_${p.gender}`, [...(groups.get(`${p.category}_${p.gender}`) ?? []), p]);
  for (const g of groups.values()) {
    const cuota = PROFILE_SHARE.map(([prof, pct]) => ({ prof, exacto: (pct * g.length) / 100, n: Math.floor((pct * g.length) / 100) }));
    let resto = g.length - cuota.reduce((a, c) => a + c.n, 0);
    for (const c of [...cuota].sort((a, b) => b.exacto - b.n - (a.exacto - a.n))) if (resto-- > 0) c.n++;
    const lista = cuota.flatMap((c) => Array<AvailabilityProfile>(c.n).fill(c.prof));
    g.forEach((p, i) => { p.profile = lista[i]; p.weeklyAvailability = availabilityFor(lista[i]); });
  }
  // "No contesta nunca" (04/12/2026): exactamente el 10 % (DEMO_PLAN §4), repartido parejo entre categorías y géneros
  // con el mismo método. Antes salía al azar por jugador (17 de 150) y 5ta masculino tenía 5 de 24: la 1ra tanda del
  // turno de Martín llegaba con 3 o 4 que nunca contestan y el partido a veces no se completaba en la 1ra tanda.
  // En cada grupo quedan mudos los de menor tirada de silencio (la misma tirada de antes: el azar no cambia).
  const mudos = Math.round(count * SILENT_SHARE);
  const cuotaMudos = [...groups.values()].map((g) => ({ g, exacto: g.length * SILENT_SHARE, n: Math.floor(g.length * SILENT_SHARE) }));
  let restoMudos = mudos - cuotaMudos.reduce((a, c) => a + c.n, 0);
  for (const c of [...cuotaMudos].sort((a, b) => b.exacto - b.n - (a.exacto - a.n) || b.g.length - a.g.length)) if (restoMudos-- > 0) c.n++;
  const tirada = new Map(players.map((p, i) => [p.uid, silencioRoll[i]]));
  for (const { g, n } of cuotaMudos) {
    const orden = [...g].sort((a, b) => tirada.get(a.uid)! - tirada.get(b.uid)!);
    orden.forEach((p, i) => { p.silent = i < n; });
  }
  return players;
}
