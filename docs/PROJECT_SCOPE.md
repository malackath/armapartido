# Dos productos independientes

Decisión de Ber, 03/12/2026: conservar la agenda odontológica como desarrollo propio y retomar la demo comercial de Armá Partido. No reconvertir un producto en el otro ni compartir bases, usuarios, claves o publicaciones.

## Armá Partido (este repositorio)

- Carpeta: `/Users/bernoxxx/Documents/ChatGPT/Arma Partido`.
- Repositorio: `malackath/armapartido`.
- Base vigente verificada: `origin/demo/integracion` (`4e1ab44` al retomar).
- Objetivo: demo comercial para un club de pádel, con Mostrador, armado de partidos, jugadores virtuales claramente identificados, reservas reales e indicadores.
- Guías actuales: DEVELOPMENT_STATUS.md, TODO.md, DEMO_GUIDE.md y última entrada de HANDOFF.md, contrastadas con el código. No considerar terminada una tarea solo porque un documento lo diga.
- Mantener dueños de archivos de AGENTS.md, PRs a `demo/integracion`, sin tocar `main`, sin fusionar PR #3 ni publicar sin orden. No cambiar Firebase, Cloudflare, DNS, WhatsApp ni el Worker compartido.

## Consulta (fuera de este repositorio)

- Carpeta: `/Users/bernoxxx/Documents/ChatGPT/Agenda Pacientes`.
- Producto: agenda administrativa odontológica instalable; no es una historia clínica.
- Código, instrucciones, estado, historial y datos propios. Su traspaso está en HANDOFF.md de esa carpeta.
- Base/clave locales en `.consulta-data/`, nunca en este repositorio ni en Git. No reutilizar sus usuarios, claves, contactos ni copias en la demo de pádel.
- La app instalada “Consulta · Agenda de pacientes” no es la app “Armá Partido Club”. El manifiesto específico del club sigue siendo T-14/T-33 y pertenece a Claude Code.

## Dos instalaciones de Armá Partido (requisito confirmado por Ber)

| Instalación | Quién la usa | Pantalla de entrada y funciones |
|---|---|---|
| Teléfono · app del jugador | Jugador | Inicio, recibir invitaciones, Me sumo/No puedo, reservar, próximos partidos y perfil |
| Escritorio · Armá Partido Club | Dueño/encargado | Mostrador/canchas, reservas, centro de control, decisiones e indicadores |

Son dos instalaciones reconocibles, con nombre/ícono y entrada adecuados, sobre la misma aplicación y servidor
del entorno correspondiente. No son dos bases ni dos motores: una aceptación en el teléfono debe reflejarse en
la computadora y viceversa. La instalación no concede permisos: los roles se comprueban en el servidor.

Estado contrastado: la PWA del jugador existe en `vite.config.ts` y `src/App.tsx` ya acepta las pestañas de jugador
y club. T-14/T-33 aún deben completar y comprobar la instalación de escritorio con entrada `/?tab=staff` y nombre
“Armá Partido Club”, sin reemplazar la instalación del jugador. La separación de direcciones jugador/club sigue
D-10; no se hacen cambios de DNS en esta tarea. La aceptación exige ambas apps abiertas simultáneamente y un
turno que cambie en las dos al confirmar/cancelar, sin duplicaciones.

**Discrepancia de instalación a resolver por Claude Code:** al abrir Rambla, `index.html` selecciona
`/clubes/rambla/manifest.webmanifest`, pero esa carpeta/manifiesto no está en `public/clubes/` de la integración
auditada. Por eso no se declara instalada ni validada la app específica de Rambla en el teléfono o escritorio.
T-14/T-33 deben asegurar manifiestos e íconos existentes para ambas entradas, sin tocar los de Los Jacarandás
ni Club del Parque. No se inventa una validación exitosa ni se modifica esa zona del cliente en esta tarea.

## Estado de Armá Partido comprobado al retomar

- PR #4 de reservas seguras integrado (GitHub indica `mergedAt: 2026-12-03T06:03:14Z`). No lo fusionó esta sesión.
- `createDirectBooking`, `createCounterBooking` y `cancelBooking` usan `reservaCrear`/`reservaCancelar` en `src/services/firestoreService.ts`: T-03b ya está en la integración.
- Existen `functions/src/agente.ts`, `functions/src/demo.ts`, `src/demo/escenarios/`, tipos, indicadores y centro de control. No rehacer esas tareas.
- No existe el manifiesto específico “Armá Partido Club”: `public/clubes/` solo contiene los de las demos anteriores. No alterar esas demos para resolverlo.
- Push real al iPhone, prueba de navegador del guion dos veces, manifiesto del club y reglas de la demo siguen pendientes según el tablero actual. El puente externo de WhatsApp sigue fuera de alcance.

## Contradicciones encontradas (registradas, sin asumir cumplimiento)

CURRENT_STATE.md y ARCHITECTURE.md conservan partes de la auditoría anterior: describen reservas del cliente y ausencia de agente/generador que ya existen en la integración. API_CONTRACTS §2.3 también conserva la frase de T-03b como futura aunque su implementación existe. El nuevo DEVELOPMENT_STATUS y HANDOFF son posteriores. Esta sesión no reescribe esas funcionalidades ni declara el ensayo comercial aprobado; registra la discrepancia y verifica código/pruebas. La documentación histórica debe reconciliarse en una tarea aparte antes de usarla como inventario vigente.

El guion de navegador `verify-demo-ia.cjs` exige ejecutarse entre las 8 y las 20 de Uruguay. Al iniciar esta revisión eran aproximadamente las 06:04 UY: no se altera la hora ni el silencio del producto para darlo por aprobado.
