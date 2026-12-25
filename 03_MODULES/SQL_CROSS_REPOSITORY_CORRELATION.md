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
