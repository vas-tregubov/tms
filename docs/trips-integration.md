# Trips integration

Implements the dispatcher Trip slice from #251 / #189 / #127. The branch is based
on `feature/route-api-integration` (PR #247); after that PR merges, the developer
rebases this branch on `develop` before opening its PR. The minimal read-only
Drivers/ Vehicles prerequisites are included; full directory CRUD remains #250.

## Approved behavior

- Input/display zone: `Europe/Moscow`, independent of the browser or server zone.
- The existing form accepts start and end dates plus minute times, supporting
  overnight and multi-day Trips. HTTP uses explicit-offset `startsAt`/`endsAt`;
  PostgreSQL stores finite `timestamptz` with the end strictly after the start.
- Date filters select the local start date. Reservations use `[start,end)`, so
  adjacent bookings are allowed. Completed Trips still reserve their interval.
- Creation atomically writes an assigned Trip, ordered Route memberships,
  immutable assignment snapshots, Route statuses and actual status events.
- One Route has at most one current assignment. Released rows are retained;
  this slice exposes no release or reassignment command.
- Only a non-completed Trip's comment may be patched. Omission retains it;
  null clears it. Well-formed but unapproved changes return 409 without writes;
  unknown fields return 400. DELETE/manual transitions are not implemented.
- Snapshots retain Route ID, number, date, typed point IDs/names, window and note.
  Later source edits do not change these facts. Current Route status is read live.
  Driver/Vehicle snapshots are not introduced without an approved requirement.
- History contains recorded events only. `System` identifies automatic server
  operations while authentication is out of scope. No historical events are
  fabricated; Route creation's initial event is not implemented in this slice.

## Endpoints

| Method | Path                             | Purpose                                                   |
| ------ | -------------------------------- | --------------------------------------------------------- |
| GET    | `/api/drivers`, `/api/vehicles`  | Real paginated directory reads for existing selects       |
| GET    | `/api/trips`                     | Paginated server filtering/search and summary projections |
| POST   | `/api/trips`                     | Atomic Trip and ordered Route assignment                  |
| GET    | `/api/trips/:id`                 | Persisted document and historical Route projections       |
| PATCH  | `/api/trips/:id`                 | Approved comment changes only                             |
| GET    | `/api/trips/:id/status-history`  | Recorded Trip events                                      |
| GET    | `/api/routes/:id/status-history` | Recorded assignment events for linked Routes              |

Frontend Trip server state lives in RTK Query. Draft IDs/order and form fields
stay local; validation, conflict and network failures retain the draft for retry.
The Route selector paginates on the server and retains selections across pages.
Directory selects load all pages rather than silently dropping later records.
The linked real Route Details uses the existing GET API. Legacy non-UUID Route
Create/Edit demo flows remain separate; this task does not migrate their writes.
Editing a real Route is disabled until those forms use real point references.

## Local setup

Configure the existing PostgreSQL connection in ignored `backend/.env`, then:

```bash
npm --prefix backend run build
npm --prefix backend run migration:show
npm --prefix backend run migration:run
npm --prefix backend run start:dev
```

The new migrations add Driver/Vehicle tables and Trip-related tables. The Trip
migration installs the trusted `btree_gist` extension in `public`. The database
role must be allowed to install it, or an administrator installs it first.
Schema synchronization and automatic migration execution remain disabled.
Existing real directory records must be imported/populated by the operator;
the application does not seed fake Drivers or Vehicles automatically.

Frontend development defaults to `/api`, proxied by Vite to port 3000:

```bash
npm --prefix frontend run dev
```

For a separate backend origin, copy `frontend/.env.example` to
`frontend/.env.local` and set `VITE_API_BASE_URL` before starting/building.
Production should route `/api` to the backend or configure its permitted origin.

## Verification

```bash
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend test -- --runInBand
DB_NAME=tms_test npm --prefix backend run test:e2e -- --runInBand
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```

Real browser/API/PostgreSQL smoke (supply the test server's DB connection variables):

```bash
DB_NAME=tms_test TRIP_SMOKE=1 VITE_API_BASE_URL=http://127.0.0.1:55441/api \
  npm --prefix frontend run test:e2e -- trip-create.spec.ts
```

The smoke server refuses any database name other than `tms_test`, owns a random
schema, runs actual migrations, and seeds only that schema. It listens on
loopback port 55441 and removes its schema on shutdown; existing test/dev tables
are not truncated. The test uses no HTTP interception: it creates a multiday Trip,
reloads Details and List, updates a comment, follows real Route links and checks
assignment/time conflicts. CI runs it with PostgreSQL 17 in the backend job.

Rollback checks must use a disposable test database and reviewed `down` methods.
Rollback deliberately retains `btree_gist`, which may serve other schemas.

## Review record

Reviewed against the Route integration base, including affected callers and the
OpenAPI/domain/ERD contracts. No unresolved blocker or important finding remains
in the implemented scope.

| Category                      | Result and evidence                                                                                                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and correctness         | Checked: approved endpoints, multi-day Moscow conversion, ordered atomic assignment, conflicts, comment-only PATCH and history retention. PostgreSQL integration and browser tests passed.                                                         |
| Architecture and API          | Checked: Controller → Service → Repository, FSD public APIs/type-only entity relations, RTK Query ownership, explicit HTTP projections and updated contracts.                                                                                      |
| Readability and conventions   | Checked: existing controls/tokens reused, import conventions and formatting aligned; both projects pass lint and typecheck.                                                                                                                        |
| UI behavior and accessibility | Checked: labels, validation focus, existing modal keyboard/focus behavior, loading, retry, cross-page selection and draft retention. Component/browser scenarios and 36 existing Storybook control states passed.                                  |
| Security                      | Checked: UUID/query/body validation through the global pipe; parameterized SQL; server-resolved actor/status; unapproved writes rejected; React text rendering; safe error projections and configuration. No exploitable issue found in this diff. |
| Dependencies and secrets      | Checked: no dependency versions or lockfiles changed; fixtures are isolated and test credentials are disposable. No new application secret found. A new advisory audit was not performed.                                                          |
| Database access and resources | Checked: paginated lists, batched Route counts, sorted transaction locks, database uniqueness/exclusion constraints, test schema/connection cleanup. No demonstrated regression found; production load/heap profiling was not performed.           |
| Design fidelity               | Not applicable: no new screen or Figma comparison requested. Reused the existing forms, tables and modal.                                                                                                                                          |
| Identity and roles            | Not applicable to this slice: authentication/authorization remains explicitly outside scope; deployment access controls were not verified.                                                                                                         |

Local verification: backend unit tests **11 passed**, PostgreSQL integration tests
**142 passed** across six suites, frontend tests **133 passed** across 29 files,
and both production builds passed. Real PostgreSQL browser smoke **1 passed**;
existing Route browser scenarios **2 passed** (Trip smoke is deliberately skipped
in that separate run). Relevant Storybook tests **36 passed** across six files.
The smoke uses an isolated PostgreSQL 17 test database.
CI configuration was updated; a hosted CI run and production migration execution
were not performed locally. No commit, push, merge or PR was made by the agent.
