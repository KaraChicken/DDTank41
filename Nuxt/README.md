# DDT-For-JS — Nuxt 專案入口

本目錄是目前主要開發中的 Nuxt 4／Node.js／TypeScript 應用。**程式碼、migration、測試與 CI 是實際狀態的依據；本文件只提供入口，不重複抄寫研究過程。**

## 目前功能範圍

| 區域 | 目前實作 | 尚不能宣稱 |
|---|---|---|
| 網站 | Nuxt 頁面、會員登入／註冊入口、研究地圖 `/map` | 完整管理後台 |
| 帳號 | SQLite 帳號與 session、舊登入憑證橋接、LoginSelectList 相容路由及回歸測試 | 已接通正式舊端資料庫及完整帳號遷移 |
| 遊戲入口 | `/game`、Ruffle、原版 `Loading.swf`、launch API、Socket proxy 設定 | 真實環境完整登入及可玩流程 |
| SQLite | server-only repository、版本化 migrations、帳號／角色／公會／背包等新系統模型 | 完整舊資料庫重建或正式資料匯入 |
| 遊戲服務 | Center、Fighting、Road、Game 的部分 Node/TypeScript runtime 與測試 | 四大服務完整移植及新舊 parity |
| Flash 資源 | 建置時複製原始資產、路徑／SWF 結構稽核、部分缺失資源重建 | 所有模組在 Ruffle 中顯示與互動正常 |

程式碼基準 commit `37421a72d9fb42d4661714838a9b415d16f888a9` 的 GitHub Actions regression workflow 已成功；本輪後續提交只整理文件，沒有修改程式碼。CI 通過不等於真實服務互通或瀏覽器遊戲流程驗收。

## 本機開發

需求：Node.js 22.12+、npm。

```bash
cd Nuxt
npm install
npm run dev
```

常用檢查：

```bash
npm run typecheck
npm run test:migration
npm run audit:flash-assets
npm run audit:swf-binaries
npm run generate
```

`npm run test:migration` 會執行目前整合的型別檢查、相容性／服務／資料庫測試及 Flash 資產稽核。個別測試可直接使用 `package.json` 中的 script。

## 執行與部署界線

- 開發時 Nuxt/Nitro API 與 SQLite 在 Node.js server 執行；瀏覽器不直接存取資料庫。
- 正式環境的 `NUXT_DB_PATH` 必須指向持久化本機磁碟。現有 better-sqlite3 選擇仍需完成正式環境併發、備份還原及負載驗證。
- `dist` 是靜態網站輸出。GitHub Pages 不會執行 Nitro API、SQLite 或 WebSocket-to-TCP proxy。
- 遊戲正式運作需要可執行 Node.js 的後端主機、持久化資料磁碟，以及可對外提供的遊戲 socket proxy。

## 文件索引

只保留會支援實作、測試或部署的文件：

| 文件 | 用途 |
|---|---|
| [MIGRATION_MAP.md](MIGRATION_MAP.md) | 唯一目前狀態總覽：已實作、驗證、限制與下一步 |
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | 精簡開發摘要；細節以 commit、程式碼及測試為準 |
| [server/README.md](server/README.md) | SQLite、migration、資料存取與限制 |
| [GAME_RUNTIME.md](GAME_RUNTIME.md) | Ruffle、遊戲啟動參數、環境變數及部署要求 |
| [SWF_CLIENT_PROTOCOL.md](SWF_CLIENT_PROTOCOL.md) | 已追出的 SWF request／server handler 契約 |
| [GAME_SERVICES_MIGRATION.md](GAME_SERVICES_MIGRATION.md) | Center／Fighting／Road／Game 的 Node 移植邊界 |
| [CENTER_TCP_LISTENER.md](CENTER_TCP_LISTENER.md) | Center Node TCP listener 的實作與測試 |
| [LEGACY_ACCOUNT_MIGRATION.md](LEGACY_ACCOUNT_MIGRATION.md) | 舊帳號身分連結及遷移安全閘門 |
| [SWF_RUNTIME_AUDIT.md](SWF_RUNTIME_AUDIT.md) | SWF loader、資源載入及 Ruffle 相容性證據 |
| [SWF_ASSET_RECOVERY_LOG.md](SWF_ASSET_RECOVERY_LOG.md) / [FLASH_ASSET_SOURCES.md](FLASH_ASSET_SOURCES.md) | 缺失資源處理紀錄與來源清單 |
| [CODESPACES.md](CODESPACES.md) | Codespaces 環境設定 |

`FOUR_SERVICE_INVENTORY.md`、`FOUR_SERVICE_PACKET_CONTRACTS.md` 是舊系統來源盤點／封包證據，不是目前實作狀態；只在實作對照時查閱。舊研究文件不再要求隨每次開發更新。

## 不變的技術邊界

1. 原版 SWF 不改寫成 Vue／Nuxt 遊戲。
2. 瀏覽器不直接連 SQLite 或 SQL Server。
3. 不把檔案存在、靜態掃描或 CI 綠燈等同於行為相容。
4. 每個功能以實際 caller、契約、資料副作用和可重現測試驗收。
5. 文件只記錄能幫助理解、維護、測試或部署的資訊；不為了累積章節而追加研究流水帳。
