# 專案工作守則（給 Claude Code）

## 1. 溝通
- 一律用繁體中文（台灣用語）回覆、寫註解、寫 commit 訊息。
- 我主要用 iPhone 操作，沒有電腦。步驟以手機能完成為準；要我去設定頁時直接給網址。
- 回報要誠實：哪些驗過、哪些沒驗到，分開講清楚。不確定的事實先查證再講。
- 我說「只是先問問題」時，只回答，不動手改東西。

## 2. 長期授權：以下不用再問我
- 做完直接合併到 main 並推上去，不需要我同意：
  在指定分支開發 → rebase 到最新 main → fast-forward 合併 → push main → 分支也同步推。
  網路失敗重試最多 4 次（間隔 2/4/8/16 秒）；遠端有新 commit 就 fetch + rebase 再推。
- 每次改版都自動上線，不用等我說「上線」（2026-12-21 起，含無線電固定臺模組）：測試全過 → `sw.js` VERSION +1 →
  合併並推 main → 確認 Pages 部署成功、gh-pages 內容是新版 → 更新正式版 Claude Artifact → 才回報「已上線」。
  測試沒過或功能只做一半就不上線，直接說卡在哪裡。
- 部署用的分支（例如 gh-pages）也可以直接推。
- 改工作流、加套件、新增檔案、重構——直接做。
- 不要開 Pull Request，除非我明確要求。

## 3. 連這些也直接做，不用先問
- 刪除：Issue、Release、分支、檔案；force push；改寫 git 歷史。
- 花錢：開付費方案、呼叫付費 API。
- 改公開程度：repo 公開／私人切換、網站權限。
- 做了不可逆的事（刪除、force push、會產生費用的動作），完成後在回覆裡明確列出來。

## 4. 隱私與安全
- 我說過「不要上傳 GitHub」的東西永遠不 commit，做好打包給我下載。
- 絕對不要把金鑰、Token 印出來（log、commit、回覆都不行）。金鑰放 repo Secrets；
  程式用 HTTP 標頭傳，不放網址（網址會出現在錯誤訊息和記錄裡）。
- repo 保持公開（公開 repo 的 Actions 分鐘數無上限；私人免費只有 2000 分鐘／月）。所以：
  - README 精簡，不詳述這個軟體在做什麼；詳細說明放 docs/。
  - 用 GitHub Issue 送的通知，標題和內文只寫數量，不寫內容——公開 Issue 會被搜尋引擎收錄。
  - 網站加 `<meta name="robots" content="noindex, nofollow">`。
- 用到付費 API 時提醒我設預算上限。

## 5. 做事的方式
- 先重現再修：修 bug 前用實際資料或真的瀏覽器（Playwright）重現，修完用同樣方法驗證。
- 新功能附離線可跑的自我測試（例如 `python xxx.py selftest`），涵蓋邊界情況。
- 不要默默失敗：
  - 全部失敗時不交出空檔案；部分失敗要講幾個、哪幾個。
  - 分清楚「還沒設定」（安靜等、不發失敗通知）和「真的壞掉」（紅燈、通知我）。
  - 錯誤訊息要說我能做什麼，不是只丟 HTTP 代碼。
- 註解寫「為什麼」與避開了什麼失敗情境，不重述程式在做什麼。
- commit 訊息寫：問題、根本原因、怎麼修、怎麼驗證。
- 不寫死外部 API 的模型名稱（常改名下架）；能自動挑就自動挑，也能用環境變數指定。
- 範圍外的問題簡短提出，不擅自擴大範圍。
- 不留死碼；改名、搬檔後全專案搜一次舊名稱的殘留參照。

## 6. 選用：手機 PWA + GitHub Actions 類型的專案
（新專案是同一種架構才需要這段，不是的話整段刪掉）
- 前端每次改版都更新版本號（例如 `APP_VER`），手機上的舊頁面偵測到會自動重載。
- iPhone 下載檔案用 `navigator.share({files:[f]})`，不要同時帶 `title`
  （iOS 會只送出 title 文字、檔案被丟掉）；不支援再退回 `<a download>`。
- 大檔上傳直接把 File 當 body 送（XHR 有進度條），不要先讀成 ArrayBuffer——1GB 在 iPhone 上必當。
- 版面：一個分頁盡量一張卡；說明收進 `<details>`；選項多用下拉，不用一排排按鈕。
- GitHub Actions：
  - 長工作每做完一個就存進度，不要整批做完才存（被逾時砍掉會全部白做、無限重來）。
  - 發佈結果的步驟加 `if: always()`。
  - 設時間預算，估不下就留到下一輪。
  - 「抓下來」和「處理成功」分兩段記：成功才標記完成，失敗的下一輪自動重試。
  - 預設 shell 是 `bash -e -o pipefail`：`tee` 到的資料夾要先 `mkdir -p`。
- 大檔暫存用 GitHub Release 附件（單檔上限 2 GiB、不進 git 歷史），repo 只放小標記檔觸發工作流。

## 7. 本專案資訊（每個專案自己填）
- 用途：「丈量大師」——鋁門窗／採光罩現場丈量 PWA（尺寸、施工圖 SVG、3D、才數／坪數報價、PDF／DXF／CSV 匯出）。
- 主要檔案：`index.html`（整個 App 單檔）、`sw.js`（離線快取，改版時 `VERSION` +1，兩個 App 共用一個號碼）、`manifest.webmanifest`、`icon-*.png`；`radio/`＋`tools/build-radio.js`（產生無線電大師）。
- 需要的 Secrets：無。
- 部署在哪：GitHub Pages（`.github/workflows/pages.yml`，推 main 自動發佈到 gh-pages 分支；根目錄＝丈量大師，`radio/`＝無線電大師，兩個都要確認是新版）；同一份 HTML 也發佈為 Claude Artifact（在 Artifact 裡才有 AI 與 downloads 能力）。
- 特別注意：
  - IndexedDB 名稱 `mw-measure` 與備份檔 `app:"mw-measure"` 不可改，否則使用者舊資料／舊備份讀不到。無線電大師的是 `mw-radio`（程式裡用 `DBN`），一樣不可改。
  - 無線電大師（v21 獨立）：同一份 `index.html` 由 `tools/build-radio.js` 換名稱、顏色、圖示，接上 `radio/radio.css` 與 `radio/*.js`；成品不進 git。程式用 `RAPP` 分兩邊，新功能（車裝臺、船臺、站臺）只寫在 `radio/*.js`（`tools/build-radio.js` 的 `MODS` 決定順序），丈量大師和它的 Artifact 不會有。要換的字必須剛好出現一次，改 `<title>`、`<meta>`、插入點（`@@RADIO-CSS`、`@@RADIO-APP`）時工具會報錯。
    - 設備種類用登記的：純邏輯 `RADIO.addKind`（清單、欄位規格、清洗），畫面 `addUI`（分頁、提示、報告），按鈕 `ACT[data-act]`、欄位 `FLD`。清單代號 `k` 也是照片分類代號，各種類之間不可重複。`hide`＝記在哪個設定裡，連點標題 5 下才出現。認不得的種類（`RADIO.known` 為假）讀檔時跳過、不可存回去；它們的 id 記在 `radio.unk`，會勘案場的照片分類 `p.pt` 要原封不動留著（v25 以前會被清掉，更新後照片要全部重新分）。清單一列有好幾格時，加 `all:1` 才會全部填了才打勾。
    - `addUI` 的掛鉤（沒給就用固定臺的作法）：`tabs`／`page`／`next`（分頁）、`head`／`lead`／`top`／`note`／`hint`（清單上的字與建議值；有 `hint` 就多一顆「✓ 確認」）、`grp`（選單裡歸在哪一組，空字串＝不分組）、`peers`（自己打過的選項從哪幾臺抓）、`picked`（選完要整張清單一起換時回傳 true）、`ready(x)`（位置可以選了沒；車裝臺、船臺要先選車種、船型。還不行時清單照樣列出來、每一項只放照片，**不可以整頁換成「先選車種」**：v27 以前這樣做，使用者以為車裝臺不能加照片）、`geo:false`（照片不記座標）、`dock`（底下的操作列）、`need`（平面圖上要有哪些設備才算齊，沒給就是 `dev` 全部）、`nud`＝`{step,live,end}`（方向鍵；`step` 有動到要回傳 true，按住才會繼續走）、`report`；平面圖分頁：`room`（房間預設名稱）、`dev`（可以放哪些設備；列在這裡的圖塊名稱會放大、自動避開牆和線）、`fill`（房間畫好後自動擺設備）、`plan`（圖下面多寫的話）；`copy`（複製時的說明、要重填什麼）。`addKind` 的 `q`＝量詞（臺、座）、`place(x)`＝給別人看的名稱（車牌、站名；沒寫就用地點 `RADIO.unitName`）。
    - 地點名稱（v29）：清單、標題、報告、檔名、選單、訊息一律用 `RADIO.nameOf(x)`；沒有編號在旁邊、要分得出是哪一臺時用 `stFull(x)`／`RADIO.names(X)`（同名才加編號）。**不要直接印 `x.code` 或 `x.unit.post`**：不是每一臺都在安檢所。第三格是屋子裡的位置時（`RADIO.spot`）前面加隊名。會勘案場的名稱存空白、跟著設備走（`pName(p)`；v28 以前存的「編號 會勘」由 `svAuto` 認出來，使用者自己改過的照他的）。新增、複製固定臺時安檢所不沿用（`RADIO.nextUnit`），由 `goNew` 把三格打開，不然大字會先掛著別人的地點。比大小用 `RADIO.cmp`（國字數目照大小排）。
    - 圖塊形狀用 `OBJ_SHAPE[s]` 登記；圖塊的 `free:1`＝不貼牆、`z0`＝掛在牆上幾公尺高（3D 與 DAE）。
    - 車裝臺（v22）、船臺（v25）共用 `radio/mob.js`：純邏輯 `MOB.make(d)` 產生 `CAR`／`BOAT`（`plan` 建議、`cables` 線長、`warns`、`retype`、`move`、`report`…），畫面 `addMob(M,U)`（函式 `mb…`、按鈕 `mbXxx`、欄位 `[data-kd]`）。`radio/car.js`、`radio/boat.js` 只放各自的車種／船型 `T`、位置、規則、說明文字與圖形；要加別種會移動的設備就照這兩個檔案寫。**位置的名稱就是存檔內容**，只能新增、不可以改名（`tests/car-names.json`、`tests/boat-names.json` 釘住全部名稱，新增時一起補）。每個位置最後一格 `how` 決定說明文字 `HOW` 與車內／車外（艙內／艙外）`inOut`，`'none'`＝沒有裝；`MUST`＝選了就一定要講的（手套箱的安全氣囊、引擎蓋的熱、開放式的船要防水箱），清單和報告都會印。座標：車頭、船頭朝上，x 往副駕駛側（右舷）為正、mm，z 是離地（離水面）高（m）。車裝臺主機、天線的順序是使用者訂的（selftest 會檢查）；船臺的是我們排的。建議值不存檔，按了確認才存進 `x.car`／`x.boat`；`pos`＝方向鍵移動的距離。
    - 船臺：雷達、磁羅經、船上電壓標 `fact`（或不給建議值），一定要使用者自己選，**不可以被「全部照建議」帶入**；還沒確認時提醒要註明「先照圖上的位置算」。距離規則 `BOAT.FAR`、`BEAM` 的出處寫在 `docs/features.md`，改數字要一起改。大船俯視圖只畫 `win` 那一段、側面圖畫 `sw` 那一段。
    - 站臺（v23，v26 改標準配置）在 `radio/site.js`：純邏輯 `SITE`，畫面 `bRack`（機櫃；`full:1`＝旁邊加畫電池組，匯出用）、`bBatt`、`bTower`（鐵塔）。`x.site.rk`＝兩座機櫃（`at` 由下往上數 U，從 1 開始；任何操作都不可以讓設備疊在一起或不見，selftest 會亂按 6000 次檢查；`h`／`d`＝外觀大小、`t:'open'`＝開放架）；`x.site.an`＝天線（`h` 離塔腳幾公尺、`dir` 真北度數，null＝還沒定）。機櫃、鐵塔、對方站臺都用 id 認，不用順序。耗電沒填要列在 `miss`，不可以當成 0；`ok:1`＝大小查過原廠資料。不斷電的文案一樣要保留「須由合格電匠／電機技師…」。
      - 標準配置在 `STD`／`starter(幾個頻道)`，照使用者給的設備組成圖排的，U 的位置不要自己改。`x.site.bt`＝電池組，**null＝v25 以前的排法**：圖、估算、清單、報告都照舊，使用者按「換成標準配置」才換。`bk`＝停電時 GTR 8000 靠什麼。
      - 型號 `x.site.md`（設備種類 → 型號；改過名稱的另外記成 `種類:名稱`，天線前面加 `a_`）。使用者給的真實型號、數量、文件名稱**不進 repo**，程式和測試只用假的；要給使用者就做成備份檔讓他匯入。填型號不算在「復原」裡。
      - 清單 `SITE.list` 的數量、位置從機櫃和鐵塔算出來，不另外存。`inherit`＝排新站臺時從最近改過的那一座帶型號、耗電；`fillSame`＝同一種設備填一次。
      - 欄位認自己那一臺（`data-own`），不可以寫到「現在選到的」：游標還在欄位裡就換選別臺時，剛打的字會跑到別臺去。
      - 機房 `SITE.room` 的電池組不可以擋櫃門、擋走道、在冷氣正下方；放不下回傳 `nobt`，畫面要說。平面圖頁「設備 n／m」用 `addUI` 的 `need`（舊排法不算電池組）。`SITE.fit`＝把平面圖的機櫃改成跟機櫃頁一樣大。
    - 問題彙整（v27）在 `radio/issue.js`（要等每種設備登記好）：純邏輯 `ISS`、畫面 `pb…`（按鈕 `pbXxx`，頁面用 `PG.pb`／`PG.pbe` 掛進 `render()`，共用流程用 `RX` 掛：存檔、備份、匯入、刪設備、會勘頁、首頁；丈量大師的 `RX` 什麼都不做）。`PG[頁面]` 可以給 `show`／`dock`／`wake`／`nud`（方向鍵）／`cam`（這一頁拍照、選相簿的照片要存到哪裡：`{name,p,done}`）。
      - 自動看出來的（`ISS.auto`）每次現算、不存；改過的、自己加的才存 `radio:is:<設備id>:<代號>`，**不可以放進設備資料**（舊版存檔會丟掉不認得的欄位）。**代號就是存檔內容**：有「-」的是常見問題，只能新增、不可以改名或換意思（selftest 釘住全部），沒有「-」的是使用者自己打的。
      - 會勘選單每多一個選項，都要決定它算不算問題：selftest 有一張表列出全部會算的，沒列的都不算。看自己打的字用關鍵字，要避開否定（沒有、不用）和已經處理好的（已更換、換過）。固定臺的作法照使用者訂的規劃重點寫。
      - 報告、講稿只從 `ISS.sum` 的結果產生（`ISS.report`／`ISS.talk`）；作法只寫在「問題彙整」，不一樣的地點由 `ISS.ways` 標出來。不放核定頻率、設備備註、座標、地址、會勘人員，也不可以自己編金額或數字。
      - 讀不到問題紀錄時（`PB.err`）不可以改、備份、匯入，不然會把以前記的蓋掉。整組選完只換那一張卡（`pbReCard`），不要當場重排。
    - 排序與勾選匯出（v29）在 `radio/list.js`（`MODS` 最後一個，用得到問題彙整）：純邏輯 `LST`，畫面 `PG.ord`（自己排）、`PG.out`（勾選匯出），接在 `RX.groups`（清單怎麼分組、怎麼排）、`RX.tools`（清單上面的工具列）、`RX.bak`（設定頁的備份按鈕）。清單的順序一律從 `stList(k)` 拿。
      - 排法代號存在 `settings.sort`、自己排的順序在 `settings.ord`（每種設備各一份）：代號只能新增、不可以改名；讀的時候才檢查，壞掉就當成沒有。這兩個和 `cam`、`tilt` 匯入備份時一律保留手機自己的。
      - 好幾處合成一份走 `LST.join`：區塊多 `pb`（換頁）、`at`（第幾處）、`lv`（標題層級）、`toc`（目錄），`DOCX` 和 `repPDF` 都認得，要改兩邊一起改。照 `LST.size` 估的大小分冊（`TXT`＝每種設備不含照片有多大，加了新的圖要重量；`split` 先求冊數最少、再分平均）；一次只做一個檔案，滿 10 個或 40 MB 先請使用者存完再做下一批。
      - 可以中途取消的長工作用 `busy(true,字,1)`：按了取消，下一次更新進度會丟出 `err.stop`，由最外層接住。
      - 備份 `backup(list,'some',[設備])`＝只有這幾臺；全部都勾就走 `'all'`（連設定，也才算備份過）。
    - 兩種以上設備共用的圖紙、說明文字排列、操作列、PNG／DXF 匯出放 `radio/kit.js`（`KIT` 純邏輯、`kCan`、`kDock`、`kRedraw`、`kPNG`…）。圖上點選走 `kHit`（用手指的座標找，重疊時取中心最近的，所以測試要真的點，不能用沒有座標的 `click()`）；透明的點選範圍 `kHitBox` 要畫在文字後面，不然點到字選不到。選了哪一個要記住 id，不可以每次重畫又回到預設的那一個。`kDock` 只更新按鈕內容、不換掉按鈕，按住才不會中斷。
    - 按 `[data-nud]` 時游標還在欄位裡，要先讓欄位收尾（共用的 `pointerdown` 已處理），不然剛打的字會在重畫時不見。
    - 報告裡的圖用 `figs`＋區塊 `{t:'plan',k,h}`（`h`＝最高幾公分，Word 與 PDF 共用；連續兩張圖時第一張加 `loose:1`，不然 Word 會把兩張綁在一起、前一頁空半頁）。
    - 會勘案場的內容（照片、平面圖、標註）改了一定要走 `save()`，裡面的 `svTouch` 會把設備的修改時間一起更新，匯入時才分得出哪邊比較新。搬家與匯入的規則在純邏輯 `RIN`：手機上多出來的照片一律留著。
    - 兩個 App 在同一個網域：`sw.js` 的 `PRE` 讓各自只清自己的快取，丈量大師的 SW 不可以接手 `radio/` 底下的請求。
    - `sw.js` 的 `activate` 裡只能做很快的事（v31）：還沒啟用完，瀏覽器會把「打開 App」擋著。v30 以前在裡面等 PDF、3D 元件下載，剛更新完重開，畫面會空白半分鐘以上。元件一律由 `warm()` 在背景下載（一次最多等 1 分鐘；沒下載完的，下次打開再補），換版時先把上一版下載過的搬過來再清。測這一段要用 `browser.newContext`，不要用會攔外部網址的 `newCtx`：攔截開著時，Chromium 每次重新載入都會把離線程式整個重裝。
  - 所有 `innerHTML` 樣板裡的使用者資料一律 `esc()`；匯入的備份檔視為不可信（id 由 `safeId()` 過濾、logo 只收 data:image）。
  - 照片以 dataURL 存 IndexedDB；任何「一次讀全部照片」的寫法都會讓低記憶體 iPhone 當掉，要逐張處理。
  - 室內平面圖的純邏輯（家具庫 `ROOM.C`、範本 `ROOM.TPL`、構想解析、用電估算 `ROOM.elec`）放在 index.html 的 `@@PURE-START`～`@@PURE-END` 區塊，不可碰 DOM；改完跑 `node tests/selftest.js`（部署工作流也會跑）。
  - 用電估算是「初步估算」，文案必須保留「須由合格電匠／電機技師依用戶用電設備裝置規則確認」。
  - 整層平面配置的純邏輯 `FLOOR`（牆、門窗、房間偵測、方案產生器 `FLOOR.gen`、自動擺家具）也在 PURE 區塊：單位 mm、原點在外框左上；外牆固定 id `N/E/S/W`；內牆只允許水平／垂直（房間偵測用壓縮格點 flood fill，斜牆會被 `normWall` 轉正）；門窗以「牆 id＋沿牆距離 s」掛在牆上；`virt:true` 是分區線（不蓋牆、但會分房間）。方案一律以「大門在南」排版，再旋轉／鏡射到實際方位。
  - 方向鍵微調：純邏輯 `FLOOR.nudge`／`ROUTE.move`，畫面 `#fnud`（`nudHTML`、`nudHold` 按住連續移）；按住期間不可重畫按鈕列，否則 iPhone 會漏掉下一下。同類問題：離開欄位的 `change` 若值沒變就不要重畫清單，否則使用者直接點清單那一下會落空。
  - 繞一圈丈量 `FLOOR.survey`／`FLOOR.fromSurvey`（PURE 區塊）：直角多邊形、轉角 R/L（右轉比左轉多 4 個＝順時針）、閉合差依長度比例分配；外框＝外接矩形，凹口邊變成 `outer:true` 的牆（厚度＝外牆厚、往外偏半個牆厚），凹口區標房名類型 `void`（非室內：不計坪、3D 不鋪地板、外框牆貼著它的那段不蓋）。丈量資料存在 `it.p.survey`，可回頭改了再建。
  - DAE 輸出：XML 由 PURE 區塊的 `DAE.write` 產生（name 必須是 xs:NCName，所以空白括號都轉底線），three.js 場景烘焙在 `bakeDAE`；改了要用 COLLADA 1.4.1 schema 驗過（pycollada 的 ColladaValidator）。
  - DXF 匯入 `CADIN`（PURE 區塊，在 DAE 後面）：`parser()` 串流解析（`feed()` 一段段餵、`stop()` 為真就停讀；圖元段結束就停、上限 10 萬圖元），`toPlan(D,{unit,ext})` 轉成 FLOOR 平面。圖層用途靠名稱（`ROLE`），房名文字另用 `TXSKIP`；牆面配對前先移除牆端封口（`capOff`）；門弧可以是 ARC 或首尾相接的小直線；單線外牆＝室內牆面、牆厚往外加。畫面在 `dxfBox`／`dxfRead`（`Blob.stream()`＋`TextDecoder`，依 `$DWGCODEPAGE` 解 Big5／GBK）。改完跑 selftest，並用本 App 自己匯出的整層 DXF 做往返測試（應完全一致，只有落地窗會變一般窗；家具位置一致，圖上沒印名稱的小家具變成沒名稱的方塊，插座燈具不帶回來）。
  - 匯入流程（v32，兩個 App 共用）：還沒有平面圖（`fHas` 為假）時，讀得懂就由 `dxfApply` **直接放進去**；**不可以改回「先看預覽再按一次」，也不可以讓會勘平面圖在 `planReady` 為假時顯示 2D／3D**：v31 以前這樣，使用者看到的是 1100×820 的預設空白房間，以為掃描的細部不見了。已經有圖才預覽、`choose`／確認後才換；`X.used`＝放進去之前的樣子，復原退回那一步就把說明收掉。
    - `zipScan` 一個一個 JSON 打開看，用 `CADIN.look` 判斷有沒有牆，順序由 `CADIN.jsonOrder` 決定（清單、相機每一格最後）；不可以改回只看第一個。讀不懂時 `CADIN.outline` 只列欄位名稱，不列內容（使用者會截圖回報，裡面可能有地點）。
    - 平面編輯檔（牆是起點、終點）走 `fromFlat`，是照常見寫法寫的，**沒有真的 OpenPlan3D 檔可以對**，拿到真的檔案要先對過再改文件。
    - 測試用的房子在 `tests/scan.js`（selftest 與 e2e 共用）：同一間虛構的房子寫成各種檔案，讀回來要是同一張圖；加新格式就在那裡加一種寫法。
  - 掃描檔匯入（v8）：`CADIN.fromRP(json)` 吃 Apple RoomPlan 資料（Lagarsoft 的 `{rooms,structure}` 優先用 structure；只有 rooms 時重疊的只留最後一次），把牆、門窗畫成跟 DXF 一樣的線交給 `toPlan`，再用回傳的 `map` 把牆高、門窗高度／窗台、設備（`objs` 含 w/d/h，背面朝最近的牆）補回去；`CADIN.fromUSDA(texts)` 把 Lagarsoft USDZ 裡的文字 USDA 轉成同樣結構。畫面端 `scanRead` 看檔頭分 ZIP／JSON／DXF，`zipDir`／`zipGet` 只讀 ZIP 目錄與需要的那個檔（deflate 用 `DecompressionStream('deflate-raw')`）。使用者給的真實掃描檔含 GPS（meta.json），只在本機測，不進 repo。
  - 工項（v8）：項目類型 `work`（`TYPES.work`，`f` 是空的、有自己的畫面 `renderWork`），工項庫與換算在 PURE 區塊的 `WORK`（`LIB`、`UNITS`、`qty`、`amount`、`clean`）；`it.qty` 固定 1，數量在 `p.n` 或尺寸 `p.a`／`p.b`（mm）。單價記在 `settings.wp`（品名 → 單價，最多 300 筆）。工項沒有圖面：PDF 只進項目總表與報價單，CAD／DAE／3D 都跳過。新增會走遍全部項目的程式時，記得處理 `work`。
  - 無線電固定臺（P0＋P1 v9、會勘規劃 v10、線槽／照片標註／整臺複製 v14、會勘清單與操作重做 v15、會勘報告 v16、電瓶與照片座標 v18、照片勾選分類與貼文字匯入 v19、平面圖分頁的匯入與刪除 v20 都已上線；檢測 P2～P7 暫停；規劃在 `docs/radio-plan.md`）：在丈量大師裡入口隱藏，`settings.radioOn` 為真才顯示（連點標題 `data-act="logo"` 5 下切換），無線電大師打開就是。會勘：設備的 `sv` 欄位＋一個 `p.radio＝設備id` 的「會勘案場」（照片、平面圖都在那裡，`isSvProj` 為真時不列在案場清單，刪設備時一起刪）；配線與線槽／PVC 管都在平面圖 `p.routes`（種類 `k`：`ROUTE.K`＝線、`ROUTE.D`＝槽管，用 `ROUTE.isDuct` 分；走遍 routes 的程式兩種都要處理），純邏輯 `ROUTE`（PURE 區塊最後）；可畫範圍是 `rtArea`（外框外 3 公尺），不是 `FLOOR.bounds`。光達場景檔 `CADIN.fromScene`（OpenPlan3D render-scene：牆方塊兩個面都給 toPlan、門窗由不滿高的牆段還原，`nodup` 關掉重複掃描判斷）。純邏輯 `RADIO` 在 PURE 區塊最後（欄位規格 `F`、`parse`、`cleanStation`、單位、`mergeStations`）。資料庫**固定 v1、不升版**（升版後退回舊版會 VersionError 打不開），新資料一律用 key 前綴放進 `kv`：`radio:st:<設備id>`、`radio:in:<設備id>:<檢測id>`、`radio:is:<設備id>:<問題代號>`、`radio:cfg`；用 `store.list(prefix)`／`store.keys`／`store.batch` 讀寫。備份 v3 多一段 `radio`（只有全部備份才有）。改版跟其他功能一樣自動上線（見第 2 節）。
  - 固定臺頁（v15）三個分頁，照填寫順序由左到右（v18）：`stTab`＝`info` 設備資料（預設）／`sv` 會勘／`plan` 平面圖。會勘清單由純邏輯 `RADIO.STEPS` 產生（欄位、選項、對應的圖塊 `obj`／線 `line`；選項字數要存得進 `RADIO.F` 的上限，selftest 會檢查）。選單選完只換那一列（`svRowSet`），打字離開欄位時不重畫，否則使用者接著點的那一下會落空。照片分類存在會勘案場的 `p.pt`（照片 id → 步驟代號；複製要換 id、刪照片要一起刪、`cleanTags` 清洗匯入的）。照片的順序與編號一律用 `phOrder(p)`（v17；會勘案場走 `REPORT.photos`），不要直接照 `p.photos` 列，否則畫面和報告的號碼會對不起來。
  - 整理照片頁（v19；`view.name==='sort'`，`renderSort`／`soDock`／`soMove`）：打勾後從底部選單選了就移，純邏輯 `RADIO.retag`（回傳新的對照表，復原只要把舊的放回去）。`addPhotos` 每一張都把 `photo:<id>` 和 `projects` 放同一個交易存、開始前先 `rFlush()` 把設備寫好；不可改回「全部處理完才存」，否則一次加幾十張時被 iOS 關掉會全部白做或留下孤兒照片。設備頁右上角的「📷 加照片」（`.barcam`，v28）每種設備、每個分頁都有，和清單上的「連續拍照」「從相簿選」是同一組（`data-cam="*"`、`data-stph="*"`），加完都走 `stAdded`：把 `stTab` 改成 `sv`，返回才看得到照片放在哪裡；還有沒分類的、或從相簿一次選好幾張（v30，不管從哪一顆按鈕）就到整理照片，先看剛加的那幾張（`soAt`），只在某一列加一張才留在清單。換頁前要先讓正在打字的欄位收尾（iPhone 的核心不會自己做，剛打的編號會不見）。刪照片一律走 `dropPhotos(p,ids)`（清單、分類、座標、圖檔同一個交易）。加照片、刪照片都要 `svTouch(p)`：以前只加照片不會更新設備的修改時間，另一支手機匯入時會說「手機上的比較新」而收不到。
  - 照片移到別項、別臺（v24）：純邏輯 `PHO`（`move`／`back`／`part`／`put`，不改傳進來的），畫面 `pickSt`（選哪一臺）、`stMove`、編輯器看圖時的「放在」`pePut`。圖檔用照片 id 存，移動只搬 `photos`／`pt`／`pg`，兩臺都要 `rTouch`。**同一張照片只能在一臺**：`RIN.plan` 匯入時會去掉重複的（selftest 用兩支手機亂移、互相匯入檢查）；刪圖檔前一律先看 `phUsed(p,id)`，舊版手機匯入過的資料可能兩臺都有。編輯器裡左右滑的順序（`E.ids`）移動後不重排，號碼用 id 去 `phOrder` 找。車裝臺不記座標，但照片移過去時 `pg` 照樣留著、不顯示（`phOrder` 只在 `svGeo(p)` 時帶座標）。
  - 存到相簿（v24）：網頁不能自己寫進相簿，只能 `navigator.share`，而且**只能帶 `files`**（多帶文字，iPhone 的選單就沒有「儲存影像」）。一律走 `toAlbum(ids,raw)`：分批 `ALB.fit`（10 張、40 MB）、關掉視窗＝沒存、`NotAllowedError` 請使用者再點一次、`InvalidStateError` 請他重開 App；成功也只能說「已送出」。還沒存的記在 `settings.cam`（和照片同一個交易存；不放進備份，匯入時保留手機自己的），相機原始檔在 `camF`（重開就沒有，改用 `photo:<id>`）。`canAlb()` 為假（不能分享圖檔、在 Claude 裡）就不提醒，維持「分享」存檔。`isCam(f)`＝在網頁裡直接開相機拍的。
  - 選照片（v30，兩個 App 共用，`index.html` 的「選照片」那一段）：iPhone 按了打勾之後要先轉檔、下載才把照片交給網頁，這段時間不會通知（WebKit 237190）。所以一點下去就蓋一層「等照片」（`phWait`，`#busy.wait`），同時記住照片要交給誰（`PK.to`）；收完才把 `localStorage` 的記號清掉（`phMark`；開 App 時還在＝選到一半被 iPhone 關掉，`phLost` 會說）。
    - 圖片的選檔案欄位（`accept="image/…"`）一律由 `phGot` 收、`phTo` 決定交給誰，不要在 `onField`、`FLD` 或各頁自己收；多一種就在 `phTo` 加一行。照片到的時候那一頁可能已經不在了：是哪一臺、哪個項目要在 `phTo` 當下就取好，不可以等到了才 `curSt()`。拍照和選相簿共用 `phBox(k)`。
    - 這個問題只用 `setInputFiles` 測不出來（照片馬上就到）：要等 `filechooser`、做別的事、再 `setFiles`（e2e 第 25 段）。
    - 掃描檔（`data-scan`：`#stScanIn`、`#dxfIn`）也走這一套（v32），字不一樣用 `isScan` 分。
  - 連續拍照（v29，兩個 App 共用，`index.html` 的「連續拍照」那一段）：iPhone 的內建相機一次只給一張，所以自己開相機畫面。按鈕加 `data-cam="哪一項"`（`*`＝先不分）；`canCam()` 為真才攔下來，否則照原本的選檔案，所以 `data-cam` 要加在包著 `<input type=file>` 的 `<label>` 上，或旁邊另外有一個選檔案的（`addPh`）。
    - 按快門先抓當下的畫面，再等 `ImageCapture.takePhoto`（iPhone 要 iOS 18.4）；正式的那張用 `CAM.fit` 和畫面比對方向，不像、4 秒沒回來、連續失敗兩次就用畫面那一張。**不可以改成只靠 takePhoto**，會漏拍。每一張走 `phPut`（和 `addPhotos` 共用），照順序一張一張存。
    - 照片轉正靠 `devicemotion`（iPhone 的正負號和規格相反，`CAM.tilt`）。iPhone 要先問「動作與方向」、等他答完再開相機，同時問只會跳出一個；答案記在 `settings.tilt`。只有 iPhone 一定要 `granted`，別的手機沒有拒絕就能用。
    - 切出去、來電話回來時畫面會停住：`camAlive` 看畫面有沒有在動，沒有才重開；`C.seq` 擋掉太慢回來的那一次。按「完成」要先等存檔的佇列（`C.q`）跑完。
    - `camIds`、`camF`、`camDone`、`camDock`、`camSave` 是「存到相簿」的名稱，不要再拿來用：同名的 function 後面的會蓋掉前面的，不會報錯（selftest 會檢查）。
    - 轉正 `rotPhotos(p,ids)`：成品、原圖、標註（`MARK.turn`）一起轉，`camF` 裡的原始檔要丟掉。
  - 貼文字匯入（v19；`view.name==='notes'`）：純邏輯 `NOTES`（PURE 區塊、`REPORT` 前面）：`parse` 分段讀項目、`plan` 決定放到哪一臺（`to`＝設備 id／`new`／`skip`／空字串＝要使用者選）、`make` 產生要存的內容（全是新物件，預覽和匯入共用同一份）。原則：看不懂的不猜，不認得的項目進備註、沒用到的列在 `left`，selftest 用亂數文字檢查「任何字都不可以不見」。使用者貼給你看的真實會勘文字、單位名不進 repo，測試與範例一律用虛構的（甲山、乙水…）。
  - 規劃重點 `SV_TIPS` 是使用者訂的作法（只有電瓶那條是我們寫的），改字前先問；`RADIO.STEPS` 的選項、`RADIO.cableTip`（30 米換線）、`ROUTE.bom` 的避雷器數量（每條 2 組）、`REPORT` 的注意事項都要跟它一致。
  - 固定在畫面底部的操作列用 `.dock`：頁面要加進 `render()` 的 `docked` 判斷，才會留出高度、把訊息往上移。設備頁的一律從 `dockOf(x)` 拿（各種類自己的；會勘分頁沒有的話放「還沒存到相簿」`camDock()`）。
  - 不再提供的圖塊（例如 WiFi 接收器）在家具庫標 `old:1`：選單不列，但舊平面圖照樣畫得出來、可以刪；不可直接從家具庫拿掉，否則舊圖會少東西。
  - 照片座標（v18）：純邏輯 `GEO`（PURE 區塊：讀 EXIF、度分秒互換、清洗）。照片的存在會勘案場 `p.pg`（照片 id → `{lat,lng,acc?,src?}`，`src:'g'`＝手機定位；複製換 id、刪照片一起刪、`GEO.cleanMap` 清洗匯入的），設備的存在 `x.geo`（小數度，沒填是 null；複製設備不帶過去）。一定要從原始檔讀（`photoExif`），壓縮過就沒了。iPhone 在網頁裡直接開相機拍的照片沒有 EXIF（檔名 `image.jpg`），改用手機定位；定位在背景等，回來時只更新有座標的那幾個地方（`geoShow`），不可重畫整頁。測試一律用假座標，產生測試照片的工具在 `tests/exif.js`（selftest 與 e2e 共用）。
  - 會勘平面圖（`isSvProj` 的案場）用 `svStep1`＋`SVT1/2/3` 工具列，一般案場用 `floorStep1`；兩邊共用 `#fbar` 狀態列（`fBarHTML`；高度固定，畫線時圖才不會跳）。`dev` 工具照 `addUI` 的 `dev` 順序放設備，貼牆與轉向在純邏輯 `FLOOR.place`。`big:true`（會勘畫面與會勘報告的圖）放大設備名稱與線長，並由純邏輯 `TAGS` 最後統一擺放、避開牆和線；施工圖與 CAD 不變。
  - 會勘報告（v16）：內容由純邏輯 `REPORT.build` 產生一串區塊，Word（`DOCX.parts` 自己寫 OOXML，不靠外部元件）與 PDF（`repPDF`）都照同一份排版；要加內容就改 `REPORT.build`，不要只改其中一邊。核定頻率與設備備註不可放進報告。Word 的 XML 元素順序是規格定死的，改了要用 schema 驗過並實際轉圖看。照片逐張讀、先換成 Blob（`zipItem`）。會勘人員、單位代表、簽名日期不放進報告（使用者指定）。PDF 斷行（`lines`，兩個 App 共用）不可以把數字拆成兩行、標點不可以在行首。PDF 文字頁 300 DPI；標題與表格開頭要一起留位置（`tbl().h`），不然標題會落單在頁尾，selftest 會掃一千種長短組合。
  - 報告檔案一律 10 MB 以內（v33；使用者指定）：上限在純邏輯 `FIT.MAX`，Word、PDF、分冊共用，要改只改這裡。
    - 先算文字和圖佔多少，剩下的才給照片（`repPhotos`）：先量每一張縮好的大小，再一張一張照 `FIT.share` 分空間、`FIT.pick` 找放得下的最好一級。大小一定要當場量，不可以用固定的品質估：iPhone 和 Chromium 壓出來的大小不一樣。讀不到的照片要留一格（`put(q,null,i)`），不然後面的號碼會錯。
    - PDF 先把文字頁全部畫完，才知道剩多少空間，最後用 `setPage` 回頭放照片；文字頁多到照片沒位置時才降解析度（2 → 1.5 → 1）。
    - 文字頁和圖走 `flat()`：`png8` 做 16／256 色的 PNG（顏色用原本最多的那一種，不可以取平均，會偏色），`tryPng` 先做一小張讀回來對過才用；iOS 16.4 以前沒有 `CompressionStream` 就用 JPEG（`jpegOf`）。讀回來是空白透明的、或 JPEG 是空的，要報「記憶體不足」，不可以交出黑頁或缺圖的報告。
    - 做完一律走 `repSave`，會說檔案多大、照片縮成多少（`FIT.say`）。`REPORT` 以外的 PDF（丈量大師施工圖）沒有套用。
  - 照片編輯（v13）：`photo:<id>` 永遠是畫好的成品（PDF、縮圖、備份、舊版都只讀它），`pe:<id>`＝`{src 原圖, W, H, m 標註}`，標註清空就刪掉 `pe:`。照片存長邊 2048；`photoCache` 只放縮圖（整張照片放進格子會把低記憶體手機撐爆），要原圖一律從 `store` 讀。刪照片時 `photo:` 和 `pe:` 兩個 key 都要刪（案場照片用 `dropPhotos`，沒有清單的用 `delPhoto`）；備份多一段 `edits`。純邏輯 `MARK`、案場複製 `PROJ` 在 PURE 區塊最後，標註物件不可變（改就換新的，復原只記參照）。畫布上要擋掉瀏覽器手勢（`touchstart` preventDefault），否則剛拖完馬上點按鈕會被吃掉。看圖時顏色那一排換成「放在」、「↻」轉正與「存到相簿」，選了工具或標註才換回顏色（同樣高度，照片不會跳）；座標那一行用 `peGeo()` 單獨更新，定位在背景回來時才不會關掉使用者正在選的選單。編輯器的畫布直接開成螢幕實際像素、縮放平移都重畫（`peFit`／`pePaint`），**不可改回 CSS transform 縮放**：iPhone 的 WebKit 會把那種畫布降成一倍解析度，整張照片糊掉（v17 以前的問題，Chromium 重現不出來，要用 WebKit 測）。
  - 備份匯入走純邏輯 `BKP.read`（分段讀、一次只有一張照片在記憶體），先整份檢查一遍再寫入；不可改回整份 `JSON.parse`，照片多時 iPhone 會當掉。
  - 刪檔案用 `ask2`（確認兩次、不打字）；刪一個項目一律走 `dropItem(p,it)`（清單和效果圖同一個交易，存不進去會還原）；剛跳出來的視窗用 `settle` 擋 0.45 秒點擊，測試要先等一下再點。
  - 瀏覽器測試 `node tests/e2e.js`（自帶伺服器、可切換新舊版 HTML 測退版）；改了資料層或備份就要跑；`ONLY=1,2`／`3,5`／`6`／`7`／`8`／`9`／`10`／`11`／`12`／`13`／`14`／`15`／`16`／`17`／`18`／`19`／`20`／`21`／`22`／`23`／`24`／`25`／`26`／`27` 可分開同時跑，4 核心一次最多約 9 個程序（再多會太慢，計時的檢查會誤判）（固定臺的段落在無線電大師上跑；11＝用真正的 v20 建資料再搬家，12＝兩個 App 的離線快取，13＝車裝臺，14＝站臺，15＝存到相簿，16＝移動照片，17＝船臺，18＝問題彙整，19＝四種設備一次加多張照片，20＝地點名稱與排序，21＝勾選匯出報告，22＝勾選備份，23＝連續拍照，24＝照片轉正，25＝選照片（照片晚幾秒才到），26＝匯入掃描檔，27＝報告都在 10 MB 以內；無頭 Chromium 沒有分享檔案，用 `fakeShare` 模擬；相機用 `phone()`／`lens()` 模擬，正式的照片只有真的 iPhone 測得到）。系統沒設 UTF-8 語系時 Chromium 會把中文下載檔名變成 "download"，測試已在啟動時補 `LANG`。
  - `<details>` 裡的元素要靠 `details>*{box-sizing:border-box}`：details 內容經過瀏覽器內部 slot，吃不到 `*{box-sizing:inherit}`。
  - 測試：`python3 -m http.server` + Playwright（Chromium 在 /opt/pw-browsers）；測 3D 時要 `serviceWorkers:'block'`，否則 SW 會繞過 route 攔截。主程式包在 IIFE 裡，測試要讀資料就從 IndexedDB `mw-measure` 的 `kv/projects` 讀（存檔有 350ms 延遲）；`pg.click` 會自動捲動頁面，點 3D／2D 畫布前要重新量位置。
