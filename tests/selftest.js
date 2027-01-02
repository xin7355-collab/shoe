#!/usr/bin/env node
/* 丈量大師 離線自我測試：從 index.html 抽出 @@PURE 區塊（家具庫、範本、構想解析、用電估算、整層平面、DAE 寫出、DXF 匯入、裝修工項、無線電固定臺（車裝臺、站臺在 radio/*.js 的同名區塊）、貼文字匯入、照片標註、案場複製、照片座標、會勘報告與 Word、備份分段讀取、搬到無線電大師）單獨驗證；另外抽出 PDF 報告的排版函式檢查換頁，並檢查 tools/build-radio.js 產生的無線電大師。
 * 用法：node tests/selftest.js　（不需網路、不需安裝套件） */
'use strict';
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const m=html.match(/\/\*@@PURE-START[\s\S]*?\*\/([\s\S]*?)\/\*@@PURE-END\*\//);
if(!m){console.error('✗ 找不到 @@PURE 區塊');process.exit(1)}
const {ROOM:R,RENDER:RD,FLOOR:FL,DAE,CADIN,WORK:WK,RADIO:RA,ROUTE:RT,MARK:MK,PROJ:PJ,REPORT:RP,DOCX:DX,TAGS:TG,GEO:GE,BKP:BK,NOTES:NT,RIN:RN,PHO:PH,ALB:AL,WM:WMK,CAM:CM,FIT:FT,PATH:PA,SWP:SW,COST:CT,VN}=new Function(m[1]+'\nreturn {ROOM,RENDER,FLOOR,DAE,CADIN,WORK,RADIO,ROUTE,MARK,PROJ,REPORT,DOCX,TAGS,GEO,BKP,NOTES,RIN,PHO,ALB,WM,CAM,FIT,PATH,SWP,COST,VN};')();
let fail=0,pass=0;
const ok=(c,msg)=>{if(c)pass++;else{fail++;console.error('✗ '+msg)}};
const near=(a,b,t)=>Math.abs(a-b)<=(t||0.01);
/* 可重現的亂數（mulberry32）：RND(種子)(n)＝0～n-1。簡單的線性同餘拿來取餘數時低位元會一直重複，組合掃不開、該抓的抓不到 */
const RND=a=>n=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)%n};

// 單位浮水印：預設開、關得掉、沒填單位不印；再長的名稱、直拍橫拍都在照片裡面
{const u=(grp,post)=>({unit:{br:'測試分署',grp,post}});
  ok(WMK.text(u('甲山隊','乙水安檢所'))==='乙水安檢所'&&WMK.text(u('甲山隊','乙水安檢所'),true)==='乙水安檢所','浮水印：沒設定過＝開');
  ok(WMK.text(u('甲山隊','乙水安檢所'),false)==='','浮水印：關掉');ok(WMK.text({unit:{br:'',grp:'',post:''},code:'X-1'})===''&&WMK.text(null)==='','浮水印：沒填單位、沒有這一臺都不印');
  for(const [W,H] of [[4000,3000],[3000,4000],[4000,500],[320,240]])for(const n of [2,5,40]){const b=WMK.box(W,H,f=>f*n);ok(b.f>0&&b.x-b.f*n>=0&&b.f*n<=W*.6+1e-6&&b.x<W&&b.y<H&&b.y-b.f>0,`浮水印在照片裡：${W}×${H}、${n} 字`)}}

// 家具庫
const keys=new Set();for(const c of R.C){ok(!keys.has(c.k),'家具代號重複：'+c.k);keys.add(c.k);
  ok(c.w>0&&c.d>0,'尺寸需 >0：'+c.k);ok(R.CATS.includes(c.c),'類別不存在：'+c.k)}
ok(R.search('冷氣').length>=2,'搜尋「冷氣」要找到 2.8/5.0kW');
ok(R.search('','浴室').every(c=>c.c==='浴室'),'類別篩選');
ok(R.search('插座 防水').length===1,'多關鍵字 AND 搜尋');

// 用電：單一設備
let e=R.elec([{k:'ih'}]);let c=e.circuits[0];
ok(e.circuits.length===1&&c.v===220&&c.kind==='ded','IH 爐走 220V 專用迴路');
ok(near(c.I,3500/220,0.01)&&c.nfb===20&&c.wire==='2.0mm','IH 3500W：15.9A→×1.25=19.9A→NFB 20A、2.0mm');
ok(c.elcb,'廚房設備要漏電斷路器');
e=R.elec([{k:'wh'}]);ok(e.circuits[0].nfb===30&&e.circuits[0].wire==='5.5mm²','熱水器 4kW：18.2A→22.7A→NFB 30A、5.5mm²');
e=R.elec([{k:'ac'}]);ok(e.circuits[0].nfb===15,'2.8kW 冷氣耗電約 1kW：5.1A→NFB 15A');
// 一般插座分組：10 個 180W → 8 個上限 → 2 迴路
e=R.elec(Array.from({length:10},()=>({k:'out'})));ok(e.circuits.length===2&&e.circuits[0].items.length===8,'一般插座每迴路最多 8 個');
ok(e.circuits.every(x=>!x.elcb),'乾燥區插座不需 ELCB');
e=R.elec([{k:'out'},{k:'outW'}]);ok(e.circuits.length===2&&e.circuits.some(x=>x.elcb),'潮濕插座獨立分組並標 ELCB');
// 使用者指定迴路、覆寫瓦數
e=R.elec([{k:'out',circ:'A',watt:500},{k:'out',circ:'A',watt:500}]);ok(e.circuits.length===1&&e.circuits[0].W===1000,'手動指定同一迴路合併');
e=R.elec([{k:'out',watt:0}]);ok(e.circuits.length===0,'0W 不列入');
// 主開關與匯流排
e=R.elec(R.make('eoc').objs);ok(e.mainNfb>=30&&e.bus>=e.mainNfb,'匯流排額定 ≥ 主開關');
ok(e.dmdVA<=e.totVA+1e-6,'需量 ≤ 總量');
e=R.elec([{k:'wh'},{k:'oven'},{k:'ih'},{k:'dryer'},{k:'dish'},{k:'heatfan'},{k:'ac2'},{k:'ac2'},{k:'ac2'},{k:'wh'},{k:'wh'},{k:'wh'}]);
ok(e.notes.some(n=>n.includes('契約容量')),'主幹超過 100A 要提醒台電契約容量');

// 範本：每個物件中心都在房間內（門窗可在牆線上）
for(const t of R.TPL){const r=R.make(t.id);ok(r.W>=1200&&r.D>=1200,'房間尺寸：'+t.id);
  for(const o of r.objs){ok(R.byK[o.k],`範本 ${t.id} 用了不存在的家具 ${o.k}`);
    ok(o.x>=0&&o.x<=r.W&&o.y>=0&&o.y<=r.D,`範本 ${t.id} 的 ${o.k} 在房間外 (${o.x},${o.y})`)}}
const ids=new Set();for(const o of R.make('office').objs){ok(!ids.has(o.id),'物件 id 重複');ids.add(o.id)}

// 構想解析
let q=R.fromIdea('8人會議室 5x4米');ok(q.tpl==='meet'&&q.W===5000&&q.D===4000,'8人會議室 5x4米');
ok(q.objs.filter(o=>o.k==='mchair').length===8,'會議室 8 張椅');
q=R.fromIdea('中島廚房 4.5米乘4.2米');ok(q.tpl==='kitI'&&q.W===4500&&q.D===4200,'中島廚房 4.5米乘4.2米');
q=R.fromIdea('緊急應變中心 十二人');ok(q.tpl==='eoc'&&q.objs.filter(o=>o.k==='eocdesk').length===12,'應變中心 十二人 → 12 席');
q=R.fromIdea('開放式辦公室 20坪 16人');ok(q.tpl==='office'&&q.objs.filter(o=>o.k==='desk').length===16,'辦公室 16 人');
ok(R.parseIdea('20坪').W>0&&near(R.parseIdea('20坪').W*R.parseIdea('20坪').D/1e6,66.1,0.5),'20 坪 ≈ 66 m²');
q=R.fromIdea('乾濕分離浴室 長240 寬180公分');ok(q.tpl==='bath'&&q.W===2400,'浴室 長240 公分');
ok(R.parseIdea('L型廚房').tpl==='kitL'&&R.parseIdea('有浴缸的浴室').tpl==='bath2','L型廚房／浴缸');
ok(R.cnNum('二十')===20&&R.cnNum('十五')===15&&R.cnNum('八')===8,'中文數字');
ok(R.parseIdea('隨便').tpl==='blank','無法判斷時用空白房間');
for(const t of R.PROJ)for(const [ty,,pp] of t.items){ok(['slide','fixed','casement','louver','door','canopy','shaped','room','work'].includes(ty),'整案範本類型：'+ty);
  if(ty==='work'){const f=WK.find(pp.name);ok(f&&f.unit===pp.unit&&f.cat===pp.cat,`整案範本的工項在工項庫裡、類別與單位一致：${pp.name}`)}}
/* 裝修工項：工項庫完整、單位換算、尺寸優先、金額取整、匯入清理 */
{const names=new Set();let bad=0;for(const [c,l] of WK.LIB){ok(c&&l.length>0,'工項類別有內容：'+c);for(const [n,u] of l){if(!n||!WK.UM[u]||names.has(n))bad++;names.add(n)}}
  ok(!bad&&names.size>=70,`工項庫 ${names.size} 項：品名不重複、單位都在單位表裡`);ok(WK.CATS[WK.CATS.length-1]==='其他','類別最後是「其他」');
  const q=o=>WK.qty({unit:'式',a:0,b:0,n:0,...o});
  ok(q({unit:'坪',a:3305.8,b:1000})===1,'坪：330.58 × 100 公分＝1 坪');ok(q({unit:'m²',a:2500,b:2000})===5,'m²：2.5 × 2 公尺＝5 m²');
  ok(q({unit:'才',a:303,b:303})===1&&q({unit:'才',a:1800,b:1200})===23.53,'才：30.3 × 30.3 公分＝1 才（台尺見方）；180 × 120 公分＝23.53 才（跟門窗算法一樣）');ok(q({unit:'尺',a:2424.24})===8,'尺：242.4 公分＝8 台尺');ok(q({unit:'m',a:3500})===3.5,'m：350 公分＝3.5 m');
  ok(q({unit:'坪',a:3000,n:7.5})===7.5&&!WK.auto({unit:'坪',a:3000,b:0}),'坪只填一邊：不算尺寸，用手填的數量');
  ok(q({unit:'坪',a:3000,b:3000,n:99})===2.72,'坪兩邊都填：用尺寸算（取 2 位小數），忽略手填數量');ok(q({unit:'口',a:9999,b:9999,n:6})===6,'個數類單位不看尺寸');
  ok(WK.amount({unit:'坪',a:3000,b:3000,price:2800})===7616&&WK.amount({unit:'式',n:1,price:0})===0,'金額＝數量（2 位小數）× 單價，四捨五入到元');
  ok(q({unit:'式',n:-3})===0&&WK.amount({unit:'式',n:2,price:-50})===0,'負的數量、單價當 0');
  const c=WK.clean({cat:'<b>很長很長很長很長的類別</b>',name:'x'.repeat(99),spec:'y'.repeat(999),unit:'公斤',a:-5,b:'abc',n:1e9,price:'1e12',evil:'<img src=x>'});
  ok(c.cat.length===12&&c.name.length===40&&c.spec.length===300&&c.unit==='式'&&c.a===0&&c.b===0&&c.n===1e6&&c.price===1e8&&!('evil' in c),'匯入清理：字串限長、單位白名單、數字夾回範圍、不明欄位丟掉');
  ok(WK.clean(null).unit==='式'&&WK.clean({unit:'才',n:'2.456'}).n===2.46,'匯入清理：空資料給預設、數量 2 位小數')}
/* 算價錢：成本、自工、報價。數字都是編的 */
{const J=JSON.stringify,dc=o=>JSON.parse(J(o));let k=0;const id=()=>'u'+(++k),O=(...L)=>L.map(([w,h,q=1])=>({w:w*10,h:h*10,q})),win=(i,W,H,qty=1,loc='',type='slide')=>({id:i,type,loc,qty,p:{W:W*10,H:H*10}}),it=(i,type='work',loc='')=>({id:i,type,loc,qty:1,p:{}});
  /* 才數 */
  let bad=0;for(let a=1;a<9;a++)for(let b=1;b<9;b++){if(CT.cai(303*a,303*b,'c')!==a*b)bad++;if(CT.cai(303*a+1,303*b,'c')!==a*b+1)bad++}ok(!bad,'才數進到整數：剛好整除的不會多進一才，多 1 mm 就要進');
  ok(CT.cai(1000,1200,'c')===14&&CT.cai(1000,1200,'t')===13.1&&CT.cai(1000,1200,'x')===13.07,'才數：進到整數、小數 1 位、小數 2 位');
  /* 板子要幾片：一片一片放的作法拿來對答案 */
  const slow=(L,W,H)=>{const P=[];for(const o of L)for(let i=0;i<o.q;i++)P.push(o.w<=W&&o.h<=H?[o.w,o.h]:[o.h,o.w]);P.sort((a,b)=>b[1]-a[1]||b[0]-a[0]);const S=[];
    for(const [w,h] of P){let r=null;for(const s of S){r=s.r.find(x=>x[0]>=w);if(r)break}if(r){r[0]-=w;continue}let s=S.find(s=>s.h>=h);if(!s)S.push(s={h:H,r:[]});s.h-=h;s.r.push([W-w])}return S.length};
  {const r=RND(45);let t=0;bad=0;for(let n=0;n<1500;n++){const L=Array.from({length:1+r(6)},()=>({w:60+r(1300),h:60+r(2500),q:1+r(4)})),[W,H]=[[910,1830],[1220,2440],[1220,1220]][r(3)],q=CT.sheet(L,W,H),In=L.filter(o=>!q.no.includes(o)),all=In.reduce((a,o)=>a+o.q,0),area=In.reduce((a,o)=>a+o.w*o.h*o.q,0);
      if(q.no.some(o=>o.w<=W&&o.h<=H||o.h<=W&&o.w<=H)||In.some(o=>!(o.w<=W&&o.h<=H||o.h<=W&&o.w<=H)))bad++;if(q.n>all||q.n*W*H<area||In.length&&!q.n)bad++;
      /* 一排裡面有幾片要看先放在哪一排；一片一片放時是先找同一張裡的每一排，這裡是先找全部的排，兩邊只有一張時一定一樣 */if(In.length&&Math.min(slow(In,W,H),slow(In,H,W))===1!==(q.n===1))bad++;t+=q.n}ok(!bad&&t>1500,'板子片數：蓋不住的才列出來、不會比面積少、不會比洞多：'+bad)}
  ok(CT.sheet(O([100,120,3]),1220,2440).n===2&&CT.sheet(O([200,30],[230,30],[150,30]),1220,2440).n===1&&CT.sheet(O([200,45],[230,40],[150,40]),1220,2440).n===2,'一張可以裁兩片；長條的轉向疊在同一張，疊不下才第二張');
  ok(CT.sheet(O([50,50,999]),1220,2440).n===125&&CT.sheet(O([130,130]),1220,2440).no.length===1,'數量很多也算得完；太大的放不進去');
  {const L=[{w:1220,h:1830},{w:910,h:1220}],r=CT.share(O([80,110],[115,170,3]),L);ok(r.N.get(L[1])===1&&r.N.get(L[0])===3&&!r.left.length,'兩種大小：小的洞用小片、大的洞用大片');ok(CT.share(O([80,110],[300,90]),L).left.length===1,'哪一種都蓋不住的要說')}
  /* 三種大小一起用：長條放得進小片，但擠在大片剩下的地方就不用多買一片 */
  {const L=[[700,1830],[1220,1830],[1220,2440]].map(([w,h])=>({w,h})),r=CT.share(O([55,183],[118,183,2],[176,30],[230,32],[205,31]),L);ok(L.map(l=>r.N.get(l)).join()==='1,2,1','長條擠在同一張，不會多買小片：'+L.map(l=>r.N.get(l)));
    const q=CT.share(O([60,60],[60,62]),[{w:620,h:620},{w:1220,h:1220}].reverse());ok([...q.N.values()].join()==='2,0','兩片小的比一片大的省就用小的');ok([...CT.share(O([60,60,4]),[{w:900,h:900},{w:1220,h:1220}]).N.values()].join()==='0,1','四個小洞併到一張大的：要整種一起挪才會變少')}
  {const r=RND(50);bad=0;for(let n=0;n<300;n++){const L=Array.from({length:1+r(4)},()=>({w:400+r(900),h:700+r(1800)})),H=Array.from({length:1+r(7)},()=>({w:100+r(1200),h:100+r(2300),q:1+r(r(4)?3:20)})),x=CT.share(H,L),A=l=>CT.cai(l.w,l.h,'c'),tot=L.reduce((a,l)=>a+A(l)*x.N.get(l),0),In=H.filter(o=>!x.left.includes(o));
      /* 跟「每個洞各歸最小一片」比不可以更貴；每一種都蓋得住的話，也不可以比只用那一種貴 */let left=H,g=0;for(const l of [...L].sort((a,b)=>a.w*a.h-b.w*b.h)){const q=CT.sheet(left,l.w,l.h);g+=A(l)*q.n;left=q.no}
      if(tot>g||left.length!==x.left.length||In.reduce((a,o)=>a+o.w*o.h*o.q,0)>L.reduce((a,l)=>a+l.w*l.h*x.N.get(l),0))bad++}ok(!bad,'挪過以後不會更貴、面積一定夠：'+bad)}
  ok(J(CT.pick(O([80,110],[115,170,3]),[[910,1220],...CT.STD]))==='[[910,1220],[1220,1830]]'&&J(CT.pick(O([80,110,2],[115,170,3]),[[910,1220],...CT.STD]))==='[[1220,1830]]','照量到的洞挑大小：各挑最省的；兩個小的可以擠同一張時，全部用同一種反而省');
  /* 三個差不多的洞：91×183 要三片 57 才、122×183 兩片 50 才，一大一小只要 44 才 */ok(J(CT.pick(O([80,120,2],[85,120]),CT.STD))==='[[910,1830],[1220,1830]]','兩種搭著用比較省就搭著用：'+J(CT.pick(O([80,120,2],[85,120]),CT.STD)));ok(J(CT.pick(O([85,128,3]),CT.STD))==='[[910,1830]]','搭著用沒有比較省：一種就好');
  ok(J(CT.pick(O([200,30],[230,30],[150,30]),CT.STD))==='[[1220,2440]]'&&!CT.pick(O([300,300]),CT.STD).length&&!CT.pick([],CT.STD).length,'長條的擠在同一張比較省；都蓋不住、沒有洞就不挑');
  {const r=RND(46);bad=0;for(let n=0;n<400;n++){const L=Array.from({length:1+r(5)},()=>({w:100+r(1200),h:100+r(2300),q:1+r(3)})),Z=[...CT.STD,[600+r(600),900+r(900)]],P=CT.pick(L,Z),cost=Q=>{const A=Q.map(([w,h])=>({w,h})),x=CT.share(L,A);return [x.left.length,A.reduce((a,l)=>a+CT.cai(l.w,l.h,'c')*x.N.get(l),0)]},[l,c]=cost(P);
      for(let i=0;i<Z.length;i++)for(let j=i;j<Z.length;j++){const [l2,c2]=cost(i===j?[Z[i]]:[Z[i],Z[j]]);if(l>l2||l===l2&&c>c2)bad++}{const A=P.map(([w,h])=>({w,h})),x=CT.share(L,A);if(!A.every((l,i)=>x.N.get(l)>0&&(!i||CT.cai(l.w,l.h,'c')>=CT.cai(A[i-1].w,A[i-1].h,'c'))))bad++}if(l&&L.some(o=>!Z.every(z=>CT.sheet([o],z[0],z[1]).no.length)&&P.every(z=>CT.sheet([o],z[0],z[1]).no.length)))bad++}ok(!bad,'挑大小：不會比只用一種、兩種搭著用貴，蓋得住的洞一定有板子，沒有用不到的大小，小的排前面：'+bad)}
  /* 一筆一筆的成本 */
  const ln=(n,o)=>CT.line(id(),n,o),way=(L,o)=>CT.way(id,{L,...o});
  {const H=O([100,120,2],[90,110]),L=[ln('板子',{k:'c',w:910,h:1830,u:38}),ln('玻璃',{k:'c',r:'t',u:95}),ln('鋁料',{k:'q',q:2.5,un:'支',u:310}),ln('矽利康',{a:450}),ln('拆除自工',{a:800}),ln('油',{})],r=CT.calc(way(L),H),a=i=>r.A.get(L[i].id);
    /* 板子 910×1830＝18.14 → 19 才×38＝722；100×120 放不進 91 寬，直的橫的都不行，只有 90×110 放得下 */
    ok(a(0).c===19&&a(0).n===1&&a(0).amt===722&&r.short.length===1&&r.short[0].O.length===1,'板子：一片先算到整數再乘片數，蓋不住的洞列出來');
    ok(a(1).n===3&&a(1).amt===Math.round(13.1*95)*2+Math.round(10.8*95)&&a(1).c===37,'玻璃：照量到的每一塊算才數');ok(a(2).amt===775&&a(3).amt===450,'數量 × 單價、直接寫金額');
    ok(r.C===L.reduce((s,l)=>s+r.A.get(l.id).amt,0)&&r.own===800&&r.no===1,'加起來；另外算的自工、還沒填的有幾筆');
    L[0].q=4;ok(CT.calc(way(L),H).A.get(L[0].id).amt===722*4&&!CT.calc(way(L),H).short.length,'片數自己改過就照自己的，也不再提醒蓋不住');
    {const X=[ln('板子',{k:'c',w:910,h:1220,u:10,q:3}),ln('板子',{k:'c',w:1220,h:1830,u:10})],y=CT.calc(way(X),O([80,110],[115,170]));ok(y.A.get(X[0].id).n===3&&y.A.get(X[1].id).n===1,'一種自己填片數，另一種不會跟著變多')}
    {const X=[ln('板子',{k:'c',w:910,h:1830,u:10}),ln('板子',{k:'c',w:1220,h:1830,u:10})],y=CT.calc(way(X),O([80,120,2])),z=CT.calc(way([{...X[0],u:0},X[1]]),O([80,120,2]));ok(y.A.get(X[0].id).n===0&&y.A.get(X[1].id).n===1&&y.no===0&&z.no===1,'兩片可以裁在同一張：用不到的那種是 0 片，不算沒填；單價沒填的才算')}
    ok(CT.calc(way([ln('板子',{k:'c',w:910,h:1830,u:38})]),[]).A.values().next().value.n===1,'還沒有尺寸：先當一片');
    /* 名稱不一樣的各算各的（裡面一層、外面一層），同名的才一起分 */const X=[ln('內板',{k:'c',w:1220,h:2440,u:10}),ln('外板',{k:'c',w:1220,h:2440,u:10}),ln('外板',{k:'c',w:1220,h:1220,u:10})],y=CT.calc(way(X),H);ok(y.A.get(X[0].id).n===2&&y.A.get(X[1].id).n===0&&y.A.get(X[2].id).n===3,'內板、外板各算各的；同名的小片先挑：'+X.map(l=>y.A.get(l.id).n))}
  /* 自工與報價 */
  {const P=CT.price;ok(P({me:null,pr:null},5000)===null,'還沒填自工也沒有報價：沒有價錢，成本不可以當成報價');let q=P({me:3000,pr:null},5120);ok(q.pr===8120&&q.me===3000&&q.was===null&&q.fix==='me','先填自工：報價＝成本＋自工');
    q=P({me:3000,pr:8000},5120);ok(q.me===2880&&q.was===3000&&q.fix==='pr','報價湊成整數：自工倒算，記得原本想賺多少');ok(P({me:3000,pr:8000},5320).me===2680,'報價講定了，成本多了就從自工扣');ok(P({me:null,pr:5000},5120).me===-120&&P({me:0,pr:null},100).pr===100,'賠錢照實寫；自工填 0 也算填了');
    bad=0;const r=RND(47);for(let i=0;i<3000;i++){const T=1+r(400000),N=CT.near(T);if(N.some((v,j)=>v%10||v===T||v<=0||Math.abs(v-T)>T*.12||j&&v<=N[j-1]))bad++;if(T>=900&&!(N.some(v=>v<T)&&N.some(v=>v>T)))bad++}ok(!bad&&J(CT.near(8120))==='[8000,8100,8200,8500,9000]'&&J(CT.near(13000))==='[12000,12500,12900,13100,13500,14000]'&&J(CT.near(8123))==='[8000,8100,8120,8130,8200,8500,9000]'&&!CT.near(0).length&&!CT.near(-50).length,'湊整數的選項：有零頭的先列 10 的倍數；由小到大、都是整數、不會差太多：'+J(CT.near(8120)))}
  /* 哪些項目算在哪一處 */
  {const I=[win('a',100,120,2,'客廳'),win('b',90,110,1,'主臥'),it('c'),it('e','canopy','頂樓')],c=CT.start(id,I),M=()=>I.map(x=>CT.own(c,I).get(x.id)),s0=c.S[0].id;ok(M().every(v=>v===s0)&&CT.holes(c.S[0],I,CT.own(c,I)).length===2,'整場一起算：全部都在，有寬高的門窗才算洞');
    I.push(win('f',80,80,1,'廚房'));ok(M()[4]===s0,'只有一處：之後新增的項目自動算進來');CT.put(c,'c','');ok(M()[2]==='','使用者說不算的就不算');
    CT.keep(c,I);c.S.push(CT.place(id,'頂樓'));ok(M().join()===[s0,s0,'',s0,s0].join(),'多一處之前先記下來，原本的不會掉出去');I.push(win('g',70,70,1,'客廳'),win('h',70,70,1,'頂樓'),win('i',70,70,1,'車庫'));ok(M()[5]===s0&&M()[6]===c.S[1].id&&M()[7]===null,'好幾處：同一個位置、和那一處同名的自動歸位，認不出來的要問');CT.put(c,'i',c.S[1].id);CT.put(c,'c',s0);ok(M()[7]===c.S[1].id&&M()[2]===s0&&!c.out.length,'改放到別處：只會在一個地方');{const at=i=>[...c.S.map(s=>s.its),c.out].filter(L=>L.includes(i)).length;CT.put(c,'a',c.S[1].id);ok(at('a')===1&&M()[0]===c.S[1].id,'換一處：原本那一處的拿掉');CT.put(c,'a','');ok(at('a')===1&&M()[0]==='','哪裡都不算：每一處都拿掉');CT.put(c,'a',s0);ok(at('a')===1&&M()[0]===s0,'再放回來')}
    const d=CT.start(id,I,1);ok(d.S.length===new Set(I.map(x=>x.loc)).size&&I.every(x=>CT.own(d,I).get(x.id))&&d.S[0].n==='客廳'&&d.S[0].its.length===2,'照位置分開算：一個位置一處，每個項目剛好在一處')}
  /* 亂數：每一處 成本＋自工＝報價、整場是每一處加起來；給客人看的沒有成本 */
  ok(CT.start(id,[]).cut===0,'還沒打折');
  /* 一處叫什麼：沒有取名就用量的位置，位置不只一個就不要亂掛 */{const I=[win('a',80,120,1,'甲'),win('b',80,120,1,'甲')],c=CT.start(id,I),nm=(c,I)=>CT.sum(c,I).S.map(x=>x.n).join(),q=(c,I)=>{for(const s of c.S)s.V[0].pr=100;return CT.rows(c,I).S.map(s=>s.n).join()};
    ok(nm(c,I)==='甲'&&q(c,I)==='甲'&&c.S[0].n==='','都在同一個位置：用那個位置，不存起來');ok(nm(c,[...I,win('c',50,50,1,'乙')])==='整場'&&q(c,[...I,win('c',50,50,1,'乙')])==='門窗工程'&&nm(c,[...I,win('c',50,50,1,'')])==='整場','多了別的位置、有沒寫位置的：不可以還叫「甲」');c.S[0].n='自己取的';ok(nm(c,I)==='自己取的','自己取的名稱優先');c.S[0].n='';CT.keep(c,I);c.S.push(CT.place(id));ok(nm(c,I)==='甲,第 2 處'&&q(c,I)==='甲,第 2 處','多一處：第一處還是「甲」');ok(q(CT.start(id,[]),[])==='門窗工程','沒有量東西也沒有取名：門窗工程')}
  {const I=[win('a',80,120,1,'甲')],mk=(L,o)=>{const c=CT.start(id,I);c.S[0].V[0].L=L;c.S[0].V[0].me=1;return Object.assign(c.S[0],o)&&CT.rows(c,I).S[0].sp},B=[CT.line('x','板子',{k:'c',w:910,h:1830,u:1})],G=[CT.line('x','玻璃',{k:'c',u:1})];ok(mk([CT.line('x','花鐵',{a:1})])==='s'&&mk([CT.line('x','窗',{a:1})])==='f'&&mk([])==='f'&&mk([...G,...B])==='s'&&mk([CT.line('x','紗窗',{a:1}),CT.line('y','玻璃回收',{a:1}),CT.line('z','拆舊窗',{a:1})])==='s','成本裡真的有窗或玻璃才寫規格');ok(mk(B)==='s'&&mk(G)==='f'&&mk(B,{sp:'f'})==='f'&&mk(G,{sp:'n'})==='n'&&mk(G,{sp:'toString'})==='f','換板子：報價單只寫尺寸，不照量尺寸用的窗寫玻璃；自己選過就照選的');const c=CT.start(id,I);c.S[0].sp='n';ok(CT.clean(c,I,id).S[0].sp==='n'&&!('sp' in CT.clean(CT.start(id,I),I,id).S[0]),'選過的存得回來')}
  const mk=r=>{const I=Array.from({length:r(6)},(_,i)=>r(4)?win('w'+i,40+r(200),40+r(200),1+r(3),['客廳','主臥',''][r(3)]):it('w'+i)),c=CT.start(id,I,r(2));if(!c.S.length)c.S.push(CT.place(id));for(let i=r(3);i--;)c.S.push(CT.place(id,'第'+r(9)+'間'));
    for(const s of c.S){s.O=Array.from({length:r(3)},()=>({id:id(),w:r(2000),h:r(2000),q:1+r(4)}));s.V=Array.from({length:1+r(3)},()=>way(Array.from({length:r(6)},()=>ln(['板子','玻璃','祕密型號','自工（另外算的）'][r(4)],{k:'acq'[r(3)],a:r(3)*777,w:r(2)*r(1500),h:r(2)*r(2500),r:'ctx'[r(3)],u:r(90),q:r(2)?null:r(7),t:'進貨商甲'})),{me:r(2)?null:r(9000),pr:r(3)?null:r(30000),n:r(2)?'':'做法'+r(5)}));s.on=s.V[r(s.V.length)].id}c.alt=!!r(2);c.cut=r(3)*500;return {I,c}};
  {const r=RND(48);bad=0;let leak=0,priced=0;for(let n=0;n<1500;n++){const {I,c}=mk(r),T=CT.sum(c,I),U=T.S.filter(x=>x.used),q=CT.rows(c,I);
      for(const x of U)if(x.P){priced++;if(x.on.C+x.P.me!==x.P.pr)bad++}if(T.pr!==U.reduce((a,x)=>a+(x.P?x.P.pr:0),0)||T.C!==U.reduce((a,x)=>a+x.on.C,0)||T.todo.length!==U.filter(x=>!x.P).length)bad++;if(!T.todo.length&&T.C+T.me!==T.pr)bad++;
      if(q.cut!==c.cut||T.cut!==c.cut||q.S.length!==U.length||q.S.some((s,i)=>s.pr!==(U[i].P?U[i].P.pr:null)))bad++;if([...q.S.flatMap(s=>s.its),...q.rest].length!==I.length)bad++;
      if(/祕密|自工|進貨商|板子|玻璃|"(me|C|L|V|own|A)"/.test(J(q.S.map(s=>({...s,its:[]})))))leak++;if(!c.alt&&q.S.some(s=>s.alt.length||s.v))leak++}
    ok(!bad&&priced>500,'成本＋自工＝報價、整場加得起來、每個項目剛好列一次：'+bad);ok(!leak,'給客人看的資料裡沒有成本的名稱、自工、進貨商：'+leak)}
  /* 加一種成本 */
  {const H=O([80,110],[115,170,3]);let L=CT.add('板子',H,null,id);ok(L.length===2&&L.every(l=>l.k==='c'&&l.w&&l.q===null&&l.r==='c'&&!l.z)&&L[0].id!==L[1].id,'加板子：要兩種大小就是兩筆');
    L=CT.add('玻璃',H,null,id);ok(L.length===1&&L[0].k==='c'&&!L[0].w&&L[0].r==='t','加玻璃：照量到的每一塊');ok(CT.add('鋁料',H,null,id)[0].un==='支'&&CT.add('自己取的名字',H,null,id)[0].k==='a','數量 × 單價的有單位；沒看過的名稱先寫金額');
    const m=CT.memo({...L[0],w:700,h:1100,u:41,r:'x'},CT.memo({...L[0],w:800,h:1200,u:40},null));ok(J(m.s)==='[[700,1100],[800,1200]]'&&m.u===41&&!m.o,'記住用過的大小，最近的在前面');L=CT.add('板子',[],m,id);ok(L.length===1&&L[0].w===700&&L[0].u===41&&L[0].r==='x'&&L[0].z===1,'還沒有尺寸：用上次的大小、上次的單價，並註明還沒看過');
    ok(CT.add('玻璃',H,CT.memo({...CT.line('x','玻璃',{k:'c',u:95,r:'c'})},null),id)[0].w===0,'上次照量到的算，這次也是');
    {const A=[CT.line('a','板子',{k:'c',w:750,h:1400,u:40,q:9}),CT.line('b','矽利康',{a:450,t:'進貨商甲'}),CT.line('c','板子',{k:'c',w:1220,h:1830,u:40}),CT.line('d','玻璃',{k:'c',u:90})],B=CT.like(A,O([70,130,2]),id),E=CT.like(A,[],id);
      ok(B.length===3&&B[0].w===750&&B[0].q===null&&B[0].u===40&&B[1].a===450&&B[1].t==='進貨商甲'&&!B[2].w&&B.every(l=>l.z===1)&&!B.some(l=>A.some(a=>a.id===l.id))&&A[0].q===9,'照抄別處：價錢、備註照抄，板子照這裡的洞重新挑大小、重算片數');ok(E.length===4&&E[0].q===9,'這裡還沒有尺寸：整份照抄');ok(CT.like([A[0]],O([300,300]),id)[0].w===750,'都蓋不住：大小照原本的，畫面會提醒')}
    {const B=(i,u,n='板子')=>CT.line(i,n,{k:'c',w:910,h:1830,u}),L=[B('a',40),B('b',40),B('c',0),B('d',45),B('e',40,'玻璃'),CT.line('f','板子',{a:40})],m=i=>CT.mates(L,L[i]).map(l=>l.id).join('');ok(m(0)==='bc'&&m(1)==='c'&&m(2)===''&&m(3)==='c'&&m(4)===''&&m(5)==='','同名的板子單價一起改：還沒填的都跟、後面同價的跟；改後面的不會動到前面')}
    {const I=[win('a',100,120,1,'客廳'),win('b',90,110,1,'主臥')],c=CT.start(id,I,1),s=c.S[1].id;CT.drop(c,I,s);ok(c.S.length===1&&CT.own(c,I).get('a')===c.S[0].id&&CT.own(c,I).get('b')==='','刪掉一處：那裡的窗不會跑到剩下的那一處')}ok(CT.PRE.flatMap(g=>g[1]).every(x=>'abgq'.includes(x[1]))&&CT.SET.every(g=>g[1].every(n=>CT.PRE.some(p=>p[1].some(x=>x[0]===n)))),'一次加好幾筆的，選單裡都有')}
  /* 匯入、複製、舊資料 */
  {const r=RND(49);bad=0;const junk=()=>[null,undefined,NaN,'',' ','<img src=x onerror=1>',-5,1e99,'1e5',[],{},[[1]],true,'__proto__','constructor'][r(15)],mess=o=>{for(const q in o)if(!r(4))o[q]=junk();else if(o[q]&&typeof o[q]==='object')mess(o[q]);return o};
    for(let n=0;n<1500;n++){const {I,c}=mk(r),a=CT.clean(dc(c),I,id);if(J(CT.sum(a,I).S.map(x=>x.P))!==J(CT.sum(c,I).S.map(x=>x.P)))bad++;if(J(CT.clean(dc(a),I,id))!==J(a))bad++;
      const x=CT.clean(mess(dc(c)),I,id);if(!x)continue;const T=CT.sum(x,I),ids=[];for(const s of x.S){ids.push(s.id,...s.O.map(o=>o.id));for(const v of s.V){ids.push(v.id,...v.L.map(l=>l.id));if(v.L.some(l=>!'acq'.includes(l.k)||!'ctx'.includes(l.r)||typeof l.n!=='string'||!Number.isFinite(l.a+l.w+l.h+l.u)))bad++}if(!s.V.some(v=>v.id===s.on))bad++}
      if(ids.some(i=>!/^[\w-]{1,40}$/.test(i))||new Set(ids).size!==ids.length||![T.C,T.pr,T.me].every(Number.isFinite)||!(x.cut>=0))bad++;const its=x.S.flatMap(s=>s.its).concat(x.out);if(new Set(its).size!==its.length||its.some(i=>!I.some(q=>q.id===i)))bad++}
    ok(!bad,'匯入清洗：好的資料一毛都不變、再洗一次也一樣，亂七八糟的洗完算得出來、id 不重複：'+bad);ok(CT.clean(null,[],id)===null&&CT.clean({S:'x'},[],id)===null&&CT.clean({S:[]},[],id)===null,'不是成本資料：當成沒有');
    const I=[win('a',100,120,1,'客廳'),win('b',90,110)],c=CT.start(id,I);CT.put(c,'a',c.S[0].id);CT.put(c,'b','');const p={id:'p',name:'王先生',photos:[],items:I.map(x=>({...x,renders:[]})),cost:c},q=PJ.copy(p,{uid:id,photos:new Map()});ok(q.cost.S[0].its[0]===q.items[0].id&&q.cost.out[0]===q.items[1].id&&p.cost.S[0].its[0]==='a','複製案場：成本跟著換成新項目，原本的不動');
    const m=CT.memos({'板子':{k:'c',u:'40.126',s:[[910,1830],[910,1830],['x',1],[5,5]],r:'zz',o:1},constructor:{k:'a'},x:5,'玻璃':{k:'toString',a:-3}});ok(Object.keys(m).join()==='板子,玻璃'&&m['板子'].u===40.13&&J(m['板子'].s)==='[[910,1830]]'&&m['板子'].r==='c'&&m['玻璃'].k==='a'&&m['玻璃'].a===0,'記住的價錢也要清洗');
    ok(Object.keys(CT.memos(Object.fromEntries(Array.from({length:200},(_,i)=>['名'+i,{k:'a',a:i}])))).length===80,'最多記 80 種')}}

// AI 渲染提示詞
for(const c of R.C)ok(c.k in RD.EN,'家具缺英文名：'+c.k);
for(const t of R.TPL)ok(t.id in RD.TPL_EN,'範本缺英文名：'+t.id);
let pr=RD.compose({zh:'8 人會議室',en:'a meeting room',style:'nordic',light:'dusk',view:'eye',tool:'chatgpt',ref:'3d'});
ok(pr.text.includes('北歐')&&pr.text.includes('黃昏暖光')&&pr.text.includes('3D 截圖')&&pr.text.includes('8 人會議室'),'ChatGPT 中文提示詞含風格、光線、參考圖、內容');
pr=RD.compose({zh:'x',en:'a kitchen',style:'modern',tool:'gemini',ref:'none',lang:'en'});ok(/^Create a photorealistic/.test(pr.text)&&!pr.text.includes('screenshot'),'英文版、不附圖時不提截圖');
pr=RD.compose({en:'a bathroom',tool:'mj',ref:'3d'});ok(pr.text.includes('--ar 16:9')&&pr.text.includes('--iw')&&pr.text.includes('a bathroom'),'Midjourney 參數與參考圖權重');
pr=RD.compose({en:'an office',tool:'sd',ref:'3d'});ok(pr.neg.includes('watermark')&&pr.tip.includes('ControlNet'),'SD 有負面提示詞與 ControlNet 提示');
pr=RD.compose({zh:'採光罩',en:'a canopy',tool:'chatgpt',ref:'photo',kind:'exterior'});ok(pr.text.includes('建築外觀')&&pr.text.includes('現場照片'),'外觀＋現場照片版');
ok(RD.compose({en:'x',style:'不存在',tool:'不存在'}).text.length>0,'未知選項退回預設');
ok(RD.glassEn('5mm 霧面玻璃')==='frosted glass'&&RD.glassEn('')==='','玻璃英文');

// 整層平面：房間偵測
const base={FW:11000,FD:8200,ext:200,int:120,RH:2800,walls:[],openings:[],labels:[],objs:[]};
let rr=FL.rooms(base);ok(rr.regs.length===1&&near(rr.regs[0].area,10800*8000,1),'空白外框＝1 個空間（中心線面積）');
let pl={...base,walls:[{id:'h',x1:100,y1:4000,x2:10900,y2:4000}]};ok(FL.rooms(pl).regs.length===2,'一道貫穿牆分成 2 間');
pl={...base,walls:[{id:'h',x1:100,y1:4000,x2:6000,y2:4000}]};ok(FL.rooms(pl).regs.length===1,'沒接到牆的半截牆不分間');
pl={...base,walls:[{id:'h',x1:100,y1:4000,x2:10900,y2:4000},{id:'v',x1:5000,y1:100,x2:5000,y2:4000}]};ok(FL.rooms(pl).regs.length===3,'T 字牆分成 3 間');
pl={...base,walls:[{id:'h',x1:100,y1:4000,x2:10900,y2:4000,virt:true}],labels:[{id:'a',name:'客廳',type:'living',x:3000,y:2000},{id:'b',name:'餐廳',type:'dining',x:8000,y:6000}]};
rr=FL.rooms(pl);ok(rr.regs.length===2&&rr.labs.every(l=>l.reg>=0),'虛擬分區線也分區、標籤落在區內');
pl={...base,labels:[{id:'a',name:'客廳',type:'living',x:2000,y:4000},{id:'b',name:'餐廳',type:'dining',x:9000,y:4000}],walls:[{id:'v',x1:5500,y1:3000,x2:5500,y2:5000}]};
rr=FL.rooms(pl);ok(near(rr.labs[0].area+rr.labs[1].area,rr.regs[0].area,1)&&rr.labs[0].area>0&&rr.labs[1].area>0,'同區多房名：面積分給最近的房名、總和不變');
pl={...base,labels:[{id:'a',name:'客廳',type:'living',x:2750,y:4100},{id:'b',name:'餐廳',type:'dining',x:8250,y:4100}]};rr=FL.rooms(pl);
ok(Math.abs(rr.labs[0].area-rr.labs[1].area)<0.6e6,`同區兩房名對稱擺放時面積各半（${(rr.labs[0].area/1e6).toFixed(1)}／${(rr.labs[1].area/1e6).toFixed(1)} m²）——大格子要細分，不能整格判給一邊`);
// 門窗幾何
pl={...base,openings:[{id:'o',k:'door',wall:'S',s:99999,w:1000}]};let og=FL.opGeom(pl,pl.openings[0]);ok(og&&near(og.s,10800-500,1),'門位置超出牆長會夾回牆內');
let nw=FL.nearestWall(base,5000,8000);ok(nw&&nw.w.id==='S'&&near(nw.d,100,1),'找最近的牆（南牆）');
pl={...base,walls:[{id:'h',x1:100,y1:4000,x2:10900,y2:4000}],openings:[{id:'d',k:'door',wall:'h',s:3000,w:900,h:2100},{id:'w',k:'win',wall:'N',s:5000,w:1500,h:1200,sill:900}]};
let pcs=FL.wallPieces(pl);const fullLen=id=>pcs.filter(p=>p.wall===id&&p.full).reduce((a,p)=>a+(p.x1-p.x0),0);
ok(near(fullLen('h'),10800-900,1)&&pcs.some(p=>p.wall==='h'&&!p.full&&p.z0===2100),'內牆扣門洞、門上補牆');
ok(near(fullLen('N'),11000-1500,1)&&pcs.filter(p=>p.wall==='N'&&!p.full).length===2,'外牆扣窗洞、窗下窗上各補一塊');
// 連通檢查
pl={...base,walls:[{id:'h',x1:100,y1:4000,x2:10900,y2:4000}],labels:[{id:'a',name:'臥室',type:'bed',x:3000,y:2000}],openings:[{id:'e',k:'door',wall:'S',s:2000,w:1000,side:-1,entry:true}]};
let ck=FL.check(pl);ok(ck.warn.some(w=>w.includes('沒有門'))&&ck.warn.some(w=>w.includes('沒有對外窗')),'沒門、沒窗的房間會被抓出來');
pl.openings.push({id:'d',k:'door',wall:'h',s:3000,w:900,side:1},{id:'w',k:'win',wall:'N',s:3000,w:1500,h:1200,sill:900});ck=FL.check(pl);
ok(!ck.warn.length,'補上門和窗後沒有警告：'+ck.warn.join('；'));
ok(FL.check(base).warn.some(w=>w.includes('大門')),'沒有入口會提醒');
// 4 個方案
const boxOf=o=>{const c=R.byK[o.k],w=+o.w||c.w,d=+o.d||c.d;return o.r%180===0?[o.x-w/2,o.y-d/2,o.x+w/2,o.y+d/2]:[o.x-d/2,o.y-w/2,o.x+d/2,o.y+w/2]};
const solidObj=o=>{const c=R.byK[o.k];return !c.top&&!['glass','glassS'].includes(c.s)};
function planOK(P,tag){const plans=FL.gen(P);ok(plans.length>=1,tag+' 至少產生 1 個方案');
  for(const pp of plans){const p=pp.plan,b=FL.bounds(p),T=`${tag}/${pp.id}`;
    ok(p.FW===P.FW&&p.FD===P.FD,T+' 外框尺寸不變');
    ok(p.walls.every(w=>w.x1>=b.x0-1&&w.x2<=b.x1+1&&w.y1>=b.y0-1&&w.y2<=b.y1+1&&(w.x1===w.x2||w.y1===w.y2)),T+' 牆都在外框內且水平／垂直');
    ok(p.openings.every(o=>{const g=FL.opGeom(p,o);return g&&o.s>=o.w/2-1&&o.s<=g.L-o.w/2+1}),T+' 門窗都掛在牆上');
    ok(p.openings.filter(o=>o.entry).length===1,T+' 恰好 1 個入口');
    const ws=pp.warn.filter(w=>w.includes('沒有門')||w.includes('大門'));ok(!ws.length,T+' 每個房間都走得到：'+ws.join('；'));
    ok(pp.id==='S'||pp.sum.beds===P.beds,T+` 臥室數 ${pp.sum.beds}/${P.beds}`);
    ok(pp.sum.baths>=1&&pp.sum.baths<=P.baths,T+` 衛浴數 ${pp.sum.baths}`);
    ok(p.objs.every(o=>R.byK[o.k]&&o.x>=0&&o.x<=p.FW&&o.y>=0&&o.y<=p.FD),T+' 家具都在外框內');
    const fl=p.objs.filter(solidObj).map(boxOf);let ov=0;for(let i=0;i<fl.length;i++)for(let j=i+1;j<fl.length;j++){const a=fl[i],c=fl[j];if(a[0]<c[2]-2&&a[2]>c[0]+2&&a[1]<c[3]-2&&a[3]>c[1]+2)ov++}
    ok(ov===0,T+` 落地家具互不重疊（重疊 ${ov} 組）`);
    const ids=new Set();for(const x of [...p.walls,...p.openings,...p.labels,...p.objs]){ok(!ids.has(x.id),T+' id 重複');ids.add(x.id)}}
  return plans}
let pls=planOK({FW:11000,FD:8200,beds:3,baths:2,entry:'S',kitchen:'closed'},'三房兩衛');ok(pls.length===4,'標準尺寸給 4 個方案');
ok(pls.every(p=>p.id!=='S'),'標準尺寸不會退回小坪數格局');
for(const [P,n] of [[{FW:11000,FD:8200,beds:3,baths:2,entry:'E',kitchen:'open'},4],[{FW:11000,FD:8200,beds:3,baths:2,entry:'W',kitchen:'closed'},4],
  [{FW:9000,FD:7500,beds:2,baths:1,entry:'S',kitchen:'open'},4],[{FW:9000,FD:7500,beds:2,baths:1,entry:'S',kitchen:'closed'},4],[{FW:12000,FD:9000,beds:3,baths:2,entry:'N',kitchen:'closed'},4]]){
  const r=FL.gen(P);ok(r.length>=n&&r.every(p=>p.id!=='S'),`${JSON.stringify(P)} 要有 ${n} 個正常方案（實際 ${r.map(p=>p.id).join(',')}）`)}
ok(new Set(pls.map(p=>p.id)).size===4,'4 個方案各不相同');
// 廚房偏好與主臥大小：選「獨立廚房」卻放不下時，方案名稱要明講改開放式；符合偏好的非鏡射方案排前面
{const area=(pl,t)=>pl.sum.list.filter(r=>r.type===t).map(r=>r.m2);
  ok(pls.every(p=>/開放廚房/.test(p.name)===!!p.note),'改開放廚房的方案名稱與說明一致');
  const fi=pls.findIndex(p=>p.note);ok(fi<0||pls.slice(fi).every(p=>p.note||/′/.test(p.id)),'符合「獨立廚房」的方案排在改開放式的前面');
  ok(pls.some(p=>!p.note),'獨立廚房至少有一個方案做得到');
  for(const P of [{FW:11000,FD:8200,beds:3,baths:2,entry:'S',kitchen:'open'},{FW:12000,FD:9000,beds:3,baths:2,entry:'S',kitchen:'closed'},{FW:11000,FD:8200,beds:3,baths:2,entry:'E',kitchen:'open'}])
    for(const pl of FL.gen(P)){const mA=area(pl,'master')[0],bA=area(pl,'bed');ok(mA>0&&bA.every(a=>mA>=a-0.05),`${pl.id} 主臥（${mA&&mA.toFixed(1)} m²）不小於次臥（${bA.map(a=>a.toFixed(1)).join('/')}）`)}
  ok(FL.gen({FW:11000,FD:8200,beds:3,baths:2,entry:'S',kitchen:'open'}).every(p=>!p.note),'選開放式廚房時不會出現改廚房說明')}
for(const e of ['N','E','W'])planOK({FW:11000,FD:8200,beds:3,baths:2,entry:e,kitchen:'open'},'入口'+e);
planOK({FW:9000,FD:7500,beds:2,baths:1,entry:'S',kitchen:'open'},'兩房一衛');
planOK({FW:13000,FD:10000,beds:4,baths:2,entry:'S',kitchen:'closed'},'四房');
planOK({FW:5000,FD:6000,beds:1,baths:1,entry:'S',kitchen:'open'},'小套房');
const it2=FL.toItems(pls[0].plan);ok(it2.length===pls[0].plan.openings.length&&it2.some(x=>x.type==='door'&&x.loc==='入口玄關')&&it2.filter(x=>x.type==='slide').every(x=>x.p.W>=500&&x.p.H>=600),'門窗轉丈量項目');
{const pp=JSON.parse(JSON.stringify(pls[0].plan));let okAll=true;for(const l of pp.labels){const n=FL.furnishRoom(pp,l.id);if(n<0)okAll=false}
  ok(okAll&&pp.objs.every(o=>o.x>=0&&o.x<=pp.FW&&o.y>=0&&o.y<=pp.FD),'每個房間都能重新自動擺家具');
  const bed=pp.labels.find(l=>l.type==='master');const R0=FL.rooms(pp),reg=R0.labs.find(l=>l.id===bed.id).reg;ok(pp.objs.some(o=>R0.at(o.x,o.y)===reg&&/^bed/.test(o.k)),'主臥重新擺家具後有床');
  ok(FL.furnishRoom(pp,'不存在')===-1,'找不到房間回傳 -1')}
let pi=FL.parseIdea('三房兩廳兩衛 11x8.2米 入口在南邊 開放式廚房',{});ok(pi.beds===3&&pi.baths===2&&pi.FW===11000&&pi.FD===8200&&pi.entry==='S'&&pi.kitchen==='open','需求文字解析：'+JSON.stringify(pi));
ok(FL.parseIdea('2房1衛 大門朝東',{}).entry==='E'&&FL.parseIdea('2房1衛',{}).beds===2,'房數與東側入口');

// 繞一圈丈量：閉合、誤差分配、轉角檢查、方位、凹口（非室內）、門窗掛牆
{const R4=(a,b)=>({first:'S',walls:[{len:a,turn:'R'},{len:b,turn:'R'},{len:a,turn:'R'},{len:b,turn:'R'}]});let S=FL.survey(R4(5000,4000));
  ok(S.ok&&S.W===5000&&S.D===4000&&near(S.area,20e6,1),'矩形 5×4m 繞一圈');ok(S.pts[0][1]===4000&&S.pts[1][1]===4000,'第一面牆畫在下方（南）');
  let q=R4(5000,4000);q.walls[3].len=null;S=FL.survey(q);ok(S.ok&&S.autoLen===4000&&S.D===4000,'最後一面牆留白自動算');
  q=R4(5000,4000);q.walls[3].len=null;q.autoLast=false;ok(!FL.survey(q).ok,'關掉自動算時最後一面也要填');
  q=R4(5000,4000);q.walls[1].len=null;S=FL.survey(q);ok(!S.ok&&S.err.includes('第 2 面'),'中間的牆沒填長度會指出是第幾面');
  q=R4(5000,4000);q.walls[2].len=5030;S=FL.survey(q);ok(S.ok&&S.warn.some(w=>w.includes('閉合差'))&&S.W>5000&&S.W<5030&&S.pts.every(p=>p.every(Number.isInteger)),'閉合差 3 公分依比例分配、座標取整數');
  q=R4(5000,4000);q.walls[1].turn='L';S=FL.survey(q);ok(!S.ok&&S.err.includes('轉角'),'轉角選錯會被抓出來');
  q=R4(5000,4000);q.walls[2].len=6500;S=FL.survey(q);ok(!S.ok&&S.err.includes('沒有繞回'),'長度差太多會提醒');
  ok(!FL.survey({walls:[{len:1000},{len:1000},{len:1000}]}).ok&&!FL.survey(null).ok,'少於 4 面牆、空資料都不會當掉');
  S=FL.survey({first:'S',walls:[5000,4000,5000,4000].map(l=>({len:l,turn:'L'}))});ok(S.ok&&S.W===5000&&S.D===4000&&!S.cw,'往左繞（逆時針）也能算');
  for(const [f,w,h,y] of [['N',5000,4000,0],['E',4000,5000,null],['W',4000,5000,null]]){q=R4(5000,4000);q.first=f;S=FL.survey(q);ok(S.ok&&S.W===w&&S.D===h&&(y==null||S.pts[0][1]===y),'第一面牆在 '+f)}
  S=FL.survey({first:'S',autoLast:true,walls:[[4000,'R'],[3000,'R'],[5000,'L'],[4000,'R'],[1000,'R'],[1000,'R'],[3000,'L'],[null,'R']].map(([len,turn])=>({len,turn}))});ok(!S.ok&&S.err.includes('交叉'),'形狀打結（牆交叉）會被抓出來');
  const Lsv={first:'S',walls:[{len:10000,turn:'R',ops:[{k:'win',from:1000,w:1500,h:1200,sill:900}]},{len:8000,turn:'R',ops:[{k:'win',from:2000,w:1200,sill:''}]},{len:6000,turn:'R'},{len:3000,turn:'L'},
    {len:4000,turn:'R',ops:[{k:'door',from:500,w:900,entry:true},{k:'door',from:2000,w:900,entry:true}]},{len:5000,turn:'R'}]};
  const r=FL.fromSurvey(Lsv,{ext:200,int:120,RH:2800}),P=r.plan;
  ok(!r.err&&P.FW===10400&&P.FD===8400,'L 形：外框＝外接矩形＋兩倍外牆厚');
  ok(r.notch===2&&P.walls.every(w=>w.outer&&w.t===200)&&P.walls.some(w=>w.x1===6300&&w.y1===100&&w.y2===3200)&&P.walls.some(w=>w.y1===3100&&w.x1===6200&&w.x2===10300),'L 形：兩道凹口牆往外偏半個牆厚、凸角延長接上外牆中心線');
  ok(r.voids===1&&P.labels.filter(l=>l.type==='void').length===1&&P.labels.some(l=>l.name==='室內'&&l.type==='other'),'凹口標成「非室內」，其餘是一個室內空間');
  const sm=FL.summary(P);ok(near(sm.tot,71.64,0.01)&&sm.list.length===1,`非室內不計坪（${sm.tot.toFixed(2)} m²）`);
  ok(!FL.check(P).warn.length,'丈量出來的外框沒有格局警告：'+FL.check(P).warn.join('；'));
  const ops=P.openings;ok(ops.length===4&&ops.some(o=>o.wall==='S'&&o.s===8350&&o.w===1500)&&ops.some(o=>o.wall==='W'&&o.s===5500&&o.sill===900),'門窗依「距起點牆角」掛到正確的牆與位置（窗台留白用預設 90 公分）');
  const dr=ops.filter(o=>o.k==='door');ok(dr.length===2&&dr.filter(o=>o.entry).length===1&&dr[0].side===1&&P.walls.some(w=>w.id===dr[0].wall),'凹口牆上的大門往室內開、大門只會有一個');
  const pcs=FL.wallPieces(P);ok(Math.max(...pcs.filter(q=>q.wall==='N').map(q=>q.x1))===6400&&Math.min(...pcs.filter(q=>q.wall==='E').map(q=>q.y0))===3000,'外框貼著非室內的那段牆不蓋，退到凹口牆外緣');
  ok(pcs.filter(q=>P.walls.some(w=>w.id===q.wall)).every(q=>q.ext),'凹口牆照外牆畫（外牆顏色與剖面線）');
  const sp=FL.extSpans(P);ok(JSON.stringify(sp.N)==='[[100,6400]]'&&JSON.stringify(sp.E)==='[[3000,8300]]'&&JSON.stringify(sp.S)==='[[100,10300]]'&&JSON.stringify(sp.W)==='[[100,8300]]','外牆實際有蓋的區段：貼著非室內的那段不算');
  const cv=(x1,y1,x2,y2,q=P)=>FL.covered(q,{id:'t',x1,y1,x2,y2});
  ok(cv(10300,4000,10300,8000)&&cv(10250,4000,10250,8000),'整條疊在外牆上的內牆：判定重複');
  ok(!cv(10300,500,10300,2500)&&!cv(10300,2000,10300,6000),'外牆沒蓋到的地方（非室內邊）可以畫牆，只疊到一部分也可以');
  ok(!cv(5000,4000,5000,8000)&&!cv(9000,5000,10300,5000),'室內的內牆、垂直接到外牆的內牆不受影響');
  /* 方向鍵微調 */
  {const N=JSON.parse(JSON.stringify(P));N.objs=[{id:'o',k:'sofa3',x:50,y:3000}];N.walls.push({id:'h',x1:2000,y1:5000,x2:4000,y2:5000});N.openings.push({id:'d',k:'door',wall:'h',s:1000,w:900,h:2100});const g=(k,id,dx,dy)=>FL.nudge(N,k,id,dx,dy),w=()=>N.walls.find(x=>x.id==='h'),od=()=>N.openings.find(x=>x.id==='d');
    ok(g('obj','o',50,0)===''&&N.objs[0].x===100&&g('obj','o',-500,0)===''&&N.objs[0].x===0&&/到邊/.test(g('obj','o',-50,0)),'微調家具：一格一格移、到外框就停並說明');
    ok(g('wall','h',0,-100)===''&&w().y1===4900&&w().y2===4900&&g('wall','h',100,0)===''&&w().x1===2100&&w().x2===4100&&od().s===1000,'微調內牆：整道平移、長度不變、牆上的門跟著走');
    ok(g('wall','h',90000,0)===''&&w().x2===10300&&w().x2-w().x1===2000&&/到邊/.test(g('wall','h',100,0)),'內牆推到外框就停，長度不會被壓短');
    ok(g('op','d',50,0)===''&&od().s===1050&&/← →/.test(g('op','d',0,50))&&od().s===1050&&g('op','d',-9000,0)===''&&od().s===450,'微調門窗：只能沿著牆、不超出牆端');
    ok(/鎖定/.test(g('wall','E',100,0))&&N.FW===10400,'外牆鎖定時不能移');N.lockExt=false;ok(g('wall','E',100,0)===''&&N.FW===10500&&/左右/.test(g('wall','E',0,100))&&/基準線/.test(g('wall','N',0,100)),'解除鎖定：東牆改外框寬，北牆是基準線');
    ok(/找不到/.test(g('obj','沒有',10,0))&&/找不到/.test(g('op','沒有',10,0))&&/找不到/.test(g('wall','沒有',10,0)),'找不到的東西回傳原因、不會當掉');}
  const P2={...P,walls:[...P.walls,{id:'a',x1:2000,y1:5000,x2:4000,y2:5000},{id:'v',x1:2000,y1:6000,x2:4000,y2:6000,virt:true}]};
  ok(cv(2500,5000,3500,5000,P2)&&!cv(2500,5000,4500,5000,P2)&&!cv(2500,6000,3500,6000,P2),'疊在內牆上算重複；超出去或只疊在分區線上不算');
  ok(FL.toItems(P).every(x=>!x.loc.includes('非室內'))&&FL.toItems(P).some(x=>x.loc==='入口玄關'),'門窗轉丈量項目時位置不會寫成「非室內」');
  const rr=FL.fromSurvey(R4(3000,2500),{ext:150});ok(!rr.err&&rr.plan.FW===3300&&rr.plan.FD===2800&&rr.notch===0&&rr.voids===0,'小房間（3×2.5m）也能建立，不被最小尺寸卡住');
  ok(FL.fromSurvey({walls:[]},{}).err,'無效的丈量不會產生平面')}
// DXF 匯入（光達掃描 App 的平面圖）：各家寫法——公尺／公分／公釐、轉角度、矩形／雙線／單線牆、區塊門、同一層的門弧、房名編碼
{function dxf(ents,o){o=o||{};const L=[],g=(c,v)=>L.push(String(c),String(v));g(0,'SECTION');g(2,'HEADER');if(o.units){g(9,'$INSUNITS');g(70,o.units)}g(0,'ENDSEC');
    const ent=e=>{const ly=e.L||'0';if(e.T==='L'){g(0,'LINE');g(8,ly);g(10,e.a[0]);g(20,e.a[1]);g(11,e.b[0]);g(21,e.b[1])}
      else if(e.T==='LW'){g(0,'LWPOLYLINE');g(8,ly);g(90,e.v.length);g(70,e.cl?1:0);for(const p of e.v){g(10,p[0]);g(20,p[1])}}
      else if(e.T==='PL'){g(0,'POLYLINE');g(8,ly);g(66,1);g(70,e.cl?1:0);for(const p of e.v){g(0,'VERTEX');g(8,ly);g(10,p[0]);g(20,p[1])}g(0,'SEQEND')}
      else if(e.T==='A'){g(0,'ARC');g(8,ly);g(10,e.c[0]);g(20,e.c[1]);g(40,e.r);g(50,e.a0);g(51,e.a1)}
      else if(e.T==='X'){g(0,e.mt?'MTEXT':'TEXT');g(8,ly);g(10,e.p[0]);g(20,e.p[1]);g(40,e.h||0.2);g(1,e.s)}
      else if(e.T==='I'){g(0,'INSERT');g(8,ly);g(2,e.b);g(10,e.p[0]);g(20,e.p[1]);if(e.r)g(50,e.r)}};
    if(o.blocks){g(0,'SECTION');g(2,'BLOCKS');for(const b of o.blocks){g(0,'BLOCK');g(8,'0');g(2,b.name);g(10,b.base[0]);g(20,b.base[1]);b.ents.forEach(ent);g(0,'ENDBLK')}g(0,'ENDSEC')}
    g(0,'SECTION');g(2,'ENTITIES');ents.forEach(ent);g(0,'ENDSEC');g(0,'EOF');return L.join(o.crlf?'\r\n':'\n')+'\n'}
  function wallRect(x1,y1,x2,y2,t,gaps,layer,poly){const hz=Math.abs(y2-y1)<1e-9,out=[],a0=hz?Math.min(x1,x2):Math.min(y1,y2),a1=hz?Math.max(x1,x2):Math.max(y1,y2),c=hz?y1:x1,segs=[];let cur=a0;
    for(const [ga,gb] of gaps||[]){if(ga>cur)segs.push([cur,ga]);cur=gb}if(a1>cur)segs.push([cur,a1]);
    for(const [u,v] of segs){const P=(a,n)=>hz?[a,c+n]:[c+n,a],q=[P(u,-t/2),P(v,-t/2),P(v,t/2),P(u,t/2)];if(poly)out.push({T:poly,L:layer,v:q,cl:1});else for(let i=0;i<4;i++)out.push({T:'L',L:layer,a:q[i],b:q[(i+1)%4]})}return out}
  const t=0.15,W=5,D=4,E1=[...wallRect(-t,-t/2,W+t,-t/2,t,[[1.0,1.9]],'Walls'),...wallRect(-t,D+t/2,W+t,D+t/2,t,[[2.0,3.5]],'Walls'),...wallRect(-t/2,0,-t/2,D,t,[],'Walls'),...wallRect(W+t/2,0,W+t/2,D,t,[],'Walls'),
    {T:'L',L:'Doors',a:[1.0,0],b:[1.0,0.9]},{T:'A',L:'Doors',c:[1.0,0],r:0.9,a0:0,a1:90},...[-0.05,0,0.05].map(dy=>({T:'L',L:'Windows',a:[2.0,D+t/2+dy],b:[3.5,D+t/2+dy]})),
    {T:'PL',L:'Floor',v:[[0,0],[W,0],[W,D],[0,D]],cl:1},{T:'X',L:'Labels',p:[2.5,2],s:'\\fArial|b1;Living Room\\P',mt:1,h:0.25}];
  const chk1=(r,tag)=>{const P=r.plan,o=P&&P.openings;ok(!r.err&&P.FW===5300&&P.FD===4300&&P.ext===150&&P.walls.length===0,tag+'：外框 5.3×4.3m、外牆厚 15 公分');
    ok(o&&o.length===2&&o.some(x=>x.k==='door'&&x.wall==='S'&&x.s===1525&&x.w===900&&x.side===-1&&x.entry)&&o.some(x=>x.k==='win'&&x.wall==='N'&&x.s===2825&&x.w===1500),tag+'：門窗放進牆的缺口、門往室內開、設為大門');
    ok(P&&P.labels.length===1&&P.labels[0].name==='Living Room'&&P.labels[0].type==='living',tag+'：MTEXT 房名去掉格式碼、判斷成客廳')};
  const d1=dxf(E1),r1=CADIN.toPlan(CADIN.parse(d1));chk1(r1,'公尺＋矩形牆');ok(r1.info&&r1.info.unit==='公尺'&&r1.info.ua==='guess','沒有單位表頭時依尺寸判斷成公尺');
  const A=30*Math.PI/180,f=p=>[(p[0]*Math.cos(A)-p[1]*Math.sin(A))*100,(p[0]*Math.sin(A)+p[1]*Math.cos(A))*100];
  const E2=[...wallRect(-t,-t/2,W+t,-t/2,t,[[1.0,1.9]],'WALL','LW'),...wallRect(-t,D+t/2,W+t,D+t/2,t,[[2.0,3.5]],'WALL','LW'),...wallRect(-t/2,0,-t/2,D,t,[],'WALL','LW'),...wallRect(W+t/2,0,W+t/2,D,t,[],'WALL','LW'),...E1.filter(e=>e.L!=='Walls')]
    .map(e=>e.T==='L'?{...e,a:f(e.a),b:f(e.b)}:e.T==='A'?{...e,c:f(e.c),r:e.r*100,a0:e.a0+30,a1:e.a1+30}:e.T==='X'?{...e,p:f(e.p),h:e.h*100}:{...e,v:e.v.map(f)});
  const r2=CADIN.toPlan(CADIN.parse(dxf(E2,{crlf:true})));chk1(r2,'轉 30°＋公分＋LWPOLYLINE＋CRLF');ok(r2.info&&Math.abs(Math.abs(r2.info.rot)-30)<0.5&&r2.info.unit==='公分','偵測到轉了 30°、單位公分');
  const t3=150,ti=100,E3=[...wallRect(-t3,-t3/2,8000+t3,-t3/2,t3,[[6000,7000]],'A-WALL'),...wallRect(-t3,6000+t3/2,8000+t3,6000+t3/2,t3,[[1000,2500],[5000,6500]],'A-WALL'),...wallRect(-t3/2,0,-t3/2,6000,t3,[],'A-WALL'),
    ...wallRect(8000+t3/2,0,8000+t3/2,6000,t3,[],'A-WALL'),...wallRect(4000,0,4000,6000,ti,[[2500,3400]],'A-WALL'),{T:'A',L:'A-DOOR',c:[3950,2500],r:900,a0:90,a1:180},{T:'L',L:'A-DOOR',a:[3950,2500],b:[3050,2500]},
    {T:'A',L:'A-DOOR',c:[6000,0],r:1000,a0:0,a1:90},{T:'L',L:'A-DOOR',a:[6000,0],b:[6000,1000]},...[[1000,2500],[5000,6500]].flatMap(([a,b])=>[-40,0,40].map(dy=>({T:'L',L:'A-GLAZ',a:[a,6075+dy],b:[b,6075+dy]}))),
    {T:'X',L:'A-AREA-IDEN',p:[2000,3000],s:'主臥室',h:250},{T:'X',L:'A-AREA-IDEN',p:[2000,2600],s:'12.0 m²',h:150},{T:'X',L:'A-AREA-IDEN',p:[6000,3000],s:'\\U+5BA2\\U+5EF3',h:250},
    {T:'L',L:'A-ANNO-TTLB',a:[-2000,-2000],b:[12000,-2000]},{T:'L',L:'A-ANNO-TTLB',a:[12000,-2000],b:[12000,9000]},{T:'L',L:'A-WALL-PATT',a:[0,-150],b:[150,0]},{T:'L',L:'A-ANNO-DIMS',a:[0,-800],b:[8000,-800]}];
  const r3=CADIN.toPlan(CADIN.parse(dxf(E3,{units:4}))),P3=r3.plan;ok(!r3.err&&P3.FW===8300&&P3.FD===6300&&r3.info.ua==='header','兩房：讀表頭單位公釐、圖框／剖面線／尺寸線不當成牆');
  ok(P3&&P3.walls.length===1&&P3.walls[0].x1===4150&&P3.walls[0].y1===75&&P3.walls[0].y2===6225&&P3.walls[0].t===100,'隔間牆兩端接到外牆中心線（房間才分得開）、牆厚 10 公分');
  const S3=FL.summary(P3);ok(S3.list.length===2&&S3.list.some(x=>x.name==='主臥室'&&x.type==='master')&&S3.list.some(x=>x.name==='客廳'),'房名：\\U+ 中文解碼、面積文字不會被當成房名');
  ok(P3.openings.length===4&&P3.openings.filter(o=>o.entry).length===1&&P3.openings.some(o=>o.wall===P3.walls[0].id&&o.k==='door'&&o.w===900),'隔間門掛在隔間牆上、外框門窗都在、大門只有一個');ok(!FL.check(P3).warn.length,'匯入的兩房沒有格局警告');
  const L4=[[0,0],[10,0],[10,5],[6,5],[6,8],[0,8]],E4=L4.map((p,i)=>({T:'L',L:'0',a:p,b:L4[(i+1)%6]}));
  const r4=CADIN.toPlan(CADIN.parse(dxf([...E4,{T:'I',L:'DOORS',b:'DOOR90',p:[2,0]}],{blocks:[{name:'DOOR90',base:[0,0],ents:[{T:'A',L:'0',c:[0,0],r:0.9,a0:0,a1:90},{T:'L',L:'0',a:[0,0],b:[0,0.9]}]}]})));
  {const P=r4.plan,W=P.walls,v=W.find(w=>w.x1===w.x2),h=W.find(w=>w.y1===w.y2);
    ok(!r4.err&&r4.info.voids===1&&r4.info.ext1===4&&P.ext===200&&P.FW===10400&&P.FD===8400,'L 形單線牆：線當成室內牆面，外框往外加 20 公分牆厚');
    ok(W.length===2&&W.every(w=>w.outer&&w.t===200)&&v&&v.x1===6300&&v.y1===100&&v.y2===3100&&h&&h.y1===3100&&h.x1===6300&&h.x2===10300,'凹口牆也往非室內那側加牆厚、轉角對齊、接到外框中心線');
    ok(near(FL.summary(P).tot,71.64,0.01),'室內淨尺寸不變（10×8 公尺扣凹口 4×3＝68 m²，中心線計 71.64 m²）')}
  ok(r4.plan.openings.length===1&&r4.plan.openings[0].wall==='S'&&r4.plan.openings[0].entry,'區塊（INSERT）裡的門會展開，0 圖層繼承插入那層');
  const r6=CADIN.toPlan(CADIN.parse(dxf([...E4,{T:'A',L:'0',c:[2,0],r:0.9,a0:0,a1:90},{T:'L',L:'0',a:[2,0],b:[2,0.9]}])));
  ok(!r6.err&&r6.plan.openings.length===1&&r6.plan.walls.length===2,'全部畫在同一層：門弧認得出來、門扇線不會變成牆');
  const r7=CADIN.toPlan(CADIN.parse(d1),{unit:'cm'});ok(r7.err&&r7.err.includes('單位'),'單位選錯會提示改單位');
  ok(CADIN.parse('hello').err&&CADIN.toPlan(CADIN.parse(dxf([]))).err&&CADIN.toPlan(null).err,'不是 DXF、空檔案、沒資料都回清楚的錯誤');
  const bad=CADIN.toPlan(CADIN.parse(dxf([{T:'L',L:'Walls',a:[0,0],b:[3,3]},{T:'L',L:'Walls',a:[0,3],b:[3,0]}])));ok(bad.err||bad.warn.some(w=>w.includes('斜')),'只有斜線時不會當掉');
  {const txt=dxf(E2,{crlf:true}),P=CADIN.parser();for(let i=0;i<txt.length;i+=7)P.feed(txt.slice(i,i+7));ok(JSON.stringify(P.end())===JSON.stringify(CADIN.parse(txt)),'串流分段餵入（7 字元一段、CRLF 被切開）結果和整檔解析相同')}
  {const P=CADIN.parser();P.feed('AutoCAD Binary DXF\r\n\x1a\x00'+'x'.repeat(5000));ok(P.stop()&&P.end().err,'二進位 DXF 一開頭就停，不會整個讀完')}
  {const extra='0\nSECTION\n2\nOBJECTS\n0\nLINE\n8\nWalls\n10\n0\n20\n0\n11\n99\n21\n99\n0\nENDSEC\n0\nEOF\n',P=CADIN.parser();P.feed(d1.replace(/0\nEOF\n$/,''));ok(P.stop(),'圖元段讀完就停');P.feed(extra);ok(P.end().ents.length===CADIN.parse(d1).ents.length,'圖元段之後的 OBJECTS 段不讀')}
  ok(!CADIN.parse('\uFEFF\n'+d1).err&&CADIN.toPlan(CADIN.parse('\uFEFF'+d1)).plan.FW===5300,'開頭有 BOM 或空行也讀得到');
  {const r=CADIN.toPlan(CADIN.parse(dxf([...E1.filter(e=>e.T!=='X'),{T:'X',L:'Text',p:[2.5,2],s:'A\x01B\x07廚房',h:0.25}])));ok(r.plan.labels[0].name==='AB廚房','房名去掉控制字元（不然 DAE 的 XML 會壞）')}
  {const face='0\n3DFACE\n8\nMesh\n10\n1\n20\n2\n30\n0\n',txt=d1.replace('2\nENTITIES\n','2\nENTITIES\n'+face.repeat(120000)),D=CADIN.parse(txt),r=CADIN.toPlan(D);
    ok(!D.cut&&D.skip['3DFACE']===120000&&!r.err&&r.plan.FW===5300,'12 萬個 3D 網格面寫在平面圖前面：略過的不算進上限，牆線照樣讀到')}
  {const P=CADIN.parser();P.feed('x'.repeat(1100000));ok(P.stop()&&P.end().err,'沒有換行的大檔馬上停止')}
  /* 本 App 匯出 DXF 的畫法：外牆矩形在門窗處切開、內牆矩形伸進外牆中心線（端口短邊在牆裡面）、門弧是 16 段小直線、推拉門是兩片矩形、窗三條線、
     分區線在 A-AREA-BNDY、大門箭頭在 A-DOOR-IDEN、房名下面一行坪數 */
  {const e=200,i=120,E=[],R=(x0,y0,x1,y1,L)=>{const q=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];for(let k=0;k<4;k++)E.push({T:'L',L,a:q[k],b:q[(k+1)%4]})},Y=y=>-y;
    R(0,Y(0),1000,Y(e),'A-WALL-EXTR');R(1900,Y(0),7000,Y(e),'A-WALL-EXTR');R(0,Y(6000-e),2000,Y(6000),'A-WALL-EXTR');R(3500,Y(6000-e),7000,Y(6000),'A-WALL-EXTR');
    R(0,Y(e),e,Y(6000-e),'A-WALL-EXTR');R(7000-e,Y(e),7000,Y(6000-e),'A-WALL-EXTR');
    R(3500-i/2,Y(100),3500+i/2,Y(2500),'A-WALL-INTR');R(3500-i/2,Y(3400),3500+i/2,Y(5900),'A-WALL-INTR');
    const arc=(cx,cy,r,a0,a1,L)=>{for(let k=0;k<16;k++){const t0=(a0+(a1-a0)*k/16)*Math.PI/180,t1=(a0+(a1-a0)*(k+1)/16)*Math.PI/180;E.push({T:'L',L,a:[cx+r*Math.cos(t0),cy+r*Math.sin(t0)],b:[cx+r*Math.cos(t1),cy+r*Math.sin(t1)]})}};
    arc(3500,Y(2500),900,0,-90,'A-DOOR-SWNG');E.push({T:'L',L:'A-DOOR',a:[3500,Y(2500)],b:[3500+900*Math.cos(-Math.PI/2),Y(2500)-900]});
    R(2000,Y(5930),2800,Y(5960),'A-DOOR');R(2700,Y(5900),3500,Y(5930),'A-DOOR');
    for(const d of [50,100,150])E.push({T:'L',L:'A-GLAZ',a:[1000,Y(d)],b:[1900,Y(d)]});
    E.push({T:'L',L:'A-AREA-BNDY',a:[5000,Y(100)],b:[5000,Y(2000)]},{T:'L',L:'A-AREA-BNDY',a:[5000,Y(2000)],b:[6900,Y(2000)]});
    E.push({T:'L',L:'A-DOOR-IDEN',a:[6500,Y(6000)],b:[6500,Y(5000)]},{T:'X',L:'A-DOOR-IDEN',p:[6000,Y(6500)],s:'入口玄關',h:196});
    E.push({T:'X',L:'A-AREA-IDEN',p:[1700,Y(3000)],s:'主臥室',h:236},{T:'X',L:'A-AREA-IDEN',p:[1700,Y(3300)],s:'5.9 坪',h:180},{T:'X',L:'A-AREA-IDEN',p:[4300,Y(4500)],s:'客廳',h:236},
      {T:'X',L:'A-AREA-IDEN',p:[6000,Y(4500)],s:'餐廳',h:236},{T:'X',L:'A-AREA-IDEN',p:[6000,Y(1000)],s:'玄關',h:236},{T:'X',L:'A-FURN-IDEN',p:[1700,Y(1500)],s:'雙人床',h:185},
      {T:'X',L:'A-ANNO-NOTE',p:[4300,Y(5200)],s:'此處備註',h:90});
    const r=CADIN.toPlan(CADIN.parse(dxf(E,{units:4}))),P=r.plan||{},W=P.walls||[],O=P.openings||[],iw=W.filter(w=>!w.virt),vw=W.filter(w=>w.virt);
    ok(!r.err&&P.FW===7000&&P.FD===6000&&P.ext===200&&r.info.ext1===0,'矩形牆：外牆厚 20 公分，端口短邊不會配成假牆');
    ok(iw.length===1&&iw[0].x1===3500&&iw[0].y1===100&&iw[0].y2===5900&&iw[0].t===120,'內牆中心線、牆厚 12 公分、兩端接外牆中心線（門洞那段接起來）');
    ok(vw.length===2&&vw.some(w=>w.x1===5000&&w.y1===100&&w.y2===2000)&&vw.some(w=>w.y1===2000&&w.x1===5000&&w.x2===6900),'A-AREA-BNDY 變成分區線');
    ok(O.length===3&&O.some(o=>o.k==='door'&&o.wall===iw[0].id&&o.w===900)&&O.some(o=>o.k==='sdoor'&&o.wall==='S'&&o.w===1500&&o.entry)&&O.some(o=>o.k==='win'&&o.wall==='N'&&o.w===900),'16 段小直線的門弧認成平開門、兩片矩形是推拉門、大門箭頭不會變成門');
    const lab=(P.labels||[]).map(l=>l.name).sort().join(',');ok(lab==='主臥室,客廳,玄關,餐廳','房名：同一區的客廳／餐廳都留、坪數與家具名稱與小字備註不當房名（'+lab+'）');
    ok(FL.check(P).warn.every(w=>w.includes('對外窗')),'格局檢查只剩「客廳沒有對外窗」（這張測試圖本來就沒畫）')}
  /* 光達掃描 App 常見畫法：每面牆一條線（掃到的室內牆面）、窗直接畫在牆線上（沒切缺口）、門弧跨 0°（270°→0°） */
  {const E=[[0,0],[4.2,0],[4.2,3.6],[0,3.6]].map((p,i,a)=>({T:'L',L:'Wall',a:p,b:a[(i+1)%4]}));E.push({T:'L',L:'Window',a:[1.2,3.6],b:[2.7,3.6]},{T:'A',L:'Door',c:[3.3,0],r:0.8,a0:270,a1:0},{T:'L',L:'Door',a:[3.3,0],b:[4.1,0]},{T:'X',L:'Room Names',p:[2.1,1.8],s:'Bedroom\\P12.5 m²',mt:1,h:0.2});
    const r=CADIN.toPlan(CADIN.parse(dxf(E,{units:6})),{ext:150}),P=r.plan||{},O=P.openings||[];
    ok(!r.err&&P.FW===4500&&P.FD===3900&&P.ext===150&&r.info.ext1===4,'單線房間：室內 4.2×3.6 公尺不變，外牆厚用指定的 15 公分');
    ok(O.length===2&&O.some(o=>o.k==='win'&&o.wall==='N'&&o.w===1500&&o.s===2025)&&O.some(o=>o.k==='door'&&o.wall==='S'&&o.w===800&&o.s===3775&&o.entry),'牆線沒切缺口時，門窗照圖元自己的寬度擺；跨 0° 的門弧也認得');
    ok((P.labels||[]).length===1&&P.labels[0].name==='Bedroom'&&P.labels[0].type==='bed','房名後面的面積去掉')}
  {const r=CADIN.toPlan(CADIN.parse(dxf([...E1.filter(e=>e.T!=='X'),...['12.5 m² (3.8 坪)','3.0 坪','4,200 x 3,600','2.4m','Kitchen'].map((s,i)=>({T:'X',L:'Text',p:[0.5+i*0.8,1],s,h:0.25}))])));
    ok(!r.err&&r.plan.labels.length===1&&r.plan.labels[0].name==='Kitchen'&&r.plan.labels[0].type==='kitchen','純面積、尺寸文字（m²、坪、x、m）不當房名，真正的房名留下');
    ok(CADIN.typeOf('Master Bedroom')==='master'&&CADIN.typeOf('主臥衛浴')==='master'&&CADIN.typeOf('客用衛浴')==='bath'&&CADIN.typeOf('Living Room')==='living'&&CADIN.typeOf('倉庫')==='other','房名判斷房型')}
  /* Lagarsoft 那種 DXF：兩次掃描同一間（地板外框重疊）、門只有一條線、1.4 公尺的小浴室 */
  {const room=(dx,dy,dw,ww)=>{const P=[[0,0],[1.41,0],[1.41,1.32],[0,1.32]].map(([x,y])=>[x+dx,y+dy]);return [...P.map((p,i)=>({T:'L',L:'WALLS',a:p,b:P[(i+1)%4]})),{T:'PL',L:'FLOOR',v:P,cl:1},
      {T:'L',L:'DOORS',a:[0.3+dx,dy],b:[0.3+dw+dx,dy]},{T:'L',L:'WINDOWS',a:[0.4+dx,1.32+dy],b:[0.4+ww+dx,1.32+dy]},{T:'X',L:'DIMS',p:[0.7+dx,0.6+dy],s:'1.9 m2',h:0.13}]};
    const D=CADIN.parse(dxf([...room(0.64,-0.23,0.622,0.788),...room(0,0,0.642,0.752),{T:'X',L:'NORTH',p:[-0.4,2.4],s:'N',h:0.15}])),r1=CADIN.toPlan(D,{ext:200}),r0=CADIN.toPlan(D,{ext:200,pick:0});
    const ow=r=>r.plan.openings.map(o=>o.k+o.w).sort().join();
    ok(!r1.err&&r1.info.dup&&r1.info.dup.n===2&&r1.info.dup.pick===1&&r1.plan.FW===1810&&r1.plan.FD===1720&&ow(r1)==='door642,win752','兩次掃描重疊：預設用後面那次（室內 141×132、門 64.2、窗 75.2），不會配出假的厚牆');
    ok(!r0.err&&ow(r0)==='door622,win788'&&r0.warn.some(w=>w.includes('第 1 次')),'可以改用第 1 次掃描');
    ok(r1.plan.openings.find(o=>o.w===642).k==='door','門只有一條線（沒畫開門弧）：當一般門，不是拉門');
    ok(!r1.warn.some(w=>w.includes('不太對'))&&r1.plan.labels.length===1&&r1.plan.labels[0].name==='室內','1.4 公尺的浴室不算單位錯；指北針的「N」不當房名')}
  /* Apple RoomPlan（光達掃描原始資料）：合成一間轉 10° 的 3.2×2.6 m 臥室 */
  {const th=10*Math.PI/180,R=(x,z)=>[x*Math.cos(th)-z*Math.sin(th),x*Math.sin(th)+z*Math.cos(th)];
    const S=(id,cat,w,h,lx,lz,y,along,par)=>{const a=th+(along==='z'?Math.PI/2:0),[x,z]=R(lx,lz);return {identifier:id,parentIdentifier:par||null,category:{[cat]:cat==='door'?{isOpen:true}:{}},dimensions:[w,h,0],
      transform:[Math.cos(a),0,Math.sin(a),0,0,1,0,0,-Math.sin(a),0,Math.cos(a),0,x,y,z,1],polygonCorners:[],completedEdges:[],confidence:{high:{}},curve:null,story:0}};
    const room={walls:[S('wN','wall',3.2,2.8,0,-1.3,0),S('wS','wall',3.2,2.8,0,1.3,0),S('wW','wall',2.6,2.8,-1.6,0,0,'z'),S('wE','wall',2.6,2.8,1.6,0,0,'z')],
      doors:[S('d1','door',0.9,2.05,-0.8,1.3,-1.4+1.025,'x','wS')],windows:[S('n1','window',1.5,1.2,0.5,-1.3,-1.4+0.9+0.6,'x','wN'),S('n2','window',1.8,2.2,1.6,0.2,-1.4+1.1,'z','wE')],openings:[],
      objects:[{...S('b1','bed',1.52,0.5,-0.5,-0.36,-1.15),dimensions:[1.52,0.5,1.88]},{...S('f1','fireplace',1,1,0.8,0.5,-1)}],sections:[{label:'bedroom',center:[0,0,0],story:0}],
      floors:[{...S('fl','floor',3.2,2.6,0,0,-1.4),transform:[Math.cos(th),0,Math.sin(th),0,Math.sin(th),0,-Math.cos(th),0,0,1,0,0,0,-1.4,0,1],polygonCorners:[[-1.6,-1.3,0],[1.6,-1.3,0],[1.6,1.3,0],[-1.6,1.3,0]]}]};
    const r=CADIN.fromRP(room,{ext:200}),P=r.plan||{},O=P.openings||[],ob=(P.objs||[])[0]||{};
    ok(!r.err&&P.FW===3600&&P.FD===3000&&P.RH===2800&&Math.abs(r.info.rot)===10,'RoomPlan：轉正 10°、室內 3.2×2.6 m 不變（外框加牆厚）、天花板 2.8 m');
    ok(O.length===3&&O.some(o=>o.k==='door'&&o.wall==='S'&&o.w===900&&o.h===2050&&o.entry)&&O.some(o=>o.k==='win'&&o.wall==='N'&&o.w===1500&&o.h===1200&&o.sill===900),'門 90×205、窗 150×120 窗台 90，掛在正確的牆');
    ok(O.some(o=>o.k==='fwin'&&o.wall==='E'&&o.w===1800&&o.h===2200&&o.sill===0),'窗台貼地、2.2 m 高的窗變成落地窗');
    ok(P.labels.length===1&&P.labels[0].name==='臥室'&&P.labels[0].type==='bed','房間類型 bedroom → 臥室');
    ok(P.objs.length===1&&ob.k==='bedD'&&ob.r===0&&ob.w===1520&&ob.d===1880&&Math.abs(ob.x-(200+1100))<=2&&Math.abs(ob.y-(200+940))<=2,'床：152 寬 → 雙人床、床頭靠北牆、位置與大小照掃描');
    ok(r.warn.some(w=>w.includes('1 件設備')),'沒有對應圖塊的設備（壁爐）會說略過幾件');
    /* 兩間房共用一道牆、中間是沒有門的開口：牆切開成通道 */
    const two={walls:[S('a','wall',6,2.8,0,-1.5,0),S('b','wall',6,2.8,0,1.5,0),S('c','wall',3,2.8,-3,0,0,'z'),S('d','wall',3,2.8,3,0,0,'z'),S('m','wall',3,2.8,0,0,0,'z')],
      doors:[S('e','door',1,2.1,-1.5,1.5,-0.35,'x','b')],windows:[],openings:[S('o','opening',1,2.1,0,0,-0.35,'z','m')],objects:[],floors:[],
      sections:[{label:'livingRoom',center:[...R(-1.5,0).slice(0,1),0,R(-1.5,0)[1]]},{label:'diningRoom',center:[R(1.5,0)[0],0,R(1.5,0)[1]]}]};
    const r2=CADIN.fromRP(two,{ext:200}),iw=(r2.plan||{walls:[]}).walls.filter(w=>!w.virt);
    ok(!r2.err&&iw.length===2&&iw.every(w=>w.x1===w.x2&&w.x1===3200)&&r2.plan.openings.length===1,'沒有門的開口把中間那道牆切成兩段（通道），不會變成門');
    ok(r2.plan.labels.map(l=>l.name).sort().join()==='客廳,餐廳','兩個房間類型都留下');
    /* Lagarsoft 的 {rooms,structure}：有 structure 就用它；只有 rooms 時重疊的只留最後一次 */
    const sh=JSON.parse(JSON.stringify(room));for(const k of ['walls','doors','windows'])for(const o of sh[k])o.transform[12]+=0.3;
    const r3=CADIN.fromRP({rooms:[room,sh]},{ext:200}),r4=CADIN.fromRP({rooms:[room,sh],structure:room},{ext:200});
    ok(!r3.err&&r3.warn.some(w=>w.includes('重複掃描'))&&r3.plan.FW===3600&&!r4.err&&!r4.warn.some(w=>w.includes('重複')),'同一間掃兩次：沒有合併結構時只用最後一次；有 structure 直接用');
    ok(CADIN.fromRP(null).err&&CADIN.fromRP({walls:[]}).err&&CADIN.fromRP({foo:1}).err&&CADIN.fromRP({walls:[{category:{wall:{}},transform:'x'}]}).err,'不是掃描資料、沒有牆、矩陣壞掉都回清楚的錯誤');
    /* Lagarsoft 的 USDZ 是文字 USDA：轉回同樣的結構 */
    const usd=o=>{const T=o.transform,row=i=>`(${T.slice(i*4,i*4+4).join(', ')})`;const c=Object.keys(o.category)[0];
      return `def Xform "X" (\n    customData = {\n        string Category = "${c==='door'?'Door(Isopen: True)':c.charAt(0).toUpperCase()+c.slice(1)}"\n    }\n)\n{\n    def Cube "X"\n    {\n        double3 xformOp:scale = (${o.dimensions[0]}, ${o.dimensions[1]}, 0.0001)\n        matrix4d xformOp:transform = ( ${row(0)}, ${row(1)}, ${row(2)}, ${row(3)} )\n        uniform token[] xformOpOrder = ["xformOp:transform", "xformOp:scale"]\n    }\n}\n`};
    const tx=[...room.walls,...room.doors,...room.windows].map(usd);tx.push(`def Xform "Section_grp" (\n    kind = "group"\n)\n{\n    def Xform "bedroom0" (\n        kind = "assembly"\n    )\n    {\n        matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )\n    }\n}\n`);
    const U=CADIN.fromUSDA(tx),r5=CADIN.fromRP(U,{ext:200});
    ok(!U.err&&U.walls.length===4&&U.doors.length===1&&U.windows.length===2&&U.sections[0].label==='bedroom','USDA：讀出 4 牆、1 門、2 窗、房間類型');
    ok(!r5.err&&r5.plan.FW===3600&&r5.plan.RH===2800&&r5.plan.openings.some(o=>o.k==='fwin')&&r5.plan.labels[0].name==='臥室','USDA 轉出的平面跟 RoomPlan JSON 一樣');
    ok(CADIN.fromUSDA(['#usda 1.0\n']).err&&CADIN.fromUSDA([]).err,'讀不出東西的 USDZ 回錯誤')}
  /* OpenPlan3D render-scene：合成 5×4 m（牆中心線）、牆厚 12 cm、東北角 40 cm 凹口、中間一道有門的隔間；
     門＝只有過梁的牆段、窗＝窗台矮牆＋過梁，家具是轉 30° 的方塊 */
  {const T=0.12,wb=(x1,z1,x2,z2,y0,y1,name)=>{const L=Math.hypot(x2-x1,z2-z1),u=[(x2-x1)/L,(z2-z1)/L],n=[-u[1],u[0]],o=[-n[0]*T/2,-n[1]*T/2],
      p=(x,z,y,k)=>[x+o[0]+n[0]*T*k,y,z+o[1]+n[1]*T*k];return {name,material:'wall',vertices:[p(x1,z1,y0,0),p(x2,z2,y0,0),p(x2,z2,y1,0),p(x1,z1,y1,0),p(x1,z1,y0,1),p(x2,z2,y0,1),p(x2,z2,y1,1),p(x1,z1,y1,1)],faces:[]}};
    const H=2.4,full=(a,b,c,d)=>wb(a,b,c,d,0,H,'w');
    const pc=[[0,0],[4.6,0],[4.6,0.4],[5,0.4],[5,4],[0,4]],th=30*Math.PI/180,bx=(cx,cz,w,d,h)=>{const u=[Math.cos(th),Math.sin(th)],n=[-u[1],u[0]],q=(a,b,y)=>[cx+u[0]*a+n[0]*b,y,cz+u[1]*a+n[1]*b];
      return {name:'proxy-1',material:'proxy',vertices:[q(-w/2,-d/2,0),q(w/2,-d/2,0),q(w/2,-d/2,h),q(-w/2,-d/2,h),q(-w/2,d/2,0),q(w/2,d/2,0),q(w/2,d/2,h),q(-w/2,d/2,h)],faces:[]}};
    const scene={schema:'openplan3d-render-scene',coordinates:'arkit-metres-y-up',version:1,meshes:[
      full(0,0,1,0),wb(1,0,1.9,0,2.0,H),full(1.9,0,4.6,0),full(4.6,0,4.6,0.4),full(4.6,0.4,5,0.4),
      full(5,0.4,5,1.5),wb(5,1.5,5,3,0,0.9),wb(5,1.5,5,3,2.1,H),full(5,3,5,4),full(5,4,0,4),full(0,4,0,0),
      full(2.5,0,2.5,1.5),wb(2.5,1.5,2.5,2.3,2.0,H),full(2.5,2.3,2.5,4),bx(1.2,3.0,1.0,0.5,0.8),
      {name:'floor',material:'floor',vertices:[...pc.map(([x,z])=>[x,0,z]),...pc.map(([x,z])=>[x,-0.1,z])],faces:[]}]};
    const Sc=CADIN.fromScene(scene),r=CADIN.fromRP(scene,{ext:200}),P=r.plan||{},O=P.openings||[],iw=(P.walls||[]).filter(w=>!w.virt&&!w.outer),ob=(P.objs||[])[0]||{};
    ok(!Sc.err&&Sc.doors.length===2&&Sc.windows.length===1&&Sc.objects.length===1&&Sc.floors.length===1,'場景檔：不滿高的牆段還原成 2 門 1 窗，家具 1 件、地板 1 塊');
    ok(!r.err&&P.FW===5120&&P.FD===4120&&P.RH===2400&&!r.info.dup,'外框＝中心線 5×4 m 加半個牆厚（外牆面 5.12×4.12 m），天花板 2.4 m，不會誤判成重複掃描');
    ok((P.walls||[]).every(w=>w.virt||+w.t<=130),'40 cm 凹口不會被配成 40 cm 厚的假牆（每道牆都是掃到的 12 cm）');
    ok(iw.some(w=>w.x1===w.x2&&Math.abs(w.x1-2560)<=5),'中間的隔間牆在 x＝2.56 m（外牆面起算）');
    ok(O.some(o=>o.k==='door'&&o.wall==='N'&&o.w===900&&o.h===2000)&&O.some(o=>o.k==='door'&&o.w===800&&o.h===2000&&o.wall!=='N'),'只剩過梁的牆段＝門（北牆 90×200、隔間 80×200）');
    ok(O.some(o=>o.k==='win'&&o.wall==='E'&&o.w===1500&&o.h===1200&&o.sill===900),'窗台矮牆＋過梁＝窗 150×120、窗台 90');
    ok(P.labels.filter(l=>l.type!=='void').length===2,'隔間把它分成兩個空間');
    ok(P.objs.length===1&&ob.k==='scanobj'&&Math.abs(Math.max(ob.w,ob.d)-1000)<=20&&Math.abs(Math.min(ob.w,ob.d)-500)<=20&&ob.h===800,'掃到的方塊家具照大小擺成「掃描到的物件」');
    ok(CADIN.fromRP({schema:'openplan3d-render-scene',meshes:[]}).err&&CADIN.fromRP({meshes:[{material:'wall',vertices:'壞掉'}]}).err,'場景檔沒有牆、頂點壞掉：回清楚的錯誤')}
  /* v32：同一間房子用掃描 App 可能的各種寫法各存一份，讀回來要是同一張圖（外框、內牆、窗、家具的位置、大小、名稱） */
  {const SC=require('./scan.js'),cp=o=>JSON.parse(JSON.stringify(o)),KD={storage:/^(ward|tvcab)$/,refrigerator:/^fridge$/,chair:/^dchair$/,table:/^dtable$/,television:/^tv$/,sofa:/^sofa[13]$/,sink:/^basin$/},near=(a,b,e)=>Math.abs(a-b)<=e;
    /* c＝牆厚 12 公分、線在中間；不是的話，線＝室內牆面、外牆另加 20 公分。dx＝DXF：沒有高度 */
    const diff=(r,{c,dx,box}={})=>{if(r.err)return r.err;const P=r.plan,E=[],o=c?60:200;if(!near(P.FW,c?7320:7600,6)||!near(P.FD,c?5520:5800,6))E.push(`外框 ${P.FW}×${P.FD}`);if(!dx&&!near(P.RH,2600,5))E.push('天花板 '+P.RH);if(P.walls.filter(w=>!w.virt&&!w.outer).length!==3)E.push('內牆');
      if(P.openings.length!==3||!SC.WINS.every(([w,s,W,h,sl])=>{const [a,b,c,d]=SC.WALLS[w],L=Math.hypot(c-a,d-b),hz=b===d,at=(hz?a+(c-a)*s/L:b+(d-b)*s/L)*1000+o;return P.openings.some(q=>{const g=FL.wallById(P,q.wall),n=FL.wlen(g);return q.k==='win'&&near(q.w,W*1000,12)&&near(hz?g.x1+(g.x2-g.x1)*q.s/n:g.y1+(g.y2-g.y1)*q.s/n,at,15)&&(dx||near(q.h,h*1000,12)&&near(q.sill,sl*1000,12))})}))E.push('窗 '+P.openings.map(q=>[q.k,q.w,q.h,q.sill].join('/')));
      if(P.objs.length!==9)E.push('家具 '+P.objs.length);for(const [k,x,z,w,h,d] of SC.OBJS){const q=P.objs.find(q=>near(q.x,x*1000+o,25)&&near(q.y,z*1000+o,25)&&(box?q.k==='scanobj'&&!q.label:KD[k].test(q.k))),S=(a,b)=>[a,b].map(v=>Math.max(100,v)).sort((m,n)=>m-n);if(!q){E.push('少了 '+k);continue}
        const A=S(q.w||100,q.d||100),B=S(w*1000,d*1000);if(!near(A[0],B[0],12)||!near(A[1],B[1],12)||!dx&&!near(q.h,h*1000,12))E.push(`${k} ${A}×${q.h}`);if(!box&&/^(storage|table|chair)$/.test(k)&&q.label!=={storage:'櫃子',table:'桌子',chair:'椅子'}[k])E.push(k+' 名稱 '+q.label)}return E.join('；')};
    const is=(n,r,o)=>{const e=diff(r,o);ok(!e,`掃描檔寫法「${n}」讀回來是同一張圖：${e}`)},rp=(j,o)=>CADIN.fromRP(cp(j),{ext:200,...o}),room=SC.room(),scene=SC.scene();
    is('RoomPlan',rp(room));is('場景檔，家具沒有名稱',rp(scene),{c:1,box:1});is('場景檔＋同一包的原始掃描',rp(scene,{raw:room}),{c:1});{const s=cp(scene);s.meshes.filter(m=>m.material==='proxy').forEach((m,i)=>m.name=SC.OBJS[i][0]+'-'+i);is('場景檔的方塊名稱寫種類',rp(s),{c:1})}
    /* 矩陣、大小、種類的寫法各家不同 */
    const mod=(ft,fd,fc)=>{const r=cp(room);for(const k of ['walls','windows','objects','floors'])for(const o of r[k]){o.transform=ft(o.transform);if(fd)o.dimensions=fd(o.dimensions);if(fc)o.category=fc(Object.keys(o.category)[0])}return r},cols=t=>[0,4,8,12].map(i=>t.slice(i,i+4)),rows=t=>[0,1,2,3].map(i=>[0,4,8,12].map(j=>t[i+j]));
    is('矩陣是 4 組 4 個',rp(mod(cols)));is('矩陣包在 columns、大小是 x y z',rp(mod(t=>({columns:cols(t).map(([x,y,z,w])=>({x,y,z,w}))}),([x,y,z])=>({x,y,z}),c=>c)));is('矩陣一列一列存、大小寫名稱、種類有底線大寫',rp(mod(t=>rows(t).flat(),([width,height,depth])=>({width,height,depth}),c=>({name:c.toUpperCase()}))));
    for(const [w,j] of [['{scan:{result:{room}}}',{scan:{result:{capturedRoom:room}}}],['樓層的陣列',{floors:[{level:0,room}]}],['文字欄位很多',{id:'x',notes:['a','b'],data:[1,2,3],a:{b:{c:{room}}}}]])is('包在裡面：'+w,rp(j));
    for(const [n,f] of Object.entries(SC.PLANS)){const j=f(),r=rp(j);is('平面編輯檔，'+n,r,{c:1});ok(CADIN.look(j).flat&&(r.warn||[]).some(w=>/單位是用牆高推算/.test(w)),'平面編輯檔會請使用者核對外框尺寸')}
    const dx=(o,c)=>CADIN.toPlan(CADIN.parse(SC.dxf(o)),{ext:200});is('DXF 公尺、單線牆、封閉線家具',dx(),{dx:1});is('DXF 毫米、AIA 圖層、歪 17 度、四條線、MTEXT',dx({k:1000,u:4,r:SC.A,furn:'line',txt:'MTEXT',lay:['A-WALL','A-GLAZ','A-FURN','A-FURN-IDEN']}),{dx:1});
    is('DXF 公分、牆是方框、文字置中',dx({k:100,u:5,box:1,txt:'mid'}),{dx:1,c:1});is('DXF 沒寫單位、圖層叫 OBJECTS、名稱在 TEXT',dx({u:0,lay:['Walls','Windows','OBJECTS','TEXT']}),{dx:1});is('DXF 家具沒寫名稱',dx({txt:''}),{dx:1,box:1});ok(dx().plan.labels.map(l=>l.name).sort().join()==='Living Room,空間 1,非室內','家具名稱不會變成房名');ok([rp(room),rp(scene)].every(r=>!r.warn.length),'整間都掃到：沒有多餘的提醒');
    /* 家具圖層裡的椅背、桌上的螢幕不算另一件；太多就不帶並且說明；不是家具名稱的字留給房名 */
    const rect=(x,y,w,d,L='FURNITURE')=>({T:'P',L,cl:1,v:[[x,y],[x+w,y],[x+w,y+d],[x,y+d]]}),W4=[[0,0],[6,0],[6,4],[0,4]].map((p,i,a)=>({T:'L',L:'WALLS',a:p,b:a[(i+1)%4]})),pl=E=>CADIN.toPlan({ents:[...W4,...E],blocks:{},units:6,skip:{}},{ext:200});
    {const r=pl([rect(1,1,.45,.45),rect(1,1.42,.45,.08),rect(3,1,1.6,.8),rect(3.4,1.3,.5,.2),{T:'X',L:'FURNITURE',p:[3.1,1.2],s:'控制臺 A',h:.1},{T:'X',L:'ROOM',p:[2,3],s:'洗手間',h:.2}]);ok(!r.err&&r.plan.objs.length===2&&r.plan.objs.some(o=>o.label==='控制臺 A'&&o.k==='scanobj'&&o.w===1600&&o.d===800)&&r.plan.labels.some(l=>l.name==='洗手間'),'椅背、桌上的螢幕不算另一件；認不得的名稱照寫；洗手間還是房名')}
    {const r=pl(Array.from({length:220},(_,i)=>rect(.1+(i%22)*.26,.1+Math.floor(i/22)*.38,.2,.3)));ok(!r.err&&!r.plan.objs.length&&r.warn.some(w=>/家具圖塊太多（220 個）/.test(w)),'家具圖塊太多：不帶進來，並且說明');ok(!pl([rect(20,20,1,1)]).plan.objs.length,'畫在房子外面的方框（圖例）不算')}
    /* 只掃了一部分、沒有圍起來 */
    {const o=cp(room);o.floors=[];o.walls=o.walls.slice(0,2).concat(o.walls[5]);o.windows=[];const r=rp(o);ok(!r.err&&r.plan.objs.length===9&&r.warn.join()==='圖的下方沒有掃到牆，先當成外牆畫出來：請核對','只掃到三面牆：照樣畫出來，說哪一邊沒有掃到（'+(r.warn||r.err)+'）');ok(/牆太少/.test(rp({walls:room.walls.slice(0,2)}).err),'只有兩面牆：說太少')}
    /* 找得到、找不到 */
    {const two=CADIN.look({floors:[{room},{room:{walls:room.walls.slice(0,5)}}]});ok(two.n===2&&two.J.walls.length===11&&rp({floors:[{room},{room:{walls:room.walls.slice(0,5)}}]}).warn.some(w=>/2 份掃描/.test(w)),'好幾份掃描：用牆最多的，並且說明');
      ok([null,5,'x',[],{},{walls:[]},{segments:[{start:0,end:1},{start:1,end:2},{start:2,end:3}]},{walls:[{id:1},{id:2},{id:3}]},{lines:['a','b','c','d']}].every(j=>CADIN.look(j)===null)&&/沒有掃描的牆/.test(rp({foo:1}).err)&&/沒有位置/.test(rp({walls:[{id:1},{id:2},{id:3}]}).err),'不是平面資料（例如逐字稿的 segments）不會誤認');
      const o=CADIN.outline({name:'甲山安檢所',lat:23.75,plan:{rooms:[{title:'機房',size:3}],n:[1,2]}});ok(o==='{name、lat、plan{rooms[1]{title、size}、n[2]}}'&&!/甲山|23|機房/.test(o),'讀不懂時只列欄位名稱，不列內容（名稱、座標不會出現在截圖裡）：'+o)}
    /* ZIP 裡先看哪一個 */
    {const e=(name,us=5000)=>({name,us}),L=CADIN.jsonOrder([e('manifest.json'),...Array.from({length:124},(_,i)=>e(`frames/frame_${i}.json`)),e('plan.json'),e('edited/floor-1-scene.json'),e('edited/floor-0-scene.json'),e('raw/captured-room.json',90000),e('photo.jpg'),e('big.json',9e7),e('tiny.json',5)]).map(x=>x.name);
      ok(L.slice(0,4).join()==='raw/captured-room.json,edited/floor-0-scene.json,edited/floor-1-scene.json,plan.json'&&L.length===6&&L.filter(n=>/frame_/.test(n)).length===1,'原始掃描、場景檔、平面檔先看；清單和相機的每一格最後，每一格只留一份：'+L)}
    {const b=(...a)=>String.fromCharCode(...a),T=[['%PDF-1.4','a','PDF'],[b(137)+'PNG\r\n','a','圖片'],[b(255,216,255,224),'a.zip','圖片'],[b(0,0,0,32)+'ftypheic','a','圖片'],['<?xml version="1.0"?><svg xmlns','a','SVG 向量圖'],['glTF'+b(2,0,0,0),'a','3D 模型'],['<!DOCTYPE html>','a','網頁'],['Floor,Room\n1,A','rooms.csv','表格'],['0\r\nSECTION\r\n2\r\nHEADER','a.dxf',''],['{"walls":[','a.json',''],['999\nx\n0\nSECTION','plan.txt','']];ok(T.every(([h,n,w])=>CADIN.notScan(h,n)===w),'看檔頭分得出 PDF、圖片、SVG、3D 模型、網頁、表格；DXF、JSON 不會誤判')}
    /* 壞掉、亂改過的檔案：不可以當掉，畫得出來的圖每個數字都要正常 */
    {let sd=7;const rnd=n=>(sd=(sd*1103515245+12345)&0x7fffffff)%n,JUNK=[null,'',NaN,'x',-1,0,1e9,[],{},[1,2],{x:1},'<b>',true],src=[room,scene,...Object.values(SC.PLANS).map(f=>f())];let good=0,bad='';
      for(let i=0;i<260&&!bad;i++){const j=cp(src[i%src.length]);for(let n=1+rnd(6);n--;){let o=j;for(let d=0;d<9;d++){const k=Object.keys(o),q=k[rnd(k.length)];if(q==null)break;if(o[q]&&typeof o[q]==='object'&&rnd(5)){o=o[q];continue}o[q]=JUNK[rnd(JUNK.length)];break}}
        try{const r=rp(j);if(!r.err){good++;const P=r.plan,N=[P.FW,P.FD,P.RH||0,...P.walls.flatMap(w=>[w.x1,w.y1,w.x2,w.y2]),...P.openings.flatMap(q=>[q.s,q.w]),...P.objs.flatMap(q=>[q.x,q.y,q.r,q.w||0,q.d||0,q.h||0])];if(!N.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<2e5))bad='數字不正常 '+i;}}catch(e){bad=i+' '+e.message}}
      ok(!bad&&good>60,`亂改過的檔案 260 份：不會當掉，畫得出來的 ${good} 份數字都正常 ${bad}`)}}
  ok(['A-WALL-EXTR:wall','A-WALL-PATT:skip','A-DOOR-SWNG:door','A-GLAZ:window','Floor:floor','A-ANNO-TTLB:skip','0:other','窗:window','Furniture:skip','A-FLOR-CASE:skip','OBJECTS:skip'].every(x=>{const [l,r]=x.split(':');return CADIN.roleOf(l)===r}),'圖層名稱判斷用途')}
// DAE（COLLADA 1.4.1）寫出：結構、參照、數量、名稱合法性
{const sq={c:'#C8955E',mat:'木地板',p:[0,0,0,1,0,0,1,0,1,0,0,1],n:[0,1,0,0,1,0,0,1,0,0,1,0],i:[0,1,2,0,2,3]};
  const gl={c:'#8fc3e8',a:0.35,mat:'玻璃',p:[0,0,0,1,0,0,0,1,0],i:[0,1,2]};
  const tree={name:'王公館 3房2廳（測試）',children:[{name:'外牆 北（含窗）',parts:[sq,gl]},{name:'空群組',children:[{name:'',parts:[]}]},{name:'<b>&"x',parts:[sq]},{name:'12 號櫃',parts:[{c:'bad',p:[0,0,0,1,0,0,0,0,1],i:[0,1,2]}]}]};
  const x=DAE.write(tree,'2026-01-01T00:00:00Z');
  ok(x.startsWith('<?xml')&&x.includes('<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">'),'DAE 有 XML 宣告與 COLLADA 1.4.1 根元素');
  const names=[...x.matchAll(/ name="([^"]*)"/g)].map(q=>q[1]);ok(names.length>=6&&names.every(n=>/^[\p{L}_][\p{L}\p{Nd}._-]*$/u.test(n)),'所有 name 都是合法 NCName：'+names.join(','));
  ok(!x.includes('空群組'),'沒有幾何的空群組不輸出');
  const ids=[...x.matchAll(/ id="([^"]+)"/g)].map(q=>q[1]);ok(new Set(ids).size===ids.length,'id 不重複');
  const refs=[...x.matchAll(/(?:url|target|source)="#([^"]+)"/g)].map(q=>q[1]);ok(refs.length>0&&refs.every(r=>ids.includes(r)),'所有 # 參照都指得到');
  ok([...x.matchAll(/<triangles material="([^"]+)"/g)].every(q=>ids.includes(q[1])),'三角形的材質符號都有對應材質');
  ok([...x.matchAll(/<float_array id="[^"]+" count="(\d+)">([^<]*)<\/float_array>/g)].every(q=>+q[1]===q[2].trim().split(/\s+/).length),'float_array 的 count 與數字個數相符');
  ok([...x.matchAll(/<triangles material="[^"]+" count="(\d+)">[\s\S]*?<p>([^<]*)<\/p>/g)].every(q=>q[2].trim().split(/\s+/).length===+q[1]*6),'三角形 count 與索引數相符（頂點＋法向量兩組）');
  ok(x.includes('<transparent opaque="A_ONE">')&&(x.match(/<material /g)||[]).length===3,'玻璃輸出半透明、同色同透明度共用材質（3 種）');
  ok(x.includes('0.784 0.584 0.369 1'),'色碼轉成 0～1 的 RGB');
  ok(/<unit name="meter" meter="1"\/>/.test(x)&&x.includes('<up_axis>Y_UP</up_axis>'),'單位公尺、Y 軸朝上');
  const st=[];let bad=false;for(const q of x.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)[^>]*?(\/?)>/g)){if(q[3])continue;if(q[1]){if(st.pop()!==q[2])bad=true}else st.push(q[2])}ok(!bad&&!st.length,'XML 標籤正確配對');
  let threw=false;try{DAE.write({name:'空',children:[{name:'x',parts:[{c:'#FFFFFF',p:[],i:[]}]}]})}catch(e){threw=true}ok(threw,'整棵樹沒有幾何時丟出錯誤（不交出空檔案）');
  ok(DAE.nc('12 牆')==='_12_牆'&&DAE.nc('外牆（北）')==='外牆_北'&&DAE.nc('')==='_'&&DAE.nc('-a')==='_-a','名稱轉 NCName 的邊界情況')}
// ===== 無線電固定臺：設備清洗、編號、單位、搜尋、匯入合併 =====
{const now='2026-12-20T03:00:00.000Z';
  // 數字：空白是 null（沒量），不是 0；全形、逗號小數點都收；看不懂回 NaN
  ok(RA.num('')===null&&RA.num(null)===null&&RA.num('  ')===null,'空白數字 → null（不可當成 0）');
  ok(RA.num('13.6')===13.6&&RA.num('１３．６')===13.6&&RA.num('13,6')===13.6&&RA.num('0')===0,'數字：半形、全形、逗號小數點、0');
  ok(Number.isNaN(RA.num('12V'))&&Number.isNaN(RA.num('1,000.5'))&&Number.isNaN(RA.num('abc')),'看不懂的數字 → NaN');
  ok(RA.parse('bat.vNom','12').v===12&&RA.parse('bat.vNom','').v===null,'額定電壓：數字與空白');
  ok(/數字/.test(RA.parse('bat.vNom','十二').err)&&/0～1000/.test(RA.parse('bat.vNom','1001').err)&&/0～1000/.test(RA.parse('bat.vNom','-1').err),'額定電壓：非數字、超出上限、負數都擋下並說明');
  ok(RA.parse('installed','2026-02-30').err&&RA.parse('installed','').v===''&&RA.parse('installed','2025-03-01').v==='2025-03-01','日期：不存在的日期擋下、空白可以');
  ok(RA.parse('code','  APX6500-001\n').v==='APX6500-001'&&RA.parse('code','x'.repeat(99)).v.length===40,'單行文字去頭尾空白與換行、長度上限');
  ok(RA.parse('note','第一行\n第二行\u0007').v==='第一行\n第二行 ','多行備註保留換行、去控制字元');
  ok(RA.parse('nope','1').err,'不認得的欄位回錯誤');
  ok(RA.parseMHz('156.8').v===156.8&&RA.parseMHz('').v===null&&RA.parseMHz('0').err&&RA.parseMHz('abc').err&&RA.parseMHz('100001').err,'頻率 MHz：正常、空白、0、非數字、超過上限');
  // 新設備：預設型號、沒有預設任何量測數值
  const b=RA.blank('s1',now);ok(b.model==='Motorola APX 6500'&&b.bat.vNom===null&&b.bat.ah===null&&b.ant.h===null&&b.fdr.len===null,'新設備不預填任何電壓、容量等數值');
  // 清洗：惡意／壞掉的匯入資料
  const evil=RA.cleanStation({id:'<img src=x>',code:'<script>alert(1)</script>',unit:'不是物件',bat:{vNom:'9e99',ah:-5,installed:'昨天'},
    freqs:[{mhz:'156.8',use:'主頻'},{mhz:'abc'},{mhz:null,use:''},...Array(80).fill({mhz:1})],kind:'__proto__',tpl:'x',created:'nope',extra:{a:1},__proto__:{polluted:1}},'fresh1');
  ok(evil.id==='fresh1','不合法的 id 換成新 id');
  ok(evil.code==='<script>alert(1)</script>'.slice(0,40),'文字原樣保存（畫面輸出時由 esc() 處理），只限長度');
  ok(evil.unit.br===''&&evil.bat.vNom===null&&evil.bat.ah===null&&evil.bat.installed==='','壞掉的單位、超大數字、負數、亂寫的日期都清成空白');
  ok(evil.freqs.length===50&&evil.freqs[0].mhz===156.8&&evil.freqs[0].use==='主頻'&&evil.freqs[1].mhz===1,'頻率清單最多 50 筆、壞值清成空白、清完全空的列丟掉');
  ok(RA.cleanStation({freqs:[{mhz:'abc',use:'備用'}]},'z').freqs[0].mhz===null,'頻率看不懂但有用途：保留列、頻率空白');
  ok(RA.parse('installed','2024-02-29').v==='2024-02-29'&&RA.parse('installed','2025-02-29').err&&RA.parse('installed','2026-13-01').err,'閏年 2/29、平年 2/29、13 月');
  ok(evil.kind==='fixed'&&evil.tpl==='apx6500-fixed-v1'&&evil.created===''&&!('extra' in evil)&&({}).polluted===undefined,'未知類別、範本、時間與多餘欄位不收；不會污染原型');
  ok(RA.cleanStation(null,'z').id==='z'&&RA.cleanStation({id:7},'z').id==='z'&&RA.cleanStation({model:''},'z').model==='Motorola APX 6500','null 與空型號');
  const good=RA.cleanStation({...b,code:'APX6500-001',bat:{...b.bat,vNom:12,ah:100,type:'鉛酸（VRLA／AGM）'}},'x');
  ok(good.id==='s1'&&good.bat.vNom===12&&good.bat.ah===100&&good.created===now&&good.updated===now,'正常資料清洗後不變');
  ok(JSON.stringify(RA.cleanStation(good,'x'))===JSON.stringify(good),'清洗兩次結果相同');
  // 編號：全形半形、大小寫、空白視為相同
  const L=[{...b,id:'a',code:'APX6500-001',sn:'SN123'},{...b,id:'b',code:'APX6500-009'},{...b,id:'c',code:'其他-5'}];
  ok(RA.dupCode(L,'ａｐｘ6500－001','x')&&RA.dupCode(L,' apx6500-001 ','x').id==='a','重複編號：全形、小寫、空白都抓得到');
  ok(!RA.dupCode(L,'APX6500-001','a')&&!RA.dupCode(L,'','x')&&!RA.dupCode(L,'APX6500-002','x'),'自己不算重複、空白不比對');
  ok(RA.dupSn(L,'sn123','x').id==='a'&&!RA.dupSn(L,'','x'),'重複序號');
  ok(RA.nextCode(L)==='APX6500-010'&&RA.nextCode([])==='APX6500-001'&&RA.nextCode([{code:'APX6500-1000'}])==='APX6500-1001','自動編號取最大號 +1');
  {const x=RA.cleanStation({id:'s1',code:'APX6500-001',sn:'A1',installed:'2026-01-02',unit:{br:'甲',grp:'乙',post:'丙'},psu:{model:'SP-200',sn:'P1'},bat:{installed:'2026-01-02',ah:100},sv:{host:'二樓'}},'z'),j=JSON.stringify(x),y=RA.copyStation(x,'s2','APX6500-002',now);
    ok(y.id==='s2'&&y.code==='APX6500-002'&&!y.sn&&!y.psu.sn&&!y.installed&&!y.bat.installed&&y.created===now&&y.unit.br==='甲'&&y.unit.grp==='乙'&&y.unit.post===''&&y.psu.model==='SP-200'&&y.bat.ah===100&&y.sv.host==='二樓','複製設備：安檢所、序號、安裝日期不帶（名稱就是地點，照抄會掛著別的地點），其他沿用');y.sv.host='x';ok(JSON.stringify(x)===j,'複製設備不會改到原本的')}
  // 單位
  const U=[{br:'甲分署',grp:'一隊',post:'A所'},{br:'甲分署',grp:'一隊',post:'B所'},{br:'甲分署',grp:'二隊',post:'C所'},{br:'乙分署',grp:'三隊',post:'D所'}];
  ok(RA.mergeUnits(U,[{br:'甲分署 ',grp:'一隊',post:'A所'},{br:'',grp:'',post:''},{br:'丙分署'}]).length===5,'單位合併：去重複、全空的不收');
  ok(RA.mergeUnits(Array.from({length:600},(_,i)=>({br:'分署'+i})),[]).length===500,'單位最多 500 筆');
  ok(RA.opts(U,'br',{}).length===2&&RA.opts(U,'grp',{br:'甲分署'}).join()==='一隊,二隊'&&RA.opts(U,'post',{br:'甲分署',grp:'一隊'}).join()==='A所,B所','下拉建議依上一層篩選');
  ok(RA.opts(U,'post',{}).length===4,'上一層沒填就全列');
  const ST=[{...b,id:'p',code:'X1',unit:{...U[0]}},{...b,id:'q',code:'X2',unit:{...U[0]}},{...b,id:'r',code:'X3',unit:{br:'',grp:'',post:''}}];
  const us=RA.units(U,ST);ok(us.length===4&&us.find(u=>u.post==='A所').n===2&&us.find(u=>u.post==='D所').n===0,'單位清單含設備數');
  const rn=RA.renameUnit(U,ST,U[0],{br:'甲分署',grp:'一隊',post:'A所（新）'});
  ok(rn.changed.length===2&&ST[0].unit.post==='A所（新）'&&rn.units.some(u=>u.post==='A所（新）')&&!rn.units.some(u=>u.post==='A所'),'單位改名：設定與設備一起改');
  ok(RA.renameUnit(U,ST,U[1],{br:'',grp:'',post:''}).err,'單位不能改成全空白');
  ok(RA.cleanCfg({units:'x'}).units.length===0&&RA.cleanCfg(null).v===1,'設定清洗');
  // 分組與搜尋
  const G=RA.group(ST);ok(G.length===2&&G[G.length-1].label==='未填單位'&&G[0].label==='甲分署 › 一隊','分組：未填單位排最後');
  /* 安檢所名稱的順序和編號相反：清單要照編號，編號 10 排在 2 後面，沒編號的最後 */
  {const L=[['N-10','A所'],['','A所'],['N-1','C所'],['N-2','B所'],['N-3','A所']].map(([code,post],i)=>({...b,id:'g'+i,code,unit:{br:'甲分署',grp:'一隊',post}}));ok(RA.group(L)[0].list.map(x=>x.code).join()==='N-1,N-2,N-3,N-10,','清單照設備編號排')}
  // 使用年限
  ok(RA.ageText('2024-09-20','2026-12-20')==='2 年 3 個月'&&RA.ageText('2026-12-01','2026-12-20')==='未滿 1 個月'&&RA.ageText('2026-01-21','2026-12-20')==='10 個月','使用年限');
  ok(RA.ageText('2025-12-20','2026-12-20')==='1 年'&&RA.ageText('2027-01-01','2026-12-20')==='安裝日期在未來，請確認'&&RA.ageText('','2026-12-20')==='','整年、未來日期、沒填');
  // 匯入合併：較新的覆蓋、手機上較新的保留、同編號不同 id 回報
  const loc=[{...b,id:'a',code:'K1',updated:'2026-12-10T00:00:00.000Z'},{...b,id:'b',code:'K2',updated:'2026-12-15T00:00:00.000Z'}];
  const mg=RA.mergeStations(loc,[{...b,id:'a',code:'K1',note:'新',updated:'2026-12-12T00:00:00.000Z'},{...b,id:'b',code:'K2',note:'舊',updated:'2026-12-01T00:00:00.000Z'},{...b,id:'c',code:'k1'},{...b,id:'d',code:'K9'}]);
  ok(mg.add===2&&mg.upd===1&&mg.skip===1&&mg.dup===1&&mg.list.length===4,'匯入合併計數');
  ok(mg.list.find(s=>s.id==='a').note==='新'&&mg.list.find(s=>s.id==='b').note===''&&loc[0].note==='','較新的覆蓋、較舊的略過、不改到原陣列');
  ok(mg.changed.map(s=>s.id).join()==='a,c,d','只回報要寫入的設備');
  ok(RA.K.st==='radio:st:'&&RA.K.cfg==='radio:cfg'&&!'photo:'.startsWith(RA.K.st),'key 前綴不和照片、案場衝突');
  /* 會勘紀錄 */
  const sv=RA.cleanStation({sv:{date:'2026-12-21',host:'二樓值班臺旁',floors:'4',fh:'3.2',feed:'沿樓梯間\r\n上頂樓',gnd:'<b>x</b>',bat:'x'.repeat(200),wifi:'舊資料',bogus:1}},'v').sv;
  ok(sv.date==='2026-12-21'&&sv.host==='二樓值班臺旁'&&sv.floors===4&&sv.fh===3.2&&sv.feed==='沿樓梯間\n上頂樓'&&sv.bat.length===80&&!('bogus' in sv)&&!('wifi' in sv),'會勘欄位：數字轉型、多行保留換行、限長、不收未知欄位');
  ok(RA.cleanStation({sv:{floors:-1,fh:'abc',date:'2026-02-30'}},'v').sv.floors===null&&RA.cleanStation({sv:{fh:'abc'}},'v').sv.fh===null&&RA.cleanStation({sv:{date:'2026-02-30'}},'v').sv.date==='','會勘欄位：負數、看不懂、不存在的日期 → 空白');
  ok(RA.cleanStation({sv:'壞掉'},'v').sv.host===''&&RA.blank('q').sv.floors===null,'舊資料沒有會勘欄位：補空白');
  ok(RA.rise({floors:4,fh:3.2})===12.8&&RA.rise({floors:4,fh:null})===null&&RA.rise(null)===null,'饋線垂直段＝樓層數 × 樓高，缺一個就不估');
}
// 配線：清洗、長度、材料清單
{let n=0;const nid=()=>'r'+(++n),B={x0:0,y0:0,x1:10000,y1:8000};
  const L=RT.clean([{k:'feed',pts:[[0,0],[3000,0],[3000,4000],[3000,4000],[99999,4000]],up:12.8,ext:6},{k:'pwr',pts:[[100,100],[1100,100]],via:'壞',upVia:'pvc'},
    {k:'gnd',pts:[[0,0],[0,2000]],up:'12.8',ext:2,via:'none'},{k:'蛇'},null,{k:'lan',id:'<x>',pts:'x',spec:'Cat6\u0007',note:'a'.repeat(300)}],B,nid);
  ok(L.length===4&&L[0].pts.length===4&&L[0].pts[3][0]===10000&&L[0].pts[3][1]===4000,'不認得的種類丟掉、重複點合併、點夾回外框內');
  ok(L[1].via==='tray'&&L[1].upVia==='pvc'&&L[2].up===12.8&&L[3].id!=='<x>'&&/^r\d+$/.test(L[3].id)&&L[3].pts.length===0&&L[3].spec==='Cat6'&&L[3].note.length===120,'管槽白名單、數字轉型、id 不合法換新、文字去控制字元與限長');
  const f=RT.len(L[0]);ok(f.plan===14&&f.tot===32.8&&f.buy===37,'長度：平面 3+4+7 m＋垂直 12.8＋延伸 6 ＝ 32.8 m，採購含一成餘裕進位 37 m');
  const Bm=RT.bom(L),g=nm=>Bm.find(b=>b.name===nm)||{};
  ok(g('同軸饋線').n===37&&g('電源線（專用迴路）').n===2&&g('接地線').n===19&&!Bm.some(b=>b.name==='網路線'),'線材依種類合計；沒畫路線的網路線不列');
  ok(g('室內線槽').n===Math.ceil((14+1)*1.1)&&g('戶外 PVC 管').n===Math.ceil((12.8+6+12.8+2)*1.1),'線槽＝平面段（via 室內）、PVC＝垂直＋延伸段；選「不另加」的不算');
  ok(g('同軸避雷器').n===2&&/天線端、主機端/.test(g('同軸避雷器').note)&&g('N 型接頭').n===2,'每條饋線配 2 組避雷器（天線端、主機端）、2 個 N 型接頭');
  ok(RT.toWork(L).every(w=>w.cat==='無線電'&&WK.find(w.name)&&WK.find(w.name).unit===w.unit),'轉成工項：品名與單位都在工項庫「無線電」類');
  ok(RT.clean(Array(80).fill({k:'pwr',pts:[[0,0],[1,1]]}),B,nid).length===RT.MAXR&&RT.clean([{k:'pwr',pts:Array.from({length:500},(_,i)=>[i,i])}],B,nid)[0].pts.length===RT.MAXP,'路線數與點數有上限');
  {const BB={x0:0,y0:0,x1:5000,y1:5000},mk=()=>RT.make('feed','m',[[1000,1000],[3000,1000],[3000,4000],[4000,4000]]),J=r=>JSON.stringify(r.pts);let r=mk();
    ok(RT.move(r,-50,0,BB)&&J(r)==='[[950,1000],[2950,1000],[2950,4000],[3950,4000]]','整條平移形狀不變');RT.move(r,9000,0,BB);ok(J(r)==='[[2000,1000],[4000,1000],[4000,4000],[5000,4000]]'&&!RT.move(r,50,0,BB),'整條推到外框就停，形狀不會被壓扁');
    r=mk();RT.move(r,0,200,BB,1);ok(J(r)==='[[1000,1200],[3000,1200],[3000,4000],[4000,4000]]','只移第 2 點往下：同一段水平線一起走，線不變斜');RT.move(r,300,0,BB,1);ok(J(r)==='[[1000,1200],[3300,1200],[3300,4000],[4000,4000]]','只移第 2 點往右：同一段垂直線一起走');
    ok(!RT.move(r,10,0,BB,9),'沒有這個點：不動作')}
  /* 線槽／PVC 管 */
  {const A=RT.area(6000,8000),J=x=>JSON.stringify(x);ok(A.x0===-3000&&A.y1===11000,'戶外管線可以畫到外框外 3 公尺');
    const Q=RT.clean([{k:'tray',pts:[[100,100],[5100,100],[5100,3100]],spec:'60×40',via:'pvc',z:'2.35'},{k:'pvc',pts:[[-90000,0],[0,0]],spec:'',z:-1},{k:'tray',pts:[[0,0],[1,0]],z:''},{k:'constructor',pts:[]},{k:'__proto__',pts:[]}],A,nid);
    ok(Q.length===3&&Q[0].via==='tray'&&Q[0].upVia==='tray'&&Q[0].z===2.35&&Q[1].z===0.3&&Q[1].pts[0][0]===-3000&&Q[2].z===2.4,'槽管清洗：種類固定、高度錯的用預設、夾在可畫範圍、不收怪種類');
    ok(J(RT.size({k:'tray',spec:'100x50'}))==='{"w":100,"h":50}'&&J(RT.size({k:'pvc',spec:'35 mm'}))==='{"w":35,"h":35}'&&J(RT.size({k:'tray',spec:'８０＊４０'}))==='{"w":80,"h":40}'&&J(RT.size({k:'tray',spec:'大的'}))==='{"w":60,"h":40}'&&J(RT.size({k:'pvc',spec:'99999'}))==='{"w":28,"h":28}','規格文字認得寬×高、管徑、全形；看不懂或離譜就用預設');
    ok(J(RT.band([[0,0],[1000,0],[1000,1000]],100))==='[[0,50],[950,50],[950,1000],[1050,1000],[1050,-50],[0,-50]]'&&RT.band([[0,0]],100).length===0,'槽管外形：轉角斜接');
    ok(RT.band([[0,0],[1000,0],[500,0]],100).every(q=>q.every(v=>Number.isFinite(v)&&Math.abs(v)<=1100)),'折返的線不會噴出長刺');
    ok(RT.bends(Q[0])===1&&RT.bends({pts:[[0,0],[1000,0],[2000,0],[2000,500]]})===1,'轉角數：同方向加點不算');
    const T=(k,pts,o)=>RT.make(k,'t'+(++n),pts,o),tr=T('tray',[[100,100],[5100,100]],{spec:'60×40'}),f=T('feed',[[100,60],[5100,60],[5100,3060]],{up:10,upVia:'pvc'}),pw=T('pwr',[[1000,100],[4000,100]]),cr=T('lan',[[2500,-1000],[2500,1000]]);
    ok(RT.inside([tr,f,pw,cr],tr).map(r=>r.k).join()==='feed,pwr'&&RT.mixed(RT.inside([tr,f,pw,cr],tr))&&!RT.mixed([pw]),'線槽裡走哪些線：沿著走的才算、橫越的不算；電源和訊號同槽要提醒');
    const B1=RT.bom([tr,f,pw]),b=nm=>B1.filter(x=>x.name===nm);ok(b('室內線槽').length===1&&b('室內線槽')[0].n===6&&b('室內線槽')[0].spec==='60×40','有畫線槽：兩條線共用 5 m 槽只算一次（5.5→6）');ok(b('戶外 PVC 管')[0].n===11&&/估/.test(b('戶外 PVC 管')[0].note),'PVC 沒畫：仍用線長估');
    ok(RT.bom([f,pw]).find(x=>x.name==='室內線槽').n===13,'都沒畫線槽：照舊用線長估（8+3 m）');
    const M1=RT.missing([tr,f,pw]);ok(Math.abs(M1.tray-2.8)<=0.2&&!('pvc' in M1),`饋線有約 2.8 m 沒畫到線槽，要提醒（${M1.tray}）`);ok(J(RT.missing([f,pw]))==='{}','完全沒畫線槽時不提醒');
    const W=RT.toWork([tr,T('tray',[[0,0],[2000,0],[2000,2000]],{spec:'100×50'})]);ok(W.filter(w=>w.name==='室內線槽').length===2&&W.some(w=>w.name==='線槽轉角'&&w.n===1)&&W.every(w=>WK.find(w.name)&&WK.find(w.name).unit===w.unit),'兩種規格分開列、轉角另列，品名單位都在工項庫');
    const old=[{name:'室內線槽',spec:'100×50；舊'},{name:'室內線槽',spec:'我改過的'}],hp=RT.pair(W,old),i6=W.findIndex(w=>w.spec.startsWith('60×40')),i1=W.findIndex(w=>w.name==='室內線槽'&&w.spec.startsWith('100×50'));ok(hp[i1]===old[0]&&hp[i6]===old[1]&&hp.filter(Boolean).length===2,'更新工項：規格相同的優先，兩種規格不會互相蓋掉');
    ok(RT.pair(W,[]).every(x=>x===null),'還沒有工項：全部新增');
    const big=RT.clean(Array(50).fill({k:'feed',pts:Array.from({length:200},(_,i)=>[i%2?9000:0,i%3?9000:0])}).map((r,i)=>i%2?r:{...r,k:'tray'}),A,nid),t0=Date.now();RT.missing(big);ok(Date.now()-t0<5000,`惡意的大檔案也算得完（${Date.now()-t0} ms）`);}
  ok(RT.clean('壞掉',B,nid).length===0&&RT.make('feed','z',[[0,0],[100,0]]).id==='z','壞資料回空陣列；make 建新路線');
}
/* 照片標註 */
{const W=1600,H=1200,J=JSON.stringify,D={t:'dim',c:0,z:2,p:[[400,600],[1200,600]],s:'30 cm'};
  ok(MK.dimText('30','cm')==='30 cm'&&MK.dimText(' ３０．５ ','cm')==='30.5 cm'&&MK.dimText('約30cm','cm')==='約30cm'&&MK.dimText('','cm')===''&&MK.dimText('30','')==='30','尺寸文字：純數字補單位、自己打單位就照打的、全形轉半形');
  const L=MK.label(D,W,H);ok(L.x===800&&L.y<600&&L.y+L.h/2<=600,'橫線：字在線的上方、不壓到線');
  ok(MK.label({...D,p:[[1200,600],[400,600]]},W,H).y===L.y,'反方向拉的橫線，字一樣在上方');
  const V=MK.label({...D,p:[[400,200],[400,900]]},W,H);ok(V.y===550&&V.x-V.w/2>400,'直線：字在右邊');
  ok(MK.label({...D,p:[[1590,200],[1590,900]]},W,H).x<1590,'靠右邊緣的直線：字換到左邊');
  const top=MK.label({...D,p:[[400,5],[1200,5]]},W,H);ok(top.y>5&&top.y-top.h/2>=0,'靠上緣的橫線：字換到下面、不跑出照片');
  const tx=MK.label({t:'text',c:0,z:3,p:[[10,10]],s:'主機與電源供應器放在這個位置旁邊要留散熱空間不要擋到走道與消防設備'},W,H);ok(tx.lines.length>1&&tx.lines.every(l=>l)&&tx.x-tx.w/2>=0&&tx.y-tx.h/2>=0&&tx.w<=W,'長文字自動換行、推回照片裡');
  ok(MK.label({...D,s:''},W,H)===null&&MK.label({t:'line',p:D.p,z:2},W,H)===null,'沒填尺寸或不是文字類：沒有字');
  /* 清洗（匯入備份） */
  const bad=[null,1,{t:'constructor',p:[[0,0],[1,1]]},{t:'toString',p:[[0,0],[1,1]]},{t:'dim',p:'x'},{t:'line',p:[[0,0]]},{t:'text',p:[[1,1]],s:''},{t:'rect',p:[[NaN,0],[1,1]]},{t:'line',p:[['1',2],[3,4]]}];
  ok(MK.clean(bad,W,H).length===0&&MK.clean('x',W,H).length===0&&MK.clean([D],0,H).length===0,'壞掉的標註整筆丟掉');
  const c=MK.clean([{t:'dim',c:99,z:'<b>',p:[[-50,20.6],[99999,30],[1,1]],s:'a\n\u0000b'+'x'.repeat(200),evil:'<img>'}],W,H)[0];
  ok(c.c===0&&c.z===2&&J(c.p)==='[[0,21],[1600,30]]'&&c.s.length===60&&!/[\n\u0000]/.test(c.s)&&!('evil' in c),'顏色、粗細、座標、字數都夾在合理範圍，不認得的欄位不留');
  ok(MK.clean(Array(900).fill(D),W,H).length===MK.MAX,'標註數量有上限');ok(J(MK.clean(MK.clean([D],W,H),W,H))===J([D]),'清洗兩次結果一樣');
  /* 手畫線抽稀 */
  const pen=Array.from({length:3000},(_,i)=>[i/2,600+Math.round(200*Math.sin(i/200))]),t=MK.thin(pen,1.5);ok(t.length>10&&t.length<200&&J(t[0])===J(pen[0])&&J(t[t.length-1])===J(pen[2999])&&pen.every(q=>{for(let i=1;i<t.length;i++)if(MK.dist({t:'pen',p:[t[i-1],t[i]]},q[0],q[1],W,H,9)<=1.6)return true;return false}),`手畫線 3000 點抽成 ${t.length} 點，誤差在 1.6 像素內`);
  const zig=Array.from({length:5000},(_,i)=>[i%1600,i%2?0:1200]),z0=Date.now();ok(MK.thin(zig,1).length<=600&&Date.now()-z0<1500,'亂畫一大團也壓在點數上限內、不會卡住');
  /* 點選 */
  const list=[{t:'rect',c:0,z:2,p:[[200,200],[1400,1000]]},D,{t:'mos',c:0,z:2,p:[[100,100],[300,300]]}],T=60;
  ok(MK.pick(list,800,610,W,H,T)===1&&MK.pick(list,800,L.y,W,H,T)===1,'框裡面的尺寸線：點線或點字都選到它，不會選到外面的框');ok(MK.pick(list,800,205,W,H,T)===0&&MK.pick(list,600,850,W,H,T)===0,'點框線或框內空白選到框');
  ok(MK.pick(list,120,120,W,H,T)===2&&MK.pick(list,1550,1150,W,H,T)===-1,'點馬賽克選到馬賽克；空白處選不到');ok(MK.pick([D,{...D}],800,600,W,H,T)===1,'完全重疊時選最後畫的');
  /* 移動與調整 */
  ok(J(MK.move(D,-9999,0,W,H).p)==='[[0,600],[800,600]]'&&J(D.p)==='[[400,600],[1200,600]]','移動停在照片邊緣、形狀不變，原本的物件不會被改到');
  ok(MK.handles(D).length===2&&MK.handles(list[0]).length===4&&MK.handles({t:'text',p:[[1,1]]}).length===0,'控制點：線 2 個、框 4 個、文字沒有');
  for(const i of [0,1,2,3]){const m=MK.drag(list[0],i,700,650,W,H),h=MK.handles(m),o=MK.handles(list[0]);ok(J(h[i])==='[700,650]'&&J(h[(i+2)%4])===J(o[(i+2)%4]),`拉框的第 ${i+1} 個角，對角不動`)}
  ok(!MK.big({t:'line',p:[[5,5],[9,9]]},W,H)&&MK.big(D,W,H)&&!MK.big({t:'rect',p:[[0,0],[500,3]]},W,H),'誤觸的小點不留下標註');
  const mc=MK.cells({t:'mos',p:[[300,100],[100,140]]},W,H);ok(mc.x===100&&mc.w===200&&mc.ny===1&&mc.nx<=6,'馬賽克：40 像素高的字只剩 1 列格子');ok(MK.cells({t:'mos',p:[[0,0],[1600,1200]]},W,H).ny<=8,'大範圍馬賽克格子跟著變大');
  /* 備份裡的編輯紀錄 */
  const S='data:image/jpeg;base64,AAAA';ok(MK.rec({src:S,W,H,m:[D],x:1}).m.length===1&&!('x' in MK.rec({src:S,W,H,m:[D],x:1})),'編輯紀錄正常讀回');
  ok([null,{},{src:'javascript:1',W,H,m:[D]},{src:'data:image/svg+xml;base64,AA',W,H,m:[D]},{src:S,W:0,H,m:[D]},{src:S,W:1e9,H,m:[D]},{src:S,W,H,m:[]}].every(r=>MK.rec(r)===null),'原圖不是圖片、尺寸不合理、沒有標註：不收');
}
/* 案場複製 */
{let k=0;const uid=()=>'n'+(++k),p={id:'p1',name:'王先生',radio:'st1',status:'已完工',photos:['a','b'],items:[{id:'i1',type:'slide',p:{W:1800},renders:[{id:'r1',note:'x'}]},{id:'i2',type:'floor',p:{openings:[{id:'o1',itemId:'i1'},{id:'o2',itemId:'沒有這個'}]},renders:[]}]},s0=JSON.stringify(p);
  const q=PJ.copy(p,{uid,photos:new Map([['a','A'],['r1','R']]),name:'王先生（複本）',status:'丈量中'});
  ok(JSON.stringify(p)===s0&&q.id!=='p1'&&!q.radio&&q.status==='丈量中'&&q.name==='王先生（複本）','複製：原案場不變、id 換新、不連到固定臺');
  ok(q.photos.join()==='A'&&q.items[0].renders[0].id==='R'&&q.items[0].renders[0].note==='x','照片換成新檔案的 id；沒複製成功的不留空連結');
  ok(q.items[0].id!=='i1'&&q.items[1].p.openings[0].itemId===q.items[0].id&&!('itemId' in q.items[1].p.openings[1]),'平面圖門窗連到複本裡的項目，不會改到原案場');
  const n=PJ.copy(p,{uid});ok(n.photos.length===0&&n.items[0].renders.length===0,'不含照片：照片與效果圖都不帶');q.items[0].p.W=1;ok(p.items[0].p.W===1800,'改複本不影響原案場');
  ok(PJ.copyName('王先生',['王先生'])==='王先生（複本）'&&PJ.copyName('王先生（複本）',['王先生','王先生（複本）'])==='王先生（複本 2）'&&PJ.copyName('',[])==='未命名案場（複本）','複本名稱不重複、不會疊好幾層');
  ok(PJ.photoIds(p).join()==='a,b,r1','案場的所有圖檔 id');
}
// 會勘清單、照片分類、點圖放設備（v15）
{ const b=RA.blank('s1','2026-01-01T00:00:00Z');ok(RA.STEPS.length===7&&RA.progress(b).n===0&&RA.progress(b).all===7,'會勘清單 7 列，新的一臺從 0 開始');
  ok(new Set(RA.STEPS.map(q=>q.k)).size===RA.STEPS.length,'步驟代號不重複');
  ok(RA.STEPS.map(q=>q.n).join()==='主機＋電源供應器,控制面板,天線,饋線,電源插座,電瓶,接地系統','清單項目與順序（有電瓶、接地系統，沒有 WiFi）');
  /* WiFi 接收器不再提供，但之前畫過的平面圖要打得開 */
  ok(!!R.byK.rwifi&&!R.search('','').some(c=>c.k==='rwifi')&&!R.search('WiFi 接收器').length&&R.search('電瓶').some(c=>c.k==='rbat')&&R.search('接地').some(c=>c.k==='rgnd'),'WiFi 接收器從家具庫拿掉、舊圖塊還認得；找得到電瓶與接地系統');
  ok(JSON.stringify(RA.cleanTags({a:'wifi',b:'bat'},['a','b']))==='{"b":"bat"}','以前歸在 WiFi 的照片：變成沒分類，不會不見');
  for(const st of RA.STEPS){if(st.obj)ok(!!R.byK[st.obj],'步驟對應的圖塊存在：'+st.obj);if(st.line)ok(Object.hasOwn(RT.K,st.line),'步驟對應的線存在：'+st.line);
    /* 選單的字要存得進欄位（不會被截斷、不會超出數字範圍），否則選了之後畫面顯示的和存的不一樣 */
    for(const f of st.f){ok(!!RA.F[f.p],'欄位存在：'+f.p);for(const o of f.o){const r=RA.parse(f.p,String(o));ok(!r.err&&String(r.v)===String(o),`選項原樣存進去：${f.p} ${o}`)}}}
  b.sv.mast='x';ok(RA.progress(b).n===0,'只填第二個欄位不算完成');b.sv.ant='頂樓女兒牆 東側';ok(RA.progress(b).n===1&&RA.stepDone(b,RA.stepBy.ant),'填了位置才算完成');b.sv.ant='  ';ok(RA.progress(b).n===0,'只有空白不算填');
  const mk=(v,u)=>({...RA.blank('x'),updated:u,sv:{...RA.blank('x').sv,host:v}}),P=RA.picks([mk('舊的','2026-01-01'),mk('新的','2026-02-01'),mk('新的','2026-01-15'),mk('機房內','2026-03-01'),mk('一\n二','2026-03-01'),mk('',''),mk('長'.repeat(70),'2026-04-01')],'sv.host',['機櫃內','機房內']);
  ok(P.join()==='新的,舊的,機櫃內,機房內','選單：打過的排前面（新的在前）、不重複、多行與太長的不放');
  ok(RA.picks([],'sv.floors',[1,2]).join()==='1,2','數字選項轉成文字');
  const T=RA.cleanTags({a:'host',b:'壞的',c:'ant',d:'constructor',__proto__:{a:'x'}},['a','b','d']);ok(JSON.stringify(T)==='{"a":"host"}','照片分類：只留還在的照片與認得的代號');
  ok(JSON.stringify(RA.cleanTags(null,['a']))==='{}'&&JSON.stringify(RA.cleanTags('x',null))==='{}','照片分類：壞資料回空的');
  /* 照片打勾後整批換分類 */
  {const t={a:'host',b:'ant'},ph=['a','b','c','d'],r=RA.retag(t,ph,['a','c','沒有這張'],'gnd');ok(JSON.stringify(r)==='{"a":"gnd","b":"ant","c":"gnd"}'&&JSON.stringify(t)==='{"a":"host","b":"ant"}','打勾的照片移到接地，其他的不動、原本的對照表不改');
    ok(JSON.stringify(RA.retag(r,ph,['a','b'],''))==='{"c":"gnd"}'&&JSON.stringify(RA.retag(r,ph,['b'],'constructor'))==='{"a":"gnd","c":"gnd"}'&&JSON.stringify(RA.retag(undefined,ph,['d'],'bat'))==='{"d":"bat"}','放回「其他」、不認得的項目當成沒分類、原本沒有對照表')}
  ok(RA.STEPS.every(q=>q.s&&q.s.length<=2),'每一項都有縮圖上用的短名');
  /* 饋線選線：30 米內 400、超過用 1/2 */
  ok([[20,'','30 米內：用 400'],[30,'','30 米內：用 400'],[30.5,'','超過 30 米：用 1/2'],[70,'400','現在選的是 400'],[70,'LMR-400','現在選的是 400']].every(([len,type,w])=>RA.cableTip({len,type}).includes(w))&&[[20,'400'],[20,'1/2'],[70,'1/2'],[70,'½'],[70,'7D-FB'],[null,'400'],[0,'']].every(([len,type])=>RA.cableTip({len,type})==='')&&RA.cableTip(null)==='','饋線提示：選對了、沒填長度就不提示');
  let n=0;const uid=()=>'n'+(++n),pr={id:'p',photos:['a','b'],pt:{a:'host',b:'ant'},items:[]},q=PJ.copy(pr,{uid,photos:new Map([['a','A']])});ok(JSON.stringify(q.pt)==='{"A":"host"}'&&pr.pt.b==='ant','複製：照片分類換成新照片的 id，沒複製的拿掉');
  ok(!('pt' in PJ.copy(pr,{uid})),'不帶照片：分類也不帶');
  /* 四面牆：背靠牆、在室內、不壓到牆 */
  const p={FW:6000,FD:5000,ext:200,int:120,RH:2800,walls:[{id:'w1',x1:3000,y1:200,x2:3000,y2:4800,t:120}],openings:[],labels:[],objs:[],paint:{},wallH:{}},c=R.byK.rhost;
  for(const [x,y,ex,ey,r] of [[1500,300,1500,200+c.d/2,0],[1500,4650,1500,4800-c.d/2,180],[250,2500,200+c.d/2,2500,270],[5750,2500,5800-c.d/2,2500,90],[2800,2500,2940-c.d/2,2500,90],[3200,2500,3060+c.d/2,2500,270]]){const o=FL.place(p,'rhost',x,y);ok(o.x===ex&&o.y===ey&&o.r===r,`放設備貼牆 (${x},${y}) → (${o.x},${o.y}) r${o.r}`)}
  {const o=FL.place(p,'rhost',210,210);ok(o.x-c.w/2>=200-1&&o.y-c.d/2>=200-1,'放在牆角：不會卡進另一面牆')}
  {const o=FL.place(p,'rhost',1500,-300);ok(o.y===200+c.d/2,'點到外牆外面一點：還是放在室內')}
  {const o=FL.place(p,'rhost',1500,2500);ok(o.x===1500&&o.y===2500&&o.r===0,'離牆遠：點哪裡放哪裡')}
  {const o=FL.place(p,'rant',1500,150);ok(o.x===1500&&o.y===150&&o.r===0,'天線不貼牆');ok(FL.place(p,'rant',-900,9999).x===0&&FL.place(p,'rant',-900,9999).y===5000,'點到外面：夾在外框內')}
  ok(FL.place(p,'沒有這種',1,1)===null,'不認得的設備不放');
}
// 會勘報告：內容模型（Word 與 PDF 共用）與 Word XML
{ const mk=o=>RA.cleanStation({id:'s1',code:'T-01',...o}),find=(B,t)=>B.filter(b=>b.t===t),tbl=(B,h)=>B.find(b=>b.t==='table'&&b.head[0]===h);
  const txt=B=>JSON.stringify(B);
  /* 全空：不會壞，該印的欄位印「未填」，沒有的章節不出現 */
  const e=mk({}),E=RP.build(e,{plan:null,photos:[]});
  ok(E[0].t==='title'&&find(E,'h').map(b=>b.s).join('|')==='一、基本資料|二、安裝位置與作法|三、注意事項','沒填的報告：只有三章、章號連續');
  ok(tbl(E,'項次').rows.length===RA.STEPS.length&&tbl(E,'項次').rows.every(r=>r[2]==='未填'&&r[3]==='—'),'沒填的項目印「未填」、沒照片印「—」');
  ok(find(E,'photos').length===0&&find(E,'plan').length===0,'沒照片、沒平面圖就不印那一段');
  ok(find(E,'kv')[0].rows.flat().filter(v=>v==='未填').length===4,'單位、地點、座標、日期印「未填」');
  ok(RP.missing(e,false).join('、')==='單位、座標、會勘日期、'+RA.STEPS.map(s=>s.n).join('、')+'、平面圖','還沒填的清單');
  /* 填滿 */
  const x=mk({unit:{br:'甲',grp:'乙',post:'丙'},addr:'測試路 1 號',freqs:'158.725',note:'鑰匙在值班臺',sn:'SN9',psu:{model:'P1',sn:'Q2'},ant:{type:'八木',h:12},geo:{lat:24.5,lng:120.25},sv:{date:'2026-12-22',who:'甲君',host:'桌面',panel:'桌面',ant:'女兒牆',mast:'夾具',floors:4,fh:3.2,feed:'管道間',pwr:'專用插座',gnd:'銅排',bat:'主機旁',note:'第一行\n第二行'}});
  const plan={FW:6400,FD:4900,ext:200,int:120,RH:2800,walls:[],openings:[],labels:[],objs:[],paint:{},wallH:{},routes:RT.clean([{id:'a',k:'feed',via:'tray',upVia:'pvc',pts:[[1000,600],[5000,600]],up:12.8,ext:6,spec:'LMR-400'},{id:'b',k:'pwr',via:'tray',upVia:'none',pts:[[1000,600],[1000,3000]],up:0,ext:0,note:'新增'},{id:'c',k:'lan',via:'none',upVia:'none',pts:[[1000,600]],up:0,ext:0}],null,()=>'n')};
  const ids=['p1','p2','p3','p4','p5'],ph=RP.photos(ids,{p1:'ant',p3:'host',p4:'host',zz:'host',p5:'亂寫'},{p3:{lat:24.5,lng:120.25}});
  ok(ph.map(p=>p.id).join()==='p3,p4,p1,p2,p5'&&ph.map(p=>p.n).join()==='1,2,3,4,5','照片照清單順序編號，沒分類的排最後、維持原順序');
  ok(ph[0].cap==='照片 1　主機＋電源供應器'&&ph[4].cap==='照片 5　其他'&&ph[0].geo==='東經120度15分0.0秒　北緯24度30分0.0秒'&&ph[1].geo==='','照片說明與座標');
  const B=RP.build(x,{plan,size:'640 × 490 cm',photos:ph}),T=txt(B);
  ok(find(B,'h').map(b=>b.s.slice(2)).join('|')==='基本資料|安裝位置與作法|會勘備註|平面圖|配線與線槽|材料估算（含一成餘裕）|注意事項','填滿的報告：章節順序');
  ok(!T.includes('158.725')&&!T.includes('鑰匙'),'核定頻率與設備備註不可以出現在報告裡');
  ok(!/會勘人員|單位代表|簽名|甲君/.test(T),'會勘人員、單位代表、簽名日期不出現在報告裡');
  ok(find(B,'kv')[0].rows.some(r=>r.length===2&&r[0]==='座標'&&r[1]==='東經120度15分0.0秒　北緯24度30分0.0秒'),'座標自己一列，用度分秒');
  ok(T.includes('須由合格電匠／電機技師依用戶用電設備裝置規則確認')&&txt(E).includes('須由合格電匠／電機技師依用戶用電設備裝置規則確認'),'用電的提醒一定要在');
  const st=tbl(B,'項次').rows;ok(st[0][3]==='1、2'&&st[2][3]==='3'&&st[2][2]==='女兒牆\n固定方式：夾具','清單對到照片編號、天線固定方式');
  ok(st[3][2]==='管道間\n往上 4 層樓、每層 3.2 m，垂直約 12.8 m','饋線帶樓層與垂直長度');
  const rt=tbl(B,'種類').rows;ok(rt.length===2&&rt[0][2]===RT.len(plan.routes[0]).tot+' m'&&rt[0][3].includes('垂直 12.8 m＋延伸 6 m')&&rt[1][3].endsWith('新增'),'配線表：只有一個點的線不列、長度與畫面同一個算法');
  ok(tbl(B,'品名').rows.length===RT.bom(plan.routes).length,'材料表與畫面同一份');
  ok(B.filter(b=>b.t==='table').every(b=>b.w.reduce((a,c)=>a+c,0)===100&&b.w.length===b.head.length&&b.al.length===b.head.length&&b.rows.every(r=>r.length===b.head.length&&r.every(v=>typeof v==='string'))),'每張表：欄寬加總 100、每列欄數一致、都是文字');
  ok(RP.missing(x,true).length===0,'都填好就沒有缺項');
  ok(RP.span([1,2,3,5,7,8])==='1～3、5、7、8'&&RP.span([])===''&&RP.span([4])==='4','照片編號合併');
  ok(txt(RP.pairs([['a','1'],['b','2',1],['c','3'],['d','4'],['e','5']]))==='[["a","1"],["b","2"],["c","3","d","4"],["e","5"]]','欄位表：整列的自己一列，順序不變');
  /* 饋線：線材與長度接在作法下面，基本資料不重複列；注意事項不可以再叫人用延長線以外的舊說法 */
  {const f=RP.build(mk({fdr:{type:'400',len:20},sv:{feed:'重拉',floors:3}}),{}),g=RP.build(mk({fdr:{type:'1/2'}}),{});ok(tbl(f,'項次').rows[3][2]==='重拉\n線材 400、長度約 20 m\n往上 3 層樓'&&tbl(g,'項次').rows[3][2]==='未填\n線材 1/2'&&!find(f,'kv')[0].rows.flat().includes('饋線'),'報告：饋線印出線材與長度')}
  ok(T.includes('電源不使用延長線')&&!T.includes('主機使用獨立的專用迴路'),'注意事項：延長線要改成延伸插座');
  /* 只有線、沒有畫線槽：要提醒 */
  ok(RT.warns([]).length===0&&RT.warns(null).length===0,'沒有線就沒有提醒');
  ok(RT.warns(RT.clean([{id:'d',k:'tray',pts:[[0,500],[5000,500]]},{id:'a',k:'feed',via:'tray',upVia:'none',pts:[[0,500],[5000,500]]},{id:'b',k:'pwr',via:'tray',upVia:'none',pts:[[0,520],[5000,520]]}],null,()=>'n')).some(s=>s.includes('同時走電源線和訊號線')),'電源線與饋線同槽要提醒');

  /* Word XML：標籤要成對、特殊字元要跳脫、關聯要對得上 */
  const wf=s=>{const st=[];for(const m of s.replace(/<\?[^>]*\?>/,'').matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)){if(m[4])continue;if(m[1]){if(st.pop()!==m[2])return false}else st.push(m[2])}return !st.length&&!/&(?!(amp|lt|gt|quot);)/.test(s)};
  const y=mk({...x,addr:'A&B <路>"',sv:{...x.sv,note:'甲\u0007\u0000乙\n<w:p>&amp;'}}),imgs=new Map([['plan',{rid:'rId10',w:1700,h:1200}],['p3',{rid:'rId11',w:900,h:1600}]]);
  const P=DX.parts({blocks:RP.build(y,{plan,size:'',photos:ph}),imgs,media:[{rid:'rId10',file:'image1.png',ext:'png'},{rid:'rId11',file:'image2.jpg',ext:'jpg'}],foot:'T&01',title:'T<1>',now:'2026-12-22T00:00:00Z'}),by=Object.fromEntries(P.map(f=>[f.name,f.data])),doc=by['word/document.xml'];
  ok(P.every(f=>wf(f.data)),'每個 XML：標籤成對、& 都跳脫');
  ok(P[0].name==='[Content_Types].xml','[Content_Types].xml 要放第一個');
  ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(doc)&&doc.includes('甲 乙')&&DX.X('甲\u0007\u0000乙\uffff')==='甲乙'&&doc.includes('&lt;w:p&gt;&amp;amp;')&&doc.includes('A&amp;B &lt;路&gt;'),'控制字元拿掉、使用者的角括號不會變成標籤');
  const used=[...doc.matchAll(/r:(?:embed|id)="(rId\d+)"/g)].map(m=>m[1]),rel=[...by['word/_rels/document.xml.rels'].matchAll(/ Id="(rId\d+)"/g)].map(m=>m[1]);ok(used.length===3&&used.every(r=>rel.includes(r))&&new Set(rel).size===rel.length,'圖片與頁尾的關聯都存在、不重複');
  ok((doc.match(/（這張照片讀不到）/g)||[]).length===4&&doc.includes('照片 2　主機＋電源供應器'),'讀不到的照片：編號留著、註明讀不到');
  ok((doc.match(/東經120度15分0\.0秒/g)||[]).length===2,'Word：基本資料與有座標的那張照片都印座標');
  ok(P.filter(f=>f.name.startsWith('word/')&&f.name.endsWith('.xml')).every(f=>by['[Content_Types].xml'].includes('/'+f.name+'"'))&&by['[Content_Types].xml'].includes('Extension="jpg" ContentType="image/jpeg"'),'每個檔案都有登記類型');
  ok([...doc.matchAll(/<w:tbl>.*?<\/w:tbl>/gs)].every(m=>[...m[0].matchAll(/<w:gridCol w:w="(\d+)"/g)].reduce((a,c)=>a+ +c[1],0)===9638),'每張表總寬 17 cm');
  const nums=[...doc.matchAll(/<w:numId w:val="(\d+)"/g)].map(m=>+m[1]);ok(Math.max(...nums)===(by['word/numbering.xml'].match(/<w:num /g)||[]).length,'清單編號都有定義');
  {const [a,b]=DX.fit(1600,1200,8.1,6.6);ok(a===Math.round(8.1*360000)&&near(b/a,0.75,0.001),'橫的照片以寬為準');const [c,d]=DX.fit(500,2000,8.1,6.6);ok(d===Math.round(6.6*360000)&&near(c/d,0.25,0.001),'直的照片以高為準');ok(DX.fit(0,0,8,6).every(v=>v>0),'沒有尺寸也有合理大小')}
  /* 圖片檔頭 */
  {const jpg=[0xff,0xd8,0xff,0xe0,0,4,1,2,0xff,0xff,0xc4,0,3,9,0xff,0xc2,0,17,8,4,176,6,64,3,0,0,0,0];ok(JSON.stringify(DX.jpgSize(Uint8Array.from(jpg)))==='{"h":1200,"w":1600}','JPEG 尺寸（漸進式、有填充位元組、跳過 DHT）');
    ok([[0x89,0x50,0x4e,0x47,13,10,26,10,0,0,0,13],[0x52,0x49,0x46,0x46,1,2,3,4,5,6,7,8],[],[0xff,0xd8,0xff,0xe0,0,0,0,0,0,0,0,0]].every(u=>DX.jpgSize(Uint8Array.from(u))===null),'png、webp、空檔、壞檔回 null，不會卡住')}
}
// 貼文字匯入會勘紀錄（單位名都是虛構的）
{ const J=JSON.stringify,U=(id,post,code,o)=>({...RA.blank(id,'2026-12-0'+(o||1)+'T00:00:00Z'),code:code||'',unit:{br:'甲分署',grp:'第一隊',post}}),val=(b,p)=>b.set[p];
  const TX=`甲山
機櫃：桌下右邊的機櫃
面板：原本位置
饋線：重拉（400）、長度20米
接地：數值ok，箱子壞了，打不開
電源：目前延長線、新增電源

乙水
機櫃：原本位置
面板：原本位置
饋線：重拉（1/2）、長度70米
接地：廳舍接地
電源：電源線加長
`;
  const r=NT.parse(TX),[a,b]=r.blocks;ok(r.blocks.length===2&&a.name==='甲山'&&b.name==='乙水'&&!r.left.length&&!r.cut,'兩段分成兩臺，沒有漏掉的字');
  ok(J(a.set)===J({'sv.host':'桌下右邊的機櫃','sv.panel':'原本位置','sv.feed':'重拉','fdr.type':'400','fdr.len':20,'sv.gnd':'數值ok，箱子壞了，打不開','sv.pwr':'目前延長線、新增電源'}),'每一項放對欄位；饋線分出作法、線材、長度：'+J(a.set));
  ok(val(b,'fdr.type')==='1/2'&&val(b,'fdr.len')===70&&val(b,'sv.feed')==='重拉','二分之一饋線、70 米');
  /* 同樣的內容，各種寫法結果都要一樣 */
  const same=(t,msg)=>{const q=NT.parse(t);ok(J(q.blocks)===J(r.blocks)&&!q.left.length,msg+'：'+J(q).slice(0,300))};
  same(TX.replace(/\n\n/g,'\n'),'兩臺中間沒有空行');same(TX.replace(/\n/g,'\r\n'),'Windows 換行');same(TX.replace(/：/g,' : '),'半形冒號、前後有空白');same(TX.replace(/\n(?=\S)/g,'\n\n'),'每一行中間都空一行');
  same(TX.replace(/^(甲山|乙水)$/gm,'【$1】'),'單位名加括號');same(TX.replace(/^(甲山|乙水)$/gm,'$1：'),'單位名後面有冒號');same(TX.replace(/^(?=.+：)/gm,'• '),'項目前面有圓點');same(TX.replace(/^甲山/,'1. 甲山').replace(/^乙水/m,'2、乙水'),'單位名有編號');
  same(TX.replace(/機櫃：/g,'主機位置：').replace(/面板：/g,'控制面板：').replace(/接地：/g,'接地系統：').replace(/電源：/g,'電源插座：'),'換別的叫法');same(TX.replace(/^(甲山|乙水)$/gm,'單位：$1'),'單位名寫成「單位：」');
  same(TX.replace(/20米/,'約２０公尺').replace(/70米/,'70 M').replace('1/2','½'),'全形數字、公尺、M、½');same(TX.replace(/\n(?=面板|饋線|接地|電源)/g,'，'),'同一臺全部擠在一行');same('\ufeff'+TX.replace(/：/g,'：\u200b')+'\n\n------\n','看不見的字元、分隔線');
  /* 一項寫好幾行、不認得的項目、標題 */
  {const q=NT.parse('會勘紀錄\n\n甲山\n機櫃：桌下\n聯絡窗口：值班臺\n接地：數值ok\n箱子壞了\n備註：頂樓要申請\n下午 3:20 到\n\n以上');ok(q.blocks.length===1&&val(q.blocks[0],'sv.gnd')==='數值ok，箱子壞了'&&val(q.blocks[0],'sv.note')==='聯絡窗口：值班臺\n頂樓要申請\n下午 3:20 到'&&q.left.join('|')==='會勘紀錄|以上','沒寫完的接在上一項、不認得的進備註、標題列在「沒用到」：'+J(q))}
  {const q=NT.parse('甲山\n接地：數值ok\n接地箱：壞了\n接地線：生鏽');ok(val(q.blocks[0],'sv.gnd')==='數值ok，接地箱：壞了，接地線：生鏽','同一項用不同叫法寫了幾次：都留著');
    const p=NT.parse('甲山\n接地：數值ok\n箱子壞了\n接地箱：打不開'),z=NT.parse('甲山\n機櫃：A\n乙水\n機櫃：B');ok(p.blocks.length===1&&val(p.blocks[0],'sv.gnd')==='數值ok，箱子壞了，接地箱：打不開'&&z.blocks.map(v=>v.name+val(v,'sv.host')).join()==='甲山A,乙水B','中間夾一行沒寫完的：還是同一臺；同樣的項目名再出現才是下一臺')}
  {const q=NT.parse('甲山安檢所\n機櫃：桌下\n乙水安檢所\n接地：ok');ok(q.blocks.map(v=>v.name).join()==='甲山安檢所,乙水安檢所','沒有空行、項目也不重複，但看得出是單位名')}
  {const t='甲山\n機櫃：桌下\n乙水\n接地：ok';ok(NT.parse(t).blocks.length===1&&NT.parse(t,v=>v==='乙水').blocks.length===2,'手機裡有的單位名：沒有空行也算新的一臺')}
  {const q=NT.parse('甲山\n日期：115年12月3日\n機櫃：桌下\n\n乙水\n會勘日期：2026/2/30\n機櫃：桌邊');ok(val(q.blocks[0],'sv.date')==='2026-12-03'&&!('sv.date' in q.blocks[1].set)&&val(q.blocks[1],'sv.note')==='會勘日期：2026/2/30','民國年換成西元；不存在的日期放備註，不亂猜')}
  {const long='長'.repeat(100),q=NT.parse('甲山\n機櫃：'+long);ok(val(q.blocks[0],'sv.host').length===80&&val(q.blocks[0],'sv.note')==='主機：'+long,'太長存不下：全文另外放備註')}
  ok(!NT.parse('').blocks.length&&!NT.parse(null).blocks.length&&NT.parse('今天天氣很好').left.join()==='今天天氣很好'&&NT.parse('機櫃：\n面板：').blocks.length===0&&NT.parse('甲山\n\n機櫃：'+'字'.repeat(70000)).cut===true,'空的、看不懂的、只有項目名、太長的文字');
  {const t=Date.now(),q=NT.parse('甲山\n饋線：重拉'+' '.repeat(20000)+'（400）\n機櫃'+'-'.repeat(20000)+'：桌下\n'+'='.repeat(20000)+'乙水\n機櫃：桌邊');ok(Date.now()-t<2000&&val(q.blocks[0],'fdr.type')==='400','幾萬個空白、減號：不會卡住（'+(Date.now()-t)+' ms）')}
  /* 饋線那一行 */
  const f=v=>{const q=NT.feed(v);return [q.text,q.type,q.len].join('|')};
  for(const [v,w] of [['重拉（400）、長度20米','重拉|400|20'],['重拉 1/2吋 饋線 35.5 公尺左右','重拉|1/2|35.5'],['沿用原本','沿用原本||'],['重拉，室內10米、室外20米（400）','重拉，室內10米、室外20米|400|'],['重拉（400），怕不夠再接1/2','重拉（400），怕不夠再接1/2||'],['重拉LMR-400 長度20','重拉|LMR-400|20'],['400、20米','400、20米|400|20'],['線徑3mm','線徑3mm||'],['重拉（400）、長度20米、換避雷器','重拉、換避雷器|400|20'],['長度0米','長度0米||']])ok(f(v)===w,`饋線「${v}」→ ${f(v)}`);
  /* 對到哪一臺 */
  const S=[U('a','甲山港安檢所','APX6500-001',1),U('b','乙水安檢所','APX6500-002',2),U('c','丙川安檢所','APX6500-003',3),U('d','丙川安檢所','APX6500-004',4)],m=n=>NT.match(n,S).join();
  ok(m('甲山')==='a'&&m('乙水安檢所')==='b'&&m('乙水安檢站（12/20）')==='b'&&m('丙川')==='c,d'&&m('apx6500－003 丙川')==='c'&&m('丁湖')===''&&m('')===''&&m('港')==='','單位名對設備：簡稱、全名、括號補充、同名兩臺、寫編號、沒有的');
  ok(NT.match('台南',[U('t','臺南安檢所')]).join()==='t','臺＝台');
  const P=(t,cur,picks,st=S,un=[])=>NT.plan(t,st,un,cur||'',picks),to=p=>p.blocks.map(v=>v.to||'?').join();
  const T3='甲山\n機櫃：1\n\n丙川\n機櫃：2\n\n丁湖\n機櫃：3\n\n丁湖\n面板：4',p3=P(T3);ok(to(p3)==='a,?,new,?'&&J(p3.blocks[1].ids)==='["c","d"]','自動配對；兩臺很像、同一個名字寫兩段：都要使用者自己選');
  ok(J(p3.blocks[2].unit)==='{"br":"甲分署","grp":"第一隊","post":"丁湖安檢所"}','新增的單位：分署與隊沿用最近一臺、補上「安檢所」');
  ok(NT.post('甲山巡邏站(乙水)')==='甲山巡邏站(乙水)'&&NT.post('第二岸巡隊 丁湖')==='丁湖安檢所'&&NT.post('丁湖 分隊')==='丁湖分隊','單位名本來就完整：不再加字');
  ok(P('丁湖\n機櫃：1','','',S,[{br:'乙分署',grp:'第二隊',post:'丁湖哨'}]).blocks[0].unit.post==='丁湖哨','單位清單裡已經有的單位：直接用');
  ok(to(P(T3,'d'))==='a,d,new,?','從某一臺點進來：同名的就放那一臺');ok(to(P('機櫃：1','b'))==='b'&&to(P('機櫃：1'))==='?','沒寫單位名：從哪一臺進來就放哪一臺，從清單進來要自己選');
  ok(to(P('丁湖\n機櫃：1','b'))==='new','那一臺已經是別的單位：不可以硬塞進去');{const e=U('e','','');ok(to(P('丁湖\n機櫃：1','e',null,[e]))==='e','那一臺還沒填單位：放那一臺')}
  ok(to(P(T3,'',{'丙川#1':'c','丁湖#1':'skip','丁湖#2':'new','甲山#1':'沒有這臺'}))==='a,c,skip,new'&&to(P(T3,'',{'丙川#1':'a','丁湖#1':'a'}))==='?,a,new,?','使用者自己選的優先；同一臺不會被兩段用到');
  /* 要存的內容：全是新物件，原本的不動 */
  const x=S[0];x.sv.host='舊位置';x.sv.note='舊備註';x.sv.who='甲君';x.sv.date='2026-12-01';x.sn='SN1';S[3].sv.who='乙君';const S0=J(S);let id=0;
  const mk=(t,picks,o)=>NT.make(P(t,'',picks).blocks,S,{now:'2026-12-23T00:00:00Z',id:()=>'n'+(++id),date:'2026-12-22',...o}),q=mk('甲山\n機櫃：新位置\n備註：新備註\n\n丁湖\n饋線：重拉（400）、長度20米\n人員：丙君\n\n戊谷\n機櫃：x\n\n丙川\n機櫃：y',{'丙川#1':'skip'});
  ok(q.add===2&&q.upd===1&&q.list.map(v=>v.id+v.code).join()==='aAPX6500-001,n1APX6500-005,n2APX6500-006'&&J(S)===S0,'更新 1、新增 2，不要的不做；編號接著排；手上的資料沒有被改到');
  {const [A,B,C]=q.list;ok(A.sv.host==='新位置'&&A.sv.note==='舊備註\n新備註'&&A.sv.date==='2026-12-01'&&A.sn==='SN1'&&A.updated==='2026-12-23T00:00:00Z','更新：文字裡有的才換，備註接在後面，原本的日期、序號不動');
    ok(B.unit.post==='丁湖安檢所'&&B.fdr.type==='400'&&B.fdr.len===20&&B.sv.who==='丙君'&&B.sv.date==='2026-12-22'&&C.sv.who==='乙君'&&J(RA.cleanStation(B))===J(B),'新增：日期用指定的那天，會勘人員沒寫就沿用上一臺');
    const w=mk('甲山\n備註：新備註',{});ok(NT.make(P('甲山\n備註：新備註').blocks,[A],{now:'t',id:()=>'z'}).list[0].sv.note==='舊備註\n新備註'&&w.list.length===1,'同一段再匯入一次：備註不會重複')}
  ok(J(NT.rows(x,{'sv.host':'新位置','fdr.len':20,'sv.note':'新'}))===J([{p:'sv.host',l:'主機',v:'新位置',old:'舊位置'},{p:'fdr.len',l:'長度',v:'20 m',old:''},{p:'sv.note',l:'備註',v:'新',old:''}])&&NT.rows(x,{'sv.host':'舊位置'})[0].old==='','預覽：會被換掉的才列出原本的內容');
  /* 亂數排列各種行：每個字詞都有編號，一定要在某個地方找得到；不可以默默丟掉 */
  {const rd=RND(19),K=['機櫃','面板','天線','饋線','電源','電瓶','接地','接地箱','備註','爬梯','單位','日期','聯絡人'],C=['：',':',' : ','： '];let lost='',bad=0;
    for(let k=0;k<4000&&!lost;k++){let n=0;const w=()=>'字'+(++n)+'號',L=[];for(let i=1+rd(14);i--;){const q=rd(10);L.push(q<2?'':q<4?w():q<5?`【${w()}】`:q<6?`${1+rd(9)}. ${w()}`:q<7?w()+'安檢所':`${rd(4)?'':'• '}${K[rd(K.length)]}${C[rd(4)]}${rd(8)?w():''}${rd(6)?'':`（400）、長度${1+rd(90)}米`}`)}
      const o=P(L.join('\n'),'',null,[]),all=J(o);for(let i=1;i<=n;i++)if(!all.includes('字'+i+'號'))lost=J(L)+' 少了第 '+i+' 個';for(const s of NT.make(o.blocks,[],{now:'',id:()=>'n'}).list)if(J(RA.cleanStation(s))!==J(s))bad++}
    ok(!lost,'亂數文字：沒有任何字不見 '+lost);ok(!bad,'亂數文字：做出來的設備都符合欄位規則')}
}
// 照片座標：EXIF、度分秒
{ const {into,gps:g}=require('./exif.js'),jpg=(le,gps,date)=>Uint8Array.from(into(Buffer.from([0xff,0xd8,0xff,0xd9]),{le,gps,date}));
  const LA=[[24,1],[35,1],[2010,100]],LN=[[120,1],[41,1],[1230,100]];
  for(const le of [false,true]){const r=GE.exif(jpg(le,g('N',LA,'E',LN,[47,10])));ok(r.date===true&&near(r.geo.lat,24.588917,1e-6)&&near(r.geo.lng,120.68675,1e-6)&&r.geo.acc===5&&!('src' in r.geo),'EXIF 座標、誤差、拍攝日期（'+(le?'小':'大')+'端序）');
    ok(GE.text(r.geo)==='東經120度41分12.3秒　北緯24度35分20.1秒','換成度分秒')}
  ok(GE.text(GE.exif(jpg(true,g('S',LA,'W',LN))).geo)==='西經120度41分12.3秒　南緯24度35分20.1秒','南緯、西經');
  ok(near(GE.exif(jpg(false,g('N',[[24,1],[3533500,100000],[0,1]],'E',LN))).geo.lat,24.588917,1e-6),'分有小數、秒是 0 的寫法');
  {const r=GE.exif(jpg(false,null));ok(r.date===true&&!('geo' in r),'拍照時沒開定位：有日期、沒座標');ok(GE.exif(jpg(false,null,'')).date===false,'沒有拍攝日期')}
  ok([g('N',[[24,1],[35,1],[0,0]],'E',LN),g('N',[[0,1],[0,1],[0,1]],'E',[[0,1],[0,1],[0,1]]),g('N',[[99,1],[0,1],[0,1]],'E',LN),g('N',[[24,1]],'E',LN)].every(q=>{const r=GE.exif(jpg(false,q));return r&&r.date&&!('geo' in r)}),'分母 0、剛好 0,0、超出範圍、格數不對：當成沒有座標');
  const J=jpg(false,g('N',LA,'E',LN));let bad=0;for(let k=0;k<J.length;k++){try{const r=GE.exif(J.subarray(0,k));if(r&&r.geo&&GE.text(r.geo)!=='東經120度41分12.3秒　北緯24度35分20.1秒')bad++}catch(e){bad++}}ok(bad===0,'檔案在任何地方被切斷都不會出錯，也不會讀出錯的座標');
  {let n=0;const rnd=RND(7);for(let k=0;k<3000;k++){const u=Uint8Array.from(J);for(let i=0;i<8;i++)u[6+rnd(u.length-6)]=rnd(256);try{const r=GE.exif(u);if(r&&r.geo&&!(Math.abs(r.geo.lat)<=90&&Math.abs(r.geo.lng)<=180))n++}catch(e){n++}}ok(n===0,'亂改內容 3000 次：不出錯、不給出範圍外的座標')}
  {const pre=Uint8Array.from([...'EEExif'].map(c=>c.charCodeAt(0)).concat([0,0,1,2,3,4,5,6,7,8,9])),u=new Uint8Array(pre.length+J.length+5);u.set(pre,5);u.set(J,5+pre.length);ok(!!GE.exif(u.subarray(5)).geo,'前面有假的 Exif 字樣、從陣列中間開始：照樣找得到')}
  ok(GE.exif(new Uint8Array(0))===null&&GE.exif(new Uint8Array(5000).fill(69))===null,'空檔、沒有 EXIF 的檔案');
  /* 度分秒進位與來回換算 */
  ok(GE.dms(24.9999999).join()==='25,0,0'&&GE.dms(-120.5).join()==='120,30,0'&&GE.dms(24.99998).join()==='24,59,59.9','四捨五入會進位，不會出現 60 秒');
  {let n=0;for(let i=0;i<2000;i++){const v=i*0.0607131%180,[d,m,s]=GE.dms(v),r=GE.fromDMS([String(d),String(m),String(s)],'lng');if(m>59||s>=60||r.err||Math.abs(r.v-v)>0.05001/3600+1e-6)n++}ok(n===0,'度分秒來回換算誤差在 0.05 秒內')}
  const D=(a,k)=>GE.fromDMS(a,k||'lng');
  ok(near(D(['１２０','41','12.3']).v,120.68675,1e-6)&&D(['120','','']).v===120&&D(['24.588917','',''],'lat').v===24.588917&&D(['180','0','0']).v===180,'三格換成小數度（全形數字、只填度、直接貼小數度）');
  ok(D(['','','']).v===null&&!('v' in D(['','41',''])) && !D(['','41','']).err,'三格都空＝清掉；度還沒填＝先不算、不跳錯誤');
  ok([['120','60','0'],['120','0','60'],['120','-1','0'],['181','0','0'],['180','0','1'],['-1','0','0'],['a','0','0']].every(a=>!!D(a).err)&&!!D(['91','0','0'],'lat').err,'超出範圍、不是數字要說明');
  /* 清洗 */
  ok([null,'x',{},{lat:'24',lng:120},{lat:NaN,lng:120},{lat:91,lng:0},{lat:0,lng:0},{lat:0.0000001,lng:0}].every(v=>GE.clean(v)===null),'壞的座標不收');
  ok(JSON.stringify(GE.clean({lat:24.1234567,lng:120.1,acc:-1,src:'<b>',x:1}))==='{"lat":24.123457,"lng":120.1}'&&JSON.stringify(GE.clean({lat:1,lng:2,acc:4.2,src:'g'}))==='{"lat":1,"lng":2,"acc":5,"src":"g"}','只留認得的欄位');
  ok(JSON.stringify(GE.cleanMap({a:{lat:1,lng:2},b:{lat:1,lng:2},c:1},['a','c','constructor']))==='{"a":{"lat":1,"lng":2}}'&&JSON.stringify(GE.cleanMap('x',['a']))==='{}','照片座標：只留還在的照片');
  ok(GE.good({lat:1,lng:2})&&GE.good({lat:1,lng:2,acc:100})&&!GE.good({lat:1,lng:2,acc:101})&&!GE.good(null),'誤差超過 100 m 不自動填');
  ok(GE.text(null)===''&&GE.text({lat:null,lng:120})===''&&GE.text(RA.blank('q').geo)==='','缺一個就不算有座標');
  /* 設備座標：清洗、複製 */
  {const s=RA.cleanStation({geo:{lat:24.5,lng:120.25}},'v');ok(s.geo.lat===24.5&&s.geo.lng===120.25&&RA.cleanStation({geo:{lat:'x',lng:999}},'v').geo.lat===null&&RA.cleanStation({geo:{lat:'x',lng:999}},'v').geo.lng===null&&RA.cleanStation({geo:5},'v').geo.lat===null,'設備座標：壞的變空白');
    ok(GE.text(RA.copyStation(s,'w','B','t').geo)===''&&GE.text(s.geo)!=='','複製設備：座標不帶過去，原本的不變')}
  {let n=0;const uid=()=>'n'+(++n),pr={id:'p',photos:['a','b'],pg:{a:{lat:1,lng:2},b:{lat:3,lng:4}},items:[]},q=PJ.copy(pr,{uid,photos:new Map([['a','A']])});ok(JSON.stringify(q.pg)==='{"A":{"lat":1,"lng":2}}'&&!!pr.pg.b,'複製案場：照片座標換成新照片的 id')}
}
// 圖上文字避讓
{ ok(near(TG.inLen({x0:0,y0:0,x1:10,y1:10},[-5,5],[15,5]),10)&&TG.inLen({x0:0,y0:0,x1:10,y1:10},[-5,20],[15,20])===0&&near(TG.inLen({x0:0,y0:0,x1:10,y1:10},[2,2],[5,6]),5),'線段落在框內的長度');
  const dev={x0:0,y0:200,x1:400,y1:500,wt:4},wall={x0:-1000,y0:0,x1:3000,y1:200,wt:3},seg=[[-500,560],[2500,560]],L=(b,s)=>({w:s*180,h:180,c:TG.around(b,s*180,180,36)});
  const hit=(q,l,r)=>{const b=TG.box(q[0],q[1],l.w,l.h);return b.x0<r.x1&&b.x1>r.x0&&b.y0<r.y1&&b.y1>r.y0};
  const l=L(dev,2),[q]=TG.place([l],{rects:[wall,dev],segs:[seg]});ok(!hit(q,l,wall)&&!hit(q,l,dev)&&TG.inLen(TG.box(q[0],q[1],l.w,l.h),...seg)===0,'設備靠牆、前面有線槽：名稱不壓到牆、線、設備');
  const [a]=TG.place([l],{rects:[dev],segs:[]});ok(a[0]===200&&a[1]>500,'沒有東西擋：放在設備下面正中間');
  const two=[L(dev,2),L(dev,2),L(dev,3)],P=TG.place(two,{rects:[wall,dev],segs:[seg]});ok(P.every((p,i)=>P.every((r,j)=>i===j||!hit(p,two[i],TG.box(r[0],r[1],two[j].w,two[j].h)))),'幾個標籤彼此不重疊');
  const r=[[0,0],[3000,0],[3000,800]],c=TG.along(r,900,180,60);ok(c.length>0&&c.every(v=>v.every(Number.isFinite))&&TG.along([[5,5],[5,5]],10,10,1).length===0,'線標籤的候選位置（重複點不會出錯）');
  ok(TG.place([{w:10,h:10,c:[]}],{rects:[],segs:[]})[0]===null,'沒有候選位置回 null');
}
// 設備種類登記：車裝臺、船臺、站臺都是另外加進來的，加了之後固定臺不可以受影響（另開一份，不動到前面測試用的）
{const {RADIO:Q,REPORT:P}=new Function(m[1]+'\nreturn {RADIO,REPORT};')(),J=v=>JSON.stringify(v),raw={id:'s1',code:'A1',sv:{host:'二樓'},zz:{a:'x'}},bf=J(Q.cleanStation(raw,'q'));
  ok(Q.known({})&&Q.known({kind:'fixed'})&&!Q.known({kind:'zz'})&&!Q.known({kind:'toString'}),'認不得的種類要講得出來（不可以當成固定臺存回去）');
  Q.addKind('zz',{n:'測試臺',pre:'ZZ-',F:{'zz.a':['s',5],'zz.n':['n',0,9]},steps:[{k:'zzh',n:'甲項',s:'甲',f:[{p:'zz.a',l:'哪裡',o:x=>[x.code+'一']}]}],
    init(x){x.zz={a:'',n:null,l:[]}},clean(x,o){x.zz.l=Array.isArray(o.zz&&o.zz.l)?o.zz.l.slice(0,2).map(String):[]},renew(x){x.zz.n=null}});
  ok(J(Q.cleanStation(raw,'q'))===bf&&Q.blank('i','t').zz===undefined&&Q.stepsOf({kind:'fixed'}).length===7&&Q.known({kind:'zz'}),'加了新的種類：固定臺的資料和清單都不變');
  const x=Q.cleanStation({id:'z1',kind:'zz',code:'ZZ-004',zz:{a:'  很長很長很長 ',n:'12',l:[1,2,3],bad:1}},'q');
  ok(x.kind==='zz'&&J(x.zz)==='{"a":"很長很長很","n":null,"l":["1","2"]}','新種類的欄位照自己的規格清洗，不認得的丟掉：'+J(x.zz));
  ok(J(Q.optsOf(x,Q.stepsOf(x)[0].f[0]))==='["ZZ-004一"]'&&J(Q.progress(x))==='{"n":1,"all":1,"got":1}'&&Q.stepAt(x,'zz.a').k==='zzh','清單、進度、選項跟著種類走');
  x.zz.n=3;const c=Q.copyStation(x,'z2','ZZ-005','t');ok(c.kind==='zz'&&c.zz.n===null&&c.zz.a===x.zz.a&&x.zz.n===3&&Q.nextCode([x],'ZZ-')==='ZZ-005','複製、編號');
  ok(J(Q.cleanTags({p1:'zzh',p2:'host',p3:'nope'},['p1','p2','p3']))==='{"p1":"zzh","p2":"host"}'&&P.photos(['p1','p2'],{p1:'zzh',p2:'host'},{}).map(o=>o.nm).join()==='主機＋電源供應器,甲項','照片分類認得兩種設備的項目')}
// 搬到無線電大師：設備和它的會勘案場一起走，門窗案場不收，手機上的東西不可以不見
{const mk=(id,sid,ph,it=[],o={})=>({id,...(sid?{radio:sid}:{}),photos:ph,items:it,...o}),st=(id,u,code=id)=>({id,code,updated:u}),J=v=>JSON.stringify(v);
  let r=RN.plan([st('a','2'),st('b','2')],[mk('door',null,['x']),mk('pa','a',['1','2'],[{id:'i',renders:[{id:'r1'}]}]),mk('ghost','沒有這臺',['9'])],[],[]);
  ok(r.mg.add===2&&r.take.length===1&&r.take[0].id==='pa'&&J([...r.photos])==='["1","2","r1"]'&&r.other===1&&!r.drop.length&&!r.kept,'空的手機：只收設備的案場與照片，門窗案場不收；設備認不得的那一個案場不算門窗案場');
  r=RN.plan([st('a','5')],[mk('pa2','a',['1'],[{id:'i'}],{pt:{1:'host'}})],[st('a','3')],[mk('pa','a',['1','7'],[{id:'k'}],{pt:{7:'ant'},pg:{7:{lat:1,lng:2}}})]);
  ok(r.mg.upd===1&&J(r.take[0].photos)==='["1","7"]'&&J(r.take[0].items.map(i=>i.id))==='["i","k"]'&&J(r.take[0].pt)==='{"1":"host","7":"ant"}'&&r.take[0].pg[7].lng===2&&r.kept===1&&J(r.drop)==='["pa"]','檔案比較新：換成檔案的，手機上多的照片和平面圖接在後面');
  r=RN.plan([st('a','3')],[mk('pa2','a',['1'])],[st('a','5')],[mk('pa','a',['1','7'])]);ok(r.mg.skip===1&&!r.take.length&&!r.drop.length,'手機上比較新：整組不動');
  r=RN.plan([st('a','3')],[mk('pa2','a',['1'])],[st('a','3')],[]);ok(r.mg.skip===1&&r.take.length===1,'設備一樣新、但手機上沒有案場（上次只搬到一半）：把案場補進來');
  const a=mk('p','a',['1']),b=mk('p','a',['1']),k=J([a,b]);RN.join(a,b);ok(J([a,b])===k&&RN.join(a,b).pt===undefined,'合併不改到原本的資料')}
// 存到相簿：清單清洗、分批、檔名
{const J=JSON.stringify,K=1e6;ok(J(AL.clean(['a1','a1',7,null,'<img>','x'.repeat(41),'b_-2']))==='["a1","b_-2"]'&&J([AL.clean(null),AL.clean({}),AL.clean('abc')])==='[[],[],[]]'&&AL.clean(Array.from({length:900},(_,i)=>'p'+i)).length===300,'還沒存相簿的清單：只收看得懂的 id、不重複、最多 300');
  const cut=L=>{let n=0,b=0;while(n<L.length&&AL.fit(n,b,L[n]))b+=L[n++];return n};ok(cut(Array(25).fill(3*K))===10&&cut(Array(25).fill(9*K))===4&&cut([90*K,1])===1&&cut([])===0&&cut([1,90*K])===1&&cut([20*K,20*K,1])===2,'一次最多 10 張、40 MB，單張太大也至少送一張');
  /* 分批送完：每一張都送到、每批都不超過 */
  const rnd=RND(9);let bad=0;for(let w=0;w<400;w++){let L=Array.from({length:rnd(40)},()=>1+rnd(15*K)),n=L.length,sent=0,k=0;while(L.length&&k++<99){const c=cut(L),t=L.slice(0,c).reduce((a,b)=>a+b,0);if(!c||c>10||c>1&&t>4e7)bad++;sent+=c;L=L.slice(c)}if(sent!==n)bad++}ok(!bad,'分批送完一張都不會漏：'+bad);
  const u=new Set();ok(['甲_照片1.jpg','甲_照片1.jpg','甲_照片1.jpg','甲_照片1.heic','沒有副檔名','沒有副檔名'].map(n=>AL.name(n,u)).join()==='甲_照片1.jpg,甲_照片1_2.jpg,甲_照片1_3.jpg,甲_照片1.heic,沒有副檔名,沒有副檔名_2','同一次分享的檔名不重複')}
// 照片移到別臺：清單、分類、座標一起走；復原放回原來的位置
{const J=v=>JSON.stringify(v),A={photos:['1','2','3','4'],pt:{1:'host',2:'ant'},pg:{2:{lat:1,lng:2}}},B={photos:['9'],pt:{9:'gnd'}},k=J([A,B]),r=PH.move(A,B,['2','4','沒有這張'],'feed');
  ok(J(r.a)==='{"photos":["1","3"],"pt":{"1":"host"},"pg":{}}'&&J(r.b)==='{"photos":["9","2","4"],"pt":{"2":"feed","4":"feed","9":"gnd"},"pg":{"2":{"lat":1,"lng":2}}}','移到別臺：'+J(r));
  ok(J(PH.move(A,B,['2'],'').b.pt)==='{"9":"gnd"}'&&J(PH.move(A,B,['2'],'亂寫').b.pt)==='{"9":"gnd"}','移到「其他」、認不得的項目：不留分類');ok(J([A,B])===k,'不改到原本的資料');
  /* 移走之後又各加一張、補了座標，再復原 */
  const a2={...r.a,photos:[...r.a.photos,'5']},b2={...r.b,photos:[...r.b.photos,'8'],pg:{...r.b.pg,4:{lat:3,lng:4}}},u=PH.back(a2,b2,['2','4'],A);
  ok(J(u.a.photos)==='["1","2","3","4","5"]'&&J(u.a.pt)==='{"1":"host","2":"ant"}'&&u.a.pg[2].lat===1&&u.a.pg[4].lat===3&&J(u.b)==='{"photos":["9","8"],"pt":{"9":"gnd"},"pg":{}}','復原：回到原來的順序和項目，中間新加的都留著：'+J(u));
  const p=PH.put({id:'p',photos:['1'],pt:{1:'host'},pg:{1:{lat:1,lng:1}}},{photos:['2'],pt:{},pg:{}});ok(J(p)==='{"id":"p","photos":["2"]}','空的分類、座標不留');
  /* 兩支手機各自移照片、加照片，再互相匯入（全部備份或只有一臺）：同一張只在一臺，一張都不可以不見 */
  const rnd=RND(24),pick=L=>L[rnd(L.length)];let t=100,n=0,dup=0,lost=0,miss=0,moved=0;const S=['a','b','c'];
  for(let w=0;w<300;w++){const ph0=()=>({st:S.map(id=>({id,code:id,updated:'100'})),pr:S.map((id,i)=>({id:'p'+id,radio:id,photos:[`${id}1`,`${id}2`,`${id}3`],items:[]}))}),P=[ph0(),ph0()];
    for(let o=0;o<10;o++){const q=pick(P),x=pick(q.st),y=pick(q.st.filter(z=>z!==x)),px=q.pr.find(z=>z.radio===x.id),py=q.pr.find(z=>z.radio===y.id),now=String(++t),f=rnd(4);
      if(f<2&&px.photos.length){const r=PH.move(px,py,[pick(px.photos)],pick(['host','ant','']));PH.put(px,r.a);PH.put(py,r.b);x.updated=y.updated=now;moved++}
      else if(f===2){px.photos=[...px.photos,'n'+t];x.updated=now}
      else{/* q 匯入另一支手機的檔案 */const z=P[1-P.indexOf(q)],one=rnd(2)?pick(S):'',c=v=>JSON.parse(J(v)),fs=c(z.st.filter(v=>!one||v.id===one)),fp=c(z.pr.filter(v=>!one||v.radio===one)),had=q.pr.flatMap(v=>v.photos),r=RN.plan(fs,fp,q.st,q.pr);
        for(const np of r.take){const i=q.pr.findIndex(v=>v.id===np.id);if(i>=0)q.pr[i]=np;else q.pr.unshift(np)}q.pr=q.pr.filter(v=>!r.drop.includes(v.id));q.st=r.mg.list;n++;
        const all=q.pr.flatMap(v=>v.photos),set=new Set(all);if(set.size<all.length)dup++;if(had.some(id=>!set.has(id)))lost++;
        if(r.take.some(np=>fp.some(v=>v.radio===np.radio&&v.photos.some(id=>!set.has(id)))))miss++}}}
  ok(!dup&&!lost&&!miss&&n>500&&moved>800,`兩支手機互相匯入 ${n} 次、移了 ${moved} 張：重複 ${dup}、不見 ${lost}、檔案裡的沒進來 ${miss}`);
  /* 對方移走之後只匯出一臺：這邊的舊位置要跟著拿掉；手機上那一臺比較新就留在手機的位置 */
  const st=(id,u)=>({id,code:id,updated:u}),mk=(id,ph,o={})=>({id:'p'+id,radio:id,photos:ph,items:[],...o});
  let q=RN.plan([st('b','5')],[mk('b',['b1','a1'],{pt:{a1:'ant'}})],[st('a','3'),st('b','3')],[mk('a',['a1','a2'],{pt:{a1:'host'}}),mk('b',['b1'])]);
  ok(J(q.take.map(p=>[p.radio,p.photos.join(),J(p.pt)]))===J([['b','b1,a1','{"a1":"ant"}'],['a','a2',undefined]]),'對方移到 b 再匯出 b：手機的 a 不再有那張：'+J(q.take));
  q=RN.plan([st('b','5')],[mk('b',['b1','a1'])],[st('a','7'),st('b','3')],[mk('a',['a1','a2']),mk('b',['b1'])]);ok(q.take.length===1&&q.take[0].photos.join()==='b1'&&!q.photos.has('a1'),'手機的 a 比較新：照片留在 a，也不拿檔案的蓋掉');
  q=RN.plan([st('a','9'),st('b','3')],[mk('a',['a1','a2']),mk('b',['b1'])],[st('a','5'),st('b','5')],[mk('a',['a2']),mk('b',['b1','a1'])]);ok(q.take.length===1&&q.take[0].photos.join()==='a2'&&!q.kept,'這支手機移到 b 之後，匯入對方還沒移的檔案：照片留在 b，不會跑回 a')}
// 版本：手機靠這個號碼知道有沒有新版（v47 以前上線了手機還是舊的）
{const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8'),V=VN.sw(sw),o=require('../tools/build-radio.js').build(),n=(t,re)=>(t.match(re)||[]).length;
  ok(VN.num(V)>=48&&VN.page(html)===V,`index.html 的 VER 和 sw.js 的 VERSION 要一起改：${VN.page(html)}、${V}`);ok(VN.sw(String(o['sw.js']))===V&&VN.page(String(o['index.html']))===V,'無線電大師也是同一個號碼');
  ok([html,String(o['index.html'])].every(t=>n(t,/const VER='v\d+'/g)===1)&&[sw,String(o['sw.js'])].every(t=>n(t,/const VERSION = 'v\d+'/g)===1),'號碼只寫一個地方，手機才不會看到別的');
  {const all=[html,...fs.readdirSync(path.join(__dirname,'..','radio')).filter(f=>f.endsWith('.js')).map(f=>fs.readFileSync(path.join(__dirname,'..','radio',f),'utf8'))].join('\n');ok(n(all,/navigator\.share\(/g)===1,'分享檔案一律走 share()：直接叫 navigator.share 的話，存到一半會被「自己換新版」打斷')}
  ok(VN.num('v48')===48&&VN.num('v100')>VN.num('v99')&&['','48','v','v1x',' v48','v48 ','v1234567',null,undefined].every(s=>VN.num(s)===0),'版本：照數字比，不是照字排；看不懂的當成沒有');
  ok(VN.sw('<html>請先登入無線網路</html>')===''&&VN.page('')===''&&VN.sw("const VERSION = '48';")==='','拿到的不是自己的檔案（公共無線網路的登入頁）：當成連不上');
  const L=[{v:'v9',t:'a'},{v:'v50',t:'b'},{v:'v48',t:'c'},{v:'v49',t:'d'},{v:'v49',t:'e'}],g=(a,b)=>VN.news(L,a,b).map(q=>q.t).join('');
  ok(g('v48','v49')==='de'&&g('v47','v50')==='bdec'&&g('v49','v49')===''&&g('v50','v49')===''&&g('','v49')==='deca'&&L[0].t==='a','改了什麼：只列還沒看過的、新的在前面，退回舊版不列');
  /* 每次改版都要寫一句，不然手機換好了使用者也看不出來 */
  const A=new Function('canPWA','oldBox','go',`return ${html.match(/const NEWS=(\[[\s\S]*?\]);\nif\(RAPP\)/)[1]}`)(true,()=>'x',()=>{}),B=new Function('radio','PB','go',`const RX={};${fs.readFileSync(path.join(__dirname,'..','radio','news.js'),'utf8')};return RX.news()`)({st:[1]},{},()=>{}),all=[...A,...B];
  ok(all.some(q=>q.v===V),`這一版（${V}）改了什麼還沒寫：兩個 App 都看得到的寫在 index.html 的 NEWS，只有無線電大師的寫在 radio/news.js`);
  ok(all.every(q=>VN.num(q.v)&&VN.num(q.v)<=VN.num(V)&&q.t.length<=90&&!q.b===!q.go&&(!q.if||typeof q.if()==='boolean')),'改了什麼：號碼對、一句話寫得完、有按鈕就有地方去');
  ok(A.every(q=>!/無線電|固定臺|車裝臺|船臺|站臺|會勘|安檢所|饋線|天線|機櫃|電臺|頻率/.test(q.t+(q.b||''))),'丈量大師看得到的不可以提到無線電');ok(B.every(q=>!/站臺|鐵塔/.test(q.t+(q.b||''))),'站臺平常是藏起來的，改了什麼也不可以說出來')}
// 無線電大師的產生工具：同一份原始碼換名稱、圖示、快取代號
{const {build}=require('../tools/build-radio.js'),o=build(),h=o['index.html'];
  ok(['index.html','sw.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'].every(f=>o[f]&&o[f].length>100),'六個檔案都有內容');
  ok(h.includes('<html lang="zh-Hant" data-app="radio">')&&h.includes('<title>無線電大師</title>')&&/<meta name="robots" content="noindex, nofollow">/.test(h)&&!/@@RADIO-(CSS|APP)/.test(h),'名稱換掉、不給搜尋引擎收錄、插入點都有填');
  ok(/const PRE = 'radio-';/.test(o['sw.js'])&&/const PRE = '';/.test(fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8')),'兩個 App 的離線快取代號不同');
  const mf=JSON.parse(o['manifest.webmanifest']);ok(mf.name==='無線電大師'&&mf.icons.every(i=>o[i.src.replace('./','')]),'圖示檔都在');
  let e='';try{new Function(h.match(/<script>([\s\S]*)<\/script>/)[1])}catch(x){e=x.message}ok(!e,'接上去之後語法正確：'+e);
  ok(html.includes('<html lang="zh-Hant">')&&Object.keys(RA.KIND).join()==='fixed','丈量大師本身只有固定臺：'+Object.keys(RA.KIND))}
// ===== 無線電大師自己的純邏輯（radio/*.js 的 @@PURE 區塊接在主程式後面執行；另外一份，不會動到上面的 RADIO） =====
/* cover.js 只有畫面，計算都在 rf.js；news.js 只有「改了什麼」的字 */
const radPure=L=>{const files=L.filter(f=>f!=='cover.js'&&f!=='news.js');return new Function(m[1]+'\n'+files.map(f=>{const t=fs.readFileSync(path.join(__dirname,'..','radio',f),'utf8'),q=t.match(/\/\*@@PURE-START[\s\S]*?\*\/([\s\S]*?)\/\*@@PURE-END\*\//);
  ok(q&&!/\b(document|window|view)\b[.[]/.test(q[1]),f+'：有純邏輯區塊，而且不碰畫面');return q[1]}).join('\n')+`\nreturn {RIN,PHO,RADIO,REPORT,DOCX,KIT,FLOOR,ROOM,ROUTE,NOTES,${files.map(f=>({'issue.js':'ISS','list.js':'LST','rf.js':'RFCORE,RF,COV'})[f]||f.slice(0,-3).toUpperCase()).join()}}`)()};
{const {RADIO:Q,REPORT:P,DOCX:D,KIT:K,CAR:C}=radPure(['kit.js','mob.js','car.js']),now='2026-12-23T00:00:00.000Z',car=(t,o={})=>{const x=Q.blank('c1',now,'car');Object.assign(x.car,{type:t},o);return x},TY=Object.keys(C.T);
  /* 圖旁邊的說明：放得下的時候，一定不重疊、不超出 */
  {const rnd=RND(11);let bad=0;for(let t=0;t<800;t++){const L=Array.from({length:1+rnd(7)},()=>({y:rnd(4000),h:100+rnd(400)})),need=L.reduce((a,q)=>a+q.h+60,0),y1=need+rnd(3000),A=K.stack(L,0,y1,60);
      if(A.some((q,i)=>q.t<-1e-6||q.t+q.h>y1+1e-6||(i&&q.t<A[i-1].t+A[i-1].h+60-1e-6)||(i&&q.y<A[i-1].y)))bad++}ok(!bad,'圖旁的說明不重疊、不超出、順序和設備一樣：'+bad)}
  ok(K.wrap('後車廂右側（夾式）',9).join('|')==='後車廂右側|（夾式）'&&K.wrap('中控臺下方',9).join('|')==='中控臺下方'&&K.wrap('一二三四五六七八九十',9).join('|')==='一二三四五六七八九|十'&&K.wrap('字'.repeat(40),9).length===3&&/…$/.test(K.wrap('字'.repeat(40),9)[2]),'位置名稱斷行');
  ok(Q.KIND.car&&Q.stepsOf({kind:'car'}).map(s=>s.k).join()==='chost,cpanel,cant,cgps,cwifi,cpwr'&&Object.keys(Q.KIND).join()==='fixed,car','車裝臺登記好了：六個架設項目');
  ok(TY.map(t=>C.T[t].n).join('、')==='轎車、休旅車、皮卡、貨車（卡旺）、廂型車','車種');
  /* 位置名稱就是存檔內容：同一項不可重複、存得進 40 個字、每一個都在車上、每一個都有說明 */
  for(const t of TY){const T=C.T[t],x=car(t),HW=T.W/2+170;for(const d of C.DEV){const L=C.opts(x,d.f);ok(L.length>=2&&new Set(L).size===L.length&&L.every(n=>n.length<=40&&!/#|undefined/.test(n)&&Q.parse('car.'+d.f,n).v===n),`${T.n}・${d.n}：位置不重複、存得進欄位`);
      for(const n of L){x.car[d.f]=n;const p=C.plan(x).P[d.f];ok(p.ok&&!p.own&&Math.abs(p.x)<=HW&&p.y>=0&&p.y<=T.L&&p.z>0&&p.z<2.3&&C.tip(x,d.f).length>10,`${T.n}・${n}：在車上、有說明`)}x.car[d.f]=''}
    const S=C.shape(t),xs=S.o.flatMap(q=>q.pts).flat();ok(xs.every(Number.isFinite)&&S.o.length>12&&S.o.every(q=>q.pts.every(([a,b])=>Math.abs(a)<=T.W/2+200&&b>=-5&&b<=T.L+5)),T.n+'：車身線條都在範圍內')}
  /* 位置只能新增、不可以改名或拿掉，不然使用者存過的會變成「自己打的」。新增時把 tests/car-names.json 一起補上 */
  {const N=JSON.parse(fs.readFileSync(path.join(__dirname,'car-names.json'),'utf8'));let gone=[],add=[];for(const t of TY)for(const d of C.DEV){const L=C.opts(car(t),d.f),M=N[t][d.f];gone.push(...M.filter(n=>!L.includes(n)));add.push(...L.filter(n=>!M.includes(n)))}ok(!gone.length&&!add.length,'車上的位置名稱沒有改：不見 '+gone+'；還沒登記 '+add)}
  /* 面板可以裝副駕駛前方手套箱：在副駕駛側、儀表板後緣、面板線不超過 5 m；安全氣囊的提醒，清單和報告都要有 */
  for(const t of TY){const x=car(t,{panel:'副駕駛前方手套箱',gps:C.T[t].gps.some(o=>/引擎蓋右側/.test(o[0]))?'引擎蓋右側（磁吸）':''}),p=C.plan(x).P.panel,B=JSON.stringify(C.report(x,[]));ok(p.x>300&&p.y>C.T[t].dash[0]&&p.y<=C.T[t].dash[1]&&C.lenOf(x,'panel')<=5&&!C.warns(x).length&&/安全氣囊/.test(C.tip(x,'panel'))&&/安全氣囊通常在那裡/.test(C.must(x,'panel'))&&B.includes(C.must(x,'panel'))&&(!x.car.gps||B.includes('先確認天線耐得住')),C.T[t].n+'：面板裝在副駕駛前方手套箱');
    ok(C.opts(car(t),'panel')[0]==='中控臺下方'&&C.must(car(t),'panel')===''&&C.must(car(t,{panel:'手套箱旁邊'}),'panel')===''&&C.must(car(''),'panel')==='','建議的位置不變；沒選手套箱就不提醒');
    /* GPS：車內、車外分得出來，每種車都有車外的位置；建議的還是車內儀表板 */
    const G=C.opts(car(t),'gps'),I=G.filter(n=>C.inOut(t,n)==='車內'),O=G.filter(n=>C.inOut(t,n)==='車外');ok(I.length+O.length===G.length&&I.every(n=>/玻璃/.test(n))&&O.length>=7&&O.every(n=>/磁吸|車外/.test(n))&&['前方','中間','後方','右側','左側'].every(k=>O.includes(`車頂${k}（磁吸）`))&&G[0]==='儀表板中間（靠前擋風玻璃）'&&C.inOut(t,'車頂天窗旁')===''&&C.inOut('',G[0])==='',C.T[t].n+'：GPS 車內 '+I.length+'、車外 '+O.length)}
  /* 放車外離無線電天線太近一樣要提醒 */
  ok(/GPS 離無線電天線只有/.test(C.warns(car('sedan',{gps:'後車廂蓋右側（磁吸）'})).map(q=>q.s).join())&&!C.warns(car('sedan',{gps:'後車廂蓋左側（磁吸）'})).length&&/GPS 離無線電天線只有/.test(C.warns(car('truck',{gps:'貨斗前擋板右側（車外）'})).map(q=>q.s).join()),'GPS 貼在後車廂蓋、離天線不到 1 m：會提醒');
  /* 使用者訂的順序：主機＝副駕駛座下 → 駕駛座下 → 後車廂；天線＝夾後車廂（和主機同側）→ 吸盤 → 引擎蓋 */
  for(const t of ['sedan','suv','van'])ok(/^副駕駛座下面,駕駛座下面,後車廂右側,後車廂左側/.test(C.opts(car(t),'host').join()),C.T[t].n+'：主機的優先順序');
  ok(/^副駕駛座下面,駕駛座下面,後座/.test(C.opts(car('pickup'),'host').join())&&C.plan(car('truck')).S.host==='座椅後面（副駕駛側）'&&C.opts(car('truck'),'host').includes('副駕駛座下面')&&/引擎/.test(C.tip(car('truck'),'host')),'皮卡沒有後車廂改放後座；卡旺引擎在副駕駛座下，建議放座椅後面，但還是選得到');
  for(const t of TY)for(const h of C.T[t].host){const x=car(t,{host:h[0]}),L=C.opts(x,'ant'),kind=n=>/引擎蓋|支架/.test(n)?2:/吸盤/.test(n)?1:0,ks=L.map(kind),side=Math.sign(h[1])||1,y=C.plan(x);ok(ks.every((k,i)=>!i||k>=ks[i-1])&&Math.sign(y.P.ant.x)===side&&(h[1]?L[0].includes(side>0?'右':'左'):true),`${C.T[t].n}・主機在${h[0]}：天線先夾後面同一側，再吸盤，再引擎蓋`)}
  /* 不管主機、天線放哪裡，GPS 與 WiFi 的建議位置都離天線 1 m 以上，也不會疊在主機上。只有廂型車主機放後車廂會超過面板線 5 m */
  {let n=0,far=[];for(const t of TY)for(const h of C.T[t].host)for(const a of C.opts(car(t,{host:h[0]}),'ant')){const x=car(t,{host:h[0],ant:a}),y=C.plan(x),w=C.warns(x);n++;ok(C.dist(y.P.gps,y.P.ant)>=1&&C.dist(y.P.wifi,y.P.ant)>=1&&C.dist(y.P.wifi,y.P.host)>=.3,`${C.T[t].n}・${h[0]}・${a}：GPS、WiFi 離天線 1 m 以上`);for(const q of w)far.push(t+q.f+h[0].slice(0,3))}ok(n>150&&[...new Set(far)].join()==='vanpanel後車廂','會跳的提醒只有「廂型車主機放後車廂，面板線超過 5 m」：'+[...new Set(far)])}
  /* 線長 */
  for(const t of TY){const x=car(t),y=C.plan(x),L=C.cables(x);ok(L.length===5&&L.every(c=>{const a=c.pts[0],b=c.pts[c.pts.length-1],d=y.P[c.f],h=y.P.host;return a[0]===d.x&&a[1]===d.y&&b[0]===h.x&&Math.abs(b[1]-h.y)<130&&c.len>=C.dist(d,h)&&c.len<12&&c.len*2===Math.round(c.len*2)&&!c.ok}),C.T[t].n+'：線從設備接到主機，長度比直線長、進位到半公尺')}
  {const a=car('sedan'),b=car('sedan',{L:5200});ok(C.plan(b).L===5200&&C.plan(b).W===1780&&C.plan(b).P.ant.y>C.plan(a).P.ant.y&&C.lenOf(b,'ant')>=C.lenOf(a,'ant'),'填了實車長度：位置照比例，線長跟著變')}
  /* 建議 → 確認 */
  {const x=car('sedan'),L=C.left(x);ok(L.length===7&&L[6].f==='pwr'&&Q.progress(x).n===0&&C.missing(x).join()==='車牌,單位,日期,主機,控制面板,無線電天線,GPS 天線,WiFi 天線,電瓶,電從哪裡拉','還沒選的都列出來：'+C.missing(x));
    for(const q of L)x.car[q.f]=q.v;ok(!C.left(x).length&&Q.progress(x).n===6&&C.cables(x).every(c=>c.ok)&&!C.warns(x).length,'全部照建議：六項都完成、沒有提醒')}
  /* 移動 */
  {const x=car('sedan'),p0=C.plan(x).P.ant;ok(C.move(x,'ant',-50,0)&&x.car.ant==='後車廂右側（夾式）'&&C.plan(x).P.ant.x===p0.x-50&&x.car.pos.ant.join()==='-50,0','移動還沒確認的設備＝選了建議的位置');
    let k=0;while(C.move(x,'ant',50,0)&&k<99)k++;ok(k>2&&k<20&&C.plan(x).P.ant.x<=1780/2+150&&!C.move(x,'ant',50,0),'移到車邊就停');k=0;while(C.move(x,'ant',0,-50)&&k<200)k++;ok(C.plan(x).P.ant.y===0,'移到車頭就停');ok(!C.move(x,'沒有這個',50,0)&&!C.move(car(''),'ant',50,0),'沒有這個設備、還沒選車種：不動作')}
  {const x=car('sedan',{gps:'車頂天窗旁'});ok(C.plan(x).P.gps.own&&/自己打的位置/.test(C.warns(x)[0].s)&&C.opts(x,'gps')[0]===C.plan(x).S.gps,'自己打的位置：先放在建議的地方，提醒去平面圖移');C.move(x,'gps',50,0);ok(!C.warns(x).length&&x.car.gps==='車頂天窗旁','移過之後就不再提醒')}
  /* 換車種 */
  {const x=car('sedan',{host:'後車廂右側',panel:'中控臺下方',ant:'我自己打的',bat:'引擎室左側',pwr:C.PWR[0],pos:{host:[50,0]}}),g=C.retype(x,'truck');ok(g.join()==='主機,電瓶'&&x.car.type==='truck'&&!x.car.host&&!x.car.bat&&x.car.panel==='中控臺下方'&&x.car.ant==='我自己打的'&&x.car.pwr===C.PWR[0]&&!Object.keys(x.car.pos).length,'換車種：新車沒有的位置清掉並講出來，其他留著：'+g);
    {const y=car('sedan',{host:'副駕駛座下面'});ok(C.retype(y,'truck').join()==='主機'&&!y.car.host,'轎車換成卡旺：座椅下面是引擎，主機要重選');y.car.host='副駕駛座下面';ok(!C.retype(y,'truck').length&&y.car.host==='副駕駛座下面','同一種車再選一次：不動')}
    ok(!C.retype(x,'truck').length&&(C.retype(x,'沒有這種'),x.car.type==='')&&C.plan(x)===null&&!C.opts(x,'host').length&&!C.cables(x).length&&!C.bom(x).length&&!C.warns(x).length&&C.tip(x,'ant')==='','沒有車種：什麼都不算，也不會出錯')}
  /* 讀檔清洗 */
  {const x=Q.cleanStation({kind:'car',code:'A',car:{type:'__proto__',plate:'P'.repeat(99),L:'5e9',W:-1,host:7,ant:'X'.repeat(99),pos:{ant:['a',1],gps:[1e9,-1e9],host:[0,0],bat:[10.4,3],x:[1,1]}}},'c9');ok(x.car.type===''&&x.car.plate.length===20&&x.car.L===null&&x.car.W===null&&x.car.host==='7'&&x.car.ant.length===40&&JSON.stringify(x.car.pos)==='{"gps":[6000,-6000],"bat":[10,3]}','惡意檔案：車種、尺寸、位移都清洗過：'+JSON.stringify(x.car));
    ok(JSON.stringify(Q.cleanStation(x,'c9'))===JSON.stringify(x)&&Q.cleanStation({kind:'car',car:'不是物件'},'z').car.type===''&&Q.cleanStation({kind:'car'},'z').car.pos,'清洗兩次一樣；沒有車輛資料也不會壞')}
  {const x=car('pickup',{plate:'ABC-1234',make:'甲牌',host:'駕駛座下面',pos:{ant:[50,0]}});x.code='APX6500-V001';x.unit.post='乙水安檢所';const y=Q.copyStation(x,'c2',Q.nextCode([x],Q.kindOf(x).pre),now);ok(y.car.plate===''&&y.unit.post===x.unit.post&&y.car.make==='甲牌'&&y.car.host==='駕駛座下面'&&y.car.pos.ant.join()==='50,0'&&y.code==='APX6500-V002'&&y.car!==x.car&&y.car.pos!==x.car.pos,'複製車裝臺：位置照抄、車牌清空、編號接下去：'+y.code);}
  /* 報告 */
  {const x=car('truck',{plate:'<b>&"',host:'座椅後面（駕駛側）'});x.code='APX6500-V001';x.note='不可以印出來的備註';x.sv.who='王小明';x.sv.date='2026-12-23';x.sv.note='座椅後面有工具箱';const ph=[{id:'a',n:1,k:'chost',cap:'主機'},{id:'b',n:2,k:'chost',cap:'主機'}],B=C.report(x,ph),t=JSON.stringify(B),H=B.filter(b=>b.t==='h').map(b=>b.s);
    ok(H.join()==='一、基本資料,二、架設位置,三、備註,四、注意事項,五、車子平面圖,六、材料（估算）','架設報告的章節：'+H);ok(/座椅後面（駕駛側）/.test(t)&&/（建議，尚未確認）/.test(t)&&!/座椅後面（駕駛側）（建議/.test(t)&&JSON.stringify(B.find(b=>b.t==='table').rows[0]).includes('1、2'),'確認過的照印，沒確認的註明是建議，照片寫號碼');
    ok(!/不可以印出來|王小明/.test(t),'設備備註、規劃人員不印在報告');const z=D.parts({blocks:B.filter(b=>b.t!=='photos'),imgs:new Map([['plan',{rid:'rId10',w:1000,h:1200}]]),media:[{rid:'rId10',file:'image1.png',ext:'png'}],foot:'頁尾',title:'架設報告',now}).find(f=>f.name==='word/document.xml').data;ok(z.includes('&lt;b&gt;&amp;')&&z.includes('rId10'),'Word：車牌裡的特殊字元有轉換、車子平面圖有放進去');
    ok(C.report(car(''),[]).filter(b=>b.t==='h').length===2,'沒選車種：只有基本資料和注意事項');ok(C.report(car(''),ph).some(b=>b.t==='photos'&&b.items.length===2),'沒選車種：先加的照片照樣印');const b=C.bom(x);ok(b[0].name==='天線座'&&b[0].spec==='夾式'&&b.every(q=>q.n>0&&q.unit)&&b.some(q=>/保險絲/.test(q.name)),'材料表')}
}
// ===== 船臺：船型、架設位置、雷達與磁羅經、12 V／24 V、側面圖、架設報告（建議、移動、報告和車裝臺共用 mob.js） =====
{const {RADIO:Q,REPORT:P,DOCX:D,MOB:M,CAR:C,BOAT:B}=radPure(['kit.js','mob.js','car.js','boat.js']),now='2026-12-24T00:00:00.000Z',boat=(t,o={})=>{const x=Q.blank('b1',now,'boat');Object.assign(x.boat,{type:t},o);return x},TY=Object.keys(B.T),J=JSON.stringify,A=x=>B.warns(x).map(w=>w.s).join('｜'),name=t=>B.T[t].n;
  ok(Object.keys(Q.KIND).join()==='fixed,car,boat'&&Q.KIND.boat.pre==='APX6500-B'&&Q.stepsOf({kind:'boat'}).map(s=>s.k).join()==='bhost,bpanel,bant,bfeed,bgps,bwifi,bpwr,bgnd,bold','船臺登記好了：九個架設項目');
  ok(TY.map(name).join('、')==='充氣艇、多功能艇（12 m 級）、巡邏艇（35 噸級）、巡邏艇（100 噸級）','船型');
  {const a=Q.blank('b1',now,'boat'),c=Q.blank('c1',now,'car');ok(a.boat&&!a.car&&c.car&&!c.boat,'船臺和車裝臺的資料分開放')}
  for(const s of Q.stepsOf({kind:'boat'}))for(const f of s.f)if(Array.isArray(f.o))ok(f.o.length>=2&&new Set(f.o).size===f.o.length&&f.o.every(v=>Q.parse(f.p,v).v===v),`${s.n}・${f.l}：選項不重複、存得進欄位`);
  /* 曲線遇到重複的點（要有角的地方）不會多繞一個小圈 */
  {const L=M.curve([[0,0],[0,0],[100,0],[100,0],[100,100],[100,100]],false),len=L.slice(1).reduce((t,p,i)=>t+Math.hypot(p[0]-L[i][0],p[1]-L[i][1]),0);ok(len<206&&L.every(([x,y])=>x>-1&&x<108&&y>-8&&y<101),'轉角不會打圈：'+len.toFixed(1))}
  /* 每個位置：名稱不重複、存得進 40 個字、在船身裡面、大船的在畫得到的範圍內、有說明 */
  const half=(t,y)=>{const d=B.T[t].deck||[[0,0],[900,900],[1275,2000],[1275,6720]];for(let i=1;i<d.length;i++)if(d[i][1]>=y&&d[i][1]>d[i-1][1])return d[i-1][0]+(d[i][0]-d[i-1][0])*(y-d[i-1][1])/(d[i][1]-d[i-1][1]);return d[d.length-1][0]};
  for(const t of TY){const s=B.T[t],[w0,w1]=s.win||[0,s.L],[s0,s1]=s.sw||[0,s.L];for(const d of B.DEV){const x=boat(t),L=B.opts(x,d.f);ok(L.length>=2&&new Set(L).size===L.length&&L.every(n=>n.length<=40&&!/#|undefined/.test(n)&&Q.parse('boat.'+d.f,n).v===n),`${s.n}・${d.n}：位置不重複、存得進欄位`);
      for(const n of L){x.boat[d.f]=n;const p=B.plan(x).P[d.f],off=/^沒有/.test(n);ok(p.ok&&!p.own&&!!p.off===off&&(off||(Math.abs(p.x)<=half(t,p.y)&&p.y>=w0&&p.y<=w1&&p.y>=s0&&p.y<=s1&&p.z>0&&p.z<16&&B.tip(x,d.f).length>10)),`${s.n}・${n}：在船上、畫得到、有說明`)}x.boat[d.f]=''}
    /* 俯視、側面的線條都是有效的數字，而且沒有超出船身 */
    const S=B.shape(t).o,F=B.profile(t);ok(S.length>=10&&S.every(q=>q.pts.every(([a,b])=>Math.abs(a)<=s.W/2+30&&b>=-5&&b<=s.L+5)),s.n+'：俯視圖的線條都在範圍內');ok(F.length>4&&F.every(q=>q.pts.every(([z,y])=>Number.isFinite(z)&&z>-2500&&z<16000&&y>=-5&&y<=s.L+600)),s.n+'：側面圖的線條都在範圍內')}
  /* 位置只能新增、不可以改名或拿掉。新增時把 tests/boat-names.json 一起補上 */
  {const N=JSON.parse(fs.readFileSync(path.join(__dirname,'boat-names.json'),'utf8')),gone=[],add=[];for(const t of TY)for(const d of B.DEV){const L=B.opts(boat(t),d.f),O=N[t][d.f];gone.push(...O.filter(n=>!L.includes(n)));add.push(...L.filter(n=>!O.includes(n)))}ok(!gone.length&&!add.length,'船上的位置名稱沒有改：不見 '+gone+'；還沒登記 '+add)}
  /* 大船只畫一段：切出來的線和填色都在範圍內，切口不畫線；沒切到的原封不動 */
  {const rnd=RND(25);let bad=0,seen=0;for(let i=0;i<600;i++){const p=Array.from({length:3+rnd(6)},()=>[rnd(4000)-2000,rnd(9000)]),y0=1000+rnd(3000),y1=y0+500+rnd(3000),z=B.cut(p,true,y0,y1),al=[...z.f,...z.l.flat()];if(!al.length)continue;seen++;
      if(al.some(([a,b])=>!Number.isFinite(a)||b<y0-1e-6||b>y1+1e-6))bad++;for(const l of z.l)for(let k=1;k<l.length;k++)if((Math.abs(l[k][1]-y0)<1e-9&&Math.abs(l[k-1][1]-y0)<1e-9)||(Math.abs(l[k][1]-y1)<1e-9&&Math.abs(l[k-1][1]-y1)<1e-9))bad++}
    const sq=[[0,0],[10,0],[10,10],[0,10]],w=B.cut(sq,true,-5,20),v=B.cut([[0,0],[0,100]],false,20,60);ok(seen>300&&!bad&&J(w.f)===J(sq)&&w.l.length===1&&w.l[0].length===5&&J(v.l)==='[[[0,20],[0,60]]]'&&!v.f.length&&!B.cut(sq,true,50,60).l.length,'只畫駕駛艙附近：切得乾淨，切口不畫線：'+bad+'/'+seen)}
  /* 全部用建議的位置：巡邏艇和多功能艇沒有提醒；充氣艇的操控臺太小，面板一定離磁羅經不到 1 m，要講出來 */
  for(const t of TY)ok(B.warns(boat(t)).map(w=>w.f).join()===(t==='rib'?'panel':''),name(t)+'：建議的位置互相不衝突：'+A(boat(t)));
  ok(/發射各看一次/.test(A(boat('rib')))&&/還沒確認，先照圖上的位置算/.test(A(boat('rib')))&&!B.warns(boat('rib',{comp:'沒有磁羅經'})).length,'充氣艇：講清楚裝好後怎麼檢查；沒有磁羅經就不提醒');
  /* 雷達、磁羅經、主機、天線不管在哪裡：還有合適的位置時，GPS、WiFi 的建議一定守住距離，也不在雷達波束裡 */
  {let n=0,bad=[];for(const t of TY)for(const radar of ['',...B.opts(boat(t),'radar')])for(const comp of ['',...B.opts(boat(t),'comp')])for(const host of B.opts(boat(t),'host'))for(const ant of B.opts(boat(t,{host}),'ant')){const x=boat(t,{radar,comp,host,ant}),R=B.plan(x).P,d=B.dist;n++;
      const fine=f=>B.opts(x,f).some(o=>{const p=B.plan({...x,boat:{...x.boat,[f]:o}}).P[f];return f==='gps'?d(p,R.ant)>=1&&d(p,R.radar)>=1&&!B.inBeam(p,R.radar):d(p,R.ant)>=1});
      if((d(R.gps,R.ant)<1||d(R.gps,R.radar)<1||B.inBeam(R.gps,R.radar))&&fine('gps'))bad.push(t+'gps');if(d(R.wifi,R.ant)<1&&fine('wifi'))bad.push(t+'wifi');if(d(R.wifi,R.host)<.3||d(R.bat,R.host)<.3)bad.push(t+'疊在主機上')}
    ok(n>700&&!bad.length,`${n} 種組合：GPS、WiFi 的建議都守住距離：`+bad.slice(0,5))}
  /* 天線、面板先放和主機同一側，WiFi 放天線的另一側；多功能艇的駕駛座在右邊，面板不換邊，駕駛才按得到。雷達太近就換地方 */
  for(const t of ['cab','ptl','big'])for(const s of ['右側','左側']){const x=boat(t,{host:'操控臺下方'+s}),y=B.plan(x);ok(y.S.ant.endsWith(s)&&y.S.panel.endsWith(t==='cab'?'右側':s)&&!y.S.wifi.endsWith(s)&&B.lenOf(x,'panel')<=5,`${name(t)}・主機在${s}：天線同一側、WiFi 在另一側、面板駕駛按得到`)}
  ok(B.plan(boat('cab')).S.ant==='駕駛艙頂右側'&&B.plan(boat('cab',{radar:'駕駛艙頂中間'})).S.ant==='雷達架右側'&&/天線離雷達只有 1 m，要 1.2 m 以上/.test(A(boat('cab',{radar:'駕駛艙頂中間',ant:'駕駛艙頂右側'})))&&!B.warns(boat('cab',{radar:'沒有雷達',ant:'雷達架右側'})).length,'雷達在艙頂：天線改建議雷達架；沒有雷達就不提醒');
  /* 雷達波束：上下各 12.5 度 */
  {const r={x:0,y:0,z:10},at=(y,z)=>({x:0,y,z});ok(B.inBeam(at(4000,10),r)&&B.inBeam(at(4000,10.88),r)&&!B.inBeam(at(4000,10.9),r)&&!B.inBeam(at(4000,9.1),r)&&!B.inBeam({...at(4000,10),off:true},r)&&!B.inBeam(at(4000,10),{...r,off:true}),'波束的角度');
    const x=boat('ptl',{gps:'駕駛艙頂右側的欄杆',radar:'駕駛艙頂中間'});ok(/會被雷達波束掃到/.test(A(x))&&B.warns(x).find(w=>/波束/.test(w.s)).f==='gps'&&!/波束/.test(A(boat('ptl',{gps:'駕駛艙頂右側的欄杆',radar:'桅桿上面'}))),'GPS 和雷達差不多高：會提醒')}
  ok(/鋁合金的艙頂會擋住 GPS/.test(A(boat('ptl',{gps:'操控臺上靠前擋玻璃'})))&&!/擋住 GPS/.test(A(boat('cab',{gps:'操控臺上靠前擋玻璃'})))&&/鋼的艙頂/.test(A(boat('cab',{gps:'操控臺上靠前擋玻璃',hull:'鋼'}))),'金屬艙頂底下收不到 GPS：照船體材質提醒');
  ok(/主機離磁羅經只有/.test(A(boat('rib',{host:'操控臺櫃內',comp:'操控臺上面中間'})))&&!/還沒確認/.test(A(boat('rib',{host:'操控臺櫃內',comp:'操控臺上面中間',radar:'沒有雷達'}))),'主機離磁羅經太近：會提醒；確認過就不再說「還沒確認」');
  ok(/超過 5 m/.test(A(boat('cab',{host:'駕駛艙後壁'})))&&/超過 30 米：改用 1\/2/.test(A(boat('big',{L:150000,pos:{ant:[0,20000]}})))&&B.bom(boat('big',{L:150000,pos:{ant:[0,20000]}})).find(q=>q.name==='饋線').spec==='1/2'&&B.bom(boat('cab')).find(q=>q.name==='饋線').spec==='400','面板線最長 5 m；饋線 30 米內 400、超過 1/2');
  /* 船上幾伏特：主機只能吃 12 V 系統 */
  for(const [v,n,k] of [['12 V',12,false],['24 V',24,true],['28V',28,true],['２４Ｖ',24,true],['13.8 V',13.8,false],['直流 32 伏特',32,true],['不知道',null,false],['',null,false]]){const x=boat('ptl',{volt:v}),b=B.bom(x);ok(B.volts(x)===n&&B.conv(x)===k&&b.some(q=>q.name==='降壓器')===k&&/一定要加降壓器/.test(B.volTip(x))===k&&(n!=null||/先看配電盤/.test(B.volTip(x))),`船上電壓「${v}」：${k?'要':'不用'}加降壓器`)}
  ok(B.bom(boat('ptl',{volt:'24 V'})).find(q=>q.name==='降壓器').spec==='24 V 轉 13.8 V'&&/不可以只接其中一顆/.test(B.volTip(boat('ptl',{volt:'24 V'}))),'24 V：材料寫清楚規格，並提醒不可以只接一顆電瓶');
  /* 接地：金屬船要問負極和船體有沒有分開；玻璃纖維不用 */
  ok(B.sug(boat('cab'),'gnd')===B.GND[0]&&B.sug(boat('ptl'),'gnd')===''&&B.sug(boat('cab',{hull:'鋁合金'}),'gnd')===''&&B.sug(boat('ptl',{hull:'玻璃纖維（FRP）'}),'gnd')===B.GND[0]&&!B.gndTip(boat('cab'))&&/不可以拿船體當負極/.test(B.gndTip(boat('big')))&&/絕緣墊/.test(B.gndTip(boat('big',{gnd:B.GND[2]})))&&B.bom(boat('big',{gnd:B.GND[2]})).some(q=>/絕緣/.test(q.name))&&!B.bom(boat('big',{gnd:B.GND[1]})).some(q=>/絕緣/.test(q.name)),'接地系統照船體材質');
  /* 要上船看過才知道的，任何情況都不可以照建議帶過去 */
  for(const t of TY){const x=boat(t),L=B.left(x),F=B.facts(x).map(q=>q.f),want=['radar','comp','volt',...(B.metal(x)?['gnd']:[])];ok(F.join()===want.join()&&!L.some(q=>want.includes(q.f))&&B.fresh(x)&&want.every(f=>B.sug(x,f)===''),name(t)+'：要上船看的列出來：'+F);
    for(const q of L)x.boat[q.f]=q.v;const n=9-(want.includes('gnd')?3:2);ok(!B.left(x).length&&B.facts(x).length===want.length&&!B.fresh(x)&&Q.progress(x).n===n&&want.every(f=>!x.boat[f])&&!B.plan(x).P.radar.ok,`${name(t)}：全部照建議之後完成 ${n}/9`);
    x.boat.volt='24 V';x.boat.radar='沒有雷達';if(want.includes('gnd'))x.boat.gnd=B.GND[1];ok(Q.progress(x).n===8&&B.missing(x).includes('磁羅經'),'雷達填了、磁羅經沒填：那一項還不算完成');x.boat.comp='沒有磁羅經';ok(Q.progress(x).n===9&&!B.facts(x).length&&B.missing(x).join()==='船名或編號,單位,日期','全部填完 9/9：'+B.missing(x))}
  ok(B.sug(boat('cab',{bat:'船尾的電瓶箱右側'}),'pwr')===B.PWR[1]&&B.sug(boat('cab'),'pwr')===B.PWR[0]&&B.bom(boat('cab',{bat:'船尾的電瓶箱右側'})).find(q=>/保險絲/.test(q.name)).note.includes('18 公分'),'接電瓶：建議改成直接接電瓶，保險絲裝在旁邊');
  ok(/防水箱/.test(B.must(boat('rib'),'host'))&&B.bom(boat('rib')).some(q=>q.name==='防水箱')&&!B.bom(boat('cab')).some(q=>q.name==='防水箱')&&/免接地板/.test(B.bom(boat('cab'))[0].spec)&&!/免接地板/.test(B.bom(boat('ptl'))[0].spec),'開放的船要防水箱；玻璃纖維的船用不需要接地板的天線');
  /* 線長、照實船大小 */
  for(const t of TY){const x=boat(t),y=B.plan(x),L=B.cables(x);ok(L.map(c=>c.f).join()==='panel,ant,gps,wifi,bat'&&L.every(c=>{const a=c.pts[0],b=c.pts[c.pts.length-1],d=y.P[c.f],h=y.P.host;return a[0]===d.x&&a[1]===d.y&&b[0]===h.x&&Math.abs(b[1]-h.y)<130&&c.len>=B.dist(d,h)&&c.len<14&&c.len*2===Math.round(c.len*2)&&!c.ok}),name(t)+'：五條線從設備接到主機，比直線長、進位到半公尺：'+L.map(c=>c.len))}
  {const a=boat('ptl'),b=boat('ptl',{L:26000,W:6000}),y=B.plan(b);ok(y.L===26000&&y.W===6000&&y.y0>B.plan(a).y0&&y.P.ant.y>B.plan(a).P.ant.y&&B.lenOf(b,'ant')>=B.lenOf(a,'ant'),'填了實船尺寸：位置和畫的範圍照比例')}
  /* 移動：設備留在畫得到的範圍；沒有裝的不能移 */
  {const x=boat('ptl');let k=0;while(B.move(x,'ant',0,-100)&&k<400)k++;const y=B.plan(x);ok(k>5&&k<400&&y.P.ant.y===y.y0&&x.boat.ant==='桅桿橫桿右側','移到圖的邊緣就停，並算選了建議的位置');k=0;while(B.move(x,'ant',100,0)&&k<400)k++;ok(k>5&&B.plan(x).P.ant.x<=y.W/2+300,'左右不會移出船外太多');
    x.boat.radar='沒有雷達';ok(!B.move(x,'radar',100,0)&&!x.boat.pos.radar&&!B.move(boat(''),'ant',100,0),'沒有雷達、還沒選船型：不動作')}
  /* 換船型 */
  {const x=boat('cab',{host:'操控臺下方右側',panel:'操控臺面右側',ant:'雷達架右側',gps:'我自己打的',radar:'雷達架中間',comp:'沒有磁羅經',volt:'24 V',feed:B.FEED[1],hull:'鋁合金',pos:{host:[100,0]}}),g=B.retype(x,'ptl');ok(g.join()==='無線電天線,雷達'&&x.boat.host==='操控臺下方右側'&&!x.boat.ant&&!x.boat.radar&&x.boat.gps==='我自己打的'&&x.boat.comp==='沒有磁羅經'&&x.boat.volt==='24 V'&&x.boat.feed===B.FEED[1]&&x.boat.hull==='鋁合金'&&!Object.keys(x.boat.pos).length,'換船型：新船沒有的位置清掉並講出來，其他留著：'+g);
    ok((B.retype(x,'沒有這種'),x.boat.type==='')&&B.plan(x)===null&&!B.opts(x,'host').length&&!B.cables(x).length&&!B.bom(x).length&&!B.warns(x).length&&!B.left(x).length&&!B.facts(x).length&&B.tip(x,'ant')==='','沒有船型：什麼都不算，也不會出錯')}
  /* 讀檔清洗、複製、搜尋 */
  {const x=Q.cleanStation({kind:'boat',code:'A',boat:{type:'constructor',no:'N'.repeat(99),port:['a'],hull:'H'.repeat(50),L:'5e9',W:10,volt:'V'.repeat(99),ant:'X'.repeat(99),radar:{},pos:{ant:['a',1],gps:[1e9,-1e9],host:[0,0],radar:[10.4,3],x:[1,1]}}},'b9');ok(x.boat.type===''&&x.boat.no.length===30&&x.boat.hull.length===20&&x.boat.L===null&&x.boat.W===null&&x.boat.volt.length===40&&x.boat.ant.length===40&&J(x.boat.pos)==='{"gps":[20000,-20000],"radar":[10,3]}'&&!x.car,'惡意檔案：船型、尺寸、位移都清洗過：'+J(x.boat));
    ok(J(Q.cleanStation(x,'b9'))===J(x)&&Q.cleanStation({kind:'boat',boat:'不是物件'},'z').boat.type===''&&Q.cleanStation({kind:'boat'},'z').boat.pos,'清洗兩次一樣；沒有船舶資料也不會壞')}
  {const x=boat('cab',{no:'甲船一號',port:'乙水港',volt:'24 V',host:'操控臺下方左側',pos:{ant:[100,0]}});x.code='APX6500-B001';const y=Q.copyStation(x,'b2',Q.nextCode([x],Q.kindOf(x).pre),now);ok(y.boat.no===''&&y.boat.port==='乙水港'&&y.boat.volt==='24 V'&&y.boat.host==='操控臺下方左側'&&y.boat.pos.ant.join()==='100,0'&&y.code==='APX6500-B002'&&y.boat!==x.boat&&y.boat.pos!==x.boat.pos,'複製船臺：位置照抄、船名清空、編號接下去：'+y.code);}
  /* 自己打的位置 */
  {const x=boat('big',{gps:'煙囪後面'});ok(B.plan(x).P.gps.own&&/到「船圖」用方向鍵移/.test(A(x)),'自己打的位置：提醒去船圖移');B.move(x,'gps',100,0);ok(!/自己打的/.test(A(x)),'移過之後就不再提醒')}
  /* 報告 */
  {const x=boat('ptl',{no:'<b>&"',volt:'24 V',host:'通信桌下面',gnd:B.GND[2]});x.code='APX6500-B001';x.note='不可以印出來的備註';x.sv.who='王小明';x.sv.date='2026-12-24';x.sv.note='桅桿上有兩支天線';const ph=[{id:'a',n:1,k:'bhost',cap:'主機'},{id:'b',n:2,k:'bold',cap:'雷達羅經'}],R=B.report(x,ph),t=J(R),H=R.filter(b=>b.t==='h').map(b=>b.s),tb=R.find(b=>b.t==='table').rows;
    ok(H.join()==='一、基本資料,二、架設位置,三、備註,四、注意事項,五、船圖,六、材料（估算）'&&R[0].s==='<b>&"\n無線電船臺架設報告','架設報告的章節：'+H);
    ok(tb.length===9&&/^通信桌下面$/.test(tb[0][2])&&/桅桿橫桿右側（建議，尚未確認）/.test(tb[2][2])&&/船上電壓：24 V/.test(tb[6][2])&&/一定要加降壓器/.test(tb[6][2])&&/電蝕/.test(tb[7][2])&&tb[8][2]==='雷達：未填\n磁羅經：未填'&&tb[0][3]==='1'&&tb[8][3]==='2','九項都有：確認過的照印、沒確認的註明是建議、要上船看的印未填');
    ok(/鋁合金（照船型估的）/.test(t)&&/降壓器/.test(t)&&!/不可以印出來|王小明|undefined|NaN/.test(t),'船體材質註明是估的；設備備註、規劃人員不印在報告');
    const im=k=>({rid:'rId'+k,w:1000,h:1200}),z=D.parts({blocks:R.filter(b=>b.t!=='photos'),imgs:new Map([['plan',im(10)],['side',im(11)]]),media:[{rid:'rId10',file:'image1.png',ext:'png'},{rid:'rId11',file:'image2.png',ext:'png'}],foot:'頁尾',title:'架設報告',now}).find(f=>f.name==='word/document.xml').data;ok(z.includes('&lt;b&gt;&amp;')&&z.includes('rId10')&&z.includes('rId11'),'Word：船名裡的特殊字元有轉換，俯視圖、側面圖都有放');
    {const q=z.split('rId10')[0].lastIndexOf('<w:p>');ok(!/<w:keepNext\/>/.test(z.slice(q,z.indexOf('rId10'))),'Word：俯視圖不和側面圖綁在同一頁，前面才不會空一大塊')}
    ok(B.report(boat(''),[]).filter(b=>b.t==='h').length===2&&B.report(boat(''),[{id:'a',n:1,k:'bhost',cap:'主機'}]).some(b=>b.t==='photos'),'沒選船型：只有基本資料和注意事項，先加的照片照樣印');for(const k of TY)ok(!/undefined|NaN|\[object/.test(J(B.report(boat(k),[]))),name(k)+'：什麼都沒填也產得出報告')}
  /* 車裝臺沒有受影響：同一份程式各用各的規則 */
  ok(C.T.sedan&&!C.T.cab&&C.report(Q.blank('c',now,'car'),[])[0].s==='未編號\n無線電車裝臺架設報告'&&C.PMAX===B.PMAX&&C.GAP===B.GAP,'車裝臺、船臺共用同一套距離規則');
}
// ===== 站臺：兩座機櫃、電池組、停電粗估、鐵塔天線、機房、設備清單、規劃報告；以前的排法照舊 =====
{const {RADIO:Q,REPORT:P,DOCX:D,FLOOR:F,ROOM:M,ROUTE:T,SITE:S}=radPure(['kit.js','mob.js','car.js','boat.js','site.js']),now='2026-12-23T00:00:00.000Z',rnd=RND(23);let nid=0;const id=()=>'i'+(++nid);
  const mk=(f,k='s1')=>{const x=Q.blank(k,now,'site');if(f)f(x.site,x);return x},all=s=>s.rk.flatMap(r=>r.L),J=JSON.stringify,std=(ch=6)=>mk(s=>Object.assign(s,S.starter(ch,id))).site,of=(s,k)=>all(s).filter(o=>o.k===k);
  /* v23～v25 存的排法：每臺 GTR 8000 佔 3U、沒有電池組（bt 是 null）。使用者手機上有這種資料，要一直讀得到、算得一樣 */
  const G3=[24,20,16,12,8,4],old=n=>[{n:'無線電',u:42,L:[['arr','饋線避雷器面板',2,41],['comb','雙工器／合路器',6,35],...G3.slice(0,n).flatMap((a,i)=>[['gtr','GTR 8000 基地臺',3,a,22],...(i?[['vent','通風面板',1,a+3]]:[])])]},
    {n:'電源與傳輸',u:42,L:[['odf','光纖終端箱',1,42],['pp','網路配線架',1,41],['sw','網路交換器',1,40],['rt','路由器',1,39],['mwi','微波室內機',1,38],['lte','LTE 路由器',1,37],['bat','不斷電電池箱',3,1],['bat','不斷電電池箱',3,4],['ups','不斷電主機',2,7,32,3000],['pdu','電源分配器',1,9]]}].map(r=>({...r,L:r.L.map(([k,n,u,at,kg=null,va=null])=>({id:id(),k,n,u,at,w:null,kg,va}))})),
    oldS=(n,f)=>mk((s,x)=>{s.rk=old(n);if(f)f(s,x)}).site,ant3=s=>[['omni','全向性天線',s.tw.h,3],['mw','微波天線',s.tw.h*.75,.6],['lte','LTE 天線',s.tw.h/2,.6]].map(([k,n,h,len])=>({id:id(),k,n,h,dir:null,len,far:'',fid:''}));
  /* 機櫃沒有壞掉：都在範圍內、沒有疊在一起、id 沒有重複 */
  const good=s=>s.rk.length===2&&new Set(all(s).map(o=>o.id)).size===all(s).length&&s.rk.every(r=>{const c=[];return r.L.every(o=>{let k=Number.isInteger(o.at)&&Number.isInteger(o.u)&&o.at>=1&&o.u>=1&&o.at+o.u-1<=r.u;for(let i=o.at;k&&i<o.at+o.u;i++)k=!c[i]&&(c[i]=true);return k})});
  ok(Object.keys(Q.KIND).join()==='fixed,car,boat,site'&&Q.KIND.site.hide==='siteOn'&&!Q.KIND.car.hide&&!Q.KIND.boat.hide&&S.STEPS.map(q=>q.k).join()==='srack,sups,spwr,sroom,stow,somni,slte,smw,sfeed,sgnd','站臺登記好了：平常藏起來、十個會勘項目');
  {const K=Object.keys(Q.KIND).flatMap(k=>Q.stepsOf({kind:k}).map(q=>q.k));ok(new Set(K).size===K.length,'四種設備的照片分類代號不重複');for(const q of S.STEPS)for(const f of q.f)ok(f.o.length>=3&&new Set(f.o).size===f.o.length&&f.o.every(v=>Q.parse(f.p,v).v===v),`${q.n}・${f.l}：選項不重複、存得進欄位`)}
  ok(['gr1','gr2','gbat','gin'].every(k=>M.byK[k].old&&M.byK[k].c==='無線電'&&!R.byK[k])&&!M.search('機櫃 1').length&&!M.search('電池組').length,'機櫃、電池組、進線口的圖塊只有無線電大師有，而且不列在家具選單');
  /* 標準配置：每一格的位置照設備組成圖 */
  {const s=std(),t=r=>S.sorted(r).map(o=>S.uText(o)+' '+S.nameOf(o)).join('｜');
    ok(t(s.rk[0])==='U38～U39 不斷電主機 2 kVA｜U36～U37 不斷電電池箱｜U33～U34 PoE 電源｜U31 網路交換器｜U26～U27 預選濾波器 1｜U23～U24 預選濾波器 2｜U21 接收耦合器 1｜U19 接收耦合器 2｜U16～U17 雙工器｜U1～U15 發射耦合器','天線系統機櫃：'+t(s.rk[0]));
    ok(t(s.rk[1])==='U45 接線面板｜U42 接收分配器｜U38 站臺路由器 1｜U36 站臺路由器 2｜U34 站臺控制器 1｜U32 站臺控制器 2｜U1～U22 GTR 8000（6 頻道）','無線電設備機櫃：'+t(s.rk[1]));
    ok(s.rk.map(r=>`${r.n} ${r.u}U ${S.sizeOf(r)}${r.t?' 開放式':''}`).join('｜')==='天線系統 42U 2045×1100×600 mm｜無線電設備 45U 2150×600×600 mm 開放式'&&J(s.bt)===J({n:6,ah:100})&&s.rk.every(r=>r.h>r.u*S.U),'兩座機櫃的大小、電池組：放設備的高度不會比外觀高');
    for(let c=1;c<=6;c++){const q=std(c);ok(good(q)&&!S.care(q).length&&of(q,'g6')[0].ch===c&&S.load(q).n===c&&S.nameOf(of(q,'g6')[0])===`GTR 8000（${c} 頻道）`,`${c} 個頻道：沒有疊在一起、不會亂提醒`)}
    ok(J(S.total(s.rk[1]))===J({used:28,free:17,kg:0,nk:['GTR 8000（6 頻道）','站臺控制器 2','站臺控制器 1','站臺路由器 2','站臺路由器 1','接收分配器','接線面板']}),'用了幾 U、哪些沒填重量：'+J(S.total(s.rk[1])));
    ok(S.LIB.every(c=>c.u>=1&&S.CAT[c.c]&&c.n.length<=30&&['hi','mid','lo'].includes(c.z)),'設備庫每一項都有高度、分類、建議高度')}
  /* 上移、下移：碰到別的設備就對調；移上去再移下來會回到原樣 */
  {const s=std(),g=of(s,'g6')[0].id,n0=all(s).length,b=J(s);ok(S.step(s,g,1)&&S.step(s,g,-1)&&J(s)===b,'上移再下移：回到原樣');let k=0;while(S.step(s,g,1)&&k<99)k++;ok(S.find(s,g).o.at===24&&good(s)&&all(s).length===n0,'整組 22U 一路往上移到頂就停，路上的設備都還在');k=0;while(S.step(s,g,-1)&&k<99)k++;ok(S.find(s,g).o.at===1&&good(s)&&!S.step(s,g,-1),'一路往下移到底就停');ok(!S.step(s,'沒有這個',1),'沒有這個設備：不動作')}
  /* 亂按幾千次（一半是標準配置、一半是以前的排法），機櫃都不會壞掉、設備不會不見 */
  {let bad=0,lost=0;for(let t=0;t<150;t++){const s=t%2?std(1+rnd(6)):{rk:old(1+rnd(6)),bt:null,md:{}};for(let i=0;i<40;i++){const A=all(s),o=A[rnd(A.length)],n=A.length,b=J(s),q=rnd(6);let d=0;
        if(q===0)S.step(s,o.id,1);else if(q===1)S.step(s,o.id,-1);else if(q===2){if(S.other(s,o.id)&&J(s)!==b)bad++}else if(q===3)d=S.add(s,S.LIB[rnd(S.LIB.length)].k,id(),rnd(2))?1:0;else if(q===4){if(S.resize(s,o.id,1+rnd(9))&&J(s)!==b)bad++}else if(S.tall(s,rnd(2),12+rnd(40))&&J(s)!==b)bad++;
        if(!good(s))bad++;if(all(s).length!==n+d)lost++}}ok(!bad&&!lost,`亂按 6000 次：機櫃壞掉 ${bad} 次、設備不見 ${lost} 次；做不到的時候原封不動`)}
  /* 加設備：跟同樣的放一起，沒有同樣的就跟同一類的放一起 */
  {const s=std(),w=(k,r0=0)=>S.find(s,S.add(s,k,id(),r0).id).r;ok(w('sw')===0&&w('rt')===1&&w('mwi')===1&&w('pdu')===0&&w('gtr')===1&&w('arr')===0,'新設備放在同一類的那一座');ok(w('blank',1)===1&&w('shelf',0)===0,'面板、層板放正在看的那一座');
    const o=of(s,'dup')[0];ok(S.other(s,o.id)===''&&S.find(s,o.id).r===1&&Math.abs(S.find(s,o.id).o.at-16)<16&&S.other(s,'沒有')==='找不到這個設備','換到另一座');ok(/^機櫃 1 沒有連續 22U 的空位$/.test(S.other(s,of(s,'g6')[0].id)),'換過去放不下：說原因');
    s.rk[0].u=s.rk[1].u=52;let k=0;while(S.add(s,'txc',id())&&k<30)k++;ok(S.add(s,'txc',id())===null&&good(s),'兩座都滿了：回傳 null');ok(/還有設備/.test(S.tall(s,0,20))&&s.rk[0].u===52&&/沒有連續 30U/.test(S.resize(s,of(s,'sw')[0].id,30)),'改矮、改大放不下：說原因，不動')}
  {const s={rk:old(2)},a=S.add(s,'gtr',id());ok(S.find(s,a.id).r===0&&!s.rk[0].L.some(o=>o.k==='gtr'&&o!==a&&(o.at+o.u===a.at||a.at+a.u===o.at))&&S.find(s,S.add(s,'sw',id()).id).r===1&&S.find(s,S.add(s,'dup',id()).id).r===0,'以前的排法：無線電放機櫃 1（GTR 8000 旁邊留通風）、網路電源放機櫃 2')}
  {const s={rk:[{n:'A',u:42,L:[]},{n:'B',u:42,L:[{id:'b',k:'bat',n:'電池',u:3,at:30,kg:null},{id:'g',k:'gtr',n:'G',u:3,at:10,w:null},{id:'h',k:'gtr',n:'G',u:3,at:13,w:null}]}]};const c=S.care(s);ok(c.length===2&&/機櫃 2 的「電池」很重/.test(c[0])&&/緊貼/.test(c[1]),'重的放太高、GTR 8000 貼在一起會提醒：'+c);
    const q=std();q.rk[0].L=q.rk[0].L.filter(o=>o.k!=='txc');ok(/「不斷電電池箱」、機櫃 1 的「不斷電主機 2 kVA」很重/.test(S.care(q).join()),'標準配置：下面空出來了，才提醒把不斷電移下去：'+S.care(q))}
  /* 不斷電：以前的排法算出來的數字不變。2 臺全部同時發射、一半時間在發射、撐 4 小時 */
  {const s=oldS(2);let l=S.load(s);ok(l.mx===1000&&l.av===610&&l.size===1500&&l.wh===3389&&l.bats===3&&l.have===3000&&l.miss.join()==='網路交換器,路由器,微波室內機,LTE 路由器','不斷電粗估：'+J(l));
    s.tx=1;s.duty=100;s.hrs=8;l=S.load(s);ok(l.mx===610&&l.av===610&&l.size===1000&&l.wh===6778&&l.bats===6,'只有一臺發射、撐 8 小時：'+J(l));s.tx=9;ok(S.load(s).tx===2,'同時發射不會比臺數多');of(s,'sw')[0].w=100;ok(S.load(s).mx===1100&&S.load(s).miss.length===3,'填了耗電就算進去');of(s,'rt')[0].w=0;ok(S.load(s).mx===1100&&S.load(s).miss.length===2,'填 0＝不用電，不再列成沒填');of(s,'gtr')[0].w=300;ok(S.load(s).mx===900,'每一臺可以自己填耗電');
    l=S.load({rk:[]});ok(l.mx===0&&l.bats===0&&l.n===0&&l.size===1000&&!Object.values(l).some(Number.isNaN),'沒有設備：不會算出怪數字')}
  /* 標準配置停電能撐多久：6 個頻道 × 500 W；6 顆 12 V 100 Ah 放電到八成＝5760 Wh，平均 1830 W */
  {const s=std(),p=()=>S.power(s),row=(a)=>p().rows.find(r=>r[0].startsWith(a)).slice(1).join('｜');ok(p().l.mx===3000&&p().l.av===1830&&row('用電')==='GTR 8000 最大 3000 W，平均 1830 W｜','六個頻道全部發射：'+row('用電'));
    ok(row('電池組')==='6 顆 12 V 100 Ah｜直接供 GTR 8000（48 V）約 3.1 小時；經過不斷電供全部約 2.8 小時'&&row('要撐')==='約要 8～9 顆｜12 V 100 Ah，放電到八成'&&/至少 5000 VA/.test(row('不斷電主機')),'還不確定電池接哪裡：兩種都列出來：'+row('電池組'));ok(p().warns.length===1&&/4 顆一串：6 顆不是 4 的倍數/.test(p().warns[0]),'48 V 要 4 顆一串：'+p().warns);
    s.bk='dc';ok(row('電池組').endsWith('直接供 GTR 8000，約撐 3.1 小時')&&row('要撐').startsWith('約要 8 顆')&&/夠用|只接網路和控制設備/.test(row('不斷電主機'))&&p().warns.length===1,'直接供 48 V：顆數一定是 4 的倍數');s.bt.n=8;ok(!p().warns.length&&/約撐 4\.2 小時/.test(row('電池組')),'改成 8 顆就不提醒：'+row('電池組'));
    s.bk='ups';ok(/至少 5000 VA，不夠｜true$/.test(row('不斷電主機'))&&/串起來是 96 V/.test(p().warns.join()),'全部接 2 kVA：講明不夠：'+row('不斷電主機'));of(s,'ups')[0].va=6000;ok(/夠用｜false$/.test(row('不斷電主機')),'換大的就夠');
    s.bk='no';ok(/還沒填，算不出來/.test(row('電池組'))&&!p().rows.some(r=>r[0].startsWith('要撐')),'只顧網路、耗電都沒填：不硬算');for(const o of all(s))if(o.k==='rt'||o.k==='ctl')o.w=100;ok(row('電池組').endsWith('只供網路和控制設備，約撐 17.3 小時')&&row('要撐')==='約要 2 顆｜12 V 100 Ah，放電到八成','填了耗電就算得出來：'+row('電池組'));
    s.bt.n=0;ok(row('電池組')==='沒有電池組｜'&&!p().warns.length,'沒有電池組');let bad=0;for(let i=0;i<400;i++){const q=std(1+rnd(6));q.bk=['','dc','ups','no'][rnd(4)];q.bt={n:rnd(49),ah:1+rnd(300)};q.tx=rnd(9);q.duty=1+rnd(100);q.hrs=.5+rnd(72);for(const o of all(q))if(rnd(3)<1)o.w=rnd(500);if(rnd(9)<1)q.rk[1].L=[];if(rnd(9)<1)q.rk[0].L=[];const t=J(S.power(q));if(/NaN|Infinity|undefined|null/.test(t.replace(/"w":null/g,'')))bad++}ok(!bad,'各種組合都不會出現怪數字：'+bad)}
  /* 鐵塔：各種高度的建議 */
  {let bad=0;for(let h=1;h<=120;h+=.5)for(const w of [['odr'],['mw'],['mw','odr'],['']]){const s=mk(s=>{s.tw.h=h;s.an=S.antennas(s,id,w)}).site,[a,b,...L]=s.an,mw=L.find(q=>q.k==='mw'),o=L.find(q=>q.k==='odr');if(a.k!=='omni'||b.k!=='omni'||a.h!==h||b.h!==h||a.n!=='射頻天線 A'||b.n!=='射頻天線 B'||!!mw!==w.includes('mw')||!!o!==w.includes('odr')||L.some(q=>q.h>h||q.h<0)||mw&&o&&o.h>mw.h||o&&S.line(s,o).m>100||(h>=12&&S.warns(s).some(q=>/只隔/.test(q.s)))||s.an.some(q=>q.dir!==null||!Number.isFinite(q.h)))bad++}ok(!bad,'塔高 1～120 m：兩支射頻天線並排在塔頂、微波在中間、4G／5G 最低而且網路線不超過 100 m，12 m 以上都隔得開：'+bad)}
  {const s=mk(s=>{s.tw.h=30;s.an=S.antennas(s,id,['mw','odr'])}).site,[a,b,w,l]=s.an;ok([a,b,w,l].map(q=>q.k+q.h).join()==='omni30,omni30,mw22.5,odr15'&&!S.warns(s).length,'30 m 的塔：30、30、22.5、15 m；並排的兩支不會被說太近');
    ok(S.turn(s,w.id,0,5)&&w.dir===0&&S.turn(s,w.id,0,-5)&&w.dir===355&&S.turn(s,w.id,0,5)&&w.dir===0,'轉方向：第一下先到正北，355 度再轉就回到 0');ok(!S.turn(s,a.id,0,5)&&!S.turn(s,a.id,.5,0)&&S.turn(s,a.id,-.5,0)&&a.h===29.5&&!S.turn(s,'沒有',1,0),'射頻天線不能轉、塔頂不能再往上');a.h=30;let k=0;while(S.turn(s,l.id,-.5,0)&&k<99)k++;ok(l.h===0,'一路往下到塔腳就停');l.h=15;
    const r=S.put(s,'rod',id()),g=S.put(s,'gps',id()),c=S.put(s,'omni',id());ok(r.h===30&&r.len===4&&g.h===3&&c.h===24&&c.n==='射頻天線 C'&&S.order(s)[0]===r,'避雷針比天線高 1 m、GPS 放低處、第三支射頻天線放下面：'+[r.len,g.h,c.h,c.n]);
    s.an=s.an.filter(q=>q!==b);const d=S.put(s,'omni',id());ok(d.h===30&&d.n==='射頻天線 B','拿掉一支再加：補回塔頂的空位和編號');S.retower(s,20);ok(a.h===20&&r.h===20&&w.h===20&&c.h===20&&l.h===15&&g.h===3,'塔變矮：塔頂的跟著、太高的往下移、其他不動');S.retower(s,50);ok(a.h===50&&d.h===50&&l.h===15,'塔變高：塔頂的跟著上去')}
  {let bad=0;for(const h of [40,55,80])for(const k of ['lte','odr','mw','yagi','own']){const s=mk(s=>{s.tw.h=h;s.an=S.antennas(s,id,['mw','odr'])}).site;S.put(s,k,id());if(S.warns(s).some(q=>/只隔/.test(q.s)))bad++}for(let t=0;t<300;t++){const s=mk(s=>{s.tw.h=2+rnd(90);s.an=S.antennas(s,id)}).site;for(let i=0;i<9;i++)S.put(s,S.ANT[rnd(S.ANT.length)].k,id());if(s.an.some(a=>!(a.h>=0&&a.h<=s.tw.h&&a.len>0))||new Set(S.order(s)).size!==s.an.length||S.bom(s).some(b=>!(b.n>0)))bad++}ok(!bad,'加天線：找得到隔得開的高度，怎麼加都在塔上：'+bad)}
  /* 方位與距離：正北一度約 111.2 km；兩邊互看差 180 度 */
  {const A={lat:23.5,lng:121},a=S.aim(A,{lat:24.5,lng:121}),b=S.aim(A,{lat:23.5,lng:122}),c=S.aim(A,{lat:23.62,lng:121.09}),d=S.aim({lat:23.62,lng:121.09},A);ok(a.dir===0&&near(a.km,111.2,.1)&&b.dir===90&&near(b.km,102,.2)&&c.dir===34&&c.km===16.2&&Math.abs(d.dir-c.dir-180)<=1,'兩個座標算方向和距離：'+J([a,b,c,d]));ok(S.aim(A,A)===null&&S.aim(A,null)===null&&S.aim(null,A)===null&&S.aim(A,{lat:1,lng:null})===null,'缺座標、同一個地方：不算');ok(S.dirText(0)==='北 0°'&&S.dirText(34)==='東北 34°'&&S.dirText(350)==='北 350°'&&S.dirText(null)==='方向未定','方向的說法')}
  /* 線長：饋線 30 m 內 400、超過 1/2（使用者訂的規則），多抓一成；戶外路由器走網路線 */
  {const s=mk(s=>{s.tw.h=60}).site,L=(k,h)=>S.line(s,{k,h}),n=(B,k)=>(B.find(b=>b.name===k)||{}).n;ok(L('omni',20).spec==='400'&&L('omni',20).m===33&&L('omni',20.5).spec==='1/2'&&L('omni',20.5).m===34&&L('mw',10).n==='微波訊號線'&&!L('mw',10).co&&L('odr',10).n==='戶外網路線'&&!L('odr',10).co&&L('rod',60)===null&&L('gps',3).m===15,'線長與換線');s.tw.run=0;ok(L('lte',30).spec==='400','塔腳到機櫃可以是 0');s.tw.run=null;
    s.an=S.antennas(s,id);const B=S.bom(s);ok(n(B,'同軸避雷器')===4&&n(B,'N 型接頭')===4&&n(B,'饋線接地夾')===6&&n(B,'網路避雷器')===2&&n(B,'戶外網路線')===44&&B.every(b=>b.unit&&b.note),'材料：每條饋線避雷器 2 組、接地夾 3 組，網路線避雷器 2 個：'+J(B.map(b=>b.name+b.n)));s.tw.h=61;ok(n(S.bom(s),'饋線接地夾')===8,'超過 60 m：塔身中間多接地一次');s.an=S.antennas(s,id,['']);ok(!n(S.bom(s),'網路避雷器')&&!n(S.bom(s),'戶外網路線'),'沒有戶外路由器：不列網路線')}
  /* 提醒 */
  {const s=mk(s=>{s.tw.h=30;s.an=S.antennas(s,id,['mw','odr'])}).site,[o,o2,w,l]=s.an;w.h=16;let t=S.warns(s);ok(t.length===1&&t[0].id===l.id&&/^「4 4G／5G 戶外路由器」和「3 微波天線」上下只隔 0\.[56] m/.test(t[0].s),'太近：用圖上的編號講是哪兩支：'+J(t));s.tw.sep=.5;l.h=14;ok(!S.warns(s).length,'間隔可以自己訂');s.tw.sep=null;w.h=22;l.h=15;o2.h=27;t=S.warns(s).map(q=>q.s).join();ok(/「2 射頻天線 B」裝在塔身旁邊/.test(t)&&/「2 射頻天線 B」和「1 射頻天線 A」上下只隔 0 m/.test(t),'射頻天線不在塔頂：'+t);o2.h=30;const r=S.put(s,'rod',id());ok(!S.warns(s).length);r.len=2;ok(S.warns(s).some(q=>/避雷針」沒有比天線高/.test(q.s)),'避雷針太短');r.len=4;s.tw.base=26;ok(S.warns(s).some(q=>/航空障礙燈/.test(q.s))&&(s.tw.base=25.9,!S.warns(s).length),'最高點離地 60 m 起要航空障礙燈');
    s.tw.run=77;ok(S.warns(s).some(q=>q.id===l.id&&/網路線約 102 m，超過 100 m/.test(q.s)),'網路線太長：'+S.warns(s).map(q=>q.s));ok(!S.warns(mk().site).length,'還沒填塔高：沒有提醒')}
  /* 機房：各種大小照建議擺。標準配置（一深一淺、多一組電池）和以前的排法都要對 */
  {const wl=len=>({len,turn:'R',ops:[]}),box=(W,D)=>F.fromSurvey({first:'S',autoLast:true,name:'機房',walls:[wl(W),wl(D),wl(W),wl(null)]},null).plan;
    for(const [nm,o,dep] of [['標準配置',S.dims(std()),1100],['以前的排法',undefined,1000]]){let n=0,no=0,bt=0,nb=0;
      for(let W=1000;W<=8000;W+=350)for(let H=1000;H<=8000;H+=350){const p=box(W,H),r=S.room(p,id,o),fit=Math.max(W,H)>=1200&&Math.min(W,H)>=1000;if(!r){no++;if(W>=1200&&H>=1450||H>=1200&&W>=1450)ok(false,`${nm} ${W}×${H}：放得下卻沒放`);continue}n++;p.objs=r.objs;p.routes=r.routes;const G=F.rooms(p).regs[0].bb,b=r.objs.map(o=>{const c=M.byK[o.k],d=o.d||c.d,q=o.r%180?[d,c.w]:[c.w,d];return {k:o.k,x0:o.x-q[0]/2,x1:o.x+q[0]/2,y0:o.y-q[1]/2,y1:o.y+q[1]/2}}),e=p.ext/2,hit=(a,c)=>a.x0<c.x1-1&&c.x0<a.x1-1&&a.y0<c.y1-1&&c.y0<a.y1-1;
          const [g1,g2]=b,C=S.clear(p),lab=p.labels.find(l=>l.id===r.lab.id),deep=Math.max(W,H)>=dep+1550,gb=b.find(q=>q.k==='gbat');if(gb)bt++;if(r.nobt)nb++;
          if(!fit||b.some(q=>q.x0<G[0]+e-1||q.x1>G[2]-e+1||q.y0<G[1]+e-1||q.y1>G[3]-e+1)||hit(g1,g2)||[g1,g2].some(g=>r.lab.x>g.x0&&r.lab.x<g.x1&&r.lab.y>g.y0&&r.lab.y<g.y1)||!lab||F.rooms({...p,labels:[{...lab,...r.lab}]}).labs[0].reg<0||C.length!==2||C.some(c=>!c.front||!c.rear)||Object.keys(T.missing(r.routes)).length||T.bom(r.routes).some(q=>!(q.n>0)))ok(false,`${nm} ${W}×${H}：${J(b.map(q=>q.k))}`);
          /* 冷氣會滴水，電池組也不可以在它下面 */
          if(!!gb===!!(r.nobt||!o)||gb&&b.some(q=>q!==gb&&hit(gb,q))||gb&&r.lab.x>gb.x0&&r.lab.x<gb.x1&&r.lab.y>gb.y0&&r.lab.y<gb.y1||Math.min(W,H)>=3000&&r.nobt)ok(false,`${nm} ${W}×${H}：電池組${gb?'壓到別的':'沒放也沒說'}`);
          /* 電池組不可以擋住櫃門：正面那一塊（和機櫃一樣寬、0.9 m 深）要空著 */
          if(gb)for(const c of C){const [x0,x1]=[c.front.a[0],c.front.b[0]].sort((a,b)=>a-b),[y0,y1]=[c.front.a[1],c.front.b[1]].sort((a,b)=>a-b),hz=x1-x0>y1-y0,sg=hz?Math.sign(c.front.b[0]-c.front.a[0]):Math.sign(c.front.b[1]-c.front.a[1]),z=hz?{x0:sg>0?x0:x1-900,x1:sg>0?x0+900:x1,y0:y0-300,y1:y0+300}:{x0:x0-300,x1:x0+300,y0:sg>0?y0:y1-900,y1:sg>0?y0+900:y1};if(hit(gb,z))ok(false,`${nm} ${W}×${H}：電池組擋住${c.n}的門`)}
          if(deep&&Math.min(W,H)>=1200&&S.tight(C).length)ok(false,`${nm} ${W}×${H} 深度夠，走道卻不夠：${S.tight(C)}`)}
      ok(n>350&&no>5&&(o?bt>250&&nb>20:!bt&&!nb),`${nm}：機房 ${n} 種大小，設備都在房間裡、機櫃不重疊、房名不壓到機櫃、線槽都有畫；太小的 ${no} 種不放；電池組放了 ${bt} 種、放不下的 ${nb} 種有講`)}
    const s=std(),dm=S.dims(s),p=box(4200,3800),r=S.room(p,id,dm);p.objs=r.objs;p.routes=r.routes;ok(J(dm)===J({bt:true,rk:[{d:1100,h:2045,watt:1800},{d:600,h:2150,watt:3000}]})&&J(S.dims(mk().site))===J(dm)&&J(S.dims(oldS(2)))===J({bt:false,rk:[null,null]}),'機櫃大小、用電帶到平面圖；還沒排機櫃就照標準：'+J(dm));
    ok(S.gapText(S.clear(p))==='機櫃 1：前面 1.80 m、後面 0.90 m；機櫃 2：前面 1.80 m、後面 1.40 m'&&!S.tight(S.clear(p)).length&&p.objs.map(o=>o.k).join()==='gr1,gr2,gin,rgnd,panel,ac2,gbat','兩座正面對齊，深度不一樣：'+S.gapText(S.clear(p)));
    p.objs[0].y+=1500;ok(/^機櫃 1：前面 0\.30 m.*；機櫃 2：/.test(S.gapText(S.clear(p)))&&/機櫃 1 前面離牆只有 0\.30 m，要 0\.9 m 以上/.test(S.tight(S.clear(p)).join()),'移到太靠近牆：'+S.tight(S.clear(p)));p.objs[0].y-=1500;
    /* 機櫃頁改了深度：平面圖跟著改，正面留在原地 */
    {const q=JSON.parse(J(p)),f0=S.clear(q).map(c=>c.front.m).join();ok(!S.fit(q,dm,true),'大小一樣：不用改');s.rk[0].d=900;const d2=S.dims(s),b=J(q);ok(S.fit(q,d2,true)&&J(q)===b&&S.fit(q,d2)&&q.objs[0].d===900&&S.clear(q).map(c=>c.front.m).join()===f0&&!S.fit(q,d2,true),'深度改成 900：正面沒有動、後面變寬')}
    /* 以前擺好的平面圖（沒有存大小）換成標準配置，也認得出來要改 */
    {const q=box(4200,3800);q.objs=S.room(q,id).objs;ok(S.fit(q,dm,true)&&S.fit(q,dm)&&q.objs.slice(0,2).map(o=>o.d).join()==='1100,600'&&S.clear(q).every(c=>near(c.front.m,1.9,.01)),'以前的平面圖換成新的大小')}
    /* 電源線槽和饋線線槽不交叉；兩座機櫃都有電 */
    const seg=q=>q.pts.slice(1).map((b,i)=>[q.pts[i],b]),x=([a,b],[c,d])=>{const f=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));return f(a,b,c)!==f(a,b,d)&&f(c,d,a)!==f(c,d,b)},tr=r.routes.filter(q=>q.k==='tray');ok(tr.length===3&&!tr.slice(1).some(t=>seg(tr[0]).some(a=>seg(t).some(b=>x(a,b))))&&r.routes.filter(q=>q.k==='pwr').length===2,'電源線槽和饋線線槽不交叉、兩座機櫃都有電');ok(!S.clear({...p,objs:[]}).length&&S.room({...p,walls:[]},id)!==undefined,'沒有機櫃：不算走道')}
  /* 讀檔清洗：疊在一起的移開、認不得的當成其他設備 */
  {const bad={kind:'site',code:'A',site:{name:'N'.repeat(99),tx:-1,duty:'999',hrs:{},bt:{n:-3,ah:'x'},bk:'toString',md:{ups:'\u0001型 '.repeat(30),'rt:甲':'M','__proto__':'x',constructor:'y','沒有:1':'z',a_omni:7,bt:'',['sw:'+'長'.repeat(99)]:'q'},tw:{k:'__proto__',h:'9e9',base:-5,run:12.3,sep:0},rk:[{n:7,u:999,d:1e9,h:'2',t:'<b>',L:[{id:'a',k:'gtr',at:1,u:3,w:'x',kg:-1},{id:'a',k:'constructor',n:'\u0001怪\n名',at:2,u:2},{k:'ups',va:5e9,at:-4,u:0},{k:'g6',ch:99,u:8,at:30},null,7,...Array(99).fill({k:'comb',at:1,u:6})]},{d:600.4,h:2150,t:'open',L:[]}],
      an:[{id:'<b>',k:'toString',h:-9,dir:725,len:999,far:'F'.repeat(99),fid:'"><script>'},{k:'omni',h:1e9,dir:90},{k:'mw',dir:-10},'x']}},x=Q.cleanStation(bad,'z9'),s=x.site;
    ok(good(s)&&s.rk[0].u===42&&s.rk[0].n==='天線系統'&&s.rk[0].L[1].k==='own'&&s.rk[0].L[1].n==='怪 名'&&s.name.length===40&&s.tw.k==='self'&&s.tw.h===null&&s.tw.run===12.3&&s.duty===null,'惡意檔案：機櫃');ok(!('d' in s.rk[0])&&!('h' in s.rk[0])&&!('t' in s.rk[0])&&s.rk[1].d===600&&s.rk[1].h===2150&&s.rk[1].t==='open'&&J(s.bt)===J({n:6,ah:100})&&s.bk===''&&of(s,'g6')[0].ch===6,'惡意檔案：機櫃大小、電池組、頻道數：'+J(s.rk.map(({L,...r})=>r)));
    ok(Object.keys(s.md).sort().join()==='rt:甲,ups'&&s.md.ups.length===40&&!/\u0001/.test(s.md.ups)&&Object.getPrototypeOf(s.md)===Object.prototype,'惡意檔案：型號只收認得的欄位：'+J(s.md));
    ok(s.an.length===3&&s.an[0].k==='own'&&s.an[0].dir===5&&s.an[0].len===1&&s.an[0].far.length===40&&s.an[0].fid===''&&s.an[1].dir===null&&s.an[2].dir===350&&new Set(s.an.map(a=>a.id)).size===3&&s.an.every(a=>/^[\w-]+$/.test(a.id)),'惡意檔案：天線：'+J(s.an));
    ok(J(Q.cleanStation(x,'z9'))===J(x),'清洗兩次一樣');for(const o of [undefined,null,7,'x',{},{rk:[1,2]},{rk:[{L:[]}]},{an:{}},{tw:null},{q:5},{bt:{n:4,ah:50},md:7}]){const y=Q.cleanStation({kind:'site',site:o},'z');ok(!y.site.rk.length&&!y.site.an.length&&y.site.bt===null&&J(y.site.md)==='{}'&&y.site.tw.k==='self'&&y.site.q.rack===''&&y.model==='GTR 8000','資料不完整也讀得進來：'+J(o))}
    const g=mk((s,x)=>{x.code='SITE-001';s.name='甲山站';Object.assign(s,S.starter(4,id));s.tw.h=33.5;s.an=S.antennas(s,id,['mw','odr']);s.an[2].dir=34;s.an[2].fid='s2';s.q.rack='新設兩座機櫃';s.q.wan='微波';s.bk='dc';s.md={rt:'AB-1',a_omni:'CD-2','sup:x':'',bt:'EF 3'};delete s.md['sup:x']});ok(J(Q.cleanStation(JSON.parse(J(g)),'s1').site)===J(g.site),'好的資料：備份再讀回來一字不差');
    const y=Q.copyStation(g,'s9',Q.nextCode([g],Q.kindOf(g).pre),now);ok(y.code==='SITE-002'&&y.site.name===''&&y.site.rk[0].L.length===g.site.rk[0].L.length&&y.site.rk!==g.site.rk&&J(y.site.md)===J(g.site.md)&&y.site.md!==g.site.md&&y.site.bt!==g.site.bt&&y.site.an.every(a=>a.dir===null&&!a.fid&&!a.far)&&g.site.an[2].dir===34&&y.site.q.rack==='新設兩座機櫃','複製站臺：設計、型號照抄，站名、方向、對方站臺留空');
    /* v25 以前的站臺：內容一樣，只是多了幾個空的欄位 */
    const o=mk((s,x)=>{x.code='SITE-003';s.name='乙水站';s.rk=old(3);s.tw.h=30;s.an=ant3(s)}),v25=JSON.parse(J(o));for(const k of ['bt','bk','md'])delete v25.site[k];delete v25.site.q.wan;const z=Q.cleanStation(v25,'s1').site;ok(J(z)===J(o.site)&&z.bt===null&&z.bk===''&&J(z.md)==='{}'&&z.rk.every(r=>!('d' in r)),'以前存的站臺：機櫃、天線原封不動')}
  /* 名稱最後的編號：同一種設備算一起；「UPS」「AB 8000」的尾巴不是編號 */
  ok([['接收耦合器 2','接收耦合器'],['站臺控制器2','站臺控制器'],['射頻天線 B','射頻天線'],['UPS','UPS'],['AB 8000','AB 8000'],['AB345','AB345'],['8','8'],['A','A'],['其他設備 12','其他設備']].every(([a,b])=>S.bare(a)===b),'去掉編號：'+['UPS','AB 8000','接收耦合器 2'].map(S.bare));
  /* 設備清單：順序照設備組成表，數量和位置自己算 */
  {const x=mk((s,x)=>{Object.assign(s,S.starter(6,id));s.tw.h=30;s.an=S.antennas(s,id,['mw','odr']);s.md={rt:'AB-1',a_omni:'CD-2',bt:'EF-3',rk0:'GH-4'}}),s=x.site,L=S.list(x),q=n=>S.list(x).find(r=>r.n===n);
    ok(L.map(r=>`${r.n}${r.q}${r.u}`).join()==='無線電中繼站臺1部,站臺路由器2臺,雙工器1臺,發射耦合器1臺,預選濾波器2臺,接收耦合器2臺,射頻天線（含饋線）2支,不斷電主機 2 kVA1臺,不斷電電池箱1臺,電池組6顆,機櫃（天線系統）1座,機櫃（無線電設備）1座,網路交換器1臺,微波天線1套,4G／5G 戶外路由器1臺,接地系統1式,站臺控制器2臺,接收分配器1臺,接線面板1片,PoE 電源1臺','設備清單的順序和數量：'+L.map(r=>r.n+r.q));
    ok(q('站臺路由器').at==='機櫃 2 U38、U36'&&q('站臺路由器').m==='AB-1'&&q('無線電中繼站臺').m==='GTR 8000'&&q('無線電中繼站臺').key==='model'&&q('無線電中繼站臺').sub==='6 頻道'&&q('射頻天線（含饋線）').at==='鐵塔 30 m'&&q('機櫃（天線系統）').m==='GH-4'&&q('接地系統').key==='','位置寫在一起、型號對得上');
    ok(new Set(L.map(r=>r.key).filter(Boolean)).size===L.length-1&&S.listText(x).split('\n').length===L.length&&/^2\. 站臺路由器　AB-1　2 臺$/m.test(S.listText(x))&&/^1\. 無線電中繼站臺　GTR 8000　1 部（6 頻道）$/m.test(S.listText(x)),'複製成文字：'+S.listText(x).split('\n').slice(0,2));
    /* 改名稱：型號跟著走；另一臺還是原本的 */
    const [a,b]=of(s,'rt'),k0=S.mdKey(a);a.n='備援路由器';S.mdMove(s,k0,S.mdKey(a));ok(S.mdKey(a)==='rt:備援路由器'&&s.md['rt:備援路由器']==='AB-1'&&s.md.rt==='AB-1'&&q('備援路由器').q===1&&q('站臺路由器').q===1,'改其中一臺的名稱：分開列，型號都在');const k1=S.mdKey(b);b.n='備援路由器 2';S.mdMove(s,k1,S.mdKey(b));ok(!('rt' in s.md)&&q('備援路由器').q===2,'兩臺都改了：合在一起，舊的那一格拿掉');
    ok(J(Q.cleanStation(JSON.parse(J(x)),'s1').site.md)===J(s.md),'改過名稱的型號存得起來');ok(!S.list(mk()).length&&S.listText(mk())==='','什麼都沒有：清單是空的');
    ok(S.list(mk(s=>{s.rk=old(2)})).map(r=>r.n+r.q).join()==='無線電基地臺2,路由器1,雙工器／合路器1,不斷電主機 3 kVA1,不斷電電池箱2,機櫃（無線電）1,機櫃（電源與傳輸）1,網路交換器1,接地系統1,饋線避雷器面板1,通風面板1,光纖終端箱1,網路配線架1,微波室內機1,LTE 路由器1,電源分配器1','以前的排法也列得出清單：'+S.list(mk(s=>{s.rk=old(2)})).map(r=>r.n+r.q))}
  /* 填一臺，同樣的一起填；排下一座站臺，型號、耗電、重量帶過去 */
  {const s=std(),[a,b]=of(s,'rt');a.w=122;ok(S.fillSame(s,a,'w')===1&&b.w===122&&of(s,'ctl').every(o=>o.w===null),'同一種設備一起填耗電');b.w=90;ok(S.fillSame(s,a,'w')===0&&b.w===90,'已經填過的不蓋掉');a.kg=4.9;S.fillSame(s,a,'kg');s.md={rt:'AB-1',a_omni:'CD-2'};
    const y=mk(z=>{z.md={rt:'舊的'}}),t=mk(z=>Object.assign(z,S.starter(6,id))),n=t.site;n.md.a_omni='自己填的';ok(S.inherit(n,[{site:s},y])!==null&&n.md.rt==='AB-1'&&n.md.a_omni==='自己填的'&&of(n,'rt').every(o=>o.w===122&&o.kg===4.9)&&of(n,'ctl').every(o=>o.w===null),'從別座帶過來，自己填的不動');
    const u=std();of(u,'ups')[0].va=6000;s.rk[0].L.find(o=>o.k==='ups').w=77;ok(S.inherit(u,[{site:s}])&&of(u,'ups')[0].w===null,'容量不一樣的不算同一種');ok(S.inherit(std(),[])===null&&S.inherit(std(),[mk()])===null,'沒有別座、別座是空的：不說有帶')}
  /* 帶到會勘頁的說明、還沒填的、報告 */
  {const x=mk();ok(S.STEPS.every(q=>S.brief(x,q.k)==='')&&S.missing(x,false).length===17,'什麼都沒做：沒有說明，17 項沒填：'+S.missing(x,false).length);ok(S.report(x).filter(b=>b.t==='h').map(b=>b.s).join()==='一、基本資料,二、現場狀況與作法,三、注意事項','空的報告只有三章');
    const fill=(x,f)=>{x.code='SITE-001';x.note='不可以印出來的備註';x.sv.who='王小明';x.sv.date='2026-12-23';x.sv.note='路窄 <b>&';x.unit={br:'甲分署',grp:'',post:''};const s=x.site;s.name='甲"山<站>';s.tw.h=30;f(s);s.an.find(a=>a.k==='mw').dir=34;s.q.gen='沒有發電機';for(const o of all(s))o.kg=null;
      const p=F.fromSurvey({first:'S',autoLast:true,name:'機房',walls:[4200,3800,4200,null].map(len=>({len,turn:'R',ops:[]}))},null).plan,r=S.room(p,id,S.dims(s));p.objs=r.objs;p.routes=r.routes;const far=a=>a.k==='mw'?'乙水站':'';return S.report(x,{plan:p,size:'460 × 420 cm',photos:[{id:'a',n:1,k:'stow',cap:'鐵塔'},{id:'b',n:2,k:'stow',cap:'鐵塔'}],far,km:a=>a.k==='mw'?{dir:34,km:16.2}:null})},hs=B=>B.filter(b=>b.t==='h').map(b=>b.s);
    const B=fill(x,s=>{Object.assign(s,S.starter(6,id));s.an=S.antennas(s,id,['mw','odr']);s.md={dup:'<AB>&"'}}),t=J(B),s=x.site;
    ok(hs(B).join()==='一、基本資料,二、現場狀況與作法,三、備註,四、設備清單,五、機櫃配置,六、不斷電與電池組（粗估）,七、鐵塔與天線,八、鐵塔材料（估算）,九、機房平面圖,十、配線與線槽,十一、材料估算（含一成餘裕）,十二、注意事項','規劃報告的章節：'+hs(B));ok(B.filter(b=>b.t==='plan').map(b=>b.k||'plan').join()==='rack,tower,plan','三張圖都在');
    ok(!/不可以印出來|王小明|undefined|NaN|null/.test(t)&&!/\b0 kg/.test(t)&&/設備重量都還沒填/.test(t),'設備備註、會勘人員不印；沒填的重量不印成 0');ok(/對 乙水站，16\.2 km/.test(t)&&/東北 34°/.test(t)&&/有沒有發電機：沒有發電機/.test(t)&&/1、2/.test(t)&&/須由合格電匠／電機技師依用戶用電設備裝置規則確認/.test(t)&&/結構技師/.test(t),'對方站臺、方向、照片號碼、用電與結構的提醒都在');ok(!/沒有畫線槽/.test(t),'照建議擺的機房，線槽都有算到');
    ok(/2045×1100×600 mm/.test(t)&&/2 支，離塔腳 30 m/.test(t)&&/電池組 6 顆 12 V 100 Ah，GTR 8000 約撐 2\.8～3\.1 小時（粗估）/.test(t)&&/還不確定靠什麼/.test(t)&&/4 顆一串/.test(t)&&/沒算到還沒填耗電的 9 項：接收耦合器、/.test(t),'機櫃大小、兩支射頻天線、電池撐多久、沒填耗電的都有寫');
    ok(B.find(b=>b.k==='tower').h===16&&(()=>{for(let i=0;i<9;i++)S.put(s,'lte',id());const h=S.report(x).find(b=>b.k==='tower').h;return h===22})(),'天線多，圖就放高一點');
    const img=k=>[k,{rid:'rId1'+k.length,w:1000,h:1200}],z=D.parts({blocks:B.filter(b=>b.t!=='photos'),imgs:new Map([img('rack'),img('tower'),img('plan')]),media:[],foot:'頁尾',title:'規劃報告',now}).find(f=>f.name==='word/document.xml').data;ok((z.includes('甲&quot;山&lt;站&gt;')||z.includes('甲"山&lt;站&gt;'))&&/&lt;AB&gt;&amp;/.test(z)&&!z.includes('<AB>'),'Word：站名、型號裡的特殊字元有轉換');ok((z.match(/<w:drawing>/g)||[]).length===3,'Word：三張圖都放進去');
    /* 以前的排法：不斷電那一章照舊，另外多一章設備清單 */
    const o=mk(),C=fill(o,s=>{s.rk=old(6);s.an=ant3(s)}),u=J(C);ok(hs(C).join()==='一、基本資料,二、現場狀況與作法,三、備註,四、設備清單,五、機櫃配置,六、不斷電系統（粗估）,七、鐵塔與天線,八、鐵塔材料（估算）,九、機房平面圖,十、配線與線槽,十一、材料估算（含一成餘裕）,十二、注意事項'&&/GTR 8000 每臺 3U/.test(u)&&/至少 5000 VA（圖上 3000 VA）/.test(u)&&!/電池組/.test(u.replace(/不斷電與電池組/g,''))&&!/undefined|NaN|null/.test(u),'以前的站臺也產得出報告：'+hs(C))}
}
// 備份檔分段讀取：結果要和一次 JSON.parse 完全一樣，不管切在哪裡
// ===== 會勘彙整：從會勘清單和備註看出問題、記下來的那一筆、照問題歸納、逐項統計、給上級看的報告和講稿 =====
{const {RADIO:Q,REPORT:P,DOCX:D,CAR:C,BOAT:B,NOTES:N,STAT:Z0,ISS:I}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js']),now='2026-12-24T01:00:00.000Z',J=JSON.stringify,rnd=RND(27),KS=Object.keys(Q.KIND),TX=k=>Object.keys(Q.F).filter(p=>/[st]/.test(Q.F[p][0])&&!/\.type$/.test(p)&&p.startsWith({fixed:'sv.',car:'car.',boat:'boat.',site:'site.q.'}[k]));
  const put=(o,p,v)=>{const k=p.split('.'),z=k.pop();k.reduce((a,q)=>a[q],o)[z]=v},mk=(id,k='fixed',f)=>{const x=Q.blank(id,now,k);x.code=id.toUpperCase();if(f)f(x);return x},see=x=>I.auto(x).map(q=>q.id).join('+');
  /* 代號就是存檔內容：只能新增，不可以改名、拿掉。新增時這裡一起補 */
  const CODES='host-bad host-hot host-wet host-room host-shelf panel-bad panel-far ant-bad ant-near ant-mast ant-roof feed-new feed-spec feed-conn feed-leak feed-duct pwr-ext pwr-out pwr-len pwr-cir pwr-cap bat-old bat-none gen-none gen-bad ups-bat ups-cap ups-bad gnd-box gnd-nobox gnd-bar gnd-none gnd-ohm rod-none rod-bad room-ac room-none tow-bad mw-bad lte-bad wan-wait gps-bad wifi-bad old-mix rx-bad go-none';
  ok(I.CAT.map(c=>c.id).join(' ')===CODES&&I.CAT.every(c=>/^[a-z]+-[a-z]+$/.test(c.id)&&c.t.length<=20&&c.a.length>3)&&new Set(I.CAT.map(c=>c.t)).size===I.CAT.length,'常見問題的代號、名稱沒有改也沒有重複');
  for(const k of KS){const L=I.CAT.filter(c=>k in c.k),S=Q.stepsOf({kind:k,[k]:{}}).map(q=>q.k).concat(Object.values(Q.stepBy).map(q=>q.k));ok(L.length>=10&&L.every(c=>c.k[k]===''||S.includes(c.k[k])),`${Q.KIND[k].n}：${L.length} 種常見問題，都對得到會勘清單的項目`)}
  ok(I.CAT.every(c=>Object.keys(c.k).length&&Object.entries(c.k).every(([k,v])=>KS.includes(k)&&(v===''||Q.KIND[k].steps.some(q=>q.k===v)))),'每一種問題放在哪一列：那一種設備真的有那一列');
  /* 選單裡的每一個選項要不要算問題，全部列在這裡：以後新增選項，就要決定它算不算。沒列到的都不算 */
  {const W={'sv.host':{'機櫃內，新增層板':'host-shelf'},'sv.feed':{重拉:'feed-new'},'sv.pwr':{'目前用延長線，新增延伸插座':'pwr-ext',主機旁新增插座:'pwr-out',電源線加長:'pwr-len','由配電箱拉獨立迴路，新增專用插座':'pwr-cir'},'sv.gnd':{'沿用既有接地，更換鏽蝕的銅排':'gnd-bar','接地箱損壞，更換接地箱':'gnd-box',需新設接地極:'gnd-none'},
      'site.q.ups':{'沿用原本的，更換電池':'ups-bat',更換成更大的容量:'ups-cap'},'site.q.pwr':{'用電不夠，要申請增加':'pwr-cap'},'site.q.room':{'已有冷氣，要維修':'room-ac','沒有冷氣，要新設':'room-none'},'site.q.tow':{'沿用，要先除鏽或補強':'tow-bad'},'site.q.omni':{更換新天線:'ant-bad'},'site.q.lte':{更換新的:'lte-bad'},'site.q.mw':{更換新天線:'mw-bad'},'site.q.wan':{還在申請:'wan-wait'},
      'site.q.gnd':{更換鏽蝕的銅排:'gnd-bar',更換接地箱:'gnd-box',新設接地系統:'gnd-none'},'site.q.rod':{'有，要檢修':'rod-bad','沒有，要新設':'rod-none'}},bad=[],hit=new Set();let n=0;
    for(const k of KS)for(const t of k==='car'?Object.keys(C.T):k==='boat'?Object.keys(B.T):[''])for(const st of Q.KIND[k].steps)for(const f of st.f){const x=mk('a',k,x=>{if(t)x[k].type=t});for(const o of Q.optsOf(x,f).map(String)){const y=mk('a',k,x=>{if(t)x[k].type=t});put(y,f.p,Q.parse(f.p,o).v);const w=(W[f.p]||{})[o]||'',g=I.auto(y);n++;if(w)hit.add(f.p+o);if(g.map(q=>q.id).join('+')!==w)bad.push(`${f.p}「${o}」→${g.map(q=>q.id)}`);
        /* 從選單選的：名稱已經講了，現場狀況就不再抄一次 */if(g.some(q=>q.d||q.k!==st.k))bad.push(`${f.p}「${o}」的說明或位置不對：${J(g)}`)}}
    ok(!bad.length&&n>300&&hit.size===Object.values(W).reduce((a,q)=>a+Object.keys(q).length,0),`會勘選單的 ${n} 個選項，哪些算問題都和表上一樣：${bad.slice(0,5).join('；')}`)}
  /* 自己打的、貼上來的：該抓的抓到，說沒事的、已經處理好的不可以誤抓 */
  {const T={'sv.pwr':'目前延長線、新增電源=pwr-ext|目前在插座=|電源線加長=pwr-len|不用延長線=|沒有使用延長線，插座在旁邊=|沒插座用延長線=pwr-ext|不要用延長線，新增延伸插座=pwr-out|延長線已拆除，新增插座=pwr-out|附近無插座=pwr-out|無線電插座旁=|插座不夠=pwr-out|不用新增插座=|新增電源供應器=|無熔絲開關旁插座=|沒有專用迴路=pwr-cir|沿用原本的專用迴路=|要拉專用電源=pwr-cir|電源額外做延伸插座=pwr-out|額外拉一個插座=pwr-out|另外做插座=pwr-out|加做插座=pwr-out|電源額外拉=pwr-out|插座位置延伸過來=pwr-out|沿用原本的延伸插座=|延伸插座已做好=|不用另外做插座=|使用牆壁既有插座=|插座旁新增壓條=|常跳電=pwr-cap|不會跳電=|電源線太短，接不到插座=pwr-len|漏電斷路器旁=|原本插座，已加長電源線=|ＯＫ=',
      'sv.gnd':'數值ok=|數值ok，箱體損壞，打不開=gnd-box|廳舍接地=|沿用既有接地（25 Ω 內）=|接地箱內銅排生銹=gnd-bar|銅排沒有鏽蝕=|銅排無鏽蝕，數值OK=|接地箱鏽蝕要換=gnd-box|沒有接地箱=gnd-nobox|無接地=gnd-none|新增接地棒=gnd-none|接地電阻 32 歐姆=gnd-ohm|數值 12=|數值28=gnd-ohm|25Ω=|25.5Ω=gnd-ohm|數值偏高=gnd-ohm|數值 NG=gnd-ohm|沒有超過25Ω=|標準25Ω，實測40Ω=gnd-ohm|小於 100 Ω=|箱體完整=|接地箱已更換=|不鏽鋼接地箱=|無法測量=|箱子打不開=gnd-box',
      'sv.feed':'重拉=feed-new|重拉（400）=feed-new|沿用原本的饋線=|饋線老化破損=feed-new|沒有破損，沿用=|重新佈線=feed-new|不用重拉=|已重拉=|進水=feed-new|穿牆處漏水=feed-leak|沒做防水=feed-leak|重新做防水=|不漏水=|接頭鏽蝕=feed-conn|沒有線槽=feed-duct','sv.host':'值班桌下左側機櫃=|西曬很熱=host-hot|曬不到太陽=|沒有地方放=host-room|窗邊會漏水=host-wet|主機故障=host-bad|值班桌破損=|需新增層板=host-shelf|機櫃內沒有層板=host-shelf|主機放監視器機櫃內，需新增層板=host-shelf|機櫃沒有空間，要加層板=host-shelf|層板上有別的設備，沒有地方放=host-room|放在機櫃層板上=|沿用原本的層板=|層板已裝好=',
      'sv.panel':'原本位置=|面板按鍵故障=panel-bad|離主機太遠=panel-far|放監視器機櫃，要加層板=host-shelf','sv.ant':'頂樓女兒牆 東側=|天線老舊=ant-bad|頂樓要申請=ant-roof|不用申請就能上去=|立桿鏽蝕=ant-mast|跟別的天線太近=ant-near','sv.bat':'不裝電瓶=|電瓶膨脹=bat-old|剛換新的=|上個月換過=|要更換=bat-old'},bad=[];let n=0;
    for(const [p,L] of Object.entries(T))for(const q of L.split('|')){const i=q.lastIndexOf('='),x=mk('a');put(x,p,Q.parse(p,q.slice(0,i)).v);n++;if(see(x)!==q.slice(i+1))bad.push(`${q}（得到 ${see(x)||'沒有'}）`)}ok(!bad.length,`自己打的 ${n} 種寫法：${bad.join('；')}`);
    /* 同一套規則好幾種設備共用：每一句都丟進每一種設備的每一欄，認出來的問題那一種設備都要有 */
    const E=[];for(const k of KS)for(const p of TX(k))for(const L of Object.values(T))for(const q of L.split('|')){const x=mk('a',k);put(x,p,Q.parse(p,q.slice(0,q.lastIndexOf('='))).v);for(const a of I.auto(x))if(a.k===undefined||!(k in I.BY[a.id].k))E.push(p+'→'+a.id)}ok(!E.length,'認出來的問題，那一種設備都有：'+[...new Set(E)])}
  /* 備註：一句一句看，寫法比清單自由得多。說沒事的、已經處理好的、講的是別的東西的（冷氣主機、監視器天線）都不可以誤抓 */
  {const SV={fixed:'接地箱打不開=gnd-box|接地箱損壞，要換新的=gnd-box|接地箱打不開，已跟所長約下週再看=gnd-box|天線在頂樓，鏽蝕嚴重=ant-bad|天線、饋線都要換新=ant-bad,feed-new|天線跟饋線都生鏽了=ant-bad,feed-new|天線，饋線，都生鏽了=ant-bad,feed-new|頂樓要先跟所長拿鑰匙\n天花板要開孔，單位希望年底前完成=ant-roof|上頂樓要向管理室申請=ant-roof|頂樓進不去=ant-roof|目前用延長線=pwr-ext|目前用延長線，要新增插座=pwr-ext|目前用延長線\n要新增插座=pwr-ext|旁邊沒有插座，要新增=pwr-out|電瓶膨脹=bat-old|電瓶沒電要換=bat-old|通話不清楚，收訊很差=rx-bad|這裡無線電常常收不到=rx-bad|港區是通訊死角=rx-bad|饋線老舊建議重拉=feed-new|饋線沒有走線槽=feed-duct|進線孔漏水=feed-leak|單位下午沒人在=go-none|主機放值班臺，有漏水=host-wet|主機常當機=host-bad|主機要放值班臺，但是放不下=host-room|主機沒有地方放=host-room|主機在鐵皮屋，很熱=host-hot|面板按鍵壞了=panel-bad|115年要更換電瓶=bat-old|1.天線鏽蝕 2.饋線老化=ant-bad,feed-new|立桿鬆動=ant-mast|用電量不夠，常跳電=pwr-cap|接地電阻 30 歐姆=gnd-ohm|沒有接地箱=gnd-nobox|電瓶膨脹，但是還沒換好=bat-old|接地箱損壞，已請廠商報價=gnd-box|接地箱已更換=|接地箱損壞，已更換=|接地箱損壞，廠商12/5已修好=|電瓶膨脹，上週已換新電瓶=|天線壞了，接地箱也壞了，都已更換=|接地箱損壞，天線已更換=gnd-box|天線沒有鏽蝕=|電瓶去年換過=|112年更換過天線=|不確定有沒有接地箱=|怕下雨會漏水，要做防水=|鑰匙在值班臺=|冷氣主機壞了=|網路接頭鬆動=|監視器天線壞掉=|單位希望主機放值班臺旁邊=|線槽要用白色的=|天線要換位置=|天線在頂樓，建議換位置=|面板要換到值班臺=|主機不能用延長線=|女兒牆有裂縫=|天線架在女兒牆，女兒牆有裂縫=|電話線槽破損=|手機收不到訊號=|線槽破損=|水管接頭漏水=|若要新增插座請先通知=|不用新增插座=|電源沿用原本的插座=|電源要另外做延伸插座=pwr-out|不用額外做插座=|沿用原本的延伸插座=|已經做好延伸插座=|通話清楚=|改用隔壁機櫃，需新增層板=host-shelf|使用監視器機櫃，要加裝層板機櫃=host-shelf|層板*2=host-shelf|主機沒有地方放，要加層板=host-shelf|主機常當機，層板已裝好=host-bad|主機放在機櫃層板上=|原本機櫃就有層板，不用新增=|接地電阻 5 歐姆=|之前的饋線壞掉，重新拉過了=|饋線走線槽=|以免天線鬆動=|頂樓鑰匙在值班臺=|GPS 收不到訊號=',
        car:'GPS 收不到訊號=gps-bad|WiFi 連不上=wifi-bad|天線夾具鬆動=ant-bad|電瓶老化=bat-old|接地箱損壞=',
        boat:'會干擾雷達=old-mix|不會干擾雷達=|進線孔漏水=feed-leak',
        site:'冷氣不冷=room-ac|發電機故障=gen-bad|鐵塔要除鏽=tow-bad|對外線路還在申請=wan-wait|不斷電電池要換=ups-bat|微波天線要更換=mw-bad|沒有避雷針=rod-none'},
      /* 設備備註常是以前的紀錄：只寫「更換電瓶」不算，寫了「要」才算 */NT={fixed:'設在二樓機房，鑰匙由值班臺保管=|層板要加一片=host-shelf|114年新增層板=|主機外殼有凹痕=|更換電瓶=|2024/5/3 更換電瓶=|電瓶於113年更換=|新增電源=|電瓶要更換=bat-old|主機外殼破損=host-bad|設備老舊=host-bad|設備老舊，建議汰換=host-bad|饋線重拉=|113/5 重拉饋線=|天線老舊=ant-bad|需新增插座=pwr-out|目前接延長線=pwr-ext|電源供應器是 113 年買的，序號貼在背面='},bad=[];let n=0;
    for(const [p,T] of [['sv.note',SV],['note',NT]])for(const [k,L] of Object.entries(T))for(const q of L.split('|')){const i=q.lastIndexOf('='),x=mk('a',k);put(x,p,q.slice(0,i));n++;const g=I.auto(x);if(g.map(q=>q.id).sort().join()!==q.slice(i+1).split(',').filter(Boolean).sort().join()||g.some(q=>q.p!==p||!Z0.norm(x.sv.note||x.note).includes(Z0.norm(q.d))||q.d.length>I.LEN.d||!(k in I.BY[q.id].k)))bad.push(`${k}「${q}」（得到 ${J(g)}）`)}
    ok(!bad.length&&n===118,`備註的 ${n} 句：${bad.join('；')}`);
    /* 清單已經看出來的，備註又寫一次：只算一件，位置照清單的 */
    const x=mk('a','fixed',x=>{x.sv.gnd='數值 OK，箱體損壞打不開';x.sv.pwr='主機旁新增插座';x.sv.note='接地箱打不開。目前用延長線，旁邊沒插座。天線老舊'});ok(I.auto(x).map(q=>q.id+':'+q.p).join()==='gnd-box:sv.gnd,pwr-out:sv.pwr,ant-bad:sv.note'||I.auto(x).map(q=>q.id+':'+q.p).sort().join()==='ant-bad:sv.note,gnd-box:sv.gnd,pwr-out:sv.pwr','清單和備註寫同一件事只算一次：'+I.auto(x).map(q=>q.id+':'+q.p));
    /* 看過的備註會記住結果：換一臺、換種類、換成另一種備註都要是自己的，拿到的結果被改了也不可以影響下一次 */
    {const s='天線立桿歪了，更換電瓶，饋線要重拉，接地箱損壞',X=[['a','fixed','sv.note',18],['b','fixed','sv.note',40],['c','fixed','note',18],['d','boat','sv.note'],['e','car','sv.note']].map(([id,k,p,len])=>mk(id,k,x=>{Q.put(x,p,s);if(len)x.fdr={type:'1/2',len}})),run=()=>X.map(x=>I.auto(x)),A=run(),a=J(A);for(const L of A)for(const q of L)q.d=q.id='改掉';const B=run(),d=i=>(B[i].find(q=>q.id==='feed-new')||{}).d;
      ok(J(B)===a&&/約 18 m/.test(d(0))&&/約 40 m/.test(d(1))&&B[0].some(q=>q.id==='bat-old')&&!B[2].some(q=>q.id==='bat-old')&&B[3].every(q=>'boat' in I.BY[q.id].k)&&B[4].every(q=>'car' in I.BY[q.id].k)&&B[0].some(q=>q.id==='gnd-box')&&!B[4].some(q=>q.id==='gnd-box'),'記住的結果不會混到別臺：'+J(B.map(L=>L.map(q=>q.id+':'+q.d))))}
    /* 亂打的備註：不可以出錯，也不可以認出那一種設備沒有的問題 */
    const AB=[...'天線饋主機接地箱銅排電瓶延長插座漏水壞鏽要換已沒有不頂樓申請 ，。、；：（）\n１2.５$^*[('];let e=0;for(let t=0;t<4000;t++){const x=mk('a',KS[t%4]);x[t%3?'sv':'x']=t%3?x.sv:0;const s=Array.from({length:1+rnd(60)},()=>AB[rnd(AB.length)]).join('');if(t%3)x.sv.note=s;else x.note=s;try{if(!I.auto(x).every(q=>I.BY[q.id]&&x.kind in I.BY[q.id].k&&typeof q.d==='string'))e++}catch(err){e++}}ok(!e,'亂打的備註不會出錯：'+e)}
  /* 沿用的舊線超過 30 米還是 400 才算；要重拉的不算（會勘清單會提醒用哪一種線） */
  ok(see(mk('a','fixed',x=>{x.sv.feed='沿用原本的饋線';x.fdr={type:'400',len:35}}))==='feed-spec'&&see(mk('a','fixed',x=>{x.sv.feed='沿用原本的饋線';x.fdr={type:'1/2',len:35}}))===''&&see(mk('a','fixed',x=>{x.sv.feed='重拉';x.fdr={type:'400',len:35}}))==='feed-new','饋線規格不合只看沿用的');
  /* 亂打的字：不可以出錯，也不可以認出不存在的代號 */
  {const AB=[...'延長線插座沒有不壞鏽接地箱銅排數值超過25Ω重拉漏水要換新增 ，。（）\nab0.５$^*'];let bad=0;for(let t=0;t<3000;t++){const x=mk('a',KS[t%4]);for(const p of TX(x.kind))if(!rnd(3)){put(x,p,Q.parse(p,Array.from({length:rnd(30)},()=>AB[rnd(AB.length)]).join('')).v)}try{if(!I.auto(x).every(q=>I.BY[q.id]&&typeof q.d==='string'&&x.kind in I.BY[q.id].k))bad++}catch(e){bad++}}ok(!bad,'亂打的字不會出錯：'+bad)}
  /* ---------- 貼文字進來 → 彙整（虛構的地點） ---------- */
  const text=['甲山','乙水','丙港','丁溪','戊灣','己嶺'].map((n,i)=>`${n}安檢所\n機櫃：值班桌下\n饋線：重拉（${i===1?'1/2':'400'}）、長度${[20,70,25,15,29,20][i]}米\n接地：${i?'數值ok':'數值ok，箱體損壞，打不開'}\n電源：${i===2?'目前在插座':i===4?'電源線加長':'目前延長線、新增電源'}`).join('\n\n'),of0=x=>I.list(x,[]);let k=0;
  const X=Q.group(N.make(N.plan(text,[],[],'',{}).blocks,[],{now,id:()=>'p'+(++k),date:'2026-12-20'}).list).flatMap(g=>g.list),S=I.sum(X,of0);
  ok(X.length===6&&S.groups.map(g=>g.id+g.L.length).join()==='feed-new6,pwr-ext4,pwr-len1,gnd-box1'&&S.open.length===12&&!S.ok.length&&!S.off.length&&!S.todo.length,'六個地點歸納成四種、十二件，多的在前面：'+S.groups.map(g=>g.id+g.L.length));
  ok(I.wires(S.open).map(I.wireText).join('；')==='400 饋線 5 處共 109\u00a0m；1/2 饋線 1 處共 70\u00a0m'&&of0(X[0]).map(q=>q.t+'/'+q.d).join('｜')==='饋線要重拉/400 饋線，約 20 m｜目前用延長線供電/目前延長線、新增電源｜接地箱損壞/數值ok，箱體損壞，打不開','饋線合計、每一件的現場狀況：'+of0(X[0]).map(q=>q.t+'/'+q.d).join('｜'));
  ok(I.lead(S)==='會勘 6 個地點，都有問題，歸納成 4 種、共 12 件。'&&I.talk(S,{brief:1}).length===5&&I.talkText(S).includes('\n\n接下來是每一項的位置和作法，一共 6 處。\n\n')&&!/接下來|現場狀況都是/.test(I.talkText(S,{brief:1}))&&I.talkText(S).startsWith('這次會勘 6 個地點，都有問題，歸納成 4 種、共 12 件。\n\n第一，饋線要重拉，6 處都有。要用 400 饋線 109 公尺、1/2 饋線 70 公尺。建議重新拉饋線')&&I.talkText(S).includes('第二，目前用延長線供電，有 4 處。包括甲山安檢所、乙水安檢所、丁溪安檢所、己嶺安檢所。現場狀況都是：目前延長線、新增電源。建議')&&I.talkText(S).includes('第四，接地箱損壞，在甲山安檢所。現場狀況：數值ok，箱體損壞，打不開。建議更換接地箱。'),'講稿：'+I.talkText(S));
  /* 每一項的作法：問題講過的不再講一次，但要交代有幾處，數字才對得起來；都還沒寫的合成一句 */
  ok(I.talkText(S).split('一共 6 處。\n\n')[1]==='主機＋電源供應器：6 處都是「值班桌下」。\n\n電源插座：丙港安檢所是「目前在插座」；有問題的 5 處前面講過了。\n\n接地系統：「數值ok」有 5 處；有問題的 1 處前面講過了。\n\n面板、天線、電瓶：每一處都還沒寫。','講稿的每一項：'+I.talkText(S).split('一共 6 處。')[1]);
  /* ---------- 使用者改過的 ---------- */
  {const R=new Map(),x=X[0],of=y=>I.list(y,[...R.values()].filter(r=>r.sid===y.id)),g=(y,id)=>of(y).find(q=>q.id===id),set=(y,id,f,v,at=now)=>{const r=I.edit(y,g(y,id),{[f]:v},at);R.set(y.id+':'+id,r);return r};
    let r=set(x,'feed-new','ask','fund');ok(r.sid===x.id&&r.k==='feed'&&r.ask==='fund'&&!r.own.length&&!r.man&&r.updated===now&&r.created===now&&of(x).length===3&&g(x,'feed-new').auto,'只選了要經費：其他的字還是跟著會勘走');
    x.fdr.len=22;ok(g(x,'feed-new').d==='400 饋線，約 22 m','會勘的長度改了，現場狀況跟著變');
    set(x,'feed-new','d','外皮破損');x.fdr.len=20;ok(g(x,'feed-new').d==='外皮破損'&&g(x,'feed-new').own.join()==='d'&&set(x,'feed-new','d','400 饋線，約 20 m').own.length===0,'自己改過的字不會被會勘蓋掉；改回一樣的就當作沒改過');
    ok(set(x,'feed-new','do','先請廠商估價').own.join()==='do'&&I.sum(X,of).groups[0].do.length===2&&set(x,'feed-new','do',I.BY['feed-new'].a).own.length===0,'建議作法也一樣');
    ok(set(x,'feed-new','cost','1.2 萬').cost===12000&&set(X[1],'feed-new','ask','fund')&&set(X[2],'feed-new','ask','work'),'金額看得懂「萬」');
    let Z=I.sum(X,of),A=I.asks(Z);ok(A.map(a=>`${a.n}/${a.g.t}/${a.c}/${a.cost}/${a.no}`).join('｜')==='經費/饋線要重拉/2/12000/1｜派工或找廠商/饋線要重拉/1/0/1','要上級協助的：'+A.map(a=>`${a.n}/${a.g.t}/${a.c}/${a.cost}/${a.no}`).join('｜'));
    ok(Z.groups[0].ask===null&&Z.groups[1].ask===''&&Z.groups[0].lv==='','每個地點選的不一樣：null');
    set(X[4],'pwr-len','lv','hi');Z=I.sum(X,of);ok(Z.groups[0].id==='pwr-len'&&Z.groups[0].hi===1&&Z.groups[1].id==='feed-new'&&I.talk(Z)[0].s==='其中最急的是「電源線不夠長」。','急的排最前面');
    /* 已解決、不列入 */
    set(x,'gnd-box','st','ok');set(X[3],'pwr-ext','off',1);Z=I.sum(X,of);ok(Z.open.length===10&&Z.ok.length===1&&Z.off.length===1&&!Z.groups.some(q=>q.id==='gnd-box')&&I.lead(Z).includes('共 10 件')&&I.talkText(Z).includes('已經解決的有 1 件。甲山安檢所的「接地箱損壞」。'),'已解決、不列入的不算在待處理：'+[Z.open.length,Z.ok.length,Z.off.length]);
    /* 會勘改到看不出來：只選過急不急的跟著不見；寫過字、已解決的留著；不列入的也不見 */
    const keep=X.map(y=>({...y.sv}));X[4].sv.pwr='目前在插座';x.sv.gnd='數值ok';X[3].sv.pwr='目前在插座';ok(!g(X[4],'pwr-len')&&g(x,'gnd-box').st==='ok'&&g(x,'gnd-box').gone&&!g(X[3],'pwr-ext'),'會勘改好了：問題跟著不見，已解決的還在');
    X[4].sv.pwr='電源線加長';ok(g(X[4],'pwr-len').lv==='hi','又改回來：之前選的還記得');set(X[4],'pwr-len','d','差兩米');X[4].sv.pwr='';ok(g(X[4],'pwr-len').gone&&g(X[4],'pwr-len').d==='差兩米','寫過字的不會自己不見');X.forEach((y,i)=>Object.assign(y.sv,keep[i]));
    /* 自己加的：常見的、自己打的。同樣名稱的歸在一起（全形半形、空白不分） */
    R.clear();for(const [y,id,o] of [[X[0],'rx-bad'],[X[1],'u1',{t:'值班臺太小 A',do:'換大一點的'}],[X[2],'u2',{t:'值班臺太小Ａ'}]])R.set(y.id+':'+id,I.make(y,id,now,o));Z=I.sum(X,of);
    ok(Z.groups.find(q=>q.id==='rx-bad').t==='通話不清楚或收不到'&&Z.groups.filter(q=>q.t.startsWith('值班臺太小')).length===1&&Z.groups.find(q=>q.t==='值班臺太小 A').L.length===2&&I.typed(Z.open).length===1&&I.typed(Z.open)[0].do==='換大一點的'&&!g(X[0],'rx-bad').gone,'自己加的：同一個問題歸在一起');
    ok(I.edit(X[1],g(X[1],'u1'),{t:'  '},now).t==='值班臺太小 A'&&I.edit(X[1],g(X[1],'u1'),{t:'桌子太小'},now).t==='桌子太小'&&I.edit(X[0],g(X[0],'rx-bad'),{t:'亂改'},now).t==='通話不清楚或收不到','自己打的才能改名稱，也不能改成空的');
    /* 匯入：設備還在的才收，修改時間較新的為準 */
    const a=I.make(X[0],'rx-bad','2026-12-24T01:00:00.000Z'),b=I.edit(X[0],g(X[0],'rx-bad'),{lv:'hi'},'2026-12-24T02:00:00.000Z'),c=I.make(X[1],'go-none',now),old=(s,i)=>s===X[0].id&&i==='rx-bad'?b:undefined;
    ok(I.merge(old,[a,c],()=>true).map(q=>q.id).join()==='go-none'&&I.merge(()=>a,[b],()=>true)[0].lv==='hi'&&!I.merge(()=>undefined,[c],()=>false).length&&I.merge(()=>undefined,[a,b,a],()=>true).length===1&&I.merge(()=>undefined,[b,a],()=>true)[0].lv==='hi','匯入：比較新的留下、沒有這臺設備的不收')}
  /* ---------- 不可信的資料 ---------- */
  {const E='<img src=x onerror=alert(1)>',r=I.clean({id:'x',sid:'y',k:'__proto__',t:E+'\u0000\n換行',d:'字'.repeat(900),do:{a:1},own:['d','x','d'],lv:'big',ask:'constructor',cost:'-5',st:'ok',ph:['a','a',E,3,'b-1'],man:'yes',off:0,created:'昨天',updated:'2099-01-01T00:00:00Z'},'s1','abc');
    ok(r.id==='abc'&&r.sid==='s1'&&r.k===''&&!/[\u0000\n]/.test(r.t)&&r.d.length===I.LEN.d&&r.own.join()==='d'&&r.lv===''&&r.ask===''&&r.cost===null&&r.st==='ok'&&r.ph.join()==='a,b-1'&&r.man===1&&r.created===''&&r.updated==='2099-01-01T00:00:00Z'&&J(I.clean(r,'s1','abc'))===J(r),'亂七八糟的資料洗乾淨，再洗一次一樣：'+J(r).slice(0,200));
    ok([null,1,'a',[],{},{t:'  '}].every(o=>!I.clean(o,'s1','abc'))&&!I.clean({t:'好'},'s:1','abc')&&!I.clean({t:'好'},'s1','a:b')&&!I.clean({t:'好'},'s1','x'.repeat(41))&&!I.clean({t:''},'s1','constructor')&&I.clean({t:'新版才有的',d:'說明'},'s1','new-code').t==='新版才有的'&&I.clean({t:'改掉名稱'},'s1','feed-new').t==='饋線要重拉','沒有名稱、代號不合法的不收；較新版本的問題照樣留著');
    ok(I.list(X[0],[I.clean({t:'新版才有的',man:1,do:'照新版的作法'},X[0].id,'new-code')]).find(q=>q.id==='new-code').do==='照新版的作法','認不得的問題：用存著的字列出來')}
  ok(['','  ','12,000','１２０００','NT$ 3,500 元','1.2萬','0'].map(I.money).join('|')==='||12000|12000|3500|12000|0'&&['abc','-5','一萬','1e9','3000左右'].every(v=>Number.isNaN(I.money(v)))&&I.money('99999999999999')!==I.money('99999999999999'),'金額：看不懂的不猜');
  ok(I.roc('2026-12-24')==='115年12月24日'&&I.roc('1911-01-01')==='1911-01-01'&&I.roc('')===''&&I.roc('亂寫')==='','國曆日期');
  /* ---------- 名稱、數量 ---------- */
  {const L=[mk('a','fixed',x=>{x.unit.post='甲山安檢所'}),mk('b','fixed',x=>{x.unit.post='甲山安檢所'}),mk('c','car',x=>{x.car.plate='KAA-0001'}),mk('d','boat',x=>{x.boat.no='PP-1'}),mk('e','site',x=>{x.site.name='高山站'}),mk('f')],M=Q.names(L);
    ok([...M.values()].join('｜')==='甲山安檢所（A）｜甲山安檢所（B）｜KAA-0001｜PP-1｜高山站｜F'&&I.count(L)==='2 個地點、1 臺車裝臺、1 臺船臺、1 座站臺'&&I.count([])==='0 個地點','上級聽得懂的名稱；同一個安檢所兩臺算一個地點：'+[...M.values()].join('｜')+'／'+I.count(L));
    const Z=I.sum(L,of0);ok(Z.todo.length===6&&I.lead(Z)==='一共 2 個地點、1 臺車裝臺、1 臺船臺、1 座站臺，都還沒會勘，沒有待處理的問題。','還沒會勘的不可以說成會勘過：'+I.lead(Z));
    L[0].sv.feed='重拉';L[1].sv.pwr='目前在插座';L[2].car.host='後車廂右側';const Y=I.sum(L,of0);ok(Y.todo.length===3&&I.lead(Y)==='一共 2 個地點、1 臺車裝臺、1 臺船臺、1 座站臺，已經會勘 1 個地點、1 臺車裝臺，其中 1 個地點有問題，歸納成 1 種、共 1 件。'&&I.talkText(Y).includes('要')&&I.talkText(Y).includes('長度還沒量。')&&I.talkText(Y).includes('還有 3 處沒會勘。PP-1、高山站、F。'),'有的還沒會勘：'+I.talkText(Y));
    L[1].sv.note='備註也算有會勘';ok(I.sum([mk('g','fixed',x=>{x.sv.note='頂樓上不去'})],of0).todo.length===0,'只寫了備註也算看過')}
  /* ---------- 照片：沒挑就放那一項的第一張；同一張用兩次只放一次；刪掉、移走的不算 ---------- */
  {const x=X[0],P1=[{id:'f1',k:'feed',n:3},{id:'f2',k:'feed',n:4},{id:'g1',k:'gnd',n:5}],R=[I.edit(x,of0(x).find(q=>q.id==='pwr-ext'),{ph:['f1','不見了','g1']},now)],of=y=>y===x?I.list(x,R):of0(y),Z=I.sum([x],of),A=I.album(Z,()=>P1);
    ok(A.L.map(q=>q.id+q.n).join()==='f11,g12'&&A.no.get(x.id+':feed-new').join()==='1'&&A.no.get(x.id+':pwr-ext').join()==='1,2'&&A.no.get(x.id+':gnd-box').join()==='2'&&A.L[0].cap==='照片 1　甲山安檢所　饋線要重拉、目前用延長…'&&I.pics({ph:[],k:'feed'},P1).length===0&&I.pics({ph:null,k:''},P1).length===0,'報告的照片重新編號：'+J(A.L));
    const T=I.report(Z,{date:'2026-12-24',album:A}),d=T.filter(b=>b.t==='table')[1];ok(d.rows.map(r=>r[3]).join()==='1,1、2,2'&&T[T.length-1].t==='photos'&&T[T.length-1].items.length===2,'明細寫照片幾號，附件的號碼對得起來：'+d.rows.map(r=>r[3]))}
  /* ---------- 亂組合：數字對得起來、報告的表格完整、不該出現的不會出現 ---------- */
  {const E={sum:0,tab:0,bad:0,leak:0,xml:0,memo:0,stat:0,unit:0},OP=Q.KIND.fixed.steps.flatMap(s=>s.f).filter(f=>Q.F[f.p][0]!=='n'&&f.p!=='fdr.type');
    for(let t=0;t<400;t++){const R=new Map(),L=Array.from({length:rnd(9)},(_,i)=>mk('s'+i,rnd(4)?'fixed':KS[rnd(4)],x=>{x.unit={br:'○○分署',grp:`第${rnd(2)}岸巡隊`,post:rnd(5)?'第'+rnd(6)+'安檢所':''};x.addr='祕密地址';x.note=['','設備備註甲','天線老舊，鑰匙在值班臺','113年更換電瓶\n主機外殼有凹痕','頂樓要申請'][rnd(5)];x.sv.note=['','','會勘備註乙。電話 0912-345-678','接地箱打不開\n頂樓要申請','1.主機旁邊要新增插座\n2.早上比較好找人'][rnd(5)];x.freqs=[{mhz:155.123,use:'祕密用途'}];x.geo={lat:23.456789,lng:120.654321};x.sv.who='祕密人員';x.sv.date=rnd(3)?'2026-1'+rnd(3)+'-0'+(1+rnd(9)):'';
          if(x.kind==='fixed'){for(const f of OP)if(rnd(2)){const o=Q.optsOf(x,f);put(x,f.p,String(o[rnd(o.length)]))}if(rnd(2))x.fdr={type:['400','1/2','',"½"][rnd(4)],len:rnd(3)?rnd(80):null}}})),of=x=>I.list(x,[...R.values()].filter(r=>r.sid===x.id));
        for(const x of L)for(let i=rnd(4);i>0;i--){const A=of(x);if(!A.length||!rnd(3)){const c=I.CAT.filter(c=>x.kind in c.k),id=rnd(4)?c[rnd(c.length)].id:'u'+rnd(99);if(!A.some(q=>q.id===id))R.set(x.id+':'+id,I.make(x,id,now,{t:'自己打的'+rnd(3),do:rnd(2)?'處理一下':''}))}else{const q=A[rnd(A.length)],[f,v]=[['lv','hi'],['ask',['fund','work','coord','yes','no'][rnd(5)]],['cost',rnd(9)*1000],['st',['do','ok'][rnd(2)]],['off',1],['d','現場\n兩行，'],['do','別的作法'],['who',['廠商','A 公司','通信班'][rnd(3)]],['due',['2026-12-01','2026-12-24','2027-01-31'][rnd(3)]]][rnd(9)];R.set(x.id+':'+q.id,I.edit(x,q,{[f]:v},now))}}
        const Z=I.sum(L,of),all=L.flatMap(of),A=I.album(Z,x=>[{id:x.id+'p',k:'feed'},{id:x.id+'q',k:'gnd'}]),nt=['all','sv','0',undefined,'full'][rnd(5)],T=I.report(Z,{date:'2026-12-24',scope:rnd(2)?'固定臺':'',album:A,nt}),txt=J(T)+I.talkText(Z)+I.talkText(Z,{brief:1,date:'2026-12-24'}),U=Z0.units(Z);
        /* 備註照選的放：沒選的，連從備註看出來的那一句都不可以印出來；選了的，少印的一定是跟清單或前面那一則重複的 */{const tk=I.talkText(Z),rp=J(T),on=p=>nt!=='0'&&(nt!=='sv'||p==='sv.note');for(const x of L)for(const [p,,t] of Z0.notes(x)){if(nt==='full'&&!rp.includes(J(t).slice(1,-1)))E.memo++;Z0.says(t).forEach((s,i)=>{const d=(Z.dup.get(x.id)||[]).find(d=>d.p===p&&d.i===i),c=d&&(d.twin||s==='主機旁邊要新增插座'&&J([x.sv.pwr,all.filter(q=>q.sid===x.id)]).includes('插座'));if(d&&!c)E.memo++;if(!d&&!tk.includes(s))E.memo++;if(on(p)?!d&&!rp.includes(s):rp.includes(s)&&!L.some(y=>Z0.notes(y).some(w=>on(w[0])&&w[2].includes(s))))E.memo++})}}
        if(U.reduce((a,u)=>a+u.all,0)!==L.length||U.reduce((a,u)=>a+u.done,0)!==Z.done.length||U.reduce((a,u)=>a+u.memo,0)!==Z.memo.length||U.reduce((a,u)=>a+u.n,0)!==Z.n||Z.done.length+Z.todo.length!==L.length)E.sum++;
        for(const g of Z0.kinds(Z.done))for(const q of g.I)for(const [i,{W,no}] of q.F.entries())if(W.some(w=>!w.L.length||!w.s)||new Set(W.map(w=>w.s)).size!==W.length||W.reduce((a,w)=>a+w.L.length,0)+no.reduce((a,b)=>a+b[1].length,0)!==(i&&!no.length?W.reduce((a,w)=>a+w.L.length,0):g.X.length)||q.all!==g.X.length)E.stat++;
        if(all.length!==Z.open.length+Z.ok.length+Z.off.length||Z.open.length!==Z.groups.reduce((a,g)=>a+g.L.length,0)||new Set(Z.groups.map(g=>g.key)).size!==Z.groups.length||I.wires(Z.open).reduce((a,e)=>a+e.L.length,0)!==Z.open.filter(q=>q.id==='feed-new'&&q.x.kind==='fixed').length||I.asks(Z).reduce((a,q)=>a+q.c,0)!==new Set(Z.open.filter(q=>q.ask&&q.ask!=="no").map(q=>[q.sid,q.key,q.ask].join("|"))).size||Z.groups.some((g,i)=>i&&g.hi&&!Z.groups[i-1].hi))E.sum++;
        /* 單位表：最後一列的合計＝上面每一列加起來 */{const b=T.find(b=>b.t==='table'&&b.head[0]==='單位'),N=s=>s.match(/\d+/g).map(Number);if(!!b!==U.length>1)E.unit++;if(b){const z=b.rows.slice(0,-1).map(r=>r.slice(1).flatMap(N)).reduce((a,r)=>a.map((v,i)=>v+r[i]));if(b.rows[b.rows.length-1][0]!=='合計'||J(z)!==J(b.rows[b.rows.length-1].slice(1).flatMap(N)))E.unit++}}
        for(const b of T)if(b.t==='table'&&(!b.rows.length||b.w.reduce((a,v)=>a+v,0)!==100||b.w.length!==b.head.length||b.al.length!==b.head.length||b.rows.some(r=>r.length!==b.head.length||r.some(v=>typeof v!=='string'||!v))))E.tab++;
        if(/undefined|NaN|null|\[object|，，|。。|、。|（）|：。/.test(txt.replace(/"cap":""/g,'')))E.bad++;if(/祕密|155\.123|23\.45|120\.65/.test(txt))E.leak++;
        if(!(t%10)){const z=D.parts({app:'a',blocks:T,imgs:new Map(),media:[],foot:'頁尾',title:'題',now:'2026-12-24T00:00:00Z'}).map(f=>f.data||'').join('');if(/undefined|NaN/.test(z))E.xml++}}
    ok(Object.values(E).every(v=>!v),'亂組合 400 次（件數、表格、奇怪的字、不可以放的頻率座標地址人員、Word、備註照選的放、統計加起來對）：'+J(E))}
  /* 同一種問題作法不一樣：大部分一樣的不寫地點，其他的標出來；清空沒寫的也要講 */
  {const w=(...L)=>I.ways(L.map((s,i)=>({do:s,at:'甲乙丙丁戊'[i]}))).map(q=>q.L.join('')+':'+q.s).join('｜');
    ok(w('換','換','換')===':換'&&w('換','換','修 ')===':換｜丙:修'&&w('換','修')==='甲:換｜乙:修'&&w('修','換','換','修')==='甲丁:修｜乙丙:換'&&w('','換','換')===':換｜甲:'&&w('','','換')==='丙:換｜甲乙:'&&w('','')===''&&w('換')===':換','作法不一樣的標出地點：'+[w('換','換','修 '),w('換','修'),w('','換','換'),w('','','換')]);
    const x=X.slice(0,3),R=[I.edit(x[1],of0(x[1])[0],{do:'先估價'},now),I.edit(x[2],of0(x[2])[0],{do:''},now)],Z=I.sum(x,y=>I.list(y,R.filter(r=>r.sid===y.id))),t=J(I.report(Z,{date:'2026-12-24'})),k=I.talkText(Z);
    ok(t.includes('乙水安檢所：先估價')&&t.includes('丙港安檢所：作法還沒決定')&&k.includes('乙水安檢所：建議先估價。')&&k.includes('丙港安檢所的作法還沒決定。'),'報告、講稿也標出來：'+k)}
  /* 沒有問題的、還沒會勘的，摘要裡要列出名稱 */
  {const L=[X[0],mk('v1','fixed',x=>{x.unit.post='庚崎安檢所';x.sv.host='值班桌下'}),mk('v2','fixed',x=>{x.unit.post='辛岬安檢所'})],K=I.report(I.sum(L,of0),{date:'2026-12-24'}).find(b=>b.t==='kv').rows.map(r=>r.join('=')).join('｜');ok(K.includes('沒有問題=庚崎安檢所')&&K.includes('還沒會勘=辛岬安檢所'),'摘要：'+K)}
  /* 報告的樣子 */
  {const T=I.report(S,{date:'2026-12-24'}),h=T.filter(b=>b.t==='h').map(b=>b.s).join();ok(h==='一、摘要,二、問題彙整,三、各地點問題明細,四、安裝位置與作法統計'&&T[0].s==='無線電會勘彙整報告'&&J(T).includes('115年12月24日')&&J(T).includes('115年12月20日')&&J(T).includes('400 饋線 5 處共 109\u00a0m')&&J(T).includes('須由合格電匠／電機技師依用戶用電設備裝置規則確認'),'沒有的段落不印：'+h);
    ok(I.report(I.sum([],of0),{date:'2026-12-24'}).length>2&&!I.any(I.sum([],of0))&&I.any(S),'一臺都沒有：不會出錯，也不讓他匯出空的報告')}
  /* ---------- 統計、備註 ---------- */
  /* 會勘清單的每一格、兩種備註寫了什麼，統計、地點、報告、完整的講稿都要看得到（使用者說過彙整「不全面」）。講稿只有樓層、樓高不唸 */
  {const miss=[];let n=0;for(const k of KS)for(const t of k==='car'?Object.keys(C.T).slice(0,2):k==='boat'?Object.keys(B.T).slice(0,2):[''])for(const s of Q.KIND[k].steps)for(const f of s.f){const x=mk('a',k,x=>{x.unit.post='甲山安檢所';if(t)x[k].type=t}),o=Q.optsOf(x,f).map(String),num=Q.F[f.p][0]==='n';put(x,f.p,num?7:o.length&&/type$/.test(f.p)?o[0]:'測試用的字');const v=String(num?7:Q.get(x,f.p)),X=[x],Y=I.sum(X,of0);n++;
      if(!J(Z0.items(X)).includes(v))miss.push('統計 '+f.p);if(!J(Z0.brief(x)).includes(v))miss.push('地點 '+f.p);if(!J(I.report(Y,{date:'2026-12-24'}).filter(b=>b.t==='table')).includes(v))miss.push('報告 '+f.p);if(!/^sv\.f(?:loors|h)$/.test(f.p)&&!I.talkText(Y).includes(v))miss.push('講稿 '+f.p)}
    for(const k of KS)for(const p of ['note','sv.note']){const x=mk('a',k,x=>{put(x,p,'第一句。第二句；第三句\n第四句，接著寫！第五句')}),Y=I.sum([x],of0),a=J(I.report(Y,{date:'2026-12-24'})),b=I.talkText(Y);n++;for(const s of ['第一句','第二句','第三句','第四句，接著寫！','第五句'])for(const [w,z] of [['報告',a],['講稿',b]])if(!z.includes(s))miss.push(w+' '+k+' '+p+' '+s);if(I.talkText(Y,{brief:1}).includes('第一句'))miss.push('只講重點不唸備註')}
    ok(!miss.length&&n>40,`會勘寫的 ${n} 種都看得到：${[...new Set(miss)].join('、')}`)}
  /* 一樣的寫法才放在一起：只差空白、全形半形、標點的算同一種，用得最多的那個寫法代表；意思一樣、字不一樣的分開 */
  {const L=['機櫃內','機櫃 內','機櫃內。','機櫃內','值班臺下','值班台下','值班臺桌下',''].map((s,i)=>mk('w'+i,'fixed',x=>{x.unit.post='第'+i+'安檢所';x.sv.host=s;x.sv.gnd='數值ok';x.fdr=i<3?{type:['½','1/2','１／２'][i],len:10.1}:i===3?{type:'1/2',len:null}:i===4?{type:'',len:5}:{type:'',len:null};if(i===6)x.na={'sv.panel':'none'}})),q=Z0.items(L);
    ok(q[0].F[0].W.map(w=>w.s+w.L.length).join()==='機櫃內4,值班臺下2,值班臺桌下1'&&q[0].F[0].no.map(e=>e[0]+e[1].length).join()==='還沒寫1'&&q[0].got===7&&q[0].all===8,'寫法照字分：'+J(q[0].F[0].W.map(w=>w.s+w.L.length)));
    ok(q[1].F[0].no.map(e=>e[0]+e[1].length).join()==='沒有資料1,還沒寫7'&&q[1].got===0,'標過原因的和還沒寫的分開算：'+J(q[1].F[0].no.map(e=>e[0]+e[1].length)));
    const w=q.find(s=>s.k==='feed').F.find(e=>e.f.p==='fdr.type');ok(w.W.map(e=>e.s+'/'+e.L.length).join('｜')==='1/2 饋線，共 30.3\u00a0m（1 處長度還沒填）/4｜還沒選線材的，共 5\u00a0m/1'&&w.no.map(e=>e[0]+e[1].length).join()==='還沒寫3','每一種線幾處、共幾公尺，沒填長度的要講：'+w.W.map(e=>e.s+'/'+e.L.length).join('｜'));
    const Y=I.sum(L,of0),t=I.report(Y,{date:'2026-12-24'}).filter(b=>b.t==='table').pop().rows;ok(t.filter(r=>r[0]==='主機＋電源供應器').map(r=>r[1]+r[2]+r[3]).join('｜')==='機櫃內4第0安檢所、第1安檢所、第2安檢所、第3安檢所｜值班臺下2第4安檢所、第5安檢所｜值班臺桌下1第6安檢所｜（還沒寫）1第7安檢所'&&t.some(r=>r[0]==='接地系統'&&r[3]==='全部'),'報告的統計表：'+J(t.slice(0,5)))}
  /* 講稿每一項的處數加起來＝一共幾處：聽的人會加 */
  {const bad=[];let n=0;for(let t=0;t<300;t++){const L=Array.from({length:2+rnd(30)},(_,i)=>mk('s'+i,'fixed',x=>{x.unit.post='第'+i+'安檢所';x.sv.host=['機櫃內','值班臺下','原本位置','甲','乙','丙','丁','戊','己','庚','辛'][rnd(t%2?11:3)];for(const [p,O] of [['pwr',['目前用延長線，新增延伸插座','原本的插座','']],['gnd',['數值ok','接地箱損壞，更換接地箱','','廳舍接地']],['ant',['頂樓','','天線老舊']]])x.sv[p]=O[rnd(O.length)]}));
      for(const q of I.talk(I.sum(L,of0)))if(/^(?:主機＋電源供應器|電源插座|接地系統|天線)：$/.test(q.b)&&q.s!=='每一處都還沒寫。'){const s=q.s.split('。')[0],add=r=>[...s.matchAll(r)].reduce((a,m)=>a+ +(m[1]||1),0),all=+(s.match(/^(\d+) 處都是/)||[])[1],c=all||add(/」有 (\d+) 處/g)+add(/是「[^」]*」()/g)+add(/其他 (\d+) 處寫在報告裡/g)+add(/有問題的 (\d+) 處/g)+add(/的有 (\d+) 處/g);n++;if(c!==L.length)bad.push(`${L.length}：${q.b}${q.s}`)}}
    ok(!bad.length&&n>600,`講稿 ${n} 段的處數加起來都對：${bad.slice(0,2).join('；')}`)}
  /* 講問題時唸過的那一句，後面的備註不再唸；名稱是英文、數字的，前後空一格才好唸 */
  {const L=[mk('a','fixed',x=>{x.unit={br:'',grp:'',post:'乙水安檢所'};x.sv.host='機櫃內';x.sv.note='天線底座鏽蝕，會漏水。早上比較好'}),mk('c','car',x=>{x.car.type='sedan';x.car.plate='KAA-0001';x.car.host='副駕駛座下面';x.sv.note='電瓶膨脹'})],t=I.talkText(I.sum(L,of0)),n=s=>t.split(s).length-1;
    ok(n('天線底座鏽蝕')===1&&n('電瓶膨脹')===1&&n('早上比較好')===1&&/在 KAA-0001。/.test(t)&&!/在KAA/.test(t),'同一句備註只唸一次、英文名稱前面空一格：'+t)}
  /* 備註寫到鑰匙、電話這些的，匯出前要提醒 */
  {const L=[['頂樓鑰匙在值班臺','密碼貼在門後'],['聯絡電話 02-2345-6789',''],['0912-345-678',''],['核定頻率 155.1 MHz',''],['','主機外殼有凹痕']].map(([a,b],i)=>mk('p'+i,'fixed',x=>{x.unit.post='第'+i+'安檢所';x.sv.note=a;x.note=b})),S=I.sum(L,of0),w=nt=>I.privs(S,nt).map(q=>q.x.id+q.w.join('')).join();
    ok(w('all')==='p0鑰匙密碼,p1電話,p2電話,p3頻率'&&w('sv')==='p0鑰匙,p1電話,p2電話,p3頻率'&&w('0')===''&&I.memos(L[0],'sv').length===1&&I.memos(L[0]).length===2,'要先看過的備註：'+w('all'))}
  /* ---------- 誰負責、預計哪一天完成（v40） ---------- */
  {const T0='2026-12-24',x=X[0],x1=X[1],Qo=(y,id)=>of0(y).find(q=>q.id===id),ed=(y,id,o,at=now)=>I.edit(y,Qo(y,id),o,at),r=ed(x,'feed-new',{who:' 通信班\n',due:'2026-12-20'}),c=o=>I.clean({...r,...o},r.sid,r.id);
    ok(r.who==='通信班'&&r.due==='2026-12-20'&&r.v===2&&c({who:'長'.repeat(200)}).who.length===I.LEN.whos&&['2026-02-30','20261224','明天',7,null,'2026-12-24T00:00:00Z'].every(d=>c({due:d}).due==='')&&c({v:1}).v===1&&c({v:'亂'}).v===1&&J(c({}))===J(r),'負責、日期洗乾淨：'+J(r));
    /* 逾期：過了那一天、還沒解決的才算 */
    ok(I.late({due:'2026-12-23',st:''},T0)&&!I.late({due:T0,st:''},T0)&&!I.late({due:'2026-12-23',st:'ok'},T0)&&!I.late({due:'',st:''},T0),'當天不算逾期、已解決的不算');
    ok(I.day('2026-12-31',T0)==='12月31日'&&I.day('2027-01-31',T0)==='116年1月31日'&&I.day('2026-12-31')==='115年12月31日'&&I.day('')==='','日期：今年的不用寫年');
    /* 選單上的日子：兩年裡每一天都試 */
    {const bad=[];for(let t=0;t<800;t++){const d=new Date(Date.UTC(2026,11,1+t)).toISOString().slice(0,10),L=I.days(d),z=L.map(q=>q[0]),pl=n=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);if(L.length<4||L.length>6||z.some((v,i)=>v<=d||Q.parse('sv.date',v).v!==v||i&&v<=z[i-1])||!z.includes(pl(7))||!z.includes(pl(14))||L.some(([v,n])=>!n.endsWith(`（${I.day(v,d)}）`)||/月底/.test(n)&&new Date(Date.parse(v)+864e5).getUTCDate()!==1))bad.push(d+J(L))}ok(!bad.length,'選單上的日子都在今天以後、不重複、月底真的是月底：'+bad.slice(0,2))}
    /* 會勘改到看不出來的：決定了誰負責、哪一天的要留著 */
    {const y=mk('k','fixed',y=>{y.sv.gnd='接地箱損壞'}),R=[['who','廠商'],['due','2027-01-31'],['lv','hi']].map(([f,v])=>I.edit(y,of0(y)[0],{[f]:v},now));y.sv.gnd='數值ok';ok(R.map(r=>I.list(y,[r]).length).join()==='1,1,0'&&I.list(y,[R[0]])[0].gone,'清單改好了：有人負責的那一件不可以自己不見')}
    /* 匯入：39 版以前的 App 存過的沒有這兩格，不可以把這裡填的蓋成空白；這一版自己清掉的才算清掉 */
    {const a=r,v1=(q,o,at)=>{const z={...q,...o,updated:at};delete z.who;delete z.due;delete z.v;return I.clean(z,q.sid,q.id)},L='2026-12-24T09:00:00.000Z',E='2026-12-20T09:00:00.000Z',b=v1(a,{st:'do'},L),m=(o,n)=>I.merge(()=>o,[n],()=>true),z=m(a,b);
      ok(b.v===1&&b.who===''&&z.length===1&&z[0].st==='do'&&z[0].who==='通信班'&&z[0].due==='2026-12-20'&&z[0].updated===L&&z[0].v===2,'舊版 App 改過進度的：進度照新的，負責、日期留著：'+J(z));
      const w=m(b,a);ok(J(w)===J(z)&&!m(z[0],b).length&&!m(z[0],a).length,'反過來匯入也一樣，再匯入一次就沒有要改的：'+J(w));
      const e=I.edit(x,Qo(x,'feed-new'),{who:'',due:''},L);ok(m(a,e)[0].who===''&&!m(e,a).length&&m(v1(a,{},E),a)[0].who==='通信班'&&!m(a,v1(a,{},E)).length&&!m(v1(a,{},L),v1(a,{},E)).length,'自己清掉的就是清掉；舊的紀錄不會蓋掉新的');
      /* 兩支手機（一支還是舊版）亂改、互相匯入，最後要一樣 */
      let bad=0;for(let t=0;t<300;t++){const P=[new Map(),new Map()],put=(i,r)=>P[i].set(r.sid+':'+r.id,r),get=i=>(s,id)=>P[i].get(s+':'+id),sync=(i,j)=>{for(const r of I.merge(get(i),[...P[j].values()],()=>true))put(i,r)};let old=rnd(3);
        for(let n=0;n<12;n++){const i=rnd(2),y=[x,x1][rnd(2)],at=`2026-12-24T${String(10+n)}:00:00.000Z`,q=I.list(y,[...P[i].values()].filter(r=>r.sid===y.id)).find(q=>q.id==='feed-new'),z=I.edit(y,q,[{who:['廠商','通信班',''][rnd(3)]},{due:['2027-01-31',''][rnd(2)]},{st:['do','ok',''][rnd(3)]}][rnd(3)],at);put(i,i===1&&old&&n<6?v1(z,{},at):z);if(!rnd(3))sync(rnd(2),0),sync(1,0)}
        for(let n=0;n<2;n++){sync(0,1);sync(1,0)}const s=i=>J([...P[i].entries()].sort((a,b)=>a[0]<b[0]?-1:1));if(s(0)!==s(1))bad++}ok(!bad,'兩支手機互相匯入以後一樣：'+bad)}
    /* 都沒填過：報告、講稿跟以前一樣，不會冒出「待確認」 */
    ok(I.plan(S,T0)===null&&!/待確認|改善追蹤|負責/.test(J(I.report(S,{date:T0}))+I.talkText(S,{date:T0})),'沒有填的人不會看到多的段落');
    /* 填了一部分 */
    const R=new Map(),of=y=>I.list(y,[...R.values()].filter(r=>r.sid===y.id)),set=(y,id,o)=>R.set(y.id+':'+id,I.edit(y,of(y).find(q=>q.id===id),o,now));
    for(const y of X)set(y,'feed-new',{who:'廠商',due:'2026-12-31'});set(X[0],'pwr-ext',{who:'A 公司',due:'2026-12-20'});set(X[1],'pwr-ext',{who:'現場單位'});set(X[0],'gnd-box',{due:'2026-12-01'});
    const Z=I.sum(X,of),P=I.plan(Z,T0),K=I.report(Z,{date:T0}),tb=K.find(b=>b.t==='table'&&b.head.includes('預計完成')),k=I.talkText(Z,{date:T0});
    ok(Z.groups.find(g=>g.id==='feed-new').who==='廠商'&&Z.groups.find(g=>g.id==='pwr-ext').who===null&&Z.groups.find(g=>g.id==='pwr-len').who===''&&P.J.length===Z.n&&P.who.map(q=>q.w+q.L.length).join()==='廠商6,A 公司1,現場單位1'&&P.none.length===4&&P.nodue.length===4&&P.late.map(j=>j.t).join()==='接地箱損壞,目前用延長線供電','幾件有人負責、幾件逾期（先到期的在前）：'+J([P.who.map(q=>q.w+q.L.length),P.none.length,P.nodue.length,P.late.map(j=>j.t)]));
    ok(J(tb.rows)===J([['1','接地箱損壞','甲山安檢所','待確認','115年12月1日\n（逾期）','待處理'],['2','目前用延長線供電','甲山安檢所','A 公司','115年12月20日\n（逾期）','待處理'],['3','饋線要重拉',X.map(x=>x.unit.post).join('、'),'廠商','115年12月31日','待處理'],['4','目前用延長線供電','乙水安檢所','現場單位','待確認','待處理'],['5','目前用延長線供電','丁溪安檢所、己嶺安檢所','待確認','待確認','待處理'],['6','電源線不夠長','戊灣安檢所','待確認','待確認','待處理']]),'改善追蹤表：先到期的在前，沒填的寫待確認：'+J(tb.rows));
    ok(K.filter(b=>b.t==='h').map(b=>b.s).join().includes('改善追蹤')&&K.some(b=>b.t==='p'&&b.s.includes('已經決定誰負責的有 8 件，逾期 2 件。')),'摘要也講：'+K.find(b=>b.t==='p').s);
    ok(k.includes('由廠商負責。預計 12月31日完成。')&&k.includes('A 公司負責 1 處、現場單位負責 1 處，2 處還沒決定誰負責。預計 12月20日完成的 1 處，3 處還沒決定哪一天。已經逾期的有 1 處。')&&k.includes('已經決定誰負責的有 8 件。廠商 6 件、A 公司 1 件、現場單位 1 件。還有 4 件沒決定誰負責、4 件沒決定哪一天完成。已經逾期的有 2 件：甲山安檢所的「接地箱損壞」、甲山安檢所的「目前用延長線供電」。')&&k.includes('預計 12月1日完成，已經逾期。'),'講稿：'+k);
    /* 已解決的：誰處理的也要寫 */
    set(X[1],'pwr-ext',{st:'ok'});{const Y=I.sum(X,of),b=I.report(Y,{date:T0}).find(b=>b.t==='table'&&b.head.join()==='地點,問題,負責,作法');ok(b&&b.rows[0][2]==='現場單位'&&I.plan(Y,T0).who.length===2,'已解決的寫是誰處理的')}
    /* 亂數：一件一件加起來要等於待處理的件數，講稿每一段的處數要等於那一種問題的處數 */
    {const bad=[],WH=['','','廠商','通信班','A 公司'],DU=['','2026-12-01','2026-12-24','2027-02-28'];let n=0;for(let t=0;t<300;t++){const L=Array.from({length:1+rnd(12)},(_,i)=>mk('s'+i,'fixed',x=>{x.unit.post='第'+i+'安檢所';x.sv.feed=rnd(2)?'重拉':'';x.sv.gnd=rnd(2)?'接地箱損壞':'';x.sv.pwr=rnd(2)?'目前延長線':''})),M=new Map(),of=y=>I.list(y,[...M.values()].filter(r=>r.sid===y.id),t%3?undefined:{'gnd-box':{to:'feed-new',t:'',u:now}});
        for(const y of L)for(const q of of0(y))if(rnd(4))M.set(y.id+q.id,I.edit(y,q,{who:WH[rnd(5)],due:DU[rnd(4)],st:['','','do','ok'][rnd(4)]},now));
        const Z=I.sum(L,of),P=I.plan(Z,T0),J0=I.jobs(Z.open,T0),sumAt=I.track(Z,T0).reduce((a,r)=>a+r.at.length,0);n++;
        if(J0.length!==Z.n||sumAt!==Z.n||P&&(P.who.reduce((a,q)=>a+q.L.length,0)+P.none.length!==Z.n||P.late.length!==J0.filter(j=>j.late).length))bad.push('件數 '+Z.n);
        const say=I.talk(Z,{date:T0,brief:1});Z.groups.forEach((g,i)=>{const s=say[i+1].s,one=/由 ?[^，。]+負責。/.test(s),W=[...s.matchAll(/負責 (\d+) 處/g),...s.matchAll(/(\d+) 處還沒決定誰負責/g)].reduce((a,m)=>a+ +m[1],0),D1=/預計 [^，。的]+完成[。，]/.test(s),D=[...s.matchAll(/完成的 (\d+) 處/g),...s.matchAll(/(\d+) 處還沒決定哪一天/g)].reduce((a,m)=>a+ +m[1],0),any=f=>g.L.some(q=>q[f]);if((one?0:W)!==(one||!any('who')?0:g.n)||(D1?0:D)!==(D1||!any('due')?0:g.n))bad.push(g.n+'：'+s)})}
      ok(!bad.length&&n===300,`負責、日期的數字 ${n} 次都對得起來：${bad.slice(0,2).join('；')}`)}}
  /* ---------- 備註和清單講的是同一件事（v39） ---------- */
  /* 一句一句拆開、拿掉幾句：號碼補齊，其他的一個字都不動；App 自己寫的那幾行照留 */
  {const W=[['1.電源要做\n2.接地箱在一樓\n3.頂樓要申請',[0],'1.接地箱在一樓\n2.頂樓要申請'],['１．甲一\n２．乙二\n３．丙三',[1],'１．甲一\n２．丙三'],['①甲一；②乙二；③丙三',[0],'①乙二；②丙三'],['一、甲一\n二、乙二\n三、丙三',[1],'一、甲一\n二、丙三'],['一、甲一\n二、乙二',[0],'乙二'],
      ['(1)甲一。乙二\n(2)丙三',[0],'(1)乙二\n(2)丙三'],['(1)甲一。乙二\n(2)丙三',[0,1],'丙三'],['甲一。乙二；丙三',[1],'甲一。丙三'],['甲一；乙二',[1],'甲一'],['- 甲一\n- 乙二',[0],'- 乙二'],['3.甲一\n5.乙二\n6.丙三',[0],'5.乙二\n6.丙三'],['甲一\n  \n乙二',[0],'乙二'],['數值 7.5 歐姆。甲一',[1],'數值 7.5 歐姆。'],['7.5 歐姆\n甲一',[1],'7.5 歐姆'],['1.甲一。7.5 歐姆\n2.乙二',[0],'1. 7.5 歐姆\n2.乙二'],
      ['〔原本寫的〕編號：X-1\n甲一。乙二',[0],'〔原本寫的〕編號：X-1\n乙二'],['〔已和 X-2 合併，那一臺已刪除〕甲一。乙二',[0],'〔已和 X-2 合併，那一臺已刪除〕乙二'],['〔已和 X-2 合併，那一臺已刪除〕甲一',[0],'〔已和 X-2 合併，那一臺已刪除〕'],['甲一',[0],''],['',[],''],['甲一。乙二',[],'甲一。乙二']],bad=W.filter(([s,D,w])=>Z0.drop(s,(t,i)=>D.includes(i))!==w).map(([s,D])=>J(s)+'→'+J(Z0.drop(s,(t,i)=>D.includes(i))));
    ok(!bad.length,`拿掉幾句的 ${W.length} 種寫法：${bad.join('；')}`);
    const P=['甲一','要申請','7.5 歐姆','線長 30 米，走管道','a b'],N=['','1.','２．','(3)','①','一、','- ',' '],E=['。','；','！','\n','\n\n','。\n','  \n'],A=['〔原本寫的〕編號：X-1\n','〔已和 X-2 合併〕','〔合併時換掉的：主機「甲」〕\n'];let e={same:0,idx:0,keep:0,app:0};
    for(let t=0;t<3000;t++){const s=Array.from({length:rnd(7)},()=>(rnd(8)?'':'\n'+A[rnd(A.length)])+N[rnd(N.length)]+P[rnd(P.length)]+rnd(99)+E[rnd(E.length)]).join(''),S=Z0.says(s),D=new Set(S.map((_,i)=>i).filter(()=>!rnd(3))),o=Z0.drop(s,(t,i)=>D.has(i)),app=s=>(s.match(/〔[^〕]*〕(?:編號：X-1)?/g)||[]).join();
      if(Z0.drop(s,()=>false)!==s)e.same++;/* 句子的順序，從原文數和從使用者寫的那一段數要一樣，不然會拿錯句 */if(J(Z0.says(Z0.mine(s)))!==J(S))e.idx++;if(J(Z0.says(o))!==J(S.filter((_,i)=>!D.has(i))))e.keep++;if(app(o)!==app(s))e.app++}
    ok(Object.values(e).every(v=>!v),'亂寫 3000 則：沒拿掉就原封不動、第幾句不會數錯、只少掉要拿掉的、App 寫的那幾行都在：'+J(e))}
  /* ---------- 機櫃層板、備註照講到什麼分（v47） ----------
   * 例句都是編的。使用者的寫法很自由，改規則以前先在這裡加一句。要新增的才算：原本就有、放在層板上、不用加的都不算 */
  {const H=Z0.shelf,bad=[],YES='需新增層板|要加裝層板機櫃|要加層板|要加一片層板|機櫃要加層板|機櫃內沒有層板|層板不夠|新增機櫃層板|機櫃層板新增1片|層板要換|加裝層板|缺層板|需層板|需要層板|要兩片層板|層板需新增|增加層板|新增層板一片|建議加裝機櫃層板|需另購層板|層板要加裝|機櫃無層板|主機要放層板需新增|須加裝層板|再加一片層板|機櫃需加層板放主機|層板鏽蝕要更換|層板變形|更換機櫃層板|請廠商做層板|加層板2片|層板*2要新增|另外加層板|增設層板|層板太少|要做層板|需有層板|層板需自備|現有層板太小|層板不夠大|層板*2|層板x3|層板兩片|機櫃層板2片|2片層板'.split('|'),
      NO='放在層板上|主機裝原有層板上|主機放在機櫃層板上|主機放機櫃內層板上|沿用層板|層板沿用|原本就有層板|原本機櫃就有層板|不用新增層板|不需要層板|不用層板|免層板|層板已裝好|已有層板|層板上加裝風扇|裝在層板上|固定在層板上|層板夠用|機櫃內有層板|主機裝在層板下方|層板上的主機要換|用層板固定|層板|第2層層板|機櫃內層板'.split('|'),
      PCS='層板深60公分，要2片=2|新增層板，共三片=3|新增層板2片=2|新增層板兩片=2|加一片層板=1|層板*2=2|層板x3=3|要2片機櫃層板=2|新增2U層板=0|第2層加層板=0|新增層板=0|層板2U一片=0|加三塊層板=3|新增層板1片=1|層板新增2片=2|2個層板=2|需層板10片=10|原本有1片層板，需新增層板=0|原本有1片層板，要再加2片=2|主機1臺放層板上=0'.split('|'),
      /* 一則備註（第一句寫到層板的那一句先看）／主機放在哪裡＝哪一座 */WH=['改用隔壁機櫃，需新增層板=隔壁機櫃','使用監視機櫃，要加裝層板機櫃=監視機櫃','主機放雷達機櫃內，要加層板=雷達機櫃','值班臺桌下左側機櫃新增層板一片=值班臺桌下左側機櫃','1.使用監視機櫃\n2.需新增層板=監視機櫃','需新增層板/值班臺桌下左側機櫃=值班臺桌下左側機櫃','新增機櫃層板/機櫃內=','新增機櫃層板/=','值班臺桌下新增層板=值班臺桌下','因空間不足需新增層板=','層板裝在值班臺桌下，要新增=值班臺桌下','與監視器共用機櫃，需新增層板=監視器共用機櫃','主機放監視器機櫃，原本放雷達機櫃，需新增層板=監視器機櫃','使用監視器機櫃\n需新增層板/值班桌下左側機櫃=監視器機櫃','需在通訊室的機櫃內新增層板=通訊室的機櫃','UPS 機櫃要加層板=UPS機櫃','二樓機房網路機櫃需加層板2片=二樓機房網路機櫃','無線電機櫃要加層板=無線電機櫃','接線機櫃沒有層板=接線機櫃','設備機櫃內要加層板=設備機櫃','備用機櫃要加層板=備用機櫃','入口機櫃要加層板=入口機櫃','靠牆機櫃要加層板=靠牆機櫃','監視機櫃和雷達機櫃都要加層板=監視機櫃、雷達機櫃','主機用監視機櫃，要加層板=監視機櫃','需新增監視機櫃層板=監視機櫃','監視系統機櫃（右邊那座）要加層板=監視系統機櫃','放大器機櫃要加層板=放大器機櫃','由配電櫃拉電源，需新增層板/監視機櫃=監視機櫃','貨櫃屋內新增層板=貨櫃屋內','主機旁新增層板=主機旁','牆上加層板=牆上','值班臺後方加裝層板放主機=值班臺後方','要加層板，放在監視機櫃=監視機櫃','將主機移至隔壁機櫃，並新增層板=隔壁機櫃','使用該所監視機櫃，要加層板=監視機櫃','主機改放二樓機櫃，需加層板=二樓機櫃','先用舊機櫃，要加層板/=','需新增層板，機櫃在通訊室=','機櫃第2層加層板/=','既有機櫃需加層板=既有機櫃','需新增層板/值班臺旁矮櫃上=值班臺旁矮櫃','使用原本監視機櫃，需新增層板=監視機櫃','目前放監視機櫃，需新增層板=監視機櫃','監視機櫃沒有空間，需新增層板=監視機櫃','主機放監視機櫃。饋線走網路機櫃後方。需新增層板=監視機櫃','主機放置於二樓通訊機房機櫃內，因無層板，需加裝=二樓通訊機房機櫃','原機櫃已滿，需另設機櫃及層板/=新增的機櫃','需新增機櫃層板/=','需新增層板於監視機櫃=監視機櫃','需新增層板（監視機櫃）=監視機櫃','需新增層板/通信員座位底下的櫃內=通信員座位底下的櫃','主機移到監視機櫃內，原本放值班臺桌下，需新增層板=監視機櫃','兩座機櫃都要加層板/=','監視機櫃、雷達機櫃各加一片層板=監視機櫃、雷達機櫃','新機櫃要加層板/=','監視機櫃沒有空間，改放雷達機櫃，要加層板=雷達機櫃','請廠商在監視機櫃加一片層板=監視機櫃','主機放 監視器 機櫃，需 新增 層板=監視器機櫃','監視機櫃：要加層板=監視機櫃','機房機櫃要加層板=機房機櫃',
        /* 在講別的東西經過、接到哪一座，不是層板要裝的那一座 */'需新增層板。饋線走網路機櫃後面進來=','需新增層板。接地接到監視機櫃=','需新增層板。網路機櫃鑰匙在值班臺=','需新增層板。天線的線從雷達機櫃穿過去=','需新增層板。插座在監視機櫃後面，主機放雷達機櫃=雷達機櫃'],
      spot=(t,h='')=>{const L=t.split(/[\n。]+/),k=Math.max(0,L.findIndex(s=>/層板/.test(s)));return H.where([L[k],L.filter((_,i)=>i!==k).join('\n'),h]).join('、')},cutEq=q=>{const i=q.lastIndexOf('=');return [q.slice(0,i),q.slice(i+1)]};
    for(const c of YES)if(!H.need(Z0.norm(c)))bad.push('該算沒算：'+c);for(const c of NO)if(H.need(Z0.norm(c)))bad.push('不該算：'+c);
    for(const [s,n] of PCS.map(cutEq))if(H.pcs(s)!==+n)bad.push(`${s}（得到 ${H.pcs(s)} 片）`);for(const [s,w] of WH.map(cutEq)){const [t,h]=s.split('/'),g=spot(t,h);if(g!==w)bad.push(`${s}（得到「${g}」）`)}
    ok(!bad.length,`層板的 ${YES.length+NO.length+PCS.length+WH.length} 句：要不要新增、幾片、哪一座：${bad.join('；')}`);
    /* 備註：講到別的東西才切開，看不出來的跟著前面那一段 */
    const CUT=['電源要另外做延伸插座=電源插座：電源要另外做延伸插座','使用監視器機櫃，要加裝層板機櫃=機櫃層板：使用監視器機櫃，要加裝層板機櫃','層板要加，主機才放得下=機櫃層板：層板要加，主機才放得下','接地箱損壞，天線已更換=接地：接地箱損壞｜天線和頂樓：天線已更換','主機放值班臺桌下，電源用延伸插座，饋線重拉，天線在頂樓東側，接地沿用=主機和機櫃：主機放值班臺桌下｜電源插座：電源用延伸插座｜饋線和線槽：饋線重拉｜天線和頂樓：天線在頂樓東側｜接地：接地沿用','早上比較好找人，停車要先登記=進出和聯絡：早上比較好找人，停車要先登記','主機要放值班臺，但是放不下=主機和機櫃：主機要放值班臺，但是放不下','鑰匙在值班臺=進出和聯絡：鑰匙在值班臺','冷氣主機壞了=冷氣和通風：冷氣主機壞了','單位希望年底前完成=其他：單位希望年底前完成','先看過，主機放這裡，插座在旁邊=主機和機櫃：先看過，主機放這裡｜電源插座：插座在旁邊'],wrong=CUT.map(cutEq).map(([s,w])=>[s,w,Z0.cutTopic(s).map(q=>q.join('：')).join('｜')]).filter(q=>q[1]!==q[2]);
    ok(!wrong.length,'備註講到什麼：'+wrong.map(q=>q[0]+'→'+q[2]).join('；'));
    /* 亂寫的：每一個字剛好在一個地方、名稱一定是他寫過的字；很長的一段不可以卡住 */
    const r=RND(471),AB=[...'層板機櫃主要加需新增插座電源接地饋線天線頂樓鑰匙使用放在監視雷達的值班臺桌下內片沒有不用已一二兩 ，、。；：（）\n12.,()櫃櫃層板層版'],bare=s=>s.replace(/[。！？!?；;，,、.\s]/g,''),e={};const no=(c,k)=>{if(!c)e[k]=(e[k]||0)+1};
    for(let i=0;i<4000;i++){const s=Array.from({length:1+r(40)},()=>AB[r(AB.length)]).join('');for(const q of Z0.says(s))no(bare(Z0.cutTopic(q).map(z=>z[1]).join(''))===bare(q),'少字');const w=H.where([s,s,s]),p=H.pcs(s);no(w.every(n=>n&&[...n].length<=20&&(Z0.norm(s).replace(/層[板版]/g,'').includes(Z0.norm(n))||n==='新增的機櫃'))&&new Set(w).size===w.length,'名稱');no(Number.isInteger(p)&&p>=0&&p<100,'片數')}
    const t0=Date.now();for(const s of ['需'.repeat(3000)+'層板','主機放'.repeat(1000)+'櫃','層板'.repeat(1500),'櫃'.repeat(3000),'在'.repeat(3000)+'櫃','新增'.repeat(1500),'放在'.repeat(1500)+'機櫃要加層板']){H.need(Z0.norm(s));H.where([s]);H.pcs(s);Z0.cutTopic(s)}no(Date.now()-t0<1500,'太慢 '+(Date.now()-t0));
    ok(!Object.keys(e).length,'亂寫 4000 則、很長的 7 則：'+J(e))}
  /* 層板的統計：同一座的不同寫法放一起、沒寫的自己一列、清單和備註寫同一件事只算一次 */
  {const X=[['甲山',{host:'值班桌下左側機櫃'},'1.電源要另外做延伸插座\n2.使用監視器機櫃，要加裝層板機櫃'],['乙水',{host:'值班桌下方'},'使用監視機櫃，需新增層板2片'],['丙港',{host:'值班臺桌下左側的機櫃'},'需新增層板'],['丁溪',{host:'機櫃內，新增層板'},'主機改用雷達機櫃'],['戊灣',{host:'機櫃內，新增層板'},''],['己嶺',{host:'雷達機櫃內，新增層板1片'},'需新增層板1片'],['庚坪',{host:'機櫃內'},'原本機櫃就有層板，不用新增'],['辛崙',{host:'機櫃內'},'早上比較好找人'],['壬埔',{host:'值班桌下左側機櫃',panel:'面板要加層板'},''],['癸山',{host:'機櫃內'},'監視機櫃、雷達機櫃各加一片層板']]
      .map(([n,sv,note],i)=>mk('k'+i,'fixed',x=>{x.unit.post=n+'安檢所';Object.assign(x.sv,sv,{note})})),M=new Map(),of=x=>I.list(x,[...M.values()].filter(r=>r.sid===x.id)),sum=()=>I.sum(X,of),K=()=>I.shelf(sum()),see=k=>k.rows.map(r=>`${r.t}:${r.L.map(p=>p.at[0]+(p.pcs||'')).join('')}`).join('｜'),set=(i,f)=>{const q=of(X[i]).find(q=>q.id==='host-shelf');M.set(X[i].id+q.id,I.edit(X[i],q,f,now))};
    let k=K();ok(see(k)==='監視器機櫃:甲乙2｜值班臺桌下左側的機櫃:丙壬｜雷達機櫃:丁己1｜監視機櫃、雷達機櫃:癸2｜沒寫是哪一座機櫃:戊'&&k.n===8&&k.pcs===5&&k.no===5&&sum().groups.find(g=>g.key==='host-shelf').n===8,'一座一列：'+see(k)+J([k.n,k.pcs,k.no]));
    ok(k.rest.map(p=>p.at+p.s).join()==='庚坪安檢所原本機櫃就有層板，不用新增'&&!k.ok.length&&!k.draw.length&&k.rows[0].L[0].host==='值班桌下左側機櫃'&&k.rows[1].L.every(p=>!p.host)&&of(X[8]).find(q=>q.id==='host-shelf').k==='panel'&&I.spotOf(k.rows[0].L[0])==='甲山安檢所（主機：值班桌下左側機櫃）','主機放在哪裡、寫到層板沒算的、寫在哪一格：'+J(k.rest.map(p=>p.s)));
    /* 使用者在「現場狀況」補寫哪一座就照他的；已解決的另外列；不列入的還看得到 */
    set(4,{d:'放網路機櫃，要加 3 片層板'});set(0,{st:'ok'});set(2,{off:1});k=K();ok(see(k)==='雷達機櫃:丁己1｜監視機櫃:乙2｜網路機櫃:戊3｜值班桌下左側機櫃:壬｜監視機櫃、雷達機櫃:癸2'&&k.n===6&&k.ok.map(p=>p.at).join()==='甲山安檢所'&&k.rest.map(p=>p.at).join()==='丙港安檢所,庚坪安檢所','改過、已解決、不列入：'+see(k)+J(k.rest.map(p=>p.at)));
    /* 自己記的：名稱講的是要加層板就算同一種；別的問題寫到要加層板的，統計也算 */
    const y=mk('y','fixed',x=>{x.unit.post='子湖安檢所';x.sv.host='機櫃內'}),own=(t,d='')=>{const S=I.sum([y],x=>I.list(x,[{...I.make(y,'u1',now,{t}),d}]));return [S.groups[0].key==='host-shelf',(I.shelf(S)||{n:0}).n,(I.shelf(S)||{rows:[]}).rows.map(r=>r.t).join()].join()};
    ok(['新增機櫃層板','機櫃層板','層板','需新增層板','隔壁機櫃要加層板'].map(t=>own(t)).join('｜')==='true,1,沒寫是哪一座機櫃｜true,1,沒寫是哪一座機櫃｜true,1,沒寫是哪一座機櫃｜true,1,沒寫是哪一座機櫃｜true,1,隔壁機櫃'&&own('主機位置要改','改放雷達機櫃，需新增層板')==='false,1,雷達機櫃'&&own('層板上的主機很吵')==='false,0,'&&own('值班臺太小')==='false,0,','自己記的問題：'+['新增機櫃層板','隔壁機櫃要加層板','層板上的主機很吵'].map(t=>own(t)));
    ok(I.shelf(I.sum([],of0))===null&&I.shelf(I.sum([y],of0))===null&&I.shelf(I.sum([mk('z','site',x=>{x.site.rk=[{id:'r1',n:'天線系統機櫃',u:45,L:[{id:'q1',k:'shelf',at:1,u:1,n:''}]}]})],of0))?.draw[0].n===1,'沒有人寫到層板就不列；站臺機櫃圖上排的另外算');
    /* 沒有地方放所以要加層板，是同一件事；一段備註講的是哪一個問題，清單也寫了的一樣算 */
    const a=s=>I.auto(mk('a','fixed',x=>{x.sv.note=s})).map(q=>q.id).join(),z=mk('z','fixed',x=>{x.sv.pwr='新增延伸插座';x.sv.note='電源要另外做延伸插座'}),zs=I.sum([z],of0).open;ok(a('主機沒有地方放，要加層板')==='host-shelf'&&a('主機沒有地方放。接地箱旁要加層板')==='host-shelf'&&a('主機沒有地方放')==='host-room'&&J(I.auto(mk('a','fixed',x=>{x.sv.host='主機放在原有層板上';x.sv.panel='面板下方要加層板'})).map(q=>[q.id,q.p,q.k]))==='[["host-shelf","sv.panel","panel"]]'&&I.about(z,'sv.note','電源要另外做延伸插座',zs).map(q=>q.id+q.p).join()==='pwr-outsv.pwr'&&!I.about(z,'sv.note','早上比較好找人',zs).length&&I.about(z,'sv.note','目前都用延長線',zs).map(q=>q.id+q.p).join()==='pwr-outsv.pwr','同一件事只算一件：'+a('主機沒有地方放，要加層板'))}
  /* 亂數：每一臺寫到層板的剛好在一個地方，統計、報告、講稿的處數和片數都一樣；備註每一句都算得到 */
  {const r=RND(472),pick=L=>L[r(L.length)],HO=['機櫃內','值班臺桌下','雷達機櫃內','監視器機櫃','原本位置','機櫃內，新增層板',''],NO=['需新增層板','使用監視機櫃，需新增層板2片','改用隔壁機櫃，要加一片層板','放在層板上','早上比較好找人','電源要另外做延伸插座','接地箱打不開，要換','停車要先登記','饋線走網路機櫃後方','單位希望年底前完成'],bad=[];let rows=0;
    for(let t=0;t<250;t++){const R=new Map(),of=x=>I.list(x,[...R.values()].filter(q=>q.sid===x.id)),X=Array.from({length:1+r(14)},(_,i)=>mk('s'+i,pick(['fixed','fixed','fixed','car','boat','site']),x=>{x.unit.post='第'+'甲乙丙丁戊己庚辛壬癸子丑寅卯'[i]+'安檢所';if(x.kind==='fixed')x.sv.host=pick(HO);else if(x.kind!=='site')x[x.kind].host=pick(HO);if(x.kind==='site'&&r(2))x.site.rk=[{id:'r1',n:'天線系統機櫃',u:45,L:[{id:'q'+i,k:'shelf',at:1+r(9),u:1,n:''}]}];if(r(3))x.sv.note=Array.from({length:1+r(3)},()=>pick(NO)).join(pick(['。','\n','，']));if(!r(3))x.note=pick(NO)}));
      for(const x of X)for(const q of of(x))if(!r(4))R.set(x.id+q.id,I.edit(x,q,pick([{st:'ok'},{off:1},{d:'放網路機櫃，要加層板'},{st:'do'}]),now));
      const S=I.sum(X,of),K=I.shelf(S),g=S.groups.find(g=>g.key==='host-shelf'),no=(c,w)=>{if(!c)bad.push(w)},txt=x=>[x.sv.note,x.note,...Q.stepsOf(x).flatMap(s=>s.f.map(f=>f.p.split('.').reduce((a,k)=>a&&a[k],x)))].join('');
      const where=new Map();if(K)for(const [n,L] of [['rows',K.rows.flatMap(q=>q.L)],['ok',K.ok],['rest',K.rest]])for(const p of L){no(!where.has(p.x.id),'在兩個地方');where.set(p.x.id,n)}for(const x of X)no(/層板/.test(txt(x))===where.has(x.id)||where.get(x.id)==='ok'||where.get(x.id)==='rows','寫到層板卻沒有列：'+txt(x));
      no((g?g.n:0)<=(K?K.n:0),'幾處跟問題不一樣');if(K){rows+=K.rows.length;no(K.n===K.rows.reduce((a,q)=>a+q.L.length,0)&&K.pcs===K.rows.reduce((a,q)=>a+q.pcs,0)&&K.no===K.rows.flatMap(q=>q.L).filter(p=>!p.pcs).length&&new Set(K.rows.map(q=>q.k)).size===K.rows.length&&K.rows.every((q,i)=>q.k||i===K.rows.length-1),'加起來不對');
        const B=I.report(S,{date:'2027-01-02'}),i=B.findIndex(b=>b.t==='h'&&/機櫃層板統計$/.test(b.s)),T=B[i+1],c=I.talk(S,{date:'2027-01-02'}).find(p=>p.k==='shelf');no((i>=0)===!!(K.n||K.draw.length),'報告有沒有這一章');
        if(K.n){const L=T.rows.filter(q=>q[0]!=='合計');no(T.t==='table'&&T.w.reduce((a,b)=>a+b,0)===100&&T.head.length===T.w.length&&T.al.length===T.w.length&&L.reduce((a,q)=>a+ +q[1],0)===K.n&&L.length===K.rows.length&&K.rows.every((q,j)=>L[j][0]===q.t&&q.L.every(p=>L[j][L[j].length-1].includes(p.at))),'報告的表');const z=T.rows.filter(q=>q[0]==='合計');no(z.length===(K.rows.length>1?1:0)&&z.every(q=>+q[1]===K.n&&(!K.pcs||+q[2]===K.pcs)),'報告的合計');
          no(c&&c.b.includes(`要新增 ${K.n} 處`)&&(K.n===1||[...c.s.matchAll(/ (\d+) 處：/g)].reduce((a,m)=>a+ +m[1],0)===K.n)&&!!K.pcs===/片/.test(c.b),'講稿：'+(c&&c.b+c.s))}else no(!c,'沒有要新增的，講稿不講')}
      /* 備註：每一處每一句都在某一項裡；報告表裡的處數是不同的地點 */const A=I.topics(S),has=new Set(A.flatMap(q=>q.W.flatMap(w=>w.L.map(p=>p.x.id))));no(X.every(x=>has.has(x.id)===!!Z0.notes(x).length)&&A.every(q=>q.n===new Set(q.W.flatMap(w=>w.L.map(p=>p.x.id))).size&&q.n>0)&&/* 兩種備註寫同一句，還是一處 */A.every(q=>q.W.every(w=>new Set(w.L.map(p=>p.x.id)).size===w.L.length)),'備註沒算到');
      for(const nt of ['all','full','sv','0']){const B=I.report(S,{date:'2027-01-02',nt}),n=X.filter(x=>Z0.notes(x).some(q=>nt!=='0'&&(nt!=='sv'||q[0]==='sv.note'))).length,i=B.findIndex(b=>b.t==='h'&&/備註統計$/.test(b.s)),c=I.talk(S,{date:'2027-01-02',nt}).find(p=>p.k==='memo'),W=I.topics(S,nt);no((i>=0)===n>1,`備註統計要不要有（${nt}、${n} 處）`);no(n<2?!c||!/一共/.test(c.s):c&&c.b==='再來是各地點的備註。'&&c.s.startsWith(`一共 ${n} 處有寫，講到`)&&W.slice(0,6).every(t=>c.s.includes(` ${t.n} 處`))&&/其他的寫在報告裡/.test(c.s)===W.length>6,`講稿的備註幾處（${nt}、${n} 處）：${c&&c.s}`);if(i<0)continue;const T=B[i+1].rows,m=new Map();let h='';for(const q of T){h=q[0];const k=h.split('\n')[0],e=m.get(k)||m.set(k,{n:0,L:new Set()}).get(k);if(/處/.test(h))e.n=+h.match(/（(\d+) 處）/)[1];for(const a of q[3].split('、'))e.L.add(a);no(new Set(q[3].split('、')).size===+q[2]&&q[3].split('、').length===+q[2],'地點和處數不一樣')}no([...m.values()].every(e=>e.n===e.L.size),'一項有幾處不一樣')}}
    ok(!bad.length&&rows>300,`亂數 250 份、${rows} 列：${[...new Set(bad)].slice(0,4).join('；')}`)}
  /* 清單 → 備註 → 哪幾句算重複。整句都找得到才算；數字不一樣、多寫了別的、一邊說「不」、已經做了，都不算 */
  {const T=[['sv.pwr=新增延伸插座','1.電源額外做延伸插座\n2.改用隔壁機櫃，需新增層板','電源額外做延伸插座'],['sv.pwr=主機旁新增插座','主機旁邊要新增插座','主機旁邊要新增插座'],['sv.pwr=原本的插座','新增插座',''],['sv.pwr=原本的插座','使用原本的插座','使用原本的插座'],['sv.pwr=原本的插座','插座在門後面',''],['sv.pwr=沿用原本的延伸插座，另外再拉一條電源','新增延伸插座',''],['sv.pwr=新增延伸插座','新增延伸插座兩個',''],['sv.pwr=新增延伸插座','新增延伸插座，從二樓配電箱拉',''],['sv.pwr=新增延伸插座','不用新增延伸插座',''],['sv.pwr=新增延伸插座','已新增延伸插座',''],['sv.pwr=新增延伸插座','先新增延伸插座再裝機',''],['sv.pwr=目前用延長線，新增延伸插座','目前用延長線','目前用延長線'],
      ['sv.gnd=接地箱損壞，更換接地箱(7.5)','接地箱壞掉要換','接地箱壞掉要換'],['sv.gnd=接地箱損壞，更換接地箱(7.5)','接地箱損壞，鑰匙在值班臺',''],['sv.gnd=接地箱損壞，更換接地箱(7.5)','更換銅排',''],['sv.gnd=接地箱損壞，更換接地箱(7.5)','接地 7 歐姆',''],['sv.gnd=數值ok','接地正常','接地正常'],['sv.gnd=數值ok','接地沒問題','接地沒問題'],['sv.gnd=數值ok','接地有問題',''],
      ['sv.feed=重拉;fdr.type=400;fdr.len=20','饋線重拉400約20米','饋線重拉400約20米'],['sv.feed=重拉;fdr.type=½;fdr.len=45','饋線重新拉，用 1/2，長度45公尺','饋線重新拉，用 1/2，長度45公尺'],['sv.feed=重拉;fdr.type=400;fdr.len=20','饋線重拉 400 約 25 米',''],['sv.feed=重拉;fdr.type=400;fdr.len=20','饋線重拉 40',''],['sv.feed=重拉;fdr.type=400;fdr.len=20','饋線重拉，走原本的管道間',''],
      ['sv.host=值班臺桌下','主機放在值班台桌下','主機放在值班台桌下'],['sv.host=值班臺桌下','主機放在值班臺桌下右側',''],['sv.host=值班臺桌下','面板放值班臺桌下',''],['sv.host=不可以放機櫃內','主機放機櫃內',''],['sv.host=放機櫃內','主機不可以放機櫃內',''],['sv.host=機櫃內層板','新增層板',''],['sv.host=機櫃內','主機',''],['sv.host=機櫃內;sv.bat=機櫃內下層','主機、電瓶都放機櫃內','主機、電瓶都放機櫃內'],['sv.ant=頂樓女兒牆 西側','天線在頂樓西側','天線在頂樓西側'],['sv.ant=頂樓女兒牆 西側','天線在頂樓東側',''],['sv.ant=頂樓女兒牆 西側','上頂樓要申請',''],['sv.bat=主機旁地面','電瓶膨脹',''],
      ['','早上比較好找人；早上比較好找人','早上比較好找人'],['sv.host=機櫃內','施工前一天打電話','']],bad=[],fill=(x,c)=>{for(const q of c.split(';').filter(Boolean)){const i=q.indexOf('='),p=q.slice(0,i);put(x,p,p==='fdr.len'?+q.slice(i+1):q.slice(i+1))}};
    for(const [c,n,w] of T)for(const p of ['sv.note','note']){const x=mk('a','fixed',x=>{fill(x,c);put(x,p,n)}),D=I.dups(x,of0(x)),g=D.map(d=>d.s).join('|');if(g!==w||D.some(d=>d.p!==p))bad.push(`${c}＋「${n}」→${g||'沒有'}`)}
    ok(!bad.length,`備註和清單比對的 ${T.length} 種寫法：${bad.join('；')}`);
    /* 看得出問題的那一句不可以拿掉（拿掉問題就不見了）；兩種備註寫一樣的算重複；自己記的問題也比；不列入的不比 */
    const a=mk('a','fixed',x=>{x.sv.note='天線鏽蝕嚴重。早上比較好找人';x.note='早上比較好找人'}),R=[I.make(a,'u1',now,{t:'值班臺太小',do:'換大一點的'})],b={...a,sv:{...a.sv,note:'值班臺太小，要換大一點的'}},d=(x,L)=>I.dups(x,I.list(x,L)).map(q=>q.p+q.i+(q.twin?'twin':'')).join();
    ok(d(a,[])==='note0twin'&&d({...b,sv:{...b.sv,host:'機櫃內'}},R)==='sv.note0'&&/* 只寫了這一句的，拿掉就變成還沒會勘，所以不拿 */d(b,R)===''&&d(b,[])===''&&d({...b,sv:{...b.sv,host:'機櫃內'}},[I.edit(b,I.list(b,R).find(q=>q.id==='u1'),{off:1},now)])==='','問題自己那一句、兩種備註、自己記的問題：'+[d(a,[]),d(b,R),d(b,[])]);
    /* 有一句不可以拿的時候，別句重複的照樣認得出來 */{const c=mk('c','fixed',x=>{x.sv.host='機櫃內';x.sv.note='天線鏽蝕嚴重。主機在機櫃內'}),r=[I.make(c,'u2',now,{t:'天線鏽蝕嚴重'})];ok(d(c,r)==='sv.note1'&&d(c,[])==='sv.note1','看得出問題的那一句留著，別句照樣認得出來：'+[d(c,r),d(c,[])])}
    /* 拿掉：只動備註，問題和清單都不變；再找一次就沒有了 */
    const y=mk('y','fixed',x=>{x.sv.pwr='新增延伸插座';x.sv.note='1.電源額外做延伸插座\n2.改用隔壁機櫃，需新增層板\n3.接地箱打不開';x.note='〔原本寫的〕編號：X-1\n主機外殼有凹痕'}),D=I.dups(y,of0(y)),z=I.undup(y,D,now),k=x=>of0(x).map(q=>q.id+q.p+q.d).join('｜');
    ok(z.sv.note==='1.改用隔壁機櫃，需新增層板\n2.接地箱打不開'&&z.note===y.note&&y.sv.note.startsWith('1.電源')&&J({...z.sv,note:''})===J({...y.sv,note:''})&&k(z)===k(y)&&k(y).includes('gnd-box')&&!I.dups(z,of0(z)).length&&z.updated===now,'從備註拿掉：'+J(z.sv.note));
    /* 報告、講稿只講一次；選「整段照抄」就一字不漏。沒有講過的還是要在 */
    {const L=['甲山','乙水','丙港'].map((n,i)=>mk('s'+i,'fixed',x=>{x.unit.post=n+'安檢所';x.sv.host='機櫃內';x.sv.pwr='新增延伸插座';x.sv.note=i<2?'1.電源額外做延伸插座\n2.早上比較好找人\n3.停車要先登記'+n:'早上比較好找人'})),S=I.sum(L,of0),T=nt=>J(I.report(S,{date:'2026-12-24',nt})),t=I.talkText(S),c=(s,w)=>s.split(w).length-1;
      ok(S.dup.size===2&&c(T('all'),'額外做延伸插座')===0&&c(T('sv'),'額外做延伸插座')===0&&T('all').includes('1.早上比較好找人\\n2.停車要先登記甲山')&&T('all').includes('不再重複')&&c(T('full'),'1.電源額外做延伸插座\\n2.早上比較好找人')===2&&!T('full').includes('不再重複')&&!T('0').includes('早上比較好找人'),'報告：重複的不再印，整段照抄就全部都在');
      ok(!t.includes('額外做')&&c(t,'早上比較好找人')===1&&t.includes('好幾處寫的一樣：「早上比較好找人」有 3 處，甲山安檢所、乙水安檢所、丙港安檢所。')&&t.includes('停車要先登記甲山')&&t.includes('停車要先登記乙水')&&c(t,'新增延伸插座')===1,'講稿：'+t.split('再來是各地點的備註')[1])}
    /* 地點的名稱不要唸兩次：現場狀況已經一處一處講了，前面就不說「包括…」；很多處寫一樣的只講幾處 */
    {const L=Array.from({length:7},(_,i)=>mk('t'+i,'fixed',x=>{x.unit.post='第'+(i+1)+'安檢所';x.sv.pwr=i<5?'新增延伸插座':i===5?'新增電源插座':'電源額外拉'})),t=n=>I.talkText(I.sum(L.slice(0,n),of0)).split('\n\n')[1];L.push(mk('t7','fixed',x=>{x.unit.post='第8安檢所';x.sv.host='機櫃內'}));ok(t(8).includes('有 7 處。包括第1安檢所、第2安檢所')&&t(8).includes('新增延伸插座（5 處）；新增電源插座（第6安檢所）；電源額外拉（第7安檢所）')&&[1,2,3,4,5].every(i=>t(8).split(`第${i}安檢所`).length===2),'地點的名稱只唸一次：'+t(8));
      const M=[...L.slice(4,6),mk('u','fixed',x=>{x.unit.post='第9安檢所';x.sv.host='機櫃內'})],s=I.talkText(I.sum(M,of0)).split('\n\n')[1];ok(!s.includes('包括')&&s.includes('（第5安檢所）')&&s.includes('（第6安檢所）'),'每一處都講了寫法，就不用先唸「包括」：'+s)}
    /* 每一臺自己的報告：清單上有的不再印一次。那份報告沒有「問題」，所以只跟清單比 */
    {const x=mk('q','fixed',x=>{x.unit.post='甲山安檢所';x.sv.pwr='新增延伸插座';x.sv.note='電源額外做延伸插座\n要換大一點的桌子'}),D=I.dups(x,[]),s=D.length?I.undup(x,D,x.updated):x;ok(s.sv.note==='要換大一點的桌子'&&!J(P.build(s,{photos:[]})).includes('額外做')&&J(P.build(s,{photos:[]})).includes('要換大一點的桌子')&&s.updated===x.updated,'每一臺自己的報告：'+s.sv.note)}}
  /* 從備註看出來的問題：不列入、改說明都跟清單的一樣；備註改掉就不見；報告不放備註時，那一句也不印 */
  {const x=mk('a','fixed',x=>{x.unit.post='甲山安檢所';x.sv.host='機櫃內';x.note='天線老舊，鑰匙在值班臺'}),R=[],of=()=>I.list(x,R),q=of()[0];ok(q.id==='ant-bad'&&q.p==='note'&&I.noted(q)&&q.k==='ant'&&q.d==='天線老舊，鑰匙在值班臺','從設備備註看出來的：'+J(q));
    const T=nt=>J(I.report(I.sum([x],of),{date:'2026-12-24',nt}));ok(T('all').split('鑰匙在值班臺').length===2&&T('full').split('鑰匙在值班臺').length===3&&!T('sv').includes('鑰匙')&&!T('0').includes('鑰匙')&&T('0').includes('天線損壞或老舊'),'不放設備備註：問題照列，備註的句子不印');
    R.push(I.edit(x,q,{d:'鏽到底座了'},now));ok(T('0').includes('鏽到底座了'),'自己改過的說明照印');x.note='';ok(of()[0].gone&&of()[0].d==='鏽到底座了','備註刪掉：寫過說明的留著，並註明');R[0]=I.edit(x,of()[0],{off:1},now);ok(I.sum([x],of).off.length+I.sum([x],of).open.length<=1,'不列入')}
}
// ===== 由北到南（v39）：座標、照片的座標、地址、同一個地方的別臺 =====
{const {RADIO:Q,ISS:I,STAT:Z,NORTH:N,LST:S}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js','north.js','list.js']),now='2027-01-01T00:00:00.000Z',J=JSON.stringify,rnd=RND(391),mk=(id,k,f)=>{const x=Q.blank(id,now,k);x.code=id.toUpperCase();f&&f(x);return x},u=(post,grp='第八岸巡隊')=>({br:'甲分署',grp,post}),ids=L=>L.map(x=>x.id).join('');
  /* 鄉鎮市區的表：22 個縣市、368 個，緯度都在臺灣的範圍，同一個縣市裡不重複 */
  {const c={};for(const o of N.TOWNS)c[o.c]=(c[o.c]||0)+1;ok(Object.values(c).join()==='4,7,12,29,13,3,13,12,6,18,29,26,13,13,20,6,2,18,37,16,38,33'&&N.TOWNS.length===368&&N.TOWNS.every(o=>o.lat>21.9&&o.lat<26.4&&/^.{1,3}[鄉鎮市區]$/.test(o.t))&&new Set(N.TOWNS.map(o=>o.c+o.t)).size===368,'鄉鎮市區的表：'+J(c))}
  /* 每一個都用平常的寫法試：台／臺、郵遞區號、臺灣省、全形空白、後面還有別的地名、縣市少一個字、升格前的舊地址 */
  {const bad=[];let n=0;for(const o of N.TOWNS){const f=o.c+o.t,L=[f,f.replace(/臺/g,'台'),'358'+f+'海口路12號','臺灣省'+f+'港墘里3鄰',f+'大安路東區里',o.c+'　'+o.t+' 1 號',o.c.slice(0,2)+o.t+'1號'];if(o.k.length>1)L.push(o.c+o.k+'里中正路');if(/^(?:新北|桃園|臺中|臺南|高雄)/.test(o.c)&&o.k.length>1)for(const z of '鄉鎮市')L.push((o.c==='新北市'?'臺北縣':o.c.slice(0,2)+'縣')+o.k+z+'中山路1號');for(const s of L){const r=N.town(s);n++;if(!r||r.n!==f||r.lat!==o.lat)bad.push(s+'→'+(r&&r.n))}}ok(!bad.length&&n>3000,`地址 ${n} 種寫法：${bad.slice(0,5)}`)}
  /* 只寫一半的、不是地址的：全臺灣只有一個地方叫這個名字才算，看不出來的不猜 */
  {const T='=|二樓機房=|靠近成功市場=|成功鎮港邊路=臺東縣成功鎮|東區中山路=|宜蘭頭城頭濱路=宜蘭縣頭城鎮|苗栗市中正路=苗栗縣苗栗市|屏東潮州=屏東縣潮州鎮|新竹香山=新竹市香山區|新竹市南寮=新竹市|新竹縣=|新竹竹北=新竹縣竹北市|岡山鎮中央路=高雄市岡山區|臺中市中清路=|高雄港區內=|臺南市安平區北區路=臺南市安平區|馬祖南竿=連江縣南竿鄉|東勢鎮=|東勢鄉=雲林縣東勢鄉|大安區=|頭份鎮=苗栗縣頭份市|高雄縣茄萣鄉=高雄市茄萣區|漁港內=|基隆市=基隆市|嘉義民雄=嘉義縣民雄鄉|臺北市中山北路=|港務大樓 3F=|中區=|頂樓女兒牆 東北角=|台北縣淡水鎮=新北市淡水區|台北縣淡水中正路=新北市淡水區|臺東縣臺東市民權路=臺東縣臺東市|靠近蘆竹市場=|信義區=|第八岸巡隊=|花蓮縣玉里鎮／臺東縣長濱鄉=花蓮縣玉里鎮'.split('|').map(q=>q.split('=')),bad=T.filter(([s,w])=>((N.town(s)||{}).n||'')!==w).map(([s])=>s+'→'+(N.town(s)||{}).n);ok(!bad.length&&[null,undefined,0,{},'\u0000','字'.repeat(9999)].every(v=>N.town(v)===null),`不完整的地址 ${T.length} 種：${bad}`)}
  /* 從哪裡知道的：座標 → 照片的座標 → 地址 → 同一個地方的別臺；車、船再看同一隊的。哪一種都沒有就不知道 */
  {const g=(lat,o={})=>({lat,lng:120.5,...o}),X=[mk('a','fixed',x=>{x.unit=u('甲山安檢所');x.geo=g(24.5);x.addr='屏東縣恆春鎮'}),mk('b','fixed',x=>{x.unit=u('乙水安檢所');x.addr='苗栗縣泰安鄉溪邊路'}),mk('c','fixed',x=>{x.unit=u('丙港安檢所')}),mk('d','fixed',x=>{x.unit=u('甲山安檢所')}),mk('e','fixed',x=>{x.unit=u('丁溪安檢所')}),mk('f','car',x=>{x.unit=u('乙水安檢所')}),mk('g','car',x=>{x.unit=u('')}),mk('h','boat',x=>{x.unit=u('','第九岸巡隊')}),mk('i','fixed',x=>{x.unit=u('','第九岸巡隊')}),mk('j','fixed',x=>{x.unit=u('甲山安檢所');x.addr='基隆市中正區'})],ph={/* 有一張在別的地方拍的：取中間那一張 */c:[g(21.9),g(24.2),g(24.1)],a:[g(22)]},m=N.where(X,x=>ph[x.id]||[]),w=id=>m.has(id)?m.get(id).by+m.get(id).lat:'';
    /* 同一個安檢所好幾臺：照有座標的那一臺（d 跟著 a，不是 j） */ok(X.map(x=>w(x.id)).join()==='geo24.5,addr24.42,ph24.1,unit24.5,,unit24.42,team24.5,,,addr25.14'&&m.get('b').n==='苗栗縣泰安鄉','每一臺在多北邊、從哪裡知道的：'+X.map(x=>w(x.id)));
    const L=S.groups(X.filter(x=>x.kind==='fixed'),'ns',{at:m});ok(L.length===2&&ids(L[0].list)==='jadbc'&&L[0].label===''&&ids(L[1].list)==='ie'&&L[1].label==='還不知道在哪裡'&&ids(S.sort(X.filter(x=>x.kind==='fixed'),'ns',{at:m}))==='jadbcie','由北到南，不知道的另外放最後：'+L.map(g=>ids(g.list)));
    ok(S.groups(X.slice(4,5),'ns',{at:m}).map(g=>g.label).join()==='還不知道在哪裡'&&S.groups([],'ns',{}).length===0&&S.groups(X.slice(0,1),'ns').length===1,'都不知道、一臺都沒有也不會壞');
    /* 座標沒填完整（只有經度）的不算有座標 */ok((N.where([mk('z','fixed',x=>{x.geo={lat:null,lng:120.5};x.addr='基隆市中正區'})]).get('z')||{}).by==='addr','座標沒填完整：改看地址');
    /* 會勘彙整照傳進來的順序；單位照最北邊的那一處排 */
    const Y=S.sort(X,'ns',{at:m}),P=I.sum(Y,x=>I.list(x,[]),true),T=Z.units(P);ok(ids(P.X)===ids(Y)&&T.length===2&&T[0].label.includes('第八')&&ids(T[0].L).startsWith('jad')&&J(I.report(P,{date:'2027-01-01'})).includes('（由北到南排列）')&&!J(I.report(I.sum(Y,x=>I.list(x,[])),{date:'2027-01-01'})).includes('由北到南')&&!/24\.5|120\.5|恆春|泰安/.test(J(I.report(P,{date:'2027-01-01'}))+I.talkText(P)),'彙整也由北到南，座標、地址不放進報告和講稿')}
  /* 亂排：不會少、不會重複，知道位置的一定由北往南；傳進來的順序不一樣，結果也一樣 */
  {let bad=0;for(let t=0;t<300;t++){const X=Array.from({length:rnd(20)},(_,i)=>mk('r'+i,['fixed','car','boat','site'][rnd(4)],x=>{x.unit=u(['甲山安檢所','乙水安檢所','丙港安檢所','','值班臺'][rnd(5)],['第八岸巡隊','第九岸巡隊',''][rnd(3)]);if(!rnd(3))x.geo={lat:22+rnd(300)/100,lng:120.5};if(!rnd(3))x.addr=N.TOWNS[rnd(368)].c+N.TOWNS[rnd(368)].t;x.updated='';})),m=N.where(X,()=>rnd(4)?[]:[{lat:23,lng:120}]),G=S.groups(X,'ns',{at:m}),L=G.flatMap(g=>g.list),K=L.filter(x=>m.has(x.id)).map(x=>m.get(x.id).lat);
      if(L.length!==X.length||new Set(L).size!==X.length||K.some((v,i)=>i&&v>K[i-1])||ids(L)!==ids(S.sort(X,'ns',{at:m}))||ids(S.sort([...X].reverse(),'ns',{at:m}))!==ids(L)||G.some(g=>!g.list.length||g.label!==''&&g.list.some(x=>m.has(x.id))||g.label===''&&g.list.some(x=>!m.has(x.id))))bad++}ok(!bad,'亂排 300 次：'+bad)}}
// ===== 會勘路線（v40）：一個地點一站、順序、導航的網址、匯出的檔案 =====
{const {RADIO:Q,ISS:I,NORTH:N,DOCX:D,KIT:K,TRIP:T}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js','north.js','list.js','trip.js']),now='2027-01-01T00:00:00.000Z',J=JSON.stringify,rnd=RND(402),u=(post,grp='第八岸巡隊')=>({br:'甲分署',grp,post}),g=(lat,lng=120.5)=>({lat,lng}),mk=(id,k,f)=>{const x=Q.blank(id,now,k);x.code=id.toUpperCase();f&&f(x);return x},ids=L=>L.map(s=>s.X.map(x=>x.id).join('')).join('|'),
  XML=s=>{const st=[];for(const m of s.replace(/<\?[^>]*\?>/,'').matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)){if(m[4])continue;if(m[1]){if(st.pop()!==m[2])return false}else st.push(m[2])}return !st.length&&!/&(?!(amp|lt|gt|quot);)|undefined|NaN/.test(s)};
  ok(N.TOWNS.every(o=>o.lng>118&&o.lng<122.1)&&Math.abs(N.town('連江縣南竿鄉').lng-119.9)<.1&&Math.abs(N.town('新竹市').lng-120.95)<.05,'鄉鎮市區的表也有經度');
  const X=[mk('a','fixed',x=>{x.unit=u('甲山安檢所');x.geo=g(24.5,120.6);x.sv.host='機櫃內';x.sv.date='2026-12-10'}),mk('b','fixed',x=>{x.unit=u('甲山安檢所')}),mk('c','car',x=>{x.unit=u('甲山安檢所');x.sv.date='2026-12-20'}),mk('d','fixed',x=>{x.unit=u('乙水安檢所');x.addr='苗栗縣泰安鄉溪邊路 1 號|後棟 <b>&"'}),mk('e','car',x=>{x.unit=u('')}),mk('f','boat',x=>{x.unit=u('','第九岸巡隊')}),mk('g','fixed',x=>{x.unit=u('值班臺','第十岸巡隊')}),mk('h','fixed',x=>{x.unit=u('機房','第十岸巡隊');x.addr='二樓'}),mk('i','fixed',x=>{x.unit=u('甲山安檢所');x.geo=g(24.6,120.6)}),mk('j','site',x=>{x.unit=u('甲山安檢所');x.site.name='甲站';x.geo=g(23)}),mk('k','fixed',x=>{x.unit=u('甲山安檢所','第九岸巡隊')}),mk('l','fixed',x=>{x.unit=u('丙港安檢所');x.addr='苗栗縣泰安鄉'}),mk('m','car',x=>{x.unit=u('丙港安檢所')})],
    at=N.where(X,x=>x.id==='d'?[g(24.1,120.9),g(21,119),g(24.2,120.8)]:[]),L=T.stops(X,at,{looked:I.looked,open:x=>x.id==='a'?2:0}),by=Object.fromEntries(L.map(s=>[s.id,s]));
  ok(at.get('c').lng===120.6&&at.get('d').lng===120.8&&at.get('e').lng===120.6&&at.get('l').lng>120.7,'在哪裡：經度跟緯度是同一個來源');
  ok(ids(L)==='abc|i|d|e|f|gh|j|k|lm','同一個單位一站；座標差很遠的是兩個地方；車、船跟著單位走，那裡沒有固定臺的自己一站；站臺自己一站：'+ids(L));
  ok(L.map(s=>s.n).join()==='甲山安檢所（A）,甲山安檢所（I）,乙水安檢所,第八岸巡隊,第九岸巡隊,第十岸巡隊,甲站,甲山安檢所（K）,丙港安檢所','名稱：同名的加編號，同一隊好幾個房間寫那一隊，車、船不寫「…的車」：'+L.map(s=>s.n));
  ok(L.map(s=>s.to).join('/')==='24.5,120.6/24.6,120.6/24.1,120.8////23,120.5//苗栗縣泰安鄉'&&by.d.by==='ph'&&by.a.by==='geo'&&!by.l.g&&by.l.p&&by.g.ad==='二樓'&&!by.g.p,'導航去哪裡：座標、照片的座標、地址；只寫「二樓」的不知道在哪裡：'+L.map(s=>s.to).join('/'));
  ok([by.a.done,by.a.left,by.a.open,by.a.date].join()==='1,3,2,2026-12-10'&&by.e.date===''&&T.said(by.a)==='會勘了 1／3 臺'&&T.said(by.d)==='還沒會勘'&&T.said({done:1,left:0,X:[1]})==='已會勘'&&T.said({done:1,left:1,X:[1]})==='已會勘，沒填完','會勘到哪裡：只填了日期的不算會勘過');
  ok(['','no','part','prob','pick','壞掉'].map(w=>L.filter(s=>T.has(s,w,new Set(['c','l']))).length).join()==='9,9,9,1,2,9'&&!T.has(by.a,'pick'),'要去哪些：選了其中一臺就是選那一站');
  ok(['ns','sn','own'].map(o=>T.sort(L,o,['k','c','zz','d']).map(s=>s.id).join('')).join()==='iaeldjfgk,jdelaifgk,kadieljfg','由北到南、由南到北、自己排（沒排過的接在後面），不知道在哪裡的放最後：'+['ns','sn','own'].map(o=>T.sort(L,o,['k','c','zz','d']).map(s=>s.id).join('')));
  /* 導航的網址 */
  {const R=T.sort(L,'ns'),G=T.legs(R,'g'),A=T.legs(R,'a');ok(G.length===2&&G[0].url==='https://www.google.com/maps/dir/?api=1&destination=24.1%2C120.8&waypoints=24.6%2C120.6%7C24.5%2C120.6%7C%E8%8B%97%E6%A0%97%E7%B8%A3%E6%B3%B0%E5%AE%89%E9%84%89&travelmode=driving'&&G[1].url==='https://www.google.com/maps/dir/?api=1&destination=23%2C120.5&travelmode=driving'&&G.map(T.nos).join()==='第 1、2、4、5 站,第 6 站'&&T.nos({L:[{i:4},{i:5},{i:6}]})==='第 5～7 站','Google 地圖：一段最多 4 站，起點不寫就是現在的位置：'+G.map(T.nos));
    ok(A[0].url==='https://maps.apple.com/directions?destination=24.1%2C120.8&waypoint=24.6%2C120.6&waypoint=24.5%2C120.6&waypoint=%E8%8B%97%E6%A0%97%E7%B8%A3%E6%B3%B0%E5%AE%89%E9%84%89&mode=driving'&&A[1].url==='https://maps.apple.com/?daddr=23%2C120.5&dirflg=d'&&T.link(by.e,'a')===''&&T.pin(by.e)==='','Apple 地圖：一站用每一版 iOS 都有的寫法');
    const q={to:'苗栗縣泰安鄉|甲&乙=丙 #1',n:'',g:null};ok(T.link(q,'g').includes('%E9%84%89%20%E7%94%B2%26%E4%B9%99%3D%E4%B8%99%20%231&travelmode')&&!/%7C/.test(T.link(q,'g')),'地址裡的直線、& 不會把網址弄壞')}
  {const F=T.far(T.sort(L,'ns')),a=T.km(g(24.6,120.6),g(24.5,120.6))+T.km(g(24.5,120.6),g(24.1,120.8))+T.km(g(24.1,120.8),g(23,120.5));ok(Math.abs(F.d-a)<1e-9&&F.n===3&&F.no===5&&T.far([]).d===0&&T.far([by.a]).n===0&&Math.abs(T.km(g(24,120),g(25,120))-111.2)<.1&&[.4,1,9.96,12.5].map(T.dist).join()==='不到 1 公里,約 1 公里,約 10 公里,約 13 公里','直線距離：沒有座標的跳過、接著算：'+J(F))}
  /* 設定：壞掉的、別的版本的當成沒有 */
  ok(J(T.opt({}))==='{"w":"","o":"ns","app":"g","ids":[],"own":[]}'&&['壞掉',5,null,[1]].every(v=>J(T.opt({trip:v}))===J(T.opt({})))&&J(T.opt({trip:{w:'pick',o:'me',app:'a',ids:['a','a','<b>',5,null],own:{a:1}}}))==='{"w":"pick","o":"ns","app":"a","ids":["a"],"own":[]}'&&['no','part','prob','pick'].every(w=>T.opt({trip:{w}}).w===w)&&['ns','sn','own'].every(o=>T.opt({trip:{o}}).o===o),'記住的設定：代號不可以改名，看不懂的不收');
  /* 亂數：每一臺剛好在一站、每一種排法都不會少；順路排不會比「每次去最近的」遠，加起來要短一截（走回頭路的有反過來）；每一站都導航得到 */
  {let bad=0,worse=0,leg=0,same=0,kmR=0,kmN=0;for(let t=0;t<250;t++){const P=['甲山安檢所','乙水安檢所','丙港安檢所','丁溪安檢所','戊灣安檢所','','值班臺','機房'],Y=Array.from({length:rnd(26)},(_,i)=>mk('r'+i,['fixed','fixed','car','boat','site'][rnd(5)],x=>{x.unit=u(P[rnd(8)],['第八岸巡隊','第九岸巡隊',''][rnd(3)]);if(x.kind==='fixed'&&rnd(3))x.geo=g(22+rnd(3000)/1000,120+rnd(1500)/1000);if(!rnd(3))x.addr=N.TOWNS[rnd(368)].c+N.TOWNS[rnd(368)].t+'某路'+'長'.repeat(rnd(60))+rnd(99)+'號'})),W=N.where(Y,()=>rnd(5)?[]:[g(23,120)]),S=T.stops(Y,W),all=L=>L.flatMap(s=>s.X.map(x=>x.id)).sort().join(),ok0=Y.map(x=>x.id).sort().join();
      if(new Set(S.map(s=>s.id)).size!==S.length||all(S)!==ok0||S.some(s=>!s.X.length||s.g&&!s.to))bad++;const own=Y.map(x=>x.id).filter(()=>rnd(2)),from=g(22+rnd(3000)/1000,120+rnd(1500)/1000),R=T.route(S,from);for(const o of [...['ns','sn','own'].map(o=>T.sort(S,o,own)),R])if(all(o)!==ok0)bad++;
      for(const o of ['ns','sn',R]){const Z=typeof o==='string'?T.sort(S,o):o,k=Z.findIndex(s=>!s.p);if(k>=0&&Z.slice(k).some(s=>s.p))bad++}
      const len=Z=>{let a=from,d=0;for(const s of Z)if(s.p){d+=T.km(a,s.p);a=s.p}return d},near=()=>{const left=S.filter(s=>s.p),o=[];let a=from;while(left.length){let b=0;left.forEach((s,i)=>{if(T.km(a,s.p)<T.km(a,left[b].p))b=i});a=left[b].p;o.push(left.splice(b,1)[0])}return o};{const a=len(R),b=len(near());kmR+=a;kmN+=b;if(a>b+1e-6)worse++}
      if(T.sort(S,'own',R.flatMap(s=>s.X.map(x=>x.id))).map(s=>s.id).join()!==R.map(s=>s.id).join())same++;
      for(const app of ['g','a']){const G=T.legs(R,app);if(G.some(q=>q.L.length>4||q.L.length>1&&q.url.length>2000||!/^https:\/\/(www\.google\.com\/maps|maps\.apple\.com)\//.test(q.url))||G.flatMap(q=>q.L.map(z=>z.s.id)).join()!==R.filter(s=>s.to).map(s=>s.id).join()||G.some(q=>q.L.some(z=>R[z.i]!==z.s)))leg++}}
    ok(!bad&&!worse&&!leg&&!same&&kmR<kmN*.98,`亂排 250 次：少了或重複 ${bad}、繞遠路 ${worse}、導航漏掉 ${leg}、存起來順序不一樣 ${same}、全部加起來是「每次去最近的」的 ${(kmR/kmN*100).toFixed(1)}%`)}
  /* 四種檔案：內容都在，沒有核定頻率；標籤都成對 */
  {for(const x of X)x.freq='420.1234';const R=T.sort(L,'ns'),k=T.kml(R),F=Object.fromEntries(T.xlsx(R).map(f=>[f.name,f.data])),sh=F['xl/worksheets/sheet1.xml'],ss=[...F['xl/sharedStrings.xml'].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(m=>m[1]),B=T.blocks(R,'ns','no');
    ok(XML(k)&&(k.match(/<Placemark>/g)||[]).length===4&&k.includes('<name>1 甲山安檢所（I）</name>')&&k.includes('<coordinates>120.6,24.6</coordinates>')&&k.includes('地址：苗栗縣泰安鄉溪邊路 1 號|後棟 &lt;b&gt;&amp;&quot;')&&!k.includes('第九岸巡隊'),'地圖檔：經度在前面，沒有座標的不放，號碼跟清單一樣');
    ok(Object.keys(F)[0]==='[Content_Types].xml'&&Object.values(F).every(XML)&&Object.keys(F).filter(n=>/xml$/.test(n)&&n!=='[Content_Types].xml').every(n=>F['[Content_Types].xml'].includes(`PartName="/${n}"`)),'Excel：標籤成對、每個檔案都有登記');
    const cell=r=>{const m=sh.match(new RegExp(`<c r="${r}"[^>]*?(?:/>|>(?:<v>([^<]*)</v>)</c>)`));return !m||m[1]===undefined?'':/ t="s"/.test(m[0])?ss[+m[1]]:+m[1]},H=T.COLS.map((c,i)=>cell(String.fromCharCode(65+i)+'1'));
    ok(H.join()==='順序,地點,單位,設備編號,地址,北緯,東經,座標（度分秒）,座標來源,會勘,會勘日期,待處理問題,地圖'&&cell('A3')===2&&cell('B3')==='甲山安檢所（A）'&&cell('D3')==='A、B、C'&&cell('F3')===24.5&&cell('G3')===120.6&&cell('I3')==='設備資料'&&cell('K3')===46366&&cell('L3')===2&&cell('M3')==='打開地圖'&&cell('I6')==='照片'&&cell('F5')===''&&cell('M4')==='','Excel 的內容：數字是數字、日期是日期：'+['A3','B3','D3','F3','G3','I3','K3','L3','M3','I6'].map(cell));
    const lk=[...sh.matchAll(/<hyperlink ref="M(\d+)" r:id="(rId\d+)"/g)];ok(lk.length===5&&lk.every(m=>F['xl/worksheets/_rels/sheet1.xml.rels'].includes(`Id="${m[2]}"`)&&cell('M'+m[1])==='打開地圖')&&sh.includes(`<autoFilter ref="A1:M${R.length+1}"/>`)&&+F['xl/sharedStrings.xml'].match(/ count="(\d+)"/)[1]===(sh.match(/ t="s"/g)||[]).length&&+F['xl/sharedStrings.xml'].match(/uniqueCount="(\d+)"/)[1]===ss.length,'Excel 的連結、篩選、字串數量');
    ok(B[0].s==='無線電設備地點清單\n9 個還沒會勘的地點，由北到南'&&T.title(R,'own','pick')==='無線電設備地點清單\n9 個地點'&&B[1].rows.length===R.length&&B[1].rows.every(r=>r.length===B[1].head.length&&r.length===B[1].w.length)&&B[1].al.length===B[1].w.length&&B[1].w.reduce((a,b)=>a+b)===100&&B[1].rows[1].join('/')==='2/甲山安檢所（A）\nB\nC/—/東經120度36分0.0秒\n北緯24度30分0.0秒/會勘了 1／3 臺\n2026-12-10\n2 件待處理'&&B[1].rows[0][1]==='甲山安檢所（I）','Word 和 PDF 的表格：'+B[1].rows[1].join('/'));
    ok(![k,...Object.values(F),J(B)].some(s=>s.includes('420.1234')),'核定頻率不放進地點清單');const e=T.xlsx([]);ok(e.every(f=>XML(f.data))&&XML(T.kml([])),'一個都沒有也不會壞')}}
// ===== 會勘簡報（v40）：每一頁放得下、數字跟報告一樣、一個字都不少；PowerPoint 檔和 App 裡播放的內容一樣 =====
{const {RADIO:Q,ISS:I,STAT:Z,SHOW:W}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js','show.js']),now='2027-01-01T00:00:00.000Z',T0='2027-01-02',J=JSON.stringify,rnd=RND(403),of0=x=>I.list(x,[]),mk=(id,k,f)=>{const x=Q.blank(id,now,k);x.code=id.toUpperCase();f&&f(x);return x},
  flat=s=>String(s).replace(/（續）|\s/g,''),XML=s=>{const st=[];for(const m of s.replace(/<\?[^>]*\?>/,'').matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)){if(m[4])continue;if(m[1]){if(st.pop()!==m[2])return false}else st.push(m[2])}return !st.length&&!/&(?!(amp|lt|gt|quot);)|undefined|NaN/.test(s)};
  /* 隨便寫的字：中文、標點、英文數字、很長的網址、換行、表情符號、要跳脫的符號 */
  const P=['饋線','接地箱損壞','頂樓要先申請，','值班臺桌下','。','、','（靠窗）','「甲」','12 公尺','1/2','ABC-1234','7.5 歐姆','https://example.com/'+'a1b2'.repeat(12),'\n',' ','🙂','<b>&"x"</b>','：','A4'],say=n=>Array.from({length:rnd(n)},()=>P[rnd(P.length)]).join('');
  /* 斷行：接起來就是原本的字，每一行都放得下，標點不在行首 */
  {let e={same:0,wide:0,head:0};for(let t=0;t<3000;t++){const s=say(14),z=[16,20,26,46][rnd(4)],w=[70,200,500,1168][rnd(4)],L=W.wrap(s,z,w);if(L.join('').replace(/\u00a0/g,' ')!==s)e.same++;for(const [i,l] of L.entries()){if([...l.replace('\n','')].length>1&&[...l.replace('\n','').trimEnd()].reduce((a,c)=>a+W.em(c),0)*z>w)e.wide++;if(i&&!L[i-1].endsWith('\n')&&w>=500&&/[^!-~]/.test(L[i-1])&&/^[，。、：）」]/.test(l))e.head++}}
    ok(Object.values(e).every(v=>!v),'斷行 3000 次：字不少、不超出、標點不在行首：'+J(e));ok(J(W.wrap('處理中 12 處',20,110))==='["處理中 ","12\u00a0處"]','數字和單位不拆開：'+J(W.wrap('處理中 12 處',20,110)));
    ok(W.cut('甲'.repeat(50),20,200,2)==='甲'.repeat(17)+'…'&&W.cut('甲乙',20,200,1)==='甲乙'&&W.names(['甲山安檢所','乙水安檢所','丙港安檢所'],20,250,1)==='甲山安檢所等 3 處'&&W.names(['甲山安檢所','乙水安檢所'],20,300,1)==='甲山安檢所、乙水安檢所','放不下的寫「…」「等幾處」')}
  /* 表格分頁：每一頁都放得下、一個字都不少、不會有空白頁；字不小於 15 pt */
  {let e={fit:0,lost:0,empty:0,small:0};for(let t=0;t<800;t++){const c=1+rnd(5),w=Array(c).fill(Math.floor(100/c)),b={w,head:rnd(3)?w.map((_,i)=>'欄'+i):undefined,rows:Array.from({length:1+rnd(40)},()=>w.map(()=>say(rnd(9)?8:90)))},room=300+rnd(208),L=W.pages(b,room);
      for(const p of L){if(p.h.reduce((a,x)=>a+x,0)>room+1||p.h.length!==p.R.length+(b.head?1:0))e.fit++;if(!p.R.length)e.empty++;if(p.z<20)e.small++}
      w.forEach((_,i)=>{if(flat(L.map(p=>p.R.map(r=>i||r[0]!=='續'?r[i]:'').join('')).join(''))!==flat(b.rows.map(r=>r[i]).join('')))e.lost++})}ok(Object.values(e).every(v=>!v),'表格分頁 800 次：'+J(e));
    const n=k=>W.pages({w:[50,50],head:['甲','乙'],rows:Array.from({length:k},(_,i)=>['第'+i,'字'])},508).map(p=>p.R.length+'@'+p.z).join();ok([3,9,10,11,12,23].map(n).join('｜')==='3@26｜9@24｜10@22｜6@26,5@26｜6@26,6@26｜8@26,8@26,7@26','字盡量大、每一頁差不多多：'+[3,9,10,11,12,23].map(n).join('｜'))}
  /* 一塊一塊檢查：都在畫面裡、字放得下、彼此不重疊 */
  const need=(P,z,lh,w)=>P.reduce((a,q)=>{const p=typeof q==='string'?{s:q}:q;return a+W.wrap(p.s,p.z||z,w).length*(p.z?p.z*1.3:lh)},0),size=b=>b.t==='tbl'?{x:b.x,y:b.y,w:b.w.reduce((a,c)=>a+c,0),h:b.h.reduce((a,c)=>a+c,0)}:b;
  const check=(s,o)=>{const B=W.lay(s,o),bad=[];for(const [i,b] of B.entries()){const r=size(b);if(!(r.x>=0&&r.y>=0&&r.x+r.w<=W.W+.5&&r.y+r.h<=W.H+.5&&r.w>0&&r.h>0))bad.push('超出畫面 '+J(r));
      if(b.t==='txt'&&need(b.P,b.z,b.lh,b.w)>b.h+1)bad.push('字放不下 '+J(b.P).slice(0,60));if(b.t==='tbl')b.R.forEach((c,k)=>c.forEach((q,j)=>{if(need([q],b.z,b.lh,b.w[j]-b.px*2)+b.py*2>b.h[k]+1)bad.push('格子放不下 '+J(q).slice(0,60))}));
      if(b.t!=='tbl'&&b.t!=='box'&&b.z<15)bad.push('字太小');if(b.t==='pic'){const d=o.dim&&o.dim(b.id);if(d&&d.w/d.h<4&&d.w/d.h>.25&&Math.abs(b.w/b.h-d.w/d.h)>.01)bad.push('照片變形')}
      for(const c of B.slice(i+1)){const q=size(c);if(r.x+r.w-.5>q.x&&q.x+q.w-.5>r.x&&r.y+r.h-.5>q.y&&q.y+q.h-.5>r.y)bad.push(`重疊 ${b.t}／${c.t} ${J(b.P||b.id||'')}｜${J(c.P||c.id||'')}`.slice(0,120))}}return bad};
  const K=['fixed','car','boat'],KEYS=k=>Object.keys(Q.F).filter(p=>/[st]/.test(Q.F[p][0])&&!/\.(?:type|plate|no|name)$/.test(p)&&p.startsWith({fixed:'sv.',car:'car.',boat:'boat.'}[k])),put=(o,p,v)=>{const k=p.split('.'),z=k.pop();k.reduce((a,q)=>a[q],o)[z]=v};
  const BAD=['饋線重拉','接地箱損壞','目前延長線','天線鏽蝕','頂樓要申請','漏水','需新增層板','改用雷達機櫃，要加層板 2 片'],NM='甲山 乙水 丙港 丁溪 戊灣 己嶺 庚橋 辛田 壬坪 癸湖'.split(' ');
  const make=(n,ph)=>{const M=new Map(),X=Array.from({length:n},(_,i)=>mk('s'+i,K[rnd(7)?0:1+rnd(2)],x=>{x.unit={br:rnd(3)?'甲分署':'',grp:['第八岸巡隊','第九岸巡隊',''][rnd(3)],post:NM[i%10]+(i>9?i:'')+(rnd(9)?'安檢所':say(6).replace(/\s/g,''))};if(!rnd(5))return;if(x.kind==='car')x.car.type='sedan';if(x.kind==='boat')x.boat.type='rhib';
        for(const p of KEYS(x.kind))if(!rnd(3))put(x,p,Q.parse(p,(rnd(3)?'':BAD[rnd(BAD.length)]+'。')+say(rnd(12)?4:20)).v??'');if(x.kind==='fixed'&&rnd(2)){x.sv.feed='重拉';x.fdr={...x.fdr,type:['400','1/2',''][rnd(3)],len:rnd(60)||null}}if(!rnd(4))x.note=Q.parse('note',say(10)).v;if(rnd(2))x.sv.date='2026-12-'+(10+rnd(18))})),of=y=>I.list(y,[...M.values()].filter(r=>r.sid===y.id));
    for(const y of X)for(const q of of0(y))if(!rnd(3))M.set(y.id+q.id,I.edit(y,q,{who:['','廠商','通信班',say(5).replace(/\s/g,'').slice(0,30)][rnd(4)],due:['','2026-12-01','2027-02-28','2027-03-31'][rnd(4)],st:['','','do','ok'][rnd(4)],lv:['','','hi'][rnd(3)],ask:['','fund','work','coord','yes','no'][rnd(6)],cost:rnd(2)?rnd(9e4):null,...(rnd(6)?{}:{do:say(9),d:say(9)})},now));
    const S=I.sum(X,of),A=ph?I.album(S,x=>{const st=[...Q.stepsOf(x).map(s=>s.k),...Array(3).fill(S.open.filter(q=>q.x===x).map(q=>q.k)).flat()];return Array.from({length:rnd(ph+1)},(_,j)=>({id:x.id+'p'+j,k:st[rnd(st.length)]||'',n:j+1,nm:'',cap:'照片 '+(j+1),geo:''}))}):null;return {X,S,A}};
  const words=(D,o)=>D.map(s=>W.lay(s,o).flatMap(b=>b.t==='txt'?b.P:b.t==='tbl'?b.R.flat():[]).map(q=>flat(typeof q==='string'?q:q.s)).join('')),xtext=s=>s.replace(/<a:fld[\s\S]*?<\/a:fld>/g,m=>m).match(/<a:t>[^<]*/g),un=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&');
  {const bad=[],cnt={};let pages=0,pics=0;for(let t=0;t<120&&bad.length<5;t++){const {X,S,A}=make(rnd(t%20?16:45),t%3*12),ap=!!rnd(3),nt=['all','full','sv','0'][rnd(4)],brief=!ap&&rnd(2)?'1':'',o={date:T0,album:A,nt,ap,brief},D=W.deck(S,o),sz=new Map(),dim=id=>{if(id.endsWith('p1'))return null;if(!sz.has(id))sz.set(id,[{w:1600,h:1200},{w:1200,h:1600},{w:1600,h:400},{w:300,h:1600}][rnd(4)]);return sz.get(id)};pages+=D.length;
      const no=(c,m)=>{if(!c)bad.push(`第 ${t} 次：${m}`)};D.forEach((s,i)=>{cnt[s.k]=(cnt[s.k]||0)+1;const b=check(s,{i:i+1,foot:'頁尾',dim});no(!b.length,`${s.t} ${b.slice(0,2).join('；')}`);no(s.t&&s.t.length<60,'標題')});
      /* 順序：封面、結果、…、報告完畢，附錄都在後面；沒選附錄就沒有 */const e=D.findIndex(s=>s.k==='end');no(D[0].k==='cover'&&D[1].k==='sum'&&e>0&&D.every((s,i)=>/^附錄/.test(s.t)===i>e)&&(ap||e===D.length-1),'順序 '+D.map(s=>s.t));
      /* 一種問題一頁，處數跟彙整一樣；負責、預計的處數加起來也一樣 */const G=D.filter(s=>s.k==='prob');no(G.length===S.groups.length&&G.every((s,i)=>s.c===S.groups[i].n&&s.t===S.groups[i].t),'問題頁');
      for(const s of G)for(const [l,L] of s.F){if(l==='負責'||l==='預計'){const n=[...L.map(q=>q.s).join('、').matchAll(/\s(\d+) 處/g)].reduce((a,m)=>a+ +m[1],0);no(!n||n===s.c,`${l} ${n}／${s.c} ${J(L)}`)}}
      /* 彙整的講稿每一段都在，而且只有一次 */const N=D.flatMap(s=>s.n.map(p=>p.b+p.s)),TK=I.talk(S,o).map(p=>p.b+p.s);no(TK.every(s=>N.filter(q=>q===s).length===TK.filter(q=>q===s).length)&&N.length-TK.length<=4,'講稿 '+J(TK.filter(s=>!N.includes(s))).slice(0,90));
      /* 有附錄的：報告每一張表格的每一個字都在 */if(ap){const cols=new Map();for(const s of D.filter(s=>s.k==='tbl')){const k=s.t.replace(/（\d+／\d+）$/,'');s.R.forEach(r=>r.forEach((c,j)=>{const q=k+'|'+j;if(j||c!=='續')cols.set(q,(cols.get(q)||'')+flat(c))}))}const all=[...cols.values()].join('|');for(const [ch,L] of W.chapters(I.report(S,o)))for(const b of L)if(b.t==='table'&&!/^(?:各單位|安裝位置與作法)統計$/.test(ch))for(const r of b.rows)for(const c of r)no(all.includes(flat(c)),`${ch} 少了 ${c.slice(0,40)}`)}
      /* 照片：每一張都用得到（有附錄）、一頁最多六張 */const U=W.shots(D).map(p=>p.id);pics+=U.length;no(new Set(U).size===U.length&&(!A||!ap||U.length===A.L.length)&&(A||!U.length)&&D.every(s=>!s.pic||s.pic.length<=(s.k==='prob'?4:6)),'照片 '+U.length);
      /* PowerPoint 檔：每個檔案都是好的 XML、指到的東西都在、字跟畫面上的一樣；App 裡播放的也一樣 */
      if(t%3)continue;const gone=U[1],imgs=new Map(U.filter(id=>id!==gone).map((id,i)=>[id,{file:`image${i+1}.jpg`,...(dim(id)||{w:4,h:3})}])),F=new Map(W.parts(D,{imgs,title:'甲&乙',foot:'頁尾',app:'無線電大師',now}).map(f=>[f.name,f.data])),ty=F.get('[Content_Types].xml'),LT=words(D,{foot:'頁尾'});
      for(const [n,d] of F){if(!XML(d))no(0,n+' 不是好的 XML');if(n.endsWith('.rels')){const dir=n.replace(/_rels\/[^/]+$/,''),own=n.replace('_rels/','').replace(/\.rels$/,''),ids=[...d.matchAll(/ Id="([^"]+)"[^>]*Target="([^"]+)"/g)],src=F.get(own)||'';no(new Set(ids.map(m=>m[1])).size===ids.length,n+' 代號重複');for(const m of ids){const p=(dir+m[2]).split('/').reduce((a,q)=>(q==='..'?a.pop():a.push(q),a),[]).join('/');no(F.has(p)||p.startsWith('ppt/media/')&&[...imgs.values()].some(q=>p.endsWith('/'+q.file)),n+' 指到不存在的 '+p)}
          for(const m of src.matchAll(/ r:(?:id|embed)="([^"]+)"/g))no(ids.some(q=>q[1]===m[1]),own+' 用了沒有登記的 '+m[1])}
        else if(n.endsWith('.xml')&&n!=='[Content_Types].xml')no(ty.includes(`PartName="/${n}"`),'沒有登記 '+n)}
      D.forEach((s,i)=>{const x=F.get(`ppt/slides/slide${i+1}.xml`),a=flat(un((xtext(x)||[]).join('').replace(/<a:t>/g,''))),v=flat(un((W.svg(s,{i:i+1,foot:'頁尾',dim}).match(/>[^<>]+</g)||[]).join('').replace(/[<>]/g,''))),w=flat(W.lay(s,{i:i+1,foot:'頁尾',dim:id=>imgs.get(id)}).flatMap(b=>b.t==='txt'?b.P:b.t==='tbl'?b.R.flat():b.t==='pic'&&b.id===gone?['（這張照片讀不到）']:[]).map(q=>typeof q==='string'?q:q.s).join(''));
        no(a===w,`第 ${i+1} 頁 PowerPoint 的字 ${a.slice(0,50)}｜${w.slice(0,50)}`);no(v.replace(/照片讀取中…/g,'')===flat(W.lay(s,{i:i+1,foot:'頁尾',dim}).flatMap(b=>b.t==='txt'?b.P:b.t==='tbl'?b.R.flat():[]).map(q=>typeof q==='string'?q:q.s).join('')),`第 ${i+1} 頁播放的字 ${v.slice(0,60)}`);no(new Set([...x.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m=>m[1])).size===(x.match(/<p:cNvPr id=/g)||[]).length,'代號重複');
        /* 表格每一格四邊的框線都要寫（沒有也要寫沒有），少了有的軟體會畫黑框；有備忘稿的那一頁要接得到 */no((x.match(/<a:tcPr [^>]*><a:lnL .*?<\/a:lnL><a:lnR .*?<\/a:lnR><a:lnT .*?<\/a:lnT><a:lnB .*?<\/a:lnB>/g)||[]).length===(x.match(/<a:tcPr /g)||[]).length,`第 ${i+1} 頁的框線`);
        no(F.has(`ppt/notesSlides/notesSlide${i+1}.xml`)===(s.n.length>0)&&F.get(`ppt/slides/_rels/slide${i+1}.xml.rels`).includes(`../notesSlides/notesSlide${i+1}.xml`)===(s.n.length>0),`第 ${i+1} 頁的備忘稿`)})}
    ok(!bad.length&&pages>1200&&pics>300&&['cover','sum','tbl','prob','end','pics'].every(k=>cnt[k]>3),`簡報 120 份 ${pages} 頁、${pics} 張照片，每一頁都放得下、字都在、檔案都對得起來：${bad.slice(0,3).join('\n    ')} ${J(cnt)}`)}
  /* 固定的一份：頁面的順序、一種問題那一頁寫什麼、該藏的不可以出現 */
  {const u=(post,grp='第八岸巡隊')=>({br:'甲分署',grp,post}),X=['甲山','乙水','丙港','丁溪'].map((n,i)=>mk('s'+i,'fixed',x=>{x.unit=u(n+'安檢所',i===3?'第九岸巡隊':'第八岸巡隊');if(i===3)return;x.sv.host='機櫃內';x.sv.feed='重拉';x.fdr={...x.fdr,type:i?'400':'1/2',len:20+i*5};x.sv.gnd=i?'數值ok':'接地箱損壞';x.sv.date='2026-12-1'+i;x.sv.who='王甲乙';x.addr='苗栗縣泰安鄉溪邊路 1 號';x.geo={lat:24.123456,lng:120.654321};x.note=i===1?'天線夾具鬆動':'';x.freqs=[{mhz:420.1234,use:'主用'}]})),M=new Map(),of=y=>I.list(y,[...M.values()].filter(r=>r.sid===y.id)),set=(y,id,o)=>M.set(y.id+id,I.edit(y,of(y).find(q=>q.id===id),o,now));
    /* 沒選照片的，一件放那一項的第一張 */set(X[0],'feed-new',{who:'廠商',due:'2026-12-25',lv:'hi',ask:'fund',cost:12000,ph:['s0p0','s0p1','s0p2']});set(X[1],'feed-new',{who:'廠商',due:'2027-02-28',st:'do',ph:['s1p0','s1p1']});set(X[0],'gnd-box',{st:'ok',who:'通信班'});
    const S=I.sum(X,of),A=I.album(S,x=>Array.from({length:3},(_,j)=>({id:x.id+'p'+j,k:'feed',n:j+1,nm:'',cap:'照片',geo:'東經 120'}))),D=W.deck(S,{date:T0,album:A,ap:true}),by=t=>D.find(s=>s.t===t),f=(s,l)=>(s.F.find(q=>q[0]===l)||[,[]])[1].map(q=>q.s||q).join('｜');
    ok(D.map(s=>s.t).join('、')==='無線電會勘彙整報告、會勘結果、各單位統計、2 種問題、饋線要重拉、天線立桿鏽蝕或鬆動、需要上級協助的事項、改善追蹤、已解決的問題、還沒會勘的地點（1 處）、報告完畢、附錄：每一種問題的地點和作法、附錄：各地點問題明細、附錄：安裝位置與作法（1／2）、附錄：安裝位置與作法（2／2）、附錄：現場照片','有哪幾頁：'+D.map(s=>s.t).join('、'));
    const q=by('饋線要重拉');ok(f(q,'地點')==='甲山安檢所｜乙水安檢所｜丙港安檢所'&&f(q,'線材')==='400 饋線 2 處共 55\u00a0m｜1/2 饋線 1 處共 20\u00a0m'&&f(q,'協助')==='經費（1 處），概估 12,000 元'&&f(q,'負責')==='廠商 2 處、還沒決定 1 處'&&f(q,'預計')==='115年12月25日完成（逾期） 1 處｜116年2月28日完成 1 處｜還沒決定 1 處'&&f(q,'進度')==='處理中 1 處'&&q.hi===1&&q.pic.length===4&&q.more===2&&q.pic.map(p=>p.cap.split('　')[1]).join()==='甲山安檢所,乙水安檢所,丙港安檢所,甲山安檢所','饋線那一頁：'+J(q.F)+J(q.pic));
    ok(by('會勘結果').C.map(c=>c.slice(0,2).join('')).join()==='3／4處已會勘,3處有問題,4件待處理,1件逾期'&&by('會勘結果').n[0].b.startsWith('這次一共 4 個地點')&&D[0].n[0].s==='以下報告這次無線電會勘的結果。'&&by('報告完畢').n.length===1&&by('附錄：現場照片').pic.length===2&&by('改善追蹤').R.length===4,'數字卡、講稿、附錄：'+J(by('會勘結果').C));
    const all=J(D)+J(W.parts(D,{imgs:new Map(),title:'t',foot:'f',app:'a',now}))+D.map(s=>W.svg(s)).join('');ok(!/420\.1234|24\.1234|120\.6543|東經|溪邊路|王甲乙/.test(all),'核定頻率、座標、地址、會勘人員都不放');
    ok(!/接地箱損壞/.test(J(W.deck(S,{date:T0,ap:true}).filter(s=>s.k==='prob')))&&W.shots(W.deck(S,{date:T0,ap:true})).length===0&&!/天線夾具鬆動/.test(J(W.deck(S,{date:T0,ap:true,nt:'0'}))),'已解決的不列在問題頁；不放照片、不放備註就真的沒有');
    /* 太多列：前面先放整理過的（每個人幾件、每一種協助幾件多少錢、哪幾種已經解決），一件一件的在附錄。只有一個單位就不放各單位統計 */
    const Y=Array.from({length:30},(_,i)=>mk('y'+i,'fixed',x=>{x.unit=u('第'+i+'安檢所');x.sv.feed='重拉';x.sv.gnd='接地箱損壞'})),R=new Map(),of1=y=>I.list(y,[...R.values()].filter(r=>r.sid===y.id));Y.forEach((y,i)=>{for(const q of of0(y))if(i<20)R.set(y.id+q.id,I.edit(y,q,{who:i%2?'廠商':'通信班',due:i%3?'2026-12-2'+i%5:''},now))});
    const E=W.deck(I.sum(Y,of1),{date:T0,ap:true}),t=E.find(s=>s.t==='改善追蹤'),n=(c,i)=>+String(c[i]).match(/\d+/)[0];ok(J(t.head)==='["負責","件數","預計完成","逾期"]'&&t.R.map(r=>r[0]).join()==='通信班,廠商,待確認,合計'&&t.R.slice(0,3).reduce((a,r)=>a+n(r,1),0)===60&&n(t.R[3],1)===60&&t.R.slice(0,3).every(r=>[...r[2].matchAll(/(\d+)\s件/g)].reduce((a,m)=>a+ +m[1],0)===n(r,1))&&E.some(s=>s.t.startsWith('附錄：改善追蹤'))&&!E.some(s=>s.t==='各單位統計'),'每個人負責幾件，加起來等於全部：'+J(t.R));
    {const R=new Map(),of2=y=>I.list(y,[...R.values()].filter(r=>r.sid===y.id));Y.forEach((y,i)=>{for(const q of of0(y))R.set(y.id+q.id,I.edit(y,q,q.id==='feed-new'?{ask:['fund','work','coord'][i%3],cost:i%6?null:1000}:i%2?{ask:'fund',cost:500}:{st:'ok'},now))});
      const S=I.sum(Y,of2),G=W.deck(S,{date:T0,ap:true}),p=t=>G.filter(s=>s.t.replace(/（\d+／\d+）$/,'')===t),sp=v=>J(v).replace(/\u00a0/g,' '),[a]=p('需要上級協助的事項'),[o]=p('已解決的問題');
      ok(p('需要上級協助的事項').length===1&&sp(a.R)===J([['經費','25 件','饋線要重拉（10 處）、接地箱損壞（15 處）','12,500 元（5 處還沒估）'],['派工或找廠商','10 件','饋線要重拉（10 處）','—'],['跨單位協調','10 件','饋線要重拉（10 處）','—']])&&a.note.startsWith('一件一件的寫在附錄。經費合計 12,500 元，另有 5 處還沒估。')&&a.n.length===I.talk(S,{date:T0}).filter(q=>q.k==='ask').length,'要上級協助的，一種協助一列：'+J(a.R)+a.note);
      ok(o.R.length===1&&o.R[0][0]==='接地箱損壞'&&o.R[0][1]==='15'&&/等 15 處"]]$/.test(sp(o.R))&&p('附錄：已解決的問題').reduce((n,s)=>n+s.R.length,0)===15&&p('附錄：需要上級協助的事項').length>1&&!p('附錄：改善追蹤').length&&W.deck(S,{date:T0}).find(s=>s.t==='已解決的問題').note.startsWith('一件一件的寫在報告裡'),'已經解決的，一種問題一列；明細在附錄：'+J(o.R))}
    /* 沒有問題、都還沒會勘、只有一處 */const k=(L,o)=>W.deck(I.sum(L,of0),{date:T0,...o}).map(s=>s.k+(s.R?s.R.length:'')).join();ok(k([X[3]])==='cover,sum,tbl1,end'&&k([mk('z','fixed',x=>{x.unit=u('甲山安檢所');x.sv.host='機櫃內'})],{ap:true}).startsWith('cover,sum,end,tbl')&&k([])==='cover,sum,end','沒有問題、還沒會勘、什麼都沒有：'+[k([X[3]]),k([])])}
}
// ===== 清單排序、勾選匯出（v29） =====
{const {RADIO:Q,DOCX:D,LST:S}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js','list.js']),now='2026-12-26T00:00:00.000Z',J=JSON.stringify,rnd=RND(41),KS=Object.keys(Q.KIND),MS=S.MODE.map(m=>m[0]),
    st=(id,o={})=>{const x=Q.blank(id,now,o.kind||'fixed');Object.assign(x,{code:'',updated:'',unit:{br:'甲分署',grp:'第八岸巡隊',post:''}},o);if(o.date!=null)x.sv.date=o.date;return x},ids=L=>L.map(x=>x.id).join('');
  ok(MS.join()===',ns,name,code,new,date,todo,prob,own'&&S.MODE.every(m=>m[1]),'排序方式的代號（存在設定裡，只能新增）：'+MS);
  {const u=post=>({br:'甲分署',grp:'第八岸巡隊',post}),c=(k,id,un)=>{const x={...Q.blank('a',now,k),unit:un};x[k][k==='car'?'plate':'no']=id;return Q.nameOf(x)},g=[c('car','KAA-0001',u('')),c('car','KAA-0001',u('甲山安檢所')),c('car','',u('')),c('boat','',u('甲山安檢所')),c('boat','PP-0001',{br:'',grp:'',post:''}),c('car','',{br:'',grp:'',post:''})].join('｜');
    ok(g===`KAA-0001｜甲山安檢所 KAA-0001｜第八岸巡隊的車｜甲山安檢所的船｜PP-0001｜未編號`,'車、船還沒填車牌、船名：不會跟那裡的固定臺同名：'+g)}
  /* 設定可能是壞的、別支手機來的 */
  ok([{},{sort:null},{sort:[]},{sort:'name'},{sort:{fixed:'xx'}},{sort:{fixed:{}}},{sort:JSON.parse('{"__proto__":"name"}')}].every(s=>S.mode(s,'fixed')==='')&&S.mode({sort:{fixed:'name'}},'fixed')==='name'&&S.mode({sort:{fixed:'name'}},'car')===''&&S.mode({sort:{}},'constructor')==='','看不懂的排序設定當成「照單位」');
  ok([{},{ord:null},{ord:{fixed:'a'}},{ord:{fixed:{length:2}}}].every(s=>S.own(s,'fixed').length===0)&&S.own({ord:{fixed:['a',1,null,'a','b"<',{},'c']}},'fixed').join()==='a,c'&&S.own({ord:{fixed:Array.from({length:6000},(_,i)=>'i'+i)}},'fixed').length===5000,'自己排的順序：清掉壞的、重複的');
  {const P=['甲山','乙水','第八港','第十港','丙角'],L=[st('a',{code:'X-10',updated:'2026-12-03',date:'2026-11-01',unit:{br:'甲分署',grp:'第八岸巡隊',post:P[3]}}),st('b',{code:'X-9',updated:'2026-12-05',unit:{br:'甲分署',grp:'第八岸巡隊',post:P[2]}}),st('c',{updated:'2026-12-04',date:'2026-12-01',unit:{br:'甲分署',grp:'第九岸巡隊',post:P[0]}}),st('d',{code:'X-1',date:'2026-11-20',unit:{br:'甲分署',grp:'第九岸巡隊',post:P[1]}})],keep=J(L);
    ok(ids(S.sort(L,''))==='badc'&&ids(S.sort(L,'code'))==='dbac'&&ids(S.sort(L,'new'))==='bcad'&&ids(S.sort(L,'date'))==='cdab','照單位、照編號（沒編號的最後）、最近改過、會勘日期（沒填的最後）：'+['','code','new','date'].map(m=>ids(S.sort(L,m))));
    {const n=S.sort(L,'name').map(x=>Q.nameOf(x));ok(n.indexOf('第八港')<n.indexOf('第十港')&&n.every((v,i)=>!i||Q.cmp(n[i-1],v)<=0),'照地點名稱：'+n)}
    ok(ids(S.sort(L,'prob',{open:x=>({a:1,c:3})[x.id]||0}))==='cabd'&&ids(S.sort(L,'own',{ids:['d','x','a']}))==='dabc','問題多的在前；自己排的（還沒排到的放最後）');
    for(const q of Q.STEPS.slice(0,2))for(const f of q.f)L[2].sv[f.p.slice(3)]=f.o[0];const g=Q.progress(L[2]);ok(g.n>0&&g.n<g.all&&ids(S.sort(L,'todo')).endsWith('c'),'還沒做完的在前：'+J(g)+ids(S.sort(L,'todo')));
    ok(S.groups(L,'').length===2&&S.groups(L,'').every(g=>g.label)&&S.groups(L,'name').length===1&&S.groups(L,'name')[0].label==='','照單位才分組');L[2].sv=JSON.parse(keep)[2].sv;ok(J(L)===keep,'排序不會改到原本的清單')}
  let bad=0;for(let t=0;t<400;t++){const L=Array.from({length:rnd(25)},(_,i)=>st('r'+i,{kind:KS[rnd(KS.length)],code:rnd(3)?'X-'+rnd(30):'',updated:rnd(4)?'2026-12-'+(10+rnd(9)):'',date:rnd(2)?'2026-11-'+(10+rnd(9)):'',unit:{br:['甲分署',''][rnd(2)],grp:['第八岸巡隊','第九岸巡隊',''][rnd(3)],post:['甲山','乙水','值班臺',''][rnd(4)]}})),m=MS[rnd(MS.length)],o={ids:Array.from({length:rnd(9)},()=>'r'+rnd(30)),open:x=>x.id.length%3},A=S.sort(L,m,o),B=S.groups(L,m,o).flatMap(g=>g.list);
    /* 傳進來的順序不一樣，結果也要一樣（編號、名稱都相同的除外），不然每次打開都不同 */
    if(A.length!==L.length||new Set(A).size!==L.length||ids(A)!==ids(B)||A.some(x=>!L.includes(x)))bad++}ok(!bad,'每一種排法都不會少、不會重複：'+bad);
  /* 自己排：移到最前、最後、第幾個 */
  {const L=['a','b','c','d'];ok(S.move(L,'c',0).join('')==='cabd'&&S.move(L,'a',9).join('')==='bcda'&&S.move(L,'b',2).join('')==='acbd'&&S.move(L,'b',-3).join('')==='bacd'&&S.move(L,'z',1)===L&&L.join('')==='abcd','移到第幾個')}
  bad=0;for(let t=0;t<500;t++){let L=Array.from({length:1+rnd(12)},(_,i)=>'i'+i);const n=L.length;for(let k=0;k<20;k++){const id=L[rnd(n)],to=rnd(n+4)-2,o=S.move(L,id,to);if(o.length!==n||new Set(o).size!==n||o.indexOf(id)!==Math.max(0,Math.min(n-1,to))||o.filter(q=>q!==id).join()!==L.filter(q=>q!==id).join())bad++;L=o}}ok(!bad,'亂移 10000 次：只有那一個動，其他的順序不變：'+bad);
  /* 分冊：不會漏掉，順序不變，每一冊不超過上限（單獨一個就超過的除外） */
  bad=0;let lop=0;for(let t=0;t<500;t++){const L=Array.from({length:rnd(30)},(_,i)=>({i,m:rnd(5)?rnd(9):30+rnd(40)})),R=S.split(L,q=>q.m,40),sum=v=>v.reduce((a,q)=>a+q.m,0);if(R.flat().some((q,i)=>q!==L[i])||R.flat().length!==L.length||R.some(v=>!v.length||v.length>1&&sum(v)>40))bad++;
    /* 冊數最少、最大的那一冊盡量小（和一個一個試出來的最好結果比） */
    let n=0,s=1e9;for(const q of L){if(s+q.m>40){n++;s=0}s+=q.m}if(!L.length){if(R.length)lop++;continue}let B=L.map((_,i)=>sum(L.slice(0,i+1)));for(let k=1;k<n;k++)B=L.map((_,i)=>{let b=1e9;for(let j=k;j<=i;j++)b=Math.min(b,Math.max(B[j-1],sum(L.slice(j,i+1))));return b});if(R.length!==n||Math.max(...R.map(sum))>B[L.length-1]+.01)lop++}
  ok(!bad&&!lop&&S.split([],()=>1).length===0,`太大就分冊：超過或漏掉 ${bad}、沒有分平均 ${lop}`);
  ok([...KS,'沒有這種'].every(k=>S.size(10,true,k)>S.size(10,false,k)&&S.size(0,false,k)>0&&S.size(9,true,k)<S.size(10,true,k)&&S.size(0,true,k)<=S.size(0,true,'沒有這種'))&&S.split(Array(12).fill(10),n=>S.size(n,true,'fixed')).length===2,'估計一處要多大');
  /* 合成一份：目錄、每一處換新頁、圖不可以拿錯 */
  {const L=[st('a',{code:'X-1',date:'2026-12-01',unit:{br:'甲分署',grp:'第八岸巡隊',post:'甲山 <b>&"'}}),st('b',{kind:'car'}),st('c',{code:'X-3',unit:{br:'甲分署',grp:'第八岸巡隊',post:'甲山 <b>&"'}})],figs=i=>({plan:'圖'+i,...(i===1?{side:'側'}:{})}),blk=i=>[{t:'title',s:'題'+i},{t:'h',s:'一、'},{t:'list',items:['甲']},{t:'plan',alt:'圖'},...(i===1?[{t:'plan',k:'side'}]:[]),{t:'photos',s:'附件',items:[{id:'p'+i,cap:'照片'}]}],R=L.map((x,i)=>({x,blocks:blk(i),figs:figs(i),n:i})),old=J(R);
    for(const pdf of [false,true]){const {blocks:B,figs:F}=S.join(R,'彙整',pdf),T=B[1],TI=B.filter(b=>b.t==='title');
      ok(B[0].t==='title'&&B[0].at==null&&T.toc===1&&T.rows.length===3&&T.rows.every(r=>r.length===T.head.length&&r.every(c=>typeof c==='string'&&c))&&T.w.length===T.head.length&&T.al.length>=T.head.length&&T.w.reduce((a,b)=>a+b,0)===100&&T.rows.map(r=>r[1]).join()===L.map(x=>Q.nameOf(x)).join()&&(pdf?T.rows.map(r=>r[5]).join()==='@p0,@p1,@p2':!/@p/.test(J(T))),'目錄：'+J(T.rows));
      ok(TI.length===4&&TI.slice(1).every((b,i)=>b.pb===1&&b.at===i&&b.s==='題'+i)&&B.filter(b=>b.t==='h'||b.t==='photos').every(b=>b.lv===2)&&B.filter(b=>b.t==='plan').map(b=>F[b.k]).join()==='圖0,圖1,側,圖2'&&J(R)===old,'每一處從新的一頁開始、圖對得上、原本的內容沒有被改到')}
    ok(S.title([L[0]])==='無線電固定臺'&&S.title([L[1]])==='無線電車裝臺'&&S.title(L)==='無線電設備','合成一份的名稱');
    const {blocks,figs:F}=S.join(R,'彙整 <b>&"',false),im=new Map([...Object.keys(F),'p0','p1','p2'].map((k,i)=>[k,{rid:'rId'+(10+i),w:4,h:3}])),P=Object.fromEntries(D.parts({app:'a',blocks,imgs:im,media:[],foot:'頁尾',title:'題',now}).map(f=>[f.name,f.data])),X=P['word/document.xml'],bk=[...X.matchAll(/<w:bookmarkStart w:id="(\d+)" w:name="(p\d+)"\/>/g)].map(m=>m[2]);
    ok(bk.join()==='p0,p1,p2'&&(X.match(/<w:bookmarkEnd /g)||[]).length===3&&[...X.matchAll(/<w:hyperlink w:anchor="(p\d+)">/g)].map(m=>m[1]).join()==='p0,p1,p2'&&(X.match(/<w:pStyle w:val="Place"\/>(?:<w:keepNext\/>)?<w:pageBreakBefore\/>/g)||[]).length===3,'Word：目錄點了會跳到那一處，每一處換新頁');
    ok(['Title','Place','Heading1','Heading2'].every(k=>P['word/styles.xml'].includes(`w:styleId="${k}"`))&&[...X.matchAll(/<w:pStyle w:val="(\w+)"/g)].every(m=>P['word/styles.xml'].includes(`w:styleId="${m[1]}"`))&&!/<b>/.test(X)&&new Set([...X.matchAll(/<wp:docPr id="(\d+)"/g)].map(m=>m[1])).size===(X.match(/<wp:docPr /g)||[]).length,'Word：樣式都有、圖的編號不重複、角括號不會變成標籤');
    {const tag=[];let e=0;for(const m of X.replace(/<\?[\s\S]*?\?>/g,'').matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)){if(m[1]){if(tag.pop()!==m[2])e++}else if(!m[3])tag.push(m[2])}ok(!e&&!tag.length,'Word 的 XML 標籤成對')}}}
// ===== 地點的名稱（v29）：不是每一臺都在安檢所，名稱不可以變成型號，也不可以只剩「值班臺」 =====
{const u=(br,grp,post)=>({br,grp,post}),A='甲分署',B='第八岸巡隊',st=(id,un,code='',o={})=>({...RA.blank(id,'2026-12-26T00:00:00.000Z','fixed'),unit:un,code,...o});
  for(const [a,w] of [[u(A,B,'值班桌'),B+' 值班桌'],[u(A,B,'2樓通信室'),B+' 2樓通信室'],[u(A,B,'值班臺1'),B+' 值班臺1'],[u(A,B,'值班台旁'),B+' 值班台旁'],[u(A,B,'辦公大樓3F'),B+' 辦公大樓3F'],[u(A,B,'座席 2'),B+' 座席 2'],[u(A,B,'隊部'),B+' 隊部'],[u(A,'','機房（二樓）'),A+' 機房（二樓）'],
      [u(A,'第九巡防區',''),'第九巡防區'],[u(A,'勤指中心',''),'勤指中心'],[u(A,'',''),A],[u('','','值班臺'),'值班臺'],[u('','',''),''],
      [u(A,B,'甲山安檢所'),'甲山安檢所'],[u(A,B,'甲山'),'甲山'],[u(A,B,'甲山安檢所(乙水)'),'甲山安檢所(乙水)'],[u(A,B,B+'隊部'),B+'隊部'],[u(A,B,'丙角安檢所'),'丙角安檢所'],[u(A,B,'丙鼻角'),'丙鼻角'],[u(A,B,'甲山雷達臺'),'甲山雷達臺'],[u(A,B,'甲山港區'),'甲山港區'],[u(A,B,'甲山漁港'),'甲山漁港']])ok(RA.unitName(a)===w,`地點名稱：${Object.values(a).join('／')} → ${RA.unitName(a)}，要是 ${w}`);
  ok(RA.nameOf(st('a',u('','',''),'X-1'))==='X-1'&&RA.nameOf(st('a',u('','','')))==='未編號'&&RA.nameOf(st('a',u(A,'勤指中心',''),'X-1'))==='勤指中心','還沒填地點才用設備編號');
  /* 同一個地點有好幾臺才加編號，沒有編號的不加空括號 */
  {const n=RA.names([st('a',u(A,B,'甲山'),'X-1'),st('b',u(A,B,'甲山'),'X-2'),st('c',u(A,B,'甲山')),st('d',u(A,B,'乙水'),'X-4'),st('e',u('','',''),'X-5')]);ok([...n.values()].join('｜')==='甲山（X-1）｜甲山（X-2）｜甲山｜乙水｜X-5','同名的加編號：'+[...n.values()].join('｜'))}
  /* 排序：中文數字照大小，不照筆劃；臺、台一樣 */
  const S=['第八岸巡隊','第九岸巡隊','第十岸巡隊','第十一岸巡隊','第十九岸巡隊','第二十岸巡隊','第二十一岸巡隊'];ok([...S].reverse().sort(RA.cmp).join()===S.join(),'第八、第九、第十…照數字排：'+[...S].reverse().sort(RA.cmp));
  ok(['12樓','三樓','十樓','2樓'].sort(RA.cmp).join()==='2樓,三樓,十樓,12樓'&&RA.cmp('甲山台','甲山臺')===0&&['X-10','X-9','x-1'].sort(RA.cmp).join()==='x-1,X-9,X-10','樓層、臺台、編號');
  /* 分組：隊部、中心沒有安檢所的，併到分署那一組；那一隊有安檢所就自己一組 */
  const L=[st('1',u(A,'勤指中心',''),'X-3'),st('2',u(A,'第九巡防區',''),'X-2'),st('3',u(A,B,'甲山'),'X-5'),st('4',u(A,B,''),'X-4'),st('5',u(A,'第九岸巡隊','值班臺'),'X-1'),st('6',u('','','')),st('7',u('乙分署','',''),'X-9')],G=RA.group(L),show=G.map(g=>g.label+'：'+g.list.map(x=>x.id).join('')).join('｜');
  ok(show==='乙分署：7｜甲分署：521｜甲分署 › 第八岸巡隊：43｜未填單位：6'||show==='甲分署：521｜甲分署 › 第八岸巡隊：43｜乙分署：7｜未填單位：6','分組：'+show);
  const rnd=RND(29),P=[A,'乙分署',''],Q=[B,'第九岸巡隊','勤指中心',''],R=['甲山','乙水','值班臺','隊部',''];let bad=0;
  for(let t=0;t<300;t++){const X=Array.from({length:rnd(30)},(_,i)=>st('r'+i,u(P[rnd(3)],Q[rnd(4)],R[rnd(5)]),rnd(3)?'X-'+rnd(40):'')),g=RA.group(X),ids=g.flatMap(q=>q.list.map(x=>x.id)),lab=g.map(q=>q.label);
    if(ids.slice().sort().join()!==X.map(x=>x.id).sort().join()||new Set(lab).size!==lab.length||g.some(q=>!q.list.length)||lab.includes('未填單位')&&lab.indexOf('未填單位')!==lab.length-1||RA.names(X).size!==X.length||[...RA.names(X).values()].some(v=>!v||/undefined|（）/.test(v)))bad++}
  ok(!bad,'亂填的單位：每一臺都剛好出現一次、每組標題不重複、每一臺都有名稱：'+bad)}
// ===== 連續拍照（v29）：手機怎麼拿、照片要轉幾度 =====
{const D=[0,90,180,270],near8=v=>Math.round(v*100)/100;
  ok(CM.tilt(0,-9.8,180)===0&&CM.tilt(-9.8,0,0)===90&&CM.tilt(0,9.8,0)===180&&CM.tilt(9.8,0,0)===270,'直拿、頭朝左、倒著拿、頭朝右');
  ok(CM.tilt(0,0,90)===90&&CM.tilt(1,-2,270)===270&&CM.tilt(NaN,1,90)===90,'平放著拍地板、沒有數值：照上一次的');
  {const v=(a,g=9.8)=>[-g*Math.sin(a*Math.PI/180),-g*Math.cos(a*Math.PI/180)];ok(CM.tilt(...v(50),0)===0&&CM.tilt(...v(60),0)===90&&CM.tilt(...v(40),90)===90&&CM.tilt(...v(30),90)===0,'剛過 45 度先不轉，拿在中間才不會一直跳：'+[50,60].map(a=>CM.tilt(...v(a),0)));
    let bad=0;for(let a=0;a<360;a++)for(const o of D){const r=CM.tilt(...v(a),o),d=Math.abs((a-r+540)%360-180);if(!D.includes(r)||d>55||r!==o&&d>45)bad++}ok(!bad,'每一個角度都對到最近的方向：'+bad)}
  ok(CM.turn(['a','b','c','d'],2).join('')==='cadb','小圖順時針轉');
  const rnd=RND(31),N=24,pic=()=>{const o=Array(N*N).fill(100+rnd(60));for(let k=0;k<7;k++){const x=rnd(N-6),y=rnd(N-6),w=4+rnd(12),h=4+rnd(12),v=rnd(256);for(let j=y;j<Math.min(N,y+h);j++)for(let i=x;i<Math.min(N,x+w);i++)o[j*N+i]=v}return o},noise=(a,q)=>a.map(v=>v+rnd(q)-q/2),back=(a,k)=>{for(let i=0;i<(4-k)%4;i++)a=CM.turn(a,N);return a};
  {const a=pic();ok(near8(CM.like(a,a))===1&&near8(CM.like(a,a.map(v=>255-v)))===-1&&CM.like(a,Array(N*N).fill(9))===0&&back(CM.turn(a,N),1).every((v,i)=>v===a[i]),'一樣是 1、相反是 -1、全黑是 0')}
  let miss=0,wrong=0,trust=0;for(let t=0;t<400;t++){const ref=pic(),k=t%4,P=[pic(),pic()];P[k%2]=noise(back(ref,k),40);const r=CM.fit(noise(ref,40),P,N);if(r===-1)miss++;else if(r!==k*90)wrong++;if(CM.fit(ref,[pic(),pic()],N)>=0)trust++}
  ok(!wrong&&miss<8,`照片轉了幾度認得出來：認錯 ${wrong}、不敢認 ${miss}`);ok(trust<60&&CM.fit(pic(),[Array(N*N).fill(0),Array(N*N).fill(0)],N)===-1,'拍壞的（全黑）、完全不像的不採用：誤認 '+trust);
  /* 只改檔頭就把照片轉正 */
  const EX=require('./exif.js'),jpg=Buffer.from([0xff,0xd8,0xff,0xdb,0,4,1,2,0xff,0xda,0,2,7,7,7,0xff,0xd9]),C={0:1,90:6,180:3,270:8},DEG={1:0,6:90,3:180,8:270},
    ori=b=>{for(let i=2;i+4<b.length&&b[i]===0xff&&b[i+1]!==0xda;i+=2+(b[i+2]<<8|b[i+3])){if(b[i+1]!==0xe1)continue;const t=i+10,le=b[t]===0x49,g2=o=>le?b[o]|b[o+1]<<8:b[o]<<8|b[o+1],d=t+(le?g2(t+4):g2(t+6));for(let k=0;k<g2(d);k++)if(g2(d+2+k*12)===0x112)return g2(d+2+k*12+8)}return 0};
  for(const cw of [90,180,270]){const r=CM.mark(jpg,cw);ok(ori(r)===C[cw]&&Buffer.from(r).subarray(38).equals(jpg.subarray(2))&&r[0]===0xff&&r[1]===0xd8,`沒有拍攝資訊的照片：轉 ${cw} 度，內容一個位元都沒變`);
    for(const le of [true,false])for(const o of [1,3,6,8]){const src=EX.into(jpg,{le,ori:o,gps:EX.gps('N',[[24,1],[30,1],[0,100]],'E',[[121,1],[0,1],[0,100]])}),r=CM.mark(src,cw);let df=0;for(let i=0;i<src.length;i++)if(src[i]!==r[i])df++;ok(r.length===src.length&&ori(r)===C[(DEG[o]+cw)%360]&&df<=1&&JSON.stringify(GE.exif(r.subarray(6)))===JSON.stringify(GE.exif(src.subarray(6))),`原本方向 ${o}、再轉 ${cw} 度，座標還在`)}}
  ok(CM.mark(jpg,0)===jpg&&CM.mark(jpg,360)===jpg&&CM.mark(Buffer.from([0x89,0x50,0x4e,0x47,1,2,3]),90)===null&&CM.mark(EX.into(jpg,{ori:5}),90)===null&&CM.mark(EX.into(jpg,{}),90)===null,'不用轉就原封不動；不是 JPEG、鏡像、看不懂的回傳 null');
  {let bad=0;const src=EX.into(jpg,{le:true,ori:6});for(let t=0;t<3000;t++){const b=Uint8Array.from(src.subarray(0,rnd(2)?src.length:2+rnd(src.length)));for(let k=0;k<1+rnd(6);k++)b[2+rnd(Math.max(1,b.length-2))]=rnd(256);try{const r=CM.mark(b,90);if(r&&(r.length<b.length||r.length>b.length+36))bad++}catch(e){bad++}}ok(!bad,'壞掉的檔案不會當掉：'+bad)}
  /* 標註跟著照片轉 */
  {const a={t:'arrow',c:1,z:2,p:[[10,20],[300,150]]},W=400,H=200;let q=a,w=W,h=H;const one=MK.turn(a,H);for(let i=0;i<4;i++){q=MK.turn(q,h);[w,h]=[h,w]}ok(JSON.stringify(one.p)==='[[180,10],[50,300]]'&&one.t==='arrow'&&one.c===1&&JSON.stringify(q)===JSON.stringify(a)&&a.p[0][0]===10,'標註轉四次回到原位，原本的沒有被改到')}}
(async()=>{
  const {isDeepStrictEqual:same}=require('util');
  const J={app:'mw-measure',v:3,s:'引號" 反斜線\\ 結尾\\',projects:[{id:'p',photos:['a'],note:'}{][,:"\\'}],photos:{a:'data:image/jpeg;base64,'+'A/+'.repeat(120),'b"\\':'x\\\\"',c:''},edits:{a:{v:1,m:[{s:'\\"}'},[1,[2]]]}},settings:{logo:null,n:-1.5e3,t:true,e:{},f:[]}};
  const run=async(t,cut)=>{const o={};let i=0;await BK.read(async()=>{if(i>=t.length)return null;const n=cut(),r=t.slice(i,i+n);i+=n;return r},async(sec,k,raw)=>{await null;if(sec)(o[sec]=o[sec]||{})[k]=JSON.parse(raw);else o[k]=JSON.parse(raw)});return o};
  const T=[JSON.stringify(J),JSON.stringify(J,null,2),'\ufeff'+JSON.stringify({...J,photos:undefined,edits:undefined,at:'x',photos2:1})];let bad=0;const rnd=RND(3);
  for(const t of T){const want=JSON.parse(t.replace(/^\ufeff/,''));for(const c of [1,2,3,7,64,1e6])if(!same(await run(t,()=>c),want))bad++;for(let k=0;k<60;k++)if(!same(await run(t,()=>1+rnd(40)),want))bad++}
  ok(bad===0,'備份分段讀：切成任何大小，結果都和整份解析一樣');
  /* 舊格式：照片寫在設定前面；photos 不是物件的怪檔案當成一般欄位 */
  ok(same(await run('{"photos":{"a":"1"},"app":"mw-measure","projects":[]}',()=>5),{photos:{a:'1'},app:'mw-measure',projects:[]})&&same(await run('{"photos":null,"edits":[1,{"x":2}]}',()=>4),{photos:null,edits:[1,{x:2}]})&&same(await run('{"photos":{}}',()=>3),{}),'舊格式的欄位順序、空的照片段');
  let miss=0;for(const t of T.slice(0,2))for(let k=0;k<t.length;k+=k<t.length-30?11:1){try{await run(t.slice(0,k),()=>17);miss++}catch(e){}}ok(miss===0,'傳到一半斷掉的檔案一定會報錯，不會當成完整的');
  let j=0;for(const t of ['','[]','abc','{"a" 1}','{a:1}'])try{await run(t,()=>9)}catch(e){j++}ok(j===5,'不是備份檔：報錯');
  /* PDF 斷行：數字、英文字不可以從中間拆開（「2.8 小時」拆成「2.」「8 小時」會看錯）、標點和空格不放行首、左括號不放行尾、一個字都不能少 */
  const LN=new Function(html.slice(html.indexOf('function lines(x,s,w)'),html.indexOf('\nfunction sheet('))+';return lines')();
  {const g={measureText:t=>({width:[...t].reduce((a,c)=>a+(c.codePointAt(0)>255?2:1),0)})},rnd=RND(9),AB=[...'字中約撐，。）（「01234567890123./- mAWr𠮷'],E={cut:0,head:0,tail:0,sp:0,wide:0,lost:0};
    for(let t=0;t<4000;t++){const s=Array.from({length:5+rnd(70)},()=>AB[rnd(AB.length)]).join(''),w=14+rnd(30),L=LN(g,s,w);if(L.join('')!==s)E.lost++;L.forEach((l,i)=>{if(g.measureText(l).width>w+2)E.wide++;if(!i)return;const p=L[i-1];/* 整行都是數字，沒有別的地方可以斷，才准標點在行首 */if(/^[，。）]/.test(l)&&!/^(?:[\w./-]+|.)[，。）]*$/u.test(p))E.head++;if(/[^（「][（「]+$/.test(p))E.tail++;if(/^ [^，。）]/.test(l)&&!/ $/.test(p))E.sp++;if(/^[\w./-]/.test(l)&&/[^\w./-].*[\w./-]$/.test(p))E.cut++})}
    ok(Object.values(E).every(v=>!v),'PDF 斷行：'+JSON.stringify(E));ok(LN(g,'電池組約撐 2.8 小時',13).join('｜')==='電池組約撐 ｜2.8 小時'&&LN(g,'一二（三四）。',12).join('｜')==='一二（三｜四）。'&&LN(g,'12345678901234567',10).join('｜')==='1234567890｜1234567'&&LN(g,'© Airbus Defence and Space GmbH',15).join('｜')==='© Airbus ｜Defence and ｜Space GmbH'&&LN(g,'乙水安檢所（主機：值班桌下）',13).join('｜')==='乙水安檢所｜（主機：值班｜桌下）'&&LN(g,'a\n\nb',9).length===3,'PDF 斷行：數字整個移到下一行、太長的數字才拆：'+LN(g,'電池組約撐 2.8 小時',13))}
  /* PDF 報告換頁：用假的畫布只記「在哪裡寫了什麼字」，掃一千種長短組合。標題、表頭不可以落單在頁尾，字不可以超出版面 */
  {const a=html.indexOf('async function repPDF('),b=html.indexOf('async function stReport()',a);ok(a>0&&b>a,'找得到 PDF 報告的排版函式');let cur=[],pages=[];
    const cx=()=>({font:'',measureText(t){let w=0;for(const c of String(t))w+=c.charCodeAt(0)>255?21:11.5;return {width:w}},fillText(t,x,y){cur.push([String(t),y])},drawImage(){cur.push(['圖',0])},fillRect(){},strokeRect(){}});
    let shots=[],heavy=0,scale=[];const env={PW:1240,PH:1754,INK:'',MUTED:'',CF:()=>'',busy(){},document:{createElement:()=>({getContext:cx})},lines:LN,FIT:FT,flat:async c=>({u:new Uint8Array(heavy||1000),t:'PNG',w:c.width,h:c.height}),
      repPhotos:async(L,room,kind,put)=>{for(const [i,q] of L.entries())await put(q,q.id%4?{u:new Uint8Array(9),w:q.id%3?4:3,h:q.id%3?3:4}:null,i);return {bad:0,px:1600,room}},newPage:k=>{pages.push(cur=[]);scale.push(k);return [{},cx()]},window:{jspdf:{jsPDF:function(){let n=1,at=1;shots=[];return {setProperties(){},addPage(){at=++n},setPage(k){at=k},addImage(u,t,x,y,w,h,id){if(id!=null)shots.push({id,at,x,y,w,h,u})},output:()=>0}}}}};
    const pdf=new Function(...Object.keys(env),'"use strict";'+html.slice(a,b)+';return repPDF')(...Object.values(env)),rnd=RND(5),rep=(n,f)=>Array.from({length:n},f),E={h:0,hd:0,out:0,none:0,ph:0},
      fig=(W,H)=>({size:(w,h)=>{const k=Math.min(w/W,h/H);return [Math.round(W*k),Math.round(H*k)]},draw:async(width,height)=>({width,height})}),FG={plan:fig(1700,1300),tall:fig(700,2600),flat:fig(3000,900)};
    for(let t=0;t<1000;t++){const bl=[{t:'title',s:'題'}];rep(1+rnd(5),()=>{bl.push({t:'h',s:'標題'});const k=rnd(5);if(k===0)bl.push({t:'p',s:'段'.repeat(1+rnd(600))});else if(k===1)bl.push({t:'list',items:rep(1+rnd(9),()=>'項'.repeat(1+rnd(90)))});else if(k===2)bl.push([{t:'plan'},{t:'plan',k:'tall',h:23},{t:'plan',k:'flat'}][rnd(3)]);
        else bl.push({t:'table',w:[20,20,20,40],al:'llrl',head:['甲','乙','丙','表頭'],rows:rep(1+rnd(24),()=>['a','b','c',rep(1+rnd(rnd(5)?4:70),()=>'字').join('\n')])})});if(rnd(3)===0)bl.push({t:'photos',s:'附件',items:rep(1+rnd(19),(_,i)=>({id:i,cap:'照片'+i,geo:rnd(2)?'東經':''}))});
      const L=bl.flatMap(b=>b.t==='photos'?b.items:[]);pages=[];await pdf('x',bl,FG,L,'頁尾');
      /* 照片是最後才放上去的：要在寫著它的說明的那一頁、說明的正上方，讀不到的也要有一格 */
      const K=1240/595.28;if(shots.length!==L.length||shots.some((s,i)=>{const v=(pages[s.at-1]||[]).find(v=>v[0]===L[i].cap),b=v&&v[1]-(s.y+s.h)*K;return s.id!==L[i].id||!v||b<31||b>232||s.y*K<110||s.x*K<110||(s.x+s.w)*K>1131}))E.ph++;
      for(const p of pages){const q=p.filter(v=>!v[0].startsWith('頁尾')),z=q[q.length-1];if(!z)E.none++;else if(z[0]==='標題')E.h++;else if(z[0]==='表頭')E.hd++;if(q.some(v=>v[1]>1616))E.out++}}
    pages=[];await pdf('x',[{t:'title',s:'題'},{t:'plan',k:'沒有這張'},{t:'p',s:'後面'}],FG,[],'頁尾');ok(pages.length===1&&!pages[0].some(v=>v[0]==='圖')&&pages[0].some(v=>v[0]==='後面'),'報告裡少了一張圖：略過那張，其他照印');
    ok(!E.h&&!E.hd&&!E.out&&!E.none&&!E.ph,`PDF 換頁：標題落單 ${E.h}、表頭落單 ${E.hd}、超出版面 ${E.out}、空白頁 ${E.none}、照片放錯位置 ${E.ph}`);
    /* 頁數很多：文字頁先降解析度，剩下的空間才給照片；照片至少留得到長邊 800 的大小（一半以上給照片時除外） */
    const many=async(n,kb,ph)=>{heavy=kb*1e3;scale=[];pages=[];const bl=[{t:'title',s:'題'},...rep(n-1,(_,i)=>({t:'title',s:'題',pb:1,at:i})),...(ph?[{t:'photos',s:'附件',items:rep(ph,(_,i)=>({id:i,cap:'照片'+i}))}]:[])],L=bl.flatMap(b=>b.items||[]),r=await pdf('x',bl,{},L,'頁尾');return {r,k:[...new Set(scale)].join(),pages:pages.length}};
    const a1=await many(9,100,0),a2=await many(40,300,0),a3=await many(20,250,100);ok(a1.k==='2'&&a1.r.room>8e6&&a1.r.room<8.1e6&&a2.k==='2,1.5,1'&&a3.k==='2,1.5,1','文字頁太多才降解析度：'+[a1,a2,a3].map(q=>q.k+'／'+Math.round(q.r.room/1e3)));heavy=0}
  /* 合成一份的 PDF：每一處從新的一頁開始，目錄寫的頁次就是真的那一頁 */
  {const a=html.indexOf('async function repPDF('),b=html.indexOf('async function stReport()',a);let pages=[];const rnd=RND(17);
    const cx=pg=>({font:'',measureText(t){let w=0;for(const c of String(t))w+=c.charCodeAt(0)>255?21:11.5;return {width:w}},fillText(t,x,y){pg.push([String(t),y,x])},drawImage(){pg.push(['圖',0])},fillRect(){},strokeRect(){}});
    const env={PW:1240,PH:1754,INK:'',MUTED:'',CF:()=>'',busy(){},document:{createElement:()=>({getContext:()=>cx([])})},lines:LN,FIT:FT,flat:async()=>({u:new Uint8Array(9),t:'PNG'}),repPhotos:async()=>({bad:0,px:1600}),newPage:()=>{const pg=[];pages.push(pg);return [{},cx(pg)]},window:{jspdf:{jsPDF:function(){return {setProperties(){},addPage(){},addImage(){},output:()=>0}}}}},pdf=new Function(...Object.keys(env),'"use strict";'+html.slice(a,b)+';return repPDF')(...Object.values(env));
    let bad=0,far=0;for(let t=0;t<120;t++){const n=2+rnd(t%10?8:60),B=[{t:'title',s:'彙整'},{t:'table',toc:1,w:[8,36,20,16,10,10],al:'clcccc',head:['項次','地點','設備編號','會勘日期','照片','頁次'],rows:Array.from({length:n},(_,i)=>[String(i+1),'處'+i,'—','未填','—','@p'+i])}];
      for(let i=0;i<n;i++){B.push({t:'title',s:'【處'+i+'】',pb:1,at:i});for(let k=rnd(6);k>=0;k--)B.push(rnd(2)?{t:'p',s:'段'.repeat(1+rnd(900))}:{t:'h',s:'標題',lv:2},{t:'p',s:'字'})}
      pages=[];await pdf('x',B,{},[],'頁尾');const at=i=>pages.findIndex(p=>p.some(v=>v[0]==='【處'+i+'】'));
      for(let i=0;i<n;i++){const k=at(i),p=pages[k];if(k<1||p.find(v=>!v[0].startsWith('頁尾'))[0]!=='【處'+i+'】')bad++;const c=pages.slice(0,k).find(q=>q.some(v=>v[0]==='處'+i)),r=c&&c.find(v=>v[0]==='處'+i);if(!r||!c.some(v=>v[0]===String(k+1)&&Math.abs(v[1]-r[1])<3&&v[2]>1000))far++}
      if(pages.some(p=>p.some(v=>/@p/.test(v[0]))))far++}
    ok(!bad&&!far,`PDF 合成一份：沒有從新的一頁開始 ${bad}、目錄頁次不對 ${far}`)}
  /* ---------- 報告壓在 9 MB 以內 ----------
   * 假的編碼器：每張照片細節不一樣，實際大小和估計的差很多（手機的編碼器和我們量的也不同），總和還是不可以超過 */
  {const rnd=RND(77),enc=(q,k)=>{const [px,Q]=FT.STEP[k];return q.small&&!k?q.n:Math.max(600,Math.round(q.det*(px/1600)**1.6*(Q/.8)**1.3*(1+((q.j*7+k*13)%9-4)/30)))},E={over:0,waste:0,blur:0,spread:0,slow:0};let runs=0;
    ok(FT.STEP.every((b,k)=>{const a=FT.STEP[k-1];return !a||b[0]<=a[0]&&b[1]<=a[1]&&(b[0]<a[0]||b[1]<a[1])})&&FT.STEP[0][0]===1600&&FT.STEP[FT.STEP.length-1][0]===40,'每一級都比上一級小');
    for(let t=0;t<500;t++){const P=Array.from({length:1+rnd(t%6?50:420)},(_,j)=>{const det=5e4+rnd(100)*7e3,small=!rnd(5);return {j,det,small,n:Math.round(small?det*(.4+rnd(5)/10):det/.62*(.7+rnd(8)/10))}}),room=Math.max(P.length*8e3,t%4?9e6:2e5+rnd(80)*1e5),e=P.map(q=>FT.full(q.n,q.small?{w:900,h:1200}:{w:2048,h:1536})),A=FT.share(e,room),all=P.reduce((a,q)=>a+enc(q,0),0);let used=0,k=0;const px=[];
      for(const q of P){let tries=0;const o=await FT.pick(A.cap(),k,async n=>{tries++;return {length:enc(q,n)}});k=o.k;A.used(o.u.length);used+=o.u.length;px.push(FT.STEP[k][0]);runs+=tries;if(tries>10)E.slow++}
      if(used>room+1)E.over++;if(all*1.8<room&&px.some(v=>v<1600))E.blur++;if(all>room*1.5&&P.length>5&&used<room*.7)E.waste++;/* 同一份裡的照片要差不多清楚（最大、最小的 5% 不算），前半和後半也要一樣 */const avg=v=>v.reduce((a,b)=>a+b,0)/v.length,h=px.length>>1,o=[...px].sort((a,b)=>a-b),c=px.length*.05|0;if(P.length>5&&o[o.length-1-c]>o[c]*2.6||P.length>60&&Math.abs(avg(px.slice(0,h))/avg(px.slice(h))-1)>.12)E.spread++}
    ok(Object.values(E).every(v=>!v),'照片分空間：'+JSON.stringify(E));
    ok(FT.say(8.94e6,1000)==='檔案 8.9 MB，照片縮成長邊 1000 左右（App 裡的照片不變）'&&FT.say(2e5,1600)==='檔案 0.2 MB'&&FT.say(9,1e9)==='檔案 0.1 MB'&&FT.say(9e6,800,true).startsWith('最大的 9.0 MB')&&/12\.0 MB.*分開匯出/.test(FT.say(1.2e7,300)),'匯出後的說明');
    /* 真正的 repPhotos：讀不到的要留一格、順序不變、中途可以取消 */
    const a=html.indexOf('async function repPhotos('),b=html.indexOf('async function repDocx(',a);ok(a>0&&b>a,'找得到放照片的函式');let P={},stop=1e9,said=[];
    const env={FIT:FT,store:{get:async k=>{const q=P[k.slice(6)];return q&&'data:image/jpeg;base64,'+q.id+'|'+'A'.repeat(Math.round(q.n/.75))}},DOCX:{jpgSize:u=>u.z},loadImg:async d=>{const q=P[d.slice(23).split('|')[0]];if(q.broken)throw new Error('圖片讀取失敗');return q},shrink:(q,px,Q)=>({q,px,Q}),
      projects:[],wmOf:()=>'',dataURLtoU8:d=>{if(typeof d==='string'){const q=P[d.slice(23).split('|')[0]];return {length:q.n,z:q.broken?null:q.small?{w:900,h:1200}:{w:2048,h:1536}}}const k=FT.STEP.findIndex(v=>v.join()===[d.px,d.Q].join());return {length:enc({...d.q,small:0},k),z:{w:d.px,h:d.px*.75}}},busy(on,msg){said.push(msg);if(said.length>stop)throw Object.assign(new Error('已取消'),{stop:true})}},rp=new Function(...Object.keys(env),'"use strict";'+html.slice(a,b)+';return repPhotos')(...Object.values(env));
    const go=async(n,room)=>{P={};const L=Array.from({length:n},(_,j)=>{const id='p'+j,det=5e4+rnd(100)*7e3,small=!rnd(5);if(rnd(9))P[id]={id,j,det,small,broken:!rnd(12),n:Math.round(small?det*.6:det/.62)};return {id}}),out=[];said=[];const r=await rp(L,room,'Word',async(q,o,i)=>{out.push([q.id,o,i])});return {L,out,r,sum:out.reduce((a,o)=>a+(o[1]?o[1].u.length:0),0)}};
    let bad=0;for(let t=0;t<60;t++){const room=t%3?9e6:1e6+rnd(50)*1e5,q=await go(1+rnd(t%5?40:200),room);if(q.sum>Math.max(room,q.L.length*8e3)+1||q.out.length!==q.L.length||q.out.some((o,i)=>o[2]!==i||o[0]!==q.L[i].id||(!o[1])!==(!P[o[0]]||P[o[0]].broken)||o[1]&&!(o[1].w>0&&o[1].h>0))||q.r.bad!==q.out.filter(o=>!o[1]).length)bad++}ok(!bad,'放照片：總和不超過、順序不變、讀不到的留一格：'+bad);
    const few=await go(3,9e6);ok(few.r.px===1600&&said.length===6,'照片少：不縮');stop=9;let e='';try{await go(8,9e6)}catch(x){e=x.stop}ok(e===true,'做到一半可以取消（不可以當成照片讀不到）');stop=1e9;
    const lots=await go(3000,9e6);ok(lots.sum<=3000*8e3&&lots.r.px<400,'照片多到放不下：還是做得完，每張至少留得到 8 KB 的空間')}
  /* 調色盤 PNG：自己解開來和原圖比 */
  {const zl=require('zlib'),a=html.indexOf('const CRC_T='),b=html.indexOf('/* ================= 採光罩 v3',a),{png8}=new Function('"use strict";'+html.slice(a,b)+';return {png8}')(),rnd=RND(23);
    const crc=u=>{let c=~0;for(const v of u){c^=v;for(let k=0;k<8;k++)c=c&1?c>>>1^0xEDB88320:c>>>1}return ~c>>>0},
      dec=u=>{const v=Buffer.from(u),C={};let o=8,good=v.subarray(0,8).toString('latin1')==='\x89PNG\r\n\x1a\n';while(o<v.length){const n=v.readUInt32BE(o),t=v.toString('latin1',o+4,o+8);if(v.readUInt32BE(o+8+n)!==crc(v.subarray(o+4,o+8+n)))good=false;C[t]=v.subarray(o+8,o+8+n);o+=n+12}
        const W=C.IHDR.readUInt32BE(0),H=C.IHDR.readUInt32BE(4),bit=C.IHDR[8],L=Math.ceil(W*bit/8)+1,z=zl.inflateSync(C.IDAT),px=new Uint8Array(W*H*3);if(z.length!==L*H||C.IHDR[9]!==3||!C.IEND||o!==v.length)good=false;
        for(let y=0;y<H;y++){if(z[y*L])good=false;for(let x=0;x<W;x++){const i=bit===8?z[y*L+1+x]:x%2?z[y*L+1+(x>>1)]&15:z[y*L+1+(x>>1)]>>4;if(i*3+2>=C.PLTE.length)good=false;px.set(C.PLTE.subarray(i*3,i*3+3),(y*W+x)*3)}}return {W,H,bit,px,good,n:C.PLTE.length/3}},
      run=async(W,H,f)=>{const p=new Uint8ClampedArray(W*H*4).fill(255);let read=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)p.set(f(x,y),(y*W+x)*4);const d=dec(await png8(W,H,(y,n)=>{read=Math.max(read,n);return p.slice(y*W*4,(y+n)*W*4)}));let max=0,sum=0;for(let i=0;i<W*H;i++)for(let c=0;c<3;c++){const e=Math.abs(p[i*4+c]-d.px[i*3+c]);sum+=e;if(e>max)max=e}return {...d,max,avg:sum/W/H/3,read,ok:d.good&&d.W===W&&d.H===H}};
    const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t)),ink=[29,36,51],paper=[255,255,255];
    const tx=await run(203,297,(x,y)=>y<20?[237,240,243]:x%9<4&&y%13<8?mix(ink,paper,rnd(3)?0:rnd(11)/10):paper);ok(tx.ok&&tx.bit===4&&tx.max<=20&&tx.px[(30*203+8)*3]===255&&Math.abs(tx.px[0]-237)<=6&&tx.read<=256,'文字頁：16 色，白的是全白、淡淡的底色還在：'+[tx.bit,tx.n,tx.max]);
    const F=Array.from({length:40},()=>[rnd(256),rnd(256),rnd(256)]),fg=await run(400,301,(x,y)=>F[(x>>5)+13*(y>>6)&31]);ok(fg.ok&&fg.bit===8&&fg.max<=7,'彩色的圖：256 色：'+[fg.bit,fg.n,fg.max]);
    const one=await run(1,1,()=>paper),two=await run(3,257,(x,y)=>y===256?ink:paper);ok(one.ok&&one.max===0&&two.ok&&two.max===0,'一個點、最後一塊只有一列也對');const nz=await run(120,90,()=>[rnd(256),rnd(256),rnd(256)]);ok(nz.ok&&nz.avg<24,'顏色很多：找最像的：'+nz.avg);
    let e='';try{await run(9,9,()=>[0,0,0,0])}catch(x){e=x.message}ok(/記憶體不足/.test(e),'畫布沒有畫出來：報錯，不可以交出空白頁');
    /* 頁面 → 檔案：這支手機做得出 PNG 才用，不行就 JPEG；每一種結果都要把畫布放掉，記憶體不夠要報錯 */
    const src=html.match(/const jpegOf=.*\n/)[0]+html.slice(html.indexOf('let pngOK=null;'),html.indexOf('/* 報告裡的照片：'));
    const mk=(o={})=>{let n=0;const cv=(px,url='data:image/jpeg;base64,QUJD')=>({width:px,height:px,toDataURL:()=>url,getContext:()=>({drawImage(im){this.im=im},getImageData(x,y,w,h){return {data:o.bad?new Uint8ClampedArray(w*h*4).fill(9):this.im?this.im.px:new Uint8ClampedArray(w*h*4).fill(255)}}})});
      const env={png8:async(W,H,r)=>{n++;if(o.none)throw new Error('沒有 CompressionStream');const u=new Uint8Array(3);u.px=Uint8ClampedArray.from(r(0,H));last=u;return u},loadImg:async()=>({width:128,px:last.px}),document:{createElement:()=>cv(1)},btoa:()=>'',dataURLtoU8:d=>Buffer.from(d.split(',')[1],'base64')};let last;
      return {cv,n:()=>n,flat:new Function(...Object.keys(env),'"use strict";'+src+';return flat')(...Object.values(env))}};
    const A=mk(),c1=A.cv(8),c2=A.cv(6),r1=await A.flat(c1),r2=await A.flat(c2);ok(r1.t==='PNG'&&r1.ext==='png'&&r1.w===8&&r2.h===6&&!c1.width&&!c2.height&&A.n()===3,'頁面存成 PNG：只試一次、畫布放掉：'+[r1.t,r1.w,r2.h,c1.width,A.n()]);
    for(const o of [{none:1},{bad:1}]){const B=mk(o),c=B.cv(8),r=await B.flat(c);ok(r.t==='JPEG'&&r.ext==='jpg'&&r.u.length===3&&r.w===8&&!c.width,(o.none?'沒有 CompressionStream':'試做的 PNG 讀回來不對')+'：改用 JPEG：'+[r.t,r.u.length,c.width]);
      const z=B.cv(8,'data:,');let m='';try{await B.flat(z)}catch(x){m=x.message}ok(/記憶體不足/.test(m)&&!z.width,'JPEG 是空的：報錯，畫布一樣放掉：'+m)}}
// ===== 整理資料（v34）：空著的原因、重複、合成一臺、移到船臺、沒填、用詞、問題合併 =====
{const {RADIO:Q,KIT:K,CAR:C,BOAT:B,STAT:Z0,ISS:I,TIDY:T,RIN:N,PHO:H}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js','list.js','tidy.js']),now='2026-12-28T00:00:00.000Z',J=JSON.stringify,KS=Object.keys(Q.KIND),
    mk=(id,k='fixed',o={},u)=>{const x=Q.blank(id,'2026-12-01T00:00:00.000Z',k);x.code=id.toUpperCase();if(u)x.unit={br:'',grp:'',post:'',...u};for(const [p,v] of Object.entries(o))Q.put(x,p,v);return x},fixN=x=>J({...x,updated:0,created:0});
  /* ---------- 空著的原因 ---------- */
  {const x=mk('a','fixed',{sn:'S1','sv.host':'機櫃內'}),y=Q.cleanStation({...x,na:{sn:'none','sv.panel':'ask','sv.ant':'亂寫','不存在':'none',__proto__:{addr:'none'},'boat.gps':'skip',addr:'skip',freqs:'ask','geo.lat':'skip'}},'a');
    ok(J(y.na)===J({addr:'skip','sv.panel':'ask','geo.lat':'skip',freqs:'ask'})||J(Object.entries(y.na).sort())===J(Object.entries({addr:'skip','sv.panel':'ask','geo.lat':'skip',freqs:'ask'}).sort()),'標記：填了的、不認得的欄位、亂寫的原因都不收：'+J(y.na));
    ok(Q.cleanStation({...x,na:'壞掉'},'a').na.constructor===Object&&!Object.keys(Q.cleanStation({...x,na:[1,2]},'a').na).length,'標記的格式壞掉：當成沒有');
    Q.naSet(y,'sv.feed','none');ok(Q.naOf(y,'sv.feed')==='none'&&Q.naText(y,'sv.feed')==='沒有資料','標記');y.sv.feed='重拉';ok(Q.naOf(y,'sv.feed')==='','填了就不算標記');Q.naTidy(y);ok(!('sv.feed' in y.na),'填了之後標記拿掉');
    const c=Q.copyStation(y,'b','NEW',now);ok(J(Object.values(c.na))===J(Object.values(c.na).filter(v=>v==='skip'))&&c.na.addr==='skip','複製設備：只有「不必要」跟著過去：'+J(c.na));
    const z=mk('z'),g=Q.progress(z);for(const s of Q.stepsOf(z))for(const f of s.f)Q.naSet(z,f.p,'skip');const h=Q.progress(z);ok(g.n===0&&h.n===h.all&&h.got===0,'全部標「不必要」＝看過了，但不算有會勘內容：'+J(h));
    for(const s of Q.stepsOf(z))for(const f of s.f)Q.naSet(z,f.p,'ask');ok(Q.progress(z).n===0,'「沒有資訊」還要再問，不算完成')}
  {const a=Q.cleanCfg({units:[],nd:['a|b','a|b','壞|掉',5,'a|b|c'],pg:{'own:甲':{to:'own:乙',t:'x',u:now},__proto__:{to:'x'},'':{to:'x'},'host-bad':'亂寫','own:丙':{to:5,t:null,u:'亂寫'}}});ok(J(a.nd)==='["a|b"]'&&J(Object.keys(a.pg))===J(['own:甲','own:丙'])&&Object.values(a.pg).every(q=>['to','t','u'].every(k=>typeof q[k]==='string'))&&a.pg['own:丙'].u==='','設定檔的清洗：'+J(a));
    const m=Q.mergeCfg({units:[],nd:['a|b'],pg:{x:{to:'y',t:'',u:'2026-01-02'},z:{to:'',t:'新',u:'2026-01-05'}}},{units:[{br:'甲'}],nd:['c|d'],pg:{x:{to:'',t:'',u:'2026-01-03'},z:{to:'q',t:'舊',u:'2026-01-04'}}});ok(J(m.nd)==='["a|b","c|d"]'&&m.pg.x.to===''&&m.pg.z.t==='新'&&m.units.length===1,'兩支手機的設定合起來：比較新的為準')}
  /* 報告：四種設備每一格都標，印出標的字、不可以出現怪字；標「不必要」的天線不畫、不算線長 */
  {const {REPORT:P}=radPure(['kit.js','mob.js','car.js','boat.js','site.js']),bad=[];for(const k of KS)for(const v of ['none','ask','skip'])for(const t of k==='car'?Object.keys(C.T):k==='boat'?Object.keys(B.T):['']){const x=mk('a',k);if(t)x[k].type=t;for(const s of Q.stepsOf(x))for(const f of s.f)if(!Q.filled(x,f.p))Q.naSet(x,f.p,v);
      const M={car:C,boat:B}[k];const txt=J(M?M.report(x,[]):k==='fixed'?P.build(x,null,[]):[])+(M?J([M.missing(x),M.cables(x),M.bom&&M.bom(x)]):'');if(/Infinity|undefined|NaN|\[object/.test(txt))bad.push(k+t+v);if(k!=='site'&&!txt.includes(Q.NAV[v]))bad.push(k+t+v+'沒有印');if(M&&v==='skip'&&M.cables(x).some(c=>/GPS|WiFi/.test(c.n)))bad.push(k+t+'不必要的還在線材裡')}ok(!bad.length,'四種設備的報告都認得標記：'+bad.slice(0,4))}
  /* ---------- 每一欄 ---------- */
  for(const k of KS){const L=T.fields(k),P=L.map(f=>f.p),skip=new Set(['code','note','sv.note','sv.who','geo.lng',...(k==='boat'?['boat.was']:[]),...(k==='site'?['site.tx','site.duty','site.hrs','site.tw.k','site.tw.h','site.tw.base','site.tw.run','site.tw.sep']/* 鐵塔、不斷電的估算在自己的分頁，沒填會用預設值 */:[])]),FX=[...Q.BASE,...Object.keys(Q.KIND[k].F)];ok(new Set(P).size===P.length&&new Set(L.map(f=>f.l)).size===L.length&&P.every(p=>p==='freqs'||p in Q.F)&&L.every(f=>f.l&&!/undefined/.test(f.l)),k+'：欄位不重複、名稱不重複');
    /* 固定臺、站臺的每一格都要在清單裡；車、船用不到的（天線廠牌…）畫面上本來就沒有 */
    const miss=FX.filter(p=>!P.includes(p)&&!skip.has(p)&&(k==='fixed'||p.startsWith(k+'.')));ok(!miss.length,k+'：沒有漏掉的欄位：'+miss);
    ok(L.every(f=>['s','t','n','d','k','open'].includes(T.how(f.p))),k+'：每一欄都知道怎麼填')}
  {const x=mk('a'),f=T.field('fixed','sv.date');ok(T.set(x,'sv.date','2026-12-20','',now).x.sv.date==='2026-12-20'&&x.sv.date===''&&f.l==='會勘日期','填一格：不改原本的');let r=T.set(x,'sn','','skip',now).x;ok(r.na.sn==='skip'&&T.gaps([x,r],'sn').no.length===1&&T.gaps([x,r],'sn').skip[0]===r,'標原因');{const a=T.set(x,'sn','','ask',now).x,z=T.set(x,'sn','','none',now).x,g=T.gaps([x,a,z,T.set(x,'sn','S1','',now).x],'sn');ok(J([g.no,g.ask,g.none,g.skip,g.got].map(L=>L.length))==='[1,1,1,0,1]'&&g.ask[0]===a&&g.none[0]===z,'標了原因的分開算，不可以算成填好')}r=T.set(r,'sn','S9','',now).x;ok(r.sn==='S9'&&!('sn' in r.na),'填了就拿掉標記');r=T.set(T.set(x,'sn','','ask',now).x,'sn','','',now).x;ok(!Object.keys(r.na).length,'改回空的：標記也拿掉');ok(T.set(x,'bat.vNom','一二','',now).err,'填錯會說');
    const c=T.set(mk('c','car',{'car.type':'sedan','car.host':'後車廂右側'}),'car.type','truck','',now).x;ok(c.car.type==='truck'&&c.car.host==='','換車種：那個位置沒有了就清掉');ok(T.options(mk('b','boat'),T.field('boat','boat.type')).length===4&&T.options(x,T.field('fixed','fdr.type')).some(o=>o[0]==='1/2')&&!T.options(x,T.field('fixed','geo.lat')).length,'可以選的')}
  /* ---------- 重複 ---------- */
  {const u=(grp,post,br='')=>({br,grp,post}),L=[['a','第九岸巡隊','甲山安檢所'],['b','第9岸巡隊','甲山'],['c','第九岸巡隊','乙水安檢所'],['d','第九岸巡隊','東甲山安檢所'],['e','第十九岸巡隊','第一港安檢所'],['f','第十九岸巡隊','第二港安檢所'],['g','第二十岸巡隊',''],['h','第二十岸巡隊','值班臺'],['i','第二十一岸巡隊','值班臺'],['j','第二十一岸巡隊','二樓機房'],['k','',''],['l','',''],['m','第九岸巡隊','甲山 安檢站'],['n','第十一岸巡隊','丁溪台'],['o','第十一岸巡隊','丁溪臺'],['p','第八岸巡隊','第八岸巡隊戊灣所'],['q','第八岸巡隊','戊灣安檢所']].map(([id,g,p])=>mk(id,'fixed',{},u(g,p)));
    const g=T.dups(L).map(q=>q.map(x=>x.id).join('')).join();ok(g==='abm,gh,no,pq','同一個地方的不同寫法找得到；左右、第一第二、沒填單位的不會湊在一起：'+g);
    const d=T.dups(L)[0];ok(!T.dups(d,T.pairs(d)).length&&T.dups(d,[T.pairs(d)[0]]).length===1,'說過不是重複的就不再出現；又多一筆才再問');
    const V=[mk('v1','car',{'car.plate':'abc-1234'},u('甲','')),mk('v2','car',{'car.plate':'ABC 1234'},u('乙','')),mk('v3','car',{'car.plate':'KKK-1'},u('甲','')),mk('v4','car',{},u('甲','')),mk('s1','boat',{'boat.no':'PP-0003'},u('丙','')),mk('s2','boat',{'boat.no':'PP0003艇'},u('丁','')),mk('s3','boat',{'boat.no':'PP-0004'},u('丙','')),mk('t1','site',{'site.name':'大崗中繼站'}),mk('t2','site',{'site.name':'大崗'})];
    const ids=L=>T.dups(L).map(q=>q.map(x=>x.id).join('')).join();
    ok(ids(V)==='v1v2,s1s2,t1t2'&&!T.canJoin('site')&&T.canJoin('car'),'車看車牌、船看船名、站臺看站名：'+ids(V));
    const v5=mk('v5','car',{},u('甲',''));ok(ids([V[0],V[3]])==='v1v4'&&ids([V[0],V[2],V[3],v5])==='v4v5','還沒填車牌的：同單位只有一個車牌就一起問，有兩個以上只跟沒填的比');
    {const r=RND(35),P=['','','KAA-0001','KAA-0002','kaa 0001'],nk=x=>x.car.plate.toLowerCase().replace(/[^a-z0-9]/g,'');let bad=0,n=0;for(let t=0;t<500;t++){const X=Array.from({length:r(9)},(_,i)=>mk('c'+i,'car',{'car.plate':P[r(P.length)]},u(['甲','乙',''][r(3)],'')));for(const g of T.dups(X)){n++;if(new Set(g.map(nk).filter(Boolean)).size>1)bad++}}ok(n>300&&!bad,`車牌不一樣的車不可以放在同一組（${n} 組，錯 ${bad}）`)}
    /* 亂數：一臺只在一組、同一種、照順序、不會出錯 */
    const r=RND(34),AB=['甲山','乙水','','值班臺','甲山安檢所','第一港','第二港','PP-1','二樓','（備用）'];let bad=0;for(let t=0;t<600;t++){const X=Array.from({length:r(12)},(_,i)=>mk('x'+i,KS[r(9)?0:r(4)],{},u(AB[r(AB.length)],AB[r(AB.length)]))),nd=X.length>1&&r(2)?[T.pairs(X)[r(T.pairs(X).length)]]:[],G=T.dups(X,nd),ids=G.flat().map(x=>x.id);if(new Set(ids).size!==ids.length||G.some(q=>q.length<2||new Set(q.map(x=>x.kind)).size>1||q.some((x,i)=>i&&X.indexOf(x)<X.indexOf(q[i-1]))||!T.hints(q).every(s=>s&&!/undefined/.test(s))))bad++}ok(!bad,'亂數 600 次：'+bad)}
  /* ---------- 合成一臺：任何字、照片、問題都不可以不見 ---------- */
  {const r=RND(341),W=['甲山','乙水 1','丙','值班臺桌下','左側','1/2','S-9','長的說明，兩行\n第二行','x'],set=(x,p)=>{const v=Q.parse(p,Q.F[p][0]==='n'?String(1+r(20)):Q.F[p][0]==='d'?'2026-12-0'+(1+r(9)):W[r(W.length)]+r(4)).v;if(v!=null)Q.put(x,p,v)};let E={word:0,ph:0,rec:0,pos:0,mut:0,err:0,na:0};
    for(let t=0;t<900;t++){const k=['fixed','car','boat'][r(3)],n=2+r(2),FX=[...Q.BASE,...Object.keys(Q.KIND[k].F)].filter(p=>!/\.type$/.test(p)&&p!=='code'&&p!=='boat.was'),L=Array.from({length:n},(_,i)=>{const x=mk('j'+i,k);if(k!=='fixed')x[k].type=k==='car'?'suv':'cab';for(const p of FX)if(!r(3))set(x,p);if(r(2))x.freqs=[{mhz:150+r(5),use:'用途'+r(3)}];if(k!=='fixed'&&r(2))x[k].pos={host:[100*(i+1),0]};if(!x.addr&&r(2))Q.naSet(x,'addr',['none','ask','skip'][r(3)]);return x}),old=J(L),D=T.diff(L),pick=Object.fromEntries(D.filter(()=>r(2)).map(d=>[d.p,d.v.map((s,i)=>s?i:-1).filter(i=>i>=0)[0]])),q=T.join(L,pick,now);
      if(J(L)!==old)E.mut++;if(q.over){E.err+=q.over?0:1;continue}const all=J(q.x)+'\n'+q.x.note+q.x.sv.note;for(const x of L)for(const f of [...T.fields(k),{p:'sv.who'},{p:'sv.note'},{p:'note'}]){if(f.p==='freqs'||f.p==='geo.lat'&&J(q.x.geo)===J(x.geo))continue;const s=f.p.startsWith('unit.')?Q.get(x,f.p):T.text(x,f.p);if(s&&!all.includes(s)&&!all.replace(/\\n/g,'，').includes(s)&&!f.p.endsWith('.type'))E.word++}
      if(q.x.id!==L[0].id||q.x.updated!==now||q.x.created!==L[0].created||q.x.freqs.length!==new Set(L.flatMap(x=>x.freqs.map(f=>f.mhz+f.use))).size)E.err++;if(q.x.addr&&'addr' in q.x.na)E.na++;
      /* 圖上移過的距離跟著選的那一個位置走 */if(k!=='fixed'){const M=k,i=L.findIndex(x=>x[M].host===q.x[M].host);if(q.x[M].host&&i>=0&&!L.some((x,j)=>j!==i&&x[M].host===q.x[M].host)&&J(q.x[M].pos.host||null)!==J(L[i][M].pos.host||null))E.pos++}}
    ok(Object.values(E).every(v=>!v),'亂數合併 900 次，每一個字都在欄位或備註裡：'+J(E));
    const a=mk('a','fixed',{note:'舊'.repeat(990),sn:'1'}),b=mk('b','fixed',{sn:'2'});ok(T.join([a,b],{},now).over==='設備備註','備註放不下：不可以默默切掉');
    const z=T.join([mk('a','fixed',{sn:'1',note:'記得帶鑰匙'}),mk('b','fixed',{sn:'2','sv.host':'機櫃內'})],{sn:1},now).x;ok(z.sn==='2'&&z.sv.host==='機櫃內'&&z.note==='記得帶鑰匙\n〔合併時換掉的：主機序號＝1〕\n〔已和 B 合併〕'&&!P0(z),'備註寫清楚換掉了什麼：'+z.note);function P0(x){return Q.cleanStation(x,x.id).note!==x.note}
    /* 會勘彙整只列使用者自己寫的備註：合併（合完再合一次也是）、統一用詞時 App 寫進去的那幾行不可以混進去（裡面可能有核定頻率），自己寫的一行都不可以少 */
    {const r=RND(371),U=['記得帶鑰匙','天線鬆脫，要更換','早上比較好\n下午沒有人','〔重要〕先打電話','〕怪字〔',''],V=['值班臺桌下','機櫃內','兩行的\n第二行','寫了〔括號〕的',''],E={少了:0,多了:0,頻率:0,改字:0,n:0},ln=s=>s.split('\n').map(q=>q.trim()).filter(Boolean);
      for(let t=0;t<700;t++){const k=['fixed','car','boat'][r(3)],L=['a','b','c'].map(id=>{const x=mk(id+t,k);if(k!=='fixed')x[k].type=k==='car'?'suv':'cab';x.sn=r(2)?'S'+r(3):'';x.addr=V[r(5)];x.note=[U[r(6)],U[r(6)]].filter(Boolean).join('\n');if(k==='fixed'){x.sv.host=V[r(5)];x.sv.feed=V[r(5)]}else x[k].host=V[r(5)];x.freqs=[{mhz:150+r(9),use:'用途'}];return x}),my=new Set(L.flatMap(x=>ln(x.note))),q=T.join([T.join([L[0],L[1]],{},now).x,L[2]],{},now);if(q.over)continue;E.n++;
        const got=ln(Z0.mine(q.x.note));if([...my].some(s=>!got.includes(s)))E.少了++;if(got.some(s=>!my.has(s)))E.多了++;if(/mhz|用途/i.test(got.join()))E.頻率++;
        const f=T.field(k,k==='fixed'?'sv.host':k+'.host'),w=T.reword([q.x],f,new Set([Q.get(q.x,f.p)]),'統一的寫法',true,now);if(w.st&&w.st.length&&Z0.mine(w.st[0][1].note)!==Z0.mine(q.x.note))E.改字++}
      ok(E.n>600&&!E.少了&&!E.多了&&!E.頻率&&!E.改字,'合併、統一用詞之後，彙整的備註剛好是使用者自己寫的：'+J(E))}
    /* 照片、平面圖 */
    let i=0;const fl=(id,w)=>({id,type:'floor',p:{FW:w}}),P=[{id:'p1',radio:'a',name:'',photos:['x1','x2'],pt:{x1:'host'},items:[fl('i1',1)]},null,{id:'p3',radio:'c',name:'',photos:['x3'],pt:{x3:'gnd'},pg:{x3:{lat:1,lng:2}},items:[fl('i1',3),fl('i9',9)]}],old=J(P),q=T.joinPj(P,'a',2,()=>'n'+(++i));
    ok(J(P)===old&&q.id==='p1'&&q.radio==='a'&&q.photos.join()==='x1,x2,x3'&&J(q.pt)==='{"x1":"host","x3":"gnd"}'&&q.pg.x3.lat===1&&q.items.map(z=>z.p.FW).join()==='3,1,9'&&new Set(q.items.map(z=>z.id)).size===3,'照片、分類、座標、兩張平面圖都在，選的那一張在前面：'+J(q));ok(T.joinPj([null,P[2]],'a',-1,()=>'n').radio==='a'&&T.joinPj([null,null],'a',-1,()=>'n')===null,'只有一邊有照片、都沒有照片');
    /* 問題紀錄 */
    const rec=(sid,id,o={},u='2026-12-10T00:00:00.000Z')=>I.clean({t:'值班臺太小',k:'host',man:1,...o,updated:u,created:u},sid,id),R=T.joinRec([[rec('a','host-room',{d:'甲寫的',own:['d'],lv:'hi',ph:['x1'],who:'通信班、廠商',due:'2027-01-31',v:2})],[rec('b','host-room',{d:'乙寫的',own:['d'],ask:'fund',cost:500,ph:['x3'],who:'廠商、A 公司'},'2026-12-12T00:00:00.000Z'),rec('b','u7',{d:'別的'})]],'a');
    ok(R[0].who==='廠商、A 公司、通信班'&&R[0].due==='2027-01-31'&&R[0].v===2,'合成一臺：兩邊負責的人都留著、不重複：'+R[0].who);
    ok(R.length===2&&R.every(q=>q.sid==='a')&&R[0].d==='甲寫的；乙寫的'&&R[0].lv==='hi'&&R[0].ask==='fund'&&R[0].cost===500&&R[0].ph.join()==='x1,x3'&&R[1].id==='u7','同一個問題兩邊都寫過：兩邊的字都留著：'+J(R))}
  /* ---------- 填一格 ---------- */
  {const x=mk('a','fixed',{'sv.host':'機櫃內',sn:'S1'}),s=J(x),q=T.set(x,'sv.host','','ask',now).x;ok(J(x)===s&&q.sv.host===''&&Q.naOf(q,'sv.host')==='ask'&&q.updated===now,'已經有寫的，改標「沒有資訊」：清掉再標上去（v34 標了沒有反應），傳進來的不動：'+J([q.sv.host,q.na]));
    const w=T.set(q,'sv.host','桌下','',now).x;ok(w.sv.host==='桌下'&&!Object.keys(w.na).length&&T.set(x,'sv.panel','桌面','',now).x.sv.panel==='桌面'&&T.set(x,'sn','','skip',now).x.sn===''&&T.set(x,'fdr.len','很長','',now).err&&T.set(x,'fdr.len','28','',now).x.fdr.len===28,'再填回來，標記拿掉；數字亂打會說');
    x.geo={lat:24.5,lng:120.5};const y=mk('b');ok(T.set(x,'geo.lat','','ask',now).err&&T.set(x,'geo.lat','24','',now).err&&x.geo.lat===24.5&&Q.naOf(T.set(y,'geo.lat','','ask',now).x,'geo.lat')==='ask'&&T.set(y,'freqs','1','',now).err,'座標、頻率不是一格：有填的不可以在這裡被清掉，還沒填的可以標原因');
    for(const [k,M] of [['car',C],['boat',B]]){const z=mk('m',k);T.set(z,k+'.type',Object.keys(M.T)[0],'',now);const v=T.set(z,k+'.type',Object.keys(M.T)[1],'',now).x;ok(v[k].type===Object.keys(M.T)[1],k+'：可以選種類');
      const O=M.opts(v,'host'),put=(h,p)=>{const u=JSON.parse(J(v));u[k].host=h;u[k].pos={host:p};return u},on=u=>!!u[k].pos.host;
      ok(!on(T.set(put(O[0],[90,0]),k+'.host',O[1],'',now).x)&&!on(T.set(put(O[0],[90,0]),k+'.host','','none',now).x)&&!on(T.set(put('自己打的甲',[90,0]),k+'.host',O[1],'',now).x)&&on(T.set(put('自己打的甲',[90,0]),k+'.host','自己打的乙','',now).x)&&on(T.set(put(O[0],[90,0]),'sn','A','',now).x),k+'：換了位置，方向鍵移過的距離歸零；只是換說法就留著')}}
  /* ---------- v34 整臺移過去變成船臺的，要移得回來（v35 起只移照片） ----------
   * tests/boat-v34.json＝v34 真正的程式換好的 [原本的固定臺, 換成的船臺]，全部是虛構的 */
  {const OLD=require('./boat-v34.json'),at=id=>OLD.find(q=>q[0].id===id).map(x=>Q.cleanStation(x,x.id)),A=at('a');ok(!('toBoat' in T),'不再整臺換成船臺');
    for(const [{id}] of OLD){const [x,b]=at(id),s=J(b),f=T.toFixed(b,now);ok(b.kind==='boat'&&b.boat.was&&f.kind==='fixed'&&f.id===id&&fixN({...f,note:''})===fixN({...x,note:''})&&f.note.startsWith(x.note)&&/^(\n?〔從船臺移回來的〕[^\n]+)?$/.test(f.note.slice(x.note.length))&&J(b)===s,id+'：在船臺沒改過，移回來每一格跟原本一模一樣，船型、船名寫在備註：'+J(f.note))}
    ok(T.ship(A[0]).no==='PP-0003艇'&&T.ship(A[0]).post&&T.ship(at('b')[0]).no==='PP-0051'&&!T.ship(at('b')[0]).post,'船名：安檢所那一格寫的就是船名，或寫在別的地方');
    ok([['甲山安檢所',{}],['乙水安檢所',{'sv.host':'APX6500 主機放機櫃'}],['丙港安檢所',{'sv.ant':'漁船進出處旁的立桿'}],['丁溪安檢所',{note:'船員休息室旁'}]].every(([p,o])=>!T.ship(mk('n','fixed',o,{post:p}))),'一般的安檢所不會被當成船');
    const b=A[1];b.boat.host='船長室下';b.boat.port='某漁港';b.boat.gps='駕駛艙頂（吸盤式）';const g=T.toFixed(b,now);ok(g.sv.host==='船長室下'&&g.sv.feed===A[0].sv.feed&&g.note.startsWith('鑰匙在值班臺\n〔從船臺移回來的〕')&&/船型＝多功能艇/.test(g.note)&&/停靠港＝某漁港/.test(g.note)&&/GPS 天線＝駕駛艙頂/.test(g.note)&&!g.note.includes('從固定臺移過來的')&&g.unit.post==='PP-0003艇'&&!('boat' in g),'在船臺改過的帶回來、只有船臺才有的寫在備註：'+g.note);
    /* 亂改以後再移回來 */
    const r=RND(342),W=['駕駛艙','甲乙丙','左側（夾式）','PP-1','24V','第二甲板'],P=Object.keys(Q.KIND.boat.F).filter(p=>Q.F[p][0]==='s'&&!['boat.was','boat.type','boat.hull'].includes(p)),ST=['sn','head','addr','sv.mast','sv.floors','sv.bat','fdr.type','fdr.len'];let lost=[],ch=0;
    for(let t=0;t<600;t++){const [x,y]=at('abcde'[r(5)]),S=[];for(const p of P)if(!r(3)){const v=W[r(6)]+t;Q.put(y,p,v.slice(0,Q.F[p][1]));S.push(v.slice(0,Q.F[p][1]))}const z=T.toFixed(y,now),txt=J(z);for(const v of S)if(!txt.includes(v))lost.push(v);if(ST.some(p=>Q.get(z,p)!==Q.get(x,p)))ch++}ok(P.length>8&&!lost.length&&!ch,`亂改 600 次再移回來：少了 ${lost.slice(0,5)}，固定臺原本的動到 ${ch} 次`);
    /* 照片、問題的分類 */
    for(const [k,o] of [['boat','fixed'],['fixed','boat']])ok(Object.entries(Q.KIND[k].alias).every(([a,b])=>Q.KIND[k].steps.some(q=>q.k===b)&&Q.KIND[o].steps.some(q=>q.k===a))&&Q.KIND[o].steps.filter(q=>!(q.k in Q.KIND[k].alias)).every(q=>['bgps','bwifi','bold'].includes(q.k)),`照片的分類：${o} 每一項在 ${k} 都有地方放`);
    ok(J(Q.fitTags('boat',{a:'host',b:'bat',c:'gnd',d:'亂寫'}))===J({a:'bhost',b:'bpwr',c:'bgnd',d:'亂寫'})&&T.recKind(I.clean({t:'x',k:'bat'},'a','u1'),'boat').k==='bpwr'&&T.recKind(I.clean({t:'x',k:'bgps'},'a','u1'),'fixed').k==='','分類跟著換')}
  /* 兩支手機：一邊是船臺（v34 移過去的）、一邊還是固定臺，不管誰的比較新，照片和問題都要在清單上看得到的那一列 */
  {const [x,b]=require('./boat-v34.json').find(q=>q[0].id==='a').map(q=>Q.cleanStation(q,'a')),p={id:'p1',radio:'a',name:'',photos:['x1','x2'],pt:{x1:'host',x2:'bat'},items:[]},pb=H.fit(p,'boat'),y={...x,updated:'2026-12-22T00:00:00.000Z'},p2={...p,id:'p2',photos:['x1','x3'],pt:{x1:'host',x3:'gnd'}},okRow=(st,L)=>L.every(q=>Object.values(q.pt||{}).every(k=>Q.KIND[st.kind].steps.some(s=>s.k===k)));
    const r1=N.plan([b],[pb],[x],[p2]),r2=N.plan([y],[p2],[b],[pb]);ok(r1.mg.list[0].kind==='boat'&&okRow(b,r1.take)&&J(r1.take[0].pt)==='{"x1":"bhost","x2":"bpwr","x3":"bgnd"}'&&r2.mg.list[0].kind==='fixed'&&okRow(y,r2.take)&&r2.take[0].photos.length===3,'匯入：照片的分類跟著比較新的那一邊：'+J([r1.take,r2.take]));
    const r3=I.list(b,[I.clean({t:'甲',k:'bat',man:1,updated:now},'a','u1'),I.clean({t:'乙',k:'以後的',man:1,updated:now},'a','u2')]);ok(r3.find(q=>q.id==='u1').k==='bpwr'&&r3.find(q=>q.id==='u2').k==='','問題的分類也是：'+J(r3.map(q=>[q.id,q.k])))}
  /* ---------- 用詞 ---------- */
  {const G=(L,fix=[])=>K.near([...L.map((v,i)=>({v,n:L.length-i,fix:fix.includes(v)})),...fix.filter(v=>!L.includes(v)).map(v=>({v,n:0,fix:true}))]).map(g=>g.map(q=>q.v).join('=')).join('｜');
    ok(G(['值班桌下方','值班台桌下','值班臺底下','值班桌下右側','值班桌下左側','機櫃內','放在機櫃裡面'],['值班臺桌下'])==='值班臺桌下=值班桌下方=值班台桌下=值班臺底下｜機櫃內=放在機櫃裡面','說法不同、意思一樣的放一組；左右不同的不可以：'+G(['值班桌下方','值班台桌下','值班臺底下','值班桌下右側','值班桌下左側','機櫃內','放在機櫃裡面'],['值班臺桌下']));
    const no=[['值班桌下左側','值班桌下右側'],['第一港','第二港'],['400','1/2'],['有接地箱','沒有接地箱'],['重拉','沿用原本的饋線'],['20米','200米'],['東側','西側'],['女兒牆內側','女兒牆外側'],['要新增插座','不用新增插座'],['第九岸巡隊','第二十九岸巡隊'],['東甲安檢所','西甲安檢所'],['2樓','3樓'],['1.5m','15m']].filter(L=>G(L));ok(!no.length,'意思不同的不會放在一起：'+no.join('；'));
    /* 講到層板的：哪一座機櫃不一樣就不可以建議改成同一種，改了統計就分不出是哪一座（v47） */const LY='機櫃內，新增層板',lay=[['雷達機櫃內要加層板','監視機櫃內要加層板'],['監視器機櫃內，新增層板',LY],['雷達機櫃內，新增層板',LY],['需新增層板',LY],['機櫃內',LY],['值班臺桌下新增層板','值班臺桌下'],['新增層板1片','新增層板2片'],['新增層板','沒有層板']].filter(L=>G(L,L.filter(v=>v===LY)));ok(!lay.length&&G(['機櫃內要加層板'],[LY])===LY+'=機櫃內要加層板'&&G(['雷達機櫃內要加層板','雷達機櫃裡面新增層板'])==='雷達機櫃內要加層板=雷達機櫃裡面新增層板'&&G(['需新增層板','新增層板'])==='需新增層板=新增層板','不同機櫃的層板不會放在一起，說法不同的會：'+lay.join('；')+G(['機櫃內要加層板'],[LY])+G(['雷達機櫃內要加層板','雷達機櫃裡面新增層板']));
    for(const k of KS){const X=k==='car'?Object.keys(C.T).map(t=>mk('a','car',{'car.type':t})):k==='boat'?Object.keys(B.T).map(t=>mk('a','boat',{'boat.type':t})):[mk('a',k)],bad=[];for(const x of X)for(const f of T.fields(k)){const o=T.presets([x],f);if(o.length&&T.wordy(f)){const g=G(o,o);if(g)bad.push(f.l+g)}}ok(!bad.length,k+'：選單上的選項彼此不會建議合併：'+bad)}
    const r=RND(343),AB=[...'值班桌臺下上左右側旁1/2 ，（）新增不沒有重拉機櫃內原本位置　½😀'];let bad=0;for(let t=0;t<500;t++){const L=[...new Set(Array.from({length:1+r(12)},()=>Array.from({length:r(9)},()=>AB[r(AB.length)]).join('')))],g=K.near(L.map((v,i)=>({v,n:1+r(5),fix:!r(4)})),!r(2));const f=g.flat().map(q=>q.v);if(new Set(f).size!==f.length||g.some(q=>q.length<2||q.filter(z=>z.fix).length>1))bad++}ok(!bad,'亂打的字：不會出錯、一種只在一組、選單上的不會有兩個在同一組：'+bad);
    /* 改 */
    const f=T.field('fixed','sv.host'),X=[mk('a','fixed',{'sv.host':'值班桌下方',note:'滿'.repeat(995)}),mk('b','fixed',{'sv.host':'值班台桌下'}),mk('c','fixed',{'sv.host':'機櫃內'}),mk('d')],W=T.words(X,f);ok(W.length===3&&W.every(w=>w.n===1)&&W.find(w=>w.v==='機櫃內').fix,'有幾種寫法');const al=T.alike(X,f);ok(al.length===1&&al[0].map(q=>q.v+q.n).sort().join()==='值班台桌下1,值班桌下方1,值班臺桌下0','沒有人用的選項也拿來建議：'+J(al.map(g=>g.map(q=>q.v+q.n))));
    const on=new Set(['值班桌下方','值班台桌下']),q1=T.reword(X,f,on,'值班臺桌下',false,now),q2=T.reword(X,f,on,'值班臺桌下',true,now);ok(q1.st.length===2&&q1.st.every(([a,b])=>b.sv.host==='值班臺桌下'&&a.sv.host!==b.sv.host&&b.note===a.note&&b.updated===now)&&q2.st.length===1&&q2.full[0]===X[0]&&q2.st[0][1].note==='〔原本寫的〕主機：放在哪裡＝值班台桌下','全部改；要留原本的，備註滿的不改、會講');ok(T.reword(X,f,on,'  ',false,now).err&&!T.reword(X,f,new Set(['沒有這種']),'x',false,now).st.length,'空白不可以');
    const cars=[mk('v','car',{'car.type':'suv','car.gps':'儀錶板中間'}),mk('w','car',{'car.type':'suv','car.gps':'儀表板正中間'})],cf=T.field('car','car.gps');for(const c of cars)c.car.pos={gps:[200,0]};const c1=T.reword(cars,cf,new Set(['儀錶板中間']),'儀表板正中間',false,now).st[0][1],c2=T.reword(cars,cf,new Set(['儀錶板中間']),C.opts(cars[0],'gps')[0],false,now).st[0][1];ok(c1.car.pos.gps[0]===200&&!c2.car.pos.gps,'換說法：圖上移的距離留著；改成選單上的位置：從那個位置重新算');
    ok(J(T.unitWord([{br:'甲',grp:'第3隊',post:''},{br:'甲',grp:'第三隊',post:''},{br:'甲',grp:'第三隊',post:'乙'}],'unit.grp',new Set(['第3隊']),'第三隊'))===J([{br:'甲',grp:'第三隊',post:''},{br:'甲',grp:'第三隊',post:'乙'}]),'單位清單一起改、不留兩筆');
    const ux=['甲山安檢所','甲山所','甲山','乙水安檢所'].map((p,i)=>mk('u'+i,'fixed',{},{grp:['第九岸巡隊','九岸巡隊','岸巡第九隊','第十九岸巡隊'][i],post:p}));ok(T.alike(ux,T.field('fixed','unit.post')).map(g=>g.length).join()==='3'&&T.alike(ux,T.field('fixed','unit.grp')).map(g=>g.length).join()==='3','安檢所、隊名的簡稱：'+J([T.alike(ux,T.field('fixed','unit.post')),T.alike(ux,T.field('fixed','unit.grp'))].map(g=>g.map(q=>q.map(z=>z.v)))))}
  /* ---------- 問題合併 ---------- */
  {const E={},own=t=>I.tkey(t);let g=I.unite(E,[[own('值班桌太小'),'值班桌太小']],own('值班臺太小'),'值班臺太小',now);ok(!Object.keys(E).length&&I.root(own('值班桌太小'),g)===own('值班臺太小')&&I.nameOf(own('值班臺太小'),g)==='值班臺太小'&&J(I.under(own('值班臺太小'),g))===J([[own('值班桌太小'),'值班桌太小']]),'合併');
    g=I.unite(g,[[own('值班臺太小'),'值班臺太小']],'host-room','主機沒有適合的位置X',now);ok(I.root(own('值班桌太小'),g)==='host-room'&&I.nameOf('host-room',g)==='主機沒有適合的位置X'&&I.under('host-room',g).length===2,'併兩層：都算在最上面那一個');ok(I.root(own('主機沒有適合的位置X'),g)==='host-room'&&I.root(own('值班臺太小'),I.split(g,own('值班臺太小'),now))===own('值班臺太小')&&I.root(own('值班桌太小'),I.split(g,own('值班臺太小'),now))===own('值班臺太小'),'自己打的名稱跟改過的一樣就是同一個；拆開時底下的跟著走');
    const cy={a1:{to:'b1',t:'',u:''},b1:{to:'c1',t:'',u:''},c1:{to:'a1',t:'',u:''},z1:{to:'b1',t:'',u:''}};ok(['a1','b1','c1','z1'].every(k=>I.root(k,cy)==='a1'),'兩支手機合的方向相反（繞圈圈）：都算同一個');ok(I.root(own(I.BY['pwr-ext'].t),{})==='pwr-ext','自己打的跟選單上的一樣：算同一個');
    /* 同一處兩個都有：算一件、一處；報告寫成一列 */
    const X=[mk('a','fixed',{'sv.host':'機櫃內'},{post:'甲山安檢所'}),mk('b','fixed',{'sv.host':'機櫃內'},{post:'乙水安檢所'})],R=[['a','u1','值班臺太小','放不下'],['a','u2','值班桌太小','旁邊有電腦'],['b','u3','值班桌太小','']].map(([s,id,t,d])=>I.make(X.find(x=>x.id===s),id,now,{t,k:'host',do:'換大一點的'})&&I.clean({t,k:'host',d,do:'換大一點的',own:['d','do'],man:1,created:now,updated:now,ask:'fund',cost:s==='a'&&id==='u1'?1000:null},s,id)),pg=I.unite({},[[own('值班桌太小'),'值班桌太小']],own('值班臺太小'),'值班臺放不下設備',now),S0=I.sum(X,x=>I.list(x,R.filter(r=>r.sid===x.id))),S=I.sum(X,x=>I.list(x,R.filter(r=>r.sid===x.id),pg));
    ok(S0.groups.length===2&&S0.n===3&&S.groups.length===1&&S.groups[0].n===2&&S.n===2&&S.groups[0].t==='值班臺放不下設備'&&S.open.length===3,'合起來：一種、兩處、兩件：'+J([S.groups.length,S.n]));
    const rp=I.report(S,{date:'2026-12-28'}),tb=rp.filter(b=>b.t==='table');ok(tb[0].rows.length===1&&tb[0].rows[0][2]==='2'&&tb[0].rows[0][3]==='甲山安檢所、乙水安檢所'&&tb[1].rows[0][4]==='1,000 元（1 處還沒估）'&&tb[2].rows.length===2&&tb[2].rows[0][2]==='放不下\n值班桌太小：旁邊有電腦'&&tb[2].rows[1][2]==='值班桌太小','報告：'+J(tb.map(b=>b.rows)));ok(I.lead(S).includes('歸納成 1 種、共 2 件')&&I.talkText(S).includes('第一，值班臺放不下設備，2 處都有。'),'講稿：'+I.talkText(S));
    const q=I.list(X[0],R.filter(r=>r.sid==='a'),pg)[1],e=I.edit(X[0],q,{d:'改過'},now);ok(q.t==='值班臺放不下設備'&&q.t0==='值班桌太小'&&e.t==='值班桌太小'&&e.d==='改過','改內容不會把合併後的名稱寫進去：拆開才變得回來');ok(I.typed(S.open).length===1&&I.root(own(I.typed(S.open)[0].t),pg)===own('值班臺太小'),'再記一個一樣的：會歸到同一種');
    /* 亂數：不管怎麼合，每一筆都在、剛好在一種；全部拆開就跟原本一樣 */
    const r=RND(344),TT=['甲','乙','丙','丁','戊',I.BY['pwr-ext'].t];let bad=[];for(let t=0;t<500;t++){const Y=[0,1,2].map(i=>mk('y'+i,'fixed',{'sv.pwr':r(2)?'目前延長線':'','sv.feed':r(2)?'重拉':''},{post:'第'+i+'港'})),RR=Y.flatMap(y=>Array.from({length:r(4)},(_,i)=>I.make(y,'u'+i,now,{t:TT[r(6)],k:'host',do:''}))).filter(Boolean),of=p=>x=>I.list(x,RR.filter(z=>z.sid===x.id),p),A=I.sum(Y,of({}));let p={};const step=[];for(let n=r(6);n>0;n--){const G=I.sum(Y,of(p)).groups;if(!G.length)break;const a=G[r(G.length)],b=G[r(G.length)];p=r(4)?I.unite(p,[[a.key,a.t]],b.key,r(2)?b.t:TT[r(6)],now):a.key in p?I.split(p,a.key,now):p;step.push(a.key+'>'+b.key)}
        p=Q.cleanCfg(JSON.parse(J({pg:p}))).pg;const Z=I.sum(Y,of(p));if(Z.open.length!==A.open.length||Z.groups.reduce((s,g)=>s+g.L.length,0)!==A.open.length||new Set(Z.groups.map(g=>g.key)).size!==Z.groups.length||Z.groups.some(g=>!g.t||g.n<1||g.n>3)||/undefined|NaN|own:/.test(J(I.report(Z,{date:'2026-12-28'}))+I.talkText(Z)))bad.push(step.join());let o=p;for(const k of Object.keys(p))o=I.split(o,k,now);o=Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{...v,t:''}]));if(J(I.sum(Y,of(o)).groups.map(g=>g.key).sort())!==J(A.groups.map(g=>g.key).sort()))bad.push('拆不回來 '+step)}ok(!bad.length,'亂數合併、拆開 500 次：'+bad.slice(0,2));
    /* 名稱：合併時叫做其中一個、或打一個新的，之後拆開底下的任何一個，都不可以有兩種同名 */
    {let p=I.unite({},[[own('乙'),'乙']],own('甲'),'甲',now);p=I.split(I.unite(p,[],own('甲'),'乙',now),own('乙'),now);ok(I.nameOf(own('甲'),p)==='甲'&&I.nameOf(own('乙'),p)==='乙','借用過的名稱，拆開時還回去：'+J(p))}
    bad=[];for(let t=0;t<400;t++){const y=mk('a'),RR=TT.map((n,i)=>I.make(y,'u'+i,now,{t:n,k:'host',do:''})),see=p=>I.sum([y],x=>I.list(x,RR,p)).groups;let p={},log=[];for(let n=0;n<9;n++){const G=see(p),U=Object.keys(p).filter(k=>p[k].to),a=G[r(G.length)],b=G[r(G.length)];if(U.length&&!r(3)){const k=U[r(U.length)];p=I.split(p,k,now);log.push('拆 '+k)}else{const nm=[a.t,b.t,'新'+n][r(3)];if(a===b)p=I.unite(p,[],a.key,nm,now);else p=I.unite(p,[[a.key,a.t]],b.key,nm,now);log.push(a.key+'>'+b.key+'='+nm)}
        const N=see(p).map(g=>I.tkey(g.t));if(new Set(N).size!==N.length){bad.push(log.join('；'));break}}}ok(!bad.length,'合併、改名、拆開 400 輪，沒有兩種同名：'+bad.length+' '+bad.slice(0,2))}
}
// ===== v34 結束 =====
// ===== 依項目看、換頁、往右滑（v35） =====
{const MODS=fs.readFileSync(path.join(__dirname,'..','tools','build-radio.js'),'utf8').match(/MODS=\[([^\]]+)\]/)[1].split(',').map(f=>f.replace(/['\s]/g,'')),{RADIO:Q,CAR:C,BOAT:B,TIDY:T,LOOK:L}=radPure(MODS),J=JSON.stringify;
  /* 一臺一筆：每一格寫的字、空著的原因、放在那一項的照片都在；沒有漏掉哪一臺 */
  const r=RND(351),W=['值班臺桌下','機櫃內','甲\n乙','<b>','長'.repeat(50)];let bad=[],n=0;
  for(const k of Object.keys(Q.KIND))for(const s of Q.KIND[k].steps){const X=Array.from({length:12},(_,i)=>{const x=Q.blank('x'+i,'2026-12-01T00:00:00.000Z',k);if(C.T&&k==='car')x.car.type=Object.keys(C.T)[r(3)];if(k==='boat')x.boat.type=Object.keys(B.T)[r(3)];x.model=r(2)?'甲型':'乙型';
        for(const f of s.f){const t=Q.F[f.p][0],z=r(3);if(z===1)Q.put(x,f.p,t==='n'?1+r(9):W[r(5)].slice(0,Q.F[f.p][1]));else if(z===2)Q.naSet(x,f.p,['none','ask','skip'][r(3)])}return x}),ph=X.map(()=>Array.from({length:r(4)},(_,i)=>({id:'p'+(n++),k:r(2)?s.k:''}))),R=L.rows(X,s.k,x=>ph[X.indexOf(x)]);
      R.forEach((q,i)=>{const x=X[i];if(q.x!==x||q.f.length!==s.f.length||q.ph.length!==ph[i].filter(o=>o.k===s.k).length)bad.push(k+s.k);for(const f of q.f){const v=Q.get(x,f.f.p),t=String(v??'').replace(/\n/g,'，');if(t&&!f.t.includes(t)||!t&&f.t||f.na!==Q.naOf(x,f.f.p))bad.push(k+s.k+f.f.p+'｜'+f.t)}});
      const S=L.split(R),G=L.say(S.on);if(S.on.length+S.off.length!==12||S.off.some(q=>q.ph.length||q.f.some(f=>f.t))||G.reduce((a,g)=>a+g.list.length,0)!==S.on.length||G.some((g,i)=>g.list.some(q=>q.t!==g.t)||i&&(!G[i-1].t||g.t&&G[i-1].list.length<g.list.length)))bad.push(k+s.k+'分組')}
  ok(!bad.length,'四種設備的每一項：一臺都沒有少、寫的字和照片都對：'+bad.slice(0,4));
  for(const [k,P] of Object.entries(L.MORE)){const kind=Object.keys(Q.KIND).find(q=>Q.KIND[q].steps.some(s=>s.k===k));ok(kind&&P.every(p=>T.field(kind,p)),`${k} 旁邊多列的欄位在「設備資料」都有`)}
  const x=Q.blank('a','','fixed'),y=Q.blank('b','','fixed');x.fdr.len=28;x.sv.floors=2;x.sn='S1';x.ant.h=3;const f=L.rows([x],'feed',()=>[])[0].f.map(q=>q.t).filter(Boolean);ok(f.includes('28 m')&&!f.some(t=>/^長/.test(t)),'旁邊有寫是哪一格，單位前面的字不重複：'+f);
  ok(!L.rows([x,y],'host',()=>[])[0].more.some(q=>/型號/.test(q[0]))&&(y.model='別的',L.rows([x],'host',()=>[],[x,y])[0].more[0][1]===x.model)&&L.rows([x,y],'host',()=>[])[0].more.some(q=>q[1]==='S1')&&L.rows([x],'ant',()=>[])[0].more.some(q=>q[1]==='3 m')&&!L.rows([],'host',()=>[]).length,'型號都一樣就不列；序號、天線高度有填才列；沒有設備也不會壞')}
// ===== 找關鍵字、編號重複、一封信 13 MB（v36） =====
{const MODS=fs.readFileSync(path.join(__dirname,'..','tools','build-radio.js'),'utf8').match(/MODS=\[([^\]]+)\]/)[1].split(',').map(f=>f.replace(/['\s]/g,'')),{RADIO:Q,FIND:F,LST:S,ISS:I,SITE:P,CAR:C,BOAT:B}=radPure(MODS),J=JSON.stringify,now='2026-12-29T00:00:00.000Z',r=RND(361),KS=Object.keys(Q.KIND),TK='曇花瓔珞';
  const no={is:[],plans:[],far:()=>''},one=(x,q=TK,o=no)=>F.find([{x,F:F.fields(x,o)}],q)[0]||null,to=z=>z&&z.hits.length&&z.hits.every(h=>h.l&&h.g&&(h.to.pb||h.to.t&&h.to.s)),mk=(k,o={})=>{const x=Q.blank('x',now,k);for(const [p,v] of Object.entries(o))Q.put(x,p,v);return x};
  /* 每一種設備、每一格寫的字都要找得到，也要知道點了去哪裡。加了欄位沒有補進搜尋，這裡會叫。
   * 找不到的只有：這一種設備的畫面上沒有的（車、船、站臺沒有固定臺的會勘欄位）、座標、站臺畫圖和估算用的數字 */
  for(const k of KS){const bad=[],off=p=>/^geo\.|\.was$/.test(p)||k!=='fixed'&&(/^(?:psu|bat|ant|fdr)\.|^sv\.(?!date$|who$|note$)|^addr$/.test(p)&&!(k==='site'&&p==='addr'))||k==='site'&&/^(?:sn|head)$|^site\.(?:tx|duty|hrs|tw\..+)$/.test(p);
    for(const p of [...Q.BASE,...Object.keys(Q.KIND[k].F)]){if(/^(?:car|boat)\.type$/.test(p))continue;const t=Q.F[p][0],v=t==='n'?37:t==='d'?'2026-10-23':TK,z=one(mk(k,{[p]:v}),String(v));if(!z!==off(p))bad.push(p);if(z&&!/^(?:code|unit\..+|car\.plate|boat\.no|site\.name)$/.test(p)/* 寫在卡片最上面的 */&&!to(z))bad.push(p+' 不知道去哪裡')}
    ok(!bad.length,`${Q.KIND[k].n}：每一格寫的字都找得到：${bad}`)}
  for(const [k,T] of [['car',C.T],['boat',B.T]])ok(Object.keys(T).every(t=>to(one(mk(k,{[k+'.type']:t}),T[t].n))),`${Q.KIND[k].n}：用種類的名稱也找得到`);
  {const x=mk('fixed');Q.naSet(x,'sn','ask');ok(to(one(x,'沒有資訊')),'標了「沒有資訊」的也找得到')}
  /* 平面圖上打的、問題、站臺的機櫃和天線 */
  {const x=mk('fixed'),pl=(k,o)=>one(x,TK,{...no,plans:[{[k]:[o]}]}),is=o=>one(x,TK,{...no,is:[{id:'a-b',t:'甲',t0:'甲',d:'',do:'',own:[],...o}]});
    ok([pl('labels',{name:TK}),pl('objs',{label:TK}),pl('routes',{k:'feed',spec:TK}),pl('routes',{k:'tray',note:TK})].every(to),'平面圖上的房間、設備名稱、線的規格和備註');
    ok([is({t:TK}),is({t0:TK}),is({d:TK}),is({id:'zz',do:TK}),is({do:TK,own:['do']}),is({who:TK})].every(z=>to(z)&&z.hits[0].to.pb)&&to(one(x,'1月31日',{...no,is:[{id:'a-b',t:'甲',t0:'甲',d:'',do:'',own:[],due:'2027-01-31'}]}))&&!is({do:TK}),'問題：名稱、原本的名稱、現場狀況、自己寫的作法、誰負責、哪天完成；內建的建議作法不算（每一處都一樣）');
    x.sv.gnd='箱體損壞';ok(one(x,'箱體',{...no,is:[{id:'a-b',t:'接地要改善',t0:'接地要改善',d:'箱體損壞',do:'',own:[]}]}).hits.length===1,'問題的說明是從會勘抄來的：只列會勘那一格');
    const y=mk('site');Object.assign(y.site,P.starter(2,(()=>{let i=0;return ()=>'i'+i++})()));y.site.rk[1].L[0].n=TK;let z=one(y);ok(to(z)&&z.hits[0].to.t==='rack'&&z.hits[0].to.v.ks===y.site.rk[1].L[0].id,'站臺：機櫃裡的設備');y.site.rk[1].L[0].n='';y.site.rk[0].n=TK;ok(to(one(y)),'站臺：機櫃的名稱');y.site.rk[0].n='';
    y.site.tw.h=30;y.site.an=[{id:'w1',k:'mw',n:TK,h:20,dir:null,far:'',fid:''}];z=one(y);ok(to(z)&&z.hits[0].to.t==='tower'&&z.hits[0].to.v.ka==='w1','站臺：天線');y.site.an[0].n='微波';ok(one(y,TK,{...no,far:()=>TK}),'站臺：對方站臺');const g=P.list(y).find(q=>q.key&&q.key!=='model');y.site.md[g.key]=TK;z=one(y);ok(to(z)&&z.hits[0].to.t==='list','站臺：設備清單填的型號')}
  /* 打法不一樣也要找得到 */
  {const x=mk('fixed',{'sv.note':'ＰＶＣ管　生鏽，台中—二樓','sv.gnd':'接地箱損壞'});ok(['pvc管','PVC 管','臺中','台中-二','台中二','P-V-C','生鏽 損壞','接地 損壞','損壞　接地','生鏽ㄓㄨ'].every(q=>one(x,q))&&!one(x,'生鏽 漏水')&&!one(x,'panel')&&one(mk('fixed',{'sv.note':'cafe\u0301 ﾊﾟ'}),'caf\u00e9')&&one(mk('fixed',{'sv.note':'ﾊﾟﾈﾙ'}),'パネル'),'全形半形、台臺、橫線、空白、還沒選好字的注音；好幾個字都要有');
    const y=mk('car',{'car.plate':'KAA-0001'});y.code='APX6500-V001';ok(['kaa0001','KAA 0001','ｋａａ－０００１','6500v001'].every(q=>one(y,q))&&J(F.parts('車牌KAA-0001號',F.words('aa0001')).map(p=>[p.s,p.on]))===J([['車牌K',false],['AA-0001',true],['號',false]])&&F.find([],'—-－')===null,'車牌、編號少打橫線也找得到，記號連橫線一起畫；只打橫線就是還沒打字');
    ok(F.find([{x,F:F.fields(x,no)}],' ㄓ ')===null&&F.find([],'甲').length===0,'還沒打字就不找')}
  /* 亂數：從裡面剪一段出來找，一定找得到；畫記號不可以多字、少字 */
  {const A=[...'台臺ＡＢａb１2－-—　 \n樓梯e\u0301👨\u200d👩🚢㈱ﾊﾟ①牆損'];let bad=[];for(let t=0;t<1500;t++){const s=Array.from({length:1+r(120)},()=>A[r(A.length)]).join(''),L=[...s],a=r(L.length),ws=F.words(L.slice(a,a+1+r(6)).join(''));if(!ws.length)continue;const n=F.norm(s).t,Z=F.parts(s,ws),all=Z.map(q=>q.s).join('');
      if(!ws.every(w=>n.includes(w))||!Z.some(q=>q.on)||(L.length<=60?all!==s:!s.includes(all.replace(/^…|…$/g,''))||[...all].length>62)||Z.some((q,i)=>i&&q.on===Z[i-1].on))bad.push(J([s,ws]))}ok(!bad.length,'亂數文字 1500 次：'+bad.slice(0,2));
    const W=['鏽蝕','重拉','值班臺','PVC 管','接地箱','25 Ω','女兒牆'],TX=['sv.host','sv.feed','sv.gnd','sv.note','note','sv.pwr'];bad=0;for(let t=0;t<300;t++){const X=Array.from({length:8},(_,i)=>{const x=Q.blank('x'+i,now);for(const p of TX)if(r(2))Q.put(x,p,W[r(7)]+(r(2)?'　'+W[r(7)]:''));return x}),q=W[r(7)]+' '+W[r(7)],has=x=>F.words(q).every(w=>TX.some(p=>F.norm(Q.get(x,p)).t.includes(w)));
      if(F.find(X.map(x=>({x,F:F.fields(x,no)})),q).map(z=>z.x.id).join()!==X.filter(has).map(x=>x.id).join())bad++}ok(!bad,'好幾個字：有寫到的地點一個都沒有少、沒有多：'+bad);
    const X=[mk('fixed',{'sv.host':'機櫃內','sv.note':'機櫃旁'}),mk('fixed',{'sv.host':'機櫃內'}),mk('fixed',{'sv.host':'機房內'})].map((x,i)=>({x:Object.assign(x,{id:'x'+i}),F:F.fields(x,no)})),R=F.find(X,'機櫃');ok(J(F.groups(R))==='[["主機",2],["會勘備註",1]]'&&J(F.often(X))==='[["機櫃內",2]]','分成哪幾類；常寫的：'+J([F.groups(R),F.often(X)]))}
  /* ---------- 編號重複 ---------- */
  {const f=(L,c,kind='fixed')=>Q.freeCode(L.map(code=>({code})),{code:c,kind}),bad=[[['APX6500-001','APX6500-002'],'APX6500-001','APX6500-003'],[[' apx6500-005','APX6500-009'],' apx6500-005','APX6500-010'],[['APX6500','APX6500-004'],'APX6500','APX6500-005'],[['甲-09','甲-10'],'甲-09','甲-11'],[['機房','機房-2'],'機房','機房-3'],[['X12345'],'X12345','X12345-2'],[['A-99'],'A-99','A-100'],[['字'.repeat(40)],'字'.repeat(40),'字'.repeat(38)+'-2'],[['字'.repeat(39)+'9'],'字'.repeat(39)+'9','字'.repeat(38)+'-2'],[['APX6500-V001','APX6500-001'],'APX6500-V001','APX6500-V002','car'],[['SITE-001','APX6500-003'],'SITE-001','SITE-002','site']].filter(([L,c,w,k])=>f(L,c,k)!==w).map(([L,c,w,k])=>`${c} → ${f(L,c,k)}（應該是 ${w}）`);ok(!bad.length,'給的新編號：'+bad);
    const PRE=['APX6500-','apx6500-','APX6500','APX6500-V','SITE-','T-','第８臺','ＡＢ１','長'.repeat(37),'','X9999999999','9'],E=[];for(let t=0;t<800;t++){const L=Array.from({length:2+r(12)},(_,i)=>{const x=Q.blank('x'+i,now,KS[r(KS.length)]);x.code=Q.parse('code',PRE[r(PRE.length)]+(r(3)?String(r(4)).padStart(r(4),'0'):'')+(r(9)?'':'臺')).v;return x}),old=J(L),ch=Q.codeDups(L).flatMap(g=>g.slice(1)),O=Q.recode(L,ch),M=new Map(O),end=L.map(x=>M.get(x)||x.code).filter(Boolean).map(Q.codeKey);
      if(J(L)!==old||O.length!==ch.length||new Set(end).size!==end.length||O.some(([,c])=>!c||Q.parse('code',c).v!==c))E.push(J(L.map(x=>x.code))+' → '+J(O.map(q=>q[1])))}ok(!E.length,'亂數 800 輪：換過以後一個都不重複、存得進去、不改傳進來的：'+E.slice(0,2));
    ok(Q.codeDups([{code:''},{code:' '},{code:'A'}]).length===0&&Q.codeDups([{code:'ａ-1'},{code:'A－1'},{code:'b'}])[0].length===2,'沒有編號的不算重複；全形半形算同一個')}
  /* ---------- 一封信 13 MB ---------- */
  {const n=FT.MAX,line=Math.ceil(n/3)*4;ok(Math.abs(FT.mail(n)-(line+Math.ceil(line/76)*2))<200&&FT.mail(n)<12.5e6,'報告夾在信裡是多大（一行 76 個字）：'+FT.mail(n));
    let bad=0;for(let t=0;t<400;t++){const Z=Array.from({length:1+r(30)},()=>r(5)?1e5+r(90)*1e5:n*1.3),V=[];let L=[],s=0;for(const z of Z){if(!S.room(L.length,s,z)){V.push(L);L=[];s=0}L.push(z);s+=z}V.push(L);if(V.flat().length!==Z.length||V.some(L=>!L.length||L.length>10||L.length>1&&L.reduce((a,b)=>a+b,0)>n))bad++}ok(!bad&&S.room(9,9e3,1e3)&&!S.room(10,1e4,1e3),'放在同一封的加起來也不可以超過，最多 10 個檔案');
    const D='2026-12-28T09:00:00.000Z',s={out:{a:D,b:'壞掉',c:5,'<b>':D,d:'2026-99-99T00:00:00Z'},outo:{w:'x',f:'pdf',go:'mail',ph:0,nt:'x'}};ok(J(S.sent(s))===J({a:D})&&J(S.opt(s))==='{"w":"sv","f":"pdf","one":"1","ph":"1","go":"mail","nt":"all","pf":"pdf","ap":"1","tf":"xlsx","rf":"xlsx","cf":"docx"}'&&['abc',null,[1],7].every(v=>J(S.sent({out:v}))==='{}'&&S.opt({outo:v}).f==='docx')&&J(S.sent({}))==='{}'&&['all','full','sv','0'].every(v=>S.opt({outo:{nt:v}}).nt===v)&&S.opt({outo:{f:'pdf',pf:'pptx'}}).pf==='pptx'&&S.opt({}).pf==='docx','記住的設定：看不懂的不收；會勘彙整的檔案沒選過就照上次的報告');
    ok(J(S.mark(s,['q','z'],now,['a','q']))===J({a:D,q:now})&&s.out.b==='壞掉','記下匯出過的；已經刪掉的設備拿掉')}
}
/* ================= 地圖與單位名單（v41） =================
 * 單位、地址、座標都是虛構的（甲山、乙水…；地址用不相干的地方） */
{const {RADIO:Q,ISS:I,NORTH:N,KIT:K,TRIP:T,LST:S,ROSTER:R,MAP:M}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js','north.js','roster.js','list.js','trip.js','map.js']),now='2027-01-02T00:00:00.000Z',J=JSON.stringify,rnd=RND(41),near=(a,b,e=1e-6)=>Math.abs(a-b)<e;
  /* ---------- 地圖：經緯度和畫面上的點 ---------- */
  {const W=390,H=600,edge=v=>[9,27.5].includes(v.c.lat)||[113,124.5].includes(v.c.lng);let bad=0,n=0;
    for(let t=0;t<400;t++){const v={c:{lat:21.5+rnd(500)/100,lng:118+rnd(450)/100},z:6+rnd(130)/10},g={lat:21+rnd(600)/100,lng:117.5+rnd(550)/100},p=M.px(v,W,H,g),b=M.geo(v,W,H,p.x,p.y);if(!near(b.lat,g.lat,1e-7)||!near(b.lng,g.lng,1e-7))bad++;
      const x=rnd(W),y=rnd(H),a=M.geo(v,W,H,x,y),v2=M.zoom(v,W,H,x,y,v.z+(rnd(60)-30)/10),q=M.px(v2,W,H,a);if(v2.z<M.ZMIN||v2.z>M.ZMAX)bad++;if(!edge(v2)){n++;if(!near(q.x,x,1e-6)||!near(q.y,y,1e-6))bad++}
      const dx=rnd(300)-150,dy=rnd(300)-150,v3=M.pan(v,dx,dy),r=M.px(v3,W,H,g);if(!edge(v3)&&(!near(r.x,p.x+dx,1e-6)||!near(r.y,p.y+dy,1e-6)))bad++}
    ok(!bad&&n>300,`亂數 400 輪：點 → 經緯度 → 點是同一個；縮放時手指捏的地方不動（${n} 次）；拖多少就動多少`);
    const far=M.pan({c:{lat:24,lng:121},z:6},-99999,-99999),k=M.keep({c:{lat:80,lng:10},z:99});ok(far.c.lat===9&&far.c.lng===124.5&&k.z===M.ZMAX&&k.c.lat===27.5&&k.c.lng===113&&M.zoom({c:{lat:24,lng:121},z:7},W,H,9,9,-5).z===M.ZMIN,'滑過頭、放太大都會拉回來，不會整片空白找不回來');
    /* 全部放得進去 */
    bad=0;for(let t=0;t<300;t++){const P=Array.from({length:1+rnd(30)},()=>({lat:22+rnd(300)/100,lng:120+rnd(200)/100})),v=M.fit(P,W,H);if(v.z>15||P.some(g=>{const p=M.px(v,W,H,g);return p.x<39.9||p.y<39.9||p.x>W-39.9||p.y>H-39.9}))bad++}
    /* 右邊那一排按鈕下面不可以有點（最北邊的點常常就在右上角）：四邊可以留不一樣多 */
    {let in4=0;for(let t=0;t<300;t++){const P=Array.from({length:2+rnd(20)},()=>({lat:22+rnd(300)/100,lng:120+rnd(200)/100})),pd=[10+rnd(60),10+rnd(90),10+rnd(60),10+rnd(60)],v=M.fit(P,W,H,{pad:pd,max:13}),Q=P.map(g=>M.px(v,W,H,g)),e=[Math.min(...Q.map(q=>q.y)),W-Math.max(...Q.map(q=>q.x)),H-Math.max(...Q.map(q=>q.y)),Math.min(...Q.map(q=>q.x))];if(e.some((d,i)=>d<pd[i]-.1)||v.z>13||v.z<13&&!(Math.abs(e[0]-pd[0])<.2&&Math.abs(e[2]-pd[2])<.2||Math.abs(e[1]-pd[1])<.2&&Math.abs(e[3]-pd[3])<.2))in4++}
      ok(!in4&&J(M.fit([{lat:24,lng:120.5},{lat:25,lng:121}],W,H,{pad:40}))===J(M.fit([{lat:24,lng:120.5},{lat:25,lng:121}],W,H,{pad:[40,40,40,40]})),'四邊留不一樣多：點都在留下來的那一塊裡，也沒有縮得太小')}
    const one=M.fit([{lat:24.5,lng:120.7},null,{lat:NaN,lng:1},{lat:24.5,lng:120.7}],W,H),all=M.fit([],W,H),c=M.TW.map(g=>M.px(all,W,H,g));
    ok(!bad&&one.z===15&&near(one.c.lat,24.5)&&near(one.c.lng,120.7)&&c.every(p=>p.x>=0&&p.y>=0&&p.x<=W&&p.y<=H)&&all.z>6.5&&all.z<8.5&&J(M.fit([{lat:'x'}],W,H))===J(all),'看全部：每個點都在畫面裡、四邊有留白；只有一個點不會放到最大；沒有點就看整個臺灣：'+J(all));
    /* 圖磚 */
    bad=0;let most=0;for(let t=0;t<300;t++){const v={c:{lat:21.5+rnd(500)/100,lng:118+rnd(450)/100},z:6+rnd(130)/10},L=M.tiles(v,W,H),Z=Math.round(v.z);most=Math.max(most,L.length);
      if(new Set(L.map(q=>q.x+','+q.y)).size!==L.length||L.some(q=>q.z!==Z||q.x<0||q.y<0||q.x>=2**Z||q.y>=2**Z||!near(q.s,256*2**(v.z-Z),1e-9)||q.s<180||q.s>363))bad++;
      for(let i=0;i<20;i++){const x=rnd(W*10)/10,y=rnd(H*10)/10;if(!L.some(q=>x>=q.l&&x<q.l+q.s&&y>=q.t&&y<q.t+q.s))bad++}}
    ok(!bad&&most<=24,`圖磚：整個畫面都蓋得到、沒有重複、大小在 0.7 到 1.42 倍之間，最多 ${most} 張`);
    ok(!M.tiles({c:{lat:10.4,lng:114.4},z:9},W,H,{box:M.NLSC}).length&&M.tiles({c:{lat:24,lng:121},z:9},W,H,{box:M.NLSC}).length>3&&M.tiles({c:{lat:24,lng:121},z:3},W,H).every(q=>q.z===6)&&M.tiles({c:{lat:24,lng:121},z:9.2},W,H,{max:8}).every(q=>q.z===8),'國土測繪中心沒有的地方（南沙）不去要圖；級數超過範圍就拿最近的那一級');
    ok(M.url('e',{z:8,x:214,y:111})==='https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/8/111/214'&&M.url('p',{z:9,x:1,y:2})==='https://wmts.nlsc.gov.tw/wmts/PHOTO_MIX/default/GoogleMapsCompatible/9/2/1','圖磚的網址：先列再欄');
    /* 擠在一起的合成一個 */
    bad=0;for(let t=0;t<200;t++){const P=Array.from({length:rnd(40)},(_,i)=>({x:rnd(390),y:rnd(600),i})),s=J(P),G=M.bunch(P,27);if(J(P)!==s||G.flatMap(g=>g.L).length!==P.length||new Set(G.flatMap(g=>g.L.map(p=>p.i))).size!==P.length||J(M.bunch(P,27))!==J(G))bad++;
      for(const g of G)if(!near(g.x,g.L.reduce((a,p)=>a+p.x,0)/g.L.length,1e-9)||!near(g.y,g.L.reduce((a,p)=>a+p.y,0)/g.L.length,1e-9))bad++}
    const B=M.bunch([{x:10,y:10},{x:20,y:14},{x:200,y:200},{x:12,y:30}],27);ok(!bad&&B.length===2&&B[0].L.length===3&&B[1].L.length===1&&!M.bunch([],27).length,'擠在一起的合成一個：每個點剛好在一組，位置是那幾個的中間，傳進來的不動');
    /* 名稱放哪一邊 */
    bad=0;let wrote=0;for(let t=0;t<200;t++){const G=Array.from({length:1+rnd(25)},()=>({x:20+rnd(350),y:20+rnd(560),r:rnd(2)?13:16,w:rnd(5)?30+rnd(90):0})),NO=[[W-60,0,W,212],[0,0,150,26],[0,H-32,120,H]],T=M.labels(G,W,H,16,NO),hit=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1],
        box=(t,g)=>{const x=t.a==='start'?t.x:t.a==='end'?t.x-g.w:t.x-g.w/2;return [x,t.y-8,x+g.w,t.y+8]},R=T.map((t,i)=>t&&box(t,G[i]));if(T.length!==G.length||T.some((t,i)=>t&&t.b.some((v,k)=>Math.abs(v-R[i][k])>.01)))bad++;
      R.forEach((b,i)=>{if(!b)return;wrote++;if(!G[i].w||b[0]<2||b[1]<2||b[2]>W-2||b[3]>H-2||NO.some(q=>hit(b,q))||G.some((g,j)=>j!==i&&hit(b,[g.x-g.r,g.y-g.r,g.x+g.r,g.y+g.r]))||R.some((q,j)=>q&&j!==i&&hit(b,q)))bad++})}
    const L1=M.labels([{x:100,y:100,r:13,w:60}],W,H,16),L2=M.labels([{x:370,y:100,r:13,w:60}],W,H,16),L3=M.labels([{x:100,y:100,r:13,w:60},{x:150,y:100,r:13,w:0}],W,H,16);
    ok(!bad&&wrote>800&&L1[0].a==='start'&&L1[0].x===116&&L2[0].a==='end'&&L2[0].x===354&&L3[0].a==='end'&&L3[1]===null,`名稱：先寫右邊，放不下換左邊、下面、上面；不出界、不蓋到點、按鈕和別的名稱（亂數寫了 ${wrote} 個）`);
    /* 比例尺 */
    bad=0;for(let t=0;t<200;t++){const b=M.bar({c:{lat:21+rnd(600)/100,lng:121},z:6+rnd(130)/10});if(!/^[125]0* (公里|公尺)$/.test(b.t)||b.w>90.001||b.w<35)bad++}ok(!bad&&M.bar({c:{lat:24,lng:121},z:10}).t==='10 公里','比例尺：1、2、5 開頭的整數，不超過 90 點寬');
    {const v={c:{lat:24,lng:121},z:10},b=M.bar(v),d=N.km(M.geo(v,W,H,0,H/2),M.geo(v,W,H,b.w,H/2));ok(Math.abs(d-10)<.1,'比例尺寫 10 公里，那一段真的是 10 公里：'+d)}
    /* 內建的簡圖 */
    const D=M.land(),pts=D.flatMap(c=>c.P.flat()),d=M.path([[[120.5,24],[120.6,24],[120.6,24.1]]]),m=d.match(/^M([\d.]+) ([\d.]+)L/),v={c:{lat:24.03,lng:120.52},z:9.3},vb=M.box(v,W,H),p=M.px(v,W,H,{lat:24,lng:120.5});
    ok(D.length===22&&new Set(D.map(c=>c.n)).size===22&&D.every(c=>/[縣市]$/.test(c.n)&&c.P.length&&c.P.every(R=>R.length>=3)&&c.c.lat>21.8&&c.c.lat<26.5&&c.c.lng>118&&c.c.lng<122.1)&&['連江縣','金門縣','澎湖縣','臺東縣'].every(n=>D.some(c=>c.n===n))&&pts.length>1500&&pts.length<9000&&pts.every(q=>q[0]>118.1&&q[0]<122.2&&q[1]>21.7&&q[1]<26.5)&&M.land()===D,`簡圖：22 個縣市、${pts.length} 個點，都在臺灣附近`);
    /* 縣市名稱 */
    {const P=[['嘉義市',23.48,120.45],['嘉義縣',23.46,120.33],['臺北市',25.04,121.55],['新北市',25.01,121.46],['新竹市',24.8,120.97],['新竹縣',24.84,121.01],['高雄市',22.63,120.3],[undefined,24,119.9]],no=()=>P.filter(([n,lat,lng])=>(M.whose({lat,lng})||{}).n!==n),a=no();/* 反過來排也要一樣：不可以剛好靠清單的順序答對 */D.reverse();const b=no();D.reverse();ok(!a.length&&!b.length,'這一點在哪個縣市：被圍在裡面的（嘉義市、臺北市）也分得出來，海上不算'+J([a,b]))}
    {const wide=s=>s.length*12.6+4,hit=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1],bx=q=>[q.x-wide(q.n)/2,q.y-8,q.x+wide(q.n)/2,q.y+8],mid=(n,v)=>M.px(v,W,H,D.find(c=>c.n===n).c);let bad=0,n=0,mv=0;
      for(let t=0;t<400;t++){const v={c:{lat:22.5+rnd(270)/100,lng:120.2+rnd(130)/100},z:7.6+rnd(35)/10},NO=[[W-60,0,W,212],[0,0,150,26],[0,H-32,120,H],...Array.from({length:rnd(30)},()=>{const x=rnd(W),y=rnd(H);return [x,y,x+20+rnd(100),y+16]})],T=M.names(v,W,H,NO,wide);
        T.forEach((q,i)=>{n++;const b=bx(q),m=mid(q.n,v),d=Math.hypot(m.x-q.x,m.y-q.y);if(d>.01)mv++;if(b[0]<2||b[1]<2||b[2]>W-2||b[3]>H-2||NO.some(a=>hit(a,b))||T.some((r,j)=>j!==i&&hit(b,bx(r)))||d>42||d>.01&&(M.whose(M.geo(v,W,H,q.x,q.y))||{}).n!==q.n)bad++})}
      const v={c:D.find(c=>c.n==='雲林縣').c,z:9},one=NO=>M.names(v,W,H,NO,wide).find(q=>q.n==='雲林縣'),a=one([]),b=one([[W/2-60,H/2-8,W/2+10,H/2+8]]);ok(!bad&&n>1500&&mv>150&&a.x===W/2&&a.y===H/2&&b&&(b.x!==a.x||b.y!==a.y)&&!M.names(v,W,H,[[0,0,W,H]],wide).length,`縣市名稱：在中間；那裡有別的字就往旁邊挪，挪了還在同一個縣市，不疊字（亂數寫了 ${n} 個，挪了 ${mv} 個）`)}
    ok(m&&/Z$/.test(d)&&!/NaN|undefined/.test(D.map(c=>M.path(c.P)).join(''))&&near((+m[1]-vb[0])/vb[2]*W,p.x,.2)&&near((+m[2]-vb[1])/vb[3]*H,p.y,.2)&&near(vb[2]/vb[3],W/H,1e-3),'簡圖和圖磚、點用同一套座標：疊在一起不會歪');
    /* 狀態、代號 */
    ok(M.st({done:0,X:[1,2]})==='no'&&M.st({done:1,X:[1,2],left:0})==='part'&&M.st({done:2,X:[1,2],left:3})==='part'&&M.st({done:2,X:[1,2],left:0})==='ok','地點的狀態：都會勘了、做到一半、還沒開始');
    ok(J(M.BASE.map(q=>q[0]))==='["e","p",""]'&&J(M.SHOW.map(q=>q[0]))==='["","no","prob","todo"]'&&J(M.ST.map(q=>q[0]))==='["ok","part","no","todo"]'&&['xlsx','csv','kml','gale'].every(v=>S.opt({outo:{rf:v}}).rf===v)&&S.opt({outo:{rf:'zzz'}}).rf==='xlsx','存在設定裡的代號沒有改名（只能新增）');
    ok(J(M.opt({}))==='{"b":"e","w":""}'&&J(M.opt({map:{b:'p',w:'todo'}}))==='{"b":"p","w":"todo"}'&&J(M.opt({map:{b:'',w:'prob'}}))==='{"b":"","w":"prob"}'&&[null,'x',5,[1],{b:'<b>',w:{}},{b:7}].every(v=>J(M.opt({map:v}))==='{"b":"e","w":""}'),'地圖的設定：壞掉的、別支手機來的不認得就用預設')}
  /* ---------- 名單上的位置：排序、導航都認得 ---------- */
  {const u=(post,grp='第八岸巡隊')=>({br:'甲分署',grp,post}),mk=(id,f)=>{const x=Q.blank(id,now,'fixed');x.code=id.toUpperCase();f&&f(x);return x},
      X=[mk('a',x=>{x.unit=u('甲山安檢所');x.geo={lat:24.5,lng:120.6}}),mk('b',x=>{x.unit=u('乙水安檢所')}),mk('c',x=>{x.unit=u('丙港安檢所');x.addr='苗栗縣泰安鄉溪邊路 1 號'}),mk('d',x=>{x.unit=u('丁溪安檢所')}),mk('e',x=>{x.unit=u('戊灣安檢所')}),mk('f',x=>{x.unit=u('己嶺安檢所')})],
      R0=R.add({v:1,L:[]},[{...u('甲山安檢所'),lat:24.9,lng:120.9},{...u('乙水安檢所'),lat:24.3,lng:120.5},{...u('丙港安檢所'),lat:23.9,lng:120.3},{...u('丁溪安檢所'),lat:27.9,lng:120.3},{...u('戊灣安檢所')},{...u('己嶺安檢所'),lat:24.7,lng:120.7}],now).R,
      ext=R.ext(R.link(R.match(R0,R.places(X,N.where(X))))),at=N.where(X,x=>x.id==='f'?[{lat:24.71,lng:120.71}]:[],ext),by=id=>at.get(id)&&at.get(id).by,L=T.stops(X,at,{looked:I.looked,open:()=>0}),s=id=>L.find(q=>q.X.some(x=>x.id===id));
    ok(by('a')==='geo'&&at.get('a').lat===24.5&&by('b')==='ro'&&at.get('b').lat===24.3&&by('c')==='ro'&&at.get('c').lat===23.9&&by('f')==='ph'&&!['geo','ph','ro','addr'].includes(by('d'))&&!['geo','ph','ro','addr'].includes(by('e')),'在哪裡：自己填的座標 → 照片 → 名單上的位置 → 地址；名單上位置可疑的、沒寫的不用：'+J(['a','b','c','d','e','f'].map(by)));
    ok(s('a').tb==='geo'&&s('b').tb==='ro'&&s('b').to==='24.3,120.5'&&s('c').tb==='ad'&&/泰安/.test(s('c').to)&&s('d').tb===''&&s('d').to===''&&s('f').tb==='geo','導航：有座標用座標，地址寫得出鄉鎮的用地址，都沒有才用名單上的位置：'+J(L.map(q=>[q.tb,q.to])));
    ok(R.doubt({lat:27.9,lng:120.3,ad:''})==='不在臺灣附近'&&R.doubt({lat:24.5,lng:112,ad:''})==='不在臺灣附近'&&R.doubt({lat:10.38,lng:114.37,ad:''})===''&&R.doubt({lat:24.4,lng:120.9,ad:'苗栗縣泰安鄉溪邊路 1 號'})===''&&/^離地址寫的.*泰安.*約 \d+ 公里$/.test(R.doubt({lat:22.6,lng:120.3,ad:'苗栗縣泰安鄉溪邊路 1 號'}))&&R.doubt({lat:22.6,lng:120.3,ad:'苗栗縣泰安鄉溪邊路 1 號',ck:true})===''&&R.doubt({lat:null,lng:null,ad:'x'})==='','位置可疑：不在臺灣附近、離地址寫的鄉鎮 40 公里以上；使用者說沒錯就不再提')}
  /* ---------- 名單：清冊跟著隊部走，一個點一個點的不跟 ---------- */
  {const u=(post,grp='第八岸巡隊')=>({br:'甲分署',grp,post}),TT=[['名稱','緯度','經度'],['第八岸巡隊',24.5,120.9],['甲山安檢所',24.4,120.8],['第九岸巡隊',24.1,120.6],['乙水安檢所',24,120.5]];
    ok(R.table(TT).L.map(q=>q.grp).join()==='第八岸巡隊,第八岸巡隊,第九岸巡隊,第九岸巡隊'&&R.table(TT,1).L.map(q=>q.grp).join()==='第八岸巡隊,,第九岸巡隊,','清冊的安檢所跟著上面那一列隊部；地圖檔、站臺檔的順序沒有意義，不跟');
    const R1=R.add({v:1,L:[]},[{...u(''),lat:24.5,lng:120.9},{...u('甲山安檢所'),lat:24.4,lng:120.8},{...u('','第九岸巡隊'),lat:24.1,lng:120.6},{...u('乙水安檢所','第九岸巡隊'),lat:24,lng:120.5},{...u('丙港安檢所'),lat:24.45,lng:120.85}],now).R,rows=R.rows(R.match(R1,[]),()=>'');
    for(const [n,T1] of [['站臺檔',R.json(JSON.parse(R.toGale(rows))).T],['地圖檔',R.kml(R.toKml(rows))],['CSV',R.csv(R.toCsv(rows))]]){const a=R.add(R1,R.table(T1,n!=='CSV').L,'2027-02-01T00:00:00.000Z');ok(a.add===0&&a.upd===0&&a.same===5&&J(a.R)===J(R1),n+'匯出再匯入：不會多出同名的單位，也不會改到：'+J([a.add,a.upd,a.same]))}
    /* 還不確定是不是同一個的：匯出那一列只寫名單自己的。對方的地址、座標寫進去的話，再匯入就變成它的了 */
    {const x=Q.blank('m1',now,'fixed');x.unit=u('丙港安檢所');x.addr='苗栗縣泰安鄉溪邊路 9 號';x.geo={lat:24.31,lng:120.51};const Rm=R.add({v:1,L:[]},[{...u('丙巷安檢所'),lat:24.3,lng:120.5}],now).R,pl=()=>R.places([x],N.where([x],()=>[])),dv=D=>D.map(q=>q.id).join(),Mm=R.match(Rm,pl()),r=R.rows(Mm,dv);
      ok(Mm.rows[0].st==='maybe'&&r.length===1&&r[0].st==='不確定'&&r[0].ad===''&&r[0].lat===24.3&&r[0].lng===120.5&&r[0].src==='名單'&&r[0].dev==='可能是「丙港安檢所」：m1','不確定是不是同一個：匯出時不帶對方的地址、座標：'+J(r));
      const ry=R.rows(R.match(R.yes(Rm,0,Mm.rows[0].m[0].k,now),pl()),dv);ok(ry.length===1&&ry[0].st==='已建立'&&ry[0].ad==='苗栗縣泰安鄉溪邊路 9 號'&&ry[0].lat===24.31&&ry[0].src==='自己量的'&&ry[0].dev==='m1','說過是同一個之後才帶：'+J(ry))}
    ok(R.toCsv(rows).replace(/^\uFEFF/,'').split('\r\n')[0]==='分署,隊,單位,地址,北緯,東經,座標來源,狀態,設備,備註'&&JSON.parse(R.toGale([...rows,{...rows[0],post:'沒有座標的',lat:'',lng:''}])).body.stations.length===5,'第一列一定是欄位名稱（前面加標題列，別的軟體匯入會認錯）；沒有座標的放不進站臺檔')}
  /* ---------- 名單：亂數 ---------- */
  {const NM=['甲山','乙水','丙港','丁溪','戊灣','己嶺','庚坪','辛崙'],KD=['安檢所','漁港安檢所','機動巡邏站'],GR=['第八岸巡隊','第九岸巡隊'],e=()=>({br:rnd(4)?'甲分署':'',grp:GR[rnd(2)],post:rnd(8)?NM[rnd(8)]+KD[rnd(3)]:'',ad:rnd(3)?'':'苗栗縣泰安鄉溪邊路 '+rnd(30)+' 號',lat:rnd(3)?24+rnd(100)/100:null,lng:120.5+rnd(50)/100,nt:rnd(5)?'':'備註'+rnd(9)}),tm=i=>`2027-01-${String(1+i%28).padStart(2,'0')}T00:00:00.000Z`;let bad=0,why='';
    for(let t=0;t<200;t++){let A={v:1,L:[]},B={v:1,L:[]};for(let i=0;i<12;i++){const w=rnd(6),side=rnd(2),R0=side?A:B,s0=J(R0);let R1=R0;
        if(w<3)R1=R.add(R0,Array.from({length:1+rnd(4)},e),tm(i)).R;else if(R0.L.length){const j=rnd(R0.L.length);R1=w===3?R.drop(R0,j,tm(i)):w===4?R.set(R0,j,{no:!rnd(2),.../* 「位置沒錯」只有有位置的才按得到 */(R0.L[j].lat!=null?{ck:!rnd(2)}:{})},tm(i)):R.nope(R0,j,'k'+rnd(3),tm(i))}
        if(J(R0)!==s0){bad++;why='改到傳進來的'}if(side)A=R1;else B=R1}
      const AB=R.merge(A,B),BA=R.merge(B,A),ids=Z=>Z.L.map(R.id).sort().join('|');
      if(ids(AB)!==ids(BA)){bad++;why='誰先誰後不一樣'}if(J(R.merge(AB,B))!==J(AB)||J(R.merge(AB,A))!==J(AB)){bad++;why='再匯入一次變了'}if(J(R.clean(JSON.parse(J(AB))))!==J(AB)){bad++;why='存起來再讀不一樣'}
      for(const Z of [A,B])for(const x of Z.L){const y=AB.L.find(q=>R.id(q)===R.id(x));if(!y||y.u<x.u){bad++;why='少了一筆，或變舊了'}}if(new Set(AB.L.map(R.id)).size!==AB.L.length){bad++;why='同一個單位兩筆'}}
    ok(!bad,'亂數 200 輪：兩支手機各改各的再互相匯入，誰先誰後結果一樣、再匯入一次不會變、每一筆都還在、傳進來的不動：'+why);
    bad=0;why='';for(let t=0;t<300;t++){const Rr=R.add({v:1,L:[]},Array.from({length:rnd(14)},e),now).R,X=Array.from({length:rnd(14)},(_,i)=>{const x=Q.blank('x'+i,now,['fixed','car','boat'][rnd(3)]),q=e();x.code='C'+i;x.unit=Q.cleanUnit({br:q.br,grp:q.grp,post:q.post});if(rnd(2))x.geo={lat:24+rnd(100)/100,lng:120.5+rnd(50)/100};return x}),P=R.places(X,N.where(X)),m=R.match(Rr,P),c=R.tally(m),used=[...m.rows.flatMap(r=>r.m),...m.extra].map(p=>p.k),n=R.live(Rr).length;
      if(new Set(used).size!==used.length||used.length!==P.length){bad++;why='有地點算了兩次或沒算到'}if(P.flatMap(p=>p.X).length!==X.length||new Set(P.flatMap(p=>p.X.map(x=>x.id))).size!==X.length){bad++;why='有設備不在任何地點'}
      if(m.rows.length!==n||c.all!==n||c.ok+c.like+c.maybe+c.miss+c.no!==n||c.extra!==m.extra.length){bad++;why='加起來不等於名單的筆數 '+J(c)+' '+n}
      if(m.rows.some(r=>r.st==='miss'&&r.m.length||['ok','as','like','maybe'].includes(r.st)&&!r.m.length)){bad++;why='狀態和配到的地點對不起來'}}
    ok(!bad,'亂數 300 輪：每個地點剛好算在名單的一筆（或「名單上沒有」）裡、每一臺剛好在一個地點；已建立、不確定、還沒建立、不用建立加起來等於名單的筆數：'+why)}
  /* ---------- 名單：座標的寫法、名稱拆三格、比對 ---------- */
  {
    // 座標
    const near=(a,b)=>Math.abs(a-b)<1e-6;
    ok(near(R.deg('24.512345'),24.512345)&&near(R.deg('N24.512345°'),24.512345)&&near(R.deg('E120.5°'),120.5)&&near(R.deg(24.7),24.7),'小數');
    ok(near(R.deg('24°30\'0.3"'),24+30/60+0.3/3600)&&near(R.deg('24度30分0.3秒'),24+30/60+0.3/3600)&&near(R.deg('北緯 24 度 30 分 0.3 秒'),24+30/60+0.3/3600)&&near(R.deg("24°30.005'"),24+30.005/60),'度分秒：'+R.deg('北緯 24 度 30 分 0.3 秒'));
    ok(near(R.deg('N23.11.222°'),23+11.222/60)&&near(R.deg('E120.33.444°'),120+33.444/60)&&near(R.deg('24.30.30'),24+30/60+30/3600),'度.分.千分之一分：'+R.deg('N23.11.222°'));
    ok(Number.isNaN(R.deg(''))&&Number.isNaN(R.deg('abc'))&&Number.isNaN(R.deg('24.70.1'))&&Number.isNaN(R.deg('24°61\'')),'看不懂');
    ok(R.deg('S24.5')===-24.5&&R.deg('W120')===-120&&R.deg('-24.5')===-24.5,'南、西：'+R.deg('-24.5'));
    ok(J(R.fix(120.5,24.5))===J({lat:24.5,lng:120.5})&&R.fix(2700000,200000)==='tm'&&R.fix(NaN,1)===null,'放反、TWD97');
    ok(J(R.pair('N24.512345° E120.654321°'))===J({lat:24.512345,lng:120.654321}),'一格兩個：'+J(R.pair('N24.512345° E120.654321°')));
    ok(J(R.pair('120.654321, 24.512345'))===J({lat:24.512345,lng:120.654321})&&J(R.pair('24.512345,120.654321'))===J({lat:24.512345,lng:120.654321}),'一格兩個（沒寫方向）：'+J(R.pair('120.654321, 24.512345')));
    ok(J(R.pair('東經 120 度 30 分 0 秒　北緯 24 度 30 分 0 秒'))===J({lat:24.5,lng:120.5}),'GEO.text 的寫法：'+J(R.pair('東經 120 度 30 分 0 秒　北緯 24 度 30 分 0 秒')));
    ok(J(R.pair('N23.11.222° E120.33.444°'))===J({lat:+(23+11.222/60).toFixed(6),lng:+(120+33.444/60).toFixed(6)}),'清冊的寫法：'+J(R.pair('N23.11.222° E120.33.444°')));
    ok(R.pair('24.7')===null&&R.pair('')===null&&R.pair('1,2,3')===null,'不是兩個');
    // 名稱
    ok(J(R.name('甲分署第八岸巡隊甲山安檢所'))===J({br:'甲分署',grp:'第八岸巡隊',post:'甲山安檢所',nt:''}),'名稱拆三格：'+J(R.name('甲分署第八岸巡隊甲山安檢所')));
    ok(J(R.name('甲分署 › 第八岸巡隊 › 甲山安檢所'))===J({br:'甲分署',grp:'第八岸巡隊',post:'甲山安檢所',nt:''}),'有箭頭的：'+J(R.name('甲分署 › 第八岸巡隊 › 甲山安檢所')));
    ok(J(R.name('第八岸巡隊（第九巡防區）'))===J({br:'',grp:'第八岸巡隊',post:'',nt:'第九巡防區'}),'隊部：'+J(R.name('第八岸巡隊（第九巡防區）')));
    ok(J(R.name('第九機動巡邏站(甲山)'))===J({br:'',grp:'',post:'第九機動巡邏站(甲山)',nt:''})&&J(R.name('甲山漁港安檢所'))===J({br:'',grp:'',post:'甲山漁港安檢所',nt:''}),'沒有隊的');
    ok(J(R.name('第八一岸巡中隊'))===J({br:'',grp:'',post:'第八一岸巡中隊',nt:''}),'中隊不是隊：'+J(R.name('第八一岸巡中隊')));
    // parts
    const pt=s=>{const p=R.parts(s);return [p.t,p.c,p.q,p.h].join('|')};
    ok(pt('甲山漁港安檢所')==='p|甲山|漁|'&&pt('甲山安檢所')==='p|甲山||'&&pt('甲山檢所')==='p|甲山||'&&pt('甲山商')==='|甲山|商|'&&pt('甲山')==='|甲山||'&&pt('')==='h|||','種類：'+['甲山漁港安檢所','甲山檢所','甲山商','甲山'].map(pt));
    ok(pt('第九機動巡邏站(甲山)')==='m|第九||甲山'&&pt('甲山機動巡邏站')==='m|甲山||'&&pt('甲山巡邏站')==='m|甲山||'&&pt('第八一岸巡中隊')==='c|第八一岸巡||'&&pt('甲山執檢站')==='p|甲山||','巡邏站、中隊：'+['第九機動巡邏站(甲山)','第八一岸巡中隊','甲山執檢站'].map(pt));
    ok(pt('甲山工業港安檢所')==='p|甲山|工|'&&pt('甲山港安檢所')==='p|甲山|港|'&&pt('漁港安檢所')==='p|漁港||','港：'+['甲山工業港安檢所','甲山港安檢所','漁港安檢所'].map(pt));
    // 比對
    const st=(id,u,o={})=>{const x=Q.blank(id,now,o.kind||'fixed');x.code=id;x.unit=Q.cleanUnit(u);delete o.kind;Object.assign(x,o);return x},B='甲分署',G='第八岸巡隊',G2='第九岸巡隊';
    const ro=L=>R.add({v:1,L:[]},L,now).R;
    const run=(L,X)=>{const r=ro(L),at=N.where(X,()=>[]),M=R.match(r,R.places(X,at));return {r,M,s:M.rows.map(q=>q.st+(q.m.length?':'+q.m.map(p=>p.X.map(x=>x.id).join('+')).join(','):'')).join(' '),x:M.extra.map(p=>p.X[0].id).join()}};
    let q=run([{br:B,grp:G,post:'甲山安檢所'},{br:B,grp:G,post:'乙水漁港安檢所'},{br:B,grp:G,post:'丙港安檢所'},{br:B,grp:G,post:''}],[st('a',{br:B,grp:G,post:'甲山安檢所'}),st('b',{br:B,grp:G,post:'乙水安檢所'}),st('h',{br:B,grp:G,post:'值班臺'}),st('z',{br:B,grp:G,post:'丁溪安檢所'})]);
    ok(q.s==='ok:a like:b miss ok:h'&&q.x==='z','基本：'+q.s+' / '+q.x);
    q=run([{br:B,grp:G,post:'甲山漁港安檢所'},{br:B,grp:G,post:'甲山商港安檢所'}],[st('a',{br:B,grp:G,post:'甲山安檢所'})]);ok(q.s==='maybe:a miss'&&!q.x,'兩筆一樣像：不可以自己挑：'+q.s);
    q=run([{br:B,grp:G,post:'甲山漁港安檢所'},{br:B,grp:G,post:'甲山商港安檢所'}],[st('a',{br:B,grp:G,post:'甲山商'})]);ok(q.s==='miss like:a'&&!q.x,'簡寫「甲山商」→ 商港：'+q.s);
    q=run([{br:B,grp:G,post:'甲山漁港安檢所'},{br:B,grp:G,post:'甲山商港安檢所'}],[st('a',{br:B,grp:G,post:'甲山漁港安檢所'}),st('b',{br:B,grp:G,post:'甲山商港'})]);ok(q.s==='ok:a like:b'&&!q.x,'一個一樣、一個簡寫：'+q.s);
    q=run([{br:B,grp:G,post:'第九機動巡邏站(甲山)'},{br:B,grp:G,post:'甲山安檢所'}],[st('a',{br:B,grp:G,post:'甲山機動巡邏站'}),st('b',{br:B,grp:G,post:'甲山檢所'})]);ok(q.s==='like:a like:b'&&!q.x,'巡邏站和安檢所同地名、不會配錯：'+q.s);
    q=run([{br:B,grp:G,post:'甲山安檢所'}],[st('a',{br:B,grp:G,post:'甲三安檢所'})]);ok(q.s==='maybe:a','錯一個字：要問：'+q.s);
    q=run([{br:B,grp:G,post:'甲山安檢所'}],[st('a',{br:B,grp:G2,post:'甲山安檢所'})]);ok(q.s==='maybe:a','隊不一樣：要問：'+q.s+' '+q.M.rows[0].s);
    q=run([{br:'',grp:'',post:'甲山安檢所'}],[st('a',{br:B,grp:G,post:'甲山安檢所'})]);ok(q.s==='like:a'||q.s==='ok:a','名單沒寫隊：'+q.s);
    q=run([{br:B,grp:G,post:'甲山安檢所'}],[st('a',{br:B,grp:G,post:'甲山安檢所'}),st('b',{br:B,grp:G,post:'甲山檢所'})]);ok(q.s==='ok:a,b'&&!q.x,'同一個單位打了兩種寫法：'+q.s+' / '+q.x);
    q=run([{br:B,grp:G,post:'甲山安檢所'},{br:B,grp:G,post:'乙水安檢所',no:true}],[]);ok(q.s==='miss no','不用建立：'+q.s);
    q=run([{br:B,grp:G,post:'甲山安檢所'}],[st('c',{br:B,grp:G,post:'甲山安檢所'},{kind:'car'})]);ok(q.s==='ok:c','只有車也算有這個單位：'+q.s);
    q=run([{br:B,grp:'',post:''}],[st('a',{br:B,grp:'',post:''})]);ok(q.s==='ok:a','只寫到分署：'+q.s);
    q=run([{br:B,grp:G,post:''}],[st('a',{br:B,grp:G,post:'甲山安檢所'})]);ok(q.s==='miss'&&q.x==='a','隊部和安檢所不是同一個：'+q.s);
    q=run([{br:B,grp:G,post:'台丙漁港安檢所'}],[st('a',{br:B,grp:G,post:'臺丙安檢所'})]);ok(q.s==='like:a','台、臺一樣：'+q.s);
    const fa=(post,lat)=>run([{br:B,grp:G,post:'甲山漁港安檢所',lat:24.5,lng:120.7}],[st('a',{br:B,grp:G,post},{geo:{lat,lng:120.7}})]).s;ok(fa('甲山安檢所',24.55)==='like:a'&&fa('甲山安檢所',24.7)==='maybe:a'&&fa('甲山漁港安檢所',24.7)==='ok:a'&&fa('甲二安檢所',24.7)==='miss'&&fa('辛崙安檢所',24.501)==='maybe:a','座標差 10 公里以上：名稱幾乎一樣的要問，其他的不算；就在旁邊但名稱不一樣的也要問：'+[fa('甲山安檢所',24.55),fa('甲山安檢所',24.7),fa('甲山漁港安檢所',24.7),fa('甲二安檢所',24.7),fa('辛崙安檢所',24.501)]);
    // 使用者的決定
    {const X=[st('a',{br:B,grp:G,post:'甲三安檢所'}),st('b',{br:B,grp:G,post:'勤務中心'})],r0=ro([{br:B,grp:G,post:'甲山安檢所'},{br:B,grp:G,post:''}]),P0=R.places(X,new Map()),ka=P0[0].k,kb=P0[1].k;
      let r=R.yes(r0,0,ka,now),M=R.match(r,P0);ok(M.rows[0].st==='as'&&M.extra.length===1,'說過是同一個');
      r=R.nope(r0,0,ka,now);M=R.match(r,P0);ok(M.rows[0].st==='miss'&&M.extra.length===2,'說過不是：不再問');
      r=R.yes(r0,1,kb,now);M=R.match(r,P0);ok(M.rows[1].st==='as'&&M.rows[1].m[0].X[0].id==='b','名單上沒有的，指定給隊部');
      r=R.yes(R.yes(r0,1,ka,now),0,ka,now);ok(J(r.L.map(e=>e.al))===J([[ka],[]]),'一個地方只算在一筆：'+J(r.L.map(e=>e.al)));
      ok(J(r0.L.map(e=>e.al))===J([[],[]]),'不改傳進來的')}
    // 位置
    {const X=[st('a',{br:B,grp:G,post:'甲山安檢所'}),st('b',{br:B,grp:G,post:'乙水安檢所'},{geo:{lat:24.1,lng:120.6}}),st('c',{br:B,grp:G,post:'甲山安檢所'},{kind:'car'})],r=ro([{br:B,grp:G,post:'甲山安檢所',lat:24.5,lng:120.7},{br:B,grp:G,post:'乙水安檢所',lat:24.3,lng:120.5}]);
      const at0=N.where(X,()=>[]),M=R.match(r,R.places(X,at0)),K=R.link(M),at=N.where(X,()=>[],R.ext(K));
      ok(at.get('a').by==='ro'&&at.get('a').lat===24.5&&at.get('b').by==='geo'&&at.get('b').lat===24.1&&at.get('c').by==='ro','沒有座標的用名單上的；自己量到的優先：'+J([...at]));
      ok(M.rows[1].far>20&&!M.rows[0].far,'差很多要說：'+M.rows[1].far)}
    {const c=st('c',{br:B,grp:G,post:'丙港安檢所'},{kind:'car'}),f=st('f',{br:B,grp:G,post:'甲三安檢所'}),at=N.where([c,f],x=>x.id==='c'?[{lat:24.9,lng:120.9}]:[]),P=R.places([c,f],at),r=ro([{br:B,grp:G,post:'甲山安檢所',lat:24.5,lng:120.7}]),M=R.match(r,P);
      ok(P.length===2&&P.every(p=>p.g===null),'車子拍的照片是在外面拍的，不當成單位的位置');ok(M.rows[0].st==='maybe'&&!N.where([f],()=>[],R.ext(R.link(M))).has('f'),'還不確定是不是同一個的，不拿名單上的位置來用')}
    ok(R.doubt({lat:27.7,lng:120.8,ad:'',ck:false})==='不在臺灣附近'&&/公里/.test(R.doubt({lat:22.6,lng:120.3,ad:'苗栗縣泰安鄉溪邊路',ck:false}))&&R.doubt({lat:22.6,lng:120.3,ad:'苗栗縣泰安鄉溪邊路',ck:true})===''&&R.doubt({lat:24.5,lng:120.95,ad:'苗栗縣泰安鄉溪邊路'})==='','可疑的位置：'+R.doubt({lat:22.6,lng:120.3,ad:'苗栗縣泰安鄉溪邊路',ck:false}));
    // 表格
    {const T=[['名稱','地址','緯度','經度','備註'],['甲分署','臺中市石岡區豐勢路 1 號','24.27','120.78',''],['第八岸巡隊（第九巡防區）','36001苗栗縣泰安鄉溪邊路 2 號','24.5','120.9',''],['甲山漁港安檢所','','N24.51°','E120.71°','x'],['第九機動巡邏站(甲山)','','','',''],['第九岸巡隊','','24.0','120.4',''],['乙水安檢所','','120.5','24.1',''],['','','','',''],['丙港安檢所','','abc','','']],o=R.table(T);
      ok(!o.err&&o.L.length===7&&J(o.L.map(e=>[e.br,e.grp,e.post].join('/')))===J(['甲分署//','甲分署/第八岸巡隊/','甲分署/第八岸巡隊/甲山漁港安檢所','甲分署/第八岸巡隊/第九機動巡邏站(甲山)','甲分署/第九岸巡隊/','甲分署/第九岸巡隊/乙水安檢所','甲分署/第九岸巡隊/丙港安檢所']),'隊往下帶：'+J(o.L&&o.L.map(e=>[e.br,e.grp,e.post].join('/'))));
      ok(o.L[5].lat===24.1&&o.L[5].lng===120.5&&J(o.bad)===J(['丙港安檢所'])&&o.L[1].nt==='第九巡防區'&&o.L[2].nt==='x'&&o.L[2].lat===24.51&&o.L[1].ad==='苗栗縣泰安鄉溪邊路 2 號','前面的郵遞區號拿掉、放反的換回來、看不懂的列出來：'+J(o.bad)+J(o.L[5]));
      ok(R.table([['a','b'],['1','2']]).err&&R.table([]).err&&R.table([['名稱'],['']]).err,'沒有名稱那一欄')}
    {const o=R.table([['項次','地區','機關(單位)名稱','郵遞區號','地址','X座標','Y座標'],['1','甲分署','甲山安檢所','360','苗栗縣泰安鄉溪邊路','120.9','24.5']]);ok(!o.err&&J(o.L.map(e=>[e.br,e.grp,e.post,e.ad,e.lat,e.lng]))===J([['甲分署','','甲山安檢所','苗栗縣泰安鄉溪邊路',24.5,120.9]]),'政府開放資料的欄位：'+J(o))}
    // CSV、Excel
    ok(J(R.csv('\uFEFF名稱,地址\r\n"甲山,安檢所","a ""b""\nc"\r\n\r\n乙,丙\n'))===J([['名稱','地址'],['甲山,安檢所','a "b"\nc'],['乙','丙']]),'CSV：'+J(R.csv('\uFEFF名稱,地址\r\n"甲山,安檢所","a ""b""\nc"\r\n\r\n乙,丙\n')));
    ok(J(R.csv('名稱\t地址\n甲\t乙'))===J([['名稱','地址'],['甲','乙']])&&J(R.csv('名稱;地址\n甲;乙'))===J([['名稱','地址'],['甲','乙']]),'TSV、分號');
    ok(J(R.sheet('<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>24.5</v></c></row></sheetData>','<sst><si><r><t>甲</t></r><r><t xml:space="preserve">山 </t></r><rPh sb="0" eb="1"><t>ㄐㄧㄚ</t></rPh></si></sst>'))===J([['甲山 ','','24.5']]),'Excel：注音不是內容；中間空的格子要留著，不然後面的會往前移');
  }
  /* ---------- 名單：各種檔案來回、兩支手機合併 ---------- */
  {
    const st=(id,u,o={})=>{const x=Q.blank(id,now,o.kind||'fixed');x.code=id;x.unit=Q.cleanUnit(u);delete o.kind;Object.assign(x,o);return x},B='甲分署',G='第八岸巡隊',G2='第九岸巡隊';
    const r0=R.add({v:1,L:[]},[{br:B,grp:G,post:'',ad:'苗栗縣泰安鄉溪邊路 1 號',lat:24.5,lng:120.9,nt:'第九巡防區'},{br:B,grp:G,post:'甲山漁港安檢所',ad:'a & <b> "c"',lat:24.51,lng:120.71},{br:B,grp:G,post:'第九機動巡邏站(甲山)'},{br:B,grp:G2,post:'乙水安檢所',lat:24.1,lng:120.5,no:true},{br:B,grp:G2,post:'丙港安檢所',nt:'備,註\n第二行'}],now).R;
    const X=[st('a',{br:B,grp:G,post:'甲山安檢所'},{geo:{lat:24.5111,lng:120.7111},addr:'茄萣區海邊路 3 號'}),st('z',{br:B,grp:G2,post:'丁溪安檢所'},{addr:'和平島路 9 號'})];
    const M=R.match(r0,R.places(X,N.where(X,()=>[]))),L=R.rows(M,D=>D.map(x=>x.code).join('、'));
    ok(L.length===6&&L[5].post==='丁溪安檢所'&&L[5].st==='名單上沒有'&&L[5].ad==='和平島路 9 號'&&L[5].dev==='z'&&J([L[1].lat,L[1].lng,L[1].src,L[1].st,L[1].dev])==='[24.5111,120.7111,"自己量的","已建立","a"]'&&J([L[3].st,L[3].src,L[2].src])==='["不用建立","名單",""]','匯出的每一列：名單上的全部，再加手機裡多出來的；座標先用自己量的');
    ok(R.rows(R.match(R.add({v:1,L:[]},[{br:B,grp:G,post:'辛崙安檢所',ad:'苗栗縣泰安鄉溪邊路 3 號',lat:23.05,lng:120.21}],now).R,[]))[0].lat===''&&R.toKml(L).includes('<coordinates>120.7111,24.5111</coordinates>')&&R.toCsv(L)[0]==='\uFEFF','可疑的位置不匯出；KML 先寫經度再寫緯度；CSV 開頭有 BOM（沒有的話 Excel 打開是亂碼）');
    // 匯出再匯入：名單要一樣（已建立的那一筆座標換成自己量的；名單上沒有的會變成新的一筆）
    const back=(T,tag)=>{const o=R.table(T);if(o.err)return ok(false,tag+'：'+o.err);const a=o.L.map(e=>[e.br,e.grp,e.post,e.ad,e.lat,e.lng,e.nt,e.no]),b=L.map(r=>[r.br,r.grp,r.post,r.ad,r.lat===''?null:r.lat,r.lng===''?null:r.lng,r.nt,r.st==='不用建立']);ok(J(a)===J(b),tag+' 來回不一樣：\n'+J(a)+'\n'+J(b))};
    const parts=R.xlsx(L),get=nm=>parts.find(p=>p.name===nm).data;back(R.sheet(get('xl/worksheets/sheet1.xml'),get('xl/sharedStrings.xml')),'Excel');
    back(R.csv(R.toCsv(L)),'CSV');
    {const T=R.kml(R.toKml(L)),o=R.table(T);const a=o.L.map(e=>[e.br,e.grp,e.post,e.lat,e.lng]),b=L.filter(r=>r.lat!=='').map(r=>[r.br,r.grp,r.post,r.lat,r.lng]);ok(J(a)===J(b),'KML 來回：\n'+J(a)+'\n'+J(b))}
    {const o=R.json(JSON.parse(R.toGale(L)));const t=R.table(o.T);ok(!t.err&&t.L.length===L.filter(r=>r.lat!=='').length,'風哨檔來回：'+J(t))}
    // 其他 JSON
    {let o=R.json({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Point',coordinates:[120.9,24.5]},properties:{項次:1,地區:'甲分署','機關(單位)名稱':'甲山安檢所',地址:'苗栗縣泰安鄉溪邊路',X座標:120.9,Y座標:24.5}}]}),t=R.table(o.T);ok(!t.err&&J(t.L.map(e=>[e.br,e.post,e.lat,e.lng,e.ad]))===J([['甲分署','甲山安檢所',24.5,120.9,'苗栗縣泰安鄉溪邊路']]),'GeoJSON：'+J(t));
      o=R.json({galepost:'full1',scope:{kind:'all'},db:{stations:[{name:'甲山安檢所',type:'t1',lat:24.5,lng:120.9},{name:'乙水瞭望哨',type:'t2',lat:'24.1',lng:'120.5'},{name:'沒座標',type:'t1',lat:null,lng:null}],types:[{id:'t1',label:'無線電'},{id:'t2',label:'瞭望哨'}]}});t=R.table(o.T);ok(!t.err&&t.L.length===3&&J(t.gs)===J([['無線電',2],['瞭望哨',1]])&&t.L[1].lat===24.1&&t.L[2].lat===null,'風哨備份：'+J(t));
      o=R.json({tag:'argus-repeaters',v:1,ts:1,repeaters:[{name:'甲山中繼台',lat:24.5,lng:120.9,freqMHz:145,powerW:25}]});t=R.table(o.T);ok(!t.err&&t.L.length===1&&!J(t).includes('145'),'阿爾戈斯中繼台：只拿名稱和座標：'+J(t));
      o=R.json({app:'阿爾戈斯',kind:'backup',version:1,data:{'argus.radio.v1':[{name:'甲山中繼台',lat:24.5,lng:120.9}],'argus.pin':'zzz','argus.lookouts.v1':[{name:'乙水瞭望哨',lat:24.1,lng:120.5}]}});t=R.table(o.T);ok(!t.err&&t.L.length===2&&!J(t).includes('zzz'),'阿爾戈斯整份備份：'+J(t));
      ok(R.json({galepost:'enc1',salt:'a',iv:'b',data:'c'}).enc&&R.json({galepost:'enc1'}).err&&R.json({galepost:'team1'}).err&&/備份檔/.test(R.json({app:'mw-radio',stations:[{name:'甲'}]}).err)&&R.json(5).err&&R.json({}).err&&R.json([{name:'甲'}]).T,'其他：加密、隊伍、備份、不是資料');}
    // add：更新、不變、做過的決定留著
    {let a=R.add(r0,[{br:B,grp:G,post:'甲山漁港安檢所',lat:24.52,lng:120.72},{br:B,grp:G,post:'第九機動巡邏站(甲山)'},{br:'',grp:'',post:'丙港安檢所',ad:'新地址'},{br:B,grp:G,post:'戊灣安檢所'}],'2027-01-03T00:00:00.000Z');
      ok(a.add===1&&a.upd===2&&a.same===1&&a.R.L.length===6&&a.R.L[1].lat===24.52&&a.R.L[1].ad==='a & <b> "c"'&&a.R.L[4].ad==='新地址'&&a.R.L[4].grp===G2&&a.R.L[4].nt==='備,註 第二行','新增、更新、一樣：'+J([a.add,a.upd,a.same])+J(a.R.L[4]));
      const k='x\u0001y\u0001z';let r=R.yes(r0,1,k,now);a=R.add(r,[{br:B,grp:G,post:'甲山漁港安檢所',lat:24.6,lng:120.8}],now);ok(J(a.R.L[1].al)===J([k])&&a.R.L[1].lat===24.6,'做過的決定留著');
      r=R.set(R.set(r0,1,{ck:true},now),4,{no:true},now);const a1=R.add(r,[{br:B,grp:G,post:'甲山漁港安檢所',lat:24.51,lng:120.71},{br:B,grp:G2,post:'丙港安檢所',ad:'換地址'}],now),a2=R.add(r,[{br:B,grp:G,post:'甲山漁港安檢所',lat:24.6,lng:120.8}],now);ok(a1.R.L[1].ck===true&&a1.R.L[4].no===true&&a1.R.L[4].ad==='換地址'&&a2.R.L[1].ck===false,'再匯入一次：說過不用建立的還是不用；座標換了的，「位置沒錯」要重新看');
      r=R.drop(r0,1,now);ok(r.L[1].x===1&&R.live(r).length===4&&R.match(r,[]).rows.length===4,'刪掉的不比');a=R.add(r,[{br:B,grp:G,post:'甲山漁港安檢所'}],now);ok(a.add===1&&!a.R.L[1].x&&a.R.L.length===5,'刪掉的再匯入：回來');
      const m=R.merge(r0,R.drop(r0,1,'2027-02-01T00:00:00.000Z'));ok(m.L[1].x===1&&m.L.length===5,'比較晚刪的贏');const m2=R.merge(R.drop(r0,1,'2026-01-01T00:00:00.000Z'),r0);ok(!m2.L[1].x,'比較晚改的贏');
      ok(J(R.clean(JSON.parse(J(r0))))===J(r0)&&R.clean(null).L.length===0&&R.clean({L:[1,'a',{},{br:'x'.repeat(99),post:'甲',lat:999,lng:1,al:[1,'k'],u:'bad'}]}).L.length===1&&J(R.clean({L:[{post:'甲',lat:999,lng:1,ck:true}]}).L[0])===J({...R.BLANK,post:'甲'}),'清洗：'+J(R.clean({L:[1,'a',{},{br:'x'.repeat(99),post:'甲',lat:999,lng:1,al:[1,'k'],u:'bad'}]})))}
    // unitFor
    {const U=[{br:'甲分署',grp:'第八岸巡隊',post:'甲山安檢所'}];ok(J(R.unitFor({br:'海洋署甲分署',grp:'第八岸巡隊',post:'乙水安檢所'},U))===J({br:'甲分署',grp:'第八岸巡隊',post:'乙水安檢所'})&&J(R.unitFor({br:'海洋署甲分署',grp:'',post:'乙水安檢所'},U))===J({br:'甲分署',grp:'',post:'乙水安檢所'})&&J(R.unitFor({br:'乙分署',grp:'第十岸巡隊',post:'丙港安檢所'},U))===J({br:'乙分署',grp:'第十岸巡隊',post:'丙港安檢所'})&&R.unitFor({br:'海洋署甲分署',grp:'第八岸巡隊',post:'乙水安檢所'},[...U,{br:'海洋署甲分署',grp:'第十岸巡隊',post:'x'}]).br==='甲分署','建立時的單位：'+J(R.unitFor({br:'海洋署甲分署',grp:'',post:'乙水安檢所'},U)))}
  }
}
/* ================= 無線電涵蓋（v42） =================
 * 繞射損失的標準答案是用另一套公開的程式（pycraf 2.1，照 ITU-R 的 delta-Bullington）算的。地形用真的那 51 個檔案；單位都是虛構的 */
{const zl=require('zlib'),{RADIO:Q,RFCORE:CORE,RF:F,COV:C}=radPure(['kit.js','mob.js','car.js','boat.js','site.js','rf.js']),J=JSON.stringify,rnd=RND(42),now='2027-01-02T00:00:00.000Z',PI=Math.PI,rad=v=>v*PI/180,prof=(n,s=0,ds=.05)=>({n,ds,G:new Float64Array(n),B:new Float64Array(n),T:new Float64Array(n),S:new Uint8Array(n).fill(s)});
  /* ---------- 損失算得對不對 ---------- */
  {const HILL=[[150,60,0,9,0,1,1,10,1.5,28.516],[150,200,3,17,0,1,1,10,1.5,38.571],[150,400,8,31,0,1,1,25,2,32.903],[150,800,5,23,0,1,1,40,1.5,39.075],[150,300,2,13,120,150,12,15,1.5,28.34],[150,600,4,19,300,420,25,30,4,34.783],[150,120,1,7,40,20,5,8,1.5,28.853],[150,700,12,41,60,90,9,60,2,48.657],[450,80,0,9,0,1,1,12,1.5,20.611],[450,250,4,11,0,1,1,20,1.5,28.62],[450,500,10,37,200,300,18,35,2,35.941],[450,150,2,9,30,100,6,10,4,24.093],[850,100,1,15,0,1,1,15,1.5,10.239],[850,350,6,29,90,60,10,25,2,34.176],[850,650,3,21,0,1,1,45,1.5,33.13],[165,40,2,5,15,20,3,6,1.5,24.394]];let hi=0;
    for(const [f,n,A,w,H,c,s,hT,hR,L] of HILL){const p=prof(n);for(let i=0;i<n;i++)p.G[i]=20+A*Math.sin(i/w)+A*.5*Math.sin(i/(w*.37)+1)+H*Math.exp(-(((i-c)/s)**2));hi=Math.max(hi,Math.abs(F.ray(F.model(f),p,hT,hR,[n-1]).b[0]-L))}ok(hi<.25,`陸地 ${HILL.length} 條路：跟另一套程式最多差 ${hi.toFixed(3)} dB`);
    const FLAT=[[150,300,20,1.5,38.499,25.486],[150,600,40,4,33.1,27.658],[150,800,12,2,55.051,43.248],[450,400,25,1.5,32.001,31.766],[450,780,60,4,27.168,27.222],[850,500,30,2,27.252,27.273]];hi=0;
    for(const [f,n,hT,hR,a,b] of FLAT)[a,b].forEach((L,s)=>{hi=Math.max(hi,Math.abs(F.ray(F.model(f),prof(n,s),hT,hR,[n-1]).b[0]-L))});ok(hi<.1,`平的陸地、海面：最多差 ${hi.toFixed(3)} dB；海上傳得比較遠（同樣 15 公里少損失十幾 dB）`);
    ok(near(F.fs(150,1),75.97,.01)&&near(F.J(0),6.03,.01)&&F.J(-1)===0,'沒有東西擋的損失、剛好碰到視線時損失 6 dB');
    function near(a,b,e){return Math.abs(a-b)<e}
    /* 樹林：穿過去、繞過去取損失小的，不會超過上限 */
    const go=(f,t,w=20)=>{const n=101,p=prof(n);for(let i=40;i<40+w;i++)p.T[i]=t;const r=F.ray(F.model(f),p,15,1.5,[n-1],1);return r.t[0]-r.b[0]};ok(go(150,0)===0&&go(150,12)>2&&go(150,12)<=F.model(150).vm+.01&&go(150,12,40)>go(150,12,4)&&go(450,12)>go(150,12)&&go(850,12)<=F.model(850).vm+.01,'一公里寬的防風林：會多損失、越寬越多、頻率越高越多，不會超過穿過去的上限：'+[go(150,12),go(450,12),go(850,12)].map(v=>v.toFixed(1)));
    /* 手持機前面 100 公尺有一排又高又窄的防風林：從上面繞過去損失很大，直接穿過去比較少。房子就一定要繞 */
    const belt=(f,k)=>{const n=101,p=prof(n);p[k][97]=p[k][98]=16;const r=F.ray(F.model(f),p,10,1.5,[n-1],1);return {g:r.g[0],b:r.b[0],t:r.t[0]}},bt=[150,450,850].map(f=>{const r=belt(f,'T');return r.t-r.b}),bb=[150,450,850].map(f=>{const r=belt(f,'B');return r.b-r.g});
    ok([150,450,850].every((f,i)=>near(bt[i],F.veg(F.model(f),100),.01))&&bt[0]>3&&bt[0]<6&&bt[1]>bt[0]+2&&bt[2]>bt[1]+2&&bb.every((v,i)=>v>bt[i]+5)&&bb[0]>12,'一排防風林：穿過去，頻率越高損失越多；換成一樣高的房子要繞過去，損失多很多：'+J([bt,bb].map(L=>L.map(v=>+v.toFixed(1)))));
    {const n=101,p=prof(n),L=F.ray(F.model(150),p,10,1.5,[n-1]).L[0];p.B[0]=p.B[1]=30;p.T[0]=20;ok(F.ray(F.model(150),p,10,1.5,[n-1]).L[0]===L,'天線架在自己那棟樓上，那棟樓不算擋')}
    /* 快的算法（中間每 4 點只看最高的）跟每一點都看的比 */
    const slow=new Function('return ('+String(CORE).replace('F=32,BK=4','F=32,BK=1')+')()')();ok(String(CORE).split('F=32,BK=4').length===2,'找得到要換的那一格');const D={b:[],t:[]};
    for(let t=0;t<48;t++){const n=40+rnd(500),p=prof(n);let h=rnd(40);const k=t%4;for(let i=0;i<n;i++){h=Math.max(0,h+(rnd(1000)/1000-.5)*(k===3?40:k*2+.5));p.G[i]=h;const c=rnd(100);if(c<15)p.B[i]=4+rnd(14);else if(c<30)p.T[i]=4+rnd(14)}const at=[];for(let j=2;j<n;j+=5)at.push(j);const M=F.model([150,450,850][t%3]),hT=5+rnd(50),a=F.ray(M,p,hT,1.5,at),b=slow.ray(slow.model(M.f),p,hT,1.5,at);for(const q of ['b','t'])at.forEach((_,i)=>D[q].push(Math.abs(a[q][i]-b[q][i])))}
    const top=(L,k)=>L.sort((a,b)=>a-b)[Math.min(L.length-1,L.length*k|0)];ok(D.b.length>2000&&top(D.b,.99)<.6&&top(D.b,1)<3&&top(D.t,.99)<1.5&&top(D.t,1)<6,`快的跟老實算的比 ${D.b.length} 點：99% 差不到 ${top(D.t,.99).toFixed(2)} dB，最多差 ${top(D.b,1).toFixed(2)} dB、有樹的 ${top(D.t,1).toFixed(2)} dB`);
    /* 搬到背景執行緒之後，外面的東西都用不到 */
    const q=require('vm').runInNewContext('('+CORE+')()');ok(q.NA===F.NA&&q.ray(q.model(150),prof(60),10,1.5,[59]).L[0]===F.ray(F.model(150),prof(60),10,1.5,[59]).L[0],'整個引擎搬到別的地方一樣能算')}
  /* ---------- 地形檔 ---------- */
  const DIR=path.join(__dirname,'..','radio','geo','1'),I=JSON.parse(fs.readFileSync(path.join(DIR,'index.json'),'utf8')),un=f=>new Uint8Array(zl.inflateRawSync(fs.readFileSync(path.join(DIR,f)))),E=F.engine(I),A=C.area(I,un('zone.bin'));
  {/* 寫進去、讀出來一樣；壞掉的不可以默默用 */const enc=(g,c)=>{const z=[],x=[];g.forEach((v,i)=>{const a=i&255,b=i>>8,e=v-(a&&b?g[i-1]+g[i-256]-g[i-257]:b?g[i-256]:a?g[i-1]:0),q=e<0?-e*2-1:e*2;if(q<255)z.push(q);else{z.push(255);x.push(q&255,q>>8)}});const k=c.slice();for(let i=k.length-1;i>=512;i--)k[i]^=k[i-512];return Uint8Array.from([...z,...x,...k])};
    const g=Array.from({length:65536},(_,i)=>i%7?32:rnd(900)),c=Uint8Array.from({length:262144},()=>rnd(32)),b=enc(g,c),t=F.tile(b);ok(g.every((v,i)=>t.g[i]===Math.fround(F.high(v)))&&c.every((v,i)=>t.c[i]===v),'地形檔：寫進去、讀出來一模一樣（落差大的也是）');
    let e=0;for(const v of [b.slice(0,-1),b.slice(0,1000),new Uint8Array(0)])try{F.tile(v)}catch(_){e++}ok(e===3,'不完整的檔案：報錯');ok(F.high(32)===0&&F.high(0)===-16&&F.high(152)===60&&F.high(292)===200&&F.high(492)===600&&F.high(1160)===3940,'高度的刻度：低的地方半公尺一格，高山 5 公尺一格');
    const L=fs.readdirSync(DIR).filter(f=>/^\d+-\d+\.bin$/.test(f)).sort(),want=I.rows.flatMap((r,y)=>[...r].map((v,x)=>v==='2'?`${I.x+x}-${I.y+y}.bin`:'').filter(Boolean)).sort();ok(J(L)===J(want)&&L.length===51,'目錄寫的和真的有的檔案一樣：'+L.length);
    let lo=1e9,hi=-1e9,bad=0;for(const f of L){const k=f.slice(0,-4),u=un(f);E.put(k,u);const q=F.tile(u);for(const v of q.g){if(v<lo)lo=v;if(v>hi)hi=v}for(const v of q.c)if(v>F.TREE.length+F.HOUSE.length&&v!==30/* 河、魚塭 */&&v!==F.SEA)bad++}ok(lo>-20&&hi<4000&&hi>2000&&!bad,`每一塊都解得開：地面 ${lo}～${hi} 公尺`);
    ok(I.v===1&&A.towns.length===21&&J(C.counties(A))==='["苗栗縣","臺中市","彰化縣","雲林縣","嘉義縣"]'&&A.seg.length===I.coast.length&&A.step===.25,'海岸線：21 個鄉鎮市區、五個縣市，由北到南');
    const nt=fs.readFileSync(path.join(DIR,'NOTICE.txt'),'utf8');ok(C.CREDIT.length===4&&C.CREDIT.every(s=>nt.includes(s))&&nt.includes('creativecommons.org/licenses/by/4.0')&&nt.includes('Permission is hereby granted'),'資料旁邊的授權說明，跟 App 裡寫的一樣');
    const jump=A.seg.slice(1).map((s,i)=>C.way({lat:A.seg[i].la/PI*180,lng:A.seg[i].ln/PI*180},{lat:s.la/PI*180,lng:s.ln/PI*180}).d);ok(Math.max(...jump)<1&&jump.reduce((a,b)=>a+b,0)>150&&A.seg[0].la>A.seg[A.seg.length-1].la,'海岸線一段接一段，沒有跳到別的地方');
    for(const k of [1,2,3,4])ok(new Set(A.z[k].t).size===21&&A.z[k].la.length>2000,`第 ${k} 圈：每個鄉鎮市區都有格子（${A.z[k].la.length}）`);ok([...A.z[1].s,...A.z[3].s].every(v=>v>=0)&&[...A.z[2].s].every(v=>v===-1),'沿岸、海上的格子都知道靠哪一段海岸')}
  /* ---------- 兩種算法要一樣：掃一圈的、問兩點之間的 ---------- */
  const FX=[['f1','甲山安檢所',24.6,120.73,{ant:{h:12},fdr:{len:25,type:'LMR-400'}}],['f2','乙水安檢所',24.47,120.66,{sv:{floors:2,fh:3.3,mast:'女兒牆夾具＋2 m 立桿'}}],['f3','丙港安檢所',24.33,120.56,{freqs:[{mhz:155.375,use:'x'}]}]],stn=(id,n,lat,lng,o={})=>{const x=Q.blank(id,now);x.unit={br:'甲分署',grp:'第八岸巡隊',post:n};x.geo={lat,lng,src:''};for(const k of Object.keys(o))x[k]=Array.isArray(o[k])?o[k]:{...x[k],...o[k]};return x},
    mk=(x,k,c=C.clean(null))=>{const p=C.spec(x,c),v=p.v,r=C.peer(k,v.b,c),b=C.budget(v,r),f=C.freq(v.b),R=C.range(v,r),t={id:x.id,n:Q.nameOf(x),x,...p,lat:x.geo.lat,lng:x.geo.lng,r,rc:k==='h'||k==='i'?C.peer('c',v.b,c):null,b,c:b.c,f,R,nr:C.rings(R)};t.L=new Uint8Array(F.NA*t.nr);E.sweep({lat:t.lat,lng:t.lng,R,f,hT:v.h,hR:r.h},0,F.NA,t.L);t.wet=E.wet(t);t.far=C.reach(t,A);return t};
  const X0=FX.map(([id,n,a,b,o])=>stn(id,n,a,b,o)),T=X0.map(x=>mk(x,'h'));
  {let hi=0,n=0,none=0;for(let i=0;i<500;i++){const t=T[rnd(3)],a=rnd(F.NA),k=rnd(t.nr),q=t.L[a*t.nr+k],r=E.link({lat:t.lat,lng:t.lng,d:F.spot(k),th:a*2*PI/F.NA,f:t.f,hT:t.v.h,hR:t.r.h});if(!q||!r){if(!q!==!r)hi=99;none++;continue}if(q===1||q===255)continue;n++;hi=Math.max(hi,Math.abs(50+q/2-r.L))}ok(hi<=.3&&n>300,`掃一圈的和單獨算的一樣：${n} 點最多差 ${hi.toFixed(2)} dB（${none} 點兩邊都說沒有資料）`);
    ok(E.need(T[0],40).every(k=>E.has(k))&&E.at(T[0])&&!E.at({lat:25.5,lng:121.6})&&!E.at({lat:23.9,lng:121.6})&&!T.some(t=>t.wet)&&E.wet({lat:24.3,lng:120.2}),'要哪幾塊、有沒有資料；座標落在海裡看得出來')}
  /* ---------- 用哪些數字 ---------- */
  {const s=(x,c)=>C.spec(x,C.clean(c)),a=s(X0[0]),b=s(X0[1]),d=s(X0[2]);ok(a.v.h===12&&a.s.h==='dev'&&a.v.l===25&&a.s.l==='dev'&&a.v.w===25&&a.s.w==='std'&&a.v.b==='v'&&b.s.h==='fl'&&b.v.h===9.6&&d.v.h===10&&d.s.h==='std'&&d.s.b==='dev','設備資料有填的照填的、有樓層的照樓層估、都沒有的用假設：'+J([a.v,b.v,d.v]));
    const c={d:{h:20,w:45},b:'u',x:{f1:{h:50,b:'8'},f2:{w:10}}},e=s(X0[0],c),g=s(X0[1],c),h=s(X0[2],c);ok(e.v.h===50&&e.s.h==='own'&&e.v.b==='8'&&e.v.w===45&&e.s.w==='all'&&g.v.w===10&&g.v.b==='u'&&g.s.h==='fl'&&h.v.h===20&&h.v.b==='v','自己改的 > 設備資料 > 大家共用的 > 假設的：'+J([e.v,g.v,h.v]));
    ok(s(stn('q','戊灣安檢所',24,120.3,{fdr:{type:'１／２" 硬管'}})).v.t==='1/2'&&s(stn('q','戊灣安檢所',24,120.3,{ant:{h:0},fdr:{len:9999}})).s.h==='std','1/2 吋線看得出來；寫錯的數字不用');
    const z=Q.blank('z1',now,'site');Object.assign(z.site,{tw:{base:12,run:8},an:[{id:'a1',k:'omni',h:30,len:3},{id:'a2',k:'lte',h:35}]});const y=s(z);ok(y.k==='site'&&y.v.h===43.5&&y.v.l===40&&y.v.t==='1/2'&&y.v.x===4,'站臺：全向天線的中間離地多高、線多長從鐵塔算：'+J(y.v));
    const w=C.peer('h','v',C.clean(null)),i=C.peer('i','v',C.clean(null)),o=C.peer('i','v',C.clean({r:{h:{w:3,g:-6},i:{g:5}}}));ok(w.w===5&&w.g===-10&&i.g===-20&&i.w===5&&o.w===3&&o.g===-16&&C.peer('zzz','v',C.clean(null)).k==='h','室內的手持機多扣 10 dB，跟戶外的是同一支：'+J(o));ok(['h','i','c','b','f'].map(k=>C.range(a.v,C.peer(k,'v',C.clean(null)))).join()==='40,40,40,60,60'&&C.range({...a.v,h:40},w)===60,'船臺、對方的天線也在屋頂、自己的天線很高：算到 60 公里');
    const B=C.budget(a.v,w),B2=C.budget({...a.v,w:100},w),B3=C.budget({...a.v,l:60},w);ok(B.c===Math.min(B.dn,B.up)&&B.up<B.dn&&B2.c===B.c&&B2.dn>B.dn+5.9&&B3.c<B.c-1&&C.line('400',100,150)>5.5&&C.line('400',100,150)<6.5&&C.line('1/2',100,150)<4,'固定臺加大功率沒有用（卡在手持機傳回來那一段），線換長會變差：'+J(B));
    ok(/手持機.*傳回來/.test(C.stuck(B,'手持機'))&&/這一臺傳出去/.test(C.stuck(C.budget({...a.v,w:1},C.peer('c','v',C.clean(null))),'車裝臺'))&&/差不多/.test(C.stuck(C.budget({...a.v,b:'u'},C.peer('c','u',C.clean(null))),'車裝臺')),'卡在哪一邊，說的話跟算的一樣');
    ok(C.bandOf([{mhz:155.375}])==='v'&&C.bandOf([{mhz:null},{mhz:455}])==='u'&&C.bandOf([{mhz:851}])==='8'&&C.bandOf([{mhz:27}])===null&&C.bandOf([])===null&&C.freq('v')===150&&C.freq('zz')===150,'頻率只拿來分頻段')}
  /* 別支手機來的、壞掉的 */
  {const bad={v:9,u:'x',b:'zz',d:{w:'50',h:-3,g:null,l:'abc',q:1},r:{h:{w:1e9,h:'2',l:5},c:'x',__proto__:{w:5}},x:{f1:{w:10,u:5,zz:1},'<b>':{w:5},f2:null,f3:{b:'u',h:'12.345'},constructor:{w:3}}},c=C.clean(bad);ok(J(c)===J({v:1,u:0,b:'',d:{w:50},r:{h:{h:2}},x:{f1:{w:10,u:5},f2:{u:0},f3:{h:12.35,b:'u',u:0},constructor:{w:3,u:0}}}),'別支手機來的設定要檢查：'+J(c));{const q=C.clean(JSON.parse('{"x":{"__proto__":{"w":5,"u":1},"f1":{"w":7}}}'));ok(Object.getPrototypeOf(q.x)===Object.prototype&&J(Object.keys(q.x))==='["f1"]','檔案裡藏的特殊名稱不收')}ok(J(C.clean(c))===J(c)&&C.empty(C.clean(null))&&C.empty(C.clean('x'))&&!C.empty(c)&&C.spec({...X0[0],id:'toString'},c).s.w==='all','洗過再洗一樣；沒有設定就是空的');
    const a=C.clean({u:5,d:{w:10},x:{f1:{w:1,u:9},f2:{w:2,u:1}}}),b=C.clean({u:7,d:{w:20},x:{f1:{w:3,u:4},f2:{w:4,u:6},f9:{h:9,u:1}}}),p=C.merge(a,b),q=C.merge(b,a);ok(J(p.x)===J({f1:{w:1,u:9},f2:{w:4,u:6},f9:{h:9,u:1}})&&p.d.w===20&&p.u===7&&q.d.w===20&&q.x.f1.w===1&&q.x.f2.w===4,'兩支手機合起來：共用的整組看誰新、每一臺各看各的，誰匯入誰都一樣');
    ok(J(C.opt({}))===J({w:'all',r:'h',a:''})&&J(C.opt({cov:{w:'<b>',r:'zz',a:5}}))===J({w:'all',r:'h',a:''})&&J(C.opt({cov:{w:'f2',r:'b',a:'臺中市'}}))===J({w:'f2',r:'b',a:'臺中市'})&&J([C.RX.map(q=>q.k),C.BAND.map(q=>q[0])])==='[["h","i","c","b","f"],["v","u","8"]]','看哪裡、對方是誰：壞掉的當成沒有；代號只能新增')}
  /* ---------- 涵蓋率、不通的路段 ---------- */
  {let bad=0;for(let i=0;i<3000;i++){const c=[0,0,0].map(()=>rnd(4)?rnd(rnd(3)?900:4):0);if(!rnd(4))c[rnd(3)]+=5e3+rnd(5e4);const p=C.pct(c),n=c[0]+c[1]+c[2];if(n?p[0]+p[1]+p[2]!==100||c.some((v,k)=>!v!==!p[k]||Math.abs(p[k]-v*100/n)>=(v*100/n>50?2:1)):p.some(v=>v))bad++}ok(!bad,'百分比加起來剛好 100；有一點點的至少 1%，真的沒有才寫 0%、真的全部才寫 100%');
   ok(J([[0,2,3998],[1,2,99997],[0,0,50],[30,0,0],[0,0,0]].map(C.pct))==='[[0,1,99],[1,1,98],[0,0,100],[100,0,0],[0,0,0]]','零星幾處弱訊：清楚 99%、弱訊 1%，不可以四捨五入成 100%');
   ok(C.calm([0,0,9],'沿岸')==='沿岸都清楚。'&&/^沿岸沒有連續 500 公尺以上不清楚的路段，只有零星幾處弱訊。$/.test(C.calm([0,1,9],'沿岸'))&&/零星幾處弱訊或收不到。$/.test(C.calm([1,0,9],'沿岸')),'沒有列出路段不等於都清楚：零星幾處要講');
    const M={};for(const k of [1,2,3])M[k]=C.many(T,A.z[k].la,A.z[k].ln);let n=0;for(let i=0;i<400;i++){const z=A.z[1+rnd(3)],k=rnd(z.la.length),g={lat:z.la[k]/PI*180,lng:z.ln[k]/PI*180},q=C.many(T,z.la.slice(k,k+1),z.ln.slice(k,k+1));let m=-99,w=-1;T.forEach((t,j)=>{const e=C.way(t,g),L=C.at(t,e.d,e.th);if(L&&t.c-L>m){m=t.c-L;w=j}});if(Math.abs(m-q.m[0])>.6||w!==q.who[0]&&Math.abs(m)<90&&Math.abs(m-q.m[0])>.01)n++}ok(!n,'每一格最好的是哪一臺：一臺一臺比也是同一個答案');
    for(const k of [1,2,3]){const r=C.rate(A,k,M[k].m);ok(r.all[0]+r.all[1]+r.all[2]===M[k].m.length&&C.counties(A).every(c=>{const o=C.rate(A,k,M[k].m,c);return o.all.join()===[0,1,2].map(j=>o.T.reduce((a,t,i)=>a+(C.county(A.towns[i])===c?t[j]:0),0)).join()}),'每個鄉鎮加起來＝縣市、縣市加起來＝全部')}
    for(let i=0;i<300;i++){const c=A.seg.map(()=>rnd(5)?2:rnd(2));let on=0;for(let j=0;j<c.length;j++){if(on>0){c[j]=rnd(9)?rnd(2):2;on--}else if(!rnd(40))on=rnd(30)}const only=i%3?'':C.counties(A)[rnd(5)],R=C.runs(A,c,only),inR=j=>R.some(r=>j>=r.a&&j<=r.b),ok1=j=>!only||C.county(A.towns[A.seg[j].t])===only;
      if(R.some((r,j)=>j&&R[j-1].b>=r.a||c[r.a]===2||c[r.b]===2||r.km<=A.step||r.none>r.km||r.k!==(r.none*2>=r.km?0:1)||r.T.some(t=>only&&C.county(t)!==only)))n++;for(let j=1;j<c.length;j++)if(c[j]<2&&c[j-1]<2&&ok1(j)&&ok1(j-1)&&!inR(j))n++}ok(!n,'不通的路段 300 輪亂數：不重疊、由北到南、連著兩段不通的一定有列、頭尾都是不通的');
    {const c=A.seg.map(()=>2);for(const i of [10,11,13,14,20,30,31,34,35])c[i]=0;const R=C.runs(A,c).map(r=>[r.a,r.b,r.km,r.none]);ok(J(R)==='[[10,14,1,1],[30,31,0.5,0.5],[34,35,0.5,0.5]]','中間只通 250 公尺的算同一段，通 500 公尺以上的分開，只有 250 公尺的不列：'+J(R))}
    /* 為什麼不通：什麼都沒擋也不夠＝太遠；不然看哪一樣擋最多 */
    {const w=(o,c=130)=>C.why({fs:100,s:10,g:10,b:10,t:10,up:0,...o,L:100+Math.max(o.t||10,o.b||10,o.g||10)},c).join();ok(w({})===''&&w({s:30,g:30,b:45,t:45})==='far'&&w({g:30,b:30,t:30,up:5})==='bank'&&w({g:30,b:30,t:30,up:40})==='hill'&&w({b:30,t:30})==='house'&&w({t:30})==='tree'&&w({b:24,t:36})==='house,tree'&&w({g:12,b:32,t:33})==='house','擋住的是山、堤防、房子還是樹林，或只是太遠')}
    /* 怎麼樣會好：一定要把「天線加高、線也要加長」算進去；說的是最少要加高幾公尺 */
    {const v={b:'v',w:25,h:10,g:3,l:20,t:'400',x:0},r=C.peer('h','v',C.clean(null)),rc=C.peer('c','v',C.clean(null)),t={v,r,rc,c:C.budget(v,r).c,far:null},cap=u=>C.budget({...v,l:v.l+u},r).c-C.GOOD,L=(...D)=>[{L:200,fs:100,s:10,g:30,b:30,t:30,up:0},...D.map((d,i)=>({L:cap(C.UP[i])+d})),{L:C.budget(v,rc).c-C.GOOD-.1}],go=(...D)=>{const x=C.answer({P:[{w:0}],K:0,car:true,km:1,Q:[]},L(...D),[t]);return [x.up,x.car]};
      ok(J([go(-.1,-.1,-.1),go(.1,-.1,-.1),go(.1,.1,-.1),go(.1,.1,.1)])==='[[5,true],[10,true],[20,true],[0,true]]'&&cap(0)-cap(20)>.9,'天線加高幾公尺會清楚：線加長多損失的也算進去')}
    const c0=C.line1(A,1,M[1].m),R=C.runs(A,c0),a0=C.ask(A,1,R[0],M[1],T),D=a0.Q.map(q=>E.link(q));ok(R.length>3&&a0.P.length===7&&a0.Q.length===7*5,'三臺虛構的安檢所：找得到不通的路段');
    const X=R.map(r=>{const a=C.ask(A,1,r,M[1],T),x=C.answer(a,a.Q.map(q=>E.link(q)),T);return {...x,K:T[a.K]}});ok(X.every(x=>x.why.length&&[0,5,10,20].includes(x.up)&&typeof x.car==='boolean'),'每一段都說得出原因、怎麼樣會好：'+J(X.map(x=>[x.why.join('+'),x.up,x.car,x.long])));ok(X[X.length-1].long&&/一臺不夠/.test(C.remedy(X[X.length-1],'丙港安檢所',10))&&/一臺不夠/.test(C.fix(X[X.length-1],10)),'比一臺能打的還長：要說一臺不夠');
    /* 天線真的加高，那一段就會清楚 */
    const i=X.findIndex(x=>x.up&&R[X.indexOf(x)].km<6);if(i>=0){const x=X[i],u=C.clean({x:{[x.K.id]:{h:x.K.v.h+x.up,l:x.K.v.l+x.up}}}),T2=T.map(t=>t===x.K?mk(t.x,'h',u):t),m=C.many(T2,A.z[1].la,A.z[1].ln).m;let g=0,b=0;for(let k=0;k<m.length;k++)if(A.z[1].s[k]>=R[i].a&&A.z[1].s[k]<=R[i].b&&M[1].m[k]<C.GOOD){b++;if(m[k]>=C.GOOD-1)g++}ok(g*2>=b,`說加高 ${x.up} 公尺會好：真的加高再算一次，${b} 格裡有 ${g} 格清楚了`)}else ok(false,'沒有可以加高的路段，這一項沒有查到');
    const Y={T,A,M,R,X,k:1,a:'',r:'h',day:'2027-01-02',lost:[{n:'丁溪安檢所'}]},txt=o=>JSON.stringify(C.report(o)),no=/\b2[1-6]\.\d{2,}|\b1[12]\d\.\d{2,}|155|MHz|座標：|豐勢路/;
    for(const o of [Y,{...Y,a:'臺中市',R:C.runs(A,c0,'臺中市'),X:C.runs(A,c0,'臺中市').map(()=>X[0])},{...Y,one:true,T:[T[2]]},{...Y,R:[],X:[]}]){const s=txt(o),B=C.report(o);ok(!no.test(s)&&C.CREDIT.every(q=>s.includes(JSON.stringify(q).slice(1,-1)))&&C.ABOUT.every(q=>s.includes(q))&&/不是實測/.test(s)&&!/undefined|NaN|null,/.test(s),'報告：沒有座標、頻率、地址；出處、限制都有寫'+(s.match(no)||s.match(/undefined|NaN/)||''));
      const H=B.filter(b=>b.t==='h'&&!b.lv).map(b=>b.s);ok(H.length>4&&H.every((h,i)=>h.startsWith('一二三四五六七八'[i]+'、'))&&B.filter(b=>b.t==='table').every(b=>b.rows.every(r=>r.length===b.head.length&&r.every(v=>typeof v==='string'))&&b.w.reduce((a,v)=>a+v,0)===100&&b.al.length===b.head.length),'報告：標題照順序、每張表的欄位對得起來：'+H)}
    {/* 一段都沒列：還有零星的不可以寫都清楚；真的都清楚才寫 */const o={...Y,R:[],X:[]},all=Object.fromEntries(Object.entries(M).map(([k,q])=>[k,{...q,m:q.m.map(()=>C.GOOD+5)}])),a=txt(o),b=txt({...o,M:all});ok(/零星幾處弱訊或收不到/.test(a)&&!/都清楚/.test(a)&&!/清楚 100%/.test(a)&&/沿岸都清楚。/.test(b)&&/清楚 100%、弱訊 0%、收不到 0%/.test(b)&&!/零星/.test(b),'報告：沒有列出路段時，照涵蓋率說是真的都清楚，還是有零星幾處')}
    const s=txt(Y),K=C.report(Y);ok(s.includes('丁溪安檢所')&&s.includes('沒有算進去的 1 臺')&&K.filter(b=>b.t==='plan').length===6&&K.filter(b=>b.t==='plan').every(b=>b.loose),'沒算到的有講；一張總圖、每個縣市一張，Word 不會把標題留在前一頁');ok(['25 瓦（假設）','12 公尺"','9.6 公尺（照樓層估）','20 公尺（假設）'].every(q=>s.includes(q)),'報告：哪些數字是假設的、照樓層估的都有標');
    for(const f of [C.xlsx.xlsx(A,R,X),C.xlsx.far(T)]){const z=J(f.map(q=>[q.name,typeof q.data==='string'?q.data:Buffer.from(q.data).toString('utf8')]));ok(!/2[1-6]\.\d{3,}|12\d\.\d{3,}|155\.|undefined|NaN/.test(z)&&/安檢所/.test(z),'Excel：沒有座標、頻率')}}
  /* ---------- 能打多遠 ---------- */
  {const ring=(f,R=40)=>{const nr=C.rings(R),L=new Uint8Array(F.NA*nr);for(let a=0;a<F.NA;a++)for(let i=0;i<nr;i++)L[a*nr+i]=f(F.spot(i),a/2);return {lat:24.33,lng:120.56,R,nr,L,c:120}},best=t=>C.compass(t)[6][1],g=d=>(120-C.GOOD-3-50)*2,w=(120-C.WEAK-3-50)*2,x=(120-C.WEAK+5-50)*2;
    let q=best(ring(()=>g()));ok(q[0].d===40&&q[0].more&&q[1].more&&C.far(q[0])==='40 公里以上','算的範圍裡都清楚：說「40 公里以上」');q=best(ring(d=>d<=5?g():d<=12?w:x));ok(q[0].d===5&&!q[0].more&&q[1].d===12&&!q[1].more&&C.far2(q)==='清楚 5 公里，弱訊到 12 公里','打得到哪裡就說哪裡：'+C.far2(q));
    q=best(ring(d=>d<=7?g():0));ok(q[0].more&&Math.abs(q[0].d-7)<.21&&/以上/.test(C.far(q[0])),'走到沒有資料的地方還很清楚：要說「以上」，不可以說只到那裡：'+J(q));q=best(ring(d=>d>4.95&&d<5.25?x:g()));ok(q[0].d===40,'中間斷掉 300 公尺又通的不算斷');q=best(ring(()=>x));ok(q[0].d===0&&!q[0].more&&C.far(q[0])==='不到 100 公尺','完全打不出去');
    /* 往海上是往西；往北、往南不可以寫反 */{const d=ring(()=>x),T0={...d,L:d.L.map((_,i)=>{const a=(i/d.nr|0)/2,e=F.spot(i%d.nr);return a>260&&a<340?g():e<=(a<120||a>=340?16:5)?g():x})},r=C.reach(T0,A);ok(r.sea[0].d===40&&r.n[0].d>r.s[0].d+5,'往海上、往北、往南各是哪一邊：'+J([r.sea[0].d,r.n[0].d,r.s[0].d]));const t2={...d,L:d.L.map((_,i)=>{const a=(i/d.nr|0)/2;return a>20&&a<160?g():x})};ok(C.reach(t2,A).sea[0].d===0&&C.compass(t2)[2][1][0].d===40,'只有內陸那一邊通：往海上是 0')}
    const r=C.reach(ring(d=>d<=9?g():x),A);ok(r.sea&&Math.abs(r.sea[0].d-9)<.3&&r.n[0].d>7&&r.n[0].d<=11&&r.s[0].d>7&&!r.n[0].more,'沿著海邊、往海上：'+J(r));const u=C.reach(ring(()=>g(),60),A);ok(u.n[0].more&&u.s[0].more&&u.sea[0].more,'海岸線、範圍走完還通：都說「以上」');ok(!C.reach({...ring(()=>g()),lat:24.15,lng:120.9},A).sea,'離海很遠的只說四周平均')}
  /* ---------- 塗顏色、放號碼、剖面 ---------- */
  {const LA=Float64Array.from({length:60},(_,i)=>rad(24.7-i*.014)),LN=Float64Array.from({length:50},(_,i)=>rad(120.2+i*.014)),p=C.paint(A,T,LA,LN,[1,2,3]),q=C.paint(A,T,LA,LN,[]);ok([1,2,3].every(k=>p.includes(k))&&!q.includes(3)&&p.every((v,i)=>v===3?!q[i]:v===q[i]),'收不到的只標在海邊和近海');
    let bad=0;for(let t=0;t<300;t++){const P=Array.from({length:1+rnd(25)},()=>({x:rnd(400),y:rnd(600)})),NO=Array.from({length:rnd(4)},()=>{const x=rnd(300),y=rnd(500);return [x,y,x+20+rnd(80),y+20+rnd(60)]}),B=C.marks(P,400,600,NO).filter(Boolean).map(({x,y})=>[x-12,y-12,x+12,y+12]);[...B].forEach((b,i)=>{if(b[0]<0||b[1]<0||b[2]>400||b[3]>600||[...NO,...B.slice(0,i)].some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]))bad++})}ok(!bad,'號碼不會疊在一起、不蓋到按鈕、不超出地圖');
    const e=E.link({lat:24.6,lng:120.73,d:12,th:2.4,f:150,hT:12,hR:1.5},true),s=C.slice(e,12,1.5);ok(!/NaN|undefined/.test(s)&&(s.match(/<path/g)||[]).length===6&&/公里<\/text>/.test(s),'剖面圖');{const n=900,p={...prof(n),d:44.95};p.T[401]=12;ok(/class="t" d="M/.test(C.slice(p,10,1.5)),'路很長、點合在一起時，只有一格寬的防風林也要看得到')}ok(!E.link({lat:24.6,lng:120.73,d:60,th:PI/2,f:150,hT:12,hR:1.5}),'超出資料的那一條路：說沒有資料')}
}
/* 換頁的路線 */
{const J=JSON.stringify,e=(name,pid=null,iid=null)=>({name,pid,iid,t:'',y:5}),li=PA.HOME,st=e('station','a'),so=e('sort','a'),td=e('tidy');
  let q=PA.go([],li,st);ok(q.L.length===1&&q.L[0]===li&&q.old===null,'首頁 → 某一臺');q=PA.go(q.L,st,so);ok(J(q.L.map(z=>z.name))==='["list","station"]','→ 整理照片');
  const b=PA.go(q.L,so,st);ok(J(b.L.map(z=>z.name))==='["list"]'&&b.old===st,'點到上一頁＝返回：不會多一層，記得上次停在哪裡');ok(J(PA.go(q.L,so,e('station','b')).L.map(z=>z.name))==='["list","station","sort"]'&&J(PA.go([li,st],so,e('station','b'),1).L.map(z=>z.name))==='["list","station"]','swap：複製成新的一臺以後，不會回到舊的那一頁');
  ok(!PA.go([li,st],so,e('list')).L.length&&PA.go([li],st,e('station','a')).old===null&&PA.go([li],st,e('station','a')).L.length===1,'回首頁就清空；點自己不會多一層');
  const L=[li,td,st];ok(PA.back(L,()=>true).to===st&&PA.back(L,z=>z.name!=='station').to===td&&PA.back(L,()=>false).to===li&&PA.back([],()=>true).to===li&&L.length===3,'刪掉的那一頁跳過，都沒有了就回首頁；傳進來的不動');
  const r=RND(35),P=[td,...['a','b','c'].flatMap(i=>[e('station',i),e('sort',i)]),e('look'),e('tidy',null,'sn')];let bad=0;for(let t=0;t<400;t++){let L=[],now=li;for(let i=0;i<40;i++){const s=J(L);if(r(4)){const to=P[r(P.length)],w=PA.go(L,now,to,!r(6));if(J(L)!==s||w.L.some((a,i)=>w.L.some((c,j)=>i!==j&&PA.same(a,c)))||w.L.some(a=>PA.same(a,to)))bad++;if(!PA.same(now,to)){L=w.L;now=to}}else{const w=PA.back(L,()=>!!r(5));L=w.L;now=w.to}}
      let k=0;while(now!==li&&k++<60){const w=PA.back(L,()=>true);L=w.L;now=w.to}if(now!==li)bad++}ok(!bad,'亂點 400 輪：同一頁不會疊兩層，一直按返回一定回得到首頁');
  const c=PA.clean([{name:'station',pid:'a',iid:null,t:'sv',y:120.5,f:'host',to:'__bt',s:{k:'ant'}},{name:'<b>'},{name:'list',y:-5},null,5,{name:'sort',pid:{}},{name:'look',y:'亂',t:5}]);ok(c.length===3&&c[0].y===120.5&&c[0].f==='host'&&c[0].to==='__bt'&&c[0].s.k==='ant'&&c[1].y===0&&c[2].y===0&&c[2].t===''&&!PA.clean('壞掉').length&&PA.clean(Array.from({length:90},()=>e('look'))).length===40,'上次記的位置：看不懂的不收：'+J(c));
  ok(SW.dir(5,3,50)===''&&SW.dir(20,4,80)==='back'&&SW.dir(-20,2,80)==='no'&&SW.dir(14,10,80)==='no'&&SW.dir(3,20,80)==='no'&&SW.dir(30,2,900)==='no','滑的方向：往右才算；往左、斜的、上下捲、按住很久才動（選字）都不算');
  ok(SW.ok(90,10,600)&&SW.ok(45,5,70)&&!SW.ok(45,5,400)&&!SW.ok(20,2,20)&&!SW.ok(100,90,300)&&!SW.ok(-90,0,100),'放開時：拉得夠遠或很快甩一下才算，又拉回來、歪掉的不算')}
  /* 兩個同名的函式，後面的會蓋掉前面的，語法檢查抓不到（v29 差點讓「存到相簿」壞掉） */
  {const h=require('../tools/build-radio.js').build()['index.html'].toString('utf8'),n=new Map();for(const m of h.matchAll(/^(?:async )?function\*? ?(\w+)/gm))n.set(m[1],(n.get(m[1])||0)+1);const d=[...n].filter(q=>q[1]>1).map(q=>q[0]);ok(n.size>400&&!d.length,`沒有同名的函式（${n.size} 個）：${d}`)}
  console.log(`${fail?'✗':'✓'} 自我測試：通過 ${pass}、失敗 ${fail}`);process.exit(fail?1:0)
})();
