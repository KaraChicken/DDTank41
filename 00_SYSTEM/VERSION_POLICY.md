# Version Policy

## Source baseline
- Repository: KaraChicken/DDTank41
- Source branch: Re-DDT
- Baseline commit: 7fcb55290e4c7aabd6887d3c1ccd2621b5080924

## Required metadata
每次掃描、索引生成及語意分析應記錄：
- repository
- source_branch
- source_commit
- scanned_at（ISO-8601）
- scanner_version（若適用）
- content_hash（適用時）
- status

## Update policy
若 Re-DDT 的 HEAD 與記錄的 source_commit 不同，先比較差異，再決定增量更新範圍。不可默認舊索引仍然有效。
