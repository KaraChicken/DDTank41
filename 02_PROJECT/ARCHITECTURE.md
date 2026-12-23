# Architecture Discovery

Source: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

## Evidence-backed observations

1. The repository contains an ActionScript Flash client project under `Source Flash`. Its `.actionScriptProperties` declares `Source Flash.as` as the main application and `src` as the source folder.
2. The repository contains multiple .NET Framework projects, including projects targeting net472, net48, net40, v4.6, v4.7.2 and v4.8.
3. The main Visual Studio solution `DDTank 3.0.sln` includes 11 projects: Bussiness, Center.Server, Center.Service, Fighting.Server, Fighting.Service, Game.Base, Game.Logic, Game.Server, Road.Service, SqlDataProvider and Road.Flash.
4. A separate `Request.sln` includes Bussiness, SqlDataProvider, Tank.Request, Game.Base and Road.Flash.
5. `Source Launcher/api/composer.json` declares a PHP project named `gun321/launcher` and dependencies including Illuminate database/events/validation, Carbon and Ramsey UUID.
6. The repository includes a `Database` directory with three tracked SQL Server backup files.
7. The Road.Service executable starts `Game.Server.GameServer`; Center.Service starts `Center.Server.CenterServer`; Fighting.Service starts `Fighting.Server.FightServer`.
8. GameServer startup opens a configured client socket, initializes game managers, and connects to Center using `LoginServerConnector`. It also has an additional-center connector path.
9. Game.Server has a separate `FightServerConnector` packet path for battle/room/game events.
10. Center.Server starts a WCF `CenterService` in addition to its socket listener.
11. GameServerConfig performs a database-backed service metadata lookup while loading configuration.
12. Game, Center, and Fighting startup paths include script recompilation and script/event registration.

## Preliminary runtime topology (source-traced, not deployment-verified)

- Road.Service → Game.Server runtime.
- Center.Service → Center.Server runtime.
- Fighting.Service → Fighting.Server runtime.
- Game.Server → Center.Server through a custom packet connector.
- Game.Server ↔ Fighting.Server integration through a separate packet connector path; connection initiation and registration sequence remain under investigation.
- Center.Server additionally exposes WCF HTTP/Net.TCP endpoints configured in Center.Service/App.config.

Configured values such as 9500, 9202, 9208, and WCF 2008/2009 are recorded in [Runtime Bootstrap](../03_MODULES/RUNTIME_BOOTSTRAP.md). They are configuration evidence, not proof of a live deployment.

## Important unknowns

- Exact process topology and service deployment order.
- Which process initiates the Fighting connection and how peers register.
- Complete client-to-server protocol and packet lifecycle.
- Packet framing, encryption, and RSA key exchange details.
- Whether every project is actively used by the deployed game.
- Database versions, schemas and compatibility of the .bak files.
- How Flash client assets are built, packaged and delivered.
- Exact runtime deployment configuration and external service availability.

## Related findings
See [Special Findings](SPECIAL_FINDINGS.md) for distributed web surfaces, Flash/resource dependencies, configuration drift, exposed secrets, and packaging risks. See [Runtime Bootstrap](../03_MODULES/RUNTIME_BOOTSTRAP.md) for startup call paths.
