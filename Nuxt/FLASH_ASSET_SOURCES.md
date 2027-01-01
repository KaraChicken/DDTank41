# Flash UI 資產來源清單

本文件只記錄目前實際放入 XML 引用路徑的資產來源。是否能載入及互動，仍須由 Ruffle 實測；檔案存在不代表模組相容。

| 目的路徑 | 來源 | Blob SHA | 大小 | 狀態 |
|---|---|---|---:|---|
| `ui/spain/swf/gameiii.swf` | 本倉庫 `ui/vietnam/swf/gameiii.swf`，commit `042e3a6be646313ed634e90e06acbbb0638b55bc` | `304d5a57789f108c24c266a45e5f177faef97ff3` | 898,405 bytes | 同名資產複製；語系／版本等價性仍待 Ruffle 驗證 |
| `ui/spain/swf/loading.swf` | 本倉庫 `ui/vietnam/swf/loading.swf`，commit `042e3a6be646313ed634e90e06acbbb0638b55bc` | `31ec3a01488617712b236669aba5a4a2dea0605a` | 268,688 bytes | 同名資產複製；語系／版本等價性仍待 Ruffle 驗證 |
| `ui/spain/swf/lottery.swf` | 本倉庫 `ui/vietnam/swf/lottery.swf`，commit `042e3a6be646313ed634e90e06acbbb0638b55bc` | `05d043565bbdd0518c7d0488acbaca6950425569` | 2,349,317 bytes | 同名資產複製；語系／版本等價性仍待 Ruffle 驗證 |
| `ui/spain/swf/inviteFriends.swf` | 本倉庫 `Nuxt/scripts/build-invite-friends-swf.mjs` 產生 | `5404bf386719a1f27a36f57739e4b33677351409` | 11,254 bytes | 程序化重建；8 個必要匯出及 MovieClip 結構通過 CI，並非原版美術 |

## 未採用的外部候選

- `SkelletonX/DDTank4.1`：Spain loading.swf，blob `f042f02706295a46c9d46fe88f0f5c39d304023e`。
- `tohru48/DDT-6600`：Turkey 路徑下的 gameiii／lottery SWF，屬不同版本家族，未證明與本專案相容。

外部候選不覆蓋本倉庫資產。不得以同名或相似畫面推定版本相容。

## 驗收限制

- 三個 Vietnam 同名檔複製到 Spain 路徑後，仍須比對 SWF 版本、文件類別、ABC 符號及實際 XML 綁定。
- inviteFriends.swf 是程序化重建資產，需在 Ruffle 中檢查畫面、按鈕及遊戲端互動。
- CI 的資產結構檢查不等於 Ruffle 視覺／互動驗收。
