/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db, DEMO_MODE, logoutUser, testFirestoreConnection } from './lib/firebase';
import { RegistroFlow } from './components/registro/RegistroFlow';
import { FaltaUnoLinkPage } from './components/FaltaUnoLinkPage';
import { parseFillLink } from './lib/compartir';
import { getUserProfileOrNull, joinClub } from './services/registroService';
import { useMyJoinRequest } from './services/sumarseService';
import { joinPolicyOf } from './lib/sumarse';
import {
  obtainFcmDeviceToken,
  showServiceWorkerNotification,
  subscribeForegroundFcmMessages,
} from './lib/fcm';
import { computePlayerLevelsMap, type PlayerLevelSummary } from './lib/padelUtils';
import {
  fetchDiscoverablePlayersAcrossClubs,
  saveUserFcmToken,
  seedPilotDataIfNeeded,
  subscribeClubData,
  subscribeMyMembership,
  subscribeClubs,
  subscribePlayerMatchResults,
  subscribeUserFcmTokens,
  subscribeUserFriends,
} from './services/firestoreService';
import type {
  Booking,
  Club,
  ClubMembership,
  Court,
  CourtWaitlistEntry,
  DiscoverablePlayer,
  FillInvite,
  FillSearch,
  MatchRequest,
  NotificationItem,
  PaymentRecord,
  PerspectiveRole,
  PlayerMatchResult,
  ProposedMatch,
  Tournament,
  UserFcmToken,
  UserFriend,
  UserProfile,
} from './types/padel';
import { AuthScreen, DEMO_LANDING_KEY } from './components/AuthScreen';
import { ClubAdminView } from './components/ClubAdminView';
import { FriendsView } from './components/FriendsView';
import { HomeView } from './components/HomeView';
import { MatchmakingView, type MatchInvitePreset } from './components/MatchmakingView';
import { NotificationsPanel } from './components/NotificationsPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlatformOwnerView } from './components/PlatformOwnerView';
import { CentroDeControl } from './components/demo/CentroDeControl';
import { demoCargarEscenario, demoReiniciarMuestra } from './services/demoService';
import { PlayerBookingView, type BookingPreset } from './components/PlayerBookingView';
import { ProfileView } from './components/ProfileView';
import { StaffCounterView } from './components/StaffCounterView';
import { CantinaView } from './components/cantina/CantinaView';
import { TopBar, type ActiveTab } from './components/TopBar';
import { TournamentsView } from './components/TournamentsView';
import { PAGE_CONTAINER } from './lib/layout';
import { clubAppKey, currentAppKey, currentClubSlug, shortClubName } from './lib/appDelClub';
import { aplicarMarcaDelClub, clubConMarca, conTextosDeMarca, marcaClub } from './lib/marcaClub';
import { esPlataformaCliente } from './lib/plataforma';
import { leerSenalesPlataforma } from './services/plataformaService';
import { PUSH_DESTINO_CACHE, PUSH_DESTINO_KEY, PUSH_DESTINO_VIGENCIA_MS } from './lib/invitacionPush';

const PLATFORM_OWNER_EMAILS = (import.meta.env.VITE_PLATFORM_OWNER_EMAILS || '')
  .split(',')
  .map((e: string) => e.trim().toLowerCase())
  .filter(Boolean);

const VALID_TABS: ActiveTab[] = [
  'home',
  'bookings',
  'matchmaking',
  'friends',
  'tournaments',
  'staff',
  'cantina',
  'admin',
  'platform',
  'control',
  'notifications',
  'profile',
];

/**
 * Destino de un link o de un push: pantalla, club e invitación de "Falta uno" (`invite` = id de la búsqueda,
 * 04/12/2026). Lo usan la carga inicial y el mensaje 'armapartido:abrir' del service worker de avisos.
 */
export function parseDeepLink(search: string): { tab: ActiveTab; clubId: string; invite: string } {
  const params = new URLSearchParams(search);
  const rawTab = params.get('tab') as ActiveTab | null;
  return {
    tab: rawTab && VALID_TABS.includes(rawTab) ? rawTab : 'home',
    clubId: params.get('clubId') || '',
    invite: params.get('invite') || '',
  };
}

function getInitialDeepLink(): { tab: ActiveTab; clubId: string; invite: string } {
  if (typeof window === 'undefined') return { tab: 'home', clubId: '', invite: '' };
  return parseDeepLink(window.location.search);
}

export default function App() {
  const initialDeepLink = useMemo(() => getInitialDeepLink(), []);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  // Cuenta nueva sin perfil: va al registro (16/11/2026).
  const [needsSignup, setNeedsSignup] = useState(false);
  const joinTriedRef = useRef(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const [clubs, setClubs] = useState<Club[]>([]);
  // Link compartido de "Falta uno" (/f/<club>/<búsqueda>): se ve sin cuenta.
  const [fillLink, setFillLink] = useState(() => (typeof window === 'undefined' ? null : parseFillLink(window.location.pathname)));
  const [linkWantsLogin, setLinkWantsLogin] = useState(false);
  const [activeClubId, setActiveClubId] = useState<string>(initialDeepLink.clubId || fillLink?.clubId || '');
  const [perspectiveRole, setPerspectiveRole] = useState<PerspectiveRole>('player');
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialDeepLink.tab);
  // Invitación que pidió ver el push que se tocó (se muestra primero y resaltada; si ya no está abierta, su estado).
  const [focusInvite, setFocusInvite] = useState<{ searchId: string; nonce: number } | null>(
    initialDeepLink.invite ? { searchId: initialDeepLink.invite, nonce: Date.now() } : null
  );

  // El destino del push ya se tomó: se saca `invite` de la dirección para que recargar no lo repita.
  useEffect(() => {
    if (!initialDeepLink.invite || typeof window === 'undefined') return;
    const u = new URL(window.location.href);
    u.searchParams.delete('invite');
    window.history.replaceState(window.history.state, '', u.toString());
  }, [initialDeepLink.invite]);

  // Toque en un push con la app ya abierta (aunque esté en segundo plano): el service worker de avisos no puede
  // navegar una ventana que controla el de la PWA, así que manda el destino por mensaje (firebase-messaging-sw.js).
  // En el iPhone ese mensaje se pierde si la app estaba en segundo plano (prueba 3 de Ber, 04/12/2026 11:13): el
  // service worker deja además el destino guardado (PUSH_DESTINO_CACHE) y la app lo levanta al volver al frente.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastUrl = '';
    let lastAt = 0;
    const abrir = (url: string) => {
      let target: URL;
      try {
        target = new URL(url, window.location.origin);
      } catch {
        return;
      }
      if (target.origin !== window.location.origin) return;
      // El mismo toque puede llegar por los dos caminos: se abre una vez.
      if (url === lastUrl && Date.now() - lastAt < 5000) return;
      lastUrl = url;
      lastAt = Date.now();
      const link = parseDeepLink(target.search);
      if (link.clubId) setActiveClubId(link.clubId);
      setActiveTab(link.tab);
      if (link.invite) setFocusInvite({ searchId: link.invite, nonce: Date.now() });
      window.scrollTo({ top: 0 });
    };
    const levantarGuardado = async () => {
      try {
        if (!('caches' in window)) return;
        const cache = await caches.open(PUSH_DESTINO_CACHE);
        const res = await cache.match(PUSH_DESTINO_KEY);
        if (!res) return;
        await cache.delete(PUSH_DESTINO_KEY);
        const d = (await res.json()) as { url?: string; at?: number };
        if (typeof d.url === 'string' && typeof d.at === 'number' && Date.now() - d.at < PUSH_DESTINO_VIGENCIA_MS) abrir(d.url);
      } catch {
        /* sin almacenamiento queda el mensaje */
      }
    };
    const onMsg = (ev: MessageEvent) => {
      const d = ev.data as { type?: string; url?: string } | null;
      if (!d || d.type !== 'armapartido:abrir' || typeof d.url !== 'string') return;
      abrir(d.url);
      void levantarGuardado(); // ya se usó: que no se repita al volver al frente
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void levantarGuardado();
    };
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    sw?.addEventListener('message', onMsg);
    sw?.startMessages?.();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onVisible);
    void levantarGuardado();
    return () => {
      sw?.removeEventListener('message', onMsg);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, []);

  // Demo: la cuenta elegida con un toque entra directo a su pantalla (dueño → Admin, mostrador → Mostrador…).
  useEffect(() => {
    if (!DEMO_MODE || !authUser) return;
    try {
      const landing = sessionStorage.getItem(DEMO_LANDING_KEY) as ActiveTab | null;
      sessionStorage.removeItem(DEMO_LANDING_KEY);
      // Con una pantalla pedida en la dirección (por ejemplo la app del club, /?tab=staff) manda la dirección.
      if (landing && VALID_TABS.includes(landing) && initialDeepLink.tab === 'home') setActiveTab(landing);
    } catch {
      /* sin sessionStorage queda en Inicio */
    }
  }, [authUser]);

  // Active club real-time collections
  const [courts, setCourts] = useState<Court[]>([]);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [matchRequests, setMatchRequests] = useState<MatchRequest[]>([]);
  const [proposedMatches, setProposedMatches] = useState<ProposedMatch[]>([]);
  const [fillSearches, setFillSearches] = useState<FillSearch[]>([]);
  const [myFillInvites, setMyFillInvites] = useState<FillInvite[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [waitlistEntries, setWaitlistEntries] = useState<CourtWaitlistEntry[]>([]);
  const [playerMatchResults, setPlayerMatchResults] = useState<PlayerMatchResult[]>([]);
  const [clubMatchResults, setClubMatchResults] = useState<PlayerMatchResult[]>([]);
  const [friends, setFriends] = useState<UserFriend[]>([]);
  const [fcmTokens, setFcmTokens] = useState<UserFcmToken[]>([]);
  const [currentFcmTokenId, setCurrentFcmTokenId] = useState<string | null>(null);
  // ¿Este dispositivo recibe el push del servidor? Si sí, no se muestra además una notificación local del mismo
  // aviso (04/12/2026: en el iPhone llegaban dos por aviso con la app abierta).
  const pushHereRef = useRef(false);
  useEffect(() => {
    pushHereRef.current = !!currentFcmTokenId && fcmTokens.some((t) => t.id === currentFcmTokenId && t.enabled);
  }, [currentFcmTokenId, fcmTokens]);
  const [discoverablePlayers, setDiscoverablePlayers] = useState<DiscoverablePlayer[]>([]);
  const [invitePreset, setInvitePreset] = useState<MatchInvitePreset | null>(null);
  const [bookingPreset, setBookingPreset] = useState<BookingPreset | null>(null);
  // La franja elegida en Inicio vale solo para esa visita a Reservar.
  useEffect(() => {
    if (activeTab !== 'bookings') setBookingPreset(null);
  }, [activeTab]);

  const seenNotifClubRef = useRef<string>('');
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifInitializedRef = useRef<boolean>(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4200);
  };

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setAuthUser(fbUser);
      if (!fbUser) {
        setUserProfile(null);
        setNeedsSignup(false);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await getUserProfileOrNull(fbUser.uid);
        if (!profile) {
          setNeedsSignup(true);
          setUserProfile(null);
          return;
        }
        setNeedsSignup(false);
        // En la demo publicada los datos los carga el script de demo; no se siembran los clubes del prototipo.
        if (!DEMO_MODE) await seedPilotDataIfNeeded(fbUser, profile);
        setUserProfile(profile);
      } catch (err) {
        setBootError(err instanceof Error ? err.message : 'Error al inicializar tu cuenta.');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const appClubSlug = useMemo(() => currentClubSlug(), []);
  // Instalación de esta dirección (T-14): igual al club salvo en club-demo, que es "Armá Partido Club" (Mostrador).
  const appInstallKey = useMemo(() => currentAppKey() || appClubSlug, [appClubSlug]);

  // Subscribe to active clubs once authenticated
  useEffect(() => {
    if (!authUser || !userProfile) return;
    const unsub = subscribeClubs((rawClubs) => {
      const nextClubs = clubConMarca(rawClubs); // marca completa del club (nombre y dirección), si la hay
      setClubs(nextClubs);
      setActiveClubId((prev) => {
        if (prev && nextClubs.some((c) => c.id === prev)) return prev;
        // La app de un club (<club>.armapartido.com o ?club=) abre ese club aunque el jugador sea de otro.
        const fromUrl = appClubSlug && nextClubs.find((c) => clubAppKey(c) === appClubSlug);
        if (fromUrl) return fromUrl.id;
        // Con varios clubes, se abre uno del jugador (no el primero por orden alfabético).
        const mine = nextClubs.find((c) => userProfile.activeClubIds?.includes(c.id));
        return (mine ?? nextClubs[0])?.id || '';
      });
    });
    return () => unsub();
  }, [authUser, userProfile, appClubSlug]);

  // Subscribe to personal match results for player performance analytics
  useEffect(() => {
    if (!authUser || !userProfile) {
      setPlayerMatchResults([]);
      return;
    }
    const unsub = subscribePlayerMatchResults(authUser.uid, setPlayerMatchResults);
    return () => unsub();
  }, [authUser, userProfile]);

  // Subscribe to followed friends list
  useEffect(() => {
    if (!authUser || !userProfile) {
      setFriends([]);
      return;
    }
    const unsub = subscribeUserFriends(authUser.uid, setFriends);
    return () => unsub();
  }, [authUser, userProfile]);

  // Subscribe to user's FCM device tokens & register foreground FCM listener
  useEffect(() => {
    if (!authUser || !userProfile) {
      setFcmTokens([]);
      setCurrentFcmTokenId(null);
      return;
    }

    const unsubTokens = subscribeUserFcmTokens(authUser.uid, setFcmTokens);

    let unsubFcm: () => void = () => undefined;
    let cancelled = false;

    subscribeForegroundFcmMessages(({ title, body, eventType, clubId, tab }) => {
      if (cancelled) return;
      showToast(`${title}: ${body}`);
      void showServiceWorkerNotification({ title, body, eventType, clubId, tab });
    }).then((unsub) => {
      if (cancelled) unsub();
      else unsubFcm = unsub;
    });

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      obtainFcmDeviceToken(false).then((res) => {
        if (cancelled || !res.token || !res.tokenId) return;
        setCurrentFcmTokenId(res.tokenId);
        void saveUserFcmToken({
          uid: authUser.uid,
          token: res.token,
          tokenId: res.tokenId,
          deviceLabel: res.deviceLabel,
          platform: res.platform,
        });
      });
    }

    return () => {
      cancelled = true;
      unsubTokens();
      unsubFcm();
    };
  }, [authUser, userProfile]);

  // App del club (parte 2.2): en <club>.armapartido.com (o ?club=) se abre directo en ese club (appClubSlug, arriba).
  const activeClub = useMemo(
    () => clubs.find((c) => c.id === activeClubId) || (appClubSlug && clubs.find((c) => clubAppKey(c) === appClubSlug)) || clubs[0] || null,
    [clubs, activeClubId, appClubSlug]
  );

  // Nombre del club en la pestaña y debajo del ícono en el iPhone (el Android lo toma del manifiesto).
  useEffect(() => {
    if (marcaClub()) return; // con marca completa el título y el ícono ya los puso marcaClub.ts
    if (!appClubSlug || !activeClub || clubAppKey(activeClub) !== appClubSlug) return;
    let alive = true;
    const apply = (short: string, appName?: string) => {
      if (!alive) return;
      document.title = appName || activeClub.name;
      let meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'apple-mobile-web-app-title');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', short);
    };
    fetch(`/clubes/${appInstallKey}/manifest.webmanifest`)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => apply((m && m.short_name) || shortClubName(activeClub.name), appInstallKey !== appClubSlug ? m?.name : undefined))
      .catch(() => apply(shortClubName(activeClub.name)));
    return () => {
      alive = false;
    };
  }, [appClubSlug, appInstallKey, activeClub]);

  // Load discoverable players across all active clubs for Amigos search & availability
  useEffect(() => {
    if (!authUser || !userProfile || clubs.length === 0) {
      setDiscoverablePlayers([]);
      return;
    }
    let cancelled = false;
    fetchDiscoverablePlayersAcrossClubs(clubs, authUser.uid, activeClub?.id).then((list) => {
      if (!cancelled) setDiscoverablePlayers(list);
    });
    return () => {
      cancelled = true;
    };
  }, [authUser, userProfile, clubs, activeClub?.id, memberships]);

  // Marca del club elegido (Configuración > Apariencia): solo con Imagen completa y marca aprobada.
  useEffect(() => {
    aplicarMarcaDelClub(activeClub);
  }, [activeClub]);

  // Apply dynamic white-label CSS theme tokens for the active club
  useEffect(() => {
    if (activeClub && !marcaClub()) {
      document.documentElement.style.setProperty('--club-primary', activeClub.primaryColor);
      document.documentElement.style.setProperty('--club-accent', activeClub.accentColor);
    }
  }, [activeClub]);

  // Gestión de la plataforma: misma regla que `esPlataforma` del servidor (src/lib/plataforma.ts, auditoría 03/12/2026).
  // Ser dueño de un club da acceso a la administración de ese club, no a la plataforma. La cuenta Equipo de la demo
  // entra solo si su uid es el sembrado en demo/meta: una cuenta nueva con ese mail (sin confirmar) no ve Plataforma.
  // El resultado queda atado al uid: si cambia la sesión, vuelve a "no" hasta terminar de leer.
  const [platformCheck, setPlatformCheck] = useState<{ uid: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!authUser) return;
    let vivo = true;
    void leerSenalesPlataforma(db, authUser.uid, authUser.email, DEMO_MODE).then(({ hasAdminDoc, seededPlatformUid }) => {
      if (!vivo) return;
      const ok = esPlataformaCliente({
        uid: authUser.uid,
        email: authUser.email,
        emailVerified: authUser.emailVerified,
        demoMode: DEMO_MODE,
        ownerEmails: PLATFORM_OWNER_EMAILS,
        seededPlatformUid,
        hasAdminDoc,
      });
      setPlatformCheck({ uid: authUser.uid, ok });
    });
    return () => {
      vivo = false;
    };
  }, [authUser]);
  const platformReady = !!authUser && platformCheck?.uid === authUser.uid;
  const isPlatformOwner = platformReady && !!platformCheck?.ok;

  // Subscribe to all operational collections of the active club
  useEffect(() => {
    if (!authUser || !activeClub) return;
    if (seenNotifClubRef.current !== activeClub.id) {
      seenNotifClubRef.current = activeClub.id;
      seenNotifIdsRef.current = new Set();
      notifInitializedRef.current = false;
    }

    const unsubs = subscribeClubData(
      activeClub.id,
      authUser.uid,
      activeClub.ownerUid,
      isPlatformOwner,
      {
        onCourts: setCourts,
        onMemberships: setMemberships,
        onBookings: setBookings,
        onMatchRequests: setMatchRequests,
        onProposedMatches: setProposedMatches,
        onFillSearches: setFillSearches,
        onMyFillInvites: setMyFillInvites,
        onTournaments: (list) => setTournaments(marcaClub() ? list.map((t) => ({ ...t, name: conTextosDeMarca(t.name) })) : list),
        onPayments: setPayments,
        onNotifications: (list) => {
          if (!notifInitializedRef.current) {
            list.forEach((n) => seenNotifIdsRef.current.add(n.id));
            notifInitializedRef.current = true;
          } else {
            for (const item of list) {
              if (seenNotifIdsRef.current.has(item.id)) continue;
              seenNotifIdsRef.current.add(item.id);
              if (!item.read && item.recipientUid === authUser.uid && item.pushSent) {
                showToast(`${item.title} · ${item.body}`);
                // El servidor ya le mandó el push a este dispositivo: una segunda notificación local lo duplicaba.
                // Solo se muestra la local en un dispositivo sin push registrado (misma etiqueta = el id del aviso).
                if (!pushHereRef.current) {
                  void showServiceWorkerNotification({
                    title: item.title,
                    body: item.body,
                    eventType: item.eventType,
                    clubId: item.clubId,
                    tag: item.id,
                    searchId: item.searchId,
                  });
                }
              }
            }
          }
          setNotifications(
            [...list].sort((a, b) => (a.read === b.read ? 0 : a.read ? 1 : -1))
          );
        },
        onMatchResults: setClubMatchResults,
        onWaitlist: setWaitlistEntries,
      }
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authUser, activeClub, isPlatformOwner]);

  // Membresía propia leída aparte: la lista de arriba solo trae las visibles y el encargado que no juega no está (T-14).
  // Va atada al club y a la cuenta: si cambia cualquiera de los dos (otra sesión en la misma compu, otro club) se
  // borra y no cuenta hasta que llegue la del par nuevo, para que nadie herede el rol de la sesión anterior.
  // Esto solo decide qué pantallas se muestran: los permisos reales los validan las reglas y el servidor.
  const [myMembership, setMyMembership] = useState<{ clubId: string; uid: string; m: ClubMembership | null } | null>(null);
  const activeClubIdForMembership = activeClub?.id ?? '';
  const authUid = authUser?.uid ?? '';
  useEffect(() => {
    setMyMembership(null);
    if (!authUid || !activeClubIdForMembership) return;
    const clubId = activeClubIdForMembership;
    const uid = authUid;
    let alive = true;
    const unsub = subscribeMyMembership(clubId, uid, (m) => {
      if (alive) setMyMembership({ clubId, uid, m });
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [authUid, activeClubIdForMembership]);
  const myMembershipReady =
    !!authUid && !!activeClubIdForMembership && myMembership?.clubId === activeClubIdForMembership && myMembership?.uid === authUid;

  const currentMembership = useMemo(() => {
    if (!authUid || !activeClubIdForMembership) return undefined;
    // La propia, cuando ya llegó para este club y esta cuenta, manda; mientras tanto, solo la de la lista que coincida
    // en club y cuenta (nunca una de otro club o de otra sesión).
    if (myMembershipReady) return myMembership?.m ?? undefined;
    return memberships.find((m) => m.uid === authUid && m.clubId === activeClubIdForMembership);
  }, [memberships, authUid, activeClubIdForMembership, myMembership, myMembershipReady]);

  // Registro: si al terminar no pudo sumarse al club (mail sin confirmar), lo reintenta al volver a entrar.
  useEffect(() => {
    if (!authUser || !userProfile?.signupDone || !activeClub || joinTriedRef.current) return;
    if (currentMembership || !userProfile.activeClubIds.includes(activeClub.id)) return;
    const t = setTimeout(async () => {
      if (joinTriedRef.current) return;
      joinTriedRef.current = true;
      try {
        await authUser.reload();
        if (!authUser.emailVerified) return;
        await authUser.getIdToken(true);
        const r = await joinClub(userProfile, activeClub);
        if (r?.status === 'adentro' || r?.status === 'encontrado') showToast(`Listo, ya sos parte de ${activeClub.name}.`);
      } catch {
        /* se reintenta la próxima vez que entre */
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [authUser, userProfile, activeClub, currentMembership]);

  // Club con "Solo mis jugadores": el pedido propio, para avisarle que espera la confirmación.
  const myJoinRequest = useMyJoinRequest(activeClub?.id, authUser?.uid, !!authUser && !currentMembership && joinPolicyOf(activeClub) === 'solo_clientes');

  const canAccessAdmin = useMemo(
    () =>
      isPlatformOwner ||
      activeClub?.ownerUid === authUser?.uid ||
      currentMembership?.role === 'admin',
    [isPlatformOwner, activeClub, authUser, currentMembership]
  );

  const canAccessStaff = useMemo(
    () => canAccessAdmin || currentMembership?.role === 'staff',
    [canAccessAdmin, currentMembership]
  );

  // Centro de control de la demo comercial: solo en un club de demo, para el dueño o la plataforma.
  const canAccessControl = DEMO_MODE && !!activeClub?.isDemo && canAccessAdmin;

  // Cantina (clubes grandes): la persona de cantina y el dueño, que puede ver lo que ve ella.
  const canAccessCantina = canAccessAdmin || currentMembership?.role === 'cantina';

  // Entrar por un link o por la app instalada con ?tab=staff (T-14) no da permisos: si la cuenta no tiene ese rol,
  // vuelve a Inicio en vez de quedar en una pantalla vacía. Hasta saber la membresía de esta cuenta en este club,
  // una pantalla de gestión no se considera permitida (ni siquiera la barra "Estás en la gestión del club").
  const gestionAllowed: Partial<Record<ActiveTab, boolean>> = {
    staff: canAccessStaff,
    admin: canAccessAdmin,
    control: canAccessControl,
    cantina: canAccessCantina,
    platform: isPlatformOwner,
  };
  const activeTabAllowed = !(activeTab in gestionAllowed) || (gestionAllowed[activeTab] === true && (myMembershipReady || isPlatformOwner || activeClub?.ownerUid === authUid));
  useEffect(() => {
    // Espera también la decisión de Plataforma (se lee de admins/demo/meta): si no, ?tab=platform volvería a Inicio
    // antes de saber que la cuenta Equipo sí puede.
    if (!authUser || !activeClub || !myMembershipReady || !platformReady) return;
    if (gestionAllowed[activeTab] === false) setActiveTab('home');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser, activeClub, myMembershipReady, platformReady, activeTab, canAccessStaff, canAccessAdmin, canAccessControl, canAccessCantina, isPlatformOwner]);

  // La vista de gestión se deriva de la sección abierta, solo si la cuenta puede verla: no hay selector de rol a la vista.
  useEffect(() => {
    const tab = activeTabAllowed ? activeTab : 'home';
    setPerspectiveRole(
      tab === 'staff' || tab === 'cantina' ? 'staff' : tab === 'admin' || tab === 'control' ? 'admin' : tab === 'platform' ? 'platform_owner' : 'player'
    );
  }, [activeTab, activeTabAllowed]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read && n.recipientUid === authUser?.uid).length,
    [notifications, authUser]
  );

  const playerLevelsMap = useMemo<Map<string, PlayerLevelSummary>>(() => {
    const allKnownPlayers = [
      ...(userProfile ? [{ uid: userProfile.uid, category: userProfile.category }] : []),
      ...memberships.map((m) => ({ uid: m.uid, category: m.category })),
      ...discoverablePlayers.map((p) => ({ uid: p.uid, category: p.category })),
    ];
    return computePlayerLevelsMap({
      players: allKnownPlayers,
      tournaments,
      playerMatchResults,
      clubMatchResults,
    });
  }, [userProfile, memberships, discoverablePlayers, tournaments, playerMatchResults, clubMatchResults]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Cargando Armá Partido...</p>
        </div>
      </div>
    );
  }

  if (authUser && needsSignup) {
    return (
      <RegistroFlow
        authUser={authUser}
        preferredClubId={fillLink?.clubId}
        onLogout={logoutUser}
        onDone={async (profile, go) => {
          if (!DEMO_MODE) await seedPilotDataIfNeeded(authUser, profile).catch(() => undefined);
          setUserProfile(profile);
          setNeedsSignup(false);
          setActiveTab(go);
        }}
      />
    );
  }

  if (fillLink && (authUser || !linkWantsLogin)) {
    const exitLink = (tab: ActiveTab = 'home') => {
      window.history.replaceState({}, '', '/');
      setFillLink(null);
      setLinkWantsLogin(false);
      setActiveClubId(fillLink.clubId);
      setActiveTab(tab);
    };
    return (
      <>
        <FaltaUnoLinkPage
          clubId={fillLink.clubId}
          searchId={fillLink.searchId}
          authUser={authUser}
          ready={!!userProfile}
          onLogin={() => setLinkWantsLogin(true)}
          onExit={() => exitLink(authUser ? 'matchmaking' : 'home')}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!authUser || !userProfile) {
    return (
      <>
        <AuthScreen onError={showToast} />
        <OfflineIndicator />
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
            {toast}
          </div>
        )}
      </>
    );
  }

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center">
          <h2 className="font-display text-lg font-bold text-slate-900">Error de conexión</h2>
          <p className="mt-2 text-xs text-slate-600 break-words">{bootError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page pb-24 md:pb-12">
      <TopBar
        clubs={clubs}
        activeClub={activeClub}
        onSelectClub={(id) => setActiveClubId(id)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        perspectiveRole={perspectiveRole}
        onResetDemo={
          DEMO_MODE && (isPlatformOwner || activeClub?.ownerUid === authUser.uid)
            ? async () => {
                if (!window.confirm('¿Reiniciar la demo? Se borra todo lo que se cargó y vuelve el club de ejemplo.')) return;
                showToast('Reiniciando la demo…');
                if (activeClub?.isDemo) {
                  try {
                    await demoCargarEscenario(activeClub.id, 'base');
                    showToast('Demo reiniciada.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'No se pudo reiniciar la demo.');
                  }
                  return;
                }
                try {
                  // T-15b: Los Jacarandás y Club del Parque los rearma el servidor.
                  const r = await demoReiniciarMuestra();
                  showToast(r.hecho ? 'Demo reiniciada.' : r.razon === 'ocupado' ? 'La demo se está reiniciando, esperá un momento.' : 'No encuentro las cuentas de la demo.');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'No se pudo reiniciar la demo.');
                }
              }
            : undefined
        }
        canAccessStaff={canAccessStaff}
        canAccessCantina={canAccessCantina}
        canAccessAdmin={canAccessAdmin}
        canAccessControl={canAccessControl}
        canAccessPlatform={isPlatformOwner}
        unreadNotifications={unreadCount}
        userProfile={userProfile}
        onLogout={logoutUser}
      />

      <main className={`${PAGE_CONTAINER} py-5 sm:py-8`}>
        {!activeClub ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">Preparando los clubes piloto en Montevideo...</p>
          </div>
        ) : (
          <>
            {!currentMembership && myJoinRequest && myJoinRequest.status !== 'aprobado' && (
              <div
                className={`mb-4 rounded-xl px-4 py-3 text-sm leading-snug ${myJoinRequest.status === 'pendiente' ? 'bg-wait-bg text-wait' : 'border border-line bg-white text-ink'}`}
                data-testid="pedido-sumarse"
              >
                {myJoinRequest.status === 'pendiente' ? (
                  <>
                    <b>Esperando que {activeClub.name} te confirme.</b> No encontramos tu mail en la lista del club. Mientras, podés mirar horarios y torneos.
                  </>
                ) : (
                  <>{activeClub.name} no confirmó tu pedido. Si sos jugador del club, hablá con el encargado: quizás te anotaron con otro mail.</>
                )}
              </div>
            )}
            {activeTab === 'home' && (
              <HomeView
                club={activeClub}
                courts={courts}
                bookings={bookings}
                proposedMatches={proposedMatches}
                matchRequests={matchRequests}
                tournaments={tournaments}
                fillSearches={fillSearches}
                fillInvites={myFillInvites}
                focusInvite={focusInvite}
                userProfile={userProfile}
                memberships={memberships}
                onToast={showToast}
                onNavigate={setActiveTab}
                onOpenSlots={(date, f) => {
                  setBookingPreset({ date, label: f?.label, fromMinute: f?.from, toMinute: f?.to, nonce: Date.now() });
                  setActiveTab('bookings');
                  window.scrollTo({ top: 0 });
                }}
                onJoinRequest={(preset) => {
                  setInvitePreset({ partnerUid: '', ...preset, nonce: Date.now() });
                  setActiveTab('matchmaking');
                }}
              />
            )}

            {activeTab === 'bookings' && (
              <PlayerBookingView
                key={bookingPreset?.nonce ?? 'reservar'}
                preset={bookingPreset}
                club={activeClub}
                courts={courts}
                bookings={bookings}
                waitlistEntries={waitlistEntries}
                proposedMatches={proposedMatches}
                tournaments={tournaments}
                memberships={memberships}
                playerMatchResults={playerMatchResults}
                clubMatchResults={clubMatchResults}
                playerLevelsMap={playerLevelsMap}
                userProfile={userProfile}
                membership={currentMembership}
                onToast={showToast}
              />
            )}

            {activeTab === 'matchmaking' && (
              <MatchmakingView
                club={activeClub}
                clubs={clubs}
                courts={courts}
                bookings={bookings}
                requests={matchRequests}
                proposedMatches={proposedMatches}
                memberships={memberships}
                friends={friends}
                playerLevelsMap={playerLevelsMap}
                invitePreset={invitePreset}
                fillSearches={fillSearches}
                fillInvites={myFillInvites}
                focusInvite={focusInvite}
                userProfile={userProfile}
                onProfileUpdated={setUserProfile}
                onToast={showToast}
              />
            )}

            {activeTab === 'friends' && (
              <FriendsView
                activeClub={activeClub}
                clubs={clubs}
                memberships={memberships}
                requests={matchRequests}
                friends={friends}
                discoverablePlayers={discoverablePlayers}
                playerLevelsMap={playerLevelsMap}
                userProfile={userProfile}
                onInviteToMatch={(partnerUid, options) => {
                  if (options?.clubId && options.clubId !== activeClub.id) {
                    setActiveClubId(options.clubId);
                  }
                  setInvitePreset({
                    partnerUid,
                    dayOfWeek: options?.dayOfWeek,
                    startHour: options?.startHour,
                    endHour: options?.endHour,
                    nonce: Date.now(),
                  });
                  setActiveTab('matchmaking');
                }}
                onToast={showToast}
              />
            )}

            {activeTab === 'tournaments' && (
              <TournamentsView
                club={activeClub}
                tournaments={tournaments}
                memberships={memberships}
                userProfile={userProfile}
                onToast={showToast}
              />
            )}

            {activeTab === 'staff' && activeTabAllowed && canAccessStaff && (
              <StaffCounterView
                club={activeClub}
                courts={courts}
                bookings={bookings}
                memberships={memberships}
                proposedMatches={proposedMatches}
                fillSearches={fillSearches}
                tournaments={tournaments}
                payments={payments}
                userProfile={userProfile}
                onToast={showToast}
              />
            )}

            {activeTab === 'cantina' && activeTabAllowed && canAccessCantina && userProfile && (
              <CantinaView
                club={activeClub}
                courts={courts}
                bookings={bookings}
                memberships={memberships}
                proposedMatches={proposedMatches}
                userProfile={userProfile}
                onToast={showToast}
              />
            )}

            {activeTab === 'admin' && activeTabAllowed && canAccessAdmin && (
              <ClubAdminView
                club={activeClub}
                courts={courts}
                memberships={memberships}
                bookings={bookings}
                proposedMatches={proposedMatches}
                tournaments={tournaments}
                payments={payments}
                playerMatchResults={playerMatchResults}
                clubMatchResults={clubMatchResults}
                playerLevelsMap={playerLevelsMap}
                userProfile={userProfile}
                onToast={showToast}
              />
            )}

            {activeTab === 'control' && activeTabAllowed && canAccessControl && (
              <CentroDeControl club={activeClub} courts={courts} bookings={bookings} onToast={showToast} />
            )}

            {activeTab === 'platform' && activeTabAllowed && isPlatformOwner && (
              <PlatformOwnerView
                clubs={clubs}
                activeClubId={activeClub.id}
                activeClubBookingsCount={bookings.length}
                activeClubMatchesCount={proposedMatches.length}
                activeClubTournamentsCount={tournaments.length}
                userProfile={userProfile}
                onSelectClub={(id) => setActiveClubId(id)}
                onToast={showToast}
              />
            )}

            {activeTab === 'notifications' && (
              <NotificationsPanel
                club={activeClub}
                notifications={notifications}
                fcmTokens={fcmTokens}
                currentFcmTokenId={currentFcmTokenId}
                onCurrentFcmTokenIdChange={setCurrentFcmTokenId}
                userProfile={userProfile}
                onToast={showToast}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                userProfile={userProfile}
                clubs={clubs}
                activeClub={activeClub}
                membership={currentMembership}
                memberships={memberships}
                bookings={bookings}
                proposedMatches={proposedMatches}
                tournaments={tournaments}
                playerMatchResults={playerMatchResults}
                clubMatchResults={clubMatchResults}
                playerLevel={playerLevelsMap.get(userProfile.uid)}
                onProfileUpdated={setUserProfile}
                onLogout={logoutUser}
                onToast={showToast}
                onOpenTab={(t) => setActiveTab(t)}
              />
            )}
          </>
        )}
      </main>

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 max-w-sm rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl md:bottom-6 md:right-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
