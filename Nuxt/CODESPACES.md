# GitHub Codespaces 測試環境

此環境只供 DDT-For-JS 開發及測試，不是正式玩家服務。

## 建立 Codespace

1. 在 GitHub 開啟 KaraChicken/DDTank41。
2. 切換到 `DDT-For-JS` 分支。
3. 點選 Code → Codespaces → Create codespace on DDT-For-JS。
4. Codespaces 會依據根目錄的 `.devcontainer/devcontainer.json` 使用 Node.js 22 開發容器、安裝 Nuxt 相依套件，並啟動 Nuxt 開發伺服器。埠 3000（網站）與 3001（遊戲 WebSocket proxy）會自動轉發，預設皆為 Private。
5. 開啟自動轉發的 3000 埠。該埠預設為 Private，只有獲授權的使用者可以存取。

若伺服器沒有自動啟動，可在 Codespaces 終端機執行：

    cd Nuxt
    npm run dev:codespaces

請先在 `Nuxt/` 複製 `.env.example` 為 `.env`，填妥實際遊戲服務設定。`.env` 已被 Git 忽略，不要把 LoginKey 或 proxy secret 提交到 repository。每個終端機啟動服務前先執行 `set -a; source .env; set +a`，再啟動對應服務。若 Codespaces 已自動啟動 Nuxt，填妥 `.env` 後需重新啟動 Nuxt 才會載入新設定。

遊戲 TCP proxy 需在第二個終端機啟動：

    cd Nuxt
    npm run game:socket-proxy

啟動前必須設定遊戲登入、遊戲 config.xml、TCP 目標 allowlist、WebSocket 公開網址、proxy HMAC secret 與允許的前端 Origin。遊戲測試時，請在 Codespaces Ports 面板將 3001 設為 Public，並把 3000 的實際 HTTPS Origin 加入 allowlist；3000 網站埠維持 Private。Proxy 同時要求短效 HMAC ticket 和 Origin allowlist。完整變數與格式見 [GAME_RUNTIME.md](GAME_RUNTIME.md)。
## 測試端點

- `/`：繁體中文登入／註冊頁面。
- `/api/health`：檢查 Nitro 與 SQLite 是否可用。
- `/api/v1/auth/register`：建立測試帳號並建立登入 Session。
- `/api/v1/auth/login`：以帳號或電子郵件登入。
- `/api/v1/auth/me`：讀取目前 Session 的帳號。
- `/api/v1/auth/logout`：撤銷目前 Session。
- `/game`：登入後的遊戲頁面，使用 Ruffle 載入原版 `Loading.swf`。
- `/api/v1/game/launch`：驗證網站 Session，向舊遊戲登入服務取得臨時遊戲憑證，並簽發有效期 8 小時的 socket proxy ticket。

SQLite 測試資料預設位於 `Nuxt/.data/ddtank.sqlite`，此目錄已加入 Git 忽略清單，不會被提交。請勿在測試帳號使用真實密碼，也不要把資料庫檔案或憑證提交到 Git。

## 資料與生命週期

Codespaces 停止後，開發伺服器不再對外提供服務；重新啟動後可再次啟動伺服器。刪除 Codespace 會刪除其工作環境及其中未另行備份的 SQLite 測試資料。重要測試資料應在刪除 Codespace 前自行備份。

## 功能邊界

Nuxt 已加入舊版 `CreateLogin.aspx` 六段簽章橋接、Ruffle 播放頁，以及將 WebSocket 轉送至 allowlist TCP 遊戲伺服器的 Node proxy。舊 C# 登入端也已修正簽章格式、臨時密碼大小寫與登入驗證。這些程式碼尚未以實際遊戲服務完成端對端驗收；必須先填妥 `GAME_RUNTIME.md` 所列的舊服務 URL、LoginKey、可用 config.xml、實際伺服器 IP／Port 及 Codespaces WebSocket URL。`NUXT_GAME_LAUNCH_ENABLED` 預設為 `false`；在確認舊會員帳號遷移／綁定規則前，不可對真實舊遊戲資料庫開啟，以免使用者註冊既有 username 後冒用舊角色。CI 只在 mock CreateLogin 與 TCP echo server 中暫時啟用此功能，不代表已連上真實遊戲或完成 Ruffle SWF 相容性測試。

Codespaces 是開發測試環境，不保證持續在線，也不作為正式玩家 API 主機。GitHub Pages 仍只負責靜態網站輸出。
