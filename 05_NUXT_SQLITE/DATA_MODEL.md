# Nuxt.js + SQLite 資料模型草案

## 前言

本文件屬於 DDTank 4.1 重建工作的**平行重構研究線**：在持續進行原始系統逆向分析的同時，獨立研究以 Nuxt.js、TypeScript 與 SQLite 建立新 Web／API 控制面的可行架構。這條路線的目的，是探索可逐步替代或承接 Launcher、帳號入口、管理介面等周邊功能的現代化方案；它不是原始系統還原工作的替代品，也不代表新系統已經實作或部署。

兩條研究線必須維持清楚邊界：原始研究線記錄舊系統在程式碼與資料庫證據中**實際如何運作**；本平行研究線提出新系統**可以如何設計與遷移**。舊系統的已證實行為、推論與未知事項，不得被新架構提案覆蓋；新方案也不得被描述成既有功能或已驗證的相容實作。

本路線的研究文件集中於 AI-KNOWLEDGE/05_NUXT_SQLITE/，只提交至 AI-KNOWLEDGE 分支；Re-DDT 與 main 保持唯讀。任何與舊系統的整合，都必須先有可追溯的呼叫契約、資料欄位映射、權威資料來源、交易語義及測試證據。在完成安全性、一致性、相容性與回滾驗收前，不得接管正式帳號、遊戲經濟資料或支付入帳，也不得對新舊系統任意雙寫。

本文件中的技術選擇、資料模型及遷移順序均屬研究草案；凡尚未經程式實作、整合測試或部署驗證者，均應視為待驗證提案。


> 狀態：概念 schema；不是舊 DDTank SQL schema 的還原，也尚未經 migration／負載測試。
> 對應路線：`05_NUXT_SQLITE`

## 1. 設計規則

- 所有新系統資料表使用 snake_case。
- 主鍵使用整數或 UUID；跨系統識別碼必須保留 source namespace，不能假設舊 UserID 在所有遊戲服全域唯一。
- 時間一律 UTC Unix milliseconds 或 RFC 3339 UTC，選定後全系統一致；建議 DB 使用 INTEGER Unix milliseconds。
- 金額以最小貨幣單位 INTEGER 儲存，不用 REAL／浮點。
- 密碼只保存 password hash、scheme、參數版本；不保存明文或可逆密碼。
- 外部支付 callback、登入 ticket、session 只保存 token hash 或必要摘要。
- 重要狀態變更必須有 created_at、updated_at、version 或事件紀錄。
- 所有外鍵 connection 初始化時啟用 `PRAGMA foreign_keys=ON`。
- 每個 table 的刪除策略明確：帳號、支付、ledger、audit 不應任意 cascade delete。
- 遊戲核心資料尚未決定是否搬遷，故不在此草案定義完整玩家／物品 schema。

## 2. 第一批資料表

### accounts

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| username_norm | TEXT | NOT NULL UNIQUE，正規化後登入名 |
| email | TEXT | 可空；若可登入則需唯一策略 |
| status | TEXT | NOT NULL，active／locked／banned／pending |
| created_at | INTEGER | NOT NULL |
| updated_at | INTEGER | NOT NULL |
| legacy_member_id | TEXT | 可空；保留來源系統與 ID 的 mapping key |

### password_credentials

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| account_id | INTEGER | PRIMARY KEY，FK accounts |
| password_hash | TEXT | NOT NULL |
| hash_scheme | TEXT | NOT NULL，例如 argon2id |
| hash_version | INTEGER | NOT NULL |
| changed_at | INTEGER | NOT NULL |
| must_reset | INTEGER | NOT NULL DEFAULT 0 |

不得在此表保存舊 MD5 與新 hash 的明文對照。若需相容舊 MD5，應由獨立 legacy adapter 在登入瞬間驗證，成功後轉成新 hash，並設置遷移期限。

### sessions

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| account_id | INTEGER | NOT NULL FK accounts |
| token_hash | TEXT | NOT NULL UNIQUE |
| created_at | INTEGER | NOT NULL |
| expires_at | INTEGER | NOT NULL |
| revoked_at | INTEGER | 可空 |
| last_seen_at | INTEGER | NOT NULL |

瀏覽器只收到高熵隨機 session token；DB 只存其 hash。每次 request 需檢查 expiry、revocation、帳號狀態。

### game_servers

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| server_code | TEXT | NOT NULL UNIQUE |
| display_name | TEXT | NOT NULL |
| status | TEXT | NOT NULL |
| legacy_server_id | TEXT | 可空，來源系統 ID |
| launch_config_json | TEXT | 可空；僅存非秘密設定 |
| created_at | INTEGER | NOT NULL |
| updated_at | INTEGER | NOT NULL |

DB 不保存遊戲服 SQL 密碼、WCF secret、RSA private key 或其他 deployment secrets。

### character_links

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| account_id | INTEGER | NOT NULL FK accounts |
| game_server_id | INTEGER | NOT NULL FK game_servers |
| legacy_character_id | TEXT | NOT NULL |
| nickname | TEXT | 可空 |
| observed_at | INTEGER | NOT NULL |
| sync_state | TEXT | NOT NULL |

唯一鍵建議為 `(game_server_id, legacy_character_id)`；不能只用角色 ID 當全域唯一值。

### game_launch_tickets

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| ticket_hash | TEXT | NOT NULL UNIQUE |
| account_id | INTEGER | NOT NULL FK accounts |
| game_server_id | INTEGER | NOT NULL FK game_servers |
| expires_at | INTEGER | NOT NULL |
| consumed_at | INTEGER | 可空 |
| created_at | INTEGER | NOT NULL |
| request_id | TEXT | NOT NULL UNIQUE |

票證必須高熵、短效、一次性；消耗操作需在單一交易內完成條件更新，避免重放。若舊客戶端不能使用新票證格式，需經 adapter 轉換並保留既有相容性。

### payment_orders

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| order_no | TEXT | NOT NULL UNIQUE |
| account_id | INTEGER | NOT NULL FK accounts |
| provider | TEXT | NOT NULL |
| provider_transaction_id | TEXT | 可空，成功後唯一 |
| amount_minor | INTEGER | NOT NULL CHECK(amount_minor > 0) |
| currency | TEXT | NOT NULL |
| status | TEXT | NOT NULL |
| idempotency_key | TEXT | NOT NULL UNIQUE |
| created_at | INTEGER | NOT NULL |
| updated_at | INTEGER | NOT NULL |

### payment_events

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| provider | TEXT | NOT NULL |
| provider_event_id | TEXT | NOT NULL |
| order_id | INTEGER | 可空 FK payment_orders |
| signature_valid | INTEGER | NOT NULL |
| event_type | TEXT | NOT NULL |
| payload_redacted | TEXT | NOT NULL；遮罩後的必要欄位 |
| received_at | INTEGER | NOT NULL |
| processed_at | INTEGER | 可空 |
| result | TEXT | NOT NULL |

唯一鍵建議 `(provider, provider_event_id)`。不得保存完整卡密、API secret 或不必要的個資。

### wallet_ledger

| 欄位 | 型別 | 約束／用途 |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| account_id | INTEGER | NOT NULL FK accounts |
| order_id | INTEGER | 可空 FK payment_orders |
| entry_type | TEXT | NOT NULL |
| amount_minor | INTEGER | NOT NULL；正負方向明確 |
| currency | TEXT | NOT NULL |
| external_ref | TEXT | 可空；唯一性按 provider policy |
| created_at | INTEGER | NOT NULL |

Ledger 採 append-only。更正以 reversal／adjustment entry 表示，不覆寫既有帳務事件。帳戶餘額可由 ledger 聚合或快取，但快取必須可重建及對帳。

### admin_users、roles、permissions、admin_audit_events

- 管理員帳號與遊戲玩家帳號分離。
- RBAC 至少包含 admin_user_roles、role_permissions mapping。
- audit event 保存 actor、action、target type／ID、request ID、時間、結果與遮罩後 before/after 摘要。
- 稽核資料不可由一般管理員刪除；保留期限與封存策略另行決定。

## 3. Migration DDL 原則

正式 SQL migration 必須：
1. 明確設定 NOT NULL、UNIQUE、CHECK、FOREIGN KEY。
2. 為外鍵與常用查詢建立索引。
3. 使用 `STRICT` table（需先確認 SQLite 版本支援及 driver bundled SQLite version）。
4. 對金額使用 INTEGER。
5. 對時間、狀態、貨幣及 ID 定義一致語義。
6. 啟動時檢查 schema migration version。
7. migration 需有空 DB 建置、舊版升級、失敗回滾及備份還原測試。

本草案刻意不提供完整 CREATE TABLE DDL，避免在 account identity、currency、payment provider、legacy IDs、保留期限未確定時，過早凍結 schema。
