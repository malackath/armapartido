# WhatsApp: auditoría del número de demos y diseño del canal para Armá Partido

Pedido de Ber (03/12/2026): reutilizar el número **+598 94 202 607** (hoy dedicado a demos de otros proyectos),
auditar su integración antes de tocarla, y que el jugador use indistintamente la app o WhatsApp con sincronización
real. **Esta entrega solo audita y diseña: no se tocó el número, el Worker, la base ni Meta, y no se mandó ningún
mensaje.** Cualquier cambio en la integración existente necesita el OK escrito de Ber (es de otro proyecto).

## 1. Auditoría de lo que existe (solo lectura, 03/12/2026)

Dónde está: proyecto **CorreoMalackath** en la Mac de Ber (`/Users/bernoxxx/Projects/CorreoMalackath/app`),
publicado como Cloudflare Worker `correo-malackath` (inbox.malackath.com). No está en este repo.

| Pieza | Qué es |
|---|---|
| API | WhatsApp Cloud API oficial de Meta (`graph.facebook.com/v23.0`) |
| Cuenta | WABA "Malackath Labs" (id 30166552446280118); número 094 202 607, `WA_PHONE_ID` 1517123228153361 |
| Webhook | El mismo Worker: verificación `hub.verify_token` (`WA_VERIFY`) y firma `X-Hub-Signature-256` (`WA_APP_SECRET`) |
| Secretos | `WA_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY` como secretos del Worker (`wrangler secret`); inventario en Secret Manager `arnelli-infra`. No se leyeron |
| Datos | D1 `correo-malackath`: `wa_chats` (con `demo`, `demo_menu`, `proyecto`, `numero_id`…), `wa_mensajes`, `wa_ajustes` (`demo_modo`, `ia_prendida`, `ia_modo`), plantillas |
| Menú de demos | `src/demo.js` → `PERFILES`: "Obras de arte (arnelli.com)", "La Gloria (delivery)", **"Reservar una cancha de pádel (Armá Partido)"** (clave `canchas`), "Dentista". `demo_modo = 'todos'`: a todo el que escribe se le ofrece el menú |
| IA que contesta | Workers AI de Cloudflare (cupo gratis diario). Candado `WA_IA = "solo:<número de Ber>"` y modo en el panel. El 02/12 se agotó el cupo gratis (error 4006) y la IA dejó de contestar hasta las 00:00 UTC |
| Bandeja | inbox.malackath.com muestra los chats de WhatsApp y deja contestar a mano, con plantillas aprobadas |
| Publicación | `npx wrangler deploy` desde la Mac, siempre con frase escrita de Ber (lo frena el control de seguridad de la Mac) |

### Hallazgos
1. **Ya existe una "demo de Armá Partido" por WhatsApp, pero es simulada**: el perfil `canchas` es una IA que
   actúa de recepcionista con clubes inventados (Club Pádel Pocitos, Punta Carretas Pádel, Carrasco Pádel Center),
   precios de ejemplo y horarios generados. **No toca Firebase**: no hay reservas reales ni sincronización con la app.
   Choca con la regla de Ber ("no simular reservas ni el motor") y con el club de la demo (Club Rambla Pádel).
2. **Un número = un webhook.** Meta manda todos los mensajes del 094 al Worker `correo-malackath`. Para que
   Armá Partido reciba mensajes, el Worker tiene que reenviarle los de los chats que eligen Armá Partido. No hay
   forma de "compartir" el número sin tocar ese Worker.
3. El token de envío vive en el Worker. Si Armá Partido manda mensajes por su cuenta necesitaría una copia del token
   (más superficie de riesgo) o pedirle al Worker que los mande.
4. Riesgo de cuenta: el 02/12 Meta respondió "Blocked by Integrity" al probar un WhatsApp Flow. Mandar muchos
   mensajes salientes desde un número nuevo puede bajar su calidad y limitarlo. La demo debe usar pocos y solo a
   números que escribieron antes (Ber).
5. Los avisos salientes fuera de las 24 h desde el último mensaje del jugador solo se pueden mandar con **plantillas
   aprobadas por Meta**, y esas tienen costo por mensaje según la tabla de Meta para Uruguay
   ([precios oficiales](https://developers.facebook.com/docs/whatsapp/pricing)). Dentro de las 24 h, las respuestas
   son gratis. Meta anunció cambios de precios para mensajes de servicio y utilidad: verificar antes de activar.
6. Las demos de otros proyectos (La Gloria, obras, dentista) se comparten el mismo número y la misma bandeja: un
   cambio en el Worker puede romperlas. Cualquier cambio debe ser aditivo y probado con `wrangler dev --remote`.

## 2. Diseño propuesto (no implementado; necesita OK de Ber, ver DECISIONS D-06 y D-07)

```
 iPhone de Ber ──WhatsApp──► Meta ──webhook──► Worker correo-malackath (sin cambios para otras demos)
                                                   │  chat.demo === 'armapartido'  (perfil nuevo o el 'canchas' reemplazado)
                                                   ▼  POST firmado (HMAC) con el mensaje
                                     Cloud Function `waEntrada` (Armá Partido, onRequest, southamerica-east1)
                                                   │  1. identifica al jugador (vínculo wa_id ↔ uid)
                                                   │  2. interpreta: botones y palabras (gratis) | capa LLM opcional
                                                   │  3. ejecuta con las MISMAS funciones del servidor
                                                   │     (claimSeat, declineInvite, respondToMatch, reservaCrear…)
                                                   ▼  respuesta (texto + botones)
                                     Worker la manda por la API de Meta (el token queda en un solo lugar)

 Avisos salientes: notify() ──► canal 'whatsapp' (si el jugador lo vinculó y lo prendió)
                               ──► POST firmado a /wa/enviar del Worker ──► Meta
```

- **Sincronización real**: WhatsApp no tiene estado propio. Todo pasa por Firestore y las mismas funciones; si Ber
  toca "Me sumo" en WhatsApp, la app del iPhone y la Mac lo ven al instante, y al revés.
- **Vinculación**: en la app, Perfil → Avisos → "WhatsApp": muestra un código de 6 dígitos y un link
  `wa.me/59894202607?text=ARMA%20123456`. Al mandarlo, el Worker lo reenvía, `waEntrada` guarda el vínculo y desde ahí
  ese chat queda en el perfil Armá Partido. Sin código no se vincula (nadie puede hacerse pasar por otro jugador).
- **Qué se puede hacer por WhatsApp (versión 1, con botones, sin IA)**: recibir la invitación "Falta uno / turno
  libre" con botones **Me sumo** / **No puedo**; recibir "Partido confirmado"; "Mis partidos"; "Bajarme" de un
  partido (con confirmación); "Quiero jugar hoy" (crea un pedido real con la franja que elija de una lista).
- **Ventana de 24 h**: para la demo, Ber manda "hola" al 094 antes de empezar; así toda la demo va dentro de la
  ventana y sin costo de plantillas. Fuera de la demo, los avisos usarían una plantilla de utilidad aprobada (costo,
  decisión de Ber).
- **Etiquetas**: los mensajes del canal quedan en `agentDecisions.actions` con `channel: 'whatsapp'`.
- **Virtuales**: nunca reciben WhatsApp (`isFakePlayer`).

## 3. Contrato entre el Worker y Armá Partido (propuesto)
- `POST https://southamerica-east1-<proyecto>.cloudfunctions.net/waEntrada`
  Cabecera `X-AP-Firma: sha256=<HMAC del cuerpo con WA_PUENTE_SECRET>`. Cuerpo:
  `{ waId, numeroId, tipo: 'text'|'interactive', texto?, botonId?, mensajeId, fecha }`.
  Respuesta: `{ enviar: [{ tipo: 'text'|'botones'|'lista', texto, botones?: [{id,titulo}] }] }` (el Worker la manda).
- `POST https://inbox.malackath.com/wa/enviar` (nuevo en el Worker) con la misma firma:
  `{ waId, mensajes: [...] , plantilla?: { nombre, idioma, valores[] } }`. El Worker rechaza si el chat no está
  vinculado a Armá Partido o si está fuera de la ventana y no viene plantilla.
- Secreto compartido `WA_PUENTE_SECRET`: en Secret Manager de `armapartido-demo` y como secreto del Worker.
- Idempotencia: `mensajeId` de Meta se guarda en `waEntradas/{mensajeId}` para no procesar dos veces.

## 4. Datos nuevos (Armá Partido)
- `waLinks/{waId}` (solo servidor): `{ uid, clubId, linkedAt, lastInboundAt }` (`lastInboundAt` decide la ventana de 24 h).
- `users/{uid}/private/whatsapp`: `{ waId, enabled }` (el jugador lo ve y lo apaga).
- `waLinkCodes/{codigo}`: `{ uid, expiresAt }` (10 minutos).
- `waEntradas/{mensajeId}`: idempotencia, 7 días.

## 5. Qué hace falta de Ber antes de construir esto
1. OK para cambiar el Worker `correo-malackath` (perfil nuevo Armá Partido, reenvío y `/wa/enviar`), sabiendo que
   comparte número y bandeja con otras demos.
2. Qué hacer con el perfil `canchas` simulado actual: reemplazarlo por el real o sacarlo del menú.
3. Si se aceptan costos de plantillas para avisos fuera de la ventana de 24 h (para la demo no hace falta).
