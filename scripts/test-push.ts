// Push de invitaciones (04/12/2026, iPhone de Ber: dos notificaciones por aviso y el toque no abría la invitación).
// Prueba el link del servidor, el estado de una invitación cerrada y el service worker de avisos con un "self" falso.
// Uso: npx tsx scripts/test-push.ts
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { closedInviteState, pushLink, PUSH_DESTINO_CACHE, PUSH_DESTINO_KEY } from '../src/lib/invitacionPush';

let ok = 0, bad = 0;
const t = (name: string, cond: boolean, extra = '') => { if (cond) { ok++; console.log('OK  ', name); } else { bad++; console.log('MAL ', name, extra); } };

// 1. Link del push
t('PU1. El link de una invitación lleva la búsqueda', pushLink('matchmaking', 'rambla_padel', 'fs_1_ab') === '/?tab=matchmaking&clubId=rambla_padel&invite=fs_1_ab');
t('PU2. Sin búsqueda queda como antes', pushLink('bookings', 'rambla_padel') === '/?tab=bookings&clubId=rambla_padel');

// 2. Estado de la invitación pedida
const hoy = '2026-12-04';
t('PU3. Abierta (enviada, búsqueda buscando) → null', closedInviteState({ status: 'sent', date: hoy }, { status: 'searching' }, hoy) === null);
t('PU4. Ganada → "Ya estás en este partido"', closedInviteState({ status: 'won', date: hoy }, { status: 'filled' }, hoy)?.title === 'Ya estás en este partido');
t('PU5. Enviada pero la búsqueda se completó → "ya se completó"', closedInviteState({ status: 'sent', date: hoy }, { status: 'filled' }, hoy)?.title === 'Este partido ya se completó');
t('PU6. Vencida → "venció"', closedInviteState({ status: 'expired', date: hoy }, { status: 'searching' }, hoy)?.title === 'Esta invitación venció');
t('PU7. De ayer sin contestar → "venció"', closedInviteState({ status: 'sent', date: '2026-12-03' }, undefined, hoy)?.title === 'Esta invitación venció');

// 3. Service worker de avisos, con un "self" falso
type Listener = (ev: any) => void;
function cargarSW(clientes: any[]) {
  const listeners: Record<string, Listener> = {};
  const mostradas: any[] = [];
  const abiertas: string[] = [];
  const guardado = new Map<string, string>();
  const caches = { open: async (_n: string) => ({ put: async (k: string, r: Response) => { guardado.set(`${_n}|${k}`, await r.text()); } }) };
  const self: any = {
    caches,
    location: { origin: 'https://rambla.armapartido.com' },
    addEventListener: (type: string, fn: Listener) => { listeners[type] = fn; },
    skipWaiting: () => undefined,
    registration: { showNotification: async (title: string, opts: any) => { mostradas.push({ title, ...opts }); } },
    clients: {
      claim: async () => undefined,
      matchAll: async () => clientes,
      openWindow: async (url: string) => { abiertas.push(url); return {}; },
    },
  };
  vm.runInNewContext(readFileSync('public/firebase-messaging-sw.js', 'utf8'), { self, URL, encodeURIComponent, Response, JSON, Date });
  const run = async (type: string, ev: any) => { let p: Promise<unknown> = Promise.resolve(); listeners[type]({ ...ev, waitUntil: (x: Promise<unknown>) => { p = x; } }); await p; };
  return { run, mostradas, abiertas, guardado };
}
const pushFCM = {
  notification: { title: 'Cancha libre · Vie 4 dic 14:00', body: 'Partido de 4ta a 5ta…', tag: 'notif_1' },
  data: { title: 'Cancha libre · Vie 4 dic 14:00', body: 'Partido…', eventType: 'fill_invite', clubId: 'rambla_padel', tab: 'matchmaking', tag: 'notif_1', searchId: 'fs_1_ab', url: pushLink('matchmaking', 'rambla_padel', 'fs_1_ab') },
};

(async () => {
  {
    const sw = cargarSW([]);
    await sw.run('push', { data: { json: () => pushFCM, text: () => '' } });
    t('PU8. Un push muestra UNA notificación', sw.mostradas.length === 1, String(sw.mostradas.length));
    t('PU9. Su etiqueta es el id del aviso (no el tipo)', sw.mostradas[0]?.tag === 'notif_1', sw.mostradas[0]?.tag);
    t('PU10. Lleva el link a la invitación', sw.mostradas[0]?.data?.url === '/?tab=matchmaking&clubId=rambla_padel&invite=fs_1_ab', sw.mostradas[0]?.data?.url);
    await sw.run('notificationclick', { notification: { close: () => undefined, data: sw.mostradas[0].data } });
    t('PU11. Toque con la app cerrada → abre la app en la invitación', sw.abiertas[0] === 'https://rambla.armapartido.com/?tab=matchmaking&clubId=rambla_padel&invite=fs_1_ab', sw.abiertas[0]);
  }
  {
    const mensajes: any[] = [];
    let enfocada = false, navego = false;
    const cliente = {
      url: 'https://rambla.armapartido.com/?tab=home',
      postMessage: (m: any) => mensajes.push(m),
      focus: async () => { enfocada = true; },
      // Como en el iPhone: la ventana la controla el service worker de la PWA, así que navigate() falla.
      navigate: async () => { navego = true; throw new TypeError('not controlled'); },
    };
    const sw = cargarSW([cliente]);
    await sw.run('notificationclick', { notification: { close: () => undefined, data: { url: pushFCM.data.url } } });
    t('PU12. Toque con la app abierta → le pasa el destino por mensaje', mensajes[0]?.type === 'armapartido:abrir' && mensajes[0]?.url === 'https://rambla.armapartido.com/?tab=matchmaking&clubId=rambla_padel&invite=fs_1_ab', JSON.stringify(mensajes));
    t('PU13. …y la trae al frente sin abrir otra ventana', enfocada && sw.abiertas.length === 0);
    t('PU14. …sin depender de navigate()', !navego);
    const dest = JSON.parse(sw.guardado.get(`${PUSH_DESTINO_CACHE}|${PUSH_DESTINO_KEY}`) || '{}');
    t('PU15. …y deja el destino guardado para la app que vuelve del segundo plano (iPhone)', dest.url === 'https://rambla.armapartido.com/?tab=matchmaking&clubId=rambla_padel&invite=fs_1_ab' && typeof dest.at === 'number', JSON.stringify(dest));
  }
  console.log(`\nPush: ${ok} OK, ${bad} mal`);
  process.exit(bad ? 1 : 0);
})();
