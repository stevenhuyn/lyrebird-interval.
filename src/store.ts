// In-memory store backing every appointment read and write.
import { randomUUID } from 'node:crypto'
import type { Appointment, Clinician, Patient } from './types.js'

// In-memory store: state lives in these maps for the process lifetime and is lost
// on restart. See the README's "Concurrency" and "Persistence" notes for tradeoffs.
const patients = new Map<string, Patient>()
const clinicians = new Map<string, Clinician>()
const appointments = new Map<string, Appointment>()

/** Clear all stored records — used to isolate tests. */
export function resetStore(): void {
  patients.clear()
  clinicians.clear()
  appointments.clear()
}

/** Create the patient record on first reference (auto-create per the spec). */
function ensurePatient(id: string): void {
  if (!patients.has(id)) patients.set(id, { id, name: `Patient ${id}` })
}

/** Create the clinician record on first reference (auto-create per the spec). */
function ensureClinician(id: string): void {
  if (!clinicians.has(id)) clinicians.set(id, { id, name: `Clinician ${id}` })
}

/** Existing appointment for this clinician overlapping [start, end), if any. */
function findOverlapping(clinicianId: string, start: Date, end: Date): Appointment | undefined {
  // Overlap: `start < other.end && end > other.start`; touching endpoints is allowed.
  // Compare parsed `Date` instants, not raw ISO strings (only sound at one offset).
  for (const appt of appointments.values()) {
    if (appt.clinicianId !== clinicianId) continue
    if (start < new Date(appt.end) && end > new Date(appt.start)) {
      return appt
    }
  }
  return undefined
}

export type CreateAppointmentResult =
  | { ok: true; appointment: Appointment }
  | { ok: false; conflict: Appointment }

/** Book an appointment unless the clinician's slot is already taken. */
export function createAppointmentIfAvailable(input: {
  clinicianId: string
  patientId: string
  start: Date
  end: Date
}): CreateAppointmentResult {
  // Check + insert run in one synchronous pass (no `await`), so Node can't interleave
  // two calls — atomic within one process; across processes you'd need a shared lock.
  const conflict = findOverlapping(input.clinicianId, input.start, input.end)
  if (conflict) {
    return { ok: false, conflict }
  }

  ensureClinician(input.clinicianId)
  ensurePatient(input.patientId)

  const appointment: Appointment = {
    id: randomUUID(),
    clinicianId: input.clinicianId,
    patientId: input.patientId,
    start: input.start.toISOString(),
    end: input.end.toISOString(),
    createdAt: new Date().toISOString(),
  }
  appointments.set(appointment.id, appointment)
  return { ok: true, appointment }
}

/** List upcoming appointments across all clinicians, optionally ranged and paged. */
export function listAppointments(
  from?: Date,
  to?: Date,
  limit?: number,
  offset?: number,
): Appointment[] {
  // With no `from`, the lower bound is "now": listings show only upcoming
  // appointments (start >= now), per the spec.
  const lowerBound = from ?? new Date()
  let result = [...appointments.values()]
    .filter((a) => new Date(a.start) >= lowerBound && (!to || new Date(a.start) <= to))
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
  if (offset) result = result.slice(offset)
  if (limit !== undefined) result = result.slice(0, limit)
  return result
}

/** Like listAppointments, narrowed to a single clinician. */
export function listAppointmentsForClinician(
  clinicianId: string,
  from?: Date,
  to?: Date,
): Appointment[] {
  return listAppointments(from, to).filter((a) => a.clinicianId === clinicianId)
}
