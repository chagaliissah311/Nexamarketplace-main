#!/bin/sh
set -eu

# Generate pgbouncer.ini from environment variables to avoid committing secrets
PG_HOST=${PGBOUNCER_DB_HOST:-localhost}
PG_PORT=${PGBOUNCER_DB_PORT:-5432}
PG_NAME=${PGBOUNCER_DB_NAME:-neondb}
PG_USER=${PGBOUNCER_DB_USER:-neondb_owner}
PG_PASSWORD=${PGBOUNCER_DB_PASSWORD:-}
LISTEN_PORT=${PGBOUNCER_LISTEN_PORT:-6432}
MAX_CLIENT_CONN=${PGBOUNCER_MAX_CLIENT_CONN:-500}
DEFAULT_POOL_SIZE=${PGBOUNCER_DEFAULT_POOL_SIZE:-20}
RESERVE_POOL_SIZE=${PGBOUNCER_RESERVE_POOL_SIZE:-5}
RESERVE_POOL_TIMEOUT=${PGBOUNCER_RESERVE_POOL_TIMEOUT:-5}

cat > /etc/pgbouncer/pgbouncer.ini <<EOF
[databases]
${PG_NAME} = host=${PG_HOST} port=${PG_PORT} dbname=${PG_NAME} user=${PG_USER} password=${PG_PASSWORD}

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = ${LISTEN_PORT}
auth_type = md5
auth_file = /etc/pgbouncer/userlist.txt
server_tls_sslmode = require
pool_mode = transaction
max_client_conn = ${MAX_CLIENT_CONN}
default_pool_size = ${DEFAULT_POOL_SIZE}
reserve_pool_size = ${RESERVE_POOL_SIZE}
reserve_pool_timeout = ${RESERVE_POOL_TIMEOUT}
EOF

if [ -n "${PGBOUNCER_USERLIST:-}" ]; then
  echo "$PGBOUNCER_USERLIST" > /etc/pgbouncer/userlist.txt
fi

exec pgbouncer -d /etc/pgbouncer/pgbouncer.ini
#!/bin/sh
export PGOPTIONS="endpoint=ep-fancy-poetry-aqza1m1l"
exec pgbouncer "$@"
