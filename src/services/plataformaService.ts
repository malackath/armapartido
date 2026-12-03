import { doc, getDoc, type Firestore } from 'firebase/firestore';
import { needsSeededUid } from '../lib/plataforma';

/**
 * Lee lo que hace falta para decidir si la cuenta ve la gestión de la plataforma (src/lib/plataforma.ts):
 * si existe admins/{uid} (las reglas dejan leer el propio) y, solo para la cuenta Equipo de la demo,
 * el uid sembrado en demo/meta.uids.plataforma. Si una lectura falla, cuenta como "no".
 */
export async function leerSenalesPlataforma(
  db: Firestore,
  uid: string,
  email: string | null | undefined,
  demoMode: boolean,
): Promise<{ hasAdminDoc: boolean; seededPlatformUid: string | null }> {
  const admin = getDoc(doc(db, 'admins', uid))
    .then((s) => s.exists())
    .catch(() => false);
  const sembrada = needsSeededUid(email, demoMode)
    ? getDoc(doc(db, 'demo', 'meta'))
        .then((s) => {
          const v = s.exists() ? s.get('uids.plataforma') : null;
          return typeof v === 'string' ? v : null;
        })
        .catch(() => null)
    : Promise.resolve(null);
  const [hasAdminDoc, seededPlatformUid] = await Promise.all([admin, sembrada]);
  return { hasAdminDoc, seededPlatformUid };
}
