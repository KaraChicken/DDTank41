# Frontend migration map

Baseline: `main` at `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.

This is a source-level inventory, not a claim that the current runtime deployment matches every tracked file.

## Identified application surfaces

| Surface | Evidence in baseline | Migration assessment |
|---|---|---|
| Game entry / Flash host | `Tank.Flash/index.aspx` embeds `Loading.swf` in a 1008×608 Flash object | Nuxt can host a replacement entry page, but cannot by itself replace the Flash game runtime or its client protocol. |
| Game request endpoints | `Tank.Request` contains many `.ashx` handlers and XML response/configuration files | Treat as a legacy backend contract. Inventory endpoint behavior and payloads before introducing a replacement API. |
| Administration portal | `GameAdmin/Default.aspx` is an ASP.NET Web Forms page using `Site.master` | A candidate for an early Nuxt UI migration, subject to inventory of authentication, authorization, and every admin action. |

## Recommended migration sequence

1. Map GameAdmin pages, master-page navigation, authentication mode, role checks, and server-side actions.
2. Select one read-only admin screen as the first vertical slice; document its data source and authorization requirements.
3. Add a server-side API/BFF boundary. Never expose SQL credentials or connect browser code directly to SQL Server.
4. Compare the Nuxt screen against the legacy screen and verify behavior before migrating write operations.
5. Separately map Tank.Request endpoints and the Flash client protocol. Do not silently substitute JSON for legacy XML or change session/cookie semantics.

## Verified constraints and unknowns

- Verified: `Tank.Flash/index.aspx` embeds `Loading.swf`; it is not a conventional HTML game UI that can be ported by replacing ASP.NET markup alone.
- Verified: `GameAdmin/Default.aspx` is a Web Forms page with a master page.
- Verified: `Tank.Request/WebApiConfig.cs` is entirely commented out in this baseline; this file does not establish an active ASP.NET Web API route table.
- Unknown: the complete deployed route map, actual production auth configuration, external login/session dependencies, and all runtime API consumers.
- Security note: legacy configuration files contain credentials and cryptographic/provider secrets. Do not copy these values into Nuxt source, client bundles, sample configs, or documentation. Use server-side environment configuration and rotate exposed values as appropriate.

