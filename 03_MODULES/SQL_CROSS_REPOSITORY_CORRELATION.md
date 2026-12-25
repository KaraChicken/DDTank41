# Cross-repository SQL correlation: CountBussiness and Db_Count

Research date: 2026-12-25.

## 1. Scope and source provenance

The authoritative DDTank 4.1 source baseline remains:

- Repository: [KaraChicken/DDTank41](https://github.com/KaraChicken/DDTank41)
- Branch: `Re-DDT`
- Commit: `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Cross-repository comparisons in this note are explicitly non-authoritative for that baseline:

1. [KaraChicken/DDT-web](https://github.com/KaraChicken/DDT-web), inspected at commit `574bf67d9756b40ce0d481cb8ef051af12a8caa7` (2026-12-03; commit message: `Delete Re-ddt directory`). Its `Source Server` tree contains a closely matching DDT server source family and `Db_Tank41` configuration, but is still a separate repository snapshot.
2. [thurdev/ddtank-reborn](https://github.com/thurdev/ddtank-reborn), inspected at commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00` (2026-12-21). Its `research/6600` export is a DDT 6600-era database comparison, not a DDTank 4.1 database.

No credentials, connection-string secrets, private keys, or complete secret-bearing configuration lines are reproduced here.

## 2. Re-DDT: direct CountBussiness call sites now confirmed

The pinned Re-DDT source contains the following direct call sites:

| API | Confirmed source caller | Evidence |
|---|---|---|
| `InsertContentCount` | `Tank.Request/click.aspx.cs` | [line 96](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Tank.Request/click.aspx.cs#L96) |
| `InsertSystemPayCount` | `Game.Server/Packets/Client/MarryRoomCreateHandler.cs` | [line 75](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Game.Server/Packets/Client/MarryRoomCreateHandler.cs#L75) |
| `InsertSystemPayCount` | `Game.Server/SceneMarryRooms/TankHandle/ContinuationCommand.cs` | [line 58](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Game.Server/SceneMarryRooms/TankHandle/ContinuationCommand.cs#L58) |
| `InsertSystemPayCount` | `Game.Server/SceneMarryRooms/TankHandle/HymenealCommand.cs` | [line 125](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Game.Server/SceneMarryRooms/TankHandle/HymenealCommand.cs#L125) |

The four public procedure-backed methods are present in [CountBussiness.cs](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Bussiness/CountBussiness.cs#L33-L115):

- `InsertContentCount` → `Modify_Count_Content`
- `InsertGameInfo` → `SP_Insert_Count_FightInfo`
- `InsertServerInfo` → `SP_Insert_Count_Server`
- `InsertSystemPayCount` → `SP_Insert_Count_SystemPay`

Within the direct caller set checked in this pass, `InsertGameInfo` and `InsertServerInfo` did not have a confirmed caller. This is a bounded finding, not proof that no caller exists anywhere in the repository.

### SetConfig remains a critical unresolved edge

[CountBussiness.SetConfig](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Bussiness/CountBussiness.cs#L108-L115) is the only visible setter for the class's static connection string, application IDs, server ID, and record-enable flag. The backing fields are initialized to CLR defaults (`null` for the string and `false` for the Boolean). The three Game.Server callers and the Tank.Request caller invoke the public insert methods, not SetConfig.

The service bootstrap/configuration files inspected in this pass (`Road.Service/Actions/ConsoleStart.cs`, `Game.Server/GameServer.cs`, `Game.Server/GameServerConfig.cs`, `Center.Service/Actions/ConsoleStart.cs`, and `Center.Server/CenterServer.cs`) did not expose a SetConfig call. A repository-wide absence claim is not made: a complete source-wide caller scan remains open.

Consequently, the presence of the insert call sites does not establish that their procedure calls are enabled. Each public method is gated by `CountRecord`; if SetConfig has not run, the static flag remains false and the method returns without reaching SqlHelper. If SetConfig is called from a not-yet-inspected path, this conditional conclusion does not apply.

## 3. Re-DDT: a separate, stronger countDb configuration gap in SqlBulkCopy logging

[ItemRecordBussiness.cs](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Bussiness/ItemRecordBussiness.cs#L19-L228) does not use CountBussiness.ConnectionString. It independently constructs each `SqlBulkCopy` with `ConfigurationManager.AppSettings["countDb"]`, targeting:

- `Log_DropItem`
- `Log_Fight`
- `Log_Item`
- `Log_Money`
- `Log_Server`

In the pinned Re-DDT configuration set inspected previously, Road.Service and Center.Service App.config plus their Debug/Release executable configs contain the Player34 and Game34 application connection settings but no `countDb` key. Road.Service does have `CountRecord=true`; that flag is not the missing countDb connection string and does not initialize CountBussiness.SetConfig. Tank.Request/Web.config has `CountRecord=false` and no `countDb` key.

The constructor expression for each SqlBulkCopy is placed before that method's local try/catch/finally. Therefore, if the host process does not supply the missing appSetting through another configuration mechanism, construction can fail before the local catch/finally runs. This is a source-level failure path; no live process was run to establish the actual exception or deployed configuration.

The Center-side write path is source-reachable: CenterServer schedules SaveRecordProc, SaveRecordProc calls LogMgr.Save, and [Center.Server/Statics/LogMgr.cs](https://github.com/KaraChicken/DDTank41/blob/7fcb55290e4c7aabd6887d3c1ccd2621b5080924/Center.Server/Statics/LogMgr.cs#L70-L81) calls ItemRecordBussiness.LogServerDb. The latter uses the same `countDb` appSetting.

The Game-side SaveRecordProc calls LogMgr.Save, which invokes the four ItemRecordBussiness bulk-copy methods. The Game record timer initialization/lifecycle remains a separate unresolved item; do not assume periodic execution solely from the method's existence.

## 4. KaraChicken/DDT-web cross-check

At the pinned DDT-web commit, the corresponding files provide a coherent configuration pattern for the bulk-copy channel:

- [Road.Service/App.config](https://github.com/KaraChicken/DDT-web/blob/574bf67d9756b40ce0d481cb8ef051af12a8caa7/Source%20Server/Road.Service/App.config) contains a `countDb` appSetting naming `Db_Count`.
- [Center.Service/App.config](https://github.com/KaraChicken/DDT-web/blob/574bf67d9756b40ce0d481cb8ef051af12a8caa7/Source%20Server/Center.Service/App.config) also contains `countDb` naming `Db_Count`.
- [ItemRecordBussiness.cs](https://github.com/KaraChicken/DDT-web/blob/574bf67d9756b40ce0d481cb8ef051af12a8caa7/Source%20Server/Bussiness/ItemRecordBussiness.cs#L24-L229) uses that appSetting for the same five Log_* destinations.
- [Center.Server/Statics/LogMgr.cs](https://github.com/KaraChicken/DDT-web/blob/574bf67d9756b40ce0d481cb8ef051af12a8caa7/Source%20Server/Center.Server/Statics/LogMgr.cs#L39-L64) sends the Center Log_Server DataTable through ItemRecordBussiness.LogServerDb.
- Its CountBussiness class has the same four procedure names and a SetConfig setter: [CountBussiness.cs](https://github.com/KaraChicken/DDT-web/blob/574bf67d9756b40ce0d481cb8ef051af12a8caa7/Source%20Server/Bussiness/CountBussiness.cs#L24-L163).

DDT-web also contains direct calls to InsertContentCount and InsertSystemPayCount. Its Game.Server tree includes an additional divorce-related InsertSystemPayCount call not present in the inspected Re-DDT DivorceApplyHandler file. This is a version difference, not a reason to import that caller into the 4.1 call graph.

Important limitation: DDT-web's `countDb` setting is used directly by ItemRecordBussiness. CountBussiness instead uses its own static ConnectionString, populated only by SetConfig. The presence of a `countDb` appSetting does not by itself prove that SetConfig receives it. A SetConfig invocation was not surfaced by the DDT-web CountBussiness code-search result set either.

The DDT-web repository tree at this commit contains three database backup artifacts (`Db_Membership_20200702.BAK`, `Db_Tank41.BAK`, and `Db_Tank_20200702.BAK`) and no Db_Count backup. Thus it corroborates source/config intent, not the missing DDT 4.1 count database schema.

## 5. Independent 6600-era database evidence

The third-party repository `thurdev/ddtank-reborn` documents its 6600 source provenance in [research/01-sources.md](https://github.com/thurdev/ddtank-reborn/blob/3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00/research/01-sources.md) and records the restored database comparison in [research/6600/db-diff.md](https://github.com/thurdev/ddtank-reborn/blob/3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00/research/6600/db-diff.md).

Its exported `Db_Count6600` catalog has 68 tables and 298 modules (170 procedures, 118 views, 8 scalar functions, and 2 table-valued functions). It contains `Count_FightInfo`, `Count_Application_Server`, and `Count_SystemPay`. The catalog/row-count export records 0 rows for those three tables in that captured database.

Three same-named procedures are present in the separate `Project_Game6600` catalog, not in `Db_Count6600`:

- [SP_Insert_Count_FightInfo.sql](https://github.com/thurdev/ddtank-reborn/blob/3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00/research/6600/db/Project_Game6600/schema/procedures/SP_Insert_Count_FightInfo.sql)
- [SP_Insert_Count_Server.sql](https://github.com/thurdev/ddtank-reborn/blob/3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00/research/6600/db/Project_Game6600/schema/procedures/SP_Insert_Count_Server.sql)
- [SP_Insert_Count_SystemPay.sql](https://github.com/thurdev/ddtank-reborn/blob/3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00/research/6600/db/Project_Game6600/schema/procedures/SP_Insert_Count_SystemPay.sql)

Their bodies explicitly insert into three-part `Db_Count..` targets: `Count_FightInfo`, `Count_Application_Server`, and `Count_SystemPay`. This establishes a concrete DDT 6600 pattern in which application-facing procedures live in the gameplay database but write analytics rows into a separate count database. It does not establish the DDTank 4.1 procedure bodies or deployment topology.

The 6600 `Db_Count6600` catalog also includes `Log_Fight`, `Log_Item`, `Log_Money`, and `Log_Server`; it does not include `Log_DropItem`. Captured row counts include 2,897 for `Log_Fight`, 2,896 for `Log_Item`, and 0 for `Log_Money` and `Log_Server`. These are facts about that 6600 export only. The exact 4.1 Log_* schema must still be recovered independently.

No `Modify_Count_Content` procedure was found in the searched 6600 export. This prevents a complete four-procedure cross-version mapping.

## 6. Consolidated evidence assessment

### Confirmed for the pinned Re-DDT source

- Four direct CountBussiness insert-method call sites are now identified: one InsertContentCount and three InsertSystemPayCount.
- The four procedure names and their C# argument lists are present in CountBussiness.
- ItemRecordBussiness reads `countDb` directly for five SqlBulkCopy destinations.
- The inspected Road/Center service configurations do not declare `countDb`; Center's LogMgr save path reaches LogServerDb in source.
- SetConfig caller resolution is still incomplete.

### Strong cross-repository corroboration, not 4.1 database proof

- DDT-web config and code show a DDT source family where Road and Center service configs explicitly name Db_Count and ItemRecordBussiness writes to Log_* tables.
- The 6600 export shows a separate count database and gameplay-database procedures writing to it through three-part names.

### Still unknown

- Whether a Db_Count backup/export for the exact DDTank 4.1 deployment exists.
- Exact DDTank 4.1 DDL, rows, procedures, views, functions, triggers, permissions, and SQL Agent jobs for Db_Count.
- Whether CountBussiness.SetConfig is called from an uninspected 4.1 path and what connection string is passed.
- Whether missing countDb keys are supplied externally in deployed Road/Center service configs.
- Actual runtime behavior of the bulk-copy paths and the stored procedures.

## 7. Next investigation

1. Resolve every possible SetConfig call and identify its exact arguments; do not infer that `countDb` is passed merely because the key exists in another repository.
2. Finish the Re-DDT caller inventory for InsertGameInfo and InsertServerInfo and check any indirect/reflection-based CountBussiness initialization.
3. Trace the Center and Game log buffers through timer start, flush, failure, retry, and shutdown behavior.
4. Search for the exact DDTank 4.1 Db_Count backup/export or deployment package. DDT-web and the 6600 export are leads, not substitutes.
5. If an authoritative 4.1 Db_Count is recovered, compare all five SqlBulkCopy destination schemas and the four CountBussiness procedure signatures/bodies against the C# mappings.

All findings and this document belong only in AI-KNOWLEDGE. Re-DDT and main remain read-only. Update the map branch only after the research documents are committed and verified.


## 7. Additional DDTank 4.1 source-family and backup-provenance investigation

Repository lineage matters: mirrors and forks of the same upstream snapshot must not be counted as independent corroboration.

### 7.1 Upstream source lineage

| Repository | Pinned ref | Relationship / evidence |
|---|---|---|
| [pnkl1999/DDTank41](https://github.com/pnkl1999/DDTank41/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924) | 7fcb55290e4c7aabd6887d3c1ccd2621b5080924 | Its main commit is exactly the same SHA as the fixed Re-DDT baseline. |
| [RenanTHT/DDTank4.1-Full-Sourcer](https://github.com/RenanTHT/DDTank4.1-Full-Sourcer/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924) | same commit | GitHub metadata identifies pnkl1999/DDTank41 as parent/source; not an independent database snapshot. |
| [SkelletonX/DDTank4.1](https://github.com/SkelletonX/DDTank4.1/tree/09f8cdb2891ef0b49f44c4d6f68035a728623c00) | 09f8cdb2891ef0b49f44c4d6f68035a728623c00 | A separate older public 4.1 repository lineage. |
| [trminhchu/DDTank4.1](https://github.com/trminhchu/DDTank4.1/tree/09f8cdb2891ef0b49f44c4d6f68035a728623c00) and [TDaniloJ/Source-Files-4.1](https://github.com/TDaniloJ/Source-Files-4.1/tree/09f8cdb2891ef0b49f44c4d6f68035a728623c00) | same commit/tree | Both point to the same commit/tree. Treat them as mirrors, not independent backups. |

The upstream pnkl1999/DDTank41 tree at the Re-DDT baseline contains three database backups: Database/Db_Membership.bak, Database/Game34.bak, and Database/Player34.bak. No Db_Count backup appears in that tracked Database directory. The RenanTHT fork points to the same commit, so it adds no independent backup evidence.

The older SkelletonX source tree and its two mirrors contain three differently named backups: Db_Membership_20200702.BAK, Db_Tank41.BAK, and Db_Tank_20200702.BAK. No Db_Count backup appears in that tracked Db directory. The tree also contains Source Server/Bussiness/CountBussiness.cs and ItemRecordBussiness.cs; this shows count/log code existed alongside a three-backup distribution, but the backup names and source lineage differ from the pinned Re-DDT snapshot.

### 7.2 Linux port: translated SQL from the upstream 4.1 backups

[leduythuccs/DDTank41-Linux](https://github.com/leduythuccs/DDTank41-Linux/tree/bcafda9e9a50eb105615441eba8221087f8e2d40) is a GitHub fork whose parent/source is pnkl1999/DDTank41. Pin the inspected state to commit bcafda9e9a50eb105615441eba8221087f8e2d40 (2026-11-25).

Its [README database section](https://github.com/leduythuccs/DDTank41-Linux/blob/bcafda9e9a50eb105615441eba8221087f8e2d40/README.md#database) says the MariaDB schema, data, and routines were translated from original SQL Server backups, including T-SQL procedures; it also says some procedures were handwritten for the port. The author describes it as an AI-assisted Linux port and explicitly disclaims understanding the original code. Treat port-specific changes and manual SQL replacements as derivative evidence, not a pristine SQL Server export.

The tracked Database/mariadb directory contains only three database families: Project_Player34, Project_Game34, and Db_Membership, each with schema/data/routines scripts. There is no Db_Count-named SQL export. The pinned [restore-databases.sh](https://github.com/leduythuccs/DDTank41-Linux/blob/bcafda9e9a50eb105615441eba8221087f8e2d40/deploy/restore-databases.sh) loops over exactly those three databases and grants its application login privileges on exactly those three. This establishes the database set provisioned by this Linux port; it does not prove every original Windows deployment omitted a fourth database.

The Linux port retains [CountBussiness.cs](https://github.com/leduythuccs/DDTank41-Linux/blob/bcafda9e9a50eb105615441eba8221087f8e2d40/Bussiness/CountBussiness.cs), whose Git blob SHA e1ab4b2f3296d11e56cde72cb74894090e75ac34 is identical to the pinned Re-DDT CountBussiness.cs blob. It still exposes the same four procedure names and SetConfig. Its adapted [ItemRecordBussiness.cs](https://github.com/leduythuccs/DDTank41-Linux/blob/bcafda9e9a50eb105615441eba8221087f8e2d40/Bussiness/ItemRecordBussiness.cs) still targets the same five Log_* tables through ConfigurationManager.AppSettings["countDb"] and SqlBulkCopy.

The inspected Linux Road.Service/App.config sets CountRecord=true but does not declare countDb; Center.Service/App.config also does not declare countDb. Both files reference an external appSettings.local.config, so tracked files alone cannot exclude an operator-supplied local setting. The port README and restore script do not provision a fourth count database. This reproduces the configuration/schema gap in a derivative package, but does not establish runtime behavior with an operator's local configuration.

### 7.3 SQL translation report: known conversion gaps

The Linux port includes [routines-report.txt](https://github.com/leduythuccs/DDTank41-Linux/blob/bcafda9e9a50eb105615441eba8221087f8e2d40/Database/mariadb/routines-report.txt), a port-generated conversion report. It records conversion failures or manual replacements:
- Project_Player34: SP_CustomPage_Test, SP_Sys_BackUpData, Sp_Fetch_List, Sp_Sys_DataBaseSet, and table-valued function Split.
- Project_Game34: SP_CustomPage_Test, SP_Get_GameScript, Sp_Fetch_List, and table-valued function Split.
- Db_Membership: Pay_Card_Create and tp_Fetch_List.
- SP_CustomPage is marked as manually supplied in both Player34 and Game34.
- Warnings are recorded for SP_Active_PullDown and SP_Users_Register due to assignment-expression translation semantics.

These are port conversion findings, not proof that corresponding original SQL Server objects were absent. Dynamic SQL, SQL Server-specific backup/database-setting statements, and table-valued functions need inspection in original T-SQL before their behavior can be considered reconstructed. The report is a completeness checklist, not an authoritative SQL Server object catalog.

### 7.4 Updated evidence assessment

**Confirmed for the inspected public repositories and pinned commits**
- The Re-DDT baseline is exactly the pnkl1999/DDTank41 main commit.
- The baseline/upstream tracked Database directory contains three backups and no tracked Db_Count backup.
- The older SkelletonX lineage and its two mirrors also contain three tracked backups and no tracked Db_Count backup.
- The Linux fork is derived from pnkl1999/DDTank41; its CountBussiness blob is identical to Re-DDT, its ItemRecordBussiness still names the five Log_* destinations, and its tracked database deployment provisions only the three game databases.
- The Linux conversion report identifies SQL Server constructs and routines that its MariaDB conversion did not translate directly or replaced manually.

**Strong inference, not a universal negative**
- Publicly tracked DDTank 4.1 source/backup packages inspected so far distribute count/log C# code without a corresponding tracked Db_Count backup. This strengthens the hypothesis that Db_Count was supplied separately, omitted from public source packs, or depended on an external deployment artifact.
- The repeated countDb dependency plus absence from several inspected backup sets makes the recovery gap more concrete; it still does not prove the exact original Db_Count schema or runtime installation.

**Unknown**
- Whether any original 4.1 production/deployment package contains a Db_Count backup, SQL script, installer payload, or remote provisioning step.
- Whether appSettings.local.config in the Linux fork supplies countDb outside the tracked tree.
- Whether the Linux port intentionally disables, bypasses, or fails the legacy count/log write paths at runtime.
- The original SQL Server definitions for all objects flagged by the MariaDB conversion report.
- Whether the older SkelletonX backup set and the pnkl1999 backup set are from the same exact 4.1 database revision.

### 7.5 Next investigation

1. Inspect the full Git history and forks of pnkl1999/DDTank41 for removed or untracked database artifacts and deployment bundles; do not count identical forks as independent evidence.
2. Trace the Linux fork's external appSettings.local.config generation and all CountBussiness.SetConfig call paths.
3. Compare the SQL Server backup-derived MariaDB catalog with the pinned Re-DDT three-database inventory, recording exact object-level differences and every conversion failure/manual replacement.
4. Inspect the older SkelletonX source lineage and backup metadata to determine whether its three backups represent the same database generation as the pnkl1999 set.
5. Continue searching for an actual 4.1 Db_Count backup or SQL export. Do not substitute the Linux conversion report, DDT-web configuration, or DDT 6600 schema for that missing source.


## 8. Older 4.1 deployment configuration explicitly names Db_Count

The older SkelletonX 4.1 lineage provides the clearest direct configuration evidence found so far. At pinned commit 09f8cdb2891ef0b49f44c4d6f68035a728623c00:

- [Road.Service/App.config line 46](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/Source%20Server/Road.Service/App.config#L46) declares appSetting countDb with Initial Catalog Db_Count. The same file sets AppID=1, SubID=1, ServerID=4, and CountRecord=true at lines 10, 73–74, and 78.
- [Center.Service/App.config line 7](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/Source%20Server/Center.Service/App.config#L7) also declares countDb with Initial Catalog Db_Count.
- [Web/web.config line 17](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/Web/web.config#L17) declares countDb with Initial Catalog Db_Count.
- [Request/Tank.Request/Web.config line 15](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/Request/Tank.Request/Web.config#L15) also declares countDb, while line 14 sets CountRecord=false for that Request host.
- [ItemRecordBussiness.cs](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/Source%20Server/Bussiness/ItemRecordBussiness.cs#L28-L190) constructs SqlBulkCopy from ConfigurationManager.AppSettings["countDb"] and names the same five destinations: Log_DropItem, Log_Fight, Log_Item, Log_Money, Log_Server.

This is stronger than a single isolated backup-web config: a sibling 4.1 distribution configures Db_Count in Road, Center, Web, and Request application configs, and the source-side ItemRecordBussiness consumes the key directly. It confirms that at least this 4.1 deployment snapshot expected a database named Db_Count for the bulk-copy log channel. It still does not provide the database schema, contents, or backup.

### SetConfig remains unresolved in the older source lineage too

The pinned older CountBussiness class declares SetConfig at [line 129](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/Source%20Server/Bussiness/CountBussiness.cs#L129). GitHub code search for CountBussiness and SetConfig in this repository surfaced the two CountBussiness class definitions and insert-method call sites, but no SetConfig invocation. This is a search-index-bounded finding, not proof that no reflection, generated, external, or unindexed call exists.

Important separation:
- ItemRecordBussiness reads countDb directly from application settings.
- CountBussiness does not read countDb; it reads its own static ConnectionString and CountRecord properties, populated by SetConfig.
- Therefore the older Road config's countDb and CountRecord=true values do not, by themselves, prove that CountBussiness.SetConfig was called or that its four stored procedures executed.
- The older Request config has CountRecord=false, further demonstrating that the flag is host-specific rather than a universal process-wide switch.

### Updated assessment

**Confirmed:** At least one older DDTank 4.1 source/deployment snapshot explicitly configured Db_Count for multiple application hosts and used that setting in five SqlBulkCopy destinations. The same repository's tracked database directory still contains only three .BAK files and no Db_Count backup.

**Strong inference:** Db_Count was an expected deployment dependency in this 4.1 source family, but its backup/schema may have been distributed separately or omitted from the public source repository.

**Unknown:** Exact Db_Count DDL, data, procedures, views, functions, triggers, permissions, and jobs; whether CountBussiness.SetConfig was invoked in the original deployed runtime; whether the configured database was populated by a separate installer or operator action.

Do not reproduce the connection credentials present in these historical config files. They are not needed to establish the catalog name or configuration role.


## 9. Setup-video and wiki documentation provenance

### 9.1 Exact video linked by the older 4.1 repository

At pinned SkelletonX/DDTank4.1 commit `09f8cdb2891ef0b49f44c4d6f68035a728623c00`, [README.md](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/README.md) has a "Configurando" section linking [YouTube video zYMC9TeS3Q4](https://www.youtube.com/watch?v=zYMC9TeS3Q4). YouTube search metadata identifies its title as **"DDTank 4.1 Servidor Configurar"**, author/channel Guilherme Henrique, publication date 2021-11-10. This strongly matches a server-configuration tutorial rather than a gameplay presentation.

The same repository's [GitHub Wiki Home](https://github.com/SkelletonX/DDTank4.1/wiki) links the same zYMC9TeS3Q4 video under "Configurando DDT". The Wiki Home page was edited Nov 10, 2021.

**Content verification limitation:** the accessible YouTube metadata exposes title, uploader, date, and views, but no usable transcript or detailed description. The video itself could not be opened by the web retrieval service. Therefore SQL connection editing, IIS setup, and Center/Fighting/Road startup are plausible from the title and repository context, but are not yet confirmed as specific video segments. Do not quote timestamps or claim a step-by-step video transcript without obtaining captions or direct visual review.

### 9.2 A second, explicitly generic video link in the Wiki

The Wiki page [Configuração DDTank](https://github.com/SkelletonX/DDTank4.1/wiki/Configura%C3%A7%C3%A3o-DDTank) links [YouTube video q1UoG-kd2lc](https://youtu.be/q1UoG-kd2lc). Its Portuguese note says: "Vou deixar um video para seguir a base, quando eu tiver um tempo faço com os arquivos do server" (a base/reference video is provided; a server-files-specific video would be made later). This is important: q1UoG-kd2lc should not be treated as a DDTank 4.1 exact deployment walkthrough. The README/Home link zYMC9TeS3Q4 is the stronger candidate for the server-configuration tutorial because its YouTube title explicitly says "DDTank 4.1 Servidor Configurar".

### 9.3 Wiki pages provide written SQL restore and IIS/PHP setup notes

The same Wiki has four pages: Home, Configuração DDTank, IIS & PHP, and Restaurando o banco de dados DDTank.

- [IIS & PHP](https://github.com/SkelletonX/DDTank4.1/wiki/IIS-%26-PHP) explains enabling PHP through IIS Web Platform Installer and lists PHP 7.4, Microsoft Drivers 5.9 (sqlsrv_php.dll), and CGI for the DDT web application. This is specifically the PHP website integration, not the ASP.NET Request/Flash IIS application configuration.
- [Restaurando o banco de dados DDTank](https://github.com/SkelletonX/DDTank4.1/wiki/Restaurando-o-banco-de-dados-DDTank) gives SSMS restore steps: sign in on the target computer, open SSMS, restore database from Device backup, select the .bak, then use Options to overwrite existing DB and close existing connections. The page includes a SQL Server 2019 version string.
- [Configuração DDTank](https://github.com/SkelletonX/DDTank4.1/wiki/Configura%C3%A7%C3%A3o-DDTank) currently only points to the generic q1UoG video and explicitly says the server-files-specific tutorial was not yet prepared.

These Wiki instructions are operational documentation, but none of the retrieved Wiki pages provides a full written sequence for configuring all four SQL hosts and starting Center, Fighting, and Road.

### 9.4 Separate detailed setup documentation in a derivative working repository

A separate public repository, [AloneInAbyss/ddtank-server-files-remake](https://github.com/AloneInAbyss/ddtank-server-files-remake/tree/fcf67e3f519bf14a7003aa81ea916b8793db57ac), pinned to commit `fcf67e3f519bf14a7003aa81ea916b8793db57ac`, has unusually detailed written operational docs:

- [DOCUMENTACAO.md](https://github.com/AloneInAbyss/ddtank-server-files-remake/blob/fcf67e3f519bf14a7003aa81ea916b8793db57ac/DOCUMENTACAO.md#L98-L102) specifies the startup order SQL restore → IIS → Center.Service → Fighting.Service → Road.Service, explaining Road connects to the two other services.
- [GUIA-SUBIR-SERVIDOR.md](https://github.com/AloneInAbyss/ddtank-server-files-remake/blob/fcf67e3f519bf14a7003aa81ea916b8793db57ac/GUIA-SUBIR-SERVIDOR.md#L32-L44) covers finding the SQL instance and testing SQL Server authentication; lines 109–111 identify the Center/Road/Fighting configs that must be aligned; lines 202–276 cover IIS and HTTP smoke tests; lines 290–311 cover service startup and shutdown order.
- [DOCUMENTACAO.md](https://github.com/AloneInAbyss/ddtank-server-files-remake/blob/fcf67e3f519bf14a7003aa81ea916b8793db57ac/DOCUMENTACAO.md#L146-L151) states its tracked SQL backup set contains Db_Membership, Player34, and Game34, and its README only links the Cyrus Team YouTube channel rather than the specific zYMC9TeS3Q4 video.

This is a separate derivative repository snapshot, not the Re-DDT baseline or the SkelletonX wiki. Treat its exact connection strings, port numbers, service order, and local setup claims as documentation for that repository's environment, not as direct evidence of the historical Re-DDT production deployment. It is useful as a hypothesis/checklist for source verification. The repo also distinguishes optional legacy GameAdmin/Member_GMP dependencies from the core three game databases; do not infer that these optional DB names are equivalent to the historical Db_Count logging database.

### 9.5 Evidence grading and follow-up

**Confirmed**
- SkelletonX README and Wiki Home link the same YouTube video zYMC9TeS3Q4.
- Its metadata title is "DDTank 4.1 Servidor Configurar", by Guilherme Henrique, published 2021-11-10.
- The SkelletonX Wiki includes separate SQL backup restore and IIS/PHP pages.
- The Wiki's second video q1UoG-kd2lc is explicitly described as a generic base video, with a server-files-specific video still to be made.
- The derivative AloneInAbyss documentation gives an explicit SQL/IIS/service startup checklist.

**Strong inference**
- zYMC9TeS3Q4 is the video most likely meant by the user's description and likely contains DDTank 4.1 server setup guidance.
- Its operational subject likely overlaps SQL/IIS/server startup, but this remains unverified until the video captions or frames are inspected.

**Unknown**
- Exact video segments, timestamps, and the connection strings / database names / IIS mappings / service startup commands shown in the video.
- Whether the video configuration matches the exact pinned SkelletonX source commit, or a different build/release.
- Whether any video step covers Db_Count schema creation or only connection-string editing.

Next: obtain YouTube captions or perform direct visual inspection; compare each shown setup step against the pinned SkelletonX config and Re-DDT source without copying any credentials.
