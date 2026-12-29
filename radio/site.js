/* 站臺：兩座機櫃、電池組、停電能撐多久、鐵塔天線、機房平面圖、設備清單、規劃報告。由 tools/build-radio.js 接進無線電大師，丈量大師沒有這一段。
 * 平常不出現，連點標題 5 下才打開（hide:'siteOn'）；備份、匯入一律照樣帶著站臺的資料 */
/*@@PURE-START*/
/* ================= 站臺規劃（純邏輯） =================
 * 標準配置（v26 起）照使用者給的設備組成圖：rk[0]＝天線系統機櫃、rk[1]＝無線電設備機櫃，旁邊一組電池 bt。
 * v23～v25 存的是舊排法（rk[0]＝無線電、rk[1]＝電源與傳輸，bt 是 null）：照原本的規則算和畫，使用者自己按了才換成標準配置。
 * 機櫃由下往上數 U，at＝設備最下面那一格（從 1 開始）。鐵塔：h＝離塔腳的高度（m）；dir＝朝哪個方向（度，真北 0、正東 90），null＝還沒定。
 * 設備只寫通用的名稱，廠牌型號由使用者自己填在 md：程式和網站是公開的，真實的型號、數量不可以寫進來。 */
const SITE=(()=>{
  const U=44.45,RW=600,IN=482.6,UMIN=9,UMAX=52,MODEL='GTR 8000',NM=['天線系統','無線電設備'],CH=6;
  const CAT={rf:'無線電',flt:'濾波、耦合、避雷',net:'網路與傳輸',pwr:'電源',etc:'其他'};
  /* n 名稱、l 選單上的名稱、e 圖面上常寫的英文、c 分類、u 佔幾 U、kg；ok＝大小查過，其他是一般大小，畫面上都可以改；np＝不算耗電（不用電，或它本身就是電源）；
   * z＝加進來時先放哪裡：hi 上面（線從上面進來）、mid 腰到胸口（常看常修）、lo 下面（重）；old＝舊排法才有的，選單不列，但照樣畫得出來 */
  const LIB=[{k:'g6',n:'GTR 8000',l:'GTR 8000 整組',c:'rf',u:22,ok:1,z:'lo'},{k:'gtr',n:'GTR 8000 基地臺',c:'rf',u:3,kg:22,ok:1,z:'mid'},{k:'ctl',n:'站臺控制器',e:'Site Controller',c:'rf',u:1,z:'mid'},{k:'srmc',n:'接收分配器',e:'Site RMC',c:'rf',u:1,z:'hi'},{k:'jp',n:'接線面板',e:'Junction Panel',c:'rf',u:1,np:1,z:'hi'},
    {k:'txc',n:'發射耦合器',e:'Tx Combiner',c:'flt',u:15,np:1,z:'lo'},{k:'dup',n:'雙工器',e:'Duplexer',c:'flt',u:2,np:1,z:'lo'},{k:'psel',n:'預選濾波器',e:'Receiver Preselector',c:'flt',u:2,np:1,z:'mid'},{k:'rmc',n:'接收耦合器',e:'Receiver Multicoupler',c:'flt',u:1,z:'mid'},{k:'arr',n:'饋線避雷器面板',c:'flt',u:2,np:1,z:'hi'},{k:'comb',n:'雙工器／合路器',c:'flt',u:6,np:1,z:'hi',old:1},
    {k:'sw',n:'網路交換器',e:'LAN Switch',c:'net',u:1,z:'hi'},{k:'rt',n:'站臺路由器',e:'Site Router',c:'net',u:1,z:'hi'},{k:'mwi',n:'微波室內機',c:'net',u:1,z:'hi'},{k:'lte',n:'LTE 路由器',c:'net',u:1,z:'hi'},{k:'odf',n:'光纖終端箱',c:'net',u:1,np:1,z:'hi'},{k:'pp',n:'網路配線架',c:'net',u:1,np:1,z:'hi'},
    {k:'ups',n:'不斷電主機',e:'UPS',c:'pwr',u:2,kg:32,va:3000,np:1,ok:1,z:'lo'},{k:'bat',n:'不斷電電池箱',e:'UPS Battery',c:'pwr',u:3,np:1,z:'lo'},{k:'poe',n:'PoE 電源',e:'PoE Power',c:'pwr',u:2,z:'lo'},{k:'pdu',n:'電源分配器',c:'pwr',u:1,np:1,z:'lo'},{k:'rect',n:'整流器（48 V）',c:'pwr',u:2,np:1,z:'lo'},
    {k:'vent',n:'通風面板',c:'etc',u:1,np:1,lt:1,z:'mid'},{k:'blank',n:'盲蓋板',c:'etc',u:1,np:1,lt:1,z:'mid'},{k:'wire',n:'理線器',c:'etc',u:1,np:1,lt:1,z:'hi'},{k:'shelf',n:'層板',c:'etc',u:1,np:1,lt:1,z:'mid'},{k:'own',n:'其他設備',c:'etc',u:1,z:'mid'}];
  const BY=Object.fromEntries(LIB.map(c=>[c.k,c])),r1=v=>Math.round(v*10)/10,m1=v=>String(r1(v)),lim=(v,a,b)=>Math.min(b,Math.max(a,v));
  const item=(k,id)=>{const c=BY[k],o={id,k,n:c.n,u:c.u,at:1,w:null,kg:c.kg??null,va:c.va??null};if(k==='g6')o.ch=CH;return o};
  const nameOf=o=>o.va>0?`${o.n} ${m1(o.va/1000)} kVA`:o.ch?`${o.n}（${o.ch} 頻道）`:o.n;
  /* 某一段 U 上面有沒有東西（skip＝不算自己） */
  const hit=(rk,at,u,skip)=>rk.L.find(o=>o.id!==skip&&o.at<at+u&&at<o.at+o.u);
  /* 放得下 u 格、離 want 最近的位置；沒有就回傳 0。ok＝另外要符合的條件 */
  function near(rk,u,want,skip,ok){let b=0,bd=Infinity;for(let a=1;a+u-1<=rk.u;a++){const d=Math.abs(a-want);if(d<bd&&!hit(rk,a,u,skip)&&(!ok||ok(a))){bd=d;b=a}}return b}
  /* 這個位置會緊貼著另一臺 GTR 8000（中間沒有 1U 通風） */
  const touch=(rk,at,u,skip)=>rk.L.some(o=>o.k==='gtr'&&o.id!==skip&&(o.at+o.u===at||at+u===o.at));
  const want=(rk,k)=>({hi:rk.u,mid:18,lo:1})[BY[k].z];
  const find=(s,id)=>{for(let r=0;r<s.rk.length;r++){const o=s.rk[r].L.find(q=>q.id===id);if(o)return {r,rk:s.rk[r],o}}return null};
  /* 標準配置：每一格的位置都照設備組成圖，由下往上寫。d、h＝機櫃外觀的深和高（mm）、t:'open'＝開放式機架。
   * GTR 8000 是整組裝在一座機櫃裡的：每個頻道一組功放、收發機、電源，ch＝幾個頻道 */
  const STD=[{n:NM[0],u:42,d:1100,h:2045,L:[['txc',1],['dup',16],['rmc',19,2],['rmc',21,1],['psel',23,2],['psel',26,1],['sw',31],['poe',33],['bat',36,'',{u:2}],['ups',38,'',{va:2000,kg:null}]]},
    {n:NM[1],u:45,d:600,h:2150,t:'open',L:[['g6',1],['ctl',32,2],['ctl',34,1],['rt',36,2],['rt',38,1],['srmc',42],['jp',45]]}];
  const starter=(ch,id)=>({rk:STD.map(({L,...r})=>({n:r.n,u:r.u,L:L.map(([k,at,no,o])=>({...item(k,id()),at,...(no?{n:`${BY[k].n} ${no}`}:{}),...(k==='g6'?{ch}:{}),...o})),d:r.d,h:r.h,...(r.t?{t:r.t}:{})})),bt:{n:6,ah:100}});
  /* 往上（1）或往下（-1）移一格；旁邊有東西就和它對調，不用先把別的拿掉。回傳有沒有動到 */
  function step(s,id,d){const f=find(s,id);if(!f)return false;const {rk,o}=f,n=o.at+d;if(n<1||n+o.u-1>rk.u)return false;const q=hit(rk,n,o.u,id);
    if(!q)o.at=n;else if(d>0){q.at=o.at;o.at+=q.u}else{o.at=q.at;q.at+=o.u}return true}
  /* 換到另一座機櫃，盡量留在同樣高度。放不下就回傳原因 */
  function other(s,id){const f=find(s,id);if(!f)return '找不到這個設備';const t=1-f.r,at=near(s.rk[t],f.o.u,f.o.at);if(!at)return `機櫃 ${t+1} 沒有連續 ${f.o.u}U 的空位`;
    f.rk.L=f.rk.L.filter(q=>q!==f.o);f.o.at=at;s.rk[t].L.push(f.o);return ''}
  /* 加進來先放哪一座：已經有同樣設備的 → 同一類比較多的 → 正在看的那一座。舊排法照分類：無線電、濾波＝1，電源、傳輸＝2 */
  function home(s,k,r0){const c=BY[k].c;if(!s.bt)return c==='etc'?r0:c==='rf'||c==='flt'?0:1;
    const more=f=>{const [a,b]=s.rk.map(r=>r.L.filter(f).length);return a===b?-1:a>b?0:1},q=more(o=>o.k===k);if(q>=0)return q;const z=c==='etc'?-1:more(o=>BY[o.k].c===c);return z<0?r0:z}
  /* 加一個設備：那一座滿了才放另一座；兩座都滿就回傳 null */
  function add(s,k,id,r0=0){const r=home(s,k,r0),q=item(k,id);
    for(const t of [r,1-r]){const R=s.rk[t],w=want(R,k);q.at=k==='gtr'&&near(R,q.u,w,'',a=>!touch(R,a,q.u))||near(R,q.u,w);if(q.at){R.L.push(q);return q}}return null}
  /* 改成佔 u 格：原地放不下就移到最近放得下的地方 */
  function resize(s,id,u){const f=find(s,id),at=f&&near(f.rk,u,f.o.at,id);if(!at)return `這座機櫃沒有連續 ${u}U 的空位`;f.o.u=u;f.o.at=at;return ''}
  const topU=rk=>rk.L.reduce((m,o)=>Math.max(m,o.at+o.u-1),0);
  function tall(s,r,u){const t=topU(s.rk[r]);if(t>u)return `U${t} 還有設備，先往下移，才能改成 ${u}U`;s.rk[r].u=u;return ''}
  /* used 用了幾格、kg 已知重量、nk 還沒填重量的設備 */
  function total(rk){const used=rk.L.reduce((a,o)=>a+o.u,0);return {used,free:rk.u-used,kg:Math.round(rk.L.reduce((a,o)=>a+(o.kg||0),0)),nk:rk.L.filter(o=>o.kg==null&&!BY[o.k].lt).map(nameOf)}}
  /* 要注意的：太重的放太高、GTR 8000 貼在一起。標準配置的下面是發射耦合器，不斷電本來就在上面：下面還有空位才提醒 */
  function care(s){const low=(r,o)=>!s.bt||near(r,o.u,1,o.id,a=>a+o.u-1<=12),hi=s.rk.flatMap((r,i)=>r.L.filter(o=>['ups','bat','rect'].includes(o.k)&&o.at>12&&low(r,o)).map(o=>`機櫃 ${i+1} 的「${nameOf(o)}」`)),g=s.rk.map((r,i)=>r.L.some(o=>o.k==='gtr'&&touch(r,o.at,o.u,o.id))?i+1:0).filter(Boolean);
    return [...(hi.length?[`${[...new Set(hi)].join('、')}很重，放太高機櫃容易倒，建議移到 U12 以下。`]:[]),...(g.length?[`機櫃 ${g.join('、')} 有兩臺 GTR 8000 緊貼在一起，建議中間留 1U 通風。`]:[])]}
  const sorted=rk=>rk.L.slice().sort((a,b)=>b.at-a.at),uText=o=>o.u>1?`U${o.at}～U${o.at+o.u-1}`:`U${o.at}`,sizeOf=r=>r.h&&r.d?`${r.h}×${r.d}×${RW} mm`:'';
  /* ---------- 停電能撐多久（粗估） ---------- */
  /* GTR 8000 接市電時，每個頻道發射最多 500 W、待機最多 110 W：原廠 VHF 和 380～435 MHz 兩種機型都是這個數字。高功率或其他頻段的不一樣，可以在設備上改 */
  const TXW=500,IDLE=110,PF=.9,MARGIN=1.25,DOD=.8,BATT=1200,DUTY=50,HRS=4,VA=[1000,1500,2000,3000,5000,6000,8000,10000,15000,20000];
  /* tx＝同時發射幾個頻道（沒填＝全部）、duty＝發射時間佔幾 %、hrs＝停電要撐幾小時。
   * 主機照「最大瓦數 ÷ 功率因數 0.9 × 1.25」挑大小；電池照「平均瓦數 × 小時 ÷ 轉換效率 0.9 ÷ 放電到八成」，換算成幾顆 12 V 100 Ah */
  function load(s){const A=s.rk.flatMap(r=>r.L),G=A.flatMap(o=>o.k==='gtr'||o.k==='g6'?Array(o.ch||1).fill(o.w>0?o.w:TXW):[]).sort((a,b)=>b-a),tx=Math.min(s.tx??G.length,G.length),duty=s.duty??DUTY,hrs=s.hrs??HRS,miss=[];let mx=0,av=0;
    G.forEach((w,i)=>{const z=Math.min(IDLE,w);mx+=i<tx?w:z;av+=i<tx?(w*duty+z*(100-duty))/100:z});const gx=mx,ga=av;
    for(const o of A)if(o.k!=='gtr'&&o.k!=='g6'&&!BY[o.k].np){if(o.w!=null){mx+=o.w;av+=o.w}else miss.push(o.n)}/* 填 0＝不用電，不算漏填 */
    const need=mx/PF*MARGIN,wh=av*hrs/PF/DOD;
    return {n:G.length,tx,duty,hrs,mx:Math.round(mx),av:Math.round(av),need:Math.ceil(need),size:VA.find(v=>v>=need-1e-6)||Math.ceil(need/5000)*5000,wh:Math.round(wh),bats:Math.ceil(wh/BATT-1e-9),miss,have:A.reduce((a,o)=>a+(o.k==='ups'?o.va||0:0),0),...(s.bt?{gx:Math.round(gx),ga:Math.round(ga),ox:Math.round(mx-gx)}:{})}}
  /* 停電時 GTR 8000 靠什麼。dc：它的電源除了市電，也收 48 V 直流（原廠規格 43～60 V），市電沒了就改用電池 */
  const BK={dc:'電池組直接供電（48 V）',ups:'和網路設備一起接不斷電',no:'不備援，只顧網路和控制'};
  /* 標準配置算出來的結果，畫面和報告印同一份：rows＝[標題, 結果, 補充, 不夠嗎]、warns＝要注意的、short＝帶到會勘那一列的一句話 */
  function power(s){const l=load(s),{n,ah}=s.bt,by=s.bk,wh=n*12*ah*DOD,hr=(w,e)=>w>0&&n?m1(wh*e/w):'',dc=hr(l.ga,1),up=hr(l.av,PF),no=hr(l.ox,PF),cnt=(w,e)=>Math.ceil(w*l.hrs/e/DOD/(12*ah)-1e-9),
      /* 要撐 hrs 小時的顆數：直接供 48 V 的要 4 顆一串 */
      q4=Math.ceil(cnt(l.ga,1)/4-1e-9)*4,qu=cnt(l.av,PF),qn=cnt(l.ox,PF),net=Math.ceil(l.ox/PF*MARGIN),low=l.have<(by==='ups'?l.need:net),W=[],kv=m1(l.have/1000)+' kVA';
    const R=[['用電',l.n?`GTR 8000 最大 ${l.gx} W，平均 ${l.ga} W`:'沒有 GTR 8000',l.ox?`其他設備 ${l.ox} W${l.miss.length?'（已填的）':''}`:''],
      ['不斷電主機',l.have?`圖上 ${kv}`:s.rk.some(r=>r.L.some(o=>o.k==='ups'))?'圖上的還沒填容量':'圖上還沒放',
        by==='ups'?`要供全部設備，至少 ${l.size} VA${l.have?low?'，不夠':'，夠用':''}`:`只接網路和控制設備${net&&l.have?low?`，要 ${net} VA，不夠`:'，夠用':''}${by||!l.n?'':`。GTR 8000 也要接的話，至少 ${l.size} VA`}`,!l.have||low],
      ['電池組',n?`${n} 顆 12 V ${m1(ah)} Ah`:'沒有電池組',!n?'':by==='dc'?dc&&`直接供 GTR 8000，約撐 ${dc} 小時`:by==='ups'?up&&`供全部設備，約撐 ${up} 小時`:by==='no'?no?`只供網路和控制設備，約撐 ${no} 小時`:'網路和控制設備的耗電還沒填，算不出來':[dc&&`直接供 GTR 8000（48 V）約 ${dc} 小時`,up&&`經過不斷電供全部約 ${up} 小時`].filter(Boolean).join('；')]];
    const [a,b]=by==='dc'?[q4,q4]:by==='ups'?[qu,qu]:by==='no'?[qn,qn]:[Math.min(q4,qu),Math.max(q4,qu)];if(b)R.push([`要撐 ${m1(l.hrs)} 小時`,`約要 ${a===b?a:`${a}～${b}`} 顆`,`12 V ${m1(ah)} Ah，放電到八成`]);
    if(n%4&&l.n&&(by==='dc'||!by))W.push(`${by?'':'電池組如果是直接供 GTR 8000，'}48 V 要 12 V 電池 4 顆一串：${n} 顆不是 4 的倍數，請問廠商實際幾顆、怎麼接（前後兩排的要一起算）。`);
    if(n&&by==='ups')W.push(`電池組接在不斷電主機上：${n} 顆串起來是 ${n*12} V，要和主機的電池電壓一樣，先看主機的原廠手冊。`);
    const t=by==='dc'?dc:by==='ups'?up:by==='no'?'':dc&&up&&(dc===up?dc:`${up}～${dc}`);
    return {l,rows:R,warns:W,short:[l.have?`主機 ${kv}`:'',n?`電池組 ${n} 顆 12 V ${m1(ah)} Ah${t?`，GTR 8000 約撐 ${t} 小時（粗估）`:''}`:''].filter(Boolean).join('；')}}
  /* ---------- 鐵塔與天線 ---------- */
  const TW={self:'自立式鐵塔',guy:'拉線式鐵塔',mono:'單管塔',pole:'頂樓立桿'};
  /* up＝從裝的位置往上長（射頻天線、避雷針），其他的上下對稱；dir＝有方向；ln＝接到機櫃的線（co 同軸饋線、net 戶外網路線）；len＝高度或直徑（m） */
  const ANT=[{k:'omni',n:'射頻天線',len:3,up:1,ln:'co'},{k:'odr',n:'4G／5G 戶外路由器',len:.3,dir:1,ln:'net'},{k:'mw',n:'微波天線',len:.6,dir:1,ln:'mw'},{k:'lte',n:'LTE 天線',len:.6,dir:1,ln:'co'},{k:'yagi',n:'指向性天線',len:1,dir:1,ln:'co'},
    {k:'gps',n:'GPS 天線',len:.2,up:1,ln:'gps'},{k:'rod',n:'避雷針',len:2,up:1},{k:'own',n:'其他天線',len:1,dir:1,ln:'co'}],AN=Object.fromEntries(ANT.map(c=>[c.k,c]));
  const RUN=10,SEP=3,HI=60;/* 塔腳到機櫃、天線上下間隔：沒填時的值；60 m 以上要航空障礙燈 */
  const tower=s=>({k:s.tw.k,h:s.tw.h,base:s.tw.base??0,run:s.tw.run??RUN,sep:s.tw.sep??SEP}),r5=v=>Math.round(v*2)/2;
  const ant=(k,id,h)=>({id,k,n:AN[k].n,h,dir:null,len:AN[k].len,far:'',fid:''});
  /* 天線佔的高度範圍（離塔腳，m） */
  const span=a=>AN[a.k].up?[a.h,a.h+a.len]:[a.h-a.len/2,a.h+a.len/2];
  /* 兩支天線上下隔多遠（頭尾之間，不是中心到中心）；重疊就是 0 */
  const gap=(a,b)=>{const [p,q]=span(a),[r,t]=span(b);return Math.max(0,p-t,r-q)};
  /* 建議：兩支射頻天線並排在塔頂（四周沒有塔擋著）；微波要看得到對方，放高一點；4G／5G 戶外路由器走網路線（最長 100 m）又常要維修，放低一點。w＝還要裝哪些 */
  const rfName=s=>'射頻天線 '+([...'ABCDEFGHJK'].find(c=>!s.an.some(a=>a.n==='射頻天線 '+c))||'');
  function antennas(s,id,w=['odr']){const {h,sep}=tower(s),lo=Math.min(2,h),g=Math.min(Math.max(sep+1,h*.25),(h-lo)/2),A=['A','B'].map(c=>({...ant('omni',id(),h),n:'射頻天線 '+c}));
    if(w.includes('mw'))A.push(ant('mw',id(),r1(r5(h-g))));if(w.includes('odr'))A.push(ant('odr',id(),r1(Math.min(30,Math.max(lo,r5(h-2*g))))));return A}
  /* 圖和表格用同一組編號：由上往下 */
  const order=s=>s.an.map((a,i)=>[a,i]).sort((p,q)=>span(q[0])[1]-span(p[0])[1]||p[1]-q[1]).map(p=>p[0]);
  /* 改塔高：本來在塔頂的跟著到新的塔頂，比新塔高的往下移 */
  function retower(s,h){const old=s.tw.h;s.tw.h=h;for(const a of s.an)if(a.h===old||a.h>h)a.h=h}
  /* 移天線：dh（m，0.5 一格）、dd（度）。還沒定方向的，第一下先轉到正北。回傳有沒有動到 */
  function turn(s,id,dh,dd){const a=s.an.find(q=>q.id===id);if(!a)return false;
    if(dd){if(!AN[a.k].dir)return false;a.dir=a.dir==null?0:(a.dir+dd+360)%360;return true}
    const v=lim(r1(a.h+dh),0,s.tw.h);if(v===a.h)return false;a.h=v;return true}
  /* 加一支：射頻天線放塔頂（塔頂已經有兩支就放下面）、避雷針放塔頂而且比天線高、GPS 只要看得到天空所以放低處，其他找離別支夠遠、最靠近塔中間的高度 */
  function put(s,k,id){const {h,sep}=tower(s),a=ant(k,id,h),on=s.an.filter(q=>q.k==='omni'&&q.h>=h),c=v=>r1(lim(r5(v),0,h));
    if(k==='rod')a.len=r1(Math.max(a.len,...s.an.map(q=>span(q)[1]-h+1)));
    else if(k==='gps')a.h=c(3);
    else if(k==='omni'){a.n=rfName(s);if(on.length>1)a.h=c(h-sep-a.len)}
    else{let bd=Infinity;a.h=c(h/2);for(let v=Math.min(2,h);v<=h;v+=.5){const d=Math.abs(v-h/2);if(d<bd&&s.an.every(q=>q.k==='rod'||q.k==='gps'||gap(q,{...a,h:v})>=sep)){bd=d;a.h=r1(v)}}}
    s.an.push(a);return a}
  const DN=['北','東北','東','東南','南','西南','西','西北'],dirText=d=>d==null?'方向未定':`${DN[Math.round(d/45)%8]} ${d}°`;
  /* 兩個站的座標 → 真北方位角與直線距離（km）；任一站沒有座標就是 null */
  function aim(a,b){if(!a||!b||[a.lat,a.lng,b.lat,b.lng].some(v=>v==null))return null;const R=Math.PI/180,p=a.lat*R,q=b.lat*R,l=(b.lng-a.lng)*R;
    const y=Math.sin(l)*Math.cos(q),x=Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(l),h=Math.sin((q-p)/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(l/2)**2,km=12742*Math.asin(Math.min(1,Math.sqrt(h)));
    return km<.01?null:{dir:Math.round(Math.atan2(y,x)/R+360)%360,km:Math.round(km*10)/10}}
  /* 接到機櫃的線：離塔腳的高度＋塔腳到機櫃；m 已多抓一成。30 m 換線是使用者訂的規則 */
  function line(s,a){const c=AN[a.k],t=tower(s);if(!c.ln)return null;const raw=a.h+t.run,m=Math.ceil(raw*1.1-1e-9);
    return c.ln==='co'?{m,co:1,n:'同軸饋線',spec:raw>30?'1/2':'400'}:c.ln==='net'?{m,net:1,n:'戶外網路線',spec:'PoE 供電'}:{m,n:c.ln==='gps'?'GPS 同軸線':'微波訊號線',spec:'照原廠手冊'}}
  /* 圖上要注意的：id＝哪一支天線。兩支射頻天線並排在塔頂是正常的裝法，不比上下間隔 */
  function warns(s){const t=tower(s),o=[];if(!t.h)return o;const A=order(s),nm=a=>`「${A.indexOf(a)+1} ${a.n}」`,L=A.filter(a=>a.k!=='rod'&&a.k!=='gps'),top=Math.max(t.h,...A.map(a=>span(a)[1]));
    for(let j=1;j<L.length;j++){let g=Infinity,w=null;for(let i=0;i<j;i++){const v=[L[i],L[j]].every(a=>a.k==='omni'&&a.h>=t.h)?Infinity:gap(L[i],L[j]);if(v<g){g=v;w=L[i]}}if(g<t.sep-1e-9)o.push({id:L[j].id,s:`${nm(L[j])}和${nm(w)}上下只隔 ${m1(g)} m，建議 ${m1(t.sep)} m 以上。`})}
    for(const a of L)if(a.k==='omni'&&a.h<t.h)o.push({id:a.id,s:`${nm(a)}裝在塔身旁邊，塔會擋住另一側的訊號：可以的話放到塔頂，不行就把支架伸遠一點。`});
    for(const a of L){const l=line(s,a);if(l&&l.net&&l.m>100)o.push({id:a.id,s:`${nm(a)}的網路線約 ${l.m} m，超過 100 m 會連不上：裝低一點，或改用光纖。`})}
    for(const a of A)if(a.k==='rod'&&L.some(b=>span(b)[1]>=span(a)[1]))o.push({id:a.id,s:`${nm(a)}沒有比天線高，要加高，天線才在保護範圍內。`});
    if(t.base+top>=HI)o.push({id:'',s:`最高點離地約 ${m1(t.base+top)} m：60 m 以上要裝航空障礙燈和標誌。`});return o}
  /* 材料：同一種線加在一起。接地夾：靠近天線、塔腳、進機房前各一組，塔身超過 60 m 中間再加一組 */
  function bom(s){const by=new Map(),o=[],t=tower(s);let n=0,e=0;for(const a of order(s)){const l=line(s,a);if(!l)continue;const k=l.n+l.spec,q=by.get(k)||{name:l.n,spec:l.spec,n:0,unit:'m',c:0};q.n+=l.m;q.c++;by.set(k,q);if(l.co)n++;if(l.net)e++}
    for(const q of by.values())o.push({name:q.name,spec:q.spec,n:q.n,unit:q.unit,note:`${q.c} 條，已多抓一成`});
    if(n){const g=t.h>HI?4:3;o.push({name:'同軸避雷器',spec:'',n:n*2,unit:'組',note:'每條饋線 2 組：天線端、進機房的地方'},{name:'N 型接頭',spec:'',n:n*2,unit:'個',note:'每條饋線 2 個'},{name:'饋線接地夾',spec:'',n:n*g,unit:'組',note:`每條 ${g} 組：靠近天線、${g>3?'塔身中間、':''}塔腳、進機房前`})}
    if(e)o.push({name:'網路避雷器',spec:'PoE 用',n:e*2,unit:'個',note:'每條網路線 2 個：設備端、進機房的地方'});return o}
  /* ---------- 機房 ---------- */
  /* 平面圖的圖塊只有無線電大師有；不列在家具選單（old），用「放設備」工具放 */
  for(const [k,n,w,d,h,s,o] of [['gr1','機櫃 1',600,1000,2000,'grack',{free:1,watt:0,ded:true}],['gr2','機櫃 2',600,1000,2000,'grack',{free:1,watt:1500,ded:true}],['gbat','電池組',800,450,1100,'gbat',{free:1}],['gin','饋線進線口',300,60,300,'gin',{top:1,z0:2.2}]]){const c={k,n,c:'無線電',w,d,h,s,old:1,...o};ROOM.C.push(c);ROOM.byK[k]=c}
  const FRONT=.9,REAR=.6,RK=['gr1','gr2'];/* 機櫃前面開門、抽設備；後面要接線（m） */
  /* 機櫃前後離牆多遠：從櫃門、櫃背的中間垂直量到最近的牆面。a、b＝量的兩端（畫在圖上） */
  function clear(p){const W=FLOOR.allWalls(p).filter(w=>w&&!w.virt),o=[];
    for(const q of p.objs||[]){if(!RK.includes(q.k)||(+q.r||0)%90)continue;const c=ROOM.byK[q.k],hd=(+q.d||c.d)/2;
      const ray=s=>{const [fx,fy]=ROOM.rot(+q.r||0,0,s).map(Math.round),a=[q.x+fx*hd,q.y+fy*hd],hz=!!fx;let bd=Infinity;
        for(const w of W){const vt=Math.abs(w.x2-w.x1)<1;if(vt!==hz)continue;const [u0,u1]=(vt?[w.y1,w.y2]:[w.x1,w.x2]).sort((m,n)=>m-n),v=vt?a[1]:a[0];if(v<u0-1||v>u1+1)continue;const d=((vt?w.x1:w.y1)-(vt?a[0]:a[1]))*(vt?fx:fy)-w.t/2;if(d>-w.t&&d<bd)bd=d}
        return bd===Infinity?null:{m:Math.max(0,bd)/1000,a,b:[a[0]+fx*Math.max(0,bd),a[1]+fy*Math.max(0,bd)]}};
      o.push({k:q.k,n:c.n,front:ray(1),rear:ray(-1)})}
    return o}
  /* 「機櫃 1、2：前面 1.60 m、後面 0.90 m」；兩座一樣就一起講 */
  function gapText(C){const G=new Map();for(const c of C){const t=[c.front&&`前面 ${c.front.m.toFixed(2)} m`,c.rear&&`後面 ${c.rear.m.toFixed(2)} m`].filter(Boolean).join('、');if(t)G.set(t,[...(G.get(t)||[]),c.k==='gr1'?1:2])}return [...G].map(([t,n])=>`機櫃 ${n.sort().join('、')}：${t}`).join('；')}
  /* 走道夠不夠：回傳要講的話 */
  const tight=C=>[['front',FRONT,'前面','才開得了門、抽得出設備'],['rear',REAR,'後面','才接得到線']].flatMap(([k,m,n,y])=>{const L=C.filter(c=>c[k]&&c[k].m<m-.005);return L.length?[`機櫃 ${L.map(c=>c.k==='gr1'?1:2).sort().join('、')} ${n}離牆只有 ${Math.min(...L.map(c=>c[k].m)).toFixed(2)} m，要 ${m} m 以上${y}。`]:[]});
  /* 圖塊佔的範圍（mm）；hits＝會不會壓到別的放在地上的圖塊 */
  const boxOf=o=>{const c=ROOM.byK[o.k]||{},w=(+o.w||c.w||0)/2,d=(+o.d||c.d||0)/2,[a,b]=(+o.r||0)%180?[d,w]:[w,d];return [o.x-a,o.y-b,o.x+a,o.y+b]};
  const hits=(p,o)=>{const a=boxOf(o);return (p.objs||[]).some(q=>{if(q.id===o.id||(ROOM.byK[q.k]||{}).top)return false;const b=boxOf(q);return a[0]<b[2]-1&&b[0]<a[2]-1&&a[1]<b[3]-1&&b[1]<a[3]-1})};
  /* 機房圖要用的機櫃大小和用電：還沒排機櫃就照標準配置；舊排法沒有大小，用圖塊原本的。用電＝裡面的不斷電主機加 GTR 8000 發射時 */
  function dims(s){const R=s.rk.length?s.rk:starter(CH,()=>'').rk;return {bt:s.rk.length?!!(s.bt&&s.bt.n):true,rk:R.map(r=>r.d?{d:r.d,h:r.h||2000,watt:Math.round(r.L.reduce((a,o)=>a+(o.k==='ups'?(o.va||0)*PF:o.k==='g6'||o.k==='gtr'?(o.w||TXW)*(o.ch||1):0),0))}:null)}}
  /* 平面圖上的機櫃大小和機櫃頁不一樣：改成一樣，正面留在原地。only＝只看有沒有不一樣。回傳有沒有 */
  function fit(p,D,only){let n=0;for(const o of p.objs||[]){const r=D.rk[RK.indexOf(o.k)];if(!r||(+o.d||1000)===r.d)continue;n++;if(only)continue;const [fx,fy]=ROOM.rot(+o.r||0,0,1),e=((+o.d||1000)-r.d)/2;o.x=Math.round(o.x+fx*e);o.y=Math.round(o.y+fy*e);o.d=r.d;o.h=r.h}return n>0}
  /* 機房先照建議擺好（最大的那一間；不是長方形就用裡面最大的那一塊）：兩座機櫃並排、正面對齊、前面留最多；進線口和接地在機櫃後面的牆上，線最短；冷氣吹機櫃正面。
   * 配電箱在機櫃 2 那一側，電源線槽不會跨過饋線線槽；電池組靠牆，不擋前後走道（放不下就回傳 nobt）。深度不夠就轉 90 度排。o＝dims()；u＝沿機櫃並排的方向、v＝由後往前，最後再換回平面圖的座標 */
  function room(p,id,o={}){const G=FLOOR.rooms(p).regs.filter(r=>!FLOOR.isVoidReg(r)).sort((a,b)=>b.area-a.area)[0];if(!G)return null;
    const sz=b=>(b[2]-b[0])*(b[3]-b[1]),e=(+p.ext||0)/2,q=G.area>=sz(G.bb)*.98?G.bb:G.rects.slice().sort((a,b)=>sz(b)-sz(a))[0],K=[0,1].map(i=>o.rk&&o.rk[i]||null),[d1,d2]=K.map(r=>r?r.d:1000),x0=q[0]+e,y0=q[1]+e,w=q[2]-q[0]-2*e,h=q[3]-q[1]-2*e,D=Math.max(d1,d2),W=1200,rt=h<2500&&w>h,lu=rt?h:w,lv=rt?w:h,rear=lim(lv-D-FRONT*1000,50,900),mid=lu>=W+1400,u0=mid?(lu-W)/2:Math.min(50,lu-W),c1=u0+300,c2=u0+900,fr=rear+D;
    const at=(u,v)=>rt?[x0+v,y0+u]:[x0+u,y0+v],R=r=>rt?({0:270,180:90,270:0,90:180})[r]:r,objs=[],routes=[],ob=(k,u,v,r,z)=>{const [x,y]=at(u,v);objs.push({id:id(),k,x:Math.round(x),y:Math.round(y),r:R(r),...z})};
    if(lu<W||lv<D)return null;
    ob('gr1',c1,fr-d1/2,0,K[0]);ob('gr2',c2,fr-d2/2,0,K[1]);ob('gin',c1,ROOM.byK.gin.d/2,0);ob('rgnd',c2,ROOM.byK.rgnd.d/2,0);
    const pv=Math.max(lv*.7,Math.min(lv-300,fr+300));ob('panel',lu-ROOM.byK.panel.d/2,pv,90);
    /* 電池組：機櫃 2 旁邊的牆（離 GTR 8000 最近、配電箱前面留空）→ 機櫃 1 旁邊的牆 → 同一面牆再往前，讓開櫃門 → 機櫃對面的角落。機櫃左右至少有一邊要留 0.6 m 走到後面。
     * 冷氣會滴水，正下方不可以放電池：放在對面時，角落不夠就把冷氣移到另一頭 */
    let au=lim(u0+W/2,500,lu-500),lb=(lv-fr)*.45,bt=null;
    if(o.bt){const {w:bw,d:bd}=ROOM.byK.gbat,a=u0,b=lu-u0-W,v=fr-bw/2-50,vf=fr+FRONT*1000+bw/2,C=[[lu-bd/2,v,90,v>=bw/2&&v+bw/2<=pv-600&&b-bd>=(a>=600?300:600)],[bd/2,v,270,v>=bw/2&&a-bd>=(b>=600?300:600)],[bd/2,vf,270,lu-bd>=750&&vf+bw/2<=lv-300],[bw/2,lv-bd/2,180,lu>=1000+bw&&lv-fr>=FRONT*1000+bd]];
      bt=C.find(q=>q[3]);if(bt===C[2])lb=450;if(bt===C[3]&&au-500<bw)au=lu-500}
    ob('ac2',au,lv-ROOM.byK.ac2.d/2,180);if(bt)ob('gbat',bt[0],bt[1],bt[2]);const nobt=o.bt&&!bt;
    /* 線：饋線和電源各走各的線槽，接地線沿牆固定。太短的就不畫。電源線槽離牆比接地線遠，中間才放得下「接地系統」「接地線」的字。標準配置兩座都要電（機櫃 1 有不斷電、機櫃 2 的 GTR 8000 自己吃電）：主線槽通到機櫃 1，機櫃 2 從中間分一小段下來，那一段的字才有空位、不會疊在接地線上 */
    const ln=(k,P,o)=>{const q=ROUTE.make(k,id(),P.map(a=>at(...a)),o);if(q&&ROUTE.len(q).tot>=.3)routes.push(q)},v1=rear*.75,v2=rear*.5,pw=[[lu-150,pv],[lu-150,v1],[c2+120,v1],[c2+120,fr-d2+120]],p1=[...pw.slice(0,2),[c1+200,v1],[c1+200,fr-d1+120]];
    ln('tray',[[c1-90,60],[c1-90,rear+350]],{spec:'100×100'});for(const q of K[0]?[p1,pw.slice(2)]:[pw])ln('tray',q,{spec:'60×40'});for(const q of K[0]?[pw,p1]:[pw])ln('pwr',q,{via:'tray'});ln('gnd',[[c1+90,rear+120],[c1+90,v2],[c2,v2],[c2,80]],{via:'none'});
    /* 房名本來在正中間，會壓到機櫃的字：移到機櫃前面的走道（電池組也在前面就再靠近機櫃一點） */
    const l=G.labels.length===1?G.labels[0]:null,[lx,ly]=at(u0+W/2,fr+lb);return {objs,routes,lab:l&&{id:l.id,x:Math.round(lx),y:Math.round(ly)},...(nobt?{nobt}:{})}}
  /* ---------- 現場狀況清單 ---------- */
  /* k 也是照片分類的代號，改名會讓舊照片失去分類；obj、line＝平面圖上對應的圖塊與線 */
  const NEW=['新設','沿用原本的天線','更換新天線','這次不裝'];
  const STEPS=[['srack','機櫃（2 座）','機櫃',[['rack','怎麼做',['新設兩座機櫃','沿用原本的兩座','沿用一座、新設一座','更換成新機櫃']]],{obj:'gr1'}],
    ['sups','不斷電與電池組','不斷電',[['ups','怎麼做',['新設不斷電和電池組','沿用原本的，更換電池','沿用原本的','更換成更大的容量']]],{obj:'gbat'}],
    ['spwr','市電與發電機','電源',[['pwr','市電從哪裡來',['由配電箱拉獨立迴路','沿用原本的專用迴路','用電不夠，要申請增加']],['gen','有沒有發電機',['有，會自動切換','有，要人去啟動','沒有發電機']]],{obj:'panel',line:'pwr'}],
    ['sroom','機房環境','機房',[['room','冷氣與通風',['已有冷氣，正常','已有冷氣，要維修','沒有冷氣，要新設','只有通風扇']]],{obj:'ac2'}],
    ['stow','鐵塔','鐵塔',[['tow','怎麼做',['沿用原本的鐵塔','沿用，要先除鏽或補強','新設鐵塔','架在頂樓立桿上']]]],
    ['somni','射頻天線','射頻',[['omni','怎麼做',NEW]]],['slte','4G／5G 戶外路由器','4G',[['lte','怎麼做',['新設','沿用原本的','更換新的','這次不裝']]]],['smw','微波與對外線路','微波',[['mw','微波天線',NEW],['wan','對外線路走哪裡',['4G／5G','微波','有線專線','有線專線，4G／5G 備援','還在申請']]]],
    ['sfeed','饋線與進線口','饋線',[['feed','從哪裡進機房',['牆上原本的進線口','牆上新開進線口','從屋頂進來']]],{obj:'gin'}],
    ['sgnd','接地與避雷','接地',[['gnd','接地',['沿用原本的接地','更換鏽蝕的銅排','更換接地箱','新設接地系統']],['rod','避雷針',['有，正常','有，要檢修','沒有，要新設']]],{obj:'rgnd',line:'gnd'}]]
    .map(([k,n,s,f,o])=>({k,n,s,...o,f:f.map(([p,l,c])=>({p:'site.q.'+p,l,o:c}))}));
  /* 設計頁做好的內容，寫成一句放在清單那一列、也印在報告裡，不用再打一次。far(天線)＝對方站臺的名稱 */
  function brief(x,k,far=a=>a.far){const s=x.site,t=tower(s),T={somni:['omni'],slte:['odr','lte'],smw:['mw']}[k];
    if(k==='srack')return s.rk.map((r,i)=>{const q=total(r);return `機櫃 ${i+1}（${r.n}）${r.u}U，用 ${q.used}U、空 ${q.free}U`}).join('；');
    if(k==='sups'&&s.bt)return power(s).short;
    if(k==='sups'&&s.rk.length){const l=load(s);return `${l.have?`主機 ${m1(l.have/1000)} kVA，`:''}停電撐 ${m1(l.hrs)} 小時約要 12 V 100 Ah 電池 ${l.bats} 顆（粗估）`}
    if(k==='stow'&&t.h)return `${TW[t.k]}，高 ${m1(t.h)} m${t.base?`，塔腳離地 ${m1(t.base)} m`:''}`;
    /* 一樣的寫一次就好：「2 支，離塔腳 30 m」 */
    if(T&&t.h){const M=new Map();for(const a of s.an)if(T.includes(a.k)){const q=[`離塔腳 ${m1(a.h)} m`,AN[a.k].dir?dirText(a.dir):'',far(a)?`對 ${far(a)}`:''].filter(Boolean).join('，');M.set(q,(M.get(q)||0)+1)}return [...M].map(([q,n])=>n>1?`${n} 支，${q}`:q).join('；')}
    if(k==='sfeed'&&t.h&&s.an.length){const L=s.an.map(a=>line(s,a)).filter(Boolean);return L.length?`線 ${L.length} 條，最長約 ${Math.max(...L.map(l=>l.m))} m`:''}return ''}
  /* ---------- 設備清單 ---------- */
  /* 型號記在 md 的哪一格：同一種設備記一次（站臺路由器 1、2 是同一個型號）；自己改過名稱的另外記。bare＝去掉最後的編號（「UPS」「AB 8000」的尾巴不是編號，不能拿掉）。天線加 a_，機櫃 rk0／rk1，電池 bt */
  const bare=n=>n.replace(/(\s+|[\u4e00-\u9fff])(?:\d{1,2}|[A-Z])$/,(m,a)=>a.trim())||n,mdKey=(o,a)=>{const c=(a?AN:BY)[o.k],n=bare(o.n);return (a?'a_':'')+o.k+(n===bare(c.n)?'':':'+n)};
  const MK=new Set([...LIB.map(c=>c.k),...ANT.map(c=>'a_'+c.k),'rk0','rk1','bt']),mdOk=k=>{const i=k.indexOf(':');return i<0?MK.has(k):k.length<=50&&MK.has(k.slice(0,i))};
  /* 改名稱之後，填過的型號要跟著走 */
  function mdMove(s,a,b){if(a===b||!s.md[a])return;if(!s.md[b])s.md[b]=s.md[a];if(!s.rk.some(r=>r.L.some(o=>mdKey(o)===a))&&!s.an.some(o=>mdKey(o,1)===a))delete s.md[a]}
  /* 順序照「設備組成」表，表上沒有的排後面；數量和位置從機櫃、鐵塔、電池組算出來。key＝型號的欄位（model＝基地臺型號那一格，空的＝不用填） */
  const ORD=['g6','gtr','rt','dup','txc','comb','psel','rmc','a_omni','ups','bat','bt','rk0','rk1','sw','a_mw','a_odr','gnd','ctl','srmc','jp','poe'],UN={g6:'部',a_mw:'套',a_odr:'臺',a_omni:'支',jp:'片',vent:'片',blank:'片',shelf:'片',arr:'片',wire:'片'};
  function list(x){const s=x.site,m=new Map(),put=(key,n,u,at,sub='')=>{const r=m.get(key)||{key,n,q:0,u,at:[],sub};r.q++;if(at&&!r.at.includes(at))r.at.push(at);m.set(key,r)},
    /* 同一座機櫃的寫在一起：「機櫃 2 U38、U36」 */
    ats=L=>L.map((t,i)=>{const h=t.match(/^機櫃 \d /);return h&&i&&L[i-1].startsWith(h[0])?t.slice(h[0].length):t}).join('、');
    s.rk.forEach((r,i)=>{for(const o of sorted(r)){const g=o.k==='g6'||o.k==='gtr',k=g?o.k:mdKey(o);put(k,g?o.k==='g6'?'無線電中繼站臺':'無線電基地臺':bare(o.n)+(o.va>0?` ${m1(o.va/1000)} kVA`:''),UN[o.k]||'臺',`機櫃 ${i+1} ${uText(o)}`,o.ch?`${o.ch} 頻道`:'')}put('rk'+i,`機櫃（${r.n}）`,'座',sizeOf(r)||`${r.u}U`)});
    if(s.tw.h)for(const a of order(s))put(mdKey(a,1),bare(a.n)+(AN[a.k].ln==='co'?'（含饋線）':''),UN['a_'+a.k]||'支',`鐵塔 ${m1(a.h)} m`);
    if(s.bt&&s.bt.n)m.set('bt',{key:'bt',n:'電池組',q:s.bt.n,u:'顆',at:[`12 V ${m1(s.bt.ah)} Ah`],sub:''});
    if(m.size)m.set('gnd',{key:'',n:'接地系統',q:1,u:'式',at:s.q.gnd?[s.q.gnd]:[],sub:''});
    const rk=k=>{const i=ORD.indexOf(k.split(':')[0]);return i<0?99:i};
    return [...m].map((q,i)=>[...q,i]).sort((a,b)=>rk(a[0])-rk(b[0])||a[2]-b[2]).map(([k,r])=>{const g=k==='g6'||k==='gtr';return {...r,key:g?'model':r.key,at:ats(r.at),m:g?x.model:s.md[r.key]||''}})}
  /* 貼到群組用的文字 */
  const listText=x=>list(x).map((r,i)=>[`${i+1}. ${r.n}`,r.m,`${r.q} ${r.u}${r.sub?`（${r.sub}）`:''}`].filter(Boolean).join('　')).join('\n');
  /* 型號、耗電、重量從別座站臺（最近改過的排前面）帶過來，不用每一座重打；已經有的不蓋掉。大小或容量不一樣的不算同一種。回傳從哪一座帶的，沒有就 null */
  function inherit(s,L){let from=null;const A=s.rk.flatMap(r=>r.L);for(const y of L){let n=0;for(const [k,v] of Object.entries(y.site.md))if(!s.md[k]){s.md[k]=v;n++}
      for(const o of A){const z=y.site.rk.flatMap(r=>r.L).filter(e=>mdKey(e)===mdKey(o)&&e.u===o.u&&e.va===o.va);for(const f of ['w','kg'])if(o[f]==null){const e=z.find(e=>e[f]!=null);if(e){o[f]=e[f];n++}}}
      if(n&&!from)from=y}return from}
  /* 填了耗電或重量，同一種還空著的一起填。回傳另外填了幾臺 */
  function fillSame(s,o,f){let n=0;if(o[f]!=null)for(const q of s.rk.flatMap(r=>r.L))if(q!==o&&q[f]==null&&mdKey(q)===mdKey(o)&&q.u===o.u){q[f]=o[f];n++}return n}
  /* ---------- 規劃報告（Word 與 PDF 共用） ---------- */
  const missing=(x,plan)=>[REPORT.lack(x,x.site.name,['site.name'],'站名'),REPORT.lack(x,RADIO.unitLabel(x.unit),REPORT.UNIT,'單位'),REPORT.lack(x,GEO.text(x.geo),['geo.lat'],'座標'),REPORT.lack(x,x.sv.date,['sv.date'],'日期'),...STEPS.filter(q=>!RADIO.stepDone(x,q)).map(q=>q.n),x.site.rk.length?'':'機櫃圖',x.site.tw.h?'':'鐵塔圖',plan?'':'機房平面圖'].filter(Boolean);
  const PROOF='以上是初步估算；電源迴路、開關與線徑須由合格電匠／電機技師依用戶用電設備裝置規則確認。';
  /* o：{plan 機房平面圖, size 外框尺寸文字, photos, far(天線)＝對方站臺, km(天線)＝對方距離} */
  function report(x,o={}){const {t,nil,UNIT,pairs,span:nums}=REPORT,B=[],H=REPORT.heads(B),s=x.site,ph=o.photos||[],T=tower(s),far=o.far||(a=>a.far),km=o.km||(()=>null),w=(l,v,wide,...P)=>[l,t(v)||nil(x,...P),wide],opt=(l,v)=>t(v)?[[l,t(v)]]:[];
    B.push({t:'title',s:RADIO.nameOf(x)+'\n無線電站臺規劃報告'});H('基本資料');
    B.push({t:'kv',rows:pairs([w('站名',s.name,0,'site.name'),w('編號',x.code),w('單位',RADIO.unitLabel(x.unit),1,...UNIT),w('設置地點',x.addr,1,'addr'),w('座標',GEO.text(x.geo),1,'geo.lat'),w('日期',x.sv.date,0,'sv.date'),w('基地臺型號',x.model),...opt('安裝日期',x.installed)])});
    H('現場狀況與作法');B.push({t:'table',head:['項次','項目','狀況與作法','照片'],w:[8,20,58,14],al:'cllc',rows:STEPS.map((q,i)=>[String(i+1),q.n,[...q.f.map((f,j)=>{const v=t(s.q[f.p.slice(7)]);return j?v&&`${f.l}：${v}`:v||nil(x,f.p)}),brief(x,q.k,far)].filter(Boolean).join('\n'),nums(ph.filter(p=>p.k===q.k).map(p=>p.n))||'—'])});
    if(t(x.sv.note)){H('備註');B.push({t:'p',s:t(x.sv.note)})}
    const eq=list(x);if(eq.length){H('設備清單');B.push({t:'table',head:['項次','設備','型號','數量','位置'],w:[8,25,25,14,28],al:'cllcl',rows:eq.map((r,i)=>[String(i+1),r.n,t(r.m)||'—',`${r.q} ${r.u}${r.sub?`\n${r.sub}`:''}`,r.at||'—'])})}
    if(s.rk.length){H('機櫃配置');B.push({t:'plan',k:'rack',alt:'機櫃配置圖',h:17});
      B.push({t:'table',head:['機櫃','位置','設備','高度','重量'],w:[24,18,34,11,13],al:'lllcr',rows:s.rk.flatMap((r,i)=>sorted(r).map(q=>[`${i+1} ${r.n}`,uText(q),nameOf(q),q.u+'U',q.kg==null?'—':`${m1(q.kg)} kg`]))});
      B.push({t:'p',s:s.rk.map((r,i)=>{const q=total(r);return `機櫃 ${i+1}：${r.u}U，用 ${q.used}U、空 ${q.free}U${q.kg?`，已知重量 ${q.kg} kg${q.nk.length?`（另有 ${q.nk.length} 項沒填重量）`:''}`:q.nk.length?'，設備重量都還沒填':''}。`}).join('')+s.rk.map((r,i)=>sizeOf(r)&&`機櫃 ${i+1} 外觀 ${sizeOf(r)}（高×深×寬）。`).join('')+(s.bt?'U 由下往上數；設備的高度以實際機型為準。':'U 由下往上數。GTR 8000 每臺 3U；其他設備的高度以實際機型為準。'),small:1});
      if(s.bt){const {l,rows,warns:wa}=power(s);H('不斷電與電池組（粗估）');B.push({t:'kv',rows:pairs([w('同時發射',`${l.tx} 個頻道（共 ${l.n} 個）`),w('發射時間',`約 ${l.duty} %`),w('停電時',`GTR 8000：${BK[s.bk]||'還不確定靠什麼'}`,1),...rows.map(([a,b,c])=>w(a,[b,c].filter(Boolean).join('\n'),1))])});if(wa.length)B.push({t:'list',items:wa});
        B.push({t:'p',s:`${l.miss.length?`沒算到還沒填耗電的 ${l.miss.length} 項：${[...new Set(l.miss.map(bare))].join('、')}。`:''}放電愈快，電池放得出來的電愈少，實際撐多久以原廠的放電表為準。${PROOF}`,small:1})}
      else{const l=load(s);H('不斷電系統（粗估）');B.push({t:'kv',rows:pairs([w('同時發射',`${l.tx} 臺（共 ${l.n} 臺）`),w('發射時間',`約 ${l.duty} %`),w('最大用電',`${l.mx} W`),w('平均用電',`${l.av} W`),w('主機大小',`至少 ${l.size} VA${l.have?`（圖上 ${l.have} VA）`:''}`),w('停電要撐',`${m1(l.hrs)} 小時`),w('電池',`約 ${m1(l.wh/1000)} kWh，換成 12 V 100 Ah 約 ${l.bats} 顆`,1)])});
      B.push({t:'p',s:`${l.miss.length?`沒算到還沒填耗電的 ${l.miss.length} 項：${l.miss.join('、')}。`:''}實際撐多久以不斷電原廠的放電表為準。${PROOF}`,small:1})}}
    if(T.h){H('鐵塔與天線');B.push({t:'plan',k:'tower',alt:'鐵塔天線配置圖',h:lim(12+s.an.length,16,22)});
      B.push({t:'table',head:['編號','天線','離塔腳','方向（真北）','線材與長度'],w:[8,20,13,31,28],al:'cllll',rows:order(s).map((a,i)=>{const l=line(s,a),d=km(a);return [String(i+1),a.n,`${m1(a.h)} m`,[AN[a.k].dir?dirText(a.dir):a.k==='omni'?'全向性':'—',far(a)?`對 ${far(a)}${d?`，${m1(d.km)} km`:''}`:''].filter(Boolean).join('\n'),l?`${l.n} ${l.spec}\n約 ${l.m} m`:'—']})});
      B.push({t:'p',s:`${TW[T.k]}，塔高 ${m1(T.h)} m${T.base?`，塔腳離地 ${m1(T.base)} m`:''}，塔腳到機櫃 ${m1(T.run)} m。長度已多抓一成；圖上塔身寬度與天線大小是示意。`,small:1});
      const wa=warns(s);if(wa.length)B.push({t:'list',items:wa.map(q=>q.s)});
      if(s.an.length){H('鐵塔材料（估算）');B.push({t:'table',head:['品名','規格','數量','說明'],w:[25,20,15,40],al:'llrl',rows:bom(s).map(b=>[b.name,b.spec||'—',`${b.n} ${b.unit}`,b.note||'—'])})}}
    if(o.plan){H('機房平面圖');B.push({t:'plan',alt:'機房平面圖'});const C=clear(o.plan),ti=tight(C);B.push({t:'p',s:[o.size?`外框 ${o.size}。`:'',C.length?`${gapText(C)}（離牆）。`:''].join(''),small:1});if(ti.length)B.push({t:'list',items:ti});REPORT.cabling(B,H,o.plan)}
    H('注意事項');B.push({t:'list',items:['本報告是初步規劃，實際位置、尺寸與長度以現場複核為準。','鐵塔能不能承受這些天線與風力，要由結構技師確認；上塔作業由合格人員施作。','饋線在靠近天線、塔腳、進機房前都要接地；避雷針的保護範圍與接地依建築物相關規定辦理。','微波要看得到對方站臺，中間不能有樹或房子擋住；圖上的方向是真北，用指北針對準時要先換算。',PROOF]});
    if(ph.length)B.push({t:'photos',s:'附件　現場照片',items:ph});return B}
  /* ---------- 登記 ---------- */
  const ID=/^[A-Za-z0-9_-]{1,40}$/,own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k)?o[k]:null;
  RADIO.addKind('site',{n:'站臺',q:'座',pre:'SITE-',hide:'siteOn',steps:STEPS,place:x=>x.site.name||RADIO.unitName(x.unit),
    F:{'site.name':['s',40],'site.tx':['n',0,60],'site.duty':['n',1,100],'site.hrs':['n',.5,72],'site.tw.k':['s',10],'site.tw.h':['n',1,300],'site.tw.base':['n',0,500],'site.tw.run':['n',0,300],'site.tw.sep':['n',.5,30],...Object.fromEntries(STEPS.flatMap(q=>q.f).map(f=>[f.p,['s',80]]))},
    init(x){x.model=MODEL;x.site={name:'',tx:null,duty:null,hrs:null,rk:[],bt:null,bk:'',md:{},an:[],tw:{k:'self',h:null,base:null,run:null,sep:null},q:Object.fromEntries(STEPS.flatMap(q=>q.f).map(f=>[f.p.slice(7),'']))}},
    /* 匯入的不可信：認不得的設備當成「其他」、疊在一起的移到空位，id 不可以重複 */
    clean(x,o){const s=x.site,q=o.site&&typeof o.site==='object'?o.site:{},seen=new Set(),key=(v,p)=>{let i=typeof v==='string'&&ID.test(v)?v:'';for(let n=0;!i||seen.has(i);n++)i=p+n;seen.add(i);return i};
      const num=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b?v:null,str=(v,n,d)=>(typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,n):'')||d,int=(v,a,b,d)=>Math.round(num(v,a,b)??d);
      if(x.model===RADIO.MODEL)x.model=MODEL;if(!Object.hasOwn(TW,s.tw.k))s.tw.k='self';if(s.tx!=null)s.tx=Math.round(s.tx);
      const R=Array.isArray(q.rk)&&q.rk.length===2&&q.rk.every(r=>r&&typeof r==='object'&&Array.isArray(r.L))?q.rk:[];
      const dm=(v,a,b)=>{const n=num(v,a,b);return n==null?null:Math.round(n)};
      s.rk=R.map((r,i)=>{const k={n:str(r.n,20,NM[i]),u:int(r.u,UMIN,UMAX,42),L:[]};for(const d of r.L.slice(0,UMAX)){if(!d||typeof d!=='object')continue;const c=own(BY,d.k)||BY.own,u=int(d.u,1,UMAX,c.u),at=near(k,u,int(d.at,1,UMAX,1));
          if(at)k.L.push({id:key(d.id,'d'),k:c.k,n:str(d.n,30,c.n),u,at,w:num(d.w,0,20000),kg:num(d.kg,0,2000),va:c.k==='ups'?num(d.va,100,200000):null,...(c.k==='g6'?{ch:int(d.ch,1,CH,CH)}:{})})}
        const dp=dm(r.d,200,2000),ht=dm(r.h,300,4000);if(dp)k.d=dp;if(ht)k.h=ht;if(r.t==='open')k.t='open';return k});
      const b=q.bt,md=q.md&&typeof q.md==='object'?q.md:{};s.bt=s.rk.length&&b&&typeof b==='object'?{n:int(b.n,0,48,6),ah:num(b.ah,1,3000)??100}:null;s.bk=own(BK,q.bk)?q.bk:'';
      s.md={};for(const k of Object.keys(md).slice(0,99))if(mdOk(k)){const v=str(md[k],40);if(v)s.md[k]=v}
      s.an=(Array.isArray(q.an)?q.an:[]).slice(0,30).filter(a=>a&&typeof a==='object').map(a=>{const c=own(AN,a.k)||AN.own,d=num(a.dir,-3600,3600);
        return {id:key(a.id,'a'),k:c.k,n:str(a.n,30,c.n),h:r1(num(a.h,0,300)??0),dir:d==null||!c.dir?null:(Math.round(d)%360+360)%360,len:r1(num(a.len,.1,30)??c.len),far:str(a.far,40,''),fid:typeof a.fid==='string'&&ID.test(a.fid)?a.fid:''}})},
    words:x=>[x.site.name],
    /* 複製到另一個地點：設計留著；站名、方向、對方站臺是那個地點自己的 */
    renew(x){x.site.name='';for(const a of x.site.an){a.dir=null;a.far=a.fid=''}}});
  return {U,RW,IN,UMIN,UMAX,MODEL,CH,CAT,LIB,BY,TW,ANT,AN,BK,STEPS,RUN,SEP,TXW,IDLE,FRONT,REAR,nameOf,find,starter,step,other,add,resize,tall,total,care,sorted,uText,sizeOf,load,power,tower,span,antennas,order,retower,turn,put,dirText,aim,line,warns,bom,clear,gapText,tight,dims,hits,fit,room,brief,bare,mdKey,mdMove,list,listText,inherit,fillSame,missing,report,m1};
})();
/*@@PURE-END*/
/* ---------- 圖層與顏色 ---------- */
Object.assign(FILL,{srk:'#FBFCFD',srail:'#E8EDF2',srf:'#DDF1F6',sflt:'#ECE3FC',snet:'#DDE9FE',spwr:'#FBEFCB',setc:'#EDF0F4',sbld:'#EEF2F6',stow:'#DCE3EB'});
Object.assign(TH_DARK.f,{srk:'#091424',srail:'#152742',srf:'#113E4E',sflt:'#33265C',snet:'#1A3768',spwr:'#4A3A10',setc:'#24344C',sbld:'#162842',stow:'#2B4468'});
Object.assign(LS,{S_RACK:{s:'#1B2430',w:1.3,c:7},S_U:{s:'#AEB6BF',w:.5,c:9},S_RF:{s:'#0B7285',w:1.1,c:4},S_FLT:{s:'#7C3AED',w:1.1,c:6},S_NET:{s:'#2563EB',w:1.1,c:5},S_PWR:{s:'#A16207',w:1.1,c:2},S_ETC:{s:'#6B7785',w:.8,c:8},
  T_BODY:{s:'#1B2430',w:1.2,c:7},T_LINE:{s:'#8A96A3',w:.7,c:8},T_CAB:{s:'#A16207',w:.9,dash:1,c:2},T_OMNI:{s:'#C0262D',w:1.3,c:1},T_MW:{s:'#2563EB',w:1.3,c:5},T_LTE:{s:'#7C3AED',w:1.3,c:6},T_YAGI:{s:'#0B7285',w:1.3,c:4},T_GPS:{s:'#1F7A4D',w:1.3,c:3},T_ROD:{s:'#1B2430',w:1.3,c:7},T_OWN:{s:'#6B7785',w:1.3,c:8}});
Object.assign(TH_DARK.s,{S_RACK:'#DCE6F2',S_U:'#2C4666',S_RF:'#7FE3F2',S_FLT:'#D6A8FF',S_NET:'#6CB4FF',S_PWR:'#FFD166',S_ETC:'#8FA8C2',
  T_BODY:'#DCE6F2',T_LINE:'#5C7896',T_CAB:'#FFD166',T_OMNI:'#FF7B7B',T_MW:'#6CB4FF',T_LTE:'#D6A8FF',T_YAGI:'#7FE3F2',T_GPS:'#3DDC97',T_ROD:'#F1F5FA',T_OWN:'#8FA8C2'});
Object.assign(AIA,{S_RACK:'T-RACK',S_U:'T-RACK-DETL',S_RF:'T-COMM-EQPM',S_FLT:'T-COMM-FILT',S_NET:'T-DATA',S_PWR:'E-POWR-EQPM',S_ETC:'T-RACK-ACCS',T_BODY:'S-TOWR',T_LINE:'S-TOWR-DETL',T_CAB:'T-COMM-CABL',T_OMNI:'T-COMM-ANTN',T_MW:'T-COMM-ANTN',T_LTE:'T-COMM-ANTN',T_YAGI:'T-COMM-ANTN',T_GPS:'T-COMM-GPS',T_ROD:'E-LITE-PROT',T_OWN:'T-COMM-ANTN'});
const sClip=(s,w,f)=>{if(tw(s,f)<=w)return s;let o='';for(const c of String(s)){if(tw(o+c+'…',f)>w)break;o+=c}return o+'…'};
/* ---------- 機櫃圖：兩座並排、照實際比例；存成圖片、CAD、報告時右邊再加電池組 ---------- */
/* 設備面板上的小圖案，不用讀字也分得出來。(x,y) 是左上角、g＝字的兩邊各剩多寬：放不下就少畫，不壓到字 */
function rackFace(d,q,L,x,y,h,g){const w=SITE.IN,m=y+h/2,P=(n,gap,sz,f)=>{for(let i=0;i<n;i++){const a=16+i*gap;if(a+sz>g)break;f(x+a);f(x+w-a-sz)}},ln=(a,b,c,e,s=.7)=>d.line(a,b,c,e,L,s),dot=r=>a=>d.circle(a+r,m,r,L);
  if(q.k==='gtr'){for(let i=0;i<4&&30+i*13<g;i++)ln(x+18+i*13,y+18,x+18+i*13,y+h-18);if(g>56){d.circle(x+w-34,m,16,L);d.circle(x+w-34,m,5,L)}}
  else if(q.k==='vent')P(4,20,12,a=>ln(a,y+12,a+12,y+h-12));
  else if(q.k==='pp'||q.k==='sw')P(4,20,14,a=>d.rect(a,m-7,14,14,L,null,.6));
  else if(q.k==='arr')P(3,30,20,dot(10));else if(q.k==='odf'||q.k==='pdu')P(4,22,12,dot(6));
  else if(q.k==='dup')P(2,36,28,a=>d.rect(a,y+16,28,h-32,L,null,.7));else if(q.k==='psel')P(3,26,18,a=>d.rect(a,y+18,18,h-36,L,null,.7));
  else if(q.k==='poe')P(3,26,20,a=>d.rect(a,m-10,20,20,L,null,.7));else if(q.k==='srmc'||q.k==='jp'||q.k==='rmc'&&q.u===1)P(4,22,12,dot(6));
  else if(q.k==='comb')P(2,44,34,a=>d.rect(a,y+20,34,h-40,L,null,.7));
  else if((q.k==='ups'||q.k==='rect')&&g>70)d.rect(x+18,y+16,Math.min(58,g-30),h-32,L,null,.8);
  else if(q.k==='bat'&&g>56){ln(x+26,m,x+54,m,1);ln(x+w-54,m,x+w-26,m,1);ln(x+w-40,m-14,x+w-40,m+14,1)}}
const RKL={rf:'S_RF',flt:'S_FLT',net:'S_NET',pwr:'S_PWR',etc:'S_ETC'},RKF={rf:'srf',flt:'sflt',net:'snet',pwr:'spwr',etc:'setc'};
/* GTR 8000 整組：由上往下是功放 PA、接收分配、收發機 XCR、電源 PS，位置和設備組成圖一樣。頻道少，用不到的就畫空格 */
function faceG6(d,q,x,y,h){const L='S_RF',w=SITE.IN,k=h/22,f=Math.min(31,k*.7),cw=132,g=(w-3*cw)/4,pw=(w-7*8)/6,B=(on,a,b,c,e)=>d.rect(a,b,c,e,on?L:'S_U',on?'srk':null,on?.8:.4),T=(on,cx,cy,t)=>{if(on)d.text(cx-f*.36,cy,t,f,'TEXT','middle',90)};
  for(let i=0;i<3;i++){const X=x+g+i*(cw+g),a=2*i+1,p1=q.ch>=a,p2=q.ch>a;B(p1,X,y+1.5*k,cw,7.3*k);B(p1,X,y+10.2*k,cw,8.6*k);
    T(p1,X+cw*.3,y+5.2*k,'PA'+a);T(p2,X+cw*.7,y+5.2*k,'PA'+(a+1));T(p1,X+cw*.2,y+14.5*k,'XCR'+a);T(p2,X+cw*.8,y+14.5*k,'XCR'+(a+1));if(i!==1)T(p1,X+cw*.5,y+14.5*k,'HUB')}
  B(1,x+6,y+9*k,w-12,k);d.text(x+w/2,y+9.5*k+f*.34,'接收分配',f*.95,'TEXT');for(let i=0;i<6;i++){const X=x+8+i*(pw+8);B(q.ch>i,X,y+19*k,pw,2.8*k);T(q.ch>i,X+pw/2,y+20.4*k,'PS'+(i+1))}}
/* 發射耦合器：四個腔體，中間十字和調整桿 */
function faceTxc(d,q,x,y,h){const L='S_FLT',X=x+34,Y=y+62,W=SITE.IN-68,H=h-78,cw=W/2-27,ch=H*.36,cy=Y+H/2;d.rect(X,Y,W,H,L,'srk',1);
  for(const a of [X+12,X+W-12-cw])for(const b of [Y+12,Y+H-12-ch]){d.rect(a,b,cw,ch,L,'srail',.7);for(const z of [.2,.8])d.line(a,b+ch*z,a+cw,b+ch*z,L,.6)}
  for(const z of [.25,.75]){const a=X+W*z,t=H*.12;d.line(a,cy-t,a,cy+t,L,1.2);for(const b of [cy-t,cy+t])d.line(a-16,b,a+16,b,L,1.2)}
  d.rect(X+W/2-9,Y,18,H,L,'sflt',.8);d.rect(X,cy-7,W,14,L,'sflt',.8)}
/* 電池組：開放式架子，一層幾顆看總數。(x,y)＝左下角（地面），回傳寬和高。電池的大小是一般 12 V 100 Ah 的樣子 */
function battAt(d,b,x,y){const c=b.n<=8?2:b.n<=15?3:b.n<=24?4:6,R=Math.ceil(b.n/c),bw=330,bh=215,g=40,p=34,sh=350,W=c*(bw+g)+g+2*p,H=R*sh+30;
  for(const a of [x,x+W-p])d.rect(a,y-H,p,H,'S_RACK','srail',1.1);
  for(let r=0;r<R;r++){const Y=y-60-r*sh;d.rect(x+p,Y,W-2*p,16,'S_RACK','srail',.8);
    for(let i=0;i<Math.min(c,b.n-r*c);i++){const a=x+p+g+i*(bw+g);for(const z of [.18,.74])d.rect(a+bw*z,Y-bh-18,26,18,'S_PWR','spwr',.8);d.rect(a,Y-bh,bw,bh,'S_PWR','spwr',1.1);d.text(a+bw/2,Y-bh/2+15,`12V ${SITE.m1(b.ah)}Ah`,42,'TEXT')}}
  return {W,H}}
const bBatt=b=>{const d=new Dw(700);battAt(d,b,0,0);return d};
/* o：{sel 選到的, title 標題, full 右邊加電池組} */
function bRack(s,o={}){const UH=SITE.U,RW=SITE.RW,IN=SITE.IN,RL=(RW-IN)/2,G=44,mx=Math.max(...s.rk.map(r=>r.u)),yb=mx*UH,d=new Dw(800),N=['機櫃 1','機櫃 2'];let fl=0,hi=yb,wd=2*RW+G;
  s.rk.forEach((r,i)=>{const x=i*(RW+G),X=x+RL,y0=yb-r.u*UH,t=SITE.total(r),Y=u=>yb-u*UH,ex=r.h?r.h-r.u*UH:0,bo=r.h?Math.min(110,Math.max(30,ex*.55)):80,tp=r.h?Math.max(20,ex-bo):46,sz=SITE.sizeOf(r);/* 外觀高度扣掉放設備的部分，分給底座和上蓋 */
    fl=Math.max(fl,yb+bo);hi=Math.min(hi,y0-tp-26);
    if(r.t==='open'){d.rect(x,y0-tp,RW,tp,'S_RACK','srail',1.2);d.rect(x,yb,RW,bo,'S_RACK','srail',1.2);for(const a of [x,x+RW-RL])d.rect(a,y0,RL,r.u*UH,'S_RACK','srail',1.2)}
    else{d.rect(x,y0-tp,RW,yb+bo-y0+tp,'S_RACK','srk',1.3);for(const a of [x+8,x+RW-RL+4])d.rect(a,y0,RL-12,r.u*UH,'S_U','srail',.5);
      if(r.h){for(const z of [.12,.8])d.rect(x-14,y0+r.u*UH*z,14,90,'S_RACK','srail',1);for(const a of [x+36,x+RW-86])d.rect(a,yb+bo,50,20,'S_RACK','srail',1)}}
    for(let u=1;u<=r.u;u++){d.line(X,Y(u),X+IN,Y(u),'S_U',.4);if(u===1||u%5===0)for(const a of [x+RL/2,x+RW-RL/2])d.text(a,Y(u-1)-UH*.24,u,33,'NOTE')}
    for(const q of r.L){const L=RKL[SITE.BY[q.k].c],y=Y(q.at+q.u-1),h=q.u*UH,n=SITE.nameOf(q),f=Math.min(q.u>1?42:37,Math.max(32,(IN-140)/tw(n,1))),n2=sClip(n,IN-24,f),big=q.k==='g6'&&q.u>14?faceG6:q.k==='txc'&&q.u>7?faceTxc:null;d.poly([[X+2,y+2],[X+IN-2,y+2],[X+IN-2,y+h-2],[X+2,y+h-2]],L,RKF[SITE.BY[q.k].c],true,1.1);
      if(big)big(d,q,X,y,h);else rackFace(d,q,L,X,y,h,(IN-tw(n2,f))/2-10);
      /* 感應區要蓋在字上面：大家都是點名稱，字會擋住點擊 */
      d.text(X+IN/2,(big?y+34:y+h/2)+f*.36,n2,f,'TEXT','middle',0,q.k==='gtr'||!!big);kHitBox(d,X,y,X+IN,y+h,q.id)}
    const g=r.L.find(q=>q.id===o.sel);if(g)d.rect(X-10,Y(g.at+g.u-1)-6,IN+20,g.u*UH+12,'FSEL',null,1.1);
    d.text(x+RW/2,y0-tp-26,sClip(`${N[i]}　${r.n}`,RW,50),50,'TEXT','middle',0,true);d.text(x+RW/2,yb+bo/2+10,`${r.u}U・用 ${t.used}U・空 ${t.free}U`,38,'NOTE');if(sz)d.text(x+RW/2,yb+bo+70,sz,38,'NOTE')});
  if(o.full&&s.bt&&s.bt.n){const x=wd+70,{W,H}=battAt(d,s.bt,x,fl);d.text(x+W/2,fl-H-34,'電池組',50,'TEXT','middle',0,true);d.text(x+W/2,fl+70,`${s.bt.n} 顆 12 V ${SITE.m1(s.bt.ah)} Ah`,38,'NOTE');wd=x+W}
  if(o.title)d.text(wd/2,hi-93,o.title,56,'TEXT','middle',0,true);
  return d}
/* ---------- 鐵塔圖：左邊側面圖（高度照比例，塔身寬度是示意）、右邊說明，下面是由上往下看的方向 ---------- */
const TWL={omni:'T_OMNI',lte:'T_LTE',odr:'T_LTE',mw:'T_MW',yagi:'T_YAGI',gps:'T_GPS',rod:'T_ROD',own:'T_OWN'};
/* 天線符號。u＝圖上一點、(x,y)＝裝的位置（mm），回傳符號的中心與半徑（牽線和點選用） */
function antSym(d,a,x,y,u){const L=TWL[a.k],h=Math.max(a.len*1000,9*u);
  if(a.k==='omni'||a.k==='rod'){d.line(x,y,x,y-h,L,a.k==='omni'?2.6:1.2);if(a.k==='omni')d.rect(x-2.4*u,y-5*u,4.8*u,5*u,L,'stow',.8);else d.poly([[x-2.5*u,y-h+6*u],[x,y-h-2*u],[x+2.5*u,y-h+6*u]],L,null,false,1.1);return {y:y-h/2,r:Math.max(h/2,8*u)}}
  if(a.k==='gps'){d.poly(Array.from({length:9},(_,i)=>{const z=Math.PI*(1+i/8);return [x+5*u*Math.cos(z),y+7*u*Math.sin(z)]}),L,'stow',true,1);return {y:y-3*u,r:8*u}}
  const H=Math.max(h,15*u);
  if(a.k==='mw'){d.poly(Array.from({length:13},(_,i)=>{const z=Math.PI*(i/12-.5);return [x+(7*Math.cos(z)-2)*u,y+H/2*Math.sin(z)]}),L,'stow',true,1.1);d.line(x-2*u,y-H/2,x-2*u,y+H/2,L,1.1);d.circle(x+1.5*u,y,1.6*u,L)}
  else if(a.k==='lte'){d.rect(x-3.2*u,y-H/2,6.4*u,H,L,'stow',1.1);d.line(x-3.2*u,y-H/6,x+3.2*u,y-H/6,L,.7);d.line(x-3.2*u,y+H/6,x+3.2*u,y+H/6,L,.7)}
  else if(a.k==='odr'){d.rect(x-3*u,y-6.5*u,13*u,13*u,L,'stow',1.1);d.line(x,y-3*u,x+7*u,y-3*u,L,.8);d.circle(x+3.5*u,y+2*u,1.6*u,L)}
  else if(a.k==='yagi'){d.line(x-4*u,y,x+13*u,y,L,1.1);for(let i=0;i<5;i++)d.line(x+(i*4-3)*u,y-(6-i*.8)*u,x+(i*4-3)*u,y+(6-i*.8)*u,L,1)}
  else d.poly([[x-6*u,y],[x,y-7*u],[x+6*u,y],[x,y+7*u]],L,'stow',true,1.1);
  return {y,r:Math.max(H/2,9*u)}}
function bTower(x,o={}){const s=x.site,t=SITE.tower(s),A=SITE.order(s),far=siteFar(x),km=siteKm(x),AN=SITE.AN,dir=A.filter(a=>AN[a.k].dir),top=Math.max(t.h,...A.map(a=>SITE.span(a)[1])),tot=(t.base+top)*1000;
  /* u＝圖上一點是幾 mm：天線多的時候圖要高一點，右邊的字才排得下 */
  const u=tot/Math.max(340,A.length*50),d=new Dw(300*u),X=v=>v*u,G=h=>-(t.base+h)*1000,xc=X(112),TX=X(208),RX=X(372),f1=13*u,f2=11.6*u,hp=t.h*1000/u,no=a=>A.indexOf(a)+1,bd=X(54);
  d.line(X(0),0,RX,0,'T_BODY',1.4);
  if(t.base){d.rect(xc-bd,-t.base*1000,bd*2,t.base*1000,'T_LINE','sbld',1);if(t.base*1000>20*u)d.text(xc,-t.base*500+f2*.35,`離地 ${SITE.m1(t.base)} m`,f2,'NOTE')}
  /* 高度尺：從塔腳算起 */
  const st=[.5,1,2,5,10,20,50].find(v=>v*1000/u>=30)||100;d.line(X(32),G(0),X(32),G(t.h),'T_LINE',.8);
  for(let h=0;h<=t.h+1e-6;h+=st){d.line(X(28),G(h),X(36),G(h),'T_LINE',.8);if((h||t.base)&&(t.h-h>=st*.45||h===t.h))d.text(X(25),G(h)+f2*.35,SITE.m1(h),f2,'NOTE','end')}
  if(t.h%st){d.line(X(28),G(t.h),X(36),G(t.h),'T_LINE',.8);d.text(X(25),G(t.h)+f2*.35,SITE.m1(t.h),f2,'NOTE','end')}
  d.text(X(32),G(t.h)-f2*.9,'m',f2,'NOTE');
  /* 塔身 */
  const wb=Math.min(30,Math.max(9,hp*.1)),W=h=>u*(t.k==='self'?Math.max(4,wb-(wb-4)*h/(t.h*.86)):t.k==='guy'?4:t.k==='mono'?6.5-3.5*h/t.h:1.8),pt=(h,sg)=>[xc+sg*W(h),G(h)];
  if(t.k==='self'||t.k==='guy'){const m=Math.min(14,Math.max(3,Math.round(hp/(t.k==='self'?24:16)))),H=Array.from({length:m+1},(_,i)=>t.h*(1-Math.pow(1-i/m,t.k==='self'?1.35:1)));
    for(let i=0;i<m;i++){d.line(...pt(H[i],-1),...pt(H[i+1],1),'T_LINE',.8);d.line(...pt(H[i],1),...pt(H[i+1],-1),'T_LINE',.8);if(i)d.line(...pt(H[i],-1),...pt(H[i],1),'T_LINE',.8)}
    for(const sg of [-1,1])d.poly(H.map(h=>pt(h,sg)),'T_BODY',null,false,1.4);d.line(...pt(t.h,-1),...pt(t.h,1),'T_BODY',1.4);
    if(t.k==='guy')for(const [q,z] of [[.36,.62],[.68,.8],[.97,1]])for(const sg of [-1,1])d.line(...pt(t.h*q,sg),xc+sg*bd*z,G(0),'T_LINE',.7)}
  else{d.poly([pt(0,-1),pt(t.h,-1),pt(t.h,1),pt(0,1)],'T_BODY','stow',true,1.1);if(t.k==='pole')for(const sg of [-1,1])d.line(...pt(t.h*.5,sg),xc+sg*Math.min(18*u,t.h*420),G(0),'T_LINE',.9)}
  /* 天線：塔頂的往上長（剛好兩支射頻天線就左右對稱），其他的用支架伸出去；高度重疊的換一邊，不會畫在一起 */
  const lanes=[],P=new Map(),up=A.filter(a=>AN[a.k].up&&a.h>=t.h),two=up.length===2&&up.every(a=>a.k==='omni');let nt=0;
  for(const a of A){let px,y=G(a.h);if(AN[a.k].up&&a.h>=t.h){px=xc+(two?nt?11*u:-11*u:nt?(nt%2?1:-1)*Math.ceil(nt/2)*13*u:0);if(nt||two)d.line(xc,y,px,y,'T_BODY',1);nt++}
    else{const c=(SITE.span(a)[0]+SITE.span(a)[1])/2,r=Math.max(a.len*500,9*u),y0=G(c)-r,y1=G(c)+r;let k=0;while((lanes[k]||[]).some(([p,q])=>y0<q&&p<y1))k++;(lanes[k]=lanes[k]||[]).push([y0,y1]);const sg=k%2?-1:1;px=xc+sg*(W(a.h)+(15+(k>>1)*17)*u);d.line(xc+sg*W(a.h),y,px,y,'T_BODY',1)}
    P.set(a,{px,...antSym(d,a,px,y,u)})}
  /* 線路：沿塔身下來，到機櫃 */
  const cab=A.filter(a=>AN[a.k].ln);if(cab.length){const hi=Math.max(...cab.map(a=>a.h)),q=X(176);d.poly([[xc+W(hi)*.4,G(hi)],[xc+W(0)*.4,G(0)-2*u],...(t.base?[[xc+bd*.55,G(0)-2*u],[xc+bd*.55,G(0)+Math.min(14*u,t.base*700)]]:[[q,-2*u]])],'T_CAB',null,false,1);
    if(!t.base){d.rect(q,-17*u,14*u,17*u,'T_BODY','sbld',1);d.line(q+7*u,-14*u,q+7*u,-3*u,'T_BODY',.7)}}
  d.text(RX,f2*1.3,`塔腳到機櫃 ${SITE.m1(t.run)} m`,f2,'NOTE','end');d.text(X(0),f2*1.3,t.base?'地面':SITE.TW[t.k],f2,'NOTE','start');
  const row=(a,q,L)=>{if(a.id===o.sel)d.rect(TX-5*u,q.t-3*u,RX-TX+9*u,q.h+6*u,'FSEL',null,.8);let y=q.t+f1*.95;d.text(TX,y,sClip(`${no(a)} ${a.n}`,RX-TX,f1),f1,TWL[a.k],'start',0,true);for(const l of L){y+=f2*1.22;d.text(TX,y,sClip(l,RX-TX,f2),f2,'TEXT','start')}kHitBox(d,TX-6*u,q.t-3*u,RX+4*u,q.t+q.h+3*u,a.id)};
  const lab=A.map(a=>{const l=SITE.line(s,a),L=[`高 ${SITE.m1(a.h)} m${a.h>=t.h&&AN[a.k].up?'（塔頂）':''}`,l?`${l.co?`${l.spec} 饋線`:l.n}約 ${l.m} m`:''].filter(Boolean);return {a,L,y:P.get(a).y,h:f1*1.1+L.length*f2*1.22}});
  for(const q of KIT.stack(lab,-tot-8*u,-14*u,9*u)){row(q.a,q,q.L);const p=P.get(q.a),ly=q.t+f1*.6,rr=q.a.k==='omni'||q.a.k==='rod'?3*u:9*u,sx=p.px+(p.px<xc?-rr*.2:rr);d.poly([[TX-7*u,ly],[TX-15*u,ly],[sx,p.y]],TWL[q.a.k],null,false,.5)}
  for(const a of A){const p=P.get(a);if(a.id===o.sel){const r=Math.max(p.r,10*u)+4*u,w=a.k==='omni'||a.k==='rod'?6.5*u:14*u;d.rect(p.px-w,p.y-r,w*2,r*2,'FSEL',null,.8)}kHitBox(d,p.px-16*u,p.y-Math.max(p.r,14*u),p.px+16*u,p.y+Math.max(p.r,14*u),a.id)}
  /* 方向：由上往下看，上面是北 */
  if(dir.length){const R=X(50),cy=f2*2.6+R+X(20),H=dir.map(a=>f1*1.1+f2*1.22*(1+!!far(a)));d.circle(xc,cy,R,'T_LINE');d.circle(xc,cy,R*.5,'T_LINE');
    ['北','東','南','西'].forEach((n,i)=>{const z=i*Math.PI/2,sx=Math.sin(z),c=-Math.cos(z);d.line(xc+sx*R*.9,cy+c*R*.9,xc+sx*R*1.06,cy+c*R*1.06,'T_LINE',1);d.text(xc+sx*(R+11*u),cy+c*(R+10*u)+f2*.36,n,f2,i?'NOTE':'TEXT','middle',0,!i)});
    d.poly([[xc-5*u,cy+4*u],[xc,cy-6*u],[xc+5*u,cy+4*u]],'T_BODY','stow',true,1.1);const used={};
    for(const a of dir){if(a.dir==null)continue;const z=a.dir*Math.PI/180,sx=Math.sin(z),c=-Math.cos(z),k=Math.round(a.dir/14)%26,n=used[k]=(used[k]||0)+1,r=R-9*u-(n-1)*17*u;d.line(xc+sx*7*u,cy+c*7*u,xc+sx*(r-8*u),cy+c*(r-8*u),TWL[a.k],1.3);d.circle(xc+sx*r,cy+c*r,8*u,TWL[a.k],'stow');d.text(xc+sx*r,cy+c*r+f2*.36,no(a),f2,'TEXT','middle',0,true);kHitBox(d,xc+sx*r-13*u,cy+c*r-13*u,xc+sx*r+13*u,cy+c*r+13*u,a.id)}
    let y=cy-R-X(12);d.text(TX,y+f2,'朝哪個方向（上面是北）',f2,'NOTE','start');y+=f2*1.9;dir.forEach((a,i)=>{const k=km(a);row(a,{t:y,h:H[i]},[SITE.dirText(a.dir),far(a)?`對 ${far(a)}${k?`，${SITE.m1(k.km)} km`:''}`:''].filter(Boolean));y+=H[i]+8*u})}
  d.poly([[X(-2),0],[X(-2),0]],'HIT',null);if(o.title)d.text(X(186),-tot-26*u,o.title,15*u,'TEXT','middle',0,true);
  return d}
OBJ_SHAPE.grack=({Rr,Ln,tag,hw,hd},o)=>{Rr(-hw,-hd,hw,hd,'SASH','white',1.4);Rr(-hw+40,-hd+60,hw-40,hd-60,'SASH',null,.6);Ln(-hw,hd,hw,hd,'SASH',2.4);tag(o.k==='gr1'?'機櫃 1':'機櫃 2',hd)};
/* 電池組：看得出一顆一顆的 */
OBJ_SHAPE.gbat=({Rr,Ln,tag,hw,hd})=>{Rr(-hw,-hd,hw,hd,'SASH','white',1.4);for(const x of [-.94,.06])Rr(hw*x,-hd*.6,hw*(x+.88),hd*.6,'SASH',null,.8);Ln(-hw,hd,hw,hd,'SASH',2.4);tag('電池組',hd)};
OBJ_SHAPE.gin=({Rr,Ln,tag,hw,hd})=>{Rr(-hw,-hd,hw,hd,'SASH','white',1.4);for(const x of [-.5,0,.5])Ln(hw*x,-hd,hw*x,hd,'SASH',1);tag('進線口',hd)};
/* ---------- 畫面：共用 ---------- */
/* 對方站臺：選清單裡的，就用那一座現在的名稱和座標；自己打的只有文字 */
const siteOf=id=>id&&radio.st.find(q=>q.id===id&&q.kind==='site');
const siteFar=()=>a=>{const y=siteOf(a.fid);return y?RADIO.nameOf(y):a.far};
const siteKm=x=>a=>{const y=siteOf(a.fid);return y?SITE.aim(x.geo,y.geo):null};
/* 復原：機櫃和鐵塔各記各的，最多 30 步。只記圖上的東西，會勘選好的內容不會被退掉 */
const siteUn={},SPART={rack:['rk','bt'],tower:['tw','an']};let siteNud='';
const siteSnap=(x,t)=>JSON.stringify(SPART[t].map(k=>x.site[k])),siteHas=(x,t)=>!!(siteUn[x.id+t]||[]).length;
function sitePush(x,t,b){siteUn[x.id+t]=[...(siteUn[x.id+t]||[]).slice(-29),b];rTouch(x)}
/* 改一個地方：真的有變才記一步 */
function siteDo(x,t,fn){const b=siteSnap(x,t);fn();if(siteSnap(x,t)===b)return false;sitePush(x,t,b);return true}
/* 沒選過就先選一個，而且記住是哪一個：不記的話，移過另一臺之後「最上面那臺」就換人，方向鍵看起來像沒反應 */
const rkSel=x=>{const f=SITE.find(x.site,view.ks);if(f)return f;const L=x.site.rk.flatMap(SITE.sorted),o=L.find(q=>q.k==='gtr')||L[0];view.ks=o?o.id:'';return o?SITE.find(x.site,o.id):null};
const anSel=x=>{const L=SITE.order(x.site),a=L.find(a=>a.id===view.ka)||L.find(a=>a.k!=='rod')||L[0]||null;view.ka=a?a.id:'';return a};
const siteDw=x=>{if(stTabOf(x)==='rack'){const f=rkSel(x);return bRack(x.site,{sel:f&&f.o.id})}const a=anSel(x);return bTower(x,{sel:a&&a.id})};
const siteCan=x=>`<div id="sitecan">${kCan(siteDw(x),'siteTap',stTabOf(x)==='rack'?'機櫃配置圖，點設備可以選取':'鐵塔天線配置圖，點天線可以選取')}</div>`;
/* 按住方向鍵的時候只換圖 */
const siteDraw=x=>{const c=$('#sitecan .kcan');if(c)c.innerHTML=toSVG(siteDw(x),0,0,TH_DARK)};
/* 打字改的：只換圖和算出來的數字，不動輸入框和按鈕，不然使用者接著點的那一下會落空 */
function siteLive(x){siteDraw(x);const t=stTabOf(x);for(const [id,f] of t==='rack'?[['siteout',rackOut],['siteups',upsOut],['sitebat',battPic]]:[['siteout',towerOut],['sitebom',towerBom]]){const el=$('#'+id);if(el)el.innerHTML=f(x)}
  const el=$('.dock [data-kd="dev"]'),L=t==='rack'?x.site.rk.flatMap(r=>r.L.map(o=>[o.id,rkOpt(o)])):SITE.order(x.site).map((a,i)=>[a.id,anOpt(a,i)]);if(el)for(const [id,s] of L){const o=[...el.options].find(q=>q.value===id);if(o)o.textContent=s}}
/* 選到的捲進畫面：選單在最下面，圖可能已經捲過頭 */
function siteShow(id){const g=app.querySelector(`#sitecan [data-obj="${id}"]`);if(!g)return;const r=g.getBoundingClientRect(),a=70,b=innerHeight-160;if(r.top<a||r.bottom>b)scrollBy({top:(r.top+r.bottom-a-b)/2,behavior:'smooth'})}
const siteWarn=L=>L.map(s=>`<p class="warn" style="margin:10px 0 0">⚠ ${esc(s)}</p>`).join('');
const kIn=(k,lab,v,u,ph='',cls='fld')=>`<label class="${cls}"><span>${lab}</span>${u?'<div class="suf">':''}<input data-kd="${k}" ${u?'inputmode="decimal"':''} value="${esc(v??'')}" placeholder="${esc(ph)}" autocomplete="off">${u?`<i>${u}</i></div>`:''}</label>`;
const kFld=(lab,h)=>`<label class="fld"><span>${lab}</span>${h}</label>`;
const siteEnd=(next,lab)=>`<div class="stack" style="margin:14px 0 30px"><button class="b primary" data-act="stTab" data-v="${next}">${lab}</button><div class="two"><button class="b" data-act="sitePNG">存成圖片</button><button class="b" data-act="siteDXF">匯出 CAD</button></div>
    <button class="b" data-act="stReport">📄 匯出規劃報告（Word／PDF）</button></div>`;
const siteBack=(x,t)=>siteHas(x,t)?'<button class="b" data-act="siteUndo">↩ 復原剛才清掉的</button>':'';
/* ---------- 資料 ---------- */
function siteInfoHTML(x){const {T,Dt,unit:us,dup}=stForm(x);return `<div class="panel form">
      ${T('site.name','站名','例：甲山站','fld full')}
      ${us}
      ${T('code','編號','例：SITE-001','fld','enterkeyhint="done"')}${T('model','基地臺型號')}
      ${dup}
      ${T('addr','設置地點／地址','','fld full')}
      ${stGeoHTML(x)}
      ${Dt('installed','安裝日期')}
      <label class="fld full"><span>備註</span><textarea data-rs="note" placeholder="例：鑰匙由誰保管、上山要申請">${esc(x.note)}</textarea></label>
    </div>
    <button class="b primary" data-act="stTab" data-v="sv" style="margin:14px 0 4px">📋 下一步：現場會勘</button>
    <h2>管理</h2>
    ${stManage(x)}`}
/* ---------- 機櫃 ---------- */
const rkOpt=o=>`${SITE.uText(o)}　${SITE.nameOf(o)}`;/* 位置放前面：手機上選單窄，名稱被切掉沒關係，按上移、下移要看得到數字在變 */
/* 還沒排：先看標準配置長什麼樣子，按了才用 */
function rackNewHTML(x){const n=view.rn||SITE.CH,R=SITE.starter(n,uid);
  return `<div class="panel pad stack"><b>先照標準配置排好</b><p class="note" style="margin:0">一座天線系統機櫃、一座無線電設備機櫃，旁邊一組電池。用了之後都可以再改。</p>
      ${kFld('GTR 8000 幾個頻道',kSel('n','GTR 8000 幾個頻道',Array.from({length:SITE.CH},(_,i)=>[String(i+1),`${i+1} 個頻道`]),String(n)))}
      <button class="b primary" data-act="rackNew">✓ 就用這個排法</button>${siteBack(x,'rack')}</div>
    <div style="margin-top:10px">${kCan(bRack(R),'siteTap','標準的機櫃排法')}</div>
    <h2>電池組</h2><div class="panel pad"><div class="kbat">${battPic({site:R})}<p class="note" style="margin:0">${R.bt.n} 顆 12 V ${R.bt.ah} Ah，放在機櫃旁邊的架子上。</p></div></div>`}
const rackOut=x=>siteWarn(SITE.care(x.site));
function rackEdit(x,f){const {o,r}=f,c=SITE.BY[o.k],g=o.k==='g6',us=Array.from({length:12},(_,i)=>i+1);if(!us.includes(o.u))us.push(o.u);
  return `<div class="panel form" data-own="${o.id}" style="margin-top:10px"><div class="full"><b>${esc(SITE.nameOf(o))}</b><p class="note" style="margin:2px 0 0">機櫃 ${r+1}・${SITE.uText(o)}${c.e?`・${c.e}`:''}${c.ok?'':'・大小照實際的機器改'}</p></div>
      ${kIn('rn','名稱',o.n)}${g?kFld('幾個頻道',kSel('rc','幾個頻道',Array.from({length:SITE.CH},(_,i)=>[String(i+1),`${i+1} 個頻道`]),String(o.ch))):kFld('高度',kSel('ru','高度',us.map(v=>[String(v),v+'U']),String(o.u)))}
      ${o.k==='ups'?kIn('rv','容量',o.va,'VA'):c.np?'':kIn('rw',g?'耗電（每個頻道）':o.k==='gtr'?'耗電（發射時）':'耗電',o.w,'W',g||o.k==='gtr'?SITE.TXW:'')}${kIn('rg','重量',o.kg,'kg')}
      ${g||o.k==='gtr'||c.lt?'':kIn('rm','型號',x.site.md[SITE.mdKey(o)],'','','fld full')}</div>`}
/* 電池組 */
const battPic=x=>x.site.bt&&x.site.bt.n?`<div class="kcan" role="img" aria-label="電池組">${toSVG(bBatt(x.site.bt),0,0,TH_DARK)}</div>`:'';
function battHTML(x){const s=x.site,b=s.bt,L=[...new Set([0,2,4,6,8,10,12,16,20,24,b.n])].sort((p,q)=>p-q);
  return `<h2>電池組</h2><div class="panel pad"><div class="kbat"><div id="sitebat">${battPic(x)}</div><div class="stack">${kFld('幾顆 12 V 電池',kSel('bn','幾顆 12 V 電池',L.map(v=>[String(v),v?v+' 顆':'沒有電池組']),String(b.n)))}${b.n?kIn('ba','一顆幾 Ah',SITE.m1(b.ah),'Ah')+kIn('bm','型號',s.md.bt):''}</div></div>
    ${b.n?`<p class="note" style="margin:10px 0 0">前後兩排的要一起算。一顆約 30～40 kg，${b.n} 顆約 ${b.n*30}～${b.n*40} kg，樓上的機房先確認地板撐得住。</p>`:''}</div>`}
/* 不斷電粗估的結果 */
function upsOut(x){const l=SITE.load(x.site),tr=(a,b,c)=>`<tr><td>${a}</td><td>${b}${c?`<br><small style="color:var(--muted)">${c}</small>`:''}</td></tr>`,
    miss=l.miss.length?`<p class="note" style="margin:6px 0 0">※ 還沒算到 ${l.miss.length} 項：${esc([...new Set(l.miss.map(SITE.bare))].join('、'))}。在圖上點它們、填耗電，就會算進去。</p>`:'';
  if(x.site.bt){const p=SITE.power(x.site);return `<div class="tbl"><table style="min-width:0"><tbody>${p.rows.map(([a,b,c,bad])=>tr(esc(a),`<b>${esc(b)}</b>`,c&&(bad?`<b style="color:var(--danger)">${esc(c)}</b>`:esc(c)))).join('')}</tbody></table></div>${siteWarn(p.warns)}${miss}`}
  if(!l.mx)return '<p class="note" style="margin:0">機櫃裡還沒有用電的設備。</p>';const bad=l.have<l.need;
  return `<div class="tbl"><table style="min-width:0"><tbody>${tr('用電',`最大 <b>${l.mx} W</b>，平均 ${l.av} W`)}${tr('不斷電主機',`至少 <b>${l.size} VA</b>`,l.have?bad?`<b style="color:var(--danger)">圖上只有 ${l.have} VA，不夠</b>`:`圖上有 ${l.have} VA，夠用`:`<b style="color:var(--danger)">${x.site.rk.some(r=>r.L.some(o=>o.k==='ups'))?'圖上的不斷電主機還沒填容量':'圖上還沒放不斷電主機'}</b>`)}${tr('電池',`12 V 100 Ah 約 <b>${l.bats} 顆</b>`,`約 ${SITE.m1(l.wh/1000)} kWh，撐 ${SITE.m1(l.hrs)} 小時`)}</tbody></table></div>
    ${miss}`}
function rackHTML(x){const s=x.site;if(!s.rk.length)return rackNewHTML(x);const f=rkSel(x),l=SITE.load(s),val=(L,v)=>[...new Set([...L,v])].sort((a,b)=>a-b),u=s.bt?'個':'臺';
  return `${s.bt?'':'<div class="panel pad stack" style="margin-bottom:10px"><p class="note" style="margin:0">這是之前的排法。可以換成標準配置：天線系統機櫃、無線電設備機櫃、電池組。</p><button class="b" data-act="rackRedo">換成標準配置（可以復原）</button></div>'}
    ${siteCan(x)}<div id="siteout">${rackOut(x)}</div>${f?rackEdit(x,f):''}
    ${s.bt?battHTML(x):''}
    <h2>${s.bt?'停電能撐多久（粗估）':'不斷電系統（粗估）'}</h2>
    <div class="panel pad stack">${s.bt?kFld('停電時 GTR 8000 靠什麼',kSel('bk','停電時 GTR 8000 靠什麼',[['','還不確定'],...Object.entries(SITE.BK)],s.bk)):''}
      <div class="two">${l.n?kFld('同時發射',kSel('tx','同時發射幾'+(s.bt?'個頻道':'臺'),Array.from({length:l.n},(_,i)=>[String(i+1),i+1===l.n?`全部 ${l.n} ${u}`:`${i+1} ${u}`]),String(l.tx)))+kFld('發射時間佔',kSel('duty','發射時間佔幾 %',val([10,25,50,75,100],l.duty).map(v=>[String(v),v+' %']),String(l.duty))):''}${kFld('停電要撐',kSel('hrs','停電要撐幾小時',val([1,2,4,8,12,24],l.hrs).map(v=>[String(v),v+' 小時']),String(l.hrs)))}</div>
      <div id="siteups">${upsOut(x)}</div>
      <p class="note" style="margin:0">GTR 8000 用原廠資料：${s.bt?'每個頻道':''}發射最多 ${SITE.TXW} W、待機 ${SITE.IDLE} W。${s.bt?'放電愈快，電池放得出來的電愈少，實際撐多久看原廠的放電表。':'實際撐多久看不斷電原廠的放電表。'}電源迴路、開關與線徑須由合格電匠／電機技師依用戶用電設備裝置規則確認。</p></div>
    <details class="panel" style="margin-top:10px" data-sec="rkset:${x.id}"${isOpen('rkset:'+x.id,false)?' open':''}><summary>機櫃名稱、大小，或重新排</summary><div class="form" style="border-top:1px solid var(--line)">
      ${s.rk.map((r,i)=>kIn('kn'+i,`機櫃 ${i+1} 名稱`,r.n)+kIn('ku'+i,'放設備的高度',r.u,'U')+kIn('kh'+i,'外觀高度',r.h,'mm')+kIn('kp'+i,'外觀深度',r.d,'mm')).join('')}
      <button class="b full" data-act="rackRedo">清掉，重新照標準配置排</button></div></details>
    ${siteEnd('tower','🗼 下一步：鐵塔和天線')}`}
/* ---------- 鐵塔 ---------- */
/* 還要在塔上裝哪些；會勘頁選過「對外線路走哪裡」就照那個 */
const TWW={odr:'4G／5G 戶外路由器',mw:'微波天線','mw,odr':'兩種都有','':'都沒有（走有線）'},wanOf=x=>{const w=x.site.q.wan;return w==='微波'?'mw':w==='有線專線'?'':'odr'};
const anOpt=(a,i)=>`${i+1} ${a.n}　${SITE.m1(a.h)} m`,twSel=v=>Object.entries(SITE.TW).map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${n}</option>`).join('');
function towerNewHTML(x){const t=x.site.tw,I=(id,lab,v,ph)=>`<label class="fld"><span>${lab}</span><div class="suf"><input id="${id}" inputmode="decimal" value="${v??''}" placeholder="${ph}" autocomplete="off"><i>m</i></div></label>`;
  return `<div class="panel pad stack"><b>先填鐵塔</b><p class="note" style="margin:0">填了塔高就會畫出來，天線先照建議放好，再一支一支調。兩支射頻天線會並排在塔頂。</p>
      <div class="two">${I('twH','塔高',t.h,'例：30')}<label class="fld"><span>種類</span><select id="twK">${twSel(t.k)}</select></label>${I('twR','塔腳到機櫃',t.run,SITE.RUN)}${I('twB','塔腳離地（架在屋頂才填）',t.base,'0')}</div>
      <label class="fld"><span>對外連線的設備</span><select id="twW">${kOpt(Object.entries(TWW),wanOf(x))}</select></label>
      <button class="b primary" data-act="towerNew">🗼 畫出鐵塔和建議的天線</button>${siteBack(x,'tower')}</div>`}
const towerOut=x=>siteWarn(SITE.warns(x.site).map(w=>w.s));
const towerBom=x=>{const L=SITE.bom(x.site);return L.length?`<div class="tbl"><table style="min-width:0"><tbody>${L.map(b=>`<tr><td>${esc(b.name)}${b.spec?`<br><small style="color:var(--muted)">${esc(b.spec)}</small>`:''}</td><td class="n"><b>${b.n}</b> ${esc(b.unit)}</td><td><small style="color:var(--muted)">${esc(b.note)}</small></td></tr>`).join('')}</tbody></table></div>
    <p class="note" style="margin:6px 0 0">線長＝天線高度＋塔腳到機櫃，多抓一成。饋線 30 m 內用 400，超過用 1/2。</p>`:'<p class="note" style="margin:0">加了天線就會算出線長。</p>'};
function towerEdit(x,a){const c=SITE.AN[a.k],km=siteKm(x)(a),y=siteOf(a.fid),own=!y&&(a.far||view.fo===a.id),O=stOf('site').filter(q=>q!==x),
    side=a.k==='omni'&&x.site.an.filter(q=>q.k==='omni'&&q.h>=x.site.tw.h).length>1,note=side?'兩支射頻天線並排，左右至少隔 1 m。哪一支發射、哪一支只收，照廠商的接線圖。':a.k==='odr'?'用一條戶外網路線，資料和電一起走（PoE），最長 100 m。':km?`照兩邊的座標：${SITE.dirText(km.dir)}，${SITE.m1(km.km)} km${a.dir===km.dir?'':'　<button class="chip" data-act="aimIt">照座標對準</button>'}`:y?'兩邊都填了座標，就會自動算出方向和距離。':'';
  return `<div class="panel form" data-own="${a.id}" style="margin-top:10px">${kIn('an','名稱',a.n)}${kIn('ah','離塔腳',SITE.m1(a.h),'m')}
      ${c.dir?kIn('ad','朝哪個方向（真北 0）',a.dir,'度','未定'):''}${kIn('al',a.k==='mw'?'直徑':'長度',SITE.m1(a.len),'m')}
      ${c.dir?`<label class="fld full"><span>對方站臺</span>${kSel('af','對方站臺',[['','（未定）'],...O.map(q=>[q.id,stFull(q)]),['__own','✏️ 自己打…']],y?a.fid:own?'__own':'')}</label>${own?kIn('at','對方站臺名稱',a.far,'','例：乙水站','fld full'):''}`:''}
      ${kIn('am','型號',x.site.md[SITE.mdKey(a,1)],'','','fld full')}
      ${note?`<p class="note full" style="margin:0">${note}</p>`:''}</div>`}
function towerHTML(x){const t=x.site.tw,a=anSel(x);if(!t.h)return towerNewHTML(x);
  return `${siteCan(x)}<div id="siteout">${towerOut(x)}</div>${a?towerEdit(x,a):''}
    <h2>線材與材料（估算）</h2>
    <div class="panel pad" id="sitebom">${towerBom(x)}</div>
    <details class="panel" style="margin-top:10px" data-sec="twset:${x.id}"${isOpen('twset:'+x.id,false)?' open':''}><summary>鐵塔高度、種類、天線間隔</summary><div class="form" style="border-top:1px solid var(--line)">
      ${kIn('th','塔高',t.h,'m')}${kFld('種類',kSel('tk','鐵塔種類',Object.entries(SITE.TW),t.k))}${kIn('tr','塔腳到機櫃',t.run,'m',SITE.RUN)}${kIn('tb','塔腳離地（屋頂）',t.base,'m','0')}${kIn('ts','天線上下至少隔',t.sep,'m',SITE.SEP)}
      <button class="b full" data-act="towerRedo">天線照建議重放</button></div></details>
    ${siteEnd('plan','📐 下一步：機房平面圖')}`}
/* ---------- 設備清單 ---------- */
function listHTML(x){const L=SITE.list(x);
  if(!L.length)return `<div class="panel pad stack"><b>設備清單會自動列出來</b><p class="note" style="margin:0">先把機櫃和鐵塔排好，數量、位置就會帶到這裡，只要填型號。</p><button class="b primary" data-act="stTab" data-v="rack">🗄 先排機櫃</button></div>`;
  return `<div class="panel kls">${L.map((r,i)=>`<div class="kli"><span>${i+1}</span><div><b>${esc(r.n)}</b><small><b>${r.q} ${r.u}</b>${r.sub?`（${r.sub}）`:''}${r.at?`・${esc(r.at)}`:''}</small></div>${r.key?`<input data-kd="m:${esc(r.key)}" value="${esc(r.m)}" placeholder="型號" aria-label="${esc(r.n)}的型號" autocomplete="off">`:''}</div>`).join('')}</div>
    <p class="note">數量和位置是從機櫃、鐵塔、電池組算出來的，要改請到那一頁改。型號填一次，同樣的設備都一樣；排下一座站臺時會自動帶過去。</p>
    <div class="stack" style="margin:0 0 30px"><button class="b primary" data-act="stReport">📄 匯出規劃報告（Word／PDF）</button><button class="b" data-act="listCopy">複製成文字（貼到群組）</button></div>`}
/* ---------- 底下的操作列 ---------- */
function siteDock(x,t){const s=x.site,bar=(k,a,b)=>`<div class="dock"><div class="kd"><div class="kd-s k2">${a}</div><div class="kd-n ${k}">${b}${kBtn('data-act="siteUndo"','↩','復原','復原',!siteHas(x,t))}</div></div></div>`;
  if(t==='rack'&&s.rk.length){const f=rkSel(x),G=s.rk.map((r,i)=>({g:`機櫃 ${i+1}　${r.n}`,o:SITE.sorted(r).map(q=>[q.id,rkOpt(q)])})).filter(q=>q.o.length);
    return bar('k5',kSel('dev','選設備',G.length?G:[['','還沒有設備']],f?f.o.id:'')+kSel('add','加設備',[['','＋ 加設備'],...Object.entries(SITE.CAT).map(([c,g])=>({g,o:SITE.LIB.filter(q=>q.c===c&&!q.old).map(q=>[q.k,`${q.l||q.n}（${q.u}U）`])}))],''),
      kBtn('data-nud="0,-1"','▲','上移','往上移',!f)+kBtn('data-nud="0,1"','▼','下移','往下移',!f)+kBtn('data-act="rackSwap"','⇄','換座','換到另一座機櫃',!f)+kBtn('data-act="siteDel"','✕','拿掉','拿掉這個設備',!f))}
  if(t==='tower'&&s.tw.h){const a=anSel(x),L=SITE.order(s),d=!a||!SITE.AN[a.k].dir;
    return bar('k6',kSel('dev','選天線',L.length?L.map((q,i)=>[q.id,anOpt(q,i)]):[['','還沒有天線']],a?a.id:'')+kSel('add','加天線',[['','＋ 加天線'],...SITE.ANT.map(q=>[q.k,q.n])],''),
      kBtn('data-nud="0,-1"','▲','上移','往上移',!a)+kBtn('data-nud="0,1"','▼','下移','往下移',!a)+kBtn('data-nud="-1,0"','↺','左轉','往左轉',d)+kBtn('data-nud="1,0"','↻','右轉','往右轉',d)+kBtn('data-act="siteDel"','✕','拿掉','拿掉這支天線',!a))}
  return ''}
const SITE_TIPS=`<ol class="note" style="padding-left:18px;margin:0;display:grid;gap:6px">
  <li><b>兩座機櫃分工</b>：天線系統機櫃放濾波、耦合設備和不斷電；無線電設備機櫃放 GTR 8000、站臺控制器、路由器。兩座並排，中間的跳線才短。</li>
  <li><b>訊號怎麼走</b>：發射是 GTR 8000 → 發射耦合器（幾個頻道合成一條）→ 雙工器 → 射頻天線；接收是射頻天線 → 預選濾波器 → 接收耦合器 → GTR 8000。實際接哪一支天線，照廠商的接線圖。</li>
  <li><b>走道</b>：機櫃前面留 ${SITE.FRONT} m 以上，才開得了門、抽得出設備；後面留 ${SITE.REAR} m 以上才接得到線。機櫃要鎖在地板上。</li>
  <li><b>停電怎麼辦</b>：先問清楚電池組接在哪裡。GTR 8000 的電源可以直接收 48 V 直流；2 kVA 的不斷電主機只夠供網路和控制設備，帶不動六個頻道一起發射。</li>
  <li><b>發射時間</b>：有控制頻道的站臺，那一個頻道是一直在發射的，「發射時間佔」可以抓高一點。</li>
  <li><b>射頻天線</b>：放塔頂，四周沒有塔擋著，每個方向都收得到。兩支並排時左右至少隔 1 m，愈遠愈好。</li>
  <li><b>4G／5G 戶外路由器</b>：用一條戶外網路線接到機櫃的 PoE 電源，資料和電一起走，最長 100 m，所以不用裝太高；對準電信基地臺，兩端裝網路避雷器。</li>
  <li><b>微波天線</b>：要直接看得到對方站臺，中間不能有樹、房子。兩邊的座標都填了，就會自動算方向和距離。</li>
  <li><b>天線間隔</b>：上下隔開比左右隔開有效，不同種類的先抓上下 ${SITE.SEP} m。發射和接收實際要隔多遠，照頻率、功率和濾波器算。</li>
  <li><b>接地系統</b>：每條饋線在靠近天線、塔腳、進機房前都要接地，進機房的地方裝避雷器；鐵塔、機櫃、電池架、避雷針接到同一個接地系統。</li>
  <li><b>鐵塔</b>：離地 60 m 以上要裝航空障礙燈和標誌，機場附近較矮的也可能要。新設鐵塔要不要申請執照，先問當地的建管單位。</li></ol>
  <p class="note" style="margin:8px 0 0">※ 以上是一般的設計建議，請照設備原廠手冊施工。鐵塔、樓板的承重由結構技師確認；電源迴路須由合格電匠／電機技師依用戶用電設備裝置規則確認。</p>`;
addUI('site',{sv:'會勘',rep:'規劃報告',room:'機房',dev:['gr1','gr2','gbat','gin','rgnd','panel','ac2'],need:x=>stUI.site.dev.filter(k=>k!=='gbat'||SITE.dims(x.site).bt),
  sub:x=>{const A=x.site.rk.flatMap(r=>r.L),n=A.filter(o=>o.k==='gtr').length,c=A.reduce((a,o)=>a+(o.k==='g6'?o.ch:0),0);return [c?`GTR 8000 ${c} 頻道`:n?`GTR 8000 ${n} 臺`:x.model,x.site.tw.h?`鐵塔 ${SITE.m1(x.site.tw.h)} m`:''].filter(Boolean).join('・')},
  brief:(x,sp)=>[x.site.rk.length&&'機櫃圖',x.site.tw.h&&'鐵塔圖',planReady(svPlanOf(sp))&&'機房圖'].filter(Boolean).map(s=>'・'+s).join(''),
  tabs:[['info','資料'],['sv','會勘'],['rack','機櫃'],['tower','鐵塔'],['plan','機房'],['list','清單']],next:'🗄 下一步：排機櫃',ph:'例：上山的路、鑰匙、發電機油量',
  head:x=>[x.site.name||RADIO.unitLabel(x.unit)||'還沒填站名，點這裡填',geoLine(x)],
  copy:['機櫃、鐵塔、機房平面圖、設備型號、會勘紀錄都會複製；站名、座標、天線方向、對方站臺留空，要重新填。','站名、座標與天線方向'],
  page:(x,t,sp)=>t==='info'?siteInfoHTML(x):t==='rack'?rackHTML(x):t==='tower'?towerHTML(x):t==='list'?listHTML(x):t==='plan'?stPlanHTML(x,sp):stSurveyHTML(x,sp),dock:siteDock,
  /* 機櫃、鐵塔頁已經排好的，直接寫在那一列，不用再打一次 */
  note(x,q){const s=SITE.brief(x,q.k,siteFar(x));return s?`<p class="note" style="margin:0">${esc(s)}</p>`:''},
  nud:{step(dx,dy){const x=curSt(),t=stTabOf(x),s=x.site,b=siteSnap(x,t);let ok=false,m='';
      if(t==='rack'){const f=rkSel(x);if(!f)return false;ok=SITE.step(s,f.o.id,-dy);m=dy<0?'已經在最上面了':'已經在最下面了'}
      else{const a=anSel(x);if(!a)return false;ok=SITE.turn(s,a.id,-dy*.5,dx*5);m=dx?'這種天線不分方向':dy<0?'已經在塔頂了':'已經到塔腳了'}
      if(!ok){toast(m);return false}siteNud=siteNud||b;rTouch(x);return true},
    live(){siteDraw(curSt())},end(){const x=curSt();if(siteNud)sitePush(x,stTabOf(x),siteNud);siteNud='';kRedraw(x)}},
  /* 剛建好長方形機房：先照建議擺好。回傳 'nobt'＝電池組沒地方放（已經說了） */
  fill(p,x){const r=SITE.room(p,uid,SITE.dims(x.site));if(!r){toast('最大的那一間放不下兩座機櫃（至少要 1.2 × 1.1 m），要自己用「放設備」放');return false}
    /* 已經有的設備不重複放（例如只刪掉機櫃再按一次）；線是照建議的位置畫的，有舊設備就對不起來，所以不畫 */
    const O=p.objs=p.objs||[],N=r.objs.filter(o=>!O.some(q=>q.k===o.k)),all=N.length===r.objs.length,no=r.nobt||N.some(o=>o.k==='gbat'&&!all&&SITE.hits(p,o));O.push(...N.filter(o=>o.k!=='gbat'||!no));
    if(all)(p.routes=p.routes||[]).push(...r.routes);if(r.lab&&all)Object.assign(p.labels.find(l=>l.id===r.lab.id),r.lab);
    if(no){toast('電池組找不到靠牆又不擋走道的位置，請打開平面圖用「放設備」自己放');return 'nobt'}return true},
  plan(x,fi){const p=fi.p,D=SITE.dims(x.site),C=SITE.clear(p),btn=(a,t)=>`<button class="b primary" data-act="${a}" style="margin-bottom:10px">✨ ${t}</button>`;if(!C.length)return btn('siteFill',`照建議擺兩座機櫃${D.bt?'和電池組':''}`);
    return `<p class="note">${SITE.gapText(C)}（離牆）</p>${siteWarn(SITE.tight(C)).replace('margin:10px 0 0','margin:0 0 10px')}${SITE.fit(p,D,true)?btn('siteSize','機櫃大小改成和「機櫃」頁一樣'):''}${D.bt&&!p.objs.some(o=>o.k==='gbat')?btn('siteFill','把電池組也擺進去'):''}`},
  report(x,sp){const f=svPlanOf(sp),p=planReady(f)?f.p:null,s=x.site,figs={};if(s.rk.length)figs.rack=repFig(bRack(s,{full:1}));if(s.tw.h)figs.tower=repFig(bTower(x));if(p)figs.plan=repFig(bFloor({p},{big:true}));
    return {miss:SITE.missing(x,!!p),less:'，還沒畫的圖不會印',figs,blocks:ph=>SITE.report(x,{plan:p,size:p?`${fmtLen(p.FW)} × ${fmtLen(p.FD)} ${unit}`:'',photos:ph,far:siteFar(x),km:siteKm(x)})}},
  tips:()=>SITE_TIPS});
const siteTitle=x=>[RADIO.nameOf(x),stTabOf(x)==='rack'?'機櫃配置圖':'鐵塔天線配置圖'].join('　'),siteOut=x=>stTabOf(x)==='rack'?bRack(x.site,{title:siteTitle(x),full:1}):bTower(x,{title:siteTitle(x)});
Object.assign(ACT,{
  siteTap(b,e){const x=curSt(),t=stTabOf(x),id=kHit(e),k=t==='rack'?'ks':'ka';if(id&&id!==view[k]&&siteDock(x,t)){view[k]=id;kRedraw(x)}},
  siteUndo(){const x=curSt(),t=stTabOf(x),L=siteUn[x.id+t];if(!L||!L.length)return;const v=JSON.parse(L.pop());SPART[t].forEach((k,i)=>{x.site[k]=v[i]});rTouch(x);kRedraw(x)},
  /* 從舊排法換過來的，「同時發射幾臺」要重算，不然會停在 2 */
  rackNew(){const x=curSt();let y=null;siteDo(x,'rack',()=>{Object.assign(x.site,SITE.starter(view.rn||SITE.CH,uid));x.site.tx=null;y=SITE.inherit(x.site,stOf('site').filter(q=>q!==x).sort((a,b)=>(b.updated||'').localeCompare(a.updated||'')))});
    view.ks='';kRedraw(x);scrollTo(0,0);toast(y?`排好了，型號從「${stFull(y)}」帶過來`:'排好了，點圖上的設備就可以移動、填型號')},
  rackRedo(){const x=curSt();siteDo(x,'rack',()=>{x.site.rk=[];x.site.bt=null});kRedraw(x);scrollTo(0,0)},
  listCopy(){return copyText(`${RADIO.nameOf(curSt())}　設備清單\n${SITE.listText(curSt())}`)},
  rackSwap(){const x=curSt(),f=rkSel(x);if(!f)return;let m='';siteDo(x,'rack',()=>{m=SITE.other(x.site,f.o.id)});if(m)return toast(m);view.ks=f.o.id;kRedraw(x);siteShow(f.o.id)},
  siteDel(){const x=curSt(),t=stTabOf(x),s=x.site;let n='';if(t==='rack'){const f=rkSel(x);if(!f)return;const L=SITE.sorted(f.rk),i=L.indexOf(f.o);n=f.o.n;siteDo(x,t,()=>{f.rk.L=f.rk.L.filter(q=>q!==f.o)});view.ks=(L[i+1]||L[i-1]||{}).id}
    else{const a=anSel(x);if(!a)return;n=a.n;siteDo(x,t,()=>{s.an=s.an.filter(q=>q!==a)})}kRedraw(x);toast(`已拿掉「${n}」，按「復原」可以放回來`)},
  towerNew(){const x=curSt(),v={};for(const [k,id] of [['h','twH'],['run','twR'],['base','twB']]){const r=RADIO.parse('site.tw.'+k,$('#'+id).value);if(r.err)return toast({h:'塔高',run:'塔腳到機櫃',base:'塔腳離地'}[k]+r.err);v[k]=r.v}
    if(!v.h)return toast('請先填塔高');v.k=$('#twK').value;const w=$('#twW').value.split(',');siteDo(x,'tower',()=>{Object.assign(x.site.tw,v);if(!x.site.an.length)x.site.an=SITE.antennas(x.site,uid,w)});view.ka='';kRedraw(x);scrollTo(0,0);toast('畫好了，點天線就可以調高度和方向')},
  towerRedo(){const x=curSt(),has=k=>x.site.an.some(a=>a.k===k),w=[has('mw')&&'mw',(has('odr')||has('lte')||!has('mw'))&&'odr'];siteDo(x,'tower',()=>{x.site.an=SITE.antennas(x.site,uid,w)});view.ka='';kRedraw(x);scrollTo(0,0);toast('已照建議重放，按「復原」可以回到剛才')},
  aimIt(){const x=curSt(),a=anSel(x),k=a&&siteKm(x)(a);if(k){siteDo(x,'tower',()=>{a.dir=k.dir});kRedraw(x)}},
  siteFill(){const x=curSt(),fi=svPlanOf(svProjOf(x));if(!fi)return;const r=stUI.site.fill(fi.p,x);if(!r)return;save();kRedraw(x);if(r===true)toast('已照建議擺好，打開平面圖可以再移')},
  siteSize(){const x=curSt(),fi=svPlanOf(svProjOf(x));if(!fi||!SITE.fit(fi.p,SITE.dims(x.site)))return;save();kRedraw(x);toast('改好了，機櫃正面的位置沒有動')},
  sitePNG(){const x=curSt();return kPNG(kFile(x,stTabOf(x)==='rack'?'機櫃圖':'鐵塔圖'),siteOut(x))},
  siteDXF(){const x=curSt();return kDXF(kFile(x,stTabOf(x)==='rack'?'機櫃圖':'鐵塔圖'),siteOut(x))}});
/* 欄位的範圍；空白代表照預設（或還不知道） */
const SNUM={rw:[0,20000,'耗電'],rg:[0,2000,'重量'],rv:[100,200000,'容量'],ba:[1,3000,'容量'],kh0:[300,4000,'外觀高度'],kh1:[300,4000,'外觀高度'],kp0:[200,2000,'外觀深度'],kp1:[200,2000,'外觀深度'],ku0:[SITE.UMIN,SITE.UMAX,'機櫃高度'],ku1:[SITE.UMIN,SITE.UMAX,'機櫃高度'],ah:[0,300,'高度'],al:[.1,30,'長度'],ad:[0,360,'方向'],th:[1,300,'塔高'],tb:[0,500,'塔腳離地'],tr:[0,300,'塔腳到機櫃'],ts:[.5,30,'間隔']};
FLD.push((e,el)=>{const k=el.dataset.kd,x=k&&curSt();if(!x||x.kind!=='site')return false;if(e.type!=='change')return true;const s=x.site;
  /* 欄位認自己那一臺（data-own），不認「現在選到的」：不然游標還在欄位裡就換選別臺時，剛打的字會寫到別臺去 */
  const own=(el.closest('[data-own]')||{dataset:{}}).dataset.own,f=own?SITE.find(s,own):null,o=f&&f.o,a=own&&!f?s.an.find(q=>q.id===own):null,t=f?'rack':a?'tower':stTabOf(x);if(own&&!f&&!a)return true;
  /* 選單：選了就換整頁的內容 */
  if(el.tagName==='SELECT'){const v=el.value;
    if(k==='n'){view.rn=+v;kRedraw(x)}
    else if(k==='dev'){view[t==='rack'?'ks':'ka']=v;kRedraw(x);siteShow(v)}
    else if(k==='add'){el.value='';if(!v)return true;let o=null;if(t==='rack'){const f=rkSel(x);siteDo(x,t,()=>{o=SITE.add(s,v,uid(),f?f.r:0)});if(!o){toast(`兩座機櫃都沒有連續 ${SITE.BY[v].u}U 的空位`);return true}view.ks=o.id}else{siteDo(x,t,()=>{o=SITE.put(s,v,uid())});view.ka=o.id}
      kRedraw(x);siteShow(o.id);if(t==='rack')toast(`已放到機櫃 ${SITE.find(s,o.id).r+1} 的 ${SITE.uText(o)}`)}
    else if(k==='ru'){let m='';siteDo(x,t,()=>{m=SITE.resize(s,o.id,+v)});if(m)toast(m);kRedraw(x)}
    else if(k==='rc'){siteDo(x,t,()=>{o.ch=+v});kRedraw(x)}
    else if(k==='bn'){siteDo(x,t,()=>{s.bt.n=+v});kRedraw(x)}
    else if(k==='bk'){s.bk=v;rTouch(x);siteLive(x)}
    else if(k==='tk'){siteDo(x,t,()=>{s.tw.k=v});kRedraw(x)}
    else if(k==='af'){view.fo=v==='__own'?a.id:'';siteDo(x,t,()=>{a.fid=v==='__own'?'':v;if(v!=='__own')a.far='';const km=siteKm(x)(a);if(km)a.dir=km.dir});kRedraw(x);const q=siteKm(x)(a);if(q)toast(`照兩邊的座標對準：${SITE.dirText(q.dir)}，${SITE.m1(q.km)} km`);if(v==='__own'){const i=app.querySelector('[data-kd="at"]');if(i)i.focus()}}
    else if(k==='tx'||k==='duty'||k==='hrs'){s[k]=k==='tx'&&+v===SITE.load(s).n?null:+v;rTouch(x);siteLive(x)}
    return true}
  /* 型號：同一種設備記一次；不算在「復原」裡，才不會按復原把剛打的型號弄不見 */
  let v=el.value,m='';
  if(SNUM[k]){const [lo,hi,n]=SNUM[k];v=RADIO.num(v);if(v!=null&&!(v>=lo&&v<=hi))m=`${n}請填 ${lo}～${hi}`;else if(v==null&&['ku0','ku1','ah','al','th','ba'].includes(k))m=`${n}不能空白`}
  else v=v.replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
  const mk=k.startsWith('m:')?k.slice(2):k==='rm'?SITE.mdKey(o):k==='am'?SITE.mdKey(a,1):k==='bm'?'bt':'';let same=0;
  if(mk){v=v.slice(0,40);if(mk==='model')x.model=v||SITE.MODEL;else if(v)s.md[mk]=v;else delete s.md[mk];rTouch(x);el.value=mk==='model'?x.model:v;return true}
  if(!m)siteDo(x,t,()=>{
    if(k==='rn'){const b=SITE.mdKey(o);o.n=v.slice(0,30)||SITE.BY[o.k].n;SITE.mdMove(s,b,SITE.mdKey(o))}else if(k==='rw'){o.w=o.k==='gtr'||o.k==='g6'?v||null:v;same=SITE.fillSame(s,o,'w')}else if(k==='rg'){o.kg=v;same=SITE.fillSame(s,o,'kg')}else if(k==='rv')o.va=v;else if(k==='ba')s.bt.ah=v;
    else if(k==='kn0'||k==='kn1')s.rk[+k[2]].n=v.slice(0,20)||s.rk[+k[2]].n;else if(/^k[hp]\d$/.test(k)){const r=s.rk[+k[2]],z=k[1]==='h'?'h':'d';if(v)r[z]=Math.round(v);else delete r[z]}else if(k==='ku0'||k==='ku1')m=SITE.tall(s,+k[2],Math.round(v));
    else if(k==='an'){const b=SITE.mdKey(a,1);a.n=v.slice(0,30)||SITE.AN[a.k].n;SITE.mdMove(s,b,SITE.mdKey(a,1))}else if(k==='ah'){if(v>s.tw.h)m=`天線不能比塔高（${SITE.m1(s.tw.h)} m）`;else a.h=Math.round(v*10)/10}else if(k==='al')a.len=Math.round(v*10)/10;else if(k==='ad')a.dir=v==null?null:Math.round(v)%360;else if(k==='at'){a.far=v.slice(0,40);view.fo=a.id}
    else if(k==='th')SITE.retower(s,v);else if(k==='tb')s.tw.base=v;else if(k==='tr')s.tw.run=v;else if(k==='ts')s.tw.sep=v});
  if(m)toast(m);else if(same)toast(`同樣的設備一起填了（共 ${same+1} 臺）`);
  /* 欄位顯示存進去的值：填錯的回到原本的 */
  const now={rn:o&&o.n,rw:o&&o.w,rg:o&&o.kg,rv:o&&o.va,ba:s.bt&&s.bt.ah,...Object.fromEntries(s.rk.flatMap((r,i)=>[['kh'+i,r.h],['kp'+i,r.d]])),kn0:s.rk[0]&&s.rk[0].n,kn1:s.rk[1]&&s.rk[1].n,ku0:s.rk[0]&&s.rk[0].u,ku1:s.rk[1]&&s.rk[1].u,an:a&&a.n,ah:a&&a.h,al:a&&a.len,ad:a&&a.dir,at:a&&a.far,th:s.tw.h,tb:s.tw.base,tr:s.tw.run,ts:s.tw.sep}[k];
  el.value=now??'';siteLive(x);kDock(siteDock(x,t));return true});
