# Decisiones

Formato: id · fecha · quién decidió · estado. "Recomendada por defecto" = Ber no contestó todavía y se aplica la
recomendada (regla de Ber); Ber puede cambiarla y se actualiza acá.

## Producto y negocio (las decide Ber)

### D-11 · 03/12/2026 · CONFIRMADA por Ber en este chat
**Armá Partido debe tener app instalable en el teléfono y app instalable en el escritorio.** La primera es para
el jugador; la segunda, “Armá Partido Club”, para dueño/encargado. Mismos datos y motor del entorno, dos entradas
e instalaciones reconocibles, sin mezclar con Consulta. Conservar los roles y verificar sincronización real entre
ambas. Completar T-14/T-33 y comprobar la instalación móvil/push con T-11/T-27 y el ensayo T-23/T-24. No autoriza
publicación, cambios de infraestructura ni del número compartido. Detalle: PROJECT_SCOPE.md.

### D-01 · 03/12/2026 · CONFIRMADA por Ber (tarjeta, 03/12 01:23 UY)
**La "IA" de la demo es el motor propio de Armá Partido, sin modelo de lenguaje pago.**
Explicaciones con plantillas en español armadas con los números reales de cada decisión.
Alternativa: sumar Gemini o Claude solo para redactar las explicaciones (costo por uso, clave nueva, dependencia
externa). Se puede agregar después sin cambiar nada de lo que se construya.

### D-02 · 03/12/2026 · CONFIRMADA por Ber (tarjeta, 03/12 01:24 UY)
**La demo comercial usa un club nuevo y aislado, "Club Rambla Pádel" (ficticio), en la misma base de demo.**
No se toca Los Jacarandás (lo usan los prospectos y las presentaciones). El nombre se puede cambiar sin costo.

Ber lo confirmó también por escrito (03/12 01:24 UY): "motor propio sin costo y Club Rambla Pádel como entorno
independiente de demostración", y "mantener Los Jacarandás intacto".

### D-06 · 03/12/2026 · CONFIRMADA por Ber (tarjeta, 03/12 01:30 UY): sí, con cambios que no rompan
**Para usar el 094 202 607 en Armá Partido hay que cambiar el Worker `correo-malackath` (otro proyecto).**
Recomendación: sí, con cambios aditivos (perfil nuevo + reenvío firmado + `/wa/enviar`), probados sin romper las
otras demos y publicados con tu frase. Alternativa: dejar WhatsApp para después de la demo con app y push.

### D-07 · 03/12/2026 · CONFIRMADA por Ber (tarjeta, 03/12): sacarla del menú ya
**El perfil "canchas" que hoy contesta con una IA y clubes inventados.** Recomendación: reemplazarlo por el real
(Club Rambla Pádel, reservas de verdad) cuando esté T-29; hasta entonces sacarlo del menú para que nadie vea una demo
simulada de Armá Partido. Alternativa: dejarlo como está.
Estado: cambio preparado en la Mac (`CorreoMalackath/app/_pruebas/sin-canchas/demo.js`, perfil `canchas` con
`oculto: true`; quien estaba en esa demo vuelve al menú). PUBLICADO 03/12 01:40 UY con orden escrita de Ber
(Worker correo-malackath, versión cd5dc70c; / → 200, /api/resumen → 401). Copia anterior: app/_a_borrar/antes-sin-canchas-20261203/.

### D-08 · 03/12/2026 · recomendada por defecto
**Avisos por WhatsApp fuera de las 24 h (plantillas pagas de Meta): no por ahora.** En la demo Ber escribe primero
y todo va dentro de la ventana gratis. Activar plantillas es gasto: lo decide Ber con la tabla de precios de Meta.

### D-09 · 03/12/2026 · ESPERA a Ber (no bloquea la demo)
**Crear el proyecto Firebase de producción (`app.armapartido.com`) recién con el primer club piloto.** Necesita
Blaze (pago por uso, con alerta). Recomendación: esperar; la demo sigue en `armapartido-demo`. Plan en DOMINIOS.md.

### D-10 · 03/12/2026 · recomendada por defecto
**Subdominios para la demo comercial: `rambla.armapartido.com` (jugador) y `club-demo.armapartido.com` (Mac del
club).** Sin costo. Se agregan solo con la frase de Ber (DOMINIOS.md §9).

### D-03 · 03/12/2026 · recomendada por defecto, espera a Ber
**El jugador de Ber es una cuenta nueva solo de demo, categoría 5ta, que Ber usa en su iPhone.**
No usa el mail personal de Ber (así se puede reiniciar sin tocar su cuenta real). 5ta es la categoría con más
compañeros posibles en los 150 jugadores.

### D-04 · 03/12/2026 · recomendada por defecto, espera a Ber
**Los jugadores virtuales aceptan alrededor del 65 %, 10 % no contesta, y responden entre 10 y 60 segundos** en la
velocidad de demo. Configurable en el centro de control.

### D-05 · 03/12/2026 · recomendada por defecto, espera a Ber
**"Ingresos recuperados" en el panel cuenta solo turnos y lugares que estaban vacíos y llenó la app, a precio de
lista** (la misma regla del informe del mes ya aprobado). No se suman descuentos ni estimaciones.

## Técnicas (decididas por Claude Code; cualquiera de los dos agentes puede proponer cambio con PR)

### T-D01 · 03/12/2026 · Sin cambiar el stack
React/Vite/Tailwind + Firebase (Auth, Firestore, Functions, FCM, Storage) + Cloudflare Pages. No se agrega Cloud
Tasks, Pub/Sub nuevo, Redis, WebSockets, LLM ni librerías de UI. `@google/genai` no se usa y no se debe empezar a usar.

### T-D02 · 03/12/2026 · Demo en el mismo proyecto Firebase, aislada por club + variable
`club.isDemo` y `DEMO_ENV=1` en las funciones. Producción será otro proyecto sin esa variable.

### T-D03 · 03/12/2026 · Acelerar = comprimir plazos, no mover el reloj global
Ver AI_AGENT §5. Mover `Date` en todo el sistema es riesgoso (R-06). Saltos de "hora de la demo" quedan para P2.

### T-D04 · 03/12/2026 · Candado por turno para evitar duplicados
`slotLocks/{court}_{date}_{start}` con `tx.create()` en todas las reservas del servidor; las reservas del jugador y
del mostrador pasan a una callable. Las firmas de `firestoreService.ts` no cambian para las pantallas.

### T-D05 · 03/12/2026 · Respuestas virtuales por "latido" y reloj
`demoLatido` desde el centro de control cada 5 s + reloj de cada minuto como respaldo. Sin servicios nuevos.

### T-D06 · 03/12/2026 · Indicadores calculados en el servidor
`kpis/live` escrito por el servidor con lógica pura probada (`src/lib/indicadores.ts`), para que la Mac lea un solo
documento en vez de cientos y todos vean el mismo número.

### T-D07 · 03/12/2026 · Integración por rama `demo/integracion`
Sale de `claude/project-thread-d9thop`. Cada agente trabaja en sus ramas y une por PR a `demo/integracion`. Nada a
`main` sin OK de Ber. Detalle en AGENTS.md §5.

### T-D08 · 03/12/2026 · Primera ejecución solo documentación
Esta entrega no cambia código de la app ni de las funciones. Se dejó `functions/.env.local` con
`SIN_DISPARADORES=1` solo en la máquina de la nube para correr las pruebas (archivo ignorado por git).

### T-D09 · 03/12/2026 · Capa conversacional separada y apagada
Interfaz `interpretar → Intencion` (esquema cerrado) con intérprete por reglas por defecto; Gemini/Claude/OpenAI
como adaptadores por `fetch`, sin librerías nuevas, apagados (`CONVERSACION_LLM=apagado`). El modelo nunca escribe
datos (AI_AGENT §8).

### T-D10 · 03/12/2026 · WhatsApp sin estado propio
El canal WhatsApp llama a las mismas funciones del servidor que la app; el token de Meta queda solo en el Worker
`correo-malackath` y Armá Partido le pide los envíos con un puente firmado (WHATSAPP.md §3).

### T-D11 · 03/12/2026 · Duplicados primero
Por pedido de Ber, T-03 (candado + choques de disponibilidad) es la primera tarea de Codex.

### T-D12 · 03/12/2026 · Dominios: un nivel, un subdominio por proyecto, sesión por subdominio
Un solo nivel bajo armapartido.com (lo cubre el certificado gratis de Cloudflare). Cada subdominio se engancha a un
proyecto Pages por nombre (sin comodín) para que demo y producción nunca se crucen. La cuenta se comparte dentro de
cada entorno; la sesión no se comparte entre subdominios (sin inicio único propio: más código y riesgo, no aporta).
`api` no hace falta para la app (las callables van por el SDK); se usa solo para puertas HTTP públicas. Detalle en
DOMINIOS.md.

### T-D13 · 03/12/2026 · Una sola primitiva transaccional para toda reserva del servidor
T-03 implementa `reservarConCandado()`/`reservarConCandadoEnTx()` y la liberación equivalente en
`functions/src/reservas.ts`. Armado, Falta uno, turnos libres, mostrador/app por callable y turnos fijos importados
usan esa primitiva; no se acepta una escritura de reserva viva sin verificar `slotLocks`, reservas históricas y
`busyUidsAt` dentro de la misma transacción. T-03b solo cambia el transporte del cliente y no duplica esta lógica.

### T-D14 · 03/12/2026 · WhatsApp: intérprete por reglas, sin modelo de lenguaje
La versión 1 entiende botones y frases cortas ("quiero jugar hoy a las 19", "me sumo", "mis partidos") con reglas:
cero costo, cero latencia, nada sale de Firebase. Un modelo (Gemini/Claude/OpenAI) solo cambiaría cómo se llega a la
`Intencion`, no lo que se ejecuta; queda para una decisión de gasto de Ber.

### T-D15 · 03/12/2026 · Envío honesto: sin puente no se simula
Si el puente con el Worker no está configurado, el aviso por WhatsApp no se manda ni se finge: queda en `waSalidas` con
`sin_puente` y el centro de control usa un "Probador de WhatsApp" rotulado como tal (misma lógica, sin Meta).

### T-D16 · 03/12/2026 · Franja del agente hasta las 21 en Rambla
El agente de Rambla revisa de 8 a 21; el turno de las 21:30 queda para los pedidos de los jugadores. El escenario base
deja la Cancha 2 a las 21:30 libre para que "quiero jugar hoy a la noche" abra un partido nuevo (escenario 1).

### T-D17 · 03/12/2026 · "Plataforma" solo con mail confirmado o la cuenta sembrada de la demo
`esPlataforma` (functions/src/marca.ts) es la única prueba de "dueño de la plataforma" en el servidor (también la usa
`mailPrueba`). Vale `admins/{uid}`, `bernardo@awalabs.com` con el mail CONFIRMADO, o en la demo/emuladores
`plataforma@demo.armapartido.com` solo si su uid es `demo/meta.uids.plataforma`. Antes, en la demo cualquiera que
creara una cuenta con el mail de la plataforma sin confirmarlo pasaba por plataforma (auditoría de accesos, HANDOFF 03/12).

**Corrección del 03/12 (revisión de Ber del PR #13):** la app usa la MISMA regla (`esPlataformaCliente` en
`src/lib/plataforma.ts`, lecturas en `src/services/plataformaService.ts`): ya no alcanza con ser una cuenta
`@demo.armapartido.com` en DEMO_MODE. La cuenta Equipo ve Plataforma solo si su uid es el sembrado; el mail de Equipo
nunca entra por la lista `VITE_PLATFORM_OWNER_EMAILS`; un mail de la lista entra solo confirmado; `admins/{uid}` entra.

**De qué depende la seguridad (importante):** `esPlataforma` confía en dos documentos, `admins/{uid}` y `demo/meta`.
Si un usuario común puede escribir cualquiera de los dos, puede darse el rol de plataforma (crear su `admins/{uid}`
o poner su uid en `demo/meta.uids.plataforma`). `firestore.rules` los cierra (admins: solo plataforma con mail
confirmado; `demo/{docId}`: solo lectura con sesión, nadie escribe desde el celular) y la propuesta del PR #11 también.
**Las reglas publicadas en `armapartido-demo` son abiertas** (cualquiera con sesión escribe todo): ahí el PR #13 solo
NO resuelve el riesgo. Hace falta además publicar reglas que cierren esas dos fuentes (PR #11), con orden de Ber.

### T-D18 · 04/12/2026 · El reinicio de Los Jacarandás y Club del Parque pasa al servidor (T-15b)
El celular ya no escribe la muestra ni `demo/meta`. La callable `demoReiniciarMuestra` (API_CONTRACTS §2.5b) rearma
los dos clubes con el Admin SDK: al entrar (si pasaron 2 h u otro día), con el botón "Reiniciar demo" (solo dueña de
Los Jacarandás o plataforma) y desde el reloj. Mismo comportamiento que antes para quien usa la demo. Los uids
sembrados de `demo/meta` quedan fijos. `seed-demo.ts` en emuladores escribe la muestra con el Admin SDK (no hace
falta abrir reglas). Con esto la propuesta de reglas cerradas (PR #11) ya no rompe las demos existentes; publicarla
sigue esperando orden de Ber.
**Revisión de Ber (04/12):** el candado tiene dueño (token + vencimiento de 10 min que se renueva en cada lote; solo
el dueño lo suelta), la defensa de entorno está dentro de `reiniciarMuestra` (cubre reloj, arnés y seed) y la puesta en
hora sin forzar queda abierta a cualquier cuenta con sesión porque no elige clubes ni rutas (API_CONTRACTS §2.5b).

### T-D20 · 04/12/2026 · Toque con la app en segundo plano y estado como ventana
Pruebas reales en el iPhone de Ber tras publicar #17 (04/12 11:09–11:21): app abierta, bloqueado, app cerrada,
aceptar y aviso viejo OK; con la app en segundo plano la app vuelve al frente en Inicio (el mensaje del service worker
a una app dormida se pierde en iOS). Decisión: el destino también queda guardado y la app lo levanta al volver al
frente (API_CONTRACTS §2.5c). Pedido de Ber a la vista previa ("impecable"): el estado de un aviso viejo va como
ventana con fondo de vidrio rojo esmerilado, no como cartel arriba.

### T-D19 · 04/12/2026 · Un aviso = una notificación, y tocarla abre la invitación exacta
Prueba de Ber en el iPhone real (demo publicada 04/12): llegaban dos notificaciones por aviso y el toque abría Rambla
sin la invitación. Evidencia en la base publicada: 1 dispositivo registrado, cada aviso escrito una vez y enviado una
vez; la segunda notificación la generaba la app abierta al ver el aviso nuevo en la bandeja. Decisión: con push
registrado en ese dispositivo la app solo muestra el cartel interno; el push lleva la búsqueda y el service worker le
pasa el destino a la app abierta (API_CONTRACTS §2.5c). No se apagaron los avisos.

## Decisiones anteriores que siguen vigentes (resumen; detalle en CLAUDE.md y project files)
- Categoría 1ra a 7ma, sin decimales en la UI; "cancha", nunca "pista"; sin afiliaciones FIP/AAP.
- Reserva gratis y se paga en el club; Mercado Pago opcional por club (hoy simulado).
- Avisos: push y mail, no WhatsApp.
- Algoritmo: decisiones 4.1–4.7 del 17/11 (app sugiere categoría y club confirma; resultados con confirmación 48 h;
  retener cancha con 2 de 4; suplente de guardia; modo invitados; "prefiero no" privado).
- Publicar en la demo solo con orden escrita de Ber en el hilo del trabajo, desde la rama completa, un hilo a la vez.
- No borrar: lo que sobra va a `_a_borrar/`.
