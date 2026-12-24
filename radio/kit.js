/* 車裝臺、船臺、站臺共用的零件：圖紙、圖旁的說明文字、底下的操作列、匯出圖檔。由 tools/build-radio.js 接進無線電大師 */
/*@@PURE-START*/
const KIT=(()=>{
  /* 圖旁邊一欄說明文字：照設備的高低排，擠在一起就先往下推，超出底部再往上推回來。L：[{y 設備高度, h 這塊字多高}]，結果寫在 t（上緣） */
  function stack(L,y0,y1,gap){const A=L.slice().sort((a,b)=>a.y-b.y);let y=y0;for(const q of A){q.t=Math.max(q.y-q.h/2,y);y=q.t+q.h+gap}
    let b=y1;for(const q of A.slice().reverse()){q.t=Math.min(q.t,b-q.h);b=q.t-gap}return A}
  /* 文字斷行：先在「（」前面換行（位置和作法分開），太長再切；最多 max 行，切掉的補「…」 */
  function wrap(s,n,max=3){const o=[];for(const part of String(s).split(/(?=（)/))for(let i=0;i<part.length;i+=n)o.push(part.slice(i,i+n));
    if(o.length>max){o.length=max;o[max-1]=o[max-1].slice(0,n-1)+'…'}return o}
  return {stack,wrap}})();
/*@@PURE-END*/
/* 圖紙：深色藍圖底。點到設備、或它旁邊的字，就選那一個（圖形帶 data-obj） */
const kCan=(d,act,lab,cls='')=>`<div class="kcan ${cls}" data-act="${act}" role="img" aria-label="${esc(lab)}">${toSVG(d,0,0,TH_DARK)}</div>`;
/* 用位置找，不看 e.target：點之前剛好在改欄位，離開欄位時圖會重畫，原本點到的圖形已經不在了。感應區疊在一起的，取中心離手指最近的那一個 */
const kHit=e=>{let id='',bd=Infinity;for(const g of document.elementsFromPoint(e.clientX,e.clientY)){const t=g.closest('[data-obj]');if(!t)continue;const r=t.getBoundingClientRect(),d=Math.hypot(r.x+r.width/2-e.clientX,r.y+r.height/2-e.clientY);if(d<bd){bd=d;id=t.dataset.obj}}return id};
/* 看不見、但點得到的範圍：手指比圖上的設備大 */
const kHitBox=(d,x0,y0,x1,y1,id)=>d.poly([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],'HIT','transparent',true,1,'o:'+id);
/* 剛畫的那一筆改成虛線（還沒確認的） */
const kDash=(d,n=1)=>{for(let i=1;i<=n;i++)d.p[d.p.length-i].dash=1};
/* 選單：opts＝[[值, 文字]…]；要分組就寫 {g:組名, o:[[值, 文字]…]} */
const kOpt=(L,v)=>L.map(q=>q.g?`<optgroup label="${esc(q.g)}">${kOpt(q.o,v)}</optgroup>`:`<option value="${esc(q[0])}" ${q[0]===v?'selected':''}>${esc(q[1])}</option>`).join('');
const kSel=(k,lab,opts,v,off='')=>`<select data-kd="${k}" aria-label="${esc(lab)}" ${off}>${kOpt(opts,v)}</select>`;
const KARR=[['-1,0','←','左'],['0,-1','↑','上'],['0,1','↓','下'],['1,0','→','右']];
const kArrows=(L=KARR)=>L.map(([d,t,n])=>`<button type="button" data-nud="${d}" aria-label="往${n}移">${t}</button>`).join('');
/* 按鈕：上面圖示、下面兩個字 */
const kBtn=(attr,ic,t,lab,off)=>`<button type="button" ${attr} ${off?'disabled':''} aria-label="${esc(lab)}"><b>${ic}</b><small>${esc(t)}</small></button>`;
/* 底下的操作列：按鈕只改有變的地方，不換掉整顆——連點的時候換掉正在按的按鈕，iPhone 會漏掉下一下 */
function kDock(h){const el=$('.dock');if(!el||!h)return;const T=document.createElement('template');T.innerHTML=h;const A=el.querySelectorAll('.kd>div');
  T.content.querySelectorAll('.kd>div').forEach((q,i)=>{const p=A[i],a=[...p.children],b=[...q.children];if(p.innerHTML===q.innerHTML)return;
    if(a.length!==b.length||[...a,...b].some(c=>c.tagName!=='BUTTON')){p.innerHTML=q.innerHTML;return}
    b.forEach((n,j)=>{const o=a[j];for(const t of [...o.attributes])if(!n.hasAttribute(t.name))o.removeAttribute(t.name);for(const t of n.attributes)if(o.getAttribute(t.name)!==t.value)o.setAttribute(t.name,t.value);if(o.innerHTML!==n.innerHTML)o.innerHTML=n.innerHTML})})}
/* 同一頁重畫：分頁列和操作列留著，只換中間的內容，也不會捲走 */
function kRedraw(x){const U=stUI[x.kind],t=stTabOf(x),at=scrollY,h=U.dock(x,t);if(!h===!!$('.dock'))render();
  else{const m=$('main'),T=document.createElement('template');T.innerHTML=U.page(x,t,svProjOf(x));m.replaceChildren(m.firstElementChild,T.content);kDock(h)}scrollTo(0,at)}
/* 圖存成圖片：白底、寬 2000 px 左右，傳到群組放大還看得清楚 */
async function kPNG(name,d){busy(true,'正在產生圖片…');
  try{const F=repFig(d),[w,h]=F.size(2000,2600),c=await F.draw(w,h),b=await new Promise(r=>c.toBlob(r,'image/png'));c.width=c.height=0;if(!b)throw new Error('圖片產生失敗');busy(false);await saveFile(name+'.png',b)}
  catch(err){toast('匯出失敗：'+(err&&err.message||err))}finally{busy(false)}}
const kDXF=(name,d)=>saveFile(name+'.dxf',new Blob([toDXF(d,{aia:true})],{type:'application/dxf'}));
const kFile=(x,s)=>`${safeName(stUI[x.kind].title(x))||RADIO.kindOf(x).n}_${x.sv.date||today()}_${s}`;
