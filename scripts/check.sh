#!/usr/bin/env bash
# npm run check (T-04): todos los chequeos que NO necesitan emuladores, Firebase ni red.
#   1. git diff --check (espacios sobrantes y marcas de conflicto) en lo no confirmado y en la rama contra demo/integracion
#   2. npm run lint                      (tsc de la app)
#   3. functions: npm run typecheck      (tsc de las funciones)
#   4. functions: npm run build          (esbuild de las funciones)
#   5. npx vite build                    (build de la app)
#   6. pruebas puras: scripts/test-*.ts  (menos las de EXCLUIDAS, con su motivo)
# Sigue aunque un paso falle y al final muestra el resumen; sale con 1 si algo falló.
# Las pruebas de emulador van aparte: cd functions && npm test (necesita Java 21 y puertos libres).
# Escrito para el bash 3.2 de la Mac: sin arrays asociativos ni mapfile.

cd "$(dirname "$0")/.." || exit 1
RAIZ="$(pwd)"

# Pruebas puras que no corren acá, con el motivo (archivo|motivo).
EXCLUIDAS="
scripts/test-caja.ts|falla conocida T-00: busca demo_rec_7 y desde el 16/11 el recuperado anulado es demo_rec_9 (se arregla en T-00, no acá)
"

BASE="origin/demo/integracion"
SALIDA="$(mktemp -d "${TMPDIR:-/tmp}/armapartido-check.XXXXXX")"
RESUMEN=""
FALLAS=0

paso() { # paso "nombre" comando...
  local nombre="$1"; shift
  local inicio fin
  echo
  echo "=== $nombre"
  inicio=$(date +%s)
  if "$@"; then
    fin=$(date +%s); RESUMEN="${RESUMEN}OK     $nombre ($((fin - inicio)) s)
"
  else
    fin=$(date +%s); FALLAS=$((FALLAS + 1)); RESUMEN="${RESUMEN}FALLA  $nombre ($((fin - inicio)) s)
"
  fi
}

diff_check() {
  local ok=0
  git diff --check || ok=1
  git diff --cached --check || ok=1
  if git rev-parse --verify -q "$BASE" >/dev/null; then
    local mb
    mb="$(git merge-base "$BASE" HEAD)"
    git diff --check "$mb" HEAD || ok=1
    echo "Revisado: cambios sin confirmar y commits desde $BASE (${mb:0:7})."
  else
    echo "No está $BASE en este clon: solo se revisan los cambios sin confirmar."
  fi
  return $ok
}

necesita_modulos() {
  if [ ! -d "$1/node_modules" ]; then
    echo "Falta $1/node_modules. Corré primero: (cd $1 && npm install${2:+ $2})"
    return 1
  fi
}

lint_app()        { necesita_modulos "$RAIZ" --legacy-peer-deps && npm run lint --silent; }
tipos_funciones() { necesita_modulos "$RAIZ/functions" && (cd functions && npm run typecheck --silent); }
build_funciones() { necesita_modulos "$RAIZ/functions" && (cd functions && npm run build --silent); }
build_app()       { necesita_modulos "$RAIZ" --legacy-peer-deps && npx vite build; }

prueba_pura() {
  case "$1" in
    scripts/test-clientes.ts) npx tsx "$1" "$SALIDA/clientes" ;;  # deja una planilla de ejemplo
    *) npx tsx "$1" ;;
  esac
}

paso "git diff --check" diff_check
paso "lint de la app (tsc)" lint_app
paso "tipos de las funciones (tsc)" tipos_funciones
paso "build de las funciones (esbuild)" build_funciones
paso "build de la app (vite)" build_app

for f in scripts/test-*.ts; do
  motivo="$(printf '%s\n' "$EXCLUIDAS" | grep "^$f|" | cut -d'|' -f2-)"
  if [ -n "$motivo" ]; then
    RESUMEN="${RESUMEN}EXCL.  $f: $motivo
"
    continue
  fi
  paso "prueba pura $f" prueba_pura "$f"
done

echo
echo "=== Resumen de npm run check"
printf '%s' "$RESUMEN"
echo "No incluido: pruebas de emulador (cd functions && npm test) y verify-*.cjs (necesitan emuladores o la demo)."
rm -rf "$SALIDA"
if [ "$FALLAS" -gt 0 ]; then
  echo "Resultado: $FALLAS paso(s) con FALLA."
  exit 1
fi
echo "Resultado: todo OK."
