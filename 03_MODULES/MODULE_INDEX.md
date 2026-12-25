# Module Index

Source: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

This classification is based on observed top-level directories, solution membership, project files, configuration, and source entry points. Functional boundaries and full runtime topology remain subject to further tracing.

## Confirmed solution/project groupings

| Group | Observed projects / directories | Evidence | Status |
|---|---|---|---|
| Flash client source | `Source Flash` | ActionScript project metadata; many source modules; declared main application file is missing | PARTIAL |
| Launcher family | `Source Launcher` | Gun321.Client, GunDaiVietLauncher, ZGunLauncher project files; launcher README | DISCOVERED |
| Game runtime | `Game.Server`, `Game.Logic`, `Game.Base` | Included in main solution; source startup and client login flow | ANALYZED-INITIAL |
| Road service host | `Road.Service` | Program/ConsoleStart creates and starts GameServer; service hosting action also exists | ANALYZED-INITIAL |
| Fighting service | `Fighting.Service`, `Fighting.Server` | Program/ConsoleStart creates and starts FightServer | ANALYZED-INITIAL |
| Center service | `Center.Service`, `Center.Server` | Program/ConsoleStart creates and starts CenterServer; WCF service startup | ANALYZED-INITIAL |
| Shared business/data | `Bussiness`, `SqlDataProvider`, `Tank.Data` | Project files and project references | DISCOVERED |
| Web/request endpoints | `Tank.Request` | Separate Request.sln; ASP.NET handlers including Login.ashx | ANALYZED-INITIAL |
| Admin web application | `GameAdmin` | AdminGunny.csproj, ASP.NET pages and Web.config | DISCOVERED |
| Flash-related libraries | `Tank.Flash`, `Road.Flash` | Project files and references | DISCOVERED |
| Launcher API | `Source Launcher/api` | composer.json identifies a PHP project and dependencies | DISCOVERED |
| Database artifacts | `Database` | Tracked .bak database backup files | DISCOVERED |

## Runtime bootstrap and protocol

- [RUNTIME_BOOTSTRAP.md](RUNTIME_BOOTSTRAP.md): executable startup paths, service roles, configured listeners, and peer connector topology.
- [SERVER_PEER_LIFECYCLE.md](SERVER_PEER_LIFECYCLE.md): Center peer registration, Game↔Fighting bridge, room lifecycle, and reconnect behavior.
- [PROTOCOL_TRANSPORT.md](PROTOCOL_TRANSPORT.md): TCP framing, packet header, RSA login exchange, Game-client stream transform, and security review observations.
- [PACKET_CATALOG.md](PACKET_CATALOG.md): initial packet handler maps for Game↔Center and Game↔Fighting, scoped by direction.
- [CLIENT_LOGIN_FLOW.md](CLIENT_LOGIN_FLOW.md): Flash→Tank.Request→Center→Game login and credential handoff.
- [SQL_ITEM_PERSISTENCE.md](SQL_ITEM_PERSISTENCE.md): item C# Add/Store/Update/Delete/Read call contracts, ItemInfo row mapping, inventory lifecycle, Sql_DbObject execution semantics, and DDT-web comparison. SQL-side Player34 procedure/table evidence and the C# parameter mismatch are recorded in Sections 50–51 of `01_ENTRY/CURRENT_STATE.md`.
- [SQL_LOG_PERSISTENCE.md](SQL_LOG_PERSISTENCE.md): CountBussiness stored-procedure channel, ItemRecordBussiness SqlBulkCopy tables, Game/Center log producers and timers, missing tracked `countDb` runtime setting, and Log_Money ordinal mapping discrepancies (Sections 61–62, 70).
- [SQL_CROSS_REPOSITORY_CORRELATION.md](SQL_CROSS_REPOSITORY_CORRELATION.md): pinned-source comparison of Re-DDT 4.1, DDT-web, DDT 6600, public 4.1 fork lineages, the Linux/MariaDB port, older 4.1 configs that explicitly name Db_Count, and setup-video/Wiki provenance; includes backup provenance, CountBussiness callers, SetConfig gap, countDb configuration divergence, SQL conversion failures, and operational setup documentation (Sections 70–73).

- [SQL_EXECUTION_SEMANTICS.md](SQL_EXECUTION_SEMANTICS.md): DAL SqlHelper overload behavior, dynamic stored-procedure parameter discovery/cache, synchronous versus asynchronous execution paths, transaction/result handling, Sql_DbObject async lifecycle audit, and CountBussiness runtime configuration cross-check (Sections 68–69).
- [全系統重構研究.md](../04_REFACTOR/全系統重構研究.md): 中文全系統重構研究，涵蓋服務端、協定、登入、PHP／ASP.NET、Flash、Launcher、腳本、建置、風險及分階段遷移方案。此文件中的目標架構與階段均為提案，非已實作現況。
- [LAUNCHER_API_AUDIT.md](LAUNCHER_API_AUDIT.md): PHP Launcher API 13 個 endpoint、Eloquent／SQL Server、Launcher XML 契約、角色查詢、CreateLogin、支付／轉點、class.account 帳務方法及 Launcher 憑證日誌風險（Sections 64、66）。

## Parallel modernization track: Nuxt.js + SQLite

此路線只研究新系統設計，不取代原始碼還原研究。統一前言與章節編排見 [05_NUXT_SQLITE/FOREWORD.md](../05_NUXT_SQLITE/FOREWORD.md) 及 [05_NUXT_SQLITE/TABLE_OF_CONTENTS.md](../05_NUXT_SQLITE/TABLE_OF_CONTENTS.md)。
- [05_NUXT_SQLITE/README.md](../05_NUXT_SQLITE/README.md): Nuxt 4 + Nitro + SQLite 目標架構、部署限制、安全、API、交易與分階段實作。
- [05_NUXT_SQLITE/DATA_MODEL.md](../05_NUXT_SQLITE/DATA_MODEL.md): 新系統帳號、session、server catalog、launch ticket、payment order、ledger 與 audit 概念模型。
- [05_NUXT_SQLITE/MIGRATION_MATRIX.md](../05_NUXT_SQLITE/MIGRATION_MATRIX.md): 舊 Launcher API 到新模組的遷移對照、優先級與切換閘門。

## Important distinction

The main solution `DDTank 3.0.sln` lists 11 projects. `Request.sln` lists 5 projects, with overlap. Additional project files exist outside these solution memberships. Do not assume one solution represents the entire repository.

## Next analysis

- Continue original reverse-engineering route: complete PHP class.account method-to-SQL/SOAP mapping; Tank.Request and GameAdmin endpoint authorization/side effects; Game↔Center and Game↔Fighting payload/state machines; Flash bootstrap/assets; script runtime; build/deployment reproducibility.
- In parallel, execute NUXT-SQLITE N0 PoC: Nuxt 4 + Node runtime, SQLite driver comparison, migration runner, WAL/foreign-key/busy-timeout configuration, backup/restore, and write-contention benchmark. Keep it isolated from legacy production data.
- Complete repository-wide audit of Timer, ThreadPool, Socket, WCF, encryption toggles, static/global state, and shutdown/resource lifecycles.
- Trace all CountBussiness.SetConfig and four count-procedure callers; recover the suspected fourth reporting database only from authoritative DDTank 4.1 evidence.
- Reconcile all LogMoneyAdd overload callers and GameServer record timer initialization.
- Complete repository-wide call-site reconciliation for the five Player34 item procedures and their C# parameter contracts.
- Validate external Player34 T-SQL export against an independently restored copy if a safe SQL Server environment becomes available; do not assume live-deployment equivalence.
- Continue the three-database inventory (510 procedures, 22 views, 15 scalar functions, 2 table-valued functions), and add Db_Count only when authoritative DDTank 4.1 evidence is recovered.
- Recover or explain the missing Flash main application source and complete Flash class/SWF/resource dependency inventory.
- Catalogue full packet payload schemas and state transitions; trace Game↔Fighting room/game/reward lifecycle.
- Audit peer authentication, packet integrity, launcher TLS validation, and all web/API authorization boundaries.
- Use `04_REFACTOR/全系統重構研究.md` as a proposal document only; update its priorities when new source evidence changes dependency or risk assessments.
