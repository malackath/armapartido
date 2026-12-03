# Registro de traspasos entre agentes

La entrada más nueva va arriba. Formato:

```
## AAAA-MM-DD HH:MM (UY) · <Claude Code | Codex> · rama <rama> · PR <#n o "sin PR">
**Hecho:** …
**Pruebas:** comando → resultado (pegar el resumen)
**Contratos que cambiaron:** ninguno | lista con link a API_CONTRACTS
**Quedó a medias / riesgos:** …
**Siguiente para el otro agente:** T-xx …
```

---

## 2026-12-03 07:50 (UY) · Claude Code · rama `claude/docs-estado-arquitectura` · PR a `demo/integracion` (sin unir)

Pedido de Ber del 03/12 07:31: comparar `CURRENT_STATE.md` y `ARCHITECTURE.md` con el código y corregir solo lo
verificable. **Solo documentación**: no se tocó código, contratos, reglas ni nada publicado.

**Hecho:** `CURRENT_STATE.md` reescrito sobre `demo/integracion` @ `8718892` con estados separados (publicado /
integrado y probado en emuladores / integrado sin prueba automática / en PR sin unir / simulado / pendiente).
`ARCHITECTURE.md` corregido donde contradecía el código: reservas por el servidor (T-03b), tabla de §6, agente, virtuales,
indicadores, mails integrados, 49 callables, entornos y lo publicado.

**Fuentes comprobadas (código en `8718892`):**
- T-03b: `src/services/firestoreService.ts` → `createDirectBooking`/`createCounterBooking` llaman `reservaCrear`,
  `cancelBooking` llama `reservaCancelar`. Candado: `functions/src/reservas.ts`, usado en `engine.ts`, `fill.ts`,
  `hueco.ts`, `importar.ts`, `index.ts`. Siguen sin candado, desde el cliente: `createFixedBooking` (`cajaService.ts`)
  y `closeRegistrationAndDraw` (torneos). `firestore.rules`: el jugador ya no crea `direct`; staff/admin sí.
- Agente: `functions/src/clock.ts` paso 8 (cada 5 min, solo `agent.enabled`); `demoLatido` cada 5 s desde
  `CentroDeControl.tsx` (virtuales, decisiones, indicadores; no corre el agente). Sin LLM: solo un comentario sobre
  `CONVERSACION_LLM` en `conversacion/reglas.ts`.
- Virtuales: `functions/src/demo.ts` (`demoEnvOn`, `requireDemoClub`), `src/demo/escenarios/virtuales.ts`.
- Indicadores: `updateLiveKpis` (`agente.ts`) + `src/lib/indicadores.ts` → `kpis/live`.
- Dos instalaciones: `public/clubes/` en `8718892` solo tiene `losjacarandas` y `padelclub`; `rambla/` y `clubdemo/`
  están solo en `origin/claude/T-14-instalaciones` (PR #8).
- Publicado: la publicación parcial de funciones del 03/12 06:15–06:22 y que Pages sigue en `45ac840` salen de la
  entrada 07:15 de HANDOFF en la rama del PR #8 (no se consultó nada externo nuevo en esta revisión).

**Hallazgos que cambian lo que decían los docs:**
- **R-05 y R-05b siguen abiertos**, aunque TASK_BOARD marca T-02 como hecha: `huecoSimular` solo pide `requireStaff`
  (no `requireDemoClub`), y `canActFor`/`armadoResponder` dejan a cualquier miembro actuar por un `isFakePlayer`.
  La mitad de T-02 que sí está: las callables `demo*` exigen `DEMO_ENV=1` y club demo (AG11). No toqué TASK_BOARD.
- **R-04 resuelto** (mails en la integración). **R-02 resuelto en el código, no en internet** (app vieja publicada).
- **Riesgo nuevo R-14**: en internet conviven la app vieja (reservas directas desde el celular, sin candado) y
  funciones nuevas con candado.
- `DEVELOPMENT_STATUS.md` dice "Nada publicado"; ya no es exacto por la publicación parcial de funciones. No lo
  toqué (fuera del pedido).

**Pruebas (en la nube, sobre `8718892`; salidas en project files `informes/revision-docs-2026-12-03/salidas/`):**
`npm run lint` → 0 · `cd functions && npx tsc --noEmit` → 0 · `npx vite build` → 0 (index 1,76 MB, aviso conocido) ·
`cd functions && npm test` → salida 0, 150 renglones OK, 0 FALLA (RC1–RC6, agente 11 OK, WhatsApp 15/15) ·
`test-demo-agente` 41 OK · `test-conversacion` 12/12 · planificador, simulador, resultados, parejas-demo OK ·
pareja fija 16/16 · sumarse 13/13 · clientes 30/30 · `test-caja` → falla conocida T-00 (arreglo en PR #6).
No corrí pruebas de navegador (`verify-*.cjs`).

**Contratos que cambiaron:** ninguno.

**Quedó a medias / riesgos:** cuando se unan los PR #6, #8 y #9, actualizar CURRENT_STATE §3 y §4.

**Siguiente para Codex:** cerrar R-05/R-05b (`requireDemoClub` en `huecoSimular`; actuar por ficticios solo
staff/plataforma en clubes demo) o corregir el estado de T-02 en TASK_BOARD.
**Siguiente para Claude Code:** sin cambios respecto de la entrada de PR #8.

## 2026-12-03 06:10 (UY) · Codex · rama `codex/T-38-separacion-proyectos` · PR #5

**Hecho:** por pedido de Ber, separación explícita de productos en `docs/PROJECT_SCOPE.md` y AGENTS.md.
Consulta queda en su carpeta/repo local propios (`Agenda Pacientes`, rama `desarrollo`, commit `08203fc`), con
HANDOFF independiente, sin remoto y con base/clave/copias ignoradas. No se copiaron código ni datos odontológicos
a Armá Partido. Este trabajo vuelve a centrarse en la demo comercial de pádel.

Referencias remotas actualizadas y base vigente `origin/demo/integracion` @ `4e1ab44`. PR #4 verificado como
integrado; T-03b contrastada en los tres servicios del cliente. Existen Rambla, agente, virtuales, indicadores y
centro de control: no rehacer T-05 a T-10 ni sus pantallas. PR #3 continúa abierto en borrador y no se tocó.

Ber confirmó además teléfono + escritorio para Armá Partido (D-11): dos instalaciones sobre el mismo motor/datos,
jugador en el teléfono y “Armá Partido Club” en la Mac. Se precisó T-14/T-33 y su aceptación sincronizada. Al
contrastar instalación se encontró que `index.html` apunta a `/clubes/rambla/manifest.webmanifest`, aún ausente
en public/clubes. Se registra la discrepancia y se deja la implementación al dueño del cliente; no se declara
instalada la app de Rambla ni se modifica código de pantallas/manifiestos en esta tarea.

**Pruebas:** `npm run lint` → OK · `npm run typecheck --prefix functions` → OK ·
`npm run build --prefix functions` → OK · `node_modules/.bin/vite build` → OK (aviso conocido de bundle grande) ·
`scripts/test-demo-agente.ts` → 41 OK · `scripts/test-conversacion.ts` → 12/12 OK ·
`DEMO_ENV=1 npm test` en functions (Java y emuladores locales, proyecto `demo-armapartido`) → salida 0:
suite completa aprobada, RC1–RC6 incluyendo 50 intentos, agente 11/11 y WhatsApp 15/15. Estas últimas pruebas
ejecutan la lógica en emuladores; no usan el número ni envían mensajes. No hubo deploy ni cambios de servicios.
La suite odontológica (31 pruebas) corresponde a su entrega anterior y no se atribuye a Armá Partido.

**Contratos que cambiaron:** ninguno. Solo documentación y delimitación del alcance.

**Quedó a medias / riesgos:** CURRENT_STATE.md y ARCHITECTURE.md conservan afirmaciones anteriores a T-03b y al
agente; API_CONTRACTS §2.3 también sigue describiendo T-03b como futura. Contradicción registrada en PROJECT_SCOPE,
sin reconstruir ni declarar ausentes esas funciones. `npm run check` todavía no existe (T-04), y la falla histórica
de T-00 no se corrigió ni se volvió a ejecutar en esta revisión. El guion de navegador requiere horario 08–20 UY;
no se ejecutó a las 06 h ni se alteró el reloj para aprobarlo. Nada de esta rama está publicado.

**Siguiente para el otro agente:** Claude Code: T-14/T-33, manifiesto instalable “Armá Partido Club”; T-23/T-24,
guion en dos navegadores dos veces de día; T-11/T-27, push al iPhone con Ber y autorización para configuración.
Codex: revisión de cambios del agente/clock/fill y T-00/T-12/T-26 según prioridad. Mantener restricciones de no
deploy, no main, no merge PR #3 y no tocar WhatsApp ni las demos existentes.

---

## 2026-12-03 05:00 (UY) · Claude Code · rama `demo/integracion` · sin PR (commits directos a la integración)

Codex llegó al límite; Claude Code tomó sus tareas P0/P1 de la demo (pedido de Ber del 03/12). Resumen del estado en
[DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md), pendientes en [TODO.md](TODO.md), cómo presentarla en
[DEMO_GUIDE.md](DEMO_GUIDE.md).

**Hecho:** T-02, T-05 a T-10, T-13, T-16 a T-19, T-22, T-28 (reglas), T-29, T-31, T-32 (detalle en TASK_BOARD).
Commits `5d69e99` (club Rambla, agente, virtuales, KPIs), `ee54d7c` (centro de control, Decisiones de la IA, Panel en
vivo, club por dirección), `c226876` (WhatsApp del lado de Armá Partido + pedidos de partido), `39a22d3` (etiqueta
Virtual + `verify-demo-ia.cjs`) y el de esta entrada (docs + prueba de carrera WhatsApp/app).
Archivos de zona Codex que se tocaron (acordado por el pedido de Ber, sin cambiar firmas): `functions/src/fill.ts`
(`answeredAt`, `channel`, botones de WhatsApp en la invitación, `declineInvite` con `nowDate` opcional),
`functions/src/notify.ts` (canal WhatsApp), `functions/src/clock.ts` (agente y virtuales en el reloj, filtro por club),
`src/types/demo.ts` y `src/types/padel.ts` (solo campos opcionales).

**Pruebas:** `npm run lint` → OK · `npx vite build` → OK · `bash functions/test/run-all.sh` con emuladores →
salida 0, 149 casos OK (agente 11/11, WhatsApp 15/15) · `npx tsx scripts/test-demo-agente.ts` → 41 OK ·
`npx tsx scripts/test-conversacion.ts` → 12/12 · planificador, simulador, resultados, pareja fija 16/16,
sumarse 13/13, clientes 30/30 → OK · `test-caja` → la falla conocida de T-00. Navegador (Playwright, emuladores):
centro de control, probador de WhatsApp ("quiero jugar hoy a la noche" → Cancha 2 21:30 armada, Martín adentro),
Inicio del jugador con "Tu próximo partido", Perfil → WhatsApp. `verify-demo-ia.cjs` (10 escenarios, dos navegadores)
escrito; se corre de 8 a 20 h UY por el silencio de avisos.

**Contratos que cambiaron (todos compatibles):** API_CONTRACTS §2.1 (`trigger: 'player_request'`, `requestedBy`,
`seatsNeeded`, `availability`), §2.4 (`horizonDays`; `agenteConfigurar` no existe), §2.5 (callables reales), §2.6
(`recoveredAmountPendingToday`), §2.8 WhatsApp implementado (cambio: estado en `users/{uid}/whatsapp/estado`, no en
`private/`), §2.8b `pedirPartido`, §2.9. DECISIONS T-D14, T-D15, T-D16. Reglas: lectura de `users/{uid}/whatsapp`.

**Quedó a medias / riesgos:** nada publicado. WhatsApp real depende de T-30 (Worker de otro proyecto, frase de Ber) y
del secreto `WA_PUENTE_SECRET`; sin eso los avisos quedan `sin_puente` en `waSalidas` (no se simulan). Push al iPhone
espera la VAPID (T-11). Sin `timeScale` (T-12). Una vez el agente de AG falló 3 casos en una corrida y no se
reprodujo en 4 corridas más (probablemente el latido del navegador abierto en paralelo); si vuelve a pasar, mirar
concurrencia entre `demoLatido` y las pruebas.

**Siguiente para el otro agente:** Codex: T-12/T-26 (velocidad de la demo), T-00, T-34, T-35, y revisar los cambios en
`fill.ts`/`notify.ts`/`clock.ts`. Claude Code: correr `verify-demo-ia.cjs` de día, T-14/T-33, y con la orden de Ber
T-30 y T-25.

---

## 2026-12-03 02:25 (UY) · Codex · rama `codex/T-03-reservas-seguras` · PR #4

**Hecho:** T-03 implementada: `functions/src/reservas.ts` centraliza `slotLocks`, `reservarConCandado()` y la
cancelación/liberación transaccional. Armado, Falta uno, turnos libres, reloj e importación de turnos fijos usan el
mismo mecanismo. Se agregaron las callables `reservaCrear`/`reservaCancelar`, control de solapamiento de cancha y
`busyUidsAt` para reservas/partidos de jugadores. RC1–RC6 incluyen 50 intentos concurrentes por los cuatro orígenes
que deben dejar exactamente una reserva viva. No se tocaron componentes ni servicios del cliente.

**Pruebas:** `npm run lint` → OK · `cd functions && npm run typecheck` → OK ·
`cd functions && npm run build` → OK · `npx vite build` → OK (aviso conocido de chunk grande) · pruebas puras de
planificador, simulador, resultados, pareja fija, parejas demo, sumarse y clientes → OK · `test-caja` → 7 OK y la
falla conocida T-00 (`demo_rec_7`/`demo_rec_9`) · `cd functions && npm test` con Java 21 y
`SIN_DISPARADORES=1` → **OK: 118 pruebas existentes + RC1–RC6**, incluida la carrera de 50 intentos concurrentes.

**Contratos que cambiaron:** [API_CONTRACTS §2.2, §2.3 y §2.7](API_CONTRACTS.md),
[DATA_MODEL §4](DATA_MODEL.md) y DECISIONS T-D13.

**Quedó a medias / riesgos:** T-03 queda verificada. El cliente todavía escribe reservas por Firestore hasta T-03b;
las callables y el servidor seguro ya están. Los candados huérfanos de limpiezas administrativas se recuperan dentro
de la misma transacción. No hubo deploy, merge ni cambios en Firebase/Cloudflare/WhatsApp.

**Siguiente para el otro agente:** T-03b: conectar `createDirectBooking`, `createCounterBooking` y `cancelBooking`
con las callables, conservar firmas y mostrar “Ese turno se acaba de ocupar”.

---

## 2026-12-03 02:00 (UY) · Claude Code · rama `claude/project-thread-dzlem4` · PR #3

**Hecho:** con la frase de Ber, P-01 a P-03 de DOMINIOS.md: `rambla.armapartido.com` y `club-demo.armapartido.com`
agregados a Pages `armapartido-demo`, CNAME creados en el panel de Cloudflare (el token de wrangler de la Mac no
tiene permiso de DNS), autorizados en Firebase Auth `armapartido-demo` (sin quitar los 5 que estaban). Los tres
subdominios de la demo en Active; abren la demo actual con candado. Ningún otro registro tocado (20 → 22).

**Pruebas:** panel de Pages: club-demo, demo, losjacarandas, padelclub, rambla = Active; las tres direcciones abren
la pantalla "Probá la demo".

**Contratos que cambiaron:** ninguno.

**Quedó a medias / riesgos:** hasta T-33/P-04 `club-demo` se lee como un club llamado "clubdemo" (sin marca: se ve
igual que la demo). El club Rambla todavía no existe (T-06), así que `rambla` muestra la demo de Los Jacarandás.

**Siguiente:** sin cambios respecto de la entrada de 01:55.

---

## 2026-12-03 01:55 (UY) · Claude Code · ramas `demo/integracion` (nueva) y `claude/project-thread-dzlem4` · PR #3

**Hecho:**
- **T-01 hecha.** `demo/integracion` creada desde `claude/project-thread-d9thop` + `a0m9wx` (contraste de insignias)
  + `4a3ata` (mails con Resend) + estos docs. Único conflicto: `functions/src/index.ts` (los dos lados solo sumaban
  imports y exports; quedaron los dos: billetera, pareja fija y mails). Ojo: `setGlobalOptions` ahora declara los
  secretos `RESEND_API_KEY` y `MAIL_SOLO_A` en todas las funciones (así venía de 4a3ata, ya publicado en la demo).
- Plan del dominio armapartido.com (pedido de Ber): `docs/DOMINIOS.md` (subdominios demo/rambla/club-demo/app/club/
  api, SSL, sesión, CORS, push, separación demo/producción, pasos P-01 a P-11 que Ber tiene que autorizar). Sin tocar
  DNS ni publicar. D-09, D-10, T-D12; tareas T-33 a T-37.

**Pruebas (en `demo/integracion`):** `npm run lint` OK · `cd functions && npx tsc --noEmit` OK · `npx vite build` OK
· `cd functions && npm test` → 118 OK, 0 fallas.

**Contratos que cambiaron:** ninguno (las callables `mailConfirmarCuenta` y `mailPrueba` ya estaban publicadas).

**Quedó a medias / riesgos:** los registros DNS reales no se pudieron leer desde la nube; DOMINIOS §1 sale de lo
anotado. `club` no está reservado todavía como nombre de club (T-33).

**Siguiente para Codex:** ya podés crear `codex/T-03-...` desde `demo/integracion`. T-34 y T-35 cuando convenga.
**Siguiente para Claude Code:** T-04, T-11/T-27, T-14 + T-33; T-36 con la frase de Ber.

---

## 2026-12-03 01:45 (UY) · Claude Code · rama `claude/project-thread-dzlem4` · PR #3 (borrador)

**Hecho:** Ber confirmó D-01 (motor propio) y D-02 (Club Rambla Pádel) y sumó requisitos. Auditoría de solo lectura
del WhatsApp 094 202 607 (Worker `correo-malackath`, otro proyecto): `docs/WHATSAPP.md`. Guía de push en iPhone:
`docs/PUSH_IPHONE.md`. Actualizados DEMO_PLAN (canal WhatsApp, Jacarandás intacto, duplicados primero), AI_AGENT §8
(capa conversacional opcional), API_CONTRACTS §2.7–2.9, TASK_BOARD (T-27 a T-32), DECISIONS (D-06 a D-08,
T-D09 a T-D11), CURRENT_STATE, ARCHITECTURE. Sin cambios de código. No se tocó el número, el Worker ni Meta.

**Pruebas:** sin cambios de código desde la entrada anterior (118/118 en emuladores sigue valiendo).

**Contratos que cambiaron:** ninguno implementado; propuestos `waEntrada`, `/wa/enviar`, `waLinks`, `Intencion`.

**Quedó a medias / riesgos:** D-06 y D-07 esperan a Ber (bloquean el canal WhatsApp). La "demo de Armá Partido" que
hoy contesta en el 094 es simulada (IA con clubes inventados). El cupo gratis de Workers AI se agotó el 02/12.

**Siguiente para Codex:** T-03 primero (candado + choques), después T-05 → T-06/T-31 → T-07 → T-08/T-09 → T-28.
**Siguiente para Claude Code:** boceto del centro de control para Ber (hecho en esta sesión), T-01, T-11/T-27.

---

## 2026-12-03 01:40 (UY) · Claude Code · rama `claude/project-thread-dzlem4` · PR #3 (borrador)

**Hecho:** D-06 y D-07 confirmadas por Ber. D-07 publicada con su orden escrita: el menú de WhatsApp del 094 ya no
ofrece la demo simulada "canchas" (Worker `correo-malackath`, versiones cd5dc70c y 48ddadcd con el mismo archivo;
Ber lo probó desde su celular). Copia anterior en `CorreoMalackath/app/_a_borrar/antes-sin-canchas-20261203/`.
Ber aprobó la vista previa del centro de control (T-17).

**Pruebas:** sin cambios de código en Armá Partido. Worker: `/` → 200, `/api/resumen` → 401.

**Contratos que cambiaron:** ninguno.

**Quedó a medias / riesgos:** el perfil real de Armá Partido en WhatsApp vuelve al menú con T-29/T-30.

**Siguiente para Codex:** sin cambios (T-03 primero). **Siguiente para Claude Code:** T-01, T-04, T-11/T-27; T-17 cuando esté T-13.

---

## 2026-12-03 01:00 (UY) · Claude Code · rama `claude/project-thread-dzlem4` · PR borrador a `claude/project-thread-d9thop`

**Hecho:** auditoría completa del repo sobre la rama completa `claude/project-thread-d9thop` @ `45ac840` (igual a lo
publicado en la demo el 20/11). Escribí `AGENTS.md`, actualicé `CLAUDE.md` (sección nueva arriba, sin borrar nada) y
creé `docs/ARCHITECTURE.md`, `CURRENT_STATE.md`, `DEMO_PLAN.md`, `AI_AGENT.md`, `API_CONTRACTS.md`,
`DATA_MODEL.md`, `TASK_BOARD.md`, `HANDOFF.md`, `DECISIONS.md`, `DEMO_SCRIPT.md`. **Cero cambios de código.**

**Pruebas (corridas hoy en la nube):**
- `npm run lint` → OK · `cd functions && npx tsc --noEmit` → OK · `npx vite build` → OK (bundle 1,75 MB)
- `cd functions && npm test` → 118 OK, 0 fallas (1 min 31 s)
- `scripts/test-*.ts` → todas OK salvo `test-caja.ts`: 7 OK y 1 falla por id viejo (`demo_rec_7` → `demo_rec_9`), T-00
- Salidas completas: project files `informes/auditoria-2026-12-03/salidas/`

**Contratos que cambiaron:** ninguno. Propuestos (no implementados) en API_CONTRACTS §2.

**Quedó a medias / riesgos:**
- `demo/integracion` todavía no existe: la crea Claude Code en T-01 (une la rama de mails 4a3ata, que tiene funciones
  publicadas que no están en la rama completa).
- La demo publicada tiene reglas de Firestore abiertas y no tiene clave VAPID (sin push).
- Decisiones D-01 a D-05 aplicadas con la opción recomendada; Ber puede cambiarlas.

**Siguiente para Codex (reemplazado por la entrada de 01:45):** cuando exista `demo/integracion`: T-05 (tipos) → T-06 (escenarios y 150 jugadores) y
T-07 (decisiones del agente) en paralelo → T-08, T-09, T-03, T-13 → T-16. T-00 cuando quieras (independiente).
**Siguiente para Claude Code:** T-01, T-04, T-11 (VAPID + iPhone), T-14; wireframe del centro de control para Ber.
