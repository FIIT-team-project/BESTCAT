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

The event queue requires a judge or steward assignment on that event. Rating requires its judge
assignment. Queue and rating actions also check that the submitted entry belongs to that event.
Exhibitor views require at least one owned cat. Entry details require ownership of the cat in that
entry, including for past shows.

With Local API access checks enabled, events are visible to their assigned staff, the show's chief
steward, and exhibitors with a cat entered in them. Entry records are visible to their cat's owner
and to assigned event staff. Assigned staff can update the queue, while rating fields and the rated
status require the assigned judge. Event edits, entry creation and deletion, and changes to an
entry's cat, event, or queue number require an administrator. The feature actions also enforce
workflow transitions. Public views use separate server-side queries limited to display fields.

## Consequences

Application users access data through server-side code. Collection data REST requests from anonymous
clients and regular users return HTTP 403. GraphQL and playground requests return HTTP 404.
The admin dashboard remains available.
