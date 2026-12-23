# TMS PostgreSQL schema

```mermaid
erDiagram
    drivers |o--o{ trips : assigned_driver
    vehicles |o--o{ trips : assigned_vehicle
    points ||--o| distribution_centers : specializes_as_dc
    points ||--o| logistics_points : specializes_as_lp
    points ||--o{ routes : start_point
    points ||--o{ routes : end_point
    trips ||--|{ trip_routes : contains
    routes ||--o| trip_routes : belongs_to_trip
    routes ||--o{ route_status_history : records
    trips ||--o{ trip_status_history : records

    users {
        uuid id PK
        varchar first_name
        varchar last_name
        varchar middle_name "nullable"
        varchar phone
        varchar email UK "case-insensitive"
        varchar role "dispatcher or admin; no default"
    }
    drivers {
        text code UK
        uuid id PK
        text first_name
        text last_name
        text middle_name "nullable"
        text phone
        timestamptz archived_at "nullable"
        text status
    }
    vehicles {
        text code UK
        uuid id PK
        text registration_number "unique while current"
        text type
        integer max_weight_kg
        numeric max_volume_m3
        text status
        timestamptz archived_at "nullable"
    }
    points {
        uuid id PK
        text type
    }
    distribution_centers {
        text code UK
        uuid id PK, FK "points.id"
        text name
        text city "NOT NULL"
        text address
        double_precision latitude "nullable pair"
        double_precision longitude "nullable pair"
        timestamptz archived_at "nullable"
        text status
    }
    logistics_points {
        text code UK
        uuid id PK, FK "points.id"
        text name
        text city "NOT NULL"
        text address
        double_precision latitude "nullable pair"
        double_precision longitude "nullable pair"
        text schedule
        text status
        timestamptz archived_at "nullable"
    }
    routes {
        uuid id PK
        text number UK
        date date
        uuid start_point_id FK
        uuid end_point_id FK
        time start_time
        time end_time
        text status
        text comment "nullable"
    }
    trips {
        uuid id PK
        text number UK
        uuid driver_id FK "nullable"
        uuid vehicle_id FK "nullable"
        timestamptz starts_at
        timestamptz ends_at
        text status
        text comment "nullable"
        timestamptz deleted_at "nullable"
    }
    trip_routes {
        bigint id PK
        uuid trip_id FK
        uuid route_id FK, UK
        integer position "unique per Trip"
    }
    route_status_history {
        bigint id PK
        uuid route_id FK
        text from_status "nullable initial event"
        text to_status
        timestamptz occurred_at
        text author
        text comment "nullable"
    }
    trip_status_history {
        bigint id PK
        uuid trip_id FK
        text from_status "nullable initial event"
        text to_status
        timestamptz occurred_at
        text author
        text comment "nullable"
    }
```

## Database constraints

- Foreign keys use `ON DELETE RESTRICT`. Route–Trip relationships are unique by
  Route and by `(trip_id, position)`; each relationship has a positive position.
- Deferred constraints require at least one Route relationship for each active
  Trip and none for a deleted Trip.
- Trip timestamps must be finite and `ends_at > starts_at`. Active Trips cannot
  overlap for the same Driver or Vehicle. The exclusion constraints use
  half-open `[starts_at, ends_at)` ranges and `btree_gist`.
- Route and Trip statuses are constrained to the persisted status set. Trip resources
  are independently nullable; non-created Trips require both resources. New Trips
  default to created. Exclusion constraints independently protect each non-null
  resource; null does not reserve a resource.
- Trip and Route status-history events reference their current entity and are
  append-only; their occurred-at timestamps use `timestamptz`.
- Point IDs are shared between `points` and their specialized table. Deferred
  constraints require exactly one specialization matching `points.type`.
- Route endpoints reference `points.id`. Route acceptance times are minute
  precision; seconds must be zero.
- Vehicle registration is case-insensitively unique among non-archived records; Driver phone numbers
  may be shared.
- Coordinate pairs are both null or both present, with latitude in [-90, 90]
  and longitude in [-180, 180].

## User constraints

Users have no relationships yet. The `users_role` CHECK permits only `dispatcher`
and `admin`; `role` has no default and must be supplied explicitly. Role does not
define permissions. All columns except `middle_name` are `NOT NULL`.
The `users_email_unique` expression index on `lower(email)` enforces
case-insensitive uniqueness, including concurrent writes. The application trims
and lowercases email and rejects blank required strings; SQL does not validate
name, phone or email content. Phone numbers are not unique. Use `UsersRepository.create` for
application writes; direct SQL/ORM writes bypass normalization and validation.

## Directory constraints

- Each table generates `code` from its own non-cycling sequence. The column is
  `NOT NULL` and unique across all rows, including archived records.
- `status` is `NOT NULL` with no default. A CHECK permits only `available` and
  `unavailable`.
- Applying or reverting the directory migration requires all four tables to be
  empty, including archived records.

Vehicle capacities are nonnegative. Weight uses PostgreSQL `integer` (up to
2147483647 kg). Volume uses finite `numeric`, including fractional values.
Registration numbers are trimmed before persistence, including existing archived records.
A database CHECK enforces trimmed nonblank numbers. The active registration index
uses `lower(registration_number)`. The normalization migration refuses blank numbers
or active duplicates after trimming and case folding before changing any rows.
Rollback removes the CHECK but cannot restore removed whitespace.
The vehicle constraints migration stops on existing negative capacities or
case-insensitive active registration duplicates, leaving records unchanged.
## Trip resource migration

`1799280000000-TripResourceAssignment` drops the two resource NOT NULL constraints,
changes the status default to `created`, and requires resources for advanced
statuses. Existing Trip rows, memberships and histories are preserved. Exclusion
constraints and foreign keys remain in place. Rollback refuses to proceed while
any resource is null; it never deletes planned Trips or fabricates assignments.
