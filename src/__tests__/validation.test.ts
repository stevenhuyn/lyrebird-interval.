// Tests for input-validation rules and their error responses.
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '../app.js'
import { resetStore } from '../store.js'
import { createAppointment, future } from './helpers.js'

beforeEach(() => {
  resetStore()
})

describe('POST /appointments validation', () => {
  it.each([
    ['clinicianId', { patientId: 'p1', start: future(60), end: future(90) }],
    ['patientId', { clinicianId: 'c1', start: future(60), end: future(90) }],
    ['start', { clinicianId: 'c1', patientId: 'p1', end: future(90) }],
    ['end', { clinicianId: 'c1', patientId: 'p1', start: future(60) }],
  ])('rejects a missing %s with 400', async (_field, body) => {
    const res = await createAppointment(body)
    expect(res.status).toBe(400)
  })

  it('rejects a zero-length appointment (start === end)', async () => {
    const sameInstant = future(60)
    const res = await createAppointment({
      clinicianId: 'c1',
      patientId: 'p1',
      start: sameInstant,
      end: sameInstant,
    })
    expect(res.status).toBe(400)
  })

  it('rejects an empty-string clinicianId', async () => {
    const res = await createAppointment({
      clinicianId: '',
      patientId: 'p1',
      start: future(60),
      end: future(90),
    })
    expect(res.status).toBe(400)
  })

  it('rejects a datetime with no timezone designator', async () => {
    const res = await createAppointment({
      clinicianId: 'c1',
      patientId: 'p1',
      start: '2026-07-01T10:00:00',
      end: '2026-07-01T10:30:00',
    })
    expect(res.status).toBe(400)
  })

  it('accepts a non-UTC timezone offset', async () => {
    const res = await createAppointment({
      clinicianId: 'c1',
      patientId: 'p1',
      start: future(60).replace('Z', '+00:00'),
      end: future(90).replace('Z', '+00:00'),
    })
    expect(res.status).toBe(201)
  })

  it('rejects a non-JSON body', async () => {
    const res = await app.request('/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not json',
    })
    expect(res.status).toBe(400)
  })

  it('returns a normalized { error: string } body on validation failure', async () => {
    const res = await createAppointment({
      clinicianId: 'c1',
      patientId: 'p1',
      start: '2026-07-01T10:00:00',
      end: '2026-07-01T11:00:00',
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(typeof body.error).toBe('string')
    expect(body).not.toHaveProperty('success')
  })

  it('auto-creates clinician and patient records on first reference, and reuses them after', async () => {
    const first = await createAppointment({
      clinicianId: 'brand-new-clinician',
      patientId: 'brand-new-patient',
      start: future(60),
      end: future(90),
    })
    expect(first.status).toBe(201)

    // a second, non-overlapping appointment for the same clinician should succeed too,
    // proving the clinician reference persists across requests rather than erroring as unknown
    const second = await createAppointment({
      clinicianId: 'brand-new-clinician',
      patientId: 'another-new-patient',
      start: future(120),
      end: future(150),
    })
    expect(second.status).toBe(201)

    const schedule = await (
      await app.request('/clinicians/brand-new-clinician/appointments')
    ).json()
    expect(schedule).toHaveLength(2)
    expect(schedule.map((a: { patientId: string }) => a.patientId).sort()).toEqual(
      ['another-new-patient', 'brand-new-patient'].sort(),
    )
  })
})

describe('role-based access on GET /appointments', () => {
  it('accepts the role via ?role= query param', async () => {
    const res = await app.request('/appointments?role=admin')
    expect(res.status).toBe(200)
  })

  it('rejects a non-admin role with 403', async () => {
    const res = await app.request('/appointments?role=patient')
    expect(res.status).toBe(403)
  })

  it('rejects an invalid role value with 400', async () => {
    const res = await app.request('/appointments?role=superadmin')
    expect(res.status).toBe(400)
  })

  it('prefers the X-Role header over the query param when both are present', async () => {
    const res = await app.request('/appointments?role=admin', {
      headers: { 'X-Role': 'patient' },
    })
    expect(res.status).toBe(403)
  })
})
