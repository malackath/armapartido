#!/usr/bin/env bash
# Pruebas de las reglas propuestas para la demo Rambla (T-15). Solo emuladores locales, proyecto demo-armapartido.
# Puertos propios (Firestore 8181, Storage 9198, hub 4410): no chocan con los emuladores de la app (8080/9199/9099/5001).
# Uso: bash scripts/reglas/demo-rambla.sh [salida.md]
set -euo pipefail
cd "$(dirname "$0")/../.."
python3 docs/reglas-demo-rambla/generar.py
SALIDA="${1:-}"
npx -y firebase-tools@15 emulators:exec --config firebase.reglas-demo.json \
  --project demo-armapartido --only firestore,storage \
  "npx tsx scripts/reglas/demo-rambla.rules-test.ts ${SALIDA}"
