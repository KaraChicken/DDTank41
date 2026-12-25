# DDTank 4.1 — Nuxt modernization

This branch is the primary implementation track for the frontend modernization experiment. The Nuxt application lives in the Nuxt/ directory; legacy C# and SQL projects remain present as the source of compatibility requirements.

## Local development

Requirements: Node.js 22.12+ and npm.

    cd Nuxt
    npm install
    npm run dev

Generate the static site locally with npm run generate. The generated static output is .output/public.

## Routes

- /: modernization entry page.
- /map: componentized research atlas imported from the former map branch.

The shared top-right navigation provides access to the research map.

## SQLite and server API

The first server-side vertical slice uses `better-sqlite3`, versioned SQL migrations, a server-only repository, and Nitro API handlers. See [server runtime documentation](server/README.md).

Set `NUXT_DB_PATH` to an absolute path on persistent local storage in production. The initial schema contains a new-system `game_servers` catalog and deliberately stores no legacy connection credentials.

- `GET /api/health`
- `GET /api/v1/servers`

These endpoints require a running Node/Nitro server. They are not available from the GitHub Pages static deployment.

## Automated static deployment

GitHub Actions workflow: .github/workflows/deploy-nuxt.yml.

On pushes affecting Nuxt app or server code, Nuxt configuration, dependencies, or the workflow itself, Actions installs dependencies, runs npm run generate, and publishes Nuxt/.output/public to the dist branch using a fresh orphan commit created by native Git commands. Documentation-only changes do not trigger a rebuild.

Configure repository Settings → Pages → Build and deployment → Deploy from a branch, then select dist and /(root). GitHub Pages publishes the generated static frontend only.

## Runtime deployment boundary

The current dist workflow remains static-only. It does not deploy Nitro server handlers or provide a durable SQLite volume. Before the APIs can be used outside local development, select a Node.js hosting target with one persistent local disk and configure `NUXT_DB_PATH`. Do not attempt to run a shared SQLite file across multiple hosts or network filesystems.

## Migration constraints

1. Keep legacy C# services and SQL behavior unchanged while the frontend is evaluated.
2. Inventory routes, authentication, authorization, session/cookie semantics, and request contracts before replacing pages.
3. Do not connect browser code directly to SQL Server or SQLite. Database access remains behind server-side APIs and repositories.
4. Do not copy credentials, signing keys, or provider secrets from legacy configuration into Nuxt source or client bundles.
5. Record implementation progress in DEVELOPMENT_LOG.md; keep source-level research conclusions in AI-KNOWLEDGE.

The current application is still not a functional replacement for the legacy game client, request handlers, or administration portal.
