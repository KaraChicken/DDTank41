# 原版 SWF 啟動與資源載入追查

> 研究範圍：`Source Flash/FlashSV1` 與 `Source Flash/src`。本文件只記錄原版 SWF 的實際啟動、資源載入與 Ruffle 整合證據；不把遊戲內 UI 或遊戲邏輯移植到 Nuxt。

## 目前結論

| 項目 | 狀態 | 證據／說明 |
|---|---|---|
| ActionScript 主啟動類別 | 已確認 | `Source Flash/src/ddt/DDT.as` 定義 `ddt.DDT`，提供 `lunch(...)` 與 `startLoad(...)`。 |
| 設定解析入口 | 已確認 | `DDT.lunch()` 呼叫 `ConfigParaser.paras()`，再執行 `setup()`、`StartupResourceLoader.start()`。 |
| 語言與啟動資源 | 已確認 | `StartupResourceLoader.start()` 先載入語言與相關資源，再載入表情模組及 UI 模組。 |
| UI 模組載入方式 | 已確認 | `UIModuleLoader` 預設依 `LANGUAGE` 組合 `ui/{language}/xml/{module}.xml`；讀取 XML 的 `source` 屬性作為 SWF 資源路徑。 |
| SWF 模組載入方式 | 已確認 | `ModuleLoader` 下載模組位元組、執行 MD5／檔頭檢查，再透過 Flash `Loader.loadBytes()` 載入。 |
| Nuxt/Ruffle 傳參方式 | 已確認（程式碼層） | `GameRuffle.vue` 將 `user`、`key`、`config` 放入 Ruffle 的 `parameters`，並載入 API 回傳的 `swfUrl`。尚未證明實際執行成功。 |
| Ruffle 完整相容性 | 未知 | 尚未以實際 SWF 執行並完成啟動、登入、進入大廳及遊戲場景驗證。 |
| 三個候選入口 SWF 的關係 | 未知 | `Loading.swf`、`DDT_Loading.swf`、`Launcher.swf` 均存在，但尚未從編譯設定、符號引用或實際載入流程證實誰是正式入口及其呼叫關係。 |

## 已追出的啟動流程

1. Nuxt 的 `app/pages/game.vue` 呼叫 `/api/v1/game/launch`，取得 `swfUrl`、`configUrl`、使用者與臨時金鑰。
2. `app/components/GameRuffle.vue` 建立 Ruffle player，載入 `swfUrl`，並傳入 `user`、`key`、`config` Flash parameters。
3. 原版 `ddt.DDT.lunch()` 接收設定 XML 與登入參數，透過 `ConfigParaser.paras()` 解析設定。
4. `ConfigParaser` 將 `LANGUAGE` 設為 `PathInfo.LANGUAGE`，並將資源站、Flash 站、請求路徑等設定交給 `PathManager.setup()`。
5. `StartupResourceLoader.start()` 依序啟動語言、表情與 UI 模組載入；完成指定核心模組後，再載入遊戲資料 XML。
6. 核心資源完成後，`DDT.__onCoreSetupLoadComplete()` 呼叫 `StateManager.setState(StateType.LOGIN)`，進入原版 SWF 的登入狀態。

## 已發現的資源路徑異常

- `Source Flash/FlashSV1/config.xml` 設定 `LANGUAGE value="vietnam"`。
- `ComponentSetting.getUIConfigXMLPath()` 預設產生 `ui/vietnam/xml/{module}.xml`。
- `ComponentSetting.getUISourcePath()` 預設產生 `ui/vietnam/swf/{module}.swf`。
- 但 `Source Flash/FlashSV1/ui/vietnam/xml/loading.xml` 的根節點明確指定 `source="ui/spain/swf/loading.swf"`。
- 在目前檢查的 Git tree 中，`Source Flash/FlashSV1/ui/spain/` 為 0 個檔案；`ui/vietnam/` 有 240 個檔案。

這表示：若載入流程確實讀取該 `loading.xml`，並直接採用 XML 的 `source` 屬性，該模組將請求一個目前版本樹中不存在的路徑。這是已確認的「設定引用與版本樹不一致」，但尚未確認該 loading 模組是否在目前啟動流程中被載入、是否有其他部署端補足資產，或是否有替代設定 ZIP 覆蓋。

## 下一步核查

1. 追出 SWF 的文件類別／啟動封裝，確認 `DDT` 如何被實例化，以及三個入口 SWF 的實際關係。
2. 逐一比對 `ui/vietnam/xml/*.xml` 的 `source` 屬性與實際 `ui/vietnam/swf/*.swf`，找出所有語系路徑錯配，而不只檢查 loading。
3. 追查 `xml.png`（UI ZIP 設定）與 MD5 設定是否實際存在、是否改寫 XML 模組路徑；確認執行時究竟採用 ZIP 還是逐檔 XML。
4. 檢查 Ruffle 0.8.0 對此版本 SWF 所用的 AVM1／AVM2、ExternalInterface、Socket、Loader、Security policy 等 API 的實際支援狀態，再以原版 SWF 流程驗證。
5. 不修改 SWF 遊戲內 UI 或操作；修正任何資源問題前，先確認原始版本意圖及可重現的失敗證據。

## 來源檔案

- `Source Flash/src/ddt/DDT.as`
- `Source Flash/src/ddt/data/ConfigParaser.as`
- `Source Flash/src/ddt/data/PathInfo.as`
- `Source Flash/src/ddt/loader/StartupResourceLoader.as`
- `Source Flash/src/ddt/data/UIModuleTypes.as`
- `Source Flash/src/com/pickgliss/ui/ComponentSetting.as`
- `Source Flash/src/com/pickgliss/loader/UIModuleLoader.as`
- `Source Flash/src/com/pickgliss/loader/ModuleLoader.as`
- `Source Flash/FlashSV1/config.xml`
- `Source Flash/FlashSV1/ui/vietnam/xml/loading.xml`
- `Nuxt/app/pages/game.vue`
- `Nuxt/app/components/GameRuffle.vue`
