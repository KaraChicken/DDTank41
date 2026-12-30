# DDT-For-JS 四大服務並行移植計畫

> 狀態：計畫基線 v1.0  
> 基準分支：`DDT-For-JS`  
> 目標架構：Nuxt/Nitro HTTP API + 獨立 Node.js TCP Runtime + TypeScript + SQLite  
> 原則：四條服務線並行盤點與移植；共用協定、資料契約及執行基礎先統一，避免四邊各自發明相同機制。

## 1. 目標與範圍

本計畫將四個主要服務領域拆成可獨立推進、可整合驗收的工作線：

1. **Center**：中心服務、伺服器註冊與目錄、跨服訊息、玩家狀態協調、排程及 Center 對外服務。
2. **Fighting**：戰鬥服務、戰鬥房間生命週期、戰鬥配對／佇列、戰鬥結果及結算。
3. **Road**：Road.Service 的玩家／大廳／登入路由、遊戲伺服器選擇、跨服務請求與玩家連線流程。
4. **Game**：Game.Server、Game.Logic 與遊戲世界核心，包括角色、房間、Living、戰鬥規則、道具效果、地圖與物理互動。

Nuxt/Nitro 負責 HTTP API 與網站 BFF；長連線及遊戲服務由獨立 Node TCP Runtime 負責。SQLite 是新系統統一持久化目標，但不得將舊 SQL Server schema 未經需求驗證直接複製成新 schema。

SWF 遊戲客戶端不重寫，保留原始 SWF 並透過 Ruffle 執行。四條服務線需以舊 C# 行為為相容性依據，逐項驗證後才可退役舊服務。

## 2. 目前基線

以下是啟動計畫時已知的狀態，並非完成率：

| 工作線 | 已知進展 | 主要未完成事項 |
|---|---|---|
| Center | Node TCP、HMAC peer handshake、server registry、部分玩家狀態與業務封包、部分 World Event／MacroDrop、部分 SQLite 設定 | C#／Node 真實互通、完整封包覆蓋、SOAP/WCF 相容、SQL-backed reload、排程與持久化完整性 |
| Fighting | 已有部分 queue／session 類型基礎與測試 | Fighting.Service 主流程、房間與戰鬥狀態、戰鬥結果及結算、舊端行為等價 |
| Road | 已有部分 session／proxy 基礎 | Road.Service 主要請求流程、登入與大廳路由、跨服務呼叫、斷線與重連 |
| Game | 已有 Game.Logic 部分數學／地圖／物理基礎及測試 | Game.Server 主流程、Living／Player／Room、完整戰鬥規則與封包互通 |

狀態標籤必須分開使用：
- **Confirmed**：由舊程式、測試或可重現執行結果證實。
- **Inferred**：由呼叫關係或程式行為推導，尚未完成直接驗證。
- **Unknown**：現有證據不足。
- **Implemented**：新系統已有程式碼。
- **Tested**：有自動化測試覆蓋。
- **Verified**：已按指定驗收條件完成，並保留可重現證據。
- **Parity accepted**：新舊行為差異已逐項解釋並獲接受；只有此狀態可作為舊功能退役依據。

不得將 Implemented、Tested 或 CI 通過直接等同於 Verified 或 Parity accepted。

## 2.1 自動化來源盤點

已加入 `Nuxt/scripts/inventory-legacy-packets.mjs`，用於建立可重複的 C# 封包靜態來源目錄，擷取 peer dispatch case、`GSPacketIn` 數字建構式、Game.Server `PacketHandlerAttribute` 註冊及明確指定的封包 enum 值。測試由 `Nuxt/scripts/test-legacy-packet-inventory.mjs` 驗證，CI workflow 為 `.github/workflows/four-service-validation.yml`。

此工具是 regex-based inventory，不是完整 C# parser；輸出只供定位及交叉比對，不能單獨作為 handler 缺失、payload schema、wire compatibility 或 parity accepted 的證據。所有結果仍須回到 C# 呼叫端、收包端及實際測試確認。


## 3. 並行工作模型

四條工作線同時進行，但不得各自實作不同版本的共用底層。

### 共用平台工作線（所有服務的前置依賴）

- TypeScript／Node 版本、模組格式、錯誤模型、設定載入與 logging 統一。
- TCP framing、封包 header、checksum、欄位型別、字串編碼、壓縮／加密規則統一。
- Peer identity、認證、時間窗口、Nonce、防重放、連線狀態機統一。
- Service-to-service contract：請求／回應 schema、事件名稱、錯誤碼、版本與相容策略。
- SQLite repository、migration、transaction、busy timeout、WAL、資料庫備份及恢復策略統一。
- 可觀測性：結構化日誌、connection/session correlation ID、metrics、health/readiness。
- 測試工具：Golden Packet Fixtures、舊 C# 對照測試、Node integration harness。

共用層應由單一 owner 維護。四條服務線只能提出需求與使用介面，不可各自複製 codec、auth、DB connection 或 retry implementation。

### 四條服務線的平行責任

| 工作線 | 第一責任範圍 | 與其他服務的主要契約 |
|---|---|---|
| Center | 伺服器身分、目錄、peer registry、全域玩家狀態、跨服事件 | Road/Game/Fighting 的註冊、心跳、玩家狀態、路由及控制訊息 |
| Fighting | 戰鬥工作分派、戰鬥房間、戰鬥執行與結算 | Game 的戰鬥輸入／結果；Center 的伺服器狀態；Road 的玩家請求 |
| Road | 玩家登入後的服務路由、大廳流程、服務選擇及跨服務協調 | Center 的 server catalog；Game 的玩家／房間入口；Fighting 的戰鬥建立 |
| Game | 遊戲世界、玩家、房間、Living、遊戲規則、道具及物理 | Road 的玩家／房間入口；Fighting 的戰鬥執行；Center 的玩家與伺服器狀態 |

## 4. 統一移植階段與驗收閘門

四條工作線依相同階段推進，可在不同服務間同時處於不同階段。

### Phase 0 — 舊系統盤點與證據建立

每個服務都必須建立：
- 專案／程序集／入口點／執行緒／Timer／Socket 清單。
- 類別、方法、封包 opcode、handler、資料表／Stored Procedure 呼叫清單。
- 外部呼叫者與被呼叫者關係圖。
- 設定檔、環境變數、憑證、檔案與部署依賴。
- 啟動、正常執行、錯誤、斷線、重連、關閉及重啟生命週期。
- Confirmed / Inferred / Unknown 標註與原始碼位置。

**Gate 0：** 每個服務的入口、主要責任、依賴與未知項目可追溯；不可只依檔案數量估算完成度。

### Phase 1 — 契約與特徵測試

- 先記錄舊 C# 封包的真實 bytes、欄位順序、端序、checksum、字串編碼及空值語意。
- 對舊 C# 可執行部分建立 characterization tests；不可執行時，使用已確認的來源碼行為與人工 fixture，並標示證據等級。
- 定義跨服務 API／TCP message／事件 schema 與版本策略。
- 將舊 SQL 呼叫映射到業務用途，而不是直接複製舊資料表。

**Gate 1：** 每個核心流程都有輸入、輸出、副作用、錯誤及狀態轉換契約；未知項目明確列出。

### Phase 2 — Node/TypeScript 垂直切片

每個服務選一條端到端最小業務流程，完成：
- transport / handler；
- domain service；
- repository；
- SQLite migration（若該流程需要持久化）；
- 單元、整合及協定測試；
- 日誌、錯誤處理、健康檢查；
- 與舊 C# 對照的結果。

四條線可以並行開發，但每個垂直切片必須端到端完成，不接受只建立空類別、接口或 stub 就標示移植完成。

**Gate 2：** 該流程在 Node 環境可獨立運作，測試可重現，沒有未解釋的行為差異。

### Phase 3 — 跨服務整合與故障驗證

- 使用整合環境同時啟動 Center、Road、Game、Fighting。
- 驗證連線建立、認證、註冊、心跳、玩家登入、服務路由、建立房間、開始戰鬥、結算及玩家離線。
- 驗證重複訊息、亂序、超時、斷線、重連、程序重啟、重複登入及部分服務不可用。
- 驗證交易邊界、重複請求冪等性、資料一致性及補償流程。

**Gate 3：** 跨服務關鍵流程通過整合測試與故障測試；失敗時可定位到服務與 correlation ID。

### Phase 4 — 新舊並行、差異分析與切換

- 先以 shadow／record-and-compare 模式比較可安全重播的輸入與輸出。
- 對有副作用的操作使用隔離資料或測試環境，禁止對正式資料雙寫造成重複扣款、重複發獎或重複結算。
- 每個差異必須分類為舊行為、Node bug、刻意改善或未知。
- 建立回退方案、資料備份與切換檢查表。

**Gate 4：** 核心流程達到明確 parity acceptance；有回退方式與資料恢復演練，才允許逐項切換。

## 5. 四服務具體工作包

### A. Center

1. 完成 C# ServerClient／LoginServerConnector 與 Node centerTcpServer 的逐 opcode 對照。
2. 驗證 RSA legacy 與 HMAC peer handshake 的模式選擇、握手 ACK、簽章、Nonce、時鐘偏差、重連與斷線。
3. 完成 server registry、server state、online count、player online/offline 的狀態機對照。
4. 盤點並遷移所有 Center 收發封包；每個 opcode 註明方向、欄位、呼叫端、handler、副作用與測試。
5. 完成 World Boss、MacroDrop、Guild/Consortia、Mail/Auction 等未完成業務與 timers。
6. 完成 WCF／SOAP 1.1 與舊 .NET BasicHttp 的互通測試。
7. 決定 server catalog 與 Center runtime config 的資料來源、reload、快取及重啟恢復規則。

首個垂直切片：Game Server peer 認證 → 註冊 → 心跳 → 在線人數更新 → 斷線清理 → 自動重連。

### B. Fighting

1. 從 Fighting.Service 入口開始，盤點 socket、packet handlers、房間管理、戰鬥執行緒、Timer 與結算呼叫。
2. 盤點戰鬥配對／佇列、玩家進出、房間建立／關閉及戰鬥狀態轉換。
3. 將戰鬥輸入、隨機數、回合順序、傷害計算、勝負判定及結果封包定義成可測契約。
4. 盤點戰鬥結果寫入、獎勵、任務、統計及斷線重連副作用。
5. 移植 Fighting runtime 與 queue，確保每場戰鬥有唯一 ID、明確 owner、取消及逾時規則。
6. 建立相同輸入下的 C#／TypeScript 結果比較測試；涉及隨機性的流程需固定 seed 或記錄隨機輸入。
7. 完成戰鬥程序崩潰、重複結算、玩家中途離線及重複結果訊息測試。

首個垂直切片：建立戰鬥請求 → queue 分派 → 建立戰鬥 session → 接收結束結果 → 冪等結算。

### C. Road

1. 從 Road.Service 入口盤點玩家連線、封包 handler、Center／Game／Fighting connector 與路由。
2. 盤點登入、伺服器列表、角色選擇、進入大廳、建立／加入房間及跨服轉送。
3. 定義玩家 session owner、session token、重複登入政策、逾時與斷線清理。
4. 盤點 Road 與舊 Center、Game Server、Fighting Server 間的所有封包和 RPC。
5. 移植 server selection、player routing、session lifecycle 與必要的 request proxy。
6. 驗證玩家從登入到進入遊戲的端到端狀態一致性，避免同一玩家同時被兩個 Road session 擁有。
7. 驗證 Road 重啟、Center 不可用、目標 Game Server 不可用及玩家重新連線。

首個垂直切片：玩家登入 → 取得伺服器目錄 → 選擇伺服器 → 建立 session → 路由至 Game → 正常登出／斷線清理。

### D. Game（Game.Server + Game.Logic）

1. 盤點 Game.Server 的 client connector、LoginServerConnector、WorldMgr、RoomMgr、Player、Living 與 Timer。
2. 盤點 Game.Logic 的傷害、回合、技能、道具、地圖、碰撞、拋射物、地形及隨機邏輯。
3. 建立 SWF 客戶端與伺服器封包的雙向契約，保留原始 SWF/Ruffle，不改寫客戶端遊戲本體。
4. 將遊戲核心規則拆為 deterministic domain logic，盡量讓計算可由固定輸入重現。
5. 移植玩家、房間、Living、回合與遊戲狀態生命週期。
6. 將需要跨程序保存的玩家資料、背包、裝備、任務及結算資料透過 repository 寫入 SQLite；即時戰鬥狀態需明確定義記憶體 owner 與恢復策略。
7. 建立地圖／物理／技能／道具／傷害／勝負的 golden tests，並以舊 C# 輸出比對。
8. 驗證大量玩家、房間隔離、斷線重連、伺服器關閉及戰鬥中斷。

首個垂直切片：Road 導入玩家 → Game 建立 session → 建立房間 → 加入玩家 → 執行一個可重現回合 → 回傳結果與狀態。

## 6. 優先順序與並行節奏

四條線同時啟動，但依賴順序如下：

- **共用平台 P0**：封包 codec、錯誤模型、服務身分、設定、測試 fixture、SQLite repository 基礎。
- **Center P0**：peer handshake／registry／heartbeat，作為服務互通的控制平面樣板。
- **Road P0**：session／server selection／Game routing，作為玩家請求進入服務的入口樣板。
- **Game P0**：player／room／turn 的最小可玩垂直切片。
- **Fighting P0**：queue／battle session／result 的最小結算切片。

並行規則：
1. 四條服務線同時做 Phase 0、Phase 1，不必等待 Center 全部完成才開始盤點其他服務。
2. 共用 codec／auth／DB 基礎由共用工作線維護；其他工作線可先以明確 interface 和 fixture 開發，不可複製底層。
3. Center 與 Road 的控制面契約先穩定；Game 與 Fighting 可同時開發 domain logic，但跨服務串接需使用版本化 contract。
4. 每週整合一次；任何共用 contract 變更必須同步更新四條線的測試 fixture。
5. 不允許四個服務同時各自改動同一份共用 runtime 檔案；以小型 PR 和明確 ownership 降低衝突。

## 7. 全域完成定義（Definition of Done）

單一功能只有符合下列條件才可標記為 Verified：

- [ ] 找到舊 C# 實際入口與呼叫鏈，並記錄檔案／類別／方法。
- [ ] 記錄輸入、輸出、封包欄位、狀態變化與資料副作用。
- [ ] 新 TypeScript 實作不只是 stub，且有明確錯誤處理。
- [ ] 單元測試涵蓋正常、邊界、錯誤及重複請求。
- [ ] 整合測試涵蓋跨服務互動與連線生命週期。
- [ ] 有 C#／Node Golden Fixture 或其他可追溯的等價證據。
- [ ] SQLite migration／transaction／restart 行為已驗證（若功能涉及持久化）。
- [ ] before／after 行為差異已審查，沒有未解釋的功能增刪。
- [ ] 日誌、監控、逾時、取消、資源釋放及重啟行為已檢查。
- [ ] 部署與回退步驟已文件化。

整個四服務系統只有在核心端到端流程通過、所有重大差異有處置結果、備份及回退演練完成後，才可宣告整體遷移完成。

## 8. 部署與環境界線

GitHub Pages 的 `dist` 只負責靜態前端，不能承載 Nitro API、SQLite 或 TCP Runtime。正式環境需提供 Node.js host、持久化磁碟、受控網路入口、secret 管理、備份與監控。

建議部署單位：
- Web/Nitro：HTTP API、登入與網站 BFF。
- Center Runtime：Center TCP listener 與跨服務控制面。
- Road Runtime：玩家 session 與路由。
- Game Runtime：遊戲伺服器與世界狀態。
- Fighting Runtime：戰鬥佇列與戰鬥執行。

可先同機部署多個程序，但必須保留獨立生命週期、設定、health check 與重啟策略；不得把 TCP Runtime 假設成靜態網站功能。

## 9. 研究與進度文件同步規則

- `AI-KNOWLEDGE` 保留舊系統研究證據、schema／封包／呼叫鏈分析及 Confirmed／Inferred／Unknown 結論。
- `DDT-For-JS` 保留新系統移植計畫、實作、測試、差異分析與開發日誌。
- 新發現先回寫 `AI-KNOWLEDGE` 的研究證據，再同步更新本計畫及 `DEVELOPMENT_LOG.md`。
- `map` 分支只保留研究進度視覺化網站資產，不另行維護研究結論。

## 10. 近期執行清單

### 共用平台
- [ ] 建立舊 C# ↔ Node packet fixture 格式與測試工具。
- [ ] 建立跨服務 contract registry（含版本、方向、欄位與錯誤碼）。
- [ ] 建立整合測試啟動器，可啟動四個 Node Runtime 並執行 smoke tests。
- [ ] 統一 correlation ID、structured logging、health/readiness 與 shutdown hooks。

### Center
- [ ] 完成所有 Center 收發 opcode inventory。
- [ ] 完成 C#／Node HMAC handshake 互通測試。
- [ ] 完成 player/server lifecycle parity tests。
- [ ] 建立 SOAP 1.1／BasicHttp interoperability tests。

### Fighting
- [ ] 完成 Fighting.Service 類別、handler、Timer、資料庫呼叫盤點。
- [ ] 建立戰鬥狀態機與結算契約。
- [ ] 完成 queue → battle session → idempotent result 的最小切片。

### Road
- [ ] 完成 Road.Service 入口、封包、connector 與 session inventory。
- [ ] 建立登入／伺服器選擇／路由狀態機。
- [ ] 完成 player session ownership 與 reconnect tests。

### Game
- [ ] 完成 Game.Server 核心類別與封包盤點。
- [ ] 完成 Living／Player／Room／turn lifecycle map。
- [ ] 建立 deterministic battle fixture 與 SWF-facing packet tests。
- [ ] 完成 create room → join → one turn → result 的最小切片。

---

本文件是執行計畫，不代表上述未完成項目已經實作。每次進度更新必須附上 commit、測試結果或可定位的程式碼證據。


## 11. 第一輪盤點結果與服務邊界修正

第一輪原始碼盤點已記錄於 [FOUR_SERVICE_INVENTORY.md](./FOUR_SERVICE_INVENTORY.md)。在開始四個 runtime 的實作前，必須先處理其中的關鍵發現：

- `Road.Service` 的 Windows Service host 直接建立並啟動 `Game.Server.GameServer`，且專案直接引用 `Game.Server` 與 `Game.Logic`。
- 因此目前不能假設 Road 與 Game 是兩個完全獨立的舊 runtime。暫時將 Road 拆為 host/deployment compatibility layer 盤點，將 Game.Server + Game.Logic 視為遊戲 runtime/domain；只有找到獨立 Road 業務協定及呼叫鏈後，才建立獨立 Road runtime。
- Center 已確認使用 RSA server login、server registry、online state、player presence 與多組 timers。
- Fighting 已確認有獨立 TCP server、ProxyRoomMgr action queue / room matching loop，以及 GameMgr battle update loop。
- 以上均為靜態原始碼事實；尚未代表新舊雙端互通或 parity acceptance。

在 Road/Game 責任邊界釐清前，不得平行建立兩套重複的 player session、client TCP listener 或 GameServer lifecycle。


## 12. 第二輪封包契約盤點

封包方向與已知 code / handler 對照已記錄於 [FOUR_SERVICE_PACKET_CONTRACTS.md](./FOUR_SERVICE_PACKET_CONTRACTS.md)。本輪已核對：
- Center.Server 收到的 Game.Server peer packets，以及 Game.Server.LoginServerConnector 收到的 Center packets。
- Fighting.Server 收到的 Game.Server peer packets，以及 Game.Server.FightServerConnector 收到的 Fighting packets。
- Game.Server 對 SWF client 的 PacketHandlerAttribute 動態註冊機制。
- Center / Fighting packet enums 的已知數值與 enum/switch gaps。

下一個工程閘門是 payload schema 與 golden fixtures。不能只因 code/handler 對得上就標記相容；每個 fixture 必須包含 raw frame、header、payload 欄位讀寫順序、兩端來源碼與 Node decode/encode 結果。
