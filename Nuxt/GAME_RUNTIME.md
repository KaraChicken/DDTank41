# Ruffle 遊戲執行環境

Nuxt 負責會員登入與遊戲入口；原版遊戲仍由 `Source Flash/FlashSV1/Loading.swf` 執行。Ruffle 只負責播放 SWF，不改寫 ActionScript 遊戲本體。

## 遊戲入口流程

1. 會員透過 Nuxt 登入，伺服器驗證 SQLite 會員 Session。
2. `POST /api/v1/game/launch` 產生一次性的 GUID 臨時密碼，使用舊系統 `CreateLogin.aspx` 所需的六段簽章格式呼叫遊戲登入服務。
3. 遊戲登入服務接受後，Nuxt 將 `user`、臨時 `key`、遊戲設定 XML URL 及 Ruffle socket proxy 清單交給瀏覽器。
4. Ruffle 載入 `Loading.swf`。SWF 自行執行角色清單、角色建立（暱稱／性別）、HTTP 登入及 TCP 遊戲登入流程。
5. Ruffle 的 `socketProxy` 將瀏覽器 WebSocket 轉送至允許清單中的遊戲 TCP 主機。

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

`NUXT_GAME_SOCKET_TARGETS` 範例：

```json
[
  { "id": "game-1", "host": "實際遊戲伺服器 IP", "port": 9500 }
]
```

host/port 必須與 SWF 從舊系統 ServerList 取得的值完全相同。id 是 proxy 內部識別碼，可自行命名。不要把使用者提供的任意 host/port 直接轉成 TCP 連線；proxy 只允許這份伺服器端 allowlist。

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

GitHub Actions 會把 `Source Flash/FlashSV1` 的原始 SWF 與相依資源複製到 `Nuxt/public/flash`，並排除含舊 localhost 位址的原始 `config.xml`。CI 的遊戲登入測試使用 mock CreateLogin endpoint，只驗證簽章格式、Nuxt 憑證橋接及 socket proxy 設定產生；不代表已連上真實遊戲伺服器，也不代表已完成實機 Ruffle 相容性測試。

目前 `dist` GitHub Pages 工作流程仍是純靜態部署。GitHub Pages 不會執行 Nitro API、SQLite 或 WebSocket-to-TCP proxy。要讓會員登入與遊戲真正可用，Nuxt API、持久化 SQLite、以及 WebSocket proxy 必須部署在可執行 Node.js 的環境；Pages 只能作為靜態前端發佈目標。

`ServerList.ashx` 已開始由 Nitro route 接手，公開相容路徑為 `/ServerList.ashx`。Nuxt 透過內網 `NUXT_CENTER_WCF_URL` 呼叫仍在執行的 Center.Service BasicHttp endpoint，並輸出舊版 `<Result><Item ... /></Result>` 格式。這個 route 遷移了 Tank.Request 的 HTTP/XML handler；Center TCP/WCF host 仍是 live state source。
