/* 依項目看：一次看全部地點的同一項（例如每一處的主機）：是哪個單位、怎麼寫、照片。
 * 由 tools/build-radio.js 接進無線電大師，要接在「整理資料」後面（選單、改一格、復原都用它的） */
/*@@PURE-START*/
/* ================= 依項目看（純邏輯） =================
 * 只整理、不改資料。X＝同一種設備，照使用者的順序排好了；pics(x)＝那一臺的照片 [{id, k 放在哪一項}] */
const LOOK=(()=>{
  /* 「設備資料」那一頁跟這一項有關的，有填才列 */
  const MORE={host:['model','sn','psu.model','psu.sn'],panel:['head'],ant:['ant.type','ant.h','ant.brand','ant.model'],bat:['bat.brand','bat.model','bat.type','bat.vNom','bat.ah','bat.installed'],chost:['model','sn'],cpanel:['head'],bhost:['model','sn'],bpanel:['head']};
  /* 旁邊已經寫了是哪一格，單位前面的字就不用再寫一次（「多長：28 m」，不是「多長：長 28 m」） */
  const unit=(f,t)=>!t?'':f.q&&f.q.u?f.q.u.replace(/^.*?#/,'#').replace('#',t):f.u?`${t} ${f.u}`:t;
  /* 一臺一筆：f＝[{f 欄位, t 寫了什麼, na 空著的原因}]、more＝[[名稱, 內容]…]、ph＝照片、t＝主要寫的那一格（照寫法分組用）。
   * all＝那一種設備全部的：大家型號都一樣時，每一張卡都印一次只會擋路 */
  function rows(X,k,pics,all=X){if(!X.length)return [];const D=TIDY.fields(X[0].kind),F=RADIO.stepBy[k].f.map(q=>D.find(f=>f.p===q.p)),many=new Set(all.map(x=>x.model)).size>1,M=(MORE[k]||[]).filter(p=>p!=='model'||many).map(p=>D.find(f=>f.p===p)).filter(Boolean);
    return X.map(x=>{const f=F.map(f=>({f,t:unit(f,TIDY.text(x,f.p)),na:RADIO.naOf(x,f.p)}));return {x,f,t:f[0].t,more:M.map(f=>[f.l,unit(f,TIDY.text(x,f.p))]).filter(q=>q[1]),ph:pics(x).filter(o=>o.k===k)}})}
  /* 有東西可以看的、什麼都還沒有的 */
  const on=r=>r.f.some(q=>q.t)||r.ph.length>0,split=R=>({on:R.filter(on),off:R.filter(r=>!on(r))});
  /* 一樣的寫法放一起：多的在前；沒寫、只有照片的放最後。回傳 [{t 寫法, list}] */
  function say(R){const m=new Map();for(const r of R)m.set(r.t,[...(m.get(r.t)||[]),r]);return [...m].map(([t,list])=>({t,list})).sort((a,b)=>!a.t-!b.t||b.list.length-a.list.length)}
  return {MORE,unit,rows,split,say}})();
/*@@PURE-END*/

/* ---------- 畫面 ----------
 * kind 看哪一種設備、k 看哪一項、by 怎麼排 */
const LK={kind:'',k:'',by:'at'},LKV=[['at','照地點排'],['say','一樣的寫法放一起'],['text','只看文字']];
const lkKind=()=>tdKindOf(LK),lkStep=()=>{const S=RADIO.KIND[lkKind()].steps,q=S.find(s=>s.k===LK.k)||S[0];LK.k=q.k;return q};
const lkRows=X=>LOOK.rows(X,lkStep().k,x=>{const sp=svProjOf(x);return sp?phOrder(sp):[]},stOf(lkKind()));
/* 畫面上一組一組的順序；左右滑看照片也照這個 */
function lkGroups(){const R=LOOK.split(lkRows(stList(lkKind()))),at=new Map(R.on.map(r=>[r.x.id,r]));
  return {...R,G:LK.by==='say'?LOOK.say(R.on).map(g=>({label:`${g.t||'還沒寫'}（${g.list.length} 處）`,list:g.list})):RX.groups(lkKind(),R.on.map(r=>r.x)).map(g=>({label:g.label,list:g.list.map(x=>at.get(x.id))}))}}
/* 地點下面那一行：哪個單位（最後一段跟地點一樣的不重複寫）、編號 */
function lkUnit(x){const n=RADIO.nameOf(x),u=RADIO.unitLabel(x.unit).split(' › ');if(u[u.length-1]===n)u.pop();return [esc(u.join(' › ')),x.code&&x.code!==n?`<span class="kln">${esc(x.code)}</span>`:''].filter(Boolean).join('・')}
/* 一格：整段文字都看得到，點下去直接選。真正的選單蓋在上面、看不見：手機自己的選單最好按 */
const lkSel=(x,f)=>`<select data-lkf="${f.p}" data-id="${x.id}" aria-label="${esc(`${RADIO.nameOf(x)}：${f.l}`)}">${tdOpts(x,f)}</select>`;
/* 只有一格的，照片放在文字右邊，一個畫面才看得到好幾處 */
function lkCard(r){const {x}=r,many=r.f.length>1,no=r.f.filter(q=>!q.t&&!q.na),ph=LK.by==='text'?[]:r.ph;
  return `<div class="panel lkc${ph.length&&!many?' one':''}" data-id="${x.id}"><div class="lkb"><button class="lkh" data-act="lkGo" data-id="${x.id}"><span>${esc(RADIO.nameOf(x))}<small>${lkUnit(x)}</small></span><i aria-hidden="true">›</i></button>
    ${r.f.filter(q=>q.t||q.na).map(q=>`<label class="svf lkf${q.t?' on':''}">${many?`<small>${esc(q.f.q.l)}</small>`:''}<span>${esc(q.t||RADIO.NAV[q.na])}</span>${lkSel(x,q.f)}</label>`).join('')}
    ${no.length?`<div class="chips lkn">${no.map(q=>`<label class="chip">＋ ${esc(q.f.q.l)}${lkSel(x,q.f)}</label>`).join('')}</div>`:''}
    ${r.more.length?`<p class="note lkm">${r.more.map(([l,t])=>`${esc(l)}：${esc(t)}`).join('　')}</p>`:''}</div>
    ${ph.length?`<div class="photos lkp">${ph.map(o=>`<button class="ph" data-act="lkPhoto" data-id="${o.id}" aria-label="${esc(RADIO.nameOf(x))}：看照片"><img data-pid="${o.id}" alt=""></button>`).join('')}</div>`:''}</div>`}
PG.look={n:'依項目看',dock:()=>tdLast()?tdMsg():'',st(v){if(!v)return {...LK};if(LKV.some(q=>q[0]===v.by))LK.by=v.by;for(const k of ['kind','k'])if(typeof v[k]==='string')LK[k]=v[k]},
  show(){if(radio.err||!radio.st.length)return go('list');const q=lkStep(),{G,on,off}=lkGroups(),{steps:S,q:qw}=RADIO.KIND[lkKind()],nx=S[(S.indexOf(q)+1)%S.length],ph=on.reduce((a,r)=>a+r.ph.length,0),ways=LOOK.say(on).filter(g=>g.t).length;
    app.innerHTML=bar(`${backBtn()}<div class="title">依項目看</div>`)
    +`<main><div class="soh tdh lkt">${tdKindSel('lk',LK)}<select data-lk="k" aria-label="看哪一項">${kOpt(S.map(s=>[s.k,s.n]),q.k)}</select></div>
      <div class="soh tdh"><select data-lk="by" aria-label="怎麼排">${kOpt(LKV,LK.by)}</select>${ways>1&&TIDY.wordy(TIDY.field(lkKind(),q.f[0].p))?'<button class="chip" data-act="lkWord">🧹 統一寫法</button>':''}</div>
      <p class="note">${on.filter(r=>r.f.some(q=>q.t)).length} ${qw}有寫${ways>1?`（${ways} 種寫法）`:''}，照片 ${ph} 張</p>
      ${G.map(g=>`${g.label&&(G.length>1||LK.by==='say')?`<h2>${esc(g.label)}</h2>`:''}${g.list.map(lkCard).join('')}`).join('')||'<p class="empty">這一項還沒有寫，也沒有照片。</p>'}
      ${off.length?`<details class="panel" data-sec="lkoff"${isOpen('lkoff',false)?' open':''}><summary>還沒寫、也沒有照片的（${off.length}）</summary><div>${off.map(r=>`<button class="pbr" data-act="lkGo" data-id="${r.x.id}"><span>${esc(RADIO.nameOf(r.x))}<small>${lkUnit(r.x)}</small></span><i>${r.f[0].na?RADIO.NAV[r.f[0].na]:''} ›</i></button>`).join('')}</div></details>`:''}
      ${S.length>1?`<button class="b" data-act="lkNext" data-k="${nx.k}" style="margin-top:14px">下一項：${esc(nx.n)} ›</button>`:''}</main>${PG.look.dock()}`;lkWatch()}};
/* 改好一格：只換那一張卡。照寫法分組時也不當場重排，不然剛改的那一張會跳走 */
function lkSet(x){if(view.name!=='look')return;const el=app.querySelector(`.lkc[data-id="${x.id}"]`),d=$('.dock'),h=PG.look.dock();if(el){el.outerHTML=lkCard(lkRows([x])[0]);lkWatch()}
  if(d)d.outerHTML=h;else app.insertAdjacentHTML('beforeend',h);document.documentElement.classList.toggle('docked',!!h)}
/* 換一項看：停在同一個地點，不用重新找 */
function lkTo(k){const top=$('.lkt').getBoundingClientRect().bottom,at=LK.by==='say'||scrollY<120?null:[...app.querySelectorAll('.lkc')].find(c=>c.getBoundingClientRect().bottom>top+20),y=at&&at.getBoundingClientRect().top;LK.k=k;render();if(!at)return scrollTo(0,0);
  const L=stList(lkKind()).map(x=>x.id),c=L.slice(L.indexOf(at.dataset.id)).map(id=>app.querySelector(`.lkc[data-id="${id}"]`)).find(Boolean);scrollTo(0,c?Math.max(0,scrollY+c.getBoundingClientRect().top-y):0)}
/* 捲到附近的照片才讀、離遠了就放掉：幾十個地點的照片全部放在畫面上，記憶體小的手機會當掉 */
let lkIO=null,lkOn=false;const lkNear=new Set();
function lkWatch(){if(lkIO)lkIO.disconnect();lkNear.clear();lkIO=new IntersectionObserver(E=>{for(const {target:t,isIntersecting:y} of E)if(!y){lkNear.delete(t);t.removeAttribute('src')}else if(!t.src)lkNear.add(t);lkLoad()},{rootMargin:'900px 0px'});for(const t of app.querySelectorAll('.lkp img'))lkIO.observe(t)}
/* 一次一張，看得到的先讀 */
async function lkLoad(){if(lkOn)return;lkOn=true;try{for(;;){const far=t=>{const r=t.getBoundingClientRect();return r.bottom<0?-r.bottom:Math.max(0,r.top-innerHeight)};let t=null,d=0;for(const q of lkNear){const f=far(q);if(!t||f<d){t=q;d=f}}if(!t)return;lkNear.delete(t);if(t.isConnected)await loadIds([t.dataset.pid])}}finally{lkOn=false}}
Object.assign(ACT,{
  lkOpen(){go('look')},
  /* 到那一臺的那一列；返回還是停在這裡 */
  lkGo(b){const x=radio.st.find(q=>q.id===b.dataset.id);if(x)stTo(x,'sv',`[data-svr="${lkStep().k}"]`)},
  lkNext(b){LK.k=b.dataset.k;render();scrollTo(0,0)},
  /* 左右滑：接著看下一個地點的照片 */
  lkPhoto(b){const L=lkGroups().G.flatMap(g=>g.list.flatMap(r=>r.ph.map(o=>({p:svProjOf(r.x),id:o.id,t:RADIO.nameOf(r.x),s:r.t})))),q=L.find(o=>o.id===b.dataset.id);if(q)peOpen(q.p,q.id,L)},
  lkWord(){const f=lkStep().f[0].p;TD.tab='word';TD.kind=lkKind();TD.w=f;go('tidy')}});
FLD.push((e,t)=>{const d=t.dataset;if(!d.lk&&!d.lkf)return false;if(e.type!=='change')return true;const v=t.value;
  if(d.lk==='k')lkTo(v);else if(d.lk==='by'){LK.by=v;soRender()}else if(d.lk==='kind'){/* 換一種設備：看同樣名稱的那一項 */const s=lkStep().s,q=RADIO.KIND[v].steps.find(q=>q.s===s);LK.kind=v;LK.k=q?q.k:'';render();scrollTo(0,0)}
  else{const x=radio.st.find(q=>q.id===d.id),f=x&&TIDY.field(x.kind,d.lkf);if(x&&f)tdFill(x,f,v,lkSet)}return true});
{const home=RX.home;RX.home=()=>{const a=home();return a.length?['<button class="b" data-act="lkOpen">🔍 依項目看</button>',...a]:a}}
