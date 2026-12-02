# Independent replay of LEAF e3-fit-error-sweep (not Lens code): same mulberry32 seed 11 stream and order, same fit
# math as WellLitPlateGeometry.fitFromCorners (A1 = origin, A1->H12 direction = rotation, |A1H12| / sqrt(11^2+7^2) =
# pitch), same hit rule (nearest grid well in the fitted frame, within 4.5 mm, off-grid = miss), same fill order.
# Plate geometry (cm): stand-in plate centre at (0, -45) moved by the plate pose (default yaw 8 deg about +Y, X +0,
# Z +2); wells at plate-local x = -4.95 + 0.9*(col-1), z = -3.15 + 0.9*row (pitch 0.9).
import math
ROWS, COLS, PITCH, R = 8, 12, 0.9, 0.45   # cm
import sys
YAW = math.radians(float(sys.argv[1]) if len(sys.argv) > 1 else 8.0)
OX = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
OZ = float(sys.argv[3]) if len(sys.argv) > 3 else 2.0
FIT_SIGMAS = [0.5, 1, 1.5, 2, 3]
FITS = 40

order = []
for r in range(8):
    for c in (1, 2, 3): order.append((r, c))
for s in range(4):
    for c in range(4, 12):
        order.append((2*s, c)); order.append((2*s+1, c))
for q in range(3):
    order.append((2*q, 12)); order.append((2*q+1, 12))
assert len(order) == 94

def true_well(r, c):
    lx, lz = -4.95 + (c - 1) * PITCH, -3.15 + r * PITCH
    return (lx * math.cos(YAW) + lz * math.sin(YAW) + OX, -lx * math.sin(YAW) + lz * math.cos(YAW) - 45 + OZ)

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
rand = mulberry32(11)
def gauss2():
    u1 = 1 - rand(); u2 = rand()
    rr = math.sqrt(-2 * math.log(u1))
    return rr * math.cos(2 * math.pi * u2), rr * math.sin(2 * math.pi * u2)

def fit(a1, h12):
    wx, wz = h12[0] - a1[0], h12[1] - a1[1]
    wl = math.hypot(wx, wz)
    yaw = math.atan2(-wz, wx) - math.atan2(-7, 11)
    pitch = wl / math.sqrt(170)
    col = (math.cos(yaw), -math.sin(yaw)); row = (math.sin(yaw), math.cos(yaw))
    return a1, col, row, pitch

def fitted_well(F, r, c):
    o, col, row, p = F
    cu, rv = (c - 1) * p, r * p
    return (o[0] + col[0] * cu + row[0] * rv, o[1] + col[1] * cu + row[1] * rv)

def classify(F, x, z, r_lit, c_lit):
    o, col, row, p = F
    dx, dz = x - o[0], z - o[1]
    u = (dx * col[0] + dz * col[1]) / p; v = (dx * row[0] + dz * row[1]) / p
    ru, rv = math.floor(u + 0.5), math.floor(v + 0.5)
    c, r = ru + 1, rv
    if r < 0 or r >= ROWS or c < 1 or c > COLS: return 2
    if p * math.hypot(u - ru, v - rv) > R: return 2
    return 0 if (r == r_lit and c == c_lit) else 1

def level(fit_mm, tip_mm):
    cnt = [0, 0, 0]; worsts = []
    sc, tc = fit_mm / 10, tip_mm / 10
    for f in range(FITS):
        ga = gauss2(); gh = gauss2()
        a1t, h12t = true_well(0, 1), true_well(7, 12)
        F = fit((a1t[0] + ga[0] * sc, a1t[1] + ga[1] * sc), (h12t[0] + gh[0] * sc, h12t[1] + gh[1] * sc))
        worsts.append(max(10 * math.hypot(fitted_well(F, r, c)[0] - true_well(r, c)[0],
                                          fitted_well(F, r, c)[1] - true_well(r, c)[1]) for (r, c) in order))
        for (r, c) in order:
            x, z = true_well(r, c)
            if tip_mm > 0:
                g = gauss2(); x += g[0] * tc; z += g[1] * tc
            cnt[classify(F, x, z, r, c)] += 1
    return {"counts": cnt, "gridWorstMm": {"mean": round(sum(worsts) / len(worsts), 2), "max": round(max(worsts), 2)}}

out = {}
for s in FIT_SIGMAS: out["fit" + str(s)] = level(s, 0)
out["fit1+tip1.5"] = level(1, 1.5)
for k, v in out.items(): print(k, v)
