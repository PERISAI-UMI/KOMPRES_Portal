#!/usr/bin/env bash
# Membuat salinan SQLite lokal dari database Turso, dipakai HANYA untuk `prisma db pull`.
# Prasyarat: turso CLI (sudah login) dan sqlite3 terpasang.
set -euo pipefail

DB_NAME="${1:?Pemakaian: pnpm db:snapshot <nama-database-turso>}"
OUT_DIR="packages/db/.local"
mkdir -p "$OUT_DIR"
rm -f "$OUT_DIR/snapshot.db"

echo "Mengunduh dump dari Turso: $DB_NAME"
turso db shell "$DB_NAME" .dump | sqlite3 "$OUT_DIR/snapshot.db"
echo "Selesai: $OUT_DIR/snapshot.db"
echo "Lanjut: pnpm db:pull && pnpm db:generate"
