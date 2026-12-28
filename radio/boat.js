/* 船臺：船型、架設位置、船圖（俯視＋側面）、船上才有的規則與說明。建議、線長、報告、畫面和車裝臺共用，在 mob.js。由 tools/build-radio.js 接進無線電大師，丈量大師沒有這一段 */
/*@@PURE-START*/
/* ================= 船臺（純邏輯） =================
 * 座標見 mob.js：船頭朝上，x 往右舷（圖的右邊）為正，z＝離水面高（m）。
 * 船型只是一般的格局，當示意圖用，不是船廠的圖面；使用者填了實船的長寬，就照比例縮放。
 * 和車子不一樣的地方：船上有雷達、磁羅經要避開，電壓可能是 24 V，船體可能是金屬。這些要上船看過才知道，所以不會照建議帶過去（fact）。 */
const BOAT=(()=>{
  const {LR,curve,mir,box,dist,m1}=MOB;
  /* 天線離雷達、GPS 離雷達、主機和面板離磁羅經至少幾公尺；雷達波束上下各幾度。出處在 docs/features.md */
  const FAR={ant:1.2,gps:1,comp:1},BEAM=12.5,RAD=Math.PI/180;
  const HULL=['玻璃纖維（FRP）','鋁合金','鋼'],VOLT=['12 V','24 V'],PWR=['配電盤上專用的開關','直接接電瓶（加保險絲）'],FEED=['走原有的進線孔，重新做防水','新開孔，裝防水電纜固定頭','走桅桿、天線架的管子裡面'],
    GND=['船體不是金屬，不用另外接地','電源負極已經接在船體上','電源負極和船體是分開的'];
  const NO=n=>[[n,0,0,0,'none']];
  /* 每個位置：[名稱, x, y, z, 裝法]。deck 船身外框、top 上層的外框（都只寫右半邊）；side 側面圖（[y, z]；deck 甲板線、keel 船底）；win 大船的俯視圖只畫駕駛艙附近、sw 側面圖畫哪一段、low 側面圖從多高開始畫；rail 線沿著哪裡走、zr 線走多高；ant 分組，前面的先建議 */
  const T={
    rib:{n:'充氣艇',L:6720,W:2550,hull:HULL[0],open:1,rail:620,zr:.55,
      host:[['操控臺櫃內',210,3340,.85,'wet'],['駕駛座椅下面',0,4350,.7,'wet']],
      panel:[['操控臺面右側',250,3640,1.25,'open'],['操控臺面左側',-250,3640,1.25,'open']],
      ant:[LR('天線架#',760,5650,2.4,'arch'),LR('操控臺#的扶手',470,3300,1.5,'rail')],
      gps:[...LR('天線架#',760,5650,2.4,'arch').reverse(),['操控臺上方前緣',0,2880,1.5,'open'],['天線架中間',0,5650,2.4,'arch']],
      wifi:[...LR('操控臺擋風板#',390,2960,1.5,'open'),['天線架中間',0,5650,2.35,'arch']],
      bat:[['操控臺櫃內的電瓶',-230,3350,.75,'batt'],['駕駛座椅下面的電瓶',0,4480,.65,'batt'],['船尾的電瓶箱',-420,5720,.65,'batt']],
      radar:[...NO('沒有雷達'),['天線架上面',0,5650,2.7,'mast']],comp:[['操控臺上面中間',0,3090,1.45,'con'],...NO('沒有磁羅經')],
      deck:[[0,0],[380,70],[780,330],[1070,840],[1230,1550],[1275,2450],[1275,5700],[1230,6420],[1060,6710],[870,6420],[790,6020],[790,6020],[0,6020]],
      side:{tube:[[0,1.05],[480,.94],[1600,.8],[3500,.77],[5200,.77],[6100,.76],[6500,.71],[6700,.59],[6500,.47],[6100,.42],[5200,.42],[3500,.42],[1600,.42],[480,.62]],deck:[[800,.55],[1600,.42],[6000,.42]],keel:[[6000,-.2],[2600,-.2],[1300,.12]],
        cab:[[2950,.78],[3000,1.3],[3180,1.4],[3620,1.22],[3620,.78]],glass:[[[2990,1.32],[3090,1.75],[3150,1.75],[3180,1.4]]],line:[[[5350,.76],[5580,2.3],[5760,2.3],[5960,.76]],[[4000,.78],[4000,1.02],[4680,1.02],[4700,1.4],[4790,1.4],[4790,.78]]],eng:6060,ez:.55}},
    cab:{n:'多功能艇（12 m 級）',L:11860,W:3400,hull:HULL[0],rail:1040,zr:.95,
      host:[...LR('操控臺下方#',780,4220,1.15,'desk'),['後排座椅下面',-640,6850,1.1,'seat'],['駕駛艙後壁',0,7180,1.5,'wall']],
      panel:[...LR('操控臺面#',900,4830,1.8,'con'),['操控臺上方（頂棚內側）',0,4760,2.7,'head']],
      ant:[LR('駕駛艙頂#',1040,6150,3.1,'roof'),LR('雷達架#',1080,7050,3.75,'mast')],
      gps:[['駕駛艙頂前方',0,5150,3.1,'roof'],...LR('駕駛艙頂#',900,5150,3.1,'roof'),['操控臺上靠前擋玻璃',-420,4060,1.85,'dash']],
      wifi:[...LR('駕駛艙側窗#',1040,5560,2.3,'win'),['頂棚內側後方',0,6500,2.8,'head']],
      bat:[['操控臺下方的配電盤',-780,4600,1.05,'dist'],...LR('船尾的電瓶箱#',1050,10250,.7,'batt')],
      radar:[['雷達架中間',0,7050,3.95,'mast'],['駕駛艙頂中間',0,5950,3.35,'roof'],...NO('沒有雷達')],comp:[['操控臺上面中間',0,4240,1.85,'con'],...NO('沒有磁羅經')],
      deck:[[0,0],[0,0],[330,420],[760,1200],[1160,2300],[1450,3700],[1620,5400],[1700,7400],[1700,9700],[1650,10950],[1650,10950],[0,10950]],eng:[-560,0,560],
      top:[[0,3650],[560,3690],[930,3850],[1120,4250],[1160,4800],[1160,7400],[1160,7400],[0,7400]],con:[3930,4900,1060],seats:[[-520,5700,560],[520,5700,560],[-640,6950,900],[640,6950,900]],steer:[520,5020],
      texts:[['前甲板',0,2500],['後甲板',0,8900]],hatch:[[-330,1300,330,1950],[-950,8300,950,9600]],
      side:{deck:[[0,1.85],[2600,1.5],[6500,1.2],[10950,1.1]],keel:[[10950,-.35],[4200,-.55],[2000,-.3],[800,.6]],cab:[[3350,1.42],[4350,3],[7700,3],[7700,2.9],[7430,2.9],[7430,1.16]],
        glass:[[[3950,2.1],[4420,2.82],[5000,2.82],[5000,2.1]],[[5130,2.1],[5130,2.82],[6200,2.82],[6200,2.1]],[[6330,2.1],[6330,2.82],[7250,2.82],[7250,2.1]]],line:[[[6650,3],[6900,3.8],[7200,3.8],[7350,3]],[[250,1.85],[250,2.45],[2900,2.15],[2900,1.48]]],eng:10960,ez:.6}},
    ptl:ship({n:'巡邏艇（35 噸級）',L:22350,W:5120,hull:HULL[1],win:[6500,15400],sw:[4500,18500],a:7700,b:12300,w:1800,zf:2.6,zr:4.7,zm:7.4,
      deck:[[0,0],[0,0],[700,1100],[1500,3000],[2100,5400],[2420,8000],[2540,10500],[2560,13500],[2560,19500],[2480,22350],[2480,22350],[0,22350]],
      side:{deck:[[0,2.7],[3500,2.25],[8500,1.85],[14000,1.65],[22350,1.6]],keel:[[22350,-.5],[6500,-.9],[3000,-.6],[1200,.6]],low:[[6800,1.98],[7100,2.6],[16400,2.6],[16400,1.62]]}}),
    big:ship({n:'巡邏艇（100 噸級）',L:40000,W:7800,hull:HULL[2],win:[13100,22700],sw:[9500,26500],low:2.3,a:14600,b:19400,w:2700,zf:6.1,zr:8.6,zm:12.6,
      deck:[[0,0],[0,0],[900,1700],[2000,4800],[2900,8600],[3500,12500],[3800,17000],[3900,22000],[3900,34000],[3700,40000],[3700,40000],[0,40000]],
      side:{deck:[[0,5.2],[6000,4.3],[13000,3.6],[40000,3]],keel:[[40000,-1.1],[10000,-1.7],[5000,-1.2],[2000,1.4]],low:[[11800,3.65],[12100,6.1],[30500,6.1],[30500,3.22]],line:[[[24000,6.1],[24200,8.2],[26200,8.2],[26400,6.1]]]}})
  };
  /* 兩種巡邏艇的駕駛艙格局一樣，只差大小：a～b＝駕駛艙前後、w＝半寬、zf 地板、zr 艙頂、zm 桅桿橫桿有多高 */
  function ship(o){const {a,b,w,zf,zr,zm,win,side}=o,h=b-a,p=(n,fx,fy,z,k)=>[n,Math.round(w*fx),Math.round(a+h*fy),Math.round(z*100)/100,k],pr=(n,fx,fy,z,k)=>LR(...p(n,fx,fy,z,k)),Y=f=>Math.round(a+h*f),g=(q,r)=>[[q,zr-1.2],[q+(r?0:.07),zr-.3],[q+.2,zr-.3],[q+.2,zr-1.2]].map(([f,z])=>[Y(f),z]);
    return {...o,rail:Math.round(w*.9),zr:zf+.2,
      host:[...pr('操控臺下方#',.7,.15,zf+.45,'desk'),p('通信桌下面',.7,.88,zf+.45,'desk'),p('後壁的設備櫃',-.72,.87,zf+1,'rack')],
      panel:[...pr('操控臺面#',.68,.34,zf+1.1,'con'),p('操控臺上方（頂棚內側）',0,.31,zr-.3,'head'),p('通信桌上面',.7,.72,zf+1,'con')],
      ant:[pr('桅桿橫桿#',.7,.6,zm,'mast'),pr('駕駛艙頂#',.88,.8,zr+.1,'roof')],
      gps:[p('駕駛艙頂前方',0,.43,zr+.1,'roof'),...pr('駕駛艙頂#的欄杆',.86,.34,zr+.9,'rail'),p('操控臺上靠前擋玻璃',-.4,.08,zf+1.35,'dash')],
      wifi:[...pr('駕駛艙側窗#',.92,.46,zf+1.5,'win'),p('頂棚內側後方',0,.8,zr-.2,'head')],
      bat:[p('駕駛艙的配電盤',-.25,.94,zf+1.2,'dist'),p('機艙的電瓶箱',.45,1.45,zf-1.3,'batt')],
      radar:[p('桅桿上面',0,.6,zm-.8,'mast'),p('駕駛艙頂中間',0,.62,zr+.5,'roof'),...NO('沒有雷達')],comp:[p('操控臺上面中間',0,.14,zf+1.3,'con'),p('駕駛艙頂的標準羅經',0,.2,zr+.8,'roof'),...NO('沒有磁羅經')],
      top:[[0,Y(-.03)],[w*.6,Y(-.02)],[w*.9,Y(.04)],[w,Y(.14)],[w,Y(.45)],[w,b],[w,b],[0,b]],con:[Y(.03),Y(.38),w*.9],seats:[-.6,0,.6].map(f=>[w*f,Y(.56),w*.34]),steer:[0,Y(.42)],desk:[[w*.42,Y(.66),w*.97,Y(.98)],[-w*.97,Y(.76),-w*.46,Y(.98)]],
      texts:[['機艙（甲板下）',0,(Y(1.15)+win[1]-400)/2]],hatch:[[-w*.8,Y(1.15),w*.8,win[1]-400]],
      side:{...side,cab:[[Y(-.08),zf],[Y(.1),zr],[Y(1.06),zr],[Y(1.06),zr-.1],[b,zr-.1],[b,zf]],glass:[g(.03),g(.3,1),g(.54,1),g(.77,1)],line:[...(side.line||[]),[[Y(.54),zr],[Y(.58),zm+.1],[Y(.62),zm+.1],[Y(.67),zr]],[[Y(.52),zm],[Y(.68),zm]]]}}}
  const MO=[[0,1],[440,1.05],[600,.72],[440,.25],[380,.1],[360,-1.1],[460,-1.25],[210,-1.25],[180,-.02],[0,.02]];/* 船外機的側面：[往後幾 mm, 比船尾板上緣高幾 m] */
  /* 船的線條。pts＝[橫向, 縱向（船頭往船尾）]：俯視圖的橫向是 x，側面圖的橫向是高度（mm）。L＝圖層、f＝填色、c＝封閉、w＝粗細 */
  function shape(type){const s=T[type],o=[],P=(pts,L,f,c=true,w=1)=>o.push({pts,L,f,c,w}),M=p=>curve(mir(p),true,4),seat=(x,y,w)=>{P(box(x-w/2,y-250,x+w/2,y+230,90),'C_SEAT','cseat');P(box(x-w/2+10,y+190,x+w/2-10,y+330,60),'C_SEAT','cseat')},wheel=([x,y],r)=>P(Array.from({length:28},(_,i)=>[x+r*Math.cos(i*Math.PI/14),y+r*.65*Math.sin(i*Math.PI/14)]),'C_SEAT',null,true,1.8);
    for(const x of [].concat(s.eng||[]))P(box(x-170,10900,x+170,s.L,90),'C_LINE','cwheel');
    if(s.open)P(box(-190,5960,190,6700,90),'C_LINE','cwheel');
    P(M(s.deck),'C_BODY','cbody',true,1.6);
    if(s.open){/* 充氣艇：外圈是氣囊，中間是甲板；操控臺在中間，後面是座椅和天線架 */
      P(M([[0,560],[300,630],[600,980],[760,1700],[790,2500],[790,6020],[790,6020],[0,6020]]),'C_LINE','cbed');P(box(-360,1250,360,1800,60),'C_LINE',null);
      P(box(-430,2960,430,3680,80),'C_LINE','cdash');P(curve([[-470,3080],[-400,2880],[0,2790],[400,2880],[470,3080]],false),'C_GLASS',null,false,1.6);wheel([0,3700],170);seat(0,4350,680);P(box(-820,5590,820,5710,50),'C_HID',null);return {o,texts:[['置物箱',0,1570]]}}
    const [y0,y1]=[s.deck[0][1],s.deck[s.deck.length-1][1]],i=s.W*.045;P(M(s.deck.map(([x,y])=>[x*.91,y0+i*2.2+(y-y0)*(y1-y0-i*3.4)/(y1-y0)])),'C_LINE',null);
    for(const h of s.hatch)P(box(...h,80),'C_LINE',null);P(M(s.top),'C_GLASS','cglass',true,1.3);
    const [c0,c1,cw]=s.con;P(M([[0,c0],[cw*.6,c0+30],[cw*.92,c0+(c1-c0)*.3],[cw,c0+(c1-c0)*.6],[cw,c1],[cw,c1],[0,c1]]),'C_LINE','cdash');
    for(const q of s.desk||[])P(box(...q,40),'C_LINE','cdash');for(const q of s.seats)seat(...q);wheel(s.steer,s.win?230:185);
    P(M(s.top.map(([x,y])=>[x*1.05,y+(y-s.top[0][1])*.035])),'C_HID',null);return {o,texts:s.texts}}
  /* 側面。low＝船身下半部不畫（大船的船身很高，全畫出來設備會擠成一團） */
  function profile(type,low){const s=T[type],q=s.side,o=[],P=(pts,L,f,c=true,w=1)=>o.push({pts:pts.map(([y,z])=>[z*1000,y]),L,f,c,w});
    if(q.eng)P(MO.map(([y,z])=>[q.eng+y,q.ez+z]),'C_LINE','cwheel');for(const l of q.line||[])P(l,'C_BODY',null,false,1.3);if(q.low)P(q.low,'C_LINE','cbody');
    if(low){P([...q.deck,[q.deck[q.deck.length-1][0],low],[0,low]],'HIT','cbody');P(q.deck,'C_BODY',null,false,1.6)}else P([...q.deck,...q.keel],'C_BODY','cbody',true,1.6);
    if(q.tube)P(curve(q.tube,true,4),'C_BODY','cbed',true,1.4);P(q.cab,'C_BODY','cbody',true,1.3);for(const g of q.glass)P(g,'C_GLASS','cglass');return o}
  /* 只留 y0～y1 之間的部分（大船只畫駕駛艙附近）：f＝填色用的封閉圖形，l＝邊線（被切開的地方不畫線，才不會像船到這裡就沒了） */
  function cut(pts,close,y0,y1){const side=(P,v,k)=>P.flatMap((a,i)=>{const b=P[(i+1)%P.length],A=(a[1]-v)*k>=0,B=(b[1]-v)*k>=0,X=()=>[a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1]),v];return A?B?[a]:[a,X()]:B?[X()]:[]});
    const l=[];let cur=null;const N=pts.length;for(let i=0;i<(close?N:N-1);i++){const a=pts[i],b=pts[(i+1)%N],d=b[1]-a[1];let t0=0,t1=1;
      if(d===0){if(a[1]<y0||a[1]>y1){cur=null;continue}}else{const u=(y0-a[1])/d,v=(y1-a[1])/d;t0=Math.max(0,Math.min(u,v));t1=Math.min(1,Math.max(u,v));if(t0>=t1){cur=null;continue}}
      const at=t=>t===0?a:t===1?b:[a[0]+(b[0]-a[0])*t,a[1]+d*t];if(t0>0||!cur)l.push(cur=[at(t0)]);cur.push(at(t1));if(t1<1)cur=null}
    return {f:close?side(side(pts,y0,1),y1,-1):[],l}}
  /* ---------- 設備 ---------- */
  /* f＝x.boat 裡的欄位；k＝清單與照片分類的代號（改名會讓舊照片失去分類）；fact＝船上原本就有的，要上船看過才知道 */
  const DEV=[{f:'host',k:'bhost',n:'主機',L:'C_HOST'},{f:'panel',k:'bpanel',n:'控制面板',L:'C_PANEL',ln:'面板線'},{f:'ant',k:'bant',n:'無線電天線',L:'C_ANT',ln:'饋線'},{f:'gps',k:'bgps',n:'GPS 天線',L:'C_GPS',ln:'GPS 線'},
    {f:'wifi',k:'bwifi',n:'WiFi 天線',L:'C_WIFI',ln:'WiFi 線'},{f:'bat',k:'bpwr',n:'電源（配電盤或電瓶）',L:'C_PWR',ln:'電源線'},{f:'radar',k:'bold',n:'雷達',s:'雷達',L:'C_OLD',fact:1,old:1},{f:'comp',k:'bold',n:'磁羅經',s:'磁羅經',L:'C_OLD',fact:1,old:1}];
  /* 把某一側（1 右舷、-1 左舷）的排到前面，其他順序不變 */
  const bySide=(L,v)=>L.slice().sort((a,b)=>(Math.sign(b[1])===v)-(Math.sign(a[1])===v));
  const list=(s,f,hs)=>f==='ant'?s.ant.flatMap(L=>bySide(L,hs)):s[f];
  /* 在不在雷達的波束裡：從雷達看過去，上下 12.5° 以內 */
  const inBeam=(p,r)=>!p.off&&!r.off&&Math.atan2(Math.abs(p.z-r.z),Math.hypot(p.x-r.x,p.y-r.y)/1000)/RAD<BEAM;
  /* 先看船上原有的雷達、磁羅經在哪裡，再決定我們的設備放哪裡。WiFi 先找天線的另一側；面板先找主機那一側，但駕駛座不在中間的船（steer）要讓駕駛按得到，不換邊 */
  const seq=(y,use,s,c,kx,run)=>{const P=y.P,far=(a,b,m)=>dist(a,P[b])>=m;y.rail=s.rail*kx;y.zr=s.zr;y.g=y.W/s.W*(s.win?70:45);use('radar',s.radar);use('comp',s.comp);
    use('host',s.host,p=>far(p,'comp',FAR.comp));use('ant',list(s,'ant',y.hs),p=>far(p,'radar',FAR.ant));const as=Math.sign(Math.round(P.ant.x))||1;use('gps',s.gps,p=>far(p,'ant',MOB.GAP)&&far(p,'radar',FAR.gps)&&!inBeam(p,P.radar));
    use('wifi',bySide(s.wifi,-as),p=>far(p,'ant',MOB.GAP)&&far(p,'gps',.4)&&far(p,'host',.3));use('panel',s.steer&&s.steer[0]?s.panel:bySide(s.panel,y.hs),p=>far(p,'comp',FAR.comp)&&run('panel',p)<=MOB.PMAX);use('bat',s.bat,p=>far(p,'host',.3))};
  /* 線的走法：設備 → 艙壁（氣囊內側）→ 沿著邊走 → 主機旁邊。面板就在主機附近的直接過去 */
  function route(d,a,y,n){const H=y.P.host,near=d.f==='panel'&&Math.hypot(a.x-H.x,a.y-H.y)<1300,s=Math.sign(Math.round(a.x))||y.hs,off=near?0:n.i++,rx=near?a.x:s*(y.rail-off*y.g),hy=H.y+(near?0:(off-1.5)*y.g);
    return {pts:[[a.x,a.y],[rx,a.y],[rx,hy],[H.x,hy]],up:near?Math.abs(a.z-H.z):Math.abs(a.z-y.zr)+Math.abs(H.z-y.zr)}}
  const hullOf=x=>x.boat.hull||(T[x.boat.type]||{}).hull||'',metal=x=>!/玻璃|FRP|塑/i.test(hullOf(x));
  /* 船上幾伏特（自己打的「28V」也算）；還沒填是 null。主機只能吃 12 V 系統（13.8 V ±20%，最高約 16.5 V） */
  const volts=x=>{const m=String(x.boat.volt||'').normalize('NFKC').match(/\d+(\.\d+)?/);return m?+m[0]:null},conv=x=>volts(x)>16.5;
  const f1=v=>m1(Math.floor(v*10)/10),yet=(p,n)=>p.ok?'':`（${n}在哪裡還沒確認，先照圖上的位置算）`;
  function rules(x,y,put){const P=y.P,a=dist(P.ant,P.radar),g=dist(P.gps,P.radar),fl=(M.cables(x,y).find(c=>c.f==='ant')||{}).len;
    if(a<FAR.ant)put('ant',`天線離雷達只有 ${f1(a)} m，要 ${FAR.ant} m 以上，最好裝得比雷達高。${yet(P.radar,'雷達')}`);
    if(g<FAR.gps)put('gps',`GPS 離雷達只有 ${f1(g)} m，要 1 m 以上。${yet(P.radar,'雷達')}`);
    if(inBeam(P.gps,P.radar))put('gps',`GPS 和雷達差不多高，會被雷達波束掃到：裝高一點或低一點。${yet(P.radar,'雷達')}`);
    if(P.gps.how==='dash'&&!P.gps.off&&metal(x))put('gps',`${hullOf(x)}的艙頂會擋住 GPS 訊號，要裝到外面。`);
    for(const [f,n] of [['host','主機'],['panel','控制面板（喇叭有磁鐵）']]){const d=dist(P[f],P.comp);if(d<FAR.comp)put(f,`${n}離磁羅經只有 ${f1(d)} m，要 1 m 以上。空間真的不夠，裝好後要開機、發射各看一次，羅經的指針不可以偏。${yet(P.comp,'磁羅經')}`)}
    if(fl>30)put('ant',`饋線約 ${m1(fl)} m，超過 30 米：改用 1/2 饋線。`)}
  /* 每一種裝法要注意的事；內容跟船有關的寫成函式 */
  const HOW={
    host:{wet:'開放的船會潑到海水：主機裝在防水箱裡，接頭朝下，線留一段往下彎再進箱子，水才不會順著線流進去。',desk:'留散熱的空間，墊高不要直接放在地板上，淹水才不會泡到；線留長一點，之後檢修才拉得出來。',seat:'座椅下面容易積水，要墊高；座椅移動時不可以壓到線。',
      wall:'鎖在骨架上，不要只鎖在裝飾板上（船會一直震動）；旁邊留散熱的空間。',rack:'和其他設備裝在同一個櫃子，上下要留散熱的空間；裝好後發射看看，旁邊的設備會不會被干擾。'},
    panel:{con:'駕駛伸手按得到、不擋前方視線。',head:'頂棚要夠硬才鎖得住，不要裝在會撞到頭的地方。',open:'開放的船會潑到海水：面板加防水罩，或裝在有蓋子的盒子裡。'},
    ant:{roof:x=>metal(x)?'艙頂是金屬：天線座和艙頂材質不同會互相腐蝕，中間加絕緣墊、鎖孔打防水膠。':'艙頂是玻璃纖維，沒有金屬底板：要用不需要接地板的天線（船用型），鎖的地方裡面加補強板。',mast:x=>`鎖在桅桿（雷達架）上，愈高愈好，最好比雷達高。${metal(x)?'':'要用不需要接地板的天線（船用型）。'}`,
      arch:'鎖在天線架上，愈高愈好；要用不需要接地板的天線（船用型），不鏽鋼的天線座才耐海水。',rail:'扶手常會有人抓，天線要裝在手碰不到、人不會靠近的地方。'},
    gps:{roof:'看得到整片天空。不要和雷達差不多高，會被波束掃到。',rail:'鎖在欄杆上、朝天空；不要和雷達差不多高。',arch:'看得到整片天空，要用防水型的。',open:'要用防水型的，上面不要被擋到。',dash:x=>metal(x)?'金屬艙頂會擋住訊號，收不到就要裝到外面。':'玻璃纖維的艙頂多半收得到，先試收訊號，確定可以再固定。'},
    wifi:{win:'裝在艙內高一點、靠窗的地方，不要被鐵板擋住。',head:'裝在艙內高一點的地方，不要被鐵板擋住。',open:'開放的船要用防水型的。',arch:'要用防水型的，離無線電天線遠一點。'},
    bat:{dist:'從配電盤拉一個專用的開關，電流要夠發射時用；不要和雷達、抽水機共用。',batt:'保險絲裝在電瓶旁邊 18 公分內；電瓶箱要通風，線固定好不要磨到。'},
    radar:{mast:'雷達轉的時候，前後左右都掃得到，天線和 GPS 要避開。',roof:'雷達轉的時候，前後左右都掃得到，天線和 GPS 要避開。'},
    comp:{con:'主機、面板、喇叭都要離磁羅經 1 m 以上。',roof:'主機、面板、喇叭都要離磁羅經 1 m 以上；這一顆在艙頂，天線座也要離遠一點。'}};
  const MUST={wet:'開放的船：主機要裝在防水箱裡。'};
  /* 電源、接地要跟著說的話（清單、平面圖頁、報告共用） */
  const volTip=x=>conv(x)?`船上是 ${x.boat.volt}：主機只能吃 12 V 系統，一定要加降壓器（輸出 13.8 V）。不可以只接其中一顆電瓶的 12 V，兩顆電瓶會充得不平均。`:volts(x)==null?'先看配電盤或電瓶上的標示：大船多半是 24 V，要加降壓器才能接。':'';
  const gndTip=x=>metal(x)?/分開/.test(x.boat.gnd)?'主機外殼、天線座都通到電源負極，鎖上去就會把負極接到船體，船體可能會被電蝕。先問輪機人員，要不要加絕緣墊或隔離式降壓器。':'不可以拿船體當負極的回路，負極線一定要拉回配電盤或電瓶。'+(x.boat.gnd?'':'負極有沒有接在船體上，問輪機人員。'):'';
  function lead(x,f,y,p){const o=[],P=y.P,d=(b,m)=>P[b].off?'':`離${b==='radar'?'雷達':'磁羅經'}約 ${m1(dist(p,P[b]))} m（要 ${m} m 以上）。`;if(M.byF[f].fact&&!p.ok)o.push('上船看過再選。');
    if(f==='host'||f==='panel')o.push(d('comp',FAR.comp));if(f==='ant')o.push(d('radar',FAR.ant));if(f==='gps')o.push(d('radar',FAR.gps));return o.filter(Boolean)}
  /* 材料：長度已含一成餘裕 */
  function bom(x,y,C){const P=y.P,c=x.boat,A=P.ant.how,fe=c.feed||FEED[0],R=P.ant.off?[]:[{name:'無線電天線',spec:metal(x)&&A!=='arch'?'船用型':'船用、免接地板型',n:1,unit:'支',note:'頻率照核定的，買之前先確認'},{name:'天線座',spec:'不鏽鋼',n:1,unit:'組',note:P.ant.at}];
    for(const q of C)R.push({name:q.n,spec:q.f==='bat'?'紅、黑各一條':q.f==='ant'?q.len>30?'1/2':'400':'',n:q.len,unit:'m',note:q.f==='bat'?'每一條的長度；用鍍錫的船用電線，線徑照原廠手冊':q.f==='panel'?'最長 5 m':q.f==='ant'?'30 米內用 400、超過用 1/2':''});
    if(conv(x))R.push({name:'降壓器',spec:`${c.volt} 轉 13.8 V`,n:1,unit:'臺',note:'輸出電流要比發射時用的大（50 W 機型約 13 A，100 W 機型查原廠規格）；裝在主機旁邊通風的地方'});
    R.push({name:'保險絲座（防水）',spec:'',n:1,unit:'組',note:P.bat.how==='batt'?'裝在電瓶正極 18 公分內':'配電盤沒有專用開關時才需要，裝在配電盤旁邊'});
    if(P.host.how==='wet')R.push({name:'防水箱',spec:'',n:1,unit:'個',note:'裝得下主機，再留接頭和散熱的空間'});
    if(/新開孔/.test(fe))R.push({name:'防水電纜固定頭',spec:'',n:2,unit:'個',note:'饋線、GPS 線各一個，照線的粗細選'});
    if(metal(x)&&/分開/.test(c.gnd))R.push({name:'絕緣墊、絕緣套筒',spec:'',n:1,unit:'組',note:'主機支架和天線座用；要不要裝先問輪機人員'});
    return [...R,{name:'自黏防水膠帶',spec:'',n:1,unit:'捲',note:'室外的接頭都要包，外面再包一層耐曬膠帶'}]}
  const rep={fig:'船圖',
    kv:(x,y,w,U)=>[w('船名或編號',x.boat.no,0,'boat.no'),w('設備編號',x.code),w('單位',RADIO.unitLabel(x.unit),1,...U),w('船型',y?T[x.boat.type].n:'',0,'boat.type'),w('船體材質',x.boat.hull||(y?hullOf(x)+'（照船型估的）':'')),w('停靠港',x.boat.port,0,'boat.port')],
    row(x,s,{at,val,len}){const k=s.k,c=x.boat;return k==='bfeed'?[val('feed')]:k==='bgnd'?[val('gnd'),gndTip(x)]:k==='bold'?['雷達：'+at('radar'),'磁羅經：'+at('comp')]:k==='bpwr'?['船上電壓：'+(c.volt||REPORT.nil(x,'boat.volt')),at('bat','接在','接在哪裡'),val('pwr'),len('bat'),conv(x)?volTip(x):'']:[at(s.dv),s.dv==='host'?'':len(s.dv)]},
    notes:x=>['主機只能接 12 V 系統（13.8 V、負極接地）。船上是 24 V 的要加降壓器，不可以只接其中一顆電瓶。','船上的電力要改接時，先由輪機人員或合格電匠／電機技師確認；保險絲裝在電瓶或配電盤旁邊、愈近愈好。','艙頂、甲板開的孔都要做防水；線進艙前留一段往下彎，水才不會順著線流進去。','天線離雷達 1.2 m 以上，天線之間保持 1 m 以上；發射時人不要靠近天線。',
      '裝好後要測：通話、GPS 定位、WiFi 連線；引擎、雷達都開著的時候有沒有雜音；發射時磁羅經、儀表、自動舵有沒有跟著動。'],
    figs:(x,y)=>[{t:'plan',alt:'船圖（俯視）',h:12,loose:1},{t:'plan',k:'side',alt:'船圖（側面）',h:7},{t:'p',s:`${T[x.boat.type].n}，船長 ${y.L} mm、船寬 ${y.W} mm${x.boat.L&&x.boat.W?'':'（沒填的用一般船型的參考尺寸）'}。船頭朝上${T[x.boat.type].win?'，只畫駕駛艙附近':''}。這是一般船型的示意圖，不是船廠的圖面，實際位置以船上看到的為準。`,small:1}]};
  const at=dv=>({p:'boat.'+dv,o:x=>M.opts(x,dv)}),steps=[{k:'bhost',n:'主機',s:'主機',dv:'host',f:[{...at('host'),l:'放在哪裡'}]},{k:'bpanel',n:'控制面板',s:'面板',dv:'panel',f:[{...at('panel'),l:'裝在哪裡'}]},{k:'bant',n:'無線電天線',s:'天線',dv:'ant',f:[{...at('ant'),l:'架在哪裡'}]},
    {k:'bfeed',n:'饋線進艙',s:'饋線進艙',w:[],f:[{p:'boat.feed',l:'從哪裡進艙',o:FEED}]},{k:'bgps',n:'GPS 天線',s:'GPS',dv:'gps',f:[{...at('gps'),l:'裝在哪裡'}]},{k:'bwifi',n:'WiFi 天線',s:'WiFi',dv:'wifi',f:[{...at('wifi'),l:'裝在哪裡'}]},
    {k:'bpwr',n:'電源',s:'電源',dv:'bat',all:1,f:[{p:'boat.volt',l:'船上電壓',u:'船上電壓 #',o:VOLT},{...at('bat'),l:'接在哪裡'},{p:'boat.pwr',l:'電怎麼接',o:PWR}]},{k:'bgnd',n:'接地系統',s:'接地',w:[],f:[{p:'boat.gnd',l:'電源負極和船體',o:GND}]},
    {k:'bold',n:'船上原有的雷達、羅經',s:'雷達羅經',dv:'radar',all:1,w:['radar','comp'],f:[{...at('radar'),l:'雷達在哪裡',u:'雷達：#'},{...at('comp'),l:'磁羅經在哪裡',u:'羅經：#'}]}];
  const M=MOB.make({k:'boat',nm:{it:'船',type:'船型',idk:'no',id:'船名或編號',on:'船上',pl:'船圖'},T,DEV,HOW,MUST,io:['艙內','艙外'],out:new Set(['roof','mast','arch','rail','open']),list,seq,route,rules,steps,bom,rep,far:20000,over:()=>300,
    pick:[{f:'volt',n:'船上電壓',v:()=>''},{f:'pwr',n:'電怎麼接',v:x=>(M.plan(x).P.bat.how==='batt'?PWR[1]:PWR[0])},{f:'feed',n:'饋線進艙',v:()=>FEED[0]},{f:'gnd',n:'接地系統',v:x=>metal(x)?'':GND[0]}],
    lead,tail:(x,f)=>f==='bat'?[volTip(x),gndTip(x)].filter(Boolean):[],
    /* was＝從固定臺移過來的（post：船名本來寫在安檢所那一格）。畫面上不顯示，移回去時才知道怎麼放 */kind:{n:'船臺',pre:'APX6500-B',F:{no:['s',30],port:['s',30],hull:['s',20],L:['n',2000,150000],W:['n',800,25000],was:['s',10]},words:x=>[x.boat.no,x.boat.port,x.boat.type?T[x.boat.type].n:''],
      /* 複製到下一艘：同型船的裝法通常一樣，位置、電壓都留著；船名是那一艘自己的 */
      renew(x){x.boat.no=x.boat.was=''}}});
  return Object.assign(M,{shape,profile,cut,HULL,VOLT,PWR,FEED,GND,BEAM,FAR,hullOf,metal,volts,conv,volTip,gndTip,inBeam});
})();
/*@@PURE-END*/
Object.assign(FILL,{cbeam:'#FBE9E4'});Object.assign(TH_DARK.f,{cbeam:'#2A2233'});
/* 畫船身的線條；大船只留駕駛艙附近那一段 */
function boatDraw(d,S,M,win){for(const q of S){if(!win){d.poly(q.pts.map(M),q.L,q.f,q.c,q.w);continue}
  const z=BOAT.cut(q.pts,q.c,...win);if(q.f&&z.f.length>2)d.poly(z.f.map(M),'HIT',q.f);if(q.L!=='HIT')for(const l of z.l)d.poly(l.map(M),q.L,null,false,q.w)}}
/* 俯視的船身。flat＝船頭朝左（清單上面那張橫的小圖） */
function boatBody(d,x,o){const y=BOAT.size(x),t=BOAT.T[x.boat.type],kx=y.W/t.W,ky=y.L/t.L,M=o.flat?([a,b])=>[b*ky,-a*kx]:([a,b])=>[a*kx,b*ky],S=BOAT.shape(x.boat.type);boatDraw(d,S.o,M,t.win);
  /* 折斷線：船還沒完，只是沒畫出來 */
  if(t.win)for(const b of t.win){const h=t.W/2+160,z=h*.06;d.poly([[-h,b],[-z,b],[-z*.4,b-z],[z*.4,b+z],[z,b],[h,b]].map(M),'C_LINE',null,false,1.1)}
  if(!o.flat)for(const [n,a,b] of S.texts){const [X,Y]=M([a,b]);d.text(X,Y,n,o.fs*.8,'NOTE')}}
/* 側面圖：船頭朝左，看設備的高低，以及 GPS 有沒有被雷達波束掃到 */
function boatSide(x){const y=BOAT.plan(x),t=BOAT.T[x.boat.type],ky=y.L/t.L,[a,b]=(t.sw||[0,t.L]).map(v=>v*ky),d=new Dw(b-a),M=([z,v])=>[v*ky,-z],R=y.P.radar,k=Math.tan(BOAT.BEAM*Math.PI/180),fs=(b-a)*.034,up=y.P.ant;
  if(!R.off)for(const e of [a,b]){const w=Math.abs(e-R.y)*k,p=[[R.y,-R.z*1000],[e,-R.z*1000-w],[e,-R.z*1000+w]];d.poly(p,'HIT','cbeam');d.poly([p[1],p[0],p[2]],'C_HOT',null,false,.5)}
  boatDraw(d,BOAT.profile(x.boat.type,t.low),M,t.sw);if(t.low)d.text(a+fs*.3,-t.low*1000-fs*.4,'（下面的船身沒畫）',fs*.8,'NOTE','start');else{d.line(a,0,b,0,'C_GLASS',1.2);d.text(a+fs*.3,fs*1.1,'水面',fs*.8,'NOTE','start')}
  if(!R.off)d.text(a+fs*.3,-R.z*1000+fs*.3,'雷達波束',fs*.8,'NOTE','start');const rod=[[up.y,-up.z*1000],[up.y,-up.z*1000-fs*2.4]];d.line(...rod[0],...rod[1],'C_ANT',1.6);
  mbDots(d,BOAT,BOAT.DEV.filter(q=>!y.P[q.f].off).map(q=>({f:q.f,p:y.P[q.f],X:y.P[q.f].y,Y:-y.P[q.f].z*1000})),fs,(b-a)*.0118,[rod]);return d}
/* 清單上面那張橫的小圖：選了位置馬上看得到放在船的哪裡 */
function boatStrip(x){const y=BOAT.plan(x),s=y.y1-y.y0,d=new Dw(s);boatBody(d,x,{flat:true});mbDots(d,BOAT,BOAT.DEV.filter(q=>!y.P[q.f].off).map(q=>({f:q.f,p:y.P[q.f],X:y.P[q.f].y,Y:-y.P[q.f].x})),s*.034,s*.0125);return d}
/* 選船型用的小圖：整艘船的側面 */
function boatThumb(t){const d=new Dw(BOAT.T[t].L);boatDraw(d,BOAT.profile(t),([z,v])=>[v,-z]);d.line(0,0,BOAT.T[t].L,0,'C_GLASS',1.2);return d}
/* 存成圖片、CAD：俯視圖下面接側面圖 */
function boatSheet(x){const d=mbTop(x,{title:1}),s=boatSide(x),a=d.bounds(0),b=s.bounds(0),dx=a.x+a.w/2-b.x-b.w/2,dy=a.y+a.h+d.k*.05-b.y;mbShift(s,dx,dy);d.p.push(...s.p);return d}
addMob(BOAT,{fig:'船圖',stripLab:'船上的架設位置',dir:['▲ 船頭','左舷','右舷'],real:'實船',step:()=>100,k:y=>y.W/(y.y0>0?2200:1780),also:c=>c.port,
  tab:'船舶資料',next:'🚢 下一步：看船圖',ph:'例：桅桿上已經有兩支天線、配電盤還有空的開關',memo:'例：上船要先聯絡輪機長',pickNote:'選最接近的就好，會先畫好建議的架設位置，再照實船改。圖是一般船型的示意圖，不是船廠的圖面。',
  body:boatBody,strip:boatStrip,thumb:boatThumb,sheet:boatSheet,figs:x=>({plan:repFig(mbTop(x)),side:repFig(boatSide(x))}),
  own:({T,Sel},t)=>T('boat.no','船名或編號')+T('boat.port','停靠港')+Sel('boat.hull','船體材質'+(t?`（這種船多半是${t.hull.replace(/（.*/,'')}）`:''),BOAT.HULL).replace('class="fld"','class="fld full"'),
  szT:'實船尺寸（選填，圖會照比例畫）',szOn:c=>!!(c.L||c.W),
  sz:({N},t)=>`${N('boat.L','船長','mm').replace('<input ',`<input placeholder="${t?t.L:''}" `)}${N('boat.W','船寬','mm').replace('<input ',`<input placeholder="${t?t.W:''}" `)}
      <p class="note full" style="margin:0">船舶資料或船廠圖面查得到（1 公尺＝1000 mm）。沒填就用一般${esc(t?t.n:'船型')}的尺寸。</p>`,
  more:'側面圖（看高低）',draw:x=>kCan(boatSide(x),'mbTap','船的側面圖，點設備可以選取','flat'),
  note(x,q){const s=q.k==='bpwr'?BOAT.volTip(x):q.k==='bgnd'?BOAT.gndTip(x):q.k==='bant'&&!BOAT.metal(x)?'艙頂不是金屬：要用不需要接地板的天線（船用型）。':'';return s?`<p class="note" style="margin:0">${esc(s)}</p>`:''},
  tips:()=>BOAT_TIPS});
const BOAT_TIPS=`<ol class="note" style="padding-left:18px;margin:0;display:grid;gap:6px">
  <li><b>先看船上原有的</b>：雷達、磁羅經在哪裡，電壓是 12 V 還是 24 V，電源負極有沒有接在船體上。這幾項不會照建議帶過去，要上船看過再選。</li>
  <li><b>主機</b>：優先放操控臺或通信桌下面，墊高、留散熱空間。開放的船要裝在防水箱裡。離磁羅經 1 m 以上。</li>
  <li><b>天線</b>：愈高愈好，離雷達 1.2 m 以上，最好比雷達高。玻璃纖維的船沒有金屬底板，要用不需要接地板的天線（船用型）。</li>
  <li><b>饋線</b>：30 米內用 400、超過用 1/2。進艙前留一段往下彎，水才不會順著線流進去；艙頂的孔要做防水。</li>
  <li><b>GPS</b>：看得到整片天空，離無線電天線和雷達 1 m 以上，不要和雷達差不多高。</li>
  <li><b>電源</b>：主機只能接 12 V 系統。船上是 24 V 要加降壓器，不可以只接其中一顆電瓶。保險絲裝在電瓶或配電盤旁邊、愈近愈好。</li>
  <li><b>接地系統</b>：不可以拿船體當負極的回路。金屬船要先問輪機人員，負極有沒有和船體分開。</li>
  <li><b>控制面板</b>：駕駛伸手按得到、不擋視線；喇叭有磁鐵，離磁羅經 1 m 以上。面板線最長 5 m。</li></ol>
  <p class="note" style="margin:8px 0 0">※ 饋線、面板線、天線間距照單位的作法；其他是一般安裝建議，請照設備原廠手冊、船舶圖面施工，船上電力改接前先由輪機人員或合格電匠／電機技師確認。</p>`;
