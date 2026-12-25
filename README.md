# DDTank41 研究進度地圖網站

此分支只保存研究進度地圖網站本身所需的靜態網頁、呈現資料、部署設定及網站維護說明。研究文件與研究結論的唯一來源是 `AI-KNOWLEDGE`。

## 分支邊界
- 本分支只包含網站資產：`index.html`、`progress.js`、`README.md`、`.nojekyll` 與 `.github/workflows/pages.yml`。
- 不得在本分支存放研究文件、程式碼索引、資料庫匯出或其他研究資料副本。
- 本網站是呈現層，不是研究證據來源；不得自行建立、修正或推定研究結論。
- 不回寫 AI-KNOWLEDGE、Re-DDT 或 main。

## 固定同步流程
1. 先在 `AI-KNOWLEDGE` 更新對應研究文件，保留來源、證據及已證實／推論／未知區分。
2. 確認研究文件與狀態後，再更新本分支的 `progress.js` 及必要介面。
3. 每個節點的摘要、狀態與連結都必須能回溯至 AI-KNOWLEDGE；文件未確認前不得先更新地圖。
4. 更新後檢查桌面與窄螢幕呈現，並確認網站沒有超出研究文件的宣稱。

## 網站功能
- 桌面雙研究軌道並列；平板與手機單欄堆疊。
- 支援關鍵字搜尋及研究路線篩選。
- 不使用推估百分比，以明確狀態標籤呈現研究文件進度。
- `progress.js` 是網站呈現資料，不是研究資料庫。

## GitHub Pages
到 Settings → Pages，將 Source 設為 GitHub Actions。推送 map 分支會觸發 `.github/workflows/pages.yml`。Pages 是否已在 repository Settings 啟用，需以 GitHub 設定及 workflow 執行結果確認。

## 維護
修改網站資產前，先確認不會把研究文件或索引加入本分支。研究狀態變更一律依照上方固定同步流程處理。
