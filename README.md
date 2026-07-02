# Clinic Appointment System Backend

Small RESTful API (Hono + Zod, in-memory store) for booking clinic appointments.

## Requirements

- Node.js 20+
- [pnpm](https://pnpm.io/)

## Dev container

Or skip local setup and open the repo in the included
[VS Code dev container](https://code.visualstudio.com/docs/devcontainers/containers)
(`.devcontainer/`), which provisions Node and the toolchain for you.

## Run

```bash
pnpm install
pnpm dev      # http://localhost:3000
pnpm test
```

Swagger UI at `/ui`, OpenAPI doc at `/doc`. State is in-memory (empty on restart).
Built run: `pnpm build && pnpm start`.

## Podman / Docker (untested)

```bash
docker build -t clinic-appointments .      # or: podman build ...
docker run -p 3000:3000 clinic-appointments
```

## Endpoints

| Method | Path                            | Description                              |
| ------ | ------------------------------- | ---------------------------------------- |
| POST   | `/appointments`                 | Create an appointment                    |
| GET    | `/appointments`                 | Admin: list all upcoming appointments    |
| GET    | `/clinicians/{id}/appointments` | List a clinician's upcoming appointments |

`GET /appointments` is admin-only — pass `X-Role: admin` or `?role=admin` (header wins).

## Example requests

```bash
# Create (201). A second overlapping booking for the same clinician returns 409.
curl -X POST http://localhost:3000/appointments \
  -H 'Content-Type: application/json' \
  -d '{"clinicianId":"clinician-1","patientId":"patient-1","start":"2026-07-01T10:00:00Z","end":"2026-07-01T10:30:00Z"}'

# Clinician's upcoming appointments (optional from/to)
curl 'http://localhost:3000/clinicians/clinician-1/appointments?from=2026-07-01T00:00:00Z&to=2026-07-31T00:00:00Z'

# Admin: list all upcoming (with paging)
curl -H 'X-Role: admin' 'http://localhost:3000/appointments?limit=20&offset=0'
```

## Design notes

- **Validation** — Zod validates body + query; a `defaultHook` flattens errors to `{ error }`.
- **Overlap** — conflict when `start < other.end && end > other.start`; touching endpoints is allowed.
- **Concurrency** — check + insert run in one synchronous pass (no `await`), so they're atomic within a single process; no shared lock across processes.
- **Persistence** — plain in-memory `Map`s: lost on restart, single-process only; swap `store.ts` for SQLite/Postgres to scale.
- **Auto-create** — unknown clinician/patient ids are created on first reference.
- **Listing default** — no `from`/`to` ⇒ `start >= now`; `limit`/`offset` page the admin list.
- **Roles** — header/query simulation, not real auth.
- **Deps** — Hono + Zod + `@hono/zod-openapi` (one schema = validation + types + OpenAPI); no DB/native deps.
