# DDT-For-JS 開發摘要

本文件只保留影響目前架構或功能狀態的重要里程碑。逐次 commit 已由 Git 歷史保存，不在此重複抄錄。最新狀態以 [MIGRATION_MAP.md](MIGRATION_MAP.md) 為準。

## 架構建立

- 建立 Nuxt 4／Nitro 網站與 API 基礎，並將研究地圖整合至 `/map`。
- 建立 SQLite server-side repository 與版本化 migrations；資料庫只由 Nitro／Node server 存取。
- 建立 GitHub Actions 靜態產生與 `dist` 發布流程。此流程不部署 Nitro、SQLite 或 TCP runtime。
- 確立原版 SWF 由 Ruffle 執行，Nuxt 不重寫遊戲本體。

## 帳號與登入相容

- 建立 SQLite account/session 基礎及 legacy identity link schema。
- 建立舊 CreateLogin 憑證格式橋接。
- 建立 LoginSelectList XML 相容路由，逐步補齊欄位序列化、Sex 型別、IsFirst 分支、空暱稱與 session 綁定。
- 已有 mock endpoint 與 HTTP/XML regression tests；真實舊端登入服務、舊資料庫及完整瀏覽器登入尚未驗收。

## Node 遊戲服務移植

- 建立共用 TCP framing 與 WebSocket-to-TCP proxy 基礎。
- Center 已有新 HMAC peer authentication、TCP listener、server/player registry、部分 runtime config 與業務 adapter。
- Fighting 已有部分 queue／room registry；Road 已有部分 login session；Game 已有部分物理、地形及 domain logic。
- 這些是分段實作，不代表四大服務已完整替換舊 C# runtime，也不代表新協定已與舊端 wire-compatible。

## SWF 與資產處理

- 建立 Flash 資產 staging、UI XML ZIP 引用稽核及 SWF binary export audit。
- 追查 Loading.swf 的角色清單與啟動分支，並補強 LoginSelectList 相容路由。
- 修復部分 Spain/Vietnam 資源路徑；inviteFriends.swf 以程序化資源重建，CI 驗證匯出結構。
- Ruffle headless 測試已納入近期 CI 工作。視覺、互動及真實遊戲流程仍須在瀏覽器驗收；程序化素材不等於原版美術復原。

## 驗證原則

- 以實際 workflow log、測試程式、程式碼及可重現步驟作為證據。
- 不把 typecheck/build 通過等同於整體功能完成。
- 不把 mock 登入通過等同於真實登入成功。
- 不把 SWF 結構正確等同於 Ruffle 互動正常。
- 不把新 Node runtime 的測試通過等同於舊 C# 協定 parity。

詳細實作脈絡請查 Git commit；功能現況請查 [MIGRATION_MAP.md](MIGRATION_MAP.md)，不要在本文件追加逐日流水帳。
