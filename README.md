# DDTank 4.1 — DDT-For-JS

本分支是 DDTank 4.1 的主要重構與實作分支。現階段以 **Nuxt 4、Node.js、TypeScript、SQLite** 為新平台基礎，原版 SWF 遊戲由 Ruffle 執行，不重寫遊戲本體。

## 從這裡開始

- [Nuxt 專案說明與本機啟動](Nuxt/README.md)
- [目前實作狀態與未完成項目](Nuxt/MIGRATION_MAP.md)
- [開發摘要](Nuxt/DEVELOPMENT_LOG.md)
- [Ruffle／SWF 執行環境](Nuxt/GAME_RUNTIME.md)
- [Codespaces 開發環境](Nuxt/CODESPACES.md)

## 目前邊界

- Nuxt/Nitro 負責網站、HTTP API 與 BFF。
- Node.js runtime 承接逐步移植的 TCP／遊戲服務能力。
- SQLite 是新系統持久化目標；現有 schema 仍是逐步建立中的新系統模型。
- 原版 SWF 是遊戲客戶端；Nuxt 不另做一套遊戲內 UI。
- `dist` 只發布靜態前端，不會執行 Nitro API、SQLite 或 TCP/WebSocket proxy。

**目前仍是分階段重構，不代表已可完整取代原版服務或直接提供完整遊戲。** 各功能的實作與驗證狀態以 [MIGRATION_MAP.md](Nuxt/MIGRATION_MAP.md) 為準。
