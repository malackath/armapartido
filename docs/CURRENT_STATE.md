# Estado real del proyecto (03/12/2026, revisado contra el código)

Base revisada: `demo/integracion` @ `8718892` (03/12/2026). La auditoría anterior de este archivo era sobre
`claude/project-thread-d9thop` @ `45ac840` y quedó vieja: desde entonces se unieron los mails (4a3ata), T-03, T-03b,
el club Rambla, el agente, los jugadores virtuales, los indicadores, el centro de control y WhatsApp del lado de
Armá Partido. Fuentes de cada afirmación: la tabla de la sección 7 y `docs/HANDOFF.md` (entrada de esta revisión).

## Cómo leer los estados

Cada cosa lleva **un** estado. Que exista código no alcanza para decir que algo "funciona".

| Estado | Qué quiere decir |
|---|---|
| **Publicado** | Está en internet en `armapartido-demo` (Firebase) o en Cloudflare Pages, con evidencia escrita de la publicación |
| **Integrado y probado en emuladores** | Está en `demo/integracion` y lo cubre una prueba automática que pasa contra los emuladores de Firebase. No está en internet |
| **Integrado, sin prueba automática** | Está en `demo/integracion`; solo compila o se miró a mano en el navegador |
| **En PR sin unir** | Está en una rama con PR abierto; no está en `demo/integracion` |
| **Simulado** | Hace como que pasa algo que en realidad no pasa (o lo decide una regla en vez de una persona) |
| **Pendiente** | No hay código |

## 1. Qué está publicado hoy (y qué no)

| Pieza | Qué hay en internet | Fuente |
|---|---|---|
| App web (Cloudflare Pages `armapartido-demo`: demo, rambla, club-demo, losjacarandas, padelclub) | **La versión vieja `45ac840` (20/11)**. Ningún cambio de `demo/integracion` está publicado en la app. `rambla` y `club-demo` abren esa app vieja (sin el club Rambla) | HANDOFF 03/12 07:15 (PR #8) y 02:00 |
| Funciones de Firebase `armapartido-demo` | **Publicación parcial, 03/12 de 06:15 a 06:22 UY**, frenada por Ber a mitad de camino. Se crearon `agenteRevisar`, `demoAvisoPrueba`, `demoCancelar`, `demoConfigGuardar`, `demoEjecutar`, `demoEscenarioCargar`, `demoForzarRespuesta`, `demoLatido`, `demoWhatsapp` y aparece `whatsappCodigo`; las existentes se actualizaron a `demo/integracion` `8718892`, con `DEMO_ENV=1`. `waEntrada` no se publicó (no se exporta sin `WHATSAPP=1`). Ber decidió (06:28) dejarlas así | HANDOFF 03/12 07:15 (rama `claude/T-14-instalaciones`, PR #8) |
| Reglas e índices de Firestore de la demo | **Las viejas y abiertas** (`allow read, write: if request.auth != null`, archivo en la Mac). Las reglas nuevas del repo (`agentDecisions`, `kpis`, `slotLocks`, reserva directa solo por el servidor) **no** están publicadas | HANDOFF 07:15 ("no hay evidencia de que se subieran"); memoria del proyecto `reglas-demo-rambla` |
| Club Rambla Pádel (`rambla_padel`) en Firestore | **No cargado** (no se corrió `demoEscenarioCargar` en la demo) | HANDOFF 07:15 |
| Mails (`mailConfirmarCuenta`, `mailPrueba`) | Publicados desde el 17/11 (rama 4a3ata, hoy dentro de `demo/integracion`) | HANDOFF 01:55; memoria `mails-resend` |
| Push al celular | **No**: la demo no tiene la clave VAPID (T-11 pendiente) | TASK_BOARD T-11 |
| WhatsApp 094 | Lo único publicado es el cambio del Worker de **otro proyecto** (`correo-malackath`, D-07: se sacó la demo simulada "canchas" del menú). El puente Worker → Armá Partido (T-30) no existe | HANDOFF 01:40; TASK_BOARD T-30 |

Consecuencia práctica: en internet conviven la app vieja (que todavía escribe las reservas directas y las
cancelaciones desde el celular, sin candado) con funciones nuevas que sí usan candado. Las funciones nuevas ven las
reservas viejas (comparan con las reservas vivas de la misma cancha), pero una reserva escrita por la app vieja no pasa
por la transacción, así que en la demo publicada el "sin duplicaciones" **no** está garantizado.

## 2. Compilación y pruebas (corridas en esta revisión, sobre `8718892`, en la nube)

| Comando | Resultado |
|---|---|
| `npm run lint` (tsc de la app) | OK, salida 0 |
| `cd functions && npx tsc --noEmit` | OK, salida 0 |
| `npx vite build` | OK. Un solo `index-*.js` de 1,76 MB (520 KB gzip), aviso de chunk > 500 KB. PWA: 38 entradas precacheadas (2,68 MB) |
| `cd functions && npm test` (emuladores auth + firestore + functions, `SIN_DISPARADORES=1`) | **Salida 0: 150 renglones OK, 0 FALLA**. Incluye reservas RC1–RC6, agente y demo 11/11, WhatsApp 15/15 |
| `npx tsx scripts/test-demo-agente.ts` | 41 OK, 0 fallas |
| `npx tsx scripts/test-conversacion.ts` | 12/12 OK |
| `test-planificador`, `test-simulador`, `test-resultados`, `test-parejas-demo` | OK |
| `test-pareja-fija` 16/16 · `test-sumarse` 13/13 · `test-clientes` 30/30 | OK |
| `npx tsx scripts/test-caja.ts <carpeta>` | **7 OK y 1 FALLA** ("el anulado no cuenta"): la prueba busca `demo_rec_7` y el recuperado anulado es `demo_rec_9`. El arreglo está en el PR #6 (Codex, T-00), **sin unir** (ver §8) |
| Pruebas de navegador `scripts/verify-*.cjs` | No corridas en esta revisión. `verify-reservas.cjs` (T-03b) y `verify-demo-ia.cjs` (10 escenarios) existen; según HANDOFF 05:00, `verify-demo-ia.cjs` está escrito pero **todavía no tiene una corrida completa registrada** |
| CI | **No hay** (no existe `.github/`). `npm run check` está en el PR #9, sin unir |

## 3. Ramas y PR que tocan este estado

- `demo/integracion` es la rama de integración (contiene `d9thop`, `a0m9wx`, `4a3ata`, T-03 de Codex y el trabajo de
  Claude Code del 03/12). `main` sigue atrasada (15/11).
- PR abiertos hacia `demo/integracion`, **sin unir**: #5 (Codex, separar Consulta), #6 (T-00, `test-caja`),
  #8 (T-14/T-33: las dos instalaciones y la membresía propia), #9 (T-04, `npm run check`), #10 (esta revisión),
  #11 (T-15, reglas de la demo), #12 (sincronización), #13 (accesos y plataforma). Orden y resultado combinado: §8.
- Fuera de la integración siguen `usjiit` (video de Torneos, descartado) y `jhk7er` (sitio web por club).

## 4. Funcionalidades

### Reservas (T-03 y T-03b)
| Camino | Estado | Detalle verificado en el código |
|---|---|---|
| Candado por turno `slotLocks` y `reservarConCandadoEnTx` | **Integrado y probado en emuladores** (RC1–RC6, incluida la carrera de 50 intentos) | `functions/src/reservas.ts`. Dentro de la transacción mira los candados, las reservas vivas de la misma cancha (también las viejas sin candado) y que ningún jugador quede en dos lugares (`busyUidsAt`). Lo usan armado (`engine.ts`), Falta uno y turnos libres (`fill.ts`), Llenar con la app (`hueco.ts`) e importación de turnos fijos (`importar.ts`) |
| Reserva directa del jugador y del Mostrador | **Integrado**; servidor probado en emuladores (RC1, RC4); pantalla probada solo con `verify-reservas.cjs` contra emuladores (6/6 según TASK_BOARD; no re-corrido hoy). **No publicado en la app** | `createDirectBooking` y `createCounterBooking` llaman a `reservaCrear`; `cancelBooking` llama a `reservaCancelar` (libera el candado, devuelve la seña y avisa a la lista de espera desde el servidor) |
| Reglas del repo | Integrado, no publicado | `firestore.rules`: el jugador ya no puede crear reservas `direct`; `slotLocks` cerrado a la app |
| Caminos que **todavía** escriben reservas desde el cliente, sin candado | Integrado (sin cambio) | Turnos fijos (`createFixedBooking` en `cajaService.ts`), cuadro de torneos (`closeRegistrationAndDraw`), datos de ejemplo del prototipo. Las reglas del repo dejan a encargados y admin crear reservas directo y a miembros cambiar `status` de las suyas |

### Agente "IA" (T-07, T-08, T-13)
| Pieza | Estado | Detalle |
|---|---|---|
| Motor | **Integrado y probado en emuladores** (AG1–AG11, WA9b, WA10; puras 41/41) | `functions/src/agente.ts`. Es un **motor de reglas determinista, sin modelo de lenguaje** (D-01). La "capa LLM" (`CONVERSACION_LLM`) solo está mencionada en un comentario de `conversacion/reglas.ts`; no hay código |
| Cuándo corre | Integrado | Al cargar un escenario, con el botón (`agenteRevisar`) y en el reloj **cada 5 minutos** solo en clubes con `agent.enabled` (`clock.ts`). Con el centro de control abierto, el latido (`demoLatido`, cada 5 s) procesa virtuales, decisiones e indicadores, pero no vuelve a correr el agente |
| Registro y explicación de decisiones | Integrado y probado en emuladores (AG6) | `clubs/{club}/agentDecisions` (solo servidor; lectura staff/plataforma en las reglas del repo); texto en `src/lib/explicarDecision.ts`; pantalla Admin → "Decisiones de la IA" |
| En internet | Las funciones están publicadas (06:15–06:22) pero **ningún club publicado tiene el agente encendido** (Rambla no está cargado), así que no corre | §1 |

### Club Rambla Pádel y jugadores virtuales (T-05, T-06, T-09)
| Pieza | Estado | Detalle |
|---|---|---|
| Club Rambla (`rambla_padel`, 4 canchas) y 4 escenarios (`base`, `hora_pico`, `cancelacion`, `lluvia`) | **Integrado y probado en emuladores** (AG1, AG9, AG10) | `src/demo/escenarios/rambla.ts`, `functions/src/demo.ts` (`loadScenario`). La carga escribe también los `slotLocks` y no toca Los Jacarandás ni Club del Parque (AG9, WA13). **No cargado en la demo publicada** |
| 150 jugadores virtuales `demo-v001…v150` | Integrado y probado (puras + AG1) | `src/demo/escenarios/jugadores.ts`, generados con semilla |
| Respuesta de los virtuales | **Simulado** (a propósito y etiquetado "Virtual") | `virtualAnswer`: 65 % aceptan, 10 % no contestan, demora 15–60 s, dejan el último lugar 3 min. Actúan por los caminos reales (`claimSeat`/`declineInvite`). Solo con `DEMO_ENV=1` y club `isDemo` (AG11) |
| Velocidad x10/x60 (T-12/T-26) | **Pendiente** | La demo corre en tiempo real |

### Indicadores (T-10)
| Pieza | Estado | Detalle |
|---|---|---|
| `clubs/{club}/kpis/live` | **Integrado y probado** (KP1–4 puras, AG7 emuladores) | `updateLiveKpis` + `computeLiveKpis`: ocupación del día y de la semana, recuperado (hoy, mes, pendiente de hoy), partidos generados, avisos mandados/ganados/rechazados/sin respuesta, efectividad, mediana de llenado, decisiones del día. Se recalcula cuando el agente abre algo o cambia una decisión, cada 30 min en el reloj, y desde el latido |
| Pantallas | Integrado, sin prueba automática (navegador a mano) | Admin → "Panel en vivo" y el centro de control |
| Números e informe del mes (clubes comunes) | Integrado (sin cambio) | Cálculo en `caja.ts`/`clientes.ts`; foto del día 1 y mail del informe no existen en el servidor |

### Centro de control (T-17) y WhatsApp (T-28, T-29, T-32)
| Pieza | Estado | Detalle |
|---|---|---|
| Centro de control | Integrado, sin prueba automática de pantalla (capturas a mano; `verify-demo-ia.cjs` sin corrida completa registrada) | `src/components/demo/CentroDeControl.tsx`: escenario y reinicio, agente, virtuales, forzar respuesta, simular cancelación, aviso de prueba, probador de WhatsApp, indicadores, registro en vivo |
| WhatsApp del lado de Armá Partido | **Integrado y probado en emuladores** (WA1–WA13, WA9b, WA11b; conversación 12/12) | `functions/src/whatsapp.ts`, `conversacion/reglas.ts`: vincular con código, Me sumo / No puedo, Quiero jugar, Mis partidos, Bajarme |
| WhatsApp real de punta a punta | **Pendiente** | Falta el puente en el Worker de otro proyecto (T-30) y el secreto `WA_PUENTE_SECRET`; sin eso los avisos quedan `sin_puente` (no se simula el envío, WA12) |

### Las dos instalaciones (T-14/T-33)
| Pieza | Estado | Detalle |
|---|---|---|
| Alias `club-demo` → club Rambla | Integrado | `ALIASES` en `src/lib/appDelClub.ts` e `index.html` |
| App del jugador "Rambla · Armá Partido" y app de la compu "Armá Partido Club" (`/?tab=staff`), manifiestos e íconos propios | **En PR #8 sin unir** | `public/clubes/rambla/` y `public/clubes/clubdemo/` **no existen** en `demo/integracion`. Según HANDOFF 07:15, `verify-instalaciones.cjs` dio 23/23 contra emuladores, simulando el iPhone con una ventana de 390 px: **no se probó instalar en un iPhone ni en una Mac reales** |
| Membresía propia atada a club y cuenta (no mostrar gestión sin rol confirmado) | En PR #8 sin unir | commit `6bc74e7` |

### Jugador, club y plataforma (lo que ya existía, revisado solo donde cambió)
| Función | Estado |
|---|---|
| Registro, perfil, sumarse, armar partido, Falta uno, suplente, pareja fija, resultados, invitados, amigos, cuponera con QR, bandeja de avisos | Integrado y probado en emuladores (`npm test`); publicado en la versión vieja de la app |
| Torneos | Integrado; inscripción y cuadro en el cliente, reservas del cuadro sin candado |
| Mails con Resend | Integrado (ya no es solo de 4a3ata) y publicado (`mailConfirmarCuenta`, `mailPrueba`). `notify.ts` manda mail en los avisos que lo llevan (`CHANNELS`), solo a mails verificados y, en la demo, solo a `MAIL_SOLO_A` |
| Push | Código integrado; **sin VAPID en la demo**, no llega ningún push (T-11) |
| Google/Apple Wallet | Integrado y **apagado** (faltan cuentas) |
| Mercado Pago del jugador y cobro de la cuota al club | **Simulado** (`MercadoPagoModal.tsx` "Simulado"; `processClubSubscriptionCharge` marca "active") |
| Instalar como PWA | Integrado y publicado (manifiesto general + manifiesto por club en `public/clubes/<slug>/`) |

## 5. Datos de demo
- Los Jacarandás (`src/demo/*`, 39 jugadores: 6 cuentas + 33 ficticios) y Club del Parque (5) siguen como antes:
  mundo rearmado alrededor de la hora actual; desde T-15b (04/12, sin publicar) lo rearma el servidor
  (`demoReiniciarMuestra`, `functions/src/muestra.ts`) y no el celular.
- Club Rambla: lo carga el servidor (`demoEscenarioCargar`), con 150 virtuales `demo-v*`.
- Jugadores ficticios (`demo-*`, `demo_*`) no reciben push (`isFakePlayer` en `functions/src/admin.ts`).

## 6. Riesgos y deuda técnica (revisados contra el código)
| Id | Riesgo | Estado hoy |
|---|---|---|
| R-01 | Reglas de la demo abiertas y clave de las cuentas demo en el bundle | **Abierto**. Propuesta T-15 en rama `claude/project-thread-h1t59i`, sin publicar |
| R-02 | El cliente escribía las reservas directo | **Resuelto en `demo/integracion`** (T-03b), **no en internet** (app vieja). Quedan sin candado turnos fijos y torneos |
| R-03 | Sin push en la demo (falta VAPID) | Abierto (T-11) |
| R-04 | Código de mails publicado pero fuera de la rama completa | **Resuelto**: 4a3ata está en `demo/integracion` |
| R-05 | `huecoSimular` no exige modo demo | **Abierto**. El código (`index.ts` → `simulateAnswers` en `hueco.ts`) solo pide `requireStaff`; no llama a `requireDemoClub`. TASK_BOARD marca T-02 como hecha, pero esa parte no está |
| R-05b | Cualquier miembro puede responder o bajar por un jugador ficticio | **Abierto**. `canActFor` y `armadoResponder` (`index.ts`) siguen aceptando `isFakePlayer(target)` para cualquier miembro. La otra mitad de T-02 (funciones `demo*` solo con `DEMO_ENV=1` y club demo) sí está (AG11) |
| R-06 | `new Date()` disperso | Abierto (T-12 no hecha) |
| R-07 | Bundle de 1,76 MB | Abierto (T-20) |
| R-08 | Sin CI | Abierto; `npm run check` en PR #9 sin unir (§8) |
| R-09 | Sobras del prototipo (`server.ts`, `express`, `@google/genai`, `firebase-applet-config.json`) | Abierto, siguen en el repo |
| R-11 | Caja, torneos, turnos fijos y anotarse en lista de espera desde el cliente | Abierto (cancelar y avisar a la lista de espera ya van por el servidor) |
| R-12 | El reloj recorre todos los clubes cada minuto | Abierto; el agente solo corre cada 5 min y solo en clubes con agente |
| R-13 | `test-caja.ts` falla por un id viejo | Abierto en `demo/integracion`; arreglo en PR #6 (§8) |
| R-14 | **Nuevo**: app vieja publicada con funciones nuevas publicadas | Las reservas de la app vieja no pasan por el candado (ver §1). Se resuelve publicando la app con orden de Ber (T-25) |

## 8. Resultado combinado de los PR (preparado 03/12 a la tarde, sin unir)

Los PR quedaron encadenados por merges (sin rebase ni force-push), en el orden en que conviene unirlos:
#6 → #9 → #8 → #13 → #12 → #11 → #5 → #10. La rama de este PR (`claude/docs-estado-arquitectura`) contiene todo el
conjunto. **Nada de esto está en `demo/integracion` ni publicado**: lo de arriba (§1 a §7) sigue describiendo la base.

| Tema | Con el conjunto | Prueba (nube de Claude, emuladores `demo-armapartido`) |
|---|---|---|
| `test-caja.ts` (R-13) | Arreglada (#6) y de nuevo dentro de `npm run check` (#9) | `npm run check` → todo OK, 12 pruebas puras |
| CI (R-08) | `npm run check` y plantilla de PR (#9); sigue sin CI en GitHub | idem |
| Dos instalaciones y membresía propia (#8) | Manifiestos `rambla` y `clubdemo`; gestión solo con rol confirmado, atada a club y cuenta | `verify-instalaciones.cjs` 23/23 (ventana de 390 px: **no** es un iPhone ni una Mac reales) |
| Carga del escenario Rambla (#8) | La segunda pasada de borrado borra solo lo que no es del mundo nuevo y se creó antes de terminar de escribirlo | AG12 en `agente.emulator.mjs` |
| Plataforma (#13, R-15 abajo) | Servidor y app con la misma regla: `admins/{uid}`, mail de plataforma confirmado, o Equipo con el uid de `demo/meta` | reglas 44/44, servidor 43/43, pantallas 27/27, `test-plataforma` 12/12 |
| Sincronización jugador ↔ Mostrador (#12) | Se usa la membresía propia de #8 | `verify-sync-rambla.cjs` 37/37 |
| Reglas de la demo (#11, R-01) | Propuesta con `admins` y `demo/meta` cerrados; **sin publicar** | `demo-rambla.sh` 66/66 |
| Separación de proyectos (#5) | `PROJECT_SCOPE.md`: Consulta queda fuera de este repo; dos instalaciones de Armá Partido (D-11) | solo documentación |
| Suite del servidor | — | `cd functions && npm test` → salida 0, 151 OK, 0 FALLA |
| Ensayo completo | — | `verify-demo-ia.cjs` dos veces seguidas, escenario recargado entre corridas: 10/10 y 10/10; 805 reservas vivas, 0 choques |

**R-15 (nuevo).** `esPlataforma` confía en `admins/{uid}` y `demo/meta`. Con las reglas abiertas publicadas en
`armapartido-demo`, cualquier cuenta con sesión puede escribir los dos y darse el rol de plataforma (reproducido en
emulador: `riesgo-reglas-abiertas.rules-test.mjs`, 2 de 2). El PR #13 solo no lo resuelve: hace falta publicar las
reglas del PR #11 (después de T-15b) y las funciones del PR #13, todo con orden de Ber. **Abierto en lo publicado.**

## 7. Fuentes comprobadas en esta revisión
| Afirmación | Dónde se comprobó |
|---|---|
| Reserva directa, del Mostrador y cancelación por el servidor | `src/services/firestoreService.ts` (`createDirectBooking`, `createCounterBooking`, `cancelBooking`) |
| Candado y qué caminos lo usan | `functions/src/reservas.ts`; usos en `engine.ts`, `fill.ts`, `hueco.ts`, `importar.ts`, `index.ts` |
| Caminos del cliente sin candado | `src/services/cajaService.ts` (`createFixedBooking`), `firestoreService.ts` (`closeRegistrationAndDraw`), `firestore.rules` (`match /bookings`) |
| Agente cada 5 min y latido cada 5 s | `functions/src/clock.ts` (paso 8), `CentroDeControl.tsx` (`setInterval` 5000), `index.ts` (`demoLatido`) |
| Virtuales solo en modo demo | `functions/src/demo.ts` (`demoEnvOn`, `requireDemoClub`), `clock.ts` |
| Sin LLM | búsqueda de `anthropic`, `openai`, `genai`, `CONVERSACION_LLM` en `functions/src` y `src` (solo un comentario) |
| R-05 y R-05b abiertos | `functions/src/index.ts` (`huecoSimular`, `canActFor`, `armadoResponder`), `functions/src/hueco.ts` |
| Dos instalaciones fuera de la base | `ls public/clubes` en `8718892` (solo `losjacarandas`, `padelclub`); diff con `origin/claude/T-14-instalaciones` |
| Publicación parcial de funciones | `docs/HANDOFF.md` de la rama `claude/T-14-instalaciones` (entrada 03/12 07:15) |
| Pruebas | salidas completas en project files `informes/revision-docs-2026-12-03/salidas/` |
