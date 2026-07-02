// Shared OpenAPIHono factory that normalises validation errors to one shape.
import { OpenAPIHono } from '@hono/zod-openapi'

/** OpenAPIHono whose validation failures (400) collapse to the `{ error }` shape. */
export function createApp() {
  return new OpenAPIHono({
    defaultHook: (result, c) => {
      if (result.success) return
      const message = result.error.issues
        .map((issue) =>
          issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
        )
        .join('; ')
      return c.json({ error: message }, 400)
    },
  })
}
