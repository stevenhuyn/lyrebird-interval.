// Tests for listing endpoints: upcoming filter, date-range, and paging.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../app.js'
import { resetStore } from '../store.js'
import { createAppointment, future } from './helpers.js'

beforeEach(() => {
  resetStore()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GET /appointments pagination', () => {
  beforeEach(async () => {
    for (let i = 0; i < 5; i++) {
      await createAppointment({
        clinicianId: `clinician-${i}`,
        patientId: 'patient-1',
        start: future(60 * (i + 1)),
        end: future(60 * (i + 1) + 30),
      })
    }
  })

  it('limits the number of results returned', async () => {
    const res = await app.request('/appointments?limit=2', { headers: { 'X-Role': 'admin' } })
    const body = await res.json()
    expect(body).toHaveLength(2)
  })

  it('offsets into the sorted result set', async () => {
    const all = await (
      await app.request('/appointments', { headers: { 'X-Role': 'admin' } })
    ).json()
    const offsetRes = await app.request('/appointments?offset=3', {
      headers: { 'X-Role': 'admin' },
    })
    const offsetBody = await offsetRes.json()

    expect(offsetBody).toHaveLength(2)
    expect(offsetBody[0].id).toBe(all[3].id)
  })

  it('returns results sorted ascending by start time', async () => {
    const res = await app.request('/appointments', { headers: { 'X-Role': 'admin' } })
    const body = await res.json()
    const starts = body.map((a: { start: string }) => a.start)
    expect(starts).toEqual([...starts].sort())
  })

  it('rejects a negative limit with 400', async () => {
    const res = await app.request('/appointments?limit=-1', { headers: { 'X-Role': 'admin' } })
    expect(res.status).toBe(400)
  })
})

describe('date range query validation', () => {
  it('rejects a malformed "from" on the admin endpoint', async () => {
    const res = await app.request('/appointments?from=not-a-date', {
      headers: { 'X-Role': 'admin' },
    })
    expect(res.status).toBe(400)
  })

  it('rejects a malformed "from" on the clinician endpoint', async () => {
    const res = await app.request('/clinicians/c1/appointments?from=not-a-date')
    expect(res.status).toBe(400)
  })

  it('rejects a "from" later than "to" on the admin endpoint with 400', async () => {
    const res = await app.request(
      '/appointments?from=2026-08-02T00:00:00Z&to=2026-08-01T00:00:00Z',
      {
        headers: { 'X-Role': 'admin' },
      },
    )
    expect(res.status).toBe(400)
  })

  it('rejects a "from" later than "to" on the clinician endpoint with 400', async () => {
    const res = await app.request(
      '/clinicians/c1/appointments?from=2026-08-02T00:00:00Z&to=2026-08-01T00:00:00Z',
    )
    expect(res.status).toBe(400)
  })

  it('filters a clinician schedule to the requested window', async () => {
    await createAppointment({
      clinicianId: 'c-range',
      patientId: 'p1',
      start: future(60),
      end: future(90),
    })
    await createAppointment({
      clinicianId: 'c-range',
      patientId: 'p2',
      start: future(60 * 24 * 5),
      end: future(60 * 24 * 5 + 30),
    })

    const res = await app.request(
      `/clinicians/c-range/appointments?from=${encodeURIComponent(future(0))}&to=${encodeURIComponent(future(60 * 24))}`,
    )
    const body = await res.json()
    expect(body).toHaveLength(1)
    expect(body[0].patientId).toBe('p1')
  })

  it('includes an appointment whose start exactly equals "from" (inclusive lower bound)', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-01T00:00:00.000Z'))

    const start = '2026-08-01T01:00:00.000Z'
    await createAppointment({
      clinicianId: 'c-boundary',
      patientId: 'p1',
      start,
      end: '2026-08-01T01:30:00.000Z',
    })

    const atBoundary = await app.request(
      `/clinicians/c-boundary/appointments?from=${encodeURIComponent(start)}`,
    )
    expect(await atBoundary.json()).toHaveLength(1)

    const justAfter = await app.request(
      `/clinicians/c-boundary/appointments?from=${encodeURIComponent('2026-08-01T01:00:00.001Z')}`,
    )
    expect(await justAfter.json()).toHaveLength(0)
  })

  it('includes an appointment whose start exactly equals "to" (inclusive upper bound)', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-01T00:00:00.000Z'))

    const start = '2026-08-01T01:00:00.000Z'
    await createAppointment({
      clinicianId: 'c-boundary-2',
      patientId: 'p1',
      start,
      end: '2026-08-01T01:30:00.000Z',
    })

    const atBoundary = await app.request(
      `/clinicians/c-boundary-2/appointments?to=${encodeURIComponent(start)}`,
    )
    expect(await atBoundary.json()).toHaveLength(1)

    const justBefore = await app.request(
      `/clinicians/c-boundary-2/appointments?to=${encodeURIComponent('2026-08-01T00:59:59.999Z')}`,
    )
    expect(await justBefore.json()).toHaveLength(0)
  })
})

describe('"upcoming" boundary as time advances', () => {
  it('drops an appointment from the upcoming list once its start time is in the past', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-01T00:00:00.000Z'))

    await createAppointment({
      clinicianId: 'c-time',
      patientId: 'p1',
      start: '2026-07-01T01:00:00.000Z',
      end: '2026-07-01T01:30:00.000Z',
    })

    const before = await app.request('/clinicians/c-time/appointments')
    expect(await before.json()).toHaveLength(1)

    // advance past the appointment's start time
    vi.setSystemTime(new Date('2026-07-01T02:00:00.000Z'))

    const after = await app.request('/clinicians/c-time/appointments')
    expect(await after.json()).toHaveLength(0)
  })
})
