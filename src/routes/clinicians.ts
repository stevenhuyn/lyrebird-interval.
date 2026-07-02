// Route for listing a clinician's upcoming appointments.
import { createRoute } from '@hono/zod-openapi'
import { createApp } from '../http.js'
import { listAppointmentsForClinician } from '../store.js'
import {
  AppointmentSchema,
  ClinicianParamsSchema,
  DateRangeQuerySchema,
  ErrorSchema,
} from '../schemas.js'

export const clinicians = createApp()

const listClinicianAppointmentsRoute = createRoute({
  method: 'get',
  path: '/{id}/appointments',
  summary: "List a clinician's upcoming appointments",
  request: {
    params: ClinicianParamsSchema,
    query: DateRangeQuerySchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: AppointmentSchema.array() } },
      description: "Clinician's upcoming appointments",
    },
    400: {
      content: { 'application/json': { schema: ErrorSchema } },
      description: 'Invalid query parameters',
    },
  },
})

// GET /clinicians/{id}/appointments — that clinician's upcoming bookings.
clinicians.openapi(listClinicianAppointmentsRoute, (c) => {
  const { id } = c.req.valid('param')
  const { from, to } = c.req.valid('query')

  let fromDate: Date | undefined
  if (from) fromDate = new Date(from)
  let toDate: Date | undefined
  if (to) toDate = new Date(to)

  const result = listAppointmentsForClinician(id, fromDate, toDate)
  return c.json(result, 200)
})
