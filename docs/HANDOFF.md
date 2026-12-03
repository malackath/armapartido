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

## 2026-12-03 07:55 (UY) · Claude Code · rama `claude/project-thread-h1t59i` · PR (ver abajo, hacia `demo/integracion`, sin fusionar)

**Hecho:** T-15 como **propuesta sin publicar** (pedido de Ber del 03/12). Revisión de las reglas publicadas en
`armapartido-demo` (copia en `docs/reglas-demo-rambla/firestore.demo.HOY.rules`): cualquier cuenta con sesión lee y
escribe todo. Propuesta en `docs/reglas-demo-rambla/firestore.demo.rules`, generada con `generar.py` desde
`firestore.rules` + capa DEMO: cuentas de entrada cuentan como mail confirmado; **Los Jacarandás y Club del Parque de
solo lectura para todos** (decisión de Ber 03/12, tarjeta "Solo para mirar"); plataforma sin mail fijo (solo
`admins/{uid}`; la cuenta Equipo de la demo solo lista); `isDemo`/`agent` aceptados en el club y no editables; roles
sin llamadas anidadas; el jugador solo anota su parte `match_share` por Mercado Pago de prueba. Storage: sin cambios
(ya era seguro). Detalle y pendientes en [reglas-demo-rambla/LEEME.md](reglas-demo-rambla/LEEME.md).
`firestore.rules`, `storage.rules` y Firebase **no se tocaron**.

**Pruebas:**
- `bash scripts/reglas/demo-rambla.sh docs/reglas-demo-rambla/resultado-pruebas.md` (emuladores, proyecto
  `demo-armapartido`, puertos 8181/9151/9198/4410/4510, mundo real de la demo) → salida 0:

```
Mundo de demo: 2963 documentos (Los Jacarandás, Club del Parque y Club Rambla Pádel)
FIRESTORE · rol · club · acción → hoy | propuesta (esperado)
OK   1. Sin sesión · Rambla · Leer el club → hoy no | propuesta no
OK   2. Sin sesión · Jacarandás · Leer las reservas → hoy no | propuesta no
OK   3. Sin sesión · Jacarandás · Borrar una cancha → hoy no | propuesta no
OK   4. Cuenta nueva sin confirmar · Su cuenta · Crear su perfil → hoy SÍ | propuesta SÍ
OK   5. Cuenta nueva sin confirmar · Rambla · Sumarse como jugador (sin mail confirmado) → hoy SÍ | propuesta no
OK   6. Cuenta nueva confirmada · Rambla · Leer el club y sus reservas → hoy SÍ | propuesta SÍ
OK   7. Cuenta nueva confirmada · Rambla · Sumarse como jugador → hoy SÍ | propuesta SÍ
OK   8. Cuenta nueva confirmada · Rambla · Sumarse como administrador → hoy SÍ | propuesta no
OK   9. Cuenta nueva confirmada · Jacarandás · Sumarse como jugador → hoy SÍ | propuesta no
OK  10. Cuenta nueva confirmada · Otra persona · Leer el perfil de Martín → hoy SÍ | propuesta no
OK  11. Cuenta nueva confirmada · Plataforma · Darse permisos de plataforma (admins) → hoy SÍ | propuesta no
OK  12. Jugador (Martín) · Su cuenta · Leer y cambiar su nombre → hoy SÍ | propuesta SÍ
OK  13. Jugador (Martín) · Rambla · Ver las reservas del club → hoy SÍ | propuesta SÍ
OK  14. Jugador (Martín) · Rambla · Pedir partido (pedido propio) → hoy SÍ | propuesta SÍ
OK  15. Jugador (Martín) · Rambla · Reservar directo sin pasar por el servidor → hoy SÍ | propuesta no
OK  16. Jugador (Martín) · Rambla · Ver Decisiones de la IA → hoy SÍ | propuesta no
OK  17. Jugador (Martín) · Rambla · Escribir una invitación de Falta uno → hoy SÍ | propuesta no
OK  18. Jugador (Martín) · Rambla · Pagar su parte del partido (Mercado Pago de prueba) → hoy SÍ | propuesta SÍ
OK  19. Jugador (Martín) · Rambla · Anotarse un turno entero como pagado en efectivo → hoy SÍ | propuesta no
OK  20. Jugador (Martín) · Jacarandás · Ver sus reservas → hoy SÍ | propuesta SÍ
OK  21. Jugador (Martín) · Jacarandás · Cancelar su reserva → hoy SÍ | propuesta no
OK  22. Jugador (Martín) · Jacarandás · Pedir partido → hoy SÍ | propuesta no
OK  23. Encargado (Diego) · Rambla · Cargar una reserva del mostrador → hoy SÍ | propuesta SÍ
OK  24. Encargado (Diego) · Rambla · Marcar una reserva como pagada → hoy SÍ | propuesta SÍ
OK  25. Encargado (Diego) · Rambla · Ver el centro de control (indicadores) → hoy SÍ | propuesta SÍ
OK  26. Encargado (Diego) · Rambla · Cambiar precios del club → hoy SÍ | propuesta no
OK  27. Encargado (Diego) · Rambla · Inventar indicadores → hoy SÍ | propuesta no
OK  28. Encargado (Diego) · Jacarandás · Cargar una reserva → hoy SÍ | propuesta no
OK  29. Cantina (Romina) · Jacarandás · Ver los productos → hoy SÍ | propuesta SÍ
OK  30. Cantina (Romina) · Jacarandás · Cobrar una venta de cantina → hoy SÍ | propuesta no
OK  31. Cantina (Romina) · Jacarandás · Descontar stock → hoy SÍ | propuesta no
OK  32. Cantina (Romina) · Rambla · Cobrar (no es del club Rambla) → hoy SÍ | propuesta no
OK  33. Dueña (Sofía) · Rambla · Cambiar el precio base → hoy SÍ | propuesta SÍ
OK  34. Dueña (Sofía) · Rambla · Apagar una cancha → hoy SÍ | propuesta SÍ
OK  35. Dueña (Sofía) · Rambla · Ver Decisiones de la IA → hoy SÍ | propuesta SÍ
OK  36. Dueña (Sofía) · Rambla · Sacarle la marca de demo (isDemo) → hoy SÍ | propuesta no
OK  37. Dueña (Sofía) · Rambla · Escribir Decisiones de la IA → hoy SÍ | propuesta no
OK  38. Dueña (Sofía) · Jacarandás · Ver el club → hoy SÍ | propuesta SÍ
OK  39. Dueña (Sofía) · Jacarandás · Cambiar el precio base → hoy SÍ | propuesta no
OK  40. Dueña (Sofía) · Jacarandás · Bloquear a un jugador → hoy SÍ | propuesta no
OK  41. Dueña (Sofía) · Jacarandás · Activarle la marca de demo (isDemo) para que el agente lo use → hoy SÍ | propuesta no
OK  42. Dueña (Sofía) · Club del Parque · Apagar una cancha → hoy SÍ | propuesta no
OK  43. Plataforma (Equipo) · Todos · Listar los clubes → hoy SÍ | propuesta SÍ
OK  44. Plataforma (Equipo) · Rambla · Cambiar el precio base → hoy SÍ | propuesta no
OK  45. Plataforma (Equipo) · Jacarandás · Cambiar el precio base → hoy SÍ | propuesta no
OK  46. Plataforma (Equipo) · Otra persona · Leer el perfil de Martín → hoy SÍ | propuesta no
OK  47. Jugador (Martín) · Jacarandás · Borrar una cancha → hoy SÍ | propuesta no
OK  48. Cuenta nueva sin confirmar · Jacarandás · Borrar el club entero → hoy SÍ | propuesta no
OK  49. Cuenta nueva sin confirmar · Club del Parque · Borrar el club entero → hoy SÍ | propuesta no
STORAGE · rol · acción → propuesta (esperado)
OK  S1. Sin sesión · Ver el logo de Los Jacarandás (sale en la entrada) → SÍ
OK  S2. Sin sesión · Ver la foto de perfil de Martín → no
OK  S3. Jugador (Martín) · Subir su foto (webp chica) → SÍ
OK  S4. Jugador (Martín) · Subir una foto de más de 300 KB → no
OK  S5. Jugador (Martín) · Cambiar la foto de otro → no
OK  S6. Cuenta nueva confirmada · Subir cualquier archivo fuera de avatars → no
OK  S7. Dueña (Sofía) · Cambiar el logo de Los Jacarandás directo → no
OK  S8. Dueña (Sofía) · Subir el logo de Rambla directo (va por el servidor) → no
OK  S9. Plataforma (Equipo) · Borrar el logo de Los Jacarandás → no
Propuesta: 58 de 58 bien. Hoy en la demo publicada: 29 de 32 cosas que deberían estar prohibidas están PERMITIDAS.
```

- Regresión de la propuesta con las pruebas de reglas que ya existían (mismas pruebas, archivo propuesto):
  `clientes.rules-test.mjs` 40 de 40 · `pareja.rules-test.mjs` 7 de 7 · `registro.rules-test.mjs` 14 de 14 ·
  `sumarse.rules-test.mjs` 11 de 11. (Antes de arreglar el cobro del jugador daba clientes 38 de 40: ver hallazgo 2.)
- Mismas pruebas con `firestore.rules` del repo: 40/40, 7/7, 14/14, 11/11.
- `firestore.rules` del repo con la dueña con mail confirmado guardando el precio de Rambla → niega:
  `Unable to evaluate the expression as the maximum of 1000 expressions to evaluate has been reached. for 'update' @ L631`.
- `npm run lint`: ningún error en los archivos nuevos (los 91 errores que salen son de `functions/` sin
  `node_modules` en esta máquina).

**Contratos que cambiaron:** ninguno (no cambian tipos, colecciones ni callables).

**Quedó a medias / riesgos:** (1) aplicar la propuesta rompe el rearmado automático y el botón "Reiniciar demo" de
Los Jacarandás, que hoy corren en el celular → T-15b (pasarlo al servidor) antes de publicar. (2) Hallazgos en
`firestore.rules` del repo: límite de 1000 expresiones en roles anidados (la dueña no guarda cambios de Rambla) y la
rama de cobros "a nombre propio" que deja anotarse canchas pagadas (las pruebas 25 y 26 de clientes pasaban solo por
el límite) → T-15c. (3) No se recorrieron todas las pantallas contra la propuesta: falta `verify-demo-ia.cjs` y
`verify-roles.cjs` con estas reglas en emuladores (de 8 a 20 h UY; coordinar con el hilo de T-14, que usa los
emuladores de la Mac en ese horario).

**Siguiente para el otro agente:** Codex: revisar la capa DEMO y los hallazgos; T-15b si lo toma. Claude Code: T-15c
y correr las verificaciones de pantallas contra la propuesta; publicar solo con la orden escrita de Ber en este hilo.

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
