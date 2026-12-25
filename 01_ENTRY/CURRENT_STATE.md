# Current State

## Status
Phase 4 — SQL data-format reverse engineering in progress. Runtime bootstrap, custom TCP transport, peer lifecycle, packet dispatch catalogue, and two-stage Flash login flow are documented. Item persistence has both C# call-contract evidence and Player34 SQL Server procedure/schema evidence from an external restored-backup export; login procedures also have external SQL-export evidence. Most remaining database modules, live-deployment equivalence, permissions, and runtime database behavior remain unverified. The 549-module inventory currently covers only Project_Player34, Project_Game34, and Db_Membership; a fourth `Db_Count` reporting database is a strong but unconfirmed dependency candidate.

## Source baseline
- Repository: KaraChicken/DDTank41
- Branch: Re-DDT
- Commit: 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

## Completed
- Retrieved recursive Git Tree; tree was not truncated.
- Indexed all 15,125 tracked files and 2,301 directories.
- Counted 95 distinct file extensions.
- Generated FILE_INDEX.json and SCAN_MANIFEST.json.
- Inspected DDTank 3.0.sln and Request.sln.
- Inspected 19 .csproj files, including the backup GameAdmin project.
- Confirmed ActionScript project metadata for Source Flash and identified its declared main application source as missing from the tracked tree.
- Confirmed Composer metadata for Source Launcher/api.
- Extracted an initial build-time ProjectReference map.
- Added SPECIAL_FINDINGS.md covering distributed web surfaces, Flash/resource coupling, missing Flash entry source, launcher API, database artifacts, configuration drift, exposed secrets, dynamic script compilation, and protocol/security concerns.
- Traced Road.Service, Center.Service, and Fighting.Service command-line entry points and startup actions.
- Traced GameServer, CenterServer, and FightServer startup sequences.
- Identified Game→Center and Game→Fighting connection directions from connector construction and BattleMgr setup.
- Traced Game.Base TCP listener/client/connector and packet stream processing.
- Documented the 20-byte packet header, framing/resynchronization, RSA peer login exchange, Game-client stream transform, and packet dispatch domains.
- Traced Center server list loading, peer registration/state transitions, Game's Fighting peer loading, room registration, and reconnect behavior.
- Added direction-scoped handler maps for Game↔Center and Game↔Fighting packet dispatch.
- Traced Flash TCP login packet construction, Game UserLoginHandler, Game RSA/key synchronization, Center WCF credential validation, and Tank.Request pre-login credential staging.

## Not yet completed
- Inspect SQL procedure `SP_Users_LoginWeb` and related authentication procedures from a safely restored database.
- Trace launcher/site creation of the HTTP RSA payload and population of Flash AccountInfo.Key/Account/Password.
- Complete Center packet payload schemas and state transitions.
- Complete Fighting packet payload schemas and room/game state machine.
- Repository-wide audit of Encryted/setKey/SetFsm call sites.
- Complete room/game start, stop, result, and reward persistence flow.
- Full ActionScript symbol/resource dependency inventory and recovery of the missing main application source.
- PHP API route/controller analysis.
- Database schema extraction and backup restore/compatibility validation.
- Complete static call graph and cross-language data flow.
- Build/test execution.

## Current findings and caveats
- Documented ports are repository configuration values, not verified live deployment values.
- GameServerConfig performs a database lookup for server metadata during configuration construction.
- GameServer requires Center connectivity during startup; Fighting peer connections are configured with auto-reconnect.
- Script recompilation and event registration are startup dependencies.
- Game client sockets explicitly enable the custom 8-byte stream transform; this is not TLS.
- The inspected custom TCP receive path does not visibly verify the packet checksum.
- The inspected Center/Fighting peer login handlers do not visibly validate the shared-key/name field; surrounding controls remain to be audited.
- Tank.Request pre-login contains an unconditional branch and stages a credential in Center; later Game TCP login validates that staged credential. The web pre-login security properties depend on a stored procedure that has not yet been inspected.
- Checked-in configuration contains sensitive values; do not reproduce them in knowledge documents. Treat any real committed secrets as exposed and rotate them.

## Next step
Continue SQL data-format reverse engineering by tracing AddStore and DeleteGoods call sites and item duplicate/ownership rules. The current Re-DDT tree has no tracked .sql files; the three database backup files remain untouched. Next compare any additional non-backup source repositories for procedure definitions and verify the GRID_GOODS latent-energy field-order defect against any parallel serializer/version. In parallel, continue the remaining login, packet-schema, and room/game lifecycle work.

## Additional confirmed login tracing

- Traced `Tank.Request/CreateLogin.aspx.cs` as the producer of `PlayerManager.Add()` entries.
- Confirmed `CreateLogin.aspx` verifies an MD5 signature over account/password/timestamp-like value plus configured shared key, but does not check timestamp freshness in `UnEncryptLogin()`.
- Confirmed the `CreateLogin.aspx` IP allowlist call is commented out.
- Confirmed `Login.ashx` does not call `PlayerManager.Login()`; it uses an unconditional branch, reads `GetByUserIsFirst()`, and calls `Update()` after success without checking its return value.
- Confirmed `LoginSelectList.ashx.cs` discards the supplied password and queries login-list data by username; endpoint-level authorization is not visible in the handler.

## Further login analysis

- Traced the desktop launcher's account login: it POSTs username, raw password, and a deterministic MD5-derived field to the configured `/Launcher/Client` endpoint.
- Traced server selection: launcher POSTs username, password, server ID, and the same derived field to `/Launcher/Client/PlayGame`; the response provides the Flash URL and FlashVars.
- Confirmed `ControlMgr` disables HTTPS certificate validation by accepting every certificate. This is a confirmed launcher-side transport weakness.
- Corrected the Center expiry interpretation: `ValidateLoginAndGetID()` does not check `LastTime` inline, but `CenterServer.LoginLapseTimerProc()` periodically removes stale `NotLogin` records based on configured `LoginLapseInterval`.
- Server-side launcher endpoint implementations and the mapping from launcher FlashVars to the Tank.Request RSA payload remain unresolved.


## Additional login-flow progress

- Located the launcher server-side endpoints in `Source Launcher/api/login.php` and `playgame.php`.
- Confirmed `login.php` validates credentials against `Mem_Account` and returns active server-list XML.
- Confirmed `playgame.php` validates credentials again, generates a UUID ticket/password, signs a `CreateLogin.aspx` request, and returns a `Loading.swf` URL with FlashVars after the request succeeds.
- Confirmed both PHP handlers ignore the launcher-supplied `key` parameter. Their visible account validation is the uppercase-MD5 password lookup.
- Confirmed the Flash HTTP login generates a six-character temporary password, sends an RSA-encrypted payload to `Login.ashx`, and stores that temporary password after a successful response for use in the later Game TCP login.
- The initial Flash bootstrap that parses `Loading.swf` parameters and provisions the RSA public key remains untraced because the declared Flash main source is missing.
- Identified hard-coded database credentials and integration secrets in the tracked PHP config; treat real values as exposed and rotate them.


## SQL authentication procedure tracing update

- Confirmed `SP_Users_LoginWeb` is called with an empty `@Password`, plus `@FirstValidate` and `@Nickname`.
- Confirmed the activation fallback calls `SP_Users_Active` with the Flash-generated temporary password and player initialization fields.
- Confirmed the separate `SP_Users_Login` overload accepts the actual password, but is not used by the inspected `BaseInterface.CreateLogin()` HTTP login path.
- Located three SQL Server backups in the repository, but the available GitHub text-fetch path cannot retrieve binary backup contents. No stored-procedure body or backup metadata has been verified.
- SQL authentication semantics remain unresolved pending isolated backup inspection or authoritative SQL scripts.


## Additional SQL authentication findings

- Procedure definitions for `SP_Users_LoginWeb` and `SP_Users_Active` were obtained from the independent `thurdev/ddt-reborn` Project_Player34 schema export (commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00`). That export documents a restore/export workflow for `Player34.bak`, and the Player34 backup blob identity matches the Re-DDT baseline. However, this investigation did not directly restore the raw `.bak` or extract procedure bodies from its binary contents; treat the SQL text as externally exported evidence with a provenance chain, not as direct binary extraction.
- `SP_Users_LoginWeb` selects by account name and nickname, does not compare a password, and does not reference its `@FirstValidate` parameter. Its C# caller supplies an empty `@Password`, which the procedure writes to the player's stored `PassWord` field for normal existing rows.
- `SP_Users_Active` only creates a player row when no row for that account exists; it does not authenticate an existing account's password.
- Combined with the unconditional `Login.ashx` branch and the call to `CreateLogin(name,newPwd,...)`, this supports a source-level finding that the inspected HTTP pre-login path does not validate the original password. Remote exploitability depends on endpoint exposure, RSA public-key provisioning, and deployment controls.
- The external export was not independently re-executed against a restored SQL Server instance in this investigation; triggers, permissions, compatibility, and live schema differences remain unverified.
- `SP_Users_Login` is also present in the same external export; Game34 and Db_Membership procedure bodies remain outside this login-specific analysis.


## Additional investigation update

- Narrowed the Flash bootstrap boundary: `AccountInfo` holds account/password/RSA key, and `PlayerManager.setup(AccountInfo)` stores it. `ConfigParaser.paras()` only consumes the `site` URL parameter and XML configuration; it does not build AccountInfo or map the launcher `user`/`key` parameters.
- Confirmed the downstream HTTP login uses that already-initialized AccountInfo to RSA-encrypt account, password, generated temporary password, and selected nickname.
- Inspected the SQL backup artifacts at the binary-string level. `Player34.bak` contains object-name metadata for `SP_Users_LoginWeb`, `SP_Users_Active`, and `SP_Users_Login`; this is not a procedure-body extraction. Their authentication behavior remains unverified until a compatible isolated SQL Server restore or authoritative SQL scripts are available.


## SQL item persistence progress — Section 42

- Source baseline remains KaraChicken/DDTank41 / Re-DDT / 7fcb55290e4c7aabd6887d3c1ccd2621b5080924.
- In Bussiness/PlayerBussiness.cs, AddGoods(ItemInfo) calls SP_Users_Items_Add with 39 parameters: @ItemID is Output and the remaining 38 are supplied from ItemInfo.
- AddStore(ItemInfo) calls the same procedure with only 14 parameters: Output @ItemID, plus @UserID, @TemplateID, @Place, @AgilityCompose, @AttackCompose, @BeginDate, @Color, @Count, @DefendCompose, @IsBinds, @IsExist, @IsJudge, and @LuckCompose. The procedure's defaults/omitted-parameter behavior is not verified.
- UpdateGoods(ItemInfo) calls SP_Users_Items_Update with 40 input parameters. It includes @RemoveDate and has no explicit Output or ReturnValue parameter.
- DeleteGoods(int) calls SP_Users_Items_Delete with only @ID.
- GetUserItem(int) and GetUserItemSingle(int) call SP_Users_Items_All(@UserID) and SP_Users_Items_Single(@ID), respectively. Both result paths use InitItem(SqlDataReader).
- InitItem maps the common item identity, ownership, template, placement, count, appearance, bind/exist/use/judge flags, composition, strengthening, holes, expiry/removal, and gold-time fields. It additionally reads Blood (C# int), latentEnergyCurStr (string), latentEnergyNewStr (string), and latentEnergyEndTime (DateTime).
- SqlDataProvider/BaseClass/Sql_DbObject.cs::RunProcedure opens a connection, executes a StoredProcedure with ExecuteNonQuery(), returns false on connection-open failure or SqlException, closes the connection, and otherwise returns true. This wrapper does not start a transaction, inspect affected-row counts, or interpret a stored-procedure return code. This does not establish whether a procedure body starts its own transaction.
- The item reader uses ExecuteReader(CommandBehavior.CloseConnection); caller methods close readers in finally blocks. InitItem directly casts most fields, so required result-column names and compatible non-null values are expected by this mapper.
- Cross-repository comparison: KaraChicken/DDT-web / main / Source Server/Bussiness/PlayerBussiness.cs has 35-parameter AddGoods, 36-parameter UpdateGoods, and the same 14-parameter AddStore. Its inspected InitItem mapping does not include the four newer Re-DDT fields above. This is a source-level version difference, not proof of the deployed database schema.
- No stored-procedure body, table DDL, SQL type length, nullability, default, index, uniqueness constraint, trigger, or transaction behavior has been established from this C# inspection. The excluded database backup files were not read.


## Item persistence lifecycle and Flash latent-energy path — Section 43

- Game.Server/Packets/Client/LatentEnergyHandler.cs reads the latent-energy action, bag type, and item place; updates the selected ItemInfo latent-energy strings and end time; sets IsBinds; calls inventory.UpdateItem; and sends a packet containing Place, current string, new string, and end time.
- Source Flash/src/latentEnergy/LatentEnergyManager.as reads the same packet fields in the same order and assigns them to InventoryItemInfo. Source Flash/src/ddt/data/goods/InventoryItemInfo.as declares the two strings with default 0,0,0,0 and the end-time Date field.
- AbstractInventory.UpdateItem only marks the changed inventory slot (or removes an item when Count <= 0); it does not call SQL. GamePlayer.UpdateItem delegates to the inventory.
- GameServer.InitGlobalTimer schedules SaveTimerProc at Configuration.DBSaveInterval minutes. SaveTimerProc iterates online players and calls SaveIntoDatabase. GamePlayer.SaveIntoDatabase calls SaveToDatabase on EquipBag, PropBag, ConsortiaBag, BankBag, CardBag, and StoreBag.
- PlayerInventory.SaveToDatabase persists dirty existing items with UpdateGoods and new items with AddGoods. Removed existing items in m_removedList are also sent through UpdateGoods; the list is cleared after the loop. PlayerInventory.RemoveItem sets IsExist=false and queues the item. This earlier C#-only note described the caller state, not the final SQL effect; Section 51 later shows the matching Player34 T-SQL Update procedure physically deletes on the three-field sentinel. The C# / SQL parameter mismatch means successful runtime deletion is not established. TakeOutItem queues an item after changing its place/bag location; Section 51's exported SQL predicts a detached-row update when IsExist remains true.
- PlayerInventory.SaveToDatabase ignores the bool results from AddGoods/UpdateGoods and clears m_removedList regardless. UpdateGoods itself sets IsDirty=false after RunProcedure even if that wrapper returns false. This is a confirmed persistence-retry weakness at the C# layer; the database-side result semantics remain unknown.
- The normal PlayerInventory save loop does not use DeleteGoods. This does not prove that no other caller uses DeleteGoods.
- Road.Flash/FlashUtils.CreateGoodsInfo emits a 24-attribute Item XML projection and omits the latent-energy fields and Blood. The Flash client receives live latent-energy changes through the separate LATENT_ENERGY packet path above. How latent-energy values are initially populated on login or inventory load remains unresolved.
- No transaction wraps the PlayerInventory batch at the C# layer: the loop invokes separate RunProcedure calls, and the SQL wrapper opens/closes the connection for each call. Stored-procedure-internal transactions remain unknown.


## Versioned legacy SQL layer and Flash inventory packet discrepancy — Sections 44–45

- Tank.Data/Tank/Data/PlayerBussiness.cs is a separate versioned data-access implementation. Its AreaConfigInfo constructor copies config.Version into this.Version. AddGoods uses 28 parameters for Version 3.4, 36 for 3.6, and 55 in the default branch; UpdateGoods uses 29, 35, and 56 respectively. The 3.6 AddGoods branch hardcodes @Blood=0. The default branch contains additional fields such as bead, latent-energy, Damage/Guard/Bless, MagicAttack/MagicDefence, MagicExp/MagicLevel, curExp, and cellLocked.
- Tank.Data.DeleteGoods directly executes DELETE dbo.[Sys_Users_Goods] WHERE ItemID = ...; GetAllItem/GetSigleItem also read Sys_Users_Goods, with InitItemInfo mapping reader column names to matching public ItemInfo properties. This is legacy evidence for the table name, not proof that current Re-DDT stored procedures target that table.
- Tank.Data project provenance comment identifies a decompiled DDT36 assembly. Tank.Data is absent from DDTank 3.0.sln and Request.sln and no tracked current .csproj references it. Game.Server references Bussiness and SqlDataProvider instead. The 55/56 branch also references many members absent from the current SqlDataProvider/Data/ItemInfo.cs. Treat Tank.Data as a legacy compatibility reference, not the active Re-DDT runtime contract.
- The Re-DDT tree contains no tracked .sql files. Database/Db_Membership.bak, Database/Game34.bak, and Database/Player34.bak were not read.
- Self inventory load calls PlayerInventory.LoadFromDatabase, batches AddItemTo calls, then CommitChanges triggers UpdateChangedPlaces and SendUpdateInventorySlot (GRID_GOODS). Flash PlayerManager.__updateInventorySlot reads latentEnergyCurStr, latentEnergyNewStr, and latentEnergyEndTime in that order. However, AbstractPacketLib.SendUpdateInventorySlot writes latentEnergyCurStr twice for the first two string fields. Therefore GRID_GOODS load/refresh overwrites the Flash new-string field with the current string.
- The separate ITEM_EQUIP snapshot path (SendUserEquip / Flash __itemEquip) writes and reads current string, new string, and end time in matching order. The LATENT_ENERGY action packet also carries the correct values and is sent after inventory.UpdateItem. Thus the GRID_GOODS mismatch remains a specific serializer defect, not a general latent-energy schema mismatch.


## Cross-repository table-name corroboration — Section 46

- The only tracked .sql file found in KaraChicken/DDT-web/main is Db/Query/Reset all Server.sql. It selects Db_Tank41 and issues DELETE FROM Sys_Users_Goods as part of a reset script; it contains no table DDL or Stored Procedure definitions.
- Tank.Data/Tank/Data/PlayerBussiness.cs independently uses Sys_Users_Goods in GetAllItem, SELECT * for GetSigleItem, and direct DeleteGoods.
- Therefore Sys_Users_Goods is corroborated as a legacy item table name across a query implementation and a reset script. It remains a candidate for the underlying table used by Re-DDT's SP_Users_Items_* procedures; their actual bodies have not been obtained.


## SQL reconstruction direction — Section 47

The investigation target is broader than CRUD. CRUD describes Create/Read/Update/Delete, but a complete SQL reconstruction must also cover DDL/schema definitions, DML/query behavior, stored procedures and functions, triggers, views, indexes, constraints/relationships, DCL permissions, and TCL transaction behavior (including isolation, locking, rollback, and concurrency).

Use five evidence layers for each domain: (1) physical schema and constraints; (2) application CRUD contracts and parameter/result mappings; (3) stored-procedure/function business logic and side effects; (4) transaction, integrity, and concurrency semantics; and (5) permissions, dependencies, callers, and cross-version/repository comparisons.

The first complete target remains item persistence. Re-DDT exposes SP_Users_Items_Add, Update, Delete, All, and Single through the C# data layer. Sys_Users_Goods is a strong legacy table candidate based on Tank.Data and DDT-web evidence, but its use by the current Re-DDT procedures is not yet proven. Parameter counts and C# mappings do not establish SQL types, defaults, nullability, constraints, or procedure bodies.

Next: exhaustively trace all item-procedure callers (especially AddStore and DeleteGoods), ownership/duplicate/bag/equipment/shop semantics, and cross-repository equivalents; then obtain authoritative schema/procedure definitions through verifiable sources and reconstruct the item model end-to-end. Only after that expand the same method to account/player, bag/equipment, shop, auction, guild, and battle/reward persistence. Keep confirmed facts, hypotheses, and unknowns explicitly separated. All knowledge updates go to AI-KNOWLEDGE only; Re-DDT remains read-only.



## SQL item persistence caller tracing — Section 48

- Source baseline remains KaraChicken/DDTank41 / Re-DDT / 7fcb55290e4c7aabd6887d3c1ccd2621b5080924. This update is knowledge-only; no Re-DDT source files were changed.
- Re-inspected Bussiness/PlayerBussiness.cs on Re-DDT. AddStore(ItemInfo) calls SP_Users_Items_Add with 14 parameters total: Output @ItemID plus @UserID, @TemplateID, @Place, @AgilityCompose, @AttackCompose, @BeginDate, @Color, @Count, @DefendCompose, @IsBinds, @IsExist, @IsJudge, and @LuckCompose. It then copies the output ItemID back and clears item.IsDirty. This is a narrower call contract than AddGoods(ItemInfo), which supplies 39 parameters to the same procedure.
- DeleteGoods(int itemID) calls SP_Users_Items_Delete with exactly one input parameter, @ID. The C# method does not supply UserID, BagType, Place, or an explicit result/return-value parameter. This describes only the caller contract; the procedure may enforce additional conditions internally.
- Inspected Game.Server/GameUtils/PlayerInventory.cs. SaveToDatabase persists dirty items already assigned an ItemID through UpdateGoods and new items through AddGoods. For m_removedList, it calls UpdateGoods for each item whose ItemID > 0, then clears the entire list. This path does not call AddStore or DeleteGoods.
- PlayerInventory.cs contains no direct AddStore( or DeleteGoods( invocation. This is a scoped negative finding for that file only; repository-wide caller counts remain unresolved.
- The normal inventory save loop ignores the bool results from AddGoods/UpdateGoods and clears m_removedList after attempting the updates. This corroborates the previously documented C#-layer persistence retry risk; SQL-side transaction and error behavior remain unknown.
- Current hypothesis to test: AddStore may be a legacy/alternate partial-field insert contract, while DeleteGoods may be reserved for a separate hard-delete workflow. Neither interpretation is confirmed until all Re-DDT call sites and procedure definitions are inspected.
- Next: enumerate repository-wide callers of AddStore and DeleteGoods, including mail, shop, auction, admin, and maintenance flows; inspect all callers' surrounding ownership and item-state transitions. Then compare with the exact Add/Update/Delete procedure definitions and schema. Do not infer hard-delete or table-target semantics from method names alone.



## SQL item persistence state transitions and execution semantics — Section 49

- Source baseline remains KaraChicken/DDTank41 / Re-DDT / 7fcb55290e4c7aabd6887d3c1ccd2621b5080924. This is a knowledge-only update to AI-KNOWLEDGE; Re-DDT source remains read-only.
- Reconfirmed AddGoods(ItemInfo) calls SP_Users_Items_Add with 39 parameters (Output @ItemID plus 38 item fields). AddStore(ItemInfo) calls the same procedure with 14 parameters. The stored-procedure definition is not present in the tracked Re-DDT tree, so parameter omission/default behavior is unknown.
- UpdateGoods(ItemInfo) calls SP_Users_Items_Update with 40 input parameters. It supplies @ItemID, @UserID, @TemplateID, @Place, @BagType, @IsExist, @RemoveDate, @RemoveType, all six hole fields, strengthening fields, gold fields, Blood, and latent-energy fields. It has no explicit ReturnValue parameter. After RunProcedure returns, the method sets item.IsDirty=false unconditionally, including when RunProcedure returns false. This is a confirmed caller-layer retry hazard.
- PlayerInventory.RemoveItem calls the base removal, sets item.IsExist=false, and queues the item in m_removedList. SaveToDatabase and SaveRemovedItems later call UpdateGoods for queued rows with ItemID > 0, then clear m_removedList. Thus this removal path requests a state update through SP_Users_Items_Update, not SP_Users_Items_Delete.
- AbstractInventory.TakeOutItem removes the item from the in-memory slot and sets Place=-1 and BagType=-1 when it belongs to that inventory. PlayerInventory.TakeOutItem queues the item but does not set IsExist=false. Therefore TakeOutItem is semantically distinct from RemoveItem: its persisted update can represent an item detached from a bag while retaining IsExist=true. The exact meaning depends on stored-procedure behavior.
- Mail attachment path: PlayerInventory.SendItemsToMail uses TakeOutItem, stores the existing ItemID in a mail Annex field, and calls PlayerBussiness.SendMail. On success, the item remains queued for UpdateGoods. MailGetAttachHandler.GetAnnex retrieves the item by GetUserItemSingle(gid), then calls player.AddTemplate(goods); PlayerInventory.AddItemTo sets UserID to the receiving player and IsExist=true. This indicates an item-ID-based handoff/reassignment flow at the application layer. Whether GetUserItemSingle or the stored procedures enforce owner authorization is unknown and requires their SQL definitions.
- MailGetAttachHandler updates the mail record (clearing the selected Annex field) before processing each attachment retrieval. The handler's code attempts to add the attachment only after UpdateMail succeeds; the exact atomicity and failure recovery across mail and item writes are not guaranteed by the inspected C# layer.
- AuctionAddHandler clones the selected item into itemAddAution; if the clone has ItemID==0 it first calls AddGoods, then stores that ItemID in AuctionInfo and, after successful AddAuction, removes the selected inventory item and saves the player. This is a multi-step persistence flow across item insert, auction insert, inventory update, and currency update. No C# transaction is visible around these steps; stored-procedure-internal transaction behavior remains unknown. The clone semantics and duplicate/original item identity require a separate trace before concluding whether this creates or transfers a row.
- SqlDataProvider/BaseClass/Sql_DbObject.cs::RunProcedure(ProcedureName, parameters) opens a connection, executes a CommandType.StoredProcedure command with ExecuteNonQuery, catches SqlException and returns false, and closes/disposes the connection. The wrapper does not begin a SqlTransaction, inspect affected-row count, or interpret a stored-procedure return code. No transaction API or transaction handling was found in this class by searching its transaction-related identifiers. This does not rule out explicit transactions inside the stored procedures.
- Re-DDT FILE_INDEX.json contains no tracked .sql files (the prior Section 47 note about three .bak files remains applicable). No authoritative SP_Users_Items_* body or current table DDL has been recovered.
- Scoped handler findings: StoreItemHandler and UserDeleteItemHandler are currently stubs in the inspected Re-DDT source and do not call AddStore/DeleteGoods. This does not establish that those methods have no callers elsewhere in the repository.
- Confirmed / unknown boundary: C# state transitions and parameter mappings are now better established; physical table, hard-delete versus soft-delete SQL semantics, ownership predicates, procedure defaults, affected-row semantics, triggers, indexes, constraints, and database transaction behavior remain unknown.
- Next: continue enumerating all repository-wide callers of AddStore/DeleteGoods and all item-procedure callers; trace ItemInfo.CloneFromTemplate and mail ownership checks; inspect database backup metadata/content in a compatible isolated environment or locate authoritative SQL scripts. Do not infer procedure behavior from method names. All analysis writes remain on AI-KNOWLEDGE only.



## SQL item procedures reconstructed from a translated DDTank 4.1 database — Section 50

- Source baseline remains KaraChicken/DDTank41 / Re-DDT / 7fcb55290e4c7aabd6887d3c1ccd2621b5080924. All knowledge changes are confined to AI-KNOWLEDGE; Re-DDT source remains read-only.
- Breakthrough evidence: the public derivative repository leduythuccs/DDTank41-Linux contains Project_Player34 MariaDB routine and schema exports. Its README explicitly says the routines/schema were translated from original SQL Server backups, including T-SQL procedures. This is a translated derivative, not the original Re-DDT SQL Server backup or an authoritative deployed database snapshot. Its procedure bodies are strong cross-version evidence, but exact T-SQL syntax, parameter defaults, SQL Server data types, and deployment equivalence remain unverified.
- In Database/mariadb/Project_Player34.routines.sql, SP_Users_Items_Add checks whether Sys_Users_Goods already contains the supplied ItemID. If no row exists, it inserts a row into Sys_Users_Goods using UserID, BagType, TemplateID, Place, Count, IsJudge, Color, IsExist, StrengthenLevel, composition values, binding/date/skin/use/removal fields, holes, gold fields, Blood, latent-energy fields, curExp, and cellLocked; it then assigns LAST_INSERT_ID() to the ItemID output. If the ItemID already exists, this translated routine does not insert another row. This aligns with the Re-DDT C# AddGoods output-ItemID contract. The derivative routine includes curExp and cellLocked, which are absent from the inspected Re-DDT 39-parameter AddGoods wrapper; do not treat its complete signature as byte-for-byte identical.
- The translated SP_Users_Items_Update updates Sys_Users_Goods by ItemID and writes the supplied owner, bag, template, place, count, appearance, bind/exist/use flags, strengthening, hole, expiry/removal, gold, Blood, and latent-energy fields. Its decisive branch is: if BagType = -1 AND Place = -1 AND IsExist = 0, physically DELETE the row by ItemID; otherwise UPDATE the row. This is a strong explanation for the Re-DDT inventory state transitions.
- Re-DDT code independently confirms that exact three-field sentinel: AbstractInventory.RemoveItem removes the slot and sets Place=-1 and BagType=-1; PlayerInventory.RemoveItem then sets IsExist=false and queues the item; SaveToDatabase sends queued rows through UpdateGoods. Therefore the ordinary inventory RemoveItem path is expected to reach the physical DELETE branch in the translated procedure. Earlier notes that called this path merely a soft-state update must be corrected: the C# values are consistent with a hard-delete branch in the derivative SQL.
- By contrast, AbstractInventory.TakeOutItem sets Place=-1 and BagType=-1 but does not set IsExist=false. PlayerInventory.TakeOutItem queues it for UpdateGoods. The translated procedure therefore follows its UPDATE branch and preserves the row. This matches mail attachment escrow: the item remains IsExist=1 and can be resolved by ItemID, then AddItemTo assigns a receiving UserID and sets IsExist=true.
- The translated SP_Users_Items_Delete does not physically delete. It executes UPDATE Sys_Users_Goods SET IsExist=0 WHERE ItemID=p_ID. Thus the method name DeleteGoods is not proof of hard deletion; in this derivative procedure it is a soft-delete flag update. The Re-DDT wrapper passes only @ID. No production call site for DeleteGoods has yet been located in the inspected handler set.
- The translated SP_Users_Items_All selects rows by UserID, IsExist=1, and Place>=0. SP_Users_Items_Single selects by ItemID and IsExist=1, without a UserID predicate. Re-DDT PlayerBussiness.GetUserItem/GetUserItemSingle call those exact procedure names with @UserID/@ID respectively. This explains how a detached mail item (negative Place/BagType) can be omitted from normal inventory enumeration but still be fetched by its ItemID for mail attachment retrieval.
- The derivative schema defines Sys_Users_Goods with ItemID as auto-increment primary key; UserID, BagType, TemplateID, Place, Count; IsJudge, Color, IsExist; StrengthenLevel/Exp; Attack/Defend/Luck/AgilityCompose; Skin, IsBinds, IsUsed; BeginDate, ValidDate, RemoveDate, RemoveType; Hole1-6 and Hole5/6 level/exp; StrengthenTimes; gold fields; Blood; latent-energy current/new strings and end time; curExp; cellLocked. This strongly corroborates Sys_Users_Goods as the item table. MariaDB column types/defaults are translated equivalents and must not be copied as exact SQL Server DDL.
- AuctionAddHandler uses CloneFromTemplate twice. CloneFromTemplate copies item properties but does not copy ItemID or UserID; a newly constructed ItemInfo therefore has default ItemID 0. AuctionAddHandler inserts itemAddAution via AddGoods, stores its new ItemID in AuctionInfo, then removes the original selected inventory item. Given the translated UpdateGoods sentinel, the original row is physically deleted when the queued removal is saved; the auction listing points to the newly inserted item row. If a remainder exists, newitem is added separately to the player's inventory and is persisted as a new row. This is a clone-and-replace workflow, not an in-place transfer of the original ItemID.
- Mail attachment flow differs: it preserves the existing ItemID while moving the row to the detached state, stores that ID in the mail Annex field, then retrieves by SP_Users_Items_Single and reassigns UserID on AddItemTo. The same item row is handed to the recipient.
- Parameter discrepancy: Re-DDT AddGoods has 39 parameters and UpdateGoods has 40; the derivative MariaDB routines include two later fields (curExp and cellLocked) plus a return-value output convention. The Re-DDT AddStore wrapper passes only 14 Add parameters and no repository caller has been located. Its compatibility depends on SQL Server defaults for omitted parameters; the derivative port's expanded signature cannot prove those defaults. Treat AddStore as an unresolved legacy/unused contract, not a normal persistence path.
- Confidence: high that the derivative port implements the above item lifecycle and that its core behavior matches the Re-DDT C# sentinels and field names; medium-high that the original SQL Server procedures used the same logic because the derivative README attributes the routines to translated original SQL Server backups; not yet proven that the exact Re-DDT baseline and the derivative's database snapshot are identical. Exact T-SQL bodies, original SQL Server types/defaults, indexes beyond the derivative primary key, triggers, constraints, permissions, and transaction boundaries still require original SQL Server metadata or a compatible restore.
- Source references: leduythuccs/DDTank41-Linux README.md (database translation provenance); Database/mariadb/Project_Player34.routines.sql (SP_Users_Items_Add/All/Single/Update/Delete); Database/mariadb/Project_Player34.schema.sql (Sys_Users_Goods). These are external derivative references, not Re-DDT source files.
- Next: compare the derivative repository's source lineage/commit and exact C# parameter mapping; inspect all item-removal callers and mail/auction transitions; recover SQL Server backup metadata if possible; reconstruct an explicit T-SQL candidate with uncertainty annotations, then validate it against a restored SQL Server instance. Never overwrite unknowns with assumptions. All writes remain AI-KNOWLEDGE only.



## Exact SQL Server item procedures from the matching Player34 backup export — Section 51

- This supersedes the Section 50 caveat that only a translated MariaDB derivative was available. SQL Server T-SQL source files are present in the external restored-backup export at thurdev/ddtank-reborn/research/db/Project_Player34/schema/procedures/. The investigation did not itself restore the raw `.bak` or extract procedure bodies directly from its binary contents.
- Backup identity is verified, not inferred: KaraChicken/DDTank41 FILE_INDEX.json records Database/Player34.bak blob SHA 87ec1fb2f6b2fac0549d5b70aab2b38ebc76a956 and size 15,894,016 bytes. The pnkl1999/DDTank41 Git tree at commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924 records the exact same path, blob SHA, and size. This is the same commit SHA used as the Re-DDT source baseline. The ddtank-reborn research HOWTO documents restoring vendor/DDTank41/Database/Player34.bak as Project_Player34; its 00-summary says the export was generated from restored SQL Server backups and identifies Player34 as SQL Server 2019 (v904), backup date 2022-09-14, with 73 tables, 307 procedures, 15 views, 8 functions in its summary (the later catalog parse records 7 scalar functions), and 0 triggers.
- Exact source files recovered: SP_Users_Items_Add.sql, SP_Users_Items_Update.sql, SP_Users_Items_Delete.sql, SP_Users_Items_All.sql, SP_Users_Items_Single.sql; table DDL is in Project_Player34/schema/tables.sql and catalog.json. These are SQL Server T-SQL definitions in the external export, not MariaDB translations; the raw backup was not directly extracted in this investigation.
- SP_Users_Items_Add signature has @ItemID int OUTPUT plus 40 required input parameters. It counts rows where ItemID=@ItemID; only when count=0 does it INSERT into Sys_Users_Goods. It does not insert ItemID explicitly (identity column); after insert it SELECTs @@identity as 'identity' and assigns @ItemID=@@identity. The insert writes UserID, BagType, TemplateID, Place, Count, IsJudge, Color, IsExist, StrengthenLevel, composition fields, bind/date/skin/use/removal fields, holes, gold fields, StrengthenExp, Blood, latent-energy fields, curExp, and cellLocked. The former slot-displacement logic that would set another item's Place=-2 is present only as a commented-out block, so it is inactive.
- SP_Users_Items_Update has 41 required inputs. If BagType=-1 AND Place=-1 AND IsExist=0, it executes DELETE FROM dbo.Sys_Users_Goods WHERE ItemID=@ItemID. Otherwise it updates the row's owner, bag, template, place, count, item flags, compositions, dates, holes, gold, Blood, latent-energy, curExp, and cellLocked fields, with WHERE ItemID=@ItemID. It does not add UserID to the WHERE predicate.
- SP_Users_Items_Delete is a soft delete: UPDATE Sys_Users_Goods SET IsExist=0 WHERE ItemID=@ID. SP_Users_Items_All selects WHERE UserID=@UserID AND IsExist=1 AND Place>=0. SP_Users_Items_Single selects WHERE ItemID=@ID AND IsExist=1, with no UserID predicate.
- Exact SQL Server table schema: Sys_Users_Goods has 43 columns. ItemID is int IDENTITY(1,1), NOT NULL, and the clustered primary key. The table has UserID, BagType, TemplateID, Place, Count, IsJudge, Color nvarchar(50) NULL, IsExist, StrengthenLevel/Exp, Attack/Defend/Luck/AgilityCompose, Skin, IsBinds, IsUsed, BeginDate, ValidDate, RemoveDate, RemoveType, Hole1-6, Hole5/6 levels and exp, StrengthenTimes, StrengthenRefineryLevel, isGold, goldValidDate, goldBeginTime, Blood, latentEnergyCurStr/NewStr/EndTime, curExp, and cellLocked. The restored catalog reports no secondary indexes and no foreign keys for this table; the backup summary reports zero triggers in Project_Player34. Therefore there is no database unique constraint enforcing (UserID, BagType, Place) slot uniqueness.
- Critical confirmed C# / SQL contract mismatch in the exact same source commit and backup:
  - Re-DDT AddGoods(ItemInfo) supplies 39 parameters total; the exact SQL Server SP_Users_Items_Add requires 41 total (ItemID output + 40 inputs). Missing required parameters: @curExp and @cellLocked.
  - Re-DDT UpdateGoods(ItemInfo) supplies 40 parameters total; the exact SQL Server SP_Users_Items_Update requires 42 total (41 inputs plus no explicit return-value parameter). Missing required parameters: @curExp and @cellLocked.
  - Re-DDT AddStore(ItemInfo) supplies 14 parameters total; the exact SP_Users_Items_Add requires 41 total. It omits 27 required parameters. AddStore has no located caller in the inspected runtime code, so this is a dormant/legacy contract unless an unsearched external caller exists.
  - SqlDataProvider/Data/ItemInfo.cs in this baseline has no curExp or cellLocked properties. The mismatch is not just a missing call-site assignment; the active data model also lacks these fields.
  - Sql_DbObject.RunProcedure creates a StoredProcedure SqlCommand and adds only the supplied SqlParameter objects; it does not call DeriveParameters or synthesize missing parameters. It catches SqlException and returns false. The exact T-SQL procedure signatures have no default values for curExp/cellLocked. Therefore, when this exact Re-DDT C# build is paired with this exact Player34.bak, AddGoods and UpdateGoods calls are expected to fail at SQL parameter binding with missing required parameters. AddStore would fail for its much larger missing-parameter set if invoked.
  - UpdateGoods sets item.IsDirty=false after RunProcedure without checking the bool result. PlayerInventory.SaveToDatabase ignores the bool return and clears m_removedList. Thus a failed UpdateGoods can suppress retries and leave the database row unchanged. AddGoods also proceeds to assign the output ItemID and clear IsDirty without checking the bool result; the precise post-error output-parameter value depends on SqlClient behavior, but the wrapper does not guard the failure.
- This changes the operational interpretation of the earlier lifecycle analysis: the T-SQL Update procedure would physically delete on the three-field sentinel produced by PlayerInventory.RemoveItem, and it would preserve detached mail items when IsExist remains true. However, the C# / T-SQL parameter mismatch means those intended effects are not expected to execute successfully against the exact checked-in backup until the wrapper/schema contract is reconciled.
- Transaction and integrity semantics from the recovered SQL: these five procedures contain no explicit BEGIN TRANSACTION/COMMIT/ROLLBACK; Add uses @@identity; Update/Delete predicates use ItemID only; All uses UserID and active/in-bag filters; Single uses ItemID and IsExist only. There are no table-level FK/secondary indexes or database triggers in this backup. Application-level authorization and transaction coordination therefore carry responsibilities not enforced by these procedure predicates.
- Sources and provenance:
  - Original backup blob identity: pnkl1999/DDTank41 commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924 / Database/Player34.bak SHA 87ec1fb2f6b2fac0549d5b70aab2b38ebc76a956 (same blob as this repository's FILE_INDEX).
  - T-SQL extraction: thurdev/ddtank-reborn commit 3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00, research/db/Project_Player34/schema/procedures/*.sql and schema/tables.sql; its THIRD_PARTY_NOTICES identifies pnkl1999/DDTank41 as the reference C# server/database schema, and HOWTO-restore documents the Player34 backup restore/export.
- Next: enumerate all runtime call sites in the exact commit; inspect whether any other PlayerBussiness implementation or runtime patch supplies the missing fields; compare actual deployed SQL if the user has a live instance. Until then, treat the parameter mismatch as a confirmed source/backup incompatibility and expected runtime failure, not proof of what a separately patched deployment currently runs. All knowledge writes remain on AI-KNOWLEDGE only.


## Section 52 — Full database reconstruction scope and application routing

### Scope expanded from Player34 to all three SQL Server databases

- The exact Re-DDT baseline commit is still `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`; its tree contains three SQL Server backups: `Database/Player34.bak` (15,894,016 bytes), `Database/Game34.bak` (21,139,968 bytes), and `Database/Db_Membership.bak` (5,263,872 bytes).
- The restored-backup export in `thurdev/ddtank-reborn` commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00` contains schema catalogs and per-object SQL files for three databases:
  The initial export summary reports 8 Project_Player34 scalar functions, but a later direct parse of the three `catalog.json` module arrays records 7 for Project_Player34; use the later catalog parse as the canonical module count:
  - Project_Player34: 73 tables, 307 stored procedures, 15 views, 7 scalar functions, 1 table-valued function.
  - Project_Game34: 104 tables, 158 stored procedures, 0 views, 8 scalar functions, 1 table-valued function.
  - Db_Membership: 20 tables, 45 stored procedures, 7 views, 0 functions.
- Canonical aggregate module scope: 510 stored procedures, 22 views, 15 scalar functions, and 2 table-valued functions; table count is 197. These are export/catalog counts, not proof that every live deployment has exactly these objects.
- The export tree contains separate SQL files under each database's `schema/tables.sql`, `schema/procedures/`, `schema/views/`, and `schema/functions/`, plus `schema/catalog.json`. The external summary states the schemas were generated from restored backups. Only Player34 backup blob identity has been cryptographically matched to the Re-DDT baseline so far; Game34 and Db_Membership still require equivalent blob-SHA matching before claiming exact backup identity.
- Catalog structural summary: Project_Player34 has 65 tables with primary keys, no catalogued secondary indexes and no foreign keys; Project_Game34 has 69 tables with primary keys, no catalogued secondary indexes and no foreign keys; Db_Membership has 5 tables with primary keys, 1 catalogued index and 1 foreign key. These counts describe the export catalog; constraints/indexes must still be checked against raw DDL where any ambiguity exists. The restored-backup summary reports zero triggers in each database.
- Project_Player34 has 8 tables with rows; Game34 has 98 tables with rows; Db_Membership has 13 tables with rows. The summary describes Player34 as nearly empty of player records and mostly seed/config data. This matters for distinguishing schema reconstruction from production data recovery.

### Application-to-database routing confirmed from Re-DDT source

- `Bussiness.BaseBussiness` constructs `Sql_DbObject("AppConfig", "conString")`; `Bussiness.BaseCrossBussiness` constructs `Sql_DbObject("AppConfig", "crosszoneString")`.
- `Sql_DbObject` resolves the `AppConfig` branch through `ConfigurationSettings.AppSettings[Conn_DB]`, not `ConfigurationManager.ConnectionStrings`. Its separate `WebConfig` branch uses `ConfigurationManager.ConnectionStrings`.
- Road.Service, Center.Service, Fighting.Service and Tank.Request configs map `conString` to Project_Player34 and `crosszoneString` to Project_Game34. Therefore BaseBussiness-derived operations route to Player34 and BaseCrossBussiness-derived operations route to Game34 in those configurations.
- `PlayerBussiness` inherits BaseBussiness; its 136 literal procedure call names therefore belong primarily to Project_Player34. `ConsortiaBussiness` also inherits BaseBussiness. `ProduceBussiness` inherits BaseCrossBussiness, so its content/template procedures route to Project_Game34. `ActiveBussiness` likewise inherits BaseCrossBussiness.
- `MemberShipBussiness` is independent of BaseBussiness and constructs `Sql_DbObject("AppConfig", "membershipDb")`; its calls include `Mem_Users_CreateUser`, `Mem_UserInfo_Addmin`, `Mem_User_Point`, `Check_User`, `Mem_UserInfo_SearchName`, and `Mem_User_Remove_Point`. A matching `membershipDb` appSettings entry has not yet been located in the inspected service/request/admin config files; determine which web application owns this class and recover its actual config before finalizing runtime routing.
- `ItemRecordBussiness.LogDropItemDb` uses `ConfigurationManager.AppSettings["countDb"]` as a SqlBulkCopy connection string and writes to `Log_DropItem`. This suggests a fourth logging/count database or a missing external database dependency; the target database and its backup/schema are not yet established.
- `GameAdmin/Web.config` is a separate legacy configuration and points at old database names `Db_Tank` and `Db_Tank_All`, not the three Project_* databases. Treat it as a distinct legacy/admin integration until its pages and stored procedure calls are reconciled.
- Do not publish connection-string credentials, RSA private keys, or other secrets found in configuration files into the knowledge base. Record only key names, target database names, and relevant routing semantics.

### Procedure inventory and code compatibility work

- Re-DDT `PlayerBussiness.cs` contains 136 distinct literal procedure names; `ConsortiaBussiness.cs` contains 37; `ProduceBussiness.cs` contains two write-procedure names in the inspected call pattern (many read calls are made through GetReader overloads and must be separately extracted); `MemberShipBussiness.cs` contains six names.
- The external restored-backup summary identifies 50 C#-referenced procedure names absent from all three exported databases. This is a candidate compatibility gap list, not yet a final Re-DDT-specific reconciliation: it must be rerun against the exact baseline's full source tree, separated by database routing and distinguishing dead/commented calls from reachable calls.
- Next steps: (1) hash-match Game34.bak and Db_Membership.bak to the restored export lineage; (2) enumerate all three catalogs and export complete table/column/key/default/identity metadata; (3) map every C# procedure call to its routed database and exact parameter signature; (4) inspect every SQL body for CRUD, transactions, dynamic SQL, cross-database references and result shape; (5) trace the missing membershipDb/countDb config and legacy GameAdmin dependencies; (6) build reproducible CREATE scripts and validate them against a clean SQL Server restore.
- Source boundaries unchanged: Re-DDT remains read-only. This section is written only to AI-KNOWLEDGE. The three-database scope is an expansion of the reconstruction plan, not a modification to source code.


## Section 53 — All three backup identities matched; membership routing and logging dependency

### Exact backup identity is now verified for all three databases

- Re-DDT baseline commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924` and the corresponding `pnkl1999/DDTank41` commit contain identical Git blob SHA and byte size for all three backup files:
  - `Database/Player34.bak`: SHA `87ec1fb2f6b2fac0549d5b70aab2b38ebc76a956`, 15,894,016 bytes.
  - `Database/Game34.bak`: SHA `4cd5266afab94b648340c22a6dfaada6dd28e25b`, 21,139,968 bytes.
  - `Database/Db_Membership.bak`: SHA `6b4b09303f11440c92abd573a2dcefe344ab06de`, 5,263,872 bytes.
- All three hashes/sizes also match the records in this repository's `AI-KNOWLEDGE/04_CODE_INDEX/FILE_INDEX.json`. This closes the backup identity gap left in Section 52: the three-database restored schema export is tied to the exact three backup blobs in the Re-DDT baseline, not merely to a similarly named DDTank database.
- The export repository commit remains `thurdev/ddtank-reborn@3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00`; its research summary states that the schema files were generated from restored backups. The identity chain is therefore: Re-DDT baseline -> exact backup blob hashes -> matching backup blobs in the reference source lineage -> restored SQL Server export commit.

### Membership database runtime route confirmed

- `Tank.Flash/Web.config` defines the `membershipDb` appSettings key targeting `Db_Membership`.
- `Bussiness.MemberShipBussiness` constructs `Sql_DbObject("AppConfig", "membershipDb")`; `Sql_DbObject` resolves AppConfig keys from `ConfigurationSettings.AppSettings`. Therefore membership operations route to Db_Membership when invoked by a process whose configuration contains this key.
- `Tank.Flash/checkuser.ashx.cs` explicitly instantiates `MemberShipBussiness`, confirming the web login check is a concrete caller. This completes the expected login-site -> MemberShipBussiness -> Db_Membership route for that path.
- Other MemberShipBussiness call sites and registration/password-reset flows still need a complete caller trace; do not assume every account endpoint uses this exact class.

### Logging/count database is a separate unresolved dependency

- `Bussiness.ItemRecordBussiness` uses `ConfigurationManager.AppSettings["countDb"]` as the SqlBulkCopy connection string. It writes to five destinations: `Log_DropItem`, `Log_Fight`, `Log_Item`, `Log_Money`, and `Log_Server`.
- The inspected Road.Service, Center.Service, Fighting.Service, Tank.Request and Tank.Flash configurations do not expose a `countDb` key. The target database and its schema/backup are therefore unresolved; it may be configured by another host or may be a missing configuration in this source snapshot.
- The three recovered backups are not yet evidence of a fourth count/log database. Do not silently map `countDb` to Project_Player34 or Project_Game34. Next locate every ItemRecordBussiness caller and all configuration variants, then search for a fourth log/count backup or external dependency.

### Reconstruction implication

- The three core database schemas can now be treated as exact-baseline backup recoveries at the file-identity level. Their restored DDL/procedure exports can be used as the primary reconstruction reference, subject to validation of extraction completeness and SQL Server restore.
- Data export JSON under the reference repository's `vendor/_dbexport` is described as gitignored; the committed research material supplies schema and object definitions, not a complete tracked data dump. The original .bak files in Re-DDT remain the authoritative data-bearing artifacts. Restore them in an isolated SQL Server environment to validate row contents, module definitions, database options, users/permissions and any metadata omitted by the export.
- Re-DDT remains read-only. This section is committed only to AI-KNOWLEDGE.

## Section 54 — Exact item Add/Update procedure signature reconciliation

### Sources and exact revision boundary

- Application source is read from KaraChicken/DDTank41 branch Re-DDT, baseline commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924.
- C# files checked: Bussiness/PlayerBussiness.cs (blob 1bfe75addb02dea990195d69e4fd5ef3b80eaba2); SqlDataProvider/BaseClass/Sql_DbObject.cs (blob d477245541af1ff344c25bde63aeed28379e82d6); SqlDataProvider/Data/ItemInfo.cs (blob 640f3a55c02e916748b0ca654918fb88e9bb3540).
- SQL definitions are from thurdev/ddtank-reborn commit 3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00, tied to the exact Player34 backup blob identity documented in Section 53.
- Counts below were parsed directly from the SQL CREATE PROCEDURE headers and cross-checked against literal C# SqlParameter declarations. Counts include output parameters.

### SP_Users_Items_Update: exact signature and mismatch

- SQL signature contains exactly 42 parameters:
  1. @ItemID int
  2. @UserID int
  3. @TemplateID int
  4. @Place int
  5. @Count int
  6. @IsJudge bit
  7. @Color nvarchar(100)
  8. @IsExist bit
  9. @StrengthenLevel int
  10. @AttackCompose int
  11. @DefendCompose int
  12. @LuckCompose int
  13. @AgilityCompose int
  14. @IsBinds bit
  15. @BeginDate datetime
  16. @ValidDate int
  17. @BagType int
  18. @Skin nvarchar(50)
  19. @IsUsed bit
  20. @RemoveDate datetime
  21. @RemoveType int
  22–27. @Hole1 through @Hole6 int
  28. @StrengthenTimes int
  29. @Hole5Level int
  30. @Hole5Exp int
  31. @Hole6Level int
  32. @Hole6Exp int
  33. @IsGold bit
  34. @goldBeginTime datetime
  35. @goldValidDate int
  36. @StrengthenExp int
  37. @Blood int
  38. @latentEnergyCurStr nvarchar(50)
  39. @latentEnergyNewStr nvarchar(50)
  40. @latentEnergyEndTime datetime
  41. @curExp int
  42. @cellLocked bit
- Re-DDT PlayerBussiness.UpdateGoods(ItemInfo) constructs exactly 40 SqlParameter objects. All names match the SQL signature except @curExp and @cellLocked. There are no extra C# parameters.
- C# parameter order differs from SQL declaration order for some named parameters, but SqlParameter names are supplied; the confirmed interface defect is the two absent names, not the ordering difference.
- SQL has no defaults for the two missing parameters. The procedure deletes when @BagType=-1 AND @Place=-1 AND @IsExist=0, otherwise updates by ItemID. Both branches still require full parameter binding.

### SP_Users_Items_Add: exact signature and mismatch

- SQL signature contains exactly 41 parameters: @ItemID int OUTPUT plus 40 required inputs. Inputs include @curExp int and @cellLocked bit; neither has a default.
- Re-DDT PlayerBussiness.AddGoods(ItemInfo) constructs exactly 39 SqlParameter objects: @ItemID OUTPUT plus 38 named inputs. All supplied names match the SQL signature; the missing names are exactly @curExp and @cellLocked.
- The SQL procedure inserts when the supplied ItemID is not already present, then assigns @@identity to @ItemID. Its INSERT includes both missing columns/values.

### AddStore legacy wrapper

- Re-DDT PlayerBussiness.AddStore(ItemInfo) constructs 14 SqlParameter objects and calls the same SP_Users_Items_Add.
- Relative to the 41-parameter SQL signature, it omits 27 parameters. It supplies only @ItemID, @UserID, @TemplateID, @Place, @AgilityCompose, @AttackCompose, @BeginDate, @Color, @Count, @DefendCompose, @IsBinds, @IsExist, @IsJudge, and @LuckCompose.
- No runtime caller has yet been established. Treat it as a confirmed incompatible wrapper, but do not classify it as active or dead until the full repository call-site search is complete.

### Data model and execution consequence

- ItemInfo.cs has fields/properties for the other item attributes checked, including StrengthenExp, Blood, and latent-energy values, but has no curExp or cellLocked property.
- Sql_DbObject.RunProcedure(string, SqlParameter[]) creates a CommandType.StoredProcedure command and adds only supplied parameters. It does not call DeriveParameters or fill missing parameters. A SqlException is caught, logged, and returned as false.
- Therefore, when this exact Re-DDT build is paired with the exact Player34 backup SQL definitions, AddGoods and UpdateGoods are expected to fail because required stored-procedure parameters are absent. AddStore would fail for its larger missing-parameter set if called.
- UpdateGoods sets item.IsDirty=false after the procedure call without testing the returned bool. AddGoods likewise proceeds to read the output parameter and clear dirty state after RunProcedure returns. These caller behaviors create a retry/data-loss risk after a procedure failure. This is a source-level consequence; actual production behavior may differ if separately patched binaries or SQL definitions are deployed.

### Correction and confidence

- Exact counts are now confirmed: Update SQL 42 total versus UpdateGoods C# 40 total; Add SQL 41 total versus AddGoods C# 39 total. Use these counts in place of earlier tentative wording.
- Confirmed: parameter names/counts, absence of the two ItemInfo properties, and RunProcedure's supplied-parameters-only behavior.
- Strongly expected: the exact C# / exact backup combination fails on these calls due to missing required parameters.
- Not yet proven: behavior of a live deployment that may use modified stored procedures, altered application binaries, or a different schema revision.

### Next investigation

- Extract all procedure call sites from the exact Re-DDT tree, including RunProcedure, GetReader, GetDataTable, GetDataSet, and overloads accepting literal procedure names.
- Build a per-call signature matrix: C# caller, routed database, procedure name, supplied parameter names/types/count, SQL signature names/types/count, missing/extra parameters, result-set usage, and source reachability.
- Expand from PlayerBussiness into ConsortiaBussiness, ProduceBussiness, ActiveBussiness, MemberShipBussiness, and all remaining business classes.
- Re-DDT remains read-only. This section is written only to AI-KNOWLEDGE.

## Section 55 — Expanded literal SQL object inventory across five business classes

### Extraction method and scope

- Read the exact Re-DDT baseline files and extracted literal first-argument object names from calls to RunProcedure, GetReader, GetDataTable, GetDataSet and FillSqlDataReader, allowing for ref-reader overloads.
- This is a literal-call inventory, not yet a final stored-procedure inventory: some names may be views or other SQL objects, and dynamic/computed procedure names may be missed. Calls may also be unreachable, commented, or legacy until call-graph analysis is completed.
- Exact source blob identities: PlayerBussiness.cs 1bfe75addb02dea990195d69e4fd5ef3b80eaba2; ConsortiaBussiness.cs b3154d8be9226740815a467269bdb4380ef75f40; ProduceBussiness.cs 649990ff1b70c20009914a1acc95e7869e9abc29; ActiveBussiness.cs c9f88f7d5cdc639d6e0df8af16c61ca53b1c4466; MemberShipBussiness.cs 0ecd90b0f648ff005a11ee6d7c95631803c5bbe0.

### Literal object-name counts

- PlayerBussiness: 214 distinct literal SQL object names.
- ConsortiaBussiness: 48 distinct literal SQL object names.
- ProduceBussiness: 96 distinct literal SQL object names.
- ActiveBussiness: 6 distinct literal SQL object names.
- MemberShipBussiness: 10 distinct literal SQL object names.
- These are per-class distinct-name counts, not additive unique database-object totals; the same object can be called by multiple classes. The extraction is materially broader than the earlier narrow RunProcedure-only estimate because it includes reader and table/data-set retrieval methods.

### Confirmed routing inherited from the existing source/config analysis

- PlayerBussiness and ConsortiaBussiness inherit BaseBussiness and route through conString to Project_Player34 in the inspected service configurations.
- ProduceBussiness and ActiveBussiness inherit BaseCrossBussiness and route through crosszoneString to Project_Game34 in the inspected service configurations.
- MemberShipBussiness uses the membershipDb key, and Tank.Flash config maps that key to Db_Membership. Its ten literal object names therefore belong to the membership database when invoked under that configuration.

### Notable inventory observations

- PlayerBussiness literal names include SP_Users_Items_Add, SP_Users_Items_Update, SP_Users_Items_Delete, SP_Users_Items_All and SP_Users_Items_Single, as well as V_Sys_Marry_Info. The latter is a view name, demonstrating why the extracted set must be classified by actual SQL object type rather than assumed to be all procedures.
- ProduceBussiness contains a broad content/template read surface, including SP_Items_All, SP_Items_Single, SP_Shop_All, SP_Quest_All, SP_PetTemplateInfo_All and many related catalog readers. These are routed to Project_Game34 through BaseCrossBussiness.
- MemberShipBussiness contains six account/membership calls previously noted plus four eStore-related calls: SP_eStore_All, SP_eStore_Desc, SP_eStore_Desc_Buy and SP_eStore_Desc_Sale. The earlier six-name count was incomplete because it omitted these four literal calls.
- PlayerBussiness and ConsortiaBussiness share at least some object names (for example SP_Users_RenameConsortia), so future totals must be deduplicated by routed database and object name.

### Completeness limitations and next work

- This extraction only covers five business classes. Other callers may exist in service classes, managers, web/admin projects, and data-layer wrappers.
- Regex extraction cannot guarantee discovery of dynamically composed names, stored procedure names passed through variables, SQL text executed directly, or indirect calls hidden behind helper methods.
- Next: enumerate all C# files in the repository that invoke the database wrapper APIs; classify each literal name against the three SQL catalogs as procedure/view/function/missing; then extract argument arrays and compare parameter signatures. Also trace direct SQL text and SqlBulkCopy separately.
- Re-DDT remains read-only. This section is written only to AI-KNOWLEDGE.

## Section 56 — Repository-wide database access surface: wrapper API and count subsystem

### Exact source boundary

- Application source is read from Re-DDT baseline commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924. No source writes were made to Re-DDT.
- The recursive Git tree is complete (GitHub reports `truncated=false`) and contains 17,426 entries, including 2,458 C# blobs. This establishes the scale of the full call-site audit; it does not mean all 2,458 files have already been fetched or parsed.
- Core wrapper source: `SqlDataProvider/BaseClass/Sql_DbObject.cs`. The class is a general SQL executor, not merely a stored-procedure wrapper.

### Sql_DbObject API classification

- Connection constructors:
  - `Sql_DbObject("AppConfig", key)` reads `ConfigurationSettings.AppSettings[key]`.
  - `Sql_DbObject("WebConfig", key)` reads `ConfigurationManager.ConnectionStrings[key].ConnectionString`.
  - Other constructor paths accept a connection string directly.
- Stored-procedure execution methods include `RunProcedure(name)`, `RunProcedure(name, SqlParameter[])`, `GetReader(ref reader, name)`, `GetReader(ref reader, name, SqlParameter[])`, `GetDataSet(name, SqlParameter[])`, and corresponding data-table/data-set retrieval overloads in the class.
- Text-command methods include `Exesqlcomm`, `GetRecordCount`, `GetDataTableBySqlcomm`, `GetDataSetBySqlcomm`, and `FillSqlDataReader`. They execute `CommandType.Text`; their SQL object/table dependencies cannot be reconstructed from a procedure-name inventory alone.
- The parameterized stored-procedure overloads add only the supplied `SqlParameter[]` entries to `SqlCommand`. They do not derive or auto-populate omitted procedure parameters. This independently corroborates the Section 54 parameter-mismatch analysis.
- Consequence for the audit: inventory must include (1) stored procedure calls, (2) literal and dynamic SQL text, (3) table/view references inside SQL text, and (4) bulk-copy destinations. A scan limited to `RunProcedure` is insufficient.

### New count/log SQL subsystem discovered outside the five-class inventory

- `Bussiness.CountBussiness.cs` is an additional database caller not included in Section 55's five-class extraction.
- It does not use `Sql_DbObject`; it invokes `DAL.SqlHelper.BeginExecuteNonQuery` with a separately injected `ConnectionString` property.
- Literal procedure names found in this class:
  - `Modify_Count_Content`
  - `SP_Insert_Count_FightInfo`
  - `SP_Insert_Count_Server`
  - `SP_Insert_Count_SystemPay`
- `CountBussiness.SetConfig(connectionString, appID, subID, serverID, countRecord)` assigns the connection string and enables/disables count recording. Calls are guarded by `CountRecord`.
- `Game.Server/GameServerConfig.cs` exposes a `CountRecord` configuration property. `Road.Service/App.config` contains `CountRecord=true`; `Tank.Request/Web.config` contains `CountRecord=false`.
- In the inspected `Road.Service`, `Center.Service`, `Fighting.Service`, `Tank.Request` and `Tank.Flash` configuration files, no `countDb` key was found. The `countDb` key used by `ItemRecordBussiness` is a separate mechanism from CountBussiness's injected SqlHelper connection string.
- The four procedure names above have not yet been matched to any of the three restored catalogs. They may belong to a distinct reporting/count database, but the target database and its schema remain unconfirmed. Do not assign them to Player34, Game34 or Membership without evidence.
- The exact call sites that invoke `CountBussiness.SetConfig` and the implementation/configuration source of `DAL.SqlHelper` remain to be traced. The current scan has not established the actual connection string or the runtime host that supplies it.

### Restored catalog module inventory cross-check

The three catalog JSON files at reference commit 3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00 were parsed at the `modules` level. Counts by SQL object type:

| Database | P (procedures) | V (views) | FN (scalar functions) | TF (table-valued functions) | Total modules |
|---|---:|---:|---:|---:|---:|
| Project_Player34 | 307 | 15 | 7 | 1 | 330 |
| Project_Game34 | 158 | 0 | 8 | 1 | 167 |
| Db_Membership | 45 | 7 | 0 | 0 | 52 |
| Total | 510 | 22 | 15 | 2 | 549 |

- The catalog's module type counts match the schema-export summary already recorded in Section 53. This is a direct catalog-level check, not yet a full C# call-name-to-module-name reconciliation.
- Catalogs also contain tables separately (73 Player34, 104 Game34, 20 Membership); modules are not table counts.
- The exact source backup identity linkage remains as recorded in Section 53.

### Scope and next steps

- Section 55's 214/48/96/6/10 distinct-name counts remain limited to the five named business classes; do not relabel them as repository-wide totals.
- The full 2,458-file tree is available, but a complete repository-wide call-site parse is still pending. Next audit all database wrapper consumers and helper APIs, including `DAL.SqlHelper`, then classify literal procedure names against the 549 restored modules and parse direct SQL text for table/view/function references.
- Continue tracing CountBussiness.SetConfig, the separate count connection string, ItemRecordBussiness callers, and possible additional count/log backups. Preserve the distinction between CountBussiness's injected SqlHelper connection and ItemRecordBussiness's `countDb` appSetting.
- Re-DDT remains read-only. This section is committed only to AI-KNOWLEDGE.


## Section 57 — DAL.SqlHelper execution semantics and stored-procedure parameter discovery

### Exact source boundary

- Application sources are read from the immutable Re-DDT baseline commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.
- Files and blob identities:
  - `SqlDataProvider/DAL/SqlHelper.cs`: `e7bf430cc3b1a16d71c3372eedbb99311277c297`
  - `SqlDataProvider/DAL/SqlHelperParameterCache.cs`: `8cae70af2b8bbc8a9b88f525f640c13b5ac35671`
  - `Bussiness/CountBussiness.cs`: `e1ab4b2f3296d11e56cde72cb74894090e75ac34`
  - `Bussiness/ItemRecordBussiness.cs`: `92b61bf6ae85a8dbdad31abb665073729cebf3db`
  - `Game.Server/GameServerConfig.cs`: `a430e57b4dfb5708728c361e70a23777b83579df`
  - `Road.Service/App.config`: `4a3d23cac1fc94b98a2f1af57f0233075ac57bb0`
  - `Tank.Request/Web.config`: `456a77cda6ac6a43ebb1e36c06fcca6a383e9aa0`
- Research branch was verified before writing at `ab7d5d316b558738fb9d944eed1e9ffc4a16c866`. Only AI-KNOWLEDGE is modified.

### SqlHelper API surface

- Public static method inventory from the source contains these execution families:
  - `ExecuteNonQuery`
  - `ExecuteDataset`
  - `ExecuteReader`
  - `ExecuteScalar`
  - `ExecuteXmlReader`
  - `BeginExecuteNonQuery`
  - plus `AssignParameterValues` overloads.
- Most execution families have overloads for connection strings, existing `SqlConnection`, or `SqlTransaction`; the command-text overloads accept `CommandType` and therefore support both `StoredProcedure` and `Text`.
- The helper is consequently a general ADO.NET execution layer, not merely a stored-procedure wrapper. A full database dependency inventory must include direct SQL text, result shape, transaction use, and bulk-copy operations in addition to procedure names.
- `PrepareCommand` opens the supplied connection if needed, sets command text/type and optional transaction, then attaches the supplied parameter array.

### Confirmed BeginExecuteNonQuery naming/behavior discrepancy

The three public `BeginExecuteNonQuery` overloads do not share the same execution semantics:

1. `BeginExecuteNonQuery(SqlConnection, CommandType, string, SqlParameter[])` invokes `SqlCommand.BeginExecuteNonQuery()`.
2. `BeginExecuteNonQuery(string connectionString, CommandType, string, SqlParameter[])` opens a connection but delegates to `ExecuteNonQuery`, which invokes synchronous `SqlCommand.ExecuteNonQuery()`.
3. `BeginExecuteNonQuery(string connectionString, string spName, object[])` discovers/assigns parameters and then delegates to synchronous `ExecuteNonQuery`; its no-parameter branch also calls synchronous `ExecuteNonQuery`.

- `Bussiness.CountBussiness` calls overload 3 for all four literal procedure names: `Modify_Count_Content`, `SP_Insert_Count_FightInfo`, `SP_Insert_Count_Server`, and `SP_Insert_Count_SystemPay`.
- Therefore those CountBussiness calls are synchronous in this source revision despite the method name. They should not be classified as asynchronous database writes.
- The true `SqlConnection` overload starts asynchronous execution but returns void, keeps the command only in a local variable, clears its parameters immediately, and provides no callback/state/completion handling in this helper. This is a confirmed implementation risk requiring a separate runtime/API compatibility review; actual failure behavior is not asserted here.
- CountBussiness catches exceptions around each call and logs them. Its caller-visible behavior therefore differs from an uncaught SQL exception path.

### Stored-procedure parameter discovery and cache

- `SqlHelperParameterCache.DiscoverSpParameterSet` opens a SQL connection, sets `CommandType.StoredProcedure`, and calls `SqlCommandBuilder.DeriveParameters`.
- The return-value parameter is removed by default.
- Cache keys combine the connection string and procedure name; the optional return-value mode adds a suffix.
- The cache is a synchronized static Hashtable. Returned parameter arrays are cloned before use.
- `AssignParameterValues(SqlParameter[], object[])` requires the number of supplied values to equal the discovered parameter count; otherwise it throws `ArgumentException("Parameter count does not match Parameter Value count.")`.
- This is a separate invocation mode from manually supplied `SqlParameter[]` used by `Sql_DbObject`. Future C#/SQL signature reconciliation must identify which mode each call site uses.
- The first call for a procedure/connection key performs metadata discovery against the live database. Consequently, behavior can depend on the actual target database's procedure signature, not only the checked-in source catalog.

### Count subsystem boundaries retained

- `CountBussiness.SetConfig(connectionString, appID, subID, serverID, countRecord)` only assigns static fields. It does not itself read a configuration file or construct a connection string.
- `Game.Server/GameServerConfig.cs` declares an `AppID` and a `CountRecord` configuration property, but the inspected `GameServerConfig.Load`, `GameServer.Start`, `Road.Service` startup paths do not establish a `CountBussiness.SetConfig` call.
- `Road.Service/App.config` contains `CountRecord=true`; `Tank.Request/Web.config` contains `CountRecord=false`. These settings alone do not prove that either host calls `CountBussiness.SetConfig`, nor do they identify the injected count connection string.
- The complete repository-wide call-site search for `CountBussiness.SetConfig` remains open. No claim is made that the method has zero callers.
- `ItemRecordBussiness` continues to use the separate `ConfigurationManager.AppSettings["countDb"]` connection string for SqlBulkCopy into five Log_* tables. This is not the same mechanism as CountBussiness's injected static `ConnectionString`.
- Do not infer that the CountBussiness connection and ItemRecordBussiness `countDb` point to the same database.

### Confirmed / inferred / unknown

- Confirmed: SqlHelper method families and overload bodies; the three distinct BeginExecuteNonQuery behaviors; CountBussiness's use of the string/SP-name overload; DeriveParameters/cache/clone/parameter-count behavior; separate countDb use in ItemRecordBussiness.
- Strongly inferred: CountBussiness calls can block their calling thread while SQL executes, because their exact overload resolves to synchronous ExecuteNonQuery.
- Unknown: all SetConfig call sites, the runtime source/value of the injected CountBussiness connection string, the target database and schemas for the four count procedures, whether the true async SqlConnection overload is used elsewhere, and whether deployed binaries/configuration differ from this source baseline.

### Next investigation

- Complete a repository-wide reference scan for `CountBussiness.SetConfig`, `CountBussiness`, and all `SqlHelper` entry points, including dynamic/indirect calls.
- Trace the origin and lifecycle of the connection string passed to SetConfig, then map each count procedure against the three recovered catalogs without assigning an unverified database.
- Continue the separate ItemRecordBussiness caller/configuration trace for `countDb` and the five bulk-copy destinations.
- Re-DDT remains read-only. This section is committed only to AI-KNOWLEDGE.


## Section 58 — ItemRecordBussiness callers and periodic log persistence pipeline

### Exact source boundary

- Application sources are read from the immutable Re-DDT baseline commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.
- Files and blob identities:
  - `Game.Server/Statics/LogMgr.cs`: `ce23bee60367cddebec688358d171bd73ec8b18e`
  - `Game.Server/GameServer.cs`: `f9a2f9bad74ce4f269501341bfc6fa816d9820fd`
  - `Center.Server/Statics/LogMgr.cs`: `b8929cb7b1ab24173f6805c1fc9c55489ff069a8`
  - `Center.Server/CenterServer.cs`: `18499f99a55d701eba8db52d9f1d6580509108ff`
  - `Center.Server/CenterServerConfig.cs`: `6cfe47810c0145987501beac90d92af96f29cacb`
  - `Bussiness/ItemRecordBussiness.cs`: `92b61bf6ae85a8dbdad31abb665073729cebf3db`

### Confirmed Game.Server log pipeline

- `Game.Server.GameServer.InitGlobalTimer` configures the record-save timer from `Configuration.SaveRecordInterval * 60 * 1000`.
- `GameServer.SaveRecordProc` invokes `Game.Server.Statics.LogMgr.Save()`.
- `LogMgr.Save()` creates one `ItemRecordBussiness` instance and calls the save methods for:
  - `Log_Item`
  - `Log_Money`
  - `Log_Fight`
  - `Log_DropItem`
- Those methods route to `ItemRecordBussiness.LogItemDb`, `LogMoneyDb`, `LogFightDb`, and `LogDropItemDb`, each using SqlBulkCopy with `ConfigurationManager.AppSettings["countDb"]`.
- The log manager maintains in-memory DataTables and passes them to the bulk-copy methods. The DataTables are initialized with explicit column definitions; their order is significant because ItemRecordBussiness maps source columns by ordinal to destination column names.
- This establishes a concrete Game.Server caller chain: timer -> SaveRecordProc -> LogMgr.Save -> ItemRecordBussiness -> SqlBulkCopy -> four Log_* tables.

### Confirmed Center.Server log pipeline

- `Center.Server.CenterServer` configures a separate save-record timer using `_config.SaveRecordInterval * 60 * 1000`.
- Its `SaveRecordProc` invokes `Center.Server.Statics.LogMgr.Save()`.
- Center LogMgr creates an `ItemRecordBussiness` and calls `LogServerDb(m_LogServer)`.
- `LogServerDb` bulk-copies into the fifth destination, `Log_Server`, also using `ConfigurationManager.AppSettings["countDb"]`.
- Center LogMgr's DataTable defines the source columns `ApplicationId`, `SubId`, `EnterTime`, `Online`, and `Reg`; ItemRecordBussiness maps those source ordinals to the destination names.
- This establishes a separate Center.Server caller chain: timer -> SaveRecordProc -> Center LogMgr.Save -> ItemRecordBussiness.LogServerDb -> SqlBulkCopy -> Log_Server.

### Consolidated bulk-copy destination inventory

| Caller subsystem | Destination | Source columns mapped by ordinal |
|---|---|---|
| Game.Server | Log_Item | ApplicationId, SubId, LineId, EnterTime, UserId, Operation, ItemName, ItemID, AddItem, BeginProperty, EndProperty, Result |
| Game.Server | Log_Money | ApplicationId, SubId, LineId, MastType, SonType, UserId, EnterTime, Moneys, Gold, GiftToken, Offer, OtherPay, GoodId, ShopId, Datas |
| Game.Server | Log_Fight | ApplicationId, SubId, LineId, RoomId, RoomType, FightType, ChangeTeam, PlayBegin, PlayEnd, UserCount, MapId, TeamA, TeamB, PlayResult, WinTeam, Detail |
| Game.Server | Log_DropItem | ApplicationId, SubId, LineId, UserId, ItemId, TemplateID, DropId, DropData, EnterTime |
| Center.Server | Log_Server | ApplicationId, SubId, EnterTime, Online, Reg |

- The exact SQL table definitions and destination column types/nullability/indexes are not established by the C# mappings alone. They must be matched to a recovered catalog or another verified schema source.
- SqlBulkCopy uses `SqlBulkCopyOptions.UseInternalTransaction` in these methods, so each bulk-copy operation requests an internal transaction. This does not establish a single transaction spanning all five tables or both server processes.

### Failure and data-retention behavior to investigate

- The Game.Server and Center.Server log managers retain rows in in-memory DataTables until the bulk-copy methods act on them.
- The ItemRecordBussiness methods generally clear their DataTables in finally blocks after the write attempt; the methods return false on failure. Therefore a failed write can still discard the in-memory batch. This is a source-level data-loss risk, not proof of a production incident.
- The five bulk-copy methods suppress or log exceptions rather than propagating them to the timer caller. Some methods only log when the log level is enabled; `LogMoneyDb` suppresses exceptions without logging.
- The periodic save interval is configured independently in Game.Server and Center.Server. The actual deployed interval values and whether timer callbacks overlap require configuration/runtime validation.

### Relationship to CountBussiness

- This confirms ItemRecordBussiness is actively wired into two server-side periodic log pipelines in the source tree.
- It does not establish any call to `CountBussiness.SetConfig` or prove that CountBussiness's injected connection string equals the `countDb` appSetting.
- The count-procedure subsystem and the SqlBulkCopy log subsystem remain separate until a configuration source explicitly links them.

### Confirmed / inferred / unknown

- Confirmed: Game.Server and Center.Server each invoke ItemRecordBussiness from periodic LogMgr.Save pipelines; all five Log_* destinations and their source-column ordinal mappings; use of SqlBulkCopy with UseInternalTransaction.
- Strongly inferred: a SqlBulkCopy exception can lead to loss of the current in-memory batch because the DataTables are cleared in finally blocks even on failure.
- Unknown: the deployed countDb value, actual destination database, exact destination table schemas, runtime save intervals, and whether operational deployment patches change these paths.

### Next investigation

- Match the five Log_* destination schemas to all recovered SQL catalogs and any remaining database artifacts; do not assume they belong to Player34, Game34, or Membership.
- Trace every `CountBussiness` reference and `SetConfig` call separately from the confirmed ItemRecordBussiness path.
- Inspect all timer callback and shutdown paths for ordering, overlap, flush guarantees, and whether unsaved in-memory batches can be lost.
- Re-DDT remains read-only. This section is committed only to AI-KNOWLEDGE.


## Section 59 — Cross-document contradiction audit (2026-12-24)

### Scope and method

- Reviewed the AI-KNOWLEDGE tree inventory and the current entry/system documents, including CURRENT_STATE, PROJECT_INDEX, KNOWLEDGE_RULES, VERSION_POLICY, STATUS_DEFINITIONS, ARCHITECTURE, SPECIAL_FINDINGS, SQL_ITEM_PERSISTENCE, CLIENT_LOGIN_FLOW, MODULE_INDEX, RUNTIME_BOOTSTRAP, and the Sections 47–58 SQL findings.
- Compared repeated claims about backup access/procedure provenance, catalog object counts, item-procedure semantics, login procedure evidence, SQL execution paths, and the two log-persistence pipelines.
- Source code remains pinned to Re-DDT commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`. This audit changes only AI-KNOWLEDGE.

### Confirmed record contradictions / stale statements

1. **SQL backup / procedure extraction wording is inconsistent.**
   - CURRENT_STATE lines 97–102 and SPECIAL_FINDINGS lines 174–196 say that `SP_Users_LoginWeb` and `SP_Users_Active` were recovered by read-only binary inspection of the tracked Player34.bak.
   - CURRENT_STATE line 109, SPECIAL_FINDINGS lines 207–209, and CLIENT_LOGIN_FLOW lines 281–283 explicitly correct that only object-name metadata was visible from the binary-string inspection and that this did not recover procedure bodies.
   - CLIENT_LOGIN_FLOW lines 750 onward records the actual later evidence more carefully: login procedure definitions were obtained from the independent `thurdev/ddtank-reborn` Project_Player34 schema export, with provenance caveats. The Player34 backup blob identity is matched elsewhere in Section 51, but the investigation did not itself extract SQL text directly from the raw .bak bytes.
   - Resolution: treat the claims of direct raw-binary procedure-body extraction in CURRENT_STATE §“Additional SQL authentication findings” and SPECIAL_FINDINGS §“SQL procedure evidence changes the login security assessment” as inaccurate provenance wording. The login SQL body evidence is an external restored-backup export, not direct extraction from raw .bak in this session. Keep its confidence separate from direct Re-DDT C# caller evidence. Do not claim that Db_Membership or Game34 procedure bodies were extracted merely because their backup media headers were inspected.

2. **The item-persistence module is stale relative to Sections 50–51.**
   - `03_MODULES/SQL_ITEM_PERSISTENCE.md` still says its scope does not reconstruct procedure bodies, says no backup was read, and marks all item procedure bodies/table DDL unverified (notably lines 5, 141–150, 251–253, 293–302).
   - CURRENT_STATE Sections 50–51 later record the translated MariaDB derivative and then the matching Player34 restored-backup T-SQL export, including the five item procedures and Sys_Users_Goods DDL. Section 51 explicitly supersedes Section 50's translated-only limitation.
   - Resolution: the older SQL_ITEM_PERSISTENCE.md remains a historical C#-contract note, not the current authority for SQL-side item behavior. Its blanket “procedure bodies/schema unverified” statements are stale for the five Player34 item procedures and Sys_Users_Goods. They remain valid for other databases/objects and for live-deployment equivalence. The C# call contract mismatch (missing `curExp` and `cellLocked`) in Section 51 must remain prominent.

3. **Database module counts contain an arithmetic/catalog conflict.**
   - CURRENT_STATE Section 52 lines 250–253 says Project_Player34 has 8 scalar functions and the aggregate has 16 scalar functions.
   - The later catalog-level parse in CURRENT_STATE lines 466–475 reports Project_Player34=7 scalar functions, Project_Game34=8, Db_Membership=0, total=15; it also says these module counts match the schema-export summary.
   - Resolution: use the later direct catalog `modules` parse as the current count: 510 procedures, 22 views, 15 scalar functions, and 2 table-valued functions. Section 52's Player34 scalar-function count of 8 and aggregate 16 are stale/incorrect and should not be repeated.

4. **Global status text is too broad.**
   - CURRENT_STATE opening status says stored-procedure bodies remain unverified without qualifying the later recovered Player34 item procedures and the external Player34 login-procedure export.
   - Resolution: interpret this as “most procedure bodies and database-side semantics remain unverified”; Player34 item procedures have restored-backup-export evidence, and login procedures have external export evidence with a separate provenance caveat. Do not imply all procedure bodies are unknown, nor imply all 510 procedures have been reconstructed.

5. **Historical item deletion statements require their later correction.**
   - Earlier item-lifecycle notes (for example CURRENT_STATE lines 133 and 188–195, and SQL_ITEM_PERSISTENCE lines 191–193) describe `PlayerInventory.RemoveItem` as a soft-state update or say the SQL meaning is unknown.
   - Section 50's translated procedure and Section 51's SQL Server T-SQL export show that the three-field sentinel `BagType=-1, Place=-1, IsExist=0` enters a physical DELETE branch in `SP_Users_Items_Update`; `SP_Users_Items_Delete` itself is a soft delete.
   - Resolution: for the matching Player34 SQL export, the normal RemoveItem sentinel is intended to hard-delete through Update, while the separate Delete procedure sets IsExist=0. However, the exact Re-DDT C# / Player34 SQL signature mismatch (missing required `curExp` and `cellLocked`) means the corresponding calls are expected to fail parameter binding unless a different deployed schema/build supplies those parameters. Do not describe the intended SQL branch as a verified successful runtime outcome.

### Reviewed areas with no direct contradiction found

- Sections 57–58 agree with the earlier SQL execution-path inventory that CountBussiness uses a separate SqlHelper path and ItemRecordBussiness uses countDb/SqlBulkCopy. No evidence currently links the two connection sources.
- Game.Server's four Log_* bulk-copy destinations and Center.Server's Log_Server path are separate and consistent with the five-table inventory. Their exact physical table definitions and actual target database remain unknown.
- The `BeginExecuteNonQuery` overload distinction in Section 57 is consistent with the source-level execution-path notes: only the overload taking an existing SqlConnection invokes the true asynchronous ADO.NET method; the string/SP-name overload used by CountBussiness is synchronous.
- Source baseline and branch separation remain consistent: Re-DDT source commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`; research changes only on AI-KNOWLEDGE.

### Canonical evidence hierarchy after this audit

- Direct Re-DDT C# source at the pinned commit: authoritative for caller behavior, parameter construction, mappings, and configured call paths.
- Matching Player34 SQL Server definitions/schema from the external restored-backup export: strong database-side evidence for Player34 item procedures/schema; Player34 backup blob identity is matched, but this is not a live-deployment guarantee.
- Login procedure definitions from the external Project_Player34 export: useful SQL-side evidence with provenance explicitly qualified; do not describe them as raw .bak binary extraction.
- Translated MariaDB derivative: corroborative cross-version evidence only; superseded for the five item procedures where Section 51's SQL Server T-SQL export is available.
- Unrecovered Game34/Db_Membership bodies, count procedures, log-table schema, live database state, permissions, and deployment-specific modifications: UNKNOWN until separately evidenced.

### Cleanup actions recorded at the time of this audit

The documentation cleanup was subsequently completed and verified in Section 60. The audit findings above remain as a historical record of what was inconsistent at that point. Re-DDT remains read-only; all cleanup changes were committed only to AI-KNOWLEDGE.


## Section 60 — Cross-document evidence reconciliation (2026-12-24)

### Documentation updates completed

- Updated the opening status to distinguish the Player34 item SQL evidence and external login SQL-export evidence from the still-unreconstructed majority of database modules and the unknown live-deployment state.
- Corrected the login-procedure provenance in CURRENT_STATE and SPECIAL_FINDINGS: the SQL bodies came from the external `thurdev/ddt-reborn` restored-backup export; raw `.bak` binary-string inspection exposed object-name metadata only. The Player34 backup blob identity match supports provenance but does not mean this investigation directly extracted SQL bodies from the backup.
- Corrected the canonical catalog counts to 510 procedures, 22 views, 15 scalar functions, and 2 table-valued functions. The earlier Project_Player34 count of 8 scalar functions / aggregate 16 is superseded by the later direct catalog-module parse recording 7 / aggregate 15.
- Added a supersession banner and updated the item removal interpretation in SQL_ITEM_PERSISTENCE.md. The C# caller queues a three-field sentinel; the exported Player34 Update procedure's matching branch is a physical DELETE, while SP_Users_Items_Delete itself is a soft delete. The C# / SQL parameter mismatch still prevents claiming successful runtime persistence.
- Updated MODULE_INDEX to direct future work toward repository-wide procedure-call reconciliation and safe validation of the external export.
- Reconciled the earlier Section 43 item-removal wording as historical C#-only interpretation, superseded by Section 51's SQL-side evidence.

### Verification boundaries

- The external SQL export remains strong database-side evidence, not proof of the currently deployed database or build.
- The raw Player34 backup has not been independently restored or parsed in this investigation; Game34 and Db_Membership procedure bodies remain unreconstructed here.
- The login-flow document's earlier contradictory sections are explicitly marked as superseded by its later independent-export section; raw-backup extraction provenance is not upgraded.
- No changes were made to Re-DDT or main. The only target remains AI-KNOWLEDGE.

### Next research target

Continue repository-wide SQL call-site reconciliation against the 549 catalogued modules (510 procedures, 22 views, 15 scalar functions, 2 table-valued functions), then prioritize unresolved database contexts: CountBussiness's four count procedures, ItemRecordBussiness's five bulk-copy tables, and Game34 / Db_Membership call sites. Preserve the distinction between external export evidence and live deployment facts.


## Section 61 — SQL logging/count persistence audit (2026-12-24)

Detailed module record: `03_MODULES/SQL_LOG_PERSISTENCE.md`.

### Confirmed source findings

1. **Two distinct write channels.** `CountBussiness` calls four stored procedures through `SqlHelper`; `ItemRecordBussiness` uses SqlBulkCopy for `Log_Item`, `Log_Money`, `Log_Fight`, `Log_DropItem`, and `Log_Server`. Their configuration and transaction paths are separate.
2. **Runtime config gap.** Tracked Road.Service Debug/Release executable configs and Center.Service Debug/Release executable configs do not define `countDb`, although both service processes reach ItemRecordBussiness. The only inspected tracked config containing `countDb` is `GameAdmin/Backup/Web.config`, which is a different application. ItemRecordBussiness constructs SqlBulkCopy before its local try block. This is a high-confidence deployment/configuration defect candidate, not proof of the live process config.
3. **Game record timer not instantiated in GameServer.** `GameServer.InitGlobalTimer` only changes `m_saveRecordTimer` if already non-null; no assignment/construction of that timer exists in the inspected GameServer class. `SaveRecordProc` has no call site in that class, and `GameServer.Stop` disposes the timer if present but does not issue a final SaveRecordProc call.
4. **Center Log_Server producer omission.** CenterServer does create a periodic record timer and calls LogMgr.Save. However, Center.Server's LogMgr increments RegCount from ActivePlayer, then resets it during Save and passes m_LogServer to BulkCopy without creating a DataRow. A scan of all Center.Server C# files found no m_LogServer.Rows.Add call.
5. **Log_Money mapping drift.** The Game LogMgr DataTable has 16 columns. Its 16-value LogMoneyAdd overload supplies Offer and Medal in the reverse order of the DataTable column definitions. ItemRecordBussiness maps only source ordinals 0–14, and several ordinals map to destination columns with different names/semantics; source ordinal 15 is unmapped. The older overload constructs a 15-element array but does not append it to the DataTable.

### Confidence and unknowns

- The C# timer, producer, and ordinal mapping observations are directly source-confirmed at Re-DDT commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.
- Missing `countDb` in tracked service configs creates a high-risk null connection-string path; actual deployment may inject or replace configuration outside the repository.
- Target Log_* table DDL is not yet recovered, so no claim is made about final SQL column types or exact server-side insertion outcome.
- CountBussiness.SetConfig and all four count procedure call sites are not yet fully reconciled. The Road.Service `CountRecord=true` setting alone does not prove the static CountBussiness fields are initialized.
- External code could theoretically populate the public Center m_LogServer DataTable or invoke GameServer.SaveRecordProc; no such tracked call site was found in the inspected modules.

### Next investigation

Trace CountBussiness.SetConfig and its four public method call sites across all projects; recover the exact DDL for the five Log_* tables; reconcile LogMoneyAdd overload callers; inspect runtime configuration provenance; and then map every discovered procedure/table operation to the 549 catalogued database modules. Re-DDT remains read-only; this research is committed only to AI-KNOWLEDGE.


## Section 62 — Missing fourth reporting/count database candidate (2026-12-24)

### Direct catalog cross-check

The external DDTank 4.1 export at `thurdev/ddtank-reborn` commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00` contains only Project_Player34, Project_Game34, and Db_Membership. A direct parse of all three `schema/catalog.json` files confirms that none contains the four CountBussiness procedure names (`Modify_Count_Content`, `SP_Insert_Count_FightInfo`, `SP_Insert_Count_Server`, `SP_Insert_Count_SystemPay`) or the five ItemRecordBussiness destination tables (`Log_Item`, `Log_Money`, `Log_Fight`, `Log_DropItem`, `Log_Server`).

The external `research/db/00-summary.md` also lists three of those four count procedures as missing from the restored catalogs. It omits `Modify_Count_Content` from that missing-name list, but the direct catalog parse confirms it is absent too; treat this as a summary coverage discrepancy.

The three catalogs do contain differently named log/record tables (`Sys_Users_Log`, `Sys_Users_Record`, `Fight_Record`, `Item_Record`, `ItemRecordType`). These are not interchangeable with the C# BulkCopy target names.

### Fourth database lead

- Re-DDT `Database/` contains only Player34.bak, Game34.bak, and Db_Membership.bak; no Db_Count.bak is tracked.
- `GameAdmin/Backup/Web.config` contains a `countDb` connection setting targeting a catalog named `Db_Count`. This is a separate backup ASP.NET app config, not the Road.Service or Center.Service executable config.
- None of the inspected Road.Service / Center.Service runtime configs defines `countDb`.
- The external `thurdev/ddtank-reborn` project has a `Db_Count6600` catalog under its separate 6600-era research tree. This is cross-version context only and cannot establish DDTank 4.1 Db_Count schema. Its catalog has 68 tables / 298 modules and includes `Count_Content`, `Count_FightInfo`, `Count_SystemPay`, `Log_Fight`, `Log_Item`, `Log_Money`, and `Log_Server`; it does not establish the DDTank 4.1 procedure bodies or the missing `Log_DropItem` table.

### Evidence classification

- **Confirmed:** the four procedures and five Log_* table names are absent from the three exported DDTank 4.1 catalogs; the source tree has only three .bak files; a separate backup web config names Db_Count.
- **Reasonable inference:** the CountBussiness and ItemRecordBussiness persistence paths were intended to use a fourth reporting/count database called Db_Count.
- **Unknown:** whether that fourth database existed in the exact DDTank 4.1 deployment, its server/database contents, schema, object definitions, data, and permissions.

### Updated scope

The 549-module count is the total for Project_Player34, Project_Game34, and Db_Membership only. It is not yet the complete SQL object universe referenced by the application. Continue the overall inventory with a fourth-database recovery track for Db_Count.


## Section 63 — 全系統非 SQL 研究範圍擴充與重構研究文件（2026-12-24）

### 來源樹盤點

以固定來源基準 `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924` 的遞迴 Git Tree 重新盤點：
- Tree entries：17,426，GitHub 回報 `truncated=false`。
- 主要副檔名數量：C# `.cs` 2,458；ActionScript `.as` 2,517；PHP `.php` 2,269；`.csproj` 19；`.sln` 9；`.config` 43；Markdown `.md` 57。
- 這些是檔案／目錄盤點結果，不代表語義分析完成。來源樹含 Visual Studio 暫存、編譯輸出、第三方套件、資源與資料檔。
- 主方案 `DDTank 3.0.sln` 列 11 個專案，`Request.sln` 列 5 個專案且有重疊；其他專案不完全包含在這兩個 solution 中。

### 已辨識非 SQL 系統面向

1. **服務端拓樸**：Road.Service host GameServer；Center.Service host CenterServer；Fighting.Service host FightServer。Game 與 Center 使用自訂 TCP peer protocol，Game 與 Fighting 透過另一組 TCP connector 溝通；Center 另有 WCF 服務。
2. **啟動依賴**：GameServer 啟動包含 DB-backed server metadata、腳本編譯／註冊、manager 初始化與 Center 連線；服務啟動順序仍不可直接等同部署操作手冊。
3. **網路協定**：已初步記錄 20-byte header、stream framing、RSA login exchange、Game client 的 8-byte stream transform；這個 transform 不是 TLS。checksum 驗證及 peer identity enforcement 仍需擴大驗證。
4. **登入鏈路**：Flash → Tank.Request → Center credential staging → Game TCP login 已有初步文件；Launcher PHP API 與 Flash main bootstrap 仍有缺口。
5. **客戶端／啟動器／Web**：Source Flash 有大量 ActionScript；Source Launcher 有多個桌面 launcher 與 PHP API；Tank.Request 與 GameAdmin 為 ASP.NET 系統。GameAdmin、PHP 全路由、Tank.Request 全端點尚未完整分析。
6. **腳本／資源／建置**：啟動流程會重新編譯及註冊腳本；Flash 專案宣告的 main application source 未在 tracked tree 找到。多方案、多專案及大量二進位／資源檔需要分別盤點。
7. **重構方向**：新增中文文件 `04_REFACTOR/全系統重構研究.md`，將原系統行為還原與重構提案分開，涵蓋系統分層、設定、排程、日誌、協定、資料存取、Web/API、安全、建置、測試與分階段遷移。

### 證據界線

- Tree 數量與主要專案目錄為直接 Git Tree 證據。
- 服務拓樸、TCP framing、登入鏈路等是既有模組文件所記錄的來源追蹤結論；完整業務狀態機尚未完成。
- PHP／Admin／完整 Flash 資源載入／完整 Fighting 戰鬥流程／部署腳本與可重現建置仍屬待研究，不可標記為已完成。
- `04_REFACTOR/全系統重構研究.md` 的架構分層、Phase 0–5、驗收指標及風險排序均為研究提案，不是已實作方案。
- Re-DDT 與 main 保持唯讀；研究文件只提交至 AI-KNOWLEDGE。

### 下一步研究優先序

1. PHP Launcher API 全路由、桌面 Launcher 的登入／選服／更新呼叫鏈。
2. Tank.Request 全端點與 GameAdmin 權限／資料副作用。
3. Game↔Center 玩家狀態與登入 packet payload。
4. Game↔Fighting 房間建立、開始、停止、結算與獎勵完整狀態機。
5. 全 repo Timer、ThreadPool、Socket、WCF、加密切換與靜態全域狀態盤點。
6. Flash 主入口缺失原因、SWF 載入順序、資源與封包欄位對應。
7. 腳本編譯／事件註冊、專案依賴、第三方 DLL 與可重現建置。
8. 同步持續既有 SQL／C# 呼叫端契約及 Db_Count 追查。


## Section 64 — Launcher PHP API 與桌面 Launcher 追查（2026-12-24）

詳細文件：`03_MODULES/LAUNCHER_API_AUDIT.md`。

### 已證實的來源行為

1. `Source Launcher/api` 是 Composer PHP project，依賴 Illuminate Database／Events／Validation、Carbon、Ramsey UUID。
2. 根目錄可見 13 個 endpoint：login、register、loadchars、playgame、getcash、changepassword、forgotpass、exchange、recharge、chargecallback、rechargemomo、rechargelogs、posterror。
3. `autoload.php` 啟動 PHP session，載入 Composer、config、global 與 models；`global.php` 建立 Eloquent Capsule，預設使用 SQL Server driver。
4. `login.php` 使用 uppercase MD5 查詢會員，成功後讀取 Server_List 並回傳 Play／List／Config XML；Launcher `ServerConfig.Init` 解析這些節點，構成相容契約。
5. `loadchars.php` 先驗證會員，再從 Server_List 取得遊戲 DB 連線資料，直連遊戲 SQL Server 查詢 `Sys_Users_Detail`，回傳 pipe-delimited 角色清單。
6. `playgame.php` 產生 UUID、timestamp、MD5 signature，呼叫目標服 `CreateLogin.aspx`，再回傳 Flash Loading.swf URL；需與 Tank.Request／Center／Game 完整驗證鏈比對。
7. `register.php`、`changepassword.php` 使用 uppercase MD5 密碼格式；`forgotpass.php` 以帳號與電話比對後設定固定密碼並回傳該值。
8. `chargecallback.php` 存在額外固定字串可跳過正常 callback signature 比對的 source branch；callback 再更新會員餘額、VIP 與卡片狀態。
9. `recharge.php`、`rechargemomo.php` 可見 cURL 關閉 TLS peer／host verification 的設定；實際正式環境暴露面未知。
10. `exchange.php` 先扣會員平台餘額，再透過 SOAP/WCF 呼叫 Center 發遊戲幣，屬跨 DB／WCF 分散式副作用。
11. `posterror.php` base64 decode 後直接 append 本機 log file；已檢視方法未見明確 request size limit 或結構化驗證。
12. Launcher `LoginMgr` 將帳號密碼 JSON 序列化後，以內嵌 local key 經 RC4 加密寫入本機檔案；這不是不可逆密碼雜湊。
13. Launcher `ControlMgr` 的多個 HTTP 方法設置全域憑證驗證 callback，對憑證錯誤一律接受，為 source-confirmed TLS validation bypass。
14. Launcher Login POST `DDTStaticFunc.LoginUrl`，`ServerConfig.Init` 解析 XML 的 Play／List／Slide／Config／Update，故新 API 改 JSON 前需有舊 client facade。

### 證據界線與安全處理

- 以上是固定 Re-DDT commit 的 source-level findings；正式部署是否使用相同設定、是否可由外部觸達、是否曾被利用均未知。
- `config.php` 含敏感連線／服務設定，研究文件刻意不複製任何值；若部署曾使用 repo 中的值，應依 incident response 流程輪替。
- 不推定所有 endpoint 都有相同 authentication、session、CSRF、rate limit 或 HTTPS 保護；需逐端點追查。
- `class.account.php` 的完整方法副作用、SQL 交易與 SOAP 呼叫仍未完整盤點。

### 對 Nuxt／SQLite 路線的設計輸入

- 新路線應將 account/auth、server catalog、character read adapter、game launch ticket、payment、wallet ledger、admin audit 分成不同 service。
- Server_List 中公開展示資訊與遊戲 DB credentials 必須拆分；憑證只留在 server-side secret configuration。
- 角色查詢先唯讀 adapter；支付／轉點不得第一階段遷移。
- 新 password hash、reset token、session、callback signature、idempotency 必須採新安全設計，不照搬舊實作。



## Section 65 — Nuxt.js + SQLite 平行重構路線建立（2026-12-24）

### 路線隔離

新增獨立文件目錄 `05_NUXT_SQLITE/`，包含：
- `README.md`：技術基線、目標架構、部署邊界、安全、API、交易、階段與 PoC 驗收。
- `DATA_MODEL.md`：新系統概念資料模型。
- `MIGRATION_MATRIX.md`：舊 Launcher PHP API 到新模組的功能映射與遷移閘門。

這是 AI-KNOWLEDGE 中的平行研究線，不是對 Re-DDT 的修改，也不是已建置的新應用程式。原研究路線仍以「還原原始行為」為主；新路線以「設計可遷移的目標系統」為主。

### 技術決策（初步）

1. Nuxt 4 + TypeScript + Nitro，第一階段以 Node.js 長駐程序及持久化本機磁碟部署。
2. SQLite 先限定在新 Launcher／Web／管理控制面、低至中等寫入量與單機部署。
3. SQLite 只有單一 writer；WAL 改善 reader/writer 並行但不支援多主機共用同一 DB，也不適用網路檔案系統。
4. 每條 connection 明確啟用 foreign keys；WAL、busy timeout、checkpoint、備份與還原均列入 PoC。
5. Nitro 內建 database 目前文件標示 experimental，第一階段不將它當作正式核心依賴。
6. Node `node:sqlite` 目前文件標示 Release Candidate；driver 最終選擇需以 Node LTS 版本、部署平台及 benchmark 決定。成熟 driver（如 better-sqlite3）列為 PoC 候選，但同步 I/O event-loop 阻塞須量測。
7. 若未來需要多主機共用資料庫、高併發寫入或長交易，停止 SQLite 擴張，評估 PostgreSQL／其他 client-server DB。

### 重要架構邊界

- 第一階段不搬 Game／Center／Fighting 即時狀態、戰鬥同步、物品、貨幣與獎勵寫入。
- 舊 SQL Server 先由 anti-corruption adapter 介接；新 UI 不直接依賴舊 DB schema。
- 每個資料域必須指定唯一權威來源；禁止帳號／貨幣／物品任意雙寫。
- 支付先建立 order、callback event、append-only ledger、outbox、idempotency 與 reconciliation；完成帳務權威決策前不接正式入帳。
- 新系統密碼採 Argon2id 等現代 password hashing；舊 MD5 僅可能作短期登入遷移 adapter，不作新密碼儲存。
- 新 session 使用 server-side state 與安全 cookie；game launch ticket 與 Web session 分開，需短效、一次性及防重放。
- Nuxt API route 僅處理 HTTP 邊界；業務 service、SQLite repository、legacy adapter、支付 adapter 分層。

### 證據分類

- **已證實**：舊 PHP API endpoints、Eloquent SQL Server connection、Launcher XML parser、loadchars direct game DB access、playgame CreateLogin call、MD5 password flow、forgotpass fixed reset、callback signature bypass branch、Launcher TLS validation bypass、local RC4 saved password path。
- **官方技術限制**：SQLite single-writer／WAL host constraint／foreign key enforcement；Nitro database experimental；Node SQLite API release-candidate status（以本次查閱文件版本為準）。
- **重構提案**：Nuxt app skeleton、schema、API routes、driver adapter、auth/session、payment ledger、phase plan。尚未建立程式碼或測試。

### 後續

- 先完成 N0 PoC，再決定 driver 與部署拓樸。
- 完成 PHP `class.account.php` method-to-SQL／SOAP mapping，並把實際舊資料契約對應到新 DTO。
- 追查所有 Launcher 變體與 API URL 設定來源。
- 追查 CreateLogin／Center／Game ticket state machine，設計相容性測試。
- 原研究線持續追查 Tank.Request、GameAdmin、Game↔Center、Game↔Fighting、Flash 與 build/deployment，不得因新路線而中止。


## Section 66 — Launcher 帳務方法與憑證日誌風險補充（2026-12-24）

詳細文件：`03_MODULES/LAUNCHER_API_AUDIT.md` Section 7。

### 已證實的來源行為

1. `class.account.php` 的責任包含 session／identity、member profile、game character query、history／payment logs、wallet／VIP、game DB side effects、launcher keys。
2. 已掃描的 PHP endpoint 中，`exchange.php` 呼叫 getPlayerInfoByUserID／removeCoin／log／chargeMoney；`recharge.php`、`chargecallback.php`、`rechargemomo.php` 各自呼叫不同組合的 wallet、log、VIP 方法。
3. `addCoin` 對 Money、MoneyEvent、可選 TotalMoney 分開 increment，未在方法內顯示 transaction；更新結果未逐一檢查仍回傳 true。
4. `removeCoin` decrement Money，方法內未顯示餘額下限條件或 affected-row check，並回傳 true。
5. `addNumberField` 動態欄位 increment，未顯示 affected-row check，並回傳 true。
6. `chargeMoney` 以 Charge_Money 的 COUNT(*) 產生 MD5 ChargeID，再 INSERT；併發時存在 ID collision／race candidate。
7. `updateCoinGame` 先 SELECT 再 UPDATE／INSERT，未顯示交易或唯一衝突處理，最終回傳 true。
8. `logCard` 將 serial 與 passcard 欄位寫入 Log_Card；敏感支付資料保留策略未知。
9. `getUserInfoByField`、`removeMoney` 等方法將欄位名稱插入 SQL identifier，需追查 caller 並建立 allowlist。
10. `Login.cs` 登入 POST 前及失敗回應路徑，將帳號、密碼、key 等資訊交給 AddUpdateLogs 記錄。這是 source-confirmed sensitive credential logging risk。
11. `addItemBag` 的合併／新增流程可見查詢後更新或新增；併發防重與 transaction 保護尚未證實。

### 證據界線

- 以上為固定來源 commit 中方法本體與已掃描 endpoint caller 的直接觀察。
- 外層 transaction、資料庫 trigger／constraint、部署日誌 ACL、日誌輪替與實際產生的 log files 尚未確認。
- 不在知識文件中複製 repo 設定檔內的 credential values 或實際日誌中的密碼／key。
- 若正式環境曾使用這些憑證日誌，需依憑證暴露事件流程處理；是否曾產生日誌及是否外洩未知。

### 新路線影響

Nuxt／SQLite 路線必須以 transaction + append-only ledger + idempotency + outbox 重新設計 wallet/payment；不能照搬目前 addCoin／removeCoin 的回傳語義。完整卡密不得存入新資料庫。新 Launcher 不得記錄密碼、session token 或登入簽章材料。

### 下一步

1. 追查 AddUpdateLogs 的實際落盤位置與錯誤日誌上傳路徑。
2. 完成 class.account 的 method-to-table、transaction、SOAP side effect matrix。
3. 追查 Tank.Request 全端點與 GameAdmin 的認證／授權／副作用。
4. 繼續 Nuxt N0 PoC 的 driver、migration、WAL、備份還原與寫入壓測設計。


## Section 67 — 平行重構研究文件編排與進度地圖（2026-12-24）

### 文件編排調整

Nuxt.js + SQLite 平行研究線改採技術專書式編排，避免每份章節重複放置前言：
- `05_NUXT_SQLITE/FOREWORD.md`：唯一前言，統一說明雙軌研究目的、證據原則、分支隔離與安全邊界。
- `05_NUXT_SQLITE/TABLE_OF_CONTENTS.md`：統一目錄、章節責任、閱讀順序及文件維護規則。
- `05_NUXT_SQLITE/README.md`：第一章，總體架構與技術基線。
- `05_NUXT_SQLITE/DATA_MODEL.md`：第二章，概念資料模型。
- `05_NUXT_SQLITE/MIGRATION_MATRIX.md`：第三章，舊功能遷移映射與閘門。
- `01_ENTRY/START_HERE.md` 與 `03_MODULES/MODULE_INDEX.md` 已加入閱讀入口；根目錄 README 增加研究地圖入口。

已移除 DATA_MODEL 與 MIGRATION_MATRIX 內重複的前言；README 只保留章節必要的路線 metadata，研究背景集中於 FOREWORD。文件存在不代表章節已完成分析或實作驗證。

### map 分支與 RWD 研究地圖

新增獨立 `map` 分支，從 AI-KNOWLEDGE 建立，僅作研究文件進度的視覺化呈現層，不作為研究證據來源，也不回寫原始程式分支。網站包含：
- `index.html`：響應式研究進度地圖，桌面雙軌並列，窄螢幕改為單欄。
- `progress.js`：研究節點、階段、文件 URL 與狀態資料。
- `README.md`：地圖維護及部署說明。
- `.github/workflows/pages.yml`：GitHub Pages 靜態部署 workflow，僅發布網站資產。
- `.nojekyll`：靜態站點設定。

目前節點涵蓋原始逆向研究的專案盤點、啟動／登入／協定、SQL 持久化、待展開子系統，以及 Nuxt／SQLite 的前言、架構、資料模型、遷移矩陣與 N0 PoC。狀態採「持續追查／初步分析／提案草案／待展開／文件已建立」等明確標籤，不以未經證實的百分比推估進度。

### 部署狀態與限制

- `map` 分支與靜態網站原始碼已建立；GitHub Pages workflow 已加入。
- GitHub Pages 是否已在 repository Settings 啟用，尚未由本研究環境確認；故目前只能確認部署設定已備妥，不能宣稱公開網站已上線。
- 啟用方式：Repository Settings → Pages → Build and deployment → Source 選擇 GitHub Actions。啟用後推送 map 分支即可觸發部署。
- 研究狀態更新流程：先更新 AI-KNOWLEDGE 的證據文件，再同步修改 map/progress.js；不允許地圖狀態超越文件證據。

### 分支驗證

- AI-KNOWLEDGE 已更新專書式前言、目錄、閱讀入口與研究地圖入口。
- `map` 分支已建立網站資產與部署 workflow。
- `Re-DDT` 與 `main` 仍指向原始基準 commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`，未修改。


## Section 68 — SQL helper execution semantics and async boundary audit（2026-12-25）

詳細文件：`03_MODULES/SQL_EXECUTION_SEMANTICS.md`。

### 新確認的來源行為

1. `CountBussiness` 呼叫 `SqlHelper.BeginExecuteNonQuery(ConnectionString, procedureName, objectArguments)`，實際選中的是 `SqlHelper.BeginExecuteNonQuery(string, string, params object[])`（`SqlDataProvider/DAL/SqlHelper.cs` lines 467–479）。該 overload 先取得 SP 參數、綁定值，再呼叫同步 `ExecuteNonQuery`；**CountBussiness 這條路徑不是非同步 SQL 執行**。不能只依方法名稱判定非同步。
2. `SqlHelperParameterCache.GetSpParameterSet` 透過 `SqlCommandBuilder.DeriveParameters` 連線讀取 SP 參數（`SqlHelperParameterCache.cs` lines 16–30），預設移除 ReturnValue 參數，再依 connection string + SP name 快取參數陣列。
3. `AssignParameterValues` 要求傳入值數量與衍生參數數量完全相等；不相等會先拋出 `ArgumentException`，SP 尚未執行。缺少 SP 或參數 metadata 讀取失敗也可能在執行前失敗。
4. `CountBussiness` 的四個方法各自 catch `Exception` 並記錄錯誤；不回傳執行結果。底層 `ExecuteNonQuery` 的整數回傳值被丟棄，因此此 API 不會用 affected-row count 或 SP return code 判定業務成功。
5. 此 CountBussiness overload 最終以 null transaction 執行；helper 本身沒有建立 `SqlTransaction`。SP、trigger 或其他 DB-side object 仍可能自行管理交易，現階段未知。
6. 同一個 `SqlHelper` 類別另有 `BeginExecuteNonQuery(SqlConnection, CommandType, string, ...)` overload，才真正呼叫 `SqlCommand.BeginExecuteNonQuery()`；該 wrapper 隨後清除 command parameters，且沒有提供 callback／IAsyncResult／EndExecuteNonQuery API。它與 CountBussiness 使用的 string/string overload 必須分開分析。
7. `Sql_DbObject.RunProcedure` 使用同步 `ExecuteNonQuery`；`Sql_DbObject.BeginRunProcedure` 則啟動 `BeginExecuteNonQuery`，但在同一方法 finally 立即關閉連線，方法內未呼叫 `EndExecuteNonQuery`，也未向呼叫端提供 async result。這是已確認的 source-level async lifecycle hazard；是否有實際 caller 及 runtime 結果仍未知。

### 對 Db_Count 追查的影響

由於 CountBussiness 會在執行前向目標 DB 動態衍生 SP 參數，必須取得權威 DDTank 4.1 Db_Count 或同版本 SQL 匯出，才能驗證四支程序的參數數量、型別、預設值及程序內容。不能以 C# 呼叫參數數量取代 SP 定義，也不能以 6600-era Db_Count6600 代替 4.1 證據。

### 證據分類

- **已證實：** CountBussiness 實際使用同步 overload；參數由資料庫動態衍生；數量不符會在執行前丟出例外；例外只被記錄，呼叫端沒有成功結果；Sql_DbObject 另有同步與非同步兩條不同路徑。
- **未知：** 四支 SP 在部署 DB 中是否存在及其完整定義；SetConfig 與四支公開方法的全 repo caller；非同步 overload 是否被其他 caller 使用；實際部署的 SQL 交易與執行結果。

### 下一步

1. 取得權威 DDTank 4.1 Db_Count 備份、SQL 匯出或部署證據。
2. 逐一確認 CountBussiness.SetConfig 與四支公開方法的全 repo 呼叫端。
3. 追查 `Sql_DbObject.BeginRunProcedure` 及 SqlHelper 真正非同步 overload 的 caller。
4. 將動態衍生的 SP signatures 與權威 SQL 定義逐項比對。
5. 持續擴大 SQL caller ↔ schema ↔ transaction ↔ trigger ↔ permissions 關聯圖。

Re-DDT 與 main 維持唯讀；本節及詳細文件只提交至 AI-KNOWLEDGE。


## Section 69 — CountBussiness runtime configuration cross-check（2026-12-25）

### 已確認的設定檔證據

已透過 Git tree API 完整列舉固定基準 Re-DDT（recursive tree 回傳 truncated=false），並直接讀取下列六個服務設定檔：

- Road.Service/App.config
- Road.Service/bin/Debug/net48/Road.Service.exe.config
- Road.Service/bin/Release/net48/Road.Service.exe.config
- Center.Service/App.config
- Center.Service/bin/Debug/net48/Center.Service.exe.config
- Center.Service/bin/Release/net48/Center.Service.exe.config

六份設定均有 conString 指向 Project_Player34、crosszoneString 指向 Project_Game34；均未出現 countDb、Db_Count 或第三個統計資料庫連線設定。

Road.Service 設定有 CountRecord=true 與 SaveRecordInterval；Center.Service 設定有 SaveRecordInterval。這些旗標／週期設定本身不能證明 CountBussiness 已初始化，也不能證明統計 SP 有執行。

另外，GameAdmin/Backup/Web.config 有 countDb appSetting，catalog 為 Db_Count；目前 GameAdmin/Web.config 未見相同設定。這證實的是一份獨立備份管理網站設定曾明確預期 Db_Count，不代表 Road.Service 或 Center.Service 使用它。

### 證據分類

- **已證實：** 被檢查的 Road／Center 六份設定檔只有 Player34 與 Game34 兩個明確 DB connection key；GameAdmin 備份設定另有 Db_Count。
- **未知：** CountBussiness.SetConfig 的全 repo caller、連線字串是否由其他設定來源注入、GameAdmin/Backup 是否曾部署、Db_Count 是否存在於目標 DDTank 4.1 實際環境。
- **不可推論：** 不得因 Road.Service 設定有 CountRecord=true，就認定 CountBussiness 已被初始化或四支統計 SP 有成功執行。

### 下一步

1. 繼續追查 CountBussiness.SetConfig 與四支公開方法的呼叫端，特別是設定載入與 GameServer 啟動路徑。
2. 追查 GameAdmin/Backup 的專案／部署關係，確認 countDb 設定的實際使用範圍。
3. 尋找同版本 Db_Count 備份、SQL 匯出或部署包；不得用 6600-era schema 代替。
4. 追查 Sql_DbObject.BeginRunProcedure 與真正 async SqlHelper overload 的 caller。

本節只記錄於 AI-KNOWLEDGE；Re-DDT 與 main 維持唯讀。map 只在本節提交確認後同步。


## Section 70 — Cross-repository CountBussiness / Db_Count correlation（2026-12-25）

詳細來源矩陣：`03_MODULES/SQL_CROSS_REPOSITORY_CORRELATION.md`。

### Re-DDT 4.1 新確認的呼叫端

- `Tank.Request/click.aspx.cs` line 96 → `CountBussiness.InsertContentCount`。
- `Game.Server/Packets/Client/MarryRoomCreateHandler.cs` line 75 → `InsertSystemPayCount`。
- `Game.Server/SceneMarryRooms/TankHandle/ContinuationCommand.cs` line 58 → `InsertSystemPayCount`。
- `Game.Server/SceneMarryRooms/TankHandle/HymenealCommand.cs` line 125 → `InsertSystemPayCount`。
- 本輪未確認 `InsertGameInfo`、`InsertServerInfo` 的直接 caller；`CountBussiness.SetConfig` 的 caller 仍未定位。這是本輪檢查範圍的結論，不代表全 repo 已證明不存在。

### Re-DDT 的 countDb 寫入依賴

`Bussiness/ItemRecordBussiness.cs` 五條 SqlBulkCopy 路徑均直接讀取 `ConfigurationManager.AppSettings["countDb"]`，目的表為 `Log_DropItem`、`Log_Fight`、`Log_Item`、`Log_Money`、`Log_Server`。但已檢查的 Road／Center 原始與 Debug／Release 服務設定均沒有 countDb。CenterServer 的週期性 SaveRecordProc → LogMgr.Save → ItemRecordBussiness.LogServerDb 路徑在 source 中存在。SqlBulkCopy 建構子位於各方法本地 try/catch/finally 之前；若 host 沒有外部注入該設定，建構階段可能先失敗，實際 runtime exception 仍未驗證。

### 跨倉庫比對結果

1. `KaraChicken/DDT-web` commit `574bf67d9756b40ce0d481cb8ef051af12a8caa7` 的 Road.Service 與 Center.Service 設定均有 `countDb=Db_Count`；同一版本 `ItemRecordBussiness` 使用該設定寫入相同五種 Log_* 表。這強化 Db_Count 是舊 DDT 系統日誌／統計資料庫的證據，但該 repo 同樣沒有 tracked Db_Count 備份。
2. DDT-web 的 CountBussiness 有相同四支 SP 名稱與 SetConfig setter，但未在其 code-search 結果中找到 SetConfig caller。`countDb` appSetting 直接供 ItemRecordBussiness 使用，不可假設也傳給 CountBussiness.SetConfig。
3. 第三方 `thurdev/ddtank-reborn` commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00` 的 DDT 6600 匯出含 68 張 Db_Count6600 tables、298 modules；三支同名 SP 位於 Project_Game6600，並透過三段式名稱寫入 Db_Count6600 的 Count_FightInfo、Count_Application_Server、Count_SystemPay。這是跨版本架構佐證，不是 4.1 DDL／SP body。

### 證據分類

- **已證實（Re-DDT source）：** 四個直接 caller；ItemRecordBussiness 五個 countDb bulk-copy 目的表；Center log flush source path；服務設定缺少明確 countDb key。
- **跨版本佐證：** DDT-web 有 Road／Center countDb 設定與對應 SqlBulkCopy 程式碼；6600 的 gameplay DB procedures 以三段式名稱寫入獨立 Db_Count。
- **未知：** SetConfig 實際 caller 與傳入值、部署時是否外部注入 countDb、4.1 Db_Count 備份及完整 SQL 物件、實際 runtime 執行結果。

### 下一步

1. 繼續追查 SetConfig 的完整初始化鏈與參數來源。
2. 完成 InsertGameInfo／InsertServerInfo caller inventory。
3. 追查 Center／Game log buffer 的 timer、flush、retry、shutdown 行為。
4. 尋找權威 DDTank 4.1 Db_Count 備份或匯出；不以 DDT-web 或 6600 schema 代替。

本節及詳細文件只提交至 AI-KNOWLEDGE；Re-DDT、main 維持唯讀；map 僅在研究文件確認後同步。


## Section 71 — Public DDTank 4.1 repository and backup provenance expansion（2026-12-25）

### 來源樹與 lineage

本輪擴大比對公開 4.1 repository，並以 GitHub repository metadata、commit SHA、recursive tree 與 blob SHA 區分獨立來源和鏡像：

- [pnkl1999/DDTank41](https://github.com/pnkl1999/DDTank41/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924) 的 main commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924 與本研究 Re-DDT 固定基準完全相同。tracked Database 目錄只有 Db_Membership.bak、Game34.bak、Player34.bak，未見 Db_Count 備份。
- [RenanTHT/DDTank4.1-Full-Sourcer](https://github.com/RenanTHT/DDTank4.1-Full-Sourcer/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924) 是 pnkl1999/DDTank41 的 fork，main 指向相同 commit；不構成獨立資料庫證據。
- [SkelletonX/DDTank4.1](https://github.com/SkelletonX/DDTank4.1/tree/09f8cdb2891ef0b49f44c4d6f68035a728623c00) 的舊版 4.1 lineage，其 main commit 為 09f8cdb2891ef0b49f44c4d6f68035a728623c00。trminhchu/DDTank4.1 與 TDaniloJ/Source-Files-4.1 觀察到相同 commit/tree，故視為同一份鏡像。該 tree 含 Db_Membership_20200702.BAK、Db_Tank41.BAK、Db_Tank_20200702.BAK，未見 Db_Count 備份；同時包含 CountBussiness 與 ItemRecordBussiness 程式碼。
- [leduythuccs/DDTank41-Linux](https://github.com/leduythuccs/DDTank41-Linux/tree/bcafda9e9a50eb105615441eba8221087f8e2d40) 是 pnkl1999/DDTank41 的 fork，固定 commit bcafda9e9a50eb105615441eba8221087f8e2d40。README 表示它由原 SQL Server backups 轉換 MariaDB scripts，並有部分手寫替代程序；作者明確表示這是 AI 協助移植，不應把移植後變更視為 pristine SQL Server 證據。

### Linux port 的 SQL 與部署證據

- Database/mariadb 只含 Project_Player34、Project_Game34、Db_Membership 三庫的 schema/data/routines，未見 Db_Count SQL export。
- deploy/restore-databases.sh 明確只迴圈建立上述三庫，並只對這三庫授權；這是該 Linux port 的部署行為，不足以證明所有 Windows 4.1 發行包都不需要第四庫。
- Linux fork 的 Bussiness/CountBussiness.cs blob SHA e1ab4b2f3296d11e56cde72cb74894090e75ac34 與 Re-DDT 基準完全相同。ItemRecordBussiness.cs 經移植調整後仍以 countDb 寫入 Log_DropItem、Log_Fight、Log_Item、Log_Money、Log_Server。
- Linux Road.Service/App.config 有 CountRecord=true 但沒有 tracked countDb；Center.Service/App.config 也沒有 tracked countDb。兩份設定都引用外部 appSettings.local.config，故不能排除部署者透過未追蹤 local config 注入設定。
- Database/mariadb/routines-report.txt 列出未直接轉換、失敗或手動替代的 SQL 物件，包括動態 SQL、SQL Server backup/database setting 語法、table-valued functions，以及手動提供的 SP_CustomPage。這是 MariaDB port 的轉換限制清單，不是原 SQL Server objects 不存在的證據。

### 證據分級

- **已證實：** Re-DDT 固定 commit 與 pnkl1999 upstream main 完全相同；所檢查的兩組公開 4.1 backup lineage 均只追蹤三個 backup，未追蹤 Db_Count backup；Linux port 只部署三個 DB；Linux CountBussiness blob 與 Re-DDT 相同。
- **強推論：** 多個公開 4.1 發行／來源包存在「count/log C# code，但沒有隨包追蹤 Db_Count backup」的落差；Db_Count 可能另行提供、部署時外部建立，或被公開包省略。這不是對所有 4.1 部署的普遍否定。
- **未知：** 是否存在其他官方／私有／歷史部署包含 Db_Count；Linux external local config 是否注入 countDb；不同 backup lineage 是否屬同一資料庫修訂；轉換失敗項目的原始 SQL Server 定義與 runtime 行為。

詳細來源、SHA、轉換失敗物件與限制見 03_MODULES/SQL_CROSS_REPOSITORY_CORRELATION.md Section 7。

### 下一步

1. 追 pnkl1999/DDTank41 的 Git history/forks，找已刪除或未納入 tracked tree 的 DB 與部署包。
2. 追 Linux port 的 appSettings.local.config 生成路徑與 CountBussiness.SetConfig 全 caller。
3. 逐項比較 MariaDB conversion scripts 與 Re-DDT 三庫 inventory，記錄所有 translation failure/manual replacement。
4. 比較 SkelletonX backup metadata，確認是否與 pnkl1999 backup set 同一 DB revision。
5. 繼續尋找權威 DDTank 4.1 Db_Count 備份或 SQL export；不以 DDT-web、Linux conversion 或 6600 schema 代替。

本節只記錄於 AI-KNOWLEDGE；Re-DDT 與 main 維持唯讀。map 只在研究文件確認後同步。


## Section 72 — Older 4.1 configuration confirms Db_Count deployment dependency（2026-12-25）

### 已確認

在固定 commit 09f8cdb2891ef0b49f44c4d6f68035a728623c00 的 SkelletonX/DDTank4.1 lineage：

- Road.Service/App.config line 46 的 countDb appSetting 明確指定 Db_Count；同檔 AppID=1、SubID=1、ServerID=4、CountRecord=true。
- Center.Service/App.config line 7 也指定 Db_Count。
- Web/web.config line 17 指定 Db_Count。
- Request/Tank.Request/Web.config line 15 指定 Db_Count，但 line 14 的 CountRecord=false，顯示該旗標具 host-specific 行為。
- Source Server/Bussiness/ItemRecordBussiness.cs line 28、64、107、146、186 分別以 countDb 建立 SqlBulkCopy，寫入 Log_DropItem、Log_Fight、Log_Item、Log_Money、Log_Server。
- 該 repository 的 tracked Db 目錄仍只有三個備份：Db_Membership_20200702.BAK、Db_Tank41.BAK、Db_Tank_20200702.BAK，沒有 Db_Count backup。

這是目前找到最明確的 4.1 部署設定證據：至少一份舊 4.1 發行／部署快照在 Road、Center、Web、Request 多個 host 明確配置 Db_Count，且 ItemRecordBussiness 直接消費該設定。它證實這個 source family 將 Db_Count 當成部署依賴，但沒有提供該資料庫的 schema 或 backup。

### SetConfig 仍未解決

CountBussiness.SetConfig 在該 snapshot 的 Source Server/Bussiness/CountBussiness.cs line 129。GitHub code search 查詢 CountBussiness 與 SetConfig 時，結果只顯示兩份 CountBussiness 類別定義與 Insert* 呼叫端，沒有 surfaced SetConfig 呼叫端。這是搜尋索引範圍內的結果，不等於證明不存在 reflection、generated、external 或未索引 caller。

必須區分：
- ItemRecordBussiness 直接讀 ConfigurationManager.AppSettings["countDb"]。
- CountBussiness 使用自己的 static ConnectionString、CountRecord，由 SetConfig 寫入。
- 因此 Road config 有 countDb 與 CountRecord=true，不代表 CountBussiness.SetConfig 已執行。
- Request host 的 CountRecord=false 也說明不同 host 的記錄旗標不可混為一談。

### 證據分級

- **已證實：** 舊 4.1 snapshot 的多份 host config 明確指定 Db_Count；ItemRecordBussiness 使用此設定寫入五張 Log_* 表；同一 repo 沒有 tracked Db_Count backup。
- **強推論：** Db_Count 是該 4.1 source family 的預期部署依賴，但 backup/schema 可能另行發放、由 installer 建立或由管理者外部 provision。
- **未知：** Db_Count 的 schema、資料、SP、view、function、trigger、permission、SQL Agent job；CountBussiness.SetConfig 的實際部署 caller；Db_Count 的原始建立與初始化流程。

歷史設定中的 credentials 不納入研究文件。詳細連結見 SQL_CROSS_REPOSITORY_CORRELATION.md Section 8。

### 下一步

1. 找該舊 4.1 source family 的安裝包、教學影片、發布附件或外部下載，尋找 Db_Count backup/schema。
2. 確認舊版 Road/Center 的 log flush 生命週期，並分別追 ItemRecordBussiness 與 CountBussiness。
3. 追查 SetConfig 是否透過其他 assembly、反射或設定載入器呼叫。
4. 對照此舊 4.1 snapshot 與 pnkl1999/Re-DDT baseline 的程式及資料庫差異，避免混版。

本節只記錄於 AI-KNOWLEDGE；Re-DDT 與 main 維持唯讀。map 只在研究文件確認後同步。


## Section 73 — DDTank 4.1 setup video and operational Wiki located（2026-12-25）

### 影片定位

在 [SkelletonX/DDTank4.1 README](https://github.com/SkelletonX/DDTank4.1/blob/09f8cdb2891ef0b49f44c4d6f68035a728623c00/README.md) 的 Configurando 段落找到 YouTube 連結：
- [DDTank 4.1 Servidor Configurar](https://www.youtube.com/watch?v=zYMC9TeS3Q4)
- 作者／頻道：Guilherme Henrique
- 發布日期：2021-11-10
- 同一連結也出現在 [GitHub Wiki Home](https://github.com/SkelletonX/DDTank4.1/wiki) 的 Configurando DDT 區塊。

這是目前最符合「DDTank 4.1 SQL/IIS/服務啟動教學」描述的影片，但目前只取得 YouTube metadata，沒有 transcript 或可讀取影片畫面；不得宣稱已確認影片內每個步驟、時間戳或實際 connection string。

### 第二個容易混淆的影片

[Wiki Configuração DDTank](https://github.com/SkelletonX/DDTank4.1/wiki/Configura%C3%A7%C3%A3o-DDTank) 另連到 [q1UoG-kd2lc](https://youtu.be/q1UoG-kd2lc)。頁面葡萄牙文說明是先提供一部「base」影片，之後有時間再做使用該 server files 的專屬影片。故不能把 q1UoG-kd2lc 當成特定 DDTank 4.1 source pack 的完整安裝影片。README/Wiki Home 的 zYMC9TeS3Q4 是較強候選。

### Wiki 文字文件

同一 Wiki 有四頁：Home、Configuração DDTank、IIS & PHP、Restaurando o banco de dados DDTank。

- [IIS & PHP](https://github.com/SkelletonX/DDTank4.1/wiki/IIS-%26-PHP)：說明使用 IIS Web Platform Installer 安裝 PHP，並列 PHP 7.4、Microsoft Drivers 5.9 的 sqlsrv_php.dll、CGI。這是 PHP web application 整合，不等於 ASP.NET Request/Flash IIS mapping。
- [Restaurando o banco de dados DDTank](https://github.com/SkelletonX/DDTank4.1/wiki/Restaurando-o-banco-de-dados-DDTank)：SSMS 透過 Device 選取 .bak 還原，並選擇 overwrite existing DB、close existing connections。
- [Configuração DDTank](https://github.com/SkelletonX/DDTank4.1/wiki/Configura%C3%A7%C3%A3o-DDTank)：只有 generic base video 連結，並說 server-files-specific tutorial 尚未完成。

### 另一份詳細文字部署手冊

[AloneInAbyss/ddtank-server-files-remake](https://github.com/AloneInAbyss/ddtank-server-files-remake/tree/fcf67e3f519bf14a7003aa81ea916b8793db57ac) 固定 commit fcf67e3f519bf14a7003aa81ea916b8793db57ac，提供較完整的文字部署指南：
- DOCUMENTACAO.md lines 98–102：SQL restore → IIS → Center.Service → Fighting.Service → Road.Service；Road 會連線前兩者。
- GUIA-SUBIR-SERVIDOR.md lines 32–44：確認 SQL instance 與 SQL authentication。
- 同文件 lines 109–111：Center/Road/Fighting 三份設定檔需對齊。
- lines 202–276：IIS、ASP.NET、應用程式 mapping 和 HTTP smoke tests。
- lines 290–311：Center → Fighting → Road 啟動，以及反向關閉。
- DOCUMENTACAO.md lines 146–151：此 repo 自身只有 Db_Membership、Player34、Game34 三個 backup；README 連的是 Cyrus Team YouTube channel，不是 zYMC9TeS3Q4。

這是另一份衍生工作樹的操作文件，不可直接當成 Re-DDT 原始部署事實；只可當待驗證 checklist。其 optional GameAdmin/Member_GMP DB 也不可與 Db_Count log database 混為一談。

### 證據分級

- **已證實：** SkelletonX README/Wiki Home 的影片連結、影片 metadata 標題/作者/日期；Wiki 的 DB restore、IIS/PHP 說明；另一份衍生 repo 的 SQL/IIS/服務啟動書面順序。
- **強推論：** zYMC9TeS3Q4 最可能是使用者提到的 DDTank 4.1 server setup video。
- **未知：** 影片實際 SQL connection string、IIS virtual directory/application、Center/Fighting/Road 啟動命令與順序、是否建立 Db_Count 或只修改連線設定，以及影片對應的 source/release 版本。

下一步：取得 zYMC9TeS3Q4 字幕或逐格檢視；逐項比對影片中展示的設定與 SkelletonX 固定 commit、Re-DDT 固定基準，不複製任何歷史 credentials。

本節只記錄於 AI-KNOWLEDGE；Re-DDT 與 main 維持唯讀。map 僅同步研究進度。

## Section 74 — DDT-For-JS backend project target-framework inventory（2026-12-25）

### 範圍與基準

本節檢查 `KaraChicken/DDTank41` 的 `main` 與 `DDT-For-JS` 分支中的 root-level C# project files。對照的 15 個 `.csproj` 在兩分支的 Git blob SHA 完全一致，因此本節可用 main 的既有程式設定作為來源基準；這不代表其他所有檔案或 runtime deployment 都已逐一比對。

### 已確認的 Target Framework

| Project | Target Framework |
|---|---|
| Bussiness | net472 |
| Center.Server | net472 |
| Center.Service | net48 |
| Fighting.Server | net472 |
| Fighting.Service | net48 |
| Game.Base | net472 |
| Game.Logic | net472 |
| Game.Server | net472 |
| GameAdmin / AdminGunny | .NET Framework v4.6 |
| Road.Flash | .NET Framework v4.7.2 |
| Road.Service | net48 |
| SqlDataProvider | net472 |
| Tank.Data | .NET Framework v4.8 |
| Tank.Flash / Tank.Flash.Single | .NET Framework v4.6 |
| Tank.Request | .NET Framework v4.7.2 |

其中 SDK-style projects 明確使用 `TargetFramework`；舊式 project files 使用 `TargetFrameworkVersion`。以上版本是 project file 的 target 設定，不等同於實際部署機器安裝的 runtime 版本。

### 初步分類

- 核心 server/shared projects 中，Bussiness、Center.Server、Fighting.Server、Game.Base、Game.Logic、Game.Server、SqlDataProvider 目標為 net472。
- 三個 service host Center.Service、Fighting.Service、Road.Service 目標為 net48。
- Web／client／data surfaces 另有 .NET Framework v4.6、v4.7.2、v4.8 專案，不能與 server host 直接混為同一類。
- `Request.sln` 本身只列入 Bussiness、SqlDataProvider、Tank.Request、Game.Base、Road.Flash；不能把它當成完整 server solution inventory。

### 證據分級

- **已證實：** 上表 15 個專案的 target framework；上述 project files 在 main 與 DDT-For-JS 的 blob SHA 相同。
- **強推論：** DDT-For-JS 目前保留的舊 C# 專案基線具有多種 .NET Framework target，後續統一版本前必須檢查 project reference graph、NuGet dependencies、Windows-only APIs、WCF／ServiceProcess／System.Web 使用及部署需求。
- **未知：** 所有 project/subdirectory 是否已完整納入 inventory；實際生產 runtime patch level；完整建置是否可在現代 SDK／CI 成功；各服務的 Windows-only API 與相依替代成本；統一後端應採 .NET Framework 4.8、現代 .NET 或其他架構。

### 重構意義與限制

此 inventory 只用來建立後端版本統一的 Phase 0 基線。不得僅因 service host 使用 net48 就直接決定新系統也使用 net48；也不得未檢查 WCF、System.Web、Windows Service、GAC／絕對 HintPath 等相依，就直接將所有專案升級至現代 .NET。

DDT-For-JS 已確認的重構順序為：先完成後端版本與執行環境統一，再定義前後端 API／協定與資料契約，然後依實際資料需求反推 SQLite schema。SWF 遊戲本體不重構，使用 Ruffle 執行。

### 下一步

1. 解析所有 solution files 與 project references，確認真正的 backend dependency graph。
2. 搜尋並分類 WCF、Remoting、ServiceProcess、System.Web、System.Configuration、GAC HintPath、P/Invoke、COM、Windows registry 與其他平台相依。
3. 盤點 NuGet packages、版本、已停用／過時套件及建置工具需求。
4. 比較統一至 .NET Framework 4.8 與遷移至受支援現代 .NET 的成本、限制及部署目標；在證據完整前不選定目標版本。
5. 將研究確認結果摘要同步至 DDT-For-JS/Nuxt/DEVELOPMENT_LOG.md。

本節只記錄於 AI-KNOWLEDGE；Re-DDT 與 main 維持唯讀。

## Section 75 — Legacy backend solution graph and framework references（2026-12-25）

### Solution composition

在 main baseline 中找到兩份 solution：

- `DDTank 3.0.sln` 包含 11 個專案：Bussiness、Center.Server、Center.Service、Fighting.Server、Fighting.Service、Game.Base、Game.Logic、Game.Server、Road.Service、SqlDataProvider、Road.Flash。
- `Request.sln` 包含 5 個專案：Bussiness、SqlDataProvider、Tank.Request、Game.Base、Road.Flash。

因此 `Request.sln` 不是完整遊戲 server solution；後端版本統一盤點應以 server solution、request solution、各 web/client project 及其 project references 合併考察。

### 已確認的核心 project references

- Bussiness → Game.Base、SqlDataProvider
- Center.Server → Bussiness、Game.Base、SqlDataProvider
- Center.Service → Bussiness、Center.Server、Game.Base
- Fighting.Server → Bussiness、Game.Base、Game.Logic、SqlDataProvider
- Fighting.Service → Bussiness、Fighting.Server、Game.Base、Game.Logic
- Game.Logic → Bussiness、Game.Base、SqlDataProvider
- Game.Server → Bussiness、Game.Base、Game.Logic、SqlDataProvider
- Road.Service → Bussiness、Game.Base、Game.Logic、Game.Server、SqlDataProvider

### Framework/package reference observations

- Bussiness 的 project file 引用 System.Data、System.Configuration、System.Xml.Linq、System.Xml、System.Runtime.Serialization、System.ServiceModel、System.Core、System.Web；NuGet 包含 log4net 2.0.14、Newtonsoft.Json 13.0.1。
- Center.Server 引用 System.ServiceModel、System.Runtime.Serialization、System.Data、System.Configuration 等 framework assemblies；NuGet 包含 log4net 2.0.14。
- Game.Server 引用 System.ServiceModel、System.Runtime.Serialization、System.Data、System.Configuration 等 framework assemblies；NuGet 包含 log4net 2.0.14、Newtonsoft.Json 13.0.1、protobuf-net 3.0.101。
- Road.Service 引用 System.ServiceProcess、System.Configuration.Install、System.Configuration；NuGet 包含 log4net 2.0.14。
- 其他已檢查 server/shared projects 亦有 System.Configuration、System.Data、System.Xml 等 framework references；protobuf-net 與 Newtonsoft.Json 出現在部分專案。

### 證據分級

- **已證實：** 兩份 solution 的 project membership、上述 project references、project files 中宣告的 framework assembly references 與 NuGet package versions。
- **強推論：** 後端遷移不只是修改 TargetFramework 字串；需評估 shared library 參考方向、WCF API、Windows Service host、System.Web 與 framework-specific configuration／data APIs。
- **未知：** 每個 framework assembly reference 是否在執行路徑中實際使用；完整 WCF contract/hosting 行為；ServiceProcess install/start lifecycle；System.Web 在 Bussiness 中的實際使用範圍；所有 indirect/transitive dependencies；可否以相容層替代。

### 限制

GitHub code search 對本次幾組 WCF／ServiceProcess／System.Web 關鍵字未回傳可用結果，因此本節只記錄 project-file 靜態宣告，不將 assembly reference 等同於已證實 runtime usage。後續需直接檢查 source files 與 hosting code。

### 下一步

1. 檢查 Center.Server、Fighting.Server、Game.Server、Road.Service 的啟動與服務註冊程式，確認 WCF、Windows Service、socket host 等實際 hosting pattern。
2. 從 Bussiness、SqlDataProvider、Game.Base、Game.Logic 中追查 System.Web、System.Configuration、System.Data、System.ServiceModel 的具體呼叫點。
3. 檢查 NuGet restore 與舊式 project build 的可重現性，再比較統一目標版本。
4. 目標版本未選定前不修改 legacy project files；完成研究後才在 DDT-For-JS 建立遷移方案。

本節只記錄於 AI-KNOWLEDGE；Re-DDT 與 main 維持唯讀。


## Section 76 — C# 7.3 project-setting verification on DDT-For-JS（2026-12-25）

### 本輪範圍與結果

- 檢查來源：`KaraChicken/DDTank41` / `DDT-For-JS`，本輪修改後 HEAD 為 `bef9dd5be45a24887ab46c4f2cb8899afaf3f1b5`。
- recursive tree 中共有 19 個 `.csproj`。
- 18 個非 backup 專案屬於主要 solution 或獨立 launcher solution；本輪確認 18/18 均明確設定 `LangVersion=7.3`。
- `GameAdmin/Backup/AdminGunny.csproj` 是唯一未設定 LangVersion 的檔案，目標為 .NET Framework v4.0，且未列入作用中的 `GameAdmin/AdminGunny.sln`；本輪將其標記為 archived backup，不納入 active build scope。
- 本輪修正三個此前漏出的 launcher 專案：Gun321.Client 從 Preview 改為 7.3；GunDaiVietLauncher 與 ZGunLauncher 加入明確 7.3。三份檔案均在修改後重新讀取驗證。
- `DDTank 3.0.sln` 有 11 個 project entries；`Request.sln` 有 5 個。另有 GameAdmin、Road.Flash、Tank.Flash 及三個 launcher 的獨立 solution，不能只建置主 solution 就宣稱所有 active project 已通過。

### 語言版本與 Target Framework 的界線

部分 launcher 仍以 .NET Framework v4.0 為 target。C# 7.3 是編譯器語言版本，Target Framework 決定可用的 framework API；明確設定 LangVersion 不代表較新 API 自動可用，也不代表舊 framework 的 targeting pack／參考組件已可解析。

### 原始碼語法與建置驗證狀態

- 尚未完成 branch-pinned 全部 `.cs` 原始碼掃描。待檢查的 C# 8+ 候選包括 using declaration、`??=`、switch expression、`is not`、nullable reference annotation/directive、async streams、init-only setter、target-typed new。
- 本輪 GitHub code-search probe 未取得可用匹配；空結果不能證明原始碼沒有這些語法。
- `.github/workflows/deploy-nuxt.yml` 只建置 Nuxt：Node.js 22.12、`npm run generate`；沒有 C# build job。
- 本輪未執行 Windows/Roslyn/MSBuild 編譯，故 compiler acceptance、NuGet restore、各 solution Debug/Release build 與 runtime 均未驗證。不得宣稱 C# 7.3 相容性或 build 已完全通過。

### 證據分級

- **已證實：** 19 個 project files 的數量；18 個非 backup 專案明確 LangVersion=7.3；backup project 未設定且不在 active GameAdmin solution；三個 launcher project file 的設定已修正並重新讀取；現有 workflow 不執行 C# build。
- **未知：** 所有 active C# source 是否存在 C# 8+ 語法；實際 Roslyn/MSBuild 工具鏈是否接受所有 project；舊式 .NET Framework reference resolution、NuGet restore、Debug/Release build 及 runtime 行為。
- **不作推論：** 不以 GitHub code-search 空結果視為無高版本語法；不以 project setting 視為編譯通過。

### 變更與下一步

本輪只在 DDT-For-JS 修改三個 launcher `.csproj` 的 LangVersion，提交依序為：
- `72a3399bc00613d813803ebba4f09a15eb2ee5a2`
- `a8d7eb92af7e299ea8952fad61415a86475d83fe`
- `bef9dd5be45a24887ab46c4f2cb8899afaf3f1b5`

詳細紀錄：`06_COMPATIBILITY/CSHARP_7_3_COMPATIBILITY.md`。

下一步：
1. 對 18 個 active projects 的實際 Compile items 做 branch-pinned 全源碼語法掃描。
2. 在具備 Roslyn C# 7.3、MSBuild 與 .NET Framework 4.0–4.8 targeting packs 的 Windows 環境逐一 restore/build 所有 active solutions。
3. 記錄工具鏈版本、命令、退出碼與診斷；修正錯誤時不得擅自提高 LangVersion 或改 TargetFramework。
4. 若 backup project 未重新啟用，持續排除於 active build scope。

本節與詳細報告只提交 AI-KNOWLEDGE；Re-DDT、main 不修改。


## Section 77 — C# 7.3 strict source review: confirmed C# 8 blockers（2026-12-25）

### Source identity and scan scope

- Repository: `KaraChicken/DDTank41`, branch `DDT-For-JS`.
- Pinned source HEAD: `cee3ae703551e6e58d98c5cf796a75f88d18c90e`; tree `2ed1a1583e60c22b41de20acbaffc15e56809c7a`.
- Recursive tree is not truncated and contains 2,458 tracked `.cs` files and 19 `.csproj` files.
- This pass retrieved 26 branch-pinned C# source files and inspected candidate matches with surrounding lines. It is a targeted sample, not a repository-wide scan and not a completed MSBuild Compile-item evaluation.

### Confirmed C# 8.0 constructs

At least 26 C# 8.0 syntax occurrences were confirmed in the sampled source:

- Using declarations (15):
  - `Bussiness/PlayerBussiness.cs`: 4679, 4761, 4799.
  - `Game.Server/GamePlayer.cs`: 1544, 2294, 2940, 3254, 3286, 4245, 4689, 4884, 4965, 5110.
  - `Game.Server/GameServer.cs`: 234, 235.
  - `Game.Server/GameUtils/PlayerEquipInventory.cs`: 577.
  - `Game.Server/GameUtils/PlayerActives.cs`: 367, 584, 598.
- Switch expressions (7):
  - `Game.Server/GamePlayer.cs`: 2383, 2773, 3232.
  - `Game.Logic/PVEGame.cs`: 1181.
  - `Game.Logic/BaseGame.cs`: 1568, 1582, 1602.

The corresponding projects `Bussiness/Bussiness.csproj`, `Game.Server/Game.Server.csproj`, and `Game.Logic/Game.Logic.csproj` explicitly set `LangVersion=7.3` and target `net472`. They are SDK-style projects and the inspected project files do not exclude the cited source files. This is a confirmed source/project language-version conflict; these constructs are not accepted by a C# 7.3 compiler.

### Evidence grading and limitations

- **Confirmed:** at least 22 C# 8.0 constructs in 16 sampled files; three affected projects are explicitly pinned to C# 7.3; exact source locations are recorded in `06_COMPATIBILITY/CSHARP_7_3_COMPATIBILITY.md`.
- **Not established:** total repository-wide blocker count; all effective Compile items across conditional configurations; C# 9+ or other newer constructs outside the sample; actual Roslyn/MSBuild diagnostics; NuGet restore and full build success.
- The earlier project-setting result (18/18 active projects declare LangVersion 7.3) must not be interpreted as source compatibility.
- No C# source was changed and no actual C# build was run in this pass.

### Next step

Continue the branch-pinned syntax audit across the remaining active project source files, first resolving SDK-style default Compile globs and explicit Include/Remove conditions. Then execute actual C# 7.3 builds with the appropriate Roslyn/MSBuild and .NET Framework targeting packs. Keep all research updates in AI-KNOWLEDGE; do not modify Re-DDT or main.


## Section 78 — Responsibility-based C# 7.3 audit: legacy launcher pair（2026-12-25）

### 本輪責任範圍

第一個分區是 `Source Launcher` 下兩個獨立的傳統啟動器專案：

- `Source Launcher/GunDaiVietLauncher/GunDaiVietLauncher.csproj`
- `Source Launcher/ZGunLauncher/ZGunLauncher.csproj`

SDK-style 的 `Source Launcher/Gun321.Client.csproj` 尚未納入本輪結果，另列為下一個子區域；本節不代表整個 Launcher 群組或其他責任區已完成。

### 已證實的專案設定與 Compile 範圍

兩個專案均：
- 目標為 .NET Framework v4.0；
- 明確設定 `LangVersion=7.3`；
- 使用傳統非 SDK-style MSBuild project format（`ToolsVersion=15.0`）；
- 以明確的 Compile Include 列出原始碼，而非依賴 SDK 預設 Compile glob；
- 各包含六個 C# 編譯單元：`Form1.cs`、`Form1.Designer.cs`、`Program.cs`、`Properties/AssemblyInfo.cs`、`Properties/Resources.Designer.cs`、`Properties/Settings.Designer.cs`。

本輪逐一讀取並檢查共 12 個 C# 檔案，沒有確認到 C# 8.0 以上語法。這是針對明確 Compile 清單的源碼層級結果，不是 Roslyn/MSBuild 編譯結果。

### 已證實的結構異常

1. 兩個 csproj 使用相同的 `ProjectGuid`：`{D9A7B33F-0A7E-4CB7-840A-3EF294FB9F88}`。
2. 兩個 `AssemblyInfo.cs` 也使用相同的 COM type-library GUID：`d9a7b33f-0a7e-4cb7-840a-3ef294fb9f88`。
3. 兩份 `AssemblyInfo.cs` 的 AssemblyTitle/AssemblyProduct 均為 `ZGunLauncher`，但其中一個 csproj 的 AssemblyName 是 `GunDaiVietLauncher`。
4. GunDaiVietLauncher 的 `Form1.cs`、`Form1.Designer.cs`、`Program.cs` 使用 `ZGunLauncher` namespace；產生的 Resources/Settings 類別則使用 `GunDaiVietLauncher.Properties`。

重複 ProjectGuid 是已證實的專案識別碼碰撞；但是否在實際建置中造成錯誤，仍取決於兩個專案是否同時載入同一 Solution/建置圖，本輪尚未驗證其 Solution membership 與 MSBuild 實際行為。Namespace/Assembly metadata 不一致也已證實，但不能直接等同 C# 7.3 語法錯誤。

### 證據分級

- **已證實：** 兩專案 target framework、LangVersion、傳統 csproj 格式、各自六個 Compile items、12 個檔案未發現已確認的 C# 8+ 語法，以及上述 ProjectGuid/COM GUID/namespace/assembly metadata 異常。
- **未知：** 兩專案是否同時被任何 active solution 載入；實際 Visual Studio/MSBuild 是否因重複 ProjectGuid 產生衝突；COM 工具是否使用重複 GUID；實際編譯、restore、執行結果。
- **未宣稱：** 整個 Launcher 群組已符合 C# 7.3；兩專案已成功編譯；結構異常可在未檢查 Solution 與封裝方式前直接修改。

### 下一個子區域

接續檢查 `Source Launcher/Gun321.Client.csproj`。該專案為 SDK-style，必須先依 default Compile glob 與明確的 Remove/Update 規則解析有效 Compile 集合，再進行語法審查。此子區域獨立完成後，才與本節合併檢查。

本輪沒有修改 `DDT-For-JS` 的任何 source 或 project file；本研究紀錄只寫入 `AI-KNOWLEDGE`。


## Section 79 — Responsibility-based C# 7.3 audit: Gun321.Client（2026-12-25）

### 本輪範圍

- 專案：`Source Launcher/Gun321.Client.csproj`，SDK-style `Microsoft.NET.Sdk.WindowsDesktop`。
- 專案設定已確認：`TargetFramework=net40`、`LangVersion=7.3`、Windows Forms、x86、允許 unsafe blocks。
- SDK 預設 Compile glob 生效；明確排除 `GunDaiVietLauncher/**`、`ZGunLauncher/**)、`Launcher/Properties/Resources.cs)，SDK 預設排除 `obj/**)。
- branch-pinned recursive tree 中，Source Launcher 底下共有 69 個 C# 路徑。排除兩個獨立傳統啟動器的 12 個 C# 原始碼、3 個 obj 產生的 assembly attributes，以及明確移除的 Launcher/Properties/Resources.cs，推得本專案有 53 個有效 Compile candidates。
- `Gun321.Client.sln` 是獨立 solution，只有 Gun321.Client 一個 project entry；Solution 設定 Debug/Release Any CPU，專案自身 PlatformTarget 為 x86。

53 個 Compile candidates 已按批次抓取與篩查。數量是依 SDK 預設 glob、明確 Remove 及 obj 排除規則推導，尚未在實際 SDK/MSBuild 環境執行 evaluated Compile item 查詢。

### 已確認的 C# 8.0 語法阻擋

在 7 個檔案中確認至少 17 處 C# 8.0 using declarations：

- `Source Launcher/Class2.cs`：第 96 行（1）。
- `Source Launcher/Launcher/Forms/Welcome.cs`：第 92–95 行（4）。
- `Source Launcher/Launcher/Statics/ControlMgr.cs`：第 70、71、87、115、206 行（5）。
- `Source Launcher/Launcher/Statics/DDTStaticFunc.cs`：第 238、288 行（2）。
- `Source Launcher/Launcher/Statics/LoginMgr.cs`：第 51 行（1）。
- `Source Launcher/Launcher/Statics/ServerConfig.cs`：第 119、126 行（2）。
- `Source Launcher/Launcher/Test/TextOnImage.cs`：第 35、42 行（2）。

這些都是 C# 8.0 using declaration，專案卻明確設定 C# 7.3，因此已確認 source/project language-version conflict，預期是 C# 7.3 編譯阻擋。

本輪候選掃描也涵蓋 switch expression、`??=`、nullable directives、async stream markers、`is not`、target-typed new、index-from-end 與 range。這些候選模式未找到其他已確認命中；但 pattern scan 不等同 Roslyn 全語法樹解析，也不涵蓋所有可能的新語法或 API/semantic 相容性。

### 建置與平台觀察

- 專案以 .NET Framework 4.0 為 target，但使用 SDK-style WindowsDesktop project infrastructure。
- 多個本機 DLL 使用相對 HintPath，另有未指定 HintPath 的本機 assembly references；尚未驗證檔案存在、架構、transitive dependencies 及 net40 相容性。
- PackageReference 包含 CircularProgressBar 2.8.0.16、zlib.net 1.0.4；尚未 restore。
- Solution 為 Any CPU 組態，但專案 PlatformTarget=x86；實際執行與部署架構未測試。

### 證據分級

- **已證實：** 專案 target/language 設定、Compile Remove 規則、獨立單專案 Solution、17 處 C# 8 using declaration 及其位置。
- **強推論：** 在強制 C# 7.3 的 compiler 下，這些 using declarations 會阻止專案編譯。
- **未知：** 實際 evaluated Compile 數量、Roslyn/MSBuild diagnostics、WindowsDesktop SDK 對 net40 的建置支援、NuGet restore、本機 HintPath assembly resolution、x86 執行行為。
- **未宣稱：** 專案已成功編譯，或 53 個檔案除了上述 17 處外已被證明全面符合 C# 7.3。

### 待修正項目（本輪未修改）

將 17 處 using declaration 改寫為傳統 C# 7.3 `using (...) { ... }`，並逐一保留原本資源釋放範圍與例外行為；不得提高 LangVersion。修改前先檢查各方法完整上下文，修正後獨立建置 Gun321.Client solution。

本輪未修改 `DDT-For-JS` 的任何 source/project file；研究紀錄只提交至 `AI-KNOWLEDGE`。


## Section 80 — Launcher solution-boundary integration check（2026-12-25）

已逐一讀取三份 launcher solution：

- `Gun321.Client.sln` 只有 Gun321.Client，ProjectGuid 為 `{C80FE21F-C585-44D6-9BB9-3BD395EE8E46}`。
- `GunDaiVietLauncher.sln` 只有 GunDaiVietLauncher，ProjectGuid 為 `{D9A7B33F-0A7E-4CB7-840A-3EF294FB9F88}`。
- `ZGunLauncher.sln` 只有 ZGunLauncher，ProjectGuid 同樣為 `{D9A7B33F-0A7E-4CB7-840A-3EF294FB9F88}`。

因此兩個傳統 launcher 的 ProjectGuid 重複已證實，但目前三份 solution 各自只有一個 project，現有 solution 檔中沒有同一 solution 的重複 ProjectGuid 衝突。未來若建立 aggregate solution 並同時加入兩個傳統 launcher，必須先處理 ProjectGuid 唯一性。兩份 AssemblyInfo 的 COM type-library GUID 重複是另一項獨立 metadata 問題，尚未判定是否需要修改。

此為 solution 結構靜態檢查，未執行 Visual Studio/MSBuild solution load/build。

## Section 81 — Gun321.Client C# 7.3 語法修正紀錄（2026-12-25）

已在 `DDT-For-JS` 將 Gun321.Client 中先前確認的 17 處 C# 8.0 using declarations，逐一改寫為 C# 7.3 傳統 `using (...) { ... }`，涉及七個檔案：`Class2.cs`、`Welcome.cs`、`ControlMgr.cs`、`DDTStaticFunc.cs`、`LoginMgr.cs`、`ServerConfig.cs`、`TextOnImage.cs`（完整路徑及提交 SHA 見 `06_COMPATIBILITY/CSHARP_7_3_COMPATIBILITY.md` Section 81）。

修改時檢查了各資源的作用域與釋放順序；沒有提高 `LangVersion`、沒有變更 `TargetFramework=net40`。更新後重新讀取七個檔案，using declaration 型態掃描命中為 0；重新讀取 csproj，確認 `LangVersion=7.3` 仍維持不變。

**目前狀態：** 已完成已知 17 處語法改寫及靜態複查；尚未執行 Roslyn 完整 C# 7.3 parse、MSBuild rebuild、NuGet restore 或 runtime 測試。因此只能標示為「已修正已知語法阻擋」，不能標示為「專案編譯通過」。

**下一步：** 需要在 Windows 建置環境確認實際 evaluated Compile items，使用 C# 7.3 Roslyn 解析，並以 net40 targeting/reference assemblies 執行獨立 solution rebuild。任何新錯誤均逐項按官方 C# 7.3 與目標框架規則處理，不得藉提高 LangVersion 規避。