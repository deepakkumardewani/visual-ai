#!/usr/bin/env bash
# One deploy path for laptop and CI (GitHub Actions calls this same script).
# Nothing is ever built on the droplet.
#
# Usage: scripts/deploy.sh <web|api|all> <staging|prod> [--yes-prod]
#   web  build apps/web with that env's VITE_* values, rsync dist/ to /var/www/<env>
#   api  validate the droplet env, build+push the GHCR image, pull + recreate, wait healthy
#
# VITE_* values: CI passes them as environment variables. On a laptop the script loads
# apps/web/.env.<staging|production> into the environment, so .env.local can never leak in.
set -euo pipefail
source "$(dirname "$0")/lib/droplet.sh"

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }

# Vite always reads apps/web/.env.local, so any VITE_* key the target file leaves empty would
# silently take the local dev value. Refuse the build instead.
guard_local_env_leak() {
  local local_env="$REPO_ROOT/apps/web/.env.local" key leaked=""
  [[ -f "$local_env" ]] || return 0
  for key in $(grep -oE '^VITE_[A-Z0-9_]+' "$local_env"); do
    grep -qE "^$key=.+" "$1" || leaked="$leaked $key"
  done
  [[ -z "$leaked" ]] || die "set these in $1 (else .env.local values leak into the build):$leaked"
}

load_web_env() {
  local web_env="$REPO_ROOT/$WEB_ENV_FILE"
  if [[ -z "${CI:-}" ]]; then
    [[ -f "$web_env" ]] || die "missing $web_env"
    set -a; source "$web_env"; set +a
    guard_local_env_leak "$web_env"
  fi
  # An unset GitHub secret arrives as "", which would defeat `?? default` in the app code.
  local name
  for name in $(compgen -v VITE_); do
    [[ -n "${!name}" ]] || unset "$name"
  done
}

deploy_web() {
  load_web_env
  [[ -n "${VITE_CLERK_PUBLISHABLE_KEY:-}" && -n "${VITE_API_BASEPATH:-}" ]] \
    || die "VITE_CLERK_PUBLISHABLE_KEY and VITE_API_BASEPATH must be set for a $ENV_NAME build"
  info "Building web ($WEB_MODE) against $VITE_API_BASEPATH"
  (cd "$REPO_ROOT/packages/shared" && bun run build)
  (cd "$REPO_ROOT/apps/web" && bun run build --mode "$WEB_MODE")
  info "Uploading to $WEB_ROOT"
  rsync -az --delete -e "ssh ${SSH_OPTS[*]}" "$REPO_ROOT/apps/web/dist/" "$DROPLET_USER@$DROPLET_HOST:$WEB_ROOT/"
  info "Web live at $PUBLIC_WEB_URL"
}

# Fails before the image swap if the droplet env would crash the new code at boot.
preflight_server_env() {
  local remote_copy; remote_copy="$(fetch_remote_env)"
  local status=0
  validate_server_env "$ENV_NAME" "$remote_copy" || status=$?
  rm -f "$remote_copy"
  (( status == 0 )) || die "droplet $SERVER_ENV_FILE is invalid; fix infra/$SERVER_ENV_FILE and run scripts/env.sh $ENV_NAME push"
}

deploy_api() {
  preflight_server_env
  local sha; sha="$(git -C "$REPO_ROOT" rev-parse --short HEAD)"
  info "Building $GHCR_IMAGE:$IMAGE_TAG (also tagged $sha for rollback)"
  docker buildx build --platform linux/amd64 -f "$REPO_ROOT/apps/api/Dockerfile" \
    --build-arg "RELEASE=$(git -C "$REPO_ROOT" rev-parse HEAD)" \
    -t "$GHCR_IMAGE:$IMAGE_TAG" -t "$GHCR_IMAGE:$sha" \
    --label "org.opencontainers.image.source=https://github.com/deepakkumardewani/visual-ai" \
    --push "$REPO_ROOT"
  upload "$REPO_ROOT/infra/docker-compose.yml" "$REMOTE_DIR/docker-compose.yml"
  remote "cd $REMOTE_DIR && docker compose pull $SERVICE"
  restart_api_and_wait
  # Superseded images are left untagged on each pull; they filled the droplet disk once already.
  remote "docker image prune -f >/dev/null"
  info "API live at $PUBLIC_API_URL"
}

APP="${1:-}"; ENV_NAME="${2:-}"; CONFIRM="${3:-}"
[[ -n "$APP" && -n "$ENV_NAME" ]] || usage
resolve_env "$ENV_NAME"
require_prod_confirmation "$ENV_NAME" "$CONFIRM"

case "$APP" in
  web) deploy_web ;;
  api) deploy_api ;;
  all) deploy_api; deploy_web ;;
  *)   usage ;;
esac
