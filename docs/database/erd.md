# TMS PostgreSQL schema

```mermaid
erDiagram
    drivers ||--o{ trips : assigned_driver
    vehicles ||--o{ trips : assigned_vehicle
    points ||--o| distribution_centers : specializes_as_dc
    points ||--o| logistics_points : specializes_as_lp
    points ||--o{ routes : start_point
    points ||--o{ routes : end_point
    trips ||--|{ trip_routes : contains
    routes ||--o| trip_routes : belongs_to_trip
    routes ||--o{ route_status_history : records
    trips ||--o{ trip_status_history : records

    drivers {
        text code UK "server-generated, immutable"
        uuid id PK
        text first_name
        text last_name
        text middle_name "nullable"
        text phone
        timestamptz archived_at "nullable"
        text status "available or unavailable; no default"
    }
    vehicles {
        text code UK "server-generated, immutable"
        uuid id PK
        text registration_number "unique while current"
        text type
        integer max_weight_kg
        numeric max_volume_m3
        text status "available or unavailable; no default"
        timestamptz archived_at "nullable"
    }
    points {
        uuid id PK
        text type
    }
    distribution_centers {
        text code UK "server-generated, immutable"
        uuid id PK, FK "points.id"
        text name
        text city "required, nonblank"
        text address
        double_precision latitude "nullable pair"
        double_precision longitude "nullable pair"
        timestamptz archived_at "nullable"
        text status "available or unavailable; no default"
    }
    logistics_points {
        text code UK "server-generated, immutable"
        uuid id PK, FK "points.id"
        text name
        text city "required, nonblank"
        text address
        double_precision latitude "nullable pair"
        double_precision longitude "nullable pair"
        text schedule
        text status "available or unavailable; no default"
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
        uuid driver_id FK
        uuid vehicle_id FK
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
- Route and Trip statuses are constrained to the persisted status set.
- Trip and Route status-history events reference their current entity and are
  append-only; their occurred-at timestamps use `timestamptz`.
- Point IDs are shared between `points` and their specialized table. Deferred
  constraints require exactly one specialization matching `points.type`.
- Route endpoints reference `points.id`. Route acceptance times are minute
  precision; seconds must be zero.
- Vehicle registration is unique among non-archived records; Driver phone numbers
  may be shared.
- Coordinate pairs are both null or both present, with latitude in [-90, 90]
  and longitude in [-180, 180].

## Directory model

- Directory `code` is separate from the internal UUID. Each table has its own
  non-cycling bigint sequence and formatting function, following Route/Trip numbers.
- Prefixes are `РЦ-`, `ЛТ-`, `В-`, `ТС-`; numeric parts have at least four digits
  and grow beyond 9999. Unique constraints cover archived rows as well.
- `status` is `NOT NULL`, has no default, and has a CHECK allowing only `available`
  and `unavailable`. It is independent of `archived_at` and resource reservations.
- Both point directories have a required nonblank `city` text column.
- UUIDs, point specializations, foreign keys, archival data and status history
  retain their existing meaning. No availability-based assignment rules are added.
- A single transactional migration requires empty directory tables in both up and
  down directions. It refuses populated tables without deleting or changing records.
  There is no intermediate schema or legacy-data backfill.
