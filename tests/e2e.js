#!/usr/bin/env node
/* 丈量大師 瀏覽器測試（Playwright）：舊資料相容與退版、開庫被擋、無線電固定臺設備清冊、備份還原、門窗回歸。
 * 用法：node tests/e2e.js
 *   需要 playwright（require('playwright') 找得到）與 Chromium；git 找得到 v8（49ce210）時才跑退版測試。
 *   環境變數：JSPDF=jspdf.umd.min.js 的本機路徑（沒給就跳過 PDF 測試，因為 CDN 可能連不到）
 *            SHOTS=資料夾（給了就存 iPhone 尺寸截圖，淺色＋深色）
 *            OLD_REF=舊版 commit（預設 49ce210，v8：加入無線電模組前的最後一版）
 * 為什麼自己起伺服器：要能在同一個網址切換「新版／舊版」HTML，才測得到退版後舊資料還在。 */
'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),os=require('os'),{execFileSync}=require('child_process');
const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'..');
const OLD_REF=process.env.OLD_REF||'49ce210',JSPDF=process.env.JSPDF||'',SHOTS=process.env.SHOTS||'';
let pass=0,fail=0;const ok=(c,msg)=>{if(c)pass++;else{fail++;console.error('✗ '+msg)}};
const skip=msg=>console.log('－ 略過：'+msg);

/* 靜態伺服器：oldHtml 有值時 / 與 /index.html 回舊版，其餘檔案照舊 */
let oldHtml=null;
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.json':'application/json'};
const server=http.createServer((req,res)=>{let u=decodeURIComponent(new URL(req.url,'http://x').pathname);if(u==='/')u='/index.html';
  if(oldHtml&&u==='/index.html'){res.writeHead(200,{'content-type':MIME['.html'],'cache-control':'no-store'});return res.end(oldHtml)}
  const f=path.join(ROOT,path.normalize(u).replace(/^(\.\.[/\\])+/,''));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(res)});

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
/* 直接讀 IndexedDB 的 kv（主程式包在 IIFE 裡拿不到變數；存檔有 350 ms 延遲，讀之前先等） */
const kv=(pg,prefix='')=>pg.evaluate(p=>new Promise((res,rej)=>{const r=indexedDB.open('mw-measure',1);r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{const db=r.result,out={},q=db.transaction('kv').objectStore('kv').openCursor();q.onsuccess=()=>{const c=q.result;if(c){if(String(c.key).startsWith(p))out[c.key]=c.value;c.continue()}else{db.close();res(out)}}}}),prefix);
async function download(pg,click){const [d]=await Promise.all([pg.waitForEvent('download'),click()]);return {name:d.suggestedFilename(),buf:fs.readFileSync(await d.path())}}
/* 改欄位並觸發 change（模擬離開欄位） */
async function setField(pg,sel,v){await pg.fill(sel,String(v));await pg.$eval(sel,e=>e.dispatchEvent(new Event('change',{bubbles:true})))}
/* 固定臺入口藏在標題：2.5 秒內連點 5 下才打開／關閉 */
async function radioOn(pg){for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');await pg.waitForSelector('[data-act="homeMode"]')}
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQKADxFP8F5DU6vAAAAAElFTkSuQmCC','base64');

async function main(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));/* 用 localhost：App 只在 https 或 localhost 才當成可安裝的 PWA（才會顯示「請從主畫面開啟」） */
  const URL0=`http://localhost:${server.address().port}/`;
  /* 系統沒設 UTF-8 語系時，Chromium 會把中文下載檔名換成 "download"，檢查不到檔名 */
  const browser=await chromium.launch({env:{...process.env,LANG:process.env.LANG||'C.UTF-8'}});
  let old=null;try{old=execFileSync('git',['show',OLD_REF+':index.html'],{cwd:ROOT,maxBuffer:64<<20}).toString()}catch(e){}

  // ===== 1. 舊資料相容與退版 =====
  if(!old)skip(`找不到舊版 ${OLD_REF}（沒有 git 或歷史不完整），不跑相容與退版測試`);else{
    const ctx=await newCtx(browser);oldHtml=old;let pg=await open(ctx,URL0);
    await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','王先生');await pg.setInputFiles('#photoIn',{name:'a.png',mimeType:'image/png',buffer:PNG});
    await pg.waitForSelector('.ph img');await pg.click('[data-act="addItem"][data-t="slide"]');await sleep(600);
    const before=await kv(pg);ok(before.projects&&before.projects.length===1&&Object.keys(before).some(k=>k.startsWith('photo:')),'舊版建立了案場與照片');
    oldHtml=null;await pg.reload();await pg.waitForSelector('main');await sleep(300);
    ok(await pg.isVisible('text=王先生'),'新版開舊資料：案場還在');
    const after=await kv(pg);
    ok(JSON.stringify(after.projects)===JSON.stringify(before.projects),'新版開舊資料：projects 一個字都沒變');
    ok(Object.keys(before).filter(k=>k.startsWith('photo:')).every(k=>after[k]===before[k]),'新版開舊資料：照片完全一樣');
    ok(Object.keys(before.settings||{}).every(k=>JSON.stringify(after.settings&&after.settings[k])===JSON.stringify(before.settings[k])),'新版開舊資料：原有設定不變');
    await radioOn(pg);await pg.click('[data-act="newStation"]');await sleep(600);
    ok(Object.keys(await kv(pg,'radio:st:')).length===1,'新版建立一臺固定臺');
    oldHtml=old;await pg.reload();await pg.waitForSelector('main');await sleep(300);
    ok(await pg.isVisible('text=王先生')&&!(await pg.isVisible('text=這個瀏覽器無法儲存資料')),'退回舊版：門窗資料照常、資料庫正常開啟');
    await pg.click('[data-act="openProject"]');await pg.fill('[data-pf="name"]','王先生（退版後改）');await sleep(600);
    ok(Object.keys(await kv(pg,'radio:st:')).length===1,'退回舊版並存檔：固定臺資料沒被刪');
    oldHtml=null;await pg.reload();await pg.waitForSelector('main');
    ok(await pg.isVisible('[data-act="openStation"]'),'再回新版：固定臺還在');
    await ctx.close()}

  // ===== 2. 開庫被擋：等不到就改用記憶體，之後就算開好也不接上（不可用空資料蓋掉真資料） =====
  {const ctx=await newCtx(browser);let pg=await open(ctx,URL0);await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','真資料');await sleep(600);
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
  {const ctx=await newCtx(browser);let pg=await open(ctx,URL0);
    await radioOn(pg);
    ok(await pg.isVisible('text=請從主畫面開啟'),'用瀏覽器分頁開：顯示加入主畫面警告');
    ok(await pg.isVisible('text=還沒有固定臺'),'空清單說明');
    await pg.click('[data-act="newStation"]');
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
    await pg.click('[data-act="home"]');ok(await pg.isVisible('h2:has-text("甲分署 › 一隊")'),'清單依分署 › 岸巡隊分組');
    await pg.click('[data-act="newStation"]');ok(await pg.inputValue('[data-rs="code"]')==='APX6500-002'&&await pg.inputValue('[data-rs="unit.post"]')==='A安檢所','第二臺：編號 +1、沿用上一臺的單位');
    await setField(pg,'[data-rs="code"]','ａｐｘ6500－001');ok(/已經有了/.test(await toast(pg))&&await pg.inputValue('[data-rs="code"]')==='APX6500-002','重複編號（全形小寫也算）被擋下並還原');
    await setField(pg,'[data-rs="code"]','');ok(/不能空白/.test(await toast(pg)),'編號不能空白');
    await setField(pg,'[data-rs="sn"]','sn-001');ok(/序號和「APX6500-001」相同/.test(await toast(pg)),'序號重複只提醒');
    await setField(pg,'[data-rs="code"]','<img src=x onerror=alert(1)>');await sleep(600);await pg.click('[data-act="home"]');
    ok(await pg.isVisible('text=<img src=x onerror=alert(1)>'),'特殊字元原樣顯示、不會被當成程式執行');
    for(let i=0;i<3;i++){await pg.click('[data-act="newStation"]');await pg.click('[data-act="home"]')}
    await pg.fill('#rq','apx6500-001');ok(await pg.$$eval('[data-act="openStation"]',e=>e.length)===1,'搜尋設備編號（不分大小寫）');
    await pg.fill('#rq','sn-001');ok(await pg.$$eval('[data-act="openStation"]',e=>e.length)===2,'搜尋主機序號');await pg.fill('#rq','');
    await sleep(600);await pg.reload();await pg.waitForSelector('main');ok(await pg.$$eval('[data-act="openStation"]',e=>e.length)===5,'重開 App 後設備都還在、停在固定臺首頁');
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
    // 刪除設備：要輸入編號
    await pg.click('[data-act="home"]');await pg.click('[data-act="openStation"]:has-text("APX6500-001")');await pg.click('[data-act="stDel"]');
    await pg.fill('#askIn','APX6500-999');await pg.click('.sheet [data-r="1"]');ok(/不符/.test(await toast(pg))&&await pg.isVisible('.sheet'),'編號打錯不能刪');
    ok(await pg.$eval('#askIn',e=>!/\d/.test(e.placeholder)),'刪除確認框的提示字不像已經填好的編號');await pg.fill('#askIn','');await pg.click('.sheet [data-r="1"]');ok(/還沒輸入/.test(await toast(pg))&&await pg.isVisible('.sheet'),'沒輸入就按刪除：說明要先輸入什麼');
    await pg.fill('#askIn','apx6500-001');await pg.click('.sheet [data-r="1"]');await sleep(300);
    ok(Object.values(await kv(pg,'radio:st:')).length===4&&!(await pg.isVisible('[data-act="openStation"]:has-text("APX6500-001")')),'輸入編號後刪除，資料庫也刪掉');
    await pg.click('[data-act="newStation"]');const c5=await pg.inputValue('[data-rs="code"]');await setField(pg,'[data-rs="unit.post"]','C安檢所');await sleep(400);
    await pg.click('[data-act="stDel"]');await pg.fill('#askIn',c5);await pg.click('.sheet [data-r="1"]');await sleep(300);
    await pg.click('[data-act="units"]');ok(await pg.isVisible('text=甲分署 › 一隊 › C安檢所・0 臺'),'刪掉某單位的最後一臺：單位仍留在清單');await pg.click('[data-act="home"]');
    if(SHOTS){fs.mkdirSync(SHOTS,{recursive:true});for(const cs of ['light','dark']){const c2=await newCtx(browser,{colorScheme:cs});const p=await c2.newPage();await p.goto(URL0);
      await p.evaluate(d=>new Promise(r=>{const q=indexedDB.open('mw-measure',1);q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');for(const [k,v] of d)tx.objectStore('kv').put(v,k);tx.oncomplete=r}}),Object.entries(await kv(pg)));
      await p.reload();await p.waitForSelector('main');await p.screenshot({path:path.join(SHOTS,`radio-home-${cs}.png`),fullPage:true});
      await p.click('[data-act="openStation"]');await p.click('summary:has-text("電源供應器")');await p.screenshot({path:path.join(SHOTS,`station-${cs}.png`),fullPage:true});
      await p.click('[data-act="home"]');await p.click('[data-act="units"]');await p.screenshot({path:path.join(SHOTS,`units-${cs}.png`),fullPage:true});await c2.close()}}
    // ===== 4. 備份還原（v3 含固定臺）=====
    await pg.click('[data-act="settings"]');ok(await pg.isVisible('text=4 臺固定臺'),'設定頁顯示固定臺數量');
    const bk=await download(pg,()=>pg.click('main [data-act="backupAll"]'));const B=JSON.parse(bk.buf.toString());
    ok(/全部備份/.test(bk.name)&&B.app==='mw-measure'&&B.v===3&&B.radio.stations.length===4&&B.radio.cfg.units.length>=1&&Array.isArray(B.projects),'全部備份含固定臺（v3）');
    await pg.evaluate(()=>new Promise(r=>{const q=indexedDB.open('mw-measure',1);q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').clear();tx.oncomplete=()=>{q.result.close();r()}}}));
    await pg.reload();await pg.waitForSelector('main');await radioOn(pg);ok(await pg.isVisible('text=還沒有固定臺'),'清空後沒有設備');
    await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:bk.buf});await sleep(300);
    ok(/固定臺新增 4、更新 0 臺/.test(await toast(pg)),'還原：固定臺 4 臺');
    const back=await kv(pg,'radio:');ok(Object.keys(back).filter(k=>k.startsWith('radio:st:')).length===4&&JSON.stringify(B.radio.stations.map(x=>x.id).sort())===JSON.stringify(Object.values(back).filter(x=>x.code).map(x=>x.id).sort()),'還原後設備逐筆一致');
    await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'b.json',mimeType:'application/json',buffer:bk.buf});await sleep(300);
    ok(/新增 0、更新 0 臺，4 臺手機上的比較新/.test(await toast(pg)),'同一份再匯入：不重複、不覆蓋');
    const evil={app:'mw-measure',v:3,projects:[],radio:{stations:[{id:'"><script>',code:'</b><img src=x onerror=alert(2)>',bat:{vNom:'1e999'},freqs:'x'},{id:'ok1',code:'APX6500-002'}],cfg:{units:[{br:'<svg onload=alert(3)>'}]}}};
    await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'e.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(evil))});await sleep(300);
    ok(/固定臺新增 2、更新 0 臺。⚠ 1 臺的設備編號和手機上的重複/.test(await toast(pg)),'惡意備份：清洗後匯入，並回報編號重複：'+await toast(pg));
    const ev=Object.values(await kv(pg,'radio:st:')).find(x=>/onerror/.test(x.code));
    ok(ev&&/^[A-Za-z0-9_-]{1,40}$/.test(ev.id)&&ev.bat.vNom===null&&Array.isArray(ev.freqs)&&!ev.freqs.length,'惡意備份：不合法的 id 換掉、超大數字與錯誤格式清成空白');
    await pg.click('[data-act="units"]');ok(await pg.isVisible('text=<svg onload=alert(3)>'),'惡意單位名稱在單位清單原樣顯示、不執行');await pg.click('[data-act="home"]');
    await sleep(200);ok(await pg.isVisible('text=編號重複'),'匯入完回到固定臺首頁，清單標出重複編號');
    const v2={app:'mw-measure',v:2,projects:[{id:'p_old',name:'舊備份案場',items:[]}]};
    await pg.click('[data-act="settings"]');await pg.setInputFiles('#importIn',{name:'v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(v2))});await sleep(300);
    ok(/新增 1 個/.test(await toast(pg))&&!/固定臺/.test(await toast(pg)),'舊格式（v2）備份照常匯入');
    await ctx.close()}

  // ===== 5. 門窗回歸 =====
  {const ctx=await newCtx(browser);const pg=await open(ctx,URL0);
    ok(!(await pg.$('[data-act="homeMode"]'))&&await pg.isVisible('[data-act="newProject"]'),'預設只有門窗案場、看不到固定臺分頁');
    await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','李小姐');await pg.click('[data-act="addItem"][data-t="slide"]');
    await setField(pg,'[data-f="W"]','200');await setField(pg,'[data-f="H"]','150');await pg.click('[data-act="toProject"]');
    ok(await pg.isVisible('.tot b:has-text("32.7")'),'橫拉窗 200×150 cm = 32.7 才');
    const csv=await download(pg,()=>pg.click('[data-act="csv"]'));ok(/橫拉窗/.test(csv.buf.toString())&&/2000|200/.test(csv.buf.toString()),'CSV 匯出含項目');
    if(JSPDF){const pdf=await download(pg,()=>pg.click('[data-act="pdf"]'));ok(pdf.buf.slice(0,5).toString()==='%PDF-'&&pdf.buf.length>20000,'PDF 匯出')}else skip('沒有設定 JSPDF，不測 PDF');
    const one=await download(pg,()=>pg.click('[data-act="backupOne"]'));const O=JSON.parse(one.buf.toString());
    ok(O.projects.length===1&&O.radio===undefined&&O.settings===undefined&&/李小姐/.test(one.name),'單一案場備份不含固定臺與設定');
    await pg.click('[data-act="home"]');await radioOn(pg);await pg.click('[data-act="homeMode"][data-m="proj"]');
    ok(await pg.isVisible('text=李小姐'),'切換首頁後案場還在');
    await ctx.close()}

  // ===== 6. 固定臺會勘：隱藏入口、會勘照片、掃描場景檔匯入、配線與材料、刪除連動 =====
  {const ctx=await newCtx(browser);const pg=await open(ctx,URL0);
    ok(!(await pg.$('[data-act="homeMode"]')),'預設看不到固定臺');
    for(let i=0;i<4;i++)await pg.click('[data-act="logo"]');ok(!(await pg.$('[data-act="homeMode"]')),'點 4 下不會打開');
    await pg.click('[data-act="logo"]');await pg.waitForSelector('[data-act="newStation"]');ok(/已開啟/.test(await toast(pg)),'點第 5 下打開，直接到固定臺首頁');
    await pg.click('[data-act="newStation"]');ok(await pg.isVisible('text=會勘（安裝規劃）')&&await pg.isVisible('[data-act="svPlan"]'),'固定臺頁有會勘區');
    await pg.setInputFiles('#stPhotoIn',{name:'s.png',mimeType:'image/png',buffer:PNG});await pg.waitForSelector('[data-act="stPhoto"] img[src^="data:image"]');
    await sleep(600);let D=await kv(pg);const sid=Object.values(D).find(x=>x&&x.code==='APX6500-001').id,sp=(D.projects||[]).find(p=>p.radio===sid);
    ok(sp&&sp.photos.length===1&&D['photo:'+sp.photos[0]],'會勘照片存在連結的會勘案場裡');
    await setField(pg,'[data-rs="sv.floors"]','4');await setField(pg,'[data-rs="sv.fh"]','3.2');ok(await pg.isVisible('text=12.8 m'),'樓層數 × 樓高 → 饋線垂直段 12.8 m');
    await setField(pg,'[data-rs="sv.host"]','二樓值班臺旁');await sleep(600);ok(Object.values(await kv(pg,'radio:st:'))[0].sv.host==='二樓值班臺旁','會勘紀錄存檔');
    await pg.click('[data-act="home"]');await pg.click('[data-act="homeMode"][data-m="proj"]');ok(await pg.isVisible('text=還沒有案場'),'會勘案場不出現在門窗案場清單');
    await pg.click('[data-act="homeMode"][data-m="radio"]');await pg.click('[data-act="openStation"]');
    /* 合成場景檔：5×4 m（中心線）、牆厚 12 cm，北牆一樘門（只剩過梁）、東牆一樘窗（窗台＋過梁） */
    const T=0.12,H=2.4,wb=(x1,z1,x2,z2,y0,y1)=>{const L=Math.hypot(x2-x1,z2-z1),u=[(x2-x1)/L,(z2-z1)/L],n=[-u[1],u[0]],p=(x,z,y,k)=>[x-n[0]*T/2+n[0]*T*k,y,z-n[1]*T/2+n[1]*T*k];
      return {material:'wall',vertices:[p(x1,z1,y0,0),p(x2,z2,y0,0),p(x2,z2,y1,0),p(x1,z1,y1,0),p(x1,z1,y0,1),p(x2,z2,y0,1),p(x2,z2,y1,1),p(x1,z1,y1,1)]}};
    const sc={schema:'openplan3d-render-scene',meshes:[wb(0,0,1,0,0,H),wb(1,0,1.9,0,2,H),wb(1.9,0,5,0,0,H),wb(5,0,5,1.5,0,H),wb(5,1.5,5,3,0,0.9),wb(5,1.5,5,3,2.1,H),wb(5,3,5,4,0,H),wb(5,4,0,4,0,H),wb(0,4,0,0,0,H),
      {material:'floor',vertices:[[0,0,0],[5,0,0],[5,0,4],[0,0,4]]}]};
    await pg.click('[data-act="svPlan"]');await pg.setInputFiles('#dxfIn',{name:'floor-0-scene.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sc))});
    await pg.waitForSelector('[data-act="dxfUse"]');ok(await pg.isVisible('text=門窗 2 樘'),'場景檔匯入預覽：門窗 2 樘');await pg.click('[data-act="dxfUse"]');await pg.waitForSelector('#fcan svg');
    /* 搜尋家具後第一下就要點得到（以前離開搜尋框會重畫清單，那一下落空） */
    await pg.click('details[data-sec="fcat"] summary');await pg.fill('#catQ','無線電主機');await sleep(100);await pg.click('[data-act="fAdd"][data-k="rhost"]',{timeout:3000}).catch(()=>{});await sleep(600);
    ok(((await kv(pg)).projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor').p.objs||[]).some(o=>o.k==='rhost'),'搜尋後第一下就加入「無線電主機＋電源供應器」');
    await pg.click('[data-act="fTool"][data-v="route"]');ok(await pg.isVisible('text=畫配線'),'配線工具：先選種類');
    const tapW=async(x,y)=>{await pg.$eval('#fcan',e=>e.scrollIntoView({block:'center'}));const [cx,cy]=await pg.$eval('#fcan svg',(sv,[x,y])=>{const m=sv.getScreenCTM(),q=sv.createSVGPoint();q.x=x;q.y=y;const r=q.matrixTransform(m);return [r.x,r.y]},[x,y]);await pg.mouse.click(cx,cy);await sleep(80)};
    await tapW(800,800);await tapW(820,3000);await tapW(3000,3020);await pg.click('[data-act="fAct"][data-v="rtDone"]');await sleep(600);
    D=await kv(pg);let fi=D.projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor'),r=(fi.p.routes||[])[0]||{};
    ok(fi.p.routes.length===1&&r.k==='feed'&&r.pts.length===3&&r.up===12.8&&r.pts[1][0]===r.pts[0][0]&&r.pts[2][1]===r.pts[1][1],'畫出一條饋線：3 點、自動水平垂直、垂直段帶入 12.8 m');
    ok(await pg.$$eval('#fcan svg text',ts=>ts.some(t=>/^饋線 \d/.test(t.textContent))),'平面圖上標出饋線長度');
    await pg.click('[data-act="fTool"][data-v="route"]');await pg.click('[data-act="rtKind"][data-v="gnd"]');await tapW(800,800);await pg.click('[data-act="fAct"][data-v="rtDone"]');await sleep(500);
    ok((await kv(pg)).projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor').p.routes.length===1&&/至少要點兩個點/.test(await toast(pg)),'只點一下就完成：不留下空路線');
    /* 內牆疊在外牆線上：以前永遠選到外牆（外牆不能刪），那道內牆刪不掉 */
    const flP=async()=>{await sleep(500);return (await kv(pg)).projects.find(p=>p.radio===sid).items.find(i=>i.type==='floor').p};
    const dragW=async(x1,y1,x2,y2)=>{const scr=(x,y)=>pg.$eval('#fcan svg',(sv,[x,y])=>{const m=sv.getScreenCTM(),q=sv.createSVGPoint();q.x=x;q.y=y;const r=q.matrixTransform(m);return [r.x,r.y]},[x,y]);
      await pg.$eval('#fcan',e=>e.scrollIntoView({block:'center'}));const a=await scr(x1,y1),c=await scr(x2,y2);await pg.mouse.move(...a);await pg.mouse.down();await pg.mouse.move(...c,{steps:6});await pg.mouse.up();await sleep(100)};
    const fp0=await flP(),n0=fp0.walls.length,ex=fp0.ext/2,panel=()=>pg.$eval('#fpanel',e=>e.innerText);
    await pg.click('[data-act="fTool"][data-v="wall"]');await dragW(ex,1500,ex,3000);ok((await flP()).walls.length===n0&&/已經有牆/.test(await toast(pg)),'整條疊在外牆上的內牆不給畫，會說明原因');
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
    const f1=await flP(),wx=f1.ext+30;await pg.click('[data-act="fTool"][data-v="duct"]');ok(await pg.isVisible('text=畫線槽／PVC 管'),'工具列有「線槽」');
    await tapW(wx+60,2000);await tapW(wx+60,3600);await tapW(3500,3600);await pg.click('[data-act="fAct"][data-v="rtDone"]');
    let R1=(await flP()).routes,t1=R1.find(r=>r.k==='tray');ok(t1&&t1.pts.length===3&&t1.spec==='60×40'&&t1.pts[0][0]===wx&&t1.pts[1][0]===wx,`線槽貼著西牆室內面（x=${t1&&t1.pts[0][0]}，應為 ${wx}）`);
    ok(await pg.$$eval('#fcan svg text',ts=>ts.some(t=>/^線槽 60×40 \d/.test(t.textContent))),'圖上標出線槽規格與長度');
    await pg.click('[data-act="fTool"][data-v="route"]');await pg.click('[data-act="rtKind"][data-v="lan"]');await tapW(wx+90,2100);await tapW(wx+90,3500);await tapW(3000,3500);await pg.click('[data-act="fAct"][data-v="rtDone"]');
    R1=(await flP()).routes;const ln=R1.find(r=>r.k==='lan'),ty=t1.pts[1][1];ok(ln&&ln.pts[1][0]===wx&&ln.pts[2][1]===ty,'配線自動吸進線槽裡');
    const bomT=()=>pg.$eval('#frt',e=>e.innerText.replace(/\s+/g,' '));ok(/畫了 1 段/.test(await bomT())&&/走 1 條線/.test(await bomT())&&/沒有畫線槽/.test(await bomT()),'材料改用畫的線槽算，並提醒饋線還有沒畫到線槽的部分');
    await pg.click('[data-act="fTool"][data-v="sel"]');const kindAt=async()=>pg.$eval('#fpanel',e=>(e.querySelector('b')||{}).textContent||'');await pg.click('[data-act="fDesel"]');await tapW(2000,ty);const k1=await kindAt();await tapW(2000,ty);const k2=await kindAt();await tapW(2000,ty);const k3=await kindAt();
    ok(k1==='網路線（WiFi）'&&k2==='室內線槽'&&k3===k1,`線和線槽重疊：再點一次換另一條（${k1}→${k2}→${k3}）`);
    await tapW(2000,ty);ok(await pg.isVisible('text=裡面走：網路線'),'選到線槽會列出裡面走哪些線');
    await pg.fill('[data-fp="rspec"]','100×50');await pg.$eval('[data-fp="rspec"]',e=>e.dispatchEvent(new Event('change',{bubbles:true})));await setField(pg,'[data-fp="rz"]','2.2');t1=(await flP()).routes.find(r=>r.k==='tray');ok(t1.spec==='100×50'&&t1.z===2.2,'線槽可改規格與離地高度');
    await pg.click('#frt [data-act="fSel"]:has-text("饋線")');await pg.click('[data-act="fAct"][data-v="rtDuct"]');R1=(await flP()).routes;const fd=R1.find(r=>r.k==='feed'),t2=R1.filter(r=>r.k==='tray')[1];ok(t2&&JSON.stringify(t2.pts)===JSON.stringify(fd.pts)&&!/沒有畫線槽/.test(await bomT()),'「沿這條線加線槽」照同一條路徑產生，提醒消失');
    await pg.click('[data-act="fAct"][data-v="rtWork"]');await sleep(600);const tw=(await kv(pg)).projects.find(p=>p.radio===sid).items.filter(i=>i.type==='work'&&i.p.name==='室內線槽').map(i=>i.p.spec.split('；')[0]).sort();ok(tw.join()==='100×50,60×40','兩種規格的線槽在報價分成兩項：'+tw.join());
    const dx2=await download(pg,()=>pg.click('[data-act="dxfOne"]'));ok(/E-CABL-TRAY/.test(dx2.buf.toString()),'DXF 匯出含線槽圖層');
    await pg.reload();await pg.waitForSelector('main');ok((await flP()).routes.filter(r=>r.k==='tray').length===2,'重新開啟後線槽還在');
    await pg.click('[data-act="openStation"]');ok(await pg.isVisible('text=槽管 2 段'),'固定臺頁顯示線與槽管數量');await pg.click('[data-act="svPlan"]');await pg.waitForSelector('#fcan svg');
    await pg.click('[data-act="toProject"]');ok(await pg.isVisible('[data-act="openStation"]:has-text("固定臺")'),'會勘案場的返回鍵回到固定臺');
    await pg.click('[data-act="openStation"]');ok(await pg.isVisible('td:has-text("同軸饋線")'),'固定臺頁顯示配線材料');
    await pg.click('[data-act="home"]');
    for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');await sleep(200);ok(!(await pg.$('[data-act="homeMode"]'))&&Object.keys(await kv(pg,'radio:st:')).length===1,'再點 5 下隱藏：資料還在');
    for(let i=0;i<5;i++)await pg.click('[data-act="logo"]');await pg.click('[data-act="openStation"]');
    await pg.click('[data-act="stDel"]');await pg.fill('#askIn','001');await pg.click('[data-r="1"]');await sleep(700);D=await kv(pg);
    ok(!D.projects.some(p=>p.radio===sid)&&!Object.keys(D).some(k=>k.startsWith('photo:'))&&!Object.keys(D).some(k=>k.startsWith('radio:st:')),'刪除固定臺：連會勘案場與照片一起刪');
    if(SHOTS)await pg.screenshot({path:path.join(SHOTS,'survey-home.png')});
    await ctx.close()}

  ok(!errs.length,'沒有任何 JS 錯誤或對話框：'+errs.slice(0,3).join(' | '));
  await browser.close();server.close();
  console.log(`${fail?'✗':'✓'} 瀏覽器測試：通過 ${pass}、失敗 ${fail}`);process.exit(fail?1:0);
}
main().catch(e=>{console.error('✗ 測試程式出錯：',e);process.exit(1)});
