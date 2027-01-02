#!/usr/bin/env node
/* 產生「無線電大師」：node tools/build-radio.js <輸出資料夾>
 * 兩個 App 共用同一份 index.html（資料庫、照片、平面圖、報告都一樣），這裡只換名稱、顏色、圖示，再把 radio/*.js 接進去；
 * 這樣修一次兩邊都好，不會有一邊忘了改。成品不進 git，發佈時才產生（.github/workflows/pages.yml），測試時直接用 build() 的結果。
 * 每一段要換的字都必須剛好出現一次：index.html 改了而這裡沒跟著改，就在這裡停下來，不會發佈出半套的 App。 */
'use strict';
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),NAME='無線電大師',COLOR='#0F3D4C';
/* 依序接進主程式：先登記設備種類，再接畫面 */
const MODS=['kit.js','mob.js','car.js','boat.js','site.js','stat.js','issue.js','north.js','roster.js','list.js','trip.js','show.js','tidy.js','look.js','rf.js','map.js','cover.js','find.js','news.js'].filter(f=>fs.existsSync(path.join(ROOT,'radio',f)));
const rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
function swap(s,file,list){for(const [a,b] of list){const n=s.split(a).length-1;if(n!==1)throw new Error(`${file} 裡的「${a.slice(0,60)}」出現 ${n} 次，應該剛好 1 次`);s=s.replace(a,()=>b)}return s}
/* 回傳 { 檔名: 內容 } */
function build(){
  const html=swap(rd('index.html'),'index.html',[
    ['<html lang="zh-Hant">','<html lang="zh-Hant" data-app="radio">'],
    ['<title>丈量大師</title>',`<title>${NAME}</title>`],
    ['<meta name="apple-mobile-web-app-title" content="丈量大師">',`<meta name="apple-mobile-web-app-title" content="${NAME}">`],
    ['<meta name="description" content="丈量大師：門窗與採光罩現場丈量、施工圖、CAD、報價一次完成，可離線使用。">',`<meta name="description" content="${NAME}：可離線使用。">`],
    ['<meta name="theme-color" content="#F5C518">',`<meta name="theme-color" content="${COLOR}">`],
    ['/*@@RADIO-CSS*/',rd('radio/radio.css').trim()],
    ['/*@@RADIO-APP*/',MODS.map(f=>rd('radio/'+f).trim()).join('\n')]]);
  const sw=swap(rd('sw.js'),'sw.js',[["const PRE = '';","const PRE = 'radio-';"],['/* 丈量大師 Service Worker：',`/* ${NAME} Service Worker：`]]);
  const out={'index.html':html,'sw.js':sw,'manifest.webmanifest':rd('radio/manifest.webmanifest')};
  for(const n of [180,192,512])out[`icon-${n}.png`]=fs.readFileSync(path.join(ROOT,'radio',`icon-${n}.png`));
  /* 地形資料（tools/terrain.py 產生）：網址帶版本，App 要用到才下載 */
  const geo=path.join(ROOT,'radio/geo');for(const v of fs.readdirSync(geo))for(const f of fs.readdirSync(path.join(geo,v)))out[`geo/${v}/${f}`]=fs.readFileSync(path.join(geo,v,f));
  return out}
module.exports={build,MODS};
if(require.main===module){const dir=process.argv[2];if(!dir){console.error('用法：node tools/build-radio.js <輸出資料夾>');process.exit(1)}
  const out=build();new Function(out['index.html'].match(/<script>([\s\S]*)<\/script>/)[1]);new Function(out['sw.js']);
  for(const [f,d] of Object.entries(out)){const p=path.join(dir,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,d)}
  console.log(`✓ 已產生${NAME}：${dir}（${Object.keys(out).length} 個檔案）`)}
