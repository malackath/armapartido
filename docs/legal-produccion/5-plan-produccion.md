---
title: "Armá Partido · Plan del entorno de producción para clubes reales (v1)"
---

> Plan, no ejecución: **no se creó nada, no se gastó nada y no se publicó nada.** 06/12/2026.
> Se apoya en: `docs/DOMINIOS.md` (rama demo/integracion), `docs/AGENTE_ALTA_CLUB.md` (PR #19) y el *Manual de puesta en marcha v1* (Manual-alta-clubes/puesta-en-marcha-v1).

## 1. La idea en una frase

Un **entorno de producción** nuevo, totalmente separado de la demo, donde viven **todos los clubes reales**, cada uno con su espacio y su dirección propia (`<club>.armapartido.com`). La demo (`armapartido-demo`) sigue como está, para mostrar y probar.

### ¿Uno para todos o uno por club?

| | **A. Uno para todos los clubes (recomendado)** | B. Uno separado por cada club |
|---|---|---|
| Cuenta del jugador | Una sola cuenta y una sola categoría en todos los clubes (regla del producto) | Una cuenta distinta por club: **rompe la regla** y "Mis jugadores en otros clubes" |
| Separación entre clubes | Por permisos y reglas cerradas (ya probadas: un club no ve lo de otro) | Total |
| Trabajo por club nuevo | Dar de alta el club + su dirección (≈ 1 hora) | Crear y configurar un proyecto entero (≈ 1 día) |
| Publicar mejoras | Una vez para todos | Una vez por club |
| Costo | El mismo proyecto, casi fijo | Crece con cada club |
| Sitio central futuro (buscar en varios clubes) | Sale natural | Muy difícil |

La opción B solo tendría sentido si un club grande exige por contrato que sus datos estén aparte.

## 2. Qué queda separado de la demo

| | Demo (hoy) | Producción (nueva) |
|---|---|---|
| Firebase | `armapartido-demo` | `armapartido-app` (nombre sugerido) |
| Páginas (Cloudflare) | `armapartido-demo` | `armapartido-app` |
| Direcciones | demo., rambla., club-demo., padelclub. | `app.` (jugador), `club.` (mostrador), `<club>.` por cada club |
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

## 4. Puesta a punto de producción (una sola vez)

Cada paso necesita la orden escrita de Ber en el hilo. Los marcados con 💲 son los que generan gasto (ver punto 7).

| # | Paso | Quién |
|---|---|---|
| P-05 💲 | Crear el proyecto Firebase `armapartido-app`, pasarlo a Blaze y ponerle **alerta de presupuesto en US$10/mes** (avisa por mail, no corta). Elegir dónde se guarda la base: **no se puede cambiar después** (ver pregunta 4 al abogado). Recomendado técnico: São Paulo, igual que las funciones. | Ber crea el proyecto y pone la tarjeta; el resto, equipo |
| P-05b | Activar Authentication (mail y clave), Firestore, Storage, Cloud Messaging; generar su clave de avisos. | Equipo |
| P-05c | Secretos en Secret Manager: clave de Resend (de la cuenta de Armá Partido). Sin `MAIL_SOLO_A`. | Equipo |
| P-05d | Publicar reglas cerradas, índices y funciones **sin** modo demo. Pasar las pruebas de reglas y de servidor antes. | Equipo |
| P-06 | Restringir la clave web de Firebase a `*.armapartido.com` (gratis). También en la demo. | Equipo |
| P-07 | Crear Pages `armapartido-app` con `app.armapartido.com` y `club.armapartido.com`. | Equipo |
| P-08 | Dominios autorizados en Firebase + entrada con dirección propia (T-37). | Equipo |
| P-08b | Darle a Ber el rol de Plataforma en producción, solo con su mail confirmado. | Equipo |
| R-01 | Respaldos automáticos (punto 5) y probar una restauración en un proyecto de prueba. | Equipo |
| R-02 | Ensayo general: dar de alta un **club de prueba** en producción, hacer la prueba acompañada del manual (paso 7) y borrarlo. | Equipo + Ber |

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
| 3 | Plataforma → Dar de alta club en **producción**: club, canchas, horario, precios iniciales, plan. | Equipo | Manual, paso 1 |
| 4 | Dirección `<club>.armapartido.com`: agregarla a Pages `armapartido-app` y a dominios autorizados (P-10). Manifiesto e ícono del club. | Equipo | DOMINIOS §9 |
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
| Firebase de producción (Blaze) | **≈ US$0 a 5 por mes** con 1 a 3 clubes (la mayor parte entra en la capa gratis; el reloj del agente corre cada minuto y lee la base). Alerta de presupuesto en US$10. | Al crear producción | Sí |
| Reloj del agente (Cloud Scheduler) | US$0: Google da 3 relojes gratis por cuenta de facturación; demo + producción usan 2. Con la opción B (uno por club) cada club extra suma US$0,10 por mes. | Igual | Sí |
| Respaldos | Centavos por mes | Igual | Sí (recomendado) |
| Cloudflare Pages y direcciones | US$0 (hasta ~95 clubes con dirección propia) | — | — |
| Mails (Resend) | US$0 hasta **100 mails por día** y 3.000 por mes. Con un club real activo se puede pasar de 100 por día: el plan Pro cuesta **US$20 por mes** (50.000 mails). | Cuando se acerque al tope | No al principio |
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
3. Con la respuesta del abogado sobre dónde guardar los datos: crear producción (P-05 a P-08b), respaldos y ensayo con club de prueba.
4. Primer club real: alta paso a paso (punto 6).
