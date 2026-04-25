import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { FastifyRequest, FastifyReply } from 'fastify'
import type { AuthUser } from '../types.js'

const JWKS_URI =
  process.env.JWKS_URI ||
  'http://keycloak:8080/realms/poc/protocol/openid-connect/certs'
const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'poc-client'

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined

function getJwks() {
  if (!jwks) jwks = createRemoteJWKSet(new URL(JWKS_URI))
  return jwks
}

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
    const { payload } = await jwtVerify(token, getJwks(), { audience: JWT_AUDIENCE })
    request.user = {
      sub: payload.sub ?? '',
      preferred_username: typeof payload['preferred_username'] === 'string' ? payload['preferred_username'] : '',
    }
  } catch {
    await reply.code(401).send({ error: 'Invalid token' })
    return
  }
}
