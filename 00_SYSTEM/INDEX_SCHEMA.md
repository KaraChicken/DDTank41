# Index Schema

## File index record
建議欄位：
- path：倉庫相對路徑
- module：模組識別碼；未確認時為 null
- language：由掃描器辨識的語言
- role：經分析確認的職責；未分析時為 null
- symbols：可靜態辨識的類別、函式等符號
- imports：可靜態辨識的匯入
- dependencies：有證據支持的依賴
- content_hash：來源內容雜湊
- source_commit：分析所對應的來源 Commit
- status：知識狀態

## Evidence
語意結論應記錄 source_path、symbol 或 line_range。動態呼叫、反射、事件派發等靜態分析無法確認的關係，必須標記不確定性。
