# Dominio armapartido.com: subdominios, despliegue y configuración de las PWA

Pedido de Ber (03/12/2026): sumar el dominio al plan con los subdominios `app`, `club`, `demo` y `api`, siempre que
encajen con la arquitectura actual. **Este documento es solo plan: no se tocó ningún registro DNS, no se publicó
nada y no hay gastos.** Cada paso de la §9 necesita la orden escrita de Ber en el hilo del trabajo.

Fuentes: código de la rama `demo/integracion`, memoria del proyecto y CLAUDE.md. Los registros DNS de hoy **no se
pudieron leer en vivo** desde la nube (el proxy bloquea las consultas); la §1 sale de lo publicado y anotado.

## 1. Lo que ya existe (no se rompe)

Registros leídos en el panel el 03/12: `armapartido.com` y `www` → `armapartido.pages.dev`; `demo`, `losjacarandas`,
`padelclub`, `rambla`, `club-demo` → `armapartido-demo.pages.dev`; `padelclub-web` → `sitio-padelclub.pages.dev`;
`send`/`rsend` (Resend) y MX de Email Routing. (`losjacarandas.armapartido.com` también existe.)

| Dirección | Qué es | Dónde vive |
|---|---|---|
| `armapartido.com` | página "Muy pronto" | Cloudflare Pages `armapartido` |
| `demo.armapartido.com` | demo publicada (Los Jacarandás, Club del Parque) | Pages `armapartido-demo` + Firebase `armapartido-demo` |
| `padelclub.armapartido.com` | app con marca del prospecto Padel Club | Pages `armapartido-demo` |
| `padelclub-web.armapartido.com` | sitio web de muestra del prospecto | Pages (aparte) |
| `contacto@armapartido.com` | recibe mails (Cloudflare Email Routing → Gmail de Ber) | registros MX, SPF, DKIM |
| envíos de Resend | mails de la app desde armapartido.com | registros de Resend (DKIM/SPF/retorno) |

**No se tocan:** MX, SPF, DKIM, los registros de Resend, `padelclub*` y el proyecto Pages `armapartido`.

## 2. Mapa propuesto

| Subdominio | Para qué | Entorno | Proyecto Pages | Firebase | Cuándo |
|---|---|---|---|---|---|
| `armapartido.com` (y `www` → redirige) | sitio comercial | — | `armapartido` | ninguno | ya está |
| `demo.armapartido.com` | demo para mostrar | DEMO | `armapartido-demo` | `armapartido-demo` | ya está |
| `rambla.armapartido.com` | app del club demo "Club Rambla Pádel" (iPhone de Ber) | DEMO | `armapartido-demo` | `armapartido-demo` | **para la demo comercial** |
| `club-demo.armapartido.com` | app del club para la Mac en la demo (Mostrador, Admin, Centro de control) | DEMO | `armapartido-demo` | `armapartido-demo` | para la demo (opcional, ver §4) |
| `app.armapartido.com` | app del jugador, producción | PRODUCCIÓN | `armapartido-app` (nuevo) | producción (nuevo) | con el primer club piloto |
| `club.armapartido.com` | app del club, producción (Mostrador, Admin) | PRODUCCIÓN | `armapartido-app` | producción | con el primer club piloto |
| `<club>.armapartido.com` | app con el nombre de cada club real | PRODUCCIÓN | `armapartido-app` | producción | uno por club, al darlo de alta |
| `api.armapartido.com` | puertas HTTP públicas (Apple Wallet, imagen de la cuponera, WhatsApp) | PRODUCCIÓN | Worker de Cloudflare | producción | solo cuando haga falta (§6) |

Reglas del mapa:
1. **Un solo nivel de subdominio** (`club-demo`, no `club.demo`): el certificado gratis de Cloudflare cubre
   `armapartido.com` y `*.armapartido.com`, no `*.demo.armapartido.com` (eso pide un certificado pago).
2. **Cada subdominio se engancha a un proyecto Pages por nombre** (sin comodín `*`). Así un club demo nunca cae en
   producción ni al revés, y cada build lleva la configuración de su propio Firebase.
3. **La demo y la producción no comparten nada**: proyecto Pages, proyecto Firebase, cuentas, datos, clave de push,
   mails de origen y variables son distintos (§7).
4. Palabras reservadas que no pueden ser nombre de club: `www, demo, app, admin, api, mail, club, club-demo,
   rambla` (las primeras seis ya lo están en `src/lib/appDelClub.ts` e `index.html`; faltan `club` y `club-demo`,
   tarea T-33). Hoy `club.armapartido.com` se leería como un club llamado "club".

## 3. Compatibilidad con la arquitectura actual

- **Una sola PWA para todos los roles** (React + Vite): sirve igual en cualquier subdominio. El mecanismo "app del
  club" ya lee el subdominio y cambia nombre, ícono y manifiesto (`index.html`, `appDelClub.ts`, `marcaClub.ts`).
- `app` y `club` son **el mismo build** en el mismo proyecto Pages; cambia solo el manifiesto (nombre "Armá Partido
  Club", `start_url=/?tab=staff`), igual que ya se hace por club. Es T-14 extendida: `index.html` elige el
  manifiesto también para `club` y `club-demo`.
- Las funciones (callables) no dependen del dominio: el SDK de Firebase las llama en `cloudfunctions.net`. Por eso
  `api` **no hace falta para la app** (§6).
- Límite a tener en cuenta: Cloudflare Pages gratis acepta 100 dominios propios por proyecto. Alcanza para ~95
  clubes con subdominio propio; pasado eso se cambia a un Worker con ruta `*.armapartido.com/*` (gratis) sin tocar la
  app.

## 4. Autenticación compartida

- **Misma cuenta en todos los subdominios del mismo entorno**: el jugador usa el mismo mail y clave en
  `app.armapartido.com`, `club.armapartido.com` y `<club>.armapartido.com` porque todos usan el mismo Firebase de
  producción. Su categoría, perfil y avisos son los mismos.
- **La sesión no se comparte entre subdominios**: Firebase guarda la sesión por dirección (y cada PWA instalada es
  aparte). Entra una vez por cada app instalada. Es lo normal y es más seguro; armar un "inicio único" entre
  subdominios sería código y riesgo nuevos que no aportan a la demo. Decisión técnica T-D12.
- **Demo y producción tienen cuentas separadas** (proyectos Firebase distintos). Una cuenta de demo no existe en
  producción y viceversa. Así se puede reiniciar la demo sin tocar a nadie real.
- **Dominios autorizados** (Firebase → Authentication → Configuración → Dominios autorizados), por proyecto:
  - `armapartido-demo`: `demo.armapartido.com`, `padelclub.armapartido.com`, `rambla.armapartido.com`,
    `club-demo.armapartido.com` (más los que ya tenga).
  - producción: `app.armapartido.com`, `club.armapartido.com` y cada `<club>.armapartido.com`.
- **Entrar con Google en iPhone** (solo producción; la demo lo esconde): Safari bloquea el almacenamiento de terceros
  y el ingreso con Google puede fallar si `authDomain` es `*.firebaseapp.com`. Arreglo recomendado por Firebase:
  `authDomain = app.armapartido.com` y que `app.armapartido.com/__/auth/*` reenvíe a
  `<proyecto>.firebaseapp.com/__/auth/*` (una Pages Function de pocas líneas, gratis) + agregar
  `https://app.armapartido.com/__/auth/handler` como URI de redirección en el cliente OAuth de Google. Tarea T-37,
  solo al crear producción.
- **Mac del club (T-14)**: en la demo, instalar `club-demo.armapartido.com` deja dos apps separadas en la Mac (la del
  club y, si se quiere, la del jugador) sin que una pise la sesión de la otra. Si Ber prefiere no sumar ese
  subdominio, se instala `rambla.armapartido.com/?tab=staff` y la Mac queda con una sola app (la del encargado).

## 5. CORS

- **Firestore, Auth y Storage** no usan CORS configurable: los protege la cuenta + las reglas. Nada que hacer.
- **Callables**: hoy aceptan pedidos de cualquier origen (lo que hace Firebase por defecto); las protege la cuenta
  y el rol que revisa cada función. Mejora propuesta (T-34, Codex): una lista `ORIGENES` por entorno y
  `onCall({ cors: ORIGENES })`; en la demo `https://demo.armapartido.com`, `https://*.armapartido.com` que sean demo,
  y `http://127.0.0.1:5173` / `http://localhost:5173` solo en emuladores. Las funciones sin cuenta (`faltaUnoLink`)
  también la usan.
- **Clave web de Firebase** (no es secreta, va en la app): en Google Cloud → Credenciales, restringirla por
  "referentes HTTP" a `*.armapartido.com/*` (+ localhost para desarrollo). Gratis; evita que otro sitio la use contra
  nuestra cuota. Paso P-06 de la §9.
- **Puertas HTTP** (`walletApple`, `walletCupones`, futuro `waEntrada`): no las llama el navegador con datos de
  cuenta; `waEntrada` solo acepta pedidos firmados (HMAC) del Worker de WhatsApp. No necesitan CORS abierto.

## 6. `api.armapartido.com`

- **Para la demo no hace falta.** La app llama a las funciones por el SDK y el Worker de WhatsApp llama a
  `waEntrada` de servidor a servidor.
- Sirve cuando una dirección pública tiene que ser "linda" o estable: el servicio web de Apple Wallet (queda grabado
  dentro de cada pase), la imagen de la cuponera de Google Wallet y los links de compartir. Si esas direcciones
  quedan en `cloudfunctions.net`, cambiar de proyecto después rompe los pases ya entregados.
- Cómo (cuando llegue): un Worker de Cloudflare en `api.armapartido.com` que reenvía `/wallet/*` a las funciones
  del proyecto de producción. Gratis hasta 100.000 pedidos por día. `WALLET_TIRA_URL` y la base del servicio de
  Apple pasan a `https://api.armapartido.com/wallet/...` (variables ya previstas en `functions/src/wallet`).
- Para la demo, si hiciera falta, sería `api-demo.armapartido.com` (un nivel, mismo motivo que §2.1).

## 7. Separación producción / DEMO y aislamiento de datos

| | DEMO | PRODUCCIÓN |
|---|---|---|
| Firebase | `armapartido-demo` (ya existe) | proyecto nuevo, p. ej. `armapartido-app` (no existe; crearlo lo decide Ber, ver D-09) |
| Pages | `armapartido-demo` | `armapartido-app` |
| Build | `VITE_DEMO_MODE=1`, config de demo | sin `VITE_DEMO_MODE`, config de producción |
| Funciones | `DEMO_ENV=1` (habilita centro de control, virtuales, escenarios) | **nunca** `DEMO_ENV` |
| Clubes | Los Jacarandás, Club del Parque (intactos), `rambla_padel` (`isDemo: true`) | clubes reales, `isDemo` ausente |
| Cuentas | ficticias, clave compartida visible en el bundle | reales, mail verificado |
| Push | clave VAPID de demo | clave VAPID propia de producción |
| Mails | `APP_URL=https://demo.armapartido.com`, `MAIL_SOLO_A` (solo a Ber) | `APP_URL=https://app.armapartido.com`, sin `MAIL_SOLO_A` |
| Reglas | reglas de la demo (hoy abiertas, T-15 las cierra) | `firestore.rules` del repo |
| WhatsApp | perfil demo en el 094 (cuando se apruebe T-29/T-30) | número propio de producción (decisión futura) |

- Dentro de la demo, el aislamiento entre clubes es por `clubId` (todo cuelga de `clubs/{club}/…`) y la prueba T-31
  comprueba que cargar Rambla no cambia nada de Los Jacarandás ni Club del Parque.
- Entre demo y producción el aislamiento es total porque son proyectos distintos: no hay forma de que una
  función de demo lea o escriba datos reales.

## 8. Push en cada subdominio

- Cada dirección instalada es una app distinta para el iPhone: tiene su propio permiso de avisos y su propio token.
  Ber tiene que instalar **la dirección que va a usar en la demo** (`rambla.armapartido.com`); lo que haya instalado
  desde `demo.armapartido.com` no recibe los avisos del club demo si no entra a ese club ahí.
- `public/firebase-messaging-sw.js` se sirve igual en todos los subdominios (mismo build): no hay que hacer nada
  por subdominio.
- La clave VAPID es **por proyecto Firebase**: una para la demo (T-11) y otra para producción. Va como
  `VITE_FIREBASE_VAPID_KEY` en el build de cada uno.
- El toque del aviso abre una dirección relativa (`/?tab=…&clubId=…`), así que vuelve al mismo subdominio desde el
  que se activó. Los mails usan `APP_URL` del entorno (§7).
- Detalle en `docs/PUSH_IPHONE.md` §6.

## 9. Pasos que Ber tiene que autorizar (en orden; nada hecho todavía)

Para la demo comercial (P-01 a P-03 HECHOS 03/12/2026 ~01:55 UY con orden escrita de Ber: dominios agregados a
Pages `armapartido-demo`, CNAME `rambla` y `club-demo` → `armapartido-demo.pages.dev` con proxy creados en el panel,
ambos en Firebase Auth; los tres en Active con candado y abriendo la demo; demo.armapartido.com sin cambios):
- **P-01** Cloudflare → Pages → `armapartido-demo` → Dominios personalizados → agregar `rambla.armapartido.com`.
  Cloudflare crea solo el registro `CNAME rambla → armapartido-demo.pages.dev` (con proxy) y el certificado.
- **P-02** (opcional, §4) igual con `club-demo.armapartido.com`.
- **P-03** Firebase `armapartido-demo` → Authentication → Dominios autorizados → agregar los de P-01 y P-02.
- **P-04** Publicar el build de demo con T-33 (palabras reservadas) y T-14 (manifiesto del club). Lo hace Claude Code
  con `publicar-demo.sh`.

Para producción (cuando haya club piloto):
- **P-05** Crear el proyecto Firebase de producción y pasarlo a Blaze (gasto: lo decide Ber, D-09).
- **P-06** Restringir las claves web de Firebase por referente HTTP (demo y producción).
- **P-07** Crear Pages `armapartido-app` y agregar `app.armapartido.com` y `club.armapartido.com` (mismos pasos que
  P-01).
- **P-08** Dominios autorizados en Firebase de producción + `authDomain` propio (T-37).
- **P-09** `www.armapartido.com` → regla de redirección a `armapartido.com` (si no existe ya).
- **P-10** Por cada club real: agregar `<club>.armapartido.com` a `armapartido-app` y a dominios autorizados.
- **P-11** Cuando haga falta Wallet real o WhatsApp de producción: Worker en `api.armapartido.com` (§6).

Para SSL no hay pasos aparte: Cloudflare emite y renueva el certificado al agregar cada dominio en Pages. Modo de
cifrado recomendado: "Completo (estricto)". Ninguno de estos pasos tiene costo salvo P-05.

Frase que Ber tendría que escribir en el hilo para los pasos de la demo:
```
OK, agregá rambla.armapartido.com y club-demo.armapartido.com a la demo (pasos P-01 a P-03)
```
