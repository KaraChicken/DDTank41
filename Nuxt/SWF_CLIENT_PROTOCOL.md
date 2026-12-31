# SWF game-client protocol contracts

This document records source-backed SWF-to-Game.Server contracts for the first guild and inventory migration targets. The SWF remains the only in-game client. The Nuxt guild/inventory pages have been removed; the current REST endpoints are server-side prototypes and are not protocol replacements.

## Confirmed inventory / equipment requests

| SWF outer opcode | SWF sender | Request payload | Legacy handler | Confirmed behavior |
|---|---|---|---|---|
| 49 | `GameSocketOut.sendMoveGoods` | `byte fromBagType, int fromPlace, byte toBagType, int toPlace, int count, boolean allMove` | `UserChangeItemPlaceHandler` | Moves/splits/stacks/swaps items between inventory types. Includes special handling for EquipBag, Store, Consortia, BankBag, CaddyBag and BeadBag; checks Store passcode; begins/commits changes on both bags; updates last-move timestamp. |
| 47 | SWF sender still to be located | `int fromSlot` | `UserUnchainItemHandler` | When not in a playing room, moves the equipment slot to the first empty EquipBag slot starting at 31. |
| 74 | `GameSocketOut.sendItemEquip` | `boolean byPlayerId`; if true: `int playerId`; otherwise: `UTF nickname` | `UserEquipListHandler` | Reads another player's equipped-item list (slots 0–30), player data and gemstones, then sends equipment view data. This is a query, not the equip/unequip mutation. |

### Important corrections to the REST prototype

- The old SWF equipment mutation is primarily represented by moving an item through opcode 49 (and unequip opcode 47), not by a REST `POST /inventory/:id/equip` boolean.
- Opcode 49 operates on multiple bag types and carries source/destination bag and slot, count, and all-move fields. It supports stacking, swaps, bank/guild-bank/store movement, capacity checks, passcode checks and other side effects.
- The current Nuxt REST equip endpoint is therefore **not parity-equivalent**. Do not expose it as the SWF's replacement contract or mark inventory migration complete until the packet semantics and side effects are implemented and tested.
- The source's `allMove` flag is read by the legacy handler but is not used in the inspected handler body; preserve this as an observed source fact, not as permission to reinterpret the flag.

## Confirmed guild application requests

| SWF outer opcode | SWF sender | Request payload | Legacy handler / dispatch | Confirmed behavior |
|---|---|---|---|---|
| 129 | `GameSocketOut.sendConsortiaTryIn` / `sendConsortiaCancelTryIn` | `int subCommand=0, int guildId`; cancel sends guildId 0 | `ConsortiaHandler` → `ConsortiaLogicProcessor` → `ConsortiaTryin` | Rejects players already in a guild; creates/removes application through `ConsortiaBussiness.AddConsortiaApplyUsers`; responds on outer opcode 129 with response subcommand byte 0, guildId, success boolean and translated message. |
| 129 | `GameSocketOut.sendConsortiaTryinPass` | `int subCommand=4, int applicantPlayerId` | `ConsortiaHandler` → `ConsortiaLogicProcessor` → `ConsortiaTryinPass` | Requires the acting player to have a guild; delegates applicant approval and authorization to `ConsortiaBussiness.PassConsortiaApplyUsers`; on success sends the approved member to Center via `SendConsortiaUserPass`; responds with subcommand byte 4, applicant ID, success boolean and translated message. |
| 129 | `GameSocketOut.sendConsortiaTryinDelete` | `int subCommand=5, int applicantPlayerId` | `ConsortiaHandler` → `ConsortiaLogicProcessor` → `ConsortiaTryinDel` | Deletes an application through `ConsortiaBussiness.DeleteConsortiaApplyUsers`; responds with subcommand byte 5, applicant ID, success boolean and translated message. |

The outer command processor reads the guild subcommand as a 32-bit integer (`ReadInt`), even though the command attributes store their registered IDs as bytes. Do not change the request encoding to a single byte based only on the attribute type. The inspected response builders write the response subcommand as a byte; request and response payloads are not interchangeable.

## Evidence files

- SWF: `Source Flash/src/ddt/manager/GameSocketOut.as`
- SWF command constants: `Source Flash/src/ddt/data/socket/ePackageType.as`, `Source Flash/src/ddt/data/socket/ConsortiaPackageType.as`
- Game.Server client dispatch: `Game.Server/Packets/Client/UserChangeItemPlaceHandler.cs`, `UserUnchainItemHandler.cs`, `UserEquipListHandler.cs`, `ConsortiaHandler.cs`
- Guild subcommand dispatch: `Game.Server/Consortia/ConsortiaLogicProcessor.cs`, `Consortia/Handle/ConsortiaTryin.cs`, `ConsortiaTryinPass.cs`, `ConsortiaTryinDel.cs`
- Inventory semantics: `Game.Server/GameUtils/PlayerEquipInventory.cs`

## Unknown / next trace requirements

- Locate all SWF call sites for `sendMoveGoods`, `sendItemEquip`, and the sender for opcode 47; map the UI gesture to exact arguments and bag type constants.
- Trace the initial inventory/equipment load sequence after login, including the source of item templates, inventory rows, equipped state and XML/packet response serializers.
- Trace all `ConsortiaTryIn`, approve and delete UI call sites, plus the request/list response that populates pending applications. The server's per-command permission checks and Center synchronization need complete review.
- Compare every legacy DB write, event, property recalculation, save timing, error response and packet response before implementing the Node packet handlers.
- Add binary golden fixtures from actual SWF request serialization and response serialization. Unit tests of REST JSON endpoints alone do not validate this contract.

## Status

The facts above are source-inspected, not wire-interoperability verified. No SWF packet migration is accepted by this document. Existing Nuxt REST guild/inventory routes remain prototypes only.


## Additional SWF sender serialization confirmed (source line audit)

The following sender implementations are confirmed in `Source Flash/src/ddt/manager/GameSocketOut.as`:

| Sender | Outer opcode constant | Serialized request body, in order | Source line |
|---|---|---|---:|
| `sendMoveGoods(fromBagType, fromPlace, toBagType, toPlace, count=1, allMove=false)` | `ePackageType.CHANGE_PLACE_GOODS` | `writeByte(fromBagType)`, `writeInt(fromPlace)`, `writeByte(toBagType)`, `writeInt(toPlace)`, `writeInt(count)`, `writeBoolean(allMove)` | 929–939 |
| `sendItemEquip(playerId, byNickname=false)` | `ePackageType.ITEM_EQUIP` | If `byNickname=false`: boolean true, then int playerId. If true: boolean false, then UTF nickname. | 619–631 |
| `sendConsortiaTryIn(guildId)` | `ePackageType.CONSORTIA_CMD` | int `ConsortiaPackageType.CONSORTIA_TRYIN`, then int guildId | 711–717 |
| `sendConsortiaCancelTryIn()` | `ePackageType.CONSORTIA_CMD` | int `CONSORTIA_TRYIN`, then int 0 | 719–725 |
| `sendConsortiaTryinPass(applicantPlayerId)` | `ePackageType.CONSORTIA_CMD` | int `CONSORTIA_TRYIN_PASS`, then int applicantPlayerId | 837–843 |
| `sendConsortiaTryinDelete(applicantPlayerId)` | `ePackageType.CONSORTIA_CMD` | int `CONSORTIA_TRYIN_DEL`, then int applicantPlayerId | 845–851 |

**Compatibility implication:** opcode 49's two bag identifiers are bytes, not 32-bit integers; the two slot indices and count are 32-bit integers; the final flag is a serialized Boolean. The sender's default count is 1 and default all-move flag is false. The equip-view query's Boolean polarity is easy to invert accidentally: true selects player ID; false selects nickname. The guild command's subcommand and argument are both 32-bit integers on the request side.

These are sender-level source facts. UI call sites that determine the actual bag constants/slot values, the initial post-login inventory load request sequence, and the pending-application list query/response remain untraced. Do not treat sender signatures alone as complete feature parity.
