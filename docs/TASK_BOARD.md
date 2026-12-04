# Tablero de tareas — demo comercial

Dueños: **CX** = OpenAI Codex · **CC** = Claude Code · **BER** = Ber (solo decisiones, iPhone y órdenes de publicar).
Prioridad: P0 = sin esto no hay demo · P1 = necesario para la demo completa · P2 = mejora.
Estados: `pendiente` → `en curso (rama)` → `en PR #n` → `en integración` → `hecho`. Quien toma una tarea cambia su
estado acá en su propio PR y anota en HANDOFF.md. Una tarea = una rama = un PR a `demo/integracion`.

| Id | Tarea | Dueño | Prio | Depende de | Estado |
|---|---|---|---|---|---|
| T-38 | Separar el desarrollo odontológico de Armá Partido, conservarlo con historial y handoff propios, verificar integración actual y registrar la vuelta a la demo del club (`PROJECT_SCOPE.md`, D-11: teléfono + escritorio) | CX | P0 | — | en PR #5; separación y verificación realizadas, sin merge |
| T-00 | Arreglar `scripts/test-caja.ts` (busca `demo_rec_7`, el anulado es `demo_rec_9`; mejor buscar por `status`) | CX | P1 | — | en PR #6; 8/8 pruebas OK; `npm run check` la vuelve a correr (PR #9) |
| T-01 | Crear `demo/integracion` desde d9thop y unir `4a3ata` (mails, funciones ya publicadas) y `a0m9wx` (contraste); resolver conflictos | CC | P0 | — | **hecho 03/12** (lint, tsc, build OK; 118/118) |
| T-02 | Funciones de demo y `huecoSimular` solo con `DEMO_ENV=1` + `club.isDemo`; actuar por ficticios solo staff/plataforma en clubes demo | CX | P0 | T-05 | **hecho 03/12** (Claude Code; `requireDemoClub` + `DEMO_ENV`, AG11) |
| T-03 | **PRIMERO (Ber 03/12)** Candado `slotLocks` + `reservarConCandado()` con `busyUidsAt` (choques de disponibilidad) en todos los caminos del servidor + callables `reservaCrear`/`reservaCancelar` | CX | P0 | T-01 | **hecho 03/12** (Codex, PR #4 unido; RC1–RC6) |
| T-03b | `createDirectBooking`/`createCounterBooking`/`cancelBooking` llaman a las callables (misma firma) + mensaje "Ese turno se acaba de ocupar" | CC | P0 | T-03 | **hecho 03/12** (Claude Code; `scripts/verify-reservas.cjs` 6/6) |
| T-04 | `npm run check` = lint app + tsc funciones + build + pruebas puras; plantilla de PR con checklist | CC | P0 | T-01 | **hecho 03/12** (Claude Code; `scripts/check.sh`, `.github/pull_request_template.md`; `test-caja.ts` incluida desde que entró T-00, PR #6) |
| T-05 | Tipos `src/types/demo.ts` (AgentDecision, SlotLock, AgentConfig, DemoConfig, VirtualProfile, LiveKpis) + campos opcionales en `Club` | CX | P0 | T-01 | **hecho 03/12** (Claude Code; `src/types/demo.ts`) |
| T-06 | Generador de 150 jugadores y escenarios (`src/demo/escenarios/`, puro, con semilla) + `demoEscenarioCargar` (Admin SDK) | CX | P0 | T-05 | **hecho 03/12** (Claude Code; `src/demo/escenarios/`, `loadScenario`; JG1–7, RB1–13) |
| T-07 | `agentDecisions` + `src/lib/explicarDecision.ts` (plantillas) instrumentando autofill/hueco/fill/claimSeat | CX | P0 | T-05 | **hecho 03/12** (Claude Code; `agente.ts` + `explicarDecision.ts`; EX1–4) |
| T-08 | `agenteRevisar` continuo (reloj + cancelación + manual) con `club.agent` | CX | P0 | T-07 | **hecho 03/12** (Claude Code; reloj, manual, escenario y reemplazos; AG1–AG8) |
| T-09 | Virtuales: `functions/src/demo/virtuales.ts`, respuestas programadas, `demoLatido`, `demoForzarRespuesta` | CX | P0 | T-06 | **hecho 03/12** (Claude Code; `functions/src/demo.ts` + `src/demo/escenarios/virtuales.ts`; DV1–4) |
| T-10 | `src/lib/indicadores.ts` (puro) + `kpis/live` actualizado por el servidor | CX | P1 | T-05 | **hecho 03/12** (Claude Code; KP1–4, AG7) |
| T-11 | Push real en iPhone: clave VAPID (Firebase, gratis) en el build de demo, guía de instalación, prueba con Ber | CC + BER | P0 | — | **en curso 04/12**: VAPID generada y publicada; Ber probó en su iPhone y salieron 2 problemas (doble notificación, el toque no abre la invitación), arreglados en `claude/push-iphone-destino` (PR, sin publicar). Falta validar en el iPhone |
| T-12 | `timeScale` en plazos de búsqueda/tandas/respuesta solo en clubes demo | CX | P1 | T-02 | pendiente (no se hizo: la demo corre en tiempo real con demoras de 15–60 s) |
| T-13 | Callables `demoConfigGuardar`, `demoEjecutar` (filtro por club en `runClock`), `demoCancelar` | CX | P0 | T-06 | **hecho 03/12** (Claude Code; sin timeScale) |
| T-14 | PWA "app del club" para la Mac: manifiesto con `start_url=/?tab=staff` y nombre "Armá Partido Club", como instalación distinta de la app del teléfono (D-11) | CC | P1 | — | **hecho 03/12** (Claude Code; manifiestos rambla y clubdemo, verify-instalaciones 23/23; PR #8) |
| T-15 | Reglas de la demo: pasar de "todo abierto" a las reglas del repo + excepciones demo (archivo en la Mac) | CC | P1 | T-05 | **publicada 04/12** en armapartido-demo (orden escrita de Ber; respaldo de las reglas abiertas en la Mac) |
| T-15b | Reinicio de Los Jacarandás y Club del Parque por el servidor (hoy `resetDemoWorld` corre en el celular; con reglas seguras deja de andar) | CC (toca `functions/src/muestra.ts`, acordado en HANDOFF 04/12) | P1 | T-15 | **publicada 04/12** (PR #14, `demoReiniciarMuestra`) |
| T-15c | Llevar a `firestore.rules` los roles sin anidar (límite de 1000 expresiones) y el cobro del jugador solo `match_share`/MP (docs/reglas-demo-rambla/LEEME.md) | CC + revisión CX | P1 | T-15 | pendiente |
| T-16 | Pruebas de emulador `agente.emulator.mjs` (AG1–AG5), `demo.emulator.mjs` (DV1–DV4), `reservas.emulator.mjs` (RC1–RC4), sumadas a `run-all.sh` | CX | P0 | T-03, T-08, T-09 | **hecho 03/12** (Claude Code; `agente.emulator.mjs` AG1–AG11 y `whatsapp.emulator.mjs` WA1–WA13 en `run-all.sh`) |
| T-17 | Pantalla Centro de control (wireframe → OK de Ber → construir) | CC | P0 | T-13 | **hecho 03/12** (Claude Code; según la vista previa aprobada; velocidad x10/x60 no, depende de T-12) |
| T-18 | Admin → "Decisiones de la IA" (lista + detalle con explicación) | CC | P0 | T-07 | **hecho 03/12** (Claude Code) |
| T-19 | Admin → "Panel en vivo" (indicadores) | CC | P1 | T-10 | **hecho 03/12** (Claude Code) |
| T-22 | Etiquetas "Virtual" y "Vos" en Mostrador, Armar partido, Falta uno y centro de control | CC | P1 | T-06 | **hecho 03/12** (Claude Code; chip Virtual en Armar partido y Falta uno, "(virtual)" en el Mostrador, Vos/Virtual en el centro de control) |
| T-23 | `scripts/verify-demo-ia.cjs` (Playwright, 10 criterios con dos navegadores: jugador y club) | CC | P1 | T-17, T-18 | **escrito 03/12** (Claude Code; `scripts/verify-demo-ia.cjs`, correr de 8 a 20 h UY) |
| T-24 | Ensayo completo con DEMO_SCRIPT (2 veces seguidas) y ajustes | CC + BER | P0 | todo P0 | pendiente |
| T-25 | Publicar en demo.armapartido.com (funciones, reglas, índices, app, subdominio `rambla`) | CC | P0 | T-24 + **orden escrita de Ber** | pendiente |
| T-27 | Guía de push en iPhone (docs/PUSH_IPHONE.md, hecha) + generar VAPID en Firebase con Ber + prueba en su iPhone | CC + BER | P0 | — | guía hecha; resto pendiente |
| T-28 | Capa conversacional `functions/src/conversacion/` con intérprete por reglas + adaptadores Gemini/Claude/OpenAI apagados (`CONVERSACION_LLM=apagado`), pruebas CV1–CV5 | CX | P1 | T-05 | **hecho en parte 03/12** (Claude Code; intérprete por reglas + CV1–CV12; adaptadores de modelos NO, esperan decisión de gasto) |
| T-29 | Puente WhatsApp en Armá Partido: `waEntrada` (HMAC, idempotencia), vinculación por código, botones Me sumo / No puedo / Mis partidos / Bajarme / Quiero jugar, canal `whatsapp` en `notify.ts` | CX | P1 | T-28, D-06 ✓ | **hecho 03/12** (Claude Code; `functions/src/whatsapp.ts`, WA1–WA13 + carrera WhatsApp/app; `waEntrada` apagada hasta `WHATSAPP=1` + secreto) |
| T-30 | Cambios en el Worker `correo-malackath` (otro proyecto): perfil Armá Partido real en el menú, reenvío firmado a `waEntrada`, `/wa/enviar`; probado con `wrangler dev --remote` sin romper La Gloria, obras ni dentista; publicar solo con frase de Ber | CC | P1 | T-29, D-06 ✓, D-07 | pendiente (publicar solo con frase de Ber) |
| T-31 | Prueba automática "Los Jacarandás intacto": cargar el escenario Rambla y comprobar que ningún documento de `los_jacarandas` ni `club_del_parque` cambió | CX | P0 | T-06 | **hecho 03/12** (Claude Code; AG9 y WA13) |
| T-32 | Pantalla Perfil → Avisos → WhatsApp (vincular con código, apagar) | CC | P1 | T-29 | **hecho 03/12** (Claude Code; Perfil → Ajustes → WhatsApp, solo clubes de demo; espera OK de diseño de Ber) |
| T-33 | Palabras reservadas `club` y `club-demo` en `appDelClub.ts` e `index.html`; manifiesto "Armá Partido Club" (`start_url=/?tab=staff`) también para `club` y `club-demo` (junto con T-14) | CC | P1 | — | **hecho 03/12** (Claude Code; manifiestos rambla y clubdemo, verify-instalaciones 14/14; PR a demo/integracion) |
| T-34 | CORS de las callables: lista `ORIGENES` por entorno y `onCall({ cors: ORIGENES })` (DOMINIOS §5) | CX | P2 | — | pendiente |
| T-35 | `APP_URL`, `WALLET_TIRA_URL` y base de Apple Wallet por entorno en `functions/.env` (demo / producción) | CX | P2 | — | pendiente |
| T-36 | Aplicar pasos P-01 a P-04 de DOMINIOS.md (subdominios de la demo) | CC + BER | P0 | frase de Ber | P-01 a P-03 **hechos 03/12** (Active); P-04 va con la próxima publicación |
| T-37 | Producción: `authDomain` propio en `app.armapartido.com` con reenvío `/__/auth/*` (Google en iPhone) | CC | P2 | D-09 | pendiente |
| T-20 | Partir el bundle por rol (`import()` de Mostrador/Admin/Plataforma) | CC | P2 | — | pendiente |
| T-21 | Mover `server.ts`, `@google/genai`, `firebase-applet-config.json` a `_a_borrar/` (sin borrar) | CC | P2 | OK de Ber | pendiente |
| T-26 | "Hora de la demo" con saltos (+15 min / +1 h) solo para agente y centro de control | CX | P2 | T-12 | pendiente |

## Criterios de aceptación por tarea (resumen; los de la demo completa están en DEMO_PLAN §10)
- **T-14/T-33, D-11**: instalar el jugador en el teléfono y Armá Partido Club en la computadora; ambas abren en el rol/entrada correctos, con manifiestos e íconos existentes. Confirmar/cancelar un turno desde una debe reflejarse en la otra sin duplicar. No reutilizar la app Consulta ni cambiar las demos existentes. Implementación del cliente a cargo de CC.
- **Toda tarea**: `npm run check` y `cd functions && npm test` pasan; no se rompe ninguna prueba existente (118 de servidor + puras); textos en español de Uruguay; sin dependencias nuevas; contratos tocados documentados.
- **T-03**: 50 intentos concurrentes de reservar la misma cancha-hora por caminos distintos (app, mostrador, agente, WhatsApp) dejan exactamente 1 reserva viva (RC1–RC4); un jugador no puede quedar en dos turnos que se pisan (RC5–RC6).
- **T-29/T-30**: un "Me sumo" por WhatsApp y otro por la app al mismo tiempo para el último lugar → entra uno solo y los dos canales muestran lo mismo; La Gloria, obras y dentista siguen respondiendo igual (prueba con `wrangler dev --remote`).
- **T-28**: con `CONVERSACION_LLM=apagado` no sale ninguna llamada de red; una respuesta inválida del modelo cae al intérprete por reglas.
- **T-06**: misma semilla ⇒ mismos 150 jugadores (prueba de igualdad); distribución de categorías dentro de ±2 pp de la tabla.
- **T-07**: toda búsqueda abierta por el agente tiene su `AgentDecision`; la explicación no menciona nada que no esté en el documento (EX1–EX3).
- **T-09**: con semilla fija, las respuestas virtuales son las mismas en dos corridas; todas pasan por `claimSeat`/`declineInvite`.
- **T-10**: KP1–KP4 con datos armados a mano; recuperado = suma de `counted`.
- **T-17/18/19**: vista previa aprobada por Ber antes de construir; capturas de compu y celular en el PR.
- **T-11**: captura del push recibido en el iPhone de Ber.
