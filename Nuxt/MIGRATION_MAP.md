# DDT-For-JS 目前實作狀態

程式碼狀態基準：`37421a72d9fb42d4661714838a9b415d16f888a9`（2027-01-01）；其後提交為本輪文件整理，未修改程式碼。

**本文件是目前狀態的唯一摘要。** 只列出程式碼中已有的實作、目前自動化驗證及仍然存在的限制。沒有證據的項目不標成完成。

## 1. 架構現況

- **Web/BFF**：Nuxt 4 + Nitro，承載網站頁面及 HTTP API。
- **後端 runtime**：Node.js + TypeScript；長連線遊戲服務使用獨立 TCP runtime／WebSocket-to-TCP proxy。
- **資料庫**：SQLite，透過 server-only repository 與版本化 migration 存取。
- **遊戲客戶端**：原版 SWF 由 Ruffle 執行；不把遊戲內畫面或操作改寫成 Nuxt 頁面。
- **部署**：目前 `dist` workflow 只發布靜態前端。Nitro、SQLite 與 socket proxy 尚需獨立 Node.js hosting。

## 2. 功能狀態

| 範圍 | 已有實作 | 已有驗證 | 尚未完成／不能宣稱 |
|---|---|---|---|
| Nuxt 網站 | Nuxt 4、登入／註冊頁、遊戲頁、研究地圖 | typecheck、Nuxt build/generate 納入 CI | 完整管理功能及正式部署架構 |
| 帳號與 session | SQLite account/session、密碼雜湊、舊帳號 namespace link 基礎 | DB migration 測試、帳號 API regression | 尚未匯入舊帳號；未完成正式身份核驗及 cutover |
| 舊登入橋接 | CreateLogin 簽章橋接、LoginSelectList XML 相容路由、Session 綁定與空暱稱分支處理 | mock endpoint、HTTP/XML integration regression | 真實舊登入服務、正式資料庫及真實 SWF 全流程仍未驗證 |
| Ruffle／SWF | GameRuffle、launch API、原版 Loading.swf、資產 staging、Socket proxy 設定 | SWF 結構／引用稽核、Ruffle headless 測試基礎及 CI regression | 瀏覽器實際登入、角色建立、大廳、socket 及戰鬥流程尚未完整驗收 |
| SQLite | migrations 0001–0006；server catalog、account/session、角色／公會／背包、legacy links、Center config、item templates 等新系統模型 | migration、constraint、rollback、backup/restore 等自動化測試 | 不是舊 SQL Server schema 的完整重建；正式併發、備份政策及真實資料匯入未完成 |
| Center | Node TCP listener、新 HMAC peer handshake、registry、presence、部分 runtime config／業務 adapter | loopback TCP、認證、狀態及回歸測試 | 新 HMAC 協定尚非舊 RSA wire parity；完整業務 handler、WCF、排程與正式 secret 尚未移植 |
| Fighting | 部分 queue／room registry 與 domain slice | 對應 Node 單元／整合測試 | 完整戰鬥生命週期、Game 互通與結算 parity |
| Road | 部分 login session／路由基礎 | session regression | 舊 Road host 的完整玩家流程及服務邊界尚未完成 |
| Game | 共用 TCP framing、部分 Game.Logic 物理／地形／domain helpers | 對應單元與相容性測試 | Game.Server 核心狀態機、完整 SWF 封包與可玩垂直切片未完成 |
| SWF 資產 | 複製腳本、XML ZIP source 稽核、SWF binary export audit、inviteFriends.swf 程序化重建 | CI 可驗證資產引用及匯出結構 | 程序化圖像不是原版美術；所有模組的 Ruffle 視覺及互動驗收未完成 |

## 3. 最近可確認的工程成果

- `LoginSelectList.ashx` 相容路由已加入，涵蓋 XML 欄位輸出、欄位型別、空暱稱分支及 session/account 綁定回歸測試。
- SWF loader 追查已確認 Loading.swf 的登入／角色清單分支；Nuxt 尚未證明整條真實登入鏈已成功。
- Flash UI 資產路徑已補入部分 Spain 目的路徑；`inviteFriends.swf` 以程序化資源重建，並檢查 8 個匯出資源及 MovieClip 型別。
- Ruffle headless batch test 已納入近期測試工作；單一 CI 成功只代表該次測試範圍通過，不代表所有遊戲模組可正常互動。
- 分支 HEAD 的 Migration regression suite workflow 已成功。細節以該 commit 的 Actions run、workflow log 與測試程式為準。

## 4. 目前主要阻塞

### P0 — 真實登入及遊戲流程
1. 使用真實部署設定驗證 Nuxt launch API → 舊 CreateLogin → LoginSelectList → Loading.swf 分支。
2. 驗證 Ruffle Cookie／session 傳遞、SWF HTTP request base path 及正式 config。
3. 驗證 socket proxy 到實際遊戲 TCP host 的連線、登入封包與斷線處理。
4. 以真實 SWF 完成角色／大廳流程；之後才可宣稱遊戲入口可用。

### P1 — 後端移植
1. 逐一完成 Center、Fighting、Road、Game 的 caller／payload／state／side effect 對照。
2. 為每個新協定建立 golden packet fixtures，驗證雙向 bytes，而不是只比較 opcode。
3. 確認每個 SQLite domain 的唯一 writer、交易邊界及正式備份／還原方式。
4. 對舊帳號及角色資料建立可稽核匯入與 reconciliation；未完成前不得開放正式 cutover。

### P1 — SWF 資產
1. 在 Ruffle 中檢查已重建的 inviteFriends.swf 及已補齊模組。
2. 對候選跨語系 SWF 比對版本、匯出符號及實際 XML 綁定；檔名相同不等於可替代。
3. 保留原始資產，不將程序化 placeholder 標成原版復原。

## 5. 驗收狀態定義

- **Implemented**：程式碼已存在。
- **Tested**：有可重現自動化測試。
- **Verified**：指定環境與驗收步驟實際通過，證據可追溯。
- **Parity accepted**：與舊版行為差異已逐項核對並接受。

CI 通過、檔案存在、靜態掃描通過，均不能單獨升級成 Verified 或 Parity accepted。

## 6. 文件維護規則

- 本文件只維護「現在做到哪裡、還缺什麼」。
- `DEVELOPMENT_LOG.md` 只保留重要里程碑摘要，不再逐 commit 複製日誌。
- 詳細契約只放在對應技術文件；研究證據只在實作確實需要時查閱。
- 每次更新狀態都要對應程式碼路徑、測試名稱或 Actions run。
- 不再維護預測性長期工作包、重複 Phase 清單或沒有實作依據的完成率。
