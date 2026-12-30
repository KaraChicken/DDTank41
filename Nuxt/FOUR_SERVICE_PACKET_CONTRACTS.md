# 四大服務封包契約盤點（第一輪）

> 分支：migration/four-service-plan  
> 狀態：靜態來源盤點；尚未完成所有 payload 欄位與跨版本互通驗證。  
> 標記：Confirmed = 直接由 switch / constructor / handler 證實；Inferred = 依呼叫方向推定；Unknown = 尚未完成。

## 1. 重要協定原則

1. GSPacketIn.Code 是 signed 16-bit packet code；TCP frame header 另含 client ID、Parameter1、Parameter2。payload 欄位需逐 handler 記錄，不能只憑 code 推定完整 schema。
2. 同一個 code 可在不同連線方向代表不同語意。以下每張表均標示方向，不得跨連線直接套用。
3. 舊 Center / Fighting peer 登入使用 RSA public-key exchange（packet 0），再以 packet 1 回送加密登入資料。Node Center 新 HMAC peer handshake 使用 243 / 244，是明確的協定擴充，不是舊 RSA 協定的 wire-compatible 替代。
4. Game.Server 的 client packet handlers 是另一個 namespace/連線方向：由 PacketProcessor 動態掃描 assembly 中的 IPacketHandler + PacketHandlerAttribute 並註冊到 512 個元素的 handler array。不能把 Center/Fighting peer opcode 當成遊戲客戶端 opcode。

## 2. Center ↔ Game.Server

### 2.1 Game.Server → Center（Center.Server.ServerClient.OnRecvPacket）

來源：Center.Server/ServerClient.cs:472-618

| Code | 舊 Center handler | 行為摘要 | 狀態 |
|---:|---|---|---|
| 1 | HandleLogin | RSA 解密 server identity，檢查 server ID / state，註冊連線 | Confirmed |
| 2, 7, 8, 9, 16, 17, 18 | 無處理（return） | 明確忽略 | Confirmed |
| 3 | HandleUserLogin | 嘗試登記 player login，回傳 allow/deny | Confirmed |
| 4 | HandleUserOffline | 批次玩家離線，更新 presence 並廣播 | Confirmed |
| 5 | HandleUserOnline | 批次玩家上線，更新 presence 並向其他 peers 廣播 | Confirmed |
| 6 | HandleQuestUserState | 查詢玩家是否有目前 server | Confirmed |
| 10 | HandkeItemStrengthen | 廣播強化封包 | Confirmed |
| 11 | HandleReload | 讀取 reload type/count/result 並記錄 | Confirmed |
| 12 | HandlePing | 更新線上人數與 server state | Confirmed |
| 13 | HandleUpdatePlayerState | 將封包路由到玩家目前所在 server | Confirmed |
| 14 | HandleMarryRoomInfoToPlayer | 將結婚房間資訊路由給玩家目前所在 server | Confirmed |
| 15 | HandleShutdown | 記錄 shutdown 狀態訊息 | Confirmed |
| 19 | HandleChatScene | scene chat；子類型 3 轉 consortia chat | Confirmed |
| 37 | HandleChatPersonal | 廣播個人聊天 | Confirmed |
| 72, 73 | HandleBigBugle | 大喇叭廣播 | Confirmed |
| 81–86 | World Boss handlers | 排名、戰鬥結束、房間關閉、血量、私有資訊 | Confirmed |
| 117 | HandleMailResponse | 依 player ID 路由 mail response | Confirmed |
| 128 | HandleConsortiaResponse | 公會回應廣播 | Confirmed |
| 130 | HandleConsortiaCreate | 公會建立廣播 | Confirmed |
| 156 | HandleConsortiaOffer | 讀取三個整數；未見廣播 | Confirmed |
| 157, 159, 179, 185 | 無處理（return） | 明確忽略 | Confirmed |
| 158 | HandleConsortiaFight | 公會戰廣播 | Confirmed |
| 160 | HandleFriend | 好友封包轉送 | Confirmed |
| 178 | HandleMacroDrop | 更新 MacroDrop registry / 同步狀態 | Confirmed |
| 180–184, 186 | Consortia Boss handlers | 新增、更新排名、延長次數、建立、reload、更新血量 | Confirmed |
| 240 | HandleIPAndPort | 空方法 | Confirmed |

### 2.2 Center → Game.Server（Game.Server.LoginServerConnector.OnRecvPacket）

來源：Game.Server/LoginServerConnector.cs:35-190

| Code | 舊 Game handler | 行為摘要 | 狀態 |
|---:|---|---|---|
| 0 | HandleRSAKey（RSA 模式） | 接收 Center RSA 公鑰 | Confirmed |
| 244 | HandleCenterHandshakeAck | Node HMAC mode 的 JSON acknowledgement | Confirmed |
| 2 | HandleKitoffPlayer | 將玩家踢下線 | Confirmed |
| 3 | HandleAllowUserLogin | 回覆是否允許登入 | Confirmed |
| 4 | HandleUserOffline | Center 通知玩家離線 | Confirmed |
| 5 | HandleUserOnline | Center 通知玩家上線 | Confirmed |
| 7 | HandleASSState | AAS 狀態更新 | Confirmed |
| 8 | HandleConfigState | Center config state 更新 | Confirmed |
| 9 | HandleChargeMoney | 玩家儲值通知 | Confirmed |
| 10 | HandleSystemNotice | 系統公告 | Confirmed |
| 13 | HandleUpdatePlayerMarriedState | 婚姻狀態更新 | Confirmed |
| 14 | HandleMarryRoomInfoToPlayer | 結婚房間資訊 | Confirmed |
| 15 | HandleShutdown | 關機通知 | Confirmed |
| 19 | HandleChatConsortia | 公會聊天 | Confirmed |
| 37 | HandleChatPersonal | 私聊 | Confirmed |
| 38 | HandleSysMess | 系統訊息 | Confirmed |
| 72, 73 | HandleBigBugle | 大喇叭 | Confirmed |
| 117 | HandleMailResponse | 郵件回應 | Confirmed |
| 128 | HandleConsortiaResponse | 公會回應 | Confirmed |
| 130 | HandleConsortiaCreate | 公會建立 | Confirmed |
| 158 | HandleConsortiaFight | 公會戰 | Confirmed |
| 160 | HandleFriend | 好友事件 | Confirmed |
| 177 | HandleRate | rate 更新 | Confirmed |
| 178 | HandleMacroDrop | MacroDrop 更新 | Confirmed |
| 179 | no-op | 明確忽略 | Confirmed |
| 180 | HandleConsortiaBossInfo | 公會 Boss 狀態與排名 | Confirmed |
| 904, 906, 907, 909, 911, 912 | Elite Game handlers | 狀態、排名、開始、回合、玩家同步、reload | Confirmed |
| 79 | WORLD_BOSS_UPDATE_BLOOD | 更新 World Boss 血量 | Confirmed（enum） |
| 80 | WORLD_BOSS_START | World Boss 開始 | Confirmed（enum） |
| 81 | WORLD_BOSS_RANK | World Boss 排名 | Confirmed（enum） |
| 82 | WORLD_BOSS_FIGHTOVER | World Boss 戰鬥結束 | Confirmed（enum） |
| 83 | WORLD_BOSS_ROOMCLOSE | World Boss 房間關閉 | Confirmed（enum） |
| 84 | WORLD_BOSS_UPDATEBLOOD | 另一個血量更新 code；與 79 並存 | Confirmed（enum），語意需釐清 |
| 85 | WORLDBOSS_PRIVATE_INFO | World Boss 私有資訊 | Confirmed（enum） |
| 86 | WORLD_BOSS_VIEW_RANK | World Boss 檢視排名 | Confirmed（enum） |

### 2.3 Game.Server → Center outbound packet constructors

來源：Game.Server/LoginServerConnector.cs:1062, 1146-1417, 1457-1515

已確認發送 code 包括：1（RSA login）、3、4、5、12（heartbeat）、13、14、15、117、128、130、156、158、240、241，以及 243（Node HMAC handshake）。另有 Elite Game 905、908、910 等。完整 payload schema 尚未逐項擷取；尤其 241、Elite Game 和 enum-based World Boss codes 需要回查 enum 與雙端 handler。

### 2.4 舊 RSA 與 Node HMAC 相容性差異

- Confirmed — 舊 Center ServerClient 在連線建立時透過 packet 0 傳 RSA public key；Game LoginServerConnector 在 RSA 模式接收 code 0，之後以 code 1 傳送加密 server ID/name。
- Confirmed — 新 Node centerTcpServer.ts 只接受 code 243 JSON HMAC handshake，並回傳 code 244 JSON acknowledgement；註解明確寫出 legacy RSA packet 0 不被此 listener 接受。
- Confirmed — Game LoginServerConnector 已有 HMAC option，送出 243 並處理 244；但預設仍須依實際設定決定是否啟用。
- Unknown — 真實 C# Game ↔ Node Center 雙端 HMAC interoperability、重連、時鐘偏差、nonce replay、斷線清理完整性。僅有程式碼及單元測試不足以宣告 wire parity。

## 3. Fighting ↔ Game.Server

### 3.1 Game.Server → Fighting（Fighting.Server.ServerClient.OnRecvPacket）

來源：Fighting.Server/ServerClient.cs:45-84

| Code | Fighting handler | 行為摘要 | 狀態 |
|---:|---|---|---|
| 1 | HandleLogin | RSA 解密 peer identity | Confirmed |
| 2 | HanleSendToGame | 封包包裝後送入指定 Game instance | Confirmed |
| 3 | HandleSysNotice | 向遊戲玩家發送系統通知 | Confirmed |
| 19 | HandlePlayerMessage | 玩家聊天，支援 team / all | Confirmed |
| 36 | HandlePlayerUsingProp | 指定遊戲內玩家使用道具 | Confirmed |
| 64 | HandleGameRoomCreate | 建立戰鬥 room / player proxy / game instance | Confirmed |
| 65 | HandleGameRoomCancel | 取消 room | Confirmed |
| 77 | HandleConsortiaAlly | 更新公會戰盟友／財富倍率 | Confirmed |
| 83 | HandlePlayerExit | 玩家離開戰鬥，移除 game 與 proxy room 中的玩家 | Confirmed |

### 3.2 Fighting → Game.Server（Game.Server.Battle.FightServerConnector.OnRecvPacket）

來源：Game.Server/Battle/FightServerConnector.cs:34-155

| Code | Game handler | 行為摘要 | 狀態 |
|---:|---|---|---|
| 0 | HandleRSAKey | 接收 Fighting RSA key | Confirmed |
| 19 | HandlePlayerChatSend | 戰鬥聊天回傳至玩家 | Confirmed |
| 32 | HandleSendToPlayer | 將封包送給指定玩家 | Confirmed |
| 33 | HandleUpdatePlayerGameId | 更新玩家目前 Game ID | Confirmed |
| 34 | HandleDisconnectPlayer | 斷開指定玩家 | Confirmed |
| 35 | HandlePlayerOnGameOver | 戰鬥結束處理 | Confirmed |
| 36 | HandlePlayerOnUsingItem | 玩家使用道具回報 | Confirmed |
| 38–45 | Player economy / guild handlers | 增減 gold、GP、consortia fight、money | Confirmed |
| 48–52 | Player inventory / offer / riches handlers | 模板物品、GP、offer、搶奪財富等 | Confirmed |
| 65 | HandleRoomRemove | 移除 room | Confirmed |
| 66 | HandleStartGame | 開始遊戲 | Confirmed |
| 67 | HandleSendToRoom | 封包轉送到指定 room | Confirmed |
| 68 | HandleStopGame | 停止遊戲 | Confirmed |
| 73–77 | Player resource / guild handlers | healstone、money、gift token、medal、盟友查詢 | Confirmed |
| 84–86 | League / prestige / rest count | 增加聯盟貨幣、聲望、更新剩餘次數 | Confirmed |
| 88 | HandleFightNPC | NPC 戰鬥請求 | Confirmed |
| 89 | HandlePlayerAddActiveMoney | 增加活動貨幣 | Confirmed |

### 3.2.1 Fighting packet enum 與接收 switch 差異

來源：Game.Logic/Protocol/eFightPackageType.cs；Fighting.Server/ServerClient.cs:45-84

enum 還定義了多個目前 ServerClient.OnRecvPacket switch 未處理的 code，例如：
- 4 KIT_OFF_PLAYER
- 5 LOG_FIGHT
- 37 PLAYER_ADD_ITEM
- 46 PLAYER_ADD_TEMPLATE
- 53 PLAYER_CLEAR_BAG
- 70 REMOVE_PLAYER
- 71 SEND_TO_GAME_ALL_PLAYER
- 72 CHANGE_GAME_TYPE
- 87 FOOTBALL_TAKE_OUT

**Confirmed** — 這些值存在 enum，但不在目前讀取到的 ServerClient switch case 中，會落入 default 記錄未知封包。  
**Unknown** — 它們是否為舊版本殘留、由其他方向發送、或有其他 handler/部署分支處理；不可直接判斷為 dead code。

### 3.3 Fighting outbound packet constructors

來源：Fighting.Server/ServerClient.cs:407-753

已確認 Fighting 向 Game 發送 code：0（RSA key）、32（玩家封包轉送）、33（更新 game id）、34（玩家斷線）、35（遊戲結束）、36（使用道具）、38/39/40/41/42/43/44/45/48/49/50/51/52（玩家狀態、道具、貨幣、GP、offer、公會戰等）、65/66/67/68（room/game lifecycle）、73/74/75/77/86/88/89（其他遊戲操作）。另有 204/205/206、301 等，需要從 eFightPackageType 和對端 handler 確認其精確語意。

### 3.4 尚未證實的 Fighting 業務邊界

- Confirmed — Fighting Server 管理 ProxyRoom、BattleGame、PVPGame，並處理上述 peer packet。
- Unknown — 戰鬥結果最終獎勵／SQL 寫入由哪一端擁有、是否有重試／重複結算保護，以及戰鬥中途斷線的完整恢復策略。
- Unknown — 204/205/206、301 及 enum-based packet 的完整雙向 schema。
- Inferred — Fighting 是戰鬥執行／房間代理服務；Game.Server 仍保有玩家主連線與玩家資產狀態。此責任分工需要從完整呼叫鏈和結算程式碼驗證。

## 4. Game.Server 對 SWF 客戶端的封包分派

來源：Game.Server/Packets/Packets/PacketProcessor.cs:20-145、Game.Server/Packets/Client/PacketHandlerAttribute.cs

- Confirmed — packet code 小於 512 才會查找 handler array；沒有 handler 時直接 return；超出 array bounds 時記錄錯誤。
- Confirmed — ScriptLoadedEvent 觸發時清空 handler array，掃描 GameServer assembly 中實作 IPacketHandler 且標註 PacketHandlerAttribute 的類別，透過 Activator 建立 handler。
- Confirmed — attribute 同時攜帶 code 與 description；目前註冊程式只取每個類別第一個 attribute。
- Unknown — 完整有效 handler 數、code 衝突、重複 attribute、未註冊 code、所有 handler payload schema；需掃描所有 handler source files 並輸出 machine-readable catalog。
- 風險 — code < 0 的 packet 會進入 array bounds 分支（現有判斷只有 code < m_packetHandlers.Length，未明確判斷 code >= 0）；這是舊程式行為觀察，本輪不擅自修正。

### 4.1 PacketHandlerAttribute 重複 code（Confirmed 靜態來源）

自動盤點找到三組 SWF client handler 使用相同 code：

| Code | Handler A | Handler B | 來源觀察 |
|---:|---|---|---|
| 119 | `GetLinkGoodsHandler` | `ItemCompareHandler` | 兩者描述皆為「物品比較」，但讀取 payload 的方式不同；前者先讀 mode、string、itemID，後者要求第一個 int 等於 2 再讀 itemID。 |
| 213 | `MarryInfoUpdateHandler` | `UseLogHandler` | 前者讀 boolean + string 並更新婚姻資料；後者只讀一個 int。描述文字也不同。 |
| 218 | `PlayerGiftHandler` | `UserGetGiftHandler` | 前者只讀一個 int；後者依 user ID 查詢禮物資料並回傳。兩者目前 attribute 描述文字相同，但行為不同。 |

**Confirmed** — `PacketProcessor.SearchPacketHandlers` 取得 assembly types 後，對每個符合條件的 class 取第一個 `PacketHandlerAttribute`，並呼叫 `RegisterPacketHandler(code, handler)`；後者直接執行 `m_packetHandlers[packetCode] = handler`。因此同一 code 被多個 class 註冊時，後註冊者會覆蓋先註冊者。

**Unknown** — 實際 runtime 中每組 collision 最後由哪個 class 勝出，仍須以目標 runtime 的 assembly type enumeration / 實際註冊 trace 確認。不能只憑靜態掃描宣稱特定 handler 一定不可達。

**風險判定：高優先級待確認，不在本輪修改。** 這些 handler payload 契約差異明顯，可能造成相同 client opcode 的請求被錯誤 handler 解讀。下一步應查 SWF 發送端 code 119 / 213 / 218 的呼叫點、封包 mode、不同遊戲版本條件，以及目標 GameServer assembly 的註冊順序；確認前不得刪除或合併任一 handler。

## 5. Node/TypeScript 對照現況

| 範圍 | Node 現況 | 差距 |
|---|---|---|
| TCP frame / stream codec | server/protocol/gsPacket.ts | 需逐 byte 對照 C# GSPacketIn，尤其 encrypted stream 和 checksum |
| TCP lifecycle | server/runtime/gameTcpServer.ts | 共用 socket lifecycle，沒有 service-specific packet contract |
| Center peer | services/centerTcpServer.ts | 支援 HMAC 243/244、heartbeat 12、部分 presence/world boss/macro drop/forwarding；不接受舊 RSA 0 |
| Center auth | services/centerPeerAuth.ts | HMAC、timestamp、nonce、constant-time signature compare；雙端整合仍待驗證 |
| Fighting | services/fightingRoomActionQueue.ts | 只有 queue primitive；沒有完整 TCP peer listener / packet handlers / battle session parity |
| Road | services/roadLoginSessionRegistry.ts | 只有 source-derived session map primitive；Road 仍未證實為獨立 runtime |
| Game | domain/gameObjects.ts、gamePhysics.ts、gameTerrain.ts 等 | 部分 domain helpers；尚非完整 Player/Room/Living/turn/client packet runtime |

## 6. 下一步具體工作

### P0 — 產生完整 machine-readable contract catalog
- [ ] 從 Center.Server.ServerClient switch 與 Game.Server.LoginServerConnector switch 擷取完整雙向表，包含方向、code、handler、source line。
- [ ] 從 Fighting.Server.ServerClient 與 Game.Server.FightServerConnector 擷取完整雙向表。
- [ ] 解析 eFightPackageType、eChatServerPacket、其他 packet enums 的數值。
- [ ] 掃描所有 PacketHandlerAttribute，輸出 SWF client code / handler / description catalog，檢查重複 code。
- [ ] 對每個 packet handler 追查 payload read/write 順序與對端構造端。

### P1 — Golden packet fixtures
- [ ] 先選 Center peer login / heartbeat / user online-offline。
- [ ] 再選 Fighting room create / cancel / game start / stop / result。
- [ ] 對每個 fixture 同時記錄 raw frame、header fields、payload schema、C# source、Node expected decode/encode。
- [ ] 真實 C# ↔ Node socket test 通過後才可將該契約標記 Verified。

## 7. 驗證狀態

- Implemented：本輪新增封包契約盤點文件。
- Tested：未新增或執行 runtime tests。
- Verified：靜態 switch / handler mapping 已核對；尚未做 wire-level interoperability。
- Parity accepted：無。

### 4.2 SWF 發送端交叉追查（第二輪，Confirmed）

已在 `Source Flash/src/ddt/data/socket/ePackageType.as` 與 `Source Flash/src/ddt/manager/GameSocketOut.as` 找到對應常數及封包建構方法。這使 213 的初步判讀需要修正：

| Code | SWF 發送端證據 | Server handler 對照 | 判讀 |
|---:|---|---|---|
| 119 | `LINKREQUEST_GOODS = 119`；`GameSocketOut.sendGetLinkGoodsInfo(int, String)` 寫入 `int + UTF string`。 | `GetLinkGoodsHandler` 讀 `int + string + int`；`ItemCompareHandler` 讀第一個 int，若非 2 即返回，否則再讀 int。 | **Confirmed**：兩個 handler 都與已找到的 SWF sender payload 不完全吻合；目前仍未找到該 sender 的全部呼叫點或其他 code 119 發送來源。不可自行補猜欄位。 |
| 213 | `USE_LOG = 213`；`GameSocketOut.sendUseLog(int)` 寫入一個 int。另有 `FEEDBACK_REPLY = 213` 常數別名，但 `SocketManager.__socketData` 將其作為 server → SWF 回應封包接收，與 SWF → server 的 `USE_LOG` 是相反方向。 | `UseLogHandler` 讀一個 int；`MarryInfoUpdateHandler` 卻讀 boolean + string。 | **Confirmed**：已找到的 SWF `USE_LOG` sender 與 `UseLogHandler` payload 對應。此前將 `MarryInfoUpdateHandler` 當作 213 的婚姻更新 sender 對應是不正確的。婚姻更新實際使用 `MARRYINFO_UPDATE = 237`，`sendModifyInfo(bool, String)` 寫 boolean + UTF string。故 213 的重複註冊不能解讀成「兩個有效 client sender 都使用 213」；更可能是 server handler opcode 標註／版本殘留問題，但根因仍待確認。 |
| 218 | `USER_GET_GIFTS = 218`；`GameSocketOut.sendPlayerGift(int)` 寫入一個 int。 | `UserGetGiftHandler` 讀 user ID、查詢收取禮物並回傳；`PlayerGiftHandler` 只讀一個 int。 | **Confirmed**：已找到的 SWF sender payload 與兩個 handler 的初始讀取都相容；兩者業務語意不同，需由實際註冊 winner 決定請求是否執行禮物查詢。 |

**重要修正：** `MarryInfoUpdateHandler` attribute code 213 與 SWF `MARRYINFO_UPDATE` code 237 不一致。不能因 handler 名稱和 payload 形狀相似，就把它歸類成 213 的有效婚姻更新入口。此 handler 可能是舊版殘留、opcode 標錯或其他版本兼容碼；目前列為 **Unknown**，不修改。

**仍待確認：**
- code 119 的 SWF sender 全部呼叫點及其實際參數語意；目前已找到的方法只提供 int + UTF string，而兩個 server handler 都要求不同的額外讀取形狀。
- code 218 的兩個 handler 在目標 runtime 的實際註冊順序與最終 winner。
- code 213 的 `FEEDBACK_REPLY` 是已確認的 server → SWF 接收分支，不是另一個 SWF → server sender；`MarryInfoUpdateHandler` 的來源版本／註冊意圖仍待確認。
- 需比對同一版本的 SWF、Game.Server assembly 與部署設定；跨版本原始碼不能直接推定為同一線上協定。


### 4.3 封包方向補充（Confirmed）

`SocketManager.__socketData` 的 receive switch 在 code 119、213、218 都有對應的 server → SWF response dispatch：
- 119：`LINKREQUEST_GOODS` → `LINKGOODSINFO_GET` event
- 213：`FEEDBACK_REPLY` → `FEEDBACK_REPLY` event
- 218：`USER_GET_GIFTS` → `USER_GET_GIFTS` event

因此同一 opcode 在 SWF → server request 與 server → SWF response 兩個方向重用是協定允許的，不可把方向相反的常數別名當成同方向 handler collision。213 的 `FEEDBACK_REPLY` 是 server → SWF；`USE_LOG` 是 SWF → server。真正待查的是 Game.Server 內兩個 **client-inbound** `PacketHandler(213)` 的註冊衝突，其中 `UseLogHandler` 與已找到的 SWF sender 相符，`MarryInfoUpdateHandler` 的 code 213 仍缺乏對應 sender 證據。
