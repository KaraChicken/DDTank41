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

## Automated deployment

GitHub Actions workflow: .github/workflows/deploy-nuxt.yml.

On pushes affecting Nuxt application code, Nuxt configuration, dependencies, or the workflow itself, Actions installs dependencies, runs npm run generate, and publishes Nuxt/.output/public to the dist branch using a fresh orphan commit created by native Git commands. Documentation-only changes do not trigger a rebuild.

Configure repository Settings → Pages → Build and deployment → Deploy from a branch, then select dist and /(root). GitHub Pages will publish each successful dist branch update. The repository setting must be changed manually; the workflow itself only builds and pushes the static files.

## Migration constraints

1. Keep legacy C# services and SQL behavior unchanged while the frontend is evaluated.
2. Inventory routes, authentication, authorization, session/cookie semantics, and request contracts before replacing pages.
3. Do not connect browser code directly to SQL Server. Database access must remain behind a server-side API/service boundary.
4. Do not copy credentials, signing keys, or provider secrets from legacy configuration into Nuxt source or client bundles.
5. Record implementation progress in DEVELOPMENT_LOG.md; keep source-level research conclusions in AI-KNOWLEDGE.

The current application is a scaffold and research-map integration, not a functional replacement for the legacy game client, request handlers, or administration portal.
