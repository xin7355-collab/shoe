/* 涵蓋：地圖頁的第三個分頁。每一臺能打多遠、涵蓋率多少、哪一段海邊是弱訊或收不到、被什麼擋住、怎麼樣會好。
 * 怎麼算在 radio/rf.js（純邏輯）；這裡是畫面、下載地形檔、排隊交給背景算。由 tools/build-radio.js 接進無線電大師，要接在「地圖」後面 */
/* ---------- 使用者改過的數字 ----------
 * 另外存一筆（radio:rf），不放進設備資料：舊版存檔會丟掉不認得的欄位。匯入時每一臺各看誰新 */
const RFK='radio:rf',RFERR='讀不到之前改過的無線電數字，請關閉 App 再重新打開。';
/* CV＝這個分頁現在的樣子：C 改過的數字、un 可以復原的、I 地形檔的目錄、E 引擎（只拿來問要哪幾塊，地形本身在背景那邊）、A 海岸線、
 *   T 要算的每一臺（由北到南）、lost 算不了的（不知道在哪裡…）、res 算過的一圈（key → {L,wet}）、ok 全部算好了沒、M 各圈每一格最好的是哪一臺、R 不通的路段、X 那些路段的原因（fin＝都查好了）、
 *   pt 點了哪裡、bad 為什麼算不了（re＝再試一次有用）、sig 上次算好的是哪些（html＝那時候的內容）、done 上次查完的結果（沒改東西就直接用，回到這一頁才不會卡一下） */
const CV={C:COV.clean(null),err:false,un:[],I:null,E:null,A:null,raw:new Map(),res:new Map(),run:0,T:[],lost:[],plan:0,all:0,ok:false,M:{},cl:[],R:[],X:[],fin:false,hit:[],say:'',bad:'',re:false,at:0,of:0,pt:null,hold:false,sig:'',html:'',done:null};
{const {load,val,pack,unpack,joined,keep}=RX;Object.assign(RX,{
  async load(){await load();const v=await store.get(RFK);if(v===null)CV.err=true;else CV.C=COV.clean(v)},
  val:k=>k===RFK?CV.C:val(k),
  /* 只備份其中幾臺時，只帶那幾臺自己的數字；共用的那一組 u 是 0，匯入時不會蓋掉對方的 */
  pack(st){const o=pack(st);if(CV.err)throw new Error(RFERR);const ids=new Set(st.map(x=>x.id)),C={...(st===radio.st?CV.C:COV.clean(null)),x:Object.fromEntries(Object.entries(CV.C.x).filter(([k])=>ids.has(k)))};return COV.empty(C)?o:{...o,rf:C}},
  unpack(o,list){const u=unpack(o,list),inc=o&&o.rf?COV.clean(o.rf):null;if(!inc||COV.empty(inc))return u;if(CV.err)throw new Error(RFERR);const C=COV.merge(CV.C,inc);
    return JSON.stringify(C)===JSON.stringify(CV.C)?u:{puts:[...u.puts,[RFK,C]],done(){const s=u.done();CV.C=C;CV.un=[];return `${s}、無線電的數字`}}},
  /* 好幾臺合成一臺：不見的那幾臺在這裡改過的數字，留下來的沒有的就接過來。原本那幾筆留著，之後按「復原」拆回來也還在 */
  joined(to,from){joined(to,from);const L=from.map(id=>CV.C.x[id]).filter(Boolean);if(CV.err||!L.length)return;CV.C={...CV.C,x:{...CV.C.x,[to]:{...Object.assign({},...L.reverse()),...CV.C.x[to],u:Date.now()}}};CV.un=[];later(RFK)},
  /* 看哪裡、對方用什麼是這支手機自己選的，匯入備份不要換掉 */
  keep:(o,n)=>({...keep(o,n),...(o.cov?{cov:o.cov}:{})})})}
const cvOpt=()=>COV.opt(settings),cvSave=o=>{settings.cov={...cvOpt(),...o};saveSettings()};
/* 改數字：換一份新的（舊的留著復原），存起來再算一次。沒有真的改到就不動 */
function cvPut(C,say,id){if(CV.err)return toast(RFERR),false;if(JSON.stringify(C)===JSON.stringify(CV.C))return false;CV.un.push({C:CV.C,say,id});if(CV.un.length>20)CV.un.shift();CV.C=C;later(RFK);return true}
const cvDel=(o,k)=>{const n={...o};delete n[k];return n};
/* ---------- 地形檔 ----------
 * 網址帶版本（geo/1/），內容不會變：自己存一份，不經過離線程式（換版時才不會跟著清掉），之後沒有網路也能算。
 * 一次最多下載 6 個；失敗的隔 1、2、4 秒再試，還是不行就說出來、讓使用者再按一次 */
const GEOV=1,GEOC='radio-geo-',cvWait=ms=>new Promise(r=>setTimeout(r,ms));
async function cvBox(){try{const c=await caches.open(GEOC+GEOV);if(!cvBox.ok){cvBox.ok=true;for(const k of await caches.keys())if(k.startsWith(GEOC)&&k!==GEOC+GEOV)await caches.delete(k)}return c}catch(_){return null/* 無痕模式：不存，一樣能算 */}}
async function cvGet(f){const u=new URL(`geo/${GEOV}/${f}`,location.href).href,c=await cvBox();if(c){const h=await c.match(u).catch(()=>null);if(h)return h.arrayBuffer()}
  for(let i=0;;i++){const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),30000);
    try{const r=await fetch(u,{signal:ctl.signal});if(!r.ok)throw Object.assign(new Error(`伺服器回應 ${r.status}`),{web:true,no:r.status<500&&r.status!==429});const b=await r.arrayBuffer();if(c)await c.put(u,new Response(b.slice(0))).catch(()=>{/* 空間不夠：下次再下載 */});return b}
    catch(err){if(i>2||err.no)throw Object.assign(err,{get:true})}finally{clearTimeout(t)}await cvWait(1000*2**i)}}
/* 出錯時說是什麼問題、能做什麼。瀏覽器自己的錯誤訊息是英文，不拿來用 */
const cvErr=(err,act)=>err&&err.torn?`地形檔不完整，已經丟掉了。請再${act}，會重新下載。`:err&&err.get?`地形資料${err.left?`還有 ${err.left} 個檔案`:''}下載不了。${navigator.onLine===false?'現在沒有網路，到有訊號的地方':err.web?`網站暫時有問題（${err.message}），過幾分鐘`:'訊號不好，到訊號好一點的地方'}再${act}。`:`算到一半停下來了（${err&&err.message||err}），請再${act}。`;
const cvUn=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
/* 目錄和海岸線：打開這個分頁時讀一次 */
const cvToss=f=>cvBox().then(c=>c&&c.delete(new URL(`geo/${GEOV}/${f}`,location.href).href)).catch(()=>{});
async function cvIndex(){if(CV.A)return;const L=['index.json','zone.bin'],[a,z]=await Promise.all(L.map(cvGet));
  try{const I=JSON.parse(new TextDecoder().decode(a)),A=COV.area(I,await cvUn(z));CV.E=RF.engine(I);CV.I=I;CV.A=A}catch(_){/* 存到的不是地形檔（公用 Wi-Fi 的登入頁、存到一半）：丟掉，再試一次就會重新下載 */await Promise.all(L.map(cvToss));throw Object.assign(new Error('檔案不完整'),{torn:true})}}
/* 有一塊是壞的，其他的可能也是（同一次下載到的登入網頁）：全部解開看一遍，壞的一起丟掉，再試一次就好，不用一塊按一次。
 * 手機裡存著、這次還沒用到的也要看。看的時候使用者可能已經按了「再試一次」，換成新下載的了：只丟自己看過的那一份 */
let cvChk=null;const cvCheck=()=>cvChk||(cvChk=(async()=>{const bad=async b=>{try{RF.tile(await cvUn(b));return false}catch(_){return true}};for(const [k,b] of [...CV.raw])if(await bad(b)&&CV.raw.get(k)===b)CV.raw.delete(k);
  const c=await cvBox();if(c)for(const q of await c.keys())if(/\d-\d+\.bin$/.test(q.url)&&await bad(await (await c.match(q)).arrayBuffer()))await c.delete(q)})().catch(()=>{}).finally(()=>{cvChk=null}));
/* 要用到的幾塊。raw＝還沒解開的（全部 2.7 MB），解開的只放在背景那邊。有一塊試了好幾次都不行就停：網路斷掉時，不要讓人等幾十塊都試完 */
async function cvTiles(K,tick=()=>{}){const Q=K.filter(k=>!CV.raw.has(k)),no=[];let n=0;const one=async()=>{while(Q.length&&!no.length){const k=Q.shift();try{CV.raw.set(k,await cvGet(k+'.bin'))}catch(err){no.push(err);continue}tick(++n)}};
  await Promise.all(Array.from({length:6},one));if(no.length)throw Object.assign(no[0],{left:no.length+Q.length})}
/* ---------- 背景計算 ----------
 * 一臺要算半秒到兩秒，放在 Worker 裡畫面才不會卡住。收到什麼就做什麼：I 換目錄、k 放進一塊地形、s 算一圈、Q 算幾條路。
 * 引擎整個用 toString() 搬過去，不另外放一個檔案：兩邊一定是同一版。開不了 Worker 的手機就在這一頁分段算（慢一點，slow） */
function RFJOB(RF,post){let E=null,p=Promise.resolve();const un=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return m=>{p=p.then(async()=>{try{if(m.I)E=RF.engine(m.I);else if(m.k)E.put(m.k,await un(m.b));
    else if(m.s){const o=new Uint8Array(RF.NA*RF.rings(m.s.R));for(let a=0;a<RF.NA;a+=16){E.sweep(m.s,a,a+16,o);if(m.slow)await new Promise(r=>setTimeout(r))}post({id:m.id,r:{L:o,wet:E.wet(m.s)}},[o.buffer])}
    else post({id:m.id,r:m.Q.map(q=>E.link(q,m.full))})}catch(err){post({id:m.id,k:m.k,err:String(err&&err.message||err)})}})}}
const CW={L:[],q:[],id:0,tm:0};
function cvCrew(){if(CW.L.length)return CW.L;const n=Math.max(1,Math.min(3,(navigator.hardwareConcurrency||3)-1));
  for(let i=0;i<n;i++){const w={has:new Set(),job:null},got=m=>cvGot(w,m);
    try{if(!CW.src)CW.src=URL.createObjectURL(new Blob([`const f=(${RFJOB})((${RFCORE})(),(m,t)=>postMessage(m,t));onmessage=e=>f(e.data)`],{type:'text/javascript'}));const k=new Worker(CW.src);k.onmessage=e=>got(e.data);k.onerror=()=>got({err:'背景計算停掉了'});w.send=m=>k.postMessage(m);w.end=()=>k.terminate()}
    catch(_){if(CW.L.length)break;const f=RFJOB(RF,got);w.send=m=>f({...m,slow:1});w.end=()=>{};CW.L.push(w);break}
    CW.L.push(w)}for(const w of CW.L)w.send({I:CV.I});return CW.L}
/* 收工：背景那邊每個都放著解開的地形（十幾 MB），一陣子沒用就關掉，把記憶體還給手機。
 * 還在算的不可以關：算到一半切去別的 App，回來時計時馬上就到期，關掉的話那一臺永遠等不到結果，畫面會一直停在「正在算」 */
function cvRest(){if(CW.L.some(w=>w.job))return cvPump();for(const w of CW.L)w.end();CW.L=[];CW.q=[]}
function cvGot(w,m){const j=w.job;/* 某一塊解不開：這一次的工作不算數，由 cvAsk 去把壞的丟掉 */if(m.k){w.has.delete(m.k);w.bad='檔案不完整';return}
  if(!j)return;w.job=null;if(w.bad||m.err){j.rej(Object.assign(new Error(w.bad||m.err),{torn:!!w.bad}));w.bad=''}else j.res(m.r);cvPump()}
function cvPump(){clearTimeout(CW.tm);for(const w of cvCrew()){if(w.job||!CW.q.length)continue;const j=CW.q.shift();w.job=j;for(const k of j.K)if(!w.has.has(k)){w.has.add(k);w.send({k,b:CV.raw.get(k)})}w.send({...j.m,id:++CW.id})}CW.tm=setTimeout(cvRest,90000)}
/* m＝{s} 或 {Q,full}；at＝要用到哪幾個地方的地形 [{lat,lng,R}]。還沒下載的會先下載 */
async function cvAsk(m,at){const K=[...new Set(at.flatMap(s=>CV.E.need(s,s.R)))];await cvTiles(K);try{return await new Promise((res,rej)=>{CW.q.push({m,K,res,rej});cvPump()})}catch(err){if(err.torn)await cvCheck();throw err}}
/* ---------- 要算哪幾臺 ----------
 * 知道在哪裡的固定臺（站臺解鎖了才有：trAll 沒有藏起來的種類）。只知道鄉鎮市區、只知道跟誰同一隊的不算：差幾公里，算出來是錯的。
 * plan＝名單上還沒建立的單位也一起算（都用假設的數字），看全部裝好之後會怎樣 */
const CVAT=['geo','ph','ro','unit'];
function cvList(){const o=cvOpt(),L=[],lost=[];for(const s of trAll())for(const x of s.X)if(x.kind==='fixed'||x.kind==='site'){const g=x.geo&&x.geo.lat!=null?x.geo:CVAT.includes(s.pb)?s.p:null;(g?L:lost).push({id:x.id,x,g})}
  const N=RADIO.names([...L,...lost].map(q=>q.x)),P=rlM().M.rows.filter(r=>r.st==='miss'&&r.e.lat!=null&&!ROSTER.doubt(r.e)).map(r=>({id:'r'+r.i,g:r.e,n:rlName(r.e),plan:true}));for(const q of [...L,...lost])q.n=N.get(q.id);
  const one=L.find(q=>q.id===o.w),w=one?o.w:o.w==='plan'&&P.length?'plan':'all',S=one?[one]:w==='plan'?[...L,...P]:L;
  /* 地形資料只有苗栗到嘉義的沿海：不在裡面的講出來，不要算成「到處都收不到」 */const on=t=>!CV.E||CV.E.at(t),T=S.map(q=>cvStn(q,o.r)).sort((a,b)=>b.lat-a.lat);
  Object.assign(CV,{w,all:L.length,plan:P.length,pick:L.map(q=>[q.id,q.n]),T:T.filter(on),lost:[...(one?[]:lost.map(q=>{const may=rlMay([q.x]);return {n:q.n,id:q.id,go:may?'rlAsk':'cvGeo',why:may?`名單上的「${may}」可能就是它，點這裡去確認，就有位置`:'不知道在哪裡，點這裡填座標'}})),...T.filter(t=>!on(t)).map(t=>({n:t.n,id:t.plan?'':t.id,go:'cvSee',why:'不在苗栗到嘉義的沿海，還沒有那裡的地形資料'}))]})}
/* 一臺：位置、用的數字、跟對方之間最多可以損失幾 dB（c）。key 一樣＝那一圈算過了，只改功率、增益不用重算 */
function cvStn(q,k){const p=COV.spec(q.x||{id:'',kind:'fixed'},CV.C),v=p.v,r=COV.peer(k,v.b,CV.C),b=COV.budget(v,r),f=COV.freq(v.b),R=COV.range(v,r);
  return {...q,...p,lat:q.g.lat,lng:q.g.lng,r,rc:k==='h'||k==='i'?COV.peer('c',v.b,CV.C):null,b,c:b.c,f,R,nr:COV.rings(R),key:[q.g.lat.toFixed(5),q.g.lng.toFixed(5),f,v.h,r.h,R].join()}}
const cvHave=()=>CV.T.filter(t=>{const r=CV.res.get(t.key);if(r)t.L=r.L;return !!r});
/* ---------- 開始算 ----------
 * 進這個分頁、換了要看的、改了數字都走這裡；算過的直接用。每次換一個號碼，舊的那一輪自己停下來；離開這個分頁也停（回來再接著算） */
const cvOn=run=>run===CV.run&&view.name==='map'&&MP.tab==='c';
async function cvGo(){const run=++CV.run;CW.q=[];cvList();Object.assign(CV,{ok:false,fin:false,bad:'',re:false,M:{},cl:[],R:[],X:[],at:0,of:0});if(!CV.T.some(t=>'v:'+t.id===MP.sel))MP.sel='';
  const tell=s=>{CV.say=s;cvStat()},box=$('#cvr'),same=CV.sig===cvSig();if(box)box.classList.toggle('old',!same&&!!CV.sig);if(!CV.T.length){cvFill();return tell('')}
  if(typeof DecompressionStream==='undefined'){CV.bad='這支手機的系統太舊，算不了涵蓋。到「設定 → 一般 → 軟體更新」更新到 iOS 16.4 以後就可以。';return tell('')}
  try{if(!CV.A){tell('正在下載海岸線…');await cvIndex();if(!cvOn(run))return;/* 有目錄才知道哪幾臺有地形資料 */cvList();mpPins()}if(!CV.T.length){cvFill();return tell('')}
    const todo=[...new Map(CV.T.filter(t=>!CV.res.has(t.key)).map(t=>[t.key,t])).values()];
    const K=[...new Set(todo.flatMap(t=>CV.E.need(t,t.R)))].filter(k=>!CV.raw.has(k));if(K.length){tell('正在讀取地形資料…');await cvTiles(K,n=>{if(cvOn(run)&&n%4===0){CV.at=n;CV.of=K.length;tell(`正在讀取地形資料（${n}／${K.length}）。第一次要下載，之後沒有網路也能算`)}})}
    CV.of=todo.length;CV.at=0;if(todo.length)tell(`正在算（0／${todo.length} 臺）…`);
    await Promise.all(todo.map(async t=>{if(!cvOn(run))return;const r=await cvAsk({s:{lat:t.lat,lng:t.lng,R:t.R,f:t.f,hT:t.v.h,hR:t.r.h}},[t]);CV.res.delete(t.key);CV.res.set(t.key,r);
      /* 一臺的結果約 0.2 MB：留最近的 150 份，換來換去不用重算，又不會越積越多 */for(const k of CV.res.keys()){if(CV.res.size<=150)break;CV.res.delete(k)}
      if(!cvOn(run))return;CV.at++;tell(`正在算（${CV.at}／${todo.length} 臺）…`);cvSoon()}));
    if(!cvOn(run))return;await cvDone(run)}
  catch(err){cvFail(run,err)}}
function cvFail(run,err){if(cvOn(run)){Object.assign(CV,{re:true,bad:cvErr(err,'按「再試一次」'),say:''});cvStat()}}
/* 算到一半先把算好的畫出來 */
let cvRaf=0;const cvSoon=()=>{if(!cvRaf)cvRaf=setTimeout(()=>{cvRaf=0;if($('#cvo')&&MP.W)cvDraw()},250)};
/* 全部算好：涵蓋率、不通的路段、每一臺多遠；再去問每一段為什麼不通、怎麼樣會好 */
async function cvDone(run){/* 換縣市時也走這裡：路段換了一批，原因要重新查，查完以前不可以匯出；選到的那一段也不是同一段了 */CV.fin=false;if(MP.sel.startsWith('g:')){MP.sel='';mpCardSet()}const T=cvHave(),A=CV.A,o=cvOpt(),z=COV.rx(o.r).z,k=CV.k=z.includes(1)?1:3,sig=cvSig(),D=CV.done;
  if(D&&D.sig===sig){T.forEach((t,i)=>Object.assign(t,D.T[i]));Object.assign(CV,D.v,{ok:true,fin:true,say:''});cvFill();if($('#cvo'))mpDraw();return}
  for(const t of T){t.wet=CV.res.get(t.key).wet;t.far=COV.reach(t,A)}
  for(const q of z)CV.M[q]=COV.many(T,A.z[q].la,A.z[q].ln);CV.cl=COV.line1(A,k,CV.M[k].m);CV.a=!cvOne()&&COV.counties(A).includes(o.a)?o.a:'';CV.R=cvOne()?[]:COV.runs(A,CV.cl,CV.a);CV.X=CV.R.map(()=>null);CV.ok=true;cvLine();CV.say='';cvFill();if($('#cvo'))mpDraw();
  const R=CV.R,Q=R.map(r=>COV.ask(A,k,r,CV.M[k],T));await Promise.all(Q.map(async(q,i)=>{if(!q)return;const D=await cvAsk({Q:q.Q},q.Q.map(s=>({lat:s.lat,lng:s.lng,R:s.d}))),x=COV.answer(q,D,T);x.K=T[q.K];if(cvOn(run)&&CV.R===R)CV.X[i]=x}));
  if(cvOn(run)&&CV.R===R){CV.fin=true;CV.done={sig,T:T.map(({wet,far})=>({wet,far})),v:{M:CV.M,cl:CV.cl,a:CV.a,R,X:CV.X}};cvFill();mpCardSet()}}
/* ---------- 畫在地圖上 ----------
 * 顏色畫在一張小畫布（一格 3 點）再放大；手指拖著的時候用粗的（一格 8 點），放開才畫細的。收不到的用斜線：不是只靠顏色分 */
const CVC=[null,[15,139,108,100],[219,132,0,112],[180,35,24,150]];
/* 縣市的形狀（手機裡本來就有的簡圖） */
function cvLand(g,v,W,H){g.beginPath();for(const q of MAP.land())for(const R of q.P)R.forEach((p,i)=>{const a=MAP.px(v,W,H,{lng:p[0],lat:p[1]});i?g.lineTo(a.x,a.y):g.moveTo(a.x,a.y)})}
/* 對方是船：陸地上的顏色擦掉，不然看起來像是陸地也收得到。k＝一格幾點 */
function cvWash(g,v,W,H,k){if(COV.rx(cvOpt().r).z[0]!==3)return;g.save();g.scale(1/k,1/k);g.globalCompositeOperation='destination-out';cvLand(g,v,W,H);g.fill();g.restore()}
/* 一格一個數字（COV.paint）變成顏色；n＝斜線幾格寬 */
function cvInk(o,W,H,n){const d=new ImageData(W,H);for(let r=0,i=0;r<H;r++)for(let q=0;q<W;q++,i++){const p=CVC[o[i]];if(!p)continue;const j=i*4;d.data[j]=p[0];d.data[j+1]=p[1];d.data[j+2]=p[2];d.data[j+3]=o[i]===3&&(r+q)%(2*n)<n?50:p[3]}return d}
function cvDraw(still){const c=$('#cvo'),s=$('#cvc');if(!c||!s||!MP.W)return;s.setAttribute('viewBox',MAP.box(MP.v,MP.W,MP.H).join(' '));const T=CV.A?cvHave():[];if(!T.length){c.width=c.height=1;return}
  const k=still===false?8:3,W=Math.ceil(MP.W/k),H=Math.ceil(MP.H/k),R=Math.PI/180,LA=Float64Array.from({length:H},(_,r)=>MAP.geo(MP.v,MP.W,MP.H,0,(r+.5)*k).lat*R),LN=Float64Array.from({length:W},(_,q)=>MAP.geo(MP.v,MP.W,MP.H,(q+.5)*k,0).lng*R),
    o=COV.paint(CV.A,T,LA,LN,CV.ok&&!cvOne()?COV.rx(cvOpt().r).z:[]);
  c.width=W;c.height=H;c.style.width=W*k+'px';c.style.height=H*k+'px';const g=c.getContext('2d');g.putImageData(cvInk(o,W,H,Math.max(2,Math.round(9/k))),0,0);cvWash(g,MP.v,MP.W,MP.H,k)}
/* 海岸線：清楚的細線、弱訊的虛線、收不到的粗線。cvCoast＝[[哪一種, [[經度,緯度]…]]…] */
function cvCoast(){const S=CV.A?CV.A.seg:[],o=[];if(CV.cl.length)for(let i=0;i<S.length-1;){let j=i;while(j<S.length-1&&CV.cl[j+1]===CV.cl[i])j++;o.push([CV.cl[i],S.slice(i,Math.min(j+2,S.length)).map(s=>[s.ln*180/Math.PI,s.la*180/Math.PI])]);i=j+1}return o}
function cvLine(){const el=$('#cvc');if(!el)return;const D=['','',''];if(!cvOne())for(const [k,P] of cvCoast())D[k]+=MAP.line(P);
  el.innerHTML=D[0]||D[1]||D[2]?`<path class="c" d="${D.join('')}"/><path class="k2" d="${D[2]}"/><path class="k1" d="${D[1]}"/><path class="k0" d="${D[0]}"/>`:''}
const cvOne=()=>CV.pick&&CV.pick.some(q=>q[0]===CV.w),
  /* 一開始看哪裡：全部的點；只看一臺時，它四周 18 公里 */
  cvView=()=>cvOne()?[-1,1].map(k=>({lat:CV.T[0]?CV.T[0].lat+k*.16:24,lng:CV.T[0]?CV.T[0].lng+k*.18:120.5})):CV.T,cvPins=()=>CV.T.map(t=>({id:'v:'+t.id,g:t,n:t.n,st:t.plan?'todo':'cv'}));
/* 路段的號碼放哪裡：選到的先放，再來是收不到的、長的。v、W、H＝哪一個畫面（螢幕上的、報告裡的圖），G＝設備的點。回傳 [{x,y,i 第幾段}] */
function cvPlace(v,W,H,NO,G,r=12){const at=i=>{const s=CV.A.seg[i];return MAP.px(v,W,H,{lat:s.la*180/Math.PI,lng:s.ln*180/Math.PI})},
  L=(CV.ok?CV.R:[]).map((q,i)=>({q,i})).sort((a,b)=>(MP.sel==='g:'+b.i)-(MP.sel==='g:'+a.i)||a.q.k-b.q.k||b.q.km-a.q.km);
  return COV.marks(L.map(({q})=>at(q.a+q.b>>1)),W,H,[...NO,...G.map(g=>[g.x-9,g.y-9,g.x+9,g.y+9])],r).map((p,j)=>p&&{...p,i:L[j].i}).filter(Boolean)}
/* 先放好號碼，設備的名稱再避開它。CV.hit＝點選用 */
const cvNos=(NO,G)=>(CV.hit=cvPlace(MP.v,MP.W,MP.H,NO,G)).map(({x,y})=>[x-12,y-12,x+12,y+12]);
function cvMarks(){const out=CV.hit.map(({x,y,i})=>`<i class="cvb k${CV.R[i].k}${MP.sel==='g:'+i?' on':''}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px">${i+1}</i>`);
  if(MP.sel==='p'&&CV.pt){const q=MAP.px(MP.v,MP.W,MP.H,CV.pt.g);out.push(`<i class="cvx" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px"></i>`)}return out.join('')}
/* 點地圖：號碼和設備的點都在附近時，離手指近的那一個 */
function cvTap(x,y,g){let b=null,d=g?Math.hypot(g.x-x,g.y-y):24;for(const h of CV.hit){const q=Math.hypot(h.x-x,h.y-y);if(q<d){d=q;b=h}}if(b)cvSeg(b.i);else if(g&&g.L.length<2){const p=g.L[0].p;MP.sel=p.id;mpCardSet();cvSee(p.g);mpDraw()}else return false;return true}
/* 卡片蓋住地圖下半：選到的地方被蓋住的話，把地圖往上推，不然看不到自己點了哪裡。要先放好卡片才知道它多高 */
const cvFree=()=>MP.H-($('#mpc').offsetHeight||0)-14;
function cvSee(g){const h=cvFree(),q=MAP.px(MP.v,MP.W,MP.H,g);if(q.y>h-22)MP.v=MAP.pan(MP.v,0,h/2-q.y)}
function cvSeg(i,far){const r=CV.R[i];if(!r)return;const P=CV.A.seg.slice(r.a,r.b+1).map(s=>({lat:s.la*180/Math.PI,lng:s.ln*180/Math.PI}));MP.sel='g:'+i;mpCardSet();if(far)MP.v=MAP.fit(P,MP.W,MP.H,{pad:[26,70,MP.H-cvFree()+14,50],max:13.5});else cvSee(P[P.length>>1]);mpDraw()}
/* 點空的地方：這裡收不收得到、最好的是哪一臺、中間被什麼擋住 */
async function cvSpot(x,y){const T=cvHave(),g=MAP.geo(MP.v,MP.W,MP.H,x,y);if(!T.length)return;const R=Math.PI/180,M=COV.many(T,Float64Array.of(g.lat*R),Float64Array.of(g.lng*R));let t=T[M.who[0]];if(!t)t=T.reduce((a,b)=>COV.way(b,g).d<COV.way(a,g).d?b:a);
  const w=COV.way(t,g),pt=CV.pt={g,t,w,r:null,err:''};MP.sel='p';mpCardSet();cvSee(g);mpDraw();if(w.d>90){pt.err='離得太遠，不用算也收不到。';return mpCardSet()}
  try{pt.r=(await cvAsk({Q:[{lat:t.lat,lng:t.lng,...w,f:t.f,hT:t.v.h,hR:t.r.h}],full:1},[{lat:t.lat,lng:t.lng,R:w.d}]))[0];if(!pt.r)pt.err='這裡沒有地形資料，算不出來。'}catch(err){pt.err=cvErr(err,'點一次')}if(CV.pt===pt&&MP.sel==='p')mpCardSet()}
/* ---------- 點了之後的卡片 ---------- */
const cvDeg=w=>COV.dir(w.th),cvBack=w=>({d:w.d,th:w.th+Math.PI});
function cvCard(id){const x='<button class="mpcx" data-act="mpClose" aria-label="關掉">✕</button>',box=h=>`<div class="panel mpc">${x}${h}</div>`;
  if(id==='c'){const L=CV.T.filter(t=>MP.cl.includes('v:'+t.id));return L.length?box(`<p><b>這裡有 ${L.length} 臺</b></p><div class="mpcl">${L.map(t=>`<button class="pbr" data-act="mpPick" data-id="v:${esc(t.id)}"><span>${esc(t.n)}<small>${t.plan?'名單上有，還沒建立':RADIO.KIND[t.x.kind].n}</small></span><i>›</i></button>`).join('')}</div>`):''}
  if(id==='p'&&CV.pt){const {t,w,r,err}=CV.pt,m=r?t.c-r.L:0,c=r?COV.cls(m):0,y=r?COV.why(r,t.c):[],L=r?[t.b.dn-r.L+COV.need(t.v.b,0),t.b.up-r.L+COV.need(t.v.b,1)]:[];
    return box(`<p><b>${r?`這裡${COV.SAY[c]==='弱訊'?'是弱訊':COV.SAY[c]}`:err?'算不出來':'正在算…'}</b><small>最好的是「${esc(t.n)}」，在這裡的${cvDeg(cvBack(w))}邊 ${COV.km(w.d)}</small></p>${r?COV.slice(r,t.v.h,t.r.h)+`<p class="note">${y.length?COV.causes(y)+'。':''}對方收到約 ${Math.round(L[0])} dBm，這一臺收到約 ${Math.round(L[1])} dBm。</p>`:err?`<p class="note">${esc(err)}</p>`:'<div class="cvz"></div>'}`)}
  if(id.startsWith('g:')){const i=+id.slice(2),r=CV.R[i],q=CV.X[i];if(!r)return '';return box(`<p><b>${i+1}. ${esc(COV.place(r))}</b><small>${CV.k===3?'外面的海上':'沿岸'}約 ${COV.km(r.km)}，${COV.grade(r)}</small></p><p class="note">${q?`${cvSegAt(r,q)}。${COV.causes(q.why)}。<br>${esc(COV.remedy(q,q.K.n,q.K.v.h))}`:CV.fin?'':'正在看是被什麼擋住…'}</p>`)}
  const t=CV.T.find(t=>'v:'+t.id===id);if(!t)return '';const f=t.far;
  return box(`<p><b>${esc(t.n)}</b><small>${t.plan?'名單上有，手機裡還沒建立':RADIO.KIND[t.x.kind].n}</small></p><p class="note">${f?cvFar(t):'還沒算好'}<br>${cvNums(t)}</p>${t.wet?'<p class="note" style="color:var(--danger)">座標落在海裡，可能填錯了。</p>':''}
    ${t.plan?'':`<div class="two"><button class="b" data-act="cvEdit" data-id="${esc(t.id)}">改數字</button><button class="b" data-act="cvOne" data-id="${esc(t.id)}">${cvOne()?'看全部':'只看這一臺'}</button></div><button class="b ghost" data-act="cvSee" data-id="${esc(t.id)}">開啟這一臺</button>`}`)}
const cvSegAt=(r,q)=>{const w=COV.near(CV.A,r,q.K);return `在「${esc(q.K.n)}」的${w.dir}邊 ${COV.km(w.d)}`};
const cvFar=t=>{const f=t.far,p=(n,q)=>`${n} ${COV.far(q[0])}（弱訊到 ${COV.far(q[1])}）`;return f.sea?[p('往海上',f.sea),p('沿著海邊往北',f.n),p('往南',f.s)].join('<br>'):p('四周平均',f.all)};
/* ---------- 用的數字 ----------
 * 每一格都看得出是從哪裡來的：自己改的、設備資料、照樓層估的、假設的 */
const CVN={w:{n:'功率',u:'瓦',o:[5,10,25,50,100]},h:{n:'天線離地',u:'公尺',o:[3,5,8,10,12,15,20,25,30,40,50]},g:{n:'天線增益',u:'dBi',o:[0,2,3,5,6,8,10]},l:{n:'饋線長度',u:'公尺',o:[5,10,15,20,25,30,40,50,60,80]}},CVS={own:'自己改的',dev:'設備資料',fl:'照樓層估的',all:'沒填的都用這個',std:'假設的'},CVB={dev:'資料',fl:'照樓層',all:'共用',std:'假設'};
const cvNums=t=>[['w','功率'],['h','天線離地'],['g','增益'],['l',`${t.v.t==='1/2'?'1/2':'400'} 饋線`]].map(([k,n])=>`${n} ${t.v[k]} ${CVN[k].u}${t.s[k]==='std'||t.s[k]==='all'?'（假設）':t.s[k]==='fl'?'（照樓層估）':''}`).join('、');
/* 一格選單：常用的數字，加上現在這個；最後一個「其他」才打字。v＝現在選的（空字串＝不改），base＝不改的話是多少 */
function cvSel(k,K,v,base,lab=CVN[k].n,O=CVN[k].o){const u=CVN[k].u,L=[...new Set([...O,...(v===''?[]:[+v])])].sort((a,b)=>a-b);return `<label class="fld"><span>${lab}</span><select data-cn="${K}">${kOpt([['',base],...L.map(n=>[String(n),`${n} ${u}`]),['~','其他（自己填）…']],String(v))}</select></label>`}
/* 選了「其他」：問一個數字。取消回傳 null */
const cvType=(k,now)=>new Promise(res=>{const {n,u}=CVN[k],[a,b]=COV.LIM[k],m=modal(`<p><b>${n}（${u}）</b></p><label class="fld"><span>${a} 到 ${b} 之間</span><input type="text" inputmode="${a<0?'text':'decimal'}" id="cvtv" autocomplete="off" value="${esc(now??'')}"></label><div class="sheet-row" style="margin-top:12px"><button class="b" data-r="0">取消</button><button class="b primary" data-r="1">確定</button></div>`,
  (e,mm)=>{const q=e.target.closest('[data-r]');if(!q)return;if(q.dataset.r!=='1'){mm.remove();return res(null)}const t=$('#cvtv').value.trim().normalize('NFKC'),v=t===''?NaN:+t;if(!(v>=a&&v<=b))return toast(`請填 ${a} 到 ${b} 之間的數字`);mm.remove();res(Math.round(v*100)/100)});m.addEventListener('click',e=>{if(e.target===m)res(null)})});
/* 一個數字要放進哪裡：d.w＝沒填的固定臺都用、r.h.w＝對方、x.<設備 id>.w＝這一臺自己的；b 結尾＝頻段。空字串＝拿掉，照原本的 */
function cvSet(K,v){const p=K.split('.'),C=CV.C,now=Date.now(),n=v===''||v==null,put=(o,k)=>n?cvDel(o||{},k):{...o,[k]:v};
  if(p[0]==='b')return {...C,b:n?'':v,u:now};if(p[0]==='d')return {...C,d:put(C.d,p[1]),u:now};if(p[0]==='r')return {...C,r:{...C.r,[p[1]]:put(C.r[p[1]],p[2])},u:now};return {...C,x:{...C.x,[p[1]]:{...put(C.x[p[1]],p[2]),u:now}}}}
const cvBand=(K,v,base)=>`<label class="fld"><span>頻段</span><select data-cn="${K}">${kOpt([['',base],...COV.BAND.map(b=>[b[0],b[1]])],v)}</select></label>`;
/* 下面那一塊：沒填的都用什麼、對方用什麼、哪些是假設的 */
function cvPanel(){const C=COV.clean(CV.C),o=cvOpt(),S=COV.STD.fixed,T=CV.T.filter(t=>!t.plan),F=T.filter(t=>t.k==='fixed'),rk=o.r==='i'?'h':o.r,b=T[0]?T[0].v.b:C.b||'v',pr=COV.peer(rk,b,{...C,r:{}}),q=C.r[rk]||{},d=C.d,base=(n,u)=>`假設 ${n} ${u}`;
  const src=Object.keys(CVN).map(k=>{const c={};for(const t of F)c[t.s[k]]=(c[t.s[k]]||0)+1;return F.length?`${CVN[k].n}：${Object.keys(CVS).filter(s=>c[s]).map(s=>`${c[s]} 臺${s==='all'||s==='std'?`沒填，用 ${d[k]??S[k]} ${CVN[k].u}`:CVS[s]}`).join('、')}`:''}).filter(Boolean);
  const t=T.find(t=>'v:'+t.id===MP.sel)||T[0];
  return `<summary>用什麼數字算的</summary><div class="pad stack">${CV.err?`<p class="note" style="margin:0;color:var(--danger)">${RFERR}</p>`:''}
    <b>固定臺沒填的，都用這些</b><div class="two">${cvSel('w','d.w',d.w??'',base(S.w,'瓦'))}${cvSel('h','d.h',d.h??'',base(S.h,'公尺'))}${cvSel('g','d.g',d.g??'',base(S.g,'dBi'))}${cvSel('l','d.l',d.l??'',base(S.l,'公尺'))}</div>${cvBand('b',C.b,'照設備資料，沒填的用 VHF')}
    ${src.length?`<p class="note" style="margin:0">${src.join('<br>')}</p>`:''}
    <b>${COV.rx(rk).n.replace(/（.*/,'')}</b><div class="two">${cvSel('w',`r.${rk}.w`,q.w??'',base(pr.w,'瓦'))}${cvSel('h',`r.${rk}.h`,q.h??'',base(pr.h,'公尺'),'天線離地（水面）',[1,1.5,2,3,4,5,6,8,10,12,15,20])}</div>${cvSel('g',`r.${rk}.g`,q.g??'',base(pr.g,'dBi'),'天線增益，扣掉線損和身體擋到的',[-15,-10,-7,-5,-3,0,1,3])}
    ${t?`<p class="note" style="margin:0">${COV.stuck(t.b,COV.rx(o.r).n.replace(/（.*/,''))}</p>`:''}
    ${CV.un.length?`<button class="b" data-act="cvUndo">↶ 復原：${esc(/* 藏起來的那一種設備不可以說出名稱 */(u=>u.id&&!CV.pick.some(q=>q[0]===u.id)?'上一次改的':u.say)(CV.un[CV.un.length-1]))}</button>`:''}
    <p class="note" style="margin:0">要改某一臺自己的，點地圖上那一臺，按「改數字」。設備資料有填天線高度、饋線、樓層的，會自己照那個算。</p></div>`}
/* 一臺自己的數字：選了就先記著，按「完成」才存 */
async function cvEdit(id){const t=CV.T.find(t=>t.id===id);if(!t||!t.x||CV.err)return CV.err?toast(RFERR):undefined;const own={...(CV.C.x[id]||{})},B=COV.spec(t.x,{...CV.C,x:cvDel(CV.C.x,id)}),base=k=>`${CVB[B.s[k]]} ${B.v[k]} ${CVN[k].u}`;let C=CV.C;
  const m=modal(`<p><b>${esc(t.n)}</b></p><div class="stack" id="cved"></div><div class="sheet-row" style="margin-top:14px"><button class="b" data-r="0">取消</button><button class="b primary" data-r="1">完成</button></div>`,(e,mm)=>{const b=e.target.closest('[data-r]');if(!b)return;mm.remove();if(b.dataset.r==='1'&&cvPut(C,`「${t.n}」的數字`,id))cvRedo()});
  const draw=()=>{const o=C.x[id]||own;m.querySelector('#cved').innerHTML=`<div class="two">${Object.keys(CVN).map(k=>cvSel(k,`x.${id}.${k}`,o[k]??'',base(k))).join('')}</div>${cvBand(`x.${id}.b`,o.b||'',`${CVB[B.s.b]} ${COV.bandName(B.v.b)}`)}<p class="note" style="margin:0">可以先改改看會差多少，不會動到設備資料；之後按「復原」就回到原本的。</p>`};draw();
  m.addEventListener('change',async e=>{const K=e.target.dataset.cn;if(!K)return;e.stopPropagation();let v=e.target.value;const k=K.split('.').pop();if(v==='~'){v=await cvType(k,(C.x[id]||own)[k]);if(v===null)return draw()}const S=CV.C;CV.C=C;C=cvSet(K,v===''||k==='b'?v:+v);CV.C=S;draw()})}
/* 改了數字：下面那一塊和地圖都要跟著換，位置不要跳 */
function cvRedo(hold){const p=$('#cvp');CV.hold=!!hold;cvList();if(p)p.innerHTML=cvPanel();cvGo()}
/* ---------- 這個分頁 ---------- */
function cvStat(){const el=$('#cvs');if(!el)return;el.hidden=!CV.say&&!CV.bad;el.innerHTML=CV.bad?`<p>${esc(CV.bad)}</p>${CV.re?'<button class="b" data-act="cvTry">再試一次</button>':''}`:`${CV.of?`<progress max="${CV.of}" value="${CV.at}"></progress>`:''}<p>${esc(CV.say)}</p>`}
const CVOUT='<button class="b" data-act="cvOut">匯出涵蓋報告、地圖</button>',cvPc=(c,i)=>COV.pct(c)[i],cvBar=c=>{const p=COV.pct(c);return `<span class="cvr" role="img" aria-label="清楚 ${p[2]}%、弱訊 ${p[1]}%、收不到 ${p[0]}%">${[2,1,0].map(k=>p[k]?`<i class="k${k}" style="width:${p[k]}%"></i>`:'').join('')}</span>`};
/* 算好的數字：涵蓋率、不通的路段、各鄉鎮、每一臺多遠 */
function cvRes(){const T=CV.T,o=cvOpt(),A=CV.A,has=ROS.R.L.some(e=>!e.x);if(!T.length&&!CV.lost.length)return `<p class="note">還沒有算得出來的固定臺。到「名單」匯入單位名單、建立固定臺，或在設備資料填座標，這裡就會算。</p>`;
  const miss=CV.lost.length?`<details class="panel" data-sec="cvlost"${isOpen('cvlost',CV.lost.length<4||!T.length&&has)?' open':''}><summary>沒有算進去的（${CV.lost.length}）</summary>${CV.lost.map(q=>q.id?`<button class="pbr" data-act="${q.go}" data-id="${esc(q.id)}"><span>${esc(q.n)}<small>${esc(q.why)}</small></span><i>›</i></button>`:`<div class="pbr"><span>${esc(q.n)}<small>${esc(q.why)}</small></span></div>`).join('')}</details>`:'';
  /* 一臺都算不了：只給收起來的清單，看的人不知道要先做什麼。作法要看有沒有名單：已經匯入了還叫他去匯入，他會以為沒有匯進去 */
  if(!T.length){const n=CV.lost.filter(q=>q.go!=='cvSee').length,m=CV.lost.filter(q=>q.go==='rlAsk').length,how=!has?'最快的作法：到「名單」匯入單位名單，名稱對得起來的就會有位置。':m?`其中 ${m} 臺名單上可能就有，點下面去確認，就有位置${m<n?'；其他的要填座標':''}。`:'名單上沒有名稱對得起來的，點下面填座標。';return `<p class="note">${n?`有 ${n} 臺還不知道在哪裡，所以沒辦法算。${how}`:'不在苗栗到嘉義的沿海，還沒有那裡的地形資料，所以沒辦法算。'}</p>${n&&!has?'<button class="b primary" data-act="mpTab" data-v="r" style="margin-bottom:12px">到「名單」</button>':''}${miss}`}
  if(!CV.ok)return miss;const rx=COV.rx(o.r),bad=T.filter(t=>t.wet);
  const wet=bad.length?`<p class="note" style="color:var(--danger)">有 ${bad.length} 臺的座標落在海裡，可能填錯了：${esc(bad.slice(0,5).map(t=>t.n).join('、'))}</p>`:'';
  const far=L=>L.map(t=>`<button class="pbr" data-act="cvPin" data-id="${esc(t.id)}"><span>${esc(t.n)}<small>${cvFar(t)}</small></span><i>›</i></button>`).join('');
  if(cvOne()){const t=T[0];if(!t)return miss;return `<h2>${esc(t.n)}能打多遠</h2><div class="rls">${(t.far.sea?[['往海上',t.far.sea],['海邊往北',t.far.n],['海邊往南',t.far.s]]:[['四周平均',t.far.all]]).map(([n,q])=>`<span><b class="cvk">${COV.far(q[0]).replace(/ (公里|公尺)(以上)?/,'<i>$1$2</i>')}</b>${n}<small>弱訊到<br>${COV.far(q[1])}</small></span>`).join('')}</div>${wet}
  <details class="panel" data-sec="cvdir"${isOpen('cvdir',false)?' open':''}><summary>每個方向</summary>${COV.compass(t).map(([n,q])=>`<div class="pbr"><span>${n}<small>${COV.far2(q)}</small></span></div>`).join('')}</details>${CVOUT}${miss}`}
  const Z=rx.z.map(k=>[k,COV.rate(A,k,CV.M[k].m,CV.a)]),name=COV.ZN,sum=CV.R.reduce((a,r)=>a+r.km,0),where=CV.k===3?'海上':'沿岸',cs=COV.counties(A),full=COV.areaName(A,'');
  const G=rx.z.slice(0,2).map(k=>COV.rate(A,k,CV.M[k].m).T);
  return `<div class="cvh"><h2>涵蓋率</h2><select data-cv="a" aria-label="看哪個縣市">${kOpt([['',full],...cs.map(c=>[c,c])],CV.a)}</select></div>
  <div class="rls">${Z.map(([k,q])=>{const p=COV.pct(q.all);return `<span><b>${p[2]}%</b>${name[k]}<small>弱訊 ${p[1]}%<br>收不到 ${p[0]}%</small></span>`}).join('')}</div>
  <p class="note">照地形、房子、樹林估算，不是實測。</p>${wet}
  <h2>${where}不清楚的路段${CV.R.length?`（${CV.R.length} 段，共 ${COV.km(sum)}）`:''}</h2>
  ${CV.R.length?`<div class="panel">${CV.R.map((r,i)=>{const q=CV.X[i];return `<button class="pbr cvg" data-act="cvSegGo" data-i="${i}"><b class="cvb k${r.k}">${i+1}</b><span>${esc(COV.place(r))}<small>${COV.km(r.km)}，${COV.grade(r)}${q?`<br>${COV.causes(q.why)}。${cvSegAt(r,q)}`:''}</small></span><i>›</i></button>`}).join('')}</div>`:`<p class="empty">${COV.calm(Z.find(q=>q[0]===CV.k)[1].all,`${CV.a||full}的${where}`)}</p>`}
  <details class="panel" data-sec="cvtown"${isOpen('cvtown',false)?' open':''}><summary>每個鄉鎮市區</summary><div class="cvt">${A.towns.map((n,i)=>CV.a&&COV.county(n)!==CV.a?'':`<div><span>${esc(CV.a?n.slice(3):n)}</span>${G.map((g,j)=>`<p><small>${name[rx.z[j]]}</small>${cvBar(g[i])}<b>${cvPc(g[i],2)}%</b></p>`).join('')}</div>`).join('')}</div></details>
  <details class="panel" data-sec="cvfar"${isOpen('cvfar',false)?' open':''}><summary>每一臺能打多遠（${T.length}）</summary>${far(T)}</details>${CVOUT}${miss}`}
/* 換上新的結果。CV.hold＝正在改下面「用什麼數字算的」：它的位置不可以動（上面的清單變長變短，會把人推走） */
function cvFill(){const el=$('#cvr'),p=$('#cvp'),h=cvRes();if(CV.ok){CV.sig=cvSig();CV.html=h}if(el){const y=p.getBoundingClientRect().top;el.classList.remove('old');if(el.innerHTML!==h)el.innerHTML=h;if(CV.hold)scrollBy(0,p.getBoundingClientRect().top-y)}cvLine();cvStat();navMore()}
/* 這次要看的跟上次算好的是不是同一回事：是的話回到這一頁時先放上次的內容，捲到哪裡才還原得了 */
const cvSig=()=>{const o=cvOpt();return JSON.stringify([CV.w,o.r,o.a,CV.C.r,CV.T.map(t=>[t.key,t.c,t.n]),CV.lost])};
function cvPage(){const o=cvOpt(),m=mpOpt();cvList();CV.ok=CV.hold=false;if(MP.sel&&!MP.sel.startsWith('v:'))MP.sel='';const P=CV.pick,st=kindsOn().includes('site')&&CV.pick.some(q=>{const x=radio.st.find(x=>x.id===q[0]);return x&&x.kind==='site'});
  const W=[['all',`全部（${CV.all}）`],...(CV.plan?[['plan',`含還沒建立（${CV.all+CV.plan}）`]]:[]),...(P.length>1?[{g:'只看一臺',o:P}]:[])];
  /* 一臺都算不了就不畫地圖：空的地圖會佔滿手機一整頁，要做什麼寫在它下面，看不到（v44） */const on=CV.T.length;
  return `<div class="two"><label class="fld"><span>哪些${st?'固定臺、站臺':'固定臺'}</span><select data-cv="w">${kOpt(W,CV.w)}</select></label><label class="fld"><span>對方用什麼</span><select data-cv="r">${kOpt(COV.RX.map(q=>[q.k,q.n]),o.r)}</select></label></div>
  ${!on?'':mpFrame(m,'<canvas class="cvo" id="cvo" aria-hidden="true"></canvas><svg class="cvc" id="cvc" preserveAspectRatio="none" aria-hidden="true"></svg>','點一下設備看能打多遠，點空的地方看那裡收不收得到')}
  <div class="cvs" id="cvs" role="status" hidden></div>
  ${!on?'':`<div class="mpleg"><span><i class="cvq k2"></i>清楚</span><span><i class="cvq k1"></i>弱訊</span>${cvOne()?'<span>沒塗色的收不到</span>':'<span><i class="cvq k0"></i>收不到</span>'}<span><i class="mpin cv"></i>${st?'固定臺、站臺':'固定臺'}</span>${CV.w==='plan'?'<span><i class="mpin todo"></i>還沒建立</span>':''}</div>`}
  <div id="cvr"${on?'':' style="margin-top:12px"'}>${CV.sig===cvSig()?CV.html:cvRes()}</div>
  <details class="panel" id="cvp" data-sec="cvnum"${isOpen('cvnum',false)?' open':''}>${cvPanel()}</details>
  <details class="panel" data-sec="cvhelp"${isOpen('cvhelp',false)?' open':''}><summary>說明</summary><div class="pad cvhp">${['點設備看它能打多遠；點空的地方，看那裡收不收得到、中間被什麼擋住；點號碼看那一段為什麼不清楚、怎麼樣會好。離海 3 公里以內收不到的塗斜線；再往裡面沒有塗色的，也是收不到。',COV.SAY3,...COV.ABOUT].map(s=>`<p class="note">${s}</p>`).join('')}<p class="note cvcr">${COV.CREDIT.join('<br>')}</p></div></details>`}
/* ---------- 畫成圖（報告、存成圖片） ----------
 * 不是截圖：另外畫一張，印出來字才清楚。P＝圖裡一定要有的地方，W×H＝多大（一公分 40 點），k＝放大幾倍，only＝只寫這個縣市的鄉鎮名稱 */
function cvPic(P,W,H,k,only){const c=document.createElement('canvas'),g=c.getContext('2d');c.width=Math.round(W*k);c.height=Math.round(H*k);g.scale(k,k);const v=MAP.fit(P,W,H,{pad:[36,80,30,110],max:13}),px=p=>MAP.px(v,W,H,p),one=cvOne(),D=180/Math.PI,z=COV.rx(cvOpt().r).z,T=cvHave();
  g.fillStyle='#CFE0EC';g.fillRect(0,0,W,H);cvLand(g,v,W,H);g.fillStyle='#F3F0E6';g.fill();
  const s=1.5,w=Math.ceil(W/s),h=Math.ceil(H/s),LA=Float64Array.from({length:h},(_,r)=>MAP.geo(v,W,H,0,(r+.5)*s).lat/D),LN=Float64Array.from({length:w},(_,q)=>MAP.geo(v,W,H,(q+.5)*s,0).lng/D),t=document.createElement('canvas'),q=t.getContext('2d');t.width=w;t.height=h;q.putImageData(cvInk(COV.paint(CV.A,T,LA,LN,one?[]:z),w,h,6),0,0);cvWash(q,v,W,H,s);g.imageSmoothingEnabled=false;g.drawImage(t,0,0,w*s,h*s);t.width=t.height=0;
  cvLand(g,v,W,H);g.strokeStyle='#A9A592';g.lineWidth=.8;g.stroke();g.lineCap=g.lineJoin='round';
  if(!one){const L=[[],[],[]];for(const [cl,S] of cvCoast())L[cl].push(S);const draw=(Q,col,lw,dash=[])=>{g.strokeStyle=col;g.lineWidth=lw;g.setLineDash(dash);g.beginPath();for(const S of Q)S.forEach((p,i)=>{const a=px({lat:p[1],lng:p[0]});i?g.lineTo(a.x,a.y):g.moveTo(a.x,a.y)});g.stroke();g.setLineDash([])};draw(L.flat(),'#fff',5.5);draw(L[2],'#0B6B53',2.2);draw(L[1],'#DB8400',3.6,[5,5.5]);draw(L[0],'#B42318',4.6)}
  /* 左上角：圖例和比例尺；號碼、名稱都避開 */
  const plan=T.some(t=>t.plan),box=[6,6,118,16+17*(3+!one+plan)],G=T.map(t=>({...px(t),r:6,t})),in1=q=>q.x>4&&q.y>4&&q.x<W-4&&q.y<H-4,V=G.filter(in1),R=one?[]:cvPlace(v,W,H,[box],V,10),f=CF(700,11.5),f2=CF(500,11);g.font=f;
  const lb=MAP.labels(V.map(q=>({x:q.x,y:q.y,r:6,w:g.measureText(q.t.n).width+3})),W,H,15,[box,...R.map(q=>[q.x-11,q.y-11,q.x+11,q.y+11])]),halo=(tx,x,y,col,al='left')=>{g.textAlign=al;g.lineWidth=3;g.strokeStyle='rgba(255,255,255,.92)';g.strokeText(tx,x,y);g.fillStyle=col;g.fillText(tx,x,y);g.textAlign='left'};
  if(only){/* 鄉鎮名稱：寫在那一段海岸的內陸側，跟設備名稱撞到的不寫 */g.font=f2;const B=[box,...V.map(q=>[q.x-8,q.y-8,q.x+8,q.y+8]),...lb.flatMap((q,i)=>{if(!q)return [];const w=g.measureText(V[i].t.n).width+8,x=q.a==='end'?q.x-w:q.a==='middle'?q.x-w/2:q.x;return [[x,q.y-8,x+w,q.y+8]]})];
    CV.A.towns.forEach((n,i)=>{if(COV.county(n)!==only)return;const S=CV.A.seg.filter(s=>s.t===i),m=S[S.length>>1];if(!m)return;const q=px({lat:m.la*D,lng:m.ln*D}),w=g.measureText(n.slice(3)).width;for(const dx of [34,70,110]){const b=[q.x+dx,q.y-8,q.x+dx+w,q.y+8];if(b[2]>W-4||b[1]<4||b[3]>H-4||B.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]))continue;B.push(b);halo(n.slice(3),b[0],q.y+4,'#6B6758');break}})}
  const dot=(x,y,plan)=>{g.beginPath();g.arc(x,y,plan?5.5:5,0,7);g.fillStyle=plan?'#fff':'#0F3D4C';g.fill();g.lineWidth=plan?1.8:1.5;g.strokeStyle=plan?'#B42318':'#fff';g.setLineDash(plan?[2.6,2]:[]);g.stroke();g.setLineDash([])};
  for(const q of V)dot(q.x,q.y,q.t.plan);g.font=f;V.forEach((q,i)=>{const b=lb[i];if(b)halo(q.t.n,b.x,b.y+4,'#1B2430',b.a==='middle'?'center':b.a==='end'?'right':'left')});
  for(const q of R){const r=CV.R[q.i];g.beginPath();g.roundRect(q.x-10,q.y-9,20,18,5);g.fillStyle=r.k?'#FFE8C2':'#B42318';g.fill();g.lineWidth=r.k?1.8:1.2;g.strokeStyle=r.k?'#DB8400':'#fff';g.stroke();g.fillStyle=r.k?'#5C3300':'#fff';g.textAlign='center';g.font=CF(700,11);g.fillText(String(q.i+1),q.x,q.y+4);g.textAlign='left'}
  g.fillStyle='rgba(255,255,255,.9)';g.fillRect(box[0],box[1],box[2]-box[0],box[3]-box[1]);g.font=f2;const row=(i,tx,fn)=>{const y=22+i*17;fn(y-4);g.fillStyle='#1B2430';g.fillText(tx,42,y)},key=c=>y=>{const d=cvInk(new Uint8Array(20*12).fill(c),20,12,6),q=document.createElement('canvas');q.width=20;q.height=12;q.getContext('2d').putImageData(d,0,0);g.drawImage(q,14,y-6,20,12)};
  row(0,'清楚',key(1));row(1,'弱訊',key(2));if(!one)row(2,'收不到',key(3));row(one?2:3,T.some(t=>t.k==='site')?'固定臺、站臺':'固定臺',y=>dot(24,y,false));if(plan)row(one?3:4,'還沒建立',y=>dot(24,y,true));
  const sb=MAP.bar(v,80);g.strokeStyle='#1B2430';g.lineWidth=1.6;g.beginPath();g.moveTo(14,H-20);g.lineTo(14,H-14);g.lineTo(14+sb.w,H-14);g.lineTo(14+sb.w,H-20);g.stroke();halo(sb.t,14+sb.w/2,H-20,'#1B2430','center');return c}
/* 圖裡要看得到哪裡：一個縣市（空白＝全部）的海岸；只看一臺時是它打得到的範圍 */
function cvWhere(a){if(cvOne()){const t=CV.T[0],r=Math.max(6,Math.min(45,Math.max(...COV.compass(t).map(q=>q[1][1].d))));return [-1,1].map(k=>({lat:t.lat+k*r/111.2,lng:t.lng+k*r/111.2/Math.cos(t.lat*Math.PI/180)}))}
  return CV.A.seg.filter(s=>!a||COV.county(CV.A.towns[s.t])===a).map(s=>({lat:s.la*180/Math.PI,lng:s.ln*180/Math.PI}))}
/* 報告裡的圖：寬 17 公分、高 h 公分 */
const cvFig=(a,h)=>{const W=680,H=h*40,P=cvWhere(a);return {size(w,hh){const k=Math.min(w/W,hh/H);return [Math.round(W*k),Math.round(H*k)]},draw:async w=>cvPic(P,W,H,w/W,a)}};
/* ---------- 匯出 ---------- */
async function cvFile(k){const one=cvOne(),t=CV.T[0],nm=`${one?`${safeName(t.n)}_`:''}${{png:'無線電涵蓋圖',xlsx:'無線電不清楚的路段',far:'無線電每一臺能打多遠'}[k]||(one?'無線電能打多遠':'無線電涵蓋評估')}_${today()}.${k==='far'?'xlsx':k}`;
  if(k==='xlsx'||k==='far')return {name:nm,blob:makeZip(k==='far'?COV.xlsx.far(CV.T):COV.xlsx.xlsx(CV.A,CV.R,CV.X),ROSTER.XLSX)};
  const o=cvOpt(),a=CV.a||'',rx=COV.rx(o.r),B=COV.report({one,T:CV.T,r:o.r,A:CV.A,a,M:CV.M,k:CV.k,R:CV.R,X:CV.X,lost:CV.lost,day:today()});
  if(k==='png'){/* 單獨一張圖：標題、說明、出處都要寫在圖上，轉傳出去才看得懂 */const W=680,H=one||a?600:840,K=2.4,m=cvPic(cvWhere(a),W,H,K,a),c=document.createElement('canvas'),g=c.getContext('2d'),f=CF(500,9);g.font=f;const S=['照地形、房子、樹林估算，不是實測。弱訊、收不到的地方是勤務資訊，只傳給需要的人。',...COV.CREDIT].flatMap(s=>lines(g,s,W-28));c.width=m.width;c.height=m.height+Math.round((66+S.length*13)*K);g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(m,0,Math.round(52*K));m.width=m.height=0;g.scale(K,K);
    g.fillStyle='#1B2430';g.font=CF(700,18);g.fillText(`${one?t.n:COV.areaName(CV.A,a)} 無線電涵蓋`,14,26);g.font=CF(500,12);g.fillStyle='#4A5663';g.fillText(`對方用${rx.n}　${COV.who(CV.T)}　${today()}`,14,44);
    g.font=f;S.forEach((s,i)=>g.fillText(s,14,H+67+i*13));
    const b=await new Promise(r=>c.toBlob(r,'image/png'));c.width=c.height=0;if(!b)throw new Error('手機的記憶體不夠，關掉別的 App 再試');return {name:nm,blob:b}}
  const figs={map:cvFig(a,one||a?15:21)};if(!one&&!a)COV.counties(CV.A).forEach((c,i)=>{figs['c'+i]=cvFig(c,10.5)});return {name:nm,...await (k==='pdf'?repPDF:repDocx)(B[0].s,B,figs,[],`${B[0].s}　${today()}`)}}
async function cvOut(){if(!CV.ok||!cvOne()&&!CV.fin)return toast('還在算，算好再匯出');const one=cvOne(),n=CV.R.length;
  const o=await outForm(one?`匯出「${CV.T[0].n}」能打多遠`:'匯出涵蓋報告、地圖',[['cf','檔案',[...OUTF,['png','圖片（一張涵蓋圖）'],...(n?[['xlsx',`Excel：不清楚的路段（${n}）`]]:[]),['far',`Excel：${one?'這一臺':'每一臺'}能打多遠`]]]],o=>[{png:'一張圖，可以直接傳。',xlsx:'一段一列：長度、為什麼、最近的一臺、怎麼樣會好。',far:'一臺一列：用的數字、往海上和沿著海邊各能打多遠。'}[o.cf]||(one?'涵蓋圖、八個方向各能打多遠、用了哪些數字。':'結論、涵蓋圖、不清楚的路段和原因、每個鄉鎮、每一臺能打多遠。'),'裡面沒有座標、地址、頻率。弱訊、收不到的地方是勤務資訊，只傳給需要的人。']);
  if(!o||noPDF(o.cf))return;busy(true,'正在產生檔案…');try{const f=await cvFile(o.cf);busy(false);if(await saveFile(f.name,f.blob))toast('已匯出')}catch(err){toast('匯出失敗：'+(err&&err.message||err))}finally{busy(false)}}
/* 設備資料最下面的連結：直接看這一臺 */
{const {manage}=RX;RX.manage=x=>(x.kind==='fixed'||x.kind==='site'?`<button class="b" data-act="cvFrom" data-id="${esc(x.id)}" style="margin-bottom:10px">📡 看這一臺能打多遠</button>`:'')+manage(x)}
/* ---------- 按鈕、欄位 ---------- */
Object.assign(ACT,{
  cvTry(){cvGo()},cvOut,
  cvFrom(b){cvList();if(!CV.pick.some(q=>q[0]===b.dataset.id))return toast('還不知道這一臺在哪裡。先填上面的座標，再來看能打多遠');cvSave({w:b.dataset.id});MP.tab='c';MP.v=null;MP.sel='';go('map')},cvSegGo(b){const w=$('.mpw');if(w)w.scrollIntoView({block:'start'});scrollBy(0,-70);cvSeg(+b.dataset.i,true)},
  cvPin(b){const t=CV.T.find(t=>t.id===b.dataset.id),w=$('.mpw');if(!t||!w)return;w.scrollIntoView({block:'start'});scrollBy(0,-70);MP.v=MAP.keep({z:Math.max(MP.v.z,11),c:{lat:t.lat,lng:t.lng}});MP.sel='v:'+t.id;mpCardSet();cvSee(t);mpDraw()},
  cvOne(b){cvSave({w:CV.w===b.dataset.id?'all':b.dataset.id});MP.v=null;soRender()},cvSee(b){const x=radio.st.find(x=>x.id===b.dataset.id);if(x)stTo(x,'info')},cvGeo(b){const x=radio.st.find(x=>x.id===b.dataset.id);if(x)stTo(x,'info','#stgeo')},cvEdit(b){return cvEdit(b.dataset.id)},
  cvUndo(){const u=CV.un.pop();if(!u)return;/* 復原也算一次修改：時間用現在的，不然匯入時會被別支手機的蓋回來 */const now=Date.now(),x={...u.C.x};for(const k of new Set([...Object.keys(x),...Object.keys(CV.C.x)]))if(JSON.stringify(x[k])!==JSON.stringify(CV.C.x[k]))x[k]={...x[k],u:now};CV.C={...u.C,x,u:now};later(RFK);cvRedo(1);toast('已復原')}});
FLD.push((e,t)=>{const d=t.dataset;if(d.cv){if(e.type==='change'){cvSave({[d.cv]:t.value});if(d.cv==='w'){MP.v=null;soRender()}else{t.blur();d.cv==='a'&&CV.ok?cvDone(CV.run).catch(err=>cvFail(CV.run,err)):cvRedo()}}return true}
  if(!d.cn)return false;if(e.type!=='change')return true;const K=d.cn,k=K.split('.').pop();let v=t.value;t.blur();
  (async()=>{if(v==='~'){v=await cvType(k,'');if(v===null)return void($('#cvp').innerHTML=cvPanel())}if(cvPut(cvSet(K,v===''||k==='b'?v:+v),K==='b'?'頻段':`${K[0]==='r'?'對方的':''}${CVN[k].n}`))cvRedo(1)})();return true});
