#!/bin/sh
# Create the agentgateway databases on FIRST BOOT only (see 01-portal-db.sh
# for why the guard is a catalog lookup). `make db-init` is the idempotent
# path on an existing cluster.
#
# Two databases, deliberately separate: `agentgateway` holds hybrid-storage
# config resources (keys, budgets); `agentgateway_logs` holds request_logs.
# A log-retention sweep must never be able to take key state with it.

set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
SELECT 'CREATE DATABASE agentgateway'
 WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'agentgateway')\gexec
SELECT 'CREATE DATABASE agentgateway_logs'
 WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'agentgateway_logs')\gexec
SQL

echo "agentgateway databases ready"
