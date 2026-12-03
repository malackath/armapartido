# El agente de partidos ("la IA")

## 1. Qué es hoy, sin exagerar

El agente es el motor de armado y relleno de canchas que corre en Cloud Functions. **No usa un modelo de lenguaje
ni servicios pagos**: busca combinaciones y las puntúa con reglas explícitas (`src/lib/planificador.ts → PESOS`,
`functions/src/fillRules.ts`). Esto es una decisión (DECISIONS.md D-01): es gratis, rápido, repetible y cada
decisión se puede explicar con números. Ante el cliente se presenta como "la IA de Armá Partido" y lo que hace es
real: lee los datos, decide y escribe reservas.

| Capacidad pedida | Pieza existente | Brecha |
|---|---|---|
| Buscar jugadores compatibles | `rankCandidates` (fillRules), `bestCategoryWindow`, `planDay`/`bestMatch` | ninguna |
| Organizar partidos | `sweepClub` + `commitCandidate` (engine.ts), equipos con `bestTeams` | ninguna |
| Detectar horarios vacíos | `autofill.ts` (9:00 y 14:00, franjas del club) y `previewFreeSlot` (hueco.ts) | no es continuo; tope de 60 min de anticipación |
| Completar partidos incompletos | `fill.ts` (tandas, `claimSeat`, suplentes, invitados) | ninguna |
| Gestionar convocatorias | `fillInvites` + `notify` (bandeja + push) | push sin VAPID en la demo |
| Optimizar ocupación | puntaje con `quickCount` (deja armar más partidos después), recuperados | no hay métrica de efectividad ni registro |
| Explicar la decisión | — | **no existe** |

## 2. Reglas que el agente nunca rompe (ya en el código, no se relajan para la demo)
- Categoría única 1ra–7ma; diferencia máxima del club (`fillMaxGap` 0/1/2) y la que acepta cada jugador (`alertPrefs.maxCategoryGap`).
- Género en partidos mixtos; modalidad masculino/femenino/mixto.
- Nadie en dos lugares a la vez (`busyUidsAt`), en transacción.
- "Prefiero no jugar con" es privado y duro.
- Silencio nocturno 23:00–08:00, mínimo 45 min de anticipación, tope semanal de avisos por jugador.
- El primero que confirma gana (`claimSeat`); el resto recibe "ya se completó".
- Jugadores bloqueados por faltas no reciben avisos.

## 3. Ciclo del agente para la demo (a construir, ver TASK_BOARD)

```
detectar ──► evaluar ──► decidir ──► actuar ──► observar ──► registrar
   │            │           │           │           │            │
 turnos      candidatos   ventana de   abre        respuestas   agentDecisions
 vacíos en   compatibles  categorías,  búsqueda,   reales y     (por qué, con
 la grilla   y su puntaje modalidad,   manda       virtuales,   números)
 (hoy/mañana)             descuento    tandas      reserva
```

1. **Detectar** (`agenteRevisar(clubId, now)`, nuevo, en `functions/src/agente.ts`): generaliza `maybeRunAutoFill`
   sin depender de las 9:00/14:00. Lo llaman: el reloj cada minuto para clubes con `club.agent.enabled`, el botón
   "Ejecutar ahora" del centro de control, y un disparador al cancelarse una reserva (cancha que queda libre).
   Reutiliza `previewFreeSlot`/`bestCategoryWindow`, `courtBusy`, topes y franjas existentes.
2. **Evaluar**: para cada turno vacío arma la lista de candidatos con `rankCandidates` y guarda el desglose del
   puntaje (días sin jugar, categoría, amigos, rechazos a esa hora, etc.).
3. **Decidir**: elige la ventana de categorías y modalidad con más candidatos (`bestCategoryWindow`), descarta turnos
   con < 6 candidatos o fuera de plazo, y aplica el tope por revisión.
4. **Actuar**: `openFreeSlot` con `auto: true` (no retiene la cancha hasta que entra el cuarto) → `runWave`.
5. **Observar**: `claimSeat` y `declineInvite` como siempre (humanos y virtuales por el mismo camino).
6. **Registrar**: un documento por decisión en `clubs/{club}/agentDecisions` (API_CONTRACTS §2.1) con la explicación
   armada con plantillas en español a partir de los números (`src/lib/explicarDecision.ts`, puro y probado).

## 4. Explicación de una decisión (ejemplo del texto que produce la plantilla)

> **Cancha 3, hoy 19:30, estaba libre.** Abrí la búsqueda porque había 14 jugadores de 4ta a 6ta que dijeron que
> pueden a esa hora (mínimo 6). Avisé primero a 6: los que llevan más días sin jugar (Ber 12 días, Paula 9 días…).
> No avisé a 3 por "prefiero no", a 2 porque ya juegan a esa hora y a 1 porque llegó a su tope de avisos.
> Se completó en 4 min 20 s: Ber (humano), Paula y Gonzalo (virtuales) y Hernán (virtual). Cancha reservada
> sin choque (candado `cancha_3_2026-12-10_1170`). Recuperado: $ 2.400.

La plantilla solo usa datos guardados en la decisión: no inventa motivos. Si en el futuro Ber quiere redacción con
un modelo de lenguaje, se suma como capa opcional sobre los mismos datos (D-01, requiere su OK por costo).

## 5. Tiempo en la demo
El código usa la hora real en muchos lugares (`new Date()`, `getTodayISO()`). Mover el reloj de todo el sistema
es invasivo y riesgoso (R-06). Para la demo:
- **Escenarios relativos a la hora real** (como ya hace `demoHoy.ts`): el turno vacío del guion siempre queda
  "dentro de 2 a 3 horas".
- **Comprimir plazos** con `clubs/{club}/demo/config.timeScale` (1, 10, 60): las funciones que calculan plazos
  (`searchTiming`, tandas cada N minutos, plazo de respuesta, `CHOICE_DEADLINE_MINUTES`) dividen sus duraciones por
  `timeScale` **solo si el club es de demo** (`club.isDemo === true` y la función corre con `DEMO_ENV=1`).
- **"Ejecutar ahora"**: corre el reloj del club al instante (`runClock` acepta `nowDate`; se suma filtro por club).
- **"Saltar a…"** (P2): un desplazamiento `offsetMinutes` que solo usan el agente y la pantalla del centro de
  control para mostrar "hora de la demo". No toca la hora del resto de la app.

## 6. Jugadores virtuales (simulados) vs. acciones reales

| Acción | Real o simulada |
|---|---|
| Detectar turno vacío, elegir candidatos, mandar invitaciones, armar equipos | **Real** (motor del servidor) |
| Crear/confirmar la reserva, candado contra duplicados | **Real** (transacción) |
| Bandeja de avisos, push al iPhone, actualización de pantallas | **Real** (Firestore + FCM) |
| Respuesta del jugador de Ber | **Real** (toca en su iPhone) |
| Decisión de aceptar/rechazar de un jugador virtual y su demora | **Simulada**: la toma `functions/src/demo/virtuales.ts` con reglas configurables y semilla fija |
| Ejecución de esa respuesta | **Real**: llama a `claimSeat`/`declineInvite`/`respondToMatch` igual que la app |
| Cancelación "simulada" desde el centro de control | La elección de quién cancela es simulada; la baja usa `dropFromMatch` real |

Cada escritura hecha en nombre de un virtual lleva `actor: { kind: 'virtual', uid }` en `agentDecisions.events`
y en la invitación (`via: 'virtual'`), y la UI del centro de control lo muestra con una etiqueta "Virtual".

### Reglas configurables de los virtuales (`clubs/{club}/demo/config.virtual`)
- `acceptRate` base (0–1) y ajustes: +si lleva muchos días sin jugar, −si la hora está en sus `declineHours`,
  −si la categoría está en el borde de la ventana, 0 si la invitación es fuera de su disponibilidad.
- `delaySeconds: [min, max]` de respuesta (dividido por `timeScale`).
- `noAnswerRate`: parte que no contesta nunca (dispara la siguiente tanda real).
- `seed`: misma semilla = mismo resultado en cada ensayo. Botón "Forzar" para el guion (un virtual dado acepta).
- Cómo se ejecutan: el centro de control abierto en la Mac llama `demoLatido` cada 5 s (respuestas que ya
  vencieron); el reloj de cada minuto hace lo mismo como respaldo. No se agregan servicios (sin Cloud Tasks).

## 7. Límites y cosas que NO hace
- No reserva por su cuenta canchas que el club no habilitó (`club.agent.enabled` + franjas).
- No cobra, no aplica multas sin las reglas del club, no cambia categorías (solo sugiere al club, decisión 4.1).
- No manda WhatsApp ni mails a terceros.
- No usa datos de otros clubes salvo el modo invitados ya aprobado (misma categoría, con permiso del club).

## 8. Capa conversacional opcional (Gemini, Claude u OpenAI) — separada del motor

Pedido de Ber 03/12: dejarla preparada, opcional e independiente del matchmaking. Diseño:

- Módulo `functions/src/conversacion/` con una sola interfaz:
  `interpretar(texto, contexto) → Intencion` donde `Intencion` es un JSON cerrado:
  `{ accion: 'me_sumo' | 'no_puedo' | 'mis_partidos' | 'bajarme' | 'quiero_jugar' | 'ayuda' | 'desconocida', fecha?, franja?, partidoId? }`
  y `redactar(resultado, contexto) → texto` para la respuesta.
- **Intérprete por defecto `reglas`** (botones y palabras clave, gratis, sin red). Es el que usa la demo.
- Adaptadores opcionales `gemini`, `claude`, `openai`, elegidos con la variable `CONVERSACION_LLM`
  (`apagado` por defecto). Claves en Secret Manager (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`), nunca
  en el repo. Usan `fetch` a la API HTTP de cada proveedor: no se agregan librerías.
- **El modelo nunca escribe datos ni decide partidos**: solo devuelve una `Intencion` que se valida contra el
  esquema; si no valida o el proveedor falla, se usa el intérprete por reglas. La acción la ejecutan las mismas
  funciones del servidor (claimSeat, reservaCrear, etc.) con todas sus reglas.
- Lo mismo sirve para WhatsApp (docs/WHATSAPP.md) y, más adelante, para un chat dentro de la app.
- Costo: cero mientras esté `apagado`. Prenderlo es decisión de Ber (D-01 confirmó la demo sin servicio pago).
- Pruebas: CV1–CV5 con el intérprete por reglas; los adaptadores se prueban con respuestas grabadas (sin red).
