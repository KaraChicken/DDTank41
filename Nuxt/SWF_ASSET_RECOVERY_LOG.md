# SWF 資源補齊暫存日誌

> 工作分支：`DDT-For-JS`  
> 更新日期：2027-01-01  
> 用途：跨對話保存 SWF 資源缺失排查與補齊進度。此文件是工作日誌，不取代 `AI-KNOWLEDGE` 正式研究結論。

## 使用者指定的處理規則

當 SWF/XML 引用的資源路徑不存在時，依序處理：

1. 先在目前 `KaraChicken/DDTank41` 倉庫內搜尋同名檔案。
2. 倉庫內沒有，再搜尋其他 DDTank 倉庫。
3. 找到檔案後，核對檔名、格式、版本／語系及引用關係，再複製到被引用的正確路徑。
4. 不得只因檔名相同就盲目覆蓋；不確定相容性時標記待驗證，保留來源倉庫、分支／commit、原始路徑及雜湊。
5. 每次排查、複製、驗證結果都追加到本文件。不可把「找到 XML 引用」誤報成「已找到 SWF 二進位檔」。

## 已確認：目前倉庫的 SWF 路徑

- `Source Flash/FlashSV1/ui/vietnam/swf/` 存在，分支樹中有大量 SWF 檔案。
- 現有 XML（位於 `ui/vietnam/xml/`，包含壓縮檔 `xml.png`）的部分 `source` 欄位卻指向 `ui/spain/swf/...`。
- 因此首先要區分「路徑／語系目錄不一致」與「實際二進位資源缺失」。不能把所有缺失都直接判定為沒有資源。
- 現有稽核程式 `Nuxt/scripts/audit-flash-ui-assets.mjs` 會檢查 XML 的 source 路徑，並以 `ui/vietnam/swf/` 中的 basename 搜尋候選檔；但目前只將同名候選列為報告，尚未自動補檔。

## 已查到的跨倉庫線索

以下搜尋結果證實其他倉庫有相同 XML 引用／DDTank UI 資源線索，但尚未逐一確認所有目標 SWF 二進位檔是否存在，故不可直接視為已取得資源：

- `pnkl1999/DDTank41`：有 `Source Flash/FlashSV1/ui/vietnam/xml/inviteFriends.xml`，其中 source 指向 `ui/spain/swf/inviteFriends.swf`。
- `AloneInAbyss/ddtank-server-files-remake`：有相同路徑結構及 `inviteFriends.xml` 線索。
- `MatheusPBC/DDTank-Settlers-of-Cucumber`：有 `Client/Flash/ui/vietnam/xml/inviteFriends.xml` 線索。
- `phucdz2kk4/Gunny`：有 `Tank.Flash/flash/ui/vietnam/xml/inviteFriends.xml` 線索。
- `thanvietduc1997/ddtank41`、`nhhyhthnnl/ddtank-src`：搜尋到相同 XML 引用線索。
- `thurdev/ddtank-reborn`、`tohru48/DDT-6600`：搜尋到較新／不同語系的 UI SWF 名稱與 Turkish 路徑線索；只能作為交叉比對來源，不能未經版本核對直接替換 4.1 資源。

## 目前尚未完成

- 尚未對每一條缺失引用執行「本倉庫 basename 搜尋 → 其他倉庫同名二進位搜尋 → 版本／檔案雜湊比對」的完整流程。
- 尚未從其他倉庫複製任何 SWF 資源。
- 尚未執行補檔後的完整資源稽核，也尚未以 Ruffle 實際載入驗證。
- 不應宣稱 SWF 資源缺失問題已修復。

## 下一步執行清單

- [ ] 解析 `xml.png` 中所有啟用 XML 的 `source` 引用，輸出唯一 SWF 目標清單。
- [ ] 對每個目標先掃描目前倉庫所有目錄（不只 `ui/vietnam/swf`），以大小寫不敏感方式比對 basename。
- [ ] 對本倉庫找不到的目標，逐一搜尋已知 DDTank 倉庫及 GitHub 全域程式碼／路徑索引。
- [ ] 下載候選二進位檔，檢查檔案類型、大小、SWF header／版本及 SHA-256；相同檔名但不同內容要分開記錄。
- [ ] 優先採用同一遊戲版本、同一 UI 模組的資源；若只有其他版本或語系，先標記相容性風險。
- [ ] 將確認可用的資源複製到 XML 實際引用的路徑，保留原有資源並記錄來源。
- [ ] 重跑 `node Nuxt/scripts/audit-flash-ui-assets.mjs --strict`，再用原版 SWF + Ruffle 驗證載入。

## 操作紀錄

### 2027-01-01 — 初步盤點

- 已讀取 `Nuxt/scripts/audit-flash-ui-assets.mjs`，確認其解析 `ui/vietnam/xml/xml.png` ZIP 內容及 active XML 的 `source` 屬性。
- 已確認稽核目前只在 `ui/vietnam/swf` 以 basename 找候選，沒有遍歷整個倉庫，也沒有跨倉庫自動搜尋／複製。因此現有報告的 unresolved 數字不能當作全倉庫、全 GitHub 搜尋後的最終缺檔數。
- 已找到多個其他 DDTank 倉庫具有相同 XML source 路徑的搜尋線索；尚未確認它們是否提供可直接使用的 SWF 二進位檔。
- 本次沒有複製任何資源；下一輪應先擴大目前倉庫的全目錄搜尋，再針對剩餘缺項搜尋其他倉庫。


## 2027-01-01 — 按使用者指定順序完成同名檔優先修正

本次重新核對分支 `DDT-For-JS` 的完整 Git tree，修正先前資源補齊紀錄中的候選判定：

- `ui/spain/swf/gameiii.swf`、`loading.swf`、`lottery.swf` 在原倉庫其實都有同名檔，位於 `ui/vietnam/swf/`。因此依「本倉庫優先」規則，已將這三個本地檔案複製到 XML 指定的 Spain 路徑，取代先前誤選的外部版本候選。
- 三個複製來源的 Git blob SHA 分別為 `304d5a57789f108c24c266a45e5f177faef97ff3`、`31ec3a01488617712b236669aba5a4a2dea0605a`、`05d043565bbdd0518c7d0488acbaca6950425569`。目的路徑現在應與來源 blob SHA 完全一致。
- 曾找到的外部同名檔保留在 `Nuxt/FLASH_ASSET_SOURCES.md` 作為未採用候選，不覆蓋本倉庫版本。
- `inviteFriends.swf` 仍是唯一未找到的同名二進位檔；已檢查目前倉庫及多個 DDTank41 fork／相關倉庫，沒有找到可確認的同名 SWF，只有 XML 引用。
- CI run `53093291223`（commit `042e3a6be646313ed634e90e06acbbb0638b55bc`）已通過 migration regression、Loading.swf ABC disassembly、Launcher.swf ZWS/LZMA inspection 及 Nuxt build。該次 runtime asset audit 結果為 96 個引用中 95 個精確路徑存在、1 個缺失（inviteFriends）；資產 staging 輸出 339 個檔案。這不等於已完成 Ruffle 實機登入／遊戲驗證。

此節更新取代本文件前段「四個 UI SWF 均缺少同版資產」的舊判定；該舊數字已過時。
