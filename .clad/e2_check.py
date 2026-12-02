# Independent check for LEAF e2-tip-noise-sweep (not Lens code).
# 1) Exact replay: same mulberry32(seed 7) stream + Box-Muller + order, the same hit rule
#    (round to nearest grid well over all 8x12 wells, reject > 4.5 mm or off-grid), the same fill order.
# 2) Expected rates: closed form for "correct" (Rayleigh: P(r <= R) = 1 - exp(-R^2 / (2 sigma^2))) and a
#    large Monte Carlo (numpy, different seed) for correct/wrong/miss with the real plate edges.
import math, random
ROWS, COLS, PITCH, R = 8, 12, 9.0, 4.5   # mm
SIGMAS = [1, 1.5, 2, 2.5, 3, 4]
# fill order (CDC FINAL.TPL, tube at a time) as in WellLitPlateLayout
order = []
for r in range(8):                       # standards A..H, cols 1-3
    for c in (1, 2, 3): order.append((r, c))
for s in range(4):                       # samples 1-4, rows (2s, 2s+1), cols 4..11 column by column
    for c in range(4, 12):
        order.append((2*s, c)); order.append((2*s+1, c))
for q in range(3):                       # QC 1-3 in col 12, rows (2q, 2q+1)
    order.append((2*q, 12)); order.append((2*q+1, 12))
assert len(order) == 94

def classify(row, col, du_mm, dv_mm):
    u = (col - 1) + du_mm / PITCH; v = row + dv_mm / PITCH
    ru, rv = math.floor(u + 0.5), math.floor(v + 0.5)    # JS Math.round
    c, r = ru + 1, rv
    if r < 0 or r >= ROWS or c < 1 or c > COLS: return 2
    dist = PITCH * math.hypot(u - ru, v - rv)
    if dist > R: return 2
    return 0 if (r == row and c == col) else 1

def mulberry32(seed):
    a = seed & 0xffffffff
    def imul(x, y): return (x * y) & 0xffffffff
    def nxt():
        nonlocal a
        a = (a + 0x6d2b79f5) & 0xffffffff
        t = a
        t = imul(t ^ (t >> 15), t | 1)
        t = (t ^ ((t + imul(t ^ (t >> 7), t | 61)) & 0xffffffff)) & 0xffffffff
        return ((t ^ (t >> 14)) & 0xffffffff) / 4294967296
    return nxt

rand = mulberry32(7)
replay = {}
for s in SIGMAS:
    cnt = [0, 0, 0]
    for (row, col) in order:
        for k in range(20):
            u1 = 1 - rand(); u2 = rand()
            rr = math.sqrt(-2 * math.log(u1))
            g0, g1 = rr * math.cos(2 * math.pi * u2), rr * math.sin(2 * math.pi * u2)
            cnt[classify(row, col, g0 * s, g1 * s)] += 1
    replay[s] = cnt
print("REPLAY", {str(s): replay[s] for s in SIGMAS})

rng = random.Random(12345)
N = 4000   # per fill step -> 376,000 per sigma
for s in SIGMAS:
    cnt = [0, 0, 0]
    for (row, col) in order:
        for _ in range(N):
            cnt[classify(row, col, rng.gauss(0, s), rng.gauss(0, s))] += 1
    tot = sum(cnt)
    analytic = 1 - math.exp(-R * R / (2 * s * s))
    print(f"sigma={s}: analytic correct={analytic*1880:.1f}  MC expected per 1880: correct={cnt[0]/tot*1880:.1f} wrong={cnt[1]/tot*1880:.1f} miss={cnt[2]/tot*1880:.1f}")
