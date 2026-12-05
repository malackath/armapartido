# Agente de canchas vacías: alta de un club real

Guía breve (04/12/2026). Describe el código de `demo/integracion` (`functions/src/agente.ts`, `clock.ts`,
`autofill.ts`, `fill.ts`, `fillRules.ts`). Los valores marcados **recomendado** son sugerencias, no reglas del producto.

## 1. Qué corre solo y qué no

| Automatización | Quién la dispara | Cuándo | Configuración |
|---|---|---|---|
| **Agente continuo** (`runAgent`) | Reloj del servidor `armadoReloj` (Cloud Scheduler, cada 1 min, hora de Montevideo) | El agente se evalúa en los minutos múltiplos de 5 (:00, :05, :10…) | `clubs/{club}.agent` |
| **Llenar turnos libres** (automatización anterior, `maybeRunAutoFill`) | El mismo reloj | Una vez a las 9:00 y una a las 14:00 (con 2 h de margen; candado `autoFillRuns/{fecha}_09\|14`) | `clubs/{club}.autoFill` (Admin → Falta uno → Llenar turnos libres) |
| **Tandas, cierre y vencimientos** de cualquier búsqueda (`runWave`, `closeUnfilled`) | El mismo reloj | Cada minuto | Fijo en código |
| **Armado pedido por un jugador** (`armadoCrearPedido` → `sweepClub`, pedidos de WhatsApp) | El jugador | Al pedir | No depende del agente |
| Botones manuales: "Ejecutar ahora" (`agenteRevisar`), `demoEjecutar`, "Revisar ahora" (`turnosLibresRevisar`) | Una persona | A mano | No cuentan para validar el reloj |
| Latido del Centro de control (`demoLatido`, cada 5 s) | Una pantalla abierta | Solo demo | Hace contestar a los virtuales; **no** abre búsquedas |

Ninguna pantalla del club tiene que estar abierta: todo lo anterior salvo los botones y el latido lo hace el reloj.

Solo en la demo (`armapartido-demo` tiene `DEMO_ENV=1` en el reloj): el reloj además hace contestar a los jugadores
virtuales cada minuto (`processVirtuals`), con o sin Centro de control. Eso es simulación, no el agente. En un club real
no hay virtuales. El Centro de control dice "revisa los turnos libres cada minuto": en realidad el agente revisa cada
5 minutos (el reloj corre cada minuto).

## 2. Parámetros

**Configurables hoy por club** (`clubs/{club}.agent`, solo los escribe el servidor; el dueño **no** tiene pantalla para
esto: lo carga un administrador técnico):

| Campo | Qué hace | Recomendado para un club real |
|---|---|---|
| `enabled` | Enciende el agente | `false` hasta terminar la prueba de aceptación |
| `bands` | Días (0 = domingo) y horas de inicio de turno que mira (`fromMinute` ≤ inicio < `toMinute`) | Las franjas flojas del club, por ejemplo lunes a viernes 8:00–18:00 |
| `minCandidates` | Mínimo de jugadores que pueden en una ventana de categorías para abrir | 6 |
| `maxPerRun` | Búsquedas que abre como máximo por revisión | 2 al empezar (sube a 4 cuando el club confía) |
| `minLeadMinutes` | Anticipación mínima entre la revisión y el turno | 180 (nunca menos de 135: lo fuerza el código) |
| `horizonDays` | 1 = solo hoy; 2 = hoy y mañana (sin dato = 2) | 2 |

`clubs/{club}.fillMaxGap` (categorías de diferencia, por defecto 1) también pesa en la ventana.

**Fijo en código** (cambiarlo es un PR):
- Frecuencia del agente: cada 5 minutos (`clock.ts`). Reloj: cada 1 minuto (`index.ts`).
- Anticipación mínima absoluta: 135 min (cierre 120 min antes + 15).
- La búsqueda automática cierra 2 h antes del turno (`AUTO_CLOSE_BEFORE_MIN`). Si no son 4, se cancela.
- Tamaño de tanda: hasta 12 avisos (6 por lugar libre, tope 12).
- Separación entre tandas: 60 min si faltan más de 24 h; 20 min si faltan más de 3 h; 10 min si menos.
- Silencio nocturno: de 23:00 a 8:00 no sale ningún aviso; la búsqueda se puede abrir de noche y la 1ra tanda sale a las 8:00.
- Nunca abre dos búsquedas automáticas para la misma hora (en ninguna cancha), ni el agente ni "Llenar turnos libres".
- La búsqueda automática no retiene la cancha hasta que confirman 2 (como mucho hasta 3 h antes); la reserva se crea al entrar el 4to.
- Topes por jugador (avisos por día y semana), "Prefiero no", ocupados y disponibilidad: los del motor de "Falta uno".

### Límites conocidos (vistos en la prueba real del 05/12/2026)
- **Búsquedas que nacen sin chance de noche.** A las 00:00 el agente abrió el turno de las 8:00 de ese día: cerraba a
  las 6:00 (2 h antes), en pleno silencio nocturno, y venció sin avisar a nadie. No molesta a nadie, pero gasta el
  horario ("nunca dos veces la misma hora"). Arreglo posible (PR aparte, motor): no abrir si el cierre cae antes de
  las 8:00 + un margen. **Recomendado** mientras tanto: franjas que empiecen a las 10:00 o después.
- **Con `horizonDays: 1` todo se abre a las 00:00** (cambio de día) y la 1ra tanda de todos los turnos sale junta a
  las 8:00. **Recomendado:** `maxPerRun` bajo (2) para no mandar muchas búsquedas en el mismo minuto.
- `maxPerRun` es por revisión, no por día: lo que queda afuera se abre 5 minutos después.

## 3. Datos que tiene que tener el club

- **Canchas activas** (`courts`, `active` distinto de `false`). El agente usa la primera cancha libre por nombre.
- **Horario del club** (apertura y cierre, turnos de 90 min): de ahí salen los turnos que revisa.
- **Precios** cargados (la invitación muestra el precio).
- **Jugadores** con cuenta, categoría y género, y **disponibilidad semanal** cargada en su perfil (sin
  disponibilidad, el jugador no es candidato).
- **Permiso de avisos**: cada jugador aceptó avisos en su celular (push registrado). Sin eso la invitación existe en
  la app pero no le suena. Conviene que al menos `minCandidates` × 2 jugadores por franja tengan push activo.
- **Reservas al día**: el mostrador tiene que cargar las reservas reales; una cancha ocupada fuera de la app se ve libre.

## 4. Evitar automatizaciones superpuestas

- Usar **una sola**: el agente continuo **o** "Llenar turnos libres" (9:00 y 14:00). Si las dos están encendidas no se
  duplican horarios (comparten la regla de "nunca la misma hora"), pero el club recibe avisos en dos ritmos distintos.
  **Recomendado:** agente encendido y `autoFill.enabled = false`.
- No dejar franjas del agente sobre horarios que el club llena a mano con "Llenar con la app".
- En la demo, el Centro de control abierto manda latidos (virtuales) y "Ejecutar ahora" llama al agente a mano: para
  probar el reloj hay que cerrar todas las pantallas del club.

## 5. Comprobar que el reloj funciona

Administrador técnico, en la consola de Google Cloud del proyecto (o con `gcloud`):
1. Cloud Scheduler: el trabajo de `armadoReloj` está **Habilitado**, cada 1 minuto, zona `America/Montevideo`, y el
   último intento dio OK.
2. Registros de `armadoReloj`: hay una ejecución por minuto y ningún error repetido.
3. `clubs/{club}/agentDecisions`: aparecen decisiones con `trigger: 'clock'` (las manuales dicen `manual`).
4. **Recomendado:** una alerta de Cloud Monitoring si `armadoReloj` no corre en 10 minutos o falla 3 veces seguidas.
   Hoy no existe: es trabajo pendiente.

## 6. Prueba de aceptación (antes de encender en un club real)

1. Configurar el agente con `enabled: true`, una franja chica y `maxPerRun: 1`.
2. Cerrar **todas** las pantallas del club (Mostrador, Admin, Centro de control).
3. Tener un turno libre en la franja, a más de `minLeadMinutes`, con al menos `minCandidates` jugadores que pueden.
4. Esperar al siguiente minuto múltiplo de 5, sin tocar ningún botón.
5. **Aceptado** si: aparece una decisión `trigger: 'clock'` con su búsqueda, la 1ra tanda llega como push al celular
   de un jugador de prueba, y (si nadie contesta) la 2da tanda sale a la hora de `nextWaveAt`.
6. Volver la franja a la definitiva.

## 7. Quién hace qué

- **Administrador técnico** (hoy, Armá Partido): cargar `agent` en el club, apagar `autoFill` si corresponde, revisar
  Cloud Scheduler y los registros, hacer la prueba de aceptación.
- **Dueño del club** desde la app: "Llenar turnos libres" (encender y franjas), "Revisar ahora", ver las búsquedas en el
  Mostrador. **No** puede encender ni configurar el agente continuo: no hay pantalla (pendiente si se vende).

Prueba en emuladores: `scripts/verify-reloj-agente.mjs` (R1–R12; el encabezado tiene el comando).
