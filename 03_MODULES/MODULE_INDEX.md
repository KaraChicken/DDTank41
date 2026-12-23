# Module Index

Source: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

This classification is based on observed top-level directories, solution membership, project files, configuration, and source entry points. Functional boundaries and full runtime topology remain subject to further tracing.

## Confirmed solution/project groupings

| Group | Observed projects / directories | Evidence | Status |
|---|---|---|---|
| Flash client source | `Source Flash` | ActionScript project metadata; main application `Source Flash.as`; source folder `src` | DISCOVERED |
| Launcher family | `Source Launcher` | Gun321.Client, GunDaiVietLauncher, ZGunLauncher project files; launcher README | DISCOVERED |
| Game runtime | `Game.Server`, `Game.Logic`, `Game.Base` | Included in main solution; source startup and references | ANALYZED-INITIAL |
| Road service host | `Road.Service` | Program/ConsoleStart creates and starts GameServer; service hosting action also exists | ANALYZED-INITIAL |
| Fighting service | `Fighting.Service`, `Fighting.Server` | Program/ConsoleStart creates and starts FightServer | ANALYZED-INITIAL |
| Center service | `Center.Service`, `Center.Server` | Program/ConsoleStart creates and starts CenterServer; WCF service startup | ANALYZED-INITIAL |
| Shared business/data | `Bussiness`, `SqlDataProvider`, `Tank.Data` | Project files and project references | DISCOVERED |
| Web/request endpoints | `Tank.Request` | Separate Request.sln; ASP.NET handler/page files and project references | DISCOVERED |
| Admin web application | `GameAdmin` | AdminGunny.csproj, ASP.NET pages and Web.config | DISCOVERED |
| Flash-related libraries | `Tank.Flash`, `Road.Flash` | Project files and references | DISCOVERED |
| Launcher API | `Source Launcher/api` | composer.json identifies a PHP project and dependencies | DISCOVERED |
| Database artifacts | `Database` | Tracked .bak database backup files | DISCOVERED |

## Runtime bootstrap

See [RUNTIME_BOOTSTRAP.md](RUNTIME_BOOTSTRAP.md) for the source-traced startup path and initial socket/WCF/connector findings.

## Important distinction

The main solution `DDTank 3.0.sln` lists 11 projects. `Request.sln` lists 5 projects, with overlap. Additional project files exist outside these solution memberships. Do not assume one solution represents the entire repository.

## Next analysis

- Trace Game↔Fighting peer registration and connection initiation.
- Trace Center node registration and custom packet authentication.
- Inspect Game.Base socket, connector, packet framing, encryption and RSA implementation.
- Trace Flash login/request handlers and launcher integration.
- Validate database schema and deployment artifacts.
