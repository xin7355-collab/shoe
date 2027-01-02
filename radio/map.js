/* 地圖：每個地點一個點，點了到那個單位。底圖可以選內建的臺灣簡圖（不用網路）或國土測繪中心的線上地圖。
 * 由 tools/build-radio.js 接進無線電大師，要接在「單位名單」「會勘路線」「無線電涵蓋的算法」後面；「涵蓋」分頁在 radio/cover.js */
/*@@PURE-START*/
/* ================= 地圖（純邏輯） =================
 * 球面麥卡托：整個世界是邊長 1 的正方形（x 往東、y 往南），放大 z 級時一邊是 256×2^z 點。
 * 畫面 v＝{c:{lat,lng} 中心, z 放大幾級（可以有小數）}；W×H＝地圖那一塊有多大 */
const MAP=(()=>{
  const PI=Math.PI,TS=256,ZMIN=6,ZMAX=19,mx=lng=>(lng+180)/360,my=lat=>{const s=Math.sin(Math.max(-85,Math.min(85,lat))*PI/180);return .5-Math.log((1+s)/(1-s))/(4*PI)},
    lngOf=x=>x*360-180,latOf=y=>Math.atan(Math.sinh(PI*(1-2*y)))*180/PI,size=z=>TS*2**z,cz=z=>Math.max(ZMIN,Math.min(ZMAX,z));
  /* 中心不可以離臺灣太遠：滑過頭會整片空白，找不回來。南到南沙、西到金門都留著 */
  const BOX={s:9,n:27.5,w:113,e:124.5},keep=v=>({z:cz(v.z),c:{lat:Math.max(BOX.s,Math.min(BOX.n,v.c.lat)),lng:Math.max(BOX.w,Math.min(BOX.e,v.c.lng))}});
  /* 經緯度 ↔ 畫面上的點 */
  const px=(v,W,H,g)=>{const s=size(v.z);return {x:(mx(g.lng)-mx(v.c.lng))*s+W/2,y:(my(g.lat)-my(v.c.lat))*s+H/2}},
    geo=(v,W,H,x,y)=>{const s=size(v.z);return {lat:latOf(my(v.c.lat)+(y-H/2)/s),lng:lngOf(mx(v.c.lng)+(x-W/2)/s)}};
  /* 拖著走；以畫面上某一點為準縮放（手指捏的地方不動） */
  const pan=(v,dx,dy)=>{const s=size(v.z);return keep({z:v.z,c:{lat:latOf(my(v.c.lat)-dy/s),lng:lngOf(mx(v.c.lng)-dx/s)}})},
    zoom=(v,W,H,x,y,z)=>{const g=geo(v,W,H,x,y),s=size(cz(z));return keep({z:cz(z),c:{lat:latOf(my(g.lat)-(y-H/2)/s),lng:lngOf(mx(g.lng)-(x-W/2)/s)}})};
  /* 全部放得進去的畫面；pad＝四邊留多少（一個數字，或 [上,右,下,左]）。只有一個點、或都在同一個地方：放到 max 級。沒有點：整個臺灣 */
  const TW=[{lat:25.32,lng:120.05},{lat:21.88,lng:122.02}];
  function fit(P,W,H,{pad=40,max=15}={}){P=P.filter(g=>g&&Number.isFinite(g.lat)&&Number.isFinite(g.lng));if(!P.length)return fit(TW,W,H,{pad:12,max});
    const X=P.map(g=>mx(g.lng)),Y=P.map(g=>my(g.lat)),x0=Math.min(...X),x1=Math.max(...X),y0=Math.min(...Y),y1=Math.max(...Y),[t,r,b,l]=Array.isArray(pad)?pad:[pad,pad,pad,pad],w=Math.max(40,W-l-r),h=Math.max(40,H-t-b),
      z=cz(Math.min(max,Math.log2(Math.min(w/Math.max(x1-x0,1e-9),h/Math.max(y1-y0,1e-9))/TS))),s=size(z);
    return keep({z,c:{lat:latOf((y0+y1)/2+(b-t)/2/s),lng:lngOf((x0+x1)/2+(r-l)/2/s)}})}
  /* 這個畫面要哪幾張圖磚：{z,x,y, l、t 左上角在畫面上的位置, s 邊長}。線上的圖只有整數級：拿最接近的那一級來縮放。
   * in＝只要這個範圍裡的（國土測繪中心只有臺灣附近），沒給就全部 */
  function tiles(v,W,H,{min=ZMIN,max=ZMAX,box}={}){const Z=Math.max(min,Math.min(max,Math.round(v.z))),n=2**Z,s=TS*2**(v.z-Z),x0=mx(v.c.lng)*n-W/2/s,y0=my(v.c.lat)*n-H/2/s,o=[];
    for(let y=Math.floor(y0);y<y0+H/s;y++)for(let x=Math.floor(x0);x<x0+W/s;x++){if(y<0||y>=n||x<0||x>=n)continue;
      if(box&&(lngOf((x+1)/n)<box.w||lngOf(x/n)>box.e||latOf(y/n)<box.s||latOf((y+1)/n)>box.n))continue;o.push({z:Z,x,y,l:(x-x0)*s,t:(y-y0)*s,s})}return o}
  /* 擠在一起的合成一個：P＝[{x,y,…}]、r＝多近算擠在一起。回傳 [{x,y,L:[原本的…]}]：位置是那幾個的中間；不改傳進來的 */
  function bunch(P,r){const G=[];for(const p of P){const g=G.find(g=>Math.hypot(g.x/g.L.length-p.x,g.y/g.L.length-p.y)<=r);if(g){g.x+=p.x;g.y+=p.y;g.L.push(p)}else G.push({x:p.x,y:p.y,L:[p]})}
    return G.map(g=>({x:g.x/g.L.length,y:g.y/g.L.length,L:g.L}))}
  /* 名稱寫在點的哪一邊：右邊放得下（不出界、不蓋到別的點、不蓋到已經寫好的字）就寫右邊，不然左邊、下面、上面；都不行就不寫，點了一樣看得到。
   * G＝[{x,y,r 點的半徑,w 字有多寬}]，前面的先放；w 是 0 的不寫。no＝不可以寫字的地方（按鈕、比例尺）[左,上,右,下]。回傳一樣長的陣列：{x,y,a 對齊,b 佔了哪一塊} 或 null */
  const hit=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1],spot=g=>[g.x-g.r,g.y-g.r,g.x+g.r,g.y+g.r];
  function labels(G,W,H,h=15,no=[]){const B=G.map(spot),N=no.slice();
    return G.map((g,i)=>{if(!g.w)return null;const d=g.r+3,T=[[g.x+d,g.y-h/2,'start'],[g.x-d-g.w,g.y-h/2,'end'],[g.x-g.w/2,g.y+d,'middle'],[g.x-g.w/2,g.y-d-h,'middle']];
      for(const [x,y,a] of T){const b=[x,y,x+g.w,y+h];if(x<2||y<2||b[2]>W-2||b[3]>H-2||N.some(q=>hit(b,q))||B.some((q,j)=>j!==i&&hit(b,q)))continue;N.push(b);return {x:a==='start'?x:a==='end'?x+g.w:x+g.w/2,y:y+h/2,a,b}}return null})}
  /* 比例尺：不超過 max 點寬、好念的數字 */
  function bar(v,max=90){const m=40075016.686*Math.cos(v.c.lat*PI/180)/size(v.z),top=m*max,p=10**Math.floor(Math.log10(top)),n=[5,2,1].find(k=>k*p<=top)*p;return {w:n/m,t:n>=1000?`${n/1000} 公里`:`${n} 公尺`}}
  /* ---------- 內建的臺灣簡圖 ----------
   * 內政部「直轄市、縣市界線」化簡過的（tools/outline.js 產生，來源與授權寫在 docs/features.md）。座標是千分之一度，跟實際差一兩百公尺：只拿來看大概在哪裡。
   * A＝一段一段的線（每個數字是跟上一點差多少），C＝每個縣市由哪幾段圍起來（負的＝倒著走），一塊地一圈 */
  const SHAPE={A:'irqHm3yBIFTPAHJFFILPHCWiBUAGI yoqH83yBGAAHZTFBCGHCJQqBG 6mqH-jzBWFHTWDCLMKDOyBCPdNEPVPGRPBINBPISaJEKKFKEK 4rqH8nzBUHFTMIMBJNELRSFHDINPFIXHFFDZKLTCAWKQHQgBIaa srqH0qzBELFFCFRFFKMIDEQI gqrH-wzBGLBLSAEMOCBLQCIPTIPXNGDHDIGSHEFFBWPPAMMGBIMB wmuH6wwBKJDHdBbWSBOOQFEH 8muHu5wBvCbJZfRANTCLHHlBxBvBRHvB_CP5CB_BQ_BOZOHHPMnDiBtC2BfZHMLNNQHPDFJK3BBb7BTHRCbUFCTWHjBHtBdCLLRbZVzBHnCdjCEtB 86tH2vvBdBbS9BIlBQNBDOTHDMJALURBFQDVbkBHBAKRHBHEBDHMHAHQDAFHBERHDDQHDHMDVRCHLLKDFSZCPRMPDZMTBNKFOVOXBVMjBALH7C0B 4mtH6yvBHUJDJUHAzBJNEVJNNRAJIDOGIJMTIhBFLQLEEkCTO s-sHy3vBMgBYUMegBKcYCWWAOaWMN2BSaQIRmB 2jtHghwBUWODQKQqBewBFOSauBG wotHkmwBaBmBWYBGMUBCYKM2BQKHIYSDUQHCCUFMIGNOSkBLccEIKeCCckBAGKcFQOKHOGOBASQKAKkBOgBagBDeIQSMBEMQGFeWOBIaCOMMHgBIoBmBdmBESMMcIWFiBEQIMOQCIImBEUOmBAGJ yorH-ovB-CfqBtCBZQXQFKN4BRWE4BNO3BMLDhBKbFPWCSJEQgCnB u2rH88uBPFEJlCCDVcVFrBTTRIMHLBOPJBOLRLSLDXJDGBDBGBDJGHFTJCGJLfHBQVJPHCIFNLCFSIEHFBQFTHcGFDMLLCiBZyBMGZKFnBVvBL g0rH0uuBTI1CEnCS3CAtDgBlBatBHvCGZLhDFpDclBcfkB 45qH0zuBemBoBSM0BQWUGIqByBkBCcOYmBiBMwBCeDKuBqBqBOESHADHAEiBsBIYBMSQISJIOEGgBQKBImBMakB u2rH88uB2BRaKaBcTYOaGISkBcBGKMUuBOMeEBqBIKDIMeSQSAIRcCOPEPHTCLaYGaFMcDKJUDYKkBgBWPUAIFcEGMQGYyBQMQCKVKSUEKJMQ0BaiBoBkCAYiBaEOUaZSIOOWBYOWFOLMEWqBUGIPQDGLaBQQGFsBBiBR -_sHgqvBMZAVtBHjBdrBHElBPAKLHfeHoBfYBAHRfITtBtBHEZTGbzB_CIfSBKRLjBIrCdNMJCdJDEPNBJHHfTXDdEFZjBAVKJzBfILFFOJoBNHNCbSLEzBDVLRGZXzBAdNRHdNHXIbTFNTIbABZQLFPJCLLKVHTINNBPVjBObFLGTPlBINlBPFBRbZmBbLRpCf ursH24tBJQMSPUvCUTF 8nsH66tBTDTMNDpBKtBALPhBK3BARUNsCVeAUYiBBcKUJGDUtBFzCkBLHfA 25rH2juBAOXYLDCNHDJDZGLDDNdDjBOEaPETVHEDaMQASYqBCUJiBGGNQCkBKQWDAoBf-B ixqHo-tBaLENZEAHLDDHGAPCFHOBPABDOFHHFKVFWJJLGBTAKGJKCJLFCFLAIaIGHELhBLKCJLEJJBdTAIUPJDHcrBFFdwBNMGOiFmD myqHs_tBSPJDQFVAFPLQQa o0qH2_tBKHRVIBJBEQFMMG o0qH2guBDXJQLTZPBOMOUCGOQA 25rH2juBLNQNFHMtBXELFPEBKdAjBJLQlBNFIJAMODUrBDLNRBnBGRHTMZCBInBE1BwBLgBTDJGDJPEFFTAXHFCCIPBFHLBEFVHLOHHRIDSHDEJfLNVbDNZvBDDbLJlBCGTpBFCVdPHXRGNYZDI3BPPfHvBSjBFbORBXK k1qHi-tBBKKMRcFeKODgBIcHGBHAgBNGIICeDCJXLFVaWYcsCOUCaSQU2BGiBLqBLKkBkBJIWGEMUGaeEQHKUIMe 28tHgjxBEVFFNIINHLJBHMZELNhBFGFGCCLGBEtBOAOPHNPLNEVLfAjBeZBlBUCWNJjBUNSGGLSFcTGLSaMUBQOoBIgCqB 82tHylxBBXgBCSJAFKGUJMMCDMAGIeJNFKJIEWLcEHZ mutH6mxBaDFZELLRaFAXQXQFBLGBLHLZCHkBJWPEZXlBQPFCJLGNMLsBTmBEFNRCPDbIRRbIVLDVKFFLIJDZoBNlBRrBMjBDPcAQPFBINCDMFHAiBdYPCRRNDR4BqBYCwBLaVUPIdCRKISDOMCCQqBoBgBqBiBHEUmBQIQOGAMMMKBEPMH wotHkmwBLWAWvBURoBNITgCGMuBkBAKHBPKDiBLGLULAHOEGZSdDJJTFZIJMlBACIeCMIZcQICKPIHaRBCONFNIMSPOOOeMjBBCGNOgBQHGCuBJCKGDEgBIIFKEEFUEMFgBUDSUDSKFQRKEImBGbWGQTIUCFCKERIOCPIPDCKGBEIFEVGrBBBIPCOGFCAGRFOKLCOETEbSrBIJOLBDINEAS m8sH8hxBUCIOuBFyBKoBYyBQDIIgBURiBkBdMCOcEAOMSMQOEQyBOUSBUISe4BYESMNWEMIAMGGIJSFgBCGKSCmBNWVUFgBjBAnBSRUEFTMTQFBFCESNKIAFSKEFOSOETPEPRTOTUCEHKA 28tHgjxBOFiBGNNGPKEAIcEcHMCGFWGqBL6BUTfOBIJPLCNLTEPYLIPFhBGTed-BMYLCPQOQPDTPBZTjBP 4mtH6yvBTLHNLrBGNXdjBADVLPLCVVMdBRjBFLPPABTRT yorH-ovBQOHGQFOUc-BHEGBIUKD0BoDQKOcOAaeESQQDBMWiD-D 8yrHw3vBkBXMfkBTMTSJDFaRGPcJAHuBLiCzBqBPuBF2BxBeB0BMqCBUUJgCmBOMHeASJgBESLcEetBSHMPcBMceMGOSCKLKCiBYMDOEEUiBmB2BCSgBaKOecBKhBeKIaSSAcMKQACa 26sHs3vBCRUDmCMaQ 60rHyrtBGNlB3BINJPNBEHbNLNCHVPzBpDpBrBvBZzB1BpBZFZlBCAZLADZTB1B5DNHTUXHJGVREJbLEFRTFGhBDNWJJNK3BKNBCPLBdOCNJBVUTCBUFEVNzBWhBR -2qHg4sBFsCRePAIQlBoBCG9CiC5BcNAlByBXAY0CSaOGDKM4BqBkDC6BWqBGqCgBcGYFUOQ szqH4ytB-BnBCNmBNUbUDFOEIgBRQAWMe6BmBKUSCINBKQIESLOEAiBOQkBAAWIGSJSEiBe-BE2BUEFMAILoBUiCfMTeOKNdPATIGiBHORBLLCAT6BRMPhBfGfHPDfYhBHTRLONgBHaTUGaLSSKgBKVaLkBMyBH 2jtHghwBdLpBaPkBIIGWPELUEwBPDDGJDAYTYVObJJGSwBTaUsBLQxBQLOVIAWXIJYpBRDYdJDUHDxBaEIzBaWeJqBhBCFHnBIPIGKDOjBJPMXCZMGcFiBPEHKPElBLXMHLRBBHVK spsH42wB4BmCEcDCMKGYUc2ByB-BUGOmBQoDeoDyB2BKAOIHgBKuBL 8yrHw3vBgBcEMaWSaGAGgBiBqB-BgFsBoBQCMKMeqBqB6CUgC8BKmBcgB 2isHkqwBMJUBiBSQlBDHUFMEKH umsHyowBOLQIGNWQUAGLJFELPLDNYCCTUVICAJMJaCDXMFWACJiBRSXWOYVCNKFEVPRHjBPLJIAFeRQPFXVLKxBcGYJmBYoBBQKMLkBFSKiBBQMOBOGAJMFHRgBTAHQNCNcNALKDHhB gorH89tBSFBFQZKAIQUDGXeFCRORRNAHJPLBXUPAbXDJZJHIGEROBQbBHKhBDKQAOLKEQJABQWASQBRICKMgBICQOJAMOA 8nsH66tBPHZBDJNFXGfJJPFCJXpCbBRVbGFTPLdhBHFGHTRHRdxBEARJHAHpBZBPlBGJHNpBtBIjBQNJJMFBBnBHNUrBAjBIH szqH4ytBa8BCegBCIGIREKHGKAJCOAGIHaLDFJDOCiBMMNFHGEUSSJCCMZJAGHJDIYQEKFKYcBOcBCEXG9BNPOAoBGIoBDII y-mHw4vBoBTCPNdPETVHFCGNARRXKDEICCeOSGWMMgBE 2onHo9vBGHKEeJDFIPcFCTQbUFLNCRMZQJHABRRAFFMLJNJCDT5BRMGFAIMLQjBIEGPIhBAlCbXfJbXJZIHMRALSXQGIUEYmBPwBRaOeoBM0BpBwBFuBsBDcQISUFMQBCOID kqpH65wBBHRGJWaHEL ursH24tBBHePHPGVxBRDFONPFXVBPAHgBHORUIOXsBZFhBbHHN ossHiwtBjBJvBXZEzB5BLBFNXBVLFVBjBHHBJKPARZNFdjBRSNErBFHIRFnBhB7BWXAXjBJBtBTFBRPJBNRHDTRPITFhBWtBHPKHMhBoBJKLBJJHUJHd iisH2zsBXeLLTYZEtBdPCAVbLdcRe7BiBnBAbfXDDLJBVIFoBFCNHFQtCXnD3CjBAJIpBHXGJKlBAJLJ9BT5BE_CFlBJfPRHjBD1CIVQPCZJzBJXLJPxBGnBD5B wmrHq8rBzBOtCyBxBoBGIHIPLIWHHBNXPtB6BILIGOPIESVKIbiBRGIUvC2CGUTOOQZ0BGaWUBcJAIYJiBNMLmBZkBCKhBsCFIbFPSiBSPqBLIEEDOHCICFEGIjB-C 4wtHu7qBHAHSWGCTHD iqtHqkrBMHkBByCEDRQZPDHRGRoCnBTjBLDNKTFBOXaPIXBXcHAHOPAEIHOGWVaMI optHqpsBCDiBEBtBNDDLQVDDLEJFLWfGEaTYCKcDYG ossHiwtBWIiBVMVAZiBhCaCcTuBBUnBOHSAMOeIcLQfCZcnBBVmBJOTWESJSXFTQLmBWyBCMODqBOcJGFaGCESMEKDY-BAQUOHOQaBSUSEMMEA-BUUEUUECSScaUAIlBQHkBYgBQiBacQCKUiBJUESVcK wptH24tBXvBDbHBFRFlCHLAbLlBPANHJXRRjBpDCPIBTZNBLNClBUlBFZLLCZMRmBAZFJNXFXjBfEHFPbELRRR9BAPHDEHPJBLLNEP5BtCHAPPbnCNJdxBRHJZNGhBHjBZJhBYjBGlBLJNANPJvBlBXhC9B1CjBvBpBrBTRVZnCH9BtBnBRd9BhG9BvELzBbvBFnDIpC gksHsurBXJFLbJJCEGJOvBIRYVMhBJAkBSCBOZEFOPEJQCMSASOHoBNUTGPBHWVERMMMEWKIHIMMJOaIODiBWdyBCOxBUGYFOMGOaTgBHuBVoBGeOGFkBQUBYQkByB-BAWMOJcsBJEIQBCKiBCYoBMAIFEGuBAWqBCkBHQYYBwBXYrBKNUGgB 86tH2vvBHXlBjBPxBdbXHTf_BjBVbJrBMhBAnBTdvBdVdFlBGjBUnBebITnBvCLSbjBI1BLhBP1DxBxDB1CX3BTXAbGJPhCHHEPNNJnBJjDdxBP9BK5BICEJb9BHpB gppHqrtBQBJNAZLENJATTMEGLDKSVaGDEGyBI g0pHsttBKBCPNBLKOK 63pHgutBGHRfLOGIFIYK ivpH-0tBOTXELHBLHGDOMAEKUG sspHq2tBKNMKEFCdKAFNMIALPFKZTIXFJGSSFcISNOKE whpHo3tBWNNLPBBKKS qvpHw8tBEDbNjBHDGEMMLIMQIYA gypH6nuBOJSEKJDJKBDHMRTBALJFKLQEPNIPQDHPGRQABKICOBLNGHFFAZOGEQDGMKGFFHEJKEFCSiBHAIGMHDNUHJAAFQBAUIAWhBFRGRWLCJhBHHIEKNECLFKxBFNVLAPJAHJCTTANMBNJCPRICExBLBcNIPFHSHCAMPACSGDIQGJDPOFDRKFMSEHICEXMIGSaLIIJOQEFKEGDEHDHKBFFEdLBGFBCGPBGEFCCKKJQEFGICJIKDAGGBLKLLCGVHDEWYJUYAUSENFPMEFNGDKGGLCMIEFABMSICOJOGKMBDKLBNQQGAKJJJKLDOabiBBSTAPVROZhBGAHNrBJK1BHPNDINHFGNDHKHDDnBGLJRCRJJEccWJWSCUbMICDIEEIBAJMCBUMKTQKIDOUiBOAJQUAAJHFEJgBHgBmBHAKW6BQ 4zpH4suBYXHHRCIHRAFXFUHGacFCMG 2isHkqwBuB2BLQAmBWgCaiBCQHKYC 6lsHuxwBeJKRUN6BFIJoBTkBhBJAEFDDIJDHKDFFKFAVIDLLNBNcLGdONHERLAFJREFRTLAJZBR9B 6lsHuxwBkBiB2BwDYY 4jrHo1rBQJAPxBlBPBBMSWBOkBS gksHsurBGXJZEhBJRGrBBtBILTdKlBUHPhBBpBCnBOdXNDTRJDX5BXJ1BCbMXadARKRPJPAHOBWTGbiBRATMHFJMVCjBeTFNNANFAETNJAPZAPQAMPCG-CRcVQRsBKWOKFOIOMCEIAWLaiBSBYNkBTcCWJSAST6BAeXeBQrBmBEgBRuBAWZiBtBoBPiBZanE0CRCjD2BtBoBFSRC',
    C:'連江縣0;1;2;3;4;5|宜蘭縣6;7,8,9,10,11,12|彰化縣13,14,15,16|南投縣-15,17,18,19,20,21|雲林縣22;23;24;25;-16,-22,26,27|基隆市28,29|臺北市30|新北市-13,31,32,-29,33|臺中市-10,34,-18,-14,35,36,37|臺南市38,39,40|桃園市-12,41,42,-32|苗栗縣-37,43,44,45|嘉義市46|嘉義縣-21,47,-41,48,-27|金門縣49;50;51|高雄市-20,52,53,54,55,-39,-48|臺東縣56;57;58;-54,59,60,61|花蓮縣-9,62,-60,-53,-19,-35|澎湖縣63;64;65;66;67;68;69;70;71|新竹市-45,72,73|新竹縣-11,-38,-46,-74,74,-42|屏東縣75;-55,-62,76'};
  const AB='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function nums(s){const o=[];let v=0,k=0;for(const c of s){const n=AB.indexOf(c);v|=(n&31)<<k;if(n&32)k+=5;else{o.push(v&1?~(v>>>1):v>>>1);v=k=0}}return o}
  let LAND=null;
  /* [{n 縣市, P:[[[經度, 緯度]…]…] 一塊地一圈, c:{lat,lng} 最大那一塊的中間}] */
  function land(){if(LAND)return LAND;const A=SHAPE.A.split(' ').map(s=>{const N=nums(s),P=[];let x=0,y=0;for(let i=0;i<N.length;i+=2)P.push([(x+=N[i])/1000,(y+=N[i+1])/1000]);return P});
    return LAND=SHAPE.C.split('|').map(s=>{const n=s.match(/^\D+?(?=-?\d)/)[0],P=s.slice(n.length).split(';').map(r=>r.split(',').flatMap(t=>{const i=+t,a=i<0?[...A[~i]].reverse():A[i];return a.slice(0,-1)})),
      big=P.reduce((a,b)=>b.length>a.length?b:a),X=big.map(p=>p[0]),Y=big.map(p=>p[1]),k=[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)];return {n,P,c:{lat:(k[1]+k[3])/2,lng:(k[0]+k[2])/2},s:(k[2]-k[0])*(k[3]-k[1])}})}
  /* 這一點在哪個縣市（簡圖上的）。嘉義市這種被別的縣市圍在裡面的，兩個都會算到：小的那個才對 */
  const inR=(R,x,y)=>{let k=false;for(let i=0,j=R.length-1;i<R.length;j=i++){const [a,b]=R[i],[c,d]=R[j];if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)k=!k}return k},
    whose=g=>land().filter(c=>c.P.some(R=>inR(R,g.lng,g.lat))).sort((a,b)=>a.s-b.s)[0];
  /* 縣市名稱寫在哪裡：本來在中間；那裡已經有點、有地點的名稱，就往旁邊挪一點，還要在同一個縣市裡，不然就不寫（兩個字疊在一起，兩個都看不清楚）。
   * no＝不可以寫字的地方 [左,上,右,下]、wide＝一串字有多寬。回傳 [{n,x,y}]（字的中間） */
  const MOVE=[[0,0],[0,17],[0,-17],[36,0],[-36,0],[36,17],[36,-17],[-36,17],[-36,-17]];
  function names(v,W,H,no,wide){const o=[],N=no.slice();for(const c of land()){const q=px(v,W,H,c.c),w=wide(c.n)/2;
    for(const [dx,dy] of MOVE){const x=q.x+dx,y=q.y+dy,b=[x-w,y-8,x+w,y+8];if(b[0]<2||b[1]<2||b[2]>W-2||b[3]>H-2||N.some(a=>hit(a,b))||(dx||dy)&&whose(geo(v,W,H,x,y))!==c)continue;N.push(b);o.push({n:c.n,x,y});break}}return o}
  /* 畫簡圖用的座標：放大 10 級時的點，從臺灣的左上角算起（數字小，寫成字比較短）。畫一次就好，之後只換 box 的範圍 */
  const Z0=10,OX=mx(117.5)*size(Z0),OY=my(27)*size(Z0),r1=v=>Math.round(v*10)/10,wx=lng=>mx(lng)*size(Z0)-OX,wy=lat=>my(lat)*size(Z0)-OY;
  const path=P=>P.map(R=>'M'+R.map(p=>`${r1(wx(p[0]))} ${r1(wy(p[1]))}`).join('L')+'Z').join(''),
    /* 不用圍起來的線（海岸線）：座標跟簡圖同一套，蓋在上面才對得準 */
    line=P=>'M'+P.map(p=>`${r1(wx(p[0]))} ${r1(wy(p[1]))}`).join('L'),
    box=(v,W,H)=>{const k=2**(Z0-v.z);return [wx(v.c.lng)-W/2*k,wy(v.c.lat)-H/2*k,W*k,H*k].map(n=>Math.round(n*1000)/1000)};
  /* ---------- 地點的狀態 ----------
   * s＝會勘路線的一站（TRIP.stops）。ok 都會勘了、part 做到一半（有的還沒會勘，或清單沒填完）、no 還沒開始；todo＝名單上有、還沒建立 */
  const ST=[['ok','已會勘'],['part','會勘中'],['no','還沒會勘'],['todo','還沒建立']],st=s=>!s.done?'no':s.done<s.X.length||s.left?'part':'ok';
  /* 底圖。代號存在設定裡，只能新增、不可以改名；e、p 是國土測繪中心的圖層 */
  const BASE=[['e','電子地圖'],['p','空拍照片'],['','離線簡圖']],LAYER={e:'EMAP',p:'PHOTO_MIX'},NLSC={s:20.4,n:26.7,w:116.4,e:122.6};
  const url=(b,t)=>`https://wmts.nlsc.gov.tw/wmts/${LAYER[b]}/default/GoogleMapsCompatible/${t.z}/${t.y}/${t.x}`;
  /* 看哪些：代號存在設定裡，只能新增、不可以改名 */
  const SHOW=[['','全部'],['no','還沒會勘'],['prob','有問題'],['todo','還沒建立']];
  /* 設定可能是別支手機來的、壞的：讀的時候才檢查 */
  const opt=s=>{const m=s.map&&typeof s.map==='object'?s.map:{},k=(L,v)=>L.some(q=>q[0]===v)?v:L[0][0];return {b:k(BASE,m.b),w:k(SHOW,m.w)}};
  return {ZMIN,ZMAX,BASE,SHOW,ST,NLSC,TW,mx,my,px,geo,pan,zoom,keep,fit,tiles,bunch,spot,labels,names,whose,bar,land,path,line,box,st,url,opt}})();
/*@@PURE-END*/
/* ================= 畫面 =================
 * 一頁三個分頁：「地圖」看每個地點在哪裡、會勘到哪裡；「涵蓋」看無線電打到哪裡（radio/cover.js，跟地圖共用同一個框）；「名單」看應該要有哪些單位、哪些還沒建立。
 * MP＝這一頁現在的樣子：tab 分頁（m 地圖、c 涵蓋、r 名單）、v 地圖看哪裡（{c,z}）、sel 點了哪一個、W×H 地圖那一塊多大、hit 畫面上的點（點選用）、on 名單上勾了哪幾筆、un 可以復原的、
 *   net 線上地圖載到幾張、幾張載不到、me 手機現在的位置（只留在記憶體，不可以存） */
const MP={tab:'m',v:null,fv:null,sel:'',cl:[],W:0,H:0,hit:[],on:new Set(),un:[],net:{ok:0,bad:0},me:null,d:'',tt:0,tx:0,ty:0,wt:0};
const mpOpt=()=>MAP.opt(settings),mpSave=o=>{settings.map={...mpOpt(),...o};saveSettings()};
/* 不知道在哪裡的設備，名單上可能是哪一個。使用者按「是同一個」以後才可以用名單上的位置，所以要請他去確認 */
const rlMay=X=>{const r=rlM().M.rows.find(r=>r.st==='maybe'&&r.e.lat!=null&&!ROSTER.doubt(r.e)&&r.m.some(p=>p.X.some(q=>X.some(x=>x.id===q.id))));return r?rlName(r.e):''};
const rlName=e=>RADIO.unitName(e)||RADIO.unitLabel(e),rlTeam=e=>e.post?RADIO.unitLabel({br:e.br,grp:e.grp,post:''}):e.grp?e.br:'';
const rlDev=X=>Object.entries(X.reduce((o,x)=>({...o,[x.kind]:(o[x.kind]||0)+1}),{})).map(([k,c])=>`${RADIO.KIND[k].n} ${c} ${RADIO.KIND[k].q}`).join('、');
/* 地圖上的點：手機裡的地點（一個單位一個，跟會勘路線的一站一樣），加上名單上還沒建立的（空心的）。
 * 藏起來的種類不算（trAll、rlM 都已經拿掉）；名單上位置可疑的不畫 */
/* 只知道是「同一隊」的車、船不畫：畫了會變成它在別的安檢所那裡（排順序可以這樣猜，地圖不行）。和沒有位置的一起列在下面 */
const mpAt=s=>s.pb==='team'?null:s.p;
function mpPts(){const L=[];for(const s of trAll())if(mpAt(s))L.push({id:'s:'+s.id,g:s.p,n:s.n,st:MAP.st(s),s});
  for(const r of rlM().M.rows)if(r.st==='miss'&&r.e.lat!=null&&!ROSTER.doubt(r.e))L.push({id:'r:'+r.i,g:{lat:r.e.lat,lng:r.e.lng},n:rlName(r.e),st:'todo',r});return L}
const mpHas=(p,w)=>w==='todo'?p.st==='todo':w==='no'?!!p.s&&p.s.done<p.s.X.length:w==='prob'?!!p.s&&p.s.open>0:true;
const mpNow=()=>{if(MP.tab==='c')return cvPins();const w=mpOpt().w;return mpPts().filter(p=>mpHas(p,w))};
/* ---------- 線上地圖的圖磚 ----------
 * 一次最多載 6 張，離中間近的先載；載不到的隔 1 秒、3 秒再試，3 次都不行就先空著（下面的簡圖還在），等網路回來或地圖再動一下才重來（mtAgain）。
 * 捏著縮放時每一級的圖都不一樣：手放開才去拿新的那一級，舊的先放大縮小頂著，新的都到了才拿掉。
 * 只會把「要看哪一塊地圖」送出去，不會送設備的資料；連網址也不給（no-referrer）。st：0 排隊、1 正在載、2 等一下再試、3 好了、4 載不到 */
const MT={m:new Map(),q:[],n:0,z:-1};
function mtDrop(k){const t=MT.m.get(k);if(!t)return;MT.m.delete(k);clearTimeout(t.tm);t.img.onload=t.img.onerror=null;if(t.st===1){MT.n--;t.img.removeAttribute('src')}t.img.remove()}
function mtReset(){for(const k of [...MT.m.keys()])mtDrop(k);MT.q=[];MT.n=0;MT.z=-1}
function mtPump(){while(MT.n<6&&MT.q.length){const k=MT.q.shift(),t=MT.m.get(k);if(!t||t.st!==0)continue;t.st=1;MT.n++;
    t.img.onload=()=>{t.st=3;MT.n--;MP.net.ok++;MP.net.bad=0;t.img.classList.add('ok');mtPump();mtTidy();mtNet()};
    t.img.onerror=()=>{MT.n--;t.img.removeAttribute('src');if(++t.no>2){t.st=4;t.at=Date.now();MP.net.bad++;mtNet()}else{t.st=2;t.tm=setTimeout(()=>{if(MT.m.get(k)===t){t.st=0;MT.q.push(k);mtPump()}},t.no>1?3000:1000)}mtPump();mtTidy()};
    t.img.src=MAP.url(t.b,t)}}
/* 載不到的重新排隊：剛剛才失敗的先等等（2 秒起，每次加倍，最多 16 秒），不要一直去敲人家的伺服器。now＝網路剛回來，不用等 */
function mtAgain(now){for(const [k,t] of MT.m)if(t.st===4&&(now||Date.now()-t.at>=Math.min(16,2**t.rd)*1000)){t.st=0;t.no=0;t.rd++;MT.q.push(k)}}
/* 新的那一級都有結果了（載到或載不到），舊的幾級才拿掉 */
function mtTidy(){const A=[...MT.m.values()].filter(t=>t.z===MT.z);if(A.length&&A.every(t=>t.st>2))for(const [k,t] of MT.m)if(t.z!==MT.z)mtDrop(k)}
/* 每一張現在要放在哪裡、多大；邊緣用四捨五入對齊，兩張中間才不會有一條縫。看不到的拿掉 */
function mtPlace(){const v=MP.v,{W,H}=MP,S=256*2**v.z,cx=MAP.mx(v.c.lng),cy=MAP.my(v.c.lat);
  for(const [k,t] of MT.m){const n=2**t.z,s=S/n,l=(t.x/n-cx)*S+W/2,u=(t.y/n-cy)*S+H/2;if(l>W+64||u>H+64||l+s<-64||u+s<-64){mtDrop(k);continue}
    const a=Math.round(l),c=Math.round(u),q=t.img.style;q.left=a+'px';q.top=c+'px';q.width=Math.round(l+s)-a+'px';q.height=Math.round(u+s)-c+'px';q.zIndex=t.z===MT.z?1:0}}
function mtTiles(still){const el=$('#mpt');if(!el)return;const v=MP.v,{W,H}=MP,b=mpOpt().b;for(const [k,t] of MT.m)if(t.b!==b)mtDrop(k);
  const want=b?MAP.tiles(v,W,H,{box:MAP.NLSC}):[],far=t=>(t.l+t.s/2-W/2)**2+(t.t+t.s/2-H/2)**2;if(!b)MT.z=-1;else if(still||MT.z<0)MT.z=want.length?want[0].z:MT.z;
  if(want.length&&want[0].z===MT.z)for(const t of want.sort((a,c)=>far(a)-far(c))){const k=`${b}/${t.z}/${t.x}/${t.y}`;if(MT.m.has(k))continue;
    const img=new Image();img.alt='';img.draggable=false;img.decoding='async';img.referrerPolicy='no-referrer';el.append(img);MT.m.set(k,{b,z:t.z,x:t.x,y:t.y,img,st:0,no:0,tm:0,at:0,rd:1});MT.q.push(k)}
  if(still)mtAgain();mtPlace();mtPump();mtTidy()}
/* 線上地圖載不到（沒有網路、被擋；本來好好的，後來連續好幾張不行也算）：說一聲，縣市名稱照簡圖的畫。net.bad＝從上一張成功之後失敗幾張 */
const mtOff=()=>!!mpOpt().b&&(navigator.onLine===false||MP.net.bad>(MP.net.ok?3:0));
function mtNet(){const el=$('#mpn'),off=mtOff();if(!el||el.hidden===!off)return;el.hidden=!off;mpPins()}
/* ---------- 畫 ---------- */
const mpTextW=s=>[...s].reduce((a,c)=>a+(c.charCodeAt(0)>255?12.6:7.2),4);
/* 相距幾點以內的合成一個。「涵蓋」的點比較小，也不寫有幾個：數字會跟路段的號碼搞混 */
const mpR=()=>MP.tab==='c'?14:27;
const MPG={ok:'✓',part:'',no:'',todo:'＋',cv:''};
/* 點和名稱。擠在一起的合成一個寫數字；名稱寫得下才寫（點了一樣看得到）。縣市名稱只有簡圖才寫：線上地圖自己有 */
function mpPins(){const el=$('#mpp');if(!el)return;const v=MP.v,{W,H}=MP,Q=[];for(const p of mpNow()){const q=MAP.px(v,W,H,p.g);if(q.x>-20&&q.y>-20&&q.x<W+20&&q.y<H+20)Q.push({x:q.x,y:q.y,p})}
  /* 右上角的按鈕、左上角的出處、左下角的比例尺上面不寫字 */
  const G=MAP.bunch(Q,mpR()),one=g=>g.L.length===1?g.L[0].p:null,NO=[[W-60,0,W,212],[0,0,150,26],[0,H-32,120,H]];if(MP.tab==='c')NO.push(...cvNos(NO,G));const B=G.map(g=>({x:g.x,y:g.y,r:one(g)?13:16,w:one(g)?mpTextW(one(g).n):0})),T=MAP.labels(B,W,H,16,NO);MP.hit=G;let h='';
  if(v.z<11.5&&(!mpOpt().b||mtOff()))for(const c of MAP.names(v,W,H,[...NO,...B.map(MAP.spot),...T.filter(Boolean).map(t=>t.b)],mpTextW))h+=`<b class="mpk" style="left:${(c.x-mpTextW(c.n)/2).toFixed(1)}px;top:${(c.y-8).toFixed(1)}px">${c.n}</b>`;
  G.forEach((g,i)=>{const p=one(g),at=`left:${g.x.toFixed(1)}px;top:${g.y.toFixed(1)}px`,t=T[i];
    if(!p){const on=MP.sel==='c'&&g.L.some(q=>MP.cl.includes(q.p.id));/* 裡面有還沒建立的：外面多一圈紅的，不然看全部的時候看不出來哪裡有漏 */h+=`<i class="mpin ${MP.tab==='c'?'cv ':''}cl${g.L.some(q=>q.p.st==='todo')?' td':''}${on?' on':''}" style="${at}">${MP.tab==='c'?'':g.L.length}</i>`;return}
    h+=`<i class="mpin ${p.st}${p.s&&p.s.pb==='addr'?' ab':''}${MP.sel===p.id?' on':''}" style="${at}">${MPG[p.st]}${p.s&&p.s.open?`<b>${p.s.open>99?'99+':p.s.open}</b>`:''}</i>`;
    if(t&&p.n)h+=`<b class="mpn" style="top:${(t.y-8).toFixed(1)}px;${t.a==='end'?`right:${(W-t.x).toFixed(1)}px`:`left:${t.x.toFixed(1)}px${t.a==='middle'?';transform:translateX(-50%)':''}`}">${esc(p.n)}</b>`});
  if(MP.me){const q=MAP.px(v,W,H,MP.me);h+=`<i class="mpme" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px"></i>`}
  if(MP.tab==='c')h+=cvMarks();el.innerHTML=h;const s=MAP.bar(v),sb=$('#mps');if(sb){sb.style.width=s.w.toFixed(0)+'px';sb.textContent=s.t}}
function mpDraw(still=true){const el=$('#mpl');if(!el)return;el.setAttribute('viewBox',MAP.box(MP.v,MP.W,MP.H).join(' '));mtTiles(still);if(MP.tab==='c')cvDraw(still);mpPins()}
let mpRaf=0;const mpSoon=()=>{if(!mpRaf)mpRaf=requestAnimationFrame(()=>{mpRaf=0;mpDraw(false)})};
/* 全部看得到的畫面。只有一個點時不要放到最大：看不出來在哪個縣市。
 * 右邊多留一點：最北邊的點常常就在右上角，會被那一排按鈕蓋住、點不到 */
const mpFit=()=>MAP.fit(MP.tab==='c'?cvView():mpNow().map(p=>p.g),MP.W,MP.H,{pad:[40,70,40,30],max:13});
/* 地圖看哪裡：自動抓的範圍（fv）在使用者自己移過、放大過之前，每次打開都重新抓。不然剛確認、剛建立的地點會在畫面外，看起來像沒有加進去（v43） */
function mpSize(){const el=$('#mpg');if(!el)return false;const W=el.clientWidth,H=el.clientHeight;if(!W||!H)return false;MP.W=W;MP.H=H;if(!MP.v||MP.v===MP.fv)MP.v=MP.fv=mpFit();return true}
/* ---------- 手勢 ----------
 * 一根手指拖、兩根手指捏（捏的地方不動）、點兩下放大、滑鼠滾輪。點到點上由座標找最近的（重疊時手指不一定點得到那個元素）。
 * 這一塊關掉瀏覽器自己的手勢（touch-action:none），所以「往右滑回上一頁」在地圖上不會動 */
function mpHitAt(x,y){let best=null,d=26;for(const g of MP.hit){const q=Math.hypot(g.x-x,g.y-y);if(q<d){d=q;best=g}}return best}
function mpTap(x,y,ts){const g=mpHitAt(x,y),{W,H}=MP,c=MP.tab==='c';if(c&&cvTap(x,y,g))return;
  if(g&&g.L.length>1){const f=MAP.fit(g.L.map(q=>q.p.g),W,H,{pad:70,max:17});
    /* 放到最大也分不開（同一個位置）：不要白白放大，直接列出來讓他選 */if(f.z<MP.v.z+.4||MAP.bunch(g.L.map(q=>MAP.px(f,W,H,q.p.g)),mpR()).length<2){MP.cl=g.L.map(q=>q.p.id);return mpSel('c')}MP.v=f;MP.sel='';mpCardSet();return mpDraw()}
  if(g)return mpSel(g.L[0].p.id);
  if(ts-MP.tt<340&&Math.hypot(x-MP.tx,y-MP.ty)<40){MP.tt=0;MP.v=MAP.zoom(MP.v,W,H,x,y,MP.v.z+1);return mpDraw()}
  MP.tt=ts;MP.tx=x;MP.ty=y;/* 涵蓋：點空的地方＝問這裡收不收得到 */if(c)return cvSpot(x,y);if(MP.sel)mpSel('')}
function mpBind(){const el=$('#mpg');if(!el)return;const P=new Map();let tap=null;const at=e=>{const r=el.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
  el.onpointerdown=e=>{if(e.pointerType==='mouse'&&e.button)return;try{el.setPointerCapture(e.pointerId)}catch(_){/* 手指已經放開了 */}const p=at(e);P.set(e.pointerId,p);tap=P.size===1?{x:p.x,y:p.y,t:e.timeStamp,ok:true}:null};
  el.onpointermove=e=>{const o=P.get(e.pointerId);if(!o)return;const p=at(e),{W,H}=MP;
    if(P.size===1){if(tap&&tap.ok&&Math.hypot(p.x-tap.x,p.y-tap.y)<8)return;if(tap)tap.ok=false;MP.v=MAP.pan(MP.v,p.x-o.x,p.y-o.y)}
    else if(P.size===2){const [ia,ib]=[...P.keys()],a0=P.get(ia),b0=P.get(ib);P.set(e.pointerId,p);const a1=P.get(ia),b1=P.get(ib),d0=Math.hypot(a0.x-b0.x,a0.y-b0.y)||1,d1=Math.hypot(a1.x-b1.x,a1.y-b1.y)||1,mx=(a0.x+b0.x)/2,my=(a0.y+b0.y)/2;
      MP.v=MAP.pan(MAP.zoom(MP.v,W,H,mx,my,MP.v.z+Math.log2(d1/d0)),(a1.x+b1.x)/2-mx,(a1.y+b1.y)/2-my)}
    P.set(e.pointerId,p);mpSoon()};
  el.onpointerup=el.onpointercancel=e=>{if(!P.delete(e.pointerId))return;if(P.size)return void(tap=null);const t=tap;tap=null;
    if(e.type==='pointerup'&&t&&t.ok&&e.timeStamp-t.t<600)return mpTap(t.x,t.y,e.timeStamp);mpDraw()};
  el.addEventListener('wheel',e=>{e.preventDefault();const p=at(e);MP.v=MAP.zoom(MP.v,MP.W,MP.H,p.x,p.y,MP.v.z-Math.max(-1,Math.min(1,e.deltaY/240)));mpSoon();clearTimeout(MP.wt);MP.wt=setTimeout(mpDraw,170)},{passive:false});
  /* iPhone：不擋的話，拖完馬上點旁邊的按鈕，那一下會被吃掉 */el.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  el.onkeydown=e=>{const d={ArrowLeft:[70,0],ArrowRight:[-70,0],ArrowUp:[0,70],ArrowDown:[0,-70]}[e.key],z={'+':1,'=':1,'-':-1}[e.key];if(!d&&!z)return;e.preventDefault();MP.v=d?MAP.pan(MP.v,d[0],d[1]):MAP.zoom(MP.v,MP.W,MP.H,MP.W/2,MP.H/2,MP.v.z+z);mpDraw()}}
addEventListener('resize',()=>{if(view.name==='map'&&MP.tab!=='r'&&mpSize())mpDraw()});
for(const k of ['online','offline'])addEventListener(k,()=>{if(view.name!=='map'||MP.tab==='r')return;if(k==='online'){mtAgain(true);mtPump()}mtNet()});
/* ---------- 地圖分頁 ---------- */
const MPBY={geo:'設備資料的座標',ph:'照片的座標',ro:'單位名單上的位置',addr:'地址寫的鄉鎮市區，大概的位置',unit:'同一個單位別臺的位置'},mpSt=k=>MAP.ST.find(q=>q[0]===k)[1];
/* 點了之後的那張卡，蓋在地圖下半：不用往下捲就看得到、按得到 */
function mpCard(){const id=MP.sel;if(!id)return '';if(MP.tab==='c')return cvCard(id);const P=mpPts(),ap=trOpt().app,x='<button class="mpcx" data-act="mpClose" aria-label="關掉">✕</button>';
  if(id==='c'){const L=P.filter(p=>MP.cl.includes(p.id));return L.length?`<div class="panel mpc">${x}<p><b>這裡有 ${L.length} 個地點</b></p><div class="mpcl">${L.map(p=>`<button class="pbr" data-act="mpPick" data-id="${esc(p.id)}"><span>${esc(p.n)}<small>${mpSt(p.st)}</small></span><i>›</i></button>`).join('')}</div></div>`:''}
  const p=P.find(p=>p.id===id);if(!p)return '';
  if(p.s){const s=p.s,fx=!s.g&&trFix(s);return `<div class="panel mpc">${x}<p><b>${esc(s.n)}</b>${s.u&&s.u!==s.n?`<small>${esc(s.u)}</small>`:''}</p>
      <p class="note">${[rlDev(s.X),TRIP.said(s),s.open?`${s.open} 件待處理`:''].filter(Boolean).join('・')}<br>位置：${MPBY[s.pb]||'大概的位置'}</p>
      <div class="${s.to||fx?'two':'stack'}"><button class="b primary" data-act="trSee" data-id="${s.id}">開啟</button>${s.to?`<a class="b" href="${esc(TRIP.link(s,ap))}" target="_blank" rel="noopener">導航</a>`:fx?`<button class="b" data-act="trGeo" data-id="${s.id}">填座標</button>`:''}</div></div>`}
  const e=p.r.e,t=rlTeam(e);return `<div class="panel mpc">${x}<p><b>${esc(p.n)}</b>${t?`<small>${esc(t)}</small>`:''}</p><p class="note">名單上有，手機裡還沒建立。${e.ad?`<br>📍 ${esc(e.ad)}`:''}<br>位置是名單上寫的，到現場量到的比較準。</p>
    <div class="two"><button class="b primary" data-act="rlMake1" data-i="${p.r.i}">建立固定臺</button><a class="b" href="${esc(TRIP.link({to:`${e.lat},${e.lng}`},ap))}" target="_blank" rel="noopener">導航</a></div><button class="b ghost" data-act="rlSkip1" data-i="${p.r.i}">這個單位不用建立</button></div>`}
const mpCardSet=()=>{const el=$('#mpc');if(el)el.innerHTML=mpCard()};
function mpSel(id){MP.sel=id;mpPins();mpCardSet()}
/* 地圖那一塊，兩個分頁共用。lay＝疊在圖磚上、點的下面 */
function mpFrame(o,lay='',say='點一下地點看內容'){if(!MP.d)MP.d=MAP.land().map(c=>MAP.path(c.P)).join('');
  return `<div class="mpw"><div class="mpg" id="mpg" tabindex="0" role="application" aria-label="地圖。拖曳移動，兩指縮放，${say}"><svg class="mpl" id="mpl" preserveAspectRatio="none" aria-hidden="true"><path d="${MP.d}"/></svg><div class="mpt" id="mpt"></div>${lay}<div class="mpp" id="mpp"></div></div>
    <div class="mpz"><button data-act="mpZoom" data-d="1" aria-label="放大">＋</button><button data-act="mpZoom" data-d="-1" aria-label="縮小">－</button><button data-act="mpAll" aria-label="看全部的地點">全部</button><button data-act="mpMe" aria-label="我現在的位置">◎</button></div>
    ${o.b?'<span class="mpa">© 內政部國土測繪中心</span>':''}<span class="mps" id="mps"></span>
    <p class="mpx" id="mpn" hidden>線上地圖載不進來，先看離線簡圖。網路恢復會自己再試，也可以移動一下地圖。</p><div id="mpc">${mpCard()}</div></div>`}
function mpPage(o){const P=mpPts(),S=trAll(),n=w=>P.filter(p=>mpHas(p,w)).length,lost=S.filter(s=>!mpAt(s)),hid=rlM().M.rows.filter(r=>r.st==='miss'&&(r.e.lat==null||ROSTER.doubt(r.e))).length,ap=trOpt().app;
  return `<div class="two"><select data-mp="w" aria-label="看哪些地點">${kOpt(MAP.SHOW.map(([v,t])=>[v,`${t}（${n(v)}）`]),o.w)}</select><select data-mp="b" aria-label="底圖">${kOpt(MAP.BASE,o.b)}</select></div>
  ${mpFrame(o)}
  <div class="mpleg">${MAP.ST.map(([k,t])=>{const c=P.filter(p=>p.st===k).length;return c||k!=='todo'?`<span><i class="mpin ${k}">${MPG[k]}</i>${t} ${c}</span>`:''}).join('')}${P.some(p=>p.s&&p.s.pb==='addr')?'<span><i class="mpin no ab"></i>虛線：只知道鄉鎮市區</span>':''}</div>
  ${P.length?'':`<p class="note">${S.length?'這些地點都還不知道在哪裡。':'還沒有地點。'}到「名單」匯入單位名單，或在設備資料填座標、地址，地圖上就會出現。</p>`}
  ${lost.length?`<details class="panel" data-sec="mplost"${isOpen('mplost',lost.length<6)?' open':''}><summary>還不知道在哪裡（${lost.length}）</summary><div class="trs" style="margin:0">${lost.map(s=>{const may=rlMay(s.X);return `<div class="trr"><button data-act="trSee" data-id="${s.id}"><i class="idx">·</i><span>${esc(s.n)}<small>${esc(may?`名單上的「${may}」可能就是它`:s.ad||(trFix(s)?'沒有座標，也沒有地址':'車、船跟著單位走，那裡還沒有固定臺'))}</small></span></button>${may?'<button class="chip" data-act="rlAsk">去確認</button>':s.to?`<a class="chip" href="${esc(TRIP.link(s,ap))}" target="_blank" rel="noopener" aria-label="導航到${esc(s.n)}">導航</a>`:trFix(s)?`<button class="chip" data-act="trGeo" data-id="${s.id}">填座標</button>`:''}</div>`}).join('')}</div></details>`:''}
  ${hid?`<p class="note">名單上還沒建立的單位，有 ${hid} 個沒有位置（或位置可疑），地圖上畫不出來。到「名單」看。</p>`:''}
  <details class="panel" data-sec="mphelp"${isOpen('mphelp',false)?' open':''}><summary>說明</summary><div class="pad"><p class="note" style="margin:0">一個單位一個點，車、船跟著單位走。擠在一起的寫數字，點了會放大；外面有紅圈的，裡面有還沒建立的單位。<br>位置先用設備資料的座標，沒有就用照片的座標、單位名單上的位置、地址寫的鄉鎮市區。<br>「電子地圖」「空拍照片」是內政部國土測繪中心的線上地圖，要有網路；只會把「現在看哪一塊地圖」送過去，不會送設備的資料。沒有網路時選「離線簡圖」，一樣看得到每個點在哪個縣市。<br>◎ 是手機現在的位置，只顯示在地圖上，不會存起來。</p></div></details>`}
/* ---------- 名單分頁 ----------
 * 一筆一列。要使用者決定的（不確定、還沒建立）放上面打開，其他的收起來 */
const rlSec=(k,t,n,body,open)=>n?`<details class="panel rlsec" data-sec="${k}"${isOpen(k,open)?' open':''}><summary>${t}（${n}）</summary>${body}</details>`:'';
const rlRow=(t,s,btn)=>`<div class="rlr"><span>${esc(t)}<small>${s}</small></span>${btn}</div>`;
const rlSub=e=>esc([rlTeam(e),e.ad].filter(Boolean).join('・'));
/* 手機裡的那個地方叫什麼、有什麼設備 */
const rlPlace=p=>`${esc(RADIO.unitName(p.u)||RADIO.unitLabel(p.u))}<small>${esc([p.u.post?RADIO.unitLabel({...p.u,post:''}):'',rlDev(p.X),p.X.map(x=>x.code).filter(Boolean).slice(0,4).join('、')].filter(Boolean).join('・'))}</small>`;
const rlPickBtn=c=>`<label class="b ${c}" style="cursor:pointer">匯入名單<input type="file" class="vh" data-rl="in" aria-label="選名單檔案"></label>`;
function rlPage(T){if(ROS.err)return `<p class="empty">${RLERR}</p>`;const M=T.M,c=ROSTER.tally(M);
  const help=`<details class="panel" data-sec="rlhelp"${isOpen('rlhelp',false)?' open':''}><summary>名單檔要怎麼準備</summary><div class="pad"><p class="note" style="margin:0">Excel（.xlsx）、CSV、地圖檔（KML）、政府開放資料的 GeoJSON、風哨或阿爾戈斯匯出的站臺檔都可以。<br>表格的第一列要寫欄位名稱。認得的有：名稱（或單位）、分署、隊、地址、緯度、經度（或一格「座標」）、備註。只有名稱也可以。<br>名稱寫「甲分署第八岸巡隊甲山安檢所」會自己拆開；沒寫隊的，跟著上面那一列的隊。<br>名單只是拿來比對和當作大概的位置：不會改你已經填的資料，你自己量到的座標一律優先。</p></div></details>`;
  if(!c.all)return `<div class="panel pad stack" style="margin-bottom:12px"><b>還沒有名單</b><p class="note" style="margin:0">把「應該要有哪些單位」的名單放進來，就看得出哪些還沒建立、各在地圖上的哪裡，還可以一次建立。<br>按下面的「匯入名單」選檔案。${T.P.length?`手邊沒有名單的話，先按「匯出名單」拿到手機裡現有的 ${T.P.length} 個單位，用 Excel 補上缺的再匯入。`:''}</p></div>${help}`;
  const G=k=>M.rows.filter(r=>r.st===k),miss=G('miss'),maybe=G('maybe'),no=G('no'),ok=G('ok'),like=M.rows.filter(r=>r.st==='like'||r.st==='as'),pos=M.rows.filter(r=>r.st!=='no'&&(r.far||ROSTER.doubt(r.e)));
  return `<div class="rls"><span><b>${c.ok+c.like}</b>已建立</span><span${c.miss?' class="hi"':''}><b>${c.miss}</b>還沒建立</span><span${c.maybe?' class="hi"':''}><b>${c.maybe}</b>要你確認</span></div>
  <p class="note">名單上 ${c.all} 個單位${c.no?`，其中 ${c.no} 個不用建立`:''}。${c.extra?`手機裡另外有 ${c.extra} 個單位，名單上沒有。`:''}</p>
  ${rlSec('rlmaybe','不確定是不是同一個',maybe.length,maybe.map(r=>{const p=r.m[0];return `<div class="rlq"><p>名單上的<b>${esc(rlName(r.e))}<small>${rlSub(r.e)}</small></b></p><p>你建立的<b>${rlPlace(p)}</b></p><div class="two"><button class="b" data-act="rlNope" data-i="${r.i}" data-k="${esc(p.k)}">不是</button><button class="b primary" data-act="rlYes" data-i="${r.i}" data-k="${esc(p.k)}">是同一個</button></div></div>`}).join(''),true)}
  ${rlSec('rlmiss','還沒建立',miss.length,`<div class="soh ouh rlh"><b>勾起來一次處理</b><button class="chip" data-act="rlAll">全選</button><button class="chip" data-act="rlNone">全不選</button></div>${miss.map(r=>{const y=MP.on.has(r.i);return `<button class="pbr our${y?' on':''}" data-act="rlTick" data-i="${r.i}" aria-pressed="${y}"><i class="tk"></i><span>${esc(rlName(r.e))}<small>${rlSub(r.e)}${r.e.lat==null?'<em>・名單上沒有位置</em>':''}</small></span></button>`}).join('')}`,true)}
  ${rlSec('rlpos','位置要看一下',pos.length,pos.map(r=>{const d=ROSTER.doubt(r.e);return rlRow(rlName(r.e),d?`名單上的位置可疑：${esc(d)}。先不用它。`:`你量到的位置和名單差約 ${Math.round(r.far)} 公里。用你量的，名單上的不用。`,d?`<button class="chip" data-act="rlCk" data-i="${r.i}">位置沒錯</button>`:'')}).join(''),false)}
  ${rlSec('rlextra','手機裡有、名單上沒有',M.extra.length,`${M.extra.map(p=>`<div class="rlr"><span>${rlPlace(p)}</span><button class="chip" data-act="rlExtra" data-k="${esc(p.k)}" aria-label="怎麼處理">⋯</button></div>`).join('')}${M.extra.length>1?`<div class="pad"><button class="b" data-act="rlAddAll">這 ${M.extra.length} 個都加進名單</button></div>`:''}`,false)}
  ${rlSec('rllike','寫法不一樣，算同一個',like.length,`<p class="note rln">已經算建立了，不處理也可以。</p>${like.map(r=>rlRow(rlName(r.e),`你寫的：${esc(r.m.map(p=>RADIO.unitName(p.u)).join('、'))}${r.st==='as'?'（你說過是同一個）':''}`,`<button class="chip" data-act="rlLike" data-i="${r.i}" aria-label="怎麼處理">⋯</button>`)).join('')}`,false)}
  ${rlSec('rlok','已建立，名稱一樣',ok.length,ok.map(r=>{const X=r.m.flatMap(p=>p.X);return `<button class="pbr" data-act="rlOpen" data-i="${r.i}"><span>${esc(rlName(r.e))}<small>${esc(rlDev(X))}${X.some(x=>x.kind==='fixed')?'':'<em>・還沒有固定臺</em>'}</small></span><i>›</i></button>`}).join(''),false)}
  ${rlSec('rlno','不用建立',no.length,no.map(r=>rlRow(rlName(r.e),rlSub(r.e),`<button class="chip" data-act="rlWant" data-i="${r.i}">要建立</button>`)).join(''),false)}
  ${help}<details class="panel" data-sec="rlman"${isOpen('rlman',false)?' open':''}><summary>清空名單</summary><div class="pad stack"><p class="note" style="margin:0">放錯檔案、要整份重來時用。只清名單，已經建立的設備、照片都不會動。</p><button class="b danger" data-act="rlClear">清空名單</button></div></details>`}
/* 底下那一排：有勾的時候是「建立／不用建立」，沒有勾是「匯入／匯出」。高度固定，勾了不會跳 */
const mpTop=()=>{const u=MP.un[MP.un.length-1];return u&&(u.k==='ro'?ROS.R===u.b:TD.un[TD.un.length-1]===u.c)?u:null};
function rlDock(){if(ROS.err)return '';const n=MP.on.size,u=mpTop(),has=ROSTER.live(ROS.R).length,c=ROSTER.tally(rlM().M);
  return `<div class="dock"><div><div class="dock-s"><span id="rln">${n?`已勾 ${n} 個`:u?`剛剛：${esc(u.msg)}`:!has?'先匯入名單':c.miss?'把還沒建立的勾起來，一次建立':c.maybe?`還有 ${c.maybe} 個要你確認`:'沒有漏掉的單位'}</span>${u&&!n?'<button class="chip" data-act="mpUndo">↶ 復原</button>':''}</div>
    <div class="two">${n?'<button class="b" data-act="rlSkip">不用建立</button><button class="b primary" data-act="rlMake">建立固定臺</button>':`${rlPickBtn(has?'':'primary')}<button class="b${has?' primary':''}" data-act="rlOut">匯出名單</button>`}</div></div></div>`}
const MPT=[['m','地圖'],['c','涵蓋'],['r','名單']];
PG.map={n:'地圖與名單',dock:()=>MP.tab==='r'?rlDock():'',/* 導航完切回來，還要看自己在哪裡：不要因為有新版就把 ◎ 洗掉 */half:()=>!!MP.me,
  /* 按過 ◎ 之後，地圖的中心差不多就是手機的位置：那一次打開就不記地圖看到哪裡（手機的位置不可以存） */
  st(v){if(!v)return {tab:MP.tab,v:MP.me||MP.v===MP.fv?null:MP.v};if(MPT.some(q=>q[0]===v.tab))MP.tab=v.tab;const q=v.v;if(q&&q.c&&[q.z,q.c.lat,q.c.lng].every(Number.isFinite))MP.v=MAP.keep({z:q.z,c:{lat:q.c.lat,lng:q.c.lng}})},
  show(){if(radio.err)return go('list');const T=rlM(),c=ROSTER.tally(T.M),todo=c.miss+c.maybe;
    app.innerHTML=bar(`${backBtn()}<div class="title">地圖與名單</div>`)+`<main><div class="tabs" role="tablist">${MPT.map(([v,t])=>`<button role="tab" aria-selected="${MP.tab===v}" class="${MP.tab===v?'on':''}" data-act="mpTab" data-v="${v}">${t}${v==='r'&&todo?`（${todo}）`:''}</button>`).join('')}</div>${{r:()=>rlPage(T),c:cvPage,m:()=>mpPage(mpOpt())}[MP.tab]()}</main>${this.dock()}`;
    if(MP.tab==='r')return;mtReset();MP.net={ok:0,bad:0};if(mpSize()){mpBind();mpDraw()}if(MP.tab==='c')cvGo()}};
/* ---------- 改名單、復原 ----------
 * 名單是一整份換掉的（原本那一份不動），復原就是放回去；動到設備的（建立、改寫法）走整理資料的 tdDo。
 * 兩種照做的順序記在 MP.un，「↶ 復原」一次退一步；之後又改過別的就不可以退 */
function rlPut(R,msg){if(!rlOk())return false;MP.un.push({k:'ro',a:ROS.R,b:R,msg});if(MP.un.length>20)MP.un.shift();ROS.R=R;later(RLK);MP.on.clear();return true}
async function rlTd(c,msg){if(!rlOk()||!await tdDo(c,msg))return false;MP.un.push({k:'td',c:TD.un[TD.un.length-1],msg});if(MP.un.length>20)MP.un.shift();MP.on.clear();return true}
async function mpUndo(){const u=mpTop();if(!u){MP.un=[];soRender();return toast('這之後又改過了，沒辦法復原')}MP.un.pop();if(u.k==='td')return tdUndo();ROS.R=u.a;later(RLK);MP.on.clear();soRender();toast('已復原：'+u.msg)}
const rlAt=i=>rlM().M.rows.find(r=>r.i===+i);
/* 照名單建立固定臺：編號往下排，單位照使用者自己的寫法（ROSTER.unitFor）、地址照名單。
 * 座標不帶：名單上的只是大概的位置，填進去就分不出哪些是自己量的。會勘日期也不填（還沒去） */
async function rlMake(I,open){const R=rlM().M.rows.filter(r=>r.st==='miss'&&I.has(r.i));if(!R.length)return;
  if(R.length>1&&!await choose(`建立 ${R.length} 臺固定臺？`,'編號自動往下排，單位和地址照名單填，其他的之後再填。建立之後可以按「↶ 復原」。',[['y',`建立 ${R.length} 臺`,'primary']]))return;
  const U=RADIO.units(radio.cfg.units,radio.st),N=[];for(const r of R){const x=RADIO.blank(uid(),rNow(),'fixed');x.code=RADIO.nextCode([...radio.st,...N],RADIO.KIND.fixed.pre);x.unit=ROSTER.unitFor(r.e,U);x.addr=r.e.ad;N.push(x)}
  if(!await rlTd({st:N.map(x=>[null,x])},`照名單建立 ${N.length} 臺固定臺`))return;/* 不用 goNew：它會把現在這一頁換掉，返回就回不到地圖 */if(open&&N.length===1)return stTo(N[0],'info');MP.sel='';soRender();toast(`建立了 ${N.length} 臺固定臺（${N[0].code}${N.length>1?` 到 ${N[N.length-1].code}`:''}）`)}
function rlSet(I,o,msg){let R=ROS.R;const now=rNow();for(const i of I)R=ROSTER.set(R,i,o,now);if(rlPut(R,msg)){MP.sel='';soRender()}}
/* 寫法改成名單上的：只換「安檢所」那一格，分署、隊照原來的。隊部裡的位置（值班臺、機房）不是單位名稱，不動 */
async function rlRen(Rs){const st=[],ks=new Map();for(const r of Rs){if(!r.e.post)continue;for(const p of r.m)for(const x of p.X){if(RADIO.spot(x.unit.post)||ROSTER.flat(x.unit.post)===ROSTER.flat(r.e.post))continue;const u={...x.unit,post:r.e.post};ks.set(RADIO.unitKey(x.unit),u);st.push([x,{...x,unit:u,updated:rNow()}])}}
  if(!st.length)return toast('寫法已經一樣了');const old=radio.cfg.units,nu=RADIO.mergeUnits(old.map(u=>ks.get(RADIO.unitKey(u))||u),[]);
  if(await rlTd({st,cfg:{units:[old,nu]}},`${st.length} 臺的單位改成名單上的寫法`)){soRender();toast(`${st.length} 臺設備的單位改好了`)}}
/* 手機裡有、名單上沒有的加進名單：位置用自己量到的，地址用設備上寫的 */
const rlFrom=p=>({br:p.u.br,grp:p.u.grp,post:p.u.post,ad:p.X.map(x=>x.addr.trim()).find(Boolean)||'',lat:p.g?p.g.lat:null,lng:p.g?p.g.lng:null,ck:!!p.g});
function rlAdd(P){const a=ROSTER.add(ROS.R,P.map(rlFrom),rNow());if(rlPut(a.R,`${P.length} 個單位加進名單`)){soRender();toast(`${a.add+a.upd} 個單位加進名單了`)}}
async function rlOpenAt(X){if(!X.length)return;const N=RADIO.names(X),id=X.length<2?X[0].id:await choose('這裡有 '+X.length+' 臺','要看哪一臺？',X.map(x=>[x.id,`${N.get(x.id)}・${RADIO.KIND[x.kind].n}`,''])),x=id&&radio.st.find(q=>q.id===id);if(x)stTo(x,'info')}
/* ---------- 匯入 ----------
 * 看檔頭分 Excel（ZIP）、地圖檔、JSON、文字。Excel 只打開共用字串和工作表，一張一張試，用讀到最多單位的那一張。
 * RQ＝讀到、還沒放進名單的：f 檔名、res 讀到什麼（ROSTER.table 的結果）、by 照什麼分組（g 類別、t 隊）、off 不要的那幾組 */
const RLBIG=12e6,RQ={f:'',res:null,by:'t',off:new Set()};
async function rlText(b){const u=new Uint8Array(await b.arrayBuffer());/* guardrails: ignore（上面已經擋掉 12 MB 以上的檔案） */if(u[0]===0xFF&&u[1]===0xFE)return new TextDecoder('utf-16le').decode(u);if(u[0]===0xFE&&u[1]===0xFF)return new TextDecoder('utf-16be').decode(u);
  const s=new TextDecoder().decode(u);/* 公家的 CSV 很多是 Big5：用 UTF-8 讀出一堆問號就換一種 */if((s.match(/\uFFFD/g)||[]).length>2)try{return new TextDecoder('big5').decode(u)}catch(_){/* 這支手機不認得 Big5：照原來的 */}return s}
async function rlParse(f){if(f.size>RLBIG)return {err:`檔案有 ${Math.round(f.size/1e6)} MB，太大了。名單檔通常不到 1 MB，請確認有沒有選錯`};if(!f.size)return {err:'這個檔案是空的'};
  const h=new Uint8Array(await f.slice(0,8).arrayBuffer()),is=(...b)=>b.every((v,i)=>h[i]===v);
  if(is(0xD0,0xCF,0x11,0xE0))return {err:'這是舊版的 Excel 檔（.xls），這裡讀不了。請用 Excel 或 Numbers 另存成 .xlsx 或 CSV 再選'};
  if(is(0x25,0x50,0x44,0x46))return {err:'PDF 裡的表格這裡讀不出來。請找 Excel、CSV 或地圖檔（KML）的版本'};
  if(is(0x50,0x4B)){const D=await zipDir(f),open=async e=>{if(e.us>RLBIG*2)throw new Error('裡面的表格太大了');try{return await rlText(await zipGet(f,e))}catch(err){throw new Error(/解壓縮/.test(err.message)?'這支手機不能打開 Excel 檔，請更新 iOS，或先另存成 CSV':err.message)}};
    const num=e=>+(e.name.match(/(\d+)\.xml$/)||[0,0])[1],S=D.filter(e=>/^xl\/worksheets\/[^/]+\.xml$/.test(e.name)).sort((a,b)=>num(a)-num(b)).slice(0,8),kml=D.find(e=>/\.kml$/i.test(e.name));
    if(S.length){const ss=D.find(e=>e.name==='xl/sharedStrings.xml'),sst=ss?await open(ss):'';let best=null;for(const e of S){const r=ROSTER.table(ROSTER.sheet(await open(e),sst));if(!best||best.err&&!r.err||!r.err&&!best.err&&r.L.length>best.L.length)best=r}return best}
    if(kml)return ROSTER.table(ROSTER.kml(await open(kml)),1);return {err:'這個檔案裡沒有 Excel 的工作表，也沒有地圖檔。Numbers、Pages 的檔案請先輸出成 Excel 或 CSV'}}
  const s=(await rlText(f)).trim();
  if(s[0]==='{'||s[0]==='['){let o;try{o=JSON.parse(s)}catch(_){return {err:'這個 JSON 檔不完整，讀不懂'}}const r=ROSTER.json(o);return r.T?ROSTER.table(r.T,1):r}
  if(/<kml[\s>]/i.test(s.slice(0,3000))||s.includes('<Placemark'))return ROSTER.table(ROSTER.kml(s),1);
  if(/^<(?:\?xml|!doctype|html)/i.test(s))return {err:'這不是名單檔（看起來是網頁或別種格式）。請選 Excel、CSV、KML 或 JSON'};
  return ROSTER.table(ROSTER.csv(s))}
const rlPass=()=>new Promise(res=>{const m=modal(`<p><b>這個檔案有加密</b></p><label class="fld"><span>匯出時設的密碼</span><input type="password" id="rlpw" autocomplete="off"></label>
    <div class="sheet-row" style="margin-top:12px"><button class="b" data-r="0">取消</button><button class="b primary" data-r="1">解開</button></div>`,(e,mm)=>{const b=e.target.closest('[data-r]');if(!b)return;const v=b.dataset.r==='1'?$('#rlpw').value:null;mm.remove();res(v)});m.addEventListener('click',e=>{if(e.target===m)res(null)})});
/* 風哨的加密備份（PBKDF2-SHA256 15 萬次 → AES-GCM 256）。解開的整份只拿站臺的名稱、類別、座標，其他的（裡面有帳號設定）不留 */
async function rlDec(p,pw){const b=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),S=crypto.subtle;let o;
  try{const km=await S.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']),key=await S.deriveKey({name:'PBKDF2',salt:b(p.salt),iterations:150000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
    o=JSON.parse(new TextDecoder().decode(await S.decrypt({name:'AES-GCM',iv:b(p.iv)},key,b(p.data))))}catch(_){return {err:'解不開：密碼不對（大小寫要一樣），或檔案不完整'}}
  const r=ROSTER.json(o);return r.T?ROSTER.table(r.T,1):r.enc?{err:'解開之後裡面還是加密的，讀不了'}:r}
async function rlRead(f){if(!rlOk())return;let r;busy(true,'正在讀名單…');
  try{r=await rlParse(f);if(r.enc){busy(false);const pw=await rlPass();if(pw==null)return;busy(true,'正在解開…');r=await rlDec(r.enc,pw)}}catch(err){r={err:String(err&&err.message||err)}}finally{busy(false)}
  if(r.err)return void choose('讀不了這個檔案',r.err,[],{no:'知道了'});Object.assign(RQ,{f:f.name||'名單',res:r,by:r.gs.length>1?'g':'t',off:new Set()});go('rlin')}
const rqKey=e=>RQ.by==='g'?e.g||'（沒寫類別）':e.grp||e.br||'（沒寫隊）',rqL=()=>RQ.res.L.filter(e=>!RQ.off.has(rqKey(e))),rqG=()=>{const m=new Map();for(const e of RQ.res.L){const k=rqKey(e);m.set(k,(m.get(k)||0)+1)}return [...m]};
function rqDock(){if(!RQ.res)return '';const L=rqL(),a=ROSTER.add(ROS.R,L,rNow()),n=a.add+a.upd;
  return `<div class="dock"><div><div class="dock-s"><span>${!L.length?'至少要勾一組':n?`新增 ${a.add} 個${a.upd?`、更新 ${a.upd} 個`:''}${a.same?`，${a.same} 個本來就有`:''}`:'這些名單上都有了，沒有要改的'}</span></div>
    <div class="two"><button class="b" data-act="back">取消</button><button class="b primary" data-act="rqOk" ${n?'':'disabled'}>放進名單</button></div></div></div>`}
PG.rlin={n:'匯入名單',tmp:1,dock:rqDock,show(){const r=RQ.res;if(!r)return back();const L=rqL(),G=rqG(),geo=L.filter(e=>e.lat!=null).length,sus=L.filter(e=>ROSTER.doubt(e)),W='style="margin:0;color:var(--danger)"';
  app.innerHTML=bar(`${backBtn()}<div class="title">匯入名單</div>`)+`<main><div class="panel pad stack"><b style="overflow-wrap:anywhere">${esc(RQ.f)}</b>
    <p class="note" style="margin:0">讀到 ${r.L.length} 個單位${r.skip?`，另外 ${r.skip} 列沒有名稱，沒有算`:''}。${L.length?`要放進來的 ${L.length} 個裡，${geo===L.length?'都有位置':geo?`${geo} 個有位置、${L.length-geo} 個沒有`:'都沒有位置（只能比對有沒有漏，地圖上畫不出來）'}。`:''}</p>
    ${r.tm?`<p class="note" ${W}>有 ${r.tm} 個的座標是 TWD97（幾十萬的那種數字），這裡不會換算，先當成沒有位置。</p>`:''}
    ${r.bad.length?`<p class="note" ${W}>有 ${r.bad.length} 個的座標看不懂，先當成沒有位置：${esc(r.bad.slice(0,6).join('、'))}${r.bad.length>6?'…':''}</p>`:''}
    ${sus.length?`<p class="note" ${W}>有 ${sus.length} 個的位置可疑（${esc(sus.slice(0,3).map(e=>`${rlName(e)}：${ROSTER.doubt(e)}`).join('；'))}${sus.length>3?'…':''}）。會放進名單，但位置先不用，之後可以在名單裡按「位置沒錯」。</p>`:''}</div>
    ${G.length>1?`<h2>要放進來的${RQ.by==='g'?'類別':'隊'}</h2><div class="soh ouh"><b>${L.length} 個單位</b><button class="chip" data-act="rqAll">全選</button><button class="chip" data-act="rqNone">全不選</button></div>
      <div class="panel">${G.map(([k,n])=>{const y=!RQ.off.has(k);return `<button class="pbr our${y?' on':''}" data-act="rqTick" data-v="${esc(k)}" aria-pressed="${y}"><i class="tk"></i><span>${esc(k)}<small>${n} 個單位</small></span></button>`}).join('')}</div>`:''}
    <details class="panel rlsec" data-sec="rqsee"${isOpen('rqsee',G.length<2)?' open':''} style="margin-top:12px"><summary>看一下讀到的${L.length>40?'（前 40 個）':''}</summary>${L.slice(0,40).map(e=>rlRow(rlName(e),`${rlSub(e)}${e.lat!=null?`${rlTeam(e)||e.ad?'・':''}${GEO.text(e)}`:''}`,'')).join('')||'<p class="empty">沒有勾任何一組。</p>'}</details>
    <p class="note">放進名單不會改你已經建立的設備，只是拿來比對。放錯了可以按「↶ 復原」。</p></main>${rqDock()}`}};
/* ---------- 匯出 ---------- */
const RLF=[['xlsx','Excel（可以再改、再匯入）'],['csv','CSV（別的系統比較好讀）'],['kml','地圖檔 KML（Google 地球）'],['gale','站臺檔（可以匯入阿爾戈斯）']];
async function rlOut(){if(!rlOk())return;const L=ROSTER.rows(rlM().M,rlDev),no=L.filter(r=>r.lat==='').length,tab=k=>k==='xlsx'||k==='csv';if(!L.length)return toast('還沒有單位可以匯出。先匯入名單，或先新增設備');
  const o=await outForm(`匯出 ${L.length} 個單位`,[['rf','檔案',RLF]],o=>[tab(o.rf)?'一個單位一列：分署、隊、單位、地址、座標、建立了沒、有什麼設備。改好可以再匯入。':`地圖上一個單位一個點${o.rf==='gale'?'，只有名稱和座標':''}。${no?`有 ${no} 個單位沒有座標，放不進去。`:''}`,'裡面有座標和地址，只傳給需要的人。']);
  if(!o)return;if(!tab(o.rf)&&no===L.length)return toast('這些單位都還沒有座標，沒有東西可以放進地圖檔。改匯出 Excel');const nm=`無線電單位名單_${today()}`;
  const f={xlsx:()=>[nm+'.xlsx',makeZip(ROSTER.xlsx(L),ROSTER.XLSX)],csv:()=>[nm+'.csv',new Blob([ROSTER.toCsv(L)],{type:'text/csv'})],kml:()=>[nm+'.kml',new Blob([ROSTER.toKml(L)],{type:ROSTER.KML})],gale:()=>[nm+'_站臺.json',new Blob([ROSTER.toGale(L)],{type:'application/json'})]}[o.rf]();
  try{if(await saveFile(f[0],f[1]))toast(`已匯出 ${tab(o.rf)?L.length:L.length-no} 個單位`)}catch(err){toast('匯出失敗：'+(err&&err.message||err))}}
/* ---------- 按鈕、欄位 ---------- */
/* 打勾只換勾勾和底下那一排，不重畫整頁：名單很長時會跳 */
function rlTicks(){for(const el of app.querySelectorAll('[data-act="rlTick"]')){const y=MP.on.has(+el.dataset.i);el.classList.toggle('on',y);el.setAttribute('aria-pressed',y)}const d=$('.dock');if(d)d.outerHTML=rlDock()}
Object.assign(ACT,{
  mpGo(){go('map')},mpTab(b){if(MP.tab===b.dataset.v)return;MP.tab=b.dataset.v;MP.sel='';MP.on.clear();render();scrollTo(0,0)},
  mpZoom(b){MP.v=MAP.zoom(MP.v,MP.W,MP.H,MP.W/2,MP.H/2,MP.v.z+ +b.dataset.d);mpDraw()},mpAll(){MP.v=MP.fv=mpFit();MP.sel='';mpCardSet();mpDraw()},mpPick(b){mpSel(b.dataset.id)},mpClose(){mpSel('')},mpUndo,
  /* 手機現在的位置：只放在地圖上看，不存（MP.me 只在記憶體裡） */
  async mpMe(){busy(true,'正在定位…');try{const g=await geoNow();MP.me={lat:g.lat,lng:g.lng};if($('#mpg')){MP.v=MAP.keep({z:Math.max(MP.v.z,13),c:MP.me});mpDraw()}}catch(err){toast(err.message)}finally{busy(false)}},
  rlTick(b){const i=+b.dataset.i;if(!MP.on.delete(i))MP.on.add(i);rlTicks()},rlAll(){for(const r of rlM().M.rows)if(r.st==='miss')MP.on.add(r.i);rlTicks()},rlNone(){MP.on.clear();rlTicks()},
  rlMake(){return rlMake(MP.on)},rlMake1(b){return rlMake(new Set([+b.dataset.i]),true)},
  rlSkip(){const I=[...MP.on];if(I.length)rlSet(I,{no:true},`${I.length} 個單位改成不用建立`)},rlSkip1(b){rlSet([+b.dataset.i],{no:true},'1 個單位改成不用建立')},
  rlWant(b){rlSet([+b.dataset.i],{no:false},'改回要建立')},rlCk(b){rlSet([+b.dataset.i],{ck:true},'名單上的位置沒錯')},
  rlAsk(){secOpen.rlmaybe=true;MP.tab='';ACT.mpTab({dataset:{v:'r'}})},
  rlYes(b){if(rlPut(ROSTER.yes(ROS.R,+b.dataset.i,b.dataset.k,rNow()),'算同一個單位'))soRender()},rlNope(b){if(rlPut(ROSTER.nope(ROS.R,+b.dataset.i,b.dataset.k,rNow()),'不是同一個單位'))soRender()},
  async rlLike(b){const r=rlAt(b.dataset.i);if(!r||!r.m.length)return;const v=await choose(rlName(r.e),`你寫的是「${r.m.map(p=>RADIO.unitName(p.u)).join('、')}」。已經算建立了，不處理也可以。`,[...(r.e.post?[['ren','改成名單上的寫法','']]:[]),['nope','不是同一個單位','']]);
    if(v==='ren')return rlRen([r]);if(v==='nope'){let R=ROS.R;for(const p of r.m)R=ROSTER.nope(R,r.i,p.k,rNow());if(rlPut(R,'不是同一個單位'))soRender()}},
  /* 名單上沒有的：加進名單，或指出它就是名單上還沒建立的哪一個（最像的排前面） */
  async rlExtra(b){const T=rlM(),p=T.M.extra.find(p=>p.k===b.dataset.k);if(!p)return;const nm=RADIO.unitName(p.u)||RADIO.unitLabel(p.u),pp=ROSTER.parts(p.u.post),
      C=T.M.rows.filter(r=>r.st==='miss').map(r=>[ROSTER.score(r.e,ROSTER.parts(r.e.post),p,pp),r]).sort((a,c)=>c[0]-a[0]).slice(0,12).map(q=>q[1]);
    const v=await choose(nm,'名單上沒有這個單位。',[['add','加進名單',''],...(C.length?[['same','它就是名單上的另一個單位…','']]:[])]);if(v==='add')return rlAdd([p]);if(v!=='same')return;
    const i=await choose(nm,'是名單上的哪一個？這裡只列還沒建立的。',C.map(r=>[String(r.i),rlName(r.e),'']));if(i&&rlPut(ROSTER.yes(ROS.R,+i,p.k,rNow()),'算同一個單位'))soRender()},
  rlAddAll(){const P=rlM().M.extra;if(P.length)rlAdd(P)},rlOpen(b){const r=rlAt(b.dataset.i);if(r)rlOpenAt(r.m.flatMap(p=>p.X))},rlOut,
  async rlClear(){const n=ROSTER.live(ROS.R).length;if(!n||!rlOk()||!await ask2(`清空名單（${n} 個單位）？`,'已經建立的設備、照片都不會動。'))return;let R=ROS.R;const now=rNow();R.L.forEach((e,i)=>{if(!e.x)R=ROSTER.drop(R,i,now)});if(rlPut(R,'清空名單')){soRender();toast('名單清空了')}},
  rqTick(b){const k=b.dataset.v;if(!RQ.off.delete(k))RQ.off.add(k);soRender()},rqAll(){RQ.off.clear();soRender()},rqNone(){RQ.off=new Set(rqG().map(q=>q[0]));soRender()},
  rqOk(){if(!RQ.res)return;const a=ROSTER.add(ROS.R,rqL(),rNow()),t=`新增 ${a.add} 個${a.upd?`、更新 ${a.upd} 個`:''}`;if(!(a.add+a.upd)||!rlPut(a.R,`匯入名單（${t}）`))return;RQ.res=null;MP.tab='r';/* 多了一批點：地圖重新抓範圍，不然新的點可能都在畫面外 */MP.v=null;back();toast(`名單${t}`)}});
FLD.push((e,t)=>{const d=t.dataset;if(d.rl==='in'){if(e.type==='change'){const f=t.files&&t.files[0];t.value='';if(f)rlRead(f)}return true}
  if(!d.mp)return false;if(e.type==='change'){mpSave({[d.mp]:t.value});MP.sel='';/* 換了要看哪些：範圍跟著換；只換底圖就留在原地 */if(d.mp==='w')MP.v=null;soRender()}return true});
/* 首頁的按鈕：還沒有設備也要有（可以從名單開始建立）。看哪些、哪種底圖是這支手機自己選的，匯入備份不要換掉 */
{const {home,keep}=RX;RX.home=()=>{if(radio.err)return home();const c=ROSTER.tally(rlM().M);return [...home(),`<button class="b" data-act="mpGo">🗺 地圖與名單${c.miss?`<small class="pblate">還沒建立 ${c.miss} 個</small>`:c.maybe?`<small class="pblate">${c.maybe} 個要確認</small>`:''}</button>`]};
  RX.keep=(o,n)=>({...keep(o,n),...(o.map?{map:o.map}:{})})}
