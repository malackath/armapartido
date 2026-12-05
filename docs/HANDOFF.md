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

## 2026-12-05 09:15 (UY) · Claude Code · rama `claude/agente-reloj-verificacion` · PR abierto (sin publicar)
**Pedido de Ber (04/12 19:09 UY):** verificar que el agente de canchas vacías funciona desde el reloj del servidor con
la app del club cerrada, y guía de alta de club real.
**Código (contrastado):** `armadoReloj` (Cloud Scheduler, cada 1 min, Montevideo) → `runClock`. El agente (`runAgent`)
corre en los minutos múltiplos de 5; tandas (`runWave`) y cierres cada minuto. Anticipación mínima max(`minLeadMinutes`,
135); tanda hasta 12; separación 60/20/10 min; cierre 2 h antes; silencio 23–8; nunca dos veces la misma hora.
Distinto de "Llenar turnos libres" (9:00 y 14:00, `autoFill`) y del armado que pide un jugador. Detalle y valores
recomendados: `docs/AGENTE_ALTA_CLUB.md`.
**Emuladores, hora inyectada, solo `runClock` (sin Centro de control, latidos ni llamadas manuales):**
`scripts/verify-reloj-agente.mjs` **12/12** (apagado, fuera de franja, pocos candidatos, frecuencia, apertura con 1ra
tanda, sin duplicar horario, 2da tanda, 4 "Me sumo" → 1 sola reserva confirmada, 5to tarde, silencio nocturno, cierre).
Evidencia: project files `informes/agente-reloj-2026-12-04/`.
**Real en `armapartido-demo` (Rambla, config del escenario sin cambios: 8–21 h, horizonte 1 día, máx. 4, mín. 6):**
- Scheduler habilitado; `armadoReloj` 200 en cada minuto, sin errores.
- 05/12 00:00–00:05 UY: el reloj abrió solo 7 búsquedas de ese día (decisiones `trigger: clock`). 0 avisos de noche.
- 8:00 UY: 1ra tanda de todas; siguientes cada 10–20 min hasta agotar candidatos. Martín recibió 2 avisos con push
  enviado (8:00 Cancha 2 11:00; 8:20 Cancha 1 12:30). Recepción en el iPhone: **pendiente de confirmar por Ber**.
- 0 llamadas a `demoLatido`, `agenteRevisar`, `demoEjecutar`, `turnosLibresRevisar` desde las 6:07 UY (Safari del
  Centro de control mandó latidos hasta esa hora).
- Aceptación: los virtuales estaban en "nadie contesta" (config que dejó la prueba push del 04/12). Restaurada a
  `DEFAULT_VIRTUAL` 8:58 UY (el valor anterior no estaba guardado). En el minuto siguiente el reloj procesó las
  respuestas virtuales (simulación, `DEMO_ENV=1`): 11:00 C2 y 12:30 C1 llenas, 1 reserva confirmada cada una, sin
  duplicados. Las aceptaciones son virtuales; todo lo demás lo hizo el reloj.
**Hallazgos:** (1) el agente abre de noche turnos cuyo cierre cae antes de las 8 (el de 8:00 venció sin avisos);
(2) con horizonte 1 día todo se abre a las 00:00 y sale junto a las 8:00; (3) a los invitados que no entraron no les
llega aviso de "se completó" (lo ven al tocar: ventana de estado); (4) el Centro de control dice "cada minuto" y el
agente revisa cada 5; (5) no hay alerta si el reloj deja de correr. Ninguno cambiado (motor de Codex).
**Conclusión:** automatización **confirmada en el servidor** (detección, tandas y cierre sin pantallas); falta solo la
confirmación de Ber de que los push llegaron al iPhone.
**Restaurado:** `demo/config.virtual` = DEFAULT_VIRTUAL. `agent` de Rambla no se tocó. Nada publicado.

---

## 2026-12-04 11:30 (UY) · Claude Code · rama `claude/push-segundo-plano` · PR abierto (sin publicar)
**Publicado antes (orden de Ber en el hilo, 04/12 10:59):** #17 fusionado en `demo/integracion` (`d9d20aa`), funciones
(52 actualizadas) y app (Pages `78aed5e7`) en `armapartido-demo`; VAPID, reglas, índices, DNS, WhatsApp y Resend sin
cambios. Registro en la Mac: `docs/demo-publicaciones.md` y `docs/respaldo-publicacion-2026-12-04/resultados-pruebas-iphone.md`.
**Pruebas reales en el iPhone de Ber (confirmadas por Ber, invitaciones nuevas, Centro de control abierto en la Mac):**
1. App abierta: 1 notificación (1 aviso, 1 envío). OK.
2. iPhone bloqueado: 1 notificación. OK.
3. App en segundo plano: vuelve al frente en Inicio, no abre la invitación. **FALLA** → este PR.
4. App cerrada: abre la invitación centrada con "Me sumo" a la vista. OK.
5. Me sumo: "¡Adentro!" en el iPhone y "Martín Silva se sumó (1/4)" en el Centro de control de la Mac. OK.
6. Aviso viejo (búsqueda completada): muestra el estado. OK, pero Ber pidió que se vea más → ventana (este PR).
**Hecho en este PR:** destino guardado en Cache Storage para la app que vuelve del segundo plano; estado como ventana
con vidrio rojo esmerilado (vista previa aprobada por Ber, "impecable"). Contrato: API_CONTRACTS §2.5c; T-D20.
**Pruebas:** `npx tsx scripts/test-push.ts` 15/15; `node scripts/verify-push-invitacion.cjs` en emuladores 8/8
(suma PI3b volver del segundo plano y PI5b cerrar la ventana); `npm run check` todo OK.
**Pendiente:** publicar con orden de Ber y repetir en el iPhone las pruebas 3 y 6. Tocar un aviso cuya búsqueda ya
no existe (por ejemplo, después de recargar el escenario) abre Armar partido sin estado: menor, solo pasa en la demo.

---

## 2026-12-04 10:55 (UY) · Claude Code · rama `claude/push-iphone-destino` · PR abierto (sin publicar)
**Contexto:** el 04/12 (~09:30) se publicó en `armapartido-demo`, con orden escrita de Ber en el hilo, `demo/integracion`
`7e2324d` (#14, #15 y #16): funciones (`demoReiniciarMuestra` nueva, 51 actualizadas), app con la clave pública de
avisos (VAPID generada ese día) y reglas cerradas de Firestore. Índices y Storage sin cambios. Respaldo de lo anterior
en la Mac (`armapartido/docs/respaldo-publicacion-2026-12-04/`). Ber probó el push en su iPhone y encontró dos problemas.

**Causa 1, dos notificaciones por aviso (con evidencia):** en la base publicada Martín tiene 1 solo documento en
`fcmTokens` (iOS), cada aviso de Rambla está escrito UNA vez en `notifications` y los registros muestran un solo
envío por aviso (ni el reloj ni el agente repitieron). La segunda notificación la creaba el teléfono: con la app
abierta, `App.tsx` (`onNotifications`) veía el aviso nuevo con `pushSent` y llamaba a `showServiceWorkerNotification`.
No se pisaban porque el push usaba como etiqueta el tipo de aviso (el servidor mandaba `tag` solo en
`webpush.notification` y el service worker lo leía de `data`) y la local el id del aviso.
**Arreglo:** la app muestra la notificación local solo si ese dispositivo no tiene push registrado y activo (el cartel
interno sigue); el servidor manda `tag` también en `data` y el service worker usa el id del aviso como etiqueta.

**Causa 2, el toque no abre la invitación:** el link del push era `/?tab=matchmaking&clubId=rambla_padel`, sin la
búsqueda, y la app no leía ningún dato de invitación. Además, con la app abierta (aunque sea en segundo plano), el
service worker de avisos llamaba a `client.navigate()`, que falla porque esa ventana la controla el service worker de
la PWA: solo traía la app al frente en la pantalla en que estaba. Y si la invitación ya no estaba abierta (el
partido se completó), no se mostraba nada.
**Arreglo:** `searchId` en el aviso, en el push y en el link (`&invite=`); el service worker le pasa el destino a la app
abierta por mensaje (`armapartido:abrir`) o la abre en el destino; la app pone esa invitación primero, resaltada y con
"Me sumo" a la vista, o muestra su estado si ya cerró. Contrato: API_CONTRACTS §2.5c; decisión T-D19.

**Pruebas:** `npx tsx scripts/test-push.ts` **14/14** (con el service worker anterior fallan PU11, PU12 y PU14);
`node scripts/verify-push-invitacion.cjs` en emuladores con reglas cerradas, pantalla de iPhone: **6/6** (link del
push con la app cerrada, mensaje del service worker con la app abierta, "Me sumo", "Ya estás en este partido", sin
errores); `npm run check` todo OK (incluye test-push); `cd functions && npm test` **194 OK, salida 0**.
La supresión de la notificación local no se puede probar en emuladores (no hay token de FCM sin red): se valida en el
iPhone.

**Validación pendiente en el iPhone de Ber (después de publicar este PR, con su orden):** un aviso = una notificación
(con la app abierta y con el iPhone bloqueado); tocarla abre la invitación exacta con "Me sumo" a la vista; aceptar se
ve en la Mac (Mostrador); tocar un aviso viejo muestra su estado.

**Otros:** `scripts/abrir-demo-local.sh` levanta la demo en la compu (emuladores con reglas cerradas, siembra y Rambla).
Queda para revisar aparte la prueba del servidor de "Solo mis jugadores" que falla en producción (ningún club demo la
usa; ya estaba publicada).

**Toca zona de Codex:** `functions/src/notify.ts`, `fill.ts`, `guardia.ts` (solo pasar `searchId` y la etiqueta).

---

## 2026-12-04 08:55 (UY) · Claude Code · rama `claude/escenario-rambla-horario` · PR #15 (abierto; unir después del #14)

**Coordinación con Codex:** por pedido de Ber (04/12 08:09) Claude Code toca archivos de la zona de Codex:
`src/demo/escenarios/jugadores.ts` (datos de los virtuales), `functions/test/escenario-hora.emulator.mjs` (nuevo),
`functions/test/run-all.sh`, `functions/test/whatsapp.emulator.mjs` (WA6), `functions/test/agente.emulator.mjs` (AG5)
y `functions/test/harness.ts` (exporta `buildVirtualPlayers`, `virtualAnswer`, `DEFAULT_VIRTUAL`). El motor (`agente.ts`, `fillRules.ts`,
ranking y ventanas) NO se tocó. Codex: revisar el PR.

**Causa confirmada con hora inyectada** (escenario base real + agente real, viernes, lunes y sábado de 8 a 20):
antes **17 de 24** horarios dejaban a Martín en la 1ra tanda. A la mañana la ventana con más gente salía 5ta–6ta (el
motor toma 6ta como centro y Martín, de 5ta, quedaba puesto 13 a 19 con tanda de 12) y a algunas horas salía 3ra–4ta
(Martín afuera). El horario de cada virtual salía al azar, así que a ciertas horas casi no había 5ta.

**Arreglo, primera versión (`77620b6`, REEMPLAZADA):** cambiaba el reparto de categorías a 3/6/11/22/26/16/16.
Ber pidió (04/12 08:26) conservar el reparto acordado en DEMO_PLAN y T-06; quedó descartado.

**Arreglo vigente (solo datos del escenario; reparto de DEMO_PLAN intacto: 4/7/12/18/22/20/17 y 62 % masculino):**
1. Género por categoría (`MASCULINO_POR_CATEGORIA` en `jugadores.ts`): más hombres en 4ta y 5ta y más mujeres en 6ta;
   el total sigue en 62 % (93 de 150). Algunos virtuales cambian de nombre porque cambia su género.
2. Horarios repartidos parejo dentro de cada categoría y género (mismas proporciones de perfiles).
3. El turno vacío del guion (`targetSlot` en `rambla.ts`) es el primero, después de las 2 h 30, en el que al menos
   `GENTE_TURNO_GUION` = 16 virtuales hombres de 4ta o 5ta pueden a esa hora. A media tarde de un día de semana casi
   nadie puede y la ventana del motor dependía de quién ya jugaba en las otras canchas.
4. "No contesta nunca" exactamente 10 % (15 de 150, DEMO_PLAN §4), repartido parejo por categoría y género con la
   misma tirada (`SILENT_SHARE`). Antes salían 17 y 5ta masculino tenía 5 de 24: la 1ra tanda de Martín traía 3 o 4
   que nunca contestan y el partido a veces no se completaba (así falló AG5 en la suite del commit `09ed7a8`).
Martín sigue en 5ta y el motor elige solo. Resultado por hora: **24 de 24**: Martín en la 1ra tanda (puesto 1 a 6,
tanda de 12) y chance de completar con la 1ra tanda entre 88 y 100 % (se estima con 2000 ids de búsqueda; mínimo
pedido 85 %; el resto es el azar propio de la simulación y lo completa la 2da tanda a los 10–20 min).

**AG5 era una prueba que dependía del azar:** las respuestas de los virtuales dependen del id de la búsqueda
(`makeId`, al azar en cada corrida). AG5 miraba 10 min y la 2da tanda llega a los 20; ahora mira 30 min, como el reloj.

**T-06:** el reparto de categorías (±2 pp), el 62 % masculino y el 10 % que no contesta quedan como en DEMO_PLAN; lo
nuevo es cómo se reparten dentro del club (género por categoría, horarios y mudos parejos por grupo).

**Arreglo del ensayo:** `verify-demo-ia.cjs` toca el "Me sumo" de la invitación de la Cancha 3 (antes el primero de
la pantalla, que podía ser el del suplente de mañana).

**Historial, primera versión del arreglo — ensayos con reglas cerradas y hora real (commit `77620b6`, reemplazado):** emuladores `demo-armapartido` con
`firebase.demo-cerrada.json`, siembra con Admin SDK 08:19:59, escenario base recargado antes de cada corrida.
Corrida 1 08:20:08–08:21:24 **10/10**; corrida 2 08:21:30–08:22:43 **10/10**. `check-demo-datos.mjs` después de
cada una: 791 reservas vivas, **0** canchas y **0** jugadores con reservas que se pisan. Otras pruebas: escenario
por hora 24/24; `cd functions && npm test` 193 OK + WA6 (premisa, arreglada; `whatsapp.emulator.mjs` 15/15 al
re-correrlo); `npm run check` todo OK. Evidencias: project files `informes/integracion-2026-12-04/ensayos-rambla-2/`
(resumen, salidas, capturas) y `ensayos-rambla/diagnostico-antes.txt` / `diagnostico-despues.txt`.

**Ensayos vigentes — commit `7a3575d`, reglas cerradas y hora real:** emuladores `demo-armapartido` con
`firebase.demo-cerrada.json`, siembra con Admin SDK 08:47:20, escenario base recargado antes de cada corrida (turno
del guion: hoy 12:30, Cancha 3). Corrida 1 08:47:31–08:48:41 **10/10**; corrida 2 08:48:48–08:50:08 **10/10**.
`check-demo-datos.mjs` después de cada una: 791 reservas vivas, **0** canchas y **0** jugadores con reservas que se
pisan. `cd functions && npm test` **194 OK, salida 0** (incluye escenario por hora 24/24); `npm run check` todo OK.
Evidencias: project files `informes/integracion-2026-12-04/ensayos-rambla-3/`.

**Dependencia con el PR #14:** esta rama sale de `claude/T-15b-reinicio-servidor` (los ensayos con reglas cerradas
necesitan la siembra con Admin SDK de T-15b). Unir después del #14; hasta entonces el PR muestra también sus commits.

---

## 2026-12-04 08:20 (UY) · Claude Code · rama `claude/T-15b-reinicio-servidor` · PR #14 (abierto; NO listo)

**Ensayos de Rambla con reglas cerradas (punto 5 de la revisión de Ber), commit probado `40c2fce`:**
- Emuladores `demo-armapartido` con `firebase.demo-cerrada.json`; demo sembrada con el Admin SDK 08:01:04; escenario
  base recargado antes de cada corrida.
- Corrida 1 08:01:16–08:02:47: `verify-demo-ia.cjs` **9/10** (FALLA 4: "Me sumo" no dejó a Martín en el partido en
  30 s). `check-demo-datos.mjs`: 791 reservas vivas, 0 canchas y 0 jugadores con reservas que se pisan.
- Corrida 2 08:02:53–08:05:05: **8/10** (FALLA 3: a Martín no le llegó la invitación en 60 s; FALLA 4 por eso).
  `check-demo-datos.mjs`: 791 reservas vivas, 0 y 0.
- Causa (no son las reglas): a las 8:01 la cancha objetivo es las 11:00 y la ventana de categorías sale 5ta–6ta;
  el motor toma como centro la 6ta (`Math.round(5.5)`), así que los 13 de 6ta van antes que Martín (5ta, puesto 14) y
  la 1ra tanda es de 12. El 03/12 a las 16:34 pasó 10/10 dos veces. La demo depende de la hora del día.
- Evidencias: project files `informes/integracion-2026-12-04/ensayos-rambla/` (resumen, salidas, capturas).

**Pendiente:** decisión de Ber (repetir a la tarde o arreglar el escenario). Tarea sugerida para Codex: que el
escenario base deje a Martín en la 1ra tanda a cualquier hora de 8 a 20 (motor o `src/demo/escenarios/rambla.ts`).

---

## 2026-12-04 04:00 (UY) · Claude Code · rama `claude/T-15b-reinicio-servidor` · PR #14 (abierto, sin fusionar ni publicar)

Revisión de Ber al PR #14 (04/12 03:25 UY), puntos 1 a 4 y 6:
- **Candado con dueño** (`functions/src/muestra.ts`): cada ejecución toma `demo/meta.refreshToken` + `refreshUntil`
  (10 min, más que la callable de 300 s y el reloj de 60 s) y lo renueva antes de cada lote. Solo el dueño lo suelta,
  al terminar (junto con `resetAt`) o al fallar. Una ejecución vieja que encuentra otro token corta (`CandadoPerdido`)
  sin tocar el candado nuevo; la callable lo responde como `ocupado`.
- **Entorno**: `reiniciarMuestra` exige `entornoDeMuestra()` en su primera línea: cubre la callable, el reloj, el arnés
  y `seed-demo` (que en emuladores pone `DEMO_ENV=1`).
- **Puesta en hora sin forzar**: documentado en API_CONTRACTS §2.5b y T-D18 por qué cualquier cuenta con sesión puede
  pedirla (no elige clubes ni rutas; solo `forzar === true` cuenta).
- Pruebas nuevas MU13–MU19: entorno (callable y entrada interna), dos pedidos a la vez, ejecución larga (más de 3 y
  5 min), falla durante la carga, ejecución vieja contra una nueva, entradas con `clubId`/`ruta`/`path` ignoradas y
  Rambla intacta, sin sesión.

**Pruebas:** `cd functions && npm test` → salida 0, **170 OK, 0 FALLA** (Muestra 19/19) · `npm run check` → todo OK ·
con reglas cerradas, demo sembrada y Rambla base: `verify-muestra-reglas.cjs` **11/11**. Evidencias: project files
`informes/integracion-2026-12-04/revision-ber/`.

**Pendiente:** punto 5, dos ensayos completos de `verify-demo-ia.cjs` con reglas cerradas (solo de 8 a 20 h UY),
programados para las 8:10 del 04/12; después de cada uno, `check-demo-datos.mjs` (reservas y jugadores sin choques).

---

## 2026-12-04 00:00 (UY) · Claude Code · rama `claude/T-15b-reinicio-servidor` · PR de T-15b a demo/integracion (sin publicar)

Pedido de Ber (03/12 22:25 UY): fusionar #6 → #9 → #8 → #13 → #12 → #11 → #5 → #10 en `demo/integracion`, verificar y
seguir con T-15b en una rama nueva. Nada publicado; no se tocó Firebase real, Cloudflare, DNS, Resend, WhatsApp ni main.

**Integración (merge por la API de GitHub, uno por uno, cada uno confirmado antes del siguiente):** #6 `f6df3dc` ·
#9 `57897fc` · #8 `22e2267` · #13 `4945dac` · #12 `bfb4efd` · #11 `d3f08dc` · #5: GitHub respondió 405 "Pull Request
has merge conflicts" (sus conflictos estaban resueltos dentro de #10) → se fusionó #10 `1405ac3` y GitHub marcó #5 como
fusionado (su punta `f4d5ba9` está en #10). **HEAD de demo/integracion = `1405ac3`**, mismo árbol que el conjunto
probado el 03/12 (`git diff 157bf8e 1405ac3` vacío). Registro: project files `informes/integracion-2026-12-04/fusiones.txt`.

**Falla encontrada en la integración:** `npm run check` sobre `1405ac3` falla en lint: `scripts/reglas/demo-rambla.rules-test.ts`
importa `@firebase/rules-unit-testing`, que no está en el repo (se instala aparte). El "todo OK" del 03/12 tenía ese
paquete enlazado a mano en node_modules; corrijo lo dicho ese día. Arreglo en esta rama: `tsconfig.json` excluye
`scripts/reglas` (esas pruebas corren con su propio script). `cd functions && npm test` sobre la integración: 151 OK.

**T-15b hecho (zona de Codex tocada, avisado acá):** `functions/src/muestra.ts` (nuevo), `functions/src/index.ts`
(callable `demoReiniciarMuestra` y el reloj llama `reiniciarMuestra` en el entorno de demo), `functions/test/harness.ts`,
`functions/test/muestra.emulator.mjs` (MU1–MU13) y `run-all.sh`. Contrato en API_CONTRACTS §2.5b, decisión T-D18.
Cliente: `AuthScreen` (al entrar llama `demoPonerMuestraEnHora`), `App.tsx` ("Reiniciar demo" llama al servidor),
`resetDemo.ts` sin `refreshDemoIfStale`, `seed-demo.ts` en emuladores escribe la muestra con el Admin SDK,
`firebase.demo-cerrada.json` (emuladores con las reglas de la propuesta). Arreglo que destaparon las reglas cerradas:
el Mostrador se suscribía a `monthlyReports` (solo admin) y el encargado veía un error de permisos en la consola; ahora
no se suscribe (`useClubOps(club.id, false, false)`).

**Pruebas (nube de Claude, emuladores `demo-armapartido`):**
- `npm run check` → todo OK (salida 0).
- `cd functions && npm test` → salida 0, 164 OK (151 de antes + MU1–MU13).
- Con las reglas cerradas (`firebase.demo-cerrada.json`), demo sembrada con el Admin SDK y Rambla base:
  `verify-muestra-reglas.cjs` **11/11** (celular sin escribir `demo/meta` ni el club, reinicio manual de dueña y Equipo,
  jugador rechazado, puesta en hora al entrar desde la pantalla real, botón "Reiniciar demo"), `verify-accesos-servidor.mjs`
  **43/43**, `verify-accesos.cjs` **27/27**, `verify-instalaciones.cjs` **23/23**, `verify-sync-rambla.cjs` **37/37**.
- Salidas: project files `informes/integracion-2026-12-04/`.

**Quedó a medias / riesgos:** el ensayo con la IA de Rambla (`verify-demo-ia.cjs`) solo corre de 8 a 20 h UY; queda
para las 8:10 del 04/12. El reloj programado no corre en el emulador sin pubsub: su camino está cubierto por MU12
(llamando a la función directo). La demo publicada sigue con reglas abiertas y el riesgo de plataforma (T-D17) hasta
que Ber ordene publicar funciones + reglas.

**Siguiente para el otro agente:** Codex: revisar `functions/src/muestra.ts` (zona tuya) en el PR de T-15b.

---

## 2026-12-03 16:45 (UY) · Claude Code · rama `claude/docs-estado-arquitectura` · PR #10 = conjunto de todos los PR (sin unir, sin publicar)

Pedido de Ber (03/12 15:52): corregir el PR #13 y preparar la integración de #6, #9, #8, #13, #12, #11, #5 y #10 sin
fusionar, sin rebase ni force-push, sin publicar ni tocar Firebase, Cloudflare, WhatsApp ni servicios publicados.

**Cadena de merges (cada PR trae a los anteriores):** #6 (sin cambios) → #9 une #6 y saca la exclusión de
`test-caja.ts` → #8 une #9 → #13 une #8 → #12 une #13 → #11 une #12 → #10 une #5 y #11. Al unir en ese orden, cada PR
muestra solo lo suyo. Conflictos resueltos: `docs/HANDOFF.md` en todos (se quedan todas las entradas, por fecha;
comprobado que no se perdió ningún renglón de ningún lado), `docs/TASK_BOARD.md` en #11 y #10, `src/App.tsx` en #12
(se descarta su `ownMembership` y queda la de #8). Arreglos hechos al integrar: en #13, la vuelta a Inicio espera la
decisión de Plataforma; en #11, `.gitattributes` para que `git diff --check` no marque la diferencia guardada de reglas.

**Pruebas sobre el conjunto (`8f4665c` + esta entrada; nube de Claude, emuladores `demo-armapartido`):**
- `npm run check` → todo OK (diff check, lint, tsc y build de funciones, build de la app, 12 pruebas puras con
  `test-caja.ts` y `test-plataforma.ts`).
- `cd functions && npm test` → salida 0: **151 OK, 0 FALLA** (agente 12/12 con AG12, WhatsApp 15/15).
- Reglas `accesos.rules-test.mjs` → **44 de 44**; `riesgo-reglas-abiertas.rules-test.mjs` → 2 de 2 pasos del ataque
  funcionan con reglas abiertas (riesgo de lo publicado). Propuesta de la demo `demo-rambla.sh` → **66 de 66** (en #11,
  mismas reglas).
- Con la demo sembrada y Rambla base: `verify-accesos-servidor.mjs` **43 OK, 0 fallas** · `verify-accesos.cjs`
  **27 OK, 0 fallas** · `verify-instalaciones.cjs` **23 OK, 0 fallas** · `verify-sync-rambla.cjs` **37 OK, 0 fallas**.
- Ensayo completo `verify-demo-ia.cjs` dos veces seguidas, recargando el escenario entre corridas: corrida 1
  16:34:32–16:35:52 **10/10**, corrida 2 16:36:06–16:37:39 **10/10**; después de cada una
  `check-demo-datos.mjs`: 805 reservas vivas, 0 canchas ni jugadores con reservas que se pisan.
- Salidas y capturas: project files `informes/integracion-2026-12-03/conjunto/`.

**Lo que estas pruebas NO prueban:** instalación ni push en un iPhone o una Mac reales (las "instalaciones" son una
ventana de 390 px y 1440 px), WhatsApp conectado, ni nada publicado.
**Riesgo que sigue en lo publicado:** reglas abiertas en `armapartido-demo` (cualquiera se puede dar plataforma
escribiendo `admins` o `demo/meta`) y funciones viejas que aceptan el mail de plataforma sin confirmar. Se resuelve
publicando funciones (#13) y reglas (#11, después de T-15b) con orden de Ber.
**Contratos que cambiaron:** T-D17 ampliada y API_CONTRACTS 2.5 (#13); regla de lectura de `demo/meta`.
**Siguiente:** Ber aprueba y une en el orden de arriba. Codex: revisar `functions/src/demo.ts` (segunda pasada, #8) y
`mailPrueba` (#13).

## 2026-12-03 17:55 (UY) · Claude Code · rama `claude/project-thread-h1t59i` · PR #11 (propuesta local, sin publicar, sin unir)

**Integración:** se unió `claude/project-thread-lkrs28` (PR #12, que trae #13, #8, #9 y #6). Conflictos resueltos:
`docs/HANDOFF.md` (todas las entradas) y `docs/TASK_BOARD.md` (T-14 hecho por #8; T-15/15b/15c de este PR).
Necesita: #6, #9, #8, #13 y #12 antes.
**Hecho:** `generar.py` vuelve a armar la propuesta desde el `firestore.rules` del PR #13 (trae `match /demo/{docId}`
de solo lectura). La cuenta Equipo lista como plataforma solo si su uid es `demo/meta.uids.plataforma` (como
`esPlataforma`). 8 casos nuevos (47–54): un jugador, la cuenta Equipo o una cuenta con el mail de Equipo y otro uid no
crean `admins/{uid}` ni cambian `demo/meta`; con sesión se lee `demo/meta`. LEEME: fuentes de autorización (3b) y
tabla de compatibilidad con las demos que existen (Rambla anda; el reinicio de Los Jacarandás desde el celular y
`seed-demo.ts` contra la demo real dejan de andar hasta T-15b).
**Pruebas:** `bash scripts/reglas/demo-rambla.sh docs/reglas-demo-rambla/resultado-pruebas.md` (emuladores, puertos
8181/9198) → **Propuesta: 66 de 66 bien. Hoy en la demo publicada: 35 de 38 cosas que deberían estar prohibidas están
PERMITIDAS** (entre ellas, crearse `admins` y cambiar `demo/meta`). Se usó `@firebase/rules-unit-testing` 6.0.0
fuera del repo (sin agregar dependencias). Salida: project files `informes/integracion-2026-12-03/pr11-reglas/`.
**Riesgo que sigue:** nada publicado. Las reglas abiertas siguen en `armapartido-demo` hasta que Ber lo ordene.

## 2026-12-03 17:30 (UY) · Claude Code · rama `claude/project-thread-lkrs28` · PR #12 (preparado para integrar, sin unir)

**Integración:** se unió `claude/project-thread-sy55bm` (PR #13, que trae #8, #9 y #6). Conflictos resueltos:
`src/App.tsx` (se descartó la lectura propia `ownMembership` de este PR y queda la de #8, más completa: atada a club y
cuenta, se limpia al cambiar de sesión y bloquea la gestión hasta saber el rol; + la regla de plataforma de #13) y
`docs/HANDOFF.md` (todas las entradas, por fecha). Este PR queda con `scripts/verify-sync-rambla.cjs` y su HANDOFF.
Necesita: #6, #9, #8 y #13 antes.
**Pruebas:** `node scripts/verify-sync-rambla.cjs http://127.0.0.1:5173 <carpeta>` sobre el resultado combinado
(emuladores, demo sembrada y Rambla base recargada a la hora actual) → **37 OK, 0 fallas**. Salida en project files
`informes/integracion-2026-12-03/pr12-sync/`.
**Contratos que cambiaron:** ninguno.

## 2026-12-03 17:05 (UY) · Claude Code · rama `claude/T-14-instalaciones` · PR #8 (preparado para integrar, sin unir)

**Integración:** se unió (merge, sin rebase) `claude/project-thread-rnsn6s` (PR #9, que ya trae el PR #6). Conflicto
resuelto: `docs/HANDOFF.md` (se quedan todas las entradas, por fecha). Necesita: #6 y #9 antes.

**Revisión de la segunda pasada de borrado en `loadScenario` (`functions/src/demo.ts`, zona de Codex, pedido de Ber):**
- Por qué existe: en el ensayo, un "Me sumo" virtual de la corrida anterior que estaba en vuelo dejó, mientras se
  escribía el mundo nuevo, una reserva retenida huérfana con Martín (Cancha 2 21:30). La primera pasada no la ve
  porque lista el club ANTES de escribir; después Martín figuraba ocupado y WhatsApp contestaba "Ya tenés un partido".
- Problema encontrado al revisarla: tal como estaba, la segunda pasada borraba TODO lo que no fuera del mundo nuevo,
  también lo que otro proceso (reloj, latido de virtuales) creara sobre la carga nueva entre la escritura y esa lista.
  Comprobado: sin el tope, AG12 falla con "se borró un documento creado después de la carga nueva".
- Arreglo: guarda la hora de Firestore en que terminó de escribirse el mundo nuevo (`writeTime` del último lote) y la
  segunda pasada borra solo documentos que no son del mundo nuevo Y fueron creados antes de esa hora. Lo del mundo
  nuevo nunca se borra (`keep`). `_pruebas` solo lo usa el arnés; la callable pasa campos fijos.
- Prueba nueva AG12 en `functions/test/agente.emulator.mjs`: una reserva creada antes del último lote (huérfana) se
  borra; una creada después de escribir se queda; canchas, membresías, reservas, clientes, turnos fijos y resultados
  quedan iguales que con la misma carga en AG10. Resultado `node functions/test/agente.emulator.mjs` → **12 OK, 0
  fallas**. Sin la segunda pasada AG12 falla ("quedó la reserva huérfana"); sin el tope de hora también ("se borró un
  documento creado después").
- Límite que queda: un proceso viejo que MODIFIQUE (no cree) un documento del mundo nuevo durante la carga no se
  deshace; no se vio en los ensayos.

**Pruebas:** `npm run check` (con test-caja incluida) en la entrada del conjunto.
**Contratos que cambiaron:** ninguno (parámetro interno opcional de `loadScenario`).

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

## 2026-12-03 08:30 (UY) · Claude Code · rama `claude/T-14-instalaciones` · PR #8 a `demo/integracion` (sin unir)

Ensayo local de la demo pedido por Ber (03/12 07:22 y 07:24): solo emuladores `demo-armapartido`, entre 8 y 20 h UY,
dos corridas de `verify-demo-ia.cjs` desde una base recién cargada, reiniciando el escenario entre corridas. **No
prueba push real, instalación en iPhone, WhatsApp conectado ni la demo publicada** (el "iPhone" es una ventana de
390 px; WhatsApp es el probador del centro de control).

**Intento en la Mac sobre `demo/integracion` (8718892), carpeta `demo-build` — FALLÓ, ensayo no aprobado:**
- 08:03:38: `Cannot find module 'playwright'` (no está en el repo). Sin instalar nada, se usó el de
  `~/Projects/armapartido/demo-verificacion` con `NODE_PATH`.
- Corrida 1, 08:04:36–08:05:21 → **FALLA en la preparación** (`verify-demo-ia.cjs:61`, espera
  `[data-testid=centro-de-control]`, timeout 30 s): con la base recién sembrada `clubs/rambla_padel` no existe
  (`seed-demo.ts` solo trae Los Jacarandás y Club del Parque); la dueña cae en Los Jacarandás y el centro de control
  no aparece. Corrida 2 no se hizo. Evidencia en la Mac: `~/Projects/armapartido/ensayo-demo-2026-12-03/_corrida-1-fallida`
  y `handoff-corrida-fallida.diff`.

**Arreglos (commit a3c27bd):**
- `verify-demo-ia.cjs`: en emuladores, si Rambla no existe lo crea con `demoEscenarioCargar` entrando como la dueña;
  espera a que termine esa carga (antes podía confundirse con el "Escenario cargado" anterior); abre el "Ver por qué"
  de la Cancha 3; reconoce "Tu(s) próximo(s) partido(s)"; guarda `falla-*.png` de las dos pantallas si un paso falla.
- `functions/src/demo.ts` `loadScenario`: segunda pasada de borrado. En la nube, la 2da corrida seguida fallaba en el
  paso 1 ("Ya tenés un partido a esa hora"): un Me sumo virtual en vuelo de la corrida anterior dejaba una reserva
  retenida huérfana con Martín en Cancha 2 21:30.
- Nube: `bash functions/test/run-all.sh` con emuladores → salida 0 (WhatsApp 15/15); dos corridas seguidas 10/10.

**Ensayo en la Mac con el arreglo (copia aparte `~/Projects/armapartido/ensayo-pr8` en a3c27bd, dependencias enlazadas
a las de demo-build, base de cero con `seed-demo.ts`, 1432 documentos):**

Corrida 1 — 08:24:09 a 08:25:30 UY, salida 0 → **10/10 OK**
```
Rambla no existe en esta base: lo creo con demoEscenarioCargar (escenario base) en los emuladores.
Rambla creado: 1541 documentos.
OK    8. La IA detecta la cancha vacía y abre la búsqueda (decisión con explicación)
OK    2. La IA revisa horarios y elige jugadores compatibles (candidatos en orden, excluidos con motivo)
OK    3. La IA manda las invitaciones (1ra tanda) y le llega a Martín en el iPhone
OK    4. Martín confirma con "Me sumo" (gana el lugar de verdad)
OK    5. Se completa con jugadores virtuales y la cancha queda reservada (candado contra duplicados)
OK    6. El calendario del club se actualiza (Mostrador muestra la Cancha 3 reservada)
OK    7. Un jugador cancela y la IA busca suplente
OK    1. El jugador pide partido por WhatsApp (probador) y la IA arma la Cancha 2 a las 21:30
OK    9. La dueña supervisa la IA: Decisiones de la IA y Panel en vivo en el Admin
OK    10. Martín ve sus partidos en el iPhone (el de la Cancha 3 y el pedido por WhatsApp)
```
`check-demo-datos.mjs`: 808 reservas vivas, 0 canchas que se pisan, 0 jugadores en dos reservas que se pisan;
indicadores: ocupación 91 %, 1 partido generado, 33 avisos, 6 se sumaron, llenado 100 %, mediana 38 s, 4 decisiones.

Corrida 2 — 08:25:40 a 08:26:47 UY, salida 0, el script recargó el escenario base al empezar → **10/10 OK** (mismos 10
pasos). `check-demo-datos.mjs`: 808 reservas vivas, 0 y 0 cruces; mismos indicadores salvo mediana 44 s.

Capturas (las 10 de cada corrida, sin `falla-*.png`): Mac `~/Projects/armapartido/ensayo-demo-2026-12-03/ensayo-1` y
`ensayo-2`; las de la nube en project files `informes/instalaciones-2026-12-03/ensayo-nube-4` y `-5`. La de
"10-mis-partidos" de la Mac no mostraba los partidos (quedan más abajo): desde este commit se saca en página completa.

`demo-build` quedó como al empezar salvo `dev-dist/sw.js` (Vite lo reescribe al arrancar). Nada publicado ni fusionado.

**Pendiente:** OK de Ber a los íconos y al PR #8; para repetir el ensayo sin `NODE_PATH`, sumar Playwright al proyecto
(decisión de dependencias); publicar con orden escrita (T-25); `test-caja` (T-00).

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

## 2026-12-03 07:30 (UY) · Claude Code · rama `claude/project-thread-rnsn6s` · PR hacia `demo/integracion`

**Hecho:** T-04. `npm run check` (script nuevo en `package.json` que llama a `scripts/check.sh`, sin dependencias
nuevas). Corre en orden, sigue aunque un paso falle y al final da un resumen; sale con 1 si algo falló:
`git diff --check` (lo no confirmado y los commits desde `origin/demo/integracion`) · `npm run lint` ·
`functions: npm run typecheck` · `functions: npm run build` · `npx vite build` · cada `scripts/test-*.ts` con
`npx tsx` (`test-clientes.ts` escribe su planilla en una carpeta temporal que se borra). Una prueba pura nueva
`scripts/test-*.ts` entra sola. Plantilla de PR en `.github/pull_request_template.md` con la checklist de AGENTS.md §5.
Funciona con el bash 3.2 de la Mac.

**Excluido, con motivo:** `scripts/test-caja.ts` (falla conocida T-00: busca `demo_rec_7`, el anulado es
`demo_rec_9`). Está en la lista `EXCLUIDAS` de `scripts/check.sh` y el resumen lo muestra como `EXCL.`; al cerrar
T-00 hay que sacarlo de esa lista. No están (a propósito): `cd functions && npm test` (emuladores, Java 21, puertos)
y `scripts/verify-*.cjs` (navegador + demo o emuladores).

**Pruebas:** `npm run check` en la nube → salida 0, 18 s:
```
OK     git diff --check (0 s)
OK     lint de la app (tsc) (2 s)
OK     tipos de las funciones (tsc) (5 s)
OK     build de las funciones (esbuild) (0 s)
OK     build de la app (vite) (4 s)
EXCL.  scripts/test-caja.ts: falla conocida T-00: ...
OK     prueba pura scripts/test-clientes.ts … test-sumarse.ts (9 de 9)
Resultado: todo OK.
```
Control de que detecta fallas: con un espacio sobrante en un archivo → `FALLA git diff --check` y salida 1.
`cd functions && npm test` no se corrió (no se tocó nada de funciones ni de la app).

**Contratos que cambiaron:** ninguno. `package.json`: solo el script `check` (archivo compartido, AGENTS.md §4).

**Quedó a medias / riesgos:** nada. Sin CI (R-08): GitHub Actions solo si Ber lo aprueba.

**Siguiente para el otro agente:** Codex: al hacer T-00, sacar `test-caja.ts` de `EXCLUIDAS`. Ambos: pegar el
resumen de `npm run check` en cada PR.

## 2026-12-03 07:15 (UY) · Claude Code · rama `claude/T-14-instalaciones` · PR #8 a `demo/integracion` (sin unir)

Pedido de Ber del 03/12 06:46 y 07:11 (plan de 3 horas, sin publicar ni fusionar). Reemplaza al PR #7 (cerrado sin unir).

**Hecho:**
- PR limpio: rama `claude/T-14-instalaciones` desde `origin/demo/integracion` (8718892) con solo el commit de T-14/T-33
  (`95b643c`, cherry-pick `881192c`), más `6bc74e7` (membresía) y `62d4c74` (revisión de datos). No usa el PR #3.
- Membresía propia (`App.tsx`): el estado guarda `clubId` y `uid`, se borra al cambiar cualquiera de los dos y solo
  cuenta si coinciden; la lista de membresías solo cuenta si coincide club y cuenta. Mostrador, Admin, Control,
  Cantina, Plataforma y la barra "Estás en la gestión del club" no se muestran hasta confirmar el rol de esta cuenta
  en este club; sin rol vuelve a Inicio. Antes, un jugador con `?tab=staff` veía esa barra unos 150 ms (sin datos).
  Los permisos reales siguen en reglas y servidor (sin cambios).
- `scripts/verify-instalaciones.cjs` suma íconos (192, 512, maskable, apple-touch: existen, son PNG y tienen la medida),
  cambio de sesión dueña o encargado → cerrar sesión → jugador mirando la pantalla cada 150 ms, y jugador con cada
  `?tab=` de gestión.
- `scripts/check-demo-datos.mjs`: reservas que se pisan (por cancha y por jugador) e indicadores de Rambla en el emulador.

**Pruebas (en la nube de Claude, emuladores `demo-armapartido`, escenario base de Rambla):**
- `node scripts/verify-instalaciones.cjs http://127.0.0.1:5173 <carpeta>` → **23 OK, 0 fallas**, dos corridas seguidas.
  Salida completa y capturas 390/1440 px: project files `informes/instalaciones-2026-12-03/`. **No prueba instalación
  ni push en un iPhone real**: el "iPhone" es una ventana de 390 px con agente de Safari y los dominios se simulan.
- `npm run lint` → 0 · `cd functions && npx tsc --noEmit` → 0 · `npm run build` (funciones) → 0 · `npx vite build` → 0 ·
  `npx tsx scripts/test-demo-agente.ts` → 41 OK, 0 fallas · `npx tsx scripts/test-conversacion.ts` → 12/12 ·
  `git diff --check origin/demo/integracion...HEAD` → sin errores.
- `npx tsx scripts/test-caja.ts` → **falla** en "el anulado no cuenta" (`test-caja.ts:140`): es T-00 (busca `demo_rec_7`),
  igual que antes de este trabajo; no se tocó.
- `node ../../scripts/check-demo-datos.mjs` (desde `functions/test`) → 807 reservas vivas, 0 canchas con reservas que se
  pisan, 0 jugadores en dos reservas que se pisan.

**Publicación parcial de esta mañana (solo evidencia disponible, sin consultar nada externo nuevo):**
- Autorización: Ber escribió en el hilo del trabajo, 03/12 06:13 UY: "OK, publicá la demo de Club Rambla Pádel en
  rambla.armapartido.com y club-demo.armapartido.com y corré la prueba de los 10 escenarios".
- Ejecución: Claude Code la arrancó en la Mac de Ber con Remote Control hacia las 06:15 y la frenó hacia las 06:22,
  cuando llegó el pedido de Ber "Continuá … sin publicar nada".
- Qué quedó publicado (revisión en solo lectura de la Mac a las 06:25): en Firebase `armapartido-demo` se CREARON
  `agenteRevisar`, `demoAvisoPrueba`, `demoCancelar`, `demoConfigGuardar`, `demoEjecutar`, `demoEscenarioCargar`,
  `demoForzarRespuesta`, `demoLatido` y `demoWhatsapp`, y se ACTUALIZARON las existentes (armadoBuscar, armadoReloj,
  etc.) a `demo/integracion` 8718892, con `DEMO_ENV=1` en `demo-build/functions/.env` (modificado 06:16).
  `whatsappCodigo` aparece publicada. Hubo intentos fallidos antes ("No function matches given --only filters" y un 403
  de Compute Engine API). `waEntrada` no (no se exporta sin `WHATSAPP=1`).
- Qué NO se publicó: Pages (rambla y demo siguen con `assets/index-C2QVrjGR.js`, último deploy hace una semana, 45ac840),
  reglas e índices de Firestore (no hay evidencia de que se subieran), el club Rambla (no se cargó el escenario),
  WhatsApp real, VAPID.
- Decisión de Ber (06:28): dejar esas funciones como están. `demo-build` en la Mac quedó en `demo/integracion`.

**Pendiente:** OK de Ber a los íconos; publicar con orden escrita (T-25); probar instalar en iPhone y Mac reales;
T-00 (test-caja, Codex); desde las 08:00 el ensayo local de `verify-demo-ia.cjs` dos veces (resultado en la próxima
entrada).

---

## 2026-12-03 06:45 (UY) · Claude Code · rama `claude/project-thread-dzlem4` · PR #7 (cerrado sin unir, reemplazado por #8)

T-14/T-33: dos instalaciones separadas sobre el mismo motor y los mismos datos (pedido de Ber del 03/12, "sin publicar nada").

**Hecho:**
- `public/clubes/rambla/` (jugador): "Rambla · Armá Partido", corto "Rambla", ícono RP sobre #0a5761 con "ARMÁ PARTIDO";
  `id` y `start_url` `/?club=rambla`, `scope` `/` → entra a Inicio.
- `public/clubes/clubdemo/` (compu del club): "Armá Partido Club", corto "AP Club", ícono AP sobre #172123 con "CLUB";
  `id` y `start_url` `/?tab=staff`, `scope` `/` → entra al Mostrador.
- Selección del manifiesto: `index.html` usa la clave sin alias (club-demo → `clubdemo`) para manifiesto, ícono del iPhone
  y nombre bajo el ícono; el club sigue siendo Rambla (`clubdemo` → `rambla`). `appKeyFrom`/`currentAppKey` en
  `src/lib/appDelClub.ts`; `App.tsx` pone de título "Armá Partido Club" en club-demo.
- Instalar no da permisos: si la cuenta no tiene el rol de la pantalla pedida (`staff`, `admin`, `control`, `cantina`,
  `platform`), vuelve a Inicio (antes quedaba en blanco). Los permisos siguen en las reglas.
- Arreglo encontrado al probar: el encargado (Diego) no podía abrir el Mostrador de Rambla porque su membresía tiene
  `isDiscoverable: false` y la app solo leía las visibles. Ahora `subscribeMyMembership` lee la propia aparte. No se
  tocó `rambla.ts` (zona Codex).
- Con una pantalla en la dirección (`?tab=`), el "Entrar como…" de la demo ya no la pisa con su pantalla por defecto.

**Pruebas:** `npm run lint` OK · `npx vite build` OK · `node scripts/verify-instalaciones.cjs http://127.0.0.1:5173
<carpeta>` con emuladores y escenario base → 14 OK, 0 fallas (manifiesto, id, start_url, scope, nombre e íconos de
las dos; jugador entra a Inicio en 390 px; dueña y encargado entran al Mostrador en 1440 px; jugador en la app del
club vuelve a Inicio; Los Jacarandás y Padel Club con su manifiesto de siempre). Simula los dominios desviando
*.armapartido.com al servidor local. **No es una prueba en iPhone real** (ventana de 390 px con agente de Safari) ni
de instalación real. Capturas: project files informes/instalaciones-2026-12-03/.

**Publicación de la mañana (para que nadie la repita a ciegas):** a las 06:15 se arrancó la publicación desde la Mac y
se frenó a las 06:22. Quedaron publicadas en `armapartido-demo` las funciones nuevas (agenteRevisar, demo*,
demoWhatsapp, whatsappCodigo) con `DEMO_ENV=1`; Pages NO (sigue 45ac840) y el club Rambla NO se cargó. Ber decidió
dejar las funciones así. La carpeta de publicar en la Mac es `~/Projects/armapartido/demo-build`.

**No se tocó:** `functions/package-lock.json`, `dev-dist/sw.js` (cambio local del build), Los Jacarandás, Padel Club.

**Siguiente:** Ber aprueba los íconos (vista previa en project files) y publica con orden escrita (T-25); probar
instalar en el iPhone y la Mac reales.

## 2026-12-03 06:20 (UY) · Codex · rama `codex/T-00-test-caja` · PR #6

**Hecho:** T-00 corregida sin fijar otro id de la semilla: `scripts/test-caja.ts` ahora obtiene todos los recuperados
con estado `voided`, comprueba que la demo incluya al menos uno y verifica que ninguno figure en el informe mensual.
La prueba deja de depender de que el anulado sea `demo_rec_7` o `demo_rec_9`.

**Pruebas:** `node_modules/.bin/tsx scripts/test-caja.ts` → 8/8 OK · `npm run lint` → OK ·
`npm run typecheck --prefix functions` → OK · `npm run build --prefix functions` → OK ·
`node_modules/.bin/vite build` → OK (aviso conocido de bundle grande) · `git diff --check` → OK.

**Contratos que cambiaron:** ninguno.

**Quedó a medias / riesgos:** nada de T-00. No se publicaron cambios ni se modificaron servicios externos.

**Siguiente para el otro agente:** T-14/T-33 sigue pendiente: en la integración no existe
`public/clubes/rambla/manifest.webmanifest` ni la instalación separada “Armá Partido Club”.

---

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
