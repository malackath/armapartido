# Estado real del proyecto (03/12/2026)

Base auditada: `claude/project-thread-d9thop` @ `45ac840` (= lo publicado en demo.armapartido.com el 20/11/2026).
Leyenda: **Real** = funciona contra Firebase con lógica de verdad. **Parcial** = funciona pero con huecos.
**Mock** = simulado o con datos fijos. **No existe** = no hay código.

## 1. Compilación, pruebas y despliegue (ejecutado hoy en la nube, salidas en project files `informes/auditoria-2026-12-03/salidas/`)

| Comando | Resultado |
|---|---|
| `npm install --legacy-peer-deps` y `cd functions && npm install` | OK (avisos de paquetes deprecados de OpenTelemetry, sin errores) |
| `npm run lint` (tsc de la app) | OK, 0 errores, 1,5 s |
| `cd functions && npx tsc --noEmit` | OK, 0 errores |
| `npx vite build` | OK en 0,9 s. Bundle único `index-*.js` de 1,75 MB (516 KB gzip): aviso de chunk > 500 KB. PWA: 38 entradas precacheadas (2,67 MB) |
| `cd functions && npm test` (emuladores auth+firestore+functions, con `SIN_DISPARADORES=1` en `functions/.env.local`) | **118 OK, 0 fallas**, 1 min 31 s: armado 18, falta uno/turnos libres A/E/H 27, guardia G 5, clientes/importar C/I/S 15, resultados R/RE 18, invitados IN 7, billetera W 12, pareja PE 16 |
| `npx tsx scripts/test-simulador.ts` | OK S1–S5 |
| `npx tsx scripts/test-planificador.ts` | OK P1–P11 |
| `npx tsx scripts/test-resultados.ts` | OK C1–C6 |
| `npx tsx scripts/test-pareja-fija.ts` | 16 de 16 |
| `npx tsx scripts/test-sumarse.ts` | 13 de 13 |
| `npx tsx scripts/test-parejas-demo.ts` | Todo OK |
| `npx tsx scripts/test-clientes.ts <carpeta>` | 30 bien, 0 mal |
| `npx tsx scripts/test-caja.ts <carpeta>` | **7 OK y 1 FALLA**: "el anulado no cuenta". La prueba busca `demo_rec_7` pero desde el 16/11 (commit 9bd7b59) el recuperado anulado de la demo es `demo_rec_9`. Es la prueba la que quedó vieja, no la lógica. No corre en `npm test`. Tarea T-00 |
| Pruebas Playwright `scripts/verify-*.cjs` | No corridas hoy: necesitan la demo o los emuladores cargados y navegador; documentadas en CLAUDE.md |
| CI | **No hay** (no existe `.github/`). Todo se corre a mano |
| Despliegue | Demo publicada desde la Mac de Ber (Cloudflare Pages + `firebase deploy`). `demo-build` en la Mac está en `d9thop @ 45ac840`. No hay despliegue automático |

## 2. Ramas

- **Rama completa**: `claude/project-thread-d9thop` (contiene a `main` y a casi todas las ramas de trabajo).
- Ramas con trabajo que **no** está en la rama completa:
  - `claude/project-thread-4a3ata`: módulo de mails con Resend (`functions/src/mail*`, `notify.ts` con envío de mail,
    `scripts/probar-mail.ts`). Las funciones `mailConfirmarCuenta` y `mailPrueba` **están publicadas** en
    armapartido-demo pero su código no está en la rama completa. Riesgo: un `deploy --only functions` desde d9thop
    pregunta si borrarlas (la publicación del 20/11 las dejó intactas desplegando por nombre).
  - `claude/project-thread-a0m9wx`: insignias 3ra y 5ta con número oscuro (contraste). 1 archivo.
  - `claude/project-thread-usjiit`: video de fondo de Torneos (Ber descartó los videos flojos).
  - `claude/project-thread-jhk7er`: plantilla de sitio web estático por club (`sitios/`).
- `main` (15/11) está muy atrasada. Nada se une a `main` sin OK de Ber.

## 3. Funcionalidades

### Jugador (PWA)
| Función | Estado | Notas |
|---|---|---|
| Registro y perfil (categoría 1ra–7ma, 5 preguntas "no sé mi categoría", lado, mano, disponibilidad) | Real | `RegistroFlow.tsx`, `registro.ts` |
| Sumarse a un club (abierto / solo clientes del club) | Real | callable `clubSumarme` |
| Reservar cancha | **Parcial** | T-03 agrega callables y candado transaccional en servidor; el cliente todavía escribe directo hasta T-03b |
| Cancelar reserva / lista de espera | Parcial | Cliente; avisos de lista de espera escritos desde el cliente |
| Armar partido (pedido semanal o del día, con pareja) | Real | servidor (`armado*`) |
| Responder propuesta (aceptar/rechazar) | Real | `armadoResponder` |
| Falta uno: "Me sumo", "No puedo", link para compartir sin cuenta | Real | `fill.ts` |
| Suplente de guardia | Real | `guardia.ts` |
| Pareja fija con búsqueda semanal | Real | `parejaFija.ts` |
| Resultados (uno carga, rival confirma 48 h), racha, sugerencia de categoría | Real | `resultados.ts` |
| Invitaciones de otros clubes (modo invitados) | Real | `invitados.ts` |
| Torneos (inscripción en pareja, cuadro) | Parcial | Todo en el cliente (`createTournament`, `closeRegistrationAndDraw`) |
| Amigos, "prefiero no jugar con" | Real | |
| Cuponera en el celular (QR) | Real | Google/Apple Wallet **apagadas** (faltan cuentas) |
| Bandeja de avisos en la app | Real | `clubs/{club}/notifications` en tiempo real |
| Push al celular | **Parcial** | Código completo, pero la demo **no tiene `VITE_FIREBASE_VAPID_KEY`**: hoy no llega ningún push. En iPhone exige iOS 16.4+ y la app instalada en la pantalla de inicio |
| WhatsApp | **Mock fuera del repo** | El 094 202 607 tiene un perfil "Reservar una cancha (Armá Partido)" en el Worker `correo-malackath` (otro proyecto) que es una IA con clubes inventados, sin conexión con Firebase. Auditoría en docs/WHATSAPP.md |
| Mails | **No existe en la rama completa** | `emailSent: true` en los avisos es engañoso: solo marca el canal; no sale ningún mail (Resend vive en 4a3ata) |
| Pagar con Mercado Pago | **Mock** | `MercadoPagoModal.tsx` dice "Checkout Mercado Pago (Simulado)" |
| Instalar como PWA | Real | manifiesto + apple-touch-icon; manifiesto por club en `public/clubes/<slug>/` |

### Club (Mostrador / Admin / Cantina)
| Función | Estado | Notas |
|---|---|---|
| Mostrador: canchas en vivo, grilla, reservas, cobros, pantalla completa | Real (reserva sin candado) | `StaffCounterView.tsx` (1.700 líneas) |
| "Llenar con la app" un turno libre | Real | `huecoLlenar`; `huecoSimular` hace contestar a jugadores ficticios (ver riesgo R-05) |
| "Llenar turnos libres" automático (9:00 y 14:00) | Real, apagado por defecto | `autofill.ts` |
| Caja del día, cantina, cuenta del turno, seña, turnos fijos | Real (cliente) | `cajaService.ts` |
| Clientes, cuponeras, saldo, venta suelta, libro, importar planilla | Real | |
| Números (KPIs) e informe del mes | Parcial | Cálculo real en `caja.ts`/`clientes.ts`; la "foto del día 1" y el mail del informe no existen en servidor |
| Turnos recuperados (`recoveries`) | Real | los escribe el servidor de Falta uno; el informe solo suma los contados |
| Apariencia (marca del club) con revisión de plataforma | Real | `marca.ts` |
| Tu app (QR, cartel, story, ícono del club) | Real | |
| Validar jugadores contra la lista del club | Real | `sumarse.ts` |

### Plataforma
| Función | Estado |
|---|---|
| Lista de clubes y planes US$39/59 | Real (lectura) |
| Cobro de la cuota al club | **Mock** (`processClubSubscriptionCharge` marca "active" y escribe un pago) |
| Revisión de marcas | Real |

### Lo pedido para la demo comercial (FASE 3/5)
| Pieza | Estado |
|---|---|
| Club ficticio de 4 canchas | Existe Los Jacarandás (4 canchas, 39 jugadores: 6 cuentas + 33 ficticios) y Club del Parque (5) |
| 150 jugadores con preferencias e historial | **No existe** (máx. 33 ficticios, sin generador) |
| Jugador real de Ber en iPhone con push | **No existe** la cuenta; push sin VAPID |
| Jugadores virtuales que aceptan/rechazan con reglas configurables | **Parcial**: `huecoSimular` hace "ganar" lugares a ficticios a pedido, sin probabilidad, demora ni rechazo; en propuestas de armado un encargado puede contestar a mano por un ficticio (`armadoResponder` lo permite con `isFakePlayer`), pero nadie lo hace solo |
| Agente que detecta oportunidades solo | **Parcial**: turnos libres automáticos solo a las 9:00 y 14:00, con ≥ 6 candidatos y 60 min de anticipación; no hay detección continua |
| Registro y explicación de cada decisión | **No existe** (el puntaje se calcula y se descarta) |
| Centro de control (reiniciar escenario, acelerar tiempo, cancelaciones, correr automatizaciones) | **Parcial**: solo "Reiniciar demo" (cliente, borra y recarga) y "Revisar ahora" de turnos libres |
| Indicadores en tiempo real (ocupación, recuperado, partidos generados, efectividad) | **Parcial**: Números y el informe calculan ocupación y recuperado; no hay efectividad del matchmaking ni panel "en vivo" |
| PWA de admin instalable en Mac | Parcial: es la misma PWA; no hay un ícono/manifiesto "app del club" separado |
| Reserva sin duplicaciones | **Parcial** (solo los caminos del servidor) |

## 4. Datos mock / de demo
- `src/demo/*`: mundo ficticio rearmado alrededor de la hora actual (`demoHoy.ts`), se rearma solo si tiene > 2 h.
- Jugadores ficticios con uid `demo-pNN`, `demo-qNN` (no reciben push: `isFakePlayer` en `functions/src/admin.ts`).
- `seedPilotDataIfNeeded` (fuera de demo) siembra datos del prototipo de AI Studio.
- Mercado Pago y cobro de cuota: simulados.

## 5. Riesgos y deuda técnica (ordenados por impacto en la demo)
| Id | Riesgo | Impacto | Propuesta |
|---|---|---|---|
| R-01 | Reglas de Firestore de la demo abiertas (`allow read, write: if request.auth != null`) y clave de las cuentas demo visible en el bundle | Cualquiera puede leer/borrar la demo; no prueba la seguridad real | Reglas del repo + excepciones de demo (T-15). Sin datos reales en la demo |
| R-02 | El cliente todavía no llama las nuevas callables de reserva | Hasta T-03b, app/mostrador conservan la escritura vieja | Servidor, candados y callables hechos en T-03; conectar servicios en T-03b |
| R-03 | Sin push en la demo (falta VAPID) | Criterio 4 | Generar la clave pública Web Push en Firebase (gratis) y sumarla al build (T-11) |
| R-04 | Código de mails publicado pero fuera de la rama completa | Un deploy puede borrar funciones vivas | Unir 4a3ata a la rama de integración (T-01) |
| R-05 | `huecoSimular` no comprueba que sea la demo | En producción un encargado podría "simular" | Exigir modo demo en el servidor (T-02) |
| R-05b | Cualquier miembro puede responder/bajar por un jugador ficticio (`canActFor` e `armadoResponder` aceptan `isFakePlayer`) | Con 150 virtuales, un jugador podría manipular la demo | Limitar a staff/plataforma en clubes de demo (T-02) |
| R-06 | Mucho uso de `new Date()` disperso | Acelerar el tiempo es invasivo | Comprimir plazos por configuración de demo en vez de mover el reloj (AI_AGENT §5) |
| R-07 | Bundle de 1,75 MB | Primera carga lenta en celular | Partir por rol con `import()` (P2, T-20) |
| R-08 | Sin CI | Regresiones silenciosas entre Claude y Codex | Script único `npm run check` + checklist de PR (T-04). GitHub Actions solo si Ber lo aprueba (minutos de Actions) |
| R-09 | `server.ts`/Express, `@google/genai`, `firebase-applet-config.json` del prototipo | Confusión, peso | Mover a `_a_borrar/` con OK (no se borra nada) (T-21) |
| R-10 | `computePlayerLevel` (nivel decimal) sigue calculándose para equilibrar | Regla de Ber: sin nivel decimal en la UI | Verificar que no se muestre; no tocar sin decisión |
| R-11 | Escritura de caja, torneos y lista de espera desde el cliente | Integridad con reglas abiertas | Fuera del alcance de la demo |
| R-12 | El reloj recorre todos los clubes cada minuto | Costo al crecer | Con 2–3 clubes de demo no importa; vigilar |
| R-13 | `test-caja.ts` falla por un id viejo | Falsa alarma | T-00 |

## 6. Dependencias externas
Firebase (Auth, Firestore, Functions, Storage, FCM, Secret Manager, Cloud Scheduler) en Blaze con alerta de US$5;
Cloudflare (Pages, DNS, Email Routing); Resend (mails, cuenta gratis); Google Fonts; Google Maps por link (sin API);
Google/Apple Wallet (apagadas); WhatsApp Cloud API de Meta (número 094 202 607, administrado por el Worker
`correo-malackath` de otro proyecto, ver docs/WHATSAPP.md). Nada de esto se reemplaza para la demo.
