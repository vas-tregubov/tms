# Domain Model

## Distribution Center

- `id`: string
- `code`: string
- `name`: string
- `city`: string (required nonblank free text)
- `address`: string
- `status`: DirectoryStatus
- `latitude`: number (optional; paired with longitude)
- `longitude`: number (optional; paired with latitude)

Coordinates are optional for both directory types. Latitude and longitude are
supplied or cleared together. Latitude ranges from -90 to 90 and longitude
from -180 to 180. The city is entered separately from the address.

## Logistics Point

- `id`: string
- `code`: string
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
- `driver`: Driver | null
- `vehicle`: Vehicle | null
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

## User

- `id`: string (UUID)
- `firstName`: string
- `lastName`: string
- `middleName`: string (optional)
- `phone`: string
- `email`: string (valid ASCII email address; internationalized addresses are unsupported)
- `role`: UserRole (`dispatcher` | `admin`, required, no default)

Role is stored explicitly and does not grant permissions. Email is reserved as a
future authentication identifier, stored trimmed and lowercase, and unique without
regard to case.
Names and phone numbers may be shared. Required strings are validated as nonblank
by the application; names and phones are preserved as supplied, as for Driver.
Authentication and role management are outside this model.

## Driver

- `id`: string
- `code`: string
- `firstName`: string
- `lastName`: string
- `middleName`: string (optional)
- `phone`: string
- `status`: DirectoryStatus

Drivers may share names and phone numbers. A driver's full name is composed
from the individual name fields.

## Vehicle

- `id`: string
- `code`: string
- `registrationNumber`: string
- `type`: string
- `maxWeightKg`: integer (kilograms, 0 to 2147483647)
- `maxVolumeM3`: number (finite, nonnegative cubic metres; fractions allowed)
- `status`: DirectoryStatus

Vehicle registration numbers are case-insensitively unique among non-archived records
and stored with leading and trailing whitespace removed. Status is required on creation
and may change explicitly between `available` and `unavailable`, including for
assigned vehicles. Vehicle edits are allowed for all Trip statuses. Trip details
show current vehicle values.

## Directory Public Codes and Availability

Each record has an internal UUID and an automatically assigned public code.
Each directory numbers records independently, starting at `РЦ-0001` for
distribution centers, `ЛТ-0001` for logistics points, `В-0001` for drivers
and `ТС-0001` for vehicles. Numbers use at least four digits and may have gaps.
Codes are unique within each directory, immutable and never reused, even
after archival.

The dispatcher must select `available` (Доступен) or `unavailable` (Недоступен)
when creating a record and can change it later. Unavailable records remain
visible. Availability is independent of archival and driver or vehicle
reservations. Assignment rules for unavailable records remain open.

## Route and Trip Statuses

Both use `created`, `assigned`, `intransit`, `completed`. New Routes are `created`.
A new Trip is `assigned` when both resources are present, otherwise `created`.
Each resource is independently optional and nullable. Before execution, resources
may be assigned, replaced or cleared; both present gives `assigned`, otherwise
`created`. Clearing a resource permits automatic `assigned` → `created`.

Manual Trip transitions are `assigned` → `intransit` → `completed` only. Starting
requires both resources; completion requires all related Routes to be completed.
Same-status requests return the current Trip without writes or duplicate history.
Trip start does not change Route statuses. Completing the last Route does not
complete the Trip. Other manual transitions and backwards moves are forbidden.
Route execution transitions remain outside this slice. Generic UI styles do not
own these domain contracts.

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

Every non-deleted Trip independently reserves each non-null Driver and Vehicle on `[startsAt, endsAt)`.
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
There is no DELETE endpoint in this slice. `PATCH /trips/{id}/status` applies the approved manual transitions.

## Status History

Trip and Route status histories record persisted status changes, with UTC event
timestamps and the server-resolved actor. Creating a Trip records its initial
`created` or `assigned` status and the assignment of its Routes atomically.
Selected Routes become `assigned` even for a Trip without both resources.
Every actual Trip status change, including resource-driven transitions, is
recorded atomically with the Trip write. History failure rolls back the operation.
Authors remain server-resolved as `System`, with server UTC event times. Before execution,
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
