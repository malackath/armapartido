# Pendientes para terminar la demo comercial (al 03/12/2026)

Orden sugerido. Ids de TASK_BOARD.md. **BER** = necesita a Ber (decisión, permiso, consola o iPhone).

## Para que la demo esté completa en internet
1. **T-23 correr** `node scripts/verify-demo-ia.cjs http://127.0.0.1:5173 <carpeta>` entre las 8 y las 20 h UY con
   los emuladores (ver DEMO_GUIDE §4). Guardar capturas y resultado en HANDOFF.
2. **T-11/T-27 (BER)** clave VAPID de Firebase (gratis) → `VITE_FIREBASE_VAPID_KEY` en el `.env.production.local` de
   demo-build → probar "Aviso de prueba al iPhone" en el iPhone de Ber (guía: PUSH_IPHONE.md).
3. **T-24 (BER)** ensayo con DEMO_SCRIPT dos veces seguidas.
4. **T-25 (BER: orden escrita en el hilo)** publicar: `deploy --only functions,firestore:rules,storage` + índices +
   app (Paddle.URU/docs/publicar-demo.sh). En `functions/.env` de la demo: `DEMO_ENV=1`. Las reglas de la demo
   (Paddle.URU/docs/firestore-demo.rules) tienen que sumar lectura de `agentDecisions`, `kpis`, `demoFeed`, `demo`
   (staff/admin) y `users/{uid}/whatsapp` (dueño). Después: `demoEscenarioCargar` desde el centro de control.

## WhatsApp real (orden: primero lo de Ber)
5. **T-30 (BER: frase para tocar el Worker `correo-malackath`)** en la Mac, proyecto CorreoMalackath: perfil
   "Armá Partido" en el menú (reemplaza al `canchas` simulado, D-07), reenvío firmado de esos chats a `waEntrada`,
   ruta `/wa/enviar` que manda por la API de Meta solo a chats vinculados y dentro de 24 h. Probar con
   `wrangler dev --remote` que La Gloria, obras y dentista siguen igual. Contrato: API_CONTRACTS §2.8.
6. **(BER)** generar `WA_PUENTE_SECRET` (32 bytes al azar) y cargarlo en Secret Manager de `armapartido-demo` y como
   secreto del Worker; `WHATSAPP=1` y `WA_PUENTE_URL=https://inbox.malackath.com` en `functions/.env` de la demo;
   publicar funciones (nace `waEntrada`).
7. Prueba real: Ber vincula su WhatsApp desde Perfil → Ajustes → WhatsApp, escribe "hola", luego el guion.

## Mejoras (no bloquean)
8. **T-12/T-26 (Codex)** `timeScale` y saltos de hora solo para clubes demo (hoy la demo va en tiempo real).
9. ~~T-14/T-33~~ hecho 03/12 (PR a demo/integracion): falta probar la instalación en el iPhone y la Mac reales.
10. Pantalla Admin para configurar el agente (franjas, mínimo de candidatos, máximo por revisión).
11. Capa con modelo de lenguaje para WhatsApp (decisión de gasto de Ber; hoy reglas, CV1–CV12).
12. **T-04** `npm run check` único; **T-00** arreglar `test-caja.ts`; **T-15** reglas de la demo cerradas.
13. "¿Conocés a alguien de 4ta a 6ta?" en Inicio usa una ventana distinta a la de la búsqueda (4ta a 5ta): unificar.
14. La carga de escenario a la madrugada deja el turno del guion a las 8:00 y los avisos esperan a las 8 (silencio):
    para presentar, cargar el escenario de día (ver DEMO_GUIDE).
