#!/bin/bash
set -e

for db in keycloak openfga; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE DATABASE $db;
EOSQL
  echo "Database '$db' created"
done
