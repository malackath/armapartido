# Avisos push en iPhone (PWA): configuración

Estado al 03/12/2026: el código está completo (`src/lib/fcm.ts`, `public/firebase-messaging-sw.js`,
`functions/src/notify.ts`), pero **la demo publicada no tiene la clave Web Push (VAPID)**, así que hoy no llega
ningún push. Todo lo de abajo es gratis.

## 1. Requisitos de Apple
- iPhone con **iOS/iPadOS 16.4 o más nuevo**.
- La app tiene que estar **instalada en la pantalla de inicio** (Safari → Compartir → "Agregar a inicio") y
  **abierta desde ese ícono**. En Safari común no hay push.
- El permiso se pide **después de un toque** del usuario (ya es así: botón "Activar avisos" en la campanita y en
  Perfil → Avisos llaman a `obtainFcmDeviceToken`).
- El manifiesto debe tener `display: standalone` (ya lo tiene en `vite.config.ts`) y servirse por HTTPS.
- Ajustes del iPhone → Notificaciones → "Armá Partido" (o el nombre del club) → Permitir. Modo Concentración /
  No molestar los silencia.
- Referencias: [Apple: enviar web push en web apps](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md),
  [requisitos especiales de iOS](https://pushpad.xyz/blog/ios-special-requirements-for-web-push-notifications),
  [OneSignal: web push en iOS](https://documentation.onesignal.com/docs/web-push-for-ios).

## 2. Firebase (una vez, gratis)
1. Consola de Firebase → proyecto `armapartido-demo` → Configuración del proyecto → **Cloud Messaging** →
   "Certificados push web" → **Generar par de claves**. Copiar la **clave pública** (no es secreta: va en la app).
2. Agregarla al build de la demo como `VITE_FIREBASE_VAPID_KEY=<clave pública>` en
   `Paddle.URU/demo-build/.env.production.local` (en la Mac; nunca en el repo).
3. Confirmar que la API "Firebase Cloud Messaging API (V1)" esté habilitada en Google Cloud (viene con Firebase).
4. Las funciones ya mandan el push con `firebase-admin` (`sendEachForMulticast`), sin claves extra.

Claude Code puede hacer los pasos 1–3 en el navegador de la Mac con Ber mirando (T-11).

## 3. Cómo encaja en el código
- `src/lib/fcm.ts`: registra `/firebase-messaging-sw.js` con su propio alcance, pide permiso, obtiene el token con la
  VAPID y lo guarda en `users/{uid}/fcmTokens/{id}` (`platform: 'ios'` detectado por el navegador).
- `functions/src/notify.ts`: guarda el aviso en la bandeja y manda el push a los tokens con `enabled == true`; borra
  los tokens que Apple/Google dan por vencidos. El toque abre `/?tab=<pestaña>&clubId=<club>`.
- Jugadores virtuales (`demo-*`) nunca reciben push.

## 4. Prueba (criterio 4 del plan)
1. Ber instala la app del club demo en el iPhone y entra con su cuenta de jugador.
2. Campanita → "Activar avisos" → Permitir.
3. Desde la Mac, Centro de control → "Mandar aviso de prueba" (o abrir una búsqueda con el agente).
4. Con el iPhone bloqueado, tiene que llegar el aviso; al tocarlo abre "Armar partido".
5. Captura del aviso recibido en el PR de T-11.

## 5. Problemas conocidos
- Si el iPhone tenía instalada una versión vieja del ícono, borrarlo y volver a agregarlo después de publicar la VAPID.
- Hay dos service workers (Workbox para la app y el de FCM con otro alcance). En iOS funciona, pero si un aviso
  no llega, lo primero es revisar en Safari (Mac) → Desarrollo → el iPhone → Service Workers.
- iOS puede dejar de entregar si el usuario borra el ícono: el token queda inválido y `notify.ts` lo limpia en el
  siguiente envío.
- Como respaldo, el aviso siempre queda en la campanita de la app (Firestore en tiempo real) y, si se aprueba, por
  WhatsApp (docs/WHATSAPP.md).

## 6. Subdominios (plan en `docs/DOMINIOS.md` §8)
- Cada dirección instalada en el iPhone es una app distinta, con su propio permiso y su propio token. Para la demo,
  Ber instala **`rambla.armapartido.com`** (no `demo.armapartido.com`) y activa los avisos ahí.
- `firebase-messaging-sw.js` se sirve igual en todos los subdominios (mismo build): nada que configurar por subdominio.
- La clave VAPID es por proyecto Firebase: una para `armapartido-demo` (esta guía) y otra para producción cuando exista.
- Antes de instalar, el subdominio tiene que estar agregado en Cloudflare Pages y en los dominios autorizados de
  Firebase Auth (pasos P-01 y P-03 de DOMINIOS.md, con orden de Ber).
