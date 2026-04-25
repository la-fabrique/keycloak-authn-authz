# Design : POC IAM/FGA — Keycloak + OpenFGA + APISIX

**Date :** 2026-04-24  
**Statut :** Approuvé

---

## Objectif

Démontrer une stack IAM/FGA moderne combinant :
- **Keycloak** pour l'authentification (AuthN) via Authorization Code Flow + JWT
- **OpenFGA** pour l'autorisation fine-grained (FGA) avec un modèle **ReBAC** (Relationship-Based Access Control) inspiré de Google Zanzibar
- **APISIX Gateway** comme point central de contrôle : validation JWT + check FGA
- **API TypeScript** exposant des ressources `Document` derrière la gateway

Le tout est exécutable en local via **Docker Compose**.

---

## Structure du projet

```
keycloak-authn-authz/
├── docs/
│   └── superpowers/specs/
├── packages/
│   ├── keycloak/        # Realm export, seed scripts
│   ├── openfga/         # Authorization model, seed scripts
│   ├── apisix-gateway/  # Configuration routes, plugins
│   └── api/             # API TypeScript (Fastify)
├── compose.yml
└── package.json
```

---

## Architecture globale

```mermaid
graph TB
    Client["Client\n(.http files / REST Client VSCode)"]
    KC["Keycloak\n:8080 (public)\nAuthn + JWKS"]
    APISIX["APISIX Gateway\n:9080 (public)\nValidation JWT + Check FGA"]
    FGA["OpenFGA\n(interne)\nReBAC engine"]
    API["API TypeScript\n(interne)\nDocuments REST"]
    PG[("PostgreSQL\n(interne)\nKeycloak + OpenFGA")]

    Client -->|"1. Authorization Code Flow"| KC
    KC -->|"JWT"| Client
    Client -->|"2. GET /documents/:id\nBearer JWT"| APISIX
    APISIX -->|"3. Valide JWT (JWKS)"| KC
    APISIX -->|"4. Check ReBAC"| FGA
    FGA -->|"allowed / denied"| APISIX
    APISIX -->|"5. Proxy si allowed"| API
    API -->|"Document"| Client

    PG --- KC
    PG --- FGA
```

**Flux détaillé :**
1. Le client s'authentifie auprès de Keycloak (Authorization Code Flow) → obtient un JWT signé
2. Chaque requête API passe par APISIX avec `Authorization: Bearer <JWT>`
3. APISIX valide le JWT via le JWKS Keycloak (signature, audience, expiry)
4. APISIX interroge OpenFGA : "l'utilisateur X a-t-il le droit `reader`/`editor` sur `document:Y` ?"
5. Si `allowed` → proxy vers l'API TypeScript ; sinon 403

---

## Modèle ReBAC (OpenFGA)

### Entités du scénario

| Identifiant | Nom complet | Rôle |
|---|---|---|
| `user:jean` | Jean LeProprietaire | Propriétaire du document |
| `user:paul` | Paul LeMembreDuGroupe | Membre du Groupe |
| `user:yvette` | Yvette LEditrice | Membre du Groupe + éditrice directe |
| `group:groupe` | Groupe | Groupe de base |
| `group:grandgroupe` | GrandGroupe | Groupe parent contenant Groupe |

### Graphe de relations

```mermaid
graph TB
    Paul["user:paul\n(LeMembreDuGroupe)"]
    Yvette["user:yvette\n(LEditrice)"]
    Jean["user:jean\n(LeProprietaire)"]
    Groupe["group:groupe"]
    GrandGroupe["group:grandgroupe"]
    DocX["document:X"]

    Paul -->|"member"| Groupe
    Yvette -->|"member"| Groupe
    Groupe -->|"member (userset)"| GrandGroupe

    Jean -->|"owner"| DocX
    GrandGroupe -->|"reader"| DocX
    Yvette -->|"editor"| DocX

    GrandGroupe -.->|"hérite reader\n(paul & yvette via groupe)"| DocX
    Yvette -.->|"hérite reader\n(via editor)"| DocX
```

### Authorization model (DSL OpenFGA)

```
model
  schema 1.1

type user

type group
  relations
    define member: [user, group#member]

type document
  relations
    define owner: [user]
    define editor: [user, group#member] or owner
    define reader: [user, group#member] or editor
```

### Tuples seedés au démarrage

| Subject | Relation | Object |
|---|---|---|
| `user:paul` | `member` | `group:groupe` |
| `user:yvette` | `member` | `group:groupe` |
| `group:groupe#member` | `member` | `group:grandgroupe` |
| `user:jean` | `owner` | `document:X` |
| `group:grandgroupe#member` | `reader` | `document:X` |
| `user:yvette` | `editor` | `document:X` |

### Matrice de permissions résultante

| Utilisateur | `read` | `edit` | Raison |
|---|---|---|---|
| Jean | ✅ | ✅ | `owner` → hérite `editor` → hérite `reader` |
| Paul | ✅ | ❌ | `membre groupe → grandgroupe → reader` |
| Yvette | ✅ | ✅ | `editor` direct + `membre groupe → reader` |
| Autre | ❌ | ❌ | aucune relation |

### Extension documentée (hors implémentation)

Pour ajouter un partage : écrire un tuple via l'API OpenFGA.

```bash
curl -X POST http://localhost:8081/stores/{store_id}/write \
  -H "Content-Type: application/json" \
  -d '{
    "writes": {
      "tuple_keys": [
        { "user": "user:alice", "relation": "reader", "object": "document:X" }
      ]
    }
  }'
```

---

## API TypeScript

### Stack

- **Runtime :** Node.js + TypeScript
- **Framework :** Fastify
- **Données :** in-memory (Map) — suffisant pour le POC
- **Auth :** validation JWT via `jose` (JWKS Keycloak)

### Endpoints

```
GET  /documents        → liste tous les documents (pas de filtrage FGA ici — la gateway filtre par route)
GET  /documents/:id    → retourne un document
PUT  /documents/:id    → modifie un document
```

### Modèle Document

```typescript
interface Document {
  id: string        // ex: "X"
  titre: string
  contenu: string
  owner: string     // ex: "jean"
}
```

### Middleware JWT (défense en profondeur)

L'API valide elle-même le JWT même si APISIX l'a déjà fait :
- Vérification de la signature via JWKS Keycloak (`/.well-known/openid-configuration`)
- Vérification de l'audience et de l'expiry
- Extraction de `sub` et `preferred_username` depuis les claims
- Principe : **zero trust** — chaque service vérifie indépendamment, ne fait pas confiance au réseau

L'API n'effectue **aucun check OpenFGA** — c'est exclusivement le rôle de la gateway.

---

## APISIX Gateway

### Configuration par route

| Route | Méthode | Plugin JWT | Check OpenFGA | Permission requise |
|---|---|---|---|---|
| `/documents/:id` | `GET` | ✅ | ✅ | `reader` |
| `/documents/:id` | `PUT` | ✅ | ✅ | `editor` |
| `/documents` | `GET` | ✅ | ❌ | authentifié seulement |

### Intégration OpenFGA — Point de recherche critique ⚠️

**Statut :** À investiguer en début d'implémentation.

Deux options candidates :

**Option A — Plugin Lua (`serverless-pre-function`)** *(recommandée pour démarrer)*
- Code Lua inline appelant l'API REST OpenFGA
- Zéro service supplémentaire
- Inconvénient : Lua non typé, difficile à tester unitairement

**Option B — Sidecar `forward-auth`** *(voie naturelle vers la production)*
- Petit service TypeScript dédié reçoit la requête APISIX
- Extrait JWT, interroge OpenFGA, retourne 200/403
- Plus maintenable, mais ajoute un conteneur

La décision sera prise après un spike d'investigation au début de l'implémentation.

---

## Infrastructure Docker Compose

### Topology réseau

```mermaid
graph TB
    subgraph "docker network: iam-poc"
        APISIX["apisix\n:9080 ← public"]
        KC["keycloak\n:8080 ← public"]
        FGA["openfga\n(interne)"]
        API["api\n(interne)"]
        PG[("postgres\n(interne)")]
        FGAmigrate["openfga-migrate\n(job one-shot)"]
        FGAseed["openfga-seed\n(job one-shot)"]
        KCseed["keycloak-seed\n(job one-shot)"]
    end

    Host["Host / Client"] -->|":9080"| APISIX
    Host -->|":8080"| KC
    APISIX --> FGA
    APISIX --> API
    APISIX --> KC
    FGA --> PG
    KC --> PG
    FGAmigrate --> PG
    FGAseed --> FGA
    KCseed --> KC
```

### Services

| Service | Image | Rôle | Port public |
|---|---|---|---|
| `postgres` | `postgres:16` | DB partagée Keycloak + OpenFGA | — |
| `keycloak` | `quay.io/keycloak/keycloak:24` | Authn, JWKS, gestion realm | 8080 |
| `keycloak-seed` | script one-shot | Crée realm, users (jean/paul/yvette), client OIDC | — |
| `openfga` | `openfga/openfga:latest` | ReBAC engine | — |
| `openfga-migrate` | `openfga/openfga:latest` | Migration schéma DB (job unique) | — |
| `openfga-seed` | script one-shot | Charge authorization model + tuples | — |
| `apisix` | `apache/apisix:latest` | Gateway : JWT check + FGA check + proxy | 9080 |
| `api` | build local (`packages/api`) | API TypeScript Documents | — |

### Stratégie de démarrage

Les services one-shot (`*-seed`, `*-migrate`) utilisent `depends_on` avec `condition: service_healthy` pour garantir l'ordre :

```
postgres healthy
  → keycloak healthy + openfga-migrate completed
    → keycloak-seed + openfga healthy
      → openfga-seed
        → apisix (attend que tout soit prêt)
```

---

## Fichiers de test (.http)

Deux fichiers dans `packages/api/http/` pour REST Client VSCode :

**`auth.http`** — Authentification
- Authorization Code Flow : instructions pour obtenir le code via browser
- Exchange code → token JWT
- Stockage du token pour les requêtes suivantes

**`documents.http`** — Test des scénarios
- GET `document:X` en tant que jean → ✅ 200
- GET `document:X` en tant que paul → ✅ 200
- PUT `document:X` en tant que paul → ❌ 403
- PUT `document:X` en tant que yvette → ✅ 200
- GET `document:Y` (inexistant dans FGA) en tant que paul → ❌ 403

---

## Ce qui est hors scope

- Interface utilisateur (front-end)
- Persistance des documents (base de données dédiée à l'API)
- Endpoint de partage dynamique (les tuples sont seedés uniquement)
- Refresh token automatique
- Déploiement production (TLS, secrets management, scaling)
