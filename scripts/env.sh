#!/usr/bin/env bash
# Keeps server + build env in sync with ONE local source of truth per environment:
#   infra/.env.<staging|prod>        -> droplet /opt/visual-ai/.env.<env>  (API runtime secrets)
#   apps/web/.env.<staging|production> -> GitHub Environment secrets     (VITE_* build values for CI)
#
# Usage: scripts/env.sh <staging|prod> <command> [--yes-prod]
#   check   validate the local server env with the API's real schema (no network)
#   diff    compare local vs droplet by key name, and say which values differ (never prints values)
#   pull    overwrite the local file with the droplet copy (local file backed up first)
#   push    check -> back up remote -> upload -> recreate the API -> wait healthy -> sync GitHub
#   gh      only sync apps/web env to the GitHub Environment (for CI web builds)
set -euo pipefail
source "$(dirname "$0")/lib/droplet.sh"

usage() { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }

cmd_check() {
  [[ -f "$LOCAL_SERVER_ENV" ]] || die "missing $LOCAL_SERVER_ENV (run: scripts/env.sh $ENV_NAME pull)"
  validate_server_env "$ENV_NAME" "$LOCAL_SERVER_ENV"
}

keys_of() { grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "$1" | cut -d= -f1 | sort -u; }
value_hash() { grep -E "^$2=" "$1" | head -1 | cut -d= -f2- | shasum | cut -c1-12; }

cmd_diff() {
  local remote_copy; remote_copy="$(fetch_remote_env)"
  trap 'rm -f "${remote_copy:-}"' RETURN
  echo "Only local (push would add):";    comm -23 <(keys_of "$LOCAL_SERVER_ENV") <(keys_of "$remote_copy") | sed 's/^/  + /'
  echo "Only on droplet (push would drop):"; comm -13 <(keys_of "$LOCAL_SERVER_ENV") <(keys_of "$remote_copy") | sed 's/^/  - /'
  echo "Same key, different value:"
  local key
  for key in $(comm -12 <(keys_of "$LOCAL_SERVER_ENV") <(keys_of "$remote_copy")); do
    [[ "$(value_hash "$LOCAL_SERVER_ENV" "$key")" == "$(value_hash "$remote_copy" "$key")" ]] || echo "  ~ $key"
  done
}

cmd_pull() {
  local remote_copy; remote_copy="$(fetch_remote_env)"
  if [[ -f "$LOCAL_SERVER_ENV" ]]; then
    local backup="$LOCAL_SERVER_ENV.bak-$(date +%Y%m%d-%H%M%S)"
    cp -p "$LOCAL_SERVER_ENV" "$backup" && info "Backed up local file to $backup"
  fi
  mv "$remote_copy" "$LOCAL_SERVER_ENV" && chmod 600 "$LOCAL_SERVER_ENV"
  info "Pulled droplet $SERVER_ENV_FILE -> $LOCAL_SERVER_ENV"
}

cmd_gh() {
  local web_env="$REPO_ROOT/$WEB_ENV_FILE"
  [[ -f "$web_env" ]] || die "missing $web_env"
  command -v gh >/dev/null || die "gh CLI not installed"
  # Only VITE_* values are build inputs; anything else in the file must not reach CI.
  local tmp; tmp="$(mktemp)"; chmod 600 "$tmp"
  trap 'rm -f "${tmp:-}"' RETURN
  grep -E '^VITE_[A-Z0-9_]+=' "$web_env" > "$tmp"
  gh secret set --env "$GH_ENVIRONMENT" -f "$tmp"
  info "Synced $(wc -l < "$tmp" | tr -d ' ') VITE_* values to GitHub Environment '$GH_ENVIRONMENT'"
}

cmd_push() {
  cmd_check
  local stamp; stamp="$(date +%Y%m%d-%H%M%S)"
  remote "cd $REMOTE_DIR && mkdir -p backups && chmod 700 backups \
    && { [ ! -f $SERVER_ENV_FILE ] || cp -p $SERVER_ENV_FILE backups/$SERVER_ENV_FILE.$stamp; }"
  upload "$LOCAL_SERVER_ENV" "$REMOTE_DIR/$SERVER_ENV_FILE"
  remote "chmod 600 $REMOTE_DIR/$SERVER_ENV_FILE"
  info "Uploaded $SERVER_ENV_FILE (previous copy kept as backup, stamp $stamp)"
  restart_api_and_wait
  cmd_gh
}

ENV_NAME="${1:-}"; COMMAND="${2:-}"; CONFIRM="${3:-}"
[[ -n "$ENV_NAME" && -n "$COMMAND" ]] || usage
resolve_env "$ENV_NAME"

case "$COMMAND" in
  check) cmd_check ;;
  diff)  cmd_diff ;;
  pull)  cmd_pull ;;
  push)  require_prod_confirmation "$ENV_NAME" "$CONFIRM"; cmd_push ;;
  gh)    require_prod_confirmation "$ENV_NAME" "$CONFIRM"; cmd_gh ;;
  *)     usage ;;
esac
