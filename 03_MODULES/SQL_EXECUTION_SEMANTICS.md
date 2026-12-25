# SQL Execution Semantics — Shared DAL and ADO.NET Call Paths

## Scope and source baseline

This document records the shared SQL execution behavior used by the DDTank 4.1 C# source. It separates the method name from the actual execution semantics and distinguishes the DAL helper overloads from the legacy `Sql_DbObject` wrapper.

Primary source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.

Source files:
- `SqlDataProvider/DAL/SqlHelper.cs`
- `SqlDataProvider/DAL/SqlHelperParameterCache.cs`
- `SqlDataProvider/BaseClass/Sql_DbObject.cs`
- `Bussiness/CountBussiness.cs`
- `Bussiness/ItemRecordBussiness.cs`

## 1. CountBussiness calls named BeginExecuteNonQuery are synchronous

`CountBussiness` calls this overload shape:

```csharp
SqlHelper.BeginExecuteNonQuery(ConnectionString, procedureName, objectArguments);
```

The selected overload is `BeginExecuteNonQuery(string connectionString, string spName, params object[] parameterValues)` in `SqlHelper.cs` (lines 467–479).

Its actual call chain is:

1. `SqlHelperParameterCache.GetSpParameterSet(connectionString, spName)`.
2. `AssignParameterValues(commandParameters, parameterValues)`.
3. `ExecuteNonQuery(connectionString, CommandType.StoredProcedure, spName, commandParameters)`.
4. Open a `SqlConnection`, call `ExecuteNonQuery()`, and return only after the command completes.

The string/string overload does **not** call `SqlCommand.BeginExecuteNonQuery()`. Despite the method name, this CountBussiness path is synchronous and blocks its caller until execution returns or throws.

This finding applies specifically to the string connection-string + stored-procedure-name overload used by CountBussiness. It must not be generalized to every overload with the same method name.

## 2. Stored-procedure parameter discovery and cache

`GetSpParameterSet` uses `SqlCommandBuilder.DeriveParameters` on a live SQL connection (SqlHelperParameterCache.cs, lines 16–30). The default overload requests `includeReturnValueParameter=false` and removes parameter index 0 before caching.

The cache key is connection string + procedure name (+ a suffix for the return-value option). Cached parameters are cloned before use. The cache is a static synchronized Hashtable.

`AssignParameterValues` requires the number of supplied values to equal the number of discovered parameters; otherwise it throws `ArgumentException("Parameter count does not match Parameter Value count.")`. It assigns values positionally to Input and InputOutput parameters; null values are not assigned by this method.

Consequences:
- The actual procedure signature is consulted at runtime; the C# argument list alone does not establish the SQL signature.
- A missing procedure or metadata-discovery failure can fail before ExecuteNonQuery is reached.
- A parameter-count mismatch fails before the procedure executes.
- The parameter cache has no explicit eviction/invalidation method in this class. A cached signature can therefore outlive a database-side procedure change within the process; exact operational impact depends on how the process and cache are refreshed.

## 3. Transaction and completion behavior of the CountBussiness path

The CountBussiness overload ultimately calls the connection-based synchronous ExecuteNonQuery overload with a null transaction. The helper itself does not create a SqlTransaction or set a command transaction for this path.

This does not rule out transaction statements or transaction handling inside a stored procedure, trigger, or other database-side object. Those definitions remain unavailable for the four CountBussiness procedures in the three recovered DDTank 4.1 catalogs.

CountBussiness wraps each public insert method in `try/catch(Exception)` and logs an error. It does not return an execution result to the caller. The helper's integer ExecuteNonQuery result is discarded. Therefore:
- a caught connection, metadata, parameter-binding, or execution exception is reduced to a log entry at this API boundary;
- a non-throwing execution is not interpreted by CountBussiness using affected-row count or a stored-procedure return code;
- this wrapper behavior does not prove that a deployed call succeeds or that the procedure performs the intended business operation.

## 4. Distinct genuinely asynchronous overload

`SqlHelper.BeginExecuteNonQuery(SqlConnection connection, CommandType commandType, string commandText, ...)` (SqlHelper.cs, lines 452–458) does call `SqlCommand.BeginExecuteNonQuery()`. It then immediately clears the command's parameter collection and exposes no callback, `IAsyncResult`, or corresponding `EndExecuteNonQuery` method through this wrapper.

This overload is not the overload called by CountBussiness. Its callers, if any, must be traced separately before making claims about runtime use.

## 5. Sql_DbObject has separate synchronous and asynchronous procedure methods

### Synchronous RunProcedure

`Sql_DbObject.RunProcedure` (lines 236–265) opens the connection, creates a stored-procedure command, attaches the supplied parameters, and calls `ExecuteNonQuery()`. It catches `SqlException`, returns false on open/SQL exception, closes the connection in finally, and returns true after non-exceptional execution.

It does not inspect affected-row counts, stored-procedure return values, or output parameters beyond the caller's own parameter objects. It does not create a transaction in this method. This is consistent with the caller-side behavior already recorded in `SQL_ITEM_PERSISTENCE.md`.

### BeginRunProcedure lifecycle hazard

`Sql_DbObject.BeginRunProcedure` (lines 692–719) calls `SqlCommand.BeginExecuteNonQuery()`, but its finally block immediately closes the same `SqlConnection` and invokes Dispose before any `EndExecuteNonQuery` call is present in the method. The method returns no task, callback, or async result to its caller.

This is a confirmed source-level asynchronous lifecycle hazard. The method's actual runtime use and whether the command can complete under any particular provider/runtime conditions remain unverified; do not state that it is definitely called or definitely succeeds/fails without a call-site/runtime trace.

## 6. Relationship to the reporting/count database investigation

`CountBussiness` names four stored procedures:
- `Modify_Count_Content`
- `SP_Insert_Count_FightInfo`
- `SP_Insert_Count_Server`
- `SP_Insert_Count_SystemPay`

The current three-catalog DDTank 4.1 export does not contain these procedures. The tracked Re-DDT database directory also has no `Db_Count.bak`. The separate GameAdmin backup configuration names a database catalog `Db_Count`, but does not prove the live Game/Center service connection or its schema.

Because the helper discovers stored-procedure parameters from the target database at runtime, recovering the exact fourth database (or an authoritative DDTank 4.1 export) is necessary to validate argument counts, types, defaults, output behavior, and the procedure bodies. Do not infer these from the C# calls or from the separate 6600-era database.

## 7. Evidence classification

### Confirmed from source
- CountBussiness uses the synchronous string/string `SqlHelper.BeginExecuteNonQuery` overload.
- That overload derives stored-procedure parameters, binds values positionally, and calls synchronous ExecuteNonQuery.
- Parameter count mismatch throws before execution.
- The CountBussiness wrapper catches exceptions and does not expose the ExecuteNonQuery result.
- A separate SqlConnection overload is genuinely asynchronous.
- Sql_DbObject.RunProcedure is synchronous; Sql_DbObject.BeginRunProcedure starts asynchronous execution and closes its connection in finally without calling EndExecuteNonQuery in that method.

### Unknown
- Whether the four procedures exist in the deployed DDTank 4.1 database and their exact signatures/bodies.
- Whether CountBussiness.SetConfig and its public insert methods have active call sites in the complete runtime.
- Whether the separate async overloads are used elsewhere.
- Actual runtime exceptions, SQL transaction behavior inside stored procedures, and deployed connection configuration.

## 8. Next investigation

1. Recover authoritative DDTank 4.1 Db_Count backup/export or deployment evidence.
2. Reconcile CountBussiness.SetConfig and all four public method call sites across the entire source tree.
3. Trace callers of Sql_DbObject.BeginRunProcedure and the SqlConnection-based SqlHelper.BeginExecuteNonQuery overload.
4. Compare the parameter cache's derived signatures with the recovered stored-procedure definitions.
5. Continue mapping SQL call sites to schema objects, transaction boundaries, triggers, permissions, and caller-side error handling.

All research conclusions belong in AI-KNOWLEDGE. Re-DDT and main remain read-only. The map branch is updated only after these research documents are confirmed.


## 9. Runtime configuration evidence for CountBussiness / Db_Count

The complete tracked Re-DDT tree was enumerated through the recursive Git tree API (truncated=false). The following tracked service configuration files were then read directly:

- Road.Service/App.config
- Road.Service/bin/Debug/net48/Road.Service.exe.config
- Road.Service/bin/Release/net48/Road.Service.exe.config
- Center.Service/App.config
- Center.Service/bin/Debug/net48/Center.Service.exe.config
- Center.Service/bin/Release/net48/Center.Service.exe.config

All six inspected service configs define conString targeting Project_Player34 and crosszoneString targeting Project_Game34. None defines countDb, Db_Count, or a third reporting/count database connection. Road service configs do contain CountRecord=true and SaveRecordInterval; Center configs contain SaveRecordInterval, but these flags/intervals alone do not identify a database connection.

The separate GameAdmin/Backup/Web.config contains an appSetting named countDb whose catalog is Db_Count. This is direct evidence that a GameAdmin backup configuration expected a Db_Count connection. It is not evidence that Road.Service or Center.Service uses that connection. The currently tracked GameAdmin/Web.config does not contain the same key.

### Evidence classification

- Confirmed: the inspected Road/Center service config files point to the two named application databases and contain no explicit Db_Count connection key; the separate GameAdmin backup config explicitly names Db_Count.
- Not established: whether CountBussiness.SetConfig is called in an uninspected caller, whether its connection string is injected from another configuration source, whether the backup GameAdmin application was deployed, and whether Db_Count existed in the target DDTank 4.1 environment.
- Important boundary: a config flag named CountRecord is not proof that CountBussiness is initialized or that its procedures execute. The complete call-site chain remains open.

No credential values from configuration files are reproduced in this research record.
