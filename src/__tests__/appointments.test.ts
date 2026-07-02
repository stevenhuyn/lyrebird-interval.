// Tests for appointment creation: validation, overlap conflicts, and success.
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '../app.js'
import { resetStore } from '../store.js'
import { createAppointment as postAppointment, future } from './helpers.js'

async function createAppointment(body: unknown) {
  const res = await postAppointment(body)
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  resetStore()
})

describe('POST /appointments', () => {
  it('creates an appointment and returns 201', async () => {
    const { status, body } = await createAppointment({
      clinicianId: 'clinician-1',
      patientId: 'patient-1',
      start: future(60),
      end: future(90),
    })

    expect(status).toBe(201)
    expect(body).toMatchObject({ clinicianId: 'clinician-1', patientId: 'patient-1' })
    expect(body.id).toBeTypeOf('string')
  })

  it('rejects an overlapping appointment for the same clinician with 409', async () => {
    await createAppointment({
      clinicianId: 'clinician-2',
      patientId: 'patient-1',
      start: future(60),
      end: future(90),
    })

    const { status, body } = await createAppointment({
      clinicianId: 'clinician-2',
      patientId: 'patient-2',
      start: future(70),
      end: future(100),
    })

    expect(status).toBe(409)
    expect(body.error).toMatch(/overlap/i)
  })

  it('allows a back-to-back appointment that only touches at the boundary', async () => {
    await createAppointment({
      clinicianId: 'clinician-3',
      patientId: 'patient-1',
      start: future(60),
      end: future(90),
    })

    const { status } = await createAppointment({
      clinicianId: 'clinician-3',
      patientId: 'patient-2',
      start: future(90),
      end: future(120),
    })

    expect(status).toBe(201)
  })

  it('rejects when start is not strictly before end', async () => {
    const { status, body } = await createAppointment({
      clinicianId: 'clinician-4',
      patientId: 'patient-1',
      start: future(90),
      end: future(60),
    })

    expect(status).toBe(400)
    expect(typeof body.error).toBe('string')
  })

  it('rejects unparseable datetimes', async () => {
    const { status } = await createAppointment({
      clinicianId: 'clinician-5',
      patientId: 'patient-1',
      start: 'not-a-date',
      end: future(60),
    })

    expect(status).toBe(400)
  })

  it('rejects appointments that start in the past', async () => {
    const { status } = await createAppointment({
      clinicianId: 'clinician-6',
      patientId: 'patient-1',
      start: future(-60),
      end: future(-30),
    })

    expect(status).toBe(400)
  })
})

describe('GET /appointments (admin)', () => {
  it('rejects requests without an admin role with 403', async () => {
    const res = await app.request('/appointments')
    expect(res.status).toBe(403)
  })

  it('lists all upcoming appointments for the admin role', async () => {
    await createAppointment({
      clinicianId: 'clinician-7',
      patientId: 'patient-1',
      start: future(60),
      end: future(90),
    })
    await createAppointment({
      clinicianId: 'clinician-8',
      patientId: 'patient-2',
      start: future(120),
      end: future(150),
    })

    const res = await app.request('/appointments', { headers: { 'X-Role': 'admin' } })
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toHaveLength(2)
  })

  it('filters by from/to date range', async () => {
    await createAppointment({
      clinicianId: 'clinician-9',
      patientId: 'patient-1',
      start: future(60),
      end: future(90),
    })
    await createAppointment({
      clinicianId: 'clinician-10',
      patientId: 'patient-2',
      start: future(60 * 24 * 10),
      end: future(60 * 24 * 10 + 30),
    })

    const res = await app.request(
      `/appointments?from=${encodeURIComponent(future(0))}&to=${encodeURIComponent(future(60 * 24))}`,
      { headers: { 'X-Role': 'admin' } },
    )
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toHaveLength(1)
    expect(body[0].clinicianId).toBe('clinician-9')
  })
})

describe('GET /clinicians/:id/appointments', () => {
  it("lists only the given clinician's upcoming appointments", async () => {
    await createAppointment({
      clinicianId: 'clinician-11',
      patientId: 'patient-1',
      start: future(60),
      end: future(90),
    })
    await createAppointment({
      clinicianId: 'clinician-12',
      patientId: 'patient-2',
      start: future(60),
      end: future(90),
    })

    const res = await app.request('/clinicians/clinician-11/appointments')
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toHaveLength(1)
    expect(body[0].clinicianId).toBe('clinician-11')
  })

  it('returns an empty list for a clinician with no appointments', async () => {
    const res = await app.request('/clinicians/unknown-clinician/appointments')
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual([])
  })
})
