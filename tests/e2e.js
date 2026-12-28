#!/usr/bin/env node
/* 丈量大師 瀏覽器測試（Playwright）：舊資料相容與退版、開庫被擋、無線電固定臺設備清冊、備份還原、門窗回歸、照片編輯與案場複製、照片畫質與座標、照片勾選分類、貼文字匯入、平面圖分頁的匯入與刪除、搬家、離線快取、車裝臺、站臺、拍的照片存到相簿、照片移到別項別臺、船臺、問題彙整、每種設備一次加多張照片、地點名稱與排序、勾選匯出報告、勾選備份、連續拍照、照片轉正、選照片（照片晚幾秒才到）、匯入掃描檔、報告都在 10 MB 以內、整理資料（重複、沒填、用詞、移到船臺、合併與修改問題）。
 * 用法：node tests/e2e.js
 *   需要 playwright（require('playwright') 找得到）與 Chromium；git 找得到 v8（49ce210）時才跑退版測試。
 *   環境變數：JSPDF=jspdf.umd.min.js 的本機路徑（沒給就跳過 PDF 測試，因為 CDN 可能連不到）
 *            SHOTS=資料夾（給了就存 iPhone 尺寸截圖，淺色＋深色）
 *            ONLY=段落編號（例：ONLY=1,7），只跑這幾段（第 4 段接在第 3 段裡）；各段互不相干，可以同時開幾個程序分頭跑（4 核心最多約 9 個，再多會太慢而誤判）
 *            OLD_REF=舊版 commit（預設 49ce210，v8：加入無線電模組前的最後一版）
 * 為什麼自己起伺服器：要能在同一個網址切換「新版／舊版」HTML，才測得到退版後舊資料還在。 */
'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),os=require('os'),{execFileSync}=require('child_process');
const {chromium}=require('playwright'),EX=require('./exif.js'),SC=require('./scan.js'),RAD=require('../tools/build-radio.js').build();
const ROOT=path.join(__dirname,'..');
const OLD_REF=process.env.OLD_REF||'49ce210',V20='3c91e65'/* 無線電還在丈量大師裡的最後一版 */,JSPDF=process.env.JSPDF||'',SHOTS=process.env.SHOTS||'';
const ONLY=(process.env.ONLY||'').split(',').filter(Boolean),want=n=>!ONLY.length||ONLY.includes(String(n));
let pass=0,fail=0;const ok=(c,msg)=>{if(c)pass++;else{fail++;console.error('✗ '+msg)}};
const skip=msg=>console.log('－ 略過：'+msg);

/* 靜態伺服器：oldHtml 有值時 / 與 /index.html 回舊版，其餘檔案照舊；/radio/ 是「無線電大師」（和正式網站一樣放在同一個網域底下） */
let oldHtml=null;
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.json':'application/json'};
const handler=(req,res)=>{let u=decodeURIComponent(new URL(req.url,'http://x').pathname);if(u==='/')u='/index.html';
  if(oldHtml&&u==='/index.html'){res.writeHead(200,{'content-type':MIME['.html'],'cache-control':'no-store'});return res.end(oldHtml)}
  const rad=u.match(/^\/radio\/([^/]*)$/);if(rad){const n=rad[1]||'index.html',d=RAD[n];res.writeHead(d?200:404,{'content-type':MIME[path.extname(n)]||'application/octet-stream','cache-control':'no-store'});return res.end(d)}
  const f=path.join(ROOT,path.normalize(u).replace(/^(\.\.[/\\])+/,''));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(res)},server=http.createServer(handler);

/* 每個測試一個乾淨的瀏覽器環境；CDN 改走本機檔或直接擋掉（測試環境常常連不到外網） */
async function newCtx(browser,opt={}){const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true,viewport:{width:390,height:844},...opt});
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());
  await ctx.route(/cdnjs\.cloudflare\.com/,r=>{const u=r.request().url();if(JSPDF&&/jspdf/.test(u))return r.fulfill({path:JSPDF,contentType:'text/javascript'});return r.abort()});
  return ctx}
const errs=[];
async function open(ctx,url){const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(String(e&&e.message||e)));pg.on('dialog',d=>{errs.push('跳出對話框：'+d.message());d.dismiss()});
  await pg.goto(url);await pg.waitForSelector('main');return pg}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const toast=pg=>pg.$eval('#toast',e=>e.textContent);
/* 一直按「返回」，回到首頁 */
const home=async pg=>{for(let i=0;i<8&&!(await pg.$('[data-act="logo"]'))&&await pg.$('.back');i++){await pg.click('.back');await sleep(40)}};
/* 關掉 App 重開。現在會回到上次那一頁，要從首頁開始的測試再按返回回去 */
const reopen=async pg=>{await pg.reload();await pg.waitForSelector('main');await home(pg)};
/* 直接讀 IndexedDB 的 kv（主程式包在 IIFE 裡拿不到變數；存檔有 350 ms 延遲，讀之前先等）。兩個 App 各有自己的資料庫 */
const kv=(pg,prefix='')=>pg.evaluate(p=>new Promise((res,rej)=>{const r=indexedDB.open(location.pathname.startsWith('/radio/')?'mw-radio':'mw-measure',1);r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{const db=r.result,out={},q=db.transaction('kv').objectStore('kv').openCursor();q.onsuccess=()=>{const c=q.result;if(c){if(String(c.key).startsWith(p))out[c.key]=c.value;c.continue()}else{db.close();res(out)}}}}),prefix);
/* 直接寫進 kv（做出「以前就有的資料」） */
const put=(pg,o)=>pg.evaluate(o=>new Promise((res,rej)=>{const r=indexedDB.open(location.pathname.startsWith('/radio/')?'mw-radio':'mw-measure',1);r.onsuccess=()=>{const tx=r.result.transaction('kv','readwrite');for(const [k,v] of Object.entries(o))tx.objectStore('kv').put(v,k);tx.oncomplete=()=>{r.result.close();res()};tx.onerror=()=>rej(tx.error)}}),o);
async function download(pg,click,o){const [d]=await Promise.all([pg.waitForEvent('download',o),click()]);return {name:d.suggestedFilename(),buf:fs.readFileSync(await d.path())}}
/* 改欄位並觸發 change（模擬離開欄位） */
async function setField(pg,sel,v){await pg.fill(sel,String(v));await pg.$eval(sel,e=>e.dispatchEvent(new Event('change',{bubbles:true})))}
/* 丈量大師裡還沒搬走的固定臺：入口藏在標題，2.5 秒內連點 5 下才打開／關閉 */
async function radioOn(pg){for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');await pg.waitForSelector('[data-act="homeMode"]')}
/* 固定臺頁的三個分頁：info 設備資料（預設）、sv 會勘、plan 平面圖 */
const stTab=(pg,v)=>pg.click(`[data-act="stTab"][data-v="${v}"]`);
/* 一張真的看得出內容的測試照片：左半是 4 像素寬的黑白直條（測馬賽克有沒有真的打散），右半灰色 */
function photoPNG(w,h){const zlib=require('zlib'),raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=x<w/2?((x>>2)&1?255:0):150,o=y*(w*3+1)+1+x*3;raw[o]=raw[o+1]=raw[o+2]=v}
  const crc=b=>{let c=~0;for(const v of b){c^=v;for(let k=0;k<8;k++)c=c&1?c>>>1^0xEDB88320:c>>>1}return ~c>>>0},ck=(t,d)=>{const b=Buffer.concat([Buffer.from(t),d]),l=Buffer.alloc(4),e=Buffer.alloc(4);l.writeUInt32BE(d.length);e.writeUInt32BE(crc(b));return Buffer.concat([l,b,e])};
  const I=Buffer.alloc(13);I.writeUInt32BE(w,0);I.writeUInt32BE(h,4);I[8]=8;I[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ck('IHDR',I),ck('IDAT',zlib.deflateSync(raw)),ck('IEND',Buffer.alloc(0))])}
/* 一張 JPEG：相機拍的（交給網頁時叫 image.jpg、沒有 EXIF），或相簿裡選的（有拍攝日期） */
const jpgOf=async(pg,w,h,n=0)=>Buffer.from(await pg.evaluate(([w,h,n])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=`hsl(${n*47},60%,45%)`;x.fillRect(0,0,w,h);x.fillStyle='#fff';for(let i=0;i<w;i+=40)x.fillRect(i,(i*7+n*90)%h,20,60);return c.toDataURL('image/jpeg',.9).split(',')[1]},[w,h,n]),'base64');
const camF=buffer=>({name:'image.jpg',mimeType:'image/jpeg',buffer}),libF=(buffer,n=1)=>({name:`IMG_${n}.jpeg`,mimeType:'image/jpeg',buffer:EX.into(buffer,{date:'2026:12:20 10:00:00'})});
/* 假的分享視窗：記下送了什麼。__sh＝這次要怎麼回應：ok 選了儲存、abort 關掉視窗、late 不認剛才那一下、busy 上一次沒關好 */
const fakeShare=ctx=>ctx.addInitScript(()=>{window.__sent=[];window.__sh='ok';navigator.canShare=o=>!!(o&&o.files&&o.files.length);navigator.share=async o=>{const m=window.__sh,E=(n,t)=>{throw new DOMException(t,n)};if(m==='abort')E('AbortError','closed');if(m==='busy')E('InvalidStateError','busy');if(m==='late'){window.__sh='ok';E('NotAllowedError','no user gesture')}
  const T=await Promise.all(o.files.map(f=>f.arrayBuffer()));window.__sent.push({keys:Object.keys(o).join(),names:o.files.map(f=>f.name),types:o.files.map(f=>f.type),sizes:T.map(b=>b.byteLength)})}});
/* 假鏡頭：畫面固定是一張直的圖（1440×1920），左上紅、右上白、左下黑，看得出照片有沒有轉正。
 * rot＝手機交出來的正式照片歪幾度、black＝交出全黑的、bad＝拍不出來、wait＝拍一張要幾毫秒、err＝打不開的原因 */
const lens=o=>{window.__cam={open:0,stop:0,shots:0,...o};
  const scene=(W,H,rot)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),w=rot%180?H:W,h=rot%180?W:H;x.translate(W/2,H/2);x.rotate(rot*Math.PI/180);x.translate(-w/2,-h/2);x.fillStyle='#9ab';x.fillRect(0,0,w,h);x.fillStyle='#d22';x.fillRect(0,0,w*.45,h*.3);x.fillStyle='#fff';x.fillRect(w*.6,h*.05,w*.3,h*.2);x.fillStyle='#113';x.fillRect(w*.1,h*.75,w*.7,h*.2);return c};
  MediaDevices.prototype.getUserMedia=async()=>{const M=window.__cam;if(M.err)throw Object.assign(new Error('x'),{name:M.err});M.open++;const c=scene(1440,1920,0),x=c.getContext('2d'),s=c.captureStream(20),t=s.getVideoTracks()[0],end=t.stop.bind(t);let n=0;const im=setInterval(()=>{x.fillStyle=`rgb(${n++%255},0,0)`;x.fillRect(0,0,4,4)},40);
    t.stop=()=>{if(!t.off){t.off=1;M.stop++;clearInterval(im)}end()};M.t=t;return s};
  window.ImageCapture=class{takePhoto(){}};ImageCapture.prototype.takePhoto=async()=>{const M=window.__cam;M.shots++;await new Promise(r=>setTimeout(r,M.wait||60));if(M.bad)throw new Error('no');/* 真的 iPhone 是 3024×4032；這裡用小一點的，電腦很忙時才不會超過 App 等照片的 4 秒 */const c=M.black?Object.assign(document.createElement('canvas'),{width:1800,height:2400}):M.rot%180?scene(2400,1800,M.rot):scene(1800,2400,M.rot||0);return new Promise(r=>c.toBlob(r,'image/jpeg',.8))}};
/* 一支有相機的手機。mo＝iPhone 問「動作與方向」時的回答（給了就當成 iPhone），__ask 記下先問哪一個 */
async function phone(browser,url,o={},mo=''){const ctx=await newCtx(browser,{hasTouch:true,isMobile:true,...(mo?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'}:{})});await ctx.addInitScript(lens,o);
  if(mo)await ctx.addInitScript(a=>{window.__ask=[];window.__mo=a;DeviceMotionEvent.requestPermission=async()=>{window.__ask.push('動作');await new Promise(r=>setTimeout(r,100));return window.__mo};const g=MediaDevices.prototype.getUserMedia;MediaDevices.prototype.getUserMedia=()=>{window.__ask.push('相機');return g()}},mo);
  const pg=await open(ctx,url);pg.setDefaultTimeout(8000);
  return {ctx,pg,ready:()=>pg.waitForSelector('.cam-go:not([disabled])'),shot:async()=>{await pg.tap('[data-cm="shot"]');await pg.waitForFunction(()=>!document.querySelector('.cam-go.wait'))},opt:()=>pg.innerText('.cam-opt'),end:async()=>{await pg.tap('[data-cm="end"]');await pg.waitForSelector('.cam',{state:'detached'});await sleep(450)},
    /* 新增一臺設備，停在會勘清單 */sv:async()=>{await pg.tap('[data-act="newStation"]');await pg.waitForSelector('[data-rs="code"]');await pg.tap('[data-act="stTab"][data-v="sv"]');await pg.waitForSelector('.svq [data-cam="*"]')},
    /* 手機怎麼拿：0 直的、-1 頭朝左、1 頭朝右（iPhone 的正負號相反） */hold:async d=>{await pg.evaluate(([d,s])=>dispatchEvent(new DeviceMotionEvent('devicemotion',{accelerationIncludingGravity:{x:-9.8*d*s,y:d?0:9.8*s,z:0}})),[d,mo?-1:1]);await sleep(50)},
    last:async()=>{const D=await kv(pg),p=(D.projects||[]).find(q=>q.photos.length)||{photos:[]},id=p.photos[p.photos.length-1];return {D,p,id,t:id?await facing(pg,D['photo:'+id]):''}}}}
/* 照片左上、右上、左下是什麼顏色，和大小 */
const facing=(pg,src)=>pg.evaluate(async src=>{const i=new Image();i.src=src;await i.decode();const c=document.createElement('canvas'),W=c.width=i.naturalWidth,H=c.height=i.naturalHeight,x=c.getContext('2d');x.drawImage(i,0,0);const p=(u,v)=>{const q=x.getImageData(W*u|0,H*v|0,1,1).data;return q[0]>180&&q[1]<80?'紅':q[0]>225&&q[1]>225?'白':q[0]<60&&q[2]<100?'黑':'灰'};return p(.15,.15)+p(.8,.15)+p(.15,.85)+` ${W}x${H}`},src);
/* 等照片編輯器把照片讀進來 */
const peReady=pg=>pg.waitForSelector('.pe [data-e="share"]:not(:disabled)');
/* 照片在編輯器裡的範圍 [x,y,w,h]：畫布蓋滿中間整塊、照片以外是透明的，所以直接從畫布內容量，不靠程式自己說的位置 */
const peRect=pg=>pg.$eval('.pe canvas',c=>{const W=c.width,H=c.height,d=c.getContext('2d').getImageData(0,0,W,H).data,r=c.getBoundingClientRect(),s=r.width/W,on=(x,y)=>d[(y*W+x)*4+3]>0;
  const col=x=>{for(let y=0;y<H;y+=2)if(on(x,y))return true},row=y=>{for(let x=0;x<W;x+=2)if(on(x,y))return true};let a=0,b=W-1,t=0,e=H-1;while(a<b&&!col(a))a++;while(b>a&&!col(b))b--;while(t<e&&!row(t))t++;while(e>t&&!row(e))e--;return [r.x+a*s,r.y+t*s,(b-a+1)*s,(e-t+1)*s]});
/* 刪除要確認兩次；新視窗 0.45 秒內不收點擊（防連點），所以要等一下 */
async function kill2(pg){await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.sheet .kill');await sleep(480);await pg.click('.sheet .kill')}
/* 照片上某個範圍的平均色差（相鄰像素），用來看細節還在不在 */
const detail=(pg,src,[x,y,w,h])=>pg.evaluate(async([src,x,y,w,h])=>{const i=new Image();i.src=src;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const d=g.getImageData(x,y,w,h).data;let s=0,n=0;for(let k=4;k<d.length;k+=4){s+=Math.abs(d[k]-d[k-4]);n++}return s/n},[src,x,y,w,h]);
/* 合成場景檔：5×4 m（中心線）、牆厚 12 cm，北牆一樘門（只剩過梁）、東牆一樘窗（窗台＋過梁） */
function demoScene(){const T=0.12,H=2.4,wb=(x1,z1,x2,z2,y0,y1)=>{const L=Math.hypot(x2-x1,z2-z1),u=[(x2-x1)/L,(z2-z1)/L],n=[-u[1],u[0]],p=(x,z,y,k)=>[x-n[0]*T/2+n[0]*T*k,y,z-n[1]*T/2+n[1]*T*k];
    return {material:'wall',vertices:[p(x1,z1,y0,0),p(x2,z2,y0,0),p(x2,z2,y1,0),p(x1,z1,y1,0),p(x1,z1,y0,1),p(x2,z2,y0,1),p(x2,z2,y1,1),p(x1,z1,y1,1)]}};
  return {schema:'openplan3d-render-scene',meshes:[wb(0,0,1,0,0,H),wb(1,0,1.9,0,2,H),wb(1.9,0,5,0,0,H),wb(5,0,5,1.5,0,H),wb(5,1.5,5,3,0,0.9),wb(5,1.5,5,3,2.1,H),wb(5,3,5,4,0,H),wb(5,4,0,4,0,H),wb(0,4,0,0,0,H),
    {material:'floor',vertices:[[0,0,0],[5,0,0],[5,0,4],[0,0,4]]}]}}
/* 讓資料庫寫不進去（手機空間滿了）；重試的等待縮短成十分之一，測試才不用等 */
const jam=(pg,on)=>pg.evaluate(on=>{const P=IDBDatabase.prototype;P.__t=P.__t||P.transaction;window.__st=window.__st||window.setTimeout;P.transaction=on?function(s,m){if(m==='readwrite')throw new Error('full');return P.__t.apply(this,arguments)}:P.__t;window.setTimeout=on?(f,ms,...a)=>window.__st(f,ms/10,...a):window.__st},on);
/* 無線電大師的純邏輯：直接做出完整的設備資料，不用每一臺都在畫面上慢慢填。單位都是虛構的 */
const RQ=new Function(['index.html',...['kit.js','mob.js','car.js','boat.js','site.js','issue.js','list.js'].map(f=>'radio/'+f)].map(f=>fs.readFileSync(path.join(ROOT,f),'utf8').match(/\/\*@@PURE-START[\s\S]*?\*\/([\s\S]*?)\/\*@@PURE-END\*\//)[1]).join('\n')+'\nreturn RADIO')();
const demoList=()=>{const b=(id,kind,code,unit,f)=>{const x=RQ.blank(id,'2026-12-10T00:00:00.000Z',kind);x.code=code;x.unit={br:unit[0],grp:unit[1],post:unit[2]};f&&f(x);return x},A='甲山分署';return [
  b('f1','fixed','T-001',[A,'第八隊','乙水安檢所'],x=>{x.sv.host='機櫃內';x.sv.feed='重拉';x.sv.date='2026-12-18';x.updated='2026-12-19T01:00:00.000Z'}),b('f2','fixed','T-002',[A,'第八隊','丙角安檢所'],x=>{x.sv.date='2026-12-20';x.updated='2026-12-20T01:00:00.000Z'}),
  b('f3','fixed','T-003',[A,'第九隊',''],x=>{x.updated='2026-12-15T01:00:00.000Z'}),b('f4','fixed','T-004',[A,'丁海巡防區',''],x=>{x.sv.pwr='目前延長線'}),b('f5','fixed','T-005',[A,'勤務中心','']),b('f6','fixed','T-006',[A,'第十隊','值班桌'],x=>{x.sv.date='2026-12-01'}),
  b('f7','fixed','T-010',[A,'第九隊','戊灣安檢所']),b('f8','fixed','T-011',[A,'第九隊','戊灣安檢所']),b('f9','fixed','T-012',['','','']),
  b('c1','car','T-C01',[A,'第八隊',''],x=>{x.car.type='sedan';x.car.plate='KAA-0001'}),b('c2','car','T-C02',[A,'第九隊',''],x=>{x.car.type='pickup'}),b('b1','boat','T-B01',[A,'第三海隊',''],x=>{x.boat.type='cab';x.boat.no='甲船一號'})]};
/* 放進資料庫再重新整理。ph＝{設備 id: [照片 id…]} */
async function demoIn(pg,ph={},more={}){const o={},D={};for(const L of Object.values(ph))for(const id of L)D['photo:'+id]='data:image/jpeg;base64,'+(await jpgOf(pg,900,600,Object.keys(D).length)).toString('base64');
  o.projects=Object.entries(ph).map(([id,photos])=>({id:'p-'+id,name:'',radio:id,items:[],photos,pt:{[photos[0]]:RQ.stepsOf(demoList().find(x=>x.id===id))[0].k},created:'2026-12-18T00:00:00.000Z',updated:'2026-12-18T00:00:00.000Z'}));
  await put(pg,{...Object.fromEntries(demoList().map(x=>['radio:st:'+x.id,x])),...D,...o,...more});await reopen(pg);}
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQKADxFP8F5DU6vAAAAAElFTkSuQmCC','base64');

async function main(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));/* 用 localhost：App 只在 https 或 localhost 才當成可安裝的 PWA（才會顯示「請從主畫面開啟」） */
  const URL0=`http://localhost:${server.address().port}/`,URLR=URL0+'radio/';/* 丈量大師、無線電大師 */
  /* 系統沒設 UTF-8 語系時，Chromium 會把中文下載檔名換成 "download"，檢查不到檔名 */
  /* 連續拍照（第 23 段）要先「允許使用相機」；真正的畫面由 lens() 產生 */
  const browser=await chromium.launch({env:{...process.env,LANG:process.env.LANG||'C.UTF-8'},args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  let old=null;try{old=execFileSync('git',['show',OLD_REF+':index.html'],{cwd:ROOT,maxBuffer:64<<20}).toString()}catch(e){}

  // ===== 1. 舊資料相容與退版 =====
  if(!want(1));else if(!old)skip(`找不到舊版 ${OLD_REF}（沒有 git 或歷史不完整），不跑相容與退版測試`);else{
    const ctx=await newCtx(browser);oldHtml=old;let pg=await open(ctx,URL0);
    await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','王先生');await pg.setInputFiles('#photoIn',{name:'a.png',mimeType:'image/png',buffer:PNG});
    await pg.waitForSelector('.ph img');await pg.click('[data-act="addItem"][data-t="slide"]');await sleep(600);
    const before=await kv(pg);ok(before.projects&&before.projects.length===1&&Object.keys(before).some(k=>k.startsWith('photo:')),'舊版建立了案場與照片');
    oldHtml=null;await reopen(pg);await sleep(300);
    ok(await pg.isVisible('text=王先生'),'新版開舊資料：案場還在');
    const after=await kv(pg);
    ok(JSON.stringify(after.projects)===JSON.stringify(before.projects),'新版開舊資料：projects 一個字都沒變');
    ok(Object.keys(before).filter(k=>k.startsWith('photo:')).every(k=>after[k]===before[k]),'新版開舊資料：照片完全一樣');
    ok(Object.keys(before.settings||{}).every(k=>JSON.stringify(after.settings&&after.settings[k])===JSON.stringify(before.settings[k])),'新版開舊資料：原有設定不變');
    /* 以前在丈量大師裡建的固定臺（v9～v20）：還沒搬走之前照樣要看得到 */
    await put(pg,{'radio:st:old1':{id:'old1',v:1,code:'APX6500-001',kind:'fixed',model:'Motorola APX 6500',unit:{br:'甲分署',grp:'',post:'甲山'},created:'2026-12-20T00:00:00.000Z',updated:'2026-12-20T00:00:00.000Z'}});await reopen(pg);
    ok(!(await pg.$('[data-act="homeMode"]')),'有固定臺也一樣：沒點標題 5 下看不到');await radioOn(pg);await sleep(450);
    ok(await pg.isVisible('[data-act="openStation"]:has-text("APX6500-001")')&&!!(await pg.$('[data-act="rMove"]')),'丈量大師裡還沒搬走的固定臺：看得到，上面有搬家的步驟');
    oldHtml=old;await reopen(pg);await sleep(300);
    ok(await pg.isVisible('text=王先生')&&!(await pg.isVisible('text=這個瀏覽器無法儲存資料')),'退回舊版：門窗資料照常、資料庫正常開啟');
    await pg.click('[data-act="openProject"]');await pg.fill('[data-pf="name"]','王先生（退版後改）');await sleep(600);
    ok(Object.keys(await kv(pg,'radio:st:')).length===1,'退回舊版並存檔：固定臺資料沒被刪');
    oldHtml=null;await reopen(pg);
    ok(await pg.isVisible('[data-act="openStation"]'),'再回新版：固定臺還在');
    await ctx.close()}

  // ===== 2. 開庫被擋：等不到就改用記憶體，之後就算開好也不接上（不可用空資料蓋掉真資料） =====
  if(want(2)){const ctx=await newCtx(browser);let pg=await open(ctx,URL0);await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','真資料');await sleep(600);
    await ctx.addInitScript(()=>{if(!location.search.includes('fakeblock'))return;const real=indexedDB.open.bind(indexedDB);
      indexedDB.open=function(n,v){if(n!=='mw-measure')return real(n,v);const q={};setTimeout(()=>q.onblocked&&q.onblocked(),10);
        setTimeout(()=>{const r=real(n,v);r.onsuccess=()=>{q.result=r.result;q.onsuccess&&q.onsuccess();window.__lateClosed=()=>{try{r.result.transaction('kv');return false}catch(e){return true}}}},10600);return q}});
    const p2=await open(ctx,URL0+'?fakeblock');
    ok(/關閉其他開著的丈量大師頁面/.test(await toast(p2)),'被擋時請使用者關閉其他頁面');
    await p2.waitForSelector('text=這個瀏覽器無法儲存資料',{timeout:15000});ok(true,'等 10 秒仍被擋：改用記憶體並明確警告');
    await sleep(1200);ok(await p2.evaluate(()=>window.__lateClosed&&window.__lateClosed()),'之後才開好的連線被關掉、不接上');
    await p2.click('[data-act="newProject"]');await p2.fill('[data-pf="name"]','記憶體裡的');await sleep(700);await p2.close();
    const d=await kv(pg);ok(d.projects&&d.projects.length===1&&d.projects[0].name==='真資料','真資料沒有被記憶體模式覆蓋');
    await ctx.close()}

  // ===== 3. 固定臺設備清冊 =====
  if(want(3)){const ctx=await newCtx(browser);let pg=await open(ctx,URLR);
    ok(await pg.title()==='無線電大師'&&/無線電大師/.test(await pg.innerText('.title'))&&!(await pg.$('[data-act="newProject"]')),'新網址打開就是無線電大師，沒有門窗案場');
    ok(await pg.isVisible('text=從「丈量大師」把資料搬過來'),'第一次打開：說明怎麼把舊資料搬過來');
    ok(await pg.isVisible('text=請從主畫面開啟'),'用瀏覽器分頁開：顯示加入主畫面警告');
    ok(await pg.isVisible('text=還沒有固定臺'),'空清單說明');
    await pg.click('[data-act="newStation"]');ok(await pg.$$eval('.tabs [role="tab"]',e=>e.map(x=>x.dataset.v+(x.classList.contains('on')?'*':'')).join())==='info*,sv,plan','分頁由左到右：設備資料、會勘、平面圖，打開就是設備資料');
    await pg.click('.b[data-act="stTab"][data-v="sv"]');ok(await pg.isVisible('text=會勘 0/7')&&await pg.$$eval('[data-svr]',e=>e.length)===7,'按「下一步：會勘」：清單 7 列');await pg.click('.svunit');
    ok(await pg.inputValue('[data-rs="code"]')==='APX6500-001'&&await pg.inputValue('[data-rs="model"]')==='Motorola APX 6500','新設備：自動編號、預設型號');
    ok(await pg.inputValue('[data-rs="bat.vNom"]')===''&&await pg.inputValue('[data-rs="bat.ah"]')==='','新設備不預填任何數值');
    await setField(pg,'[data-rs="unit.br"]','甲分署');await setField(pg,'[data-rs="unit.grp"]','一隊');await setField(pg,'[data-rs="unit.post"]','A安檢所');
    await setField(pg,'[data-rs="sn"]','SN-001');await pg.click('summary:has-text("電源供應器")');
    await setField(pg,'[data-rs="bat.vNom"]','十二');ok(/數字/.test(await toast(pg))&&await pg.inputValue('[data-rs="bat.vNom"]')==='','電壓打錯：提醒並還原');
    await setField(pg,'[data-rs="bat.vNom"]','12');await setField(pg,'[data-rs="bat.ah"]','１００');
    const y=new Date().getFullYear()-2;await setField(pg,'[data-rs="bat.installed"]',`${y}-01-01`);
    ok(await pg.isVisible('text=/已使用 \\d+ 年/'),'電瓶使用年限自動計算');
    await pg.click('summary:has-text("核定頻率")');await pg.click('[data-act="rfAdd"]');await setField(pg,'[data-rq="0"][data-k="mhz"]','156.8');await pg.fill('[data-rq="0"][data-k="use"]','主頻');
    await setField(pg,'[data-rq="0"][data-k="mhz"]','abc');ok(/頻率/.test(await toast(pg))&&await pg.inputValue('[data-rq="0"][data-k="mhz"]')==='156.8','頻率打錯：提醒並還原');
    await sleep(600);let st=Object.values(await kv(pg,'radio:st:'))[0];
    ok(st&&st.unit.post==='A安檢所'&&st.bat.vNom===12&&st.bat.ah===100&&st.freqs[0].mhz===156.8&&st.freqs[0].use==='主頻','設備資料寫進資料庫（全形數字也收）');
    await home(pg);ok(await pg.isVisible('h2:has-text("甲分署 › 一隊")'),'清單依分署 › 岸巡隊分組');
    await pg.click('[data-act="newStation"]');ok((await Promise.all(['code','unit.br','unit.grp','unit.post'].map(k=>pg.inputValue(`[data-rs="${k}"]`)))).join()==='APX6500-002,甲分署,一隊,'&&await pg.innerText('.title')==='一隊','第二臺：編號 +1、分署和隊沿用；安檢所空著等使用者填，不會先掛別的地點的名稱');
    const same=()=>pg.selectOption('[data-su]',{label:'甲分署 › 一隊 › A安檢所'});await same();ok(!(await pg.$('[data-rs="unit.post"]'))&&await pg.innerText('.title')==='A安檢所（APX6500-002）','同一個地點：從選單選，不用再打');await stTab(pg,'sv');ok(/甲分署.*A安檢所/.test(await pg.innerText('.svunit')),'會勘頁上方看得到單位');await stTab(pg,'info');
    await setField(pg,'[data-rs="code"]','ａｐｘ6500－001');ok(/已經有了/.test(await toast(pg))&&await pg.inputValue('[data-rs="code"]')==='APX6500-002','重複編號（全形小寫也算）被擋下並還原');
    await setField(pg,'[data-rs="code"]','');ok(/不能空白/.test(await toast(pg)),'編號不能空白');
    await setField(pg,'[data-rs="sn"]','sn-001');ok(/序號和「A安檢所（APX6500-001）」相同/.test(await toast(pg)),'序號重複只提醒，說得出是哪裡的哪一臺：'+await toast(pg));
    await setField(pg,'[data-rs="code"]','<img src=x onerror=alert(1)>');await sleep(600);await home(pg);
    ok(await pg.isVisible('text=<img src=x onerror=alert(1)>'),'特殊字元原樣顯示、不會被當成程式執行');
    for(let i=0;i<3;i++){await pg.click('[data-act="newStation"]');await same();await home(pg)}
    await pg.fill('#rq','apx6500-001');ok(await pg.$$eval('[data-act="openStation"]',e=>e.length)===1,'搜尋設備編號（不分大小寫）');
    await pg.fill('#rq','sn-001');ok(await pg.$$eval('[data-act="openStation"]',e=>e.length)===2,'搜尋主機序號');await pg.fill('#rq','');
    await sleep(600);await reopen(pg);ok(await pg.$$eval('[data-act="openStation"]',e=>e.length)===5,'重開 App 後設備都還在、停在固定臺首頁');
    // 單位清單：新增、重複、改名（連設備一起改）、刪除
    await pg.click('[data-act="units"]');ok(await pg.$$eval('.urow',e=>e.length)===1,'設備頁逐格填單位：清單只有一筆完整的、沒有填一半的');
    await pg.fill('#u_br','乙分署');await pg.fill('#u_post','B安檢所');await pg.click('[data-act="unitAdd"]');
    ok(/已加入/.test(await toast(pg))&&await pg.isVisible('text=乙分署 › B安檢所・0 臺'),'新增單位');
    await pg.fill('#u_br','乙分署');await pg.fill('#u_post','B安檢所');await pg.click('[data-act="unitAdd"]');ok(/已經有了/.test(await toast(pg)),'重複單位擋下');
    await pg.click('.urow:has-text("A安檢所") [data-act="unitRen"]');await pg.fill('#rn_post','A安檢所（新）');await pg.click('.sheet [data-r="1"]');
    ok(/5 臺設備一起更新/.test(await toast(pg)),'單位改名：設備一起改（5 臺都在 A安檢所）');await sleep(600);
    ok(Object.values(await kv(pg,'radio:st:')).filter(x=>x.unit.post==='A安檢所（新）').length===5,'改名後設備資料已更新');
    ok(await pg.isDisabled('.urow:has-text("A安檢所（新）") [data-act="unitDel"]'),'有設備的單位不能刪');
    await pg.click('.urow:has-text("B安檢所") [data-act="unitDel"]');ok(!(await pg.isVisible('text=乙分署 › B安檢所')),'刪除沒用到的單位');
    // 刪除設備：確認兩次
    await home(pg);await pg.click('[data-act="openStation"]:has-text("APX6500-001")');await stTab(pg,'info');await pg.click('[data-act="stDel"]');
    await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.sheet .kill');await sleep(480);await pg.click('.sheet [data-r="0"]');ok(Object.values(await kv(pg,'radio:st:')).length===5&&await pg.isVisible('[data-act="stDel"]'),'刪除固定臺：第二次確認按取消就不刪、不用打字');
    await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(300);
    ok(Object.values(await kv(pg,'radio:st:')).length===4&&!(await pg.isVisible('[data-act="openStation"]:has-text("APX6500-001")')),'確認兩次後刪除，資料庫也刪掉');
    await pg.click('[data-act="newStation"]');await stTab(pg,'info');
    /* 單位選單：選「自己打」才出現三個格子；選清單上的就直接存 */
    await pg.selectOption('[data-su]','own');await setField(pg,'[data-rs="unit.post"]','C安檢所');await sleep(400);
    await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(300);
    await pg.click('[data-act="units"]');ok(await pg.isVisible('text=甲分署 › 一隊 › C安檢所・0 臺'),'刪掉某單位的最後一臺：單位仍留在清單');await home(pg);
    if(SHOTS){fs.mkdirSync(SHOTS,{recursive:true});for(const cs of ['light','dark']){const c2=await newCtx(browser,{colorScheme:cs});const p=await c2.newPage();await p.goto(URLR);
      await p.evaluate(d=>new Promise(r=>{const q=indexedDB.open('mw-radio',1);q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');for(const [k,v] of d)tx.objectStore('kv').put(v,k);tx.oncomplete=r}}),Object.entries(await kv(pg)));
      await reopen(p);await p.screenshot({path:path.join(SHOTS,`radio-home-${cs}.png`),fullPage:true});
      await p.click('[data-act="openStation"]');await p.screenshot({path:path.join(SHOTS,`station-${cs}.png`),fullPage:true});
      await home(p);await p.click('[data-act="units"]');await p.screenshot({path:path.join(SHOTS,`units-${cs}.png`),fullPage:true});await c2.close()}}
    // ===== 4. 備份還原（v3 含固定臺）=====
    await pg.click('[data-act="settings"]');ok(await pg.isVisible('text=4 臺固定臺'),'設定頁顯示固定臺數量');
    const bk=await download(pg,()=>pg.click('main [data-act="backupAll"]'));const B=JSON.parse(bk.buf.toString());
    ok(/無線電大師_全部備份/.test(bk.name)&&B.app==='mw-radio'&&B.v===3&&B.radio.stations.length===4&&B.radio.cfg.units.length>=1&&Array.isArray(B.projects),'全部備份含固定臺（v3）');
    await pg.evaluate(()=>new Promise(r=>{const q=indexedDB.open('mw-radio',1);q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').clear();tx.oncomplete=()=>{q.result.close();r()}}}));
    await reopen(pg);ok(await pg.isVisible('text=還沒有固定臺'),'清空後沒有設備');
    await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:bk.buf});await sleep(300);
    ok(/已匯入：新增 4、更新 0 臺/.test(await toast(pg)),'還原：固定臺 4 臺');
    const back=await kv(pg,'radio:');ok(Object.keys(back).filter(k=>k.startsWith('radio:st:')).length===4&&JSON.stringify(B.radio.stations.map(x=>x.id).sort())===JSON.stringify(Object.values(back).filter(x=>x.code).map(x=>x.id).sort()),'還原後設備逐筆一致');
    await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:bk.buf});await sleep(300);
    ok(/新增 0、更新 0 臺，4 臺手機上的比較新/.test(await toast(pg)),'同一份再匯入：不重複、不覆蓋');
    const evil={app:'mw-radio',v:3,projects:[],radio:{stations:[{id:'"><script>',code:'</b><img src=x onerror=alert(2)>',bat:{vNom:'1e999'},freqs:'x'},{id:'ok1',code:'APX6500-002'}],cfg:{units:[{br:'<svg onload=alert(3)>'}]}}};
    await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'e.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(evil))});await sleep(300);
    ok(/新增 2、更新 0 臺。⚠ 1 臺的設備編號和手機上的重複/.test(await toast(pg)),'惡意備份：清洗後匯入，並回報編號重複：'+await toast(pg));
    const ev=Object.values(await kv(pg,'radio:st:')).find(x=>/onerror/.test(x.code));
    ok(ev&&/^[A-Za-z0-9_-]{1,40}$/.test(ev.id)&&ev.bat.vNom===null&&Array.isArray(ev.freqs)&&!ev.freqs.length,'惡意備份：不合法的 id 換掉、超大數字與錯誤格式清成空白');
    await pg.click('[data-act="units"]');ok(await pg.isVisible('text=<svg onload=alert(3)>'),'惡意單位名稱在單位清單原樣顯示、不執行');await home(pg);
    await sleep(200);ok(await pg.isVisible('text=編號重複'),'匯入完回到固定臺首頁，清單標出重複編號');
    await ctx.close()}

  // ===== 5. 門窗回歸 =====
  if(want(5)){const ctx=await newCtx(browser);const pg=await open(ctx,URL0);
    ok(!(await pg.$('[data-act="homeMode"]'))&&await pg.isVisible('[data-act="newProject"]'),'預設只有門窗案場、看不到固定臺分頁');
    await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','李小姐');await pg.click('[data-act="addItem"][data-t="slide"]');
    await setField(pg,'[data-f="W"]','200');await setField(pg,'[data-f="H"]','150');await pg.click('.back');
    ok(await pg.isVisible('.tot b:has-text("32.7")'),'橫拉窗 200×150 cm = 32.7 才');
    const csv=await download(pg,()=>pg.click('[data-act="csv"]'));ok(/橫拉窗/.test(csv.buf.toString())&&/2000|200/.test(csv.buf.toString()),'CSV 匯出含項目');
    if(JSPDF){const pdf=await download(pg,()=>pg.click('[data-act="pdf"]'));ok(pdf.buf.slice(0,5).toString()==='%PDF-'&&pdf.buf.length>20000,'PDF 匯出')}else skip('沒有設定 JSPDF，不測 PDF');
    const one=await download(pg,()=>pg.click('[data-act="backupOne"]'));const O=JSON.parse(one.buf.toString());
    ok(O.projects.length===1&&O.radio===undefined&&O.settings===undefined&&/李小姐/.test(one.name),'單一案場備份不含固定臺與設定');
    const v2={app:'mw-measure',v:2,projects:[{id:'p_old',name:'舊備份案場',items:[]}]};
    await home(pg);await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(v2))});await sleep(300);
    ok(/新增 1 個/.test(await toast(pg))&&!/固定臺/.test(await toast(pg)),'舊格式（v2）備份照常匯入');
    /* 沒有固定臺資料的人：點 5 下只會看到新 App 的網址 */
    for(let i=0;i<4;i++)await pg.click('[data-act="logo"]');ok(!(await pg.$('.sheet')),'點 4 下沒有反應');await pg.click('[data-act="logo"]');
    ok(await pg.isVisible('.sheet >> text=xin7355-collab.github.io/shoe/radio/')&&!(await pg.$('[data-act="homeMode"]')),'點第 5 下：告訴使用者無線電大師的新網址，丈量大師裡不再開新的固定臺');await pg.click('.sheet [data-r="0"]');
    ok(await pg.isVisible('text=李小姐'),'關掉說明後案場還在');
    await ctx.close()}

  // ===== 6. 固定臺會勘：隱藏入口、會勘照片、掃描場景檔匯入、配線與材料、刪除連動 =====
  if(want(6)){const ctx=await newCtx(browser);const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    await pg.click('[data-act="newStation"]');await stTab(pg,'sv');ok(await pg.isVisible('text=會勘 0/7')&&!(await pg.isVisible('text=WiFi'))&&await pg.isVisible('[data-svr="bat"] b:text-is("電瓶")')&&await pg.isVisible('[data-svr="gnd"] b:text-is("接地系統")'),'會勘清單有電瓶、接地系統，沒有 WiFi');
    await pg.setInputFiles('#stPhotoIn',{name:'s.png',mimeType:'image/png',buffer:photoPNG(800,600)});await pg.waitForSelector('[data-act="stPhoto"] img[src^="data:image"]');
    await sleep(600);let D=await kv(pg);const sid=Object.values(D).find(x=>x&&x.code==='APX6500-001').id,sp=(D.projects||[]).find(p=>p.radio===sid);
    ok(sp&&sp.photos.length===1&&D['photo:'+sp.photos[0]],'會勘照片存在連結的會勘案場裡');
    /* 會勘照片點進去可以畫 */
    await pg.click('[data-act="stPhoto"]');await peReady(pg);await pg.click('.pe-tools [data-v="arrow"]');
    {const r=await peRect(pg);await pg.mouse.move(r[0]+r[2]*.2,r[1]+r[3]*.3);await pg.mouse.down();await pg.mouse.move(r[0]+r[2]*.7,r[1]+r[3]*.6,{steps:3});await pg.mouse.up()}
    await pg.click('[data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});{const E=await kv(pg),k=sp.photos[0];ok(E['pe:'+k]&&E['pe:'+k].m[0].t==='arrow'&&await pg.$eval('[data-act="stPhoto"] img',(e,x)=>e.src===x,E['photo:'+k]),'會勘照片可以點進去畫箭頭，存好回到固定臺頁、縮圖更新')}
    /* 會勘清單：用選的、照片掛在各自那一列、清單沒有的才自己打 */
    const pick=(k,v)=>pg.selectOption(`[data-svs="${k}"]`,v),prog=()=>pg.innerText('#svprog'),sv0=async()=>{await sleep(600);return Object.values(await kv(pg,'radio:st:'))[0].sv};
    await pick('sv.floors','4');await pick('sv.fh','3.2');ok(await pg.isVisible('text=12.8 m'),'樓層數 × 樓高 → 饋線垂直段 12.8 m');ok(await prog()==='0/7','只選樓層、還沒選路徑，不算做完');
    await pick('sv.ant',{index:1});ok(await prog()==='1/7'&&await pg.isVisible('[data-svr="ant"].ok'),'選了天線位置：那一列打勾、進度 1/7');
    await pick('sv.host','__own');ok(await pg.evaluate(()=>document.activeElement&&document.activeElement.dataset.rs==='sv.host'),'選「自己打」：輸入框出現、游標已經在裡面');await setField(pg,'[data-rs="sv.host"]','二樓值班臺旁');
    /* 離開輸入框的同時點下一列：那一下不能落空 */
    await pg.focus('[data-rs="sv.host"]');await pg.selectOption('[data-svs="sv.bat"]',{index:1});ok(await prog()==='3/7'&&(await sv0()).host==='二樓值班臺旁','自己打的也算完成並存檔');
    await pick('sv.bat','');ok(await prog()==='2/7'&&(await sv0()).bat==='','選回空白就取消那一項');
    await pg.setInputFiles('[data-stph="ant"]',{name:'a.png',mimeType:'image/png',buffer:photoPNG(600,400)});await pg.waitForSelector('[data-svr="ant"] img[src^="data:image"]');await sleep(500);
    {const q=(await kv(pg)).projects.find(p=>p.radio===sid);ok(q.photos.length===2&&JSON.stringify(q.pt)===JSON.stringify({[q.photos[1]]:'ant'})&&/1 張/.test(await pg.innerText('[data-svr="ant"] .svr-cam')),'在「天線」那列拍的照片掛在天線下面')}
    /* 先拍「其他」、後拍「天線」：編號照清單項目排，不是照拍的先後；編輯器裡的第幾張要和縮圖同一個號碼 */
    ok(await pg.innerText('[data-svr="ant"] .phn')==='1'&&await pg.innerText('.photos .phn')==='2','照片縮圖有編號，照清單項目排');
    await pg.click('[data-svr="ant"] [data-act="stPhoto"]');await pg.waitForSelector('.pe canvas');ok(/照片 1\/2[\s\S]*天線/.test(await pg.innerText('.pe-info')),'編輯器寫出第幾張、是哪一項');await pg.click('[data-e="pdel"]');await kill2(pg);await pg.waitForFunction(()=>!/2\/2|1\/2/.test(document.querySelector('.pe-info').innerText));await pg.click('[data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});await sleep(600);
    {const q=(await kv(pg)).projects.find(p=>p.radio===sid);ok(q.photos.length===1&&!Object.keys(q.pt||{}).length&&/拍照/.test(await pg.innerText('[data-svr="ant"] .svr-cam')),'刪掉那張照片：分類一起清掉')}
    await home(pg);ok(await pg.isVisible('text=會勘 2／7・照片 1'),'清單直接看得到做到哪裡');await pg.click('[data-act="openStation"]');
    /* 沒有掃描檔：填長寬就有一間房間，跟著提示放設備；做完再從現場丈量那頁改用掃描檔 */
    await stTab(pg,'plan');await pg.fill('#stW','5');await pg.fill('#stD','400');await pg.click('[data-act="stRect"]');ok(/請填/.test(await toast(pg))&&!(await pg.$('#fcan')),'長寬不合理：說明範圍，不建立');
    await pg.fill('#stW','500');await pg.click('[data-act="stRect"]');await pg.waitForSelector('#fcan svg');const pl0=async()=>{await sleep(500);return (await kv(pg)).projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor').p};
    {let q=await pl0();ok(q.FW===5000+2*q.ext&&q.FD===4000+2*q.ext&&q.survey&&q.survey.walls.length===4,'填室內長寬就建好一間（外框＝室內＋兩面牆厚），丈量資料留著可以改');
      const put=async(x,y)=>{const r=await pg.$eval('#fcan svg',(sv,[x,y])=>{const m=sv.getScreenCTM(),q=sv.createSVGPoint();q.x=x;q.y=y;const r=q.matrixTransform(m);return [r.x,r.y]},[x,y]);await pg.mouse.click(...r);await sleep(80)},dev=()=>pg.inputValue('[data-fdev]');
      ok(await dev()==='rhost','進來就是「放設備」，從主機開始');await put(1500,500);ok(await dev()==='rpanel','放好主機，自動換成控制面板');q=await pl0();ok(q.objs.length===1&&q.objs[0].k==='rhost'&&q.objs[0].y===q.ext+150&&q.objs[0].r===0,'主機自動靠牆');
      await put(1500,450);ok((await pl0()).objs.length===1&&await dev()==='rpanel','點到已經放好的主機是選它，不會多放一個');
      await pg.selectOption('[data-fdev]','rant');await put(3000,2500);ok((await pl0()).objs[1].k==='rant'&&await dev()==='rpanel','可以跳著放，放完回到還沒放的');
      for(const [x,y] of [[2500,450],[400,1500],[400,3000],[4000,3000]])await put(x,y);ok(await dev()==='rriser','剩最後一個');await put(4800,2000);ok(/都放好了/.test(await toast(pg))&&(await pl0()).objs.length===7&&!(await pg.$('[data-fdev]')),'7 個都放好就結束，提示接著配線');
      const c=await pg.$eval('#fbar',e=>e.getBoundingClientRect().bottom);await pg.click('[data-act="fTool"][data-v="route"]');const cy=()=>pg.$eval('#fcan',e=>e.getBoundingClientRect().top+scrollY),y0=await cy();await put(1500,1000);await put(4500,1000);
      const vb=await pg.$eval('[data-act="fAct"][data-v="rtDone"]',e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight});ok(vb&&await cy()===y0,'畫線時「完成」一直看得到，圖不會上下跳');
      await pg.click('[data-act="fAct"][data-v="rtDone"]');ok(await pg.inputValue('[data-fbk]')==='pwr','畫完饋線自動換成電源線');ok(await cy()===y0,'畫完圖也不會跳');
      ok(!(await pg.isVisible('text=格局檢查'))&&!(await pg.$('[data-act="fStep"][data-n="2"]')),'會勘平面圖不出現格局方案與格局檢查');await pg.click('[data-act="fMore"]');ok(await pg.isVisible('[data-act="fTool"][data-v="door"]')&&await pg.isVisible('summary:has-text("房間")'),'按「改房間」才出現畫牆、門窗');await pg.click('[data-act="fMore"]');
      await pg.click('.back');ok(await pg.innerText('.title')==='APX6500-001'&&await pg.isVisible('.stplan svg')&&await pg.isVisible('text=設備 7／7'),'返回直接回到固定臺的平面圖分頁，有縮圖');await stTab(pg,'sv');ok(await pg.$$eval('.svr-on',e=>e.length)===7,'會勘清單標出圖上已經有的');
      await stTab(pg,'plan');await pg.click('.stplan');await pg.waitForSelector('#fcan svg');await pg.click('[data-act="fStep"][data-n="0"]')}
    if(!await pg.isVisible('label[for="dxfIn"]'))await pg.click('details[data-sec="dxfin"] summary');await pg.setInputFiles('#dxfIn',{name:'floor-0-scene.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(demoScene()))});
    await pg.waitForSelector('[data-act="dxfUse"]');ok(await pg.isVisible('text=門 1・窗 1'),'場景檔匯入預覽：門 1、窗 1');ok(await pg.$eval('.dx',e=>{const t=e.getBoundingClientRect().top;return t>=0&&t<200}),'讀完自動捲到預覽');await pg.click('[data-act="dxfUse"]');if(await pg.$('.sheet [data-r="1"]')){await sleep(480);await pg.click('.sheet [data-r="1"]')}await pg.waitForSelector('#fcan svg');ok(/按「放設備」開始擺/.test(await pg.innerText('#fbar')),'匯入掃描檔後先看圖，提示接著按「放設備」');await pg.click('[data-act="fTool"][data-v="dev"]');
    await pg.click('[data-act="fDevDone"]');ok(!(await pg.$('[data-fdev]')),'按「結束」離開放設備');
    /* 搜尋家具後第一下就要點得到（以前離開搜尋框會重畫清單，那一下落空） */
    await pg.click('details[data-sec="fcat"] summary');await pg.fill('#catQ','無線電主機');await sleep(100);await pg.click('[data-act="fAdd"][data-k="rhost"]',{timeout:3000}).catch(()=>{});await sleep(600);
    ok(((await kv(pg)).projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor').p.objs||[]).some(o=>o.k==='rhost'),'搜尋後第一下就加入「無線電主機＋電源供應器」');
    await pg.click('[data-act="fTool"][data-v="route"]');ok(await pg.isVisible('[data-fbk]'),'配線工具：種類選單在圖的上方');await pg.selectOption('[data-fbk]','feed');
    const tapW=async(x,y)=>{await pg.$eval('#fcan',e=>e.scrollIntoView({block:'center'}));const [cx,cy]=await pg.$eval('#fcan svg',(sv,[x,y])=>{const m=sv.getScreenCTM(),q=sv.createSVGPoint();q.x=x;q.y=y;const r=q.matrixTransform(m);return [r.x,r.y]},[x,y]);await pg.mouse.click(cx,cy);await sleep(80)};
    await tapW(800,800);await tapW(820,3000);await tapW(3000,3020);await pg.click('[data-act="fAct"][data-v="rtDone"]');await sleep(600);
    D=await kv(pg);let fi=D.projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor'),r=(fi.p.routes||[])[0]||{};
    ok(fi.p.routes.length===1&&r.k==='feed'&&r.pts.length===3&&r.up===12.8&&r.pts[1][0]===r.pts[0][0]&&r.pts[2][1]===r.pts[1][1],'畫出一條饋線：3 點、自動水平垂直、垂直段帶入 12.8 m');
    ok(await pg.$$eval('#fcan svg text',ts=>ts.some(t=>/^饋線 \d/.test(t.textContent))),'平面圖上標出饋線長度');
    await pg.click('[data-act="fTool"][data-v="route"]');await pg.selectOption('[data-fbk]','gnd');await tapW(800,800);ok(await pg.isDisabled('[data-act="fAct"][data-v="rtDone"]'),'只點一點時「完成」不能按');await pg.click('[data-act="fTool"][data-v="sel"]');await sleep(500);
    ok((await kv(pg)).projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor').p.routes.length===1&&/至少要點兩個點/.test(await toast(pg)),'只點一下就換工具：不留下空路線');
    /* 內牆疊在外牆線上：以前永遠選到外牆（外牆不能刪），那道內牆刪不掉 */
    const flP=async()=>{await sleep(500);return (await kv(pg)).projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor').p};
    const dragW=async(x1,y1,x2,y2)=>{const scr=(x,y)=>pg.$eval('#fcan svg',(sv,[x,y])=>{const m=sv.getScreenCTM(),q=sv.createSVGPoint();q.x=x;q.y=y;const r=q.matrixTransform(m);return [r.x,r.y]},[x,y]);
      await pg.$eval('#fcan',e=>e.scrollIntoView({block:'center'}));const a=await scr(x1,y1),c=await scr(x2,y2);await pg.mouse.move(...a);await pg.mouse.down();await pg.mouse.move(...c,{steps:6});await pg.mouse.up();await sleep(100)};
    const fp0=await flP(),n0=fp0.walls.length,ex=fp0.ext/2,panel=()=>pg.$eval('#fpanel',e=>e.innerText);
    await pg.click('[data-act="fMore"]');await pg.click('[data-act="fTool"][data-v="wall"]');await dragW(ex,1500,ex,3000);ok((await flP()).walls.length===n0&&/已經有牆/.test(await toast(pg)),'整條疊在外牆上的內牆不給畫，會說明原因');
    await dragW(1800,1500,1800,2700);ok((await flP()).walls.length===n0+1,'室內照常畫得出內牆');
    await pg.click('[data-act="fTool"][data-v="sel"]');await dragW(1800,2100,ex,2100);const wl=(await flP()).walls.slice(-1)[0];ok(wl.x1===ex,'內牆拖到外牆線上');
    await tapW(ex,3700);ok(/外牆/.test(await panel()),'沒疊到的地方照常選到外牆');await tapW(ex,2000);ok(/內牆/.test(await panel())&&!/外牆（/.test(await panel()),'點重疊處選到內牆，不是外牆');
    await pg.click('[data-act="fAct"][data-v="del"]');ok((await flP()).walls.length===n0,'疊在外牆上的內牆刪得掉');
    /* 方向鍵微調：家具一格一格移、按住連續移、復原一次回到原位；配線可只移一個轉折點 */
    ok(!await pg.isVisible('[data-nud]'),'沒選東西時不顯示方向鍵');
    const ho=()=>flP().then(p=>p.objs.find(o=>o.k==='rhost')),h0=await ho();/* 房名剛好疊在正中央，點家具靠邊的地方 */await tapW(h0.x-180,h0.y);ok(await pg.isVisible('[data-nud="1,0"]'),'選到家具後出現方向鍵');
    await pg.click('[data-nud="1,0"]');await pg.click('[data-nud="1,0"]');await pg.click('[data-nud="0,-1"]');let h1=await ho();ok(h1.x===h0.x+100&&h1.y===h0.y-50,`每按一下 5 公分（${h1.x-h0.x},${h1.y-h0.y}）`);
    await pg.selectOption('[data-nus]','10');await pg.click('[data-nud="0,1"]');h1=await ho();ok(h1.y===h0.y-40,'改成每按一下 1 公分');
    {const bb=await (await pg.$('[data-nud="-1,0"]')).boundingBox();ok(bb.width>=44&&bb.height>=44,'按鈕夠大，手指按得到');await pg.mouse.move(bb.x+9,bb.y+9);await pg.mouse.down();await sleep(900);await pg.mouse.up();const h2=await ho();ok(h1.x-h2.x>=30&&h1.x-h2.x<=100,`按住連續移（移了 ${h1.x-h2.x} mm）`);await sleep(300);ok((await ho()).x===h2.x,'放開就停')}
    await pg.click('[data-act="fAct"][data-v="undo"]');ok((await ho()).x===h0.x,'連續微調只算一步復原');
    const r0=(await flP()).routes[0];await pg.click('#frt [data-act="fSel"]');await pg.selectOption('[data-nuv]','1');await pg.click('[data-nud="1,0"]');const rr=(await flP()).routes[0];
    ok(rr.pts[1][0]===r0.pts[1][0]+10&&rr.pts[0][0]===r0.pts[0][0]+10&&rr.pts[1][1]===r0.pts[1][1]&&rr.pts[2][0]===r0.pts[2][0],'配線只移第 2 點：同一段垂直線一起走、線不變斜');
    await pg.click('[data-act="fAct"][data-v="undo"]');await pg.click('[data-act="fTool"][data-v="sel"]');
    await pg.click('[data-act="fTool"][data-v="sel"]');
    const dx=await download(pg,()=>pg.click('[data-act="dxfOne"]'));ok(/T-COMM-FEED|RT_FEED/.test(dx.buf.toString()),'DXF 匯出含配線圖層');
    ok(await pg.$eval('details[data-sec="froute"]',e=>e.open),'有配線時「配線與材料」自動展開');ok(await pg.isVisible('#frt td:has-text("同軸饋線")')&&await pg.isVisible('#frt td:has-text("同軸避雷器")'),'材料清單：饋線、避雷器');
    await pg.click('[data-act="fAct"][data-v="rtWork"]');await sleep(600);ok(/新增 \d+ 項、更新 0 項/.test(await toast(pg)),'材料加入報價工項');
    await pg.click('[data-act="fAct"][data-v="rtWork"]');await sleep(600);ok(/新增 0 項、更新 \d+ 項/.test(await toast(pg)),'再按一次只更新數量，不重複新增');
    D=await kv(pg);const wk=D.projects.find(p=>p.radio===sid).items.filter(i=>i.type==='work');ok(wk.length>=5&&wk.every(i=>i.p.cat==='無線電')&&wk.find(i=>i.p.name==='同軸饋線').p.n>0,'工項：無線電類、數量正確');
    /* 線槽：獨立工具、貼牆面、線吸進槽裡、材料只算一次、重疊時點得到兩條、兩種規格報價不互蓋 */
    const f1=await flP(),wx=f1.ext+30;await pg.click('[data-act="fTool"][data-v="duct"]');ok(await pg.isVisible('[data-fbk]')&&await pg.isVisible('[data-fds]'),'工具列有「線槽」，規格也用選的');
    await tapW(wx+60,2000);await tapW(wx+60,3600);await tapW(3500,3600);await pg.click('[data-act="fAct"][data-v="rtDone"]');
    let R1=(await flP()).routes,t1=R1.find(r=>r.k==='tray');ok(t1&&t1.pts.length===3&&t1.spec==='60×40'&&t1.pts[0][0]===wx&&t1.pts[1][0]===wx,`線槽貼著西牆室內面（x=${t1&&t1.pts[0][0]}，應為 ${wx}）`);
    ok(await pg.$$eval('#fcan svg text',ts=>ts.some(t=>/^線槽 60×40 \d/.test(t.textContent))),'圖上標出線槽規格與長度');
    await pg.click('[data-act="fTool"][data-v="route"]');await pg.selectOption('[data-fbk]','lan');await tapW(wx+90,2100);await tapW(wx+90,3500);await tapW(3000,3500);await pg.click('[data-act="fAct"][data-v="rtDone"]');
    R1=(await flP()).routes;const ln=R1.find(r=>r.k==='lan'),ty=t1.pts[1][1];ok(ln&&ln.pts[1][0]===wx&&ln.pts[2][1]===ty,'配線自動吸進線槽裡');
    const bomT=()=>pg.$eval('#frt',e=>e.innerText.replace(/\s+/g,' '));ok(/畫了 1 段/.test(await bomT())&&/走 1 條線/.test(await bomT())&&/沒有畫線槽/.test(await bomT()),'材料改用畫的線槽算，並提醒饋線還有沒畫到線槽的部分');
    await pg.click('[data-act="fTool"][data-v="sel"]');const kindAt=async()=>pg.$eval('#fpanel',e=>(e.querySelector('b')||{}).textContent||'');await pg.click('[data-act="fDesel"]');await tapW(2000,ty);const k1=await kindAt();await tapW(2000,ty);const k2=await kindAt();await tapW(2000,ty);const k3=await kindAt();
    ok(k1==='網路線'&&k2==='室內線槽'&&k3===k1,`線和線槽重疊：再點一次換另一條（${k1}→${k2}→${k3}）`);
    await tapW(2000,ty);ok(await pg.isVisible('text=裡面走：網路線'),'選到線槽會列出裡面走哪些線');
    await pg.fill('[data-fp="rspec"]','100×50');await pg.$eval('[data-fp="rspec"]',e=>e.dispatchEvent(new Event('change',{bubbles:true})));await setField(pg,'[data-fp="rz"]','2.2');t1=(await flP()).routes.find(r=>r.k==='tray');ok(t1.spec==='100×50'&&t1.z===2.2,'線槽可改規格與離地高度');
    await pg.click('#frt [data-act="fSel"]:has-text("饋線")');await pg.click('[data-act="fAct"][data-v="rtDuct"]');R1=(await flP()).routes;const fd=R1.find(r=>r.k==='feed'),t2=R1.filter(r=>r.k==='tray')[1];ok(t2&&JSON.stringify(t2.pts)===JSON.stringify(fd.pts)&&!/沒有畫線槽/.test(await bomT()),'「沿這條線加線槽」照同一條路徑產生，提醒消失');
    await pg.click('[data-act="fAct"][data-v="rtWork"]');await sleep(600);const tw=(await kv(pg)).projects.find(p=>p.radio===sid).items.filter(i=>i.type==='work'&&i.p.name==='室內線槽').map(i=>i.p.spec.split('；')[0]).sort();ok(tw.join()==='100×50,60×40','兩種規格的線槽在報價分成兩項：'+tw.join());
    const dx2=await download(pg,()=>pg.click('[data-act="dxfOne"]'));ok(/E-CABL-TRAY/.test(dx2.buf.toString()),'DXF 匯出含線槽圖層');
    await reopen(pg);ok((await flP()).routes.filter(r=>r.k==='tray').length===2,'重新開啟後線槽還在');
    await pg.click('[data-act="openStation"]');await stTab(pg,'plan');ok(await pg.isVisible('text=槽管 2 段'),'固定臺頁顯示線與槽管數量');await pg.click('[data-act="svProj"]');
    ok(/平面圖/.test(await pg.innerText('.back')),'會勘案場的返回鍵寫著回到平面圖分頁：'+await pg.innerText('.back'));
    await pg.click('.back');ok(await pg.isVisible('td:has-text("同軸饋線")'),'返回後停在平面圖分頁，顯示配線材料');
    /* 會勘報告：Word 不靠外部元件；iPhone 做檔案太久、分享被拒絕時要能再點一次 */
    {const rep=async k=>{await pg.click('[data-act="stReport"]');await pg.waitForSelector('.sheet [data-r="docx"]');const t=await pg.innerText('.sheet');await pg.click(`.sheet [data-r="${k}"]`);return t};let note='';
      const w=await download(pg,async()=>{note=await rep('docx')}),z=w.buf.toString();ok(/還沒填：.*單位.*座標.*接地系統/.test(note)&&!/平面圖和材料/.test(note)&&/照片 1 張/.test(note),'匯出前先說還有哪些沒填');
      ok(/^APX6500-001_\d{4}-\d\d-\d\d_會勘報告\.docx$/.test(w.name)&&w.buf.readUInt32LE(0)===0x04034b50&&w.buf.slice(30,49).toString()==='[Content_Types].xml','Word 檔名與檔頭正確：'+w.name);
      ok(z.includes('二樓值班臺旁')&&z.includes('同軸饋線')&&z.includes('室內線槽')&&z.includes('照片 1')&&(z.match(/word\/media\/image\d\.\w+/g)||[]).length===4&&!z.includes('讀不到')&&!/會勘人員|單位代表|簽名/.test(z),'Word 有會勘紀錄、材料表、平面圖與照片，沒有簽名欄');
      if(JSPDF){const p=await download(pg,()=>rep('pdf'));ok(/會勘報告\.pdf$/.test(p.name)&&p.buf.slice(0,5).toString()==='%PDF-'&&p.buf.length>20000,'PDF 會勘報告')}
      else{await rep('pdf');ok(/改匯出 Word/.test(await toast(pg)),'PDF 元件沒載入：說明可以改匯出 Word')}
      await pg.evaluate(()=>{window.__sh=[];navigator.canShare=()=>true;navigator.share=async o=>{window.__sh.push([o.files[0].name,o.files[0].type,Object.keys(o).join()]);if(window.__sh.length===1)throw new DOMException('x','NotAllowedError')}});
      await rep('docx');await pg.waitForSelector('.sheet:has-text("檔案做好了")');await pg.click('.sheet [data-r="1"]');await sleep(100);const S=await pg.evaluate(()=>window.__sh);ok(S.length===2&&S[1][0]===w.name&&/wordprocessingml/.test(S[1][1])&&S[1][2]==='files','分享被拒絕：檔案留著，再點一次就能分享（不帶 title）');
      await pg.evaluate(()=>{delete navigator.canShare;delete navigator.share})}
    await home(pg);
    await pg.click('[data-act="openStation"]');
    /* 整臺複製：會勘案場、平面圖、照片各有一份；序號不帶過去；刪複本不影響原本的 */
    ok(await pg.getAttribute('[data-act="stTab"][data-v="plan"]','aria-selected')==='true','點「上次看的」那一臺：回到上次的分頁（平面圖）');await stTab(pg,'info');await setField(pg,'[data-rs="sn"]','ABC123');await pg.click('[data-act="stCopy"]');ok(/APX6500-002/.test(await pg.innerText('.sheet')),'複製前先說會變成哪個編號');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>document.querySelector('.title').textContent==='APX6500-002');await sleep(600);D=await kv(pg);
    {const X=Object.values(D).filter(x=>x&&x.code&&x.unit),a=X.find(x=>x.code==='APX6500-001'),b=X.find(x=>x.code==='APX6500-002'),pa=D.projects.find(p=>p.radio===a.id),pb=D.projects.find(p=>p.radio===b.id),f=p=>p.items.find(i=>i.type==='floor').p;
      ok(b.sn===''&&a.sn==='ABC123'&&b.sv.host===a.sv.host&&pb&&pb.id!==pa.id&&JSON.stringify(f(pb).routes)===JSON.stringify(f(pa).routes)&&f(pb).routes.length>3,'複製固定臺：會勘紀錄、平面圖與配線都在，主機序號留空');ok(pb.photos.length===1&&pb.photos[0]!==pa.photos[0]&&D['pe:'+pb.photos[0]],'會勘照片（含標註）另存一份');
      await stTab(pg,'info');await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(700);D=await kv(pg);ok(D.projects.some(p=>p.id===pa.id)&&!D.projects.some(p=>p.id===pb.id)&&D['photo:'+pa.photos[0]]&&!D['photo:'+pb.photos[0]]&&!D['pe:'+pb.photos[0]],'刪掉複本：原本那臺的會勘資料與照片還在')}
    await pg.click('[data-act="openStation"]');await stTab(pg,'info');await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(700);D=await kv(pg);
    ok(!D.projects.some(p=>p.radio===sid)&&!Object.keys(D).some(k=>/^(photo|pe|radio:st):/.test(k)),'刪除固定臺：連會勘案場與照片一起刪');
    if(SHOTS)await pg.screenshot({path:path.join(SHOTS,'survey-home.png')});
    await ctx.close()}

  // ===== 7. 照片編輯、案場複製、刪除確認兩次 =====
  if(want(7)){const ctx=await newCtx(browser);let pg=await open(ctx,URL0);pg.setDefaultTimeout(8000);
    await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','王先生');await pg.click('[data-act="addItem"][data-t="slide"]');await pg.click('.back');
    const pic=(n,w,h)=>({name:n,mimeType:'image/png',buffer:photoPNG(w,h)});await pg.setInputFiles('#photoIn',[pic('a.png',800,600),pic('b.png',600,800)]);await pg.waitForSelector('.ph:nth-child(2) img[src]');await sleep(500);
    const D0=await kv(pg),[A,B]=D0.projects[0].photos,src0=D0['photo:'+A];
    const at=async(x,y)=>{const r=await peRect(pg);return [r[0]+x*r[2],r[1]+y*r[3]]};
    const drag=async(a,b)=>{const p=await at(...a),q=await at(...b);await pg.mouse.move(...p);await pg.mouse.down();await pg.mouse.move((p[0]+q[0])/2,(p[1]+q[1])/2);await pg.mouse.move(...q);await pg.mouse.up();await sleep(60)},tap=async(x,y)=>{await pg.mouse.click(...await at(x,y));await sleep(60)};
    const tool=k=>pg.click(`.pe-tools [data-v="${k}"]`),info=()=>pg.$eval('.pe-info',e=>e.innerText),openPh=async n=>{await pg.click(`.photos .ph:nth-child(${n})`);await peReady(pg)},done=async()=>{await pg.click('[data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'})};
    await openPh(1);ok(/1\/2/.test(await info())&&!(await pg.$('.sheet')),'點照片：打開編輯器，不再直接問要不要刪除');
    await tool('dim');await drag([.6,.5],[.9,.5]);ok(await pg.isVisible('.sheet #peVal'),'拉完尺寸線就跳出輸入框');await pg.fill('#peVal','30');await pg.press('#peVal','Enter');
    await tool('mos');await drag([.05,.1],[.45,.5]);await tool('text');await tap(.75,.8);await sleep(480);await pg.fill('#peVal','<b>主機</b>放這裡');await pg.click('.sheet [data-r="1"]');
    await tool('arrow');await drag([.75,.7],[.6,.6]);await tool('line');await tap(.5,.9);
    await pg.click('[data-e="undo"]');await pg.click('[data-e="redo"]');ok(await pg.$eval('[data-e="redo"]',e=>e.disabled),'復原、重做；點一下沒拉線不會留下東西');await done();
    let D=await kv(pg),r=D['pe:'+A];ok(r&&r.src===src0&&r.m.map(m=>m.t).join()==='dim,mos,text,arrow'&&r.m[0].s==='30 cm'&&r.m[2].s==='<b>主機</b>放這裡','存檔：原圖與標註分開保存');
    ok(D['photo:'+A]!==src0&&D['photo:'+A].startsWith('data:image/jpeg')&&D['photo:'+B]===D0['photo:'+B]&&!D['pe:'+B],'照片換成有標註的成品，沒動的那張不變');
    const m0=await detail(pg,src0,[60,80,280,200]),m1=await detail(pg,D['photo:'+A],[60,80,280,200]),m2=await detail(pg,D['photo:'+A],[60,400,280,150]);ok(m0>40&&m1<6&&m2>40,`馬賽克範圍內原本的細節真的不見了，範圍外還在（${m0.toFixed(0)}→${m1.toFixed(1)}）`);
    ok(await pg.$eval('.photos .ph img',(e,s)=>e.src===s,D['photo:'+A]),'縮圖馬上換成有標註的');
    /* 再打開：可以繼續改 */
    await reopen(pg);await pg.click('[data-act="openProject"]');await openPh(1);await tap(.75,.5);ok(/已選：尺寸線/.test(await info()),'重新開啟後點得到之前畫的尺寸線');
    await pg.click('[data-e="edit"]');ok(await pg.inputValue('#peVal')==='30'&&await pg.inputValue('#peUn')==='cm','改尺寸：帶出原本的數字與單位');await pg.selectOption('#peUn','mm');await pg.fill('#peVal','305');await sleep(480);await pg.click('.sheet [data-r="1"]');
    await drag([.75,.5],[.75,.3]);await drag([.9,.3],[.95,.3]);await pg.click('.pe-col [data-v="3"]');await done();r=(await kv(pg))['pe:'+A].m[0];ok(r.s==='305 mm'&&r.c===3&&r.p[0][1]===r.p[1][1]&&r.p.flat().every((v,i)=>Math.abs(v-[480,180,760,180][i])<=2),`改數字、移動、拉端點、換顏色都存進去（${JSON.stringify(r)}）`);
    /* 取消與換張 */
    await openPh(1);await tool('rect');await drag([.1,.6],[.4,.9]);await pg.click('[data-e="cancel"]');ok(/還沒存/.test(await pg.innerText('.sheet')),'有沒存的標註，按取消會先問');await pg.keyboard.press('Escape');ok(await pg.$('.pe')&&!(await pg.$('.sheet')),'Esc 只關掉詢問視窗，不會連編輯器一起關');
    await pg.click('[data-e="cancel"]');await pg.click('.sheet [data-r="1"]');ok(!(await pg.$('.pe'))&&(await kv(pg))['pe:'+A].m.length===4,'放棄：沒存的不會寫進去');
    await openPh(1);await drag([.8,.9],[.2,.9]);await pg.waitForFunction(()=>/2\/2/.test(document.querySelector('.pe-info').innerText));await peReady(pg);ok(true,'左右滑動切換照片');await tool('pen');await drag([.2,.2],[.8,.8]);await pg.click('[data-e="prev"]');await sleep(200);await tool('oval');await drag([.6,.7],[.8,.9]);await done();
    D=await kv(pg);ok(D['pe:'+A].m.length===5&&D['pe:'+B].m.length===1&&D['pe:'+B].m[0].t==='pen','兩張都改了，按一次完成就都存起來');
    /* 全部刪掉＝還原原圖 */
    await openPh(2);await tool('');await tap(.5,.5);await pg.click('[data-e="mdel"]');await done();D=await kv(pg);ok(D['photo:'+B]===D0['photo:'+B]&&!D['pe:'+B],'標註全部刪掉：照片還原成原圖');
    /* 兩指縮放（觸控） */
    {const c2=await newCtx(browser,{hasTouch:true,isMobile:true});const g2=await open(c2,URL0);await g2.tap('[data-act="newProject"]');await g2.setInputFiles('#photoIn',pic('a.png',800,600));await g2.waitForSelector('.ph img[src]');await g2.tap('.ph');await peReady(g2);await g2.tap('.pe-tools [data-v="pen"]');
      const cdp=await c2.newCDPSession(g2),w=async()=>(await peRect(g2))[3],T=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p.map(([x,y],id)=>({x,y,id}))}),w0=await w();
      await T('touchStart',[[150,400]]);await T('touchMove',[[155,405]]);await T('touchStart',[[155,405],[235,405]]);await T('touchMove',[[135,405],[255,405]]);await T('touchEnd',[]);await sleep(100);ok(Math.abs(await w()/w0-1.5)<0.05,'兩指張開 1.5 倍，照片就放大 1.5 倍');ok(await g2.$eval('[data-e="undo"]',e=>e.disabled),'縮放時不會多畫一筆');
      await T('touchStart',[[100,400]]);for(let i=1;i<6;i++)await T('touchMove',[[100+i*30,400]]);await T('touchEnd',[]);await g2.tap('.pe-col [data-v="4"]');ok(await g2.$eval('.pe-col [data-v="4"]',e=>e.classList.contains('on'))&&!(await g2.$eval('[data-e="undo"]',e=>e.disabled)),'剛畫完馬上點顏色，那一下不會被吃掉');await c2.close()}
    /* 案場複製 */
    await pg.click('[data-act="copyProject"]');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>document.querySelector('.title').textContent==='王先生（複本）');await sleep(500);D=await kv(pg);let q=D.projects.find(p=>p.name==='王先生（複本）'),o=D.projects.find(p=>p.name==='王先生');
    ok(q&&q.id!==o.id&&q.items.length===1&&q.items[0].id!==o.items[0].id&&q.photos.length===2&&!q.photos.some(x=>o.photos.includes(x))&&D['photo:'+q.photos[0]]===D['photo:'+A]&&D['pe:'+q.photos[0]].m.length===5,'複製案場：項目與照片（含可再改的標註）都有自己的一份');
    await openPh(1);await pg.click('[data-e="pdel"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.sheet .kill');await pg.click('.sheet .kill');ok(await pg.$('.sheet .kill'),'連點兩下不會直接刪掉：第二個視窗剛出來時不收點擊');
    await sleep(480);await pg.click('.sheet .kill');await pg.waitForFunction(()=>/1\/1/.test(document.querySelector('.pe-info').innerText));await pg.click('[data-e="cancel"]');await sleep(500);D=await kv(pg);q=D.projects.find(p=>p.name==='王先生（複本）');ok(q.photos.length===1&&D['photo:'+A]&&D['pe:'+A]&&Object.keys(D).filter(k=>k.startsWith('photo:')).length===3,'刪複本的照片：原案場的照片還在');
    await pg.click('[data-act="copyProject"]');await pg.click('.sheet [data-r="0"]');await pg.waitForFunction(()=>document.querySelector('.title').textContent==='王先生（複本 2）');await sleep(500);D=await kv(pg);ok(D.projects.find(p=>p.name==='王先生（複本 2）').photos.length===0&&Object.keys(D).filter(k=>k.startsWith('photo:')).length===3,'只複製資料：不帶照片');
    /* 刪除確認兩次 */
    await pg.click('[data-act="delProject"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.sheet .kill');await sleep(480);await pg.click('.sheet [data-r="0"]');ok((await kv(pg)).projects.length===3,'第二次按取消：不刪');
    await pg.click('[data-act="delProject"]');await kill2(pg);await pg.waitForSelector('[data-act="openProject"]');await sleep(200);ok((await kv(pg)).projects.length===2,'確認兩次才刪案場');
    /* 備份還原：標註還能再改；舊備份蓋回來時清掉對不起來的標註 */
    await pg.click('[data-act="settings"]');const bk=await download(pg,()=>pg.click('[data-act="backupAll"]')),J=JSON.parse(bk.buf);ok(J.edits[A].m.length===5&&J.edits[A].src===src0,'備份含編輯紀錄');
    {const c3=await newCtx(browser),g=await open(c3,URL0);await g.click('[data-act="settings"]');await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:bk.buf});await g.waitForSelector('[data-act="openProject"]');await sleep(300);let K=await kv(g);ok(K['photo:'+A]===J.photos[A]&&JSON.stringify(K['pe:'+A])===JSON.stringify(D['pe:'+A]),'換手機匯入備份：照片與標註都還原');
      const old2={...J,edits:undefined,photos:{...J.photos,[A]:src0}};await g.click('[data-act="settings"]');await g.setInputFiles('#importIn',{name:'c.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old2))});await g.waitForSelector('[data-act="openProject"]');await sleep(300);K=await kv(g);ok(K['photo:'+A]===src0&&!K['pe:'+A],'匯入舊備份：照片回到舊的、不留對不起來的標註');await c3.close()}
    await home(pg);await pg.click('[data-act="openProject"]:not(:has-text("複本"))');
    await pg.click('[data-act="openItem"]');await pg.click('[data-act="delItem"]');await kill2(pg);await pg.waitForSelector('[data-act="delProject"]');await pg.click('[data-act="delProject"]');await kill2(pg);await pg.waitForSelector('[data-act="openProject"]');await sleep(300);D=await kv(pg);
    ok(D.projects.length===1&&!D['photo:'+A]&&!D['pe:'+A]&&Object.keys(D).filter(k=>/^(photo|pe):/.test(k)).every(k=>D.projects[0].photos.includes(k.split(':')[1])),'刪除案場：照片和編輯紀錄一起刪，不留孤兒');
    await ctx.close()}

  // ===== 8. 照片畫質、照片座標、備份分段匯入 =====
  if(want(8)){const ctx=await newCtx(browser,{deviceScaleFactor:3,permissions:['geolocation','clipboard-read','clipboard-write'],geolocation:{latitude:23.75,longitude:120.5,accuracy:12}});const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    /* 一張 JPEG：線條只有 2 像素寬，縮太小或顯示時被放大就看不清楚；o＝EXIF 內容，null＝沒有 EXIF */
    const jpg=async(w,h,o)=>{const b=Buffer.from((await pg.evaluate(([w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#000';for(let i=0;i<w;i+=8)x.fillRect(i,0,4,h);return c.toDataURL('image/jpeg',.9)},[w,h])).split(',')[1],'base64');return o?EX.into(b,o):b};
    const LA=[[24,1],[35,1],[2010,100]],LN=[[120,1],[41,1],[1230,100]],TXT='東經120度41分12.3秒　北緯24度35分20.1秒',f=(name,buffer)=>({name,mimeType:'image/jpeg',buffer});
    const add=async(k,list)=>{await pg.setInputFiles(`[data-stph="${k}"]`,list);await pg.waitForSelector('#busy:not(.on)',{state:'attached'});await sleep(50);return toast(pg)},db=async()=>{await sleep(500);const D=await kv(pg),S=Object.keys(D).filter(k=>k.startsWith('radio:st:')).map(k=>D[k]);return {D,S,P:D.projects.find(p=>p.radio)}};
    const size=src=>pg.evaluate(async s=>{const i=new Image();i.src=s;await i.decode();return [i.width,i.height]},src);
    await pg.click('[data-act="newStation"]');ok(await pg.$$eval('[data-geo]',e=>e.map(x=>x.value).join(''))===''&&await pg.isVisible('#stgeo'),'設備資料有座標欄，新設備是空的');await stTab(pg,'sv');ok(/還沒有座標/.test(await pg.innerText('#svgeo')),'會勘頁上方說明還沒有座標');
    let t=await add('ant',f('IMG_0001.jpeg',await jpg(3000,2000,{gps:EX.gps('N',LA,'E',LN,[47,10])}))),q=await db();const A=q.P.photos[0];
    ok(/已讀到座標，並填到設備資料/.test(t)&&JSON.stringify(q.P.pg[A])==='{"lat":24.588917,"lng":120.68675,"acc":5}'&&q.S[0].geo.lat===24.588917&&q.S[0].geo.lng===120.68675,'從相簿加照片：直接讀出座標，設備座標跟著填好：'+t);
    ok((await pg.innerText('#svgeo')).includes(TXT)&&await pg.isVisible('[data-svr="ant"] .phg'),'會勘頁顯示東經／北緯度分秒，縮圖有 📍');
    {const [w,h]=await size(q.D['photo:'+A]),th=await pg.$eval('[data-svr="ant"] img',e=>e.src);ok(w===2048&&h===1365,`照片存長邊 2048（${w}×${h}）`);ok((await size(th))[0]===640,'格子裡只放縮圖，不把整張照片留在記憶體')}
    /* 編輯器：畫布就是螢幕的實際像素。以前是照片大小的畫布再用 CSS 縮放，iPhone 上會糊 */
    await pg.click('[data-svr="ant"] [data-act="stPhoto"]');await peReady(pg);
    {const c=await pg.$eval('.pe canvas',e=>{const r=e.getBoundingClientRect(),st=getComputedStyle(e);return [e.width/r.width,e.height/r.height,st.transform,st.willChange]});ok(Math.abs(c[0]-3)<.01&&Math.abs(c[1]-3)<.01&&c[2]==='none'&&c[3]==='auto','編輯器畫布＝螢幕實際像素（3 倍螢幕就開 3 倍）');
      const r=await peRect(pg),w=r[2];ok(Math.abs(w-374)<1.5&&Math.abs(w/r[3]-2048/1365)<.01,`照片置中、比例不變（${w.toFixed(0)}×${r[3].toFixed(0)}）`)}
    ok((await pg.innerText('.pe-geo')).includes(TXT),'編輯器顯示這張照片的座標');await pg.click('.pe-geo');ok(/照片檔裡的座標，誤差約 5 m/.test(await pg.innerText('.sheet')),'點座標：說明來源與誤差');await pg.click('.sheet [data-r="copy"]');await sleep(100);ok(await pg.evaluate(()=>navigator.clipboard.readText())===TXT,'複製座標');
    await pg.click('.pe-geo');await pg.click('.sheet [data-r="del"]');ok(/沒有座標/.test(await pg.innerText('.pe-geo'))&&!(await db()).P.pg[A],'清除這張的座標');
    await pg.click('.pe-geo');await pg.click('.sheet [data-r="here"]');await pg.waitForFunction(()=>/北緯23度45分0.0秒/.test(document.querySelector('.pe-geo').textContent));q=await db();ok(q.P.pg[A].src==='g'&&q.P.pg[A].acc===12&&q.S[0].geo.lat===24.588917,'用手機定位補座標；設備已經有座標就不覆蓋');
    await pg.click('.pe-geo');await pg.click('.sheet [data-r="st"]');ok((await db()).S[0].geo.lat===23.75,'可以指定用這張的座標當設備座標');await pg.click('[data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});ok(/北緯23度45分/.test(await pg.innerText('#svgeo')),'關掉編輯器後會勘頁也更新');
    /* 沒有座標、太小、多張 */
    t=await add('',[f('IMG_2.jpeg',await jpg(1200,900,{})),f('IMG_3.jpeg',await jpg(1200,900,{gps:EX.gps('N',LA,'E',LN)}))]);ok(/已讀到 1 張的座標/.test(t)&&/1 張沒有座標/.test(t)&&!/填到/.test(t),'兩張只有一張有座標：分開講清楚：'+t);
    ok(/^整理照片/.test(await pg.innerText('.title'))&&await pg.$$eval('.tick .ph',e=>e.length)===2&&await pg.$$eval('.tick .phg',e=>e.length)===1,'在「其他」一次加兩張：直接到整理照片，有座標的標 📍');await pg.click('.back');
    t=await add('',f('IMG_4.jpeg',await jpg(640,480,{})));ok(/沒有座標/.test(t)&&/只有 640×480/.test(t)&&/實際大小/.test(t),'照片太小：告訴使用者怎麼選才清楚');
    t=await add('',f('bad.jpg',Buffer.from('不是圖片')));ok(/1 張照片無法讀取/.test(t)&&(await db()).P.photos.length===4,'壞檔：說明無法讀取，不會多一張空的');
    /* 在網頁裡直接開相機拍的：沒有 EXIF，用手機定位補 */
    await add('host',f('image.jpg',await jpg(1200,900,null)));await pg.waitForFunction(()=>/已用手機定位/.test(document.querySelector('#toast').textContent));q=await db();{const id=q.P.photos[4];ok(JSON.stringify(q.P.pg[id])==='{"lat":23.75,"lng":120.5,"acc":12,"src":"g"}'&&await pg.isVisible('[data-svr="host"] .phg'),'直接拍的照片：自動用手機定位標上座標')}
    /* 設備資料頁：六格、修改、打錯、從照片讀（含 HEIC：EXIF 在檔案後面） */
    await stTab(pg,'info');const G=()=>pg.$$eval('[data-geo]',e=>e.map(x=>x.value).join());ok(await G()==='120,30,0,23,45,0','設備資料：東經北緯各三格');
    await setField(pg,'[data-geo="lng"]:nth-of-type(3)','15.5');ok(Math.abs((await db()).S[0].geo.lng-(120.5+15.5/3600))<1e-6,'改秒數就存進去');await setField(pg,'[data-geo="lat"]:nth-of-type(2)','75');ok(/分請填 0～59/.test(await toast(pg))&&await G()==='120,30,15.5,23,45,0','分打錯：提醒並還原');
    {const h=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypheic'),Buffer.alloc((1<<20)-300,69),Buffer.from([0,0,0,6]),Buffer.from(EX.exif({gps:EX.gps('N',LA,'E',LN)})),Buffer.alloc(3000,7)]);await pg.setInputFiles('#geoIn',{name:'IMG_9.HEIC',mimeType:'image/heic',buffer:h});await pg.waitForFunction(()=>/已填入座標/.test(document.querySelector('#toast').textContent));ok(await G()==='120,41,12.3,24,35,20.1'&&(await db()).P.photos.length===5,'從照片讀：HEIC 的座標在檔案後面、剛好跨過分段也讀得到；照片不會加進來')}
    await pg.setInputFiles('#geoIn',f('S__1.jpg',await jpg(600,400,null)));await pg.waitForFunction(()=>/不是手機原始照片/.test(document.querySelector('#toast').textContent));ok(await G()==='120,41,12.3,24,35,20.1','沒有座標的照片：說明原因，原本的不動');
    await pg.click('[data-act="geoHere"]');ok(/已經有座標/.test(await pg.innerText('.sheet')),'已經有座標，按「用現在位置」先問');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>document.querySelector('[data-geo="lat"]').value==='23');ok(await G()==='120,30,0,23,45,0','換成手機現在的位置');
    /* 報告 */
    const rep=async k=>{await stTab(pg,'sv');return download(pg,async()=>{await pg.click('[data-act="stReport"]');await pg.click(`.sheet [data-r="${k}"]`)})};
    {const z=(await rep('docx')).buf.toString();ok(z.includes('東經120度30分0.0秒　北緯23度45分0.0秒')&&z.includes(TXT),'Word：設備座標與照片座標都在')}
    if(JSPDF){const p=(await rep('pdf')).buf.toString('latin1'),W=[...p.matchAll(/\/Width (\d+)/g)].map(m=>+m[1]);ok(W.includes(1600)&&W.includes(2480)&&W.filter(w=>w!==2480).length===5,'PDF：照片以原檔放進去（1600 px）、頁面 300 DPI：'+W.join())}
    /* 備份：座標跟著走；檔案傳到一半斷掉時什麼都不能改 */
    await home(pg);await pg.click('[data-act="settings"]');const bk=await download(pg,()=>pg.click('main [data-act="backupAll"]')),J=JSON.parse(bk.buf);q=await db();
    {const c2=await newCtx(browser),g=await open(c2,URLR),imp=async b=>{await g.click('[data-act="settings"]');await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:b});await g.waitForSelector('#busy:not(.on)',{state:'attached'});await sleep(500);return toast(g)};
      t=await imp(bk.buf.subarray(0,bk.buf.length-2000));const K0=await kv(g);ok(/匯入失敗.*不完整/.test(t)&&!Object.keys(K0).some(k=>/^(photo|radio:st):/.test(k)),'備份檔不完整：說明原因，一張照片都沒寫進去');
      await home(g);t=await imp(bk.buf);const K=await kv(g),P=K.projects.find(p=>p.radio);ok(/已匯入/.test(t)&&JSON.stringify(P.pg)===JSON.stringify(q.P.pg)&&P.photos.length===5&&P.photos.every(id=>K['photo:'+id]===J.photos[id]),'完整的備份：5 張照片與座標都還原');
      /* 以前畫過 WiFi 接收器的平面圖：照樣顯示、點得到、刪得掉，但選單裡沒有了 */
      const pl={FW:5400,FD:4400,ext:200,int:120,RH:2800,walls:[],openings:[],labels:[],objs:[{id:'ow',k:'rwifi',x:2500,y:2500,r:0},{id:'oh',k:'rhost',x:1500,y:400,r:0}],paint:{},wallH:{},routes:[{id:'rl',k:'lan',via:'tray',upVia:'none',pts:[[1500,600],[2500,600],[2500,2400]],up:0,ext:0}]};
      const old={...J,photos:{},edits:undefined,projects:[{...J.projects.find(p=>p.radio),photos:[],pt:{},pg:{},items:[{id:'fi',type:'floor',loc:'會勘平面圖',qty:1,note:'',p:pl}]}],radio:{...J.radio,stations:J.radio.stations.map(x=>({...x,updated:'2099-01-01T00:00:00Z',sv:{...x.sv,wifi:'天花板'}}))}};
      ok(await g.isVisible('[data-act="openStation"]'),'換手機匯入完整備份：設備都在清單上');t=await imp(Buffer.from(JSON.stringify(old)));await g.click('[data-act="openStation"]');await stTab(g,'plan');await g.click('.stplan');await g.waitForSelector('#fcan svg');ok(await g.$$eval('#fcan svg text',e=>e.some(x=>x.textContent==='WiFi')),'舊平面圖上的 WiFi 接收器還在');
      const xy=await g.$eval('#fcan svg',v=>{const m=v.getScreenCTM(),q=v.createSVGPoint();q.x=2500;q.y=2500;const r=q.matrixTransform(m);return [r.x,r.y]});await g.click('[data-act="fTool"][data-v="sel"]');await g.mouse.click(...xy);ok(/WiFi/.test(await g.innerText('#fpanel')),'點得到');await g.click('[data-act="fAct"][data-v="del"]');await sleep(600);
      {const F=(await kv(g)).projects.find(p=>p.radio).items[0].p;ok(F.objs.length===1&&F.objs[0].k==='rhost'&&F.routes.length===1,'刪得掉，其他東西不受影響')}await g.click('[data-act="fTool"][data-v="dev"]');ok(!/WiFi/.test(await g.innerText('[data-fdev]'))&&/電瓶/.test(await g.innerText('[data-fdev]'))&&/接地系統/.test(await g.innerText('[data-fdev]')),'放設備的選單：有電瓶、接地系統，沒有 WiFi');await c2.close()}
    /* 使用者不給定位：照片照樣存，說明原因，之後不再一直問 */
    {const c3=await newCtx(browser),g=await open(c3,URLR);await g.click('[data-act="newStation"]');await stTab(g,'sv');await g.evaluate(()=>{window.__n=0;navigator.geolocation.getCurrentPosition=(a,b)=>{window.__n++;b({code:1})}});const shot=async()=>{await g.setInputFiles('[data-stph="host"]',f('image.jpg',await jpg(1200,900,null)));await sleep(400);return toast(g)};
      t=await shot();ok(/照片已加入，但沒有座標/.test(t)&&/定位服務/.test(t),'不給定位：說明去哪裡打開：'+t);t=await shot();await sleep(500);ok(await g.evaluate(()=>window.__n)===1&&/沒有座標/.test(t)&&(await kv(g)).projects[0].photos.length===2,'第二張不再跳定位提示，照片都有存');await c3.close()}
    await ctx.close()}

  // ===== 9. 一次加多張照片再勾選分類、貼文字匯入、饋線提示（單位名都是虛構的） =====
  if(want(9)){const ctx=await newCtx(browser,{permissions:['clipboard-read','clipboard-write']});const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const pics=(n,k=0)=>Array.from({length:n},(_,i)=>({name:`IMG_${k+i}.png`,mimeType:'image/png',buffer:photoPNG(60+10*(k+i),60)}));
    const db=async()=>{await sleep(450);const D=await kv(pg),S=Object.keys(D).filter(k=>k.startsWith('radio:st:')).map(k=>D[k]).sort((a,b)=>a.code.localeCompare(b.code));return {D,S,P:S[0]&&(D.projects||[]).find(p=>p.radio===S[0].id)}};
    const tiles=(c='')=>pg.$$eval('.tick .ph'+c,e=>e.map(x=>x.dataset.id).join()),tick=async(...n)=>{for(const i of n)await pg.click(`.tick .ph >> nth=${i}`)},move=v=>pg.selectOption('[data-so="to"]',v),dock=()=>pg.innerText('.dock'),wide=()=>pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    const pt=(q,o)=>JSON.stringify(q.P.pt||{})===JSON.stringify(o);
    await pg.click('[data-act="newStation"]');await setField(pg,'[data-rs="unit.br"]','甲分署');await setField(pg,'[data-rs="unit.grp"]','第一隊');await setField(pg,'[data-rs="unit.post"]','甲山港安檢所');await stTab(pg,'sv');
    /* 加到一半被系統關掉（第 4 張卡住時重新整理）：處理好的都要還在 */
    await ctx.route('**/__hang',()=>{});await pg.evaluate(()=>{const real=URL.createObjectURL;let n=0;URL.createObjectURL=f=>++n>3?location.origin+'/__hang':real.call(URL,f)});
    await pg.setInputFiles('[data-stph="*"]',pics(5));await pg.waitForFunction(()=>/4\/5/.test(document.querySelector('#busyText').textContent));await reopen(pg);
    let q=await db();ok(q.P&&q.P.photos.length===3&&q.P.photos.every(id=>q.D['photo:'+id])&&Object.keys(q.D).filter(k=>k.startsWith('photo:')).length===3,'加到一半被關掉：前面處理好的 3 張和剛新增的那一臺都還在，沒有多出來的孤兒照片');
    await pg.click('[data-act="openStation"]');await stTab(pg,'sv');ok(/3 張還沒分/.test(await pg.innerText('[data-act="sort"]')),'會勘頁說還有幾張沒分');
    await pg.setInputFiles('[data-stph="*"]',pics(3,3));await pg.waitForSelector('.tick .ph');q=await db();const I=q.P.photos;ok(I.length===6&&await tiles()===I.join()&&!q.P.pt&&/還沒分類（6）/.test(await pg.innerText('[data-so="f"]')),'一次加多張：直接到整理照片，6 張都等著分');
    ok(await pg.isDisabled('[data-so="to"]')&&/點照片打勾/.test(await dock()),'還沒打勾：說明怎麼做，不能移');
    await tick(0,1,2);await tick(2);ok(/已勾 2 張/.test(await dock())&&await tiles('.sel')===I.slice(0,2).join(),'點一下打勾、再點一下取消');
    await move('panel');q=await db();ok(pt(q,{[I[0]]:'panel',[I[1]]:'panel'})&&await tiles()===I.slice(2).join()&&/已把 2 張移到「面板」/.test(await dock()),'選了就移：分類存好，移走的從畫面消失');
    await pg.click('[data-act="soUndo"]');q=await db();ok(pt(q,{})&&await tiles()===I.join()&&await tiles('.sel')===I.slice(0,2).join(),'復原：放回來而且還勾著，可以馬上改移到別項');
    await move('host');await tick(0);await move('ant');q=await db();ok(pt(q,{[I[0]]:'host',[I[1]]:'host',[I[2]]:'ant'}),'改移到主機、另一張移到天線');
    await pg.selectOption('[data-so="f"]','*');ok(await tiles()===I.join()&&(await pg.$$eval('.tick .phk',e=>e.map(x=>x.textContent).join()))==='主機,主機,天線','看全部：縮圖上寫著在哪一項');
    await tick(2);await move('');q=await db();ok(pt(q,{[I[0]]:'host',[I[1]]:'host'}),'分錯的可以放回「其他」');
    await pg.click('[data-act="soBig"]');ok(await pg.$eval('.tick .ph',e=>e.getBoundingClientRect().width)>170,'放大：一排兩張');await pg.click('[data-act="soBig"]');
    await pg.selectOption('[data-so="f"]','host');ok(await tiles()===I.slice(0,2).join(),'只看主機的');await pg.setInputFiles('.tick [data-stph="host"]',pics(1,9));await pg.waitForFunction(()=>document.querySelectorAll('.tick .ph').length===3);q=await db();const N=q.P.photos[6];ok(q.P.pt[N]==='host','在「主機」裡加的照片直接歸主機');
    /* 刪除勾選的：確認兩次；取消、存不進去都不可以少照片 */
    await tick(2);await move('__del');await sleep(480);await pg.click('.sheet [data-r="0"]');await sleep(100);ok(await tiles('.sel')===N&&(await db()).D['photo:'+N],'刪除按取消：照片還在、還勾著');
    await jam(pg,true);await move('__del');await kill2(pg);await pg.waitForFunction(()=>/刪除失敗/.test(document.querySelector('#toast').textContent));await jam(pg,false);q=await db();ok(q.P.photos.length===7&&q.D['photo:'+N]&&(await tiles()).split(',').length===3,'刪除寫不進去：說明原因，畫面和資料都沒少');
    await move('__del');await kill2(pg);await pg.waitForFunction(()=>/已刪除 1 張/.test(document.querySelector('#toast').textContent));q=await db();ok(q.P.photos.join()===I.join()&&!q.D['photo:'+N]&&pt(q,{[I[0]]:'host',[I[1]]:'host'}),'刪除勾選的照片：圖檔、清單、分類一起清掉');
    await pg.selectOption('[data-so="f"]','');await pg.click('[data-act="soAll"]');ok(/已勾 4 張/.test(await dock()),'全選');await move('gnd');ok(await pg.isVisible('text=照片都分好了')&&await pg.isVisible('text=主機 2 張、接地 4 張')&&!(await pg.$('[data-so="to"]')),'都分好了：告訴使用者各幾張');
    await pg.setViewportSize({width:320,height:640});ok(await wide()<=0,'320 px 寬不會左右捲');await pg.click('main [data-act="openStation"]');ok(await pg.innerText('.title')==='甲山港安檢所'&&/2 張/.test(await pg.innerText('[data-svr="host"] .svr-cam'))&&/4 張/.test(await pg.innerText('[data-svr="gnd"] .svr-cam'))&&await wide()<=0,'回會勘清單：照片在各自那一列');await pg.setViewportSize({width:390,height:844});
    /* 饋線：線材與長度，選錯線會提醒 */
    const tip=()=>pg.innerText('[data-svr="feed"] [data-svn]');await pg.selectOption('[data-svs="fdr.len"]','70');ok(/超過 30 米：用 1\/2 饋線/.test(await tip()),'填了長度：提示用哪種線');await pg.selectOption('[data-svs="fdr.type"]','400');ok(/現在選的是 400/.test(await tip()),'70 米選 400：提醒');await pg.selectOption('[data-svs="fdr.type"]','1/2');ok(await tip()==='','選對了提示就消失');
    await pg.selectOption('[data-svs="fdr.type"]','400');await pg.selectOption('[data-svs="fdr.len"]','__own');await pg.fill('[data-rs="fdr.len"]','28');ok(await tip()==='','自己打長度：提示跟著變');await pg.fill('[data-rs="fdr.len"]','45');ok(/現在選的是 400/.test(await tip()),'打到超過 30 米：馬上提醒');
    await pg.selectOption('[data-svs="sv.feed"]','重拉');await pg.selectOption('[data-svs="sv.host"]','機櫃內');
    {const w=(await download(pg,async()=>{await pg.click('[data-act="stReport"]');await pg.click('.sheet [data-r="docx"]')})).buf.toString();ok(w.includes('線材 400、長度約 45 m')&&w.includes('電源不使用延長線'),'報告印出線材與長度')}
    await stTab(pg,'plan');await pg.fill('#stW','500');await pg.fill('#stD','400');await pg.click('[data-act="stRect"]');await pg.waitForSelector('#fcan svg');await pg.click('[data-act="fTool"][data-v="route"]');
    for(const [x,y] of [[1500,1000],[4500,1000]]){const r=await pg.$eval('#fcan svg',(sv,[x,y])=>{const m=sv.getScreenCTM(),q=sv.createSVGPoint();q.x=x;q.y=y;const r=q.matrixTransform(m);return [r.x,r.y]},[x,y]);await pg.mouse.click(...r);await sleep(80)}await pg.click('[data-act="fAct"][data-v="rtDone"]');
    q=await db();{const r=q.P.items[0].p.routes[0];ok(r.k==='feed'&&r.spec==='400','平面圖畫饋線：線材自動帶入')}await pg.click('.back');ok(/天線端、主機端/.test(await pg.innerText('main')),'材料：避雷器每條 2 組');
    /* 貼文字：從清單匯入 */
    await home(pg);await pg.click('[data-act="newStation"]');await pg.selectOption('[data-su]',{label:'甲分署 › 第一隊 › 甲山港安檢所'});await home(pg);const T='甲山\n機櫃：桌下右邊\n面板：原本位置\n饋線：重拉（400）、長度20米\n接地：數值ok\n電源：目前延長線、新增電源\n\n乙水\n機櫃：原本位置\n饋線：重拉（1/2）、長度70米\n\n<img src=x onerror=alert(1)>\n機櫃：<b>粗</b>\n爬梯：要借\n\n謝謝';
    await pg.click('[data-act="notes"]');ok(await pg.isHidden('#ntDock')&&await pg.isVisible('[data-act="ntPaste"]'),'還沒貼：只有貼上按鈕');
    await pg.evaluate(()=>{const c=navigator.clipboard;c.__r=c.readText;c.readText=()=>Promise.reject(new Error('no'))});await pg.click('[data-act="ntPaste"]');ok(/長按上面的框框/.test(await toast(pg)),'手機不給讀剪貼簿：說明怎麼貼');await pg.evaluate(()=>{delete navigator.clipboard.readText});
    await pg.evaluate(t=>navigator.clipboard.writeText(t),T);await pg.click('[data-act="ntPaste"]');await pg.waitForSelector('[data-ntb="2"]');q=await db();const id2=q.S[1].id;
    ok(await pg.$$eval('[data-ntb]',e=>e.length)===3&&await pg.$$eval('.ntb.ask',e=>e.map(x=>x.dataset.ntb).join())==='0'&&/新增 2 臺/.test(await dock())&&/還有 1 段/.test(await dock()),'三段；同單位有兩臺的那段要使用者選');
    ok(!(await pg.$('#ntOut img'))&&(await pg.innerText('[data-ntb="2"]')).includes('<b>粗</b>')&&/爬梯：要借/.test(await pg.innerText('[data-ntb="2"]'))&&/沒有用到的文字（1 行）[\s\S]*謝謝/.test(await pg.innerText('#ntOut')),'角括號當成文字；不認得的項目進備註、沒用到的字列出來');
    await pg.click('[data-act="ntGo"]');ok(/「甲山」要放到哪一臺/.test(await toast(pg))&&(await db()).S.length===2,'還沒選就按匯入：帶到那一段，什麼都不存');
    await pg.selectOption('[data-nt="0"]',q.S[0].id);ok(/會換掉原本的：機櫃內/.test(await pg.innerText('[data-ntb="0"]'))&&/會換掉原本的：45 m/.test(await pg.innerText('[data-ntb="0"]'))&&await pg.$eval('[data-nt="1"]',(e,v)=>[...e.options].find(o=>o.value===v).disabled,q.S[0].id),'選好後列出會被換掉的；同一臺不能再給別段');
    ok(/APX6500-003[\s\S]*甲分署 › 第一隊 › 乙水安檢所/.test(await pg.innerText('[data-ntb="1"]')),'新增的先看得到編號與單位');await setField(pg,'#ntDate','2026-12-01');ok(await pg.inputValue('[data-nt="0"]')===q.S[0].id,'改日期後剛才選的還在');
    await pg.setViewportSize({width:320,height:640});ok(await wide()<=0,'320 px 寬不會左右捲');await pg.setViewportSize({width:390,height:844});
    await jam(pg,true);await pg.click('[data-act="ntGo"]');await pg.waitForFunction(()=>/存不進去/.test(document.querySelector('#toast').textContent));await jam(pg,false);{const b=await db();ok(JSON.stringify(b.S)===JSON.stringify(q.S)&&/匯入 3 臺/.test(await dock()),'存不進去：資料沒變、文字和選好的都還在')}
    await pg.click('[data-act="ntGo"]');await pg.waitForSelector('[data-act="newStation"]');ok(/新增 2 臺、更新 1 臺/.test(await toast(pg))&&await pg.$$eval('.card',e=>e.length)===4,'匯入完回到清單');q=await db();{const [a,b,c,d]=q.S;
      ok(a.sv.host==='桌下右邊'&&a.sv.feed==='重拉'&&a.fdr.type==='400'&&a.fdr.len===20&&a.sv.gnd==='數值ok'&&a.sv.pwr==='目前延長線、新增電源'&&a.unit.post==='甲山港安檢所'&&a.sv.date!=='2026-12-01','原本那臺：文字裡有的換掉，單位和日期不動');
      ok(b.id===id2&&b.sv.host===''&&c.code==='APX6500-003'&&c.unit.post==='乙水安檢所'&&c.fdr.len===70&&c.fdr.type==='1/2'&&c.sv.date==='2026-12-01'&&d.sv.note==='爬梯：要借','沒選到的那臺不動；新增的編號、單位、日期正確')}
    /* 從某一臺點進來：沒寫單位名就是這一臺；離開再回來文字還在 */
    await pg.click(`.card[data-id="${id2}"]`);await stTab(pg,'sv');await pg.click('[data-act="notes"]');await pg.fill('#ntText','機櫃：牆上\n電源：原本的插座');ok(await pg.inputValue('[data-nt="0"]')===id2,'沒寫單位名：放進這一臺');await pg.click('.back');await pg.click('[data-act="notes"]');ok(await pg.inputValue('#ntText')==='機櫃：牆上\n電源：原本的插座','離開再回來：文字還在');
    await pg.click('[data-act="ntGo"]');await pg.waitForSelector('[data-svr="host"]');ok(await pg.innerText('.title')==='甲山港安檢所（APX6500-002）'&&await pg.inputValue('[data-svs="sv.host"]')==='牆上'&&/2\/7/.test(await pg.innerText('#svprog')),'匯入完回到這一臺的會勘清單，直接看得到');
    await pg.click('[data-act="notes"]');ok(await pg.inputValue('#ntText')==='','匯入成功後文字清空');await pg.fill('#ntText','今天天氣很好');ok(/看不出是哪些項目/.test(await pg.innerText('#ntOut'))&&await pg.isHidden('#ntDock'),'看不懂：說明要怎麼寫');await pg.click('[data-act="ntClear"]');ok(await pg.inputValue('#ntText')==='','清除文字');
    await ctx.close()}

  // ===== 10. 固定臺「平面圖」分頁：畫好之後也能匯入掃描檔、刪除（以前匯入只在還沒畫時才有，刪除藏在編輯頁最底下） =====
  if(want(10)){const ctx=await newCtx(browser);const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const db=async()=>{await sleep(450);const D=await kv(pg),of=c=>{const x=Object.values(D).find(x=>x&&x.code===c);return x&&D.projects.find(p=>p.radio===x.id)};return {D,a:of('APX6500-001'),b:of('APX6500-002')}},floors=p=>p.items.filter(i=>i.type==='floor'),J=p=>{const f=floors(p)[0].p;return JSON.stringify([f.FW,f.FD,f.walls,f.openings,f.objs,f.routes])};
    const put=async(x,y)=>{const r=await pg.$eval('#fcan svg',(sv,[x,y])=>{const m=sv.getScreenCTM(),q=sv.createSVGPoint();q.x=x;q.y=y;const r=q.matrixTransform(m);return [r.x,r.y]},[x,y]);await pg.mouse.click(...r);await sleep(60)};
    const pick=(name,text)=>pg.setInputFiles('#stScanIn',{name,mimeType:'application/octet-stream',buffer:Buffer.from(text)}),scan=async()=>{await pick('floor-0-scene.json',JSON.stringify(demoScene()));await pg.waitForSelector('[data-act="dxfUse"]')};
    const misc=async act=>{if(!await pg.isVisible(`[data-act="${act}"]`))await pg.click('details[data-sec="svmisc"] summary');await pg.click(`[data-act="${act}"]`)},del=()=>pg.click('[data-act="stPlanDel"]'),no=async()=>{await sleep(480);await pg.click('.sheet [data-r="0"]')};
    /* 001：一張照片、有設備和線的平面圖、一張 AI 效果圖、材料加進報價；002 是它的複本，用來確認刪除不會動到別臺 */
    await pg.click('[data-act="newStation"]');await stTab(pg,'sv');await pg.setInputFiles('#stPhotoIn',{name:'s.png',mimeType:'image/png',buffer:photoPNG(80,60)});await pg.waitForSelector('[data-act="stPhoto"] img[src^="data:image"]');
    await stTab(pg,'plan');ok(await pg.isVisible('label[for="stScanIn"]')&&!(await pg.$('[data-act="stPlanDel"]')),'還沒畫：有匯入，沒有東西可以刪');
    await pg.fill('#stW','500');await pg.fill('#stD','400');await pg.click('[data-act="stRect"]');await pg.waitForSelector('#fcan svg');await put(1500,500);await pg.click('[data-act="fTool"][data-v="route"]');await put(1500,1000);await put(4500,1000);await pg.click('[data-act="fAct"][data-v="rtDone"]');if(!await pg.isVisible('[data-v="rtWork"]'))await pg.click('details[data-sec="froute"] summary');await pg.click('[data-act="fAct"][data-v="rtWork"]');
    await misc('dupItem');await sleep(300);await misc('delItem');await kill2(pg);await pg.waitForSelector('[data-act="stPlanDel"]');let q=await db();ok(await pg.innerText('.title')==='APX6500-001'&&/另一個版本/.test(await toast(pg))&&floors(q.a).length===1&&floors(q.a)[0].p.objs.length===1,'在編輯頁刪掉另一個版本：回到這臺的平面圖分頁，原本那張還在');
    await stTab(pg,'info');await pg.click('[data-act="stCopy"]');await pg.waitForSelector('.sheet [data-r="1"]');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>document.querySelector('.title').textContent==='APX6500-002');await stTab(pg,'plan');
    ok(await pg.isVisible('label[for="stScanIn"]')&&await pg.isVisible('[data-act="stPlanDel"]'),'畫好之後，分頁上有「匯入掃描檔」和「刪除平面圖」');
    {const bx=await pg.$$eval('label[for="stScanIn"],[data-act="stPlanDel"]',e=>e.map(x=>{const r=x.getBoundingClientRect();return [r.top,r.height,x.scrollWidth>x.clientWidth]}));await pg.setViewportSize({width:320,height:640});const w=await pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth);await pg.setViewportSize({width:390,height:844});ok(bx.length===2&&bx[0][0]===bx[1][0]&&bx.every(b=>b[1]>=44&&!b[2])&&w<=0,'兩個按鈕並排、手指按得到，320 px 寬不會左右捲')}
    await pg.click('.stplan');await pg.waitForSelector('#fcan svg');if(!await pg.isVisible('label[for="renderIn"]'))await pg.click('details[data-sec="svmisc"] summary');await pg.setInputFiles('#renderIn',{name:'r.png',mimeType:'image/png',buffer:photoPNG(64,48)});await pg.waitForSelector('[data-act="renderView"] img[src^="data:image"]');await pg.click('.back');
    q=await db();const p0=J(q.b),a0=J(q.a),rid=floors(q.b)[0].renders[0].id,wk=q.b.items.length-1;ok(q.D['photo:'+rid]&&wk>3&&q.b.photos.length===1,'測試資料：效果圖、報價材料、照片都在');
    /* 匯入：選錯檔案、只看預覽都不動原本的圖；真的要換才問一次，換了還能復原 */
    await pick('note.txt','這不是掃描檔');await pg.waitForSelector('.dx .warn');await pg.click('.back');ok(await pg.isVisible('.stplan svg')&&J((await db()).b)===p0,'選錯檔案：說明原因，原本的圖沒有動');
    await scan();ok(await pg.isVisible('text=門 1・窗 1'),'匯入先看預覽');await pg.click('.back');ok(await pg.isVisible('.stplan svg')&&J((await db()).b)===p0,'只看預覽就返回：原本的圖沒有動');
    await scan();await pg.click('[data-act="dxfUse"]');ok(/設備[\s\S]*配線[\s\S]*復原/.test(await pg.innerText('.sheet')),'換掉畫好的圖之前先問，寫出設備和配線也會換掉');await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('#fcan svg');
    {const f=floors((await db()).b)[0].p;ok(f.openings.length===2&&!f.objs.length&&!(f.routes||[]).length,'按匯入：換成掃描檔的平面圖')}await pg.click('[data-act="fAct"][data-v="undo"]');ok(J((await db()).b)===p0,'按「復原」：原本的圖回來，設備和線都在');await pg.click('.back');
    /* 刪除：問兩次；取消、存不進去都不會少東西 */
    await del();await sleep(480);ok(/APX6500-002/.test(await pg.innerText('.sheet')),'刪除前寫出是哪一臺');await no();await del();await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.sheet .kill');await no();ok(await pg.isVisible('.stplan svg')&&J((await db()).b)===p0,'兩次確認裡任何一次按取消都不會刪');
    await jam(pg,true);await del();await kill2(pg);await pg.waitForFunction(()=>/刪除失敗/.test(document.querySelector('#toast').textContent));await jam(pg,false);q=await db();ok(await pg.isVisible('.stplan svg')&&J(q.b)===p0&&q.D['photo:'+rid],'存不進去：說刪除失敗，圖和效果圖都還在');
    await del();await kill2(pg);await pg.waitForSelector('#stW');ok(/已刪除/.test(await toast(pg))&&await pg.isVisible('label[for="stScanIn"]'),'刪完停在同一頁，可以馬上重新匯入或建立');
    await reopen(pg);q=await db();ok(!floors(q.b).length&&!q.D['photo:'+rid]&&q.b.items.length===wk&&q.b.photos.length===1&&q.D['photo:'+q.b.photos[0]]&&J(q.a)===a0,'重新開啟：平面圖和它的效果圖刪掉了，照片、報價材料、別臺都還在');
    await pg.click('.card:has-text("APX6500-002")');await stTab(pg,'plan');await pick('floor-0-scene.json',JSON.stringify(demoScene()));await pg.waitForSelector('#fcan svg');ok(!(await pg.$('.sheet'))&&floors((await db()).b)[0].p.openings.length===2,'刪掉後重新匯入：不用先建房間，也不用再確認');
    /* 有兩個版本時刪第一張，畫面會換成第二張：要講清楚，不然會以為沒刪掉 */
    await misc('dupItem');await sleep(300);await pg.click('.back');await del();await kill2(pg);await pg.waitForFunction(()=>/另一個版本/.test(document.querySelector('#toast').textContent));ok(await pg.isVisible('.stplan svg')&&floors((await db()).b).length===1,'還有另一個版本：說明現在顯示的是另一張');
    await ctx.close()}

  // ===== 11. 搬家：用真正的 v20 在丈量大師建資料，換新版後匯出搬家檔，在無線電大師匯入 =====
  let v20=null;try{v20=execFileSync('git',['show',V20+':index.html'],{cwd:ROOT,maxBuffer:64<<20}).toString()}catch(e){}
  if(!want(11));else if(!v20)skip(`找不到 v20（${V20}），不跑搬家測試`);else{
    const ctx=await newCtx(browser);oldHtml=v20;let pg=await open(ctx,URL0);pg.setDefaultTimeout(8000);const imp=async(g,b)=>{if(!await g.$('#importIn'))await g.click('[data-act="settings"]');await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:Buffer.isBuffer(b)?b:Buffer.from(JSON.stringify(b))});await g.waitForSelector('#busy:not(.on)',{state:'attached'});await sleep(450);return toast(g)};
    /* 門窗案場一個（含照片）、固定臺兩臺（001 有單位、會勘紀錄、分類過又畫了標註的照片、平面圖；002 只有單位）、公司名稱 */
    await pg.click('[data-act="settings"]');await setField(pg,'[data-sf="co.name"]','甲單位');await home(pg);
    await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','王先生');await pg.setInputFiles('#photoIn',{name:'a.png',mimeType:'image/png',buffer:photoPNG(64,48)});await pg.waitForSelector('.ph img[src^="data:image"]');await home(pg);
    await radioOn(pg);await pg.click('[data-act="newStation"]');await setField(pg,'[data-rs="unit.br"]','甲分署');await setField(pg,'[data-rs="unit.post"]','甲山');await setField(pg,'[data-rs="sn"]','SN-1');await stTab(pg,'sv');await pg.selectOption('[data-svs="sv.host"]',{index:1});
    await pg.setInputFiles('[data-stph="host"]',{name:'h.png',mimeType:'image/png',buffer:photoPNG(800,600)});await pg.waitForSelector('[data-act="stPhoto"] img[src^="data:image"]');await pg.click('[data-act="stPhoto"]');await peReady(pg);await pg.click('.pe-tools [data-v="arrow"]');
    {const q=await peRect(pg);await pg.mouse.move(q[0]+q[2]*.2,q[1]+q[3]*.3);await pg.mouse.down();await pg.mouse.move(q[0]+q[2]*.7,q[1]+q[3]*.6,{steps:3});await pg.mouse.up()}await pg.click('.pe [data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});
    await stTab(pg,'plan');await pg.setInputFiles('#stScanIn',{name:'s.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(demoScene()))});await pg.click('[data-act="dxfUse"]');await pg.waitForSelector('#fcan svg');await pg.click('.back');await home(pg);await pg.click('[data-act="newStation"]');await sleep(600);
    /* 換新版：舊資料一個字都沒變，畫面上有搬家的步驟 */
    const a=await kv(pg);oldHtml=null;await reopen(pg);await sleep(300);const b=await kv(pg);
    ok(Object.keys(a).filter(k=>k!=='settings').every(k=>JSON.stringify(a[k])===JSON.stringify(b[k]))&&Object.keys(a).length===Object.keys(b).length,'v20 → 新版：案場、照片、固定臺一個字都沒變');
    ok(await pg.isVisible('text=無線電已經獨立成新的 App')&&!(await pg.$('[data-act="rClear"]')),'新版的固定臺頁：有搬家步驟；還沒匯出過，不出現刪除按鈕');
    await pg.evaluate(()=>{window.__sh=0;navigator.canShare=()=>true;navigator.share=async()=>{window.__sh++;throw new DOMException('x','AbortError')}});await pg.click('[data-act="rMove"]');await pg.waitForFunction(()=>window.__sh===1);await sleep(500);ok(!(await pg.$('[data-act="rClear"]')),'匯出時按取消：不當成已經匯出');await pg.evaluate(()=>{delete navigator.canShare;delete navigator.share});
    const mv=await download(pg,()=>pg.click('[data-act="rMove"]')),M=JSON.parse(mv.buf.toString()),sp=b.projects.find(p=>p.radio);await sleep(500);
    ok(/無線電搬家檔/.test(mv.name)&&M.app==='mw-measure'&&M.radio.stations.length===2&&M.projects.length===1&&M.projects[0].id===sp.id&&Object.keys(M.photos).join()===sp.photos.join()&&!!M.edits[sp.photos[0]]&&!/王先生/.test(mv.buf.toString())&&Object.keys(M.settings).sort().join()==='co,logo,wp','搬家檔只有固定臺、會勘照片（含標註）、平面圖和圖框資料，沒有門窗案場');
    ok(!!(await pg.$('[data-act="rClear"]')),'匯出過之後，才出現「刪除丈量大師裡的無線電資料」');
    /* 新 App：iPhone 加入主畫面後，資料和丈量大師是分開的（這裡用另一個瀏覽器環境模擬） */
    const c2=await newCtx(browser);let g=await open(c2,URLR);g.setDefaultTimeout(8000);await g.setInputFiles('#importIn',{name:'m.json',mimeType:'application/json',buffer:mv.buf});await g.waitForSelector('[data-act="openStation"]');await sleep(400);let t=await toast(g),K=await kv(g);
    ok(/新增 2、更新 0 臺、照片 1 張/.test(t)&&!/沒有匯入|不在檔案裡/.test(t),'第一次打開就能選搬家檔：'+t);
    const F=p=>JSON.stringify(p.items.map(i=>[i.id,i.type,i.loc,i.p])),/* v34 起每一臺多一格 na（空著的原因） */S=o=>Object.entries(o).filter(([k])=>k.startsWith('radio:st:')).map(([k,{na,...x}])=>[k,x]).sort();
    ok(JSON.stringify(S(K))===JSON.stringify(S(b))&&K.projects.length===1&&F(K.projects[0])===F(sp)&&JSON.stringify(K.projects[0].pt)===JSON.stringify(sp.pt)&&K['photo:'+sp.photos[0]]===b['photo:'+sp.photos[0]]&&JSON.stringify(K['pe:'+sp.photos[0]])===JSON.stringify(b['pe:'+sp.photos[0]])&&K.settings.co.name==='甲單位','搬過來的設備、會勘紀錄、照片分類、標註、平面圖、圖框資料都和原本一樣');
    ok(!(await g.$('#importIn'))&&!(await g.isVisible('text=從「丈量大師」把資料搬過來')),'搬完之後，搬家說明就不見了');
    t=await imp(g,mv.buf);ok(/新增 0、更新 0 臺，2 臺手機上的比較新/.test(t)&&JSON.stringify(S(await kv(g)))===JSON.stringify(S(b)),'同一份再匯入一次：不重複、不覆蓋');
    /* 在新 App 只改平面圖（刪掉一件東西也算）和照片標註，再匯入舊的搬家檔：不可以被蓋回去 */
    await g.click('[data-act="openStation"]:has-text("APX6500-001")');await stTab(g,'plan');await g.click('.stplan');await g.waitForSelector('#fcan svg');await g.click('[data-act="fTool"][data-v="dev"]');{const xy=await g.$eval('#fcan svg',v=>{const m=v.getScreenCTM(),q=v.createSVGPoint();q.x=1500;q.y=1500;const r=q.matrixTransform(m);return [r.x,r.y]});await g.mouse.click(...xy)}await sleep(600);
    const now=F((await kv(g)).projects[0]);ok(now!==F(sp),'新 App 裡改了平面圖');await g.click('.back');await home(g);t=await imp(g,mv.buf);ok(/2 臺手機上的比較新/.test(t)&&F((await kv(g)).projects[0])===now,'只改過平面圖的那臺也算比較新：匯入舊檔案不會被蓋回去');
    /* 舊 App 又改了一次再搬：設備換成新的，新 App 裡多拍的照片留著 */
    await g.click('[data-act="openStation"]:has-text("APX6500-001")');await stTab(g,'sv');await g.setInputFiles('[data-stph="ant"]',{name:'n.png',mimeType:'image/png',buffer:photoPNG(40,30)});await g.waitForFunction(()=>document.querySelectorAll('[data-act="stPhoto"] img[src^="data:image"]').length===2);await sleep(500);await home(g);
    {const M2=JSON.parse(JSON.stringify(M)),x=M2.radio.stations.find(x=>x.code==='APX6500-001');x.updated='2099-01-01T00:00:00.000Z';x.sn='SN-2';t=await imp(g,M2);K=await kv(g);const y=Object.values(K).find(v=>v&&v.code==='APX6500-001'),p=K.projects.find(p=>p.radio===y.id);
      ok(/新增 0、更新 1 臺，1 臺手機上的比較新.*照片 1 張.*原有的 1 張照片也留著/.test(t)&&y.sn==='SN-2'&&p.photos.length===2&&p.photos.every(id=>K['photo:'+id])&&Object.values(p.pt).sort().join()==='ant,host'&&K.projects.length===1,'檔案裡的比較新：設備更新，手機上多拍的照片和分類都留著：'+t)}
    /* 完整備份（含門窗）：只收無線電，並講清楚還有幾個沒收 */
    {const full=await download(pg,async()=>{await pg.click('[data-act="settings"]');await pg.click('main [data-act="backupAll"]')}),c3=await newCtx(browser),h=await open(c3,URLR);t=await imp(h,full.buf);K=await kv(h);ok(/新增 2/.test(t)&&/另外 1 個門窗案場沒有匯入/.test(t)&&K.projects.length===1&&Object.keys(K).filter(k=>k.startsWith('photo:')).length===1,'丈量大師的完整備份：只收無線電，說明門窗案場沒有匯入：'+t);
      t=await imp(h,{app:'mw-measure',v:3,projects:[{id:'p1',name:'只有門窗',items:[],photos:[]}]});ok(/沒有無線電資料/.test(t)&&/匯出搬家檔/.test(t),'沒有無線電的備份：告訴使用者要去哪裡匯出');t=await imp(h,{app:'別的',projects:[]});ok(/這不是無線電大師的備份檔/.test(t),'別的檔案：說明不是備份檔');
      t=await imp(h,{app:'mw-radio',v:3,projects:[],radio:{v:1,stations:[{id:'u1',kind:'以後才有的',code:'Z-1'},{id:'u2',kind:'fixed',code:'APX6500-050'}]}});ok(/新增 1、更新 0 臺/.test(t)&&/1 臺是較新版本的/.test(t)&&!(await kv(h))['radio:st:u1'],'認不得的設備種類：不硬當成固定臺，講出有幾臺：'+t);
      /* 單一臺備份：傳到另一支手機 */
      await h.click('[data-act="openStation"]:has-text("APX6500-001")');const one=await download(h,()=>h.click('[data-act="stBackup"]')),O=JSON.parse(one.buf.toString());ok(/^甲山（APX6500-001）_備份_\d{4}-\d\d-\d\d\.json$/.test(one.name)&&O.app==='mw-radio'&&O.radio.stations.length===1&&O.projects.length===1&&Object.keys(O.photos).length===1&&O.settings===undefined,'備份這一臺：只有那一臺的資料、照片、平面圖：'+one.name);
      t=await imp(pg,one.buf);ok(/請打開無線電大師匯入/.test(t),'把無線電大師的備份拿到丈量大師匯入：說明要去哪裡匯入');
      const c4=await newCtx(browser),j=await open(c4,URLR);t=await imp(j,one.buf);ok(/新增 1、更新 0 臺、照片 1 張/.test(t)&&(await kv(j)).projects.length===1,'另一支手機匯入單一臺');await c4.close();await c3.close()}
    /* 兩個 App 開在同一個瀏覽器：各有各的資料庫 */
    {const r2=await open(ctx,URLR);ok(await r2.isVisible('text=還沒有固定臺')&&!Object.keys(await kv(r2,'radio:st:')).length,'同一個瀏覽器：無線電大師看不到、也不會動到丈量大師的資料');await r2.click('[data-act="newStation"]');await sleep(500);await r2.close();ok(Object.keys(await kv(pg,'radio:st:')).length===2,'在無線電大師新增，丈量大師不受影響')}
    /* 確認都搬好了才刪：問兩次；門窗案場和它的照片都還在，之後點 5 下只剩新網址 */
    await home(pg);await pg.click('[data-act="rClear"]');await kill2(pg);await pg.waitForSelector('[data-act="newProject"]');await sleep(600);K=await kv(pg);
    ok(!Object.keys(K).some(k=>/^(radio:|pe:)/.test(k))&&K.projects.length===1&&K.projects[0].name==='王先生'&&K['photo:'+K.projects[0].photos[0]]&&Object.keys(K).filter(k=>k.startsWith('photo:')).length===1&&!(await pg.$('[data-act="homeMode"]')),'刪除丈量大師裡的無線電資料：門窗案場和照片都還在');
    await reopen(pg);for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');ok(await pg.isVisible('.sheet >> text=無線電大師'),'搬完之後點 5 下：只告訴新網址');await c2.close();await ctx.close()}

  // ===== 12. 離線快取：兩個 App 在同一個網域，各管各的 =====
  if(want(12)){let ver='',lib='',wait=60000;/* 要先下載的元件（PDF、3D）換成假的：測試環境連不到外網。lib＝空的不下載、ok 下載得到、hang 連上了卻一直沒有回應（訊號很差）。等待的時間縮短，不然要跑好幾分鐘 */
    const swOf=t=>{t=t.replace(/const CDN_WARM = \[[\s\S]*?\];/,`const CDN_WARM = [${lib?`'http://localhost:${port}/lib.js'`:''}];`).replace('60000',wait).replace('2000 *','20 *');return ver?t.replace(/const VERSION = '[^']+'/,`const VERSION = '${ver}'`):t},socks=new Set(),s2=http.createServer((q,r)=>{const u=q.url.split('?')[0];
      if(u==='/lib.js'){if(lib==='ok'){r.writeHead(200,{'content-type':MIME['.js']});r.end('1')}return}
      if(u==='/sw.js'||u==='/radio/sw.js'){r.writeHead(200,{'content-type':MIME['.js'],'cache-control':'no-store'});return r.end(swOf(u==='/sw.js'?fs.readFileSync(path.join(ROOT,'sw.js'),'utf8'):RAD['sw.js']))}handler(q,r)});s2.on('connection',c=>{socks.add(c);c.on('close',()=>socks.delete(c))});
    await new Promise(r=>s2.listen(0,'127.0.0.1',r));const port=s2.address().port,U=`http://localhost:${port}/`,down=()=>new Promise(r=>{s2.close(r);for(const c of socks)c.destroy()}),up=()=>new Promise(r=>s2.listen(port,'127.0.0.1',r));
    const ctx=await newCtx(browser,{serviceWorkers:'allow'}),p1=await ctx.newPage(),keys=()=>p1.evaluate(()=>caches.keys().then(k=>k.sort().join())),
      /* 要指定哪一個：無線電大師的還沒登記時，瀏覽器會拿丈量大師的來回答 */
      ready=(p,sc)=>p.evaluate(async sc=>{for(let i=0;i<200;i++){const r=await navigator.serviceWorker.getRegistration(sc);if(r&&new URL(r.scope).pathname===sc&&r.active&&r.active.state==='activated')return true;await new Promise(d=>setTimeout(d,50))}return false},sc);
    const V=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8').match(/VERSION = '([^']+)'/)[1];await p1.goto(U);await ready(p1,'/');ok((await keys()).includes('core-'+V),'丈量大師：離線快取裝好了');
    await down();const p0=await ctx.newPage();let e1='';try{await p0.goto(U+'radio/',{timeout:9000})}catch(e){e1=String(e)}await sleep(300);ok(e1&&!/丈量大師/.test(await p0.title()),'沒開過無線電大師就斷線：打不開就是打不開，不會跳出丈量大師頂替');
    await p0.close();await up();const p2=await ctx.newPage();await p2.goto(U+'radio/');ok(await ready(p2,'/radio/')&&await p2.title()==='無線電大師','無線電大師：有自己的離線程式');{const k=await keys();ok(k.includes('radio-core-'+V)&&k.split(',').includes('core-'+V),'兩個 App 的快取都在：'+k)}
    await down();await p1.goto(U);ok(await p1.title()==='丈量大師'&&await p1.isVisible('[data-act="newProject"]'),'離線打開丈量大師');await p2.goto(U+'radio/');ok(await p2.title()==='無線電大師'&&await p2.isVisible('[data-act="newStation"]'),'離線打開無線電大師');await up();
    /* 只有丈量大師更新：清掉自己的舊快取，不可以動到無線電大師的 */
    ver='v999';await p1.goto(U);await p1.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration('/');await r.update();for(let i=0;i<100&&!(await caches.keys()).every(k=>!/^core-/.test(k)||k==='core-v999');i++)await new Promise(d=>setTimeout(d,50))});
    {const k=(await keys()).split(',');ok(k.includes('core-v999')&&!k.includes('core-'+V)&&k.includes('radio-core-'+V),'丈量大師更新後只清自己的舊快取：'+k.join())}
    await ctx.close();
    /* 元件還在下載時：重開 App 不可以跟著等（v30 以前剛更新完重開，畫面會空白到下載完）；更新不可以把下載過的丟掉；一直沒有回應也不可以擋住下一版 */
    const two=[['丈量大師',U,'','/'],['無線電大師',U+'radio/','radio-','/radio/']],has=(p,n)=>p.evaluate(async([n,u])=>!!(await caches.has(n)&&await (await caches.open(n)).match(u)),[n,U+'lib.js']),till=async f=>{for(let i=0;i<80;i++){if(await f())return true;await sleep(100)}return false},
      /* 不用 newCtx：它會攔外部網址，攔截開著時 Chromium 每次重新載入都把離線程式整個重裝，就測不出「下次打開再補」 */
      fresh=async u=>{const c=await browser.newContext({serviceWorkers:'allow'}),p=await c.newPage();await p.goto(u);await p.waitForFunction(()=>navigator.serviceWorker.controller);return {c,p}},
      up1=(p,sc)=>p.evaluate(s=>navigator.serviceWorker.getRegistration(s).then(r=>r.update()).then(()=>1),sc),only=(p,pre,v)=>till(()=>p.evaluate(([a,n])=>caches.keys().then(k=>k.includes(a+n)&&k.filter(x=>x.startsWith(a)).length===1),[pre+'core-',v]));
    ver='';lib='hang';await Promise.all(two.map(async([nm,u])=>{const {c,p}=await fresh(u),t=Date.now();let e='';try{await p.reload({timeout:6000})}catch(x){e='，'+String(x).split('\n')[0]}ok(!e&&await p.title()===nm,`${nm}：元件還在下載，重開 App 不用等（${Date.now()-t} 毫秒${e}）`);await c.close()}));
    lib='ok';const T=await Promise.all(two.map(async([nm,u,pre])=>{const x=await fresh(u);ok(await till(()=>has(x.p,pre+'cdn-'+V)),nm+'：第一次打開，元件會在背景下載好');return x}));
    ver='v998';lib='hang';await Promise.all(two.map(async([nm,,pre,sc],i)=>{const {c,p}=T[i];await up1(p,sc);ok(await only(p,pre,'v998')&&await has(p,pre+'cdn-v998'),nm+'：更新以後，下載過的元件還在，到沒有訊號的地方一樣能用');await c.close()}));
    ver='';wait=300;const W=await Promise.all(two.map(async([,u])=>{const x=await fresh(u);await x.p.reload();return x}));
    ver='v997';await Promise.all(two.map(async([nm,,pre,sc],i)=>{const {c,p}=W[i];await up1(p,sc);ok(await only(p,pre,'v997'),nm+'：元件一直下載不下來，下一版照樣接得了手')}));
    await sleep(2200);lib='ok';await Promise.all(two.map(async([nm,,pre],i)=>{const {c,p}=W[i],no=!(await has(p,pre+'cdn-v997'));await reopen(p);ok(no&&await till(()=>has(p,pre+'cdn-v997')),nm+'：上次沒下載完的，下次打開會再補');await c.close()}));
    await down()}

  // ===== 13. 車裝臺（無線電大師）：選車種、建議位置、平面圖方向鍵、照片、報告與圖檔、備份 =====
  if(want(13)){const ctx=await newCtx(browser);let pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const st=async(g=pg)=>{await sleep(450);return Object.values(await kv(g,'radio:st:')).filter(x=>x.kind==='car').sort((a,b)=>a.code.localeCompare(b.code))},hint=k=>pg.$eval(`[data-svs="car.${k}"]`,e=>e.options[e.selectedIndex].text),svg=()=>pg.$eval('#mbcan svg',e=>e.outerHTML);
    await pg.click('[data-act="homeMode"][data-m="car"]');ok(await pg.isVisible('text=還沒有車裝臺'),'車裝臺分頁');await pg.click('[data-act="newStation"]');ok((await st())[0].code==='APX6500-V001'&&await pg.isVisible('[data-kd="type"]'),'新增車裝臺：先看車輛資料，自動編號');
    /* 沒選車種就到架設位置：看圖選 */
    await stTab(pg,'sv');ok(await pg.$$eval('[data-act="mbType"] svg',e=>e.length)===5,'沒選車種：看圖選五種車');await pg.click('[data-act="mbType"][data-v="sedan"]');await pg.waitForSelector('#svrows');
    ok(await hint('host')==='建議：副駕駛座下面'&&await hint('ant')==='建議：後車廂右側（夾式）','轎車的建議：主機在副駕駛座下，天線夾後車廂右側');
    await pg.selectOption('[data-svs="car.host"]','駕駛座下面');ok(await hint('ant')==='建議：後車廂左側（夾式）'&&(await st())[0].car.host==='駕駛座下面','主機改到駕駛座下，天線的建議跟著換到左側');
    await pg.selectOption('[data-svs="car.host"]','副駕駛座下面');await pg.click('[data-svr="cpanel"] [data-act="svHint"]');ok((await st())[0].car.panel==='中控臺下方','單獨一項按「確認」');
    await pg.click('[data-act="mbAll"]');{const x=(await st())[0];ok(x.car.ant==='後車廂右側（夾式）'&&x.car.pwr==='直接接電瓶'&&/架設位置 6\/6/.test(await pg.innerText('.tabs'))&&!(await pg.$('[data-act="mbAll"]')),'全部照建議：六項都完成')}
    /* 自己打的位置：打字時不重畫，接著點別的不會落空 */
    await pg.selectOption('[data-svs="car.gps"]','__own');await pg.fill('[data-rs="car.gps"]','車頂天窗旁');await pg.selectOption('[data-svs="car.wifi"]','中央扶手旁');{const x=(await st())[0];ok(x.car.gps==='車頂天窗旁'&&x.car.wifi==='中央扶手旁','自己打的位置有存到，接著選別項也有存到')}
    /* 照片掛在項目下面；車子的照片不記座標 */
    {const b=Buffer.from(await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=400;const x=c.getContext('2d');x.fillStyle='#888';x.fillRect(0,0,600,400);return c.toDataURL('image/jpeg',.9).split(',')[1]}),'base64');
      await pg.setInputFiles('[data-stph="cant"]',{name:'a.jpg',mimeType:'image/jpeg',buffer:EX.into(b,{gps:EX.gps('N',[[24,1],[30,1],[0,1]],'E',[[120,1],[30,1],[0,1]])})})}await pg.waitForSelector('[data-svr="cant"] img[src^="data:image"]');{await sleep(450);const D=await kv(pg),p=D.projects.find(p=>p.radio);ok(Object.values(p.pt).join()==='cant'&&!Object.keys(p.pg||{}).length&&!(await pg.isVisible('text=北緯')),'天線的照片放在天線那一項；不記座標')}
    await pg.click('[data-svr="cant"] [data-act="stPhoto"]');await peReady(pg);ok(!(await pg.$('.pe [data-e="geo"]')),'照片編輯器打得開，沒有座標按鈕');await pg.click('.pe [data-e="cancel"]');await pg.waitForSelector('.pe',{state:'detached'});
    /* 一次加兩張、打勾分到 GPS：分類頁列的是車裝臺的項目 */
    await pg.setInputFiles('[data-stph="*"]',[1,2].map(i=>({name:`b${i}.png`,mimeType:'image/png',buffer:photoPNG(80,60)})));await pg.waitForSelector('.tick .ph');for(const i of [0,1])await pg.click(`.tick .ph >> nth=${i}`);const sorts=await pg.$$eval('[data-so="to"] option',e=>e.map(o=>o.value).filter(Boolean));await pg.selectOption('[data-so="to"]','cgps');
    {await sleep(450);const p=(await kv(pg)).projects.find(p=>p.radio);ok(['chost','cpanel','cant','cgps','cwifi','cpwr'].every(k=>sorts.includes(k))&&!sorts.includes('host')&&Object.values(p.pt).sort().join()==='cant,cgps,cgps','一次加多張：打勾分到 GPS，選單只有車裝臺的項目：'+sorts)}await pg.click('.back');
    /* 平面圖：點圖選設備、方向鍵點一下／按住、放回、從選單換位置 */
    await stTab(pg,'plan');ok(await pg.isVisible('.dock [data-kd="f"]')&&/自己打的位置/.test(await pg.innerText('main')),'平面圖：底下有操作列；自己打的位置會提醒要移');
    await pg.locator('#mbcan [data-obj="ant"]').last().click({force:true});ok(await pg.$eval('[data-kd="f"]',e=>e.value)==='ant'&&/無線電天線/.test(await pg.innerText('main .stack')),'點圖上的天線就選到天線');
    const s0=await svg();await pg.click('[data-nud="-1,0"]');ok((await st())[0].car.pos.ant.join()==='-50,0'&&await svg()!==s0,'點一下方向鍵：移 5 公分，圖跟著變');
    {const b=await pg.locator('[data-nud="0,-1"]').boundingBox();await pg.mouse.move(b.x+9,b.y+9);await pg.mouse.down();await sleep(1000);await pg.mouse.up();const y=(await st())[0].car.pos.ant[1];ok(y<=-200&&y>=-900,'按住方向鍵會一直走：'+y);const k=await pg.locator('[data-nud="0,1"]');await k.click();await k.click();await k.click();ok((await st())[0].car.pos.ant[1]===y+150,'連續快點三下，三下都有算')}
    await pg.click('[data-act="mbHome"]');ok(!(await st())[0].car.pos.ant&&await pg.isDisabled('[data-act="mbHome"]'),'放回原位');await pg.selectOption('[data-kd="at"]','車頂中間（吸盤式）');ok((await st())[0].car.ant==='車頂中間（吸盤式）'&&/鐵的才吸得住/.test(await pg.innerText('main')),'在平面圖換位置，說明跟著換');
    await pg.selectOption('[data-kd="f"]','panel');await pg.selectOption('[data-kd="at"]','__own');ok(await pg.evaluate(()=>document.activeElement.dataset.rs)==='car.panel','選「自己打」：跳到架設位置，游標已經在欄位裡');await pg.keyboard.type('排檔桿前面');await stTab(pg,'info');ok((await st())[0].car.panel==='排檔桿前面','打完直接換分頁也有存到');
    /* 車輛資料、尺寸 */
    await setField(pg,'[data-rs="car.plate"]','abc-1234');await pg.click('summary:has-text("實車尺寸")');await setField(pg,'[data-rs="car.L"]','4800');await setField(pg,'[data-rs="car.W"]','12');{const x=(await st())[0];ok(x.car.L===4800&&x.car.W===null,'車長有存；不合理的車寬不收')}
    /* 匯出：圖片、CAD、Word、PDF */
    await stTab(pg,'plan');{const a=await download(pg,()=>pg.click('[data-act="mbPNG"]')),w=a.buf.readUInt32BE(16);ok(/^abc-1234_.*車子平面圖\.png$/.test(a.name)&&w>=1900,`平面圖存成圖片，檔名用車牌（${a.name}），寬 ${w}`);const c=await download(pg,()=>pg.click('[data-act="mbDXF"]')),t=c.buf.toString();ok(/\.dxf$/.test(c.name)&&['T-COMM-ANTN','E-POWR-CIRC','Q-VHCL-BODY'].every(l=>t.includes(l))&&!/\nHIT\n/.test(t),'匯出 CAD：設備、線、車身分圖層')}
    const rep=async k=>download(pg,async()=>{await pg.click('[data-act="stReport"]');await pg.click(`.sheet [data-r="${k}"]`)});{const w=await rep('docx'),t=w.buf.toString();ok(/架設報告\.docx$/.test(w.name)&&t.includes('無線電車裝臺架設報告')&&t.includes('車頂中間（吸盤式）')&&t.includes('abc-1234')&&t.includes('word/media/image1'),'架設報告 Word');if(JSPDF){const p=await rep('pdf');ok(p.buf.slice(0,5).toString()==='%PDF-'&&p.buf.length>1e5,'架設報告 PDF')}else skip('沒有 jsPDF，不測架設報告 PDF')}
    /* 換車種：新車沒有的位置要重選 */
    await stTab(pg,'info');await pg.selectOption('[data-kd="type"]','truck');await sleep(100);ok(/位置要重選/.test(await toast(pg))&&!(await st())[0].car.host&&(await st())[0].car.panel==='排檔桿前面','換成卡旺：主機要重選，自己打的留著：'+await toast(pg));
    await stTab(pg,'sv');ok(await hint('host')==='建議：座椅後面（副駕駛側）'&&/引擎多半在副駕駛座下面/.test(await pg.innerText('[data-svr="chost"]')),'卡旺：建議放座椅後面，並說明原因');
    /* 複製、備份單一臺、另一支手機匯入、刪除 */
    await stTab(pg,'info');await pg.click('[data-act="stCopy"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await sleep(300);{const L=await st();ok(L.length===2&&L[1].code==='APX6500-V002'&&L[1].car.plate===''&&L[1].car.type==='truck','複製一臺：編號接下去、車牌留空')}
    await home(pg);await pg.click('[data-act="openStation"]:has-text("APX6500-V001")');const one=await download(pg,()=>pg.click('[data-act="stBackup"]')),c2=await newCtx(browser),g=await open(c2,URLR);await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:one.buf});await g.waitForFunction(()=>/新增 1/.test(document.querySelector('#toast').textContent));
    {const [a]=await st(g),b=(await st())[0];ok(JSON.stringify(a.car)===JSON.stringify(b.car)&&(await kv(g,'photo:'))&&Object.keys(await kv(g,'photo:')).length===3,'另一支手機匯入：車種、位置、照片都一樣');await c2.close()}
    await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(500);{const D=await kv(pg);ok(Object.keys(D).filter(k=>k.startsWith('radio:st:')).length===1&&D.projects.length===1&&Object.keys(D).filter(k=>k.startsWith('photo:')).sort().join()===D.projects[0].photos.map(i=>'photo:'+i).sort().join()&&D.projects[0].photos.length===3,'刪除：只刪這一臺和它的照片')}
    /* 丈量大師沒有車裝臺的程式：收到檔案也不會壞 */
    pg=await open(ctx,URL0);ok(!(await pg.content()).includes('車裝臺架設報告'),'丈量大師裡沒有車裝臺');await ctx.close()}

  // ===== 14. 站臺（無線電大師，連點標題 5 下才出現）：機櫃、電池組、鐵塔、機房、設備清單、報告與圖檔、以前的排法換成標準配置、隱藏時的匯入 =====
  if(want(14)){const ctx=await newCtx(browser,{permissions:['clipboard-read','clipboard-write']});let pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);const tap5=async(g=pg)=>{for(let i=0;i<5;i++)await g.click('[data-act="logo"]')};
    const st=async(g=pg)=>{await sleep(450);return Object.values(await kv(g,'radio:st:')).filter(x=>x.kind==='site').sort((a,b)=>a.code.localeCompare(b.code))},s0=async()=>(await st())[0].site,sel=()=>pg.$eval('.dock [data-kd="dev"]',e=>e.options[e.selectedIndex].text),dock=l=>pg.click(`.dock [aria-label="${l}"]`),pick=(k,v)=>pg.selectOption(`[data-kd="${k}"]`,v),val=k=>pg.inputValue(`[data-kd="${k}"]`),set=(k,v)=>setField(pg,`[data-kd="${k}"]`,v),main=()=>pg.innerText('main');
    const all=s=>s.rk.flatMap(r=>r.L),of=async k=>all(await s0()).filter(o=>o.k===k),go=async n=>{await pg.click(`[data-act="openStation"]:has-text("${n}")`)};
    /* 平常不出現；4 下沒反應、5 下打開、再 5 下藏起來 */
    ok(!/站臺/.test(await pg.innerText('body')),'平常看不到站臺');for(let i=0;i<4;i++)await pg.click('[data-act="logo"]');ok(!(await pg.$('[data-m="site"]')),'點 4 下沒有反應');await pg.click('[data-act="logo"]');ok(await pg.isVisible('text=還沒有站臺')&&/已開啟「站臺」/.test(await toast(pg)),'點 5 下打開，直接到站臺');
    await tap5();ok(!/站臺/.test(await main())&&/已隱藏/.test(await toast(pg)),'再點 5 下藏起來');await tap5();await pg.click('[data-act="newStation"]');ok((await st())[0].code==='SITE-001'&&await pg.$$eval('.tabs button',e=>e.map(b=>b.textContent).join())==='資料,會勘,機櫃,鐵塔,機房,清單','新增站臺：六個分頁');
    await setField(pg,'[data-rs="site.name"]','甲山站');
    /* 還沒排：清單會說先做什麼 */
    await stTab(pg,'list');ok(/先把機櫃和鐵塔排好/.test(await main()),'清單還是空的：說要先排機櫃');await pg.click('main [data-act="stTab"][data-v="rack"].primary');
    /* 機櫃：先看標準配置、再用 */
    await pick('n','3');ok(/GTR 8000（3 頻道）/.test(await pg.textContent('.kcan'))&&!/PS4/.test(await pg.textContent('.kcan')),'選幾個頻道，預覽跟著變');ok(!(await s0()).rk.length,'只是看，還沒存');await pick('n','6');await pg.click('[data-act="rackNew"]');let s=await s0();ok(s.rk.map(r=>`${r.n}${r.u}${r.L.length}`).join()==='天線系統4210,無線電設備457'&&s.bt.n===6&&(await of('g6'))[0].ch===6&&/U38～U39/.test(await sel())&&/點圖上的設備/.test(await toast(pg)),'標準配置排好：兩座機櫃、一組電池');
    {const t=await pg.textContent('#sitecan');ok(['機櫃 1　天線系統','機櫃 2　無線電設備','發射耦合器','PA6','XCR6','PS6','2045×1100×600 mm','2150×600×600 mm'].every(q=>t.includes(q)),'圖上有兩座機櫃、模組、外觀大小')}
    /* 移動 */
    const id=async k=>(await of(k))[0].id,at=async()=>all(await s0()).find(o=>o.id===g).at,g=await id('sw');await pick('dev',g);for(let i=0;i<5;i++)await dock('往下移');ok(await at()===25&&await pg.$eval('.dock [data-kd="dev"]',e=>e.value)===g,'連點 5 下都有算到（碰到濾波器就對調），選的一直是同一臺：'+await at());
    {const b=await pg.locator('.dock [aria-label="往上移"]').boundingBox();await pg.mouse.move(b.x+9,b.y+9);await pg.mouse.down();await sleep(900);await pg.mouse.up();const a=await at();ok(a>=27,'按住會一直移：U'+a);await dock('復原');ok(await at()===25,'按住算一步，復原一次就回去')}
    /* 打完字直接按方向鍵：字和移動都要有 */
    await pg.fill('[data-kd="rn"]','甲機');await dock('往上移');{const o=all(await s0()).find(o=>o.id===g);ok(o.n==='甲機'&&o.at===26&&await val('rn')==='甲機','打完字直接按上移，兩個都有存到：'+o.at)}
    await pg.fill('[data-kd="rw"]','九百');await pg.keyboard.press('Tab');ok(/耗電請填/.test(await toast(pg))&&await val('rw')==='','填錯會說，不會留在欄位裡');await set('rw','400');ok(all(await s0()).find(o=>o.id===g).w===400&&/其他設備 400 W/.test(await pg.innerText('#siteups')),'填了耗電，停電粗估馬上重算');
    /* 型號、耗電：同一種設備填一次。游標還在上一臺的耗電欄位裡就換選，400 W 不可以寫到路由器 */
    await pick('dev',await id('rt'));ok((await of('rt')).every(o=>o.w===null)&&all(await s0()).find(o=>o.id===g).w===400,'換選別臺，剛打的字不會寫到別臺去');await set('rw','122');{const w=(await of('rt')).map(o=>o.w).join();ok(w==='122,122'&&/一起填了（共 2 臺）/.test(await toast(pg)),`兩臺路由器一起填耗電：${w}，${await toast(pg)}`)}await set('rm','AB-100');ok((await s0()).md.rt==='AB-100','型號存好');await pg.fill('[data-kd="rn"]','備援路由器');await pg.keyboard.press('Tab');s=await s0();ok(s.md['rt:備援路由器']==='AB-100'&&s.md.rt==='AB-100','改名稱，型號跟著走');
    await pick('dev',g);await pick('ru','3');ok(all(await s0()).find(o=>o.id===g).u===3,'改佔幾 U');await dock('換到另一座機櫃');ok((await s0()).rk[1].L.some(o=>o.id===g),'換到另一座機櫃');await pick('add','mwi');ok((await s0()).rk[1].L.filter(o=>o.k==='mwi').length===1&&/微波室內機/.test(await sel()),'加設備：放好而且選到它');
    await dock('拿掉這個設備');ok(!(await of('mwi')).length,'拿掉');await dock('復原');ok((await of('mwi')).length===1,'復原');
    /* 點圖：每一個設備，點在它的名稱上都選得到 */
    const tapAll=async()=>{await pg.evaluate(()=>scrollTo(0,0));const L=await pg.$$eval('#sitecan [data-obj]',a=>a.map(e=>{const r=e.getBoundingClientRect();return [e.dataset.obj,r.x+r.width/2,r.y+r.height/2]}).filter(q=>q[2]>150&&q[2]<innerHeight-170));let n=0;for(const q of L){await pg.mouse.click(q[1],q[2]);if(await pg.$eval('.dock [data-kd="dev"]',e=>e.value)===q[0])n++}return [n,L.length]};{const [n,m]=await tapAll();ok(n===m&&m>12,`點機櫃圖上的名稱都選得到：${n}/${m}`)}
    /* GTR 8000 幾個頻道 */
    await pick('dev',await id('g6'));ok(!(await pg.$('[data-kd="ru"]'))&&!(await pg.$('[data-kd="rm"]')),'整組的 GTR 8000：不用改佔幾 U，型號在設備資料');await pick('rc','4');ok((await of('g6'))[0].ch===4&&await pg.$$eval('[data-kd="tx"] option',e=>e.length)===4&&/最大 2000 W/.test(await pg.innerText('#siteups')),'改成 4 個頻道，用電跟著算');await pick('rc','6');
    /* 電池組 */
    ok(/6 顆不是 4 的倍數/.test(await pg.innerText('#siteups')),'6 顆 12 V 組不成 48 V：會提醒問廠商');await pick('bn','8');ok((await s0()).bt.n===8&&(await pg.textContent('#sitebat')).split('12V 100Ah').length===9&&!/4 的倍數/.test(await pg.innerText('#siteups')),'改成 8 顆：圖和估算一起變');await set('ba','150');ok((await s0()).bt.ah===150&&/12V 150Ah/.test(await pg.textContent('#sitebat')),'改容量');await set('ba','');ok(/不能空白/.test(await toast(pg))&&await val('ba')==='150','容量不能空白');await set('bm','EF 150-12');ok((await s0()).md.bt==='EF 150-12','電池型號');
    await pick('bk','ups');ok((await s0()).bk==='ups'&&/不夠/.test(await pg.innerText('#siteups')),'全部接 2 kVA 不斷電：講明不夠');await pick('bk','dc');ok(/直接供 GTR 8000，約撐/.test(await pg.innerText('#siteups')),'電池組直接供 48 V');await pick('hrs','8');ok((await s0()).hrs===8&&/要撐 8 小時/.test(await pg.innerText('#siteups')),'改停電要撐幾小時');
    /* 機櫃外觀大小 */
    await pg.click('summary:has-text("機櫃名稱、大小")');await set('kp0','900');s=await s0();ok(s.rk[0].d===900&&/2045×900×600 mm/.test(await pg.textContent('#sitecan')),'改外觀深度，圖上跟著改');await set('kh1','99');ok(/外觀高度/.test(await toast(pg))&&(await s0()).rk[1].h===2150,'外觀高度不合理：說原因，不存');await set('kn0','天線');ok((await s0()).rk[0].n==='天線','改機櫃名稱');
    /* 清掉重排可以復原 */
    await pg.click('[data-act="rackRedo"]:has-text("清掉")');ok(!(await s0()).rk.length&&(await s0()).bt===null&&await pg.isVisible('[data-act="rackNew"]'),'清掉重新排');await pg.click('main [data-act="siteUndo"]');s=await s0();ok(s.rk[1].L.some(o=>o.id===g)&&s.bt.n===8,'清掉也可以復原，電池組一起回來');
    /* 鐵塔：會勘頁選過對外線路，就先選好 */
    await stTab(pg,'sv');await pg.selectOption('[data-svr="smw"] select >> nth=1','微波');await stTab(pg,'tower');ok(await pg.inputValue('#twW')==='mw','對外線路選了微波，鐵塔頁先選好微波天線');
    await pg.click('[data-act="towerNew"]');ok(/請先填塔高/.test(await toast(pg)),'沒填塔高會說');await pg.fill('#twH','30');await pg.selectOption('#twW','mw,odr');await pg.click('[data-act="towerNew"]');s=await s0();ok(s.tw.h===30&&s.an.map(a=>a.k+a.h).join()==='omni30,omni30,mw22.5,odr15'&&s.an.every(a=>a.dir===null)&&!(await pg.innerText('#siteout')),'兩支射頻天線並排在塔頂，微波、4G／5G 照建議放好');
    const by=async k=>(await s0()).an.find(a=>a.k===k),choose=async re=>pick('dev',await pg.$eval('.dock [data-kd="dev"]',(e,r)=>[...e.options].find(o=>new RegExp(r).test(o.text)).value,re));
    ok(await pg.isDisabled('.dock [aria-label="往右轉"]')&&/左右至少隔 1 m/.test(await main()),'射頻天線不能轉；提醒左右要隔開');await set('am','CD-450');ok((await s0()).md.a_omni==='CD-450','天線型號');await choose('微波');await dock('往右轉');await dock('往右轉');await dock('往上移');{const a=await by('mw');ok(a.dir===5&&a.h===23,'右轉兩下＝正北再 5 度；上移半公尺：'+[a.dir,a.h])}
    /* 對方站臺：兩邊都有座標就自動對準 */
    {const a=(await st())[0];await put(pg,{'radio:st:t2':{...a,id:'t2',code:'SITE-002',geo:{lat:23.62,lng:121.09},site:{...a.site,name:'乙水站',rk:[],bt:null,md:{},an:[]}},['radio:st:'+a.id]:{...a,geo:{lat:23.5,lng:121}}});await reopen(pg);await go('甲山站');await stTab(pg,'tower');await choose('微波');await pick('af','t2');ok(/東北 34°，16\.2 km/.test(await toast(pg))&&(await by('mw')).dir===34&&/對 乙水站，16\.2 km/.test(await pg.textContent('#sitecan')),'選了對方站臺，方向和距離照座標算好：'+await toast(pg))}
    await dock('往左轉');ok((await by('mw')).dir===29,'可以再微調');await pg.click('[data-act="aimIt"]');ok((await by('mw')).dir===34,'一按就對回來');
    await choose('戶外路由器');ok(/最長 100 m/.test(await main()),'戶外路由器：說明網路線最長多少');await pick('af','__own');ok(await pg.evaluate(()=>document.activeElement.dataset.kd)==='at','自己打：游標已經在欄位裡');await pg.keyboard.type('電信基地臺');await stTab(pg,'sv');ok((await by('odr')).far==='電信基地臺'&&/對 電信基地臺/.test(await pg.innerText('[data-svr="slte"]')),'打完直接換分頁也有存到，會勘頁帶得出來');
    await stTab(pg,'tower');await pick('add','rod');await pick('add','lte');{const [n,m]=await tapAll();ok(n===m&&m>=8,`點鐵塔圖上的天線、名稱都選得到：${n}/${m}`)}await pg.click('summary:has-text("鐵塔高度")');await set('th','20');s=await s0();ok(s.an.every(a=>a.h<=20)&&s.an.filter(a=>a.h===20).length>=3&&/航空障礙燈/.test((await set('tb','45'),await pg.innerText('#siteout'))),'改塔高：塔頂的跟著、太高的往下；離地太高會提醒障礙燈');await set('tb','');
    /* 機房 */
    const plan=async()=>{await sleep(450);return (await kv(pg)).projects.find(p=>p.radio).items[0].p},ks=p=>p.objs.map(o=>o.k).sort().join();
    await stTab(pg,'plan');await pg.fill('#stW','420');await pg.fill('#stD','380');await pg.click('[data-act="stRect"]');{const p=await plan();ok(p.objs.map(o=>o.k).join()==='gr1,gr2,gin,rgnd,panel,ac2,gbat'&&p.routes.map(r=>r.k).join()==='tray,tray,tray,pwr,pwr,gnd'&&p.objs[0].d===900&&p.objs[1].d===600,'長方形機房：兩座機櫃（照機櫃頁的大小）、電池組、進線口、接地、配電箱、冷氣和線都擺好')}
    await pg.click('.back');ok(/機櫃 1：前面 2\.00 m、後面 0\.90 m；機櫃 2：前面 2\.00 m、後面 1\.20 m/.test(await main())&&/設備 7／7/.test(await main()),'機房頁寫出前後走道多寬');
    /* 只刪掉一部分再照建議擺：只補少的，其他設備和線不可以多一份 */
    const drop=async re=>{await sleep(450);const D=await kv(pg),q=D.projects.find(p=>p.radio).items[0].p;q.objs=q.objs.filter(o=>!re.test(o.k));await put(pg,{projects:D.projects});await reopen(pg);await go('甲山站');await stTab(pg,'plan')};
    for(const [re,t] of [[/^gr/,'兩座機櫃'],[/^gbat/,'電池組']]){await drop(re);await pg.click('[data-act="siteFill"]');const p=await plan();ok(ks(p)==='ac2,gbat,gin,gr1,gr2,panel,rgnd'&&p.routes.length===6&&/機櫃 1：前面/.test(await main()),`只刪掉${t}再照建議擺：只補${t}`)}
    /* 機櫃頁改了深度：平面圖一按就跟上 */
    ok(!(await pg.$('[data-act="siteSize"]')),'大小一樣就不用問');await stTab(pg,'rack');if(!await pg.isVisible('[data-kd="kp0"]'))await pg.click('summary:has-text("機櫃名稱、大小")');await set('kp0','1100');await stTab(pg,'plan');await pg.click('[data-act="siteSize"]');ok((await plan()).objs.find(o=>o.k==='gr1').d===1100&&/機櫃 1：前面 2\.00 m、後面 0\.70 m/.test(await main())&&!(await pg.$('[data-act="siteSize"]')),'平面圖改成一樣大，正面沒有動');
    /* 設備清單 */
    await stTab(pg,'list');{const L=await pg.$$eval('.kli',a=>a.map(e=>[e.querySelector('div b').textContent,e.querySelector('small b').textContent,(e.querySelector('input')||{}).value].join('｜')));ok(L[0]==='無線電中繼站臺｜1 部｜GTR 8000'&&L.includes('射頻天線（含饋線）｜2 支｜CD-450')&&L.includes('電池組｜8 顆｜EF 150-12')&&L.includes('站臺路由器｜1 臺｜AB-100')&&L.includes('備援路由器｜1 臺｜AB-100')&&L.includes('接地系統｜1 式｜')&&await pg.$$eval('.kli span',a=>a.map(e=>+e.textContent).every((n,i)=>n===i+1)),'清單：數量自己算、型號帶過來、編號照順序：'+L.length)}
    await set('m:dup','<b>GH&"1</b>');ok((await s0()).md.dup==='<b>GH&"1</b>','在清單填型號');await pg.click('[data-act="listCopy"]');{const t=await pg.evaluate(()=>navigator.clipboard.readText());ok(/^甲山站　設備清單\n1\. 無線電中繼站臺　GTR 8000　1 部（6 頻道）\n/.test(t)&&/雙工器　<b>GH&"1<\/b>　1 臺/.test(t),'複製成文字：'+t.split('\n').slice(0,2))}
    await stTab(pg,'rack');await stTab(pg,'list');ok(await val('m:dup')==='<b>GH&"1</b>'&&!(await pg.$('.kli b b')),'型號裡的特殊字元照字面顯示');
    /* 匯出 */
    for(const [t,n,L] of [['rack','機櫃圖',['T-RACK','T-COMM-EQPM','E-POWR-EQPM']],['tower','鐵塔圖',['S-TOWR','T-COMM-ANTN','T-COMM-CABL']]]){await stTab(pg,t);const a=await download(pg,()=>pg.click('[data-act="sitePNG"]')),c=await download(pg,()=>pg.click('[data-act="siteDXF"]')),d=c.buf.toString();ok(a.name.startsWith('甲山站_')&&a.name.endsWith(n+'.png')&&a.buf.readUInt32BE(20)>=1900&&c.name.endsWith(n+'.dxf')&&L.every(l=>d.includes(l))&&!/\nHIT\n/.test(d)&&(t!=='rack'||d.split('12V 150Ah').length===9),`${n}：圖片（高 ${a.buf.readUInt32BE(20)}）和 CAD 分圖層`)}
    const rep=async k=>download(pg,async()=>{await pg.click('[data-act="stReport"]');await pg.click(`.sheet [data-r="${k}"]`)});{const w=await rep('docx'),t=w.buf.toString();ok(/規劃報告\.docx$/.test(w.name)&&['無線電站臺規劃報告','甲山站','甲機','對 乙水站','三、設備清單','EF 150-12','五、不斷電與電池組（粗估）','十一、注意事項','word/media/image3'].every(q=>t.includes(q)),'規劃報告 Word：三張圖、設備清單、電池組、對方站臺');if(JSPDF){const p=await rep('pdf');ok(p.buf.slice(0,5).toString()==='%PDF-'&&p.buf.length>3e5,'規劃報告 PDF')}else skip('沒有 jsPDF，不測規劃報告 PDF')}
    /* 排下一座：型號、耗電從上一座帶過來 */
    await home(pg);await go('乙水站');await stTab(pg,'rack');await pg.click('[data-act="rackNew"]');{const y=(await st())[1].site;ok(/型號從「甲山站」帶過來/.test(await toast(pg))&&y.md.bt==='EF 150-12'&&all(y).filter(o=>o.k==='rt').every(o=>o.w===122),'排下一座站臺：型號、耗電帶過來，並說是哪一座的：'+[await toast(pg),y.md.bt,...all(y).filter(o=>o.k==='rt').map(o=>o.n+o.w)])}
    /* 以前（v25）存的站臺：照原本的樣子開得起來，按了才換成標準配置，可以復原 */
    {const L=[['comb','雙工器／合路器',6,35],['gtr','GTR 8000 基地臺',3,24],['gtr','GTR 8000 基地臺',3,20]].map(([k,n,u,at],i)=>({id:'o'+i,k,n,u,at,w:null,kg:null,va:null})),a=(await st())[0],v={...a,id:'t3',code:'SITE-003',site:{...a.site,name:'丙湖站',rk:[{n:'無線電',u:42,L},{n:'電源與傳輸',u:42,L:[{id:'u',k:'ups',n:'不斷電主機',u:2,at:7,w:null,kg:32,va:3000}]}],an:[]}};for(const k of ['bt','bk','md'])delete v.site[k];await put(pg,{'radio:st:t3':v});await reopen(pg);await go('丙湖站');await stTab(pg,'rack');
      const t=await main(),x3=async()=>(await st()).find(x=>x.id==='t3').site;ok(/這是之前的排法/.test(t)&&/圖上有 3000 VA，夠用/.test(t)&&/12 V 100 Ah 約/.test(t)&&!(await pg.$('#sitebat'))&&/雙工器／合路器/.test(await pg.textContent('#sitecan')),'以前的站臺：圖和估算照舊');await pick('dev','o1');await dock('往下移');const b=JSON.stringify((await x3()).rk);await pg.click('[data-act="rackRedo"] >> nth=0');await pg.click('main [data-act="siteUndo"]');ok(JSON.stringify((await x3()).rk)===b&&(await x3()).bt===null,'換到一半反悔：原封不動');
      await pg.click('[data-act="rackRedo"] >> nth=0');await pg.click('[data-act="rackNew"]');{const y=await x3();ok(y.rk[0].n==='天線系統'&&y.bt.n===6&&y.tx===null&&!/這是之前的排法/.test(await main()),'換成標準配置')}}
    /* 複製、備份單一座、另一支還沒解鎖的手機匯入 */
    await home(pg);await go('SITE-001');await pg.click('[data-act="stCopy"]');await sleep(480);await pg.click('.sheet [data-r="0"]');await sleep(300);{const L=await st(),y=L[3];ok(L.length===4&&y.code==='SITE-004'&&y.site.name===''&&y.site.rk[0].L.length===L[0].site.rk[0].L.length&&y.site.md.bt==='EF 150-12'&&y.site.an.every(a=>a.dir===null&&!a.fid&&!a.far),'複製站臺：設計、型號照抄，站名、方向、對方留空')}
    await home(pg);await go('SITE-001');const one=await download(pg,()=>pg.click('[data-act="stBackup"]')),c2=await newCtx(browser),h=await open(c2,URLR);await h.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:one.buf});await h.waitForFunction(()=>/新增 1/.test(document.querySelector('#toast').textContent));
    ok(/5 下/.test(await toast(h))&&!(await h.$('[data-m="site"]')),'還沒解鎖的手機匯入：說要連點標題 5 下才看得到：'+await toast(h));{const [a]=await st(h),b=(await st())[0];ok(JSON.stringify(a.site)===JSON.stringify(b.site),'資料一字不差');await tap5(h);ok(await h.isVisible('[data-act="openStation"]:has-text("甲山站")'),'解鎖就看得到');await c2.close()}
    await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(500);{const D=await kv(pg);ok((await st()).length===3&&D.projects.length===1&&D.projects[0].radio!=='t2','刪除：只刪這一座和它的平面圖')}
    pg=await open(ctx,URL0);{const h=await pg.content();ok(!h.includes('無線電站臺規劃報告')&&!h.includes('siteOn'),'丈量大師裡沒有站臺')}await ctx.close()}

  // ===== 15. 在 App 裡拍的照片存到相簿：底下的提醒、一次存、分批、關掉重開、各種失敗 =====
  if(want(15)){const GEOO={permissions:['geolocation'],geolocation:{latitude:23.75,longitude:120.5,accuracy:12}},ctx=await newCtx(browser,GEOO);await fakeShare(ctx);const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const big=await jpgOf(pg,3000,2000,1),small=await Promise.all([2,3,4].map(n=>jpgOf(pg,700,500,n))),sent=()=>pg.evaluate(()=>window.__sent),mode=m=>pg.evaluate(m=>{window.__sh=m},m),dock=async(g=pg)=>(await g.$('.camd'))?g.innerText('.camd'):'';
    const add=async(k,f,n,g=pg)=>{await g.setInputFiles(`[data-stph="${k}"]`,f);if(f.length>1){await g.waitForSelector('.tick .ph');await g.click('.back')}await g.waitForFunction(([k,n])=>document.querySelectorAll(`[data-svr="${k}"] .ph img[src]`).length===n&&!document.querySelector('#busy.on'),[k,n])},cam=async(g=pg)=>(await kv(g,'settings')).settings.cam;
    await pg.click('[data-act="newStation"]');await stTab(pg,'sv');
    await add('host',libF(small[0]),1);ok(!(await dock()),'從相簿選的照片：本來就在相簿裡，不提醒');
    await add('host',camF(big),2);{const c=await cam();ok(/剛拍的 1 張還沒存到相簿/.test(await dock())&&/儲存影像/.test(await dock())&&c.length===1,'用相機拍的：底下提醒還沒存到相簿，而且記下來了');
      const [a,b]=await pg.evaluate(()=>{const d=document.querySelector('.dock').getBoundingClientRect(),m=[...document.querySelectorAll('main>*')].pop();scrollTo(0,1e6);return [m.getBoundingClientRect().bottom,d.top]});ok(a<=b,'捲到最底，最後一塊不會被提醒蓋住')}
    await add('ant',camF(small[1]),1);await add('ant',camF(small[2]),2);ok(/剛拍的 3 張/.test(await dock()),'再拍兩張：一起提醒');
    /* 關掉分享視窗＝沒存；上一次沒關好＝教使用者怎麼辦。照片都不可以從清單消失 */
    await mode('abort');await pg.click('[data-act="camSave"]');await sleep(80);ok(/剛拍的 3 張/.test(await dock())&&!(await sent()).length,'關掉分享視窗：還是提醒 3 張');
    await mode('busy');await pg.click('[data-act="camSave"]');await sleep(80);ok(/完全關掉再打開/.test(await toast(pg))&&/剛拍的 3 張/.test(await dock()),'上一次的分享視窗沒關好：說明怎麼辦');
    await mode('late');await pg.click('[data-act="camSave"]');ok(/3 張照片準備好了/.test(await pg.innerText('.sheet')),'瀏覽器不認剛才那一下：請使用者再按一次');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>window.__sent.length===1);
    {const o=(await sent())[0];ok(o.keys==='files'&&new Set(o.names).size===3&&o.names.every(n=>/^[^\s]+照片\d\.jpg$/.test(n))&&o.types.every(t=>t==='image/jpeg'),'只帶檔案、不帶文字（不然選單沒有「儲存影像」），檔名不重複：'+JSON.stringify(o.names));
      ok(o.sizes.includes(big.length)&&small.slice(1).every(b=>o.sizes.includes(b.length)),'送出去的是相機的原始檔，沒有再壓縮：'+o.sizes)}
    await sleep(450);ok(!(await dock())&&!(await cam()).length&&/已送出 3 張/.test(await toast(pg))&&!/已存到相簿/.test(await toast(pg)),'送出去就不再提醒；不會說「已存到相簿」（網頁不知道使用者選了什麼）：'+await toast(pg));
    /* 拍完就關掉 App：下次打開還記得，用存在 App 裡的那一份 */
    await add('panel',camF(small[1]),1);await reopen(pg);await pg.click('[data-act="openStation"]');await stTab(pg,'sv');ok(/剛拍的 1 張/.test(await dock()),'關掉重開：還記得有一張沒存');
    await pg.click('[data-act="camSave"]');await pg.waitForFunction(()=>window.__sent.length===1);ok((await sent())[0].sizes[0]>2000,'重開之後也存得出來');
    /* 一次最多 10 張 */
    {const many=await Promise.all(Array.from({length:12},(_,n)=>jpgOf(pg,320,240,n)));await add('gnd',many.map(camF),12);ok(/剛拍的 12 張/.test(await dock()),'一次 12 張');await pg.click('[data-act="camSave"]');await pg.waitForFunction(()=>window.__sent.length===2);await sleep(60);ok((await sent())[1].names.length===10&&/還有 2 張/.test(await toast(pg))&&/剛拍的 2 張/.test(await dock()),'分批：先送 10 張，說還有 2 張');
      await pg.click('[data-act="camSave"]');await pg.waitForFunction(()=>window.__sent.length===3);const S=await sent();ok(S[2].names.length===2&&new Set([...S[1].names,...S[2].names]).size===12,'第二批送完，沒有漏也沒有重複')}
    /* 不用存、刪掉的不再提醒 */
    await add('pwr',camF(small[0]),1);await pg.click('[data-act="camSkip"]');await sleep(450);ok(!(await dock())&&!(await cam()).length&&await pg.$('[data-svr="pwr"] .ph'),'按 ✕：不再提醒，照片還在');
    /* 照片編輯器：存這一張。畫了標註就存有標註的 */
    await add('pwr',camF(small[2]),2);await pg.click('[data-svr="pwr"] .ph >> nth=1');await peReady(pg);ok(await pg.innerText('.pe [data-e="share"]')==='📥 存到相簿','編輯器：按鈕叫「存到相簿」');const n0=(await sent()).length;
    await pg.click('.pe [data-e="share"]');await pg.waitForFunction(n=>window.__sent.length===n+1,n0);ok((await sent())[n0].sizes[0]===small[2].length,'沒有標註：存原始檔');await pg.click('.pe-tools [data-v="rect"]');ok(!(await pg.$('.pe [data-e="share"]'))&&(await pg.$$('.pe-col [data-e="col"]')).length===6,'選了工具：那一排換回顏色');
    {const r=await peRect(pg);await pg.mouse.move(r[0]+40,r[1]+40);await pg.mouse.down();await pg.mouse.move(r[0]+160,r[1]+120);await pg.mouse.up()}await pg.click('.pe-tools [data-v=""]');await pg.click('.pe [data-e="share"]');await pg.waitForFunction(n=>window.__sent.length===n+2,n0);ok((await sent())[n0+1].sizes[0]!==small[2].length,'畫了標註：存有標註的樣子');
    await pg.click('.pe [data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});ok(!(await dock()),'在編輯器裡存過的，底下不再提醒');
    /* 整理照片頁：打勾的一次存 */
    await add('ant',camF(big),3);ok(/剛拍的 1 張/.test(await dock()),'再拍一張天線');
    await pg.click('[data-act="sort"]');await pg.waitForSelector('.tick .ph');await pg.selectOption('[data-so="f"]','ant');await pg.click('[data-act="soAll"]');const n1=(await sent()).length;await pg.click('[data-act="soAlbum"]');await pg.waitForFunction(n=>window.__sent.length===n+1,n1);await sleep(60);ok((await sent())[n1].names.length===3&&!(await pg.$('.tick .ph.sel')),'整理照片：勾 3 張存到相簿，存完取消勾選');
    /* 備份不帶這份清單；別人的備份也不可以把這支手機的清單蓋掉 */
    await pg.click('.back');ok(!(await dock()),'在整理照片存過的，底下不再提醒');await add('feed',camF(small[1]),1);await home(pg);await pg.click('[data-act="settings"]');{const bk=await download(pg,async()=>{await pg.evaluate(()=>{navigator.canShare=()=>false});await pg.click('main [data-act="backupAll"]')}),J=JSON.parse(bk.buf);ok(J.settings&&!('cam' in J.settings)&&J.app==='mw-radio','備份檔不帶「還沒存到相簿」的清單');
      await reopen(pg);await pg.click('[data-act="settings"]');J.settings.cam=['別人的','x1'];J.settings.co={name:'甲公司'};await pg.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(J))});await pg.waitForSelector('[data-act="openStation"]');await sleep(500);const s=(await kv(pg,'settings')).settings;ok(s.co.name==='甲公司'&&s.cam.length===1&&s.cam[0]!=='x1','匯入備份：這支手機的清單還在')}
    await ctx.close();
    /* 車裝臺不記座標，一樣要提醒；修改時間要更新，另一支手機匯入時才收得到新照片 */
    {const c=await newCtx(browser,GEOO);await fakeShare(c);const g=await open(c,URLR);g.setDefaultTimeout(8000);await g.click('[data-act="homeMode"][data-m="car"]');await g.click('[data-act="newStation"]');await stTab(g,'sv');await g.click('[data-act="mbType"][data-v="van"]');await sleep(450);const up=async()=>Object.values(await kv(g,'radio:st:'))[0].updated;await add('chost',camF(small[0]),1,g);await sleep(450);const D=await kv(g);
      ok(/剛拍的 1 張/.test(await dock(g))&&!D.projects[0].pg&&!(await g.$('.phg')),'車裝臺拍的：提醒存到相簿，不記座標');{const u=await up();await add('chost',camF(small[1]),2,g);await sleep(450);ok(await up()>u,'再加一張（會勘案場已經有了）：這一臺的修改時間也要更新')}
      /* 丈量大師的案場照片也一樣 */
      const h=await open(c,URL0);await h.click('[data-act="newProject"]');await h.setInputFiles('#photoIn',camF(small[1]));await h.waitForSelector('.camd');ok(/剛拍的 1 張/.test(await dock(h)),'丈量大師：案場照片也會提醒');await h.click('[data-act="camSave"]');await h.waitForFunction(()=>window.__sent.length===1);await sleep(60);ok(!(await dock(h))&&(await h.evaluate(()=>window.__sent))[0].sizes[0]===small[1].length,'丈量大師：存得出來');
      await h.click('.photos .ph');await peReady(h);ok(!(await h.$('[data-pk]'))&&await h.innerText('.pe [data-e="share"]')==='📥 存到相簿','一般案場的照片：只有「存到相簿」，沒有「放在」');await c.close()}
    /* 不能分享檔案的瀏覽器、Claude 裡的版本：不提醒，照舊存成檔案 */
    for(const [nm,js] of [['不能分享檔案',()=>{delete Navigator.prototype.share;delete Navigator.prototype.canShare}],['在 Claude 裡',()=>{navigator.canShare=()=>true;navigator.share=async()=>{};window.claude={use:async()=>null}}]]){const c=await newCtx(browser);await c.addInitScript(js);const g=await open(c,URL0);await g.click('[data-act="newProject"]');await g.setInputFiles('#photoIn',camF(small[0]));await g.waitForSelector('.photos .ph img[src]');ok(!(await dock(g)),nm+'：不提醒');await g.click('.photos .ph');await peReady(g);ok(await g.innerText('.pe [data-e="share"]')==='分享',nm+'：按鈕叫「分享」');
      if(nm==='不能分享檔案'){const d=await download(g,()=>g.click('.pe [data-e="share"]'));ok(/照片1\.jpg$/.test(d.name)&&d.buf.length>1000,'存成檔案：'+d.name)}await c.close()}}

  // ===== 16. 照片放錯：改到別的項目、移到別臺，復原，兩支手機互相匯入 =====
  if(want(16)){const ctx=await newCtx(browser,{permissions:['geolocation'],geolocation:{latitude:23.75,longitude:120.5,accuracy:12}});await fakeShare(ctx);const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const im=await Promise.all([1,2,3,4].map(n=>jpgOf(pg,900,600,n))),db=async(g=pg)=>{await sleep(450);const D=await kv(g),S=Object.keys(D).filter(k=>k.startsWith('radio:st:')).map(k=>D[k]).sort((a,b)=>a.code.localeCompare(b.code)),P=S.map(x=>(D.projects||[]).find(p=>p.radio===x.id)||null);return {D,S,P}},J=JSON.stringify;
    const add=async(k,f,n)=>{await pg.setInputFiles(`[data-stph="${k}"]`,f);await pg.waitForFunction(([k,n])=>document.querySelectorAll(`[data-svr="${k}"] .ph img[src]`).length===n&&!document.querySelector('#busy.on'),[k,n])},info=()=>pg.innerText('.pe-info span'),toK=v=>pg.selectOption('[data-pk]',v),opts=q=>pg.$$eval(q+' option',e=>e.map(o=>o.value)),close=async()=>{await pg.click('.pe [data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'})},row=k=>pg.$$eval(`[data-svr="${k}"] .ph`,e=>e.map(x=>x.dataset.id).join());
    await pg.click('[data-act="newStation"]');await stTab(pg,'sv');ok(!(await pg.$('main [data-act="sort"]')),'還沒有照片：不放「整理照片」');
    for(const i of [0,1,2])await add('host',libF(im[i],i),i+1);let q=await db();const I=q.P[0].photos;ok(/整理照片/.test(await pg.innerText('.svq'))&&(await pg.$eval('.svq [data-act="sort"]',e=>e.getBoundingClientRect().bottom))<600,'有照片：最上面就看得到「整理照片」');
    /* 編輯器裡改「放在」哪一項 */
    await pg.click('[data-svr="host"] .ph >> nth=1');await peReady(pg);ok(await pg.$eval('[data-pk]',e=>e.selectedOptions[0].text)==='主機＋電源供應器'&&!(await opts('[data-pk]')).includes('__st'),'點開照片：看得到現在放在哪一項；只有一臺時沒有「移到別臺」');const u0=q.S[0].updated;
    await toK('ant');q=await db();ok(J(q.P[0].pt)===J({[I[0]]:'host',[I[1]]:'ant',[I[2]]:'host'})&&q.S[0].updated>u0&&/照片 3\/3\s*天線/.test(await info()),'改放天線：馬上存好，上面的號碼和項目跟著變：'+(await info()).replace(/\s+/g,' '));
    await pg.click('.pe [data-e="next"]');await peReady(pg);ok(await pg.$eval('[data-pk]',e=>e.value)==='host','改完接著看下一張：順序不會跳掉');await toK('');ok(await pg.$eval('[data-pk]',e=>e.value)===''&&/其他/.test(await toast(pg)),'可以放回「其他（不分類）」');await close();
    ok(await row('host')===I[0]&&await row('ant')===I[1]&&(await db()).P[0].pt[I[2]]===undefined&&/1 張還沒分類/.test(await pg.innerText('.svq [data-act="sort"]')),'回到清單：照片在新的那一列');
    /* 移到別臺：第二臺還沒有會勘案場也要能移 */
    await pg.click('.back');await pg.click('[data-act="newStation"]');await setField(pg,'[data-rs="unit.post"]','乙水安檢所');await pg.click('.back');await pg.click('[data-act="openStation"]:has-text("APX6500-001")');await stTab(pg,'sv');
    await pg.click('[data-svr="ant"] .ph');await peReady(pg);await pg.click('.pe-geo');await pg.click('.sheet [data-r="here"]');await pg.waitForFunction(()=>/北緯23度/.test(document.querySelector('.pe-geo').textContent));
    await toK('ant');ok(await pg.$eval('#toast',e=>e.classList.contains('on')),'改完有訊息');await toK('__st');ok(!(await pg.$eval('#toast',e=>e.classList.contains('on'))),'開新視窗時，上一則訊息不會蓋住標題');ok(await pg.isDisabled('.sheet [data-r="1"]')&&await pg.$eval('[data-pk]',e=>e.value)==='ant','選「移到別臺」：先跳出視窗，還沒選哪一臺不能按');await pg.click('.sheet [data-r="0"]');ok((await db()).P[1]===null&&/照片 2\/3/.test(await info()),'取消：什麼都沒動');
    /* 剛畫的標註要跟著走 */
    await pg.click('.pe-tools [data-v="rect"]');{const r=await peRect(pg);await pg.mouse.move(r[0]+40,r[1]+40);await pg.mouse.down();await pg.mouse.move(r[0]+160,r[1]+120);await pg.mouse.up()}await pg.click('.pe-tools [data-v=""]');
    await toK('__st');await pg.selectOption('[data-ps="st"]',{label:(await pg.$$eval('[data-ps="st"] option',e=>e.map(o=>o.text))).find(t=>/APX6500-002/.test(t)&&/乙水/.test(t))});ok(await pg.$eval('[data-ps="k"]',e=>e.value)==='ant','那一臺也有天線：先幫忙選好');const old=(await db()).D['photo:'+I[1]];await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>/\/2/.test(document.querySelector('.pe-info b').textContent));
    q=await db();ok(q.P[0].photos.join()===[I[0],I[2]].join()&&q.P[1].photos.join()===I[1]&&J(q.P[1].pt)===J({[I[1]]:'ant'})&&q.P[1].pg[I[1]].lat===23.75&&!(q.P[0].pg||{})[I[1]]&&!(q.P[0].pt||{})[I[1]],'移到另一臺：清單、分類、座標都過去，原本那臺不留');
    ok(q.D['pe:'+I[1]].m.length===1&&q.D['photo:'+I[1]]!==old&&/已移到「乙水安檢所」的天線/.test(await toast(pg)),'剛畫的標註一起存好，並說明移到哪裡：'+await toast(pg));await peReady(pg);await close();
    /* 整理照片：一次移兩張、復原 */
    await add('panel',libF(im[3],9),1);q=await db();const P0=J(q.P[0]),K=q.P[0].photos[2];await pg.click('.svq [data-act="sort"]');await pg.waitForSelector('.tick .ph');await pg.selectOption('[data-so="f"]','*');for(const id of [I[0],K])await pg.click(`.tick .ph[data-id="${id}"]`);await pg.selectOption('[data-so="to"]','__st');await pg.selectOption('[data-ps="st"]',{index:1});ok(await pg.$eval('[data-ps="k"]',e=>e.value)==='','兩張原本放在不同項：不亂猜');await pg.selectOption('[data-ps="k"]','gnd');await pg.click('.sheet [data-r="1"]');
    await pg.waitForFunction(()=>document.querySelectorAll('.tick .ph').length===1);q=await db();ok(q.P[1].photos.join()===[I[1],...[I[0],K]].join()&&q.P[1].pt[K]==='gnd'&&q.P[0].photos.join()===I[2]&&/已把 2 張移到「乙水安檢所」的接地/.test(await pg.innerText('.dock')),'勾兩張一起移到別臺');
    await pg.click('[data-act="soUndo"]');await pg.waitForFunction(()=>document.querySelectorAll('.tick .ph').length===3);q=await db();ok(J({...q.P[0]})===P0&&q.P[1].photos.join()===I[1]&&await pg.$$eval('.tick .ph.sel',e=>e.length)===2,'復原：回到原本的順序和項目，而且還勾著');
    /* 全部移走 */
    await pg.click('[data-act="soAll"]');await pg.selectOption('[data-so="to"]','__st');await pg.selectOption('[data-ps="st"]',{index:1});await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>!document.querySelector('.tick .ph'));ok(await pg.isVisible('[data-act="soUndo"]')&&!(await pg.$('[data-so="to"]')),'全部移走：還是可以復原');await pg.click('[data-act="soUndo"]');await pg.waitForSelector('.tick .ph');await pg.click('.back');
    /* 移到車裝臺：不顯示座標；移回來座標還在。最後一張移走就關掉編輯器 */
    await pg.click('.back');await pg.click('[data-act="homeMode"][data-m="car"]');await pg.click('[data-act="newStation"]');await pg.click('.back');await pg.click('[data-act="homeMode"][data-m="fixed"]');await pg.click('[data-act="openStation"]:has-text("APX6500-002")');await stTab(pg,'sv');await pg.click('[data-svr="ant"] .ph');await peReady(pg);await toK('__st');
    ok(await pg.$$eval('[data-ps="st"] optgroup',e=>e.map(x=>x.label).join())==='固定臺,車裝臺','選單依種類分組，車裝臺也可以選');await pg.selectOption('[data-ps="st"]',{label:(await pg.$$eval('[data-ps="st"] option',e=>e.map(o=>o.text))).find(t=>/V001/.test(t))});ok(await pg.$eval('[data-ps="k"]',e=>e.value)==='cant','固定臺的天線 → 車裝臺的天線：自動對應');await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pe',{state:'detached'});
    q=await db();{const v=q.S.findIndex(x=>x.kind==='car');ok(q.P[v].photos.join()===I[1]&&q.P[v].pg[I[1]].lat===23.75,'座標跟著照片留著（車裝臺不顯示）')}
    await pg.click('.back');await pg.click('[data-act="homeMode"][data-m="car"]');await pg.click('[data-act="openStation"]');await stTab(pg,'sv');await pg.click('[data-act="mbType"][data-v="suv"]');await pg.waitForSelector('[data-svr="cant"] .ph img[src]');ok(!(await pg.$('.phg')),'車裝臺的照片不顯示 📍');await pg.click('[data-svr="cant"] .ph');await peReady(pg);ok(!(await pg.$('.pe-geo')),'也沒有座標那一行');await toK('__st');await pg.selectOption('[data-ps="st"]',{label:(await pg.$$eval('[data-ps="st"] option',e=>e.map(o=>o.text))).find(t=>/APX6500-002/.test(t))});await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pe',{state:'detached'});q=await db();ok(q.P[1].photos.join()===I[1]&&q.P[1].pg[I[1]].lat===23.75&&q.P[1].pt[I[1]]==='ant','移回固定臺：座標和項目都在');
    /* 兩支手機：先給對方一份 → 這邊把照片移到別臺 → 再給一次，對方也只會在新的那一臺 */
    {const bk=async()=>{await home(pg);await pg.click('[data-act="settings"]');return (await download(pg,async()=>{await pg.evaluate(()=>{navigator.canShare=()=>false});await pg.click('main [data-act="backupAll"]')})).buf},c2=await newCtx(browser),g=await open(c2,URLR),imp=async b=>{await g.click('[data-act="settings"]');await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:b});await g.waitForSelector('[data-act="openStation"]');return db(g)};
      const f1=await bk();let z=await imp(f1);ok(z.P[0].photos.length===3&&z.P[1].photos.join()===I[1],'對方收到第一份');await home(pg);await pg.click('[data-act="homeMode"][data-m="fixed"]');await pg.click('[data-act="openStation"]:has-text("APX6500-002")');await stTab(pg,'sv');await pg.click('[data-svr="ant"] .ph');await peReady(pg);await toK('__st');await pg.selectOption('[data-ps="st"]',{index:1});await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pe',{state:'detached'});
      z=await imp(await bk());ok(!z.P[1].photos.length&&z.P[0].photos.filter(id=>id===I[1]).length===1&&z.D['photo:'+I[1]],'對方匯入第二份：照片只在新的那一臺，不會變成兩張');z=await imp(f1);ok(!z.P[1].photos.length&&z.P[0].photos.includes(I[1]),'再匯入舊的那一份：不會跑回去');
      /* 還沒更新的手機匯入時會兩臺都留著：刪掉一邊，另一邊的圖不可以不見 */
      z=await db(g);{const P=z.D.projects.map(p=>p.radio===z.S[1].id?{...p,photos:[I[1]]}:p);await put(g,{projects:P});await reopen(g);await g.click('[data-act="homeMode"][data-m="fixed"]');await g.click('[data-act="openStation"]:has-text("APX6500-002")');await stTab(g,'sv');await g.click('#stother .ph, .photos .ph');await peReady(g);await g.click('[data-e="pdel"]');await kill2(g);await g.waitForSelector('.pe',{state:'detached'});z=await db(g);ok(!z.P[1].photos.length&&z.P[0].photos.includes(I[1])&&z.D['photo:'+I[1]],'兩臺都有同一張：刪掉一邊，另一邊的圖還在')}await c2.close()}
    await ctx.close()}

  // ===== 17. 船臺（無線電大師）：選船型、要上船看的項目、24 V、雷達、側面圖、方向鍵、報告與圖檔、和車裝臺互移照片 =====
  if(want(17)){const ctx=await newCtx(browser);let pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const st=async(g=pg)=>{await sleep(450);return Object.values(await kv(g,'radio:st:')).filter(x=>x.kind==='boat').sort((a,b)=>a.code.localeCompare(b.code))},b0=async()=>(await st())[0].boat,hint=k=>pg.$eval(`[data-svs="boat.${k}"]`,e=>e.options[e.selectedIndex].text),row=k=>pg.innerText(`[data-svr="${k}"]`),main=()=>pg.innerText('main'),svg=q=>pg.$eval(q+' svg',e=>e.outerHTML),sel=(k,v)=>pg.selectOption(`[data-svs="boat.${k}"]`,v),tab=()=>pg.innerText('.tabs');
    await pg.click('[data-act="homeMode"][data-m="boat"]');ok(await pg.isVisible('text=還沒有船臺'),'船臺分頁');await pg.click('[data-act="newStation"]');ok((await st())[0].code==='APX6500-B001'&&await pg.isVisible('[data-kd="type"]')&&await pg.isVisible('text=隊／巡防區／中心'),'新增船臺：先看船舶資料，自動編號');
    await stTab(pg,'plan');ok(await pg.$$eval('[data-act="mbType"] svg',e=>e.length)===4,'沒選船型：看圖選四種船');await pg.click('[data-act="mbType"][data-v="cab"]');await pg.waitForSelector('#mbcan svg');ok(await pg.$$eval('#mbcan svg,#mbmore svg',e=>e.length)===2,'選了就畫出俯視圖和側面圖');
    await stTab(pg,'sv');ok(await hint('host')==='建議：操控臺下方右側'&&await hint('ant')==='建議：駕駛艙頂右側'&&/艙頂不是金屬/.test(await row('bant')),'多功能艇的建議');
    /* 全部照建議：要上船看的不會跟著選 */
    ok(/要到船上看過才知道[^\n]*雷達、磁羅經、船上電壓/.test(await main()),'要上船看的項目列在最上面');await pg.click('[data-act="mbAll"]');{const b=await b0();ok(b.ant==='駕駛艙頂右側'&&b.pwr==='配電盤上專用的開關'&&/不用另外接地/.test(b.gnd)&&!b.volt&&!b.radar&&!b.comp&&/7\/9/.test(await tab())&&!(await pg.$('[data-act="mbAll"]')),'全部照建議：電壓、雷達、磁羅經還是空的，7/9：'+JSON.stringify([b.volt,b.radar,b.comp]))}
    /* 24 V：要降壓器。自己打的 28V 也認得 */
    ok(/先看配電盤/.test(await row('bpwr')),'電壓還沒填：先說怎麼看');await sel('volt','24 V');ok(/一定要加降壓器/.test(await row('bpwr'))&&/8\/9/.test(await tab()),'選 24 V：馬上說要加降壓器');await sel('volt','12 V');ok(!/降壓器/.test(await row('bpwr')),'改成 12 V：就不用');await sel('volt','__own');await pg.fill('[data-rs="boat.volt"]','28V');await sel('feed','新開孔，裝防水電纜固定頭');{const b=await b0();ok(b.volt==='28V'&&/^新開孔/.test(b.feed)&&/船上是 28V/.test(await row('bpwr')),'自己打 28V：存得到、也會提醒；接著選別項也有存到')}
    /* 雷達位置：離天線太近馬上提醒；兩格都填完才算完成 */
    await sel('radar','駕駛艙頂中間');ok(/天線離雷達只有 1 m/.test(await row('bant'))&&/8\/9/.test(await tab()),'雷達在艙頂中間：天線那一列提醒太近；磁羅經沒填還不算完成');await sel('comp','操控臺上面中間');ok(/9\/9/.test(await tab())&&!/要到船上看過才知道/.test(await main()),'都填完：9/9');
    await sel('ant','雷達架右側');ok(!/離雷達只有/.test(await row('bant'))&&/GPS 離雷達只有/.test(await row('bgps')),'天線換到雷達架：那一列的提醒不見了；GPS 太近的還在');await sel('gps','操控臺上靠前擋玻璃');ok(!/離雷達只有/.test(await main()),'GPS 也換了：都不提醒');
    /* 船體材質會影響說明；船名、停靠港 */
    await stTab(pg,'info');await setField(pg,'[data-rs="boat.no"]','甲船一號');await setField(pg,'[data-rs="boat.port"]','乙水港');await pg.selectOption('[data-rs="boat.hull"]','鋁合金');await stTab(pg,'sv');ok(!/艙頂不是金屬/.test(await main())&&/不可以拿船體當負極/.test(await row('bgnd'))&&/甲船一號/.test(await main()),'改成鋁合金：天線、接地的說明跟著換');
    /* 船圖：點俯視圖、點側面圖都選得到；方向鍵；沒有雷達就不能移 */
    await stTab(pg,'plan');await pg.locator('#mbmore [data-obj="gps"]').last().click({force:true});ok(await pg.$eval('[data-kd="f"]',e=>e.value)==='gps','點側面圖上的 GPS 就選到 GPS');await pg.locator('#mbcan [data-obj="ant"]').last().click({force:true});ok(await pg.$eval('[data-kd="f"]',e=>e.value)==='ant','點俯視圖上的天線就選到天線');
    {const a=await svg('#mbcan'),c=await svg('#mbmore');await pg.click('[data-nud="0,1"]');ok((await b0()).pos.ant.join()==='0,100'&&await svg('#mbcan')!==a&&await svg('#mbmore')!==c,'點一下方向鍵：移 10 公分，兩張圖一起變');const b=await pg.locator('[data-nud="0,-1"]').boundingBox();await pg.mouse.move(b.x+9,b.y+9);await pg.mouse.down();await sleep(1000);await pg.mouse.up();const y=(await b0()).pos.ant[1];ok(y<=-300,'按住方向鍵會一直走：'+y);await pg.click('[data-act="mbHome"]');ok(!(await b0()).pos.ant,'放回原位')}
    ok(await pg.$$eval('[data-kd="f"] optgroup',e=>e.map(x=>x.label).join())==='無線電設備,船上原有的','選單分開「無線電設備」和「船上原有的」');await pg.selectOption('[data-kd="f"]','radar');const c1=await svg('#mbmore');await pg.selectOption('[data-kd="at"]','沒有雷達');ok((await b0()).radar==='沒有雷達'&&/雷達波束/.test(c1)&&!/雷達波束/.test(await svg('#mbmore')),'沒有雷達：波束不畫');await pg.click('[data-nud="1,0"]');ok(/不用移/.test(await toast(pg))&&!(await b0()).pos.radar,'沒有的設備不能移：'+await toast(pg));await pg.selectOption('[data-kd="at"]','雷達架中間');
    await pg.selectOption('[data-kd="f"]','gps');ok(await pg.$$eval('[data-kd="at"] optgroup',e=>e.map(x=>x.label).join())==='艙內,艙外','GPS 分艙內、艙外');
    /* 匯出 */
    {const a=await download(pg,()=>pg.click('[data-act="mbPNG"]')),w=a.buf.readUInt32BE(16),h=a.buf.readUInt32BE(20);ok(/^甲船一號_.*船圖\.png$/.test(a.name)&&h>=2500&&w>=1200,`船圖存成圖片（俯視＋側面）：${w}×${h}`);const c=await download(pg,()=>pg.click('[data-act="mbDXF"]')),t=c.buf.toString();ok(/船圖\.dxf$/.test(c.name)&&['T-COMM-ANTN','E-POWR-CIRC','Q-VHCL-BODY','Q-VHCL-EQPM'].every(l=>t.includes(l))&&!/\nHIT\n/.test(t),'匯出 CAD：設備、線、船身、雷達分圖層')}
    const rep=async k=>download(pg,async()=>{await pg.click('[data-act="stReport"]');await pg.click(`.sheet [data-r="${k}"]`)});{const w=await rep('docx'),t=w.buf.toString();ok(/架設報告\.docx$/.test(w.name)&&['無線電船臺架設報告','甲船一號','乙水港','雷達架右側','28V 轉 13.8 V','word/media/image2'].every(q=>t.includes(q)),'架設報告 Word：兩張圖、降壓器');if(JSPDF){const p=await rep('pdf');ok(p.buf.slice(0,5).toString()==='%PDF-'&&p.buf.length>2e5,'架設報告 PDF')}else skip('沒有 jsPDF，不測架設報告 PDF')}
    /* 大船：只畫駕駛艙附近；換船型，原本的位置要重選 */
    await stTab(pg,'info');await pg.selectOption('[data-kd="type"]','big');await sleep(100);{const b=await b0();ok(/位置要重選/.test(await toast(pg))&&!b.ant&&!b.radar&&b.volt==='28V'&&b.hull==='鋁合金'&&b.no==='甲船一號','換成 100 噸級：沒有的位置要重選，電壓、船名留著：'+await toast(pg))}await pg.selectOption('[data-kd="type"]','cab');
    /* 照片：放在「船上原有的雷達、羅經」，不記座標；移到車裝臺再移回來 */
    await stTab(pg,'sv');{const b=Buffer.from(await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=400;const x=c.getContext('2d');x.fillStyle='#888';x.fillRect(0,0,600,400);return c.toDataURL('image/jpeg',.9).split(',')[1]}),'base64');await pg.setInputFiles('[data-stph="bold"]',{name:'a.jpg',mimeType:'image/jpeg',buffer:b});await pg.waitForSelector('[data-svr="bold"] img[src^="data:image"]')}
    await pg.click('.back');await pg.click('[data-act="homeMode"][data-m="car"]');await pg.click('[data-act="newStation"]');await pg.click('.back');await pg.click('[data-act="homeMode"][data-m="boat"]');await pg.click('[data-act="openStation"]');await stTab(pg,'sv');
    const mv=async(to,k)=>{await pg.selectOption('[data-pk]','__st');await pg.selectOption('[data-ps="st"]',{label:(await pg.$$eval('[data-ps="st"] option',e=>e.map(o=>o.text))).find(t=>t.includes(to))});if(k!=null)await pg.selectOption('[data-ps="k"]',k);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pe',{state:'detached'});await sleep(450)},where=async()=>{const D=await kv(pg);return Object.fromEntries(D.projects.filter(p=>p.radio).map(p=>[D['radio:st:'+p.radio].code,p.photos.map(i=>(p.pt||{})[i]||'')]).sort())};
    await pg.click('[data-svr="bold"] .ph');await peReady(pg);ok(!(await pg.$('.pe-geo'))&&(await pg.$$eval('[data-pk] option',e=>e.map(o=>o.value))).includes('bgnd'),'船臺的照片不記座標，可以改放船臺的項目');await mv('APX6500-V001','cpwr');ok(JSON.stringify(await where())==='{"APX6500-B001":[],"APX6500-V001":["cpwr"]}','照片移到車裝臺：'+JSON.stringify(await where()));
    await pg.click('.back');await pg.click('[data-act="homeMode"][data-m="car"]');await pg.click('[data-act="openStation"]');await stTab(pg,'sv');await pg.click('[data-act="mbType"][data-v="suv"]');await pg.click('[data-svr="cpwr"] .ph');await peReady(pg);await mv('APX6500-B001','bpwr');ok(JSON.stringify(await where())==='{"APX6500-B001":["bpwr"],"APX6500-V001":[]}','再移回船臺：'+JSON.stringify(await where()));
    /* 複製、備份單一臺、另一支手機匯入、刪除 */
    await pg.click('.back');await pg.click('[data-act="homeMode"][data-m="boat"]');await pg.click('[data-act="openStation"]');await pg.click('[data-act="stCopy"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await sleep(300);{const L=await st();ok(L.length===2&&L[1].code==='APX6500-B002'&&L[1].boat.no===''&&L[1].boat.port==='乙水港'&&L[1].boat.volt==='28V','複製一臺：船名留空，位置、電壓照抄')}
    await home(pg);await pg.click('[data-act="openStation"]:has-text("APX6500-B001")');const one=await download(pg,()=>pg.click('[data-act="stBackup"]')),c2=await newCtx(browser),g=await open(c2,URLR);await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:one.buf});await g.waitForFunction(()=>/新增 1/.test(document.querySelector('#toast').textContent));{const [a]=await st(g);ok(JSON.stringify(a.boat)===JSON.stringify((await st())[0].boat)&&Object.keys(await kv(g,'photo:')).length===1,'另一支手機匯入：船型、位置、照片都一樣');await c2.close()}
    await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(500);{const L=await st();ok(L.length===1&&L[0].code==='APX6500-B002','刪除：只刪這一臺')}
    /* 之後再加新種類：這一版不認得的設備（退回舊版時會遇到），它的資料、照片分類都不可以動到；匯入時也不可以說成門窗案場 */
    {const c=await newCtx(browser),g=await open(c,URLR),Z={id:'z1',kind:'以後才有的',code:'Z-1',updated:'1',zz:{a:1}},pz={id:'pz',name:'z',radio:'z1',items:[],photos:['q1'],pt:{q1:'zhost'}},img='data:image/png;base64,'+photoPNG(8,8).toString('base64');await put(g,{'radio:st:z1':Z,projects:[pz],'photo:q1':img});await reopen(g);await g.click('[data-act="newStation"]');await stTab(g,'sv');await g.setInputFiles('[data-stph="host"]',{name:'a.png',mimeType:'image/png',buffer:photoPNG(80,60)});await g.waitForSelector('[data-svr="host"] .ph img[src]');await sleep(450);
      const D=await kv(g),p=D.projects.find(q=>q.id==='pz'),J=JSON.stringify;ok(D.projects.length===2&&J(p.pt)===J(pz.pt)&&J(p.photos)===J(pz.photos)&&J(D['radio:st:z1'])===J(Z)&&D['photo:q1']===img,'不認得的設備：別臺加照片、存檔之後，它的照片分類還在：'+J(p.pt));
      await home(g);await g.click('[data-act="settings"]');ok(/有 1 臺是較新版本建立的/.test(await g.innerText('main')),'設定頁講得出有幾臺看不到');await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(J({app:'mw-radio',v:3,projects:[pz],photos:{q1:img},radio:{v:1,stations:[Z,{id:'u2',kind:'fixed',code:'APX6500-050'}]}}))});await g.waitForFunction(()=>/已匯入/.test(document.querySelector('#toast').textContent));const t=await toast(g);ok(/1 臺是較新版本的/.test(t)&&!/門窗案場/.test(t),'匯入時只說有 1 臺要更新才收得到：'+t);await c.close()}
    /* 丈量大師沒有船臺的程式 */
    pg=await open(ctx,URL0);{const h=await pg.content();ok(!h.includes('船臺')&&!h.includes('BOAT='),'丈量大師裡沒有船臺')}await ctx.close()}

  // ===== 18. 問題彙整（無線電大師）：自動帶進來、整組一起選、改一個、記一個、照片、講稿、匯出、備份與兩支手機、存不進去、讀不到 =====
  if(want(18)){const J=JSON.stringify,W=()=>{window.__wl=0;Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{window.__wl++;return {release:async()=>{window.__wl--},addEventListener(){}}}}})};const ctx=await newCtx(browser);await ctx.addInitScript(W);let pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const main=(g=pg)=>g.innerText('main'),iss=async(g=pg)=>{await sleep(450);return kv(g,'radio:is:')},card=t=>pg.locator('.pbg',{has:pg.locator(`.pbh b:text-is("${t}")`)}),pl=t=>pg.locator('.pbp',{has:pg.locator(`.pbh b:text-is("${t}")`)}),cards=()=>pg.$$eval('.pbg .pbh b',e=>e.map(q=>q.textContent).join()),seg=v=>pg.click(`[data-act="pbSeg"][data-v="${v}"]`),back=()=>pg.click('.back'),
      grp=(t,f)=>card(t).locator(`[data-pbg="${f}"]`),yes=async()=>{await sleep(480);await pg.click('.sheet [data-r="1"]')},of=async(id,g=pg)=>Object.values(await iss(g)).filter(r=>r.id===id);
    ok(!(await pg.$('[data-act="pbGo"]')),'還沒有設備：首頁不出現問題彙整');
    /* 貼文字匯入 → 問題就在裡面了（虛構的地點） */
    await pg.click('[data-act="notes"]');await pg.fill('#ntText',[['甲山','400','20','數值ok，箱體損壞，打不開','目前延長線、新增電源'],['乙水','1/2','70','數值ok','目前延長線、新增電源'],['丙港','400','25','數值ok','目前在插座']].map(([n,c,l,g,p])=>`${n}安檢所\n饋線：重拉（${c}）、長度${l}米\n接地：${g}\n電源：${p}`).join('\n\n'));await pg.click('[data-act="ntGo"]');await pg.waitForSelector('[data-act="pbGo"]');
    ok(/問題彙整（6）/.test(await main())&&(await pg.$$eval('.card',e=>e.map(q=>(q.innerText.match(/問題 \d+/)||[''])[0]).join()))==='問題 3,問題 2,問題 1','貼完文字，首頁就有件數：'+(await main()).slice(0,120));
    await pg.click('[data-act="pbGo"]');ok(await cards()==='饋線要重拉,目前用延長線供電,接地箱損壞'&&/會勘 3 個地點，都有問題，歸納成 3 種、共 6 件/.test(await main())&&/400 饋線 2 處共 45\u00a0m\s*1\/2 饋線 1 處共 70\u00a0m/.test(await card('饋線要重拉').innerText())&&!Object.keys(await iss()).length,'照問題歸納；還沒改之前什麼都不用存：'+await cards());
    /* 整組一起選：卡片不跳位置，再進來才照急的排 */
    await grp('接地箱損壞','lv').selectOption('hi');ok(await cards()==='饋線要重拉,目前用延長線供電,接地箱損壞'&&await card('接地箱損壞').locator('.chip.hi').count()===1,'選了急：這張卡先留在原地');await grp('饋線要重拉','ask').selectOption('fund');{const r=await iss();ok(Object.keys(r).length===4&&Object.values(r).filter(q=>q.ask==='fund').length===3&&Object.values(r).every(q=>!q.own.length),'三個地點一起選「經費」：'+Object.keys(r).length)}
    await back();await pg.click('[data-act="pbGo"]');ok((await cards()).startsWith('接地箱損壞,饋線要重拉'),'再進來，急的排最前面');
    /* 改其中一個地點；游標還在欄位裡就直接點別的 */
    await pg.evaluate(()=>scrollTo(0,300));const y0=await pg.evaluate(()=>scrollY);await card('饋線要重拉').locator('.chip:has-text("乙水")').click();ok(await pg.innerText('.title')==='乙水安檢所'&&await pg.inputValue('[data-pbf="d"]')==='1/2 饋線，約 70 m'&&await pg.isVisible('[data-pbf="cost"]'),'點地點進去改；選了經費才問金額');
    await pg.fill('[data-pbf="d"]','外皮破裂，已經進水');await pg.fill('[data-pbf="cost"]','不知道');await pg.click('[data-pbf="do"]');ok(/金額請填數字/.test(await toast(pg))&&await pg.inputValue('[data-pbf="cost"]')==='','金額看不懂：講清楚，不亂存');await pg.fill('[data-pbf="cost"]','1.2 萬');await pg.click('.pbq');await pg.selectOption('[data-pbf="st"]','do');ok(await pg.inputValue('[data-pbf="cost"]')==='12000','「1.2 萬」換成 12000');
    await pg.fill('[data-pbf="do"]','先請廠商估價');await back();await pg.waitForSelector('.pbg');ok(Math.abs(await pg.evaluate(()=>scrollY)-y0)<3&&/各地點不一樣|經費/.test(await grp('饋線要重拉','ask').evaluate(e=>e.selectedOptions[0].text))&&/乙水安檢所\s*先請廠商估價/.test(await card('饋線要重拉').innerText())&&/乙水安檢所（處理中）/.test(await card('饋線要重拉').innerText()),'返回同一個位置，不一樣的作法標出是哪裡');
    {const [r]=(await of('feed-new')).filter(q=>q.cost);ok(r.d==='外皮破裂，已經進水'&&r.do==='先請廠商估價'&&r.own.join()==='d,do'&&r.cost===12000&&r.st==='do','直接點別的地方，打的字也有存到')}
    await card('饋線要重拉').locator('.chip:has-text("乙水")').click();await pg.click('[data-act="pbSame"]');await yes();{const r=await of('feed-new');ok(r.length===3&&r.every(q=>q.do==='先請廠商估價'&&q.cost===12000)&&r.filter(q=>q.st==='do').length===1&&r.filter(q=>q.d.includes('進水')).length===1,'套用到另外 2 處：作法、金額一樣，現場狀況和進度不動')}await back();
    /* 不列入 → 放回來；已解決 */
    await card('接地箱損壞').locator('.chips .chip').click();await pg.click('[data-act="pbOff"]');await pg.waitForSelector('.pbg');ok(!(await cards()).includes('接地箱')&&/不列入的（1）/.test(await main())&&/共 5 件/.test(await main()),'不列入：不算在內');await pg.click('summary:has-text("不列入的")');await pg.click('details .pbr');await pg.click('[data-act="pbOff"]');ok(await pg.isVisible('.pbq')&&!(await pg.isVisible('text=沒有列入彙整')),'可以放回來');
    await pg.selectOption('[data-pbf="st"]','ok');await back();ok(/已解決（1）/.test(await main())&&!(await cards()).includes('接地箱'),'已解決的移到下面');
    /* 照地點：這裡加一個，別的地點也有就一起加 */
    await seg('p');ok(/2 件/.test(await pl('甲山安檢所').innerText())&&await pg.$$eval('.pbp',e=>e.length)===3,'照地點：每個地點都列');await pl('甲山安檢所').locator('[data-act="pbAdd"]').click();await yes();ok(/先選是什麼問題/.test(await toast(pg)),'沒選問題：說要選什麼');await pg.selectOption('[data-pa="q"]','rx-bad');await pg.click('.sheet summary');await pg.click('.sheet .chip:has-text("丙港")');await pg.click('.sheet [data-r="1"]');
    ok(/已加到 2 個地點/.test(await toast(pg))&&/通話不清楚/.test(await pl('甲山安檢所').innerText())&&/通話不清楚/.test(await pl('丙港安檢所').innerText())&&!/通話不清楚/.test(await pl('乙水安檢所').innerText()),'同樣的問題一次加兩個地點');
    /* 自己打的：先選地點；名稱可以改、不可以空白；別的地點可以直接選 */
    await pg.click('.dock [data-act="pbAdd"]');await yes();ok(/先選是哪一個地點/.test(await toast(pg)),'從下面的按鈕加：先選地點');await pg.selectOption('[data-pa="s"]',{label:'乙水安檢所'});await pg.selectOption('[data-pa="q"]','__own');await pg.click('.sheet [data-r="1"]');ok(/請寫是什麼問題/.test(await toast(pg)),'沒寫：提醒');await pg.fill('[data-pa="t"]','值班臺太小');await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pbq input');
    await pg.fill('[data-pbf="t"]','');await pg.click('[data-pbf="do"]');ok(/不能空白/.test(await toast(pg))&&await pg.inputValue('[data-pbf="t"]')==='值班臺太小','名稱不能空白');await pg.fill('[data-pbf="do"]','換大一點的桌子');await back();
    await pl('丙港安檢所').locator('[data-act="pbAdd"]').click();await sleep(480);ok(/自己打過的/.test(await pg.innerHTML('[data-pa="q"]')),'打過的可以再選');await pg.selectOption('[data-pa="q"]',{label:'值班臺太小'});await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pbq input');ok(await pg.inputValue('[data-pbf="do"]')==='換大一點的桌子'&&/套用到另外 1 處/.test(await main()),'作法也帶過來，兩個地點歸在同一種');
    /* 刪除自己加的 */
    await pg.click('[data-act="pbDel"]');await kill2(pg);await pg.waitForSelector('.pbp');ok((await of('rx-bad')).length===2&&Object.values(await iss()).filter(r=>r.t==='值班臺太小').length===1,'刪除只刪這一個');
    /* 已經有的再加一次：打開原本那一個 */
    await pl('乙水安檢所').locator('[data-act="pbAdd"]').click();await sleep(480);await pg.selectOption('[data-pa="q"]','pwr-ext');await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pbq');ok(/從會勘帶進來的/.test(await main())&&!(await of('pwr-ext')).length,'已經有的：打開原本那一個，不重複');await back();
    /* 會勘頁：改了會勘，問題跟著變；字剛打完就點下面的按鈕，要一次就點到 */
    await pl('甲山安檢所').locator('[data-act="pbSv"]').click();await pg.waitForSelector('#pbsv');ok(/這裡的問題（3）/.test(await pg.innerText('#pbsv')),'會勘頁列出這裡的問題');await pg.selectOption('[data-svs="sv.pwr"]','目前在插座');ok(!/延長線/.test(await pg.innerText('#pbsv'))&&/這裡的問題（2）/.test(await pg.innerText('#pbsv')),'電源改好了：問題馬上不見');
    await pg.selectOption('[data-svs="sv.pwr"]','__own');await pg.fill('[data-rs="sv.pwr"]','電源線太短，接不到插座');ok(/電源線不夠長/.test(await pg.innerText('#pbsv')),'自己打的也看得出來');await pg.click('#pbsv .pbr:has-text("電源線不夠長")');await pg.waitForSelector('.pbq');ok(await pg.inputValue('[data-pbf="d"]')==='電源線太短，接不到插座','剛打完字就點，一次就點到');
    /* 照片：直接加進這一項，自動打勾；不要的拿掉 */
    await pg.setInputFiles('[data-stph="pwr"]',[libF(await jpgOf(pg,900,600,1),1),libF(await jpgOf(pg,600,900,2),2)]);await pg.waitForFunction(()=>document.querySelectorAll('.photos .ph.sel').length===2);await pg.click('.photos .ph >> nth=1');{const [r]=await of('pwr-len'),D=await kv(pg,'projects'),p=D.projects.find(q=>q.photos.length);ok(r.ph.join()===p.photos[0]&&p.photos.length===2&&p.photos.every(id=>p.pt[id]==='pwr'),'照片放進會勘的「電源」，報告只放打勾的')}
    await back();ok(await pg.innerText('.title')==='甲山安檢所'&&await pg.$$eval('[data-svr="pwr"] .ph',e=>e.length)===2,'返回會勘頁，照片在電源那一列');
    /* 講稿：螢幕保持亮著、可以複製 */
    await pg.click('#pbsv [data-act="pbGo"]');ok(await pg.evaluate(()=>window.__wl)===0,'一般頁面不用一直亮著');await seg('t');{const t=await pg.innerText('.pbt');ok(/^這次會勘 3 個地點，都有問題/.test(t)&&/第一，饋線要重拉，3 處都有。/.test(t)&&/需要經費，概估 36,000 元/.test(t)&&/已經解決的有 1 件。/.test(t)&&await pg.evaluate(()=>window.__wl)===1,'講稿：'+t.slice(0,160))}
    await ctx.grantPermissions(['clipboard-read','clipboard-write']);await pg.click('[data-act="pbCopy"]');ok(await pg.evaluate(()=>navigator.clipboard.readText()).then(t=>/^這次會勘 3 個地點[^]*\n\n第一，/.test(t)),'複製講稿');await seg('q');ok(await pg.evaluate(()=>window.__wl)===0,'離開講稿就放掉');
    /* 匯出 */
    {const out=async n=>download(pg,async()=>{await pg.click('[data-act="pbOut"]');await sleep(480);await pg.locator('.sheet button').nth(n).click()});await pg.click('[data-act="pbOut"]');ok(/還有 \d 種問題沒選「要上級協助什麼」/.test(await pg.innerText('.sheet'))&&/照片 1 張/.test(await pg.innerText('.sheet')),'匯出前講清楚有多少');await sleep(480);await pg.click('.sheet button:has-text("取消")');
      const w=await out(0),t=w.buf.toString();ok(/^無線電問題彙整_\d{4}-\d\d-\d\d\.docx$/.test(w.name)&&['無線電會勘問題彙整報告','需要上級協助的事項','36,000 元','已解決的問題','word/media/image1','先請廠商估價'].every(q=>t.includes(q))&&!t.includes('image2'),'Word：表格、金額、挑過的照片');
      if(JSPDF){const p=await out(1),q=await out(2);ok(p.buf.slice(0,4).toString()==='%PDF'&&q.buf.slice(0,4).toString()==='%PDF'&&p.buf.toString('latin1').split('/Subtype /Image').length>q.buf.toString('latin1').split('/Subtype /Image').length,'PDF：有照片、沒照片兩種')}else skip('問題彙整 PDF')}
    if(SHOTS)for(const [sch,n] of [['light','淺'],['dark','深']]){await pg.emulateMedia({colorScheme:sch});for(const v of ['q','p','t']){await seg(v);await pg.screenshot({path:path.join(SHOTS,`18-${v}-${n}.png`),fullPage:true})}await seg('q')}
    /* 備份到另一支手機：兩邊都改過，新的留下；舊備份不會蓋掉後來改的 */
    const set=async g=>{if(await g.$('.back'))await g.click('.back');await g.click('[data-act="settings"]')},sm=async g=>{if(await g.$('.back'))await g.click('.back');await g.click('[data-act="pbGo"]')},bk=async g=>{await set(g);return (await download(g,()=>g.click('[data-act="backupAll"]'))).buf},imp=async(g,buf,re)=>{await set(g);await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:buf});await g.waitForFunction(re=>new RegExp(re).test(document.querySelector('#toast').textContent),re)};
    const b1=await bk(pg);{const o=JSON.parse(b1.toString());ok(o.radio.issues.length===Object.keys(await iss()).length&&o.radio.issues.length>=8,'備份帶著問題紀錄：'+o.radio.issues.length)}
    const c2=await newCtx(browser),g=await open(c2,URLR);g.setDefaultTimeout(8000);await imp(g,b1,'問題紀錄 \\d+ 筆');ok(J(await iss(g))===J(await iss()),'另一支手機匯入：一模一樣');await sm(g);await g.locator('.pbg:has-text("饋線要重拉") [data-pbg="ask"]').selectOption('yes');const b2=await bk(g);
    await sleep(1100);await sm(pg);await card('通話不清楚或收不到').locator('[data-pbg="lv"]').selectOption('hi');await imp(pg,b2,'問題紀錄 3 筆');{const r=await iss();ok(Object.values(r).filter(q=>q.ask==='yes').length===3&&Object.values(r).filter(q=>q.id==='rx-bad').every(q=>q.lv==='hi'),'拿回來匯入：對方後來改的收進來，自己後來改的還在')}
    /* 不可信的備份 */
    {const st=Object.values(await kv(pg,'radio:st:')),X='<img src=x onerror="window.__xss=1">',evil={app:'mw-radio',v:3,projects:[],photos:{},radio:{v:1,stations:[st[0]],issues:[{id:'zz1',sid:st[0].id,t:X,d:X,do:X,man:1,updated:'2099-01-01T00:00:00Z',lv:X,ask:X},{id:'x:y"><b>',sid:st[0].id,t:'a'},{id:'zz2',sid:'沒有這臺',t:'b'},null,5,{id:'new-code',sid:st[0].id,t:'以後才有的問題',d:'說明',man:1,updated:'2099-01-01T00:00:00Z'}]}};
      await imp(pg,Buffer.from(J(evil)),'問題紀錄 2 筆');await sm(pg);for(const v of ['p','t','q'])await seg(v);await pg.locator('.pbg').filter({hasText:'__xss'}).locator('.chips .chip').click();ok(await pg.inputValue('[data-pbf="t"]')===X&&!(await pg.evaluate(()=>window.__xss)),'匯入的文字只當文字');await pg.click('[data-act="pbDel"]');await kill2(pg);await pg.waitForSelector('.pbg');ok(/以後才有的問題/.test(await cards()),'比較新的版本才有的問題：照樣列得出來')}
    /* 存不進去：說清楚，之後補存 */
    await jam(pg,true);await grp('目前用延長線供電','lv').selectOption('hi');await pg.waitForFunction(()=>/存/.test(document.querySelector('#toast').textContent));await jam(pg,false);ok(!(await of('pwr-ext')).length,'存不進去：先說');await grp('目前用延長線供電','ask').selectOption('work');{const [r]=await of('pwr-ext');ok(r&&r.lv==='hi'&&r.ask==='work','下一次存的時候一起補上')}
    /* 刪設備：記過的問題一起刪，別臺的不動 */
    {const all=Object.values(await kv(pg,'radio:st:')),z=all.find(x=>x.unit.post==='丙港安檢所'),n=Object.values(await iss()).filter(r=>r.sid!==z.id).length;await back();await pg.click(`.card[data-id="${z.id}"]`);await pg.click('[data-act="stDel"]');await kill2(pg);await pg.waitForSelector('[data-act="pbGo"]');const r=Object.values(await iss());ok(r.length===n&&r.every(q=>q.sid!==z.id),'刪設備：問題紀錄跟著刪')}
    /* 重開還在；讀不到問題紀錄時不可以改、不可以備份（不然會把舊的蓋掉、或交出少東西的備份） */
    const was=J(await iss());await reopen(pg);await pg.waitForSelector('[data-act="pbGo"]');ok(J(await iss())===was,'重開 App：都還在');
    {const p2=await ctx.newPage();p2.on('pageerror',e=>errs.push(String(e&&e.message||e)));await p2.addInitScript(()=>{for(const [C,F] of [[IDBObjectStore.prototype,['openCursor','getAll','getAllKeys']]])for(const f of F){const o=C[f];C[f]=function(r,...a){if(r&&String(r.lower).startsWith('radio:is:'))throw new Error('read');return o.call(this,r,...a)}}});await p2.goto(URLR);await p2.waitForSelector('[data-act="pbGo"]');await p2.click('[data-act="pbGo"]');ok(/讀不到之前記下來的問題/.test(await p2.innerText('main')),'讀不到：寫在畫面上');await p2.locator('.pbg [data-pbg="lv"] >> nth=0').selectOption('hi');ok(/讀不到/.test(await toast(p2)),'不可以改');
      await set(p2);await p2.click('[data-act="backupAll"]');await p2.waitForFunction(()=>/讀不到之前記下來的問題/.test(document.querySelector('#toast').textContent));await p2.evaluate(()=>{document.querySelector('#toast').textContent=''});await p2.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:b1});await p2.waitForFunction(()=>/匯入失敗：讀不到之前/.test(document.querySelector('#toast').textContent));ok(J(await kv(p2,'proj'))===J(await kv(pg,'proj'))&&J(await kv(p2,'photo:'))===J(await kv(pg,'photo:')),'也不匯入，什麼都沒動');await p2.close();ok(J(await iss())===was,'資料沒有被動到')}
    /* 站臺沒打開（連點標題 5 下）就不列；打開了才算 */
    await put(pg,{'radio:st:zs':{id:'zs',kind:'site',code:'S-1',updated:'2026-12-24T00:00:00Z',site:{name:'高山站',q:{room:'已有冷氣，要維修'}}}});await reopen(pg);await pg.waitForSelector('[data-act="pbGo"]');const n0=(await main()).match(/問題彙整（(\d+)/)[1];await pg.click('[data-act="pbGo"]');ok(!/機房冷氣/.test(await main()),'隱藏的站臺不會跑出來');await back();for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');await pg.waitForSelector('[data-act="homeMode"][data-m="site"]');ok(+(await main()).match(/問題彙整（(\d+)/)[1]===+n0+1,'打開站臺後一起算');
    await pg.click('[data-act="pbGo"]');ok(/機房冷氣要維修/.test(await cards()),'站臺的問題：'+await cards());await pg.selectOption('[data-pbs="kind"]','site');ok(await cards()==='機房冷氣要維修'&&/會勘 1 座站臺，有 1 件問題/.test(await main()),'只看站臺');
    pg=await open(ctx,URL0);{const h=await pg.content();ok(!h.includes('ISS=')&&!h.includes('pbGo')&&!/問題彙整/.test(await main()),'丈量大師裡沒有問題彙整')}await c2.close();await ctx.close()}

  // ===== 19. 四種設備都能一次加多張照片再分到各個位置：每個分頁右上角都有「加照片」，車裝臺、船臺還沒選車種（船型）也可以 =====
  if(want(19))await Promise.all([['fixed',390],['car',390],['boat',360],['site',320]].map(async([K,W])=>{const ctx=await newCtx(browser,{viewport:{width:W,height:760}}),pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);
    const pics=(n,a=0)=>Array.from({length:n},(_,i)=>({name:`IMG_${a+i}.png`,mimeType:'image/png',buffer:photoPNG(1200,900+a+i)})),P=async()=>{await sleep(450);return (await kv(pg)).projects.find(p=>p.radio)},say=m=>`${K} ${W} 寬：${m}`,move=async(n,k)=>{for(let i=0;i<n;i++)await pg.click(`.tick .ph >> nth=${i}`);await pg.selectOption('[data-so="to"]',k)};
    /* 用一般人會按的那顆按鈕打開選照片的視窗，不是直接塞檔案：按鈕被蓋住、沒接好都會在這裡失敗 */
    const add=async(sel,L)=>{const [c]=await Promise.all([pg.waitForEvent('filechooser'),pg.click(sel)]);ok(c.isMultiple(),say('可以一次選很多張'));await c.setFiles(L);await pg.waitForSelector('.tick .ph');await pg.waitForFunction(()=>!document.querySelector('#busy.on'))};
    if(K==='site')for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');await pg.click(`[data-act="homeMode"][data-m="${K}"]`);await pg.click('[data-act="newStation"]');
    const type=K==='car'?'suv':K==='boat'?'cab':'',name=K==='car'||K==='boat'?'架設位置':'會勘',tabs=await pg.$$eval('.tabs [data-v]',e=>e.map(b=>b.dataset.v)),wide=()=>pg.evaluate(()=>document.documentElement.scrollWidth>innerWidth||[...document.querySelectorAll('header *,main .svr,main .svq *')].some(e=>e.offsetParent&&e.getBoundingClientRect().right>innerWidth+1));
    for(const v of tabs){await stTab(pg,v);const b=await pg.$eval('.barcam',e=>{const r=e.getBoundingClientRect(),q=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>=44&&r.height>=44&&e.contains(q)&&r.right<=innerWidth});ok(b&&!(await wide()),say(`「${v}」分頁右上角按得到「加照片」`));ok(await pg.$eval('.title',e=>e.scrollWidth<=e.clientWidth),say('編號沒有被切掉'))}
    /* 編號打到一半就去加照片：剛打的字要在（編號是離開欄位才存） */
    await stTab(pg,'info');await pg.fill('[data-rs="code"]','T-19');await pg.focus('[data-rs="code"]');await add('.barcam',pics(5));let p=await P();const I=p.photos;ok(Object.values(await kv(pg,'radio:st:'))[0].code==='T-19'&&I.length===5&&!p.pt,say('5 張都進來，編號也存了'));
    const opt=await pg.$$eval('[data-so="to"] option',e=>e.map(o=>o.value).filter(v=>v&&!v.startsWith('__'))),[a,b]=[opt[0],opt[opt.length-1]];ok(opt.length>=6&&(await pg.innerText('.back')).includes(name),say(`有 ${opt.length} 個位置可以分，返回鍵寫著${name}`));
    await move(2,a);await move(1,b);p=await P();ok(JSON.stringify(p.pt)===JSON.stringify({[I[0]]:a,[I[1]]:a,[I[2]]:b}),say('2 張放第一項、1 張放最後一項：'+JSON.stringify(p.pt)));
    /* 從資料頁加的，返回後在清單上看得到放好的照片 */
    const seen=()=>pg.$$eval('[data-svr]',e=>Object.fromEntries(e.map(r=>[r.dataset.svr,r.querySelectorAll('.ph img[src]').length]).filter(q=>q[1])));
    await pg.click('.back');await pg.waitForFunction(()=>document.querySelectorAll('[data-svr] .ph img[src]').length===3);ok(JSON.stringify(await seen())===JSON.stringify({[a]:2,[b]:1})&&/2 張還沒分類/.test(await pg.innerText('.svq')),say('返回清單：照片在對的位置，還有 2 張沒分'));
    ok((await pg.$$eval('[data-svr]',e=>e.length))===opt.length&&!!(await pg.$('[data-act="mbType"]'))===!!type&&!!(await pg.$('.svf'))===!type,say(type?'還沒選種類：每一項都能放照片，位置的選單先不出現':'每一項都有選單'));
    if(type){/* 個別那一項也加得進去；選了種類，照片都還在 */const [c]=await Promise.all([pg.waitForEvent('filechooser'),pg.click(`[data-svr="${opt[1]}"] .svr-cam`)]);await c.setFiles(pics(1,7));await pg.waitForFunction(k=>document.querySelectorAll(`[data-svr="${k}"] .ph img[src]`).length===1,opt[1]);ok(!(await wide()),say('沒有超出畫面'));
      await pg.click(`[data-act="mbType"][data-v="${type}"]`);await pg.waitForSelector('[data-svr] .svf');await pg.waitForFunction(()=>document.querySelectorAll('[data-svr] .ph img[src]').length===4);ok(JSON.stringify(await seen())===JSON.stringify({[a]:2,[opt[1]]:1,[b]:1})&&!(await pg.$('[data-act="mbType"]')),say('選了種類：照片都還在，位置可以選了'))}
    /* 在別的分頁加：一樣直接去分，全部分完的按鈕也回清單 */
    await stTab(pg,tabs[tabs.length-1]);await add('.barcam',pics(1,20));ok((await pg.innerText('[data-so="f"] option:checked'))==='還沒分類（3）',say('從最後一個分頁加：接著分'));await pg.click('[data-act="soAll"]');await pg.selectOption('[data-so="to"]',a);await pg.waitForSelector(`main .b.primary:has-text("回${name}清單")`);await pg.click('main .b.primary');await pg.waitForSelector('#svrows');ok((await seen())[a]===5&&/☑️ 整理照片$/.test((await pg.innerText('.svq')).trim()),say('全部分好：'+JSON.stringify(await seen())));
    await ctx.close()}));

  // ===== 20. 地點名稱、排序、自己排 =====
  if(want(20)){const ctx=await newCtx(browser);const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);const J=JSON.stringify;await demoIn(pg);
    const heads=()=>pg.$$eval('.card.nm b',e=>e.map(x=>x.textContent)),ids=()=>pg.$$eval('.card',e=>e.map(x=>x.dataset.id).join()),h2=()=>pg.$$eval('#rlist h2, main h2',e=>[...new Set(e.map(x=>x.textContent))].filter(t=>/甲山|未填/.test(t))),sort=v=>pg.selectOption('[data-ls="sort"]',v),wide=()=>pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    /* 地點：不管有沒有安檢所，大字都是地點，不是型號 */
    const H=await heads();ok(H.length===9&&['乙水安檢所','丙角安檢所','第九隊','丁海巡防區','勤務中心','第十隊 值班桌'].every(t=>H.includes(t))&&H.filter(t=>t==='戊灣安檢所').length===2&&H.filter(t=>/^T-/.test(t)).join()==='T-012','清單的大字是地點；只有完全沒填單位的才用編號：'+H);
    ok(/T-010/.test(await pg.innerText('.card[data-id="f7"] .big'))&&!(await pg.$('.card[data-id="f9"] .big'))&&J(await h2())===J(['甲山分署','甲山分署 › 第八隊','甲山分署 › 第九隊','未填單位'])&&await ids()==='f4,f5,f6,f1,f2,f3,f7,f8,f9','編號放右邊；沒有安檢所的隊、巡防區、中心放在同一組：'+J(await h2())+await ids());
    await pg.click('.card[data-id="f7"]');ok(await pg.innerText('.title')==='戊灣安檢所（T-010）','同一個地點有兩臺：標題加編號才分得出來');await pg.click('.back');await pg.click('.card[data-id="f6"]');ok(await pg.innerText('.title')==='第十隊 值班桌','標題是地點');
    if(!(await pg.$('[data-act="stReport"]')))await stTab(pg,'sv');{const w=await download(pg,async()=>{await pg.click('[data-act="stReport"]');await pg.click('.sheet [data-r="docx"]')});ok(/^第十隊_值班桌_\d{4}-\d\d-\d\d_會勘報告\.docx$/.test(w.name)&&w.buf.toString().includes('第十隊 值班桌'),'報告和檔名也用地點：'+w.name)}await pg.click('.back');
    /* 排序 */
    ok((await pg.$$eval('[data-ls="sort"] option',e=>e.map(o=>o.value))).join()===',name,code,new,date,todo,prob,own','排序選單');
    await sort('code');ok(await ids()==='f1,f2,f3,f4,f5,f6,f7,f8,f9'&&!(await h2()).length&&/甲山分署 › 第八隊/.test(await pg.innerText('.card[data-id="f1"]')),'照編號：一長串，隊名寫在卡片上');
    await sort('new');ok((await ids()).startsWith('f2,f1,f3,'),'最近改過的在前');await sort('date');ok((await ids()).startsWith('f2,f1,f6,'),'會勘日期新的在前，沒填的在後');await sort('prob');ok(['f4','f1'].includes((await ids()).split(',')[0]),'問題多的在前：'+await ids());await sort('todo');ok((await ids()).endsWith('f1')||/f1|f4/.test((await ids()).split(',').slice(-2).join()),'還沒做完的在前：'+await ids());
    await sort('name');{const n=await heads();ok(J(n)===J([...n].sort(RQ.cmp)),'照地點名稱')}await sleep(450);await reopen(pg);ok(await pg.$eval('[data-ls="sort"]',e=>e.value)==='name','重開還記得怎麼排');
    /* 每一種設備各記各的 */
    await pg.click('[data-act="homeMode"][data-m="car"]');ok(await pg.$eval('[data-ls="sort"]',e=>e.value)===''&&(await heads()).join()==='KAA-0001,第九隊的車','車裝臺的排序是另外記的；有車牌用車牌，沒有就寫哪一隊的車：'+await heads());await pg.click('[data-act="homeMode"][data-m="fixed"]');
    /* 自己排 */
    await sort('');const L0=(await ids()).split(',');await sort('own');const od=()=>pg.$$eval('#odl .odr',e=>e.map(x=>x.dataset.id).join()),on=()=>pg.$eval('#odl .on',e=>e.dataset.id),nud=v=>pg.click(`.dock [data-nud="${v}"]`);
    ok(await pg.innerText('.title')==='調整順序'&&await od()===L0.join()&&await on()===L0[0]&&await pg.isDisabled('[data-act="odTop"]'),'第一次自己排：從現在看到的順序開始');
    await pg.click('.odr[data-id="f9"]');await pg.click('[data-act="odTop"]');ok((await od()).startsWith('f9,f4,')&&await on()==='f9'&&(await pg.$$eval('#odl .idx',e=>e.map(x=>x.textContent).join('')))==='123456789','移到最上面，號碼跟著變');
    await nud('0,1');await nud('0,1');ok((await od()).startsWith('f4,f5,f9,'),'往下兩格');await nud('0,-1');ok((await od()).startsWith('f4,f9,f5,'),'往上一格');await pg.selectOption('[data-ls="at"]','5');ok((await od()).split(',')[5]==='f9','直接選第 6 個');
    {const b=await pg.locator('.dock [data-nud="0,-1"]').boundingBox();await pg.mouse.move(b.x+b.width/2,b.y+b.height/2);await pg.mouse.down();await sleep(1300);await pg.mouse.up();ok((await od()).startsWith('f9')&&await pg.isDisabled('[data-act="odTop"]'),'按住會一直走，到最上面就停：'+await od())}
    await nud('0,-1');ok(/已經在最上面/.test(await toast(pg))&&(await od()).startsWith('f9'),'已經在最上面：說明，不會亂動');await pg.setViewportSize({width:320,height:568});ok(await wide()<=0,'320 px 寬不會左右捲');await pg.setViewportSize({width:390,height:844});
    const mine=await od();await pg.click('.back');ok(await ids()===mine&&await pg.$eval('[data-ls="sort"]',e=>e.value)==='own','清單照自己排的');await sleep(450);await reopen(pg);ok(await ids()===mine,'重開還在');
    await pg.click('[data-act="newStation"]');await pg.click('.back');{const L=(await ids()).split(',');ok(L.slice(0,9).join()===mine&&L.length===10,'新增的放最後，排好的不動')}
    ok(['f1','f2','f3','f4'].every(id=>mine.includes(id))&&(await kv(pg,'settings')).settings.ord.fixed.length===9,'順序存在設定裡');
    /* 複製整臺：安檢所也空著；填好以後標題馬上跟著換 */
    await pg.click('.card[data-id="f1"]');await pg.click('[data-act="stCopy"]');ok(/安檢所、主機序號/.test(await pg.innerText('.sheet')),'複製前說哪些要重新填');await sleep(480);await pg.click('.sheet [data-r="0"],.sheet [data-r="1"]');await pg.waitForFunction(()=>/已複製成/.test(document.querySelector('#toast').textContent));/* 剛才新增的那一臺也還沒填安檢所，所以加編號 */ok(await pg.innerText('.title')==='第八隊（APX6500-002）'&&await pg.inputValue('[data-rs="unit.post"]')===''&&await pg.inputValue('[data-rs="unit.grp"]')==='第八隊','複製整臺：名稱是「第八隊」，不會變成兩個乙水安檢所');await setField(pg,'[data-rs="unit.post"]','庚嶼安檢所');ok(await pg.innerText('.title')==='庚嶼安檢所','填了安檢所，標題馬上換');
    /* 上一臺只有到隊（沒有安檢所）：一樣把三格打開，看得到沿用了哪個隊；車、船的名稱是車牌、船名，照舊整個沿用、不打開 */
    await setField(pg,'[data-rs="unit.post"]','');await pg.click('.back');await pg.click('[data-act="newStation"]');ok((await Promise.all(['br','grp','post'].map(k=>pg.inputValue(`[data-rs="unit.${k}"]`)))).join()==='甲山分署,第八隊,','上一臺沒有安檢所：三格也打開');await pg.click('[data-act="stDel"]');await kill2(pg);await pg.waitForSelector('.card');
    await pg.click('[data-act="homeMode"][data-m="car"]');await pg.click('[data-act="newStation"]');ok(!(await pg.$('[data-rs="unit.post"]'))&&/甲山分署/.test(await pg.$eval('[data-su]',e=>e.selectedOptions[0].textContent)),'新增車裝臺：單位整個沿用');await pg.click('[data-act="stDel"]');await kill2(pg);await pg.waitForSelector('.card');await pg.click('[data-act="homeMode"][data-m="fixed"]');
    await pg.click('.card:has-text("APX6500-002")');await pg.click('[data-act="stDel"]');await kill2(pg);await pg.waitForSelector('.card');
    /* 設定壞掉（別的程式寫壞、舊版留下的）：照樣打得開 */
    {await sleep(450);const s=(await kv(pg,'settings')).settings;await put(pg,{settings:{...s,sort:'壞掉',ord:{fixed:{a:1}}}});await reopen(pg);ok(await pg.$$eval('.card',e=>e.length)===10&&await pg.$eval('[data-ls="sort"]',e=>e.value)==='','排序設定壞掉：當成照單位，清單照常')}
    await ctx.close()}

  // ===== 21. 勾選匯出報告：合成一份、每處一個、分享、取消、有一處做不出來 =====
  if(want(21)){const ctx=await newCtx(browser);let pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);await demoIn(pg,{f1:['p1','p2'],f2:['p3'],c1:['p4']});
    const cnt=()=>pg.innerText('.dock-s'),on=()=>pg.$$eval('.our.on',e=>e.map(x=>x.dataset.id).join()),pick=async(...L)=>{for(const id of L)await pg.click(`.our[data-id="${id}"]`)},ask=async o=>{await pg.click('[data-act="outRep"]');await sleep(480);for(const [k,v] of Object.entries(o))await pg.selectOption(`[data-oo="${k}"]`,v)},go=()=>pg.click('.sheet [data-r="1"]');
    await pg.click('[data-act="outGo"]');ok(await pg.innerText('.title')==='勾選匯出'&&await pg.$$eval('.our',e=>e.length)===9&&await pg.isDisabled('[data-act="outRep"]')&&await pg.isDisabled('[data-act="outBak"]'),'一開始都沒勾，不能匯出');
    await pick('f1','f3');ok(await on()==='f1,f3'&&/已勾 2 處・照片 2 張/.test(await cnt()),'打勾：'+await cnt());await pick('f3');ok(await on()==='f1','再點一次取消');await pg.click('.ouk:has-text("第九隊") [data-act="outGrp"]');ok(await on()==='f1,f7,f8'||await on()==='f1,f3,f7,f8','選這組：'+await on());
    await pg.click('[data-act="outAll"]');ok(/已勾 9 處/.test(await cnt()),'全選');await pg.click('[data-act="outNone"]');ok(!(await on()),'全不選');await pg.selectOption('[data-ls="kind"]','');await pg.click('[data-act="outAll"]');ok(/已勾 12 處・照片 4 張/.test(await cnt()),'三種設備一起選：'+await cnt());
    /* 合成一個 Word */
    await ask({w:'sv',f:'docx',one:'1',ph:'1'});{const w=await download(pg,go),t=w.buf.toString(),X=t.slice(t.indexOf('<w:document'),t.indexOf('</w:document>'));ok(/^無線電設備報告_12處_[\d-]+\.docx$/.test(w.name)&&(X.match(/w:anchor="p\d+"/g)||[]).length===12&&(X.match(/w:bookmarkStart /g)||[]).length===12&&['乙水安檢所','第九隊','勤務中心','KAA-0001','甲船一號'].every(s=>X.includes(s))&&(t.match(/word\/media\/image\d+\.jpg/g)||[]).length>=4,'合成一個 Word：目錄 12 處、照片都在：'+w.name);ok(!/undefined|NaN|\[object/.test(X),'沒有奇怪的字')}
    await pg.click('[data-act="outNone"]');await pg.selectOption('[data-ls="kind"]','fixed');await pick('f1','f2');await ask({w:'sv',f:'docx',one:'1',ph:'0'});{const w=await download(pg,go);ok(/^無線電固定臺會勘報告_2處_/.test(w.name)&&!/word\/media\/image\d+\.jpg/.test(w.buf.toString()),'不放照片：檔案裡沒有照片：'+w.name)}
    if(JSPDF){await ask({w:'sv',f:'pdf',one:'1',ph:'1'});const p=await download(pg,go);ok(/_2處_.*\.pdf$/.test(p.name)&&p.buf.slice(0,5).toString()==='%PDF-','合成一個 PDF')}else skip('沒有設定 JSPDF，不測合成 PDF');
    /* 每一處一個檔案：不能分享檔案的瀏覽器給一個 ZIP */
    await ask({w:'sv',f:'docx',one:'0',ph:'1'});{const w=await download(pg,go),t=w.buf.toString();ok(/^無線電報告_2個_.*\.zip$/.test(w.name)&&/乙水安檢所_[\d-]+_會勘報告\.docx/.test(t)&&/丙角安檢所_[\d-]+_會勘報告\.docx/.test(t),'每一處一個檔案：ZIP 裡兩份')}
    await ask({w:'pb',f:'docx'});ok(!(await pg.isVisible('[data-oo="one"]')),'問題彙整本來就是一份，不用選幾個檔案');{const w=await download(pg,go);ok(/\.docx$/.test(w.name)&&/勾選的 2/.test(w.buf.toString()),'只彙整勾選的地點：'+w.name)}
    /* 其中一處做不出來：其他的照樣給，並講是哪一處 */
    await pg.evaluate(()=>{const B=window.Blob;let n=0;window.Blob=function(p,o){if(o&&/wordprocessing/.test(o.type)&&++n===2)throw new Error('做不出來');return new B(p,o)};window.Blob.prototype=B.prototype;window.__B=B});await pick('f3');await ask({w:'sv',f:'docx',one:'0',ph:'0'});{const w=await download(pg,go);await pg.waitForFunction(()=>/沒有做出來的/.test(document.querySelector('#toast').textContent));ok(/_2個_/.test(w.name)&&/已匯出 2 個檔案。最大的 0\.\d MB。沒有做出來的：丙角安檢所，請再試一次/.test(await toast(pg)),'有一處失敗：'+await toast(pg))}await pg.evaluate(()=>{window.Blob=window.__B});
    /* 做到一半按取消 */
    await pg.evaluate(()=>{const g=IDBObjectStore.prototype.get,S=Object.getOwnPropertyDescriptor(IDBRequest.prototype,'onsuccess').set;IDBObjectStore.prototype.get=function(k){const r=g.call(this,k);if(String(k).startsWith('photo:'))Object.defineProperty(r,'onsuccess',{set(f){S.call(r,e=>setTimeout(()=>f.call(r,e),700))}});return r};window.__g=g});
    let dl=0;pg.on('download',()=>dl++);await ask({w:'sv',f:'docx',one:'0',ph:'1'});await go();await pg.waitForSelector('#busyX:visible');await pg.click('#busyX');await pg.waitForFunction(()=>/已取消/.test(document.querySelector('#toast').textContent));ok(/已取消，沒有匯出任何檔案/.test(await toast(pg))&&!dl&&!(await pg.$('#busy.on'))&&(await on())==='f1,f2,f3','按取消：停下來，不會跳出下載，勾選還在');await pg.evaluate(()=>{IDBObjectStore.prototype.get=window.__g});
    await ctx.close();
    /* iPhone：做好以後打開分享視窗，一次帶好幾個檔案，只帶檔案 */
    const c2=await newCtx(browser);await fakeShare(c2);pg=await open(c2,URLR);pg.setDefaultTimeout(8000);await demoIn(pg,{f1:['p1']});await pg.click('[data-act="outGo"]');await pg.selectOption('[data-ls="kind"]','');await pg.click('[data-act="outAll"]');await pg.click('[data-act="outRep"]');await sleep(480);await pg.selectOption('[data-oo="one"]','0');await pg.click('.sheet [data-r="1"]');
    await pg.waitForSelector('.sheet:has-text("10 個檔案做好了")');ok(/第 1～10 個，共 12 個/.test(await pg.innerText('.sheet')),'12 個檔案分兩批，先說這是第幾個');await pg.evaluate(()=>{window.__sh='abort'});await sleep(480);await pg.click('.sheet [data-r="1"]');await sleep(700);ok(await pg.isVisible('.sheet:has-text("10 個檔案做好了")')&&!(await pg.evaluate(()=>window.__sent.length)),'把分享視窗關掉：檔案還在，可以再按一次');
    await pg.evaluate(()=>{window.__sh='ok'});await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.sheet:has-text("2 個檔案做好了")');await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>/已匯出 12 個檔案/.test(document.querySelector('#toast').textContent));{const S=await pg.evaluate(()=>window.__sent),N=S.flatMap(s=>s.names);ok(S.length===2&&S[0].names.length===10&&S[1].names.length===2&&S.every(s=>s.keys==='files')&&new Set(N).size===12&&N.filter(n=>/戊灣/.test(n)).length===2,'兩批都送出，12 個檔名都不一樣')}
    await c2.close()}

  // ===== 22. 勾選備份：只備份幾臺、全選＝完整備份、匯入到另一支手機 =====
  if(want(22)){const ctx=await newCtx(browser);const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);await demoIn(pg,{f1:['p1','p2'],f2:['p3'],c1:['p4']},{'pe:p2':{v:1,src:'data:image/png;base64,'+PNG.toString('base64'),W:8,H:8,m:[]},settings:{tilt:true,sort:{fixed:'name'}}});
    await pg.click('[data-act="settings"]');await pg.click('[data-act="outGo"]');await pg.click('[data-act="outNone"]');await pg.selectOption('[data-ls="kind"]','');for(const id of ['f1','c1'])await pg.click(`.our[data-id="${id}"]`);
    const one=await download(pg,()=>pg.click('[data-act="outBak"]')),O=JSON.parse(one.buf.toString());ok(/^無線電大師_2處_備份_[\d-]+\.json$/.test(one.name)&&O.radio.stations.map(x=>x.id).sort().join()==='c1,f1'&&Object.keys(O.photos).sort().join()==='p1,p2,p4'&&O.projects.length===2&&O.settings===undefined&&JSON.stringify(O.radio.cfg.units).includes('乙水')&&!/丙角|戊灣|勤務中心/.test(one.buf.toString()),'只備份兩處：別的地點、設定都不在裡面：'+one.name);
    ok(!/全部備份/.test(one.name)&&!(await kv(pg,'settings')).settings.lastBackup,'只備份幾處不算完整備份，還是會提醒');
    await pg.click('[data-act="outAll"]');const all=await download(pg,()=>pg.click('[data-act="outBak"]')),A=JSON.parse(all.buf.toString());await sleep(500);ok(/^無線電大師_全部備份_/.test(all.name)&&A.radio.stations.length===12&&Object.keys(A.photos).length===4&&A.settings&&A.settings.sort.fixed==='name'&&A.settings.tilt===undefined&&!!(await kv(pg,'settings')).settings.lastBackup,'全選：就是完整備份，設定也在');
    /* 匯入到另一支手機：那支手機自己的設備、排序都不動 */
    const c2=await newCtx(browser),g=await open(c2,URLR);g.setDefaultTimeout(8000);const mine=RQ.blank('z1','2026-12-10T00:00:00.000Z','fixed');mine.code='T-900';mine.unit={br:'甲山分署',grp:'第十一隊',post:'己港安檢所'};await put(g,{'radio:st:z1':mine,settings:{sort:{fixed:'own'},ord:{fixed:['z1']}}});await reopen(g);
    const imp=async b=>{/* 上一次的訊息還在，會以為這次已經匯入完 */await g.$eval('#toast',e=>e.textContent='');await g.click('[data-act="settings"]');await g.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:b});await g.waitForFunction(()=>/新增/.test(document.querySelector('#toast').textContent));const t=await toast(g);await sleep(500);if(await g.$('[data-act="home"]'))await home(g);return t};
    let t=await imp(one.buf),K=await kv(g);const S=()=>Object.keys(K).filter(k=>k.startsWith('radio:st:')).sort().join();ok(/新增 2/.test(t)&&S()==='radio:st:c1,radio:st:f1,radio:st:z1'&&['p1','p2','p4'].every(id=>K['photo:'+id])&&JSON.stringify(K['radio:st:z1'])===JSON.stringify(mine)&&K.settings.sort.fixed==='own','匯入兩處：多兩臺，原本那臺一個字都沒變：'+t);
    t=await imp(all.buf);K=await kv(g);ok(/新增 10/.test(t)&&S().split(',').length===13&&K.settings.sort.fixed==='own'&&K.settings.ord.fixed.join()==='z1'&&await g.$eval('.card',e=>e.dataset.id)==='z1','再匯入完整備份：補上其他 10 臺，自己排的順序還在：'+t);await c2.close();await ctx.close()}

  // ===== 23. 連續拍照：按一次快門存一張，按「完成」才離開 =====
  if(want(23))await Promise.all([
    async()=>{/* 一般的手機：正式照片不管歪幾度都轉正；拍壞了用畫面；手機橫著拿；相機被停掉會自己打開 */
      const {ctx,pg,ready,shot,opt,end,sv,hold,last}=await phone(browser,URLR);await sv();await setField(pg,'[data-rs="sv.date"]','2026-12-20').catch(()=>{});await pg.tap('.svq [data-cam="*"]');await ready();ok(await pg.isVisible('.cam')&&await pg.$eval('#app',e=>e.inert),'按「連續拍照」：相機打開，後面的畫面點不到');
      let L=[];for(const rot of [0,90,180,270]){await pg.evaluate(r=>{window.__cam.rot=r},rot);await shot();L.push((await last()).t)}ok(L.join()===Array(4).fill('紅白黑 1536x2048').join()&&await pg.isVisible('.cam'),'連拍 4 張都沒有跳出去；手機給的照片歪哪個方向都轉正：'+L);
      await pg.evaluate(()=>{Object.assign(window.__cam,{rot:0,black:true})});await shot();ok((await last()).t==='紅白黑 1440x1920','正式照片是全黑的：改用按快門那一刻的畫面');await pg.evaluate(()=>{window.__cam.black=false});
      await hold(-1);ok(/自動轉正/.test(await opt()),'手機橫著拿：說會自動轉正');await shot();const a=(await last()).t;await hold(1);await shot();const b=(await last()).t;await hold(0);await shot();const c=(await last()).t;ok(a==='白灰紅 2048x1536'&&b==='黑紅灰 2048x1536'&&c==='紅白黑 1536x2048','頭朝左、朝右、直拿，照片都轉到正的：'+[a,b,c]);
      {const n=await pg.evaluate(()=>{window.__cam.bad=true;return window.__cam.shots});for(let i=0;i<4;i++)await shot();const l=await last();ok(l.p.photos.length===12&&l.t==='紅白黑 1440x1920'&&await pg.evaluate(()=>window.__cam.shots)===n+2,'手機拍不出正式照片：照樣每張都存，試兩次就不再試，不會每張都要等')}
      {const op=()=>pg.evaluate(()=>window.__cam.open),vis=()=>pg.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))),n=await op();await vis();await sleep(1500);ok(await op()===n,'切出去再回來、畫面還在動：不重開');await pg.evaluate(()=>{window.__cam.t.dispatchEvent(new Event('ended'));const t=window.__cam.t;MediaStreamTrack.prototype.stop.call(t)});await pg.waitForFunction(n=>window.__cam.open===n+1,n);await ready();await shot();ok((await last()).p.photos.length===13,'相機被別的 App 停掉：自己打開，可以繼續拍')}
      await end();const l=await last();ok(/^整理照片/.test(await pg.innerText('.title'))&&(await pg.$$eval('.tick .ph',e=>e.length))===13&&Object.keys(l.D).filter(k=>k.startsWith('photo:')).length===13&&await pg.evaluate(()=>window.__cam.open===window.__cam.stop)&&!(await pg.$eval('#app',e=>e.inert)),'按完成：直接去分類，13 張都在，相機有關掉');await ctx.close()},
    async()=>{/* 從某一項開：直接放那一項；拍到一半換項目；剛按就按完成；拍壞的刪掉 */
      const {ctx,pg,ready,shot,opt,end,sv,last}=await phone(browser,URLR,{wait:700});await sv();await pg.tap('.svr-cam[data-cam="ant"]');await ready();ok(await pg.$eval('[data-cm="k"]',e=>e.value)==='ant','從天線那一列按：放在天線');await shot();await pg.tap('[data-cm="go"][data-v="1"]');const k2=await pg.$eval('[data-cm="k"]',e=>e.value);await pg.tap('[data-cm="shot"]');await pg.tap('[data-cm="end"]');await pg.waitForSelector('.cam',{state:'detached'});await sleep(450);
      let l=await last();ok(k2!=='ant'&&k2&&l.p.photos.map(id=>l.p.pt[id]).join()===['ant',k2].join()&&l.t==='紅白黑 1536x2048'&&/已加入/.test(await toast(pg))&&await pg.isVisible('#svrows'),'換到下一項再拍、快門按完馬上按完成：最後一張也有存，留在清單');
      await pg.evaluate(()=>{window.__cam.wait=30});await pg.tap('.svq [data-cam="*"]');await ready();for(let i=0;i<3;i++)await shot();await pg.tap('[data-cm="look"]');await pg.waitForSelector('[data-cm="del"]');ok(/3\/3/.test(await opt())&&/繼續拍/.test(await pg.innerText('.cam-ok')),'點左下角看剛拍的');await pg.tap('[data-cm="see"][data-v="-1"]');await pg.waitForFunction(()=>/2\/3/.test(document.querySelector('.cam-opt').textContent));await pg.tap('[data-cm="del"]');await kill2(pg);await pg.waitForFunction(()=>/\/2/.test(document.querySelector('.cam-opt').textContent));
      await pg.tap('[data-cm="end"]');ok(await pg.isVisible('.cam')&&!(await pg.$('.cam.see')),'看完回到相機，可以繼續拍');await shot();await end();l=await last();ok(l.p.photos.length===5&&Object.keys(l.D).filter(k=>k.startsWith('photo:')).length===5,'刪掉一張再補拍一張：剩 5 張，沒有多出來的檔案');
      /* 手機空間滿了：講清楚，也不留半套 */
      await pg.tap('.back').catch(()=>{});await pg.waitForSelector('.barcam');await pg.tap('.barcam');await ready();await jam(pg,true);await pg.tap('[data-cm="shot"]');await pg.waitForFunction(()=>/沒有存進去/.test(document.querySelector('#toast').textContent));const t=await toast(pg);await jam(pg,false);await shot();await end();l=await last();ok(/手機空間不足/.test(t)&&l.p.photos.length===6&&Object.keys(l.D).filter(k=>k.startsWith('photo:')).length===6,'空間滿了：說這張沒存進去；清出空間後繼續拍，沒有壞掉的照片：'+t);await ctx.close()},
    async()=>{/* 不給用相機：說怎麼開、可以再試、也可以從相簿選 */
      const {ctx,pg,ready,sv,last}=await phone(browser,URLR,{err:'NotAllowedError'});await sv();await pg.tap('.svq [data-cam="*"]');await pg.waitForSelector('.cam-msg b');const t=await pg.innerText('.cam-msg');ok(/沒有允許使用相機/.test(t)&&/再試一次/.test(t)&&/設定 → App → Safari → 相機/.test(t)&&/內建的相機/.test(t)&&await pg.isDisabled('.cam-go'),'不給用相機：說到哪裡打開，還可以用內建的相機');await pg.evaluate(()=>{window.__cam.err=''});await pg.tap('[data-cm="again"]');await ready();ok(!(await pg.innerText('.cam-msg')),'再試一次就可以拍');
      await pg.setInputFiles('.cam-top input',[libF(await jpgOf(pg,900,600,1),1),libF(await jpgOf(pg,600,900,2),2)]);await pg.waitForSelector('.cam',{state:'detached'});await pg.waitForFunction(()=>document.querySelectorAll('.tick .ph').length===2);await sleep(450);ok((await last()).p.photos.length===2&&await pg.evaluate(()=>window.__cam.open===window.__cam.stop),'在相機裡改從相簿選：一次加兩張，相機關掉');await ctx.close()},
    async()=>{/* 丈量大師的案場也一樣 */
      const {ctx,pg,ready,shot,end,last}=await phone(browser,URL0);await pg.tap('[data-act="newProject"]');await pg.tap('main [data-cam]');await ready();ok(!(await pg.$('.cam [data-cm="k"]')),'門窗案場沒有分類的選單');for(let i=0;i<3;i++)await shot();await end();ok((await last()).p.photos.length===3&&/已加入 3 張/.test(await toast(pg))&&await pg.$$eval('.photos .ph',e=>e.length)===3,'丈量大師：連拍 3 張，都在案場裡');await ctx.close()},
    async()=>{/* iPhone：第一次先說明，先問動作再問相機；以後不再說明 */
      const {ctx,pg,ready,shot,opt,end,sv,hold,last}=await phone(browser,URLR,{},'granted');await sv();await pg.tap('.svq [data-cam="*"]');await pg.waitForSelector('.sheet');ok(/動作與方向/.test(await pg.innerText('.sheet'))&&!(await pg.evaluate(()=>window.__ask.length)),'iPhone 第一次：先說等一下會問什麼');await sleep(480);await pg.tap('.sheet [data-r="1"]');await ready();ok(await pg.evaluate(()=>window.__ask.join())==='動作,相機','兩個詢問一個一個來');
      await hold(-1);await shot();ok((await last()).t==='白灰紅 2048x1536','iPhone 橫著拿也會轉正（重力的正負號和別的手機相反）');await end();await reopen(pg);await pg.tap('.card');await pg.tap('.barcam');await ready();ok((await kv(pg,'settings')).settings.tilt===true&&!(await pg.$('.sheet')),'第二次直接開相機，不再說明');await end();await ctx.close()},
    async()=>{/* iPhone 不給動作感測：照樣能拍，用按鈕說手機怎麼拿 */
      const {ctx,pg,ready,shot,opt,end,sv,hold,last}=await phone(browser,URLR,{},'denied');await sv();await pg.tap('.svq [data-cam="*"]');await pg.waitForSelector('.sheet');await sleep(480);await pg.tap('.sheet [data-r="1"]');await ready();ok(/直拿/.test(await opt())&&/自動轉正/.test(await opt()),'不給動作感測：有「直拿」按鈕，也可以再打開自動轉正');await pg.tap('[data-cm="hand"]');await shot();ok(/橫拿（頭朝左）/.test(await opt())&&(await last()).t==='白灰紅 2048x1536','按成橫拿：照片轉正');
      await pg.tap('[data-cm="tilt"]');await pg.waitForFunction(()=>/關掉重開/.test(document.querySelector('#toast').textContent));await pg.evaluate(()=>{window.__mo='granted'});await pg.tap('[data-cm="tilt"]');await sleep(200);await hold(0);ok(!(await opt()).trim(),'後來允許：自動判斷，按鈕收起來');await end();await ctx.close()},
    async()=>{/* 沒有相機的電腦：照舊選檔案 */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);await pg.click('[data-act="newStation"]');await stTab(pg,'sv');ok(!(await pg.$('[data-cam]:not(label)'))&&!!(await pg.$('.svq input[data-stph="*"]')),'電腦上：沒有相機按鈕，一樣可以選照片');await ctx.close()}
  ].map(f=>f()));

  // ===== 24. 照片轉正：整理照片勾好幾張、編輯器裡一張（標註跟著轉） =====
  if(want(24)){const ctx=await newCtx(browser);const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);await pg.click('[data-act="newStation"]');await stTab(pg,'sv');
    /* 左上紅、右上白、左下黑的橫圖 */
    const F=await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=1600;c.height=1200;const x=c.getContext('2d');x.fillStyle='#9ab';x.fillRect(0,0,1600,1200);x.fillStyle='#d22';x.fillRect(0,0,500,400);x.fillStyle='#fff';x.fillRect(1100,0,500,400);x.fillStyle='#113';x.fillRect(0,900,500,300);return c.toDataURL('image/png').split(',')[1]});
    await pg.setInputFiles('[data-stph="*"]',[1,2,3].map(i=>({name:`p${i}.png`,mimeType:'image/png',buffer:Buffer.from(F,'base64')})));await pg.waitForFunction(()=>document.querySelectorAll('.tick .ph').length===3);await sleep(450);
    const st=async()=>{const D=await kv(pg),p=D.projects[0];return {D,ids:p.photos,t:await Promise.all(p.photos.map(id=>facing(pg,D['photo:'+id])))}};let s=await st();ok(s.t.join()===Array(3).fill('紅白黑 1600x1200').join(),'一開始都是正的');
    ok(!(await pg.$('[data-act="soRot"]')),'還沒勾：沒有轉正的按鈕');await pg.click('.tick .ph >> nth=0');await pg.click('.tick .ph >> nth=1');await pg.click('[data-act="soRot"]');await pg.waitForSelector('#busy:not(.on)',{state:'attached'});await sleep(450);s=await st();ok(s.t.join()==='黑紅灰 1200x1600,黑紅灰 1200x1600,紅白黑 1600x1200'&&await pg.$$eval('.tick .ph.sel',e=>e.length)===2,'勾兩張按轉正：往右轉 90 度，沒勾的不動，勾選還在：'+s.t);
    ok(await pg.$$eval('.tick .ph img',e=>e.slice(0,2).every(i=>i.naturalHeight>i.naturalWidth)),'縮圖也跟著換');
    /* 編輯器：剛畫、還沒存的箭頭也一起轉；轉四次回到原來的位置 */
    await pg.click('.back');await pg.click('[data-act="stPhoto"] >> nth=2');await peReady(pg);await pg.click('.pe-tools [data-v="arrow"]');{const q=await peRect(pg);await pg.mouse.move(q[0]+q[2]*.2,q[1]+q[3]*.5);await pg.mouse.down();await pg.mouse.move(q[0]+q[2]*.6,q[1]+q[3]*.5,{steps:4});await pg.mouse.up()}
    const leave=async()=>{if(await pg.$('.pe [data-e="desel"]'))await pg.click('.pe [data-e="desel"]');if(await pg.$('.pe-tools [data-v="arrow"].on'))await pg.click('.pe-tools [data-v="arrow"]')};await leave();const pe=async()=>{const x=await st(),id=x.ids[2],r=x.D['pe:'+id];return {t:x.t[2],W:r&&r.W,H:r&&r.H,p:r&&r.m[0].p.flat().map(Math.round),src:r&&await facing(pg,r.src)}},rot=async()=>{const a=(await pe()).t;await pg.click('.pe [data-e="rot"]');for(let i=0;i<40&&(await pe()).t===a;i++)await sleep(100);await peReady(pg)};
    await rot();const e1=await pe();ok(e1.t.startsWith('黑紅灰 1200x1600')&&e1.src.startsWith('黑紅灰 1200x1600')&&e1.W===1200&&e1.H===1600&&e1.p[0]===e1.p[2]&&e1.p[3]-e1.p[1]>550,'編輯器轉正：照片、原圖、箭頭一起轉，左右的箭頭變成上下：'+JSON.stringify(e1));
    for(let i=0;i<3;i++)await rot();const e4=await pe();ok(e4.t.startsWith('紅白黑 1600x1200')&&e4.W===1600&&e4.p[1]===e4.p[3]&&Math.abs(e4.p[0]-320)<12&&Math.abs(e4.p[2]-960)<12,'轉四次：回到原來的樣子，箭頭也在原來的位置：'+JSON.stringify(e4));
    await ctx.close()}

  // ===== 25. 選照片：iPhone 按了打勾要等幾秒才交照片，這段時間不會通知網頁。等的時候要看得到；先去做別的，照片也不可以不見；一次好幾張一定到「整理照片」 =====
  if(want(25)){const im=await(async()=>{const p=await browser.newPage(),a=[];for(let i=1;i<5;i++)a.push(libF(await jpgOf(p,900,600,i),i));await p.close();return a})(),
      /* 點下去、相簿打開，照片還沒選：之後再 f.setFiles 才是照片到了 */pick=async(pg,sel)=>(await Promise.all([pg.waitForEvent('filechooser'),pg.click(sel)]))[0],gone=f=>f.element().evaluate(e=>e.dispatchEvent(new Event('cancel'))),
      /* 看得到「等照片傳過來」，而且後面的「返回」「完成」按不到 */shut=pg=>pg.evaluate(()=>{const b=document.querySelector('#busy'),r=[...document.querySelectorAll('.back,.cam-ok')].pop().getBoundingClientRect();return /等照片傳過來/.test(b.innerText)&&!!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).closest('#busy.on')}),
      close=async pg=>{if(await pg.isVisible('#busyX'))await pg.click('#busyX')},idle=pg=>pg.waitForSelector('#busy:not(.on)',{state:'attached'}),said=(pg,re)=>pg.waitForFunction(re=>new RegExp(re).test(document.querySelector('#toast.on')?.textContent),re).then(()=>true,()=>false),
      sorted=(pg,n)=>pg.waitForFunction(n=>document.querySelector('.soh')&&!document.querySelector('.cam')&&document.querySelectorAll('.tick .ph').length===n&&!document.querySelector('#busy.on'),n).then(()=>true,()=>false),title=pg=>pg.innerText('.title'),post=async(pg,v)=>{if(!(await pg.$('[data-rs="unit.post"]')))await pg.selectOption('[data-su]','own');await setField(pg,'[data-rs="unit.post"]',v)},
      db=async pg=>{await sleep(450);const D=await kv(pg),S=Object.keys(D).filter(k=>k.startsWith('radio:st:')).map(k=>D[k]);return {D,all:Object.keys(D).filter(k=>k.startsWith('photo:')).length,at:u=>((D.projects||[]).find(p=>p.radio===(S.find(x=>x.unit.post===u)||{}).id)||{photos:[]}).photos.length}};
    await Promise.all([
    async()=>{/* 沒有相機的瀏覽器：每一種選照片的地方 */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(5000);await pg.click('[data-act="newStation"]');await post(pg,'乙水安檢所');await stTab(pg,'sv');
      let f=await pick(pg,'.svq label.b');ok(await shut(pg),'一點「從相簿選」就看得到「等照片傳過來」，後面的按鈕按不到');await close(pg);ok(await said(pg,'還是會自動加進來')&&!(await pg.isVisible('#busy')),'等的時候可以按「關閉」先做別的');
      await pg.click('.back');await pg.click('[data-act="newStation"]');await post(pg,'丙角安檢所');await f.setFiles(im.slice(0,3));ok(await said(pg,'已加入 3 張照片到「乙水安檢所」')&&await title(pg)==='丙角安檢所','照片到的時候已經在看另一臺：照樣存進原本那一臺，說放到哪裡，不把畫面換走');{const d=await db(pg);ok(d.at('乙水安檢所')===3&&d.at('丙角安檢所')===0,'沒有放錯臺')}
      /* 前一批還在傳就又點了別的地方（iPhone 會忽略後面這一下）：前一批到了就一起收掉，不會一直等下去 */
      await stTab(pg,'sv');const f0=await pick(pg,'.svq label.b');await close(pg);await pick(pg,'.photos label.addph');await f0.setFiles(im[3]);ok(await sorted(pg,1)&&!(await pg.evaluate(()=>localStorage.getItem('mw-radio-pick'))),'等的時候又點了別的加照片：第一批到了就收掉，不會卡住');await pg.click('.back');
      f=await pick(pg,'.photos label.addph');ok(!(await pg.$('#toast.on')),'上一則訊息不會蓋在「等照片」上面');await close(pg);await stTab(pg,'info');await f.setFiles(im.slice(0,2));ok(await sorted(pg,3)&&/已加入 2 張/.test(await toast(pg)),'等的時候換了分頁：照片到了還是打開「整理照片」');await pg.click('.back');ok(await pg.isVisible('#svrows'),'返回到會勘清單，不是設備資料');
      await pg.$eval('[data-svr="gnd"]',e=>e.scrollIntoView({block:'center'}));const y0=await pg.evaluate(()=>scrollY);f=await pick(pg,'[data-svr="gnd"] .svr-cam');await f.setFiles(im);ok(await sorted(pg,4)&&await pg.$eval('[data-so="f"]',e=>e.value)==='gnd'&&/放錯的打勾/.test(await pg.innerText('.dock')),'接地那一列選 4 張：到「整理照片」，先看這 4 張');await pg.click('.back');
      {const y=await pg.evaluate(()=>scrollY);ok(y0>200&&Math.abs(y-y0)<2&&await pg.$$eval('[data-svr="gnd"] .ph',e=>e.length)===4,`返回：停在原本那一列，不用重新捲（${y0} → ${y}）`)}
      f=await pick(pg,'[data-svr="host"] .svr-cam');await f.setFiles(im[0]);await pg.waitForSelector('[data-svr="host"] .ph');await idle(pg);ok(await title(pg)==='丙角安檢所','一列只加一張：留在清單，照片就在那一列');
      await pg.click('[data-act="sort"]');f=await pick(pg,'.tick label.addph');await f.setFiles(im.slice(2));ok(await sorted(pg,5),'在「整理照片」裡再加：留在原地，看得到新的');
      /* 按了「關閉」去匯出東西：等那件事做完才收，兩邊的進度不會打架 */
      f=await pick(pg,'.tick label.addph');await close(pg);await pg.$eval('#busy',e=>e.classList.add('on'));await f.setFiles(im[1]);await sleep(500);const n0=(await db(pg)).all;await pg.$eval('#busy',e=>e.classList.remove('on'));ok(await sorted(pg,6)&&(await db(pg)).all===n0+1,'別的工作還在跑：等它做完再存');await ctx.close()},
    async()=>{/* 取消、重選、App 被關掉重開、等的時候把那一臺刪掉 */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(5000);await pg.click('[data-act="newStation"]');await post(pg,'乙水安檢所');await stTab(pg,'sv');const B='.svq label.b',quiet=()=>pg.evaluate(()=>!document.querySelector('#busy.on')&&!document.querySelector('#toast.on'));
      let f=await pick(pg,B);await gone(f);ok(await quiet(),'取消選取：自己收掉，不多說');f=await pick(pg,B);await pg.evaluate(()=>{window.__b=[];new MutationObserver(()=>{if(document.querySelector('#busy.on')&&/正在處理/.test(document.querySelector('#busyText').textContent))window.__b.push(document.querySelector('#busyX').hidden)}).observe(document.querySelector('#busy'),{subtree:true,childList:true,attributes:true,characterData:true})});
      await f.setFiles(im.slice(0,2));ok(await sorted(pg,2)&&(await db(pg)).all===2,'取消之後再選一次：正常存，不會存兩次');{const L=await pg.evaluate(()=>window.__b);ok(L.length>1&&L.every(Boolean),'照片在處理的時候，不會留一顆沒有用的按鈕：'+L)}
      await reopen(pg);ok(await quiet(),'收完了才關掉 App：重開不會亂說');await pg.click('.card');await stTab(pg,'sv');
      f=await pick(pg,B);await pg.evaluate(()=>{const n=Date.now;Date.now=()=>n()+6e3});await gone(f);ok(await said(pg,'沒有收到照片.*再選一次'),'選了一陣子卻沒有照片（iPhone 交不出來）：說要再選一次');
      f=await pick(pg,B);await close(pg);await pick(pg,'.photos label.addph');await gone(f);ok(!(await pg.$('#busy.on')),'等的時候又點了別的，結果前一批沒有照片：一樣收掉，不會一直等');
      f=await pick(pg,B);await pg.reload();await pg.waitForSelector('main');ok(await said(pg,'App 被關掉了.*再選一次')&&await title(pg)==='乙水安檢所'&&await pg.isVisible('#svrows'),'選照片時 App 被關掉：重開回到原本那一臺的會勘頁，講清楚照片沒收到');await reopen(pg);ok(await quiet(),'只說一次');
      await pg.click('.card');await stTab(pg,'sv');f=await pick(pg,B);await close(pg);await stTab(pg,'info');await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(500);await f.setFiles(im.slice(0,2));ok(await said(pg,'已經刪掉')&&(await db(pg)).all===0,'等的時候把那一臺刪掉：說清楚，不留下孤兒照片');await ctx.close()},
    async()=>{/* App 裡的相機 → 相簿 */
      const {ctx,pg,ready,shot,sv}=await phone(browser,URLR);pg.setDefaultTimeout(5000);await sv();const A='.cam-top .cam-b',end=()=>pg.tap('[data-cm="end"]');
      await pg.tap('.barcam');await ready();let f=await pick(pg,A);ok(await shut(pg),'相機畫面按「相簿」：一樣看得到「等照片傳過來」');await close(pg);await end();await pg.waitForSelector('.cam',{state:'detached'});await f.setFiles(im.slice(0,3));ok(await sorted(pg,3)&&(await db(pg)).all===3,'等的時候按「完成」把相機關掉：照片到了照樣存，打開「整理照片」');await pg.tap('.back');
      await pg.tap('.svr-cam[data-cam="ant"]');await ready();await shot();await shot();f=await pick(pg,A);await f.setFiles(im.slice(0,2));ok(await sorted(pg,4)&&await pg.$eval('[data-so="f"]',e=>e.value)==='ant','拍 2 張再從相簿選 2 張：4 張一起看');await pg.tap('.back');
      await pg.tap('.svr-cam[data-cam="host"]');await ready();await pg.selectOption('[data-cm="k"]','');await shot();await shot();await end();ok(await sorted(pg,5),'從主機那一列開相機，改成「先不分」：拍完去「整理照片」');await pg.tap('.back');
      await pg.evaluate(()=>{window.__cam.err='NotAllowedError'});await pg.tap('.barcam');f=await pick(pg,'.cam-msg label');await pg.setViewportSize({width:844,height:390});await sleep(150);await f.setFiles(im[3]);ok(await sorted(pg,6)&&(await db(pg)).all===10,'不能用 App 裡的相機、改用內建相機，拍的時候手機轉了方向：照片還在');await ctx.close()},
    async()=>{/* 丈量大師：案場照片、效果圖 */
      const ctx=await newCtx(browser),pg=await open(ctx,URL0);pg.setDefaultTimeout(5000);await pg.click('[data-act="newProject"]');let f=await pick(pg,'.photos label.addph');ok(await shut(pg),'丈量大師：一樣看得到「等照片傳過來」');await close(pg);await pg.click('.back');await f.setFiles(im.slice(0,3));ok(await said(pg,'已加入 3 張照片到「未命名案場」')&&(await db(pg)).D.projects[0].photos.length===3,'丈量大師：先返回，照片照樣存進那個案場');await ctx.close()},
    async()=>{/* 問題彙整的一個問題 */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(5000);await demoIn(pg);await pg.click('[data-act="openStation"][data-id="f4"]');await stTab(pg,'sv');await pg.click('#pbsv .pbr');await pg.waitForSelector('.pbq');const f=await pick(pg,'.photos label.addph');await close(pg);await pg.click('.back');await f.setFiles(im.slice(0,2));await idle(pg);await pg.waitForFunction(()=>document.querySelectorAll('[data-svr="pwr"] .ph').length===2).catch(()=>{});
      const d=(await db(pg)).D,q=Object.keys(d).filter(k=>k.startsWith('radio:is:f4:')).map(k=>d[k]);ok(q.length===1&&q[0].ph.length===2&&d.projects.find(p=>p.radio==='f4').photos.join()===q[0].ph.join(),'問題彙整：先返回，照片照樣放進那個問題');await ctx.close()}
    ].map(f=>f()))}

  // ===== 26. 匯入掃描檔：選完就看得到牆、窗、家具；沒讀到的時候講清楚，不可以拿空白的預設房間給人看 =====
  if(want(26)){const F=(name,b)=>({name,mimeType:'application/octet-stream',buffer:Buffer.isBuffer(b)?b:Buffer.from(typeof b==='string'?b:JSON.stringify(b))}),plan=Object.values(SC.PLANS)[0](),said=(pg,re)=>pg.waitForFunction(re=>new RegExp(re).test(document.querySelector('#toast.on')?.textContent),re).then(()=>true,()=>false),
      idle=pg=>pg.waitForSelector('#busy:not(.on)',{state:'attached'}),fl=async(pg,code)=>{await sleep(450);const D=await kv(pg),x=Object.values(D).find(x=>x&&x.code===code),p=(D.projects||[]).find(p=>x?p.radio===x.id:!p.radio);return ((p&&p.items.find(i=>i.type==='floor'))||{}).p},
      add=async(pg,code)=>{if(await pg.$('.fp-steps'))await pg.click('.back');if(!await pg.$('[data-act="newStation"]'))await home(pg);await pg.click('[data-act="newStation"]');await setField(pg,'[data-rs="code"]',code);await stTab(pg,'plan')},n=p=>p?[p.walls.length,p.openings.length,p.objs.length].join():'沒有',J=p=>JSON.stringify(p,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:1)):v),txt=pg=>pg.$$eval('#fcan svg text',e=>e.map(x=>x.textContent)),
      pick=async(pg,sel)=>(await Promise.all([pg.waitForEvent('filechooser'),pg.click(sel)]))[0],fake=pg=>pg.evaluate(()=>!!document.querySelector('.fp-steps,#fcan svg')||/110?0 cm|820 cm/.test(document.querySelector('main').innerText));
    await Promise.all([
    async()=>{/* 讀得懂的：選完直接看到圖 */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(6000);
      for(const [i,[w,f,note]] of [['整包 ZIP（清單、每一格排在前面）',F('dataset.zip',SC.zip([...SC.JUNK,['data/room.json',SC.room()]],{stream:1}))],['ZIP64，同時有場景檔和原始掃描',F('full.zip',SC.zip([...SC.JUNK,['edited-floor-0-scene.json',SC.scene()],['raw/captured-room.json',SC.room()]],{z64:1}))],['場景檔 JSON',F('scene.json',SC.scene()),/9 件設備沒有名稱/],['只有平面編輯檔的 ZIP',F('package.zip',SC.zip([...SC.JUNK,['plan.json',plan]])),/單位是用牆高推算/],['檔名會誤導的 ZIP',F('q.zip',SC.zip([['captured-room-structure.json',{about:'x'.repeat(60)}],['a/b7.json',SC.room()]]))],['ZIP 裡還有一層 ZIP',F('p.zip',SC.zip([['readme.txt','x'],['inner.zip',SC.zip([['room.json',SC.room()]])]]))],['DXF',F('cad.dxf',SC.dxf())]].entries()){const code='T-0'+i;
        await add(pg,code);await pg.setInputFiles('#stScanIn',f);await pg.waitForSelector('#fcan svg').catch(()=>{});const p=await fl(pg,code),t=await txt(pg),box=await pg.innerText('.dx-ok').catch(()=>'');
        ok(n(p)==='5,3,9'&&p.FW!==11000&&/內牆 5・門 0・窗 3・設備 9 件/.test(box)&&(!note||note.test(box))&&await pg.evaluate(()=>scrollY<5),`${w}：選完就看到圖，寫出讀到幾道牆、幾個窗、幾件設備（${n(p)} ${box.slice(0,80)}）`);
        if(i!==2)ok(['桌子','冰箱','櫃子'].every(q=>t.some(x=>x.replace(/\s/g,'')===q)),`${w}：圖上看得到家具名稱（${t.join('、').slice(0,80)}）`)}
      await pg.setViewportSize({width:320,height:640});ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'320 px 寬不會左右捲');await pg.setViewportSize({width:390,height:844});
      await pg.click('[data-act="dxfHide"]');ok(!(await pg.$('.dx-ok'))&&await pg.isVisible('#fcan svg'),'說明可以收起來');await pg.click('.back');ok(await pg.isVisible('.stplan svg'),'返回：平面圖分頁有縮圖');await ctx.close()},
    async()=>{/* 讀不懂的：說這是什麼檔、要改匯出哪一種，不可以出現空白的預設房間 */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(6000);await add(pg,'T-1');let first=true;
      for(const [w,f,re] of [['PDF',F('plan.pdf','%PDF-1.4\n1 0 obj'),/這是 PDF，裡面沒有牆的資料[\s\S]*Export Full Dataset/],['圖片',F('plan.png',photoPNG(8,8)),/這是圖片，/],['SVG',F('plan.svg','<svg xmlns="http://www.w3.org/2000/svg"></svg>'),/這是 SVG 向量圖/],['表格',F('rooms.csv','Floor,Room,Area\n1,a,3'),/這是表格/],['沒有掃描資料的 ZIP',F('odd.zip',SC.zip([...SC.JUNK,['notes/甲山.txt','x']])),/這個 ZIP 裡找不到牆的資料[\s\S]*改匯出 DXF/],['別的 JSON',F('x.json',{name:'甲山安檢所',list:[{a:1}]}),/沒有掃描的牆/],['寫到一半的 JSON',F('y.json','{"walls":[{'),/不完整/],['壞掉的 ZIP',F('z.zip',Buffer.concat([Buffer.from('PK\x03\x04'),Buffer.alloc(99)])),/讀不到這個檔案|找不到/]]){
        await pg.setInputFiles(first?'#stScanIn':'#dxfIn',f);await idle(pg);await pg.waitForFunction(n=>document.querySelector('.dx-no .dx-h')?.textContent.includes(n),f.name).catch(()=>{});first=false;const t=await pg.innerText('.dx-no').catch(()=>'');ok(re.test(t)&&!(await fake(pg)),`${w}：說清楚原因，沒有假的空房間（${t.replace(/\s+/g,' ').slice(0,110)}）`);
        if(/沒有掃描資料/.test(w)){await pg.click('.dx-l summary');ok(/共 43 個檔：[\s\S]*manifest\.json[\s\S]*frame_00000\.json（同類 40 個）/.test(await pg.innerText('.dx-l')),'列出 ZIP 裡有什麼，截圖就看得出是哪一種')}if(/別的/.test(w)){await pg.click('.dx-l summary');const q=await pg.innerText('.dx-l');ok(/list\[1\]/.test(q)&&!/甲山/.test(q),'JSON 只列欄位名稱，不列內容')}}
      await pg.click('.back');ok(await pg.isVisible('label[for="stScanIn"]')&&!(await pg.$('.stplan')),'返回：還是「沒有平面圖」，可以再匯入');await pg.setInputFiles('#stScanIn',F('room.json',SC.room()));await pg.waitForSelector('#fcan svg');ok(n(await fl(pg,'T-1'))==='5,3,9','換對的檔案就好了');
      /* 選錯檔案以後去看別的分頁再回來，也不會出現空房間；自己量的照樣可以用 */
      await add(pg,'T-2');await pg.setInputFiles('#stScanIn',F('plan.pdf','%PDF'));await pg.waitForSelector('.dx-no');await pg.fill('[data-svw="len"]','300').catch(()=>{});ok(!(await fake(pg))&&await pg.isVisible('text=怎麼量'),'沒匯成功時還是可以自己量');await ctx.close()},
    async()=>{/* 復原、換另一份、原本就有圖 */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(6000);await add(pg,'T-1');const two=F('two.zip',SC.zip([['edited-floor-0-scene.json',SC.scene()],['edited-floor-1-scene.json',SC.scene(1)]])),yes=async()=>{await pg.waitForSelector('.sheet [data-r="1"]');await sleep(480);await pg.click('.sheet [data-r="1"]')},undo=()=>pg.click('[data-act="fAct"][data-v="undo"]');
      await pg.setInputFiles('#stScanIn',two);await pg.waitForSelector('#fcan svg');ok(/有 2 份平面.*第 1 份/.test(await pg.innerText('.dx-ok')),'兩層樓：說用的是第 1 份');await undo();await pg.waitForSelector('[data-act="dxfUse"]');ok(!(await pg.$('.fp-steps'))&&n(await fl(pg,'T-1'))==='0,0,0','匯入後按復原：回到預覽，不是空房間');await pg.click('[data-act="dxfUse"]');await pg.waitForSelector('#fcan svg');
      await pg.click('.dx-ok [data-act="fStep"]');await pg.selectOption('[data-dxs]',{index:1});await pg.waitForFunction(()=>/設備 2 件/.test(document.querySelector('.dx')?.textContent));ok(n(await fl(pg,'T-1'))==='5,3,9'&&/換成這個/.test(await pg.innerText('[data-act="dxfUse"]')),'換另一份：先看預覽，圖還沒動');await pg.click('[data-act="dxfUse"]');await yes();await pg.waitForSelector('#fcan svg');ok(n(await fl(pg,'T-1'))==='5,3,2','按下去才換成第 2 份');
      /* 原本有圖，選了檔案卻直接去看 2D／3D：先問，不可以默默給看舊的 */
      const a=await fl(pg,'T-1'),a0=J(a),pre=async()=>{await pg.click('.back');await stTab(pg,'plan');await pg.setInputFiles('#stScanIn',F('room.json',SC.room()));await pg.waitForSelector('[data-act="dxfUse"]');await pg.click('[data-act="fStep"][data-n="1"]');await pg.waitForSelector('.sheet [data-r="1"]');await sleep(480)};
      await pre();ok(/還沒換上去/.test(await pg.innerText('.sheet')),'選了檔案沒按換，就去看 2D：先問要不要換');await pg.click('.sheet [data-r="0"]');await pg.waitForSelector('#fcan svg');ok(J(await fl(pg,'T-1'))===a0,'選「不要」：看到原本的圖，沒有動');await pre();await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.dx-ok');const b=await fl(pg,'T-1');ok(n(b)==='5,3,9'&&n(a)==='5,3,2','選「換成掃描檔」：直接換上去看');await undo();ok(J(await fl(pg,'T-1'))===a0&&!(await pg.$('.dx-ok')),'復原：回到原本那張');
      /* 只有大小的方塊：點了就能改名稱 */
      await pg.click('.back');await add(pg,'T-3');await pg.setInputFiles('#stScanIn',F('scene.json',SC.scene()));await pg.waitForSelector('#fcan svg');const r=await pg.$eval('#fcan svg',sv=>{const q=sv.createSVGPoint();q.x=2560;q.y=2760;const r=q.matrixTransform(sv.getScreenCTM());return [r.x,r.y]});await pg.mouse.click(...r);await setField(pg,'[data-fp="label"]','控制臺');await sleep(100);ok((await txt(pg)).includes('控制臺')&&(await fl(pg,'T-3')).objs.some(o=>o.label==='控制臺'),'點沒有名稱的方塊就能取名字，圖上看得到');await ctx.close()},
    async()=>{/* 檔案晚一點才到（ZIP 很大、放在 iCloud） */
      const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(6000);await add(pg,'T-1');const L='label[for="stScanIn"]',g=F('room.json',SC.room()),shut=()=>pg.isVisible('#busy.on.wait');let f=await pick(pg,L);ok(await shut()&&/等檔案傳過來/.test(await pg.innerText('#busy')),'一選檔案就看得到「等檔案傳過來」');await pg.click('#busyX');ok(await said(pg,'到了還是會自動讀取'),'可以先關掉做別的');
      await add(pg,'T-2');await f.setFiles(g);await pg.waitForSelector('#fcan svg');ok(/T-1/.test(await pg.innerText('.title'))&&/T-2/.test(await pg.innerText('.back'))&&n(await fl(pg,'T-1'))==='5,3,9'&&!(await fl(pg,'T-2')),'檔案到的時候在看另一臺：放進原本那一臺、標題寫是哪一臺，返回是剛才在看的那一臺');
      await add(pg,'T-3');f=await pick(pg,L);await sleep(450);await pg.reload();await pg.waitForSelector('main');ok(await said(pg,'選掃描檔時 App 被關掉了.*再選一次')&&await pg.innerText('.title')==='T-3'&&await pg.isVisible(L),'選檔案時 App 被關掉：重開回到那一臺的平面圖分頁，說檔案沒讀到');
      f=await pick(pg,L);await pg.click('#busyX');await stTab(pg,'info');await pg.click('[data-act="stDel"]');await kill2(pg);await sleep(500);await f.setFiles(g);ok(await said(pg,'已經刪掉'),'等的時候刪掉那一臺：說沒有匯入');
      await add(pg,'T-4');f=await pick(pg,L);await pg.evaluate(()=>{const n=Date.now;Date.now=()=>n()+6e3});await f.element().evaluate(e=>e.dispatchEvent(new Event('cancel')));ok(await said(pg,'沒有收到檔案.*iCloud')&&!(await shut()),'選了一陣子沒有檔案：說要再選一次');await ctx.close()},
    async()=>{/* 丈量大師的整層平面：一樣選完就看到圖；空白的起始框照舊 */
      const ctx=await newCtx(browser),pg=await open(ctx,URL0);pg.setDefaultTimeout(6000);await pg.click('[data-act="newProject"]');await pg.click('[data-act="addItem"][data-t="floor"]');await pg.click('[data-act="fStep"][data-n="1"]');await pg.waitForSelector('#fcan svg');ok(/1100 cm/.test((await txt(pg)).join()),'丈量大師：新的整層平面還是從空白框開始');
      await pg.click('[data-act="fStep"][data-n="0"]');if(!await pg.isVisible('label[for="dxfIn"]'))await pg.click('details[data-sec="dxfin"] summary');await pg.setInputFiles('#dxfIn',F('full.zip',SC.zip([...SC.JUNK,['room.json',SC.room()]])));await pg.waitForSelector('.dx-ok');ok(n(await fl(pg))==='5,3,9'&&(await txt(pg)).some(t=>/760 cm/.test(t)),'丈量大師：選完直接放進平面');await pg.click('[data-act="fAct"][data-v="undo"]');ok(n(await fl(pg))==='0,0,0'&&/1100 cm/.test((await txt(pg)).join()),'丈量大師：復原回到空白框');await ctx.close()}
    ].map(f=>f()))}

  // ===== 27. 報告都在 10 MB 以內：照片很多、合成一份、問題彙整；照片少就不縮；手機不會壓 PNG 時退回 JPEG =====
  if(want(27)){const SLOW={timeout:60000},fmt=JSPDF?['docx','pdf']:['docx'],nImg=(b,k)=>k==='docx'?new Set(b.toString('latin1').match(/word\/media\/image\d+\.jpg/g)||[]).size:[...b.toString('latin1').matchAll(/\/Width (\d+)/g)].filter(m=>+m[1]!==2480).length;if(!JSPDF)skip('沒有設定 JSPDF，第 27 段只測 Word');
    /* N＝{設備 id: 幾張}：每一張都是雜訊多、很占空間的照片（和手機拍的差不多大），big＝用手機存的大小 2048×1536 */
    const fill=async(ctx,N,big,more=()=>({}))=>{const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);await demoIn(pg);const ids=Object.fromEntries(Object.entries(N).map(([k,n])=>[k,Array.from({length:n},(_,i)=>`${k}-${i}`)]));
      const mb=await pg.evaluate(async([ids,big])=>{const [w,h]=big?[2048,1536]:[1200,900],P=[28,44,60].map((a,t)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),d=x.createImageData(w,h),p=new Uint32Array(d.data.buffer);let r=t+7;for(let i=0;i<p.length;i++){r=Math.imul(r,1103515245)+12345|0;const v=90+t*30+(r>>>16)%a;p[i]=0xff000000|v<<16|v<<8|v}x.putImageData(d,0,0);/* 放大兩倍：雜訊太細的話，縮小以後就平均掉、不占空間了 */if(big){x.imageSmoothingEnabled=false;x.drawImage(c,0,0,w/2,h/2,0,0,w,h)}return c.toDataURL('image/jpeg',.8)}),L=Object.values(ids).flat();
        await new Promise((res,rej)=>{const r=indexedDB.open('mw-radio',1);r.onsuccess=()=>{const tx=r.result.transaction('kv','readwrite');L.forEach((id,i)=>tx.objectStore('kv').put(P[i%3],'photo:'+id));tx.oncomplete=()=>{r.result.close();res()};tx.onerror=()=>rej(tx.error)}});return L.reduce((a,_,i)=>a+P[i%3].length*.75,0)/1e6},[ids,big]);
      await put(pg,{projects:Object.entries(ids).map(([k,photos])=>({id:'p-'+k,name:'',radio:k,items:[],photos,pt:{},created:'2026-12-18T00:00:00.000Z',updated:'2026-12-18T00:00:00.000Z'})),...more(ids)});await reopen(pg);return {pg,ids,mb}},
      rep=async(pg,k)=>{await pg.evaluate(()=>{document.querySelector('#toast').textContent=''});const d=await download(pg,async()=>{await pg.click('[data-act="stReport"]');ok(/10 MB 以內/.test(await pg.innerText('.sheet')),'選檔案種類時就講：在 10 MB 以內');await pg.click(`.sheet [data-r="${k}"]`)},SLOW);await pg.waitForFunction(()=>/檔案 [\d.]+ MB/.test(document.querySelector('#toast').textContent));return {...d,n:nImg(d.buf,k),t:await toast(pg)}},
      sv=async(pg,id)=>{while(await pg.$('.back'))await pg.click('.back');await pg.click(`[data-act="openStation"][data-id="${id}"]`);await stTab(pg,'sv')};
    await Promise.all([async()=>{/* 一處 45 張，和一處 3 張 */
      const ctx=await newCtx(browser),{pg,mb}=await fill(ctx,{f1:45,f3:3},true),raw=()=>pg.evaluate(()=>new Promise(res=>{const r=indexedDB.open('mw-radio',1);r.onsuccess=()=>{const q=r.result.transaction('kv').objectStore('kv').get('photo:f1-5');q.onsuccess=()=>{r.result.close();res(q.result.length+q.result.slice(-60))}}})),old=await raw();ok(mb>20,`測試用的照片夠大：${mb.toFixed(1)} MB`);
      await sv(pg,'f1');for(const k of fmt){const r=await rep(pg,k);ok(r.buf.length<=1e7&&r.buf.length>8.4e6&&r.n===45&&/檔案 9\.\d MB，照片縮成長邊 \d+ 左右（App 裡的照片不變）$/.test(r.t),`45 張很大的照片：${k} ${(r.buf.length/1e6).toFixed(2)} MB、${r.n} 張：${r.t}`)}ok(await raw()===old,'App 裡的照片沒有被縮小');
      await sv(pg,'f3');for(const k of fmt){const r=await rep(pg,k);ok(r.n===3&&/檔案 [1-6]\.\d MB$/.test(r.t)&&(k==='docx'||[...r.buf.toString('latin1').matchAll(/\/Width (\d+)/g)].filter(m=>m[1]==='1600').length===3),`照片少：維持長邊 1600，不縮：${k} ${r.t}`)}await ctx.close()},
    ...fmt.map(k=>async()=>{/* 合成一份：分成幾冊，每一冊都在 10 MB 以內、差不多大 */
      const ctx=await newCtx(browser);await fakeShare(ctx);const {pg}=await fill(ctx,{f1:40,f2:22,f3:38,f4:30,c1:26},false);await pg.click('[data-act="outGo"]');await pg.selectOption('[data-ls="kind"]','');await pg.click('[data-act="outNone"]');for(const id of ['f1','f2','f3','f4','c1'])await pg.click(`.our[data-id="${id}"]`);await pg.click('[data-act="outRep"]');await sleep(480);await pg.selectOption('[data-oo="f"]',k);
      const n=await pg.innerText('#outn');ok(/會分成 2 個檔案。每個檔案都在 10 MB 以內。照片會縮小；要看得最清楚，改選「每一處各一個檔案」/.test(n),`合成一份（${k}）先講清楚：${n}`);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.sheet:has-text("2 個檔案做好了")',SLOW);await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>/已匯出 2 個檔案/.test(document.querySelector('#toast').textContent));
      const S=await pg.evaluate(()=>window.__sent[0]),t=await toast(pg);ok(S.names.length===2&&S.sizes.every(b=>b<=1e7&&b>8e6)&&/最大的 9\.\d MB，照片縮成長邊 \d+ 左右/.test(t),`合成一份（${k}）：${S.sizes.map(b=>(b/1e6).toFixed(2))} MB：${t}`);
      await pg.selectOption('[data-ls="kind"]','fixed');await pg.click('[data-act="outRep"]');await sleep(480);await pg.selectOption('[data-oo="f"]',k);await pg.selectOption('[data-oo="ph"]','0');ok(/^(有 \d+ 處還沒填完，沒填的會印「未填」。)?檔案在 10 MB 以內。$/.test(await pg.innerText('#outn')),'不放照片：不用分冊，也不會說照片縮小：'+await pg.innerText('#outn'));await pg.selectOption('[data-oo="ph"]','1');await pg.selectOption('[data-oo="one"]','0');ok(/每個檔案都在 10 MB 以內。$/.test(await pg.innerText('#outn')),'每一處一個檔案');await ctx.close()}),
    async()=>{/* 問題彙整：一個問題放很多張 */
      const ctx=await newCtx(browser),{pg}=await fill(ctx,{f1:36},false,ids=>({'radio:is:f1:zz1':{v:1,t:'甲問題',k:'host',d:'說明',man:1,ph:ids.f1,created:'2026-12-18T00:00:00.000Z',updated:'2026-12-18T00:00:00.000Z'}}));await pg.click('[data-act="pbGo"]');
      for(const k of fmt){const d=await download(pg,async()=>{await pg.click('[data-act="pbOut"]');ok(/照片 36 張，檔案在 10 MB 以內/.test(await pg.innerText('.sheet')),'問題彙整：先講檔案多大');await pg.click(`.sheet [data-r="${k}"]`)},SLOW);await pg.waitForFunction(()=>/檔案 [\d.]+ MB/.test(document.querySelector('#toast').textContent));ok(d.buf.length<=1e7&&d.buf.length>8e6&&nImg(d.buf,k)===36,`問題彙整 36 張：${k} ${(d.buf.length/1e6).toFixed(2)} MB、${nImg(d.buf,k)} 張`);await pg.evaluate(()=>{document.querySelector('#toast').textContent=''})}await ctx.close()},
    ...(JSPDF?['沒有','壞掉']:[]).map(w=>async()=>{/* 手機不會壓 PNG（iOS 16.3 以前），或壓出來的不對：文字頁改用 JPEG，不可以整頁空白 */
      const ctx=await newCtx(browser);await ctx.addInitScript(w=>{if(w==='沒有')delete window.CompressionStream;else{const C=window.CompressionStream;window.CompressionStream=function(){return new C('gzip')}}},w);const {pg}=await fill(ctx,{f1:3},false);
      await put(pg,{'photo:f1-1':'data:image/jpeg;base64,AAAA'});await sv(pg,'f1');const r=await rep(pg,'pdf'),t=r.buf.toString('latin1'),P=[...t.matchAll(/\/Width 2480[\s\S]{0,220}?\/Filter \/(\w+)/g)].map(m=>m[1]);ok(P.length>=2&&P.every(f=>f==='DCTDecode')&&r.buf.length<1e7,`${w} CompressionStream：文字頁用 JPEG（${P}）`);ok(/檔案 [\d.]+ MB。1 張照片讀不到，報告裡已註明$/.test(r.t)&&r.n===3,`有一張讀不到：留一格、講出來：${r.t}`);
      const c=await rep(pg,'docx');ok(/word\/media\/image1\.jpg/.test(c.buf.toString('latin1'))&&c.buf.toString().includes('（這張照片讀不到）'),'Word 也一樣');await ctx.close()})
    ].map(f=>f()))}

  // ===== 28. 整理資料（無線電大師）：重複、合成一臺、沒填、用詞、移到船臺、問題直接合併和修改；復原、存不進去、重開、兩支手機 =====
  if(want(28)){const J=JSON.stringify,TU='2026-12-10T00:00:00.000Z',W=async pg=>{await sleep(450);return kv(pg)},tab=(pg,v)=>pg.click(`[data-act="tdTab"][data-v="${v}"]`),main=pg=>pg.innerText('main'),yes=async(pg,v=1)=>{await sleep(480);await pg.click(`.sheet [data-r="${v}"]`)},say=(pg,re)=>pg.waitForFunction(([s])=>new RegExp(s).test(document.querySelector('#toast').textContent),[re.source]),wide=pg=>pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth),undo=async pg=>{await pg.click('[data-act="tdUndo"]');await say(pg,/^已復原/);await pg.$eval('#toast',e=>e.textContent='')},
      nz=o=>J(Object.entries(o).filter(q=>q[0]!=='settings'&&q[0]!=='rev').sort((a,b)=>a[0]<b[0]?-1:1).map(([k,v])=>[k,k==='projects'?[...v].sort((a,b)=>a.id<b.id?-1:1):v])),shot=async(pg,n)=>{if(SHOTS){await pg.waitForTimeout(150);await pg.screenshot({path:path.join(SHOTS,`28-${n}.png`)})}},IMG='data:image/png;base64,'+PNG.toString('base64');
    /* 虛構的一批資料：同一個地方記了兩次、船記在安檢所、每一處寫法都不太一樣 */
    const seed=()=>{const o={},P=[];const add=(id,grp,post,sv,x={},ph={},items=[])=>{o['radio:st:'+id]={id,kind:'fixed',code:'T-'+id.slice(1).padStart(3,'0'),unit:{br:'甲山分署',grp,post},created:TU,updated:TU,sv:{date:'2026-12-10',...sv},...x};const L=Object.keys(ph);if(L.length||items.length)P.push({id:'p-'+id,name:'',radio:id,photos:L,pt:Object.fromEntries(Object.entries(ph).filter(q=>q[1])),items});for(const k of L)o['photo:'+k]=IMG};
      const fl=(id,FW)=>({id,type:'floor',loc:'會勘平面圖',qty:1,p:{FW,FD:3000,walls:[],ops:[],objs:[],routes:[],labs:[]}});
      add('f1','第八岸巡隊','乙水安檢所',{host:'值班臺桌下',panel:'值班臺桌面左側',feed:'重拉（400）',pwr:'目前延長線、新增電源',gnd:'數值ok',who:'甲'},{sn:'AB1234',fdr:{type:'400',len:20}},{a1:'host',a2:'panel'},[fl('i1',5000)]);
      add('f2','第8岸巡隊','乙水',{gnd:'數值正常',who:'乙'},{sn:'AB9999',addr:'某路 1 號'},{b1:'',b2:'gnd'},[fl('i1',9000)]);
      add('f3','第八岸巡隊','丙港安檢所',{host:'值班桌下方',panel:'原本位置',feed:'重新拉線',pwr:'目前用延長線，要新增插座',gnd:'箱體損壞'},{},{c1:'host'});
      add('f4','第八岸巡隊','丁溪安檢所',{host:'值班台桌下',panel:'原來的位置',gnd:'數值OK'});
      add('f5','第九岸巡隊','PP-0003艇',{host:'駕駛艙右側',ant:'駕駛艙頂右側',mast:'抱箍',feed:'重拉（400）',bat:'主機旁',gnd:'船體接地'},{fdr:{type:'400',len:8},note:'鑰匙在值班臺'},{d1:'host',d2:'bat',d3:'ant'});
      add('f6','第九岸巡隊','己嶺安檢所',{host:'主機在駕駛艙，船號 PP-0051'},{},{e1:'host'});
      add('f7','第九岸巡隊','',{},{},{g1:''});add('f8','第九岸巡隊','',{});
      o['radio:st:b9']={id:'b9',kind:'boat',code:'T-B09',unit:{br:'甲山分署',grp:'第九海巡隊',post:''},boat:{type:'cab',no:'PP-0001'},created:TU,updated:TU,sv:{}};
      const rec=(sid,id,t,d,q={})=>{o[`radio:is:${sid}:${id}`]={v:1,id,sid,t,k:'host',d,do:'換大一點的桌子',own:['d','do'],lv:'',ask:'',cost:null,st:'',ph:null,man:1,off:0,created:TU,updated:TU,...q}};rec('f1','u1','值班臺太小','放不下面板');rec('f2','u2','門鎖壞了','要找人開');rec('f3','u3','值班桌太小，放不下面板','');rec('f4','u4','值班臺空間不夠','旁邊有電腦',{do:'桌子換成 L 型'});rec('f5','u5','艙蓋漏水','下雨會滴',{k:'bat'});
      o.projects=P;return o};
    const start=async(opt={})=>{const ctx=await newCtx(browser,opt),pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);/* 用匯入的：存進去的就是 App 自己整理過的樣子，復原之後才比得出來有沒有一模一樣 */const o=seed(),of=p=>Object.entries(o).filter(q=>q[0].startsWith(p));await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(J({app:'mw-radio',v:3,at:TU,projects:o.projects,radio:{v:1,stations:of('radio:st:').map(q=>q[1]),cfg:{units:[]},issues:of('radio:is:').map(q=>q[1])},photos:Object.fromEntries(of('photo:').map(([k,v])=>[k.slice(6),v]))}))});await say(pg,/已匯入/);await sleep(100);if(await pg.$('.back'))await pg.click('.back');await pg.waitForSelector('.card');await pg.$eval('#toast',e=>e.textContent='');return {ctx,pg}},go=async pg=>{await pg.click('[data-act="tdGo"]');await pg.waitForSelector('[data-act="tdTab"]')},grp=(pg,t)=>pg.locator('.tdg',{has:pg.locator(`.pbh b:text-is("${t}")`)});
    await Promise.all([
      async()=>{/* 重複、合成一臺 */const {ctx,pg}=await start();ok(/整理資料（2）/.test(await main(pg))&&/問題彙整（\d+）/.test(await main(pg)),'首頁：整理資料有幾組：'+(await main(pg)).match(/整理資料[^\n]*/));await go(pg);await shot(pg,'dup');
        ok((await pg.$$eval('.tdg .pbh b',e=>e.map(q=>q.textContent).join()))==='乙水安檢所,第九岸巡隊'&&/主機序號不一樣，應該是兩臺機器/.test(await grp(pg,'乙水安檢所').innerText())&&/只寫到隊，沒有寫安檢所/.test(await grp(pg,'第九岸巡隊').innerText())&&/T-008 還沒填東西，多半是多打的/.test(await grp(pg,'第九岸巡隊').innerText()),'同一個單位的列在一起，說明看起來是怎麼回事：'+await main(pg));
        await grp(pg,'乙水安檢所').locator('summary').click();ok(/主機序號\s*T-001：AB1234\s*T-002：AB9999/.test(await grp(pg,'乙水安檢所').innerText()),'展開看哪裡寫得不一樣');
        /* 點進去看，返回還在原來的地方 */
        await grp(pg,'第九岸巡隊').locator('[data-id="f7"]').click();ok(await pg.innerText('.back')==='‹ 整理資料'&&/T-007/.test(await pg.innerText('.title')),'點進某一筆，左上角是回到整理資料');await stTab(pg,'sv');await pg.click('.back');ok(await pg.$eval('.tdg details',e=>e.open)&&await pg.innerText('.title')==='整理資料','回來時還在這一頁');
        /* 不是重複 */
        await grp(pg,'第九岸巡隊').locator('[data-act="tdNot"]').click();ok(await pg.$$eval('.tdg',e=>e.length)===1&&J((await W(pg))['radio:cfg'].nd)==='["f7|f8"]','不是重複：以後不再出現');await undo(pg);ok(await pg.$$eval('.tdg',e=>e.length)===2&&!(await W(pg))['radio:cfg'].nd.length,'可以復原');await grp(pg,'第九岸巡隊').locator('[data-act="tdNot"]').click();await sleep(450);await reopen(pg);ok(/整理資料（1）/.test(await main(pg)),'重開還記得');await go(pg);
        /* 合成一臺 */
        const A=await W(pg);await pg.click('[data-act="tdJoin"]');ok(await pg.innerText('.title')==='合成一臺'&&/照片 4 張、問題 \d 件，都會留著/.test(await pg.innerText('.dock'))&&(await pg.$$eval('[data-tdj]',e=>e.map(q=>q.dataset.tdj).join()))==='code,unit,sv.gnd,sn,sv.who,*plan'&&await wide(pg)<=0,'只問兩邊寫得不一樣的：'+await pg.$$eval('[data-tdj]',e=>e.map(q=>q.dataset.tdj).join()));await shot(pg,'join');
        ok((await pg.$$eval('[data-tdj="unit"] option',e=>e.map(q=>q.textContent).join('|')))==='第八岸巡隊 › 乙水安檢所（T-001）|第8岸巡隊 › 乙水（T-002）','單位只寫不一樣的那一段');
        await pg.selectOption('[data-tdj="sn"]','1');await pg.selectOption('[data-tdj="*plan"]','1');
        /* 存不進去：兩筆都還在 */
        await jam(pg,true);await pg.click('[data-act="tdJoinRun"]');await say(pg,/存不進去，兩筆都還在/);await jam(pg,false);ok(J(await W(pg))===J(A)&&await pg.innerText('.title')==='合成一臺','存不進去：一樣都沒有動');
        await pg.click('[data-act="tdJoinRun"]');await say(pg,/已經合成一臺：乙水安檢所/);let q=await W(pg);const x=q['radio:st:f1'],p=q.projects.find(p=>p.radio==='f1');
        ok(!q['radio:st:f2']&&x.sn==='AB9999'&&x.addr==='某路 1 號'&&x.unit.post==='乙水安檢所'&&x.note.includes('主機序號＝AB1234')&&x.note.includes('單位＝甲山分署 › 第8岸巡隊 › 乙水')&&x.note.includes('接地：')&&x.note.includes('會勘人員＝乙')&&x.note.includes('已和 T-002 合併'),'選好的用上、沒選到的寫進備註：'+x.note);
        ok(q.projects.length===A.projects.length-1&&p.photos.join()==='a1,a2,b1,b2'&&J(p.pt)==='{"a1":"host","a2":"panel","b2":"gnd"}'&&p.items.length===2&&p.items[0].p.FW===9000&&new Set(p.items.map(i=>i.id)).size===2&&q['photo:b1']&&q['radio:is:f1:u2'].sid==='f1'&&!q['radio:is:f2:u2']&&q['radio:is:f1:u1'],'照片、分類、平面圖、問題都在同一臺');
        ok(!(await pg.$$('.tdg')).length&&/剛剛：合成一臺（T-001）/.test(await pg.innerText('.dock')),'回到清單');await shot(pg,'joined');
        /* 復原：跟合併前一模一樣 */
        await undo(pg);q=await W(pg);{const a=nz(q),b=nz(A);let i=0;while(i<a.length&&a[i]===b[i])i++;ok(a===b,'復原：每一筆都跟合併前一模一樣：'+[a.slice(i-120,i+120),b.slice(i-120,i+120)].join(' ≠ '))};
        await pg.click('[data-act="tdJoin"]');await pg.click('[data-act="tdJoinRun"]');await say(pg,/已經合成一臺/);
        /* 合完又改過：不可以復原，會把後來的蓋掉 */
        await home(pg);await pg.click('.card[data-id="f1"]');await stTab(pg,'info');await setField(pg,'[data-rs="head"]','O5');await pg.click('.back');await go(pg);await pg.click('[data-act="tdUndo"]');await say(pg,/這之後又改過了，沒辦法復原/);q=await W(pg);ok(q['radio:st:f1'].head==='O5'&&!q['radio:st:f2'],'改過就不復原');
        await reopen(pg);await pg.click('.card[data-id="f1"]');await stTab(pg,'plan');const ping=async()=>(await main(pg)).match(/([\d.]+) 坪/)[1],g0=await ping();ok(/換成另一張平面圖（共 2 張）/.test(await main(pg)),'兩張平面圖都在');await pg.click('[data-act="svSwap"]');ok(+await ping()>+g0*1.5&&(await W(pg)).projects.find(p=>p.radio==='f1').items.map(i=>i.p.FW).join()==='9000,5000','可以換過來：'+g0+'→'+await ping());await pg.click('[data-act="svSwap"]');ok(await ping()===g0,'再按一次就換回來');
        /* 三筆以上可以只合其中幾筆；刪除要確認兩次 */
        await put(pg,{'radio:st:f9':{...seed()['radio:st:f8'],id:'f9',code:'T-009',sn:'ZZ1'}});await reopen(pg);await go(pg);await grp(pg,'第九岸巡隊').locator('[data-act="tdJoin"]').click();ok(await pg.$$eval('.our',e=>e.length)===3,'三筆：可以選要合哪幾筆');await pg.click('.our[data-id="f7"]');await pg.click('.our[data-id="f8"]');ok(await pg.isDisabled('[data-act="tdJoinRun"]')&&/至少要勾兩筆/.test(await pg.innerText('.dock')),'只剩一筆不能合');await pg.click('.our[data-id="f8"]');await pg.click('[data-act="tdJoinRun"]');await say(pg,/已經合成一臺/);q=await W(pg);ok(q['radio:st:f9']&&!q['radio:st:f8']&&q['radio:st:f7']&&q['radio:st:f9'].sn==='ZZ1','內容多的留下來');
        ok(await pg.$$eval('.tdg',e=>e.length)===1,'沒有合的那一筆還在，會再問');await pg.click('[data-act="tdDel"]');await yes(pg,'f7');await sleep(480);await pg.click('.sheet [data-r="1"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await say(pg,/已刪除/);q=await W(pg);ok(!q['radio:st:f7']&&!q['photo:g1']&&q['radio:st:f9'],'刪除其中一筆，照片一起刪');await ctx.close()},
      async()=>{/* 沒填 */const {ctx,pg}=await start();await go(pg);await tab(pg,'gap');await shot(pg,'gap');const row=p=>pg.innerText(`[data-act="tdField"][data-p="${p}"]`);
        ok(/主機序號\s*已填 2\s*6 臺沒填/.test(await row('sn'))&&await wide(pg)<=0,'每一欄有幾臺沒填：'+await row('sn'));await pg.click('[data-act="tdField"][data-p="sn"]');const sel=id=>`[data-tdf="${id}"]`;ok((await pg.$$eval('.tdr',e=>e.map(q=>q.dataset.id).join()))==='f3,f4,f7,f8,f6,f5'||(await pg.$$('.tdr')).length===6,'只列沒填的');
        await pg.selectOption(sel('f3'),'__na:none');await pg.selectOption(sel('f4'),'__na:ask');await pg.selectOption(sel('f5'),'__na:skip');await pg.selectOption(sel('f6'),'__own');await sleep(200);await pg.fill('.sheet input','SN777');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>/還有 2 臺沒填/.test(document.querySelector('.dock').textContent));
        let q=await W(pg);ok(['f3','f4','f5'].map(i=>q['radio:st:'+i].na.sn).join()==='none,ask,skip'&&q['radio:st:f6'].sn==='SN777'&&(await pg.$$('.tdr')).length===6&&await pg.$eval(sel('f6'),e=>e.selectedOptions[0].textContent)==='SN777','標原因、直接填，填好的留在原位');await shot(pg,'gapf');
        /* 按取消：不變 */await pg.selectOption(sel('f7'),'__own');await sleep(200);await pg.click('.sheet [data-r="0"]');await sleep(100);ok(await pg.$eval(sel('f7'),e=>e.value)===''&&!(await W(pg))['radio:st:f7'].sn,'取消：跟原來一樣');
        await pg.selectOption('[data-td="rest"]','ask');await say(pg,/已把 2 處的「主機序號」標成沒有資訊/);q=await W(pg);ok(q['radio:st:f7'].na.sn==='ask'&&q['radio:st:f8'].na.sn==='ask'&&/這一欄都看過了/.test(await pg.innerText('.dock')),'其餘的一次標完');await undo(pg);ok(!('sn' in (await W(pg))['radio:st:f7'].na)&&/還有 2 臺沒填/.test(await pg.innerText('.dock')),'復原只退這一次');await pg.selectOption('[data-td="rest"]','ask');await say(pg,/已把 2 處/);
        const nx=await pg.innerText('.dock .b');ok(/^下一欄：操作面板型號（\d+）›$/.test(nx),'看完直接到下一欄：'+nx);await pg.click('.dock .b');ok(await pg.$eval('[data-td="f"]',e=>e.value)==='head','到了下一欄');
        /* 數字、日期、要點進去填的、選單 */
        await pg.selectOption('[data-td="f"]','fdr.len');await pg.selectOption(sel('f3'),'__own');await sleep(200);await pg.fill('.sheet input','一二');await pg.click('.sheet [data-r="1"]');await sleep(150);ok(!(await W(pg))['radio:st:f3'].fdr.len&&(await toast(pg)).length>3,'數字打錯會說：'+await toast(pg));await pg.selectOption(sel('f3'),'__own');await sleep(200);await pg.fill('.sheet input','35');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>/35/.test(document.querySelector('[data-tdf="f3"]').selectedOptions[0].textContent));ok((await W(pg))['radio:st:f3'].fdr.len===35,'數字');
        await pg.selectOption('[data-td="f"]','installed');await pg.selectOption(sel('f1'),'__own');await sleep(200);ok(await pg.$eval('.sheet input',e=>e.type)==='date','日期用日曆選');await pg.fill('.sheet input','2026-11-02');await pg.click('.sheet [data-r="1"]');await sleep(150);ok((await W(pg))['radio:st:f1'].installed==='2026-11-02','日期');
        await pg.selectOption('[data-td="f"]','sv.panel');ok((await pg.$$eval(sel('f5')+' optgroup:last-of-type option',e=>e.map(q=>q.textContent))).includes('原本位置'),'別臺用過的可以直接選');await pg.selectOption(sel('f5'),'原本位置');await sleep(100);ok((await W(pg))['radio:st:f5'].sv.panel==='原本位置','選了就存');
        await pg.selectOption('[data-td="f"]','geo.lat');await pg.selectOption(sel('f3'),'__open');await pg.waitForSelector('#stgeo');ok(await pg.innerText('.back')==='‹ 整理資料','座標：打開那一臺去填');await pg.click('.back');ok(await pg.$eval('[data-td="f"]',e=>e.value)==='geo.lat','回來還在同一欄');
        /* 標的原因在那一臺看得到，填了就不見；報告印得出來 */
        await home(pg);await pg.click('.card[data-id="f4"]');await stTab(pg,'info');ok(await pg.innerText('.fld:has([data-rs="sn"]) em')==='沒有資訊','那一臺的欄位旁邊也看得到');await setField(pg,'[data-rs="sn"]','S4');ok(!(await pg.$('.fld:has([data-rs="sn"]) [data-na]'))&&!('sn' in (await W(pg))['radio:st:f4'].na),'填了就拿掉');
        await stTab(pg,'sv');const s0=await pg.$$eval('#svrows select',e=>e.map((q,i)=>[i,[...q.options].some(o=>/不必要/.test(o.textContent)),q.getAttribute('aria-label')||'']));ok(s0.length>4&&s0.every(q=>q[1]),'會勘清單的選單也可以選：'+J(s0.filter(q=>!q[1])));await ctx.close()},
      async()=>{/* 每一種設備：清單上的欄位，和畫面上填得到的格子一樣多；標了的都看得到 */const {ctx,pg}=await start();const M={fixed:'f1',car:'c1',boat:'b9',site:'s1'};await put(pg,{'radio:st:c1':{id:'c1',kind:'car',code:'T-V01',unit:{br:'甲山分署',grp:'第八岸巡隊',post:''},car:{type:'suv',plate:'KAA-0001'},created:TU,updated:TU},'radio:st:s1':{id:'s1',kind:'site',code:'T-S01',unit:{br:'',grp:'',post:''},site:{name:'大崗站'},created:TU,updated:TU}});await reopen(pg);await go(pg);await tab(pg,'gap');ok(!/站臺/.test(await pg.innerHTML('[data-td="kind"]')),'站臺沒有打開時不會出現');await home(pg);for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');
        for(const [k,id] of Object.entries(M)){if(await pg.$('.back'))await pg.click('.back');await pg.click(`[data-act="homeMode"][data-m="${k}"]`);await go(pg);await tab(pg,'gap');if(await pg.$('[data-td="kind"]'))await pg.selectOption('[data-td="kind"]',k);const L=await pg.$$eval('[data-act="tdField"]',e=>[...new Set(e.map(q=>q.dataset.p))]);
          await home(pg);await pg.click(`.card[data-id="${id}"]`);await stTab(pg,'info');const S=await pg.$$eval('main [data-rs],main [data-kd],main [data-geo],main [data-act="rfAdd"]',(e,k)=>[...new Set(e.map(q=>q.dataset.rs||(q.dataset.kd?k+'.'+q.dataset.kd:q.dataset.geo?'geo.lat':'freqs')))],k);await stTab(pg,'sv');const V=await pg.$$eval('#svrows select',e=>e.map(q=>Object.values(q.dataset).find(v=>/\./.test(v))||''));
          const no=[...S,...V].filter(p=>p&&!L.includes(p)&&!['code','note','sv.note','sv.who','model'].includes(p));ok(S.length>4&&V.filter(Boolean).length>2&&!no.length,`${k}：畫面上填得到的格子都在「沒填」清單裡：${no}（${S.length}＋${V.length}）`);
          /* 全部標起來，那一臺看得到 */
          const cur=(await W(pg))['radio:st:'+id],F=[...new Set([...S,'unit.br','unit.grp','unit.post','sv.date',...(k==='fixed'?['bat.installed','freqs']:[]),...(k==='car'||k==='boat'?[k+'.type']:[])])].filter(p=>!['code','note','model','sv.note','sv.who'].includes(p)&&!p.includes('undefined'));const e={...cur,na:Object.fromEntries(F.map(p=>[p,'skip']))};for(const p of F){if(p==='freqs')e.freqs=[];else if(p==='geo.lat')e.geo={lat:null,lng:null};else{const [a,b]=p.split('.');if(b)e[a]={...e[a],[b]:null};else e[a]=''}}
          await put(pg,{['radio:st:'+id]:e});await reopen(pg);if(!(await pg.$(`[data-act="homeMode"][data-m="${k}"]`)))for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');await pg.click(`[data-act="homeMode"][data-m="${k}"]`);await pg.click(`.card[data-id="${id}"]`);await stTab(pg,'info');const n=await pg.$$eval('main em[data-na]',e=>e.length);await stTab(pg,'sv');const m=await pg.$$eval('main .form em[data-na]',e=>e.length);ok(n+m===F.length,`${k}：標了 ${F.length} 格，看得到 ${n+m} 個`)}await ctx.close()},
      async()=>{/* 用詞 */const {ctx,pg}=await start();await go(pg);await tab(pg,'word');await shot(pg,'word');const names=id=>pg.$$eval(`[data-act="ksTick"][data-i="${id}"]`,e=>e.map(q=>q.dataset.v).join());
        ok(await pg.$eval('[data-td="w"]',e=>e.value)==='sv.host'&&(await names('s0')).split(',').sort().join()==='值班台桌下,值班桌下方,值班臺桌下'&&/^改成：值班臺桌下$/.test(await pg.$eval('[data-ks="s0"]',e=>e.selectedOptions[0].textContent))&&await wide(pg)<=0,'先列有建議的；預設改成選單上有的：'+await names('s0'));
        const A=await W(pg);await pg.click('[data-act="ksRun"][data-i="s0"]');ok(/「值班桌下方」/.test(await pg.innerText('.sheet'))&&/一共 2 處/.test(await pg.innerText('.sheet')),'先講會改幾處');await yes(pg,1);await say(pg,/已把 2 處改成「值班臺桌下」/);let q=await W(pg);ok(['f1','f3','f4'].every(i=>q['radio:st:'+i].sv.host==='值班臺桌下')&&!q['radio:st:f3'].note,'一次改完');
        await undo(pg);q=await W(pg);ok(nz({'radio:st:f3':q['radio:st:f3']})===nz({'radio:st:f3':A['radio:st:f3']}),'復原');
        /* 有一種不是：取消打勾；留原來寫的 */
        await pg.click('[data-act="ksTick"][data-i="s0"][data-v="值班台桌下"]');await pg.click('[data-act="ksRun"][data-i="s0"]');await yes(pg,2);await say(pg,/已把 1 處/);q=await W(pg);ok(q['radio:st:f4'].sv.host==='值班台桌下'&&q['radio:st:f3'].note==='〔原本寫的〕主機：放在哪裡＝值班桌下方','取消打勾的不動；原來寫的留在備註：'+q['radio:st:f3'].note);
        /* 下一個有建議的；自己打 */
        ok(/下一個有建議的：面板：裝在哪裡/.test(await main(pg)),'直接到下一個有建議的');await pg.click('[data-act="tdWord"]');ok((await names('s0')).split(',').sort().join()==='原來的位置,原本位置','下一欄');await pg.selectOption('[data-ks="s0"]','new');await sleep(200);await pg.fill('.sheet input','沿用原來的位置');await pg.click('.sheet [data-r="1"]');await sleep(100);await pg.click('[data-act="ksRun"][data-i="s0"]');await yes(pg,1);await say(pg,/已把 2 處改成「沿用原來的位置」/);q=await W(pg);ok(q['radio:st:f3'].sv.panel==='沿用原來的位置'&&q['radio:st:f4'].sv.panel==='沿用原來的位置','自己打名稱');
        /* 自己勾；單位名稱全部設備一起改，單位清單也改 */
        await pg.selectOption('[data-td="w"]','sv.gnd');ok(await pg.isDisabled('.dock [data-act="ksRun"]'),'還沒打勾不能按');
        await put(pg,{'radio:cfg':{v:1,units:[{br:'甲山分署',grp:'第8岸巡隊',post:'乙水'}],nd:[],pg:{}}});await reopen(pg);await go(pg);await tab(pg,'word');await pg.selectOption('[data-td="w"]','unit.grp');ok((await names('s0')).split(',').sort().join()==='第8岸巡隊,第八岸巡隊','隊名');await pg.click('[data-act="ksRun"][data-i="s0"]');await yes(pg,1);await say(pg,/已把 1 處改成「第八岸巡隊」/);q=await W(pg);ok(q['radio:st:f2'].unit.grp==='第八岸巡隊'&&q['radio:cfg'].units.every(u=>u.grp==='第八岸巡隊'),'單位清單一起改');await undo(pg);ok((await W(pg))['radio:cfg'].units.some(u=>u.grp==='第8岸巡隊'),'一起復原');await ctx.close()},
      async()=>{/* 船上的照片移到船臺：只移照片，固定臺的資料不動，到船臺再自己分類 */const {ctx,pg}=await start();const A=await W(pg),ticks=()=>pg.$$eval('.tick .ph',e=>e.length),ttl=async()=>(await pg.innerText('.title')).split('\n'),same=(a,b)=>J({...a,updated:''})===J({...b,updated:''}),pj=(o,id)=>o.projects.find(p=>p.radio===id),boats=o=>Object.values(o).filter(x=>x&&x.kind==='boat');
        await go(pg);await tab(pg,'ship');ok((await pg.$eval('main h2 + .panel',e=>[...e.querySelectorAll('[data-act="tdBoat"]')].map(q=>q.dataset.id).sort().join()))==='f5,f6'&&await wide(pg)<=0,'看起來是船上的排前面');await shot(pg,'ship');
        await pg.click('[data-act="tdBoat"][data-id="f5"]');ok((await ttl()).join()==='整理照片,PP-0003艇'&&await ticks()===3&&!(await pg.$('.ph.sel'))&&await pg.isDisabled('[data-act="soTo"]'),'打開那一臺的整理照片：全部的照片都在，先不勾：'+await ttl());
        const pick=async(...L)=>{for(const i of L)await pg.locator('.tick .ph').nth(i).click();await pg.click('[data-act="soTo"]');await sleep(480)};await pick(0,2);ok(await pg.inputValue('[data-bt="s"]')==='new'&&await pg.inputValue('[data-bt="no"]')==='PP-0003艇'&&await wide(pg)<=0,'認得是哪一艘，名稱先填好');await shot(pg,'boat1');
        await pg.click('.sheet [data-r="0"]');ok(J(await W(pg))===J(A)&&await pg.$$eval('.ph.sel',e=>e.length)===2,'取消：一樣都沒動，還勾著');
        await pg.click('[data-act="soTo"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>/已把 2 張移到「PP-0003艇[^」]*」，還沒分類/.test(document.querySelector('.dock').textContent));let q=await W(pg);const n=boats(q).find(x=>x.boat.no==='PP-0003艇');
        ok(same(q['radio:st:f5'],A['radio:st:f5'])&&q['radio:is:f5:u5'].sid==='f5'&&pj(q,'f5').photos.join()==='d3'&&J(pj(q,'f5').pt)==='{"d3":"ant"}','固定臺填的字、問題都沒動，沒勾的照片還在：'+J(pj(q,'f5')));
        ok(n&&n.unit.grp==='第九岸巡隊'&&!n.unit.post&&!n.boat.was&&!n.note&&pj(q,n.id).photos.join()==='d1,d2'&&!Object.keys(pj(q,n.id).pt||{}).length&&q['photo:d1'],'照片到船臺，還沒分類：'+J([n&&n.unit,n&&pj(q,n.id)]));
        await pg.click('[data-act="soGo"]');ok(/^整理照片,PP-0003艇/.test((await ttl()).join())&&await ticks()===2&&await pg.inputValue('[data-so="f"]')===''&&/已把|還沒|打勾/.test(await pg.innerText('.dock')),'去分類：直接到船臺「還沒分類」的照片');await shot(pg,'boat2');await pg.click('[data-act="soAll"]');await pg.selectOption('[data-so="to"]','bant');q=await W(pg);ok(J(pj(q,n.id).pt)==='{"d1":"bant","d2":"bant"}','自己選放在哪一項');
        await pg.click('.back');ok(/^整理照片,PP-0003艇/.test((await ttl()).join())&&await ticks()===1,'返回：回到固定臺的整理照片');await pg.click('.back');ok(await pg.$('[data-act="tdTab"][data-v="ship"].on'),'再返回：整理資料的移到船臺');
        /* 已經有的船臺：直接選；復原連順序、分類都一樣 */
        await pg.click('[data-act="tdBoat"][data-id="f1"]');await pick(0);ok(await pg.inputValue('[data-bt="s"]')===''&&await pg.isDisabled('.sheet [data-r="1"]'),'看不出是哪一艘：要自己選');await pg.selectOption('[data-bt="s"]','b9');await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('[data-act="soUndo"]');let z=await W(pg);ok(pj(z,'b9').photos.join()==='a1'&&boats(z).length===boats(q).length,'放進已經有的那一艘');await pg.click('[data-act="soUndo"]');await pg.waitForFunction(()=>document.querySelectorAll('.tick .ph').length===2);z=await W(pg);ok(J([pj(z,'f1').photos,pj(z,'f1').pt])===J([pj(A,'f1').photos,pj(A,'f1').pt])&&!pj(z,'b9').photos.length,'復原：順序和分類都一樣');
        /* 新增一艘再復原：空的那一艘一起拿掉 */
        await pg.click('[data-act="soTo"]');await sleep(480);await pg.selectOption('[data-bt="s"]','new');await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('[data-act="soUndo"]');ok(boats(await W(pg)).length===boats(q).length+1,'名稱空著也可以新增');await pg.click('[data-act="soUndo"]');await sleep(100);z=await W(pg);ok(boats(z).length===boats(q).length&&!z.projects.some(p=>p.radio&&!z['radio:st:'+p.radio]),'復原：剛新增的空船臺一起拿掉');
        {const w=await download(pg,async()=>{await home(pg);await pg.click('[data-act="homeMode"][data-m="boat"]');await pg.click(`.card[data-id="${n.id}"]`);await stTab(pg,'sv');await pg.click('[data-act="stReport"]');await pg.click('.sheet [data-r="docx"]')});ok(w.buf.length>4000&&/PP-0003/.test(w.name),'船臺的報告做得出來：'+w.name)}
        /* v34 整臺移過來的：可以移回去，跟原來一樣 */
        const [o,b]=require('./boat-v34.json').find(q=>q[0].id==='a');await put(pg,{'radio:st:a':b,projects:[...z.projects,{id:'p-a',name:'',radio:'a',photos:['d1x','d2x'],pt:{d1x:'bhost',d2x:'bpwr'},items:[]}],'photo:d1x':IMG,'photo:d2x':IMG});await reopen(pg);await go(pg);await tab(pg,'ship');await pg.click('[data-sec="tdwas"] summary');await pg.click('[data-act="tdBack"][data-id="a"]');await yes(pg,1);await say(pg,/已移回固定臺/);q=await W(pg);{const d=q['radio:st:a'];ok(d.kind==='fixed'&&same({...d,note:''},{...o,note:''})&&/^鑰匙在值班臺\n〔從船臺移回來的〕船型＝/.test(d.note)&&J(pj(q,'a').pt)==='{"d1x":"host","d2x":"pwr"}','v34 整臺移過來的移回固定臺：'+J([d.unit,d.note,pj(q,'a').pt]))}await undo(pg);ok((await W(pg))['radio:st:a'].kind==='boat','可以復原');await ctx.close()},
      async()=>{/* 問題直接合併、修改 */const {ctx,pg}=await start({viewport:{width:320,height:640}});const card=t=>pg.locator('.pbg',{has:pg.locator(`.pbh b:text-is("${t}")`)}),names=()=>pg.$$eval('.pbg .pbh b',e=>e.map(q=>q.textContent)),A=await W(pg);await pg.click('[data-act="pbGo"]');const n0=(await names()).length;await pg.click('[data-act="pbMrg"]');ok((await pg.$$eval('[data-act="ksTick"][data-i="s0"] span',e=>e.map(q=>q.firstChild.textContent).sort().join()))==='值班桌太小，放不下面板,值班臺太小,值班臺空間不夠'&&await wide(pg)<=0,'差不多的問題先勾好（320 寬也放得下）：'+await main(pg));await shot(pg,'pbm');
        await pg.click('[data-act="ksRun"][data-i="s0"]');await say(pg,/已把 3 種合成/);let q=await W(pg);ok(J(Object.keys(q).filter(k=>k.startsWith('radio:is:')).map(k=>q[k]))===J(Object.keys(A).filter(k=>k.startsWith('radio:is:')).map(k=>A[k])),'各地點記的一個字都沒動');ok(Object.values(q['radio:cfg'].pg).filter(r=>r.to).length===2,'只記下哪兩種算在哪一種');await undo(pg);ok(J((await W(pg))['radio:cfg'].pg)==='{}','復原');
        /* 自己打名稱 */
        await pg.selectOption('[data-ks="s0"]','new');await sleep(200);await pg.fill('.sheet input','值班臺放不下設備');await pg.click('.sheet [data-r="1"]');await sleep(100);await pg.click('[data-act="ksRun"][data-i="s0"]');await say(pg,/已把 3 種合成「值班臺放不下設備」/);await pg.click('.back');ok((await names()).length===n0-2&&/3 處/.test(await card('值班臺放不下設備').innerText()),'彙整只剩一種、3 處：'+await names());await shot(pg,'pb');
        /* 修改：全部地點在同一頁 */
        await card('值班臺放不下設備').locator('[data-act="pbFix"]').click();ok(/原本：值班桌太小，放不下面板/.test(await main(pg))&&/建議作法（2 種寫法）/.test(await main(pg))&&await wide(pg)<=0,'每一處原本寫的名稱、作法都看得到');await shot(pg,'pbf');
        await pg.fill('.tdy[data-k="f3:u3"] [data-pbd]','桌面只剩 20 公分');await pg.selectOption('.tdy[data-k="f4:u4"] [data-pbt]','ok');await pg.selectOption('[data-pbg2="lv"]','hi');await pg.selectOption('[data-pbg2="ask"]','fund');q=await W(pg);ok(q['radio:is:f3:u3'].d==='桌面只剩 20 公分'&&q['radio:is:f3:u3'].t==='值班桌太小，放不下面板'&&q['radio:is:f4:u4'].st==='ok'&&['f1:u1','f3:u3','f4:u4'].every(k=>q['radio:is:'+k].lv==='hi'&&q['radio:is:'+k].ask==='fund'),'改現場狀況、進度、整組的急迫程度：名稱沒有被改掉');
        await pg.locator('.tdy',{hasText:'全部用這個'}).filter({has:pg.locator('textarea')}).first().locator('[data-act="pbWay"]').click();await say(pg,/處換成同一個建議作法/);q=await W(pg);ok(new Set(['f1:u1','f3:u3','f4:u4'].map(k=>q['radio:is:'+k].do)).size===1,'作法改成一樣');await undo(pg);q=await W(pg);ok(q['radio:is:f4:u4'].do==='桌子換成 L 型'&&q['radio:is:f1:u1'].do==='換大一點的桌子','可以復原');
        /* 改名稱：接著點別的不會落空 */
        await pg.fill('[data-pbn]','值班臺空間不足');await pg.click('.tdy[data-k="f1:u1"] [data-act="pbEdit"]');await pg.waitForFunction(()=>document.querySelector('.back').textContent==='‹ 修改問題');ok(/彙整時算在|值班臺空間不足/.test(await main(pg)),'點進某一處看照片：'+await main(pg));await pg.click('.back');ok(await pg.inputValue('[data-pbn]')==='值班臺空間不足','返回還在這一頁，名稱改好了');
        /* 改成跟選單上的一樣：會先問，然後算在那一種 */
        await pg.fill('[data-pbn]','目前用延長線供電');await pg.press('[data-pbn]','Enter');await sleep(480);ok(/已經有「目前用延長線供電」這個問題/.test(await pg.innerText('.sheet')),'跟別的問題同名：先問');await pg.click('.sheet [data-r="0"]');await sleep(100);ok(await pg.inputValue('[data-pbn]')==='值班臺空間不足','不要：名稱回到原來的');
        await pg.fill('[data-pbn]','接地數值不合格');await pg.press('[data-pbn]','Enter');await say(pg,/接地數值不合格/);ok(await pg.inputValue('[data-pbn]')==='接地數值不合格','改成任何名稱都還在這一頁');await undo(pg);
        /* 拆開 */
        const b0=await pg.$$eval('[data-act="pbSplit"]',e=>e.length);await pg.locator('[data-act="pbSplit"]').first().click();await say(pg,/已拆開/);ok(b0===2&&await pg.$$eval('[data-act="pbSplit"]',e=>e.length)===1,'拆開一種');await pg.click('.back');const N1=await names();ok(N1.length===n0-1,'拆開的自己算一種：'+N1);
        /* 報告、講稿用合併後的名稱 */
        {const w=await download(pg,async()=>{await pg.click('[data-act="pbOut"]');await yes(pg,'docx');});const t=w.buf.toString();ok(t.includes('值班臺空間不足')&&!/own:|undefined/.test(t),'匯出用合併後的名稱')}
        await reopen(pg);await pg.waitForSelector('[data-act="pbGo"]');await pg.click('[data-act="pbGo"]');ok(J(await names())===J(N1),'重開還在');
        /* 備份給另一支手機：合併的也跟著過去 */
        await pg.click('.back');await pg.click('[data-act="settings"]');const bk=await download(pg,()=>pg.click('[data-act="backupAll"]')),c2=await newCtx(browser),p2=await open(c2,URLR);p2.setDefaultTimeout(8000);await p2.click('[data-act="settings"]');await p2.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:bk.buf});await p2.waitForFunction(()=>/匯入/.test(document.querySelector('#toast').textContent));if(await p2.$('.back'))await p2.click('.back');await p2.click('[data-act="pbGo"]');ok(J(await p2.$$eval('.pbg .pbh b',e=>e.map(q=>q.textContent)))===J(N1),'另一支手機匯入後一樣是合好的');await c2.close();await ctx.close()},
      async()=>{/* 匯入的檔案不可信：每一格都藏了標籤和引號，新的幾頁都只能當文字；亂寫的設定不會讓畫面壞掉 */const ctx=await newCtx(browser),pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);const X=n=>`"><img src=x onerror="window.__xss=1">'${n}`,ev=(id,n,k='fixed')=>({id,kind:k,code:X(id),unit:{br:X('b'),grp:X('g'),post:X('p')},sn:X('s'+n),head:X('h'),addr:X('a'+n),sv:{date:'2026-12-10',host:X('桌下'+(n?'方':'')),panel:X('m'+n),who:X('w'+n)},boat:{type:'cab',no:X('n'+n),was:X('z')},note:X('note'),na:{'sv.gnd':X('q'),'sv.ant':'ask',__proto__:{x:1}},created:TU,updated:TU});
        const E={app:'mw-radio',v:3,at:TU,projects:[{id:'p1',name:X('pj'),radio:'f1',photos:['h1'],pt:{h1:X('t')},items:[]}],photos:{h1:IMG},radio:{v:1,stations:[ev('f1',0),ev('f2',1),{...ev('b1',0,'boat')},{...ev('b2',1,'boat')}],cfg:{units:[{br:X('b'),grp:X('g'),post:''}],nd:[X('a')+'|b',{},'f1|f2|f3'],pg:{[X('k')]:{to:X('t'),t:X('x'),u:X('u')},'pwr-ext':{to:'pwr-ext',t:X('name'),u:'2026-12-01T00:00:00.000Z'},'own:a':'壞掉','gnd-box':null}},issues:['f1','f2'].flatMap((sid,i)=>[{id:'u1',sid,v:1,t:X('值班臺太小'+(i?'了':'')),k:'host',d:X('d'+i),do:X('o'+i),own:['d','do'],man:1,created:TU,updated:TU},{id:'u2',sid,v:1,t:X('另一個'),k:X('k'),d:'',do:'',own:[],man:1,created:TU,updated:TU}])}};
        await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(J(E))});await say(pg,/已匯入/);if(await pg.$('.back'))await pg.click('.back');await go(pg);ok(await pg.$$eval('.tdg',e=>e.length)>=1,'一樣找得到重複的');for(const d of await pg.$$('.tdd summary'))await d.click();await pg.click('[data-act="tdJoin"]');ok(await pg.innerText('.title')==='合成一臺','合成一臺');await pg.click('.back');await tab(pg,'gap');await pg.click('[data-act="tdField"][data-p="sv.gnd"]');ok((await pg.$$('.tdr')).length===2,'亂寫的原因當成沒有標');await pg.click('.back');await pg.click('[data-act="tdField"][data-p="sv.feed"]');await pg.selectOption('[data-td="rest"]','none');await say(pg,/已把/);await pg.click('.back');
        await tab(pg,'word');await pg.selectOption('[data-td="w"]','sv.host');await pg.click('[data-act="ksRun"][data-i="s0"]');await yes(pg,2);await say(pg,/已把 1 處/);await tab(pg,'ship');await pg.click('[data-act="tdBoat"]');await pg.click('.tick .ph');await pg.click('[data-act="soTo"]');await sleep(480);ok(await pg.$$eval('[data-bt="s"] option',e=>e.some(q=>q.textContent.includes('<img src=x'))),'船名原樣放在選單裡');await pg.selectOption('[data-bt="s"]','b1');await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>/已把 1 張移到/.test(document.querySelector('.dock').textContent));await home(pg);await pg.click('[data-act="lkOpen"]');ok(await pg.$$eval('.lkc',e=>e.length)===2,'依項目看也只當文字');await pg.selectOption('[data-lk="by"]','say');await home(pg);await pg.click('[data-act="pbGo"]');await pg.click('[data-act="pbMrg"]');await pg.click('[data-act="ksRun"][data-i="s0"]');await say(pg,/已把 \d 種合成/);await pg.click('.back');await pg.locator('.pbg',{hasText:'值班臺太小'}).locator('[data-act="pbFix"]').click();ok((await pg.inputValue('[data-pbn]')).includes('<img src=x'),'問題名稱原樣放在格子裡');await pg.locator('[data-act="pbSplit"]').first().click();await say(pg,/已拆開/);await sleep(300);
        ok(!(await pg.evaluate(()=>window.__xss))&&!(await pg.$('main img[src="x"]')),'只當文字，沒有變成標籤');await ctx.close()}
    ].map(f=>f().catch(e=>ok(false,'第 28 段中斷：'+String(e.stack).split('\n').filter((l,i)=>!i||/e2e\.js/.test(l)).join(' ').slice(0,400)))))}

  /* 29. v35：往右滑＝上一頁、返回停在原來的位置、依項目看、資料不會被另一個分頁蓋掉 */
  if(want(29)){const J=JSON.stringify,TU='2026-12-10T00:00:00.000Z',IMG='data:image/png;base64,'+PNG.toString('base64'),W=async pg=>{await sleep(450);return kv(pg)},ttl=pg=>pg.$eval('.title',e=>e.innerText.split('\n')[0].trim()),top=pg=>pg.evaluate(()=>Math.round(scrollY)),to=async(pg,y)=>{await pg.evaluate(y=>scrollTo(0,y),y);await sleep(80)},tap=async(pg,s)=>{await pg.$eval(s,e=>e.click());await sleep(120)},wide=pg=>pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth),/* 直接按：Playwright 的 click 會先自己捲動頁面，量不出原本捲到哪裡 */bk=pg=>tap(pg,'.back');
    /* 虛構的 24 個地點，每一處三張照片 */
    const NM='乙水,丙港,丁溪,戊灣,己嶺,庚坪,辛崙,壬埔,癸山,子湖,丑原,寅口,卯石,辰樹,巳橋,午潭,未林,申坡,酉岸,戌角,亥塘,金墩,木厝,水頭'.split(','),HO=['值班臺桌下','值班桌下方','機櫃內','','牆面層架上'],
      seed=(n=24)=>{const o={},P=[];for(let i=0;i<n;i++){const id='s'+(i+1);o['radio:st:'+id]={id,kind:'fixed',code:'T-'+String(i+1).padStart(3,'0'),unit:{br:'甲山分署',grp:`第${['八','九','十一'][i%3]}岸巡隊`,post:NM[i]+'安檢所'},sn:i%4?'':'SN'+i,created:TU,updated:TU,sv:{date:'2026-12-10',host:HO[i%5],gnd:i%2?'數值 OK':''}};const L=[0,1,2].map(k=>`${id}_${k}`);P.push({id:'p-'+id,name:'',radio:id,photos:L,pt:{[L[0]]:'host',[L[1]]:'gnd'},items:[]});for(const k of L)o['photo:'+k]=IMG}return {...o,projects:P,settings:{lastBackup:new Date().toISOString()}}},
      start=async(opt={},n)=>{const ctx=await newCtx(browser,{hasTouch:true,isMobile:true,...opt}),pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);await put(pg,seed(n));await reopen(pg);await pg.waitForSelector('.card');return {ctx,pg}},
      card=(pg,id)=>tap(pg,`.card[data-id="${id}"]`),
      /* 真的手指動作：一般的滑鼠事件測不到 */
      swipe=async(pg,x0,y0,x1,y1,{n=8,ms=14,end='touchEnd',hold=0}={})=>{const s=pg.__c||(pg.__c=await pg.context().newCDPSession(pg)),/* 時間自己給：電腦忙的時候送得慢，會被當成慢慢拉 */t0=Date.now(),e=(type,t,x,y)=>s.send('Input.dispatchTouchEvent',{type,timestamp:(t0+t)/1000,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1}]});await e('touchStart',0,x0,y0);for(let i=1;i<=n;i++)await e('touchMove',hold+i*ms,x0+(x1-x0)*i/n,y0+(y1-y0)*i/n);await e(end,hold+n*ms+1);await sleep(220)},
      /* 切到別的 App 或別的分頁 */
      hide=(pg,on)=>pg.evaluate(on=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>on?'hidden':'visible'});document.dispatchEvent(new Event('visibilitychange'))},on),
      png=n=>Array.from({length:n},(_,i)=>({name:`a${i}.png`,mimeType:'image/png',buffer:PNG}));
    await Promise.all([
      async()=>{/* 往右滑 */const {ctx,pg}=await start();await to(pg,900);await card(pg,'s9');const T=await ttl(pg);
        await swipe(pg,180,500,320,506);ok(/無線電大師/.test(await ttl(pg))&&await top(pg)===900,`往右滑：回到清單，停在原來的位置（${await top(pg)}）`);await card(pg,'s9');
        for(const [t,...a] of [['往左滑',300,500,120,500],['往上捲',200,600,206,300],['斜的',150,400,250,480],['慢慢拉一點點就放開',200,500,250,500,{n:12,ms:30}],['中途被系統打斷',150,500,300,500,{end:'touchCancel'}],['按住很久才拖（在選字）',150,500,290,500,{hold:900}]]){await swipe(pg,...a);ok(await ttl(pg)===T,t+'：留在原頁')}
        await swipe(pg,200,500,250,502,{n:3,ms:12});ok(await ttl(pg)!==T,'很快甩一下也算');await card(pg,'s9');
        /* 正在打字就滑走：剛打的要留著 */
        await pg.fill('[data-rs="sn"]','SN-SWIPE');await swipe(pg,60,700,240,700);ok(/無線電大師/.test(await ttl(pg))&&(await W(pg))['radio:st:s9'].sn==='SN-SWIPE','打字打到一半就滑走：剛打的有存');
        /* 有視窗、看照片的時候不換頁 */
        await card(pg,'s9');await tap(pg,'[data-act="stDel"]');await pg.waitForSelector('.sheet');await swipe(pg,100,300,280,300);ok(await pg.$('.sheet')&&await ttl(pg)===T,'有視窗的時候不換頁');await sleep(480);await pg.click('.sheet [data-r="0"]');await stTab(pg,'sv');await tap(pg,'[data-act="stPhoto"]');await pg.waitForSelector('.pe');await sleep(200);await swipe(pg,100,400,260,400);ok(await ttl(pg)===T,'看照片時往右滑是換照片，不是換頁');await pg.click('.pe [data-e="cancel"]');
        /* 一次只退一層 */
        await home(pg);await tap(pg,'[data-act="tdGo"]');await tap(pg,'[data-act="tdTab"][data-v="gap"]');await tap(pg,'[data-act="tdField"]');const L=[await ttl(pg)];for(let i=0;i<2;i++){await swipe(pg,60,420,220,424);L.push(await ttl(pg))}ok(L.join('>')==='查漏填>整理資料>無線電大師','一次只退一層：'+L.join('>'));await swipe(pg,60,420,220,424);ok(/無線電大師/.test(await ttl(pg)),'首頁滑：什麼都不做');
        /* 丈量大師也一樣 */
        const p2=await open(ctx,URL0);await p2.click('[data-act="newProject"]');await p2.click('[data-act="addItem"][data-t="slide"]');await swipe(p2,60,700,240,704);ok(await p2.isVisible('[data-act="addItem"]'),'丈量大師：從項目滑回案場');await swipe(p2,60,700,240,704);ok(await p2.isVisible('[data-act="newProject"]'),'再滑回清單');await ctx.close()},
      async()=>{/* 停在原來的位置 */const {ctx,pg}=await start();await to(pg,1500);await card(pg,'s15');ok(await top(pg)===0,'第一次點進去：從頭看');await stTab(pg,'sv');await to(pg,700);const y=await top(pg);await tap(pg,'[data-act="sort"]');ok(await top(pg)===0&&/戊灣|己嶺|巳橋/.test(await pg.innerText('.title small')),'整理照片寫著是哪一臺：'+await pg.innerText('.title small'));
        await bk(pg);ok(y>300&&await top(pg)===y&&await pg.isVisible('#svrows'),`從整理照片回來：停在原來的位置（${y}）`);await bk(pg);ok(await top(pg)===1500&&/上次看的/.test(await pg.innerText('.card[data-id="s15"]'))&&await pg.$$eval('.card',e=>e.filter(q=>/上次看的/.test(q.textContent)).length)===1,'回到清單：停在原來的位置，標出上次看的那一臺');
        await card(pg,'s15');ok(await top(pg)===y&&await pg.isVisible('#svrows'),'再點進去：回到剛才看的分頁和位置：'+[await top(pg),y,await pg.isVisible('#svrows')]);await bk(pg);await card(pg,'s14');ok(await pg.isVisible('[data-rs="code"]')&&await top(pg)===0,'別臺照樣從設備資料開始');await bk(pg);
        /* 編輯完：存照片、改會勘的一格、刪一臺 */
        await card(pg,'s15');await stTab(pg,'sv');await to(pg,700);await pg.selectOption('[data-svs="sv.panel"]',{index:2});ok(Math.abs(await top(pg)-y)<3,'選完一格：畫面沒有跳');await pg.$eval('[data-svr="gnd"] .ph',e=>e.scrollIntoView({block:'center'}));const y2=await top(pg);await tap(pg,'[data-svr="gnd"] .ph');await pg.waitForSelector('.pe');await sleep(150);await pg.click('.pe [data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});ok(await top(pg)===y2,'看完照片：停在原來的位置');
        await home(pg);await to(pg,1500);await card(pg,'s16');await tap(pg,'[data-act="stDel"]');await kill2(pg);await pg.waitForSelector('.card');ok(Math.abs(await top(pg)-1500)<150&&await pg.$$eval('.card',e=>e.length)===23,'刪掉一臺：清單還在差不多的地方：'+await top(pg));
        /* 複製一臺：看得到新的那一臺；返回不會回到舊的那一頁 */
        await card(pg,'s2');await tap(pg,'[data-act="stCopy"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForFunction(()=>!/丙港/.test(document.querySelector('.title').textContent));await bk(pg);ok(await pg.$('.card[data-id="s2"]'),'複製完返回：直接回清單');
        /* 關掉重開：回到同一頁、同一個位置 */
        await card(pg,'s15');await stTab(pg,'sv');await to(pg,600);await hide(pg,true);await pg.reload();await pg.waitForSelector('#svrows');await sleep(100);ok(/巳橋|T-015/.test(await pg.innerText('.title'))&&Math.abs(await top(pg)-600)<3,'關掉 App 重開：回到同一臺、同一個分頁、同一個位置：'+await top(pg));
        /* 打開看一眼（不到 3 秒）又切走，也要記得 */await hide(pg,true);await pg.reload();await pg.waitForSelector('#svrows');await sleep(100);ok(Math.abs(await top(pg)-600)<3,'剛打開就切走，再打開：還是同一個位置：'+await top(pg));await bk(pg);ok(await pg.isVisible('[data-act="logo"]'),'再按返回：回清單');await ctx.close()},
      async()=>{/* 依項目看 */const {ctx,pg}=await start();const n=(s,g=pg)=>g.$$eval(s,e=>e.length);await tap(pg,'[data-act="lkOpen"]');const D=seed(),X=Array.from({length:24},(_,i)=>D['radio:st:s'+(i+1)]);
        const C=await pg.$$eval('.lkc',e=>e.map(q=>[q.dataset.id,q.querySelector('.lkh').innerText,(q.querySelector('.lkf span')||{}).textContent||'',q.querySelectorAll('.ph').length]));ok(C.length===24&&C.every(([id,h,t,p])=>{const x=X.find(q=>q.id===id);return h.includes(x.unit.post)&&h.includes(x.unit.grp)&&h.includes(x.code)&&t===x.sv.host&&p===1}),'主機：每一個地點的單位、編號、寫法、照片都在一頁：'+J(C[0]));ok(await wide(pg)<=0&&/19 臺有寫（4 種寫法），照片 24 張/.test(await pg.innerText('main .note')),'上面寫總共幾臺、幾種寫法：'+await pg.innerText('main .note'));
        ok(await pg.$$eval('.lkp img',e=>e.filter(q=>!q.getAttribute('src')).length)>0,'離畫面遠的照片先不讀');await to(pg,1e6);await pg.waitForFunction(()=>[...document.querySelectorAll('.lkp img')].filter(e=>{const r=e.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0}).every(e=>e.naturalWidth));ok(!(await pg.$eval('.lkp img',e=>e.getAttribute('src'))),'捲到最下面：看得到的有讀，遠的放掉');
        /* 一樣的寫法放一起、只看文字、換一項 */
        await pg.selectOption('[data-lk="by"]','say');ok((await pg.$$eval('main h2',e=>e.map(q=>q.textContent).join('|')))==='值班臺桌下（5 處）|值班桌下方（5 處）|機櫃內（5 處）|牆面層架上（4 處）|還沒寫（5 處）','一樣的寫法放一起：'+await pg.$$eval('main h2',e=>e.map(q=>q.textContent).join('|')));await pg.selectOption('[data-lk="by"]','text');ok(!(await n('.lkp')),'只看文字');await pg.selectOption('[data-lk="by"]','at');await pg.selectOption('[data-lk="k"]','panel');ok(await n('.lkc')===0&&/還沒寫、也沒有照片的（24）/.test(await pg.innerText('main')),'沒寫、也沒照片的收在一起，不會少列');await pg.selectOption('[data-lk="k"]','host');
        /* 點地點 → 那一臺的那一項；返回還在原來的位置 */
        await to(pg,1500);const y=await top(pg);await tap(pg,'.lkc[data-id="s12"] .lkh');ok(await pg.$eval('[data-svr="host"]',e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.top<innerHeight})&&/依項目看/.test(await pg.innerText('.back')),'點地點：到那一臺的主機那一列');await bk(pg);ok(await top(pg)===y,`返回：停在原來的位置（${y}）`);
        /* 直接改、復原、看照片 */
        await pg.selectOption('.lkc[data-id="s12"] [data-lkf="sv.host"]','__own');await sleep(480);await pg.fill('.sheet input','櫃檯後方');await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('[data-act="tdUndo"]');ok((await W(pg))['radio:st:s12'].sv.host==='櫃檯後方'&&/櫃檯後方/.test(await pg.innerText('.lkc[data-id="s12"]'))&&Math.abs(await top(pg)-y)<3,'直接改一格：存進去了，畫面沒有跳');await tap(pg,'[data-act="tdUndo"]');ok((await W(pg))['radio:st:s12'].sv.host==='值班桌下方','可以復原');
        await tap(pg,'.lkc[data-id="s12"] .ph');await pg.waitForSelector('.pe');await sleep(200);const c=await pg.innerText('.pe-info b');await pg.click('.pe [data-e="next"]');await sleep(150);const c2=await pg.innerText('.pe-info b');ok(/寅口/.test(c)&&/安檢所/.test(c2)&&c!==c2,'看照片：寫著是哪一個地點，下一張是下一個地點：'+[c,c2]);await pg.click('.pe [data-e="cancel"]');
        /* 四種設備、窄手機 */
        await pg.setViewportSize({width:320,height:568});await put(pg,{'radio:st:c1':{id:'c1',kind:'car',code:'T-V01',unit:{br:'甲山分署',grp:'第八岸巡隊',post:''},car:{type:'suv',plate:'KAA-0001',host:'副駕駛座椅下'},created:TU,updated:TU}});await reopen(pg);await tap(pg,'[data-act="lkOpen"]');await pg.selectOption('[data-lk="kind"]','car');ok(await n('.lkc')===1&&/KAA-0001/.test(await pg.innerText('.lkc'))&&/副駕駛座椅下/.test(await pg.innerText('.lkc'))&&await wide(pg)<=0,'車裝臺也可以，320 寬放得下');await ctx.close()},
      async()=>{/* 會勘清單的選單：iPhone 的選單只有一行、長的會硬切，所以字另外寫。寫的要跟選到的一樣，再長也要整句看得到 */const {ctx,pg}=await start({viewport:{width:320,height:568}},3),LONG='值班臺旁地面，靠牆那一側，四周留散熱空間，旁邊有飲水機要先移開',u={br:'甲山分署',grp:'第八岸巡隊',post:''},D=seed(3),mob=(id,kind,o)=>({id,kind,code:id,unit:u,[kind]:o,created:TU,updated:TU});
        await put(pg,{'radio:st:s1':{...D['radio:st:s1'],sv:{...D['radio:st:s1'].sv,host:LONG},fdr:{type:'400',len:24},na:{'sv.bat':'ask'}},'radio:st:c1':mob('c1','car',{type:'suv',host:LONG}),'radio:st:b1':mob('b1','boat',{type:'cab'})});await reopen(pg);
        for(const [k,id] of [['fixed','s1'],['car','c1'],['boat','b1']]){await tap(pg,`[data-act="homeMode"][data-m="${k}"]`);await card(pg,id);await stTab(pg,'sv');const r=await pg.$$eval('.svf',E=>E.map(e=>{const s=e.querySelector('select'),t=e.querySelector('span'),o=s.options[s.selectedIndex].text,b=t.getBoundingClientRect(),c=e.getBoundingClientRect();return [t.textContent,o===t.textContent||o.startsWith(t.textContent+'（'),b.right<=c.right-20&&b.bottom<=c.bottom&&b.top>=c.top&&c.height>=44]}));
          const L=r.filter(q=>!q[1]||!q[2]);ok(r.length>5&&!L.length&&(k==='boat'||r.some(q=>q[0]===LONG))&&await wide(pg)<=0,`${k}：選單的字整句看得到（${r.length} 格）：`+J(L.slice(0,2)));
          if(k==='fixed'){ok(r.some(q=>q[0]==='沒有資訊')&&r.some(q=>q[0]==='長 24 m'),'空著的原因、有單位的也看得到');await pg.selectOption('[data-svs="sv.panel"]','__own');ok(await pg.$eval('[data-svr="panel"] .svf span',e=>e.textContent)==='✏️ 自己打…'&&await pg.isVisible('[data-svr="panel"] [data-rs]'),'選「自己打」：下面多一格可以打');await pg.fill('[data-svr="panel"] [data-rs]','櫃檯右邊');await stTab(pg,'info');await stTab(pg,'sv');ok(await pg.$eval('[data-svr="panel"] .svf span',e=>e.textContent)==='櫃檯右邊','自己打的寫在選單上')}
          await home(pg)}await ctx.close()},
      async()=>{/* 照片標註畫到一半，App 在背景被 iPhone 收掉：再打開要接著畫，不可以不見（v34 以前會） */const {ctx,pg}=await start({},4),PH='s1_0',PH2='s2_0';for(const k of [PH,PH2])await put(pg,{['photo:'+k]:'data:image/png;base64,'+photoPNG(800,600).toString('base64')});await reopen(pg);
        const draw=async(x0,x1)=>{await pg.click('.pe-tools [data-v="arrow"]');const r=await peRect(pg);await pg.mouse.move(r[0]+r[2]*x0,r[1]+r[3]*.4);await pg.mouse.down();await pg.mouse.move(r[0]+r[2]*x1,r[1]+r[3]*.6,{steps:3});await pg.mouse.up();if(await pg.$('.pe [data-e="desel"]'))await pg.click('.pe [data-e="desel"]');if(await pg.$('.pe-tools [data-v="arrow"].on'))await pg.click('.pe-tools [data-v="arrow"]')},
          kill=async()=>{await hide(pg,true);await pg.reload();await pg.waitForSelector('main')},marks=async k=>{const r=(await kv(pg))['pe:'+k];return r?r.m.length:0},back1=()=>pg.waitForSelector('.pe',{timeout:3000}).then(()=>peReady(pg)).then(()=>true,()=>false);
        await card(pg,'s1');await stTab(pg,'sv');await tap(pg,`img[data-pid="${PH}"]`);await peReady(pg);await draw(.2,.7);await kill();ok(await back1()&&/標註/.test(await pg.textContent('#toast'))&&await marks(PH)===0,'畫到一半被收掉：再打開還在同一張，標註都在、還沒存：'+await pg.textContent('#toast'));
        await draw(.3,.8);await pg.click('.pe [data-e="undo"]');await pg.click('.pe [data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});ok(await marks(PH)===1&&await ttl(pg)==='乙水安檢所','接著畫、復原、按完成：存進去，回到原來那一臺');
        await kill();await sleep(600);ok(!await pg.$('.pe'),'存好了：再打開不會又跳出來');
        /* 好幾個地點的照片接在一起看（依項目看）：每一張畫的都要在，包括還沒滑到的 */
        await home(pg);await tap(pg,'[data-act="lkOpen"]');await tap(pg,'.lkc[data-id="s1"] .ph');await peReady(pg);await draw(.2,.5);for(let i=0;i<12&&!/丙港/.test(await pg.innerText('.pe-info b'));i++){await pg.click('.pe [data-e="next"]');await peReady(pg)}await draw(.4,.9);await kill();ok(await back1()&&/丙港/.test(await pg.innerText('.pe-info')),'兩個地點都畫到一半：打開的是最後看的那一張');await pg.click('.pe [data-e="done"]');await pg.waitForSelector('.pe',{state:'detached'});ok(await marks(PH)===2&&await marks(PH2)===1,'按完成：兩個地點的都存進去');
        await tap(pg,'.lkc[data-id="s2"] .ph');await peReady(pg);await draw(.1,.3);await kill();ok(await back1(),'再畫一次');await hide(pg,true);await hide(pg,false);await pg.click('.pe [data-e="cancel"]');await sleep(480);await pg.click('.sheet [data-r="1"]');await pg.waitForSelector('.pe',{state:'detached'});
        /* 放棄之後在用的時候當掉，沒有機會再記一次 */await pg.evaluate(()=>{Storage.prototype.setItem=Storage.prototype.removeItem=()=>{}});await pg.reload();await pg.waitForSelector('main');await sleep(600);ok(!await pg.$('.pe')&&await marks(PH2)===1,'選「放棄」就真的放棄');await ctx.close()},
      async()=>{/* 兩個分頁：舊的那一頁切到背景，不可以把另一頁剛加的照片蓋掉（v34 以前會） */const {ctx,pg:a}=await start({},4);const cnt=async()=>(await kv(a)).projects.find(p=>p.radio==='s1').photos.length;await card(a,'s2');const b=await open(ctx,URLR);b.setDefaultTimeout(8000);await hide(a,true);await home(b);await card(b,'s1');await b.setInputFiles('.barcam input',png(3));await b.waitForSelector('.tick .ph');await b.waitForFunction(()=>!document.querySelector('#busy.on'));await sleep(450);const n=await cnt();await hide(b,true);await hide(a,false);await sleep(900);await hide(a,true);await sleep(450);ok(n===6&&await cnt()===6,`另一個分頁加的照片還在：${n} → ${await cnt()}`);
        await hide(a,false);await a.waitForSelector('main');await sleep(300);ok(/丙港/.test(await ttl(a))&&/在另一個分頁改過資料，這一頁已經重新讀取/.test(await a.textContent('#toast')),'舊的那一頁自己重新讀，還在原來那一臺：'+await a.textContent('#toast'));await a.click('.back');await card(a,'s1');await stTab(a,'sv');await a.waitForFunction(()=>/照片/.test(document.querySelector('main').innerText));await setField(a,'[data-st="note"],[data-rs="sv.note"],textarea','甲');await sleep(450);ok(await cnt()===6,'在舊的那一頁繼續改：照片都還在');
        /* 兩頁都看得到（平板分割畫面）：比較舊的那一頁不可以存，重新讀了再說 */
        await hide(b,false);await sleep(900);await b.waitForSelector('main');await home(b);await card(b,'s3');await home(a);await card(a,'s4');await setField(a,'[data-rs="sn"]','AAA');await sleep(500);await setField(b,'[data-rs="sn"]','BBB');await sleep(1500);await b.waitForSelector('main');let q=await kv(a);ok(q['radio:st:s4'].sn==='AAA'&&q['radio:st:s3'].sn!=='BBB'&&/剛才最後那一下.*沒有存到，請再做一次/.test(await b.textContent('#toast')),'另一頁剛存過：這一頁不蓋過去，說清楚最後一下要再做一次：'+await b.textContent('#toast'));await setField(b,'[data-rs="sn"]','BBB');await sleep(500);q=await kv(a);ok(q['radio:st:s4'].sn==='AAA'&&q['radio:st:s3'].sn==='BBB','再做一次：兩邊都在');
        /* 放在背景的那一頁被 iPhone 收掉，沒有機會再記一次：回來時看自己記的，不可以跑到另一頁在看的地方 */
        await hide(a,true);await home(b);await card(b,'s1');await a.evaluate(()=>{Storage.prototype.setItem=()=>{}});await a.reload();await a.waitForSelector('.back');ok(/戊灣/.test(await ttl(a)),'背景那一頁被收掉再打開：還在自己那一臺：'+await ttl(a));await ctx.close()},
      async()=>{/* 打開時讀不到：不可以當成沒有資料、再把空的存回去（v34 以前會） */const {ctx,pg}=await start({},4);const b=await ctx.newPage();b.setDefaultTimeout(8000);await b.addInitScript(()=>{for(const f of ['get','openCursor']){const o=IDBObjectStore.prototype[f];IDBObjectStore.prototype[f]=function(k,...a){if(!sessionStorage.ok&&k==='projects')throw new Error('read');return o.call(this,k,...a)}}});
        await b.goto(URLR);await b.waitForSelector('[data-act="again"]');ok(/暫時讀不到手機裡的資料，App 沒有刪除任何東西/.test(await b.innerText('main')),'讀不到就說讀不到');await hide(b,true);await sleep(500);ok((await kv(pg)).projects.length===4,'切到背景：手機裡的清單沒有被清空');await hide(b,false);await b.evaluate(()=>{sessionStorage.ok='1'});await b.click('[data-act="again"]');await b.waitForSelector('.card,.back');await home(b);ok((await b.$$('.card')).length===4,'再試一次就好了');
        /* 整個資料庫打不開也一樣：以前在這支手機存過，就不可以給一個空的 App */await b.waitForFunction(()=>localStorage.mr_at);const e=await ctx.newPage();await e.addInitScript(()=>{const o=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){if(sessionStorage.ok)return o.apply(this,a);const q={};setTimeout(()=>q.onerror&&q.onerror(),5);return q}});await e.goto(URLR);await e.waitForSelector('main');
        ok(await e.$('[data-act="again"]')&&/暫時讀不到手機裡的資料/.test(await e.innerText('main'))&&/不要清除/.test(await e.innerText('main')),'資料庫打不開：說讀不到，不是給一個空的清單');await e.evaluate(()=>{sessionStorage.ok='1'});if(await e.$('[data-act="again"]'))await e.click('[data-act="again"]');else await e.reload();await e.waitForSelector('.card,.back');await home(e);ok((await e.$$('.card')).length===4,'打得開之後資料都在');
        /* 本來就不能存東西的瀏覽器：照舊可以用，寫清楚不會留著 */const c3=await newCtx(browser),f=await c3.newPage();await f.addInitScript(()=>{IDBFactory.prototype.open=function(){const q={};setTimeout(()=>q.onerror&&q.onerror(),5);return q}});await f.goto(URLR);for(let i=0;i<2;i++){await f.waitForSelector('main');ok(/無法儲存資料/.test(await f.innerText('main')),'不能存東西的瀏覽器：照舊可以用（第 '+(i+1)+' 次打開）');await sleep(3300);await f.reload()}await c3.close();await ctx.close()},
      async()=>{/* 資料庫自己斷線（iPhone 放在背景久了會發生）：之後改的還要存得進去（v34 以前每次都失敗） */const ctx=await newCtx(browser);await ctx.addInitScript(()=>{const o=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(...a){window.__db=this;return o.apply(this,a)}});const pg=await open(ctx,URLR);pg.setDefaultTimeout(8000);await put(pg,seed(3));await reopen(pg);await card(pg,'s1');const cut=()=>pg.evaluate(()=>{const d=window.__db;d.close();d.dispatchEvent(new Event('close'))});await cut();await setField(pg,'[data-rs="sn"]','斷線後');await sleep(900);ok((await kv(pg))['radio:st:s1'].sn==='斷線後','斷線之後改的字有存進去');await cut();await stTab(pg,'sv');await pg.waitForFunction(()=>[...document.querySelectorAll('.ph img')].some(e=>e.naturalWidth));ok(true,'斷線之後照片讀得到');await cut();await pg.setInputFiles('.barcam input',png(2));await pg.waitForSelector('.tick .ph');await sleep(500);ok((await kv(pg)).projects.find(p=>p.radio==='s1').photos.length===5,'斷線之後加的照片也在');await ctx.close()}
    ].map(f=>f().catch(e=>ok(false,'第 29 段中斷：'+String(e.stack).split('\n').filter((l,i)=>!i||/e2e\.js/.test(l)).join(' ').slice(0,400)))))}

  ok(!errs.length,'沒有任何 JS 錯誤或對話框：'+errs.slice(0,3).join(' | '));
  await browser.close();server.close();
  console.log(`${fail?'✗':'✓'} 瀏覽器測試：通過 ${pass}、失敗 ${fail}`);process.exit(fail?1:0);
}
main().catch(e=>{console.error('✗ 測試程式出錯：',e);process.exit(1)});
