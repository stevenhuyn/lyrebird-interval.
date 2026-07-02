// Tests that the OpenAPI document and Swagger UI are served.
import { describe, expect, it } from 'vitest'
import { app } from '../app.js'

describe('OpenAPI documentation', () => {
  it('serves a valid OpenAPI document at /doc', async () => {
    const res = await app.request('/doc')
    expect(res.status).toBe(200)

    const doc = await res.json()
    expect(doc.openapi).toBe('3.0.0')
    expect(doc.paths).toHaveProperty('/appointments')
    expect(doc.paths).toHaveProperty('/clinicians/{id}/appointments')
  })

  it('serves the Swagger UI at /ui', async () => {
    const res = await app.request('/ui')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/html/)
  })
})
