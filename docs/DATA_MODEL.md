# Modelo de datos (Firestore)

Fuente de verdad de los tipos: `src/types/padel.ts`, `src/types/caja.ts`, `src/types/clientes.ts` (contrato
compartido, ver AGENTS.md §4). Fechas de agenda como texto `YYYY-MM-DD` y minutos desde las 00:00
(`startMinute`, `endMinute`; turnos de 90 min); instantes como ISO (`expiresAt`, `nextWaveAt`) o `serverTimestamp`
(`createdAt`, `updatedAt`). Zona horaria: America/Montevideo. Ids: `makeId(prefijo)` = `prefijo_<ms>_<5 letras>`.

## 1. Mapa

```
users/{uid}                         UserProfile (categoría, género, disponibilidad, avoidUids privado, declineHours [servidor])
  private/{doc}                     mail, teléfono
  friends/{friendUid}               UserFriend
  fcmTokens/{tokenId}               UserFcmToken (push)
  matchResults/{id}                 resultados viejos del prototipo
admins/{uid}                        plataforma
demo/meta                           uids de las cuentas de demo
clubs/{clubId}                      Club (precios, horario, reglas, fillEnabled, fillMaxGap, autoFill, guests, joinPolicy, marca, plan)
  courts/{courtId}                  Court
  memberships/{uid}                 ClubMembership (rol, categoría del club, disponibilidad, faltas, bloqueado)
  joinRequests/{uid}                pedidos para sumarse (servidor)
  bookings/{bookingId}              Booking  ← la cancha ocupada
  matchRequests/{id}                MatchRequest (quiero jugar)
  proposedMatches/{id}              ProposedMatch (4 lugares, equipos sugeridos)
  fixedPairs/{id}                   FixedPair (servidor)
  fillSearches/{id}                 FillSearch (falta uno / turno libre; servidor)
  fillInvites/{searchId_uid}        FillInvite (servidor)
  standbys/{id}                     suplentes de guardia (servidor)
  recoveries/{id}                   turnos/lugares recuperados (servidor)
  autoFillRuns/{fecha_09|14}        informe de cada revisión automática (servidor)
  notifications/{id}                bandeja del jugador
  waitlist/{id}                     lista de espera de una cancha
  tournaments/{id}                  Tournament (parejas y partidos embebidos)
  payments/{id}                     PaymentRecord
  gameResults/{bookingId}           resultados nuevos (servidor)
  categorySuggestions/{uid}         sugerencias de categoría (servidor)
  guestPasses/{id}                  pases de invitado (servidor)
  products, consumptions, cashDays/{fecha}, fixedBookings, monthlyReports/{mes}, migrations
  clients/{id}, packTypes, clientPacks, sales, exportLogs
  walletApple/…                     registro de pases (servidor)
```

## 2. Relaciones clave

- `Booking.playerUids[]` → `users/{uid}`; `Booking.courtId` → `courts`; `Booking.clientId` → `clients`.
- `ProposedMatch.bookingId` → `Booking` (status `held` mientras se confirma; `confirmed` con 4 aceptados).
- `ProposedMatch.slots[].requestId` → `MatchRequest` (pasa a `proposed` / `confirmed`).
- `FillSearch.matchId` → `ProposedMatch` (o vacío en turno libre automático), `bookingId` → `Booking`.
- `FillInvite.id = ${searchId}_${uid}`; `searchId` → `FillSearch`.
- `Recovery.bookingId`, `searchId`, `alertId` → la reserva recuperada y su búsqueda.
- `FixedPair` mantiene `MatchRequest` semanales con `fixedPairId` + `windowKey`.
- `ClubClient` con id `u_<uid>` para jugadores con app; `clientPacks.uid` para que el jugador lea sus cuponeras.

## 3. Estados

| Entidad | Estados |
|---|---|
| Booking.status | `held` (retenida por el armado, vence en `holdExpiresAt`) → `confirmed` → (`cancelled` \| `no_show`) |
| Booking.type | `direct` (jugador), `counter` (mostrador), `matched` (armado/turno libre), `tournament` |
| MatchRequest.status | `waiting` → `proposed` → `confirmed`; o `expired` / `cancelled` |
| ProposedMatch.status | `pending` → `confirmed` \| `cancelled`; slot: `pending` → `accepted` \| `declined` |
| FillSearch.status | `searching` → `filled` \| `unfilled` (con `choice`) \| `cancelled`; `endReason` en automáticos |
| FillInvite.status | `sent` → `won` \| `late` \| `declined` \| `expired` |
| Recovery.status | `pending` → `counted` \| `voided` |

## 4. Agregados para la demo (contrato en API_CONTRACTS §2)

| Ruta | Tipo nuevo | Quién escribe | Para qué |
|---|---|---|---|
| `clubs/{club}.isDemo` | `boolean` en `Club` | servidor (semilla) | habilita todo lo de demo en ese club y nada más |
| `clubs/{club}.agent` | `AgentConfig` | admin por callable | encender el agente continuo, franjas, tope por revisión |
| `clubs/{club}/agentDecisions/{id}` | `AgentDecision` | solo servidor | registro y explicación de cada decisión (criterio 10) |
| `clubs/{club}/slotLocks/{courtId}_{date}_{startMinute}` | `SlotLock` (**implementado T-03**) | solo servidor, en transacción | una cancha-hora = un documento: imposible duplicar (criterio 8) |
| `clubs/{club}/demo/config` | `DemoConfig` | plataforma/dueño por callable | escenario, `timeScale`, reglas de virtuales, semilla |
| `clubs/{club}/demo/virtual_{uid}` o campo `virtual` en la membresía | `VirtualProfile` | servidor (semilla) | probabilidad de aceptar, horas que evita, demora |
| `clubs/{club}/demo/pending_{inviteId}` | `VirtualPendingAnswer` | servidor | respuesta programada de un virtual (cuándo y qué) |
| `clubs/{club}/kpis/live` | `LiveKpis` | servidor | indicadores del panel (una lectura en vez de cientos) |

Uids de virtuales: `demo-v001` … `demo-v150` (`isFakePlayer` ya los reconoce: no reciben push ni crean fichas).
El jugador de Ber es una **cuenta real** de Auth (no empieza con `demo-`), así recibe push de verdad.

`slotLocks` cubre todos los inicios de la grilla que se pisan con la reserva. Al confirmar cambia de `held` a
`confirmed`; al cancelar se borra dentro de la misma transacción. Una reserva histórica sin candado sigue bloqueando
por la consulta transaccional de `bookings`, para que la migración sea compatible.

## 5. Índices
`firestore.indexes.json` tiene el índice de grupo de colecciones `fillInvites.uid`. Los nuevos que harán falta:
`agentDecisions` por `createdAt desc`; `slotLocks` no necesita (acceso por id).
