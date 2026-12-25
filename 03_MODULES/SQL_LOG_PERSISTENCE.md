# SQL Log and Count Persistence — Sections 61–62

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Status: C# producer, scheduling, bulk-copy mappings, and tracked runtime configuration have been inspected. Target SQL table DDL, live deployment configuration, and actual runtime outcomes remain unverified.

## 1. Two independent persistence channels

### CountBussiness: stored-procedure count channel

`Bussiness/CountBussiness.cs` exposes four write methods:

| C# method | Procedure | Input contract |
|---|---|---|
| `InsertContentCount` | `Modify_Count_Content` | 21 `clientInfos` values (including the concatenated `ScreenWidth + ScreenHeight` string), followed by operation literal `Insert` — 22 arguments total |
| `InsertGameInfo` | `SP_Insert_Count_FightInfo` | app/sub/server IDs, begin/end, user count, map, money, gold, users |
| `InsertServerInfo` | `SP_Insert_Count_Server` | app/sub/server IDs, user count, game count, timestamp |
| `InsertSystemPayCount` | `SP_Insert_Count_SystemPay` | app/sub IDs, consumer, money, gold, consumer types, timestamp |

All four are gated by the static `CountRecord` property and invoke `SqlHelper.BeginExecuteNonQuery(connectionString, procedureName, object[])`. Per Section 57, that overload is synchronous despite its name.

`CountBussiness.SetConfig(connectionString, appID, subID, serverID, countRecord)` is the only assignment path for its static connection/config fields. The presence of `CountRecord=true` in `Road.Service/App.config` does not itself set `CountBussiness.CountRecord`; the config class and this static business class are separate unless a call site wires them together. This pass did not establish a complete repository-wide SetConfig caller list. Do not claim these four procedures are active or inactive until that call-site question is resolved.

### ItemRecordBussiness: SqlBulkCopy log channel

`Bussiness/ItemRecordBussiness.cs` writes six table names through explicit ordinal mappings:

- Game service: `Log_Item`, `Log_Money`, `Log_Fight`, `Log_DropItem`.
- Center service: `Log_Server`.

Every method constructs `SqlBulkCopy(ConfigurationManager.AppSettings["countDb"], SqlBulkCopyOptions.UseInternalTransaction)`. The constructor occurs before the method's `try` block. Each invocation has its own internal transaction; there is no transaction spanning all four Game tables or spanning Game and Center services.

## 2. Runtime connection-string configuration gap

Observed tracked runtime configuration:

- `Road.Service/App.config` and `Road.Service/bin/Debug/net48/Road.Service.exe.config` / Release counterpart contain `conString`, `crosszoneString`, `CountRecord=true`, and `SaveRecordInterval=5`, but no `countDb` key.
- `Center.Service/App.config` and its Debug/Release executable configs contain `conString`, `crosszoneString`, and `SaveRecordInterval=1`, but no `countDb` key.
- Among the inspected non-build configuration files, `countDb` appears in `GameAdmin/Backup/Web.config`, a separate ASP.NET backup application configuration; it does not establish a connection setting for Road.Service or Center.Service.

Because the two service processes call ItemRecordBussiness while their tracked executable configs omit `countDb`, the SqlBulkCopy constructor receives a null setting in those checked configurations. This is a high-confidence source/configuration defect candidate. The constructor is outside each method's catch/finally, so a constructor exception bypasses local error handling and DataTable cleanup. Exact runtime behavior still depends on the actual deployed executable config and any external deployment-time configuration not present in this repository.

Do not silently substitute `conString`, `crosszoneString`, or the GameAdmin backup's `countDb`; none is proven to be the intended log database.

## 3. Game service scheduling and log buffers

Source: `Game.Server/GameServer.cs`, `Game.Server/Statics/LogMgr.cs`.

- `GameServer.InitGlobalTimer()` calculates `SaveRecordInterval * 60 * 1000`, but only calls `m_saveRecordTimer.Change(...)` when `m_saveRecordTimer != null`. The field is declared but no assignment/Timer construction exists anywhere in the inspected GameServer class.
- `SaveRecordProc` calls `Game.Server.Statics.LogMgr.Save()`, but the inspected class contains no call site other than the method declaration/callback relationship; because no timer is created in this class, its own periodic scheduling path is not established.
- `GameServer.Stop()` disposes `m_saveRecordTimer` if non-null but does not call `SaveRecordProc` for a final record flush.
- `LogMgr.Save()` serially calls `Log_Item`, `Log_Money`, `Log_Fight`, and `Log_DropItem` writers in that order.
- `LogMgr.Setup()` creates the four DataTables. Item, Fight, and DropItem producer row arrays match their respective DataTable column counts and are added under locks.
- `LogItemDb` clears its DataTable after a successful write only; on a caught WriteToServer failure it does not clear. `LogMoneyDb`, `LogFightDb`, and `LogDropItemDb` clear in finally, including after caught write failures. A missing connection setting can fail earlier, at SqlBulkCopy construction, before these local try/finally blocks.

**Conclusion:** the Game service's intended periodic database flush is not wired by the inspected GameServer class. Do not infer that the configured five-minute interval actually causes DB writes.

## 4. Log_Money producer/writer contract mismatch

Source: `Game.Server/Statics/LogMgr.cs` and `Bussiness/ItemRecordBussiness.cs`.

The Game-side `Log_Money` DataTable is created with 16 columns in this order:

`ApplicationId, SubId, LineId, MastType, SonType, UserId, EnterTime, Moneys, SpareMoney, Gold, GiftToken, Medal, Offer, OtherPay, GoodId, GoodsType`.

The 16-value `LogMoneyAdd(..., medal, ...)` overload supplies the array in this order after `Moneys`: `SpareMoney, Gold, GiftToken, Offer, Medal, OtherPay, GoodId, GoodsType`. Thus the supplied Offer/Medal values are reversed relative to DataTable columns 11–12.

The writer then maps only source ordinals 0–14 to these destination columns:

`ApplicationId, SubId, LineId, MastType, SonType, UserId, EnterTime, Moneys, Gold, GiftToken, Offer, OtherPay, GoodId, ShopId, Datas`.

Consequences visible at the C# boundary:

- Source ordinal 8 (`SpareMoney`) is mapped to destination `Gold`.
- Source ordinal 9 (`Gold`) is mapped to destination `GiftToken`.
- Source ordinal 10 (`GiftToken`) is mapped to destination `Offer`.
- Source ordinal 11 (DataTable column `Medal`, populated by the overload's `Offer` value) is mapped to `OtherPay`.
- Source ordinal 12 (DataTable column `Offer`, populated by the overload's `Medal` value) is mapped to `GoodId`.
- Source ordinal 13 (`OtherPay`) is mapped to `ShopId`.
- Source ordinal 14 (`GoodId`) is mapped to `Datas`.
- Source ordinal 15 (`GoodsType`) is not mapped.

This is a confirmed mismatch among producer value order, DataTable column names, and BulkCopy destination mappings. Whether a historical target table schema was intended to accept this shifted contract is UNKNOWN until its DDL is recovered. Do not rewrite the mapping based on guesses.

A second, older `LogMoneyAdd` overload creates a 15-element array but never calls `m_LogMoney.Rows.Add`; its lock body is empty. Calls to that overload do not enqueue a row in the inspected implementation.

## 5. Center service Log_Server producer gap

Source: `Center.Server/Statics/LogMgr.cs`, `Center.Server/CenterService.cs`, `Center.Server/CenterServer.cs`.

- Center's `InitGlobalTimers()` does create a periodic `m_saveRecordTimer` using `SaveRecordInterval`; `SaveRecordProc` calls `LogMgr.Save()`, and `CenterServer.Stop()` explicitly calls `SaveRecordProc(null)`.
- `CenterService.ActivePlayer(true)` calls `LogMgr.AddRegCount()`, which only increments the static `regCount`.
- `LogMgr.Setup()` creates `m_LogServer` with five columns: ApplicationId, SubId, EnterTime, Online, Reg.
- `LogMgr.Save()` reads online count, IDs, current time, registration count and interval; it resets `RegCount=0`, constructs `ItemRecordBussiness`, and calls `LogServerDb(m_LogServer)`. It does not construct a DataRow or call `m_LogServer.Rows.Add`.
- A scan of all C# files under `Center.Server` found no `m_LogServer.Rows.Add`; the only observed mutation path is DataTable creation, clear, and BulkCopy. External assemblies could theoretically access the public static DataTable, but no such caller has been established in the tracked source.

**Conclusion:** in the inspected Center.Server implementation, registration count is incremented and then reset during Save without being placed into a Log_Server row. The periodic BulkCopy therefore receives an empty DataTable unless an external caller populates the public field. This is a source-level producer omission, not proof of the deployed DB contents.

## 6. Evidence boundaries and next steps

### Confirmed
- The two log pipelines are distinct from the four CountBussiness stored-procedure calls.
- Road.Service and Center.Service tracked executable configs omit `countDb`, despite their use of ItemRecordBussiness.
- GameServer's own timer setup does not instantiate `m_saveRecordTimer`; CenterServer does.
- Center.Server's own LogMgr does not append Log_Server rows.
- Log_Money has the producer/DataTable/writer ordinal mismatch described above.

### Inference / high-risk candidates
- BulkCopy in Road.Service and Center.Service will fail at construction when the deployed process config also lacks `countDb`.
- Game log buffers may remain unflushed by the GameServer timer path.
- Center registration counts may be discarded without producing rows.

### Unknown
- Whether deployed configs add `countDb` outside tracked files.
- Intended `countDb` database/server and the target DDL for all five Log tables.
- Whether external assemblies or runtime injection populate `m_LogServer` or invoke GameServer.SaveRecordProc.
- Whether CountBussiness.SetConfig has an uninspected caller and whether its four procedures execute in the deployed path.
- Whether the Log_Money ordinal contract reflects a stale target schema or a producer regression.

Next: trace every CountBussiness.SetConfig and method caller; recover the exact Log_* table DDL; compare Debug/Release configs against deployment artifacts; inspect all LogMoneyAdd overload call sites; then reconcile the five log table schemas against the SQL export/catalog.


## 7. Section 62 — Cross-check against the three restored SQL catalogs

The external DDTank 4.1 export at `thurdev/ddtank-reborn` commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00` contains only these three database catalogs: Project_Player34, Project_Game34, and Db_Membership. Their module counts are the 549 catalogued objects recorded in CURRENT_STATE Section 53.

A direct parse of all three `schema/catalog.json` files produced these results:

- None of the four CountBussiness procedure names is present in any of the three catalogs: `Modify_Count_Content`, `SP_Insert_Count_FightInfo`, `SP_Insert_Count_Server`, `SP_Insert_Count_SystemPay`.
- None of the five ItemRecordBussiness destination tables is present in any of the three table catalogs: `Log_Item`, `Log_Money`, `Log_Fight`, `Log_DropItem`, `Log_Server`.
- Similar-but-not-identical tables do exist: Player34 has `Sys_Users_Log`, `Sys_Users_Record`, and `Fight_Record`; Game34 has `Item_Record`, `ItemRecordType`, and `Fight_Record`. These do not satisfy the C# BulkCopy destination names and must not be substituted without evidence.
- The external `research/db/00-summary.md` explicitly lists `SP_Insert_Count_FightInfo`, `SP_Insert_Count_Server`, and `SP_Insert_Count_SystemPay` among C#-referenced procedure names missing from the three restored DB catalogs. Its missing-name list does not include `Modify_Count_Content`; the direct catalog parse nevertheless confirms that this fourth name is also absent. Treat this as a coverage discrepancy in that summary, not proof that the procedure exists elsewhere.

The tracked Re-DDT `Database` directory contains only `Player34.bak`, `Game34.bak`, and `Db_Membership.bak`; there is no `Db_Count.bak`. The external `GameAdmin/Backup/Web.config` contains a `countDb` connection setting whose catalog name is `Db_Count`, but that is a separate backup web-application config, not a Road.Service or Center.Service executable config.

### Updated interpretation

The 549-module catalog is complete only for the three exported databases, not for all database dependencies referenced by this source tree. A fourth reporting/count database named `Db_Count` is a strong candidate for the missing CountBussiness procedures and five Log_* tables because the legacy backup web config explicitly names it and none of those objects exist in the three catalogs. This mapping remains a **reasonable inference**, not a confirmed database restore or object definition.

The external repository also has a separate `research/6600/db/Db_Count6600` catalog for a different 6600-era version. It is a cross-version lead only; do not import its schema or procedure bodies as DDTank 4.1 facts. A direct catalog parse of that 6600-era database shows 68 tables and 298 modules; its table list includes `Count_Content`, `Count_FightInfo`, `Count_SystemPay`, `Log_Fight`, `Log_Item`, `Log_Money`, and `Log_Server`. It does not expose the exact four CountBussiness procedure names in this DDTank41 source, and it does not list `Log_DropItem`. This supports the general fourth-count-database architecture, but is not evidence for DDTank 4.1 table columns or procedure bodies.

### New priority

1. Find an authoritative DDTank 4.1 `Db_Count` backup, SQL export, or deployment package. The Re-DDT tree currently has no such backup.
2. Reconcile the four CountBussiness procedure names and five Log_* tables against that fourth database if recovered.
3. Until then, keep the 549-module inventory explicitly scoped to Player34, Game34, and Membership; do not describe it as the complete SQL object universe for the application.


## 8. Shared SQL execution semantics

CountBussiness's apparent `BeginExecuteNonQuery` calls are synchronous: they select the string/string overload in `SqlDataProvider/DAL/SqlHelper.cs`, which derives parameters and ultimately invokes `ExecuteNonQuery`. Parameter metadata is fetched dynamically from the target database; a missing procedure or argument-count mismatch can fail before execution. CountBussiness catches exceptions and does not return the underlying execution result.

The exact overload chain, parameter cache behavior, transaction boundary, and distinct truly asynchronous overloads are documented in [SQL_EXECUTION_SEMANTICS.md](SQL_EXECUTION_SEMANTICS.md). These details make authoritative recovery of DDTank 4.1 `Db_Count` necessary; C# argument lists cannot substitute for the missing stored-procedure definitions.


## 9. Cross-repository corroboration and Re-DDT configuration gap

See [SQL_CROSS_REPOSITORY_CORRELATION.md](SQL_CROSS_REPOSITORY_CORRELATION.md) for the full source matrix and pinned source URLs.

New Re-DDT direct callers are confirmed: Tank.Request/click.aspx.cs calls InsertContentCount; MarryRoomCreateHandler, ContinuationCommand, and HymenealCommand call InsertSystemPayCount. No direct caller was confirmed in this pass for InsertGameInfo or InsertServerInfo. SetConfig remains unresolved; no complete repository-wide absence claim is made.

A separate issue is now source-confirmed: ItemRecordBussiness constructs SqlBulkCopy using ConfigurationManager.AppSettings["countDb"] for Log_DropItem, Log_Fight, Log_Item, Log_Money, and Log_Server. The inspected Road/Center service configs (including Debug/Release executable configs) lack this key. CenterServer's scheduled SaveRecordProc reaches LogMgr.Save and LogServerDb. The SqlBulkCopy constructor is before the local try/catch/finally, so a missing setting can fail before that local handling; actual runtime exception and deployed config remain unverified.

KaraChicken/DDT-web at commit 574bf67d9756b40ce0d481cb8ef051af12a8caa7 corroborates a sibling DDT source tree whose Road and Center configs both name Db_Count and whose ItemRecordBussiness uses that setting for the same Log_* destinations. That repository snapshot contains no Db_Count backup among its three tracked database backups. Its CountBussiness.SetConfig call remains unlocated; do not assume the countDb key is passed into that separate static setter.

The independent DDT 6600 export in thurdev/ddtank-reborn commit 3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00 contains 68 Db_Count6600 tables and 298 modules. Three same-named procedures reside in Project_Game6600 and write into Db_Count6600 tables using three-part names. This is cross-version architecture evidence only, not DDTank 4.1 schema evidence.


## 10. Additional public 4.1 backup and port cross-check

The pinned Re-DDT baseline is exactly the pnkl1999/DDTank41 main commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924. Its tracked Database directory contains Db_Membership.bak, Game34.bak, and Player34.bak, with no tracked Db_Count backup. The RenanTHT full-source fork points to the same upstream commit and is not independent evidence.

A separate older lineage, SkelletonX/DDTank4.1 commit 09f8cdb2891ef0b49f44c4d6f68035a728623c00, is mirrored by trminhchu/DDTank4.1 and TDaniloJ/Source-Files-4.1 at the same commit/tree. That source tree contains Db_Membership_20200702.BAK, Db_Tank41.BAK, and Db_Tank_20200702.BAK, again with no tracked Db_Count backup. It also contains CountBussiness and ItemRecordBussiness source files. Treat the three repositories as one mirrored snapshot.

The derivative leduythuccs/DDTank41-Linux fork is pinned at bcafda9e9a50eb105615441eba8221087f8e2d40. Its README says its MariaDB schema/data/routines were translated from original SQL Server backups, with some procedures manually supplied. Its restore script provisions only Project_Player34, Project_Game34, and Db_Membership; no Db_Count export is tracked. Its CountBussiness blob SHA is identical to Re-DDT, while its adapted ItemRecordBussiness still targets the five Log_* tables through countDb. Road.Service/App.config has CountRecord=true but no tracked countDb; Center.Service/App.config also lacks that key and both refer to an external appSettings.local.config, so operator-supplied local configuration remains possible.

The port's routines-report.txt flags SQL Server constructs and procedures that were not translated directly or were manually replaced, including dynamic-SQL routines, backup/database-setting routines, table-valued functions, and manually supplied SP_CustomPage routines. This report is a conversion checklist only, not a substitute for original T-SQL definitions.

Assessment: several inspected public 4.1 distributions contain count/log code but do not track a matching Db_Count backup. This strengthens (but does not prove) the possibility that Db_Count was distributed separately or omitted from public source packs. No exact 4.1 Db_Count schema has been recovered. See Sections 7.1–7.5 of SQL_CROSS_REPOSITORY_CORRELATION.md for pinned URLs and repository-lineage cautions.


## 11. Older 4.1 deployment config cross-check: Db_Count is explicitly configured

The SkelletonX/DDTank4.1 snapshot at commit 09f8cdb2891ef0b49f44c4d6f68035a728623c00 provides stronger deployment evidence than the separate GameAdmin backup-web config previously noted:

- Road.Service/App.config line 46 names Db_Count; the same file sets AppID=1, SubID=1, ServerID=4, and CountRecord=true.
- Center.Service/App.config line 7 names Db_Count.
- Web/web.config line 17 names Db_Count.
- Request/Tank.Request/Web.config line 15 names Db_Count, but its CountRecord flag is false at line 14.
- ItemRecordBussiness.cs reads countDb directly for the five Log_* SqlBulkCopy destinations.

Thus Db_Count is a configured dependency in at least one older 4.1 deployment snapshot, not merely an inferred name from the separate backup web config. However, the same repository's tracked database directory contains only three backups and no Db_Count backup. The schema and provisioning source remain missing.

The older CountBussiness class has SetConfig at line 129, but repository code search surfaced no call site. Its static ConnectionString/CountRecord are separate from the countDb appSetting. Do not assume the config key initializes SetConfig or enables the four stored-procedure methods.

This strengthens the hypothesis that a separate Db_Count database was expected and provisioned outside the tracked backup set, while leaving its exact schema and runtime initialization unresolved. Historical config credentials are intentionally not reproduced.


## 12. Setup-video and Wiki operational-document cross-check

The SkelletonX/DDTank4.1 README at commit 09f8cdb2891ef0b49f44c4d6f68035a728623c00 links YouTube video zYMC9TeS3Q4. YouTube metadata gives the title "DDTank 4.1 Servidor Configurar", author Guilherme Henrique, publication date 2021-11-10. The Wiki Home links the same video. The Wiki's separate Configuração DDTank page links q1UoG-kd2lc but explicitly calls it a generic base video and says a server-files-specific tutorial was still to be made. Do not conflate these two videos.

The Wiki also contains:
- IIS & PHP: Web Platform Installer, PHP 7.4, Microsoft Drivers 5.9 sqlsrv_php.dll, CGI.
- Restaurando o banco de dados DDTank: SSMS restore from .bak, overwrite existing DB, close existing connections.

The retrieved YouTube metadata has no transcript or detailed description, and direct video opening was unavailable. Therefore the exact SQL connection, IIS application mapping, and service startup steps in zYMC9TeS3Q4 remain unverified. The title and repository placement make it the strongest candidate, not proof of its precise contents.

A separate pinned derivative repo, AloneInAbyss/ddtank-server-files-remake commit fcf67e3f519bf14a7003aa81ea916b8793db57ac, has a detailed written guide. It describes SQL restore → IIS → Center → Fighting → Road; the Road depends on Center and Fighting. It documents SQL instance/authentication setup, alignment of Center/Road/Fighting configs, IIS mappings and HTTP smoke tests, and startup/shutdown order. This is a useful operational checklist but not direct evidence of the exact original 4.1 deployment or video contents. It also tracks only three core SQL backups. See Section 9 of SQL_CROSS_REPOSITORY_CORRELATION.md for links and evidence limitations.
