# Estado del desarrollo — demo comercial con agente IA (al 03/12/2026, 05:00 UY)

Rama: `demo/integracion` (sale de `claude/project-thread-d9thop`). Nada en `main`. **Nada publicado** de este trabajo:
la demo en internet (demo.armapartido.com) sigue con la versión anterior hasta la orden escrita de Ber (T-25).

## Qué funciona (probado)

| Área | Qué hay | Pruebas |
|---|---|---|
| Club de demo | **Club Rambla Pádel** (`rambla_padel`, slug `rambla`, 4 canchas: 1–2 techadas de vidrio, 3 al aire libre vidrio, 4 al aire libre muro), 150 jugadores virtuales `demo-v001…v150` con semilla, 4 escenarios (`base`, `cancelacion`, `hora_pico`, `lluvia`), recarga reproducible que no toca Los Jacarandás ni Club del Parque | JG1–7, RB1–13 (puras), AG1, AG9, AG10, WA13 |
| Agente | Revisa turnos libres (reloj cada minuto, botón, al cargar escenario), elige ventana de categorías y modalidad, abre la búsqueda con las mismas reglas de "Llenar turnos libres", registra cada decisión con candidatos, excluidos con motivo, acciones y explicación en español; reemplazos cuando alguien se baja | AG1–AG8, EX1–4 |
| Protecciones | Candado por turno (`slotLocks`, T-03 de Codex), nadie en dos lugares (`busyUidsAt` + controles en `claimSeat`), tope de avisos por jugador, silencio de 23 a 8, nunca dos búsquedas para el mismo horario, idempotencia de WhatsApp por `mensajeId` | RC1–RC6, WA4, WA6, WA11, WA11b |
| Jugadores virtuales | Contestan solos con su probabilidad y demora (15–60 s), siempre por `claimSeat`/`declineInvite`; dejan el último lugar 3 min para "Vos"; botón "Forzar respuesta" | DV1–4, AG5 |
| Indicadores | `kpis/live`: ocupación, recuperado, partidos generados, avisos, efectividad, mediana de llenado | KP1–4, AG7 |
| Centro de control | Escenario + reiniciar, agente (ejecutar, reloj, armado), virtuales, forzar respuesta, simular cancelación, aviso de prueba al iPhone, **probador de WhatsApp**, indicadores, estado de canchas, registro En vivo con "Ver por qué" | navegador (capturas en project files) |
| Admin | "Panel en vivo" y "Decisiones de la IA" (solo clubes con agente) | navegador |
| WhatsApp (lado Armá Partido) | Vincular con código de 6 dígitos, Me sumo / No puedo (botones o texto), Quiero jugar (hora o franja; el agente arma o suma), Mis partidos, Bajarme con confirmación; avisos salientes con registro honesto | CV1–CV12, WA1–WA13 + WA9b + WA11b |
| Jugador (iPhone) | Invitación con Me sumo en Inicio, "Tu próximo partido" con los lugares que faltan, Perfil → Ajustes → WhatsApp | navegador 390 px |
| Etiquetas | "Virtual" en Armar partido, Falta uno, Mostrador ("(virtual)") y centro de control; "Vos" en el centro de control | lint + build |

Última corrida completa (03/12 04:30 UY): `npm run lint` OK · `npx vite build` OK · `bash functions/test/run-all.sh`
contra los emuladores → salida 0, 149 casos OK, 0 fallas (incluye agente 11/11 y WhatsApp 15/15) · puras:
conversación 12/12, demo y agente 41/41, planificador, simulador, resultados, pareja fija 16/16, sumarse 13/13,
clientes 30/30 · `test-caja` falla 1 (la conocida de T-00, id viejo).

## Qué NO está (y por qué)

| Falta | Motivo | Quién destraba |
|---|---|---|
| WhatsApp real de punta a punta | El Worker `correo-malackath` (otro proyecto) todavía no reenvía ni tiene `/wa/enviar` (T-30). `waEntrada` existe pero no se publica sin `WHATSAPP=1` y el secreto `WA_PUENTE_SECRET` | Ber: frase para tocar el Worker y para publicar |
| Push en el iPhone | Falta la clave VAPID de Firebase en el build de la demo (T-11/T-27) | Ber genera la clave (gratis) en la consola |
| Publicar todo esto | Regla: solo con orden escrita de Ber en este hilo (T-25) | Ber |
| Velocidad x10/x60 | T-12/T-26 no hechas: la demo corre en tiempo real (los virtuales contestan en 15–60 s, alcanza para la presentación) | Codex |
| Capa con modelo de lenguaje | Gasto: decisión de Ber. Hoy reglas, sin costo | Ber |
| Pantalla para configurar el agente | La configuración la carga el escenario | TODO |
| Manifiesto "Armá Partido Club" para la Mac | T-14/T-33 | Claude Code |

## Mapa rápido del código nuevo
- Servidor: `functions/src/agente.ts` (agente, sync, KPIs, `pedirPartido`, `franjasConLugar`), `functions/src/demo.ts`
  (escenarios, virtuales, cancelación), `functions/src/whatsapp.ts` + `functions/src/conversacion/reglas.ts`,
  callables en `functions/src/index.ts` (sección demo y WhatsApp).
- Puro: `src/types/demo.ts`, `src/lib/explicarDecision.ts`, `src/lib/indicadores.ts`, `src/demo/escenarios/*`.
- Pantallas: `src/components/demo/*` (CentroDeControl, DecisionesIA, PanelEnVivo, ProbadorWhatsApp, VirtualChip),
  `src/components/WhatsAppAvisos.tsx`, `src/services/demoService.ts`.
- Pruebas: `functions/test/agente.emulator.mjs`, `functions/test/whatsapp.emulator.mjs`,
  `scripts/test-demo-agente.ts`, `scripts/test-conversacion.ts`, `scripts/verify-demo-ia.cjs`.
