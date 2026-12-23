# Project Reference Map

Source: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Edges below are extracted from `ProjectReference` entries in the corresponding project files. They represent build-time project references, not necessarily runtime network dependencies.

| Project | Target framework | Project references |
|---|---|---|
| `Bussiness/Bussiness.csproj` | `net472` | `Game.Base`, `SqlDataProvider` |
| `Center.Server/Center.Server.csproj` | `net472` | `Bussiness`, `Game.Base`, `SqlDataProvider` |
| `Center.Service/Center.Service.csproj` | `net48` | `Bussiness`, `Center.Server`, `Game.Base` |
| `Fighting.Server/Fighting.Server.csproj` | `net472` | `Bussiness`, `Game.Base`, `Game.Logic`, `SqlDataProvider` |
| `Fighting.Service/Fighting.Service.csproj` | `net48` | `Bussiness`, `Fighting.Server`, `Game.Base`, `Game.Logic` |
| `Game.Base/Game.Base.csproj` | `net472` | — |
| `Game.Logic/Game.Logic.csproj` | `net472` | `Bussiness`, `Game.Base`, `SqlDataProvider` |
| `Game.Server/Game.Server.csproj` | `net472` | `Bussiness`, `Game.Base`, `Game.Logic`, `SqlDataProvider` |
| `GameAdmin/AdminGunny.csproj` | `v4.6` | `Bussiness`, `SqlDataProvider` |
| `Road.Flash/Road.Flash.csproj` | `v4.7.2` | `SqlDataProvider` |
| `Road.Service/Road.Service.csproj` | `net48` | `Bussiness`, `Game.Base`, `Game.Logic`, `Game.Server`, `SqlDataProvider` |
| `Source Launcher/Gun321.Client.csproj` | `net40` | — |
| `Source Launcher/GunDaiVietLauncher/GunDaiVietLauncher.csproj` | `v4.0` | — |
| `Source Launcher/ZGunLauncher/ZGunLauncher.csproj` | `v4.0` | — |
| `SqlDataProvider/SqlDataProvider.csproj` | `net472` | — |
| `Tank.Data/Tank.Data.csproj` | `v4.8` | `SqlDataProvider` |
| `Tank.Flash/Tank.Flash.Single.csproj` | `v4.6` | `Bussiness`, `Road.Flash`, `SqlDataProvider` |
| `Tank.Request/Tank.Request.csproj` | `v4.7.2` | `Bussiness`, `Game.Base`, `Road.Flash`, `SqlDataProvider` |
| `GameAdmin/Backup/AdminGunny.csproj` | `v4.0` | `Bussiness`, `SqlDataProvider` |

## Main solution membership
`DDTank 3.0.sln`: Bussiness, Center.Server, Center.Service, Fighting.Server, Fighting.Service, Game.Base, Game.Logic, Game.Server, Road.Service, SqlDataProvider, Road.Flash.

## Request solution membership
`Request.sln`: Bussiness, SqlDataProvider, Tank.Request, Game.Base, Road.Flash.

## Cautions
- Project references are not the same as runtime call graphs.
- Legacy non-SDK project formats may encode references differently; this first pass uses explicit ProjectReference XML elements.
- Launcher projects and Flash sources require separate build and packaging analysis.
