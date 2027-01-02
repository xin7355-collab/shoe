/* 會勘簡報：會勘彙整做成一頁一頁的投影片，匯出 PowerPoint，也可以在 App 裡全螢幕播放。
 * 由 tools/build-radio.js 接進無線電大師，要接在會勘彙整後面 */
/*@@PURE-START*/
/* ================= 會勘簡報（純邏輯） =================
 * 分兩步：deck 決定有哪幾頁、每一頁放什麼；lay 把一頁排成一塊一塊（文字、表格、照片在哪裡、字多大）。
 * PowerPoint（parts）和 App 裡的播放（svg）都照 lay 的結果畫，兩邊才會長得一樣。
 * 表格、數字、講稿都從彙整報告拿（ISS.report、ISS.talk），不另外算；核定頻率、座標、地址、會勘人員跟報告一樣不放 */
const SHOW=(()=>{
  /* 一頁 1280×720 格：1 格＝9525 EMU＝0.75 pt，剛好是 PowerPoint 16:9 的大小。標題在 TOP 上面，內容放到 BOT 為止 */
  const W=1280,H=720,M=56,TOP=142,BOT=650,CW=W-M*2,ROOM=BOT-TOP;
  /* 顏色：[PowerPoint 佈景主題的哪一個, 色碼]。檔案裡只寫代號，使用者在 PowerPoint 換佈景主題，整份會一起變 */
  const INK={ink:['tx1','12262E'],bg:['bg1','FFFFFF'],teal:['tx2','0F3D4C'],tint:['bg2','E9F1F3'],mid:['accent1','17647A'],red:['accent2','C2341A'],hot:['accent3','FF5A3C'],dim:['accent4','4F6A74'],line:['accent5','C5D5DA'],pale:['accent6','BFD6DC']};
  const uniq=L=>[...new Set(L)];

  /* ---------- 字放不放得下 ----------
   * 簡報在別的電腦上打開，不能等到畫出來才知道有沒有超出去，所以先估：中文和全形 1 個字寬，英文數字照 Arial 抓寬一點 */
  const EM=new Map(),em=c=>{let v=EM.get(c);/* 幾十處的表格要量幾十萬個字，量過的記著 */if(!v)EM.set(c,v=c.codePointAt(0)>0x2e7f||/[\u2014\u2018-\u201d\u2026\u2460-\u24ff\u25a0-\u27bf]/.test(c)?1:/[\siljtfrI.,:;'"|!()[\]/\\-]/.test(c)?.36:/[A-Z&@%mw½¼¾Ωω+=~<>]/.test(c)?.78:.58);return v},wd=s=>{let a=0;for(const c of s)a+=em(c);return a};
  /* 「3 處」「12 件」這種的，數字和單位不可以拆到兩行：中間換成不會斷開的空格 */
  const nb=s=>String(s).replace(/(\d) (?=[處件種張臺項個元頁公m])/g,'$1\u00a0');
  const END=/^[，。、；：！？）」』】》〉…～!?,.;:)\]]/,OPEN=/[（「『【《〈([]$/;
  /* 斷行：英文數字不拆開、標點不放行首、左括號不放行尾，跟 PowerPoint、瀏覽器差不多。只抓 97% 寬，寧可多估一行。
   * 全部接起來剛好是原本的字（換行留在那一行的最後）：表格太長要拆成兩頁時，才不會少字 */
  function wrap(s,z,w){const max=w*.97/z,o=[];nb(s).split('\n').forEach((p,i,A)=>{const nl=i<A.length-1?'\n':'';if(wd(p)<=max)return o.push(p+nl);let L=[],n=0;const add=t=>{L.push(t);n+=wd(t)};
      for(const t of (p.match(/(?:[A-Za-z0-9_.%+°½¼¾/-]|\u00a0[\s\S]?)+|[\s\S]/gu)||[]).flatMap(t=>wd(t)>max?[...t]:[t])){
        if(L.length&&n+wd(t)>max){const b=[];while(L.length>1&&(END.test(b[0]??t)||OPEN.test(L[L.length-1])))b.unshift(L.pop());/* 帶下去會超出的就不帶 */if(wd(b.join(''))+wd(t)>max)L.push(...b.splice(0));o.push(L.join(''));L=[];n=0;b.forEach(add)}add(t)}
      o.push(L.join('')+nl)});return o}
  /* 最多 n 行，放不下的寫「…」：全文在附錄、Word 報告裡都有 */
  function cut(s,z,w,n){const L=wrap(s,z,w);if(L.length<=n)return String(s);const t=[...L.slice(0,n).join('').trimEnd()];while(t.length&&wrap(t.join('')+'…',z,w).length>n)t.pop();return t.join('').replace(/[，、；：\s]+$/,'')+'…'}
  /* 名稱太多就寫前面幾個，後面寫「等幾處」 */
  function names(L,z,w,n){const all=L.join('、');if(wrap(all,z,w).length<=n)return all;for(let k=L.length-1;k;k--){const s=`${L.slice(0,k).join('、')}等 ${L.length} 處`;if(wrap(s,z,w).length<=n)return s}return cut(`${L[0]}等 ${L.length} 處`,z,w,n)}
  const LH=1.36,PX=12,PY=8,wide=p=>{const a=p.map(v=>Math.round(CW*v/100));a[a.length-1]+=CW-a.reduce((x,y)=>x+y,0);return a};
  /* 表格分頁：一列放不下就換頁，表頭每一頁都有；比一整頁還高的，從中間接著寫到下一頁，一個字都不可以少。回傳 [{R 每一列, h 每一列多高（第一個是表頭）, z 字高}…] */
  const ruler=(b,z)=>{const w=wide(b.w),cell=(s,i)=>wrap(s,z,w[i]-PX*2);return {z,lh:Math.round(z*LH),hd:b.head?Math.max(...b.head.map((s,i)=>cell(s,i).length)):0,/* 第一欄太窄（項次）就只寫一個字 */go:cell('（續）',0).length<2?'（續）':'續',C:b.rows.map(r=>r.map(cell))}};
  function split({z,lh,hd,go,C:all},room){const tall=n=>n*lh+PY*2,hh=hd?tall(hd):0,O=[];let y=0;const next=()=>{O.push({z,R:[],h:hh?[hh]:[]});y=hh};next();
    for(const C of all){const n=Math.max(...C.map(c=>c.length));for(let a=0;a<n;){const k=Math.floor((room-y-PY*2)/lh),p=O[O.length-1];
        /* 整列搬到下一頁放得下、或這一頁只剩兩行，就換頁 */if(n-a>k&&p.R.length&&(k<3||hh+tall(n-a)<=room)){next();continue}
        const e=Math.min(n,a+Math.max(1,k));p.R.push(C.map((c,i)=>a&&!i&&c.length<=a?go:c.slice(a,e).join('').replace(/\n$/,'')));p.h.push(tall(e-a));y+=tall(e-a);a=e}}
    return O}
  /* 先用最小的字（20＝15 pt，坐後面也看得到）看要幾頁，再用同樣頁數放得下最大的字。分頁時每一頁差不多高，最後一頁才不會只剩一列 */
  function pages(b,room){const rows=Q=>Q.reduce((a,p)=>a+p.R.length,0);let M=ruler(b,20),P=split(M,room);
    for(const z of [26,24,22])if(b.rows.length*(z*LH+PY*2)<=room*P.length){const m=ruler(b,z),Q=split(m,room);if(Q.length<=P.length&&rows(Q)<=rows(P)){M=m;P=Q;break}}
    if(P.length>1)for(let r=room-20;r>room*.4;r-=20){const Q=split(M,r);if(Q.length>P.length||rows(Q)>rows(P))break;P=Q}return P}

  /* ---------- 有哪幾頁 ---------- */
  const LAST=[['問題彙整','每一種問題的地點和作法'],['需要上級協助的事項'],['改善追蹤'],['已解決的問題'],['各地點問題明細','各地點問題明細'],['安裝位置與作法統計','安裝位置與作法','tour'],['備註統計','備註統計'],['各地點備註','各地點備註','memo']],/* 投影片比 Word 寬，欄寬另外配：地點多的給寬一點，不然一種問題就佔一頁 */WD={問題彙整:[7,22,7,41,23],需要上級協助的事項:[7,14,22,39,18],改善追蹤:[7,22,26,13,23,9]};
  /* 報告照章節分開 */
  function chapters(B){const m=new Map();let L=null;for(const b of B)if(b.t==='h'&&!b.lv)m.set(b.s.replace(/^[^、]*、/,''),L=[]);else if(L)L.push(b);return m}
  /* 一種問題的照片照什麼順序放：急的地點在前，每個地點先放一張，再輪流放第二張。no＝哪個問題用到幾號照片（ISS.album） */
  function turns(L,no){const m=new Map(),o=[];for(const q of L.slice().sort((a,b)=>(b.lv==='hi')-(a.lv==='hi')))m.set(q.at,uniq([...(m.get(q.at)||[]),...(no.get(q.sid+':'+q.id)||[])]));
    for(let i=0;[...m.values()].some(a=>a.length>i);i++)for(const [at,a] of m)if(a[i]!=null&&!o.some(p=>p.n===a[i]))o.push({n:a[i],at});return o}
  /* S＝ISS.sum 的結果。o＝{date 今天, scope 只有哪些, album 照片（沒有就不放）, nt 備註放哪些, ap 要不要附錄, brief 講稿只講重點}。
   * 一頁＝{k 哪一種, t 標題, n 講稿, …}：講完「報告完畢」，後面才是附錄，長官問細節再翻。附錄有全部的字，前面放不下的寫「…」 */
  function deck(S,o={}){const A=o.album||{L:[],no:new Map()},by=new Map(A.L.map(p=>[p.n,p])),used=new Set(),D=[],tk=ISS.talk(S,o),R=chapters(ISS.report(S,o)),PL=ISS.plan(S,o.date),Q=ISS.asks(S),rest=o.ap?'附錄':'報告裡';
    const told=new Set(),say=(k,g)=>tk.filter(p=>p.k===k&&(g==null||p.g===g)).map(p=>{told.add(p);return {b:p.b,s:p.s}}),add=(k,t,q={})=>D.push({k,t,n:[],...q});
    const room=note=>ROOM-(note?56:0),grid=(b,t,{n=[],note=''}={})=>pages(b,room(note)).forEach((p,i,P)=>add('tbl',t+(P.length>1?`（${i+1}／${P.length}）`:''),{...p,w:wide(b.w),al:b.al,head:b.head,note,n:i?[]:n}));
    /* 報告的一章：表格、下面的說明。有分小標題（每一種設備）的，小標題是 sub */
    const tabs=ch=>{const L=R.get(ch)||[],note=L.filter(b=>b.t==='p').map(b=>b.s).join('');let sub='';return L.flatMap(b=>{if(b.t==='h')sub=b.s;return b.t==='table'?[{b:{...b,w:WD[ch]||b.w,rows:ch==='改善追蹤'?b.rows.map(r=>r.map(s=>s.replace('\n（逾期）','（逾期）'))):b.rows},sub,note}]:[]})};
    /* 一章 → 幾頁表格，講稿放在第一頁 */
    const put=(ch,t=ch,n=[])=>tabs(ch).forEach(({b,sub,note},i)=>grid(b,sub?t.replace('：',`：${sub.replace(/（.*$/,'')}的`):t,{n:i?[]:n,note:sub?`${sub}。${note}`:note}));
    const C=ISS.count(S.X),when=ISS.when(S),U=STAT.units(S),all=S.X.length,done=S.done.length,bad=new Set(S.open.map(q=>q.sid)).size,hi=S.groups.filter(g=>g.hi).length,ok=ISS.many(S.ok);
    /* 封面、總表這幾頁彙整的講稿沒有講到，補一句帶過去，站在臺上才知道要說什麼 */const go=s=>[{b:'',s}];
    add('cover','無線電會勘彙整報告',{n:go('以下報告這次無線電會勘的結果。'),L:[o.scope||(U.length>3?`${U.length} 個單位`:U.map(u=>u.label).join('、')),C+(when?`　會勘日期 ${when}`:''),ISS.roc(o.date)].filter(Boolean)});
    add('sum','會勘結果',{lead:R.get('摘要')[0].s,G:S.groups.map(g=>({t:g.t,n:g.n,hi:!!g.hi})).sort((a,b)=>b.n-a.n),C:[[done<all?`${done}／${all}`:String(all),done<all?'處已會勘':'處都會勘了'],[String(bad),'處有問題'],[String(S.n),'件待處理'],
      PL&&PL.late.length?[String(PL.late.length),'件逾期','red']:hi?[String(hi),'種要優先處理','red']:ok?[String(ok),'件已解決']:null].filter(Boolean),n:say('top')});
    if(U.length>1)put('各單位統計',undefined,go('這一頁是各單位的數量。'));
    if(S.groups.length>1){const w=[7,36,9,48];grid({head:['項次','問題','處數','地點'],w,al:'clcl',rows:S.groups.map((g,i)=>[String(i+1),g.t+(g.hi?g.hi===g.n?'（急）':`（${g.hi} 處急）`:''),String(g.n),names(uniq(g.L.map(q=>q.at)),26,wide(w)[3]-PX*2,2)])},`${S.groups.length} 種問題`,{n:go(`問題一共有 ${S.groups.length} 種，接下來一種一種說明。`)})}
    S.groups.forEach((g,i)=>{const at=uniq(g.L.map(q=>q.at)),J=ISS.jobs(g.L,o.date),tip=ISS.tips(g.L).join(''),some=L=>L.length>2?`${L.length} 處`:L.join('、'),P=turns(g.L,A.no),pic=P.slice(0,4).map(p=>({id:by.get(p.n).id,cap:`照片 ${p.n}　${p.at}`}));
      const sc=ISS.scenes(g.L.map(q=>ISS.hush(q,o.nt))).filter(q=>q[0]).map(([s,L])=>{const a=uniq(L.map(q=>q.at));return {s:a.length===at.length?s:`${s}（${some(a)}）`,c:a.length}});
      /* 大家都一樣就一個；不一樣的寫各有幾處，加起來要等於總數。一個一個分開回傳：日期一行一個才看得清楚 */
      const each=(f,no,v=t=>t,by=(a,b)=>b[1]-a[1])=>{const m=new Map();for(const j of J)m.set(j[f],(m.get(j[f])||0)+1);const L=[...m].sort((a,b)=>!a[0]-!b[0]||by(a,b));return L.map(([t,c])=>({s:(t?v(t):no)+(L.length>1?` ${c} 處`:''),c}))},doing=J.filter(j=>j.st==='do').length;
      for(const p of P.slice(0,4))used.add(p.n);
      add('prob',g.t,{i:i+1,c:g.n,hi:g.hi,pic,more:P.length-pic.length,rest,tip,n:say('g',g.key),F:[['地點',at,1],['現況',sc],['線材',g.new?ISS.wires(S.open).map(e=>({s:ISS.wireText(e)})):[]],
        ['作法',g.do.map(w=>({s:(w.L.length?some(w.L)+'：':'')+(w.s||'還沒決定'),c:w.L.length}))],['協助',Q.filter(a=>a.g===g).map(a=>({s:a.n+(a.c<g.n?`（${a.c} 處）`:'')+(a.k==='fund'?`，${a.no===a.c?'金額還沒估':`概估 ${ISS.fund(a)}`}`:'')}))],
        ['負責',PL?[{s:each('who','還沒決定').map(q=>q.s).join('、')}]:[]],['預計',PL?each('due','還沒決定',d=>`${ISS.roc(d)}完成${ISS.late({due:d},o.date)?'（逾期）':''}`,(a,b)=>a[0]<b[0]?-1:1):[]],['進度',doing?[{s:`處理中 ${doing} 處`}]:[]]].filter(f=>f[1].length)})});
    put('機櫃層板統計',undefined,say('shelf'));
    /* 這三章在開會的時候要講：一頁放得下就整張放；放不下先放整理過的（f），一件一件的放附錄，才不會五、六頁都在唸表格 */
    const long=new Set(),brief=(ch,n,f)=>{const [c]=tabs(ch);if(!c)return;if(pages(c.b,room(c.note)).length<2)return put(ch,undefined,n);long.add(ch);grid(f(),ch,{n,note:`一件一件的寫在${rest}。${c.note}`})},group=(L,f)=>{const m=new Map();for(const q of L)m.set(f(q),[...(m.get(f(q))||[]),q]);return [...m]},
      total=(L,f)=>L.reduce((a,q)=>a+f(q),0);
    brief('需要上級協助的事項',say('ask'),()=>({head:['協助事項','件數','問題','概估金額'],w:[18,10,52,20],al:'lcll',rows:group(Q,a=>a.n).map(([n,L])=>[n,`${total(L,a=>a.c)} 件`,L.map(a=>`${a.g.t}（${a.c} 處）`).join('、'),L[0].k==='fund'?ISS.fund({c:total(L,a=>a.c),no:total(L,a=>a.no),cost:total(L,a=>a.cost)}):'—'])}));
    if(PL){const days=J=>{const m=new Map();for(const j of J)m.set(j.due,(m.get(j.due)||0)+1);return [...m].sort((a,b)=>!a[0]-!b[0]||(a[0]<b[0]?-1:1)).map(([d,k])=>`${d?ISS.roc(d):'還沒決定'} ${k} 件`).join('、')},row=(t,J)=>[t,`${J.length} 件`,days(J),(k=>k?`${k} 件`:'—')(J.filter(j=>j.late).length)],L=[...PL.who.map(q=>row(q.w,q.L)),...(PL.none.length?[row('待確認',PL.none)]:[])];
      brief('改善追蹤',say('plan'),()=>({head:['負責','件數','預計完成','逾期'],w:[22,12,52,14],al:'lclc',rows:[...L,...(L.length>1?[['合計',`${PL.J.length} 件`,'',PL.late.length?`${PL.late.length} 件`:'—']]:[])]}))}
    brief('已解決的問題',say('ok'),()=>{const w=[40,12,48];return {head:['問題','處數','地點'],w,al:'lcl',rows:group(S.ok,q=>q.t).map(([t,L])=>{const at=uniq(L.map(q=>q.at));return [t,String(at.length),names(at,26,wide(w)[2]-PX*2,2)]})}});
    if(S.todo.length){const N=S.todo.map(x=>S.nm.get(x.id)),k=Math.ceil(N.length/3);grid({w:[33,33,34],al:'lll',rows:Array.from({length:k},(_,i)=>[0,1,2].map(j=>N[i+j*k]||''))},`還沒會勘的地點（${N.length} 處）`,{n:say('todo')})}
    add('end','報告完畢',{L:['敬請指導'],n:go('以上報告完畢，敬請指導。')});
    if(o.ap){for(const [ch,t,k] of LAST)if(t||long.has(ch))put(ch,`附錄：${t||ch}`,/* 沒有表格就沒有那一頁，講稿要留給最後一頁 */k&&tabs(ch).length?say(k):[]);
      const L=A.L.filter(p=>!used.has(p.n)),N=Math.ceil(L.length/6);for(let i=0;i<N;i++)add('pics',`附錄：現場照片${N>1?`（${i+1}／${N}）`:''}`,{pic:L.slice(i*6,i*6+6).map(p=>({id:p.id,cap:p.cap}))})}
    /* 沒有地方放的講稿接在最後一頁，不可以不見 */D[D.length-1].n.push(...tk.filter(p=>!told.has(p)).map(({b,s})=>({b,s})));
    return D}
  /* 這份簡報用到哪些照片（同一張只列一次） */
  const shots=D=>uniq(D.flatMap(s=>(s.pic||[]).map(p=>p.id))).map(id=>({id}));

  /* ---------- 一頁怎麼排 ----------
   * 一塊＝{t 種類, x, y, w, h, …}：txt 文字（P 一段一段，字串或 {s,b 粗體,c 顏色,z 字高}；z 字高、lh 行高、al 左中右、va 上中下、f 底色、r 圓角、ph 標題這類的固定欄位）、
   * box 色塊、tbl 表格（h 每一列多高）、pic 照片 */
  const txt=(x,y,w,h,P,o)=>({t:'txt',x,y,w,h,P:[P].flat(),lh:Math.round(o.z*LH),...o}),PILL=99;
  /* 標題：一行放不下就縮小，再不行才分兩行。位置固定，一頁一頁翻的時候才不會跳 */
  const title=(s,x=M,w=CW)=>{const z=[46,40,35].find(z=>wrap(s,z,w).length<2)||30;return txt(x,36,w,84,cut(s,z,w,2),{z,lh:Math.round(z*1.25),b:1,c:'teal',va:'ctr',ph:'title'})};
  /* 照片一排一排放，同一排一樣高，整張都看得到、不裁切。每一種換排的方法都試，選照片最大的。說明放在照片下面，一行 */
  function grid(P,dim,x,y,w,h){const G=20,CAP=30,N=P.length,A=P.map(p=>{const d=dim(p.id);return d&&d.w>0&&d.h>0?Math.min(4,Math.max(.25,d.w/d.h)):4/3}),sum=r=>r.reduce((a,i)=>a+A[i],0);let best=null;
    for(let m=0;m<1<<Math.max(0,N-1);m++){const R=[];for(let i=0;i<N;i++)if(!i||m>>(i-1)&1)R.push([i]);else R[R.length-1].push(i);const T=R.map(r=>(w-G*(r.length-1))/sum(r)),f=Math.min(1,(h-CAP*R.length-G*(R.length-1))/T.reduce((a,b)=>a+b,0)),area=R.reduce((a,r,i)=>a+(T[i]*f)**2*sum(r),0);if(f>0&&(!best||area>best.area))best={area,R,T:T.map(t=>t*f)}}
    let yy=y;return N?best.R.flatMap((r,k)=>{const t=best.T[k],left=w-t*sum(r)-G*(r.length-1),/* 直的照片比說明窄：旁邊有空位就讓說明寬一點 */more=r.map(i=>Math.max(0,wd(P[i].cap)*16/.97+4-t*A[i])),all=more.reduce((a,b)=>a+b,0),f=all>left?left/all:1;let xx=x+(left-all*f)/2;
        const o=r.flatMap((i,j)=>{const pw=t*A[i],cw=pw+more[j]*f,q=[{t:'pic',x:xx+(cw-pw)/2,y:yy,w:pw,h:t,id:P[i].id,alt:P[i].cap},txt(xx,yy+t+5,cw,22,cut(P[i].cap,16,cw,1),{z:16,c:'dim',al:'ctr'})];xx+=cw+G;return q});yy+=t+CAP+G;return o}):[]}
  /* 一種問題的那一頁，左邊的字由大到小試，第一種放得下的就用：[字高, 地點最多幾行, 現況和作法最多各幾種, 每一種最多幾行]。最後一種一定放得下（selftest 會查） */
  const FITS=[[30,3,4,9],[28,3,4,9],[26,3,4,9],[24,3,4,9],[22,3,4,6],[21,3,3,4],[20,2,2,3],[20,2,1,2],[20,1,1,1]],LAB=84;
  function facts(s,w,room=ROOM){let o;for(const [z,ln,kd,it] of FITS.slice(s.pic.length?2:0)){const lh=Math.round(z*LH),tw=w-LAB,R=s.F.map(([l,L,at])=>[{s:l,b:1,c:'mid'},at?names(L,z,tw,ln):(k=>[...L.slice(0,k).map(q=>cut(q.s,z,tw,it)),...(L.length>k?[`其他${L[0].c?` ${L.slice(k).reduce((a,q)=>a+q.c,0)} 處`:` ${L.length-k} 種`}寫在${s.rest}`]:[])].join('\n'))(/* 只多一種就直接寫出來，一樣是一行 */L.length>kd+1?kd:L.length)]),
        h=R.map(r=>wrap(r[1],z,tw).length*lh+12);o={t:'tbl',x:M,y:TOP,w:[LAB,tw],R,h,z,lh,al:'ll',plain:1,px:0,py:6};if(h.reduce((a,b)=>a+b,0)<=room)break}return o}
  const KIND={
    cover:s=>[txt(M+24,150,CW-48,170,s.t,{z:66,lh:84,b:1,c:'bg',va:'b',ph:'ctrTitle'}),txt(M+24,346,CW-48,150,s.L.map(t=>cut(t,28,CW-48,s.L.length>2?1:2)),{z:28,lh:44,c:'pale',ph:'subTitle'})],
    sum(s){const lz=[24,22,20].find(z=>wrap(s.lead,z,CW).length*z*LH<=104)||18,n=s.C.length,g=24,w=(CW-g*(n-1))/n,top=Math.max(1,...s.G.map(q=>q.n)),L=s.G.slice(0,6),bx=M+450,bw=CW-450-90;
      return [title(s.t),txt(M,TOP,CW,104,cut(s.lead,lz,CW,4),{z:lz}),...s.C.map(([v,l,c],i)=>txt(M+i*(w+g),256,w,130,[{s:v,z:[58,48,40].find(z=>wd(v)*z<=w-24)||32,b:1,c:c||'teal'},{s:l,z:22,c:'dim'}],{z:22,f:'tint',r:14,al:'ctr',va:'ctr'})),
        ...(L.length?[txt(M,402,CW,34,(s.G.length>6?`${s.G.length} 種問題，最多的 6 種`:`${L.length} 種問題`)+(L.some(q=>q.hi)?'（紅色的有急件）':''),{z:22,b:1,c:'teal'}),...L.flatMap((q,i)=>{const y=440+i*35,l=Math.max(6,q.n/top*bw);return [txt(M,y,436,30,cut(q.t,21,436,1),{z:21,c:q.hi?'red':'ink',va:'ctr'}),{t:'box',x:bx,y:y+5,w:l,h:20,f:q.hi?'red':'mid',r:4},txt(bx+l+10,y,80,30,`${q.n} 處`,{z:20,b:1,va:'ctr'})]})]:[])]},
    tbl:s=>[title(s.t),{t:'tbl',x:M,y:TOP,w:s.w,R:s.head?[s.head.map(t=>({s:t,b:1,c:'bg'})),...s.R.map(r=>r.map(t=>/（逾期）/.test(t)?{s:t,b:1,c:'red'}:r[0]==='合計'?{s:t,b:1}:t))]:s.R,h:s.h,z:s.z,lh:Math.round(s.z*LH),al:s.al,head:!!s.head,px:PX,py:PY},...(s.note?[txt(M,BOT-46,CW,46,cut(s.note,16,CW,2),{z:16,c:'dim',va:'b'})]:[])],
    prob(s,dim){const P=[[`${s.c} 處`,'mid'],...(s.hi?[[s.hi===s.c?'急':`${s.hi} 處急`,'red']]:[])].reverse();let x=W-M;const B=P.map(([t,f])=>{const w=Math.round(wd(t)*22+36);x-=w+10;return txt(x+10,56,w,44,t,{z:22,b:1,c:'bg',f,r:PILL,al:'ctr',va:'ctr'})});
      const fw=s.pic.length?590:CW,tl=s.tip?wrap(s.tip,16,fw).length*22:0;
      return [txt(M,50,56,56,String(s.i),{z:s.i>99?20:26,b:1,c:'bg',f:'teal',r:PILL,al:'ctr',va:'ctr'}),title(s.t,M+74,x-M-74-10),...B,facts(s,fw,ROOM-(tl&&tl+10)),...(tl?[txt(M,BOT-tl,fw,tl,s.tip,{z:16,c:'dim',va:'b'})]:[]),...grid(s.pic,dim,M+630,TOP,CW-630,ROOM-(s.more?30:0)),...(s.more?[txt(M+630,BOT-24,CW-630,22,`共 ${s.pic.length+s.more} 張，其他的在${s.rest}`,{z:16,c:'dim',al:'ctr'})]:[])]},
    pics:(s,dim)=>[title(s.t),...grid(s.pic,dim,M,TOP,CW,ROOM)]};
  KIND.end=KIND.cover;
  const dark=s=>s.k==='cover'||s.k==='end';
  /* o＝{i 第幾頁（1 起算）, foot 頁尾, dim(照片 id)→{w,h}（還不知道就當 4:3）} */
  const lay=(s,{i=1,foot='',dim=()=>null}={})=>[...KIND[s.k](s,dim),...(dark(s)?[]:[...(foot?[txt(M,676,900,24,cut(foot,15,900,1),{z:15,c:'dim',va:'ctr',ph:'ftr'})]:[]),txt(W-M-120,676,120,24,String(i),{z:15,c:'dim',al:'r',va:'ctr',ph:'sldNum'})])];

  /* ---------- PowerPoint 檔 ----------
   * 元素的順序是規格定死的，放錯 PowerPoint 會說檔案損毀；骨架照 Office 自己存的樣子：一個母片、兩種版面（封面、內頁）、備忘稿母片，兩個母片各用自己的佈景主題檔。
   * 字型不寫死：佈景主題裡寫「繁體中文用微軟正黑體」，沒有這個字型的手機會用自己的 */
  const X=DOCX.X,{HD,OR,rels,types}=KIT.opc,E=v=>Math.round(v*9525),P2='http://schemas.openxmlformats.org/presentationml/2006/main',A2='http://schemas.openxmlformats.org/drawingml/2006/main',NS=`xmlns:a="${A2}" xmlns:r="${OR}" xmlns:p="${P2}"`,CT='application/vnd.openxmlformats-officedocument.presentationml.',MIME=CT+'presentation';
  const fill=c=>`<a:solidFill><a:schemeClr val="${INK[c][0]}"/></a:solidFill>`,at=(b,t='a')=>`<${t}:xfrm><a:off x="${E(b.x)}" y="${E(b.y)}"/><a:ext cx="${E(b.w)}" cy="${E(b.h)}"/></${t}:xfrm>`;
  /* 一段文字。行高寫死：每一臺電腦的字型不一樣，這樣排出來才會一樣高 */
  function para(q,o){const p=typeof q==='string'?{s:q}:q,z=p.z||o.z,rp=t=>`<a:${t} lang="zh-TW" altLang="en-US" sz="${Math.round(z*75)}" b="${p.b??o.b?1:0}"`,lh=p.z?p.z*1.3:o.lh;
    return nb(p.s).split('\n').map(s=>`<a:p><a:pPr algn="${o.al||'l'}"><a:lnSpc><a:spcPts val="${Math.round(lh*75)}"/></a:lnSpc></a:pPr>${!s?'':o.ph==='sldNum'?`<a:fld id="{C1FF6DA9-008F-4B48-92A6-B652298478BF}" type="slidenum">${rp('rPr')}>${fill(o.c)}</a:rPr><a:t>${X(s)}</a:t></a:fld>`:`<a:r>${rp('rPr')}>${fill(p.c||o.c||'ink')}</a:rPr><a:t>${X(s)}</a:t></a:r>`}${s?'':rp('endParaRPr')+'/>'}</a:p>`).join('')}
  const PH={title:'type="title"',ctrTitle:'type="ctrTitle"',subTitle:'type="subTitle" idx="1"',ftr:'type="ftr" sz="quarter" idx="11"',sldNum:'type="sldNum" sz="quarter" idx="12"',body:'type="body" idx="1"'},NM={title:'標題',ctrTitle:'標題',subTitle:'副標題',ftr:'頁尾',sldNum:'頁碼'};
  const geom=b=>`<a:prstGeom prst="${b.r?'roundRect':'rect'}"><a:avLst>${b.r?`<a:gd name="adj" fmla="val ${Math.round(Math.min(.5,b.r/Math.min(b.w,b.h))*1e5)}"/>`:''}</a:avLst></a:prstGeom>${b.f?fill(b.f):'<a:noFill/>'}`;
  const sp=(id,nm,pr,nv,geo,body)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nm} ${id}"/>${pr}<p:nvPr>${nv}</p:nvPr></p:nvSpPr><p:spPr>${geo}</p:spPr>${body}</p:sp>`,LOCK='<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>';
  const body=b=>`<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="${b.va||'t'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${b.P.map(q=>para(q,b)).join('')}</p:txBody>`;
  /* 表格：只有表頭有底色、每一列下面一條線；plain＝沒有框線的（一種問題那一頁的左邊） */
  function table(b,id){const /* 沒有框線的也要寫：不寫的話，有的軟體會自己畫黑框 */ln=(k,c)=>`<a:ln${k} w="${c?9525:0}">${c?fill(c):'<a:noFill/>'}</a:ln${k}>`,mar=`marL="${E(b.px)}" marR="${E(b.px)}" marT="${E(b.py)}" marB="${E(b.py)}"`;
    const cell=(q,i,hd)=>`<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(q,{z:b.z,lh:b.lh,al:{l:'l',c:'ctr',r:'r'}[b.al[i]]})}</a:txBody><a:tcPr ${mar} anchor="${b.plain?'t':'ctr'}">${ln('L')+ln('R')+ln('T')+ln('B',b.plain||hd?'':'line')}${hd?fill('teal'):'<a:noFill/>'}</a:tcPr></a:tc>`;
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="表格 ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${at({x:b.x,y:b.y,w:b.w.reduce((a,c)=>a+c,0),h:b.h.reduce((a,c)=>a+c,0)},'p')}<a:graphic><a:graphicData uri="${A2.replace('/main','/table')}"><a:tbl><a:tblPr${b.head?' firstRow="1"':''}/><a:tblGrid>${b.w.map(w=>`<a:gridCol w="${E(w)}"/>`).join('')}</a:tblGrid>${b.R.map((r,i)=>`<a:tr h="${E(b.h[i])}">${r.map((q,j)=>cell(q,j,b.head&&!i)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`}
  /* rid(照片 id)＝這一頁的圖片代號，沒有就是讀不到 */
  function shape(b,id,rid){if(b.t==='tbl')return table(b,id);if(b.t==='box')return sp(id,'色塊','<p:cNvSpPr/>','',at(b)+geom(b),'');
    if(b.t==='pic'){const r=rid(b.id);return r?`<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="照片 ${id}" descr="${X(b.alt)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${r}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${at(b)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`:shape(txt(b.x,b.y,b.w,b.h,'（這張照片讀不到）',{z:18,c:'dim',f:'tint',al:'ctr',va:'ctr'}),id)}
    return sp(id,NM[b.ph]||'文字',b.ph?LOCK:b.f?'<p:cNvSpPr/>':'<p:cNvSpPr txBox="1"/>',b.ph?`<p:ph ${PH[b.ph]}/>`:'',at(b)+geom(b),body(b))}
  const tree=(s,bg='',nm='')=>`<p:cSld${nm?` name="${nm}"`:''}>${bg?`<p:bg><p:bgPr>${fill(bg)}<a:effectLst/></p:bgPr></p:bg>`:''}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${s}</p:spTree></p:cSld>`,KEEP='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
  /* 封面、最後一頁下面的收音機刻度，紅色指針停在跟 App 標題列一樣的地方。畫在版面上，改封面的字時不會點到 */
  const DIAL={y:648,gap:16,x:Math.round(W*.618)};
  function dial(){const w=E(W),h=E(H-DIAL.y);let d='';for(let i=0;i*DIAL.gap<=W;i++){const x=E(i*DIAL.gap),u=E(i%5?50:30);d+=`<a:moveTo><a:pt x="${x}" y="${u}"/></a:moveTo><a:lnTo><a:pt x="${x}" y="${h}"/></a:lnTo>`}
    return sp(8,'刻度','<p:cNvSpPr/>','',`${at({x:0,y:DIAL.y,w:W,h:H-DIAL.y})}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${w}" h="${h}" fill="none">${d}</a:path></a:pathLst></a:custGeom><a:noFill/><a:ln w="19050">${fill('pale')}</a:ln>`,'')+shape({t:'box',x:DIAL.x,y:DIAL.y-16,w:5,h:H-DIAL.y+16,f:'hot'},9)}
  const clr=`bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" ${[1,2,3,4,5,6].map(n=>`accent${n}="accent${n}"`).join(' ')} hlink="hlink" folHlink="folHlink"`;
  /* 佈景主題：顏色、字型。填色、線條、效果各要三種，少了會打不開 */
  const theme=nm=>{const c=(k,v)=>`<a:${k}><a:srgbClr val="${v}"/></a:${k}>`,v=Object.fromEntries(Object.values(INK)),f=k=>`<a:${k}Font><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/><a:font script="Hant" typeface="微軟正黑體"/></a:${k}Font>`,s='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    return `${HD}<a:theme xmlns:a="${A2}" name="${nm}"><a:themeElements><a:clrScheme name="${nm}">${c('dk1',v.tx1)}${c('lt1',v.bg1)}${c('dk2',v.tx2)}${c('lt2',v.bg2)}${[1,2,3,4,5,6].map(n=>c('accent'+n,v['accent'+n])).join('')}${c('hlink',v.accent1)}${c('folHlink',v.accent4)}</a:clrScheme><a:fontScheme name="${nm}">${f('major')}${f('minor')}</a:fontScheme><a:fmtScheme name="${nm}"><a:fillStyleLst>${s.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[9525,19050,28575].map(w=>`<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${s}<a:prstDash val="solid"/></a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${s.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`};
  const lvl=(z,c,f,b='')=>`<a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:buNone/><a:defRPr sz="${z*75}"${b} kern="1200">${fill(c)}<a:latin typeface="+${f}-lt"/><a:ea typeface="+${f}-ea"/><a:cs typeface="+${f}-cs"/></a:defRPr></a:lvl1pPr>`;
  /* 整包檔案（圖片以外）。o＝{imgs 照片 id → {file, w, h}, title, foot, app, now} → [{name, data}] */
  function parts(D,o){const im=id=>o.imgs.get(id),OT=[],F=[],add=(name,data,type)=>{F.push({name,data});if(type)OT.push([name,type.includes('/')?type:CT+type+'+xml'])},rel=(name,L)=>F.push({name:name.replace(/[^/]+$/,'_rels/$&.rels'),data:rels(L)}),N=D.length,noted=s=>s.n.length>0;
    const ex=(ph,x,y,w,h,s,q)=>shape(txt(x,y,w,h,s,{z:28,...q,ph}),{title:2,ctrTitle:2,subTitle:3,ftr:4,sldNum:5}[ph]),num=ex('ftr',M,676,900,24,'',{z:15,c:'dim',va:'ctr'})+ex('sldNum',W-M-120,676,120,24,'‹#›',{z:15,c:'dim',al:'r',va:'ctr'}),tt=ex('title',M,36,CW,84,'按一下以編輯標題',{z:46,lh:58,b:1,c:'teal',va:'ctr'});
    F.push({name:'_rels/.rels',data:rels([['rId1',OR+'/officeDocument','ppt/presentation.xml'],['rId2','http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties','docProps/core.xml']])});
    add('docProps/core.xml',`${HD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(o.title)}</dc:title><dc:creator>${X(o.app)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${X(o.now)}</dcterms:created></cp:coreProperties>`,'application/vnd.openxmlformats-package.core-properties+xml');
    add('ppt/presentation.xml',`${HD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${D.map((s,i)=>`<p:sldId id="${256+i}" r:id="rId${i+10}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${E(W)}" cy="${E(H)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${lvl(24,'ink','mn')}</p:defaultTextStyle></p:presentation>`,'presentation.main');
    rel('ppt/presentation.xml',[['rId1',OR+'/slideMaster','slideMasters/slideMaster1.xml'],['rId2',OR+'/notesMaster','notesMasters/notesMaster1.xml'],['rId3',OR+'/presProps','presProps.xml'],['rId4',OR+'/viewProps','viewProps.xml'],['rId5',OR+'/theme','theme/theme1.xml'],['rId6',OR+'/tableStyles','tableStyles.xml'],...D.map((s,i)=>[`rId${i+10}`,OR+'/slide',`slides/slide${i+1}.xml`])]);
    add('ppt/presProps.xml',`${HD}<p:presentationPr ${NS}/>`,'presProps');add('ppt/viewProps.xml',`${HD}<p:viewPr ${NS}/>`,'viewProps');add('ppt/tableStyles.xml',`${HD}<a:tblStyleLst xmlns:a="${A2}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`,'tableStyles');
    for(const n of [1,2])add(`ppt/theme/theme${n}.xml`,theme('無線電會勘'),'application/vnd.openxmlformats-officedocument.theme+xml');
    add('ppt/slideMasters/slideMaster1.xml',`${HD}<p:sldMaster ${NS}>${tree(tt+sp(3,'內文',LOCK,`<p:ph ${PH.body}/>`,at({x:M,y:TOP,w:CW,h:ROOM})+geom({}),body({P:['按一下以編輯文字'],z:24,lh:33}))+num,'bg')}<p:clrMap ${clr}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${lvl(46,'teal','mj',' b="1"')}</p:titleStyle><p:bodyStyle>${lvl(24,'ink','mn')}</p:bodyStyle><p:otherStyle>${lvl(24,'ink','mn')}</p:otherStyle></p:txStyles></p:sldMaster>`,'slideMaster');
    rel('ppt/slideMasters/slideMaster1.xml',[['rId1',OR+'/slideLayout','../slideLayouts/slideLayout1.xml'],['rId2',OR+'/slideLayout','../slideLayouts/slideLayout2.xml'],['rId3',OR+'/theme','../theme/theme1.xml']]);
    add('ppt/slideLayouts/slideLayout1.xml',`${HD}<p:sldLayout ${NS} type="title" preserve="1">${tree(ex('ctrTitle',M+24,150,CW-48,170,'按一下以編輯標題',{z:66,lh:84,b:1,c:'bg',va:'b'})+ex('subTitle',M+24,346,CW-48,150,'按一下以編輯副標題',{lh:44,c:'pale'})+dial(),'teal','封面')}${KEEP}</p:sldLayout>`,'slideLayout');
    add('ppt/slideLayouts/slideLayout2.xml',`${HD}<p:sldLayout ${NS} type="titleOnly" preserve="1">${tree(tt+num,'','內頁')}${KEEP}</p:sldLayout>`,'slideLayout');
    for(const n of [1,2])rel(`ppt/slideLayouts/slideLayout${n}.xml`,[['rId1',OR+'/slideMaster','../slideMasters/slideMaster1.xml']]);
    /* 備忘稿：上面是那一頁的縮圖，下面是講稿 */
    const img=sp(2,'投影片影像','<p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>','<p:ph type="sldImg"/>','GEO',''),memo=(P,geo='')=>sp(3,'備忘稿',LOCK,`<p:ph ${PH.body}/>`,geo,`<p:txBody><a:bodyPr/><a:lstStyle/>${P.map(({b,s})=>`<a:p>${[[b,1],[s,0]].filter(q=>q[0]).map(([t,w])=>`<a:r><a:rPr lang="zh-TW" altLang="en-US" b="${w}"/><a:t>${X(t.replace(/\n/g,' '))}</a:t></a:r>`).join('')}</a:p>`).join('')}</p:txBody>`);
    add('ppt/notesMasters/notesMaster1.xml',`${HD}<p:notesMaster ${NS}>${tree(img.replace('GEO','<a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln>')+memo([{b:'',s:'按一下以編輯備忘稿'}],'<a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'),'bg')}<p:clrMap ${clr}/><p:notesStyle>${lvl(20,'ink','mn')}</p:notesStyle></p:notesMaster>`,'notesMaster');
    rel('ppt/notesMasters/notesMaster1.xml',[['rId1',OR+'/theme','../theme/theme2.xml']]);
    D.forEach((s,i)=>{const n=i+1,L=[['rId1',OR+'/slideLayout',`../slideLayouts/slideLayout${dark(s)?1:2}.xml`]],rid=id=>{const q=im(id);if(!q)return '';const to='../media/'+q.file,had=L.find(r=>r[2]===to);if(had)return had[0];L.push([`rId${L.length+1}`,OR+'/image',to]);return L[L.length-1][0]};
      add(`ppt/slides/slide${n}.xml`,`${HD}<p:sld ${NS}>${tree(lay(s,{i:n,foot:o.foot,dim:im}).map((b,j)=>shape(b,j+2,rid)).join(''))}${KEEP}</p:sld>`,'slide');
      if(noted(s)){L.push([`rId${L.length+1}`,OR+'/notesSlide',`../notesSlides/notesSlide${n}.xml`]);add(`ppt/notesSlides/notesSlide${n}.xml`,`${HD}<p:notes ${NS}>${tree(img.replace('GEO','')+memo(s.n))}${KEEP}</p:notes>`,'notesSlide');rel(`ppt/notesSlides/notesSlide${n}.xml`,[['rId1',OR+'/notesMaster','../notesMasters/notesMaster1.xml'],['rId2',OR+'/slide',`../slides/slide${n}.xml`]])}
      rel(`ppt/slides/slide${n}.xml`,L)});
    return [{name:'[Content_Types].xml',data:types(OT,[...new Set([...o.imgs.values()].map(q=>q.file.split('.').pop()))])},...F]}

  /* ---------- App 裡播放 ----------
   * 一頁畫成一張 SVG。字照 wrap 算好的一行一行畫，不讓瀏覽器自己斷行，才不會在某一支手機上多一行、跑出去。
   * url(照片 id)：網址；undefined＝還在讀、空字串＝讀不到 */
  const C=k=>'#'+INK[k][1],R1=v=>Math.round(v*10)/10,rect=(x,y,w,h,f,r=0)=>`<rect x="${R1(x)}" y="${R1(y)}" width="${R1(w)}" height="${R1(h)}"${r?` rx="${R1(Math.min(r,w/2,h/2))}"`:''} fill="${C(f)}"/>`;
  function words(P,x,y,w,h,o){const L=P.flatMap(q=>{const p=typeof q==='string'?{s:q}:q,z=p.z||o.z;return wrap(p.s,z,w).map(s=>({s:s.trim(),z,lh:p.z?p.z*1.3:o.lh,b:p.b??o.b,c:p.c||o.c||'ink'}))}),all=L.reduce((a,l)=>a+l.lh,0),px=x+(o.al==='ctr'?w/2:o.al==='r'?w:0);let yy=y+(o.va==='ctr'?(h-all)/2:o.va==='b'?h-all:0);
    return L.map(l=>{const t=l.s&&`<text x="${R1(px)}" y="${R1(yy+l.lh/2+l.z*.36)}" font-size="${l.z}"${l.b?' font-weight="700"':''} fill="${C(l.c)}"${o.al==='ctr'?' text-anchor="middle"':o.al==='r'?' text-anchor="end"':''}>${X(l.s)}</text>`;yy+=l.lh;return t}).join('')}
  function draw(b,url){if(b.t==='box')return rect(b.x,b.y,b.w,b.h,b.f,b.r);
    if(b.t==='pic'){const u=url(b.id);return u?`<image href="${X(u)}" x="${R1(b.x)}" y="${R1(b.y)}" width="${R1(b.w)}" height="${R1(b.h)}"/>`:rect(b.x,b.y,b.w,b.h,'tint')+words([u===''?'（這張照片讀不到）':'照片讀取中…'],b.x,b.y,b.w,b.h,{z:18,lh:24,c:'dim',al:'ctr',va:'ctr'})}
    if(b.t==='tbl'){let y=b.y;return b.R.map((r,i)=>{const h=b.h[i],hd=b.head&&!i,all=b.w.reduce((a,c)=>a+c,0);let x=b.x;const t=r.map((q,j)=>{const w=b.w[j],s=words([q],x+b.px,y+b.py,w-b.px*2,h-b.py*2,{z:b.z,lh:b.lh,al:{c:'ctr',r:'r'}[b.al[j]],va:b.plain?'':'ctr'});x+=w;return s}).join(''),o=(hd?rect(b.x,y,all,h,'teal'):'')+t+(b.plain||hd?'':rect(b.x,y+h-1,all,1,'line'));y+=h;return o}).join('')}
    return (b.f?rect(b.x,b.y,b.w,b.h,b.f,b.r):'')+words(b.P,b.x,b.y,b.w,b.h,b)}
  function svg(s,{url=()=>undefined,...o}={}){let d='';if(dark(s))for(let i=0;i*DIAL.gap<=W;i++)d+=`M${i*DIAL.gap} ${DIAL.y+(i%5?50:30)}V${H}`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${X(s.t)}">${rect(0,0,W,H,dark(s)?'teal':'bg')}${d?`<path d="${d}" stroke="${C('pale')}" stroke-width="2"/>`+rect(DIAL.x,DIAL.y-16,5,H-DIAL.y+16,'hot'):''}${lay(s,o).map(b=>draw(b,url)).join('')}</svg>`}
  return {W,H,INK,DIAL,em,wrap,cut,names,pages,chapters,turns,deck,shots,lay,dark,parts,svg,MIME}})();
/*@@PURE-END*/

/* ================= 匯出 PowerPoint ================= */
const SHT='無線電會勘彙整報告',shFoot=date=>`${SHT}　${ISS.roc(date)}`;
/* 先把文字整包做一次，量好佔多少，剩下的空間都給照片。每張照片在檔案裡另外要 500 個位元組左右（目錄、是哪一頁用的） */
async function shFile(D,date){const ph=SHOW.shots(D),imgs=new Map(),F=[],o={imgs,title:SHT,foot:shFoot(date),app:APPN,now:rNow().replace(/\.\d+Z$/,'Z')},pack=async()=>{const L=[];for(const f of SHOW.parts(D,o))L.push(await zipText(f));return L};
  const used=(await pack()).reduce((a,f)=>a+f.len+300,0),r=await repPhotos(ph,FIT.MAX-used-ph.length*500,'簡報',(q,p)=>{if(!p)return;const file=`image${F.length+1}.jpg`;F.push(zipItem('ppt/media/'+file,p.u));imgs.set(q.id,{file,w:p.w,h:p.h})});
  return {blob:makeZip([...await pack(),...F],SHOW.MIME),...r}}

/* ================= 在 App 裡播放 =================
 * 直的：上面投影片、下面那一頁的講稿，拿著手機講、自己練習都看得到。橫的：整個畫面只有投影片，旁邊一排小按鈕。
 * 手機鎖定直向的時候轉不過去，按「轉橫的」把整個畫面轉 90 度。
 * SH＝{i 第幾頁, full 使用者按了轉橫的, D 投影片, pic 照片 id → {u 網址（空字串＝讀不到）, w, h}, p 手指按在哪裡, at 剛剛滑過的時間} */
const SH={i:0,full:false,D:[],foot:'',pic:new Map(),busy:false,p:null,at:-1e4};
const shHere=()=>view.name==='play'&&!!$('#shw'),shIds=d=>((SH.D[SH.i+d]||{}).pic||[]).map(p=>p.id);
/* 手機橫著拿就只放投影片；直著拿要按「轉橫的」 */
function shFit(){if(!shHere())return;const land=innerWidth>innerHeight,full=SH.full||land&&innerHeight<600,e=$('#shw');e.classList.toggle('full',full);e.classList.toggle('rot',full&&!land);return full&&!land}
function shDraw(){$('#shp').innerHTML=SHOW.svg(SH.D[SH.i],{i:SH.i+1,foot:SH.foot,dim:id=>SH.pic.get(id),url:id=>(SH.pic.get(id)||{}).u})}
function shPage(){const s=SH.D[SH.i],n=SH.D.length,next=SH.D[SH.i+1];shDraw();
  $('#sht').innerHTML=`${s.n.length?s.n.map(p=>`<p>${p.b?`<b>${esc(p.b)}</b>`:''}${esc(p.s)}</p>`).join(''):`<p class="note">${/^附錄/.test(s.t)?'附錄：有人問到細節再翻到這裡。':'接著上一頁講。'}</p>`}<p class="note">${next?`下一頁：${esc(next.t)}`:'這是最後一頁。'}</p>`;$('#sht').scrollTop=0;
  for(const b of app.querySelectorAll('[data-act="shPrev"]'))b.disabled=!SH.i;for(const b of app.querySelectorAll('[data-act="shNext"]'))b.disabled=!next;
  $('[data-shp]').value=String(SH.i);$('#shn').textContent=`${SH.i+1}／${n}`;shLoad()}
function shGo(i){if(shHere()&&SH.D[i]&&i!==SH.i){SH.i=i;shPage()}}
/* 照片用到才讀：這一頁、下一頁、上一頁，一次一張，離遠的就放掉。整份幾十張一起讀，手機的記憶體會不夠 */
function shDrop(keep){for(const [id,q] of SH.pic)if(!keep.includes(id)){if(q.u)URL.revokeObjectURL(q.u);SH.pic.delete(id)}}
async function shLoad(){if(SH.busy)return;SH.busy=true;
  try{for(let id;shHere()&&(shDrop([0,1,-1].flatMap(shIds)),id=[0,1,-1].flatMap(shIds).find(k=>!SH.pic.has(k)));){let q={u:''};
      try{const im=await loadImg(await store.get('photo:'+id)),b=dataURLtoBlob(shrink(im,1280,.85,0,wmOf(projects.find(p=>p.photos.includes(id)))));q={u:URL.createObjectURL(b),w:im.naturalWidth,h:im.naturalHeight}}catch(err){}
      SH.pic.set(id,q);if(shHere()&&shIds(0).includes(id))shDraw()}}
  finally{SH.busy=false;if(!shHere())shDrop([])}}
PG.play={n:'播放簡報',dock:()=>'',wake:()=>true,st(v){if(!v)return {i:SH.i,full:SH.full};SH.i=Number.isInteger(v.i)&&v.i>0?v.i:0;SH.full=v.full===true},
  show(){const {S,name}=pbScope(),date=today();if(!ISS.any(S)){app.innerHTML=bar(`${backBtn()}<div class="title">播放簡報</div>`)+'<main><p class="empty">還沒有內容可以放。先到各地點填會勘清單或備註。</p></main>';return}
    SH.D=SHOW.deck(S,{date,scope:name,album:pbAlbum(S),nt:'all',ap:!PB.brief,brief:PB.brief});SH.foot=shFoot(date);SH.i=Math.min(SH.i,SH.D.length-1);
    const k=SH.D.findIndex(s=>s.k==='end')+1,o=SH.D.map((s,i)=>[String(i),`${i+1}. ${s.t}`]);
    app.innerHTML=`<div class="shw" id="shw"><div class="shs"><div id="shp"></div><button class="shl" data-act="shPrev" aria-label="上一頁"></button><button class="shr" data-act="shNext" aria-label="下一頁"></button></div>
      <div class="sht" id="sht"></div>
      <div class="shc"><button class="b" data-act="shEnd">結束</button><select data-shp aria-label="跳到哪一頁">${kOpt(k<o.length?[{g:'報告',o:o.slice(0,k)},{g:'附錄',o:o.slice(k)}]:o,'')}</select><button class="b" data-act="shFull">轉橫的</button><div class="two"><button class="b" data-act="shPrev">‹ 上一頁</button><button class="b primary" data-act="shNext">下一頁 ›</button></div></div>
      <div class="shx"><button data-act="shEnd" aria-label="結束播放">✕</button><button class="shb" data-act="shFull">直的</button><span id="shn"></span><button data-act="shPrev" aria-label="上一頁">‹</button><button data-act="shNext" aria-label="下一頁">›</button></div></div>`;
    /* 在投影片上左右滑也會翻頁。畫面轉了 90 度時，手指上下滑才是投影片的左右 */
    const el=$('.shs');el.onpointerdown=e=>{SH.p={x:e.clientX,y:e.clientY,id:e.pointerId}};el.onpointercancel=()=>{SH.p=null};
    el.onpointerup=e=>{const p=SH.p;SH.p=null;if(!p||p.id!==e.pointerId)return;const a=e.clientX-p.x,b=e.clientY-p.y,[x,y]=shFit()?[b,-a]:[a,b];if(Math.abs(x)<40||Math.abs(x)<Math.abs(y)*1.5)return;SH.at=e.timeStamp;shGo(SH.i+(x<0?1:-1))};
    shFit();shPage()}};
/* 滑完放開的那一下，有的瀏覽器還會算成點一下，不要又多翻一頁 */
const shTap=(b,e,d)=>{/* 用手點過的按鈕不要留著焦點，不然按空白鍵會變成再點它一次 */if(e.detail)b.blur();if(e.timeStamp-SH.at>400)shGo(SH.i+d)};
Object.assign(ACT,{shPlay(b){SH.i=+b.dataset.i||0;SH.full=false;go('play')},shPrev(b,e){shTap(b,e,-1)},shNext(b,e){shTap(b,e,1)},shEnd(){SH.full=false;back();shDrop([])},
  shFull(){SH.full=!SH.full;shFit();if(SH.full){const t=document.createElement('div');t.className='shh';t.textContent='點右邊下一頁，點左邊上一頁';t.addEventListener('animationend',()=>t.remove());$('.shs').append(t)}}});
FLD.push((e,t)=>t.dataset.shp!=null&&(shGo(+t.value),t.blur(),true));
addEventListener('resize',shFit);
/* 外接鍵盤、藍牙簡報筆（送出來的是上一頁、下一頁鍵） */
document.addEventListener('keydown',e=>{if(!shHere()||$('.sheet')||e.ctrlKey||e.metaKey||e.altKey||/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)||e.target.tagName==='BUTTON'&&/^( |Enter)$/.test(e.key))return;
  const d={ArrowRight:1,ArrowDown:1,PageDown:1,' ':1,Enter:1,ArrowLeft:-1,ArrowUp:-1,PageUp:-1}[e.key];if(d){e.preventDefault();shGo(SH.i+d)}else if(e.key==='Escape')ACT.shEnd()});
