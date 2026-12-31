# DDTank 4.1 — Nuxt modernization

This branch is the primary implementation track for the platform modernization. The Nuxt application lives in `Nuxt/`; the legacy C# projects and SWF assets remain available as compatibility evidence and runtime inputs.

## Refactoring order

1. **Build the new Node.js/TypeScript runtime foundations.** Nuxt/Nitro owns HTTP APIs and the website BFF; independent Node TCP runtimes own long-lived game connections. Standardize shared TypeScript protocol, configuration, logging, and error contracts only where the new services need them. Full legacy C# syntax/runtime unification is not a prerequisite for migration.
2. **Migrate by vertical feature slices.** For each slice, trace the legacy caller, handler, business rules, data access, authorization, and side effects; implement the Nuxt/API or TCP equivalent; then verify old/new behavior with fixtures and integration tests. Keep unmigrated C# services running as temporary compatibility providers where required.
3. **Derive the data model from actual needs.** Use confirmed frontend/backend data flows and business rules to derive entities, fields, relationships, indexes, constraints, and transaction boundaries.
4. **Use SQLite for new-system persistence.** Implement the derived model through versioned migrations and server-side repositories. Do not copy the legacy SQL Server schema or stored procedures without validating their actual business purpose and the new system's needs. Define one authoritative writer for each data domain while old and new services coexist.
5. **Validate and cut over incrementally.** Test API/protocol contracts, permissions, consistency, concurrency, migration, backup/restore, and real user flows. Retire each legacy module only after its replacement reaches accepted behavior parity.

The detailed execution plan and current findings are in [MIGRATION_MAP.md](MIGRATION_MAP.md). Source-level legacy research remains authoritative only in the `AI-KNOWLEDGE` branch.

## SWF and Ruffle boundary

The original SWF game is not being rewritten or refactored. Ruffle is the runtime used to load and execute the existing SWF. Nuxt provides the platform shell, pages, account/admin interfaces, and integration; the backend provides business logic and data access. The Nuxt game page now embeds Ruffle and loads the original `Loading.swf`. A server-side launch API issues the legacy temporary game credential; a separate Node WebSocket-to-TCP proxy supports the SWF's raw game socket. The SWF remains unchanged. Real service configuration and end-to-end browser verification are still required; see [GAME_RUNTIME.md](GAME_RUNTIME.md).

## Local Nuxt development

Requirements: Node.js 22.12+ and npm.

    cd Nuxt
    npm install
    npm run dev

Generate the static site locally with `npm run generate`. The generated static output is `.output/public`.

## Routes

- `/`: Traditional Chinese account login and registration.
- `/game`: authenticated game page embedding the original SWF through Ruffle.
- `/map`: componentized research atlas imported from the former map branch.

The shared top-right navigation provides access to the research map.

## GitHub Codespaces Node.js test environment

See [CODESPACES.md](CODESPACES.md) for creating a Node.js 22 Codespace on `DDT-For-JS`, starting Nuxt and the optional Ruffle TCP proxy, and testing the SQLite-backed account APIs. The Codespaces configuration forwards port 3000 privately and port 3001 for the WebSocket proxy. Runtime variables are documented in [GAME_RUNTIME.md](GAME_RUNTIME.md).

The account API and legacy temporary-ticket bridge have CI coverage using a mock login endpoint. This does not yet establish live compatibility with a deployed Membership/Player/Center.Server backend or successful Ruffle gameplay.

## SQLite and server API

The first server-side vertical slice uses `better-sqlite3`, versioned SQL migrations, a server-only repository, and Nitro API handlers. See [server runtime documentation](server/README.md).

Set `NUXT_DB_PATH` to an absolute path on persistent local storage in production. The initial `game_servers` catalog is a bounded new-system model, not the recovered legacy game schema and not a complete game database.

- `GET /api/health`
- `GET /api/v1/servers`

These endpoints require a running Nuxt/Nitro Node server. They are not available from the GitHub Pages static deployment.

## Automated static deployment

GitHub Actions workflow: `.github/workflows/deploy-nuxt.yml`.

On pushes affecting Nuxt app or server code, Nuxt configuration, dependencies, or the workflow itself, Actions installs dependencies, runs `npm run generate`, and publishes `Nuxt/.output/public` to the `dist` branch using a fresh orphan commit created by native Git commands. Documentation-only changes do not trigger a rebuild.

Configure repository Settings → Pages → Build and deployment → Deploy from a branch, then select `dist` and `/(root)`. GitHub Pages publishes the generated static frontend only.

## Runtime deployment boundary

The current `dist` workflow remains static-only. It does not deploy Nitro server handlers or provide a durable SQLite volume. Before the APIs can be used outside local development, select a Node.js hosting target with one persistent local disk and configure `NUXT_DB_PATH`. Do not attempt to run a shared SQLite file across multiple hosts or network filesystems.

## Implementation constraints

- Keep database access behind backend APIs and repositories. Browser code must never connect directly to SQLite or SQL Server.
- Keep credentials, signing keys, and provider secrets out of Nuxt source and client bundles.
- Choose Nuxt/Vue modules according to demonstrated requirements; prefer official Nuxt/Vue solutions where suitable, avoid duplicating built-in capabilities, and evaluate third-party modules only when needed.
- Do not treat the existing SQLite proof of concept as a finalized data model.
- Record implementation progress in `DEVELOPMENT_LOG.md`; keep source-level research conclusions in `AI-KNOWLEDGE`.

The current application is not yet a functional replacement for the legacy game client, request handlers, or administration portal.
