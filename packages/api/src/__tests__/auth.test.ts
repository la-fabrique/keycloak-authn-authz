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
