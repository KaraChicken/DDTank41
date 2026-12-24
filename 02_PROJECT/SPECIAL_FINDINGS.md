# Special Findings

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

This document records repository observations that materially affect restoration, modernization, deployment, or future code analysis. Findings are separated from hypotheses; absence from the current tree does not prove an asset never existed in another distribution.

## 1. No single, self-contained web application

There is no single top-level `web/` application that represents the whole web surface. Web-facing functionality is distributed across at least:
- `Tank.Flash`: Flash-related web/configuration assets.
- `Tank.Request`: ASP.NET request endpoints and handlers.
- `GameAdmin`: ASP.NET administration site.
- `Source Launcher/api`: a separate PHP Composer project.

Do not assume these components share one deployment lifecycle, runtime, or authentication boundary. Their routing, session, and trust relationships still need to be traced independently.

## 2. Flash project entry source is missing

The ActionScript project metadata in `Source Flash/.actionScriptProperties` declares `Source Flash.as` as its main application and `src` as its source folder. However, the recursive Git Tree contains no tracked `Source Flash.as` at the project root or elsewhere under that filename. The project entry point is therefore missing from this repository snapshot or the metadata is stale. The ActionScript sources may still contain most application modules, but the project is not yet proven reproducibly buildable.

## 3. Flash client configuration is deployment-coupled

The Flash configuration contains a large set of deployment URLs and feature switches, including local loopback resource, login, and request endpoints. Historical configuration also references third-party/community services and a remote Flash asset host (including `gunny.vcdn.vn`).

Implications:
- A source build alone is not sufficient to make the client operational.
- Resource hosting, cross-domain policy, login/request endpoints, and version/update manifests are part of the client contract.
- Before replacing endpoints, classify each setting as required, optional, obsolete, or unsafe.
- Do not assume every historical external URL is still live or required.

## 4. Resource completeness is not established

A dedicated top-level `resource/` directory was not found in the scanned repository tree, while Flash configuration points to a local `/resource/` path. The availability of the referenced SWF, image, sound, video, and update payloads therefore remains unverified. In particular, do not conclude that FLV/MP3 resources are present or absent solely from source references.

This is a deployment/package gap to investigate, not proof that the game cannot run: assets may have been distributed separately, generated, or hosted remotely.

## 5. Launcher API is a distinct PHP application

`Source Launcher/api/composer.json` declares the project `gun321/launcher`, with Illuminate database/events/validation, Carbon, and Ramsey UUID dependencies. Treat it as an independent PHP application until its route definitions, bootstrap, persistence model, and launcher-client contract are inspected. It is not simply another .NET project.

## 6. Database artifacts and configuration are risky

The repository contains three tracked SQL Server `.bak` files under `Database`. Their database versions, provenance, schema compatibility, and restore viability have not yet been validated.

Several checked-in application configuration files contain environment-specific database credentials, authentication/signing material, shared keys, internal addresses, and machine-specific paths. These values are sensitive even when they look like development defaults. Do not copy them into documentation, logs, issues, or generated examples. Because the repository is public, treat any committed real credential or private key as exposed: rotate/revoke it, then move runtime secrets to protected deployment configuration. Redaction in a later commit does not undo exposure in Git history.

## 7. Configuration drift across applications

The checked-in configs do not describe one obviously unified environment. For example, `GameAdmin/Web.config` uses a different database naming/connection profile and external resource host from the service configs; `Tank.Request/Web.config` contains its own legacy paths and integration settings. This may reflect multiple deployment generations or copied environments. Do not normalize these values without mapping which application consumes each setting.

## 8. Multiple solutions and build boundaries

`DDTank 3.0.sln` and `Request.sln` overlap but are not exhaustive representations of all project files. Additional project files exist outside these solution memberships. Build validation must enumerate project files and their target frameworks rather than treating one solution as the repository-wide build.

## 9. Runtime script compilation is part of startup

The game, center, and fighting server startup paths invoke script recompilation and register script assemblies/event handlers. Runtime behavior therefore depends on more than the checked-in C# source: script inputs, compilation references, output assemblies, working directory, and deployment layout can affect startup. These paths need explicit analysis before changing project structure or packaging.

## 10. Custom TCP protocol and peer-authentication concerns

The service processes use a custom TCP transport with a 20-byte packet header and a separate RSA login exchange. The packet sender writes a checksum, but the inspected receive path reads and discards that field without comparing it against a recomputed checksum.

The reviewed Center and Fighting peer login handlers decrypt two comma-separated fields but do not visibly validate the configured shared-key/name field. Treat this as a high-priority authentication review item, not as a confirmed exploitable vulnerability until surrounding registration and deployment controls have been audited.

Game client sockets do enable a separate stateful 8-byte stream transform: Flash and Game synchronize a random key through the RSA-protected login packet. This is proprietary protocol protection, not TLS. The same transform is not shown enabled on the inter-service connector constructors reviewed so far.

## 11. Web pre-login has a critical authentication-design question

`Tank.Request/Login.ashx.cs` contains an unconditional `if (true)` branch while the previous `PlayerManager.Login(name, pwd)` check is commented out. It then calls `BaseInterface.CreateLogin(name, newPwd, ...)`; the parsed `pwd` is not passed into that method. The inspected `BaseInterface.CreateLogin()` calls `SP_Users_LoginWeb` with an empty password parameter for existing users, then stages the supplied password in Center through `CenterServiceClient.CreatePlayer()`.

The later Game TCP login does call Center WCF `ValidateLoginAndGetID()`, which compares the submitted credentials against the staged in-memory Center record. Therefore the unconditional HTTP branch alone does not prove that arbitrary users can enter the game. However, the HTTP pre-login path appears to mint or stage the credential used by the later TCP login without visibly validating the original `pwd`. The stored procedure body and upstream launcher/site request provenance have not been inspected. Treat this as a critical authentication review item; do not label it a confirmed bypass until the SQL procedure and full caller chain are audited.

`Tank.Request/LoginSelectList.ashx.cs` also reads a password parameter but discards it before returning login-list data by username. Determine whether upstream authorization is assumed.

See [CLIENT_LOGIN_FLOW.md](../03_MODULES/CLIENT_LOGIN_FLOW.md) for the two-stage flow and evidence.

## 12. Restoration implications

Prioritize these checks before declaring a reproducible deployment:
1. Recover or identify the missing Flash main application source.
2. Inventory all required Flash/resource payloads and establish their authoritative source.
3. Map every web endpoint and launcher API route to its consumer.
4. Audit the HTTP pre-login and Center credential-staging flow, including SQL stored procedures.
5. Identify and rotate exposed secrets; remove secret material from active configuration.
6. Restore database backups in an isolated environment and record SQL Server compatibility.
7. Reconcile per-application configuration profiles and deployment roots.
8. Reproduce runtime script compilation and document the exact script inputs.
9. Audit peer authentication, packet integrity checks, and transport protection before exposing services.

## Evidence status

- Confirmed by tracked source/config metadata: project boundaries, missing declared Flash entry source, local resource URL, PHP Composer project, SQL backup artifacts, configuration divergence, script compilation calls, custom TCP header, RSA login exchange, and active Game-client stream transform.
- The checksum receive-path gap and peer-authentication omissions are observations in the inspected code paths; surrounding controls and full exploitability have not been assessed.
- The web pre-login concern is not a confirmed bypass until stored-procedure logic and upstream request provenance are reviewed.
- Historical/previously observed URL references should be rechecked against the current source before being treated as live dependencies.
- Runtime asset availability, external service availability, backup integrity, and production deployment topology remain UNVERIFIED.


## 13. CreateLogin credential staging and legacy cache behavior

Further source tracing identified the producer for `Tank.Request.PlayerManager` entries: `Tank.Request/CreateLogin.aspx.cs`.

- The page decodes the `content` request parameter and calls `BaseInterface.UnEncryptLogin()`.
- `UnEncryptLogin()` selects a site-specific `LoginKey_<site>` when configured, otherwise the general `LoginKey`. It verifies the signature as MD5 of the first three pipe-separated fields concatenated with that key. The first three fields are treated by the caller as account, password, and timestamp-like value.
- No timestamp parsing, age limit, expiry, nonce, or replay check appears in `UnEncryptLogin()`.
- After validation, the page trims/lowercases the account and password, applies site-prefix mapping through `GetNameBySite()`, then calls `PlayerManager.Add()`.
- The `ValidLoginIP()` helper exists, but the call that would enforce it in `Page_Load()` is commented out.
- `Global.Application_Start` invokes `PlayerManager.Setup()`, which reads the configured timeout and starts periodic removal of expired cache entries.

The `PlayerManager` cache is not currently the actual password gate in `Login.ashx`: the `PlayerManager.Login(name, pwd)` call is commented out and the code executes `if (true)`. The handler uses `GetByUserIsFirst()` to compute `firstValidate`; after a successful existing-player login it calls `Update(name, newPwd)` but ignores the return value. `Update()` returns false when no cache entry exists. The cache therefore affects flow metadata/state, but its password comparison and timeout are not enforced by this HTTP handler.

`LoginSelectList.ashx.cs` also reads a password parameter and discards it before querying login-list data by username. No authorization check is visible in that handler; external protection is unverified.

### Security classification

These are confirmed code observations, not proof of a working remote exploit:
- IP allowlist enforcement is disabled at the `CreateLogin.aspx` call site.
- The signed request's timestamp-like field is not checked for freshness in `UnEncryptLogin()`, creating a replay concern for captured valid signed content.
- The HTTP login handler bypasses the legacy in-memory password comparison.
- The original parsed password is not passed into `BaseInterface.CreateLogin()`; the handler passes `newPwd`.
- Existing-account and account-activation outcomes depend on SQL procedures `SP_Users_LoginWeb` and `SP_Users_Active`, whose bodies have not been inspected.
- Center validates the later TCP login against its in-memory staged account/password record. `ValidateLoginAndGetID()` itself neither checks record age nor consumes the record. However, `CenterServer.LoginLapseTimerProc()` periodically removes stale records in `NotLogin` state according to configured `LoginLapseInterval`, while refreshing `LastTime` for records in other states. A Center-side expiry cleanup therefore exists; the exact configured duration and race behavior remain unverified.

Do not label this a confirmed authentication bypass until the stored-procedure logic, signed-request caller, key custody, and deployment controls are audited. See [CLIENT_LOGIN_FLOW.md](../03_MODULES/CLIENT_LOGIN_FLOW.md).


## 14. Desktop launcher authentication and TLS certificate validation

The tracked launcher provides a separate authentication/launch path:

- `Source Launcher/Launcher/Forms/Login.cs` posts username, raw password, and `MD5(username + password + Resources.PublicKey)` to the configured launcher login path (`/Launcher/Client` in the checked-in resource values).
- The returned XML is parsed as launcher/server configuration. The launcher retains the entered account/password in its process-level login manager.
- On server selection, `Source Launcher/Launcher/Forms/ServerList.cs` posts username, password, server ID, and the same deterministic MD5-derived value to the configured `/Launcher/Client/PlayGame` path. The response supplies a Flash movie URL and FlashVars; an optional additional component is transformed into an `enterCode` value.
- The server-side implementations of these launcher endpoints have not yet been identified in the inspected source. Do not conflate this API with `Tank.Request/Login.ashx` or assume a direct call to `CreateLogin.aspx`.

`Source Launcher/Launcher/Statics/ControlMgr.cs` configures `ServicePointManager.ServerCertificateValidationCallback` to return `true` for every server certificate before its web request methods. This disables normal HTTPS certificate authentication for launcher HTTP(S) calls. The login request sends the raw account password and a deterministic MD5-derived value, so a capable network intermediary could impersonate the server and capture or manipulate the exchange. This is a confirmed client-side transport weakness; deployment exploitability depends on network position and server controls. The launcher also enables legacy SSL/TLS protocol flags; actual negotiated protocol depends on runtime and server configuration.

### Updated classification

- Center ticket expiry: a periodic cleanup exists for `NotLogin` records. The validator method itself does not enforce expiry inline; cleanup cadence is controlled by configuration.
- Launcher HTTPS validation: certificate validation is explicitly bypassed in the tracked client request helper. Treat as a high-priority transport security issue.
- Launcher endpoint mapping: `/Launcher/Client` and `/Launcher/Client/PlayGame` server-side handlers remain unidentified; their relationship to the Tank.Request endpoints is unverified.


## 15. Launcher PHP API and confirmed login bridge

The PHP launcher API is present in `Source Launcher/api/`, resolving the earlier endpoint-location gap.

- `login.php` validates account/password form fields, hashes the submitted password with uppercase MD5, queries `Mem_Account`, and returns XML containing active `Server_List` entries and launcher configuration. It does not inspect the launcher-supplied `key` parameter, and its account query does not visibly filter `IsBan`.
- `playgame.php` repeats the account/password database check, loads the selected server row, generates a UUID, and calls that server's configured `LinkRequest` at `CreateLogin.aspx`. Its signed content is account, uppercase UUID, Unix timestamp, and an MD5 signature over those fields plus a configured shared key.
- When `CreateLogin.aspx` returns `0`, `playgame.php` returns the server's `Loading.swf` URL with `user`, `key` (UUID), version, random constant, and config URL. This confirms the PHP → CreateLogin.aspx → PlayerManager cache → Flash launch handoff.
- The launcher-supplied `key` parameter is also ignored by `playgame.php`; account validation is based on the database password comparison in this handler.
- Flash `LoginStateView.creatLoginLoader()` generates a six-character lowercase temporary password, RSA-encrypts a payload containing account, current account password, temporary password, and selected nickname (preceded by a UTC timestamp structure), and posts it to `Tank.Request/Login.ashx`. It stores the same temporary password in `LoginAnalyzer.tempPassword`; successful login analysis copies it to `PlayerManager.Instance.Account.Password` for the later Game TCP login.
- The PHP configuration contains hard-coded database credentials and integration secrets. Treat real committed values as exposed and rotate them; this document intentionally does not reproduce them.

The remaining gap is the missing Flash main application/bootstrap source that reads the `Loading.swf` URL parameters and constructs `AccountInfo`, including its RSA public key. The PHP account queries also do not visibly include an `IsBan` predicate; confirm whether bans are enforced elsewhere before classifying that as a defect.


## 15. SQL procedure caller contract and unresolved database semantics

The C# caller contract is confirmed, but the stored-procedure bodies are not:

- `SP_Users_LoginWeb` receives `@UserName`, empty `@Password`, `@FirstValidate`, and `@Nickname`. Its first result row supplies `IsFirst`, `IsExist`, and `ForbidDate`.
- If no player row is returned, the active-player path calls `SP_Users_Active` with the Flash-generated temporary password as `@PassWord`, plus `@UserName`, `@Sex`, `@ActiveIP`, `@Site`, initial player fields, output `@UserID`, and return value `@Result`.
- A separate overload calls `SP_Users_Login` with the actual username/password, but the inspected `BaseInterface.CreateLogin()` route does not invoke it.

Consequently, the existence of `SP_Users_Login` is not evidence that the HTTP `Login.ashx` route validates the original password. The decision logic inside `SP_Users_LoginWeb` and `SP_Users_Active` remains unknown.

The repository has three SQL Server backup files (`Db_Membership.bak`, `Game34.bak`, `Player34.bak`) but no tracked SQL script, DACPAC, or BACPAC. The GitHub file-fetch interface cannot read the binary backup blobs (it accepts UTF-8 text only), so backup metadata and procedure definitions have not been inspected. Obtain the binary backups in an isolated environment and inspect/restore them with compatible SQL Server tooling before drawing conclusions; never restore them over a live game database.


## 15. SQL procedure evidence changes the login security assessment

The previously unknown player-database procedures were obtained from the independent `thurdev/ddt-reborn` Project_Player34 schema export (commit `3fb6dd212765dc142f2d5d78ff0e3ad2aeda6e00`). The external project documents a restore/export workflow for `Player34.bak`, and the backup blob identity matches the Re-DDT baseline. This investigation did not itself restore the raw backup or extract procedure bodies directly from its binary contents.

### Confirmed `SP_Users_LoginWeb` behavior

- Selects `Sys_Users_Detail` by account name and nickname.
- Does not compare the supplied password with a stored password.
- Declares `@FirstValidate` but never references it in the recovered procedure body.
- Updates the stored `PassWord` to the supplied `@Password` for normal existing rows. The C# caller supplies a literal empty string.
- For `IsExist=0`, only reactivates the row when its forbid date is already in the past; a future forbid date does not take this update path.

### Confirmed `SP_Users_Active` behavior

- Refuses to insert if any player row already exists for the account name.
- Otherwise creates a new player row and related fight/VIP/experience/daily-log records in a transaction.
- Does not validate an existing account's prior password.

### Security consequence

The traced `Login.ashx` path ignores the parsed original password: its PlayerManager password check is commented out, it calls `CreateLogin(name,newPwd,...)`, and the SQL caller supplies `@Password=""`. The recovered `SP_Users_LoginWeb` body does not perform password authentication and does not use `@FirstValidate`. When the row is returned, `BaseInterface.CreateLogin()` stages the caller-supplied `newPwd` in Center, which is later checked by Game TCP LOGIN.

This confirms a serious source-level authentication gap in the inspected HTTP pre-login path. It becomes a remotely exploitable account-takeover path if an untrusted caller can reach `Login.ashx` and construct its RSA-encrypted request; the corresponding public-key availability and deployment access controls still need confirmation. The separate Launcher PHP password check does not, by itself, prove that the subsequent `Login.ashx` call is bound to the authenticated launcher session.

The procedure text comes from the external restored-backup export; it was not independently re-executed against a restored SQL Server instance in this investigation. Triggers, SQL permissions, and runtime database differences remain unverified. See [CLIENT_LOGIN_FLOW.md](../03_MODULES/CLIENT_LOGIN_FLOW.md) for the complete call chain.


## Additional Flash bootstrap boundary

- `AccountInfo` contains only account, password, and RSA key fields; `PlayerManager.setup(AccountInfo)` stores this object for the rest of the Flash client.
- `ConfigParaser.paras()` reads the `site` Flash parameter and loads XML path/config values, but it does not construct `AccountInfo` or read the launcher `user`/`key` parameters.
- `StartupResourceLoader` loads `ServerConfig.xml`; this does not establish account bootstrap or RSA-key provisioning.
- The HTTP login code consumes the preinitialized AccountInfo and encrypts account/password/new temporary password/nickname using its RSA key.
- The missing declared Flash main application source remains the likely boundary where this initialization should be traced, but that cannot be asserted without the source or compiled bootstrap artifact.

## SQL backup inspection status

The tracked tree contains `Db_Membership.bak`, `Game34.bak`, and `Player34.bak`. Binary-string inspection of `Player34.bak` confirms object-name metadata for `SP_Users_LoginWeb`, `SP_Users_Active`, and `SP_Users_Login`; it does not reveal their procedure bodies. Procedure definitions are separately available from the external `thurdev/ddt-reborn` restored-backup export, as documented in Section 15 and `CLIENT_LOGIN_FLOW.md`. The direct raw-backup extraction remains unperformed, and equivalence with any live deployment remains unverified.
