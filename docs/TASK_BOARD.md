# Tablero de tareas — demo comercial

Dueños: **CX** = OpenAI Codex · **CC** = Claude Code · **BER** = Ber (solo decisiones, iPhone y órdenes de publicar).
Prioridad: P0 = sin esto no hay demo · P1 = necesario para la demo completa · P2 = mejora.
Estados: `pendiente` → `en curso (rama)` → `en PR #n` → `en integración` → `hecho`. Quien toma una tarea cambia su
estado acá en su propio PR y anota en HANDOFF.md. Una tarea = una rama = un PR a `demo/integracion`.

| Id | Tarea | Dueño | Prio | Depende de | Estado |
|---|---|---|---|---|---|
| T-00 | Arreglar `scripts/test-caja.ts` (busca `demo_rec_7`, el anulado es `demo_rec_9`; mejor buscar por `status`) | CX | P1 | — | pendiente |
| T-01 | Crear `demo/integracion` desde d9thop y unir `4a3ata` (mails, funciones ya publicadas) y `a0m9wx` (contraste); resolver conflictos | CC | P0 | — | pendiente |
| T-02 | Funciones de demo y `huecoSimular` solo con `DEMO_ENV=1` + `club.isDemo`; actuar por ficticios solo staff/plataforma en clubes demo | CX | P0 | T-05 | pendiente |
| T-03 | Candado `slotLocks` + `reservarConCandado()` en todos los caminos del servidor + callables `reservaCrear`/`reservaCancelar` | CX | P0 | T-01 | pendiente |
| T-03b | `createDirectBooking`/`createCounterBooking`/`cancelBooking` llaman a las callables (misma firma) + mensaje "Ese turno se acaba de ocupar" | CC | P0 | T-03 | pendiente |
| T-04 | `npm run check` = lint app + tsc funciones + build + pruebas puras; plantilla de PR con checklist | CC | P0 | T-01 | pendiente |
| T-05 | Tipos `src/types/demo.ts` (AgentDecision, SlotLock, AgentConfig, DemoConfig, VirtualProfile, LiveKpis) + campos opcionales en `Club` | CX | P0 | T-01 | pendiente |
| T-06 | Generador de 150 jugadores y escenarios (`src/demo/escenarios/`, puro, con semilla) + `demoEscenarioCargar` (Admin SDK) | CX | P0 | T-05 | pendiente |
| T-07 | `agentDecisions` + `src/lib/explicarDecision.ts` (plantillas) instrumentando autofill/hueco/fill/claimSeat | CX | P0 | T-05 | pendiente |
| T-08 | `agenteRevisar` continuo (reloj + cancelación + manual) con `club.agent` | CX | P0 | T-07 | pendiente |
| T-09 | Virtuales: `functions/src/demo/virtuales.ts`, respuestas programadas, `demoLatido`, `demoForzarRespuesta` | CX | P0 | T-06 | pendiente |
| T-10 | `src/lib/indicadores.ts` (puro) + `kpis/live` actualizado por el servidor | CX | P1 | T-05 | pendiente |
| T-11 | Push real en iPhone: clave VAPID (Firebase, gratis) en el build de demo, guía de instalación, prueba con Ber | CC + BER | P0 | — | pendiente |
| T-12 | `timeScale` en plazos de búsqueda/tandas/respuesta solo en clubes demo | CX | P1 | T-02 | pendiente |
| T-13 | Callables `demoConfigGuardar`, `demoEjecutar` (filtro por club en `runClock`), `demoCancelar` | CX | P0 | T-06 | pendiente |
| T-14 | PWA "app del club" para la Mac: manifiesto con `start_url=/?tab=staff` y nombre "Armá Partido Club" | CC | P1 | — | pendiente |
| T-15 | Reglas de la demo: pasar de "todo abierto" a las reglas del repo + excepciones demo (archivo en la Mac) | CC | P1 | T-05 | pendiente |
| T-16 | Pruebas de emulador `agente.emulator.mjs` (AG1–AG5), `demo.emulator.mjs` (DV1–DV4), `reservas.emulator.mjs` (RC1–RC4), sumadas a `run-all.sh` | CX | P0 | T-03, T-08, T-09 | pendiente |
| T-17 | Pantalla Centro de control (wireframe → OK de Ber → construir) | CC | P0 | T-13 | pendiente |
| T-18 | Admin → "Decisiones de la IA" (lista + detalle con explicación) | CC | P0 | T-07 | pendiente |
| T-19 | Admin → "Panel en vivo" (indicadores) | CC | P1 | T-10 | pendiente |
| T-22 | Etiquetas "Virtual" y "Vos" en Mostrador, Armar partido, Falta uno y centro de control | CC | P1 | T-06 | pendiente |
| T-23 | `scripts/verify-demo-ia.cjs` (Playwright, 10 criterios con dos navegadores: jugador y club) | CC | P1 | T-17, T-18 | pendiente |
| T-24 | Ensayo completo con DEMO_SCRIPT (2 veces seguidas) y ajustes | CC + BER | P0 | todo P0 | pendiente |
| T-25 | Publicar en demo.armapartido.com (funciones, reglas, índices, app, subdominio `rambla`) | CC | P0 | T-24 + **orden escrita de Ber** | pendiente |
| T-20 | Partir el bundle por rol (`import()` de Mostrador/Admin/Plataforma) | CC | P2 | — | pendiente |
| T-21 | Mover `server.ts`, `@google/genai`, `firebase-applet-config.json` a `_a_borrar/` (sin borrar) | CC | P2 | OK de Ber | pendiente |
| T-26 | "Hora de la demo" con saltos (+15 min / +1 h) solo para agente y centro de control | CX | P2 | T-12 | pendiente |

## Criterios de aceptación por tarea (resumen; los de la demo completa están en DEMO_PLAN §10)
- **Toda tarea**: `npm run check` y `cd functions && npm test` pasan; no se rompe ninguna prueba existente (118 de servidor + puras); textos en español de Uruguay; sin dependencias nuevas; contratos tocados documentados.
- **T-03**: 50 intentos concurrentes de reservar la misma cancha-hora por caminos distintos dejan exactamente 1 reserva viva (RC1–RC4).
- **T-06**: misma semilla ⇒ mismos 150 jugadores (prueba de igualdad); distribución de categorías dentro de ±2 pp de la tabla.
- **T-07**: toda búsqueda abierta por el agente tiene su `AgentDecision`; la explicación no menciona nada que no esté en el documento (EX1–EX3).
- **T-09**: con semilla fija, las respuestas virtuales son las mismas en dos corridas; todas pasan por `claimSeat`/`declineInvite`.
- **T-10**: KP1–KP4 con datos armados a mano; recuperado = suma de `counted`.
- **T-17/18/19**: vista previa aprobada por Ber antes de construir; capturas de compu y celular en el PR.
- **T-11**: captura del push recibido en el iPhone de Ber.
