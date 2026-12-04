# Reglas seguras para la demo Rambla (T-15) · PROPUESTA, sin publicar

03/12/2026 · Claude Code · rama `claude/project-thread-h1t59i` · base `demo/integracion`

Nada de esto está en Firebase. `firestore.rules` y `storage.rules` del repo **no se tocaron**: la propuesta vive
aparte en esta carpeta y espera la revisión de Ber.

## En una línea

Hoy la demo publicada (`armapartido-demo`) deja que **cualquier cuenta con sesión lea, cambie y borre todo**, y la
clave de las 6 cuentas de entrada está a la vista en la app. Con la propuesta, cada rol hace solo lo suyo, el Club
Rambla Pádel funciona para la demo y **Los Jacarandás y Club del Parque quedan solo para mirar**.

Prueba con el mundo real de la demo (2993 documentos) en emuladores: **66 de 66 casos dan lo esperado** con la
propuesta (57 de Firestore + 9 de Storage); con las reglas de hoy, **35 de 38 cosas que deberían estar prohibidas están
permitidas** (las 3 restantes son de alguien sin sesión). Corrida del 03/12 17:50 UY, sobre el conjunto con el PR #13. Tabla completa: [resultado-pruebas.md](resultado-pruebas.md).

## Archivos

| Archivo | Qué es |
|---|---|
| `firestore.demo.rules` | Reglas propuestas para la demo. **Generadas**, no editar a mano. |
| `generar.py` | Arma `firestore.demo.rules` desde `firestore.rules` + la capa DEMO. Si cambia `firestore.rules`, se vuelve a correr y la propuesta queda al día. |
| `cambios-vs-firestore.rules.diff` | Diferencia exacta entre `firestore.rules` del repo y la propuesta. |
| `firestore.demo.HOY.rules` | Copia de las reglas que hoy tiene la demo (de `~/Projects/armapartido/docs/firestore-demo.rules` en la Mac, 15/11). Solo para comparar. |
| `storage.demo.rules` | Storage propuesto = `storage.rules` del repo sin cambios (ya era seguro; ver abajo). |
| `resultado-pruebas.md` | Tabla de la última corrida: rol, club, acción, hoy y propuesta. |
| `../../scripts/reglas/demo-rambla.rules-test.ts` y `demo-rambla.sh` | Las pruebas. |
| `../../firebase.reglas-demo.json` | Config de emuladores solo para estas pruebas (puertos propios). |

## Qué cambia respecto de `firestore.rules` (la capa DEMO)

1. **Cuentas de entrada de la demo.** Las 6 cuentas `@demo.armapartido.com` (plataforma, dueno, mostrador, cantina,
   jugador, jugadora) no confirman el mail; la propuesta las cuenta como confirmadas. Nadie más puede usar esos mails
   (Firebase no deja dos cuentas con el mismo). Cualquier otra cuenta nueva sigue necesitando el mail confirmado para
   sumarse a un club.
2. **Clubes protegidos.** `los_jacarandas` y `club_del_parque`: **toda** escritura desde la app queda negada, para
   todos los roles, también la plataforma (decisión de Ber 03/12: "Solo para mirar"). Se siguen leyendo igual que
   cualquier club. Técnicamente: las 37 reglas de escritura bajo `clubs/{clubId}` piden `canWriteClub(clubId)`.
3. **Plataforma sin mail fijo.** Sale `bernardo@awalabs.com` de las reglas. Plataforma con permisos de escritura = tiene
   documento `admins/{uid}` (se crea desde la consola o el servidor; nadie se lo puede dar a sí mismo). La cuenta
   "Equipo Armá Partido" de la demo (clave pública) **solo lista** lo que lista la plataforma; no escribe nada. Lo que
   la plataforma hace en la demo (revisar marcas) ya pasa por el servidor, que no depende de estas reglas.
3b. **Fuentes de autorización (03/12, con el PR #13).** `esPlataforma` del servidor y de la app confían en dos
   documentos: `admins/{uid}` y `demo/meta.uids.plataforma`. Con las reglas de hoy (abiertas) cualquiera con sesión
   puede escribir los dos y darse el rol de plataforma; el PR #13 solo no lo arregla. La propuesta los cierra:
   `admins/{uid}` solo lo crea una plataforma que ya tiene su marcador (nadie se lo da a sí mismo) y `demo/{docId}`
   (de `firestore.rules`, PR #13) solo se lee con sesión y no se escribe desde la app. La cuenta Equipo, además del
   mail, tiene que ser el uid sembrado en `demo/meta` para listar como plataforma (igual que en el servidor y la app).
   Casos 47 a 54 de la tabla.
4. **Club Rambla.** Se aceptan los campos `isDemo` y `agent` del club (los pone el servidor). El club no los puede
   cambiar: la dueña no puede sacarle `isDemo` a Rambla ni ponérselo a Los Jacarandás para que el agente lo use.
5. **Roles sin llamadas anidadas** (mismo significado). `isClubAdmin`, `isClubStaffOrAdmin`, `isClubCantina` e
   `isClubMember` miran el correo una vez y la membresía una vez. Arregla el problema 1 de abajo.
6. **Cobros del jugador.** Desde el celular, un jugador solo puede anotar *su parte de un partido pagada con Mercado
   Pago de prueba* (`kind: match_share`, `method: mercadopago`, lo que hace `payMatchShare`). Arregla el problema 2.

## Dos problemas que ya están en `firestore.rules` del repo

1. **Límite de 1000 expresiones.** Las funciones de rol se llaman unas a otras y repiten todo; en documentos grandes
   la regla se queda sin presupuesto y niega. Con las reglas del repo y un mail confirmado, **la dueña no puede guardar
   el precio del Club Rambla** (salida: `Unable to evaluate the expression as the maximum of 1000 expressions to
   evaluate has been reached. for 'update' @ L631`). Con las cuentas de demo sin confirmar, tampoco el encargado podía
   marcar una reserva como pagada.
2. **Cobros a nombre propio.** La rama "cualquier socio puede crear un cobro con su uid" deja a un jugador (o a la
   cantina) anotarse un turno entero como pagado. En `scripts/reglas/clientes.rules-test.mjs` las pruebas 25 y 26
   ("la cantina no cobra canchas / cuponeras") pasaban **solo porque la regla se quedaba sin presupuesto** antes de
   llegar a esa rama: al arreglar el punto 1 aparecieron (38 de 40). Con el punto 6 vuelven a 40 de 40.

Recomendación: llevar los puntos 5 y 6 también a `firestore.rules` (es archivo de alto riesgo: PR aparte, con
revisión de Ber y de Codex).

## Compatibilidad con las demos que ya existen (revisado 03/12 con el PR #13)

| Qué | Hoy (reglas abiertas) | Con la propuesta | Qué hacer |
|---|---|---|---|
| Club Rambla Pádel (`demoEscenarioCargar`, agente, virtuales, WhatsApp) | anda | anda: todo va por el servidor (Admin SDK, no pasa por reglas) | nada |
| Leer `demo/meta` desde la app (cuenta Equipo, `refreshDemoIfStale`) | anda | anda (lectura con sesión) | nada |
| Puesta en hora al entrar y "Reiniciar demo" de Los Jacarandás y Club del Parque | anda (antes desde el celular) | **anda** desde T-15b: los hace el servidor (`demoReiniciarMuestra`); el celular ya no escribe el club ni `demo/meta` (probado: `verify-muestra-reglas.cjs` 11/11) | publicar funciones de T-15b junto con las reglas |
| `scripts/seed-demo.ts` contra `armapartido-demo` (usa el SDK del cliente: escribe `demo/meta`, perfiles y clubes) | anda | **falla** | no hace falta volver a sembrar: las cuentas y `demo/meta.uids` ya existen y la muestra la rearma el servidor. No abrir reglas para sembrar |
| `scripts/seed-demo.ts` en emuladores | anda | anda: desde T-15b escribe la muestra con el Admin SDK, también con `firebase.demo-cerrada.json` (emuladores con estas reglas) | nada |
| Mostrador: lectura de los informes del mes (`monthlyReports`, solo admin) | anda | daba un error de permisos en la consola del encargado | arreglado en T-15b: el Mostrador ya no se suscribe a los informes |
| Cuenta Equipo: pantalla Plataforma y funciones de plataforma | anda | anda si es el uid sembrado; solo lectura en Firestore | nada |
| Cuenta nueva con un mail de plataforma o de Equipo | hoy puede darse plataforma escribiendo `admins` o `demo/meta` | no puede (casos 48, 50 a 54) | aplicar la propuesta + funciones del PR #13 |

## Qué hace falta ANTES de aplicarla en la demo

1. **HECHO en T-15b (04/12): el reinicio de Los Jacarandás va por el servidor.** Lo que sigue es el diagnóstico original. Antes `refreshDemoIfStale` (al entrar, si pasaron 2 h) y el
   botón "Reiniciar demo" rearman Los Jacarandás y Club del Parque **desde el celular** (`resetDemoWorld`: escribe el
   club, los perfiles de los jugadores ficticios y colecciones que solo escribe el servidor). Con reglas seguras eso ya
   no se puede. Sin ese cambio, al aplicar la propuesta: Los Jacarandás queda congelado en el último rearmado (los
   turnos "de hoy" envejecen) y "Reiniciar demo" da error de permisos en ese club. El reinicio de Rambla ya va por el
   servidor (`demoCargarEscenario`) y no se ve afectado. Tarea sugerida: callable `demoReiniciarMuestra` (solo
   plataforma o dueña, solo los dos clubes de muestra) + reloj que lo corra cada 2 h.
2. **Correr la demo completa contra la propuesta** en emuladores (`scripts/verify-demo-ia.cjs` y `verify-roles.cjs`),
   de 8 a 20 h UY. Las pruebas de este PR cubren las reglas; no recorren todas las pantallas.
3. **Plataforma.** Si Ber quiere que alguna cuenta suya tenga permisos de plataforma en la demo, se crea
   `admins/{uid}` desde la consola. Mientras no exista, nadie escribe como plataforma desde la app.
4. **Storage.** La propuesta es igual al `storage.rules` del repo. No se pudo confirmar desde acá cuál está publicado
   en `armapartido-demo` (sin acceso a la consola); la publicación del 17/11 subió `storage.rules`, así que lo más
   probable es que ya esté así.

## Cómo correr las pruebas

Solo emuladores locales, proyecto `demo-armapartido` (y `demo-armapartido-hoy` para la comparación). Puertos propios
para no chocar con los emuladores de la app: Firestore 8181 (websocket 9151), Storage 9198, hub 4410, logging 4510.

```bash
cd <copia del repo en la rama de este PR>   # no en demo-build, que es la carpeta de publicación
npm install --legacy-peer-deps && npm install --no-save --legacy-peer-deps @firebase/rules-unit-testing
bash scripts/reglas/demo-rambla.sh docs/reglas-demo-rambla/resultado-pruebas.md
```

Sale con error si algún caso de la propuesta no da lo esperado.

## Cómo se aplicaría (NO hacer sin la orden escrita de Ber en este hilo)

Copiar `firestore.demo.rules` sobre `~/Projects/armapartido/docs/firestore-demo.rules` (guardando la vieja en
`_a_borrar/`) y publicar solo reglas con
`npx firebase-tools@15 deploy --only firestore:rules --project armapartido-demo --config <json que apunte a ese archivo>`,
después del punto 1 de arriba.
