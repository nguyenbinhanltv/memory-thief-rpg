"""Generate every 3D asset of Memory Thief.

Usage (normally through `pnpm assets:build`):
    blender --background --factory-startup --python scripts/blender/build_assets.py -- [--out DIR] [--only a,b]
"""

import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from kit import Asset, Builder, mix, reset, rot, shade, srgb, write_manifest  # noqa: E402

INK = srgb("#262A29")
PARCHMENT = srgb("#F0EADF")
CINNABAR = srgb("#A8382B")
SKIN = srgb("#C79F82")
HAIR = srgb("#17181C")
STRAW = srgb("#B79A66")
WRAP = srgb("#CFC4AE")
STEEL = srgb("#9AA6B2")
EDGE = srgb("#F2F6F8")
GOLD = srgb("#C2985A")


def sides():
    return (("L", 1), ("R", -1))


# --------------------------------------------------------------------------- ronin


def build_ronin():
    a = Asset("ronin")
    cloth, cloth_hi = srgb("#3B4560"), srgb("#5A6786")
    hakama, hakama_lo = srgb("#3A3D49"), srgb("#1F2128")

    b = Builder()
    b.loft([(1.10, 0.150, 0.112), (1.02, 0.166, 0.128), (0.94, 0.178, 0.142), (0.86, 0.172, 0.138)],
           24, [cloth, hakama, hakama, hakama_lo])
    # Split coat tails: two back panels and two front panels that break up the hip line.
    for a0, a1, low in ((100, 176, 0.60), (184, 260, 0.60), (28, 78, 0.70), (282, 332, 0.70)):
        b.loft([(1.05, 0.172, 0.134), (0.86, 0.205, 0.172), (low, 0.262, 0.235)], 7,
               [cloth_hi, cloth, shade(cloth, 0.5)], arc=(a0, a1), thick=0.012)
    b.loft([(1.125, 0.158, 0.120), (1.12, 0.168, 0.130), (1.015, 0.176, 0.138), (1.01, 0.166, 0.128)],
           24, CINNABAR)
    b.tube([(0.03, -0.138, 1.07), (-0.02, -0.158, 1.0), (-0.035, -0.165, 0.86), (-0.03, -0.17, 0.72)],
           [0.022, 0.02, 0.017, 0.02], 6, CINNABAR, squash=0.4)
    # Scabbard through the obi, on the left hip.
    b.tube([(0.17, -0.20, 1.10), (0.205, 0.02, 1.02), (0.235, 0.26, 0.91), (0.25, 0.50, 0.77)],
           [0.024, 0.025, 0.023, 0.018], 8, [HAIR, HAIR, srgb("#2A2326"), GOLD], squash=0.62)
    a.part("hips", (0, 0, 0.98), a.name, b)

    b = Builder()
    b.loft([(1.04, 0.150, 0.112), (1.14, 0.150, 0.110), (1.26, 0.176, 0.122), (1.38, 0.198, 0.128),
            (1.455, 0.186, 0.116), (1.505, 0.120, 0.088), (1.54, 0.072, 0.066)], 24,
           [shade(cloth, 0.7), cloth, cloth, cloth_hi, cloth_hi, cloth, cloth])
    for s in (1, -1):  # crossed collar
        b.tube([(0.066 * s, 0.045, 1.545), (0.082 * s, -0.045, 1.51), (0.055 * s, -0.112, 1.42),
                (-0.012 * s, -0.132, 1.30), (-0.075 * s, -0.122, 1.14)],
               0.021, 6, WRAP if s > 0 else shade(WRAP, 0.7), squash=0.45)
    b.loft([(1.50, 0.050, 0.050), (1.60, 0.047, 0.050)], 12, shade(SKIN, 0.75))
    # Shoulder mantle, so the arms disappear into cloth instead of into a joint.
    b.loft([(1.525, 0.100, 0.095), (1.495, 0.205, 0.128), (1.43, 0.292, 0.158), (1.35, 0.318, 0.182),
            (1.28, 0.322, 0.194)], 30, [cloth_hi, cloth_hi, cloth, cloth, shade(cloth, 0.5)], arc=(44, 316),
           thick=0.012, pleat=(9, 0.010), ragged=0.02, seed=3)
    # Scarf wound round the neck; the loose ends are simulated in the game from `scarf_socket`.
    b.loft([(1.475, 0.098, 0.098, 0, -0.004), (1.50, 0.128, 0.126, 0, -0.008), (1.545, 0.118, 0.118, 0, -0.004),
            (1.580, 0.086, 0.090)], 22, [shade(CINNABAR, 0.6), CINNABAR, CINNABAR, shade(CINNABAR, 0.8)],
           pleat=(5, 0.010), m=rot(5, 3, 0, at=(0, 0.006, 0)))
    a.part("torso", (0, 0, 1.06), "hips", b)

    b = Builder()
    b.loft([(1.575, 0.045, 0.052, 0, -0.008), (1.60, 0.066, 0.080, 0, -0.012), (1.65, 0.078, 0.094),
            (1.71, 0.082, 0.098), (1.77, 0.074, 0.088), (1.81, 0.040, 0.050)], 18, SKIN)
    b.loft([(1.66, 0.088, 0.075, 0, 0.032), (1.73, 0.094, 0.092, 0, 0.022), (1.80, 0.080, 0.080, 0, 0.012),
            (1.84, 0.030, 0.034, 0, 0.012)], 16, HAIR)
    b.tube([(0, 0.09, 1.74), (0.01, 0.16, 1.70), (0.015, 0.20, 1.58), (0.0, 0.21, 1.44)],
           [0.03, 0.036, 0.028, 0.004], 7, HAIR)
    b.box((0, -0.098, 1.665), (0.022, 0.032, 0.036), SKIN, inset=0.008)
    for s in (1, -1):
        b.box((0.034 * s, -0.093, 1.692), (0.036, 0.012, 0.009), HAIR, r=(0, -8 * s, 0))
        b.box((0.034 * s, -0.094, 1.713), (0.044, 0.014, 0.008), HAIR, r=(0, -14 * s, 0))
    b.box((0, -0.088, 1.622), (0.034, 0.012, 0.005), shade(SKIN, 0.45))
    a.part("head", (0, 0.0, 1.58), "torso", b)

    b = Builder()

    def straw(th, t, p):
        rib = 0.82 + 0.26 * (0.5 + 0.5 * math.cos(th * 18))
        return shade(mix(STRAW, srgb("#6F5734"), t * 0.65), rib)

    b.loft([(1.985, 0.012, 0.012), (1.955, 0.055, 0.055), (1.885, 0.165, 0.165), (1.805, 0.300, 0.300),
            (1.755, 0.395, 0.395), (1.742, 0.405, 0.405)], 36, straw, thick=0.010)
    b.loft([(1.99, 0.010, 0.010), (1.975, 0.030, 0.030), (1.945, 0.068, 0.068)], 12, CINNABAR)
    b.tube([(0.085, -0.02, 1.80), (0.083, -0.045, 1.66), (0.03, -0.075, 1.578), (0, -0.08, 1.572)], 0.006, 5, CINNABAR)
    b.tube([(-0.085, -0.02, 1.80), (-0.083, -0.045, 1.66), (-0.03, -0.075, 1.578), (0, -0.08, 1.572)], 0.006, 5, CINNABAR)
    a.part("hat", (0, 0, 1.80), "head", b)

    for side, s in sides():
        x = 0.205 * s
        b = Builder()
        b.loft([(1.50, 0.040, 0.050, x * 0.92), (1.455, 0.074, 0.080, x), (1.34, 0.080, 0.088, x + 0.012 * s),
                (1.20, 0.088, 0.098, x + 0.02 * s), (1.13, 0.094, 0.106, x + 0.022 * s)], 16,
               [cloth_hi, cloth_hi, cloth, cloth, shade(cloth, 0.7)])
        a.part(f"arm_upper_{side}", (x, 0, 1.455), "torso", b)
        b = Builder()
        ax = x + 0.02 * s
        b.loft([(1.24, 0.074, 0.082, ax), (1.16, 0.094, 0.108, ax), (1.04, 0.112, 0.140, ax + 0.006 * s, 0.022),
                (0.985, 0.116, 0.152, ax + 0.008 * s, 0.032)], 16,
               [cloth, cloth, shade(cloth, 0.85), shade(cloth, 0.45)], caps=(True, False), pleat=(5, 0.006))
        b.tube([(ax, 0, 1.17), (ax, -0.004, 1.02), (ax, -0.010, 0.915)], [0.046, 0.041, 0.034], 10,
               lambda a_, t, p: WRAP if math.sin(t * 40) > -0.2 else shade(WRAP, 0.55))
        b.loft([(0.925, 0.030, 0.036, ax, -0.012), (0.885, 0.040, 0.046, ax, -0.016),
                (0.845, 0.036, 0.046, ax, -0.020), (0.815, 0.022, 0.032, ax, -0.022)], 10, SKIN)
        b.tube([(ax - 0.026 * s, -0.036, 0.895), (ax - 0.030 * s, -0.062, 0.865), (ax - 0.016 * s, -0.070, 0.842)],
               [0.013, 0.013, 0.010], 6, SKIN)
        a.part(f"arm_lower_{side}", (ax, 0, 1.18), f"arm_upper_{side}", b)

        lx = 0.095 * s
        b = Builder()
        b.loft([(1.00, 0.092, 0.110, lx), (0.88, 0.122, 0.136, lx + 0.01 * s), (0.70, 0.134, 0.150, lx + 0.016 * s),
                (0.50, 0.136, 0.156, lx + 0.02 * s)], 20, [hakama, hakama, hakama, shade(hakama, 0.75)],
               pleat=(8, 0.010))
        a.part(f"leg_upper_{side}", (lx, 0, 0.93), "hips", b)
        b = Builder()
        kx = lx + 0.02 * s
        b.loft([(0.60, 0.108, 0.122, kx), (0.48, 0.138, 0.158, kx), (0.30, 0.150, 0.180, kx + 0.006 * s, 0.012),
                (0.13, 0.164, 0.202, kx + 0.010 * s, 0.024)], 22,
               [hakama, hakama, shade(hakama, 0.85), hakama_lo], caps=(True, False), pleat=(8, 0.016))
        b.tube([(kx, 0, 0.42), (kx, 0.008, 0.10)], [0.050, 0.038], 10, WRAP)
        b.loft([(0.105, 0.040, 0.052, kx, -0.004), (0.065, 0.047, 0.092, kx, -0.040), (0.03, 0.050, 0.118, kx, -0.055)],
               12, WRAP)
        b.box((kx, -0.055, 0.015), (0.112, 0.27, 0.03), shade(STRAW, 0.6), inset=0.008)
        b.tube([(kx - 0.045, -0.03, 0.04), (kx, -0.10, 0.075), (kx + 0.045, -0.03, 0.04)], 0.009, 5, CINNABAR)
        a.part(f"leg_lower_{side}", (kx, 0, 0.52), f"leg_upper_{side}", b)

    gx = -(0.205 + 0.02)
    a.socket("weapon_grip", (gx, -0.028, 0.862), "arm_lower_R", rotation=(74, 0, 0))
    a.socket("scarf_socket", (0.05, 0.085, 1.52), "torso")
    a.socket("cape_socket", (0, 0.13, 1.45), "torso")
    a.bake_ao(0.32)
    return a


# -------------------------------------------------------------------------- blades


def build_blades():
    a = Asset("blades")

    # Starter katana: a long shallow curve.
    b = Builder()
    n = 14
    sec = []
    for i in range(n + 1):
        t = i / n
        z = 0.12 + 0.80 * t
        curve = 0.075 * t * t
        width = 0.034 * (1 - 0.25 * t)
        tip = max(0.0, (t - 0.9) / 0.1)
        sec.append((z, curve - width / 2 + width * 0.92 * tip, curve + width / 2, 0.0052 * (1 - 0.7 * tip)))
    b.blade(sec, EDGE, STEEL)
    b.plate([(0.045 * math.cos(k * math.pi / 8), 0.052 * math.sin(k * math.pi / 8)) for k in range(16)],
            0.104, 0.120, srgb("#2B2B2E"), "steel", 0.004)
    b.loft([(0.103, 0.0135, 0.019), (-0.02, 0.0125, 0.018), (-0.15, 0.014, 0.020)], 10,
           lambda th, t, p: CINNABAR if math.sin(t * 34 + th) > 0.1 else srgb("#1B1B1F"))
    b.loft([(-0.148, 0.015, 0.021), (-0.168, 0.012, 0.018)], 10, GOLD, "steel")
    a.part("blade_katana", (0, 0, 0), a.name, b)
    a.socket("blade_katana_base", (0, 0, 0.16), "blade_katana")
    a.socket("blade_katana_tip", (0, 0.055, 0.92), "blade_katana")

    # Heavy demon cleaver: a slab of iron with bites taken out of its spine.
    b = Builder()
    dark, bite = srgb("#4A4744"), srgb("#D8C9B4")
    profile = [(0.10, -0.045, 0.045), (0.16, -0.085, 0.055), (0.30, -0.115, 0.062), (0.36, -0.120, 0.036),
               (0.42, -0.126, 0.066), (0.56, -0.135, 0.070), (0.62, -0.138, 0.040), (0.68, -0.142, 0.074),
               (0.86, -0.150, 0.080), (0.96, -0.120, 0.082), (1.06, -0.030, 0.084)]
    b.blade([(z, e, s, 0.017 if z < 1 else 0.008) for z, e, s in profile], bite, dark)
    for z in (0.24, 0.49, 0.77):
        b.tube([(-0.024, 0.015, z), (0.024, 0.015, z)], 0.016, 8, GOLD, "steel")
    b.box((0, 0, 0.095), (0.05, 0.15, 0.035), srgb("#2E2826"), "steel", 0.008)
    b.loft([(0.085, 0.018, 0.022), (-0.05, 0.016, 0.020), (-0.25, 0.018, 0.022)], 10,
           lambda th, t, p: srgb("#5C4636") if math.sin(t * 40) > 0 else srgb("#2C211B"))
    b.tube([(0, 0, -0.25), (0, 0.035, -0.275), (0, 0, -0.31), (0, -0.035, -0.275), (0, 0, -0.25)], 0.008, 6, dark, "steel")
    a.part("blade_cleaver", (0, 0, 0), a.name, b)
    a.socket("blade_cleaver_base", (0, -0.03, 0.18), "blade_cleaver")
    a.socket("blade_cleaver_tip", (0, -0.03, 1.05), "blade_cleaver")

    # Stolen spirit blade: a flame-shaped outline around a glowing core of swallowed names.
    b = Builder()
    pale, deep = srgb("#DDE7F2"), srgb("#4B5878")
    sec = []
    n = 22
    for i in range(n + 1):
        t = i / n
        z = 0.12 + 1.16 * t
        sway = 0.030 * math.sin(t * math.pi * 3.0) * (0.3 + t)
        width = 0.075 * (1 - t) ** 0.55 * (1 + 0.28 * math.sin(t * math.pi * 6))
        sec.append((z, sway - width * 0.62, sway + width * 0.5, 0.0085 * (1 - 0.75 * t)))
    b.blade(sec, pale, deep)
    for i in range(6):
        t = 0.08 + i * 0.13
        z = 0.12 + 1.16 * t
        sway = 0.030 * math.sin(t * math.pi * 3.0) * (0.3 + t)
        b.box((0, sway - 0.004, z), (0.022, 0.012, 0.075), (1, 1, 1), "glow", 0.003)
    for s in (1, -1):
        b.tube([(0, 0, 0.115), (0, 0.055 * s, 0.125), (0, 0.105 * s, 0.175), (0, 0.115 * s, 0.235)],
               [0.015, 0.014, 0.010, 0.002], 7, deep, "steel")
    b.loft([(0.11, 0.015, 0.018), (-0.06, 0.013, 0.016), (-0.22, 0.016, 0.019)], 10,
           lambda th, t, p: PARCHMENT if math.sin(t * 30 + th * 2) > 0.2 else INK)
    b.rock((0, 0, -0.235), 0.024, deep, 2, 1.0, 1, 0.1)
    a.part("blade_spirit", (0, 0, 0), a.name, b)
    a.socket("blade_spirit_base", (0, 0, 0.18), "blade_spirit")
    a.socket("blade_spirit_tip", (0, 0, 1.27), "blade_spirit")
    a.bake_ao(0.05, 16, 0.5)
    return a


# --------------------------------------------------------------------------- mentor


def build_npc_master():
    a = Asset("npc_master")
    robe, robe_hi, robe_lo = srgb("#7B8478"), srgb("#A5AC9C"), srgb("#3A413D")
    under = srgb("#D9CFBA")

    b = Builder()
    b.loft([(1.10, 0.165, 0.130), (0.95, 0.190, 0.155), (0.65, 0.245, 0.215), (0.30, 0.310, 0.290),
            (0.02, 0.365, 0.355)], 34, [robe, robe, robe, shade(robe, 0.8), robe_lo], caps=(True, False),
           pleat=(11, 0.022))
    b.loft([(1.0, 0.14, 0.12), (0.4, 0.245, 0.235), (0.03, 0.305, 0.30)], 20, [under, under, shade(under, 0.6)],
           arc=(-24, 24), thick=0.01, m=rot(at=(0, -0.055, 0)))
    b.loft([(1.12, 0.176, 0.142), (1.11, 0.184, 0.150), (1.03, 0.190, 0.156), (1.02, 0.182, 0.148)], 24,
           srgb("#4E3B52"))
    for s in (1, -1):
        b.tube([(0.05 * s, -0.155, 1.06), (0.065 * s, -0.20, 0.90), (0.075 * s, -0.245, 0.62)],
               [0.016, 0.018, 0.022], 6, srgb("#4E3B52"), squash=0.4)
    for s in (1, -1):
        b.box((0.10 * s, -0.31, 0.03), (0.10, 0.20, 0.05), HAIR, inset=0.015)
    a.part("hips", (0, 0, 1.02), a.name, b)

    b = Builder()
    b.loft([(1.04, 0.168, 0.132), (1.22, 0.182, 0.138), (1.38, 0.205, 0.142), (1.47, 0.185, 0.125),
            (1.53, 0.110, 0.090)], 24, [robe, robe, robe_hi, robe_hi, robe])
    b.loft([(1.56, 0.115, 0.115), (1.50, 0.215, 0.165), (1.38, 0.290, 0.205), (1.20, 0.325, 0.235),
            (1.10, 0.330, 0.240)], 32, [robe_hi, robe_hi, robe, shade(robe, 0.85), robe_lo], arc=(16, 344),
           thick=0.014, pleat=(10, 0.012), ragged=0.03, seed=5)
    a.part("torso", (0, 0, 1.08), "hips", b)

    b = Builder()
    b.loft([(1.54, 0.05, 0.055), (1.60, 0.070, 0.082, 0, -0.010), (1.68, 0.080, 0.092, 0, -0.008),
            (1.76, 0.076, 0.086), (1.81, 0.04, 0.05)], 16, shade(SKIN, 0.82))
    # Deep hood with a drooping tip; the opening keeps the face in shadow.
    b.loft([(1.50, 0.150, 0.150, 0, 0.012), (1.60, 0.142, 0.158, 0, 0.004), (1.70, 0.140, 0.166, 0, -0.006),
            (1.79, 0.126, 0.158, 0, -0.012), (1.86, 0.086, 0.118, 0, 0.006), (1.90, 0.030, 0.048, 0, 0.040)],
           28, [robe_lo, robe, robe, robe_hi, robe_hi, robe], arc=(36, 324), thick=0.016)
    b.tube([(0, 0.02, 1.885), (0, 0.10, 1.89), (0, 0.17, 1.84), (0, 0.20, 1.76)], [0.055, 0.045, 0.028, 0.004], 8, robe)
    # Beard and brows: the brightest thing under the hood.
    b.loft([(1.645, 0.052, 0.024, 0, -0.082), (1.58, 0.062, 0.036, 0, -0.092), (1.47, 0.050, 0.032, 0, -0.118),
            (1.34, 0.026, 0.018, 0, -0.138), (1.24, 0.003, 0.003, 0, -0.148)], 12, PARCHMENT, pleat=(6, 0.006))
    for s in (1, -1):
        b.tube([(0.012 * s, -0.104, 1.708), (0.045 * s, -0.096, 1.716), (0.078 * s, -0.080, 1.692)],
               [0.008, 0.009, 0.003], 6, PARCHMENT)
        b.box((0.034 * s, -0.093, 1.688), (0.034, 0.010, 0.007), HAIR)
    b.box((0, -0.102, 1.665), (0.022, 0.034, 0.040), shade(SKIN, 0.85), inset=0.008)
    a.part("head", (0, 0, 1.56), "torso", b)

    for side, s in sides():
        x = 0.212 * s
        b = Builder()
        b.loft([(1.50, 0.040, 0.050, x * 0.92), (1.45, 0.076, 0.084, x), (1.32, 0.088, 0.098, x + 0.01 * s),
                (1.16, 0.102, 0.116, x + 0.02 * s)], 16, [robe_hi, robe_hi, robe, robe])
        a.part(f"arm_upper_{side}", (x, 0, 1.45), "torso", b)
        b = Builder()
        ax = x + 0.02 * s
        b.loft([(1.23, 0.085, 0.095, ax), (1.14, 0.104, 0.124, ax), (1.00, 0.120, 0.180, ax, 0.05),
                (0.88, 0.126, 0.225, ax, 0.095)], 18, [robe, robe, shade(robe, 0.8), robe_lo],
               caps=(True, False), pleat=(5, 0.008))
        b.tube([(ax, 0, 1.16), (ax, -0.008, 0.92)], [0.04, 0.032], 8, under)
        b.loft([(0.93, 0.028, 0.034, ax, -0.012), (0.885, 0.038, 0.044, ax, -0.016), (0.825, 0.024, 0.034, ax, -0.02)],
               10, shade(SKIN, 0.85))
        a.part(f"arm_lower_{side}", (ax, 0, 1.17), f"arm_upper_{side}", b)

    gx = -(0.212 + 0.02)
    a.socket("weapon_grip", (gx, -0.03, 0.87), "arm_lower_R")
    # Staff: authored upright through the grip, so the hand can plant or swing it.
    b = Builder()
    wood = srgb("#5B4433")
    b.tube([(gx, -0.03, 0.02), (gx + 0.006, -0.03, 0.55), (gx - 0.006, -0.03, 1.15), (gx + 0.004, -0.03, 1.80),
            (gx, -0.045, 2.02), (gx, -0.12, 2.17), (gx, -0.235, 2.20), (gx, -0.32, 2.11), (gx, -0.31, 2.02),
            (gx, -0.265, 2.01)],
           [0.017, 0.018, 0.019, 0.020, 0.021, 0.021, 0.019, 0.016, 0.012, 0.006], 9,
           lambda a_, t, p: mix(shade(wood, 0.6), wood, 0.5 + 0.5 * math.sin(p.z * 23)))
    b.loft([(1.74, 0.025, 0.025, gx, -0.03), (1.66, 0.026, 0.026, gx, -0.03)], 10, CINNABAR)
    a.part("staff", (gx, -0.03, 0.87), "weapon_grip", b)
    b = Builder()
    lx, ly = gx, -0.235
    b.tube([(lx, ly, 2.185), (lx, ly, 2.08)], 0.004, 5, HAIR)
    b.loft([(2.09, 0.012, 0.012, lx, ly), (2.06, 0.085, 0.085, lx, ly), (2.045, 0.092, 0.092, lx, ly)], 6, HAIR)
    b.loft([(2.045, 0.058, 0.058, lx, ly), (1.99, 0.074, 0.074, lx, ly), (1.92, 0.074, 0.074, lx, ly),
            (1.87, 0.056, 0.056, lx, ly)], 12, (1, 1, 1), "glow")
    for k in range(6):
        t = k * math.pi / 3
        b.tube([(lx + 0.066 * math.cos(t), ly + 0.066 * math.sin(t), 2.05),
                (lx + 0.082 * math.cos(t), ly + 0.082 * math.sin(t), 1.955),
                (lx + 0.064 * math.cos(t), ly + 0.064 * math.sin(t), 1.862)], 0.005, 5, HAIR)
    b.loft([(1.872, 0.068, 0.068, lx, ly), (1.85, 0.060, 0.060, lx, ly)], 6, HAIR)
    b.tube([(lx, ly, 1.85), (lx, ly, 1.74)], [0.010, 0.016], 6, CINNABAR)
    a.part("staff_lantern", (lx, ly, 2.185), "staff", b)
    a.socket("lantern_socket", (lx, ly, 1.955), "staff_lantern")
    a.socket("staff_base", (gx, -0.03, 1.2), "staff")
    a.socket("staff_tip", (gx, -0.12, 2.17), "staff")
    a.bake_ao(0.32, skip=("staff", "staff_lantern"))
    return a


# --------------------------------------------------------------------------- grunt


def lamellar(b, z_top, z_bot, r_top, r_bot, rows, col, arc, seg=8, lace=CINNABAR):
    """Overlapping armour rows, each a little wider than the one above."""
    for i in range(rows):
        t0, t1 = i / rows, (i + 1.18) / rows
        z0, z1 = z_top + (z_bot - z_top) * t0, z_top + (z_bot - z_top) * min(1.05, t1)
        rx0, ry0 = (r_top[k] + (r_bot[k] - r_top[k]) * t0 for k in (0, 1))
        rx1, ry1 = (r_top[k] + (r_bot[k] - r_top[k]) * t1 + 0.012 for k in (0, 1))
        b.loft([(z0, rx0, ry0), (z1 + 0.012, rx1, ry1), (z1, rx1, ry1)], seg,
               [shade(col, 0.55), col, lace], arc=arc, thick=0.012)


def build_enemy_grunt():
    a = Asset("enemy_grunt")
    iron, iron_hi = srgb("#565B62"), srgb("#8B9199")
    rag, bone = srgb("#4B4440"), srgb("#CFC6B4")
    rust = srgb("#8C4A35")

    b = Builder()
    b.loft([(1.06, 0.155, 0.120), (0.94, 0.175, 0.145), (0.84, 0.165, 0.140)], 18, rag)
    for arc in ((-34, 34), (48, 112), (126, 178), (182, 234), (248, 312)):
        lamellar(b, 1.02, 0.66, (0.178, 0.148), (0.262, 0.238), 4, iron, arc, 6, rust)
    b.loft([(1.09, 0.165, 0.130), (1.08, 0.180, 0.146), (1.01, 0.186, 0.152), (1.0, 0.17, 0.14)], 20, rust)
    a.part("hips", (0, 0, 0.96), a.name, b)

    b = Builder()
    lean = rot(12, 0, 0, at=(0, 0, 1.04)) @ rot(at=(0, 0, -1.04))
    b.loft([(1.04, 0.150, 0.118), (1.20, 0.178, 0.138), (1.36, 0.215, 0.152), (1.46, 0.195, 0.135),
            (1.52, 0.105, 0.090)], 20, rag, m=lean)
    lam = Builder()
    lamellar(lam, 1.44, 1.06, (0.205, 0.150), (0.186, 0.150), 5, iron, (-78, 78), 12, rust)
    lamellar(lam, 1.44, 1.06, (0.205, 0.150), (0.186, 0.150), 5, shade(iron, 0.8), (102, 258), 12, rust)
    b.add(lam.verts, lam.faces, lam.cols, "ink", lean)
    # Broken spears and arrows left in the back: the silhouette reads as a dead soldier.
    for x, y, tx, tz in ((0.09, 0.13, 0.30, 0.55), (-0.05, 0.15, -0.16, 0.62), (0.02, 0.15, 0.06, 0.42)):
        b.tube([(x, y, 1.32), (x + tx * 0.5, y + 0.16, 1.32 + tz * 0.55), (x + tx, y + 0.30, 1.32 + tz)],
               [0.012, 0.011, 0.010], 6, srgb("#6E5A44"), m=lean)
        b.box((x + tx, y + 0.30, 1.32 + tz), (0.055, 0.006, 0.11), bone, r=(28, 0, 20), m=lean)
    a.part("torso", (0, 0, 1.04), "hips", b)

    hy = -0.105
    b = Builder()
    b.loft([(1.50, 0.055, 0.06, 0, hy + 0.03), (1.57, 0.070, 0.078, 0, hy), (1.66, 0.084, 0.094, 0, hy),
            (1.75, 0.078, 0.088, 0, hy)], 14, srgb("#0E0F11"))
    b.loft([(1.695, 0.128, 0.142, 0, hy), (1.75, 0.120, 0.134, 0, hy), (1.82, 0.090, 0.102, 0, hy),
            (1.865, 0.030, 0.036, 0, hy)], 20,
           lambda th, t, p: shade(iron_hi, 0.75 + 0.35 * abs(math.cos(th * 5))))
    b.loft([(1.715, 0.130, 0.150, 0, hy), (1.695, 0.165, 0.205, 0, hy - 0.012)], 14, iron, arc=(-62, 62), thick=0.010)
    for i in range(3):  # neck guard
        b.loft([(1.70 - i * 0.05, 0.132 + i * 0.022, 0.146 + i * 0.022, 0, hy),
                (1.645 - i * 0.05, 0.158 + i * 0.024, 0.172 + i * 0.024, 0, hy)], 16, [iron, rust],
               arc=(68, 292), thick=0.010)
    # Half mask with a torn mouth, eyes lit from inside.
    b.loft([(1.645, 0.088, 0.102, 0, hy), (1.59, 0.082, 0.108, 0, hy - 0.004), (1.535, 0.052, 0.082, 0, hy - 0.012)], 12,
           [bone, shade(bone, 0.85), shade(bone, 0.6)], arc=(-70, 70), thick=0.010)
    for i in range(-2, 3):
        b.box((0.018 * i, hy - 0.110 + abs(i) * 0.004, 1.578), (0.009, 0.008, 0.030), HAIR)
    for s in (1, -1):
        b.box((0.036 * s, hy - 0.092, 1.672), (0.036, 0.010, 0.013), (1, 1, 1), "glow", r=(0, 14 * s, 0))
        b.tube([(0.06 * s, hy - 0.10, 1.755), (0.13 * s, hy - 0.135, 1.86), (0.155 * s, hy - 0.11, 1.99),
                (0.125 * s, hy - 0.06, 2.10)], [0.018, 0.017, 0.012, 0.002], 8, [rust, bone, bone, PARCHMENT])
    a.part("head", (0, hy + 0.02, 1.54), "torso", b)

    for side, s in sides():
        x, sy = 0.232 * s, -0.075
        b = Builder()
        b.loft([(1.47, 0.045, 0.05, x * 0.94, sy), (1.42, 0.066, 0.070, x, sy), (1.28, 0.058, 0.062, x, sy),
                (1.12, 0.050, 0.054, x, sy)], 12, rag)
        # Square shoulder guard
        for i in range(4):
            b.box((x + (0.062 + i * 0.014) * s, sy, 1.44 - i * 0.072), (0.020, 0.215 + i * 0.012, 0.084),
                  iron_hi if i == 0 else iron, inset=0.006, r=(0, -16 * s, 0), top=rust)
        a.part(f"arm_upper_{side}", (x, sy, 1.42), "torso", b)
        b = Builder()
        b.tube([(x, sy, 1.17), (x, sy, 1.02), (x, sy - 0.006, 0.87)], [0.050, 0.050, 0.036], 10, rag)
        b.loft([(1.13, 0.060, 0.064, x, sy), (1.00, 0.062, 0.066, x, sy), (0.88, 0.048, 0.052, x, sy)], 10,
               [iron_hi, iron, iron], arc=(-110, 110), thick=0.010)
        b.loft([(0.885, 0.034, 0.040, x, sy - 0.01), (0.84, 0.044, 0.050, x, sy - 0.014),
                (0.785, 0.030, 0.038, x, sy - 0.018)], 10, HAIR)
        a.part(f"arm_lower_{side}", (x, sy, 1.14), f"arm_upper_{side}", b)

        lx = 0.105 * s
        b = Builder()
        b.loft([(0.96, 0.085, 0.10, lx), (0.80, 0.100, 0.112, lx), (0.62, 0.092, 0.104, lx), (0.48, 0.072, 0.082, lx)], 14,
               [rag, rag, shade(rag, 0.8), shade(rag, 0.6)], pleat=(6, 0.008))
        a.part(f"leg_upper_{side}", (lx, 0, 0.90), "hips", b)
        b = Builder()
        b.loft([(0.56, 0.070, 0.080, lx), (0.44, 0.066, 0.078, lx, 0.008), (0.24, 0.054, 0.066, lx, 0.010),
                (0.08, 0.046, 0.055, lx, 0.004)], 12, [rag, WRAP, WRAP, shade(WRAP, 0.6)])
        b.loft([(0.53, 0.082, 0.094, lx), (0.36, 0.078, 0.092, lx), (0.14, 0.062, 0.076, lx)], 10,
               [iron_hi, iron, shade(iron, 0.7)], arc=(-80, 80), thick=0.010)
        b.loft([(0.09, 0.046, 0.058, lx, 0.0), (0.05, 0.054, 0.104, lx, -0.040), (0.0, 0.058, 0.128, lx, -0.052)], 12, HAIR)
        a.part(f"leg_lower_{side}", (lx, 0, 0.50), f"leg_upper_{side}", b)

    a.socket("weapon_grip", (-0.232, -0.10, 0.838), "arm_lower_R", rotation=(72, 0, 0))
    a.socket("telegraph_pivot", (-0.232, -0.55, 1.05), "arm_lower_R")
    a.bake_ao(0.32)
    return a


# --------------------------------------------------------------------------- boss


def build_boss():
    a = Asset("boss_name_eater")
    robe, robe_lo, robe_hi = srgb("#3B3550"), srgb("#12131A"), srgb("#5E557C")
    plate, plate_hi = srgb("#4A4E5C"), srgb("#8D93A6")
    bone = srgb("#E6DECD")
    rnd = random.Random(11)

    # Floating robe: no legs, ragged hem, layered so it reads as torn paper.
    b = Builder()
    for k, (w, low, c) in enumerate(((1.0, 0.36, robe), (0.80, 0.14, shade(robe, 0.7)), (0.55, -0.10, robe_lo))):
        b.loft([(1.72, 0.27 * w + 0.05, 0.21 * w + 0.05), (1.45, 0.36 * w + 0.03, 0.29 * w + 0.03, 0, 0.02),
                (1.05, 0.50 * w, 0.42 * w, 0, 0.06), (0.70 - k * 0.1, 0.58 * w, 0.52 * w, 0, 0.12),
                (low, 0.60 * w, 0.58 * w, 0, 0.22)], 34,
               [robe_hi, c, c, shade(c, 0.7), shade(c, 0.35)], caps=(False, False), pleat=(13, 0.045),
               ragged=0.17, seed=20 + k)
    for arc in ((-26, 26), (38, 96), (108, 170), (190, 252), (264, 322)):
        lamellar(b, 1.74, 1.14, (0.33, 0.27), (0.50, 0.43), 5, plate, arc, 7, CINNABAR)
    b.loft([(1.83, 0.285, 0.225), (1.81, 0.315, 0.255), (1.70, 0.325, 0.265), (1.68, 0.30, 0.24)], 26, CINNABAR)
    b.rock((0, -0.27, 1.755), 0.075, GOLD, 5, 1.0, 2, 0.05)
    a.part("hips", (0, 0, 1.72), a.name, b)

    b = Builder()
    b.loft([(1.76, 0.27, 0.21), (1.98, 0.32, 0.245), (2.22, 0.40, 0.275), (2.40, 0.40, 0.255), (2.52, 0.24, 0.18),
            (2.58, 0.13, 0.12)], 26, [robe, robe, robe_hi, robe_hi, robe, robe])
    lamellar(b, 2.42, 1.86, (0.405, 0.28), (0.325, 0.265), 6, plate, (-72, 72), 14, CINNABAR)
    lamellar(b, 2.42, 1.86, (0.405, 0.28), (0.325, 0.265), 6, shade(plate, 0.75), (104, 256), 14, CINNABAR)
    # A second mouth in the breastplate, where the names go in.
    b.loft([(2.24, 0.02, 0.05, 0, -0.262), (2.18, 0.095, 0.06, 0, -0.262), (2.06, 0.115, 0.06, 0, -0.262),
            (1.95, 0.07, 0.05, 0, -0.262), (1.90, 0.01, 0.04, 0, -0.262)], 14, (1, 1, 1), "glow")
    for i in range(7):
        for s in (1, -1):
            z = 1.945 + i * 0.044
            w = 0.128 * math.sin(math.pi * (i + 0.8) / 7.6)
            b.tube([((w + 0.03) * s, -0.292, z), ((w - 0.045) * s, -0.352, z - 0.004)], [0.017, 0.002], 6, bone)
    a.part("torso", (0, 0, 1.78), "hips", b)

    b = Builder()
    b.loft([(2.52, 0.09, 0.09), (2.62, 0.11, 0.125, 0, -0.03), (2.76, 0.135, 0.155, 0, -0.03),
            (2.90, 0.125, 0.140, 0, -0.01), (2.97, 0.06, 0.07)], 16, srgb("#0D0E12"))
    # Long white mask, split down the middle.
    for s in (1, -1):
        arc = (2.5, 66) if s > 0 else (-66, -2.5)
        dz = 0 if s > 0 else -0.018
        b.loft([(2.93 + dz, 0.118, 0.150, 0, -0.03), (2.84 + dz, 0.142, 0.182, 0, -0.03),
                (2.72 + dz, 0.140, 0.194, 0, -0.03), (2.58 + dz, 0.106, 0.180, 0, -0.03),
                (2.44 + dz, 0.050, 0.150, 0, -0.03)], 10, [bone, bone, bone, shade(bone, 0.9), shade(bone, 0.6)],
               arc=arc, thick=0.014)
        b.box((0.060 * s, -0.206, 2.775), (0.066, 0.022, 0.020), (1, 1, 1), "glow", r=(0, 20 * s, 14 * s))
        b.tube([(0.018 * s, -0.224, 2.852), (0.065 * s, -0.212, 2.862), (0.112 * s, -0.172, 2.836)],
               [0.012, 0.014, 0.004], 6, CINNABAR)
        b.tube([(0.060 * s, -0.212, 2.745), (0.064 * s, -0.208, 2.66), (0.052 * s, -0.198, 2.55)],
               [0.009, 0.007, 0.002], 5, CINNABAR)
        # Antler crown
        main = [(0.08 * s, 0.0, 2.93), (0.20 * s, 0.03, 3.07), (0.34 * s, 0.05, 3.18), (0.40 * s, 0.02, 3.36), (0.36 * s, -0.04, 3.56)]
        b.tube(main, [0.034, 0.030, 0.025, 0.018, 0.003], 8, [robe_lo, plate, bone, bone, PARCHMENT])
        b.tube([main[1], (0.21 * s, -0.05, 3.20), (0.17 * s, -0.10, 3.34)], [0.022, 0.015, 0.002], 7, bone)
        b.tube([main[2], (0.48 * s, 0.09, 3.24), (0.58 * s, 0.10, 3.36)], [0.020, 0.014, 0.002], 7, bone)
        b.tube([main[3], (0.49 * s, -0.02, 3.47), (0.53 * s, -0.07, 3.60)], [0.014, 0.010, 0.002], 6, bone)
    for i in range(17):  # mane
        t = -1 + 2 * i / 16
        x = 0.13 * math.sin(t * 1.7)
        y = 0.05 + 0.10 * math.cos(t * 1.7)
        ln = rnd.uniform(0.7, 1.15)
        b.tube([(x, y, 2.88), (x * 1.6, y + 0.12, 2.74), (x * 2.2 + rnd.uniform(-.04, .04), y + 0.20, 2.74 - ln * 0.45),
                (x * 2.5 + rnd.uniform(-.08, .08), y + 0.26, 2.74 - ln)],
               [0.030, 0.042, 0.032, 0.003], 6, [HAIR, HAIR, robe_lo, robe])
    a.part("head", (0, 0, 2.58), "torso", b)

    # Halo of stolen name tablets, turning behind the shoulders.
    b = Builder()
    hc = (0, 0.36, 2.42)
    for i in range(11):
        th = math.radians(-125 + 25 * i)
        r = 0.86 + (0.05 if i % 2 else 0)
        px, pz = hc[0] + r * math.sin(th), hc[2] + r * math.cos(th)
        m = rot(0, math.degrees(th), 0, at=(px, hc[1], pz)) @ rot(90, 0, 0)
        b.plate([(-0.055, -0.15), (0.055, -0.15), (0.055, 0.13), (0, 0.165), (-0.055, 0.13)], -0.012, 0.012,
                mix(bone, srgb("#8F7F63"), rnd.random() * 0.6), inset=0.005, m=m)
        for k in range(3):
            b.box((rnd.uniform(-0.012, 0.012), 0.085 - k * 0.075, 0.013), (rnd.uniform(0.035, 0.07), 0.012, 0.004),
                  INK, r=(0, 0, rnd.uniform(-24, 24)), m=m)
    b.tube([(hc[0] + 0.70 * math.sin(math.radians(d)), hc[1], hc[2] + 0.70 * math.cos(math.radians(d)))
            for d in range(-135, 136, 10)], 0.012, 6, GOLD, "steel")
    a.part("halo", hc, "torso", b)

    for side, s in sides():
        x = 0.44 * s
        b = Builder()
        b.loft([(2.46, 0.09, 0.10, x * 0.92), (2.36, 0.13, 0.135, x), (2.12, 0.115, 0.125, x + 0.02 * s),
                (1.86, 0.105, 0.115, x + 0.03 * s)], 16, [robe_hi, robe, robe, robe])
        for i in range(5):  # stacked pauldron
            b.loft([(2.60 - i * 0.075, 0.10 + i * 0.022, 0.15 + i * 0.020, x + (0.03 + i * 0.012) * s),
                    (2.50 - i * 0.075, 0.175 + i * 0.022, 0.215 + i * 0.018, x + (0.05 + i * 0.012) * s),
                    (2.485 - i * 0.075, 0.175 + i * 0.022, 0.215 + i * 0.018, x + (0.05 + i * 0.012) * s)], 14,
                   [plate_hi, plate, CINNABAR], arc=(-100, 100) if s > 0 else (-100, 100), thick=0.014,
                   m=rot(0, 0, 90 * s, at=(x, 0, 0)) @ rot(at=(-x, 0, 0)))
        b.tube([(x + 0.10 * s, 0, 2.58), (x + 0.22 * s, 0.01, 2.70), (x + 0.27 * s, 0.0, 2.86)], [0.034, 0.022, 0.002], 7,
               [plate, bone, PARCHMENT])
        a.part(f"arm_upper_{side}", (x, 0, 2.38), "torso", b)
        b = Builder()
        ax = x + 0.03 * s
        b.tube([(ax, 0, 1.92), (ax, 0, 1.70), (ax, -0.01, 1.40)], [0.085, 0.078, 0.052], 12, robe_lo)
        b.loft([(1.90, 0.098, 0.108, ax), (1.70, 0.105, 0.115, ax), (1.46, 0.072, 0.082, ax)], 14,
               [plate_hi, plate, plate], arc=(-125, 125), thick=0.014)
        b.loft([(1.86, 0.12, 0.13, ax), (1.62, 0.17, 0.22, ax, 0.07), (1.26, 0.19, 0.30, ax, 0.16)], 18,
               [robe, robe, shade(robe, 0.4)], arc=(60, 300), thick=0.012, ragged=0.13, seed=31, pleat=(6, 0.02))
        b.loft([(1.42, 0.050, 0.058, ax, -0.012), (1.35, 0.068, 0.076, ax, -0.016), (1.28, 0.055, 0.066, ax, -0.022)], 10,
               plate)
        for k in range(4):
            fx = ax + (k - 1.5) * 0.030
            b.tube([(fx, -0.04, 1.30), (fx * 1.0, -0.085, 1.21), (fx, -0.078, 1.12), (fx, -0.045, 1.05)],
                   [0.017, 0.015, 0.012, 0.002], 6, [plate, plate, bone, PARCHMENT])
        a.part(f"arm_lower_{side}", (ax, 0, 1.89), f"arm_upper_{side}", b)

    a.socket("weapon_grip", (-0.47, -0.06, 1.27), "arm_lower_R", rotation=(74, 0, 0))
    a.socket("telegraph_pivot", (-0.47, -1.0, 1.6), "arm_lower_R")
    a.socket("mouth_socket", (0, -0.34, 2.07), "torso")
    a.bake_ao(0.5)
    return a


# --------------------------------------------------------------------------- arena

COURT_R = 11.6
WATER_Z = -0.42


def ring_slab(b, r0, r1, a0, a1, z, col, tilt, gap=0.022, seg=4):
    """One paving stone cut from a ring, with joints and a slightly tilted top."""
    g0, g1 = gap / max(r0, 0.4), gap / r1
    pts = [(r1 * math.sin(a0 + g1 + (a1 - a0 - 2 * g1) * k / seg), r1 * math.cos(a0 + g1 + (a1 - a0 - 2 * g1) * k / seg))
           for k in range(seg + 1)]
    pts += [((r0 + gap) * math.sin(a1 - g0 - (a1 - a0 - 2 * g0) * k / seg),
             (r0 + gap) * math.cos(a1 - g0 - (a1 - a0 - 2 * g0) * k / seg)) for k in range(seg + 1)]
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    m = rot(tilt[0], tilt[1], 0, at=(cx, cy, z))
    b.plate([(x - cx, y - cy) for x, y in pts], -0.22, 0.0, col, inset=0.022, m=m, top=shade(col, 1.18))


def pillar(b, x, y, height, seed, col, broken):
    rnd = random.Random(seed)
    m = rot(rnd.uniform(-1.5, 1.5), rnd.uniform(-1.5, 1.5), rnd.uniform(0, 90), at=(x, y, 0))
    b.box((0, 0, 0.14), (1.10, 1.10, 0.28), col, inset=0.05, m=m)
    b.loft([(0.28, 0.46, 0.46), (0.36, 0.48, 0.48), (0.46, 0.40, 0.40)], 20, shade(col, 0.95), m=m)
    crack = rnd.uniform(0, 6.28)

    def tint(th, t, p):
        line = abs(((th - crack - math.sin(p[2] * 5 + seed) * 0.22 + math.pi) % (2 * math.pi)) - math.pi)
        k = 0.30 if line < 0.13 else 1.0
        stain = 0.80 + 0.2 * math.sin(p[2] * 2.1 + th * 2 + seed)
        return shade(col, k * stain * (0.72 + 0.32 * t))

    n = 12
    rings = []
    for i in range(n + 1):
        t = i / n
        r = 0.335 - 0.045 * t + 0.010 * math.sin(i * 2.3 + seed)
        rings.append((0.46 + (height - 0.46) * t, r, r, 0.006 * math.sin(i * 1.7), 0.006 * math.cos(i * 1.3)))
    b.loft(rings, 22, tint, m=m, ragged=0.42 if broken else 0.0, seed=seed)
    if not broken:
        b.loft([(height - 0.02, 0.32, 0.32), (height + 0.08, 0.42, 0.42), (height + 0.16, 0.42, 0.42)], 20, col, m=m)
        b.box((0, 0, height + 0.25), (0.98, 0.98, 0.18), col, inset=0.04, m=m)
    else:
        for k in range(4):
            t = rnd.uniform(0, 6.28)
            d = rnd.uniform(0.7, 1.25)
            b.rock((x + d * math.sin(t), y + d * math.cos(t), 0.08), rnd.uniform(0.12, 0.30), col, seed * 7 + k, 0.7, 2)


def stone_lantern(b, glow, x, y, yaw, col, scale=1.0):
    m = rot(0, 0, yaw, at=(x, y, 0))
    s = scale
    hexa = [(math.sin(k * math.pi / 3), math.cos(k * math.pi / 3)) for k in range(6)]

    def hexplate(r, z0, z1, c=col, inset=0.02):
        b.plate([(p[0] * r * s, p[1] * r * s) for p in hexa], z0 * s, z1 * s, c, inset=inset, m=m)

    hexplate(0.36, 0.0, 0.14)
    hexplate(0.27, 0.14, 0.24)
    b.loft([(0.24 * s, 0.15 * s, 0.15 * s), (0.60 * s, 0.115 * s, 0.115 * s), (0.92 * s, 0.14 * s, 0.14 * s)], 14, col, m=m)
    hexplate(0.24, 0.92, 1.00)
    hexplate(0.32, 1.00, 1.10)
    for k in range(6):
        b.box((hexa[k][0] * 0.235 * s, hexa[k][1] * 0.235 * s, 1.26 * s), (0.05 * s, 0.05 * s, 0.32 * s), shade(col, 0.85), m=m)
    glow.loft([(1.11 * s, 0.10 * s, 0.10 * s), (1.19 * s, 0.165 * s, 0.165 * s), (1.33 * s, 0.165 * s, 0.165 * s),
               (1.41 * s, 0.10 * s, 0.10 * s)], 12, (1, 1, 1), "glow", m=m)
    hexplate(0.27, 1.42, 1.47)
    # Curved roof: corners flick up.
    b.loft([(1.50 * s, 0.50 * s, 0.50 * s), (1.545 * s, 0.44 * s, 0.44 * s), (1.65 * s, 0.24 * s, 0.24 * s),
            (1.74 * s, 0.10 * s, 0.10 * s)], 6, [shade(col, 0.7), shade(col, 1.1), col, col], m=m @ rot(0, 0, 0))
    b.rock((x, y, 1.80 * s), 0.075 * s, col, 3, 1.25, 2, 0.05)


def bamboo(b, leaves, x, y, height, lean, seed):
    rnd = random.Random(seed)
    green = mix(srgb("#54705A"), srgb("#8AA06F"), rnd.random())
    n = 9
    r = rnd.uniform(0.045, 0.070)
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((x + lean[0] * t * t * height, y + lean[1] * t * t * height, WATER_Z - 0.2 + height * t))
    path, rad, cols = [], [], []
    for i, p in enumerate(pts):
        k = r * (1 - 0.62 * i / n)
        path.append(p); rad.append(k); cols.append(green)
        if 0 < i < n:
            path.append((p[0], p[1], p[2] + 0.02)); rad.append(k * 1.28); cols.append(shade(green, 1.5))
            path.append((p[0], p[1], p[2] + 0.04)); rad.append(k); cols.append(shade(green, 0.7))
    b.tube(path, rad, 7, cols)
    for i in range(3, n + 1):
        for _ in range(5 if i > 5 else 2):
            yaw, droop, ln = rnd.uniform(0, 6.28), rnd.uniform(0.15, 0.75), rnd.uniform(0.34, 0.72)
            p = pts[i]
            d = (math.sin(yaw), math.cos(yaw))
            s = (d[1], -d[0])
            w = ln * 0.085
            mid = (p[0] + d[0] * ln * 0.45, p[1] + d[1] * ln * 0.45, p[2] + 0.05)
            end = (p[0] + d[0] * ln, p[1] + d[1] * ln, p[2] - droop * ln)
            c = shade(green, rnd.uniform(0.7, 1.35))
            leaves.add([p, (mid[0] + s[0] * w, mid[1] + s[1] * w, mid[2] - 0.02), end,
                        (mid[0] - s[0] * w, mid[1] - s[1] * w, mid[2] - 0.02)], [(0, 1, 2, 3)],
                       [shade(c, 0.6), c, shade(c, 1.2), c], "foliage")


def cherry(b, leaves, x, y, seed, scale):
    from mathutils import Vector
    rnd = random.Random(seed)
    bark = srgb("#3B2F33")
    pink = [srgb("#F2C4CC"), srgb("#E59CAD"), srgb("#FBE6E6"), srgb("#D27A92")]
    tips = []

    def branch(p, d, length, radius, depth):
        pts, rad = [p], [radius]
        cur, vec = p, d
        for i in range(4):
            vec = (vec + Vector((rnd.uniform(-.34, .34), rnd.uniform(-.34, .34), rnd.uniform(-.10, .22)))).normalized()
            cur = cur + vec * length / 4
            pts.append(cur)
            rad.append(radius * (1 - 0.42 * (i + 1) / 4))
            if depth <= 1:
                tips.append(cur)
        b.tube([tuple(q) for q in pts], rad, 7 if depth > 1 else 5,
               lambda a_, t, q: shade(bark, 0.8 + 0.5 * math.sin(a_ * 3 + q.z * 9)))
        if depth == 0:
            return
        for k in range(3 if depth > 1 else 2):
            a_ = rnd.uniform(0, 6.28)
            out = Vector((math.sin(a_), math.cos(a_), rnd.uniform(0.05, 0.5)))
            branch(cur, (vec * 0.55 + out * 0.75).normalized(), length * rnd.uniform(0.62, 0.80), radius * 0.56, depth - 1)

    branch(Vector((x, y, WATER_Z - 0.1)), Vector((0.16, 0.10, 1)).normalized(), 2.1 * scale, 0.22 * scale, 3)
    for tip in tips:
        for _ in range(9):
            o = Vector((rnd.gauss(0, .27), rnd.gauss(0, .27), rnd.gauss(0, .16))) * scale
            c = tip + o
            n = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized()
            u = n.orthogonal().normalized()
            v = n.cross(u)
            s = rnd.uniform(0.055, 0.115) * scale
            col = shade(rnd.choice(pink), rnd.uniform(0.75, 1.1))
            leaves.add([tuple(c + (u * math.cos(q) + v * math.sin(q)) * s * (1 if k % 2 == 0 else 0.62))
                        for k, q in enumerate(i * math.pi / 3 for i in range(6))], [(0, 1, 2, 3, 4, 5)],
                       [col] * 6, "foliage")


def build_arena():
    a = Asset("arena_diorama")
    rnd = random.Random(4)
    stone, stone_d = srgb("#8A8B8E"), srgb("#5D6068")

    b = Builder()
    b.loft([(-0.16, COURT_R + 0.02, COURT_R + 0.02), (-0.18, COURT_R + 0.10, COURT_R + 0.10),
            (-1.2, COURT_R + 0.35, COURT_R + 0.35)], 96, [srgb("#2B2E34"), stone_d, shade(stone_d, 0.4)], caps=(True, False))
    rings = [(1.62, 3.3, 10), (3.3, 5.1, 16), (5.1, 7.1, 22), (7.1, 9.2, 28), (9.2, COURT_R, 34)]
    for ri, (r0, r1, n) in enumerate(rings):
        off = rnd.uniform(0, 1)
        for i in range(n):
            a0, a1 = ((i + off) * 2 * math.pi / n, (i + 1 + off) * 2 * math.pi / n)
            col = shade(mix(stone, stone_d, rnd.random()), rnd.uniform(0.80, 1.08))
            sunk = rnd.random() < 0.06 + 0.03 * ri
            ring_slab(b, r0, r1, a0, a1, rnd.uniform(-0.045, 0) - (0.05 if sunk else 0), col,
                      (rnd.uniform(-.35, .35), rnd.uniform(-.35, .35)))
    # Centre medallion: a brush circle that never closes.
    b.plate([(1.60 * math.sin(k * math.pi / 24), 1.60 * math.cos(k * math.pi / 24)) for k in range(48)], -0.2, 0.0,
            shade(stone, 0.92), inset=0.03)
    for k in range(40):
        t = k / 39
        th = math.radians(20 + 318 * t)
        th2 = math.radians(20 + 318 * (k + 1.05) / 39)
        w = 0.12 * math.sin(math.pi * min(1, t * 1.25 + 0.08)) + 0.025
        quad = [(rr * math.sin(q), rr * math.cos(q)) for rr, q in
                ((1.12 + w, th), (1.12 + w, th2), (1.12 - w, th2), (1.12 - w, th))]
        b.plate(quad, -0.01, 0.006, INK)
    # Broken kerb around the rim
    for i in range(52):
        if i % 13 in (0, 12) or rnd.random() < 0.20:
            continue
        th = 2 * math.pi * i / 52
        h = rnd.uniform(0.20, 0.32)
        b.box((math.sin(th) * (COURT_R - 0.05), math.cos(th) * (COURT_R - 0.05), h / 2 - 0.05), (1.28, 0.34, h),
              shade(stone, rnd.uniform(0.7, 1.0)), inset=0.03, r=(rnd.uniform(-2, 2), rnd.uniform(-2, 2), -math.degrees(th)))
    a.part("courtyard", (0, 0, 0), a.name, b)

    b = Builder()
    heights = [(3.9, 0), (1.5, 1), (3.9, 0), (2.5, 1), (3.9, 0), (1.05, 1), (3.0, 1), (3.9, 0)]
    for i, (h, broken) in enumerate(heights):
        th = 2 * math.pi * (i + 0.5) / len(heights)
        pillar(b, 10.45 * math.sin(th), 10.45 * math.cos(th), h, 31 + i, shade(stone, 0.95), bool(broken))
    # A fallen column drum
    b.loft([(0, 0.31, 0.31), (1.5, 0.30, 0.30)], 20, stone, m=rot(90, 0, 62, at=(7.4, 5.2, 0.27)), ragged=0.15, seed=9)
    a.part("pillars", (0, 0, 0), a.name, b)

    # Mountain gate at the far side (+Y in Blender, -Z in the game): the boss enters under it.
    b = Builder()
    gy, wood, tile = COURT_R + 1.9, srgb("#5E3431"), srgb("#2F343E")
    for s in (1, -1):
        for x, hh, r in ((2.3, 5.2, 0.24), (4.7, 3.9, 0.19)):
            b.loft([(-0.9, r * 1.5, r * 1.5, x * s, gy), (0.25, r * 1.5, r * 1.5, x * s, gy), (0.30, r, r, x * s, gy),
                    (hh, r * 0.92, r * 0.92, x * s, gy)], 16, [stone_d, stone, wood, wood])
        b.box((3.5 * s, gy, 3.45), (2.7, 0.22, 0.30), wood, inset=0.03)
    b.box((0, gy, 4.35), (5.4, 0.26, 0.34), wood, inset=0.03)
    b.box((0, gy, 3.72), (4.8, 0.20, 0.24), wood, inset=0.03)
    b.box((0, gy - 0.12, 4.04), (1.5, 0.12, 0.52), HAIR, inset=0.03, top=GOLD)

    def roof(cx, z, half, depth, lift):
        n = 14
        for s in (1, -1):
            verts, cols, faces = [], [], []
            for i in range(n + 1):
                t = -1 + 2 * i / n
                up = lift * abs(t) ** 2.6
                x = cx + half * t * (1 + 0.04 * abs(t))
                verts += [(x, gy, z + 0.52 + up * 0.9), (x, gy + s * depth * 0.5, z + 0.22 + up),
                          (x, gy + s * depth, z + up * 1.15), (x, gy + s * depth, z - 0.09 + up * 1.15),
                          (x, gy, z + 0.20 + up * 0.7)]
                k = 0.8 + 0.35 * (i % 2)
                cols += [shade(tile, 1.3 * k), shade(tile, k), shade(tile, 1.2 * k), shade(tile, 0.5), shade(tile, 0.35)]
            for i in range(n):
                for q in range(5):
                    p, w = i * 5 + q, i * 5 + (q + 1) % 5
                    faces.append((p, w, w + 5, p + 5))
            faces += [(0, 1, 2, 3, 4), tuple(n * 5 + q for q in range(5))]
            b.add(verts, faces, cols)
        b.tube([(cx + half * t, gy, z + 0.55 + lift * 0.9 * abs(t) ** 2.6) for t in (-1, -.7, -.35, 0, .35, .7, 1)],
               0.085, 7, shade(tile, 1.2))

    roof(0, 5.15, 3.3, 1.0, 0.62)
    for s in (1, -1):
        roof(3.9 * s, 3.85, 1.55, 0.8, 0.42)
    a.part("gate", (0, 0, 0), a.name, b)

    b, glow = Builder(), Builder()
    spots = []
    for i, deg in enumerate((22, 68, 118, 202, 248, 338)):
        th = math.radians(deg)
        x, y = 9.3 * math.sin(th), 9.3 * math.cos(th)
        spots.append((x, y))
        stone_lantern(b, glow, x, y, deg + 180, shade(stone, 0.9), 1.12)
    a.part("lanterns", (0, 0, 0), a.name, b)
    a.part("lantern_cores", (0, 0, 0), "lanterns", glow)
    for i, (x, y) in enumerate(spots):
        a.socket(f"lantern_{i}", (x, y, 1.26 * 1.12), "lanterns")

    b, leaves = Builder(), Builder()
    for i in range(22):  # rocks and islets in the water
        th, r = rnd.uniform(0, 6.28), rnd.uniform(14.5, 27)
        if abs(math.atan2(math.sin(th), math.cos(th))) < 0.30:
            continue
        b.rock((r * math.sin(th), r * math.cos(th), WATER_Z - 0.05), rnd.uniform(0.35, 1.7), stone_d, i, rnd.uniform(0.35, 0.7), 3, 0.42)
    for cx, cy, count, seed in ((-13.6, 6.4, 13, 100), (14.8, 3.2, 12, 200), (-14.6, -5.2, 9, 300), (12.6, -8.6, 7, 400)):
        b.rock((cx, cy, WATER_Z - 0.12), 2.1, shade(stone_d, 0.8), seed, 0.30, 3, 0.35)
        r2 = random.Random(seed)
        for k in range(count):
            th, r = r2.uniform(0, 6.28), 1.5 * math.sqrt(r2.random())
            bamboo(b, leaves, cx + r * math.sin(th), cy + r * math.cos(th), r2.uniform(4.6, 8.2),
                   (r2.uniform(-.035, .035), r2.uniform(-.035, .035)), seed + k)
    for cx, cy, seed, sc in ((-8.6, 12.4, 17, 1.25), (15.4, 10.4, 29, 1.05), (9.8, -13.2, 41, 1.0)):
        b.rock((cx, cy, WATER_Z - 0.15), 1.9, shade(stone_d, 0.85), seed, 0.35, 3, 0.35)
        cherry(b, leaves, cx, cy, seed, sc)
    a.part("shore", (0, 0, 0), a.name, b)
    a.part("foliage", (0, 0, 0), a.name, leaves)

    b = Builder()
    n = 96
    b.add([(0, 0, WATER_Z)] + [(60 * math.sin(k * 2 * math.pi / n), 60 * math.cos(k * 2 * math.pi / n), WATER_Z) for k in range(n)],
          [(0, 1 + (k + 1) % n, 1 + k) for k in range(n)], [srgb("#31425A")] * (n + 1))
    a.part("pond", (0, 0, 0), a.name, b)

    a.socket("spawn_player", (0, -4.2, 0), a.name)
    a.socket("spawn_mentor", (-3.3, -1.2, 0), a.name)
    a.socket("mentor_watch", (-7.9, -3.4, 0), a.name)
    a.socket("spawn_boss", (0, 6.2, 0), a.name)
    a.socket("spawn_grunt_0", (-2.6, 3.4, 0), a.name)
    a.socket("spawn_grunt_1", (2.8, 4.2, 0), a.name)
    a.bake_ao(1.5, 20, 0.8, skip=("pond", "foliage"))
    return a


BUILDERS = {
    "ronin": build_ronin,
    "blades": build_blades,
    "npc_master": build_npc_master,
    "enemy_grunt": build_enemy_grunt,
    "boss_name_eater": build_boss,
    "arena_diorama": build_arena,
}


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.normpath(os.path.join(here, "..", "..", "public", "assets"))
    only = list(BUILDERS)
    for i, arg in enumerate(args):
        if arg == "--out":
            out = os.path.abspath(args[i + 1])
        elif arg == "--only":
            only = args[i + 1].split(",")
    os.makedirs(out, exist_ok=True)
    entries = {}
    for name in only:
        reset()
        entry = BUILDERS[name]().export(out)
        entries[name] = entry
        print(f"[assets] {entry['file']}: {entry['triangles']} triangles, {entry['bytes'] / 1024:.0f} KiB")
    if len(only) == len(BUILDERS):
        print("[assets] manifest:", write_manifest(out, entries, bpy.app.version_string))
    else:
        print("[assets] partial build: manifest.json left as it was")


main()
