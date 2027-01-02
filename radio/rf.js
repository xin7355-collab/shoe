/* 無線電涵蓋的計算：地形、房子、樹林擋掉多少，還剩多少訊號。由 tools/build-radio.js 接進無線電大師，要接在 map.js 前面。
 * 整個 RFCORE 會原封不動送進背景執行緒（Worker）跑，所以裡面不可以用到外面的東西 */
/*@@PURE-START*/
/* ================= 傳播計算（純邏輯） =================
 * 做法是 ITU-R P.1812 那一套：自由空間損失＋繞射損失（delta-Bullington：把路上最高的幾個障礙合成一個，再補上地球是圓的那一份）。
 * 房子照它的做法加在地面上，當成擋得住的牆。樹林不一樣：VHF 穿得過去，所以「從樹頂繞過去」和「直接穿過去」（ITU-R P.833）兩種都算，取損失小的。
 * 數字的出處寫在 docs/features.md。這是估算：沒有考慮招牌、鐵皮屋、船桅、夜間海面的異常傳播，一定要到現場實測。
 * 單位：距離公里、高度公尺、頻率 MHz、損失 dB */
function RFCORE(){
  const RE=6371,AE=RE*4/3/* 標準大氣下，電波看到的地球比較大 */,CU=500/AE,L10=Math.log10,LN=Math.log,PI=Math.PI,rad=v=>v*PI/180;
  /* 刀口繞射：v＝擋到多少（負的是還沒碰到視線） */
  const J=v=>v>-.78?6.9+20*L10(Math.sqrt((v-.1)*(v-.1)+1)+v-.1):0;
  /* 好幾個障礙時，合成一個之後會少算，補回來 */
  const bul=(u,d)=>u+(1-Math.exp(-u/6))*(10+.02*d);
  const fs=(f,d)=>32.45+20*L10(f)+20*L10(d);
  /* 球面地球繞射的第一項（垂直極化；手持機、車機的天線都是直的）。sea：海水導電，低天線在海上比在陸地上好 */
  function elec(f,sea){const g=f/1000,er=sea?80:22,s=sea?5:.003,q=(18*s/g)**2;return {g,k:.036*Math.cbrt(1/g)*((er-1)**2+q)**-.25*Math.sqrt(er*er+q)}}
  function dft(E,a,d,h1,h2){const K=E.k*Math.cbrt(1/a),K2=K*K,b=(1+1.6*K2+.67*K2*K2)/(1+4.5*K2+1.53*K2*K2),X=21.88*b*Math.cbrt(E.g/(a*a))*d,y=.9575*b*Math.cbrt(E.g*E.g/a),lim=2+20*L10(K);
    const F=X>=1.6?11+10*L10(X)-17.6*X:-20*L10(X)-5.6488*X**1.425,G=h=>{const B=b*y*h;return Math.max(lim,B>2?17.6*Math.sqrt(B-1.1)-5*L10(B-1.1)-8:20*L10(B+.1*B*B*B))};return -F-G(h1)-G(h2)}
  /* 平滑的圓地球要損失多少；h1、h2＝離「平均地面」多高，w＝路上有幾成是海 */
  function sph(M,d,h1,h2,w){const mix=a=>{const l=w<1?dft(M.land,a,d,h1,h2):0,s=w>0?dft(M.sea,a,d,h1,h2):0;return w*s+(1-w)*l},los=Math.sqrt(2*AE)*(Math.sqrt(.001*h1)+Math.sqrt(.001*h2));if(d>=los)return Math.max(0,mix(AE));
    const c=(h1-h2)/(h1+h2),m=250*d*d/(AE*(h1+h2)),b=2*Math.sqrt((m+1)/(3*m))*Math.cos(PI/3+Math.acos(Math.max(-1,Math.min(1,1.5*c*Math.sqrt(3*m/(m+1)**3))))/3),d1=d/2*(1+b),d2=d-d1,
      hs=((h1-500*d1*d1/AE)*d2+(h2-500*d2*d2/AE)*d1)/d,hq=17.456*Math.sqrt(d1*d2*M.wl/d);if(hs>hq)return 0;const l=mix(500*(d/(Math.sqrt(h1)+Math.sqrt(h2)))**2);return l<0?0:(1-hs/hq)*l}
  /* 平滑的圓地球，用上面 Bullington 的算法會算出多少：兩個相減才不會重複算 */
  function flat(M,d,h1,h2){const k=.002*d/M.wl,x1=Math.sqrt(h1/CU),x2=Math.sqrt(h2/CU);if(x1+x2<d){const a=CU*d-2*Math.sqrt(CU*h1),b=CU*d-2*Math.sqrt(CU*h2),p=(h2-h1+b*d)/(a+b);return bul(J((h1+a*p-(h1*(d-p)+h2*p)/d)*Math.sqrt(k/(p*(d-p)))),d)}
    /* 看得到對方：找擋最多的那一點。只有一個最高點，用黃金分割找 */
    const v=x=>(CU*x*(d-x)-(h1*(d-x)+h2*x)/d)*Math.sqrt(k/(x*(d-x))),g=.6180339887;let lo=d*1e-4,hi=d*(1-1e-4),a=hi-g*(hi-lo),b=lo+g*(hi-lo),va=v(a),vb=v(b);for(let i=0;i<22;i++)if(va>vb){hi=b;b=a;vb=va;a=hi-g*(hi-lo);va=v(a)}else{lo=a;a=b;va=vb;b=lo+g*(hi-lo);vb=v(b)}
    return bul(J(Math.max(va,vb)),d)}
  /* 一個頻率要用到的常數。veg：樹林每公尺損失、最多損失（ITU-R P.833 的量測值，中間用對數內插） */
  const VEG=[[106,.04,9.4],[466,.12,18],[949,.17,26.5],[1852,.3,29],[2118,.34,34.1]];
  function model(f){const lf=LN(f);let i=1;while(i<VEG.length-1&&f>VEG[i][0])i++;const a=VEG[i-1],b=VEG[i],t=Math.max(0,(lf-LN(a[0]))/(LN(b[0])-LN(a[0]))),mid=k=>Math.exp(LN(a[k])+(LN(b[k])-LN(a[k]))*t);return {f,wl:299.792458/f,land:elec(f,0),sea:elec(f,1),vg:mid(1),vm:mid(2)}}
  const veg=(M,m)=>m>0?M.vm*(1-Math.exp(-m*M.vg/M.vm)):0;
  /* ---------- 一條線，從天線往一個方向走到底 ----------
   * P＝{n 幾點, ds 每點幾公里, G 地面高, B 房子高, T 樹高, S 是不是海}（第 0 點是天線那裡）；hT、hR＝兩邊的天線離地多高；at＝要算哪幾點（由近到遠）。
   * 回傳 {L 總損失, b 地面加房子的繞射, t 再加樹}，跟 at 一樣長。why＝還要 g（只有地面時的繞射）：查是被什麼擋住的才要，平常不算。
   * 每一點要看整條路上最高的障礙，老實算會很慢：靠近兩頭的 F 點全部看，中間每 BK 點只看最高的那一個（跟老實算的比：99% 差不到 1 dB，很陡的山才會差到 2～5 dB；selftest 會對） */
  const F=32,BK=4;let W=null;
  const room=n=>{if(!W||W.n<n){const f=()=>new Float64Array(n),k=()=>new Int32Array(n);W={n,A:f(),H:f(),uA:f(),uH:f(),uG:f(),ug:f(),v1:f(),v2:f(),sw:f(),kA:k(),kH:k(),kG:k(),kT:k(),nT:k()}}return W};
  /* 每 BK 點最高的是哪一點 */
  const top=(X,n,o)=>{for(let b=0,q=0;q<n;b++,q+=BK){let k=q;for(let i=q+1,e=Math.min(n,q+BK);i<e;i++)if(X[i]>X[k])k=i;o[b]=k}};
  /* 從天線這邊看出去，走到這一點之前最高的仰角（加上地球的弧度） */
  const up=(X,n,ds,ht,o)=>{let m=-1e9;for(let i=1;i<n;i++){o[i]=m;const d=i*ds,s=(X[i]-ht)/d-CU*d;if(s>m)m=s}};
  /* 從天線到第 j 點擋到多少 dB。X＝高度（地面，或再加房子、樹），k、u＝上面兩個算好的。Q 帶回兩邊的仰角（a、b）和合成的障礙在幾公里處（p，看得到對方時是 -1） */
  const Q={a:0,b:0,p:-1};
  function block(M,X,k,u,j,ds,ht,hr){const d=j*ds,si=u[j]+CU*d,los=si<(hr-ht)/d,kk=.002*d/M.wl,lo=Math.min(F,j),hi=Math.max(lo,j-F);let m=-1e9;
    if(los){const sl=(hr-ht)/d,see=i=>{const e=i*ds,r=d-e,v=(X[i]+CU*e*r-ht-sl*e)*Math.sqrt(kk/(e*r));if(v>m)m=v};
      for(let i=1;i<lo;i++)see(i);if(hi>lo){for(let b=lo/BK,e=hi/BK|0;b<e;b++)see(k[b]);for(let i=Math.max(lo,(hi/BK|0)*BK);i<hi;i++)see(i)}for(let i=hi;i<j;i++)see(i);
      Q.a=si;Q.b=0;Q.p=-1;return bul(J(m),d)}
    const see=i=>{const e=i*ds,s=(X[i]-hr)/(d-e)+CU*e;if(s>m)m=s};
    for(let i=1;i<lo;i++)see(i);if(hi>lo){for(let b=lo/BK,e=hi/BK|0;b<e;b++)see(k[b]);for(let i=Math.max(lo,(hi/BK|0)*BK);i<hi;i++)see(i)}for(let i=hi;i<j;i++)see(i);
    const p=Math.max(ds*.5,Math.min(d-ds*.5,(hr-ht+m*d)/(si+m)));Q.a=si;Q.b=m;Q.p=p;return bul(J((ht+si*p-(ht*(d-p)+hr*p)/d)*Math.sqrt(kk/(p*(d-p)))),d)}
  function ray(M,P,hT,hR,at,why){const {n,ds,G,B,T,S}=P,w=room(n),{A,H,uA,uH,uG,ug,v1,v2,sw,kA,kH,kG,kT,nT}=w,ht=G[0]+hT;
    /* 自己那棟樓、緊貼著天線的樹不算擋（天線就架在上面） */for(let i=0;i<n;i++){const d=i*ds;H[i]=G[i]+(d<.06?0:B[i]);A[i]=Math.max(H[i],G[i]+(d<.03?0:T[i]))}
    top(A,n,kA);top(H,n,kH);top(G,n,kG);/* 每 BK 點裡有幾點是樹、樹頂最高的是哪一點 */for(let b=0,q=0;q<n;b++,q+=BK){let k=q,c=0;for(let i=q,e=Math.min(n,q+BK);i<e;i++)if(T[i]>0){if(!c++||G[i]+T[i]>G[k]+T[k])k=i}kT[b]=k;nT[b]=c}
    up(A,n,ds,ht,uA);up(H,n,ds,ht,uH);if(why)up(G,n,ds,ht,uG);
    let m0=-1e9,a0=0,b0=0,w0=S[0]?1:0;for(let i=1;i<n;i++){ug[i]=m0;const d=i*ds,e=d-ds,s=(G[i]-ht)/d;if(s>m0)m0=s;a0+=ds*(G[i]+G[i-1]);b0+=ds*(G[i]*(2*d+e)+G[i-1]*(d+2*e));v1[i]=a0;v2[i]=b0;if(S[i])w0++;sw[i]=w0/(i+1)}
    const N=at.length,o={L:new Float32Array(N),b:new Float32Array(N),t:new Float32Array(N),g:why?new Float32Array(N):null};
    for(let q=0;q<N;q++){const j=at[q],d=j*ds,hr=G[j]+hR;if(j<2){o.L[q]=fs(M.f,Math.max(.02,d));continue}
      /* 兩邊各離「平均地面」多高。路上有山的話，平均地面要壓低，不然會算成天線在地底下 */
      const sl=(hr-ht)/d;let ob=-1e9,ar=-1e9;const see=i=>{const e=i*ds,x=G[i]-ht-sl*e;if(x>ob)ob=x;if(x>ar*(d-e))ar=x/(d-e)};
      const jb=Math.max(1,(j-F/2)/BK|0);for(let i=1,e=Math.min(j,BK);i<e;i++)see(i);for(let b=1;b<jb;b++)see(kG[b]);for(let i=jb*BK;i<j;i++)see(i);
      let h1=(2*v1[j]*d-v2[j])/(d*d),h2=(v2[j]-v1[j]*d)/(d*d);if(ob>0){const al=ug[j]-sl,c=al/(al+ar);h1-=ob*c;h2-=ob*(1-c)}
      const e1=Math.max(.5,ht-Math.min(h1,G[0])),e2=Math.max(.5,hr-Math.min(h2,G[j])),round=Math.max(0,sph(M,d,e1,e2,sw[j])-flat(M,d,e1,e2)),lb=block(M,H,kH,uH,j,ds,ht,hr);
      /* 穿過樹林的那一段有多長：照「沒有樹的時候電波走的線」，看哪幾段在樹頂下面 */
      const la=Q.a,lr=Q.b,lp=Q.p;let m=T[j]>0?.5:0;
      const wood=(i,c)=>{if(!c||!(T[i]>0))return;const e=i*ds;if(e<.03)return;const y=lp<0?ht+sl*e:e<lp?ht+la*e:hr+lr*(d-e);if(G[i]+T[i]+CU*e*(d-e)>y)m+=c},lo=Math.min(F,j),hi=Math.max(lo,j-F);
      for(let i=1;i<lo;i++)wood(i,1);for(let b=lo/BK,e=hi/BK|0;b<e;b++)wood(kT[b],nT[b]);for(let i=hi>lo?(hi/BK|0)*BK:lo;i<j;i++)wood(i,1);
      const lt=m>0?Math.max(lb,Math.min(block(M,A,kA,uA,j,ds,ht,hr),lb+veg(M,m*ds*1000))):lb;
      o.b[q]=lb+round;o.t[q]=lt+round;if(why)o.g[q]=Math.min(lb,block(M,G,kG,uG,j,ds,ht,hr))+round;o.L[q]=fs(M.f,d)+o.t[q]}
    return o}
  /* ---------- 地形、樹、房子的資料（tools/terrain.py 做的，格式寫在那裡） ----------
   * 一塊 z11 圖磚：地面 256×256（約 70 公尺一格）、上面有什麼 512×512（約 35 公尺一格）。兩邊的高度表要一樣 */
  const PX=2**20,TREE=[3.5,5,6.5,8,10,12.5,16,20,26],HOUSE=[6,8,10,13,17,22,30,40],SEA=31,high=q=>q<152?q/2-16:q<292?q-92:q<492?q*2-384:q*5-1860;
  const TT=new Float32Array(256),HT=new Float32Array(256);TREE.forEach((h,i)=>TT[1+i]=h);HOUSE.forEach((h,i)=>HT[1+TREE.length+i]=h);
  /* b＝解壓縮之後的內容 → {g 地面高（公尺）, c 上面是什麼} */
  function tile(b){const N=65536,C=262144,ne=b.length-N-C;if(ne<0||ne&1)throw new Error('地形資料不完整');const g=new Int32Array(N),h=new Float32Array(N);let e=N;
    for(let i=0;i<N;i++){let z=b[i];if(z===255){z=b[e]|b[e+1]<<8;e+=2}const x=i&255,y=i>>8;g[i]=((z>>>1)^-(z&1))+(x&&y?g[i-1]+g[i-256]-g[i-257]:y?g[i-256]:x?g[i-1]:0);h[i]=high(g[i])}
    if(e!==N+ne)throw new Error('地形資料不完整');const c=b.slice(N+ne);for(let i=512;i<C;i++)c[i]^=c[i-512];return {g:h,c}}
  const MY=p=>(.5-Math.asinh(Math.tan(p))/(2*PI))*PX,MX=l=>(l/(2*PI)+.5)*PX;
  /* 一圈的格式：NA 個方向，每個方向 10 公里內每 0.1 公里一點、再過去每 0.2 公里一點。一點一個位元組：損失＝50＋q÷2 dB，0＝沒有資料 */
  const DS=.05,NA=720,NEAR=100,rings=R=>NEAR+Math.round((R-10)/.2),spot=i=>i<NEAR?(i+1)*.1:10+(i-NEAR+1)*.2;
  /* I＝index.json。rows：每一塊的狀況（0 沒有資料、1 整塊是海、2 有檔案） */
  function engine(I){const T=new Map(),id=(x,y)=>x+'-'+y,state=(x,y)=>{const r=I.rows[y-I.y];return r&&x>=I.x&&x<I.x+r.length?+r[x-I.x]:0};
    let P={n:0,ds:DS,max:0};const fit=n=>{if(P.max<n)P={n:0,ds:DS,max:n,G:new Float64Array(n),B:new Float64Array(n),T:new Float64Array(n),S:new Uint8Array(n)};return P};
    /* 從 s 往 th 方向（真北順時針，弧度）走 n 點，每點 ds 公里。走到沒有資料的地方就停 */
    function prof(s,th,n,ds){const p=fit(n),p0=rad(s.lat),l0=rad(s.lng),c=Math.cos(th),q=Math.sin(th),{G,B,S}=p,V=p.T;let i=0,kx=-1,ky=-1,st=0,t=null;p.ds=ds;
      for(;i<n;i++){const d=i*ds,ph=p0+d*c/RE,x=MX(l0+d*q/(RE*Math.cos((p0+ph)/2))),y=MY(ph),X=Math.floor(x),Y=Math.floor(y),tx=X>>9,ty=Y>>9;
        if(tx!==kx||ty!==ky){kx=tx;ky=ty;st=state(tx,ty);t=st===2?T.get(id(tx,ty)):null;if(!st||st===2&&!t)break}
        if(st===1){G[i]=B[i]=V[i]=0;S[i]=1;continue}
        const o=t.c[(Y&511)<<9|X&511];if(o===SEA){G[i]=B[i]=V[i]=0;S[i]=1;continue}
        /* 地面一格 70 公尺：照四周四格內插，不然緩坡會變成一階一階的牆 */
        const gx=(x-tx*512)/2-.5,gy=(y-ty*512)/2-.5,ix=Math.max(0,Math.min(254,Math.floor(gx))),iy=Math.max(0,Math.min(254,Math.floor(gy))),fx=Math.max(0,Math.min(1,gx-ix)),fy=Math.max(0,Math.min(1,gy-iy)),k=iy<<8|ix,g=t.g;
        G[i]=(g[k]*(1-fx)+g[k+1]*fx)*(1-fy)+(g[k+256]*(1-fx)+g[k+257]*fx)*fy;B[i]=HT[o];V[i]=TT[o];S[i]=0}
      p.n=i;return p}
    return {state,has:k=>T.has(k),put(k,b){T.set(k,tile(b))},
      /* 這個位置有沒有資料 */
      at:s=>!!state(MX(rad(s.lng))>>9,MY(rad(s.lat))>>9),
      /* 這個位置是不是在海裡（四周 300 公尺也都是海）：座標填錯才會這樣，港口邊的不算 */
      wet(s){for(let a=0;a<8;a++){const p=prof(s,a*PI/4,7,DS);if(p.n<7)return false;for(let i=0;i<7;i++)if(!p.S[i])return false}return true},
      /* 算 s 這個地方、R 公里內要哪幾塊 */
      need(s,R){const o=[],p=rad(s.lat),a=R/RE,b=a/Math.cos(p+Math.sign(p||1)*a),l=rad(s.lng),x0=MX(l-b)>>9,x1=MX(l+b)>>9,y0=MY(p+a)>>9,y1=MY(p-a)>>9;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(state(x,y)===2)o.push(id(x,y));return o},
      /* j＝{lat,lng,R 幾公里,f 頻率,hT,hR}。算第 a0～a1 個方向，寫進 out（NA×rings(R) 個位元組） */
      sweep(j,a0,a1,out){const M=model(j.f),nr=rings(j.R),n=Math.round(j.R/DS)+1;for(let a=a0;a<a1;a++){const p=prof(j,a*2*PI/NA,n,DS),at=[];for(let i=0;i<nr;i++){const k=Math.round(spot(i)/DS);if(k<p.n)at.push(k)}
          const L=p.n>2?ray(M,p,j.hT,j.hR,at).L:[];for(let i=0;i<nr;i++)out[a*nr+i]=i<L.length?Math.max(1,Math.min(255,Math.round((L[i]-50)*2))):0}return out},
      /* 兩點之間：損失多少、各是被什麼擋的；full＝連剖面一起給。沒有資料回傳 null */
      link(j,full){const d=Math.max(.03,j.d),n=Math.max(3,Math.round(d/DS)+1),p=prof(j,j.th,n,d/(n-1));if(p.n<n)return null;const M=model(j.f),r=ray(M,p,j.hT,j.hR,[n-1],1),{G,B,S}=p,V=p.T,ds=p.ds,ht=G[0]+j.hT,hr=G[n-1]+j.hR;let w=0,k=-1,v=-1e9,kg=0,vg=-1e9;
        for(let i=0;i<n;i++){w+=S[i];if(!i||i===n-1)continue;const e=i*ds,x=Math.max(e<.06?0:B[i],e<.03?0:V[i]),c=Math.sqrt(.002*d/(M.wl*e*(d-e))),y=(G[i]+CU*e*(d-e)-(ht*(d-e)+hr*e)/d)*c,q=y+x*c;if(q>v){v=q;k=i}if(y>vg){vg=y;kg=i}}
        /* s＝什麼都沒有、只有圓圓的地球時的損失：這樣還不夠就是太遠。k＝擋最多的那一點；up＝只看地面時擋最多的地方，比兩頭的地面高幾公尺 */
        const o={d,fs:fs(j.f,d),s:sph(M,d,Math.max(.5,ht),Math.max(.5,hr),w/n),g:r.g[0],b:r.b[0],t:r.t[0],L:r.L[0],up:G[kg]-Math.max(G[0],G[n-1]),k:{d:k*ds,v,g:G[k],b:B[k],t:V[k]}};if(full)Object.assign(o,{n,ds,G:Float32Array.from(G.subarray(0,n)),B:Float32Array.from(B.subarray(0,n)),T:Float32Array.from(V.subarray(0,n)),S:S.slice(0,n)});return o}}}
  return {J,bul,fs,sph,flat,model,veg,ray,tile,high,engine,rings,spot,NA,NEAR,DS,TREE,HOUSE,SEA,AE,CU}}
const RF=RFCORE();
/* ================= 涵蓋（純邏輯） =================
 * 一臺要用到的數字（功率、天線多高、線多長…）從設備資料拿，沒有的用假設的，使用者都可以改；再算每個地方剩幾 dB、哪一段海邊不通、被什麼擋住。
 * 兩邊都要聽得到才算通：固定臺 25 瓦、手持機 5 瓦，常常是「聽得到他，他聽不到我」，所以取比較差的那一邊 */
const COV=(()=>{
  const {NA,NEAR,rings}=RF,RE=6371,PI=Math.PI,rad=v=>v*PI/180,L10=Math.log10,own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k)?o[k]:undefined,num=(v,[a,b])=>{const n=v===''||v==null?NaN:+v;return Number.isFinite(n)&&n>=a&&n<=b?Math.round(n*100)/100:null};
  /* 頻段用代表的頻率算：差幾 MHz 結果一樣，核定頻率也不會出現在畫面和檔案裡。代號（頻段、對方、看哪裡）都存在手機裡，只能新增、不可以改名 */
  const BAND=[['v','VHF（150 MHz）',150,130,300],['u','UHF（450 MHz）',450,300,600],['8','800 MHz',850,600,1000]],freq=b=>(BAND.find(q=>q[0]===b)||BAND[0])[2],bandName=b=>(BAND.find(q=>q[0]===b)||BAND[0])[1];
  const bandOf=F=>{for(const f of F||[]){const q=f&&f.mhz&&BAND.find(q=>f.mhz>=q[3]&&f.mhz<q[4]);if(q)return q[0]}return null};
  /* 對方用什麼。w 功率（瓦）、h 天線離地（水面）幾公尺、g 天線增益扣掉線損（dBi）。手持機的天線短又貼著身體，所以是負的；頻率越低越吃虧。
   * 這幾個是常見值，沒有官方數字可以抄，使用者可以改 */
  const RX=[{k:'h',n:'手持機（戶外）',w:5,h:1.5,g:{v:-10,u:-7,8:-5},z:[1,2,3]},{k:'i',n:'手持機（室內）',w:5,h:1.5,g:{v:-20,u:-17,8:-15},z:[1,2]},{k:'c',n:'車裝臺',w:25,h:2,g:{v:1,u:1,8:1},z:[1,2]},{k:'b',n:'船臺',w:25,h:4,g:{v:1,u:1,8:1},z:[3,4]},{k:'f',n:'固定臺（天線在屋頂）',w:25,h:12,g:{v:1,u:1,8:1},z:[1,2]}];
  const rx=k=>RX.find(q=>q.k===k)||RX[0];
  /* 固定臺、站臺沒填時用的。x＝只有發射才有的損失（站臺的合路器） */
  const STD={fixed:{w:25,h:10,g:3,l:20,t:'400',x:0},site:{w:100,h:40,g:6,l:50,t:'1/2',x:4}},LIM={w:[.1,500],h:[1,300],g:[-20,20],l:[0,500]},KEYS=Object.keys(LIM);
  /* 饋線每 100 公尺損失幾 dB：照廠商的表配出來的曲線（400 級、1/2 吋硬管），接頭和避雷器另外算 1 dB */
  const line=(t,l,f)=>(t==='1/2'?.2108*Math.sqrt(f)+.000614*f:.4012*Math.sqrt(f)+.000853*f)*l/100+1;
  /* 要多強才聽得清楚（dBm）：P25 數位話音、人在走動時。VHF 架在屋頂的天線會收到比較多雜訊，多算 3 dB */
  const need=(b,base)=>base&&b==='v'?-107:-110;
  /* 剩幾 dB 算清楚、算弱訊：同一塊地方走幾步就差好幾 dB（標準差抓 6 dB）。多 8 dB＝十個點有九個聽得清楚；少 5 dB＝十個點只剩兩個 */
  const GOOD=8,WEAK=-5,cls=m=>m>=GOOD?2:m>=WEAK?1:0,SAY=['收不到','弱訊','清楚'];
  /* ---------- 設定（radio:rf）----------
   * b 頻段、d 沒填的都用這個、r 對方的數字、x 每一臺自己改過的（設備 id → 數字；u＝什麼時候改的）。別支手機來的、壞掉的都不可信 */
  const pickN=(o,K)=>{const r={};if(o&&typeof o==='object')for(const k of K){const v=num(o[k],LIM[k]);if(v!==null)r[k]=v}return r},bd=v=>BAND.some(q=>q[0]===v)?v:undefined,when=v=>Number.isFinite(+v)&&+v>0?+v:0;
  function clean(o){const q=o&&typeof o==='object'?o:{},r={},x={},one=(v,K)=>{const c=pickN(v,K),b=bd(v&&v.b);return {...c,...(b?{b}:{}),u:when(v&&v.u)}};
    for(const t of RX){const c=pickN(q.r&&typeof q.r==='object'?own(q.r,t.k):null,['w','h','g']);if(Object.keys(c).length)r[t.k]=c}
    if(q.x&&typeof q.x==='object')for(const k of Object.keys(q.x).slice(0,2000))if(/^[\w-]{1,64}$/.test(k)&&k!=='__proto__')x[k]=one(q.x[k],KEYS);
    return {v:1,u:when(q.u),b:bd(q.b)||'',d:pickN(q.d,KEYS),r,x}}
  const empty=c=>!c.b&&!Object.keys(c.d).length&&!Object.keys(c.r).length&&!Object.keys(c.x).length;
  /* 兩支手機合起來：共用的那幾格整組看誰新，每一臺各看各的 */
  function merge(a,b){const n=b.u>a.u?b:a,x={...a.x};for(const [k,v] of Object.entries(b.x))if(!own(x,k)||v.u>x[k].u)x[k]=v;return {v:1,u:n.u,b:n.b,d:n.d,r:n.r,x}}
  /* ---------- 這一臺用哪些數字 ----------
   * v＝數字，s＝從哪裡來：own 在這裡改的、dev 設備資料填的、fl 照樓層估的、all 使用者訂的「沒填的都用這個」、std 我們假設的 */
  const mast=s=>{const m=/(\d+(?:\.\d+)?)\s*m/i.exec(s||'');return m?+m[1]:2};
  function spec(x,C){const k=x.kind==='site'?'site':'fixed',o=own(C.x,x.id)||{},v={x:STD[k].x},s={},set=(f,n,from)=>{if(v[f]===undefined&&n!=null&&n!==''){v[f]=n;s[f]=from}};
    for(const f of [...KEYS,'b'])set(f,o[f],'own');
    if(k==='site'){const S=x.site||{},tw=S.tw||{},A=(S.an||[]).filter(a=>a.k==='omni'&&a.h>0),hi=A.length?Math.max(...A.map(a=>a.h+(a.len||0)/2)):null;if(hi)set('h',Math.round((hi+(tw.base||0))*10)/10,'dev');if(hi)set('l',Math.round(hi+(tw.run??10)),'dev');v.t='1/2'}
    else{const a=x.ant||{},f=x.fdr||{},r=x.sv?RADIO.rise(x.sv):null;set('h',a.h>=1&&a.h<=300?a.h:null,'dev');/* 往上幾層樓＋女兒牆 1 公尺＋立桿 */if(r)set('h',Math.round((r+1+mast(x.sv.mast))*10)/10,'fl');set('l',f.len!=null&&f.len<=500?f.len:null,'dev');v.t=/1\s*\/\s*2|半吋|四分/.test(String(f.type||'').normalize('NFKC'))?'1/2':'400'}
    set('b',bandOf(x.freqs),'dev');set('b',C.b,'all');set('b','v','std');
    for(const f of KEYS){if(k==='fixed')set(f,C.d[f],'all');set(f,STD[k][f],'std')}return {k,v,s}}
  /* 對方：改過的數字蓋上去。在車裡、屋裡的跟戶外的是同一支手持機，功率和天線一起改，只多扣 10 dB */
  function peer(k,b,C){const q=rx(k),base=k==='i'?rx('h'):q,o=own(C.r,base.k)||{},g=(o.g??base.g[b])-(k==='i'?10:0);return {k:q.k,n:q.n,w:o.w??q.w,h:o.h??q.h,g}}
  /* 算到幾公里：船在海上、對方的天線也在屋頂、或自己的天線很高，會比較遠 */
  const range=(v,r)=>r.h>=3||v.h>=35?60:40;
  const dBm=w=>10*L10(w*1000);
  /* 路上最多可以損失幾 dB，還聽得到。dn＝他聽得到我、up＝我聽得到他 */
  function budget(v,r){const b=v.b,f=freq(b),net=v.g-line(v.t,v.l,f),dn=dBm(v.w)-v.x+net+r.g-need(b,0),up=dBm(r.w)+r.g+net-need(b,1);return {dn,up,c:Math.min(dn,up)}}
  /* ---------- 查一個地方 ----------
   * t＝{lat,lng,R,nr,L（engine.sweep 算的一圈）,c 最多可以損失幾 dB}。在相鄰四點之間內插 */
  function at(t,d,a){if(d>t.R)return 0;const nr=t.nr,f=Math.max(0,d<=10?d/.1-1:NEAR-1+(d-10)/.2),i=Math.min(nr-1,f|0),k=Math.min(nr-1,i+1),u=f-i,z=(a<0?a+2*PI:a)*NA/(2*PI),z0=z|0,w=z-z0,A=z0%NA*nr,B=(z0+1)%NA*nr,p=t.L[A+i],q=t.L[A+k],r=t.L[B+i],s=t.L[B+k];
    if(!p||!q||!r||!s){const n=t.L[(w<.5?A:B)+(u<.5?i:k)];return n?50+n/2:0}return 50+((p*(1-u)+q*u)*(1-w)+(r*(1-u)+s*u)*w)/2}
  /* 一次查很多點（弧度）：每一點最好的是哪一臺、剩幾 dB。都不在範圍裡的是 -99 */
  function many(T,LA,LN){const n=LA.length,m=new Float32Array(n).fill(-99),who=new Int16Array(n).fill(-1),C=new Float64Array(n);for(let i=0;i<n;i++)C[i]=Math.cos(LA[i]);
    T.forEach((t,k)=>{const p0=rad(t.lat),l0=rad(t.lng),c0=Math.cos(p0),lim=t.R/RE;for(let i=0;i<n;i++){const y=LA[i]-p0;if(y>lim||y<-lim)continue;const dy=RE*y,dx=RE*(C[i]+c0)/2*(LN[i]-l0),d=Math.sqrt(dx*dx+dy*dy);if(d>t.R)continue;const L=at(t,d,Math.atan2(dx,dy));if(L&&t.c-L>m[i]){m[i]=t.c-L;who[i]=k}}});return {m,who}}
  /* 從 a 看 b：幾公里、哪個方向（弧度，真北順時針）。跟 engine 走的路是同一套換算 */
  function way(a,b){const p=rad(a.lat),q=rad(b.lat),y=RE*(q-p),x=RE*Math.cos((p+q)/2)*rad(b.lng-a.lng),t=Math.atan2(x,y);return {d:Math.hypot(x,y),th:t<0?t+2*PI:t}}
  /* ---------- 海岸線和離海多遠（index.json、zone.bin） ----------
   * seg＝一段一段的海岸（由北到南）；z[1～4]＝四圈的格子：la、ln（弧度）、t 哪個鄉鎮、s 靠哪一段海岸。沿岸每一格都算，其他的隔一格算一格就夠 */
  function area(I,b){const {x,y,w,h}=I.zone,PX=2**20,LA=p=>Math.atan(Math.sinh(PI*(1-2*p/PX))),LN=p=>p/PX*2*PI-PI;if(b.length!==w*h)throw new Error('海岸線資料不完整');const Z=b.slice();for(let i=w;i<Z.length;i++)Z[i]^=Z[i-w];
    let px=0,py=0;const seg=I.coast.map(([t,a,c])=>{px+=a;py+=c;return {t,x:px/10,y:py/10,la:LA(py*.4),ln:LN(px*.4)}}),by=I.towns.map(()=>[]);seg.forEach((s,i)=>by[s.t].push(i));
    const z={};for(let k=1;k<5;k++){const a=[],c=[],t=[],s=[];for(let r=0;r<h;r+=k>1?2:1)for(let q=0;q<w;q+=k>1?2:1){const v=Z[r*w+q];if(!v||(v-1)%4+1!==k)continue;const T=v-1>>2,X=x+q+.5,Y=y+r+.5;let n=-1,d=1e9;if(k===1||k===3)for(const i of by[T]||[]){const e=(seg[i].x-X)**2+(seg[i].y-Y)**2;if(e<d){d=e;n=i}}
        a.push(LA(Y*4));c.push(LN(X*4));t.push(T);s.push(n)}z[k]={la:Float64Array.from(a),ln:Float64Array.from(c),t:Uint8Array.from(t),s:Int16Array.from(s)}}
    return {towns:I.towns,step:I.step,seg,z,Z,x,y,w,h}}
  /* 塗在地圖上：一格一個數字，LA＝每一列的緯度、LN＝每一行的經度（弧度）。0 不塗、1 清楚、2 弱訊、3 收不到。
   * 收不到的只有在 zs 那幾圈裡才標：山裡面、外海本來就不用管，整片塗紅反而看不出哪裡有問題 */
  function paint(A,T,LA,LN,zs){const H=LA.length,W=LN.length,a=new Float64Array(W*H),b=new Float64Array(W*H),PX=2**18,o=new Uint8Array(W*H),X=Array.from(LN,v=>Math.floor((v+PI)/(2*PI)*PX)-A.x);for(let r=0,i=0;r<H;r++)for(let c=0;c<W;c++,i++){a[i]=LA[r];b[i]=LN[c]}const m=many(T,a,b).m;
    for(let r=0,i=0;r<H;r++){const y=Math.floor((.5-Math.asinh(Math.tan(LA[r]))/(2*PI))*PX)-A.y;for(let c=0;c<W;c++,i++){const k=cls(m[i]);if(k){o[i]=3-k;continue}const x=X[c];if(y<0||y>=A.h||x<0||x>=A.w)continue;const v=A.Z[y*A.w+x];if(v&&zs.includes((v-1)%4+1))o[i]=3}}return o}
  const county=n=>n.slice(0,3),counties=A=>[...new Set(A.towns.map(county))];
  /* 一圈的涵蓋率：每個鄉鎮各有幾格收不到、弱訊、清楚。m＝many 算出來的 */
  function rate(A,k,m,only){const T=A.towns.map(()=>[0,0,0]),z=A.z[k];for(let i=0;i<m.length;i++)T[z.t[i]][cls(m[i])]++;const all=[0,0,0];T.forEach((c,i)=>{if(!only||county(A.towns[i])===only)c.forEach((v,j)=>all[j]+=v)});return {T,all}}
  /* 百分比加起來剛好 100（各自四捨五入會變成 99、101，看的人會問那 1% 去哪了）。有一點點的至少寫 1%：圖上看得到弱訊，卻寫「清楚 100%、弱訊 0%」，就是騙人 */
  function pct(c){const n=c.reduce((a,b)=>a+b,0);if(!n)return c.map(()=>0);const q=c.map(v=>v*100/n),o=q.map(v=>v?Math.max(1,Math.floor(v)):0);let r=100-o.reduce((a,b)=>a+b,0);if(r<0)o[q.indexOf(Math.max(...q))]+=r;for(const i of q.map((v,i)=>i).sort((a,b)=>(q[b]-o[b])-(q[a]-o[a])))if(r-->0)o[i]++;return o}
  /* 沒有列出任何一段的時候怎麼說：真的全部清楚，還是只有零星幾處（不到 500 公尺的 runs 不列）。清單是空的不等於都清楚。c＝那一圈的 [收不到,弱訊,清楚] 各幾格、s＝哪裡 */
  const calm=(c,s)=>c[0]+c[1]?`${s}沒有連續 500 公尺以上不清楚的路段，只有零星幾處${c[0]?'弱訊或收不到':'弱訊'}。`:`${s}都清楚。`;
  /* 每一段海岸通不通：看屬於它的那幾格，一半以上收不到＝收不到，一半以上不清楚＝弱訊。沒有格子的（河口）跟前一段一樣 */
  function line1(A,k,m){const z=A.z[k],c=A.seg.map(()=>[0,0,0]);for(let i=0;i<m.length;i++)if(z.s[i]>=0)c[z.s[i]][cls(m[i])]++;let p=2;return c.map(([a,b,g])=>{const n=a+b+g;if(n)p=a*2>=n?0:(a+b)*2>=n?1:2;return p})}
  /* 連在一起不清楚的合成一條：中間只通 250 公尺的不拆開，短於半公里的不列。回傳由北到南 */
  function runs(A,c,only){const o=[],n=c.length,ok=i=>i>=0&&i<n&&c[i]<2&&(!only||county(A.towns[A.seg[i].t])===only);for(let i=0;i<n;i++){if(!ok(i))continue;let j=i;while(ok(j+1)||ok(j+2))j++;const S=c.slice(i,j+1),none=S.filter(v=>!v).length,bad=S.filter(v=>v<2).length;
      if(bad>1){const T=[...new Set(A.seg.slice(i,j+1).map(s=>s.t))];o.push({a:i,b:j,km:bad*A.step,none:none*A.step,k:none*2>=bad?0:1,T:T.map(t=>A.towns[t])})}i=j}return o}
  /* ---------- 為什麼不通 ----------
   * p＝engine.link 的結果、c＝最多可以損失幾 dB。什麼都沒擋也不夠＝太遠；不然看哪一樣擋最多（差不多的一起說） */
  const CAUSE={far:{n:'離得太遠',s:'太遠'},hill:{n:'被山或高地擋住',s:'地形'},bank:{n:'被堤防或墊高的地擋住',s:'堤防、墊高的地'},house:{n:'被房子擋住',s:'房子'},tree:{n:'被樹林（防風林）擋住',s:'樹林'}};
  function why(p,c){const lim=c-GOOD;if(p.L<=lim)return [];if(p.fs+p.s>lim)return ['far'];const Q=[[p.up<15?'bank':'hill',p.g-p.s],['house',p.b-p.g],['tree',p.t-p.b]],hi=Math.max(...Q.map(q=>q[1])),o=Q.filter(q=>q[1]>=3&&q[1]>=hi*.6).map(q=>q[0]);return o.length?o:['far']}
  /* 一條路不通的原因：看裡面幾個點，最多的那一種（平手就都說） */
  function tally(L){const c={};for(const w of L)for(const k of w)c[k]=(c[k]||0)+1;const hi=Math.max(0,...Object.values(c));return Object.keys(CAUSE).filter(k=>c[k]&&c[k]>=hi*.7)}
  /* ---------- 一條不通的路，怎麼樣才會通 ----------
   * 挑裡面幾個不清楚的格子（從頭到尾平均挑），每個問：現在為什麼不通、最近那一臺的天線加高 5／10／20 公尺會不會通、對方換成車裝臺會不會通。
   * Q 交給 engine.link 算，結果照順序給 answer。T 的每一臺要有 v（spec 的數字）、c、r 對方的數字、rc 車裝臺的數字（對方本來就是車裝臺就不給） */
  const UP=[5,10,20],deg=v=>v*180/PI,cap=(v,dh,r)=>budget({...v,l:v.l+dh},r).c;
  function ask(A,k,r,M,T){const z=A.z[k],C=[];if(!T.length)return null;for(let i=0;i<M.m.length;i++)if(z.s[i]>=r.a&&z.s[i]<=r.b&&M.m[i]<GOOD)C.push(i);C.sort((a,b)=>z.s[a]-z.s[b]);const n=Math.min(7,C.length),cnt=T.map(()=>0);
    const P=Array.from({length:n},(_,i)=>{const c=C[(i+.5)*C.length/n|0],g={lat:deg(z.la[c]),lng:deg(z.ln[c])};let w=M.who[c];/* 每一臺都太遠：看離最近的那一臺 */if(w<0){let d=1e9;T.forEach((t,j)=>{const e=way(t,g).d;if(e<d){d=e;w=j}})}cnt[w]++;return {...g,w}}),K=cnt.indexOf(Math.max(...cnt));
    const q=(p,w,dh,h)=>({lat:T[w].lat,lng:T[w].lng,...way(T[w],p),f:freq(T[w].v.b),hT:T[w].v.h+dh,hR:h}),car=T.every(t=>t.rc);
    return {P,K,car,km:r.km,Q:P.flatMap(p=>[q(p,p.w,0,T[p.w].r.h),...UP.map(u=>q(p,K,u,T[K].r.h)),...(car?[q(p,p.w,0,T[p.w].rc.h)]:[])])}}
  /* why＝原因、up＝最近那一臺的天線加高幾公尺就清楚（0＝加高 20 公尺也不夠）、car＝換成車裝臺就清楚、long＝比一臺沿著海邊能打的還長，再設一臺也不夠 */
  function answer(a,R,T){const s=1+UP.length+(a.car?1:0),n=a.P.length,W=[],up=UP.map(()=>0);let c=0;a.P.forEach((p,i)=>{const r=R[i*s];if(r)W.push(why(r,T[p.w].c));UP.forEach((u,j)=>{const e=R[i*s+1+j];if(e&&cls(cap(T[a.K].v,u,T[a.K].r)-e.L)===2)up[j]++});if(a.car){const e=R[i*s+s-1];if(e&&cls(cap(T[p.w].v,0,T[p.w].rc)-e.L)===2)c++}});
    const j=up.findIndex(v=>v*2>n),f=T[a.K].far;return {why:tally(W),up:j<0?0:UP[j],car:a.car&&c*2>n,long:!!(f&&f.n&&a.km>f.n[0].d+f.s[0].d)}}
  /* ---------- 一臺能打多遠 ----------
   * sea 往海上、n／s 沿著海邊往北／往南、all 四周的中間值；每個都是 [清楚, 勉強聽得到]，一個是 {d 幾公里, more 其實更遠}。離海 5 公里以上的只有 all。
   * more：走到算的範圍、或地形資料、海岸線的邊界時都還通，只知道至少這麼遠，不可以寫成「只到這裡」。中間斷掉一小段（300 公尺、海邊 1 公里）又通的不算斷 */
  const round1=v=>v<10?Math.round(v*10)/10:Math.round(v),mid=L=>{const a=[...L].sort((p,q)=>p.d-q.d),m=a[a.length>>1];return {d:round1(m.d),more:a.some(q=>q.more&&q.d<=m.d)}};
  function ray1(t,a,lv){let bad=0,ok=0;for(let d=.1;d<=t.R+1e-9;d+=d<10?.1:.2){const L=at(t,d,a);if(!L)break;if(cls(t.c-L)>=lv){ok=d;bad=0}else if((bad+=d<10?.1:.2)>.35)break}return {d:ok,more:!bad&&ok>0}}
  function reach(t,A){const sect=(a0,w)=>[2,1].map(lv=>{const L=[];for(let k=-w;k<=w;k+=2)L.push(ray1(t,(a0+rad(k)+2*PI)%(2*PI),lv));return mid(L)}),o={all:sect(PI,179)};let n=-1,best=5;
    const D=A.seg.map((s,i)=>{const d=way(t,{lat:s.la*180/PI,lng:s.ln*180/PI}).d;if(d<best){best=d;n=i}return d});if(n<0)return o;
    const g=i=>A.seg[Math.max(0,Math.min(A.seg.length-1,i))],p=g(n-6),q=g(n+6),th=Math.atan2((q.ln-p.ln)*Math.cos(p.la),q.la-p.la);o.sea=sect(th+PI/2,20);
    const c=line1(A,1,many([t],A.z[1].la,A.z[1].ln).m),go=(s,lv)=>{let ok=0,bad=0;for(let i=n;i>=0&&i<c.length&&bad<4;i+=s)if(c[i]>=lv){ok=Math.abs(i-n)*A.step;bad=0}else if(!bad++&&D[i]>t.R-.3)return {d:round1(ok),more:ok>0};return {d:round1(ok),more:!bad&&ok>0}};o.n=[go(-1,2),go(-1,1)];o.s=[go(1,2),go(1,1)];return o}
  const D8=['北','東北','東','東南','南','西南','西','西北'],dir=a=>D8[Math.round(a/(PI/4))%8];
  /* ---------- 剖面圖 ----------
   * p＝engine.link(…,true)。地球的弧度加在地面上，兩支天線之間就是直線；碰到山、房子、樹的地方就是被擋的 */
  function slice(p,hT,hR,W=340,H=150){const {n,ds,d}=p,X=e=>34+(W-44)*e/d,bump=e=>RF.CU*e*(d-e),G=i=>p.G[i]+bump(i*ds),T=i=>G(i)+Math.max(p.B[i],p.T[i]);let hi=Math.max(G(0)+hT,G(n-1)+hR),lo=Math.min(G(0),G(n-1));for(let i=0;i<n;i++){hi=Math.max(hi,T(i));lo=Math.min(lo,G(i))}hi+=(hi-lo)*.08+2;const Y=h=>H-20-(H-30)*(h-lo)/(hi-lo),f=v=>v.toFixed(1),w=(W-44)*ds/d;
    /* 點太多時幾點合成一點，留最高的：不然一排防風林會不見 */const st=Math.max(1,Math.ceil(n/320));let gr=`M${f(X(0))} ${H-20}`,sea='',tr='',ho='';
    for(let i=0;i<n;i+=st){let k=i,s=1;for(let j=i;j<Math.min(n,i+st);j++){if(T(j)>T(k))k=j;if(!p.S[j])s=0}const x=X(i*ds),b=Math.max(1.2,w*st);gr+=`L${f(x)} ${f(Y(G(k)))}`;if(s)sea+=`M${f(x)} ${f(Y(G(k)))}h${f(b)}`;
      if(p.T[k]>0)tr+=`M${f(x)} ${f(Y(G(k)))}V${f(Y(G(k)+p.T[k]))}h${f(b)}V${f(Y(G(k)))}z`;else if(p.B[k]>0)ho+=`M${f(x)} ${f(Y(G(k)))}V${f(Y(G(k)+p.B[k]))}h${f(b)}V${f(Y(G(k)))}z`}
    gr+=`L${f(X(d))} ${f(Y(G(n-1)))}L${f(X(d))} ${H-20}z`;const step=[.1,.2,.5,1,2,5,10,20].find(s=>d/s<=5)||50,a=Y(G(0)+hT),b=Y(G(n-1)+hR);let ax='';for(let e=0;e<=d+1e-6;e+=step)ax+=`<text x="${f(X(e))}" y="${H-6}" text-anchor="middle">${+e.toFixed(1)}${e?'':' 公里'}</text>`;
    const hs=[lo,(lo+hi)/2].map(h=>`<text x="30" y="${f(Y(h)+4)}" text-anchor="end">${Math.round(h)}</text>`).join('');
    return `<svg class="cvz" viewBox="0 0 ${W} ${H}" role="img" aria-label="從天線到這裡的剖面"><path class="g" d="${gr}"/><path class="w" d="${sea}"/><path class="t" d="${tr}"/><path class="h" d="${ho}"/><path class="l" d="M${f(X(0))} ${f(a)}L${f(X(d))} ${f(b)}"/><path class="m" d="M${f(X(0))} ${f(Y(G(0)))}V${f(a)}M${f(X(d))} ${f(Y(G(n-1)))}V${f(b)}"/>${ax}${hs}<text x="2" y="10">公尺</text></svg>`}
  /* ---------- 寫成字（畫面、報告、Excel 用同一套） ---------- */
  const km=v=>v<.05?'不到 100 公尺':v<1?`${Math.round(v*20)*50} 公尺`:`${round1(v)} 公里`,far=q=>km(q.d)+(q.more?'以上':'');
  const place=r=>{const a=r.T[0],b=r.T[r.T.length-1];return r.T.length<2?a:`${a}～${county(a)===county(b)?b.slice(3):b}`},grade=r=>r.k?`弱訊${r.none?`（其中 ${km(r.none)}收不到）`:''}`:'收不到',causes=w=>w.map(k=>CAUSE[k].n).join('、');
  /* 怎麼樣會好：都是算過才寫的。n＝最近那一臺的名稱、h＝它的天線離地幾公尺 */
  const remedy=(x,n,h)=>[x.up?`「${n}」的天線加高 ${x.up} 公尺（離地 ${Math.round((h+x.up)*10)/10} 公尺）就清楚`:`「${n}」的天線加高 ${UP[UP.length-1]} 公尺也不夠，要在附近再設${x.long?'，這一段很長，一臺不夠':'一臺'}`,x.car?'對方改用車裝臺，在這裡就清楚':''].filter(Boolean).join('；')+'。';
  /* 表格裡的短寫法：旁邊已經有那一臺的名稱 */
  const fix=(x,h)=>[x.up?`天線加高 ${x.up} 公尺（離地 ${Math.round((h+x.up)*10)/10} 公尺）`:x.long?'附近再設，一臺不夠':'附近再設一臺',x.car?'或對方改用車裝臺':''].filter(Boolean).join('，');
  /* 卡在哪一邊：固定臺 25 瓦、手持機 5 瓦時，都是手持機傳回來的那一段先不行，固定臺加大功率沒有用 */
  const stuck=(b,n)=>b.dn-b.up>1?`現在卡在「${n}」傳回來的這一段：你說話他聽得到，他回話你聽不到。所以這一臺加大功率不會打得更遠，天線加高、換好一點的饋線才會。`:b.up-b.dn>1?`現在卡在這一臺傳出去的這一段，加大功率或天線加高都會打得更遠。`:'傳出去和傳回來差不多遠：要再遠，天線加高最有用，只加大其中一邊的功率沒有用。';
  /* 這一條路在這一臺的哪個方向、多遠（看中間那一點） */
  const near=(A,r,t)=>{const s=A.seg[r.a+r.b>>1],w=way(t,{lat:deg(s.la),lng:deg(s.ln)});return {d:w.d,dir:dir(w.th)}};
  /* 八個方向各能打多遠：[[方向, [清楚, 弱訊]]…] */
  const compass=t=>D8.map((n,i)=>[n,[2,1].map(lv=>mid([-15,-10,-5,0,5,10,15].map(k=>ray1(t,(i*PI/4+rad(k)+2*PI)%(2*PI),lv))))]);
  /* 路段的號碼放哪裡：靠海那一邊，放不下就再往外、上下挪，還是不行就不寫（清單上一樣找得到）。P＝[{x,y}] 重要的先放，r＝號碼多大，NO＝不可以蓋到的地方 [左,上,右,下] */
  function marks(P,W,H,NO,r=12){const B=NO.map(b=>b.slice()),d=r+8;return P.map(p=>{for(const [dx,dy] of [[-d,0],[-d-4,-r],[-d-4,r],[-d-2*r,0],[d,0],[d,r]]){const x=p.x+dx,y=p.y+dy,b=[x-r,y-r,x+r,y+r];if(b[0]<2||b[1]<2||b[2]>W-2||b[3]>H-2||B.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1]))continue;B.push(b);return {x,y}}return null})}
  /* ---------- 報告、Excel ----------
   * 只寫算出來的：不編數字、不放座標、地址、核定頻率。o＝{one 只看一臺, T 每一臺, r 對方的代號, A 海岸線, a 看哪個縣市, M 各圈的結果, k 看沿岸（1）還是海上（3）, R 不清楚的路段, X 每一段的原因, lost 沒算到的, day 日期}
   * 圖的代號：map 全部、c0 c1…每個縣市 */
  const ZN={1:'沿岸',2:'3 公里內的陸地',3:'海上 3 浬內',4:'海上 3～12 浬'},SAY3='「清楚」＝十個地方有九個聽得清楚；「弱訊」＝有的地方聽得到、有的聽不到，換個位置可能就好；「收不到」＝幾乎都聽不到。';
  const ABOUT=['每個方向都把路上的地形、房子、樹林和地球的弧度算進去：繞過去損失多少照國際電信聯盟的 ITU-R P.526，穿過樹林損失多少照 P.833。再看兩邊的功率、天線、饋線夠不夠，兩邊都要聽得到才算通。',
    '這是估算，跟實際可能差十幾 dB。房子和樹的高度是衛星資料估的，單棟大樓、新蓋的房子、停在旁邊的船看不出來；夏天樹葉多會再差一點；海上有時候會傳得特別遠，這裡沒有算。重要的地方要拿無線電到現場試。',
    '地形資料只有苗栗到嘉義、往內陸約 40 公里：圖上塗色切得很直的地方是資料的邊界，不是收不到；距離寫「以上」的也是算到邊界為止。'];
  /* 出處：英文是授權規定的寫法，要照抄（哥白尼 DEM 連免責那一句都要）。畫面、報告、單獨存的圖都要有 */
  const CREDIT=['地形、房子的高度：produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.',
    '房子、樹林在哪裡：© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0).',
    '樹的高度：Meta and World Resources Institute (WRI) - 2024. High Resolution Canopy Height Maps (CHM). Source imagery for CHM © 2016 Maxar (CC BY 4.0).','縣市、鄉鎮界線：內政部國土測繪中心。以上資料都簡化、合併過。'];
  const areaName=(A,a)=>{const c=counties(A);return a||`${c[0].slice(0,2)}～${c[c.length-1].slice(0,2)}`},say3=c=>{const p=pct(c);return `清楚 ${p[2]}%、弱訊 ${p[1]}%、收不到 ${p[0]}%`},far2=q=>`清楚 ${far(q[0])}，弱訊到 ${far(q[1])}`;
  const U={w:'瓦',h:'公尺',g:'dBi',l:'公尺'},numOf=(t,k)=>`${t.v[k]} ${U[k]}${t.s[k]==='std'||t.s[k]==='all'?'（假設）':t.s[k]==='fl'?'（照樓層估）':''}`,who=T=>{const n=k=>T.filter(t=>t.k===k&&!t.plan).length,p=T.filter(t=>t.plan).length;return [n('fixed')?`固定臺 ${n('fixed')} 臺`:'',n('site')?`站臺 ${n('site')} 座`:'',p?`名單上還沒建立的 ${p} 個單位`:''].filter(Boolean).join('、')};
  /* 好幾段合起來說：什麼原因各幾段、怎麼樣會好各幾段 */
  const whySum=X=>Object.keys(CAUSE).map(k=>[k,X.filter(x=>x.why.includes(k)).length]).filter(q=>q[1]).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${CAUSE[k].n} ${n} 段`).join('、'),
    fixSum=X=>{const up=X.filter(x=>x.up).length,no=X.length-up,car=X.filter(x=>x.car).length;return [up?`最近那一臺的天線加高 20 公尺以內就清楚的 ${up} 段`:'',no?`加高 20 公尺也不夠、要另外再設的 ${no} 段`:'',car?`對方改用車裝臺就清楚的 ${car} 段`:''].filter(Boolean).join('；')};
  function report(o){const {T,A,M,R,X,k}=o,B=[],H=REPORT.heads(B),rx0=rx(o.r),pr=T[0].r,bands=[...new Set(T.map(t=>t.v.b))].map(b=>bandName(b).replace(/（.*/,'')).join('、'),peerSay=`${rx0.n}，${pr.w} 瓦`,an=areaName(A,o.a),seg=A.seg.filter(s=>!o.a||county(A.towns[s.t])===o.a).length*A.step;
    const nums=()=>{H('用什麼數字算的');B.push({t:'table',head:['單位','功率','天線離地','天線增益','饋線'],w:[28,18,20,16,18],al:'lcccc',rows:T.map(t=>[t.n+(t.plan?'（還沒建立）':''),numOf(t,'w'),numOf(t,'h'),numOf(t,'g'),`${numOf(t,'l')}`])});
      B.push({t:'p',s:`「假設」的是還沒有資料，先用一般的數字；填了真正的數字，結果會不一樣。對方：${rx0.n}，${pr.w} 瓦、天線離地 ${pr.h} 公尺、增益 ${pr.g} dBi（扣掉線損和身體擋到的）。`,small:1});H('怎麼算的、哪裡可能不準');B.push({t:'list',items:ABOUT},...CREDIT.map(s=>({t:'p',s,small:1})));return B};
    B.push({t:'title',s:o.one?`${T[0].n} 無線電能打多遠`:'無線電涵蓋評估'},{t:'p',s:`${o.day}　照地形、房子、樹林估算，不是實測。弱訊、收不到的地方是勤務資訊，只傳給需要的人。`,small:1});H('結論');
    if(o.one){const t=T[0],f=t.far,c=compass(t);B.push({t:'kv',rows:[['對方用',peerSay],['頻段',bands],...(f.sea?[['往海上',far2(f.sea)],['沿著海邊往北',far2(f.n)],['沿著海邊往南',far2(f.s)]]:[['四周平均',far2(f.all)]]),['卡在哪裡',stuck(t.b,rx0.n.replace(/（.*/,''))]]},{t:'p',s:SAY3,small:1});
      H('涵蓋圖');B.push({t:'plan',k:'map',alt:'涵蓋圖',h:15});H('每個方向');B.push({t:'table',head:['方向','清楚','弱訊到'],w:[30,35,35],al:'ccc',rows:c.map(([n,q])=>[n,...q.map(far)])});return nums()}
    const km0=R.reduce((a,r)=>a+r.km,0),none=R.reduce((a,r)=>a+r.none,0),Zs=rx0.z,bad=T.filter(t=>t.wet).map(t=>t.n),skip=[...o.lost.map(q=>q.n)];
    B.push({t:'kv',rows:[['算了哪些',who(T)],['對方用',peerSay],['頻段',bands],['範圍',`${an}，海岸約 ${km(seg)}`],...Zs.map(z=>[ZN[z],say3(rate(A,z,M[z].m,o.a).all)]),['不清楚的路段',R.length?`${R.length} 段，共 ${km(km0)}${none?`，其中 ${km(none)}收不到`:''}`:calm(rate(A,k,M[k].m,o.a).all,ZN[k])],...(R.length?[['為什麼',whySum(X)+'（一段可能不只一個原因）'],['怎麼樣會好',fixSum(X)]]:[])]},{t:'p',s:SAY3,small:1});
    if(skip.length)B.push({t:'p',s:`沒有算進去的 ${skip.length} 臺（不知道在哪裡，或還沒有那裡的地形資料）：${skip.join('、')}。`});if(bad.length)B.push({t:'p',s:`座標落在海裡、可能填錯的：${bad.join('、')}。`});
    /* loose：一張接一張的圖，Word 不要把它們跟下一個標題綁在一起，不然標題會留在前一頁 */H('涵蓋圖');B.push({t:'plan',k:'map',alt:`${an}涵蓋圖`,h:o.a?15:21,loose:1});if(!o.a)counties(A).forEach((c,i)=>B.push({t:'h',s:c,lv:2},{t:'plan',k:'c'+i,alt:`${c}涵蓋圖`,h:10.5,loose:1}));
    H('不清楚的路段');if(R.length)B.push({t:'table',head:['編號','路段','長度','程度','為什麼','最近的一臺','怎麼樣會好'],w:[7,19,11,12,16,17,18],al:'clcclll',rows:R.map((r,i)=>{const x=X[i],n=near(A,r,x.K);return [String(i+1),place(r),km(r.km),grade(r),causes(x.why),`${x.K.n}，在它的${n.dir}邊 ${km(n.d)}`,fix(x,x.K.v.h)]})});else B.push({t:'p',s:calm(rate(A,k,M[k].m,o.a).all,`${an}的${ZN[k]}`)});
    H('每個鄉鎮市區');const Q=Zs.map(z=>rate(A,z,M[z].m).T),C=counties(A).filter(c=>!o.a||c===o.a),cell=c=>{const p=pct(c);return c.some(v=>v)?`${p[2]}%／${p[1]}%／${p[0]}%`:'—'};B.push({t:'table',head:['地方',...Zs.map(z=>`${ZN[z]}（清楚／弱訊／收不到）`)],w:[100-Zs.length*24,...Zs.map(()=>24)],al:'l'+'c'.repeat(Zs.length),
      rows:C.flatMap(c=>[[`${c}（全部）`,...Zs.map(z=>cell(rate(A,z,M[z].m,c).all))],...A.towns.map((n,i)=>[n,i]).filter(q=>county(q[0])===c).map(([n,i])=>['　'+n.slice(3),...Q.map(q=>cell(q[i]))])])});
    H('每一臺能打多遠');B.push({t:'table',head:['單位','往海上','沿著海邊往北','沿著海邊往南'],w:[28,24,24,24],al:'lccc',rows:T.map(t=>[t.n+(t.plan?'（還沒建立）':''),...(t.far.sea?[t.far.sea,t.far.n,t.far.s].map(far2):[`四周平均：${far2(t.far.all)}`,'—','—'])])});
    return nums()}
  const C4=(n,w,f,st=4)=>[n,w,st,f],runCols=(A,X)=>[C4('編號',7,(r,i)=>i+1),C4('縣市',10,r=>county(r.T[0])),C4('路段',30,place,2),C4('長度（公里）',12,r=>round1(r.km)),C4('程度',9,r=>r.k?'弱訊':'收不到'),C4('其中收不到（公里）',16,r=>round1(r.none)),C4('為什麼',30,(r,i)=>causes(X[i].why),2),C4('最近的一臺',22,(r,i)=>X[i].K.n,2),C4('在它的哪一邊',13,(r,i)=>near(A,r,X[i].K).dir),C4('距離（公里）',12,(r,i)=>round1(near(A,r,X[i].K).d)),C4('天線加高幾公尺會清楚',20,(r,i)=>X[i].up||'加高 20 公尺也不夠'),C4('對方改用車裝臺',16,(r,i)=>X[i].car?'清楚':'還是不夠')],
    farCols=()=>{const g=(k,i)=>t=>{const q=t.far[k]&&t.far[k][i];return q?q.more?`${q.d} 以上`:q.d:''};return [C4('單位',26,t=>t.n,2),C4('狀態',12,t=>t.plan?'還沒建立':'已建立'),C4('功率（瓦）',11,t=>t.v.w),C4('天線離地（公尺）',16,t=>t.v.h),C4('天線增益（dBi）',15,t=>t.v.g),C4('饋線（公尺）',12,t=>t.v.l),C4('假設的數字',26,t=>KEYS.filter(k=>t.s[k]==='std'||t.s[k]==='all').map(k=>({w:'功率',h:'天線離地',g:'增益',l:'饋線'})[k]).join('、'),2),...[['往海上','sea'],['往北','n'],['往南','s'],['四周平均','all']].flatMap(([n,k])=>[C4(`${n}清楚到（公里）`,18,g(k,0)),C4(`${n}弱訊到（公里）`,18,g(k,1))])]};
  const xlsx={xlsx:(A,R,X)=>KIT.sheet('不清楚的路段',runCols(A,X),R,()=>'',3),far:T=>KIT.sheet('每一臺能打多遠',farCols(),T,()=>'',1)};
  /* ---------- 看哪裡、對方是誰 ---------- */
  const opt=s=>{const o=s.cov&&typeof s.cov==='object'?s.cov:{};return {w:typeof o.w==='string'&&/^(?:all|plan|[\w-]{1,64})$/.test(o.w)?o.w:'all',r:rx(o.r).k,a:typeof o.a==='string'?o.a.slice(0,10):''}};
  return {BAND,RX,STD,LIM,GOOD,WEAK,SAY,CAUSE,freq,bandName,bandOf,rx,line,need,cls,clean,empty,merge,spec,peer,budget,at,many,way,area,paint,county,counties,rate,pct,calm,line1,runs,why,tally,ask,answer,UP,range,reach,dir,slice,km,far,place,grade,causes,remedy,fix,stuck,near,compass,marks,ZN,SAY3,ABOUT,CREDIT,areaName,far2,who,report,xlsx,opt,rings}})();
/*@@PURE-END*/
