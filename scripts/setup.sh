#!/usr/bin/env bash
# Penyiapan awal di mesin baru. Jalankan dari root repo: bash scripts/setup.sh
set -euo pipefail

need() { command -v "$1" >/dev/null 2>&1 || { echo "Perlu $1 terpasang: $2"; exit 1; }; }

need node "pasang Node.js 22 (nvm install 22)"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] || { echo "Node $NODE_MAJOR terdeteksi, butuh 22 atau lebih baru (nvm use)"; exit 1; }

corepack enable
pnpm install

[ -f .env ] || { cp .env.example .env; echo "Dibuat .env dari .env.example. Isi TURSO_DATABASE_URL dan TURSO_AUTH_TOKEN."; }

echo
echo "Langkah berikutnya:"
echo "  1. Isi .env"
echo "  2. pnpm db:snapshot <nama-db-turso>   (butuh turso CLI dan sqlite3)"
echo "  3. pnpm db:pull && pnpm db:generate"
echo "  4. pnpm dev"
