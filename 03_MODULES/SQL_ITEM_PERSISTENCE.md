# SQL Item Persistence — Section 42

## Scope and source baseline

This section records only the C#-visible SQL contract for the item domain. It does not claim to reconstruct stored-procedure bodies or the physical table schema.

- Primary source: KaraChicken/DDTank41 / Re-DDT / 7fcb55290e4c7aabd6887d3c1ccd2621b5080924.
- Comparison source: KaraChicken/DDT-web / main.
- Primary files:
  - Bussiness/PlayerBussiness.cs
  - SqlDataProvider/Data/ItemInfo.cs
  - SqlDataProvider/BaseClass/Sql_DbObject.cs

## Procedure call map

| C# method | Stored procedure | Parameters visible at call site | Result handling |
|---|---|---|---|
| AddGoods(ItemInfo) | SP_Users_Items_Add | 39 total: Output @ItemID + 38 inputs | Casts Output to item.ItemID; returns wrapper bool |
| AddStore(ItemInfo) | SP_Users_Items_Add | 14 total: Output @ItemID + 13 inputs | Same Output ID handling |
| UpdateGoods(ItemInfo) | SP_Users_Items_Update | 40 inputs | Returns wrapper bool; no explicit ReturnValue parameter |
| DeleteGoods(int) | SP_Users_Items_Delete | @ID | Returns wrapper bool |
| GetUserItem(int) | SP_Users_Items_All | @UserID (SqlDbType.Int, size 4) | Reads all rows and maps each through InitItem |
| GetUserItemSingle(int) | SP_Users_Items_Single | @ID (SqlDbType.Int, size 4) | Reads first row and maps through InitItem |

Primary source locations:
- PlayerBussiness.cs: AddGoods line 334; AddStore line 428; DeleteGoods line 747; GetUserItem line 2980; GetUserItemSingle line 3014; InitItem line 3577; UpdateGoods line 5405.
- Sql_DbObject.cs: parameterized RunProcedure line 236; parameterized GetReader line 316.
- ItemInfo.cs: Blood line 374; latent-energy properties lines 694–718.

## AddGoods parameter contract

The 39-element array is ordered as follows:

1. Output @ItemID
2. @UserID
3. @TemplateID
4. @Place
5. @AgilityCompose
6. @AttackCompose
7. @BeginDate
8. @Color
9. @Count
10. @DefendCompose
11. @IsBinds
12. @IsExist
13. @IsJudge
14. @LuckCompose
15. @StrengthenLevel
16. @ValidDate
17. @BagType
18. @Skin
19. @IsUsed
20. @RemoveType
21–26. @Hole1 through @Hole6
27. @StrengthenTimes
28. @Hole5Level
29. @Hole5Exp
30. @Hole6Level
31. @Hole6Exp
32. @IsGold
33. @goldValidDate
34. @goldBeginTime
35. @StrengthenExp
36. @Blood
37. @latentEnergyCurStr
38. @latentEnergyNewStr
39. @latentEnergyEndTime

@Color and @Skin are converted to empty strings when null in this call path. The remaining parameters use new SqlParameter(name, value) without explicit SqlDbType or size declarations, so exact SQL types and string lengths are not established here.

## AddStore parameter subset

AddStore calls the same SP_Users_Items_Add procedure but supplies only:

- Output @ItemID
- @UserID, @TemplateID, @Place
- @AgilityCompose, @AttackCompose, @BeginDate
- @Color, @Count, @DefendCompose
- @IsBinds, @IsExist, @IsJudge, @LuckCompose

The omitted parameters must be accounted for by the actual procedure definition if this call is to execute successfully (for example, procedure defaults). The source alone does not establish what those defaults are.

## Update parameter contract

The 40 input parameters are ordered as follows:

@ItemID, @UserID, @TemplateID, @Place, @AgilityCompose, @AttackCompose, @BeginDate, @Color, @Count, @DefendCompose, @IsBinds, @IsExist, @IsJudge, @LuckCompose, @StrengthenLevel, @ValidDate, @BagType, @Skin, @IsUsed, @RemoveDate, @RemoveType, @Hole1–@Hole6, @StrengthenTimes, @Hole5Level, @Hole5Exp, @Hole6Level, @Hole6Exp, @IsGold, @goldBeginTime, @goldValidDate, @StrengthenExp, @Blood, @latentEnergyCurStr, @latentEnergyNewStr, @latentEnergyEndTime.

Unlike AddGoods, UpdateGoods includes @RemoveDate. It does not supply an explicit @Result ReturnValue or Output parameter. The method sets item.IsDirty = false after the wrapper call regardless of the returned bool; therefore the dirty flag is not reliable evidence of persistence success.

## Delete and read behavior

- Delete supplies only @ID; there is no explicit return-code or affected-row check in the caller.
- Read-all supplies @UserID; read-single supplies @ID.
- Both reader methods call InitItem for returned rows and close the reader in a finally block.
- GetUserItem returns the accumulated array (empty if no rows or if an exception is caught); GetUserItemSingle returns null if no row or if an exception is caught.
- The caller does not check the bool returned by GetReader before using the reader. Failures are handled by the surrounding catch blocks.

## Result-row mapping

InitItem(SqlDataReader) constructs an ItemInfo using TemplateID and maps these reader columns:

- Identity/ownership: ItemID, UserID, TemplateID
- Placement/count: Place, BagType, Count
- Appearance: Color, Skin
- State: IsExist, IsBinds, IsUsed, IsJudge
- Composition: AgilityCompose, AttackCompose, DefendCompose, LuckCompose
- Strengthening: StrengthenLevel, StrengthenExp, StrengthenTimes
- Holes: Hole1–Hole6, Hole5Level, Hole5Exp, Hole6Level, Hole6Exp
- Dates/removal: BeginDate, ValidDate, RemoveDate, RemoveType
- Gold: goldBeginTime, goldValidDate
- Additional Re-DDT fields: Blood, latentEnergyCurStr, latentEnergyNewStr, latentEnergyEndTime

The C# property types confirmed for the four additional fields are: Blood = int; latentEnergyCurStr and latentEnergyNewStr = string; latentEnergyEndTime = DateTime. InitItem directly casts these reader values; it does not perform null/DBNull normalization for them.

## Sql_DbObject execution semantics

The parameterized RunProcedure method:

1. Opens the configured SQL connection; returns false if opening fails.
2. Creates a SqlCommand with CommandType.StoredProcedure and the supplied procedure name.
3. Adds the supplied parameters and calls ExecuteNonQuery().
4. Catches SqlException and returns false.
5. Closes the connection in finally; returns true after non-exceptional execution.

This wrapper does not begin a transaction, set SqlCommand.Transaction, inspect affected-row counts, or interpret a stored-procedure return code. This only describes the C# wrapper; a procedure body could still contain its own transaction or error-handling logic.

The parameterized GetReader uses ExecuteReader(CommandBehavior.CloseConnection) and catches SqlException. The calling methods also close any non-closed reader in finally.

## Cross-repository comparison

Comparison file: KaraChicken/DDT-web / main / Source Server/Bussiness/PlayerBussiness.cs.

- Older AddGoods: 35 parameters.
- Older UpdateGoods: 36 parameters.
- Older AddStore: 14 parameters, matching the same reduced subset.
- The inspected older InitItem mapping does not read Blood, latentEnergyCurStr, latentEnergyNewStr, or latentEnergyEndTime.

Re-DDT therefore has four additional C#-visible item fields in its full Add/Update paths and row mapper compared with this DDT-web source snapshot. This is a code-version difference only; it does not prove the exact schema deployed in any database.

## Unverified / explicitly not inferred

- Stored-procedure parameter declarations, SQL types, string lengths, defaults, and nullability.
- Physical table names and column definitions.
- Triggers, indexes, unique constraints, duplicate-item rules, and ownership validation.
- Whether procedure bodies use explicit transactions or rollback behavior.
- Whether return codes or affected-row counts are used inside the stored procedures.
- Whether the four newer fields exist in every database snapshot or deployed environment.

No database backup files were read for this section.


## Item save lifecycle and Flash latent-energy path — Section 43

### Server-to-Flash latent-energy update

Source locations:
- Game.Server/Packets/Client/LatentEnergyHandler.cs: HandlePacket line 12.
- Source Flash/src/latentEnergy/LatentEnergyManager.as: equipChangeHandler line 59; doChange line 80.
- Source Flash/src/ddt/data/goods/InventoryItemInfo.as: latent-energy fields lines 121–125.

The server handler writes a packet in this order:

1. Item Place as Int.
2. latentEnergyCurStr as String.
3. latentEnergyNewStr as String.
4. latentEnergyEndTime as DateTime.

The Flash handler reads those same four fields in the same order, finds the InventoryItemInfo by place, and assigns the values. If the item is not yet present in the bag, the client caches the update and retries briefly. The ActionScript model declares the two strings with default value "0,0,0,0" and the end time as Date.

This proves that the three latent-energy values have a separate live packet update path. It does not yet establish how those values are initially loaded into the Flash client after login.

### Dirty tracking and delayed persistence

Source locations:
- Game.Server/GameUtils/AbstractInventory.cs: UpdateItem line 1003.
- Game.Server/GameUtils/PlayerInventory.cs: SaveToDatabase line 83; SaveRemovedItems line 134; RemoveItem line 223.
- Game.Server/GamePlayer.cs: SaveIntoDatabase line 4450; UpdateItem line 5290.
- Game.Server/GameServer.cs: InitGlobalTimer line 281; SaveTimerProc line 1045.

The latent-energy C# property setters mark ItemInfo.IsDirty. The handler's call to GamePlayer.UpdateItem delegates to AbstractInventory.UpdateItem, which updates the changed-slot notification path; it does not call the database.

Persistence is deferred to the save cycle:
- InitGlobalTimer schedules SaveTimerProc using Configuration.DBSaveInterval multiplied by 60,000 milliseconds.
- SaveTimerProc iterates WorldMgr.GetAllPlayers() and calls SaveIntoDatabase for each player.
- GamePlayer.SaveIntoDatabase calls SaveToDatabase for EquipBag, PropBag, ConsortiaBag, BankBag, CardBag, and StoreBag.
- PlayerInventory.SaveToDatabase calls UpdateGoods for dirty items with ItemID > 0 and AddGoods for new items. Existing items in the removed list are also sent through UpdateGoods, after which the removed list is cleared.

### Removal semantics observed in PlayerInventory

PlayerInventory.RemoveItem sets IsExist=false and queues the existing item in m_removedList. The later save loop persists it through UpdateGoods, not SP_Users_Items_Delete. Therefore this observed inventory removal path is a soft-state update at the C# boundary.

TakeOutItem also queues an existing item, but AbstractInventory.TakeOutItem changes Place and BagType to -1; it does not set IsExist=false in that method. The stored procedure's interpretation of those values remains unknown.

The normal PlayerInventory.SaveToDatabase path does not call DeleteGoods. This does not establish that DeleteGoods has no other caller elsewhere in the repository.

### Persistence error-handling caveat

PlayerInventory.SaveToDatabase does not inspect the bool returned by AddGoods or UpdateGoods and clears m_removedList after processing. UpdateGoods sets ItemInfo.IsDirty=false after RunProcedure regardless of the returned bool. Thus, if RunProcedure returns false, the C# path can clear the dirty/removed tracking state without retrying. This is a confirmed code-level weakness; whether the stored procedure itself reports logical failure through SQL return values is not known.

The batch has no C#-level transaction: it calls the wrapper once per item, and RunProcedure opens and closes the SQL connection for each call. This does not rule out transactions internal to individual stored procedures.

### Flash inventory packet boundary and field-order discrepancy

Road.Flash/Road.Flash/FlashUtils.cs::CreateGoodsInfo (line 155) emits a separate 24-attribute Item XML projection. It includes identity, placement, count, composition, bind/use/judge state, strengthening level, valid date, and Hole1–Hole6. It does not emit Blood or the latent-energy fields; this XML method is not the self-inventory load path.

Self inventory loading follows PlayerInventory.LoadFromDatabase: it calls GetUserBagByType, batches AddItemTo calls between BeginChanges and CommitChanges, then PlayerInventory.UpdateChangedPlaces sends GRID_GOODS through SendUpdateInventorySlot. Flash PlayerManager.__updateInventorySlot reads the final three item fields as current string, new string, and end time.

A concrete mismatch is present: AbstractPacketLib.SendUpdateInventorySlot writes itemAt.latentEnergyCurStr twice at lines 1595–1596, then writes the end time. Flash reads the second string into latentEnergyNewStr. Consequently, initial self-bag loading and later GRID_GOODS slot refreshes replace the client's new string with the current string.

The separate ITEM_EQUIP snapshot path (AbstractPacketLib.SendUserEquip lines 1127–1129 and Flash PlayerManager.__itemEquip lines 462–464) writes and reads current string, new string, and end time in matching order. LatentEnergyHandler also sends the dedicated LATENT_ENERGY packet after inventory.UpdateItem; that packet carries the correct values and can correct the state immediately after a latent-energy action. A later unrelated GRID_GOODS refresh can reintroduce the mismatch.

This is a confirmed source-level serialization defect; no runtime reproduction was performed.

## Versioned legacy SQL layer — Section 44

### Version-dependent procedure contracts

Source: Tank.Data/Tank/Data/PlayerBussiness.cs.

The AreaConfigInfo constructor copies AreaConfigInfo.Version to the PlayerBussiness Version field. The item methods then select parameter arrays by version:

| Version branch | AddGoods | UpdateGoods |
|---|---:|---:|
| 3.4 | 28 | 29 |
| 3.6 | 36 | 35 |
| Default / other | 55 | 56 |

The 3.6 AddGoods branch supplies @Blood as the constant integer 0. The default 55/56-parameter branches include fields absent from the current Re-DDT Bussiness implementation, including beadExp/beadLevel/beadIsLock, isShowBind, Damage, Guard, Blood, Bless, AdvanceDate, AvatarActivity, goodsLock, MagicAttack, MagicDefence, MagicExp, MagicLevel, curExp, and cellLocked, in addition to latent-energy fields.

The 3.4 branch uses LianGrade and LianExp instead of the later strengthening/slot fields. These are version-specific call contracts, not interchangeable definitions of one stored procedure.

### Legacy table access and delete implementation

The same Tank.Data class:
- Uses GetPage against Sys_Users_Goods for GetAllItem.
- Uses SELECT * FROM dbo.Sys_Users_Goods for GetSigleItem.
- Maps returned columns by matching each reader column name to a writable public ItemInfo property in InitItemInfo.
- Implements DeleteGoods with direct SQL DELETE dbo.[Sys_Users_Goods] WHERE ItemID = ... rather than SP_Users_Items_Delete.

This gives a legacy table-name candidate and a reflection-based column mapping pattern. It does not prove that current Re-DDT procedures use the same table.

### Runtime relevance boundary

The Tank.Data.csproj comment says it was exported from a decompiled DDT36 Tank.Data.dll. Tank.Data is not listed in DDTank 3.0.sln or Request.sln, and no tracked current .csproj references Tank.Data. Game.Server references Bussiness/Bussiness.csproj and SqlDataProvider/SqlDataProvider.csproj instead. In addition, the default Tank.Data parameter branch references multiple members (for example Bless, Damage, Guard, MagicAttack, MagicDefence, MagicExp, MagicLevel, curExp, and cellLocked) that are absent from the current SqlDataProvider/Data/ItemInfo.cs.

Therefore, treat Tank.Data as a legacy compatibility/reference implementation, not as the active Re-DDT runtime SQL contract. Its actual Version values and external deployment usage have not been established.

## Current repository SQL-source inventory — Section 45

The Re-DDT tree contains no tracked files with the .sql extension and no .sqlproj. It contains three database backup files: Database/Db_Membership.bak, Database/Game34.bak, and Database/Player34.bak. These three database backups were not read, consistent with the investigation constraint.

Stored-procedure bodies, physical table DDL, exact SQL data types/lengths, defaults, nullability, constraints, and procedure-internal transaction behavior therefore remain unverified.

## Cross-repository table-name corroboration — Section 46

The DDT-web repository contains only one tracked .sql file: Db/Query/Reset all Server.sql. It selects Db_Tank41 and issues DELETE statements against Sys_Users_Goods among other user-data tables. This is a reset script, not table DDL and not a Stored Procedure definition.

Tank.Data/Tank/Data/PlayerBussiness.cs independently reads Sys_Users_Goods through GetAllItem/GetSigleItem and directly deletes rows from that table by ItemID.

The table name Sys_Users_Goods is therefore corroborated by two separate legacy source paths and a tracked SQL reset script. It is a strong candidate for the physical item table behind the Re-DDT SP_Users_Items_* procedures, but the procedure bodies have not been inspected, so that relationship remains unproven.


## SQL scope and reconstruction strategy — Section 47

### SQL is broader than CRUD

CRUD describes the four basic data operations, but it is not a complete map of the database system. This investigation must also account for:

- **DDL (Data Definition Language):** CREATE, ALTER, and DROP for tables, columns, procedures, views, indexes, and other database objects. This is the source of physical schema and object definitions.
- **DML (Data Manipulation Language):** SELECT, INSERT, UPDATE, and DELETE; CRUD is the application-oriented description of these operations. MERGE and set-based operations may also appear.
- **TCL (Transaction Control Language):** BEGIN/COMMIT/ROLLBACK and savepoints. Also inspect transaction boundaries, isolation levels, locking, deadlocks, and retry behavior.
- **DCL (Data Control Language):** GRANT, REVOKE, and permissions. These determine which application identities can access which objects.
- **Stored procedures and functions:** encapsulate business rules and database-side transformations; inspect parameters, defaults, output values, result sets, and error semantics.
- **Triggers:** execute implicitly on table events and may create side effects not visible in the C# call site.
- **Views and indexes:** affect the logical read model, query behavior, uniqueness, and performance.
- **Constraints and relationships:** primary/foreign keys, UNIQUE, CHECK, DEFAULT, nullability, and referential actions define valid data states.

For reverse engineering, these are not optional topics: reconstructing only CRUD calls would leave schema, hidden business rules, side effects, consistency, permissions, and concurrency behavior unknown.

### Required reconstruction layers

For each database entity or domain, record the following independently:

1. **Schema:** table/view names, columns, SQL types, lengths/precision, nullability, defaults, keys, indexes, and relationships.
2. **CRUD contract:** every application call site, procedure name, parameter order/name/type evidence, output parameters, result columns, and caller-side handling.
3. **Database logic:** stored-procedure/function bodies, conditional branches, calculations, validation, generated identifiers, and side effects.
4. **Integrity and transaction behavior:** constraints, triggers, transaction scope, isolation/locking, rollback, concurrency, and duplicate/ownership rules.
5. **Access and dependencies:** database permissions, object dependencies, callers, cross-repository equivalents, and version-specific contracts.

### Current first target: item persistence

Continue with the item domain before broadening to other domains. Re-DDT's C# boundary currently exposes SP_Users_Items_Add, SP_Users_Items_Update, SP_Users_Items_Delete, SP_Users_Items_All, and SP_Users_Items_Single. The 39-parameter AddGoods path, 14-parameter AddStore path, 40-parameter UpdateGoods path, and InitItem result-column mapping are recorded above.

Sys_Users_Goods is corroborated by legacy Tank.Data reads/deletes and the DDT-web reset script. It is a strong candidate for the table underlying the current SP_Users_Items_* procedures, but that relationship is **not confirmed** until the procedure definitions or equivalent authoritative schema are inspected.

### Investigation order and evidence rules

1. Enumerate every Re-DDT call site for the item procedures, including AddStore and DeleteGoods, and determine caller-specific business semantics (ownership, duplicate prevention, bag movement, equip/store/shop flows).
2. Trace every SQL-touching method and its parameter/result mapping; compare matching Flash and other repository implementations, recording exact file paths and source versions when code matches.
3. Recover authoritative procedure and schema definitions from tracked SQL sources or a safely isolated, verifiable database extraction. Do not infer exact SQL types, defaults, constraints, or procedure logic from C# parameter counts alone.
4. Reconstruct and cross-check the item table, procedures, triggers, indexes, and constraints as one model; distinguish confirmed facts, strong hypotheses, and unresolved questions.
5. Once the item model is internally consistent, apply the same method to player/account, inventory/bags, equipment, shop, auction, guild, and battle/reward persistence domains.

Do not modify the Re-DDT source branch. Commit confirmed findings and this investigation plan only to the independent AI-KNOWLEDGE branch. Do not treat legacy code as the active runtime contract without project-reference/version evidence, and do not claim a stored-procedure-to-table mapping without direct evidence.
