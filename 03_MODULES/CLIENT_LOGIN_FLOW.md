# Flash Client Login and Tank.Request Handoff

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Status: SOURCE-TRACED LOGIN PATH WITH EXTERNAL SQL-EXPORT CORROBORATION. The active C# caller path is confirmed; Player34 login procedure bodies are available from the independent restored-backup export in Section 27, but direct raw-backup extraction and live-deployment equivalence remain unverified.

> **Evidence reconciliation:** Sections 16–17 and the earlier “Stored-procedure evidence conflict” note below are historical. Their claim that procedure bodies were extracted directly from raw `Player34.bak` bytes is incorrect provenance. Section 27 records the actual SQL source: the independent `thurdev/ddt-reborn` Project_Player34 export, whose documented restore workflow and matching Player34 backup blob identity support—but do not independently prove—the source lineage.

## 1. Flash TCP connection and login packet

### Socket lifecycle
`Source Flash/src/ddt/manager/SocketManager.as` owns a `road7th.comm.ByteSocket`. Its `connect(ip, port)` delegates to ByteSocket. On socket connect, SocketManager immediately calls `GameSocketOut.sendLogin(PlayerManager.Instance.Account)`.

### Client-side login payload
`GameSocketOut.sendLogin()`:
1. Resets the stream key to the shared initial 8-byte constant.
2. Builds a payload containing a UTC timestamp (7 bytes), a random 8-byte key, and `Account,Password`.
3. RSA-encrypts the payload using `AccountInfo.Key`.
4. Sends a LOGIN packet containing the client build version, desktop type, and encrypted payload.
5. Sets ByteSocket's stream key to the newly generated random 8-byte value for subsequent packets.

`ByteSocket` defaults to encrypted mode and uses the same stateful 8-byte stream transformation pattern as the server-side `StreamProcessor`. The transform is custom protocol obfuscation/encryption, not TLS.

## 2. Game.Server TCP login

### Connection setup
`Game.Server.GameClient` sets `Encryted = true` and `AsyncPostSend = true` in its constructor. It creates its `PacketProcessor` and packet library lazily on the first received packet.

### LOGIN packet handler
`Game.Server.Packets.Client.UserLoginHandler` handles the LOGIN packet:
1. Reads client version and desktop type.
2. For the normal desktop type, decrypts the payload with `WorldMgr.RsaCryptor`.
3. Extracts the random 8-byte stream key from the decrypted payload at byte offset 7.
4. Calls `client.setKey(tempKey)`, synchronizing the stream transform key with Flash.
5. Reads account and password from the payload starting at byte offset 15.
6. Calls `BaseInterface.LoginGame(user, pass, AreaID, ref isFirst)`.
7. On success, creates `GamePlayer`, registers it in Game's `LoginMgr`, and asks the Center connector to approve the player login.

`WorldMgr.Init()` loads the RSA private key from `GameServerConfig.PrivateKey`. The corresponding public key distribution into `AccountInfo.Key` has not yet been traced.

### Center validation
`BaseInterface.LoginGame()` calls `CenterServiceClient.ValidateLoginAndGetID()`. Center's WCF `CenterService.ValidateLoginAndGetID()` compares the supplied account/password with the in-memory player records in Center `LoginMgr`. Thus the Game TCP login is gated by a credential record staged in Center.

## 3. Tank.Request web pre-login

`Tank.Request/Login.ashx.cs` is a separate HTTP pre-login path:
1. Receives request parameter `p`.
2. Decrypts it using the RSA private key configured as `privateKey` in Tank.Request Web.config.
3. Skips the first 7 bytes, decodes UTF-8, and expects four comma-separated fields: name, pwd, newPwd, nickname.
4. The handler contains an unconditional `if (true)`; the previous `PlayerManager.Login(name, pwd)` check is commented out.
5. It calls `BaseInterface.CreateLogin(name, newPwd, ...)`, not with the parsed `pwd`.
6. For an existing player, `BaseInterface.CreateLogin()` calls `PlayerBussiness.LoginGame(...)`, whose inspected SQL call uses stored procedure `SP_Users_LoginWeb` with an empty `@Password` value.
7. If a player record is returned, the handler calls WCF `CenterServiceClient.CreatePlayer(player.ID, name, password, ...)`, staging the supplied `newPwd` in Center's in-memory LoginMgr record.

The exact behavior of `SP_Users_LoginWeb` is unknown because the repository contains only SQL Server backup files, not the stored-procedure source as text. The database procedure may enforce additional rules; this must be verified from a restored database or authoritative SQL scripts.

## 4. Two-stage login interpretation

The source shows two distinct checks:
- HTTP pre-login stages a name/password record in Center and returns a player profile.
- Game TCP login later submits account/password and asks Center WCF to validate that staged record.

This means the unconditional branch in `Login.ashx` is not, by itself, proof that an arbitrary user can enter the game: the subsequent Game TCP login still calls Center validation. However, the web pre-login path does not visibly validate the parsed `pwd`, and it passes `newPwd` into the staging operation. The security properties depend on the missing stored procedure logic, the provenance of the encrypted request, and how `AccountInfo.Password` is populated.

Treat this as a critical authentication-design question. Do not remove or rewrite either stage until the intended launcher/site credential exchange and SQL procedure behavior are understood.

## 5. Additional observations

- `Tank.Request/Global.asax.cs` initializes `PlayerManager` with a configurable timeout, but the inspected Login handler's `PlayerManager.Login` check is commented out.
- `Tank.Request/LoginSelectList.ashx.cs` reads both username and password parameters, but the password value is discarded; it returns login-list data by username. Determine whether this endpoint relies on an upstream authenticated session or is independently exposed.
- The Flash `.actionScriptProperties` declares `Source Flash.as` as the main application, but no tracked `Source Flash.as` file was found anywhere in the scanned Git Tree. The ActionScript project entry source is therefore missing or stale in this repository snapshot.
- The web RSA key and Game RSA key are separately configured. Their key distribution and rotation process still need to be documented.

## 6. Next tracing tasks

1. Trace how the launcher/site creates the HTTP `p` payload and populates `AccountInfo.Key`, `AccountInfo.Account`, and `AccountInfo.Password`.
2. Inspect `SP_Users_LoginWeb` and related SQL procedures from a safely restored database.
3. Trace `CenterService.CreatePlayer`, Center `LoginMgr.CreatePlayer`, and record expiry/removal behavior.
4. Trace Game login approval packet codes between Game and Center after WCF validation.
5. Audit LoginSelectList and other pre-login handlers for authorization/session assumptions.
6. Recover or identify the missing Flash main application source before treating the Flash project as reproducibly buildable.


## 7. Additional pre-login credential staging: CreateLogin.aspx

A second HTTP endpoint populates the `PlayerManager` cache used by the legacy login code:

1. `Tank.Request/CreateLogin.aspx.cs` reads URL parameter `content` (URL-decoded) and optional `site` (lowercased).
2. It calls `BaseInterface.UnEncryptLogin(content, ref result, site)`.
3. `UnEncryptLogin()` chooses `LoginKey_<site>` when configured, otherwise falls back to `LoginKey`. It splits the content on `|` and verifies the fourth field against an MD5 digest of the first three fields concatenated with the selected key. The accepted shape is therefore account, password, timestamp-like field, signature.
4. The function does not parse or validate the timestamp-like field for age, freshness, or replay. It is included in the signed string, but no expiry comparison is present in this method.
5. `CreateLogin.aspx.cs` trims and lowercases account/password, applies `BaseInterface.GetNameBySite()` to the account, then calls `PlayerManager.Add(name, password)`.
6. The original `ValidLoginIP()` gate is present but its call site is commented out. The configured IP allowlist therefore is not enforced by this page's current `Page_Load()` path.

`Tank.Request/Global.asax.cs` calls `PlayerManager.Setup()` at application start. `Setup()` reads `LoginSessionTimeOut` and starts a one-minute cleanup timer; the manager's default field value is 30 minutes before configuration is applied. The timeout only governs entries in this in-memory cache.

## 8. Actual use of PlayerManager in the HTTP login handler

The source clarifies the relationship between `CreateLogin.aspx` and `Login.ashx`:

- `Login.ashx.cs` has the `PlayerManager.Login(name, pwd)` condition commented out and executes `if (true)`.
- It calls `PlayerManager.GetByUserIsFirst(name)` and passes that boolean as `firstValidate` to `BaseInterface.CreateLogin()`.
- On a successful existing-player login (`isFirst == 0`), it calls `PlayerManager.Update(name, newPwd)`. `Update()` changes the cached password and increments `Count`, but returns false if no cache entry exists; the handler does not check that return value.
- On the other branch, it calls `PlayerManager.Remove(name)`.
- Thus the cache's password comparison and timeout are not an active authentication gate in this handler. The cache still influences the `firstValidate` argument and tracks a state/count used by the flow.

## 9. LoginSelectList endpoint

`Tank.Request/LoginSelectList.ashx.cs` reads both `username` and `password`, but discards the decoded password. It queries `PlayerBussiness.GetUserLoginList(username)` and returns non-empty nicknames. No authorization check is visible in this handler itself. Whether an upstream session, network boundary, or other control protects it is unverified.

## 10. Updated security interpretation

Confirmed source observations:
- The `CreateLogin.aspx` IP allowlist check is commented out.
- The signed `content` value is verified with MD5 and a configured shared key, but the timestamp-like field is not checked for freshness in `UnEncryptLogin()`.
- The `Login.ashx` `PlayerManager.Login()` check is commented out; the branch is unconditional.
- `Login.ashx` passes `newPwd`, not the parsed original `pwd`, to `BaseInterface.CreateLogin()`.
- Existing-account lookup uses `SP_Users_LoginWeb`; when no player is returned, the activation path calls `SP_Users_Active` with the supplied `newPwd`.
- The SQL stored-procedure bodies are not present as text in the inspected source tree, so their credential checks and side effects remain unknown.
- Center's `ValidateLoginAndGetID()` compares account/password against its in-memory staged records. The validator itself does not check `LastTime` or consume the credential on success. Separately, `CenterServer.LoginLapseTimerProc()` removes stale `NotLogin` records according to `LoginLapseInterval`; records in other states have their `LastTime` refreshed. Thus a Center-side timeout cleanup exists, although it is not enforced atomically inside the validation method.

Do not classify these observations as a confirmed authentication bypass. The stored-procedure behavior, caller provenance, key custody, deployment boundaries, and any external controls remain unverified. In particular, the lack of timestamp freshness validation creates a replay concern for a captured valid signed request if it remains accepted by the endpoint, but exploitability has not been established.

## 11. Updated next tracing tasks

1. Recover and inspect `SP_Users_LoginWeb`, `SP_Users_Active`, and related stored procedures from a safely restored database.
2. Trace the external caller that creates `CreateLogin.aspx?content=...`, including timestamp generation and transport protection.
3. Trace the launcher/site code that provisions Flash `AccountInfo.Key`, `Account`, and `Password`; the declared Flash application entry source remains absent from this repository snapshot.
4. Determine whether Center has any separate cleanup/expiry path for staged login records and whether `LastTime` is read elsewhere.
5. Verify deployment-level protections for `CreateLogin.aspx` and `LoginSelectList.ashx`.


## 12. Launcher-side account authentication and game launch handoff

The tracked desktop launcher source provides a separate, concrete account-login caller:

- `Source Launcher/Launcher/Forms/Login.cs` lowercases the username and sends a form POST to `DDTStaticFunc.LoginUrl` with fields `u` (username), `p` (the entered password), and `key` (`MD5(username + password + Resources.PublicKey)`). `DDTStaticFunc.Init()` builds `LoginUrl` from the configured host and the `Login` resource path; the checked-in resource currently resolves to the `/Launcher/Client` path. Treat deployment URLs as configuration, not a guarantee of the live endpoint.
- A response accepted by the launcher is parsed by `ServerConfig.Init()` as XML containing server-list and configuration data. The launcher then records the account/password in its in-memory `LoginMgr`.
- When a server is selected, `Source Launcher/Launcher/Forms/ServerList.cs` posts `u`, `p`, `srv`, and the same deterministic MD5-derived `key` to the configured `PlayGame` path. The response is expected to begin with an HTTP URL; the launcher splits it into a Flash movie URL and query-string FlashVars. If a third `?`-separated component is present, it derives an `enterCode` as `MD5(Resources.PublicKey + component)`.
- The resulting URL and FlashVars are passed to the embedded Flash control by `PlayGameInBox`. This establishes the launch handoff, but does not yet reveal the server-side logic that creates the later `Tank.Request` RSA `p` payload or the Flash account password/ticket fields.

### Launcher transport finding

`Source Launcher/Launcher/Statics/ControlMgr.cs` installs a `ServerCertificateValidationCallback` whose callback returns `true` for every certificate before its POST/GET request methods. Therefore the launcher does not authenticate the HTTPS server certificate for these requests. Since the account-login POST includes the raw password and a deterministic MD5-derived value, a network attacker able to interpose on the connection can impersonate the endpoint and potentially capture or alter these credentials. This is a confirmed client-side transport weakness; whether it is exploitable in a particular deployment depends on network position and server-side controls. The code also enables legacy SSL/TLS protocol flags; negotiated protocol behavior depends on the runtime and server.

This launcher API path is distinct from the `Tank.Request/Login.ashx` path already traced. Do not assume the launcher POST directly invokes `CreateLogin.aspx` or that the external API's successful authentication is equivalent to the web pre-login's SQL checks; the server-side `/Launcher/Client` and `/Launcher/Client/PlayGame` handlers have not yet been located in the inspected source.

## 13. Center staged-ticket expiry correction

The earlier observation that `ValidateLoginAndGetID()` does not inspect `LastTime` is still accurate for that method, but it must not be interpreted as absence of expiry. `CenterServer.LoginLapseTimerProc()` runs periodically using `_config.LoginLapseInterval`. For players in `ePlayerState.NotLogin`, it removes the record when `LastTime + LoginLapseInterval` is earlier than the current tick count. For players in other states, it refreshes `LastTime`. The precise interval value is deployment configuration and has not been validated here.

## 14. Updated next tracing tasks

1. Locate server-side handlers for `/Launcher/Client` and `/Launcher/Client/PlayGame`, then map their authentication and ticket-generation logic to Tank.Request and Flash.
2. Trace how `PlayGame` constructs the Flash URL/query fields and how the Flash client transforms those values into the RSA-protected game LOGIN packet.
3. Inspect `SP_Users_LoginWeb`, `SP_Users_Active`, and related SQL procedures from a safely restored database.
4. Verify whether the Center timeout interval and state transitions provide the intended ticket lifetime under concurrent login and reconnect scenarios.


## 15. Launcher PHP API → CreateLogin.aspx → Flash → Tank.Request: bridge confirmed

The previously unresolved launcher server-side bridge is present in the tracked PHP project under `Source Launcher/api/`.

### Launcher account login: `login.php`

- Validates POST fields `u` and `p` for required values, length 4–20, and the configured account-character regex.
- Computes `strtoupper(md5($_POST['p']))` and queries `Mem_Account` by `Email = u` and `Password = computed MD5`.
- On a match, selects active rows from `Server_List` and returns XML containing server list and launcher configuration.
- The launcher also sends a `key` field, but this PHP handler does not read or validate it.
- The query does not include an `IsBan` predicate. Whether bans are enforced elsewhere in this API path is not established by this handler.

### Server selection and ticket staging: `playgame.php`

- Validates `u`, `p`, and numeric `srv`; recomputes the uppercase MD5 password and repeats the `Mem_Account` lookup.
- The submitted `key` field is not read or validated in this handler either.
- Loads the selected `Server_List` row, creates a UUID, and uses its uppercase form as `keyrand`.
- Builds a signed `content` value with four pipe-separated fields: account, uppercase UUID, current Unix timestamp, and `MD5(account + UUID + timestamp + KEY_REQUEST)`.
- Calls that server's configured `LinkRequest` at `CreateLogin.aspx?content=...`.
- If the response is exactly `0` after trimming, returns the configured Flash host's `Loading.swf` URL with query fields `user`, `key` (the UUID), `v=104`, `rand=92386938`, and `config` (the server's `LinkConfig`). Otherwise it returns an error.
- This confirms the bridge: PHP `playgame.php` → per-server `CreateLogin.aspx` → `PlayerManager.Add(account, UUID)` → Flash launch URL. The earlier uncertainty about the external caller of `CreateLogin.aspx` is resolved for this launcher path.

### Flash HTTP login: `LoginStateView.creatLoginLoader()`

The tracked Flash source confirms the next request:

- Generates a six-character lowercase random string as `newPwd`.
- Builds an RSA plaintext byte array containing a UTC date/time prefix followed by `Account,Password,newPwd,nickname`.
- Encrypts that byte array with the Flash account RSA key.
- Posts the ciphertext as `p` to `PathManager.solveRequestPath("Login.ashx")`, along with client version, configured site, and player `rid`. The request helper also supplies `selfid` and `key = MD5(Account.Password)`.
- Sets `LoginAnalyzer.tempPassword = newPwd`; on successful XML login response, `LoginAnalyzer` stores that value as `PlayerManager.Instance.Account.Password`.
- This is the source-confirmed meaning of the temporary password used by the later Game TCP LOGIN: it is generated client-side for the HTTP login and then becomes the password submitted to the Game Server.

The precise code that initially constructs `AccountInfo` from the `Loading.swf` query parameters and provisions its RSA public key is still not located. The declared Flash main application source remains absent from this repository snapshot.

### Security and integration observations

- Both PHP `login.php` and `playgame.php` ignore the launcher-supplied `key` parameter. The effective account check in these handlers is the database password comparison.
- `playgame.php` constructs the signed `CreateLogin.aspx` request using a shared `KEY_REQUEST` configured in the PHP source. The value itself is deliberately not reproduced in this knowledge document.
- The timestamp is included in the signature, and `CreateLogin.aspx` verifies that signature, but the inspected `UnEncryptLogin()` does not enforce timestamp freshness. Thus the signed request is integrity-checked with a shared key but is not demonstrably time-bounded by that method.
- The PHP configuration file contains hard-coded database credentials and integration secrets. Since the repository is public, treat any real values as exposed and rotate them; do not copy them into documentation or logs.
- The PHP handlers' account queries do not visibly filter banned accounts. Confirm whether a separate authorization layer or database policy enforces bans before classifying this as an access-control defect.

Do not infer that the missing `Loading.swf` bootstrap source is understood: the launch URL contract and the later Flash HTTP login are now traced, but the code connecting URL parameters to `AccountInfo` and its RSA key remains unverified.


## 16. SQL authentication procedure contract: caller-side facts and backup limitation

The C# caller-side parameter contract is now confirmed from `Bussiness/PlayerBussiness.cs`:

- The web-login overload calls `SP_Users_LoginWeb` with `@UserName`, an explicitly empty `@Password`, `@FirstValidate`, and `@Nickname`. It reads `IsFirst`, `IsExist`, and `ForbidDate` from the first returned row and builds `PlayerInfo`.
- The active-player path calls `SP_Users_Active` with `@UserName`, `@PassWord` (the value supplied by `BaseInterface.CreateLogin`, which is the Flash-generated temporary password in the tracked HTTP flow), `@Sex`, `@ActiveIP`, `@Site`, player-stat/style fields, output `@UserID`, and a return-value parameter `@Result`.
- A separate `PlayerBussiness.LoginGame(username,password)` overload calls `SP_Users_Login` with the actual username and password. The inspected `BaseInterface.CreateLogin()` path does not call this overload.

This establishes a significant distinction: the presence of `SP_Users_Login` does not prove that the tracked `Login.ashx` path validates the user's original password. At the time this section was written, the SQL bodies had not yet been obtained; Section 27 later supplies external-export definitions for `SP_Users_LoginWeb` and `SP_Users_Active`, with provenance caveats.

### Backup inspection status

The repository tree contains three database backups: `Database/Db_Membership.bak`, `Database/Game34.bak`, and `Database/Player34.bak`. No tracked `.sql`, `.dacpac`, or `.bacpac` scripts/artifacts were found in the Re-DDT source tree. This earlier source-only inspection could not read the binary backup bodies. Later work matched the Player34 backup blob identity and obtained its SQL procedure definitions from an external restored-backup export; this investigation still did not directly restore or parse the raw `.bak` bytes.

This was the correct restriction before the later external-export evidence in Section 27. Do not treat procedure names alone as behavioral evidence. The remaining validation step is to independently restore/inspect the raw backup in an isolated environment and compare it with the external export; never restore over a live game database.


## 16. Historical SQL authentication procedure note — provenance corrected by Section 27

The following procedure-body descriptions are retained as historical analysis, but their original claim that the SQL text was recovered by direct read-only binary inspection of `Database/Player34.bak` is incorrect. The actual source is the independent `thurdev/ddt-reborn` Project_Player34 restored-backup export, documented in Section 27. The Player34 backup blob identity matches the Re-DDT baseline, but this investigation did not directly extract procedure bodies from raw backup bytes.

### `SP_Users_LoginWeb`

The procedure body establishes the following:

- It selects the player row from `Sys_Users_Detail` by `UserName=@UserName AND NickName=@NickName`.
- It declares `@FirstValidate`, but the recovered procedure body never references it.
- It does not compare the supplied password with the stored password.
- For a normal existing row where `@isExist` is true, it updates `Sys_Users_Detail.PassWord = @PassWord` and refreshes login/date counters.
- For a row where `@isExist=0`, it only updates the row and sets `IsExist=1` when `datediff(ss,getdate(),@forbidDate)<0` (the forbid date is in the past). If the forbid date is still in the future, it does not perform that update.
- It returns the matching row from `V_Sys_Users_Detail` after the update logic.

The C# caller `PlayerBussiness.LoginGame(username, ref ...)` passes a literal empty string for `@Password`, regardless of the original password parsed by `Tank.Request/Login.ashx`. Consequently, on the ordinary existing-player branch, this login path writes an empty string into the player database's `PassWord` column. The password parameter is not an authentication check in this procedure.

### `SP_Users_Active`

The recovered procedure body establishes:

- It first counts rows in `Sys_Users_Detail` for the supplied `UserName`.
- If any row already exists for that account, it returns 1 and does not insert another player row.
- Otherwise, it inserts a new `Sys_Users_Detail` row using the supplied `UserName` and `PassWord`, with an empty nickname, and creates associated `Sys_Users_Fight`, `Sys_VIP_Info`, `Sys_Users_Texp`, and `DailyLogList` records in a transaction.
- The procedure itself does not authenticate an existing account's old password; its account-existence test only prevents duplicate activation.

### Combined interpretation of the HTTP login path

The source chain is now substantially clearer:

1. `Login.ashx` decrypts the RSA payload and parses `name`, `pwd`, `newPwd`, and `nickname`.
2. The original `PlayerManager.Login(name,pwd)` check is commented out; execution is unconditional.
3. `BaseInterface.CreateLogin(name,newPwd,...)` passes `newPwd` to the business layer; the parsed `pwd` is not passed.
4. `PlayerBussiness.LoginGame(...)` calls `SP_Users_LoginWeb` with `@Password=""`; the procedure does not compare a password and does not use `@FirstValidate`.
5. If a matching player row is returned and the account is not currently forbidden, `BaseInterface.CreateLogin()` stages `name/newPwd` in Center via `CreatePlayer()`.
6. Game TCP LOGIN later validates the submitted `name/newPwd` against that Center staged record.

This is a confirmed source-level absence of original-password authentication in the inspected `Tank.Request/Login.ashx` path. It is a critical authentication vulnerability candidate: if the endpoint is reachable by an untrusted caller and the RSA public key needed to construct `p` is available to that caller (as is typical for client-side RSA encryption), the caller may be able to select a new temporary password for a known account/nickname and stage it in Center. Whether this can be exploited in a deployment still depends on endpoint exposure, RSA key provisioning, network controls, and any upstream authorization not represented in this handler.

Do not confuse the separate PHP launcher check with this HTTP handler: `Source Launcher/api/playgame.php` validates the account password against `Mem_Account` before calling `CreateLogin.aspx` to populate the PlayerManager cache, but `Login.ashx` does not visibly require proof that the same authenticated launcher session initiated the later RSA request. The cache password check is commented out and `@FirstValidate` is unused in the recovered SQL procedure.

### Remaining database caveats

- `SP_Users_LoginWeb` and `SP_Users_Active` definitions are present in the external restored-backup export documented in Section 27. The raw backup has not been independently restored or parsed in this investigation. Runtime database compatibility, triggers, permissions, and other database-level controls remain unverified.
- `SP_Users_Login` is a separate procedure used by another C# overload; it is not the procedure called by the traced `CreateLogin()` HTTP pre-login path. Its full definition and call-site relevance remain to be examined.
- `Db_Membership.bak` and `Game34.bak` were identified as SQL Server full-database backups by their media headers; their relevant schema/procedures have not yet been extracted.


## 16. Flash bootstrap boundary narrowed

Additional ActionScript tracing establishes the responsibilities on either side of the missing application entry point:

- `ddt.data.AccountInfo` is a simple holder for `Account`, `Password`, and an RSA `Key`.
- `PlayerManager.setup(AccountInfo)` stores the supplied object as its private account state; the public `Account` getter returns that same object.
- `ConfigParaser.paras(XML, LoaderInfo, param3)` reads the Flash URL parameter `site`, parses the XML configuration and initializes `PathManager`. It does not read the launcher's `user` or `key` URL parameters and does not create `AccountInfo`.
- `StartupResourceLoader.creatServerConfigLoader()` loads `ServerConfig.xml` and passes it to `ServerConfigAnalyz`; this is configuration loading, not the missing account bootstrap.
- `LoginStateView.creatLoginLoader()` consumes the already-initialized `PlayerManager.Instance.Account`. It writes UTC date components, then `Account,Password,newPwd,nickname`, encrypts with `AccountInfo.Key`, and posts to `Login.ashx`.

The tracked source therefore confirms the data structure and downstream use, but does not identify the code that maps the launch URL parameters into `AccountInfo` or supplies its RSA public key. Because the declared Flash main application source is absent from this repository snapshot, this is still an unresolved bootstrap boundary, not evidence that the URL parameters are unused at runtime.

## 17. SQL backup artifact check

The recursive source tree contains three SQL Server backup files: `Db_Membership.bak`, `Game34.bak`, and `Player34.bak`. A binary-string inspection of `Player34.bak` confirms that object-name metadata includes `SP_Users_LoginWeb`, `SP_Users_Active`, and `SP_Users_Login`. This does not expose or validate their procedure bodies. No standalone `.sql` scripts for these procedures were found in the tracked tree. Their procedure bodies are documented in Section 27 from the external restored-backup export; direct raw-backup extraction and live-deployment equivalence remain UNVERIFIED.


## 18. Source re-verification: web pre-login credential flow (2026-12-23)

Re-verified directly against the immutable `Re-DDT` source commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`. This section records caller-side facts only and does not assume stored-procedure behavior.

### Verified source facts

- `Tank.Request/Login.ashx.cs`, lines 39-58: decrypts request parameter `p`, decodes bytes after the 7-byte prefix, splits the plaintext into four comma-separated values, and assigns them to `name`, `pwd`, `newPwd`, and `nickname`.
- `Tank.Request/Login.ashx.cs`, lines 59-68: both visible `PlayerManager.Login(name, pwd)` checks are commented out; the active branch is `if(true)`; the handler calls `inter.CreateLogin(..., name, newPwd, ...)`. Therefore the parsed original `pwd` is not passed into this call.
- `Bussiness/Interface/BaseInterface.cs`, lines 155-188: `CreateLogin` calls the `PlayerBussiness.LoginGame` overload that takes `username`, state references, `firstValidate`, and `nickname`; if that returns null, it calls `ActivePlayer(..., name, password, ...)`; for a returned player, it calls Center `CreatePlayer(player.ID, name, password, isFirst == 0)`. In this call chain, `password` is the handler's `newPwd`.
- `Bussiness/PlayerBussiness.cs`, lines 4072-4084: the web-login overload passes an explicit empty string for SQL parameter `@Password` and calls `SP_Users_LoginWeb`. It reads `IsFirst`, `IsExist`, and `ForbidDate` from the returned row.
- `Bussiness/PlayerBussiness.cs`, lines 4039-4060: a separate overload calls `SP_Users_Login` with the caller-supplied `username` and `password`. This proves a distinct password-taking call path exists; it does not prove that the tracked `Login.ashx` pre-login handler uses it.
- `Center.Server/CenterService.cs`, lines 58-72: `CreatePlayer` builds a Center `Player` record containing the supplied ID, name, password, and first-login flag, then passes it to `LoginMgr.CreatePlayer`.
- `Center.Server/CenterService.cs`, lines 269-290: `ValidateLoginAndGetID` iterates Center's staged player records and compares both name and password for equality before returning the player ID and first-login flag.
- `Center.Server/LoginMgr.cs`, lines 13-37: `CreatePlayer` timestamps the record and inserts/replaces it in the in-memory dictionary; a same-name existing record may be removed/replaced.

### Interpretation bounded by the source

The inspected HTTP pre-login path does not visibly compare the parsed original `pwd`. Instead, it uses `newPwd` as the password supplied to the player-creation/login business flow and as the credential staged in Center. The later Game-side Center validation checks the staged name/password pair. Thus Center validation confirms possession of the staged temporary credential, not independently the user's original account password.

This is a confirmed source-level property of the inspected path. Whether an untrusted caller can reach and successfully exercise the path remains a deployment/external-authorization question; do not label the whole deployment exploitable without that evidence.

### Stored-procedure evidence conflict — resolved as a provenance correction

The apparent conflict arose because an earlier section incorrectly described the SQL procedure bodies as directly extracted from raw `Player34.bak` bytes, while Section 17 correctly stated that binary-string inspection exposed object-name metadata only. Section 27 later documented the actual source: the independent `thurdev/ddt-reborn` Project_Player34 restored-backup export. Thus the procedure behavior is supported by external SQL text, but the direct raw-backup extraction claim is withdrawn. The C# caller facts remain independently source-confirmed; direct raw-backup validation and live-deployment equivalence remain open.

### Next investigation

1. Compare the Section 27 external-export definitions for `SP_Users_LoginWeb`, `SP_Users_Active`, and `SP_Users_Login` against an independently restored copy of the raw Player34 backup when a safe SQL Server environment is available.
2. Trace every call site of the password-taking `PlayerBussiness.LoginGame(username, password)` overload and determine whether any active web pre-login route uses it.
3. Continue tracing the missing Flash bootstrap that supplies `AccountInfo.Account`, `AccountInfo.Password`, and `AccountInfo.Key`.
4. Verify endpoint exposure and any upstream authentication/session boundary for `Login.ashx`; source code alone does not establish deployment reachability.


## 19. Flash account bootstrap located in DDT.as (2026-12-24)

The previous unresolved bootstrap boundary is now partially resolved by source inspection at the same immutable `Re-DDT` commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.

### Verified initialization chain

- `Source Flash/src/ddt/DDT.as`, method `lunch(...)`: receives `param2` and `param3`, assigns them to instance fields `_user` and `_pass`, then calls `setup()`. It also calls `ConfigParaser.paras(...)` with stage `loaderInfo` and `_user`.
- `DDT.startLoad(...)` is a second initialization entry on the class: it likewise assigns `param2` to `_user`, `param3` to `_pass`, parses configuration, then calls `setup()`.
- `DDT.setup()`: if `_user` is empty, it redirects to the login path. Otherwise it creates `new AccountInfo()`, assigns `Account = _user`, `Password = _pass`, and assigns `Key = CrytoUtils.generateRsaKey(_loc1_, _loc2_)`; then it calls `PlayerManager.Instance.setup(accountInfo)`.
- The RSA modulus string is hard-coded in `DDT.setup()` as `zRSdzFcnZjOCxDMkWUbuRgiOZIQlk7frZMhElQ0a7VqZI9VgU3+lwo0ghZLU3Gg63kOY2UyJ5vFpQdwJUQydsF337ZAUJz4rwGRt/MNL70wm71nGfmdPv4ING+DyJ3ZxFawwE1zSMjMOqQtY4IV8his/HlgXuUfIHVDK87nMNLc=`; the exponent string is `AQAB`.
- `Source Flash/src/ddt/utils/CrytoUtils.as`: `generateRsaKey` Base64-decodes both strings, converts them to BigInteger values, and creates an `RSAKey`. `rsaEncry4` encrypts the supplied ByteArray with that key and Base64-encodes the result.
- `Source Flash/src/ddt/manager/PlayerManager.as`: `setup(AccountInfo)` stores the object in `_account`; its `Account` getter returns the same object.
- `Source Flash/src/login/LoginStateView.as`: consumes `PlayerManager.Instance.Account`, writes UTC date components followed by account, password, a generated six-character temporary password, and nickname into the request payload; encrypts it with `AccountInfo.Key`; posts it to `Login.ashx`.
- `Source Flash/src/ddt/data/analyze/LoginAnalyzer.as`: after a successful HTTP response, replaces `PlayerManager.Instance.Account.Password` with the temporary password. This matches the subsequent staged Center credential model documented in section 18.

### What is and is not resolved

The source location that constructs `AccountInfo` and assigns its RSA public key is now identified: `DDT.setup()`. The key is embedded in the Flash source, rather than being parsed by `ConfigParaser` or `ServerConfigAnalyz`.

The upstream caller that invokes `DDT.lunch()` or `DDT.startLoad()` and supplies the original `param2`/`param3` values is not yet identified. Therefore the source confirms where the values are stored and how they are used, but not the full upstream browser/loader handoff or the origin/authenticity of those values.

`ConfigParaser.paras()` reads the Flash loader parameter `site` and parses site/path configuration; it does not initialize `AccountInfo` or set the RSA key. `StartupResourceLoader` loads server configuration and other resources after the account object has been set up; it is not the account bootstrap.

### Next investigation

1. Identify the caller of `DDT.lunch()` / `DDT.startLoad()` and trace where `param2` (username) and `param3` (password) originate, including the Loading SWF and browser embed/ExternalInterface boundary.
2. Trace `PlayerManager.GetByUserIsFirst(name)` and the source of `newPwd` / login response handling end-to-end, ensuring the client/server password state transition is accurately represented.
3. Separately recover the actual stored-procedure bodies from the SQL backups; the C# parameter contracts do not establish SQL-side authentication rules.


## 20. Tank.Flash website login → Loading.swf handoff (2026-12-24)

This section traces the legacy browser login route in the immutable `Re-DDT` source commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`. It identifies the URL contract supplied to the compiled Flash loader, but does not claim to have recovered the loader's internal ActionScript.

### Browser credential submission

- `Tank.Flash/index.htm` collects username and plaintext password in the login form. Its `getquerystring()` computes `MD5(password)` in JavaScript and sends `username` and that MD5 value to `checkuser.ashx`.
- `Tank.Flash/checkuser.ashx.cs` calls `MemberShipBussiness.CheckUsername(SiteTitle, username, password)`. On success it stores the username and MD5 password in ASP.NET Session, calls `LoadingManager.Add(username, password)`, and returns `ok`. A separate GameAdmin membership check can also create the same session/cache state with the admin flag set.
- The success callback in `index.htm` navigates to `loading.htm`.

### Intermediate page and server-issued game credential

- `Tank.Flash/loading.htm` performs a GET to `LoginGame.aspx`. If the response is not `0`, it creates a full-window iframe whose `src` is the returned URL. If the response is `0`, it returns to `index.htm?open=self`.
- `Tank.Flash/LoginGame.aspx.cs` reads the username and password from Session and checks `LoadingManager.Login(sessionUsername, sessionPassword)`.
- It then generates a fresh GUID string as `password`, obtains the configured login key, and computes `v = MD5(name + password + time + key)`.
- It calls the configured `BaseInterface.LoginUrl` with `content = name|password|srv|login|time|v`. In the checked-in `Tank.Flash/Web.config`, this URL points to `http://127.0.0.1/request/CreateLogin.aspx`.
- When that request returns exactly `0`, the page responds with `FlashUrl?user=<name>&key=<GUID uppercased>`. The checked-in `FlashUrl` is `http://127.0.0.1/playgame.aspx`.

### Flash embedding and URL parameters

- `Tank.Flash/playgame.aspx.cs` reads `Request["user"]` and `Request["key"]`, requires both to be non-empty, and checks `LoadingManager.Login(Request["user"], Session["password"])`. It then sets the Flash movie query string to `user=<user>&key=<key>`; the optional `editby` value is passed separately as FlashVars.
- `Tank.Flash/playgame.aspx` embeds `<FlashSite>Loading.swf?<Content>&config=<FlashConfig>` and supplies the `editby` FlashVars. In the checked-in configuration, FlashSite is `http://127.0.0.1/flash/` and FlashConfig is `http://127.0.0.1/flash/config.xml`.
- The tree also contains compiled `Source Flash/FlashSV1/Loading.swf` and `DDT_Loading.swf`. Their binary internals have not been decompiled in this investigation.

### Relationship to DDT.as — bounded conclusion

The web source proves that the compiled `Loading.swf` is launched with URL parameters named `user` and `key`, where `key` is a server-generated GUID ticket. Separately, `Source Flash/src/ddt/DDT.as` proves that `DDT.lunch(param1,param2,param3,...)` stores `param2` as `_user` and `param3` as `_pass`, then uses them to initialize `AccountInfo.Account` and `AccountInfo.Password`.

It is strongly suggestive that the Loading SWF maps the `user` and `key` query parameters into those two DDT arguments, but the mapping is NOT YET DIRECTLY VERIFIED because the compiled SWF's caller/loader code has not been decompiled and the tracked source does not include the relevant Loading entry class. Do not state that `param3` is definitively the URL `key` until that binary handoff is inspected.

### Important distinction from the separate launcher

This `Tank.Flash/index.htm` → `LoginGame.aspx` route is distinct from the Windows launcher/PHP route documented in section 15. Both routes stage a server-issued credential through `CreateLogin.aspx` and then launch Flash, but they use different upstream authentication code and must not be merged into one assumed flow.



### Separate legacy `index.aspx` entry point

`Tank.Flash/index.aspx` is not the same path as the interactive `index.htm` login flow above. Its markup embeds `Loading.swf` directly without a query string or FlashVars. Its code-behind sets a private `Content` property to the literal `kenken|123456`, but the inspected markup does not render that property into the SWF URL. Treat this page as a separate legacy/test entry point; it does not establish the `DDT.lunch()` argument mapping.

### Next investigation

1. Decompile `Source Flash/FlashSV1/Loading.swf` and `DDT_Loading.swf` read-only; identify the document class and exact code that reads `user` / `key`, constructs or loads the DDT application, and calls `DDT.lunch()` or `startLoad()`.
2. Compare the two SWFs to determine whether one is the bootstrap/loader and the other is the actual game client.
3. Verify whether the compiled SWF corresponds to the checked-in `Source Flash/src` tree and whether the source build can reproduce the shipped loader.


## 21. Compiled loader SWF symbol-table inspection (2026-12-24)

The compiled binary `Source Flash/FlashSV1/DDT_Loading.swf` was fetched read-only from the immutable `Re-DDT` commit and inspected at the SWF byte/string level. This is not a full ActionScript decompilation; the observations below are limited to class, member, method, and source-debug metadata strings present in the binary.

### Confirmed loader classes and symbols

The SWF contains the following ActionScript symbol/source metadata:

- Main loader class `DDT_Loading`, source path metadata `DDT_Loading/src/DDT_Loading.as`.
- `DDT_Loading` member/method symbols include `user`, `_user`, `key`, `_pass`, `rid`, `_rid`, `enterCode`, `_baiduEnterCode`, `__onConfigLoadComplete`, `lunchNormal`, and `createLogin`.
- It references `DDT_CLASS_PATH` with value `ddt.DDT`, and `StartupLoaderClass` with value `ddt.loader.StartupResourceLoader`.
- The class `NormalLuncher` is present with source metadata `DDT_Loading/src/NormalLuncher.as`. Its symbol table includes constructor/config members `config`, `user`, `pass`, `rid`, `_user`, `_pass`, `_rid`, and method `lunch`; it also references `ddt.DDT`, `StartupResourceLoader`, and the method name `startLoad`.
- A separate `Loading` class is also embedded, with source metadata `Loading/src/Loading.as`. Its symbols include `user`, `key`, `_user`, `_pass`, `rid`, `_rid`, `enterCode`, `isGuest`, `LOGIN_PATH`, `createLogin`, and login-completion callbacks.
- The binary also contains `RegisterLuncher` and its source metadata `Loading/src/RegisterLuncher.as`; this is a separate registration flow and should not be conflated with normal login.

### What this narrows down

The earlier missing-caller question is now narrowed to the compiled `DDT_Loading.swf`: it contains both the DDT class path and a `NormalLuncher` class whose declared inputs include `user` and `pass`, and whose method symbols include `lunch` and `startLoad`. The binary also contains a separate `Loading` class whose URL-facing symbol set includes `user` and `key`, as well as internal `_user` and `_pass` fields.

This strongly supports the architecture that a loader reads URL/configuration values, normalizes them into a username/password-like pair, and invokes the DDT application entry. However, symbol strings alone do NOT prove the exact assignments, call arguments, or which loader class is active for each deployed SWF. In particular, do not yet state as a fully decompiled fact that the URL query parameter `key` is passed verbatim as `DDT.lunch()`'s third argument. That requires ActionScript bytecode decompilation or recovery of the original `DDT_Loading/src` and `Loading/src` source trees.

### Binary/source relationship

- `DDT_Loading.swf` is present in the repository as a roughly 1.04 MB uncompressed SWF (FWS) and exposes the DDT bootstrap/normal launcher symbols above.
- `Loading.swf` is also present as a roughly 188 KB compressed SWF (CWS). Its compressed ABC/tag content has not yet been decompressed in this session, so no claims about its internal class implementation are made here.
- The ActionScript source paths embedded in the SWF (`DDT_Loading/src` and `Loading/src`) are not present as matching source files in the tracked Git tree. The existing `Source Flash/src` tree is therefore not the complete source for these loader binaries.

### Next investigation

1. Obtain a compatible SWF/ABC decompiler and decompile `DDT_Loading.swf` read-only, focusing on `DDT_Loading.lunchNormal()`, `NormalLuncher.lunch()`, and the code that resolves `DDT_CLASS_PATH` and invokes the DDT class.
2. Decompile `Loading.swf` separately and compare its `Loading` class with the embedded `Loading` class in `DDT_Loading.swf`.
3. Recover the original source trees identified by the SWF debug metadata if they exist in another branch, release archive, or upstream project.
4. Only after bytecode/source verification, close the exact mapping from browser query parameters `user` / `key` to `DDT.lunch()` arguments `param2` / `param3`.


## 22. Decompiled DDT_Loading bootstrap: URL key reaches DDT.lunch pass (2026-12-24)

The missing ActionScript method bodies were recovered from a public decompilation repository and their binary provenance was checked against the immutable `Re-DDT` tree.

### Binary identity check

- In `Re-DDT`, `Source Flash/FlashSV1/DDT_Loading.swf` has Git blob SHA `edcc38f90de245e985eeebb59c199cf094f1a223` and size 1,037,625 bytes.
- In the independently inspected repository `phucdz2kk4/Gunny`, the file `Tank.Flash/flash/DDT_Loading.swf` has the same Git blob SHA `edcc38f90de245e985eeebb59c199cf094f1a223` and the same size. This is an exact Git-object identity match, not merely a similar filename or version claim.
- That repository includes FFDec-exported ActionScript at `ddt_loading_src/scripts/DDT_Loading.as` and `ddt_loading_src/scripts/NormalLuncher.as`. A second independent source mirror exists in `thurdev/ddtank-reborn/tools/as3-to-ts/extra-src/`; its `NormalLuncher.as` has the same relevant method body.
- The decompiled source is therefore tied to the exact `DDT_Loading.swf` binary tracked by `Re-DDT`. This establishes the method-body mapping for that binary, but does not by itself establish that the browser page's separately named `Loading.swf` is the same file or that it invokes this loader in the deployed configuration.

### Exact parameter flow in DDT_Loading.swf

1. `DDT_Loading.__onConfigLoadComplete()` reads `stage.loaderInfo.parameters["user"]`; when present, it assigns the value to `this._user`.
2. The same method reads `stage.loaderInfo.parameters["key"]`; when present, it assigns the value to `this._pass`.
3. It calls `lunchNormal()`.
4. `lunchNormal()` creates `NormalLuncher` and calls `lunch(this._config, this._user, this._pass, this._rid, this._baiduEnterCode)`.
5. `NormalLuncher.lunch(config, user, pass, rid, ...)` assigns the received `user` to `this._user` and `pass` to `this._pass`.
6. After the core module load completes, `NormalLuncher.__onloadCoreComplete()` creates the class named by `DDT_CLASS_PATH = "ddt.DDT"`, resolves `StartupResourceLoader`, and invokes:
   `ddtInstance.lunch(this._config, this._user, this._pass, 2, this._rid, this._baiduEnterCode)`.

### Conclusion and boundary

For the exact `DDT_Loading.swf` binary present in `Re-DDT`, the following mapping is now directly verified from decompiled method bodies:

`loaderInfo.parameters["user"] → DDT_Loading._user → NormalLuncher.lunch(user) → DDT.lunch(param2)`

`loaderInfo.parameters["key"] → DDT_Loading._pass → NormalLuncher.lunch(pass) → DDT.lunch(param3)`

This closes the previously open question about how this binary passes the URL `key` value into the DDT application's password-like argument. Combined with section 19, `DDT.lunch()` assigns that third argument to `AccountInfo.Password`.

**Important remaining distinction:** section 20 documents the website page embedding `Loading.swf`, while this exact-source recovery is for `DDT_Loading.swf`. The Re-DDT tree contains both binaries and their blob identities differ. Do not silently treat them as interchangeable. The next required step is to inspect/decompile `Loading.swf` and establish whether/how it loads or delegates to this `DDT_Loading.swf` path. The end-to-end browser-page-to-DDT conclusion remains conditional on that separate handoff.

### Evidence references

- Exact binary: `KaraChicken/DDTank41`, `Re-DDT`, `Source Flash/FlashSV1/DDT_Loading.swf`, blob `edcc38f90de245e985eeebb59c199cf094f1a223`.
- Matching binary path in the decompilation repository: `phucdz2kk4/Gunny`, commit `057c71aab877b42ebf08258aa5c642adc6a039ec`, `Tank.Flash/flash/DDT_Loading.swf`, same blob SHA.
- Decompiled `DDT_Loading.as`: `phucdz2kk4/Gunny/ddt_loading_src/scripts/DDT_Loading.as`, blob `688b01b1f31dd8bac99d1bfa29b2cfc978b6b94f`.
- Decompiled `NormalLuncher.as`: `phucdz2kk4/Gunny/ddt_loading_src/scripts/NormalLuncher.as`, blob `aacce8c23524953ad87cb208417564ad28961e07`.
- Independent source mirror: `thurdev/ddtank-reborn/tools/as3-to-ts/extra-src/NormalLuncher.as`, blob `e27ab6b491cd8b6d17497f703a9cff058485267d`.

### Next investigation

1. Decompile the distinct `Source Flash/FlashSV1/Loading.swf` and inspect its document class and loading/delegation logic.
2. Establish whether the browser embed URL in section 20 selects `Loading.swf`, `DDT_Loading.swf`, or a later-loaded module, using the actual configuration and loader code.
3. Continue the independent SQL stored-procedure recovery; this SWF result does not resolve the SQL-side authentication questions.


## 23. Loading.swf → DDT_Loading.swf delegation verified (2026-12-24)

The browser entry-loader handoff is now resolved from the decompiled `Loading.as` and `DDT_Loading.as` bodies, with the shipped binaries' identity checked against the same public mirror used for the prior recovery.

### Binary identity and decompilation provenance

- The immutable `Re-DDT` file `Source Flash/FlashSV1/Loading.swf` has Git blob SHA `d11a9a57b0f820e27f8bec1eb3e116397e6a7463` and size 188,475 bytes.
- The mirror `phucdz2kk4/Gunny` contains `Tank.Flash/flash/Loading.swf` with the same blob SHA and size. This is an exact Git-object identity match.
- The same mirror contains FFDec-exported `Loading.as` at `ddt_loading_src/scripts/Loading.as` (blob `945c995e92a0fa7038f84abcd8f2ab0a22facf93`). An independent decompilation/export copy is present in `thurdev/ddtank-reborn/tools/as3-to-ts/extra-src/Loading.as` and has the same relevant method logic.
- The mirror also contains the exact `DDT_Loading.swf` binary identity recorded in section 22. Therefore the two loader binaries and their corresponding decompiled class logic can be compared without relying on filenames alone.

### Loading.swf behavior

The decompiled `Loading.init()` method:

1. Reads root-stage loader parameters `user`, `key`, `rid`, `enterCode`, `isGuest`, and `config`.
2. Stores `user` in `_user` and `key` in `_pass`; absent values leave the class's debug defaults.
3. Loads `config.xml`, optionally loads `md5.xml` when `USE_MD5` is enabled, and calls `LoginSelectList.ashx` with `username = _user`.
4. In `__onloadSelectListComplete()`, routes accounts with no returned character, or exactly one character with `IsFirst <= 1`, into `RegisterLuncher`. Otherwise it creates a `Loader` and loads the URL obtained by replacing `Loading.swf` with `DDT_Loading.swf` in the root loader URL, adding a cache-busting `rnd` parameter. It uses `LoaderContext(false, ApplicationDomain.currentDomain)`.

### DDT_Loading.swf handoff

The loaded `DDT_Loading` code reads `stage.loaderInfo.parameters["user"]` and `["key"]`, assigning them to `_user` and `_pass`, then calls `lunchNormal()`. `lunchNormal()` passes those values to `NormalLuncher.lunch()`; section 22 traces the subsequent assignments and call to `ddt.DDT.lunch(config, user, pass, ...)`.

The child loader is created on the same Stage and in the current ApplicationDomain. In this arrangement, `stage.loaderInfo.parameters` refers to the Stage/root movie's loader parameters, i.e. the original `Loading.swf` embed parameters, rather than requiring the child URL to repeat `user` and `key`. The `DDT_Loading.swf` URL itself only adds `rnd`; it does not explicitly append the credentials to that child URL.

### End-to-end conclusion and branch condition

For the normal existing-character branch, the browser embed parameters now have a source-traced path:

`playgame.aspx embed query user/key`
→ `Loading.init(): _user/_pass`
→ `LoginSelectList.ashx`
→ `Loading` loads `DDT_Loading.swf` for the non-registration branch
→ `DDT_Loading` reads the root Stage's `user/key`
→ `NormalLuncher.lunch(user, pass)`
→ `ddt.DDT.lunch(param2, param3)`
→ section 19's `AccountInfo.Account/Password` initialization.

This closes the previously open browser-loader-to-DDT parameter mapping for the existing-character path represented by these exact binaries. It does not mean every account takes this branch: zero-character and first-character/first-login cases are routed through `RegisterLuncher` instead. The launcher/PHP entry path remains a separate caller and should continue to be analyzed independently.

### Evidence references

- Exact `Loading.swf` binary: `KaraChicken/DDTank41`, `Re-DDT`, `Source Flash/FlashSV1/Loading.swf`, blob `d11a9a57b0f820e27f8bec1eb3e116397e6a7463`.
- Matching binary in mirror: `phucdz2kk4/Gunny`, commit `057c71aab877b42ebf08258aa5c642adc6a039ec`, `Tank.Flash/flash/Loading.swf`, same blob SHA.
- Decompiled `Loading.as`: `phucdz2kk4/Gunny/ddt_loading_src/scripts/Loading.as`, blob `945c995e92a0fa7038f84abcd8f2ab0a22facf93`; independent export `thurdev/ddtank-reborn/tools/as3-to-ts/extra-src/Loading.as`, blob `2ff74bbf36363fe2c43b408b5a917983ddcbeb15`.
- Matching `DDT_Loading.swf` binary and decompiled bootstrap evidence: see section 22.

### Remaining checks

1. Verify the exact deployed `config.xml` and server response shape for `LoginSelectList.ashx`; source proves the branch condition, but not which branch a particular account receives at runtime.
2. Keep the SQL stored-procedure body recovery separate; the loader mapping does not resolve SQL-side authentication semantics.


## 24. LoginSelectList role lookup and registration endpoints (2026-12-24)

This section records the server-side role-list contract and separates the distinct account-registration and character-registration handlers. All source inspection in this section is against the immutable `Re-DDT` commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.

### LoginSelectList.ashx request and response

- `Tank.Request/LoginSelectList.ashx.cs` reads and URL-decodes `Request["username"]` into the account-name variable.
- It also reads and URL-decodes `Request["password"]`, but discards the result. No password comparison or authentication call occurs in this handler.
- It calls `PlayerBussiness.GetUserLoginList(username)`.
- If the returned array has length zero, the method returns from the `try`; the `finally` still executes and writes a `Result` element with `value="False"` and `message="Fail!"`.
- Otherwise it iterates the returned `PlayerInfo[]`, adds a `FlashUtils.CreateUserLoginList(playerInfo)` item only when `NickName` is non-empty, then sets `value="True"` and `message="Success!"`.
- The handler's root `Result` element only receives `value` and `message`. It does not set a root `total` attribute.

### Database lookup and XML shape

- `Bussiness/PlayerBussiness.cs`, `GetUserLoginList(string userName)`, creates one SQL parameter, `@UserName`, and invokes `SP_Users_LoginList` through `db.GetReader`.
- Every returned row is converted through `InitPlayerInfo`; the handler itself does not select a character or calculate `IsFirst`.
- `Road.Flash/Road.Flash/FlashUtils.cs`, `CreateUserLoginList(PlayerInfo info)`, serializes role fields including `ID`, `UserName`, `NickName`, `Grade`, `Repute`, `Sex`, `WinCount`, `TotalCount`, `IsFirst`, and `LastDate`.
- `LastDate` is not read from the row in this serializer; it is emitted as `DateTime.Now.AddDays(-1.0)`. Therefore the current response does not expose the actual per-character last-login timestamp through this attribute.
- The Flash `LoginSelectListAnalyzer` reads `Result.@total` into `totalCount`, reads `Item` children into its role vector, sorts by `LastDate`, and treats `value != "true"` as an analyzer error. Since the current Handler does not emit `total`, the client-side total count parses as zero. The role vector is populated from the actual `Item` elements and is not derived from `totalCount`.
- Edge case: the handler sets `value="True"` when the database array is non-empty even if every row has an empty `NickName`, in which case it emits no `Item` elements. This differs from the zero-row case, which returns `value="False"`.

### Registration endpoints are not interchangeable

- `Tank.Flash/auth/register.ashx.cs` is a membership-account registration handler. It checks the session verification code, checks whether the username already exists, MD5-hashes the submitted password, and calls `MemberShipBussiness.CreateUsername(SiteTitle, username, password, email, "1", "MD5", sex)`. Its subsequent `PlayerBussiness.RegisterUser` character-creation block is commented out.
- `Tank.Request/VisualizeRegister.ashx.cs` is a character-creation path. It reads `Name`, `Pass`, `NickName`, visual-style fields, and optional sex; validates required values, nickname byte length, and illegal characters; then calls `PlayerBussiness.RegisterPlayer`.
- `PlayerBussiness.RegisterPlayer` calls stored procedure `SP_Users_RegisterNotValidate`, passing username, password, nickname, style IDs, colors, sex, and style validity days. Its return value is interpreted from the procedure return code.
- `Tank.Request/AccountRegister.ashx.cs` is another distinct handler. It reads username/password, but the local variable `nickName` is also assigned from `Request["password"]`; it calls `PlayerBussiness.RegisterUser`, which invokes `SP_Account_Register`. Do not treat this as the VisualizeRegister character-creation path without tracing its caller.
- `Tank.Request/API/Register.ashx.cs` is currently a stub: its former database registration body is commented out and its `finally` block writes literal `1`.

### Authentication and evidence boundaries

- The role-list endpoint is a username-keyed role lookup, not a second password check. The password parameter is accepted but unused.
- The SQL implementation of `SP_Users_LoginList` is not present as readable SQL source in the tracked tree. The tree does contain database backup binaries: `Database/Db_Membership.bak`, `Database/Game34.bak`, and `Database/Player34.bak`. Their presence is evidence that backup artifacts exist, but their stored-procedure bodies have not yet been extracted or verified in this analysis.
- This section does not establish the exact runtime call made by the decompiled `RegisterLuncher`; the corresponding ActionScript source is not tracked under `Source Flash/src`. The registration handlers above are independently verified server endpoints, not proof that a particular launcher invokes one of them.

### Source references

- `Tank.Request/LoginSelectList.ashx.cs`, blob `27ff57e1cc7b2766aadc0dd39c18bf9ae8102c3a`.
- `Bussiness/PlayerBussiness.cs`, blob `1bfe75addb02dea990195d69e4fd5ef3b80eaba2`; relevant methods `GetUserLoginList`, `RegisterPlayer`, and `RegisterUser`.
- `Road.Flash/Road.Flash/FlashUtils.cs`, blob `f7a912dca36081644fc5f631b8d875cc567dfd5e`.
- `Source Flash/src/ddt/data/analyze/LoginSelectListAnalyzer.as`, blob `eb73e4040e26ebac74977558bd003a59846c592c`.
- `Tank.Flash/auth/register.ashx.cs`, blob `5f1b070ad5b5bb63ad39b5bb873eb8b90699968c`.
- `Tank.Request/VisualizeRegister.ashx.cs`, blob `9fa1f6f6b642b4d5f6a5101eabd54b6c76d1666b`.
- `Tank.Request/AccountRegister.ashx.cs`, blob `bec9d3084d3c5de8ff2ff46ffc9b05050e7b1b36`.
- `Tank.Request/API/Register.ashx.cs`, blob `a2bdeea42c3476bf081e61642be4a54057128734`.
- Database backup artifacts: `Database/Db_Membership.bak` blob `6b4b09303f11440c92abd573a2dcefe344ab06de`; `Database/Game34.bak` blob `4cd5266afab94b648340c22a6dfaada6dd28e25b`; `Database/Player34.bak` blob `87ec1fb2f6b2fac0549d5b70aab2b38ebc76a956`.

### Next investigation

1. Recover and inspect the ActionScript implementation of `RegisterLuncher` from the exact matching loader binary or a binary-identical decompilation mirror, and record its actual request URLs and parameters.
2. Determine whether the SQL Server backup artifacts can be restored or otherwise parsed in an isolated environment; prioritize extracting `SP_Users_LoginList`, `SP_Users_LoginWeb`, `SP_Users_Active`, and `SP_Users_RegisterNotValidate`.
3. Compare the actual stored-procedure definitions with the C# parameter bindings before making any claims about password verification or account activation.


## 25. RegisterLuncher handoff and VisualizeRegister character creation request (2026-12-24)

This section closes the launcher-to-registration-screen handoff and traces the character-creation request construction and server-side stored-procedure binding. Source reads of the application repository are pinned to immutable `Re-DDT` commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.

### RegisterLuncher behavior in the exact loader binary

- The decompiled `ddt_loading_src/scripts/RegisterLuncher.as` comes from the external decompilation mirror whose `Tank.Flash/flash/DDT_Loading.swf` has the exact same Git blob SHA as `Re-DDT/Source Flash/FlashSV1/DDT_Loading.swf` (`edcc38f90de245e985eeebb59c199cf094f1a223`). This binary identity ties the decompiled loader classes to the tracked binary.
- `RegisterLuncher.lunch(config, user, pass, rid, baiduEnterCode, hasRegistered, nickname, sex, md5Dic)` stores all these inputs, constructs a registration asset URL from configured `FLASHSITE` plus `1.png`, and downloads it as binary.
- When MD5 metadata is present, it checks the downloaded asset and may strip a 37-byte wrapper before loading the SWF bytes. If the primary flash site fails the MD5 check, it retries using `BACKUP_FLASHSITE`.
- After loading the registration asset, it initializes the shared UI loader infrastructure, loads the `choicefigure` UI module, then the `roadComponent` module.
- It resolves the dynamic class `register.RegisterState` and calls `EnterRegisterState(config, user, pass, rid, baiduEnterCode, hasRegistered, nickname, sex)`.
- The two role-list branches previously identified are therefore distinguished at the registration UI boundary:
  - no returned role: `hasRegistered=false`, empty nickname, default sex true;
  - exactly one role with `IsFirst <= 1`: `hasRegistered=true`, existing nickname and sex are passed through.
- The decompiled `RegisterLuncher` itself does not issue the final character-creation HTTP request. That request is constructed by the core `StartupResourceLoader.creatRegisterLoader()` method; the dynamic `register.RegisterState` module is not tracked as source in this repository, so the exact UI event/callback that invokes the core method remains unverified.

### Client request construction

In tracked `Source Flash/src/ddt/loader/StartupResourceLoader.as`, `creatRegisterLoader()`:

1. Resolves `register.RegisterState` dynamically.
2. Creates request variables using `RequestVairableCreater.creatWidthKey(true)`.
3. Adds `Sex = RegisterState.SelectedSex`.
4. Adds `NickName = RegisterState.Nickname`.
5. Adds `Name = PlayerManager.Instance.Account.Account`.
6. Adds `Pass = PlayerManager.Instance.Account.Password`.
7. Adds `site = ""`.
8. Creates a request to `PathManager.solveRequestPath("VisualizeRegister.ashx")`, with `RegisterAnalyzer` as response analyzer.

This shows that the character-creation endpoint receives the account name and the current `AccountInfo.Password` value, which on the website login path was initialized from the URL `key` value as traced in sections 19, 22, and 23. The `creatWidthKey(true)` helper may add additional common request fields; its exact output should be examined separately before claiming this is the complete HTTP parameter set.

### Server-side character creation

Tracked `Tank.Request/VisualizeRegister.ashx.cs`:

- Reads `Name`, `Pass`, and `NickName` from `Request.Params`; it also reads appearance and sex fields.
- Removes commas from the nickname and checks its encoded byte length against 14, checks illegal characters, and requires non-empty name, pass, and nickname.
- Selects configured appearance defaults based on sex. The submitted appearance IDs are overwritten with the configured first style tuple; color values are set to empty strings in this code path.
- Calls `PlayerBussiness.RegisterPlayer(name, pass, nickName, style, style, colors..., sex, ref message, ValidDate)`.
- Emits a `Result` XML element with `value` and `message`.

Tracked `Bussiness/PlayerBussiness.cs`, `RegisterPlayer(...)` binds the values to `SP_Users_RegisterNotValidate`: `@UserName`, `@PassWord`, `@NickName`, male/female appearance IDs, color fields, `@Sex`, and `@StyleDate`. It reads the stored-procedure return value and treats code 0 as success; codes 2 and 3 map to localized messages.

### Security and authentication boundary

- The HTTP handler's visible C# checks only non-empty name/pass/nickname and nickname/appearance constraints before calling the stored procedure. It contains no explicit C# password comparison or session check in this handler.
- The stored procedure name includes `RegisterNotValidate`, but a procedure name is not evidence of its implementation. Until the actual `SP_Users_RegisterNotValidate` definition is extracted, do not conclude whether it verifies the account/password pair, checks prior account activation, or permits character creation without authentication.
- The request helper `creatWidthKey(true)` may add a signature or other shared fields. Its implementation and server-side verification must be traced before assessing whether the request is protected.
- The actual `register.RegisterState` UI module source is not present in the tracked source tree. The loader's call into that class and the core request builder are proven independently, but their complete runtime callback chain is not yet closed.

### Database backup inspection status

- `Database/Db_Membership.bak` was fetched read-only as Base64 and decoded in-memory. Its header begins with the SQL Server backup media identifier `TAPE` and includes the UTF-16 string `Microsoft SQL Server`. This confirms it is a SQL Server backup-format artifact, not a text SQL script.
- No stored-procedure definition has been extracted from this binary backup in this investigation. Do not treat the backup's presence or header as evidence of any procedure body.
- The three tracked backup blobs remain: `Db_Membership.bak` (`6b4b09303f11440c92abd573a2dcefe344ab06de`), `Game34.bak` (`4cd5266afab94b648340c22a6dfaada6dd28e25b`), and `Player34.bak` (`87ec1fb2f6b2fac0549d5b70aab2b38ebc76a956`).

### Source references

- Exact `DDT_Loading.swf` binary: `Source Flash/FlashSV1/DDT_Loading.swf`, blob `edcc38f90de245e985eeebb59c199cf094f1a223`.
- Decompiled `RegisterLuncher.as`: `phucdz2kk4/Gunny/ddt_loading_src/scripts/RegisterLuncher.as`, blob `8777e276abc2fd2fd04179da5c0ca829f9de3cc0`.
- Tracked client request builder: `Source Flash/src/ddt/loader/StartupResourceLoader.as`, blob `1761531f0193372c106dce2367aba869dc166a66`.
- Server handler: `Tank.Request/VisualizeRegister.ashx.cs`, blob `9fa1f6f6b642b4d5f6a5101eabd54b6c76d1666b`.
- Stored-procedure binding: `Bussiness/PlayerBussiness.cs`, blob `1bfe75addb02dea990195d69e4fd5ef3b80eaba2`, method `RegisterPlayer` around lines 4160-4216.

### Next investigation

1. Inspect `RequestVairableCreater.creatWidthKey(true)` and the corresponding server-side request validation to determine whether registration requests carry a verifiable signature/token.
2. Locate or recover the `choicefigure` module's `register.RegisterState` implementation to identify the user action that triggers `creatRegisterLoader()` and any additional client-side validation.
3. Continue isolated extraction of SQL Server backup metadata and stored-procedure bodies. Prioritize `SP_Users_RegisterNotValidate`, `SP_Users_LoginList`, `SP_Users_LoginWeb`, and `SP_Users_Active`.


## 26. Decompiled 1.png closes RegisterState → character creation callback chain (2026-12-24)

This section supplements section 25 with the recovered registration-module method bodies. The source is external FFDec output, not a tracked ActionScript source file; the underlying binary is nevertheless identical to the `Re-DDT` asset.

### Exact module identity and source provenance

- `Re-DDT:Source Flash/FlashSV1/1.png` and `phucdz2kk4/Gunny:Tank.Flash/flash/1.png` share Git blob `582b09a484355f00f31d83d3400f8de15004a057`, size 204,742 bytes.
- `thurdev/ddtank-reborn/tools/as3-to-ts/extra-src/README.md` explicitly attributes its `register/**` FFDec exports to `1.png`.
- Recovered sources used here: `register/RegisterState.as` (blob `41263570c9fc696ec4e67fd7de52df92f032500b`), `register/view/MainFigureView.as` (blob `132378dc591f85b743b896357cd83b328e1aae84`), `register/LoginUtils.as` (blob `1f119d86d32bf45f385497f682f295bcca899f7b`), and `register/TrainLuncher.as` (blob `e72a3715fdae1b6314dfb8a9f311d77c5c6c8ee0`).

### Actual RegisterState branch and UI callbacks

- `RegisterState.EnterRegisterState()` stores `user`, `pass`, `rid`, config-derived `RequestPath` and `LoginPath`, and creates the RSA key.
- If `hasRegistered == false`, it creates `MainFigureView`; if true, it creates `TrainLuncher` with the supplied nickname and sex. The true branch does not submit `VisualizeRegister.ashx`; after training, `GameLuncher.enterGame()` invokes `ddt.DDT.lunch(..., TrainLuncher.EnterGameMode, ...)`.
- In the false branch, nickname confirmation and final entry are separate actions. `MainFigureView.loadCheckNickname()` sends only `NickName` to `NickNameCheck.ashx`. The server endpoint checks syntax, byte length, and whether another player already uses that nickname; it is not account authentication.
- When the user confirms entry and the nickname check succeeds, `__onEnterGameCheckNicknameComplete()` starts `creatLogin()`, then schedules `creatCharacter()` after 500 ms.
- `creatLogin()` creates a six-letter temporary password, RSA-encrypts a payload containing UTC date components and `user, originalPass, tempPassword, emptyNickname`, and sends it to `Login.ashx`. It then immediately assigns the temporary password to `RegisterState.pass`.
- `creatCharacter()` uses `creatWidthKey(true)`, which sets `key = MD5(RegisterState.pass)`, then sends `Sex`, `NickName`, `Name`, `Pass`, and `site` to `VisualizeRegister.ashx`. Since `RegisterState.pass` has already been replaced, the `Pass` and MD5 key values are based on the temporary password, not the original password.
- The client does not await the Login.ashx completion before starting the character request; it uses a 500 ms delay. However, `tryEnter()` requires all three flags — nickname check, Login.ashx completion, and VisualizeRegister.ashx completion — before proceeding to training or directly entering the game.

### Server-side implications

- `NickNameCheck.ashx.cs` only receives the nickname. It cannot establish the account identity.
- `Login.ashx.cs` parses the original password and temporary password from the RSA payload, but its active path has `if(true)` and commented-out `PlayerManager.Login(name,pwd)` calls. It passes `newPwd` (the temporary password) to `CreateLogin`.
- `BaseInterface.CreateLogin` first tries `LoginGame(name,...)`; when no player exists it calls `ActivePlayer(name, temporaryPassword, ...)`, otherwise it creates a Center temporary login record with the supplied name/password. The exact SQL-side rules in `ActivePlayer` remain unresolved.
- `VisualizeRegister.ashx.cs` checks only non-empty `Name`, `Pass`, and `NickName` plus nickname/appearance constraints before calling `RegisterPlayer`. It has no visible password comparison or session check. `RegisterPlayer` passes the temporary password to `SP_Users_RegisterNotValidate`; the stored-procedure body is still unavailable, so SQL-side validation remains UNVERIFIED.
- A newer TypeScript port in the external mirror explicitly adds an `activePlayer()` call inside its VisualizeRegister endpoint and comments that this is a deviation from the original C# handler. Do not project that port's extra behavior back onto `Re-DDT`.

### Updated conclusion

The first-character creation path is now source-traced through the UI and request construction:

`Loading.swf` → `RegisterLuncher` → exact-binary `1.png` module → `RegisterState(false)` → `MainFigureView` → `NickNameCheck.ashx` → `Login.ashx` (original password transformed into a temporary password) → `VisualizeRegister.ashx` (temporary password supplied to `SP_Users_RegisterNotValidate`).

This closes the client-side callback and request-parameter chain. It does **not** close the server-side trust question: the actual definitions of `SP_Users_RegisterNotValidate` and `SP_Users_Active` must still be extracted before drawing conclusions about what credentials or account state the database enforces.

### Evidence references

- `Tank.Request/NickNameCheck.ashx.cs`, Re-DDT blob `567dfac8ac04ec097ee96477abafc08a2da00949`.
- `Tank.Request/Login.ashx.cs`, Re-DDT blob `c567d141240ba18609f3265d2f246d009570ac58`.
- `Tank.Request/VisualizeRegister.ashx.cs`, Re-DDT blob `9fa1f6f6b642b4d5f6a5101eabd54b6c76d1666b`.
- `Bussiness/Interface/BaseInterface.cs`, Re-DDT blob `b431c5d8a0923cfa23f4983bb49d63158df49273`.
- `Bussiness/PlayerBussiness.cs`, Re-DDT blob `1bfe75addb02dea990195d69e4fd5ef3b80eaba2`.
- FFDec source mirror: `thurdev/ddtank-reborn`, commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00`, paths listed above.

### Next investigation

1. Recover `SP_Users_RegisterNotValidate` and `SP_Users_Active` from the SQL Server backups.
2. Inspect `RequestVairableCreater.creatWidthKey(true)` and the corresponding server-side request validation to establish whether the MD5 key is checked as a real authentication token or is only a request-integrity parameter.
3. Continue tracing the membership account state transitions through `ActivePlayer` and its stored procedures.


## 26. Registration request helper fields and handler validation (2026-12-24)

Follow-up inspection resolves the shared request-variable helper referenced in section 25.

### Exact helper output

`Source Flash/src/ddt/utils/RequestVairableCreater.as`, `creatWidthKey(param1:Boolean)`:

- Always adds `selfid = PlayerManager.Instance.Self.ID`.
- Always adds `key = MD5.hash(PlayerManager.Instance.Account.Password)`.
- Adds `rnd = Math.random()` only when the argument is true.

Therefore the complete request-variable set assembled by `creatRegisterLoader()` is:
`selfid`, `key`, `rnd`, `Sex`, `NickName`, `Name`, `Pass`, and `site`.

### Server-side comparison

The inspected `Tank.Request/VisualizeRegister.ashx.cs` reads `Name`, `Pass`, `NickName`, appearance fields, and `Sex`. It does not read `selfid`, `key`, `rnd`, or `site`; no validation of the MD5 value is visible in this handler. The handler passes `Name` and `Pass` to `PlayerBussiness.RegisterPlayer`, which binds them to `@UserName` and `@PassWord` for `SP_Users_RegisterNotValidate`.

### Conclusion and limit

The client sends an MD5 digest of its current account password-like value as `key`, but this endpoint's visible C# implementation does not consume that field. Consequently, this MD5 value is not demonstrated to function as a server-verified request signature for this endpoint. This is a source-level finding only; the stored procedure's behavior remains unknown and must be extracted before concluding whether `Name`/`Pass` are authenticated or otherwise constrained.

### Source reference

- `Source Flash/src/ddt/utils/RequestVairableCreater.as`, blob `a44912b9787a304a63850b01188927123c883d34`.
- `Source Flash/src/ddt/loader/StartupResourceLoader.as`, blob `1761531f0193372c106dce2367aba869dc166a66`.
- `Tank.Request/VisualizeRegister.ashx.cs`, blob `9fa1f6f6b642b4d5f6a5101eabd54b6c76d1666b`.
- `Bussiness/PlayerBussiness.cs`, blob `1bfe75addb02dea990195d69e4fd5ef3b80eaba2`.

### Next investigation

1. Recover the `choicefigure` UI module's `register.RegisterState` implementation to identify the exact user event that invokes the core request builder.
2. Extract `SP_Users_RegisterNotValidate` from the Player database backup and compare its actual checks with the C# bindings.
3. Continue with `SP_Users_LoginWeb`, `SP_Users_Active`, and `SP_Users_LoginList` to resolve the original account validation and role-list semantics.


## 27. SQL web-login procedures recovered from independent schema snapshot (2026-12-24)

This section records SQL procedure bodies from the independent `thurdev/ddtank-reborn` Project_Player34 schema export. The Re-DDT `Database/Player34.bak` blob identity is matched by Git blob SHA to the source backup referenced by the external export's documented restore workflow. This establishes a strong backup-provenance link, but the present investigation did not itself restore the raw backup or extract each procedure body from its binary bytes; the SQL text is sourced from the external restored-backup export, not direct raw-file extraction performed here.

### SP_Users_LoginWeb

The recovered definition selects a row from `Sys_Users_Detail` using both `UserName=@UserName` and `NickName=@NickName`. It does not compare `@PassWord` to the stored password. The `@FirstValidate` parameter is declared but not referenced in the procedure body.

The procedure reads `ForbidDate`, `IsExist`, login timestamps/counters and `IsFirst`. Depending on the `IsExist` and forbid-date branch, it updates the row's `PassWord` to the supplied `@PassWord`, updates login metadata and returns the matching `V_Sys_Users_Detail` row. This is consistent with the Re-DDT C# web overload, which calls it with `@Password=""`, `@FirstValidate=firstValidate`, and the requested nickname.

### SP_Users_Active

The recovered definition checks whether any `Sys_Users_Detail` row already exists for the username. If one exists, it returns 1. Otherwise it inserts a new row with an empty nickname, `IsFirst=0`, `IsExist=1`, and the supplied password, then creates the associated fight, VIP, experience and daily-log rows in a transaction. It does not validate an existing password; it is an account-row creation/activation procedure.

### SP_Users_Login and SP_Users_LoginList

- `SP_Users_Login` is a separate procedure and explicitly filters by `UserName`, `Password`, and `IsExist=1`. The corresponding two-argument C# `LoginGame(username,password)` overload calls this procedure. However, the active `Login.ashx` → `BaseInterface.CreateLogin` route uses the other `LoginGame` overload, which calls `SP_Users_LoginWeb`.
- `SP_Users_LoginList` selects rows from `V_Sys_Users_Detail` by username only. This agrees with the C# role-list lookup and the handler behavior recorded in section 24.

### SP_Users_RegisterNotValidate

The recovered definition checks nickname uniqueness and looks up the account row by username. It returns 3 if `IsFirst` is null or greater than zero. It does not compare or otherwise use `@PassWord`. On success it equips the configured starter items, updates the selected account row's nickname/style/colors/sex, sets `IsFirst=17`, commits and returns 0.

This confirms that the temporary password sent by the client to `VisualizeRegister.ashx` is not a password-validation input to this procedure. The procedure presupposes an eligible account row already exists.

### Combined source-level authentication observation

For the active Re-DDT handler path, the original account password is not compared in `Login.ashx` (the `PlayerManager.Login(name,pwd)` calls are commented and the active branch is `if(true)`). The downstream web-login procedure also does not compare its password argument, and the character-creation procedure ignores its password argument. A different, two-argument `SP_Users_Login` path does compare a password, but the inspected active handler path does not call it.

This is a strong source-level authentication gap in the inspected code path. It is not, by itself, a complete live exploitability finding: verify the actual deployed build, upstream website/session restrictions, request routing, site-specific configuration, and database state before claiming external reachability or impact.

### Provenance caveat and SQL source references

All SQL definitions below were fetched from `thurdev/ddtank-reborn`, commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00`, under `research/db/Project_Player34/schema/procedures/`:
- `SP_Users_LoginWeb.sql`, blob `b4e7804805b2ba86d51dbd6861f5676f76d94fd9`.
- `SP_Users_Active.sql`, blob `2eaa3493a4d115554189aec4fbd2fe6aeaf80d5b`.
- `SP_Users_Login.sql`, blob `baa7d4f2bf9522b668ec807d59042ae03cda6434`.
- `SP_Users_LoginList.sql`, blob `d2ec0b3a0eadab93537215144873b9634bb361dc`.
- `SP_Users_RegisterNotValidate.sql`, blob `6807bbe791338cd45f79f5446217d077ce7c52a8`.

Corresponding Re-DDT C# evidence at immutable commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`:
- `Tank.Request/Login.ashx.cs`, blob `c567d141240ba18609f3265d2f246d009570ac58`.
- `Bussiness/Interface/BaseInterface.cs`, blob `b431c5d8a0923cfa23f4983bb49d63158df49273`.
- `Bussiness/PlayerBussiness.cs`, blob `1bfe75addb02dea990195d69e4fd5ef3b80eaba2`.

### Next investigation

1. Extract the matching procedure definitions directly from `Database/Player34.bak` in an isolated SQL Server-compatible environment, and compare them with this independent snapshot.
2. Trace the Center temporary-player record's creation, expiration, replacement and validation ordering, especially the exact conditions under which the supplied temporary password is accepted.
3. Verify whether the website's Session/LoadingManager checks are the only remaining account-authentication gate before the Flash client receives `user/key`.


## 28. Center staged credential lifecycle and timeout arithmetic (2026-12-24)

This section closes the Center-side lifecycle for the temporary credential staged by the HTTP login path. It also corrects the interval interpretation in earlier notes.

### Creation and replacement

- `BaseInterface.CreateLogin(...)` uses the web `PlayerBussiness.LoginGame(...)` overload. When it returns an existing player, the method calls `CenterServiceClient.CreatePlayer(player.ID, name, password, isFirst == 0)`.
- On the active `Tank.Request/Login.ashx` path, the `password` passed into `CreateLogin` is `newPwd`, the temporary password parsed from the RSA payload, not the original `pwd`.
- `CenterService.CreatePlayer` constructs a Center `Player` record with ID, name, password and IsFirst, then calls `LoginMgr.CreatePlayer`.
- `LoginMgr.CreatePlayer` sets `LastTime = DateTime.Now.Ticks`. If the same player ID already exists, it replaces the record while preserving its State and CurrentServer. Otherwise it searches by account name, removes an older same-name record if present, sets the new record to `NotLogin`, and inserts it. If the displaced record was attached to a server, it sends that old player a kick-off message.
- The Center record is in-memory state; the inspected `Player` class contains no durable ticket identifier or cryptographic nonce beyond the name/password pair.

### Validation and Game-to-Center handoff

- The Game TCP `UserLoginHandler` decrypts the LOGIN payload, extracts account/password and calls `BaseInterface.LoginGame(user, pass, AreaID, ref isFirst)`.
- This overload calls Center WCF `ValidateLoginAndGetID`. The Center method enumerates `LoginMgr.GetAllPlayer()` and accepts a record when both `Name` and `Password` match. It returns the staged player ID and IsFirst; it does not query SQL, inspect LastTime, or consume the record.
- After that WCF validation, the Game login handler requests Center approval through the Game↔Center connector. Center's `HandleUserLogin` calls `LoginMgr.TryLoginPlayer`; on success the record's state becomes `Logining` and CurrentServer is set. Center then replies with the approval result.
- The Game connector handles the approval response and calls `GamePlayer.Login()`; successful login causes the Game server to report the player online. Center's online handler updates the staged record to `Play`.
- Therefore the staged credential is checked first by name/password, then a separate Center state transition arbitrates server admission. The WCF validator itself is not a one-time ticket consumer.

### Expiry and a source-level arithmetic defect

`CenterServerConfig.LoginLapseInterval` is documented as minutes and defaults to 1. `InitGlobalTimers()` schedules `LoginLapseTimerProc` every `LoginLapseInterval * 60 * 1000` milliseconds. However, the cleanup callback computes its tick threshold as:

```csharp
long num2 = (long)_config.LoginLapseInterval * 10L * 1000;
```

A `DateTime.Ticks` unit is 100 nanoseconds. Thus 10,000 ticks is 1 millisecond, not 1 minute. With the default interval of 1, the code compares a NotLogin record against a 1 ms age threshold, while the cleanup callback itself runs on a one-minute cadence. This means a record can be removed at the first cleanup tick after creation if it is still in `NotLogin`; it does not mean that the record is synchronously removed exactly 1 ms after creation.

The callback removes records only when `player.State == ePlayerState.NotLogin` and the threshold has elapsed. For all other states, it refreshes `LastTime` to the current ticks. `TryLoginPlayer` changes a successfully claimed record to `Logining`, so it no longer matches the NotLogin removal branch. The timer's interval and actual deployment configuration still need runtime verification.

### Updated conclusion

The Center credential lifecycle is now source-traced end to end: HTTP login stages the temporary name/password; Game TCP login validates that pair against Center memory; Game asks Center to claim the player record; Center changes the state to Logining and subsequently Play; stale NotLogin records are removed by a periodic timer.

The cleanup formula appears dimensionally inconsistent with the configuration's minute unit. This is a confirmed source-level timing defect, but its operational effect depends on the deployed LoginLapseInterval, timer scheduling, and race timing. It should not be treated as proof of a remote authentication bypass.

### Re-DDT evidence at immutable commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

- `Bussiness/Interface/BaseInterface.cs`, blob `b431c5d8a0923cfa23f4983bb49d63158df49273`.
- `Center.Server/CenterService.cs`, blob `fbc15dd17bf50d89a11b31bf58551470181f6e43`.
- `Center.Server/LoginMgr.cs`, blob `bf56bde94c48155932b0176dd43ee0955d0164d0`.
- `Center.Server/Player.cs`, blob `9bd7160eee5c6d4c5993e08c46a4f3ffd049c575`.
- `Center.Server/CenterServer.cs`, source includes `InitGlobalTimers()` and `LoginLapseTimerProc()`.
- `Center.Server/CenterServerConfig.cs`, blob `6cfe47810c0145987501beac90d92af96f29cacb`.
- `Game.Server/Packets/Client/UserLoginHandler.cs`, blob `268e9afbdfbc79e45f2242026db07047d3b17175`.
- `Game.Server/LoginServerConnector.cs`, blob `05a311d63477a001e731ec64eab55fe0c1fc84d4`.

### Next investigation

1. Trace the exact Game↔Center connector packet sequence and confirm whether any alternate login path bypasses the Center claim transition.
2. Verify the deployed Center configuration value and timer cadence; compare the intended minute-to-tick conversion with the checked-in expression.
3. Continue recovering the original `Player34.bak` procedure bodies so the SQL-side trust boundary can be compared against the independent schema snapshot.

## 29. Adjacent HTTP login-list and credential configuration review (2026-12-24)

This pass deliberately skips the three SQL Server backup files and continues with source files adjacent to the login handoff.

### LoginSelectList authorization surface

Source-traced behavior:

- `Tank.Request/LoginSelectList.ashx.cs` reads `username` and `password`, but the decoded password is discarded.
- It calls `PlayerBussiness.GetUserLoginList(username)`; that method sends only `@UserName` to `SP_Users_LoginList`.
- For each returned row with a non-empty nickname, `FlashUtils.CreateUserLoginList()` serializes the player ID, username, nickname, grade, repute, sex, win/total/escape counts, consortium name, rename flags, VIP status/level, first-login flag, and a generated LastDate value.
- The handler implements `IHttpHandler` only. No account/password comparison, session identity check, request signature, or authorization branch is visible in this handler.

Classification: confirmed source-level absence of authentication in this handler and confirmed disclosure fields. Whether the endpoint is reachable by an untrusted caller, whether the SQL procedure applies additional row restrictions, and whether deployment routing/network controls protect it remain unverified. Do not label it a confirmed unauthenticated data leak until those boundaries are checked.

### Credential material in tracked configuration

- `Tank.Request/StaticFunction.cs` loads the RSA private key from the `privateKey` application setting.
- The tracked `Tank.Request/Web.config` contains that private-key setting, database connection strings with credentials, and login/integration shared-key settings.
- The tracked `Tank.Flash/Web.config` also contains a database connection string with credentials.
- Secret values are intentionally omitted from this knowledge base. If any committed value is active in a deployed environment, treat it as exposed to repository readers and rotate it. Removing a value in a later commit does not remove it from Git history; move secrets to protected deployment configuration and review repository access/history.

Classification: confirmed secret material is present in tracked configuration files. Whether the values are still valid or used in production is unverified.

### Evidence locations on Re-DDT

The following files were read from `Re-DDT` at commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`:

- `Tank.Request/LoginSelectList.ashx.cs`: password parameter is discarded; list query is keyed only by username.
- `Bussiness/PlayerBussiness.cs`: `GetUserLoginList()` calls `SP_Users_LoginList` with only `@UserName`.
- `Road.Flash/Road.Flash/FlashUtils.cs`: exact role metadata serialized in each list item.
- `Tank.Request/StaticFunction.cs`: RSA private key is loaded from application configuration.
- `Tank.Request/Web.config` and `Tank.Flash/Web.config`: tracked credential-bearing settings.
- `Tank.Request/CreateLogin.aspx.cs` and `Bussiness/Interface/BaseInterface.cs`: IP allowlist call remains commented; signed timestamp-like field is not checked for freshness by `UnEncryptLogin()`.

No files in `Re-DDT` were modified.

### Next source-only tracing tasks

1. Trace the client call site and exact request construction for `LoginSelectList.ashx`; establish whether it is used in the current Flash login flow.
2. Trace the Loading/bootstrap path that supplies `AccountInfo.Key`, account identity, and password to Flash; establish whether the web RSA public key is distributed safely.
3. Map every consumer of the credential-bearing settings and determine which values are deployment-specific, stale, or active before recommending rotation.
4. Continue tracing the Game↔Center approval/rejection path and pending-client cleanup without touching the SQL backup files.

Status remains ANALYZED, not VERIFIED as an exploitable issue: handler behavior and tracked secret presence are source-confirmed; runtime reachability, database-side restrictions, and active secret validity remain unverified.

## 30. Legacy Tank.Flash membership login path and request-contract mismatch (2026-12-24)

A separate legacy web login path exists alongside the PHP Launcher → CreateLogin.aspx path. Keep these flows distinct.

### Membership authentication and session staging

- `Tank.Flash/checkuser.ashx.cs` validates the submitted username/password through `MemberShipBussiness.CheckUsername()`, first against the configured `SiteTitle`, then against `GameAdmin`.
- On success it stores username/password in the ASP.NET Session and calls `LoadingManager.Add(username, password)` (or the admin overload).
- `LoadingManager` keeps an in-memory per-account record with password and timestamp. `Login()` compares the supplied password and enforces the configured timeout; a periodic timer removes expired records.
- `Tank.Flash/loading.htm` calls `LoginGame.aspx` after page load. `LoginGame.aspx.cs` checks the session and the corresponding LoadingManager record, generates a GUID-like temporary password, and calls the configured `BaseInterface.LoginUrl`. If the remote response is `0`, it returns the configured Flash URL with `user` and `key` query parameters.

### Checked-in request format does not match CreateLogin.aspx

The tracked `Tank.Flash/Web.config` sets `LoginUrl` to the Request application's `CreateLogin.aspx` endpoint. However:

- `Tank.Flash/LoginGame.aspx.cs` constructs its signed content as six pipe-separated fields: account, generated password, literal `srv`, literal `login`, timestamp, signature.
- `Bussiness/Interface/BaseInterface.UnEncryptLogin()`, used by `Tank.Request/CreateLogin.aspx.cs`, interprets the first three fields as account, password, timestamp-like value and compares the fourth field (`strArray[3]`) against the expected MD5 digest.
- For the six-field payload above, the fourth field is the literal `login`, not the signature. The signature is at a later index. Therefore, with the checked-in configuration and matching source versions, this legacy LoginGame request does not satisfy the CreateLogin signature contract and should be rejected.

Classification: confirmed source/config contract mismatch. Whether this route is actually deployed or used is unverified; it may be stale legacy code or may rely on a different deployed endpoint/configuration. Do not treat it as the active PHP Launcher path.

### Separate playgame.aspx observation

`Tank.Flash/playgame.aspx.cs` is another page that checks Session and `LoadingManager.Login(Request["user"], Session["password"])`. Its check does not explicitly compare the request's `user` value with `Session["username"]`; the password match is against the LoadingManager record keyed by the request user. This creates a conditional account-confusion concern if multiple cached accounts share a password. The page also has a null-check expression that dereferences `Session["username"]` when it is null, but its surrounding catch redirects to the login page. The actual reachability and usage of this page are unverified.

### Evidence locations on Re-DDT

- `Tank.Flash/checkuser.ashx.cs`: membership authentication and Session/LoadingManager creation.
- `Tank.Flash/LoadingManager.cs`: in-memory password comparison and expiry.
- `Tank.Flash/loading.htm`: browser-side call to `LoginGame.aspx`.
- `Tank.Flash/LoginGame.aspx.cs`: temporary password generation, signed content construction, and Flash URL response.
- `Tank.Flash/Web.config`: configured LoginUrl/FlashUrl values.
- `Tank.Request/CreateLogin.aspx.cs` and `Bussiness/Interface/BaseInterface.cs`: receiving endpoint and expected signature field position.

No SQL backup files were inspected in this pass. No files in `Re-DDT` were modified.

## 31. Game↔Center denial path can retain a pending GameClient (2026-12-24)

This source-only pass followed the Game login request after Center validation and inspected the denial cleanup path.

### Order of operations

1. Game.Server/Packets/Client/UserLoginHandler.cs validates the account/password through BaseInterface.LoginGame().
2. Before Center has approved the session, the handler assigns client.Player = new GamePlayer(...), inserts the client into Game.Server.Managers.LoginMgr with LoginMgr.Add(...), and sends the player ID to Center using LoginServerConnector.SendAllowUserLogin(...).
3. Center's ServerClient.HandleUserLogin() calls Center.Server.LoginMgr.TryLoginPlayer(). It sends an approval boolean back to Game.
4. In Game.Server.LoginServerConnector.HandleAllowUserLogin(), a false approval causes an immediate return. That branch does not remove the pending Game LoginMgr entry, clear client.Player, or disconnect the client.
5. Game.Server.Managers.LoginMgr.ContainsUser(string account) scans registered clients and returns true when a client's attached Player.Account matches the account. This means the pending entry can block a subsequent login attempt for the same account.
6. Game.Server.GameClient.OnDisconnect() is the path that clears the corresponding LoginMgr entry, but the Center-denial branch does not itself cause a disconnect.
7. Game.Server.GameServer.PingCheck() disconnects stale clients only when gameClient.Player == null. For a pending login, Player has already been assigned, so this timeout branch does not clean it up.

### Interaction with Center state and expiry

- Center.Server.LoginMgr.TryLoginPlayer() returns false when no staged player record exists. It also returns false when CurrentServer is already non-null and the record is not in the Play state. The Play branch sends a kick-off to the current server; the other rejection cases do not send that kick-off.
- CenterServer.LoginLapseTimerProc() removes expired records only while their state is NotLogin. A record already moved to Logining is not removed by that branch; its LastTime is refreshed.
- A race is possible between successful WCF credential validation and the later Game→Center claim: if the Center cleanup removes a still-NotLogin staged record in that interval, TryLoginPlayer() can reject the claim as missing. The Game denial path then leaves its pending client registered.
- Other denials caused by an already active/logining session may later be resolved by the existing UserOffline/UserOnline notifications and retry/cleanup behavior. Therefore the stale-entry outcome depends on the exact rejection reason and subsequent peer events.

### Classification

Confirmed source behavior: the Game client is attached and registered before Center approval; a false approval does not clean it up; account-level duplicate detection sees the pending entry; and the periodic Game ping check does not time out a client whose Player field is already set.

Conditional impact: a rejection without a later offline/online notification can leave a pending connection that blocks that account's retry until the client is disconnected by some other path. The Center expiry race is one plausible trigger, but no live runtime reproduction has been performed. Classify this as an ANALYZED login availability/cleanup defect, not an authentication bypass.

### Re-DDT evidence at commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

- Game.Server/Packets/Client/UserLoginHandler.cs: assigns Player and adds LoginMgr entry before sending Center approval.
- Game.Server/LoginServerConnector.cs: false approval returns without cleanup; offline notifications can trigger a retry when a pending entry exists.
- Game.Server/Managers/LoginMgr.cs: account-level pending-entry detection and disconnect cleanup.
- Game.Server/GameClient.cs: disconnect cleanup is tied to OnDisconnect.
- Game.Server/GameServer.cs: PingCheck only checks stale PingTime when Player is null.
- Center.Server/ServerClient.cs and Center.Server/LoginMgr.cs: Center approval response and TryLoginPlayer rejection conditions.
- Center.Server/CenterServer.cs: periodic NotLogin expiry cleanup.

No SQL backup files were inspected in this pass. No files in Re-DDT were modified.


## 32. PHP Launcher → FlashVars → Flash login bootstrap (2026-12-24)

This pass traced the checked-in desktop Launcher path around the Flash loading entry. It did not inspect any SQL backup files.

### Confirmed Launcher and PHP sequence

1. `Source Launcher/Launcher/Forms/Login.cs` posts the entered account and password to the configured launcher login endpoint. On a successful response it calls `LoginMgr.Login(username, password)`, retaining the authenticated credentials in the launcher process.
2. `Source Launcher/Launcher/Forms/ServerList.cs` posts `u`, `p`, `srv`, and a locally computed `key` value to `DDTStaticFunc.Host + Resources.PlayGame`. It treats a response beginning with `http` as the Flash launch URL.
3. The same handler splits the response at `?`, assigns the first part to `DDTStaticFunc.Url`, assigns the query portion to `DDTStaticFunc.FlashVars`, and opens `PlayGameInBox`.
4. `Source Launcher/Launcher/Forms/PlayGameInBox.cs` sets the embedded Flash control's Movie to `DDTStaticFunc.Url` and FlashVars to `DDTStaticFunc.FlashVars`, then starts playback. This confirms that the URL query returned by the server is forwarded as FlashVars by the desktop Launcher.
5. `Source Launcher/api/playgame.php` validates the submitted account/password against the launcher membership database, loads the selected server configuration, generates a UUID-like temporary key, and calls that server's `CreateLogin.aspx` with the four-field payload: account, uppercase temporary key, timestamp, and MD5 signature. If CreateLogin returns `0`, it returns a URL shaped as `Loading.swf?user=...&key=...&v=...&rand=...&config=...`.

### Confirmed Flash-side contract

- `Source Flash/src/ddt/DDT.as` exposes `lunch(XML, user, pass, ...)`. It stores the second and third arguments in `_user` and `_pass`, then calls `ConfigParaser.paras(..., StageReferance.stage.loaderInfo, _user)` and `setup()`.
- In `DDT.setup()`, the source constructs `AccountInfo`, assigns `Account = _user` and `Password = _pass`, creates an RSA key from the hardcoded public modulus/exponent in the Flash source, and passes the object to `PlayerManager.Instance.setup()`.
- `Source Flash/src/ddt/data/AccountInfo.as` defines those Account, Password, and RSAKey fields. `PlayerManager.setup()` stores the supplied object.
- `Source Flash/src/login/LoginStateView.as` later reads `PlayerManager.Instance.Account`, constructs the login payload from its Account and Password plus a random six-character value and selected role nickname, encrypts it with the stored RSA key, and posts it to `Login.ashx`.
- `ConfigParaser.paras()` reads the `site` Flash parameter directly, but the shown DDT source does not itself read `user` or `key` from LoaderInfo. Those values enter DDT through the `lunch()` arguments.

### Boundary: Loading.swf handoff remains unverified

The repository tree contains ActionScript source under `Source Flash`, but no tracked `Loading.swf` binary or source for the loading/bootstrap wrapper that maps FlashVars `user` and `key` to the `DDT.lunch()` arguments. Therefore:

- Confirmed: the desktop Launcher forwards the server-returned query string as FlashVars.
- Confirmed: the PHP endpoint returns `user` and `key` parameters after a successful CreateLogin registration.
- Confirmed: the DDT source expects user/password values as `lunch()` arguments and stores them in AccountInfo.
- Not yet confirmed: the exact code in Loading.swf that parses FlashVars and invokes DDT.lunch(), or whether a different intermediate bootstrap performs that mapping.
- Not yet confirmed: whether the deployed Flash binary and server configuration exactly match the checked-in source/configuration.

### Classification

The desktop Launcher → PHP playgame endpoint → CreateLogin registration → returned Loading.swf URL → Launcher FlashVars handoff is supported by checked-in source. The final FlashVars-to-`DDT.lunch()` mapping cannot be proven without the missing Loading.swf/bootstrap source or a matching runtime trace. Do not claim that mapping is fully verified.

### Re-DDT evidence at commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

- `Source Launcher/Launcher/Forms/Login.cs`: launcher account login and LoginMgr credential retention.
- `Source Launcher/Launcher/Forms/ServerList.cs`: selected-server play request, response URL parsing, and FlashVars assignment.
- `Source Launcher/Launcher/Forms/PlayGameInBox.cs`: embedded Flash Movie and FlashVars assignment.
- `Source Launcher/api/playgame.php`: membership credential validation, CreateLogin payload, and Loading.swf URL generation.
- `Source Flash/src/ddt/DDT.as`: `lunch()` arguments and AccountInfo construction.
- `Source Flash/src/ddt/data/ConfigParaser.as`: reads `site` from LoaderInfo parameters.
- `Source Flash/src/ddt/data/AccountInfo.as`, `Source Flash/src/ddt/manager/PlayerManager.as`, and `Source Flash/src/login/LoginStateView.as`: account object storage and later RSA login request construction.

No SQL backup files were inspected in this pass. No files in `Re-DDT` were modified.


## 33. Reassessment: tracked Loading.swf candidate and dynamic LinkFlash mapping (2026-12-24)

This pass corrected the prior Section 32 statement that the repository contains no tracked Loading.swf binary. The binary is present in the Re-DDT tree, but its role in the active Launcher path is not yet established. No SQL backup files were inspected.

### Newly confirmed repository artifacts

- The Re-DDT tree at commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924` contains `Source Flash/FlashSV1/Loading.swf` (188,475 bytes; blob `d11a9a57b0f820e27f8bec1eb3e116397e6a7463`).
- The same folder contains `DDT_Loading.swf` (1,037,625 bytes; blob `edcc38f90de245e985eeebb59c199cf094f1a223`) and `Launcher.swf` (1,338,123 bytes; blob `1cb6096d2c2a4971e16beb263b5d70aef0655dd8`).
- The ActionScript project metadata `Source Flash/.actionScriptProperties` declares `Source Flash.as` as its main application path, but that source file is not present in the Re-DDT tree. The available `Source Flash/src/ddt/DDT.as` is a class exposing `lunch(...)`; the project metadata alone does not prove that this class is the entry point of the tracked `Loading.swf`.
- The checked-in `Source Flash/FlashSV1/config.xml` is an old/static configuration with loopback URLs and a fixed SITE value. It is not evidence that the active Launcher server serves this exact folder or this exact configuration.

### Newly confirmed dynamic server mapping

1. `Source Launcher/api/playgame.php` loads the selected row from the `ServerList` model and constructs the returned URL using `$serverInfo['LinkFlash'] . "Loading.swf?..."`. Therefore the Flash base URL is selected dynamically from the server-list database row, not hardcoded to `Source Flash/FlashSV1`.
2. `Source Launcher/api/models/ServerList.php` maps the model to database table `Server_List`.
3. `Source Launcher/api/login.php` returns the active server IDs and names to the Launcher, but does not return `LinkFlash`; the play endpoint resolves the selected row again on the server side.
4. The Launcher takes the query part of the PHP response and assigns it to FlashVars, as already established in Section 32.

### What this proves and what it does not

- Confirmed: a tracked `Loading.swf` binary exists in the repository; Section 32's statement that no such binary is tracked was incorrect and is superseded by this section.
- Confirmed: the PHP play endpoint appends `Loading.swf` to the database-provided `LinkFlash` base URL.
- Not confirmed: the database value of `LinkFlash`, whether it points to `Source Flash/FlashSV1` or a deployed copy, and whether the tracked binary is byte-for-byte the one served to users.
- Not confirmed: the internal FlashVars parsing and call into `DDT.lunch()`. The checked-in binary could potentially be inspected separately, but the source tree does not include the declared `Source Flash.as` bootstrap source. The ActionScript source currently proves only the `DDT.lunch()` contract, not the wrapper implementation.
- Not confirmed: whether `Loading.swf`, `DDT_Loading.swf`, or another intermediate movie is loaded first in the deployed environment.

### Classification and next evidence needed

The repository contains a plausible Loading.swf candidate, but the active server-to-file mapping remains configuration-dependent. Keep the FlashVars-to-`DDT.lunch()` edge UNVERIFIED until one of the following is obtained: the actual `Server_List.LinkFlash` value for the selected server and a matching deployed file hash; the deployed `Loading.swf` binary; or source/runtime trace for the bootstrap wrapper. Do not infer the mapping from the folder name or the static config file.

### Re-DDT evidence at commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

- `Source Flash/FlashSV1/Loading.swf`, `DDT_Loading.swf`, and `Launcher.swf`: tracked binary presence and blob metadata.
- `Source Flash/.actionScriptProperties`: main application path declaration.
- `Source Flash/FlashSV1/config.xml`: static configuration values; not proof of deployed mapping.
- `Source Launcher/api/playgame.php`: dynamic `LinkFlash` URL construction.
- `Source Launcher/api/models/ServerList.php`: `Server_List` model table mapping.
- `Source Launcher/api/login.php`: Launcher server-list response fields.
- `Source Launcher/Launcher/Forms/ServerList.cs` and `Source Launcher/Launcher/Forms/PlayGameInBox.cs`: FlashVars handoff.

No SQL backup files were inspected in this pass. No files in `Re-DDT` were modified.


## 34. Launcher TLS certificate validation bypass on credential-bearing requests (2026-12-24)

This pass reviewed the transport security of the desktop Launcher's login and play-game POST requests. No SQL backup files were inspected.

### Confirmed code behavior

- `Source Launcher/Launcher/Statics/ControlMgr.cs` method `Post(string url, NameValueCollection param, ...)` appends a `RemoteCertificateValidationCallback` that unconditionally returns `true` to `ServicePointManager.ServerCertificateValidationCallback` before creating a `WebClient` and calling `UploadValues()`.
- The callback accepts certificates regardless of the supplied `SslPolicyErrors`. Because it is appended to the multicast callback delegate, its `true` return value becomes the delegate's return value in the normal no-exception path. This effectively disables server-certificate validation for requests using this process-wide ServicePointManager callback.
- `Source Launcher/Launcher/Forms/Login.cs` calls `ControlMgr.Post(DDTStaticFunc.LoginUrl, param)` with the account name, plaintext password, and locally computed key.
- `Source Launcher/Launcher/Forms/ServerList.cs` calls `ControlMgr.Post(DDTStaticFunc.Host + Resources.PlayGame, param)` with account, password, selected server ID, and key; the response controls the Flash Movie URL and FlashVars.
- `Source Launcher/Launcher/Statics/DDTStaticFunc.cs` initializes `Host` from `Resources.Host` and constructs `LoginUrl = Host + Resources.Login`. The checked-in `Source Launcher/Launcher/Properties/Resources.resx` values are HTTPS host `https://q.gun321.xyz`, login path `/Launcher/Client`, and play path `/Launcher/Client/PlayGame`.

### Security impact

- A network attacker able to perform an active TLS man-in-the-middle attack against the Launcher can present an untrusted, expired, hostname-mismatched, or otherwise invalid certificate without the callback rejecting it.
- On the login request, the attacker may capture the submitted account password because the Launcher sends it in the POST body.
- On the play request, the attacker may capture the same credential material and/or alter the returned launch URL and query parameters before the Launcher forwards them to FlashVars.
- The finding is a client-side transport-authentication failure. It does not by itself prove that an attacker can bypass the PHP membership check or the game's later RSA login; it exposes the credential and bootstrap handoff to active network interception.

### Classification and caveats

Classify as CONFIRMED TLS server-certificate validation bypass in the checked-in Launcher code, with HIGH security impact for credential confidentiality and launch-response integrity when the attacker has a network position capable of active interception. The source proves the callback and the credential-bearing call sites. It does not prove that a production binary is identical to this source or that an attacker has a suitable network position.

The same certificate-validation callback pattern is also present in `ControlMgr.Request()`, `PostString()`, and `Get()`; assess their call sites separately if extending the review. This section focuses on the confirmed login and play-game paths.

### Re-DDT evidence at commit 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

- `Source Launcher/Launcher/Statics/ControlMgr.cs`: callback that always returns true in `Post()`.
- `Source Launcher/Launcher/Forms/Login.cs`: credential-bearing login POST.
- `Source Launcher/Launcher/Forms/ServerList.cs`: credential-bearing play POST and launch response handling.
- `Source Launcher/Launcher/Statics/DDTStaticFunc.cs`: Host and LoginUrl construction.
- `Source Launcher/Launcher/Properties/Resources.resx`: checked-in HTTPS host and endpoint paths.

No SQL backup files were inspected in this pass. No files in `Re-DDT` were modified.


## 23. Cross-repository ActionScript source identity verification (2026-12-24)

### Verification baseline

- The `main` branch of `KaraChicken/DDTank41` resolves to commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`, matching the immutable Re-DDT source baseline used throughout this document.
- The independent `AI-KNOWLEDGE` branch remains separate; its pre-update HEAD was `c6c53b20c2b7e224e3e8f7865f9bc8545e0df6f6`.
- Comparisons below use Git blob SHA values returned by fetching the actual files. Matching blob SHA means identical file contents, not merely similar class names or behavior.

### Exact matches across repositories

The following six ActionScript files in `KaraChicken/DDTank41` (`main`) have the same blob SHA as the corresponding files in both `pnkl1999/DDTank41` at commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924` and `nguyenhuuninhneu/DDTank41` (default branch):

| File | Git blob SHA |
|---|---|
| `Source Flash/src/ddt/DDT.as` | `bd27bc7dbecc6347023f8ddd1a3633236dfb1bc9` |
| `Source Flash/src/login/LoginStateView.as` | `9cecad646ab0146270a60d91d23a60433e43ae8d` |
| `Source Flash/src/ddt/data/AccountInfo.as` | `1ed0272f530701f807d0698df7d3c90a1c2b15ff` |
| `Source Flash/src/ddt/manager/PlayerManager.as` | `c28d4275228a680ac555dc519d6b047c5fff1889` |
| `Source Flash/src/ddt/manager/ServerManager.as` | `5411d8e9a29a649a872d351551acc41cbdcf2129` |
| `Source Flash/src/ddt/manager/GameSocketOut.as` | `d5c7615311b18a77c38e34e0f4984e686803faec` |

A third independent mirror, `AloneInAbyss/ddtank-server-files-remake`, was also checked: its `DDT.as`, `LoginStateView.as`, and `AccountInfo.as` have the same respective blob SHA values listed above. The remaining three files were not checked in that repository during this pass.

### Interpretation and scope

- The six-file identity match establishes that these repositories contain byte-for-byte identical copies of the listed Flash client source files at the checked refs.
- The `DDT.as` / `LoginStateView.as` / `AccountInfo.as` findings already documented in this file can therefore be cross-referenced to the two additional repositories without treating them as independent behavioral implementations; identical blobs are duplicate source evidence, not independent corroboration of runtime behavior.
- `PlayerManager.as`, `ServerManager.as`, and `GameSocketOut.as` are now verified as the exact source files used by the existing login-flow analysis baseline. Their behavior should be traced from these files and then compared against the corresponding server-side handlers in the same commit.
- This check does not prove that the deployed `Loading.swf` was compiled from these six source files, nor that the compiled SWF is reproducible from the tracked ActionScript tree. The loader/bootstrap binary boundary and missing project entry source remain separate questions.
- No files in `Re-DDT` / `main` were modified. This section is recorded only in `AI-KNOWLEDGE`.

### Source references

- `KaraChicken/DDTank41` baseline commit: https://github.com/KaraChicken/DDTank41/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924
- `pnkl1999/DDTank41` baseline commit: https://github.com/pnkl1999/DDTank41/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924
- `nguyenhuuninhneu/DDTank41`: https://github.com/nguyenhuuninhneu/DDTank41
- `AloneInAbyss/ddtank-server-files-remake`: https://github.com/AloneInAbyss/ddtank-server-files-remake

### Next tracing tasks

1. Trace `ServerManager.as` and `GameSocketOut.as` method-by-method, then compare packet IDs, fields, and state transitions with the matching `Game.Server` and `Center.Server` handlers.
2. Extend blob-identity comparison to the remaining Flash `src/` tree and relevant loader/decompiled-source repositories; record differing files separately rather than assuming all forks are identical.
3. Keep compiled-SWF provenance distinct from AS3 source identity until the exact SWF-to-source build relationship is demonstrated.

## 35. Full Flash ActionScript source-tree identity comparison (2026-12-24)

### Comparison method and baseline

- Target repository: `KaraChicken/DDTank41`, `main`, commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.
- Compared the complete recursive Git tree under `Source Flash/src/`, matching each file by exact repository-relative path and Git blob SHA.
- The target subtree contains 2,518 files: 2,517 `.as` files and one `.bak` file. The recursive tree responses were not truncated.

### Full-tree results

| Repository and ref | Files in subtree | Identical blobs | Different | Missing | Extra |
|---|---:|---:|---:|---:|---:|
| `pnkl1999/DDTank41` at `7fcb55290e4c7aabd6887d3c1ccd2621b5080924` | 2,518 | 2,518 | 0 | 0 | 0 |
| `nguyenhuuninhneu/DDTank41` default branch, tree `83ffc8d5a047987c8c9b21f10bba8318142af9a4` | 2,518 | 2,518 | 0 | 0 | 0 |
| `AloneInAbyss/ddtank-server-files-remake` `main`, tree `fcf67e3f519bf14a7003aa81ea916b8793db57ac` | 2,518 | 2,518 | 0 | 0 | 0 |

All three comparison repositories match the target on every path and blob SHA in this subtree. No differing, missing, or additional paths were found.

### Interpretation and limits

- This supersedes Section 23's partial six-file comparison and its statement that only three files had been checked in the AloneInAbyss repository. The complete `Source Flash/src/` subtree has now been compared in all three mirrors.
- The four repositories contain byte-for-byte identical copies of this ActionScript source subtree at the checked refs. These are duplicate copies of one source snapshot, not four independent implementations and not independent confirmation of runtime behavior.
- This result establishes source-tree identity only. It does not establish which repository was the original source, the historical direction of copying, that the tracked SWF binaries were built from these AS3 files, or that any of the checked binaries match the deployed files.
- The single `.bak` file under this source subtree was counted and compared by blob SHA only; no SQL backup restoration or stored-procedure inference was performed.
- No files in `Re-DDT` / `main` were modified. This result is recorded only in `AI-KNOWLEDGE`.

### Source references

- `KaraChicken/DDTank41` baseline: https://github.com/KaraChicken/DDTank41/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924
- `pnkl1999/DDTank41` matching baseline: https://github.com/pnkl1999/DDTank41/tree/7fcb55290e4c7aabd6887d3c1ccd2621b5080924
- `nguyenhuuninhneu/DDTank41`: https://github.com/nguyenhuuninhneu/DDTank41
- `AloneInAbyss/ddtank-server-files-remake`: https://github.com/AloneInAbyss/ddtank-server-files-remake

### Next tracing tasks

1. Use the now-established common source snapshot to trace `ServerManager.as` and `GameSocketOut.as` method-by-method, mapping packet IDs, fields, and state transitions to the matching `Game.Server` and `Center.Server` handlers.
2. Separately compare loader binaries, project metadata, and any decompiled bootstrap source; do not infer SWF build provenance from AS3 blob identity.
3. Keep the three SQL stored-procedure definitions and their transactional/duplicate-item/failure semantics marked UNVERIFIED until authoritative SQL definitions are available.

## 36. Flash LOGIN request and successful-login response contract cross-check (2026-12-24)

This pass used the byte-identical Flash source snapshot established in Section 35 and compared its login packet serialization/deserialization against the server implementation at the same Re-DDT baseline. No SQL backup files were inspected.

### Client LOGIN request: exact packet contract

- `Source Flash/src/ddt/data/socket/ePackageType.as` defines `LOGIN = 1`.
- `Source Flash/src/ddt/manager/GameSocketOut.as` method `sendLogin(AccountInfo)` creates `PackageOut(ePackageType.LOGIN)`, writes the client build version and desktop type as two integers, then appends the RSA-encrypted payload.
- Before RSA encryption, the payload is serialized as a 7-byte UTC timestamp (year as short, then month/day/hour/minute/second as bytes), followed by an 8-byte random stream key, followed by UTF-8 text `Account + "," + Password`. The client resets the stream key before sending and installs the new random key after sending the LOGIN packet.
- `Game.Server/Packets/ePackageType.cs` also defines `LOGIN = 1`; `UserLoginHandler` is registered for that packet code. It reads version and client type, reads the remaining bytes, RSA-decrypts for the normal client type, copies bytes 7 through 14 into the stream key, and parses UTF-8 account/password text beginning at offset 15. It accepts the credential segment only when splitting on comma yields exactly two fields.
- After parsing, the handler rejects an account already present in Game `LoginMgr`, calls `BaseInterface.LoginGame(user, pass, AreaID, ref isFirst)`, and on the normal existing-player branch assigns `client.Player`, adds the client to Game `LoginMgr`, and requests Center approval with `SendAllowUserLogin(playerId)`.

This confirms the client/server packet field order and offsets from both ends of the checked-in source. It does not establish that the server's RSA key deployment matches the public key embedded in the shipped Flash binary.

### Server approval and login-success response

- `Game.Server/LoginServerConnector.HandleAllowUserLogin()` reads the player ID and approval boolean from the Center response. A false approval returns immediately. A true approval resolves the pending client through `LoginMgr.LoginClient(playerId)` and calls `GamePlayer.Login()`.
- `GamePlayer.Login()` adds the player to `WorldMgr`, loads the player record, and calls `Out.SendLoginSuccess()` before sending subsequent public-player, date/time, daily-award, and other initialization packets.
- `Game.Server/Packets/Packets/AbstractPacketLib.SendLoginSuccess()` emits packet code 1. Its payload begins with a success byte 0, followed by player and account state fields.
- The client `ServerManager.__onLoginComplete()` handles the same LOGIN response packet. It reads the initial result byte; on zero it marks `SocketManager.isLogin = true`, reads the player-state payload, and transitions to the main state. A nonzero result shows the server-link error alert.
- A mechanical comparison of the ordered primitive serialization calls in `AbstractPacketLib.SendLoginSuccess()` and the corresponding reads in `ServerManager.__onLoginComplete()` found 86 writes and 86 reads. Their primitive type sequences match exactly (`WriteByte/readByte`, `WriteInt/readInt`, `WriteString/readUTF`, `WriteDateTime/readDate`, and `WriteBoolean/readBoolean`); no type-order mismatch was found. This establishes framing/type-order agreement, not the semantic correctness of every field value.

### Server selection and timeout note

- `ServerManager.searchAvailableServer()` uses `DDT.SERVER_ID` as a direct list index when it is not -1. Otherwise it prefers the first server in `UNIMPEDED` state, then the first `HALF` state, and finally list element zero.
- `connentServer()` rejects null selection, applies the configured MustLevel/LowestLevel checks, avoids reconnecting to the already logged-in same endpoint, and rejects `ALL_FULL` and `MAINTAIN` states before connecting.
- The class declares `CONNENT_TIME_OUT = 30000` and a `Timer` field, but the source file contains no use of either beyond their declarations. Do not treat this constant as proof that a 30-second connection timeout is implemented in this class.
- `ServerListAnalyzer` copies XML `Item` properties into `ServerInfo` and then adds 69 to the supplied Port. The upstream source of the XML port value and the reason for this adjustment have not yet been traced.

### Classification

Confirmed: the checked-in Flash client and Game Server agree on LOGIN packet code, request field ordering/offsets, and successful-login response primitive type ordering. The response parser consumes the same 86 primitive fields that the server writes. The separate Center approval step remains between credential validation and `GamePlayer.Login()`.

Not established: the production Flash binary's source provenance, runtime endpoint/configuration, deployed RSA key correspondence, or whether the server-list XML port is intended to be pre-adjusted before the client adds 69.

### Re-DDT evidence at commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

- `Source Flash/src/ddt/manager/GameSocketOut.as`: LOGIN request serialization.
- `Source Flash/src/ddt/manager/ServerManager.as`: LOGIN response parsing and server selection.
- `Source Flash/src/ddt/data/socket/ePackageType.as`: client LOGIN packet code.
- `Source Flash/src/ddt/data/analyze/ServerListAnalyzer.as` and `Source Flash/src/ddt/data/ServerInfo.as`: server-list parsing and endpoint fields.
- `Game.Server/Packets/ePackageType.cs`: server LOGIN packet code.
- `Game.Server/Packets/Client/UserLoginHandler.cs`: LOGIN request parsing and Center approval request.
- `Game.Server/LoginServerConnector.cs`: Center approval handling.
- `Game.Server/GamePlayer.cs`: player login initialization.
- `Game.Server/Packets/Packets/AbstractPacketLib.cs`: LOGIN success response serialization.

No SQL backup files were inspected. No files in `Re-DDT` / `main` were modified.

## 37. Server-list port transformation and RSA key-path audit (2026-12-24)

### Server-list port transformation: both sides traced

The earlier unexplained client-side `+69` has now been traced to a matching server-side `-69`:

1. `Bussiness/ServiceBussiness.GetServerList()` calls stored procedure `SP_Service_List` and maps its returned `Port` column into `ServerInfo.Port`. The method also reads the server row's ID, IP, name, state, online count, capacity/room values, RSA field, and level limits. The stored procedure body and actual database row values remain unverified.
2. `Center.Server/ServerMgr.Start()` loads the service rows through `ServiceBussiness.GetServerList()`, initializes each loaded server's in-memory `State = 1` and `Online = 0`, and stores it in the Center server list. `ReLoadServerList()` refreshes the corresponding in-memory fields from the same database-backed service list.
3. `Center.Server/CenterService.GetServerList()` exposes ID, name, IP, Port, state, level limits, and online count through the Center service DTO.
4. `Tank.Request/ServerList.ashx.cs` obtains that DTO list through `CenterServiceClient.GetServerList()`, skips rows with `State == -1`, and serializes each remaining row with `s.Port - 69`.
5. `Source Flash/src/ddt/data/analyze/ServerListAnalyzer.as` copies the XML item properties into `ServerInfo` and then applies `Port = Port + 69`.

Thus, for a row passing through this exact endpoint/parser pair, the arithmetic transformations cancel: `(database Port - 69) + 69 = database Port`. The final client-side port equals the Port supplied by `SP_Service_List`, subject to the endpoint and XML actually being this route. The origin of the database Port values, and whether the configured endpoint is the deployed endpoint, remain unverified.

### HTTP web-login RSA key: source/config correspondence confirmed

- `Source Flash/src/ddt/DDT.as` embeds a public RSA modulus and exponent when it builds the account's RSA key.
- `Tank.Request/Web.config` contains an appSetting named `privateKey` with a complete RSA private-key XML value. The private-key value is intentionally not reproduced in this knowledge record.
- `Tank.Request/StaticFunction.cs` reads `ConfigurationSettings.AppSettings["privateKey"]` and passes it to `CryptoHelper.GetRSACrypto()`.
- `Road.Flash/Road.Flash/CryptoHelper.cs` imports that XML key using `RSACryptoServiceProvider.FromXmlString()`; `Tank.Request/Login.ashx.cs` decrypts the incoming `p` parameter through `StaticFunction.RsaCryptor`.
- A direct value comparison (without reproducing the key material) confirms that the modulus in this Web.config private key equals the public modulus embedded in `DDT.as`. This ties the checked-in Flash public key to the HTTP `Tank.Request/Login.ashx` private-key configuration at this source revision.
- Security note: a complete RSA private key is committed in the tracked `Tank.Request/Web.config`. This is confirmed source-controlled private-key material, not merely a public key. Whether this exact key was ever used in a live deployment is not established here. If it was used outside a test environment, treat it as compromised and rotate it; removing it from the current file alone would not erase it from Git history.

### Separate Game socket LOGIN RSA path: not yet tied to the same key

- `Game.Server/Managers/WorldMgr.Init()` initializes its RSA decryptor from `GameServer.Instance.Configuration.PrivateKey`.
- `Game.Server/GameServerConfig.cs` declares a `PrivateKey` configuration property, and the server uses that value for Game socket LOGIN decryption in `UserLoginHandler`.
- The checked-in tree at the baseline does not contain a Game Server deployment config file/value that establishes which private key is supplied to this property. Therefore, the HTTP Web.config key match above must not be generalized to the Game socket login path. The Game socket RSA key correspondence remains UNVERIFIED.
- The RSA key values were not copied into this record. No repository files outside `AI-KNOWLEDGE` were changed.

### Evidence files at Re-DDT baseline `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

- `Bussiness/ServiceBussiness.cs`: `GetServerList()` and stored procedure call `SP_Service_List`.
- `Center.Server/ServerMgr.cs`: initial server-list load and refresh.
- `Center.Server/CenterService.cs`: Center service DTO projection.
- `Tank.Request/ServerList.ashx.cs`: HTTP XML endpoint and Port minus 69.
- `Source Flash/src/ddt/data/analyze/ServerListAnalyzer.as`: XML parsing and Port plus 69.
- `Source Flash/src/ddt/DDT.as`: embedded Flash RSA public key.
- `Tank.Request/Web.config`: configured HTTP login private key (value intentionally redacted from this record).
- `Tank.Request/StaticFunction.cs`: appSettings lookup for `privateKey`.
- `Road.Flash/Road.Flash/CryptoHelper.cs`: RSA XML import and decryption helper.
- `Tank.Request/Login.ashx.cs`: HTTP login request decryption.
- `Game.Server/Managers/WorldMgr.cs`, `Game.Server/GameServerConfig.cs`, and `Game.Server/Packets/Client/UserLoginHandler.cs`: separate Game socket RSA configuration and decrypt path.

No SQL backup restoration or stored-procedure body analysis was performed. The body of `SP_Service_List` remains unknown.


## 38. Game socket RSA key resolved to the checked-in Road.Service host configuration; service-list DB source traced to configured database (2026-12-24)

### Game Server configuration path: confirmed

- The actual Game Server host project in this tree is `Road.Service`, not a standalone `Game.Service` project. `Road.Service/Program.cs` registers `ConsoleStart` and `ServiceRun`; when no command-line action is supplied, it defaults to `--start`.
- The console path in `Road.Service/Actions/ConsoleStart.cs` constructs `new GameServerConfig()` and starts `GameServer.Instance`. The Windows-service path in `Road.Service/GameServerService.cs` also constructs `new GameServerConfig()` before starting the server.
- `Road.Service/Road.Service.csproj` explicitly copies `App.config` to the output directory. As the entry assembly for both Road.Service execution paths, the process reads the corresponding .NET application configuration (normally emitted as `Road.Service.exe.config`).
- `Game.Server/GameServerConfig.cs` calls `Load(typeof(GameServerConfig))`. `Game.Base/Config/BaseAppConfig.cs` loads each `ConfigProperty` through `ConfigurationManager.AppSettings`; therefore the `PrivateKey` value comes from the Road.Service host process's appSettings, not from the unused `./config/serverconfig.xml` FileInfo constructed in `GameServerService.StartServer()`.
- The tracked `Road.Service/App.config` contains a complete RSA private-key XML value under appSetting `PrivateKey`. The value is intentionally not reproduced in this record.
- `Game.Server/Managers/WorldMgr.Init()` passes `GameServer.Instance.Configuration.PrivateKey` to `RSACryptoServiceProvider.FromXmlString()`, confirming that this host-configured value is the Game socket RSA decryptor input.
- Direct local comparison (without recording key material) confirms that the complete RSA private-key XML in `Road.Service/App.config` is byte-for-byte identical to the complete private-key XML in `Tank.Request/Web.config`. Its public modulus also equals the modulus and exponent pair embedded in `Source Flash/src/ddt/DDT.as`. This closes the earlier Section 37 uncertainty about whether the checked-in Game socket configuration uses the same key as the checked-in Flash client: the source/config values match.
- This is evidence of checked-in configuration and project wiring, not proof that a particular production deployment ran this exact configuration. Since the same complete private key is committed in both tracked configuration files, treat it as exposed if it was ever used in a live environment; rotate it in any such environment and assess Git-history exposure. Do not reproduce the key in reports or logs.

### Service-list database origin: narrowed, stored procedure body still unavailable

- `Bussiness/BaseBussiness.cs` constructs its database wrapper as `new Sql_DbObject("AppConfig", "conString")`.
- `SqlDataProvider/BaseClass/Sql_DbObject.cs` maps the `AppConfig` source to `ConfigurationSettings.AppSettings[Conn_DB]`, so the wrapper uses the host process's `conString` appSetting. Its `GetReader()` method sets `CommandType.StoredProcedure` and executes the supplied procedure name.
- The tracked `Road.Service/App.config` configures `conString` to the `Project_Player34` catalog. Therefore, for the checked-in Road.Service host configuration, `ServiceBussiness.GetServerList()` calls `SP_Service_List` against that configured primary database connection. This identifies the configured database/catalog, not the stored procedure's underlying table or query.
- The repository tree contains only the three previously excluded database backup files under `Database/` and no tracked `.sql` scripts. No backup was opened or restored. The body of `SP_Service_List`, its table schema, seed rows, and actual runtime DB values remain UNVERIFIED.
- `SqlDataProvider/Data/ServerInfo.cs` confirms the in-memory row fields consumed by the C# mapping, but it does not establish the database table schema or stored procedure implementation.

### Classification and limits

Confirmed: the Road.Service host appSettings supply the Game Server RSA private key; that complete key equals the HTTP Tank.Request private-key XML and its public portion matches the Flash client key. The C# service-list reader uses the `conString` appSetting and invokes `SP_Service_List` as a stored procedure against the configured `Project_Player34` catalog.

Not established: whether the checked-in host configuration was deployed unchanged, which database tables or joins implement `SP_Service_List`, the actual service rows/Port values, or whether any live environment still uses the exposed private key.

### Evidence files at Re-DDT baseline `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

- `Road.Service/Program.cs`, `Road.Service/Actions/ConsoleStart.cs`, and `Road.Service/GameServerService.cs`: console/service entry paths and GameServerConfig construction.
- `Road.Service/Road.Service.csproj` and `Road.Service/App.config`: host configuration deployment/copy behavior and appSettings (private key redacted from this record).
- `Game.Server/GameServerConfig.cs` and `Game.Base/Config/BaseAppConfig.cs`: configuration property loading through .NET appSettings.
- `Game.Server/Managers/WorldMgr.cs`: RSA decryptor initialization from GameServerConfig.PrivateKey.
- `Source Flash/src/ddt/DDT.as` and `Tank.Request/Web.config`: public key and HTTP private-key comparison references.
- `Bussiness/BaseBussiness.cs`, `SqlDataProvider/BaseClass/Sql_DbObject.cs`, `Bussiness/ServiceBussiness.cs`, and `Road.Service/App.config`: stored procedure execution mode and configured DB catalog.
- `SqlDataProvider/Data/ServerInfo.cs`: C# service-row model.

No SQL backup restoration or stored-procedure body analysis was performed. No files in `Re-DDT` / `main` were modified.


## Section 39: SQL access surface inventory and evidence-based data-format specification (initial repository-wide pass)

### Scope and baseline

- Re-DDT remains read-only at baseline commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.
- This pass inspected the shared SQL access layer, the principal `Bussiness` data-access classes, the `Tank.Data` business/data layer, the Center server-list consumer, and the web endpoints that delegate into business classes.
- The three `Database/*.bak` files were not opened, restored, or analyzed. No SWF or SQL decompiler was used.
- This is an inventory of checked-in source-level SQL touchpoints, not a claim that every runtime code path or external library has been exhausted. Procedure bodies, database schemas, and live data remain outside the available evidence.

### SQL connection / execution topology

1. `Bussiness/BaseBussiness.cs` constructs `Sql_DbObject("AppConfig", "conString")`. `SqlDataProvider/BaseClass/Sql_DbObject.cs` resolves that mode through `.NET appSettings[conString]`. The checked-in `Road.Service/App.config` value was previously observed to target SQL catalog `Project_Player34`; this is a checked-in host configuration fact, not proof of a deployed runtime connection.
2. `Bussiness/MemberShipBussiness.cs` uses a separate `AppConfig` key named `membershipDb`. Its actual target catalog is not established here.
3. `Tank.Data/Tank/Data/BaseBussiness.cs` constructs `Sql_DbObject("WebConfig", "DefaultConnection")`, which resolves through `ConfigurationManager.ConnectionStrings["DefaultConnection"]`. Its target catalog must be assessed independently from the `Bussiness` connection.
4. `Bussiness/CountBussiness.cs` bypasses `Sql_DbObject` and calls `DAL.SqlHelper.BeginExecuteNonQuery` with a connection string supplied at runtime through `SetConfig(connectionString, ...)`. This is a separate SQL execution path; the connection-string source and DAL implementation require further tracing.
5. The common `Sql_DbObject` supports both `CommandType.StoredProcedure` and `CommandType.Text`. Stored-procedure methods include `RunProcedure`, `GetReader`, and `GetDataTable`; text methods include `Exesqlcomm`, `GetRecordCount`, `GetDataTableBySqlcomm`, `GetDataSetBySqlcomm`, and `FillSqlDataReader`. Parameterized overloads add supplied `SqlParameter` objects; callers can set output direction. A wrapper's existence does not prove that a particular call uses a transaction.
6. `Tank.Data.BaseBussiness.GetColumnsName()` queries `INFORMATION_SCHEMA.COLUMNS`. Its `GetPage()` invokes `SP_CustomPage` with `@QueryStr`, `@QueryWhere`, `@PageSize`, `@PageCurrent`, `@FdShow`, `@FdOrder`, `@FdKey`, and output `@TotalRow`. The dynamic SQL behavior inside that procedure is unknown.

### Confirmed source-level SQL touchpoint groups

- `Bussiness/PlayerBussiness.cs`: broad account/player/game persistence surface, including login/activation, account registration, users, items, mail, auction, friends, marriage, quest, achievement, pet, farm, activity, VIP, ranking, and user-state procedures. This file contains a large number of distinct stored-procedure calls and result-reader mappings; each procedure must be catalogued individually before attempting SQL reconstruction.
- `Bussiness/ConsortiaBussiness.cs`: consortium/guild creation, membership, applications, alliances, duties, equipment control, permissions, wealth, levels, and updates.
- `Bussiness/ProduceBussiness.cs`: mostly configuration/template reads (cards, items, shops, quests, maps-related content, pets, rewards, strengthening, titles, totems, etc.) plus a small number of updates.
- `Bussiness/ServiceBussiness.cs`: service list/config, server edition, rates, fight rates, and server statistics. Confirmed service procedure names include `SP_Service_List`, `SP_Service_ListByIP`, `SP_Service_Single`, `SP_Service_Update`, and `SP_Service_UpdateRSA`.
- Other direct `Bussiness` classes observed: `ActiveBussiness`, `AreaBussiness`, `CookieInfoBussiness`, `ManageBussiness`, `MapBussiness`, `PveBussiness`, `UserInfoBussiness`, `OrderBussiness`, `MemberShipBussiness`, `CountBussiness`, and the shared paging bases. These are not assumed to be the only classes until the remaining repository scan is completed.
- `Tank.Data/Tank/Data/PlayerBussiness.cs`: in addition to stored procedures, contains direct text SQL against `Active_Number`, `Sys_Users_Texp`, `Sys_Users_Goods`, `V_Sys_Users_Detail`, `Sys_Users_Detail`, `Sys_Users_Extra`, and `Sys_Active_System_Data`.
- `Tank.Data/Tank/Data/ServerBussiness.cs`: direct `SELECT/INSERT/UPDATE/DELETE` statements against `Server_List` and `AreaConfig`.
- `Tank.Data/Tank/Data/WebBussiness.cs`: direct text SQL against `Combine_Table`, `Languages`, `Url_Tank`, `Category`, `Table_Games`, `Table_Games_Design`, `Top`, and `Top_Award`.
- `Tank.Request` endpoints such as `Login.ashx.cs` and `ServerList.ashx.cs` delegate through business/service layers rather than showing direct SQL in the inspected endpoint code. This does not make them SQL-independent; they are upstream callers of those layers.
- `Center.Server/ServerMgr.cs` loads and reloads server data through `ServiceBussiness.GetServerList()`; it is a consumer of the SQL-backed business layer, not a separate direct SQL implementation in the inspected file.

### Direct SQL table/column evidence (not inferred from C# model names)

The following names are confirmed because they appear in literal SQL statements in tracked source. This establishes the referenced object/column names in the source query, not the complete database schema, constraints, indexes, triggers, or stored-procedure dependencies.

- `Server_List`: literal insert/update column set `ID, Name, IP, Port, State, Online, Total, Room, Remark, RSA, MustLevel, LowestLevel, NewerServer, ZoneId`.
- `AreaConfig`: literal insert/update column set `AreaID, AreaServer, AreaName, DataSource, Catalog, UserID, Password, CrossChatAllow, CrossPrivateChat, RequestUrl, Version`. No credential values are recorded here.
- `Combine_Table`: `Name, Type, IdEntityColumn, ConditionColumn1..ConditionColumn4` (plus identity `ID` referenced by CRUD).
- `Languages`: `Name, ShortName` (plus identity `ID`).
- `Url_Tank`: `Name, Detail, Resource` (plus identity `ID`).
- `Category`: `CategoryID, Name` (plus identity `ID`).
- `Table_Games`: `Name, Type, Class, Keys, XmlName` (plus identity `ID`).
- `Table_Games_Design`: `TableID, Name, Type, IdEntity, IsPrimary, IsNotNull, IsShowHide, TableGetMax, ColGetMax, Conditon, IntParse` (plus identity `ID`).
- `Top`: `ZoneID, Type, Name, Detail, Condition1, Condition2, GetTable` (plus identity `ID`).
- `Top_Award`: `TopID, Rank, TemplateID, Count, ValidDate, IsBinds, StrengthenLevel, AttackCompose, DefendCompose, AgilityCompose, LuckCompose, MagicAttack, MagicDefend, IsGold, GoldValidate`.
- `Active_Number`: literal source reads/writes `AwardID, ActiveID, PullDown`; the source also reads its full row and computes a dynamic maximum column, so the full schema is not established.
- Other literal names observed in direct SQL: `Sys_Users_Texp`, `Sys_Users_Goods`, `V_Sys_Users_Detail`, `Sys_Users_Detail`, `Sys_Users_Extra`, and `Sys_Active_System_Data`. Their complete column sets require additional line-by-line mapping.

### SQL data-format specification to use for reconstruction

Each discovered database object or stored procedure must be represented with the following record shape. This is a documentation format, not a claim about the original SQL DDL:

| Field | Required content |
|---|---|
| Object ID | Stable identifier, e.g. `PROC:SP_Service_List` or `TABLE:dbo.Server_List` |
| Object kind | Stored procedure / table / view / function / unknown |
| Database context | Connection key and confirmed catalog, or `UNVERIFIED` |
| Source callers | Exact project/file/method and line range |
| SQL operation | SELECT / INSERT / UPDATE / DELETE / EXEC / unknown |
| Parameters | Name, direction, C# type, explicit SqlDbType/size if present, default/null evidence |
| Result columns | Exact reader/DataRow column name, C# conversion/property target, observed CLR type |
| Candidate SQL type | Only when supported; otherwise `UNKNOWN` (do not equate C# int/string/bool with a proven SQL type) |
| Nullability | NOT NULL / NULL / UNKNOWN, with evidence |
| Keys and relations | PK/FK/unique/index only when directly observed; otherwise UNKNOWN |
| Transaction behavior | Explicit begin/commit/rollback evidence, or UNKNOWN |
| Error behavior | Return value, exception handling, output parameters, reader disposal |
| Evidence grade | CONFIRMED-SOURCE / INFERRED / UNVERIFIED |
| Reconstruction status | Exact / partial / candidate-only / blocked |
| Notes | Dynamic SQL, string concatenation, identity handling, row-count assumptions, or security caveats |

For each stored procedure, additionally record its call signature and row contract separately. Example based on `ServiceBussiness.GetServerList()`:

- Procedure: `SP_Service_List` (name and call are CONFIRMED-SOURCE).
- Input parameters: none supplied by this caller (does not prove the procedure has no optional/default parameters).
- Result columns consumed: `ID, IP, Name, Online, Port, Remark, Room, State, Total, RSA, MustLevel, LowestLevel`.
- C# reader conversions: `ID/Online/Port/Room/State/Total/MustLevel/LowestLevel` cast to `Int32`; `IP/Name/Remark/RSA` converted with `.ToString()`.
- SQL types, nullability, table sources, joins, predicates, ordering, and transaction behavior: UNKNOWN until the procedure definition/schema is available.

### Important cautions

- A `SqlDataReader["Column"]` mapping proves a result-set column name and a C# conversion, not a base table column or SQL type.
- A C# `int`, `string`, `bool`, `DateTime`, or `decimal` conversion is not sufficient by itself to assign `INT`, `NVARCHAR`, `BIT`, `DATETIME`, or `DECIMAL` in reconstructed DDL.
- Literal direct SQL can establish referenced table/view names and columns, but `SELECT *` does not reveal the full schema.
- Parameterized statements and concatenated SQL must be recorded distinctly. Some `Tank.Data` direct SQL paths concatenate identifiers/filter values into SQL text; those are source-level facts and should be separately assessed for injection risk, not silently normalized into parameterized SQL.
- `@@IDENTITY` appears in several `Tank.Data/WebBussiness.cs` insert statements. Preserve that as observed behavior; do not replace it with `SCOPE_IDENTITY()` in a purported reconstruction.
- No transaction guarantee, duplicate-item constraint, or rollback behavior can be inferred from the existence of a procedure call alone.
- The actual bodies of the stored procedures listed above, their underlying tables, and their database-side constraints remain UNVERIFIED.

### Next audit work

Continue the repository-wide scan for remaining SQL entry points and connection-string providers, then catalogue the parameter/result mappings of each procedure family. Only after that should candidate DDL/procedure skeletons be drafted, with unknown SQL types and constraints left explicitly unresolved. The `Re-DDT/main` branch was not modified.


## Section 40: Expanded SQL connection topology, helper semantics, and login/service row contracts

### Connection routing (source/config evidence)

- `Sql_DbObject("AppConfig", key)` reads `ConfigurationSettings.AppSettings[key]`; `Sql_DbObject("WebConfig", key)` reads `ConfigurationManager.ConnectionStrings[key].ConnectionString`; the other constructor modes pass the supplied string directly to `SqlConnection`.
- `Bussiness.BaseBussiness` uses `AppConfig/conString`. Checked-in host configs contain a `conString` key in `Center.Service/App.config`, `Fighting.Service/App.config`, `Road.Service/App.config`, `Tank.Request/Web.config`, and `GameAdmin/Web.config`. The previously confirmed Road.Service value targets catalog `Project_Player34`; values from the other configs must not be assumed identical.
- `Tank.Data.PlayerBussiness()` and `Tank.Data.ServerBussiness()` use `WebConfig/crosszoneString`. This key occurs in `Center.Service/App.config`, `Fighting.Service/App.config`, `Road.Service/App.config`, `Tank.Request/Web.config`, and `GameAdmin/Web.config`. Each host's value is an independent configuration value; identical key names do not prove identical database targets.
- `Tank.Data.PlayerBussiness(AreaConfigInfo)` uses the literal connection-string mode (constructor source label `AreaConfig` falls through to the default branch). It builds a connection string from `AreaConfigInfo.DataSource`, `Catalog`, `UserID`, and `Password`, and also sets `AreaName`, `AreaId`, and `Version` from that area record. The credential values are not recorded here. This is a confirmed multi-area/dynamic-database route.
- `Bussiness.MemberShipBussiness` uses `AppConfig/membershipDb`; a key with that name is present in `Tank.Flash/Web.config`. The actual catalog and deployment relationship are not established by the key name alone.
- `Bussiness.CountBussiness` receives a connection string at runtime through `SetConfig`; its call sites and exact source still require tracing.
- `Tank.Data.BaseBussiness` uses `WebConfig/DefaultConnection`. A scan of tracked non-build `.config` files found no `DefaultConnection` entry. Therefore this constructor path is source-confirmed but its checked-in host configuration resolution is UNVERIFIED; it may be supplied by an untracked/hosting config or be stale.
- Do not merge `conString`, `crosszoneString`, `membershipDb`, `DefaultConnection`, and the per-area connection into one database. They are distinct logical connection routes until values are compared safely and deployment context is established.

### SQL helper behavior and what it proves

- `Sql_DbObject.RunProcedure` sets `CommandType.StoredProcedure`, attaches supplied `SqlParameter[]`, and executes `ExecuteNonQuery()`. It returns false when connection opening fails or a `SqlException` is caught; it returns true after a non-exceptional execution. It does not create an explicit transaction in this method.
- `Sql_DbObject.GetReader` likewise uses `CommandType.StoredProcedure` and `ExecuteReader(CommandBehavior.CloseConnection)`. The connection is associated with the reader lifetime; callers commonly close the reader in `finally`.
- `Sql_DbObject.Exesqlcomm` uses `CommandType.Text`, attaches parameters, and calls `ExecuteNonQuery()`. In the inspected overload, local `num` is initialized to zero and never assigned; after a successful command the method returns `num == 0`, i.e. true. SQL exceptions return false. Therefore this wrapper's boolean does not establish affected-row count or distinguish a zero-row update from a successful execution.
- `SqlHelper` supports explicit `SqlTransaction` overloads and assigns the supplied transaction to `SqlCommand.Transaction`. This proves transaction-capable helper APIs exist, not that application call sites use them.
- The `CountBussiness` calls to `SqlHelper.BeginExecuteNonQuery(connectionString, spName, object[])` resolve stored-procedure parameters and then invoke the synchronous `ExecuteNonQuery` overload. Despite the method name, this overload is not using `SqlCommand.BeginExecuteNonQuery()`. A different overload accepting an already-open `SqlConnection` does call `BeginExecuteNonQuery()`; do not conflate the two.
- `SqlHelperParameterCache.DiscoverSpParameterSet()` opens the supplied database connection, sets `CommandType.StoredProcedure`, and calls `SqlCommandBuilder.DeriveParameters()`. Thus the application contains a built-in route to derive stored-procedure parameter metadata from a reachable SQL Server; no SQL decompiler is needed for that parameter-signature step. This does not reveal the procedure body, table relationships, or all result-set semantics.
- In the inspected principal business/data-access classes (`Bussiness.PlayerBussiness`, `ProduceBussiness`, `ConsortiaBussiness`, `ActiveBussiness`, `AreaBussiness`, `MapBussiness`, and `Tank.Data.PlayerBussiness/ServerBussiness/WebBussiness`), no explicit `BeginTransaction`, `SqlTransaction`, `Commit`, or `Rollback` call was found. This is a scoped observation, not proof that no transaction exists anywhere in the repository or inside stored procedures.

### Expanded procedure inventory by data domain

The following counts are distinct procedure-like names extracted from the checked-in call sites in each named file. They are call-site inventory counts, not database object counts; aliases, commented-out calls, and procedures used outside these files can affect interpretation.

- `Bussiness/PlayerBussiness.cs`: 211 distinct procedure-like call names, covering user login/register/activation, item add/update/delete, mail, auction, friends, marriage, quest, achievement, VIP, pets, farm, active systems, ranking, and related player persistence. This file is the largest identified player-state SQL surface.
- `Bussiness/ProduceBussiness.cs`: 97 distinct procedure-like call names, mostly configuration/template reads for cards, items, shops, quests, events, pets, strengthening, suits, titles, totems, and rewards.
- `Bussiness/ConsortiaBussiness.cs`: 48 distinct procedure-like call names, covering guild/consortium membership, applications, alliances, duties, equipment permissions, wealth, level/skill/shop upgrades, and related state.
- `Bussiness/ActiveBussiness.cs`: 6 procedure names.
- `Bussiness/AreaBussiness.cs`: 1 procedure name.
- `Bussiness/MapBussiness.cs`: 2 procedure names.
- `Bussiness/ServiceBussiness.cs`: 14 stored-procedure call sites, including fight rates, rate schedules, server edition/config/records, service list/by-IP/single, and service/config updates.
- `Bussiness/CountBussiness.cs`: 4 stored-procedure names: `Modify_Count_Content`, `SP_Insert_Count_FightInfo`, `SP_Insert_Count_Server`, and `SP_Insert_Count_SystemPay`.
- Other already observed files add cookie info, user info, orders, membership, PVE, maps, administration, and custom paging procedure families. The inventory remains open until all source directories and connection routes are checked.

### Example row/parameter contracts now confirmed at the caller boundary

**Player login procedures**

- `SP_Users_Login`: caller supplies `@UserName` and `@Password` as values inferred from C# strings. If a row is returned, it is passed to `InitPlayerInfo(reader)`. The full result column contract therefore requires inspecting `InitPlayerInfo` and its nested mappings; the procedure body and SQL parameter types remain unknown.
- `SP_Users_LoginWeb` overload A supplies `@UserName` (string), `@Password` (empty string), `@FirstValidate` (bool), and `@Nickname` (string). It reads `IsFirst` as C# Int32, `IsExist` as Boolean, `ForbidDate` as DateTime, then maps the rest of the row through `InitPlayerInfo`.
- `SP_Users_LoginWeb` overload B supplies the same four values plus `@ActiveIP` (string), and additionally reads `NickName` as C# string.
- These C# types are caller/result conversion evidence only; SQL types, lengths, nullability, and output shape beyond consumed columns remain UNVERIFIED.

**Service procedures**

- `SP_Service_List`: no input parameter is supplied by this caller. Consumed result columns are `ID, IP, Name, Online, Port, Remark, Room, State, Total, RSA, MustLevel, LowestLevel`; numeric fields are cast to C# Int32 and text-like fields use `.ToString()`.
- `SP_Service_ListByIP`: explicit input `@IP` is `SqlDbType.NVarChar` with size 50. Consumed columns are `ID, IP, Name, Online, Port, Remark, Room, State, Total, RSA`.
- `SP_Service_Single`: explicit input `@ID` is `SqlDbType.Int` with size 4. Consumed columns additionally include `NewerServer` as C# Boolean, `ZoneId` as C# Int32, and `ZoneName` as C# string.
- `SP_Service_UpdateRSA`: caller supplies `@ID` (C# int) and `@RSA` (C# string).
- `SP_Service_Update`: caller supplies `@ID`, `@Online`, and `@State` as C# ints.
- The above does not prove stored procedure parameter definitions, database types, constraints, or underlying table names.

### Reconstruction implications

1. Maintain a separate connection-context key for every procedure/table record. The same procedure name on different connection strings must be treated as separate candidates until database identity is confirmed.
2. Record explicit `SqlDbType` and size separately from inferred CLR type. For example, `@IP NVARCHAR(50)` is explicit source evidence; `@UserName` inferred from a C# string is not enough to claim `NVARCHAR(50)`.
3. Use `DeriveParameters` metadata when a read-only connection to the corresponding SQL Server is available. It can fill parameter name/type/size/direction records without restoring backups or decompiling SQL.
4. Result-set column mappings must be collected independently from procedure parameter signatures. `DeriveParameters` does not provide result-set columns.
5. The transaction and failure model must distinguish helper behavior from stored-procedure behavior. No caller-side transaction does not rule out transactions inside the procedure.
6. `Sql_DbObject.Exesqlcomm` boolean behavior and the synchronous implementation of the string-based `BeginExecuteNonQuery` overload must be preserved in the runtime behavior notes; do not infer affected-row or asynchronous semantics from method names.

### Evidence files at Re-DDT baseline `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

- `SqlDataProvider/BaseClass/Sql_DbObject.cs`: connection-source routing, stored procedure/text execution, result reader, and boolean/error behavior.
- `SqlDataProvider/DAL/SqlHelper.cs`: synchronous/asynchronous overloads and transaction-aware methods.
- `SqlDataProvider/DAL/SqlHelperParameterCache.cs`: `DeriveParameters` metadata discovery.
- `Bussiness/PlayerBussiness.cs`: login procedure parameters and result mapping.
- `Bussiness/ServiceBussiness.cs`: server/service procedure signatures and result columns.
- `Bussiness/CountBussiness.cs`: runtime connection-string injection and four counting procedures.
- `Tank.Data/Tank/Data/PlayerBussiness.cs`: cross-zone and per-area dynamic connection routing plus direct player-data SQL.
- `Tank.Data/Tank/Data/ServerBussiness.cs` and `Tank.Data/Tank/Data/WebBussiness.cs`: direct CRUD SQL object evidence.
- `Center.Service/App.config`, `Fighting.Service/App.config`, `Road.Service/App.config`, `Tank.Request/Web.config`, `Tank.Flash/Web.config`, and `GameAdmin/Web.config`: connection-key presence only; secret values intentionally omitted.

This section records source-level observations only. No SQL backup was opened/restored, no live database was queried, and no files in `Re-DDT/main` were modified.


## Section 41: Player account/login row contract and direct player-data SQL

### Scope and evidence boundary

This pass deepened the player-domain source audit at the fixed Re-DDT baseline `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`. It covers the login and registration callers in `Bussiness/PlayerBussiness.cs`, the shared `InitPlayerInfo(SqlDataReader)` row mapper, and selected direct SQL paths in `Tank.Data/Tank/Data/PlayerBussiness.cs`.

This section documents caller-side procedure signatures, consumed result columns, direct SQL text, and C# error behavior. It does not establish stored-procedure bodies, base-table layout beyond literal direct SQL, SQL types for inferred parameters, or database-side constraints/transactions.

### Account login procedure contracts

**`SP_Users_Login`**

- Caller: `Bussiness.PlayerBussiness.LoginGame(string username, string password)`, source lines 4039-4070.
- Parameters: `@UserName` and `@Password`, each created with `new SqlParameter(name, stringValue)`. Their CLR input values are strings; no explicit `SqlDbType` or size is supplied at this call site.
- Execution: `db.GetReader(...)`; if the first row exists, it is passed to `InitPlayerInfo(reader)`. No row returns null.
- Error behavior: exceptions are logged when logging is enabled; the method then returns null. Reader is closed in finally.
- Result contract: all fields consumed by `InitPlayerInfo` below are required by this caller's row mapping. This is a consumed-column contract, not proof that the procedure returns only these columns.

**`SP_Users_LoginWeb` overload A**

- Caller: `LoginGame(username, ref isFirst, ref isExist, ref isError, firstValidate, ref forbidDate, nickname)`, source lines 4072-4113.
- Parameters: `@UserName` string, `@Password` literal empty string, `@FirstValidate` bool, `@Nickname` string. No explicit SQL types/sizes are set at this call site.
- Reads `IsFirst` as C# Int32, `IsExist` as Boolean, and `ForbidDate` as DateTime, then maps the same row through `InitPlayerInfo`.
- If `isFirst > 1`, the caller decrements it before returning.
- On exception it sets the caller's `isError = true`, logs conditionally, and returns null. Reader closes in finally.

**`SP_Users_LoginWeb` overload B**

- Caller: overload accepting `ref string nickname, string ActiveIP`, source lines 4115-4158.
- Parameters: the same four parameters as overload A plus `@ActiveIP` string.
- Reads the same `IsFirst`, `IsExist`, and `ForbidDate` columns, plus `NickName` as C# string; writes the latter back through the nickname reference.
- It applies the same `isFirst > 1` decrement and error/reader handling.
- These overloads prove two distinct caller signatures for the same procedure name. They do not prove the database procedure definition or whether the additional parameter has a default.

### Shared PlayerInfo result-row contract

`InitPlayerInfo(SqlDataReader)` is at `Bussiness/PlayerBussiness.cs`, source lines 3658-3808. It maps the following result columns into `PlayerInfo`; this list is the row contract consumed by the application:

- Identity/account/profile: `Password, UserID, UserName, NickName, Sex, State, Hide, Colors, Style, Skin`.
- Core player values: `Agility, Attack, hp, Defence, Gold, GP, Grade, Luck, Money, Repute, Offer, Win, Total, Escape, FightPower`.
- Consortium: `IsConsortia, ConsortiaID, ConsortiaName, ReputeOffer, ConsortiaRepute, ConsortiaLevel, StoreLevel, ShopLevel, SmithLevel, ConsortiaHonor, RichesOffer, RichesRob, DutyLevel, DutyName, Right, ChairmanName, AddDayGP, AddDayOffer, AddWeekGP, AddWeekOffer, ConsortiaRiches, IsShowConsortia`.
- Marriage: `IsMarried, SpouseID, SpouseName, MarryInfoID, IsCreatedMarryRoom, DayLoginCount, SelfMarryRoomID, IsGotRing`.
- Account/security state: `PasswordTwo, IsBanChat, IsFirst, FailedPasswordAttemptCount, LastFindDate, AnswerSite, PasswordQuestion1, PasswordQuestion2`.
- Progression/rewards: `CheckCount, Nimbus, LastAward, GiftToken, QuestSite, PvePermission, AchievementPoint, Medal, ChatCount, Honor, Score, EliteScore, evolutionGrade, evolutionExp, hardCurrency, petScore, accumulativeLoginDays, accumulativeAwardDays, honorId, damageScores, totemId, myHonor, MaxBuyHonor, necklaceExp, necklaceExpAdd`.
- Spa/VIP/daily state: `SpaPubGoldRoomLimit, LastSpaDate, FightLabPermission, SpaPubMoneyRoomLimit, IsInSpaPubGoldToday, IsInSpaPubMoneyToday, LastWeekly, LastWeeklyVersion, BadgeID, typeVIP, VIPLevel, VIPExp, VIPExpireDay, VIPNextLevelDaysNeeded, LastVIPPackTime, CanTakeVipReward, WeaklessGuildProgressStr, IsOldPlayer, LastDate, VIPLastDate, OptionOnOff, isOldPlayerHasValidEquitAtLogin, badLuckNumber, OnlineTime, luckyNum, lastLuckyNumDate, lastLuckNum, NewDay, BoxGetDate, AlreadyGetBox, BoxProgression, GetBoxLevel, IsRecharged, IsGetAward`.
- Apprenticeship/pet and extended state: `apprenticeshipState, masterID, masterOrApprentices, graduatesCount, honourOfMaster, freezesDate, charmGP, LastGetEgg, IsFistGetPet, LastRefreshPet, MoneyLock, ShopFinallyGottenTime`.

Observed C# conversions in the mapper include direct casts to `int`, `bool`, `string`, `DateTime`, and `byte[]`, plus `Convert.ToByte` for `typeVIP`. Some fields explicitly branch on `DBNull.Value` and substitute defaults: `QuestSite`, `masterOrApprentices`, `honourOfMaster`, `freezesDate`, `charmGP`, `ShopFinallyGottenTime`, and `MoneyLock`. Other fields compare the indexed value to C# null rather than `DBNull.Value`; do not interpret those checks as proof of database nullability or reliable SQL NULL handling.

Additional row logic: if `LastFindDate` is not today's date, the mapper sets `FailedPasswordAttemptCount = 5`; otherwise it reads the column as Int32. This is caller-side behavior, not evidence of a database default or update.

The mapper's casts establish the expected CLR result representation only. They do not prove SQL column types, nullability, table ownership, or joins. The presence of `Password` and `PasswordTwo` in the row contract does not establish whether their stored values are plaintext, hashes, or another representation.

### Activation and registration caller contracts

**`SP_Users_Active`**

- Caller: `ActivePlayer(...)`, source lines 15-75.
- Supplies output `@UserID` explicitly declared `SqlDbType.Int`; value direction is Output.
- Supplies `@Attack, @Colors, @ConsortiaID, @Defence, @Gold, @GP, @Grade, @Luck, @Money, @Style, @Agility, @State, @UserName, @PassWord, @Sex, @Hide, @ActiveIP, @Skin, @Site`.
- Also creates `@Result` as `SqlDbType.Int` with direction ReturnValue.
- After `RunProcedure`, it assigns the output `@UserID` to `player.ID` and returns the helper boolean. It does not inspect `@Result` in this method.
- Exceptions are logged conditionally and return false. No caller-side transaction is visible here.

**`SP_Users_RegisterNotValidate`**

- Caller: `RegisterPlayer(...)`, source lines 4160-4214.
- Supplies `@UserName, @PassWord, @NickName`; five base-style IDs `@BArmID, @BHairID, @BFaceID, @BClothID, @BHatID`; five gender-style IDs `@GArmID, @GHairID, @GFaceID, @GClothID, @GHatID`; color strings `@ArmColor, @HairColor, @FaceColor, @ClothColor, @HatColor`; `@Sex`, `@StyleDate`, and `@Result`.
- The five style IDs are parsed from comma-separated input strings and passed as integers. `@Result` is explicitly `SqlDbType.Int` / ReturnValue.
- Source-level anomaly: the `@HatColor` parameter is populated from the `clothColor` method argument, not `hatColor`. This is a confirmed caller mapping discrepancy; its runtime impact depends on procedure use and supplied values.
- The method treats return code 0 as success; codes 2 and 3 map to localized messages. It does not prove what database checks correspond to those codes.

**`SP_Users_RegisterNotValidate2`**

- A second registration path supplies the common account/style/color fields plus `@ArmPic, @HairPic, @FacePic, @ClothPic, @HatPic, @CategoryID, @Attack, @Defence, @Agility, @Luck`; `@Result` is ReturnValue / Int.
- Its `@HatColor` is also populated from `clothColor`, not `hatColor`.
- Return code 0 is treated as success; codes 2 and 3 map to localized messages. This is separate from the first procedure and must not be merged into one guessed definition.

### Direct SQL paths in Tank.Data player data layer

The constructor/connection route is documented in Section 40. The following observations concern SQL text in `Tank.Data/Tank/Data/PlayerBussiness.cs`:

- `Active_Number`: reads `SELECT *`, reads by concatenated `ActiveID`, inserts columns `AwardID, ActiveID, PullDown, GetDate, UserID, Mark` with parameterized values, and deletes by parameterized `AwardID` and `ActiveID`. A separate helper constructs `MAX(<columnName>)` and table name from caller-provided identifiers; identifiers are concatenated, not SQL parameters.
- `Sys_Users_Texp`: reads `SELECT *` with a concatenated `where` fragment; update statement explicitly assigns `UserID, spdTexpExp, attTexpExp, defTexpExp, hpTexpExp, lukTexpExp, texpTaskCount, texpCount, texpTaskDate, magicAtkTexpExp, magicDefTexpExp, magicTexpCount` and filters by parameterized `ID`.
- `Sys_Users_Goods`: reads `SELECT *` with concatenated `where`; item creation/update also uses `SP_Users_Items_Add` / `SP_Users_Items_Update` through this data layer. `DeleteGoods(itemID)` concatenates the integer item ID into a DELETE statement.
- `V_Sys_Users_Detail`: `GetUserSingleByUserID` executes `SELECT * ... WHERE UserID = <integer>` by concatenating the integer value, then maps the row through a generic reader-to-object helper.
- `Sys_Users_Detail`: `UpdateEditable` parameterizes the user ID and value, but concatenates the caller-provided `column` into the SET identifier and parameter name. The identifier is not protected by SQL parameterization.
- `Sys_Users_Extra`: reads `SELECT *` with concatenated `swhere`; update explicitly assigns a broad set of activity/player extension fields and filters by parameterized `ID`.
- `Sys_Active_System_Data`: reads `SELECT *` with concatenated `where`; update explicitly assigns activity score/count/time/state fields and filters by parameterized `ID`.

Security interpretation: concatenated `where` fragments and identifiers are source-confirmed dynamic SQL surfaces. Whether they are exploitable depends on upstream control/validation of those strings, which was not established in this pass. The integer concatenations above are not equivalent to arbitrary string concatenation, but they remain literal SQL construction and should be recorded as such. The earlier Section 40 observation about `Exesqlcomm` returning true after non-exceptional execution remains relevant: its boolean is not an affected-row count.

### Transaction, duplicate-item, and failure conclusions

- The inspected login/activation/registration callers do not create an explicit transaction around these procedure calls.
- This does not establish whether the procedures create their own transactions, whether database constraints prevent duplicate accounts/items, or whether partial updates are rolled back.
- `RunProcedure` helper success and a procedure return code are separate signals. `ActivePlayer` returns the helper boolean and ignores its `@Result` return-value parameter; the registration callers instead interpret `@Result` after the helper call.
- Login methods return null on no row or caught exception; web login methods additionally set `isError` on exception. Activation catches exceptions and returns false. Registration maps selected return codes to localized messages.
- No SQL type, key, nullability, index, FK, unique constraint, trigger, or stored-procedure body is asserted in this section.

### Evidence files and line ranges

- `Bussiness/PlayerBussiness.cs`: login methods lines 4039-4158; registration lines 4160-4214 and second registration path around 6860-6910; activation lines 15-75; `InitPlayerInfo` lines 3658-3808.
- `Tank.Data/Tank/Data/PlayerBussiness.cs`: direct SQL paths for `Active_Number`, `Sys_Users_Texp`, `Sys_Users_Goods`, `V_Sys_Users_Detail`, `Sys_Users_Detail`, `Sys_Users_Extra`, and `Sys_Active_System_Data`.

This section is source-level evidence only. No SQL backup was opened/restored, no live database was queried, and no files in `Re-DDT/main` were modified.


## 42. Original SWF loader branch and LoginSelectList contract (2027-01-01)

### Evidence baseline

- SWF binary / Nuxt integration inspected from `DDT-For-JS` branch, commit `5932098275feca8c70deb800837d419ba77f7efa`.
- C# handler and business-layer call sites inspected from the same repository branch.
- External comparison: `Gleidisonjr/ddtank-reverse-engineering` documents a related but different DDTank version. Its `IsFirst=2` guidance is corroborative only, not a substitute for this repository's binary evidence: https://github.com/Gleidisonjr/ddtank-reverse-engineering

### Confirmed SWF entry structure

| File | Binary facts | Role assessment |
|---|---|---|
| `Loading.swf` | CWS, SWF v12, document class `Loading`, 1000×600, 25 fps, AS3 | Outer login/configuration loader. |
| `DDT_Loading.swf` | FWS, SWF v10, document class `DDT_Loading`, 1000×600, 25 fps, AS3, 87 DoABC blocks | Main game bootstrap loaded by the outer loader. |
| `Launcher.swf` | ZWS/LZMA, SWF v15 | Separate launcher candidate; its bytecode was not decompressed by the current audit script. |

The `Loading.swf` method disassembly confirms this sequence:

1. `Loading.init` reads Flash parameters `user`, `key`, `rid`, `enterCode`, `isGuest`, and `config`.
2. It loads the supplied config XML and then the MD5 resource.
3. The loader requests `LoginSelectList.ashx` using the configured request path and username.
4. `__onloadSelectListComplete` parses the returned XML, examines the player list and reads `IsFirst`.
5. The normal branch loads `DDT_Loading.swf`; registration/first-entry branches go through `RegisterLuncher`, which also loads the DDT loading binary and initializes its component environment.

Therefore `Loading.swf` is not simply a redundant old preloader. It owns configuration, player-list and first-entry routing. Do not change the Nuxt default to `DDT_Loading.swf` without preserving this decision logic.

The compiled `Loading` class also contains a `createLogin` method with a hard-coded test endpoint and fixed key. The currently disassembled normal path did not show a call to that method; its runtime reachability remains **Unknown**. Do not treat the embedded URL string alone as proof that the endpoint is invoked.

### LoginSelectList HTTP/XML contract

The original handler is `Tank.Request/LoginSelectList.ashx.cs`:

- Reads `username` and `password` from the request, but the handler's player-list lookup uses the username; the password is not passed to the lookup method.
- Calls `PlayerBussiness.GetUserLoginList(username)`.
- Emits `text/plain` containing XML created by `FlashUtils.CreateUserLoginList`.
- If no eligible player rows are returned, the handler emits a failure Result without Item elements.
- Otherwise, each Item contains these attributes:

```xml
<Result value="true" message="Success!">
  <Item
    ID="..."
    UserName="..."
    NickName="..."
    Grade="..."
    Repute="..."
    Sex="..."
    WinCount="..."
    TotalCount="..."
    ConsortiaName="..."
    Rename="..."
    IsVIP="..."
    VIPLevel="..."
    ConsortiaRename="..."
    EscapeCount="..."
    IsFirst="..."
    LastDate="..." />
</Result>
```

The SWF reads Item[0].IsFirst and compares it with 1 using the AVM2 `lessequals` operation (bytecode offset 140), followed by `iffalse` at offset 141. Therefore IsFirst <= 1 enters the RegisterLuncher path, while IsFirst > 1 branches to direct DDT_Loading. `IsFirst=2` is consistent with the normal-load path reported by the external comparison. The deployed LoginSelectList response still needs to be captured to confirm its actual value.
- The AVM2 constant-pool names used by this method resolve to `Item` (multiname index 240), `IsFirst` (249), `NickName` (250), and `Sex` (251); this independently confirms the XML element and fields read by the loader.
- Before the IsFirst test, the SWF obtains the Item descendant list (multiname 240). Its `ifnlt` branch at bytecode offset 63 routes an empty list to RegisterLuncher with a blank nickname; a non-empty list proceeds to inspect the first Item. The Sex attribute is compared with the string `true` before being passed into the RegisterLuncher path.

### C# and SQL dependency

- `Bussiness/PlayerBussiness.cs::GetUserLoginList` calls `SP_Users_LoginList` with `@UserName NVARCHAR(200)`.
- The returned rows are mapped through `InitPlayerInfo`, which reads substantially more columns than the final XML exposes.
- `Road.Flash/Road.Flash/FlashUtils.cs::CreateUserLoginList` projects the XML attribute subset listed above.
- `Player34.bak` was scanned as raw bytes for embedded SQL text; this was **not** a SQL Server restore or a complete database extraction. The scan found 47 `CREATE PROCEDURE` and 16 `CREATE VIEW` text definitions, including `V_Sys_Users_Detail`, but did not find a `SP_Users_LoginList` definition. The exact stored-procedure body therefore remains **Unknown**.
- `V_Sys_Users_Detail` is a plausible source for the player fields because it joins user detail, fight, consortia, duty, password, order and VIP data and includes `IsFirst`. A query against that view filtered by username is an **Inference**, not a recovered procedure definition.
- External version caveat: a 2015 Gunny community thread shows a patched `SP_Users_LoginList` adding an UPDATE to `Pet_Equip_Data`, using `V_Sys_Users_Detail` and `Shop_Goods` to normalize pet-equipment category mismatches. This is not proof that the DDTank41 procedure contains the same patch, but it demonstrates that this procedure may have login-time side effects. Do not replace it with a read-only SELECT until the exact procedure body is recovered. Source: https://www.clbgamesvn.com/diendan/showthread.php?t=198799 (post dated 2015-07-08).

### Nuxt migration gap

- `Nuxt/server/api/v1/game/launch.post.ts` performs the configured CreateLogin bridge and returns `user`, `key`, and `config` to the SWF.
- `Nuxt/app/components/GameRuffle.vue` passes those three parameters. The original loader also reads `rid` and `enterCode`; they are not currently passed. `isGuest` is not passed either and follows the SWF's default behavior.
- The Nuxt server has a `ServerList.ashx.ts` route, but no `LoginSelectList.ashx` compatibility route was found. The SWF still depends on the `REQUEST_PATH` in the supplied config XML to reach a legacy LoginSelectList endpoint.
- Consequently, the current Nuxt launch endpoint does **not** make the login flow self-contained. If the legacy request service is removed, a Node-compatible LoginSelectList response must be implemented with the same XML contract and player-selection behavior.

### Status

- **Confirmed:** Loading → config/MD5 → LoginSelectList → IsFirst decision → DDT_Loading/RegisterLuncher.
- **Confirmed:** C# handler XML fields and `SP_Users_LoginList` call signature.
- **Inferred:** `V_Sys_Users_Detail` is the likely query source for the missing stored procedure.
- **Unknown:** Exact `SP_Users_LoginList` body, deployed `IsFirst` values, runtime reachability of the embedded hard-coded `createLogin` method, and the full `Launcher.swf` bytecode.


## 43. Node LoginSelectList bridge implementation (2027-01-01)

### New SWF request evidence

The successful CI disassembly log for Loading.swf shows method 45 constructing flash.net::URLVariables, assigning username = _user and rnd = Math.random(), then assigning that object to URLRequest.data for the URL ending in LoginSelectList.ashx. No password variable is assigned in this method. The legacy C# handler also reads password but does not pass it to GetUserLoginList. The Nuxt route therefore accepts the username query generated by the SWF; it does not expect a password field.

### Implemented bridge

- DDT-For-JS commit f70fc776da5878501aec5d0ec40bf6573b8a3ba5 added Nuxt/server/routes/LoginSelectList.ashx.ts.
- Commit 4f1317765729f5c473b9a7f8936169c4a067d90b extracted XML serialization to Nuxt/server/utils/legacyLoginList.ts.
- Commit 6670200b9fa47e5430e876e72cf5dec4b3074bc6 added serializer regression tests for the full Item attribute order, escaping, empty nickname filtering and SWF date encoding.
- Commit 201a436e2c3b6035f1d5dfcfc4d088145756abff added an HTTP smoke assertion for the Nitro route; commit 7fd8217f5307656ef3b716f0409610514194cc52 wired the compatibility test base URL into CI.
- The route queries account_users + game_characters, with optional guild name. It emits Result value="false" when no eligible character exists and a Result value="true" with Item children otherwise.

### Explicit limitations

- Current SQLite schema does not yet store all fields returned by FlashUtils.CreateUserLoginList. The bridge currently supplies neutral 0/false values for Repute, win/total/escape counts, rename flags and VIP fields. This is a temporary compatibility projection, not a faithful migration of existing legacy player state.
- IsFirst=2 is a provisional inference for an already provisioned Nuxt character, based on the confirmed SWF branch where values greater than 1 continue to DDT_Loading. It is not a recovered database value or proven stored-procedure behavior.
- The exact body and side effects of this version's SP_Users_LoginList remain unknown. The Node route does not claim to reproduce any unknown side effects.
- The legacy C# handler does not use the supplied password for this endpoint. The current Node route preserves that observed contract, so it should be treated as a transitional compatibility endpoint; a server-side launch-ticket binding remains necessary before production exposure.

### Validation state

The serializer tests and HTTP route smoke test have been added to the migration regression workflow. The latest workflow run must complete successfully before these changes are considered CI-verified. No browser/Ruffle end-to-end login has yet been demonstrated.
