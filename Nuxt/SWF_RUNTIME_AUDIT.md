# 原版 SWF 啟動與資源載入追查

> **目前狀態校正（DDT-For-JS HEAD 37421a72，2027-01-01）**  
> 本文件下方早期資產稽核段落保留調查當時的歷史數字，不再代表目前 tree。後續修正已將 `gameiii.swf`、`loading.swf`、`lottery.swf` 放到 `ui/spain/swf/`；`inviteFriends.swf` 亦已由 `Nuxt/scripts/build-invite-friends-swf.mjs` 程序化重建，現有檔案位於 `Source Flash/FlashSV1/ui/spain/swf/inviteFriends.swf`（11,254 bytes，blob `5404bf386719a1f27a36f57739e4b33677351409`）。產物具 8 個必要 ExportAssets，其中 `rewardBntMc` 是 MovieClip；它不是原版美術復原。  
> 最新 inviteFriends 建置與 migration regression CI 已通過資產結構／匯出檢查，但仍未完成 Ruffle 中的畫面、按鈕互動及實際遊戲封包驗收。請以本段及 [MIGRATION_MAP.md](MIGRATION_MAP.md) 為目前狀態；下方較早的「4 個缺失／95 of 96」數字屬歷史快照。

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
| Loading.swf 外層流程 | 已確認（ABC method disassembly） | `Loading.swf` 的文件類別為 `Loading`；method body 已確認它讀取 Flash parameters、載入 config／MD5、呼叫 `LoginSelectList.ashx`，並依 Item／IsFirst 分流到 RegisterLuncher 或 `DDT_Loading.swf`。 |
| Loader 原始碼 | 缺失 | SWF 內嵌來源路徑指出 `Loading.as`、`DDT_Loading.as`、`NormalLuncher.as`；目前 repo 找不到這三個檔案，只有部分編譯後 SWF 與 `Source Flash/src` 類別。 |
| 三個入口 SWF 的關係 | 部分確認／仍有未知 | `Loading.swf` 是外層登入／設定載入器；`DDT_Loading.swf` 是其主要遊戲啟動目標。`Launcher.swf` 與這條鏈的關係仍未知。 |

## 已追出的啟動流程

1. Nuxt 的 `app/pages/game.vue` 呼叫 `/api/v1/game/launch`，取得 `swfUrl`、`configUrl`、使用者與臨時金鑰。
2. `app/components/GameRuffle.vue` 建立 Ruffle player，載入預設 `Loading.swf`，並傳入 `user`、`key`、`config`。原版 Loading 另外讀取 `rid`、`enterCode`、`isGuest`；目前 Nuxt wrapper 未傳入這三個參數，實際預設行為仍須驗證。
3. 外層 `Loading.swf` 的 `Loading.init` 讀取參數，載入 config XML、MD5 資源，接著依 config 的 REQUEST_PATH 呼叫 `LoginSelectList.ashx`。
4. `LoginSelectList.ashx` 回傳 XML Result 與 Item 清單；Loading 的 ABC method body 取得 Item descendants，讀取第一筆的 `IsFirst`、`NickName)、`Sex`。
5. 若 Item 清單為空，bytecode 的 `ifnlt` 分支進入空 NickName 的 RegisterLuncher 路徑；有 Item 時再依 `IsFirst` 判斷：`IsFirst <= 1` 進入 RegisterLuncher，`IsFirst > 1` 直接載入 `DDT_Loading.swf`。
6. `DDT_Loading.swf` 的文件類別為 `DDT_Loading`；其內部 `NormalLuncher` 符號會解析 `ddt.DDT` 與 `StartupResourceLoader`，再進入 ActionScript 遊戲初始化流程。
7. `ddt.DDT.lunch()` 呼叫 `ConfigParaser.paras()`；`ConfigParaser` 將語言、資源站及請求路徑交給 `PathManager.setup()`。
8. `StartupResourceLoader.start()` 啟動語言、表情與 UI 模組載入；`UIModuleLoader.setup()` 選擇 ZIP 模式並載入 `xml.png`，再按模組設定載入 SWF 資源。
9. 核心資源完成後，`DDT.__onCoreSetupLoadComplete()` 呼叫 `StateManager.setState(StateType.LOGIN)`，進入原版 SWF 的登入狀態。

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

新增 `scripts/audit-flash-ui-assets.mjs`，使用 Node 內建 zlib 解壓 ZIP、驗證每個 entry 的 CRC32，逐項比對 `source` 路徑；`npm run audit:flash-assets` 可單獨執行，`npm run test:migration` 也會輸出此報告。報告會從 `UIModuleTypes.as` 與 `StartupResourceLoader.as` 自動提取啟動模組及延後載入模組：NEWBIE／NORMAL 分支合計 17 個啟動模組宣告、10 個延後模組目前都指向不存在的精確路徑，但都能找到同名（忽略大小寫）的 Vietnam 候選檔。預設只報告，不修改 XML 或 SWF；加 `--strict` 才會因缺失引用回傳失敗。尚未修正路徑，避免在未確認模組等價性前改動遊戲資源設定。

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

## LoginSelectList 與資料契約

原始 C# handler `Tank.Request/LoginSelectList.ashx.cs` 讀取 username，呼叫 `PlayerBussiness.GetUserLoginList(username)`，再透過 `FlashUtils.CreateUserLoginList` 回傳 XML。Item 欄位包含 ID、UserName、NickName、Grade、Repute、Sex、WinCount、TotalCount、ConsortiaName、Rename、IsVIP、VIPLevel、ConsortiaRename、EscapeCount、IsFirst、LastDate。SWF 的 AVM2 QName index 已確認：240=Item、249=IsFirst、250=NickName、251=Sex。

`GetUserLoginList` 呼叫 `SP_Users_LoginList(@UserName NVARCHAR(200))`。Player34.bak 的 raw-byte SQL 文字掃描找到 47 個 CREATE PROCEDURE 與 16 個 CREATE VIEW 定義，其中有 `V_Sys_Users_Detail`，但未找到 `SP_Users_LoginList` 的定義；這不是 SQL Server restore，procedure body 仍屬未知。V_Sys_Users_Detail 是可能來源，但尚未證實。

Nuxt 目前只有 CreateLogin bridge 與 `ServerList.ashx.ts`，沒有 `LoginSelectList.ashx` 相容路由。SWF 仍會依外部 config 的 REQUEST_PATH 呼叫該 legacy endpoint；若要完全由 Node 接手，必須補上相同 XML 契約與 IsFirst 分流所需資料。

## 下一步核查

1. 取得實際部署的 LoginSelectList XML，確認 Item 數量、IsFirst 值及登入分支。
2. 解析 DDT_Loading.swf 內部 NormalLuncher 的完整 method body，並解壓 Launcher.swf（ZWS/LZMA），確認三個入口的完整關係。
3. 比對 85 個 Vietnam 候選模組的 SWF 版本、文件類別／ABC 符號與 XML 設定；確認等價性前不修正原始 xml.png。
4. 根據 C# handler 與資料庫證據，還原 SP_Users_LoginList 的完整查詢欄位及條件，再決定 Node／SQLite 相容路由。
5. 以原版 SWF + Ruffle 做瀏覽器 smoke test：載入 Loading、取得 LoginSelectList、走 IsFirst>1 路徑、載入 DDT_Loading、進入大廳。
6. 不修改 SWF 遊戲內 UI 或操作；任何資源修正只可先在 Nuxt 部署副本進行，並保留回滾。

## Loader method-level disassembly (2027-01-01)

- 新增 `scripts/audit-swf-loader-flow.py`，使用 Python 標準函式庫解壓並反組譯 Loading.swf 的 AVM2 ABC methods；工具改編自公開 DDTank 逆向研究，檔案內保留 MIT attribution。CI workflow 已加入此唯讀稽核步驟。
- 反組譯確認 Loading.swf 的 document class 是 Loading；其 init 讀取 user/key/rid/enterCode/isGuest/config，載入 config 與 MD5，接著呼叫 LoginSelectList.ashx。
- __onloadSelectListComplete 取得 Item 清單。空清單走 RegisterLuncher 空暱稱分支；有 Item 時讀取 IsFirst。指令序列為 getproperty IsFirst、pushbyte 1、lessequals、iffalse；因此 IsFirst <= 1 走 RegisterLuncher，IsFirst > 1 跳往 DDT_Loading.swf。另將 NickName、Sex 讀入 RegisterLuncher 參數。
- Loading.swf 內含 createLogin method，字串指向固定 test64 CreateLogin.aspx 與固定 key；在目前已追出的正常載入鏈中尚未找到呼叫點，不把它當成正常登入路徑。
- Nuxt launch API 目前呼叫 CreateLogin bridge，之後 SWF 仍會自行呼叫 LoginSelectList.ashx。Nuxt 沒有此相容路由，因此目前仍依賴 config 的 REQUEST_PATH 指向舊服務。
- GitHub Actions run `53006132483` 已通過 migration regression suites、Loading.swf ABC disassembly 與 Nuxt build。此為靜態稽核與建置驗證，尚未完成瀏覽器 Ruffle 實際登入。



## Nuxt launch bridge 與舊端點逐行核對（2027-01-01）

- `GameRuffle.vue` 目前只傳 `user`、`key`、`config` 三個 Flash parameters；原版 `Loading.init` 另讀取 `rid`、`enterCode`、`isGuest`。目前沒有來源證據可為這三個欄位填入正確值，因此尚未擅自補入假值；需再追查正常入口產生方式及 SWF 對缺省值的處理。
- `Source Flash/FlashSV1/config.xml` 的 `REQUEST_PATH` 是 `http://127.0.0.1/Request/`。這份是原始開發設定，不是 Nuxt 的正式設定；資產 staging 明確排除根目錄 config.xml，Nuxt launch 依賴 `NUXT_GAME_CONFIG_URL` 指向外部設定。若部署設定仍使用此 localhost 值，瀏覽器會把 LoginSelectList 請求送往錯誤主機。
- `ConfigParaser.paras()` 將 `REQUEST_PATH` 寫入 `PathInfo.REQUEST_PATH`，所以它是 SWF 後續請求的實際路徑來源，不是單純展示設定。
- `CreateLogin.aspx.cs` 將 `content` 交給 `BaseInterface.UnEncryptLogin`。舊端驗證格式為六段 `username|password|srv|login|timestamp|md5`，簽章計算是 `md5(username + password + timestamp + LoginKey)`。Nuxt `launch.post.ts` 目前產生相同六段格式與相同 MD5 輸入順序，並要求舊端回應 `0`；此處在格式層與 C# 實作一致。這只證明 CreateLogin 憑證橋接格式一致，不代表整體登入已完成。
- `CreateLogin.aspx.cs` 驗證成功後呼叫 `PlayerManager.Add(name, password)`。接著原版 SWF 仍需呼叫 `LoginSelectList.ashx`；該 handler 讀取 username，雖然也讀取 password，但沒有把 password 傳入 `GetUserLoginList`。
- `LoginSelectList.ashx.cs` 在無角色或發生錯誤時仍會經 finally 輸出 `Result`，並設定 `value="false"`、`message="Fail!"`；有符合非空 NickName 的玩家資料時才加入 Item 並設定成功。Node 相容路由必須保留此 XML envelope、欄位與錯誤分支，不能只回傳 JSON 或空字串。
- Nuxt 目前沒有 `LoginSelectList.ashx` 路由；唯一已存在的 legacy `.ashx` route 是 `ServerList.ashx.ts`。因此即使 CreateLogin 憑證橋接成功，Loading.swf 後續角色清單請求仍未由 Node 接手。
- `gameConfigUrl` 是 runtime config 必填值，程式沒有預設回退到 repo 內的 localhost config。正式部署需提供可由瀏覽器存取、且 REQUEST_PATH 已設定為實際 Request host/path 的遊戲設定檔；目前尚未驗證部署值。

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


## LoginSelectList Node 相容路由（2027-01-01）

- 已新增 `server/routes/LoginSelectList.ashx.ts`，對應原版 `REQUEST_PATH + LoginSelectList.ashx` 路徑。以 `username` 查詢 SQLite 的 `account_users`、`game_characters`，並左連結公會名稱；回傳原版 `Result` XML envelope 與 Item attribute 名稱。
- Item 的日期使用 `YYYY-MM-DDTHH:mm:ss`，對應 SWF `DateUtils.decodeDated()` 所需格式。XML attribute value 會做 XML escaping。
- 已知 SQLite 欄位目前只有角色 ID、帳號名稱、暱稱、Grade、Sex 及公會關聯；Repute、WinCount、TotalCount、Rename、VIP、EscapeCount 等欄位尚未在現行 schema 建模，因此目前輸出 0／false。這些是相容暫值，不是已還原的真實角色狀態。
- `IsFirst=2` 是根據目前 Nuxt migration 已建立角色、且 SWF bytecode 在 IsFirst > 1 時進入 DDT_Loading.swf 的推論值。尚未從本版 SQL procedure／角色建立流程確認其完整語義；目前僅適用已存在的 Nuxt game_characters，不代表已實作 SWF 角色建立流程。
- 原版 handler 讀取 password 但未驗證或使用，故本路由也沒有把 password 當成驗證依據；此行為保留了原 handler 的觀察結果，但同時代表端點仍可依 username 查詢角色資料。正式部署前應在完整登入 session flow 中補上伺服器端 launch ticket 綁定，而不是只靠此 legacy endpoint。
- 本路由是對現有 SQLite 模型的第一階段橋接；它沒有重現未知的 `SP_Users_LoginList` 可能副作用。外部版本的同名程序有額外 UPDATE 行為，不能視為本版證據。


## Request path compatibility correction (2027-01-01)

- The original Flash config declares `REQUEST_PATH=http://127.0.0.1/Request/`. Since the SWF appends `LoginSelectList.ashx` to this base path, the deployed endpoint path is `/Request/LoginSelectList.ashx`, not the root-level `/LoginSelectList.ashx`.
- Added Nuxt alias route `server/routes/Request/LoginSelectList.ashx.ts`, re-exporting the shared root handler. Both paths therefore use the same SQLite query, XML serializer, and authenticated-session guard; no duplicate implementation or divergent behavior.
- Deployment must set the external config's `REQUEST_PATH` to the Nuxt same-origin `/DDTank41/Request/` (or the actual configured app base path plus `/Request/`). The original localhost value is development-only and must not be used by browser clients.
- This fixes the path mismatch in the Node route surface. It does not yet prove Ruffle sends the Nuxt session cookie on the SWF's HTTP request; that remains a browser interoperability test.


## Ruffle HTTP credentials 與 launch response 安全性（2027-01-01）

- 檢查 `server/utils/auth.ts`：Nuxt session cookie 為 HttpOnly、Path=/、SameSite=Lax；HTTPS 部署才設 Secure。角色清單 Node route 以此 cookie 驗證登入帳號。
- 檢查 Ruffle JS API 文件：`credentialAllowList` 文件明確指出，SWF 請求預設使用 Fetch 的 `same-origin` credentials；載入頁面的同源 origin 自動允許 Cookie。只有跨來源 origin 才需額外加入 allow list，而且跨來源請求仍須符合 CORS 與 Cookie SameSite 規則。
- 因此，在 `/game`、SWF、外部遊戲 config 的 `REQUEST_PATH` 均指向同一 scheme/host/port 時，現有 session cookie 設定具備瀏覽器傳送條件；若 REQUEST_PATH 指向另一個 origin，現有 SameSite=Lax session 不構成可用的跨站認證方案。部署設定必須維持 Nuxt 同源，不能只新增 credentialAllowList 就宣稱可跨站。
- 這是根據 Ruffle API 文件與程式設定得出的傳送條件，不是實際瀏覽器封包擷取；仍需 Ruffle 0.8.0 實機確認。
- 發現 launch API 回傳短效遊戲登入憑證，但原回應沒有明確禁止快取。已在 `server/api/v1/game/launch.post.ts` 加入 `Cache-Control: no-store, private, max-age=0` 與 `Pragma: no-cache`。
- 原始 `CreateLogin.aspx.cs` 會將解密出的帳號與密碼都 Trim 並 ToLower，再呼叫 `PlayerManager.Add`；Nuxt 目前以小寫 temporaryPassword 產生 MD5 憑證，並將 Ruffle 的 key 轉大寫。這兩處大小寫轉換的端到端相容性仍須以實際 SWF TCP LOGIN 流程驗證，不能只由 CreateLogin 回應 0 推論成功。
- `rid`、`enterCode`、`isGuest`：Loading.swf 確實讀取這三個 Flash parameters，但目前 repo 中尚未找到可靠的 launch 值來源或預設語義；維持不傳假值，待追出原始啟動頁／呼叫端。
- 參考：Ruffle URLLoadOptions / credentialAllowList： https://ruffle.rs/js-docs/master/interfaces/Config.URLLoadOptions.html；MDN Fetch credentials：https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#including_credentials


## 舊版 LoginGame.aspx 啟動參數對照（2027-01-01）

- 找到舊版網站入口 `Tank.Flash/LoginGame.aspx.cs`。它先從 Session 取得 username/password，呼叫 `LoadingManager.Login` 驗證；成功後以 `Guid.NewGuid().ToString()` 產生臨時密碼。
- 舊端以 `MD5(name + password + time + LoginKey)` 產生簽章，呼叫 CreateLogin；收到字串 `0` 後，回傳 `FlashUrl + "?user=" + name + "&key=" + password.ToUpper()`。
- 這與 Nuxt `launch.post.ts` 的橋接順序一致：產生 GUID 臨時密碼、小寫密碼參與 MD5、CreateLogin 回應必須為 `0`、傳給 SWF 的 key 轉大寫。此處已由原始 C# 網站入口確認，不再只是格式推論。
- 舊版 `LoginGame.aspx.cs` 明確附加的 Flash query parameters 只有 `user` 與 `key`；沒有附加 `rid`、`enterCode`、`isGuest`。Loading.swf 讀取這三個欄位不代表它們是一般登入必要值；目前 Nuxt 不傳這三欄，反而符合舊網站入口已知行為。其他特殊入口是否會設定它們仍未知。
- 舊版 FlashUrl 的實際 appSettings 值未由此程式碼檔證實；因此 config 是否由 FlashUrl 自帶 query、或 SWF 自行解析預設值，仍需查部署設定。


## LoginSelectList XML 欄位型別核對（2027-01-01）

- 新增 `scripts/test-legacy-login-list.mjs`，驗證 Sex、XML attribute escaping、Item 成功 envelope、空暱稱及空清單失敗 envelope、IsFirst 與日期格式；並加入 `npm run test:migration`。
- 進一步追查 `Bussiness/PlayerBussiness.cs` 的 `InitPlayerInfo` 後，確認 SQL 的 `Sex` 欄位被轉型為 C# `bool`；`FlashUtils.CreateUserLoginList` 再將該 bool 寫入 XAttribute，因此 XML 正確輸出 `true/false`，不是數字 0/1。
- 曾短暫改成數字輸出，但此改動不符合 C# 型別語義，已立即回復 `player.sex === 1` 的布林序列化；測試也改為明確斷言 `Sex="false"/"true"`。
- 這次核對沒有保留錯誤的數字型別修正；最終結果以 C# reader cast、PlayerInfo 型別及 XAttribute 輸出三段證據為準。


## LoginSelectList 空暱稱列的結果語義（2027-01-01）

- 重新比對 `Tank.Request/LoginSelectList.ashx.cs`：只有 `GetUserLoginList` 回傳陣列長度為 0 時才保持失敗；只要資料列數大於 0，handler 即使因每筆 NickName 都是空字串而沒有加入任何 Item，仍會設定 `flag=true`、`message=Success!`。
- Node serializer 已依此拆開「查無資料」與「有資料列但沒有可顯示角色」：零列回傳失敗 envelope；非零列但過濾後零 Item 回傳成功且 self-closing 的空 Result envelope。
- 單元測試已覆蓋這兩種不同分支。這個差異會影響舊 SWF 對新建角色／空暱稱帳號的註冊流程判斷。


## Cross-repository missing-asset verification (2027-01-01)

本次依使用者指定的順序核查：先查原引用路徑，再查本倉庫其他路徑，最後查其他 DDTank 倉庫。此處的「確定缺失」是指目前 DDTank 4.1 資產集合中沒有可確認同版、可直接替換的檔案；不代表全網不存在同名檔。

### 目前可確認缺少同版資產的 4 個 UI SWF

| XML source 引用 | 本倉庫精確路徑 | 本倉庫其他路徑 | 其他倉庫搜尋結果 | 判定 |
|---|---|---|---|---|
| `ui/spain/swf/gameiii.swf` | 不存在 | `ui/vietnam/swf/` 無同名候選 | 找到 DDT-6600 / ddtank-reborn 的 `ui/turkey/swf/gameiii.swf`，但屬 6600/Turkey 資產，未證明與本專案 4.1 模組同版 | **本版資產缺失；外部異版候選，不可直接複製** |
| `ui/spain/swf/inviteFriends.swf` | 不存在 | `ui/vietnam/swf/` 無同名候選 | 搜尋到多個 DDTank 4.1 倉庫的同名 XML，但 XML 仍指向 Spain；未找到可核對的同名 SWF 二進位 | **目前可確認缺失** |
| `ui/spain/swf/loading.swf` | 不存在 | `ui/vietnam/swf/` 無同名候選；根目錄 `Loading.swf` 是啟動載入器，不是 UI 模組 | 找到 DDT-6600 / ddtank-reborn 的 `ui/turkey/swf/loading.swf`，但屬 6600/Turkey 資產；多個 4.1 倉庫的 XML 也保留相同 Spain 引用，未找到同版二進位 | **本版資產缺失；外部異版候選，不可拿根目錄 Loading.swf 代替** |
| `ui/spain/swf/lottery.swf` | 不存在 | `ui/vietnam/swf/` 無同名候選 | 找到 DDT-6600 的 `ui/turkey/swf/lottery.swf`，並有 6600 資產盤點；沒有證據證明它與本版 XML／AS3 類別相容 | **本版資產缺失；外部異版候選，不可直接複製** |

### 其他倉庫交叉查核範圍

檢查了 `pnkl1999/DDTank41`、`AloneInAbyss/ddtank-server-files-remake`、`nhhyhthnnl/ddtank-src`、`phucdz2kk4/Gunny`、`MatheusPBC/DDTank-Settlers-of-Cucumber`、`thurdev/ddtank-reborn`、`tohru48/DDT-6600` 的 repository tree，並以 GitHub code search 查詢四個檔名。前三個及其他 4.1 倉庫可找到同名 XML／啟動 Loading.swf，但沒有找到四個缺失 UI 模組的同版二進位；6600 倉庫的 Turkey 資產只作為異版參考。

### 尚未列為確定缺失的 85 個引用

原先 85 個 Spain/zh_cn 引用在本倉庫可找到 Vietnam 目錄下的同名 SWF 候選。它們屬於「檔案存在、路徑／語系不一致」，不是缺檔；但在比對 SWF 版本、文件類別、ABC 符號及模組設定前，不應批次覆蓋 XML 路徑。

### 結論

- **目前確定缺少同版可用資產：4 個**（gameiii、inviteFriends、loading、lottery）。
- **85 個不是缺檔**：本倉庫已有 Vietnam 同名候選，待做版本與模組相容性比對。
- **外部 6600/Turkey 同名檔不視為可用替代品**，除非後續完成二進位及依賴相容性驗證。
- 本次只更新研究日誌，未將未驗證的異版 SWF 複製進正式資產目錄。


## Same-name UI SWF recovery result (2027-01-01)

最新 CI audit 在實際 staging 後檢查 `ui/vietnam/xml/xml.png` 的 96 個 active XML source references：

- 95 個引用路徑存在，1 個仍缺：`ui/spain/swf/inviteFriends.swf`。
- 已按「本倉庫先、其他倉庫後」原則，將本倉庫 Vietnam 目錄內同名的 `gameiii.swf`、`loading.swf)、`lottery.swf` 複製到 XML 指定的 Spain 目錄；另有其他同名語系路徑副本。
- 外部同名候選雖已找到，但本倉庫存在同名檔的項目不採用外部版本。異版候選與來源雜湊見 `Nuxt/FLASH_ASSET_SOURCES.md`。
- `inviteFriends.swf` 已查本倉庫與多個 DDTank 4.1／相關公開倉庫，仍未找到同名二進位檔；不以 `invite.swf` 或其他不同檔名模組代替。
- CI run `53093291223` 的 migration tests、Loading.swf method disassembly、Launcher.swf decompression/inspection 與 Nuxt production build 均成功。Ruffle 瀏覽器端載入、登入、大廳及戰鬥流程尚未驗證。

本次結果更新並取代前述「85 個候選、4 個 unresolved」的舊資產統計。


## 2027-01-01 — 登入／遊玩阻塞點重新核對

- `Nuxt/nuxt.config.ts` 將 `gameLaunchEnabled` 預設為 `false`；`.env.example` 亦明確設定 `NUXT_GAME_LAUNCH_ENABLED=false`。因此未提供部署環境覆寫時，`/api/v1/game/launch` 會在建立臨時憑證前回傳 HTTP 503「遊戲入口尚未啟用」。這是目前程式可直接確認的啟動阻塞，不是 SWF/Ruffle 載入失敗。
- 即使開啟開關，launch route 還要求 `NUXT_GAME_LOGIN_URL`、`NUXT_GAME_LOGIN_KEY`、`NUXT_GAME_CONFIG_URL`、`NUXT_GAME_SOCKET_PROXY_PUBLIC_URL`、`NUXT_GAME_SOCKET_PROXY_SECRET`、`NUXT_GAME_SOCKET_TARGETS` 全部有效；其中登入服務必須回傳 HTTP success 且 body 精確為 `0`，否則 route 回傳 502/503。範例檔目前使用 `legacy.example.invalid` 與佔位密鑰／位址，不能作為可用部署設定。
- 不可為了讓按鈕看似可用而把預設開關改成 true，也不可把範例網域或佔位密鑰當成真實服務。必須先接上實際舊版 CreateLogin 服務、LoginKey、同源 config.xml 及可達的 WebSocket-to-TCP proxy／遊戲 TCP target。
- `GameRuffle.vue` 將 `socketProxy` 放在 `player.ruffle().load({...})` 的 per-movie `URLLoadOptions` 中；已核對 Ruffle 官方 API，該選項確實支援，不能把它誤判為傳參位置錯誤。
- `inviteFriends.swf` 交叉檢查：目前 `DDT-For-JS` tree 只有 `invite.swf`（37,846 bytes），沒有同名 `inviteFriends.swf`；`pnkl1999/DDTank41`、`MatheusPBC/DDTank-Settlers-of-Cucumber`、`thanvietduc1997/ddtank41`、`tohru48/DDT-6600` 等已查 tree 亦未找到該 basename，搜尋結果仍只有 XML 引用。`invite.swf` 與 `inviteFriends.swf` 不同名，不得直接替代。
- 最新 commit `e56cffcb34d3f64eb0c01e6715526463681b2cc2` 的 CI run `53093577811`：npm ci、Nuxt test server 啟動、typecheck 與完整 migration regression、Loading SWF method disassembly、Launcher SWF ZWS/LZMA inspection 均已成功；查詢當下 Nuxt production build 仍在執行。此 CI 不包含真實舊登入服務、可用遊戲 TCP 主機或瀏覽器 Ruffle 端到端測試。

