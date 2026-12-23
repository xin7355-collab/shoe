/* 站臺：兩座機櫃、不斷電粗估、鐵塔天線、機房平面圖、規劃報告。由 tools/build-radio.js 接進無線電大師，丈量大師沒有這一段。
 * 平常不出現，連點標題 5 下才打開（hide:'siteOn'）；備份、匯入一律照樣帶著站臺的資料 */
/*@@PURE-START*/
/* ================= 站臺規劃（純邏輯） =================
 * 機櫃：rk[0]＝無線電、rk[1]＝電源與傳輸；由下往上數 U，at＝設備最下面那一格（從 1 開始）。
 * 鐵塔：h＝離塔腳的高度（m）；dir＝朝哪個方向（度，真北 0、正東 90），null＝還沒定。
 * 只有 GTR 8000 和 3 kVA 不斷電主機的大小、重量、耗電查過原廠資料；其他設備是一般大小（ok 沒有標），畫面上都可以改。 */
const SITE=(()=>{
  const U=44.45,RW=600,IN=482.6,UMIN=9,UMAX=52,MODEL='GTR 8000',NM=['無線電','電源與傳輸'];
  const CAT={rf:'無線電',flt:'避雷與濾波',net:'網路與傳輸',pwr:'電源',etc:'其他'};
  /* n 名稱、c 分類、u 佔幾 U、kg；np＝不算耗電（不用電，或它本身就是電源）；z＝加進來時先放哪裡：hi 上面（線從上面進來）、mid 腰到胸口（常看常修）、lo 下面（重） */
  const LIB=[{k:'gtr',n:'GTR 8000 基地臺',c:'rf',u:3,kg:22,ok:1,z:'mid'},{k:'ctl',n:'站臺控制器',c:'rf',u:1,z:'mid'},
    {k:'arr',n:'饋線避雷器面板',c:'flt',u:2,np:1,z:'hi'},{k:'comb',n:'雙工器／合路器',c:'flt',u:6,np:1,z:'hi'},{k:'rmc',n:'接收分路器',c:'flt',u:2,z:'hi'},
    {k:'odf',n:'光纖終端箱',c:'net',u:1,np:1,z:'hi'},{k:'pp',n:'網路配線架',c:'net',u:1,np:1,z:'hi'},{k:'sw',n:'網路交換器',c:'net',u:1,z:'hi'},{k:'rt',n:'路由器',c:'net',u:1,z:'hi'},{k:'mwi',n:'微波室內機',c:'net',u:1,z:'hi'},{k:'lte',n:'LTE 路由器',c:'net',u:1,z:'hi'},
    {k:'ups',n:'不斷電主機',c:'pwr',u:2,kg:32,va:3000,np:1,ok:1,z:'lo'},{k:'bat',n:'不斷電電池箱',c:'pwr',u:3,np:1,z:'lo'},{k:'pdu',n:'電源分配器',c:'pwr',u:1,np:1,z:'lo'},{k:'rect',n:'整流器（48 V）',c:'pwr',u:2,np:1,z:'lo'},
    {k:'vent',n:'通風面板',c:'etc',u:1,np:1,lt:1,z:'mid'},{k:'blank',n:'盲蓋板',c:'etc',u:1,np:1,lt:1,z:'mid'},{k:'wire',n:'理線器',c:'etc',u:1,np:1,lt:1,z:'hi'},{k:'shelf',n:'層板',c:'etc',u:1,np:1,lt:1,z:'mid'},{k:'own',n:'其他設備',c:'etc',u:1,z:'mid'}];
  const BY=Object.fromEntries(LIB.map(c=>[c.k,c])),r1=v=>Math.round(v*10)/10,m1=v=>String(r1(v)),lim=(v,a,b)=>Math.min(b,Math.max(a,v));
  const item=(k,id)=>{const c=BY[k];return {id,k,n:c.n,u:c.u,at:1,w:null,kg:c.kg??null,va:c.va??null}};
  const nameOf=o=>o.va>0?`${o.n} ${m1(o.va/1000)} kVA`:o.n;
  /* 某一段 U 上面有沒有東西（skip＝不算自己） */
  const hit=(rk,at,u,skip)=>rk.L.find(o=>o.id!==skip&&o.at<at+u&&at<o.at+o.u);
  /* 放得下 u 格、離 want 最近的位置；沒有就回傳 0。ok＝另外要符合的條件 */
  function near(rk,u,want,skip,ok){let b=0,bd=Infinity;for(let a=1;a+u-1<=rk.u;a++){const d=Math.abs(a-want);if(d<bd&&!hit(rk,a,u,skip)&&(!ok||ok(a))){bd=d;b=a}}return b}
  /* 這個位置會緊貼著另一臺 GTR 8000（中間沒有 1U 通風） */
  const touch=(rk,at,u,skip)=>rk.L.some(o=>o.k==='gtr'&&o.id!==skip&&(o.at+o.u===at||at+u===o.at));
  const want=(rk,k)=>({hi:rk.u,mid:18,lo:1})[BY[k].z];
  const find=(s,id)=>{for(let r=0;r<s.rk.length;r++){const o=s.rk[r].L.find(q=>q.id===id);if(o)return {r,rk:s.rk[r],o}}return null};
  /* 第一次的建議：n＝幾臺 GTR 8000、u＝機櫃高度。
   * 機櫃 1：饋線從上面進來，先過避雷器、再到合路器；GTR 8000 放在腰到胸口的高度，每臺中間隔一片 1U 通風面板。
   * 機櫃 2：線多的傳輸設備在上面、重的不斷電和電池在最下面。no＝放不下的設備 */
  function starter(n,u,id){const s={rk:NM.map(m=>({n:m,u,L:[]})),tx:null,duty:null,hrs:null},no=[],R=s.rk[0];
    const put=(r,k,at,o)=>{const q={...item(k,id()),...o};q.at=near(s.rk[r],q.u,at);if(q.at)s.rk[r].L.push(q);else no.push(nameOf(q))};
    put(0,'arr',u);put(0,'comb',u);
    /* t＝這一臺的頂端。臺數多的時候從高一點開始排，才放得下 */
    for(let i=0,t=Math.min(Math.max(26,4*n-1),u-8);i<n;i++,t-=4){if(t<3){no.push(...Array(n-i).fill(BY.gtr.n));break}R.L.push({...item('gtr',id()),at:t-2});if(i)R.L.push({...item('vent',id()),at:t+1})}
    for(const k of ['odf','pp','sw','rt','mwi','lte'])put(1,k,u);
    const va=Math.max(BY.ups.va,load(s).size);put(1,'bat',1);put(1,'bat',1);put(1,'ups',1,va>BY.ups.va?{va,u:3,kg:null}:{});put(1,'pdu',1);return {rk:s.rk,no}}
  /* 往上（1）或往下（-1）移一格；旁邊有東西就和它對調，不用先把別的拿掉。回傳有沒有動到 */
  function step(s,id,d){const f=find(s,id);if(!f)return false;const {rk,o}=f,n=o.at+d;if(n<1||n+o.u-1>rk.u)return false;const q=hit(rk,n,o.u,id);
    if(!q)o.at=n;else if(d>0){q.at=o.at;o.at+=q.u}else{o.at=q.at;q.at+=o.u}return true}
  /* 換到另一座機櫃，盡量留在同樣高度。放不下就回傳原因 */
  function other(s,id){const f=find(s,id);if(!f)return '找不到這個設備';const t=1-f.r,at=near(s.rk[t],f.o.u,f.o.at);if(!at)return `機櫃 ${t+1} 沒有連續 ${f.o.u}U 的空位`;
    f.rk.L=f.rk.L.filter(q=>q!==f.o);f.o.at=at;s.rk[t].L.push(f.o);return ''}
  /* 加一個設備：先放它該在的那一座（無線電、濾波＝1，電源、傳輸＝2），滿了才放另一座；兩座都滿就回傳 null */
  function add(s,k,id,r0=0){const c=BY[k],r=c.c==='etc'?r0:c.c==='rf'||c.c==='flt'?0:1,q=item(k,id);
    for(const t of [r,1-r]){const R=s.rk[t],w=want(R,k);q.at=k==='gtr'&&near(R,q.u,w,'',a=>!touch(R,a,q.u))||near(R,q.u,w);if(q.at){R.L.push(q);return q}}return null}
  /* 改成佔 u 格：原地放不下就移到最近放得下的地方 */
  function resize(s,id,u){const f=find(s,id),at=f&&near(f.rk,u,f.o.at,id);if(!at)return `這座機櫃沒有連續 ${u}U 的空位`;f.o.u=u;f.o.at=at;return ''}
  const topU=rk=>rk.L.reduce((m,o)=>Math.max(m,o.at+o.u-1),0);
  function tall(s,r,u){const t=topU(s.rk[r]);if(t>u)return `U${t} 還有設備，先往下移，才能改成 ${u}U`;s.rk[r].u=u;return ''}
  /* used 用了幾格、kg 已知重量、nk 還沒填重量的設備 */
  function total(rk){const used=rk.L.reduce((a,o)=>a+o.u,0);return {used,free:rk.u-used,kg:Math.round(rk.L.reduce((a,o)=>a+(o.kg||0),0)),nk:rk.L.filter(o=>o.kg==null&&!BY[o.k].lt).map(nameOf)}}
  /* 要注意的：太重的放太高、GTR 8000 貼在一起 */
  function care(s){const hi=s.rk.flatMap((r,i)=>r.L.filter(o=>['ups','bat','rect'].includes(o.k)&&o.at>12).map(o=>`機櫃 ${i+1} 的「${nameOf(o)}」`)),g=s.rk.map((r,i)=>r.L.some(o=>o.k==='gtr'&&touch(r,o.at,o.u,o.id))?i+1:0).filter(Boolean);
    return [...(hi.length?[`${[...new Set(hi)].join('、')}很重，放太高機櫃容易倒，建議移到 U12 以下。`]:[]),...(g.length?[`機櫃 ${g.join('、')} 有兩臺 GTR 8000 緊貼在一起，建議中間留 1U 通風。`]:[])]}
  const sorted=rk=>rk.L.slice().sort((a,b)=>b.at-a.at),uText=o=>o.u>1?`U${o.at}～U${o.at+o.u-1}`:`U${o.at}`;
  /* ---------- 不斷電粗估 ---------- */
  /* GTR 8000（VHF 中功率、接市電）原廠數字：發射時最多 500 W、待機最多 110 W。其他頻段、高功率的不一樣，可以在設備上改 */
  const TXW=500,IDLE=110,PF=.9,MARGIN=1.25,DOD=.8,BATT=1200,DUTY=50,HRS=4,VA=[1000,1500,2000,3000,5000,6000,8000,10000,15000,20000];
  /* tx＝同時發射幾臺（沒填＝全部）、duty＝發射時間佔幾 %、hrs＝停電要撐幾小時。
   * 主機照「最大瓦數 ÷ 功率因數 0.9 × 1.25」挑大小；電池照「平均瓦數 × 小時 ÷ 轉換效率 0.9 ÷ 放電到八成」，換算成幾顆 12 V 100 Ah */
  function load(s){const A=s.rk.flatMap(r=>r.L),G=A.filter(o=>o.k==='gtr').map(o=>o.w>0?o.w:TXW).sort((a,b)=>b-a),tx=Math.min(s.tx??G.length,G.length),duty=s.duty??DUTY,hrs=s.hrs??HRS,miss=[];let mx=0,av=0;
    G.forEach((w,i)=>{const z=Math.min(IDLE,w);mx+=i<tx?w:z;av+=i<tx?(w*duty+z*(100-duty))/100:z});
    for(const o of A)if(o.k!=='gtr'&&!BY[o.k].np){if(o.w!=null){mx+=o.w;av+=o.w}else miss.push(o.n)}/* 填 0＝不用電，不算漏填 */
    const need=mx/PF*MARGIN,wh=av*hrs/PF/DOD;
    return {n:G.length,tx,duty,hrs,mx:Math.round(mx),av:Math.round(av),need:Math.ceil(need),size:VA.find(v=>v>=need-1e-6)||Math.ceil(need/5000)*5000,wh:Math.round(wh),bats:Math.ceil(wh/BATT-1e-9),miss,have:A.reduce((a,o)=>a+(o.k==='ups'?o.va||0:0),0)}}
  /* ---------- 鐵塔與天線 ---------- */
  const TW={self:'自立式鐵塔',guy:'拉線式鐵塔',mono:'單管塔',pole:'頂樓立桿'};
  /* up＝從裝的位置往上長（全向性天線、避雷針），其他的上下對稱；dir＝有方向；ln＝接到機櫃的線（co 同軸饋線）；len＝高度或直徑（m） */
  const ANT=[{k:'omni',n:'全向性天線',len:3,up:1,ln:'co'},{k:'lte',n:'LTE 天線',len:.6,dir:1,ln:'co'},{k:'mw',n:'微波天線',len:.6,dir:1,ln:'mw'},{k:'yagi',n:'指向性天線',len:1,dir:1,ln:'co'},
    {k:'gps',n:'GPS 天線',len:.2,up:1,ln:'gps'},{k:'rod',n:'避雷針',len:2,up:1},{k:'own',n:'其他天線',len:1,dir:1,ln:'co'}],AN=Object.fromEntries(ANT.map(c=>[c.k,c]));
  const RUN=10,SEP=3,HI=60;/* 塔腳到機櫃、天線上下間隔：沒填時的值；60 m 以上要航空障礙燈 */
  const tower=s=>({k:s.tw.k,h:s.tw.h,base:s.tw.base??0,run:s.tw.run??RUN,sep:s.tw.sep??SEP}),r5=v=>Math.round(v*2)/2;
  const ant=(k,id,h)=>({id,k,n:AN[k].n,h,dir:null,len:AN[k].len,far:'',fid:''});
  /* 天線佔的高度範圍（離塔腳，m） */
  const span=a=>AN[a.k].up?[a.h,a.h+a.len]:[a.h-a.len/2,a.h+a.len/2];
  /* 兩支天線上下隔多遠（頭尾之間，不是中心到中心）；重疊就是 0 */
  const gap=(a,b)=>{const [p,q]=span(a),[r,t]=span(b);return Math.max(0,p-t,r-q)};
  /* 建議：全向性天線在最頂端（四周沒有塔擋著）；微波要看得到對方，放高一點；LTE 頻率高、線愈長掉愈多，放低一點 */
  function antennas(s,id){const {h,sep}=tower(s),lo=Math.min(2,h),g=Math.min(Math.max(sep+1,h*.25),(h-lo)/2);return [ant('omni',id(),h),ant('mw',id(),r1(r5(h-g))),ant('lte',id(),r1(Math.max(lo,r5(h-2*g))))]}
  /* 圖和表格用同一組編號：由上往下 */
  const order=s=>s.an.map((a,i)=>[a,i]).sort((p,q)=>span(q[0])[1]-span(p[0])[1]||p[1]-q[1]).map(p=>p[0]);
  /* 改塔高：本來在塔頂的跟著到新的塔頂，比新塔高的往下移 */
  function retower(s,h){const old=s.tw.h;s.tw.h=h;for(const a of s.an)if(a.h===old||a.h>h)a.h=h}
  /* 移天線：dh（m，0.5 一格）、dd（度）。還沒定方向的，第一下先轉到正北。回傳有沒有動到 */
  function turn(s,id,dh,dd){const a=s.an.find(q=>q.id===id);if(!a)return false;
    if(dd){if(!AN[a.k].dir)return false;a.dir=a.dir==null?0:(a.dir+dd+360)%360;return true}
    const v=lim(r1(a.h+dh),0,s.tw.h);if(v===a.h)return false;a.h=v;return true}
  /* 加一支：全向性放塔頂（塔頂已經有一支就放它下面）、避雷針放塔頂而且比天線高、GPS 只要看得到天空所以放低處，其他找離別支夠遠、最靠近塔中間的高度 */
  function put(s,k,id){const {h,sep}=tower(s),a=ant(k,id,h),on=s.an.filter(q=>q.k==='omni'&&q.h>=h),c=v=>r1(lim(r5(v),0,h));
    if(k==='rod')a.len=r1(Math.max(a.len,...s.an.map(q=>span(q)[1]-h+1)));
    else if(k==='gps')a.h=c(3);
    else if(k==='omni'){if(on.length)a.h=c(h-sep-a.len)}
    else{let bd=Infinity;a.h=c(h/2);for(let v=Math.min(2,h);v<=h;v+=.5){const d=Math.abs(v-h/2);if(d<bd&&s.an.every(q=>q.k==='rod'||q.k==='gps'||gap(q,{...a,h:v})>=sep)){bd=d;a.h=r1(v)}}}
    s.an.push(a);return a}
  const DN=['北','東北','東','東南','南','西南','西','西北'],dirText=d=>d==null?'方向未定':`${DN[Math.round(d/45)%8]} ${d}°`;
  /* 兩個站的座標 → 真北方位角與直線距離（km）；任一站沒有座標就是 null */
  function aim(a,b){if(!a||!b||[a.lat,a.lng,b.lat,b.lng].some(v=>v==null))return null;const R=Math.PI/180,p=a.lat*R,q=b.lat*R,l=(b.lng-a.lng)*R;
    const y=Math.sin(l)*Math.cos(q),x=Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(l),h=Math.sin((q-p)/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(l/2)**2,km=12742*Math.asin(Math.min(1,Math.sqrt(h)));
    return km<.01?null:{dir:Math.round(Math.atan2(y,x)/R+360)%360,km:Math.round(km*10)/10}}
  /* 接到機櫃的線：離塔腳的高度＋塔腳到機櫃；m 已多抓一成。30 m 換線是使用者訂的規則 */
  function line(s,a){const c=AN[a.k],t=tower(s);if(!c.ln)return null;const raw=a.h+t.run,m=Math.ceil(raw*1.1-1e-9);
    return c.ln==='co'?{m,co:1,n:'同軸饋線',spec:raw>30?'1/2':'400'}:{m,n:c.ln==='gps'?'GPS 同軸線':'微波訊號線',spec:'照原廠手冊'}}
  /* 圖上要注意的：id＝哪一支天線 */
  function warns(s){const t=tower(s),o=[];if(!t.h)return o;const A=order(s),nm=a=>`「${A.indexOf(a)+1} ${a.n}」`,L=A.filter(a=>a.k!=='rod'&&a.k!=='gps'),top=Math.max(t.h,...A.map(a=>span(a)[1]));
    for(let j=1;j<L.length;j++){let g=Infinity,w=null;for(let i=0;i<j;i++){const v=gap(L[i],L[j]);if(v<g){g=v;w=L[i]}}if(g<t.sep-1e-9)o.push({id:L[j].id,s:`${nm(L[j])}和${nm(w)}上下只隔 ${m1(g)} m，建議 ${m1(t.sep)} m 以上。`})}
    for(const a of L)if(a.k==='omni'&&a.h<t.h)o.push({id:a.id,s:`${nm(a)}裝在塔身旁邊，塔會擋住另一側的訊號：可以的話放到塔頂，不行就把支架伸遠一點。`});
    for(const a of A)if(a.k==='rod'&&L.some(b=>span(b)[1]>=span(a)[1]))o.push({id:a.id,s:`${nm(a)}沒有比天線高，要加高，天線才在保護範圍內。`});
    if(t.base+top>=HI)o.push({id:'',s:`最高點離地約 ${m1(t.base+top)} m：60 m 以上要裝航空障礙燈和標誌。`});return o}
  /* 材料：同一種線加在一起。接地夾：靠近天線、塔腳、進機房前各一組，塔身超過 60 m 中間再加一組 */
  function bom(s){const by=new Map(),o=[],t=tower(s);let n=0;for(const a of order(s)){const l=line(s,a);if(!l)continue;const k=l.n+l.spec,q=by.get(k)||{name:l.n,spec:l.spec,n:0,unit:'m',c:0};q.n+=l.m;q.c++;by.set(k,q);if(l.co)n++}
    for(const q of by.values())o.push({name:q.name,spec:q.spec,n:q.n,unit:q.unit,note:`${q.c} 條，已多抓一成`});
    if(n){const g=t.h>HI?4:3;o.push({name:'同軸避雷器',spec:'',n:n*2,unit:'組',note:'每條饋線 2 組：天線端、進機房的地方'},{name:'N 型接頭',spec:'',n:n*2,unit:'個',note:'每條饋線 2 個'},{name:'饋線接地夾',spec:'',n:n*g,unit:'組',note:`每條 ${g} 組：靠近天線、${g>3?'塔身中間、':''}塔腳、進機房前`})}return o}
  /* ---------- 機房 ---------- */
  /* 平面圖的圖塊只有無線電大師有；不列在家具選單（old），用「放設備」工具放 */
  for(const [k,n,w,d,h,o] of [['gr1','機櫃 1（無線電）',600,1000,2000,{free:1}],['gr2','機櫃 2（電源與傳輸）',600,1000,2000,{free:1,watt:1500,ded:true}],['gin','饋線進線口',300,60,300,{top:1,z0:2.2}]]){const c={k,n,c:'無線電',w,d,h,s:k==='gin'?'gin':'grack',old:1,...o};ROOM.C.push(c);ROOM.byK[k]=c}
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
  /* 機房先照建議擺好（最大的那一間；不是長方形就用裡面最大的那一塊）：兩座機櫃並排、前面留最多；進線口和接地在機櫃後面的牆上，線最短；冷氣吹機櫃正面。
   * 配電箱在機櫃 2（電源）那一側，電源線槽不會跨過饋線線槽。深度不夠就轉 90 度排。u＝沿機櫃並排的方向、v＝由後往前，最後再換回平面圖的座標 */
  function room(p,id){const G=FLOOR.rooms(p).regs.filter(r=>!FLOOR.isVoidReg(r)).sort((a,b)=>b.area-a.area)[0];if(!G)return null;
    const sz=b=>(b[2]-b[0])*(b[3]-b[1]),e=(+p.ext||0)/2,q=G.area>=sz(G.bb)*.98?G.bb:G.rects.slice().sort((a,b)=>sz(b)-sz(a))[0],x0=q[0]+e,y0=q[1]+e,w=q[2]-q[0]-2*e,h=q[3]-q[1]-2*e,D=1000,W=1200,rt=h<2500&&w>h,lu=rt?h:w,lv=rt?w:h,rear=lim(lv-D-FRONT*1000,50,900),mid=lu>=W+1400,u0=mid?(lu-W)/2:Math.min(50,lu-W),c1=u0+300,c2=u0+900;
    const at=(u,v)=>rt?[x0+v,y0+u]:[x0+u,y0+v],R=r=>rt?({0:270,180:90,270:0,90:180})[r]:r,objs=[],routes=[],ob=(k,u,v,r)=>{const [x,y]=at(u,v);objs.push({id:id(),k,x:Math.round(x),y:Math.round(y),r:R(r)})};
    if(lu<W||lv<D)return null;
    ob('gr1',c1,rear+D/2,0);ob('gr2',c2,rear+D/2,0);ob('gin',c1,ROOM.byK.gin.d/2,0);ob('rgnd',c2,ROOM.byK.rgnd.d/2,0);
    const pv=Math.max(lv*.7,Math.min(lv-300,rear+D+300));ob('panel',lu-ROOM.byK.panel.d/2,pv,90);ob('ac2',lim(u0+W/2,500,lu-500),lv-ROOM.byK.ac2.d/2,180);
    /* 線：饋線和電源各走各的線槽，接地線沿牆固定。太短的就不畫。電源線槽離牆比接地線遠，中間才放得下「接地系統」「接地線」的字 */
    const ln=(k,P,o)=>{const q=ROUTE.make(k,id(),P.map(a=>at(...a)),o);if(q&&ROUTE.len(q).tot>=.3)routes.push(q)},v1=rear*.75,v2=rear*.5,pw=[[lu-150,pv],[lu-150,v1],[c2+120,v1],[c2+120,rear+120]];
    ln('tray',[[c1-90,60],[c1-90,rear+350]],{spec:'100×100'});ln('tray',pw,{spec:'60×40'});ln('pwr',pw,{via:'tray'});ln('gnd',[[c1+90,rear+120],[c1+90,v2],[c2,v2],[c2,80]],{via:'none'});
    /* 房名本來在正中間，會壓到機櫃的字：移到機櫃前面的走道 */
    const l=G.labels.length===1?G.labels[0]:null,[lx,ly]=at(u0+W/2,rear+D+(lv-rear-D)*.45);return {objs,routes,lab:l&&{id:l.id,x:Math.round(lx),y:Math.round(ly)}}}
  /* ---------- 現場狀況清單 ---------- */
  /* k 也是照片分類的代號，改名會讓舊照片失去分類；obj、line＝平面圖上對應的圖塊與線 */
  const NEW=['新設','沿用原本的天線','更換新天線','這次不裝'];
  const STEPS=[['srack','機櫃（2 座）','機櫃',[['rack','怎麼做',['新設兩座機櫃','沿用原本的兩座','沿用一座、新設一座','更換成新機櫃']]],{obj:'gr1'}],
    ['sups','不斷電系統','不斷電',[['ups','怎麼做',['新設不斷電系統','沿用原本的，更換電池','沿用原本的','更換成更大的容量']]]],
    ['spwr','市電與發電機','電源',[['pwr','市電從哪裡來',['由配電箱拉獨立迴路','沿用原本的專用迴路','用電不夠，要申請增加']],['gen','有沒有發電機',['有，會自動切換','有，要人去啟動','沒有發電機']]],{obj:'panel',line:'pwr'}],
    ['sroom','機房環境','機房',[['room','冷氣與通風',['已有冷氣，正常','已有冷氣，要維修','沒有冷氣，要新設','只有通風扇']]],{obj:'ac2'}],
    ['stow','鐵塔','鐵塔',[['tow','怎麼做',['沿用原本的鐵塔','沿用，要先除鏽或補強','新設鐵塔','架在頂樓立桿上']]]],
    ['somni','全向性天線','全向',[['omni','怎麼做',NEW]]],['slte','LTE 天線','LTE',[['lte','怎麼做',NEW]]],['smw','微波天線','微波',[['mw','怎麼做',NEW]]],
    ['sfeed','饋線與進線口','饋線',[['feed','從哪裡進機房',['牆上原本的進線口','牆上新開進線口','從屋頂進來']]],{obj:'gin'}],
    ['sgnd','接地與避雷','接地',[['gnd','接地',['沿用原本的接地','更換鏽蝕的銅排','更換接地箱','新設接地系統']],['rod','避雷針',['有，正常','有，要檢修','沒有，要新設']]],{obj:'rgnd',line:'gnd'}]]
    .map(([k,n,s,f,o])=>({k,n,s,...o,f:f.map(([p,l,c])=>({p:'site.q.'+p,l,o:c}))}));
  /* 設計頁做好的內容，寫成一句放在清單那一列、也印在報告裡，不用再打一次。far(天線)＝對方站臺的名稱 */
  function brief(x,k,far=a=>a.far){const s=x.site,t=tower(s),T={somni:'omni',slte:'lte',smw:'mw'}[k];
    if(k==='srack')return s.rk.map((r,i)=>{const q=total(r);return `機櫃 ${i+1}（${r.n}）${r.u}U，用 ${q.used}U、空 ${q.free}U`}).join('；');
    if(k==='sups'&&s.rk.length){const l=load(s);return `${l.have?`主機 ${m1(l.have/1000)} kVA，`:''}停電撐 ${m1(l.hrs)} 小時約要 12 V 100 Ah 電池 ${l.bats} 顆（粗估）`}
    if(k==='stow'&&t.h)return `${TW[t.k]}，高 ${m1(t.h)} m${t.base?`，塔腳離地 ${m1(t.base)} m`:''}`;
    if(T&&t.h)return s.an.filter(a=>a.k===T).map(a=>[`離塔腳 ${m1(a.h)} m`,AN[a.k].dir?dirText(a.dir):'',far(a)?`對 ${far(a)}`:''].filter(Boolean).join('，')).join('；');
    if(k==='sfeed'&&t.h&&s.an.length){const L=s.an.map(a=>line(s,a)).filter(Boolean);return L.length?`線 ${L.length} 條，最長約 ${Math.max(...L.map(l=>l.m))} m`:''}return ''}
  /* ---------- 規劃報告（Word 與 PDF 共用） ---------- */
  const missing=(x,plan)=>[x.site.name?'':'站名',RADIO.unitLabel(x.unit)?'':'單位',GEO.text(x.geo)?'':'座標',x.sv.date?'':'日期',...STEPS.filter(q=>!RADIO.stepDone(x,q)).map(q=>q.n),x.site.rk.length?'':'機櫃圖',x.site.tw.h?'':'鐵塔圖',plan?'':'機房平面圖'].filter(Boolean);
  const PROOF='以上是初步估算；電源迴路、開關與線徑須由合格電匠／電機技師依用戶用電設備裝置規則確認。';
  /* o：{plan 機房平面圖, size 外框尺寸文字, photos, far(天線)＝對方站臺, km(天線)＝對方距離} */
  function report(x,o={}){const {t,NA,pairs,span:nums}=REPORT,B=[],H=REPORT.heads(B),s=x.site,ph=o.photos||[],T=tower(s),far=o.far||(a=>a.far),km=o.km||(()=>null),w=(l,v,wide)=>[l,t(v)||NA,wide],opt=(l,v)=>t(v)?[[l,t(v)]]:[];
    B.push({t:'title',s:'無線電站臺規劃報告'});H('基本資料');
    B.push({t:'kv',rows:pairs([w('站名',s.name),w('編號',x.code),w('單位',RADIO.unitLabel(x.unit),1),w('設置地點',x.addr,1),w('座標',GEO.text(x.geo),1),w('日期',x.sv.date),w('基地臺型號',x.model),...opt('安裝日期',x.installed)])});
    H('現場狀況與作法');B.push({t:'table',head:['項次','項目','狀況與作法','照片'],w:[8,20,58,14],al:'cllc',rows:STEPS.map((q,i)=>[String(i+1),q.n,[...q.f.map((f,j)=>{const v=t(s.q[f.p.slice(7)]);return j?v&&`${f.l}：${v}`:v||NA}),brief(x,q.k,far)].filter(Boolean).join('\n'),nums(ph.filter(p=>p.k===q.k).map(p=>p.n))||'—'])});
    if(t(x.sv.note)){H('備註');B.push({t:'p',s:t(x.sv.note)})}
    if(s.rk.length){H('機櫃配置');B.push({t:'plan',k:'rack',alt:'機櫃配置圖',h:17});
      B.push({t:'table',head:['機櫃','位置','設備','高度','重量'],w:[24,18,34,11,13],al:'lllcr',rows:s.rk.flatMap((r,i)=>sorted(r).map(q=>[`${i+1} ${r.n}`,uText(q),nameOf(q),q.u+'U',q.kg==null?'—':`${m1(q.kg)} kg`]))});
      B.push({t:'p',s:s.rk.map((r,i)=>{const q=total(r);return `機櫃 ${i+1}：${r.u}U，用 ${q.used}U、空 ${q.free}U${q.kg?`，已知重量 ${q.kg} kg${q.nk.length?`（另有 ${q.nk.length} 項沒填重量）`:''}`:q.nk.length?'，設備重量都還沒填':''}。`}).join('')+'U 由下往上數。GTR 8000 每臺 3U；其他設備的高度以實際機型為準。',small:1});
      const l=load(s);H('不斷電系統（粗估）');B.push({t:'kv',rows:pairs([w('同時發射',`${l.tx} 臺（共 ${l.n} 臺）`),w('發射時間',`約 ${l.duty} %`),w('最大用電',`${l.mx} W`),w('平均用電',`${l.av} W`),w('主機大小',`至少 ${l.size} VA${l.have?`（圖上 ${l.have} VA）`:''}`),w('停電要撐',`${m1(l.hrs)} 小時`),w('電池',`約 ${m1(l.wh/1000)} kWh，換成 12 V 100 Ah 約 ${l.bats} 顆`,1)])});
      B.push({t:'p',s:`${l.miss.length?`沒算到還沒填耗電的 ${l.miss.length} 項：${l.miss.join('、')}。`:''}實際撐多久以不斷電原廠的放電表為準。${PROOF}`,small:1})}
    if(T.h){H('鐵塔與天線');B.push({t:'plan',k:'tower',alt:'鐵塔天線配置圖',h:lim(12+s.an.length,16,22)});
      B.push({t:'table',head:['編號','天線','離塔腳','方向（真北）','線材與長度'],w:[8,20,13,31,28],al:'cllll',rows:order(s).map((a,i)=>{const l=line(s,a),d=km(a);return [String(i+1),a.n,`${m1(a.h)} m`,[AN[a.k].dir?dirText(a.dir):a.k==='omni'?'全向':'—',far(a)?`對 ${far(a)}${d?`，${m1(d.km)} km`:''}`:''].filter(Boolean).join('\n'),l?`${l.n} ${l.spec}\n約 ${l.m} m`:'—']})});
      B.push({t:'p',s:`${TW[T.k]}，塔高 ${m1(T.h)} m${T.base?`，塔腳離地 ${m1(T.base)} m`:''}，塔腳到機櫃 ${m1(T.run)} m。長度已多抓一成；圖上塔身寬度與天線大小是示意。`,small:1});
      const wa=warns(s);if(wa.length)B.push({t:'list',items:wa.map(q=>q.s)});
      if(s.an.length){H('鐵塔材料（估算）');B.push({t:'table',head:['品名','規格','數量','說明'],w:[25,20,15,40],al:'llrl',rows:bom(s).map(b=>[b.name,b.spec||'—',`${b.n} ${b.unit}`,b.note||'—'])})}}
    if(o.plan){H('機房平面圖');B.push({t:'plan',alt:'機房平面圖'});const C=clear(o.plan),ti=tight(C);B.push({t:'p',s:[o.size?`外框 ${o.size}。`:'',C.length?`${gapText(C)}（離牆）。`:''].join(''),small:1});if(ti.length)B.push({t:'list',items:ti});REPORT.cabling(B,H,o.plan)}
    H('注意事項');B.push({t:'list',items:['本報告是初步規劃，實際位置、尺寸與長度以現場複核為準。','鐵塔能不能承受這些天線與風力，要由結構技師確認；上塔作業由合格人員施作。','饋線在靠近天線、塔腳、進機房前都要接地；避雷針的保護範圍與接地依建築物相關規定辦理。','微波要看得到對方站臺，中間不能有樹或房子擋住；圖上的方向是真北，用指北針對準時要先換算。',PROOF]});
    if(ph.length)B.push({t:'photos',s:'附件　現場照片',items:ph});return B}
  /* ---------- 登記 ---------- */
  const ID=/^[A-Za-z0-9_-]{1,40}$/,own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k)?o[k]:null;
  RADIO.addKind('site',{n:'站臺',q:'座',pre:'SITE-',hide:'siteOn',steps:STEPS,
    F:{'site.name':['s',40],'site.tx':['n',0,60],'site.duty':['n',1,100],'site.hrs':['n',.5,72],'site.tw.k':['s',10],'site.tw.h':['n',1,300],'site.tw.base':['n',0,500],'site.tw.run':['n',0,300],'site.tw.sep':['n',.5,30],...Object.fromEntries(STEPS.flatMap(q=>q.f).map(f=>[f.p,['s',80]]))},
    init(x){x.model=MODEL;x.site={name:'',tx:null,duty:null,hrs:null,rk:[],an:[],tw:{k:'self',h:null,base:null,run:null,sep:null},q:Object.fromEntries(STEPS.flatMap(q=>q.f).map(f=>[f.p.slice(7),'']))}},
    /* 匯入的不可信：認不得的設備當成「其他」、疊在一起的移到空位，id 不可以重複 */
    clean(x,o){const s=x.site,q=o.site&&typeof o.site==='object'?o.site:{},seen=new Set(),key=(v,p)=>{let i=typeof v==='string'&&ID.test(v)?v:'';for(let n=0;!i||seen.has(i);n++)i=p+n;seen.add(i);return i};
      const num=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b?v:null,str=(v,n,d)=>(typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,n):'')||d,int=(v,a,b,d)=>Math.round(num(v,a,b)??d);
      if(x.model===RADIO.MODEL)x.model=MODEL;if(!Object.hasOwn(TW,s.tw.k))s.tw.k='self';if(s.tx!=null)s.tx=Math.round(s.tx);
      const R=Array.isArray(q.rk)&&q.rk.length===2&&q.rk.every(r=>r&&typeof r==='object'&&Array.isArray(r.L))?q.rk:[];
      s.rk=R.map((r,i)=>{const k={n:str(r.n,20,NM[i]),u:int(r.u,UMIN,UMAX,42),L:[]};for(const d of r.L.slice(0,UMAX)){if(!d||typeof d!=='object')continue;const c=own(BY,d.k)||BY.own,u=int(d.u,1,UMAX,c.u),at=near(k,u,int(d.at,1,UMAX,1));
          if(at)k.L.push({id:key(d.id,'d'),k:c.k,n:str(d.n,30,c.n),u,at,w:num(d.w,0,20000),kg:num(d.kg,0,2000),va:c.k==='ups'?num(d.va,100,200000):null})}return k});
      s.an=(Array.isArray(q.an)?q.an:[]).slice(0,30).filter(a=>a&&typeof a==='object').map(a=>{const c=own(AN,a.k)||AN.own,d=num(a.dir,-3600,3600);
        return {id:key(a.id,'a'),k:c.k,n:str(a.n,30,c.n),h:r1(num(a.h,0,300)??0),dir:d==null||!c.dir?null:(Math.round(d)%360+360)%360,len:r1(num(a.len,.1,30)??c.len),far:str(a.far,40,''),fid:typeof a.fid==='string'&&ID.test(a.fid)?a.fid:''}})},
    words:x=>[x.site.name],
    /* 複製到另一個地點：設計留著；站名、方向、對方站臺是那個地點自己的 */
    renew(x){x.site.name='';for(const a of x.site.an){a.dir=null;a.far=a.fid=''}}});
  return {U,RW,IN,UMIN,UMAX,MODEL,CAT,LIB,BY,TW,ANT,AN,RK,STEPS,DUTY,HRS,RUN,SEP,TXW,FRONT,REAR,nameOf,near,find,starter,step,other,add,resize,tall,total,care,sorted,uText,load,tower,span,antennas,order,retower,turn,put,dirText,aim,line,warns,bom,clear,gapText,tight,room,brief,missing,report,m1};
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
/* ---------- 機櫃圖：兩座並排、照實際比例 ---------- */
/* 設備面板上的小圖案，不用讀字也分得出來。(x,y) 是左上角、g＝字的兩邊各剩多寬：放不下就少畫，不壓到字 */
function rackFace(d,q,L,x,y,h,g){const w=SITE.IN,m=y+h/2,P=(n,gap,sz,f)=>{for(let i=0;i<n;i++){const a=16+i*gap;if(a+sz>g)break;f(x+a);f(x+w-a-sz)}},ln=(a,b,c,e,s=.7)=>d.line(a,b,c,e,L,s),dot=r=>a=>d.circle(a+r,m,r,L);
  if(q.k==='gtr'){for(let i=0;i<4&&30+i*13<g;i++)ln(x+18+i*13,y+18,x+18+i*13,y+h-18);if(g>56){d.circle(x+w-34,m,16,L);d.circle(x+w-34,m,5,L)}}
  else if(q.k==='vent')P(4,20,12,a=>ln(a,y+12,a+12,y+h-12));
  else if(q.k==='pp'||q.k==='sw')P(4,20,14,a=>d.rect(a,m-7,14,14,L,null,.6));
  else if(q.k==='arr')P(3,30,20,dot(10));else if(q.k==='odf'||q.k==='pdu')P(4,22,12,dot(6));
  else if(q.k==='comb')P(2,44,34,a=>d.rect(a,y+20,34,h-40,L,null,.7));
  else if((q.k==='ups'||q.k==='rect')&&g>70)d.rect(x+18,y+16,Math.min(58,g-30),h-32,L,null,.8);
  else if(q.k==='bat'&&g>56){ln(x+26,m,x+54,m,1);ln(x+w-54,m,x+w-26,m,1);ln(x+w-40,m-14,x+w-40,m+14,1)}}
const RKL={rf:'S_RF',flt:'S_FLT',net:'S_NET',pwr:'S_PWR',etc:'S_ETC'},RKF={rf:'srf',flt:'sflt',net:'snet',pwr:'spwr',etc:'setc'};
function bRack(s,o={}){const UH=SITE.U,RW=SITE.RW,IN=SITE.IN,RL=(RW-IN)/2,G=44,mx=Math.max(...s.rk.map(r=>r.u)),yb=mx*UH,d=new Dw(800),N=['機櫃 1','機櫃 2'];
  s.rk.forEach((r,i)=>{const x=i*(RW+G),X=x+RL,y0=yb-r.u*UH,t=SITE.total(r),Y=u=>yb-u*UH;
    d.rect(x,y0-46,RW,yb+80-y0+46,'S_RACK','srk',1.3);for(const a of [x+8,x+RW-RL+4])d.rect(a,y0,RL-12,r.u*UH,'S_U','srail',.5);
    for(let u=1;u<=r.u;u++){d.line(X,Y(u),X+IN,Y(u),'S_U',.4);if(u===1||u%5===0)for(const a of [x+RL/2,x+RW-RL/2])d.text(a,Y(u-1)-UH*.24,u,33,'NOTE')}
    for(const q of r.L){const L=RKL[SITE.BY[q.k].c],y=Y(q.at+q.u-1),h=q.u*UH,n=SITE.nameOf(q),f=Math.min(q.u>1?42:37,Math.max(32,(IN-140)/tw(n,1))),n2=sClip(n,IN-24,f);d.poly([[X+2,y+2],[X+IN-2,y+2],[X+IN-2,y+h-2],[X+2,y+h-2]],L,RKF[SITE.BY[q.k].c],true,1.1);rackFace(d,q,L,X,y,h,(IN-tw(n2,f))/2-10);
      /* 感應區要蓋在字上面：大家都是點名稱，字會擋住點擊 */
      d.text(X+IN/2,y+h/2+f*.36,n2,f,'TEXT','middle',0,q.k==='gtr');kHitBox(d,X,y,X+IN,y+h,q.id)}
    const g=r.L.find(q=>q.id===o.sel);if(g)d.rect(X-10,Y(g.at+g.u-1)-6,IN+20,g.u*UH+12,'FSEL',null,1.1);
    d.text(x+RW/2,y0-72,sClip(`${N[i]}　${r.n}`,RW,50),50,'TEXT','middle',0,true);d.text(x+RW/2,yb+50,`${r.u}U・用 ${t.used}U・空 ${t.free}U`,38,'NOTE')});
  if(o.title)d.text(RW+G/2,-165,o.title,56,'TEXT','middle',0,true);
  return d}
/* ---------- 鐵塔圖：左邊側面圖（高度照比例，塔身寬度是示意）、右邊說明，下面是由上往下看的方向 ---------- */
const TWL={omni:'T_OMNI',lte:'T_LTE',mw:'T_MW',yagi:'T_YAGI',gps:'T_GPS',rod:'T_ROD',own:'T_OWN'};
/* 天線符號。u＝圖上一點、(x,y)＝裝的位置（mm），回傳符號的中心與半徑（牽線和點選用） */
function antSym(d,a,x,y,u){const L=TWL[a.k],h=Math.max(a.len*1000,9*u);
  if(a.k==='omni'||a.k==='rod'){d.line(x,y,x,y-h,L,a.k==='omni'?2.6:1.2);if(a.k==='omni')d.rect(x-2.4*u,y-5*u,4.8*u,5*u,L,'stow',.8);else d.poly([[x-2.5*u,y-h+6*u],[x,y-h-2*u],[x+2.5*u,y-h+6*u]],L,null,false,1.1);return {y:y-h/2,r:Math.max(h/2,8*u)}}
  if(a.k==='gps'){d.poly(Array.from({length:9},(_,i)=>{const z=Math.PI*(1+i/8);return [x+5*u*Math.cos(z),y+7*u*Math.sin(z)]}),L,'stow',true,1);return {y:y-3*u,r:8*u}}
  const H=Math.max(h,15*u);
  if(a.k==='mw'){d.poly(Array.from({length:13},(_,i)=>{const z=Math.PI*(i/12-.5);return [x+(7*Math.cos(z)-2)*u,y+H/2*Math.sin(z)]}),L,'stow',true,1.1);d.line(x-2*u,y-H/2,x-2*u,y+H/2,L,1.1);d.circle(x+1.5*u,y,1.6*u,L)}
  else if(a.k==='lte'){d.rect(x-3.2*u,y-H/2,6.4*u,H,L,'stow',1.1);d.line(x-3.2*u,y-H/6,x+3.2*u,y-H/6,L,.7);d.line(x-3.2*u,y+H/6,x+3.2*u,y+H/6,L,.7)}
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
  /* 天線：塔頂的往上長，其他的用支架伸出去；高度重疊的換一邊，不會畫在一起 */
  const lanes=[],P=new Map();let nt=0;
  for(const a of A){let px,y=G(a.h);if(AN[a.k].up&&a.h>=t.h){px=xc+(nt?(nt%2?1:-1)*Math.ceil(nt/2)*13*u:0);if(nt)d.line(xc,y,px,y,'T_BODY',1);nt++}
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
OBJ_SHAPE.gin=({Rr,Ln,tag,hw,hd})=>{Rr(-hw,-hd,hw,hd,'SASH','white',1.4);for(const x of [-.5,0,.5])Ln(hw*x,-hd,hw*x,hd,'SASH',1);tag('進線口',hd)};
/* ---------- 畫面：共用 ---------- */
/* 對方站臺：選清單裡的，就用那一座現在的名稱和座標；自己打的只有文字 */
const siteOf=id=>id&&radio.st.find(q=>q.id===id&&q.kind==='site');
const siteFar=()=>a=>{const y=siteOf(a.fid);return y?stUI.site.title(y):a.far};
const siteKm=x=>a=>{const y=siteOf(a.fid);return y?SITE.aim(x.geo,y.geo):null};
/* 復原：機櫃和鐵塔各記各的，最多 30 步。只記圖上的東西，會勘選好的內容不會被退掉 */
const siteUn={},SPART={rack:['rk'],tower:['tw','an']};let siteNud='';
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
function siteLive(x){siteDraw(x);const t=stTabOf(x);for(const [id,f] of t==='rack'?[['siteout',rackOut],['siteups',upsOut]]:[['siteout',towerOut],['sitebom',towerBom]]){const el=$('#'+id);if(el)el.innerHTML=f(x)}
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
function siteInfoHTML(x){const {T,Dt,own,unit:us}=stForm(x),inst=Dt('installed','安裝日期');return `<div class="panel form">
      ${T('site.name','站名','例：甲山站','fld full')}
      ${us}
      ${T('code','編號','例：SITE-001','fld','enterkeyhint="done"')}${T('model','基地臺型號')}${own?inst:''}
      ${T('addr','設置地點／地址','','fld full')}
      ${stGeoHTML(x)}
      ${own?'':inst}
      <label class="fld full"><span>備註</span><textarea data-rs="note" placeholder="例：鑰匙由誰保管、上山要申請">${esc(x.note)}</textarea></label>
    </div>
    <button class="b primary" data-act="stTab" data-v="sv" style="margin:14px 0 4px">📋 下一步：現場會勘</button>
    <h2>管理</h2>
    ${stManage(x)}`}
/* ---------- 機櫃 ---------- */
const RKU=[24,27,32,36,42,45,47],rkOpt=o=>`${SITE.uText(o)}　${SITE.nameOf(o)}`;/* 位置放前面：手機上選單窄，名稱被切掉沒關係，按上移、下移要看得到數字在變 */
/* 還沒排：選幾臺、多高，馬上看得到建議的排法 */
function rackNewHTML(x){const n=view.rn||2,u=view.ru||42,R=SITE.starter(n,u,uid);
  return `<div class="panel pad stack"><b>先排兩座機櫃</b><p class="note" style="margin:0">選好幾臺、多高，下面就是建議的排法。用了之後都可以再改。</p>
      <div class="two">${kFld('GTR 8000 幾臺',kSel('n','GTR 8000 幾臺',Array.from({length:8},(_,i)=>[String(i+1),`${i+1} 臺`]),String(n)))}${kFld('機櫃高度',kSel('u','機櫃高度',RKU.map(v=>[String(v),v+'U']),String(u)))}</div>
      ${R.no.length?`<p class="warn" style="margin:0">⚠ 放不下 ${esc(R.no.join('、'))}，機櫃要選高一點。</p>`:''}
      <button class="b primary" data-act="rackNew">✓ 就用這個排法</button>${siteBack(x,'rack')}</div>
    <div style="margin-top:10px">${kCan(bRack(R),'siteTap','建議的機櫃排法')}</div>`}
const rackOut=x=>siteWarn(SITE.care(x.site));
function rackEdit(f){const {o,r}=f,c=SITE.BY[o.k],us=Array.from({length:12},(_,i)=>i+1);if(!us.includes(o.u))us.push(o.u);
  return `<div class="panel form" style="margin-top:10px"><div class="full"><b>${esc(SITE.nameOf(o))}</b><p class="note" style="margin:2px 0 0">機櫃 ${r+1}・${SITE.uText(o)}${c.ok?'':'・大小照實際的機器改'}</p></div>
      ${kIn('rn','名稱',o.n)}${kFld('高度',kSel('ru','高度',us.map(v=>[String(v),v+'U']),String(o.u)))}
      ${o.k==='ups'?kIn('rv','容量',o.va,'VA'):c.np?'':kIn('rw',o.k==='gtr'?'耗電（發射時）':'耗電',o.w,'W',o.k==='gtr'?SITE.TXW:'')}${kIn('rg','重量',o.kg,'kg')}</div>`}
/* 不斷電粗估的結果 */
function upsOut(x){const l=SITE.load(x.site),tr=(a,b,c)=>`<tr><td>${a}</td><td>${b}${c?`<br><small style="color:var(--muted)">${c}</small>`:''}</td></tr>`;
  if(!l.mx)return '<p class="note" style="margin:0">機櫃裡還沒有用電的設備。</p>';const bad=l.have<l.need;
  return `<div class="tbl"><table style="min-width:0"><tbody>${tr('用電',`最大 <b>${l.mx} W</b>，平均 ${l.av} W`)}${tr('不斷電主機',`至少 <b>${l.size} VA</b>`,l.have?bad?`<b style="color:var(--danger)">圖上只有 ${l.have} VA，不夠</b>`:`圖上有 ${l.have} VA，夠用`:`<b style="color:var(--danger)">${x.site.rk.some(r=>r.L.some(o=>o.k==='ups'))?'圖上的不斷電主機還沒填容量':'圖上還沒放不斷電主機'}</b>`)}${tr('電池',`12 V 100 Ah 約 <b>${l.bats} 顆</b>`,`約 ${SITE.m1(l.wh/1000)} kWh，撐 ${SITE.m1(l.hrs)} 小時`)}</tbody></table></div>
    ${l.miss.length?`<p class="note" style="margin:6px 0 0">※ 還沒算到 ${l.miss.length} 項：${esc([...new Set(l.miss)].join('、'))}。在圖上點它們、填耗電，就會算進去。</p>`:''}`}
function rackHTML(x){const s=x.site;if(!s.rk.length)return rackNewHTML(x);const f=rkSel(x),l=SITE.load(s),val=(L,v)=>[...new Set([...L,v])].sort((a,b)=>a-b);
  return `${siteCan(x)}<div id="siteout">${rackOut(x)}</div>${f?rackEdit(f):''}
    <h2>不斷電系統（粗估）</h2>
    <div class="panel pad stack"><div class="two">${l.n?kFld('同時發射',kSel('tx','同時發射幾臺',Array.from({length:l.n},(_,i)=>[String(i+1),i+1===l.n?`${l.n} 臺（全部）`:`${i+1} 臺`]),String(l.tx)))+kFld('發射時間佔',kSel('duty','發射時間佔幾 %',val([10,25,50,75,100],l.duty).map(v=>[String(v),v+' %']),String(l.duty))):''}${kFld('停電要撐',kSel('hrs','停電要撐幾小時',val([1,2,4,8,12,24],l.hrs).map(v=>[String(v),v+' 小時']),String(l.hrs)))}</div>
      <div id="siteups">${upsOut(x)}</div>
      <p class="note" style="margin:0">GTR 8000 用原廠資料：發射最多 ${SITE.TXW} W、待機 110 W（VHF 中功率）。實際撐多久看不斷電原廠的放電表。電源迴路、開關與線徑須由合格電匠／電機技師依用戶用電設備裝置規則確認。</p></div>
    <details class="panel" style="margin-top:10px" data-sec="rkset:${x.id}"${isOpen('rkset:'+x.id,false)?' open':''}><summary>機櫃名稱、高度，或重新排</summary><div class="form" style="border-top:1px solid var(--line)">
      ${s.rk.map((r,i)=>kIn('kn'+i,`機櫃 ${i+1} 放什麼`,r.n)+kIn('ku'+i,`機櫃 ${i+1} 高度`,r.u,'U')).join('')}
      <button class="b full" data-act="rackRedo">清掉，重新選建議的排法</button></div></details>
    ${siteEnd('tower','🗼 下一步：鐵塔和天線')}`}
/* ---------- 鐵塔 ---------- */
const anOpt=(a,i)=>`${i+1} ${a.n}　${SITE.m1(a.h)} m`,twSel=v=>Object.entries(SITE.TW).map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${n}</option>`).join('');
function towerNewHTML(x){const t=x.site.tw,I=(id,lab,v,ph)=>`<label class="fld"><span>${lab}</span><div class="suf"><input id="${id}" inputmode="decimal" value="${v??''}" placeholder="${ph}" autocomplete="off"><i>m</i></div></label>`;
  return `<div class="panel pad stack"><b>先填鐵塔</b><p class="note" style="margin:0">填了塔高就會畫出來，三種天線先照建議放好，再一支一支調。</p>
      <div class="two">${I('twH','塔高',t.h,'例：30')}<label class="fld"><span>種類</span><select id="twK">${twSel(t.k)}</select></label>${I('twR','塔腳到機櫃',t.run,SITE.RUN)}${I('twB','塔腳離地（架在屋頂才填）',t.base,'0')}</div>
      <button class="b primary" data-act="towerNew">🗼 畫出鐵塔和建議的天線</button>${siteBack(x,'tower')}</div>`}
const towerOut=x=>siteWarn(SITE.warns(x.site).map(w=>w.s));
const towerBom=x=>{const L=SITE.bom(x.site);return L.length?`<div class="tbl"><table style="min-width:0"><tbody>${L.map(b=>`<tr><td>${esc(b.name)}${b.spec?`<br><small style="color:var(--muted)">${esc(b.spec)}</small>`:''}</td><td class="n"><b>${b.n}</b> ${esc(b.unit)}</td><td><small style="color:var(--muted)">${esc(b.note)}</small></td></tr>`).join('')}</tbody></table></div>
    <p class="note" style="margin:6px 0 0">線長＝天線高度＋塔腳到機櫃，多抓一成。30 m 內用 400，超過用 1/2。</p>`:'<p class="note" style="margin:0">加了天線就會算出線長。</p>'};
function towerEdit(x,a){const c=SITE.AN[a.k],km=siteKm(x)(a),y=siteOf(a.fid),own=!y&&(a.far||view.fo===a.id),O=stOf('site').filter(q=>q!==x),
    note=km?`照兩邊的座標：${SITE.dirText(km.dir)}，${SITE.m1(km.km)} km${a.dir===km.dir?'':'　<button class="chip" data-act="aimIt">照座標對準</button>'}`:y?'兩邊都填了座標，就會自動算出方向和距離。':'';
  return `<div class="panel form" style="margin-top:10px">${kIn('an','名稱',a.n)}${kIn('ah','離塔腳',SITE.m1(a.h),'m')}
      ${c.dir?kIn('ad','朝哪個方向（真北 0）',a.dir,'度','未定'):''}${kIn('al',a.k==='mw'?'直徑':'長度',SITE.m1(a.len),'m')}
      ${c.dir?`<label class="fld full"><span>對方站臺</span>${kSel('af','對方站臺',[['','（未定）'],...O.map(q=>[q.id,stUI.site.title(q)]),['__own','✏️ 自己打…']],y?a.fid:own?'__own':'')}</label>${own?kIn('at','對方站臺名稱',a.far,'','例：乙水站','fld full'):''}`:''}
      ${note?`<p class="note full" style="margin:0">${note}</p>`:''}</div>`}
function towerHTML(x){const t=x.site.tw,a=anSel(x);if(!t.h)return towerNewHTML(x);
  return `${siteCan(x)}<div id="siteout">${towerOut(x)}</div>${a?towerEdit(x,a):''}
    <h2>線材與材料（估算）</h2>
    <div class="panel pad" id="sitebom">${towerBom(x)}</div>
    <details class="panel" style="margin-top:10px" data-sec="twset:${x.id}"${isOpen('twset:'+x.id,false)?' open':''}><summary>鐵塔高度、種類、天線間隔</summary><div class="form" style="border-top:1px solid var(--line)">
      ${kIn('th','塔高',t.h,'m')}${kFld('種類',kSel('tk','鐵塔種類',Object.entries(SITE.TW),t.k))}${kIn('tr','塔腳到機櫃',t.run,'m',SITE.RUN)}${kIn('tb','塔腳離地（屋頂）',t.base,'m','0')}${kIn('ts','天線上下至少隔',t.sep,'m',SITE.SEP)}
      <button class="b full" data-act="towerRedo">天線照建議重放</button></div></details>
    ${siteEnd('plan','📐 下一步：機房平面圖')}`}
/* ---------- 底下的操作列 ---------- */
function siteDock(x,t){const s=x.site,bar=(k,a,b)=>`<div class="dock"><div class="kd"><div class="kd-s k2">${a}</div><div class="kd-n ${k}">${b}${kBtn('data-act="siteUndo"','↩','復原','復原',!siteHas(x,t))}</div></div></div>`;
  if(t==='rack'&&s.rk.length){const f=rkSel(x),G=s.rk.map((r,i)=>({g:`機櫃 ${i+1}　${r.n}`,o:SITE.sorted(r).map(q=>[q.id,rkOpt(q)])})).filter(q=>q.o.length);
    return bar('k5',kSel('dev','選設備',G.length?G:[['','還沒有設備']],f?f.o.id:'')+kSel('add','加設備',[['','＋ 加設備'],...Object.entries(SITE.CAT).map(([c,g])=>({g,o:SITE.LIB.filter(q=>q.c===c).map(q=>[q.k,`${q.n}（${q.u}U）`])}))],''),
      kBtn('data-nud="0,-1"','▲','上移','往上移',!f)+kBtn('data-nud="0,1"','▼','下移','往下移',!f)+kBtn('data-act="rackSwap"','⇄','換座','換到另一座機櫃',!f)+kBtn('data-act="siteDel"','✕','拿掉','拿掉這個設備',!f))}
  if(t==='tower'&&s.tw.h){const a=anSel(x),L=SITE.order(s),d=!a||!SITE.AN[a.k].dir;
    return bar('k6',kSel('dev','選天線',L.length?L.map((q,i)=>[q.id,anOpt(q,i)]):[['','還沒有天線']],a?a.id:'')+kSel('add','加天線',[['','＋ 加天線'],...SITE.ANT.map(q=>[q.k,q.n])],''),
      kBtn('data-nud="0,-1"','▲','上移','往上移',!a)+kBtn('data-nud="0,1"','▼','下移','往下移',!a)+kBtn('data-nud="-1,0"','↺','左轉','往左轉',d)+kBtn('data-nud="1,0"','↻','右轉','往右轉',d)+kBtn('data-act="siteDel"','✕','拿掉','拿掉這支天線',!a))}
  return ''}
const SITE_TIPS=`<ol class="note" style="padding-left:18px;margin:0;display:grid;gap:6px">
  <li><b>兩座機櫃分工</b>：一座放無線電（GTR 8000、合路器），一座放電源和網路。訊號線和電源線分開走，比較不會互相干擾，壞了也好修。</li>
  <li><b>上下順序</b>：不斷電和電池最重，放最下面；GTR 8000 放腰到胸口的高度，兩臺中間留 1U 通風；避雷器和網路設備放上面，線從上面進來。</li>
  <li><b>走道</b>：機櫃前面留 ${SITE.FRONT} m 以上，才開得了門、抽得出設備；後面留 ${SITE.REAR} m 以上才接得到線。機櫃要鎖在地板上。</li>
  <li><b>不斷電</b>：先決定停電要撐幾小時，再算電池。電池很重，樓上的機房要先確認地板撐得住。</li>
  <li><b>全向性天線</b>：放塔頂，四周沒有塔擋著，每個方向都收得到。只能裝在塔身旁邊時，支架要伸遠一點。</li>
  <li><b>微波天線</b>：要直接看得到對方站臺，中間不能有樹、房子。兩邊的座標都填了，就會自動算方向和距離。</li>
  <li><b>LTE 天線</b>：對準電信基地臺，不用太高：線愈長訊號掉愈多（400 的線每 10 m 約掉 1～2 dB）。塔太高時，把 LTE 路由器裝在塔上的防水箱，只拉網路線下來。</li>
  <li><b>天線間隔</b>：上下隔開比左右隔開有效，先抓 ${SITE.SEP} m。發射和接收的天線實際要隔多遠，照頻率、功率和濾波器算。</li>
  <li><b>接地</b>：每條饋線在靠近天線、塔腳、進機房前都要接地，進機房的地方裝避雷器；鐵塔、機櫃、避雷針接到同一個接地系統。</li>
  <li><b>鐵塔</b>：離地 60 m 以上要裝航空障礙燈和標誌，機場附近較矮的也可能要。新設鐵塔要不要申請執照，先問當地的建管單位。</li></ol>
  <p class="note" style="margin:8px 0 0">※ 以上是一般的設計建議，請照設備原廠手冊施工。鐵塔、樓板的承重由結構技師確認；電源迴路須由合格電匠／電機技師依用戶用電設備裝置規則確認。</p>`;
addUI('site',{sv:'會勘',rep:'規劃報告',room:'機房',dev:['gr1','gr2','gin','rgnd','panel','ac2'],title:x=>x.site.name||x.code||'未編號',side:x=>x.site.name?x.code:x.unit.post,
  sub:x=>{const n=x.site.rk.flatMap(r=>r.L).filter(o=>o.k==='gtr').length;return [n?`GTR 8000 ${n} 臺`:x.model,x.site.tw.h?`鐵塔 ${SITE.m1(x.site.tw.h)} m`:''].filter(Boolean).join('・')},
  brief:(x,sp)=>[x.site.rk.length&&'機櫃圖',x.site.tw.h&&'鐵塔圖',planReady(svPlanOf(sp))&&'機房圖'].filter(Boolean).map(s=>'・'+s).join(''),
  tabs:[['info','資料'],['sv','會勘'],['rack','機櫃'],['tower','鐵塔'],['plan','機房']],next:'🗄 下一步：排機櫃',ph:'例：上山的路、鑰匙、發電機油量',
  head:x=>[x.site.name||RADIO.unitLabel(x.unit)||'還沒填站名，點這裡填',geoLine(x)],
  copy:['機櫃、鐵塔、機房平面圖、會勘紀錄都會複製；站名、座標、天線方向、對方站臺留空，要重新填。','站名、座標與天線方向'],
  page:(x,t,sp)=>t==='info'?siteInfoHTML(x):t==='rack'?rackHTML(x):t==='tower'?towerHTML(x):t==='plan'?stPlanHTML(x,sp):stSurveyHTML(x,sp),dock:siteDock,
  /* 機櫃、鐵塔頁已經排好的，直接寫在那一列，不用再打一次 */
  note(x,q){const s=SITE.brief(x,q.k,siteFar(x));return s?`<p class="note" style="margin:0">${esc(s)}</p>`:''},
  nud:{step(dx,dy){const x=curSt(),t=stTabOf(x),s=x.site,b=siteSnap(x,t);let ok=false,m='';
      if(t==='rack'){const f=rkSel(x);if(!f)return false;ok=SITE.step(s,f.o.id,-dy);m=dy<0?'已經在最上面了':'已經在最下面了'}
      else{const a=anSel(x);if(!a)return false;ok=SITE.turn(s,a.id,-dy*.5,dx*5);m=dx?'這種天線不分方向':dy<0?'已經在塔頂了':'已經到塔腳了'}
      if(!ok){toast(m);return false}siteNud=siteNud||b;rTouch(x);return true},
    live(){siteDraw(curSt())},end(){const x=curSt();if(siteNud)sitePush(x,stTabOf(x),siteNud);siteNud='';kRedraw(x)}},
  /* 剛建好長方形機房：先照建議擺好 */
  fill(p){const r=SITE.room(p,uid);if(!r){toast('最大的那一間放不下兩座機櫃（至少要 1.2 × 1 m），要自己用「放設備」放');return false}
    /* 已經有的設備不重複放（例如只刪掉機櫃再按一次）；線是照建議的位置畫的，有舊設備就對不起來，所以不畫 */
    const O=p.objs=p.objs||[],N=r.objs.filter(o=>!O.some(q=>q.k===o.k));O.push(...N);if(N.length===r.objs.length)(p.routes=p.routes||[]).push(...r.routes);if(r.lab)Object.assign(p.labels.find(l=>l.id===r.lab.id),r.lab);return true},
  plan(x,fi){const C=SITE.clear(fi.p);if(!C.length)return '<button class="b primary" data-act="siteFill" style="margin-bottom:10px">✨ 照建議擺兩座機櫃</button>';
    return `<p class="note">${SITE.gapText(C)}（離牆）</p>${siteWarn(SITE.tight(C)).replace('margin:10px 0 0','margin:0 0 10px')}`},
  report(x,sp){const f=svPlanOf(sp),p=planReady(f)?f.p:null,s=x.site,figs={};if(s.rk.length)figs.rack=repFig(bRack(s));if(s.tw.h)figs.tower=repFig(bTower(x));if(p)figs.plan=repFig(bFloor({p},{big:true}));
    return {miss:SITE.missing(x,!!p),less:'，還沒畫的圖不會印',figs,blocks:ph=>SITE.report(x,{plan:p,size:p?`${fmtLen(p.FW)} × ${fmtLen(p.FD)} ${unit}`:'',photos:ph,far:siteFar(x),km:siteKm(x)})}},
  tips:()=>SITE_TIPS});
const siteTitle=x=>[stUI.site.title(x),stTabOf(x)==='rack'?'機櫃配置圖':'鐵塔天線配置圖'].join('　'),siteOut=x=>stTabOf(x)==='rack'?bRack(x.site,{title:siteTitle(x)}):bTower(x,{title:siteTitle(x)});
Object.assign(ACT,{
  siteTap(b,e){const x=curSt(),t=stTabOf(x),id=kHit(e),k=t==='rack'?'ks':'ka';if(id&&id!==view[k]&&siteDock(x,t)){view[k]=id;kRedraw(x)}},
  siteUndo(){const x=curSt(),t=stTabOf(x),L=siteUn[x.id+t];if(!L||!L.length)return;const v=JSON.parse(L.pop());SPART[t].forEach((k,i)=>{x.site[k]=v[i]});rTouch(x);kRedraw(x)},
  rackNew(){const x=curSt();siteDo(x,'rack',()=>{x.site.rk=SITE.starter(view.rn||2,view.ru||42,uid).rk});view.ks='';kRedraw(x);scrollTo(0,0);toast('排好了，點圖上的設備就可以移動或改大小')},
  rackRedo(){const x=curSt();siteDo(x,'rack',()=>{x.site.rk=[]});kRedraw(x);scrollTo(0,0)},
  rackSwap(){const x=curSt(),f=rkSel(x);if(!f)return;let m='';siteDo(x,'rack',()=>{m=SITE.other(x.site,f.o.id)});if(m)return toast(m);view.ks=f.o.id;kRedraw(x);siteShow(f.o.id)},
  siteDel(){const x=curSt(),t=stTabOf(x),s=x.site;let n='';if(t==='rack'){const f=rkSel(x);if(!f)return;const L=SITE.sorted(f.rk),i=L.indexOf(f.o);n=f.o.n;siteDo(x,t,()=>{f.rk.L=f.rk.L.filter(q=>q!==f.o)});view.ks=(L[i+1]||L[i-1]||{}).id}
    else{const a=anSel(x);if(!a)return;n=a.n;siteDo(x,t,()=>{s.an=s.an.filter(q=>q!==a)})}kRedraw(x);toast(`已拿掉「${n}」，按「復原」可以放回來`)},
  towerNew(){const x=curSt(),v={};for(const [k,id] of [['h','twH'],['run','twR'],['base','twB']]){const r=RADIO.parse('site.tw.'+k,$('#'+id).value);if(r.err)return toast({h:'塔高',run:'塔腳到機櫃',base:'塔腳離地'}[k]+r.err);v[k]=r.v}
    if(!v.h)return toast('請先填塔高');v.k=$('#twK').value;siteDo(x,'tower',()=>{Object.assign(x.site.tw,v);if(!x.site.an.length)x.site.an=SITE.antennas(x.site,uid)});view.ka='';kRedraw(x);scrollTo(0,0);toast('畫好了，點天線就可以調高度和方向')},
  towerRedo(){const x=curSt();siteDo(x,'tower',()=>{x.site.an=SITE.antennas(x.site,uid)});view.ka='';kRedraw(x);scrollTo(0,0);toast('已照建議重放，按「復原」可以回到剛才')},
  aimIt(){const x=curSt(),a=anSel(x),k=a&&siteKm(x)(a);if(k){siteDo(x,'tower',()=>{a.dir=k.dir});kRedraw(x)}},
  siteFill(){const x=curSt(),fi=svPlanOf(svProjOf(x));if(!fi)return;if(!stUI.site.fill(fi.p))return;save();kRedraw(x);toast('已照建議擺好，打開平面圖可以再移')},
  sitePNG(){const x=curSt();return kPNG(kFile(x,stTabOf(x)==='rack'?'機櫃圖':'鐵塔圖'),siteOut(x))},
  siteDXF(){const x=curSt();return kDXF(kFile(x,stTabOf(x)==='rack'?'機櫃圖':'鐵塔圖'),siteOut(x))}});
/* 欄位的範圍；空白代表照預設（或還不知道） */
const SNUM={rw:[0,20000,'耗電'],rg:[0,2000,'重量'],rv:[100,200000,'容量'],ku0:[SITE.UMIN,SITE.UMAX,'機櫃高度'],ku1:[SITE.UMIN,SITE.UMAX,'機櫃高度'],ah:[0,300,'高度'],al:[.1,30,'長度'],ad:[0,360,'方向'],th:[1,300,'塔高'],tb:[0,500,'塔腳離地'],tr:[0,300,'塔腳到機櫃'],ts:[.5,30,'間隔']};
FLD.push((e,el)=>{const k=el.dataset.kd,x=k&&curSt();if(!x||x.kind!=='site')return false;if(e.type!=='change')return true;const s=x.site,t=stTabOf(x);
  /* 選單：選了就換整頁的內容 */
  if(el.tagName==='SELECT'){const v=el.value;
    if(k==='n'||k==='u'){view[k==='n'?'rn':'ru']=+v;kRedraw(x)}
    else if(k==='dev'){view[t==='rack'?'ks':'ka']=v;kRedraw(x);siteShow(v)}
    else if(k==='add'){el.value='';if(!v)return true;let o=null;if(t==='rack'){const f=rkSel(x);siteDo(x,t,()=>{o=SITE.add(s,v,uid(),f?f.r:0)});if(!o){toast(`兩座機櫃都沒有連續 ${SITE.BY[v].u}U 的空位`);return true}view.ks=o.id}else{siteDo(x,t,()=>{o=SITE.put(s,v,uid())});view.ka=o.id}
      kRedraw(x);siteShow(o.id);if(t==='rack')toast(`已放到機櫃 ${SITE.find(s,o.id).r+1} 的 ${SITE.uText(o)}`)}
    else if(k==='ru'){const f=rkSel(x);let m='';siteDo(x,t,()=>{m=SITE.resize(s,f.o.id,+v)});if(m)toast(m);kRedraw(x)}
    else if(k==='tk'){siteDo(x,t,()=>{s.tw.k=v});kRedraw(x)}
    else if(k==='af'){const a=anSel(x);view.fo=v==='__own'?a.id:'';siteDo(x,t,()=>{a.fid=v==='__own'?'':v;if(v!=='__own')a.far='';const km=siteKm(x)(a);if(km)a.dir=km.dir});kRedraw(x);const q=siteKm(x)(a);if(q)toast(`照兩邊的座標對準：${SITE.dirText(q.dir)}，${SITE.m1(q.km)} km`);if(v==='__own'){const i=app.querySelector('[data-kd="at"]');if(i)i.focus()}}
    else if(k==='tx'||k==='duty'||k==='hrs'){s[k]=k==='tx'&&+v===SITE.load(s).n?null:+v;rTouch(x);siteLive(x)}
    return true}
  /* 打字的欄位 */
  const f=rkSel(x),a=t==='tower'&&s.tw.h?anSel(x):null,o=f&&f.o;let v=el.value,m='';
  if(SNUM[k]){const [lo,hi,n]=SNUM[k];v=RADIO.num(v);if(v!=null&&!(v>=lo&&v<=hi))m=`${n}請填 ${lo}～${hi}`;else if(v==null&&['ku0','ku1','ah','al','th'].includes(k))m=`${n}不能空白`}
  else v=v.replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
  if(!m)siteDo(x,t,()=>{
    if(k==='rn')o.n=v.slice(0,30)||SITE.BY[o.k].n;else if(k==='rw')o.w=o.k==='gtr'?v||null:v;else if(k==='rg')o.kg=v;else if(k==='rv')o.va=v;
    else if(k==='kn0'||k==='kn1')s.rk[+k[2]].n=v.slice(0,20)||(+k[2]?'電源與傳輸':'無線電');else if(k==='ku0'||k==='ku1')m=SITE.tall(s,+k[2],Math.round(v));
    else if(k==='an')a.n=v.slice(0,30)||SITE.AN[a.k].n;else if(k==='ah'){if(v>s.tw.h)m=`天線不能比塔高（${SITE.m1(s.tw.h)} m）`;else a.h=Math.round(v*10)/10}else if(k==='al')a.len=Math.round(v*10)/10;else if(k==='ad')a.dir=v==null?null:Math.round(v)%360;else if(k==='at'){a.far=v.slice(0,40);view.fo=a.id}
    else if(k==='th')SITE.retower(s,v);else if(k==='tb')s.tw.base=v;else if(k==='tr')s.tw.run=v;else if(k==='ts')s.tw.sep=v});
  if(m)toast(m);
  /* 欄位顯示存進去的值：填錯的回到原本的 */
  const now={rn:o&&o.n,rw:o&&o.w,rg:o&&o.kg,rv:o&&o.va,kn0:s.rk[0]&&s.rk[0].n,kn1:s.rk[1]&&s.rk[1].n,ku0:s.rk[0]&&s.rk[0].u,ku1:s.rk[1]&&s.rk[1].u,an:a&&a.n,ah:a&&a.h,al:a&&a.len,ad:a&&a.dir,at:a&&a.far,th:s.tw.h,tb:s.tw.base,tr:s.tw.run,ts:s.tw.sep}[k];
  el.value=now??'';siteLive(x);kDock(siteDock(x,t));return true});
