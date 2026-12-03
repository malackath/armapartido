# Guía de la demo comercial (Club Rambla Pádel)

Para quien prepara o presenta la demo (Ber) y para el agente que la retoma (Codex o Claude Code). El guion de lo que se
dice está en DEMO_SCRIPT.md; esta guía dice cómo dejar todo funcionando y qué es real y qué no.

## 1. Qué es real y qué es simulado
- **Real:** el agente que revisa turnos libres y decide, las invitaciones, el "Me sumo" (primero que confirma entra),
  las reservas con candado contra duplicados, el Mostrador, los indicadores, el registro de decisiones y el canal de
  WhatsApp del lado de Armá Partido.
- **Simulado y rotulado "Virtual":** solo la decisión de los 150 jugadores de prueba (`demo-v001…`), que contestan
  solos en 15–60 s. Igual pasan por las mismas funciones que un jugador real.
- **No conectado todavía:** el puente con el número de WhatsApp (falta el cambio en el Worker, con permiso de Ber) y el
  push al iPhone (falta la clave VAPID). Mientras tanto, el centro de control tiene un **Probador de WhatsApp**
  rotulado: escribe como Martín y ejecuta lo mismo que el puente real, sin pasar por Meta.

## 2. Cuentas y direcciones
- Mac del club: `https://rambla.armapartido.com` (o `https://demo.armapartido.com/?club=rambla`) → "Entrar como
  dueña del club" (Sofía Rodríguez, 3ra). Menú del avatar → **Centro de control**.
- iPhone del jugador: misma dirección → "Entrar como jugador (5ta)" (Martín Silva = "Vos").
- `club-demo.armapartido.com` abre el mismo club (alias).
- Hoy (03/12) esas direcciones muestran la versión publicada anterior: lo de este documento está en la rama
  `demo/integracion` y se publica con la orden escrita de Ber (TODO.md punto 4).

## 3. Antes de presentar
1. Presentar **de día, entre las 9 y las 19 h**. De 23 a 8 la app no manda avisos (regla del producto) y el turno del
   guion necesita 2 h 30 por delante.
2. Centro de control → Escenario **Base** → **Reiniciar**. En "En vivo" aparece "Escenario base cargado" y "Cancha 3
   HH:MM libre → busca …".
3. Dejar la Mac en el centro de control (el latido cada 5 s hace contestar a los virtuales) y el iPhone en Inicio.

## 4. Los 10 escenarios y cómo se ven

| # | Escenario | Cómo se muestra | Prueba automática |
|---|---|---|---|
| 1 | Un jugador pide partido por WhatsApp | Probador: "quiero jugar hoy a la noche" → "armé Cancha 2, hoy a las 21:30 y ya estás adentro" | WA9b, WA10 |
| 2 | La IA revisa horarios y busca jugadores | "Ver por qué" → candidatos en orden y excluidos con motivo | AG2 |
| 3 | La IA invita a los autorizados | En vivo "Avisó a N (1ra tanda)"; en el iPhone aparece la invitación | AG3 |
| 4 | Los jugadores confirman | iPhone **Me sumo**; virtuales en 15–60 s (o "Forzar respuesta") | AG4, AG5, WA5 |
| 5 | Se reserva el partido | En vivo "Cancha 3 … reservada · candado OK" | AG5, AG6 |
| 6 | Se actualiza el calendario del club | Estado de canchas en el centro de control y grilla del Mostrador | AG5 |
| 7 | Un jugador cancela y la IA busca suplente | **Cancelación de un partido** → "se bajó un jugador → busca reemplazo" | AG8, WA8 |
| 8 | La IA detecta una cancha vacía | Al cargar el escenario: "Cancha 3 libre → busca 5ta a 6ta" | AG1 |
| 9 | El dueño supervisa la IA | Admin → **Decisiones de la IA** y **Panel en vivo** | navegador |
| 10 | El jugador ve sus partidos en el iPhone | Inicio → "Tu próximo partido" | navegador |

Prueba de los 10 en dos navegadores (Mac 1440 px + iPhone 390 px), entre las 8 y las 20 h UY:

```
node scripts/verify-demo-ia.cjs http://127.0.0.1:5173 ./capturas-demo-ia
```

## 5. Correr todo en la nube de Claude o en la Mac (emuladores)
1. `functions/.env.local` (no se sube): `SIN_DISPARADORES=1` y `DEMO_ENV=1`.
2. `cd functions && npm install && npm run build && cd ..`
3. Emuladores + app:
   `npx -y firebase-tools@15 emulators:exec --project demo-armapartido --only auth,firestore,functions 'VITE_USE_EMULATORS=1 VITE_DEMO_MODE=1 VITE_DEMO_PASSWORD=prueba-local-123 VITE_PLATFORM_OWNER_EMAILS=plataforma@demo.armapartido.com npx vite --host 127.0.0.1 --port 5173 --strictPort'`
4. En otra terminal: `FIREBASE_EMULATORS=1 DEMO_PASSWORD=prueba-local-123 npx tsx scripts/seed-demo.ts`, y después
   cargar el escenario desde el centro de control (o con `H.loadScenario` del harness de pruebas).
5. Pruebas del servidor: `cd functions && npm test` (o `bash functions/test/run-all.sh` con los emuladores ya
   prendidos). Puras: `npx tsx scripts/test-demo-agente.ts` y `npx tsx scripts/test-conversacion.ts`.

## 6. Si algo no anda
- "No hay invitaciones": ¿es de noche (23 a 8)? El centro de control lo dice en En vivo. Cargar el escenario de día.
- "Martín no está en la primera tanda": el agente avisa primero a los que llevan más días sin jugar; entre las 12:30 y
  las 20 casi siempre entra (probado en 9 de 11 horas). Igual puede sumarse desde el link o por WhatsApp.
- "Los virtuales no contestan": la Mac tiene que tener el centro de control abierto (latido cada 5 s); si no, el reloj
  del servidor lo hace cada minuto. "Forzar respuesta" los hace contestar ya.
- Volver a empezar: **Reiniciar** con el escenario elegido. No toca Los Jacarandás ni Club del Parque.
