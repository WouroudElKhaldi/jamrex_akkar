#!/usr/bin/env bash
set -euo pipefail
cd /opt/jamrex
tar -xzf /root/app.tar.gz
docker compose build app
docker compose up -d
docker builder prune -af >/dev/null && docker image prune -f >/dev/null
docker compose ps
echo "UPDATE DONE"
