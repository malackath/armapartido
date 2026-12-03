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
  trigger: 'clock' | 'manual' | 'booking_cancelled' | 'player_dropped' | 'scenario';
  slot: { courtId: string; courtName: string; date: string; startMinute: number; endMinute: number };
  window?: { minCategory: number; maxCategory: number; modality: Modality };
  candidates: { uid: string; name: string; category: number; score: number; virtual: boolean;
                parts: Record<string, number>; excludedBecause?: 'avoid' | 'busy' | 'cap' | 'category' | 'gender' | 'quiet' | 'blocked' }[]; // máx. 40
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
interface AgentConfig { enabled: boolean; bands: AutoFillBand[]; maxPerRun: number; minCandidates: number; minLeadMinutes: number; }
```
Sin dato = apagado (producción no cambia). Callable `agenteConfigurar` (admin).

### 2.5 Callables de demo (todas exigen `DEMO_ENV=1` en las funciones **y** `club.isDemo === true` **y** rol plataforma o dueño)
| Callable | Entrada | Efecto |
|---|---|---|
| `demoEscenarioCargar` | clubId, escenario (`base`\|`hora_pico`\|`cancelacion`\|`lluvia`), seed? | borra y recarga el club de demo desde el servidor (Admin SDK) |
| `demoConfigGuardar` | clubId, timeScale (1\|10\|60), virtual {acceptRate, noAnswerRate, delaySeconds[min,max], seed} | guarda `demo/config` |
| `demoEjecutar` | clubId, que: `reloj`\|`agente`\|`armado`\|`turnosLibres` | corre esa automatización ya, para ese club |
| `demoCancelar` | clubId, bookingId? (si falta, elige una) , uid? | un jugador (virtual) se baja por `dropFromMatch` real, o se cancela la reserva |
| `demoLatido` | clubId | procesa las respuestas virtuales vencidas; devuelve cuántas |
| `demoForzarRespuesta` | clubId, inviteId \| matchId+uid, decision | el virtual dado responde ya (para el guion) |
| `agenteRevisar` | clubId | corre el agente (también fuera de demo, rol admin) |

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

### 2.8 Canal WhatsApp (propuesto, requiere OK de Ber): ver docs/WHATSAPP.md §3–§4
`waEntrada` (onRequest, firmado HMAC), `/wa/enviar` en el Worker, colecciones `waLinks`, `waLinkCodes`,
`waEntradas`, `users/{uid}/private/whatsapp`. Canal nuevo `whatsapp` en la matriz de `notify.ts` (apagado salvo
jugador vinculado).

### 2.9 Capa conversacional: ver AI_AGENT §8
`interpretar(texto, contexto) → Intencion` (esquema cerrado) y `redactar(...)`. Variable `CONVERSACION_LLM`
(`apagado` | `gemini` | `claude` | `openai`), `apagado` por defecto.

## 3. Contratos de UI (dueño Claude Code)
- Pestaña nueva `control` (Centro de control de la demo): solo si `DEMO_MODE` y el club es demo y el rol es dueño/plataforma.
- Admin → "Decisiones de la IA" (lista + detalle con la explicación) y "Panel en vivo" (indicadores).
- Etiqueta visible "Virtual" en todo jugador `demo-v*`; "Vos" para el jugador de Ber.
- La invitación al iPhone abre `/?tab=matchmaking&clubId=<club>` (link ya usado por `notify.ts`).
