#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Nova Furniture - Script de compilación y publicación de Release en GitHub
# Repositorio: https://github.com/Leija05/Muebleria
# Soporta releases independientes o combinados para:
#   - Escritorio Windows (.exe + latest.yml) bajo tag vX.Y.Z
#   - App Móvil Android (.apk) bajo tag mobile-vM.N.P o junto al release vX.Y.Z
#
# Uso:
#   ./release.sh                          # Pregunta si incluir escritorio, APK o ambos
#   ./release.sh --desktop-only           # Solo Windows (.exe + latest.yml)
#   ./release.sh --with-apk               # Escritorio (.exe) + Android (.apk)
#   ./release.sh --only-apk --bump patch  # Solo Android APK independiente (mobile-v...)
#   ./release.sh 2.1.0 --with-apk --mobile-version 1.2.0
#   ./release.sh --help
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$ROOT_DIR/MuebleriaEscritorio"
BACKEND_DIR="$ROOT_DIR/muebleria-backend"
MOBILE_DIR="$ROOT_DIR/MuebleriaMobil"

REPO_SLUG="Leija05/Muebleria"
VERSION_ARG=""
MOBILE_VERSION_ARG=""
BUMP_KIND=""
TARGET_MODE="" # desktop | both | mobile
WITH_PORTABLE=false
WITH_APK=false
WITH_DESKTOP=true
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
else
  C_RESET='' C_BOLD='' C_ORANGE='' C_GREEN='' C_YELLOW='' C_RED=''
fi

log()  { printf "${C_ORANGE}[NovaRelease]${C_RESET} %s\n" "$*"; }
ok()   { printf "${C_GREEN}[OK]${C_RESET} %s\n" "$*"; }
warn() { printf "${C_YELLOW}[AVISO]${C_RESET} %s\n" "$*"; }
err()  { printf "${C_RED}[ERROR]${C_RESET} %s\n" "$*" >&2; exit 1; }

CURRENT_STEP="Inicialización"
on_exit() {
  local rc=$?
  trap - EXIT
  if [[ $rc -ne 0 ]]; then
    printf "\n${C_RED}[FALLO]${C_RESET} El release se detuvo en: ${C_BOLD}%s${C_RESET} (código %d)\n" "$CURRENT_STEP" "$rc" >&2
  fi
  if [[ -t 0 && "$AUTO_YES" == false ]]; then
    printf "\n"
    read -r -p "Presiona Enter para cerrar esta ventana..." _ || true
  fi
  exit "$rc"
}
trap on_exit EXIT

usage() {
  cat <<'EOF'
Nova Furniture - Compilador y Publicador de Releases (GitHub)

Uso:
  ./release.sh [versión] [opciones]

Argumentos:
  [versión]                Versión explícita SemVer (ej. 2.0.3). En --only-apk aplica a móvil.

Modos de compilación:
  --desktop-only           Solo Escritorio Windows (.exe + latest.yml)
  --with-apk               Escritorio Windows (.exe) + Android APK (.apk)
  --only-apk               Solo App Móvil Android (.apk independiente con tag mobile-v...)
  --mobile-only            Alias de --only-apk

Opciones adicionales:
  --bump <tipo>            Incrementa versión automáticamente: patch | minor | major
  --mobile-version <ver>   Fija versión SemVer explícita para Android APK (cuando va con --with-apk)
  --commit-all             Hace git add/commit de cambios rastreados antes de etiquetar
  --with-portable          Compila también el ejecutable portátil (.exe portable)
  --skip-tests             Omite pruebas (pytest / frontend / flutter)
  --draft                  Publica el release en GitHub como borrador (draft)
  --notes <archivo>        Archivo markdown con notas personalizadas para el release
  -y, --yes                No pide confirmación interactiva
  -h, --help               Muestra esta ayuda

Ejemplos:
  ./release.sh
  ./release.sh --desktop-only --bump patch
  ./release.sh --only-apk --bump patch
  ./release.sh --with-apk --bump minor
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
    --mobile-version)
      [[ $# -ge 2 ]] || err "Falta la versión para --mobile-version"
      MOBILE_VERSION_ARG="${2#v}"
      shift 2
      ;;
    --desktop-only)
      TARGET_MODE="desktop"
      WITH_DESKTOP=true
      WITH_APK=false
      shift
      ;;
    --with-apk)
      TARGET_MODE="both"
      WITH_DESKTOP=true
      WITH_APK=true
      shift
      ;;
    --only-apk|--mobile-only)
      TARGET_MODE="mobile"
      WITH_DESKTOP=false
      WITH_APK=true
      shift
      ;;
    --with-portable)
      WITH_PORTABLE=true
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

bump_semver() {
  node -e "
    const v = String(process.argv[1] || '').split('-')[0].split('+')[0].split('.').map(Number);
    if (v.length !== 3 || v.some(Number.isNaN)) process.exit(1);
    const kind = process.argv[2];
    if (kind === 'major') { v[0]++; v[1]=0; v[2]=0; }
    else if (kind === 'minor') { v[1]++; v[2]=0; }
    else if (kind === 'patch') { v[2]++; }
    else process.exit(2);
    console.log(v.join('.'));
  " "$1" "$2"
}

read_mobile_pubspec_version() {
  (
    cd "$MOBILE_DIR"
    node -e "
      const fs = require('fs');
      const txt = fs.readFileSync('pubspec.yaml', 'utf8');
      const m = /^version:\s*([0-9]+\.[0-9]+\.[0-9]+)(?:\+([0-9]+))?/m.exec(txt);
      if (!m) process.exit(1);
      console.log(m[1] + ' ' + (m[2] || '1'));
    "
  )
}

write_mobile_pubspec_version() {
  (
    cd "$MOBILE_DIR"
    node -e "
      const fs = require('fs');
      const ver = process.argv[1];
      const build = process.argv[2];
      const txt = fs.readFileSync('pubspec.yaml', 'utf8');
      const next = txt.replace(/^version:\s*[^\r\n]+/m, 'version: ' + ver + '+' + build);
      fs.writeFileSync('pubspec.yaml', next, 'utf8');
    " "$1" "$2"
  )
}

# Pregunta interactiva si no se especificó modalidad por flag y no hay -y
if [[ -z "$TARGET_MODE" ]]; then
  if [[ "$AUTO_YES" == true ]]; then
    TARGET_MODE="desktop"
    WITH_DESKTOP=true
    WITH_APK=false
  else
    printf "\n${C_BOLD}Selecciona qué artefactos deseas compilar y publicar:${C_RESET}\n"
    printf "  1) Solo Escritorio Windows (.exe + latest.yml)\n"
    printf "  2) Escritorio Windows + App Móvil Android (.exe + .apk)\n"
    printf "  3) Solo App Móvil Android (.apk independiente)\n"
    read -r -p "Elige una opción [1/2/3] (Enter = 1): " MODE_OPT
    case "${MODE_OPT:-1}" in
      1)
        TARGET_MODE="desktop"
        WITH_DESKTOP=true
        WITH_APK=false
        ;;
      2)
        TARGET_MODE="both"
        WITH_DESKTOP=true
        WITH_APK=true
        ;;
      3)
        TARGET_MODE="mobile"
        WITH_DESKTOP=false
        WITH_APK=true
        ;;
      *)
        err "Opción inválida '$MODE_OPT'. Usa 1, 2 o 3."
        ;;
    esac
  fi
fi

log "Verificando herramientas requeridas..."
require_cmd git
require_cmd node
require_cmd gh
if [[ "$WITH_DESKTOP" == true ]]; then
  require_cmd npm
  require_cmd npx
fi
if [[ "$WITH_APK" == true ]]; then
  require_cmd flutter
fi

if [[ "$SKIP_TESTS" == false ]]; then
  if command -v python >/dev/null 2>&1; then
    PY_BIN="python"
  elif command -v python3 >/dev/null 2>&1; then
    PY_BIN="python3"
  else
    err "No se encontró Python para ejecutar pytest (usa --skip-tests si deseas omitirlo)."
  fi
fi

if [[ -z "${GH_TOKEN:-}" ]] && ! gh auth status >/dev/null 2>&1; then
  err "GitHub CLI (gh) no tiene sesión iniciada. Ejecuta 'gh auth login' o exporta GH_TOKEN."
fi

# Resolver versiones independientes para Escritorio y Móvil
cd "$WEB_DIR"
CURRENT_DESKTOP_VERSION="$(node -p "require('./package.json').version")"
TARGET_DESKTOP_VERSION="$CURRENT_DESKTOP_VERSION"

read -r CURRENT_MOBILE_VERSION CURRENT_MOBILE_BUILD <<< "$(read_mobile_pubspec_version)"
TARGET_MOBILE_VERSION="$CURRENT_MOBILE_VERSION"
NEXT_MOBILE_BUILD="$CURRENT_MOBILE_BUILD"

if [[ -n "$VERSION_ARG" && -n "$BUMP_KIND" ]]; then
  err "No puedes combinar una versión explícita ($VERSION_ARG) con --bump $BUMP_KIND."
fi

if [[ "$TARGET_MODE" == "mobile" ]]; then
  if [[ -n "$MOBILE_VERSION_ARG" ]]; then
    TARGET_MOBILE_VERSION="$MOBILE_VERSION_ARG"
  elif [[ -n "$VERSION_ARG" ]]; then
    TARGET_MOBILE_VERSION="$VERSION_ARG"
  elif [[ -n "$BUMP_KIND" ]]; then
    TARGET_MOBILE_VERSION="$(bump_semver "$CURRENT_MOBILE_VERSION" "$BUMP_KIND")" || err "No se pudo incrementar versión móvil desde $CURRENT_MOBILE_VERSION"
  elif [[ "$AUTO_YES" == false ]]; then
    SUGGESTED_MOB="$(bump_semver "$CURRENT_MOBILE_VERSION" "patch" || echo "$CURRENT_MOBILE_VERSION")"
    read -r -p "Versión APK móvil actual: $CURRENT_MOBILE_VERSION. Nueva versión [Enter = $SUGGESTED_MOB]: " MOB_INPUT
    TARGET_MOBILE_VERSION="${MOB_INPUT#v}"
    TARGET_MOBILE_VERSION="${TARGET_MOBILE_VERSION:-$SUGGESTED_MOB}"
  fi
  [[ "$TARGET_MOBILE_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || err "Versión móvil inválida '$TARGET_MOBILE_VERSION'. Usa X.Y.Z"
  NEXT_MOBILE_BUILD=$((CURRENT_MOBILE_BUILD + 1))
  TAG_NAME="mobile-v$TARGET_MOBILE_VERSION"
  RELEASE_TITLE="Nova Furniture Móvil v$TARGET_MOBILE_VERSION"
else
  if [[ -n "$VERSION_ARG" ]]; then
    TARGET_DESKTOP_VERSION="$VERSION_ARG"
  elif [[ -n "$BUMP_KIND" ]]; then
    TARGET_DESKTOP_VERSION="$(bump_semver "$CURRENT_DESKTOP_VERSION" "$BUMP_KIND")" || err "No se pudo incrementar versión desde $CURRENT_DESKTOP_VERSION"
  fi
  [[ "$TARGET_DESKTOP_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || err "Versión inválida '$TARGET_DESKTOP_VERSION'. Usa formato SemVer, por ejemplo 2.0.3"
  TAG_NAME="v$TARGET_DESKTOP_VERSION"
  RELEASE_TITLE="Nova Furniture $TAG_NAME"

  if [[ "$WITH_APK" == true ]]; then
    if [[ -n "$MOBILE_VERSION_ARG" ]]; then
      TARGET_MOBILE_VERSION="$MOBILE_VERSION_ARG"
    elif [[ -n "$BUMP_KIND" ]]; then
      TARGET_MOBILE_VERSION="$(bump_semver "$CURRENT_MOBILE_VERSION" "$BUMP_KIND")" || err "No se pudo incrementar versión móvil desde $CURRENT_MOBILE_VERSION"
    elif [[ "$AUTO_YES" == false ]]; then
      SUGGESTED_MOB="$(bump_semver "$CURRENT_MOBILE_VERSION" "patch" || echo "$CURRENT_MOBILE_VERSION")"
      read -r -p "Versión APK móvil (actual $CURRENT_MOBILE_VERSION) [Enter = $SUGGESTED_MOB]: " MOB_INPUT
      TARGET_MOBILE_VERSION="${MOB_INPUT#v}"
      TARGET_MOBILE_VERSION="${TARGET_MOBILE_VERSION:-$SUGGESTED_MOB}"
    fi
    [[ "$TARGET_MOBILE_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || err "Versión móvil inválida '$TARGET_MOBILE_VERSION'. Usa X.Y.Z"
    NEXT_MOBILE_BUILD=$((CURRENT_MOBILE_BUILD + 1))
  fi
fi

BRANCH_NAME="$(git -C "$ROOT_DIR" rev-parse --abbrev-ref HEAD)"
[[ "$BRANCH_NAME" != "HEAD" ]] || err "HEAD desacoplado (detached HEAD); cambia a una rama antes de lanzar release."

printf "\n${C_BOLD}=== Resumen del Release ===${C_RESET}\n"
printf "  Repositorio   : %s\n" "$REPO_SLUG"
printf "  Rama actual   : %s\n" "$BRANCH_NAME"
printf "  Tag GitHub    : %s\n" "$TAG_NAME"
if [[ "$WITH_DESKTOP" == true ]]; then
  printf "  Escritorio    : %s -> ${C_BOLD}%s${C_RESET} (NSIS%s)\n" "$CURRENT_DESKTOP_VERSION" "$TARGET_DESKTOP_VERSION" "$([[ "$WITH_PORTABLE" == true ]] && echo " + Portable" || echo "")"
else
  printf "  Escritorio    : Omitido (release exclusivo móvil)\n"
fi
if [[ "$WITH_APK" == true ]]; then
  printf "  Android APK   : %s+%s -> ${C_BOLD}%s+%s${C_RESET}\n" "$CURRENT_MOBILE_VERSION" "$CURRENT_MOBILE_BUILD" "$TARGET_MOBILE_VERSION" "$NEXT_MOBILE_BUILD"
else
  printf "  Android APK   : No incluido\n"
fi
printf "  Ejecutar tests: %s\n" "$([[ "$SKIP_TESTS" == false ]] && echo "Sí" || echo "Omitidos")"
printf "  Modo          : %s\n\n" "$([[ "$DRAFT" == true ]] && echo "Borrador (draft)" || echo "Público")"

if [[ "$AUTO_YES" == false ]]; then
  read -r -p "¿Continuar con compilación y publicación en GitHub? [s/N] " REPLY
  case "$REPLY" in
    s|S|si|SI|y|Y|yes|YES) ;;
    *) warn "Operación cancelada por el usuario."; exit 0 ;;
  esac
fi

# 1. Actualizar archivos de versión que apliquen
if [[ "$WITH_DESKTOP" == true && "$TARGET_DESKTOP_VERSION" != "$CURRENT_DESKTOP_VERSION" ]]; then
  log "Actualizando versión de escritorio en MuebleriaEscritorio/package.json a $TARGET_DESKTOP_VERSION..."
  cd "$WEB_DIR"
  npm version "$TARGET_DESKTOP_VERSION" --no-git-tag-version >/dev/null
  ok "Versión escritorio actualizada a $TARGET_DESKTOP_VERSION"
fi

if [[ "$WITH_APK" == true ]]; then
  log "Sincronizando versión móvil en MuebleriaMobil/pubspec.yaml a ${TARGET_MOBILE_VERSION}+${NEXT_MOBILE_BUILD}..."
  write_mobile_pubspec_version "$TARGET_MOBILE_VERSION" "$NEXT_MOBILE_BUILD"
  ok "Versión móvil actualizada a ${TARGET_MOBILE_VERSION}+${NEXT_MOBILE_BUILD}"
fi

# 2. Pruebas y validación de calidad
if [[ "$SKIP_TESTS" == false ]]; then
  CURRENT_STEP="Pruebas backend (pytest)"
  log "Ejecutando pruebas de backend (pytest)..."
  cd "$BACKEND_DIR"
  "$PY_BIN" -m pytest -v
  ok "Backend pytest aprobado"

  if [[ "$WITH_DESKTOP" == true ]]; then
    CURRENT_STEP="Validación frontend (typecheck / lint / vitest)"
    log "Validando frontend Web/Escritorio (typecheck, lint, vitest)..."
    cd "$WEB_DIR"
    npm run typecheck
    npm run lint
    npm test
    ok "Validación frontend aprobada"
  fi

  if [[ "$WITH_APK" == true ]]; then
    CURRENT_STEP="Validación Flutter (analyze / test)"
    log "Validando app móvil Flutter (analyze + test)..."
    cd "$MOBILE_DIR"
    flutter analyze
    if [[ -f "$MOBILE_DIR/.env" ]]; then
      flutter test --dart-define-from-file=.env --dart-define=APP_VERSION="$TARGET_MOBILE_VERSION"
    else
      flutter test --dart-define=APP_VERSION="$TARGET_MOBILE_VERSION"
    fi
    ok "Validación Flutter aprobada"
  fi
fi

# 3. Directorio de salida para artefactos del release
DIST_ELECTRON="$WEB_DIR/dist-electron"
mkdir -p "$DIST_ELECTRON"
rm -f "$DIST_ELECTRON"/*.exe \
      "$DIST_ELECTRON"/*.blockmap \
      "$DIST_ELECTRON"/latest.yml \
      "$DIST_ELECTRON"/*.apk

ASSETS=()
SETUP_NAME=""
PORTABLE_NAME=""
APK_NAME=""

if [[ "$WITH_DESKTOP" == true ]]; then
  CURRENT_STEP="Compilación bundle web (Vite)"
  log "Compilando bundle web (Vite)..."
  cd "$WEB_DIR"
  npm run build
  ok "Bundle web compilado en dist/"

  TARGETS=("nsis")
  if [[ "$WITH_PORTABLE" == true ]]; then
    TARGETS+=("portable")
  fi

  CURRENT_STEP="Empaquetado Electron Builder (Windows)"
  log "Empaquetando aplicación de escritorio Windows con Electron Builder (${TARGETS[*]})..."
  npx electron-builder --win "${TARGETS[@]}" --publish never
  ok "Instalador Windows generado"

  SETUP_NAME="NovaFurniture-Setup-${TARGET_DESKTOP_VERSION}-x64.exe"
  BLOCKMAP_NAME="${SETUP_NAME}.blockmap"
  LATEST_NAME="latest.yml"
  PORTABLE_NAME="NovaFurniture-Portable-${TARGET_DESKTOP_VERSION}-x64.exe"

  [[ -f "$DIST_ELECTRON/$SETUP_NAME" ]] || err "No se encontró el instalador esperado: $DIST_ELECTRON/$SETUP_NAME"
  [[ -f "$DIST_ELECTRON/$LATEST_NAME" ]] || err "No se encontró latest.yml (necesario para auto-actualización de escritorio)"

  ASSETS+=("$SETUP_NAME" "$LATEST_NAME")
  if [[ -f "$DIST_ELECTRON/$BLOCKMAP_NAME" ]]; then
    ASSETS+=("$BLOCKMAP_NAME")
  fi
  if [[ "$WITH_PORTABLE" == true && -f "$DIST_ELECTRON/$PORTABLE_NAME" ]]; then
    ASSETS+=("$PORTABLE_NAME")
  fi
fi

# 4. Compilar APK móvil Flutter si corresponde
if [[ "$WITH_APK" == true ]]; then
  CURRENT_STEP="Compilación APK Flutter"
  log "Compilando APK release de Flutter (v$TARGET_MOBILE_VERSION) en MuebleriaMobil..."
  cd "$MOBILE_DIR"
  DART_ENV_ARGS=("--dart-define=APP_VERSION=$TARGET_MOBILE_VERSION")
  if [[ -f "$MOBILE_DIR/.env.release" ]]; then
    DART_ENV_ARGS+=("--dart-define-from-file=.env.release")
  elif [[ -f "$MOBILE_DIR/.env" ]]; then
    DART_ENV_ARGS+=("--dart-define-from-file=.env")
  fi
  flutter build apk --release "${DART_ENV_ARGS[@]}"
  RAW_APK="$MOBILE_DIR/build/app/outputs/flutter-apk/app-release.apk"
  APK_NAME="NovaFurniture-Mobile-v${TARGET_MOBILE_VERSION}.apk"
  [[ -f "$RAW_APK" ]] || err "Flutter terminó pero no se encontró $RAW_APK"
  cp -f "$RAW_APK" "$DIST_ELECTRON/$APK_NAME"
  ASSETS+=("$APK_NAME")
  ok "APK generado: $APK_NAME"
fi

[[ ${#ASSETS[@]} -gt 0 ]] || err "No se generó ningún artefacto para subir."

# 5. Commit de versión / cambios, push y tag Git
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
else
  VERSION_FILES=()
  if [[ "$WITH_DESKTOP" == true && "$TARGET_DESKTOP_VERSION" != "$CURRENT_DESKTOP_VERSION" ]]; then
    VERSION_FILES+=(MuebleriaEscritorio/package.json)
    [[ -f MuebleriaEscritorio/package-lock.json ]] && VERSION_FILES+=(MuebleriaEscritorio/package-lock.json)
  fi
  if [[ "$WITH_APK" == true ]] && ! git diff --quiet -- MuebleriaMobil/pubspec.yaml 2>/dev/null; then
    VERSION_FILES+=(MuebleriaMobil/pubspec.yaml)
  fi
  if [[ ${#VERSION_FILES[@]} -gt 0 ]]; then
    log "Guardando commit de versión para $TAG_NAME..."
    git add "${VERSION_FILES[@]}"
    if ! git diff --cached --quiet; then
      git commit -m "chore(release): bump version for $TAG_NAME"
    fi
  fi
fi

if [[ -n "$(git status --porcelain)" ]]; then
  warn "Hay cambios locales sin commit en el repositorio; el tag $TAG_NAME apuntará al último commit ($BRANCH_NAME). Usa --commit-all si deseas incluirlos."
fi

CURRENT_STEP="Subiendo rama y etiqueta a GitHub"
log "Subiendo rama '$BRANCH_NAME' y etiqueta '$TAG_NAME' a origin..."
git push origin "$BRANCH_NAME"

if git rev-parse "$TAG_NAME" >/dev/null 2>&1; then
  warn "La etiqueta local $TAG_NAME ya existía; actualizando al commit actual..."
  git tag -f "$TAG_NAME"
else
  git tag -a "$TAG_NAME" -m "$RELEASE_TITLE"
fi
if git ls-remote --tags origin "$TAG_NAME" | grep -q "$TAG_NAME"; then
  git push origin ":refs/tags/$TAG_NAME"
fi
git push origin "$TAG_NAME"
ok "Código y tag $TAG_NAME sincronizados en GitHub"

# 6. Crear o actualizar Release en GitHub
CURRENT_STEP="Publicando Release en GitHub (gh release)"
cd "$DIST_ELECTRON"

USE_GENERATE_NOTES=true
if [[ -n "$NOTES_FILE" ]]; then
  [[ -f "$ROOT_DIR/$NOTES_FILE" ]] && NOTES_FILE="$ROOT_DIR/$NOTES_FILE"
  [[ -f "$NOTES_FILE" ]] || err "No existe el archivo de notas: $NOTES_FILE"
  RELEASE_BODY="$(cat "$NOTES_FILE")"
  USE_GENERATE_NOTES=false
else
  RELEASE_BODY="## $RELEASE_TITLE

### Artefactos incluidos"
  if [[ -n "$SETUP_NAME" ]]; then
    RELEASE_BODY="$RELEASE_BODY
- **Windows Escritorio (Instalador NSIS)**: \`$SETUP_NAME\` (auto-actualizable via \`latest.yml\`)"
  fi
  if [[ "$WITH_PORTABLE" == true && -n "$PORTABLE_NAME" && -f "$DIST_ELECTRON/$PORTABLE_NAME" ]]; then
    RELEASE_BODY="$RELEASE_BODY
- **Windows Portable**: \`$PORTABLE_NAME\`"
  fi
  if [[ -n "$APK_NAME" && -f "$DIST_ELECTRON/$APK_NAME" ]]; then
    RELEASE_BODY="$RELEASE_BODY
- **Android APK (v$TARGET_MOBILE_VERSION)**: \`$APK_NAME\`"
  fi
  RELEASE_BODY="$RELEASE_BODY

### Cómo actualizar"
  if [[ -n "$SETUP_NAME" ]]; then
    RELEASE_BODY="$RELEASE_BODY
- **Escritorio / Web:** abre **Configuración → Actualizaciones** o el diálogo de inicio para instalar la nueva versión."
  fi
  if [[ -n "$APK_NAME" ]]; then
    RELEASE_BODY="$RELEASE_BODY
- **App Móvil (Android):** la aplicación detecta este APK automáticamente al iniciar o desde **Opciones → Actualizaciones** y lo descarga e instala directamente."
  fi
fi

DRAFT_FLAG=()
[[ "$DRAFT" == true ]] && DRAFT_FLAG+=("--draft")

if gh release view "$TAG_NAME" --repo "$REPO_SLUG" >/dev/null 2>&1; then
  log "El release $TAG_NAME ya existe en GitHub; actualizando artefactos (--clobber) y notas..."
  gh release upload "$TAG_NAME" "${ASSETS[@]}" --repo "$REPO_SLUG" --clobber
  gh release edit "$TAG_NAME" --repo "$REPO_SLUG" --title "$RELEASE_TITLE" --notes "$RELEASE_BODY" "${DRAFT_FLAG[@]}"
else
  log "Creando GitHub Release $TAG_NAME en $REPO_SLUG..."
  GEN_FLAG=()
  [[ "$USE_GENERATE_NOTES" == true ]] && GEN_FLAG+=("--generate-notes")
  gh release create "$TAG_NAME" "${ASSETS[@]}" \
    --repo "$REPO_SLUG" \
    --title "$RELEASE_TITLE" \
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
