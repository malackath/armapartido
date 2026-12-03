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

## 2026-12-03 07:50 (UY) · Claude Code · rama `claude/project-thread-lkrs28` · PR hacia `demo/integracion` (sin fusionar)

Pedido de Ber: verificar en emuladores locales que una reserva y una cancelación del jugador aparezcan en la
computadora del club, y al revés, sin duplicar turnos, en el Club Rambla Pádel, con dos sesiones independientes.

**Hecho:**
- Corrido en la nube de Claude (emuladores propios, puertos por defecto, **nada en la Mac de Ber**), sobre
  `demo/integracion` @ `8718892`. Demo sembrada (`seed-demo.ts`) y escenario Rambla `base` cargado con
  `H.loadScenario` (la misma función que usa la callable `demoEscenarioCargar`).
- **Arreglo (cliente, `src/App.tsx`):** el Mostrador de Rambla salía **en blanco** para el encargado (Diego). Causa:
  la lista de miembros solo trae los `isDiscoverable: true` y el escenario Rambla (zona Codex,
  `src/demo/escenarios/rambla.ts:164`) deja al staff y a la dueña en `false`; sin su ficha la app no sabía que Diego
  era `staff` y no mostraba nada. La dueña sí entraba porque se la reconoce por `ownerUid`. Ahora la app lee además
  la ficha propia (`clubs/{club}/memberships/{uid}`, `get` ya permitido por las reglas) y la usa si no está en la
  lista. Sirve también en producción: un encargado que se oculta de la búsqueda no pierde el Mostrador. No se tocó el
  escenario de Codex. Prueba sin el arreglo (mismo escenario): `<main …></main>` vacío; con el arreglo: "Canchas de hoy".
- **Prueba nueva `scripts/verify-sync-rambla.cjs`:** dos navegadores separados (cada uno con su sesión): la
  computadora del club (Diego, Mostrador, 1440 px) y el celular del jugador (Martín, Reservar, 390 px). Pasado mañana,
  turno de las 20:00. A) jugador reserva → aparece en el Mostrador sin recargar; B) jugador cancela → se libera;
  C) el club carga a mano → "Ocupada" en el celular; D) el club cancela → libre en el celular; E) jugador y club piden
  el mismo turno a la vez por las callables reales → entra uno solo. En cada paso mira la base del emulador (una sola
  reserva viva, `slotLocks` apuntando a esa reserva y liberado al cancelar) y que el otro lado rechace el duplicado
  ("Ese turno se acaba de ocupar."). Registra todas las llamadas a funciones de los dos navegadores y lee el canal de
  escritura de Firestore: ningún navegador escribe `bookings` ni `slotLocks`.

**Pruebas:** `npm run lint` → OK · `npx vite build` → OK ·
`node scripts/verify-sync-rambla.cjs http://127.0.0.1:5173 <carpeta>` → **37 OK, 0 fallas**. Salida real:

```
Día de prueba: 2026-12-05 (Sáb 5). Turno: 20:00.
OK    la computadora del club abre el Mostrador de Club Rambla Pádel
Antes: Mostrador Sáb 5 = 0 turnos ocupados; reservas vivas en Cancha 1 20:00 = 0
OK    Cancha 1 20:00 arranca libre

A. El jugador reserva Cancha 1 20:00 desde el celular
OK    el celular muestra "Reserva confirmada" (1039 ms)
OK    el Mostrador pasa de 0 a 1 turnos en Sáb 5 sin recargar (4 ms)
OK    la grilla del Mostrador muestra la reserva a nombre de Martín
OK    una sola reserva viva en la base para Cancha 1 20:00 (hay 1)
OK    tipo "direct" (del jugador): {"id":"bk_1796294731755_cdh5i","status":"confirmed","kind":"direct","createdByUid":"nnHQYUXWCqEVeOu9YSwRHmu7Wrrq","guestName":"Martín Silva"}
OK    candado del turno apunta a esa reserva: {"bookingId":"bk_1796294731755_cdh5i","status":"confirmed","by":"player"}
OK    en "Nueva reserva" del club, Cancha 1 20:00 a 21:30 (ocupado) aparece deshabilitado
OK    reservaCrear del club sobre el mismo turno es rechazada: ALREADY_EXISTS "Ese turno se acaba de ocupar."
OK    sigue habiendo una sola reserva viva (sin duplicar)

B. El jugador cancela desde Mis reservas
OK    la reserva de las 20:00 está en Mis reservas del celular
OK    el celular muestra "Reserva cancelada" (271 ms)
OK    el Mostrador vuelve a 0 turnos en Sáb 5 sin recargar (4 ms)
OK    la reserva bk_1796294731755_cdh5i quedó "cancelled" y no hay otra viva
OK    el candado del turno se liberó

C. El club carga una reserva a mano en Cancha 2 20:00
OK    el Mostrador muestra "Reserva cargada" (1062 ms)
OK    el celular muestra Cancha 2 20:00 "Ocupada" sin recargar (5 ms)
OK    una sola reserva viva, tipo "counter": [{"id":"bk_1796294739787_fco7h","status":"confirmed","kind":"counter","createdByUid":"zEV5qYqn7XQ0ftGETYW58Ew29dSK","guestName":"Pedro Sincro · 099 555 123"}]
OK    candado del turno apunta a esa reserva: {"bookingId":"bk_1796294739787_fco7h","status":"confirmed","by":"counter"}
OK    reservaCrear del jugador sobre ese turno es rechazada: ALREADY_EXISTS "Ese turno se acaba de ocupar."
OK    sigue habiendo una sola reserva viva (sin duplicar)

D. El club cancela esa reserva desde el Mostrador
OK    el Mostrador muestra "Reserva cancelada" (1061 ms)
OK    el celular vuelve a mostrar Cancha 2 20:00 libre sin recargar (4 ms): "20:00 $ 2.400"
OK    la reserva bk_1796294739787_fco7h quedó "cancelled" y no hay otra viva
OK    el candado del turno se liberó

E. Jugador y club piden Cancha 3 20:00 al mismo tiempo (callables reales)
OK    entra uno solo (jugador 409, club 200 "Ese turno se acaba de ocupar.")
OK    una sola reserva viva en la base (hay 1)
OK    el ganador se ve en las dos pantallas: celular "20:00 Ocupada" y Mostrador 1 turnos (9 ms)
OK    reservaCancelar de la reserva ganadora: 200
OK    y se libera en las dos pantallas (53 ms)

Camino de las escrituras
Llamadas a funciones desde los navegadores: ["celular→reservaCrear","club→huecoVistaPrevia","celular→reservaCancelar","club→huecoVistaPrevia","club→reservaCrear","club→reservaCancelar"]
OK    el celular reservó por reservaCrear
OK    el celular canceló por reservaCancelar
OK    el club cargó por reservaCrear
OK    el club canceló por reservaCancelar
Escrituras directas a Firestore desde los navegadores (todas): ["club:clubs/rambla_padel/clients/…"]
OK    ningún navegador escribió bookings ni slotLocks directo
OK    sin errores de página

37 OK, 0 fallas
```

(La única escritura directa del club es `clients/…`: la ficha nueva "Pedro Sincro" que crea el buscador de clientes
antes de reservar; no es una reserva.) Capturas 390 y 1440 px y la salida: project files
`informes/sync-jugador-club-2026-12-03/`.

**Contratos que cambiaron:** ninguno.

**Quedó a medias / riesgos:**
- Los emuladores corren **sin reglas de Firestore** (firebase.json no las declara: "default to allowing all"). La
  prueba demuestra que la app escribe reservas solo por `reservaCrear`/`reservaCancelar`, no que las reglas impidan
  escribirlas directo; eso es T-15 (otro hilo).
- Observado, sin confirmar ni arreglar: con el Mostrador mirando otro día y la hora corrida con "Ver más tarde", tocar
  la tarjeta de una cancha arriba abrió "Nueva reserva" con fecha de **hoy** (21:30) en vez del día mirado. Revisar.
- Codex: conviene que el escenario Rambla deje `isDiscoverable: true` al staff, o dejarlo así (la app ya no depende).

**Siguiente para el otro agente:** Codex: revisar el punto de `isDiscoverable` del escenario. Claude Code: sumar
`verify-sync-rambla.cjs` a la lista de pruebas de la demo; mirar el punto de la tarjeta de cancha con otro día.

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
