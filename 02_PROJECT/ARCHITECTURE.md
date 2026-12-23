# Architecture Discovery

Source: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

## Evidence-backed observations

1. The repository contains an ActionScript Flash client project under `Source Flash`. Its `.actionScriptProperties` declares `Source Flash.as` as the main application and `src` as the source folder.
2. The repository contains multiple .NET Framework projects, including projects targeting net472, net48, net40, v4.6, v4.7.2 and v4.8.
3. The main Visual Studio solution `DDTank 3.0.sln` includes 11 projects: Bussiness, Center.Server, Center.Service, Fighting.Server, Fighting.Service, Game.Base, Game.Logic, Game.Server, Road.Service, SqlDataProvider and Road.Flash.
4. A separate `Request.sln` includes Bussiness, SqlDataProvider, Tank.Request, Game.Base and Road.Flash.
5. `Source Launcher/api/composer.json` declares a PHP project named `gun321/launcher` and dependencies including Illuminate database/events/validation, Carbon and Ramsey UUID.
6. The repository includes a `Database` directory with three tracked SQL Server backup files.

## Preliminary architecture hypothesis (not verified runtime topology)

The project names and declared references suggest distinct game, center, fighting and road service components, shared business/data libraries, web request endpoints, a Flash client, and launcher components. This is a discovery hypothesis only. Actual runtime connections, protocol boundaries and deployment topology require reading startup code and configuration.

## Explicit unknowns
- Exact process topology and service deployment order.
- Which service owns each network port.
- Client-to-server protocol and message lifecycle.
- Whether every project is actively used by the deployed game.
- Database versions, schemas and compatibility of the .bak files.
- How Flash client assets are built, packaged and delivered.
