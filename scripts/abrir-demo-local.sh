#!/usr/bin/env bash
# Abre la demo completa en la compu, sin publicar nada (04/12/2026, entrega a Ber).
# Levanta los emuladores de Firebase con las reglas CERRADAS de la demo (firebase.demo-cerrada.json) y la app,
# siembra Los Jacarandás y Club del Parque con el Admin SDK y crea el club Rambla con el escenario base.
# Uso (desde la carpeta del proyecto): bash scripts/abrir-demo-local.sh   · Para cerrar: Ctrl+C.
# Necesita Node 22 y Java 11 o más nuevo (el emulador de Firestore corre en Java). No toca Firebase real.
set -u
cd "$(dirname "$0")/.."
PASS=prueba-local-123
command -v java >/dev/null || { echo "Falta Java: instalalo (por ejemplo, brew install openjdk) y volvé a correr."; exit 1; }
[ -d node_modules ] || npm install --legacy-peer-deps
[ -d functions/node_modules ] || (cd functions && npm install)
LOG=$(mktemp -t demo-local.XXXX)
echo "Levantando emuladores y app (registro en $LOG)…"
npx -y firebase-tools@15 emulators:exec --config firebase.demo-cerrada.json --project demo-armapartido --only auth,firestore,functions \
  "VITE_USE_EMULATORS=1 VITE_DEMO_MODE=1 VITE_DEMO_PASSWORD=$PASS VITE_PLATFORM_OWNER_EMAILS=plataforma@demo.armapartido.com npx vite --host 127.0.0.1 --port 5173 --strictPort" >"$LOG" 2>&1 &
EMU=$!
cerrar() { kill $EMU 2>/dev/null; pkill -f "emulators:exec --config firebase.demo-cerrada.json" 2>/dev/null; exit 0; }
trap cerrar INT TERM
for i in $(seq 1 120); do
  a=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:5173/); f=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:5001/)
  [ "$a" = 200 ] && [ "$f" != 000 ] && break
  kill -0 $EMU 2>/dev/null || { echo "Los emuladores no arrancaron. Últimas líneas:"; tail -20 "$LOG"; exit 1; }
  sleep 3
done
echo "Sembrando Los Jacarandás y Club del Parque…"
FIREBASE_EMULATORS=1 DEMO_PASSWORD=$PASS npx tsx scripts/seed-demo.ts 2>&1 | tail -1
echo "Creando Rambla Pádel con el escenario base…"
node -e '
const pass = process.argv[1];
(async () => {
  const login = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "dueno@demo.armapartido.com", password: pass, returnSecureToken: true }) }).then((r) => r.json());
  if (!login.idToken) throw new Error("no pude entrar como la dueña");
  const r = await fetch("http://127.0.0.1:5001/demo-armapartido/southamerica-east1/demoEscenarioCargar", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + login.idToken }, body: JSON.stringify({ data: { clubId: "rambla_padel", escenario: "base" } }) }).then((x) => x.json());
  if (!r.result) throw new Error(JSON.stringify(r).slice(0, 300));
  console.log("Rambla listo: " + r.result.written + " documentos.");
})().catch((e) => { console.error("Falló la carga de Rambla: " + e.message); process.exit(1); });
' "$PASS"
cat <<'TXT'

Listo. Abrí en el navegador:
  Club (dueña):    http://127.0.0.1:5173/?club=rambla             → "Entrar como dueña del club" (Centro de control: agregá &tab=control)
  Jugador:         http://127.0.0.1:5173/?club=rambla en una ventana privada → "Entrar como jugador (5ta)" (Martín)
  Los Jacarandás:  http://127.0.0.1:5173/
Para cerrar todo: Ctrl+C en esta ventana.
TXT
wait $EMU
