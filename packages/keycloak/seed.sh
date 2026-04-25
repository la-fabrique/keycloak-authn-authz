#!/bin/bash
set -euo pipefail

KC_URL="${KC_URL:-http://keycloak:8080}"
ADMIN_USER="${KC_ADMIN:-admin}"
ADMIN_PASS="${KC_ADMIN_PASSWORD:-admin}"
REALM="poc"
CLIENT_ID="poc-client"

echo "⏳ Waiting for Keycloak..."
until curl -sf "$KC_URL/realms/master" > /dev/null; do sleep 2; done
echo "✅ Keycloak ready"

# Get admin token
TOKEN=$(curl -sf -X POST "$KC_URL/realms/master/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=password&client_id=admin-cli&username=$ADMIN_USER&password=$ADMIN_PASS" \
  | jq -r .access_token)

AUTH="Authorization: Bearer $TOKEN"

# Create realm (idempotent: ignore 409)
curl -sf -X POST "$KC_URL/admin/realms" \
  -H "$AUTH" \
  -H "Content-Type: application/json" \
  -d "{\"realm\": \"$REALM\", \"enabled\": true}" \
  || true

echo "✅ Realm '$REALM' created"

# Create public OIDC client
curl -sf -X POST "$KC_URL/admin/realms/$REALM/clients" \
  -H "$AUTH" \
  -H "Content-Type: application/json" \
  -d "{
    \"clientId\": \"$CLIENT_ID\",
    \"publicClient\": false,
    \"secret\": \"poc-secret\",
    \"redirectUris\": [\"*\"],
    \"webOrigins\": [\"*\"],
    \"standardFlowEnabled\": true,
    \"directAccessGrantsEnabled\": true,
    \"enabled\": true
  }" || true

echo "✅ Client '$CLIENT_ID' created"

# Create users: jean, paul, yvette
# firstName/lastName/email required by default realm user profile (roles: [user])
declare -A FIRST_NAMES=( ["jean"]="Jean" ["paul"]="Paul" ["yvette"]="Yvette" )
declare -A LAST_NAMES=( ["jean"]="Dupont" ["paul"]="Martin" ["yvette"]="Bernard" )

for username in jean paul yvette; do
  curl -sf -X POST "$KC_URL/admin/realms/$REALM/users" \
    -H "$AUTH" \
    -H "Content-Type: application/json" \
    -d "{
      \"username\": \"$username\",
      \"email\": \"${username}@poc.local\",
      \"emailVerified\": true,
      \"firstName\": \"${FIRST_NAMES[$username]}\",
      \"lastName\": \"${LAST_NAMES[$username]}\",
      \"enabled\": true,
      \"requiredActions\": [],
      \"credentials\": [{
        \"type\": \"password\",
        \"value\": \"password\",
        \"temporary\": false
      }]
    }" || true
  echo "✅ User '$username' created"
done

echo "🎉 Keycloak seed complete"
