#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu droplet. Expects app.tar.gz, jamrex.dump, uploads.tar.gz and .env.production in /root/deploy-bundle.
set -euo pipefail
B=/root/deploy-bundle
APP=/opt/jamrex

# 2 GB swap so `next build` fits on a small droplet
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh

ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable

mkdir -p "$APP" && tar -xzf "$B/app.tar.gz" -C "$APP"
cp "$B/.env.production" "$APP/.env" && chmod 600 "$APP/.env"
cd "$APP"

# database first, restore the local data into it
docker compose up -d db
until docker compose exec -T db pg_isready -U jamrex -d jamrex_miniyeh >/dev/null 2>&1; do sleep 2; done
docker compose exec -T db pg_restore -U jamrex -d jamrex_miniyeh --no-owner --no-privileges --clean --if-exists < "$B/jamrex.dump"

# photos into the shared uploads volume (owned by the "node" user, uid 1000, that the app runs as)
# use the image built on your PC when it was uploaded, otherwise build here
if [ -f "$B/jamrex-app.tar.gz" ]; then gunzip -c "$B/jamrex-app.tar.gz" | docker load; else docker compose build app; fi
docker compose run --rm --no-deps -u root -v "$B:/bundle:ro" --entrypoint sh app -c "tar -xzf /bundle/uploads.tar.gz -C /data/uploads && chown -R 1000:1000 /data/uploads"

docker compose up -d
# drop build cache and dangling layers so the small disk stays free
docker builder prune -af >/dev/null && docker image prune -f >/dev/null
docker compose ps
echo "Done. Site: https://jamrex-miniyeh.com"
