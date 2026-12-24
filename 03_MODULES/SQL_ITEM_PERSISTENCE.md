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

### Flash XML projection boundary

Road.Flash/Road.Flash/FlashUtils.cs::CreateGoodsInfo (line 155) emits a 24-attribute Item XML element. It includes identity, placement, count, composition, bind/use/judge state, strengthening level, valid date, and Hole1–Hole6. It does not emit Blood or the latent-energy fields.

The separate LATENT_ENERGY packet confirms a live update channel for latent-energy values. Initial population of these fields during login or initial bag loading remains unresolved and is the next Flash/data-flow target.
