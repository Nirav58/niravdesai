#!/usr/bin/env bash
# Deploy through the DirectAdmin panel API (used when SSH is closed).
# Needs: HOST, USER, DA_KEY (DirectAdmin Login Key), DA_PORT, APP_URL,
#        /tmp/release.tgz (made by the workflow).
set -euo pipefail

# Accept the server name however it was pasted: with https://, a port, a path or spaces
CLEAN=$(printf '%s' "$HOST" | tr -d '[:space:]' | sed -E 's#^[a-zA-Z]+://##; s#[/?].*$##')
if [[ "$CLEAN" =~ ^([^:]+):([0-9]+)$ ]]; then CLEAN="${BASH_REMATCH[1]}"; DA_PORT="${BASH_REMATCH[2]}"; fi
[ "$CLEAN" = "$HOST" ] || echo "Note: DEPLOY_HOST held extra characters (https://, port, path or spaces). They were ignored."
HOST="$CLEAN"
DA="https://$HOST:$DA_PORT"
DOMAIN=$(echo "$APP_URL" | sed -E 's#^https?://##; s#/.*$##')
APP_URL="${APP_URL%/}"
TOKEN=$(openssl rand -hex 24)
T=${TOKEN:0:12}
K=()      # extra curl options for the panel (certificate)
KS=()     # extra curl options for the website (certificate)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

dec() { python3 -c 'import sys, urllib.parse; print(urllib.parse.unquote_plus(sys.stdin.read()))'; }
da() { curl -sS "${K[@]}" --max-time 600 -u "$USER:$DA_KEY" "$@"; }

# 1. Can we talk to the panel?
if ! curl -sS --max-time 20 -o /dev/null "$DA/" 2>/dev/null; then
  if curl -sSk --max-time 20 -o /dev/null "$DA/" 2>/dev/null; then
    K=(-k); echo "The panel's certificate does not match $HOST; continuing over TLS without the name check."
  else
    rc=0; curl -sSk --max-time 20 -o /dev/null "$DA/" 2>/dev/null || rc=$?
    case "$rc" in
      3)  why="DEPLOY_HOST is not a valid server name." ;;
      6)  why="The name in DEPLOY_HOST does not exist in DNS. Check the spelling, or use the server IP address." ;;
      7)  why="The server refused port $DA_PORT. Check the port in your DirectAdmin address, or a firewall." ;;
      28) why="No answer on port $DA_PORT (timed out). DEPLOY_HOST may be the wrong server or a proxied (Cloudflare) name, or a firewall blocks GitHub." ;;
      35) why="Port $DA_PORT answers but not over https." ;;
      *)  why="curl error $rc." ;;
    esac
    echo "::error::Cannot reach DirectAdmin on port $DA_PORT. $why Nothing was changed."; exit 1
  fi
fi
code=$(da -o "$WORK/list" -w '%{http_code}' "$DA/CMD_API_FILE_MANAGER?path=%2F" || true)
if [ "$code" != "200" ] || grep -q '^error=1' "$WORK/list"; then
  echo "::error::DirectAdmin refused the Login Key (HTTP $code): $(head -c 400 "$WORK/list" | dec)"
  echo "Check the DA_LOGIN_KEY secret, that DEPLOY_USER is the DirectAdmin username, and that the key allows CMD_API_FILE_MANAGER and CMD_FILE_MANAGER."
  exit 1
fi
echo "DirectAdmin API: connected as $USER."


# 2. Files to send: release in 8 MB parts, and the one-time install script
cd "$WORK"
split -b 8m -d -a 3 /tmp/release.tgz "hc-upload-$T-release.part"
sed "s/__HC_TOKEN__/$TOKEN/" "$GITHUB_WORKSPACE/deploy/panel.php" > "hc-deploy-$T.php"

upload() { # $1 = folder in the home (e.g. /), $2 = file
  local c
  c=$(da -o "$WORK/up.out" -w '%{http_code}' -F action=upload -F "path=$1" -F "file1=@$2" "$DA/CMD_FILE_MANAGER" || true)
  case "$c" in 200|302) ;; *) echo "::error::Upload of $2 failed (HTTP $c): $(head -c 300 "$WORK/up.out")"; return 1;; esac
}
listed() { # $1 = folder, $2 = file name: is it there now?
  # The panel sometimes answers with nothing for a moment: then ask again (up to 4 times). A real listing is final.
  local n out
  for n in 1 2 3 4; do
    out=$(da "$DA/CMD_API_FILE_MANAGER?path=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1], safe=""))' "$1")" | dec || true)
    if [ -n "$(printf '%s' "$out" | tr -d '[:space:]')" ]; then printf '%s' "$out" | grep -qF "$2"; return; fi
    [ "$n" -lt 4 ] && sleep $((n * 3))
  done
  return 1
}

# The website address must already reach this server with a working certificate before we switch,
# otherwise pages would forward visitors to an address that does not work. Nothing is changed if not.
if ! listed "/domains/$DOMAIN" "public_html"; then
  echo "::error::$DOMAIN is not on the server yet. In DirectAdmin → Domain Setup → Add Another Domain, add $DOMAIN, then run this again. Nothing was changed."
  exit 1
fi
SITE_IP=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}' || true)
SERVER_IP=$(getent ahostsv4 "$HOST" 2>/dev/null | awk 'NR==1{print $1}' || true)
if [ -z "$SITE_IP" ]; then
  echo "::error::$DOMAIN does not point to a server yet. In the domain's DNS, set the A record to ${SERVER_IP:-the server IP}, wait 15–30 minutes, then run this again. Nothing was changed."
  exit 1
fi
if [ -n "$SERVER_IP" ] && [ "$SITE_IP" != "$SERVER_IP" ]; then
  echo "::warning::$DOMAIN points to $SITE_IP but the panel is on $SERVER_IP. If the next step fails, fix the A record in DNS (or wait for it to spread)."
fi
cert=0
curl -sS --max-time 30 -o /dev/null "$APP_URL/" 2>"$WORK/cert.err" || cert=$?
if [ "$cert" = "60" ] || [ "$cert" = "51" ] || [ "$cert" = "35" ]; then
  echo "::error::$DOMAIN has no valid SSL certificate yet. In DirectAdmin → SSL Certificates (for $DOMAIN), choose Let's Encrypt with $DOMAIN and www.$DOMAIN and save, then run this again. Nothing was changed. ($(head -c 200 "$WORK/cert.err"))"
  exit 1
elif [ "$cert" != "0" ]; then
  echo "::error::$APP_URL does not answer yet (curl error $cert: $(head -c 200 "$WORK/cert.err")). Check the A record in DNS and that the domain is added in DirectAdmin. Nothing was changed."
  exit 1
fi
echo "$DOMAIN points to $SITE_IP and has a valid certificate."

n=0
for f in hc-upload-"$T"-*; do
  upload / "$f"
  n=$((n + 1))
done
for f in hc-upload-"$T"-*; do
  listed / "$f" || { echo "::error::$f did not arrive on the server. The panel may limit upload size."; exit 1; }
done
echo "Uploaded $n file(s) to the home folder."

DOCDIR="/domains/$DOMAIN/public_html"
upload "$DOCDIR" "hc-deploy-$T.php"
listed "$DOCDIR" "hc-deploy-$T.php" || { echo "::error::Could not put the deploy file in $DOCDIR"; exit 1; }

# 3. Run the steps on the server
step() {
  local c
  c=$(curl -sS "${KS[@]}" --max-time 900 -o "$WORK/step.json" -w '%{http_code}' -d "token=$TOKEN&step=$1" "$APP_URL/hc-deploy-$T.php" || true)
  if [ "$c" = "000" ] && [ ${#KS[@]} -eq 0 ]; then
    KS=(-k); echo "The website certificate failed the check; retrying without it."
    c=$(curl -sS -k --max-time 900 -o "$WORK/step.json" -w '%{http_code}' -d "token=$TOKEN&step=$1" "$APP_URL/hc-deploy-$T.php" || true)
  fi
  echo "── $1 (HTTP $c)"
  python3 - "$WORK/step.json" <<'PY' || head -c 1500 "$WORK/step.json"
import json, sys
d = json.load(open(sys.argv[1]))
for line in d.get('log', []):
    print('  ' + line.replace('\n', '\n  '))
PY
  [ "$c" = "200" ] && python3 -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get("ok") else 1)' "$WORK/step.json"
}

if ! step install; then
  echo "::error::The install step failed. See the lines above."
  exit 1
fi
echo "Your card is live: $APP_URL"
