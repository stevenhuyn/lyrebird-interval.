// Server entry point — starts the HTTP listener.
import { serve } from '@hono/node-server'
import { app } from './app.js'

serve(
  {
    fetch: app.fetch,
    port: 3000,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`)
    console.log(`Swagger UI available at http://localhost:${info.port}/ui`)
  },
)
