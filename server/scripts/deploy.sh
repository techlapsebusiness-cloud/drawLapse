#!/usr/bin/env bash
# Pull main on the VPS, reinstall the API, rebuild the admin UI, drop caches.
# GitHub Actions calls this over SSH. Safe to run by hand from the VPS too.
set -euo pipefail

APP_ROOT=/var/www/drawlapse
export PATH="/usr/local/bin:/usr/bin:${PATH}"
export GIT_SSH_COMMAND="ssh -i ${HOME}/.ssh/github_drawlapse -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"

if [[ "${DEPLOY_REEXEC:-}" != 1 ]]; then
  cd "${APP_ROOT}"
  git fetch origin main
  git reset --hard origin/main
  export DEPLOY_REEXEC=1
  exec bash "${APP_ROOT}/server/scripts/deploy.sh"
fi

cd "${APP_ROOT}/server"
rm -rf node_modules
npm ci --omit=dev
npm cache clean --force

if pm2 describe drawlapse-api >/dev/null 2>&1; then
  pm2 reload ecosystem.config.cjs --update-env
else
  pm2 start ecosystem.config.cjs
  pm2 save
fi

cd "${APP_ROOT}/admin"
rm -rf node_modules dist
npm ci
npm run build
mkdir -p /var/www/drawlapse-admin
rsync -a --delete dist/ /var/www/drawlapse-admin/

if [[ -d /var/cache/nginx ]] && sudo -n true 2>/dev/null; then
  sudo -n find /var/cache/nginx -type f -delete
  sudo -n systemctl reload nginx
fi

curl -fsS http://127.0.0.1:8787/health
echo
