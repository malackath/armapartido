# AGENTS.md — instrucciones para OpenAI Codex (y cualquier agente que no sea Claude Code)

**Alcance:** este repositorio es exclusivamente Armá Partido. Consulta (agenda odontológica) es otro proyecto,
en `/Users/bernoxxx/Documents/ChatGPT/Agenda Pacientes`, con sus propios AGENTS.md, estado e historial. No sumar
acá archivos, datos ni tareas de pacientes. Separación confirmada por Ber: ver `docs/PROJECT_SCOPE.md`.

Armá Partido (armapartido.com): webapp SaaS multi-club para canchas de pádel en Uruguay. Una sola PWA
(React 19 + Vite 8 + Tailwind 4) para jugador, mostrador, administración del club y plataforma, sobre Firebase
(Auth, Firestore en tiempo real, Cloud Functions v2 en `functions/`, FCM, Storage). El dueño del producto es Ber
(diseñador, no programa). Claude Code trabaja en el mismo repo en paralelo: leé §4 y §5 antes de tocar nada.

## 1. Leé primero (en este orden)
1. `docs/HANDOFF.md` — última entrada: qué cambió, qué quedó a medias, qué te toca.
2. `docs/TASK_BOARD.md` — tus tareas (dueño **CX**), dependencias y criterios.
3. `docs/CURRENT_STATE.md` — qué funciona de verdad, qué es mock, riesgos.
4. `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/API_CONTRACTS.md`, `docs/AI_AGENT.md`, `docs/DEMO_PLAN.md`,
   `docs/WHATSAPP.md` (auditoría del 094 y diseño del canal), `docs/PUSH_IPHONE.md`.
5. `CLAUDE.md` — historia detallada de cada módulo (está escrito para Claude Code pero vale para todos).
6. `docs/DECISIONS.md` — no reabras lo que ya está decidido.

## 2. Comandos
```bash
npm install --legacy-peer-deps            # app (raíz)
(cd functions && npm install)             # funciones
npm run lint                              # tsc de la app
(cd functions && npx tsc --noEmit)        # tsc de funciones
npx vite build                            # build de la app (aviso de chunk grande es conocido)
(cd functions && npm test)                # 118 pruebas de punta a punta en emuladores (≈1,5 min; necesita Java)
npx tsx scripts/test-planificador.ts      # y el resto de scripts/test-*.ts (ver CURRENT_STATE §1)
npm run dev:demo                          # emuladores + Vite en 127.0.0.1:5173
FIREBASE_EMULATORS=1 DEMO_PASSWORD='prueba-local-123' npx tsx scripts/seed-demo.ts   # cargar la demo en emuladores
```
En sandboxes con proxy (sin poder registrar disparadores en el emulador): crear `functions/.env.local` con
`SIN_DISPARADORES=1` (está en `.gitignore`, no lo subas).

## 3. Reglas que no se discuten
- **Nada a `main`.** Tus PRs van a `demo/integracion`. Ber aprueba lo que pasa a `main`.
- **No publicar**: nada de `firebase deploy`, `wrangler`, ni tocar Cloudflare, Firebase de la demo o Resend. Publica
  Claude Code desde la Mac de Ber y solo con orden escrita de Ber.
- **No borrar archivos**: lo que sobre se mueve a `_a_borrar/` con una nota.
- **Sin dependencias, servicios o tecnologías nuevas** (ni LLM, ni Cloud Tasks, ni librerías de UI) sin entrada
  aprobada en `docs/DECISIONS.md`. `@google/genai` está en package.json pero no se usa: no lo uses.
- **Sin secretos en el código**: claves en Secret Manager o `.env` locales ignorados.
- **No simular el motor**: el armado, las reservas, los candados, los avisos y la sincronización son reales. Solo
  la decisión de los jugadores virtuales (`demo-v*`) se simula, y siempre se registra con `actor.kind = 'virtual'`.
- **Producto**: categoría 1ra a 7ma sin decimales en la UI; "cancha", nunca "pista"; nada de FIP/AAP/Federación;
  español de Uruguay en todo texto visible ("vos", "tocá", "sumate").
- **No cambies el comportamiento de producción** con lo de demo: todo lo nuevo de demo detrás de `club.isDemo` +
  `DEMO_ENV=1`; todo lo nuevo de producción detrás de configuración del club apagada por defecto.
- **WhatsApp 094 202 607**: lo administra otro proyecto (Worker `correo-malackath`). No lo toques, no mandes mensajes
  y no uses su token. Tu parte es `waEntrada` en Armá Partido, y solo cuando D-06 esté aprobada.
- **Los Jacarandás y Club del Parque quedan intactos**: lo nuevo vive en el club `rambla_padel`.
- Commits y PRs sin nombres de modelos de IA.

## 4. Quién es dueño de qué (no edites archivos del otro sin acordarlo en HANDOFF)

| Zona | Dueño | Archivos |
|---|---|---|
| Motor y servidor | **Codex** | `functions/src/**` (salvo `wallet/`, `marca.ts`), `functions/test/**`, `src/lib/planificador.ts`, `src/lib/padelUtils.ts` (solo funciones de armado), `src/lib/simulador.ts`, nuevos `src/lib/indicadores.ts`, `src/lib/explicarDecision.ts`, `src/demo/escenarios/**` |
| Tipos y contratos | **Codex** (cambios con el protocolo de §6) | `src/types/demo.ts` (nuevo), campos nuevos en `src/types/padel.ts` |
| Pantallas y cliente | **Claude Code** | `src/components/**`, `src/App.tsx`, `src/services/**`, `src/main.tsx`, `index.html`, `vite.config.ts`, `public/**`, `src/index.css` |
| Demo vieja (Los Jacarandás) | **Claude Code** | `src/demo/*.ts` (no `escenarios/`) |
| Reglas e índices | **Claude Code** con revisión de Codex | `firestore.rules`, `firestore.indexes.json`, `storage.rules` |
| Pruebas de punta a punta con navegador | **Claude Code** | `scripts/verify-*.cjs` |
| Documentación | ambos (cada uno actualiza lo suyo) | `docs/**`, `AGENTS.md` (Codex), `CLAUDE.md` (Claude Code) |
| Publicación y Mac de Ber | **Claude Code** | — |

Archivos compartidos de alto riesgo (cambio = PR chico y aviso en HANDOFF): `functions/src/index.ts` (solo agregar
exports al final de la sección que corresponde), `src/types/padel.ts` (solo campos opcionales nuevos),
`package.json`/`functions/package.json` (no tocar salvo scripts acordados), `firestore.rules`.

## 5. Ramas e integración
- Base: `demo/integracion` (sale de `claude/project-thread-d9thop`, la rama completa publicada).
- Tus ramas: `codex/T-xx-descripcion-corta`. Las de Claude Code: `claude/...`.
- Antes de empezar: `git fetch origin && git merge origin/demo/integracion` en tu rama.
- PR a `demo/integracion` con: tarea(s) del tablero, qué contratos tocaste, salida de `npm run check` y
  `cd functions && npm test` pegada, y entrada nueva en `docs/HANDOFF.md`.
- Unir con merge (no rebase de ramas compartidas, no force-push a ramas ajenas).
- Si dos PRs chocan en un archivo compartido, gana el que entró primero; el segundo hace merge y vuelve a probar.

## 6. Cambiar un contrato (tipos, colecciones, callables, campos de Firestore)
1. Proponelo en `docs/API_CONTRACTS.md` (y `DATA_MODEL.md`) dentro del mismo PR.
2. Solo cambios compatibles: campos opcionales nuevos, callables nuevas. Nunca renombrar ni cambiar tipos existentes.
3. Anotá en `docs/DECISIONS.md` (sección técnicas) y en `docs/HANDOFF.md` "Contratos que cambiaron".
4. Si la UI tiene que cambiar por tu contrato, dejá la tarea para Claude Code en el tablero; no edites componentes.

## 7. Al terminar cada sesión
Agregá arriba de todo en `docs/HANDOFF.md` una entrada con el formato que está ahí. Si dejás algo a medias,
decilo y dejá la rama empujada.
