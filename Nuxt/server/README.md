# Server runtime and SQLite

The browser never opens the SQLite file. All database access stays in Nitro server code.

## Runtime configuration

Set `NUXT_DB_PATH` to an absolute path on a persistent local disk in production. Development defaults to `.data/ddtank.sqlite` under the Nuxt working directory. The production runtime rejects relative paths to avoid silently placing the database in an ephemeral deployment directory.

The initial connection enables and verifies foreign keys, configures a 5-second busy timeout, enables WAL, and uses NORMAL synchronous mode. Migrations run transactionally at first connection.

## Current schema migrations

The migration runner creates `schema_migrations` and applies each version transactionally:

- `0001_initial`: `game_servers`, new-system server catalog metadata only.
- `0002_accounts`: `account_users` and hashed `account_sessions`.
- `0003_lobby_guild_inventory`: `game_characters`, guild membership/application tables, and `game_inventory_items`.
- `0004_legacy_account_links`: verified namespace-scoped links between a new account and a legacy identity. This stores identity references and verification metadata only; it does not import legacy users or store legacy password hashes.
- `0005_center_runtime_config`: SQLite persistence for the Node Center runtime's bounded feature flags.
- `0006_item_templates`: the new-system item-template catalog required to validate equipment eligibility, level requirements, category placement, stack limits, and ring metadata; also adds the separate `is_used` state required for legacy item validity timing.

The server catalog and game tables are new-system models, not claims that the legacy SQL Server databases have these exact schemas. No legacy data is imported automatically and no seed data is inserted automatically. In particular, `game_item_templates` is initially empty: equipment actions remain disabled for templates until verified source data is imported. See `LEGACY_ACCOUNT_MIGRATION.md` before attempting account cutover.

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

## Migration verification

GitHub Actions run `52479839337` passed the current SQLite migration tests, including fresh creation, idempotent re-run, v3-to-current data-preserving upgrade, foreign-key/CHECK constraints, failed-migration rollback/retry, and a file-backed backup/restore integrity round-trip.

This is not a production database sign-off. Multi-process concurrency, production backup retention and disaster recovery, SQL Server import reconciliation, and live game-service traffic remain unverified.

## SWF client compatibility boundary

The SWF loaded by Ruffle remains the only game client and the source of all in-game screens and player actions. Nuxt must not provide replacement guild, inventory, equipment, room, battle, or other in-game interfaces.

The current guild and inventory REST endpoints are backend prototypes only. They are not considered migrated SWF functionality until the original SWF caller, request payload, response/XML shape, session requirements, and side effects have been traced and reproduced. Keep these server-side prototypes isolated; do not add Nuxt pages that call them as a second game client.

For each game feature, migration acceptance requires a trace from the SWF sender / HTTP caller through the legacy handler and data operations to the replacement Node handler, followed by compatibility tests against the original SWF contract. The first source-backed inventory/equipment and guild-application mappings are recorded in `../SWF_CLIENT_PROTOCOL.md`. A generic JSON API test or Nuxt build is not sufficient.
