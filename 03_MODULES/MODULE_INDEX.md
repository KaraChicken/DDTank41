# Module Index

Source: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

This first-pass classification is based on observed top-level directories, solution membership, project files, and declared ProjectReference edges. Functional boundaries and runtime topology remain subject to source analysis.

## Confirmed solution/project groupings

| Group | Observed projects / directories | Evidence | Status |
|---|---|---|---|
| Flash client source | `Source Flash` | ActionScript project metadata; main application `Source Flash.as`; source folder `src` | DISCOVERED |
| Launcher family | `Source Launcher` | Gun321.Client, GunDaiVietLauncher, ZGunLauncher project files; launcher README | DISCOVERED |
| Game runtime | `Game.Server`, `Game.Logic`, `Game.Base` | Included in main solution; project references | DISCOVERED |
| Road service | `Road.Service`, `Road.Flash` | Main solution; Road.Service references Game.Server and shared projects | DISCOVERED |
| Fighting service | `Fighting.Service`, `Fighting.Server` | Main solution; project references | DISCOVERED |
| Center service | `Center.Service`, `Center.Server` | Main solution; project references | DISCOVERED |
| Shared business/data | `Bussiness`, `SqlDataProvider`, `Tank.Data` | Project files and project references | DISCOVERED |
| Web/request endpoints | `Tank.Request` | Separate Request.sln; ASP.NET handler/page files and project references | DISCOVERED |
| Admin web application | `GameAdmin` | AdminGunny.csproj, ASP.NET pages and Web.config | DISCOVERED |
| Flash-related libraries | `Tank.Flash`, `Road.Flash` | Project files and references | DISCOVERED |
| Launcher API | `Source Launcher/api` | composer.json identifies a PHP project and dependencies | DISCOVERED |
| Database artifacts | `Database` | Tracked .bak database backup files | DISCOVERED |

## Important distinction
The main solution `DDTank 3.0.sln` lists 11 projects. `Request.sln` lists 5 projects, with overlap. Additional project files exist outside these solution memberships. Do not assume one solution represents the entire repository.

## Next analysis
- Inspect service startup code and configuration.
- Trace network listeners and service-to-service communication.
- Inspect ActionScript source and launcher packaging.
- Inspect SQL provider, schema and database backup provenance.
