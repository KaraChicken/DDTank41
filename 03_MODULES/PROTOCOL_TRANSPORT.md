# Custom TCP Transport and Server-to-Server Protocol

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Status: SOURCE-TRACED INITIAL SPECIFICATION. This is not yet a complete protocol specification, client compatibility test, or cryptographic audit.

## 1. Transport implementation

`Game.Base.BaseServer` creates an IPv4 TCP stream socket, binds it to the configured IP/port, listens with backlog 100, and accepts clients asynchronously. For each accepted socket it creates a role-specific `BaseClient`, registers it in the client collection, and begins asynchronous receive processing.

`BaseClient` uses `SocketAsyncEventArgs` for asynchronous receive and a `StreamProcessor` for packet framing and queued TCP sending. The receive buffer is 8192 bytes in the inspected service clients. A receive buffer overflow or socket receive failure disconnects the client.

`BaseConnector` is the outbound counterpart: it creates a TCP socket and connects to a configured remote endpoint. When auto-reconnect is enabled, disconnects trigger a retry timer. Both Game→Center and Game→Fighting connector classes enable auto-reconnect.

## 2. Packet header

`Game.Base.Packets.GSPacketIn` defines a 20-byte header:

| Offset | Width | Field | Evidence |
|---:|---:|---|---|
| 0 | 2 | Magic/header marker: decimal 29099 (`0x71AB`) | `GSPacketIn.HEADER`, `WriteHeader()` |
| 2 | 2 | Total packet length | `WriteHeader()` |
| 4 | 2 | Checksum | `checkSum()`, `WriteHeader()` |
| 6 | 2 | Packet code | `WriteHeader()` |
| 8 | 4 | Client ID | `WriteHeader()` |
| 12 | 4 | Parameter 1 | `WriteHeader()` |
| 16 | 4 | Parameter 2 | `WriteHeader()` |

Payload begins at byte offset 20. Integer fields are written big-endian by `PacketIn.WriteInt/WriteShort`.

The checksum starts from 119, adds bytes from offset 6 through the end of the packet, and masks the result with `0x7F7F`.

## 3. Receive framing

`StreamProcessor.ReceiveBytes()`:
1. Accumulates incoming TCP bytes until at least 20 bytes are available.
2. Scans for the two-byte marker 29099.
3. Reads the declared packet length.
4. Accepts candidate lengths from 20 through 8192 bytes.
5. Waits for the complete packet if the receive buffer contains only a partial packet.
6. Copies the packet into a `GSPacketIn`, reads the header, and dispatches it to `BaseClient.OnRecvPacket()`.
7. Resynchronizes or disconnects when the candidate header/length is invalid, depending on the client's `Strict` setting.

TCP is a byte stream; the parser explicitly handles partial and coalesced packets rather than assuming one socket read equals one packet.

## 4. Checksum validation question

The sender writes a checksum into the header. In the inspected receive path, `GSPacketIn.ReadHeader()` reads and discards the checksum field, and `StreamProcessor.ReceiveBytes()` does not compare it with a recomputed checksum before dispatch. This is a concrete integrity-validation concern in the reviewed path. Confirm whether another layer validates it before changing protocol behavior; do not assume the checksum currently protects received payloads.

## 5. RSA login handshakes

There are distinct RSA handshakes for Game clients and server peers.

### Game client
- `GameClient` sets `Encryted = true`.
- Flash `ByteSocket` also defaults to encrypted mode and starts with the shared initial 8-byte key.
- Flash `GameSocketOut.sendLogin()` creates a timestamp, a random 8-byte stream key, and account/password text; it RSA-encrypts the login payload, sends the LOGIN packet, then switches the client stream key to the random value.
- Game `UserLoginHandler` decrypts the login payload using `WorldMgr.RsaCryptor`, extracts the random 8-byte key, and calls `client.setKey()` before validating the account/password through Center WCF.

This confirms the custom stream transform is active on the Game client connection. It is a proprietary stateful byte transform, not TLS.

### Game ↔ Center and Game ↔ Fighting peers
The Center and Fighting server-side `ServerClient.OnConnect()` implementations:
- Generate an RSA key pair.
- Send packet code 0 containing the public modulus and exponent.
- Receive packet code 1 containing bytes encrypted with that public key.
- Decrypt the payload using the private key and split the resulting UTF-8 text on a comma.

Game-side connectors respond to packet code 0:
- `LoginServerConnector` encrypts `serverId,serverName` and sends packet code 1 to Center.
- `FightServerConnector` encrypts its configured `m_key` and sends packet code 1 to Fighting.

The peer RSA exchange protects the login string in transit, but does not establish confidentiality or integrity for subsequent peer packets. No TLS is configured for these custom TCP socket paths in the inspected source.

## 6. Authentication validation concern

The reviewed Center `ServerClient.HandleLogin()` decrypts two comma-separated fields, parses the first as a server ID, and loads the matching ServerInfo. In that method, the second field is not compared with an expected server name or secret before the client is accepted.

The reviewed Fighting `ServerClient.HandleLogin()` checks that the decrypted text has two fields and parses the first field as an integer, but the shown handler does not compare either field with an expected server identity or shared secret.

This may be an incomplete or legacy authentication design, but the inspected handlers do not demonstrate proof-of-possession of the configured shared key. Treat it as a high-priority security finding and trace all surrounding authentication/registration paths before remediation. Do not assume the XML `key` attribute alone authenticates a peer.

## 7. Stream transform implementation

`BaseClient` initializes its stream state using an 8-byte constant. The Game client explicitly enables `Encryted`, and `UserLoginHandler` replaces the initial key with the random 8-byte value sent inside the RSA-protected login payload. Flash `ByteSocket` mirrors the same key reset/synchronization flow and the matching send/receive transform.

The Game↔Center and Game↔Fighting peer connectors do not show the same `Encryted = true` activation in their reviewed constructors. Do not assume the Game-client transform also protects inter-service packets. A repository-wide audit of `Encryted`, `setKey`, and `SetFsm` remains necessary.

The WCF Center endpoint is configured with `netTcpBinding` security mode `None` in the checked-in Center.Service configuration. This is separate from both custom TCP paths.

## 8. Initial packet domains

### Game ↔ Center
`LoginServerConnector` dispatches Center-originated packet codes for login approval, online/offline state, notices, mail, guild/consortia, configuration/rate changes, and world-boss events. Center `ServerClient` handles the corresponding peer messages and broadcasts selected events to connected servers.

### Game ↔ Fighting
`FightServerConnector` dispatches packet codes for player forwarding, game ID synchronization, disconnect, game-over, item use, rewards, room/game lifecycle, and mission/battle events. Fighting `ServerClient` dispatches the reciprocal control messages and maintains proxy-room/game state.

See [PACKET_CATALOG.md](PACKET_CATALOG.md) for the initial direction-scoped handler map.

## 9. High-priority follow-up

1. Trace every call site of `Encryted`, `setKey`, and `SetFsm` across the full source tree.
2. Confirm whether checksum verification exists outside `StreamProcessor.ReceiveBytes()`.
3. Determine whether server identity/shared-key validation is performed outside the inspected peer login handlers.
4. Document packet codes, payload field order, and state transitions for Game↔Center and Game↔Fighting.
5. Identify RSA key distribution, lifetime, replay protections, transport exposure, and whether any TLS tunnel is expected in deployment.
6. Add protocol regression tests before changing packet framing, checksum, or encryption behavior.
