#!/bin/bash
set -euo pipefail

FGA_URL="${FGA_URL:-http://openfga:8080}"
STORE_NAME="poc-store"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "⏳ Waiting for OpenFGA..."
until curl -sf "$FGA_URL/healthz" > /dev/null; do sleep 2; done
echo "✅ OpenFGA ready"

# Create store (idempotent: check if it exists first)
EXISTING=$(curl -sf "$FGA_URL/stores" | jq -r ".stores[] | select(.name == \"$STORE_NAME\") | .id" 2>/dev/null || echo "")

if [ -n "$EXISTING" ]; then
  STORE_ID="$EXISTING"
  echo "ℹ️  Store '$STORE_NAME' already exists: $STORE_ID"
else
  STORE_ID=$(curl -sf -X POST "$FGA_URL/stores" \
    -H "Content-Type: application/json" \
    -d "{\"name\": \"$STORE_NAME\"}" | jq -r .id)
  echo "✅ Store created: $STORE_ID"
fi

# Create authorization model
MODEL_ID=$(curl -sf -X POST "$FGA_URL/stores/$STORE_ID/authorization-models" \
  -H "Content-Type: application/json" \
  -d @"$SCRIPT_DIR/model.json" | jq -r .authorization_model_id)

echo "✅ Authorization model created: $MODEL_ID"

# Write tuples (idempotent: ignore 4xx in case tuples already exist)
TUPLES=$(cat "$SCRIPT_DIR/tuples.json")
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$FGA_URL/stores/$STORE_ID/write" \
  -H "Content-Type: application/json" \
  -d "{\"writes\": {\"tuple_keys\": $TUPLES}}")

if [ "$HTTP_STATUS" = "200" ]; then
  echo "✅ Tuples written"
else
  echo "ℹ️  Tuples write returned HTTP $HTTP_STATUS (may already exist)"
fi
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Store ID : $STORE_ID"
echo "  Model ID : $MODEL_ID"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🎉 OpenFGA seed complete"
