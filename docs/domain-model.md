# Domain Model

## Distribution Center

- `id`: string
- `name`: string
- `address`: string
- `latitude`: number (optional; paired with longitude)
- `longitude`: number (optional; paired with latitude)

Coordinates are optional for both directory types. Latitude and longitude are
supplied or cleared together; partial pairs are invalid. API responses always
include both fields, using `null` for an absent pair. Latitude is within [-90, 90]
and longitude within [-180, 180]. Coordinate requirement before planning remains
open; no geocoding or real-address validation is implied.

## Logistics Point

- `id`: string
- `name`: string
- `address`: string
- `latitude`: number (optional; paired with longitude)
- `longitude`: number (optional; paired with latitude)
- `schedule`: string
- `status`: string

## Trip

- `id`: string
- `number`: string
- `startsAt`: RFC 3339 timestamp with offset
- `endsAt`: RFC 3339 timestamp with offset, strictly after startsAt
- `routes`: ordered assignment projections of Route snapshots and current statuses
- `driver`: Driver
- `vehicle`: Vehicle
- `status`: TripStatus
- `comment`: string (optional, nullable at API boundary)

Trip `id` is the technical opaque identifier used for routing and lookups.
Trip `number` is its independent business/display number, for example `TR-000123`.
`comment` is an optional Trip note.

## Route

- `id`: string
- `number`: string
- `date`: string
- `startPoint`: DistributionCenter | LogisticsPoint
- `endPoint`: DistributionCenter | LogisticsPoint
- `startTime`: string
- `endTime`: string
- `comment`: string (optional, nullable at API boundary)
- `status`: RouteStatus

`id` is the technical opaque identifier used for routing and lookups.
`number` is the business/display number shown in the UI, for example `MR-000123`.
These values are independent; neither is derived from the other.

## Driver

- `id`: string
- `firstName`: string
- `lastName`: string
- `middleName`: string (optional)
- `phone`: string

Names are not unique. Do not store a duplicate `fullName`; format the name for the
UI from its parts. API responses include `middleName: null` when absent; PATCH
omission retains it and explicit `null` clears it. Search uses all name parts;
the directory sorts by last name, first name, middle name (missing first), then ID.
Phone canonicalization and directory uniqueness input policy remain open.

## Vehicle

- `id`: string
- `registrationNumber`: string
- `type`: string
- `maxWeightKg`: integer (kilograms)
- `maxVolumeM3`: number (cubic metres; fractions allowed)
- `status`: string

Vehicle capacity units are fixed; bounds, volume scale and registration
normalization remain open. Vehicle and Logistics Point statuses remain strings;
`available` and `active` in fixtures are not exhaustive enums.

## Route and Trip Statuses

Both use `created`, `assigned`, `intransit`, `completed`. New Routes are `created`;
new saved Trips and their selected `created` Routes become `assigned` atomically.
The full transition graph is not approved. Trip status is not automatically
derived from Route statuses. Generic UI styles do not own these domain contracts.

## Route Acceptance Window

Route `date` is a calendar date. `startTime` and `endTime` are minute-precision
`HH:mm` boundaries of the vehicle acceptance/service window at the end point,
not departure/arrival times or ETA. Timezone and overnight interpretation remain
open; no duration or start/end ordering rule is inferred.

Route point IDs are globally unique UUIDs from the shared `points` registry. HTTP
`PointReference` uses `{ type, id }`, with the matching type `distribution-center`
or `logistics-point`. Current mock commands use internal directory objects, not
HTTP DTOs; preserve this boundary until transport integration.

## Trip Intervals

Trips support overnight and multi-day intervals. HTTP uses offset-bearing
`startsAt` and `endsAt`; PostgreSQL stores `starts_at` and `ends_at` as finite
`timestamptz`, with `ends_at > starts_at`. Input, display and date filtering use
`Europe/Moscow`. The existing form has start/end calendar dates and minute times;
its adapter resolves them in this zone independently of the browser's zone.
Date filters select the Trip's local start date, not every date it intersects.

Every non-deleted Trip reserves its Driver and Vehicle on `[startsAt, endsAt)`.
Adjacent intervals are allowed; overlapping intervals conflict, including when
the existing Trip is completed. Directory-status eligibility and compatibility
with Route dates/windows remain unapproved.

## Trip Route Composition

A Route has at most one current Trip assignment; a non-deleted Trip has one or
more Routes in execution order. The ordered `routeIds` create input uses technical
IDs. Assignment and status changes occur only after successful Trip persistence,
not while selecting Routes in a local draft.

Route data used at assignment must remain historically fixed for that Trip;
later source Route edits must not rewrite that information. The exact retained
field set is fixed in each `trip_routes.route_snapshot`: Route ID, number, date,
typed point IDs and names, acceptance window and comment. Capture occurs in the
Trip creation transaction under Route locks. The response combines these fixed
facts with the current Route status. Assignment identity, capture metadata and
snapshot cannot be overwritten; closed assignments are retained.

Only comment PATCH on non-completed Trips is approved. Scheduling, resource,
composition, reorder, release and reassignment edits return 409 without writes.
There is no DELETE or manual status-transition endpoint in this slice.

## Status History

Route and Trip history responses contain recorded server facts:

- `status`: the corresponding Route or Trip status;
- `occurredAt`: RFC 3339 timestamp with UTC `Z` or explicit offset;
- `author`: server-resolved display label, not a Driver identity;
- `comment`: optional string, nullable at the API boundary.

Visual timeline states and date formatting are computed in presentation code.
Fixed mock event offsets preserve fictional recorded wall times; they do not
establish the Trip scheduling timezone. Legacy Route presentation preserves
recorded wall time; real Trip presentation uses the approved Moscow zone.

Trip creation records its initial assigned event and selected Routes' assignment
events atomically. Until authentication exists, the server records the automatic
actor as `System`, never a client-supplied dispatcher. Comment PATCH does not
invent a status transition. History reads are paginated and contain only facts;
unknown IDs return 404. Existing Route creation currently does not record initial
history, so Routes without recorded assignment events have empty history. No
backfill fabricates past authors or timestamps. Trip history displays in Moscow;
Route timeline formatting retains its independent existing presentation policy.

## Optional Comments and PATCH

Route/Trip comments may be absent or null. In PATCH, omission leaves a value
unchanged; explicit null clears a nullable value. Form blanks map to null when
clearing a note. Forms may submit all editable fields, but the Route mock update
also preserves fields omitted from a partial update.

## Order

- `id`: string
- `date`: string
- `startPoint`: DistributionCenter | LogisticsPoint
- `endPoints`: (DistributionCenter | LogisticsPoint)[]
- `weight`: number
- `volume`: number (optional)
- `status`: string
