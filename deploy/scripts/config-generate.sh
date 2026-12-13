#!/usr/bin/env bash
# cspell:ignore genpkey pkeyopt aes256 pubout passin
# Interactive configuration. Writes deploy/.env and never touches running containers.
# Re-run it to edit settings: existing values become the defaults, and a diff is
# shown before anything is overwritten.
set -euo pipefail
# shellcheck source=lib/common.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

ASSUME_YES=false
INTERACTIVE=false
UNATTENDED=false
DOMAIN_ARG=""
TLS_ARG=""
EMAIL_ARG=""
DEV_MODE=false
LOCAL_MODE=false

usage() {
  cat <<USAGE
Usage: $0 [--domain <domain> | --local] [options]

Takes the default for everything not given, keeping the values already in .env.

  --domain <domain>   Primary domain
  --local             Trial on this machine: https://localhost with a local certificate
  --email <email>     Administrator e-mail
  --tls <mode>        auto (Let's Encrypt, the default), custom (your certificate in certs/),
                      internal (local test certificate) or none (a load balancer terminates TLS)
  --interactive       Ask about every setting and confirm before writing
  --yes, -y           Never ask anything
  --non-interactive   Same as --yes
  --dev               Local development settings (localhost, plain HTTP on 8080,
                      generated secrets)
  --help, -h          Show this help

Environment: VEYSUR_HTTP_PORT and VEYSUR_HTTPS_PORT override the published host ports.
Writes: $ENV_FILE
USAGE
}

while [ $# -gt 0 ]; do
  case $1 in
    --domain) DOMAIN_ARG=$2; shift 2 ;;
    --email) EMAIL_ARG=$2; shift 2 ;;
    --tls) TLS_ARG=$2; shift 2 ;;
    --interactive) INTERACTIVE=true; shift ;;
    --yes | -y | --non-interactive) ASSUME_YES=true; UNATTENDED=true; shift ;;
    --local) LOCAL_MODE=true; DOMAIN_ARG=localhost; shift ;;
    --dev) DEV_MODE=true; ASSUME_YES=true; UNATTENDED=true; DOMAIN_ARG=localhost; shift ;;
    --help | -h) usage; exit 0 ;;
    *) usage >&2; die "unknown option: $1" ;;
  esac
done

case $TLS_ARG in
  "") tls_arg_choice="" ;;
  auto) tls_arg_choice=1 ;;
  custom) tls_arg_choice=2 ;;
  internal) tls_arg_choice=3 ;;
  none) tls_arg_choice=4 ;;
  *) die "--tls must be auto, custom, internal or none" ;;
esac
NON_INTERACTIVE=true
! $INTERACTIVE || NON_INTERACTIVE=false
$INTERACTIVE || ASSUME_YES=true

preflight
command -v openssl >/dev/null 2>&1 || die "openssl is required to generate keys"

WORK=$(mktemp)
trap 'rm -f "$WORK"' EXIT
if [ -f "$ENV_FILE" ]; then cp "$ENV_FILE" "$WORK"; else cp "$ENV_EXAMPLE" "$WORK"; fi

# current KEY: value in the file being edited
current() { sed -n "s/^$1=//p" "$WORK" | tail -n 1; }

# ask KEY "Prompt" "fallback default"
ask() {
  local key=$1 prompt=$2 fallback=${3:-} default answer
  default=$(current "$key")
  default=${default:-$fallback}
  if $NON_INTERACTIVE; then
    answer=$default
  else
    read -r -p "$prompt [${default}]: " answer || true
    answer=${answer:-$default}
  fi
  env_set "$key" "$answer" "$WORK"
}

# read_secret "Prompt": prints what was typed (not echoed); empty when non-interactive
read_secret() {
  local answer=""
  if ! $NON_INTERACTIVE; then
    read -r -s -p "$1: " answer || true
    echo >&2
  fi
  printf '%s' "$answer"
}

# ask_secret KEY "Prompt" [bytes]: keep the current value or generate one
ask_secret() {
  local key=$1 prompt=$2 bytes=${3:-24} existing answer
  existing=$(current "$key")
  if [ -n "$existing" ]; then
    answer=$(read_secret "$prompt (Enter keeps the current value)")
    [ -z "$answer" ] || env_set "$key" "$answer" "$WORK"
  else
    answer=$(read_secret "$prompt (Enter generates one)")
    env_set "$key" "${answer:-$(random_hex "$bytes")}" "$WORK"
  fi
}

# A first install needs to know where it will be served: ask only that.
if [ -z "$DOMAIN_ARG" ] && [ ! -f "$ENV_FILE" ] && ! $INTERACTIVE; then
  { ! $UNATTENDED && [ -t 0 ]; } || die "pass --domain <domain>, or --local to try VeySur on this machine"
  read -r -p "Domain for VeySur (press Enter to try it on this machine): " DOMAIN_ARG || true
  if [ -z "$DOMAIN_ARG" ] || [ "$DOMAIN_ARG" = localhost ]; then
    LOCAL_MODE=true
    DOMAIN_ARG=localhost
  fi
fi

# --local must not turn a real install's settings into trial ones
if $LOCAL_MODE && [ -f "$ENV_FILE" ] && [ "$(env_get API_WEB_DOMAIN)" != localhost ]; then
  die "$ENV_FILE is already configured for another domain; --local would overwrite it"
fi

echo "${BLUE}VeySur configuration${NC}"
$NON_INTERACTIVE || echo "Press Enter to accept the default shown in [brackets]. Only the domain needs your own value."
echo

# --- domain and TLS -------------------------------------------------------
previous_domain=$(current API_WEB_DOMAIN)
[ -z "$DOMAIN_ARG" ] || env_set API_WEB_DOMAIN "$DOMAIN_ARG" "$WORK"
# Host ports can be overridden from the environment, for example when 80 is taken.
[ -z "${VEYSUR_HTTP_PORT:-}" ] || env_set VEYSUR_HTTP_PORT "$VEYSUR_HTTP_PORT" "$WORK"
[ -z "${VEYSUR_HTTPS_PORT:-}" ] || env_set VEYSUR_HTTPS_PORT "$VEYSUR_HTTPS_PORT" "$WORK"
ask API_WEB_DOMAIN "Primary domain (no scheme)" "veysur.example.com"
domain=$(current API_WEB_DOMAIN)
# Moving a local trial to a real domain: drop the trial's placeholder address.
leaving_local=false
if [ "$previous_domain" = localhost ] && [ "$domain" != localhost ]; then
  leaving_local=true
  [ "$(current VEYSUR_ADMIN_EMAIL)" != admin@localhost ] || env_set VEYSUR_ADMIN_EMAIL "" "$WORK"
fi
[ -z "$EMAIL_ARG" ] || env_set VEYSUR_ADMIN_EMAIL "$EMAIL_ARG" "$WORK"
env_set API_DOMAIN "$domain" "$WORK"
env_set API_CORS_ALLOWED_DOMAINS "$domain" "$WORK"

if command -v getent >/dev/null 2>&1 && ! getent hosts "$domain" >/dev/null 2>&1; then
  warn "$domain does not resolve yet. Let's Encrypt needs it to point at this host."
fi

if $INTERACTIVE; then
  echo
  echo "TLS mode:"
  echo "  1) Let's Encrypt, automatic (public domain, ports 80 and 443 open)"
  echo "  2) My own certificate (place tls.crt and tls.key in deploy/certs/)"
  echo "  3) Local test certificate (browsers will warn)"
  echo "  4) None, a load balancer in front terminates TLS"
fi
case "$(current VEYSUR_TLS_SNIPPET)" in
  *custom*) tls_default=2 ;; *internal*) tls_default=3 ;; *none*) tls_default=4 ;; *) tls_default=1 ;;
esac
! $leaving_local || tls_default=1
if [ -n "$tls_arg_choice" ]; then tls_choice=$tls_arg_choice
elif $LOCAL_MODE; then tls_choice=3
elif $NON_INTERACTIVE; then tls_choice=$tls_default
else
  read -r -p "Choose [${tls_default}]: " tls_choice || true
  tls_choice=${tls_choice:-$tls_default}
fi
case $tls_choice in
  1) env_set VEYSUR_TLS_SNIPPET ./caddy/tls-auto.caddy "$WORK"; env_set VEYSUR_SITE_ADDRESS "" "$WORK"
     [ -z "$EMAIL_ARG" ] || env_set VEYSUR_ACME_EMAIL "$EMAIL_ARG" "$WORK"
     ask VEYSUR_ACME_EMAIL "Contact e-mail for Let's Encrypt" "$(current VEYSUR_ADMIN_EMAIL || true)"
     [ -n "$(current VEYSUR_ACME_EMAIL)" ] || env_set VEYSUR_ACME_EMAIL "admin@$domain" "$WORK" ;;
  2) env_set VEYSUR_TLS_SNIPPET ./caddy/tls-custom.caddy "$WORK"; env_set VEYSUR_SITE_ADDRESS "" "$WORK" ;;
  3) env_set VEYSUR_TLS_SNIPPET ./caddy/tls-internal.caddy "$WORK"; env_set VEYSUR_SITE_ADDRESS "" "$WORK" ;;
  4) env_set VEYSUR_TLS_SNIPPET ./caddy/tls-none.caddy "$WORK"; env_set VEYSUR_SITE_ADDRESS ":80" "$WORK" ;;
  *) die "choose 1, 2, 3 or 4" ;;
esac
port=$(current VEYSUR_HTTPS_PORT)
if [ "${port:-443}" != 443 ] && [ "$tls_choice" != 4 ]; then
  env_set API_S3_PUBLIC_BASE_URL "https://$domain:$port" "$WORK"
else
  env_set API_S3_PUBLIC_BASE_URL "https://$domain" "$WORK"
fi

if $DEV_MODE; then
  env_set VEYSUR_TLS_SNIPPET ./caddy/tls-none.caddy "$WORK"
  env_set VEYSUR_SITE_ADDRESS ":80" "$WORK"
  env_set VEYSUR_HTTP_PORT 8080 "$WORK"
  env_set API_S3_PUBLIC_BASE_URL "http://localhost:8080" "$WORK"
  env_set API_MAIL_HOST fake-smtp "$WORK"
  env_set API_MAIL_PORT 1025 "$WORK"
fi

# --- file storage ---------------------------------------------------------
# Local disk needs nothing. S3 keeps files in your own bucket and needs the
# endpoint, buckets and an access key; see docs/storage.md for the bucket policy.
if $INTERACTIVE; then
  echo
  echo "File storage:"
  echo "  1) Local disk (Docker volume)"
  echo "  2) S3-compatible service (AWS S3, RustFS, ...)"
fi
if [ "$(current API_S3_TYPE)" = s3 ]; then storage_default=2; else storage_default=1; fi
if $DEV_MODE; then storage_choice=1
elif $NON_INTERACTIVE; then storage_choice=$storage_default
else
  read -r -p "Choose [${storage_default}]: " storage_choice || true
  storage_choice=${storage_choice:-$storage_default}
fi
case $storage_choice in
  1) env_set API_S3_TYPE local "$WORK"
     env_set VEYSUR_STORAGE_SNIPPET ./nginx/storage-local.conf "$WORK"
     # The volume holds fixed directories, so leftover S3 bucket names would break file links.
     env_set API_S3_PUBLIC_BUCKET veysur-files "$WORK"
     env_set API_S3_PRIVATE_BUCKET veysur-private "$WORK" ;;
  2) env_set API_S3_TYPE s3 "$WORK"
     env_set VEYSUR_STORAGE_SNIPPET ./nginx/storage-s3.conf "$WORK"
     env_set API_S3_FORCE_PATH_STYLE true "$WORK"
     ask API_S3_ENDPOINT "S3 endpoint (for AWS: https://s3.<region>.amazonaws.com)" ""
     ask API_S3_REGION "S3 region" "us-east-1"
     ask API_S3_PUBLIC_BUCKET "Public bucket (survey images; must allow anonymous read)" "veysur-files"
     ask API_S3_PRIVATE_BUCKET "Private bucket (response attachments, exports)" "veysur-private"
     ask API_S3_ACCESS_KEY_ID "Access key ID" ""
     s3_secret=$(read_secret "Secret access key (Enter keeps the current value)")
     [ -z "$s3_secret" ] || env_set API_S3_SECRET_ACCESS_KEY "$s3_secret" "$WORK"
     [ -n "$(current API_S3_SECRET_ACCESS_KEY)" ] || warn "no S3 secret access key set: set API_S3_SECRET_ACCESS_KEY before deploying"
     if [ -n "$(current API_S3_ENDPOINT)" ]; then
       storage_validate "$(current API_S3_ENDPOINT)" "$(current API_S3_PUBLIC_BUCKET)" "$(current API_S3_PRIVATE_BUCKET)"
     else
       warn "no S3 endpoint set: set API_S3_ENDPOINT before deploying"
     fi ;;
  *) die "choose 1 or 2" ;;
esac

# --- administrator and mail ----------------------------------------------
echo
ask VEYSUR_ADMIN_EMAIL "Administrator e-mail (used by the first-account bootstrap)" "admin@$domain"
ask API_MAIL_HOST "SMTP host (blank to configure later)" ""
if [ -n "$(current API_MAIL_HOST)" ]; then
  ask API_MAIL_PORT "SMTP port" "587"
  # 465 is implicit TLS; 587 and 25 start plain and upgrade with STARTTLS.
  case "$(current API_MAIL_PORT)" in
    465) env_set API_MAIL_SECURE true "$WORK" ;;
    587 | 25) env_set API_MAIL_SECURE false "$WORK" ;;
  esac
  ask API_MAIL_AUTH_USER "SMTP username" ""
  ask API_MAIL_ADDRESS_FROM "Sender address (your relay must allow it)" "no-reply@$domain"
  smtp_password=$(read_secret "SMTP password (Enter keeps the current value)")
  [ -z "$smtp_password" ] || env_set API_MAIL_AUTH_PASS "$smtp_password" "$WORK"
  if command -v timeout >/dev/null 2>&1 && ! timeout 5 bash -c "</dev/tcp/$(current API_MAIL_HOST)/$(current API_MAIL_PORT)" 2>/dev/null; then
    warn "cannot connect to $(current API_MAIL_HOST):$(current API_MAIL_PORT) from this host"
  fi
else
  warn "no SMTP host set: invitations and password resets cannot be sent until you set one"
fi

# --- secrets ---------------------------------------------------------------
echo
ask_secret API_JWT_KEY "JWT signing key" 64
ask_secret MYSQL_ROOT_PASSWORD "MySQL root password" 24
ask_secret MYSQL_PASSWORD "MySQL application password" 24
ask_secret REDIS_PASSWORD "Redis password" 24
# Signs local-disk file links; S3 storage signs with the access key instead.
[ "$(current API_S3_TYPE)" = s3 ] || ask_secret API_S3_LOCAL_SECRET "File-storage signing secret" 32

if [ -z "$(current API_ENCRYPTION_PRIVATE_KEY)" ]; then
  info "Generating the field-encryption key pair (a few seconds)"
  key_password=$(random_hex 24)
  private_pem=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes256 -pass pass:"$key_password" 2>/dev/null)
  public_pem=$(printf '%s\n' "$private_pem" | openssl rsa -pubout -passin pass:"$key_password" 2>/dev/null)
  env_set API_ENCRYPTION_PRIVATE_KEY "$(printf '%s\n' "$private_pem" | base64 | tr -d '\n')" "$WORK"
  env_set API_ENCRYPTION_PUBLIC_KEY "$(printf '%s\n' "$public_pem" | base64 | tr -d '\n')" "$WORK"
  env_set API_ENCRYPTION_PRIVATE_KEY_PASSWORD "$key_password" "$WORK"
fi

# --- resource sizing --------------------------------------------------------
# MySQL is the main performance lever on hosts with more than the minimum RAM.
# Scale its container memory limit and InnoDB buffer pool up with detected host
# RAM, never below the fixed floor this stack ships with (1250M / 512M) - that
# floor is what a host at the preflight minimum (~2.9 GB) still computes today,
# so this is additive only, never a regression for a minimal install.
echo
mysql_mem_default=1250
buf_pool_default=512
ram_kb=$(detect_ram_kb || true)
if [ -n "$ram_kb" ]; then
  ram_mb=$((ram_kb / 1024))
  # Fixed non-MySQL container budget (caddy 128 + nginx 256 + api 350 +
  # task-manager 350 + redis 512 = 1596), plus a flat 400 MB for the OS/Docker
  # daemon outside any container cgroup.
  avail_mb=$((ram_mb - 1596 - 400))
  if [ "$avail_mb" -gt "$mysql_mem_default" ]; then
    mysql_mem_default=$avail_mb
    [ "$mysql_mem_default" -le 4096 ] || mysql_mem_default=4096
    # Same buffer-pool-to-container-limit ratio as the fixed 512-in-1250 default.
    buf_pool_default=$((mysql_mem_default * 512 / 1250))
    buf_pool_default=$((buf_pool_default / 16 * 16))
    [ "$buf_pool_default" -ge 512 ] || buf_pool_default=512
  fi
fi
ask MYSQL_MEMORY_LIMIT_MB "MySQL container memory limit (MB)" "$mysql_mem_default"
ask MYSQL_BUFFER_POOL_MB "MySQL InnoDB buffer pool (MB)" "$buf_pool_default"

# --- review and write -----------------------------------------------------
echo
if [ -f "$ENV_FILE" ]; then
  if diff -q <(mask_secrets <"$ENV_FILE") <(mask_secrets <"$WORK") >/dev/null; then
    ok "No changes to $ENV_FILE"
    exit 0
  fi
  echo "Changes to $ENV_FILE (secret values hidden):"
  diff -u <(mask_secrets <"$ENV_FILE") <(mask_secrets <"$WORK") | tail -n +3 || true
else
  echo "Creating $ENV_FILE."
fi
if ! $ASSUME_YES; then
  read -r -p "Write it? [y/N] " confirm || true
  [ "${confirm:-}" = y ] || [ "${confirm:-}" = Y ] || die "not written"
fi
umask 077
cat "$WORK" >"$ENV_FILE"
chmod 600 "$ENV_FILE"
ok "Wrote $ENV_FILE"
storage_snippet_ensure
if $DEV_MODE; then
  echo "Next: pnpm dev:migrate && pnpm dev   (from the repository root)"
else
  echo "Next: ./scripts/deploy.sh"
fi
