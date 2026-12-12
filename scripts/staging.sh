#!/usr/bin/env bash
# Turn the staging API on or off on the droplet, to free its memory (~130 MB) while you
# aren't testing. Only the staging API container is touched; prod and the shared Redis are not.
#
# Usage: scripts/staging.sh <on|off|status>
#   off     stop the staging API (stays off across droplet reboots until you turn it on)
#   on      start it again and wait until it is healthy
#   status  show whether it is running, and the droplet's free memory
#
# A staging deploy (CI or scripts/deploy.sh) also turns it back on.
set -euo pipefail
source "$(dirname "$0")/lib/droplet.sh"

resolve_env staging

cmd_off() {
  info "Stopping $SERVICE"
  remote "cd $REMOTE_DIR && docker compose stop $SERVICE"
  info "Staging API is off. The staging site loads, but its API calls fail until: scripts/staging.sh on"
}

cmd_on() {
  info "Starting $SERVICE"
  # --no-deps: never restart the shared Redis (prod and staging both use it).
  remote "cd $REMOTE_DIR && docker compose up -d --no-deps $SERVICE"
  wait_api_healthy
}

cmd_status() {
  local state
  state="$(remote "docker inspect -f '{{.State.Status}}{{if and .State.Running .State.Health}} ({{.State.Health.Status}}){{end}}' $CONTAINER" 2>/dev/null || echo "missing")"
  echo "$CONTAINER: $state"
  remote "free -m | awk 'NR==2 {print \"droplet memory: \" \$7 \" MB available of \" \$2 \" MB\"}'"
}

case "${1:-}" in
  on)     cmd_on ;;
  off)    cmd_off ;;
  status) cmd_status ;;
  *)      sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
