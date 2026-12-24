# Nuxt.js + SQLite 舊系統功能遷移矩陣

## 前言

本文件屬於 DDTank 4.1 重建工作的**平行重構研究線**：在持續進行原始系統逆向分析的同時，獨立研究以 Nuxt.js、TypeScript 與 SQLite 建立新 Web／API 控制面的可行架構。這條路線的目的，是探索可逐步替代或承接 Launcher、帳號入口、管理介面等周邊功能的現代化方案；它不是原始系統還原工作的替代品，也不代表新系統已經實作或部署。

兩條研究線必須維持清楚邊界：原始研究線記錄舊系統在程式碼與資料庫證據中**實際如何運作**；本平行研究線提出新系統**可以如何設計與遷移**。舊系統的已證實行為、推論與未知事項，不得被新架構提案覆蓋；新方案也不得被描述成既有功能或已驗證的相容實作。

本路線的研究文件集中於 AI-KNOWLEDGE/05_NUXT_SQLITE/，只提交至 AI-KNOWLEDGE 分支；Re-DDT 與 main 保持唯讀。任何與舊系統的整合，都必須先有可追溯的呼叫契約、資料欄位映射、權威資料來源、交易語義及測試證據。在完成安全性、一致性、相容性與回滾驗收前，不得接管正式帳號、遊戲經濟資料或支付入帳，也不得對新舊系統任意雙寫。

本文件中的技術選擇、資料模型及遷移順序均屬研究草案；凡尚未經程式實作、整合測試或部署驗證者，均應視為待驗證提案。


> 本文件將 Re-DDT 來源可見功能映射到新支線候選模組。它是遷移研究，不代表舊系統所有執行分支均已完整追蹤。

## 1. 已觀察到的舊 Launcher PHP API

在固定來源 commit 的 `Source Launcher/api` 中，根目錄可見下列 endpoint 檔案：

| 舊 endpoint | 來源可見用途 | 新支線候選 | 遷移策略 |
|---|---|---|---|
| `login.php` | 帳密驗證、回傳 Play/List/Config XML | auth、launcher config、server catalog | 先建 JSON API，舊 XML facade 暫時相容 |
| `register.php` | 註冊會員 | auth/register | 新密碼 hash、rate limit、驗證流程 |
| `loadchars.php` | 依 server list 資訊連線遊戲 DB，查角色 | character query adapter | read-only legacy adapter |
| `playgame.php` | 驗證帳號、建立 CreateLogin 請求、回傳 Flash URL | game launch ticket | 需與 Request/Center/Game 完整契約測試 |
| `getcash.php` | 回傳會員 VIPLevel、Money | account summary | 讀取 adapter；避免暴露不必要帳務欄位 |
| `changepassword.php` | 舊密碼驗證後更新密碼 | auth/password change | 不沿用舊 MD5 儲存格式 |
| `forgotpass.php` | 以帳號與電話匹配後設固定密碼 | auth/password reset | 不照搬；改為一次性 reset token／驗證碼流程 |
| `exchange.php` | 扣會員平台餘額、透過 SOAP 向遊戲中心發遊戲幣 | wallet transfer | 高風險；先定義唯一 ledger owner 和冪等 |
| `recharge.php` | 呼叫第三方儲值服務、寫入卡片記錄、更新會員餘額 | payment order + callback + ledger | 需支付供應商 sandbox、簽章、對帳 |
| `chargecallback.php` | 處理第三方卡片 callback 並入帳 | payment callback | 必須重寫簽章與冪等；不可保留 bypass |
| `rechargemomo.php` | 查詢第三方轉帳資料、比對交易及帳號後入帳 | payment provider adapter | 需核對供應商正式 API 與交易唯一性 |
| `rechargelogs.php` | 查詢會員儲值記錄 | payment history | 僅授權後讀取 |
| `posterror.php` | base64 解碼並 append 到本機 log file | error-report intake | 限制大小、驗證、清理與集中化記錄 |

其他根目錄 PHP 檔：
- `autoload.php`：啟動 session、載入 Composer autoload、config/global 與 models。
- `config.php`：定義 SQL Server connection 與應用設定；檔案含敏感設定，不在研究文件複製其值。
- `global.php`：初始化 Illuminate Database Capsule／Eloquent，預設 driver 為 SQL Server；另有 global/game connection 區塊被註解。
- `class.account.php`：聚合帳號、餘額、記錄、角色查詢及其他帳號操作；必須再按 method 分組分析。
- `function.soap.php`：透過 SOAP/WCF 呼叫 Center 端的發幣、寄信、公告、踢人等操作。
- `models/`：可見 MemAccount、ServerList、MemHistory、LogCard、LogMomo、ConfigCharge 等 Eloquent models。

此表只按已讀檔案的直接內容摘要；各 endpoint 的完整呼叫鏈、錯誤分支、支付 provider 合約與資料庫副作用仍需逐項追蹤。

## 2. 已確認的關鍵呼叫契約

### 2.1 Launcher 登入與伺服器清單

- `login.php` 接收 `u`、`p`，以 uppercase MD5 形式查詢 Mem_Account。
- 登入成功後查詢啟用的 Server_List，回傳 XML，包含 Play、List、Config。
- 桌面 Launcher 的 `Login.cs` 透過 `DDTStaticFunc.LoginUrl` POST 登入，`ServerConfig.Init` 解析 XML 中的 Play/List/Slide/Config/Update。
- 新 API 可採 JSON，但舊 Launcher 若仍要使用，需保留相容 facade；不能直接改變舊 XML 節點或屬性。

### 2.2 選服與角色清單

- `loadchars.php` 先用會員帳號驗證，再從 Server_List 讀取該遊戲服的 Host／Database／Username／Password，直接連入遊戲資料庫。
- 查詢 `Sys_Users_Detail` 中 `IsExist=1` 且 `UserName` 匹配的角色，回傳 pipe-delimited 字串。
- 新系統不應讓瀏覽器接觸遊戲服 SQL credentials；改由 server-side adapter 代理讀取，並只回傳最少角色欄位。
- 每一個遊戲服的連線憑證必須由 secret store 管理，不能存在 SQLite `game_servers` 的普通 JSON 欄位。

### 2.3 開始遊戲

- `playgame.php` 產生 UUID、Unix timestamp、簽章，呼叫目標伺服器的 `CreateLogin.aspx`，然後回傳 Flash URL。
- 這條鏈路必須和 Tank.Request CreateLogin、Center credential staging、Game TCP login 一起研究。
- 新系統目標是一次性、短效、不可重放 ticket；是否可直接改 wire contract 取決於舊 Flash／Game 的實際驗證格式。

### 2.4 支付

- `recharge.php`、`chargecallback.php`、`rechargemomo.php`、`exchange.php` 牽涉第三方 provider、會員平台餘額、遊戲服餘額及 SOAP/WCF。
- 舊 callback source 存在可繞過正常簽章比較的特殊字串分支；新系統必須完全移除這類 bypass。
- 新系統需先決定唯一 ledger owner，再實作 payment order、callback event、wallet ledger、outbox、重試與對帳。
- 舊系統若仍處理正式儲值，Nuxt 新支線只能使用 sandbox 或只讀測試資料；不得並行接收正式 callback 入帳。

## 3. 遷移優先級

| 順序 | 模組 | 風險 | 原因 |
|---|---|---|---|
| 1 | Nuxt app skeleton、health、server catalog | 低 | 可獨立建置，不碰遊戲核心資料 |
| 2 | 新 auth/session（隔離測試帳號） | 中 | 建立新身分邊界，先不接舊密碼 |
| 3 | Launcher config／server list | 低至中 | 可先 read adapter，契約相對清晰 |
| 4 | Character list read adapter | 中 | 涉及多遊戲服 credentials 與 SQL Server |
| 5 | One-time game launch ticket | 高 | 牽涉舊登入鏈與 client compatibility |
| 6 | Admin read-only views + audit | 中 | 先建立權限與稽核基礎 |
| 7 | Password migration | 高 | 舊密碼 scheme 與帳號資料權威需先確認 |
| 8 | Payment / wallet / exchange | 極高 | 涉及金流、重複入帳、跨 DB／WCF 分散式副作用 |
| 9 | Game domain write operations | 極高 | 需要完整物品、貨幣、獎勵及 SQL 契約證據 |

## 4. 不可跨越的遷移閘門

- 未完成帳號唯一性與 password migration plan，不得切換正式登入。
- 未完成 ticket contract test，不得切換正式開始遊戲流程。
- 未完成資料權威矩陣，不得雙寫帳號、角色、物品或貨幣。
- 未完成 callback replay／idempotency／reconciliation tests，不得切換正式支付。
- 未完成 GameAdmin 權限盤點，不得把管理頁面暴露到公網。
- SQLite 壓測不達標或需要多主機共用 DB 時，停止 SQLite 遊戲資料層擴張，改評估 client-server DB。

## 5. 尚待原研究線補齊的資料

- PHP `class.account.php` 所有 methods 的資料表、交易、更新欄位及 SOAP side effects。
- 所有桌面 Launcher endpoint 呼叫點與 request/response schema。
- `Tank.Request/CreateLogin.aspx` 與 Center/Game ticket consume path。
- Server_List 的完整欄位、密碼儲存方式與權限邊界。
- Member DB 的帳號唯一性、密碼欄位型別、ban/social login／VIP／Money 語義。
- 支付 provider 的正式簽章規格、交易 ID 唯一性、退款與 chargeback 流程。
