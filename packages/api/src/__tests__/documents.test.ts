import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('../middleware/auth.js', () => ({
  verifyJwt: vi.fn(async () => {}),
}))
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
  documentStore.clear()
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
