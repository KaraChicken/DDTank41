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
