# IAM/FGA POC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a runnable Docker Compose POC demonstrating Keycloak (AuthN) + OpenFGA (ReBAC) + APISIX Gateway, with a TypeScript/Fastify API exposing Documents secured by relationship-based permissions.

**Architecture:** The client authenticates via Keycloak Authorization Code Flow and receives a JWT. Every API request passes through APISIX, which validates the JWT via JWKS and checks OpenFGA for fine-grained permissions before proxying to the API. The API validates the JWT itself (defense in depth) but performs no FGA checks.

**Tech Stack:** Node.js 20, TypeScript (ESM), Fastify 4, jose 5, vitest, Docker Compose, Keycloak 24, OpenFGA latest, APISIX 3.9

---

## File Map

```
keycloak-authn-authz/
├── packages/
│   ├── api/
│   │   ├── src/
│   │   │   ├── types.ts                   # Document + JwtPayload interfaces
│   │   │   ├── data/documents.ts          # In-memory document store
│   │   │   ├── middleware/auth.ts         # JWT verification via JWKS
│   │   │   ├── routes/documents.ts        # GET /documents, GET/PUT /documents/:id
│   │   │   └── index.ts                   # Fastify app factory + server start
│   │   ├── src/__tests__/
│   │   │   ├── auth.test.ts               # Auth middleware unit tests
│   │   │   └── documents.test.ts          # Route integration tests
│   │   ├── http/
│   │   │   ├── auth.http                  # Keycloak token flow
│   │   │   └── documents.http             # Document scenario tests
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vitest.config.ts
│   │   └── Dockerfile
│   ├── keycloak/
│   │   └── seed.sh                        # Creates realm, client, users via Admin API
│   ├── openfga/
│   │   ├── model.json                     # Authorization model (OpenFGA API format)
│   │   ├── tuples.json                    # Seed tuples
│   │   └── seed.sh                        # Creates store, model, writes tuples
│   └── apisix-gateway/
│       └── conf/
│           ├── config.yaml                # APISIX main config (standalone mode)
│           └── apisix.yaml                # Declarative routes + plugins
└── compose.yml
```

---

## Task 1: Monorepo scaffold

**Files:**
- Modify: `package.json`
- Create: `.gitignore`
- Create: `packages/api/`, `packages/keycloak/`, `packages/openfga/`, `packages/apisix-gateway/` (directories)

- [ ] **Step 1: Update root package.json with workspaces**

Replace the content of `package.json` with:

```json
{
  "name": "keycloak-authn-authz",
  "version": "1.0.0",
  "description": "POC IAM/FGA with Keycloak, OpenFGA and APISIX Gateway",
  "license": "ISC",
  "author": "Deka",
  "private": true,
  "workspaces": ["packages/*"],
  "scripts": {
    "test": "npm run test --workspaces --if-present"
  }
}
```

- [ ] **Step 2: Create .gitignore**

```
node_modules/
dist/
*.env.local
.DS_Store
```

- [ ] **Step 3: Create package directories**

```bash
mkdir -p packages/api/src/__tests__ packages/api/http
mkdir -p packages/keycloak
mkdir -p packages/openfga
mkdir -p packages/apisix-gateway/conf
```

- [ ] **Step 4: Commit**

```bash
git init
git add package.json .gitignore packages/
git commit -m "chore: initialize monorepo scaffold"
```

---

## Task 2: API — Package config

**Files:**
- Create: `packages/api/package.json`
- Create: `packages/api/tsconfig.json`
- Create: `packages/api/vitest.config.ts`

- [ ] **Step 1: Create packages/api/package.json**

```json
{
  "name": "@iam-poc/api",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "build": "tsc",
    "dev": "tsx watch src/index.ts",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "fastify": "^4.26.0",
    "jose": "^5.2.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "tsx": "^4.7.0",
    "typescript": "^5.3.0",
    "vitest": "^1.3.0"
  }
}
```

- [ ] **Step 2: Create packages/api/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: Create packages/api/vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
  },
})
```

- [ ] **Step 4: Install dependencies**

```bash
cd packages/api && npm install
```

Expected: `node_modules/` created, `package-lock.json` generated.

- [ ] **Step 5: Commit**

```bash
git add packages/api/package.json packages/api/tsconfig.json packages/api/vitest.config.ts packages/api/package-lock.json
git commit -m "chore(api): add package config"
```

---

## Task 3: API — Types and in-memory data store

**Files:**
- Create: `packages/api/src/types.ts`
- Create: `packages/api/src/data/documents.ts`

- [ ] **Step 1: Create packages/api/src/types.ts**

```typescript
export interface Document {
  id: string
  titre: string
  contenu: string
  owner: string
}

export interface AuthUser {
  sub: string
  preferred_username: string
}
```

- [ ] **Step 2: Create packages/api/src/data/documents.ts**

```typescript
import type { Document } from '../types.js'

export const documentStore = new Map<string, Document>([
  [
    'X',
    {
      id: 'X',
      titre: 'Rapport Annuel',
      contenu: 'Contenu confidentiel du rapport annuel 2026.',
      owner: 'jean',
    },
  ],
  [
    'Y',
    {
      id: 'Y',
      titre: 'Note Interne',
      contenu: "Note interne de l'équipe.",
      owner: 'jean',
    },
  ],
])
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd packages/api && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add packages/api/src/
git commit -m "feat(api): add Document types and in-memory store"
```

---

## Task 4: API — Auth middleware (TDD)

**Files:**
- Create: `packages/api/src/middleware/auth.ts`
- Create: `packages/api/src/__tests__/auth.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `packages/api/src/__tests__/auth.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'

vi.mock('jose', () => ({
  createRemoteJWKSet: vi.fn(() => Symbol('jwks')),
  jwtVerify: vi.fn(),
}))

import * as jose from 'jose'
import { verifyJwt } from '../middleware/auth.js'

function buildTestApp() {
  const app = Fastify()
  app.decorateRequest('user', null)
  app.get('/test', { preHandler: verifyJwt }, async (req) => ({ user: req.user }))
  return app
}

describe('verifyJwt middleware', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 401 when Authorization header is missing', async () => {
    const app = buildTestApp()
    const res = await app.inject({ method: 'GET', url: '/test' })
    expect(res.statusCode).toBe(401)
    expect(res.json()).toEqual({ error: 'Missing Bearer token' })
  })

  it('returns 401 when token is invalid', async () => {
    vi.mocked(jose.jwtVerify).mockRejectedValueOnce(new Error('bad token'))
    const app = buildTestApp()
    const res = await app.inject({
      method: 'GET',
      url: '/test',
      headers: { authorization: 'Bearer bad.token.here' },
    })
    expect(res.statusCode).toBe(401)
    expect(res.json()).toEqual({ error: 'Invalid token' })
  })

  it('sets request.user from valid token claims', async () => {
    vi.mocked(jose.jwtVerify).mockResolvedValueOnce({
      payload: { sub: 'uuid-jean', preferred_username: 'jean' },
    } as any)
    const app = buildTestApp()
    const res = await app.inject({
      method: 'GET',
      url: '/test',
      headers: { authorization: 'Bearer valid.token.here' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ user: { sub: 'uuid-jean', preferred_username: 'jean' } })
  })
})
```

- [ ] **Step 2: Run tests — verify they fail**

```bash
cd packages/api && npm test
```

Expected: FAIL — `Cannot find module '../middleware/auth.js'`

- [ ] **Step 3: Implement packages/api/src/middleware/auth.ts**

```typescript
import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { FastifyRequest, FastifyReply } from 'fastify'
import type { AuthUser } from '../types.js'

const JWKS_URI =
  process.env.JWKS_URI ||
  'http://keycloak:8080/realms/poc/protocol/openid-connect/certs'
const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'poc-client'

const jwks = createRemoteJWKSet(new URL(JWKS_URI))

export async function verifyJwt(
  request: FastifyRequest & { user: AuthUser },
  reply: FastifyReply,
): Promise<void> {
  const authHeader = request.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    await reply.code(401).send({ error: 'Missing Bearer token' })
    return
  }

  const token = authHeader.slice(7)
  try {
    const { payload } = await jwtVerify(token, jwks, { audience: JWT_AUDIENCE })
    request.user = {
      sub: payload.sub as string,
      preferred_username: payload['preferred_username'] as string,
    }
  } catch {
    await reply.code(401).send({ error: 'Invalid token' })
  }
}
```

- [ ] **Step 4: Run tests — verify they pass**

```bash
cd packages/api && npm test
```

Expected: 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/middleware/ packages/api/src/__tests__/auth.test.ts
git commit -m "feat(api): add JWT auth middleware with JWKS validation"
```

---

## Task 5: API — Document routes (TDD)

**Files:**
- Create: `packages/api/src/routes/documents.ts`
- Create: `packages/api/src/__tests__/documents.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `packages/api/src/__tests__/documents.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { documentRoutes } from '../routes/documents.js'
import { documentStore } from '../data/documents.js'
import type { AuthUser } from '../types.js'

function buildTestApp(user: AuthUser = { sub: 'uuid-jean', preferred_username: 'jean' }): FastifyInstance {
  const app = Fastify()
  app.decorateRequest('user', null)
  app.addHook('preHandler', async (req) => {
    (req as any).user = user
  })
  app.register(documentRoutes)
  return app
}

beforeEach(() => {
  documentStore.set('X', {
    id: 'X',
    titre: 'Rapport Annuel',
    contenu: 'Contenu confidentiel du rapport annuel 2026.',
    owner: 'jean',
  })
  documentStore.set('Y', {
    id: 'Y',
    titre: 'Note Interne',
    contenu: "Note interne de l'équipe.",
    owner: 'jean',
  })
})

describe('GET /documents', () => {
  it('returns the list of all documents', async () => {
    const app = buildTestApp()
    const res = await app.inject({ method: 'GET', url: '/documents' })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body).toHaveLength(2)
    expect(body[0]).toMatchObject({ id: 'X', titre: 'Rapport Annuel' })
  })
})

describe('GET /documents/:id', () => {
  it('returns a document by id', async () => {
    const app = buildTestApp()
    const res = await app.inject({ method: 'GET', url: '/documents/X' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ id: 'X', owner: 'jean' })
  })

  it('returns 404 for unknown document', async () => {
    const app = buildTestApp()
    const res = await app.inject({ method: 'GET', url: '/documents/Z' })
    expect(res.statusCode).toBe(404)
  })
})

describe('PUT /documents/:id', () => {
  it('updates a document and returns the updated version', async () => {
    const app = buildTestApp()
    const res = await app.inject({
      method: 'PUT',
      url: '/documents/X',
      payload: { titre: 'Nouveau Titre', contenu: 'Nouveau contenu.' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ id: 'X', titre: 'Nouveau Titre', contenu: 'Nouveau contenu.' })
    expect(documentStore.get('X')?.titre).toBe('Nouveau Titre')
  })

  it('returns 404 when updating unknown document', async () => {
    const app = buildTestApp()
    const res = await app.inject({
      method: 'PUT',
      url: '/documents/Z',
      payload: { titre: 'X' },
    })
    expect(res.statusCode).toBe(404)
  })
})
```

- [ ] **Step 2: Run tests — verify they fail**

```bash
cd packages/api && npm test
```

Expected: FAIL — `Cannot find module '../routes/documents.js'`

- [ ] **Step 3: Implement packages/api/src/routes/documents.ts**

```typescript
import type { FastifyInstance } from 'fastify'
import { documentStore } from '../data/documents.js'
import { verifyJwt } from '../middleware/auth.js'

interface DocumentParams {
  id: string
}

interface UpdateDocumentBody {
  titre?: string
  contenu?: string
}

export async function documentRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/documents', { preHandler: verifyJwt }, async () => {
    return Array.from(documentStore.values())
  })

  fastify.get<{ Params: DocumentParams }>(
    '/documents/:id',
    { preHandler: verifyJwt },
    async (request, reply) => {
      const doc = documentStore.get(request.params.id)
      if (!doc) return reply.code(404).send({ error: 'Document not found' })
      return doc
    },
  )

  fastify.put<{ Params: DocumentParams; Body: UpdateDocumentBody }>(
    '/documents/:id',
    { preHandler: verifyJwt },
    async (request, reply) => {
      const doc = documentStore.get(request.params.id)
      if (!doc) return reply.code(404).send({ error: 'Document not found' })
      const updated = { ...doc, ...request.body }
      documentStore.set(request.params.id, updated)
      return updated
    },
  )
}
```

- [ ] **Step 4: Run all tests — verify they pass**

```bash
cd packages/api && npm test
```

Expected: 7 tests PASS (3 auth + 4 routes).

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/routes/ packages/api/src/__tests__/documents.test.ts
git commit -m "feat(api): add document CRUD routes with auth middleware"
```

---

## Task 6: API — Entry point + Dockerfile

**Files:**
- Create: `packages/api/src/index.ts`
- Create: `packages/api/Dockerfile`

- [ ] **Step 1: Create packages/api/src/index.ts**

```typescript
import Fastify from 'fastify'
import { documentRoutes } from './routes/documents.js'
import type { AuthUser } from './types.js'

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser
  }
}

export function buildApp() {
  const fastify = Fastify({ logger: true })
  fastify.decorateRequest('user', null)
  fastify.register(documentRoutes)
  return fastify
}

const app = buildApp()
app.listen({ port: 3000, host: '0.0.0.0' }, (err) => {
  if (err) {
    app.log.error(err)
    process.exit(1)
  }
})
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd packages/api && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Create packages/api/Dockerfile**

> Note: npm workspaces hoist `node_modules` and `package-lock.json` to the monorepo root.
> The Docker build context must be the **monorepo root** (set in compose.yml: `context: .`).

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
# Copy root workspace manifests (lockfile lives here)
COPY package.json package-lock.json ./
# Copy workspace package manifest
COPY packages/api/package.json ./packages/api/
RUN npm ci --workspace=packages/api
COPY packages/api/tsconfig.json ./packages/api/
COPY packages/api/src/ ./packages/api/src/
WORKDIR /app/packages/api
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/api/package.json ./packages/api/
RUN npm ci --workspace=packages/api --omit=dev
COPY --from=builder /app/packages/api/dist ./packages/api/dist
WORKDIR /app/packages/api
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

- [ ] **Step 4: Verify build works locally**

```bash
cd packages/api && npm run build
```

Expected: `dist/` created with compiled JS files.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/index.ts packages/api/Dockerfile packages/api/dist/
git commit -m "feat(api): add Fastify entry point and Dockerfile"
```

---

## Task 7: Keycloak realm seed

**Files:**
- Create: `packages/keycloak/seed.sh`

This script uses the Keycloak Admin REST API to create the realm, OIDC client, and users. It runs as a one-shot Docker service after Keycloak is healthy.

- [ ] **Step 1: Create packages/keycloak/seed.sh**

```bash
#!/bin/bash
set -euo pipefail

KC_URL="${KC_URL:-http://keycloak:8080}"
ADMIN_USER="${KC_ADMIN:-admin}"
ADMIN_PASS="${KC_ADMIN_PASSWORD:-admin}"
REALM="poc"
CLIENT_ID="poc-client"

echo "⏳ Waiting for Keycloak..."
until curl -sf "$KC_URL/health/ready" > /dev/null; do sleep 2; done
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
    \"publicClient\": true,
    \"redirectUris\": [\"*\"],
    \"webOrigins\": [\"*\"],
    \"standardFlowEnabled\": true,
    \"directAccessGrantsEnabled\": true,
    \"enabled\": true
  }" || true

echo "✅ Client '$CLIENT_ID' created"

# Create users: jean, paul, yvette
for username in jean paul yvette; do
  curl -sf -X POST "$KC_URL/admin/realms/$REALM/users" \
    -H "$AUTH" \
    -H "Content-Type: application/json" \
    -d "{
      \"username\": \"$username\",
      \"enabled\": true,
      \"credentials\": [{
        \"type\": \"password\",
        \"value\": \"password\",
        \"temporary\": false
      }]
    }" || true
  echo "✅ User '$username' created"
done

echo "🎉 Keycloak seed complete"
```

- [ ] **Step 2: Make it executable**

```bash
chmod +x packages/keycloak/seed.sh
```

- [ ] **Step 3: Commit**

```bash
git add packages/keycloak/seed.sh
git commit -m "feat(keycloak): add realm and user seed script"
```

---

## Task 8: OpenFGA model + seed

**Files:**
- Create: `packages/openfga/model.json`
- Create: `packages/openfga/tuples.json`
- Create: `packages/openfga/seed.sh`

- [ ] **Step 1: Create packages/openfga/model.json**

This is the authorization model in OpenFGA API format (JSON), corresponding to the DSL defined in the spec.

```json
{
  "schema_version": "1.1",
  "type_definitions": [
    {
      "type": "user"
    },
    {
      "type": "group",
      "relations": {
        "member": {
          "union": {
            "child": [
              { "this": {} },
              {
                "tupleToUserset": {
                  "tupleset": { "relation": "member" },
                  "computedUserset": { "relation": "member" }
                }
              }
            ]
          }
        }
      },
      "metadata": {
        "relations": {
          "member": {
            "directly_related_user_types": [
              { "type": "user" },
              { "type": "group", "relation": "member" }
            ]
          }
        }
      }
    },
    {
      "type": "document",
      "relations": {
        "owner": { "this": {} },
        "editor": {
          "union": {
            "child": [
              { "this": {} },
              { "computedUserset": { "relation": "owner" } }
            ]
          }
        },
        "reader": {
          "union": {
            "child": [
              { "this": {} },
              { "computedUserset": { "relation": "editor" } }
            ]
          }
        }
      },
      "metadata": {
        "relations": {
          "owner": {
            "directly_related_user_types": [{ "type": "user" }]
          },
          "editor": {
            "directly_related_user_types": [
              { "type": "user" },
              { "type": "group", "relation": "member" }
            ]
          },
          "reader": {
            "directly_related_user_types": [
              { "type": "user" },
              { "type": "group", "relation": "member" }
            ]
          }
        }
      }
    }
  ]
}
```

- [ ] **Step 2: Create packages/openfga/tuples.json**

```json
[
  { "user": "user:paul",                  "relation": "member", "object": "group:groupe"      },
  { "user": "user:yvette",               "relation": "member", "object": "group:groupe"      },
  { "user": "group:groupe#member",        "relation": "member", "object": "group:grandgroupe" },
  { "user": "user:jean",                  "relation": "owner",  "object": "document:X"        },
  { "user": "group:grandgroupe#member",   "relation": "reader", "object": "document:X"        },
  { "user": "user:yvette",               "relation": "editor", "object": "document:X"        }
]
```

- [ ] **Step 3: Create packages/openfga/seed.sh**

```bash
#!/bin/bash
set -euo pipefail

FGA_URL="${FGA_URL:-http://openfga:8081}"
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

# Write tuples
TUPLES=$(cat "$SCRIPT_DIR/tuples.json")
curl -sf -X POST "$FGA_URL/stores/$STORE_ID/write" \
  -H "Content-Type: application/json" \
  -d "{\"writes\": {\"tuple_keys\": $TUPLES}}"

echo "✅ Tuples written"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Store ID : $STORE_ID"
echo "  Model ID : $MODEL_ID"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🎉 OpenFGA seed complete"
```

- [ ] **Step 4: Make it executable**

```bash
chmod +x packages/openfga/seed.sh
```

- [ ] **Step 5: Commit**

```bash
git add packages/openfga/
git commit -m "feat(openfga): add authorization model, tuples, and seed script"
```

---

## Task 9: APISIX Gateway configuration

**Files:**
- Create: `packages/apisix-gateway/conf/config.yaml`
- Create: `packages/apisix-gateway/conf/apisix.yaml`

> ⚠️ **Research spike required** — The mechanism for APISIX to call OpenFGA has two candidate approaches (Lua plugin vs forward-auth sidecar). This task implements the Lua approach. If Lua proves insufficient during integration testing (see Task 12), pivot to the forward-auth sidecar by adding a `packages/apisix-gateway/auth-sidecar/` TypeScript service.

The Lua script:
1. Reads the Bearer token already validated by `openid-connect`
2. Decodes the JWT payload (safe — already verified)
3. Extracts `preferred_username`
4. Queries OpenFGA dynamically (looks up the store by name)
5. Returns 403 if not `allowed`

- [ ] **Step 1: Create packages/apisix-gateway/conf/config.yaml**

```yaml
apisix:
  node_listen:
    - port: 9080
  enable_admin: false
  extra_lua_path: "/usr/local/apisix/deps/share/lua/5.1"

deployment:
  role: data_plane
  role_data_plane:
    config_provider: yaml

plugins:
  - openid-connect
  - serverless-pre-function
  - proxy-rewrite

plugin_attr:
  openid-connect:
    timeout: 10
```

- [ ] **Step 2: Create packages/apisix-gateway/conf/apisix.yaml**

The Lua function decodes the JWT payload and checks OpenFGA. It caches the store ID to avoid repeated lookups.

```yaml
# apisix.yaml — Declarative route configuration (standalone mode)
# Reloaded automatically when this file changes (no restart needed)

upstreams:
  - id: "api-upstream"
    type: roundrobin
    nodes:
      "api:3000": 1

routes:
  # ── GET /documents — list (auth only, no FGA check per-document) ──────────
  - id: "documents-list"
    uri: /documents
    methods: [GET]
    upstream_id: "api-upstream"
    plugins:
      openid-connect:
        client_id: poc-client
        client_secret: ""
        discovery: "http://keycloak:8080/realms/poc/.well-known/openid-configuration"
        bearer_only: true
        realm: poc
        set_access_token_header: true
        access_token_header_name: X-Access-Token

  # ── GET /documents/:id — FGA check: reader ────────────────────────────────
  - id: "documents-read"
    uri: "/documents/*"
    methods: [GET]
    upstream_id: "api-upstream"
    plugins:
      openid-connect:
        client_id: poc-client
        client_secret: ""
        discovery: "http://keycloak:8080/realms/poc/.well-known/openid-configuration"
        bearer_only: true
        realm: poc
        set_access_token_header: true
        access_token_header_name: X-Access-Token
      serverless-pre-function:
        phase: rewrite
        functions:
          - |
            local http = require("resty.http")
            local cjson = require("cjson.safe")
            local ngx = ngx

            -- Decode base64url JWT payload (already verified by openid-connect)
            local function jwt_payload(token)
              local parts = {}
              for p in token:gmatch("[^.]+") do parts[#parts+1] = p end
              if #parts ~= 3 then return nil end
              local b64 = parts[2]:gsub("-", "+"):gsub("_", "/")
              local pad = (4 - #b64 % 4) % 4
              b64 = b64 .. ("="):rep(pad)
              return cjson.decode(ngx.decode_base64(b64))
            end

            -- Resolve store ID by name (cached per worker)
            local _store_id_cache
            local function get_store_id(fga_url, store_name)
              if _store_id_cache then return _store_id_cache end
              local c = http.new()
              local res = c:request_uri(fga_url .. "/stores", { method = "GET" })
              if not res or res.status ~= 200 then return nil end
              local data = cjson.decode(res.body)
              for _, s in ipairs(data.stores or {}) do
                if s.name == store_name then
                  _store_id_cache = s.id
                  return s.id
                end
              end
              return nil
            end

            local FGA_URL   = "http://openfga:8081"
            local STORE_NAME = "poc-store"

            -- Extract token
            local auth = ngx.req.get_headers()["Authorization"] or ""
            local token = auth:match("^Bearer (.+)$")
            if not token then ngx.exit(401) end

            -- Get username from JWT
            local claims = jwt_payload(token)
            if not claims or not claims.preferred_username then ngx.exit(401) end
            local username = claims.preferred_username

            -- Extract document ID from URI: /documents/X → X
            local doc_id = ngx.var.uri:match("^/documents/(.+)$")
            if not doc_id then return end  -- /documents list route, skip

            -- Get store ID
            local store_id = get_store_id(FGA_URL, STORE_NAME)
            if not store_id then
              ngx.log(ngx.ERR, "OpenFGA store not found")
              ngx.exit(503)
            end

            -- Check FGA
            local c = http.new()
            local body = cjson.encode({
              tuple_key = {
                user   = "user:" .. username,
                relation = "reader",
                object = "document:" .. doc_id,
              }
            })
            local res, err = c:request_uri(
              FGA_URL .. "/stores/" .. store_id .. "/check",
              { method = "POST", body = body, headers = { ["Content-Type"] = "application/json" } }
            )
            if not res or res.status ~= 200 then
              ngx.log(ngx.ERR, "OpenFGA check failed: ", err)
              ngx.exit(503)
            end
            local result = cjson.decode(res.body)
            if not result.allowed then
              ngx.exit(403)
            end

  # ── PUT /documents/:id — FGA check: editor ───────────────────────────────
  - id: "documents-write"
    uri: "/documents/*"
    methods: [PUT]
    upstream_id: "api-upstream"
    plugins:
      openid-connect:
        client_id: poc-client
        client_secret: ""
        discovery: "http://keycloak:8080/realms/poc/.well-known/openid-configuration"
        bearer_only: true
        realm: poc
        set_access_token_header: true
        access_token_header_name: X-Access-Token
      serverless-pre-function:
        phase: rewrite
        functions:
          - |
            local http = require("resty.http")
            local cjson = require("cjson.safe")
            local ngx = ngx

            local function jwt_payload(token)
              local parts = {}
              for p in token:gmatch("[^.]+") do parts[#parts+1] = p end
              if #parts ~= 3 then return nil end
              local b64 = parts[2]:gsub("-", "+"):gsub("_", "/")
              local pad = (4 - #b64 % 4) % 4
              b64 = b64 .. ("="):rep(pad)
              return cjson.decode(ngx.decode_base64(b64))
            end

            local _store_id_cache
            local function get_store_id(fga_url, store_name)
              if _store_id_cache then return _store_id_cache end
              local c = http.new()
              local res = c:request_uri(fga_url .. "/stores", { method = "GET" })
              if not res or res.status ~= 200 then return nil end
              local data = cjson.decode(res.body)
              for _, s in ipairs(data.stores or {}) do
                if s.name == store_name then
                  _store_id_cache = s.id
                  return s.id
                end
              end
              return nil
            end

            local FGA_URL    = "http://openfga:8081"
            local STORE_NAME = "poc-store"

            local auth = ngx.req.get_headers()["Authorization"] or ""
            local token = auth:match("^Bearer (.+)$")
            if not token then ngx.exit(401) end

            local claims = jwt_payload(token)
            if not claims or not claims.preferred_username then ngx.exit(401) end
            local username = claims.preferred_username

            local doc_id = ngx.var.uri:match("^/documents/(.+)$")
            if not doc_id then ngx.exit(400) end

            local store_id = get_store_id(FGA_URL, STORE_NAME)
            if not store_id then ngx.log(ngx.ERR, "OpenFGA store not found") ngx.exit(503) end

            local c = http.new()
            local body = cjson.encode({
              tuple_key = {
                user     = "user:" .. username,
                relation = "editor",
                object   = "document:" .. doc_id,
              }
            })
            local res, err = c:request_uri(
              FGA_URL .. "/stores/" .. store_id .. "/check",
              { method = "POST", body = body, headers = { ["Content-Type"] = "application/json" } }
            )
            if not res or res.status ~= 200 then
              ngx.log(ngx.ERR, "OpenFGA check failed: ", err)
              ngx.exit(503)
            end
            local result = cjson.decode(res.body)
            if not result.allowed then ngx.exit(403) end

#END
```

- [ ] **Step 3: Commit**

```bash
git add packages/apisix-gateway/
git commit -m "feat(apisix): add gateway config with JWT validation and OpenFGA Lua checks"
```

---

## Task 10: Docker Compose

**Files:**
- Create: `compose.yml`

- [ ] **Step 1: Create compose.yml**

```yaml
name: iam-poc

services:
  # ── PostgreSQL — shared by Keycloak and OpenFGA ───────────────────────────
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_MULTIPLE_DATABASES: keycloak,openfga
    volumes:
      - postgres-data:/var/lib/postgresql/data
      - ./docker/init-multi-db.sh:/docker-entrypoint-initdb.d/init-multi-db.sh:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 10

  # ── Keycloak ──────────────────────────────────────────────────────────────
  keycloak:
    image: quay.io/keycloak/keycloak:24.0
    command: start-dev
    environment:
      KC_DB: postgres
      KC_DB_URL: jdbc:postgresql://postgres:5432/keycloak
      KC_DB_USERNAME: postgres
      KC_DB_PASSWORD: postgres
      KEYCLOAK_ADMIN: admin
      KEYCLOAK_ADMIN_PASSWORD: admin
    ports:
      - "8080:8080"
    depends_on:
      postgres:
        condition: service_healthy
    healthcheck:
      test: ["CMD-SHELL", "curl -sf http://localhost:8080/health/ready || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 15
      start_period: 30s

  keycloak-seed:
    image: curlimages/curl:8.6.0
    entrypoint: ["/bin/sh", "/seed/seed.sh"]
    environment:
      KC_URL: http://keycloak:8080
    volumes:
      - ./packages/keycloak:/seed:ro
    depends_on:
      keycloak:
        condition: service_healthy

  # ── OpenFGA ───────────────────────────────────────────────────────────────
  openfga-migrate:
    image: openfga/openfga:latest
    command: migrate
    environment:
      OPENFGA_DATASTORE_ENGINE: postgres
      OPENFGA_DATASTORE_URI: postgres://postgres:postgres@postgres:5432/openfga?sslmode=disable
    depends_on:
      postgres:
        condition: service_healthy

  openfga:
    image: openfga/openfga:latest
    command: run
    environment:
      OPENFGA_DATASTORE_ENGINE: postgres
      OPENFGA_DATASTORE_URI: postgres://postgres:postgres@postgres:5432/openfga?sslmode=disable
    depends_on:
      openfga-migrate:
        condition: service_completed_successfully
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://localhost:8081/healthz || exit 1"]
      interval: 5s
      timeout: 5s
      retries: 10

  openfga-seed:
    image: curlimages/curl:8.6.0
    entrypoint: ["/bin/sh", "/seed/seed.sh"]
    environment:
      FGA_URL: http://openfga:8081
    volumes:
      - ./packages/openfga:/seed:ro
    depends_on:
      openfga:
        condition: service_healthy

  # ── APISIX Gateway ────────────────────────────────────────────────────────
  apisix:
    image: apache/apisix:3.9.0-debian
    ports:
      - "9080:9080"
    volumes:
      - ./packages/apisix-gateway/conf/config.yaml:/usr/local/apisix/conf/config.yaml:ro
      - ./packages/apisix-gateway/conf/apisix.yaml:/usr/local/apisix/conf/apisix.yaml:ro
    depends_on:
      keycloak:
        condition: service_healthy
      openfga-seed:
        condition: service_completed_successfully

  # ── API TypeScript ────────────────────────────────────────────────────────
  api:
    build:
      context: .
      dockerfile: packages/api/Dockerfile
    environment:
      JWKS_URI: http://keycloak:8080/realms/poc/protocol/openid-connect/certs
      JWT_AUDIENCE: poc-client
    depends_on:
      keycloak:
        condition: service_healthy

volumes:
  postgres-data:
```

- [ ] **Step 2: Create the multi-database init script**

PostgreSQL doesn't support multiple databases natively. Create `docker/init-multi-db.sh`:

```bash
#!/bin/bash
set -e

for db in keycloak openfga; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE DATABASE $db;
EOSQL
  echo "Database '$db' created"
done
```

```bash
mkdir -p docker && chmod +x docker/init-multi-db.sh
```

- [ ] **Step 3: Commit**

```bash
git add compose.yml docker/
git commit -m "feat: add Docker Compose with all services and health checks"
```

---

## Task 11: HTTP test files

**Files:**
- Create: `packages/api/http/auth.http`
- Create: `packages/api/http/documents.http`

These files use the [REST Client VSCode extension](https://marketplace.visualstudio.com/items?itemName=humao.rest-client) syntax.

- [ ] **Step 1: Create packages/api/http/auth.http**

```http
### ============================================================
### POC IAM/FGA — Keycloak Authentication
### ============================================================
### Prérequis: REST Client VSCode extension
### Doc: Authorization Code Flow — obtenir un token JWT
###
### ÉTAPES:
### 1. Ouvrir dans un navigateur :
###    http://localhost:8080/realms/poc/protocol/openid-connect/auth
###      ?client_id=poc-client
###      &response_type=code
###      &redirect_uri=http://localhost:9080/callback
###      &scope=openid
###
### 2. Se connecter avec jean/password (ou paul ou yvette)
###
### 3. Copier le paramètre `code` depuis l'URL de redirection
###    (ex: http://localhost:9080/callback?code=XXXX&session_state=...)
###
### 4. Remplacer @code ci-dessous et exécuter la requête token

@code = PASTE_CODE_HERE

### Exchange authorization code for JWT
# @name tokenResponse
POST http://localhost:8080/realms/poc/protocol/openid-connect/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code
&client_id=poc-client
&code={{code}}
&redirect_uri=http://localhost:9080/callback

###
# Stocker le token pour les requêtes suivantes:
# @token = {{tokenResponse.response.body.access_token}}
```

- [ ] **Step 2: Create packages/api/http/documents.http**

```http
### ============================================================
### POC IAM/FGA — Tests des scénarios ReBAC
### ============================================================
### Remplacer @token_jean / @token_paul / @token_yvette
### par les tokens obtenus via auth.http

@base = http://localhost:9080

@token_jean   = PASTE_JEAN_TOKEN_HERE
@token_paul   = PASTE_PAUL_TOKEN_HERE
@token_yvette = PASTE_YVETTE_TOKEN_HERE

### ── Scénario 1: Jean lit document:X ─────────────────────────
### Attendu: 200 OK (jean est owner → reader)
GET {{base}}/documents/X
Authorization: Bearer {{token_jean}}

###

### ── Scénario 2: Paul lit document:X ─────────────────────────
### Attendu: 200 OK (paul membre groupe → grandgroupe → reader)
GET {{base}}/documents/X
Authorization: Bearer {{token_paul}}

###

### ── Scénario 3: Paul tente d'éditer document:X ──────────────
### Attendu: 403 Forbidden (paul n'est pas editor)
PUT {{base}}/documents/X
Authorization: Bearer {{token_paul}}
Content-Type: application/json

{
  "titre": "Tentative de modification par Paul",
  "contenu": "Paul essaie d'écrire..."
}

###

### ── Scénario 4: Yvette édite document:X ─────────────────────
### Attendu: 200 OK (yvette est editor direct)
PUT {{base}}/documents/X
Authorization: Bearer {{token_yvette}}
Content-Type: application/json

{
  "titre": "Rapport Annuel (édité par Yvette)",
  "contenu": "Contenu mis à jour par Yvette LEditrice."
}

###

### ── Scénario 5: Paul lit document:Y ─────────────────────────
### Attendu: 403 Forbidden (paul n'a aucun droit sur document:Y)
GET {{base}}/documents/Y
Authorization: Bearer {{token_paul}}

###

### ── Scénario 6: Jean lit la liste ───────────────────────────
### Attendu: 200 OK (authentifié, pas de FGA check sur la liste)
GET {{base}}/documents
Authorization: Bearer {{token_jean}}
```

- [ ] **Step 3: Commit**

```bash
git add packages/api/http/
git commit -m "docs(api): add REST Client http test files for all ReBAC scenarios"
```

---

## Task 12: End-to-end smoke test

This task validates that the full stack works together. No code to write — it's an operational checklist.

- [ ] **Step 1: Start the stack**

```bash
docker compose up --build
```

Watch for these success messages in the logs:
- `keycloak-seed`: `🎉 Keycloak seed complete`
- `openfga-seed`: `🎉 OpenFGA seed complete` + store/model IDs printed
- `apisix`: listening on `:9080`
- `api`: Fastify server started on `0.0.0.0:3000`

- [ ] **Step 2: Verify Keycloak**

```bash
curl -s http://localhost:8080/realms/poc/.well-known/openid-configuration | jq .issuer
```

Expected: `"http://localhost:8080/realms/poc"`

- [ ] **Step 3: Verify OpenFGA**

```bash
curl -s http://localhost:8081/stores | jq '.stores[0].name'
```

Expected: `"poc-store"`

- [ ] **Step 4: Get a token (Direct Grant for smoke test)**

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/realms/poc/protocol/openid-connect/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=password&client_id=poc-client&username=paul&password=password" \
  | jq -r .access_token)
echo $TOKEN | cut -c1-20
```

Expected: token starts with `eyJ` (JWT header).

- [ ] **Step 5: Test ReBAC scenarios via gateway**

```bash
# Paul reads document:X — expect 200
curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:9080/documents/X
# Expected: 200

# Paul tries to edit document:X — expect 403
curl -s -o /dev/null -w "%{http_code}" \
  -X PUT \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"titre": "hack"}' \
  http://localhost:9080/documents/X
# Expected: 403

# Paul reads document:Y — expect 403
curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:9080/documents/Y
# Expected: 403
```

- [ ] **Step 6: Debug APISIX Lua if needed**

If APISIX returns 503 instead of 403, check APISIX logs:

```bash
docker compose logs apisix | grep -E "(ERR|OpenFGA)"
```

Common issues:
- `OpenFGA store not found` → openfga-seed didn't complete before APISIX started; restart APISIX: `docker compose restart apisix`
- JWKS fetch fails → keycloak URL unreachable from APISIX container; verify network with `docker compose exec apisix curl http://keycloak:8080/health/ready`

If the Lua plugin proves too limited (e.g., APISIX doesn't include `resty.http` in the standard image), pivot to Option B:
- Create `packages/apisix-gateway/auth-sidecar/` — a small TypeScript/Express service
- Change the relevant routes to use the `forward-auth` plugin pointing to `http://auth-sidecar:4000/check`
- Add `auth-sidecar` to `compose.yml`

- [ ] **Step 7: Run Authorization Code Flow with REST Client**

Follow the steps in `packages/api/http/auth.http` using the VSCode REST Client extension. Validate all 6 scenarios in `documents.http` return the expected status codes.

- [ ] **Step 8: Final commit**

```bash
git add -A
git commit -m "chore: verify e2e smoke test passes — POC complete"
```
