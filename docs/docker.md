# Docker

The Compose setup runs a production Next.js standalone build with Payload and SQLite.
Docker Desktop (or Docker Engine with Compose) must be running. Node.js and pnpm are
installed inside the build image, so they are not required on the host.

## First start

If `.env` does not exist yet, create it:

```sh
cp .env.example .env
```

Set `PAYLOAD_SECRET` in `.env` to a random, permanent value. You can generate one with:

```sh
openssl rand -hex 32
```

Keep `SMTP_HOST` unset to log email to the container logs. To send real email, configure
the SMTP and sender variables from `.env.example`. Set `SERVER_URL` to the public origin
of the application; locally, use `http://localhost:3000`.

Start from the repository root:

```sh
docker compose up --build -d
docker compose logs -f app
```

Open <http://localhost:3000> or <http://localhost:3000/admin>. On a fresh database,
create the first administrator through the admin dashboard.

If a local `pnpm dev` process already uses port 3000, stop it or use another host port:

```sh
APP_PORT=3001 SERVER_URL=http://localhost:3001 docker compose up --build -d
```

The alternative `SERVER_URL` must also be set in `.env` or passed again on future
Compose commands that recreate the container.

## Develop image with demo data

`Dockerfile.develop` runs `seed-local.ts` against a fresh SQLite database using
the committed migrations. It copies the resulting database into the production
image for the same revision. To build both images locally from the repository root:

```sh
docker build -t bestcat:local .
docker build -f Dockerfile.develop -t bestcat:develop .
```

CI publishes the seeded Linux AMD64 image to `ghcr.io/fiit-team-project/bestcat:develop`
and `ghcr.io/fiit-team-project/bestcat:develop-<commit-sha>`. For a demo deployment,
pull the desired tag and use it in place of `bestcat:develop` below.

Set `PAYLOAD_SECRET` to a stable, random value in your shell and start a demo container:

```sh
docker run -d --name bestcat-demo --init \
  -p 127.0.0.1:3001:3000 \
  -e PAYLOAD_SECRET -e SERVER_URL=http://localhost:3001 \
  -v bestcat_demo_data:/app/data -v bestcat_demo_media:/app/media \
  bestcat:develop
```

Open <http://localhost:3001>. The demo accounts in `seed-local.ts` share the
password `test-password`. Keep the demo behind private access.

Docker copies the seeded database into an empty data volume on first start.
Reusing that volume preserves changes made through the app. Use a new demo data
volume name to start with the snapshot from a newer image.

## Data and configuration

| Item                  | Location                                        |
| --------------------- | ----------------------------------------------- |
| SQLite database       | `bestcat_data` volume, mounted at `/app/data`   |
| Uploaded media        | `bestcat_media` volume, mounted at `/app/media` |
| Runtime configuration | `.env`, passed to the container by Compose      |

Compose overrides `DATABASE_URL` to `file:/app/data/payload.db`. The first start creates
a separate empty database. The host's `payload.db` and `media/` are not copied or modified.
Importing existing development data requires a separate, reviewed migration because
development databases use automatic schema push rather than migration history.

The image runs as the unprivileged `node` user (UID 1000, GID 1000), provided by the
official Node.js image. The database directory, uploaded media directory, and `.next`
cache are owned by this user. Bind mounts must also allow this UID to write; named
volumes inherit the image directory ownership when first created.

`.dockerignore` excludes local secrets, databases, uploads, dependencies, and build
artifacts from the build context.

## Build and runtime requirements

The image builds without `.env`, a Payload secret, a database connection, or SMTP.
Build it independently of Compose's runtime configuration with:

```sh
docker build -t bestcat .
```

| Setting          | Required to build | Runtime behavior                                              |
| ---------------- | ----------------- | ------------------------------------------------------------- |
| `PAYLOAD_SECRET` | No                | Required when Payload initializes; use a stable secret        |
| `DATABASE_URL`   | No                | Defaults to a local SQLite file; Compose sets the volume path |
| `SMTP_HOST`      | No                | Optional; email is logged when unset                          |

Authenticated pages read `headers()` before calling `getPayload()`. This makes Next.js
defer Payload initialization until a request arrives, so prerendering does not require
a dummy secret or create a temporary database. Keep this order when adding pages that
use Payload and request headers.

Compose validates `PAYLOAD_SECRET` and the runtime `.env` file while loading its
configuration, including for `docker compose build`. That validation belongs to the
Compose configuration; the Docker image build does not consume these settings.

All build and runtime stages use `node:22-alpine`. Dependencies are installed inside
Alpine so native packages such as Sharp and libSQL use their Linux musl binaries.
The runtime image also installs system Chromium and Liberation fonts for
[cat PDF export](cat-pdf-export.md). Local development downloads its browser with
`pnpm pdf:install-browser`; Docker uses `PDF_CHROMIUM_PATH` from the image instead.
See the
[official Node.js image variants](https://github.com/nodejs/docker-node/blob/main/README.md#image-variants)
and [non-root user guidance](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md#non-root-user).

## Updating and stopping

Rebuild after changing source code or dependencies:

```sh
docker compose up --build -d
```

Check the running service and its health:

```sh
docker compose ps
docker compose logs --tail=100 app
```

Stop the application while preserving its data:

```sh
docker compose down
```

The named volumes survive container replacement and `docker compose down`. Explicitly
deleting the volumes, including with `docker compose down -v`, removes their data.
Back up the database and uploaded media before deploying schema changes.

## Schema changes

Production uses the committed migrations in `src/migrations/`. Payload runs pending
migrations during its first initialization, before serving application data. The initial
migration creates all required tables, so a fresh container does not need an interactive
schema confirmation. The health check requests `/login` and verifies initialization.

After changing collections or fields during local development, generate a migration:

```sh
pnpm payload migrate:create describe_the_change
```

Review and commit the generated TypeScript migration, JSON schema snapshot, and updated
`index.ts`, then rebuild the image. Production does not automatically push schema changes.
Keep one application instance for this SQLite setup.

The original migration history was squashed into `20261123_100230_initial`. Before
deploying this version to an existing database, ensure all five original migrations
have been applied, through `20261202_095352_cleanup_redundant_fields`, and back up the
database. A database with only part of that history will not receive the missing
schema changes automatically. The removed migrations can no longer be rolled back
individually; restore a backup if the earlier schema is needed.

See the [Payload migration documentation](https://payloadcms.com/docs/database/migrations)
and [Next.js standalone output documentation](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).
