# DDT-For-JS 開發日誌

本文件記錄 Nuxt 重構實作與研究進度摘要。原始系統研究結論仍以 AI-KNOWLEDGE 對應證據文件為準；本日誌不取代研究文件。

## 2026-12-25 — Nuxt 主線、研究地圖整合與靜態部署

### 分支與部署
- DDT-For-JS 從 main 建立，保留舊系統原始檔案，Nuxt 放在獨立 Nuxt/ 目錄。
- 建立 dist 分支作為 Nuxt 靜態輸出目的地。
- 新增 GitHub Actions workflow：推送 DDT-For-JS 的 Nuxt/** 或 workflow 變更時，安裝 Node.js 相依套件、執行 npm run generate，再將 Nuxt/.output/public 以原生 Git orphan commit 推送到 dist，避免依賴第三方部署 action。
- 部署是否成功須以 Actions run 結果及 dist 分支產物確認；GitHub Pages 亦需設定發布來源為 dist branch root。

### Nuxt 頁面與組件
- 建立 Nuxt 4 靜態網站骨架。
- 共用導覽列右上方新增「研究地圖」切換入口。
- 將原 map 分支的研究路線資料與地圖互動移植至 Nuxt /map 頁面。
- 地圖拆分為 MapStats、MapFilters、ResearchTrack、ResearchNode 元件；資料放在 app/data/researchMap.ts。
- 原 map 分支不再是此 Nuxt 網站的部署來源；整合後的網站由 DDT-For-JS 管理。

### 遷移邊界
- GameAdmin、Tank.Request、Tank.Flash 仍是後續遷移與相容性研究對象。
- 不將資料庫連線資訊或舊系統 secrets 放入 Nuxt client bundle。
- 不讓瀏覽器直接連接 SQL Server；資料存取須經 Nuxt server/API 或既有服務邊界。
- 目前尚未連接正式 API；Nuxt 靜態產生與 dist branch 推送已由 Actions 驗證成功，公開 Pages 網址仍待 repository Pages 設定確認。

## 2026-12-25 — Build 驗證修正

- 首輪 Nuxt generate 發現 Nuxt 4 專案缺少根目錄 tsconfig.json，已補上對 .nuxt/tsconfig.json 的延伸設定。
- 第二輪型別檢查指出研究地圖資料使用過窄的 const literal 型別，已改為明確的 ResearchMapData／ResearchTrackData／ResearchNodeData 結構。
- npm install 曾回報 21 項相依套件稽核警示（14 moderate、7 high）；目前尚未完成逐項 audit triage，不以忽略警示代表風險已解除。
- 後續 Actions run 已確認 generate 與 dist publish 成功；Pages 交由 GitHub Pages 的 dist branch publishing 設定處理。

## 2026-12-25 — Static build and dist publication verified

- Nuxt 4 static generation completed successfully after adding the root tsconfig.json and widening the research-map data types.
- GitHub Actions successfully pushed the generated static files to dist as an orphan deployment commit.
- Verified dist contains index.html, map/index.html, 404.html, and the _nuxt asset bundle.
- The separate GitHub Pages deployment job was rejected before its first step (no runner was assigned); the likely remaining gate is the repository Pages environment/deployment policy. To keep the build workflow deterministic, Pages deployment is now delegated to branch-based Pages publishing from dist.
- Required repository setting: Settings → Pages → Deploy from a branch → dist / (root). Until this is selected and Pages reports success, public-site publication is not claimed as complete.
