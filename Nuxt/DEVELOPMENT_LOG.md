# DDT-For-JS 開發日誌

本文件記錄 Nuxt 重構實作與研究進度摘要。原始系統研究結論仍以 AI-KNOWLEDGE 對應證據文件為準；本日誌不取代研究文件。

## 2026-12-25 — Nuxt 主線、研究地圖整合與靜態部署

### 分支與部署
- DDT-For-JS 從 main 建立，保留舊系統原始檔案，Nuxt 放在獨立 Nuxt/ 目錄。
- 建立 dist 分支作為 Nuxt 靜態輸出目的地。
- 新增 GitHub Actions workflow：推送 DDT-For-JS 的 Nuxt/** 或 workflow 變更時，安裝 Node.js 相依套件、執行 npm run generate，再將 Nuxt/.output/public 以原生 Git orphan commit 推送到 dist，避免依賴第三方部署 action。
- 部署是否成功須以 Actions run 結果及 dist 分支產物確認；GitHub Pages 亦需設定發布來源為 dist branch root。

### Nuxt 頁面與組件
- 建立 Nuxt 4 靜態網站骨架。
- 共用導覽列右上方新增「研究地圖」切換入口。
- 將原 map 分支的研究路線資料與地圖互動移植至 Nuxt /map 頁面。
- 地圖拆分為 MapStats、MapFilters、ResearchTrack、ResearchNode 元件；資料放在 app/data/researchMap.ts。
- 原 map 分支不再是此 Nuxt 網站的部署來源；整合後的網站由 DDT-For-JS 管理。

### 遷移邊界
- GameAdmin、Tank.Request、Tank.Flash 仍是後續遷移與相容性研究對象。
- 不將資料庫連線資訊或舊系統 secrets 放入 Nuxt client bundle。
- 不讓瀏覽器直接連接 SQL Server；資料存取須經 Nuxt server/API 或既有服務邊界。
- Nuxt 靜態產生與 dist branch 推送已由 Actions 驗證成功，公開 Pages 網址仍待 repository Pages 設定確認。

## 2026-12-25 — Build 驗證修正

- 首輪 Nuxt generate 發現 Nuxt 4 專案缺少根目錄 tsconfig.json，已補上對 .nuxt/tsconfig.json 的延伸設定。
- 第二輪型別檢查指出研究地圖資料使用過窄的 const literal 型別，已改為明確的 ResearchMapData／ResearchTrackData／ResearchNodeData 結構。
- npm install 曾回報 21 項相依套件稽核警示（14 moderate、7 high）；目前尚未完成逐項 audit triage，不以忽略警示代表風險已解除。
- 後續 Actions run 已確認 generate 與 dist publish 成功；Pages 交由 GitHub Pages 的 dist branch publishing 設定處理。

## 2026-12-25 — Static build and dist publication verified

- Nuxt 4 static generation completed successfully after adding the root tsconfig.json and widening the research-map data types.
- GitHub Actions successfully pushed the generated static files to dist as an orphan deployment commit.
- Verified dist contains index.html, map/index.html, 404.html, and the _nuxt asset bundle.
- The separate GitHub Pages deployment job was rejected before its first step (no runner was assigned); the likely remaining gate is the repository Pages environment/deployment policy. To keep the build workflow deterministic, Pages deployment is now delegated to branch-based Pages publishing from dist.
- Required repository setting: Settings → Pages → Deploy from a branch → dist / (root). Until this is selected and Pages reports success, public-site publication is not claimed as complete.

## 2026-12-25 — SQLite server-side foundation (N0 first slice)

### Implementation
- Added the initial `better-sqlite3` driver dependency and TypeScript definitions.
- Added a server-only SQLite connection singleton with foreign-key enforcement, WAL, a 5-second busy timeout, and NORMAL synchronous mode.
- Added transactional schema migration tracking and the first new-system `game_servers` table, including status constraints and a lookup index.
- Added a repository that returns only enabled server catalog entries.
- Added `GET /api/health` and `GET /api/v1/servers` Nitro handlers.
- Added `NUXT_DB_PATH` runtime configuration. Production requires an absolute path so the database is not silently created in an ephemeral working directory.
- Documented the runtime and API boundary in `Nuxt/server/README.md`.

### Research-to-model mapping
- The migration is a **new-system proposal**, not a recovered DDTank 4.1 table definition.
- The legacy Launcher research in `AI-KNOWLEDGE/05_NUXT_SQLITE/MIGRATION_MATRIX.md` identifies a server-list use case; the new `game_servers` catalog is the first bounded model for that use case.
- Legacy server host credentials and SQL passwords are intentionally excluded from SQLite and must be supplied through server-side secret configuration if a legacy adapter is later implemented.
- The source research on CountBussiness and ItemRecordBussiness remains separate; no unverified Count/Log schema has been fabricated in this migration.

### Deployment and validation limits
- The current GitHub Pages `dist` workflow still publishes static files only. Nitro APIs and the SQLite file are not deployed by that workflow.
- A persistent Node.js hosting target and durable local disk must be selected before these APIs can be used remotely.
- The CI path list now includes `Nuxt/server/**`, so server code changes trigger the existing generation/build workflow.
- This commit set has not yet been validated by a fresh GitHub Actions run. Driver installation, TypeScript compilation, migration execution, backup/restore, concurrency, and event-loop latency remain unverified.
- `package-lock.json` is still absent; dependency resolution is not yet reproducible. Generate and commit the lockfile, then switch CI to `npm ci`.

## 2026-12-25 — Backend-first refactoring direction confirmed

### Architecture decision
- The implementation order is now explicit: (1) unify the backend runtime/version, (2) connect Nuxt frontend and backend through verified contracts, (3) derive the data model and SQL from the actual frontend/backend data requirements, and (4) use SQLite as the unified persistence store.
- Do not select the backend target version until all service projects, shared libraries, target frameworks, dependencies, platform-specific APIs, protocols, and deployment constraints have been inventoried.
- Current source inspection confirms a framework mismatch in the legacy C# baseline: `Game.Server` and `Bussiness` target `net472`; `Center.Service`, `Fighting.Service`, and `Road.Service` target `net48`. This is evidence for Phase 0, not a target-version decision.
- The existing `game_servers` SQLite migration remains a bounded new-system proof of concept. It must not be treated as the complete game schema or as evidence that backend unification and frontend/backend integration are complete.
- New SQLite schema must be derived from verified API contracts, frontend data needs, backend business rules, and persistence/consistency requirements. Legacy SQL Server schema and stored procedures are evidence for semantics and compatibility, not templates to copy blindly.
- Browser code must not access the database directly; database access remains behind the backend API and repository boundary.

### SWF / Ruffle boundary
- The original SWF game is explicitly out of scope for rewriting or refactoring.
- Ruffle is the runtime for the existing SWF. Nuxt owns the platform shell and integration; only required loading/configuration and communication bridges are in scope.
- Legacy Flash client protocol behavior must be investigated before designing replacement API contracts.

### Next implementation phase
- Inventory all backend projects and runtime constraints, then compare viable common target versions.
- Record the selected target and migration plan before changing project target frameworks or service implementations.
- After backend baseline is established, define the first end-to-end frontend/backend vertical slice and derive only the SQLite data model required by that slice.

### Backend target-framework inventory (research synchronized)
- The corresponding source inventory has been recorded in `AI-KNOWLEDGE/01_ENTRY/CURRENT_STATE.md`, Section 74.
- Confirmed root-level project targets include: `net472` for Bussiness, Center.Server, Fighting.Server, Game.Base, Game.Logic, Game.Server, and SqlDataProvider; `net48` for Center.Service, Fighting.Service, and Road.Service.
- Other legacy surfaces include GameAdmin and Tank.Flash at .NET Framework 4.6, Road.Flash and Tank.Request at .NET Framework 4.7.2, and Tank.Data at .NET Framework 4.8.
- The 15 inspected project files have identical blob SHAs on `main` and `DDT-For-JS`; the original project definitions remain unchanged in the refactor branch.
- This is a root-level project inventory, not yet a complete dependency/runtime assessment. The next task is to map solution/project references and identify WCF, System.Web, Windows Service, GAC/absolute HintPath, P/Invoke, and other platform-specific dependencies.
- No unified backend target has been selected. Do not retarget projects until the dependency graph, compatibility constraints, and deployment target have been assessed.

### Backend solution/dependency graph (research synchronized)
- `AI-KNOWLEDGE/01_ENTRY/CURRENT_STATE.md` Sections 74–75 now record the project target-framework inventory and the legacy solution/reference graph.
- `DDTank 3.0.sln` contains the 11-project server solution; `Request.sln` contains only five projects and is not a complete backend solution.
- The service hosts reference shared net472 libraries while targeting net48. Project files also declare framework references including System.ServiceModel, System.ServiceProcess, System.Configuration, System.Data, and System.Web in selected projects. These declarations require source-level usage verification before choosing a modern target.
- Code search did not provide usable results for the WCF/ServiceProcess/System.Web queries in this pass; no runtime usage conclusions are drawn from project references alone.
- Next: inspect service startup/hosting code and concrete framework API call sites, then compare viable unified target runtimes. No legacy project target has been changed.

## 2026-12-25 — C# language version standardized

### Decision and scope
- Confirmed C# 7.3 as the common language-version baseline for the 15 inspected legacy C# projects.
- Updated only `LangVersion` in the corresponding project files on `DDT-For-JS`; no `TargetFramework`, runtime, package, reference, business logic, or database changes were made.
- Ten SDK-style projects changed from `Preview` to explicit `7.3`; five older non-SDK projects received an explicit `<LangVersion>7.3</LangVersion>` in their unconditional project property group.
- Projects updated: Bussiness, Center.Server, Center.Service, Fighting.Server, Fighting.Service, Game.Base, Game.Logic, Game.Server, GameAdmin/AdminGunny, Road.Flash, Road.Service, SqlDataProvider, Tank.Data, Tank.Flash/Tank.Flash.Single, and Tank.Request.

### Verification status
- Re-fetched all 15 project files from `DDT-For-JS` after the updates and confirmed each contains `LangVersion=7.3`.
- Initial code-search probes for common post-C#-7.3 constructs (using declarations, null-coalescing assignment, switch expressions, `is not`, and target-typed `new`) returned no usable matches. This is not a complete source scan and does not establish language compatibility.
- A full source-level compatibility scan and actual compiler/build validation remain outstanding. Do not claim the backend builds successfully until those checks run in a suitable Windows/.NET Framework build environment.
- The existing mixed Target Framework baseline is intentionally unchanged. Runtime/Target Framework unification remains a separate subsequent phase.


## 2026-12-25 — C# 7.3 compatibility verification (configuration stage)

- The current branch contains 19 `.csproj` files: 18 active/non-backup projects and one archived `GameAdmin/Backup/AdminGunny.csproj`.
- Re-fetched all 19 project files. All 18 active projects explicitly declare `LangVersion=7.3`; the archived backup project remains unconfigured and is not part of the active GameAdmin solution.
- Corrected the three launcher projects missed by the previous 15-project inventory: Gun321.Client (Preview → 7.3), GunDaiVietLauncher (explicit 7.3), and ZGunLauncher (explicit 7.3).
- The main solution has 11 projects and Request.sln has 5; independent launcher/web solutions also exist. Building only the main solution is not full project coverage.
- This is a project-setting verification only. A branch-pinned whole-source syntax scan and actual Windows/Roslyn/MSBuild builds have not run. GitHub code-search empty results are not proof that no C# 8+ syntax exists.
- The current Actions workflow builds Nuxt only (Node.js 22.12 / npm run generate); it does not compile C#.
- Detailed evidence and next steps: `AI-KNOWLEDGE/06_COMPATIBILITY/CSHARP_7_3_COMPATIBILITY.md`, Section 76 of `AI-KNOWLEDGE/01_ENTRY/CURRENT_STATE.md`.
- No TargetFramework, package, reference, application logic, database, Re-DDT, or main changes were made.

## 2026-12-26 — Codespaces Node.js account test slice and Traditional Chinese landing page

### Implemented on DDT-For-JS
- Added a root Dev Container definition using the Node.js 22 development image. Codespaces installs Nuxt dependencies, starts the dev server on port 3000, and forwards the port privately.
- Added a Codespaces-specific Nuxt development script and configurable app base URL. The normal GitHub Pages base path remains the default when the Codespaces environment variable is absent.
- Added SQLite migration `0002_accounts` for new-system website accounts and persisted sessions. Existing `game_servers` schema and repository were not changed.
- Added server-only account helpers using Node.js scrypt password hashes, random opaque session tokens stored as SHA-256 hashes, seven-day HttpOnly/SameSite=Lax cookies, and session expiry.
- Added register, login, current-session, and logout API endpoints under `/api/v1/auth`. Registration validates account, email, password length, and confirmation; normalized account/email uniqueness is enforced by SQLite.
- Connected the landing-page forms to the new API, added session status/logout, and translated the login/registration interface and footer labels into Traditional Chinese.
- Added `Nuxt/CODESPACES.md` with setup, endpoint, database lifecycle, and scope instructions.

### Explicit limits
- This is a new Nuxt website-account test vertical slice, not a completed repair or replacement of the legacy Membership / Player / Center.Server / Flash game-login chain. No claim is made that a newly registered website account can already enter the original game.
- Codespaces is a disposable development environment, not an always-on production API host. SQLite test data is local to the Codespace and must be backed up before deleting that Codespace.
- Email verification, CAPTCHA, production abuse controls/rate limiting, password reset, and integration with legacy game-character creation remain outstanding.
- GitHub Pages remains static-only. The existing workflow does not deploy Nitro APIs or SQLite.
- Build/typecheck and runtime API tests must be confirmed by a fresh Actions run and an actual Codespaces session before marking this slice verified.

### Build feedback and follow-up
- The first Actions run for the account implementation reached Nuxt static generation and failed on strict TypeScript checks in `server/utils/auth.ts`: `parts[1]` and `parts[2]` were possibly undefined.
- Added explicit guards for both parsed scrypt fields; strict type checking remains enabled.
- Updated the existing Nuxt workflow to run `npm run typecheck` before `npm run generate`. A fresh workflow run is pending; no successful build is claimed yet.


## 2026-12-26 — Legacy game login repair and Ruffle launch integration

### Legacy login chain repairs
- Restored the actual temporary credential check in `Tank.Request/Login.ashx.cs`: the unconditional `if (true)` bypass is replaced with `PlayerManager.Login(name, pwd)`.
- Reconciled the six-field payload emitted by `Tank.Flash/LoginGame.aspx.cs` (`name|password|srv|login|timestamp|signature`) with `BaseInterface.UnEncryptLogin`. The previous validator expected the signature in field 4 and could not validate the current six-field sender format. The existing four-field validation path remains supported.
- Normalized the game username and temporary password consistently with `CreateLogin.aspx.cs`, which stores both in lowercase; the Flash launch key remains uppercase as in the legacy launcher, and the HTTP login handler normalizes it before checking.
- Corrected null Session checks and added early returns in the old Flash launch/player pages so failed session validation cannot continue into game-ticket generation or page rendering.
- Preserved the existing Flash character workflow: the SWF still chooses nickname and sex and calls `VisualizeRegister.ashx`; these fields were not moved into the Nuxt registration form.

### Nuxt / Ruffle implementation
- Added `POST /api/v1/game/launch`: requires an authenticated Nuxt account, signs the six-field legacy login ticket, calls the configured `CreateLogin.aspx`, and returns a temporary game key only after the legacy endpoint responds with `0`.
- Added the `/game` page and `GameRuffle.vue`. Successful login and registration navigate to the game page; Ruffle loads the original `Loading.swf` with user/key/config parameters and the legacy script-access behavior.
- Added a Node.js WebSocket-to-TCP proxy using a strict server-side host/port allowlist, an Origin allowlist, and 8-hour HMAC tickets. This bridges the browser WebSocket transport to the SWF's raw TCP game connection.
- The deployment workflow stages the original `Source Flash/FlashSV1` runtime assets into `Nuxt/public/flash`, excluding the checked-in config.xml because it contains local development addresses. The generated `dist` branch contains `game/index.html`, `flash/Loading.swf`, `flash/Launcher.swf`, and 262 Flash asset files. SWF source and binary content were not modified.
- Added `GAME_RUNTIME.md`, updated the Codespaces guide, added an ignored local `.env` and a safe `.env.example`.

### Verification
- GitHub Actions run #58 (`51983008498`) succeeded on Node.js 22.12:
  - Nuxt/server typecheck passed.
  - Existing account tests passed (registration validation, registration/session, duplicate rejection, bad password, username login, email login, session lookup, logout).
  - Authenticated game launch ticket and HMAC socket-proxy configuration test passed against a mock legacy endpoint.
  - WebSocket-to-TCP proxy echo round-trip test passed against a local TCP echo server.
  - Nuxt static generation and publish to `dist` succeeded.
- Verified the published `dist` tree contains `game/index.html`, `flash/Loading.swf` (188,475 bytes), `flash/Launcher.swf`, and 262 files under `flash/`.

### Outstanding validation / deployment boundaries
- The CI tests use a mock CreateLogin endpoint and local TCP echo server. They do not prove that the real legacy Tank.Request service accepts the credential, that the live Center.Server list matches the configured proxy targets, or that the original SWF completes gameplay under Ruffle in a real browser.
- The legacy C# projects are not compiled by the current Node.js workflow. The C# changes have been compared against their prior source and checked for intended control-flow preservation, but still require a Windows/.NET Framework build and live integration test.
- Real Codespaces runtime configuration is still required: deployed `CreateLogin.aspx` URL, matching `LoginKey`, browser-accessible config.xml with correct resource/API URLs, exact game server host/port values, WebSocket proxy public URL, allowed frontend Origin, and proxy secret.
- GitHub Pages remains static-only and cannot run Nitro APIs, persistent SQLite, or the WebSocket-to-TCP proxy. Real account/game operation requires the Nuxt Node runtime, persistent database storage, and proxy process to run in a server environment such as the intended Codespaces test setup or a later persistent host.


### Account ownership safety gate
- Further inspection confirmed that the legacy role-list/login path identifies player records by username, while the new Nuxt SQLite account table is not yet linked to the legacy Membership account namespace.
- This creates a username-claim/takeover risk if the new registration system is allowed to issue game tickets against a real legacy player database before old-account migration or ownership linking is implemented.
- Added `NUXT_GAME_LAUNCH_ENABLED`, default `false`. The real game launch API remains disabled unless explicitly enabled. CI sets it to `true` only while using the isolated mock CreateLogin endpoint and a local TCP echo target.
- Do not enable this flag against real legacy data until the migration/linking and username-collision policy has been implemented and verified.

- Follow-up GitHub Actions run #63 (`51983624435`) passed after the gate was added: Nuxt typecheck, all account/game-launch integration tests, WebSocket-to-TCP echo test, static generation, and publish to `dist` all succeeded. The CI workflow explicitly sets `NUXT_GAME_LAUNCH_ENABLED=true` only with mock services; the default runtime config remains disabled.

## 2026-12-28 — C# service migration boundaries

- Added a service-by-service migration matrix to `MIGRATION_MAP.md` for Tank.Flash, Tank.Request, Center, Fighting, Road/Game.Server, GameAdmin, and the game TCP transport bridge.
- Source inspection confirms Center and Fighting are TCP server runtimes; Center additionally hosts WCF operations. Road hosts the primary game TCP runtime and includes Windows Service/Win32 console controls. Their domain logic and protocol state are not equivalent to Nuxt HTTP handlers.
- Nuxt currently owns the website account HTTP slice and ticket issuance. The WebSocket-to-TCP proxy only forwards bytes. The existing SQLite `game_servers` list is a new-system catalog and does not represent live Center state.
- Documented the staged target: Nitro for HTTP/control plane, a separate Node TCP runtime/adapter for long-lived game sockets, and compatibility adapters until each C# domain module has equivalent protocol and state behavior.
- No C# host was removed or retargeted. No new API/data schema was invented without a verified caller contract. The next implementation needs a selected vertical slice and source-backed route/protocol inventory.

## 2026-12-28 — Node.js + TypeScript game transport foundation

- Confirmed Node.js + TypeScript as the backend target. Nitro remains the HTTP/control plane; long-lived Center/Fighting/Road TCP listeners are separate Node runtime processes that can share TypeScript protocol modules.
- Added a TypeScript codec for the legacy 20-byte `GSPacketIn` header, big-endian fields, packet length bounds, checksum generation, TCP chunk reassembly, and the legacy stateful 8-byte stream cipher with per-direction key state.
- Added a reusable Node `net.Server` lifecycle that serializes packet dispatch per socket, pauses reads while async handlers run, and closes malformed or failed connections. It exposes session `send`/`setKey` hooks so a Game.Server login handler can rotate cipher keys before the next buffered packet is decoded.
- Converted the WebSocket-to-TCP proxy entrypoint from JavaScript to TypeScript and updated its npm/CI invocations to use Node's TypeScript stripping support; the package's Node 22.12+ baseline is retained.
- The codec now covers the source-level legacy cipher algorithm; wire compatibility still needs fixture/real-client comparison. RSA login/key extraction and each service's packet handlers/business state still need dedicated implementations before any C# listener can be replaced.

## 2026-12-28 — Tank.Request ServerList to Nitro

- Added a Nitro compatibility route at `/ServerList.ashx` that returns the legacy Result/Item XML attributes, skips state `-1`, subtracts 69 from the advertised port, and calculates the visible-server online total as the C# handler does.
- Added a server-only SOAP 1.1 adapter for Center.Service's existing BasicHttp `GetServerList` operation and a SAX-based DataContract response parser. The route reads the live Center list and does not use the new SQLite catalog.
- Added `NUXT_CENTER_WCF_URL` runtime configuration. When Center.Service is unavailable or unconfigured, the route returns the legacy failure XML response.
- This moves one Tank.Request HTTP handler to Nitro while retaining Center.Service as its temporary backend source. It does not yet replace the Center TCP/WCF service.
- Added source-derived compatibility fixtures for packet bytes/checksum, encrypted packet key rotation within a buffered TCP chunk, Center BasicHttp SOAP request/response, and the legacy XML response. The live Nitro `/ServerList.ashx` route is also exercised against a mock Center WCF endpoint.
- Validation passed: `npm run typecheck`, `npm run test:compatibility`, `node scripts/test-auth.mjs`, `node scripts/test-game-socket-proxy.mjs`, and `npm run build`. The production build emitted the existing unresolved `/DDTank41/legacy-assets/bg.jpg` asset warning; the Nitro build completed.
- The source inventory is still broad: 135 Tank.Request `.ashx.cs`/`.aspx.cs` handlers and 7 active GameAdmin `.aspx.cs` pages (19 more are under `Backup/`), plus Center/Fighting/Road TCP packet dispatch and domain state. At that point only `ServerList.ashx` had a Nitro counterpart; other features were not migrated by that slice.

## 2026-12-28 — Additional Tank.Request compatibility routes

- Added Nitro `/CheckRegistration.ashx`, preserving the legacy always-registered XML fields and zlib-compressed response body.
- Added Nitro `/CreatShortCut.ashx`, preserving its existing `Not support right now` response.
- Extended source-derived compatibility fixtures and the live Nitro integration check to cover both routes.
- Three of the 135 Tank.Request handler files now have Nitro counterparts. The remaining handlers, active GameAdmin pages, and Center/Fighting/Road business runtimes remain migration work.
- Validation passed after these additions: `npm run typecheck`, `npm run test:compatibility`, and `npm run build`. The production Nitro bundle was started with a mock Center BasicHttp endpoint; live `ServerList.ashx`, compressed `CheckRegistration.ashx`, and `CreatShortCut.ashx` responses matched their legacy fixtures. The build retains the existing unresolved `/DDTank41/legacy-assets/bg.jpg` warning.

## 2026-12-28 — Core game physics migration slice

- Updated the migration order to move core `Game.Logic` calculations before partitioning remaining work by Center, Fighting, Road/Game.Server, Tank.Request, and GameAdmin service boundaries.
- Added `server/domain/gamePhysics.ts` with source-equation ports for `EulerVector` single-precision integration, `Living.ComputDX`, `ComputeVx`, `ComputeVy`, `GetShootForceAndAngle` search, and float-to-int point conversion.
- Added fixed compatibility fixtures for repeated Euler updates, launch velocities, bounded shoot-solution selection, and coordinate truncation. These are source-derived fixtures; the current environment has no `dotnet` runtime, so a compiled C# differential run is not available yet.
- This is one independently testable core-logic slice. Player, room, collision, weapon, and full battle state transitions remain to be migrated before the core is complete.

## 2026-12-28 — Terrain and geometry core batch

- Added TypeScript ports of `PointHelper` distance/length/integer normalization and packed `Tile` occupancy, vertical-line, first-solid-point, and quick rectangle queries.
- Added the pure `Map` terrain-layer, movement-boundary, and down/up surface scan rules, preserving the legacy packed-bit layout and inclusive map edge checks.
- Added `BombObject` force-factor calculation, integer line interpolation, and 3-pixel collision probe generation.
- Extended compatibility fixtures for geometry, bit ordering, out-of-bounds behavior, layer precedence, surface scanning, float force products, and bomb movement probes. The batch remains source-derived because `dotnet` is unavailable in this environment.

## 2026-12-28 — Shared physics object model batch

- Added TypeScript base models for `Physics` and `PhysicalObj` state, including map-gated movement, death transitions, legacy bounds defaults, ball action remapping, and layer priority/type defaults.
- Added half-open rectangle overlap and `Map.FindPhysicalObjects` behavior across normal and bomb-specific bounds.
- Extended compatibility fixtures for object state transitions, edge-touch collision behavior, physical action mappings, and layer defaults. Higher-level `Living`, player, room, and action scheduler state are still pending.

## 2026-12-28 — Lobby, guild, and inventory migration slice

- Added SQLite gameplay schema for characters, guilds, membership, applications, and inventory items. Existing accounts receive a same-name character during migration; new registrations create the account and character atomically.
- Added authenticated APIs and Nuxt pages for lobby/profile/server list, guild create/search/join/application review/member list/leave, and inventory listing/equip state.
- Added legacy XML compatibility routes for `LoadUserItems.ashx`, `LoadUserEquip.ashx`, `ConsortiaList.ashx`, and `ConsortiaUsersList.ashx`; guild list output uses the legacy zlib response format.
- Added end-to-end coverage that registers two accounts, seeds one owned inventory item, exercises equip state and legacy XML, creates a guild, applies, approves, lists members, and checks leave rules.
- Validation passed: `npm run typecheck`, `npm run test:game-features`, and `git diff --check`. Full import of old player/item/guild rows is still blocked on a legacy database export/source connection, which is absent from this workspace.

## 2026-12-29 — SQLite migration integrity coverage

### Implementation
- Added `scripts/test-database-migrations.mjs` and the `npm run test:database` command.
- Added CI coverage for a fresh migration sequence, repeated migration idempotency, required table creation, account/session and character/inventory foreign keys, inventory count constraints, and `PRAGMA foreign_key_check`.
- Added a deliberate migration failure after earlier DDL statements have executed; the test verifies the transaction rolls back the created account tables and does not record the failed migration version, then retries successfully.
- Updated migration module imports to explicit `.ts` paths so the Node.js 22 type-stripping test runner can resolve the TypeScript modules without a bundler.

### Verification status
- The CI test scripts are executed by GitHub Actions; the TCP test initially exposed a remaining TypeScript annotation in an `.mjs` file, which was removed before the successful run.
- Attempted `npm ci`, but the committed lockfile is not synchronized with the dependency tree (`cac` and `commander` mismatches). Reverted CI to `npm install` so the pipeline can proceed; lockfile regeneration remains required before reintroducing `npm ci`.
- GitHub Actions run `52479839337` passed the migration tests on code commit `33e16c2378343cf2df50e9e707ceb9c32ab073ad`.
- SQLite CI now covers a file backup/restore round-trip, but production backup scheduling/retention and disaster-recovery drills remain unverified. It does not validate multi-process concurrency, legacy SQL Server data import, or live game services.


## 2026-12-29 — P0/P1 implementation batch

### P0 — SQLite and legacy identity safety
- Added migration `0004_legacy_account_links`: namespace-scoped legacy IDs, required verified method/timestamp, unique source identity and account namespace, and restrictive account FK.
- Added an upgrade test proving v3-to-v4 preserves existing accounts/characters, plus a file-backed SQLite backup/restore integrity round-trip.
- Extended migration tests for link uniqueness, foreign-key ownership, supported verification methods, migration idempotency, and transactional rollback.
- Added `LEGACY_ACCOUNT_MIGRATION.md` documenting the separate Db_Membership/Tank.Flash and launcher Mem_Account credential paths and the gates for a safe import.
- No real legacy accounts were imported. The source DB export, password verification semantics, and mapping to per-server player IDs are still required.

### P1 — TCP and Center peer foundation
- Added arbitrary-fragment and coalesced-frame coverage to the legacy packet compatibility suite.
- Added a TCP runtime integration test for ordered async packet dispatch, response framing, and malformed frame rejection.
- Added a new HMAC-SHA256 Center peer authentication primitive with timestamp validation, constant-time signature checks, nonce replay protection, and a bounded replay cache.
- Added tests for Center peer identity, signature tampering, timestamp expiry, replay, unknown peers, and weak secrets.
- Added `GAME_SERVICES_MIGRATION.md` recording the source-derived Center RSA login flow, its peer identity validation gap, and the remaining Center/Fighting/Road responsibilities.

### Verification status
- GitHub Actions run `52479839337` on commit `33e16c2378343cf2df50e9e707ceb9c32ab073ad` completed successfully.
- The HMAC peer handshake is a new protocol and is not yet wired to a Center TCP listener or the C# Game connector.
- The TCP runtime test validates the generic transport only; it does not establish full legacy service or live client compatibility.
- The existing legacy RSA login, Game packet checksum behavior, Center/Fighting packet dispatch, and full Road game lifecycle still require independent C#-derived fixtures and live interoperability tests.

### Additional P1 service-domain slices
- Added and tested Center server peer lifecycle/load-state registry based on the source `ServerMgr` behavior.
- Added and tested Fighting room action queue snapshot/drain semantics and source-derived loop/pickup/cleanup intervals.
- Added and tested Road `LoginMgr` player-session map semantics, duplicate replacement, and stale socket cleanup protection.
- Added the three new suites to GitHub Actions. The run for the resulting code is pending at the time of this log entry; do not mark these three new suites as passed until that run completes.



## 2026-12-30 — Center TCP listener integration slice

### Implemented on DDT-For-JS
- Added `server/services/centerTcpServer.ts` to compose the existing HMAC authenticator, Center server registry, and shared TCP runtime.
- Added a versioned Node peer protocol extension: packet 243 for JSON HMAC handshake, packet 244 for registration acknowledgement, and packet 12 for authenticated online-count heartbeat.
- Added strict rejection for the legacy RSA handshake packet 0, unauthenticated heartbeat, invalid signature, duplicate active peer, malformed heartbeat, and unsupported business packet codes.
- Added disconnect cleanup to reset the corresponding Center server state and online count.
- Added `test:center-tcp` to package scripts and the GitHub Actions workflow.
- Added `CENTER_TCP_LISTENER.md` documenting the protocol and current limitations.

### Verification and limits
- Prior run 52480405773 completed successfully. It includes the previously added Center peer-auth, Center registry, Fighting queue, Road session, TCP, compatibility, database, typecheck, and static-generation steps.
- Listener run 52586117229 failed at the new test's TypeScript-only type import in an .mjs file; all preceding workflow tests and typecheck passed. Removed the type import and started rerun 52586336918, which then exposed remaining TypeScript annotations in the `.mjs` file. Converted the test to plain JavaScript and started run 52586554254 on commit fe1f064c740b971bc865aa06050578cb56535f0b. The run completed successfully: typecheck, all API/protocol/domain/database suites including `test:center-tcp`, static generation, and dist publication passed. The `dist` branch advanced to `1599b2e16d63616bd308489926d597bd3f2cdfd1`.
- This is a new Node↔Node protocol extension, not compatibility with the existing C# RSA connector. Packet 0 remains unsupported by the new listener; the C# connector must be migrated and tested against independent byte fixtures before peer cutover.
- Only peer handshake, heartbeat/load state, duplicate rejection, and disconnect cleanup are implemented. Center's player presence, business packet routing, WCF replacement, timers, persistence, and production secret provisioning remain open. Fighting and Road are not yet connected to live listeners.

## 2026-12-30 — Center TCP runtime entrypoint

- Added a standalone `npm run center:tcp` process entrypoint for the Node Center peer listener.
- Added server-side environment configuration for bind address, port, the server catalog, and each peer's HMAC secret. Startup fails on missing or malformed configuration; secrets are never logged.
- Added SIGINT/SIGTERM handling to stop accepting connections, allow existing peers up to 10 seconds to disconnect, then close remaining sockets.
- The process still implements only the Node HMAC handshake and heartbeat extension. C# RSA interoperability, WCF replacement, durable server state, and production secret management remain open.

## 2026-12-30 — Center live server list

- Added a loopback HTTP catalog endpoint to the standalone Center process, exposing the live Node registry's server metadata, availability state, and online count.
- Added a Nitro adapter for that JSON catalog. `/ServerList.ashx` uses it when `NUXT_CENTER_TCP_CATALOG_URL` is configured and retains the Center WCF adapter as the transition path when it is not configured.
- Preserved Tank.Request's XML filtering, visible online total, and advertised port offset through the existing compatibility mapper.
- The migrated source reflects only the Node listener's configured peers and current registry state; it does not import legacy SQL-backed server metadata or enable legacy C# peers.

## 2026-12-30 — Center player presence

- Added `CenterPlayerRegistry`, porting Center `LoginMgr` player creation/replacement, name/password validation, login reservation, online/offline state transitions, per-server player lookup/counts, and peer-disconnect cleanup.
- Enabled authenticated peer packets `3`–`6` for user login authorization, offline/online batch updates and presence queries. Disconnect removes the peer's players and broadcasts offline batches to remaining peers.
- Added loopback player provision/validation operations for the next WCF caller migration slice. They preserve the legacy in-memory credential lifetime; they are not a public authentication API.
- Center chat, guild, mail, world-event packets, the rest of WCF, timers and persistence remain open. The legacy C# RSA connector still cannot use this Node listener.

## 2026-12-30 — Center config-state controls

- Ported Center AAS and daily-award state reads and updates, including the source packet `7` AAS broadcast and packet `8` full config-state broadcast on changes and peer registration.
- Added loopback state-read/update operations and startup values through server-only environment variables.
- Updates are process-memory only; legacy config-file persistence, other WCF methods and service reload behavior remain open.

## 2026-12-30 — CenterService operation adapter

- Added loopback JSON mappings for the checked-in `ICenterService` operations: player create/validation, active-player registration count, server list, player charge/mail/kick, server rate/notice updates, config state, system notice and reload notifications.
- `ReLoadServerList` and `Reload("server")` explicitly return failure because the legacy operation reads authoritative SQL Server service metadata, which this workspace cannot supply. Other enum reloads are broadcast to connected Node peers using legacy packet 11.
- This maps operation behavior inside the Node process but does not yet provide BasicHttp SOAP compatibility for current .NET `CenterServiceClient` callers. Process-local state, timers, SQL persistence, RSA connector compatibility, business packet handlers and world/guild systems remain open.

## 2026-12-30 — Center World Boss runtime slice

- Added `CenterWorldEventRegistry` for source-derived World Boss rank accumulation, top-ten ordering, blood reduction, fight-over, and room-close state.
- Enabled Center peer packets `81`–`86` and legacy output packets `79`, `81`, `82`, `83`, and `85` for world-boss state and rank broadcasts.
- State is process-local. Scheduled world-event setup, restart recovery, guild boss data, the rest of Center's event timers, and database persistence remain open.

## 2026-12-30 — Center peer routing slice

- Added source-shaped routing for mail response, player-state/marriage-room forwarding, personal and guild-channel chat, big bugle, and guild create/response/fight packets.
- Preserved the source's sender exclusion behavior for each broadcast path; guild offer remains an accepted no-op as in `ServerClient.HandleConsortiaOffer`.
- Macro-drop synchronization, consortia boss state, additional service broadcasts, durable state and scheduled scans remain open.

## 2026-12-30 — Game peer HMAC opt-in

- Added an opt-in Node HMAC handshake to `Game.Server.LoginServerConnector`, keyed by the server-only `CenterPeerSecret` setting. A blank setting preserves legacy RSA behavior; configured secrets must be at least 32 UTF-8 bytes.
- The connector sends packet `243`, waits for Node acknowledgement `244`, then sends its server IP/port registration packet. Other outbound peer packets are held until authentication completes.
- This is not a cutover: shared production secret provisioning, .NET compilation, byte-level interoperability, and the unported C# business packet set remain outstanding.

## 2026-12-30 — Mutual Center handshake proof

- Added a Node Center HMAC acknowledgement bound to the accepted server ID/name and the peer's handshake timestamp/nonce.
- Updated the optional C# HMAC connector to validate the signed acknowledgement and exact server identity before releasing peer traffic.
- Node typecheck passed. The workspace has no `dotnet` executable, so the C# project could not be compiled; cross-runtime byte fixtures and a live peer run remain required.

## 2026-12-30 — CenterService SOAP adapter

- Added a SOAP 1.1 endpoint at `/CenterService/` on the Center loopback HTTP port and mapped the checked-in CenterService operations through the Node runtime.
- The existing JSON operation endpoint remains available for local tooling. Server-list reload returns failure until an authoritative replacement for the legacy SQL Server source exists.
- Node typecheck passed. Generated .NET BasicHttp client compatibility has not been verified, and the C# peer connector remains uncompiled in this workspace.

## 2026-12-30 — Center runtime config persistence and login lapse

- Added migration `0005_center_runtime_config` and a repository for durable AAS and daily-award flags in the shared SQLite database.
- Refactored database opening so the standalone Center process and Nitro use the same path and migration runner. Migration application now takes an immediate transaction and rechecks the version under the write lock for concurrent startup safety.
- Ported Center's login-lapse scan for idle, not-logged-in player records with the source-configured scan interval and expiration threshold conversion.
- Existing database migration expectations were updated; the suite was not run. Other Center timers that depend on unavailable SQL Server auction, mail, consortia, or record repositories remain open.

## 2026-12-30 — Center scheduled system notices

- Added the Center system-notice interval timer and packet `10` broadcast. It randomly selects from a server-only JSON string list configured by `NUXT_CENTER_SYSTEM_NOTICES`; the empty default sends nothing.
- Added environment and runtime documentation for the timer. Other Center timers that require the unavailable SQL Server auction, mail, consortia, or record repositories remain open.

## 2026-12-30 — Center MacroDrop synchronization

- Added the source-shaped MacroDrop count registry, packet `178` consume/synchronize handler, all-connected-peer synchronization gate, and five-minute reset counter.
- Added server-only JSON configuration through `NUXT_CENTER_MACRO_DROPS`. The authoritative legacy runtime INI is only present under a checked-in build-output folder, so deployments must supply their actual entries explicitly.


## 2026-12-30 — Four-service migration inventory (Phase 0)

- Added `FOUR_SERVICE_INVENTORY.md` with the first source-backed inventory for Center, Fighting, Road, Game.Server, and Game.Logic. Findings are explicitly separated into Confirmed / Inferred / Unknown.
- Confirmed Center's legacy RSA server login, server registry and online-state persistence calls, in-memory player presence lifecycle, and multiple scheduled timers.
- Confirmed Fighting's TCP server startup sequence, ProxyRoomMgr action queue and matching/cleanup cadence, and GameMgr's 40ms game update loop.
- **Architecture correction:** `Road.Service` is a .NET Framework 4.8 host that directly creates and starts `Game.Server.GameServer`; it references Game.Server and Game.Logic. Do not create a second Road player TCP/session runtime until a separate legacy Road business protocol and call chain are evidenced. For now, inventory Road as a host/deployment compatibility layer and Game.Server + Game.Logic as the game runtime/domain.
- Confirmed the existing Node TCP server is a generic packet-stream lifecycle and is not, by itself, proof of complete Center/Fighting/Road/Game runtime parity.
- No runtime behavior was changed in this inventory pass. No new tests were added or run. Static source inspection is not dual-runtime interoperability verification; no feature is marked Parity accepted.
- Next: finish connector/opcode maps for Center, Game and Fighting; trace service-to-service calls and SQL call sites; resolve Road/Game ownership before implementing duplicate session or listener logic.


## 2026-12-30 — Center / Fighting / Game peer packet contract map

- Added `FOUR_SERVICE_PACKET_CONTRACTS.md` with source-backed inbound packet dispatch maps for Center.Server.ServerClient, Game.Server.LoginServerConnector, Fighting.Server.ServerClient, and Game.Server.FightServerConnector.
- Confirmed Center peer directionality: Game.Server sends RSA login packet 1; Center sends RSA public-key packet 0 and control/presence responses. Node Center uses the separate HMAC 243/244 extension and intentionally does not accept legacy RSA packet 0.
- Confirmed Fighting peer directionality: Game.Server → Fighting handles 1, 2, 3, 19, 36, 64, 65, 77, 83; Fighting → Game.Server handles RSA key 0, player/game/room and battle/resource operations including codes 32–89 in the documented switch.
- Confirmed Game.Server client packet dispatch is a separate dynamically registered PacketHandlerAttribute system, limited to a 512-entry handler array; the complete handler catalog and payload schema are still outstanding.
- Reviewed and corrected RSA packet direction in the contract document before finalizing.
- No runtime source was changed. No tests were added or run. Static packet switch mapping is not wire-level verification; no parity acceptance was granted.
- Next: resolve enum-valued and undocumented packet codes, extract exact payload read/write sequences, build golden packet fixtures, and implement the first service-specific packet slice without widening the Center HMAC listener into unverified legacy handlers.


## 2026-12-30 — Peer packet enum cross-check

- Cross-checked Center.Server/ePackageType.cs, Game.Server/ChatServer/eChatServerPacket.cs, and Game.Logic/Protocol/eFightPackageType.cs.
- Resolved World Boss peer packet enum values 79–86, including two distinct blood-update codes (79 and 84) whose behavioral distinction remains unknown.
- Found Fighting enum values 4, 5, 37, 46, 53, 70, 71, 72, and 87 that are not dispatched by the current Fighting.Server.ServerClient receive switch. They are recorded as enum/switch gaps, not assumed to be dead code.
- No runtime source changed; no tests run. The remaining work is to trace actual packet constructors and both endpoint handlers for each enum value before implementing or removing support.


## 2026-12-30 — 建立舊 C# 封包自動盤點工具

- 新增 `Nuxt/scripts/inventory-legacy-packets.mjs`：掃描 repository 內 C# 原始碼，擷取 peer dispatch switch 的數字 case、`new GSPacketIn(n)` 數字建構式、Game.Server `[PacketHandler(n, "...")]` 註冊，以及 `ePackageType` / `eFightPackageType` 明確指定的 enum 數值。
- 新增 `Nuxt/scripts/test-legacy-packet-inventory.mjs`，覆蓋十進位／十六進位 opcode、peer switch、封包建構式、handler attribute、enum 與封包命名空間隔離。
- 新增 npm scripts：`inventory:legacy-packets`、`test:legacy-packet-inventory`。
- 新增 `.github/workflows/four-service-validation.yml`，在以 `DDT-For-JS` 為 base 的 PR 及 migration 分支 push 時執行盤點測試與全 repository 掃描；不會觸發靜態網站部署工作流。
- 工具輸出明確標記為 regex 靜態盤點，不是 C# parser/compiler。註解、inactive preprocessor、computed constants、enum implicit values、其他 packet 類型均可能造成漏報或誤報；「dispatch code 未找到 attribute」只是一個追查線索，不代表 handler 一定缺失。
- 本次只新增盤點工具、測試與 CI；未改動任何服務 runtime 或協定行為。測試尚未在本地執行，需以新 CI run 結果確認；未授予 parity acceptance。


## 2026-12-30 — 封包 opcode 命名空間修正

- 首次全庫掃描成功盤點 2,429 個 C# 檔案，得到 148 個 peer dispatch case、450 個數字 GSPacketIn 建構式、118 個 PacketHandlerAttribute、369 個明確 enum 成員，以及 3 組重複 handler code 候選。
- 檢視首次掃描輸出後發現，peer service opcode 與 SWF client PacketHandlerAttribute opcode 屬於不同連線／協定命名空間，不能互相比對「未註冊 code」。已移除此錯誤的跨命名空間診斷，並新增測試防止再次比較；只保留各自數量及同一 handler namespace 內的重複 code 檢查。
- CI 已成功執行首次測試與全庫掃描；修正後的測試與掃描會由後續 PR workflow run 再次驗證。3 組重複 handler code 目前僅是候選衝突，須查看類別、assembly 載入範圍及註冊覆蓋順序後才能定性。
- 工具仍屬 regex 靜態盤點，不能取代 C# 編譯器、Roslyn 語法分析或實際協定測試。


## 2026-12-30 — Game.Server client handler opcode collision 追查

- 修正後 CI 再次成功：2,429 個 C# 檔案、148 個 peer dispatch case（87 個 unique code）、450 個數字 GSPacketIn 建構式、118 個 PacketHandlerAttribute（115 個 unique code）、369 個明確 enum 成員。
- 確認 3 組 SWF client handler code collision：119（GetLinkGoodsHandler / ItemCompareHandler）、213（MarryInfoUpdateHandler / UseLogHandler）、218（PlayerGiftHandler / UserGetGiftHandler）。已回查六個 handler 原始碼，三組皆有不同 payload read / business behavior。
- Confirmed：PacketProcessor 對每個 class 取第一個 attribute，並以 `m_packetHandlers[packetCode] = handler` 註冊；同 code 的後註冊者會覆蓋先註冊者。
- Unknown：目標 runtime 實際 type enumeration 順序與最終勝出的 handler。此項列為高優先級風險，需再追 SWF client 發送端及實際 assembly 註冊 trace；未確認前不修改或刪除 handler。
- 新增 fixture test 驗證 duplicate handler code 偵測；修正後 CI 下一輪需再次通過。


## 2026-12-30 — Packet inventory collision tests verified

- Duplicate handler fixture initially exposed an incorrect expected count in the test itself; corrected the assertion to expect one duplicate group and reran CI.
- Final CI run #15 succeeded: fixture tests and full 2,429-file repository scan both passed.
- Confirmed static inventory totals: 148 peer dispatch case occurrences / 87 unique codes; 450 numeric GSPacketIn constructor occurrences; 118 PacketHandlerAttribute occurrences / 115 unique codes; 369 explicit packet enum members; 3 duplicate client handler codes (119, 213, 218).
- The three collision pairs and the PacketProcessor overwrite behavior are now documented in FOUR_SERVICE_PACKET_CONTRACTS.md. Exact runtime winner and client-side request routing remain Unknown; no handler was modified.

## 2026-12-30 — SWF sender 與 handler opcode 二次交叉驗證

- 讀取 Flash 原始碼 `ePackageType.as`、`GameSocketOut.as`，找到 code 119、213、218 的 sender constants / methods。
- 119：`LINKREQUEST_GOODS=119`，`sendGetLinkGoodsInfo` 寫 int + UTF string；server 兩個重複 handler 的讀取形狀均不完全吻合，需追全部 sender call sites。
- 213：`USE_LOG=213`，`sendUseLog` 寫一個 int，與 `UseLogHandler` 相符。關鍵修正：婚姻更新實際是 `MARRYINFO_UPDATE=237`，`sendModifyInfo` 寫 boolean + UTF string；因此不能將 `MarryInfoUpdateHandler(213)` 解釋為已找到的婚姻更新 sender 對應。213 還存在 `FEEDBACK_REPLY` 常數別名，發送來源待查。
- 218：`USER_GET_GIFTS=218`，`sendPlayerGift` 寫一個 int；兩個 handler 都先讀一個 int，但一個只消耗欄位，另一個查詢禮物資料並回傳。runtime winner 仍未知。
- 更新 `FOUR_SERVICE_PACKET_CONTRACTS.md`，修正此前對 213 的過度推論。未改動任何 handler 或服務 runtime。


## 2026-12-30 — 封包方向驗證補充

- 檢查 `SocketManager.__socketData`：code 119、213、218 均有 server → SWF response dispatch。213 的 `FEEDBACK_REPLY` 明確是接收伺服器回應，不是另一個 SWF → server request sender。
- 因此 213 的方向對照為：SWF → server `USE_LOG` request（int）對應 `UseLogHandler`；server → SWF `FEEDBACK_REPLY` 是反向 response。不能將兩者誤判為同方向 opcode collision。
- 同樣，119 / 218 在 client request 與 server response 方向重用 opcode 本身並非錯誤；需比較的是每個方向各自的 payload contract。


## 2026-12-30 — 修復 npm clean-install 鎖定衝突
- **已確認原因：** Node 22.12 / npm 10.9 執行 `npm ci` 時，原 `package-lock.json` 將 `cac@7.1.1`、`commander@11.1.0` 放在錯誤的 hoist 位置，無法滿足 `vite-node`、`fast-npm-meta` 與 `@bomb.sh/tab` 的依賴／peer dependency 範圍。
- **修復方式：** 使用相同 Node/npm 版本在乾淨 GitHub Actions runner 執行 `npm install --package-lock-only` 重新產生鎖定檔；已提交更新後的 `Nuxt/package-lock.json`（30 additions / 18 deletions）。
- **驗證狀態：** 鎖定檔重新產生成功；`npm ci`、型別檢查、服務回歸測試及 Nuxt build 尚待重新跑完，暫不宣稱通過。

## 2026-12-31 — Center 玩家登入與在線狀態 TCP 垂直切片補測

- 盤點目前遠端分支：僅保留 `main`、`Re-DDT`、`AI-KNOWLEDGE`、`DDT-For-JS`、`dist`；後續移植直接在 `DDT-For-JS` 進行，不建立新分支。
- 對照舊來源 `Center.Server/ServerClient.cs`：確認 peer packet 3 為玩家登入准入回覆、4 為玩家離線批次、5 為玩家上線批次、6 為玩家狀態查詢；`LoginMgr.TryLoginPlayer`、`PlayerLogined`、`PlayerLoginOut` 為對應狀態操作。
- 擴充 `Nuxt/scripts/test-center-tcp-server.mjs`：在已驗證 HMAC peer session 上建立測試玩家，實際送出 packet 3、5、6、4，驗證登入准入回覆、上線後查詢為 true、離線後查詢為 false，以及 query response 使用 packet header 的 clientId 表示玩家 ID。
- GitHub Actions run [52909789600](https://github.com/KaraChicken/DDTank41/actions/runs/52909789600) 成功：Nuxt typecheck、帳號／相容 API、封包與 TCP runtime、Center HMAC／registry／TCP、Fighting queue、Road session、SQLite migration、Nuxt generate 與 dist publish 均通過；日誌明確包含新增的 Center 玩家登入與在線／離線測試通過訊息。
- 狀態只提升為 Tested（Node integration test）。尚未完成 C# 與 Node 真實雙端互通、Center 全部 packet dispatch、玩家狀態跨多個 peer 的 fan-out 對照、WCF 完整互通及 production cutover；不標記 Verified 或 Parity accepted。
- C# 7.3 編譯基線仍未完成：先前 PR #3 已關閉且未合併，舊服務的實際編譯驗證不能由 Nuxt CI 代替。

## 2026-12-31 — C# 7.3 編譯基線修正（驗證進行中）

- 在既有 `DDT-For-JS` 直接加入 Windows MSBuild 驗證工作流 `.github/workflows/legacy-csharp-build.yml`，不建立新分支。工作流以官方 MSBuild、`LangVersion=7.3` 分別建置 Center.Service、Fighting.Service、Game.Server、Road.Service。
- 首輪在目前主線執行時，四個服務皆因共用依賴先出現 C# 8 using declarations／recursive patterns 而停止：`Game.Base/ResourceUtil.cs`、`SqlDataProvider/DAL/SqlHelper.cs`、`SqlHelperParameterCache.cs`、`ItemInfo.cs`、`QuestDataInfo.cs`。MSBuild 同時回報 System.Data x86 與 MSIL 的架構警告；此警告與語言版本錯誤分開追蹤。
- 將既有 PR #3 中可追溯的 C# 7.3 語法修正直接整併至目前分支，涵蓋 Bussiness、Center.Server、Game.Base、SqlDataProvider 共 20 個檔案；主要將 using declarations 改為等價的 using statements、將 switch expressions 改為 switch statements，保留原本分支、回傳值與資源釋放作用域。
- 另修正 Game.Logic 的 C# 8 using declarations 與 switch expressions，涵蓋 BallMgr、CardBuffMgr、PveInfoMgr、MissionInfoMgr、NPCInfoMgr、BaseGame、PVEGame、ExerciseMgr。
- 最新四服務 Windows MSBuild 驗證 run `52910636311` 已啟動，結果尚未完成；因此目前只記錄為修正已提交、編譯驗證進行中，不宣稱 C# 7.3 基線已通過。後續以該 run 的實際錯誤繼續逐責任區修正，並逐項檢查資源生命週期與既有行為。

- **後續編譯結果更新：** run `52910636311` 顯示 Center 與 Fighting 成功；Game.Server 編譯仍有 79 個 C# 錯誤，集中於 41 個檔案（69 個 using declarations、8 個 recursive patterns、1 個 coalescing assignment、1 個 CS0136 區域變數遮蔽）。Road 因依賴 Game.Server 而失敗。
- **已處理 GamePlayer 核心區：** 將 `GamePlayer.cs` 內 10 個 using declarations 轉成明確 using statements，將 3 個 switch expressions 改為 C# 7.3 switch／條件判斷；資源作用域維持原方法或原 if 區塊邊界，提早 return 仍會透過 using 正常 Dispose。另確認轉換後該檔不再含 using declarations 或 switch expressions。
- **驗證狀態更新：** 最新 run `52911176920` 正在對目前 `DDT-For-JS` 重新建置四個服務；GamePlayer 變更是否通過尚待結果。下一個待處理責任區為 GameServer 啟動／連線管理、TaskScheduler 與 EventCondition，之後再分別處理 Managers、GameUtils、Packets/Client、Consortia/Handle。

## 2026-12-31 — Nuxt 公會功能垂直切片補強

### 本輪移植方向
- 移植策略調整為新舊系統並行、按功能垂直切片推進；不再要求四個舊 C# 服務全部通過 C# 7.3 才能繼續 Nuxt 開發。
- 舊 C# 專案仍作為業務規則、封包與資料語意的參考實作；只有在某個移植切片確實需要舊服務時，才要求該責任區具備可執行／可驗證的相容性。

### 已完成實作
- 公會加入／申請 API 改為 SQLite immediate transaction，將角色是否已有公會、目標公會是否存在、人數上限與加入／申請寫入放進同一交易，避免併發請求在檢查與寫入之間產生狀態競爭。
- 會長審核 API 改為交易內重新驗證會長身分、申請狀態、目標角色會員狀態與人數上限；若申請人已加入其他公會，將該筆申請結束為拒絕，避免重複會員關係。
- 公會頁新增會長專用的入會申請清單與核准／拒絕操作，接通既有 applications GET 與 review POST API。
- 擴充遊戲功能整合測試：覆蓋拒絕申請、待審核清單清除與公會人數上限。
- 將 Migration regression workflow 的 push 觸發分支改為 DDT-For-JS，讓主開發分支直接提交 Nuxt 變更時也執行 typecheck、功能測試與 Nuxt build。

### 驗證狀態
- GitHub Actions run `52913157205` 已因本輪測試提交啟動；待確認完整 typecheck、遊戲功能整合測試與 Nuxt build 結果後，再更新為通過或記錄具體失敗。
- 本輪變更只處理 Nuxt 公會切片，未更動舊 C# 服務、SWF、舊 SQL Server schema 或既有部署目標。

## 2026-12-31 — Inventory equipment vertical slice

### Source behavior confirmed
- `Game.Server/GameUtils/PlayerEquipInventory.cs` defines EquipBag capacity 127 with equipment slots `0–30` and normal bag slots beginning at `31`.
- Confirmed category-to-slot rules include categories 1–9, 13–18, 27–29 and 40; categories 8/28 can occupy slots 7/8 and categories 9/29 can occupy slots 9/10. `GamePlayer.CanEquip` checks template `CanEquip` and character grade against `NeedLevel`.
- `ItemInfo.IsValidItem` uses `IsUsed`, `BeginDate`, and `ValidDate`; `PlayerEquipInventory.UpdateChangedPlaces` binds an item and starts its validity clock when first equipped.
- Legacy `IsUsed` and current equipped state are distinct concepts. The SQLite model now stores `is_used` separately from `is_equipped`, and legacy XML maps `IsUsed` to the former.

### Implemented
- Added migration `0006_item_templates` with a bounded `game_item_templates` catalog containing category, equip eligibility, required level, bag type, max stack, and ring metadata.
- Updated inventory equip/unequip to use immediate transactions, validate template existence / category / equip eligibility / level / expiry, move items to legacy equipment positions, swap displaced items into the source bag slot, and return unequipped items to the first free slot in `31–126`.
- Unsupported or ambiguous template categories are rejected instead of being assigned guessed slots.
- Extended migration tests for fresh v6 schema and v5-to-v6 data-preserving upgrade; extended HTTP integration tests for equipment placement, unequip, cannot-equip, insufficient-level, expiry, and legacy XML `IsUsed` behavior.
- Documented the remaining inventory parity gaps in `MIGRATION_MAP.md`.

### Verification and remaining gaps
- GitHub Actions run `52914307427` passed Nuxt/server TypeScript typecheck, authentication API test, static generation, and dist publication on code commit `cc8d2cdf8c4a2bd46e9a563912550739d12bf148`.
- Full migration regression for the final documentation/code head is queued as run `52914547082`; do not mark the inventory integration suite passed until that run completes.
- `game_item_templates` is intentionally not auto-seeded. The old SQL Server `Db_Produce` template export is not yet imported, so live items without a verified template row cannot be equipped.
- Special category mappings (including 31, 64, 70), ring slot 16 manual placement, full multi-bag movement, and player-stat recomputation remain open. This slice is not yet parity accepted.

## 2026-12-31 — SWF-first architecture correction

- Re-audited the Nuxt client after confirming that all in-game UI and player actions belong to the existing SWF. The /guild and /inventory Nuxt pages were unauthorized duplicate game interfaces and have been deleted.
- Removed guild/inventory links from the site navigation. /lobby now redirects directly to /game; it no longer renders a second character-stat, guild, inventory, or server-selection dashboard. /game remains only the launch shell that loads the original SWF through Ruffle.
- Removed CSS used only by the deleted game-feature pages. Backend guild/inventory APIs, SQLite schema, and domain tests were intentionally retained as isolated server-side prototypes; they are not counted as SWF-compatible migration.
- Updated MIGRATION_MAP.md and server/README.md: SWF is the sole game client; each feature must be traced from its original SWF sender / HTTP caller through the legacy handler, payload/XML/session contract, and data side effects before a Node replacement can be accepted.
- No SWF assets or legacy C# game behavior were modified. No new branch was created.
- Verification is pending on the latest commit. The next implementation work is protocol tracing and golden fixtures for original SWF requests, not additional Nuxt game pages.

## 2026-12-31 — Original SWF inventory and guild protocol trace

- Inspected the actual ActionScript senders in `Source Flash/src/ddt/manager/GameSocketOut.as` and constants in `ePackageType.as` / `ConsortiaPackageType.as`, then cross-checked the corresponding Game.Server handlers.
- Confirmed inventory move opcode 49 (`sendMoveGoods`) payload: byte source bag, int source place, byte destination bag, int destination place, int count, boolean allMove. It reaches `UserChangeItemPlaceHandler`, which handles bag-type transfers, stacking/swaps, store passcode, capacity, bag change transactions and other side effects.
- Confirmed opcode 47 is handled by `UserUnchainItemHandler`: payload is an int source slot; outside an active room it moves the item to the first empty EquipBag slot starting at 31. The SWF sender call site for this opcode remains to be located.
- Confirmed opcode 74 (`sendItemEquip`) is a query for another player's equipment list, not an equip mutation: boolean selector followed by player ID or nickname; `UserEquipListHandler` returns slots 0–30 plus player and gemstone data.
- Confirmed guild outer opcode 129 routes through `ConsortiaHandler` and `ConsortiaLogicProcessor`, which reads a 32-bit integer subcommand. Subcommand 0 applies/cancels guild application, 4 approves an applicant, and 5 deletes an application. Request subcommands are written as int by SWF; response subcommands are written as byte by the inspected server handlers.
- Added `SWF_CLIENT_PROTOCOL.md` with source-backed payloads, handler mappings, known side effects, non-parity warnings and remaining trace requirements. The REST equip endpoint is explicitly not equivalent to the SWF opcode 49/47 behavior.
- These are static source findings, not live wire-interoperability verification. No SWF or legacy server code was changed; no Node packet handler was claimed as complete.


## 2026-12-31 — SWF client request decoder implementation

- Added `server/protocol/clientRequests.ts` to decode the confirmed SWF request payloads for inventory move (opcode 49), equipment removal (47), equipment-list lookup (74), and guild application commands (outer opcode 129; subcommands 0, 4 and 5).
- Decoders use the SWF ByteArray big-endian integer/string-length representation and reject truncated payloads, unsupported guild subcommands and unexpected trailing bytes. Boolean decoding matches Flash `ByteArray.readBoolean` (any non-zero byte is true); signed negative item counts are preserved for the original C# handler's disconnect policy.
- Added executable decoder regression tests and included them in `npm run test:migration`.
- This is the first executable Node-side protocol layer, not a complete game-service replacement: request dispatch, legacy business rules, SQL transaction parity, response serialization and live SWF interoperability remain to be implemented and verified.


## 2026-12-31 — CI compatibility fixes and inventory wire-schema expansion

- The first regression run caught Node 22 `--experimental-strip-types` rejecting TypeScript constructor parameter properties. Replaced the parameter property with a normal typed field assignment.
- A subsequent test run caught a literal escaped newline in the test file; corrected it and re-ran the complete CI workflow.
- Confirmed the migration regression suite and Nuxt build passed on commit `5e8f8c760076775bf6cc74b6faa08704f6fd2679`; static output was also published successfully to `dist`.
- Cross-checked `AbstractPacketLib.SendUpdateInventorySlot` and `SendUserEquip` against `ItemInfo`. The existing SQLite inventory schema lacked multiple fields that the original SWF packet serializers emit: judge flag, strengthen experience/time, hole 5/6 level and experience, gold-equipment reference and validity window, latent-energy values, plus template picture/refinery level.
- Added migration `0007_inventory_wire_fields` to persist those fields without dropping or rewriting existing inventory rows. Added upgrade assertions for defaults and preservation; the new migration's CI run is pending.
- Remaining hard blocker before claiming game-protocol parity: the new decoders are not yet connected to a production game TCP dispatcher, and the character/gemstone/texp data required by the opcode 74 equipment response still needs schema and serializer coverage. The next implementation should wire authenticated TCP sessions and actual packet handlers, not expand website UI.


## 2026-12-31 — SWF LOGIN 封包外層解析補齊

- 依據原始 `GameSocketOut.sendLogin`、`PackageOut` 與 `UserLoginHandler`，確認 LOGIN opcode 為 1，封包內容依序為 Build Int32、clientType Int32、RSA 密文。
- 新增 `decodeLegacyLoginRequest`，負責拆出版本、clientType 與密文；保留舊端 `clientType === 69` 的特殊忽略行為，不將它誤判成一般登入。
- 登入明文日期改為日曆日期驗證，拒絕例如 2 月 31 日的無效日期。
- 擴充登入協定測試，涵蓋 opcode、封包截斷、特殊 clientType、密文切分與日期邊界。
- 此次完成的是可驗證的 LOGIN 外層解析；RSA 私鑰解密、SQLite 帳號驗證、玩家角色載入及登入後封包序列仍未完成，不能宣稱 SWF 已可登入。


## 2026-12-31 — LOGIN 解碼錯誤封裝與回歸修正

- CI 首輪測試發現 Node.js 原生 TextDecoder 在 fatal UTF-8 模式遇到非法位元組時會拋出 TypeError，與協定層統一的 LegacyLoginPayloadError 契約不一致。
- 已將解碼例外轉換為 LegacyLoginPayloadError，讓 TCP 層可一致處理格式錯誤；另補上 2 月 29 日（非閏年）日期邊界測試。
- 本次修正以失敗 CI 的實際堆疊為依據，不更動正常登入資料格式。


## 2026-12-31 — Legacy RSA private-key adapter

- 依舊系統 GameServerConfig.PrivateKey、BaseAppConfig 與 WorldMgr.Init，確認金鑰格式為 .NET RSACryptoServiceProvider.ToXmlString(true) 的 RSAKeyValue XML，從 appSettings 載入。
- 新增 XML RSA 私鑰匯入器，轉為 Node.js KeyObject；解密使用 PKCS#1 v1.5（對應 Flash fOAEP=false / C# Decrypt(..., false)）。
- 新增以動態產生 RSA 金鑰的端到端測試：XML 匯入、公開金鑰加密、私鑰解密、錯誤金鑰與錯誤密文。
- 所有匯入／解密失敗對協定層統一回傳泛化錯誤，不將 OpenSSL 例外細節暴露給客戶端。
- 目前是已測試的解密 adapter；尚未接入 TCP LOGIN dispatcher，也未完成 SQLite 帳號／角色驗證。


## 2026-12-31 — Node 22 RSA padding相容性修正

- Node 22.12 所用 OpenSSL 組態拒絕直接使用 RSA_PKCS1_PADDING 私鑰解密；CI 的實際錯誤證明不能依賴該 API。
- 改用 OpenSSL 原生 RSA_NO_PADDING 私鑰運算，再對 PKCS#1 v1.5 type-2 編碼區塊進行全長掃描與分隔符驗證；密文長度、區塊型別、至少 8-byte padding 均有檢查。
- 新增錯誤 padding 區塊測試。協定邊界仍只暴露同一泛化解密錯誤；尚未把此 adapter 接入網路 handler。


## 2026-12-31 — SWF 加密登入金鑰切換驗證

- 依 ByteSocket 原始碼確認：SWF TCP 連線預設即使用加密，LOGIN 封包先使用固定預設 key；送出 LOGIN 後才切換至 RSA 明文內的 8-byte session key。
- 新增雙端 codec 測試，驗證預設 key 解出 LOGIN、雙端切換 session key 後可正確交換加密遊戲封包與登入回應。
- 此測試補足 RSA 明文解碼之外的協定狀態轉換；仍不代表已完成 GamePlayer.LoadFromDatabase 或完整登入後初始化封包序列。


## 2027-01-01 — Original SWF loader and LoginSelectList audit

### SWF entry and bytecode findings
- Audited the actual binaries: Loading.swf is CWS v12 with document class Loading; DDT_Loading.swf is FWS v10 with document class DDT_Loading and 87 DoABC blocks; Launcher.swf is ZWS/LZMA v15 and remains unparsed.
- Added a read-only AVM2 disassembly probe for Loading.swf. It confirms the outer loader reads user/key/rid/enterCode/isGuest/config, loads config and MD5, then calls LoginSelectList.ashx.
- The loader reads Item[0].IsFirst. Bytecode performs IsFirst <= 1 (lessequals); values <=1 enter RegisterLuncher, while values >1 branch to direct DDT_Loading.swf. An empty Item list takes the blank-NickName RegisterLuncher branch. AVM2 QName indices resolve to Item=240, IsFirst=249, NickName=250, Sex=251.
- Loading.swf contains a createLogin method with a hard-coded test64 CreateLogin.aspx URL and fixed key, but no callsite was found in the traced normal loading path. Runtime reachability remains unconfirmed.

### HTTP and database contract
- Confirmed Tank.Request/LoginSelectList.ashx.cs calls PlayerBussiness.GetUserLoginList(username), which calls SP_Users_LoginList(@UserName NVARCHAR(200)).
- FlashUtils.CreateUserLoginList returns Item attributes ID, UserName, NickName, Grade, Repute, Sex, WinCount, TotalCount, ConsortiaName, Rename, IsVIP, VIPLevel, ConsortiaRename, EscapeCount, IsFirst and LastDate.
- Nuxt currently implements the CreateLogin bridge and ServerList.ashx.ts, but no LoginSelectList.ashx compatibility route. The SWF still relies on the REQUEST_PATH in the supplied config to reach the legacy endpoint.
- Player34.bak received a raw-byte SQL text scan only (not a SQL Server restore): 47 CREATE PROCEDURE and 16 CREATE VIEW text definitions were found, including V_Sys_Users_Detail, but no SP_Users_LoginList body. A query against V_Sys_Users_Detail is only an inference.

### Resource audit and implementation
- The runtime XML ZIP contains 101 entries: 96 active XML files and 5 backups. Its 96 SWF source references include 83 ui/spain, 12 ui/vietnam and 1 ui/zh_cn paths; only 7 exact paths exist in the checked asset tree.
- 85 missing paths have same-name Vietnam candidates (case-insensitive); 4 have no candidate: gameiii.swf, inviteFriends.swf, loading.swf and lottery.swf.
- The union of NEWBIE/NORMAL startup declarations is 17 modules, plus 10 deferred modules. All 27 currently reference missing exact paths but have same-name Vietnam candidates. Candidate equality is not yet proven; original XML and SWF assets remain unchanged.
- Added/extended read-only tools for Flash asset staging, ZIP CRC/path auditing, SWF binary metadata, and Loading.swf AVM2 disassembly. No original SWF binary or in-game UI was modified.
- Updated AI-KNOWLEDGE/03_MODULES/CLIENT_LOGIN_FLOW.md (section 42) and AI-KNOWLEDGE/04_REFACTOR/全系統重構研究.md (section 11) as the authoritative research records.

### Verification and remaining work
- GitHub Actions run 53006677510 passed typecheck, all migration regression suites, Loading.swf AVM2 disassembly, and Nuxt build.
- This verifies static analysis and build only; browser Ruffle login and in-game runtime have not been smoke-tested.
- Next: capture the deployed LoginSelectList XML and confirm IsFirst values; recover SP_Users_LoginList or its exact query semantics; validate the 85 candidate SWFs; parse Launcher.swf; then run original SWF through Ruffle. Do not replace Loading.swf or patch the original xml.png before those checks.


## 2027-01-01 — ZWS loader probe 與登入橋接核對

- 擴充 `scripts/audit-swf-loader-flow.py`：支援 FWS、CWS、ZWS 三種 SWF 容器；ZWS 使用 Python 標準函式庫 `lzma` 的 raw LZMA1 decoder，並核對解壓後長度。原始 SWF 僅讀取，不會被改寫。
- CI 新增對 `Launcher.swf` 的解壓／ABC 探測步驟。程式碼已提交；此記錄不代表該次 Actions 已成功，需以 run `53072470734` 或後續最新 run 的實際步驟結果為準。
- 逐行比對 `CreateLogin.aspx.cs`、`BaseInterface.UnEncryptLogin` 與 Nuxt `launch.post.ts`：六段 content 格式、`srv|login` 標記，以及 MD5 輸入 username + password + timestamp + LoginKey 的順序一致。此為憑證橋接格式相容，不代表整體登入完成。
- 確認 `CreateLogin.aspx.cs` 驗證後呼叫 `PlayerManager.Add`；Loading.swf 後續仍會呼叫 `LoginSelectList.ashx`。舊 handler 最後輸出 Result XML envelope；無符合玩家資料時回傳 `value="false"`，成功時回傳 PlayerInfo 對應 Item。
- 確認 Nuxt 尚無 `LoginSelectList.ashx` 相容路由。原始 repo config 的 REQUEST_PATH 是 localhost 舊服務路徑；Nuxt 不會將該檔當正式設定發佈，實際設定由必填的 `NUXT_GAME_CONFIG_URL` 提供。部署設定尚未讀取或端到端驗證。
- `GameRuffle.vue` 尚未傳入 `rid`、`enterCode`、`isGuest`。因正確來源與缺省語義尚未確認，沒有填入臆測值。這三個參數與 LoginSelectList Node 相容路由仍是原版 SWF 登入鏈的未完成項目。


## 2027-01-01 — LoginSelectList 第一階段 Node route

- 新增 `server/routes/LoginSelectList.ashx.ts`，以 SQLite 帳號／角色資料回傳舊版 Result/Item XML，並提供 XML attribute escaping。
- 新增 `server/utils/legacyLoginList.ts`，單元測試覆蓋正常 Item、特殊字元跳脫、空角色與日期格式。
- 角色清單目前可回傳已存在的 Nuxt 角色；缺少的舊版統計／VIP 欄位暫回傳 0／false，`IsFirst=2` 是已存在角色可進入 DDT_Loading 的暫定推論。這不是完整舊資料遷移，限制已寫入 SWF_RUNTIME_AUDIT.md。
- 未驗證的舊版 stored procedure 副作用未被臆測或複製。下一階段需將缺少的 PlayerInfo 欄位補入模型，並以實際舊 SQL procedure／資料校正。


## 2027-01-01 — LoginSelectList 帳號工作階段綁定

- 原版 `LoginSelectList.ashx` 只帶 username，舊 C# handler 讀取但未驗證 password；若 Node route 直接依 username 查 SQLite，任何人都可枚舉其他帳號的角色資料。
- 已在 `server/routes/LoginSelectList.ashx.ts` 加入現有 Nuxt session 驗證，並要求查詢 username 與已登入帳號正規化後完全一致；未登入或帳號不符時仍回傳舊版 `Result value="false"` XML envelope，避免洩漏角色資料且維持 SWF 可解析格式。
- 此變更不修改 SWF、不更動 XML 成功回應欄位，也不將 password 或 rnd 誤當成認證資料。
- Commit：`314a15f7a277ad38ea3332f94b1d3655f0cc62d4`。Nuxt typecheck、完整 migration regression 與 Ruffle 瀏覽器端 cookie 傳遞尚待最新 CI／實機驗證；在確認 SWF 請求確實帶有同源 session cookie 前，不標記端到端登入完成。


## 2027-01-01 — SWF Request base-path alignment

- Compared the SWF's configured `REQUEST_PATH` (`/Request/`) with Nuxt's route filesystem. The first compatibility handler existed at `/LoginSelectList.ashx`, which does not match the legacy URL the SWF constructs.
- Added `server/routes/Request/LoginSelectList.ashx.ts` as a thin re-export of the existing handler, exposing the exact `/Request/LoginSelectList.ashx` path without duplicating authentication, SQL, or XML behavior.
- Updated `SWF_RUNTIME_AUDIT.md`: deployment config must point to the Nuxt same-origin `/DDTank41/Request/` (or the actual baseURL plus `/Request/`), not the source asset's localhost URL.
- Commits: `37602f5c1fd284813d70d867002d1ba775e79edf` (route), `ebaed9e60e78d83bddb66e96c0dee3ad4368d9e9` (audit record).
- Browser/Ruffle cookie propagation and CI validation remain unverified; do not mark the login chain complete.


## 2027-01-01 — Ruffle Cookie 條件與遊戲憑證快取防護

- 追查 `GameRuffle.vue`、`game.vue`、launch API 與 session cookie 設定。確認頁面從 Nuxt 同源 API 取得 launch 資料，Ruffle 載入同源 SWF；Loading.swf 後續依外部 config 的 REQUEST_PATH 發送 LoginSelectList。
- 依 Ruffle JS API 文件，SWF HTTP 請求預設採 Fetch `same-origin` credentials；頁面 origin 的 Cookie 自動允許。跨來源需額外 credential allow-list，且仍受 CORS 與 SameSite=Lax 限制。因此部署必須讓 REQUEST_PATH 與 Nuxt 頁面同源；跨來源模式未實作、未驗證。
- launch API 回傳短效遊戲憑證，已補上 `Cache-Control: no-store, private, max-age=0` 及 `Pragma: no-cache`，避免憑證被快取。Commit：`76150050e1ecd117dfb8e087778c596715a19649`。
- 逐行核對舊 `Tank.Request/CreateLogin.aspx.cs`：舊端會將解密帳號與密碼 Trim/ToLower 後交給 PlayerManager；Nuxt 以小寫密碼計算 MD5，傳給 Ruffle 的 key 則轉大寫。此大小寫流程尚未通過 SWF TCP LOGIN 實測。
- `rid`、`enterCode`、`isGuest` 雖由 Loading.swf 讀取，但目前找不到可證明的 Nuxt 值來源或預設語義；未加入臆測值。
- 本次完成程式碼安全修正與靜態協定追查；瀏覽器 Ruffle Cookie 擷取及真實登入仍未驗證。


## 2027-01-01 — 舊版網站登入入口參數交叉驗證

- 找到並檢查 `Tank.Flash/LoginGame.aspx.cs`。確認舊網站登入先驗證 Session，再產生 GUID 臨時密碼，使用 MD5(name + password + time + LoginKey) 呼叫 CreateLogin。
- 舊端收到 CreateLogin 的 `0` 後，只把 `user` 與大寫 `key` 附加到 FlashUrl。Nuxt launch API 的臨時密碼簽章及大小寫轉換與舊入口一致。
- 因舊網站一般登入入口沒有傳 `rid`、`enterCode`、`isGuest`，Nuxt 保持不傳這三欄是有原始 C# 呼叫端依據的相容決策，不是漏做。其他特殊 launcher 入口的參數需求仍待查。
- 尚未取得舊部署的 FlashUrl appSettings 值，不能確認 config query 的實際來源；也尚未執行真實瀏覽器 SWF/TCP 登入。


## 2027-01-01 — LoginSelectList Sex 欄位型別核對

- 新增 `test-legacy-login-list.mjs`，涵蓋 Sex 0/1 對應 XML false/true、禁止輸出數字字串、XML 特殊字元跳脫、成功／失敗 envelope、空暱稱、IsFirst 與日期格式；已納入 `npm run test:migration`。
- 後續沿 C# 資料讀取鏈追查，確認 `InitPlayerInfo` 將 SQL Sex 轉為 bool，`CreateUserLoginList` 將 bool 寫入 XAttribute。因此原 Node `player.sex === 1` 的布林輸出才是正確相容行為。
- 中途嘗試的數字輸出已回復；未保留錯誤修改。


## 2027-01-01 — SWF LoginSelectList HTTP integration regression

- 擴充 `test-game-features.mjs`，使用實際 Nuxt test server、註冊帳號與 session cookie 呼叫原版 SWF 使用的 `/Request/LoginSelectList.ashx`。
- 驗證同帳號登入 session 能取得 legacy XML Item、Sex 維持 C# bool 輸出；另一帳號 username 不得透過同一 session 列舉角色；未登入請求必須回傳失敗 envelope 且不洩漏 Item。
- 此測試覆蓋真實 HTTP 路由、Request 子路徑 alias、SQLite 查詢與 session guard；仍不等同於 Ruffle 內部 URLLoader 的瀏覽器 Cookie 實測。


## 2027-01-01 — LoginSelectList 空暱稱分支相容修正

- 依原始 C# handler 的控制流程確認：SQL 結果 0 列才回傳失敗；若結果有列但所有 NickName 都是空字串，雖然不輸出 Item，仍設定 Result value=true。
- Node serializer 已修正為區分零列與空暱稱列，並比照 XElement 輸出空成功 Result 的 self-closing XML。
- 單元測試補上「空暱稱列成功但沒有 Item」及「零列失敗」兩個不同案例。


## 2027-01-01 — inviteFriends.swf 資源型別修正與 CI 驗證

- 重新逐項核對 `ui/vietnam/xml/inviteFriends.xml`、`InviteFriendsMainView.as`、`InviteFriendItem.as`。XML 的 `source` 指向 `ui/spain/swf/inviteFriends.swf)；背景使用 `resourceLink`，按鈕使用 `backStyle`，而 `rewardBntMc` 由 AS3 以 `MovieClip` 型別取得，不能只匯出 Bitmap。
- 修正 SWF 產生器：匯出 XML/AS3 需要的 7 個 Bitmap 資源，另建立真正的 `DefineSprite` MovieClip（內含獎勵按鈕圖像）並匯出為 `inviteFriendsMainView.rewardBntMc`。這些是重建用的簡易程序生成圖像，不是找回的原版美術素材。
- 擴充 `Nuxt/scripts/audit-swf-binaries.mjs)：解析 `ExportAssets` 與 `DefineSprite`，檢查 8 個必要資源名稱存在，並確認 `rewardBntMc` 對應的匯出 ID 確實是 MovieClip。
- 區分兩個模組：`invite.swf` 對應一般房間邀請 UI（好友／公會成員／大廳玩家／最近聯絡人清單，並向遊戲房間發送邀請）；`inviteFriends.swf` 對應邀請碼、Facebook 分享、邀請人數及推薦獎勵。兩者不可互相改名替代。現有 `invite.swf` 在 Spain/Vietnam 路徑的 blob SHA 相同。
- SWF 產生工作流程成功：run `53097085790`。Migration regression suite 成功：run `53097211687`，包含 Nuxt dev 啟動、完整 migration tests、Flash asset audit、SWF binary audit、舊 Loading/Launcher 檢查及 Nuxt build。
- 已以二進位解析再次核對產物：FWS v10、宣告長度與實際長度均為 11,254 bytes、8 個 ExportAssets、`rewardBntMc` 的匯出 ID 9 存在於 DefineSprite。
- 尚未在 Ruffle 中實際載入並驗證 UI 顯示、按鈕互動與遊戲封包流程；因此目前狀態是「資源結構與 CI 驗證通過」，不是「Ruffle／遊戲內功能驗收完成」。
