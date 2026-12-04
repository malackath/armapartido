# Contratos entre componentes

Regla: **cambiar un contrato = PR que toca este archivo + DECISIONS.md + aviso en HANDOFF.md**. Los cambios deben
ser compatibles hacia atrás (campos nuevos opcionales; nunca renombrar ni cambiar el significado de uno existente).
Dueño de cada contrato: ver AGENTS.md §4.

Todas las callables: Firebase `onCall` v2, región `southamerica-east1`, exigen sesión (`requireUid`) salvo
`faltaUnoLink`. Errores: `HttpsError` con códigos `unauthenticated`, `permission-denied`, `invalid-argument`,
`not-found`, `failed-precondition`, `already-exists`. La app las llama desde `src/services/*` con `httpsCallable`.

## 1. Callables existentes (no cambiar firma sin el proceso de arriba)

| Callable | Entrada (`data`) | Salida | Rol |
|---|---|---|---|
| `armadoCrearPedido` | clubId, modality, requestType (`weekly`\|`priority`), date, dayOfWeek, startMinute, endMinute, partnerUid?, partnerName? | `{ request, proposedMatch }` | miembro |
| `armadoBuscar` | clubId | `{ proposedMatch }` | miembro |
| `armadoResponder` | clubId, matchId, slotUid, decision (`accepted`\|`declined`) | `{ result }` | el del lugar; staff/admin por cualquiera; **cualquier miembro** por un ficticio (`isFakePlayer`) |
| `armadoAceptarPareja` | clubId, requestId | `{ proposedMatch }` | pareja |
| `armadoReloj` | (programado cada 1 min) | — | sistema |
| `faltaUnoBajarme` | clubId, matchId, uid? | `{ result }` | el jugador, o staff/admin/ficticio |
| `faltaUnoMeSumo` | clubId, searchId | `{ result: 'won'\|'late'\|… }` | invitado |
| `faltaUnoNoPuedo` / `faltaUnoElegir` (choice) / `faltaUnoDejarDeBuscar` | clubId, searchId | `{ result: 'ok' }` | |
| `faltaUnoLink` (sin sesión) / `faltaUnoSumarmePorLink` | clubId, searchId | link público / `{ result }` | |
| `huecoVistaPrevia` | clubId, courtId, date, startMinute | opciones por modalidad | staff |
| `huecoLlenar` | + modality, discountPct (0/10/20/30) | `{ searchId, matchId, invited, window }` | staff |
| `huecoSimular` | clubId, searchId, n (1–4) | `{ won }` | staff (**debe exigir club de demo**, T-02) |
| `turnosLibresRevisar` | clubId | informe | admin |
| `suplenteOfrecer` / `suplenteCancelar` | clubId, date, startMinute, endMinute / id | | jugador |
| `resultadoCargar` / `resultadoConfirmar` / `categoriaDecidir` | ver `functions/src/resultados.ts` | | |
| `invitadoAutorizar` / `invitadoQuitar` | clubId, friendUid | | jugador |
| `parejaInvitar` / `parejaResponder` / `parejaGuardar` / `parejaTerminar` | ver `functions/src/parejaFija.ts` | `{ pair }` | jugador |
| `clubSumarme` / `clubPedidoResolver` | clubId / clubId, uid, action | | |
| `clientesImportar` | clubId, permission, rows… | informe | admin |
| `marcaGuardar` / `marcaRevisar` / `marcaPaquete` / `marcaSubirImagen` | ver `functions/src/marca.ts` | | admin / plataforma |
| `cuponeraBilletera` | clubId, packId, billetera? | `CuponeraPase` | jugador |

Disparadores: `clientesAlSumarse` (alta de membresía), `cuponeraBilleteraAlCambiar` (cuponera).
HTTP: `walletCupones`, `walletApple` (solo con las variables encendidas).

## 2. Contratos nuevos para la demo (los implementa quien figura como dueño en TASK_BOARD)

Tipos en un archivo nuevo `src/types/demo.ts` (dueño: Codex) + campos opcionales en `Club`.

### 2.1 `AgentDecision` — `clubs/{club}/agentDecisions/{id}` (solo servidor; lectura: staff/admin/plataforma)
```ts
interface AgentDecision {
  id: string; clubId: string;
  kind: 'free_slot' | 'fill_seat' | 'match_built' | 'skipped';
  trigger: 'clock' | 'manual' | 'booking_cancelled' | 'player_dropped' | 'scenario' | 'player_request';
  requestedBy?: { uid: string; name: string; channel: 'whatsapp' | 'app' };   // trigger player_request
  slot: { courtId: string; courtName: string; date: string; startMinute: number; endMinute: number };
  window?: { minCategory: number; maxCategory: number; modality: Modality };
  candidates: { uid: string; name: string; category: number; score: number; virtual: boolean;
                parts: Record<string, number>; excludedBecause?: 'avoid' | 'busy' | 'cap' | 'category' | 'gender' | 'quiet' | 'blocked' | 'availability' }[]; // máx. 40
  candidateCount: number; minCandidates: number; seatsNeeded?: number;   // seatsNeeded: 4 turno libre, 1 reemplazo (sin dato = 4)
  skipReason?: 'few_players' | 'limit' | 'too_late'; filledUids?: string[]; filledNames?: string[];
  chosenUids: string[];               // a quién se avisó en la 1ra tanda
  actions: { at: string; what: 'search_opened' | 'wave_sent' | 'seat_won' | 'declined' | 'booking_confirmed' | 'closed';
             actor: { kind: 'agent' | 'human' | 'virtual' | 'system'; uid?: string }; detail?: string }[];
  outcome: 'pending' | 'filled' | 'unfilled' | 'taken' | 'skipped';
  recoveredAmount?: number; secondsToFill?: number;
  searchId?: string; bookingId?: string; lockId?: string;
  explanation: string;                // texto de src/lib/explicarDecision.ts, regenerado al cambiar outcome
  createdAt; updatedAt;
}
```

### 2.2 `SlotLock` — `clubs/{club}/slotLocks/{courtId}_{date}_{startMinute}` (solo servidor)
```ts
interface SlotLock { courtId: string; date: string; startMinute: number; endMinute: number;
                     bookingId: string; status: 'held' | 'confirmed'; by: 'player' | 'counter' | 'agent' | 'match'; createdAt; }
```
- Se crea con `tx.create()` (falla si existe) dentro de la misma transacción que crea la reserva.
- Turnos que no empiezan en la grilla del club: se bloquean todos los inicios de la grilla que se pisan.
- Al cancelar/liberar la reserva, la misma transacción borra el candado.
- Todos los caminos que crean reservas pasan por la función de servidor `reservarConCandado()` (nueva, `functions/src/reservas.ts`).

**Implementado en T-03:** reservas directas/de mostrador, armado, Falta uno, turnos libres e importación de turnos
fijos pasan por la misma primitiva transaccional. Los caminos de cancelación del servidor liberan únicamente los
candados cuyo `bookingId` coincide. Las reservas históricas sin candado también se contrastan por solapamiento dentro
de la transacción para no permitir una duplicación durante la transición. Si una limpieza administrativa dejó un
candado cuyo `bookingId` ya no existe o está cancelado, la misma transacción lo recupera sin abrir una carrera.

### 2.3 Callable `reservaCrear` (reemplaza en el servidor a `createDirectBooking`/`createCounterBooking` del cliente)
Entrada: `{ clubId, courtId, date, startMinute, endMinute, kind: 'direct' | 'counter', guestName?, clientId?, paymentChoice }`
Salida: `{ booking }` · Error `already-exists` = "Ese turno se acaba de ocupar". La app conserva la firma de
`createDirectBooking`/`createCounterBooking` en `firestoreService.ts` y por dentro llama a la callable (cambio invisible
para las pantallas). Para conservar cobros existentes acepta además los campos opcionales `peakDeposit`, `phone`,
`paidNow` y `method`. `reservaCancelar` recibe `{ clubId, bookingId }`, devuelve
`{ refunded, notifiedWaitlistCount }` y cancela/libera el candado en la misma transacción. Ambas están implementadas
en T-03; la conexión de los tres servicios del cliente queda en T-03b.

### 2.4 Configuración del agente — `Club.agent?: AgentConfig`
```ts
interface AgentConfig { enabled: boolean; bands: AutoFillBand[]; maxPerRun: number; minCandidates: number; minLeadMinutes: number; horizonDays?: 1 | 2; }
```
Sin dato = apagado (producción no cambia). `agenteConfigurar` NO se construyó (03/12): la configuración la carga el
escenario; la pantalla de configuración queda en TODO.

### 2.5 Callables de demo (todas exigen `DEMO_ENV=1` en las funciones **y** `club.isDemo === true` **y** rol plataforma o dueño)
"Plataforma" = `esPlataforma` (marca.ts): `admins/{uid}`, `bernardo@awalabs.com` con mail confirmado, o en la demo la cuenta
sembrada `demo/meta.uids.plataforma` (T-D17, 03/12). Un mail de plataforma sin confirmar ya no alcanza. La app decide con la
misma regla (`src/lib/plataforma.ts`). `admins/{uid}` y `demo/meta` son fuentes de autorización: ningún usuario común
debe poder escribirlas (firestore.rules: `match /demo/{docId}` solo lectura con sesión; ver T-D17 sobre la demo publicada).

| Callable | Entrada | Efecto |
|---|---|---|
| `demoEscenarioCargar` | clubId, escenario (`base`\|`hora_pico`\|`cancelacion`\|`lluvia`), seed? | borra y recarga el club de demo desde el servidor (Admin SDK) |
| `demoConfigGuardar` | clubId, virtual {acceptRate, noAnswerRate, delaySeconds[min,max], seed, leaveSeatForYouSeconds?} | guarda `demo/config` (timeScale NO implementado: T-12) |
| `demoEjecutar` | clubId, que: `reloj`\|`agente`\|`armado`\|`virtuales` | corre esa automatización ya, para ese club |
| `demoCancelar` | clubId, bookingId? (si falta, elige una) , uid? | un jugador (virtual) se baja por `dropFromMatch` real, o se cancela la reserva |
| `demoLatido` | clubId | procesa las respuestas virtuales vencidas; devuelve cuántas |
| `demoForzarRespuesta` | clubId, inviteId \| matchId+uid, decision | el virtual dado responde ya (para el guion) |
| `agenteRevisar` | clubId | corre el agente (también fuera de demo, rol admin) |
| `demoAvisoPrueba` | clubId | aviso real (bandeja + push) a la cuenta "Vos" |
| `demoWhatsapp` | clubId, texto?, botonId? | probador de WhatsApp (ver §2.8) |

### 2.5b Reinicio de la muestra — callable `demoReiniciarMuestra` (T-15b, 04/12, `functions/src/muestra.ts`)
Rearma **solo** Los Jacarandás (`los_jacarandas`) y Club del Parque (`club_del_parque`) con el Admin SDK, con el mismo
mundo de siempre (`buildDemoWorld` alrededor de la hora de Montevideo). Reemplaza a `refreshDemoIfStale` y
`resetDemoWorld` del celular, que con las reglas cerradas (PR #11) ya no pueden escribir. Rambla no se toca
(sigue con `demoEscenarioCargar`).

| Entrada | Quién | Efecto | Respuesta |
|---|---|---|---|
| `{ forzar: false }` (o vacío) | cualquier cuenta con sesión (la app la llama al entrar a la demo) | rearma solo si la muestra está vencida: más de 2 h, otro día en Montevideo o nunca armada | `{ hecho: true, escritos, borrados, motivo: 'al_entrar:<uid>' }` o `{ hecho: false, razon: 'en_hora' \| 'ocupado' \| 'sin_meta' }` |
| `{ forzar: true }` (botón "Reiniciar demo") | plataforma (`esPlataforma`) o la dueña de Los Jacarandás (`clubs/los_jacarandas.ownerUid`) | rearma aunque esté en hora | `{ hecho: true, …, motivo: 'manual:<uid>' }`; si no tiene permiso, `permission-denied` |

- Errores: sin sesión `unauthenticated`; fuera del entorno de demo `failed-precondition` ("El reinicio de la demo está
  apagado en este entorno."). Entorno de demo = `DEMO_ENV=1` **y** proyecto `armapartido-demo` o emuladores; en un
  proyecto de clubes reales nunca corre.
- Candado con dueño (revisión de Ber, 04/12): al tomarlo en una transacción se guardan `demo/meta.refreshToken`
  (token de esa ejecución), `refreshingAt` (inicio) y `refreshUntil` (vencimiento = ahora + 10 min). La ejecución lo
  renueva antes de cada lote de escritura o borrado; 10 min supera el tiempo máximo de quien la llama (callable 300 s,
  reloj 60 s), así que mientras una ejecución viva trabaja nadie más entra. Solo el dueño del token lo renueva o lo
  suelta (al terminar, junto con `resetAt`, o al fallar). Si una ejecución vieja encuentra otro token, deja de
  escribir (`CandadoPerdido`) y no toca el candado nuevo; la callable lo responde como `ocupado`. Si la función se
  cae, el candado vence solo y el próximo intento la completa. Un `refreshingAt` sin token (formato anterior) cuenta
  como candado por 10 min.
- Entorno: `reiniciarMuestra` comprueba `entornoDeMuestra()` en su primera línea, la llame quien la llame (callable,
  reloj, `seed-demo` o pruebas): fuera de la demo tira error sin escribir nada.
- Por qué cualquier cuenta con sesión puede pedir la puesta en hora sin forzar: es lo mismo que hace el reloj cada
  minuto y lo mismo que antes hacía el celular de cualquier visitante al entrar, ahora sin permiso de escritura. Solo
  rearma si está vencida, el candado impide dos a la vez y la entrada no elige nada: de `data` se lee solo
  `forzar === true`; clubes, rutas y documentos están fijos en el código (prueba MU18: `clubId`, `clubes`, `ruta` o
  `path` se ignoran y Rambla queda igual).
- Escribe primero y borra después (lo viejo que no es del mundo nuevo, y lo creado mientras se escribía); quien mira
  nunca ve el club vacío. Defensa: si el mundo quisiera escribir en otro club, corta con error.
- `demo/meta`: cambia solo `resetAt`, `resetBy` (`al_entrar:<uid>` \| `manual:<uid>` \| `reloj` \| `seed-demo`),
  `clubId` y el candado `refreshingAt`. **Los `uids` sembrados no cambian** (son fuente de autorización, T-D17).
- El reloj (`armadoReloj`, cada minuto) llama `reiniciarMuestra({ forzar: false, motivo: 'reloj' })` en el entorno
  de demo: la muestra queda en hora aunque nadie entre.
- Cliente: `demoPonerMuestraEnHora()` y `demoReiniciarMuestra()` en `src/services/demoService.ts`.

### 2.5c Push de avisos — destino y etiqueta (04/12, `functions/src/notify.ts`, `public/firebase-messaging-sw.js`)
Cambio compatible (solo se agregan campos). Origen: prueba de Ber en el iPhone real (HANDOFF 04/12 10:55).
- `NotifyParams.searchId?` (servidor): búsqueda de "Falta uno" del aviso. La pasan `runWave` y los invitados
  (`fill.ts`) y la guardia (`guardia.ts`), siempre con `eventType: 'fill_invite'`.
- Documento `clubs/{club}/notifications/{id}`: suma `searchId?` cuando el aviso es de una invitación.
- Push (FCM, `data`): suma `tag` (= id del aviso, igual que `webpush.notification.tag`) y `searchId?`. `data.url` =
  `pushLink(tab, clubId, searchId)` (`src/lib/invitacionPush.ts`): `/?tab=<tab>&clubId=<club>[&invite=<searchId>]`.
- Link de la app: `invite=<searchId>` abre esa invitación (primero, resaltada, con "Me sumo" a la vista) o, si ya no
  está abierta, su estado (`closedInviteState`: ya estás adentro, se completó, venció, dijiste que no). La app saca
  `invite` de la dirección después de leerlo.
- Service worker de avisos → app: al tocar con la app abierta manda `postMessage({ type: 'armapartido:abrir', url })`
  a la ventana y la trae al frente (`client.navigate()` no sirve: la ventana la controla el service worker de la
  PWA). Con la app cerrada, `clients.openWindow(url)`.
- Notificación local de la app (aviso nuevo en la bandeja con la app abierta): solo si este dispositivo NO tiene push
  registrado y activo; si lo tiene, ya le llegó el push del servidor (antes se veían dos).
- Destino guardado (04/12, prueba real en el iPhone: con la app en segundo plano el mensaje se pierde): al tocar con
  la app abierta, el service worker de avisos guarda además `{ url, at }` en Cache Storage, caché
  `armapartido-push-destino`, clave `/__push-destino` (constantes en `src/lib/invitacionPush.ts`). La app lo lee y lo
  borra al cargar y al volver al frente (`visibilitychange`, `focus`, `pageshow`); vale 3 minutos. El mensaje sigue
  como camino rápido; el mismo destino no se abre dos veces en 5 s.
- Estado de una invitación cerrada (`closedInviteState`): ventana encima de la pantalla (`role="dialog"`,
  `data-testid="invitacion-estado"`), fondo de vidrio esmerilado rojo (verde si ya estás adentro), con "Cerrar".

### 2.6 Indicadores — `clubs/{club}/kpis/live` (solo servidor; lectura staff/admin)
```ts
interface LiveKpis {
  date: string;                               // hoy (America/Montevideo)
  occupancyPct: number;                       // minutos reservados confirmados / minutos abiertos de las canchas activas, hoy
  occupancyPctWeek: number;
  recoveredAmountToday: number; recoveredAmountMonth: number;   // solo Recovery.status === 'counted' (misma regla que el informe)
  matchesGeneratedToday: number;              // reservas matched confirmadas hoy (armado + falta uno + agente)
  invitesSent: number; invitesWon: number; invitesDeclined: number; invitesNoAnswer: number;
  fillRatePct: number;                        // búsquedas llenas / búsquedas cerradas
  medianSecondsToFill: number;
  agentDecisionsToday: number;
  recoveredAmountPendingToday: number;       // recuperado de hoy que todavía no cuenta (status 'pending')
  updatedAt;
}
```
La lógica de cálculo es pura en `src/lib/indicadores.ts` (dueño Codex, con pruebas) y la llama el servidor al final de
cada acción del agente/claimSeat/cancelación y en el reloj. La pantalla se suscribe con `onSnapshot`.

### 2.7 Choques de disponibilidad (además del candado)
`reservarConCandado()` también corre `busyUidsAt` dentro de la transacción para los jugadores con cuenta de la
reserva: error `failed-precondition` "Ya tenés un partido a esa hora". Vale para app, mostrador (si carga jugadores
con cuenta), agente y WhatsApp. Implementado en T-03 para reservas vivas y partidos propuestos pendientes; pruebas
RC5–RC6 agregadas a `functions/test/reservas.emulator.mjs`.

### 2.8 Canal WhatsApp (IMPLEMENTADO 03/12 del lado de Armá Partido, `functions/src/whatsapp.ts`; el Worker sigue sin cambios)
- `POST waEntrada` (onRequest; se publica solo con `WHATSAPP=1` en `functions/.env` y el secreto `WA_PUENTE_SECRET`).
  Cabecera `X-AP-Firma: sha256=<HMAC-SHA256 del cuerpo crudo>`; sin firma válida → 401. Cuerpo
  `{ waId, numeroId?, tipo: 'text'|'interactive', texto?, botonId?, mensajeId, fecha? }`. Respuesta
  `{ enviar: WaMensaje[] }` con `WaMensaje = { tipo: 'text'|'botones'|'lista', texto, botones?: {id,titulo}[], boton? }`
  (botones ≤ 3 con título ≤ 20; lista ≤ 10 filas con título ≤ 24, límites de Meta).
- Ids de botón (los devuelve el Worker tal cual en `botonId`): `menu`, `menu:jugar`, `menu:partidos`, `menu:bajar`,
  `sumo:<searchId>`, `nopuedo:<searchId>`, `jugar:<AAAA-MM-DD>:<desde>-<hasta>` (minutos), `bajar:<matchId>`,
  `bajarok:<matchId>`. Un id que no cumple el formato se ignora.
- Salida: `notify()` manda por WhatsApp `fill_invite` (con botones Me sumo / No puedo), `fill_update`,
  `match_confirmed`, `match_proposed`, `booking_cancelled`, `match_expired`, solo a jugadores vinculados con el canal
  prendido, nunca a virtuales y solo dentro de 24 h desde su último mensaje. `POST <WA_PUENTE_URL>/wa/enviar`
  con la misma firma y cuerpo `{ waId, mensajes }`. Sin `WA_PUENTE_URL`/`WA_PUENTE_SECRET` no se manda nada y queda
  `waSalidas` con `status: 'sin_puente'` (también `fuera_de_ventana`, `enviado`, `error`). El aviso de la bandeja
  guarda `whatsapp: <status>`.
- Callables: `whatsappCodigo({ clubId }) → { codigo, link, expiresAt, numero }` (socio del club),
  `whatsappAjustes({ accion: 'prender'|'apagar'|'desvincular' })`, `demoWhatsapp({ clubId, texto?, botonId? })`
  (probador del centro de control; solo demo, dueño o plataforma; vincula "Vos" a un número de prueba que nunca recibe).
- Colecciones (solo servidor): `waLinks/{waId} { uid, clubId, linkedAt, lastInboundAt }`,
  `waLinkCodes/{codigo} { uid, clubId, expiresAt }` (10 min, uno vivo por jugador),
  `waEntradas/{mensajeId}` (idempotencia: mismo mensajeId = misma respuesta sin volver a ejecutar),
  `waSalidas/{auto}` (registro de salida, con los últimos 4 dígitos, nunca el número completo).
  `users/{uid}/whatsapp/estado { waId, ultimos4, enabled, clubId, linkedAt, simulado? }`: lo lee el dueño, lo
  escribe el servidor (cambio respecto de la propuesta: no va en `private/` porque esas reglas validan otros campos).
- `FillInvite.channel?: 'app' | 'whatsapp'` y `AgentAction.detail = 'por WhatsApp'` en `seat_won`/`declined`.

### 2.8b Pedido de partido de un jugador — `pedirPartido()` en `functions/src/agente.ts`
`pedirPartido({ clubId, uid, date, fromMinute, toMinute, channel, nowDate? })` →
`{ status: 'joined', searchId, courtName, date, startMinute, seatsFilled, seatsNeeded, opened, invited, quiet }` o
`{ status: 'busy' | 'no_slot' | 'few_players' | 'not_member', detail? }`. Primero suma al jugador a un turno libre que
ya busca gente de su categoría en la franja; si no, abre uno (primera cancha libre con ≥ 3 compatibles, misma
`openFreeSlot`, `auto` si faltan ≥ 2 h 15) con él adentro (invitación `wave: 0`, `countsForCap: false`, por
`claimSeat`). Decisión `dec_<searchId>` con `trigger: 'player_request'` y `requestedBy { uid, name, channel }`.
`franjasConLugar(clubId, franjas)` filtra las franjas que tienen cancha libre o un turno buscando gente.

### 2.9 Capa conversacional: ver AI_AGENT §8
Implementado solo el intérprete por reglas: `functions/src/conversacion/reglas.ts` (`interpretar({ texto, botonId },
hoy, mañana) → Intencion`, `franjasParaElegir`). Sin llamadas de red. Los adaptadores de modelos (`CONVERSACION_LLM`)
no se construyeron: quedan para cuando Ber decida un proveedor (gasto).

## 3. Contratos de UI (dueño Claude Code)
- Pestaña nueva `control` (Centro de control de la demo): solo si `DEMO_MODE` y el club es demo y el rol es dueño/plataforma.
- Admin → "Decisiones de la IA" (lista + detalle con la explicación) y "Panel en vivo" (indicadores).
- Etiqueta visible "Virtual" en todo jugador `demo-v*`; "Vos" para el jugador de Ber.
- La invitación al iPhone abre `/?tab=matchmaking&clubId=<club>` (link ya usado por `notify.ts`).
