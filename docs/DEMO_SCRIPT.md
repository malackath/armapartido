# Guion de la demo comercial (para Ber)

Duración: 12 minutos. Dos pantallas: la **MacBook** (app del club, la que mira el dueño del club) y tu **iPhone**
(app del jugador). Lo que hacen los jugadores "Virtual" es simulado y se ve etiquetado; todo lo demás es real.

> Este guion queda listo cuando estén hechas las tareas P0 del tablero. Hasta entonces, los nombres de botones son
> los propuestos y pueden ajustarse tras tu OK a las vistas previas.

## El día antes
1. En el iPhone: abrir la app del club demo en Safari, compartir → "Agregar a inicio", abrirla desde el ícono,
   entrar con tu cuenta de jugador y aceptar los avisos. Pedirle a Claude Code una invitación de prueba y confirmar
   que llega con la pantalla bloqueada.
2. En la Mac: abrir la app del club en Chrome → "Instalar Armá Partido Club". Entrar como dueño del club demo.
3. Hacer un ensayo completo con el escenario "base".

## 15 minutos antes
1. Mac → Centro de control → Escenario **base** → **Reiniciar**. Esperar en "En vivo" la línea "Escenario base cargado".
2. Virtuales: aceptan 65 %, no contestan 10 %, demora 15–60 s (valores por defecto). La demo va en tiempo real (x10 no existe todavía, T-12).
3. Revisar: Wi-Fi o datos en los dos equipos, sonido del iPhone encendido, modo No molestar apagado.
4. Dejar en la Mac la pantalla **Mostrador** y en el iPhone la pantalla **Inicio**.

## La demo

| Paso | Qué hacés | Qué pasa (real) | Qué decís |
|---|---|---|---|
| 1 | Mostrás el Mostrador en la Mac | La grilla muestra la **Cancha 3 libre** en un par de horas | "Esta cancha hoy queda vacía. Eso es plata que el club pierde." |
| 2 | Esperás o tocás **Ejecutar ahora** en el Centro de control | El agente detecta el turno libre y abre la búsqueda; aparece en "En vivo" | "La app se dio cuenta sola." |
| 3 | Abrís **Decisiones de la IA** → la última | Lista de candidatos con su categoría y por qué fueron o no avisados | "No avisa a cualquiera: misma categoría, que pueda a esa hora, que no esté jugando, que no haya pedido no jugar con alguien." |
| 4 | Mostrás el iPhone | Llega el aviso "Falta gente para jugar hoy…" | "Así le llega al jugador." |
| 5 | Tocás el aviso → **Me sumo** | Quedás adentro (1/4) y la Mac lo muestra al instante | "Un toque y está." |
| 6 | Mirás "En vivo" en la Mac | Los jugadores **Virtual** aceptan o rechazan en segundos | "Estos son jugadores de prueba que responden solos; en un club real son sus socios." |
| 7 | — | Al completarse 4/4 la cancha queda **reservada** y te llega "Partido confirmado" | "Partido armado sin que el encargado haga nada." |
| 8 | En el Mostrador intentás reservar la Cancha 3 a esa hora | "Ese turno se acaba de ocupar" | "Imposible reservar dos veces." |
| 9 | Abrís **Panel en vivo** | Ocupación sube, "Recuperado hoy" suma el turno, "Partidos generados" +1 | "Esto es lo que la app le devuelve al club cada día." |
| 10 | Volvés a **Decisiones de la IA** | La decisión dice cómo terminó, en cuánto tiempo y cuánto recuperó | "Todo queda explicado y registrado." |

Extra si hay tiempo: Centro de control → **Simular cancelación** → un jugador se baja de un partido confirmado y la
app busca reemplazo sola ("Falta uno").

## Si algo falla
- **No llega el push**: el aviso igual está en la campanita de la app; abrí la app y seguí. (Revisar después
  permisos de avisos del iPhone.)
- **Nadie virtual acepta**: Centro de control → **Forzar respuesta** sobre un virtual.
- **La Mac no se actualiza**: recargar la página (los datos están en el servidor, no se pierde nada).
- **Algo raro en general**: Escenario base → Reiniciar (30 segundos) y empezar de nuevo.

## Después
- Centro de control → Reiniciar, para que la próxima vez arranque limpio.
- Contale a Claude Code qué preguntó el cliente: va a la lista de mejoras.
