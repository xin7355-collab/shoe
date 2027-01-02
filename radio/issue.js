/* 會勘彙整：各地點的問題自動從會勘內容和備註帶進來，跟統計、備註集中在一頁看和改，再匯出成給上級看的報告、講稿。
 * 由 tools/build-radio.js 接進無線電大師（要等每一種設備都登記好；統計和備註的整理在 stat.js），丈量大師沒有這一段 */
/*@@PURE-START*/
/* ================= 問題（純邏輯） =================
 * 一個問題＝哪一臺＋代號。從會勘內容看得出來的（auto）每次現算、不存檔：會勘改了，問題就跟著變。
 * 使用者改過（急不急、要上級協助什麼、說明…）或自己加的才存成一筆，key＝radio:is:<設備 id>:<代號>；
 * 不可以放進設備資料裡，舊版 App 存檔時會把不認得的欄位丟掉。
 * 代號有「-」（feed-new）＝常見的問題，每一臺一種只有一筆，兩支手機各自改過也合得起來；沒有「-」的是自己打的（uid）。
 * 代號就是存檔內容：只能新增，不可以改名、不可以換意思。 */
const ISS=(()=>{
  const ON=(...L)=>{const m={host:{fixed:'host',car:'chost',boat:'bhost'},panel:{fixed:'panel',car:'cpanel',boat:'bpanel'},ant:{fixed:'ant',car:'cant',boat:'bant',site:'somni'},feed:{fixed:'feed',car:'cant',boat:'bfeed',site:'sfeed'},
    pwr:{fixed:'pwr',car:'cpwr',boat:'bpwr',site:'spwr'},bat:{fixed:'bat',car:'cpwr',boat:'bpwr'},gnd:{fixed:'gnd',site:'sgnd'}}[L[0]];return L.length>1?Object.fromEntries(L.slice(1).map(k=>[k,m[k]])):m},site=k=>({site:k});
  /* [代號, 問題, 建議作法, 每種設備放在會勘清單的哪一列（沒有寫的種類就不會列出來）, 某一種設備作法不一樣的]。固定臺的作法照使用者訂的「規劃重點」寫 */
  const CAT=[
    ['host-bad','主機故障','送修或更換主機',ON('host')],
    ['host-hot','主機放的地方太熱、不通風','換到通風、曬不到太陽的位置，四周留散熱空間',ON('host')],
    ['host-wet','主機會碰到水','換到乾燥的位置',ON('host')],
    ['host-room','沒有地方放主機','請單位騰出約 40 × 30 公分的位置',ON('host'),{car:'換別的位置，或先把那裡的東西移開',boat:'換別的位置，或先把那裡的東西移開'}],
    ['host-shelf','機櫃要新增層板','加裝機櫃層板，要放得下主機（約 40 × 30 公分）',{...ON('host'),site:'srack'}],
    ['panel-bad','操作面板故障','送修或更換面板',ON('panel')],
    ['panel-far','面板離主機超過 5 公尺','主機或面板移近一點，面板線最長 5 公尺',ON('panel')],
    ['ant-bad','天線損壞或老舊','更換天線',ON('ant')],
    ['ant-near','天線離別的天線太近','移到離其他天線 1 公尺以上的位置',ON('ant','fixed','boat')],
    ['ant-mast','天線立桿鏽蝕或鬆動','更換立桿和夾具',ON('ant','fixed')],
    ['ant-roof','上頂樓要先申請','向管理單位申請，約好施工時間',ON('ant','fixed')],
    ['feed-new','饋線要重拉','重新拉饋線：30 公尺內用 400、超過用 1/2，兩端裝同軸避雷器並接地',ON('feed'),{car:'重新拉饋線，接頭做好防水',boat:'重新拉饋線，接頭和進線孔做好防水',site:'重新拉饋線，兩端裝同軸避雷器並接地'}],
    ['feed-spec','饋線超過 30 公尺還用 400','改用 1/2 饋線',ON('feed','fixed')],
    ['feed-conn','饋線接頭或避雷器要更換','更換接頭、避雷器，重做防水',ON('feed','fixed','boat','site')],
    ['feed-leak','進線的地方漏水','重做防水：先做滴水彎，再填縫',ON('feed','fixed','boat','site')],
    ['feed-duct','饋線沒有線槽或 PVC 管','室內加線槽、戶外加 PVC 管',ON('feed','fixed')],
    ['pwr-ext','目前用延長線供電','新增延伸插座，不再用延長線',ON('pwr','fixed')],
    ['pwr-out','主機旁沒有可用的插座','在主機旁新增插座',ON('pwr','fixed')],
    ['pwr-len','電源線不夠長','電源線加長',ON('pwr','fixed','car','boat')],
    ['pwr-cir','沒有專用的電源迴路','由配電箱拉獨立迴路，新增專用插座（由合格電匠施工）',ON('pwr','fixed','site')],
    ['pwr-cap','用電容量不夠','申請增加用電容量',ON('pwr','fixed','site')],
    ['bat-old','電瓶老化','更換電瓶',ON('bat')],
    ['bat-none','沒有備用電瓶','加裝備用電瓶',ON('bat','fixed')],
    ['gen-none','沒有發電機','增設發電機，或加大電池容量',site('spwr')],
    ['gen-bad','發電機故障','檢修發電機',site('spwr')],
    ['ups-bat','不斷電的電池要更換','更換電池',site('sups')],
    ['ups-cap','不斷電容量不夠','更換成更大的容量',site('sups')],
    ['ups-bad','不斷電主機故障','檢修或更換不斷電主機',site('sups')],
    ['gnd-box','接地箱損壞','更換接地箱',ON('gnd')],
    ['gnd-nobox','沒有接地箱','新設接地箱',ON('gnd')],
    ['gnd-bar','接地銅排鏽蝕','更換銅排',ON('gnd')],
    ['gnd-none','沒有可用的接地','新設接地極',ON('gnd')],
    ['gnd-ohm','接地電阻超過 25 Ω','改善接地，降到 25 Ω 以內',ON('gnd')],
    ['rod-none','沒有避雷針','新設避雷針',site('sgnd')],
    ['rod-bad','避雷針要檢修','檢修避雷針',site('sgnd')],
    ['room-ac','機房冷氣要維修','維修冷氣',site('sroom')],
    ['room-none','機房沒有冷氣','新設冷氣',site('sroom')],
    ['tow-bad','鐵塔鏽蝕或要補強','先除鏽、補強，再裝天線',site('stow')],
    ['mw-bad','微波天線要更換','更換微波天線',site('smw')],
    ['lte-bad','4G／5G 路由器要更換','更換路由器',site('slte')],
    ['wan-wait','對外線路還在申請','向線路業者確認開通日期',site('smw')],
    ['gps-bad','GPS 收不到訊號','GPS 天線換到看得到天空的位置，或更換天線',{car:'cgps',boat:'bgps'}],
    ['wifi-bad','WiFi 連不上','WiFi 天線換位置，或更換天線',{car:'cwifi',boat:'bwifi'}],
    ['old-mix','會影響雷達或磁羅經','無線電的天線和主機移遠一點',{boat:'bold'}],
    ['rx-bad','通話不清楚或收不到','檢查天線、饋線和接頭，量駐波比',{fixed:'',car:'',boat:'',site:''}],
    ['go-none','進不去現場','和單位約好時間再去一次',{fixed:'',car:'',boat:'',site:''}]
  ].map(([id,t,a,k,o])=>({id,t,a,k,o:o||{}})),BY=Object.assign(Object.create(null),Object.fromEntries(CAT.map((c,i)=>[c.id,{...c,i}])));
  const LV=[['','一般'],['hi','急']],ST=[['','待處理'],['do','處理中'],['ok','已解決']],
    ASK=[['','還沒選'],['no','不用'],['fund','經費'],['work','派工或找廠商'],['coord','跨單位協調'],['yes','核准或決定']];
  const has=(L,v)=>L.some(q=>q[0]===v),nameIn=(L,v)=>(L.find(q=>q[0]===v)||L[0])[1],isCode=id=>id.includes('-');

  /* ---------- 從會勘內容看出問題 ----------
   * 看關鍵字，不是整句比對：很多人是貼文字進來的（「目前延長線、新增電源」），跟選單的選項不一樣。
   * 先照標點切開一段一段看；已經處理好的（已更換）、說不用做的（不用新增插座）那一段不算 */
  const {norm,cab,wireName,wireNo}=STAT;
  const SKIP=/已經?(?:完成|修|換|更換|更新|重拉|改善|改好|處理|拆|移除|新增|加裝|加長|裝好)|剛剛?才?(?:換|更換|更新|修|重拉|裝|做)|(?:換|修|重拉|處理)(?:過|好了|完了)|(?:不用|不必|不需要?|不須|免|無須|無需|毋須|不要|暫不)(?:再|另外?|額外|多)*(?:新增|增設|增加|加裝|加做|新設|更換|換|重拉|重新|加長|拉|修|裝|做|申請)/;
  /* 「接地箱損壞，已更換」：後面那一段只說處理好了，指的是前一段；「都換好了」是前面全部。它自己有講別的東西（天線已更換）就不算，「還沒修好」也不算 */
  const DONE=/已經?(?:完成|修|換|更換|更新|重拉|改善|改好|處理|拆|移除|加長|裝)|(?:換|修|重拉|處理)(?:過|好|完)/,NOTYET=/沒有?|未|待|等|要|請|需|再|無法|不能/,THING=/接地|銅排|天線|桿|支架|夾具|饋線|接頭|避雷|線槽|插座|電源|延長線|迴路|電瓶|電池|面板|螢幕|主機|機器|箱|gps|wi-?fi|冷氣|發電機|層[板版]|櫃/;
  function cut(s){const L=norm(s).split(/[,、;。!?\n()]+/).filter(Boolean),no=new Set();
    L.forEach((c,i)=>{if(SKIP.test(c))no.add(i);if(!i||!DONE.test(c)||NOTYET.test(c))return;const t=(c.match(THING)||[])[0];if(!t&&/都|均|皆|全部/.test(c))for(let j=0;j<i;j++)no.add(j);else if(!t||L[i-1].includes(t))no.add(i-1)});
    return L.filter((c,i)=>!no.has(i))}
  /* 有沒有講到壞掉：前面是「沒有、無、未、不」的不算（沒有鏽蝕、無損壞、不鏽鋼） */
  const BAD=/(沒有?|無|未|不)?(?:明顯|任何|再|有|生|發現|發生|出現|看到|會|什麼)*((?:損壞|損毀|毀損|破損|壞|破|裂|鏽蝕|鏽|腐蝕|鬆脫|鬆動|鬆掉|脫落|漏水|滲水|漏液|故障|老化|老舊|劣化|打不開|不良|異常|斷線|斷裂|斷掉|折斷|變形|歪)+)/g;
  const bad=c=>[...c.matchAll(BAD)].some(m=>!m[1]),/* 換位置、換到別的地方不是換新的 */SWAP=/(?:更換|換新的?|(?:要|需|得|建議)換)(?!(?:一?個)?(?:位置|地方|方向|角度|邊)|到)|換掉|汰換|重做/;
  /* 機器不能用了 */
  const DEAD=/當機|死機|開不了機|(?:無法|不能|沒辦法)(?:開機|操作|發射|接收|發話)|(?:無法使用|不能使用|不能用)了?$|沒有?(?:反應|作用)|失靈/;
  const some=(s,f)=>cut(s).some(f),hit=(...L)=>L.filter(q=>q[1]).map(q=>q[0]);
  function host(s){const wet=c=>/漏水|滲水|淋到|淋雨|潮濕|淹水|積水|潑到/.test(c)&&!/(?:不|沒有?|無|未)(?:會|再|被)*(?:漏|滲|淋|潮|淹|積|潑)/.test(c);
    return hit(['host-hot',some(s,c=>/太熱|很熱|悶熱|過熱|高溫|不通風|日曬|西曬|曬到|曬得到|會曬/.test(c)&&!/不會|避開|不被/.test(c))],['host-wet',some(s,wet)],
      ['host-room',some(s,c=>!/層[板版]/.test(c)&&/(?:沒有?|無|缺)(?:適合|足夠|多餘|其他|的)*(?:地方|位置|空間)|空間不[夠足]|放不下/.test(c))],['host-bad',some(s,c=>!wet(c)&&(bad(c)||DEAD.test(c))&&(c.length<5||/主機|無線電(?!天線|饋線)|機器|設備|電源供應/.test(c)))])}
  const panel=s=>hit(['panel-far',some(s,c=>/太遠|超過5/.test(c))],['panel-bad',some(s,c=>(bad(c)||DEAD.test(c))&&(c.length<5||/面板|螢幕|按鍵|旋鈕|麥克風|手麥/.test(c)))]);
  const mast=s=>hit(['ant-mast',some(s,c=>bad(c)||SWAP.test(c))]);
  const ant=s=>hit(['ant-roof',some(s,c=>/申請|上不去|進不去|管制|鎖住|上鎖|沒有?鑰匙/.test(c))],['ant-near',some(s,c=>/太近|不到1(?:m|米|公尺)/.test(c))],['ant-mast',some(s,c=>/桿|支架|夾具/.test(c)&&bad(c))],['ant-bad',some(s,c=>!/桿|支架|夾具/.test(c)&&(bad(c)||SWAP.test(c)))]);
  function feed(s,x){const o=new Set();
    for(const c of cut(s)){
      if(/漏水|滲水|防水/.test(c)){if(/漏水|滲水/.test(c)&&bad(c)||/防水(?:不良|失效|老化|壞|破)|(?:沒有?|未|無)做?防水/.test(c))o.add('feed-leak')}
      else if(/接頭|避雷器/.test(c)){if(bad(c)||SWAP.test(c))o.add('feed-conn')}
      else if(x.kind==='fixed'&&/(?:沒有?|無|缺)(?:走|裝|用|穿)?(?:線槽|pvc|管)/.test(c))o.add('feed-duct');
      else if(/重拉|重新[拉牽佈布]|重[牽佈布]|[新另]拉|拉新|進水/.test(c)||bad(c)||SWAP.test(c))o.add('feed-new')}
    /* 沿用的舊線才算規格不合；要重拉的，會勘清單已經提醒要用哪一種線 */
    if(x.kind==='fixed'&&!o.has('feed-new')&&/沿用|原本|原有|既有|舊/.test(norm(s))&&x.fdr.type&&RADIO.cableTip(x.fdr))o.add('feed-spec');return [...o]}
  /* 要多做一個插座：新增、額外做…。「延伸插座」是使用者的規劃重點裡要新做的那種；原本就有的、已經做好的不算 */
  const OUT='[^線]{0,6}(?:插座|電源(?!線|供應))',MORE=new RegExp(`(?:新增|增設|增加|增做|加裝|加設|加做|多做|再做|新設|新做|新裝|另設|另拉|另做|另裝|額外(?:再|要|需)?(?:做|裝|設|加|拉|接)?|另外(?:再|要|需)?(?:做|裝|設|加|拉|接)|[要需](?:做|拉|裝)|缺少?)${OUT}|(?:插座|電源(?!線|供應))[要需]?(?:額外|另外?)(?:做|裝|設|加|拉|接)`),EXT=/延伸(?!線)[^線]{0,3}(?:插座|電源(?!線|供應))|(?:插座|電源(?!線|供應))[^線]{0,4}延伸(?!線)/,HAD=/(?:原本|原有|原來|既有|現有|沿用|已有)[^,]{0,3}延伸|已經?(?:做|拉|接|裝|延伸)|(?:做|拉|接|裝)(?:好|完|過)/;
  const NOX=/(?:不|沒有?|無|未|免|禁止?|別|停止?)(?:要|再|能|可以?|得|需要?|必|是|曾|會)*(?:用|使用|接|有|透過)?到?延長線/,cap=c=>/(?:用電|電力|電量|容量|負載)[^,]{0,4}(?:不夠|不足|太小|超過)|申請增加|跳電|過載/.test(c)&&!/(?:不|沒有?|無|未)(?:會|再|曾|有)*(?:跳電|過載|超過)/.test(c);
  function pwr(s){const ext=some(s,c=>/延長線/.test(c)&&!NOX.test(c)),cir=some(s,c=>/(?:獨立|專用|專屬|單獨)的?(?:電源|用電)?(?:迴路|回路|電源)/.test(c)&&/拉|新增|新設|增設|沒有|無(?!線)|缺|要|需/.test(c)&&!/沿用|原本|既有|已有/.test(c));
    return hit(['pwr-ext',ext],['pwr-out',!ext&&!cir&&some(s,c=>(MORE.test(c)||EXT.test(c))&&!HAD.test(c)||/(?:沒有?|無|未設|缺)(?:可用|多餘|適合|專用|獨立|電源|足夠|的)*插座/.test(c)||/插座[^線]{0,3}(?:不夠|不足|太少|太遠|沒電|壞|故障|鬆)/.test(c))],
      ['pwr-len',some(s,c=>!/延長線/.test(c)&&/加長|接長|不夠長|太短|過短|長度不[夠足]|延長電源線|[拉接]不到/.test(c))],['pwr-cir',cir],['pwr-cap',some(s,cap)])}
  const bat=s=>hit(['bat-old',some(s,c=>/膨脹|沒電|過期|衰退/.test(c)||bad(c)||SWAP.test(c))]);
  /* 使用者的規則：25 Ω 內沿用、銅排鏽蝕換銅排、接地箱損壞換接地箱。「數值ok」「廳舍接地」不是問題 */
  function gnd(s){const o=new Set();
    for(const c of cut(s)){const inn=/銅排|銅條|銅板|匯流排|箱[內裡]/.test(c);
      if(/(?:沒有?|無|未|缺)(?:設|做|裝|安裝|任何)*接地箱|(?:新設|新增|增設|加裝|加設)(?:一個|一組)?接地箱/.test(c))o.add('gnd-nobox');
      else if(inn||/箱/.test(c)){if(bad(c)||SWAP.test(c))o.add(inn?'gnd-bar':'gnd-box')}
      else if(/打不開/.test(c))o.add('gnd-box');
      else if(/(?:沒有?|無|未|缺)(?:任何|可用的?|設|做|裝)*接地(?!箱|電阻|問題|不良|異常)|(?:新設|增設|新增|重做|要做|另做|另設)(?:獨立)?的?接地(?:極|系統|棒|網|$)|打接地|接地[棒極][^,]{0,3}(?:鏽|壞|斷)/.test(c))o.add('gnd-none');
      else if(/鏽|腐蝕/.test(c)&&bad(c))o.add('gnd-bar');
      if(/(?:偏|過|太)高|超標|超過|不合格|不符|不ok|(?:^|[^a-z])ng(?:$|[^a-z])/.test(c)&&!/(?:沒有?|未|不會?|無)(?:超|偏高|過高|太高)/.test(c))o.add('gnd-ohm')}
    const t=norm(s);for(const m of t.matchAll(/(小於|低於|不到|未達|[<≤≦]|標準|規定)?值?(?:為|是|約|:)?(\d+(?:\.\d+)?)(?:ω|歐|ohm)姆?(以?內|以下|以上)?/g))if(!m[1]&&(m[3]==='以上'?+m[2]>=25:!m[3]&&+m[2]>25))o.add('gnd-ohm');
    for(const m of t.matchAll(/(?:數值|電阻|阻值|量測|實測|測得)值?(?:為|是|約|:|=)?(\d+(?:\.\d+)?)(?![\d.]|ω|歐|ohm|個|處|年|月|日|公|cm|m|米|組|支)/g))if(+m[1]>25)o.add('gnd-ohm');return [...o]}
  /* 只看有沒有講壞掉的欄位 */
  const only=id=>s=>hit([id,some(s,c=>bad(c)||SWAP.test(c))]);
  const RULE={fixed:{'sv.host':host,'sv.panel':panel,'sv.ant':ant,'sv.mast':mast,'sv.feed':feed,'sv.pwr':pwr,'sv.bat':bat,'sv.gnd':gnd},
    car:{'car.host':host,'car.panel':panel,'car.ant':only('ant-bad'),'car.gps':only('gps-bad'),'car.wifi':only('wifi-bad'),'car.bat':bat},
    boat:{'boat.host':host,'boat.panel':panel,'boat.ant':only('ant-bad'),'boat.feed':feed,'boat.gps':only('gps-bad'),'boat.wifi':only('wifi-bad'),'boat.bat':bat},
    site:{'site.q.ups':s=>hit(['ups-bat',some(s,c=>/電池/.test(c)&&(bad(c)||SWAP.test(c)))],['ups-cap',some(s,c=>/更大|加大|容量不[夠足]/.test(c))],['ups-bad',some(s,c=>!/電池/.test(c)&&bad(c))]),
      'site.q.pwr':s=>hit(['pwr-cap',some(s,cap)]),'site.q.gen':s=>hit(['gen-bad',some(s,c=>bad(c)||/維修|檢修/.test(c))]),
      'site.q.room':s=>hit(['room-ac',some(s,c=>/維修|檢修|修理|不冷/.test(c)||bad(c))],['room-none',some(s,c=>/(?:沒有?|無)(?:裝)?(?:冷氣|空調)|(?:新設|加裝|增設)(?:冷氣|空調)?$/.test(c))]),
      'site.q.tow':s=>hit(['tow-bad',some(s,c=>/除鏽|補強|傾斜/.test(c)||bad(c))]),'site.q.omni':only('ant-bad'),'site.q.lte':only('lte-bad'),'site.q.mw':only('mw-bad'),'site.q.wan':s=>hit(['wan-wait',some(s,c=>/申請|還沒|未開通/.test(c))]),
      'site.q.feed':feed,'site.q.gnd':gnd,'site.q.rod':s=>hit(['rod-bad',some(s,c=>/檢修|維修/.test(c)||bad(c))],['rod-none',some(s,c=>/^(?:沒有?|無)(?:避雷針)?$|新設|增設/.test(c))])}};
  /* ---------- 從備註看出問題 ----------
   * 備註什麼都可能寫，要嚴一點：那一段自己講得出是什麼東西（接地箱、天線…）才算，只寫「壞了」的不猜；不確定的、怕以後會怎樣的、講以前的不算。
   * 判斷錯的，使用者按「不列入彙整」；沒抓到的也不會不見，備註本身一定整段列出來 */
  const MAYBE=/是否|有沒有|會不會|要不要|不確定|不知|還不清楚|如果|假如|萬一|若|以免|避免|防止|預防|擔心|怕/,PAST=/(?:1\d\d|9\d|20\d\d)年|(?:1[01]\d|20[0-4]\d)[./-](?:0?[1-9]|1[0-2])(?![\d歐ω])|去年|前年|上個?(?:月|週|禮拜|星期)|上次|上回|之前|先前|以前|曾|當時/,
    /* 說了要做的：就算那一段有日期（115年要更換）也算 */PLAN=/(?:要|需|應|該|預計|預定|計畫|打算|建議|請)[^,]{0,8}(?:換|修|新增|增設|加裝|新設|重拉|重做|申請|改善)/,NEW=/換|重拉|重做|新增|增設|加裝|新設|另設|加做|增做|延伸插座|(?:額外|另外)(?:做|裝|設|加|拉|接)/;
  /* 別的東西（冷氣主機、網路接頭），不是在講無線電 */
  const OTHER=/電腦|網路|電話|監視|監控|攝影|錄影|電視|冷氣|空調|馬達|電燈|燈具|印表|冰箱|飲水|水管|水龍頭|其他設備|別的設備/,AIR=/gps|wi-?fi|微波|[45]g|lte|電視|網路|監視|手機|電話/;
  const is=(id,f)=>s=>some(s,f)?[id]:[],q=k=>(s,x)=>RULE.site['site.q.'+k](s,x);
  /* [講到什麼, 用哪一套規則（跟會勘清單同一套）, 有這些字的那一段不算] */
  const TOPIC=[[/接地(?:箱|棒|極|銅排|系統)?|銅排|銅條/,gnd],[/天線|立桿|支架|夾具/,(s,x)=>x.kind==='fixed'?ant(s).filter(id=>id!=='ant-roof'):only('ant-bad')(s),AIR],
    [/頂樓|屋頂|樓頂|天臺/,is('ant-roof',c=>/申請|上不去|進不去|管制|鎖住|上鎖|沒有?鑰匙|(?:要|需|先|找|跟|向)[^,]*鑰匙/.test(c))],
    [/饋線|同軸|避雷器|接頭|進線/,(s,x)=>feed(s,x).filter(id=>id!=='feed-spec'),OTHER],[/線槽|pvc/,(s,x)=>feed(s,x).filter(id=>id==='feed-duct'),/電源|電線|網路|電話|監視/],
    [/延長線|插座|電源|迴路|回路|跳電|過載|用電/,pwr,OTHER],[/電瓶|蓄電池/,bat],[/面板|螢幕|按鍵|旋鈕|麥克風|手麥/,panel,OTHER],[/主機|無線電(?!天線|饋線|面板)|機器|設備|電源供應器/,host,OTHER],[/層[板版]/,is('host-shelf',STAT.shelf.need)],
    [/gps/,is('gps-bad',c=>bad(c)||SWAP.test(c)||/收不到|定位不到|不準/.test(c))],[/wi-?fi/,is('wifi-bad',c=>bad(c)||SWAP.test(c)||/連不[上到]|收不到/.test(c))],[/雷達|羅經/,is('old-mix',c=>/干擾|影響/.test(c)&&!/(?:不|沒有?|無|未)(?:會|有|再|受)*(?:干擾|影響)/.test(c))],
    [/不斷電|ups/,q('ups')],[/發電機/,q('gen')],[/冷氣|空調/,q('room')],[/鐵塔|塔身|塔架/,q('tow')],[/避雷針/,q('rod')],[/微波/,q('mw')],[/路由器|[45]g|lte/,q('lte')],[/對外線路|專線|光纖|光纜/,q('wan')],
    [/通話|通訊|收訊|訊號|通聯|聲音|無線電|收不到|雜音/,is('rx-bad',c=>/(?:通話|通訊|收訊|訊號|通聯|聲音|無線電)[^,]{0,4}(?:不清|不好|不良|不佳|很差|太差|斷斷續續|斷訊|微弱|很弱|太弱|雜音|不穩|死角|收不到|不通|聽不[到清])|收不到(?:訊號|聲音|無線電)|雜音(?:很|太|多|大|嚴重)/.test(c)&&!/(?:沒有?|無|不會)(?:雜音|斷訊|死角)/.test(c)),AIR],
    [/進不去|無法進入|不能進去|沒人在|沒人開門/,()=>['go-none'],/頂樓|屋頂|樓頂|天臺|線|管/]];
  /* 「天線在頂樓，鏽蝕嚴重」：這一段沒說是什麼、開頭就是毛病，指的是前一段講的東西 */
  const LEAD=/^(?:已經?|都|也|又|有點?|有些|嚴重|全部|很|目前|現在|但是?|不過|而且|結果|常常?|一直)*(?:生?鏽|腐蝕|壞|損|破|裂|斷|鬆|脫|歪|變形|故障|老化|老舊|打不開|漏水|滲水|沒電|膨脹|太熱|很熱|悶熱|不通風|潮濕|放不下|沒有?(?:地方|位置|空間|反應)|空間不[夠足]|不夠長|太短|太近|當機|(?:要|需要?|建議|得)更?換)/;
  /* 看過的備註記住結果：首頁、彙整頁每重畫一次就要看全部的備註，地點多、備註長的時候會頓。結果只跟種類、哪一種備註、寫了什麼有關，字一改就是新的一段 */
  const MEMO=new Map();
  function memo(s,x,old){const k=`${x.kind}|${old?1:0}|${s}`;let o=MEMO.get(k);if(!o){if(MEMO.size>=600)MEMO.clear();MEMO.set(k,o=scan(s,x,old))}return o}
  /* s＝一段備註、old＝設備備註（常記著以前做過什麼：沒說「要」的更換、新增不算）。回傳 [{id, d 那一整句}] */
  function scan(s,x,old){const E=[],o=[];
    for(const z of String(s).split(/[。！？!?；;\n]+/)){let last='',wait=[];const put=(t,q)=>{if(!q[2]||!q[2].test(t))E.push({z,t,q})};
      for(const c of cut(z)){let T=TOPIC.filter(q=>q[0].test(c)),rest=T.length?c.replace(T[0][0],''):c;
        /* 「天線、饋線都要換」：只有名稱的，跟後面那一段一起看 */
        if(T.length&&!rest.replace(/[的和跟與及還有以]/g,'')){last=c.match(T[0][0])[0];wait.push([last,T[0]]);continue}
        const lead=!T.length&&last&&LEAD.test(c),no=MAYBE.test(c)||PAST.test(c)&&!PLAN.test(c)||old&&NEW.test(c)&&!bad(c)&&!PLAN.test(c)&&!/(?:要|需|得|待|請|建議)/.test(c);
        if(!no){if(T.length||lead)for(const [w,q] of wait)put(w+rest,q);if(lead)for(const q of TOPIC)if(q[0].test(last))put(last+c,q);for(const q of T)put(c,q)}
        wait=[];if(T.length)last=c.match(T[0][0])[0]}}
    for(const q of new Set(E.map(e=>e.q))){const L=E.filter(e=>e.q===q);for(const id of q[1](L.map(e=>e.t).join(','),x))if(x.kind in BY[id].k&&!o.some(p=>p.id===id))o.push({id,d:flat(STAT.unno((L.find(e=>q[1](e.t,x).includes(id))||L[0]).z)).slice(0,200)})}
    return o}
  const {flat}=STAT,J=JSON.stringify,get=(o,p)=>p.split('.').reduce((a,k)=>a&&typeof a==='object'?a[k]:undefined,o),wire=x=>x.kind==='fixed'?[cab(x)&&`${cab(x)} 饋線`,x.fdr.len>0?`約 ${x.fdr.len} m`:''].filter(Boolean).join('，'):'';
  /* 「現場狀況」先幫忙寫好：自己打的照抄；從選單選的不用再抄一次，問題的名稱已經講了。饋線的寫線材和長度 */
  function say(x,p,id){const v=flat(get(x,p)),q=(RADIO.stepAt(x,p)||{f:[]}).f.find(f=>f.p===p),w=id==='feed-new'||id==='feed-spec'?wire(x):'';return [q&&RADIO.optsOf(x,q).map(String).includes(v)?'':v,w].filter(Boolean).join('，')}
  /* 講的是同一件事的：清單上已經有其中一種，備註裡的另一種就不再算 */
  const KIN=[['pwr-ext','pwr-out','pwr-cir'],['gnd-box','gnd-nobox'],['feed-new','feed-spec']];
  const SHELF='host-shelf',/* 會勘清單裡寫到層板的那幾格 */cells=x=>RADIO.stepsOf(x).flatMap(s=>s.f).map(f=>[f.p,get(x,f.p)]).filter(q=>typeof q[1]==='string'&&/層[板版]/.test(q[1]));
  /* 一臺設備現在看得出來的問題。先看會勘清單，再看備註；p＝從哪一格看出來的 */
  function auto(x){const o=[],add=(id,d,p,k=BY[id].k[x.kind])=>{if(!o.some(q=>q.id===id))o.push({id,k,d,p})};
    for(const [p,f] of Object.entries(RULE[x.kind]||{})){const v=get(x,p);if(v)for(const id of f(String(v),x))add(id,say(x,p,id),p)}
    /* 層板寫在哪一格都算：主機、面板、電瓶都可能放機櫃 */for(const [p,v] of cells(x))if(some(v,STAT.shelf.need))add(SHELF,say(x,p,SHELF),p,RADIO.stepAt(x,p).k);
    for(const [p,,s] of STAT.notes(x)){const had=o.map(q=>q.id);for(const q of memo(s,x,p==='note'))if(!KIN.some(K=>K.includes(q.id)&&K.some(id=>id!==q.id&&had.includes(id))))add(q.id,[q.d,q.id==='feed-new'?wire(x):''].filter(Boolean).join('，'),p)}
    /* 同一格寫「沒有地方放，要加層板」：加了層板就有地方放，只算一件 */return o.filter(q=>q.id!=='host-room'||!o.some(z=>z.id===SHELF&&z.p===q.p))}
  /* 一段備註講的是 L 裡的哪幾個問題。清單也寫了同一件事的，問題記在清單那一格，一樣算有講到 */
  const about=(x,p,s,L)=>{const A=memo(s,x,p==='note').map(q=>q.id);return L.filter(q=>q.x===x&&A.some(id=>id===q.id||KIN.some(K=>K.includes(id)&&K.includes(q.id))))};
  /* 從備註看出來的（不是清單上的某一格） */
  const noted=q=>q.p==='sv.note'||q.p==='note',/* 是備註的哪一句（饋線的線材、長度是 App 加上去的） */bare=s=>flat(s).replace(/[。，、；;,.\s]+$/,''),from=(x,q)=>{const w=wire(x),s=flat(q.d);return bare(q.id==='feed-new'&&w&&s.endsWith(w)?s.slice(0,-w.length):s)};

  /* ---------- 備註和清單講的是同一件事 ----------
   * 備註的一句話，拿掉說了等於沒說的字（要、在、放…）和這一項的名稱，剩下的全部在清單（或自己記的問題）的同一段裡找得到，才算重複。
   * 多了別的字、數字不一樣、一邊有「不、沒」一邊沒有，都不算：寧可多講一次，也不可以把使用者寫的漏掉 */
  const ALIAS=[[/\u2044/g,'/'],[/無線電/g,'電臺'],[/不鏽鋼/g,'白鐵'],[/公尺|米/g,'m'],[/公分/g,'cm'],[/歐姆?|ohm/g,'ω'],[/良好|正常|沒有?問題/g,'ok'],[/旁邊/g,'旁'],
    [/(?:額外|另外|另|再)?(?:新增|增加|增設|增做|加裝|加做|加設|新設|新做|新裝|施作)|(?:額外|另外)(?:做|裝|設|加)?|(?:另|再|多)(?:做|裝|設|加)/g,'新增'],
    [/重新(?:拉|佈線?|布線?|牽)|重(?:拉|佈線?|布線?|牽)/g,'重拉'],[/汰換|替換|更換|換新|換掉|換成|換/g,'更換'],[/損壞|毀損|損毀|破損|壞掉|壞了|故障|壞/g,'損壞'],[/鏽蝕|生鏽|鏽掉|鏽/g,'鏽蝕']];
  /* 一段話拆成一個一個字；數字、英文整個算一個（40 不可以算在 400 裡面） */
  const PUN=/^[\p{P}\p{S}]$/u,KEEP=/^[/%<>≤≥=+]$/,word=s=>ALIAS.reduce((t,[r,w])=>t.replace(r,w),norm(s)),tok=s=>(word(s).match(/\d+(?:\.\d+)?|[a-z]+|\S/gu)||[]).filter(c=>!PUN.test(c)||KEEP.test(c));
  /* 照標點切開；「接地箱壞掉要換」沒有標點，也是兩件事 */const parts=s=>word(s).replace(/(損壞|鏽蝕|老化|老舊|鬆動|鬆脫)(?=(?:要|需要?|必須|應該?|建議|就|得)*(?:更換|新增|重拉|修))/g,'$1,').split(/[,、:;。!?\n]+/).map(tok).filter(t=>t.length);
  /* 說了等於沒說的字。「已、了、先、急」不在裡面：做完了沒有、先後、急不急都是使用者要講的 */
  const EMPTY='需要 需 要 必須 應該 應 請 麻煩 建議 可以 可 的 在 於 到 是 有 用 使用 採用 利用 改用 改成 改為 改 放置 放在 放 擺放 擺在 擺 裝在 裝 安裝 設在 設置 設 架設 架在 架 做 位置 地方 處 部分 部份 目前 現在 現場 也 都 就 及 和 與 跟 並 會 被 把 將 一個 一組 一條 一支 約 大約 長度 長 共 總共 此 該 本 安檢所 所內 單位 系統 設備 電臺'.split(' ').map(tok);
  const NEG=/[不沒無未免勿別非]/,OLDS=/原本|原有|原來|既有|現有|沿用|目前|舊/,ADD=tok('新增'),eq=(T,i,W)=>W.every((c,k)=>T[i+k]===c);
  /* T＝備註的一段、C＝清單的一段、lab＝這一項的名稱、N＝這一項的線材和數字（長度、樓層），可以跟 C 接在一起（重拉 400 約 20 米）。2 找得到、1 只有名稱和說了等於沒說的字、0 有別的 */
  function covers(T,C,lab,N){const a=T.join(''),c=C.join(''),n=T.length,A=Array(n+1).fill(0);A[0]=1;if(NEG.test(a)!==NEG.test(c))return 0;
    /* 清單只寫「延伸插座」的，就是要新增；寫「原本的插座」「機櫃內層板」的不是 */const W=[...EMPTY,...lab,...(/延伸/.test(c)&&!OLDS.test(c)?[ADD]:[])];
    for(let i=0;i<n;i++)if(A[i]){for(const w of W)if(eq(T,i,w))A[i+w.length]|=A[i];
      for(const P of [C,...N])for(let p=0;p<P.length;p++){let l=0;while(i+l<n&&p+l<P.length&&P[p+l]===T[i+l]){l++;if(l>1||P.length===1||/^[\da-z]/.test(T[i]))A[i+l]|=2}}}
    return A[n]&2?2:A[n]}
  /* 這一臺清單上寫的、問題寫的，一項一組。從備註看出來的問題不算：那就是備註自己 */
  const LAB={feed:['線','線材'],bfeed:['線','線材'],sfeed:['線','線材']};
  function facts(x,Q){const num=f=>RADIO.F[f.p][0]==='n'||f.p==='fdr.type',G=RADIO.stepsOf(x).map(s=>{const F=s.f.filter(f=>RADIO.filled(x,f.p)),of=L=>L.flatMap(f=>parts(STAT.unit(f,flat(get(x,f.p)))));return {k:s.k,lab:[...new Set([s.s,s.n,...s.n.split(/[＋+／/、]/),...(LAB[s.k]||[])])].map(tok).filter(t=>t.length),C:of(F.filter(f=>!num(f))),N:of(F.filter(num))}});G.push({k:'',lab:[],C:[],N:[]});
    for(const q of Q)if(!q.off&&!noted(q))(G.find(g=>g.k===q.k)||G[G.length-1]).C.push(...[q.t,q.t0,q.d,q.do].flatMap(parts));return G}
  /* 哪幾句重複：[{p 哪一種備註, i 第幾句, s 那一句, twin 前面的備註寫過一模一樣的}]。看得出問題的那一句不算（拿掉的話問題就不見了）；Q＝這一臺的問題（list） */
  function dups(x,Q){const N=STAT.notes(x);if(!N.length)return [];const A=auto(x),src=new Set(A.filter(noted).map(q=>norm(from(x,q)))),G=facts(x,Q),seen=new Set(),o=[];
    for(const [p,,t] of N)STAT.says(t).forEach((s,i)=>{const k=norm(bare(s)),P=parts(s);if(!P.length)return;if(seen.has(k))return o.push({p,i,s,twin:1});seen.add(k);if(src.has(k))return;
      const R=P.map(T=>Math.max(0,...G.flatMap(g=>(g.C.length?g.C:[[]]).map(C=>covers(T,C,g.lab,g.N)))));if(R.every(Boolean)&&R.includes(2))o.push({p,i,s})});
    /* 保險：拿掉以後，看得出來的問題、算不算會勘過，都要跟原來一樣 */if(!o.length)return o;const y=undup(x,o,x.updated),key=L=>L.map(q=>[q.id,q.p,q.d].join()).join('\n');return key(auto(y))!==key(A)||looked(y)!==looked(x)?[]:o}
  /* 算不算會勘過：清單寫了任何一格，或寫了會勘備註 */
  const looked=x=>RADIO.stepsOf(x).some(s=>s.f.some(f=>RADIO.filled(x,f.p)))||!!x.sv.note.trim();
  /* 從備註拿掉這幾句（D＝dups 的結果）。回傳新的物件 */
  function undup(x,D,now){const cut=(p,s)=>STAT.drop(s,(t,i)=>D.some(d=>d.p===p&&d.i===i));return {...x,note:cut('note',x.note),sv:{...x.sv,note:cut('sv.note',x.sv.note)},updated:now}}

  /* ---------- 存檔的那一筆 ---------- */
  const ID=/^[A-Za-z0-9_-]{1,40}$/,ONE=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,n),TXT=(v,n)=>String(v??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g,' ').slice(0,n);
  const TS=v=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(String(v??''))?String(v):'',/* 負責：畫面上最多打 30 個字，存得下 100 個（兩臺合成一臺時，兩邊負責的人都要留著） */LEN={t:60,d:500,do:300,who:30,whos:100},todo=(id,kind)=>BY[id]?BY[id].o[kind]||BY[id].a:'';
  /* 金額：「12,000」「1.2 萬」「3000 元」都收；空白是 null、看不懂是 NaN。逗號要先拿掉，不然 12,000 會變成 12 */
  function money(v){const t=String(v??'').normalize('NFKC').replace(/[,\s]|nt|\$|元/gi,'');if(!t)return null;const m=t.match(/^(\d+(?:\.\d+)?)(萬)?$/),n=m?Math.round(m[1]*(m[2]?1e4:1)):NaN;return n<=1e10?n:NaN}
  const DAY=v=>RADIO.parse('sv.date',String(v??'')).v||'';
  const cost=v=>{const n=typeof v==='string'?money(v):v;return Number.isFinite(n)&&n>=0&&n<=1e10?Math.round(n):null};
  /* 清洗（讀檔、匯入都走這裡，資料不可信）。認不得的代號（較新版本才有的）用存著的名稱照樣列出來，不可以丟掉。
   * own＝使用者改過哪幾段文字（沒改過的跟著會勘走）、man＝自己加的、off＝不列入、ph＝要放進報告的照片（null＝還沒選過，自動放）、who＝誰負責、due＝預計完成的日期。
   * v＝2 的才認得 who、due：39 版以前的 App 存過的沒有這兩格，匯入時不可以當成使用者改成空白（merge） */
  function clean(o,sid,id){if(!o||typeof o!=='object'||!ID.test(sid)||!ID.test(id))return null;const t=ONE(BY[id]?BY[id].t:o.t,LEN.t);if(!t)return null;
    return {id,sid,v:+o.v>1?2:1,k:Object.hasOwn(RADIO.stepBy,o.k)?o.k:'',t,d:TXT(o.d,LEN.d),do:TXT(o.do,LEN.do),own:['d','do'].filter(f=>Array.isArray(o.own)&&o.own.includes(f)),lv:has(LV,o.lv)?o.lv:'',ask:has(ASK,o.ask)?o.ask:'',cost:cost(o.cost),st:has(ST,o.st)?o.st:'',who:ONE(o.who,LEN.whos),due:DAY(o.due),
      ph:Array.isArray(o.ph)?[...new Set(o.ph.filter(p=>typeof p==='string'&&ID.test(p)))].slice(0,50):null,man:o.man?1:0,off:o.off?1:0,created:TS(o.created),updated:TS(o.updated)}}
  /* ---------- 差不多的問題合併、改名稱 ----------
   * 只記「算在誰底下、要叫什麼」（radio.cfg.pg），各地點記的內容都不動：自動看出來的問題還是不用存，隨時可以拆開。
   * 對照表 {key: {to 算在哪一個底下, t 改過的名稱, u 什麼時候改的}}；key＝代號，或 own:＋自己打的名稱。改的時候一律換新的物件 */
  const NOPG=Object.freeze({}),tkey=t=>'own:'+RADIO.codeKey(t),TKEY=new Map(CAT.map(c=>[tkey(c.t),c.id])),IX=new WeakMap();
  /* 自己打的名稱跟選單上的一樣、或跟改過的名稱一樣，就是同一個問題 */
  function byName(pg){let o=IX.get(pg);if(!o){o=new Map(TKEY);const E=Object.entries(pg).filter(q=>q[1].t);for(const [k,v] of [...E.filter(q=>q[1].to),...E.filter(q=>!q[1].to)])o.set(tkey(v.t),k);IX.set(pg,o)}return o}
  /* 自己打的問題是在講要加層板的，也算層板：名稱會留在那一處的現場狀況。使用者拆開過的照他的 */
  const plank=k=>k.startsWith('own:')&&(t=>/^(?:機櫃)?層[板版]$/.test(t)||STAT.shelf.need(t))(norm(k.slice(4)))?SHELF:'';
  /* 現在算在哪一個底下。兩支手機合併的方向相反時會繞圈圈：固定用排在最前面的那一個，不然會變成都沒合併 */
  function root(key,pg=NOPG){const at=byName(pg),seen=[];for(let k=key;;){const i=seen.indexOf(k);if(i>=0)return seen.slice(i).sort()[0];seen.push(k);const n=Object.hasOwn(pg,k)?pg[k].to:at.get(k)||plank(k);if(!n||n===k)return k;k=n}}
  /* 名稱。own＝自己打的那個問題原本的字（代號裡的字去掉了空格、換成大寫，不好看） */
  const nameOf=(k,pg=NOPG,own='')=>Object.hasOwn(pg,k)&&pg[k].t||(BY[k]?BY[k].t:own||k.replace(/^own:/,''));
  /* 換上合併後的 key 和名稱。key0、t0＝原本的；sub＝原本的名稱（跟現在的不一樣才有，要寫在那一處的現場狀況前面） */
  function named(q,pg){const r=root(q.key,pg),t=nameOf(r,pg,r===q.key?q.t:'');return {...q,key:r,key0:q.key,t,t0:q.t,sub:r===q.key||tkey(q.t)===tkey(t)?'':q.t}}
  /* 合併：L＝[[key, 名稱]…] 都算到 to 底下、叫做 t。只改名稱就給空的 L */
  function unite(pg,L,to,t,now){const m={...pg},s=ONE(t,LEN.t);for(const [k,n] of L)if(k!==to)m[k]={to,t:nameOf(k,pg,n)===(BY[k]||{}).t?'':nameOf(k,pg,n),u:now};m[to]={to:'',t:BY[to]&&BY[to].t===s?'':s,u:now};return m}
  /* 拆開：自己獨立一個。這一筆要留著（不是刪掉），另一支手機匯入時才知道是後來拆開的。
   * 合在一起時，別的可能用了它的名稱：名稱還給它，別的改回原本的，不然會有兩種問題同名 */
  function split(pg,k,now){const m={...pg,[k]:{...pg[k],to:'',u:now}},n=tkey(nameOf(k,pg));for(const [j,q] of Object.entries(pg))if(j!==k&&j!==n&&q.t&&tkey(q.t)===n)m[j]={...q,t:'',u:now};return m}
  /* 有哪些算在 r 底下：[[key, 名稱]…] */
  const under=(r,pg)=>Object.keys(pg).filter(k=>k!==r&&pg[k].to&&root(k,pg)===r).map(k=>[k,nameOf(k,pg)]);
  /* 畫面和報告用的一筆：a＝自動看出來的、r＝存檔的，兩邊合起來。p＝從哪一格看出來的（自己加的是空的）、gone＝會勘改過、已經看不出這個問題，但使用者寫過東西，要留著給他看 */
  function view(x,a,r){const id=(a||r).id,own=r?r.own:[],/* 設備換過種類、紀錄還是舊的分類（從別支手機匯入的）：放到這一種的那一列 */q={id,sid:x.id,k:a?a.k:r.k&&(RADIO.fitTags(x.kind,{k:r.k}).k||''),t:BY[id]?BY[id].t:r.t,d:own.includes('d')?r.d:a?a.d:id==='feed-new'&&wire(x)||(r?r.d:''),do:own.includes('do')||!BY[id]?r.do:todo(id,x.kind),own,p:a?a.p:'',auto:!!a,gone:!a&&!r.man};
    for(const f of ['lv','ask','st'])q[f]=r?r[f]:'';return {...q,cost:r?r.cost:null,who:r?r.who:'',due:r?r.due:'',ph:r?r.ph:null,man:r?r.man:0,off:r?r.off:0,created:r?r.created:'',key:isCode(id)?id:tkey(q.t)}}
  /* 一臺設備的所有問題，照會勘清單的順序。會勘改到看不出來的：只選過急不急、要不要協助的就跟著不見；寫過說明、選過照片、標成已解決、決定了誰負責或哪天完成的留著 */
  function list(x,recs,pg=NOPG){const A=auto(x),o=[],S=RADIO.stepsOf(x).map(s=>s.k),at=q=>{const i=S.indexOf(q.k);return i<0?99:i};
    for(const r of recs){const a=A.find(q=>q.id===r.id);if(a||r.man||!r.off&&(r.own.length||r.ph||r.st==='ok'||r.who||r.due))o.push(view(x,a,r))}
    for(const a of A)if(!recs.some(r=>r.id===a.id))o.push(view(x,a,null));
    return o.map((q,i)=>[q,i]).sort((p,q)=>at(p[0])-at(q[0])||(BY[p[0].id]?BY[p[0].id].i:99)-(BY[q[0].id]?BY[q[0].id].i:99)||p[1]-q[1]).map(q=>named(q[0],pg))}
  /* 改內容：q＝list() 出來的那一筆、ch＝{欄位: 新的值}。回傳要存的（新物件）。文字改回和自動的一樣，就當作沒改過。
   * 名稱存原本的那一個（t0）：存成合併後的名稱，拆開就變不回來 */
  function edit(x,q,ch,now){const n={...q,t:q.t0,...ch,v:2,created:q.created||now,updated:now},base={do:todo(q.id,x.kind),d:(auto(x).find(z=>z.id===q.id)||{}).d??(q.id==='feed-new'?wire(x):'')};n.own=q.own.slice();
    for(const f of ['d','do'])if(f in ch){n[f]=TXT(ch[f],LEN[f]);n.own=n.own.filter(z=>z!==f);if(!isCode(q.id)||n[f]!==base[f])n.own.push(f)}
    if('t' in ch)n.t=ONE(ch.t,LEN.t)||q.t0;return clean(n,x.id,q.id)}
  /* 自己加一個：id＝代號，或 uid（自己打的，t、k 要給） */
  const make=(x,id,now,o={})=>clean({t:o.t,k:BY[id]?BY[id].k[x.kind]:o.k,do:BY[id]?todo(id,x.kind):o.do,d:id==='feed-new'?wire(x):'',man:1,v:2,created:now,updated:now},x.id,id);
  /* 匯入：設備還在的才收，同一筆以修改時間較新的為準。回傳要寫進去的。
   * 比較新的那一筆是舊版 App 存的（v1，不認得負責、預計完成）：這兩格從另一邊補，不然在舊手機上改個進度，這裡填的就不見了 */
  const fill=(n,o)=>n.v<2&&o.v>1&&(o.who||o.due)?{...n,v:2,who:o.who,due:o.due}:n;
  function merge(old,inc,ok){const by=new Map();for(const r of inc){if(!ok(r.sid))continue;const k=r.sid+':'+r.id,a=by.get(k)||old(r.sid,r.id),q=a?r.updated>a.updated?fill(r,a):fill(a,r):r;if(q!==a)by.set(k,q)}return [...by.values()]}
  /* 「自己打」的可以在別的地點直接選，同一個問題才會歸在一起 */
  const typed=L=>{const m=new Map();for(const q of L)if(q.key.startsWith('own:')&&!m.has(q.key))m.set(q.key,{t:q.t,do:q.do});return [...m.values()].slice(0,20)};

  /* ---------- 彙整 ---------- */
  /* 「6 個地點、2 臺車裝臺」：固定臺照地點算，同一個安檢所、同一個隊部兩臺算一個地點 */
  function count(X){const o=[],f=X.filter(x=>x.kind==='fixed'),m=new Map();if(f.length)o.push(`${new Set(f.map(x=>x.unit.post||x.unit.grp?RADIO.unitKey(x.unit):x.id)).size} 個地點`);
    for(const x of X)if(x.kind!=='fixed')m.set(x.kind,(m.get(x.kind)||0)+1);for(const [k,n] of m)o.push(`${n} ${RADIO.KIND[k].q}${RADIO.KIND[k].n}`);return o.join('、')||'0 個地點'}
  /* 一種問題裡大家都選一樣的值；不一樣就是 null */
  const same=(L,f)=>L.every(q=>q[f]===L[0][f])?L[0][f]:null,uniq=L=>[...new Set(L.filter(Boolean))];
  /* 幾處、幾件：合併之後，同一個地點可能有兩筆算在同一種問題底下，只算一件 */
  const spots=L=>new Set(L.map(q=>q.sid)).size,many=L=>new Set(L.map(q=>q.sid+'|'+q.key)).size,per=(L,f)=>{const m=new Map();for(const q of L)m.set(f(q),[...(m.get(f(q))||[]),q]);return [...m.values()]};
  /* 現場狀況。合併進來的，前面寫原本的名稱 */
  const told=q=>[q.sub,q.d.trim()].filter(Boolean).join('：');
  /* 一種問題的建議作法：[{s 作法, L 哪些地點}]，最多地點用的在前。大部分都一樣時只有不一樣的要寫地點（L 是空的＝不用寫）；清空沒寫的也要列，不然會以為跟別的一樣 */
  function ways(L){const m=new Map();for(const q of L){const s=q.do.trim();if(!m.has(s))m.set(s,[]);m.get(s).push(q.at)}const W=[...m].map(([s,at])=>({s,L:uniq(at)})).sort((a,b)=>!a.s-!b.s||b.L.length-a.L.length);
    if(W[0].s&&(W.length===1||W[0].L.length>1&&W[0].L.length>W[1].L.length))W[0].L=[];return W.length===1&&!W[0].s?[]:W}
  const wayText=w=>(w.L.length?w.L.join('、')+'：':'')+(w.s||'作法還沒決定');
  /* X＝要彙整的設備（照顯示順序）、of(x)＝它的問題、ns＝X 是由北到南排的。groups：急的在前，再來是地點多的。done＝已經會勘的（清單寫了任何一格，或寫了會勘備註）、todo＝還沒會勘的、memo＝有寫備註的、dup＝備註哪幾句跟清單重複（設備 id → dups）。
   * 不可以用 RADIO.progress 看：只寫了補充的那一格（量了饋線長度，還沒選怎麼走）不算做完一項，會整臺沒算到 */
  function sum(X,of,ns=false){const nm=RADIO.names(X),by=new Map(X.map(x=>[x.id,of(x)])),dup=new Map(X.map(x=>[x.id,dups(x,by.get(x.id))]).filter(q=>q[1].length)),I=X.flatMap(x=>by.get(x.id).map(q=>({...q,x,at:nm.get(x.id)}))),on=I.filter(q=>!q.off),open=on.filter(q=>q.st!=='ok'),m=new Map();
    for(const q of open){const g=m.get(q.key)||{key:q.key,id:BY[q.key]?q.key:'',t:q.t,L:[]};g.L.push(q);m.set(q.key,g)}
    const groups=[...m.values()].map((g,i)=>({...g,i:BY[g.id]?BY[g.id].i:900+i,n:spots(g.L),hi:spots(g.L.filter(q=>q.lv==='hi')),new:g.L.some(q=>q.id==='feed-new'),lv:same(g.L,'lv'),ask:same(g.L,'ask'),who:same(g.L,'who'),due:same(g.L,'due'),do:ways(g.L)})).sort((a,b)=>!!b.hi-!!a.hi||b.n-a.n||a.i-b.i);
    return {X,ns,nm,dup,open,n:many(open),groups,ok:on.filter(q=>q.st==='ok'),off:I.filter(q=>q.off),done:X.filter(looked),todo:X.filter(x=>!looked(x)),memo:X.filter(x=>STAT.notes(x).length)}}
  /* ---------- 誰負責、預計哪一天完成 ----------
   * 沒填的寫「待確認」，不可以自己指派。today＝今天：逾期從外面傳進來的這一天算，報告、講稿、畫面才會一致 */
  const WHO=['廠商','本單位','現場單位'],late=(q,today)=>!!q.due&&q.st!=='ok'&&q.due<today;
  /* 畫面和講稿的日期：今年的不用寫年 */
  const day=(d,today='')=>{const s=roc(d),i=s.indexOf('年');return i>0&&d.slice(0,4)===today.slice(0,4)?s.slice(i+1):s};
  /* 選單上的幾個日子 [[日期, 名稱]…]：近的在前，同一天只留一個，今天以前的不列 */
  function days(today){const [y,m,d]=today.split('-').map(Number),at=(M,D)=>new Date(Date.UTC(y,M,D)).toISOString().slice(0,10),o=new Map();
    for(const [v,t] of [[at(m-1,d+7),'一週後'],[at(m-1,d+14),'兩週後'],[at(m,0),'這個月底'],[at(m+1,0),'下個月底'],[at(m+2,0),'下下個月底'],[at(12,0),'年底']])if(v>today&&!o.has(v))o.set(v,`${t}（${day(v,today)}）`);return [...o].sort((a,b)=>a[0]<b[0]?-1:1)}
  /* 一件一件的：同一個地點的同一種問題算一件，加起來就是待處理的件數。兩筆合成一件的，負責的人都列、日期照先到的 */
  const jobs=(L,today='')=>per(L,q=>q.sid+'|'+q.key).map(A=>({q:A.find(q=>late(q,today))||A[0],L:A,at:A[0].at,t:A[0].t,who:uniq(A.map(q=>q.who)).join('、'),due:A.map(q=>q.due).filter(Boolean).sort()[0]||'',late:A.some(q=>late(q,today)),st:A.some(q=>q.st==='do')?'do':''}));
  /* 幾件決定了誰負責、哪一天，幾件逾期。整份都沒填過是 null：報告、講稿就不用講 */
  function plan(S,today){const J=jobs(S.open,today),m=new Map();if(!J.some(j=>j.who||j.due))return null;for(const j of J)if(j.who)m.set(j.who,[...(m.get(j.who)||[]),j]);
    const by=L=>L.slice().sort((a,b)=>(a.due||'~')<(b.due||'~')?-1:(a.due||'~')>(b.due||'~')?1:0);return {J,who:[...m].map(([w,L])=>({w,L:by(L)})).sort((a,b)=>b.L.length-a.L.length),none:by(J.filter(j=>!j.who)),nodue:J.filter(j=>!j.due),late:by(J.filter(j=>j.late))}}
  /* 改善追蹤表：同一種問題、同一個人負責、同一天、同樣進度的放同一列。先到期的在前，沒有日期的在後 */
  function track(S,today){const m=new Map();S.groups.forEach((g,i)=>{for(const j of jobs(g.L,today)){const k=JSON.stringify([i,j.who,j.due,j.late,j.st]),r=m.get(k)||{...j,i,at:[]};r.at.push(j.at);m.set(k,r)}});
    return [...m.values()].sort((a,b)=>{const p=a.due||'~',q=b.due||'~';return p<q?-1:p>q?1:!a.who-!b.who||a.i-b.i})}
  /* ---------- 機櫃層板另外統計 ----------
   * 一個地點一處，剛好在一列：同一座機櫃的放一起，寫了兩座的自己一列，看不出來的在「沒寫是哪一座」。幾處跟「機櫃要新增層板」這個問題一樣：已解決、不列入的也跟著它。
   * 在哪裡：改過的「現場狀況」最準，再來是寫到層板的那一句、同一則的其他句，最後看主機放在哪裡 */
  const NOWHERE='沒寫是哪一座機櫃',SEAT={fixed:'sv.host',car:'car.host',boat:'boat.host'},/* 同一座的不同寫法放一起：值班桌下左側機櫃＝值班臺桌下左側的機櫃、監視機櫃＝監視器機櫃 */rackKey=s=>KIT.plain(s).replace(/監視(?:器|系統)/g,'監視').replace(/機?櫃子?$/,'櫃');
  /* 這一臺寫到層板的每一句：[{p 哪一格, s 那一句, more 同一格的其他句, need 有沒有說要新增}] */
  const planks=x=>[...cells(x).map(q=>[...q,0]),...STAT.notes(x).map(([p,,t])=>[p,t,1])].flatMap(([p,t,memoed])=>{const L=STAT.says(t);return L.map((s,i)=>({p,s:flat(s),more:L.filter((_,j)=>j!==i).join('\n'),need:memoed?memo(s,x,p==='note').some(q=>q.id===SHELF):some(s,STAT.shelf.need)})).filter(q=>/層[板版]/.test(q.s))});
  /* 主機放在哪裡：跟機櫃的名稱不一樣才有（「原本位置」「機櫃內」等於沒講） */
  function seat(x,t=''){const h=flat(SEAT[x.kind]?get(x,SEAT[x.kind]):'').split(/[，,；;。]/).filter(c=>c.trim()&&!/層[板版]/.test(c)).join('，'),z=norm(h);return !z||/^(?:跟|與|同|在)?原(?:本|有|來)?的?(?:位置|地方|處所?)(?:相同|一樣)?$|^(?:機|立)?櫃[內裡中]?$/.test(z)||t&&!rackKey(z.replace(/[內裡中]$/,'')).replace(rackKey(t),'')?'':h}
  function shelf(S){const typed=q=>!isCode(q.id)||q.own.includes('d'),/* 別的問題裡寫到要加層板的也算 */mine=q=>root(q.key0)===SHELF||typed(q)&&some(q.d,STAT.shelf.need),open=S.open.filter(mine),ok=S.ok.filter(mine),m=new Map(),o={n:0,pcs:0,no:0,rows:[],ok:[],rest:[],draw:[]},{where,pcs}=STAT.shelf;
    for(const x of S.X){const at=S.nm.get(x.id),Q=open.filter(q=>q.x===x),B=planks(x),done=ok.find(q=>q.x===x);
      if(x.kind==='site')for(const r of x.site.rk){const L=r.L.filter(q=>q.k==='shelf');if(L.length)o.draw.push({x,at,n:L.length,t:`${r.n} ${L.map(q=>SITE.uText(q)).sort(RADIO.cmp).join('、')}`})}
      if(!Q.length){if(done)o.ok.push({x,at,q:done});else if(B.length)o.rest.push({x,at,p:B[0].p,s:B.map(b=>b.s).join('；')});continue}
      const own=Q.filter(typed).map(q=>({s:[isCode(q.id)?'':q.t0,q.d].filter(Boolean).join('，'),more:''})),say=B.filter(b=>b.need),host=flat(SEAT[x.kind]?get(x,SEAT[x.kind]):''),/* 備註別處寫了主機要用哪一座 */use=STAT.notes(x).flatMap(([,,t])=>STAT.says(t)).filter(s=>!/層[板版]/.test(s)&&/主機|使用|改用|利用|移[到至入]|搬[到至進]/.test(s)).join('\n');let N=[];
      for(const L of [own.map(q=>[q.s]),say.map(q=>[q.s]),[...own,...say].map(q=>[q.more]),[[host]],[[use]]]){for(const n of L.flatMap(where))if(!N.some(t=>rackKey(t)===rackKey(n)))N.push(n);if(N.length)break}
      const t=N.join('、')||NOWHERE,k=N.map(rackKey).sort().join('|'),/* 清單和備註寫的是同一件事：同一則的加起來，兩邊取多的 */add=L=>{const e=new Map();for(const q of L)e.set(q.p,(e.get(q.p)||0)+pcs(q.s)*(/各/.test(q.s)?Math.max(1,N.length):1));return Math.max(0,...e.values())},c=add(own)||add(say)||add(B),g=m.get(k)||{k,w:new Map(),pcs:0,L:[]};
      g.L.push({x,at,q:Q[0],pcs:c,host:seat(x,N.length?t:'')});g.pcs+=c;g.w.set(t,(g.w.get(t)||0)+1);m.set(k,g);o.n++;o.pcs+=c;if(!c)o.no++}
    /* 名稱用寫得最多的那一種 */for(const g of m.values())g.t=[...g.w].sort((a,b)=>b[1]-a[1])[0][0];
    o.rows=[...m.values()].sort((a,b)=>!a.k-!b.k||b.L.length-a.L.length);return o.n||o.ok.length||o.rest.length||o.draw.length?o:null}
  const spotOf=p=>p.at+(p.host?`（主機：${p.host}）`:''),drawn=K=>K.draw.length?`站臺的機櫃圖上已經排了 ${K.draw.reduce((a,d)=>a+d.n,0)} 片：${K.draw.map(d=>`${d.at}（${d.t}）`).join('、')}。`:'';
  /* 有沒有東西可以匯出 */
  const any=S=>S.done.length+S.memo.length+S.open.length+S.ok.length>0;
  /* 要重拉的饋線：每一種線幾處、共幾公尺 */
  const wires=L=>STAT.cables(L.filter(q=>q.id==='feed-new'&&q.x.kind==='fixed').map(q=>q.x));
  const wireText=e=>`${wireName(e)} ${e.L.length} 處${e.m?`共 ${e.m} m`:''}${wireNo(e)}`;
  /* 要上級協助的：同一種協助、同一種問題算一項。cost＝已經估的加起來、no＝還沒估的 */
  function asks(S){const o=[];for(const [k,n] of ASK.slice(2))for(const g of S.groups){const L=g.L.filter(q=>q.ask===k);if(L.length)o.push({k,n,g,c:spots(L),at:uniq(L.map(q=>q.at)),cost:L.reduce((a,q)=>a+(q.cost||0),0),no:per(L,q=>q.sid).filter(A=>A.every(q=>q.cost===null)).length})}return o}
  const yuan=n=>`${Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g,',')} 元`,fund=a=>a.no===a.c?'還沒估':yuan(a.cost)+(a.no?`（${a.no} 處還沒估）`:'');
  /* 國曆 */
  const roc=d=>{const m=String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return !m?'':+m[1]>1911?`${+m[1]-1911}年${+m[2]}月${+m[3]}日`:d};
  function when(S){const D=S.X.filter(x=>!S.todo.includes(x)).map(x=>x.sv.date).filter(Boolean).sort();if(!D.length)return '';const a=roc(D[0]),b=roc(D[D.length-1]);return a===b?a:`${a}至${a.split('年')[0]===b.split('年')[0]?b.split('年')[1]:b}`}
  /* ---------- 照片 ---------- */
  /* L＝那一臺的照片（照編號）。選過的照選的；沒選過就放那一項的第一張。已經移走、刪掉的不算 */
  const pics=(q,L)=>q.ph?q.ph.filter(id=>L.some(o=>o.id===id)):q.k?L.filter(o=>o.k===q.k).slice(0,1).map(o=>o.id):[];
  /* 報告附件的照片：重新編號，同一張用在兩個問題只放一次。no＝每個問題用到幾號（key 是 設備:代號） */
  function album(S,of){const by=new Map(),no=new Map();
    for(const x of S.X)for(const q of S.open)if(q.x===x)for(const id of pics(q,of(x))){const p=by.get(id)||{id,n:by.size+1,at:q.at,t:[]};p.t.push(q.t);by.set(id,p);const k=q.sid+':'+q.id;no.set(k,[...(no.get(k)||[]),p.n])}
    return {no,L:[...by.values()].map(p=>({id:p.id,n:p.n,cap:short(`照片 ${p.n}　${p.at}　${uniq(p.t).join('、')}`,22)}))}}
  /* PDF 的照片說明只有一行：全形算 1、半形算半個字 */
  function short(s,n){const L=[...s],z=c=>c.charCodeAt(0)<256?.5:1;if(L.reduce((a,c)=>a+z(c),0)<=n)return s;let w=1,o='';for(const c of L){w+=z(c);if(w>n)break;o+=c}return o+'…'}

  /* ---------- 給上級看的報告（Word 與 PDF 共用） ----------
   * 核定頻率、座標、地址、會勘人員不放：會傳給別的單位。備註要不要放由使用者選（nt）。日期用國曆 */
  /* 備註放哪些：all 會勘備註和設備備註（重複的只寫一次）、full 兩種都整段照抄、sv 只放會勘備註（重複的只寫一次）、0 都不放 */
  const memos=(x,nt='all')=>STAT.notes(x).filter(q=>nt==='all'||nt==='full'||nt==='sv'&&q[0]==='sv.note');
  /* 一種備註拿掉重複的：跟清單一樣的、在 said 裡的（設備|那一句：前面講過了） */
  const fresh=(S,x,p,t,said)=>STAT.drop(t,(s,i)=>(S.dup.get(x.id)||[]).some(d=>d.p===p&&d.i===i)||said.has(x.id+'|'+norm(bare(s))));
  /* 從備註看出來的問題，現場狀況寫的是備註的句子：備註不放的話，那一句也不可以跟著印出來（自己改過的照印） */
  const hush=(q,nt)=>noted(q)&&!q.own.includes('d')&&!memos(q.x,nt).some(m=>m[0]===q.p)?{...q,d:q.id==='feed-new'?wire(q.x):''}:q;
  /* 備註寫到鑰匙、密碼、電話這些的：[{x, w 哪幾個字}]。給外單位之前先提醒 */
  const privs=(S,nt)=>S.memo.map(x=>({x,w:uniq(memos(x,nt).flatMap(q=>STAT.priv(q[2])))})).filter(q=>q.w.length);
  /* 每一項怎麼做的表：[[項目, 寫法, 處數, 地點]…]。沒寫的也列，才知道還差哪些 */
  function plain(S,g){const at=L=>L.length===g.X.length&&L.length>1?'全部':L.map(x=>S.nm.get(x.id)).join('、');
    return g.I.flatMap(q=>q.F.flatMap(({f,W,no})=>{const n=q.F.length>1?`${q.n}（${f.l}）`:q.n;return [...W.map(w=>[n,w.s,String(w.L.length),at(w.L)]),...no.map(([t,L])=>[n,`（${t}）`,String(L.length),at(L)])]}))}
  function lead(S){const all=count(S.X),done=S.X.filter(x=>!S.todo.includes(x)),B=count(S.X.filter(x=>S.open.some(q=>q.x===x))),{n}=S;
    return `${!done.length?`一共 ${all}，都還沒會勘`:S.todo.length?`一共 ${all}，已經會勘 ${count(done)}`:`會勘 ${all}`}，${!n?'沒有待處理的問題':S.X.length===1?`有 ${n} 件問題`:`${B===all||B===count(done)?'都有問題':`其中 ${B}有問題`}，歸納成 ${S.groups.length} 種、共 ${n} 件`}。`}
  const HINT='電源的施工須由合格電匠／電機技師依用戶用電設備裝置規則確認。';
  /* 這些問題要一起講的提醒：長度是估的、電源要找電匠 */
  const tips=L=>[wires(L).some(e=>e.m)&&'饋線的長度是會勘時估的，下料前請現場複核。',L.some(q=>/^pwr-(?:ext|out|len|cir|cap)$/.test(q.id))&&HINT].filter(Boolean);
  /* o＝{date 今天, album, scope 只彙整哪些（沒有就是全部）, nt 備註放哪些} */
  function report(S,o={}){const {pairs,span,heads}=REPORT,B=[],H=heads(B),A=o.album||{L:[],no:new Map()},hi=S.groups.filter(g=>g.hi).length,Q=asks(S),W=wires(S.open),U=uniq(S.X.map(x=>[x.unit.br,x.unit.grp].filter(Boolean).join(' › '))),dash=v=>v||'—',fine=S.X.filter(x=>!S.todo.includes(x)&&!S.open.some(q=>q.x===x)),at=L=>L.map(x=>S.nm.get(x.id)).join('、');
    /* 問題明細的「現場狀況」印過的那一句，備註不再印 */const said=new Set(S.open.filter(noted).map(q=>q.sid+'|'+norm(from(q.x,hush(q,o.nt))))),memo0=S.X.map(x=>[x,memos(x,o.nt)]).filter(q=>q[1].length),memo=o.nt==='full'?memo0:memo0.map(([x,L])=>[x,L.map(([p,l,t])=>[p,l,fresh(S,x,p,t,said)]).filter(q=>q[2])]).filter(q=>q[1].length),less=J(memo)!==J(memo0);
    const G=STAT.kinds(S.done),D=STAT.units(S),PL=plan(S,o.date),K=shelf(S);
    B.push({t:'title',s:'無線電會勘彙整報告'});H('摘要');B.push({t:'p',s:lead(S)+(hi?`其中 ${hi} 種要優先處理。`:'')+(Q.length?`需要上級協助的有 ${Q.length} 項。`:'')+(PL?`已經決定誰負責的有 ${S.n-PL.none.length} 件${PL.late.length?`，逾期 ${PL.late.length} 件`:''}。`:'')});
    B.push({t:'kv',rows:pairs([['彙整日期',roc(o.date)],['會勘日期',when(S)||'未填'],...(U.length?[['單位',U.join('\n'),1]]:[]),['彙整範圍',`${o.scope?o.scope+'：':''}${count(S.X)}${S.ns?'（由北到南排列）':''}`,1],['待處理',`${S.n} 件`],['已解決',`${many(S.ok)} 件`],...(fine.length?[['沒有問題',at(fine),1]]:[]),...(S.todo.length?[['還沒會勘',at(S.todo),1]]:[])])});
    if(D.length>1){H('各單位統計');B.push({t:'table',head:['單位','已會勘','有問題','待處理','有備註'],w:[40,15,15,15,15],al:'lcccc',rows:[...D.map(u=>[u.label,`${u.done}／${u.all} 處`,`${u.bad} 處`,`${u.n} 件`,`${u.memo} 處`]),['合計',`${S.done.length}／${S.X.length} 處`,`${D.reduce((a,u)=>a+u.bad,0)} 處`,`${S.n} 件`,`${S.memo.length} 處`]]})}
    if(S.groups.length){H('問題彙整');B.push({t:'table',head:['項次','問題','處數','地點','建議作法'],w:[7,27,8,29,29],al:'clcll',rows:S.groups.map((g,i)=>[String(i+1),[g.t+(g.hi?g.hi===g.n?'（急）':`（${g.hi} 處急）`:''),...(g.new?W.map(e=>wireText(e)):[])].join('\n'),String(g.n),uniq(g.L.map(q=>q.at)).join('、'),dash(g.do.map(wayText).join('\n'))])});
      const N=tips(S.open);if(N.length)B.push({t:'p',s:N.join(''),small:1})}
    if(K&&(K.n||K.draw.length)){const w=K.pcs>0,no=K.rows.some(r=>!r.k);H('機櫃層板統計');if(K.n)B.push({t:'table',head:['哪一座機櫃','處數',...(w?['片數']:[]),'地點'],w:w?[28,9,9,54]:[30,10,60],al:w?'lccl':'lcl',rows:[...K.rows.map(r=>[r.t,String(r.L.length),...(w?[dash(r.pcs?String(r.pcs):'')]:[]),r.L.map(spotOf).join('、')]),...(K.rows.length>1?[['合計',String(K.n),...(w?[String(K.pcs)]:[]),'']]:[])]});
      const N=[w&&K.no?`片數只加有寫的，另外 ${K.no} 處沒寫幾片。`:'',no?'沒寫是哪一座的，施工前請先確認。':'',drawn(K)].filter(Boolean);if(N.length)B.push({t:'p',s:N.join(''),small:1})}
    if(Q.length){H('需要上級協助的事項');B.push({t:'table',head:['項次','協助事項','問題','地點','概估金額'],w:[7,18,25,30,20],al:'cllll',rows:Q.map((a,i)=>[String(i+1),a.n,a.g.t,a.at.join('、'),a.k==='fund'?fund(a):'—'])});
      const M=Q.filter(a=>a.k==='fund'),n=M.reduce((s,a)=>s+a.cost,0),no=M.reduce((s,a)=>s+a.no,0);if(n)B.push({t:'p',s:`經費合計 ${yuan(n)}${no?`，另有 ${no} 處還沒估`:''}。金額是概估，以廠商報價為準。`,small:1})}
    if(PL){H('改善追蹤');B.push({t:'table',head:['項次','問題','地點','負責','預計完成','進度'],w:[7,22,26,14,20,11],al:'cllllc',rows:track(S,o.date).map((r,i)=>[String(i+1),r.t,uniq(r.at).join('、'),r.who||'待確認',r.due?roc(r.due)+(r.late?'\n（逾期）':''):'待確認',nameIn(ST,r.st)])});if(PL.late.length)B.push({t:'p',s:'逾期是照彙整日期算的。',small:1})}
    if(S.open.length){H('各地點問題明細');B.push({t:'table',head:['地點','問題','現場狀況','照片'],w:[24,28,36,12],al:'lllc',rows:S.X.flatMap(x=>per(S.open.filter(q=>q.x===x),q=>q.key)).map(L=>[L[0].at,L[0].t+[L.some(q=>q.lv==='hi')?'急':'',L.some(q=>q.st==='do')?'處理中':''].filter(Boolean).map(s=>`（${s}）`).join(''),dash(L.map(q=>told(hush(q,o.nt))).filter(Boolean).join('\n')),span([...new Set(L.flatMap(q=>A.no.get(q.sid+':'+q.id)||[]))].sort((a,b)=>a-b))||'—'])})}
    if(S.ok.length){H('已解決的問題');const w=S.ok.some(q=>q.who);B.push({t:'table',head:['地點','問題',...(w?['負責']:[]),'作法'],w:w?[26,28,16,30]:[28,34,38],al:w?'llll':'lll',rows:S.ok.map(q=>[q.at,q.t+(q.sub?`（${q.sub}）`:''),...(w?[dash(q.who)]:[]),dash(q.do.trim())])})}
    if(G.length){H('安裝位置與作法統計');for(const g of G){if(G.length>1)B.push({t:'h',s:`${RADIO.KIND[g.kind].n}（${g.X.length} ${RADIO.KIND[g.kind].q}）`,lv:2});B.push({t:'table',head:['項目','寫法','處數','地點'],w:[21,35,9,35],al:'llcl',rows:plain(S,g)})}
      B.push({t:'p',s:'只算已經會勘的。一臺設備算一處，寫法一樣的放在一起。',small:1})}
    if(memo0.length>1){H('備註統計');B.push({t:'table',head:['講到什麼','寫法','處數','地點'],w:[19,34,9,38],al:'llcl',rows:topics(S,o.nt).flatMap(t=>{const A=[],one=[],same=[];
        /* 好幾處寫一樣的才列那一句；跟清單寫一樣的只算幾處，那一句不再印（整段照抄時照印） */for(const w of t.W){const L=w.L.filter(q=>o.nt==='full'||!q.dup);same.push(...w.L.filter(q=>!L.includes(q)));if(L.length)(L.length>1?A:one).push([w.s,L])}
        return [...A,...(one.length>1?[[`（${A.length?'其他':''}每一處寫的不一樣）`,one.flatMap(q=>q[1])]]:one),...(same.length?[['（跟會勘清單寫的一樣）',same]]:[])].map(([s,L],i)=>{const at=uniq(L.map(q=>S.nm.get(q.x.id)));return [t.t+(i?'':`\n（${t.n} 處）`),s,String(at.length),at.join('、')]})})});B.push({t:'p',s:'照備註寫的字分。一處講到好幾項的，每一項都算。',small:1})}
    if(memo0.length){H('各地點備註');if(memo.length)B.push({t:'table',head:['地點','備註'],w:[24,76],al:'ll',rows:memo.map(([x,L])=>[S.nm.get(x.id),L.map(q=>`${q[1]}：${q[2]}`).join('\n')])});if(less)B.push({t:'p',s:'備註跟前面的問題、清單寫的是同一件事的，不再重複。',small:1})}
    if(A.L.length)B.push({t:'photos',s:'附件　現場照片',items:A.L});return B}

  /* ---------- 講稿 ---------- */
  const NO=['一','二','三','四','五','六','七','八','九','十'],nth=i=>NO[i]||String(i+1),dot=s=>s.trim().replace(/[。，、；;,.\s]+$/,'')+'。';
  /* 地點太多就只唸前面幾個：全部的名稱在報告裡 */
  const say3=(L,u='處')=>L.length>8?`${L.slice(0,6).join('、')}等 ${L.length} ${u}`:L.join('、');
  function meters(W){const M=W.filter(e=>e.m),no=W.reduce((a,e)=>a+e.no,0);return M.length?`要用 ${M.map(e=>`${wireName(e)} ${e.m} 公尺`).join('、')}${no?`，還有 ${no} 處的長度沒量`:''}。`:no?'長度還沒量。':''}
  /* 接在一起唸的字：中文和英文、數字中間空一格（在 KAA-0001、建議 GPS 天線…），使用者自己打的字不動 */
  const HAN=/[\u3400-\u9fff]/,gap=(a,b)=>HAN.test(a.slice(-1))&&/^\w/.test(b)||/\w$/.test(a)&&HAN.test(b[0])?`${a} ${b}`:a+b;
  /* 寫法一樣的現場狀況放在一起：[[寫法, 哪幾筆]…]，多的在前。跟問題的名稱一樣就不用再講一次，寫法是空的 */
  const scenes=L=>{const m=new Map();for(const q of L){const d=from(q.x,{...q,d:told(q)}),t=norm(d)===norm(q.t)?'':d;m.set(t,[...(m.get(t)||[]),q])}return [...m].sort((a,b)=>b[1].length-a[1].length)};
  /* 現場狀況：寫法一樣的地點一起講，最多講 n 種。饋線的線材、長度另外合計，這裡拿掉。講過的記在 hot（設備|欄位）、said（設備|備註的那一句），後面才不會再講一次。
   * 回傳 {s, all}：all＝每一處的名稱都在這裡唸到了，前面就不用先唸一次「包括…」；地點多的那一種只講幾處，名稱前面唸過了 */
  function scene(L,n,hot,said){const all=scenes(L),A=all.filter(q=>q[0]),T=A.slice(0,n),sp=uniq(L.map(q=>q.at)).length;for(const [,G] of all.filter(q=>!q[0]||T.includes(q)))for(const q of G){hot.add(q.sid+'|'+q.p);if(noted(q))said.add(q.sid+'|'+norm(from(q.x,q)))}
    if(!T.length)return {s:''};const N=T.map(q=>uniq(q[1].map(q=>q.at)));if(T.length===1&&N[0].length===sp)return {s:`現場狀況${sp>1?'都是':''}：${T[0][0]}。`};
    return {s:`現場狀況：${T.map(([t],i)=>`${t}（${N[i].length>3?`${N[i].length} 處`:N[i].join('、')}）`).join('；')}${A.length>n?`；其他 ${spots(A.slice(n).flatMap(q=>q[1]))} 處寫在報告裡`:''}。`,all:A.length<=n&&A.length===all.length&&N.every(q=>q.length<=3)}}
  /* 每一項的位置和作法。前面講問題時講過的（hot）不再講；一項最多講 8 種寫法；講過的有幾處要交代，數字加起來才會對。饋線的線材要整種一起講，還有不是重拉的才講（重拉的前面合計過了） */
  function tour(S,hot){const o=[],G=STAT.kinds(S.done);
    for(const g of G){const none=[],P=[];for(const q of g.I){if(!q.got){none.push(q.s);continue}
        const T=q.F.filter(({f})=>!/^sv\.f(?:loors|h)$/.test(f.p)).map(({f,W,no},i)=>{const wire=f.p==='fdr.type',cold=x=>!hot.has(x.id+'|'+(wire?'sv.feed':f.p)),R=wire?W.some(w=>w.L.some(cold))?W:[]:W.map(w=>({s:w.s,L:w.L.filter(cold)})).filter(w=>w.L.length),old=wire?0:W.reduce((a,w)=>a+w.L.filter(x=>!cold(x)).length,0);if(!R.length&&!no.length)return '';
          const n=R.length===9?9:8,more=R.slice(n).reduce((a,w)=>a+w.L.length,0),s=R.length===1&&R[0].L.length===g.X.length?`${g.X.length>1?`${g.X.length} 處都是`:''}「${bare(R[0].s)}」`:[...R.slice(0,n).map(w=>w.L.length>1?`「${bare(w.s)}」有 ${w.L.length} 處`:`${gap(S.nm.get(w.L[0].id),'是')}「${bare(w.s)}」`),...(more?[`其他 ${more} 處寫在報告裡`]:[]),...(old?[`有問題的 ${old} 處前面講過了`]:[]),...no.map(([t,L])=>`${/* 好幾格的，第一格要講是哪一格沒寫 */!i&&q.F.length>1?f.l:''}${t}的有 ${L.length} 處`)].join('；');return `${i?f.l+'：':''}${s}。`}).join('');
        if(T)P.push({b:q.n+'：',s:T.replace(/\u00a0m/g,' 公尺')})}
      if(none.length)P.push({b:none.join('、')+'：',s:g.X.length>1?'每一處都還沒寫。':'還沒寫。'});
      if(P.length)o.push({b:`${o.length?'再來是':'接下來是'}${G.length>1?RADIO.KIND[g.kind].n:''}每一項的位置和作法${g.X.length>1?`，一共 ${g.X.length} 處`:''}。`,s:''},...P)}return o}
  /* 各地點的備註，一處一段。跟清單重複的、講問題時唸過的那一句（said）不再唸；好幾個地點寫一樣的，合在一起先唸一次 */
  function readMemo(S,said,nt){const M=S.memo.map(x=>[x,memos(x,nt).map(([p,,t])=>fresh(S,x,p,t,said)).filter(Boolean)]),by=new Map();
    for(const [x,L] of M)for(const s of L.flatMap(STAT.says))if(s){const k=norm(bare(s)),e=by.get(k)||{s:bare(s),L:[]};if(!e.L.includes(x))e.L.push(x);by.set(k,e)}
    const same=[...by.values()].filter(e=>e.L.length>1),no=new Set(same.map(e=>norm(e.s)));
    return [...(same.length?[{b:'好幾處寫的一樣：',s:same.map(e=>`「${e.s}」有 ${e.L.length} 處，${say3(e.L.map(x=>S.nm.get(x.id)))}`).join('；')+'。'}]:[]),
      ...M.map(([x,L])=>({b:S.nm.get(x.id)+'：',s:L.map(t=>STAT.drop(t,s=>no.has(norm(bare(s))))).flatMap(t=>[...t.matchAll(/([^。！？!?；;\n]+)([。！？!?；;]*)/g)]).filter(m=>m[1].trim()).map(m=>flat(m[1])+(m[2]||'；')).join('').replace(/[；;，、]+$/,'')})).filter(q=>q.s).map(q=>({...q,s:/[。！？!?]$/.test(q.s)?q.s:q.s+'。'}))]}
  /* 備註照講到什麼分（STAT.topics）。nt＝報告放哪些備註 */
  const topics=(S,nt)=>STAT.topics(S.X,p=>nt!=='sv'||p==='sv.note',(x,p,i)=>(S.dup.get(x.id)||[]).some(d=>d.p===p&&d.i===i));
  /* 備註講到什麼，各幾處：先有個概念，再一處一處唸（readMemo）。只有一處就不用統計 */
  function memoSum(S,nt){const n=S.memo.filter(x=>memos(x,nt).length).length,T=topics(S,nt);return n<2?'':`一共 ${n} 處有寫，講到${T.slice(0,6).map(t=>gap(t.t==='其他'?'其他事情的':t.t,`${t.n} 處`)).join('、')}${T.length>6?'，其他的寫在報告裡':''}。`}
  /* 這一種問題誰負責、哪一天：大家都一樣就一句話；不一樣的，處數加起來要等於這一種的總數。都沒填就不講 */
  function sayPlan(L,date){const J=jobs(L,date),by=f=>{const m=new Map();for(const j of J)m.set(j[f],(m.get(j[f])||0)+1);const no=m.get('')||0;m.delete('');return [[...m].sort((a,b)=>b[1]-a[1]),no]},[W,a]=by('who'),[D,b]=by('due'),d=v=>gap('預計',day(v,date)),l=J.filter(j=>j.late).length;
    return [!W.length?'':W.length===1&&!a?`${gap(gap('由',W[0][0]),'負責')}。`:`${W.map(([w,n])=>`${gap(w,'負責')} ${n} 處`).join('、')}${a?`，${a} 處還沒決定誰負責`:''}。`,
      !D.length?'':D.length===1&&!b?`${d(D[0][0])}完成${l?'，已經逾期':''}。`:`${D.map(([v,n])=>`${d(v)}完成的 ${n} 處`).join('、')}${b?`，${b} 處還沒決定哪一天`:''}。${l?`已經逾期的有 ${l} 處。`:''}`].join('')}
  /* 一段一段的：[{b 開頭那句（畫面上粗體）, s 後面的}]，唸得順、也可以整份複製去改。o.brief＝只講重點（問題、要協助的、還沒會勘的），不講每一項的作法和備註；o.date＝今天；o.nt＝備註放哪些（跟報告一樣，不放的也不可以唸出來）。
   * k＝這一段在講什麼（g 是哪一種問題）：簡報照這個把講稿放到那一頁 */
  function talk(S,{brief,date,nt}={}){const PL=plan(S,date),o=[{k:'top',b:'這次'+lead(S),s:''}],W=wires(S.open),Q=asks(S),hi=S.groups.filter(g=>g.hi),hot=new Set(),said=new Set();
    if(hi.length)o[0].s=`其中最急的是${hi.map(g=>`「${g.t}」`).join('、')}。`;
    S.groups.forEach((g,i)=>{const A=uniq(g.L.map(q=>q.at)),n=spots(g.L.filter(q=>q.st==='do')),c=scene(g.L.map(q=>hush(q,nt)),A.length===1?9:brief?0:4,hot,said);o.push({k:'g',g:g.key,b:`第${nth(i)}，${g.t}，${S.X.length>1&&A.length===S.X.length?`${A.length} 處都有`:A.length===1?gap('在',A[0]):`有 ${A.length} 處`}。`,
      s:[A.length>1&&A.length<S.X.length&&!c.all?`包括${say3(A)}。`:'',g.new?meters(W):'',c.s,g.do.map(w=>!w.s?`${gap(say3(w.L),'的')}作法還沒決定。`:`${w.L.length?say3(w.L)+'：':''}${gap('建議',dot(w.s))}`).join(''),sayPlan(g.L,date),n?`已經在處理的有 ${n} 處。`:''].filter(Boolean).join('')})});
    /* 層板另外講一次：各座機櫃的處數加起來要等於總數 */const K=shelf(S);if(K&&K.n){const [r]=K.rows,at=r=>say3(r.L.map(p=>p.at));o.push({k:'shelf',b:`機櫃層板另外統計，要新增 ${K.n} 處${K.pcs?`，寫明的有 ${K.pcs} 片`:''}。`,s:K.n===1?`${r.L[0].at}，${r.k?r.t:NOWHERE}。`:K.rows.map(r=>`${gap(r.k?r.t:'沒寫是哪一座的',`${r.L.length} 處`)}：${at(r)}`).join('；')+'。'})}
    if(Q.length)o.push({k:'ask',b:`需要上級協助的有 ${Q.length} 項。`,s:Q.map((a,i)=>`${nth(i)}、${a.g.t}（${a.c} 處）：${{fund:`需要經費，${a.no===a.c?'金額還沒估':`概估 ${fund(a)}`}`,work:'請協助派工或找廠商',coord:'請協助跨單位協調',yes:'請核准或決定作法'}[a.k]}。`).join('')});
    if(PL)o.push({k:'plan',b:PL.who.length?`已經決定誰負責的有 ${S.n-PL.none.length} 件。`:'誰負責都還沒決定。',s:[PL.who.length>1&&`${PL.who.map(q=>gap(q.w,`${q.L.length} 件`)).join('、')}。`,(a=>a.length&&`還有 ${a.join('、')}。`)([PL.who.length&&PL.none.length&&`${PL.none.length} 件沒決定誰負責`,PL.nodue.length&&`${PL.nodue.length} 件沒決定哪一天完成`].filter(Boolean)),PL.late.length&&`已經逾期的有 ${PL.late.length} 件：${say3(PL.late.map(j=>`${gap(j.at,'的')}「${j.t}」`),'件')}。`].filter(Boolean).join('')});
    if(S.ok.length)o.push({k:'ok',b:`已經解決的有 ${many(S.ok)} 件。`,s:`${say3(S.ok.map(q=>`${gap(q.at,'的')}「${q.t}」`),'件')}。`});
    if(!brief){const on=k=>p=>({k,...p}),M=readMemo(S,said,nt),a=memoSum(S,nt),cut=S.memo.some(x=>memos(x,nt).some(([p,,t])=>fresh(S,x,p,t,said)!==t));o.push(...tour(S,hot).map(on('tour')));if(M.length||a)o.push(...[{b:'再來是各地點的備註。',s:a&&a+(!M.length?'內容前面都講過了。':cut?'前面講過的就不再講。':'')},...M].map(on('memo')))}
    if(S.todo.length)o.push({k:'todo',b:`還有 ${S.todo.length} 處沒會勘。`,s:`${say3(S.todo.map(x=>S.nm.get(x.id)))}。`});return o}
  const talkText=(S,o)=>talk(S,o).map(p=>p.b+p.s).join('\n\n');
  return {CAT,BY,LV,ST,ASK,LEN,WHO,late,day,days,jobs,plan,track,money,nameIn,isCode,tkey,root,nameOf,unite,split,under,many,told,noted,about,dups,undup,topics,shelf,spotOf,auto,clean,list,edit,make,merge,typed,count,same,looked,sum,wires,wireText,asks,fund,tips,ways,hush,scenes,yuan,roc,when,pics,album,lead,any,memos,privs,report,talk,talkText}})();
/*@@PURE-END*/
/* ================= 畫面 =================
 * m＝記下來的（設備 id → Map(代號 → 那一筆)）；改了用 later 排進去，和設備一起存（同一個交易）；
 * seg／kind／unit＝彙整頁停在哪一頁、只看哪些；brief＝講稿只講重點；box、memo＝會勘頁那兩塊現在的內容 */
const PB={m:new Map(),err:false,seg:'s',kind:'',unit:'',brief:'',box:'',memo:''};
const PBERR='讀不到之前記下來的問題，請關閉 App 再重新打開。';
const pbKey=(sid,id)=>RADIO.K.iss+sid+':'+id,pbCut=k=>{const s=String(k).slice(RADIO.K.iss.length),i=s.indexOf(':');return [s.slice(0,i),s.slice(i+1)]};
const pbGet=(sid,id)=>PB.m.has(sid)?PB.m.get(sid).get(id):undefined,pbRecs=x=>PB.m.has(x.id)?[...PB.m.get(x.id).values()]:[],pbList=x=>ISS.list(x,pbRecs(x),radio.cfg.pg);
function pbHold(r){if(!PB.m.has(r.sid))PB.m.set(r.sid,new Map());PB.m.get(r.sid).set(r.id,r)}
function pbPut(r){pbHold(r);later(pbKey(r.sid,r.id))}
/* 讀不到之前記的，就不可以改：一存就會把它們蓋掉 */
const pbOk=()=>!PB.err||(toast(PBERR),false);
/* 所有看得到的設備（藏起來的種類不算）。照單位排，報告才是一個單位一個單位講；首頁選「由北到南」的，這裡也由北到南 */
const pbOrd=k=>lsNs(k)?stList(k):RADIO.group(stOf(k)).flatMap(g=>g.list),pbSum=X=>ISS.sum(X,pbList,X.length>1&&X.every(x=>lsNs(x.kind))),pbAll=()=>kindsOn().flatMap(pbOrd),pbNm=x=>RADIO.names(pbAll()).get(x.id)||RADIO.nameOf(x),pbOpenL=x=>pbList(x).filter(q=>!q.off&&q.st!=='ok'),pbOpenN=x=>ISS.many(pbOpenL(x)),pbLateN=L=>{const d=today();return ISS.many(L.filter(q=>ISS.late(q,d)))};
Object.assign(RX,{
  async load(){const L=await store.list(RADIO.K.iss);if(!L){PB.err=true;return}for(const [k,v] of L){const r=ISS.clean(v,...pbCut(k));if(r)pbHold(r)}},
  val:k=>pbGet(...pbCut(k))||null,
  pack(st){if(PB.err)throw new Error(PBERR);return {issues:st.flatMap(pbRecs)}},
  unpack(o,list){const ids=new Set(list.map(x=>x.id)),inc=(Array.isArray(o.issues)?o.issues:[]).slice(0,20000).map(q=>q&&ISS.clean(q,String(q.sid),String(q.id))).filter(Boolean);if(PB.err&&inc.length)throw new Error(PBERR);
    const L=ISS.merge(pbGet,inc,id=>ids.has(id));return {puts:L.map(r=>[pbKey(r.sid,r.id),r]),done(){for(const r of L)pbHold(r);return L.length?`、問題紀錄 ${L.length} 筆`:''}}},
  drop(id){PB.m.delete(id)},
  home(){const X=pbAll(),L=X.flatMap(pbOpenL),n=ISS.many(L),l=pbLateN(L);return X.length?[`<button class="b" data-act="pbGo">🗂 會勘彙整${n?`（${n}）`:''}${l?`<small class="pblate">逾期 ${l} 件</small>`:''}</button>`]:[]},
  brief(x){const L=pbOpenL(x),n=ISS.many(L),l=pbLateN(L);return n?`・問題 ${n}${l?`（逾期 ${l}）`:''}`:''},
  survey:x=>`<div class="panel" id="pbsv">${PB.box=pbBox(x)}</div>`,
  /* 內容一樣就不要換掉：剛打完字接著點這裡的按鈕，換掉的話那一下會落空 */
  redo(x){const el=$('#pbsv'),h=el&&pbBox(x);if(el&&h!==PB.box)el.innerHTML=PB.box=h;const d=$('#psmemo'),t=d&&psMemo(x);if(d&&t!==PB.memo){d.innerHTML=PB.memo=t;d.hidden=!t}},
  memo(x){PB.memo=psMemo(x);return `<div class="full psmemo" id="psmemo"${PB.memo?'':' hidden'}>${PB.memo}</div>`},
  /* 每一臺自己的報告：清單上已經有的那幾句不再印一次。報告裡沒有「問題」那一段，只跟清單比 */
  slim(x){const D=ISS.dups(x,[]);return D.length?ISS.undup(x,D,x.updated):x}});
const pbTag=q=>[ISS.late(q,today())&&'<span class="st hi">逾期</span>',q.lv==='hi'&&'<span class="st hi">急</span>',q.st&&`<span class="st">${ISS.nameIn(ISS.ST,q.st)}</span>`,q.gone&&q.st!=='ok'&&'<span class="st hi">會勘已改</span>'].filter(Boolean).join('');
/* 一列問題。在那個單位自己的頁面（pbRow）：點了就改。在彙整頁（pbAtRow）：點了到那個單位（從備註看出來的，到寫備註的那一格），右邊的 ✏️ 才是改這個問題。t＝寫哪一個名稱 */
const pbWhen=q=>[q.who&&`${q.who} 負責`,q.due&&`預計 ${ISS.day(q.due,today())}完成`].filter(Boolean).join('，');
const pbTxt=(q,t)=>{const s=ISS.told(q),w=pbWhen(q);return `<span>${pbTag(q)}${esc(t)}${s.trim()&&STAT.norm(s)!==STAT.norm(t)?`<small>${esc(s)}</small>`:''}${w?`<small>${esc(w)}</small>`:''}</span><i aria-hidden="true">›</i>`},pbIds=q=>`data-s="${q.sid}" data-id="${esc(q.id)}"`,pbTo=q=>`data-act="pbAt" data-s="${q.sid}" data-k="${esc(ISS.noted(q)?q.p:q.k)}"`;
const pbRow=q=>`<button class="pbr" data-act="pbEdit" ${pbIds(q)}>${pbTxt(q,q.t)}</button>`;
const pbAtRow=(q,t=q.t)=>`<div class="pbw"><button class="pbr" ${pbTo(q)}>${pbTxt(q,t)}</button><button class="pbx" data-act="pbEdit" ${pbIds(q)} aria-label="修改：${esc(t)}">✏️</button></div>`;
const pbPlus=x=>`<button class="chip" data-act="pbAdd" data-s="${x.id}">＋ 記一個問題</button>`;
/* 會勘頁：這一臺的問題 */
function pbBox(x){const L=pbList(x).filter(q=>!q.off),n=pbOpenN(x);
  return `<div class="pbh"><b>這裡的問題${n?`（${n}）`:''}</b>${pbPlus(x)}</div>${L.map(q=>pbRow(q)).join('')||'<p class="note pbn">現在沒有。會勘清單或備註寫到「重拉」「延長線」「損壞」這類的，會自動列在這裡。</p>'}
    <button class="pbr" data-act="pbGo"><span>🗂 看全部地點的會勘彙整</span><i aria-hidden="true">›</i></button>`}

/* ---------- 彙整頁 ---------- */
/* 現在要彙整哪些。K＝有設備的種類、U＝這些設備的單位；name＝只看一部分時，報告要寫清楚是哪些 */
function pbScope(){const K=kindsOn().filter(k=>stOf(k).length);if(!K.includes(PB.kind))PB.kind='';
  const KS=PB.kind?[PB.kind]:K,G=KS.flatMap(k=>RADIO.group(stOf(k))),U=[...new Set(G.map(g=>g.label))],at=new Map(G.flatMap(g=>g.list.map(x=>[x.id,g.label])));if(!U.includes(PB.unit))PB.unit='';
  return {K,U,at,S:pbSum(KS.flatMap(pbOrd).filter(x=>!PB.unit||at.get(x.id)===PB.unit)),name:[PB.kind&&RADIO.KIND[PB.kind].n,PB.unit].filter(Boolean).join('、')}}
const pbMore=(k,t,h)=>h?`<details class="panel" data-sec="pb${k}"${isOpen('pb'+k,false)?' open':''}><summary>${t}</summary><div>${h}</div></details>`:'';
/* ---------- 負責、預計完成 ----------
 * 一律用選單：日期欄位在 iPhone 上一點開就自動填今天，整組會默默變成今天到期。要選別的日子才打開日期，按了確定才算 */
/* 用過的名稱，多的在前。直接看存檔的那一筆，不用把每一臺的問題重算一次 */
function pbWhos(){const on=new Set(kindsOn()),m=new Map();for(const x of radio.st)if(on.has(x.kind))for(const r of pbRecs(x))if(r.who)m.set(r.who,(m.get(r.who)||0)+1);return [...m].sort((a,b)=>b[1]-a[1]).map(q=>q[0])}
/* f＝who／due、v＝現在的（null＝各地點不一樣） */
function pbPlanOpt(f,v){const d=today(),U=f==='who'?pbWhos():[],
    O=f==='who'?[...(U.length?[{g:'用過的',o:U.map(w=>[w,w])}]:[]),{g:U.length?'常用的':'選一個',o:ISS.WHO.filter(w=>!U.includes(w)).map(w=>[w,w])}].filter(g=>g.o.length):[...(v?[[v,ISS.day(v,d)]]:[]),...ISS.days(d).filter(q=>q[0]!==v)];
  return kOpt([...(v===null?[['__','各地點不一樣']]:[]),['','還沒決定'],...O,['__own',f==='who'?'✏️ 自己打…':'📅 自己選日期…']],v===null?'__':v)}
/* attr＝這個選單的欄位屬性、ok＝已經解決（不算逾期）。逾期寫在欄位名稱：選單只有半個畫面寬，寫在日期後面 iPhone 會切掉 */
const pbPlanSel=(f,v,attr,ok)=>`<label class="fld">${f==='who'?'<span>負責</span>':!ok&&v&&v<today()?'<span class="late">預計完成（逾期）</span>':'<span>預計完成</span>'}<select ${attr}="${f}">${pbPlanOpt(f,v)}</select></label>`;
/* 選了「自己打」「自己選日期」就問；取消是 null */
const pbAskPlan=(f,v,old)=>v!=='__own'?Promise.resolve(v):f==='who'?kAsk('誰負責？',old||'',{max:ISS.LEN.who,note:'單位或姓名都可以，例：通信班。'}):kAsk('預計哪一天完成？',old||'',{type:'date'});
/* 一組問題一起填。本來就不一樣的先問：別處已經填好的，不可以跟著默默換掉 */
async function pbPlanAll(L,f,v){if(!pbOk())return;const cur=ISS.same(L,f);v=await pbAskPlan(f,v,cur);if(v===null)return;let on=L;
  if(cur===null){const t=f==='who'?v:ISS.day(v,today()),had=L.filter(q=>q[f]&&q[f]!==v),no=L.filter(q=>!q[f]),n=ISS.many,say=[...new Set(had.map(q=>f==='who'?q.who:ISS.day(q.due,today())))].join('、');
    if(had.length){const r=await choose(v?`改成「${t}」`:'改成「還沒決定」',`有 ${n(had)} 處已經填了${v?'別的':''}：${say}。`,[...(v&&no.length?[['no',`只填還沒決定的 ${n(no)} 處`,'primary']]:[]),['all',v?`${n(L)} 處全部改`:'全部清掉','']]);if(!r)return;if(r==='no')on=no}}
  for(const q of on)if(q[f]!==v)pbPut(ISS.edit(q.x,q,{[f]:v},rNow()))}
/* 一種問題一張卡：哪些地點（點了到那個單位）、怎麼做；急不急、要上級協助什麼、誰負責、哪天完成，在這裡一次選好全部地點。地點很多時先列 12 個 */
function pbGroup(S,g,no){const K=g.key==='host-shelf'&&ISS.shelf(S),rack=new Map(K?K.rows.filter(r=>r.k).flatMap(r=>r.L.map(p=>[p.x.id,r.t])):[]),C=g.L.map(q=>`<button class="chip${q.lv==='hi'||ISS.late(q,today())?' hi':''}" ${pbTo(q)}>${esc(q.at)}${/* 合在一起的兩個問題，同一處都有：要分得出來 */g.L.some(p=>p!==q&&p.sid===q.sid)?`（${esc(q.t0)}）`:''}${(a=>a.length?`（${a.map(esc).join('・')}）`:'')([rack.get(q.sid),ISS.late(q,today())&&'逾期',/* 各地點不一樣時，要看得出來誰負責哪一處 */g.who===null&&q.who,q.st==='do'&&'處理中'].filter(Boolean))} ›</button>`),n=C.length>14?12:C.length,sel=(f,L,lab)=>`<label class="fld"><span>${lab}</span><select data-pbg="${f}">${kOpt([...(g[f]===null?[['__','各地點不一樣']]:[]),...L],g[f]===null?'__':g[f])}</select></label>`;
  return `<div class="panel pad stack pbg" data-pbk="${esc(g.key)}"><div class="pbh"><span class="idx">${no}</span><b>${esc(g.t)}</b><span>${g.n} 處</span><button class="chip" data-act="pbFix">✏️ 修改</button></div>
    ${g.new?ISS.wires(S.open).map(e=>`<p>${esc(ISS.wireText(e))}</p>`).join(''):''}${g.do.map(w=>`<p><small>${w.L.length?esc(w.L.join('、')):'建議'}</small>${esc(w.s||'作法還沒決定')}</p>`).join('')}
    <div class="two">${sel('lv',ISS.LV,'急迫程度')}${sel('ask',ISS.ASK,'要上級協助什麼')}${pbPlanSel('who',g.who,'data-pbg')}${pbPlanSel('due',g.due,'data-pbg')}</div>
    <div class="chips">${C.slice(0,n).join('')}</div>${C.length>n?`<details data-sec="pbg${esc(g.key)}"${isOpen('pbg'+g.key,false)?' open':''}><summary class="note">另外 ${C.length-n} 處</summary><div class="chips">${C.slice(n).join('')}</div></details>`:''}</div>`}
const pbGroups=S=>S.groups.length?`${S.groups.length>1?'<button class="b" data-act="pbMrg" style="margin-bottom:10px">🧩 合併差不多的問題</button>':''}${S.groups.map((g,i)=>pbGroup(S,g,i+1)).join('')}`:'<p class="empty">沒有待處理的問題。<br>會勘清單或備註寫到「重拉」「延長線」「損壞」這類的，會自動列在這裡。</p>';
/* 一臺的備註，整段都看得到，點了到那個單位寫備註的那一格 */
const pbNote=x=>STAT.notes(x).map(([p,l,t])=>`<button class="pbr" data-act="pbAt" data-s="${x.id}" data-k="${p}"><span>${l}<small class="psn">${esc(t)}</small></span><i aria-hidden="true">›</i></button>`).join('');
/* 一個地點一張卡：問題、會勘清單寫了什麼、備註。沒有問題的也列，看得出來哪裡都看過了 */
function pbPlaces(S,V){let h='';return S.X.map(x=>{const L=S.open.filter(q=>q.x===x),B=STAT.brief(x),/* 由北到南時，同一個單位的不一定排在一起：單位寫在卡片上，不當標題 */u=V.U.length>1&&!PB.unit?V.at.get(x.id):'',ns=lsNs(x.kind),t=[V.K.length>1&&!PB.kind&&RADIO.KIND[x.kind].n,!ns&&u].filter(Boolean).join('　'),hd=t!==h?`<h2>${esc(t)}</h2>`:'';h=t;
    return `${hd}<div class="panel pbp"><button class="pbh pbu" data-act="pbSv" data-s="${x.id}"><b>${esc(S.nm.get(x.id))}${ns&&u?`<small>${esc(u)}</small>`:''}</b><span>${L.length?`${ISS.many(L)} 件`:S.todo.includes(x)?'還沒會勘':'沒有問題'}　<i aria-hidden="true">›</i></span></button>${L.map(q=>pbAtRow(q)).join('')}
      ${B.length?`<div class="psc">${B.map(([s,t])=>`<p><b>${esc(s)}</b>${esc(t)}</p>`).join('')}</div>`:''}${pbNote(x)}<div class="pbf">${pbPlus(x)}</div></div>`}).join('')}
const pbDock=()=>`<div class="dock"><div>${tdLast()?`<div class="dock-s"><span>剛剛：${esc(tdLast().msg)}</span>${tdUn()}</div>`:''}<div class="two">${PB.seg==='t'?'<button class="b" data-act="pbCopy">複製講稿</button>':'<button class="b" data-act="pbAdd" data-s="">＋ 記一個問題</button>'}<button class="b primary" data-act="pbOut">📄 匯出報告</button></div></div></div>`;
/* 最上面那一段：幾個地點、幾件；填過負責、日期的，再講逾期幾件、還有幾件沒決定 */
const pbLead=S=>{const P=ISS.plan(S,today());return [ISS.lead(S),P&&P.late.length&&`逾期的有 ${P.late.length} 件。`,P&&P.none.length&&`還有 ${P.none.length} 件沒決定誰負責。`,S.memo.length&&`有寫備註的 ${S.memo.length} 處。`].filter(Boolean).join('')};
const PBT=[['s','統計'],['q','問題'],['p','地點'],['n','備註'],['t','講稿']];
/* 看著講稿唸的時候螢幕不要暗掉 */
PG.pb={n:'會勘彙整',dock:pbDock,wake:()=>PB.seg==='t',st(v){if(!v)return {seg:PB.seg,kind:PB.kind,unit:PB.unit,brief:PB.brief};if(PBT.some(q=>q[0]===v.seg))PB.seg=v.seg;for(const k of ['kind','unit','brief'])if(typeof v[k]==='string')PB[k]=v[k]},show(){const V=pbScope(),{S,K,U}=V;if(!K.length)return go('list');wakeView();
  const pick=(k,lab,all,L)=>L.length>1?`<select data-pbs="${k}" aria-label="${lab}">${kOpt([['',all],...L],PB[k])}</select>`:'',sc=[pick('kind','只看哪一種設備','全部種類',K.map(k=>[k,RADIO.KIND[k].n])),pick('unit','只看哪個單位','全部單位',U.map(u=>[u,u]))].filter(Boolean);
  const lead=`<p class="note" id="pbsum">${esc(pbLead(S))}</p>`,page={s:()=>lead+psStat(V),q:()=>`${lead}${pbGroups(S)}
    ${pbMore('ok',`已解決（${ISS.many(S.ok)}）`,S.ok.map(q=>pbAtRow(q,`${q.at}　${q.t}`)).join(''))}${pbMore('off',`不列入的（${ISS.many(S.off)}）`,S.off.map(q=>pbAtRow(q,`${q.at}　${q.t}`)).join(''))}`,p:()=>lead+pbPlaces(S,V),n:()=>psNotes(S),t:()=>psTalk(S)};
  app.innerHTML=bar(`${backBtn()}<div class="title">會勘彙整</div><button class="barbtn" data-act="fdOpen">🔎 找字</button>`)
  +`<main>${PB.err?`<p class="warn">⚠ ${PBERR}</p>`:''}${sc.length?`<div class="${sc.length>1?'two':'stack'}" style="margin-bottom:10px">${sc.join('')}</div>`:''}
    <div class="tabs many" role="tablist">${PBT.map(([v,t])=>`<button role="tab" aria-selected="${PB.seg===v}" class="${PB.seg===v?'on':''}" data-act="pbSeg" data-v="${v}">${t}</button>`).join('')}</div>
    ${page[PB.seg]()}
  </main>${pbDock()}`}};
/* 整組一起改之後只換這一張卡（和最上面那一段）：急的會排到最前面，馬上重排的話，正在看的這張會跑掉 */
function pbReCard(el){const {S}=pbScope(),g=S.groups.find(g=>g.key===el.dataset.pbk),s=$('#pbsum');if(g)el.outerHTML=pbGroup(S,g,el.querySelector('.idx').textContent);if(s)s.textContent=pbLead(S)}

/* ---------- 改一個問題 ---------- */
const pbNow=()=>{const x=view.name==='pbe'&&radio.st.find(q=>q.id===view.pid),q=x&&pbList(x).find(q=>q.id===view.iid);return q?{x,q}:null};
/* 別的地點同樣的問題（待處理的）。從彙整頁點進來的，只算那時候看得到的地點 */
const pbSame=(x,q)=>((NAV[NAV.length-1]||{name:'station'}).name!=='station'?pbScope().S.X:pbAll()).filter(y=>y!==x).flatMap(y=>pbList(y).filter(r=>r.key===q.key&&!r.off&&r.st!=='ok').map(r=>({x:y,q:r})));
function pbSet(ch){const c=pbNow();if(c)pbPut(ISS.edit(c.x,c.q,ch,rNow()))}
/* 從哪一種備註看出來的 */
const pbFrom=(x,q)=>(STAT.notes(x).find(n=>n[0]===q.p)||['','備註'])[1];
/* 到那個單位的頁面。從那一頁點進來的不用放：按返回就是 */
const pbUnit=(x,q)=>{const p=NAV[NAV.length-1]||{};return p.name==='station'&&p.pid===x.id?'':`<button class="svunit" ${pbTo(q)}><span>到這個單位的頁面<small>${esc(RADIO.unitLabel(x.unit)||x.code)}</small></span>›</button>`};
PG.pbe={n:'問題',dock:camDock,show(){const c=pbNow();if(!c)return back();const {x,q}=c,sp=svProjOf(x),all=sp?phOrder(sp):[],on=ISS.pics(q,all),same=q.off?[]:pbSame(x,q),st=RADIO.stepBy[q.k];
  const sel=(f,L,lab,full)=>`<label class="fld${full?' full':''}"><span>${lab}</span><select data-pbf="${f}">${kOpt(L,q[f])}</select></label>`,txt=(f,lab,ph)=>`<label class="fld full"><span>${lab}</span><textarea data-pbf="${f}" maxlength="${ISS.LEN[f]}" placeholder="${ph}">${esc(q[f])}</textarea></label>`;
  const th=o=>{const y=on.includes(o.id);return `<button class="ph${y?' sel':''}" data-act="pbPh" data-id="${o.id}" aria-pressed="${y}" aria-label="照片 ${o.n}"><img data-pid="${o.id}" alt=""><i class="phn">${o.n}</i></button>`},A=all.filter(o=>q.k&&o.k===q.k||on.includes(o.id)),R=all.filter(o=>!A.includes(o));
  app.innerHTML=bar(`${backBtn()}<div class="title">${esc(pbNm(x))}</div>`)
  +`<main>${q.off?'<div class="panel pad stack" style="margin-bottom:10px"><b>這個問題沒有列入彙整</b><button class="b primary" data-act="pbOff" data-v="0">放回彙整</button></div>':''}${q.gone?'<p class="warn">會勘清單或備註改過了，現在看不出這個問題。還要報告就留著，不用就按最下面的「刪除」。</p>':''}
    ${pbUnit(x,q)}<div class="panel form"><div class="full pbq"><small>${[x.code,st&&st.s,q.auto?ISS.noted(q)?`從${pbFrom(x,q)}看出來的`:'從會勘清單帶進來的':q.man?'自己加的':''].filter(Boolean).map(esc).join('・')}</small>${ISS.isCode(q.id)?`<b>${esc(q.t)}</b>`:`<input data-pbf="t" value="${esc(q.t0)}" maxlength="${ISS.LEN.t}" aria-label="問題" autocomplete="off">`}${q.t===q.t0?'':`<small>${ISS.isCode(q.id)?`原本的名稱：${esc(q.t0)}`:`彙整時算在「${esc(q.t)}」`}</small>`}</div>
      ${txt('d','現場狀況','例：箱蓋鏽穿，打不開')}${txt('do','建議作法','例：更換接地箱')}
      ${sel('lv',ISS.LV,'急迫程度')}${sel('st',ISS.ST,'處理進度')}${pbPlanSel('who',q.who,'data-pbf')}${pbPlanSel('due',q.due,'data-pbf',q.st==='ok')}${sel('ask',ISS.ASK,'要上級協助什麼',1)}
      ${q.ask==='fund'?`<label class="fld full"><span>這一處概估多少錢（還沒估就空著）</span><div class="suf"><input data-pbf="cost" inputmode="decimal" value="${q.cost??''}" autocomplete="off"><i>元</i></div></label>`:''}</div>
    ${same.length?`<button class="b" data-act="pbSame" style="margin-top:10px">套用到另外 ${same.length} 處（同樣的問題）</button>`:''}
    <h2>放進報告的照片</h2><div class="photos tick">${A.map(th).join('')}${addPh(q.k,`data-stph="${q.k}"`,'加照片')}</div>
    <p class="note">打勾的會放進報告。${q.ph||!q.k?'':'還沒挑的話，會自動放這一項的第一張。'}</p>
    ${R.length?pbMore('ph',`這裡的其他照片（${R.length}）`,`<div class="pad photos tick">${R.map(th).join('')}</div>`):''}
    ${q.off?'':q.auto?'<button class="b" data-act="pbOff" data-v="1" style="margin-top:14px">不列入彙整</button><p class="note">會勘清單和備註不會變，之後也可以放回來。</p>':'<button class="b danger" data-act="pbDel" style="margin-top:14px">刪除這個問題</button>'}
  </main>${camDock()}`;loadIds(all.map(o=>o.id))},
  /* 拍照、選相簿：項目就是這個問題的那一項，不用選 */
  cam(){const c=pbNow(),old=pbOld(c);return {name:`${pbNm(c.x)}：${c.q.t}`,p:()=>svFor(c.x),done:a=>pbAttach(c,old,a)}}};
/* 加照片之前，報告會放哪幾張 */
const pbOld=c=>{const sp=svProjOf(c.x);return sp?ISS.pics(c.q,phOrder(sp)):[]};
/* 新加的照片（已經存在這個地點）也放進這個問題的報告 */
function pbAttach(c,old,a){const q=a.length&&pbList(c.x).find(q=>q.id===c.q.id);if(!q)return;pbPut(ISS.edit(c.x,q,{ph:[...old,...a]},rNow()));if(view.name==='pbe'&&view.iid===q.id)soRender()}

/* ---------- 記一個問題 ----------
 * x0＝從哪一臺點的；沒有就先選地點。同一種設備的別的地點也有的話可以一起加 */
/* 已經有的（合併在一起的也算）不重複加；不列入、已解決的就放回待處理。回傳那個問題的代號 */
function pbNew(y,id,o={}){const k=ISS.root(id||ISS.tkey(o.t),radio.cfg.pg),q=pbList(y).find(q=>q.key===k);if(q){if(q.off||q.st==='ok')pbPut(ISS.edit(y,q,{off:0,st:''},rNow()));return q.id}
  const r=ISS.make(y,id||uid(),rNow(),o);pbPut(r);return r.id}
function pbAdd(x0){if(!pbOk())return;let x=x0||null,v='',own=[];const more=new Set(),nm=RADIO.names(pbAll());
  const m=modal(`<p><b>記一個問題</b></p><div class="stack">${x0?`<p class="note" style="margin:0">地點：${esc(pbNm(x0))}</p>`:`<select data-pa="s" aria-label="哪一個地點">${kOpt([['','哪一個地點…'],...kindsOn().map(k=>({g:RADIO.KIND[k].n,o:pbOrd(k).map(y=>[y.id,nm.get(y.id)])})).filter(g=>g.o.length)],'')}</select>`}
      <select data-pa="q" aria-label="什麼問題"></select><input data-pa="t" maxlength="${ISS.LEN.t}" placeholder="例：值班臺太小，放不下面板" aria-label="問題" autocomplete="off" hidden><div data-pa="more"></div></div>
    <div class="sheet-row" style="margin-top:14px"><button class="b" data-r="0">取消</button><button class="b primary" data-r="1">加入</button></div>`,(e,mm)=>{
      const c=e.target.closest('[data-y]');if(c){const on=!more.delete(c.dataset.y);if(on)more.add(c.dataset.y);c.classList.toggle('on',on);c.setAttribute('aria-pressed',on);return}
      const b=e.target.closest('[data-r]');if(!b)return;if(b.dataset.r==='0')return mm.remove();
      const t=own[+v.slice(2)],o=v==='__own'?{t:$t.value.trim()}:v.startsWith('t:')?t:null;if(!x)return toast('先選是哪一個地點');if(!v)return toast('先選是什麼問題');if(o&&!o.t){$t.focus();return toast('請寫是什麼問題')}
      const L=[x,...pbOrd(x.kind).filter(y=>more.has(y.id))],ids=L.map(y=>pbNew(y,o?'':v,o||{}));mm.remove();if(L.length===1)return go('pbe',x.id,ids[0]);soRender();toast(`已加到 ${L.length} 個地點`)});
  m.classList.add('top');const [$q,$t,$m]=['q','t','more'].map(k=>m.querySelector(`[data-pa="${k}"]`));
  /* 別的地點也有：同一種設備才列；已經有這個問題的不列 */
  const others=()=>{more.clear();const id=v&&!/^(__own|t:)/.test(v)?v:'',Y=x&&v?pbOrd(x.kind).filter(y=>y!==x&&!(id&&pbList(y).some(q=>q.id===id&&!q.off))):[];
    $m.innerHTML=Y.length?`<details><summary class="note" style="cursor:pointer;margin:0">別的地點也有？一起加</summary><div class="chips">${Y.map(y=>`<button class="chip" data-y="${y.id}" aria-pressed="false">${esc(nm.get(y.id))}</button>`).join('')}</div></details>`:''};
  const fill=()=>{v='';$t.hidden=true;$q.disabled=!x;const have=new Set(x?pbList(x).filter(q=>!q.off&&q.st!=='ok').map(q=>q.id):[]),/* 改過名稱的寫新的名稱 */S=x?RADIO.stepsOf(x):[],C=x?ISS.CAT.filter(c=>x.kind in c.k):[],op=c=>[c.id,(ISS.root(c.id,radio.cfg.pg)===c.id?ISS.nameOf(c.id,radio.cfg.pg):c.t)+(have.has(c.id)?'（已經有了）':'')];own=x?ISS.typed(pbAll().flatMap(pbList)):[];
    $q.innerHTML=kOpt([['','什麼問題…'],...S.map(s=>({g:s.n,o:C.filter(c=>c.k[x.kind]===s.k).map(op)})),{g:'其他',o:C.filter(c=>!S.some(s=>s.k===c.k[x.kind])).map(op)},...(own.length?[{g:'自己打過的',o:own.map((o,i)=>['t:'+i,o.t])}]:[]),['__own','✏️ 自己打…']].filter(g=>!g.g||g.o.length),'');others()};
  m.addEventListener('change',e=>{const k=e.target.dataset.pa;if(k==='s'){x=radio.st.find(y=>y.id===e.target.value)||null;fill()}else if(k==='q'){v=e.target.value;$t.hidden=v!=='__own';if(!$t.hidden)$t.focus();others()}});fill()}

/* ---------- 匯出 ---------- */
/* 報告要放的照片。S＝ISS.sum 的結果 */
function pbAlbum(S){const P=new Map(S.X.map(x=>{const sp=svProjOf(x);return [x.id,sp?phOrder(sp):[]]}));return ISS.album(S,x=>P.get(x.id))}
/* 彙整報告做成檔案。name＝只有哪一部分、k＝docx／pdf、al＝照片（null＝不放）、nt＝備註放哪些 */
async function pbFile(S,name,k,al,nt,ap){const date=today();return {name:`無線電會勘彙整_${date}.${k}`,...await (k==='pptx'?shFile(SHOW.deck(S,{date,scope:name,album:al,nt,ap}),date):(k==='pdf'?repPDF:repDocx)('無線電會勘彙整報告',ISS.report(S,{date,scope:name,album:al,nt}),{},al?al.L:[],`無線電會勘彙整　${ISS.roc(date)}`))}}
/* 備註要不要放進報告。備註裡常有鑰匙放哪裡、誰的電話：先說是哪幾處，由使用者決定 */
const pbNt=S=>S.memo.length?[['nt',`備註（${S.memo.length} 處有寫）`,[['all','全部放進去，重複的只寫一次'],['full','全部放進去，整段照抄'],['sv','只放會勘備註，不放設備備註'],['0','不放備註']]]]:[];
function pbPriv(S,nt){const L=ISS.privs(S,nt);return L.length?`備註寫到${[...new Set(L.flatMap(q=>q.w))].map(w=>`「${w}」`).join('')}的有 ${L.length} 處（${L.slice(0,5).map(q=>S.nm.get(q.x.id)).join('、')}${L.length>5?'…':''}），要給外單位的話先看過。`:''}
async function pbOut(){const {S,name}=pbScope(),A=pbAlbum(S),n=A.L.length,no=S.groups.filter(g=>g.L.some(q=>!q.ask)).length,P=ISS.plan(S,today()),wait=P?[P.none.length&&`${P.none.length} 件沒決定誰負責`,P.nodue.length&&`${P.nodue.length} 件沒決定哪天完成`].filter(Boolean):[];
  if(!ISS.any(S))return toast('還沒有內容可以放進報告。先到各地點填會勘清單或備註');
  const o=await outForm('匯出會勘彙整報告',[['pf','檔案',[...OUTF,['pptx','PowerPoint 簡報（開會播放）']]],['ap','簡報的內容',[['1','重點，後面附全部的明細和照片'],['0','只要重點']]],...(n?[['ph','照片',outP(n)]]:[]),...pbNt(S)],
    (o,hide)=>[hide('ap',o.pf!=='pptx'),name&&`只有：${name}。`,o.pf==='pptx'&&'講稿寫在每一頁的備忘稿裡。','檔案在 9 MB 以內。',pbPriv(S,o.nt),no&&`還有 ${no} 種問題沒選「要上級協助什麼」，可以先匯出，只是不會列在「需要上級協助的事項」。`,wait.length&&`還有 ${wait.join('、')}，報告上會寫「待確認」。`]);if(!o||noPDF(o.pf))return;busy(true,'正在產生報告…');
  try{await repSave(await pbFile(S,name,o.pf,o.ph==='1'?A:null,o.nt,o.ap==='1'))}
  catch(err){toast('匯出失敗：'+(err&&err.message||err))}
  finally{busy(false)}}

/* ---------- 按鈕、欄位 ---------- */
Object.assign(ACT,{
  pbGo(){go('pb')},pbSeg(b){PB.seg=b.dataset.v;render();scrollTo(0,0)},pbOut,pbCopy(){copyText(ISS.talkText(pbScope().S,{brief:PB.brief,date:today()}))},
  pbEdit(b){if(pbOk())go('pbe',b.dataset.s,b.dataset.id)},pbAdd(b){pbAdd(radio.st.find(x=>x.id===b.dataset.s))},
  /* 到那個單位的頁面，直接看到是從哪裡來的。k＝會勘清單的哪一項，或哪一種備註；都不是的，看那一頁的「這裡的問題」 */
  pbAt(b){const x=radio.st.find(q=>q.id===b.dataset.s),k=b.dataset.k;if(x)stTo(x,k==='note'?'info':'sv',k==='note'||k==='sv.note'?`[data-rs="${k}"]`:RADIO.stepsOf(x).some(s=>s.k===k)?`[data-svr="${k}"]`:'#pbsv')},
  pbSv(b){const x=radio.st.find(q=>q.id===b.dataset.s);if(x)stTo(x,'sv')},
  pbOff(b){const v=+b.dataset.v;pbSet({off:v});if(!v)return soRender();back();toast('不列入了。要放回來，到會勘彙整的「問題」，最下面有「不列入的」')},
  async pbDel(){const c=pbNow();if(!c||!await ask2(`刪除「${c.q.t}」？`,`這是「${pbNm(c.x)}」的問題。寫過的說明會一起刪除，照片會留著。`))return;const r=PB.m.get(c.x.id);if(r)r.delete(c.q.id);later(pbKey(c.x.id,c.q.id));back();toast('已刪除')},
  async pbSame(){const c=pbNow(),L=c?pbSame(c.x,c.q):[];const nm=RADIO.names(pbAll()),at=L.map(o=>nm.get(o.x.id));if(!L.length||!await ask(`${at.length>12?`${at.slice(0,10).join('、')}等 ${at.length} 處`:at.join('、')}，這 ${at.length} 處的建議作法、急迫程度、要上級協助什麼${c.q.ask==='fund'?'、概估金額':''}${c.q.who?'、負責':''}${c.q.due?'、預計完成':''}，都改成和這裡一樣？`,'套用'))return;
    /* 這裡還沒決定誰負責、哪一天的，不動別處填好的 */const {do:d,lv,ask:a,cost,who,due}=c.q;for(const o of L)pbPut(ISS.edit(o.x,o.q,{do:d,lv,ask:a,...(a==='fund'?{cost}:{}),...(who?{who}:{}),...(due?{due}:{})},rNow()));toast(`已套用到 ${L.length} 處`)},
  /* 打勾只換那一格的樣子；照片照編號排，不照打勾的順序 */
  pbPh(b){const c=pbNow(),sp=c&&svProjOf(c.x);if(!sp)return;const L=phOrder(sp),on=new Set(ISS.pics(c.q,L)),y=!on.delete(b.dataset.id);if(y)on.add(b.dataset.id);pbSet({ph:L.map(o=>o.id).filter(id=>on.has(id))});b.classList.toggle('sel',y);b.setAttribute('aria-pressed',y)}});
FLD.push((e,t)=>{const d=t.dataset,fin=e.type==='change';
  if(d.pbs!==undefined){if(fin){PB[d.pbs]=t.value;if(d.pbs==='kind')PB.unit='';render()}return true}
  if(d.pbg!==undefined){const el=t.closest('[data-pbk]'),v=t.value;if(!fin||v==='__')return true;
    if(d.pbg==='who'||d.pbg==='due'){const k=el.dataset.pbk,g=pbScope().S.groups.find(g=>g.key===k);if(g)pbPlanAll(g.L,d.pbg,v).then(()=>{const c=[...document.querySelectorAll('[data-pbk]')].find(c=>c.dataset.pbk===k);if(c)pbReCard(c);/* 剛打的名稱，別張卡片也要選得到 */for(const s of document.querySelectorAll('[data-pbg="who"]'))s.innerHTML=pbPlanOpt('who',s.value==='__'?null:s.value)});return true}
    if(pbOk())for(const q of (pbScope().S.groups.find(g=>g.key===el.dataset.pbk)||{L:[]}).L)if(q[d.pbg]!==v)pbPut(ISS.edit(q.x,q,{[d.pbg]:v},rNow()));pbReCard(el);return true}
  const f=d.pbf,c=f&&pbNow();if(!f)return false;if(!c)return true;
  /* 名稱、金額離開欄位才檢查；說明邊打邊存 */
  if(f==='t'){if(fin){if(t.value.trim())pbSet({t:t.value});else{t.value=c.q.t0;toast('問題的名稱不能空白')}}return true}
  if(f==='cost'){if(fin){const n=ISS.money(t.value);if(Number.isNaN(n)){t.value=c.q.cost??'';toast('金額請填數字，例：12000')}else{pbSet({cost:n});t.value=n??''}}return true}
  if(f==='who'||f==='due'){if(fin)pbAskPlan(f,t.value,c.q[f]).then(v=>{if(v!==null&&v!==c.q[f])pbSet({[f]:v});soRender()});return true}
  if(t.value!==c.q[f]){pbSet({[f]:t.value});/* 這兩個會改變畫面上有哪些欄位、是不是逾期 */if(f==='ask'||f==='st')soRender()}return true});
