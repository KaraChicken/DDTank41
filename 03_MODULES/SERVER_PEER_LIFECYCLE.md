# Server Peer Lifecycle: Center Registration and Fighting Bridge

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Status: SOURCE-TRACED INITIAL LIFECYCLE. Deployment sequencing and all message semantics remain to be validated.

## 1. Game → Center registration

### Center side
1. `CenterServer.Start()` invokes `ServerMgr.Start()`.
2. `ServerMgr.Start()` loads `ServerInfo[]` through `ServiceBussiness.GetServerList()`.
3. Each loaded server record is initialized in memory with `State = 1` and `Online = 0`.
4. `CenterServer.GetNewClient()` creates a `Center.Server.ServerClient` for each accepted TCP connection.
5. On connection, `ServerClient.OnConnect()` creates an RSA key pair and sends packet code 0 with the public modulus/exponent.
6. On packet code 1, `ServerClient.HandleLogin()` decrypts a comma-separated payload, parses its first field as server ID, finds the corresponding ServerInfo, and accepts only when the record exists and `State == 1`. It then sets `Strict = false`, sends config/world-event state, and changes the record to `State = 2`.

On disconnect, the client clears its RSA state, removes player associations, and returns its associated server record to `State = 1` and `Online = 0`.

### Game side
1. `GameServerConfig` supplies `LoginServerIp`, `LoginServerPort`, `ServerID`, and `ServerName`.
2. `GameServer.Start()` calls `InitLoginServer()`, which constructs `LoginServerConnector` and immediately calls `Connect()`.
3. `LoginServerConnector` enables auto-reconnect and starts in strict mode.
4. When it receives packet code 0, it encrypts the string `serverId,serverName` with the Center public key and sends packet code 1. It then sends its configured listening IP/port.

### Startup dependency
`GameServer.Start()` treats `InitLoginServer()` as a required initialization component. Therefore the Center listener and its database-backed server list must be available before Road/Game can complete startup. This is a source-derived dependency, not an operator deployment guide; exact production startup scripts still need inspection.

## 2. Game → Fighting registration and room bridge

1. `GameServer.Start()` invokes `BattleMgr.Setup()`, which reads `battle.xml` from the Road service working directory when present.
2. Each XML entry supplies server ID, IP, port, and a shared-key-like value used to construct a `BattleServer`.
3. `BattleMgr.Start()` starts each configured `BattleServer`.
4. `BattleServer` constructs a `FightServerConnector` with auto-reconnect enabled and strict mode enabled.
5. The Fighting listener accepts the connection as a `Fighting.Server.ServerClient`; its `OnConnect()` sends an RSA public key in packet code 0.
6. Game's `FightServerConnector` handles packet code 0 and responds with packet code 1 containing the RSA-encrypted configured key string.
7. Game maintains a per-Fighting-server room dictionary. Adding a room sends packet code 64 with room metadata and a serialized player snapshot.
8. Fighting's `ServerClient.OnRecvPacket()` dispatches packet code 64 to `HandleGameRoomCreate()`, which builds the proxy-room/player state used by its game runtime.
9. Subsequent packet codes carry game/player actions and results in both directions. The exact full state machine is not yet catalogued.

The checked-in `Road.Service/battle.xml` contains one peer entry, targeting loopback and port 9208. The key value is intentionally not reproduced here.

## 3. Reconnection behavior

- `BaseConnector` retries failed connections when auto-reconnect is enabled.
- `BattleMgr` also listens for a `BattleServer` disconnect event, removes the peer, and attempts a bounded retry cycle. Its retry count resets after a sufficiently long stable interval.
- When a Fighting peer disconnects, `BattleServer` clears its room mapping and notifies `BattleMgr`.
- Center connection reconnection is handled separately by `GameServer`'s login connector/disconnect callbacks.

The interaction between the connector-level timer and BattleMgr-level retry policy deserves a dedicated test; do not assume there is only one retry mechanism.

## 4. Peer authentication review

The Center and Fighting server-side handlers both decrypt a two-field login string. In the reviewed Center handler, the server ID is used to select a database-backed ServerInfo and the second field is not visibly compared to an expected value. In the reviewed Fighting handler, the first field is parsed as an integer but not compared to a configured server ID, and the second field is not visibly validated.

This is a confirmed code-review observation about the inspected handlers, not a final exploitability conclusion. Trace all registration controls, network ACL assumptions, and historical protocol compatibility before modifying authentication. The current evidence does not demonstrate that the configured shared key is actually enforced by these handlers.

## 5. Data ownership boundary

- Center maintains server records, player-to-server associations, online state, and cross-server coordination.
- Game/Road owns player sessions, world state, game rooms, and battle orchestration.
- Fighting owns proxy rooms and active battle game state; it receives player snapshots from Game and sends battle outcomes/events back.
- The custom packet bridge is therefore a state replication/command boundary, not merely a notification channel.

## 6. Next tracing tasks

1. Catalogue all Center packet codes and their state transitions.
2. Catalogue all Fighting packet codes and the exact room/game payload schema.
3. Trace how a Game room is selected, assigned, created, started, and removed on Fighting.
4. Trace result packets back into Game player persistence/reward logic.
5. Determine whether the shared key is validated in any layer outside the inspected handlers.
6. Trace Flash login and player session acquisition into the Center/Game flow.
