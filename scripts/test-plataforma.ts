// Quién ve la gestión de la plataforma en la app (src/lib/plataforma.ts), auditoría 03/12/2026.
// Uso: npx tsx scripts/test-plataforma.ts
import { esPlataformaCliente, type PlatformSignals } from '../src/lib/plataforma';
let ok = 0, bad = 0;
const t = (name: string, got: boolean, want: boolean) => { if (got === want) { ok++; console.log('OK  ', name); } else { bad++; console.log('MAL ', name, `(dio ${got})`); } };
const base: PlatformSignals = { uid: 'u1', email: '', emailVerified: false, demoMode: true, ownerEmails: ['bernardo@awalabs.com', 'plataforma@demo.armapartido.com'], seededPlatformUid: 'equipo', hasAdminDoc: false };
const s = (x: Partial<PlatformSignals>) => esPlataformaCliente({ ...base, ...x });

t('PL1. Cuenta Equipo sembrada (uid = demo/meta.uids.plataforma), mail sin confirmar → sí', s({ uid: 'equipo', email: 'plataforma@demo.armapartido.com' }), true);
t('PL2. Cuenta NUEVA con el mail de Equipo sin confirmar (otro uid) → no', s({ uid: 'impostor', email: 'plataforma@demo.armapartido.com' }), false);
t('PL3. Mail de Equipo con otro uid aunque figure confirmado → no (no está en demo/meta)', s({ uid: 'impostor', email: 'plataforma@demo.armapartido.com', emailVerified: true }), false);
t('PL4. Cuenta Equipo fuera de la demo (DEMO_MODE apagado) → no', s({ uid: 'equipo', email: 'plataforma@demo.armapartido.com', demoMode: false, ownerEmails: ['bernardo@awalabs.com'] }), false);
t('PL5. Sin demo/meta (no se pudo leer) → no', s({ uid: 'equipo', email: 'plataforma@demo.armapartido.com', seededPlatformUid: null }), false);
t('PL6. Dueño de la plataforma con mail confirmado → sí', s({ email: 'bernardo@awalabs.com', emailVerified: true }), true);
t('PL7. Mismo mail SIN confirmar → no', s({ email: 'bernardo@awalabs.com', emailVerified: false }), false);
t('PL8. Mayúsculas en el mail confirmado → sí', s({ email: 'Bernardo@AwaLabs.com', emailVerified: true }), true);
t('PL9. Administrador autorizado (admins/{uid}) con otro mail → sí', s({ email: 'otra@ejemplo.uy', hasAdminDoc: true }), true);
t('PL10. Cuenta común confirmada sin admins ni mail de la lista → no', s({ email: 'jugador@ejemplo.uy', emailVerified: true }), false);
t('PL11. Cuentas de demo que no son Equipo (dueña, jugador) → no', s({ uid: 'dueno', email: 'dueno@demo.armapartido.com' }), false);
t('PL12. Sin uid → no', s({ uid: '', hasAdminDoc: true }), false);
console.log(`\n${ok}/${ok + bad} OK`);
process.exit(bad ? 1 : 0);
