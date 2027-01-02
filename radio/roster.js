/* 單位名單：應該要有哪些單位（安檢所、巡邏站、隊部…），和手機裡已經建立的比，找出漏掉的；名單上的位置也當作「還沒有座標」時的位置。
 * 由 tools/build-radio.js 接進無線電大師，要接在「由北到南」後面、「清單排序」前面：排序、路線、地圖問位置時都會問到這裡。畫面在 map.js */
/*@@PURE-START*/
/* ================= 單位名單（純邏輯） =================
 * 名單 R＝{v:1, L:[一筆…]}。一筆＝{br 分署, grp 隊, post 安檢所（空白＝隊部）, ad 地址, lat, lng（沒有是 null）, nt 備註,
 *   no 不用建立, ck 位置看過沒錯, al 使用者說過「就是這個」的地方, nx 說過「不是這個」的地方, u 最後改的時間}；x:1＝刪掉了（留著，另一支手機的備份匯進來時才不會又跑回來）。
 * 名單是別人給的檔案，名稱的寫法和使用者自己打的常常不一樣：看得出來的自動算同一個，不確定的問使用者，不可以自己猜。
 * 公家的清冊也會錯（看過緯度打成 27 度、同一個單位兩份清冊差十幾公里的）：使用者自己量到的座標一律優先，名單上可疑的位置不拿來用 */
const ROSTER=(()=>{
  const MAX=2000,J=JSON.stringify,S=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,n),flat=s=>String(s??'').normalize('NFKC').replace(/\s+/g,'').replace(/台/g,'臺'),km=NORTH.km;
  const ISO=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/,keys=v=>Array.isArray(v)?[...new Set(v.filter(s=>typeof s==='string'&&s&&s.length<=120))].slice(0,40):[];
  const BLANK={br:'',grp:'',post:'',ad:'',lat:null,lng:null,nt:'',no:false,ck:false,al:[],nx:[],u:''};
  /* 名單裡的同一筆：三格都一樣（台臺、全形半形、空白不算） */
  const id=e=>[e.br,e.grp,e.post].map(flat).join('\u0001');
  /* 存著的、備份裡的都可能是壞的：一筆一筆檢查，看不懂的不收 */
  function one(e){if(!e||typeof e!=='object')return null;const u=RADIO.cleanUnit(e),t=typeof e.u==='string'&&ISO.test(e.u)?e.u:'';if(!u.br&&!u.grp&&!u.post)return null;if(e.x)return {...u,x:1,u:t};
    const g=GEO.clean({lat:e.lat,lng:e.lng});return {...u,ad:S(e.ad,120),lat:g?g.lat:null,lng:g?g.lng:null,nt:S(e.nt,120),no:e.no===true,ck:e.ck===true&&!!g,al:keys(e.al),nx:keys(e.nx),u:t}}
  function clean(o){const L=[],seen=new Set();for(const q of (o&&Array.isArray(o.L)?o.L:[]).slice(0,MAX*2)){const e=one(q),k=e&&id(e);if(!e||seen.has(k))continue;seen.add(k);L.push(e)}return {v:1,L:L.slice(0,MAX)}}
  const live=R=>R.L.filter(e=>!e.x);
  /* ---------- 手機裡已經建立的地方 ----------
   * 同一個安檢所算一個地方；隊部裡不同位置的（值班臺、機房）也算同一個。X＝看得到的設備、at＝每一臺在哪裡（NORTH.where，不可以是已經參考過名單的那一份）。
   * 回傳 [{k 代號, u 單位（隊部的 post 是空白）, X 那裡的設備, g 自己量到的座標（設備資料優先，再來是照片；沒有是 null）}]；沒填單位的不算。
   * 代號和 NORTH.spot 一樣；只寫到分署的（spot 不算地方）這裡也算一個 */
  const key=u=>NORTH.spot(u)||(u.br?RADIO.unitKey({br:u.br,grp:'',post:''}):'');
  function places(X,at=new Map()){const M=new Map(),RANK=['geo','ph'];for(const x of X){const k=key(x.unit);if(!k)continue;let p=M.get(k);if(!p)M.set(k,p={k,u:{...x.unit,post:RADIO.spot(x.unit.post)?'':x.unit.post},X:[],g:null,by:''});p.X.push(x);
      /* 車、船的照片是在外面拍的，不可以拿來當那個單位的位置 */
      const q=!NORTH.mv(x)&&at.get(x.id),r=q?RANK.indexOf(q.by):-1;if(r>=0&&(!p.g||r<RANK.indexOf(p.by))){p.g={lat:q.lat,lng:q.lng};p.by=q.by}}return [...M.values()]}
  /* ---------- 名稱像不像 ----------
   * 拆開來比：t 種類（p 安檢所、m 巡邏站、c 中隊、h 隊部）、c 地名、q 哪一種港（漁、商、工…）、h 括號裡寫的（「第九機動巡邏站(甲山)」的甲山）、f 去掉種類的整個名稱、
   * cs 地名可能是哪幾個：最後只有一個「港」字的，那個字可能是地名的一部分（「丙港安檢所」和名單上的「丙港漁港安檢所」是同一個） */
  const TY=[['m',/(?:機動)?巡邏站$/],['p',/(?:安全?檢查?所|檢查所|安檢站|執檢站|檢查站|檢所)$/],['c',/中隊部?$/]],PORT=/(漁港|商港|工業港|軍港|港)$/,/* 使用者的簡寫：「甲山漁」「甲山商」 */PORT1=/^(.{2,})([漁商])$/;
  function parts(post){let s=flat(post),h='';if(!s)return {t:'h',c:'',q:'',h:'',f:'',cs:['']};const b=s.match(/\(([^()]*)\)$/);if(b&&b.index>0){h=b[1];s=s.slice(0,b.index)}
    let t='';for(const [k,re] of TY){const m=s.match(re);if(m&&m.index>0){t=k;s=s.slice(0,m.index);break}}const q=s.match(PORT),ok=q&&q.index>0,a=!ok&&s.match(PORT1);const c=ok?s.slice(0,q.index):a?a[1]:s,k=ok?q[1][0]:a?a[2]:'';return {t,c,q:k,h,f:s,cs:k==='港'?[c,s]:[c]}}
  const lcs=(A,B)=>{let P=new Array(B.length+1).fill(0);for(const x of A){const N=[0];for(let j=0;j<B.length;j++)N.push(x===B[j]?P[j]+1:Math.max(P[j+1],N[j]));P=N}return P[B.length]},sub=(s,l)=>{let i=0;for(const c of l)if(c===s[i])i++;return i===s.length};
  /* 0～1：一樣是 1；一個是另一個的開頭（甲山、甲山漁港）0.9；字照順序都在裡面（甲商、甲山商港）0.8；只差一個字至少 0.6（錯字）；其他看有幾個字一樣 */
  function sim(a,b){const A=[...a||''],B=[...b||''];if(!A.length||!B.length)return 0;if(a===b)return 1;const [s,l]=A.length<=B.length?[A,B]:[B,A];if(s.length>1&&s.every((c,i)=>c===l[i]))return .9;if(s.length>1&&sub(s,l))return .8;
    const r=2*lcs(A,B)/(A.length+B.length);return A.length===B.length&&A.length>1&&A.filter((c,i)=>c!==B[i]).length===1?Math.max(r,.6):r}
  const brOk=(a,b)=>!a||!b||a===b||a.endsWith(b)||b.endsWith(a),
    exact=(e,p)=>flat(e.post)===flat(p.u.post)&&flat(e.grp)===flat(p.u.grp)&&brOk(flat(e.br),flat(p.u.br));
  /* 名單上的一筆和手機裡的一個地方像不像。種類不一樣（安檢所和巡邏站、隊部和安檢所）一定不是；港的種類不一樣（漁港和商港）最多 0.5；隊不一樣打七折。
   * 只寫「港」的和哪一種港都不衝突。名稱看不出來、但地址裡有那個地名的算 0.7（要問）。兩邊都有座標：不到 300 公尺至少 0.85，超過 10 公里打六折＝名稱幾乎一樣的還是要問（名單上的座標也會錯），其他的就不是 */
  function score(e,pe,p,pp){if(pe.t&&pp.t&&pe.t!==pp.t)return 0;const ge=flat(e.grp),gp=flat(p.u.grp);let s;
    if(pe.t==='h'||pp.t==='h'){if(pe.t!==pp.t)return 0;return ge?ge===gp?1:0:!gp&&flat(e.br)&&flat(e.br)===flat(p.u.br)?1:0}
    const top=(A,B)=>Math.max(...A.flatMap(a=>B.map(b=>sim(a,b))));s=Math.max(top(pe.cs,pp.cs),top([pe.h],pp.cs),top(pe.cs,[pp.h]),sim(pe.f,pp.f));if(pe.q&&pp.q&&pe.q!==pp.q&&pe.q!=='港'&&pp.q!=='港')s=Math.min(s,.5);if(s<.7&&[...pp.c].length>1&&flat(e.ad).includes(pp.c))s=.7;
    const d=e.lat!=null&&p.g?km(e,p.g):null;if(d!=null){if(d<=.3)s=Math.max(s,.85);else if(d>10)s*=.6}return !ge||!gp||ge===gp?s:s*.7}
  /* ---------- 比對 ----------
   * P＝places() 的結果。回傳 {rows:[{e 名單的那一筆, i 第幾筆, st, m:[對到的地方…], s 多像, far 兩邊的座標差幾公里（差很多才有）}], extra:[手機裡有、名單上沒有的地方…]}
   * st：ok 名稱一樣、as 使用者說過是同一個、like 看得出是同一個只是寫法不一樣、maybe 不確定（要問）、miss 還沒建立、no 不用建立。
   * 一個地方只算在一筆；像的先配。兩筆一樣像（只寫「甲山」，名單上有甲山漁港、甲山商港）不可以自己挑一個：算不確定 */
  const SURE=.95,ASK=.55,FAR=2;
  function match(R,P){const rows=R.L.map((e,i)=>({e,i,st:'',m:[],s:0})).filter(r=>!r.e.x),used=new Set(),by=new Map(P.map(p=>[p.k,p])),pe=new Map(rows.map(r=>[r,parts(r.e.post)])),pp=new Map(P.map(p=>[p,parts(p.u.post)])),
      sc=(r,p)=>exact(r.e,p)?2:score(r.e,pe.get(r),p,pp.get(p));
    for(const r of rows)for(const k of r.e.al){const p=by.get(k);if(p&&!used.has(p)){used.add(p);r.m.push(p);r.st='as';r.s=1}}
    const C=[];for(const r of rows)if(!r.st)for(const p of P){if(used.has(p)||r.e.nx.includes(p.k))continue;const s=sc(r,p);if(s>=ASK)C.push({r,p,s})}
    C.sort((a,b)=>b.s-a.s);for(const c of C){if(c.r.st||used.has(c.p))continue;const tie=c.s<2&&C.some(o=>o!==c&&o.s<2&&o.s>=c.s-.01&&(o.p===c.p&&!o.r.st||o.r===c.r&&!used.has(o.p)));
      used.add(c.p);c.r.m=[c.p];c.r.s=Math.min(1,c.s);c.r.st=c.s===2?'ok':c.s>=SURE&&!tie?'like':'maybe'}
    /* 同一個單位打了兩種寫法的：後面那個也算在同一筆，不要說成「名單上沒有」 */
    for(const p of P){if(used.has(p))continue;let best=null,top=SURE;for(const r of rows){if(!r.m.length||r.st==='maybe'||r.e.nx.includes(p.k))continue;const s=sc(r,p);if(s>=top){top=s;best=r}}if(best){used.add(p);best.m.push(p)}}
    for(const r of rows){if(!r.st)r.st=r.e.no?'no':'miss';const g=r.m.map(p=>p.g).find(Boolean),d=g&&r.e.lat!=null?km(r.e,g):0;if(d>FAR)r.far=d}
    return {rows,extra:P.filter(p=>!used.has(p))}}
  /* 名單上哪一筆就是這個地方（不確定的不算）：地方的代號 → 那一筆 */
  const link=M=>{const o=new Map();for(const r of M.rows)if(r.st!=='maybe')for(const p of r.m)o.set(p.k,r.e);return o};
  const tally=M=>{const o={ok:0,like:0,maybe:0,miss:0,no:0,extra:M.extra.length,all:M.rows.length};for(const r of M.rows)o[r.st==='as'?'ok':r.st]++;return o};
  /* 名單上的位置可不可疑。回傳原因，沒問題是空字串。使用者看過說沒錯的（ck）就不再問 */
  const BOX={s:9.5,n:26.8,w:113.5,e:123.1},FARAD=40;
  function doubt(e){if(e.lat==null||e.ck)return '';if(e.lat<BOX.s||e.lat>BOX.n||e.lng<BOX.w||e.lng>BOX.e)return '不在臺灣附近';const t=NORTH.town(e.ad),d=t?km(e,t):0;return d>FARAD?`離地址寫的${t.n}約 ${Math.round(d)} 公里`:''}
  /* 沒有座標的設備，用名單上的位置：給 NORTH.where 的第三個參數。可疑的不用 */
  const ext=K=>x=>{const e=K.get(key(x.unit));return e&&e.lat!=null&&!doubt(e)?{lat:e.lat,lng:e.lng}:null};
  /* 照名單建立設備時，單位要怎麼寫。U＝使用者已經有的單位：隊名一樣的，分署、隊照他自己的寫法（名單寫「○○署甲分署」、他寫「甲分署」，不要變成兩個分署）；
   * 名單沒寫隊的不猜是哪一隊，分署只有在他用過的剛好一個對得上時才帶 */
  function unitFor(e,U){const g=flat(e.grp),b=flat(e.br),same=g&&U.find(u=>flat(u.grp)===g&&brOk(flat(u.br),b));if(same)return RADIO.cleanUnit({br:same.br||e.br,grp:same.grp,post:e.post});
    const B=[...new Set(U.map(u=>u.br).filter(v=>v&&b&&brOk(flat(v),b)))];return RADIO.cleanUnit({br:B.length===1?B[0]:e.br,grp:e.grp,post:e.post})}
  /* ---------- 改名單（都回傳新的，不改傳進來的） ---------- */
  /* 已經刪掉的那一筆（x）不動：畫面上點不到，但改到一半名單被別的分頁換掉時，第幾筆可能已經是刪掉的 */
  const set=(R,i,o,now)=>({v:1,L:R.L.map((e,j)=>j===i&&!e.x?{...e,...o,u:now}:e)}),drop=(R,i,now)=>({v:1,L:R.L.map((e,j)=>j===i&&!e.x?{br:e.br,grp:e.grp,post:e.post,x:1,u:now}:e)});
  /* 「就是這個」：一個地方只能算在一筆，別筆記的要拿掉；「不是這個」：以後不要再問 */
  const yes=(R,i,k,now)=>({v:1,L:R.L.map((e,j)=>e.x?e:j===i?{...e,al:[...new Set([...e.al,k])].slice(-40),nx:e.nx.filter(q=>q!==k),u:now}:e.al.includes(k)?{...e,al:e.al.filter(q=>q!==k),u:now}:e)}),
    nope=(R,i,k,now)=>{const e=R.L[i];return e&&!e.x?set(R,i,{nx:[...new Set([...e.nx,k])].slice(-40),al:e.al.filter(q=>q!==k)},now):R};
  /* 把讀到的放進名單。名稱一樣的算同一筆（隊、分署可以有一邊沒寫；隊部自己那一筆沒有名稱，隊要一樣才算）：新的地址、座標、備註換上去，空的不會把原本的蓋掉；使用者做過的決定都留著。
   * 名單上有兩筆都說得通時（同名、不同隊，新的又沒寫隊）不合併，另外加一筆。回傳 {R, add, upd, same} */
  const fits=(a,b)=>flat(a.post)===flat(b.post)&&(flat(a.grp)===flat(b.grp)||!!flat(a.post)&&(!flat(a.grp)||!flat(b.grp)))&&brOk(flat(a.br),flat(b.br));
  function add(R,L,now){const O=R.L.slice();let nAdd=0,upd=0,same=0;for(const q of L){const n=one({...q,al:[],nx:[]});if(!n)continue;const c=O.map((e,i)=>[e,i]).filter(([e])=>fits(e,n)),hit=c.find(([e])=>id(e)===id(n))||(c.length===1?c[0]:null);
      if(!hit){if(O.length<MAX){O.push({...BLANK,...n,u:now});nAdd++}continue}const [e,i]=hit,o={...BLANK,...(e.x?{}:e)},g=n.lat!=null,
        m={...o,br:n.br||e.br,grp:n.grp||e.grp,post:n.post,ad:n.ad||o.ad,lat:g?n.lat:o.lat,lng:g?n.lng:o.lng,nt:n.nt||o.nt,no:o.no||n.no,ck:o.ck&&(!g||n.lat===o.lat&&n.lng===o.lng)};
      if(!e.x&&J(m)===J(o))same++;else{O[i]={...m,u:now};e.x?nAdd++:upd++}}return {R:{v:1,L:O},add:nAdd,upd,same}}
  /* 兩支手機的名單合起來：同一筆拿比較晚改的；刪掉的也算一筆（比較晚的贏） */
  function merge(A,B){const M=new Map(A.L.map(e=>[id(e),e]));for(const e of B.L){const k=id(e),o=M.get(k);if(!o||(e.u||'')>(o.u||''))M.set(k,e)}return {v:1,L:[...M.values()].slice(0,MAX)}}
  /* ---------- 讀檔 ----------
   * 一個座標值的各種寫法 → 度，看不懂是 NaN。24.512345、N24.512345°、24°30'0.3"、24度30分0.3秒、24°30.005'；
   * 「24.30.005」是公家清冊上看過的寫法：度.分.千分之一分（最後一段兩位數以內的當成秒） */
  function deg(v){if(typeof v==='number')return v;let s=String(v??'').normalize('NFKC').trim();if(!s)return NaN;const neg=/^-|^[SWsw]|[SWsw]$|南緯|西經/.test(s);
    s=s.replace(/北緯|南緯|東經|西經|緯度|經度|[:：]/g,' ').trim().replace(/^[NSEWnsew+-]\s*|\s*[NSEWnsew]$/g,'').trim();const sg=neg?-1:1;let m;
    if(m=s.match(/^(\d{1,3})\.(\d{1,2})\.(\d+)\s*°?$/))return +m[2]>=60||m[3].length<3&&+m[3]>=60?NaN:sg*(+m[1]+(m[3].length>2?+`${m[2]}.${m[3]}`/60:+m[2]/60+ +m[3]/3600));
    if(/^\d+(?:\.\d+)?(?:[eE][-+]?\d+)?\s*[°度]?$/.test(s))return sg*parseFloat(s);
    m=s.match(/^(\d{1,3})\s*[°度]\s*(\d+(?:\.\d+)?)\s*(?:['′’分]\s*(?:(\d+(?:\.\d+)?)\s*(?:["″”秒]|'')?)?)?$/);return !m||+m[2]>=60||+(m[3]||0)>=60?NaN:sg*(+m[1]+ +m[2]/60+ +(m[3]||0)/3600)}
  /* 經緯度放反了的換回來（緯度比 90 大）。TWD97 的公尺座標（六、七位數）不會換算：回傳 'tm'，要跟使用者說，不可以當成沒有 */
  function fix(a,b){if(!Number.isFinite(a)||!Number.isFinite(b))return null;if(Math.abs(a)>1000&&Math.abs(b)>1000)return 'tm';if(Math.abs(a)>90&&Math.abs(b)<=90)[a,b]=[b,a];const g=GEO.clean({lat:a,lng:b});return g&&{lat:g.lat,lng:g.lng}}
  /* 一格裡寫了兩個：有寫 N、E、北緯、東經的照寫的，沒寫的交給 fix（比較大的是經度） */
  const ONE='(?:\\d{1,3}\\s*[°度]\\s*\\d+(?:\\.\\d+)?\\s*[\'′’分]?\\s*(?:\\d+(?:\\.\\d+)?\\s*(?:["″”秒]|\'\')?)?|-?\\d{1,3}(?:\\.\\d+){1,2}\\s*°?)',PAIR=new RegExp(`(北緯|南緯|東經|西經|緯度|經度|[NSEW])?\\s*[:：]?\\s*(${ONE})\\s*([NSEW](?![A-Za-z]))?`,'g');
  function pair(v){const s=String(v??'').normalize('NFKC').trim(),M=[...s.matchAll(PAIR)];if(M.length!==2)return null;const ax=m=>/[緯NS]/.test((m[1]||'')+(m[3]||''))?'lat':/[經EW]/.test((m[1]||'')+(m[3]||''))?'lng':'',
      val=m=>deg((m[1]||'')+m[2]+(m[3]||'')),[a,b]=M;return ax(a)==='lng'||ax(b)==='lat'?fix(val(b),val(a)):fix(val(a),val(b))}
  /* 名稱 → 分署、隊、單位。「甲分署第八岸巡隊甲山安檢所」「甲分署 › 第八岸巡隊 › 甲山安檢所」都認得；只寫到隊的是隊部，後面括號裡的（第九巡防區）放備註 */
  const BRX=/^(.{1,12}?分署)/,GRX=/^(.{1,14}?(?:岸巡隊|海巡隊|查緝隊|偵防隊|巡防區指揮部|巡防區|大隊))/,whole=(re,t)=>{const m=t.match(re);return !!m&&m[1]===t};
  function name(v){let s=S(v,120),br='',grp='',nt='';if(/[›>＞»]/.test(s)){let post='';for(const t of s.split(/\s*[›>＞»]\s*/).filter(Boolean)){if(!br&&whole(BRX,t))br=t;else if(!grp&&whole(GRX,t))grp=t;else post+=t}return {br,grp,post,nt}}
    let m=s.match(BRX);if(m){br=m[1];s=s.slice(br.length).trim()}m=s.match(GRX);if(m){grp=m[1];s=s.slice(grp.length).trim()}const b=s.match(/^[（(]([^（）()]*)[）)]$/);if(b){nt=b[1];s=''}return {br,grp,post:s,nt}}
  /* 表格 → 名單。第一列（或前幾列裡）要有欄位名稱；認得的寫法在 HEAD，先對到的先用。
   * 沒有「隊」那一欄、名稱裡也沒寫隊的：跟著上面最近的那一列隊部（公家的清冊是一個隊、下面接它的安檢所這樣排的）。
   * loose＝地圖檔、站臺檔這種一個點一個點的，順序沒有意義，不可以跟著上一列（會把別隊的安檢所掛到這一隊，再匯入就多出一個同名的）。
   * 回傳 {L, skip 沒有名稱的列, bad:[座標看不懂的…], tm 幾筆是 TWD97, gs:[[類別, 幾筆]…], teams:[[隊, 幾筆]…]} 或 {err} */
  const HEAD=[['lat',/^(?:緯度|北緯|lat(?:itude)?|y座標|y坐標|y|wgs84緯度)$/],['lng',/^(?:經度|東經|lng|lon(?:g(?:itude)?)?|x座標|x坐標|x|wgs84經度)$/],['pos',/^(?!.*來源).*(?:座標|坐標|經緯度)|^gps/],['ad',/地址|住址|^address$/],
    ['br',/^(?:分署|地區|所屬分署|機關)$/],['grp',/^(?:隊|岸巡隊|所屬隊|隊別|大隊)$/],['st',/^狀態$/],['nt',/^(?:備註|備考|說明|附註)$/],['g',/^(?:類別|分類|種類|type)$/],
    ['n',/^(?:單位名稱|機關單位名稱|機關名稱)$/],['n',/^(?:名稱|name)$/],['n',/^單位$/],['n',/^(?:安檢所|站名|據點|站臺|站台名稱|站臺名稱)$/],['n',/^地點$/],['n',/名稱/]];
  const hkey=v=>flat(v).toLowerCase().replace(/[()\[\]_\-\/.、:：]/g,'');
  function table(T,loose){T=(Array.isArray(T)?T:[]).filter(Array.isArray).slice(0,MAX*3);let h=-1,col={};
    for(let r=0;r<Math.min(T.length,12)&&h<0;r++){const K=T[r].map(hkey),c={};for(const [k,re] of HEAD)if(!(k in c)){const i=K.findIndex(t=>t&&re.test(t));if(i>=0)c[k]=i}if('n' in c){h=r;col=c}}
    if(h<0)return {err:'找不到「名稱」那一欄。第一列要寫欄位名稱，例如：名稱、地址、緯度、經度'};
    const L=[],seen=new Map(),bad=[],gs=new Map(),teams=new Map(),cell=(row,k)=>k in col?row[col[k]]:'',str=(row,k,n)=>S(cell(row,k),n);let skip=0,tm=0,curB='',curG='';
    for(const row of T.slice(h+1)){const raw=str(row,'n',120);if(!raw&&!str(row,'grp',30)){if(row.some(v=>S(v,9)))skip++;continue}let {br,grp,post,nt}=name(raw);const cb=str(row,'br',30),cg=str(row,'grp',30);
      if(!loose&&!('grp' in col)){if(grp&&!post)[curG,curB]=[grp,br||cb||curB];else if(br&&!grp&&!post)[curB,curG]=[br,''];else if(!grp)grp=curG;if(!br&&!cb)br=curB}
      br=cb||br;grp=cg||grp;const a=cell(row,'lat'),b=cell(row,'lng'),ps=cell(row,'pos'),has=v=>S(v,9)!=='';let g=has(a)||has(b)?fix(deg(a),deg(b)):null;if(!g&&has(ps))g=pair(ps);
      if(g==='tm'){tm++;g=null}else if(!g&&(has(a)||has(b)||has(ps)))bad.push(raw);
      const e=one({br,grp,post,ad:str(row,'ad',130).replace(/^\d{3,6}\s*(?=\D)/,'')/* 前面的郵遞區號 */,lat:g&&g.lat,lng:g&&g.lng,nt:str(row,'nt',120)||nt,no:/不用/.test(str(row,'st',20))});if(!e){skip++;continue}const lab=str(row,'g',30);if(lab)e.g=lab;
      const k=id(e),o=seen.get(k);if(o){/* 同一個檔案裡寫了兩次：後面的補前面空著的 */Object.assign(o,{ad:o.ad||e.ad,lat:o.lat??e.lat,lng:o.lat!=null?o.lng:e.lng,nt:o.nt||e.nt});continue}seen.set(k,e);L.push(e)}
    if(!L.length)return {err:'這個檔案裡沒有讀到單位：名稱那一欄是空的'};for(const e of L){if(e.g)gs.set(e.g,(gs.get(e.g)||0)+1);const t=e.grp||e.br||'（沒寫隊）';teams.set(t,(teams.get(t)||0)+1)}
    return {L:L.slice(0,MAX),skip,bad,tm,gs:[...gs],teams:[...teams]}}
  /* 文字檔（CSV、TSV）→ 一格一格。分隔的符號看第一列哪一種最多；引號裡可以有逗號、換行 */
  function csv(text){const s=String(text??'').replace(/^\uFEFF/,''),first=s.split(/\r?\n/,1)[0],d=[',','\t',';'].map(c=>[first.split(c).length,c]).sort((a,b)=>b[0]-a[0])[0][1],T=[];let row=[],cur='',q=false;
    for(let i=0;i<s.length;i++){const c=s[i];if(q){if(c!=='"')cur+=c;else if(s[i+1]==='"'){cur+='"';i++}else q=false}else if(c==='"'&&!cur)q=true;else if(c===d){row.push(cur);cur=''}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cur);cur='';T.push(row);row=[]}else cur+=c}
    if(cur||row.length){row.push(cur);T.push(row)}return T.filter(r=>r.some(v=>v.trim()))}
  /* Excel 的一張表（sheet 的 XML＋共用字串的 XML）→ 一格一格。只看值；注音（rPh）不是內容，要拿掉 */
  const UN={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"},unx=s=>String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g,(m,k)=>k[0]==='#'?String.fromCodePoint(k[1]==='x'?parseInt(k.slice(2),16)||32:+k.slice(1)||32):UN[k]??m),
    txt=x=>[...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g,'').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m=>unx(m[1])).join('');
  function sheet(xml,sst=''){const SS=[...String(sst).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m=>txt(m[1])),T=[];
    for(const r of String(xml).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){const row=[];for(const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){const ref=(c[1].match(/\br="([A-Z]{1,3})\d+"/)||[])[1],t=(c[1].match(/\bt="(\w+)"/)||[])[1],b=c[2]||'',v=(b.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)||[])[1];
        const i=ref?[...ref].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1:row.length;if(i<80)row[i]=t==='s'?SS[+v]??'':t==='inlineStr'?txt(b):v==null?'':unx(v)}T.push(Array.from(row,v=>v??''));if(T.length>MAX*3)break}return T}
  /* 地圖檔 KML → 表格。名稱前面的順序號碼（「3 甲山安檢所」，每一個都有才算）拿掉；欄位是 ExtendedData 裡有的那些。
   * 這個 App 自己匯出的有「單位」那一格：名稱用它（隊部是空白），不用地圖上顯示的那個名稱 */
  function kml(text){const P=[...String(text??'').matchAll(/<Placemark\b[\s\S]*?<\/Placemark>/g)].slice(0,MAX*3).map(m=>m[0]),tag=(x,t)=>{const m=x.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`));return m?unx(m[1].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/,'$1')).trim():''};
    const rows=P.map(x=>{const c=tag(x,'coordinates').split(/[\s,]+/).map(Number),D=new Map([...x.matchAll(/<Data\b[^>]*\bname="([^"]*)"[^>]*>\s*<value>([\s\S]*?)<\/value>/g)].map(m=>[unx(m[1]),unx(m[2])]));return {n:tag(x,'name'),D,lat:c[1],lng:c[0]}}),
      num=rows.length>1&&rows.every(r=>/^\d+\s+\S/.test(r.n)),A=[...new Set(rows.flatMap(r=>[...r.D.keys()]))],own=A.includes('單位'),K=A.filter(k=>!['名稱','緯度','經度','單位'].includes(k)).slice(0,20);
    return [['名稱','緯度','經度',...K],...rows.map(r=>[own?r.D.get('單位')||'':num?r.n.replace(/^\d+\s+/,''):r.n,Number.isFinite(r.lat)?r.lat:'',Number.isFinite(r.lng)?r.lng:'',...K.map(k=>r.D.get(k)||'')])]}
  /* JSON：政府開放資料的 GeoJSON，或是「風哨」「阿爾戈斯」匯出的站臺。回傳 {T 表格} ／{enc 加密的那一包}／{err} */
  const isO=v=>!!v&&typeof v==='object'&&!Array.isArray(v),named=A=>Array.isArray(A)&&A.some(q=>isO(q)&&typeof q.name==='string');
  function json(o){if(!isO(o)&&!Array.isArray(o))return {err:'這個檔案裡不是單位的資料'};
    if(o.type==='FeatureCollection'&&Array.isArray(o.features)){const F=o.features.filter(f=>isO(f)&&isO(f.properties)).slice(0,MAX*3),K=[...new Set(F.flatMap(f=>Object.keys(f.properties)))].slice(0,40);
      return {T:[['緯度','經度',...K],...F.map(f=>{const c=isO(f.geometry)&&f.geometry.type==='Point'&&Array.isArray(f.geometry.coordinates)?f.geometry.coordinates:[];return [c[1]??'',c[0]??'',...K.map(k=>f.properties[k]??'')]})]}}
    if(o.app==='mw-radio'||o.app==='mw-measure')return {err:'這是備份檔，不是名單：請到「設定」按「匯入備份檔」'};
    const st=(A,lab)=>({T:[['名稱','類別','緯度','經度'],...A.filter(isO).slice(0,MAX*3).map(q=>[q.name??'',lab?lab.get(q.type)||'':typeof q.type==='string'?q.type:'',q.lat??'',q.lng??''])]}),
      labs=T=>new Map((Array.isArray(T)?T:[]).filter(t=>isO(t)&&typeof t.id==='string').map(t=>[t.id,typeof t.label==='string'&&t.label.trim()||t.id]));
    if(typeof o.galepost==='string'){const g=o.galepost;if(g==='enc1')return ['salt','iv','data'].every(k=>typeof o[k]==='string')?{enc:{salt:o.salt,iv:o.iv,data:o.data}}:{err:'加密的備份不完整，請在風哨重新匯出'};
      if(g==='sync1'&&isO(o.body)&&Array.isArray(o.body.stations))return st(o.body.stations);if(g==='full1'&&isO(o.db)&&Array.isArray(o.db.stations))return st(o.db.stations,labs(o.db.types));return {err:'這個風哨檔案裡沒有站臺：請在風哨匯出「備份」（範圍選全部）或「同步包」'}}
    for(const k of ['repeaters','lookouts','stations'])if(named(o[k]))return st(o[k],k==='stations'&&Array.isArray(o.types)?labs(o.types):null);
    if(isO(o.data)){const A=Object.values(o.data).filter(named).flat();if(A.length)return st(A)}
    if(named(o))return st(o);return {err:'這個檔案裡找不到單位的名稱'}}
  /* ---------- 匯出 ----------
   * 名單上的每一筆，再加上手機裡有、名單上沒有的。座標先用自己量到的，沒有才用名單上的（可疑的不放）。dev(設備們)＝那裡有什麼設備，寫成字。
   * 還不確定是不是同一個的：只寫名單上自己的地址、位置，對方的只在「設備」那一格提一下。
   * 不然再匯入時，別的單位的地址、座標就變成它的了 */
  const SAID={ok:'已建立',as:'已建立',like:'已建立',maybe:'不確定',miss:'還沒建立',no:'不用建立'},ad0=m=>m.flatMap(p=>p.X.map(x=>x.addr.trim())).find(Boolean)||'';
  function rows(M,dev=()=>''){const own=m=>m.map(p=>p.g).find(Boolean),out=(u,g,src,o)=>({...u,lat:g?g.lat:'',lng:g?g.lng:'',src:g?src:'',...o});
    return [...M.rows.map(r=>{const sure=r.st!=='maybe',m=sure?r.m:[],g=own(m),e=r.e,ro=!g&&e.lat!=null&&!doubt(e);
        return out({br:e.br,grp:e.grp,post:e.post},g||(ro?e:null),g?'自己量的':'名單',{ad:e.ad||ad0(m),st:SAID[r.st],dev:sure?dev(m.flatMap(p=>p.X)):r.m.map(p=>`可能是「${RADIO.unitName(p.u)||RADIO.unitLabel(p.u)}」：${dev(p.X)}`).join('；'),nt:e.nt})}),
      ...M.extra.map(p=>out({br:p.u.br,grp:p.u.grp,post:p.u.post},p.g,'自己量的',{ad:ad0([p]),st:'名單上沒有',dev:dev(p.X),nt:''}))]}
  const COLS=[['分署',14,2,r=>r.br],['隊',16,2,r=>r.grp],['單位',26,2,r=>r.post],['地址',40,2,r=>r.ad],['北緯',12,3,r=>r.lat],['東經',12,3,r=>r.lng],['座標來源',12,4,r=>r.src],['狀態',12,4,r=>r.st],['設備',22,2,r=>r.dev],['備註',30,2,r=>r.nt]];
  const xlsx=L=>KIT.sheet('單位名單',COLS,L),cell=v=>/[",\r\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v,
    toCsv=L=>'\uFEFF'+[COLS.map(c=>c[0]),...L.map(r=>COLS.map(c=>String(c[3](r))))].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n',
    nm=r=>RADIO.unitName(r)||RADIO.unitLabel(r),X=DOCX.X,
    toKml=L=>`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>無線電單位名單</name>${L.filter(r=>r.lat!=='').map(r=>`<Placemark><name>${X(nm(r))}</name><ExtendedData>${COLS.filter(c=>!['北緯','東經'].includes(c[0])).map(c=>[c[0],String(c[3](r))]).filter(q=>q[1]).map(([k,v])=>`<Data name="${X(k)}"><value>${X(v)}</value></Data>`).join('')}</ExtendedData><Point><coordinates>${r.lng},${r.lat}</coordinates></Point></Placemark>`).join('')}</Document></kml>`,
    /* 「阿爾戈斯」認得的站臺檔（和風哨的同步包同一種寫法）：只有名稱、類別、座標；沒有座標的放不進去 */
    toGale=L=>J({galepost:'sync1',body:{stations:L.filter(r=>r.lat!=='').map(r=>({name:nm(r),type:'無線電',lat:r.lat,lng:r.lng})),types:[]}});
  return {MAX,BLANK,flat,id,key,one,clean,live,places,parts,sim,score,match,link,tally,doubt,ext,unitFor,set,drop,yes,nope,add,merge,deg,fix,pair,name,table,csv,sheet,kml,json,rows,COLS,xlsx,toCsv,toKml,toGale,
    XLSX:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',KML:'application/vnd.google-earth.kml+xml'}})();
/*@@PURE-END*/
/* ================= 存檔 =================
 * 名單自己存一筆（radio:ro）：不放進設備資料（舊版存檔時會把不認得的欄位丟掉），也不放進 radio.cfg。
 * ROS.R＝現在的名單（改了就換一份新的，原本的不動）；err＝讀不到：不可以改，一存就會把原本的蓋掉 */
const RLK='radio:ro',RLERR='讀不到之前存的單位名單，請關閉 App 再重新打開。',ROS={R:{v:1,L:[]},err:false,memo:null};
const rlOk=()=>!ROS.err||(toast(RLERR),false);
/* 那一臺的照片的座標（NORTH.where 要的） */
const rlPh=x=>{const sp=svProjOf(x);return sp?Object.values(sp.pg||{}):[]};
/* 名單和手機裡的設備比一次。排序、路線、地圖、名單頁都會問：設備和名單都沒變就用上次的。藏起來的種類不算，也不可以看得出來有 */
function rlM(){const X=kindsOn().flatMap(stOf),k=X.map(x=>[x.id,x.updated,RADIO.unitKey(x.unit),x.geo&&x.geo.lat,x.geo&&x.geo.lng].join('\u0002')).join('\u0003');
  if(!ROS.memo||ROS.memo.R!==ROS.R||ROS.memo.k!==k){const P=ROSTER.places(X,NORTH.where(X,rlPh)),M=ROSTER.match(ROS.R,P);ROS.memo={R:ROS.R,k,X,P,M,K:ROSTER.link(M)}}return ROS.memo}
/* 沒有座標的設備，用名單上那個單位的位置（NORTH.where 的第三個參數）。名單上沒有位置就不用比 */
const rlExt=()=>ROS.R.L.some(e=>!e.x&&e.lat!=null)?ROSTER.ext(rlM().K):undefined;
/* 備份：只有全部備份才帶名單（勾選幾臺的不帶）。匯入：一筆一筆比，比較晚改的贏，和設備同一個交易寫進去 */
{const {load,val,pack,unpack}=RX;Object.assign(RX,{
  async load(){await load();const v=await store.get(RLK);if(v===null)ROS.err=true;else ROS.R=ROSTER.clean(v)},
  val:k=>k===RLK?ROS.R:val(k),
  pack(st){const o=pack(st);if(st!==radio.st)return o;if(ROS.err)throw new Error(RLERR);return ROS.R.L.length?{...o,roster:ROS.R}:o},
  unpack(o,list){const u=unpack(o,list),inc=o&&o.roster?ROSTER.clean(o.roster):null;if(!inc||!inc.L.length)return u;if(ROS.err)throw new Error(RLERR);
    const R=ROSTER.merge(ROS.R,inc);return JSON.stringify(R)===JSON.stringify(ROS.R)?u:{puts:[...u.puts,[RLK,R]],done(){const s=u.done();ROS.R=R;return `${s}、單位名單 ${ROSTER.live(R).length} 個單位`}}}})}
