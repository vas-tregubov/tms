# TMS

Transport Management System for route planning and delivery operations.

## Current State

The NestJS backend persists Routes, Trips, Drivers, Vehicles and Distribution
Centers in PostgreSQL and exposes their list, detail, create and update APIs.
A shared Points API provides route point options. Trips support optional resource
assignment, overlap checks, ordered Routes, manual Trip status changes and status
history. Logistics Points persistence exists; its HTTP API is not yet in develop.
Route execution transitions, deletion policies and authentication remain pending.

The frontend uses the real API for Trips and Route lists/details. Route
creation/editing and directory writes still use mocks. Development database setup
and demo seeding are available; see [Project setup](CONTRIBUTING.md#project-setup).

## Stack

- Frontend: React, TypeScript, Vite, Tailwind CSS, React Router, Redux Toolkit,
  RTK Query and Storybook; Vitest and Playwright for testing.
- Backend: NestJS, TypeScript, TypeORM and PostgreSQL 17; Jest and Supertest.
- Tooling: npm, ESLint, Prettier and Husky; GitHub Actions checks frontend and backend.

## Documentation

- [Contributing and Git workflow](CONTRIBUTING.md)
- [Code style](docs/code-style/README.md)
- [Domain model](docs/domain-model.md)
- [Database design and open decisions](docs/database/erd.md)
- [OpenAPI contract](docs/api/openapi.yaml)
- [Design system](docs/design-system/README.md)
