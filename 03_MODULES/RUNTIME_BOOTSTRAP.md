# Runtime Bootstrap and Initial Service Topology

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Status: INITIAL SOURCE-TRACED ANALYSIS. This is not yet a complete deployment topology or packet-level protocol specification.

## 1. Executable entry points

Three service executables expose a similar command-line action dispatcher:

| Executable project | Entry point | Default action | Startup action |
|---|---|---|---|
| `Road.Service` | `Road.Service/Program.cs` | `--start` | `Game.Service.actions.ConsoleStart` |
| `Center.Service` | `Center.Service/Program.cs` | `--start` | `Center.Service.actions.ConsoleStart` |
| `Fighting.Service` | `Fighting.Service/Program.cs` | `--start` | `Fighting.Service.action.ConsoleStart` |

Each Program sets the private assembly search path to `./lib`, registers actions, defaults an empty argument list to `--start`, and invokes the selected action. This establishes separate process entry points; it does not establish the order in which an operator must launch them.

## 2. Road.Service hosts Game.Server

The Road console startup action performs this sequence:
1. Creates a `GameServerConfig`.
2. Calls `GameServer.CreateInstance(...)`.
3. Calls `GameServer.Instance.Start()`.
4. Sets `GameServer.KeepRunning` and enters a console command loop.
5. Loads combined-fusion data through `FusionCombined.ListCombinedFusion()`.

The service-mode action `ServiceRun` calls `ServiceBase.Run(new GameServerService())`. Therefore the same project supports console and Windows Service hosting paths. The exact service wrapper lifecycle should be traced before changing shutdown or deployment behavior.

## 3. Game.Server startup sequence

The constructor of `GameServerConfig` loads app settings and then queries `ServiceBussiness.GetServiceSingle(ServerID)` to populate server name, room/player limits, and zone metadata. This means GameServer configuration initialization is database-dependent; a valid appSettings connection string alone is not sufficient if the selected service row is missing.

The traced `GameServer.Start()` sequence includes:
- Refreshing game properties.
- Recompiling scripts and registering script components.
- Checking the configured edition against the compiled server edition.
- Opening the client-facing socket using configured IP and port.
- Allocating packet buffers.
- Initializing logging, world/map/item/mission/drop/economy and other managers.
- Loading battle peer definitions through `BattleMgr.Setup()`.
- Connecting to the center/login server via `InitLoginServer()`.
- Optionally connecting to additional center/login servers via `InitOtherLoginServer()`.
- Starting room/game/battle managers and the base server listener.

The startup code contains many additional manager initializers; this list is intentionally representative, not exhaustive. A failed required `InitComponent` generally aborts startup.

## 4. Fighting.Server startup sequence

`Fighting.Service.action.ConsoleStart` loads `FightServerConfig`, creates a `FightServer`, and invokes `FightServer.Instance.Start()`.

The traced `FightServer.Start()` sequence opens its configured socket, recompiles scripts, registers script components, initializes proxy rooms and game managers, initializes map/item/prop/ball/drop/NPC/wind/language data, starts the base listener, then starts room/game managers. Its configured default port is 9208; the checked-in Fighting.Service app config also specifies 9208.

The Fighting process has its own `ServerClient` connections and room/game lifecycle. Its full peer registration and connection direction still need to be followed from the Game.Server battle connector and server manager code.

## 5. Center.Server startup sequence

`Center.Service.actions.ConsoleStart` creates a `CenterServerConfig` and invokes `CenterServer.Instance.Start()`.

The traced `CenterServer.Start()` sequence recompiles/registers scripts, checks the server edition, opens its configured socket, starts the WCF `CenterService`, loads the server list, initializes macro-drop/language/world/global timers/title/world-event managers, starts the base listener, and notifies the game event system.

The checked-in Center.Service config declares WCF endpoints including a Net.TCP endpoint at `127.0.0.1:2009` and HTTP metadata/basic-HTTP endpoints. These are configuration declarations, not proof that a remote deployment uses loopback.

## 6. Confirmed configuration values (source defaults vs checked-in environment)

| Role | Setting | Observed value | Evidence / qualification |
|---|---|---:|---|
| Road/Game client listener | `Port` | 9500 | GameServerConfig default and Road.Service config |
| Road/Game center connector | `LoginServerPort` | 9202 | GameServerConfig default; Road config sets login server address/port |
| Center listener | `Port` | 9202 | Center.Service config |
| Fighting listener | `Port` | 9208 | Fighting config |
| Center WCF Net.TCP | endpoint | 2009 | Center.Service App.config |
| Center WCF HTTP base | endpoint | 2008 | Center.Service App.config |

These are repository configuration values, not a verified live network scan. Some configs use loopback addresses; others contain environment-specific defaults. Verify the actual deployment config before using these values operationally.

## 7. Initial inter-service protocol evidence

Two connector classes expose explicit packet dispatch:
- `Game.Server/LoginServerConnector.cs` dispatches center-originated packet codes for login approval, player online/offline state, notices, mail, guild/consortia, rates, and world-boss events.
- `Game.Server/Battle/FightServerConnector.cs` dispatches fighting-originated events including forwarding packets to players/rooms, game start/stop, player disconnect, game-over, item use, and reward/stat updates.

The transport is implemented by `Game.Base.BaseServer`, `BaseClient`, `BaseConnector`, and `StreamProcessor`. The packet header is 20 bytes with marker 29099, length, checksum, packet code, client ID, and two integer parameters. See [PROTOCOL_TRANSPORT.md](PROTOCOL_TRANSPORT.md) for framing, RSA handshake, and security review notes.

## 8. Key architectural implications

- `Road.Service` is the host executable for the primary `Game.Server` runtime; do not treat the project names as separate independent services.
- Center, Game/Road, and Fighting have separate startup processes and socket listeners.
- Game.Server reaches Center through a custom packet connector; Center also exposes a separate WCF service endpoint for management/API calls.
- Game.Server loads Fighting peer endpoints from `Road.Service/battle.xml` and initiates outbound `FightServerConnector` connections through `BattleMgr`.
- Game.Server requires its Center connection during startup; Center availability and its database-backed server list are startup dependencies.
- Fighting peer connections are outbound from Game and configured with auto-reconnect; the precise retry interaction is documented separately.
- Startup is coupled to database-backed server metadata and dynamic script compilation.
- The custom peer protocol uses an RSA login handshake; this is not evidence that all subsequent traffic is protected.

## 9. Detailed lifecycle

See [SERVER_PEER_LIFECYCLE.md](SERVER_PEER_LIFECYCLE.md) for the source-traced Game→Center registration, Game→Fighting connection, room bridge, reconnection, and authentication review.

## 10. Next source-tracing tasks

1. Catalogue Center packet codes and server-state transitions.
2. Catalogue Fighting packet codes and room/game payload schemas.
3. Trace packet framing, encryption toggles, checksum handling, and RSA key lifecycle.
4. Trace Flash login/request flow from ActionScript request classes through `Tank.Request` to the Center/Game login protocol.
5. Verify service startup dependencies and deployment order from actual service installation scripts/configuration, not inferred from ports.
