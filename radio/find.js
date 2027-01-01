/* 找關鍵字：不管寫在哪一格，有寫到的地點都列出來，寫著哪一格寫了什麼，點了直接到那一格。
 * 由 tools/build-radio.js 接進無線電大師，要接在最後面（每一種設備、會勘彙整、平面圖的內容都要找得到） */
/*@@PURE-START*/
/* ================= 找關鍵字（純邏輯） ================= */
const FIND=(()=>{
  /* 比對用的樣子：全形半形、大小寫、「台」和「臺」當成一樣，空白和橫線不算（iPhone 打橫線要換鍵盤，車牌、編號常常少打）。拆開的字（é 是兩個碼）用 NFKD，一個字一個字拆也不會不一樣。at＝每一個字是原文的第幾個字，畫記號時對得回去 */
  const fold=c=>c.normalize('NFKD').toLowerCase().replace(/台/g,'臺').replace(/[\s\u200b-\u200d\u2010-\u2015\u2060\u2212\ufe0f-]+/g,'');
  function norm(s){const C=[...String(s??'')],at=[];let t='';C.forEach((c,i)=>{const n=fold(c);for(let k=0;k<n.length;k++)at.push(i);t+=n});return {C,t,at}}
  /* 用空白隔開的每一個字都要有。還沒選好字的注音不算：打到一半時，結果才不會一直閃成「找不到」 */
  const words=q=>[...new Set(String(q??'').replace(/[\u3105-\u312f\u31a0-\u31bf\u02ca\u02c7\u02cb\u02d9]/g,'').split(/\s+/).map(w=>norm(w).t).filter(Boolean))].slice(0,6);
  /* 切成一段一段 [{s, on 是不是要找的字}]。很長的只留找到的那一段，前後用「…」 */
  function parts(s,ws,max=60){const {C,t,at}=norm(s),on=C.map(()=>false),o=[];let a=C.length;
    for(const w of ws)for(let i=t.indexOf(w);i>=0;i=t.indexOf(w,i+w.length)){a=Math.min(a,at[i]);for(let k=at[i];k<=at[i+w.length-1];k++)on[k]=true}
    const b=C.length<=max||a===C.length?0:Math.min(Math.max(0,a-12),C.length-max),e=Math.min(C.length,b+max),put=(s,f)=>{const l=o[o.length-1];if(l&&l.on===f)l.s+=s;else o.push({s,on:f})};
    if(b)put('…',false);for(let i=b;i<e;i++)put(C[i],on[i]);if(e<C.length)put('…',false);return o}

  /* ---------- 一臺寫過的每一格 ----------
   * [{l 哪一格, s 寫了什麼, g 歸在哪一類（只看其中一類時用）, to 點了到哪裡, hd 已經寫在卡片最上面的}]
   * to＝{t 分頁, s 那一格的選擇器, v 要先選好哪一個}，問題是 {pb 代號}。
   * o＝{is 它的問題, plans 它的平面圖, far(天線) 對方站臺的名稱} */
  const HD=/^(?:unit\.(?:br|grp|post)|car\.plate|boat\.no|site\.name)$/,MORE={},q1=s=>s.replace(/["\\]/g,'\\$&');
  const see=(x,p)=>{const s=RADIO.stepAt(x,p);return s?{t:'sv',s:`[data-svr="${s.k}"]`}:p.startsWith('sv.')?{t:'sv',s:`[data-rs="${p}"]`}:{t:'info',s:p.startsWith('unit.')?`[data-su],[data-rs="${p}"]`:p==='geo.lat'?'#stgeo':p==='freqs'?`[data-sec="rf:${x.id}"]`:/^(?:car|boat)\.type$/.test(p)?'[data-kd="type"]':`[data-rs="${p}"]`}};
  function fields(x,o){const L=[],W=x.kind==='car'||x.kind==='boat'?'規劃':'會勘',had=new Set(),add=(l,s,to,g=l,hd=false)=>{s=String(s??'').trim();if(s){L.push({l,s,to,g,hd});had.add(norm(s).t)}};
    add('名稱',RADIO.nameOf(x),{t:'info'},'名稱',true);add('編號',x.code,see(x,'code'),'編號',true);
    for(const f of TIDY.fields(x.kind)){const s=TIDY.text(x,f.p),na=s?'':RADIO.naOf(x,f.p);add(f.l,s?LOOK.unit(f,s):na?RADIO.NAV[na]:'',see(x,f.p),f.q?f.l.split('：')[0]:f.l,HD.test(f.p)&&!!s)}
    add(W+'人員',x.sv.who,see(x,'sv.who'));add(W+'備註',x.sv.note,see(x,'sv.note'));add('設備備註',x.note,see(x,'note'));
    if(MORE[x.kind])MORE[x.kind](x,add,o);
    /* 平面圖上自己打的字 */
    const P={t:'plan',s:'.stplan'};for(const p of o.plans){for(const l of p.labels||[])add('平面圖：房間',l.name,P,'平面圖');for(const q of p.objs||[])add('平面圖：設備名稱',q.label,P,'平面圖');
      for(const r of p.routes||[]){add(`平面圖：${ROUTE.name(r.k)}的規格`,r.spec,P,'平面圖');add(`平面圖：${ROUTE.name(r.k)}的備註`,r.note,P,'平面圖')}}
    /* 問題：自動看出來的，說明是從會勘清單、備註抄來的，上面那一格已經有了；建議作法只找使用者自己寫的（不然每一處都一樣） */
    for(const q of o.is){const to={pb:q.id},own=!ISS.isCode(q.id);add('問題',q.t,to);if(q.t0!==q.t)add('問題（原本的名稱）',q.t0,to,'問題');if(!had.has(norm(q.d).t)&&(!ISS.noted(q)||q.own.includes('d')))add(`「${q.t}」的現場狀況`,q.d,to,'問題');if(own||q.own.includes('do'))add(`「${q.t}」的建議作法`,q.do,to,'問題');add(`「${q.t}」的負責`,q.who,to,'負責');add(`「${q.t}」的預計完成`,ISS.roc(q.due),to,'預計完成')}
    return L}
  /* 站臺：機櫃、天線、對方站臺、型號 */
  MORE.site=(x,add,o)=>{const s=x.site;
    s.rk.forEach((r,i)=>{add(`機櫃 ${i+1} 的名稱`,r.n,{t:'rack',s:`[data-kd="kn${i}"]`},'機櫃');for(const q of SITE.sorted(r))add(`機櫃 ${i+1}・${SITE.uText(q)}`,SITE.nameOf(q),{t:'rack',s:`[data-own="${q.id}"]`,v:{ks:q.id}},'機櫃')});
    if(s.tw.h)for(const a of SITE.order(s)){const to={t:'tower',s:`[data-own="${a.id}"]`,v:{ka:a.id}};add('天線',a.n,to);add(`${a.n}的對方站臺`,o.far(a),to,'天線')}
    for(const r of SITE.list(x))if(r.key&&r.key!=='model')add(`${r.n}的型號`,r.m,{t:'list',s:`[data-kd="m:${q1(r.key)}"]`},'型號')};

  /* ---------- 找 ----------
   * L＝[{x, F 它的每一格}]。好幾個字：同一臺全部都有才算；跟欄位名稱一樣的字（「接地 損壞」的接地），那一格另外有對到別的字就算有。
   * 回傳 [{x, hits 找到的那幾格（對到愈多字的愈前面）}]，沒有要找的字就是 null */
  function find(L,q){const ws=words(q);if(!ws.length)return null;const out=[];
    for(const {x,F} of L){const got=new Set(),hits=[];for(const f of F){f.n??=norm(f.s).t;const m=ws.filter(w=>f.n.includes(w));if(!m.length)continue;
        if(ws.length>1){const l=norm(f.l).t;for(const w of ws)if(l.includes(w)&&!m.includes(w))m.push(w)}for(const w of m)got.add(w);if(!f.hd)hits.push({...f,k:m.length})}
      if(got.size===ws.length)out.push({x,hits:hits.sort((a,b)=>b.k-a.k)})}
    return out}
  /* 找到的寫在哪幾類：[[名稱, 幾處]…]，多的在前 */
  function groups(R){const m=new Map();for(const r of R)for(const h of r.hits)m.set(h.g,(m.get(h.g)||0)+1);return [...m].sort((a,b)=>b[1]-a[1])}
  /* 會勘常寫的（兩個地點以上都這樣寫）：[[寫法, 幾處]…]。不想打字的，點一下就找 */
  function often(L,n=12){const m=new Map();for(const {x,F} of L)for(const s of new Set(F.filter(f=>f.to.t==='sv'&&!/^\[data-rs/.test(f.to.s)).map(f=>f.s)))if([...s].length<=12&&/[^\d\s.,:/~～\-a-zA-Z]/.test(s)&&!/^[\d.]+ \S+$/.test(s))m.set(s,(m.get(s)||0)+1);
    return [...m].filter(q=>q[1]>1).sort((a,b)=>b[1]-a[1]).slice(0,n)}
  return {norm,words,parts,fields,find,groups,often}})();
/*@@PURE-END*/

/* ---------- 畫面 ----------
 * 自己一頁，要打字的格子在最上面：放在首頁中間的話，iPhone 的鍵盤一出來就把找到的蓋住了。
 * q 打的字、g 只看哪一類、old 剛才找過的、go 每一列點了到哪裡 */
const FD={q:'',g:'',old:[],go:[]};
/* 看得到的每一種設備（隱藏的不找，不然會露出來），照使用者自己的順序 */
const fdAll=()=>kindsOn().flatMap(stList),fdIndex=()=>fdAll().map(x=>({x,F:FIND.fields(x,{is:pbList(x),plans:svPlans(svProjOf(x)||{items:[]}).map(i=>i.p),far:siteFar()})}));
const fdHL=(s,ws,n)=>FIND.parts(s,ws,n).map(p=>p.on?`<mark>${esc(p.s)}</mark>`:esc(p.s)).join('');
/* 一個地點一張卡：上面是哪個單位，下面是寫在哪幾格 */
function fdCard(r,ws){const {x,hits:L}=r,n=RADIO.nameOf(x),u=RADIO.unitLabel(x.unit).split(' › ');if(u[u.length-1]===n)u.pop();
  const row=h=>`<button class="pbr" data-act="fdGo" data-i="${FD.go.push({id:x.id,to:h.to})-1}"><span><small>${esc(h.l)}</small>${fdHL(h.s,ws)}</span><i aria-hidden="true">›</i></button>`,a=L.length>5?4:L.length;
  return `<div class="panel pbp fdc"><button class="pbh pbu" data-act="openStation" data-id="${x.id}"><b>${fdHL(n,ws)}<small>${[u.join(' › '),x.code!==n?x.code:''].filter(Boolean).map(s=>fdHL(s,ws)).join('・')}</small></b><span aria-hidden="true">›</span></button>${L.slice(0,a).map(row).join('')}
    ${L.length>a?`<details data-sec="fd:${x.id}"${isOpen('fd:'+x.id,false)?' open':''}><summary>另外 ${L.length-a} 處</summary>${L.slice(a).map(row).join('')}</details>`:''}</div>`}
function fdHTML(q){const ws=FIND.words(q),A=FIND.find(fdIndex(),q),G=FIND.groups(A);if(!G.some(g=>g[0]===FD.g))FD.g='';FD.go=[];
  if(!A.length)return `<p class="empty">找不到「${esc(q.trim())}」。<br>${ws.length>1?'用空白隔開的每一個字，同一個地點都要有才會列出來。':'換短一點的字試試看。'}<br>畫在照片上的字、照片裡的字不會找。</p>`;
  const R=FD.g?A.map(r=>({...r,hits:r.hits.filter(h=>h.g===FD.g)})).filter(r=>r.hits.length):A,K=Object.keys(RADIO.KIND).filter(k=>R.some(r=>r.x.kind===k)),n=G.reduce((s,g)=>s+g[1],0);
  return `<p class="note" id="fdsum">有寫到「${esc(q.trim())}」的：<b>${K.map(k=>`${RADIO.KIND[k].n} ${R.filter(r=>r.x.kind===k).length} ${RADIO.KIND[k].q}`).join('、')}</b></p>
    ${G.length>1?`<select data-fdg aria-label="只看寫在哪裡的" style="margin-bottom:10px">${kOpt([['',`全部（${n} 處）`],...G.map(([g,c])=>[g,`只看寫在「${g}」的（${c} 處）`])],FD.g)}</select>`:''}
    ${K.map(k=>`${K.length>1?`<h2>${esc(RADIO.KIND[k].n)}</h2>`:''}${R.filter(r=>r.x.kind===k).map(r=>fdCard(r,ws)).join('')}`).join('')}`}
/* 首頁：看起來是搜尋框，點了就到那一頁。只有兩三臺的時候一眼就看完，不用放 */
RX.seek=()=>fdAll().length>3?'<button class="fdb" data-act="fdOpen">🔎 找關鍵字：地點、編號、寫過的字</button>':'';
/* 還沒打字：列出常寫的，點一下就找 */
function fdBody(){if(FIND.words(FD.q).length)return fdHTML(FD.q);const chips=(t,L)=>L.length?`<h2>${t}</h2><div class="chips">${L.map(([s,n])=>`<button class="chip" data-act="fdPick" data-v="${esc(s)}">${esc(s)}${n?`（${n}）`:''}</button>`).join('')}</div>`:'';
  return `<p class="note">會勘、設備資料、備註、問題、平面圖寫過的字都會找。好幾個字用空白隔開。</p>${chips('剛才找過的',FD.old.map(s=>[s]))}${chips('常寫的，點一下就找',FIND.often(fdIndex()))}`}
const fdDraw=()=>{const a=$('#fdl');if(a)a.innerHTML=fdBody()};
PG.find={n:'找關鍵字',dock:()=>'',st(v){if(!v)return {q:FD.q,g:FD.g};if(typeof v.q==='string')FD.q=v.q.slice(0,60);if(typeof v.g==='string')FD.g=v.g},show(){if(radio.err||!radio.st.length)return go('list');
  app.innerHTML=bar(`${backBtn()}<div class="title">找關鍵字</div>`)
  +`<main><input class="search" id="fdq" type="search" maxlength="60" placeholder="例：損壞、重拉、值班臺" value="${esc(FD.q)}" aria-label="找關鍵字" enterkeyhint="search" autocomplete="off"><div id="fdl">${fdBody()}</div></main>`}};
Object.assign(ACT,{
  /* 每次打開都是找新的（返回到這一頁才接著看剛才找到的）。直接把游標放進去：在手指按下去的這一刻才叫得出鍵盤 */
  fdOpen(){const q=FD.q.trim();if(q)FD.old=[q,...FD.old.filter(s=>s!==q)].slice(0,4);FD.q=FD.g='';go('find',null,null,{y:0});const el=$('#fdq');if(el)el.focus()},
  fdPick(b){FD.q=$('#fdq').value=b.dataset.v;FD.g='';fdDraw();scrollTo(0,0)},
  fdGo(b){const q=FD.go[+b.dataset.i],x=q&&radio.st.find(y=>y.id===q.id);if(!x)return;if(q.to.pb){if(pbOk())go('pbe',x.id,q.to.pb)}else stTo(x,q.to.t,q.to.s,q.to.v)}});
FLD.push((e,t)=>{if(t.dataset.fdg!=null){if(e.type==='change'){FD.g=t.value;fdDraw()}return true}
  if(t.id!=='fdq')return false;if(FD.q!==t.value){FD.q=t.value;FD.g='';fdDraw()}return true});
