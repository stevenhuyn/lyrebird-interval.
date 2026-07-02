// Zod schemas driving request/response validation and OpenAPI doc generation.
import { z } from '@hono/zod-openapi'

/** Reusable ISO 8601 datetime validator (a timezone offset is required). */
const isoDateTime = () => z.iso.datetime({ offset: true, message: 'must be an ISO 8601 datetime' })

export const AppointmentSchema = z
  .object({
    id: z.uuid().openapi({ example: 'b3c1e7c0-9e2b-4f7a-8e2e-3a9f9b9b9b9b' }),
    clinicianId: z.string().openapi({ example: 'clinician-1' }),
    patientId: z.string().openapi({ example: 'patient-1' }),
    start: isoDateTime().openapi({ example: '2026-07-01T10:00:00Z' }),
    end: isoDateTime().openapi({ example: '2026-07-01T10:30:00Z' }),
    createdAt: isoDateTime().openapi({ example: '2026-06-26T09:00:00Z' }),
  })
  .openapi('Appointment')

export const ErrorSchema = z
  .object({
    error: z.string().openapi({ example: 'start: must be strictly before end' }),
  })
  .openapi('Error')

export const CreateAppointmentBodySchema = z
  .object({
    clinicianId: z.string().min(1).openapi({ example: 'clinician-1' }),
    patientId: z.string().min(1).openapi({ example: 'patient-1' }),
    start: isoDateTime().openapi({ example: '2026-07-01T10:00:00Z' }),
    end: isoDateTime().openapi({ example: '2026-07-01T10:30:00Z' }),
  })
  .openapi('CreateAppointmentBody')
  // Messages are field-relative; the defaultHook prefixes the path, e.g.
  // "start: must be strictly before end".
  .refine((data) => new Date(data.start) < new Date(data.end), {
    message: 'must be strictly before end',
    path: ['start'],
  })
  .refine((data) => new Date(data.start) >= new Date(), {
    message: 'must not be in the past',
    path: ['start'],
  })

export const ClinicianParamsSchema = z.object({
  id: z
    .string()
    .min(1)
    .openapi({
      param: { name: 'id', in: 'path' },
      example: 'clinician-1',
    }),
})

// `from`/`to` are optional, but when both are present `from` must not be after `to`.
const dateRangeShape = {
  from: isoDateTime().optional().openapi({ example: '2026-07-01T00:00:00Z' }),
  to: isoDateTime().optional().openapi({ example: '2026-07-31T00:00:00Z' }),
}

/** Refinement: when both bounds are given, `from` must not be after `to`. */
const fromNotAfterTo = (data: { from?: string; to?: string }) =>
  !data.from || !data.to || new Date(data.from) <= new Date(data.to)
const fromNotAfterToError = { message: 'must be before or equal to to', path: ['from'] }

export const DateRangeQuerySchema = z
  .object(dateRangeShape)
  .refine(fromNotAfterTo, fromNotAfterToError)

export const AdminListQuerySchema = z
  .object({
    ...dateRangeShape,
    limit: z.coerce.number().int().nonnegative().optional().openapi({ example: 20 }),
    offset: z.coerce.number().int().nonnegative().optional().openapi({ example: 0 }),
    role: z.enum(['patient', 'clinician', 'admin']).optional().openapi({ example: 'admin' }),
  })
  .refine(fromNotAfterTo, fromNotAfterToError)

export const RoleHeaderSchema = z.object({
  'x-role': z.enum(['patient', 'clinician', 'admin']).optional().openapi({ example: 'admin' }),
})
