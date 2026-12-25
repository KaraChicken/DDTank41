# Server runtime and SQLite

The browser never opens the SQLite file. All database access stays in Nitro server code.

## Runtime configuration

Set `NUXT_DB_PATH` to an absolute path on a persistent local disk in production. Development defaults to `.data/ddtank.sqlite` under the Nuxt working directory. The production runtime rejects relative paths to avoid silently placing the database in an ephemeral deployment directory.

The initial connection enables and verifies foreign keys, configures a 5-second busy timeout, enables WAL, and uses NORMAL synchronous mode. Migrations run transactionally at first connection.

## Initial schema

Migration `0001_initial` creates:

- `schema_migrations`: applied migration versions.
- `game_servers`: new-system server catalog metadata only. It intentionally contains no host credentials, SQL passwords, WCF secrets, or private keys.

The server catalog is a new-system model, not a claim that the legacy database has this exact schema. No seed data is inserted automatically.

## API

- `GET /api/health`: verifies that the SQLite connection and schema are available.
- `GET /api/v1/servers`: returns enabled server catalog entries.

These routes require a running Nuxt/Nitro Node server. They are not executable from the current GitHub Pages static deployment. The existing `dist` workflow remains static-only; a persistent Node hosting target and durable disk must be selected before exposing these APIs.

## Current constraints

- One Node instance owns one local SQLite file.
- Do not share the file across hosts or network filesystems.
- Keep transactions short; never hold a DB transaction across network calls.
- The synchronous `better-sqlite3` driver is an initial PoC choice, not yet a production performance sign-off.
- Backup/restore, concurrency, event-loop latency, and migration failure tests remain required before production use.
