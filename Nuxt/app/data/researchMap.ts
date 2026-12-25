export interface ResearchNodeData {
  title: string
  summary: string
  status: string
  kind?: string
  url: string
  tags: string[]
}

export interface ResearchPhaseData {
  name: string
  nodes: ResearchNodeData[]
}

export interface ResearchTrackData {
  id: string
  icon: string
  name: string
  description: string
  phases: ResearchPhaseData[]
}

export interface ResearchMapData {
  updated: string
  tracks: ResearchTrackData[]
}

export const researchMap: ResearchMapData = {
  updated: "2026-12-25",
  tracks: [
    {
      id: "reverse", icon: "🔎", name: "原始系統逆向研究",
      description: "以 Re-DDT 指定 commit 為唯讀基準；結論須有來源與證據。",
      phases: [
        { name: "00 · 文件治理與同步", nodes: [
          { title: "研究文件與 Nuxt 開發日誌同步規則", summary: "研究發現先更新並確認 AI-KNOWLEDGE，再同步記錄至 DDT-For-JS/Nuxt/DEVELOPMENT_LOG.md；研究地圖由 Nuxt 管理，不再更新 map 分支。", status: "文件已建立", kind: "維護規則", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/05_NUXT_SQLITE/FOREWORD.md", tags: ["AI-KNOWLEDGE first", "DDT-For-JS log"] }
        ]},
        { name: "01 · 專案盤點與架構", nodes: [
          { title: "專案與目錄盤點", summary: "來源專案、solution、project 與檔案清單已建立；語義分析仍需逐步補齊。", status: "初步分析", kind: "專案索引", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/01_ENTRY/PROJECT_INDEX.md", tags: ["Inventory", "Source map"] },
          { title: "整體架構與服務邊界", summary: "Game、Center、Fighting、Request、Launcher 等主要模組已建立架構索引。", status: "初步分析", kind: "架構文件", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/02_PROJECT/ARCHITECTURE.md", tags: ["Architecture"] },
          { title: "研究狀態總帳", summary: "CURRENT_STATE 持續追加各輪已證實、推論、未知及待辦事項。", status: "持續追查", kind: "研究總帳", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/01_ENTRY/CURRENT_STATE.md", tags: ["Sections", "Evidence"] }
        ]},
        { name: "02 · 啟動、登入與網路協定", nodes: [
          { title: "Runtime Bootstrap", summary: "服務啟動入口、監聽設定與初始服務拓樸已有第一輪分析。", status: "初步分析", kind: "服務生命週期", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/RUNTIME_BOOTSTRAP.md", tags: ["Game", "Center", "Fighting"] },
          { title: "Server Peer Lifecycle", summary: "Center peer 註冊、Game↔Fighting bridge、room lifecycle 與 reconnect 已有初步紀錄。", status: "初步分析", kind: "服務互連", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/SERVER_PEER_LIFECYCLE.md", tags: ["TCP", "Peer"] },
          { title: "Protocol Transport", summary: "TCP framing、packet header、RSA login exchange 與 stream transform 已有初步分析。", status: "初步分析", kind: "協定文件", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/PROTOCOL_TRANSPORT.md", tags: ["TCP", "RSA"] },
          { title: "Packet Catalog", summary: "Game↔Center 與 Game↔Fighting 雙向 packet handler 初始目錄。", status: "初步分析", kind: "封包索引", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/PACKET_CATALOG.md", tags: ["Packet map"] },
          { title: "Client Login Flow", summary: "Flash→Tank.Request→Center→Game 登入與憑證交接已有詳細追查，仍需補齊票證消耗狀態機。", status: "持續追查", kind: "登入鏈路", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/CLIENT_LOGIN_FLOW.md", tags: ["Flash", "Request", "Center", "Game"] },
          { title: "Launcher API Audit", summary: "PHP 端點、桌面 Launcher XML 契約、支付副作用與敏感日誌風險已有追查；class.account 與呼叫鏈仍需擴展。", status: "持續追查", kind: "API 稽核", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/LAUNCHER_API_AUDIT.md", tags: ["PHP", "C#", "Payment"] }
        ]},
        { name: "03 · SQL 與持久化", nodes: [
          { title: "SQL Item Persistence", summary: "C# 物品 Add/Store/Update/Delete/Read 呼叫、ItemInfo mapping 與 Player34 procedure 證據已整理；參數不匹配仍需追執行效果。", status: "持續追查", kind: "SQL 持久化", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/SQL_ITEM_PERSISTENCE.md", tags: ["CRUD", "Stored Procedures"] },
          { title: "SQL Log Persistence", summary: "已確認 CountBussiness 的 4 個直接 caller，並發現 ItemRecordBussiness 五個 SqlBulkCopy 目的表都依賴 countDb；但 Re-DDT Road／Center 服務設定缺少該 key，實際部署補值與執行結果未知。", status: "持續追查", kind: "SQL 日誌", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/SQL_LOG_PERSISTENCE.md", tags: ["SqlBulkCopy", "Db_Count"] },
          { title: "跨倉庫 SQL 證據比對", summary: "舊版 4.1 多個 host 明確配置 Db_Count；已定位 README/Wiki 的 DDTank 4.1 伺服器設定影片與 SQL restore、IIS/PHP 文件。影片內容尚待字幕/畫面驗證。", status: "初步分析", kind: "跨版本比對", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/SQL_CROSS_REPOSITORY_CORRELATION.md", tags: ["DDT-web", "DDT 6600", "Source evidence"] },
          { title: "SQL 全面盤點缺口", summary: "需持續涵蓋 schema、procedures、views、functions、triggers、資料列、DB 設定、權限與 C# caller mapping。", status: "持續追查", kind: "研究工作包", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/01_ENTRY/CURRENT_STATE.md", tags: ["Schema", "Triggers", "Permissions"] },
          { title: "SQL 執行語義與非同步邊界", summary: "已確認 CountBussiness 使用的 BeginExecuteNonQuery overload 實際為同步執行；SP 參數由資料庫動態衍生。", status: "初步分析", kind: "SQL 執行層", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/03_MODULES/SQL_EXECUTION_SEMANTICS.md", tags: ["SqlHelper", "DeriveParameters", "Async"] }
        ]},
        { name: "04 · 尚待展開的子系統", nodes: [
          { title: "GameAdmin 權限與管理操作", summary: "需盤點頁面、登入驗證、角色授權、資料修改及管理操作稽核。", status: "待展開", kind: "待研究", url: "https://github.com/KaraChicken/DDTank41/tree/Re-DDT/GameAdmin", tags: ["ASP.NET", "RBAC"] },
          { title: "Tank.Request 完整端點鏈", summary: "需補齊 CreateLogin、其他 handler、輸入驗證、簽章、session staging 與授權邊界。", status: "待展開", kind: "待研究", url: "https://github.com/KaraChicken/DDTank41/tree/Re-DDT/Tank.Request", tags: ["ASP.NET", "Ticket"] },
          { title: "Game↔Center／Game↔Fighting 深入追查", summary: "擴展服務間所有 request/response、狀態轉移、錯誤重試與斷線恢復。", status: "待展開", kind: "待研究", url: "https://github.com/KaraChicken/DDTank41/tree/Re-DDT", tags: ["Distributed runtime"] }
        ]}
      ]
    },
    {
      id: "modern", icon: "🧭", name: "Nuxt.js + SQLite 平行重構",
      description: "Nuxt 4 前端骨架、研究地圖元件與靜態部署流程已建立；SQLite PoC 與舊系統功能遷移仍待驗證。",
      phases: [
        { name: "01 · 研究卷首與總體架構", nodes: [
          { title: "前言與研究邊界", summary: "已集中整理雙軌研究目的、分支規則、證據原則與安全邊界。", status: "文件已建立", kind: "卷首文件", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/05_NUXT_SQLITE/FOREWORD.md", tags: ["Foreword", "Scope"] },
          { title: "目錄與閱讀導覽", summary: "技術專書式章節順序、文件責任與維護規則。", status: "文件已建立", kind: "卷首文件", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/05_NUXT_SQLITE/TABLE_OF_CONTENTS.md", tags: ["Contents"] },
          { title: "Nuxt + SQLite 總體架構", summary: "Nuxt 4、Nitro、SQLite 邊界、分層、部署、安全與 PoC 決策條件。", status: "提案草案", kind: "架構提案", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/05_NUXT_SQLITE/README.md", tags: ["Nuxt 4", "Nitro", "SQLite"] }
        ]},
        { name: "02 · 資料與遷移設計", nodes: [
          { title: "新系統資料模型", summary: "Account、Session、Server、Launch Ticket、Payment、Ledger、RBAC 與 Audit 概念 schema。", status: "提案草案", kind: "概念模型", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/05_NUXT_SQLITE/DATA_MODEL.md", tags: ["Schema", "Ledger"] },
          { title: "舊功能遷移矩陣", summary: "舊 Launcher API 對應新模組、遷移優先級與正式切換閘門。", status: "提案草案", kind: "遷移規劃", url: "https://github.com/KaraChicken/DDTank41/blob/AI-KNOWLEDGE/05_NUXT_SQLITE/MIGRATION_MATRIX.md", tags: ["Migration", "Compatibility"] }
        ]},
        { name: "03 · 下一階段驗證工作", nodes: [
          { title: "N0 PoC：SQLite 基礎能力", summary: "Nuxt 4 skeleton 與靜態產生流程已建立；SQLite driver、migration、WAL、foreign keys、busy timeout、backup/restore 與寫入 benchmark 仍待 PoC。", status: "待展開", kind: "PoC 工作包", url: "https://github.com/KaraChicken/DDTank41/tree/AI-KNOWLEDGE/05_NUXT_SQLITE", tags: ["Driver", "WAL", "Benchmark"] },
          { title: "契約與整合測試", summary: "待以隔離測試資料驗證舊登入、角色查詢、CreateLogin 及新舊 DTO mapping；不接正式帳務。", status: "待展開", kind: "驗證工作包", url: "https://github.com/KaraChicken/DDTank41/tree/AI-KNOWLEDGE/05_NUXT_SQLITE", tags: ["Contract tests", "Sandbox"] }
        ]}
      ]
    }
  ]
}
