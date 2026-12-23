# Initial Inter-Service Packet Catalogue

Source baseline: `KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

Status: HANDLER-DISPATCH CATALOGUE. Names below are taken from switch dispatches; payload layouts and complete business semantics require per-handler analysis. Packet codes are scoped to a connection direction and are not globally unique.

## 1. Game → Center: packets received by Center.Server.ServerClient

| Code | Handler / behavior | Initial interpretation |
|---:|---|---|
| 1 | `HandleLogin` | Peer registration after RSA challenge |
| 3 | `HandleUserLogin` | Game reports player login |
| 4 | `HandleUserOffline` | Game reports player offline |
| 5 | `HandleUserOnline` | Game reports player online |
| 6 | `HandleQuestUserState` | Quest/player state update |
| 10 | `HandkeItemStrengthen` | Strengthen item event forwarded |
| 11 | `HandleReload` | Reload command/result |
| 12 | `HandlePing` | Peer heartbeat |
| 13 | `HandleUpdatePlayerState` | Player state update |
| 14 | `HandleMarryRoomInfoToPlayer` | Marriage room information |
| 15 | `HandleShutdown` | Shutdown coordination |
| 19 | `HandleChatScene` | Scene chat |
| 37 | `HandleChatPersonal` | Personal chat |
| 72, 73 | `HandleBigBugle` | Broadcast/chat item event |
| 81–86 | World-boss handlers | Rank, fight-over, room close, blood/private info |
| 117 | `HandleMailResponse` | Mail response |
| 128 | `HandleConsortiaResponse` | Consortia response |
| 130 | `HandleConsortiaCreate` | Consortia creation |
| 156 | `HandleConsortiaOffer` | Consortia contribution |
| 158 | `HandleConsortiaFight` | Consortia battle |
| 160 | `HandleFriend` | Friend state/event |
| 178 | `HandleMacroDrop` | Macro-drop update |
| 180–186 | Consortia boss handlers | Add/rank/extend/create/reload/blood updates |
| 240 | `HandleIPAndPort` | Endpoint information; handler body requires review |

Codes 2, 7–9, 16–18, 157, 159, 179, and 185 are explicitly ignored/returned in the inspected switch paths. This does not imply they are unused elsewhere.

## 2. Center → Game: packets received by Game.Server.LoginServerConnector

| Code | Handler / behavior |
|---:|---|
| 0 | RSA public key challenge |
| 2 | `HandleKitoffPlayer` |
| 3 | `HandleAllowUserLogin` |
| 4 | `HandleUserOffline` |
| 5 | `HandleUserOnline` |
| 7 | `HandleASSState` |
| 8 | `HandleConfigState` |
| 9 | `HandleChargeMoney` |
| 10 | `HandleSystemNotice` |
| 13 | `HandleUpdatePlayerMarriedState` |
| 14 | `HandleMarryRoomInfoToPlayer` |
| 15 | `HandleShutdown` |
| 19 | `HandleChatConsortia` |
| 37 | `HandleChatPersonal` |
| 38 | `HandleSysMess` |
| 72, 73 | `HandleBigBugle` |
| 117 | `HandleMailResponse` |
| 128 | `HandleConsortiaResponse` |
| 130 | `HandleConsortiaCreate` |
| 158 | `HandleConsortiaFight` |
| 160 | `HandleFriend` |
| 177 | `HandleRate` |
| 178 | `HandleMacroDrop` |
| 180 | `HandleConsortiaBossInfo` |
| 904, 906, 907, 909, 911, 912 | Elite-game status/rank/start/round/player-sync/reload handlers |
| Named `eChatServerPacket` values | World-boss blood/start/rank/fight-over/room-close/private-info handlers |
| 185 | Consortia boss award handler |

## 3. Game → Fighting: packets received by Fighting.Server.ServerClient

| Code | Handler / behavior |
|---:|---|
| 1 | `HandleLogin` after RSA challenge |
| 2 | `HanleSendToGame` (despite the method name, dispatches packet into the Fighting game object) |
| 3 | `HandleSysNotice` |
| 19 | `HandlePlayerMessage` |
| 36 | `HandlePlayerUsingProp` |
| 64 | `HandleGameRoomCreate` |
| 65 | `HandleGameRoomCancel` |
| 77 | `HandleConsortiaAlly` |
| 83 | `HandlePlayerExit` |

Code 64 serializes room metadata plus a substantial player snapshot, including identity/profile, level/stats, equipment, buffs, VIP, pet, and card-buff data. Fighting constructs a `ProxyRoom` and `ProxyPlayer` objects from that snapshot.

## 4. Fighting → Game: packets received by Game.Server.FightServerConnector

| Code | Handler / behavior |
|---:|---|
| 0 | RSA public key challenge |
| 19 | Player chat forwarded to Game world |
| 32 | Packet forwarded to a player |
| 33 | Player game-ID synchronization |
| 34 | Player disconnect |
| 35 | Game-over/result handling |
| 36 | Player item-use result |
| 38–45 | Player currency/experience/consortia fight updates |
| 48–52 | Item/GP/offer/rob-riches updates |
| 65 | Room removal |
| 66 | Game start |
| 67 | Packet forwarded to a room |
| 68 | Game stop |
| 73–77 | Healstone, money, gift token, medal, consortia ally |
| 84–86 | League money, prestige, rest-count |
| 88 | Fight NPC |
| 89 | Active money |

## 5. Interpretation constraints

- The same numeric code may mean different things in different directions. Always identify the socket role and receiving dispatcher.
- This catalogue is based on switch cases, not an exhaustive search of every packet constructor.
- A handler name is not a complete payload schema. The next pass must inspect each handler's read/write order and state mutation.
- Some dispatchers run packet work on a ThreadPool; ordering guarantees and race conditions need separate analysis.
- No protocol changes should be made from this table alone. Build a regression corpus of representative packet payloads first.

## 6. Next analysis

1. Trace Center login/player-state packet payloads and LoginMgr transitions.
2. Trace Fighting room create/start/stop/game-over payloads and matching Game-side send methods.
3. Identify packet code constants/enums shared by both sides.
4. Verify ordering, duplicate delivery, and reconnect resynchronization behavior.
5. Add tests for packet header parsing, checksum validation, and malformed length handling.
