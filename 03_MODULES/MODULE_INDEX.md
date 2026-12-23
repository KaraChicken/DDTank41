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

## Runtime bootstrap and protocol

- [RUNTIME_BOOTSTRAP.md](RUNTIME_BOOTSTRAP.md): executable startup paths, service roles, configured listeners, and peer connector topology.
- [SERVER_PEER_LIFECYCLE.md](SERVER_PEER_LIFECYCLE.md): Center peer registration, Game↔Fighting bridge, room lifecycle, and reconnect behavior.
- [PROTOCOL_TRANSPORT.md](PROTOCOL_TRANSPORT.md): TCP framing, packet header, RSA login exchange, packet dispatch domains, and security review observations.
- [PACKET_CATALOG.md](PACKET_CATALOG.md): initial packet handler maps for Game↔Center and Game↔Fighting, scoped by direction.

## Important distinction

The main solution `DDTank 3.0.sln` lists 11 projects. `Request.sln` lists 5 projects, with overlap. Additional project files exist outside these solution memberships. Do not assume one solution represents the entire repository.

## Next analysis

- Trace packet payload schemas and state transitions.
- Trace Game↔Fighting room/game lifecycle and reward persistence.
- Audit packet integrity and optional stream encryption call sites.
- Trace Flash login/request handlers and launcher integration.
- Validate database schema and deployment artifacts.
