# DDTank41 研究進度地圖

此分支提供獨立的 RWD 研究文件地圖，方便瀏覽原始逆向研究與 Nuxt.js + SQLite 平行重構的工作範圍、文件入口及狀態。

## 開啟方式
- GitHub Pages 啟用後，網站入口為 repository 的 Pages URL。
- 尚未啟用 Pages 時，可直接使用任何靜態 HTTP server 預覽 index.html。

## 分支與資料來源
- 本網站只放在 map 分支，不回寫 AI-KNOWLEDGE、Re-DDT 或 main。
- 研究內容與證據以 AI-KNOWLEDGE 文件為準；網站資料由 progress.js 維護。
- 每次更新研究狀態，先更新 AI-KNOWLEDGE 的研究文件，再更新 progress.js。
- 狀態標籤描述研究文件狀態，不代表系統功能完成或可部署。

## RWD 與互動
- 桌面：雙研究軌道並列。
- 平板／手機：單欄堆疊。
- 支援關鍵字搜尋及研究路線篩選。
- 不使用推估百分比；以持續追查、初步分析、提案草案、待展開、文件已建立等明確狀態呈現。

## GitHub Pages
到 Settings → Pages，將 Source 設為 GitHub Actions。之後推送 map 分支會觸發 .github/workflows/pages.yml 部署。首次啟用可能需要 repository 管理權限。

## 維護
1. 更新 AI-KNOWLEDGE 的對應證據文件。
2. 檢查節點狀態是否有直接文件依據。
3. 更新 progress.js 的 updated 日期、摘要、狀態及文件 URL。
4. 檢查桌面與窄螢幕版面，避免把文件存在誤標為分析完成。