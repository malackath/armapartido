# Plan de la demo comercial (FASE 3)

Objetivo: mostrar a un club, en vivo y sin trucos, que Armá Partido detecta una cancha vacía, arma el partido con
jugadores compatibles, convoca al celular, completa el partido, reserva la cancha sin duplicar y lo muestra en el
panel del club, explicando por qué decidió así.

Meta de Ber (03/12): **una demo comercial completamente operativa, no un prototipo visual.**

Principio rector: **el motor, las reservas, los avisos y la sincronización son reales**. Lo único simulado es la
decisión humana de los jugadores ficticios (aceptar, rechazar, demorar o no contestar), y siempre se ve etiquetada
como "Virtual".

## 1. Piezas

| Pieza | Dónde corre | Real / simulado |
|---|---|---|
| App del jugador (Ber) | iPhone, PWA instalada desde Safari ("Agregar a inicio"), iOS 16.4+ | Real, cuenta real de Firebase Auth |
| App del club (Admin + Mostrador + Centro de control) | MacBook, PWA instalada desde Chrome ("Instalar app") o Safari ("Agregar al Dock") | Real |
| Agente | Cloud Functions de `armapartido-demo` | Real |
| Jugadores virtuales (150) | Datos en Firestore + `functions/src/demo/virtuales.ts` | Decisión simulada, ejecución real |
| Sincronización | Firestore `onSnapshot` + FCM (push) | Real |
| Canal WhatsApp (opcional, requiere OK de Ber) | 094 202 607 vía Worker `correo-malackath` → Cloud Function `waEntrada` | Real: mismas funciones y datos que la app (docs/WHATSAPP.md) |

## 2. Entorno DEMO

- **Mismo proyecto Firebase `armapartido-demo`** (no se crea otro: costo y configuración), con un **club nuevo y
  aislado** marcado `isDemo: true`: "Club Rambla Pádel" (ficticio), id `rambla_padel`, slug `rambla` (DECISIONS D-02).
  **Los Jacarandás y Club del Parque quedan intactos** (confirmado por Ber 03/12): nada de lo nuevo escribe en esos
  clubes, su reinicio no cambia, y una prueba automática lo verifica (T-31).
- Las funciones de demo solo responden si las funciones corren con `DEMO_ENV=1` (variable en `functions/.env` de
  `demo-build`, nunca en producción) **y** el club tiene `isDemo: true`. Producción (futuro proyecto propio) nunca
  tendrá `DEMO_ENV`.
- El reloj normal (`armadoReloj`) sigue corriendo para todos los clubes; el club demo además usa `timeScale` y
  "Ejecutar ahora".
- Web: la misma demo.armapartido.com. El club demo se abre con `rambla.armapartido.com` o `?club=rambla`
  (mecanismo de "app del club" que ya existe; el subdominio se suma en Cloudflare con OK de Ber al publicar).
  La Mac del club usa `club-demo.armapartido.com` (opcional) para tener la app del club aparte. Plan completo de
  subdominios, SSL, sesión, CORS y push: `docs/DOMINIOS.md` (pasos P-01 a P-04 para la demo).
- Repetible: `demoEscenarioCargar` borra y recarga el club desde el servidor con semilla fija. Mismo escenario +
  misma semilla = misma situación (salvo la hora, que es relativa a "ahora").

## 3. Club ficticio de 4 canchas
- Cancha 1 y 2 techadas de vidrio, 3 al aire libre de vidrio, 4 al aire libre de muro (como Los Jacarandás).
- Abierto 8:00–24:00, turnos de 90 min, precio base, noche desde 19:00 y fin de semana (valores del club demo actual).
- `fillEnabled: true`, `fillMaxGap: 1`, `agent: { enabled: true, bands: todos los días 8–24, maxPerRun: 4, minCandidates: 6 }`.
- Cuentas: Ber jugador (real), Ber/dueño del club demo (puede ser la cuenta de dueño de la demo actual), encargado.

## 4. Los 150 jugadores (generador puro `src/demo/escenarios/jugadores.ts`, con semilla)

| Atributo | Distribución |
|---|---|
| Categoría | 1ra 4 %, 2da 7 %, 3ra 12 %, 4ta 18 %, 5ta 22 %, 6ta 20 %, 7ma 17 % |
| Género | 62 % masculino, 38 % femenino; modalidad preferida coherente (mixto 25 %) |
| Disponibilidad | perfiles: "oficina" (L–V 19–24), "mañanero" (L–V 7–11), "flexible", "fin de semana", "mediodía" |
| Lado / mano | drive 45 %, revés 40 %, indistinto 15 %; zurdos 10 % |
| Historial | 4 semanas de reservas confirmadas (para días sin jugar, caras repetidas y racha), resultados cargados en parte |
| Amigos / "prefiero no" | 1–4 amigos por jugador; 5 % con un "prefiero no" |
| Avisos | `weeklyInvites` 3/6/todas; `maxCategoryGap` 1 la mayoría |
| Perfil virtual | `acceptRate` individual (0,3–0,9), horas que evita, demora típica, 10 % "no contesta nunca" |
| Fotos | iniciales (sin fotos nuevas: Ber pidió no fotos con IA de parejas; se reutilizan las 21 de Flow para algunos) |

Uids `demo-v001…v150`, nombres uruguayos generados de una lista fija (nombre + apellido), sin datos reales.

## 5. Escenarios (`src/demo/escenarios/`)
| Escenario | Para qué | Estado inicial (relativo a "ahora") |
|---|---|---|
| `base` | Guion principal (criterios 1–10) | Canchas 1–2 ocupadas a la noche; **Cancha 3 vacía dentro de 2–3 h**; un partido de 3/4 en Cancha 4 mañana; reservas de la mañana jugadas |
| `cancelacion` | Mostrar "Falta uno" | Partido confirmado en 2 h; botón "Simular cancelación" |
| `hora_pico` | Ocupación alta, muchas búsquedas en paralelo | 80 % ocupado, 3 turnos vacíos |
| `lluvia` | Canchas al aire libre vacías (P2) | Canchas 3–4 liberadas de golpe |

El jugador de Ber se carga con categoría 5ta (D-03), disponibilidad que incluye el turno vacío del guion y 12 días
sin jugar: el motor lo elige **por sus propios méritos** (no se fuerza su invitación). Si alguna vez no queda en la
1ra tanda, el centro de control muestra por qué (decisión registrada) y "Ejecutar ahora" manda la siguiente tanda.

## 6. Agente IA (detalle en AI_AGENT.md)
Ciclo detectar → evaluar → decidir → actuar → observar → registrar, con `agenteRevisar`, `openFreeSlot` (`auto`),
tandas, `claimSeat` y `agentDecisions`. Se dispara solo (reloj cada minuto y al cancelarse una reserva) o desde el
centro de control.

## 7. Notificaciones y confirmaciones
- Bandeja en la app (Firestore, inmediata) + push FCM al iPhone (requiere VAPID en el build de la demo y que Ber
  acepte avisos en la PWA instalada; T-11). Virtuales no reciben push (`isFakePlayer`).
- La invitación abre "Armar partido" con el botón "Me sumo". Al tocarlo, `faltaUnoMeSumo` → `claimSeat` (real).
- Cuando entra el cuarto: reserva `confirmed` + candado, aviso "Partido confirmado" a los 4 humanos, Mostrador y
  Panel en vivo se actualizan solos.

## 7b. Canal WhatsApp (pedido de Ber 03/12; se construye solo con su OK, ver WHATSAPP.md)
- El jugador puede hacer lo mismo por la app o por WhatsApp: recibir la invitación, "Me sumo" / "No puedo",
  ver sus partidos, bajarse, pedir jugar hoy. Ambos canales llaman a las mismas funciones del servidor: no hay estado
  duplicado. Si se suma por WhatsApp, la app y la Mac lo muestran al instante, y al revés.
- Número 094 202 607, compartido con demos de otros proyectos: se agrega Armá Partido al menú existente sin romper
  las otras. Ber escribe "hola" antes de la demo para abrir la ventana de 24 h (sin costo de plantillas).
- Interpretación con botones y palabras (gratis). Capa con Gemini/Claude/OpenAI preparada y apagada (AI_AGENT §8).
- Criterios 4 y 5 se pueden cumplir por cualquiera de los dos canales; la demo muestra los dos.

## 8. Centro de control (pestaña `control`, solo dueño/plataforma en club demo)

```
┌ Centro de control · Club Rambla Pádel (DEMO) ───────────── hora real 19:02 · velocidad x10 ┐
│ Escenario [base ▾] [Reiniciar]   Semilla 42   Velocidad (x1)(x10)(x60)                       │
│ Agente: ● encendido  [Ejecutar ahora]  [Correr reloj]  [Armar partidos]                       │
│ Virtuales: aceptan 65 %  no contestan 10 %  demora 10–60 s  [Guardar]                         │
│ Simular: [Cancelación al azar] [Bajar a un jugador…]                                          │
├ En vivo ───────────────────────────────────────────────────────────────────────────────────┤
│ 19:01:12  Agente  Cancha 3 19:30 libre → busca 4ta–6ta (14 candidatos)                       │
│ 19:01:13  Agente  Avisó a 6 (1ra tanda)                                                       │
│ 19:01:40  Vos     Ber se sumó (1/4)                                                           │
│ 19:01:52  Virtual Paula Martínez se sumó (2/4)   · Virtual Gonzalo rechazó                    │
│ 19:02:30  Sistema Cancha 3 reservada · candado OK · +$2.400 recuperado                        │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```
(Wireframe; antes de construir la pantalla se muestra a Ber una vista previa, regla de Ber.)

## 9. Indicadores (Panel en vivo en Admin)
Ocupación hoy y semana, ingresos recuperados hoy y en el mes (solo recuperados contados, misma regla que el informe
del mes), partidos generados hoy, efectividad (invitaciones ganadas / enviadas, búsquedas llenas / cerradas,
mediana de minutos para llenar), decisiones del agente hoy. Contrato `LiveKpis` (API_CONTRACTS §2.6).

## 10. Criterios de aceptación (FASE 5) y cómo se prueban

| # | Criterio | Cómo se cumple | Prueba automática | Prueba en vivo |
|---|---|---|---|---|
| 1 | El admin ve una cancha vacía desde la compu | Escenario `base` deja Cancha 3 vacía; Mostrador/grilla en la PWA de la Mac | `verify-demo-ia.cjs` paso 1 (Playwright) | Ber la ve en la Mac |
| 2 | El agente detecta la oportunidad | `agenteRevisar` en el reloj (≤ 1 min) o al cargar el escenario; crea `agentDecisions` kind `free_slot` | emulador `agente.emulator.mjs` AG1 | aparece en "En vivo" |
| 3 | Selecciona jugadores compatibles | `rankCandidates` + ventana; decisión guarda candidatos, puntajes y excluidos | AG2: nadie fuera de categoría/género/“prefiero no”/ocupado | detalle de la decisión |
| 4 | Ber recibe invitación en el iPhone | `fillInvites` + `notify` (bandeja + push) | AG3 (invitación creada para la cuenta de Ber) | push llega al iPhone |
| 5 | Acepta desde el celular | "Me sumo" → `faltaUnoMeSumo` → `claimSeat` | AG4 | toque real |
| 6 | Los virtuales responden | `demoLatido` ejecuta respuestas programadas por `claimSeat`/`declineInvite` | DV1–DV4 (semilla fija → mismo resultado) | se ven con etiqueta Virtual |
| 7 | El partido se completa solo | al 4/4, `claimSeat` crea/confirma la reserva y cierra la búsqueda | AG5 | estado "Completo" |
| 8 | Cancha reservada sin duplicaciones ni choques de disponibilidad | **Prioridad 1 (Ber 03/12)**: `slotLocks` en transacción en todos los caminos + `busyUidsAt` (nadie en dos partidos a la vez) también en reservas directas y del mostrador | RC1–RC6: reservas simultáneas por app, mostrador, agente y WhatsApp → una sola; un jugador no queda en dos turnos que se pisan | intentar reservar la misma cancha desde el Mostrador → "Ese turno se acaba de ocupar" |
| 9 | Dashboard se actualiza en tiempo real | `kpis/live` actualizado por el servidor + `onSnapshot` | KP1–KP4 (cálculo puro) | números cambian sin recargar |
| 10 | Registra y explica la decisión | `agentDecisions.explanation` + vista "Decisiones de la IA" | EX1–EX3 (texto solo con datos guardados) | Ber abre la decisión y la lee |

La demo está "lista" cuando los 10 pasan dos veces seguidas en vivo con el escenario `base` recién cargado, y las
pruebas automáticas (`npm test` + nuevas) pasan.

## 11. Etapas (orden y dueños en TASK_BOARD.md)
1. **Cimientos, primero la protección contra duplicados** (paralelo): T-03/T-03b (candado y choques), T-01, T-02, T-04, T-00.
2. **Motor de demo** (Codex): escenarios + 150 jugadores, `agentDecisions`, `agenteRevisar`, virtuales, `kpis/live`, callables de demo.
3. **Pantallas** (Claude Code, con vista previa para Ber): centro de control, decisiones, panel en vivo, etiquetas, PWA del club.
4. **iPhone**: VAPID, instalación, prueba de push (Ber con su iPhone, guiado; docs/PUSH_IPHONE.md).
4b. **WhatsApp** (si Ber da el OK de D-06): puente con el Worker, vinculación, botones, capa conversacional apagada.
5. **Ensayo**: guion DEMO_SCRIPT dos veces; arreglos.
6. **Publicación** en demo.armapartido.com con orden escrita de Ber.

## 12. Costo
Sin servicios nuevos. Lecturas/escrituras extra de Firestore y ejecuciones de funciones dentro del plan Blaze ya
activo; estimado muy por debajo de la alerta de US$5/mes para ensayos y demos (150 jugadores ≈ 1.500 documentos por
reinicio, del orden de centavos). El latido cada 5 s solo corre con el centro de control abierto.

## 13. Riesgos de la demo en vivo
- Wi-Fi del club: llevar datos móviles en el iPhone y la Mac.
- iOS: el push solo llega con la PWA instalada y permiso dado; ensayar el día antes.
- Hora: los escenarios son relativos a "ahora"; si la demo es antes de las 8:30 se corre como si fueran las 9:15 (regla ya existente de `demoHoy`).
- Silencio nocturno 23–8: no manda avisos; no programar la demo en ese horario (o el escenario corre en "hora de la demo" P2).
