# DDTank 4.1 — Nuxt modernization experiment

This directory contains an isolated Nuxt application created on the `DDT-For-JS` branch.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

```bash
cd Nuxt
npm install
npm run dev
```

## Current scope

- Nuxt 4 application scaffold.
- Minimal landing page marking the modernization track.
- No connection to the legacy SQL Server database.
- No production API, authentication, or game-service integration yet.

## Migration constraints

1. Keep the legacy C# services and SQL behavior unchanged while the frontend is evaluated.
2. Inventory existing routes, page behavior, session/cookie semantics, and request contracts before replacing a page.
3. Do not connect browser code directly to SQL Server. Database access must remain behind a server-side API/service boundary.
4. Record each migrated route with its legacy source, API dependencies, compatibility notes, and verification status.
5. Treat inferred API contracts as provisional until confirmed from the legacy source and runtime behavior.

The initial page is a scaffold, not a functional replacement for the existing DDTank client or management site.
