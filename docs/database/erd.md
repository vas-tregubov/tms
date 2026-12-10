# TMS PostgreSQL schema

```mermaid
erDiagram
    drivers ||..o{ trips : assigned_driver
    vehicles ||..o{ trips : assigned_vehicle
    points ||--o| distribution_centers : specializes_as_dc
    points ||--o| logistics_points : specializes_as_lp
    points ||..o{ routes : start_point
    points ||..o{ routes : end_point
    trips ||..o{ trip_routes : retains_memberships
    routes ||..o{ trip_routes : retains_assignments
    routes ||..o{ route_status_history : records
    trips ||..o{ trip_status_history : records

    drivers {
        uuid id PK
        text first_name
        text last_name
        text middle_name "nullable"
        text phone "unique while current"
        timestamptz archived_at "nullable"
    }
    vehicles {
        uuid id PK
        text registration_number "unique while current"
        text type
        integer max_weight_kg
        numeric max_volume_m3
        text status "no exhaustive enum"
        timestamptz archived_at "nullable"
    }
    points {
        uuid id PK
        text type "distribution-center or logistics-point"
    }
    distribution_centers {
        uuid id PK, FK "points.id"
        text name
        text address
        double_precision latitude "nullable pair"
        double_precision longitude "nullable pair"
        timestamptz archived_at "nullable"
    }
    logistics_points {
        uuid id PK, FK "points.id"
        text name
        text address
        double_precision latitude "nullable pair"
        double_precision longitude "nullable pair"
        text schedule
        text status "no exhaustive enum"
        timestamptz archived_at "nullable"
    }
    routes {
        uuid id PK
        text number UK
        date date
        uuid start_point_id FK "points.id"
        uuid end_point_id FK "points.id"
        time start_time "end-point acceptance window"
        time end_time "end-point acceptance window"
        text status
        text comment "nullable"
        jsonb start_point_snapshot
        jsonb end_point_snapshot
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
        jsonb driver_snapshot
        jsonb vehicle_snapshot
        timestamptz deleted_at "nullable erroneous Trip tombstone"
    }
    trip_routes {
        bigint id PK
        uuid trip_id FK
        uuid route_id FK "unique current assignment"
        integer position "unique current position per Trip"
        timestamptz assigned_at
        text assigned_by
        timestamptz released_at "nullable"
        text released_by "nullable"
        text release_reason "nullable"
        jsonb route_snapshot "immutable assignment facts"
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

## Constraints

- Columns are `NOT NULL` unless marked nullable. All FKs reference the parent's
  `id` with `ON DELETE RESTRICT`; business history is not cascade-deleted.
- Independent UUID PKs default to `gen_random_uuid()`; bigint PKs are generated
  identities. Distribution Center and Logistics Point IDs are shared PK/FKs to
  `points.id`, not separately generated UUIDs.
  Nullable archive, deletion, release and comment fields default to null.
  Other defaults are listed below; unlisted columns have none.
- Route and Trip numbers are generated independently, immutable and never reused.
  The `MR-` / `TR-` format has no six-digit lifetime limit.
- Required Driver names/phone, Vehicle registration/type/status and point
  names/addresses must be nonblank. Names and addresses are not unique.
- Driver phone and Vehicle registration are unique only where `archived_at IS NULL`.
  This applies to canonical stored values; normalization is not yet approved.
- Coordinates are both null or both present: latitude in [-90, 90], longitude
  in [-180, 180]. Vehicle capacities must be finite; units are integer kg and
  decimal m³. Capacity bounds and volume scale are not yet approved.
- `points.id` is the global point identity. `points.type` is restricted to
  `distribution-center` or `logistics-point`. Each point must have exactly one
  specialized row in the matching table, using the same ID.
- Shared PK/FKs prevent duplicate and orphan specialized rows. Deferred constraint
  triggers enforce exactly one specialization matching `points.type` at commit.
  Statement-level TRUNCATE triggers reject missing specializations; related
  tables may be cleared together in one consistent TRUNCATE operation.
- Each Route has non-null `start_point_id` and `end_point_id` FKs to `points.id`.
  Either endpoint may be either point type; Routes do not store the point type
  or reference specialized tables directly.
- Route times are minute-precision `time(0) without time zone`, seconds zero,
  hours 00–23: the acceptance/service window at the end point, not travel times.
  No start/end ordering constraint is approved for Route windows.
- Route/Trip statuses and history status values are limited to `created`,
  `assigned`, `intransit`, `completed`. Route status defaults to `created`;
  Trip status defaults to `assigned`. Vehicle/Logistics Point statuses have
  no approved exhaustive enum or default.
- Trip timestamps must be finite with `ends_at > starts_at`. Non-deleted Trips
  must not overlap for the same Driver or Vehicle, including completed Trips.
  The approved boundary convention is half-open `[starts_at, ends_at)`;
  a deleted erroneous Trip no longer reserves its interval.
- Except for `trip_routes.route_snapshot`, snapshot columns in the diagram remain
  proposals, not approved capture or retention policies. Proposed snapshot values
  are JSON objects, not null or arrays. Route data used at Trip assignment must
  remain historically fixed for that Trip. The implemented assignment snapshot
  is stored in `trip_routes.route_snapshot`: Route ID, number, date, typed point
  IDs/names, acceptance window and comment. Driver/Vehicle snapshot columns and
  Route-level directory snapshots in the diagram remain unimplemented proposals.
- Completed Routes cannot be changed/deleted; completed Trips cannot be changed,
  logically deleted or recomposed. Archive/tombstone eligibility and retention
  policies remain proposals; `deleted_at` is not a domain status.

## Assignments and history

- Route ↔ Trip is N:M over assignment history. A Route has at most one unreleased
  assignment. A non-deleted Trip has at least one; a deleted Trip has none.
- Current assignments have `released_at IS NULL` and are ordered by positive
  `position`. UNIQUE `(route_id)` and `(trip_id, position)` apply only to current
  rows. Positions need not be contiguous; `(trip_id, route_id)` is not globally
  unique because a Route may leave and later return to the same Trip.
- Completion leaves membership unreleased, preserving the completed composition.
  Detach closes a row; transfer closes it and adds another. Closed rows are
  retained unchanged; reordering is not a full reorder audit.
- `assigned_at` defaults to `clock_timestamp()`. Release timestamp/actor/reason
  are all null or all present, and `released_at >= assigned_at` when present.
- Successful Trip creation assigns its selected unassigned `created` Routes and
  the Trip to `assigned`. Transfer sets assignment status to `assigned`; release
  of a not-yet-started Route restores `created`. Unapproved in-progress release
  or transfer cases are rejected; completed Routes cannot be moved.
- Status histories are append-only server facts; `from_status IS NULL` marks an
  initial event, and `occurred_at` defaults to `clock_timestamp()`. Route status
  changes do not automatically derive Trip status.
- `author`, `assigned_by`, `released_by` are server-resolved display labels,
  not client-supplied identities or authentication FKs. No permanent
  Driver ↔ Vehicle relationship exists.

## Implemented Trip policy

Trip inputs and date filters use `Europe/Moscow`; the API exchanges `startsAt`
and `endsAt` with offsets. Multi-day intervals are supported. Database exclusion
constraints, using `btree_gist`, protect Driver/Vehicle intervals. A partial unique
index protects each current Route assignment. Deferred constraints require a
nonempty current composition for every non-deleted Trip. Assignment snapshots
and capture metadata are immutable; status histories are append-only.

Trip creation writes the document, ordered memberships, Route statuses and actual
history in one transaction. The automatic actor is `System` until an authenticated
dispatcher exists. Only comment PATCH is exposed, and completed Trips reject it.
Reassignment, release, scheduling edits, DELETE and manual status transitions are
not exposed. Driver/Vehicle eligibility by status and archival policies remain
open; directory reads omit archived records but invent no status enum/default.
