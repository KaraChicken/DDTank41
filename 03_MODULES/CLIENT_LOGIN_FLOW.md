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
