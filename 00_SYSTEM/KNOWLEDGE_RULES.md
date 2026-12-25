# Knowledge Rules

1. Source First：知識庫不得取代原始碼；發生衝突時，以記錄的來源 Commit 為準。
2. Evidence Required：分析結論須附來源檔案路徑、符號或行號等證據；無法確認者標記 ASSUMED。
3. No Fabrication：不得虛構模組、檔案、呼叫關係、API、資料表或測試結果。
4. Version Traceability：每次掃描與分析均記錄來源分支、Commit SHA、掃描時間及必要的內容雜湊。
5. Incremental First：優先依 Git 差異增量更新；遇到依賴關係不完整時擴大檢查範圍。
6. Stale Propagation：來源檔案變更時，將直接相關的分析標記為 STALE，直到重新檢查。
7. Separate Concerns：本分支只保存知識與工具，不複製專案原始碼。
8. Human Approval：重要架構決策及高風險修改須經人工確認。
9. Test Honesty：只有實際執行並取得結果的測試才能記錄為已通過。
10. Safe Writes：任何知識更新都不得修改 main 或 Re-DDT。
11. Progress Map Sync：研究成果先更新並確認 AI-KNOWLEDGE 文件，再同步更新 map 分支網站；map 僅保存網站資產與呈現資料，不得存放研究文件或獨立建立研究結論。
