# SWF 資產補齊狀態

本文件只保留目前結果；歷史調查過程由 Git commit 保存。來源與 blob SHA 見 [FLASH_ASSET_SOURCES.md](FLASH_ASSET_SOURCES.md)。

## 目前結果

- `ui/spain/swf/gameiii.swf`、`loading.swf`、`lottery.swf`：使用本倉庫 Vietnam 目錄的同名檔案，已放到 XML 引用的 Spain 路徑。
- `ui/spain/swf/inviteFriends.swf`：原版二進位未找到；已依 XML／AS3 所需匯出結構程序化重建。
- inviteFriends 產物為 FWS v10、11,254 bytes，含 8 個必要 ExportAssets；`rewardBntMc` 為 DefineSprite／MovieClip。
- 建置與 migration regression CI 已通過資產匯出結構檢查。

## 尚未驗收

1. 在 Ruffle 中逐一載入以上模組，檢查畫面、事件綁定及互動。
2. 比對跨語系 SWF 的版本、document class、ABC 符號及 XML component binding。
3. 確認程序化 inviteFriends 資產不會因 placeholder 圖像或缺少內部行為而破壞實際流程。

**不可宣稱資產已完整復原或遊戲 UI 已可用。** 現階段只確認檔案已存在及部分二進位結構通過 CI。
