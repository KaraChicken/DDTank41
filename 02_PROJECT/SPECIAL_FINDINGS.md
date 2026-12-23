# Special Findings

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

This document records repository observations that materially affect restoration, modernization, deployment, or future code analysis. Findings are separated from hypotheses; absence from the current tree does not prove an asset never existed in another distribution.

## 1. No single, self-contained web application

There is no single top-level `web/` application that represents the whole web surface. Web-facing functionality is distributed across at least:
- `Tank.Flash`: Flash-related web/configuration assets.
- `Tank.Request`: ASP.NET request endpoints and handlers.
- `GameAdmin`: ASP.NET administration site.
- `Source Launcher/api`: a separate PHP Composer project.

Do not assume these components share one deployment lifecycle, runtime, or authentication boundary. Their routing, session, and trust relationships still need to be traced independently.

## 2. Flash client configuration is deployment-coupled

The ActionScript project metadata identifies `Source Flash.as` as the main application and `src` as the source directory. The Flash configuration contains a large set of deployment URLs and feature switches, including local loopback resource, login, and request endpoints. Historical configuration also references third-party/community services and a remote Flash asset host (including `gunny.vcdn.vn`).

Implications:
- A source build alone is not sufficient to make the client operational.
- Resource hosting, cross-domain policy, login/request endpoints, and version/update manifests are part of the client contract.
- Before replacing endpoints, classify each setting as required, optional, obsolete, or unsafe.
- Do not assume every historical external URL is still live or required.

## 3. Resource completeness is not established

A dedicated top-level `resource/` directory was not found in the scanned repository tree, while Flash configuration points to a local `/resource/` path. The availability of the referenced SWF, image, sound, video, and update payloads therefore remains unverified. In particular, do not conclude that FLV/MP3 resources are present or absent solely from source references.

This is a deployment/package gap to investigate, not proof that the game cannot run: assets may have been distributed separately, generated, or hosted remotely.

## 4. Launcher API is a distinct PHP application

`Source Launcher/api/composer.json` declares the project `gun321/launcher`, with Illuminate database/events/validation, Carbon, and Ramsey UUID dependencies. Treat it as an independent PHP application until its route definitions, bootstrap, persistence model, and launcher-client contract are inspected. It is not simply another .NET project.

## 5. Database artifacts and configuration are risky

The repository contains three tracked SQL Server `.bak` files under `Database`. Their database versions, provenance, schema compatibility, and restore viability have not yet been validated.

Several checked-in application configuration files contain environment-specific database credentials, authentication/signing material, shared keys, internal addresses, and machine-specific paths. These values are sensitive even when they look like development defaults. Do not copy them into documentation, logs, issues, or generated examples. Because the repository is public, treat any committed real credential or private key as exposed: rotate/revoke it, then move runtime secrets to protected deployment configuration. Redaction in a later commit does not undo exposure in Git history.

## 6. Configuration drift across applications

The checked-in configs do not describe one obviously unified environment. For example, `GameAdmin/Web.config` uses a different database naming/connection profile and external resource host from the service configs; `Tank.Request/Web.config` contains its own legacy paths and integration settings. This may reflect multiple deployment generations or copied environments. Do not normalize these values without mapping which application consumes each setting.

## 7. Multiple solutions and build boundaries

`DDTank 3.0.sln` and `Request.sln` overlap but are not exhaustive representations of all project files. Additional projects and web applications exist outside those solution memberships. Build validation must enumerate project files and their target frameworks rather than treating one solution as the repository-wide build.

## 8. Runtime script compilation is part of startup

The game, center, and fighting server startup paths invoke script recompilation and register script assemblies/event handlers. Runtime behavior therefore depends on more than the checked-in C# source: script inputs, compilation references, output assemblies, working directory, and deployment layout can affect startup. These paths need explicit analysis before changing project structure or packaging.

## 9. Custom TCP protocol and peer-authentication concerns

The service processes use a custom TCP transport with a 20-byte packet header and a separate RSA login exchange. The packet sender writes a checksum, but the inspected receive path reads and discards that field without comparing it against a recomputed checksum.

More importantly, the reviewed Center and Fighting peer login handlers decrypt two comma-separated fields but do not visibly validate the configured shared-key/name field. Center uses the parsed server ID to look up a server record; Fighting parses the first field but the inspected handler does not compare the second field with an expected secret. Treat this as a high-priority authentication review item, not as a confirmed exploitable vulnerability until surrounding registration and deployment controls have been audited.

The base client initializes its optional stream transformation as disabled. Whether any other code enables it remains under investigation. See [PROTOCOL_TRANSPORT.md](../03_MODULES/PROTOCOL_TRANSPORT.md).

## 10. Restoration implications

Prioritize these checks before declaring a reproducible deployment:
1. Inventory all required Flash/resource payloads and establish their authoritative source.
2. Map every web endpoint and launcher API route to its consumer.
3. Identify and rotate exposed secrets; remove secret material from active configuration.
4. Restore database backups in an isolated environment and record SQL Server compatibility.
5. Reconcile per-application configuration profiles and deployment roots.
6. Reproduce runtime script compilation and document the exact script inputs.
7. Audit peer authentication, packet integrity checks, and transport protection before exposing services.

## Evidence status

- Confirmed by tracked source/config metadata: project boundaries, Flash entry metadata, local resource URL, PHP Composer project, SQL backup artifacts, configuration divergence, script compilation calls, custom TCP header and RSA handshake.
- The checksum receive-path gap and peer-authentication omissions are observations in the inspected code paths; surrounding controls and full exploitability have not been assessed.
- Historical/previously observed URL references should be rechecked against the current source before being treated as live dependencies.
- Runtime asset availability, external service availability, backup integrity, and production deployment topology remain UNVERIFIED.
