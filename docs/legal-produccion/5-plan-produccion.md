---
title: "Armá Partido · Plan del entorno de producción para clubes reales (v1)"
---

> v2 (06/12/2026): ajustado a la decisión de Ber de un entorno por club.
> Plan, no ejecución: **no se creó nada, no se gastó nada y no se publicó nada.** 06/12/2026.
> Se apoya en: `docs/DOMINIOS.md` (rama demo/integracion), `docs/AGENTE_ALTA_CLUB.md` (PR #19) y el *Manual de puesta en marcha v1* (Manual-alta-clubes/puesta-en-marcha-v1).

## 1. La idea en una frase

**Cada club real tiene su propio entorno de producción** (su Firebase, su publicación y su dirección `<club>.armapartido.com`), separado de los otros clubes y de la demo. La demo (`armapartido-demo`) sigue como está, para mostrar y probar.

**Decidido por Ber el 06/12/2026: opción B, uno separado por cada club.**

### ¿Uno para todos o uno por club?

| | **A. Uno para todos los clubes (recomendado)** | B. Uno separado por cada club |
|---|---|---|
| Cuenta del jugador | Una sola cuenta y una sola categoría en todos los clubes (regla del producto) | Una cuenta distinta por club: **rompe la regla** y "Mis jugadores en otros clubes" |
| Separación entre clubes | Por permisos y reglas cerradas (ya probadas: un club no ve lo de otro) | Total |
| Trabajo por club nuevo | Dar de alta el club + su dirección (≈ 1 hora) | Crear y configurar un proyecto entero (≈ 1 día) |
| Publicar mejoras | Una vez para todos | Una vez por club |
| Costo | El mismo proyecto, casi fijo | Crece con cada club |
| Sitio central futuro (buscar en varios clubes) | Sale natural | Muy difícil |

**Qué implica la opción B elegida**
- El jugador crea **una cuenta por cada club** donde juega, y su categoría puede quedar distinta en cada club.
- Dejan de funcionar entre clubes: "Mis jugadores en otros clubes", invitados de otros clubes y aceptar invitaciones de otros clubes. Dentro de cada club todo sigue igual.
- El sitio central futuro (buscar horario en varios clubes) va a necesitar un trabajo aparte para juntar los clubes.
- Cada mejora se publica club por club (se automatiza con un script, pero tarda más y hay que verificar cada uno).
- A favor: los datos de cada club quedan totalmente aislados, un problema en un club no toca a los otros, y si un club se va, se le entrega y se borra su proyecto entero.

## 2. Qué queda separado de la demo

| | Demo (hoy) | Producción (nueva) |
|---|---|---|
| Firebase | `armapartido-demo` | uno por club: `ap-<club>` (ej. `ap-rambla`) |
| Páginas (Cloudflare) | `armapartido-demo` | uno por club: `ap-<club>` |
| Direcciones | demo., rambla., club-demo., padelclub. | `<club>.armapartido.com` (jugador) y `<club>-club.armapartido.com` (mostrador) |
| Cuentas | ficticias, clave compartida | reales, mail confirmado |
| Funciones de demo (virtuales, escenarios, centro de control de demo) | encendidas | **nunca** |
| Reglas de la base | cerradas de demo | `firestore.rules` cerradas, con pruebas |
| Mails | solo a Ber (`MAIL_SOLO_A`) | a los jugadores reales |
| Clave de avisos (VAPID) | la de demo | una propia |
| Respaldos | sin plan | diarios y semanales (punto 5) |

No comparten nada: una cuenta de demo no existe en producción, y reiniciar la demo nunca toca a un club real.

## 3. Antes de crear: lo que falta en la app

Cosas que la app necesita antes de recibir datos de gente real. Las hace el equipo técnico en ramas, sin publicar hasta la orden de Ber.

1. **Páginas legales**: `/terminos` y `/privacidad` con los textos ya revisados por el abogado, y enlace desde la casilla de aceptación del registro (hoy la casilla dice "Acepto las condiciones de uso" pero no enlaza a ningún texto).
2. **Cerrar mi cuenta**: botón en Perfil → Ajustes que borra o anonimiza los datos (derecho de supresión). Hoy no existe.
3. **Quitar el selector de rol de demo** en producción (pendiente técnico 3 del proyecto).
4. **Palabras reservadas** `club` y `club-demo` (tarea T-33), para que `club.armapartido.com` no se lea como un club.
5. **Página de error clara** si alguien sin rol abre la app del mostrador (hoy vuelve a Inicio sin mensaje).
6. **Alerta si el reloj del agente se detiene** (hoy no existe; ver AGENTE_ALTA_CLUB §5.4).

## 4. Puesta a punto (una vez, y después repetida por cada club)

Cada paso necesita la orden escrita de Ber en el hilo. Los marcados con 💲 son los que generan gasto (ver punto 7).

| # | Paso | Quién |
|---|---|---|
| P-00 | Script `nuevo-club-produccion` que repite P-05 a P-08b y R-01 para cada club, y script para publicar una mejora en todos los clubes de una vez con verificación de cada uno. | Equipo |
| P-00b | Pedir a Google que suba el límite de proyectos con facturación de la cuenta de Ber (por defecto suele ser bajo, unos 5; el pedido es gratis). | Ber, con un clic que preparo |
| P-05 💲 | **Por cada club:** crear el proyecto Firebase `ap-<club>`, pasarlo a Blaze y ponerle **alerta de presupuesto en US$10/mes** (avisa por mail, no corta). Elegir dónde se guarda la base: **no se puede cambiar después** (ver pregunta 4 al abogado). Recomendado técnico: São Paulo, igual que las funciones. | Ber crea el proyecto y pone la tarjeta; el resto, equipo |
| P-05b | Activar Authentication (mail y clave), Firestore, Storage, Cloud Messaging; generar su clave de avisos. | Equipo |
| P-05c | Secretos en Secret Manager: clave de Resend (de la cuenta de Armá Partido). Sin `MAIL_SOLO_A`. | Equipo |
| P-05d | Publicar reglas cerradas, índices y funciones **sin** modo demo. Pasar las pruebas de reglas y de servidor antes. | Equipo |
| P-06 | Restringir la clave web de Firebase a `*.armapartido.com` (gratis). También en la demo. | Equipo |
| P-07 | Por cada club: crear Pages `ap-<club>` con `<club>.armapartido.com` y `<club>-club.armapartido.com`. | Equipo |
| P-08 | Dominios autorizados en Firebase + entrada con dirección propia (T-37). | Equipo |
| P-08b | Darle a Ber el rol de Plataforma en producción, solo con su mail confirmado. | Equipo |
| R-01 | Respaldos automáticos (punto 5) y probar una restauración en un proyecto de prueba. | Equipo |
| R-02 | Ensayo general: crear el entorno de un **club de prueba** con el script, hacer la prueba acompañada del manual (paso 7) y borrarlo. | Equipo + Ber |

## 5. Respaldo

- **Copia diaria automática** de la base (Firestore, función nativa de Google), se guarda 7 días.
- **Copia semanal** que se guarda 14 semanas.
- **Fotos** (Storage): copia mensual a un depósito aparte.
- **Para el club**: exportar a planilla sus reservas, clientes y ventas (ya existe la exportación de clientes; se completa al dar la baja).
- **Prueba de restauración** cada 3 meses, en un proyecto aparte, nunca encima de producción.
- Costo: centavos de dólar por mes con pocos clubes.

## 6. Alta de un club real, paso a paso

Basado en el Manual de puesta en marcha v1 (para el dueño) y AGENTE_ALTA_CLUB (técnico).

| # | Paso | Quién | Dónde está explicado |
|---|---|---|---|
| 1 | Firma de las condiciones para clubes y elección de plan. Primera factura. | Ber + club | `3-condiciones-para-clubes` |
| 2 | El club pasa sus datos: nombre, dirección, canchas, horario, logo, color, mails del dueño y del personal. | Dueño | Manual, paso 2 |
| 3 | Crear el entorno propio del club con el script (Firebase, publicación, respaldos, reglas) y darlo de alta adentro: club, canchas, horario, precios iniciales, plan. ≈ medio día. | Equipo (Ber pone la tarjeta en el proyecto nuevo) | Manual, paso 1 |
| 4 | Direcciones `<club>` y `<club>-club`: en Pages `ap-<club>` y en dominios autorizados. Manifiesto e ícono del club. | Equipo | DOMINIOS §9 |
| 5 | El dueño crea su cuenta en la dirección del club; el equipo le da el rol Administrador. | Dueño + equipo | Manual, paso 3 |
| 6 | El dueño da roles a encargados y cantina. | Dueño | Manual, paso 3 |
| 7 | Instalar "AP Club" en la computadora del mostrador (Chrome o Edge). | Dueño | Manual, paso 4 |
| 8 | Decisiones del club: precios, cancelación, seña, quién se suma, Falta uno. | Dueño | Manual, pasos 2 y 8 |
| 9 | Cartel con QR y link para los jugadores. | Dueño | Manual, paso 6 |
| 10 | Primera prueba acompañada (reserva, Mostrador, invitación, Me sumo, cancelación). | Equipo + dueño | Manual, paso 7 |
| 11 | **Agente apagado las primeras 2 semanas.** Después, prueba de aceptación del reloj y encendido con franja chica y `maxPerRun: 2`. | Equipo | AGENTE_ALTA_CLUB §6 |
| 12 | Lista de cierre firmada por los dos. | Equipo + dueño | Manual, paso 9 |

## 7. Gastos nuevos (para que Ber decida)

| Qué | Cuánto | Cuándo | ¿Obligatorio? |
|---|---|---|---|
| Firebase de producción (Blaze) | **≈ US$0 a 5 por mes por club** (cada proyecto tiene su propia capa gratis; el reloj del agente corre cada minuto y lee la base). Alerta de presupuesto en US$10 por club. | Al crear cada club | Sí |
| Reloj del agente (Cloud Scheduler) | Google da 3 relojes gratis por cuenta de facturación; la demo usa 1. Los 2 primeros clubes gratis; desde el 3ro, **US$0,10 por mes por club**. | Igual | Sí |
| Respaldos | Centavos por mes | Igual | Sí (recomendado) |
| Cloudflare Pages y direcciones | US$0 (un proyecto por club; alcanza para muchos clubes) | — | — |
| Mails (Resend) | Una sola cuenta para todos los clubes. US$0 hasta **100 mails por día** y 3.000 por mes **sumando todos los clubes**. Con uno o dos clubes activos se pasa: el plan Pro cuesta **US$20 por mes** (50.000 mails). | Probablemente desde el 2do club | Sí, pronto |
| Abogado | A cotizar (pregunta 14). | Antes del primer club | Sí |
| Contador / forma para facturar | A cotizar. | Antes de la primera factura | Sí |
| Inscripción ante la URCDP | A confirmar con el abogado (el trámite en sí se hace en línea). | Antes del primer club | Según abogado |
| Mercado Pago | US$0 para Armá Partido; la comisión la paga cada club en su cuenta. Hoy no está disponible en la app. | Más adelante | No |
| WhatsApp de producción | Fuera de este plan. | — | No |

## 8. Lo que todavía no está validado y cómo arrancar igual

| Sin validar | Cómo se maneja en el primer club |
|---|---|
| Reloj del agente en la nube | Agente apagado 2 semanas; prueba de aceptación (AGENTE_ALTA_CLUB §6) antes de encender. |
| Safari y Edge en computadora | Instalar AP Club con Chrome; probar Edge/Safari en la puesta en marcha. |
| Android real | Probarlo en la primera prueba acompañada (al menos un Android en la lista de cierre). |
| Avisos de iPhone con la app en segundo plano | Repetir pruebas 3 y 6 antes del alta; mientras tanto, la invitación igual aparece en la app y en el mail. |
| Mercado Pago | No se ofrece: "Pagás en el club, como siempre". |

## 9. Orden sugerido

1. Abogado y contador con los borradores (Ber).
2. En paralelo, el equipo hace los puntos 3.1 a 3.6 en una rama (sin publicar).
3. El equipo arma los scripts P-00 (crear un club entero y publicar en todos).
4. **Decidido por Ber (06/12): no se crea ningún proyecto de producción hasta que conteste el abogado.** Con su respuesta sobre dónde guardar los datos: ensayo completo con un club de prueba (R-02).
5. Primer club real: alta paso a paso (punto 6).
