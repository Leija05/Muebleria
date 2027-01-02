#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Nova Furniture - Script de compilación y publicación de Release en GitHub
# Repositorio: https://github.com/Leija05/Muebleria
# Uso:
#   ./release.sh                  # Usa la versión actual de MuebleriaPage/package.json
#   ./release.sh 2.0.1            # Fija la versión a 2.0.1
#   ./release.sh --bump patch     # Sube patch (2.0.0 -> 2.0.1), compila y publica
#   ./release.sh --help           # Ver todas las opciones
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$ROOT_DIR/MuebleriaPage"
BACKEND_DIR="$ROOT_DIR/muebleria-backend"
MOBILE_DIR="$ROOT_DIR/MuebleriaMobil"

REPO_SLUG="Leija05/Muebleria"
VERSION_ARG=""
BUMP_KIND=""
WITH_PORTABLE=false
WITH_APK=false
SKIP_TESTS=false
DRAFT=false
COMMIT_ALL=false
AUTO_YES=false
NOTES_FILE=""

if [[ -t 1 ]]; then
  C_RESET='\033[0m'
  C_BOLD='\033[1m'
  C_ORANGE='\033[38;5;208m'
  C_GREEN='\033[32m'
  C_YELLOW='\033[33m'
  C_RED='\033[31m'
  C_DIM='\033[2m'
else
  C_RESET='' C_BOLD='' C_ORANGE='' C_GREEN='' C_YELLOW='' C_RED='' C_DIM=''
fi

log()  { printf "${C_ORANGE}[NovaRelease]${C_RESET} %s\n" "$*"; }
ok()   { printf "${C_GREEN}[OK]${C_RESET} %s\n" "$*"; }
warn() { printf "${C_YELLOW}[AVISO]${C_RESET} %s\n" "$*"; }
err()  { printf "${C_RED}[ERROR]${C_RESET} %s\n" "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Nova Furniture - Compilador y Publicador de Releases (GitHub)

Uso:
  ./release.sh [versión] [opciones]

Argumentos:
  [versión]         Versión explícita SemVer (ej. 2.0.1). Si se omite, usa la
                    versión actual en MuebleriaPage/package.json.

Opciones:
  --bump <tipo>     Incrementa versión automáticamente: patch | minor | major
  --commit-all      Hace git add/commit de cambios pendientes antes de etiquetar
  --with-portable   Compila también el ejecutable portátil (.exe portable)
  --with-apk        Compila e incluye el APK release de Flutter (MuebleriaMobil)
  --skip-tests      Omite pytest, typecheck, lint y vitest (compila directo)
  --draft           Publica el release en GitHub como borrador (draft)
  --notes <archivo> Archivo markdown con notas personalizadas para el release
  -y, --yes         No pide confirmación interactiva antes de subir a GitHub
  -h, --help        Muestra esta ayuda

Ejemplos:
  ./release.sh --bump patch
  ./release.sh 2.1.0 --with-portable --with-apk
  ./release.sh 2.0.1 --draft -y
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    --bump)
      [[ $# -ge 2 ]] || err "Falta el tipo para --bump (patch | minor | major)"
      BUMP_KIND="$2"
      shift 2
      ;;
    --with-portable)
      WITH_PORTABLE=true
      shift
      ;;
    --with-apk)
      WITH_APK=true
      shift
      ;;
    --skip-tests)
      SKIP_TESTS=true
      shift
      ;;
    --draft)
      DRAFT=true
      shift
      ;;
    --commit-all)
      COMMIT_ALL=true
      shift
      ;;
    --notes)
      [[ $# -ge 2 ]] || err "Falta la ruta del archivo para --notes"
      NOTES_FILE="$2"
      shift 2
      ;;
    -y|--yes)
      AUTO_YES=true
      shift
      ;;
    -*)
      err "Opción desconocida: $1 (usa --help)"
      ;;
    *)
      if [[ -z "$VERSION_ARG" ]]; then
        VERSION_ARG="${1#v}"
        shift
      else
        err "Argumento inesperado: $1"
      fi
      ;;
  esac
done

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || err "No se encontró el comando '$1'. Instálalo antes de continuar."
}

log "Verificando herramientas requeridas..."
require_cmd git
require_cmd node
require_cmd npm
require_cmd npx
require_cmd gh

if [[ "$SKIP_TESTS" == false ]]; then
  if command -v python >/dev/null 2>&1; then
    PY_BIN="python"
  elif command -v python3 >/dev/null 2>&1; then
    PY_BIN="python3"
  else
    err "No se encontró Python para ejecutar pytest (usa --skip-tests si deseas omitirlo)."
  fi
fi

# Verificar autenticación de GitHub CLI
if [[ -z "${GH_TOKEN:-}" ]] && ! gh auth status >/dev/null 2>&1; then
  err "GitHub CLI (gh) no tiene sesión iniciada. Ejecuta 'gh auth login' o exporta GH_TOKEN."
fi

# Leer versión actual desde MuebleriaPage/package.json (ruta relativa dentro de WEB_DIR para compatibilidad Windows/Node)
cd "$WEB_DIR"
CURRENT_VERSION="$(node -p "require('./package.json').version")"
TARGET_VERSION="$CURRENT_VERSION"

if [[ -n "$VERSION_ARG" && -n "$BUMP_KIND" ]]; then
  err "No puedes combinar una versión explícita ($VERSION_ARG) con --bump $BUMP_KIND."
fi

if [[ -n "$VERSION_ARG" ]]; then
  [[ "$VERSION_ARG" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || err "Versión inválida '$VERSION_ARG'. Usa formato SemVer, por ejemplo 2.0.1"
  TARGET_VERSION="$VERSION_ARG"
elif [[ -n "$BUMP_KIND" ]]; then
  [[ "$BUMP_KIND" =~ ^(patch|minor|major)$ ]] || err "Tipo de --bump inválido '$BUMP_KIND' (usa patch, minor o major)."
  TARGET_VERSION="$(node -e "
    const v = String(process.argv[1] || '').split('-')[0].split('.').map(Number);
    if (v.length !== 3 || v.some(Number.isNaN)) process.exit(1);
    const kind = process.argv[2];
    if (kind === 'major') { v[0]++; v[1]=0; v[2]=0; }
    else if (kind === 'minor') { v[1]++; v[2]=0; }
    else if (kind === 'patch') { v[2]++; }
    else process.exit(2);
    console.log(v.join('.'));
  " "$CURRENT_VERSION" "$BUMP_KIND")" || err "No se pudo incrementar la versión desde $CURRENT_VERSION con --bump $BUMP_KIND"
fi

TAG_NAME="v$TARGET_VERSION"
BRANCH_NAME="$(git -C "$ROOT_DIR" rev-parse --abbrev-ref HEAD)"
[[ "$BRANCH_NAME" != "HEAD" ]] || err "HEAD desacoplado (detached HEAD); cambia a una rama antes de lanzar release."

printf "\n${C_BOLD}=== Resumen del Release ===${C_RESET}\n"
printf "  Repositorio   : %s\n" "$REPO_SLUG"
printf "  Rama actual   : %s\n" "$BRANCH_NAME"
printf "  Versión       : %s -> ${C_BOLD}%s${C_RESET} (tag: %s)\n" "$CURRENT_VERSION" "$TARGET_VERSION" "$TAG_NAME"
printf "  Targets Win   : NSIS Setup%s\n" "$([[ "$WITH_PORTABLE" == true ]] && echo " + Portable" || echo "")"
printf "  Android APK   : %s\n" "$([[ "$WITH_APK" == true ]] && echo "Sí" || echo "No")"
printf "  Ejecutar tests: %s\n" "$([[ "$SKIP_TESTS" == false ]] && echo "Sí (pytest + tsc + lint + vitest)" || echo "Omitidos")"
printf "  Modo          : %s\n\n" "$([[ "$DRAFT" == true ]] && echo "Borrador (draft)" || echo "Público")"

if [[ "$AUTO_YES" == false ]]; then
  read -r -p "¿Continuar con compilación y publicación en GitHub? [s/N] " REPLY
  case "$REPLY" in
    s|S|si|SI|y|Y|yes|YES) ;;
    *) warn "Operación cancelada por el usuario."; exit 0 ;;
  esac
fi

# 1. Actualizar versión en package.json / package-lock.json si cambió
if [[ "$TARGET_VERSION" != "$CURRENT_VERSION" ]]; then
  log "Actualizando versión en MuebleriaPage/package.json a $TARGET_VERSION..."
  npm version "$TARGET_VERSION" --no-git-tag-version >/dev/null
  ok "Versión actualizada a $TARGET_VERSION"
fi

# 2. Pruebas y validación de calidad
if [[ "$SKIP_TESTS" == false ]]; then
  log "Ejecutando pruebas de backend (pytest)..."
  cd "$BACKEND_DIR"
  "$PY_BIN" -m pytest -v
  ok "Backend pytest aprobado"

  log "Validando frontend (typecheck, lint, vitest)..."
  cd "$WEB_DIR"
  npm run typecheck
  npm run lint
  npm test
  ok "Validación frontend aprobada"
fi

# 3. Limpiar instaladores anteriores y compilar Web + Electron (.exe + latest.yml)
log "Limpiando instaladores previos en MuebleriaPage/dist-electron..."
rm -f "$WEB_DIR"/dist-electron/*.exe \
      "$WEB_DIR"/dist-electron/*.blockmap \
      "$WEB_DIR"/dist-electron/latest.yml

log "Compilando bundle web (Vite)..."
cd "$WEB_DIR"
npm run build
ok "Bundle web compilado en dist/"

TARGETS=("nsis")
if [[ "$WITH_PORTABLE" == true ]]; then
  TARGETS+=("portable")
fi

log "Empaquetando aplicación de escritorio Windows con Electron Builder (${TARGETS[*]})..."
npx electron-builder --win "${TARGETS[@]}" --publish never
ok "Instalador Windows generado"

SETUP_NAME="NovaFurniture-Setup-${TARGET_VERSION}-x64.exe"
BLOCKMAP_NAME="${SETUP_NAME}.blockmap"
LATEST_NAME="latest.yml"
PORTABLE_NAME="NovaFurniture-Portable-${TARGET_VERSION}-x64.exe"

DIST_ELECTRON="$WEB_DIR/dist-electron"
[[ -f "$DIST_ELECTRON/$SETUP_NAME" ]] || err "No se encontró el instalador esperado: $DIST_ELECTRON/$SETUP_NAME"
[[ -f "$DIST_ELECTRON/$LATEST_NAME" ]] || err "No se encontró latest.yml (necesario para auto-actualización)"

ASSETS=("$SETUP_NAME" "$LATEST_NAME")
if [[ -f "$DIST_ELECTRON/$BLOCKMAP_NAME" ]]; then
  ASSETS+=("$BLOCKMAP_NAME")
fi
if [[ "$WITH_PORTABLE" == true && -f "$DIST_ELECTRON/$PORTABLE_NAME" ]]; then
  ASSETS+=("$PORTABLE_NAME")
fi

# 4. Opcional: compilar APK móvil Flutter
APK_NAME=""
if [[ "$WITH_APK" == true ]]; then
  if command -v flutter >/dev/null 2>&1; then
    log "Compilando APK release de Flutter en MuebleriaMobil..."
    cd "$MOBILE_DIR"
    DART_ENV_ARGS=()
    if [[ -f "$MOBILE_DIR/.env.release" ]]; then
      DART_ENV_ARGS+=("--dart-define-from-file=.env.release")
    elif [[ -f "$MOBILE_DIR/.env" ]]; then
      DART_ENV_ARGS+=("--dart-define-from-file=.env")
    fi
    flutter build apk --release "${DART_ENV_ARGS[@]}"
    RAW_APK="$MOBILE_DIR/build/app/outputs/flutter-apk/app-release.apk"
    APK_NAME="NovaFurniture-Mobile-v${TARGET_VERSION}.apk"
    if [[ -f "$RAW_APK" ]]; then
      cp -f "$RAW_APK" "$DIST_ELECTRON/$APK_NAME"
      ASSETS+=("$APK_NAME")
      ok "APK generado: $APK_NAME"
    else
      APK_NAME=""
      warn "Flutter terminó pero no se encontró $RAW_APK"
    fi
  else
    warn "Se indicó --with-apk pero 'flutter' no está disponible en PATH; se omite APK."
  fi
fi

# 5. Commit de versión / cambios (si aplica), push de rama y tag Git
cd "$ROOT_DIR"
if [[ "$COMMIT_ALL" == true ]]; then
  if [[ -n "$(git status --porcelain)" ]]; then
    log "Guardando archivos rastreados modificados en Git antes de etiquetar..."
    git add -u
    if git diff --cached --name-only | grep -qE '(^|/)\.env$'; then
      err "Abortado: se detectó un archivo .env en staging."
    fi
    if ! git diff --cached --quiet; then
      git commit -m "chore(release): prepare $TAG_NAME"
    fi
  fi
elif [[ "$TARGET_VERSION" != "$CURRENT_VERSION" ]]; then
  if ! git diff --quiet -- MuebleriaPage/package.json MuebleriaPage/package-lock.json 2>/dev/null; then
    log "Guardando commit de versión $TAG_NAME..."
    git add MuebleriaPage/package.json
    [[ -f MuebleriaPage/package-lock.json ]] && git add MuebleriaPage/package-lock.json
    git commit -m "chore(release): bump version to $TAG_NAME"
  fi
fi

if [[ -n "$(git status --porcelain)" ]]; then
  warn "Hay cambios locales sin commit en el repositorio; el tag $TAG_NAME apuntará al último commit ($BRANCH_NAME). Usa --commit-all si deseas incluirlos."
fi

log "Subiendo rama '$BRANCH_NAME' y etiqueta '$TAG_NAME' a origin..."
git push origin "$BRANCH_NAME"

if git rev-parse "$TAG_NAME" >/dev/null 2>&1; then
  warn "La etiqueta local $TAG_NAME ya existía; actualizando al commit actual..."
  git tag -f "$TAG_NAME"
else
  git tag -a "$TAG_NAME" -m "Nova Furniture $TAG_NAME"
fi
git push -f origin "$TAG_NAME"
ok "Código y tag $TAG_NAME sincronizados en GitHub"

# 6. Crear o actualizar Release en GitHub con artefactos para electron-updater
cd "$DIST_ELECTRON"

USE_GENERATE_NOTES=true
if [[ -n "$NOTES_FILE" ]]; then
  [[ -f "$ROOT_DIR/$NOTES_FILE" ]] && NOTES_FILE="$ROOT_DIR/$NOTES_FILE"
  [[ -f "$NOTES_FILE" ]] || err "No existe el archivo de notas: $NOTES_FILE"
  RELEASE_BODY="$(cat "$NOTES_FILE")"
  USE_GENERATE_NOTES=false
else
  RELEASE_BODY="## Nova Furniture $TAG_NAME

### Instaladores incluidos
- **Windows Escritorio (Instalador NSIS)**: \`$SETUP_NAME\` (compatible con actualización automática integrada via \`latest.yml\`)"
  if [[ "$WITH_PORTABLE" == true && -f "$DIST_ELECTRON/$PORTABLE_NAME" ]]; then
    RELEASE_BODY="$RELEASE_BODY
- **Windows Portable**: \`$PORTABLE_NAME\`"
  fi
  if [[ -n "$APK_NAME" && -f "$DIST_ELECTRON/$APK_NAME" ]]; then
    RELEASE_BODY="$RELEASE_BODY
- **Android APK**: \`$APK_NAME\`"
  fi
  RELEASE_BODY="$RELEASE_BODY

### Cómo actualizar
Desde la app de escritorio o web ve a **Configuración → Escritorio & GitHub** o pulsa el indicador **Sistema** en la barra superior para descargar e instalar esta versión."
fi

DRAFT_FLAG=()
[[ "$DRAFT" == true ]] && DRAFT_FLAG+=("--draft")

if gh release view "$TAG_NAME" --repo "$REPO_SLUG" >/dev/null 2>&1; then
  log "El release $TAG_NAME ya existe en GitHub; actualizando artefactos (--clobber) y notas..."
  gh release upload "$TAG_NAME" "${ASSETS[@]}" --repo "$REPO_SLUG" --clobber
  gh release edit "$TAG_NAME" --repo "$REPO_SLUG" --title "Nova Furniture $TAG_NAME" --notes "$RELEASE_BODY" "${DRAFT_FLAG[@]}"
else
  log "Creando GitHub Release $TAG_NAME en $REPO_SLUG..."
  GEN_FLAG=()
  [[ "$USE_GENERATE_NOTES" == true ]] && GEN_FLAG+=("--generate-notes")
  gh release create "$TAG_NAME" "${ASSETS[@]}" \
    --repo "$REPO_SLUG" \
    --title "Nova Furniture $TAG_NAME" \
    --notes "$RELEASE_BODY" \
    "${GEN_FLAG[@]}" \
    "${DRAFT_FLAG[@]}"
fi

RELEASE_URL="$(gh release view "$TAG_NAME" --repo "$REPO_SLUG" --json url -q .url 2>/dev/null || echo "https://github.com/$REPO_SLUG/releases/tag/$TAG_NAME")"
printf "\n"
ok "Release publicado exitosamente:"
printf "  ${C_BOLD}%s${C_RESET}\n" "$RELEASE_URL"
printf "\nArtefactos subidos:\n"
for f in "${ASSETS[@]}"; do
  printf "  - %s\n" "$f"
done
