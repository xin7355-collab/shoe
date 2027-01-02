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
  return {norm,flat,mine,notes,says,unno,drop,priv,unit,cab,cables,wireName,wireNo,words,items,kinds,brief,units}})();
/*@@PURE-END*/

/* ================= 畫面：彙整頁的「統計」「備註」「講稿」 =================
 * 統計的每一列點開都是哪些地點，再點一下到那個地點的那一格；只有一處的直接寫地點，少點一下 */
/* 「這些數字怎麼算的」。算法改了，這裡和 docs/features.md 要一起改 */
const PSHOW=['一臺設備算一處。同一個安檢所裝兩臺，是一個地點、兩處。','會勘清單有寫任何一項，或有寫會勘備註，就算已經會勘。','問題有三個來源：會勘清單、備註裡寫到「重拉」「延長線」「損壞」「鏽蝕」這類的會自動抓出來，還有自己按「＋」記的。寫「已更換」「不用換」的不會算。','同一個地點的同一種問題算一件。已解決、不列入的不算在裡面，放在「問題」最下面。','逾期＝過了預計完成的日期，還沒標成「已解決」。同一件事合在一起的，照先到的那一天算。','備註跟清單、或兩種備註寫的是同一件事，報告和講稿只講一次。整句都找得到才算重複，多寫了別的就照樣放。','每一項的寫法照你寫的字分。只差空白、標點的算同一種；意思一樣、字不一樣的會分開列。點項目名稱進去，按「統一寫法」就可以改成一樣。','每一項只統計已經會勘的，還沒會勘的列在最下面。','平面圖、照片、設備資料（序號、電瓶日期這些）沒有算進來。'];
const psTo=(x,k)=>`data-act="pbAt" data-s="${x.id}" data-k="${k}"`;
/* 一列。id＝記住開合用的、t 內容、s 小字、n 右邊的數字、w 橫條多長（0～1，不給就沒有橫條）、C 哪些地點 [[按鈕屬性, 名稱]…]。t、s 傳進來之前要先 esc */
function psRow({id,t,s='',n,w,C,c=''}){const one=C.length===1,h=`<span>${t}${one?`<small>${esc(C[0][1])}</small>`:''}${s?`<small>${s}</small>`:''}</span><b>${n}</b>${w==null?'':`<i style="width:${Math.max(1.5,Math.round(w*1000)/10)}%"></i>`}`;
  return one?`<button class="psr ${c}" ${C[0][0]}>${h}</button>`:`<details class="psr ${c}" data-sec="${esc(id)}"${isOpen(id,false)?' open':''}><summary>${h}</summary><div class="chips">${C.map(([a,l])=>`<button class="chip" ${a}>${esc(l)} ›</button>`).join('')}</div></details>`}
/* 一個會勘項目一張卡：一格一格列出每一種寫法幾處；寫法很多時先列前 5 種。算成問題的寫是哪一個問題 */
function psItem(S,kind,q){const box=q.F.map(({f,W,no})=>{const id=`ps${kind}.${f.p}.`,to=L=>L.map(x=>[psTo(x,q.k),S.nm.get(x.id)]),row=w=>{const T=new Map();for(const p of [...S.open,...S.ok])if(p.p===f.p&&w.L.includes(p.x))T.set(p.t,(T.get(p.t)||new Set()).add(p.x));return psRow({id:id+w.s,t:esc(w.s),s:T.size?`算成問題：${esc([...T].map(([t,s])=>t+(s.size<w.L.length?`（${s.size} 處）`:'')).join('、'))}`:'',n:`${w.L.length} 處`,w:w.L.length/q.all,C:to(w.L)})},R=W.map(row),n=R.length>7?5:R.length;
    return `${q.F.length>1?`<p class="psf">${esc(f.l)}</p>`:''}${R.slice(0,n).join('')}${R.length>n?`<details class="psr psm" data-sec="${id}+"${isOpen(id+'+',false)?' open':''}><summary><span>另外 ${R.length-n} 種寫法</span><b></b></summary>${R.slice(n).join('')}</details>`:''}${no.map(([t,L])=>psRow({id:id+'-'+t,t,n:`${L.length} 處`,C:to(L),c:'no'})).join('')}`}).join('');
  return `<div class="panel psl"><button class="pbh pbu" data-act="psLook" data-kind="${kind}" data-k="${q.k}"><b>${esc(q.n)}</b><span>${q.got?`${q.got}／${q.all} 處有寫`:'都還沒寫'}　<i aria-hidden="true">›</i></span></button>${q.got?box:''}</div>`}
/* 每個單位一列，欄位對齊；點開是那個單位的地點，寫著各有幾件 */
function psUnits(S,U){const has=x=>{const n=ISS.many(S.open.filter(q=>q.x===x));return S.todo.includes(x)?'（還沒會勘）':n?`（${n} 件）`:''},row=(a,b,c,d)=>`<span>${a}</span><b>${b}</b><b>${c}</b><b>${d}</b>`;
  return `<div class="panel psl psu"><p>${row('單位','已會勘','問題','備註')}</p>${U.map(u=>{const id='psu.'+u.label;return `<details class="psr" data-sec="${esc(id)}"${isOpen(id,false)?' open':''}><summary>${row(esc(u.s),`${u.done}／${u.all}`,u.n||'—',u.memo||'—')}</summary><div class="chips">${u.L.map(x=>`<button class="chip" data-act="pbSv" data-s="${x.id}">${esc(S.nm.get(x.id)+has(x))} ›</button>`).join('')}</div></details>`}).join('')}<p>${row('合計',`${S.done.length}／${S.X.length}`,S.n||'—',S.memo.length||'—')}</p></div>`}
/* 誰負責什麼：逾期的放最上面；再來一個人（單位）一列，加上還沒決定的，就是全部的件數。點開是哪幾件，先到期的在前，右邊的 ✏️ 改進度 */
function psPlan(S){const P=ISS.plan(S,today());if(!P)return '';const top=P.J.length,row=(id,t,L,c='',x='')=>{const d=L.map(j=>j.due).filter(Boolean).sort()[0];return `<details class="psr ${c}" data-sec="psw.${esc(id)}"${isOpen('psw.'+id,false)?' open':''}><summary><span>${t}${d?`<small>最早 ${esc(ISS.day(d,today()))}到期</small>`:''}</span><b>${L.length} 件</b><i style="width:${Math.max(1.5,Math.round(L.length/top*1000)/10)}%"></i></summary>${L.map(j=>pbAtRow(j.q,`${j.at}　${j.t}`)).join('')}${x}</details>`};
  return `<h2>誰負責、哪天完成</h2><div class="panel psl">${P.late.length?row('!','<span class="st hi">逾期</span>過了預計完成的日期',P.late):''}${P.who.map(({w,L})=>row('='+w,esc(w),L,'',/* 兩筆合成一件、各有人負責的那一列，沒有這個名稱可以改 */L.some(j=>j.L.some(q=>q.who===w))?`<div class="pbf"><button class="chip" data-act="pbWhoRe" data-w="${esc(w)}">✏️ 改名稱</button></div>`:'')).join('')}${P.none.length?row('?','還沒決定誰負責',P.none,'no'):''}</div>`}
function psStat({S}){const G=STAT.kinds(S.done),U=STAT.units(S),top=S.groups.length?Math.max(...S.groups.map(g=>g.n)):0;
  return `<details class="panel" data-sec="pshow"${isOpen('pshow',false)?' open':''}><summary>這些數字怎麼算的</summary><ul class="psh">${PSHOW.map(t=>`<li>${t}</li>`).join('')}</ul></details>
    ${S.groups.length?`<h2>問題（${S.groups.length} 種、${S.n} 件）</h2><div class="panel psl">${S.groups.map(g=>psRow({id:'psq.'+g.key,t:`${g.hi?'<span class="st hi">急</span>':''}${esc(g.t)}`,n:`${g.n} 件`,w:g.n/top,C:g.L.map(q=>[pbTo(q),q.at])})).join('')}</div>`:''}
    ${psPlan(S)}${U.length>1?`<h2>各單位</h2>${psUnits(S,U)}`:''}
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
