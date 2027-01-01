/* 會勘路線：要去哪些地點、先去哪裡，一次導航好幾站，匯出地點清單（Excel、PDF、Word、地圖檔）。
 * 由 tools/build-radio.js 接進無線電大師，要接在「由北到南」「清單排序」「會勘彙整」後面 */
/*@@PURE-START*/
/* ================= 會勘路線（純邏輯） =================
 * 一個地點一站：同一個安檢所有好幾臺，只跑一趟。只讀設備資料，不改。
 * 這份清單會寫座標和地址（就是要拿來排路線的）；會勘彙整的報告、講稿、簡報照舊不放 */
const TRIP=(()=>{
  /* 要去哪些、先去哪裡、用哪個地圖。代號存在設定裡，只能新增、不可以改名。me 不會存：按了算一次，變成「自己排」 */
  const WHICH=[['','全部地點'],['no','還沒會勘的'],['part','會勘清單沒填完的'],['prob','有問題待處理的'],['pick','自己選的']],
    ORD=[['ns','由北到南'],['sn','由南到北'],['own','自己排'],['me','從我這裡開始，順路排']],APP=[['g','Google 地圖'],['a','Apple 地圖']];
  /* 設定可能是別支手機來的、壞的：讀的時候才檢查，看不懂就當成沒有 */
  const ID=/^[A-Za-z0-9_-]{1,40}$/,ids=v=>Array.isArray(v)?[...new Set(v.filter(s=>typeof s==='string'&&ID.test(s)))].slice(0,5000):[];
  const opt=s=>{const t=s.trip&&typeof s.trip==='object'?s.trip:{},k=(L,v)=>v!=='me'&&L.some(q=>q[0]===v)?v:L[0][0];return {w:k(WHICH,t.w),o:k(ORD,t.o),app:k(APP,t.app),ids:ids(t.ids),own:ids(t.own)}};
  /* 兩點的直線距離（公里） */
  const rad=v=>v*Math.PI/180,km=(a,b)=>12742*Math.asin(Math.min(1,Math.sqrt(Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lng-a.lng)/2)**2)));
  /* 同一個單位、但座標差這麼多公里的，是兩個地方 */
  const FAR=.5,mv=x=>NORTH.mv(x),flat=s=>s.normalize('NFKC').replace(/\s+/g,'').replace(/台/g,'臺');
  /* X＝看得到的設備、at＝每一臺在哪裡（NORTH.where）、looked(x) 會勘過沒、open(x) 幾件待處理。一站：
   * id 代表這一站的那一臺、X 這裡的設備、n 名稱、u 單位、tm 哪一隊、ad 地址、g 座標（沒有是 null）、by 座標從哪裡來的、p 大概在哪裡（排順序用）、to 導航要去哪裡（座標，沒有就用地址，都沒有是空字串）、
   * done 會勘過幾臺、left 幾臺沒填完、open 幾件待處理、date 最近哪一天會勘。
   * 車、船沒有自己的位置，放在同一個單位那一站；那裡沒有固定臺的自己一站 */
  function stops(X,at,{looked=()=>false,open=()=>0}={}){const G=new Map(),L=[];
    for(const x of X){const k=(x.kind==='fixed'||mv(x))&&NORTH.spot(x.unit)||x.id;G.set(k,[...(G.get(k)||[]),x])}
    for(const D of G.values()){const C=[],own=x=>{const q=!mv(x)&&at.get(x.id);return q&&q.by==='geo'?q:null};
      for(const x of D){const g=own(x);if(!g)continue;const c=C.find(c=>km(c.g,g)<=FAR);if(c)c.on.add(x);else C.push({g,on:new Set([x])})}
      if(!C.length)C.push({on:new Set()});for(const x of D)if(!C.some(c=>c.on.has(x)))C[0].on.add(x);
      for(const c of C)L.push(one(D.filter(x=>c.on.has(x)),at,looked,open))}
    /* 名稱一樣的（同名的安檢所、同一個單位的兩個地方）加上編號才分得出來 */
    const n=new Map();for(const s of L)n.set(s.n,(n.get(s.n)||0)+1);for(const s of L){const c=s.X.map(x=>x.code).find(Boolean);if(n.get(s.n)>1&&c&&c!==s.n)s.n+=`（${c}）`}return L}
  function one(D,at,looked,open){const fx=D.filter(x=>!mv(x)),A=fx.length?fx:D,nm=[...new Set(A.map(RADIO.nameOf))],u0=A[0].unit;
    /* 同一隊的值班臺、機房放在同一站：名稱寫那一隊就好。只有車、船的寫單位，不寫「…的車」 */
    const team=nm.length>1||!fx.length,u=team&&RADIO.spot(u0.post)?{...u0,post:''}:u0,ad=[...new Map(A.map(x=>x.addr.trim()).filter(Boolean).map(s=>[flat(s),s])).values()];
    const pos=(L,...by)=>{for(const b of by)for(const x of L){const q=at.get(x.id);if(q&&q.by===b)return q}return null},e=pos(A,'geo','ph'),p=e||pos(D,'addr','unit','team','ph','geo');
    return {id:A[0].id,X:[...A,...D.filter(x=>!A.includes(x))],n:team&&RADIO.unitName(u)||nm[0],u:RADIO.unitLabel(u),tm:u.grp||u.br,ad:ad.join('；'),g:e&&{lat:e.lat,lng:e.lng},by:e?e.by:'',p:p&&{lat:p.lat,lng:p.lng},
      to:e?`${e.lat},${e.lng}`:ad.find(s=>NORTH.town(s))||'',done:D.filter(looked).length,left:D.filter(x=>{const q=RADIO.progress(x);return q.n<q.all}).length,open:D.reduce((a,x)=>a+open(x),0),/* 只填了日期、什麼都還沒寫的，那是預定哪一天去，不是會勘過 */date:D.filter(looked).map(x=>x.sv.date).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort().pop()||''}}
  /* 這一站要不要列。on＝自己選的（設備 id） */
  const has=(s,w,on=new Set())=>({no:s.done<s.X.length,part:s.left>0,prob:s.open>0,pick:s.X.some(x=>on.has(x.id))})[w]??true;
  /* 排順序，不改傳進來的。不知道在哪裡的放最後；own＝自己排的（設備 id），還沒排過的接在後面，由北到南 */
  function sort(L,o,own=[]){const R=[...L].sort((a,b)=>!a.p-!b.p||(a.p?(o==='sn'?a.p.lat-b.p.lat:b.p.lat-a.p.lat):0));if(o!=='own')return R;
    const pos=new Map(own.map((id,i)=>[id,i])),at=new Map(R.map(s=>[s,Math.min(...s.X.map(x=>pos.get(x.id)??1e9))]));return R.sort((a,b)=>at.get(a)-at.get(b))}
  /* 順路：從 from 出發，每次去最近的下一站，再把走回頭路的地方反過來（2-opt）。只看直線距離；不知道在哪裡的放最後 */
  function route(L,from){const P=L.filter(s=>s.p),n=P.length,q=[from,...P.map(s=>s.p)],D=q.map(a=>q.map(b=>km(a,b))),R=[],left=new Set(P.map((s,i)=>i+1));
    for(let at=0;left.size;){let b=0;for(const i of left)if(!b||D[at][i]<D[at][b])b=i;left.delete(b);R.push(b);at=b}
    for(let go=true,t=0;go&&t<60;t++){go=false;for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){const a=i?R[i-1]:0,z=R[j+1],d=D[a][R[j]]-D[a][R[i]]+(z?D[R[i]][z]-D[R[j]][z]:0);if(d<-1e-6){R.splice(i,j-i+1,...R.slice(i,j+1).reverse());go=true}}}
    return [...R.map(i=>P[i-1]),...L.filter(s=>!s.p)]}
  /* ---------- 導航的網址 ----------
   * 不寫起點＝從手機現在的位置出發。Google：手機的瀏覽器中途最多 3 站、網址最多 2048 個字；Apple：一次好幾站的寫法要 iOS 18.4 以上，一站的舊寫法每一版都可以 */
  const E=s=>encodeURIComponent(s.replace(/\|/g,' ')),LEG=4,LONG=2000;
  const GO={g:T=>`https://www.google.com/maps/dir/?api=1&destination=${E(T[T.length-1])}${T.length>1?`&waypoints=${T.slice(0,-1).map(E).join('%7C')}`:''}&travelmode=driving`,
    a:T=>T.length>1?`https://maps.apple.com/directions?destination=${E(T[T.length-1])}${T.slice(0,-1).map(s=>`&waypoint=${E(s)}`).join('')}&mode=driving`:`https://maps.apple.com/?daddr=${E(T[0])}&dirflg=d`};
  const link=(s,app)=>s.to?GO[app]([s.to]):'',pin=s=>s.to?`https://www.google.com/maps/search/?api=1&query=${E(s.to)}`:'';
  /* 一段一段：一段最多 4 站，順序照 L。回傳 [{L:[{s, i 第幾站（0 起算）}], url}]，不知道怎麼去的跳過 */
  function legs(L,app){const o=[];let c=null;L.forEach((s,i)=>{if(!s.to)return;if(c&&c.length<LEG&&GO[app]([...c.map(q=>q.s.to),s.to]).length<=LONG)c.push({s,i});else o.push(c=[{s,i}])});return o.map(c=>({L:c,url:GO[app](c.map(q=>q.s.to))}))}
  /* 一段是哪幾站：連續的寫「第 1～4 站」，中間有跳過的一個一個寫 */
  const nos=g=>{const N=g.L.map(q=>q.i+1),a=N[0],b=N[N.length-1];return `第 ${N.length>1&&b-a===N.length-1?`${a}～${b}`:N.join('、')} 站`};
  /* 直線加起來幾公里。沒有座標的那幾站跳過、接著算：只算前後兩站都有座標的，會少掉一大段 */
  function far(L){const P=L.filter(s=>s.g);return {d:P.reduce((a,s,i)=>i?a+km(P[i-1].g,s.g):a,0),n:P.length-1,no:L.length-P.length}}
  const dist=d=>d<1?'不到 1 公里':`約 ${d<10?d.toFixed(1).replace(/\.0$/,''):Math.round(d)} 公里`;
  /* ---------- 匯出 ---------- */
  const said=s=>!s.done?'還沒會勘':s.done<s.X.length?`會勘了 ${s.done}／${s.X.length} 臺`:s.left?'已會勘，沒填完':'已會勘',SRC={geo:'設備資料',ph:'照片'},codes=s=>s.X.map(x=>x.code).filter(Boolean).join('、');
  /* 標題寫清楚列的是哪些、照什麼順序。自己選的、自己排的不用寫 */
  const lab=(L,v)=>(L.find(q=>q[0]===v)||L[0])[1],title=(L,o,w)=>`無線電設備地點清單\n${L.length} 個${w&&w!=='pick'?lab(WHICH,w):''}地點${o==='own'?'':`，${lab(ORD,o)}`}`;
  /* Word 和 PDF 的內容（跟報告共用排版）。欄寬剛好放得下一整行的度分秒和日期 */
  const blocks=(L,o,w)=>[{t:'title',s:title(L,o,w)},{t:'table',head:['順序','地點','地址','座標','會勘'],w:[7,23,24,27,19],al:'clllc',
      rows:L.map((s,i)=>[String(i+1),[s.n,...s.X.map(x=>x.code).filter(c=>c&&!s.n.includes(c))].join('\n'),s.ad||'—',s.g?GEO.text(s.g).replace('　','\n')+(s.by==='ph'?'\n（照片的座標）':''):'—',[said(s),s.date,s.open&&`${s.open} 件待處理`].filter(Boolean).join('\n')])},
    {t:'p',s:'同一個單位的設備算一個地點。這份清單有座標和地址，請只交給需要的人。',small:1}];
  /* 地圖檔。經度在前面；沒有座標的放不進去 */
  const X=DOCX.X;
  function kml(L){return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>無線電設備地點清單</name>${L.map((s,i)=>{if(!s.g)return '';const D=[['設備編號',codes(s)],['地址',s.ad],['會勘',said(s)+(s.date?` ${s.date}`:'')],['待處理問題',`${s.open} 件`]].filter(q=>q[1]);
    return `<Placemark><name>${X(`${i+1} ${s.n}`)}</name><description>${X(D.map(q=>q.join('：')).join('\n'))}</description><ExtendedData>${D.map(([k,v])=>`<Data name="${X(k)}"><value>${X(v)}</value></Data>`).join('')}</ExtendedData><Point><coordinates>${s.g.lng},${s.g.lat}</coordinates></Point></Placemark>`}).join('')}</Document></kml>`}
  /* Excel。第一列就是欄位名稱，上面不放標題：Google「我的地圖」匯入時也認得。欄：[名稱, 欄寬, 樣式, 內容]；樣式是 styles.xml 的 cellXfs：2 文字、3 座標、4 置中、5 連結、6 日期 */
  const COLS=[['順序',6,4,(s,i)=>i+1],['地點',26,2,s=>s.n],['單位',34,2,s=>s.u],['設備編號',22,2,codes],['地址',38,2,s=>s.ad],['北緯',12,3,s=>s.g?s.g.lat:''],['東經',12,3,s=>s.g?s.g.lng:''],['座標（度分秒）',28,2,s=>s.g?GEO.text(s.g).replace('　','\n'):''],['座標來源',11,4,s=>SRC[s.by]||''],
    ['會勘',16,4,said],['會勘日期',13,6,s=>s.date?Date.parse(s.date+'T00:00:00Z')/864e5+25569:''],['待處理問題',12,4,s=>s.open],['地圖',12,5,s=>s.to?'打開地圖':'']];
  function xlsx(L){const S=new Map(),str=t=>{if(!S.has(t))S.set(t,S.size);return S.get(t)},A=i=>String.fromCharCode(65+i),end=A(COLS.length-1),{HD,OR,rels,types}=KIT.opc,M='http://schemas.openxmlformats.org/spreadsheetml/2006/main',T='application/vnd.openxmlformats-officedocument.spreadsheetml.',LK=[];let n=0;
    const cell=(v,c,r,st)=>v===''?`<c r="${A(c)}${r}" s="${st}"/>`:typeof v==='number'?`<c r="${A(c)}${r}" s="${st}"><v>${v}</v></c>`:(n++,`<c r="${A(c)}${r}" s="${st}" t="s"><v>${str(v)}</v></c>`);
    const row=(r,cs,h)=>`<row r="${r}"${h?` ht="${h}" customHeight="1"`:''}>${cs.join('')}</row>`;
    const body=[row(1,COLS.map((c,i)=>cell(c[0],i,1,1)),24),...L.map((s,i)=>{const r=i+2,u=pin(s);if(u)LK.push([`${end}${r}`,`rId${LK.length+1}`,u]);return row(r,COLS.map((c,j)=>cell(c[3](s,i),j,r,c[2])))})].join(''),ref=`A1:${end}${L.length+1}`;
    const xf=(num,font,fill,al)=>`<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="1" xfId="0"${num?' applyNumberFormat="1"':''} applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${al}/></xf>`,MID='horizontal="center" vertical="center" wrapText="1"',LEFT='vertical="center" wrapText="1"',FN='<name val="Microsoft JhengHei"/><family val="2"/>';
    return [{name:'[Content_Types].xml',data:types([['xl/workbook.xml',T+'sheet.main+xml'],['xl/worksheets/sheet1.xml',T+'worksheet+xml'],['xl/styles.xml',T+'styles+xml'],['xl/sharedStrings.xml',T+'sharedStrings+xml']])},
      {name:'_rels/.rels',data:rels([['rId1',OR+'/officeDocument','xl/workbook.xml']])},
      {name:'xl/workbook.xml',data:`${HD}<workbook xmlns="${M}" xmlns:r="${OR}"><sheets><sheet name="地點清單" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">地點清單!$A$1:$${end}$${L.length+1}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">地點清單!$1:$1</definedName></definedNames></workbook>`},
      {name:'xl/_rels/workbook.xml.rels',data:rels([['rId1',OR+'/worksheet','worksheets/sheet1.xml'],['rId2',OR+'/styles','styles.xml'],['rId3',OR+'/sharedStrings','sharedStrings.xml']])},
      {name:'xl/styles.xml',data:`${HD}<styleSheet xmlns="${M}"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.000000"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/></numFmts><fonts count="3"><font><sz val="12"/>${FN}</font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/>${FN}</font><font><u/><sz val="12"/><color rgb="FF1F5C99"/>${FN}</font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F3D4C"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left','right','top','bottom'].map(k=>`<${k} style="thin"><color rgb="FFB8C0C8"/></${k}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(0,1,2,MID)}${xf(0,0,0,LEFT)}${xf(164,0,0,MID)}${xf(0,0,0,MID)}${xf(0,2,0,MID)}${xf(165,0,0,MID)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`},
      {name:'xl/worksheets/sheet1.xml',data:`${HD}<worksheet xmlns="${M}" xmlns:r="${OR}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="${ref}"/><sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${COLS.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c[1]}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData><autoFilter ref="${ref}"/>${LK.length?`<hyperlinks>${LK.map(q=>`<hyperlink ref="${q[0]}" r:id="${q[1]}"/>`).join('')}</hyperlinks>`:''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`},
      ...(LK.length?[{name:'xl/worksheets/_rels/sheet1.xml.rels',data:rels(LK.map(q=>[q[1],OR+'/hyperlink',q[2],1]))}]:[]),
      {name:'xl/sharedStrings.xml',data:`${HD}<sst xmlns="${M}" count="${n}" uniqueCount="${S.size}">${[...S.keys()].map(t=>`<si><t xml:space="preserve">${X(t)}</t></si>`).join('')}</sst>`}]}
  return {WHICH,ORD,APP,LEG,COLS,opt,km,stops,has,sort,route,link,pin,legs,nos,far,dist,said,codes,title,blocks,kml,xlsx,XLSX:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',KML:'application/vnd.google-earth.kml+xml'}})();
/*@@PURE-END*/

/* ================= 畫面 ================= */
const trOpt=()=>TRIP.opt(settings),trSave=o=>{settings.trip={...trOpt(),...o};saveSettings()};
/* 藏起來的種類不算，也不可以看得出來有 */
const trAll=()=>TRIP.stops(kindsOn().flatMap(k=>RADIO.group(stOf(k)).flatMap(g=>g.list)),lsAt(),{looked:ISS.looked,open:pbOpenN});
const trOf=(S,w)=>{const on=new Set(trOpt().ids);return S.filter(s=>TRIP.has(s,w,on))},trNow=(S=trAll())=>{const o=trOpt();return TRIP.sort(trOf(S,o.w),o.o,o.own)};
const trFix=s=>s.X.find(x=>stUI[x.kind].geo);/* 可以填座標的那一臺 */
/* 下面的小字：會勘到哪裡了、在哪裡、離上一站多遠 */
function trSub(s,prev){const n=s.X.length>1?Object.entries(s.X.reduce((o,x)=>({...o,[x.kind]:(o[x.kind]||0)+1}),{})).map(([k,c])=>`${RADIO.KIND[k].n} ${c} ${RADIO.KIND[k].q}`).join('、'):'';
  return [[n,(s.date?`${s.date.slice(5).replace('-','/').replace(/\b0/g,'')} `:'')+TRIP.said(s),s.open&&`${s.open} 件待處理`].filter(Boolean).join('・'),
    `📍 ${esc(s.ad||(s.g?GEO.text(s.g):trFix(s)?'還沒有座標，也沒有地址':'車、船跟著單位走，那裡還沒有固定臺'))}${!s.g&&s.to?'（沒有座標，用地址導航）':''}`,prev&&prev.g&&s.g?`離上一站${TRIP.dist(TRIP.km(prev.g,s.g))}`:''].filter(Boolean).join('<br>')}
const trRow=(s,i,L,app)=>`<div class="trr"><button data-act="trSee" data-id="${s.id}"><i class="idx">${i+1}</i><span>${esc(s.n)}<small>${trSub(s,L[i-1])}</small></span></button>${s.to?`<a class="chip" href="${esc(TRIP.link(s,app))}" target="_blank" rel="noopener" aria-label="導航到${esc(s.n)}">導航</a>`:trFix(s)?`<button class="chip" data-act="trGeo" data-id="${s.id}">填座標</button>`:''}</div>`;
/* 一次導航好幾站：太多站時一段一段列出來也用不到，請使用者先選這一趟要去的 */
function trNav(L,app){const G=TRIP.legs(L,app),n=G.reduce((a,g)=>a+g.L.length,0);if(n<2)return '';
  return `<details class="panel" data-sec="trnav"${isOpen('trnav',G.length<7)?' open':''}><summary>一次導航好幾站</summary><div class="pad stack"><label class="fld"><span>用哪一個地圖</span><select data-tr="app">${kOpt(TRIP.APP,app)}</select></label>
    ${G.length>6?`<p class="note" style="margin:0">現在有 ${n} 站。先按「選地點」選出這一趟要去的，就會分成一段一段給你按。</p>`:G.map(g=>`<a class="b trl" href="${esc(g.url)}" target="_blank" rel="noopener">${TRIP.nos(g)}<small>${g.L.map(q=>esc(q.s.n)).join(' → ')}</small></a>`).join('')}
    <p class="note" style="margin:0">從手機現在的位置出發。一段最多 ${TRIP.LEG} 站，走完再按下一段。${app==='a'?'Apple 地圖一次開好幾站要 iOS 18.4 以上；打不開就按每一站右邊的「導航」。':''}</p></div></details>`}
const trDock=()=>radio.st.length&&!radio.err?'<div class="dock"><div class="two"><button class="b" data-act="trPick">選地點</button><button class="b primary" data-act="trOut">匯出清單</button></div></div>':'';
PG.trip={n:'會勘路線',dock:trDock,show(){if(radio.err||!radio.st.length)return go('list');const o=trOpt(),S=trAll(),L=trNow(S),F=TRIP.far(L);
  app.innerHTML=bar(`${backBtn()}<div class="title">會勘路線</div>`)
  +`<main><div class="two"><select data-tr="w" aria-label="要去哪些地點">${kOpt(TRIP.WHICH.map(([v,t])=>[v,`${t}（${trOf(S,v).length}）`]),o.w)}</select><select data-tr="o" aria-label="先去哪裡">${kOpt(TRIP.ORD,o.o)}</select></div>
    ${o.o==='own'&&L.length>1?'<button class="b" data-act="trOrd" style="margin-top:10px">↕ 調整順序</button>':''}
    <p class="note">${L.length} 個地點${F.n>0?`，直線加起來${TRIP.dist(F.d)}（開車會比較遠${F.no?`；${F.no} 站沒有座標，沒算進去`:''}）`:''}</p>
    ${trNav(L,o.app)}
    ${L.length?`<div class="panel trs">${L.map((s,i)=>trRow(s,i,L,o.app)).join('')}</div>`:`<p class="empty">${o.w==='pick'?'還沒有選地點。按下面的「選地點」。':'沒有符合的地點。'}</p>`}
    <details class="panel"><summary>說明</summary><div class="pad"><p class="note" style="margin:0">同一個單位的設備算一站，車、船跟著單位走。距離是直線，沒有算實際的路。<br>按導航，會把那幾站的位置交給地圖 App。匯出的檔案裡有座標和地址，只傳給需要的人。</p></div></details></main>${trDock()}`}};
/* ---------- 選地點 ----------
 * 點一下就記住，不用按確定；TP＝現在看哪一隊、哪一種 */
const TP={u:'',w:''},tpUnits=S=>[...new Set(S.map(s=>s.tm).filter(Boolean))].sort(RADIO.cmp),tpList=S=>TRIP.sort(S.filter(s=>(!TP.u||s.tm===TP.u)&&TRIP.has(s,TP.w)),'ns');
const tpOn=()=>new Set(trOpt().ids),tpDock=()=>{const on=tpOn(),n=trAll().filter(s=>TRIP.has(s,'pick',on)).length;return `<div class="dock"><div><div class="dock-s"><span id="tpn">${n?`已選 ${n} 個地點`:'點一下打勾'}</span></div><button class="b primary" data-act="tpDone">${n?'排路線':'返回'}</button></div></div>`};
PG.tpick={n:'選地點',dock:tpDock,show(){if(radio.err||!radio.st.length)return go('list');const S=trAll(),U=tpUnits(S),on=tpOn();if(!U.includes(TP.u))TP.u='';const L=tpList(S),W=TRIP.WHICH.filter(q=>q[0]!=='pick');
  app.innerHTML=bar(`${backBtn()}<div class="title">選地點</div>`)
  +`<main><div class="${U.length>1?'two':'stack'}">${U.length>1?`<select data-tp="u" aria-label="看哪一個單位">${kOpt([['',`全部單位（${S.length}）`],...U.map(u=>[u,`${u}（${S.filter(s=>s.tm===u).length}）`])],TP.u)}</select>`:''}<select data-tp="w" aria-label="看哪些地點">${kOpt(W,TP.w)}</select></div>
    <div class="soh ouh" style="margin-top:10px"><b>${L.length} 個地點</b><button class="chip" data-act="tpAll">全選</button><button class="chip" data-act="tpNone">全不選</button></div>
    ${L.length?`<div class="panel">${L.map(s=>{const y=TRIP.has(s,'pick',on);return `<button class="pbr our${y?' on':''}" data-act="tpPick" data-id="${s.id}" aria-pressed="${y}"><i class="tk"></i><span>${esc(s.n)}<small>${trSub(s)}</small></span></button>`}).join('')}</div>`:'<p class="empty">沒有符合的地點。</p>'}</main>${tpDock()}`}};
/* 只換勾勾和底下的字，不重畫整頁：清單很長時會跳。一個都沒選就回到「全部地點」 */
function tpSave(f){const S=trAll(),on=tpOn();f(S,on);const ids=S.flatMap(s=>s.X.map(x=>x.id)).filter(id=>on.has(id)),w=trOpt().w;trSave({ids,w:ids.length?'pick':w==='pick'?'':w});
  for(const el of app.querySelectorAll('.our')){const y=on.has(el.dataset.id);el.classList.toggle('on',y);el.setAttribute('aria-pressed',y)}const d=$('.dock');if(d)d.outerHTML=tpDock()}
const tpPut=(on,s,y)=>{for(const x of s.X)y?on.add(x.id):on.delete(x.id)};
/* 調整順序：跟清單的「自己排」同一頁。排的時候地點不會變，算一次就好（按住會連續走） */
const trIds=L=>L.flatMap(s=>s.X.map(x=>x.id)),trOrdS=()=>view.trs||(view.trs=trAll());
ODS.trip={q:'站',L:()=>TRIP.sort(trOf(trOrdS(),trOpt().w),'own',trOpt().own).map(s=>({id:s.id,n:s.n,s:s.u})),save(ids){const m=new Map(trOrdS().map(s=>[s.id,s]));trSave({o:'own',own:trIds(ids.map(id=>m.get(id)).filter(Boolean))})}};
/* ---------- 匯出 ---------- */
const TRF=[['xlsx','Excel（可以再排序、篩選）'],['pdf','PDF（適合列印）'],['docx','Word（可以再修改）'],['kml','地圖檔 KML（Google 地球）']];
async function trFile(L,k){const {o,w}=trOpt(),nm=`無線電地點清單_${today()}.${k}`;if(k==='kml')return {name:nm,blob:new Blob([TRIP.kml(L)],{type:TRIP.KML})};if(k==='xlsx')return {name:nm,blob:makeZip(TRIP.xlsx(L),TRIP.XLSX)};
  return {name:nm,...await (k==='pdf'?repPDF:repDocx)('無線電設備地點清單',TRIP.blocks(L,o,w),{},[],`無線電設備地點清單　${today()}`)}}
async function trOut(){const L=trNow(),no=L.filter(s=>!s.g).length,bare=L.filter(s=>!s.to).length;if(!L.length)return toast('沒有地點可以匯出。換成「全部地點」，或按「選地點」');
  const o=await outForm(`匯出 ${L.length} 個地點`,[['tf','檔案',TRF]],o=>[o.tf==='kml'?`地圖上一個地點一個圖釘。用 Google 地球 App 打開，或用電腦匯入 Google「我的地圖」。${no?`有 ${no} 個地點沒有座標，不會在地圖檔裡。`:''}`:`照現在的順序，一個地點一列：地址、座標、會勘日期、幾件待處理。${o.tf==='xlsx'?'最後一格點了會打開地圖。':''}${bare?`有 ${bare} 個地點沒有座標也沒有地址，會空著。`:''}`,'裡面有座標和地址，只傳給需要的人。']);
  if(!o||noPDF(o.tf))return;if(o.tf==='kml'&&no===L.length)return toast('這些地點都還沒有座標，沒有東西可以放進地圖檔。先按「填座標」，或改匯出 Excel');
  busy(true,'正在產生清單…');try{const f=await trFile(L,o.tf);busy(false);if(await saveFile(f.name,f.blob))toast(`已匯出 ${o.tf==='kml'?L.length-no:L.length} 個地點`)}catch(err){toast('匯出失敗：'+(err&&err.message||err))}finally{busy(false)}}
/* 從手機現在的位置開始順路排。位置只拿來算這一次，不存起來 */
async function trMe(){busy(true,'正在定位…');try{const g=await geoNow(),L=TRIP.route(trNow(),g);trSave({o:'own',own:trIds(L)});toast('排好了，是照直線距離排的。要自己調，按「調整順序」')}catch(err){toast(err.message)}finally{busy(false);if(view.name==='trip')soRender()}}
Object.assign(ACT,{
  trGo(){go('trip')},trPick(){go('tpick')},trOut,trOrd(){go('ord','trip')},
  trGeo(b){const s=trAll().find(s=>s.id===b.dataset.id),x=s&&trFix(s);if(x)stTo(x,'info','#stgeo')},
  /* 點地點＝到那一臺的會勘頁。一站有好幾臺的先問是哪一臺 */
  async trSee(b){const s=trAll().find(s=>s.id===b.dataset.id);if(!s)return;const N=RADIO.names(s.X),id=s.X.length<2?s.id:await choose(s.n,`這裡有 ${s.X.length} 臺，要看哪一臺？`,s.X.map(x=>[x.id,`${N.get(x.id)}${ISS.looked(x)?'':'（還沒會勘）'}`,''])),x=id&&radio.st.find(q=>q.id===id);if(x)stTo(x,'sv')},
  tpPick(b){tpSave((S,on)=>{const s=S.find(s=>s.id===b.dataset.id);if(s)tpPut(on,s,!TRIP.has(s,'pick',on))})},tpAll(){tpSave((S,on)=>{for(const s of tpList(S))tpPut(on,s,true)})},tpNone(){tpSave((S,on)=>on.clear())},tpDone(){go('trip')}});
FLD.push((e,t)=>{const d=t.dataset;if(!d.tr&&!d.tp)return false;if(e.type!=='change')return true;const v=t.value;
  if(d.tp){TP[d.tp]=v;soRender()}else if(d.tr==='app'){trSave({app:v});soRender()}
  else if(d.tr==='w'){trSave({w:v});if(v==='pick'&&!trOpt().ids.length)go('tpick');else soRender()}
  else if(v==='me')trMe();
  else{/* 第一次「自己排」：從現在看到的順序開始排 */trSave(v==='own'?{o:v,own:trIds(trNow())}:{o:v});soRender()}return true});
/* 路線是這支手機自己排的，匯入備份不要換掉 */
{const {home,keep}=RX;RX.home=()=>{const a=home();return a.length?[...a,'<button class="b" data-act="trGo">🧭 會勘路線</button>']:a};RX.keep=(o,n)=>({...keep(o,n),...(o.trip?{trip:o.trip}:{})})}
