# DDT-For-JS 重構路線圖

Baseline: `main` at `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`.

本文件描述 DDT-For-JS 的目標重構順序。舊系統研究證據仍以 AI-KNOWLEDGE 分支為準；本文件不取代研究文件。

## 核心架構決策

1. **先統一後端版本與執行基準**：盤點所有後端服務、共用專案、Target Framework、執行環境、依賴、通訊協定及部署方式，再選定統一且受支援的目標版本。尚未完成相容性盤點前，不預設目標版本，也不宣稱已完成統一。
2. **再建立前後端串接**：由 Nuxt 前端透過明確、版本化的 API／協定連接後端。先盤點登入、身分驗證、授權、Session/Cookie、玩家資料、遊戲流程與管理功能的契約。
3. **依實際資料需求反推資料模型與 SQL**：以已確認的前後端資料契約、業務規則、讀寫流程及一致性需求推導 schema、欄位、關聯、索引、約束與交易。
4. **以 SQLite 作為統一持久化資料庫**：資料存取集中在後端 repository／資料存取層。舊 SQL Server schema、Stored Procedure 與資料只作為業務語意及相容性證據，不直接照搬成新 schema。
5. **以端到端測試驗證**：涵蓋 API 契約、權限、交易一致性、併發、資料遷移、備份還原及前端實際操作。

## 遊戲本體與平台邊界

- 原有 SWF 遊戲本體不重構、不改寫成 Vue／Nuxt 遊戲邏輯。
- 使用 Ruffle 載入及執行既有 SWF。
- Nuxt 負責網站外殼、頁面、帳號／管理介面及平台整合；後端負責業務邏輯與資料存取。
- Nuxt、後端與 Ruffle／SWF 之間只實作必要的載入設定、API 或遊戲通訊橋接；不得假設舊 Flash client protocol 可直接替換成一般 JSON API。

## 現有基線與待辦

- 已確認現有 C# 專案存在 Target Framework 不一致：`Game.Server`、`Bussiness` 使用 `net472`；`Center.Service`、`Fighting.Service`、`Road.Service` 使用 `net48`。這是目前原始碼設定的觀察，不代表已決定新後端目標版本。
- Nuxt 4／Nitro 已有初始 SQLite server-side slice（`game_servers` 與伺服器清單 API）。這只是新系統的初步模型，不代表完整遊戲 schema，也不代表後端版本已統一或前後端串接已完成。
- 現有 GitHub Pages 流程只發布靜態 Nuxt 產物；Nitro API 與 SQLite 需要另選支援 Node.js 的持續運行主機及持久化本機磁碟。
- SWF／Ruffle 的載入、跨域、瀏覽器相容性、ExternalInterface／JS bridge 與舊伺服器通訊仍需實測。

## 重構階段

### Phase 0 — 後端版本統一
- 盤點所有服務、共用 library、專案引用、Target Framework、NuGet 套件、Windows-only API、WCF／Remoting／ServiceProcess 等平台相依。
- 釐清後端保留 C# 的範圍與目標執行環境，再比較可行的統一版本及遷移成本。
- 建立可重現建置、測試與部署流程；完成前不進行依賴新版本假設的前後端整合。

### Phase 1 — 前後端契約與串接
- 以實際頁面及遊戲流程盤點 API／協定、DTO、錯誤格式、驗證授權與 Session 行為。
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
| Game entry / Flash host | `Tank.Flash/index.aspx` embeds `Loading.swf` in a 1008×608 Flash object | Nuxt 提供遊戲入口；Ruffle 執行原始 SWF，不重構遊戲本體。 |
| Game request endpoints | `Tank.Request` contains many `.ashx` handlers and XML response/configuration files | 先盤點實際呼叫端、payload、驗證與 Session 契約，再決定相容層或新 API。 |
| Administration portal | `GameAdmin/Default.aspx` is an ASP.NET Web Forms page using `Site.master` | 依頁面、權限與資料需求逐項遷移至 Nuxt 與後端 API。 |

## 研究與安全限制

- 原始碼研究基準：`main` commit `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`。
- 研究結論及其證據以 AI-KNOWLEDGE 為準；此分支只記錄重構決策、實作與待辦。
- 舊設定可能含有憑證、簽章金鑰及服務秘密；不得複製到 Nuxt source、client bundle、範例設定或文件。新服務使用 server-side secret configuration。
- 不將舊 SQL Server schema 或 Stored Procedure 未經需求驗證就轉成 SQLite schema。
