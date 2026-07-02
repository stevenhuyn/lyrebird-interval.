# Notes

## Store overlap-check performance

Benchmarked `createAppointmentIfAvailable` / `findOverlapping` directly (no HTTP/Zod).

- **O(N) in _total_ store size.** `findOverlapping` scans the whole map; the
  `clinicianId` filter is inside the loop, not an index. ~230 ns/appt, flat.
  - 1 clinician: N=1k → 0.22 ms, N=10k → 2.7 ms, N=20k → 4.6 ms.
- **Scan is global, not per-clinician.** Same N=20k, appointments spread over 1000
  clinicians → 180 µs (25× faster) but _still grows with total N_. A clinician with
  zero appointments still pays for everyone else's.
- **Cost is `new Date()` parsing.** Spread case skips the Date compares → ~5 ns/appt
  (~45× cheaper). Storing epoch numbers instead of re-parsing ISO strings kills most.
- **`listAppointments()` returning all N:** 11 ms at N=20k (filter + sort + full array).

Verdict: fine at realistic scale (hundreds–low thousands); bites at ~10k+ total with a
hot clinician. Fixes, cheapest first: (1) index `Map<clinicianId, Appointment[]>`,
(2) store `startMs`/`endMs` numbers, (3) per-clinician sorted-by-start + binary search.

## Listing limits (TODO)

- Admin `GET /appointments` has `limit`/`offset` but **no default and no max** → a
  missing param returns everything. Add default ~50–100, hard max ~1000 (400 over max).
- Clinician `GET /clinicians/{id}/appointments` has **no pagination at all**.
- Caveat: `limit` is applied _after_ filter+sort, so it bounds payload, not compute.
  Making it cheap needs the per-clinician index above.
