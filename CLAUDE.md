# keycloak-authn-authz — POC IAM/FGA

## Stack

| Service | Image | Port exposé | Rôle |
|---------|-------|-------------|------|
| Keycloak | `quay.io/keycloak/keycloak:24.0` | **8080** | IAM / OIDC |
| OpenFGA | `openfga/openfga:latest` | **8082** | Fine-grained authz API |
| PostgreSQL | `postgres:16-alpine` | *(interne)* | Données Keycloak + OpenFGA |
| APISIX | `apache/apisix:3.9.0-debian` | **9080** | Gateway |
| API TypeScript | build local | *(interne)* | Backend métier |

## Démarrage

```bash
npm run docker:up   # = docker compose up --build
```

Keycloak met ~30–40 s à démarrer (healthcheck sur `/health/ready`). Les services `keycloak-seed` et `openfga-seed` s'exécutent automatiquement après et peuplent les realms/stores.

## Keycloak — console admin

**URL** : `http://localhost:8080/admin/master/console/`  
**Login** : `admin` / `admin`  
**Realm applicatif** : `poc`

> En automatisation browser (Claude in Chrome) : utiliser `form_input` pour remplir username/password, puis `computer left_click ref_4` pour soumettre. Ne pas utiliser `javascript_tool` ni `computer type` sur cet onglet (erreur extension Chrome).

### URLs utiles

| Endpoint | URL |
|----------|-----|
| OIDC discovery (realm poc) | `http://localhost:8080/realms/poc/.well-known/openid-configuration` |
| JWKS | `http://localhost:8080/realms/poc/protocol/openid-connect/certs` |
| Token | `http://localhost:8080/realms/poc/protocol/openid-connect/token` |
| Health Keycloak | `http://localhost:8080/health/ready` |
| OpenFGA API | `http://localhost:8082` |
| OpenFGA health | `http://localhost:8082/healthz` |
| OpenFGA stores | `http://localhost:8082/stores` |
| APISIX gateway | `http://localhost:9080` |

## OpenFGA — store poc-store

Le seed crée automatiquement un store `poc-store` avec le modèle et les tuples du POC.

```bash
# Vérifier le store
curl -s http://localhost:8082/stores | jq .

# Récupérer le store ID
STORE_ID=$(curl -sf http://localhost:8082/stores | jq -r '.stores[0].id')

# Tester une vérification d'accès
curl -s -X POST "http://localhost:8082/stores/$STORE_ID/check" \
  -H "Content-Type: application/json" \
  -d '{"tuple_key": {"user": "user:paul", "relation": "reader", "object": "document:X"}}'
```

## Credentials dev (ne pas utiliser en prod)

| Service | User | Password |
|---------|------|----------|
| Keycloak admin | `admin` | `admin` |
| PostgreSQL | `postgres` | `postgres` |

## Vérifier l'état des services

```bash
docker compose ps
docker compose logs keycloak --tail 20
docker compose logs openfga --tail 10
```
