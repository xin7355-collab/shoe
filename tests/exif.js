/* 測試用：自己組出照片的 EXIF（不靠套件、不用真照片——真照片會帶著真的地點，不能放進 repo）。selftest 與 e2e 共用。 */
'use strict';
/* o：{le:小端序（iPhone 是大端序）, gps:gps() 的結果, date:拍攝日期，給 '' 就不寫, ori:方向 1～8，沒給就不寫} → 「Exif\0\0」＋TIFF */
function exif({le=false,gps=null,date='2026:12:20 10:11:12',ori=0}={}){const b=new Uint8Array(700),d=new DataView(b.buffer),ptr={},n2=(p,v)=>d.setUint16(p,v,le),n4=(p,v)=>d.setUint32(p,v,le);let end=8;b[0]=b[1]=le?73:77;n2(2,42);n4(4,8);
  const ifd=L=>{const p=end;end+=6+L.length*12;n2(p,L.length);L.forEach(([tag,type,v],i)=>{const e=p+2+i*12;n2(e,tag);n2(e+2,type);
      if(type===2){const c=[...v].map(x=>x.charCodeAt(0)).concat(0);n4(e+4,c.length);if(c.length<=4)b.set(c,e+8);else{n4(e+8,end);b.set(c,end);end+=c.length+c.length%2}}
      else if(type===5){n4(e+4,v.length);n4(e+8,end);for(const [x,y] of v){n4(end,x);n4(end+4,y);end+=8}}
      else{n4(e+4,1);ptr[tag]=e+8;if(v)n2(e+8,v)}});return p};
  ifd([...(ori?[[0x112,3,ori]]:[]),...(date?[[0x132,2,date]]:[]),[0x8769,4],...(gps?[[0x8825,4]]:[])]);const E=ifd(date?[[0x9003,2,date]]:[]);n4(ptr[0x8769],E);if(gps){const G=ifd(gps);n4(ptr[0x8825],G)}
  return Uint8Array.from([69,120,105,102,0,0,...b.subarray(0,end)])}
/* 緯度方向、[[度,1],[分,1],[秒×100,100]]、經度方向、同上、誤差 [分子,分母] */
const gps=(a,lat,b,lng,acc)=>[[1,2,a],[2,5,lat],[3,2,b],[4,5,lng],...(acc?[[31,5,[acc]]]:[])];
/* 塞進 JPEG 開頭（SOI 後面）的 APP1 */
function into(jpg,o){const t=exif(o),n=t.length+2;return Buffer.concat([jpg.subarray(0,2),Buffer.from([0xff,0xe1,n>>8,n&255]),Buffer.from(t),jpg.subarray(2)])}
module.exports={exif,gps,into};
