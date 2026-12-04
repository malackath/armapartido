# Arquitectura de Armá Partido

Revisado el 03/12/2026 contra `demo/integracion` @ `8718892` (la auditoría original era sobre `claude/project-thread-d9thop`
@ `45ac840`). Ojo: **la app publicada en https://demo.armapartido.com sigue siendo `45ac840`** (20/11); de las funciones
de Firebase hubo una publicación parcial el 03/12 06:15–06:22 a `8718892` (detalle y fuentes en CURRENT_STATE §1).
Lo que dice este archivo describe el código de `demo/integracion`, no lo que está en internet.
`main` está atrasada (15/11) y no tiene casi nada de esto.

## 1. En una página

```
 iPhone (PWA jugador)        MacBook (PWA club: Mostrador / Admin)        Plataforma (dueño de Armá Partido)
        │                                  │                                        │
        └──────────── misma app React 19 + Vite 8 + Tailwind 4 (src/) ─────────────┘
                     │  Firebase JS SDK 13: Auth + Firestore (onSnapshot) + Functions (callables) + Messaging
                     ▼
        ┌─────────────────────────── Firebase (proyecto armapartido-demo, Blaze) ───────────────────────────┐
        │ Auth (mail/clave, Google)   Firestore (southamerica-east1)   Storage (marca de clubes)            │
        │ Cloud Functions v2 (functions/, Node 22, región southamerica-east1, hora America/Montevideo):     │
        │   · 49 callables (reservas con candado, armado, falta uno, turnos libres, resultados, invitados,  │
        │     pareja fija, clientes, marca, billetera, mails, agente y demo, WhatsApp)                       │
        │   · reloj `armadoReloj` cada 1 minuto (vencimientos, tandas de avisos, turnos libres 9:00/14:00,  │
        │     parejas fijas cada 10 min, agente cada 5 min en clubes con agente, virtuales en modo demo)    │
        │   · disparadores: clientesAlSumarse, cuponeraBilleteraAlCambiar (+ walletApple/walletCupones y   │
        │     la entrada HTTP waEntrada solo si se prenden por variable)                                     │
        │   · FCM (push web) y mails (Resend) desde functions/src/notify.ts                                 │
        └─────────────────────────────────────────────────────────────────────────────────────────────────┘
        Cloudflare Pages: `armapartido-demo` (demo.armapartido.com + subdominios de clubes), `armapartido` (Muy pronto)
        Resend: mails desde avisos@armapartido.com (`functions/src/mail.ts`, integrado desde 4a3ata)
        WhatsApp: lado Armá Partido integrado (waEntrada, apagada sin WHATSAPP=1); falta el puente del Worker
        correo-malackath (T-30, otro proyecto). docs/WHATSAPP.md
```

- **Una sola app web** para todos los roles. El rol lo da la membresía del club (`clubs/{club}/memberships/{uid}.role`:
  `admin`, `staff`, `cantina`, `player`); la gestión de la plataforma, la regla de `esPlataforma` (§4).
  "App del jugador" y "app del club" son la misma PWA abierta en pestañas distintas (`home`, `bookings`,
  `matchmaking`, `tournaments`, `profile` / `staff`, `cantina`, `admin`, `platform`).
- **Tiempo real**: todo lo que se ve se lee con `onSnapshot` de Firestore (≈42 llamadas a `onSnapshot` en `src/services/`).
  No hay WebSockets propios ni servidor de estado: Firestore es el bus de sincronización.
- **Lógica de negocio crítica en el servidor**: reservas directas y del mostrador y sus cancelaciones (T-03b,
  `reservaCrear`/`reservaCancelar`), armado de partidos, "Falta uno", turnos libres, agente, resultados, invitados,
  parejas fijas, importación, marca y billetera corren en Cloud Functions con transacciones.
  Quedan en el cliente: turnos fijos, caja/cantina/ventas, torneos, anotarse en la lista de espera y el reinicio de
  Los Jacarandás (ver §6 y CURRENT_STATE).
- **Lógica pura compartida** en `src/lib/` (sin Firebase). Las funciones la importan por ruta relativa y esbuild la
  empaqueta (`functions/package.json → build`). Ejemplos: `padelUtils.ts`, `planificador.ts`, `parejaFija.ts`,
  `resultados.ts`, `caja.ts`, `clientes.ts`, `marcaColores.ts`.

## 2. Tecnologías y dependencias (las que existen; no sumar otras sin DECISIONS.md)

| Capa | Tecnología | Dónde |
|---|---|---|
| UI | React 19, Vite 8, Tailwind 4 (`@tailwindcss/vite`), `motion`, `lucide-react`, `recharts` | `package.json` |
| PWA | `vite-plugin-pwa` 2 (Workbox, `registerType: autoUpdate`), manifiesto en `vite.config.ts`, `index.html` cambia manifiesto/ícono por club | `vite.config.ts`, `index.html`, `src/main.tsx`, `src/lib/pwa.ts` |
| Push | Firebase Cloud Messaging web (`src/lib/fcm.ts`, `public/firebase-messaging-sw.js`), envío desde `functions/src/notify.ts` | necesita `VITE_FIREBASE_VAPID_KEY` (hoy NO está en la demo) |
| Datos | Firestore (reglas `firestore.rules`, índices `firestore.indexes.json`) | |
| Archivos | Firebase Storage (`storage.rules`: lectura pública, escritura solo servidor) | marca de clubes |
| Servidor | Cloud Functions v2 (`firebase-functions` 7, `firebase-admin` 13), esbuild, Node 22 | `functions/` |
| QR | `qrcode` (generar), `jsqr` (leer con cámara) | Tu app, cuponeras |
| Billetera | `node-forge` (firma de pases Apple), Google Wallet REST (apagadas por variables) | `functions/src/wallet/` |
| Mails | Resend (API HTTP con `fetch`, sin librería) | `functions/src/mail.ts`, `mailTemplates.ts` (integrado desde 4a3ata) |
| Hosting | Cloudflare Pages (estático + `_redirects` SPA) | publicado desde la Mac de Ber |
| Pruebas | `tsx` + `node:assert` (scripts), emuladores de Firebase (`firebase-tools@15`), Playwright para verificaciones de punta a punta (`scripts/verify-*.cjs`) | sin CI (no hay `.github/`) |
| Agente | Motor de reglas propio, **sin modelo de lenguaje** (D-01) | `functions/src/agente.ts`, `functions/src/conversacion/reglas.ts` |
| Sobras del prototipo | `express` + `server.ts` (envío FCM por `/api/fcm/send`, no existe en Cloudflare), `@google/genai` (NO se usa en ningún archivo), `firebase-applet-config.json` (proyecto de AI Studio) | ver deuda técnica |

## 3. Estructura de carpetas

```
src/
  App.tsx                 enrutado por pestañas, sesión, club activo, roles
  main.tsx                arranque + registro del service worker
  components/             pantallas (jugador, Mostrador = StaffCounterView, Admin = ClubAdminView, Plataforma)
    mostrador/ caja/ cantina/ clientes/ registro/ apariencia/ appclub/ ui/
  services/               acceso a Firestore y callables (firestoreService.ts ≈2.300 líneas es el central)
  lib/                    lógica pura reutilizada por el servidor (planificador, padelUtils, caja, clientes…)
  types/                  padel.ts (modelo principal), caja.ts, clientes.ts  ← CONTRATO COMPARTIDO
  components/demo/        centro de control, Decisiones de la IA, Panel en vivo, probador de WhatsApp, chip "Virtual"
  demo/                   mundo de demo (demoWorld, demoHoy, demoCantina, demoClientes, demoInvitados, demoParejas) y reinicio
  demo/escenarios/        Club Rambla Pádel, 150 jugadores virtuales y su forma de contestar (los usa el servidor)
  types/demo.ts           agente, decisiones, indicadores, configuración de virtuales ← CONTRATO COMPARTIDO
functions/
  src/index.ts            exporta todas las callables, el reloj y los disparadores
  src/reservas.ts         candado por turno (slotLocks): reservar y cancelar dentro de una transacción
  src/engine.ts           armado: carga de contexto, sweepClub, respondToMatch, releaseMatch
  src/fill.ts fillRules.ts  "Falta uno": tandas, claimSeat (primero que confirma gana), cierres, recuperados
  src/autofill.ts         "Llenar turnos libres" automático (9:00 y 14:00)
  src/hueco.ts            "Llenar con la app" desde el Mostrador + huecoSimular (demo)
  src/clock.ts            reloj de cada minuto
  src/notify.ts           bandeja + push + mail (mail.ts, mailTemplates.ts) + canal WhatsApp
  src/agente.ts           agente: revisa turnos libres, abre búsquedas, registra decisiones, indicadores en vivo, pedirPartido
  src/demo.ts             escenarios de Rambla, respuestas de los virtuales, simular cancelación (solo DEMO_ENV=1)
  src/whatsapp.ts conversacion/  WhatsApp del lado de Armá Partido (vincular, Me sumo, Quiero jugar…)
  src/guardia.ts resultados.ts invitados.ts parejaFija.ts sumarse.ts clientes.ts importar.ts marca.ts wallet/
  test/                   pruebas de punta a punta contra emuladores (npm test)
scripts/                  semilla de la demo, pruebas puras (test-*.ts), verificaciones Playwright (verify-*.cjs), herramientas
design/                   tokens (DESIGN.md), pantallas de Stitch, marca
public/                   íconos PWA, fotos, clubes/<slug>/ (marca y manifiesto por club), wallet/
docs/                     esta documentación
```

## 4. Autenticación y roles

- Firebase Auth con mail/clave y Google (`src/lib/firebase.ts`, `AuthScreen.tsx`). Las reglas exigen mail verificado
  para escribir (`isEmailVerified()`).
- Perfil global `users/{uid}` (categoría única 1–7, género, disponibilidad semanal, preferencias de avisos,
  `avoidUids` privado) y datos privados `users/{uid}/private/*`.
- Rol por club en `clubs/{club}/memberships/{uid}.role`. La app lee la membresía PROPIA atada a club y cuenta
  (`subscribeMyMembership`) y no muestra gestión hasta saber el rol (PR #8, sin unir).
- Plataforma (T-D17; con los PR #13 y #11, sin unir): la misma regla en el servidor (`esPlataforma`, `marca.ts`) y en
  la app (`src/lib/plataforma.ts`): `admins/{uid}`; o un mail de plataforma CONFIRMADO; o en la demo la cuenta
  `plataforma@demo.armapartido.com` solo si su uid es `demo/meta.uids.plataforma`. Esa seguridad depende de que
  ningún usuario común pueda escribir `admins/{uid}` ni `demo/meta`: `firestore.rules` y la propuesta de reglas de la
  demo (PR #11) los cierran; las reglas publicadas hoy en `armapartido-demo` son abiertas y no.
- Demo: 6 cuentas de entrada con un toque (`DEMO_ACCOUNTS` en `src/demo/demoWorld.ts`) con una clave compartida que
  queda visible en el bundle (`VITE_DEMO_PASSWORD`). Son cuentas descartables.
- Las callables validan rol en el servidor (`requireStaff`, `requireAdmin`, etc. en `functions/src/index.ts`).

## 5. Flujo del "agente" de partidos (lo que hoy hace de IA)

No hay modelo de lenguaje. El "agente" es un motor determinista de búsqueda y puntaje que corre en el servidor:

1. **Pedidos** (`matchRequests`): el jugador dice cuándo puede jugar (semanal o del día). `armadoCrearPedido`
   lo guarda y `sweepClub` busca armar partidos de 4.
2. **Planificador** (`src/lib/planificador.ts`): `bestMatch`/`planDay` puntúan combinaciones por días sin jugar,
   partidos de la semana, urgencia, faltas, escasez, misma categoría, caras repetidas, amigos, "prefiero no" y
   rechazos por hora (`PESOS`). Mira 12 candidatos y elige el que deja armar más partidos después (`quickCount`).
   Equipos parejos por categoría (`bestTeams`).
3. **Árbitro transaccional** (`engine.ts → commitCandidate`): en una transacción del servidor verifica que los
   pedidos sigan libres, que la cancha no esté ocupada y que nadie esté en dos lugares (`busyUidsAt`); crea la
   reserva `held` + la propuesta `proposedMatches` y avisa.
4. **Respuestas** (`armadoResponder`): cuando aceptan los 4, la reserva pasa a `confirmed`. Si alguien rechaza o
   no contesta, se abre un "Falta uno" (`fillSearches`).
5. **Falta uno / turno libre** (`fill.ts`): avisa por tandas (6 por lugar, `WAVE_SIZE_PER_SEAT`), respeta silencio
   nocturno 23–8, tope semanal por jugador, categoría ±N del club (`fillMaxGap`), género en mixtos, "prefiero no".
   `claimSeat` (transacción) = "el primero que confirma gana". Suplentes de guardia entran antes de la 1ra tanda.
6. **Turnos libres automáticos** (`autofill.ts`): a las 9:00 y 14:00 revisa hoy y mañana en las franjas que el club
   eligió; si hay ≥ 6 candidatos abre una búsqueda. Retiene la cancha desde 2 confirmados (`AUTO_HOLD_FROM_SEATS`)
   hasta 3 h antes (`AUTO_HOLD_UNTIL_BEFORE_MIN`), y la suelta si quedan menos de 2.
7. **Agente de la demo comercial** (`agente.ts`, solo clubes con `agent.enabled`, hoy solo Rambla): revisa los turnos
   libres de sus franjas, elige ventana de categorías y modalidad, abre la búsqueda con las mismas reglas de los turnos
   libres y deja cada decisión en `agentDecisions` (candidatos, excluidos con motivo, acciones, explicación) e
   indicadores en `kpis/live`. Corre al cargar el escenario, con el botón `agenteRevisar` y en el reloj cada 5 minutos.
   `pedirPartido` arma o suma a un jugador que pide "quiero jugar hoy a las 19" (app o WhatsApp).
8. **Jugadores virtuales** (`demo.ts`, solo con `DEMO_ENV=1` y club `isDemo`): la decisión de aceptar o rechazar se
   **simula** con probabilidad y demora (`src/demo/escenarios/virtuales.ts`), pero la respuesta entra por los caminos
   reales (`claimSeat`/`declineInvite`). La procesan el reloj y el latido del centro de control (cada 5 s).
9. **Reloj** (`clock.ts`, cada minuto): vence propuestas, suelta canchas retenidas, manda tandas, cierra
   búsquedas, cuenta turnos recuperados (`recoveries`), corre turnos libres, parejas fijas (cada 10 min), virtuales
   y agente (cada 5 min).

Detalle, límites y plan para la demo: `docs/AI_AGENT.md`.

## 6. Dónde se escriben las reservas (importante para "sin duplicaciones")

En `demo/integracion` (T-03 de Codex + T-03b de Claude Code). Todos los caminos del servidor pasan por
`reservarConCandadoEnTx` (`functions/src/reservas.ts`): dentro de una transacción mira los candados `slotLocks` del
turno, las reservas vivas de la misma cancha (también las viejas sin candado) y que ningún jugador quede en dos lugares
(`busyUidsAt`); cancelar libera los candados en la misma transacción. Probado en emuladores con RC1–RC6 (incluida una
carrera de 50 intentos por app, mostrador, agente y partido que deja una sola reserva viva).

| Camino | Quién escribe | Control de choque |
|---|---|---|
| Reserva directa del jugador (`createDirectBooking` → `reservaCrear`) | servidor, transacción | sí (candado) |
| Reserva del Mostrador (`createCounterBooking` → `reservaCrear` con `kind: 'counter'`) | servidor, transacción | sí (candado) |
| Cancelar (`cancelBooking` → `reservaCancelar`) | servidor, transacción | libera el candado; devolución de seña y aviso a la lista de espera en el servidor |
| Partido armado (`sweepClub`/`commitCandidate`) | servidor, transacción | sí (candado) |
| Falta uno / turno libre / Llenar con la app (`claimSeat`, `openFreeSlot`) | servidor, transacción | sí (candado) |
| Escenario de Rambla (`loadScenario`) | servidor, en lotes | escribe la reserva y su candado juntos (no compite: es una carga) |
| Importar turnos fijos (`clientesImportar`) | servidor | sí (`reservarConCandado`) |
| Turno fijo cargado a mano (`createFixedBooking`, `cajaService.ts`) | **cliente** | **no** |
| Cuadro de torneo (`closeRegistrationAndDraw`) | **cliente** | **no** |

Las reglas del repo (`firestore.rules`) ya no dejan al jugador crear reservas `direct` y cierran `slotLocks` a la app,
pero siguen dejando a encargados y admin crear reservas directo. Las reglas de Firestore no pueden comprobar choques
entre documentos.

**En internet hoy no rige nada de esto para la app**: está publicada la app vieja (`45ac840`), que escribe las reservas
directas y las cancelaciones desde el celular, y las reglas abiertas de la demo. Las funciones publicadas el 03/12 sí
usan el candado (CURRENT_STATE §1).

## 7. Entornos

| Entorno | Firebase | Web | Estado |
|---|---|---|---|
| Local | emuladores (`demo-armapartido`): auth, firestore, functions, storage | `npm run dev:demo` (Vite 5173) | funciona |
| Demo | `armapartido-demo` (Blaze, southamerica-east1) | Cloudflare Pages `armapartido-demo` → demo.armapartido.com, `<club>.armapartido.com` (también `rambla` y `club-demo`, activos desde 03/12) | app publicada 20/11 desde d9thop `45ac840`; funciones actualizadas en parte a `demo/integracion` `8718892` el 03/12 06:15–06:22 con `DEMO_ENV=1` (CURRENT_STATE §1); reglas abiertas de siempre; Rambla sin cargar |
| Producción | **no existe todavía** (pendiente "Firebase propio de Ber") | — | — |

La demo comercial nueva vive en el mismo proyecto `armapartido-demo` pero en un club propio y aislado
(`rambla_padel`, ver DEMO_PLAN §2). Las funciones de demo y los virtuales solo responden con `DEMO_ENV=1` en
`functions/.env` y club `isDemo` (AG11). Producción real será otro proyecto Firebase cuando haya club piloto.

**Dos instalaciones** (jugador "Rambla · Armá Partido" en `rambla` y compu del club "Armá Partido Club" en `club-demo`,
`/?tab=staff`): **en el PR #8, sin unir**. En `demo/integracion` solo está el alias `club-demo` → Rambla
(`src/lib/appDelClub.ts`, `index.html`) y la PWA general; no existen `public/clubes/rambla/` ni `public/clubes/clubdemo/`.

**Dominio y subdominios** (P-01 a P-03 aplicados el 03/12: `rambla` y `club-demo`; el resto sin aplicar): `docs/DOMINIOS.md`. Resumen: `demo` y `<club-demo>` (p. ej. `rambla`,
`club-demo`) → Pages `armapartido-demo` + Firebase `armapartido-demo`; `app`, `club` y `<club>` → Pages
`armapartido-app` + Firebase de producción (a crear); `api` solo para puertas HTTP públicas cuando hagan falta.
Un solo nivel de subdominio (certificado gratis), un subdominio = un proyecto Pages, misma cuenta dentro de cada
entorno pero sesión por subdominio, cuentas y datos de demo y producción totalmente separados.

## 8. Publicación (siempre con orden escrita de Ber en el hilo del trabajo)

- App: desde la Mac, carpeta `Paddle.URU/demo-build` en la rama completa, con `bash Paddle.URU/docs/publicar-demo.sh <rama>`
  (se niega si la rama no contiene el último commit publicado). Registro en `Paddle.URU/docs/demo-publicaciones.md`.
- Funciones: `npx firebase-tools@15 deploy --only functions --project armapartido-demo` (desde `demo-build`).
- Reglas de la demo: `Paddle.URU/docs/firestore-demo.rules` (NO las del repo). Índices: `firestore-demo.indexes.json`.
- Ningún agente publica sin la orden escrita de Ber en el hilo/PR del trabajo.
