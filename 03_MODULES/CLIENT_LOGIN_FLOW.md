# Flash Client Login and Tank.Request Handoff

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Status: SOURCE-TRACED LOGIN PATH WITH A PRE-LOGIN AUTHENTICATION QUESTION. The external launcher/site flow and database stored-procedure definitions remain unverified.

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

This establishes a significant distinction: the presence of `SP_Users_Login` does not prove that the tracked `Login.ashx` path validates the user's original password. The actual allow/deny semantics of `SP_Users_LoginWeb` and `SP_Users_Active` remain unknown until their procedure bodies are inspected.

### Backup inspection status

The repository tree contains three database backups: `Database/Db_Membership.bak`, `Database/Game34.bak`, and `Database/Player34.bak`. No tracked `.sql`, `.dacpac`, or `.bacpac` scripts/artifacts were found. The GitHub file-fetch interface rejects these binary SQL backup blobs because it only accepts UTF-8 text; therefore no backup header, SQL Server version, database identity, backup metadata, or stored-procedure body has been read in this analysis session.

Do not claim the procedures were inspected or infer their behavior from their names. The next valid step requires obtaining the backup bytes in a suitable isolated environment and using SQL Server backup metadata/restore tooling, or obtaining authoritative SQL scripts. Restore only to an isolated instance, never to a live game database.
