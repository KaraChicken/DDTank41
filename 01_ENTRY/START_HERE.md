# Start Here

## 專案
DDTank41 — KaraChicken/DDTank41

## 工作分支與資料邊界
- 原始程式碼來源：Re-DDT（唯讀）。
- 逆向研究文件：AI-KNOWLEDGE。
- Nuxt 主重構分支：DDT-For-JS；Nuxt 應用位於 Nuxt/。
- 靜態部署產物：dist（只存 Actions 產生的靜態檔案）。
- main：保持不動。
- 舊 map 分支的研究地圖已整合至 Nuxt 的 /map 路由，不再作為網站部署來源。

## 研究發現同步流程
1. 先在 AI-KNOWLEDGE 更新研究文件，保留來源、證據及已證實／推論／未知區分。
2. 確認文件後，在 DDT-For-JS 的 Nuxt/DEVELOPMENT_LOG.md 同步記錄研究進度、文件連結及對重構的影響。
3. 依需要更新 Nuxt 程式、測試或設計文件；開發日誌不得取代 AI-KNOWLEDGE 的證據。
4. 不再要求同步更新 map 分支；研究地圖資料由 Nuxt 應用維護，內容仍須回溯至 AI-KNOWLEDGE。

## 目前來源基準
- Commit: 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

## 建議閱讀順序
1. 知識庫入口 (../README.md)
2. 系統總覽 (../00_SYSTEM/SYSTEM_OVERVIEW.md)
3. 目前研究狀態 (CURRENT_STATE.md)
4. 專案索引 (PROJECT_INDEX.md)
5. 模組索引 (../03_MODULES/MODULE_INDEX.md)
6. 依任務查看對應證據文件及原始碼。

## Nuxt 重構
- DDT-For-JS 開發日誌：https://github.com/KaraChicken/DDTank41/blob/DDT-For-JS/Nuxt/DEVELOPMENT_LOG.md
- Nuxt 重構專案：https://github.com/KaraChicken/DDTank41/tree/DDT-For-JS/Nuxt
- 前言：../05_NUXT_SQLITE/FOREWORD.md
- 架構提案：../05_NUXT_SQLITE/README.md
- 資料模型：../05_NUXT_SQLITE/DATA_MODEL.md
- 遷移矩陣：../05_NUXT_SQLITE/MIGRATION_MATRIX.md

## 研究紀律
- 區分已證實、合理推論、未知及新架構提案。
- 文件建立不等於研究完成；程式碼提交不等於測試通過；測試通過不等於正式部署。
- 不得將未讀取的原始碼或資料庫內容推定為已確認。
- 研究文件只提交至 AI-KNOWLEDGE；Nuxt 實作與開發日誌只提交至 DDT-For-JS；dist 只存部署產物。
