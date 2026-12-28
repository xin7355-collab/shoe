/* 整理資料：找重複的、固定臺移到船臺、查漏填、統一用詞。由 tools/build-radio.js 接進無線電大師，要等每一種設備和問題彙整都登記好 */
/*@@PURE-START*/
/* ================= 整理資料（純邏輯） =================
 * 一律回傳新的物件，不改傳進來的：畫面上的「復原」就是把舊的那一份放回去。
 * 不可以默默丟掉使用者打過的字：合併時沒用到的、船臺沒有地方放的，都寫進設備備註（備註不會印在報告裡）。 */
const TIDY=(()=>{
  const {KIND,F,BASE,get,put,filled,naOf}=RADIO,MK={car:CAR,boat:BOAT},clone=o=>JSON.parse(JSON.stringify(o)),/* 換行接成一行：前面已經有標點就不再加逗號 */flat=s=>String(s??'').trim().replace(/([，、。；：,;:])?\s*\n\s*/g,(m,a)=>a||'，'),nk=s=>RADIO.codeKey(RADIO.srt(s)),add=(a,b)=>[a,b].filter(s=>s&&s.trim()).join('\n');
  /* 固定臺和船臺的清單怎麼對：照片、自己記的問題要跟著放到對的那一列。船臺沒有電瓶那一列，放在「電源」；移回來就在「電源插座」 */
  KIND.boat.alias={host:'bhost',panel:'bpanel',ant:'bant',feed:'bfeed',pwr:'bpwr',bat:'bpwr',gnd:'bgnd'};
  KIND.fixed.alias={bhost:'host',bpanel:'panel',bant:'ant',bfeed:'feed',bpwr:'pwr',bgnd:'gnd'};

  /* ---------- 每一種設備畫面上看得到的欄位 ----------
   * 會勘清單的從 steps 來；這裡是「設備資料」那一頁的 [欄位, 名稱, 單位]。那一頁多了欄位，這裡也要補（e2e 會對） */
  const U3=[['unit.br','分署'],['unit.grp','隊／巡防區／中心'],['unit.post','安檢所或位置']],HW=[['sn','主機序號'],['head','操作面板型號'],['installed','安裝日期']],AT=[['addr','設置地點／地址'],['geo.lat','座標']],
    OLD=[['psu.model','電源供應器型號'],['psu.sn','電源供應器序號'],['bat.brand','電瓶廠牌'],['bat.model','電瓶型號'],['bat.type','電瓶種類'],['bat.vNom','電瓶額定電壓','V'],['bat.ah','電瓶額定容量','Ah'],['bat.installed','電瓶安裝日期'],['ant.type','天線型式'],['ant.h','天線高度','m'],['ant.brand','天線廠牌'],['ant.model','天線型號'],['freqs','核定頻率']],
    INFO={fixed:[...U3,['model','設備型號'],...HW,...AT,...OLD],
      car:[['car.type','車種'],['car.plate','車牌號碼'],['car.make','廠牌車型'],...U3,['model','設備型號'],...HW,['car.L','車長','mm'],['car.W','車寬','mm']],
      boat:[['boat.type','船型'],['boat.no','船名或編號'],['boat.port','停靠港'],['boat.hull','船體材質'],...U3,['model','設備型號'],...HW,['boat.L','船長','mm'],['boat.W','船寬','mm']],
      site:[['site.name','站名'],...U3,['model','基地臺型號'],...AT,['installed','安裝日期']]},
    PICK={'bat.type':RADIO.BAT_TYPES,'ant.type':RADIO.ANT_TYPES,'boat.hull':BOAT.HULL};
  /* [{p 欄位, l 名稱, u 單位, q 會勘清單上的那一格}]，照填寫的順序 */
  const fields=kind=>[...KIND[kind].steps.flatMap(s=>s.f.map(q=>({p:q.p,l:`${s.s}：${q.l}`,q}))),{p:'sv.date',l:MK[kind]?'規劃日期':'會勘日期'},...INFO[kind].map(([p,l,u])=>({p,l,u}))];
  const field=(kind,p)=>fields(kind).find(f=>f.p===p);
  /* 怎麼填：s、t 文字，n 數字，d 日期，k 只能從選單選，open 要到那一臺的頁面填（座標、頻率不是一格） */
  const how=p=>p==='freqs'||p==='geo.lat'?'open':MK[p.split('.')[0]]&&p.endsWith('.type')||PICK[p]?'k':F[p][0];
  /* 給人看的內容 */
  function text(x,p){if(p==='unit')return RADIO.unitLabel(x.unit);if(p==='geo.lat')return GEO.text(x.geo);if(p==='freqs')return x.freqs.map(f=>[f.mhz==null?'':f.mhz+' MHz',f.use].filter(Boolean).join(' ')).join('、');
    const v=get(x,p),M=MK[p.split('.')[0]];return v==null?'':M&&p.endsWith('.type')?v?M.T[v].n:'':flat(v)}
  /* 可以選的：[[值, 文字]…]。peers＝也可以抄這幾臺打過的 */
  function options(x,f,peers=[]){const M=MK[f.p.split('.')[0]],sh=v=>f.q&&f.q.u?f.q.u.replace('#',v):String(v);if(M&&f.p.endsWith('.type'))return Object.keys(M.T).map(k=>[k,M.T[k].n]);if(PICK[f.p])return PICK[f.p].map(v=>[v,v]);
    return ['open','d'].includes(how(f.p))?[]:RADIO.picks(peers,f.p,f.q?RADIO.optsOf(x,f.q):[]).map(v=>[String(v),sh(v)])}
  /* 填一格，或標上空著的原因（na）。回傳 {x} 或 {err} */
  function set(x,p,v,na,now){const n=clone(x),M=MK[p.split('.')[0]];if(na)RADIO.naSet(n,p,na);else if(M&&p.endsWith('.type'))M.retype(n,v);else{const r=RADIO.parse(p,v);if(r.err)return r;put(n,p,r.v)}
    if(!na&&!filled(n,p))RADIO.naSet(n,p,'');RADIO.naTidy(n);n.updated=now;return {x:n}}
  /* 這一格的情形：no＝空著也沒說原因、none／ask／skip＝標了原因的、got＝填了的 */
  function gaps(X,p){const o={no:[],none:[],ask:[],skip:[],got:[]};for(const x of X)o[filled(x,p)?'got':naOf(x,p)||'no'].push(x);return o}

  /* ---------- 可能重複的 ----------
   * 固定臺看地點：有沒有寫「安檢所」、臺或台、第一或第 1，都算同一個。安檢所那格空著、或寫的是屋子裡的位置，就看是不是同一隊 */
  const bare=s=>nk(s).replace(/\([^()]*\)$/,'')||nk(s),core=(s,g='')=>{let k=bare(s);const t=nk(g);if(t&&k.startsWith(t)&&k.length>t.length)k=k.slice(t.length);return k.replace(/(?:安檢所|安檢站|安檢|所|站)$/,'')||k};
  const team=u=>nk(u.grp)||nk(u.br),loose=u=>!u.post||RADIO.spot(u.post),pair=(a,b)=>[a.id,b.id].sort().join('|');
  /* 車、船、站臺看車牌、船名、站名；還沒填的才看單位 */
  const IDP={car:['car.plate',/(?!)/],boat:['boat.no',/(?:巡邏艇|巡防艇|快艇|艇|艦|船|號)$/],site:['site.name',/(?:中繼站|中繼臺|基地臺|站臺|站)$/]},own=x=>{const [p,cut]=IDP[x.kind],k=nk(get(x,p)).replace(/[-_.·/]/g,'');return k.replace(cut,'')||k};
  const bucket=(L,key)=>{const m=new Map();for(const x of L){const k=key(x);if(k)m.set(k,[...(m.get(k)||[]),x])}return [...m.values()]};
  function fixedDup(L){const at=L.filter(x=>loose(x.unit)),G=bucket(L.filter(x=>!loose(x.unit)),x=>core(x.unit.post,x.unit.grp));
    for(const T of bucket(at,x=>team(x.unit)||'?')){const known=!!team(T[0].unit),blank=T.some(x=>!x.unit.post);G.push(...(known&&blank?[T]:bucket(T,x=>bare(x.unit.post))))}return G}
  function idDup(L){let G=L.map(x=>[x]);const link=A=>{const hit=G.filter(g=>g.some(x=>A.includes(x)));G=[...G.filter(g=>!hit.includes(g)),hit.flat()]};
    for(const A of bucket(L,own))link(A);for(const A of bucket(L,x=>loose(x.unit)?team(x.unit)&&team(x.unit)+'|'+bare(x.unit.post):core(x.unit.post,x.unit.grp)))if(A.some(x=>!own(x)))link(A);return G}
  /* nd＝使用者說過不是重複的（兩臺一對）。回傳一組一組，每組至少兩臺，照傳進來的順序 */
  function dups(X,nd=[]){const no=new Set(nd),at=new Map(X.map((x,i)=>[x.id,i])),G=[];for(const [k,L] of Object.entries(Object.groupBy?Object.groupBy(X,x=>x.kind):X.reduce((o,x)=>{(o[x.kind]=o[x.kind]||[]).push(x);return o},{})))G.push(...(k==='fixed'?fixedDup(L):idDup(L)));
    return G.filter(g=>g.length>1&&g.some((a,i)=>g.slice(i+1).some(b=>!no.has(pair(a,b))))).map(g=>g.sort((a,b)=>at.get(a.id)-at.get(b.id))).sort((a,b)=>at.get(a[0].id)-at.get(b[0].id))}
  const pairs=L=>L.flatMap((a,i)=>L.slice(i+1).map(b=>pair(a,b)));
  /* 使用者自己填了幾格。編號、單位、型號、日期、座標不算：新增設備、加照片時會自動帶進去 */
  const AUTO=new Set(['model','sv.date','geo.lat']),bulk=x=>fields(x.kind).filter(f=>!f.p.startsWith('unit.')&&!AUTO.has(f.p)&&filled(x,f.p)).length+(x.note.trim()?1:0)+(x.sv.note.trim()?1:0);
  /* 這一組看起來是怎麼回事，給使用者參考。more(x)＝照片、平面圖有幾樣 */
  function hints(L,more=()=>0){const o=[],nm=x=>x.code||'沒有編號的那一筆',SN=L.map(x=>nk(x.sn)).filter(Boolean),N=L.filter(x=>!bulk(x)),E=N.filter(x=>!more(x)),H=N.filter(more),G=new Set(L.map(x=>team(x.unit)).filter(Boolean)),far=L[0].kind==='fixed'&&L.every(x=>loose(x.unit));
    if(far)o.push('只寫到隊，沒有寫安檢所，要看照片才知道是不是同一個地方。');
    if(E.length)o.push(E.length===L.length?'每一筆都還沒填，多半是多打的。':`${E.map(nm).join('、')} 還沒填東西，多半是多打的。`);if(H.length&&N.length<L.length)o.push(`${H.map(nm).join('、')} 只有照片，還沒填內容。`);
    if(SN.length>1)o.push(new Set(SN).size<SN.length?'主機序號一樣，是同一臺。':'主機序號不一樣，應該是兩臺機器。');
    if(L[0].kind==='fixed'){const B=L.filter(x=>ship(x));if(B.length)o.push(`${B.map(nm).join('、')} 看起來是船上的，可以移到船臺。`);if(G.size>1)o.push('隊別寫的不一樣，先確認是不是同一個地方。')}
    if(!o.length)o.push(diff(L).some(r=>r.p!=='code'&&r.p!=='unit')?'每一筆都有內容，先看一下再決定。':'填的內容沒有不一樣的地方，多半是重複輸入。');return o}
  /* 哪幾格寫得不一樣：[{p, l, v 每一臺寫的, i 先選哪一臺的}]。先選前面那一臺的；別臺寫得比較完整（把前面的整句都包進去）就選完整的 */
  function diff(L){return [{p:'code',l:'設備編號'},{p:'unit',l:'單位'},...fields(L[0].kind).filter(f=>!f.p.startsWith('unit.')&&f.p!=='freqs'),{p:'sv.who',l:'會勘人員'}].map(f=>{const v=L.map(x=>text(x,f.p));if(new Set(v.filter(Boolean)).size<2)return null;
      let i=v.findIndex(Boolean);v.forEach((s,j)=>{if(s.length>v[i].length&&nk(s).includes(nk(v[i])))i=j});return {p:f.p,l:f.l,v,i}}).filter(Boolean)}
  /* 站臺的機櫃、鐵塔沒辦法合：兩邊各排各的，U 的位置會疊在一起 */
  const canJoin=kind=>kind!=='site';
  /* 合成一臺。L[0]＝留下的那一臺（id 用它的），pick＝{欄位: 用第幾臺的}。over＝放不下的是哪一格（有的話不可以合併，不然會少字） */
  function join(L,pick,now){const a=L[0],kind=a.kind,x=clone(a),R=diff(L),at=new Map(R.map(r=>[r.p,pick[r.p]??r.i])),lost=L.map(()=>[]);
    const from=p=>{const i=at.get(p)??L.findIndex(y=>p==='unit'?RADIO.unitLabel(y.unit):/* 座標：只填一半的不算，用完整的那一筆 */text(y,p));return i>=0?i:Math.max(0,p==='unit'?0:L.findIndex(y=>filled(y,p)))};
    for(const p of [...BASE,...Object.keys(KIND[kind].F)])if(p!=='note'&&p!=='sv.note')put(x,p,get(L[from(p.startsWith('unit.')?'unit':p==='geo.lng'?'geo.lat':p)],p));
    if(MK[kind])for(const d of MK[kind].DEV){const v=L[from(kind+'.'+d.f)][kind].pos[d.f];if(v)x[kind].pos[d.f]=v;else delete x[kind].pos[d.f]}
    for(const r of R)if(r.p!=='code')r.v.forEach((s,j)=>{if(s&&s!==r.v[at.get(r.p)])lost[j].push(`${r.l}＝${s}`)});
    const fq=new Map();for(const y of L)for(const f of y.freqs)fq.set(f.mhz+'|'+f.use,f);x.freqs=[...fq.values()];
    x.na={};for(const y of L)for(const p of Object.keys(y.na))if(!x.na[p])x.na[p]=y.na[p];
    const all=p=>L.map(y=>get(y,p).trim()).reduce((t,s)=>s&&!t.includes(s)?add(t,s):t,'');x.sv.note=all('sv.note');
    x.note=L.reduce((t,y,j)=>add(t,y.code!==x.code?`〔已和 ${y.code||'沒有編號的那一筆'} 合併${lost[j].length?`。那一筆寫的：${lost[j].join('；')}`:''}〕`:lost[j].length?`〔合併時換掉的：${lost[j].join('；')}〕`:''),all('note'));
    const over=[['設備備註',x.note.length-F.note[1]],['會勘備註',x.sv.note.length-F['sv.note'][1]],['核定頻率',x.freqs.length-50]].filter(q=>q[1]>0)[0];
    const n=RADIO.cleanStation(x,a.id);n.created=L.map(y=>y.created).filter(Boolean).sort()[0]||'';n.updated=now;return {x:n,over:over?over[0]:''}}
  /* 會勘案場（照片、平面圖）合成一個。P＝每一臺的（沒有的是 null）、id＝留下的設備、plan＝平面圖用第幾臺的。沒選到的平面圖留在後面，在平面圖那一頁可以換過來 */
  const planOf=p=>p&&p.items.find(i=>i.type==='floor')||null;
  function joinPj(P,id,plan,uid){let q=null,top=null;P.forEach((p,j)=>{if(!p)return;const own=p.items.map(i=>q&&q.items.some(k=>k.id===i.id)?{...i,id:uid()}:i),f=own.find(i=>i.type==='floor');if(j===plan&&f)top=f.id;q=q?RIN.join(q,{...p,items:own}):{...p,radio:id}});
    if(q&&top)q.items=[...q.items.filter(i=>i.id===top),...q.items.filter(i=>i.id!==top)];return q}
  /* 問題紀錄合成一份。R＝每一臺的紀錄，第一個是留下的那一臺。同一個問題兩邊都改過：選項照比較晚改的，寫過的現場狀況、挑過的照片兩邊都留 */
  function joinRec(R,sid){const m=new Map();for(const r of R.flat()){const a=m.get(r.id);if(!a){m.set(r.id,{...r,sid});continue}
      const [n,o]=(r.updated||'')>(a.updated||'')?[r,a]:[a,r],mine=(q,f)=>q.own.includes(f)&&q[f].trim(),A=mine(a,'d'),B=mine(r,'d'),q={...n,sid,man:a.man||r.man?1:0,off:a.off&&r.off?1:0,own:['d','do'].filter(f=>a.own.includes(f)||r.own.includes(f)),lv:n.lv||o.lv,ask:n.ask||o.ask,cost:n.cost??o.cost,ph:a.ph&&r.ph?[...new Set([...a.ph,...r.ph])]:a.ph||r.ph,created:[a.created,r.created].filter(Boolean).sort()[0]||''};
      q.d=A&&B&&!A.includes(B)?B.includes(A)?B:`${A}；${B}`:A||B||n.d;q.do=mine(n,'do')||mine(o,'do')||n.do;m.set(r.id,q)}
    return [...m.values()].map(r=>ISS.clean(r,sid,r.id)).filter(Boolean)}

  /* ---------- 固定臺移到船臺 ----------
   * id、編號不變，照片、平面圖、問題都還在。固定臺原本填的欄位留在資料裡（畫面上看不到），移回來就跟原來一樣 */
  const MAP=['host','panel','ant','feed','pwr','gnd'],one=v=>flat(v).slice(0,F['boat.host'][1]),TAG='〔從固定臺移過來的〕',BACK='〔從船臺移回來的〕';
  /* 船臺沒有地方放的，寫成一段放進設備備註。電瓶：船臺的「接在哪裡」是電從哪裡來，不是電瓶放哪裡，不可以直接搬過去 */
  function rest(x){const o=[['sv.mast','天線怎麼固定'],['sv.floors','往上幾層樓'],['sv.fh','每層樓高','m'],['fdr.type','饋線種類'],['fdr.len','饋線長度','m'],['sv.bat','電瓶放在哪裡'],...AT,...OLD].filter(q=>filled(x,q[0])).map(([p,l,u])=>`${l}＝${text(x,p)}${u?' '+u:''}`);
    for(const k of MAP){const v=get(x,'sv.'+k);if(flat(v)!==one(v))o.unshift(`${field('fixed','sv.'+k).l}＝${flat(v)}`)}return o.length?TAG+o.join('；'):''}
  /* 放不下就切短：完整的還留在原本的欄位裡，移回來看得到 */
  const fit=(note,s)=>{const n=F.note[1]-note.length-(note?1:0);return !s||n<20?note:add(note,s.length<=n?s:s.slice(0,n-1)+'…')};
  /* 船名：安檢所那一格寫的就是船名（post），或別的地方寫到船的編號。只是先填好，使用者看得到、可以改 */
  function ship(x){const p=x.unit.post.trim(),no=/(?:^|[^A-Za-z0-9])((?:CG|CP|PP|RB)-?\d{2,6})(?!\d)/i,T=[x.sv.host,x.sv.panel,x.sv.ant,x.sv.mast,x.sv.feed,x.sv.pwr,x.sv.bat,x.sv.gnd,x.sv.note,x.note],own=/(?:[艇艦船]|舢舨)(?:\([^()]*\))?$/.test(p.normalize('NFKC'))||/^[A-Za-z]{1,3}-?\d{2,6}(?:號|艇)?$/.test(p);
    if(own)return {no:p,post:true};const m=[x.code,...T].join(' ').normalize('NFKC').match(no);if(m)return {no:m[1].toUpperCase(),post:false};
    return /[艇艦舷桅舵]|甲板|羅經|駕駛[艙臺台]|輪機|船(?![席舶隻員])/.test([p,...T].join(' ').replace(/[漁商造]船/g,''))?{no:'',post:false}:null}
  /* post＝安檢所那一格寫的是船名：拿掉，不然名稱會重複（was 記下來，移回去時放回來） */
  function toBoat(x,{no='',type='',post=false},now){const o=clone(x);o.kind='boat';o.boat={was:post?'post':'fixed',type,no,...Object.fromEntries(MAP.map(k=>[k,one(get(x,'sv.'+k))]))};if(post)o.unit.post='';o.note=fit(x.note,rest(x));
    const n=RADIO.cleanStation(o,x.id);for(const k of MAP)RADIO.naSet(n,'boat.'+k,naOf(x,'sv.'+k));RADIO.naTidy(n);n.updated=now;return n}
  /* 移回來：在船臺改過的才換掉原本的字；只有船臺才有的寫進備註 */
  function toFixed(x,now){const b=x.boat,o=clone(x),L=x.note.split('\n'),was=rest(x);o.kind='fixed';if(b.was==='post'&&!o.unit.post)o.unit.post=b.no.slice(0,F['unit.post'][1]);
    for(const k of MAP){const old=get(x,'sv.'+k);if(b[k]&&b[k]!==one(old))put(o,'sv.'+k,b[k])}
    const mine=INFO.boat.filter(([p])=>p.startsWith('boat.')&&!(p==='boat.no'&&b.was==='post')).map(([p,l,u])=>[p,l,u]).concat([['boat.gps','GPS 天線'],['boat.wifi','WiFi 天線'],['boat.volt','船上電壓'],['boat.bat','電源接在哪裡'],['boat.radar','雷達'],['boat.comp','磁羅經']]).filter(q=>filled(x,q[0])).map(([p,l,u])=>`${l}＝${text(x,p)}${u?' '+u:''}`);
    /* 移過來時自動寫的那一段：沒改過就拿掉 */
    o.note=fit(L.filter(s=>!(s.startsWith(TAG)&&(s===was||s.endsWith('…')&&was.startsWith(s.slice(0,-1))))).join('\n'),mine.length?BACK+mine.join('；'):'');
    const n=RADIO.cleanStation(o,x.id);for(const k of MAP)if(!filled(n,'sv.'+k))RADIO.naSet(n,'sv.'+k,naOf(x,'boat.'+k));RADIO.naTidy(n);n.updated=now;return n}
  /* 問題紀錄放到新種類的那一列 */
  const recKind=(r,kind)=>({...r,k:KIND[kind].steps.some(s=>s.k===r.k)?r.k:KIND[kind].alias[r.k]||''});

  /* ---------- 統一用詞 ----------
   * 序號、地址、備註這種每一臺本來就不一樣的不列 */
  const NOW=new Set(['sn','psu.sn','addr','site.name','boat.no','car.plate']),wordy=f=>['s','t'].includes(how(f.p))&&!NOW.has(f.p);
  const presets=(X,f)=>f.q?[...new Set(X.flatMap(x=>RADIO.optsOf(x,f.q)).map(String))]:[];
  /* 一個欄位現在有幾種寫法：[{v, L 哪幾臺, n, fix 選單上有的}]，用得多的在前 */
  function words(X,f){const m=new Map(),P=new Set(presets(X,f));for(const x of X){const v=get(x,f.p);if(String(v).trim())m.set(v,[...(m.get(v)||[]),x])}return [...m].map(([v,L])=>({v,L,n:L.length,fix:P.has(v)})).sort((a,b)=>b.n-a.n||RADIO.cmp(a.v,b.v))}
  /* 拿來比的字：只有這一格才成立的簡稱先補齊 */
  const plain=(p,v)=>p==='unit.post'?core(v):p==='unit.grp'?String(v).replace(/^第?([一二三四五六七八九十]{1,3})(?=岸巡|海巡)/,'第$1').replace(/^(岸巡|海巡)第?([一二三四五六七八九十\d]{1,3})(?=隊)/,'第$2$1'):p==='fdr.type'?String(v).replace(/饋線|同軸|電?纜/g,''):v;
  /* 看起來意思一樣的：一組一組 [{v, n, fix}]。沒有人用的選單項目也拿來比（n＝0）：自己打的跟它很像，就建議改成選單上的 */
  function alike(X,f){const W=words(X,f),has=new Set(W.map(w=>w.v));return KIT.near([...W,...presets(X,f).filter(v=>!has.has(v)).map(v=>({v,n:0,fix:true}))].map(w=>({v:w.v,n:w.n,fix:w.fix,s:plain(f.p,w.v)}))).filter(g=>g.some(w=>w.n))}
  /* 把寫成 from（Set）的都改成 to。keep＝原來寫的留在設備備註；備註放不下的不改，列在 full。回傳 st：[[舊, 新]…] */
  function reword(X,f,from,to,keep,now){const st=[],full=[],r=RADIO.parse(f.p,to);if(r.err||!String(r.v).trim())return {err:r.err||'要改成什麼還沒填'};
    for(const x of X){const v=get(x,f.p);if(v===r.v||!from.has(v))continue;const n=clone(x),[K,q]=f.p.split('.'),M=MK[K];put(n,f.p,r.v);if(keep){n.note=add(x.note,`〔原本寫的〕${f.l}＝${flat(v)}`);if(n.note.length>F.note[1]){full.push(x);continue}}
      /* 圖上移過的距離是從那個位置算的，換了位置就不準；兩種都是自己打的（只是換說法）才留著 */
      if(M&&n[K].pos[q]&&M.opts(x,q).some(o=>o===v||o===r.v))delete n[K].pos[q];n.updated=now;st.push([x,n])}return {st,full}}
  /* 單位清單也要一起改，不然選單裡還是舊的寫法 */
  const unitWord=(U,p,from,to)=>RADIO.mergeUnits(U.map(u=>from.has(u[p.slice(5)])?{...u,[p.slice(5)]:to}:u),[]);
  return {fields,field,how,text,options,set,gaps,dups,pairs,bulk,hints,diff,canJoin,join,planOf,joinPj,joinRec,ship,toBoat,toFixed,recKind,wordy,presets,words,alike,reword,unitWord}})();
/*@@PURE-END*/
/* ================= 畫面 =================
 * tab 停在哪一頁、kind 看哪一種設備、f 沒填的看哪一欄、w 用詞看哪一欄、ids 沒填那一頁列的那幾臺（填好了也先留在原位，不然接著點的那一下會點到別臺）、
 * ship 要移到船臺的（設備 id → 船名、船型）、join 正在合的那幾筆、un 可以復原的、back 從這裡點進哪一臺 */
const TD={tab:'dup',kind:'',f:'',w:'',ids:null,ship:new Map(),join:null,un:[],back:null};
const TDT=[['dup','重複'],['gap','沒填'],['word','用詞'],['ship','移到船臺']];
const tdAll=()=>kindsOn().flatMap(stList),tdSp=x=>{const sp=svProjOf(x);return sp?sp.photos.length+sp.items.length:0},tdDups=()=>radio.err?[]:TIDY.dups(tdAll(),radio.cfg.nd),tdId=x=>x.code||stFull(x);

/* ---------- 改資料、復原 ----------
 * c＝{st:[[舊, 新]…], pj:[[舊, 新]…], is:[[舊, 新]…], cfg:{哪一個設定:[舊, 新]}, msg}，沒有的是 null。
 * 只改內容的走平常的存檔（有改的幾臺一起寫）；會動到照片放在哪一臺、或會少一臺的，全部放在同一個交易：存不進去就一樣都不改，不會合到一半 */
const tdNo=()=>({st:[],pj:[],is:[],cfg:{}}),tdFlip=c=>({st:c.st.map(q=>[q[1],q[0]]),pj:c.pj.map(q=>[q[1],q[0]]),is:c.is.map(q=>[q[1],q[0]]),cfg:Object.fromEntries(Object.entries(c.cfg).map(([k,q])=>[k,[q[1],q[0]]]))});
function tdMem(c){view.wd=view.pn=null;const swap=(L,P)=>{const m=new Map(P.filter(q=>q[0]).map(([a,b])=>[a.id,b])),o=L.flatMap(x=>m.has(x.id)?m.get(x.id)||[]:[x]);for(const [a,b] of P)if(!a&&b)o.push(b);return o};
  radio.st=swap(radio.st,c.st);projects=swap(projects,c.pj);for(const [a] of c.is)if(a&&PB.m.has(a.sid))PB.m.get(a.sid).delete(a.id);for(const q of c.is)if(q[1])pbHold(q[1]);
  if(Object.keys(c.cfg).length)radio.cfg={...radio.cfg,...Object.fromEntries(Object.entries(c.cfg).map(([k,q])=>[k,q[1]]))}}
async function tdSave(c){
  if(!c.pj.length&&!c.is.length&&c.st.every(q=>q[0]&&q[1])){tdMem(c);for(const [,x] of c.st)radio.dirty.add(x.id);if(Object.keys(c.cfg).length)radio.cfgDirty=true;rTouch(null);return true}
  busy(true,'正在整理…');
  try{/* 還沒寫進手機的先寫完：等一下存不進去時，才退得回去 */if(!await rFlush())return false;clearTimeout(saveT);tdMem(c);
    const key=(P,f)=>{const on=P.map(q=>q[1]).filter(Boolean),k=new Set(on.map(f));return [on.map(q=>[f(q),q]),P.map(q=>q[0]).filter(q=>q&&!k.has(f(q))).map(f)]},[a,b]=key(c.st,x=>RADIO.K.st+x.id),[d,e]=key(c.is,r=>pbKey(r.sid,r.id));
    const ok=await store.batchRetry([...a,...d,['projects',projects],...(Object.keys(c.cfg).length?[[RADIO.K.cfg,radio.cfg]]:[])],[...b,...e]);if(!ok)tdMem(tdFlip(c));saveFail(ok);return ok}
  finally{busy(false)}}
/* 改，並記下來可以復原。回傳有沒有存進去 */
async function tdDo(c,msg){c={...tdNo(),...c};if(!await tdSave(c))return false;c.msg=msg;c.in=tdIn();c.at=c.st.map(q=>q[1]&&q[1].updated);TD.un.push(c);if(TD.un.length>20)TD.un.shift();return true}
/* 之後又改過的不可以復原：會把後來打的字、後來加的照片蓋掉 */
const tdSame=c=>c.st.every(([a,b],i)=>b?radio.st.includes(b)&&b.updated===c.at[i]:!radio.st.some(x=>x.id===a.id))&&c.pj.every(([a,b])=>b?projects.includes(b):!projects.some(p=>p.id===a.id))&&c.is.every(([,b])=>!b||pbGet(b.sid,b.id)===b)&&Object.entries(c.cfg).every(([k,q])=>radio.cfg[k]===q[1]);
async function tdUndo(){const c=TD.un.pop();if(!c)return;if(!tdSame(c)){soRender();return toast('這之後又改過了，沒辦法復原')}if(!await tdSave(tdFlip(c))){TD.un.push(c);return}
  for(const [a] of c.st)if(a)delete stTab[a.id];if(TD.ids&&!TD.ids.every(id=>radio.st.some(x=>x.id===id)))TD.ids=null;view.ks=null;soRender();toast('已復原：'+c.msg)}
/* 「復原」只放在當初改的那一頁：在別頁按，看不出來會變回什麼 */
const tdIn=()=>view.name==='tidy'?TD.tab:view.name,tdLast=()=>{const c=TD.un[TD.un.length-1];return c&&c.in===tdIn()?c:null},tdUn=()=>tdLast()?'<button class="chip" data-act="tdUndo">↶ 復原</button>':'';

/* ---------- 勾起來改成同一個（用詞、問題名稱共用） ----------
 * 頁面給 PG[…].ks＝{rows(哪一張卡)→[{k, t 名稱, s 小字, n 幾處, fix}], opts(哪一張卡)→[選單上的], best(哪一張卡)＝還沒有人用、但最像的那個選項, btn 按鈕的字, pre 選單前面的字, ok(勾了哪些, 改成什麼) 可以按了沒, run(勾了哪些, 改成什麼)}。
 * 勾了哪些、改成哪一個記在 view.ks，重畫也還在。「改成什麼」＝{k 勾起來的那一種, t 名稱} */
const ksP=()=>PG[view.name].ks,ksOf=(id,on=[])=>{const m=view.ks||(view.ks=new Map());if(!m.has(id))m.set(id,{on:new Set(on),to:'',own:''});return m.get(id)};
const ksOn=id=>ksP().rows(id).filter(r=>ksOf(id).on.has(r.k)),ksOpt=id=>{const T=new Set(ksOn(id).map(r=>r.t));return ksP().opts(id).filter(v=>!T.has(v))};
/* 先選好的：選單上有的優先（位置圖、線長、提醒都認得它），再來是用得最多的 */
function ksTo(id){const S=ksOf(id),R=ksOn(id),O=ksOpt(id),ok=S.to==='own'?!!S.own:S.to.startsWith('r:')?R.some(r=>'r:'+r.k===S.to):S.to.startsWith('o:')&&O.includes(S.to.slice(2));
  if(!ok){const b=ksP().best(id),f=R.find(r=>r.fix);S.to=!R.length?'':f?'r:'+f.k:O.includes(b)?'o:'+b:'r:'+R[0].k}
  return S.to==='own'?{t:S.own}:S.to.startsWith('r:')?{k:S.to.slice(2),t:R.find(r=>'r:'+r.k===S.to).t}:S.to?{t:S.to.slice(2)}:null}
const ksRow=(id,r)=>{const y=ksOf(id).on.has(r.k);return `<button class="pbr our${y?' on':''}" data-act="ksTick" data-i="${id}" data-v="${esc(r.k)}" aria-pressed="${y}"><i class="tk"></i><span>${esc(r.t)}<small>${esc(r.s)}${r.tag?` <em>${r.tag}</em>`:''}</small></span></button>`};
function ksBar(id){const P=ksP(),S=ksOf(id),R=ksOn(id),to=ksTo(id),O=ksOpt(id);
  return `<div class="ksb" data-ksb="${id}"><select data-ks="${id}" aria-label="改成哪一個">${kOpt([...(to?[]:[['','先打勾']]),...R.map(r=>['r:'+r.k,P.pre+r.t]),...(R.length&&O.length?[{g:'選單上的',o:O.map(v=>['o:'+v,P.pre+v])}]:[]),...(R.length&&S.own?[['own',P.pre+S.own]]:[]),...(R.length?[['new','✏️ 自己打…']]:[])],S.to)}</select><button class="b primary" data-act="ksRun" data-i="${id}" ${to&&P.ok(S.on,to)?'':'disabled'}>${P.btn}</button></div>`}
const ksSet=id=>{const el=$(`[data-ksb="${id}"]`);if(el)el.outerHTML=ksBar(id);if(id==='all'){const s=$('#ksn');if(s)s.textContent=ksN()}},ksN=()=>{const n=ksOf('all').on.size,to=n&&ksTo('all');return !n?'把意思一樣的勾起來':`已勾 ${n} 種${to?`，${ksP().pre}${to.t}`:''}`};
const ksCard=id=>`<div class="panel tdc">${ksP().rows(id).map(r=>ksRow(id,r)).join('')}${ksBar(id)}</div>`,ksDock=()=>`<div class="dock"><div><div class="dock-s"><span id="ksn">${esc(ksN())}</span>${tdUn()}</div>${ksBar('all')}</div></div>`;
/* 打一行字；取消回 null */
function kAsk(t,v,o={}){return new Promise(res=>{const m=modal(`<p><b>${esc(t)}</b></p>${o.note?`<p class="note">${esc(o.note)}</p>`:''}<div class="${o.u?'suf':''}"><input ${o.type?`type="${o.type}"`:''} ${o.num?'inputmode="decimal"':''} value="${esc(v)}" maxlength="${o.max||40}" aria-label="${esc(t)}" autocomplete="off">${o.u?`<i>${esc(o.u)}</i>`:''}</div><div class="sheet-row" style="margin-top:14px"><button class="b" data-r="0">取消</button><button class="b primary" data-r="1">${esc(o.ok||'確定')}</button></div>`,(e,mm)=>{const b=e.target.closest('[data-r]');if(!b)return;const s=mm.querySelector('input').value.trim();if(b.dataset.r==='1'&&!s)return mm.querySelector('input').focus();mm.remove();res(b.dataset.r==='1'?s:null)});
  m.classList.add('top');m.addEventListener('click',e=>{if(e.target===m)res(null)});m.querySelector('input').focus()})}

/* ---------- 重複 ---------- */
const tdLine=x=>`<button class="pbr" data-act="tdOpen" data-id="${x.id}"><span>${esc(tdId(x))}<small>${esc(RADIO.unitLabel(x.unit)||'沒有填單位')}</small><small>${stBrief(x)}${x.updated?`・${new Date(x.updated).toLocaleDateString('zh-TW')} 改過`:''}</small></span><i aria-hidden="true">›</i></button>`;
function tdDup(L,i,many){const D=TIDY.diff(L).filter(r=>r.p!=='code'),k=RADIO.KIND[L[0].kind];
  return `<div class="panel tdg" data-g="${L.map(x=>x.id).join('|')}"><div class="pbh"><b>${esc(RADIO.nameOf(L[0]))}</b><span>${many?k.n+'　':''}${L.length} 筆</span></div>${TIDY.hints(L,tdSp).map(s=>`<p class="note pbn">${esc(s)}</p>`).join('')}
    ${L.map(tdLine).join('')}${D.length?`<details class="tdd" data-sec="tdd${L[0].id}"${isOpen('tdd'+L[0].id,false)?' open':''}><summary>寫得不一樣的（${D.length}）</summary>${D.map(r=>`<p><b>${esc(r.l)}</b>${r.v.map((s,j)=>`<small>${esc(tdId(L[j]))}：${esc(s||'沒填')}</small>`).join('')}</p>`).join('')}</details>`:''}
    <div class="pad stack"><div class="two"><button class="b" data-act="tdNot">不是重複</button>${TIDY.canJoin(L[0].kind)?'<button class="b primary" data-act="tdJoin">合成一'+k.q+'</button>':'<button class="b danger" data-act="tdDel">刪除一筆</button>'}</div>
      ${TIDY.canJoin(L[0].kind)?`<div class="chips">${L.some(x=>x.kind==='fixed'&&TIDY.ship(x))?'<button class="chip" data-act="tdShips">🚢 移到船臺</button>':''}<button class="chip" data-act="tdDel">刪除其中一筆</button></div>`:''}</div></div>`}
const tdPick=b=>b.closest('[data-g]').dataset.g.split('|').map(id=>radio.st.find(x=>x.id===id)).filter(Boolean);
function tdDupPage(){const G=tdDups(),many=new Set(tdAll().map(x=>x.kind)).size>1;
  return `<p class="note">${G.length?`找到 ${G.length} 組可能是同一個地方。先點進去看，再決定。`:'沒有看起來重複的。'}</p>${G.map((L,i)=>tdDup(L,i,many)).join('')}${G.length?'<p class="note">合成一臺：照片、平面圖、問題都會留著；兩邊寫得不一樣的由你選，沒選到的寫進設備備註（報告不會印）。</p>':''}`}
/* 合成一臺：內容多的那一筆留下來。on＝要合哪幾筆、pick＝寫得不一樣的用哪一筆的、plan＝平面圖用哪一筆的 */
const tdJL=()=>{const J=TD.join,L=J?J.ids.map(id=>radio.st.find(x=>x.id===id)).filter(Boolean):[];return L.map((x,i)=>[x,i]).sort((a,b)=>TIDY.bulk(b[0])+tdSp(b[0])-TIDY.bulk(a[0])-tdSp(a[0])||a[1]-b[1]).map(q=>q[0])},tdJOn=()=>tdJL().filter(x=>TD.join.on.has(x.id));
/* 哪幾筆有畫好的平面圖 */
const tdPlans=L=>L.map((x,i)=>planReady(svPlanOf(svProjOf(x)))?i:-1).filter(i=>i>=0);
/* 單位只寫不一樣的那一段：前面的分署都一樣，寫出來後面就被切掉 */
const tdShort=V=>{const A=V.map(s=>s.split(' › '));while(A.every(a=>!a[0]||a.length>1&&a[0]===A.find(b=>b[0])[0])&&A.some(a=>a.length>1))A.forEach(a=>a[0]&&a.shift());return A.map(a=>a.join(' › '))};
PG.tdj={dock(){const L=tdJOn(),ph=L.reduce((a,x)=>a+((svProjOf(x)||{photos:[]}).photos.length),0),n=ISS.many(L.flatMap(x=>pbList(x).filter(q=>!q.off&&q.st!=='ok')).map(q=>({sid:'',key:q.key})));
    return `<div class="dock"><div><div class="dock-s"><span>${L.length<2?'至少要勾兩筆':[`照片 ${ph} 張`,`問題 ${n} 件`].join('、')+'，都會留著'}</span></div><div class="two"><button class="b" data-act="tdGo">取消</button><button class="b primary" data-act="tdJoinRun" ${L.length<2?'disabled':''}>合成一臺</button></div></div></div>`},
  show(){const J=TD.join,A=tdJL();if(A.length<2)return go('tidy');const L=tdJOn(),D=(L.length>1?TIDY.diff(L):[]).map(r=>r.p==='unit'?{...r,v:tdShort(r.v)}:r),pl=tdPlans(L),at=(x,i)=>[String(i),`${tdId(x)} 的平面圖`];
    app.innerHTML=bar(`<button class="back" data-act="tdGo">‹ 整理資料</button><div class="title">合成一臺</div>`)
    +`<main>${A.length>2?`<h2>要合哪幾筆</h2><div class="panel">${A.map(x=>{const y=J.on.has(x.id);return `<button class="pbr our${y?' on':''}" data-act="tdjTick" data-id="${x.id}" aria-pressed="${y}"><i class="tk"></i><span>${esc(tdId(x))}<small>${esc(RADIO.unitLabel(x.unit))}・${stBrief(x)}</small></span></button>`}).join('')}</div>`:''}
      ${D.length||pl.length>1?`<h2>寫得不一樣的，用哪一筆的</h2><div class="panel form">${D.map(r=>`<label class="fld full"><span>${esc(r.l)}</span><select data-tdj="${r.p}">${kOpt(r.v.map((s,i)=>[String(i),r.p==='code'?s:`${s}（${tdId(L[i])}）`]).filter((q,i)=>r.v[i]),String(J.pick[r.p]??r.i))}</select></label>`).join('')}
        ${pl.length>1?`<label class="fld full"><span>平面圖（另一張會留著，在平面圖那一頁可以換）</span><select data-tdj="*plan">${kOpt(pl.map(i=>at(L[i],i)),String(J.plan??pl[0]))}</select></label>`:''}</div><p class="note">沒選到的會寫進設備備註，不會不見。備註不會印在報告裡。</p>`
      :L.length>1?'<p class="note">填的內容沒有互相衝突，直接合起來就好。一邊沒填的，用另一邊的。</p>':''}</main>${PG.tdj.dock()}`}};
async function tdJoinRun(){const J=TD.join,L=tdJOn();if(L.length<2||!pbOk())return;const x=L[0],r=TIDY.join(L,J.pick,rNow());if(r.over)return toast(`合起來的「${r.over}」太長，放不下。先到那一臺把${r.over}刪短，再回來合`);
  const P=L.map(svProjOf),pj=TIDY.joinPj(P,x.id,J.plan??tdPlans(L)[0]??-1,uid),old=P.filter(Boolean),R=L.map(pbRecs),n=TIDY.joinRec(R,x.id);
  if(!await tdDo({st:[[x,r.x],...L.slice(1).map(y=>[y,null])],pj:old.map((p,i)=>[p,i?null:pj]),is:[...R.flat().map(q=>[q,null]),...n.map(q=>[null,q])]},`合成一臺（${tdId(r.x)}）`))return toast('存不進去，兩筆都還在：請關閉 App 重開後再試');
  TD.un[TD.un.length-1].in='dup';TD.tab='dup';TD.join=null;go('tidy');toast(`已經合成一臺：${RADIO.nameOf(r.x)}。要拆回來按「復原」`)}

/* ---------- 沒填 ---------- */
const tdKinds=()=>kindsOn().filter(k=>stOf(k).length),tdKind=()=>{const K=tdKinds();if(!K.includes(TD.kind))TD.kind=K.includes(homeKind())?homeKind():K[0]||'fixed';return TD.kind},tdKindSel=()=>{const K=tdKinds();return K.length>1?`<select data-td="kind" aria-label="哪一種設備">${kOpt(K.map(k=>[k,RADIO.KIND[k].n]),tdKind())}</select>`:''};
/* 設備型號新增時就有預設的，不會沒填 */
const tdFields=k=>TIDY.fields(k).filter(f=>f.p!=='model').map(f=>({f,g:TIDY.gaps(stList(k),f.p)}));
function tdGapPage(){const k=tdKind(),{q}=RADIO.KIND[k],A=tdFields(k),now=A.find(a=>a.f.p===TD.f);
  const row=a=>`<button class="pbr" data-act="tdField" data-p="${a.f.p}"><span>${esc(a.f.l)}<small>${[`已填 ${a.g.got.length}`,...Object.entries(RADIO.NAV).filter(([v])=>a.g[v].length).map(([v,t])=>`${t} ${a.g[v].length}`)].join('・')}</small></span><i class="${a.g.no.length?'tdn':''}">${a.g.no.length?`${a.g.no.length} ${q}沒填`:'✓'} ›</i></button>`;
  if(!now){const S=A.filter(a=>a.f.q||a.f.p==='sv.date'),I=A.filter(a=>!S.includes(a)),sec=(t,L)=>{const no=L.filter(a=>a.g.no.length);return no.length?`<h2>${t}</h2><div class="panel">${no.map(row).join('')}</div>`:''},ok=A.filter(a=>!a.g.no.length);
    return `${tdKindSel()}<p class="note">選一欄，看哪幾${q}沒填過，再標是沒有資料、沒有資訊，還是不必要。</p>${sec(stUI[k].sv+'清單',S)}${sec('設備資料',I)}${ok.length?`<details class="panel" data-sec="tdok"${isOpen('tdok',false)?' open':''} style="margin-top:14px"><summary>都看過的（${ok.length}）</summary><div>${ok.map(row).join('')}</div></details>`:''}`}
  const {f,g}=now;if(!TD.ids)TD.ids=g.no.map(x=>x.id);const on=new Set(TD.ids),X=stList(k),G=RX.groups(k,X.filter(x=>on.has(x.id))),mk=X.filter(x=>!on.has(x.id)&&RADIO.naOf(x,f.p));
  return `<div class="soh tdh"><button class="chip" data-act="tdField" data-p="">‹ 全部欄位</button><select data-td="f" aria-label="看哪一欄">${kOpt(A.map(a=>[a.f.p,`${a.f.l}（${a.g.no.length}）`]),f.p)}</select></div>
    <p class="note">${f.u||f.q&&f.q.u?`單位：${esc(f.u||f.q.u.replace('#','').trim())}。`:''}${TIDY.how(f.p)==='open'?'這一欄要點進去填。':''}${Object.entries(RADIO.NAX).map(([v,t])=>`${RADIO.NAV[v]}＝${t}`).join('；')}。標好的會寫在報告裡。</p>
    ${G.map(q=>`${q.label&&G.length>1?`<h2>${esc(q.label)}</h2>`:''}<div class="panel" style="margin-bottom:10px">${q.list.map(x=>tdRow(x,f)).join('')}</div>`).join('')||'<p class="empty">每一臺都填過、或標過原因了。</p>'}
    ${mk.length?`<details class="panel" data-sec="tdmk"${isOpen('tdmk',false)?' open':''}><summary>之前標過原因的（${mk.length}）</summary><div>${mk.map(x=>tdRow(x,f)).join('')}</div></details>`:''}`}
/* 一臺一列：右邊直接選，不用點進去。填好了也留在原位 */
function tdRow(x,f){const h=TIDY.how(f.p),na=RADIO.naOf(x,f.p),got=TIDY.text(x,f.p),O=TIDY.options(x,f,stList(x.kind)),raw=got?String(RADIO.get(x,f.p)):'',in0=O.some(o=>o[0]===raw);
  const own=h==='open'?[['__open','打開這一臺去填 ›']]:h==='k'?[]:[['__own',{n:'🔢 填數字…',d:'📅 選日期…'}[h]||'✏️ 自己打…']];
  return `<div class="tdr${got||na?' on':''}" data-id="${x.id}"><button data-act="tdOpen" data-id="${x.id}">${esc(RADIO.nameOf(x))}<small>${esc(x.code)}</small></button><select data-tdf="${x.id}" aria-label="${esc(RADIO.nameOf(x))}">${kOpt([['','選一個…'],...(got&&!in0?[['__now',got]]:[]),{g:'空著，因為…',o:Object.entries(RADIO.NAV).map(([v,t])=>['__na:'+v,t])},{g:'要填內容',o:[...O,...own]}],na?'__na:'+na:got?in0?raw:'__now':'')}</select></div>`}
function tdGapDock(){const f=TIDY.field(tdKind(),TD.f),{q}=RADIO.KIND[tdKind()];if(!f)return tdLast()?tdMsg():'';const n=tdLeft(f).length;
  return `<div class="dock"><div><div class="dock-s"><span>${n?`還有 ${n} ${q}沒填`:'這一欄都看過了'}</span>${tdUn()}</div>${n?`<select data-td="rest" aria-label="其餘的全部標成">${kOpt([['',`其餘 ${n} ${q}全部標成…`],...Object.entries(RADIO.NAV).map(([v,t])=>[v,`${t}（${RADIO.NAX[v]}）`])],'')}</select>`:tdNextF(f)}</div></div>`}
/* 往下找還有沒填的，找到底就從頭 */
const tdNext=(A,p,ok)=>{const i=A.findIndex(a=>a.f.p===p);return [...A.slice(i+1),...A.slice(0,Math.max(0,i))].find(ok)},tdNextF=f=>{const a=tdNext(tdFields(tdKind()),f.p,a=>a.g.no.length);return a?`<button class="b primary" data-act="tdField" data-p="${a.f.p}">下一欄：${esc(a.f.l)}（${a.g.no.length}）›</button>`:'<button class="b" data-act="tdField" data-p="">‹ 全部欄位</button>'};
const tdLeft=f=>stList(tdKind()).filter(x=>!RADIO.filled(x,f.p)&&!RADIO.naOf(x,f.p)),tdMsg=()=>`<div class="dock"><div><div class="dock-s" style="margin:0"><span>剛剛：${esc(TD.un[TD.un.length-1].msg)}</span>${tdUn()}</div></div></div>`;
/* 填一格。只換那一列和底下的操作列 */
async function tdFill(x,f,v){const h=TIDY.how(f.p),back=()=>tdRowSet(x,f);let na='',val=v;if(v==='__open'){back();return tdOpen(x.id,f.p.startsWith('sv.')||f.q?'sv':'info')}if(v==='__now')return;
  if(v.startsWith('__na:')){na=v.slice(5);val=''}else if(v==='__own'){val=await kAsk(`${RADIO.nameOf(x)}：${f.l}`,h==='s'||h==='t'?TIDY.text(x,f.p):'',{type:h==='d'?'date':'',num:h==='n',u:f.u||'',max:h==='s'||h==='t'?RADIO.F[f.p][1]:20});if(val==null)return back()}
  const y=radio.st.find(q=>q.id===x.id);if(!y)return;const r=TIDY.set(y,f.p,val,na,rNow());if(r.err){back();return toast(r.err)}await tdDo({st:[[y,r.x]]},`${tdId(y)} 的${f.l}`);tdRowSet(r.x,f)}
function tdRowSet(x,f){const el=app.querySelector(`.tdr[data-id="${x.id}"]`);if(el&&TD.f===f.p)el.outerHTML=tdRow(x,f);const d=$('.dock');if(d&&view.name==='tidy')d.outerHTML=tdDock()}

/* ---------- 用詞 ---------- */
/* 單位是每一種設備共用的，要一起改 */
const tdWX=(k,p)=>p.startsWith('unit.')?tdAll():stList(k),tdWF=k=>TIDY.fields(k).filter(TIDY.wordy).map(f=>{const X=tdWX(k,f.p);return {f,X,W:TIDY.words(X,f)}}).filter(a=>a.W.length>1).map(a=>({...a,G:TIDY.alike(a.X,a.f)}));
/* 每一欄都要比一輪，同一個畫面只算一次；資料改了（tdMem）、換一種看才重算 */
const tdWNow=()=>{if(!view.wd){const A=tdWF(tdKind()),a=A.find(a=>a.f.p===TD.w)||A.find(a=>a.G.length)||A[0]||null;TD.w=a?a.f.p:'';view.wd={A,a}}return view.wd};
const tdAt=L=>{const N=L.slice(0,4).map(x=>RADIO.nameOf(x));return `${L.length} 處：${N.join('、')}${L.length>4?'…':''}`};
function tdWordPage(){const {A,a}=tdWNow();if(!a)return `${tdKindSel()}<p class="empty">每一欄都只有一種寫法，不用整理。</p>`;
  a.G.forEach((g,i)=>ksOf('s'+i,g.filter(q=>q.n).map(q=>q.v)));
  const op=L=>L.map(b=>[b.f.p,`${b.f.l}（${b.W.length}）`]),nx=tdNext(A,a.f.p,b=>b.G.length);
  return `<div class="soh tdh">${tdKindSel()}<select data-td="w" aria-label="看哪一欄">${kOpt([{g:'有建議的',o:op(A.filter(b=>b.G.length))},{g:'其他寫法不只一種的',o:op(A.filter(b=>!b.G.length))}].filter(g=>g.o.length),a.f.p)}</select></div>
    ${a.G.length?`<h2>看起來是同一個意思</h2>${a.G.map((g,i)=>ksCard('s'+i)).join('')}<p class="note">不一樣的就取消打勾。</p>`:'<p class="note">這一欄沒有看起來一樣的。要合在一起的，自己勾起來。</p>'}
    ${nx?`<button class="b" data-act="tdWord" data-p="${nx.f.p}" style="margin:4px 0 8px">下一個有建議的：${esc(nx.f.l)} ›</button>`:''}
    <h2>全部的寫法（${a.W.length}）</h2><div class="panel">${ksP().rows('all').map(r=>ksRow('all',r)).join('')}</div>`}
const tdKs={btn:'改成一樣',pre:'改成：',rows(id){const {a}=tdWNow();if(!a)return [];const W=id==='all'?a.W:a.W.filter(w=>(a.G[+id.slice(1)]||[]).some(q=>q.v===w.v));return W.map(w=>({k:w.v,t:w.v,n:w.n,fix:w.fix,s:tdAt(w.L),tag:w.fix?'選單上有':''}))},
  opts(){const {a}=tdWNow();return a?TIDY.presets(a.X,a.f):[]},best(id){const {a}=tdWNow(),q=a&&id!=='all'&&(a.G[+id.slice(1)]||[]).find(q=>!q.n);return q?q.v:''},
  ok:(on,to)=>[...on].some(v=>v!==to.t),
  async run(on,to){const {a}=tdWNow(),f=a.f,go2=keep=>TIDY.reword(a.X,f,on,to.t,keep,rNow()),r=go2(false);if(r.err)return toast(r.err);const L=[...on].filter(v=>v!==to.t);
    const k=await choose(`改成「${to.t}」？`,`${f.l}：${L.map(v=>`「${v}」`).join('、')}，一共 ${r.st.length} 處。`,[['1','全部改','primary'],['2','改，原來寫的留在設備備註','']]);if(!k)return;const q=k==='2'?go2(true):r;if(!q.st.length)return toast('設備備註都滿了，沒有改');
    const u=f.p.startsWith('unit.')?{units:[radio.cfg.units,TIDY.unitWord(radio.cfg.units,f.p,on,to.t)]}:{};if(!await tdDo({st:q.st,cfg:u},`${q.st.length} 處改成「${to.t}」`))return;
    view.ks=null;soRender();toast(`已把 ${q.st.length} 處改成「${to.t}」${q.full.length?`。設備備註放不下，沒有改的：${q.full.map(tdId).join('、')}`:''}`)}};

/* ---------- 移到船臺 ---------- */
const tdShipOf=x=>TD.ship.get(x.id)||{no:'',type:'',post:false,...(TIDY.ship(x)||{})},tdTypes=()=>[['','之後再選'],...Object.keys(BOAT.T).map(t=>[t,BOAT.T[t].n])];
const tdShipIn=(x,s)=>`<label class="fld"><span>船名或編號</span><input data-tds="no" data-id="${x.id}" value="${esc(s.no)}" maxlength="${RADIO.F['boat.no'][1]}" placeholder="例：PP-0003" autocomplete="off"></label><label class="fld"><span>船型</span><select data-tds="type" data-id="${x.id}">${kOpt(tdTypes(),s.type)}</select></label>`;
function tdShipRow(x){const y=TD.ship.has(x.id);return `<div class="tds" data-id="${x.id}"><button class="pbr our${y?' on':''}" data-act="tdShip" data-id="${x.id}" aria-pressed="${y}"><i class="tk"></i><span>${esc(RADIO.nameOf(x))}<small>${esc(x.code)}・${stBrief(x)}</small></span></button>${y?`<div class="form">${tdShipIn(x,tdShipOf(x))}</div>`:''}</div>`}
function tdShipPage(){const X=stList('fixed'),A=X.filter(TIDY.ship),B=X.filter(x=>!A.includes(x)),C=stList('boat').filter(x=>x.boat.was);for(const id of [...TD.ship.keys()])if(!X.some(x=>x.id===id))TD.ship.delete(id);
  const sec=(t,L)=>L.length?`<h2>${t}</h2><div class="panel">${L.map(tdShipRow).join('')}</div>`:'';
  return `<p class="note">以前記在固定臺的船，勾起來一次移過去。照片、問題、寫過的字都會跟著走。</p>${sec('看起來是船上的',A)}${sec(A.length?'其他固定臺':'固定臺',B)||(A.length?'':'<p class="empty">沒有固定臺。</p>')}
    ${C.length?`<details class="panel" data-sec="tdwas"${isOpen('tdwas',false)?' open':''} style="margin-top:14px"><summary>從固定臺移過來的（${C.length}）</summary><div>${C.map(x=>`<div class="pbh tdw"><b>${esc(RADIO.nameOf(x))}</b><button class="chip" data-act="tdOpen" data-id="${x.id}">打開</button><button class="chip" data-act="tdBack" data-id="${x.id}">移回固定臺</button></div>`).join('')}</div></details>`:''}`}
/* 換種類：設備、照片放在哪一項、記下來的問題一起換。L＝[[設備, 換好的]…] */
async function tdKindTo(L,msg){if(!pbOk())return false;const pj=L.map(([x,n])=>{const sp=svProjOf(x);return sp&&[sp,PHO.fit(sp,n.kind)]}).filter(Boolean),is=L.flatMap(([x,n])=>pbRecs(x).map(r=>[r,TIDY.recKind(r,n.kind)]));
  /* 全部走同一個交易：設備換了種類、照片還在舊的分類，會有一段時間對不起來 */
  if(!await tdDo({st:L,pj,is},msg)){toast('存不進去，都還在原來的地方：請關閉 App 重開後再試');return false}for(const [x] of L)delete stTab[x.id];return true}
const TDSAY='照片、問題、寫過的字都會跟著過去。固定臺才有的（線長、天線怎麼固定、電瓶、地址…）會寫進設備備註。平面圖會留著，但船臺沒有平面圖那一頁，移回固定臺才看得到。';
async function tdShipRun(){const L=stList('fixed').filter(x=>TD.ship.has(x.id));if(!L.length)return;const no=L.filter(x=>!tdShipOf(x).no.trim()).length;if(!await choose(`把 ${L.length} 臺移到船臺？`,`${no?`有 ${no} 臺還沒填船名，可以之後再補。`:''}${TDSAY}`,[['1','移過去','primary']]))return;
  const now=rNow();if(!await tdKindTo(L.map(x=>[x,TIDY.toBoat(x,tdShipOf(x),now)]),`${L.length} 臺移到船臺`))return;TD.ship.clear();soRender();toast(`已把 ${L.length} 臺移到船臺。要拿回來按「復原」`)}
/* 只移這一臺：在「設備資料」最下面 */
function tdShipOne(x){const s={type:'',...(TIDY.ship(x)||{no:'',post:false})};const m=modal(`<p><b>把「${esc(stFull(x))}」移到船臺</b></p><p class="note">${TDSAY}</p><div class="form" style="padding:0">${tdShipIn(x,s)}</div><div class="sheet-row" style="margin-top:14px"><button class="b" data-r="0">取消</button><button class="b primary" data-r="1">移過去</button></div>`,async(e,mm)=>{const b=e.target.closest('[data-r]');if(!b)return;mm.remove();if(b.dataset.r!=='1')return;
    if(await tdKindTo([[x,TIDY.toBoat(x,s,rNow())]],`${tdId(x)} 移到船臺`)){render();scrollTo(0,0);toast('已移到船臺。要拿回來，在「設備資料」最下面按「移回固定臺」')}});m.classList.add('top');
  for(const ev of ['input','change'])m.addEventListener(ev,e=>{const k=e.target.dataset.tds;if(k)s[k]=e.target.value;e.stopPropagation()})}
async function tdBack(x){if(!await ask(`把「${stFull(x)}」移回固定臺？照片、問題都會跟著回去；只有船臺才有的（船型、停靠港…）會寫進設備備註。`,'移回去'))return;
  if(await tdKindTo([[x,TIDY.toFixed(x,rNow())]],`${tdId(x)} 移回固定臺`)){soRender();toast('已移回固定臺')}}

/* ---------- 這一頁 ---------- */
const tdDock=()=>{const {tab}=TD;if(tab==='gap')return tdGapDock();if(tab==='word')return tdWNow().a?ksDock():'';if(tab==='ship'&&TD.ship.size)return `<div class="dock"><div><div class="dock-s"><span>已勾 ${TD.ship.size} 臺</span>${tdUn()}</div><button class="b primary" data-act="tdShipRun">🚢 移到船臺</button></div></div>`;return tdLast()?tdMsg():''};
PG.tidy={dock:tdDock,ks:tdKs,show(){if(radio.err||!radio.st.length)return go('list');const n={dup:tdDups().length};
  app.innerHTML=bar(`<button class="back" data-act="home">‹ ${RADIO.KIND[homeKind()].n}</button><div class="title">整理資料</div>`)
  +`<main><div class="tabs many" role="tablist">${TDT.map(([v,t])=>`<button role="tab" aria-selected="${TD.tab===v}" class="${TD.tab===v?'on':''}" data-act="tdTab" data-v="${v}">${t}${n[v]?`（${n[v]}）`:''}</button>`).join('')}</div>
    ${{dup:tdDupPage,gap:tdGapPage,word:tdWordPage,ship:tdShipPage}[TD.tab]()}</main>${tdDock()}`}};
/* 點進某一臺看，返回時回到同一個位置 */
function tdOpen(id,tab){TD.back={id,y:scrollY};if(tab)stTab[id]=tab;go('station',id)}
{const home=RX.home;RX.home=()=>{TD.back=null;const a=home(),n=a?tdDups().length:0;return a?`<div class="two">${a}<button class="b" data-act="tdGo">🧹 整理資料${n?`（${n}）`:''}</button></div>`:''}}
RX.from=x=>TD.back&&TD.back.id===x.id?['tdRet','整理資料']:null;
RX.manage=x=>x.kind==='fixed'?'<button class="b" data-act="tdShipOne" style="margin-bottom:10px">🚢 移到船臺</button>':x.kind==='boat'&&x.boat.was?`<button class="b" data-act="tdBack" data-id="${x.id}" style="margin-bottom:10px">移回固定臺</button>`:'';

/* ---------- 問題彙整：合併差不多的問題 ----------
 * 只改名稱怎麼歸類，各地點記的內容不動，所以隨時可以拆開 */
/* 全部的問題名稱，用得多的在前。不列入的不算 */
function pbNames(){const m=new Map(),at=RADIO.names(pbAll());for(const x of pbAll())for(const q of pbList(x)){if(q.off)continue;const g=m.get(q.key)||{k:q.key,t:q.t,fix:!!ISS.BY[q.key],at:new Set()};g.at.add(at.get(x.id));m.set(q.key,g)}
  return [...m.values()].map(g=>({...g,n:g.at.size,s:`${g.at.size} 處：${[...g.at].slice(0,4).join('、')}${g.at.size>4?'…':''}`})).sort((a,b)=>b.n-a.n)}
const pbMg=()=>{if(!view.pn){const N=pbNames();view.pn={N,G:KIT.near(N.map(g=>({v:g.t,n:g.n,fix:g.fix,k:g.k})),true)}}return view.pn};
const pbKs={btn:'合併',pre:'叫做：',rows(id){const {N,G}=pbMg(),g=G[+id.slice(1)]||[];return id==='all'?N:N.filter(q=>g.some(z=>z.k===q.k))},opts:()=>[],best:()=>'',
  /* 一種也可以：自己打一個新的名稱，就是改名稱 */
  ok:(on,to)=>on.size>1||!to.k,run:async(on,to)=>{const N=pbNames().filter(q=>on.has(q.k));if(!pbOk()||!N.length)return;const n=await pbUnite(N,to);if(n){view.ks=null;soRender();toast(n)}}};
/* N＝要合在一起的、to＝{k 用哪一個, t 名稱}。自己打的名稱剛好是別的問題（用過的、或選單上的），就併到那一個。回傳要說的話 */
async function pbUnite(N,to){const {pg}=radio.cfg,own=ISS.tkey(to.t),key=to.k||ISS.root(own,pg),at=to.k||key!==own||pbNames().some(q=>q.k===key)?key:(N.find(q=>q.fix)||N[0]).k,L=N.filter(q=>q.k!==at);
  const msg=L.length?`${L.length+1} 種合成「${to.t}」`:`改名稱：${to.t}`;return await tdDo({cfg:{pg:[pg,ISS.unite(pg,L.map(q=>[q.k,q.t]),at,to.t,rNow())]}},msg)&&(L.length?`已把 ${msg}`:`已改成「${to.t}」`)}
PG.pbm={dock:()=>ksDock(),ks:pbKs,show(){const {N,G}=pbMg();if(N.length<2&&!tdLast())return go('pb');G.forEach((g,i)=>ksOf('s'+i,g.map(q=>q.k)));
  app.innerHTML=bar(`<button class="back" data-act="pbGo">‹ 問題彙整</button><div class="title">合併差不多的問題</div>`)
  +`<main><p class="note">合在一起的，彙整、報告、講稿都算同一種。各地點原本記的不會變，之後按「✏️ 修改」可以拆開。</p>
    ${G.length?`<h2>看起來是同一個意思</h2>${G.map((g,i)=>ksCard('s'+i)).join('')}<p class="note">不一樣的就取消打勾。</p>`:''}
    <h2>全部的問題（${N.length}）</h2><div class="panel">${N.map(r=>ksRow('all',r)).join('')}</div></main>${ksDock()}`}};

/* ---------- 問題彙整：一種問題，全部地點在這裡一起改 ---------- */
/* 現在看的這一種（待處理和已解決的）。範圍跟彙整頁選的一樣 */
const pbfL=()=>{const {S,name}=pbScope(),A=[...S.open,...S.ok].filter(q=>q.key===view.pid);return {S,name,L:S.X.flatMap(x=>A.filter(q=>q.x===x))}},pbfK=q=>q.sid+':'+q.id;
/* 文字框照字數長高，不然寫得長的只看得到前兩行。新的手機會自己長（field-sizing），舊的照字數估 */
const pbRows=t=>Math.min(8,Math.max(2,t.split('\n').reduce((a,l)=>a+Math.ceil((l.length||1)/17),0)));
PG.pbf={dock:()=>tdLast()?tdMsg():'',show(){const {S,name,L}=pbfL(),{pg}=radio.cfg;if(!L.length)return go('pb');const W=view.w=ISS.ways(L).map(w=>({...w,k:L.filter(q=>q.do.trim()===w.s).map(pbfK),at:[...new Set(L.filter(q=>q.do.trim()===w.s).map(q=>q.at))]})),U=ISS.under(view.pid,pg),raw=new Map(L.map(q=>[q.key0,q.t0]));
  const sel=(f,O,lab)=>{const v=ISS.same(L,f);return `<label class="fld"><span>${lab}</span><select data-pbg2="${f}">${kOpt([...(v===null?[['__','各地點不一樣']]:[]),...O],v===null?'__':v)}</select></label>`};
  app.innerHTML=bar(`<button class="back" data-act="pbGo">‹ 問題彙整</button><div class="title">修改問題</div>`)
  +`<main>${name?`<p class="note">只有：${esc(name)}。要改全部地點，先回上一頁選「全部」。</p>`:''}
    <div class="panel form"><label class="fld full"><span>問題的名稱</span><input data-pbn value="${esc(L[0].t)}" maxlength="${ISS.LEN.t}" autocomplete="off"></label>${sel('lv',ISS.LV,'急迫程度')}${sel('ask',ISS.ASK,'要上級協助什麼')}</div>
    <h2>建議作法${W.length>1?`（${W.length} 種寫法）`:''}</h2><div class="panel">${(W.length?W:[{s:'',k:L.map(pbfK),at:[]}]).map((w,i)=>`<div class="tdy">${W.length>1?`<div class="pbh"><small>${esc(w.at.join('、'))}</small>${w.s?`<button class="chip" data-act="pbWay" data-i="${i}">全部用這個</button>`:''}</div>`:''}<textarea data-pbw="${i}" rows="${pbRows(w.s)}" maxlength="${ISS.LEN.do}" aria-label="建議作法" placeholder="例：更換接地箱">${esc(w.s)}</textarea></div>`).join('')}</div>
    <h2>各地點的現場狀況（${ISS.many(L)}）</h2><div class="panel">${L.map(q=>`<div class="tdy" data-k="${esc(pbfK(q))}"><div class="pbh"><b>${esc(q.at)}</b>${q.sub?`<small>原本：${esc(q.sub)}</small>`:''}<button class="chip" data-act="pbEdit" data-s="${q.sid}" data-id="${esc(q.id)}">照片、其他 ›</button></div><textarea data-pbd rows="${pbRows(q.d)}" maxlength="${ISS.LEN.d}" aria-label="${esc(q.at)}的現場狀況" placeholder="例：箱蓋鏽穿，打不開">${esc(q.d)}</textarea><select data-pbt aria-label="${esc(q.at)}的處理進度">${kOpt(ISS.ST,q.st)}</select></div>`).join('')}</div>
    ${U.length?`<h2>合併在這裡的</h2><div class="panel">${U.map(([k,t])=>`<div class="pbh tdw"><b>${esc(raw.get(k)||t)}</b><button class="chip" data-act="pbSplit" data-k="${esc(k)}">拆開</button></div>`).join('')}</div>`:''}
    <button class="b" data-act="pbMrg" style="margin-top:14px">🧩 和別的問題合併</button></main>${PG.pbf.dock()}`}};
/* 改這一種裡的幾筆：ks＝哪幾筆 */
function pbfSet(ks,ch){if(!pbOk())return;for(const k of ks){const i=k.indexOf(':'),x=radio.st.find(y=>y.id===k.slice(0,i)),q=x&&pbList(x).find(q=>q.id===k.slice(i+1));if(q)pbPut(ISS.edit(x,q,ch,rNow()))}}
async function pbfName(t){const v=t.value.trim(),{L}=pbfL(),{pg}=radio.cfg,old=L[0].t;if(!v||v===old){t.value=old;return v||toast('問題的名稱不能空白')}
  const k=ISS.root(ISS.tkey(v),pg),hit=pbNames().find(q=>q.k===k&&k!==view.pid);if(hit&&!await ask(`已經有「${hit.t}」這個問題（${hit.n} 處）。要合併成同一個嗎？`,'合併')){t.value=old;return}
  const m=await pbUnite(pbNames().filter(q=>q.k===view.pid),{t:v});if(!m){t.value=old;return}
  /* 併到別的（自己打的剛好是選單上的名稱也算）：這一頁跟著換過去。只改名稱就只換底下那一列，整頁換掉的話，接著點的那一下會落空 */
  const to=ISS.root(view.pid,radio.cfg.pg);if(to!==view.pid){view.pid=to;soRender()}else pbfDock();toast(m)}
const pbfDock=()=>{const d=$('.dock');if(d)d.outerHTML=PG.pbf.dock();else if(tdLast()){app.insertAdjacentHTML('beforeend',PG.pbf.dock());document.documentElement.classList.add('docked')}};

/* ---------- 按鈕、欄位 ---------- */
Object.assign(ACT,{
  tdGo(){TD.back=TD.ids=null;go('tidy')},tdRet(){const y=TD.back?TD.back.y:0;TD.back=null;go('tidy');scrollTo(0,y)},tdUndo,tdTab(b){TD.tab=b.dataset.v;TD.f='';TD.ids=null;view.ks=view.wd=null;render();scrollTo(0,0)},tdOpen(b){tdOpen(b.dataset.id)},
  tdField(b){TD.f=b.dataset.p;TD.ids=null;render();scrollTo(0,0)},
  tdWord(b){TD.w=b.dataset.p;view.ks=view.wd=null;render();scrollTo(0,0)},
  /* 刪掉的設備不用再記「不是重複」 */
  async tdNot(b){const L=tdPick(b),on=new Set(radio.st.map(x=>x.id)),nd=radio.cfg.nd.filter(s=>s.split('|').every(id=>on.has(id)));if(await tdDo({cfg:{nd:[radio.cfg.nd,[...new Set([...nd,...TIDY.pairs(L)])]]}},`${RADIO.nameOf(L[0])} 不是重複`))soRender()},
  tdJoin(b){const L=tdPick(b);TD.join={ids:L.map(x=>x.id),on:new Set(L.map(x=>x.id)),pick:{},plan:null};go('tdj')},tdJoinRun,
  tdjTick(b){const {on}=TD.join,id=b.dataset.id;if(!on.delete(id))on.add(id);TD.join.pick={};TD.join.plan=null;soRender()},
  async tdDel(b){const L=tdPick(b),id=await choose('刪除哪一筆？','選了之後還會再確認。',L.map(x=>[x.id,`${tdId(x)}（${RADIO.unitLabel(x.unit)||'沒有填單位'}）`,'danger'])),x=L.find(y=>y.id===id);if(!x)return;const sp=svProjOf(x),n=sp?sp.photos.length:0;
    if(!await ask2(`刪除「${tdId(x)}」？`,`這${RADIO.kindOf(x).q}的基本資料、${n?`${n} 張照片、`:''}平面圖、記下來的問題都會一起刪除，無法復原。要留著的話，改用「合成一臺」。`))return;if(!await stDrop(x))return toast('刪除失敗，資料都還在：請關閉 App 重開後再試');soRender();toast('已刪除')},
  tdShips(b){TD.tab='ship';for(const x of tdPick(b)){const s=x.kind==='fixed'&&TIDY.ship(x);if(s)TD.ship.set(x.id,{type:'',...s})}render();scrollTo(0,0)},
  tdShip(b){const x=radio.st.find(q=>q.id===b.dataset.id);if(!x)return;if(!TD.ship.delete(x.id))TD.ship.set(x.id,tdShipOf(x));b.closest('.tds').outerHTML=tdShipRow(x);const d=$('.dock');if(d&&TD.ship.size>0)d.outerHTML=tdDock();else soRender()},
  tdShipRun,tdShipOne(){const x=curSt();if(x)tdShipOne(x)},tdBack(b){const x=radio.st.find(q=>q.id===b.dataset.id);if(x)return tdBack(x)},
  ksTick(b){const id=b.dataset.i,S=ksOf(id),y=!S.on.delete(b.dataset.v);if(y)S.on.add(b.dataset.v);b.classList.toggle('on',y);b.setAttribute('aria-pressed',y);ksSet(id)},
  ksRun(b){const id=b.dataset.i,to=ksTo(id);if(to)return ksP().run(new Set(ksOf(id).on),to)},
  pbMrg(){go('pbm')},pbFix(b){go('pbf',b.closest('[data-pbk]').dataset.pbk)},/* 別處寫的作法會被換掉，所以要能復原。字從格子裡拿：可能剛改過 */
  async pbWay(b){if(!pbOk())return;const s=b.closest('.tdy').querySelector('textarea').value,{L}=pbfL(),now=rNow(),is=L.filter(q=>q.do!==s).map(q=>[pbGet(q.sid,q.id)||null,ISS.edit(q.x,q,{do:s},now)]).filter(q=>q[1]);
    if(!is.length)return toast('已經都一樣了');if(await tdDo({is},`${is.length} 處換成同一個建議作法`)){soRender();toast(`${is.length} 處換成同一個建議作法`)}},
  async pbSplit(b){const {pg}=radio.cfg,k=b.dataset.k,t=ISS.nameOf(k,pg);if(await tdDo({cfg:{pg:[pg,ISS.split(pg,k,rNow())]}},`拆開「${t}」`)){soRender();toast(`已拆開，「${t}」自己算一種`)}}});
FLD.push((e,t)=>{const d=t.dataset,fin=e.type==='change',v=t.value;
  if(d.td!==undefined){if(!fin)return true;if(d.td==='kind'){TD.kind=v;TD.f=TD.w='';TD.ids=null}else if(d.td==='f'){TD.f=v;TD.ids=null}else if(d.td==='w')TD.w=v;
    else if(v){const f=TIDY.field(tdKind(),TD.f),L=tdLeft(f),now=rNow();if(L.length)tdDo({st:L.map(x=>[x,TIDY.set(x,f.p,'',v,now).x])},`${L.length} 處標成${RADIO.NAV[v]}`).then(ok=>{soRender();if(ok)toast(`已把 ${L.length} 處的「${f.l}」標成${RADIO.NAV[v]}`)});return true}
    view.ks=view.wd=null;render();scrollTo(0,0);return true}
  if(d.tdf!==undefined){if(fin){const x=radio.st.find(q=>q.id===d.tdf),f=TIDY.field(tdKind(),TD.f);if(x&&f)tdFill(x,f,v)}return true}
  if(d.tdj!==undefined){if(fin){if(d.tdj==='*plan')TD.join.plan=+v;else TD.join.pick[d.tdj]=+v}return true}
  if(d.tds!==undefined){const s=TD.ship.get(d.id);if(s)s[d.tds]=v;return true}
  if(d.ks!==undefined){if(!fin)return true;const S=ksOf(d.ks),old=S.to;if(v!=='new'){S.to=v;ksSet(d.ks)}else kAsk(ksP().pre==='叫做：'?'問題的名稱':'改成什麼？',S.own||(ksTo(d.ks)||{}).t||'',{max:60}).then(s=>{if(s){S.own=s;S.to='own'}else S.to=old;ksSet(d.ks)});return true}
  if(d.pbn!==undefined){if(fin&&pbOk())pbfName(t);return true}
  if(d.pbg2!==undefined){if(fin&&v!=='__'){pbfSet(pbfL().L.map(pbfK),{[d.pbg2]:v});const o=t.querySelector('option[value="__"]');if(o)o.remove()}return true}
  if(d.pbw!==undefined){pbfSet(view.w[+d.pbw]?view.w[+d.pbw].k:pbfL().L.map(pbfK),{do:v});return true}
  if(d.pbd!==undefined){pbfSet([t.closest('[data-k]').dataset.k],{d:v});return true}
  if(d.pbt!==undefined){if(fin)pbfSet([t.closest('[data-k]').dataset.k],{st:v});return true}
  return false});
