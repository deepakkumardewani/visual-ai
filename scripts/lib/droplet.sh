# Shared config + helpers for scripts/deploy.sh and scripts/env.sh. Source it; don't run it.
# Every value can be overridden from the environment, which is how GitHub Actions uses it.

DROPLET_HOST="${DROPLET_HOST:-159.89.45.226}"
DROPLET_USER="${DROPLET_USER:-root}"
DEPLOY_SSH_KEY="${DEPLOY_SSH_KEY:-$HOME/.ssh/git_actions_visual}"
REMOTE_DIR="/opt/visual-ai"
GHCR_IMAGE="${GHCR_IMAGE:-ghcr.io/deepakkumardewani/visual-ai-api}"
HEALTH_TIMEOUT_SECONDS=150
HEALTH_POLL_SECONDS=5

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

die() { echo "error: $*" >&2; exit 1; }
info() { echo "==> $*"; }

# Maps the user-facing env name to every per-environment name the stack uses.
resolve_env() {
  case "$1" in
    staging)
      SERVICE="api-staging"; CONTAINER="visual-ai-api-staging"; IMAGE_TAG="staging"
      SERVER_ENV_FILE=".env.staging"; WEB_ENV_FILE="apps/web/.env.staging"
      WEB_MODE="staging"; WEB_ROOT="/var/www/staging"; GH_ENVIRONMENT="staging"
      PUBLIC_WEB_URL="https://staging.visual-ai.app"; PUBLIC_API_URL="https://api-staging.visual-ai.app" ;;
    prod)
      SERVICE="api-prod"; CONTAINER="visual-ai-api-prod"; IMAGE_TAG="latest"
      SERVER_ENV_FILE=".env.prod"; WEB_ENV_FILE="apps/web/.env.production"
      WEB_MODE="production"; WEB_ROOT="/var/www/prod"; GH_ENVIRONMENT="production"
      PUBLIC_WEB_URL="https://visual-ai.app"; PUBLIC_API_URL="https://api.visual-ai.app" ;;
    *) die "environment must be 'staging' or 'prod' (got '${1:-}')" ;;
  esac
  LOCAL_SERVER_ENV="$REPO_ROOT/infra/$SERVER_ENV_FILE"
}

# Prod is never touched by accident: callers must pass --yes-prod (CI passes it on dispatch).
require_prod_confirmation() {
  local env_name="$1" confirmed="$2"
  [[ "$env_name" != "prod" || "$confirmed" == "--yes-prod" ]] \
    || die "prod needs an explicit --yes-prod flag"
}

# Plain array (not mapfile) so this works with macOS's bash 3.2.
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=15)
if [[ -f "$DEPLOY_SSH_KEY" ]]; then SSH_OPTS+=(-i "$DEPLOY_SSH_KEY" -o IdentitiesOnly=yes); fi

remote() { ssh "${SSH_OPTS[@]}" "$DROPLET_USER@$DROPLET_HOST" "$@"; }

upload() { scp -q "${SSH_OPTS[@]}" "$1" "$DROPLET_USER@$DROPLET_HOST:$2"; }

# Validates a server env file with the API's real zod schema before it can reach a container.
validate_server_env() {
  local env_name="$1" file="$2"
  bun "$REPO_ROOT/apps/api/tools/validate-env.ts" "$env_name" "$file"
}

# Copies the remote server env to a private temp file and prints its path; caller deletes it.
fetch_remote_env() {
  local tmp; tmp="$(mktemp)"; chmod 600 "$tmp"
  remote "cat $REMOTE_DIR/$SERVER_ENV_FILE" > "$tmp" || { rm -f "$tmp"; die "could not read remote $SERVER_ENV_FILE"; }
  echo "$tmp"
}

# Recreates the API container and fails (with logs) unless Docker reports it healthy.
restart_api_and_wait() {
  info "Recreating $SERVICE"
  # --no-deps: never restart the shared Redis (prod and staging both use it).
  remote "cd $REMOTE_DIR && docker compose up -d --no-deps --force-recreate $SERVICE"
  wait_api_healthy
}

# Polls Docker's health status and fails (with logs) unless the API turns healthy in time.
wait_api_healthy() {
  local waited=0 status=""
  while (( waited < HEALTH_TIMEOUT_SECONDS )); do
    status="$(remote "docker inspect -f '{{.State.Health.Status}}' $CONTAINER" 2>/dev/null || true)"
    [[ "$status" == "healthy" ]] && { info "$CONTAINER is healthy"; return 0; }
    sleep "$HEALTH_POLL_SECONDS"; (( waited += HEALTH_POLL_SECONDS ))
  done
  echo "$CONTAINER did not become healthy (last status: ${status:-unknown}). Recent logs:" >&2
  remote "docker logs --tail 40 $CONTAINER" >&2 || true
  return 1
}
