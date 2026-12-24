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
- [SQL_LOG_PERSISTENCE.md](SQL_LOG_PERSISTENCE.md): CountBussiness stored-procedure channel, ItemRecordBussiness SqlBulkCopy tables, Game/Center log producers and timers, missing tracked `countDb` runtime setting, and Log_Money ordinal mapping discrepancies (Section 61).

## Important distinction

The main solution `DDTank 3.0.sln` lists 11 projects. `Request.sln` lists 5 projects, with overlap. Additional project files exist outside these solution memberships. Do not assume one solution represents the entire repository.

## Next analysis

- Trace all CountBussiness.SetConfig and four count-procedure callers; establish whether the static connection/config fields are initialized in the active service path.
- Recover the missing fourth reporting/count database candidate `Db_Count` (backup/export/deployment package); reconcile its four CountBussiness procedures and five Log_* tables, then compare DDL with ItemRecordBussiness ordinal mappings and actual service config.
- Trace every LogMoneyAdd overload caller and confirm whether the GameServer record timer is initialized by any derived/external code.
- Complete repository-wide call-site reconciliation for the five Player34 item procedures; identify whether the parameter mismatch is addressed by another build/schema.
- Validate the external Player34 T-SQL export against an independently restored copy if a safe SQL Server environment becomes available; do not assume live-deployment equivalence.
- Continue the three-database inventory (510 procedures, 22 views, 15 scalar functions, 2 table-valued functions) and add the suspected `Db_Count` catalog only when authoritative DDTank 4.1 evidence is recovered.
- Trace how launcher/site supplies RSA public key and account credential fields.
- Catalogue packet payload schemas and state transitions.
- Trace Game↔Fighting room/game lifecycle and reward persistence.
- Audit peer authentication and packet integrity.
- Recover the missing Flash main application source.
