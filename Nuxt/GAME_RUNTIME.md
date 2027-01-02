# Ruffle 遊戲執行環境

Nuxt 負責會員登入與遊戲入口；原版遊戲仍由 `Source Flash/FlashSV1/Loading.swf` 執行。Ruffle 只負責播放 SWF，不改寫 ActionScript 遊戲本體。

## 遊戲入口流程

1. 會員透過 Nuxt 登入，伺服器驗證 SQLite 會員 Session。
2. 在 `NUXT_GAME_LAUNCH_ENABLED=true` 且真實設定齊備時，`POST /api/v1/game/launch` 產生一次性 GUID 臨時密碼，依舊系統 `CreateLogin.aspx` 的六段簽章格式呼叫登入服務。
3. 登入服務接受後，Nuxt 才會將 `user`、臨時 `key`、遊戲設定 XML URL 及 Ruffle socket proxy 清單交給瀏覽器。CI 使用 mock endpoint；不代表已接通真實登入服務。
4. Ruffle 載入 `Loading.swf`。SWF 自行執行角色清單、角色建立（暱稱／性別）、HTTP 登入及 TCP 遊戲登入流程；完整真實流程尚未驗收。
5. Ruffle 的 `socketProxy` 將瀏覽器 WebSocket 轉送至允許清單中的遊戲 TCP 主機；proxy 與遊戲 TCP target 必須在部署環境可達。

## 伺服器環境變數

以下變數只設定在 Node/Nitro 伺服器環境，不可放進前端程式碼或提交到 Git。`NUXT_GAME_LAUNCH_ENABLED` 預設關閉。舊版角色清單依 username 取得，若新 SQLite 會員可任意註冊既有舊帳號名稱，會造成角色帳號冒用風險；未完成舊會員匯入、帳號綁定或名稱衝突檢查前，不可對真實舊遊戲資料庫開啟此旗標。CI 只在 mock 測試中設為 `true`。

| 變數 | 用途 |
| --- | --- |
| `NUXT_GAME_LAUNCH_ENABLED` | 遊戲入口總開關，預設 `false`；只有完成舊會員帳號遷移／綁定驗證後才可在真實環境啟用 |
| `NUXT_GAME_LOGIN_URL` | 舊系統 `Tank.Request/CreateLogin.aspx` 的完整網址 |
| `NUXT_GAME_LOGIN_KEY` | 舊系統 `LoginKey`，只供伺服器產生登入簽章 |
| `NUXT_GAME_CONFIG_URL` | 可由瀏覽器讀取的遊戲 `config.xml` 完整網址 |
| `NUXT_GAME_SWF_URL` | 可選；預設使用 Nuxt baseURL 下的 `flash/Loading.swf` |
| `NUXT_GAME_SOCKET_PROXY_PUBLIC_URL` | 瀏覽器可連線的 WebSocket proxy base URL，例如 `wss://<codespace>-3001.app.github.dev` |
| `NUXT_GAME_SOCKET_PROXY_SECRET` | Nuxt API 與 TCP proxy 共用的 HMAC secret（proxy ticket 有效期 8 小時） |
| `NUXT_GAME_SOCKET_TARGETS` | 遊戲伺服器 TCP allowlist，JSON array，格式見下方 |
| `NUXT_GAME_SOCKET_ALLOWED_ORIGINS` | 允許連線至 proxy 的前端 Origin，以逗號分隔 |
| `NUXT_GAME_SOCKET_PORT` | Proxy 監聽埠，預設 `3001` |
| `NUXT_GAME_SOCKET_HOST` | Proxy 監聽介面，預設 `0.0.0.0` |
| `NUXT_CENTER_WCF_URL` | Center.Service 的 BasicHttp `CenterService` endpoint；Nitro 以它讀取 live ServerList，例如 `http://127.0.0.1:2008/CenterService/` |
| `NUXT_CENTER_TCP_HOST` | 新版 Node Center peer listener 的 bind host；預設 `127.0.0.1` |
| `NUXT_CENTER_TCP_PORT` | 新版 Node Center peer listener 的 TCP port；預設 `9202` |
| `NUXT_CENTER_TCP_CATALOG_PORT` | Node Center loopback server catalog HTTP port；預設 `9203` |
| `NUXT_CENTER_TCP_CATALOG_URL` | Nitro 讀取 Node Center live server registry 的內部 URL；例如 `http://127.0.0.1:9203/internal/servers`。Node peer 尚未切換前保持空白，設定後 `/ServerList.ashx` 優先使用它 |
| `NUXT_CENTER_AAS_ENABLED` | Node Center 啟動時的 AAS 開關初始值；預設 `false` |
| `NUXT_CENTER_DAILY_AWARD_ENABLED` | Node Center 啟動時的每日獎勵開關初始值；預設 `true` |
| `NUXT_CENTER_LOGIN_LAPSE_INTERVAL_MINUTES` | Center 未登入玩家記錄的掃描週期（分鐘）；預設 `1`，並沿用來源程式的過期門檻換算 |
| `NUXT_CENTER_SYSTEM_NOTICE_INTERVAL_MINUTES` | Center 隨機系統公告廣播週期（分鐘）；預設 `2` |
| `NUXT_CENTER_SYSTEM_NOTICES` | 系統公告文字的 JSON array；預設空陣列，未設定公告時不廣播 |
| `NUXT_CENTER_MACRO_DROPS` | MacroDrop JSON array，每項含整數 `id`, `time`, `count`；預設空陣列 |
| `NUXT_CENTER_TCP_SERVERS` | JSON array of server definitions plus server-side HMAC secret；每個 entry 需要 `id`, `name`, `ip`, `port`, `lowestLevel`, `mustLevel`, `total`, `secret`。每個 secret 至少 32 UTF-8 bytes，且不可提交真實值 |

新版 Center listener 可在 Nuxt 目錄以 `npm run center:tcp` 獨立啟動。它只接受 `CENTER_TCP_LISTENER.md` 定義的 Node HMAC extension；仍使用 legacy RSA packet `0` 的 C# peer 不可連到此 listener。部署前需提供伺服器端 `NUXT_CENTER_TCP_SERVERS`；不要把真實 peer secret 寫入 `.env.example` 或前端設定。loopback catalog endpoint 回傳 Node registry 的 server metadata/state/online，並提供本機 player、config-state、JSON operation 和 SOAP 1.1 CenterService endpoint。AAS／每日獎勵開關會保存至共享 `NUXT_DB_PATH` SQLite；未登入 player lapse timer 也已移植。系統公告 timer 會依 `NUXT_CENTER_SYSTEM_NOTICE_INTERVAL_MINUTES` 從 `NUXT_CENTER_SYSTEM_NOTICES` 隨機選一則廣播，清單空白時不發送。MacroDrop packet `178` 會扣減 `NUXT_CENTER_MACRO_DROPS` 設定的剩餘數量，並在所有已連線 peer 都回報後同步快照；每 5 分鐘累加一次計數，依來源規則每 12 次掃描恢復符合週期的項目。只有 Node peer 已切換並連入後，才設定 `NUXT_CENTER_TCP_CATALOG_URL` 讓 `/ServerList.ashx` 改讀此來源，未設定時仍走既有 WCF adapter。SOAP endpoint 尚未對生成的 .NET BasicHttp clients 做互通驗證。SQL-backed server list reload 仍回報失敗。SIGINT/SIGTERM 會停止接受新連線，等待既有 peer 最多 10 秒，之後關閉仍未中斷的 socket。

Game.Server 的 opt-in HMAC connector 讀取 `Road.Service/App.config` 的 `CenterPeerSecret`。只有非空且至少 32 UTF-8 bytes 才會啟用 Node 協定；空白時維持 legacy RSA。此值必須與 Node `NUXT_CENTER_TCP_SERVERS` 對應項目的 `secret` 完全一致，兩端都只放在伺服器端設定，且不得提交真實值。Node 回覆的 packet 244 會以該 secret 對 server ID/name 與當次 nonce 做 HMAC 回簽。現有 .NET BasicHttp callers 可把 CenterService endpoint 指向 `http://127.0.0.1:9203/CenterService/`；完成 .NET 契約互通檢查前保留舊 WCF endpoint 作回退。

`NUXT_GAME_SOCKET_TARGETS` 範例：

```json
[
  { "id": "game-1", "host": "實際遊戲伺服器 IP", "port": 9500 }
]
```

host/port 必須與 SWF 從舊系統 ServerList 取得的值完全相同。id 是 proxy 內部識別碼，可自行命名。不要把使用者提供的任意 host/port 直接轉成 TCP 連線；proxy 只允許這份伺服器端 allowlist。

## TypeScript 原生 Flash TCP 登入（進行中）

舊 SWF 的 Opcode 1 會直接連到 Game TCP listener。啟用下列設定後，Nitro 啟動時會先以 HMAC 向 Node Center peer 完成認證，再啟動加密 Game TCP listener。登入使用 SQLite 帳密或 `/api/v1/game/launch` 發出的單次票證與角色資料，向 Center 註冊玩家、取得 Opcode 3 核准，並回送舊協議 LOGIN success（Opcode 1）及 public player（Opcode 67）。直接模式會略過舊 `CreateLogin.aspx`，因此不需要 `NUXT_GAME_LOGIN_URL`／`NUXT_GAME_LOGIN_KEY`，只儲存票證 SHA-256，TCP 登入時原子性消耗，不能重放。

| 變數 | 用途 |
| --- | --- |
| `NUXT_GAME_TCP_ENABLED` | 設為 `true` 啟用直接 TypeScript 登入模式並啟動 Flash TCP listener；預設關閉 |
| `NUXT_GAME_TCP_HOST` | TCP bind host，預設 `0.0.0.0` |
| `NUXT_GAME_TCP_PORT` | Flash TCP listener port，必填 |
| `NUXT_GAME_SERVER_ID` | Center catalog 中對應的 server ID，必填 |
| `NUXT_GAME_SERVER_NAME` | Center catalog 中完全相同的 server name，必填 |
| `NUXT_GAME_RSA_PRIVATE_KEY_PATH` | 舊 SWF LOGIN RSA private key PEM 檔案路徑；或使用下方 PEM 環境變數 |
| `NUXT_GAME_RSA_PRIVATE_KEY` | RSA private key PEM 內容；不可提交到 Git |
| `NUXT_CENTER_TCP_HOST` | Node Center peer host |
| `NUXT_CENTER_TCP_PORT` | Node Center peer port |
| `NUXT_CENTER_PEER_SECRET` | 至少 32 UTF-8 bytes，必須與 Center catalog 該 server entry 的 `secret` 相同 |

Game Server 的 `serverId`／`serverName`／peer secret 必須與 `NUXT_CENTER_TCP_SERVERS` 對應項目一致。遊戲 SWF 的 TCP target 必須指向此 listener，或指向能轉送到此 listener 的 socket proxy target；不可只把瀏覽器 WebSocket proxy port 當成遊戲 TCP port。

**目前移植邊界：** RSA 解密、8-byte session key 切換、SQLite 帳密／角色查詢、封鎖帳號拒絕、Center HMAC peer、玩家註冊、Center login approval、在線／離線通知，以及 Opcode 1／67 初始回應已接線。完整 C# `GamePlayer.Login()` 的資料載入與後續初始化封包（背包／裝備、任務、好友、公會、寵物、活動、每日獎勵等）尚未全部移植；因此尚不能宣稱 Flash 已完成可玩登入。這個 listener 目前也不會把未實作的 Request 當成功處理。

## Codespaces 測試

在 Nuxt 目錄先複製範例環境檔並填入實際服務資訊（`.env` 已加入 Git 忽略清單）：

```bash
cp .env.example .env
# 編輯 .env，填入真實服務 URL、LoginKey、伺服器 host/port 與 Codespaces Origin
set -a
source .env
set +a
```

在 Nuxt 目錄安裝相依套件後，分別在兩個終端機啟動：

```bash
npm run dev:codespaces
npm run game:socket-proxy
```

將 Nuxt 開發埠 3000 與 WebSocket proxy 埠 3001 Forward。Proxy 的 3001 埠必須能讓瀏覽器建立 WebSocket 連線；將實際 Nuxt 前端 Origin 填入 `NUXT_GAME_SOCKET_ALLOWED_ORIGINS`，並將 3001 的公開 WebSocket URL 填入 `NUXT_GAME_SOCKET_PROXY_PUBLIC_URL`。

遊戲設定 XML 必須使用實際可用的資源、Request API、登入及伺服器清單網址。Repository 中的 Flash config 範例含有 localhost 開發位址，不能直接當成可用的正式設定檔。

## CI 與部署界線

Nuxt 的 `predev`、`predev:codespaces`、`prebuild` 與 `pregenerate` lifecycle scripts 會先執行 `scripts/copy-flash-assets.mjs`，將 `Source Flash/FlashSV1` 的 SWF 與相依資源複製到 `Nuxt/public/flash`。複製時排除含舊 localhost 位址的根目錄 `config.xml`、備份設定檔及 `.bak` 檔；正式設定必須由伺服器端 `NUXT_GAME_CONFIG_URL` 指向有效設定。`Nuxt/scripts/audit-flash-ui-assets.mjs` 可稽核 `xml.png` ZIP 中所有 UI 模組 `source` 引用；部分 Spain 目的路徑已補入本倉庫 Vietnam 同名資產，`inviteFriends.swf` 則已由程序化資源重建並通過匯出結構稽核。跨語系候選仍須逐模組做版本與 Ruffle 相容性驗證，不能把路徑存在視為功能驗收。`npm run preview` 使用 build/generate 已產生的輸出，不會重新複製。CI 的遊戲登入測試使用 mock CreateLogin endpoint，只驗證簽章格式、Nuxt 憑證橋接及 socket proxy 設定產生；不代表已連上真實遊戲伺服器，也不代表已完成實機 Ruffle 相容性測試。

目前 `dist` GitHub Pages 工作流程仍是純靜態部署。GitHub Pages 不會執行 Nitro API、SQLite 或 WebSocket-to-TCP proxy。要讓會員登入與遊戲真正可用，Nuxt API、持久化 SQLite、以及 WebSocket proxy 必須部署在可執行 Node.js 的環境；Pages 只能作為靜態前端發佈目標。

`ServerList.ashx` 已開始由 Nitro route 接手，公開相容路徑為 `/ServerList.ashx`。Nuxt 透過內網 `NUXT_CENTER_WCF_URL` 呼叫仍在執行的 Center.Service BasicHttp endpoint，並輸出舊版 `<Result><Item ... /></Result>` 格式。這個 route 遷移了 Tank.Request 的 HTTP/XML handler；Center TCP/WCF host 仍是 live state source。
