# Start Here

## 專案
DDTank41 — KaraChicken/DDTank41

## 工作分支與資料邊界
- 原始程式碼來源：Re-DDT（唯讀）。
- 研究文件：AI-KNOWLEDGE。
- 研究地圖網站：map 分支（只存網站程式、靜態呈現資料及部署資產；不存放研究文件，也不是證據來源）。
- main：保持不動。

## 研究進度同步流程
1. 先在 AI-KNOWLEDGE 更新研究文件，保留來源、證據及已證實／推論／未知區分。
2. 確認文件內容與狀態正確後，再更新 map 分支的 progress.js 及必要網站介面。
3. 檢查地圖摘要、狀態及連結均可回溯至 AI-KNOWLEDGE；不得讓地圖超前文件。
4. map 分支只保留網站資產，不複製研究文件或索引。

## 目前來源基準
- Commit: 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

## 建議閱讀順序
1. [知識庫入口](../README.md)：了解本分支規則。
2. [系統總覽](../00_SYSTEM/SYSTEM_OVERVIEW.md)：掌握專案範圍。
3. [目前研究狀態](CURRENT_STATE.md)：查看已完成、進行中及待查事項。
4. [專案索引](PROJECT_INDEX.md)：了解來源專案與檔案分布。
5. [模組索引](../03_MODULES/MODULE_INDEX.md)：依子系統深入研究。
6. 依任務查看對應證據文件及原始碼。

## 平行重構研究
Nuxt.js + SQLite 是獨立的平行研究線，請依序閱讀：
1. [前言](../05_NUXT_SQLITE/FOREWORD.md)
2. [目錄](../05_NUXT_SQLITE/TABLE_OF_CONTENTS.md)
3. [總體架構](../05_NUXT_SQLITE/README.md)
4. [資料模型](../05_NUXT_SQLITE/DATA_MODEL.md)
5. [遷移矩陣](../05_NUXT_SQLITE/MIGRATION_MATRIX.md)

## 研究紀律
- 區分已證實、合理推論、未知及新架構提案。
- 文件建立不等於研究完成；研究完成不等於實作已驗證。
- 不得將未讀取的原始碼或資料庫內容推定為已確認。
- 所有研究成果只提交至 AI-KNOWLEDGE；原始程式分支維持唯讀。
- 研究進度地圖只在 AI-KNOWLEDGE 文件確認後更新，且只作呈現用途。
