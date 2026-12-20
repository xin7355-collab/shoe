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
    await pg.click('[data-act="homeMode"][data-m="radio"]');await pg.click('[data-act="newStation"]');await sleep(600);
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
    await pg.click('[data-act="homeMode"][data-m="radio"]');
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
    await pg.reload();await pg.waitForSelector('main');await pg.click('[data-act="homeMode"][data-m="radio"]');ok(await pg.isVisible('text=還沒有固定臺'),'清空後沒有設備');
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
    ok(await pg.isVisible('[data-act="homeMode"][data-m="proj"].on'),'預設停在門窗案場');
    await pg.click('[data-act="newProject"]');await pg.fill('[data-pf="name"]','李小姐');await pg.click('[data-act="addItem"][data-t="slide"]');
    await setField(pg,'[data-f="W"]','200');await setField(pg,'[data-f="H"]','150');await pg.click('[data-act="toProject"]');
    ok(await pg.isVisible('.tot b:has-text("32.7")'),'橫拉窗 200×150 cm = 32.7 才');
    const csv=await download(pg,()=>pg.click('[data-act="csv"]'));ok(/橫拉窗/.test(csv.buf.toString())&&/2000|200/.test(csv.buf.toString()),'CSV 匯出含項目');
    if(JSPDF){const pdf=await download(pg,()=>pg.click('[data-act="pdf"]'));ok(pdf.buf.slice(0,5).toString()==='%PDF-'&&pdf.buf.length>20000,'PDF 匯出')}else skip('沒有設定 JSPDF，不測 PDF');
    const one=await download(pg,()=>pg.click('[data-act="backupOne"]'));const O=JSON.parse(one.buf.toString());
    ok(O.projects.length===1&&O.radio===undefined&&O.settings===undefined&&/李小姐/.test(one.name),'單一案場備份不含固定臺與設定');
    await pg.click('[data-act="home"]');await pg.click('[data-act="homeMode"][data-m="radio"]');await pg.click('[data-act="homeMode"][data-m="proj"]');
    ok(await pg.isVisible('text=李小姐'),'切換首頁後案場還在');
    await ctx.close()}

  ok(!errs.length,'沒有任何 JS 錯誤或對話框：'+errs.slice(0,3).join(' | '));
  await browser.close();server.close();
  console.log(`${fail?'✗':'✓'} 瀏覽器測試：通過 ${pass}、失敗 ${fail}`);process.exit(fail?1:0);
}
main().catch(e=>{console.error('✗ 測試程式出錯：',e);process.exit(1)});
