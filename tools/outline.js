#!/usr/bin/env node
/* 產生「無線電大師」地圖頁內建的臺灣簡圖（radio/map.js 的 MAP.SHAPE）。
 * 來源：npm 套件 taiwan-atlas 的 counties-10t.json（內政部「直轄市、縣市界線」的 TopoJSON，MIT）。
 * 用法：node tools/outline.js <counties-10t.json 的路徑> [容許誤差（度），預設 0.0022] > 輸出.txt
 * 做的事：線段化簡（共用的邊界只化簡一次，兩邊的縣才接得起來）、丟掉不到 1 平方公里的小島、座標取到千分之一度、寫成一串字。
 * 不在部署流程裡跑：縣市界線很少變，要更新時手動跑一次，把輸出貼回 radio/map.js。 */
const fs = require('fs');
const src = process.argv[2], TOL = +process.argv[3] || 0.0022, Q = 1000, MIN_KM2 = 1;
if (!src) { console.error('用法：node tools/outline.js <counties-10t.json> [容許誤差]'); process.exit(2); }
const T = JSON.parse(fs.readFileSync(src, 'utf8')), { scale: [sx, sy], translate: [tx, ty] } = T.transform;
/* 弧線解開成經緯度 */
const ARC = T.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]); });
/* Douglas-Peucker：離頭尾連線最遠的點超過容許誤差就留著，再分兩邊做 */
const far = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
function dp(P, tol) { const keep = new Uint8Array(P.length), st = [[0, P.length - 1]]; keep[0] = keep[P.length - 1] = 1;
  while (st.length) { const [i, j] = st.pop(); let m = -1, d = tol; for (let k = i + 1; k < j; k++) { const e = far(P[k], P[i], P[j]); if (e > d) { d = e; m = k; } } if (m > 0) { keep[m] = 1; st.push([i, m], [m, j]); } }
  return P.filter((_, k) => keep[k]); }
/* 頭尾同一點的（一整圈的島）：從離起點最遠的地方切成兩段，各自化簡 */
const simp = P => { const closed = P.length > 3 && P[0][0] === P[P.length - 1][0] && P[0][1] === P[P.length - 1][1]; if (!closed) return dp(P, TOL);
  let m = 1, d = 0; P.forEach((p, k) => { const e = Math.hypot(p[0] - P[0][0], p[1] - P[0][1]); if (e > d) { d = e; m = k; } }); return [...dp(P.slice(0, m + 1), TOL), ...dp(P.slice(m), TOL).slice(1)]; };
const q = v => Math.round(v * Q), S = ARC.map(a => simp(a).map(([x, y]) => [q(x), q(y)]));
/* 一圈的面積（平方公里，粗算就夠：只拿來丟掉小島） */
const ring = A => A.flatMap(i => { const a = i < 0 ? [...ARC[~i]].reverse() : ARC[i]; return a.slice(0, -1); });
const km2 = R => { let s = 0; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; s += a[0] * b[1] - b[0] * a[1]; } const lat = R.reduce((t, p) => t + p[1], 0) / R.length; return Math.abs(s) / 2 * 111.32 * 110.57 * Math.cos(lat * Math.PI / 180); };
const NAME = s => s.replace(/台/g, '臺');
/* 每個縣市：幾塊地，每塊的外圈（洞不要：嘉義市在嘉義縣裡面，兩個都畫就蓋住了） */
const used = new Map(), C = [];
for (const g of T.objects.counties.geometries) { const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs, keep = polys.map(p => p[0]).filter(A => km2(ring(A)) >= MIN_KM2);
  if (!keep.length) continue; for (const A of keep) for (const i of A) { const k = i < 0 ? ~i : i; if (!used.has(k)) used.set(k, used.size); }
  C.push([NAME(g.properties.COUNTYNAME), keep.map(A => A.map(i => i < 0 ? ~used.get(~i) : used.get(i)))]); }
/* 數字寫成字：先把正負號摺進最後一位，每 5 位元一個字，還有下一個字的加 32 */
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const enc = n => { let v = n < 0 ? ~(n << 1) : n << 1, s = ''; while (v >= 32) { s += AB[32 | v & 31]; v >>>= 5; } return s + AB[v]; };
const arcs = [...used.keys()].map(k => { const P = S[k]; let x = 0, y = 0; return P.map(([a, b]) => { const s = enc(a - x) + enc(b - y); x = a; y = b; return s; }).join(''); });
const pts = [...used.keys()].reduce((t, k) => t + S[k].length, 0);
console.error(`縣市 ${C.length}、弧線 ${arcs.length}、點 ${pts}（原本 ${ARC.reduce((t, a) => t + a.length, 0)}），容許誤差 ${TOL} 度`);
console.log(`A:'${arcs.join(' ')}',`);
console.log(`C:'${C.map(([n, P]) => n + P.map(A => A.join(',')).join(';')).join('|')}'`);
