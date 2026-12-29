/* 問題彙整：各地點的問題自動從會勘內容帶進來，集中在一頁看和改，再匯出成給上級看的報告、講稿。
 * 由 tools/build-radio.js 接進無線電大師（排在最後：要等每一種設備都登記好），丈量大師沒有這一段 */
/*@@PURE-START*/
/* ================= 問題彙整（純邏輯） =================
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
  const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\S\n]+/g,'').replace(/銹/g,'鏽').replace(/台/g,'臺');
  const SKIP=/已經?(?:完成|修|換|更換|更新|重拉|改善|改好|處理|拆|移除|新增|加裝|加長|裝好)|剛剛?才?(?:換|更換|更新|修|重拉|裝|做)|(?:換|修|重拉|處理)(?:過|好了|完了)|(?:不用|不必|不需要?|不須|免|無須|無需|毋須|不要|暫不)(?:再|另外?)?(?:新增|增設|加裝|新設|更換|換|重拉|重新|加長|拉|修|裝|申請)/;
  const cut=s=>norm(s).split(/[,、;。!?\n()]+/).filter(c=>c&&!SKIP.test(c));
  /* 有沒有講到壞掉：前面是「沒有、無、未、不」的不算（沒有鏽蝕、無損壞、不鏽鋼） */
  const BAD=/(沒有?|無|未|不)?(?:明顯|任何|再|有|生|發現|發生|出現|看到|會|什麼)*((?:損壞|損毀|毀損|破損|壞|破|裂|鏽蝕|鏽|腐蝕|鬆脫|鬆動|鬆掉|脫落|漏水|滲水|漏液|故障|老化|老舊|劣化|打不開|不良|異常|斷線|斷裂|斷掉|折斷|變形|歪)+)/g;
  const bad=c=>[...c.matchAll(BAD)].some(m=>!m[1]),SWAP=/更換|換新|換掉|汰換|(?:要|需|得|建議)換|重做/;
  const some=(s,f)=>cut(s).some(f),hit=(...L)=>L.filter(q=>q[1]).map(q=>q[0]);
  function host(s){const wet=c=>/漏水|滲水|淋到|淋雨|潮濕|淹水|積水|潑到/.test(c)&&!/(?:不|沒有?|無|未)(?:會|再|被)*(?:漏|滲|淋|潮|淹|積|潑)/.test(c);
    return hit(['host-hot',some(s,c=>/太熱|很熱|悶熱|過熱|高溫|不通風|日曬|西曬|曬到|曬得到|會曬/.test(c)&&!/不會|避開|不被/.test(c))],['host-wet',some(s,wet)],
      ['host-room',some(s,c=>/(?:沒有?|無|缺)(?:適合|足夠|多餘|其他|的)*(?:地方|位置|空間)|空間不[夠足]|放不下/.test(c))],['host-bad',some(s,c=>!wet(c)&&bad(c)&&(c.length<5||/主機|機器|設備|電源供應/.test(c)))])}
  const panel=s=>hit(['panel-far',some(s,c=>/太遠|超過5/.test(c))],['panel-bad',some(s,c=>bad(c)&&(c.length<5||/面板|螢幕|按鍵|旋鈕|麥克風/.test(c)))]);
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
  const NOX=/(?:不|沒有?|無|未|免|禁止?|別|停止?)(?:要|再|能|可以?|得|需要?|必|是|曾|會)*(?:用|使用|接|有|透過)?到?延長線/,cap=c=>/(?:用電|電力|電量|容量|負載)[^,]{0,4}(?:不夠|不足|太小|超過)|申請增加|跳電|過載/.test(c)&&!/(?:不|沒有?|無|未)(?:會|再|曾|有)*(?:跳電|過載|超過)/.test(c);
  function pwr(s){const ext=some(s,c=>/延長線/.test(c)&&!NOX.test(c)),cir=some(s,c=>/(?:獨立|專用|專屬|單獨)的?(?:電源|用電)?(?:迴路|回路|電源)/.test(c)&&/拉|新增|新設|增設|沒有|無(?!線)|缺|要|需/.test(c)&&!/沿用|原本|既有|已有/.test(c));
    return hit(['pwr-ext',ext],['pwr-out',!ext&&!cir&&some(s,c=>/(?:新增|增設|加裝|加設|新設|另設|另拉|另外拉|要拉|需拉|缺少?)[^線]{0,6}(?:插座|電源(?!線|供應))/.test(c)||/(?:沒有?|無|未設|缺)(?:可用|多餘|適合|專用|獨立|電源|足夠|的)*插座/.test(c)||/插座[^線]{0,3}(?:不夠|不足|太少|太遠|沒電|壞|故障|鬆)/.test(c))],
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
  const get=(o,p)=>p.split('.').reduce((a,k)=>a&&typeof a==='object'?a[k]:undefined,o),flat=s=>String(s??'').replace(/\s*\n\s*/g,'，').trim();
  /* 線材：½、1／2 都算 1/2，合計時才會加在一起 */
  const cab=x=>String(x.fdr.type||'').normalize('NFKC').replace(/\u2044/g,'/').replace(/\s+/g,' ').trim(),wire=x=>x.kind==='fixed'?[cab(x)&&`${cab(x)} 饋線`,x.fdr.len>0?`約 ${x.fdr.len} m`:''].filter(Boolean).join('，'):'';
  /* 「現場狀況」先幫忙寫好：自己打的照抄；從選單選的不用再抄一次，問題的名稱已經講了。饋線的寫線材和長度 */
  function say(x,p,id){const v=flat(get(x,p)),q=(RADIO.stepAt(x,p)||{f:[]}).f.find(f=>f.p===p),w=id==='feed-new'||id==='feed-spec'?wire(x):'';return [q&&RADIO.optsOf(x,q).map(String).includes(v)?'':v,w].filter(Boolean).join('，')}
  /* 一臺設備現在看得出來的問題 */
  function auto(x){const o=[];for(const [p,f] of Object.entries(RULE[x.kind]||{})){const v=get(x,p);if(v)for(const id of f(String(v),x))if(!o.some(q=>q.id===id))o.push({id,k:BY[id].k[x.kind],d:say(x,p,id)})}return o}

  /* ---------- 存檔的那一筆 ---------- */
  const ID=/^[A-Za-z0-9_-]{1,40}$/,ONE=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,n),TXT=(v,n)=>String(v??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g,' ').slice(0,n);
  const TS=v=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(String(v??''))?String(v):'',LEN={t:60,d:500,do:300},todo=(id,kind)=>BY[id]?BY[id].o[kind]||BY[id].a:'';
  /* 金額：「12,000」「1.2 萬」「3000 元」都收；空白是 null、看不懂是 NaN。逗號要先拿掉，不然 12,000 會變成 12 */
  function money(v){const t=String(v??'').normalize('NFKC').replace(/[,\s]|nt|\$|元/gi,'');if(!t)return null;const m=t.match(/^(\d+(?:\.\d+)?)(萬)?$/),n=m?Math.round(m[1]*(m[2]?1e4:1)):NaN;return n<=1e10?n:NaN}
  const cost=v=>{const n=typeof v==='string'?money(v):v;return Number.isFinite(n)&&n>=0&&n<=1e10?Math.round(n):null};
  /* 清洗（讀檔、匯入都走這裡，資料不可信）。認不得的代號（較新版本才有的）用存著的名稱照樣列出來，不可以丟掉。
   * own＝使用者改過哪幾段文字（沒改過的跟著會勘走）、man＝自己加的、off＝不列入、ph＝要放進報告的照片（null＝還沒選過，自動放） */
  function clean(o,sid,id){if(!o||typeof o!=='object'||!ID.test(sid)||!ID.test(id))return null;const t=ONE(BY[id]?BY[id].t:o.t,LEN.t);if(!t)return null;
    return {id,sid,v:1,k:Object.hasOwn(RADIO.stepBy,o.k)?o.k:'',t,d:TXT(o.d,LEN.d),do:TXT(o.do,LEN.do),own:['d','do'].filter(f=>Array.isArray(o.own)&&o.own.includes(f)),lv:has(LV,o.lv)?o.lv:'',ask:has(ASK,o.ask)?o.ask:'',cost:cost(o.cost),st:has(ST,o.st)?o.st:'',
      ph:Array.isArray(o.ph)?[...new Set(o.ph.filter(p=>typeof p==='string'&&ID.test(p)))].slice(0,50):null,man:o.man?1:0,off:o.off?1:0,created:TS(o.created),updated:TS(o.updated)}}
  /* ---------- 差不多的問題合併、改名稱 ----------
   * 只記「算在誰底下、要叫什麼」（radio.cfg.pg），各地點記的內容都不動：自動看出來的問題還是不用存，隨時可以拆開。
   * 對照表 {key: {to 算在哪一個底下, t 改過的名稱, u 什麼時候改的}}；key＝代號，或 own:＋自己打的名稱。改的時候一律換新的物件 */
  const NOPG=Object.freeze({}),tkey=t=>'own:'+RADIO.codeKey(t),TKEY=new Map(CAT.map(c=>[tkey(c.t),c.id])),IX=new WeakMap();
  /* 自己打的名稱跟選單上的一樣、或跟改過的名稱一樣，就是同一個問題 */
  function byName(pg){let o=IX.get(pg);if(!o){o=new Map(TKEY);const E=Object.entries(pg).filter(q=>q[1].t);for(const [k,v] of [...E.filter(q=>q[1].to),...E.filter(q=>!q[1].to)])o.set(tkey(v.t),k);IX.set(pg,o)}return o}
  /* 現在算在哪一個底下。兩支手機合併的方向相反時會繞圈圈：固定用排在最前面的那一個，不然會變成都沒合併 */
  function root(key,pg=NOPG){const at=byName(pg),seen=[];for(let k=key;;){const i=seen.indexOf(k);if(i>=0)return seen.slice(i).sort()[0];seen.push(k);const n=Object.hasOwn(pg,k)?pg[k].to:at.get(k);if(!n||n===k)return k;k=n}}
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
  /* 畫面和報告用的一筆：a＝自動看出來的、r＝存檔的，兩邊合起來。gone＝會勘改過、已經看不出這個問題，但使用者寫過東西，要留著給他看 */
  function view(x,a,r){const id=(a||r).id,own=r?r.own:[],/* 設備換過種類、紀錄還是舊的分類（從別支手機匯入的）：放到這一種的那一列 */q={id,sid:x.id,k:a?a.k:r.k&&(RADIO.fitTags(x.kind,{k:r.k}).k||''),t:BY[id]?BY[id].t:r.t,d:own.includes('d')?r.d:a?a.d:id==='feed-new'&&wire(x)||(r?r.d:''),do:own.includes('do')||!BY[id]?r.do:todo(id,x.kind),own,auto:!!a,gone:!a&&!r.man};
    for(const f of ['lv','ask','st'])q[f]=r?r[f]:'';return {...q,cost:r?r.cost:null,ph:r?r.ph:null,man:r?r.man:0,off:r?r.off:0,created:r?r.created:'',key:isCode(id)?id:tkey(q.t)}}
  /* 一臺設備的所有問題，照會勘清單的順序。會勘改到看不出來的：只選過急不急、要不要協助的就跟著不見；寫過說明、選過照片、標成已解決的留著 */
  function list(x,recs,pg=NOPG){const A=auto(x),o=[],S=RADIO.stepsOf(x).map(s=>s.k),at=q=>{const i=S.indexOf(q.k);return i<0?99:i};
    for(const r of recs){const a=A.find(q=>q.id===r.id);if(a||r.man||!r.off&&(r.own.length||r.ph||r.st==='ok'))o.push(view(x,a,r))}
    for(const a of A)if(!recs.some(r=>r.id===a.id))o.push(view(x,a,null));
    return o.map((q,i)=>[q,i]).sort((p,q)=>at(p[0])-at(q[0])||(BY[p[0].id]?BY[p[0].id].i:99)-(BY[q[0].id]?BY[q[0].id].i:99)||p[1]-q[1]).map(q=>named(q[0],pg))}
  /* 改內容：q＝list() 出來的那一筆、ch＝{欄位: 新的值}。回傳要存的（新物件）。文字改回和自動的一樣，就當作沒改過。
   * 名稱存原本的那一個（t0）：存成合併後的名稱，拆開就變不回來 */
  function edit(x,q,ch,now){const n={...q,t:q.t0,...ch,created:q.created||now,updated:now},base={do:todo(q.id,x.kind),d:(auto(x).find(z=>z.id===q.id)||{}).d??(q.id==='feed-new'?wire(x):'')};n.own=q.own.slice();
    for(const f of ['d','do'])if(f in ch){n[f]=TXT(ch[f],LEN[f]);n.own=n.own.filter(z=>z!==f);if(!isCode(q.id)||n[f]!==base[f])n.own.push(f)}
    if('t' in ch)n.t=ONE(ch.t,LEN.t)||q.t0;return clean(n,x.id,q.id)}
  /* 自己加一個：id＝代號，或 uid（自己打的，t、k 要給） */
  const make=(x,id,now,o={})=>clean({t:o.t,k:BY[id]?BY[id].k[x.kind]:o.k,do:BY[id]?todo(id,x.kind):o.do,d:id==='feed-new'?wire(x):'',man:1,created:now,updated:now},x.id,id);
  /* 匯入：設備還在的才收，同一筆以修改時間較新的為準。回傳要寫進去的 */
  function merge(old,inc,ok){const by=new Map();for(const r of inc){if(!ok(r.sid))continue;const k=r.sid+':'+r.id,a=by.get(k)||old(r.sid,r.id);if(!a||r.updated>a.updated)by.set(k,r)}return [...by.values()]}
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
  /* X＝要彙整的設備（照顯示順序）、of(x)＝它的問題。groups：急的在前，再來是地點多的 */
  function sum(X,of){const nm=RADIO.names(X),I=X.flatMap(x=>of(x).map(q=>({...q,x,at:nm.get(x.id)}))),on=I.filter(q=>!q.off),open=on.filter(q=>q.st!=='ok'),m=new Map();
    for(const q of open){const g=m.get(q.key)||{key:q.key,id:BY[q.key]?q.key:'',t:q.t,L:[]};g.L.push(q);m.set(q.key,g)}
    const groups=[...m.values()].map((g,i)=>({...g,i:BY[g.id]?BY[g.id].i:900+i,n:spots(g.L),hi:spots(g.L.filter(q=>q.lv==='hi')),new:g.L.some(q=>q.id==='feed-new'),lv:same(g.L,'lv'),ask:same(g.L,'ask'),do:ways(g.L)})).sort((a,b)=>!!b.hi-!!a.hi||b.n-a.n||a.i-b.i);
    return {X,nm,open,n:many(open),groups,ok:on.filter(q=>q.st==='ok'),off:I.filter(q=>q.off),todo:X.filter(x=>!RADIO.progress(x).got&&!x.sv.note.trim())}}
  /* 要重拉的饋線：每一種線幾處、共幾公尺；沒填長度的要講，不可以當成 0 */
  function wires(L){const m=new Map();for(const q of L){if(q.id!=='feed-new'||q.x.kind!=='fixed')continue;const c=cab(q.x),e=m.get(c)||{c,n:0,m:0,no:0,at:[]};e.n++;e.at.push(q.at);if(q.x.fdr.len>0)e.m+=q.x.fdr.len;else e.no++;m.set(c,e)}
    return [...m.values()].sort((a,b)=>!a.c-!b.c||b.n-a.n||(a.c<b.c?-1:1)).map(e=>({...e,m:Math.round(e.m*10)/10}))}
  const wireName=e=>e.c?`${e.c} 饋線`:'還沒選線材的',wireText=e=>`${wireName(e)} ${e.n} 處${e.m?`共 ${e.m}\u00a0m`:''}${e.no?`（${e.no===e.n?'長度還沒填':`${e.no} 處長度還沒填`}）`:''}`;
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
   * 不放核定頻率、設備備註、座標、地址、會勘人員：會傳給別的單位。日期用國曆 */
  function lead(S){const all=count(S.X),done=S.X.filter(x=>!S.todo.includes(x)),B=count(S.X.filter(x=>S.open.some(q=>q.x===x))),{n}=S;
    return `${!done.length?`一共 ${all}，都還沒會勘`:S.todo.length?`一共 ${all}，已經會勘 ${count(done)}`:`會勘 ${all}`}，${!n?'沒有待處理的問題':S.X.length===1?`有 ${n} 件問題`:`${B===all||B===count(done)?'都有問題':`其中 ${B}有問題`}，歸納成 ${S.groups.length} 種、共 ${n} 件`}。`}
  const HINT='電源的施工須由合格電匠／電機技師依用戶用電設備裝置規則確認。';
  /* o＝{date 今天, album, scope 只彙整哪些（沒有就是全部）} */
  function report(S,o={}){const {pairs,span,heads}=REPORT,B=[],H=heads(B),A=o.album||{L:[],no:new Map()},hi=S.groups.filter(g=>g.hi).length,Q=asks(S),W=wires(S.open),U=uniq(S.X.map(x=>[x.unit.br,x.unit.grp].filter(Boolean).join(' › '))),dash=v=>v||'—',fine=S.X.filter(x=>!S.todo.includes(x)&&!S.open.some(q=>q.x===x)),at=L=>L.map(x=>S.nm.get(x.id)).join('、');
    B.push({t:'title',s:'無線電會勘問題彙整報告'});H('摘要');B.push({t:'p',s:lead(S)+(hi?`其中 ${hi} 種要優先處理。`:'')+(Q.length?`需要上級協助的有 ${Q.length} 項。`:'')});
    B.push({t:'kv',rows:pairs([['彙整日期',roc(o.date)],['會勘日期',when(S)||'未填'],...(U.length?[['單位',U.join('\n'),1]]:[]),['彙整範圍',`${o.scope?o.scope+'：':''}${count(S.X)}`,1],['待處理',`${S.n} 件`],['已解決',`${many(S.ok)} 件`],...(fine.length?[['沒有問題',at(fine),1]]:[]),...(S.todo.length?[['還沒會勘',at(S.todo),1]]:[])])});
    if(S.groups.length){H('問題彙整');B.push({t:'table',head:['項次','問題','處數','地點','建議作法'],w:[7,27,8,29,29],al:'clcll',rows:S.groups.map((g,i)=>[String(i+1),[g.t+(g.hi?g.hi===g.n?'（急）':`（${g.hi} 處急）`:''),...(g.new?W.map(e=>wireText(e)):[])].join('\n'),String(g.n),uniq(g.L.map(q=>q.at)).join('、'),dash(g.do.map(wayText).join('\n'))])});
      const N=[W.some(e=>e.m)&&'饋線的長度是會勘時估的，下料前請現場複核。',S.open.some(q=>/^pwr-(?:ext|out|len|cir|cap)$/.test(q.id))&&HINT].filter(Boolean);if(N.length)B.push({t:'p',s:N.join(''),small:1})}
    if(Q.length){H('需要上級協助的事項');B.push({t:'table',head:['項次','協助事項','問題','地點','概估金額'],w:[7,18,25,30,20],al:'cllll',rows:Q.map((a,i)=>[String(i+1),a.n,a.g.t,a.at.join('、'),a.k==='fund'?fund(a):'—'])});
      const M=Q.filter(a=>a.k==='fund'),n=M.reduce((s,a)=>s+a.cost,0),no=M.reduce((s,a)=>s+a.no,0);if(n)B.push({t:'p',s:`經費合計 ${yuan(n)}${no?`，另有 ${no} 處還沒估`:''}。金額是概估，以廠商報價為準。`,small:1})}
    if(S.open.length){H('各地點問題明細');B.push({t:'table',head:['地點','問題','現場狀況','照片'],w:[24,28,36,12],al:'lllc',rows:S.X.flatMap(x=>per(S.open.filter(q=>q.x===x),q=>q.key)).map(L=>[L[0].at,L[0].t+[L.some(q=>q.lv==='hi')?'急':'',L.some(q=>q.st==='do')?'處理中':''].filter(Boolean).map(s=>`（${s}）`).join(''),dash(L.map(told).filter(Boolean).join('\n')),span([...new Set(L.flatMap(q=>A.no.get(q.sid+':'+q.id)||[]))].sort((a,b)=>a-b))||'—'])})}
    if(S.ok.length){H('已解決的問題');B.push({t:'table',head:['地點','問題','作法'],w:[28,34,38],al:'lll',rows:S.ok.map(q=>[q.at,q.t+(q.sub?`（${q.sub}）`:''),dash(q.do.trim())])})}
    if(A.L.length)B.push({t:'photos',s:'附件　現場照片',items:A.L});return B}

  /* ---------- 講稿 ---------- */
  const NO=['一','二','三','四','五','六','七','八','九','十'],nth=i=>NO[i]||String(i+1),dot=s=>s.trim().replace(/[。，、；;,.\s]+$/,'')+'。';
  /* 地點太多就只唸前面幾個：全部的名稱在報告裡 */
  const say3=(L,u='處')=>L.length>8?`${L.slice(0,6).join('、')}等 ${L.length} ${u}`:L.join('、');
  function meters(W){const M=W.filter(e=>e.m),no=W.reduce((a,e)=>a+e.no,0);return M.length?`要用 ${M.map(e=>`${wireName(e)} ${e.m} 公尺`).join('、')}${no?`，還有 ${no} 處的長度沒量`:''}。`:no?'長度還沒量。':''}
  /* 一段一段的：[{b 開頭那句（畫面上粗體）, s 後面的}]，唸得順、也可以整份複製去改 */
  function talk(S){const o=[{b:'這次'+lead(S),s:''}],W=wires(S.open),Q=asks(S),hi=S.groups.filter(g=>g.hi);
    if(hi.length)o[0].s=`其中最急的是${hi.map(g=>`「${g.t}」`).join('、')}。`;
    S.groups.forEach((g,i)=>{const A=uniq(g.L.map(q=>q.at)),n=spots(g.L.filter(q=>q.st==='do')),d=A.length===1&&!g.new?g.L.map(told).filter(Boolean).map(s=>flat(s)).join('；'):'';o.push({b:`第${nth(i)}，${g.t}，${S.X.length>1&&A.length===S.X.length?`${A.length} 處都有`:A.length===1?`在${A[0]}`:`有 ${A.length} 處`}。`,
      s:[A.length>1&&A.length<S.X.length?`包括${say3(A)}。`:'',g.new?meters(W):'',d?`現場狀況：${dot(d)}`:'',g.do.map(w=>!w.s?`${say3(w.L)}的作法還沒決定。`:`${w.L.length?say3(w.L)+'：':''}建議${dot(w.s)}`).join(''),n?`已經在處理的有 ${n} 處。`:''].filter(Boolean).join('')})});
    if(Q.length)o.push({b:`需要上級協助的有 ${Q.length} 項。`,s:Q.map((a,i)=>`${nth(i)}、${a.g.t}（${a.c} 處）：${{fund:`需要經費，${a.no===a.c?'金額還沒估':`概估 ${fund(a)}`}`,work:'請協助派工或找廠商',coord:'請協助跨單位協調',yes:'請核准或決定作法'}[a.k]}。`).join('')});
    if(S.ok.length)o.push({b:`已經解決的有 ${many(S.ok)} 件。`,s:`${say3(S.ok.map(q=>`${q.at}的「${q.t}」`),'件')}。`});
    if(S.todo.length)o.push({b:`還有 ${S.todo.length} 處沒會勘。`,s:`${say3(S.todo.map(x=>S.nm.get(x.id)))}。`});return o}
  const talkText=S=>talk(S).map(p=>p.b+p.s).join('\n\n');
  return {CAT,BY,LV,ST,ASK,LEN,money,nameIn,isCode,tkey,root,nameOf,unite,split,under,many,told,auto,clean,list,edit,make,merge,typed,count,same,sum,wires,wireText,asks,ways,yuan,roc,when,pics,album,lead,report,talk,talkText}})();
/*@@PURE-END*/
/* ================= 畫面 =================
 * m＝記下來的（設備 id → Map(代號 → 那一筆)）；改了用 later 排進去，和設備一起存（同一個交易）；
 * seg／kind／unit＝彙整頁停在哪一頁、只看哪些；from＝從哪裡點進去改的，返回時回到同一個位置；box＝會勘頁那一塊現在的內容 */
const PB={m:new Map(),err:false,seg:'q',kind:'',unit:'',from:null,box:''};
const PBERR='讀不到之前記下來的問題，請關閉 App 再重新打開。';
const pbKey=(sid,id)=>RADIO.K.iss+sid+':'+id,pbCut=k=>{const s=String(k).slice(RADIO.K.iss.length),i=s.indexOf(':');return [s.slice(0,i),s.slice(i+1)]};
const pbGet=(sid,id)=>PB.m.has(sid)?PB.m.get(sid).get(id):undefined,pbRecs=x=>PB.m.has(x.id)?[...PB.m.get(x.id).values()]:[],pbList=x=>ISS.list(x,pbRecs(x),radio.cfg.pg);
function pbHold(r){if(!PB.m.has(r.sid))PB.m.set(r.sid,new Map());PB.m.get(r.sid).set(r.id,r)}
function pbPut(r){pbHold(r);later(pbKey(r.sid,r.id))}
/* 讀不到之前記的，就不可以改：一存就會把它們蓋掉 */
const pbOk=()=>!PB.err||(toast(PBERR),false);
/* 所有看得到的設備（藏起來的種類不算），照首頁的順序 */
const pbOrd=k=>RADIO.group(stOf(k)).flatMap(g=>g.list),pbAll=()=>kindsOn().flatMap(pbOrd),pbNm=x=>RADIO.names(pbAll()).get(x.id)||RADIO.nameOf(x),pbOpenN=x=>ISS.many(pbList(x).filter(q=>!q.off&&q.st!=='ok'));
Object.assign(RX,{
  async load(){const L=await store.list(RADIO.K.iss);if(!L){PB.err=true;return}for(const [k,v] of L){const r=ISS.clean(v,...pbCut(k));if(r)pbHold(r)}},
  val:k=>pbGet(...pbCut(k))||null,
  pack(st){if(PB.err)throw new Error(PBERR);return {issues:st.flatMap(pbRecs)}},
  unpack(o,list){const ids=new Set(list.map(x=>x.id)),inc=(Array.isArray(o.issues)?o.issues:[]).slice(0,20000).map(q=>q&&ISS.clean(q,String(q.sid),String(q.id))).filter(Boolean);if(PB.err&&inc.length)throw new Error(PBERR);
    const L=ISS.merge(pbGet,inc,id=>ids.has(id));return {puts:L.map(r=>[pbKey(r.sid,r.id),r]),done(){for(const r of L)pbHold(r);return L.length?`、問題紀錄 ${L.length} 筆`:''}}},
  drop(id){PB.m.delete(id)},
  home(){const X=pbAll(),n=X.reduce((a,x)=>a+pbOpenN(x),0);return X.length?[`<button class="b" data-act="pbGo">🗂 問題彙整${n?`（${n}）`:''}</button>`]:[]},
  brief(x){const n=pbOpenN(x);return n?`・問題 ${n}`:''},
  survey:x=>`<div class="panel" id="pbsv">${PB.box=pbBox(x)}</div>`,
  /* 內容一樣就不要換掉：剛打完字接著點這裡的按鈕，換掉的話那一下會落空 */
  redo(x){const el=$('#pbsv'),h=el&&pbBox(x);if(el&&h!==PB.box)el.innerHTML=PB.box=h}});
const pbTag=q=>[q.lv==='hi'&&'<span class="st hi">急</span>',q.st&&`<span class="st">${ISS.nameIn(ISS.ST,q.st)}</span>`,q.gone&&q.st!=='ok'&&'<span class="st hi">會勘已改</span>'].filter(Boolean).join('');
/* 一列問題。在那個單位自己的頁面（pbRow）：點了就改。在彙整頁（pbAtRow）：點了到那個單位，右邊的 ✏️ 才是改這個問題。t＝寫哪一個名稱 */
const pbTxt=(q,t)=>{const s=ISS.told(q);return `<span>${pbTag(q)}${esc(t)}${s.trim()?`<small>${esc(s)}</small>`:''}</span><i aria-hidden="true">›</i>`},pbIds=q=>`data-s="${q.sid}" data-id="${esc(q.id)}"`,pbTo=q=>`data-act="pbAt" data-s="${q.sid}" data-k="${esc(q.k)}"`;
const pbRow=q=>`<button class="pbr" data-act="pbEdit" ${pbIds(q)}>${pbTxt(q,q.t)}</button>`;
const pbAtRow=(q,t=q.t)=>`<div class="pbw"><button class="pbr" ${pbTo(q)}>${pbTxt(q,t)}</button><button class="pbx" data-act="pbEdit" ${pbIds(q)} aria-label="修改：${esc(t)}">✏️</button></div>`;
const pbPlus=x=>`<button class="chip" data-act="pbAdd" data-s="${x.id}">＋ 記一個問題</button>`;
/* 會勘頁：這一臺的問題 */
function pbBox(x){const L=pbList(x).filter(q=>!q.off),n=pbOpenN(x);
  return `<div class="pbh"><b>這裡的問題${n?`（${n}）`:''}</b>${pbPlus(x)}</div>${L.map(q=>pbRow(q)).join('')||'<p class="note pbn">現在沒有。會勘寫到「重拉」「延長線」「損壞」這類的，會自動列在這裡。</p>'}
    <button class="pbr" data-act="pbGo"><span>🗂 看全部地點的問題彙整</span><i aria-hidden="true">›</i></button>`}

/* ---------- 彙整頁 ---------- */
/* 現在要彙整哪些。K＝有設備的種類、U＝這些設備的單位；name＝只看一部分時，報告要寫清楚是哪些 */
function pbScope(){const K=kindsOn().filter(k=>stOf(k).length);if(!K.includes(PB.kind))PB.kind='';
  const G=(PB.kind?[PB.kind]:K).flatMap(k=>RADIO.group(stOf(k))),U=[...new Set(G.map(g=>g.label))];if(!U.includes(PB.unit))PB.unit='';
  return {K,U,at:new Map(G.flatMap(g=>g.list.map(x=>[x.id,g.label]))),S:ISS.sum(G.filter(g=>!PB.unit||g.label===PB.unit).flatMap(g=>g.list),pbList),name:[PB.kind&&RADIO.KIND[PB.kind].n,PB.unit].filter(Boolean).join('、')}}
const pbMore=(k,t,h)=>h?`<details class="panel" data-sec="pb${k}"${isOpen('pb'+k,false)?' open':''}><summary>${t}</summary><div>${h}</div></details>`:'';
/* 一種問題一張卡：哪些地點（點了到那個單位）、怎麼做；急不急、要上級協助什麼，在這裡一次選好全部地點。地點很多時先列 12 個 */
function pbGroup(S,g,no){const C=g.L.map(q=>`<button class="chip${q.lv==='hi'?' hi':''}" ${pbTo(q)}>${esc(q.at)}${/* 合在一起的兩個問題，同一處都有：要分得出來 */g.L.some(p=>p!==q&&p.sid===q.sid)?`（${esc(q.t0)}）`:''}${q.st==='do'?'（處理中）':''} ›</button>`),n=C.length>14?12:C.length,sel=(f,L,lab)=>`<label class="fld"><span>${lab}</span><select data-pbg="${f}">${kOpt([...(g[f]===null?[['__','各地點不一樣']]:[]),...L],g[f]===null?'__':g[f])}</select></label>`;
  return `<div class="panel pad stack pbg" data-pbk="${esc(g.key)}"><div class="pbh"><span class="idx">${no}</span><b>${esc(g.t)}</b><span>${g.n} 處</span><button class="chip" data-act="pbFix">✏️ 修改</button></div>
    ${g.new?ISS.wires(S.open).map(e=>`<p>${esc(ISS.wireText(e))}</p>`).join(''):''}${g.do.map(w=>`<p><small>${w.L.length?esc(w.L.join('、')):'建議'}</small>${esc(w.s||'作法還沒決定')}</p>`).join('')}
    <div class="two">${sel('lv',ISS.LV,'急迫程度')}${sel('ask',ISS.ASK,'要上級協助什麼')}</div>
    <div class="chips">${C.slice(0,n).join('')}</div>${C.length>n?`<details data-sec="pbg${esc(g.key)}"${isOpen('pbg'+g.key,false)?' open':''}><summary class="note">另外 ${C.length-n} 處</summary><div class="chips">${C.slice(n).join('')}</div></details>`:''}</div>`}
const pbGroups=S=>S.groups.length?`${S.groups.length>1?'<button class="b" data-act="pbMrg" style="margin-bottom:10px">🧩 合併差不多的問題</button>':''}${S.groups.map((g,i)=>pbGroup(S,g,i+1)).join('')}`:'<p class="empty">沒有待處理的問題。<br>會勘寫到「重拉」「延長線」「損壞」這類的，會自動列在這裡。</p>';
/* 會勘備註，點了到那個單位寫備註的地方。t＝上面那一行 */
const pbNote=(x,t)=>`<button class="pbr" data-act="pbAt" data-s="${x.id}" data-k="note"><span>${t}<small>${esc(x.sv.note.trim())}</small></span><i aria-hidden="true">›</i></button>`;
/* 備註什麼都可能寫，不會自動算成問題，所以要列出來讓使用者自己看有沒有漏 */
const pbNotes=S=>{const L=S.X.filter(x=>x.sv.note.trim());return L.length?`<p class="note" style="margin:0;padding:10px 14px">備註不會自動算成問題，也不會放進報告。裡面有問題的話，按右邊的「＋」記下來。</p>${L.map(x=>`<div class="pbw">${pbNote(x,esc(S.nm.get(x.id)))}<button class="pbx" data-act="pbAdd" data-s="${x.id}" aria-label="記一個問題：${esc(S.nm.get(x.id))}">＋</button></div>`).join('')}`:''};
/* 一個地點一張卡，沒有問題的也列：看得出來哪裡都看過了 */
function pbPlaces(S,V){let h='';return S.X.map(x=>{const L=S.open.filter(q=>q.x===x),note=x.sv.note.trim(),t=[V.K.length>1&&!PB.kind&&RADIO.KIND[x.kind].n,V.U.length>1&&!PB.unit&&V.at.get(x.id)].filter(Boolean).join('　'),hd=t!==h?`<h2>${esc(t)}</h2>`:'';h=t;
    return `${hd}<div class="panel pbp"><button class="pbh pbu" data-act="pbSv" data-s="${x.id}"><b>${esc(S.nm.get(x.id))}</b><span>${L.length?`${ISS.many(L)} 件`:S.todo.includes(x)?'還沒會勘':'沒有問題'}　<i aria-hidden="true">›</i></span></button>${L.map(q=>pbAtRow(q)).join('')}
      ${note?pbNote(x,'會勘備註'):''}<div class="pbf">${pbPlus(x)}</div></div>`}).join('')}
const pbDock=()=>`<div class="dock"><div><div class="two">${PB.seg==='t'?'<button class="b" data-act="pbCopy">複製講稿</button>':'<button class="b" data-act="pbAdd" data-s="">＋ 記一個問題</button>'}<button class="b primary" data-act="pbOut">📄 匯出報告</button></div></div></div>`;
/* 看著講稿唸的時候螢幕不要暗掉 */
PG.pb={n:'問題彙整',dock:pbDock,wake:()=>PB.seg==='t',st(v){if(!v)return {seg:PB.seg,kind:PB.kind,unit:PB.unit};if(['q','p','t'].includes(v.seg))PB.seg=v.seg;for(const k of ['kind','unit'])if(typeof v[k]==='string')PB[k]=v[k]},show(){const V=pbScope(),{S,K,U}=V;if(!K.length)return go('list');wakeView();
  const pick=(k,lab,all,L)=>L.length>1?`<select data-pbs="${k}" aria-label="${lab}">${kOpt([['',all],...L],PB[k])}</select>`:'',sc=[pick('kind','只看哪一種設備','全部種類',K.map(k=>[k,RADIO.KIND[k].n])),pick('unit','只看哪個單位','全部單位',U.map(u=>[u,u]))].filter(Boolean);
  app.innerHTML=bar(`${backBtn()}<div class="title">問題彙整</div><button class="barbtn" data-act="fdOpen">🔎 找字</button>`)
  +`<main>${PB.err?`<p class="warn">⚠ ${PBERR}</p>`:''}${sc.length?`<div class="${sc.length>1?'two':'stack'}" style="margin-bottom:10px">${sc.join('')}</div>`:''}
    <div class="tabs" role="tablist">${[['q','照問題'],['p','照地點'],['t','講稿']].map(([v,t])=>`<button role="tab" aria-selected="${PB.seg===v}" class="${PB.seg===v?'on':''}" data-act="pbSeg" data-v="${v}">${t}</button>`).join('')}</div>
    ${PB.seg==='t'?`<div class="panel pad pbt">${ISS.talk(S).map(p=>`<p><b>${esc(p.b)}</b>${esc(p.s)}</p>`).join('')}</div><p class="note">照現在的內容自動寫的。想改字，先按「複製講稿」，貼到備忘錄再改。</p>`
    :`<p class="note" id="pbsum">${esc(ISS.lead(S))}</p>${PB.seg==='p'?pbPlaces(S,V):pbGroups(S)}
    ${pbMore('ok',`已解決（${ISS.many(S.ok)}）`,S.ok.map(q=>pbAtRow(q,`${q.at}　${q.t}`)).join(''))}${pbMore('off',`不列入的（${ISS.many(S.off)}）`,S.off.map(q=>pbAtRow(q,`${q.at}　${q.t}`)).join(''))}
    ${PB.seg==='q'?pbMore('note',`會勘備註（${S.X.filter(x=>x.sv.note.trim()).length}）`,pbNotes(S))+pbMore('todo',`還沒會勘（${S.todo.length}）`,S.todo.map(x=>`<button class="pbr" data-act="pbSv" data-s="${x.id}"><span>${esc(S.nm.get(x.id))}</span><i aria-hidden="true">›</i></button>`).join('')):''}`}
  </main>${pbDock()}`}};
/* 整組一起改之後只換這一張卡：急的會排到最前面，馬上重排的話，正在看的這張會跑掉 */
function pbReCard(el){const {S}=pbScope(),g=S.groups.find(g=>g.key===el.dataset.pbk);if(g)el.outerHTML=pbGroup(S,g,el.querySelector('.idx').textContent)}

/* ---------- 改一個問題 ---------- */
const pbNow=()=>{const x=view.name==='pbe'&&radio.st.find(q=>q.id===view.pid),q=x&&pbList(x).find(q=>q.id===view.iid);return q?{x,q}:null};
/* 別的地點同樣的問題（待處理的）。從彙整頁點進來的，只算那時候看得到的地點 */
const pbSame=(x,q)=>((NAV[NAV.length-1]||{name:'station'}).name!=='station'?pbScope().S.X:pbAll()).filter(y=>y!==x).flatMap(y=>pbList(y).filter(r=>r.key===q.key&&!r.off&&r.st!=='ok').map(r=>({x:y,q:r})));
function pbSet(ch){const c=pbNow();if(c)pbPut(ISS.edit(c.x,c.q,ch,rNow()))}
/* 到那個單位的頁面。從那一頁點進來的不用放：按返回就是 */
const pbUnit=(x,q)=>{const p=NAV[NAV.length-1]||{};return p.name==='station'&&p.pid===x.id?'':`<button class="svunit" ${pbTo(q)}><span>到這個單位的頁面<small>${esc(RADIO.unitLabel(x.unit)||x.code)}</small></span>›</button>`};
PG.pbe={n:'問題',dock:camDock,show(){const c=pbNow();if(!c)return back();const {x,q}=c,sp=svProjOf(x),all=sp?phOrder(sp):[],on=ISS.pics(q,all),same=q.off?[]:pbSame(x,q),st=RADIO.stepBy[q.k];
  const sel=(f,L,lab,full)=>`<label class="fld${full?' full':''}"><span>${lab}</span><select data-pbf="${f}">${kOpt(L,q[f])}</select></label>`,txt=(f,lab,ph)=>`<label class="fld full"><span>${lab}</span><textarea data-pbf="${f}" maxlength="${ISS.LEN[f]}" placeholder="${ph}">${esc(q[f])}</textarea></label>`;
  const th=o=>{const y=on.includes(o.id);return `<button class="ph${y?' sel':''}" data-act="pbPh" data-id="${o.id}" aria-pressed="${y}" aria-label="照片 ${o.n}"><img data-pid="${o.id}" alt=""><i class="phn">${o.n}</i></button>`},A=all.filter(o=>q.k&&o.k===q.k||on.includes(o.id)),R=all.filter(o=>!A.includes(o));
  app.innerHTML=bar(`${backBtn()}<div class="title">${esc(pbNm(x))}</div>`)
  +`<main>${q.off?'<div class="panel pad stack" style="margin-bottom:10px"><b>這個問題沒有列入彙整</b><button class="b primary" data-act="pbOff" data-v="0">放回彙整</button></div>':''}${q.gone?'<p class="warn">會勘改過了，現在看不出這個問題。還要報告就留著，不用就按最下面的「刪除」。</p>':''}
    ${pbUnit(x,q)}<div class="panel form"><div class="full pbq"><small>${[x.code,st&&st.s,q.auto?'從會勘帶進來的':q.man?'自己加的':''].filter(Boolean).map(esc).join('・')}</small>${ISS.isCode(q.id)?`<b>${esc(q.t)}</b>`:`<input data-pbf="t" value="${esc(q.t0)}" maxlength="${ISS.LEN.t}" aria-label="問題" autocomplete="off">`}${q.t===q.t0?'':`<small>${ISS.isCode(q.id)?`原本的名稱：${esc(q.t0)}`:`彙整時算在「${esc(q.t)}」`}</small>`}</div>
      ${txt('d','現場狀況','例：箱蓋鏽穿，打不開')}${txt('do','建議作法','例：更換接地箱')}
      ${sel('lv',ISS.LV,'急迫程度')}${sel('st',ISS.ST,'處理進度')}${sel('ask',ISS.ASK,'要上級協助什麼',1)}
      ${q.ask==='fund'?`<label class="fld full"><span>這一處概估多少錢（還沒估就空著）</span><div class="suf"><input data-pbf="cost" inputmode="decimal" value="${q.cost??''}" autocomplete="off"><i>元</i></div></label>`:''}</div>
    ${same.length?`<button class="b" data-act="pbSame" style="margin-top:10px">套用到另外 ${same.length} 處（同樣的問題）</button>`:''}
    <h2>放進報告的照片</h2><div class="photos tick">${A.map(th).join('')}${addPh(q.k,`data-stph="${q.k}"`,'加照片')}</div>
    <p class="note">打勾的會放進報告。${q.ph||!q.k?'':'還沒挑的話，會自動放這一項的第一張。'}</p>
    ${R.length?pbMore('ph',`這裡的其他照片（${R.length}）`,`<div class="pad photos tick">${R.map(th).join('')}</div>`):''}
    ${q.off?'':q.auto?'<button class="b" data-act="pbOff" data-v="1" style="margin-top:14px">不列入彙整</button><p class="note">會勘紀錄不會變，之後也可以放回來。</p>':'<button class="b danger" data-act="pbDel" style="margin-top:14px">刪除這個問題</button>'}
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
/* 彙整報告做成檔案。name＝只有哪一部分、k＝docx／pdf、al＝照片（null＝不放） */
async function pbFile(S,name,k,al){return {name:`無線電問題彙整_${today()}.${k}`,...await (k==='pdf'?repPDF:repDocx)('無線電會勘問題彙整報告',ISS.report(S,{date:today(),scope:name,album:al}),{},al?al.L:[],`無線電會勘問題彙整　${ISS.roc(today())}`)}}
async function pbOut(){const {S,name}=pbScope(),A=pbAlbum(S),n=A.L.length,no=S.groups.filter(g=>g.L.some(q=>!q.ask)).length;
  if(!S.open.length&&!S.ok.length)return toast('還沒有問題可以報告。會勘寫到「重拉」「損壞」這類的會自動帶進來，也可以按「＋ 記一個問題」');
  const k=await choose('匯出問題彙整報告',`${name?`只有：${name}。`:''}待處理 ${S.n} 件${S.ok.length?`、已解決 ${ISS.many(S.ok)} 件`:''}，照片 ${n} 張，檔案在 9 MB 以內。${no?`還有 ${no} 種問題沒選「要上級協助什麼」，可以先匯出，只是不會列在「需要上級協助的事項」。`:''}`,
    [['docx','Word（可以再修改）','primary'],['pdf','PDF（適合傳送、列印）',''],...(n?[['text','PDF，不放照片（檔案小）','']]:[])]);if(!k)return;const pdf=k!=='docx',al=k==='text'?null:A;
  if(pdf&&noPDF('pdf'))return;busy(true,'正在產生報告…');
  try{await repSave(await pbFile(S,name,pdf?'pdf':'docx',al))}
  catch(err){toast('匯出失敗：'+(err&&err.message||err))}
  finally{busy(false)}}

/* ---------- 按鈕、欄位 ---------- */
Object.assign(ACT,{
  pbGo(){go('pb')},pbSeg(b){PB.seg=b.dataset.v;render();scrollTo(0,0)},pbOut,pbCopy(){copyText(ISS.talkText(pbScope().S))},
  pbEdit(b){if(pbOk())go('pbe',b.dataset.s,b.dataset.id)},pbAdd(b){pbAdd(radio.st.find(x=>x.id===b.dataset.s))},
  /* 到那個單位的會勘頁：直接看到那個問題是從哪一列來的（k＝哪一項、note＝備註）；哪一項都不是的，看那一頁的「這裡的問題」 */
  pbAt(b){const x=radio.st.find(q=>q.id===b.dataset.s),k=b.dataset.k;if(x)stTo(x,'sv',k==='note'?'[data-rs="sv.note"]':RADIO.stepsOf(x).some(s=>s.k===k)?`[data-svr="${k}"]`:'#pbsv')},
  pbSv(b){const x=radio.st.find(q=>q.id===b.dataset.s);if(x)stTo(x,'sv')},
  pbOff(b){const v=+b.dataset.v;pbSet({off:v});if(!v)return soRender();back();toast('不列入了。要放回來，到問題彙整最下面的「不列入的」')},
  async pbDel(){const c=pbNow();if(!c||!await ask2(`刪除「${c.q.t}」？`,`這是「${pbNm(c.x)}」的問題。寫過的說明會一起刪除，照片會留著。`))return;const r=PB.m.get(c.x.id);if(r)r.delete(c.q.id);later(pbKey(c.x.id,c.q.id));back();toast('已刪除')},
  async pbSame(){const c=pbNow(),L=c?pbSame(c.x,c.q):[];const nm=RADIO.names(pbAll()),at=L.map(o=>nm.get(o.x.id));if(!L.length||!await ask(`${at.length>12?`${at.slice(0,10).join('、')}等 ${at.length} 處`:at.join('、')}，這 ${at.length} 處的建議作法、急迫程度、要上級協助什麼${c.q.ask==='fund'?'、概估金額':''}，都改成和這裡一樣？`,'套用'))return;
    const {do:d,lv,ask:a,cost}=c.q;for(const o of L)pbPut(ISS.edit(o.x,o.q,{do:d,lv,ask:a,...(a==='fund'?{cost}:{})},rNow()));toast(`已套用到 ${L.length} 處`)},
  /* 打勾只換那一格的樣子；照片照編號排，不照打勾的順序 */
  pbPh(b){const c=pbNow(),sp=c&&svProjOf(c.x);if(!sp)return;const L=phOrder(sp),on=new Set(ISS.pics(c.q,L)),y=!on.delete(b.dataset.id);if(y)on.add(b.dataset.id);pbSet({ph:L.map(o=>o.id).filter(id=>on.has(id))});b.classList.toggle('sel',y);b.setAttribute('aria-pressed',y)}});
FLD.push((e,t)=>{const d=t.dataset,fin=e.type==='change';
  if(d.pbs!==undefined){if(fin){PB[d.pbs]=t.value;if(d.pbs==='kind')PB.unit='';render()}return true}
  if(d.pbg!==undefined){const el=t.closest('[data-pbk]'),v=t.value;if(!fin||v==='__')return true;if(pbOk())for(const q of (pbScope().S.groups.find(g=>g.key===el.dataset.pbk)||{L:[]}).L)if(q[d.pbg]!==v)pbPut(ISS.edit(q.x,q,{[d.pbg]:v},rNow()));pbReCard(el);return true}
  const f=d.pbf,c=f&&pbNow();if(!f)return false;if(!c)return true;
  /* 名稱、金額離開欄位才檢查；說明邊打邊存 */
  if(f==='t'){if(fin){if(t.value.trim())pbSet({t:t.value});else{t.value=c.q.t0;toast('問題的名稱不能空白')}}return true}
  if(f==='cost'){if(fin){const n=ISS.money(t.value);if(Number.isNaN(n)){t.value=c.q.cost??'';toast('金額請填數字，例：12000')}else{pbSet({cost:n});t.value=n??''}}return true}
  if(t.value!==c.q[f]){pbSet({[f]:t.value});if(f==='ask')soRender()}return true});
