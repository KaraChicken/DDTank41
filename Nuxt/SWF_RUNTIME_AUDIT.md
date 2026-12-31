# 原版 SWF 啟動與資源載入追查

> 研究範圍：`Source Flash/FlashSV1` 與 `Source Flash/src`。本文件只記錄原版 SWF 的啟動、資源載入與 Ruffle 整合證據；不把遊戲內 UI 或遊戲邏輯移植到 Nuxt。

## 目前結論

| 項目 | 狀態 | 證據／說明 |
|---|---|---|
| ActionScript 遊戲初始化類別 | 已確認 | `Source Flash/src/ddt/DDT.as` 定義 `ddt.DDT`，提供 `lunch(...)` 與 `startLoad(...)`。但它不是已證實的 SWF 文件類別。 |
| 編譯入口 | 阻塞／未知 | `.actionScriptProperties` 指向 `Source Flash.as` 作為 main application，但該檔案不在目前 Git tree；`asconfig.json` 的 type 是 `lib`、輸出為 SWC，不是可直接啟動的 SWF。現有原始碼因此尚不能從此專案設定重現正式入口 SWF。 |
| 設定解析入口 | 已確認 | `DDT.lunch()` 呼叫 `ConfigParaser.paras()`，再執行 `setup()`、`StartupResourceLoader.start()`。 |
| UI 設定載入模式 | 已確認 | `UIModuleLoader.setup()` 明確設為 `CONFIG_ZIP`，預設下載 `ui/{language}/xml/xml.png`，以 FZip 解壓後逐份交給 `ComponentFactory.setup()`。逐檔 `{module}.xml` 是 CONFIG_XML 模式才會走的路徑。 |
| UI 模組資源載入 | 已確認 | ZIP/XML 中的模組設定提供 `source` 屬性；`UIModuleLoader` 依該屬性載入 SWF 模組。若 ZIP 模式成功，單獨的 XML 檔不一定是執行時使用版本。 |
| SWF 模組載入方式 | 已確認 | `ModuleLoader` 下載模組位元組、執行 MD5／檔頭檢查，再透過 Flash `Loader.loadBytes()` 載入。 |
| MD5 設定 | 已確認（設定檔層） | `config.xml` 開啟 `USE_MD5=true`；`md5.xml` 目前只有 `1.png` 一筆啟用項目，其他範例被註解。ModuleLoader 仍會檢查 `road7` 檔頭，且 MD5 字典有對應項目時才比較雜湊。 |
| Nuxt/Ruffle 傳參方式 | 已確認（程式碼層） | `GameRuffle.vue` 將 `user`、`key`、`config` 放入 Ruffle 的 `parameters`，並載入 API 回傳的 `swfUrl`。尚未證明實際執行成功。 |
| Ruffle 完整相容性 | 未知 | 尚未以實際 SWF 執行並完成啟動、登入、進入大廳及遊戲場景驗證。 |
| SWF 二進位格式 | 已確認 | `Loading.swf` 為 CWS、SWF version 12；`DDT_Loading.swf` 為 FWS、version 10；`Launcher.swf` 為 ZWS、version 15。三者不是同一份檔案的不同命名。 |
| Nuxt 預設入口 | 已確認（設定預設值） | `launch.post.ts` 在未設定 `gameSwfUrl` 時，回傳 baseURL 下的 `/flash/Loading.swf`；若部署設定覆寫 `gameSwfUrl`，實際入口會不同。 |
| Nuxt SWF 資產發佈 | 已驗證 | 新增 `scripts/copy-flash-assets.mjs` 並掛入 `predev`、`predev:codespaces`、`prebuild`、`pregenerate`。GitHub Actions run `53001059912` 成功；log 確認複製 248 個原始 Flash assets 到 `Nuxt/public/flash`，排除根 `config.xml`；typecheck、遷移 regression suites 及 Nuxt build 均成功。 |
| DDT_Loading 文件類別 | 已確認（二進位 tag） | 解析 `DDT_Loading.swf` 的 SymbolClass tag，ID 0（document class）明確對應 `DDT_Loading`；FileAttributes 的 ActionScript 3 位元為 true，該檔含 87 個 DoABC tag。 |
| DDT_Loading 內部啟動符號 | 已確認（可讀字串層） | `NormalLuncher` 的可讀字串含 `DDT_CLASS_PATH`、`ddt.DDT`、`StartupLoaderClass`、`ddt.loader.StartupResourceLoader`，並出現 `getDefinitionByName`、`ClassUtils.CreatInstance`、`startLoad`、`lunch` 等符號。尚未完成 ABC 指令級反組譯。 |
| Loading 階段依賴 | 已確認（字串／ABC 常數池層） | `DDT_Loading.swf` 中 `Loading` 類別常數包含 `config.xml`、`md5.xml`、`LoginSelectList.ashx`、`CreateLogin.aspx`、`DDT_Loading.swf`。這確認載入器程式包含這些依賴名稱，但具體分支及呼叫順序仍需反組譯。 |
| Loader 原始碼 | 缺失 | SWF 內嵌來源路徑指出 `Loading.as`、`DDT_Loading.as`、`NormalLuncher.as`；目前 repo 找不到這三個檔案，只有部分編譯後 SWF 與 `Source Flash/src` 類別。 |
| 三個入口 SWF 的關係 | 部分確認／仍有未知 | `Loading.swf` 是 Nuxt 預設入口；`DDT_Loading.swf` 的內嵌符號包含核心 DDT 啟動器線索。`Launcher.swf` 與這條鏈的關係仍未知。 |

## 已追出的啟動流程

1. Nuxt 的 `app/pages/game.vue` 呼叫 `/api/v1/game/launch`，取得 `swfUrl`、`configUrl`、使用者與臨時金鑰。
2. `app/components/GameRuffle.vue` 建立 Ruffle player，載入 `swfUrl`，並傳入 `user`、`key`、`config` Flash parameters。
3. 原版 `ddt.DDT.lunch()` 接收設定 XML 與登入參數，透過 `ConfigParaser.paras()` 解析設定。
4. `ConfigParaser` 將 `LANGUAGE` 設為 `PathInfo.LANGUAGE`，並將資源站、Flash 站、請求路徑等設定交給 `PathManager.setup()`。
5. `StartupResourceLoader.start()` 依序載入語言、表情與 UI 模組；完成核心模組後，再載入遊戲資料 XML。
6. `UIModuleLoader.setup()` 選擇 ZIP 模式並載入 `xml.png`。ZIP 解壓後每個 XML 交由 `ComponentFactory.setup()` 註冊；之後按模組名稱載入對應的 SWF 資源。
7. 核心資源完成後，`DDT.__onCoreSetupLoadComplete()` 呼叫 `StateManager.setState(StateType.LOGIN)`，進入原版 SWF 的登入狀態。

## 已發現的資源路徑異常

- `Source Flash/FlashSV1/config.xml` 設定 `LANGUAGE value="vietnam"`。
- `ComponentSetting.getUIConfigXMLPath()` 預設產生 `ui/vietnam/xml/{module}.xml`；`getUISourcePath()` 預設產生 `ui/vietnam/swf/{module}.swf`。
- `UIModuleLoader.setup()` 實際選擇 ZIP 模式，故執行時設定優先來自 `ui/vietnam/xml/xml.png`，而不是必然讀取獨立 XML。
- 但獨立檔案 `ui/vietnam/xml/loading.xml` 的根節點指定 `source="ui/spain/swf/loading.swf"`。
- 目前 Git tree 中 `ui/spain/` 為 0 個檔案；`ui/vietnam/` 有 240 個檔案。
- `ui/vietnam/xml/xml.png` 已直接讀取二進位檔頭並解析 ZIP 中央目錄：它是 ZIP 格式，含 101 個項目，且確實包含 `loading.xml`。

因此，獨立 XML 的路徑不一致不是可以忽略的孤立檔案：執行時 ZIP 也含有同名 `loading.xml`。但 ZIP 內部 `loading.xml` 的解壓內容尚未讀取，不能宣稱 ZIP 內也指向 Spain。下一步要解壓並比較 ZIP 內的設定與獨立 XML，再核對對應 SWF。

## Nuxt 靜態資產入口缺口與修正

- 原始檢查時，Git tree 沒有 `Nuxt/public/flash/`，但 `launch.post.ts` 的預設 URL 是 baseURL 下的 `flash/Loading.swf`，所以預設路徑當時沒有對應靜態檔案。
- 已新增 `Nuxt/scripts/copy-flash-assets.mjs`，並將其掛入 `predev`、`predev:codespaces`、`prebuild`、`pregenerate`，在開發、build、generate 前將 `Source Flash/FlashSV1/` 複製到 `Nuxt/public/flash/`。
- 腳本排除根目錄 `config.xml`、`config.xml.bak` 及 `.bak` 檔案，避免把帶有 localhost 的舊設定當成正式遊戲設定。正式設定仍須由 `NUXT_GAME_CONFIG_URL` 提供。
- GitHub Actions 已執行 Nuxt regression workflow：資產複製輸出 `Copied 248 original Flash assets to Nuxt/public/flash`，typecheck、所有 migration regression tests 及 `npm run build` 成功。這驗證了建置時資產 staging，但尚未證明瀏覽器實際載入與 Ruffle 遊戲流程成功。

## 編譯後 Loader 的反向追查

對 `DDT_Loading.swf`（FWS v10）直接掃描二進位中的可讀字串，得到以下可重現線索：

- 內含類別名稱 `DDT_Loading`、`NormalLuncher` 與 `Loading`，並保留對應原始檔路徑字串 `DDT_Loading.as`、`NormalLuncher.as`、`Loading.as`。
- `NormalLuncher` 的常數包含 `DDT_CLASS_PATH`、`ddt.DDT`、`StartupLoaderClass`、`ddt.loader.StartupResourceLoader`、`getDefinitionByName`、`ClassUtils.CreatInstance`、`startLoad`、`lunch`、`loadCore`、`__onloadCoreComplete`、`__onStartupComplete`。
- `Loading` 類別的常數包含 `config.xml`、`md5.xml`、`LoginSelectList.ashx`、`CreateLogin.aspx`、`DDT_Loading.swf`、`RegisterLuncher` 及 `login` 相關符號。

SWF tag 結構已確認 `DDT_Loading` 是 `DDT_Loading.swf` 的文件類別；該檔的 DoABC tag 包含 `NormalLuncher` 和 `Loading`。這些可讀字串提供舊版啟動／登入載入程式及透過反射取得 `ddt.DDT` 的線索；但尚未解析 ABC method body，不能把字串存在直接等同於已證實的執行路徑。現階段只完成二進位字串與常數池線索盤點，還沒有解碼 ABC method body，所以不把它描述成完整、已驗證的呼叫順序。

## Runtime UI ZIP 全面路徑稽核

已解壓並逐項 CRC32 驗證 `ui/vietnam/xml/xml.png`，不是只檢查同名獨立 XML：

- ZIP 共 101 個項目，其中 96 個正式 XML、5 個 `.bak` 備份。
- 96 個正式 XML 共 96 個 `source` 引用：`ui/spain/` 83 個、`ui/vietnam/` 12 個、`ui/zh_cn/` 1 個。
- 目前 `FlashSV1` 沒有 `ui/spain/` 或 `ui/zh_cn/` 目錄；精確路徑只有 7 個存在，另有 89 個引用在此資產樹中找不到。
- 其中 85 個缺失路徑可依不分大小寫的檔名，在 `ui/vietnam/swf/` 找到候選檔案；這只是候選映射，不能直接假定不同語系／版本的 SWF 一定等價。
- 另有 4 個引用沒有可用的 Vietnam 同名候選：`gameiii.swf`、`inviteFriends.swf`、`loading.swf`、`lottery.swf`。根目錄另有 `Loading.swf`，但它是獨立入口 SWF，不能當作 `ui/.../loading.swf` 的替代品。根目錄另有 `Loading.swf`，但不能未經驗證就把它當成 `ui/.../loading.swf` 模組替代品。

新增 `scripts/audit-flash-ui-assets.mjs`，使用 Node 內建 zlib 解壓 ZIP、驗證每個 entry 的 CRC32，逐項比對 `source` 路徑；`npm run audit:flash-assets` 可單獨執行，`npm run test:migration` 也會輸出此報告。報告會從 `UIModuleTypes.as` 與 `StartupResourceLoader.as` 自動提取啟動模組及延後載入模組：17 個啟動模組、10 個延後模組目前都指向不存在的精確路徑，但都能找到同名（忽略大小寫）的 Vietnam 候選檔。預設只報告，不修改 XML 或 SWF；加 `--strict` 才會因缺失引用回傳失敗。尚未修正路徑，避免在未確認模組等價性前改動遊戲資源設定。

## Ruffle 與 SWF 格式核對

- `DDT_Loading.swf` 為 FWS v10、ActionScript 3（AVM2），document class 是 `DDT_Loading`，含 87 個 DoABC tag。
- 解析其 SWF RECT 得到舞台尺寸 1000×600、25 fps；Nuxt `GameRuffle.vue` 的 5:3 容器比例與舞台比例一致。
- `GameRuffle.vue` 固定載入 `@ruffle-rs/ruffle@0.8.0`。官方下載頁目前列出 0.8.0 為穩定版；官方相容性頁列出的 AVM2 整體進度為語言 90%、API 82%，這不是對 DDTank 這份 SWF 的相容性保證。
- Ruffle 官方 `SocketProxy` 型別正是 `host`、`port`、`proxyUrl`，與目前元件的 TypeScript 介面一致；官方 JS API 亦建議使用 `player.ruffle().load()`，目前程式碼已採用此方式。
- 因此暫時沒有足夠證據要求升級 Ruffle 版本；真正未完成的是瀏覽器端啟動、載入 XML/SWF 模組、HTTP 登入與 Socket 連線的端到端測試。

官方參考：
- https://ruffle.rs/downloads
- https://ruffle.rs/compatibility
- https://ruffle.rs/js-docs/master/interfaces/Config.SocketProxy.html
- https://ruffle.rs/blog/2026/11/04/stable-releases-and-everything-else

## 編譯入口缺口

- `Source Flash/.actionScriptProperties`：`mainApplicationPath="Source Flash.as"`，且 applications 節點也指向 `Source Flash.as`。
- 目前 `Source Flash/` 根目錄沒有 `Source Flash.as`。
- `Source Flash/asconfig.json`：`type="lib"`，輸出 `bin/Source Flash.swc`，其設定是 library build，不是產生入口 SWF。
- SWF 內嵌來源路徑還指出 `Loading.as`、`DDT_Loading.as`、`NormalLuncher.as`；目前 tree 找不到這些來源檔。這代表缺失的不只是根目錄 application document class，loader 專案本身的原始碼也沒有完整納入。
- 二進位檔頭已直接檢查：`Loading.swf` 是 CWS version 12（檔案 188,475 bytes，宣告解壓長度 201,294）；`DDT_Loading.swf` 是 FWS version 10（1,037,625 bytes）；`Launcher.swf` 是 ZWS version 15（1,338,123 bytes）。這些是實際檔頭資料，不是依副檔名推斷。
- 因此現有原始碼資料夾雖包含大量 AS 類別，卻缺少目前專案設定指向的 application document class。三個已提交 SWF 的文件類別與啟動關係仍需從二進位 SWF 的 ABC tag／符號及載入器引用追出；不能將 `ddt.DDT` 直接當成 document class。

## 下一步核查

1. 解壓 `ui/vietnam/xml/xml.png`，抽取 101 個 XML 項目，先比對 ZIP 內 `loading.xml` 與獨立檔案，再全面核對每個 `source` 路徑及對應 SWF 是否存在。
2. 對 `DDT_Loading.swf` 的 ABC method body 做指令級反組譯，還原 `Loading`、`NormalLuncher` 到 `ddt.DDT` 的確切呼叫順序；再解析壓縮的 `Loading.swf` 與 `Launcher.swf`，確認外層入口與第二階段 SWF 的關係。
3. 追出 `DDT.lunch()` 的呼叫端及其參數來源，確認 Ruffle parameters 是否與原版載入器預期一致。
4. 檢查 Ruffle 對實際 SWF 使用的 AVM1／AVM2、ExternalInterface、Socket、Loader、Security policy 等 API 的支援狀態，再以原版流程驗證。
5. 不修改 SWF 遊戲內 UI 或操作；任何資源修正前，先確認原始版本意圖及可重現的失敗證據。

## 來源檔案

- `Source Flash/.actionScriptProperties`
- `Source Flash/asconfig.json`
- `Source Flash/src/ddt/DDT.as`
- `Source Flash/src/ddt/data/ConfigParaser.as`
- `Source Flash/src/ddt/data/PathInfo.as`
- `Source Flash/src/ddt/loader/StartupResourceLoader.as`
- `Source Flash/src/ddt/data/UIModuleTypes.as`
- `Source Flash/src/com/pickgliss/ui/ComponentSetting.as`
- `Source Flash/src/com/pickgliss/loader/UIModuleLoader.as`
- `Source Flash/src/com/pickgliss/loader/ModuleLoader.as`
- `Source Flash/FlashSV1/config.xml`
- `Source Flash/FlashSV1/md5.xml`
- `Source Flash/FlashSV1/ui/vietnam/xml/loading.xml`
- `Source Flash/FlashSV1/ui/vietnam/xml/xml.png`
- `Nuxt/app/pages/game.vue`
- `Nuxt/app/components/GameRuffle.vue`
