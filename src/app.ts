// Assembles the app: mounts route groups and serves the OpenAPI docs + Swagger UI.
import { swaggerUI } from '@hono/swagger-ui'
import { createApp } from './http.js'
import { appointments } from './routes/appointments.js'
import { clinicians } from './routes/clinicians.js'

export const app = createApp()

app.route('/appointments', appointments)
app.route('/clinicians', clinicians)

app.doc('/doc', {
  openapi: '3.0.0',
  info: {
    title: 'Clinic Appointment System API',
    version: '1.0.0',
  },
})
app.get('/ui', swaggerUI({ url: '/doc' }))
