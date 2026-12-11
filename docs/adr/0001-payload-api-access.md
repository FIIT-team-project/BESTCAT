# 0001. Payload API access

Date: 2026-11-14

Status: Accepted

## Context

The application accesses Payload from server-side components and also needs the built-in admin
dashboard. That dashboard requires REST endpoints for authentication and data management.

## Decision

Application code uses Payload's Local API from the server. REST is reserved for authenticated
administrators and the dashboard's sign-in, setup, password recovery, and session lookup endpoints.
Regular users may also use Payload's built-in REST auth endpoints.
GraphQL and its playground are disabled.

Frontend sign-in uses the `users` collection. An `admins` session has the same access to the
frontend as an anonymous visitor. The schedule and calling board are public.

`getUser()` narrows the Payload session to a frontend `User`, and `requireUser()` requires one.
Frontend permission helpers take this typed user. Payload access callbacks receive the original
request identity and check its collection before applying collection-specific permissions.

Stored roles on the user grant access to the exhibitor and staff sections. Each event queue requires
the corresponding judge or steward role and an assignment on that event. Rating requires the judge
role and assignment. Queue and rating actions also check that the submitted entry belongs to the
event. Exhibitor entry details require the exhibitor role and ownership of the cat in that entry.

Collection permissions and the fields exposed to each role are described in
[Collection permissions](../collection-permissions.md). Public views use separate server-side
queries limited to display fields. Local API operations enforce collection access when
`overrideAccess: false` is set.

## Consequences

Application users access data through server-side code. Collection data REST requests from anonymous
clients and regular users return HTTP 403. GraphQL and playground requests return HTTP 404.
The admin dashboard remains available.
