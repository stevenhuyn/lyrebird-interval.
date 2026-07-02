// Tests that concurrent requests can't double-book the same slot.
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '../app.js'
import { resetStore } from '../store.js'
import { createAppointment, future } from './helpers.js'

async function listForClinician(clinicianId: string) {
  const res = await app.request(`/clinicians/${clinicianId}/appointments`)
  return res.json()
}

beforeEach(() => {
  resetStore()
})

describe('concurrent appointment creation', () => {
  it('only lets one of many simultaneous requests for the same overlapping slot win', async () => {
    const clinicianId = 'concurrent-clinician-1'
    const requests = Array.from({ length: 20 }, (_, i) =>
      createAppointment({
        clinicianId,
        patientId: `patient-${i}`,
        // every request targets an overlapping window, slightly offset so they're not byte-identical
        start: future(60 + i),
        end: future(120 + i),
      }),
    )

    const responses = await Promise.all(requests)
    const statuses = responses.map((r) => r.status)

    expect(statuses.filter((s) => s === 201)).toHaveLength(1)
    expect(statuses.filter((s) => s === 409)).toHaveLength(19)

    // the clinician's own schedule agrees with the HTTP responses: exactly one appointment persisted
    expect(await listForClinician(clinicianId)).toHaveLength(1)
  })

  it('lets simultaneous requests for non-overlapping back-to-back slots all succeed', async () => {
    const clinicianId = 'concurrent-clinician-2'
    const slotCount = 10
    const requests = Array.from({ length: slotCount }, (_, i) =>
      createAppointment({
        clinicianId,
        patientId: `patient-${i}`,
        start: future(60 * (i + 1)),
        end: future(60 * (i + 2)),
      }),
    )

    const responses = await Promise.all(requests)
    const statuses = responses.map((r) => r.status)

    expect(statuses.every((s) => s === 201)).toBe(true)

    const stored = await listForClinician(clinicianId)
    expect(stored).toHaveLength(slotCount)
    // no duplicate ids snuck in despite concurrent writes
    expect(new Set(stored.map((a: { id: string }) => a.id)).size).toBe(slotCount)
  })

  it('does not let concurrent requests for different clinicians interfere with each other', async () => {
    const requests = Array.from({ length: 10 }, (_, i) =>
      createAppointment({
        clinicianId: `independent-clinician-${i}`,
        patientId: 'shared-patient',
        start: future(60),
        end: future(90),
      }),
    )

    const responses = await Promise.all(requests)
    expect(responses.every((r) => r.status === 201)).toBe(true)

    for (let i = 0; i < 10; i++) {
      expect(await listForClinician(`independent-clinician-${i}`)).toHaveLength(1)
    }
  })

  it('keeps the winner consistent even under a larger burst on one exact slot', async () => {
    const clinicianId = 'concurrent-clinician-burst'
    const start = future(60)
    const end = future(90)
    const burstSize = 50

    const responses = await Promise.all(
      Array.from({ length: burstSize }, (_, i) =>
        createAppointment({ clinicianId, patientId: `patient-${i}`, start, end }),
      ),
    )

    const created = responses.filter((r) => r.status === 201)
    const conflicted = responses.filter((r) => r.status === 409)

    expect(created).toHaveLength(1)
    expect(conflicted).toHaveLength(burstSize - 1)
    expect(await listForClinician(clinicianId)).toHaveLength(1)
  })
})
