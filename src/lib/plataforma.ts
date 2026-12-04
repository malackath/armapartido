/**
 * Quién ve la gestión de la PLATAFORMA en la app (auditoría de accesos, 03/12/2026). Misma regla que `esPlataforma`
 * del servidor (functions/src/marca.ts), para que la pantalla no muestre lo que el servidor después rechaza:
 *  - tiene documento `admins/{uid}` (lo crea la consola o el servidor; nadie se lo da a sí mismo si las reglas
 *    están cerradas, ver docs/HANDOFF.md 03/12 sobre las reglas publicadas de la demo);
 *  - o su mail está en VITE_PLATFORM_OWNER_EMAILS y está CONFIRMADO;
 *  - o, en la demo, es la cuenta "Equipo" (plataforma@demo.armapartido.com) Y su uid es el sembrado en
 *    `demo/meta.uids.plataforma`. Una cuenta nueva con ese mail (sin confirmar) no alcanza.
 * Solo decide qué se muestra: los permisos reales los validan las reglas y el servidor.
 */
export const DEMO_PLATFORM_EMAIL = 'plataforma@demo.armapartido.com';

export interface PlatformSignals {
  uid: string;
  email: string | null | undefined;
  emailVerified: boolean;
  demoMode: boolean;
  ownerEmails: string[];
  /** demo/meta.uids.plataforma (solo hace falta para la cuenta Equipo de la demo). */
  seededPlatformUid?: string | null;
  /** Existe admins/{uid}. */
  hasAdminDoc: boolean;
}

export function esPlataformaCliente(s: PlatformSignals): boolean {
  if (!s.uid) return false;
  if (s.hasAdminDoc) return true;
  const email = (s.email || '').toLowerCase();
  if (!email) return false;
  // El mail de Equipo nunca entra por la lista: solo por el uid sembrado (un mail @demo no se puede confirmar de verdad).
  if (s.emailVerified && email !== DEMO_PLATFORM_EMAIL && s.ownerEmails.includes(email)) return true;
  return s.demoMode && email === DEMO_PLATFORM_EMAIL && typeof s.seededPlatformUid === 'string' && s.seededPlatformUid === s.uid;
}

/** ¿Hace falta leer demo/meta para decidir? Solo para la cuenta Equipo en modo demo. */
export const needsSeededUid = (email: string | null | undefined, demoMode: boolean) =>
  demoMode && (email || '').toLowerCase() === DEMO_PLATFORM_EMAIL;
