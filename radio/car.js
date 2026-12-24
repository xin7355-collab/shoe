/* 車裝臺：架設位置、車子平面圖、線長、架設報告。由 tools/build-radio.js 接進無線電大師，丈量大師沒有這一段 */
/*@@PURE-START*/
/* ================= 車裝臺：架設位置規劃（純邏輯） =================
 * 俯視圖座標：車頭朝上，x＝由中線往副駕駛側（圖的右邊）為正，y＝由車頭往車尾，單位 mm；z＝離地高（m，只用來估線長）。
 * 各車種的尺寸是一般車款的參考值；使用者填了實車的長寬，就照比例縮放。
 * 「位置」的文字就是存檔內容，也是找座標的鑰匙：改字會讓已經存的設備找不到位置，所以只能新增、不可以改名。 */
const CAR=(()=>{
  const LR=(n,x,y,z,h)=>[[n.replace('#','右側'),x,y,z,h],[n.replace('#','左側'),-x,y,z,h]];
  /* 每個位置：[名稱, x, y, z, 裝法]。裝法決定提示的內容；主機的順序照使用者訂的：副駕駛座下 → 駕駛座下 → 後車廂 */
  const SEAT=(y,z)=>[['副駕駛座下面',370,y,z,'seat'],['駕駛座下面',-370,y,z,'seat']];
  const T={
    sedan:{n:'轎車',L:4650,W:1780,ax:[935,3635],rail:770,
      host:[...SEAT(2330,.3),...LR('後車廂#',470,4120,.6,'trunk'),['後車廂靠椅背',0,3760,.6,'trunk']],
      panel:[['中控臺下方',0,1840,.6,'pan'],['中控臺旁（副駕駛側）',190,1900,.6,'pan'],['儀表板上方中間',0,1560,.95,'dash'],['方向盤左下方',-650,1780,.6,'pan'],['副駕駛前方手套箱',430,1625,.62,'glove']],
      clip:LR('後車廂#（夾式）',700,3900,1,'clip'),mag:[...LR('車頂#（吸盤式）',360,2700,1.45,'mag'),['車頂中間（吸盤式）',0,2700,1.45,'mag'],['後車廂蓋中間（吸盤式）',0,4200,1.05,'mag']],hood:LR('引擎蓋#（夾式）',720,1130,.95,'clip'),
      gps:[['儀表板中間（靠前擋風玻璃）',0,1330,.95,'dash'],['儀表板左側（靠前擋風玻璃）',-560,1430,.95,'dash'],['後擋風玻璃下方中間',0,3680,.95,'shelf'],['車頂前方（磁吸）',0,2060,1.45,'roof'],['車頂中間（磁吸）',0,2480,1.45,'roof'],['車頂後方（磁吸）',0,3000,1.43,'roof'],...LR('車頂#（磁吸）',470,2740,1.43,'roof'),...LR('後車廂蓋#（磁吸）',470,4180,1.03,'lid'),...LR('引擎蓋#（磁吸）',450,960,.93,'bonnet')],
      wifi:[...LR('後擋風玻璃下方#',430,3640,.95,'shelf').reverse(),['中央扶手旁',0,2420,.6,'mid'],['儀表板左側（靠前擋風玻璃）',-560,1430,.95,'dash']],
      bat:[...LR('引擎室#',540,560,.75,'bay').reverse(),['後車廂右側',560,4330,.6,'trunk']],
      seats:[[-370,2330],[370,2330]],bench:[[0,3170,1270]],steer:[-370,1850],dash:[1330,1640],
      body:[[0,0],[380,14],[620,80],[770,210],[846,420],[872,760],[882,1250],[890,1900],[890,2900],[884,3500],[866,3980],[828,4290],[744,4500],[560,4612],[300,4645],[0,4650]],
      green:[[0,1070],[380,1092],[660,1180],[782,1330],[800,1700],[806,2500],[796,3150],[752,3500],[640,3700],[360,3778],[0,3790]],
      roof:[[0,1830],[340,1842],[560,1888],[618,2060],[628,2600],[606,2960],[540,3110],[320,3148],[0,3156]],
      hoodL:[[0,190],[380,212],[600,300],[690,470],[736,800],[748,1130]],lid:[[0,3850],[560,3835],[716,3800],[738,4080],[690,4360],[560,4470],[0,4500]],pil:[[[770,1300],[575,1900]],[[806,2560],[628,2560]],[[690,3650],[560,3100]]],tail:'後車廂'},
    suv:{n:'休旅車',L:4600,W:1855,ax:[925,3615],rail:810,
      host:[...SEAT(2280,.4),...LR('後車廂#',560,4020,.75,'trunk'),['後車廂靠椅背',0,3640,.75,'trunk']],
      panel:[['中控臺下方',0,1780,.8,'pan'],['中控臺旁（副駕駛側）',190,1840,.8,'pan'],['儀表板上方中間',0,1500,1.15,'dash'],['方向盤左下方',-670,1720,.8,'pan'],['副駕駛前方手套箱',440,1565,.82,'glove']],
      clip:LR('尾門#（夾式）',690,4300,1.5,'clip'),mag:[...LR('車頂#（吸盤式）',380,2900,1.7,'mag'),['車頂中間（吸盤式）',0,2900,1.7,'mag']],hood:LR('引擎蓋#（夾式）',750,1080,1.05,'clip'),
      gps:[['儀表板中間（靠前擋風玻璃）',0,1270,1.15,'dash'],['儀表板左側（靠前擋風玻璃）',-590,1370,1.15,'dash'],['車頂前方（磁吸）',0,1960,1.7,'roof'],['車頂中間（磁吸）',0,2900,1.7,'roof'],['車頂後方（磁吸）',0,3900,1.7,'roof'],...LR('車頂#（磁吸）',490,2700,1.68,'roof'),...LR('引擎蓋#（磁吸）',470,890,1.03,'bonnet')],
      wifi:[...LR('後座窗邊#',720,3000,1.2,'win').reverse(),['中央扶手旁',0,2380,.8,'mid'],['儀表板左側（靠前擋風玻璃）',-590,1370,1.15,'dash']],
      bat:[...LR('引擎室#',560,540,.9,'bay').reverse(),['後車廂右側',600,4180,.75,'trunk']],
      seats:[[-380,2280],[380,2280]],bench:[[0,3060,1330]],steer:[-380,1790],dash:[1270,1580],
      body:[[0,0],[420,12],[680,80],[816,210],[886,430],[912,760],[920,1250],[927,1900],[927,3300],[920,3900],[892,4260],[800,4480],[560,4575],[280,4598],[0,4600]],
      green:[[0,1020],[400,1042],[690,1130],[816,1280],[840,1700],[846,2600],[840,3500],[806,4060],[700,4330],[380,4400],[0,4412]],
      roof:[[0,1700],[360,1712],[600,1765],[664,1950],[676,2800],[664,3700],[612,4030],[380,4110],[0,4124]],
      hoodL:[[0,190],[420,212],[640,300],[728,470],[770,780],[782,1080]],lid:null,pil:[[[800,1250],[615,1780]],[[846,2520],[674,2520]],[[840,3380],[668,3380]],[[770,4200],[610,4035]]],tail:'後車廂'},
    pickup:{n:'皮卡',L:5330,W:1855,ax:[1000,4085],rail:800,
      host:[...SEAT(2350,.5),...LR('後座下面#',390,3010,.6,'seat'),['後座椅背後面',0,3270,.9,'wall']],
      panel:[['中控臺下方',0,1880,.95,'pan'],['中控臺旁（副駕駛側）',190,1940,.95,'pan'],['儀表板上方中間',0,1620,1.25,'dash'],['方向盤左下方',-670,1830,.95,'pan'],['副駕駛前方手套箱',440,1675,.95,'glove']],
      clip:LR('貨斗前緣#（夾式）',700,3530,1.2,'clip'),mag:[...LR('車頂#（吸盤式）',360,2560,1.8,'mag'),['車頂中間（吸盤式）',0,2560,1.8,'mag']],hood:LR('引擎蓋#（夾式）',760,1270,1.15,'clip'),
      gps:[['儀表板中間（靠前擋風玻璃）',0,1410,1.25,'dash'],['儀表板左側（靠前擋風玻璃）',-590,1510,1.25,'dash'],['車頂前方（磁吸）',0,2090,1.8,'roof'],['車頂中間（磁吸）',0,2520,1.8,'roof'],['車頂後方（磁吸）',0,3000,1.78,'roof'],...LR('車頂#（磁吸）',490,2760,1.78,'roof'),...LR('貨斗前緣#（車外）',620,3560,1.2,'bed'),...LR('引擎蓋#（磁吸）',480,1010,1.13,'bonnet')],
      wifi:[...LR('後擋風玻璃旁#',470,3290,1.4,'win').reverse(),['中央扶手旁',0,2450,.95,'mid'],['儀表板左側（靠前擋風玻璃）',-590,1510,1.25,'dash']],
      bat:[...LR('引擎室#',570,600,1,'bay').reverse()],
      seats:[[-370,2350],[370,2350]],bench:[[0,3010,1290]],steer:[-370,1870],dash:[1410,1690],
      body:[[0,0],[440,12],[700,70],[838,200],[896,430],[916,800],[922,1500],[927,2400],[927,3400],[927,4600],[924,5120],[900,5270],[800,5322],[400,5330],[0,5330]],
      green:[[0,1200],[400,1222],[690,1310],[812,1450],[832,1800],[838,2600],[828,3180],[780,3330],[600,3372],[0,3380]],
      roof:[[0,1830],[360,1842],[590,1892],[650,2060],[660,2600],[646,3020],[590,3130],[360,3158],[0,3162]],
      hoodL:[[0,190],[440,210],[660,290],[744,460],[776,800],[786,1240]],lid:null,box:[3490,5250,780],pil:[[[798,1420],[605,1900]],[[838,2600],[660,2600]],[[800,3300],[610,3100]]],tail:'貨斗'},
    truck:{n:'貨車（卡旺）',L:5125,W:1740,ax:[1060,3675],rail:700,
      host:[...LR('座椅後面（#）',430,1600,.9,'wall').map(([n,...r],i)=>[n.replace(/右側|左側/,i?'駕駛側':'副駕駛側'),...r]),['駕駛座下面',-430,1190,.7,'hot'],['副駕駛座下面',400,1190,.7,'hot']],
      panel:[['中控臺下方',0,800,.95,'pan'],['中控臺旁（副駕駛側）',210,840,.95,'pan'],['儀表板上方中間',0,520,1.25,'dash'],['方向盤左下方',-660,800,.95,'pan'],['副駕駛前方手套箱',430,590,.95,'glove']],
      clip:LR('貨斗前擋板#（夾式）',640,1975,1.5,'clip'),mag:[...LR('車頂#（吸盤式）',360,1050,1.95,'mag'),['車頂中間（吸盤式）',0,1050,1.95,'mag']],hood:LR('#後照鏡支架（夾式）',985,450,1.5,'clip').map(([n,...r])=>[n.replace('側',''),...r]),
      gps:[['儀表板中間（靠前擋風玻璃）',0,330,1.25,'dash'],['儀表板左側（靠前擋風玻璃）',-560,360,1.25,'dash'],['車頂前方（磁吸）',0,640,1.95,'roof'],['車頂中間（磁吸）',0,1000,1.95,'roof'],['車頂後方（磁吸）',0,1420,1.93,'roof'],...LR('車頂#（磁吸）',500,1000,1.93,'roof'),...LR('貨斗前擋板#（車外）',520,1985,1.5,'bed'),...LR('#後照鏡支架（車外）',900,450,1.5,'mir').map(([n,...r])=>[n.replace('側',''),...r])],
      wifi:[...LR('後擋風玻璃旁#',560,1600,1.4,'win').reverse(),['儀表板左側（靠前擋風玻璃）',-560,360,1.25,'dash']],
      bat:[...LR('車身#（貨斗下方）',620,2420,.6,'under').reverse()],
      seats:[[-440,1190]],bench:[[300,1190,760]],steer:[-440,730],dash:[330,590],eng:[-60,960,640,1480],
      body:[[0,0],[560,6],[760,36],[838,120],[858,300],[862,900],[862,1640],[846,1712],[780,1722],[0,1722]],
      green:[[0,96],[540,102],[718,140],[776,250],[790,600],[792,1200],[784,1560],[740,1650],[560,1672],[0,1676]],
      roof:[[0,420],[520,428],[640,470],[676,600],[684,1100],[672,1470],[620,1560],[0,1572]],
      hoodL:null,lid:null,bed:[1950,5085,850],pil:[[[770,235],[650,480]],[[786,1540],[650,1520]]],tail:'貨斗'},
    van:{n:'廂型車',L:5000,W:1900,ax:[960,3960],rail:830,
      host:[...SEAT(2100,.6),...LR('後車廂#',640,4560,.8,'trunk')],
      panel:[['中控臺下方',0,1580,1,'pan'],['中控臺旁（副駕駛側）',200,1640,1,'pan'],['儀表板上方中間',0,1240,1.3,'dash'],['方向盤左下方',-690,1520,1,'pan'],['副駕駛前方手套箱',450,1315,1,'glove']],
      clip:LR('尾門#（夾式）',720,4760,1.7,'clip'),mag:[...LR('車頂#（吸盤式）',400,3000,1.95,'mag'),['車頂中間（吸盤式）',0,3000,1.95,'mag']],hood:LR('引擎蓋#（夾式）',760,820,1.15,'clip'),
      gps:[['儀表板中間（靠前擋風玻璃）',0,1000,1.3,'dash'],['儀表板左側（靠前擋風玻璃）',-600,1100,1.3,'dash'],['車頂前方（磁吸）',0,1760,1.95,'roof'],['車頂中間（磁吸）',0,3000,1.95,'roof'],['車頂後方（磁吸）',0,4300,1.95,'roof'],...LR('車頂#（磁吸）',530,2700,1.93,'roof'),...LR('引擎蓋#（磁吸）',480,650,1.08,'bonnet')],
      wifi:[...LR('後座窗邊#',760,3080,1.4,'win').reverse(),['前座中間',0,2180,1,'mid'],['儀表板左側（靠前擋風玻璃）',-600,1100,1.3,'dash']],
      bat:[...LR('引擎室#',560,440,.9,'bay').reverse(),['駕駛座下面',-380,2100,.6,'seat']],
      seats:[[-390,2100],[390,2100]],bench:[[0,3080,1360],[0,4020,1360]],steer:[-390,1600],dash:[1000,1330],
      body:[[0,0],[460,12],[720,72],[860,200],[920,420],[942,760],[950,1300],[950,3000],[950,4300],[936,4720],[880,4910],[700,4985],[350,4999],[0,5000]],
      green:[[0,740],[420,762],[716,850],[846,1010],[868,1400],[874,2600],[874,3900],[850,4500],[780,4760],[420,4826],[0,4834]],
      roof:[[0,1440],[380,1452],[640,1505],[714,1690],[730,2800],[722,4000],[676,4440],[420,4530],[0,4544]],
      hoodL:[[0,170],[460,190],[680,280],[760,450],[790,640],[796,820]],lid:null,pil:[[[828,980],[655,1520]],[[872,2380],[728,2380]],[[874,3500],[726,3500]],[[820,4640],[672,4450]]],tail:'後車廂'}
  };
  /* 沿著點畫平滑曲線（Catmull–Rom），車身才不會有稜角；close＝頭尾相接 */
  function curve(p,close,n=5){const o=[],N=p.length,at=i=>close?p[(i+N)%N]:p[Math.min(N-1,Math.max(0,i))];
    for(let i=0;i<(close?N:N-1);i++){const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];for(let k=0;k<n;k++){const t=k/n,t2=t*t,t3=t2*t;o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3)))}}
    if(!close)o.push(p[N-1]);return o}
  const mir=p=>[...p,...p.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  /* 圓角長方形（四個角各取 4 點；用上面的曲線公式畫直角會往外凸） */
  const box=(x0,y0,x1,y1,r=0)=>[[x1-r,y0+r,-90],[x1-r,y1-r,0],[x0+r,y1-r,90],[x0+r,y0+r,180]].flatMap(([x,y,a])=>(r?[0,30,60,90]:[0]).map(k=>{const q=(a+k)*Math.PI/180;return [x+r*Math.cos(q),y+r*Math.sin(q)]}));
  /* 車身的線條（還沒放設備）。L＝圖層、f＝填色、c＝封閉；texts＝區域名稱 */
  function shape(type){const s=T[type],o=[],P=(pts,L,f,c=true,w=1)=>o.push({pts,L,f,c,w}),two=(pts,...r)=>{P(pts,...r);P(pts.map(([x,y])=>[-x,y]),...r)},hw=s.W/2,mt=s.green[4][1];
    for(const y of s.ax)two(box(hw-250,y-320,hw-30,y+320,60),'C_WHEEL','cwheel');
    two(curve([[hw-40,s.dash[0]-30],[hw+150,s.dash[0]-40],[hw+165,s.dash[0]+50],[hw+20,s.dash[0]+80]],true,3),'C_BODY','cbody');
    if(s.bed){const [y0,y1,b]=s.bed;P(box(-330,s.L*.32,330,y1-60),'C_HID',null);P(box(-b,y0,b,y1,30),'C_BODY','cbody',true,1.5);P(box(-b+45,y0+60,b-45,y1-45),'C_LINE','cbed');for(let y=y0+260;y<y1-100;y+=240)P([[-b+45,y],[b-45,y]],'C_FAINT',null,false);P([[-b,y0+60],[b,y0+60]],'C_BODY',null,false,1.5)}
    P(curve(mir(s.body),true,4),'C_BODY','cbody',true,1.6);
    if(s.hoodL)two(curve(s.hoodL,false,4),'C_LINE',null,false);
    if(s.lid)P(curve(mir(s.lid),true,3),'C_LINE',null);
    if(s.box){const [y0,y1,b]=s.box;P(box(-b,y0,b,y1,30),'C_LINE','cbed');for(let y=y0+220;y<y1-60;y+=220)P([[-b,y],[b,y]],'C_FAINT',null,false);two(box(b-150,s.ax[1]-330,b,s.ax[1]+330,40),'C_LINE','cbody')}
    P(curve(mir(s.green),true,4),'C_GLASS','cglass');
    /* 車內：玻璃內緣往裡縮，看得出哪裡是座艙 */
    for(const [a,b] of s.pil)two([a,b],'C_BODY',null,false,1.4);
    P(curve([[-hw+190,s.dash[1]-60],[-hw+190,s.dash[0]+70],[-300,s.dash[0]+10],[300,s.dash[0]+10],[hw-190,s.dash[0]+70],[hw-190,s.dash[1]-60],[260,s.dash[1]],[150,s.dash[1]+170],[-150,s.dash[1]+170],[-260,s.dash[1]]],true,4),'C_LINE','cdash');
    for(const [x,y,w=480] of [...s.seats,...s.bench]){P(box(x-w/2,y-250,x+w/2,y+230,90),'C_SEAT','cseat');P(box(x-w/2+10,y+190,x+w/2-10,y+330,60),'C_SEAT','cseat')}
    if(!s.bed)P(box(-75,s.seats[0][1]-120,75,s.seats[0][1]+330,40),'C_LINE','cdash');
    if(s.eng)P(box(...s.eng,40),'C_HOT',null);
    /* 頭燈、尾燈：一眼看得出哪邊是車頭 */
    const lt=(L,f)=>two(curve(L,true,3),'C_LINE',f);if(s.bed){lt([[hw-250,18],[hw-70,30],[hw-40,120],[hw-240,70]],'chead');two(box(s.bed[2]-260,s.L-40,s.bed[2]-40,s.L,12),'C_LINE','ctail')}
    else{const b=s.body;lt([[b[3][0]-150,b[3][1]-40],[b[4][0]-60,b[4][1]-60],[b[4][0]-60,b[4][1]+90],[b[3][0]-120,b[3][1]+60]],'chead');lt([[hw-210,s.L-70],[hw-60,s.L-190],[hw-55,s.L-330],[hw-150,s.L-200]],'ctail')}
    P(Array.from({length:28},(_,i)=>[s.steer[0]+185*Math.cos(i*Math.PI/14),s.steer[1]+120*Math.sin(i*Math.PI/14)]),'C_SEAT',null,true,1.8);
    P(curve(mir(s.roof),true,4),'C_HID',null);
    return {o,texts:[...(s.hoodL?[['引擎室',0,s.hoodL[0][1]+330]]:[]),[s.tail,0,s.bed?s.bed[0]+2500:s.box?s.box[1]-420:s.lid?4330:(s.roof[s.roof.length-1][1]+s.green[s.green.length-1][1])/2+45],...(s.eng?[['引擎在',(s.eng[0]+s.eng[2])/2,s.eng[1]+190],['座椅下',(s.eng[0]+s.eng[2])/2,s.eng[1]+330]]:[])]}}
  /* ---------- 設備 ---------- */
  /* f＝x.car 裡的欄位；k＝清單與照片分類的代號（改名會讓舊照片失去分類）；L＝圖層；ln＝接到主機的那條線 */
  const DEV=[{f:'host',k:'chost',n:'主機',L:'C_HOST'},{f:'panel',k:'cpanel',n:'控制面板',L:'C_PANEL',ln:'面板線'},{f:'ant',k:'cant',n:'無線電天線',L:'C_ANT',ln:'饋線'},
    {f:'gps',k:'cgps',n:'GPS 天線',L:'C_GPS',ln:'GPS 線'},{f:'wifi',k:'cwifi',n:'WiFi 天線',L:'C_WIFI',ln:'WiFi 線'},{f:'bat',k:'cpwr',n:'電瓶',L:'C_PWR',ln:'電源線'}];
  const byF=Object.fromEntries(DEV.map(d=>[d.f,d]));
  const PWR=['直接接電瓶','從保險絲盒拉（先確認電流夠不夠）'],GAP=1,PMAX=5;/* 天線之間至少 1 m、面板線最長 5 m：使用者訂的規則 */
  const size=x=>{const t=T[x.car.type];return {L:x.car.L||t.L,W:x.car.W||t.W}};
  /* 兩個設備的直線距離（m），高低差也算：貨車車頂的天線離儀表板，水平只有 0.7 m，實際上超過 1 m */
  const dist=(a,b)=>Math.hypot((a.x-b.x)/1000,(a.y-b.y)/1000,a.z-b.z);
  /* 某一項的候選位置，建議的排前面。天線照使用者訂的順序：夾在後車廂 → 吸盤 → 引擎蓋，每一組都先排和主機同一側的（hs＝主機在哪一側） */
  function list(t,f,hs){const s=T[t];if(!s)return [];if(f!=='ant')return s[f];
    const near=L=>L.map((o,i)=>[o,Math.sign(o[1])===hs?0:o[1]===0?1:2,i]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]).map(q=>q[0]);return [...near(s.clip),...near(s.mag),...near(s.hood)]}
  /* GPS 的位置分成車內、車外兩組（選單用）；自己打的不分組 */
  const OUT=new Set(['roof','lid','bonnet','bed','mir']);
  const inOut=(t,n)=>{const o=(T[t]?T[t].gps:[]).find(q=>q[0]===n);return o?OUT.has(o[4])?'車外':'車內':''};
  /* 每一項現在用哪個位置：選過的照選的，還沒選的用建議（ok:false）。建議會跟著前面選的走：主機 → 天線 → GPS → WiFi
   * own＝自己打的文字，圖上沒有對應的座標：先放在建議的位置，由使用者用方向鍵移過去 */
  function plan(x){const c=x.car,s=T[c.type];if(!s)return null;const {L,W}=size(x),kx=W/s.W,ky=L/s.L,P={},S={},pt=o=>({x:o[1]*kx,y:o[2]*ky,z:o[3],how:o[4]});
    const use=(f,A,good)=>{const sg=(good&&A.find(o=>good(pt(o))))||A[0],hit=A.find(o=>o[0]===c[f]),p=pt(hit||sg),mv=(c.pos&&c.pos[f])||[0,0];S[f]=sg[0];
      P[f]={...p,x:p.x+mv[0],y:p.y+mv[1],at:c[f]||sg[0],ok:!!c[f],own:!!c[f]&&!hit}};
    use('host',s.host);const hs=Math.sign(Math.round(P.host.x))||1;use('ant',list(c.type,'ant',hs));
    use('gps',s.gps,p=>dist(p,P.ant)>=GAP);use('wifi',s.wifi,p=>dist(p,P.ant)>=GAP&&dist(p,P.gps)>=.4&&dist(p,P.host)>=.3);use('panel',s.panel);use('bat',s.bat);
    return {L,W,hs,P,S,rail:s.rail*kx}}
  /* 選單的順序：建議的放第一個 */
  function opts(x,f){const y=plan(x);if(!y)return [];const L=list(x.car.type,f,y.hs).map(o=>o[0]);return [y.S[f],...L.filter(n=>n!==y.S[f])]}
  /* 線的走法：設備 → 車門邊的門檻 → 主機旁邊。面板到座椅附近的主機走中央扶手。
   * 長度＝圖上的路徑＋高低差，再多抓一成、加 0.3 m 接頭，進位到半公尺。只是估算，實際以現場拉過為準 */
  const ZR=.35;
  function cables(x,y=plan(x)){if(!y)return [];const H=y.P.host;let i=0;
    return DEV.filter(d=>d.ln).map(d=>{const a=y.P[d.f],mid=d.f==='panel'&&Math.abs(a.x)<260&&H.how!=='trunk',s=Math.sign(Math.round(a.x))||y.hs,off=mid?0:i++,rx=mid?a.x:s*(y.rail-off*48),hy=H.y+(mid?-110:(off-1.5)*52);
      const pts=[[a.x,a.y],[rx,a.y],[rx,hy],[H.x,hy]].filter((p,j,A)=>!j||Math.hypot(p[0]-A[j-1][0],p[1]-A[j-1][1])>1);
      const m=pts.slice(1).reduce((t,p,j)=>t+Math.hypot(p[0]-pts[j][0],p[1]-pts[j][1]),0)/1000+(mid?Math.abs(a.z-H.z):Math.abs(a.z-ZR)+Math.abs(H.z-ZR));
      return {f:d.f,n:d.ln,L:d.L,pts,len:Math.ceil((m*1.1+.3)*2)/2,ok:a.ok&&H.ok}})}
  const lenOf=(x,f)=>(cables(x).find(c=>c.f===f)||{}).len;
  const m1=v=>v.toFixed(1).replace(/\.0$/,'');
  /* 要改的地方：f＝哪一項 */
  function warns(x){const y=plan(x);if(!y)return [];const P=y.P,o=[],g=dist(P.gps,P.ant),w=dist(P.wifi,P.ant),pl=lenOf(x,'panel');
    if(g<GAP)o.push({f:'gps',s:`GPS 離無線電天線只有 ${m1(Math.floor(g*10)/10)} m，要 1 m 以上，不然發射時會干擾定位。`});
    if(w<GAP)o.push({f:'wifi',s:`WiFi 離無線電天線只有 ${m1(Math.floor(w*10)/10)} m，要 1 m 以上。`});
    if(pl>PMAX)o.push({f:'panel',s:`面板線約 ${m1(pl)} m，超過 5 m：主機或面板要靠近一點。`});
    for(const d of DEV)if(P[d.f].own&&!(x.car.pos&&x.car.pos[d.f]))o.push({f:d.f,s:`「${P[d.f].at}」是自己打的位置：到「平面圖」用方向鍵移到實際的地方，線長才會準。`});
    return o}
  /* 每一種裝法要注意的事 */
  const HOW={
    host:{seat:'先把座椅前後推到底，確認壓不到主機和線；不要擋住椅子下面的出風口。',trunk:'固定在鐵板上，旁邊留空間散熱、不要被行李壓到；離電瓶遠，電源線比較長。',
      wall:'先量椅背後面的空間：主機厚約 5 公分，還要留接頭和散熱的位置。',hot:'靠近引擎，先看座椅下面有沒有空間、會不會太熱。'},
    panel:{pan:'駕駛伸手按得到、不擋視線。不可以裝在安全氣囊的蓋子上，或氣囊彈出來會碰到的地方。',dash:'不要擋到前方視線。不可以裝在安全氣囊的蓋子上，或氣囊彈出來會碰到的地方。',
      glove:'副駕駛座的安全氣囊通常就在手套箱上方的儀表板裡：面板要裝在手套箱的蓋子上或裡面，不可以裝在它上方那一塊；有些車膝蓋前面也有氣囊，先看車主手冊。開車時駕駛按不到，由副駕駛操作。裝好後手套箱要還能開關。'},
    ant:{clip:'夾片的螺絲要鎖到鐵板（把那一點漆刮掉），裝好用電表量天線座和車身有沒有通；刮掉漆的地方要防鏽。',mag:'車頂要是鐵的才吸得住（鋁、玻璃、塑膠的不行）；底下擦乾淨，線從車門邊進去不要被夾壞，洗車前先拿下來。'},
    gps:{dash:'要看得到天空，上面不要放東西。前擋的隔熱紙如果含金屬會擋住訊號，就改放車外。',shelf:'要看得到天空，上面不要放東西。後擋的隔熱紙如果含金屬會擋住訊號，就改放車外。',roof:'看得到整片天空，訊號最好。車頂要是鐵的才吸得住；線從車門邊進去，不要被夾壞，洗車前先拿下來。',
      lid:'貼在鐵板上，離後擋玻璃 10 公分以上；線從後車廂的膠條邊進去，開關幾次，確認不會夾到。',bonnet:'引擎的熱會傳上來，先確認這顆天線耐得住；引擎蓋要是鐵的才吸得住（有些車是鋁的）。線要避開會動、會燙的地方。',
      bed:'裝在貨物撞不到的地方，上面不要被遮住；線穿過鐵板的孔要加橡膠護套，再補防水膠。',mir:'鎖在支架上面、朝天空；線從車門邊進去，留一點長度，開關門才不會拉斷。'},
    wifi:{shelf:'裝在車內高一點、旁邊沒有鐵板擋住的地方；不要曬到太陽。',win:'裝在車內高一點、旁邊沒有鐵板擋住的地方；不要曬到太陽。',mid:'不要放進鐵盒裡，上面不要堆東西。',dash:'不要曬到太陽；不可以放在安全氣囊的蓋子上。'},
    bat:{bay:'每臺車的電瓶位置不同，打開引擎蓋看過再選。',trunk:'有些車的電瓶在後車廂，看過再選。',under:'每臺車的電瓶位置不同，看過車身兩側再選。',seat:'有些車的電瓶在座椅下面，看過再選。'}};
  /* 選了這個位置就一定要講的（平面圖頁有完整說明）：會勘清單和架設報告都會印出來 */
  const MUST={glove:'裝在手套箱的蓋子上或裡面，不可以裝在它上方的儀表板（安全氣囊通常在那裡）。',bonnet:'引擎的熱會傳上來，先確認天線耐得住。'};
  const must=(x,f)=>{const y=plan(x),p=y&&y.P[f];return p&&!p.own&&MUST[p.how]||''};
  const PTIP='電源線直接接電瓶，保險絲裝在電瓶旁邊、愈近愈好；穿過鐵板的地方加橡膠護套。';
  const ENG='這種車的引擎多半在副駕駛座下面，所以先建議放座椅後面。';
  /* 選到一項時的說明：為什麼放這裡、要注意什麼 */
  function tip(x,f){const y=plan(x);if(!y)return '';const p=y.P[f],s=T[x.car.type],o=[];
    if(f==='host'&&s.eng)o.push(ENG);
    if(f==='ant'&&!p.own&&Math.sign(Math.round(p.x))===y.hs)o.push('和主機同一側，饋線最短。');
    if(f==='gps')o.push(`離無線電天線約 ${m1(dist(p,y.P.ant))} m（要 1 m 以上）。`);if(f==='wifi')o.push(`離無線電天線約 ${m1(dist(p,y.P.ant))} m（要 1 m 以上）。`);
    if(!p.own&&HOW[f][p.how])o.push(HOW[f][p.how]);if(f==='bat')o.push(PTIP);return o.join('')}
  /* 材料：長度已含一成餘裕 */
  function bom(x){const y=plan(x);if(!y)return [];const C=cables(x,y),a=y.P.ant.at,k=/夾式/.test(a)?'夾式':/吸/.test(a)?'吸盤式':'';
    return [{name:'天線座',spec:k,n:1,unit:'組',note:a},...C.map(c=>({name:c.n,spec:c.f==='bat'?'紅、黑各一條':'',n:c.len,unit:'m',note:c.f==='bat'?'每一條的長度；線徑照原廠手冊':c.f==='panel'?'最長 5 m':''})),
      {name:'保險絲座（防水）',spec:'',n:1,unit:'組',note:'裝在電瓶正極旁邊；負極線也接到電瓶的話，負極再加一組'},{name:'橡膠護套',spec:'',n:1,unit:'個',note:'電源線穿過鐵板的地方，照實際孔徑'}]}
  /* 還沒選的項目：f＝欄位、v＝建議值（最後一個是電從哪裡拉） */
  function left(x){const y=plan(x);if(!y)return [];return [...DEV.filter(d=>!x.car[d.f]).map(d=>({f:d.f,n:d.n,v:y.S[d.f]})),...(x.car.pwr?[]:[{f:'pwr',n:'電從哪裡拉',v:PWR[0]}])]}
  /* 換車種：原本選的位置在新的車種沒有、或變成靠近引擎，就清掉重選（自己打的留著）；移動過的距離也歸零。回傳清掉哪幾項 */
  function retype(x,t){const c=x.car,old=c.type,out=[],at=(t,d)=>list(t,d.f,1).find(o=>o[0]===c[d.f]);if(old!==t)c.pos={};
    if(T[t]&&old!==t)for(const d of DEV){const n=at(t,d);if(at(old,d)&&(!n||n[4]==='hot')){c[d.f]='';out.push(d.n)}}
    c.type=T[t]?t:'';return out}
  /* 移動圖上的設備（mm）：不超出車身太多。沒選過的項目，動了就算選了建議的位置。回傳有沒有動到 */
  function move(x,f,dx,dy){const y=plan(x);if(!y||!y.P[f])return false;const p=y.P[f],c=x.car,q=c.pos[f]||[0,0],lim=(v,a,b)=>Math.min(b,Math.max(a,v)),ex=y.W/2+150;
    const nx=lim(p.x+dx,Math.min(-ex,p.x),Math.max(ex,p.x)),ny=lim(p.y+dy,0,y.L);if(Math.abs(nx-p.x)+Math.abs(ny-p.y)<1)return false;
    if(!c[f])c[f]=y.S[f];c.pos={...c.pos,[f]:[Math.round(q[0]+nx-p.x),Math.round(q[1]+ny-p.y)]};return true}
  const missing=x=>[x.car.type?'':'車種',x.car.plate?'':'車牌',RADIO.unitLabel(x.unit)?'':'單位',x.sv.date?'':'日期',...(x.car.type?left(x).map(q=>q.n):[])].filter(Boolean);
  /* 架設報告的內容（Word 與 PDF 共用）。還沒選的位置照建議印，註明尚未確認 */
  function report(x,ph){const {t,NA,pairs,span}=REPORT,B=[],H=REPORT.heads(B),y=plan(x),c=x.car,w=(l,v,wide)=>[l,t(v)||NA,wide],opt=(l,v)=>t(v)?[[l,t(v)]]:[],nt='（建議，尚未確認）';
    const memo=()=>{if(t(x.sv.note)){H('備註');B.push({t:'p',s:t(x.sv.note)})}
      H('注意事項');B.push({t:'list',items:['主機、面板、線路都要避開安全氣囊的蓋子和彈出範圍；拆飾板、走線前先看車輛的車主手冊。',PTIP+'負極接電瓶或車身鐵件，照設備原廠手冊。','天線之間保持 1 m 以上；發射時車外的人不要靠近天線。','裝好後要測：通話、GPS 定位、WiFi 連線，以及引擎發動時有沒有雜音。']});};
    B.push({t:'title',s:'無線電車裝臺架設報告'});H('基本資料');
    B.push({t:'kv',rows:pairs([w('車牌號碼',c.plate),w('設備編號',x.code),w('單位',RADIO.unitLabel(x.unit),1),w('車種',y?T[c.type].n:''),w('廠牌車型',c.make),w('設備型號',x.model),w('日期',x.sv.date),...opt('主機序號',x.sn),...opt('面板型號',x.head),...opt('安裝日期',x.installed)])});
    if(y){const C=cables(x,y);H('架設位置');B.push({t:'table',head:['項次','項目','位置與作法','照片'],w:[8,20,58,14],al:'cllc',rows:STEPS.map((s,i)=>{const d=DEV[i],p=y.P[d.f],l=C.find(q=>q.f===d.f);
        return [String(i+1),s.n,[(d.f==='bat'?'電瓶在':'')+p.at+(p.ok?'':nt),d.f==='bat'?`${t(c.pwr)||PWR[0]+nt}`:'',l?`${l.n}約 ${m1(l.len)} m`:'',must(x,d.f)].filter(Boolean).join('\n'),span(ph.filter(q=>q.k===s.k).map(q=>q.n))||'—']})});
      memo();H('車子平面圖');B.push({t:'plan',alt:'車子平面圖',h:13});B.push({t:'p',s:`${T[c.type].n}，車長 ${y.L} mm、車寬 ${y.W} mm${c.L&&c.W?'':'（沒填的用一般車款的參考尺寸）'}。車頭朝上，左邊是駕駛座。`,small:1});
      H('材料（估算）');B.push({t:'table',head:['品名','規格','數量','說明'],w:[25,17,14,44],al:'llrl',rows:bom(x).map(b=>[b.name,b.spec||'—',`${m1(b.n)} ${b.unit}`,b.note||'—'])});
      const wa=warns(x);if(wa.length)B.push({t:'list',items:wa.map(q=>q.s)});B.push({t:'p',s:'線長照圖上的走法估算，已多抓一成；裁線前請先在車上拉過一次。',small:1})}
    else memo();
    if(ph.length)B.push({t:'photos',s:'附件　現場照片',items:ph});return B}
  const STEPS=[['chost','主機','主機','host','放在哪裡'],['cpanel','控制面板','面板','panel','裝在哪裡'],['cant','無線電天線','天線','ant','架在哪裡'],['cgps','GPS 天線','GPS','gps','裝在哪裡'],['cwifi','WiFi 天線','WiFi','wifi','裝在哪裡'],['cpwr','電源（接電瓶）','電源','bat','電瓶在哪裡']]
    .map(([k,n,s,f,l])=>({k,n,s,f:[{p:'car.'+f,l,o:x=>opts(x,f)},...(f==='bat'?[{p:'car.pwr',l:'電從哪裡拉',o:PWR}]:[])]}));
  const str=n=>['s',n];
  RADIO.addKind('car',{n:'車裝臺',pre:'APX6500-V',steps:STEPS,
    F:{'car.type':str(10),'car.plate':str(20),'car.make':str(40),'car.L':['n',2000,15000],'car.W':['n',1000,3500],...Object.fromEntries([...DEV.map(d=>d.f),'pwr'].map(f=>['car.'+f,str(40)]))},
    init(x){x.car={type:'',plate:'',make:'',L:null,W:null,pwr:'',pos:{}};for(const d of DEV)x.car[d.f]=''},
    clean(x,o){const c=x.car,q=o.car&&typeof o.car==='object'&&o.car.pos;if(!Object.hasOwn(T,c.type))c.type='';
      for(const d of DEV){const v=q&&typeof q==='object'&&Object.hasOwn(q,d.f)&&q[d.f];if(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)&&(v[0]||v[1]))c.pos[d.f]=v.map(n=>Math.round(Math.min(6000,Math.max(-6000,n))))}},
    words:x=>[x.car.plate,x.car.make,x.car.type?T[x.car.type].n:''],
    /* 複製到下一臺：同款車的裝法通常一樣，位置留著；車牌是那一臺車自己的 */
    renew(x){x.car.plate=''}});
  /* 符號大約多大（mm，由中心算起），平面圖的牽線停在這個距離 */
  const R={host:140,panel:105,ant:70,gps:90,wifi:70,bat:130};
  return {T,DEV,byF,R,PWR,GAP,PMAX,shape,curve,box,size,plan,opts,inOut,cables,lenOf,warns,tip,must,bom,left,retype,move,missing,report,m1,dist,ENG};
})();
/*@@PURE-END*/
/* ---------- 車裝臺的圖層與顏色：線的顏色和設備一樣，看顏色就知道是哪一條 ---------- */
Object.assign(FILL,{cbody:'#EEF2F6',cglass:'#DCEAF3',cseat:'#FFFFFF',cdash:'#E2E8EF',cwheel:'#C3CCD6',cbed:'#F8FAFC',chead:'#FFF6D6',ctail:'#F9D9D4',cdev:'#FFFFFF'});
Object.assign(TH_DARK.f,{cbody:'#1A2E4B',cglass:'#24476B',cseat:'#16294A',cdash:'#1E3658',cwheel:'#0A1424',cbed:'#13233C',chead:'#E9D9A0',ctail:'#A8453C',cdev:'#0D1B2E'});
Object.assign(LS,{C_BODY:{s:'#1B2430',w:1,c:7},C_LINE:{s:'#6B7785',w:.7,c:8},C_FAINT:{s:'#AEB6BF',w:.5,c:9},C_GLASS:{s:'#4A6A85',w:.8,c:4},C_SEAT:{s:'#6B7785',w:.8,c:8},C_WHEEL:{s:'#6B7785',w:.6,c:8},C_HID:{s:'#8A96A3',w:.7,dash:1,c:9},C_HOT:{s:'#C0392B',w:1,dash:1,c:1},
  C_HOST:{s:'#0B7285',w:1.4,c:4},C_PANEL:{s:'#7C3AED',w:1.4,c:6},C_ANT:{s:'#C0262D',w:1.4,c:1},C_GPS:{s:'#1F7A4D',w:1.4,c:3},C_WIFI:{s:'#2563EB',w:1.4,c:5},C_PWR:{s:'#A16207',w:1.4,c:2},C_INV:{s:'#FFFFFF',w:1,c:7}});
Object.assign(TH_DARK.s,{C_BODY:'#DCE6F2',C_LINE:'#7F95AE',C_FAINT:'#2C4666',C_GLASS:'#6FA8D6',C_SEAT:'#8FA8C2',C_WHEEL:'#5C7896',C_HID:'#6F89A6',C_HOT:'#FF8A65',
  C_HOST:'#7FE3F2',C_PANEL:'#D6A8FF',C_ANT:'#FF7B7B',C_GPS:'#3DDC97',C_WIFI:'#6CB4FF',C_PWR:'#FFD166',C_INV:'#0D1B2E'});
Object.assign(AIA,{C_BODY:'Q-VHCL-BODY',C_LINE:'Q-VHCL-DETL',C_FAINT:'Q-VHCL-DETL',C_GLASS:'Q-VHCL-GLAZ',C_SEAT:'Q-VHCL-SEAT',C_WHEEL:'Q-VHCL-DETL',C_HID:'Q-VHCL-HIDN',C_HOT:'Q-VHCL-HIDN',
  C_HOST:'T-COMM-EQPM',C_PANEL:'T-COMM-PANL',C_ANT:'T-COMM-ANTN',C_GPS:'T-COMM-GPS',C_WIFI:'T-DATA',C_PWR:'E-POWR-CIRC',C_INV:'T-COMM-EQPM'});
const carShort=f=>CAR.byF[f].k==='cpwr'?'電瓶':RADIO.stepBy[CAR.byF[f].k].s;
/* 設備符號：主機、面板、電瓶照實際大小（APX 6500 主機約 18×22 公分），天線是示意。填滿＝確認過，空心＝還是建議 */
function carSym(d,f,p,L){const {x,y}=p,I=p.ok?'C_INV':L,F=p.ok?'k'+f:'cdev',b=(w,h,r)=>d.poly(CAR.box(x-w/2,y-h/2,x+w/2,y+h/2,r),L,F,true,1.3);
  if(f==='host'){b(190,226,18);for(const k of [-50,0,50])d.line(x+k,y-80,x+k,y+80,I,.8)}
  else if(f==='panel'){b(200,84,20);d.poly(CAR.box(x-70,y-24,x+30,y+24,6),I,null,true,.8);d.circle(x+68,y,16,I)}
  else if(f==='bat'){b(250,176,14);d.line(x-85,y,x-35,y,I,1.2);d.line(x-60,y-25,x-60,y+25,I,1.2);d.line(x+35,y,x+85,y,I,1.2)}
  else if(f==='gps'){b(120,120,30);d.circle(x,y,22,I);for(const [a,c] of [[0,-1],[0,1],[-1,0],[1,0]])d.line(x+a*34,y+c*34,x+a*52,y+c*52,I)}
  else{d.circle(x,y,44,L,F);const arc=(r,a0,a1)=>d.poly(Array.from({length:9},(_,i)=>{const a=(a0+(a1-a0)*i/8)*Math.PI/180;return [x+r*Math.cos(a),y+r*Math.sin(a)]}),L,null,false,.8);
    if(f==='ant')for(const r of [88,134])for(const a of [0,180])arc(r,a-42,a+42);else for(const r of [86,132,178])arc(r,-132,-48)}}
/* 車身。flat＝車頭朝左（清單上面那張橫的小圖） */
function carBody(d,x,o){const y=CAR.size(x),t=CAR.T[x.car.type],kx=y.W/t.W,ky=y.L/t.L,M=o.flat?([a,b])=>[b*ky,-a*kx]:([a,b])=>[a*kx,b*ky],S=CAR.shape(x.car.type);
  for(const q of S.o)d.poly(q.pts.map(M),q.L,q.f,q.c,q.w);if(!o.flat)for(const [n,a,b] of S.texts){const [X,Y]=M([a,b]);d.text(X,Y,n,o.fs*.8,'NOTE')}}
/* 車子平面圖：設備、線路，名稱放在車子兩邊用細線牽過去，不會壓到車子。sel＝選到的那一項；title＝圖上方多印一行（單獨存成圖片時才知道是哪一臺） */
function bCar(x,o={}){const y=CAR.plan(x),m=1520,fs=(y.W+2*m)*.0315,d=new Dw((y.W+2*m)*1.15),hw=y.W/2,C=CAR.cables(x,y),P=y.P;
  carBody(d,x,{fs});d.poly([[-hw-m,0],[-hw-m,0]],'HIT',null);d.poly([[hw+m,0],[hw+m,0]],'HIT',null);
  for(const c of C){d.poly(c.pts,c.L,null,false,c.f===o.sel?1.9:1.1);if(!c.ok)kDash(d)}
  for(const q of CAR.DEV)carSym(d,q.f,P[q.f],q.L);
  /* 中間的設備（面板、GPS）往字比較少的那一邊 */
  const side={1:[],[-1]:[]},mk=f=>{const p=P[f],ls=KIT.wrap(p.at,9),l=C.find(c=>c.f===f);return {f,p,y:p.y,ls,len:l&&l.len,h:fs*(1.25+ls.length*1.1+(l?1.1:0))}},rest=[];
  for(const q of CAR.DEV){const s=Math.abs(P[q.f].x)<60?0:Math.sign(P[q.f].x),k=mk(q.f);if(s)side[s].push(k);else rest.push(k)}
  const sum=a=>a.reduce((t,q)=>t+q.h,0);for(const k of rest.sort((a,b)=>b.h-a.h))side[sum(side[1])<sum(side[-1])?1:-1].push(k);
  for(const s of [1,-1])for(const q of KIT.stack(side[s],-fs*.5,y.L+fs*.5,fs*.55)){const X=s*(hw+m-fs*8.5),L=CAR.byF[q.f].L,an=s>0?'start':'end',ok=q.p.ok;
      if(q.f===o.sel)d.rect(s>0?X-fs*.4:X-fs*8.2,q.t-fs*.15,fs*8.6,q.h+fs*.3,'FSEL',null,.8);
      /* 牽線停在設備旁邊，不蓋住符號 */
      const ex=s*(hw+70),ey=q.t+fs*.62,dl=Math.hypot(ex-q.p.x,ey-q.p.y),u=1-Math.min(1,CAR.R[q.f]/dl);
      d.poly([[X-s*fs*.3,ey],[ex,ey],[ex+(q.p.x-ex)*u,ey+(q.p.y-ey)*u]],L,null,false,.5);
      let t=q.t+fs;d.text(X,t,carShort(q.f)+(ok?'':'（建議）'),fs*1.08,L,an,0,true);for(const l of q.ls){t+=fs*1.1;d.text(X,t,l,fs*.94,ok?'TEXT':'NOTE',an)}if(q.len){t+=fs*1.1;d.text(X,t,`線約 ${CAR.m1(q.len)} m`,fs*.86,'NOTE',an)}
      kHitBox(d,s>0?X-fs*.4:X-fs*8.2,q.t-fs*.2,s>0?X+fs*8.2:X+fs*.4,q.t+q.h+fs*.2,q.f)}
  if(o.sel&&P[o.sel]){const p=P[o.sel];d.circle(p.x,p.y,190,'FSEL')}
  for(const q of CAR.DEV)kHitBox(d,P[q.f].x-190,P[q.f].y-190,P[q.f].x+190,P[q.f].y+190,q.f);
  d.text(0,-fs*.9,'▲ 車頭',fs,'NOTE');d.text(-hw*.5,y.L+fs*1.5,'駕駛側',fs*.9,'NOTE');d.text(hw*.5,y.L+fs*1.5,'副駕駛側',fs*.9,'NOTE');
  if(o.title)d.text(0,-fs*2.8,[x.car.plate,x.code,CAR.T[x.car.type].n].filter(Boolean).join('　'),fs*1.25,'TEXT','middle',0,true);
  return d}
/* 清單上面那張橫的小圖：選了位置馬上看得到放在車子的哪裡 */
function bCarStrip(x){const y=CAR.plan(x),d=new Dw(y.L),fs=y.L*.034,g=[];carBody(d,x,{flat:true});
  for(const q of CAR.DEV){const p=y.P[q.f],X=p.y,Y=-p.x;d.circle(X,Y,58,q.L,p.ok?null:'cdev');if(p.ok)d.p[d.p.length-1].fill='k'+q.f;g.push({q,p,X,Y,w:tw(carShort(q.f),fs)*1.12,h:fs*1.1})}
  const at=TAGS.place(g.map(a=>({w:a.w,h:a.h,c:TAGS.around({x0:a.X-58,y0:a.Y-58,x1:a.X+58,y1:a.Y+58},a.w,a.h,18)})),{rects:g.map(a=>({x0:a.X-70,y0:a.Y-70,x1:a.X+70,y1:a.Y+70,wt:4})),segs:[]});
  g.forEach((a,i)=>{d.text(at[i][0],at[i][1]+fs*.36,carShort(a.q.f),fs,a.q.L,'middle',0,true);d.p[d.p.length-1].halo=1;kHitBox(d,a.X-170,a.Y-170,a.X+170,a.Y+170,a.q.f)});return d}
for(const d of CAR.DEV){FILL['k'+d.f]=LS[d.L].s;TH_DARK.f['k'+d.f]=TH_DARK.s[d.L]}
/* ---------- 畫面 ---------- */
const carSel=()=>view.kf&&CAR.byF[view.kf]?view.kf:'host';
const carWarn=(x,f)=>CAR.warns(x).filter(w=>!f||w.f===f).map(w=>`<p class="warn" style="margin:0">⚠ ${esc(w.s)}</p>`).join('');
const carName=t=>t?CAR.T[t].n:'';
/* 還沒選車種：看圖選一種 */
const carPick=x=>`<div class="panel pad stack"><b>先選車種</b><p class="note" style="margin:0">選了就會先畫好建議的架設位置，再照實車改。</p>
  <div class="cpick">${Object.keys(CAR.T).map(t=>`<button data-act="carType" data-v="${t}">${toSVG(carThumb(t),0,0,TH_DARK)}<span>${esc(carName(t))}</span></button>`).join('')}</div></div>`;
const carThumb=t=>{const d=new Dw(CAR.T[t].L);carBody(d,{car:{type:t}},{flat:true});return d};
function carInfoHTML(x){const F=stForm(x),{T,N,Dt}=F,c=x.car,t=CAR.T[c.type];
  return `<div class="panel form">
      <label class="fld full"><span>車種</span><select data-kd="type"><option value="">選車種…</option>${Object.keys(CAR.T).map(k=>`<option value="${k}" ${k===c.type?'selected':''}>${esc(carName(k))}</option>`).join('')}</select></label>
      ${T('car.plate','車牌號碼','','fld','autocapitalize="characters"')}${T('car.make','廠牌車型','例：KIA 卡旺')}
      ${F.unit}
      ${T('code','設備編號','例：APX6500-V001','fld','enterkeyhint="done"')}${T('sn','主機序號')}
      ${T('model','設備型號','','fld full')}
      ${T('head','操作面板型號')}${Dt('installed','安裝日期')}
      <label class="fld full"><span>備註</span><textarea data-rs="note" placeholder="例：車鑰匙由誰保管">${esc(x.note)}</textarea></label>
    </div>
    <details class="panel" style="margin-top:10px" data-sec="csz:${x.id}"${isOpen('csz:'+x.id,!!(c.L||c.W))?' open':''}><summary>實車尺寸（選填，圖會照比例畫）</summary><div class="form" style="border-top:1px solid var(--line)">
      ${N('car.L','車長','mm').replace('<input ',`<input placeholder="${t?t.L:''}" `)}${N('car.W','車寬（不含後照鏡）','mm').replace('<input ',`<input placeholder="${t?t.W:''}" `)}
      <p class="note full" style="margin:0">行照或車主手冊查得到。沒填就用一般${esc(t?t.n:'車款')}的尺寸。</p></div></details>
    <button class="b primary" data-act="stTab" data-v="sv" style="margin:14px 0 4px">📋 下一步：選架設位置</button>
    <h2>管理</h2>
    ${stManage(x)}`}
const carAllBtn=x=>{const n=CAR.left(x).length;return n?`<button class="b primary" data-act="carAll" style="margin:10px 0">✓ ${n===7?'全部':`剩下的 ${n} 項`}照建議</button>`:''};
const carLead=x=>{const n=CAR.left(x).length;return `<div id="carlead">${kCan(bCarStrip(x),'carRow','車子上的架設位置','flat')}
    ${n?`<p class="note">${n===7?'現在都是建議的位置（空心的圈），還沒確認':`空心的圈是建議的位置，還有 ${n} 項沒確認`}。看過可以就按下面，不一樣的再改。</p>${carAllBtn(x)}`:'<p class="note">位置都選好了，要移動一點點，到「平面圖」。</p>'}</div>`};
function carPlanHTML(x){const f=carSel(),C=CAR.cables(x),b=CAR.bom(x);
  return `<div id="carcan">${kCan(bCar(x,{sel:f}),'carTap','車子平面圖，點設備可以選取')}</div>
    <div class="panel pad stack" style="margin-top:10px">${carTip(x)}</div>${carAllBtn(x)}
    <h2>線長與材料（估算）</h2>
    <div class="panel pad"><div class="tbl"><table style="min-width:0"><tbody>${b.map(q=>{const c=C.find(z=>z.n===q.name);return `<tr><td>${c?`<i class="ksw" style="background:${TH_DARK.s[c.L]}"></i>`:''}${esc(q.name)}${q.spec?`<br><small style="color:var(--muted)">${esc(q.spec)}</small>`:''}</td><td class="n"><b>${CAR.m1(q.n)}</b> ${esc(q.unit)}</td><td><small style="color:var(--muted)">${esc(q.note)}</small></td></tr>`}).join('')}</tbody></table></div>
      <p class="note" style="margin:6px 0 0">線長照圖上的走法估算，已多抓一成。裁線前先在車上拉一次。</p></div>
    <div class="stack" style="margin:14px 0 30px"><button class="b primary" data-act="stReport">📄 匯出架設報告（Word／PDF）</button>
      <div class="two"><button class="b" data-act="carPNG">存成圖片</button><button class="b" data-act="carDXF">匯出 CAD</button></div></div>`}
function carTip(x){const f=carSel(),p=CAR.plan(x).P[f];return `<div><b>${esc(CAR.byF[f].n)}</b>　${esc(p.at)}${p.ok?'':'　<span class="ktag">建議，還沒確認</span>'}</div>${carWarn(x)}<p class="note" style="margin:0">${esc(CAR.tip(x,f))}</p><p class="note" style="margin:0">方向鍵按一下移 5 公分，按住會一直走。</p>`}
/* 底下固定一排：選哪個設備、放哪裡、方向鍵。不用在圖上拖 */
function carDock(x,t){if(t!=='plan'||!x.car.type)return '';const f=carSel(),p=CAR.plan(x).P[f],mv=x.car.pos[f],L=CAR.opts(x,f),own=p.own?[[p.at,p.at]]:[],GP=f==='gps'?['車內','車外'].map(g=>({g,o:L.filter(o=>CAR.inOut(x.car.type,o)===g).map(o=>[o,o])})):L.map(o=>[o,o]);
  return `<div class="dock"><div class="kd"><div class="kd-s">${kSel('f','選設備',CAR.DEV.map(d=>[d.f,carShort(d.f)]),f)}${kSel('at','放在哪裡',[...(p.ok?[]:[['','建議：'+p.at]]),...own,...GP,['__own','✏️ 自己打…']],p.ok?p.at:'')}</div>
    <div class="kd-n">${kArrows()}<button type="button" class="t" data-act="${p.ok?'carHome':'carOK'}" ${p.ok&&!mv?'disabled':''}>${p.ok?'放回原位':'✓ 確認'}</button></div></div></div>`}
/* 換了內容之後只換看得到的那幾塊；方向鍵按住的時候只換圖，按鈕不能動 */
const carDraw=x=>{const c=$('#carcan');if(c)c.innerHTML=kCan(bCar(x,{sel:carSel()}),'carTap','車子平面圖，點設備可以選取')};
function carSet(x){if(stTabOf(x)==='plan')return kRedraw(x);
  const a=$('#svrows'),b=$('#carlead');if(b)b.outerHTML=carLead(x);if(a){a.innerHTML=svRowsHTML(x);const sp=svProjOf(x);if(sp)loadIds(sp.photos)}svProg(x)}
addUI('car',{sv:'規劃',rep:'架設報告',geo:false,side:x=>x.car.plate||'未填車牌',sub:x=>[carName(x.car.type)||'未選車種',x.car.make].filter(Boolean).join('・'),
  tabs:[['info','車輛資料'],['sv','架設位置'],['plan','平面圖']],next:'🚗 下一步：看平面圖',ph:'例：座椅下面有原廠的線、行李廂要留給裝備',
  head:x=>[x.car.plate||'還沒填車牌，點這裡填',[carName(x.car.type),x.car.make,RADIO.unitLabel(x.unit)].filter(Boolean).join('・')||'還沒填單位'],
  page:(x,t,sp)=>t==='info'?carInfoHTML(x):!x.car.type?carPick(x):t==='plan'?carPlanHTML(x):stSurveyHTML(x,sp),lead:carLead,dock:carDock,
  /* 別臺自己打過的位置，只有同車種才有參考價值 */
  peers:x=>stOf('car').filter(q=>q.car.type===x.car.type),
  grp:(x,q,o)=>q.p==='car.gps'?CAR.inOut(x.car.type,o):'',
  hint:(x,q)=>{const f=q.p.slice(4);return f==='pwr'?CAR.PWR[0]:(CAR.plan(x)||{S:{}}).S[f]||''},
  note(x,q){const f=q.f[0].p.slice(4),l=CAR.lenOf(x,f),y=CAR.plan(x);if(!y)return '';const g=f==='gps'||f==='wifi'?`・離無線電天線 ${CAR.m1(CAR.dist(y.P[f],y.P.ant))} m`:f==='panel'?'（最長 5 m）':f==='bat'?'（紅、黑各一條）':'';
    const u=CAR.must(x,f);return `${l?`<p class="note" style="margin:0">${esc(CAR.byF[f].ln)}約 <b>${CAR.m1(l)} m</b>${g}${u?`<br>${esc(u)}`:''}</p>`:f==='host'&&CAR.T[x.car.type].eng?`<p class="note" style="margin:0">${CAR.ENG}</p>`:''}${carWarn(x,f)}`},
  /* 主機換位置，天線、線長的建議都會跟著變，所以整張清單一起換；換了位置就從那個位置重新移 */
  picked(x,k){delete x.car.pos[k.slice(4)];rTouch(x);carSet(x);return true},
  nud:{step(dx,dy){const x=curSt();if(!CAR.move(x,carSel(),dx*50,dy*50)){toast('已經到邊了');return false}rTouch(x);return true},live(){carDraw(curSt())},end(){carSet(curSt())}},
  report(x,sp){return {miss:CAR.missing(x),less:x.car.type?'，還沒確認的位置會註明是建議':'，也不會有車子平面圖',figs:x.car.type?{plan:repFig(bCar(x))}:{},blocks:ph=>CAR.report(x,ph)}},
  tips:()=>CAR_TIPS});
const CAR_TIPS=`<ol class="note" style="padding-left:18px;margin:0;display:grid;gap:6px">
  <li><b>主機</b>：優先放副駕駛座下面，再來駕駛座下面，再來後車廂。卡旺這種平頭車，引擎多半在副駕駛座下面，先建議放座椅後面。</li>
  <li><b>天線</b>：先夾在後車廂（和主機同一側），再來吸盤式，再來引擎蓋。沒有後車廂蓋的車，夾在尾門、貨斗前緣或貨斗前擋板。</li>
  <li><b>GPS</b>：先放儀表板靠前擋風玻璃的地方，看得到天空。隔熱紙含金屬、收不到訊號時改放車外，車頂最好。離無線電天線 1 m 以上。</li>
  <li><b>WiFi</b>：裝在車內高一點、沒有鐵板擋住的地方，離無線電天線 1 m 以上。</li>
  <li><b>控制面板</b>：駕駛伸手按得到、不擋視線；由副駕駛操作的，可以裝在副駕駛前方手套箱。面板線最長 5 m。</li>
  <li><b>電源</b>：電源線直接接電瓶，保險絲裝在電瓶旁邊、愈近愈好；穿過鐵板的地方加橡膠護套。</li>
  <li><b>安全氣囊</b>：主機、面板、線都不可以裝在氣囊蓋子上，或氣囊彈出來會碰到的地方。</li></ol>
  <p class="note" style="margin:8px 0 0">※ 主機與天線的順序是照單位的作法；其他是一般安裝建議，請照設備原廠手冊和車主手冊施工。</p>`;
Object.assign(ACT,{
  carType(b){const x=curSt();if(x)carType(x,b.dataset.v)},
  carAll(){const x=curSt();if(!x)return;const L=CAR.left(x);for(const q of L)x.car[q.f]=q.v;rTouch(x);carSet(x);toast(`已照建議選好 ${L.length} 項，和實車不一樣的再改`)},
  carTap(b,e){const f=kHit(e);if(f&&f!==carSel()){view.kf=f;carSet(curSt())}},
  carRow(b,e){const f=kHit(e),el=f&&app.querySelector(`[data-svr="${CAR.byF[f].k}"]`);if(el)el.scrollIntoView({block:'center',behavior:'smooth'})},
  carOK(){const x=curSt(),f=carSel();x.car[f]=CAR.plan(x).S[f];rTouch(x);carSet(x)},
  carHome(){const x=curSt();delete x.car.pos[carSel()];rTouch(x);carSet(x)},
  carPNG(){const x=curSt();return kPNG(kFile(x,'車子平面圖'),bCar(x,{title:1}))},
  carDXF(){const x=curSt();return kDXF(kFile(x,'車子平面圖'),bCar(x,{title:1}))}});
function carType(x,t){const gone=CAR.retype(x,t);rTouch(x);const at=scrollY;render();scrollTo(0,at);if(gone.length)toast(`換了車種，${gone.join('、')}的位置要重選`)}
FLD.push((e,t)=>{const k=t.dataset.kd,x=k&&curSt();if(!x||x.kind!=='car')return false;if(e.type!=='change')return true;
  if(k==='type')carType(x,t.value);
  else if(k==='f'){view.kf=t.value;carSet(x)}
  else if(k==='at'){const f=carSel();if(t.value==='__own'){svOwn=x.id+'car.'+f;stTab[x.id]='sv';render();const el=app.querySelector(`[data-rs="car.${f}"]`);if(el)el.scrollIntoView({block:'center'});ownEdit(el)}
    else if(t.value){x.car[f]=t.value;delete x.car.pos[f];rTouch(x);carSet(x)}}
  return true});
