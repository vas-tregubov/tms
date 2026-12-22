# TMS

Transport Management System for route planning and delivery operations.

## Current State

Trips List, Details, Create and editing use the real Nest API and PostgreSQL,
with real Driver, Vehicle and Route IDs. Before execution starts, dispatchers can
edit Trip times, Driver, Vehicle, ordered Routes and comment; resource overlap
and Route assignment conflicts are enforced. Multi-day Trip timestamps use UTC,
and ordered Route relationships persist across reloads. Routes List and real UUID
Details use HTTP; legacy Route Create/Edit demo writes remain mocked.

The backend implements Routes and Trips persistence/APIs, read-only Trip directory
prerequisites, and global HTTP validation/error handling.

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, React Router, Redux Toolkit
  and RTK Query; Storybook, Vitest/React Testing Library and Playwright.
- Backend: NestJS, TypeScript, PostgreSQL and Jest.
- CI: GitHub Actions frontend checks.

## Local Development

From the repository root:

```bash
npm run setup
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env.local
```

Local development requires PostgreSQL 17 with a `tms_dev` database. Update
`backend/.env` with your connection settings. The separate `tms_test` database is
used for backend E2E and configured when preparing the test environment. Keep
credentials out of Git.

Frontend API requests default to `/api`, which the Vite development server
proxies to the backend at `http://localhost:3000`. Set `VITE_API_BASE_URL` in
`frontend/.env.local` when using a different API origin. Frontend environment
variables are public and must not contain secrets.

With PostgreSQL running and `DB_NAME=tms_dev` configured, build the backend and
apply reviewed migrations first. Migrations do not run automatically:

```bash
npm --prefix backend run build
npm --prefix backend run migration:run
```

Frontend development defaults to `/api` with Vite's port-3000 proxy. Configure
`frontend/.env.local` from `.env.example` for a different API origin. The operator
must populate real Driver/Vehicle records; application startup creates no demo data.

The developer runs the frontend and working backend in separate terminals.
Backend HTTP defaults to 127.0.0.1 in all launch modes; HOST explicitly overrides
the address and requires developer approval. Agents run tests and the existing
smoke server against isolated tms_test resources using explicit DB_* parameters,
without reading backend/.env.

```bash
npm --prefix frontend run dev
```

```bash
npm --prefix backend run start:dev
```

## Documentation

- [Contributing and Git workflow](CONTRIBUTING.md)
- [Code style](docs/code-style/README.md)
- [Testing strategy](docs/testing-strategy/README.md)
- [Domain model](docs/domain-model.md)
- [Database design and open decisions](docs/database/erd.md)
- [OpenAPI contract](docs/api/openapi.yaml)
- [Design system](docs/design-system/README.md)
