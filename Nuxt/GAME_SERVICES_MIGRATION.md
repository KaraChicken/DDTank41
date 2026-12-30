# Center, Fighting and Road migration contract

Status: transport foundation, Center peer authentication, and a new-protocol Center TCP listener integration slice are implemented and covered by CI. The legacy Center service is not replaced; Fighting and Road remain domain-only slices.

## Center peer handshake evidence

The legacy source establishes this flow:

1. `Center.Server.ServerClient.OnConnect()` creates an RSA key pair for the connection and sends its public modulus/exponent.
2. `Game.Server.LoginServerConnector` receives packet code `0`, imports the RSA public key, and encrypts `serverId,serverName`.
3. The Game connector sends the encrypted login packet to Center.
4. Center decrypts the payload, checks that it contains two comma-separated fields, parses the server ID, and checks that the corresponding configured server is in the expected initial state.

Source-level security finding: the inspected Center `HandleLogin` reads the server ID but does not compare the second field with the configured server name and does not validate a per-server shared secret. The RSA exchange protects the transport of the login string; it does not by itself authenticate the peer identity. Do not reproduce this acceptance rule in the new runtime.

## New Center peer authentication primitive

`server/services/centerPeerAuth.ts` defines a new Node-to-Node HMAC-SHA256 handshake contract:

- configured server ID and exact server name;
- a per-server shared secret of at least 32 UTF-8 bytes;
- timestamp bounded by a configurable clock-skew window;
- a high-entropy base64url nonce;
- constant-time signature comparison;
- replay rejection with a bounded in-memory nonce cache.

This is a new protocol contract, not wire-compatible with the legacy RSA packet. It is now connected to `createGameTcpServer` through `server/services/centerTcpServer.ts`. Packet 243 carries the JSON HMAC handshake; packet 244 acknowledges registration; packet 12 carries the authenticated online count. `Game.Server.LoginServerConnector` now has opt-in HMAC mode when `CenterPeerSecret` is configured, while an empty value preserves legacy RSA mode. The C# and Node implementations still need byte-level interoperability verification, and the Node listener does not yet support every business packet emitted by Game.Server. Do not route production peers to it until the remaining packet coverage and interoperability are verified. Production secret provisioning remains outstanding; do not commit secrets.

## Center service responsibilities still to migrate

The source confirms that Center is more than a server-list endpoint:

- loads configured server metadata from the legacy database;
- tracks per-server connection, online count, availability state and disconnect cleanup;
- handles player login/online/offline and cross-server presence;
- routes chat, friend, guild, mail and world-event messages;
- sends server configuration and world-event state;
- runs periodic timers for player login expiry, database saves, record saves, notices, auction/mail/guild scans, world events and guild-boss state.

The existing `ServerList.ashx` compatibility route calls the old Center WCF BasicHttp endpoint. It is a bridge, not a replacement for Center's TCP peer protocol or state managers.

## Fighting service responsibilities still to migrate

The source confirms that Fighting owns room and battle coordination, not merely packet forwarding:

- room registration/removal and room-to-game mapping;
- player proxy state and server-to-server forwarding;
- match-making, including game-type, player-count, guild, zone and rating/fight-power constraints;
- battle creation and team routing;
- room cleanup and game stop/result handling.

The inspected `ProxyRoomMgr` uses an action queue and a dedicated loop with a 20 ms target interval, 5-second matchmaking pickup interval, and 250 ms room cleanup interval. These timings and the state transitions must be compared with source behavior; replacing them with unbounded asynchronous handlers would change semantics.

## Road / Game.Server responsibilities still to migrate

The legacy Road service starts the main game TCP server and coordinates Center and Fighting peers. Its checked-in configuration includes a main game TCP port, a high client-capacity setting, ping checks, database autosave, Center/Fighting endpoints, game rates, and a server RSA private key. These are configuration evidence, not verified production deployment values.

The main runtime still owns player login, player and room lifecycle, gameplay packet dispatch, inventory/economy writes, timers, save cycles, script compilation/events, and the Game.Logic simulation. Existing TypeScript physics/terrain/object modules cover only selected reusable calculations and collision helpers.

## Implemented transport verification

- `createGameTcpServer` provides a shared TCP connection lifecycle with per-connection packet codec state and serialized asynchronous packet dispatch.
- `test-game-tcp-server.mjs` exercises fragmented and coalesced TCP frames, ordered asynchronous handlers, response framing, and malformed-frame rejection.
- `test-migration-compat.ts` exercises packet framing at arbitrary split points, coalesced frames, encrypted framing and key rotation, plus existing source-derived physics and Center SOAP fixtures.

These are local runtime/protocol unit and integration tests. They do not prove live C# interoperability, full packet dispatch compatibility, RSA login compatibility, checksum verification behavior, or complete Center/Fighting/Road replacement.

## P1 exit criteria

1. Freeze a source-derived packet catalogue for Game↔Center, Game↔Fighting and client↔Road, including code, direction, payload field order/types, state preconditions and response behavior.
2. Build independent C#-derived golden byte fixtures for plain and encrypted frames; include fragmented TCP delivery, coalescing, stream key rotation, malformed frames and disconnect recovery.
3. Implement and test Center peer authentication on both new endpoints; migrate the Game connector before routing production peers to the new Center.
4. Implement Center's server registry, peer lifecycle, player presence and timers with explicit persistence ownership.
5. Implement Fighting's room/action/matchmaking state machine and battle lifecycle, then compare deterministic fixtures with the C# source.
6. Implement Road login/session/player state and only then connect the migrated gameplay handlers and data repositories.
7. Run load, soak, reconnect, failover and graceful-shutdown tests before cutover. Keep the legacy services available for rollback until equivalence is demonstrated.

No service is considered migrated merely because the generic TCP server starts or the static Nuxt build succeeds.

## Additional source-derived service slices

The following service-domain foundations are now implemented and independently tested:

- `server/services/centerServerRegistry.ts`: mirrors Center startup state, peer registration, ping-derived online/load state, and disconnect reset. Its load thresholds match the inspected `ServerMgr.GetState` source logic, including the strict greater-than-half boundary.
- `server/services/fightingRoomActionQueue.ts`: mirrors the legacy room action queue's snapshot-and-clear batch behavior, per-action exception isolation, and deferred execution of actions enqueued during a drain. The 20 ms loop, 5-second match pickup, and 250 ms room cleanup intervals are recorded as source-derived constants.
- `server/services/roadLoginSessionRegistry.ts`: ports the inspected `LoginMgr` player-ID map semantics, duplicate-client replacement, account lookup, transfer via `LoginClient`, and identity-checked stale-socket cleanup. Disconnect/kick side effects remain the network caller's responsibility.

The Center registry, player presence packets `3`–`6`, config packets `7`–`8`, source-derived routing, MacroDrop packet `178`, and World Boss packets `79`, `81`–`86` are now wired into the Node listener. A SOAP 1.1 loopback endpoint maps the checked-in CenterService operations; generated BasicHttp client compatibility remains unverified, and SQL-backed server reload still fails explicitly. AAS/daily-award config is persisted in shared SQLite, and source-derived player login-lapse and system-notice timers are active. The C# connector has opt-in HMAC with a nonce-bound signed acknowledgement, but it has not been compiled or verified against Node in this workspace; its business traffic also exceeds the currently ported packet set. Center auction/mail/consortia/record timers, consortia boss and remaining packet families remain open. Fighting and Road remain domain-level slices not wired into listeners, repositories, packet dispatchers, or production lifecycles. Matchmaking, battle execution, full login and gameplay remain unimplemented.



## Center TCP listener integration slice — 2026-12-30

- Added `server/services/centerTcpServer.ts`, wiring `centerPeerAuth.ts` and `centerServerRegistry.ts` into the shared TCP runtime.
- Defined a versioned Node peer extension: packet 243 for HMAC handshake, packet 244 for registration acknowledgement, and packet 12 for authenticated four-byte online-count heartbeat.
- The listener rejects legacy RSA packet 0, unknown packets, unauthenticated heartbeats, invalid signatures, duplicate active registrations, and malformed heartbeat payloads.
- Authenticated disconnects reset the registry state and online count.
- Added `test:center-tcp` and included it in the GitHub Actions workflow. Run 52480405773 previously completed successfully with the earlier Center/Fighting/Road domain suites. Listener run 52586117229 exposed a Node .mjs test syntax error (a TypeScript-only type import); the test was corrected, and rerun 52586336918 also exposed remaining TypeScript annotations in the `.mjs` test. These have now been removed; run 52586554254 completed successfully: typecheck, all test suites including `test:center-tcp`, static generation, and dist publication passed.
- This is not full legacy C# wire compatibility or full Center migration. The connector now has an opt-in HMAC path, but byte-level interoperability, the remaining Center business handlers, WCF SOAP service, timers, persistence, and production secret provisioning remain outstanding.
