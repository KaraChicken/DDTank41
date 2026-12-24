# Launcher PHP API 與桌面 Launcher 初步追查

來源基準：`KaraChicken/DDTank41` / `Re-DDT` / `7fcb55290e4c7aabd6887d3c1ccd2621b5080924`

> 本文件記錄來源碼可直接確認的行為。尚未取得正式部署、Web server、實際資料庫或支付商設定，不能將 source-level finding 等同已證實的線上事故。
>
> 安全注意：來源設定檔包含可用於連線或驗證的敏感設定值。本文件不複製其內容；任何實際部署若曾使用 repo 中的值，應視為已暴露並輪替。

## 1. PHP API 組成

`Source Launcher/api/composer.json` 顯示這是一個 Composer PHP project，依賴 Illuminate Database、Events、Validation、Carbon 與 Ramsey UUID。根目錄可見 13 個 endpoint 檔案：

- `login.php`
- `register.php`
- `loadchars.php`
- `playgame.php`
- `getcash.php`
- `changepassword.php`
- `forgotpass.php`
- `exchange.php`
- `recharge.php`
- `chargecallback.php`
- `rechargemomo.php`
- `rechargelogs.php`
- `posterror.php`

另有 bootstrap／共用檔案：`autoload.php`、`config.php`、`global.php`、`class.account.php`、`function.soap.php)，以及 `models/`。

### 1.1 Bootstrap 與資料庫

- `autoload.php` 呼叫 `session_start()`，載入 Composer autoload、`config.php`、`global.php)，再以 glob 載入 `models/*.php`。
- `global.php` 建立 Illuminate Database Capsule，將預設 connection driver 設為 SQL Server（`sqlsrv`），再將 Capsule 設為 global 並啟用 Eloquent。
- 額外的 global/game connection 設定區塊在該檔案中被註解，不能認定當前 endpoint 同時使用多個 Eloquent connection。
- Model 對應可見 `Mem_Account`、`Server_List`、`Mem_History`、`Log_Card`、`Log_Momo`、`Config_Charge`。
- `config.php` 含資料庫與第三方服務設定；敏感值不在本文件重述。其存在於 repo 的事實已證實，但是否與正式環境相同未知。

## 2. Endpoint 行為

### 2.1 login.php

- 驗證 POST 的 `u`、`p` 格式。
- 將輸入密碼轉成 uppercase MD5，查詢 `Mem_Account.Email` 與 `Password`。
- 成功後讀取 `Server_List` 中 `IsActive=1` 的伺服器，產生 XML，包含 `Play`、`List`、`Config`。
- 回傳格式由桌面 Launcher `ServerConfig.Init` 解析，故 XML 節點名稱與屬性是既有 client contract。
- 本方法中未見與 `IsBan` 等狀態欄位的直接比對；需再確認資料庫 view、model scope 或其他中介行為（目前 model 為一般 Eloquent model）。

### 2.2 register.php

- 從 POST 的 base64 token 解碼後切分欄位，再驗證 username、password、phone、IP。
- 以帳號與電話檢查重複，新增 `Mem_Account`。
- 密碼以 uppercase MD5 寫入。
- 來源碼直接可證明舊註冊格式與密碼 scheme；不代表新系統應沿用。

### 2.3 loadchars.php

- 再次以會員帳密驗證，查詢指定 Server_List row。
- 使用該 row 的 Host／Database／Username／Password 建立 SQL Server 連線。
- 查詢遊戲資料庫 `Sys_Users_Detail`，條件為 `IsExist=1` 且 `UserName` 符合會員名。
- 回傳以 pipe delimiter 組合的角色資料。
- 這是明確的跨資料庫讀取路徑：Launcher API 以會員 DB 驗證，再以 Server_List 中的連線資訊直連各遊戲 DB。
- 未確認 Server_List 憑證的實際儲存保護、Web process ACL、SQL 權限最小化與部署網路隔離。

### 2.4 playgame.php

- 驗證會員帳密並讀取 Server_List。
- 產生 UUID key 與 Unix timestamp。
- 呼叫目標伺服器的 `CreateLogin.aspx`，將帳號、key、timestamp 與依設定 key 計算的 MD5 簽章組合成 query string。
- 若回應符合預期，回傳 Flash `Loading.swf` URL，包含 user、key、version、random 與 config URL。
- 此鏈路必須與 `Tank.Request/CreateLogin.aspx.cs`、Center credential staging 及 Game login handler 逐欄位比對；不能單靠 PHP method 宣稱票證具備一次性或重放保護。

### 2.5 getcash.php

- 以會員帳密驗證後回傳 `VipLevel` 與 `Money`。
- 新系統不應將內部帳務欄位直接暴露給未授權 caller；需明確定義角色、session、rate limit 與回應最小化。

### 2.6 changepassword.php / forgotpass.php

- `changepassword.php` 由 base64 token 取出 username、舊密碼、新密碼，舊密碼以 uppercase MD5 比對，更新欄位亦為 uppercase MD5。
- `forgotpass.php` 以帳號與電話比對後，直接將密碼重設為固定字串，再以 uppercase MD5 儲存，並在回應中回傳該固定密碼。
- 固定密碼重設是已確認的高風險設計；新系統不得照搬。需改為具 expiry、single-use、rate limit、稽核的重設 token 或驗證碼流程。

### 2.7 recharge.php / chargecallback.php

- `recharge.php` 驗證帳密、卡片資料與金額，向第三方卡片服務發送 request，並依 provider 回應建立卡片記錄、更新會員平台餘額及 VIP 欄位。
- 來源中支付商 cURL 呼叫關閉 TLS peer／host verification 的設定可見；需以正式 endpoint 和部署環境確認實際暴露範圍。
- `chargecallback.php` 驗證 callback signature，但來源存在額外固定字串可直接通過該簽章比較的分支。
- callback 依 request id、卡號／序號與 pending status 查找卡片記錄，再增加會員餘額、更新 VIP 資訊與卡片狀態。
- 來源中未見以單一 DB transaction 包住「callback event、會員餘額、ledger、卡片狀態」的完整原子交易；需深入 `class.account.php` 方法確認各操作的交易語義。
- callback 的特殊 bypass 分支屬已證實 source-level defect candidate；正式環境是否可觸達、是否被利用未知。新系統必須完全移除 bypass，使用 provider 正式簽章規格與 constant-time comparison，並以 provider transaction ID 做唯一冪等。

### 2.8 rechargemomo.php

- 驗證會員帳密及交易 ID。
- 查詢外部 MoMo API，依交易 ID、交易方向、時間與轉帳備註比對，再更新會員餘額、記錄與 VIP 資訊。
- cURL 設定可見關閉 TLS peer／host verification。
- 交易是否已使用以應用層查詢作為防重線索；必須再確認唯一索引、併發 callback／request 下是否會重複入帳。

### 2.9 exchange.php

- 驗證會員帳密、server ID、user ID、轉點數量等輸入。
- 讀取指定遊戲服並直接連線 SQL Server，查詢玩家狀態。
- 先扣會員平台餘額，再透過 SOAP/WCF 呼叫 Center 的 ChargeMoney，將平台餘額兌換為遊戲幣。
- 這是跨 DB + WCF 的分散式副作用，不具備單一 SQL transaction 可涵蓋兩端的保證；需追蹤失敗補償、重試與對帳。新系統應使用 order／ledger／outbox／idempotent fulfillment，而非直接複製現有順序。

### 2.10 rechargelogs.php / posterror.php

- `rechargelogs.php` 以會員帳密查詢該 UserID 的卡片記錄，回傳分頁 JSON。
- `posterror.php` base64 decode POST 欄位並 append 寫入以日期命名的本機檔案；目前已檢視程式碼未見明確大小限制、結構化欄位驗證或敏感資訊遮罩。需再檢查 Web server 權限與 log rotation。

## 3. 桌面 Launcher 呼叫端

### 3.1 Login.cs / ServerConfig.cs

- `Launcher.Forms.Login` 將帳號、密碼等資料 POST 至 `DDTStaticFunc.LoginUrl`。
- 登入成功後由 `ServerConfig.Init` 解析 XML；解析器讀取 `Play`、`List`、`Slide`、`Config`、`Update` 節點。
- ServerConfig 會將伺服器清單、圖片、版本、站名、帳號資訊 URL、支付 URL、支援 URL、日誌 URL、遊戲模式、轉點比例及部分支付顯示資訊寫入 static state。
- 舊 XML response 是 Launcher 相容契約；新 API 可採 JSON，但若舊 Launcher 尚存，需保留 adapter/facade。

### 3.2 LoginMgr.cs

- 登入狀態、使用者名稱及密碼存於 static fields。
- Saved account dictionary 以 JSON 序列化，再以內嵌資源中的 local key 經 RC4 加密後寫入本機檔案。
- 這是可逆加密而非 password hashing；若本機資源與演算法可取得，不能將其視為安全的密碼保護。
- 新 Launcher 不應保存明文密碼或以可逆靜態 key 加密密碼；優先使用 OS credential vault，或改為短期 refresh/session token 並提供撤銷機制。

### 3.3 ControlMgr.cs

- `Request`、`PostString`、`Post` 等方法設置全域 `ServerCertificateValidationCallback`，回傳值對憑證驗證錯誤一律接受。
- 此為來源可證實的 TLS server certificate validation bypass；實際受影響的 endpoint 需逐一追蹤 URL 來源與呼叫者。
- 新客戶端必須恢復正常憑證鏈與 hostname 驗證；若需 pinning，需有憑證輪替及備援策略。

## 4. 新 Nuxt／SQLite 路線的直接設計輸入

1. 舊 Launcher API 不只是 login endpoint，至少包含 account、server catalog、character query、launch、payment、exchange、logs、error reporting。
2. `Server_List` 同時承載展示資料與遊戲 DB 連線資訊；新系統應拆成公開 server catalog 與 server-side secret configuration。
3. `playgame.php` 與 CreateLogin 的票證鏈是獨立契約，不應把一般 session cookie 直接當成遊戲登入 ticket。
4. 會員餘額、遊戲幣與支付記錄分散在會員 DB、遊戲 DB、Center WCF；遷移前需定義唯一 ledger owner。
5. 舊 MD5、固定密碼 reset、支付 callback bypass、TLS 驗證停用及 Launcher 本機 RC4 密碼保存均不能照搬至新系統。
6. 角色查詢可先作唯讀 legacy adapter；支付／轉點／遊戲核心寫入不應作第一個遷移項目。

## 5. 未完成追查

- `class.account.php` 全部方法到 SQL table／transaction／SOAP 的 mapping。
- 每個桌面 Launcher 變體實際使用哪些 PHP endpoint，及 request 欄位／response parser。
- `DDTStaticFunc.LoginUrl`、`AccountInfoUrl`、`PayUrl` 等 URL 的完整設定來源。
- Server_List 欄位完整 DDL、憑證保護、資料更新來源及權限。
- `CreateLogin.aspx`、Center ticket staging、Game ticket consume 的完整狀態機。
- 支付商簽章規格、回呼重試策略、唯一交易 ID、退款及 chargeback。
- PHP Web server session cookie 設定、HTTPS、CSRF、CORS、rate limit 與部署 ACL。
- GameAdmin 的角色權限與管理操作是否會繞過 Launcher API 直接寫 SQL。

## 6. 結論

Launcher PHP API 是會員入口與遊戲啟動／金流的整合層，不只是靜態網站。它把會員 DB、各遊戲 DB、Center WCF、Flash URL 與第三方支付串接在一起。新系統應先拆分身分、伺服器目錄、遊戲票證、角色讀取、支付與管理稽核責任，並以 adapter 保留舊契約。任何支付、轉點或遊戲資料寫入切換，都必須在原研究線補齊 SQL／WCF 交易與副作用後才可規劃。
