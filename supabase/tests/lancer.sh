#!/usr/bin/env bash
# Crée une base PostgreSQL jetable, y applique les migrations et lance les tests d'accès.
set -euo pipefail
cd "$(dirname "$0")/../.."
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}
DIR=$(mktemp -d)
chown postgres "$DIR" 2>/dev/null || true
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
run "$PGBIN/initdb -D $DIR/data -A trust -U postgres" >/dev/null
run "$PGBIN/pg_ctl -D $DIR/data -o '-k $DIR -p 54329 -c listen_addresses=' -l $DIR/log start -w" >/dev/null
trap 'run "$PGBIN/pg_ctl -D $DIR/data stop -m fast" >/dev/null; rm -rf "$DIR"' EXIT
PSQL="psql -h $DIR -p 54329 -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
$PSQL -f supabase/tests/shim_supabase.sql
for f in supabase/migrations/*.sql; do $PSQL -f "$f"; done
$PSQL -o /dev/null -f supabase/tests/test_acces.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
