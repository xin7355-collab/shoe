/* 會勘彙整的「統計」「備註」：每一個會勘項目有幾處、怎麼寫、哪些地點，還有每一處的備註。
 * 由 tools/build-radio.js 接進無線電大師，排在問題（issue.js）前面：找問題、報告、講稿都用這裡整理出來的 */
/*@@PURE-START*/
/* ================= 逐項統計、備註（純邏輯） =================
 * 只整理、不改資料，每次現算。「處」＝一臺設備一處（同一個安檢所兩臺，擺的位置可能不一樣） */
const STAT=(()=>{
  /* 比對用的樣子：全形半形、大小寫、空白不分，銹和鏽、台和臺當成一樣 */
  const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\S\n]+/g,'').replace(/銹/g,'鏽').replace(/台/g,'臺');
  /* 換行接成一行；前面已經有標點就不再加逗號 */
  const flat=s=>String(s??'').trim().replace(/([，、。；：！？,;:!?])?\s*\n\s*/g,(m,a)=>a||'，');

  /* ---------- 備註 ----------
   * 合併、統一用詞、換設備種類時，App 會把換掉的字記在設備備註（radio/tidy.js）。那是留底用的，不是使用者寫的備註，裡面還可能有核定頻率：不算問題，也不放進報告和講稿 */
  const LINE=/^〔(?:從固定臺移過來的|從船臺移回來的|原本寫的)〕/,BOX=/^〔(?:已和 .* 合併|合併時換掉的：)/;
  const mine=s=>String(s??'').split('\n').map(l=>LINE.test(l)?'':BOX.test(l)?l.slice(l.lastIndexOf('〕')+1||l.length):l).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  /* 一臺的備註：[[欄位, 名稱, 內容]…]，沒寫的不列 */
  const W=x=>x.kind==='car'||x.kind==='boat'?'規劃':'會勘',notes=x=>[['sv.note',W(x)+'備註',mine(x.sv.note)],['note','設備備註',mine(x.note)]].filter(q=>q[2]);
  /* 一句一句看：照換行、句號、分號分開，每一條最前面的號碼（1.、(2)、一、）不算內容。一行＝{head App 自己寫的那一段, I:[{n 號碼, P:[一句（連後面的標點）…]}…]}，全部接起來剛好是原本的字 */
  const NUM=/^\s*(?:[(（]?[\d０-９]{1,2}(?:[)）]|[、.．](?![\d０-９]))|[(（]?[一二三四五六七八九十]{1,3}(?:[)）]|、(?![一二三四五六七八九十]))|[①-⑳]|(?:[-–—](?![\d０-９])|[•‧・●○◎◆◇■□▪*])+)\s*/;
  const rows=s=>String(s??'').split('\n').map(raw=>{if(LINE.test(raw))return {head:raw,I:[]};const i=BOX.test(raw)?raw.lastIndexOf('〕')+1||raw.length:0,j=i+raw.slice(i).match(/^[。！？!?；;]*/)[0].length,I=[];
    for(const z of raw.slice(j).match(/[^。！？!?；;]+[。！？!?；;]*/g)||[]){const n=(z.match(NUM)||[''])[0];if(n||!I.length)I.push({n,P:[]});I[I.length-1].P.push(z.slice(n.length))}return {head:raw.slice(0,j),I}});
  const plain=t=>t.replace(/[。！？!?；;，,、.\s]+$/,'').trim(),unno=s=>String(s).replace(NUM,''),says=s=>rows(s).flatMap(l=>l.I.flatMap(e=>e.P)).map(plain).filter(Boolean);
  const CN='一二三四五六七八九十',no=e=>{const t=e.n.normalize('NFKC'),m=t.match(/\d+/),c=t.match(/[一二三四五六七八九十]+/);return m?+m[0]:c&&c[0].length<2?CN.indexOf(c[0])+1:0};
  const renum=(z,i)=>z.replace(/[\d０-９]+|[①-⑳]|[一二三四五六七八九十]+/,c=>/[①-⑳]/.test(c)?String.fromCharCode(9311+i):CN.includes(c[0])?CN[i-1]:/[０-９]/.test(c)?String(i).replace(/\d/g,d=>String.fromCharCode(+d+65296)):i);
  /* 拿掉第幾句（hit(那一句, 第幾句) 為真的）。其他的一個字都不動，App 自己寫的那幾行也照留；一整條都拿掉時，後面的 2.、3. 往前補，只剩一條就不用號碼 */
  function drop(s,hit){let k=0,i=0;const L=rows(s).map(l=>({...l,I:l.I.map(e=>{const P=e.P.filter(t=>{const p=plain(t);return !p||!hit(p,k++)});return {n:e.n,P,cut:P.length<e.P.length}})})),A=L.flatMap(l=>l.I);
    if(!A.some(e=>e.cut))return String(s??'');const gone=e=>e.cut&&!e.P.some(plain),N=A.filter(no),seq=N.length>1&&N.every((e,j)=>no(e)===j+1),left=N.filter(e=>!gone(e)).length;
    return L.flatMap(l=>{const K=l.I.filter(e=>!gone(e)),cut=l.I.some(e=>e.cut);if(cut&&!K.length&&!l.head)return [];
      const t=K.map(e=>{const n=seq&&no(e)?left<2?'':renum(e.n,++i):e.n,p=e.P.join('');return n+(/* 「1.」後面接「7.5 歐姆」會變成 1.7.5 */e.cut&&/[.．]$/.test(n)&&/^[\d０-９]/.test(p)?' ':'')+p}).join('');return [l.head+(cut?t.trim().replace(/[；;，,、]+$/,''):t)]}).join('\n').replace(/\n{3,}/g,'\n\n').trim()}
  /* 給外單位看之前要先想一下的字。回傳寫到哪幾個 */
  const PRIV=[/鑰匙/,/密碼/,/帳號/,/門禁/,/頻率|mhz/i,/電話|手機|09\d{2}-?\d{3}-?\d{3}/],priv=s=>PRIV.map(r=>(String(s).match(r)||[])[0]).filter(Boolean).map(w=>/^09/.test(w)?'電話':/mhz/i.test(w)?'頻率':w);

  /* ---------- 備註講到什麼 ----------
   * 備註是自由寫的，一句一句照講的東西分開，才數得出「幾處寫到插座」。前面的先比對：「主機旁新增插座」講的是插座，不是主機 */
  const TOP=[['機櫃層板',/層[板版]/],['電源插座',/插座|延長線|電源(?!供應)|迴路|回路|配電|用電|跳電|過載|市電|斷路器|無熔絲|電表|電錶/],['電瓶和備用電源',/電瓶|電池|不斷電|ups|發電機/],['接地',/接地|銅排|銅條|避雷針/],
    ['饋線和線槽',/饋線|同軸|線槽|pvc|避雷器|接頭|[佈布拉走穿配]線|穿牆|進線|線路|管道|開孔|鑽孔|洗洞|滴水彎/],['天線和頂樓',/天線|立桿|支架|夾具|頂樓|樓頂|屋頂|女兒牆|鐵塔|塔[身架]/],['GPS 和 WiFi',/gps|wi-?fi/],['面板',/面板|螢幕|麥克風|手麥|喇叭/],['通話和訊號',/通話|通訊(?!室|機房|機櫃)|收訊|訊號|通聯|雜音|死角/],
    ['冷氣和通風',/冷氣|空調|通風|悶熱/],['主機和機櫃',/主機|櫃|無線電|電源供應|機器|設備|機房/],['網路和對外線路',/網路|光纖|專線|路由器|微波|[45]g|lte/],['進出和聯絡',/鑰匙|申請|聯[絡繫]|連絡|電話|門|進出|進不去|停車|車道|登記|預約|約時間|找人|管制|陪同|施工時間/]],ELSE='其他';
  const topic=c=>(TOP.find(q=>q[1].test(norm(c)))||[''])[0];
  /* 一句話切成 [講到什麼, 那一段]：逗號後面換講別的東西才切開；看不出在講什麼的，跟著前面那一段。「改用隔壁機櫃，需新增層板」是同一件事，不可以切開 */
  function cutTopic(s){const o=[];for(const c of s.match(/[^，,]+[，,]*/g)||[]){const t=topic(c),l=o[o.length-1];if(!l)o.push([t,c]);else if(!t||t===l[0]||!l[0])o[o.length-1]=[l[0]||t,l[1]+c];else if([t,l[0]].includes(TOP[0][0])&&[t,l[0]].includes('主機和機櫃'))o[o.length-1]=[TOP[0][0],l[1]+c];else o.push([t,c])}return o.map(([t,c])=>[t||ELSE,plain(c)]).filter(q=>q[1])}
  /* 備註統計：[{t 講到什麼, n 幾處, W:[{s 寫法, L:[{x, p 哪一種備註}…]}]}]，講到的地方多的在前，其他放最後。每一個字剛好在一個地方。
   * of＝只算哪幾種備註、dup(x,p,i)＝這一句（第幾句）是不是跟清單寫的一樣，是的話那一筆記 dup */
  function topics(X,of=()=>true,dup=()=>false){const m=new Map();for(const x of X)for(const [p,,t] of notes(x))if(of(p))says(t).forEach((s,i)=>{for(const [k,c] of cutTopic(s)){if(!m.has(k))m.set(k,new Map());const g=m.get(k),z=norm(c),e=g.get(z)||{s:flat(c),L:[]};if(!e.L.some(q=>q.x===x))e.L.push({x,p,dup:!!dup(x,p,i)});g.set(z,e)}});
    return [...m].map(([t,g])=>{const W=[...g.values()].sort((a,b)=>b.L.length-a.L.length);return {t,n:new Set(W.flatMap(w=>w.L.map(q=>q.x))).size,W}}).sort((a,b)=>(a.t===ELSE)-(b.t===ELSE)||b.n-a.n)}

  /* ---------- 機櫃層板 ----------
   * 使用者要單獨統計，還要分得出是哪一座機櫃。寫法很自由（改用隔壁機櫃，需新增層板），只看字、不猜：看不出是哪一座就說沒寫。
   * need＝這一段有沒有說要新增（c 是 ISS 切好的一段）、pcs＝寫了幾片、where＝在哪裡 */
  const shelf=(()=>{const LAY='層[板版]',CNT='[\\d一二兩三四五六七八九十]',ADD='新增|增設|增加|增做|加裝|加設|加做|加購|添購|購買|採購|另購|裝設|安裝|設置|另設|另加|另做|另裝|補上?|買|訂做?|做|裝|加|添|墊',
      NOT=new RegExp(`(?:不用|不必|不需要?|不須|免|無須|無需|毋須|不要|暫不|沒必要)[^,]{0,6}${LAY}|${LAY}[^,]{0,4}(?:不用|不必|不需要?|免|無須|無需|夠用|足夠|已經?[有夠裝加做放]|(?:裝|加|做)(?:好|過|完|了))|(?:已經?|剛剛?)[有裝加做放][^,]{0,4}${LAY}`),
      HAD=new RegExp(`(?:原本|原有|原來|既有|現有|沿用|本來|舊有)[^,]{0,4}${LAY}|${LAY}[^,]{0,2}(?:沿用|照舊|不動)`),
      NEED=new RegExp(`(?:${ADD})(?![在於到進])[^,在於放]{0,8}${LAY}|(?:要|需要?|得|應該?|建議|請|缺少?|沒有?|無|少了?)(?:有|再|多|另外?|額外|先|用|換)*(?:${CNT}+)?(?:片|塊|個|組|張)?(?:的|機櫃|用)*${LAY}|${LAY}(?![上下內裡面旁])[^,上下內裡]{0,6}(?:(?:${ADD}|自備|準備)(?:$|${CNT})|不夠|不足|太[小少短窄]|重做|更?換|損|破|壞|斷|變形|鏽)|(?:更換|換新?|重做)的?(?:機櫃)?${LAY}`),
      /* 清單一樣只寫數量的：層板*2、層板兩片 */QTY=new RegExp(`^(?:機櫃)?${LAY}(?:[x×*]${CNT}{1,2}(?:片|塊|個|組|張)?|${CNT}{1,2}(?:片|塊|個|組|張))$|^${CNT}{1,2}(?:片|塊|個|組|張)(?:機櫃)?${LAY}$`),
      need=c=>/層[板版]/.test(c)&&!NOT.test(c)&&(!HAD.test(c)||/壞|破|斷|變形|鏽|不[夠足]|太[小少短窄]|要換|更換/.test(c))&&(NEED.test(c)||QTY.test(c));
    /* 幾片：寫了才算，沒寫是 0。「2U 層板」「第 2 層加層板」不是片數 */
    const CN={一:1,二:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10},NUMS='(\\d{1,2}|[一二兩三四五六七八九十])',PCS=new RegExp(`${NUMS}(?:片|塊|個|組|張|層(?![板版]))(?:的|機櫃)*${LAY}|${LAY}[^,\\d一二兩三四五六七八九十]{0,4}${NUMS}(?:片|塊|個|組|張)|${LAY}[x×*](\\d{1,2})(?![\\du])`),ONLY=new RegExp(`^(?:${LAY})?(?:要|需要?|共|約|大約|新增|增加|再|多|加|各)*${NUMS}片$`);
    const pcs=s=>{const C=norm(s).split(/[,、;:。.()\n]+/),m=C.map(c=>need(c)&&c.match(PCS)).find(Boolean)||C.map(c=>c.match(ONLY)).find(Boolean),v=m&&(m[1]||m[2]||m[3]);return v?CN[v]||+v:0};
    /* 機櫃的名稱＝「櫃」往前，到前一個動詞為止（改用、放在、移至…）。單字的動詞要小心：備用機櫃、放大器機櫃、接線機櫃的字是名稱 */
    const VERB=/^.*(?:使用|改用|利用|採用|借用|沿用|選用|放置[在於到]?|放(?!大|送|射)[在到於至進入]?|擺[在到於放]+|裝[在到於進]|安裝[在於到]?|裝設[在於到]?|設置[在於到]?|設[在於]|架設?[在於]|移[到至入往置]|搬[到至進]|改[到在至]|置於|位於|在|於|與|跟|新增|增設|增加|加裝|加設|請|把|將|需要|需|另[設購做加]|加購|添購|購買|拆除|清空|清出|騰出|整理|線(?:要|可以?|會)?(?:走|經過?|穿過?|接到?|由|從|到|沿著?)|(?:^|先|要|可|以|想|會|擬|就|直接|也|都|主機|電瓶|面板)用)/,
      LEAD=/^(?:[該此本]?所(?:內|方|裡)?的?|[該此本](?:單位|處)的?|單位的?|的|之|該|此|這|那|其|要|先|再|另|也|都|就|[在於到至進]|[一1]?[座個組])+/,PRE=/^(?:現有|既有|原有|原本|原來|目前)的?/,
      /* 沒有名字的：機櫃、兩座機櫃、新機櫃 */NO=/^(?:[\d一二兩三四五]+[座個組臺]|[各每][一1]?[座個組]?)?(?:新的?|小|大|舊|整)?(?:機|立|鐵)?櫃子?$/,ELEC=/配電櫃|開關櫃|電[錶表]櫃|貨櫃|冰櫃|鞋櫃/,
      FRESH=/(?:新增|新設|增設|另[設購做]|加購|添購|購買|加裝)(?:[一1]?[座個組])?(?:機|立)櫃(?:和|與|跟|及|以及|並|加)/,
      /* 說的是舊位置、放不下的那一座 */OLD=/(?:原本|原來|以前|之前|目前|現在|現)的?(?:主機|位置|機器)?(?:是|放|在|裝|擺|使用|用|置)|舊|拆|移出|搬走|搬離|不[用放能行]|無法|沒辦法|沒有?(?:空間|位置|地方)|放不下|滿了?$|已滿/,MAIN=/主機|無線電|放|擺|使用|改用|利用|移|搬/,
      /* 在講別的東西經過、接到哪一座，不是層板要裝的那一座 */SIDE=/饋線|同軸|天線|接地|線槽|插座|延長線|[迴回]路|電線|網路線|光纖|鑰匙|申請|冷氣/;
    const names=c=>{const o=[];for(const m of c.matchAll(/[^櫃]*櫃子?/g)){if(ELEC.test(m[0]))continue;let n=m[0].replace(/^[內裡中上下]?(?:的|和|與|跟|及|、)?/,'').replace(/層[板版]/g,'').replace(VERB,'').replace(LEAD,'').trim();const z=n.replace(PRE,'');if(z&&!NO.test(z))n=z;if(n&&!NO.test(n)&&[...n].length<=20&&!o.includes(n))o.push(n)}return o};
    /* 沒有寫機櫃、但是寫了地方：值班臺桌下新增層板、層板裝在牆上 */
    const PLACE=/(?:桌[下上面子]|旁邊?|[上下前後左右]方|[內裡]|室|房|廳|樓|牆[上面壁]?|角落?|[左右前後內外]側|[左右]邊|架上?|間|地面|地上)$/,
      spot=c=>{const ok=s=>{s=s.replace(/^(?:主機|面板|電瓶)?(?:(?:放置|放|擺放?|裝設?|設置?|架設?)[在於到至]?|[在於到至])/,'').replace(/^(?:的|該|此|這|那|其)+/,'').replace(/(?:要|需要?|得|應該?|建議|請|再|另外?|額外|先|可以?|必須|處)+$/,'').trim();return s&&[...s].length<=16&&PLACE.test(s)&&!/^(?:機|立)?櫃|^[內裡上下旁]/.test(s)?s:''},m=c.match(new RegExp(`^(.+?)(?:${ADD}|缺少?|沒有?|無|要|需).*?${LAY}`)),a=m&&ok(m[1]);if(a)return a;const n=c.match(new RegExp(`${LAY}.*?[在於到至](.+)$`));return n?ok(n[1]):''};
    const split=s=>String(s??'').normalize('NFKC').replace(/[^\S\n]+/g,(m,i,t)=>/[^\x00-\x7f]/.test((t[i-1]||'')+(t[i+m.length]||''))?'':' ').split(/[,，、;；。.．!！?？\n()（）:：]+/).map(q=>q.trim()).filter(Boolean);
    /* L＝幾段字，照順序找，前面找到就不看後面：[說要加層板的那一句, 同一則的其他句, 主機放在哪裡]。一座一座的名稱（可能不只一座）；看不出來是空的。
     * 同一段寫了三座以上、又沒說是哪一座，就當作沒寫 */
    function where(L){for(const s of L){const C=split(s),A=C.filter(c=>/層[板版]/.test(c));
        for(const c of A){const o=names(c);/* 「監視機櫃、雷達機櫃各加一片」：前面只有名稱的也算 */if(o.length)for(let i=C.indexOf(c)-1;i>=0;i--){const q=names(C[i]);if(q.length!==1||q[0]!==C[i])break;if(!o.includes(q[0]))o.unshift(q[0])}if(o.length)return o}
        for(const c of A){const t=FRESH.test(c)?'新增的機櫃':spot(c);if(t)return [t]}
        let B=C.filter(c=>!A.includes(c)&&names(c).length&&(!SIDE.test(c)||/主機|無線電/.test(c)));if(!B.length)continue;for(const f of [c=>!OLD.test(c),c=>MAIN.test(c)]){const q=B.filter(f);if(q.length)B=q}const o=[...new Set(B.flatMap(names))];if(o.length<3)return o}return []}
    return {need,pcs,names,where}})();

  /* ---------- 一項一項統計 ---------- */
  /* 選單上的單位也寫出來（往上 3 層樓）；旁邊已經寫了是哪一格的，單位前面的字不用再寫一次（3 層樓）。數字和 m 中間用不斷行的空白，不然「長 26」後面就換行，m 掉到下一行 */
  const fill=(u,v)=>u?u.replace(/# (?=m$)/,'#\u00a0').replace('#',v):String(v),unit=(f,v)=>fill(f.u,v),bare=(f,v)=>fill(f.u&&f.u.replace(/^.*?#/,'#'),v),val=(x,f)=>{const v=RADIO.get(x,f.p);return v==null?'':flat(v)};
  /* 線材：½、1／2 都算 1/2，合計時才會加在一起 */
  const cab=x=>String(x.fdr.type||'').normalize('NFKC').replace(/\u2044/g,'/').replace(/\s+/g,' ').trim();
  /* 饋線：每一種線幾處、共幾公尺。沒填長度的要講（no），不可以當成 0。回傳 [{c 線材, L 哪幾臺, m, no}]，沒填線材的放最後 */
  function cables(X){const m=new Map();for(const x of X){const c=cab(x),e=m.get(c)||{c,L:[],m:0,no:0};e.L.push(x);if(x.fdr.len>0)e.m+=x.fdr.len;else e.no++;m.set(c,e)}
    return [...m.values()].sort((a,b)=>!a.c-!b.c||b.L.length-a.L.length||(a.c<b.c?-1:1)).map(e=>({...e,m:Math.round(e.m*10)/10}))}
  const wireName=e=>e.c?`${e.c} 饋線`:'還沒選線材的',wireNo=e=>e.no?`（${e.no===e.L.length?'長度還沒填':`${e.no} 處長度還沒填`}）`:'',wired=x=>!!cab(x)||x.fdr.len>0;
  /* 一格有幾種寫法：[{s 寫法, L 哪幾臺}]，用得多的在前。一樣意思不同字的不幫忙合（那是「整理資料 → 用詞」的事），只有空白、全形半形這種差別才算同一種 */
  function words(X,f){const m=new Map();for(const x of X){const v=val(x,f);if(!v)continue;const k=norm(v).replace(/[。，、,.；;]+$/,'')||norm(v),e=m.get(k)||{L:[],s:new Map()};e.L.push(x);e.s.set(v,(e.s.get(v)||0)+1);m.set(k,e)}
    return [...m.values()].map(e=>({s:bare(f,[...e.s].sort((a,b)=>b[1]-a[1])[0][0]),L:e.L})).sort((a,b)=>b.L.length-a.L.length)}
  /* 沒寫的：[[原因, 哪幾臺]…]。標過原因的寫原因，其他的是「還沒寫」 */
  function blank(X,f){const m=new Map();for(const x of X)if(!RADIO.filled(x,f.p)){const w=RADIO.naText(x,f.p)||'還沒寫';m.set(w,[...(m.get(w)||[]),x])}return [...m].sort((a,b)=>(a[0]==='還沒寫')-(b[0]==='還沒寫'))}
  /* X＝同一種設備、已經會勘的。每一項 {k, s 簡稱, n 名稱, all 幾處, got 有寫的幾處, F:[{f 哪一格, W 寫法, no 沒寫的}]}。
   * 補充的那幾格（怎麼固定、往上幾層樓…）一處都沒寫就不列，也不算漏填；線材和長度合在一起算，一處一處的長度列出來沒有意義 */
  function items(X){if(!X.length)return [];return RADIO.stepsOf(X[0]).map(q=>{const F=q.f.filter(f=>f.p!=='fdr.len').map((f,i)=>f.p==='fdr.type'?{f,W:cables(X.filter(wired)).map(e=>({s:`${wireName(e)}${e.m?`，共 ${e.m}\u00a0m`:''}${wireNo(e)}`,L:e.L})),no:blank(X.filter(x=>!wired(x)),f)}:{f,W:words(X,f),no:!i||q.all?blank(X,f):[]});
    return {k:q.k,s:q.s,n:q.n,all:X.length,got:X.filter(x=>q.f.some(f=>RADIO.filled(x,f.p))).length,F:F.filter((e,i)=>!i||q.all||e.W.length)}})}
  /* 一種設備一組，照登記的順序 */
  const kinds=X=>Object.keys(RADIO.KIND).map(kind=>({kind,X:X.filter(x=>x.kind===kind)})).filter(g=>g.X.length).map(g=>({...g,I:items(g.X)}));
  /* 一臺寫了哪些：[[簡稱, 內容]…]。沒寫的不列；標了原因的寫原因 */
  function brief(x){return RADIO.stepsOf(x).map(q=>[q.s,q.f.map((f,i)=>{const v=val(x,f);return v?f.p==='fdr.type'&&norm(val(x,q.f[0])).includes(norm(v))?'':unit(f,v):i?'':RADIO.naText(x,f.p)}).filter(Boolean).join('，')]).filter(q=>q[1])}
  /* 每個單位幾臺、會勘了幾臺、幾件問題、幾處有備註。S＝ISS.sum 的結果。s＝手機上寫的名稱：都是同一個分署的話，前面那一段不用每一列都寫。由北到南時，單位照最北邊的那一處排 */
  function units(S){const G=RADIO.group(S.X);if(S.ns){const at=new Map(S.X.map((x,i)=>[x,i]));for(const g of G)g.list.sort((a,b)=>at.get(a)-at.get(b));G.sort((a,b)=>at.get(a.list[0])-at.get(b.list[0]))}const one=new Set(G.map(g=>g.br)).size===1;return G.map(g=>{const has=new Set(g.list),O=S.open.filter(q=>has.has(q.x));return {label:g.label,s:one&&g.grp||g.label,L:g.list,all:g.list.length,done:g.list.filter(x=>!S.todo.includes(x)).length,bad:new Set(O.map(q=>q.x)).size,n:ISS.many(O),memo:g.list.filter(x=>notes(x).length).length}})}
  return {norm,flat,mine,notes,says,unno,drop,priv,cutTopic,topics,shelf,unit,cab,cables,wireName,wireNo,words,items,kinds,brief,units}})();
/*@@PURE-END*/

/* ================= 畫面：彙整頁的「統計」「備註」「講稿」 =================
 * 統計的每一列點開都是哪些地點，再點一下到那個地點的那一格；只有一處的直接寫地點，少點一下 */
/* 「這些數字怎麼算的」。算法改了，這裡和 docs/features.md 要一起改 */
const PSHOW=['一臺設備算一處。同一個安檢所裝兩臺，是一個地點、兩處。','會勘清單有寫任何一項，或有寫會勘備註，就算已經會勘。','問題有三個來源：會勘清單、備註裡寫到「重拉」「延長線」「損壞」「鏽蝕」這類的會自動抓出來，還有自己按「＋」記的。寫「已更換」「不用換」的不會算。','同一個地點的同一種問題算一件。已解決、不列入的不算在裡面，放在「問題」最下面。','逾期＝過了預計完成的日期，還沒標成「已解決」。同一件事合在一起的，照先到的那一天算。','備註跟清單、或兩種備註寫的是同一件事，報告和講稿只講一次。整句都找得到才算重複，多寫了別的就照樣放。','每一項的寫法照你寫的字分。只差空白、標點的算同一種；意思一樣、字不一樣的會分開列。點項目名稱進去，按「統一寫法」就可以改成一樣。','機櫃層板另外統計：會勘清單、備註、自己記的問題寫到要新增層板的，一臺設備算一處，已解決的不算。是哪一座機櫃，先看寫到層板的那一句，沒寫再看同一則的其他句、主機放在哪裡；都看不出來的放在「沒寫是哪一座機櫃」。','備註照講到什麼分（機櫃層板、電源插座、饋線、天線…），看不出來的放「其他」，每一個字都會在裡面。一處講到好幾項的，每一項都算。','每一項只統計已經會勘的，還沒會勘的列在最下面。','平面圖、照片、設備資料（序號、電瓶日期這些）沒有算進來。'];
const psTo=(x,k)=>`data-act="pbAt" data-s="${x.id}" data-k="${k}"`;
/* 一列。id＝記住開合用的、t 內容、s 小字、n 右邊的數字、w 橫條多長（0～1，不給就沒有橫條）、C 哪些地點 [[按鈕屬性, 名稱]…]。t、s 傳進來之前要先 esc */
function psRow({C,...q}){return C.length===1?`<button class="psr ${q.c||''}" ${C[0][0]}>${psHead({...q,at:C[0][1]})}</button>`:psBox({...q,h:`<div class="chips">${C.map(([a,l])=>`<button class="chip" ${a}>${esc(l)} ›</button>`).join('')}</div>`})}
const psHead=({t,at='',s='',n,w})=>`<span>${t}${at?`<small>${esc(at)}</small>`:''}${s?`<small>${s}</small>`:''}</span><b>${n}</b>${w==null?'':`<i style="width:${Math.max(1.5,Math.round(w*1000)/10)}%"></i>`}`;
/* 點開的不是地點按鈕時用這個：h＝打開以後的內容 */
const psBox=({id,c='',h,...q})=>`<details class="psr ${c}" data-sec="${esc(id)}"${isOpen(id,false)?' open':''}><summary>${psHead(q)}</summary>${h}</details>`;
/* 這種寫法算成哪幾種問題。T：問題 → 哪幾臺、n＝一共幾處（不是每一處都算時，要寫有幾處） */
const psHit=(T,n)=>T.size?`算成問題：${esc([...T].map(([t,s])=>t+(s.size<n?`（${s.size} 處）`:'')).join('、'))}`:'';
/* 一個會勘項目一張卡：一格一格列出每一種寫法幾處；寫法很多時先列前 5 種。算成問題的寫是哪一個問題 */
function psItem(S,kind,q){const box=q.F.map(({f,W,no})=>{const id=`ps${kind}.${f.p}.`,to=L=>L.map(x=>[psTo(x,q.k),S.nm.get(x.id)]),row=w=>{const T=new Map();for(const p of [...S.open,...S.ok])if(p.p===f.p&&w.L.includes(p.x))T.set(p.t,(T.get(p.t)||new Set()).add(p.x));return psRow({id:id+w.s,t:esc(w.s),s:psHit(T,w.L.length),n:`${w.L.length} 處`,w:w.L.length/q.all,C:to(w.L)})},R=W.map(row),n=R.length>7?5:R.length;
    return `${q.F.length>1?`<p class="psf">${esc(f.l)}</p>`:''}${R.slice(0,n).join('')}${R.length>n?`<details class="psr psm" data-sec="${id}+"${isOpen(id+'+',false)?' open':''}><summary><span>另外 ${R.length-n} 種寫法</span><b></b></summary>${R.slice(n).join('')}</details>`:''}${no.map(([t,L])=>psRow({id:id+'-'+t,t,n:`${L.length} 處`,C:to(L),c:'no'})).join('')}`}).join('');
  return `<div class="panel psl"><button class="pbh pbu" data-act="psLook" data-kind="${kind}" data-k="${q.k}"><b>${esc(q.n)}</b><span>${q.got?`${q.got}／${q.all} 處有寫`:'都還沒寫'}　<i aria-hidden="true">›</i></span></button>${q.got?box:''}</div>`}
/* 每個單位一列，欄位對齊；點開是那個單位的地點，寫著各有幾件 */
function psUnits(S,U){const has=x=>{const n=ISS.many(S.open.filter(q=>q.x===x));return S.todo.includes(x)?'（還沒會勘）':n?`（${n} 件）`:''},row=(a,b,c,d)=>`<span>${a}</span><b>${b}</b><b>${c}</b><b>${d}</b>`;
  return `<div class="panel psl psu"><p>${row('單位','已會勘','問題','備註')}</p>${U.map(u=>{const id='psu.'+u.label;return `<details class="psr" data-sec="${esc(id)}"${isOpen(id,false)?' open':''}><summary>${row(esc(u.s),`${u.done}／${u.all}`,u.n||'—',u.memo||'—')}</summary><div class="chips">${u.L.map(x=>`<button class="chip" data-act="pbSv" data-s="${x.id}">${esc(S.nm.get(x.id)+has(x))} ›</button>`).join('')}</div></details>`}).join('')}<p>${row('合計',`${S.done.length}／${S.X.length}`,S.n||'—',S.memo.length||'—')}</p></div>`}
/* 誰負責什麼：逾期的放最上面；再來一個人（單位）一列，加上還沒決定的，就是全部的件數。點開是哪幾件，先到期的在前，右邊的 ✏️ 改進度 */
function psPlan(S){const P=ISS.plan(S,today());if(!P)return '';const top=P.J.length,row=(id,t,L,c='',x='')=>{const d=L.map(j=>j.due).filter(Boolean).sort()[0];return psBox({id:'psw.'+id,t,s:d?`最早 ${esc(ISS.day(d,today()))}到期`:'',n:`${L.length} 件`,w:L.length/top,c,h:L.map(j=>pbAtRow(j.q,`${j.at}　${j.t}`)).join('')+x})};
  return `<h2>誰負責、哪天完成</h2><div class="panel psl">${P.late.length?row('!','<span class="st hi">逾期</span>過了預計完成的日期',P.late):''}${P.who.map(({w,L})=>row('='+w,esc(w),L,'',/* 兩筆合成一件、各有人負責的那一列，沒有這個名稱可以改 */L.some(j=>j.L.some(q=>q.who===w))?`<div class="pbf"><button class="chip" data-act="pbWhoRe" data-w="${esc(w)}">✏️ 改名稱</button></div>`:'')).join('')}${P.none.length?row('?','還沒決定誰負責',P.none,'no'):''}</div>`}
/* 機櫃層板：一座機櫃一列，點開是哪幾處、原本怎麼寫的，右邊的 ✏️ 可以補寫是哪一座。寫到層板但沒算進來的也列，看得出來有沒有漏 */
function psShelf(S){const K=ISS.shelf(S);if(!K)return '';const top=Math.max(1,...K.rows.map(r=>r.L.length)),one=r=>r.k&&r.L.length===1,pcs=r=>r.pcs?`寫明 ${r.pcs} 片`:'',sum=L=>L.reduce((a,d)=>a+d.n,0);
  return `<h2 id="psk">機櫃層板統計（${K.n?`要新增 ${K.n} 處`:'沒有要新增的'}）</h2><div class="panel psl pst">${K.rows.map(r=>{const q={id:'psk.'+r.k,t:esc(r.t),n:`${r.L.length} 處`,w:r.L.length/top,c:r.k?'':'no'};
      return one(r)?psRow({...q,s:esc(ISS.told(r.L[0].q))||pcs(r),C:[[pbTo(r.L[0].q),ISS.spotOf(r.L[0])]]}):psBox({...q,s:pcs(r),h:r.L.map(p=>pbAtRow(p.q,ISS.spotOf(p))).join('')+(r.k?'':'<p class="psf">按 ✏️，在「現場狀況」寫上是哪一座機櫃，就會排到那一列。</p>')})}).join('')}
    ${K.ok.length?psRow({id:'psk.ok',t:'已解決',n:`${K.ok.length} 處`,c:'no',C:K.ok.map(p=>[pbTo(p.q),p.at])}):''}${K.draw.length?psRow({id:'psk.rk',t:'站臺的機櫃圖已經排了',n:`${sum(K.draw)} 片`,c:'no',C:K.draw.map(d=>[psTo(d.x,'srack'),`${d.at}（${d.t}）`])}):''}
    ${K.rest.length?psBox({id:'psk.-',t:'寫到層板，沒有算的',n:`${K.rest.length} 處`,c:'no',h:`${K.rest.map(p=>`<button class="pbr" ${psTo(p.x,p.p)}><span>${esc(p.at)}<small>${esc(p.s)}</small></span><i aria-hidden="true">›</i></button>`).join('')}<p class="psf">看起來是原本就有、不用加的。其實要新增的，寫成「需新增層板」就會算進去。</p>`}):''}</div>${K.pcs&&K.no?`<p class="note">寫明的一共 ${K.pcs} 片，另外 ${K.no} 處沒寫幾片。</p>`:''}`}
/* 備註講到什麼：一項一列，點開是每一種寫法、哪幾處寫的，再點就到那一則備註 */
function psTopics(S){const T=ISS.topics(S);if(!T.length)return '';const top=Math.max(...T.map(t=>t.n)),Q=[...S.open,...S.ok];
  const row=(id,w,o={})=>{const H=new Map();for(const {x,p} of w.L)for(const q of ISS.about(x,p,w.s,Q))H.set(q.t,(H.get(q.t)||new Set()).add(x));const d=w.L.filter(q=>q.dup).length,say=[psHit(H,w.L.length),d&&`清單上也這樣寫${d<w.L.length?`（${d} 處）`:''}`].filter(Boolean).join('<br>');
    return psRow({id,t:esc(w.s),n:`${w.L.length} 處`,C:w.L.map(({x,p})=>[psTo(x,p),S.nm.get(x.id)+(p==='note'?'（設備備註）':'')]),...o,s:[o.s,say].filter(Boolean).join('<br>')})};
  return `<h2>備註統計（${S.memo.length} 處有寫）</h2><div class="panel psl pst">${T.map(({t,n,W})=>{const id='pst.'+t,q={t:esc(t),w:n/top};
    return W.length===1?row(id,W[0],{...q,s:esc(W[0].s)}):psBox({...q,id,n:`${n} 處`,s:`${esc(W[0].s)}<br>等 ${W.length} 種寫法`,h:W.map(w=>row(`${id}.${STAT.norm(w.s)}`,w)).join('')})}).join('')}</div>`}
function psStat({S}){const G=STAT.kinds(S.done),U=STAT.units(S),top=S.groups.length?Math.max(...S.groups.map(g=>g.n)):0;
  return `<details class="panel" data-sec="pshow"${isOpen('pshow',false)?' open':''}><summary>這些數字怎麼算的</summary><ul class="psh">${PSHOW.map(t=>`<li>${t}</li>`).join('')}</ul></details>
    ${S.groups.length?`<h2>問題（${S.groups.length} 種、${S.n} 件）</h2><div class="panel psl">${S.groups.map(g=>psRow({id:'psq.'+g.key,t:`${g.hi?'<span class="st hi">急</span>':''}${esc(g.t)}`,n:`${g.n} 件`,w:g.n/top,C:g.L.map(q=>[pbTo(q),q.at])})).join('')}</div>`:''}
    ${psShelf(S)}${psTopics(S)}${psPlan(S)}${U.length>1?`<h2>各單位</h2>${psUnits(S,U)}`:''}
    ${G.map(g=>`<h2>${G.length>1?RADIO.KIND[g.kind].n+'：':''}每一項怎麼寫（${g.X.length} 處）</h2>${g.I.map(q=>psItem(S,g.kind,q)).join('')}`).join('')||'<p class="empty">還沒有會勘內容可以統計。<br>到各地點的「會勘」填清單，這裡會自動整理。</p>'}
    ${pbMore('todo',`還沒會勘（${S.todo.length}）`,S.todo.map(x=>`<button class="pbr" data-act="pbSv" data-s="${x.id}"><span>${esc(S.nm.get(x.id))}</span><i aria-hidden="true">›</i></button>`).join(''))}`}
/* 這一臺的備註有哪幾句跟清單重複 */
/* 重複的是哪幾句。設備備註在另一個分頁，要講，不然按了拿掉看不出動到哪裡 */
const psSaid=D=>[['sv.note',''],['note','設備備註的']].map(([p,w])=>{const L=D.filter(d=>d.p===p);return L.length?w+L.map(d=>`「${d.s}」`).join(''):''}).filter(Boolean).join('、'),psTwice=(D=[])=>D.length?`<p class="psf">已經寫過了，只講一次：${esc(psSaid(D))}</p>`:'';
/* 一個地點一張卡，備註整段看得到。從備註看出來的問題寫在下面：沒抓到、抓錯了，使用者才知道要自己記或拿掉 */
function psNotes(S){const no=S.X.filter(x=>!S.memo.includes(x)),app=x=>x.note.trim()&&STAT.mine(x.note)!==x.note.trim(),n=[...S.dup.values()].reduce((a,D)=>a+D.length,0);
  return `<p class="note">${S.memo.length?'備註會放進報告和講稿。寫到「損壞」「重拉」「漏水」這類的會自動算成問題，沒抓到的按「＋ 記一個問題」。':'還沒有寫備註。'}</p>
    ${n?`<div class="panel pad stack" style="margin-bottom:10px"><b>備註有 ${n} 句重複</b><p class="note" style="margin:0">清單或另一則備註已經寫過了。報告和講稿只會講一次，不改也沒關係；想讓備註乾淨一點，可以一次拿掉。</p><button class="b" data-act="psDup">從備註拿掉這 ${n} 句</button></div>`:''}
    ${S.memo.map(x=>{const T=[...new Set([...S.open,...S.ok].filter(q=>q.x===x&&ISS.noted(q)).map(q=>q.t))];return `<div class="panel pbp"><button class="pbh pbu" data-act="pbSv" data-s="${x.id}"><b>${esc(S.nm.get(x.id))}</b><span><i aria-hidden="true">›</i></span></button>${pbNote(x)}${T.length?`<p class="psf">算成問題：${esc(T.join('、'))}</p>`:''}${psTwice(S.dup.get(x.id))}${app(x)?'<p class="psf">整理資料時 App 自己記下來的字不列在這裡，也不會放進報告。</p>':''}<div class="pbf">${pbPlus(x)}</div></div>`}).join('')}
    ${pbMore('memo',`沒有寫備註的（${no.length}）`,no.map(x=>`<button class="pbr" ${psTo(x,'sv.note')}><span>${esc(S.nm.get(x.id))}</span><i aria-hidden="true">›</i></button>`).join(''))}`}
/* 一分鐘唸 200 個字：唸給長官聽、看著稿子講的速度，標點不算 */
function psTalk(S){if(!ISS.any(S))return '<p class="empty">還沒有內容可以講。先到各地點填會勘清單或備註。</p>';const P=ISS.talk(S,{brief:PB.brief,date:today()}),n=P.reduce((a,p)=>a+(p.b+p.s).replace(/[\s，。、；：「」（）]/g,'').length,0),pv=PB.brief?'':pbPriv(S,'all');
  return `<select data-pbs="brief" aria-label="講多少" style="margin-bottom:10px">${kOpt([['','完整：問題、每一項的作法、備註'],['1','只講重點：問題、要上級協助的']],PB.brief)}</select>
    <p class="note">共 ${n} 個字，照一分鐘 200 個字唸，大約 ${Math.max(1,Math.round(n/200))} 分鐘。</p>
    <div class="two shg" style="margin-bottom:10px"><button class="b" data-act="shPlay">▶ 播放簡報</button>${SH.i?`<button class="b" data-act="shPlay" data-i="${SH.i}">接著放第 ${SH.i+1} 頁</button>`:''}</div>
    <p class="note">一頁一頁放給大家看，下面是那一頁的講稿。要 PowerPoint 檔，按最下面的「匯出報告」。</p>${pv?`<p class="warn">⚠ ${esc(pv)}</p>`:''}
    <div class="panel pad pbt">${P.map(p=>`<p><b>${esc(p.b)}</b>${esc(p.s)}</p>`).join('')}</div><p class="note">照現在的內容自動寫的。想改字，先按「複製講稿」，貼到備忘錄再改。</p>`}
/* 會勘頁，備註那一格的下面：哪幾句清單或另一則備註已經寫過了。剛拿掉的可以在這裡復原 */
function psMemo(x){const D=ISS.dups(x,pbList(x)),c=tdLast(),un=c&&c.st.length===1&&c.st[0][1]&&c.st[0][1].id===x.id;
  return D.length?`<p class="note">已經寫過了，報告和講稿只講一次：${esc(psSaid(D))}</p><button class="chip" data-act="psCut" data-s="${x.id}">從備註拿掉</button>`:un?`<p class="note">剛剛：${esc(c.msg)}</p>${tdUn()}`:''}
const PSNO='存不進去，備註都還在：請關閉 App 重開後再試';
/* 項目名稱：一次看每一處的寫法和照片，也在那裡改 */
Object.assign(ACT,{
  /* 負責的名稱寫得不一樣的改成同一個：這個名稱的每一件一起改，跟別的一樣就合在一起 */
  async pbWhoRe(b){if(!pbOk())return;const w=b.dataset.w,t=await kAsk('改成什麼名稱？',w,{max:ISS.LEN.who,note:`「${w}」負責的每一件都會一起改。`});if(!t||t===w)return;
    const now=rNow(),is=pbAll().flatMap(x=>pbList(x).filter(q=>q.who===w).map(q=>[pbGet(x.id,q.id)||null,ISS.edit(x,q,{who:t},now)]));if(!is.length)return soRender();
    if(await tdDo({is},`「${w}」改成「${t}」`)){soRender();toast(`${is.length} 件改成「${t}」`)}else toast('存不進去，都還是原來的名稱：請關閉 App 重開後再試')},
  psLook(b){LK.kind=b.dataset.kind;LK.k=b.dataset.k;go('look')},
  /* 從備註拿掉重複的。一臺的：字就在按鈕上面，按了直接拿掉，同一個地方可以復原 */
  async psCut(b){const x=radio.st.find(q=>q.id===b.dataset.s),D=x?ISS.dups(x,pbList(x)):[];if(!D.length)return soRender();if(await tdDo({st:[[x,ISS.undup(x,D,rNow())]]},`從備註拿掉 ${D.length} 句`))soRender();else toast(PSNO)},
  /* 全部的：先列出是哪幾句，拿掉以後也可以復原 */
  async psDup(){const {S}=pbScope(),L=S.X.filter(x=>S.dup.has(x.id)),n=L.reduce((a,x)=>a+S.dup.get(x.id).length,0);if(!n)return;
    if(!await choose(`從備註拿掉這 ${n} 句？`,`${L.slice(0,8).map(x=>`${S.nm.get(x.id)}：${psSaid(S.dup.get(x.id))}`).join('\n')}${L.length>8?`\n…一共 ${L.length} 處`:''}\n清單上寫的、其他句都不會動。`,[['1','拿掉','primary']]))return;
    if(!await tdDo({st:L.map(x=>[x,ISS.undup(x,S.dup.get(x.id),rNow())])},`從 ${L.length} 處的備註拿掉 ${n} 句`))return toast(PSNO);soRender();toast(`已拿掉 ${n} 句。要放回來按「復原」`)}});
