/* 清單排序、自己排順序、勾選匯出（報告、備份）。由 tools/build-radio.js 接進無線電大師，要等每一種設備和會勘彙整都登記好 */
/*@@PURE-START*/
const LST=(()=>{
  /* 排序方式。代號存在設定裡，只能新增、不可以改名；認不得的當成「照單位」 */
  const MODE=[['','照單位'],['ns','由北到南'],['name','照地點名稱'],['code','照設備編號'],['new','最近改過的在前'],['date','會勘日期新的在前'],['todo','還沒做完的在前'],['prob','問題多的在前'],['own','自己排']];
  /* 設定可能是別支手機來的、壞的：讀的時候才檢查，看不懂就當成沒有 */
  const at=(o,k)=>o&&typeof o==='object'&&Object.hasOwn(o,k)?o[k]:null,ID=/^[A-Za-z0-9_-]{1,40}$/;
  const mode=(s,k)=>{const v=at(s.sort,k);return MODE.some(m=>m[0]===v)?v:''};
  const own=(s,k)=>{const v=at(s.ord,k);return Array.isArray(v)?[...new Set(v.filter(id=>typeof id==='string'&&ID.test(id)))].slice(0,5000):[]};
  /* 排成一串。ids＝自己排的順序（新增的還沒排，放最後）、open(x)＝還有幾個問題、at＝每一臺在多北邊（NORTH.where）。分不出先後的照「照單位」的順序 */
  function sort(list,m,{ids=[],open=()=>0,at=new Map()}={}){const L=RADIO.group(list).flatMap(g=>g.list),pos=new Map(ids.map((id,i)=>[id,i])),up=(a,b)=>a-b,dn=(a,b)=>a<b?1:a>b?-1:0;
    const R={name:[x=>RADIO.nameOf(x),RADIO.cmp],code:[x=>x.code,(a,b)=>!a-!b||RADIO.cmp(a,b)],new:[x=>x.updated||'',dn],date:[x=>x.sv.date||'',dn],prob:[x=>open(x),dn],own:[x=>pos.get(x.id)??1e9,up],ns:[x=>at.has(x.id)?at.get(x.id).lat:-1e9,dn],
      todo:[x=>{const g=RADIO.progress(x);return g.all?g.n/g.all:1},up]}[m];
    if(!R)return L;const K=new Map(L.map(x=>[x.id,R[0](x)]));return L.sort((a,b)=>R[1](K.get(a.id),K.get(b.id)))}
  /* 清單的分組：照單位才有標題，其他排法是一長串。由北到南時，不知道在哪裡的另外放最後一組，不可以混在裡面 */
  function groups(list,m,o={}){if(!m)return RADIO.group(list);const L=sort(list,m,o);if(m!=='ns')return [{label:'',list:L}];const at=o.at||new Map();
    return [{label:'',list:L.filter(x=>at.has(x.id)),at},{label:'還不知道在哪裡',list:L.filter(x=>!at.has(x.id)),at}].filter(g=>g.list.length)}
  /* 把 id 移到第 to 個（0 起算，超出範圍就到頭為止），不改傳進來的 */
  function move(ids,id,to){const i=ids.indexOf(id);if(i<0)return ids;const o=ids.filter(q=>q!==id);o.splice(Math.max(0,Math.min(o.length,to)),0,id);return o}
  /* ---------- 好幾處合成一份 ----------
   * 一份最多 9 MB（FIT）。照片縮到長邊 800 左右還放不下才分冊。
   * size＝這一處至少要多少 MB。文字和圖是量過的，抓寬一點：抓少了，文字頁會被迫用低解析度重畫。[Word, PDF]，PDF 的文字頁是圖，比較大 */
  const TXT={fixed:[.14,.32],car:[.22,.45],boat:[.28,.55],site:[.3,.8]},size=(ph,pdf,kind)=>(TXT[kind]||TXT.site)[pdf?1:0]+ph*(FIT.MIN+(pdf?7e3:2e3))/1e6;
  /* 冊數最少、每一冊差不多大（照片才會一樣清楚），順序不變。單獨一處就超過的自己一冊，照片再縮小一點 */
  function split(L,mb,max=FIT.MAX/1e6){const cut=max=>{const o=[];let s=0;for(const q of L){const m=mb(q);if(!o.length||s+m>max){o.push([]);s=0}o[o.length-1].push(q);s+=m}return o},n=cut(max).length;if(n<2)return cut(max);
    let lo=0,hi=max;for(let i=0;i<24;i++){const m=(lo+hi)/2;if(cut(m).length>n)lo=m;else hi=m}return cut(hi)}
  /* R：[{x, blocks, figs, n 幾張照片}]。第一頁是目錄，每一處從新的一頁開始，章節、照片號碼各自從 1 編 */
  function join(R,title,pdf){const B=[{t:'title',s:title},{t:'table',toc:1,head:['項次','地點','設備編號','會勘日期','照片',...(pdf?['頁次']:[])],w:pdf?[8,36,20,16,10,10]:[8,42,22,17,11],al:'clcccc',
      rows:R.map((r,i)=>[String(i+1),RADIO.nameOf(r.x),r.x.code||'—',r.x.sv.date||'未填',r.n?String(r.n):'—',...(pdf?['@p'+i]:[])])}];
    /* 圖的代號前面加上第幾處，不然每一處都會拿到同一張平面圖 */
    R.forEach((r,i)=>{for(const b of r.blocks)B.push(b.t==='title'?{...b,pb:1,at:i}:b.t==='plan'?{...b,k:`${i}.${b.k||'plan'}`}:b.t==='h'||b.t==='photos'?{...b,lv:2}:b)});
    return {blocks:B,figs:Object.fromEntries(R.flatMap((r,i)=>Object.entries(r.figs).map(([k,f])=>[`${i}.${k}`,f])))}}
  /* 合成一份的名稱：全部同一種設備就寫那一種的報告名稱 */
  const title=X=>{const K=[...new Set(X.map(x=>x.kind))];return K.length===1?`無線電${RADIO.KIND[K[0]].n}`:'無線電設備'};
  /* ---------- 匯出：上次選的、交出去過的 ----------
   * 跟排序一樣存在設定裡，讀的時候才檢查。go＝怎麼交出去：1 一次全部、mail 一封一封寄；nt＝會勘彙整的備註：全部（重複的只寫一次）、整段照抄、只放會勘備註、不放；pf＝會勘彙整的檔案（沒選過就照 f）；ap＝簡報要不要附錄；tf＝地點清單的檔案；cf＝涵蓋的檔案 */
  const OPT={w:['sv','pb'],f:['docx','pdf'],one:['1','0'],ph:['1','0'],go:['1','mail'],nt:['all','full','sv','0'],pf:['docx','pdf','pptx'],ap:['1','0'],tf:['xlsx','pdf','docx','kml'],rf:['xlsx','csv','kml','gale'],cf:['docx','pdf','png','xlsx','far']},opt=s=>Object.fromEntries(Object.entries(OPT).map(([k,V])=>{const v=at(s.outo,k),f=at(s.outo,'f');return [k,V.includes(v)?v:k==='pf'&&OPT.f.includes(f)?f:V[0]]}));
  /* 哪一臺的報告什麼時候交出去過 */
  const sent=s=>Object.fromEntries(Object.entries(at(s,'out')||{}).filter(([k,v])=>ID.test(k)&&typeof v==='string'&&/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v)&&Date.parse(v)));
  /* 記下這幾臺剛交出去。have＝現在有哪幾臺，已經刪掉的順便拿掉 */
  function mark(s,ids,now,have){const o=sent(s),on=new Set(have);for(const id of ids)o[id]=now;return Object.fromEntries(Object.entries(o).filter(q=>on.has(q[0])))}
  /* 同一封信還放不放得下：全部加起來也不可以超過一份的上限，至少放一個 */
  const room=(n,sum,size)=>!n||n<10&&sum+size<=FIT.MAX;
  return {MODE,mode,own,sort,groups,move,size,split,join,title,opt,sent,mark,room}})();
/*@@PURE-END*/
/* ================= 排序 ================= */
/* 在多北邊。藏起來的種類不算：不然看別臺排在哪裡，就猜得到有那一臺 */
const lsAt=()=>NORTH.where(kindsOn().flatMap(stOf),rlPh,rlExt());
const lsM=k=>LST.mode(settings,k),lsNs=k=>lsM(k)==='ns',lsO=k=>({ids:LST.own(settings,k),open:pbOpenN,at:lsNs(k)?lsAt():undefined});
function lsSet(k,m){/* 第一次「自己排」：從現在看到的順序開始排 */if(m==='own'&&!LST.own(settings,k).length)odSave(k,stList(k).map(x=>x.id));settings.sort={...settings.sort,[k]:m};saveSettings()}
/* 由北到南時，卡片上多一行座標和地址。沒有座標的要說是照什麼排的，排錯了使用者才知道要改哪裡。車、船沒有自己的座標，跟著單位 */
function lsCard(x,g){if(!g.at)return '';const w=g.at.get(x.id),mv=!stUI[x.kind].geo,ad=x.addr.trim();
  const t=mv?w?w.by==='team'?'照同一隊的位置排':'跟著單位排':'還不知道這個單位在哪裡':!w?ad?'地址看不出是哪個鄉鎮市區':'還沒有座標，也沒有地址':{geo:GEO.text(x.geo)||'座標還沒填完整',ph:'沒有座標，用照片的位置排',ro:'沒有座標，用單位名單上的位置排',addr:`沒有座標，用地址排（${w.n}）`,unit:'沒有座標，跟同一個單位的排在一起'}[w.by];
  return `<small class="gps">📍 ${esc(t)}${ad&&!mv?`<br>${esc(ad)}`:''}</small>`}
const lsNote=k=>{const W=lsAt(),n=stList(k).filter(x=>!W.has(x.id)).length,{q}=RADIO.KIND[k];return stUI[k].geo?`照座標由北往南排。沒有座標的，看單位名單上的位置，再看地址寫的是哪個鄉鎮市區。${n?`還有 ${n} ${q}不知道在哪裡，放在最後面：點進去填座標或地址就會排好。`:''}`:`照所屬的單位由北往南排。${n?`還有 ${n} ${q}不知道單位在哪裡，放在最後面：幫那個單位的固定臺填座標或地址就會排好。`:''}`};
Object.assign(RX,{groups:(k,list)=>LST.groups(list,lsM(k),lsO(k)),card:lsCard,
  tools(){const k=homeKind(),n=stOf(k).length,m=lsM(k);return n&&!radio.err?`<div class="${n>1?'two':'stack'}" style="margin-top:14px">${n>1?`<select data-ls="sort" aria-label="清單怎麼排">${kOpt(LST.MODE.map(([v,t])=>[v,'排序：'+t]),m)}</select>`:''}<button class="b" data-act="outGo">☑ 勾選匯出</button></div>${m==='own'&&n>1?'<button class="b" data-act="odGo" style="margin-top:10px">↕ 調整順序</button>':m==='ns'&&n>1?`<p class="note">${lsNote(k)}</p>`:''}`:''},
  bak:()=>radio.st.length?'<button class="b" data-act="outGo">只備份幾臺（勾選）</button>':'',
  /* 自己排好的順序、上次選的不要被換掉；匯出過的兩邊都算 */
  keep:(o,n)=>({...(o.sort?{sort:o.sort,ord:o.ord}:{}),...(o.outo?{outo:o.outo}:{}),out:{...LST.sent(n),...LST.sent(o)}})});
/* ---------- 自己排 ----------
 * 點一臺，再用底下的按鈕移。按住上、下會一直走；要移很遠就直接選「第幾個」 */
function odSave(k,ids){settings.ord={...settings.ord,[k]:ids};saveSettings()}
/* 排的是什麼：一種設備，或 ODS 裡登記的（會勘路線）。L()＝現在的順序 [{id, n 名稱, s 小字}]、save(ids)、q 量詞 */
const ODS={},odOf=k=>ODS[k]||{L:()=>LST.sort(stOf(k),'own',lsO(k)).map(x=>({id:x.id,n:RADIO.nameOf(x),s:x.code})),save:ids=>odSave(k,ids),q:(RADIO.KIND[k]||{}).q},odL=()=>odOf(view.pid).L(),odIds=()=>odL().map(q=>q.id);
const odNow=()=>{const L=odIds();return {L,i:Math.max(0,L.indexOf(view.od))}};
function odDock(){const {L,i}=odNow();if(!L.length)return '';const x=odL()[i],end=(a,t,off)=>`<button type="button" class="t" data-act="${a}" ${off?'disabled':''}>${t}</button>`;
  return `<div class="dock"><div class="kd"><div class="kd-s od"><b>${esc(x.n)}</b><select data-ls="at" aria-label="移到第幾個">${kOpt(L.map((id,n)=>[String(n),`第 ${n+1} 個`]),String(i))}</select></div>
    <div class="kd-n k4">${end('odTop','最上面',!i)}${kArrows(KARR.slice(1,3))}${end('odEnd','最下面',i===L.length-1)}</div></div></div>`}
/* 只搬那一列、重寫號碼：按住的時候不可以整頁重畫，不然 iPhone 會漏掉下一下 */
function odDraw(){const {L,i}=odNow(),box=$('#odl');if(!box)return;for(const [n,id] of L.entries()){let el=box.children[n];if(el.dataset.id!==id){el=box.querySelector(`[data-id="${id}"]`);box.insertBefore(el,box.children[n])}el.firstElementChild.textContent=n+1;el.classList.toggle('on',n===i);el.setAttribute('aria-pressed',n===i)}
  const el=box.children[i],r=el.getBoundingClientRect(),top=$('.bar').getBoundingClientRect().bottom,bot=$('.dock').getBoundingClientRect().top;if(r.top<top+60||r.bottom>bot-60)scrollBy(0,(r.top+r.bottom-top-bot)/2)}
function odTo(n){const {L,i}=odNow(),to=Math.min(L.length-1,Math.max(0,n));if(to===i)return false;view.od=L[i];odOf(view.pid).save(LST.move(L,L[i],to));return true}
PG.ord={n:'調整順序',dock:odDock,show(){const X=odL();if(X.length<2)return back();if(!view.od)view.od=X[0].id;
    app.innerHTML=bar(`${backBtn()}<div class="title">調整順序</div>`)
    +`<main><p class="note" style="margin-top:0">點一${odOf(view.pid).q}，再用下面的按鈕移。</p><div class="panel" id="odl">${X.map(x=>`<button class="pbr odr" data-act="odPick" data-id="${x.id}"><i class="idx"></i><span>${esc(x.n)}${x.s&&x.s!==x.n?`<small>${esc(x.s)}</small>`:''}</span></button>`).join('')}</div></main>${odDock()}`;odDraw()},
  nud:{step(dx,dy){if(odTo(odNow().i+dy))return true;toast(dy<0?'已經在最上面了':'已經在最下面了');return false},live(){odDraw()},end(){odDraw();kDock(odDock())}}};
/* ================= 勾選匯出 ================= */
/* 看得到的：照種類、照首頁的順序。[{label, X}]；只有一長串（不照單位排）時沒有標題 */
function outGroups(){const K=kindsOn().filter(k=>stOf(k).length);if(!K.includes(view.ok))view.ok='';
  return (view.ok?[view.ok]:K).flatMap(k=>RX.groups(k,stOf(k)).map(g=>({label:[!view.ok&&K.length>1&&RADIO.KIND[k].n,g.label].filter(Boolean).join('　'),X:g.list})))}
const outX=()=>outGroups().flatMap(g=>g.X).filter(x=>view.oi.has(x.id));
const outPh=x=>{const sp=svProjOf(x);return sp?sp.photos.length:0},outDay=t=>{const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()}`};
function outDock(){const X=view.oi?outX():[],n=X.length,ph=X.reduce((a,x)=>a+outPh(x),0),off=n?'':'disabled';
  return `<div class="dock"><div><div class="dock-s"><span>${n?`已勾 ${n} 處${ph?`・照片 ${ph} 張`:''}`:'點一下打勾，再選要匯出什麼'}</span></div><div class="two"><button class="b" data-act="outBak" ${off}>匯出備份</button><button class="b primary" data-act="outRep" ${off}>匯出報告</button></div></div></div>`}
/* 匯出過的寫哪一天；之後又改過的要講，才知道要不要重寄 */
const outSaid=(x,t)=>t?`・<em>${outDay(t)} 匯出${(x.updated||'')>t?'後又改過':'過'}</em>`:'';
const outRow=(x,T)=>{const y=view.oi.has(x.id),t=RADIO.nameOf(x);return `<button class="pbr our${y?' on':''}" data-act="outPick" data-id="${x.id}" aria-pressed="${y}"><i class="tk"></i><span>${esc(t)}<small>${x.code&&x.code!==t?esc(x.code)+'・':''}${stBrief(x)}${outSaid(x,T[x.id])}</small></span></button>`};
PG.out={n:'勾選匯出',dock:outDock,show(){const K=kindsOn().filter(k=>stOf(k).length);if(!K.length)return go('list');if(!view.oi){view.oi=new Set();view.ok=K.includes(homeKind())&&K.length>1?homeKind():''}
    const G=outGroups(),A=G.flatMap(g=>g.X),T=LST.sent(settings),nw=A.filter(x=>!T[x.id]).length;for(const id of [...view.oi])if(!A.some(x=>x.id===id))view.oi.delete(id);
    app.innerHTML=bar(`${backBtn()}<div class="title">勾選匯出</div>`)
    +`<main><div class="soh ouh">${K.length>1?`<select data-ls="kind" aria-label="要看哪一種設備">${kOpt([['','全部種類'],...K.map(k=>[k,`${RADIO.KIND[k].n}（${stOf(k).length}）`])],view.ok)}</select>`:`<b>共 ${A.length} 處</b>`}<button class="chip" data-act="outAll">全選</button><button class="chip" data-act="outNone">全不選</button></div>
      ${nw&&nw<A.length?`<button class="b" data-act="outNew" style="margin-bottom:10px">只選還沒匯出過的（${nw} 處）</button>`:''}
      ${G.map((g,i)=>`${g.label?`<div class="ouk"><h2>${esc(g.label)}</h2>${G.length>1?`<button class="chip" data-act="outGrp" data-i="${i}">選這組</button>`:''}</div>`:''}<div class="panel"${g.label?'':' style="margin-bottom:10px"'}>${g.X.map(x=>outRow(x,T)).join('')}</div>`).join('')}
      <p class="note">備份檔只有勾選的這幾處，傳到另一支手機按「匯入備份檔」就會合併進去。怕手機壞掉或要換手機，請到「設定」按「備份全部資料」。</p></main>${outDock()}`}};
/* 打勾只換那幾列的樣子和底下的字，不重畫整頁：清單很長時會跳 */
function outMark(){for(const el of app.querySelectorAll('.our')){const y=view.oi.has(el.dataset.id);el.classList.toggle('on',y);el.setAttribute('aria-pressed',y)}const d=$('.dock');if(d)d.outerHTML=outDock()}
/* ---------- 選匯出什麼 ----------
 * 記住這次選的，下一次先帶出來 */
const outCan=()=>{try{return navigator.canShare({files:[new File(['1'],'a.pdf',{type:'application/pdf'})]})}catch(e){return false}};
const OUTF=[['docx','Word（可以再修改）'],['pdf','PDF（適合傳送、列印）']],outP=n=>[['1',`放進去（${n} 張）`],['0','不放照片，檔案比較小']];
/* 要選什麼：F＝[[記在哪, 標題, 選項]…]；say(o, hide)＝下面的說明，一句一句，用不到的那一格用 hide(哪一格, true) 收起來。按取消回傳 null */
function outForm(t,F,say){return new Promise(res=>{const o=LST.opt(settings);for(const [k,,L] of F)if(!L.some(q=>q[0]===o[k]))o[k]=L[0][0];
  const m=modal(`<p><b>${t}</b></p><div class="stack">${F.map(([k,lab,L])=>`<label class="fld"><span>${lab}</span><select data-oo="${k}">${kOpt(L,o[k])}</select></label>`).join('')}<p class="note" style="margin:0" id="outn"></p></div>
    <div class="sheet-row" style="margin-top:14px"><button class="b" data-r="0">取消</button><button class="b primary" data-r="1">開始匯出</button></div>`,(e,mm)=>{const b=e.target.closest('[data-r]');if(!b)return;mm.remove();if(b.dataset.r!=='1')return res(null);settings.outo={...o};saveSettings();res(o)});
  const hide=(k,v)=>m.querySelector(`[data-oo="${k}"]`)?.closest('.fld').toggleAttribute('hidden',v),note=()=>{m.querySelector('#outn').textContent=say(o,hide).filter(Boolean).join('')};
  m.addEventListener('click',e=>{if(e.target===m)res(null)});m.addEventListener('change',e=>{const k=e.target.dataset.oo;if(k){o[k]=e.target.value;note()}});note()})}
function outAsk(X){const can=X.length>1&&outCan(),ph=X.reduce((a,x)=>a+outPh(x),0),S=pbSum(X),left=X.filter(x=>{const g=RADIO.progress(x);return g.n<g.all}).length;
  return outForm(`匯出 ${X.length} 處的報告`,[['w','內容',[['sv','每一處的報告'],...(ISS.any(S)?[['pb',`會勘彙整（${S.n?`${S.n} 件待處理`:'統計、備註'}）`]]:[])]],['f','檔案',OUTF],...(X.length>1?[['one','幾個檔案',[['1','合成一個檔案，第一頁是目錄'],['0','每一處各一個檔案']]]]:[]),...(ph?[['ph','照片',outP(ph)]]:[]),...pbNt(S),...(can?[['go','怎麼交出去',[['1','一次全部儲存或分享'],['mail','寄信：做好一封寄一封']]]]:[])],
    (o,hide)=>{const sv=o.w==='sv',one=X.length>1&&o.one==='1',V=sv&&one?LST.split(X,outMB(o)):[],k=sv&&X.length>1&&!one?X.length:V.length;hide('one',!sv);hide('go',k<2);hide('nt',sv);
      return [sv&&left?`有 ${left} 處還沒填完，沒填的會印「未填」。`:'',V.length>1?`照片比較多，會分成 ${V.length} 個檔案。`:'',can&&k>1&&o.go==='mail'?`每一封寄出去都在 13 MB 以內，放得下的會放在同一封。${one?'':`想少寄幾封，改選「合成一個檔案」只要 ${LST.split(X,outMB(o)).length} 封。`}`:`${k>1?'每個':''}檔案${k>1?'都':''}在 9 MB 以內，寄信一封不會超過 13 MB。`,/* 一張分不到 0.35 MB，就會比原本的清楚度（長邊 1600）小 */sv&&one&&o.ph==='1'&&ph*.35/V.length>7.7?'照片會縮小；要看得最清楚，改選「每一處各一個檔案」。':'',sv?'':pbPriv(S,o.nt),!sv&&S.groups.some(g=>g.L.some(q=>!q.ask))?'有的問題還沒選「要上級協助什麼」，只是不會列在「需要上級協助的事項」。':'']})}
/* ---------- 產生、存檔 ----------
 * 一次只做一個檔案；做好的先放著，滿 10 個或 40 MB 就先請使用者存，存完再做下一批，記憶體才放得下 */
const outMB=o=>x=>LST.size(o.ph==='1'?outPh(x):0,o.f==='pdf',x.kind);
/* 要做哪些檔案：[{n 哪幾處（失敗時要講）, x 是哪幾臺（記下匯出過）, make()→{name, blob, bad}}] */
function outJobs(X,o){const k=o.f,on=o.ph==='1',P=x=>{const sp=on&&svProjOf(x);return sp?phOrder(sp):[]},N=RADIO.names(X);
  if(o.w==='pb'){const S=pbSum(X),al=on?pbAlbum(S):null;return [{n:['會勘彙整'],x:[],make:()=>pbFile(S,X.length<radio.st.length?`勾選的 ${ISS.count(X)}`:'',k,al,o.nt)}]}
  if(X.length===1||o.one==='0')return X.map(x=>({n:[N.get(x.id)],x:[x.id],make:()=>stFile(x,k,P(x))}));
  const V=LST.split(X,outMB(o)),T=LST.title(X);return V.map((L,i)=>({n:L.map(x=>N.get(x.id)),x:L.map(x=>x.id),async make(){const R=L.map(x=>{const ph=P(x),r=stUI[x.kind].report(RX.slim(x),svProjOf(x));return {x,blocks:r.blocks(ph),figs:r.figs,n:ph.length,ph}}),rep=new Set(L.map(x=>stUI[x.kind].rep)),t=`${T}${rep.size===1?[...rep][0]:'報告'}`,no=V.length>1?`第${i+1}冊共${V.length}冊`:'';
      const J=LST.join(R,`${t}\n${L.length} 處${no?`（${no}）`:''}`,k==='pdf');return {name:`${t}_${L.length}處_${today()}${no?'_'+no:''}.${k}`,...await (k==='pdf'?repPDF:repDocx)(t,J.blocks,J.figs,R.flatMap(r=>r.ph),`${t}　${today()}`)}}}))}
async function outRun(X,o){if(noPDF(o.f))return;const J=outJobs(X,o),mail=o.go==='mail'&&J.length>1&&outCan(),bad=[],by=j=>j.reduce((s,q)=>s+q.n.length,0);let i=0,done=0,no=0,lost=0,big=0,px=1e9,hold=null,stop=false;wake(true);
  try{while((i<J.length||hold)&&!stop){const L=[],used=new Set();let sum=0;
      while(hold||i<J.length){let r=hold;hold=null;
        if(!r){const j=J[i++];busy(true,J.length>1?`正在產生第 ${i} 個，共 ${J.length} 個…`:'正在產生報告…',1);try{r={...await j.make(),j}}catch(err){if(err&&err.stop)throw err;bad.push(...j.n);continue}lost+=r.bad;big=Math.max(big,r.blob.size);px=Math.min(px,r.px)}
        if(!(mail?LST.room:ALB.fit)(L.length,sum,r.blob.size)){hold=r;break}sum+=r.blob.size;L.push([ALB.name(r.name,used),r.blob,r.j,r.px])}
      busy(false);if(!L.length)break;const S=L.map(q=>q[2]);if(await (mail?outMail(L,++no,sum,by([...(hold?[hold.j]:[]),...J.slice(i)])):saveFiles(L,J.length>L.length?`第 ${done+1}${L.length>1?`～${done+L.length}`:''} 個，共 ${J.length} 個`:''))){done+=L.length;outDone(S.flatMap(j=>j.x),mail)}else stop=true}
    const left=stop?J.length-done:0,msg=[mail?done&&(left?`已經交出 ${no-1} 封。剩下的還勾著，再按「匯出報告」就接著寄`:`全部交出去了，共 ${no} 封`):done&&(left?`已匯出 ${done} 個，另外 ${left} 個沒有匯出`:done>1?`已匯出 ${done} 個檔案`:''),done&&!mail&&FIT.say(big,px,done>1),lost&&`${lost} 張照片讀不到，報告裡已註明`,bad.length&&`沒有做出來的：${bad.slice(0,6).join('、')}${bad.length>6?`等 ${bad.length} 處`:''}，請再試一次`].filter(Boolean).join('。');if(msg)toast(msg)}
  catch(err){toast(err&&err.stop?(done?`已取消，前面 ${done} 個已經匯出`:'已取消，沒有匯出任何檔案'):'匯出失敗：'+(err&&err.message||err))}
  finally{busy(false);wakeView();if(done&&view.name==='out')soRender()}}
/* 記下這幾臺交出去過。寄信時順便把勾拿掉，剩下勾著的就是還沒寄的 */
function outDone(ids,off){settings.out=LST.mark(settings,ids,rNow(),radio.st.map(x=>x.id));saveSettings();if(off&&view.oi)for(const id of ids)view.oi.delete(id)}
RX.sent=ids=>outDone(ids);
/* 一封信。網頁不能自己寄，收件人和主旨也帶不過去（多帶文字，iPhone 會把檔案丟掉），所以主旨另外給一顆按鈕複製。rest＝後面還有幾處。
 * 分享視窗關掉、點到旁邊都再問一次，按「先停在這裡」才停（回傳 false） */
async function outMail(L,no,sum,rest){const N=L.flatMap(q=>q[2].n),z=FIT.note(sum,Math.min(...L.map(q=>q[3]))),MB=n=>Math.max(.1,n/1e6).toFixed(1),sub=L[0][0].replace(/\.\w+$/,'').replace(/_/g,' ')+(L.length>1?` 等 ${L.length} 份`:'');let cp=false;
  for(;;){const r=await choose(`第 ${no} 封做好了${rest?`，後面還有 ${rest} 處`:'，這是最後一封'}`,`${N.slice(0,6).join('、')}${N.length>6?` 等 ${N.length} 處`:''}\n附件 ${MB(sum)} MB，寄出去大約 ${MB(FIT.mail(sum))} MB。${z&&z+'。'}${cp?'\n✓ 主旨複製好了，寫信時按住「主旨」那一格再選「貼上」。':no===1?'\n按下面的按鈕，再選「郵件」。'+(rest?'寄出後會回到這裡，接著做下一封。':''):''}`,[['1','📧 寄這一封','primary'],['2','📋 複製主旨',''],['0','先停在這裡','ghost']],{no:''});
    if(r==='0')return false;if(r==='2')cp=await copyText(sub);else if(r&&await outShare(L))return true}}
/* 打開分享視窗。關掉了、瀏覽器說要再點一次，都回傳 false */
async function outShare(L){try{await navigator.share({files:L.map(([n,b])=>new File([b],n,{type:b.type}))});return true}
  catch(e){if(e&&/^(Abort|NotAllowed)Error$/.test(e.name))return false;throw e&&e.name==='InvalidStateError'?new Error('上一次的分享視窗沒有正常關閉，請把 App 完全關掉再打開'):e}}
/* 一次存好幾個檔案。不能分享檔案的瀏覽器改成一個 ZIP。回傳 true＝存了 */
async function saveFiles(L,note){if(L.length===1)return saveFile(...L[0]);
  if(!outCan()){const Z=[];for(const [n,b] of L)Z.push(zipItem(n,new Uint8Array(await b.arrayBuffer())));return saveFile(`無線電報告_${L.length}個_${today()}.zip`,makeZip(Z))}
  /* 做了好一陣子，瀏覽器不認剛才那一下，一定要再點一次才能打開分享視窗；關掉視窗還可以再按 */
  for(;;){if(await choose(`${L.length} 個檔案做好了`,`${note?note+'。':''}按下面的按鈕，再選「儲存到檔案」或要傳給誰。`,[['1','儲存或分享','primary']])==null)return false;
    if(await outShare(L))return true}}
Object.assign(ACT,{
  odGo(){go('ord',homeKind())},odPick(b){view.od=b.dataset.id;odDraw();kDock(odDock())},odTop(){if(odTo(0))PG.ord.nud.end()},odEnd(){if(odTo(1e9))PG.ord.nud.end()},
  outGo(){go('out')},outPick(b){const id=b.dataset.id;if(!view.oi.delete(id))view.oi.add(id);outMark()},outAll(){for(const g of outGroups())for(const x of g.X)view.oi.add(x.id);outMark()},outNone(){view.oi.clear();outMark()},
  outNew(){const T=LST.sent(settings);view.oi=new Set(outGroups().flatMap(g=>g.X).filter(x=>!T[x.id]).map(x=>x.id));outMark()},
  /* 這一組已經全選了就變成全部取消 */
  outGrp(b){const X=outGroups()[+b.dataset.i].X,all=X.every(x=>view.oi.has(x.id));for(const x of X)if(all)view.oi.delete(x.id);else view.oi.add(x.id);outMark()},
  /* 全部都勾了就是完整備份：連設定一起存，也不用再提醒要備份 */
  outBak(){const X=outX();if(X.length)return X.length===radio.st.length&&!radio.unk.size?backup(projects,'all'):backup(X.map(svProjOf).filter(Boolean),'some',X)},
  async outRep(){const X=outX(),o=X.length&&await outAsk(X);if(o)await outRun(X,o)}});
FLD.push((e,t)=>{const k=t.dataset.ls;if(!k)return false;if(e.type!=='change')return true;
  if(k==='sort'){const q=homeKind();lsSet(q,t.value);if(t.value==='own')go('ord',q);else soRender()}
  else if(k==='at'){if(odTo(+t.value))PG.ord.nud.end()}
  else if(k==='kind'){view.ok=t.value;render();scrollTo(0,0)}
  return true});
