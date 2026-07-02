// Test helpers for exercising the app over HTTP.
import { app } from '../app.js'

/** ISO timestamp N minutes from now, for future-dated bookings. */
export const future = (minutesFromNow: number) =>
  new Date(Date.now() + minutesFromNow * 60_000).toISOString()

/** POST a JSON body to /appointments and return the raw response. */
export function createAppointment(body: unknown) {
  return app.request('/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
