# Domain Model

## Distribution Center

- `id`: string (internal UUID, unchanged)
- `code`: string (server-generated, immutable public code)
- `name`: string
- `city`: string (required nonblank free text)
- `address`: string
- `status`: DirectoryStatus
- `latitude`: number (optional; paired with longitude)
- `longitude`: number (optional; paired with latitude)

Coordinates are optional for both directory types. Latitude and longitude are
supplied or cleared together; partial pairs are invalid. API responses always
include both fields, using `null` for an absent pair. Latitude is within [-90, 90]
and longitude within [-180, 180]. Coordinate requirement before planning remains
open; no geocoding or real-address validation is implied.

## Logistics Point

- `id`: string (internal UUID, unchanged)
- `code`: string (server-generated, immutable public code)
- `name`: string
- `city`: string (required nonblank free text)
- `address`: string
- `latitude`: number (optional; paired with longitude)
- `longitude`: number (optional; paired with latitude)
- `schedule`: string
- `status`: DirectoryStatus

## Trip

- `id`: string
- `number`: string
- `startsAt`: RFC 3339 UTC timestamp (`Z`)
- `endsAt`: RFC 3339 UTC timestamp (`Z`), strictly after startsAt
- `routes`: ordered projections of the current Route records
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

- `id`: string (internal UUID, unchanged)
- `code`: string (server-generated, immutable public code)
- `firstName`: string
- `lastName`: string
- `middleName`: string (optional)
- `phone`: string
- `status`: DirectoryStatus

Names are not unique. Do not store a duplicate `fullName`; format the name for the
UI from its parts. API responses include `middleName: null` when absent; PATCH
omission retains it and explicit `null` clears it. Search uses all name parts;
the directory sorts by last name, first name, middle name (missing first), then ID.
Phone numbers may be shared by multiple Drivers; phone canonicalization remains open.

## Vehicle

- `id`: string (internal UUID, unchanged)
- `code`: string (server-generated, immutable public code)
- `registrationNumber`: string
- `type`: string
- `maxWeightKg`: integer (kilograms)
- `maxVolumeM3`: number (cubic metres; fractions allowed)
- `status`: DirectoryStatus

Vehicle capacity units are fixed; bounds, volume scale and registration
normalization remain open. Directory availability is defined below; it does not represent booking availability.

## Directory Public Codes and Availability

All four directories retain internal UUID identities and references. Public codes use
independent PostgreSQL sequences: Distribution Center `РЦ-0001`, Logistics Point
`ЛТ-0001`, Driver `В-0001`, Vehicle `ТС-0001`. Four digits are a minimum: after
`9999` the numeric part grows without truncation. Codes are unique within each
directory, including archived records. They are generated on the server, immutable
through the API, never renumbered or reused, and may contain gaps after failed or
concurrent transactions. Directory list search includes the public code.

`DirectoryStatus` is exactly `available` (Доступен) or `unavailable` (Недоступен).
Creation requires an explicit dispatcher-selected status; there is no default.
PATCH may explicitly change it; omission preserves it and null is invalid.
Unavailable records remain visible in directory lists. Existing archival behavior
is unchanged and is independent from availability.

Both point directory cities are required nonblank text. No city table, geocoding
or city extraction from an existing address is implied. Names, addresses,
coordinates and Logistics Point schedules retain their existing semantics.

Availability eligibility, changes to assigned resources, reassignment, cancellation
and dispatcher notifications require a separate research task. This change adds
no availability restrictions to existing Route/Trip assignment logic and does not
replace or release Driver/Vehicle interval reservations.

The directory model migration applies only to empty directory tables, including
archived records. It refuses to modify populated directories in either direction.
No city/status backfill or automatic conversion of existing records is performed.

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

Trips support overnight and multi-day intervals. HTTP exchanges `startsAt` and
`endsAt` in UTC (`Z`); PostgreSQL stores `starts_at` and `ends_at` as finite
`timestamptz`, with `ends_at > starts_at`. The form interprets its calendar
dates and minute times in UTC, independently of the browser's zone. Date filters
select the UTC start date, not every date the Trip interval intersects.

Every non-deleted Trip reserves its Driver and Vehicle on `[startsAt, endsAt)`.
Adjacent intervals are allowed; overlapping intervals conflict, including when
the existing Trip is completed. Directory-status eligibility and compatibility
with Route dates/windows remain unapproved.

## Trip Route Composition

A Route can belong to at most one Trip. A Trip has one or more Routes in execution
order, represented by the `position` on each Trip–Route relationship. Trip
details project current Route data; editing a Route can therefore change what is
shown on its related Trip. The relationship stores no prior assignments or Route
snapshots.

Before execution starts, Trip PATCH may update its UTC interval, Driver, Vehicle,
ordered Route composition, and comment. Resource overlap and single-Trip Route
assignment constraints apply to edits as well as creation. Removed Routes return
to `created`; newly selected Routes become `assigned` atomically. Once the Trip
is `intransit` or `completed`, ordinary edits return
409 without writes. Exceptional changes after execution begins are out of scope.
There is no DELETE or manual status-transition endpoint in this slice.

## Status History

Trip and Route status histories record persisted status changes, with UTC event
timestamps and the server-resolved actor. Creating a Trip records its initial
`assigned` status and the assignment of its Routes atomically. Before execution,
editing the Route composition records Routes that become `assigned` or return to
`created`. History is append-only and does not record edits, snapshots or prior
assignment relationships.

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
