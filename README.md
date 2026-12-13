# TMS

Transport Management System for route planning and delivery operations.

## Current State

Frontend/backend integration is partial: Routes List uses the real API. Route
Details, Create and Edit, and Trips List, Details and Create still use in-memory
mock data; mock changes are lost on reload and are not saved to PostgreSQL.

The backend provides PostgreSQL-backed Routes List, Details, Create and Update
(`GET /api/routes`, `GET /api/routes/:id`, `POST /api/routes`,
`PATCH /api/routes/:id`) with global HTTP validation/error handling.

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

Set `VITE_API_BASE_URL` in `frontend/.env.local` to the backend API base URL
(local example: `http://localhost:3000/api`). This variable is required before
starting or building the frontend; missing configuration stops application startup.
Frontend environment variables are public and must not contain secrets.

With PostgreSQL running and `DB_NAME=tms_dev` configured, build the backend and
apply migrations before starting NestJS. The migration CLI uses the compiled
DataSource, and migrations do not run automatically:

```bash
npm --prefix backend run build
npm --prefix backend run migration:run
```

Run the frontend and backend in separate terminals:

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
