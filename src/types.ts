// Shared domain types for patients, clinicians, and appointments.

export type Role = 'patient' | 'clinician' | 'admin'

export interface Patient {
  id: string
  name: string
}

export interface Clinician {
  id: string
  name: string
}

export interface Appointment {
  id: string
  clinicianId: string
  patientId: string
  start: string
  end: string
  createdAt: string
}
