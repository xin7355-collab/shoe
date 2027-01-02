/* 車裝臺、船臺、站臺共用的零件：圖紙、圖旁的說明文字、底下的操作列、匯出圖檔。由 tools/build-radio.js 接進無線電大師 */
/*@@PURE-START*/
const KIT=(()=>{
  /* 圖旁邊一欄說明文字：照設備的高低排，擠在一起就先往下推，超出底部再往上推回來。L：[{y 設備高度, h 這塊字多高}]，結果寫在 t（上緣） */
  function stack(L,y0,y1,gap){const A=L.slice().sort((a,b)=>a.y-b.y);let y=y0;for(const q of A){q.t=Math.max(q.y-q.h/2,y);y=q.t+q.h+gap}
    let b=y1;for(const q of A.slice().reverse()){q.t=Math.min(q.t,b-q.h);b=q.t-gap}return A}
  /* 文字斷行：先在「（」前面換行（位置和作法分開），太長再切；最多 max 行，切掉的補「…」 */
  function wrap(s,n,max=3){const o=[];for(const part of String(s).split(/(?=（)/))for(let i=0;i<part.length;i+=n)o.push(part.slice(i,i+n));
    if(o.length>max){o.length=max;o[max-1]=o[max-1].slice(0,n-1)+'…'}return o}
  /* ---------- 意思差不多的寫法 ----------
   * 只用來「建議」哪些可以改成一樣，改不改由使用者決定。寧可漏掉，也不可以把不同的東西湊在一起。
   * 先把常見的同義字換成同一個，再比有幾個字一樣。順序有關係：桌面要先於桌子，不然「值班桌面」會剩一個「面」 */
  const SAME=[[/[台檯枱]/g,'臺'],[/銹/g,'鏽'],[/裏/g,'裡'],[/(\d)\/(\d)/g,'$1s$2'],[/(\d)\.(\d)/g,'$1d$2'],/* 1/2、2.5 的符號先換掉，標點要整個拿掉 */
    [/放不下|擺不下|空間不[夠足]|太小/g,'太小'],[/不夠長|長度不[夠足]|太短|過短|加長|接長/g,'太短'],[/不夠|不足|太少/g,'太少'],[/沒(?:有)?問題|無異常|ok|正常|良好|堪用|完好/g,'正常'],[/(?:接地)?(?:電阻)?數值(?:為|是)?正常/g,'正常'],
    [/(?:值班|值勤|執勤)(?:臺桌|桌臺|桌|臺)面|桌面|臺面/g,'值班臺上'],[/(?:值班|值勤|執勤)(?:臺桌|桌臺|桌子|桌|臺)/g,'值班臺'],
    [/(?:維持|沿用|照|同)*(?:原本|原來|原先|原有|既有|現有|舊有|原)的?(?:位置|地點|地方|處|位)|不變|照舊/g,'原位'],[/(?:沿用)?(?:原本|原來|原先|原有|既有|現有|舊有)的?/g,'原'],
    [/(?:的|正)*(?:下方|底下|下面|桌下|之下)/g,'下'],[/(?:的|正)*(?:上方|上面|桌上|之上)/g,'上'],[/的?(?:旁邊|旁側|側邊|隔壁)/g,'旁'],[/裡面|裡/g,'內'],[/([左右前後上下內外東西南北])(?:手邊|側|邊|方|面|部)/g,'$1'],
    [/目前|現在|現況|現場/g,'現'],[/增設|加裝|加設|新設|增加|另設|新裝/g,'新增'],[/更換|換新|換掉|汰換|更新|替換|重換/g,'換'],[/重新?(?:拉|佈|布|牽|配)線?/g,'重拉'],[/(?:新增)?延伸插座|新增電源(?:插座)?/g,'新增插座'],[/箱體/g,'接地箱'],
    [/損壞|壞掉|故障|毀損|損毀|破損/g,'壞'],[/生鏽|鏽蝕|鏽掉|腐蝕/g,'鏽'],[/(?:不|沒有?|未|無)(?:用|需要?|必)?安?裝/g,'無'],[/沒有?|缺少?|未/g,'無'],[/不(?:用|必|需要?)|無須|毋須/g,'免'],
    [/(\d)(?:公尺|米|m)(?![a-z])/g,'$1m'],[/lmr/g,''],[/(\d\w*)左右/g,'$1'],[/大約|約/g,''],[/(?:需要?|須|要|應該?|建議)+(?=重拉|換|新增|太短|修|檢|補)/g,''],[/[會被](?!議)/g,''],[/放置|裝設|安裝|位於|設置|使用|採用|位置|部[分份]|[的了嗎在於放裝]/g,''],[/[^\p{L}\p{N}]+/gu,'']];
  const plain=s=>SAME.reduce((t,[a,b])=>t.replace(a,b),RADIO.srt(s).toLowerCase().replace(/\u2044/g,'/').replace(/\s+/g,''));
  /* 這三樣只要有一樣不同，就不是同一個意思：方位、數目字、有沒有「不、無」 */
  const guard=k=>[[...new Set(k.match(/[左右前後上下內外東西南北旁]/g)||[])].sort().join(''),(k.match(/\d+/g)||[]).sort().join(','),/[不無免]/.test(k)].join('|');
  const two=k=>{const o=new Map();for(let i=0;i<k.length-1;i++){const b=k.slice(i,i+2);o.set(b,(o.get(b)||0)+1)}return o};
  /* 多像：0～1（連著的兩個字有幾組一樣）。part＝看問題的名稱用的，寬一點：短的整句都在長的裡面、或用的字幾乎一樣只是順序不同（冷氣吹主機／主機被冷氣吹到），也算像 */
  function like(a,b,part){if(a===b)return a?1:0;if(!a||!b||guard(a)!==guard(b))return 0;const A=two(a),B=two(b);let c=0;for(const [k,v] of A)c+=Math.min(v,B.get(k)||0);const d=2*c/(Math.max(1,a.length-1)+Math.max(1,b.length-1));
    if(!part||d>=.75)return d;const x=new Set(a),y=new Set(b),same=[...x].filter(q=>y.has(q)).length*2/(x.size+y.size);return Math.min(a.length,b.length)>2&&(a.includes(b)||b.includes(a)||same>=.8)?.75:d}
  /* L：[{v 寫法, n 用了幾次, fix 選單上的, s 拿來比的字（沒給就用 v）}] → 差不多的一組一組，每一組都有兩種以上。選單上的彼此一定不一樣，不放在同一組；同一組裡每兩個都要像，才不會一個拖一個愈拖愈遠 */
  function near(L,part=false,min=.7){const G=[];
    for(const q of L.map(q=>({...q,p:plain(q.s??q.v)})).sort((a,b)=>!!b.fix-!!a.fix||b.n-a.n)){let best=null,top=0;for(const g of G){if(q.fix&&g[0].fix)continue;const s=Math.min(...g.map(z=>like(z.p,q.p,part)));if(s>=min&&s>top){top=s;best=g}}if(best)best.push(q);else G.push([q])}
    return G.filter(g=>g.length>1)}
  /* ---------- Office 檔（.xlsx、.pptx） ----------
   * 都是 ZIP 包 XML，這兩個檔案兩種都要：每個檔案是什麼、誰指到誰。rels：[[代號, 種類, 指到哪裡, 1＝外面的網址]…] */
  const OP='http://schemas.openxmlformats.org/package/2006',HD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',opc={HD,OR:'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    rels:L=>`${HD}<Relationships xmlns="${OP}/relationships">${L.map(([id,t,to,ext])=>`<Relationship Id="${id}" Type="${t}" Target="${DOCX.X(to)}"${ext?' TargetMode="External"':''}/>`).join('')}</Relationships>`,
    types:(L,pic=[])=>`${HD}<Types xmlns="${OP}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${pic.map(e=>`<Default Extension="${e}" ContentType="image/${e==='jpg'?'jpeg':e}"/>`).join('')}${L.map(([f,t])=>`<Override PartName="/${f}" ContentType="${t}"/>`).join('')}</Types>`};
  return {stack,wrap,plain,like,near,opc}})();
/*@@PURE-END*/
/* 文字壓縮過再放進 Office 檔：XML 壓完只剩十分之一，空間才留得給照片。iOS 16.3 以前不能壓，就原樣放，一樣打得開。len＝在檔案裡佔多少 */
async function zipText(f){const raw=new TextEncoder().encode(f.data);try{const def=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());/* guardrails: ignore（一頁投影片的文字，不到 100 KB） */if(def.length<raw.length)return {name:f.name,def,crc:crc32(raw),size:raw.length,len:def.length}}catch(err){}return {...f,len:raw.length}}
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
const kFile=(x,s)=>`${safeName(stFull(x))}_${x.sv.date||today()}_${s}`;
