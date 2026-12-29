/* 車裝臺、船臺共用：架設位置的建議／確認／移動、線長、提醒、架設報告，以及整套畫面。由 tools/build-radio.js 接進無線電大師，丈量大師沒有這一段。
 * 尺寸、位置清單、規則、車身船身的圖是各自的，寫在 car.js、boat.js */
/*@@PURE-START*/
/* ================= 會移動的設備：架設位置規劃（純邏輯） =================
 * 俯視圖座標：車頭（船頭）朝上，x＝由中線往圖的右邊為正，y＝由頭往尾，單位 mm；z＝高度（m，用來估線長、看高低）。
 * 「位置」的文字就是存檔內容，也是找座標的鑰匙：改字會讓已經存的設備找不到位置，所以只能新增、不可以改名。 */
const MOB=(()=>{
  const LR=(n,x,y,z,h)=>[[n.replace('#','右側'),x,y,z,h],[n.replace('#','左側'),-x,y,z,h]];
  /* 沿著點畫平滑曲線（Catmull–Rom），車身、船身才不會有稜角；close＝頭尾相接。同一點放兩次＝那裡要有角（那一段不內插，不然會多繞一個小圈） */
  function curve(p,close,n=5){const o=[],N=p.length,at=i=>close?p[(i+N)%N]:p[Math.min(N-1,Math.max(0,i))];
    for(let i=0;i<(close?N:N-1);i++){const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)],dup=b[0]===c[0]&&b[1]===c[1];for(let k=0;k<(dup?1:n);k++){const t=k/n,t2=t*t,t3=t2*t;o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3)))}}
    if(!close)o.push(p[N-1]);return o}
  /* 只寫右半邊，左半邊照鏡子（頭尾兩點在中線上） */
  const mir=p=>[...p,...p.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  /* 圓角長方形（四個角各取 4 點；用上面的曲線公式畫直角會往外凸） */
  const box=(x0,y0,x1,y1,r=0)=>[[x1-r,y0+r,-90],[x1-r,y1-r,0],[x0+r,y1-r,90],[x0+r,y0+r,180]].flatMap(([x,y,a])=>(r?[0,30,60,90]:[0]).map(k=>{const q=(a+k)*Math.PI/180;return [x+r*Math.cos(q),y+r*Math.sin(q)]}));
  const m1=v=>v.toFixed(1).replace(/\.0$/,''),NOT='（建議，尚未確認）';
  /* 兩個設備的直線距離（m），高低差也算：貨車車頂的天線離儀表板，水平只有 0.7 m，實際上超過 1 m。沒有裝的（off）＝無限遠 */
  const dist=(a,b)=>a.off||b.off?Infinity:Math.hypot((a.x-b.x)/1000,(a.y-b.y)/1000,a.z-b.z);
  const GAP=1,PMAX=5;/* 天線之間至少 1 m、面板線最長 5 m：使用者訂的規則 */
  /* d＝這一種設備自己的東西：
   * k 種類代號（資料存在 x[k]）；nm 名稱（type 車種／船型、idk＋id 車牌／船名的欄位與叫法、on 車上／船上、pl 圖那一頁的名稱）；T 車種／船型（每個位置：[名稱, x, y, z, 裝法]）；io 選單分「車內、車外」用的兩個字，out＝哪些裝法算外面；
   * DEV 設備（f 欄位、k 清單與照片分類的代號、L 圖層、ln 接到主機的線、fact＝要到現場看才知道，不可以照建議帶過去、old＝原本就在上面的，不是我們裝的）；
   * list(s,f,hs) 候選位置；seq(y,use,s,c,kx,run) 依序決定位置（use(欄位, 候選, 合不合適)；run(欄位, 位置)＝那條線要多長）；route(設備,位置,y,n) 線的走法；rules(x,y,put) 多的提醒；HOW 每種裝法的說明；MUST 選了就一定要講的；lead／tail 說明的前後多講的話；
   * pick 沒有位置、但有建議值的欄位；bom 材料；rep 報告裡自己的內容；steps 清單 */
  function make(d){const {k:K,T,DEV,HOW,MUST={}}=d,byF=Object.fromEntries(DEV.map(q=>[q.f,q])),hot=new Set(d.hot||[]);
    const size=d.size||(x=>{const c=x[K],t=T[c.type];return {L:c.L||t.L,W:c.W||t.W}});
    const cand=(t,f,hs)=>T[t]?d.list(T[t],f,hs):[];
    const inOut=(t,n)=>{const o=(T[t]?T[t].gps:[]).find(q=>q[0]===n);return o?d.io[d.out.has(o[4])?1:0]:''};
    /* 每一項現在用哪個位置：選過的照選的，還沒選的用建議（ok:false）。建議會跟著前面選的走（seq 的順序）。y0～y1＝圖上畫到哪裡
     * own＝自己打的文字，圖上沒有對應的座標：先放在建議的位置，由使用者用方向鍵移過去 */
    function plan(x){const c=x[K],s=T[c.type];if(!s)return null;const {L,W}=size(x),kx=W/s.W,ky=L/s.L,P={},S={},pt=o=>({x:o[1]*kx,y:o[2]*ky,z:o[3],how:o[4],...(o[4]==='none'?{off:true}:{})}),y={L,W,P,S,y0:(s.win?s.win[0]:0)*ky,y1:s.win?s.win[1]*ky:L,hs:1};
      d.seq(y,(f,A,good)=>{const sg=(good&&A.find(o=>good(pt(o))))||A[0],hit=A.find(o=>o[0]===c[f]),p=pt(hit||sg),mv=(c.pos&&c.pos[f])||[0,0];S[f]=sg[0];
        const na=RADIO.naOf(x,K+'.'+f);P[f]={...p,x:p.x+mv[0],y:p.y+mv[1],at:c[f]||sg[0],ok:!!c[f],own:!!c[f]&&!hit,/* 標了「沒有資料」「不必要」＝沒有要裝，圖上不畫、線也不算 */...(na?{na:RADIO.NAV[na],...(na==='ask'?{}:{off:true})}:{})};if(f==='host')y.hs=Math.sign(Math.round(P.host.x))||1},s,c,kx,(f,p)=>wire(byF[f],p,y,{i:0}).len);return y}
    /* 選單的順序：建議的放第一個 */
    function opts(x,f){const y=plan(x);if(!y)return [];const L=cand(x[K].type,f,y.hs).map(o=>o[0]);return [y.S[f],...L.filter(n=>n!==y.S[f])]}
    /* 線長＝圖上的路徑＋高低差，再多抓一成、加 0.3 m 接頭，進位到半公尺。只是估算，實際以現場拉過為準。n＝已經排了幾條（並排的線要錯開） */
    function wire(q,a,y,n){const r=d.route(q,a,y,n),pts=r.pts.filter((p,j,A)=>!j||Math.hypot(p[0]-A[j-1][0],p[1]-A[j-1][1])>1);
      const m=pts.slice(1).reduce((t,p,j)=>t+Math.hypot(p[0]-pts[j][0],p[1]-pts[j][1]),0)/1000+r.up;return {pts,len:Math.ceil((m*1.1+.3)*2)/2}}
    function cables(x,y=plan(x)){if(!y||y.P.host.off)return [];const n={i:0};
      return DEV.filter(q=>q.ln&&!y.P[q.f].off).map(q=>({f:q.f,n:q.ln,L:q.L,...wire(q,y.P[q.f],y,n),ok:y.P[q.f].ok&&y.P.host.ok}))}
    const lenOf=(x,f)=>(cables(x).find(c=>c.f===f)||{}).len;
    /* 要改的地方：f＝哪一項 */
    function warns(x){const y=plan(x);if(!y)return [];const P=y.P,o=[],put=(f,s)=>o.push({f,s}),g=dist(P.gps,P.ant),w=dist(P.wifi,P.ant),pl=lenOf(x,'panel');
      if(g<GAP)put('gps',`GPS 離無線電天線只有 ${m1(Math.floor(g*10)/10)} m，要 1 m 以上，不然發射時會干擾定位。`);
      if(w<GAP)put('wifi',`WiFi 離無線電天線只有 ${m1(Math.floor(w*10)/10)} m，要 1 m 以上。`);
      if(pl>PMAX)put('panel',`面板線約 ${m1(pl)} m，超過 5 m：主機或面板要靠近一點。`);
      if(d.rules)d.rules(x,y,put);
      for(const q of DEV)if(P[q.f].own&&!(x[K].pos&&x[K].pos[q.f]))put(q.f,`「${P[q.f].at}」是自己打的位置：到「${d.nm.pl}」用方向鍵移到實際的地方，線長才會準。`);
      return o}
    /* 選了這個位置就一定要講的（平面圖頁有完整說明）：會勘清單和架設報告都會印出來 */
    const must=(x,f)=>{const y=plan(x),p=y&&y.P[f];return p&&!p.own&&!p.off&&MUST[p.how]||''};
    /* 選到一項時的說明：為什麼放這裡、要注意什麼 */
    function tip(x,f){const y=plan(x);if(!y||y.P[f].na&&y.P[f].off)return '';const p=y.P[f],o=d.lead(x,f,y,p);
      if(f==='ant'&&!p.own&&Math.sign(Math.round(p.x))===y.hs)o.push('和主機同一側，饋線最短。');
      if((f==='gps'||f==='wifi')&&!y.P.ant.off)o.push(`離無線電天線約 ${m1(dist(p,y.P.ant))} m（要 1 m 以上）。`);
      const h=!p.own&&HOW[f]&&HOW[f][p.how];if(h)o.push(typeof h==='function'?h(x):h);return [...o,...d.tail(x,f,y,p)].join('')}
    const bom=x=>{const y=plan(x);return y?d.bom(x,y,cables(x,y)):[]};
    /* 沒有位置的欄位（電從哪裡拉…）的建議值；沒有建議就是空白 */
    const sug=(x,f)=>{const q=d.pick.find(q=>q.f===f);if(q)return x[K].type?q.v(x):'';return byF[f]&&!byF[f].fact?(plan(x)||{S:{}}).S[f]||'':''};
    /* 還空著、也沒有標原因的 */
    const bare=(x,f)=>!x[K][f]&&!RADIO.naOf(x,K+'.'+f),asks=x=>[...DEV,...d.pick].filter(q=>RADIO.naOf(x,K+'.'+q.f)==='ask').map(q=>q.n);
    /* 還沒選、可以照建議的項目：f＝欄位、v＝建議值 */
    function left(x){if(!T[x[K].type])return [];const c=x[K],y=plan(x);return [...DEV.filter(q=>!q.fact&&bare(x,q.f)).map(q=>({f:q.f,n:q.n,v:y.S[q.f]})),...d.pick.filter(q=>bare(x,q.f)&&q.v(x)).map(q=>({f:q.f,n:q.n,v:q.v(x)}))]}
    /* 還沒選、而且要到現場看才知道的（沒有建議可以按） */
    const facts=x=>{const c=x[K];return T[c.type]?[...DEV.filter(q=>q.fact&&bare(x,q.f)),...d.pick.filter(q=>bare(x,q.f)&&!q.v(x))].map(q=>({f:q.f,n:q.n})):[]};
    /* 建議的項目一項都還沒選 */
    const fresh=x=>!DEV.some(q=>!q.fact&&x[K][q.f])&&!d.pick.some(q=>q.v(x)&&x[K][q.f]);
    /* 換車種（船型）：原本選的位置在新的裡面沒有、或變成不適合的（hot），就清掉重選（自己打的留著）；移動過的距離也歸零。回傳清掉哪幾項 */
    function retype(x,t){const c=x[K],old=c.type,out=[],at=(t,q)=>cand(t,q.f,1).find(o=>o[0]===c[q.f]);if(old!==t)c.pos={};
      if(T[t]&&old!==t)for(const q of DEV){const n=at(t,q);if(at(old,q)&&(!n||hot.has(n[4]))){c[q.f]='';out.push(q.n)}}
      c.type=T[t]?t:'';return out}
    /* 移動圖上的設備（mm）：不超出圖面太多。沒選過的項目，動了就算選了建議的位置。回傳有沒有動到 */
    function move(x,f,dx,dy){const y=plan(x);if(!y||!y.P[f]||y.P[f].off)return false;const p=y.P[f],c=x[K],q=c.pos[f]||[0,0],lim=(v,a,b)=>Math.min(b,Math.max(a,v)),ex=y.W/2+(d.over?d.over(y):150);
      const nx=lim(p.x+dx,Math.min(-ex,p.x),Math.max(ex,p.x)),ny=lim(p.y+dy,Math.min(y.y0,p.y),Math.max(y.y1,p.y));if(Math.abs(nx-p.x)+Math.abs(ny-p.y)<1)return false;
      if(!c[f])c[f]=y.S[f];c.pos={...c.pos,[f]:[Math.round(q[0]+nx-p.x),Math.round(q[1]+ny-p.y)]};return true}
    const missing=x=>{const {lack,UNIT}=REPORT;return [x[K].type?'':d.nm.type,lack(x,x[K][d.nm.idk],[K+'.'+d.nm.idk],d.nm.id),lack(x,RADIO.unitLabel(x.unit),UNIT,'單位'),lack(x,x.sv.date,['sv.date'],'日期'),...left(x).map(q=>q.n),...facts(x).map(q=>q.n),...asks(x)].filter(Boolean)};
    /* 架設報告的內容（Word 與 PDF 共用）。還沒選的位置照建議印，註明尚未確認 */
    function report(x,ph){const {t,NA,nil,UNIT,pairs,span}=REPORT,B=[],H=REPORT.heads(B),y=plan(x),c=x[K],R=d.rep,w=(l,v,wide,...P)=>[l,t(v)||nil(x,...P),wide],opt=(l,v)=>t(v)?[[l,t(v)]]:[];
      const memo=()=>{if(t(x.sv.note)){H('備註');B.push({t:'p',s:t(x.sv.note)})}H('注意事項');B.push({t:'list',items:R.notes(x)})};
      B.push({t:'title',s:`${RADIO.nameOf(x)}\n無線電${d.kind.n}架設報告`});H('基本資料');
      B.push({t:'kv',rows:pairs([...R.kv(x,y,w,UNIT),w('設備型號',x.model),w('日期',x.sv.date,0,'sv.date'),...opt('主機序號',x.sn),...opt('面板型號',x.head),...opt('安裝日期',x.installed)])});
      if(y){const C=cables(x,y),na=f=>RADIO.naText(x,K+'.'+f),/* pre＝接在位置前面的字；標了原因的改成「lab：原因」 */at=(f,pre='',lab='')=>na(f)?(lab&&lab+'：')+na(f):pre+(y.P[f].ok?y.P[f].at:byF[f].fact?NA:y.P[f].at+NOT),val=f=>t(c[f])||na(f)||(sug(x,f)?sug(x,f)+NOT:NA),len=f=>{const l=C.find(q=>q.f===f);return l?`${l.n}約 ${m1(l.len)} m`:''};
        H('架設位置');B.push({t:'table',head:['項次','項目','位置與作法','照片'],w:[8,20,58,14],al:'cllc',rows:d.steps.map((s,i)=>[String(i+1),s.n,[...R.row(x,s,{at,val,len}),must(x,s.dv)].filter(Boolean).join('\n'),span(ph.filter(q=>q.k===s.k).map(q=>q.n))||'—'])});
        memo();H(R.fig);B.push(...R.figs(x,y));
        H('材料（估算）');B.push({t:'table',head:['品名','規格','數量','說明'],w:[25,17,14,44],al:'llrl',rows:bom(x).map(b=>[b.name,b.spec||'—',`${m1(b.n)} ${b.unit}`,b.note||'—'])});
        const wa=warns(x);if(wa.length)B.push({t:'list',items:wa.map(q=>q.s)});B.push({t:'p',s:`線長照圖上的走法估算，已多抓一成；裁線前請先在${d.nm.on}拉過一次。`,small:1})}
      else memo();
      if(ph.length)B.push({t:'photos',s:'附件　現場照片',items:ph});return B}
    const str=n=>['s',n],far=d.far||6000,kd=d.kind,FS=[...DEV.map(q=>q.f),...d.pick.map(q=>q.f)];
    RADIO.addKind(K,{n:kd.n,pre:kd.pre,steps:d.steps,words:kd.words,renew:kd.renew,/* 沒有車牌、船名的只剩單位，和那裡的固定臺分不出來，所以加「的車」「的船」 */place:x=>{const at=RADIO.unitName(x.unit),id=x[K][d.nm.idk];return id?(x.unit.post?at+' ':'')+id:at&&at+'的'+d.nm.it},
      F:{[K+'.type']:str(10),...Object.fromEntries(Object.entries(kd.F).map(([f,v])=>[K+'.'+f,v])),...Object.fromEntries(FS.map(f=>[K+'.'+f,str(40)]))},
      init(x){const o={type:''};for(const [f,v] of Object.entries(kd.F))o[f]=v[0]==='n'?null:'';x[K]={...o,...Object.fromEntries(FS.map(f=>[f,''])),pos:{}}},
      clean(x,o){const c=x[K],q=o[K]&&typeof o[K]==='object'&&o[K].pos;if(!Object.hasOwn(T,c.type))c.type='';
        for(const e of DEV){const v=q&&typeof q==='object'&&Object.hasOwn(q,e.f)&&q[e.f];if(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)&&(v[0]||v[1]))c.pos[e.f]=v.map(n=>Math.round(Math.min(far,Math.max(-far,n))))}}});
    return {k:K,nm:d.nm,io:d.io,T,DEV,byF,GAP,PMAX,size,plan,opts,inOut,cables,lenOf,warns,tip,must,bom,left,facts,fresh,sug,retype,move,missing,report,m1,dist}}
  return {LR,curve,mir,box,dist,m1,GAP,PMAX,NOT,make};
})();
/*@@PURE-END*/
/* ---------- 圖層與顏色：線的顏色和設備一樣，看顏色就知道是哪一條 ---------- */
Object.assign(FILL,{cbody:'#EEF2F6',cglass:'#DCEAF3',cseat:'#FFFFFF',cdash:'#E2E8EF',cwheel:'#C3CCD6',cbed:'#F8FAFC',chead:'#FFF6D6',ctail:'#F9D9D4',cdev:'#FFFFFF'});
Object.assign(TH_DARK.f,{cbody:'#1A2E4B',cglass:'#24476B',cseat:'#16294A',cdash:'#1E3658',cwheel:'#0A1424',cbed:'#13233C',chead:'#E9D9A0',ctail:'#A8453C',cdev:'#0D1B2E'});
Object.assign(LS,{C_BODY:{s:'#1B2430',w:1,c:7},C_LINE:{s:'#6B7785',w:.7,c:8},C_FAINT:{s:'#AEB6BF',w:.5,c:9},C_GLASS:{s:'#4A6A85',w:.8,c:4},C_SEAT:{s:'#6B7785',w:.8,c:8},C_WHEEL:{s:'#6B7785',w:.6,c:8},C_HID:{s:'#8A96A3',w:.7,dash:1,c:9},C_HOT:{s:'#C0392B',w:1,dash:1,c:1},
  C_HOST:{s:'#0B7285',w:1.4,c:4},C_PANEL:{s:'#7C3AED',w:1.4,c:6},C_ANT:{s:'#C0262D',w:1.4,c:1},C_GPS:{s:'#1F7A4D',w:1.4,c:3},C_WIFI:{s:'#2563EB',w:1.4,c:5},C_PWR:{s:'#A16207',w:1.4,c:2},C_OLD:{s:'#4B5866',w:1.2,c:8},C_INV:{s:'#FFFFFF',w:1,c:7}});
Object.assign(TH_DARK.s,{C_BODY:'#DCE6F2',C_LINE:'#7F95AE',C_FAINT:'#2C4666',C_GLASS:'#6FA8D6',C_SEAT:'#8FA8C2',C_WHEEL:'#5C7896',C_HID:'#6F89A6',C_HOT:'#FF8A65',
  C_HOST:'#7FE3F2',C_PANEL:'#D6A8FF',C_ANT:'#FF7B7B',C_GPS:'#3DDC97',C_WIFI:'#6CB4FF',C_PWR:'#FFD166',C_OLD:'#C3D0DE',C_INV:'#0D1B2E'});
Object.assign(AIA,{C_BODY:'Q-VHCL-BODY',C_LINE:'Q-VHCL-DETL',C_FAINT:'Q-VHCL-DETL',C_GLASS:'Q-VHCL-GLAZ',C_SEAT:'Q-VHCL-SEAT',C_WHEEL:'Q-VHCL-DETL',C_HID:'Q-VHCL-HIDN',C_HOT:'Q-VHCL-HIDN',
  C_HOST:'T-COMM-EQPM',C_PANEL:'T-COMM-PANL',C_ANT:'T-COMM-ANTN',C_GPS:'T-COMM-GPS',C_WIFI:'T-DATA',C_PWR:'E-POWR-CIRC',C_OLD:'Q-VHCL-EQPM',C_INV:'T-COMM-EQPM'});
/* 種類 → {M 純邏輯, …畫面上的字與圖}：由 car.js、boat.js 用 addMob 登記 */
const MB={},mbOf=x=>MB[x.kind];
const mbShort=(M,f)=>M.byF[f].s||RADIO.stepBy[M.byF[f].k].s;
/* 設備符號：主機、面板、電瓶照實際大小（APX 6500 主機約 18×22 公分），天線是示意；船比較大，k＝放大幾倍才看得到。填滿＝確認過，空心＝還沒確認 */
const MBR={host:140,panel:105,ant:70,gps:90,wifi:70,bat:130,radar:120,comp:90};/* 符號大約多大（mm，由中心算起）：平面圖的牽線停在這個距離 */
function mbSym(d,f,p,L,k=1){const {x,y}=p,I=p.ok?'C_INV':L,F=p.ok?'k'+f:'cdev',b=(w,h,r)=>d.poly(MOB.box(x-w*k/2,y-h*k/2,x+w*k/2,y+h*k/2,r*k),L,F,true,1.3),ln=(a,c,e,g,Q=I,w=.8)=>d.line(x+a*k,y+c*k,x+e*k,y+g*k,Q,w);
  if(f==='host'){b(190,226,18);for(const q of [-50,0,50])ln(q,-80,q,80)}
  else if(f==='panel'){b(200,84,20);d.poly(MOB.box(x-70*k,y-24*k,x+30*k,y+24*k,6*k),I,null,true,.8);d.circle(x+68*k,y,16*k,I)}
  else if(f==='bat'){b(250,176,14);ln(-85,0,-35,0,I,1.2);ln(-60,-25,-60,25,I,1.2);ln(35,0,85,0,I,1.2)}
  else if(f==='gps'){b(120,120,30);d.circle(x,y,22*k,I);for(const [a,c] of [[0,-1],[0,1],[-1,0],[1,0]])ln(a*34,c*34,a*52,c*52,I,1)}
  else if(f==='radar'){d.circle(x,y,118*k,L,F);d.poly(MOB.box(x-92*k,y-20*k,x+92*k,y+20*k,8*k),I,null,true,1)}
  else if(f==='comp'){d.circle(x,y,86*k,L,F);d.poly([[x,y-62*k],[x+22*k,y],[x,y+62*k],[x-22*k,y]],I,null,true,1);ln(-22,0,22,0)}
  else{d.circle(x,y,44*k,L,F);const arc=(r,a0,a1)=>d.poly(Array.from({length:9},(_,i)=>{const a=(a0+(a1-a0)*i/8)*Math.PI/180;return [x+r*k*Math.cos(a),y+r*k*Math.sin(a)]}),L,null,false,.8);
    if(f==='ant')for(const r of [88,134])for(const a of [0,180])arc(r,a-42,a+42);else for(const r of [86,132,178])arc(r,-132,-48)}}
/* 平面圖：設備、線路，名稱放在兩邊用細線牽過去，不會壓到車身、船身。sel＝選到的那一項；title＝圖上方多印一行（單獨存成圖片時才知道是哪一臺） */
function mbTop(x,o={}){const U=mbOf(x),{M}=U,y=M.plan(x),k=U.k(y),m=1520*k,fs=(y.W+2*m)*.0315,d=new Dw((y.W+2*m)*1.15),hw=y.W/2,{y0,y1}=y,C=M.cables(x,y),P=y.P,D=M.DEV.filter(q=>!P[q.f].off);
  U.body(d,x,{fs});d.poly([[-hw-m,y0],[-hw-m,y0]],'HIT',null);d.poly([[hw+m,y0],[hw+m,y0]],'HIT',null);
  for(const c of C){d.poly(c.pts,c.L,null,false,c.f===o.sel?1.9:1.1);if(!c.ok)kDash(d)}
  for(const q of D)mbSym(d,q.f,P[q.f],q.L,k);
  /* 中間的設備（面板、GPS）往字比較少的那一邊 */
  const side={1:[],[-1]:[]},mk=f=>{const p=P[f],ls=p.ok||!M.byF[f].fact?KIT.wrap(p.at,9):[],l=C.find(c=>c.f===f);return {f,p,y:p.y,ls,len:l&&l.len,h:fs*(1.25+ls.length*1.1+(l?1.1:0))}},rest=[];
  for(const q of D){const s=Math.abs(P[q.f].x)<60*k?0:Math.sign(P[q.f].x),z=mk(q.f);if(s)side[s].push(z);else rest.push(z)}
  const sum=a=>a.reduce((t,q)=>t+q.h,0);for(const z of rest.sort((a,b)=>b.h-a.h))side[sum(side[1])<sum(side[-1])?1:-1].push(z);
  for(const s of [1,-1])for(const q of KIT.stack(side[s],y0-fs*.5,y1+fs*.5,fs*.55)){const X=s*(hw+m-fs*8.5),{L,fact}=M.byF[q.f],an=s>0?'start':'end',ok=q.p.ok;
      if(q.f===o.sel)d.rect(s>0?X-fs*.4:X-fs*8.2,q.t-fs*.15,fs*8.6,q.h+fs*.3,'FSEL',null,.8);
      /* 牽線停在設備旁邊，不蓋住符號 */
      const ex=s*(hw+70*k),ey=q.t+fs*.62,dl=Math.hypot(ex-q.p.x,ey-q.p.y),u=1-Math.min(1,MBR[q.f]*k/dl);
      d.poly([[X-s*fs*.3,ey],[ex,ey],[ex+(q.p.x-ex)*u,ey+(q.p.y-ey)*u]],L,null,false,.5);
      let t=q.t+fs;d.text(X,t,mbShort(M,q.f)+(ok?'':fact?'（未確認）':'（建議）'),fs*1.08,L,an,0,true);for(const l of q.ls){t+=fs*1.1;d.text(X,t,l,fs*.94,ok?'TEXT':'NOTE',an)}if(q.len){t+=fs*1.1;d.text(X,t,`線約 ${M.m1(q.len)} m`,fs*.86,'NOTE',an)}
      kHitBox(d,s>0?X-fs*.4:X-fs*8.2,q.t-fs*.2,s>0?X+fs*8.2:X+fs*.4,q.t+q.h+fs*.2,q.f)}
  const R=190*k;if(o.sel&&P[o.sel]&&!P[o.sel].off){const p=P[o.sel];d.circle(p.x,p.y,R,'FSEL')}
  for(const q of D)kHitBox(d,P[q.f].x-R,P[q.f].y-R,P[q.f].x+R,P[q.f].y+R,q.f);
  const [nose,sl,sr]=U.dir;d.text(0,y0-fs*.9,nose,fs,'NOTE');d.text(-hw*.5,y1+fs*1.5,sl,fs*.9,'NOTE');d.text(hw*.5,y1+fs*1.5,sr,fs*.9,'NOTE');
  if(o.title)d.text(0,y0-fs*2.8,[x[M.k][M.nm.idk],x.code,M.T[x[M.k].type].n].filter(Boolean).join('　'),fs*1.25,'TEXT','middle',0,true);
  return d}
/* 整張圖平移（把側面圖接在俯視圖下面） */
function mbShift(d,dx,dy){for(const q of d.p){if(q.t==='l'){q.x1+=dx;q.x2+=dx;q.y1+=dy;q.y2+=dy}else if(q.t==='p')q.pts=q.pts.map(([x,y])=>[x+dx,y+dy]);else if(q.t==='c'){q.cx+=dx;q.cy+=dy}else{q.x+=dx;q.y+=dy}}}
/* 小圖上的圓點與名稱：L＝[{f 設備, p 位置, X, Y}]，r＝圓點半徑，segs＝也要避開的線。名稱自動避開彼此 */
function mbDots(d,M,L,fs,r,segs=[]){const g=L.map(a=>{const q=M.byF[a.f];d.circle(a.X,a.Y,r,q.L,a.p.ok?null:'cdev');if(a.p.ok)d.p[d.p.length-1].fill='k'+a.f;return {...a,q,w:tw(mbShort(M,a.f),fs)*1.12,h:fs*1.1}});
  const e=r*12/58,at=TAGS.place(g.map(a=>({w:a.w,h:a.h,c:TAGS.around({x0:a.X-r,y0:a.Y-r,x1:a.X+r,y1:a.Y+r},a.w,a.h,r*18/58)})),{rects:g.map(a=>({x0:a.X-r-e,y0:a.Y-r-e,x1:a.X+r+e,y1:a.Y+r+e,wt:4})),segs}),h=r*170/58;
  g.forEach((a,i)=>{d.text(at[i][0],at[i][1]+fs*.36,mbShort(M,a.f),fs,a.q.L,'middle',0,true);d.p[d.p.length-1].halo=1;kHitBox(d,a.X-h,a.Y-h,a.X+h,a.Y+h,a.f)})}
/* ---------- 畫面 ---------- */
const mbSel=x=>view.kf&&mbOf(x).M.byF[view.kf]?view.kf:'host';
const mbWarn=(x,L)=>mbOf(x).M.warns(x).filter(w=>!L||L.includes(w.f)).map(w=>`<p class="warn" style="margin:0">⚠ ${esc(w.s)}</p>`).join('');
const mbName=(M,t)=>t?M.T[t].n:'';
/* 還沒選車種（船型）：看圖選一種。照片不用等選好才能加 */
const mbPick=x=>{const {M,thumb,pickNote}=mbOf(x);return `<div class="panel pad stack" style="margin-bottom:10px"><b>先選${M.nm.type}</b><p class="note" style="margin:0">${pickNote}還沒選也可以先加照片。</p>
  <div class="cpick">${Object.keys(M.T).map(t=>`<button data-act="mbType" data-v="${t}">${toSVG(thumb(t),0,0,TH_DARK)}<span>${esc(mbName(M,t))}</span></button>`).join('')}</div></div>`};
function mbInfo(x){const U=mbOf(x),{M}=U,F=stForm(x),{T,Dt}=F,c=x[M.k];
  return `<div class="panel form">
      <label class="fld full"><span>${M.nm.type}${F.na(M.k+'.type')}</span><select data-kd="type"><option value="">選${M.nm.type}…</option>${Object.keys(M.T).map(k=>`<option value="${k}" ${k===c.type?'selected':''}>${esc(mbName(M,k))}</option>`).join('')}</select></label>
      ${U.own(F,M.T[c.type])}
      ${F.unit}
      ${T('code','設備編號',`例：${RADIO.kindOf(x).pre}001`,'fld','enterkeyhint="done"')}${T('sn','主機序號')}
      ${F.dup}
      ${T('model','設備型號','','fld full')}
      ${T('head','操作面板型號')}${Dt('installed','安裝日期')}
      <label class="fld full"><span>備註</span><textarea data-rs="note" placeholder="${U.memo}">${esc(x.note)}</textarea></label>
    </div>
    <details class="panel" style="margin-top:10px" data-sec="msz:${x.id}"${isOpen('msz:'+x.id,U.szOn(c))?' open':''}><summary>${U.szT}</summary><div class="form" style="border-top:1px solid var(--line)">
      ${U.sz(F,M.T[c.type])}</div></details>
    <button class="b primary" data-act="stTab" data-v="sv" style="margin:14px 0 4px">📋 下一步：選架設位置</button>
    <h2>管理</h2>
    ${stManage(x)}`}
/* 可以照建議的一次全選；要到現場看才知道的（船上電壓、雷達…）不會跟著選 */
const mbAllBtn=x=>{const {M}=mbOf(x),n=M.left(x).length;return n?`<button class="b primary" data-act="mbAll" style="margin:10px 0">✓ ${M.fresh(x)?'全部':`剩下的 ${n} 項`}照建議</button>`:''};
const mbLead=x=>{const U=mbOf(x),{M}=U,n=M.left(x).length,z=M.facts(x);return `<div id="mblead">${kCan(U.strip(x),'mbRow',U.stripLab,'flat')}
    ${n?`<p class="note">${M.fresh(x)?'現在都是建議的位置（空心的圈），還沒確認':`空心的圈是建議的位置，還有 ${n} 項沒確認`}。看過可以就按下面，不一樣的再改。</p>${mbAllBtn(x)}`:z.length?'':`<p class="note">位置都選好了，要移動一點點，到「${M.nm.pl}」。</p>`}
    ${z.length?`<p class="note">要到${M.nm.on}看過才知道，不會照建議帶過去的：<b>${z.map(q=>esc(q.n)).join('、')}</b>。請在下面選。</p>`:''}</div>`};
const mbCan=x=>{const U=mbOf(x);return kCan(mbTop(x,{sel:mbSel(x)}),'mbTap',U.fig+'，點設備可以選取')};
function mbPlan(x){const U=mbOf(x),{M}=U,C=M.cables(x),b=M.bom(x);
  return `<div id="mbcan">${mbCan(x)}</div>
    <div class="panel pad stack" style="margin-top:10px">${mbTip(x)}</div>${mbAllBtn(x)}
    ${U.more?`<h2>${U.more}</h2><div id="mbmore">${U.draw(x)}</div>`:''}<h2>線長與材料（估算）</h2>
    <div class="panel pad"><div class="tbl"><table style="min-width:0"><tbody>${b.map(q=>{const c=C.find(z=>z.n===q.name);return `<tr><td>${c?`<span class="kln"><i class="ksw" style="background:${TH_DARK.s[c.L]}"></i>${esc(q.name)}</span>`:esc(q.name)}${q.spec?`<br><small style="color:var(--muted)">${esc(q.spec)}</small>`:''}</td><td class="n"><b>${M.m1(q.n)}</b> ${esc(q.unit)}</td><td><small style="color:var(--muted)">${esc(q.note)}</small></td></tr>`}).join('')}</tbody></table></div>
      <p class="note" style="margin:6px 0 0">線長照圖上的走法估算，已多抓一成。裁線前先在${M.nm.on}拉一次。</p></div>
    <div class="stack" style="margin:14px 0 30px"><button class="b primary" data-act="stReport">📄 匯出架設報告（Word／PDF）</button>
      <div class="two"><button class="b" data-act="mbPNG">存成圖片</button><button class="b" data-act="mbDXF">匯出 CAD</button></div></div>`}
function mbTip(x){const U=mbOf(x),{M}=U,f=mbSel(x),p=M.plan(x).P[f],q=M.byF[f],no=p.na&&p.off;return `<div><b>${esc(q.n)}</b>　${no?'':p.ok||!q.fact?esc(p.at):''}${p.ok?'':`　<span class="ktag">${no?p.na+'，圖上不畫':p.na?p.na+'，要再問':q.fact?p.off?`還沒確認，圖上先當作「${esc(p.at)}」`:'還沒確認在哪裡，圖上先放在常見的地方':'建議，還沒確認'}</span>`}</div>${mbWarn(x)}<p class="note" style="margin:0">${esc(M.tip(x,f))}</p>${p.off?'':`<p class="note" style="margin:0">方向鍵按一下移 ${U.step(x)/10} 公分，按住會一直走。</p>`}`}
/* 底下固定一排：選哪個設備、放哪裡、方向鍵。不用在圖上拖。要上船看的，寫出圖上現在放在哪裡，按「確認」才知道確認了什麼 */
function mbDock(x,t){const {M}=mbOf(x),c=x[M.k];if(t!=='plan'||!c.type)return '';const f=mbSel(x),p=M.plan(x).P[f],mv=c.pos[f],L=M.opts(x,f),own=p.own?[[p.at,p.at]]:[],GP=f==='gps'?M.io.map(g=>({g,o:L.filter(o=>M.inOut(c.type,o)===g).map(o=>[o,o])})):L.map(o=>[o,o]);
  const op=A=>A.map(d=>[d.f,mbShort(M,d.f)]),old=M.DEV.filter(d=>d.old),dv=old.length?[{g:'無線電設備',o:op(M.DEV.filter(d=>!d.old))},{g:M.nm.on+'原有的',o:op(old)}]:op(M.DEV);
  return `<div class="dock"><div class="kd"><div class="kd-s">${kSel('f','選設備',dv,f)}${kSel('at','放在哪裡',[...(p.ok?[]:[['',p.na||(M.byF[f].fact?(p.off?'':'在')+p.at+'？':'建議：'+p.at)]]),...own,...GP,['__own','✏️ 自己打…']],p.ok?p.at:'')}</div>
    <div class="kd-n">${kArrows()}<button type="button" class="t" data-act="${p.ok?'mbHome':'mbOK'}" ${p.ok?mv?'':'disabled':p.na&&p.off?'disabled':''}>${p.ok?'放回原位':'✓ 確認'}</button></div></div></div>`}
/* 換了內容之後只換看得到的那幾塊；方向鍵按住的時候只換圖，按鈕不能動 */
const mbDraw=x=>{const c=$('#mbcan'),m=$('#mbmore');if(c)c.innerHTML=mbCan(x);if(m)m.innerHTML=mbOf(x).draw(x)};
function mbSet(x){if(stTabOf(x)==='plan')return kRedraw(x);
  const a=$('#svrows'),b=$('#mblead');if(b)b.outerHTML=mbLead(x);if(a){a.innerHTML=svRowsHTML(x);const sp=svProjOf(x);if(sp)loadIds(sp.photos)}svProg(x)}
function mbType(x,t){const {M}=mbOf(x),gone=M.retype(x,t);rTouch(x);const at=scrollY;render();scrollTo(0,at);if(gone.length)toast(`換了${M.nm.type}，${gone.join('、')}的位置要重選`)}
/* 登記一種。U：body 車身／船身、strip 清單上面那張小圖、thumb 選種類用的圖、sheet 存成圖片與 CAD 的內容、figs 報告的圖、dir 圖上的方向、k 符號放大幾倍、step 方向鍵一格（mm）、
 * own／sz 自己的欄位、note(列的設備, 線長) 每一列下面的話、more 平面圖頁多放的東西，其他是畫面上的字 */
function addMob(M,U){const K=M.k,dv=q=>q.dv;MB[K]={M,...U};for(const d of M.DEV){FILL['k'+d.f]=LS[d.L].s;TH_DARK.f['k'+d.f]=TH_DARK.s[d.L]}
  addUI(K,{sv:'規劃',rep:'架設報告',geo:false,sub:x=>[!x[K][M.nm.idk]&&'未填'+M.nm.id,mbName(M,x[K].type)||'未選'+M.nm.type,U.also(x[K])].filter(Boolean).join('・'),
    tabs:[['info',U.tab],['sv','架設位置'],['plan',M.nm.pl]],next:U.next,ph:U.ph,
    head:x=>[x[K][M.nm.idk]||`還沒填${M.nm.id}，點這裡填`,[mbName(M,x[K].type),U.also(x[K]),RADIO.unitLabel(x.unit)].filter(Boolean).join('・')||'還沒填單位'],
    page:(x,t,sp)=>t==='info'?mbInfo(x):t==='sv'?stSurveyHTML(x,sp):x[K].type?mbPlan(x):mbPick(x),lead:x=>x[K].type?mbLead(x):mbPick(x),ready:x=>!!x[K].type,dock:mbDock,
    copy:[`${M.nm.type}、架設位置、單位、型號都會複製；${M.nm.id}、主機序號、安裝日期留空，要重新填。`,`${M.nm.id}、主機序號與安裝日期`],
    /* 別臺自己打過的位置，只有同車種（船型）才有參考價值 */
    peers:x=>stOf(K).filter(q=>q[K].type===x[K].type),
    grp:(x,q,o)=>q.p===K+'.gps'?M.inOut(x[K].type,o):'',hint:(x,q)=>M.sug(x,q.p.slice(K.length+1)),
    note(x,q){const f=dv(q),y=M.plan(x),l=M.lenOf(x,f);if(!y)return '';const u=M.must(x,f);
      return `${l?`<p class="note" style="margin:0">${esc(M.byF[f].ln)}約 <b>${M.m1(l)} m</b>${f==='gps'||f==='wifi'?`${y.P.ant.off?'':`・離無線電天線 ${M.m1(M.dist(y.P[f],y.P.ant))} m`}`:f==='panel'?'（最長 5 m）':f==='bat'?'（紅、黑各一條）':''}${u?`<br>${esc(u)}`:''}</p>`:''}${U.note?U.note(x,q,y):''}${mbWarn(x,q.w||[f])}`},
    /* 主機換位置，天線、線長的建議都會跟著變，所以整張清單一起換；換了位置就從那個位置重新移 */
    picked(x,k){delete x[K].pos[k.slice(K.length+1)];rTouch(x);mbSet(x);return true},
    nud:{step(dx,dy){const x=curSt(),f=mbSel(x),s=U.step(x);if(!M.move(x,f,dx*s,dy*s)){const p=M.plan(x).P[f];toast(!p.off?'已經到邊了':p.ok?`選了「${p.at}」，不用移`:`先選${M.byF[f].n}在哪裡`);return false}rTouch(x);return true},live(){mbDraw(curSt())},end(){mbSet(curSt())}},
    report(x){return {miss:M.missing(x),less:x[K].type?'，還沒確認的位置會註明是建議':`，也不會有${U.fig}`,figs:x[K].type?U.figs(x):{},blocks:ph=>M.report(x,ph)}},
    tips:U.tips})}
Object.assign(ACT,{
  mbType(b){const x=curSt();if(x)mbType(x,b.dataset.v)},
  mbAll(){const x=curSt();if(!x)return;const U=mbOf(x),L=U.M.left(x);for(const q of L)x[x.kind][q.f]=q.v;rTouch(x);mbSet(x);toast(`已照建議選好 ${L.length} 項，和${U.real}不一樣的再改`)},
  mbTap(b,e){const x=curSt(),f=kHit(e);if(f&&f!==mbSel(x)){view.kf=f;mbSet(x)}},
  mbRow(b,e){const f=kHit(e),el=f&&app.querySelector(`[data-svr="${mbOf(curSt()).M.byF[f].k}"]`);if(el)el.scrollIntoView({block:'center',behavior:'smooth'})},
  mbOK(){const x=curSt(),f=mbSel(x);x[x.kind][f]=mbOf(x).M.plan(x).S[f];rTouch(x);mbSet(x)},
  mbHome(){const x=curSt();delete x[x.kind].pos[mbSel(x)];rTouch(x);mbSet(x)},
  mbPNG(){const x=curSt(),U=mbOf(x);return kPNG(kFile(x,U.fig),U.sheet(x))},
  mbDXF(){const x=curSt(),U=mbOf(x);return kDXF(kFile(x,U.fig),U.sheet(x))}});
FLD.push((e,t)=>{const k=t.dataset.kd,x=k&&curSt();if(!x||!mbOf(x))return false;if(e.type!=='change')return true;const K=x.kind;
  if(k==='type')mbType(x,t.value);
  else if(k==='f'){view.kf=t.value;mbSet(x)}
  else if(k==='at'){const f=mbSel(x);if(t.value==='__own'){svOwn=x.id+K+'.'+f;stTab[x.id]='sv';render();const el=app.querySelector(`[data-rs="${K}.${f}"]`);if(el)el.scrollIntoView({block:'center'});ownEdit(el)}
    else if(t.value){x[K][f]=t.value;delete x[K].pos[f];rTouch(x);mbSet(x)}}
  return true});
