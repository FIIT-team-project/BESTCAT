# Local demo data

Run the idempotent demo seeder from the repository root:

```sh
pnpm seed
```

It uses `DATABASE_URL` from `.env` (or `file:./payload.db` by default) and refuses
production or non-file database targets. It creates demo exhibitor, exhibitor-steward,
judge, steward and chief steward users, a show, nine events, three cats and their entries.
The exhibitor-steward owns two cats entered in the table event and stewards the ring event.
Each of table, ring and Best in Show has planned, ongoing and finished events. Entry states
cover registered, waiting, called, exhibited, rated and absent. The demo show date range is
refreshed around the current date so its past, current and upcoming events remain in range.
Existing seed records are reused rather than duplicated. The seeder refreshes the demo
show's date range, its event dates/statuses and its sample entry states on each run; user
records are reused and cat ownership is refreshed.

All demo users use the password `password`. This is for local development only; never
expose a seeded local database or use these credentials in a deployed environment. The
seeder does not create an administrator; configure the optional `ADMIN_EMAIL` and
`ADMIN_PASSWORD` in `.env` for the automatic first-admin setup described in
[Docker setup](./docker.md#first-start).
