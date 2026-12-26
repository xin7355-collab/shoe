/* 測試用：同一間虛構的房子，寫成掃描 App 可能匯出的各種檔案（不用真的掃描檔——真檔有現場的樣子和座標，不能放進 repo）。selftest 與 e2e 共用。
 * 房子（公尺，左上角是原點，由上往下看）：7.2 × 5.4，左下角有凹口，右邊隔出兩間；11 面牆、3 扇窗、9 件家具、沒有門 */
'use strict';
const zlib=require('zlib'),H=2.6,T=0.12,A=17*Math.PI/180;/* 掃描的起點朝哪邊都有可能，所以整棟歪 17 度 */
const WALLS=[[0,0,7.2,0],[7.2,0,7.2,5.4],[7.2,5.4,1.5,5.4],[1.5,5.4,1.5,4.2],[1.5,4.2,0,4.2],[0,4.2,0,0],[4.4,0,4.4,3],[4.4,3.9,4.4,5.4],[4.4,2.6,5.2,2.6],[6.1,2.6,7.2,2.6],[4.4,3.9,4.4,3]];
const WINS=[[0,2,1.6,1.2,.9],[1,1.2,1.2,1.1,1],[5,2.2,1.4,1.2,.9]];/* 第幾面牆、離起點多遠（中心）、寬、高、窗台 */
const OBJS=[['storage',6.8,.6,.6,1.9,1.1],['refrigerator',6.75,1.7,.7,1.8,.7],['chair',2,2,.5,.9,.5],['chair',3,2,.5,.9,.5],['table',2.5,2.7,1.4,.75,.8],['television',.1,1.2,.1,.6,1],['storage',.35,3.6,.6,1.2,1],['sofa',5.8,4.9,1.8,.8,.8],['sink',6.9,3.2,.5,.3,.4]];/* 種類、中心、寬、高、深 */
const NAME={storage:'Storage',refrigerator:'Refrigerator',chair:'Chair',table:'Table',television:'TV',sofa:'Sofa',sink:'Sink'};
const FLOOR=[[0,0],[7.2,0],[7.2,5.4],[1.5,5.4],[1.5,4.2],[0,4.2]],len=([a,b,c,d])=>Math.hypot(c-a,d-b),on=(w,s)=>{const [a,b,c,d]=WALLS[w],L=len(WALLS[w]);return [a+(c-a)*s/L,b+(d-b)*s/L]};
const turn=(x,z,r=A)=>[x*Math.cos(r)-z*Math.sin(r)+3.1,x*Math.sin(r)+z*Math.cos(r)-8.4],id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
/* Apple RoomPlan 的 JSON */
function room(){const S=(cat,n,x,y,z,ang,d,par)=>{const [a,b]=turn(x,z),t=ang+A;return {category:{[cat]:{}},confidence:{high:{}},curve:null,dimensions:d,identifier:id(n),parentIdentifier:par==null?null:id(par),polygonCorners:[],story:0,transform:[Math.cos(t),0,Math.sin(t),0,0,1,0,0,-Math.sin(t),0,Math.cos(t),0,a,y,b,1]}},an=([a,b,c,d])=>Math.atan2(d-b,c-a);
  return {coreModel:'QUJD'.repeat(500),identifier:id(999),doors:[],openings:[],sections:[{center:[turn(2.5,2)[0],-1.3,turn(2.5,2)[1]],label:'livingRoom',story:0}],walls:WALLS.map((w,i)=>S('wall',i,(w[0]+w[2])/2,0,(w[1]+w[3])/2,an(w),[len(w),H,0])),
    windows:WINS.map(([w,s,W,h,sl],i)=>S('window',100+i,on(w,s)[0],sl+h/2-1.3,on(w,s)[1],an(WALLS[w]),[W,h,0],w)),objects:OBJS.map(([c,x,z,w,h,d],i)=>S(c,200+i,x,h/2-1.3,z,0,[w,h,d])),
    floors:[{...S('floor',300,0,0,0,0,[7.2,5.4,0]),transform:[1,0,0,0,0,0,1,0,0,-1,0,0,0,-1.3,0,1],polygonCorners:FLOOR.map(([x,z])=>[...turn(x,z),0])}]}}
/* 場景檔（schema openplan3d-render-scene）：牆切成一段一段的方塊，窗＝矮牆＋過梁；家具只有大小、沒有名稱。up＝第二層，只剩兩件家具 */
function scene(up){const M=[],wb=(a,b,y0,y1)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[-(b[1]-a[1])/L*T/2,(b[0]-a[0])/L*T/2],c=(p,y,k)=>[p[0]+n[0]*k,y,p[1]+n[1]*k];M.push({faces:[[0,1,2,3]],material:'wall',name:'wall-'+M.length,vertices:[-1,1].flatMap(k=>[c(a,y0,k),c(b,y0,k),c(b,y1,k),c(a,y1,k)])})};
  WALLS.forEach((w,i)=>{const a=[w[0],w[1]],b=[w[2],w[3]],n=WINS.find(q=>q[0]===i);if(!n)return wb(a,b,0,H);const [,s,W,h,sl]=n,p=on(i,s-W/2),q=on(i,s+W/2);wb(a,p,0,H);wb(q,b,0,H);wb(p,q,0,sl);wb(p,q,sl+h,H)});
  OBJS.slice(up?7:0).forEach(([,x,z,w,h,d],i)=>M.push({faces:[],material:'proxy',name:'proxy-'+i,vertices:[-1,1].flatMap(k=>[[x-w/2,0,z+k*d/2],[x+w/2,0,z+k*d/2],[x+w/2,h,z+k*d/2],[x-w/2,h,z+k*d/2]])}));
  M.push({faces:[],material:'floor',name:'floor-0',vertices:FLOOR.map(([x,z])=>[x,0,z])});return {coordinates:'arkit-metres-y-up',geometry:'edited-plan-preview',level:up?1:0,limitations:[],meshes:M,schema:'openplan3d-render-scene',version:1}}
/* 平面編輯檔：牆是起點、終點。各家欄位名稱不同，這裡列常見的幾種寫法 */
const PLANS={
  '起點終點 cm、門窗是比例':()=>({id:'p1',floors:[{id:'f1',level:0,walls:WALLS.map(([a,b,c,d],i)=>({id:'w'+i,start:{x:a*100,y:b*100},end:{x:c*100,y:d*100},thickness:12,height:260})),windows:WINS.map(([w,s,W,h,sl],i)=>({id:'n'+i,wallId:'w'+w,position:s/len(WALLS[w]),width:W*100,height:h*100,sillHeight:sl*100})),doors:[],
    furniture:OBJS.map(([c,x,z,w,h,d],i)=>({id:'o'+i,catalogId:c,position:{x:x*100,y:z*100},rotation:0,width:w*100,depth:d*100,height:h*100}))}]}),
  '節點代號 mm、門窗是距離':()=>{const N={},P=(x,z)=>{const k=`n${x}_${z}`;N[k]={x:x*1000,y:z*1000};return k},walls=Object.fromEntries(WALLS.map(([a,b,c,d],i)=>['w'+i,{startNode:P(a,b),endNode:P(c,d),thickness:120,height:2600}]));
    return {nodes:N,walls,openings:WINS.map(([w,s,W,h,sl])=>({wallId:'w'+w,type:'window',offset:s*1000,width:W*1000,height:h*1000,sill:sl*1000})),items:OBJS.map(([c,x,z,w,h,d])=>({type:c,x:x*1000,y:z*1000,width:w*1000,height:h*1000,depth:d*1000}))}},
  '分層、大小在 properties 裡':()=>{const V={},P=(x,z)=>{const k=`n${x}_${z}`;V[k]={id:k,x:x*100,y:z*100};return k},n=v=>({length:v*100}),lines=Object.fromEntries(WALLS.map(([a,b,c,d],i)=>['w'+i,{id:'w'+i,vertices:[P(a,b),P(c,d)],holes:[],properties:{height:n(H),thickness:n(T)}}]));
    return {unit:'cm',layers:{'layer-1':{vertices:V,lines,holes:Object.fromEntries(WINS.map(([w,s,W,h,sl],i)=>['h'+i,{type:'window',line:'w'+w,offset:s/len(WALLS[w]),properties:{width:n(W),height:n(h),altitude:n(sl)}}])),items:Object.fromEntries(OBJS.map(([c,x,z,w,h,d],i)=>['i'+i,{type:c,x:x*100,y:z*100,rotation:0,properties:{width:n(w),height:n(h),depth:n(d)}}]))}}}},
  '公尺、三個數字、歪 17 度、門窗給座標':()=>{const P=(x,z,y=0)=>{const [a,b]=turn(x,z);return [a,y,b]},O=(x,z,y)=>{const [a,b]=turn(x,z);return {x:a,y,z:b}};return {walls:WALLS.map(([a,b,c,d])=>({start:P(a,b),end:P(c,d),thickness:T,height:H})),windows:WINS.map(([w,s,W,h,sl])=>({position:O(...on(w,s),sl+h/2),width:W,height:h,sillHeight:sl})),
    objects:OBJS.map(([c,x,z,w,h,d])=>({category:{[c]:{}},label:NAME[c],position:O(x,z,h/2),rotation:{x:0,y:A,z:0},dimensions:[w,h,d]}))}},
  '門窗寫在牆裡、角度是弧度':()=>({walls:WALLS.map(([a,b,c,d],i)=>({points:[{x:a,y:b},{x:c,y:d}],thickness:T,height:H,openings:WINS.filter(w=>w[0]===i).map(([,s,W,h,sl])=>({kind:'window',center:s,width:W,height:h,sill:sl}))})),furniture:OBJS.map(([c,x,z,w,h,d])=>({kind:c,x,y:z,w:d,h,d:w,rotation:-1.5708}))})};
/* DXF 文字檔。k＝1 公尺寫成多少、u＝$INSUNITS（0＝沒寫）、box＝牆畫成方框（不然是單線）、furn：poly 封閉線／line 四條線、txt：家具名稱怎麼寫（空的＝不寫）、lay＝圖層名稱 [牆,窗,家具,名稱] */
function dxf({k=1,u=6,r=0,box,furn='poly',txt='TEXT',lay=['WALLS','WINDOWS','FURNITURE','FURNITURE_LABELS']}={}){const o=['0','SECTION','2','HEADER','9','$INSUNITS','70',String(u),'0','ENDSEC','0','SECTION','2','ENTITIES'],g=(c,v)=>o.push(String(c),typeof v==='number'&&c>=10&&c<60?v.toFixed(5):String(v)),Q=(x,z)=>{const [a,b]=r?turn(x,z,r):[x,z];return [a*k,-b*k]};
  const line=(L,a,b)=>{g(0,'LINE');g(8,L);g(10,a[0]);g(20,a[1]);g(11,b[0]);g(21,b[1])},poly=(L,v)=>{g(0,'LWPOLYLINE');g(8,L);g(90,v.length);g(70,1);for(const [x,y] of v){g(10,x);g(20,y)}},text=(L,s,p,h,t='TEXT')=>{g(0,t==='MTEXT'?t:'TEXT');g(8,L);g(10,t==='mid'?p[0]-9*k:p[0]);g(20,p[1]);g(40,h*k);g(1,s);if(t==='mid'){g(72,1);g(11,p[0]);g(21,p[1])}};
  for(const w of WALLS){const [a,b,c,d]=w,L=len(w),n=[-(d-b)/L*T/2,(c-a)/L*T/2];if(box)poly(lay[0],[Q(a+n[0],b+n[1]),Q(c+n[0],d+n[1]),Q(c-n[0],d-n[1]),Q(a-n[0],b-n[1])]);else line(lay[0],Q(a,b),Q(c,d))}
  for(const [w,s,W] of WINS)line(lay[1],Q(...on(w,s-W/2)),Q(...on(w,s+W/2)));
  for(const [c,x,z,w,,d] of OBJS){const v=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>Q(x+i*w/2,z+j*d/2));if(furn==='poly')poly(lay[2],v);else v.forEach((p,i)=>line(lay[2],p,v[(i+1)%4]));if(txt)text(lay[3],NAME[c],Q(x,z),.1,txt)}
  text('Room Names','Living Room',Q(3.3,3.6),.2);line('DIMENSIONS',Q(0,-.6),Q(7.2,-.6));g(0,'ENDSEC');g(0,'EOF');return o.join('\r\n')}
/* ZIP（deflate）。stream＝大小寫在資料後面（邊寫邊壓）；z64＝ZIP64：目錄裡的大小和位置都是 0xFFFFFFFF，真正的數字在附加欄位 */
const crcT=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return ~c>>>0};
const bin=(...a)=>{const b=Buffer.alloc(a.reduce((n,[z])=>n+z,0));let p=0;for(const [z,v] of a){if(z===8)b.writeBigUInt64LE(BigInt(v),p);else b.writeUIntLE(v,p,z);p+=z}return b},M=0xFFFFFFFF;
function zip(files,{stream,z64}={}){const out=[],cd=[];let off=0;
  for(const [name,d] of files){const nm=Buffer.from(name),raw=Buffer.isBuffer(d)?d:Buffer.from(typeof d==='string'?d:JSON.stringify(d)),z=zlib.deflateRawSync(raw),c=crc(raw),us=raw.length,cs=z.length,fl=0x800|(stream?8:0),x=z64?bin([2,0x5455],[2,5],[1,1],[4,0],[2,1],[2,24],[8,us],[8,cs],[8,off]):Buffer.alloc(0);
    const h=bin([4,0x04034b50],[2,45],[2,fl],[2,8],[4,0],[4,stream?0:c],[4,stream?0:z64?M:cs],[4,stream?0:z64?M:us],[2,nm.length],[2,0]),tail=stream?bin([4,0x08074b50],[4,c],[4,cs],[4,us]):Buffer.alloc(0);out.push(h,nm,z,tail);
    cd.push(bin([4,0x02014b50],[2,45],[2,45],[2,fl],[2,8],[4,0],[4,c],[4,z64?M:cs],[4,z64?M:us],[2,nm.length],[2,x.length],[2,0],[2,0],[2,0],[4,0],[4,z64?M:off]),nm,x);off+=h.length+nm.length+cs+tail.length}
  const C=Buffer.concat(cd),n=files.length,e64=z64?[bin([4,0x06064b50],[8,44],[2,45],[2,45],[4,0],[4,0],[8,n],[8,n],[8,C.length],[8,off]),bin([4,0x07064b50],[4,0],[8,off+C.length],[4,1])]:[];
  return Buffer.concat([...out,C,...e64,bin([4,0x06054b50],[2,0],[2,0],[2,z64?65535:n],[2,z64?65535:n],[4,z64?M:C.length],[4,z64?M:off],[2,0])])}
/* 整包匯出檔裡一定會有的雜檔：清單排在最前面、相機的每一格、照片 */
const JUNK=[['manifest.json',{schema:'dataset',version:3,files:[]}],...Array.from({length:40},(_,i)=>[`frames/frame_${String(i).padStart(5,'0')}.json`,{index:i,cameraTransform:Array(16).fill(0),timestamp:i/30}]),['photos/1.jpg',Buffer.alloc(3000,7)]];
module.exports={H,T,A,WALLS,WINS,OBJS,PLANS,JUNK,room,scene,dxf,zip};
