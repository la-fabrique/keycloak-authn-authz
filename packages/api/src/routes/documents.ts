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
