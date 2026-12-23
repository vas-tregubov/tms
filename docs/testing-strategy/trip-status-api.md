# Trip Status API verification (#274)

## Behavior and HTTP contract

- `POST /api/trips`: a nonempty ordered Route selection and valid UTC interval
  remain required. `driverId` and `vehicleId` are independently optional/nullable.
  Both present gives `assigned`; otherwise `created`. Selected Routes become
  `assigned` in either case. Every supplied resource is reserved independently.
- `PATCH /api/trips/{id}`: omission retains a resource; null clears it. Before
  execution, both present gives `assigned`; otherwise `created`. This includes
  automatic `assigned` to `created` when clearing a resource. Ordinary edits after
  execution starts return `409 TRIP_STARTED`.
- `PATCH /api/trips/{id}/status`: `{ "status": "intransit" }` starts an assigned
  Trip with both resources. `{ "status": "completed" }` completes an intransit
  Trip only when all related Routes are completed. Returns the Trip with HTTP 200.
  Invalid transitions return `409 INVALID_STATUS_TRANSITION`; incomplete Routes
  return `409 ROUTES_NOT_COMPLETED`. Unknown statuses/fields return 400; unknown
  Trip UUIDs return 404. Repeating the current status returns 200 without writes.
- No execution status propagation occurs between Trips and Routes. Route
  execution transitions remain outside this task. The current backend does not
  implement the separate Route status operation; completion success is tested
  using isolated database fixtures with completed Routes.
- Every actual Trip status change and initial status is recorded atomically in
  the existing history, using `System` and database UTC timestamps. Failed history
  insertion rolls back resources, Trip/Route changes and relationships together.

## Migration

`1799280000000-TripResourceAssignment` preserves existing records, foreign keys,
interval constraints, exclusion constraints, memberships and histories. It makes
resources nullable, sets the status default to `created`, and adds a CHECK that
advanced statuses require both resources. Rollback fails if any resource is null;
it does not discard planned Trips. The developer applies migrations manually
following the README. Verification uses only random schemas in `tms_test`.

## Automated verification

From the repository root, use your local PostgreSQL test role:

```bash
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend test -- --runInBand
npm --prefix backend run build
DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=your_test_role DB_NAME=tms_test npm --prefix backend run test:e2e -- --runInBand

git diff --check
```

For only this feature's HTTP and migration tests, append
`trips-http trip-migration` to the E2E command. Tests verify optional resources,
independent conflicts, concurrent bookings and assignment, idempotent concurrent
transitions, editing versus start, completion prerequisites, independent Route
statuses, history-failure rollback and legacy-data migration/rollback safety.

Verified for this change: backend lint/typecheck/build, 51 unit tests and 233 E2E
tests; frontend lint/typecheck/build and 302 tests; actual loopback HTTP smoke;
`git diff --check`. These initial frontend checks preceded integration and used non-null fixtures.
Frontend integration verification is recorded below. Production-scale load tests
were not run.

## Manual HTTP checks

Start the existing isolated smoke server; it seeds test directories and Routes,
uses a random schema, binds to loopback and registers schema cleanup on
SIGINT/SIGTERM. Let cleanup finish when stopping the server:

```bash
DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=your_test_role DB_NAME=tms_test npm --prefix backend run test:smoke:serve
```

In a second terminal, obtain fixture IDs:

```bash
curl -s http://127.0.0.1:55441/api/routes
curl -s http://127.0.0.1:55441/api/drivers
curl -s http://127.0.0.1:55441/api/vehicles
```

Replace the ID placeholders with those returned above. Save the created Trip ID:

```bash
curl -i -X POST http://127.0.0.1:55441/api/trips -H 'Content-Type: application/json' -d '{"startsAt":"2026-12-10T22:00:00Z","endsAt":"2026-12-12T06:00:00Z","routeIds":["<route-id>"]}'
curl -i -X PATCH 'http://127.0.0.1:55441/api/trips/<trip-id>' -H 'Content-Type: application/json' -d '{"driverId":"<driver-id>","vehicleId":"<vehicle-id>"}'
curl -i -X PATCH 'http://127.0.0.1:55441/api/trips/<trip-id>' -H 'Content-Type: application/json' -d '{"driverId":null}'
curl -i -X PATCH 'http://127.0.0.1:55441/api/trips/<trip-id>' -H 'Content-Type: application/json' -d '{"driverId":"<driver-id>"}'
curl -i -X PATCH 'http://127.0.0.1:55441/api/trips/<trip-id>/status' -H 'Content-Type: application/json' -d '{"status":"intransit"}'
curl -i -X PATCH 'http://127.0.0.1:55441/api/trips/<trip-id>/status' -H 'Content-Type: application/json' -d '{"status":"intransit"}'
curl -i -X PATCH 'http://127.0.0.1:55441/api/trips/<trip-id>/status' -H 'Content-Type: application/json' -d '{"status":"completed"}'
curl -s 'http://127.0.0.1:55441/api/trips/<trip-id>/status-history'
```

Expected statuses: `created`, `assigned`, `created`, `assigned`, `intransit`,
`intransit`; completion returns 409 while the fixture Route remains assigned.
The repeated start adds no history event. The automated tests demonstrate
successful completion after all related Route fixtures are completed.

## Review and frontend follow-up

Applied the repository code-review, performance-review and security-review
skills, plus architecture/API guidance required by the code-review skill.

- Checked correctness, HTTP contracts, nullable PATCH validation, transaction
  rollback, locking order, repeat requests and concurrent state changes. Tests
  caught and resolved inherited DTO validation rejecting null on PATCH.
- Checked dependency direction and existing Controller → Service → Repository
  flow; reused the current transaction and HTTP error mechanisms.
- Checked database access and resource lifetime: completion reads/locks Routes
  in one ordered query, with no per-Route query loop. Transactions release locks
  on success/error. Existing indexed memberships and exclusion constraints remain.
  Production-scale latency/load measurements were not performed.
- Checked request IDs, status and resource values through runtime DTO validation
  into parameterized ORM/SQL writes; unknown fields and forged authors are
  rejected. History author/time remain server-controlled. SQL/internal errors
  retain the existing safe HTTP filter. No security finding in the changed scope.
- UI/design, authentication/authorization and dependency changes are outside this
  diff. No frontend files were changed during the initial backend implementation;
  frontend integration is described below.

## Frontend integration

Frontend supports optional resources in create requests and nullable resources in
Trip details/list types. Empty selections submit null; resource selections left
unchanged in the edit dialog are omitted from PATCH. Assigned resources absent
from a refreshed directory remain represented in the edit selector.

The existing status selector uses `PATCH /api/trips/{id}/status` and exposes only
`assigned` to `intransit` or `intransit` to `completed`. There is no client-side
calculation of the persisted status from resource choices. Before creation the
existing status field displays “Определится при сохранении”. Empty resources use
the existing em dash pattern. Buttons/selectors block duplicate and overlapping
edit/status requests. Failed operations retain the current server status and
show localized errors; conflicts refresh server data. A concurrent start disables
saving an already-open edit dialog without discarding its draft.

Status changes refresh subscribed Trip details, lists and the existing timeline.
Resource/composition edits also invalidate Routes. The existing timeline uses the
latest matching recorded event when resources are cleared and reassigned. No
additional history interface or runtime mock operation was added.

Inspected Figma assignment block `315:26038` and status block `315:26658` in the
TMS source file. These blocks show populated assignments and a disabled completed
status selector. Optional/clear selections, the active next-transition option,
pending/error feedback and neutral pre-save status text are minimal adaptations
of the existing Select/Button and empty-value patterns. No new design-system
components, icons or tokens were introduced. A full visual comparison of every
screen/state was not performed.

Run the focused browser tests with the real API and PostgreSQL:

```bash
TRIP_SMOKE=1 VITE_API_BASE_URL=http://127.0.0.1:55441/api DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=your_test_role DB_NAME=tms_test npm --prefix frontend run test:e2e -- trip-create
```

The existing Playwright configuration starts loopback preview and smoke servers.
Tests cover persistence/reload, creation without resources, partial assignment,
automatic statuses, replacement/clearing, starting through the UI, completion
rejection for unfinished Routes and independent Route statuses. Successful Trip
completion is covered by frontend integration responses and backend database
fixtures; there is no approved Route execution endpoint to complete the browser
fixture through HTTP.

Frontend code/security/performance review checked nullable consumers, PATCH
semantics, cache refresh, stale-state conflicts, duplicate requests, encoded IDs,
React text rendering and the existing FSD boundaries. No blocking issue remains
in this scope. RTK Query owns server state; no additional polling, event listeners,
subscriptions or cache layer was introduced. Existing general Trip/Route tags
are reused. Production profiling was not performed. Backend files are unchanged
by the frontend integration.

Frontend integration verification passed: lint, typecheck, production build,
327 Vitest tests across 37 files, and both real API/PostgreSQL Playwright Trip
scenarios. `git diff --check` passed. The frontend suite covers all four resource
combinations, nullable rendering/filtering, assignment/replacement/clearing,
PATCH omission/null, allowed transitions, pending/duplicate actions, conflict and
network errors/retry, existing timeline refresh and Route cache invalidation.
The unchanged backend was previously verified with 51 unit and 233 E2E tests.
