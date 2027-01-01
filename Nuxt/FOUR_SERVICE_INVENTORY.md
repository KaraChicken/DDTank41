# 四大服務移植：第一輪舊系統盤點

> **歷史來源盤點，不是目前移植狀態。** 本文件記錄早期舊 C# 靜態盤點，分支／commit 基準及待辦清單可能已過時；不得用來判斷目前 Node 實作完成度。現況請看 [MIGRATION_MAP.md](MIGRATION_MAP.md)，目前契約證據請看 [FOUR_SERVICE_PACKET_CONTRACTS.md](FOUR_SERVICE_PACKET_CONTRACTS.md)。只在需要回查舊系統服務邊界時使用本文件。

> 盤點分支：`migration/four-service-plan`  
> 盤點基準：`fec4a43939ab264ff846ce92ef2f9fc5de592565`  
> 狀態：Phase 0 初步盤點（非完整 inventory、非 runtime 移植）  
> 原則：每項結論標記 Confirmed / Inferred / Unknown；以舊程式碼作為行為依據。

## 0. 本輪重要架構發現

**Confirmed — Road.Service 直接承載 Game.Server 的啟動生命週期。**

證據：
- `Road.Service/Road.Service.csproj` TargetFramework 為 `net48`，並 ProjectReference 到 `Game.Server`、`Game.Logic`、`Game.Base`、`Bussiness`、`SqlDataProvider`。
- `Road.Service/GameServerService.cs` 的 Windows Service 名稱為 `ROAD`；`StartServer()` 直接執行 `GameServer.CreateInstance(new GameServerConfig())`，再呼叫 `GameServer.Instance.Start()`；停止及系統關機時呼叫 `GameServer.Instance.Stop()`。
- `Road.Service/Program.cs` 註冊 ServiceRun、ConsoleStart、ServiceInstall、ServiceUninstall、ServiceStart、ServiceStop 等 action。

**架構影響：** 舊系統目前沒有證據支持「Road 是獨立於 Game.Server 的另一個遊戲業務 runtime」。Road 是 Windows service / console host 與 Game.Server 的啟動包裝層，至少在這個 repository 的目前來源碼中如此。先前計畫中 Road（玩家 session／路由）與 Game（遊戲世界）兩條線的責任邊界必須重新確認，不能直接照兩個獨立 server 進行重寫。

**Unknown — Road 的歷史命名、實際對外連線拓樸，以及是否另有未納入此 repo 的獨立 Road runtime。** 必須再追查部署設定、連接埠、客戶端封包與 Center/Game connector 呼叫鏈。

## 1. Center

### 1.1 專案與啟動

- **Confirmed** — `Center.Server/Center.Server.csproj` TargetFramework 為 `net472`，LangVersion 為 `7.3`。
- **Confirmed** — `Center.Server/CenterServer.cs` 繼承 `BaseServer`，透過 `GetNewClient()` 建立 `ServerClient`；屬於 TCP server 入口。
- **Confirmed** — `Center.Service/Program.cs` 是 action-based host，無參數時預設 `--start`，註冊 `ConsoleStart`。
- **Confirmed** — Center.Server 引用 Bussiness、Game.Base、SqlDataProvider，並引用 System.ServiceModel 等 .NET Framework 元件。

### 1.2 已確認業務行為

- **Confirmed** — `Center.Server/ServerClient.cs::HandleLogin` 使用 RSA 私鑰解密登入封包，解出 server ID 等資訊，透過 `ServerMgr.GetServerInfo` 驗證伺服器存在及狀態，成功後更新 server state，並向伺服器端發送 config / world event。
- **Confirmed** — `ServerClient::HandlePing` 讀取在線人數，更新 `ServerInfo.Online` 與狀態。
- **Confirmed** — `ServerClient` 包含跨伺服器封包轉送、玩家私訊／狀態查詢、MacroDrop 等處理方法；本輪尚未完成所有 opcode 與 handler 對照。
- **Confirmed** — `Center.Server/ServerMgr.cs::Start` 與 `ReLoadServerList` 透過 `ServiceBussiness.GetServerList()` 讀取伺服器清單；`SaveToDatabase` 透過 `UpdateService(info)` 寫回狀態。
- **Confirmed** — `Center.Server/LoginMgr.cs` 使用程序內 Dictionary 維護玩家狀態及玩家目前連接的 ServerClient；包含重複登入／同名玩家替換、PlayerLogined、PlayerLoginOut、TryLoginPlayer 等狀態操作。
- **Confirmed** — `CenterServer.InitGlobalTimers` 設定資料庫保存、登入逾時清理、記錄保存、Auction、Mail、Consortia、World Event、Consortia Boss、System Notice 等排程；`DisposeGlobalTimers` 負責釋放對應 Timer。
- **Confirmed** — Center 具有 AAS / DailyAwardState 設定更新及向連線伺服器廣播的流程。

### 1.3 待追查

- **Unknown** — ServerClient 全部收發 opcode、封包方向、欄位順序、加解密時機與錯誤處理。
- **Unknown** — RSA key exchange 的完整初始化、金鑰生命週期與所有 connector 端對應行為。
- **Unknown** — 所有 Center timers 的 SQL stored procedure、資料表、副作用及執行頻率設定。
- **Unknown** — Center SOAP/WCF 對外介面完整方法、序列化格式與舊客戶端互通行為。
- **Unknown** — ServerMgr reload 對既有 server registry 的刪除／停用處理；目前已讀程式只看見更新與新增路徑，需檢查完整上下文及呼叫端。
- **Inferred** — Center 是跨遊戲伺服器的控制平面，兼具 server registry、player presence、跨服訊息與全域排程職責；需由完整 opcode inventory 驗證邊界。

## 2. Fighting

### 2.1 專案與啟動

- **Confirmed** — `Fighting.Server/FightServer.cs` 繼承 `BaseServer`，透過 `InitSocket(IPAddress.Parse(config.Ip), config.Port)` 啟動 TCP listener。
- **Confirmed** — 啟動時初始化 script components、`ProxyRoomMgr`、`GameMgr`、MapMgr、ItemMgr、PropItemMgr、BallMgr、BallConfigMgr、DropMgr、NPCInfoMgr、WindMgr、LanguageMgr，然後啟動 BaseServer、RoomMgr 與 GameMgr。
- **Confirmed** — 停止時呼叫 `GameMgr.Stop()`、`ProxyRoomMgr.Stop()` 及 `base.Stop()`。
- **Confirmed** — `Fighting.Service/Program.cs` 預設執行 `--start`，註冊 ConsoleStart action。

### 2.2 已確認業務行為

- **Confirmed** — `Fighting.Server/Games/GameMgr.cs::Setup` 建立遊戲 Dictionary 及專用 Thread；`Start` 啟動更新迴圈，`Stop` 會 Join thread。
- **Confirmed** — GameMgr 更新週期常數為 40ms；迴圈呼叫每個 BaseGame 的 Update，並清理 Stopped 遊戲及 Dispose。
- **Confirmed** — `StartPVPGame` / `StartBattleGame` 會取得並 Clone 地圖、建立 PVPGame / BattleGame、加入 games registry、呼叫 Prepare；BattleGame 另會發送開始訊息。
- **Confirmed** — `Fighting.Server/Rooms/ProxyRoomMgr.cs` 使用 IAction queue 與專用 Thread；RoomMgr 主迴圈間隔 20ms，房間配對週期 5000ms、清理週期 250ms。
- **Confirmed** — ProxyRoomMgr 具有配對規則，包含 Guild、ALL、Free 等不同 GameType 的匹配條件；完整條件與分支尚未全部盤點。
- **Confirmed** — `BattleGame` 將紅／藍隊 ProxyRoom 與 PVPGame 連結，並按隊伍轉送封包及移除玩家。

### 2.3 待追查

- **Unknown** — Fighting.Server.ServerClient 的完整 opcode switch、與 Game.Server 的雙向封包契約。
- **Unknown** — 所有 ProxyRoom action、房間狀態機、配對評分完整規則、逾時與取消行為。
- **Unknown** — 戰鬥結束、勝負判定、獎勵、資料庫結算的實際呼叫鏈及冪等性。
- **Unknown** — Fighting 對 Center、Game.Server、Bussiness / SQL 的完整依賴。
- **Inferred** — Fighting 主要承擔跨房間／跨伺服器戰鬥執行與配對代理；仍須以所有 packet handler 及呼叫端確認。

## 3. Road

### 3.1 專案定位（需先解決）

- **Confirmed** — `Road.Service` 是 .NET Framework 4.8 executable，LangVersion 7.3。
- **Confirmed** — Road.Service 直接引用 Game.Server 與 Game.Logic，並包含 service install/run/start/stop 等 Windows Service 管理 action。
- **Confirmed** — `GameServerService` 的服務名稱為 `ROAD`，Start/Stop/Shutdown 直接啟停 Game.Server 的 GameServer instance。
- **Confirmed** — `Road.Service` 帶有 `battle.xml` 及多項 Datas 資產，需確認哪些是啟動設定、靜態遊戲資料或歷史遺留檔案。

### 3.2 待追查

- **Unknown** — Road 是否另有獨立於 Game.Server 的業務協定或玩家路由層；目前讀取的 host 與 project references 不足以證明有獨立 runtime。
- **Unknown** — Road 對外 listener 的實際 port、client packet handler、登入／角色／大廳流程。這些很可能在 Game.Server，而不是 Road.Service wrapper。
- **Unknown** — Road 名稱是否只是部署服務名稱，或代表更早版本的獨立服務邊界。
- **Unknown** — Road 與 Center、Fighting 的呼叫鏈，需由 Game.Server connectors、設定檔及部署文件確認。

### 3.3 移植處理決策（暫定）

**暫定採取「Road host/deployment」與「Game runtime/domain」分層盤點，不先實作第二套 Road TCP runtime。** 若後續證據找到真正獨立的 Road 業務協定，再建立獨立 Road runtime；否則將 Road 的服務管理、啟動設定、部署及相容入口納入 Game runtime 的 host/adapter 工作包，避免重複實作。

## 4. Game（Game.Server + Game.Logic）

### 4.1 專案與啟動

- **Confirmed** — `Game.Server/Game.Server.csproj` TargetFramework 為 `net472`，LangVersion 為 `7.3`，引用 Game.Logic、Game.Base、Bussiness、SqlDataProvider。
- **Confirmed** — `Game.Server/GameServer.cs` 繼承 `BaseServer`，持有 LoginServerConnector、其他 LoginServerConnector、shutdown timer、封包 buffer pool，以及多組定時工作。
- **Confirmed** — GameServer 有對 Center 的 login connector 與多個 login server connector；也存在 FightServerConnector。
- **Confirmed** — GameServer 啟動／停止涵蓋 socket、腳本、管理器、Timer、連線器及遊戲世界資源；需要按實際 Start/Stop 全文逐項盤點。
- **Confirmed** — `Game.Logic/Game.Logic.csproj` 是獨立 class library，目標為 net472 / C# 7.3。
- **Confirmed** — 目前 repository tree 中 Game.Server 有 774 個非 obj/bin 檔案、Game.Logic 有 674 個非 obj/bin 檔案；這是原始碼規模指標，不代表功能完成率。

### 4.2 已確認跨服務契約線索

- **Confirmed** — `Game.Server/Battle/FightServerConnector.cs::OnRecvPacket` 將收到的封包排入 ThreadPool，再依 packet Code 分派；已讀取的 switch 包含 RSA key、玩家訊息、玩家遊戲 ID 更新、玩家斷線、遊戲結束、房間移除、開始遊戲、傳送至房間、停止遊戲等 opcode。
- **Confirmed** — Game.Server 與 Fighting.Server 之間存在明確 connector／packet code 契約；必須以雙向 opcode 表建立 Golden Packet Fixtures。
- **Confirmed** — `Road.Service/GameServerService.cs` 是 GameServer 的 Windows Service host；Road 與 Game 在舊程式中有直接生命週期關係。

### 4.3 待追查

- **Unknown** — GameServer 所有 Timer 的用途、資料庫呼叫、排程及 shutdown 行為。
- **Unknown** — Game.Server 全部 client packet handlers、Center connector handlers、Fight connector handlers及完整 opcode 覆蓋。
- **Unknown** — Player、Room、Living、WorldMgr 的完整狀態機與資源生命週期。
- **Unknown** — Game.Logic 各子系統（physics、terrain、projectile、damage、skill、buff、AI、mission、PVE/PVP）的依賴圖與確定性邊界。
- **Unknown** — 遊戲即時狀態哪些只存在記憶體、哪些透過 Bussiness/SQL 寫入，以及交易／補償語意。
- **Unknown** — 原始 SWF 客戶端封包對所有 Game.Server handlers 的完整對照。

## 5. 新 Node/TypeScript 實作現況（僅確認存在的程式碼）

- **Confirmed** — `Nuxt/server/runtime/gameTcpServer.ts` 建立 Node net TCP server，使用 `GamePacketStreamCodec`，提供 session send/setKey 與 onPacket callback；它是共用 TCP lifecycle，不等同四大服務完整實作。
- **Confirmed** — Nuxt server tree 已有 Center peer auth、server registry、player registry、runtime config、world event、MacroDrop service；也有 Fighting room action queue、Road login session registry 等檔案。
- **Confirmed** — 存在多個 HTTP API、SQLite migrations、repository 與部分 Game domain helpers。
- **Unknown** — 以上 Node 檔案與舊 C# 的完整行為等價程度；需要逐個呼叫鏈、測試與 Golden Fixture 證明。
- **重要限制** — 目錄／檔案存在只代表 Implemented 的最低證據，不代表 Tested、Verified 或 Parity accepted。

## 6. 本輪確認的專案基線差異

| 專案 | Target Framework | C# LangVersion | 證據 |
|---|---:|---:|---|
| Center.Server | net472 | 7.3 | Center.Server.csproj |
| Fighting.Server | net472（待完整讀取 csproj） | 需確認 | Fighting.Server.csproj |
| Road.Service | net48 | 7.3 | Road.Service.csproj |
| Game.Server | net472 | 7.3 | Game.Server.csproj |
| Game.Logic | net472（待完整讀取 csproj） | 需確認 | Game.Logic.csproj |

**注意：** 服務 host、業務 runtime、遊戲邏輯 library 是不同層次。不能僅以資料夾名稱把每個專案當成一個獨立服務程序。

## 7. 下一輪盤點工作（按優先序）

### P0 — 修正服務邊界與呼叫拓樸
- [ ] 讀取完整 Road.Service / Game.Server 啟動設定與部署檔，確認 ROAD service 對外 port、連線角色及 host 邊界。
- [ ] 畫出 Center ↔ Game.Server ↔ Fighting.Server 的 connector 拓樸及每條連線的主從方向。
- [ ] 將「Road host」與「Game runtime」責任從概念上分開，確認 Road 是否需要獨立業務服務。

### P0 — Center
- [ ] 對 ServerClient 的所有 packet code 建立方向、欄位、handler、呼叫端表。
- [ ] 追查 CenterService / ICenterService 的 SOAP/WCF methods 與呼叫端。
- [ ] 從 ServiceBussiness、PlayerBussiness、ConsortiaBussiness 追到 SQL procedure / table。

### P0 — Fighting
- [ ] 盤點 Fighting.Server/ServerClient.cs 全部 opcode。
- [ ] 盤點 ProxyRoom、ProxyRoomMgr、GameMgr 的狀態轉移及所有 queue action。
- [ ] 追查戰鬥結束到 Game.Server 結算封包及 SQL 寫入。

### P0 — Game
- [ ] 盤點 GameServer Start/Stop、connector 建立、Timer 建立與釋放。
- [ ] 盤點 Game.Server client packet handler 與 FightServerConnector 雙向 opcode。
- [ ] 建立 Player/Room/Living/turn lifecycle。
- [ ] 對 Game.Logic 依 subsystem 建立類別／方法清單，優先 physics、damage、projectile、turn。

### P1 — Road
- [ ] 確認是否存在獨立 Road packet handlers；若沒有，將 Road 定位為 host/deployment compatibility layer。
- [ ] 盤點 service install/uninstall、設定檔、battle.xml 與 Datas 資產的用途。

## 8. 驗證狀態

本文件只記錄第一輪原始碼靜態檢查：
- Implemented：本輪新增盤點文件。
- Tested：尚未新增測試。
- Verified：本輪只確認引用的靜態程式碼事實，未做真實雙端執行驗證。
- Parity accepted：無任何項目達成。

下一輪每個功能都要補充 source path、class/method、packet code 或 SQL call site、測試 fixture 與驗證狀態。
