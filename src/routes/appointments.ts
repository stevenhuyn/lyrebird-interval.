// Routes for creating appointments and the admin "list all" endpoint.
import { createRoute } from '@hono/zod-openapi'
import { createApp } from '../http.js'
import { createAppointmentIfAvailable, listAppointments } from '../store.js'
import {
  AdminListQuerySchema,
  AppointmentSchema,
  CreateAppointmentBodySchema,
  ErrorSchema,
  RoleHeaderSchema,
} from '../schemas.js'

export const appointments = createApp()

const createAppointmentRoute = createRoute({
  method: 'post',
  path: '/',
  summary: 'Create an appointment',
  request: {
    body: {
      content: { 'application/json': { schema: CreateAppointmentBodySchema } },
    },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: AppointmentSchema } },
      description: 'Appointment created',
    },
    400: {
      content: { 'application/json': { schema: ErrorSchema } },
      description: 'Invalid input',
    },
    409: {
      content: { 'application/json': { schema: ErrorSchema } },
      description: 'Clinician already has an overlapping appointment',
    },
  },
})

// POST /appointments — validate input, then book unless the slot is taken (409).
appointments.openapi(createAppointmentRoute, (c) => {
  const { clinicianId, patientId, start, end } = c.req.valid('json')
  const result = createAppointmentIfAvailable({
    clinicianId,
    patientId,
    start: new Date(start),
    end: new Date(end),
  })

  if (!result.ok) {
    return c.json(
      {
        error: `Clinician already has an appointment overlapping this time (${result.conflict.id})`,
      },
      409,
    )
  }

  return c.json(result.appointment, 201)
})

const listAppointmentsRoute = createRoute({
  method: 'get',
  path: '/',
  summary: 'Admin: list all upcoming appointments',
  request: {
    query: AdminListQuerySchema,
    headers: RoleHeaderSchema,
  },
  responses: {
    200: {
      content: { 'application/json': { schema: AppointmentSchema.array() } },
      description: 'List of upcoming appointments',
    },
    400: {
      content: { 'application/json': { schema: ErrorSchema } },
      description: 'Invalid query parameters',
    },
    403: {
      content: { 'application/json': { schema: ErrorSchema } },
      description: 'Only the admin role may list all appointments',
    },
  },
})

// GET /appointments — admin-only listing with optional date range and paging.
appointments.openapi(listAppointmentsRoute, (c) => {
  const { from, to, limit, offset, role: roleQuery } = c.req.valid('query')
  const { 'x-role': roleHeader } = c.req.valid('header')
  const role = roleHeader ?? roleQuery

  if (role !== 'admin') {
    return c.json({ error: 'Only admin role may list all appointments' }, 403)
  }

  let fromDate: Date | undefined
  if (from) fromDate = new Date(from)
  let toDate: Date | undefined
  if (to) toDate = new Date(to)

  const result = listAppointments(fromDate, toDate, limit, offset)
  return c.json(result, 200)
})
