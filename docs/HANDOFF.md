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

## 2026-12-03 16:40 (UY) · Claude Code · rama `claude/project-thread-sy55bm` · PR #13 (corrección pedida por Ber, sin unir)

**Corrección implementada:**
- `App.tsx`: se sacó la excepción `DEMO_MODE && email.endsWith('@demo.armapartido.com')`. Plataforma se decide con
  `esPlataformaCliente` (`src/lib/plataforma.ts`), la misma regla que `esPlataforma` del servidor: `admins/{uid}`, o
  mail de `VITE_PLATFORM_OWNER_EMAILS` CONFIRMADO (nunca el de Equipo), o en DEMO_MODE la cuenta Equipo solo si su uid
  es `demo/meta.uids.plataforma`. Lee `admins/{uid}` y, solo para Equipo, `demo/meta` (`plataformaService.ts`); si
  falla una lectura cuenta como "no"; el resultado queda atado al uid de la sesión.
- `firestore.rules`: `match /demo/{docId}` en la raíz: `get` de `meta` con sesión; `list` y escritura cerradas.

**Pruebas locales (nube de Claude, emuladores `demo-armapartido`, demo sembrada + Rambla base):**
- `npx tsx scripts/test-plataforma.ts` → **12/12** (PL1 Equipo sembrado sí · PL2/PL3 mail de Equipo con otro uid no,
  aunque figure confirmado · PL4 fuera de la demo no · PL5 sin demo/meta no · PL6 dueño confirmado sí · PL7 sin
  confirmar no · PL9 `admins` sí · PL10/PL11 cuentas sin permiso no).
- Reglas `accesos.rules-test.mjs` → **44 de 44** (32 + F1–F12: un jugador o una cuenta nueva no crea `admins/{uid}`, no
  cambia ni reemplaza `demo/meta`, no borra marcadores ajenos; controles: con sesión se lee `demo/meta`, el admin lee
  su marcador y crea otro).
- Servidor `verify-accesos-servidor.mjs` → **43 OK, 0 fallas** (antes 34): dueño con mail confirmado → permitido;
  Equipo sembrado → permitido; Equipo con `demo/meta` apuntando a otro uid → rechazado en `demoLatido` y
  `agenteRevisar`; Lucía sin permiso → rechazada, con `admins/{uid}` → permitida, al quitarlo → rechazada.
- Pantallas `verify-accesos.cjs` sección D → **D1–D4 OK**: Equipo sembrado ve Plataforma; con otro uid en demo/meta
  no; jugadora sin permiso no; con `admins/{uid}` sí. Las secciones A–C fallan en esta rama sola porque dependen de las
  protecciones de sesión del PR #8: se corren de nuevo sobre el conjunto (ver la entrada de integración).
- Riesgo `riesgo-reglas-abiertas.rules-test.mjs` (reglas abiertas como las publicadas, en emulador) → **2 de 2 pasos
  del ataque funcionan**: un jugador crea su `admins/{uid}` y cambia `demo/meta.uids.plataforma`.
- Salidas: project files `informes/accesos-2026-12-03/pr13-correccion/`.

**Riesgo que CONTINÚA en el entorno publicado (no se tocó nada publicado):** `armapartido-demo` tiene reglas
abiertas: cualquiera con sesión puede escribir `admins/{uid}` o `demo/meta` y así ser "plataforma" para el servidor y
para la app. El PR #13 solo NO lo resuelve; hace falta publicar reglas que cierren esas dos fuentes (PR #11) y mover
las escrituras de `demo/meta` del celular al servidor, todo con orden de Ber. Además las funciones viejas publicadas
siguen aceptando el mail de plataforma sin confirmar hasta que se publiquen las de este PR.

**Contratos que cambiaron:** T-D17 (ampliada), API_CONTRACTS 2.5 (nota de fuentes de autorización). Regla nueva de
lectura de `demo/meta`.
**Siguiente:** integrar después del PR #8 (conservar sus protecciones de sesión en `App.tsx`).

## 2026-12-03 08:40 (UY) · Claude Code · rama `claude/project-thread-sy55bm` · PR a `demo/integracion` (sin unir)

Pedido de Ber del 03/12 07:31: auditar en emuladores los accesos de la app del jugador y "Armá Partido Club" para
dueña, encargado y jugador. Sin publicar, sin tocar reglas publicadas, Firebase real, Cloudflare, WhatsApp ni `main`.

**Dónde se probó:** nube de Claude, emuladores `demo-armapartido` (auth, firestore, functions, storage) con la demo
sembrada y el escenario base de Rambla. Pantallas sobre `claude/T-14-instalaciones` (PR #8, que ya ata la membresía
a club y cuenta); el arreglo, sobre `demo/integracion`. Reglas: `firestore.rules` del repositorio (no las de la demo
publicada, que son abiertas y las trabaja otro hilo).

**Resultados:**
- Pantallas, `node scripts/verify-accesos.cjs http://127.0.0.1:5173 <carpeta>` → **22 OK, 0 fallas**. Dueña en Admin
  y en Centro de control (rambla y club-demo) → cerrar sesión → jugador en la misma pestaña: nunca aparece gestión
  (mirando cada 120 ms), queda en Inicio, el menú del jugador no ofrece Mostrador/Cantina/Admin/Plataforma/Centro de
  control, y "Atrás" o recargar con `?tab=` y la sesión guardada tampoco. Encargado con `?tab=admin|control|platform|
  cantina` y cantina con cualquier `?tab=` (no tiene rol en Rambla): no entran; menú del encargado = solo Mostrador.
  Celular 390 px: app del club, dueña → jugador, sin gestión. PR #8 `verify-instalaciones.cjs` → 23/23 (Mostrador).
- Instalación y manifiesto: los dos manifiestos solo tienen id, nombres, íconos, colores, `start_url` y `scope`; nada
  del código lee "instalada" o `display-mode` para decidir permisos (solo el botón Instalar). Abrir `/?tab=staff` como
  jugador = Inicio (PR #8 y esta corrida).
- Reglas, `cd scripts/reglas && npx -y firebase-tools@15 emulators:exec --only firestore "node accesos.rules-test.mjs
  ../../firestore.rules"` → **32 de 32**: el jugador no se cambia el rol, no crea membresías ajenas ni de admin, no se
  pone en `admins`, no toca el club ni lee agentDecisions/kpis/demoFeed/demo/recoveries/autoFillRuns, cobros ni
  Clientes; el encargado no sube a nadie a admin; la cantina no se sube a staff; un mail de plataforma sin confirmar
  no pasa ninguna regla.
- Servidor, `node scripts/verify-accesos-servidor.mjs` → antes del arreglo **28 OK, 5 fallas**; después **34 OK,
  0 fallas**. Jugador rechazado en 16 funciones de gestión (reserva de mostrador, hueco, categorías, turnos libres,
  importar, pedidos, agente, demo*, marca*, mailPrueba); encargado rechazado en las de dueño/plataforma y aceptado
  en `huecoVistaPrevia` (control).
- `bash functions/test/run-all.sh` con el arreglo → salida 0 (150 OK, 0 fallas) · `npm run lint` 0 ·
  `cd functions && npx tsc --noEmit` 0 · `npx vite build` 0.
- Salidas y 30 capturas: project files `informes/accesos-2026-12-03/` (A-* cambio de sesión, B-* encargado/cantina,
  C-* celular, D-impostor-antes/después Plataforma).

**Defecto encontrado y arreglado (este PR):** una cuenta NUEVA con el mail de la plataforma sin confirmar era
"plataforma". En el servidor, `esPlataforma` no pedía el mail confirmado en `armapartido-demo` ni en emuladores (y
`mailPrueba` no lo pedía en ningún proyecto): pasaban `marcaPaquete`, `agenteRevisar`, `demoLatido` y `mailPrueba`,
y por `requireClubAdminOrPlatform` también `demoEscenarioCargar`, `demoEjecutar`, `demoWhatsapp`, etc. En la app,
Plataforma se mostraba entera (captura D-impostor-antes). La demo publicada deja crear cuentas con cualquier mail y
ya tiene publicadas esas funciones (HANDOFF de las 07:15): **riesgo real en la demo publicada**, no verificado allí
(no se tocó Firebase real). Arreglo: `esPlataforma` = `admins/{uid}`, o `bernardo@awalabs.com` con mail confirmado,
o en la demo `plataforma@demo.armapartido.com` solo si es el uid de `demo/meta.uids.plataforma`; `mailPrueba` usa
`esPlataforma`; la app exige mail confirmado (o cuenta `@demo.armapartido.com` en DEMO_MODE). T-D17 en DECISIONS,
nota en API_CONTRACTS 2.5. Toca `functions/src/index.ts` (zona de Codex): solo `mailPrueba`, 5 líneas.

**Observaciones sin arreglar (para el hilo de reglas o para Ber):**
1. Cualquier cuenta con mail confirmado crea un club propio y queda de dueña, y puede crearlo ya con `paquete:
   'completo'` y `marca` (saltea la revisión de marcas). Las reglas de update sí lo impiden; falta en create.
2. `memberships` get: cualquiera con sesión lee la membresía de otro aunque no sea visible (ve el rol del encargado).
3. Un admin del club puede nombrar admin a otro (por diseño, para confirmar con Ber cuando haya alta de clubes real).
4. Firestore en memoria: después de cerrar sesión no se limpia la caché local (sin persistencia en disco; las reglas
   igual rigen para lo nuevo). Bajo riesgo; `terminate` + `clearIndexedDbPersistence` si algún día se activa caché en disco.

**Contratos que cambiaron:** quién es "plataforma" (T-D17). Ninguna colección ni callable nueva.
**Quedó a medias / riesgos:** publicar el arreglo en la demo necesita orden de Ber (funciones). Hasta entonces, el
riesgo de arriba sigue en `armapartido-demo` si nadie tiene ya una cuenta con `bernardo@awalabs.com` allí.
**Siguiente para el otro agente:** Codex: revisar el cambio de `mailPrueba`. Hilo de reglas: observación 1.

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
