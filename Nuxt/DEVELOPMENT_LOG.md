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


## 2026-12-30 — 合併遷移基線與登入日誌安全修正

- PR #1 已合併至 `DDT-For-JS`（squash commit `6dbd98d`）：包含 npm clean-install 修復、Nuxt migration regression CI、Center 玩家登錄器與 Fighting 房間登錄器測試，以及四服務封包盤點工具。此合併只建立可驗證的遷移基線，不代表四服務功能 parity 完成。
- PR #2 已合併至 `DDT-For-JS`（squash commit `8c5e7ac`）：修正 `Game.Server/Packets/Client/UserLoginHandler.cs`，移除登入逾時日誌中的明文密碼，保留帳號與 timeout 訊息；未更動登入判斷、封包處理、回應或斷線流程。
- 對四服務及共用核心抽查 12 個 C# 專案：均明確設定 `LangVersion 7.3`。目前 target framework 仍混用 `net472` 與 `net48`；語言版本已有明確基線，執行平台尚未統一。
- 新增 Windows MSBuild CI 工作流 `.github/workflows/legacy-csharp-build.yml`，以 C# 7.3 restore/build Center.Service、Fighting.Service、Game.Server、Road.Service，讓後續 C# 修改有實際編譯器驗證，不再只靠靜態盤點。
- 此工作流尚待 PR CI 執行；在結果出爐前，不宣稱舊 C# 服務已成功編譯。後續依實際 build errors 修復，再評估 net472/net48 統一方向。


## 2026-12-30 — C# 7.3 首輪編譯錯誤與相容性修正

- Windows MSBuild 首輪編譯（PR #3 初始提交）證實，專案的 `LangVersion=7.3` 設定與實際源碼不一致：`Game.Base/ResourceUtil.cs`、`SqlDataProvider/DAL/SqlHelperParameterCache.cs`、`SqlDataProvider/DAL/SqlHelper.cs` 使用 C# 8 using declarations；`SqlDataProvider/Data/ItemInfo.cs`、`SqlDataProvider/Data/QuestDataInfo.cs` 使用 C# 8 switch expressions。
- 依官方 C# 7.3 語法要求，將上述 using declarations 改為傳統 using statements，將 switch expressions 改為 switch statements。資源釋放順序維持為內層物件先釋放、外層連線後釋放；條件分支與回傳值保持一致。
- 目前已更新 PR #3，等待同一組 Windows MSBuild 工作流重新驗證。修正尚未宣告通過，後續以最新 CI 的完整建置結果為準。


## 2026-12-30 — C# 7.3 編譯擴大至 Bussiness 與 Center.Server

- 第二輪 MSBuild 在完成 `SqlDataProvider` 後，進一步發現 `Bussiness` 共用層仍有大量 C# 8 using declarations，並在 `Bussiness/Interface/BaseInterface.cs` 發現 switch expression。
- 已依各 using declaration 所在的最內層程式區塊轉換成 using statement，維持原本宣告作用域及離開作用域時的 Dispose 時機；涉及 WorldEventMgr、ManageBussiness、SubActiveMgr、ShopMgr、BaseInterface、NewTitleMgr、ItemBoxMgr、EventLiveMgr、EventAwardMgr、DropMgr、AchievementMgr、AccumulActiveLoginMgr、PlayerBussiness。
- 第三輪 MSBuild 隨後進入 Center.Server，找到 `Center.Server/Statics/LogMgr.cs` 與 `Center.Server/ServerMgr.cs` 的兩處 using declarations，已轉換為 C# 7.3 using statements。
- `BaseInterface.CreateInterface` 的字串 switch expression 已改為傳統 switch，保留三種 provider 對應及預設 null 分支。
- 最新 Windows MSBuild 正在重新建置；尚未通過前不宣稱四服務編譯完成。建置警告另包含 System.Data/System.Web 參考為 x86、專案目標為 MSIL 的架構不一致，需在編譯通過後追查來源與部署影響。


## 2026-12-30 — C# 7.3 四服務平行建置結果與下一步

### 最新實際建置結果
- PR #3 head：`917b3143d75ebaced4686f4e533bf8f35ab08389`；Windows MSBuild workflow run：[`52743672362`](https://github.com/KaraChicken/DDTank41/actions/runs/52743672362)。四個服務以 matrix 平行建置。
- Center.Service：**Build succeeded**。
- Fighting.Service、Game.Server、Road.Service：**Build failed**。三者的失敗均指向共同參考的 `Game.Logic` 專案，不能解讀成三個服務各自已有獨立錯誤；目前已定位到的編譯錯誤是共享程式碼仍包含 C# 8 語法。
- `Game.Logic` 目前確認的 C# 8 語法錯誤：using declarations 位於 `BallMgr.cs`、`CardBuffMgr.cs`（兩處）、`PveInfoMgr.cs`、`NPCInfoMgr.cs`、`MissionInfoMgr.cs`；recursive patterns 位於 `ExerciseMgr.cs`、`PVEGame.cs`、`BaseGame.cs`。MSBuild 回報 CS8370。
- 因共享的 `Game.Logic` 尚未通過，現階段只有 Center.Service 可確認建置成功；四服務整體 C# 7.3 驗證仍未通過。先前已修正的 20 個檔案並不代表全庫相容性已完成。

### 下一步執行順序
1. **先修正 Game.Logic 的已知 C# 8 語法**：逐檔檢查上述 using declarations 的原始作用域與資源釋放時機，再轉成 C# 7.3 using statements；逐一檢查 recursive pattern 的 null／型別／屬性判斷語意，再改寫為等價的 C# 7.3 條件判斷。不得只為消除編譯錯誤而改變分支順序、短路行為、例外路徑或 Dispose 順序。
2. **做全庫 C# 7.3 語法盤點**：以 Roslyn／編譯器結果為準，涵蓋四服務及其所有共享專案；再擴大到其餘 active 專案，避免每輪只修下一個編譯器首先遇到的錯誤。regex 掃描只作輔助，不作相容性結論。
3. **重跑四服務 Windows MSBuild matrix**：確認 Game.Logic、Fighting.Service、Game.Server、Road.Service 全部成功；若出現新錯誤，依錯誤所在共享層一次處理同一責任區，並保留每輪 build log。
4. **處理非阻斷警告**：追查 System.Data／System.Web 參考顯示 x86、專案目標為 MSIL 的 MSB3270 架構警告，確認參考組件來源、實際載入架構及部署目標後再決定是否調整；不得直接將整體平台改成 x86。
5. **完成變更前後行為核對**：對每個修改檔比較 diff，檢查控制流程、例外處理、回傳值、資料庫呼叫、資源生命週期及既有功能；補上可自動化的針對性測試。四服務編譯通過後，再合併 PR #3，然後進入執行平台／Target Framework 統一評估，不提前 retarget。

### 目前不在本輪處理的項目
- 不調整 `TargetFramework`，也不把 C# 語言版本升回 8.0；本階段目標仍是驗證並修復 C# 7.3。
- 不因 Center.Service 已成功就宣告四服務完成；也不將共享 Game.Logic 編譯失敗重複計算為三組不同根因。
- 不在缺少實際架構證據時變更 x86／MSIL 平台設定。
