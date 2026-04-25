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
