# GitHub Codespaces 測試環境

此環境只供 DDT-For-JS 開發及測試，不是正式玩家服務。

## 建立 Codespace

1. 在 GitHub 開啟 KaraChicken/DDTank41。
2. 切換到 `DDT-For-JS` 分支。
3. 點選 Code → Codespaces → Create codespace on DDT-For-JS。
4. Codespaces 會依據根目錄的 `.devcontainer/devcontainer.json` 使用 Node.js 22 開發容器、安裝 Nuxt 相依套件，並啟動 Nuxt 開發伺服器。
5. 開啟自動轉發的 3000 埠。該埠預設為 Private，只有獲授權的使用者可以存取。

若伺服器沒有自動啟動，可在 Codespaces 終端機執行：

    cd Nuxt
    npm run dev:codespaces

## 測試端點

- `/`：繁體中文登入／註冊頁面。
- `/api/health`：檢查 Nitro 與 SQLite 是否可用。
- `/api/v1/auth/register`：建立測試帳號並建立登入 Session。
- `/api/v1/auth/login`：以帳號或電子郵件登入。
- `/api/v1/auth/me`：讀取目前 Session 的帳號。
- `/api/v1/auth/logout`：撤銷目前 Session。

SQLite 測試資料預設位於 `Nuxt/.data/ddtank.sqlite`，此目錄已加入 Git 忽略清單，不會被提交。請勿在測試帳號使用真實密碼，也不要把資料庫檔案或憑證提交到 Git。

## 資料與生命週期

Codespaces 停止後，開發伺服器不再對外提供服務；重新啟動後可再次啟動伺服器。刪除 Codespace 會刪除其工作環境及其中未另行備份的 SQLite 測試資料。重要測試資料應在刪除 Codespace 前自行備份。

## 功能邊界

這一階段建立的是 Nuxt 新系統的網站帳號與 Session 測試垂直切片，使用 SQLite、scrypt 密碼雜湊及 HttpOnly Cookie。它尚未完成與舊版 DDTank Membership、Player、Center.Server／Flash 登入協議的相容整合；不能把網站帳號註冊成功等同於舊遊戲角色已建立或能進入遊戲。

Codespaces 是開發測試環境，不保證持續在線，也不作為正式玩家 API 主機。GitHub Pages 仍只負責靜態網站輸出。
