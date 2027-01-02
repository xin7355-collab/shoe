#!/usr/bin/env python3
"""產生無線電涵蓋要用的地形、樹林、房子資料（radio/geo/<版本>/）。平常用不到，要加別的縣市或換新資料時才跑。

  python3 -m venv v && v/bin/pip install numpy scipy rasterio numba
  v/bin/python tools/terrain.py <放下載檔案的資料夾> [輸出資料夾]

來源都是公開資料，授權和出處寫在輸出資料夾的 NOTICE.txt（要自己改，這支程式不會動它）和 docs/features.md：
  地形    Copernicus DEM GLO-30（30 公尺，量到的是「樹頂、屋頂」，不是地面）
  樹高    Meta／WRI 樹冠高度圖（1 公尺）
  房子、水面  ESA WorldCover 2021（10 公尺）
  鄉鎮市區  內政部「鄉鎮市區界線」（npm 套件 taiwan-atlas，MIT；只用來說「這一段海邊是哪一個鄉鎮」）
資料夾裡沒有的檔案會自己下載；樹高圖一張 400 MB，一次只讀一條，不會整張放進記憶體。

做出來的格式（App 用 radio/rf.js 的 RF.tile 讀）：一塊是 z11 圖磚（約 18 公里見方），<x>-<y>.bin 用 deflate-raw 壓過，裡面依序是
  地面高 256×256（約 70 公尺一格；跟左、上、左上比的差）、差太多放不進一個位元組的補在後面、樹和房子 512×512（約 35 公尺一格；跟上一列 xor）
index.json 是目錄和海岸線；zone.bin 是「這一格離海多遠、算哪一個鄉鎮」（約 140 公尺一格），算涵蓋率用
"""
import io, json, math, os, subprocess, sys, tarfile, zlib
import numba as nb, numpy as np, rasterio
from rasterio import features
from rasterio.windows import Window, from_bounds
from scipy import ndimage as nd

VER = 1
# 先做苗栗到嘉義。涵蓋要看到 40 公里外，所以南北多做一段；離海 30 公里以上的山區不做
BOX = (119.85, 22.93, 121.36, 25.12)
COAST = ['苗栗縣', '臺中市', '彰化縣', '雲林縣', '嘉義縣']
INLAND = 30
# 海岸線每一段幾公里；沿岸（離海幾公里內的陸地）、近岸的陸地、3 浬、12 浬
STEP, NEAR = .25, [.3, 3, 3 * 1.852, 12 * 1.852]
CDEM = 'https://copernicus-dem-30m.s3.amazonaws.com/{0}/{0}.tif'
CHM = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/%s.tif'
ATLAS = 'https://registry.npmjs.org/taiwan-atlas/-/taiwan-atlas-2021.9.20.tgz'
WCOV = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_%s_Map.tif'
# 樹、房子的高度分成幾級（差一級大約 15～25%，再細也沒有意義：資料本身就差 2～3 公尺）
TREE = [3.5, 5, 6.5, 8, 10, 12.5, 16, 20, 26]
HOUSE = [6, 8, 10, 13, 17, 22, 30, 40]
WATER, SEA = 30, 31

N = 2 ** 20  # z12 圖磚的像素：整個世界切成 2^20 格，一格約 35 公尺
X = lambda g: (g + 180) / 360 * N
Y = lambda a: (.5 - np.log((1 + np.sin(np.radians(a))) / (1 - np.sin(np.radians(a)))) / (4 * np.pi)) * N
LNG = lambda x: x / N * 360 - 180
LAT = lambda y: np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * y / N))))


def get(d, url, name):
    """沒有才下載；先寫到 .part 再改名，斷線不會留下半個檔案。海上沒有這一張時（404）回傳 None。"""
    p = os.path.join(d, name)
    if not os.path.exists(p):
        r = subprocess.run(['curl', '-sS', '-f', '-C', '-', '--retry', '4', '--retry-all-errors', '-o', p + '.part', url], capture_output=True, text=True)
        if r.returncode == 22:
            return None
        if r.returncode:
            sys.exit(f'下載失敗：{name}\n{r.stderr}')
        os.replace(p + '.part', p)
    return p


@nb.njit
def _dem(out, la, lo, t, keys):
    for i in range(out.shape[0]):
        for j in range(out.shape[1]):
            a, o = la[i], lo[j]; ia, io = int(np.floor(a)), int(np.floor(o)); k = -1
            for q in range(len(keys)):
                if keys[q, 0] == ia and keys[q, 1] == io: k = q
            if k < 0: out[i, j] = 0; continue
            r, c = (ia + 1 - a) * 3600, (o - io) * 3600; r0, c0 = min(3599, max(0, int(r))), min(3599, max(0, int(c))); r1, c1 = min(3599, r0 + 1), min(3599, c0 + 1)
            fr, fc = min(1., max(0., r - r0)), min(1., max(0., c - c0)); m = t[k]
            out[i, j] = (m[r0, c0] * (1 - fc) + m[r0, c1] * fc) * (1 - fr) + (m[r1, c0] * (1 - fc) + m[r1, c1] * fc) * fr


@nb.njit
def _cov(a, lut, R, C, out):
    for i in range(a.shape[0]):
        r = R[i]
        if r < 0 or r >= out.shape[1]: continue
        for j in range(a.shape[1]):
            c = C[j]
            if c < 0 or c >= out.shape[2]: continue
            k = lut[a[i, j]]
            if k < 255 and out[k, r, c] < 255: out[k, r, c] += 1


@nb.njit
def _chm(a, cnt, s1, s2):
    for r in range(a.shape[0]):
        for c in range(a.shape[1]):
            v = a[r, c]
            if 3 <= v < 80:  # 3 公尺以下是草、作物；80 以上是壞掉的點
                i, j = r // 32, c // 32; cnt[i, j] += 1; f = np.float32(v); s1[i, j] += f; s2[i, j] += f * f


def grid(d):
    """三種資料對到同一個格網（一格約 35 公尺）。算一次要好幾分鐘，存成 grid.npz"""
    p = os.path.join(d, 'grid.npz')
    if os.path.exists(p): return np.load(p)
    w, s, e, n = BOX; x0, x1 = int(X(w)) // 512 * 512, (int(X(e)) // 512 + 1) * 512; y0, y1 = int(Y(n)) // 512 * 512, (int(Y(s)) // 512 + 1) * 512; W, H = x1 - x0, y1 - y0
    S = {}
    for a in range(math.floor(LAT(y1)), math.floor(LAT(y0)) + 1):
        for o in range(math.floor(LNG(x0)), math.floor(LNG(x1)) + 1):
            k = f'Copernicus_DSM_COG_10_N{a:02d}_00_E{o:03d}_00_DEM'; f = get(d, CDEM.format(k), k + '.tif')
            if f:
                with rasterio.open(f) as t: S[(a, o)] = t.read(1)
    keys = np.array(list(S), np.int64); T = np.stack([S[tuple(k)] for k in keys]).astype(np.float32); Z = np.zeros((H, W), np.float32); B = np.zeros_like(Z)
    for dy in (.25, .75):
        for dx in (.25, .75): _dem(B, LAT(np.arange(y0, y1) + dy), LNG(np.arange(x0, x1) + dx), T, keys); Z += B / 4
    lut = np.full(256, 255, np.uint8); lut[10] = lut[95] = 0; lut[20] = lut[30] = lut[40] = lut[60] = lut[90] = 1; lut[50] = 2; lut[80] = 3; F = np.zeros((4, H, W), np.uint8)
    for a in range(math.floor(LAT(y1)) // 3 * 3, math.floor(LAT(y0)) + 1, 3):
        for o in range(math.floor(LNG(x0)) // 3 * 3, math.floor(LNG(x1)) + 1, 3):
            k = f'N{a:02d}E{o:03d}'; f = get(d, WCOV % k, f'ESA_WorldCover_10m_2021_v200_{k}_Map.tif')
            if not f: continue
            with rasterio.open(f) as t:
                b = t.bounds; l, u, r, v = max(b.left, LNG(x0)), max(b.bottom, float(LAT(y1))), min(b.right, LNG(x1)), min(b.top, float(LAT(y0)))
                if l >= r or u >= v: continue
                q = from_bounds(l, u, r, v, t.transform).round_offsets().round_lengths(); A = t.read(1, window=q); tr = t.window_transform(q)
            _cov(A, lut, np.floor(Y(tr.f + (np.arange(A.shape[0]) + .5) * tr.e)).astype(np.int64) - y0, np.floor(X(tr.c + (np.arange(A.shape[1]) + .5) * tr.a)).astype(np.int64) - x0, F)
    cnt = np.zeros((H, W), np.uint16); s1 = np.zeros((H, W), np.float32); s2 = np.zeros((H, W), np.float32)
    for qy in range(y0 // 2048, (y1 - 1) // 2048 + 1):  # 樹高圖是 z9 的圖磚，檔名是 quadkey
        for qx in range(x0 // 2048, (x1 - 1) // 2048 + 1):
            k = ''.join(str((qx >> i & 1) + 2 * (qy >> i & 1)) for i in range(8, -1, -1)); f = get(d, CHM % k, f'chm_{k}.tif')
            if not f: continue
            with rasterio.open(f) as t:
                c, a, b = (np.zeros((2048, 2048), z) for z in (np.uint16, np.float32, np.float32))
                for r in range(0, 65536, 2048): _chm(t.read(1, window=Window(0, r, 65536, 2048)), c[r // 32:r // 32 + 64], a[r // 32:r // 32 + 64], b[r // 32:r // 32 + 64])
            ox, oy = qx * 2048 - x0, qy * 2048 - y0; sy, sx = slice(max(0, oy), min(H, oy + 2048)), slice(max(0, ox), min(W, ox + 2048)); ty, tx = slice(sy.start - oy, sy.stop - oy), slice(sx.start - ox, sx.stop - ox)
            cnt[sy, sx], s1[sy, sx], s2[sy, sx] = c[ty, tx], a[ty, tx], b[ty, tx]
    np.savez(p, x0=x0, y0=y0, Z=Z, F=F, cnt=cnt, s1=s1, s2=s2); return np.load(p)


def layers(g):
    """地面高（公尺）、每一格上面是什麼（樹、房子、水、海）"""
    Z = g['Z']; F = g['F'].astype(np.float32); tot = np.maximum(1, F.sum(0)); built, water = F[2] / tot, F[3] / tot
    cnt = g['cnt'].astype(np.float32); s1, s2 = g['s1'], g['s2']; box = lambda a, n: nd.uniform_filter(a, n)
    # 海：這份地形的海面剛好是 0。碰到邊的、或很大一片的都算（港池也在裡面）；魚塭在堤防裡面，不是 0，所以不會算進去
    lab, _ = nd.label(np.abs(Z) < .02); size = np.bincount(lab.ravel()); size[0] = 0; sea = (size > 1500)[lab]; main = lab == size.argmax()
    frac, mean = cnt / 1024, s1 / 1024; m = s1 / np.maximum(1, cnt); top = m + .5 * np.sqrt(np.maximum(0, s2 / np.maximum(1, cnt) - m * m))
    tree = (frac >= .3) & ~sea; tree &= nd.convolve(tree.astype(np.uint8), np.ones((3, 3), np.uint8), mode='constant') > 2  # 路邊零星幾棵的不算
    # 建成區連馬路也算在內：一兩格寬的是路，成片的才是房子
    town = (box(built, 3) > .6) & ~tree & ~sea
    # 地形量到的是樹頂、屋頂，要扣掉才是地面。樹：平地上跟旁邊的空地比過，扣平均樹高的六成五最接近（量到的是樹冠中間，不是最高的地方）。
    # 房子只看得出一小部分（30 公尺一點，屋頂和馬路平均過了），所以扣的是「比旁邊高多少」
    Zs = box(Z, 3); low = nd.grey_opening(Zs, size=(11, 11)); flat = nd.maximum_filter(Zs, 11) - nd.minimum_filter(Zs, 11) < 40
    over = np.where(town & flat, np.clip(Z - low - .5, 0, 30), 0); G = np.where(sea, 0, box(Z - np.maximum(over, .65 * box(mean, 3)), 3))
    # 房子多高：地形高出越多就是越高的房子，沒高出來的是兩層樓的村子。這是估的，沒有每一棟的資料
    hi = np.clip(3.5 + 2.4 * box(over, 5) / np.maximum(box(town.astype(np.float32), 5), .05), 6, 40)
    near = lambda v, q: np.abs(v[..., None] - np.array(q)).argmin(-1)
    C = np.zeros(Z.shape, np.uint8); C[tree] = 1 + near(top[tree], TREE); C[town] = 1 + len(TREE) + near(hi[town], HOUSE); C[(water > .5) & ~sea & ~tree & ~town] = WATER
    # 深山的樹畫粗一點（兩格併一格）：電波早就被山擋掉了，省一半的下載量
    inland = nd.distance_transform_edt(~main[::4, ::4]) * 4 * .035; far = np.repeat(np.repeat((inland > 10) & (G[::4, ::4] > 60), 4, 0), 4, 1); C2 = np.repeat(np.repeat(C[::2, ::2], 2, 0), 2, 1); C = np.where(far, C2, C); C[sea] = SEA
    return G, C, sea, main, inland


def towns(d):
    """鄉鎮市區的界線：[(縣市＋鄉鎮市區, [一圈一圈的點（格網座標）])…]，只留要做的那幾個縣市"""
    with tarfile.open(get(d, ATLAS, 'taiwan-atlas.tgz')) as t: T = json.load(io.TextIOWrapper(t.extractfile('package/towns-10t.json'), 'utf8'))
    (sx, sy), (tx, ty) = T['transform']['scale'], T['transform']['translate']; A = []
    for a in T['arcs']: q = np.cumsum(np.array(a, float), 0); A.append(np.stack([X(q[:, 0] * sx + tx), Y(q[:, 1] * sy + ty)], 1))
    ring = lambda L: np.concatenate([(A[i] if i >= 0 else A[~i][::-1])[:-1] for i in L]); O = []
    for o in T['objects']['towns']['geometries']:
        q = o['properties']; c = q['COUNTYNAME'].replace('台', '臺')
        if c in COAST: O.append((c + q['TOWNNAME'].replace('台', '臺'), [[ring(r) for r in p] for p in ([o['arcs']] if o['type'] == 'Polygon' else o['arcs'])]))
    return O


def coast(d, sea, west, x0, y0):
    """沿岸切成一段一段（由北到南），和每一格離海多遠。一格約 140 公尺。
    海岸線先把港口、河口補平再描，不然會繞進港裡面：「沿岸 5 公里」要是沿著海邊走 5 公里"""
    k = 4; km = .035 * k; raw = west[::k, ::k]; land = nd.binary_opening(nd.binary_closing(np.pad(~raw, 20, mode='edge'), np.ones((9, 9))), np.ones((5, 5)))[20:-20, 20:-20]
    lab, _ = nd.label(land); land = lab == np.bincount(lab[lab > 0]).argmax(); H, W = land.shape
    T = towns(d); rows = [({'type': 'Polygon', 'coordinates': [[((x - x0) / k, (y - y0) / k) for x, y in r] for r in p]}, i + 1) for i, (_, P) in enumerate(T) for p in P]
    tid = features.rasterize(rows, (H, W), dtype='uint8')  # 一格是哪個鄉鎮（不在這幾個縣市的是 0）
    # 陸地外圍那一圈，從最北邊走到最南邊（西邊那一側）
    S = max((s for s, v in features.shapes(land.astype(np.uint8), mask=land)), key=lambda s: len(s['coordinates'][0])); P = np.array(S['coordinates'][0][:-1], float); a = np.lexsort((P[:, 0], P[:, 1]))[0]; P = np.roll(P, -a, 0)
    b = np.lexsort((P[:, 0], -P[:, 1]))[0]; L = P[:b + 1]; R = np.concatenate([P[b:], P[:1]])[::-1]; P = L if L[:, 0].mean() < R[:, 0].mean() else R
    P = nd.uniform_filter1d(P, 5, axis=0, mode='nearest'); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T)) * km]; q = np.arange(STEP / 2, s[-1], STEP); P = np.stack([np.interp(q, s, P[:, 0]), np.interp(q, s, P[:, 1])], 1)
    # 每一段算最近的那個鄉鎮。兩頭不是這幾個縣市的不要（最近的陸地不屬於它們）
    near = nd.distance_transform_edt(~(land & (nd.distance_transform_edt(land) < 4)), return_indices=True)[1]; c = np.clip(P.astype(int), 0, [W - 1, H - 1]); own = tid[near[0][c[:, 1], c[:, 0]], near[1][c[:, 1], c[:, 0]]]
    ok = np.flatnonzero(own); P, own = P[ok[0]:ok[-1] + 1], own[ok[0]:ok[-1] + 1]
    for i in range(len(own)):  # 中間河口之類看不出來的，跟前一段一樣
        if not own[i]: own[i] = own[i - 1]
    use = list(dict.fromkeys(own.tolist())); own = np.array([use.index(i) for i in own])
    # 每一格：離海（離岸）多遠、最近的是哪一段 → 哪個鄉鎮。頭尾兩段再過去的不算
    seed = np.ones((H, W), bool); idx = np.zeros((H, W), np.int32); c = np.clip(P.astype(int), 0, [W - 1, H - 1]); seed[c[:, 1], c[:, 0]] = False; idx[c[:, 1], c[:, 0]] = np.arange(len(P))
    far, near = nd.distance_transform_edt(seed, return_indices=True); n = idx[near[0], near[1]]; dl = nd.distance_transform_edt(~raw) * km; dc = nd.distance_transform_edt(~land) * km; sl = sea[::k, ::k]; Z = np.zeros((H, W), np.uint8)
    Z[sl & (dc <= NEAR[3])] = 4; Z[sl & (dc <= NEAR[2])] = 3; Z[~sl & (dl <= NEAR[1])] = 2; Z[~sl & (dl <= NEAR[0])] = 1
    Z[(n == 0) | (n == len(P) - 1) | (far * km > NEAR[3] + 4)] = 0; Z = np.where(Z > 0, own[n] * 4 + Z, 0).astype(np.uint8)
    r, c = np.flatnonzero(Z.any(1)), np.flatnonzero(Z.any(0)); Z = Z[r[0]:r[-1] + 1, c[0]:c[-1] + 1]; u = Z.copy(); u[1:] ^= Z[:-1]; o = zlib.compressobj(9, 8, -15)
    for i, t in enumerate(use): print(T[t - 1][0], round((own == i).sum() * STEP, 1), '公里')
    return [T[t - 1][0] for t in use], own, np.round(P + [x0 / k, y0 / k], 1), dict(x=x0 // k + int(c[0]), y=y0 // k + int(r[0]), w=Z.shape[1], h=Z.shape[0]), o.compress(u.tobytes()) + o.flush(), Z


def code(z):
    """地面高寫成整數：低的地方細（半公尺），高山粗（5 公尺）。還原在 rf.js 的 RF.high，兩邊要一起改"""
    z = np.maximum(z, -16); return np.where(z < 60, np.round((z + 16) * 2), np.where(z < 200, 152 + np.round(z - 60), np.where(z < 600, 292 + np.round((z - 200) / 2), 492 + np.round((z - 600) / 5)))).astype(np.int32)


def pack(q, c):
    p = np.zeros_like(q); p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]; p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]; d = q - p; z = (d << 1) ^ (d >> 31); u = c.copy(); u[1:] ^= c[:-1]
    o = zlib.compressobj(9, 8, -15); return o.compress(np.minimum(z, 255).astype(np.uint8).tobytes() + z[z >= 255].astype('<u2').tobytes() + u.tobytes()) + o.flush()


def main(d, out):
    g = grid(d); x0, y0 = int(g['x0']), int(g['y0']); G, C, sea, west, inland = layers(g); H, W = G.shape; Q = code(G.reshape(H // 2, 2, W // 2, 2).mean((1, 3)))
    os.makedirs(out, exist_ok=True); rows, size = [], {}
    for r in range(0, H, 512):
        s = ''
        for k in range(0, W, 512):
            if sea[r:r + 512, k:k + 512].mean() > .9995: s += '1'; continue
            if inland[r // 4:(r + 512) // 4, k // 4:(k + 512) // 4].min() > INLAND: s += '0'; continue
            s += '2'; n = f'{(x0 + k) // 512}-{(y0 + r) // 512}'; b = pack(Q[r // 2:(r + 512) // 2, k // 2:(k + 512) // 2], C[r:r + 512, k:k + 512]); size[n] = len(b)
            with open(os.path.join(out, n + '.bin'), 'wb') as f: f.write(b)
        rows.append(s)
    print('\n'.join(rows)); print(len(size), '塊，共', round(sum(size.values()) / 1e6, 2), 'MB，最大', max(size.values()) // 1000, 'KB')
    names, own, P, zone, zb, Z = coast(d, sea, west, x0, y0)
    with open(os.path.join(out, 'zone.bin'), 'wb') as f: f.write(zb)
    q = np.round(P * 10).astype(int); line = [[int(own[0]), int(q[0][0]), int(q[0][1])]] + [[int(t), int(a), int(b)] for t, (a, b) in zip(own[1:], np.diff(q, axis=0))]
    I = dict(v=VER, x=x0 // 512, y=y0 // 512, rows=rows, kb=(sum(size.values()) + len(zb)) // 1000, step=STEP, towns=names, zone=zone, coast=line)
    with open(os.path.join(out, 'index.json'), 'w', encoding='utf8') as f: json.dump(I, f, ensure_ascii=False, separators=(',', ':'))
    print('海岸線', len(P) * STEP, '公里；離海的遠近', len(zb) // 1000, 'KB，各有幾格', [int(((Z > 0) & ((Z - 1) % 4 == i)).sum()) for i in range(4)])
    np.savez(os.path.join(d, 'layers.npz'), G=G, C=C, sea=sea, x0=x0, y0=y0, P=P, own=own, Z=Z, zx=zone['x'], zy=zone['y'])


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'radio', 'geo', str(VER)))
