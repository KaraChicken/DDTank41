# Nuxt.js + SQLite 平行重構研究線

## 前言

本文件屬於 DDTank 4.1 重建工作的**平行重構研究線**：在持續進行原始系統逆向分析的同時，獨立研究以 Nuxt.js、TypeScript 與 SQLite 建立新 Web／API 控制面的可行架構。這條路線的目的，是探索可逐步替代或承接 Launcher、帳號入口、管理介面等周邊功能的現代化方案；它不是原始系統還原工作的替代品，也不代表新系統已經實作或部署。

兩條研究線必須維持清楚邊界：原始研究線記錄舊系統在程式碼與資料庫證據中**實際如何運作**；本平行研究線提出新系統**可以如何設計與遷移**。舊系統的已證實行為、推論與未知事項，不得被新架構提案覆蓋；新方案也不得被描述成既有功能或已驗證的相容實作。

本路線的研究文件集中於 AI-KNOWLEDGE/05_NUXT_SQLITE/，只提交至 AI-KNOWLEDGE 分支；Re-DDT 與 main 保持唯讀。任何與舊系統的整合，都必須先有可追溯的呼叫契約、資料欄位映射、權威資料來源、交易語義及測試證據。在完成安全性、一致性、相容性與回滾驗收前，不得接管正式帳號、遊戲經濟資料或支付入帳，也不得對新舊系統任意雙寫。

本文件中的技術選擇、資料模型及遷移順序均屬研究草案；凡尚未經程式實作、整合測試或部署驗證者，均應視為待驗證提案。


> 路線代號：NUXT-SQLITE
> 文件語言：繁體中文
> 狀態：研究／架構提案；尚未建立可部署程式
> 原始系統基準：`Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`
> 研究文件提交位置：`AI-KNOWLEDGE/05_NUXT_SQLITE/`

## 0. 路線隔離契約

本目錄是新增的平行重構研究路線，與原本 DDTank 4.1 逆向還原研究並行。

- 不修改 `Re-DDT`、`main`，也不將 Nuxt／SQLite 方案寫入原始程式分支。
- 原研究路線繼續記錄舊系統「實際做了什麼」；本路線記錄新系統「應如何設計」。
- 新方案不得覆寫、取代或改寫原研究線的證據、方法、歷史紀錄。
- 僅在 `AI-KNOWLEDGE` 新增本目錄文件，並在總索引及 CURRENT_STATE 追加路線索引。
- 兩路線之間只能透過明確的契約、欄位對照、狀態映射與遷移文件互通。
- 未完成雙端證據及測試前，不可把新方案宣稱為與 DDTank 4.1 完全相容。
- 本路線第一階段不直接修改或寫入既有 SQL Server，不對正式帳號、角色、貨幣、物品執行雙寫。

## 1. 目標與非目標

### 1.1 目標

以 Nuxt 4（Vue 3 + TypeScript + Nitro）建立可獨立部署的 Web／API 應用，並以 SQLite 作為第一階段新系統資料庫。設計方向應能逐步承接舊系統中可拆離的功能：

1. 帳號入口與登入 session。
2. Launcher API、伺服器清單及遊戲啟動票證。
3. 角色查詢與舊遊戲伺服器的讀取介接。
4. 帳號資料、基本個人資料與登入紀錄。
5. 管理後台、角色權限與操作稽核。
6. 儲值訂單、支付 callback、交易流水與對帳。
7. 公告、支援、錯誤回報及其他 Web 功能。

### 1.2 非目標（第一階段明確排除）

- 不把 Game.Server、Center.Server、Fighting.Server 即時運作直接搬到 Nuxt。
- 不以 SQLite 直接取代玩家即時狀態、戰鬥同步、房間狀態或高頻遊戲事件資料庫。
- 不在沒有完整 schema／stored procedure／交易語義研究前，直接搬遷物品、貨幣、商城、獎勵等核心經濟資料。
- 不改變既有 Flash 封包、RSA 登入交換、Game↔Center／Fighting TCP 協定。
- 不以新資料庫取代舊 SQL Server 的所有功能；舊系統可在過渡期繼續提供權威資料。
- 不以「可連線」作為遷移成功；必須通過資料一致性、授權、安全與回滾驗收。

## 2. 技術基線與決策

### 2.1 建議基線

| 層 | 第一階段選擇 | 說明 |
|---|---|---|
| Web framework | Nuxt 4 | Vue 3、TypeScript、SSR／CSR |
| HTTP server | Nuxt 預設 Nitro server builder | 以 Node.js 長駐程序部署；使用 server/api 路由 |
| Runtime | Node.js LTS／經驗證的固定版本 | 版本需鎖定；不要依賴未固定的 latest |
| Database | SQLite | 單機、低至中等寫入量、明確交易 |
| SQLite driver | 先以成熟 Node driver 做 PoC 比較 | `better-sqlite3` 可列為首選候選；同步 I/O 可能阻塞 event loop，需壓測 |
| ORM/query layer | 薄 Repository + parameterized SQL；可評估 Drizzle | 不讓 ORM 隱藏交易與欄位語義 |
| Schema migration | 版本化 SQL migrations | 每次部署可追蹤、可驗證、可回滾策略明確 |
| Validation | server-side schema validation | 所有外部輸入在 API 邊界驗證 |
| Authentication | server-side session + HttpOnly cookie | 不把登入密碼或長期 access token 放 localStorage |
| Testing | unit + API integration + migration + contract tests | 包含 legacy adapter contract |

Nuxt 預設以 Nitro 提供伺服器能力，`server/api/` 可建立 API 路由；Nuxt 可產生獨立的 `.output` 部署產物。正式部署先採 Node.js preset，不先選 serverless／edge，因 SQLite 檔案必須有穩定持久化磁碟及單一寫入拓樸。參考 Nuxt 官方文件：<https://nuxt.com/docs/4.x/getting-started/introduction>、<https://nuxt.com/docs/4.x/directory-structure/server>。

### 2.2 不採用 Nitro 內建 Database 作為初期正式依賴

Nitro Database／db0 文件目前標示為 experimental。研究期可做比較，但正式第一版應由專案自行明確安裝與鎖定 SQLite driver，建立自己的連線初始化、PRAGMA、migration、交易與備份控制，不讓實驗性框架功能成為核心資料層依賴。參考：<https://nitro.build/docs/database>。

### 2.3 SQLite 使用邊界

SQLite 的寫入會序列化：同一時間只有一個 writer。WAL 可讓 reader 與 writer 更有效並行，但仍然只有一個 writer；WAL 依賴同一主機共享記憶體，不適合網路檔案系統或跨主機共用。參考：<https://www.sqlite.org/isolation.html>、<https://www.sqlite.org/wal.html>。

因此第一階段採用以下部署約束：

- 一個 Nuxt Node.js instance 管理一個 SQLite database file。
- database 放在本機持久化磁碟，不放 NFS／SMB／共享網路磁碟。
- 不在多個容器／主機之間共享同一 SQLite 檔案。
- 寫入工作集中到 repository／service 層，避免散落在 route handlers。
- 交易保持短小；禁止在資料庫交易內呼叫 HTTP、SOAP、支付商或等待玩家操作。
- 設定 WAL、busy timeout、foreign keys；啟動時驗證實際 PRAGMA 值。
- 定期備份並測試還原；WAL 模式備份不得只複製主 DB 檔而忽略 WAL 狀態，應使用 SQLite backup API 或停機一致性備份流程。
- 壓測顯示寫入競爭、鎖等待或延遲超標時，優先改用 PostgreSQL／其他 client-server DB，不以增加 SQLite 檔案鎖重試掩蓋容量問題。

SQLite foreign key enforcement 必須對每個 connection 明確啟用 `PRAGMA foreign_keys=ON`；SQLite 文件指出預設可能是 OFF。參考：<https://www.sqlite.org/foreignkeys.html>。

### 2.4 Driver 決策門檻

Node.js `node:sqlite` 在目前 Node 文件中仍標為 Release Candidate（Stability 1.2），不能因為是內建 API 就直接當作穩定生產依賴。參考：<https://nodejs.org/api/sqlite.html>。

PoC 必須比較：
- `better-sqlite3`：成熟同步 API，易於交易與 prepared statements；需量測同步 I/O 對 event loop 的阻塞。
- `node:sqlite`：減少第三方依賴，但需等所選 Node 版本 API 穩定並通過相同測試。
- 若需要真正非同步 I/O，可評估其他 driver，但必須確認交易 API、原生套件部署與平台支援。

最後決策依實際 Node LTS 版本、Windows/Linux 部署、建置相容性、延遲與寫入吞吐量測試，不在本階段宣稱某 driver 已定案。

## 3. 目標架構

建議使用單一 Nuxt 應用、清楚分層；第一階段不拆微服務：

```
Browser / Launcher / Admin UI
            |
            v
       Nuxt App (Vue)
            |
            v
     Nitro server/api/*
            |
            v
     Application Services
       |      |       |
       v      v       v
  Repositories  Legacy Adapters  Payment Adapters
       |            |                 |
       v            v                 v
    SQLite      DDTank 4.1         Payment Provider
                SQL Server /
                Center WCF /
                Game Request
```

### 3.1 目錄骨架（目標結構，尚未建立程式碼）

```
nuxt-ddtank/
  app/
    pages/
    components/
    layouts/
    middleware/
    composables/
  server/
    api/
      auth/
      launcher/
      characters/
      payments/
      admin/
    middleware/
    plugins/
    services/
      auth/
      launcher/
      character/
      payment/
      admin/
    repositories/
      account/
      server/
      payment/
      audit/
    adapters/
      legacy-sqlserver/
      legacy-center-wcf/
      legacy-game-request/
      payment-provider/
    db/
      connection.ts
      migrations/
      seed/
      repositories/
    schemas/
    utils/
  shared/
    contracts/
    enums/
    types/
  tests/
    unit/
    integration/
    contract/
    migration/
  docs/
```

### 3.2 分層規則

- `server/api`：只做 HTTP parsing、authentication/authorization、輸入驗證、呼叫 application service、輸出 DTO。
- `services`：實作使用案例、交易邊界、狀態轉移與跨 adapter 協調。
- `repositories`：只處理本系統 SQLite 的資料讀寫。
- `adapters`：封裝舊 SQL Server、Center WCF、Game Request 及第三方支付；不能把舊資料庫連線細節散到 route。
- `schemas`：定義 API input、domain invariants 及 DTO validation。
- `shared/contracts`：前後端共享的型別與公開契約；不得放 DB driver 或 server-only secrets。
- `app`：UI，不直接 import SQLite driver 或 server repository。

## 4. 與原 DDTank 4.1 的介接原則

### 4.1 Anti-corruption layer

舊系統欄位名稱、密碼雜湊、XML response、SOAP 介面、SQL Server identity、時間格式與新系統 domain model 分開。所有 legacy 呼叫經過 adapter 轉換為新 DTO；不讓新 UI 直接依賴舊 DB schema。

### 4.2 權威資料來源

每一類資料都必須明確指定唯一 authoritative source：

| 資料域 | 過渡期建議權威來源 | 新系統角色 |
|---|---|---|
| 遊戲即時玩家狀態 | 舊 Game／Center | 只讀 adapter；不複製成可寫副本 |
| 角色、物品、戰鬥資料 | 舊遊戲 DB／服務 | 先查詢，不做雙寫 |
| 帳號認證 | 依密碼遷移計畫決定 | 新 auth service；舊驗證只作短期 adapter |
| 伺服器清單 | 過渡期先讀舊設定／DB | 新 server catalog 的候選 owner |
| 支付訂單與帳務 | 必須選定單一 ledger owner | 新支付流程不得與舊流程同時入帳 |
| 管理操作稽核 | 新系統 | SQLite audit log |

不可讓同一筆貨幣或物品在新舊兩邊都能任意修改。對支付、轉點、商城等經濟資料，必須先建立單一寫入權威與對帳機制。

### 4.3 登入遷移

- 新系統新密碼使用 Argon2id 或經安全審查的現代 password hashing scheme；每個帳號使用獨立 salt。
- 舊系統若使用 MD5，僅能作為短期驗證相容路徑；登入成功且取得使用者原始輸入密碼後，立即重新雜湊並更新新系統 hash。
- 不保存明文密碼，不將舊 MD5 當成新系統密碼。
- 需處理舊帳號不存在、重複帳號、大小寫、email 正規化、鎖定與封禁狀態。
- 舊系統密碼不可安全遷移時，設計受控的重設流程，不得使用固定通用密碼。
- Session 使用不可預測的隨機 ID，伺服器端保存 session 狀態；cookie 設定 HttpOnly、Secure、SameSite，並對 cookie-based state-changing request 加 CSRF 防護。

## 5. API 設計原則

新 API 使用 JSON、明確 HTTP status code、版本化 DTO，不複製舊 API 的裸字串／XML／pipe-delimited 回應。舊 Launcher 若短期仍依賴舊格式，使用相容 facade，內部仍呼叫同一 application service。

建議路由初稿：

| 新路由 | 使用案例 | 第一階段 |
|---|---|---|
| `POST /api/v1/auth/login` | 帳號登入 | PoC |
| `POST /api/v1/auth/logout` | 登出 | PoC |
| `GET /api/v1/auth/me` | 目前 session | PoC |
| `POST /api/v1/auth/register` | 註冊 | 需驗證反濫用與帳號政策 |
| `POST /api/v1/auth/password/reset` | 重設密碼 | 必須改為安全驗證流程 |
| `GET /api/v1/launcher/config` | 啟動器設定 | 可先讀取新設定 |
| `GET /api/v1/servers` | 伺服器清單 | 可先接 legacy read adapter |
| `POST /api/v1/game-launch-tickets` | 建立一次性登入票證 | 需與舊 CreateLogin contract 對照 |
| `GET /api/v1/characters` | 查詢角色 | 先 read-only legacy adapter |
| `POST /api/v1/payments/orders` | 建立儲值訂單 | 未完成帳務設計前不得正式開放 |
| `POST /api/v1/payments/callbacks/:provider` | 支付 callback | 必須簽章、冪等與對帳 |
| `GET /api/v1/admin/audit-events` | 管理稽核 | RBAC 後才開放 |

錯誤回應統一包含穩定的 `code`、使用者可理解的 `message`、`requestId`；不得回傳 SQL、stack trace、密碼 hash、支付密鑰或內部連線字串。

## 6. 安全基線

- 所有輸入在 server 端驗證；SQL 一律使用 prepared statements／參數化查詢。
- 登入、註冊、密碼重設、支付、角色查詢等端點需 rate limit。
- 採用 RBAC：管理員、客服、財務、營運等角色權限分離，敏感操作再做 resource-level authorization。
- 管理員登入建議 MFA；重要操作需要 re-authentication 或二次確認。
- 支付 callback 驗證供應商簽章，使用 constant-time compare；不接受測試 bypass token 或未簽章回呼。
- callback、訂單與入帳使用 idempotency key／provider transaction ID 唯一約束。
- 不記錄密碼、完整支付卡密、API secret、session cookie 或可重放登入 token。
- secret 由部署環境 secret store／環境變數注入，不寫入 Git。
- 設定 HTTPS、可信任 proxy、CORS allowlist、CSRF、CSP、安全 cookie 與 request body size limit。
- 審核上傳檔案、錯誤回報與外部 URL，防止任意檔案寫入、SSRF、路徑穿越及 log injection。
- 所有管理操作留下 actor、action、target、before/after 摘要、request ID、時間及結果；敏感欄位需遮罩。

## 7. 交易與支付設計原則

SQLite transaction 只包住本地資料庫一致性，不包外部 HTTP／SOAP 呼叫。

儲值流程建議：
1. 建立本地 payment order，狀態 `pending`，以唯一 order ID／idempotency key 防重。
2. 呼叫支付供應商取得付款資訊；外部呼叫在 DB transaction 外。
3. callback 進來先驗簽、驗金額、驗幣別、驗訂單狀態及供應商交易 ID。
4. 使用短交易原子地記錄 callback event、鎖定訂單狀態、建立 ledger entry。
5. 以唯一索引保證同一 provider transaction 不可重複入帳。
6. 與舊遊戲中心發放遊戲幣時，採 outbox／可重試 dispatch；必須有 idempotency key 與結果對帳。
7. 發放失敗不能再次扣款或重複入帳；提供 pending fulfillment、retry、manual reconciliation 狀態。

Ledger 採 append-only 設計；不直接任意覆寫餘額歷史。餘額快取若存在，必須可由 ledger 重建並定期核對。

## 8. 初步資料模型（概念層）

詳細欄位與 DDL 在 `DATA_MODEL.md`。第一批建議實體：
- `accounts`：新系統帳號與狀態。
- `password_credentials`：password hash 與 hash scheme version。
- `sessions`：server-side session token hash、expiry、revocation。
- `game_servers`：伺服器目錄及 legacy adapter reference。
- `character_links`：新 account 與舊 game character identity mapping。
- `game_launch_tickets`：短效、一次性、只保存 token hash 的登入票證。
- `payment_orders`、`payment_events`、`wallet_ledger`：支付狀態與不可變帳務事件。
- `admin_users`、`roles`、`permissions`、`admin_audit_events`：管理權限與稽核。
- `schema_migrations`：schema 版本。

這些是新系統候選資料表，不宣稱舊 SQL Server 存在相同結構。

## 9. 分階段實作路線

### N0 — 可執行 PoC
- 建立 Nuxt 4 + TypeScript + Node runtime 專案。
- 建立 SQLite driver adapter、migration runner、健康檢查。
- 驗證外部持久化路徑、WAL、foreign keys、busy timeout、備份與還原。
- 寫入與讀取一個無敏感資料的 server catalog 測試資料。
- 建立 CI：lint、typecheck、unit test、migration test、build。

### N1 — 新系統骨架與帳號
- Session、帳號、登入、登出、RBAC、audit event。
- 建立新 password hashing；舊密碼驗證 adapter 僅在完成安全評估後啟用。
- 先使用獨立測試帳號與隔離資料庫，不連正式帳號資料。

### N2 — Launcher facade
- 伺服器清單、啟動器版本／設定、公告。
- 舊 Launcher API 請求與回應契約逐項映射。
- 角色清單先透過 legacy read adapter 查詢；不複製可寫角色資料。

### N3 — 一次性登入票證
- 明確設計 ticket issuance、expiry、single-use、replay prevention。
- 與 CreateLogin.aspx、Center credential staging、Game login handler 建立 contract tests。
- 票證簽發／消耗必須有原子性與短有效期；不改舊客戶端格式前需評估相容性。

### N4 — 管理後台與稽核
- 新 RBAC、審核流程、稽核事件。
- 優先做查詢與低風險設定管理；任何會修改遊戲核心資料的功能先保持停用。

### N5 — 支付與帳務
- 先做 sandbox provider、callback replay tests、idempotency、outbox、對帳。
- 完成單一 ledger owner 決策後才能接正式支付。
- 不允許新舊系統同時處理同一筆入帳。

### N6 — 逐模組切換
- 依資料權威矩陣逐項切換；先讀取，再小範圍寫入。
- 每項都有資料比對、監控、回滾及停止切換條件。
- 若 SQLite 負載或部署拓樸超出適用範圍，將 Repository 層切換至 PostgreSQL，不改 domain service/API contract。

## 10. PoC 驗收門檻

- Node process 重啟後資料持久存在。
- migration 可從空 DB 完整建立 schema；重複執行安全。
- 每條 DB connection 都驗證 foreign keys=ON。
- WAL 啟用且 checkpoint／backup／restore 流程可測。
- 併發讀取與寫入壓測記錄 p50/p95/p99 latency、busy errors、event loop lag。
- 同一 payment callback 重放 100 次仍只建立一筆 ledger credit。
- 同一 login ticket 重複使用只能成功一次。
- SQL injection 測試不會改變查詢結構。
- 未授權管理請求一律拒絕並留下 audit/security event。
- 部署 artifact 不含 secrets；DB 路徑不依賴 process working directory。
- CI 在乾淨環境完成 typecheck、test、build。

## 11. 未決事項

- 正式部署是 Windows、Linux、Docker 或其他環境？
- 預估同時登入數、API RPS、每秒寫入量與支付 callback 峰值？
- SQLite 是否只供新 Launcher／Admin 使用，或未來也承接遊戲服務資料？
- 新系統帳號是否沿用既有 Member DB 帳號，還是獨立 identity？
- 舊遊戲服是否允許新增一次性 ticket contract？
- 支付 provider、幣別、退款、chargeback 與對帳規則？
- 多伺服器／多區域部署是否為必要條件？

在這些資訊未確定前，SQLite 適用性只對「單機、低至中等寫入量的新 Web／管理控制面」成立，不可擴大成整個遊戲資料層的結論。

## 12. 參考資料

- Nuxt 4 introduction: <https://nuxt.com/docs/4.x/getting-started/introduction>
- Nuxt server directory: <https://nuxt.com/docs/4.x/directory-structure/server>
- Nitro database（experimental status）: <https://nitro.build/docs/database>
- Node.js SQLite API stability: <https://nodejs.org/api/sqlite.html>
- SQLite isolation: <https://www.sqlite.org/isolation.html>
- SQLite WAL: <https://www.sqlite.org/wal.html>
- SQLite foreign keys: <https://www.sqlite.org/foreignkeys.html>
- SQLite transactions: <https://www.sqlite.org/lang_transaction.html>
