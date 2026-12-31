# DDT-For-JS 重構路線圖

Baseline: `main` at `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.

本文件描述 DDT-For-JS 的目標重構順序。舊系統研究證據仍以 AI-KNOWLEDGE 分支為準；本文件不取代研究文件。

## 核心架構決策

1. **以 Node.js + TypeScript 作為新後端目標**：Nuxt/Nitro 承載 HTTP 與網站 API；長連線遊戲服務使用獨立 Node TCP runtime。舊 C# Target Framework 清單作為遷移相容性證據，不再作為新系統 runtime 選擇題。
2. **再建立前後端串接**：由 Nuxt 前端透過明確、版本化的 API／協定連接後端。先盤點登入、身分驗證、授權、Session/Cookie、玩家資料、遊戲流程與管理功能的契約。
3. **依實際資料需求反推資料模型與 SQL**：以已確認的前後端資料契約、業務規則、讀寫流程及一致性需求推導 schema、欄位、關聯、索引、約束與交易。
4. **以 SQLite 作為統一持久化資料庫**：資料存取集中在後端 repository／資料存取層。舊 SQL Server schema、Stored Procedure 與資料只作為業務語意及相容性證據，不直接照搬成新 schema。
5. **以端到端測試驗證**：涵蓋 API／封包契約、權限、交易一致性、併發、資料遷移、備份還原及原始 SWF/Ruffle 的實際遊戲流程；不得以另造的 Nuxt 遊戲頁面代替 SWF 驗收。

## 移植節奏調整（2026-12-31）

採用新舊系統並行、按垂直功能切片移植。舊 C# 服務的完整 C# 7.3 編譯與 Target Framework 統一不再是 Nuxt/Node 移植的前置條件；保留舊服務作為尚未替換模組的相容提供者。每個切片需獨立盤點 caller、資料契約、授權、交易、副作用與失敗行為，完成 TypeScript 實作及可重現測試後，才可切換該切片流量。舊 C# 編譯驗證繼續作為維護工作，但不阻塞沒有該依賴的新切片。

## 遊戲本體與平台邊界

- 原有 SWF 遊戲本體不重構、不改寫成 Vue／Nuxt 遊戲邏輯。
- 使用 Ruffle 載入及執行既有 SWF。
- Nuxt 負責網站外殼、登入／註冊、遊戲啟動與平台管理功能；不重做 SWF 內的遊戲畫面或操作介面。遊戲內操作仍由原 SWF 發出既有 HTTP/XML 與 socket 封包。後端負責業務邏輯與資料存取。
- Nuxt、後端與 Ruffle／SWF 之間只實作必要的載入設定、API 或遊戲通訊橋接；不得假設舊 Flash client protocol 可直接替換成一般 JSON API。

## 現有基線與待辦

- 已確認現有 C# 專案存在 Target Framework 不一致：`Game.Server`、`Bussiness` 使用 `net472`；`Center.Service`、`Fighting.Service`、`Road.Service` 使用 `net48`。新後端目標已決定採 Node.js + TypeScript；這些差異影響舊服務相容及逐步退役計畫。
- Nuxt 4／Nitro 已有初始 SQLite server-side slice（`game_servers` 與伺服器清單 API）。這只是新系統的初步模型，不代表完整遊戲 schema，也不代表所有 C# 服務已替換。
- 現有 GitHub Pages 流程只發布靜態 Nuxt 產物；Nitro API 與 SQLite 需要另選支援 Node.js 的持續運行主機及持久化本機磁碟。
- SWF／Ruffle 的載入、跨域、瀏覽器相容性、ExternalInterface／JS bridge 與舊伺服器通訊仍需實測。

## 重構階段

### Phase 0 — Node.js + TypeScript 遷移基礎
- 盤點所有服務的 API、封包、狀態、資料讀寫、排程及部署契約；識別 WCF／Windows Service 等舊平台相依要由何種 Node adapter 取代。
- 建立共用 TypeScript protocol/domain packages 與分開部署的 Nitro HTTP、TCP runtime；逐項做舊新輸入輸出相容比對。
- 保留舊 C# host 作為過渡相容端，直到對應模組完成等價驗證再切流量及退役。

### Phase 1 — 前後端契約與串接
- 以原始 SWF 的實際遊戲流程及網站必要頁面盤點 API／協定、DTO、錯誤格式、驗證授權與 Session 行為。
- 先完成一條端到端垂直切片，再擴展至其他功能。
- 瀏覽器不得直接連接 SQLite 或其他資料庫；資料存取只允許經後端。

### Phase 2 — 資料模型與 SQLite
- 建立前後端資料需求矩陣，將每個欄位連回 API、畫面、業務規則及舊系統證據。
- 由需求推導 SQLite migrations；明確標記新設計、已證實舊行為、推論及未知。
- 完成約束、索引、交易、併發、備份還原與資料遷移驗證。

### Phase 3 — 功能遷移與驗收
- 逐項替換舊平台功能，保留必要的 SWF/Ruffle 遊戲執行路徑。
- 以端到端測試及舊系統行為比對確認相容性。

## 舊系統應用面盤點

| Surface | 舊系統證據 | 重構處理 |
|---|---|---|
| Game entry / Flash host | `Tank.Flash/index.aspx` embeds `Loading.swf` in a 1008×608 Flash object | Nuxt 只提供啟動入口；Ruffle 執行原始 SWF，所有遊戲內 UI／操作保留在 SWF。 |
| Game request endpoints | `Tank.Request` contains many `.ashx` handlers and XML response/configuration files | 先盤點實際呼叫端、payload、驗證與 Session 契約，再決定相容層或新 API。 |
| Administration portal | `GameAdmin/Default.aspx` is an ASP.NET Web Forms page using `Site.master` | 依頁面、權限與資料需求逐項遷移至 Nuxt 與後端 API。 |

目前源碼盤點計數：`Tank.Request` 有 135 個 `.ashx.cs`／`.aspx.cs` handler 檔；`GameAdmin` 排除 `Backup/` 後有 7 個 `.aspx.cs` 頁面 code-behind（另有 19 個備份頁面）。這是檔案數，不是已驗證可用 API 的數目；需再按 SWF caller、資料相依與授權逐項分類。

## C# 服務遷移矩陣

「Nuxt 生態」在此指 Nuxt 4/Nitro 作為網站、HTTP API 與 Node.js 執行入口；它不會自動替代舊 TCP 封包協定。服務拆分依目前原始碼可觀察到的責任，遷移完成前保留舊服務作為相容執行端。

| 舊服務／專案 | 已確認的責任與協定 | Nuxt 生態中的目標 | 目前狀態／門檻 |
|---|---|---|---|
| `Tank.Flash` | ASP.NET Flash host，提供 Loading.swf 與登入頁 | Nuxt 頁面 + Ruffle 靜態資產 | 遊戲入口已由 `/game` 與 Ruffle 承接；SWF 保持原樣。 |
| `Tank.Request` | 大量 ASP.NET `.ashx`/`.aspx`；遊戲客戶端依賴舊 HTTP/XML/Session 契約 | Nitro API 分域遷移；過渡期讓未遷移路由繼續由舊服務處理 | 已建立 ServerList／註冊及部分大廳、公會、背包 SQLite/REST 原型；這些 REST API 尚未證明與 SWF 原有 HTTP/XML／socket 契約相容，也不代表遊戲功能已移植。公會／背包 Nuxt 遊戲操作頁已撤除；後續須先追出 SWF caller、原始 payload 與伺服器封包行為，再實作相容端點；已將 opcode 47／49／74／129 的第一輪來源對照整理於 `SWF_CLIENT_PROTOCOL.md`。 |
| `Center.Service` + `Center.Server` | TCP 監聽（預設設定註記 9202）、伺服器註冊／狀態、玩家與世界管理，另有 WCF `CenterService` | Nitro 管理/查詢 API；Node TCP/WCF 相容服務或保留 C# adapter，直到封包與操作契約完整重製 | Node 已有 HMAC peer handshake/heartbeat、server registry、loopback live catalog、玩家 presence `3`–`6`、AAS/config `7`–`8`、聊天／玩家路由／公會部分封包、MacroDrop `178`、World Boss `79`, `81`–`86`、CenterService JSON/SOAP 1.1 adapter、SQLite config persistence 與 login-lapse/system-notice/MacroDrop timers；`/ServerList.ashx` 可選擇讀取 Node catalog 並保留舊 XML 格式。C# connector 預設仍走 RSA，另有未驗證的 HMAC opt-in；SOAP interoperability、SQL-backed server reload、auction/mail/consortia/record timers、guild-boss and other business packets 尚待完成。 |
| `Fighting.Service` + `Fighting.Server` | TCP 監聽（預設設定註記 9208）、對戰房間、遊戲循環及伺服器間封包 | Node TCP runtime + shared protocol/domain modules；管理查詢走 Nitro API | 尚未遷移。依賴 `Game.Logic` 與 C# 封包/房間狀態，不能由一般 HTTP handler 取代。 |
| `Road.Service` + `Game.Server` | 主遊戲 TCP runtime、玩家/房間/地圖/遊戲邏輯；含 Windows Service/Win32 console 控制 | Node TCP runtime + domain modules；Nitro 提供帳號、管理及低頻 HTTP API | 尚未遷移。這是最大範圍；需先取得完整 protocol、狀態生命週期、計時/併發與資料交易契約，分模組替換並做雙端比對。 |
| `GameAdmin` | ASP.NET Web Forms 管理介面，直接使用既有業務與資料層 | Nuxt 管理 UI + Nitro admin API + SQLite repositories | 尚未遷移。需先盤點頁面、角色權限、危險操作及真實資料來源；不得先開放未授權管理 API。 |
| 遊戲 TCP 傳輸 | SWF 使用舊遊戲 socket protocol | Node WebSocket-to-TCP proxy 作瀏覽器傳輸橋接；遊戲服務仍需理解原 TCP protocol | Proxy 已完成；它只轉送 bytes，不替代 Center/Fighting/Road 的協定實作。 |

### 遷移切片順序

1. **完成服務契約 inventory**：逐一記錄 Tank.Request 路由與 SWF 呼叫點、三個伺服器的封包 ID/DTO/握手/狀態轉移、WCF 操作、SQL/交易，以及部署與觀測需求。每項標示已證實、推論或未知。
2. **建立 Node TCP 相容層**：把 framing、編解碼、封包驗證及連線生命週期整理成 TypeScript 模組；`server/protocol/gsPacket.ts` 與 `server/runtime/gameTcpServer.ts` 已提供封包傳輸基礎，各服務 dispatch 仍待遷移。
3. **先遷移核心遊戲邏輯**：從 `Game.Logic` 的可獨立驗證計算開始，接著移動戰鬥、玩家與房間狀態規則；每個模組附 C# 來源方程／輸出 fixture 與邊界案例比對。已新增 Euler／發射解計算、PointHelper、bit-packed Tile 查詢、Map 地形掃描、BombObject 路徑採樣，以及 Physics／PhysicalObj 共用狀態與碰撞查詢；Living、Player 與完整戰鬥流程仍未遷完。
4. **再按服務邊界分區遷移剩餘功能**：依序拆分 Center、Fighting、Road/Game.Server、Tank.Request 與 GameAdmin 的責任與資料所有權，避免跨服務混放。HTTP 契約依 SWF caller 和服務依賴逐批接入 Nitro；TCP 服務保留獨立 Node runtime。每次切換都要有封包／狀態／HTTP 輸出對照、資料一致性策略、回退路徑及負載結果。
5. **最後退出 C# runtime**：只有當路由、協定、排程任務、管理能力、資料寫入與部署/監控全部有已驗證替代品，才移除相應 C# host。不能以 Nuxt build 成功當作 C# 服務已替代的證據。

### 現階段架構選擇

Nuxt/Nitro 負責 HTTP、網站與控制面；長連線遊戲協定由同一 Node.js 生態中的獨立 TCP runtime/adapter 承載。兩者可共用 TypeScript packages，但不能把高頻遊戲 socket、HTTP 管理 API、SQLite transaction 混成單一 Nuxt request handler。舊 C# 遊戲 host 在對應模組完成等價驗證前仍是相容性依據。

### 公會與背包後端原型（尚非 SWF 移植完成）

- `/api/v1/guilds` 與 `/api/v1/inventory` 是目前建立的 authenticated REST／SQLite 後端原型；它們不是 SWF 原有遊戲操作介面，也尚未證明是 SWF 實際呼叫的協定。原 Nuxt 公會與背包操作頁已撤除，避免形成第二套遊戲客戶端。
- 背包原型依 `game_item_templates` 驗證 `CanEquip`、`NeedLevel`、CategoryID 與有效期限，並嘗試將裝備移至舊版 EquipBag 對應位置（`Place 0–30`）、交換被取代裝備及卸下至 `31–126` 空位；`is_used` 與 `is_equipped` 分開保存。這只覆蓋已核對的類別映射，尚未達到完整 parity：`game_item_templates` 目前沒有自動匯入舊 `Db_Produce` 模板資料，部分特殊類別（例如 31、64、70）與戒指手動槽位仍待確認，裝備屬性重算及所有背包類型的移動也尚未完成。
- `LoadUserItems.ashx`、`LoadUserEquip.ashx`、`ConsortiaList.ashx`、`ConsortiaUsersList.ashx` 的舊 XML 行為仍須逐一追蹤 SWF caller、欄位與 Session 條件；目前不能因為存在相似 REST API 就標示相容。第一輪 SWF 封包來源對照見 `SWF_CLIENT_PROTOCOL.md`。
- 道具／角色資料表與路由已建立，但此工作區沒有舊 SQL Server 連線或資料匯出，因此舊帳號道具、公會及角色資料尚未匯入；目前資料模型只屬新系統原型。

## 研究與安全限制

- 原始碼研究基準：`main` commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`。
- 研究結論及其證據以 AI-KNOWLEDGE 為準；此分支只記錄重構決策、實作與待辦。
- 舊設定可能含有憑證、簽章金鑰及服務秘密；不得複製到 Nuxt source、client bundle、範例設定或文件。新服務使用 server-side secret configuration。
- 不將舊 SQL Server schema 或 Stored Procedure 未經需求驗證就轉成 SQLite schema。

## 2026-12-29 P0/P1 execution status

### P0
- SQLite migration integrity test suite added and extended through migration `0004_legacy_account_links`.
- Legacy identity binding now has a namespace-scoped schema with uniqueness and restrictive FK constraints.
- Actual legacy account import remains blocked pending authoritative Db_Membership / Mem_Account exports, password-verification semantics, and per-server player ID mapping. See `LEGACY_ACCOUNT_MIGRATION.md`.
- Do not match or link legacy accounts by username alone. Keep `NUXT_GAME_LAUNCH_ENABLED=false` until verified ownership and account/player mapping are complete.

### P1
- Generic TCP runtime now has an integration test for fragmented/coalesced packets, ordered async dispatch, and malformed-frame rejection.
- Packet compatibility tests now exercise arbitrary TCP split boundaries and encrypted stream fragmentation.
- A new HMAC Center-peer authenticator and listener protocol are implemented with timestamp, server identity, constant-time request and nonce-bound acknowledgement signatures, and replay checks. The C# Game connector has an opt-in HMAC path; byte-level interoperability and the remaining business packets still need verification before any peer cutover.
- Center, Fighting and Road are not fully migrated. Full packet dispatch, room/match state, player lifecycle, persistence, timers, and production cutover remain open. See `GAME_SERVICES_MIGRATION.md`.

The above implementation and test coverage must not be represented as a completed legacy-service migration. Only GitHub Actions results on the latest commit can establish CI status.

### Verification update — 2026-12-29
- GitHub Actions run 52479839337 passed on code commit 33e16c2378343cf2df50e9e707ceb9c32ab073ad: Nuxt typecheck, auth API, WebSocket-to-TCP proxy, compatibility suite, game-feature suite, TCP runtime suite, Center peer-auth suite, SQLite migration suite, static generation, and dist publication.
- The successful run used npm install. npm ci remains unavailable until the committed lockfile is regenerated and synchronized (cac/commander dependency mismatch).
- Passing CI proves the checked-in test/build workflow, not legacy SQL Server import, C# wire compatibility, or full Center/Fighting/Road replacement.

### Further P1 domain coverage — 2026-12-29
- Center server registry now models source startup/registration/ping/disconnect state transitions and load thresholds.
- Fighting room action queue now models source batch snapshot/drain, per-action exception isolation, and 20/5,000/250 ms interval constants.
- Road login registry now models source player-ID map behavior, duplicate-client replacement, account lookup, LoginClient transfer, and stale-client-safe removal.
- Independent Center/Fighting/Road domain suites are wired into CI. Run 52480405773 completed successfully, including these suites. The subsequent Center TCP listener integration has its own CI run; do not infer its result from the earlier run.
- Full service migration remains open: Center packet handlers/persistence/timers, Fighting matchmaking and battle lifecycle, Road TCP login and Game.Logic/player lifecycle are not replaced.



### Center TCP listener slice — 2026-12-30
- Added a Node Center TCP listener that composes the HMAC peer authenticator, Center server registry, and shared game TCP framing runtime.
- New protocol extension: packet 243 HMAC handshake, signed packet 244 acknowledgement, and authenticated packet 12 online-count heartbeat. Legacy RSA packet 0 is intentionally rejected by Node; the C# connector now has optional HMAC mode but has not been compiled or proven interoperable here.
- Added loopback TCP integration coverage for fragmented handshake frames, authenticated heartbeat/state transitions, duplicate peer rejection, tampered signature rejection, unauthenticated heartbeat rejection, and disconnect cleanup.
- CI run 52586117229 failed because the .mjs test used a TypeScript-only type import. The import was removed, but the next run found additional TypeScript annotations in the `.mjs` file. Those have now been removed; run 52586554254 completed successfully, including typecheck, all test suites, static generation, and dist publication. Do not mark the listener slice passed until the rerun completes.
- Center business packet dispatch, WCF replacement, player presence, timers, persistence and production secret provisioning remain outstanding. Fighting/Road listeners and full lifecycle migration also remain outstanding.
