#!/usr/bin/env python3
"""
Generate placeholder GLB models of the eight signet rings (UN-0085 - UN-0092).

Each ring is described as a signed distance field (SDF) in millimetres, meshed with
marching cubes, decimated, and written as a GLB that follows the node layout in
docs.md section 5.2:

    Ring
      Shank                 band and shoulders (metal)
      Face                  signet top plate (metal)
      Inlay                 optional
      Stones                optional
      EngravingArea_Face    optional, transparent UV-mapped quad just above the face
      EngravingArea_FaceImage optional, the whole flat face, for uploaded images
      EngravingArea_Band    transparent UV-mapped strip just outside the band
      EngravingArea_Right   transparent strip on the outside of the shank, right (+X)
      EngravingArea_Left    transparent strip on the outside of the shank, left (-X)

Shapes are approximations taken from the turntable reference videos. The real
dimensions are still an open question (docs.md section 16), so the numbers in RINGS
are estimates for a US size 8 ring. Positions are exported in metres (glTF units),
Y up, finger axis along Z, signet face pointing +Y.

Usage:
    .venv/bin/python tools/generate_rings.py            # all eight
    .venv/bin/python tools/generate_rings.py UN-0089    # one or more
"""
import json
import math
import struct
import sys
from pathlib import Path

import fast_simplification
import numpy as np
from skimage.measure import marching_cubes

import utils.transport
import utils.session
OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "models"

MM = 0.001          # mm -> metres on export
R_IN = 9.07         # inner radius, US size 8 (18.14 mm inner diameter)
T_BAND = 1.8        # band thickness at the bottom of the ring
BAND_W = 6.0        # band width at the bottom of the ring
RO = 0.25           # edge rounding radius (face edge, cut-outs)
RB = 1.1            # rounding of the band's outer edges
DOME = 0.5          # how much the band's outer surface crowns across its width
LOFT_FLARE = 0.13   # how fast the shoulders widen below the face, per mm, as a fraction of the face width
RC = 0.6            # comfort rounding of the finger-hole rims
GRID = 0.11         # marching-cubes cell size (mm)
TARGET_TRIS = 120000  # metal triangle budget per ring after decimation
CREASE_DEG = None    # use mesh normals where they differ more than this from the SDF normal (None: never)
INLAY_DEPTH = 0.7
BAND_AREA_DEG = 55  # the band engraving strip spans this far either side of the bottom
INLAY_MARGIN = 0.8  # metal rim between inlay ends and the face edge

# Face shapes: ("rbox", half_x, half_z, corner_radius), ("ellipse", half_x, half_z)
# or ("oct", half_x, half_z, chamfer): a rectangle with its corners cut off.
# x runs across the finger, z along the finger.
#
# The body is one lofted solid, as in the reference videos:
#   W   half-width of the ring seen along the finger, at its widest
#   n   shape of that outline: 2 is the egg of a round signet, higher is boxier
# The outline runs from the face edges out to W and round to the thin bottom of the
# band; every horizontal section is the face outline stretched to that width, so the
# shoulders flow into the face with no neck, and seen from the side the ring tapers
# from the full face length to the band width at the bottom.
RINGS = {
    # Matched to the shop photo: a crisp box head. The square face spans nearly the
    # full width of the ring, flat side walls drop almost straight down with sharp
    # corners between them, and the wide band has flat sides and tight edges.
    # Matched to the shop photo (ab4766): an octagonal face, a rectangle with its
    # corners cut off, lofted down into the band so the shoulders are flat facets
    # and the corner cuts run on down them as facet lines. Polished all over.
    # Client's drawing: octagon face 16.5 mm across x 14.5 mm along the finger, 10.5 mm
    # flat edges with 3 mm corner cuts; the band narrows on inward-curving sides from
    # 13 mm under the head to 7 mm at the bottom, with a 2.5 mm matte stripe down the
    # middle and polished either side.
    "UN-0085": dict(face=("oct", 8.4, 7.4, 3.12 / math.sqrt(2)), H=11.5, W=10.6, n=2.4,
                    band_w=7.0, band_top=7.4, taper_pow=2.0, rb=0.35, dome=0.0, flare=0.05,
                    stripe=1.25),
    # The same shape as UN-0092, plus one small diamond in a sunken square seat
    # near a front corner of the face (shop photo).
    "UN-0086": dict(face=("rbox", 7.0, 8.6, 2.6), H=12.5, W=10.2, n=2.3,
                    band_w=9.5, taper_pow=1.1, rb=0.9, dome=0.3, flare=0.09,
                    solo_stones=[(-4.5, 6.0, 0.8)], seat="square", face_area=0.5),
    # Client's drawing ("Raute"): a flat rhombus face, 23 mm along the finger by 18 mm
    # across, lofted down so a flat facet falls from each edge; the band narrows on
    # inward-curving sides from about 24 mm under the head to 6.5 mm at the bottom.
    "UN-0087": dict(face=("rhomb", 9.17, 11.76, 0.35), H=12.6, W=10.6, n=2.6,
                    band_w=6.5, band_top=12.0, taper_pow=2.0, rb=0.8, dome=0.2, flare=0.12,
                    face_area=0.45, facet_loft=True),
    # Matched to the shop photos: an upright oval face on a smooth, egg-shaped head.
    "UN-0088": dict(face=("ellipse", 8.7, 9.35), H=12.7, W=11.3, head="ellipsoid", head_c=3.5,
                    band_w=5.8, band_top=9.85, taper_pow=2.0, ro=0.4, head_cut=-8.0, blend=3.5),
    # Same family with a longer, narrower oval. The black stripe in the turntable
    # video was a studio reflection: the shop photos show a plain polished face.
    "UN-0089": dict(face=("ellipse", 7.9, 9.5), H=12.9, W=10.6, head="ellipsoid", head_c=3.5,
                    band_w=5.8, band_top=10.0, taper_pow=2.0, ro=0.4, head_cut=-8.0, blend=3.5),
    # Matched to the turntable video: a long rectangular face running along the
    # finger on a very wide band that tapers straight back from it. The black
    # stripe in the video is a studio reflection; the face is plain.
    "UN-0090": dict(face=("rbox", 6.7, 8.9, 1.2), H=12.7, W=10.6, n=2.3,
                    band_w=13.0, taper_pow=1.0, rb=0.9, dome=0.3, flare=0.1),
    # Client's drawing ("CZ") and shop photo: a flat 11 x 11 mm cushion face with
    # gentle bevels front and back; each side falls from the face edge in one
    # smooth outward curve down to the band, with a row of five stones set in it
    # facing outwards. The head is 12.5 mm along the finger and the band narrows
    # on inward-curving sides to 6 mm.
    "UN-0091": dict(face=("rbox", 5.9, 5.9, 1.8), deck=(6.1, 6.45, 1.8), bevel=0.32,
                    H=11.9, W=11.0, n=2.0,
                    band_w=6.15, band_top=6.45, taper_pow=2.0, rb=0.8, dome=0.2, flare=0.6,
                    stone_row=(5, 0.6, 2.1), stone_drop=1.5),
    # Matched to the turntable video: a cushion rectangle, a little longer along
    # the finger, on a tapering band with sweeping shoulders. The dotted line on
    # the top rim in the video is the studio's LED strip reflecting, not stones,
    # and the black stripe on the face is a reflection too.
    "UN-0092": dict(face=("rbox", 7.0, 8.6, 2.6), H=12.5, W=10.2, n=2.3,
                    band_w=9.5, taper_pow=1.1, rb=0.9, dome=0.3, flare=0.09),
}

# Engraving zones per docs.md section 1.3.
FACE_ENGRAVING = {"UN-0085", "UN-0086", "UN-0087", "UN-0088", "UN-0089", "UN-0090", "UN-0091", "UN-0092"}



# ---------------------------------------------------------------- SDF helpers

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def rmax(a, b):
    """Intersection that stays a true distance outside the shared edge.

    Plain max() underestimates the distance near an edge, so offsetting it by RO
    afterwards leaves the edge sharp, and a sharp edge meshes as a sawtooth.
    With rmax, shapes built inset by RO and then offset by RO get genuinely
    rounded edges of radius RO.
    """
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0)


def rbox2(x, z, hx, hz, r):
    qx = np.abs(x) - (hx - r)
    qz = np.abs(z) - (hz - r)
    return (np.hypot(np.maximum(qx, 0), np.maximum(qz, 0))
            + np.minimum(np.maximum(qx, qz), 0) - r)


def ellipse2(x, z, a, b):
    k0 = np.hypot(x / a, z / b)
    k1 = np.hypot(x / (a * a), z / (b * b))
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def superellipse(x, y, rx, ry, n):
    """Approximate distance to |x/rx|^n + |y/ry|^n = 1 (the value over its gradient)."""
    ax = np.abs(x) / rx + 1e-9
    ay = np.abs(y) / ry + 1e-9
    f = (ax ** n + ay ** n) ** (1 / n)
    gx = f ** (1 - n) * ax ** (n - 1) / rx
    gy = f ** (1 - n) * ay ** (n - 1) / ry
    return (f - 1) / np.hypot(gx, gy)


def ellipsoid(x, y, z, rx, ry, rz):
    k0 = np.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2)
    k1 = np.sqrt((x / rx ** 2) ** 2 + (y / ry ** 2) ** 2 + (z / rz ** 2) ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def oct2(x, z, hx, hz, c):
    ax, az = np.abs(x), np.abs(z)
    # rmax keeps the distance true outside the corners, so the RO offset rounds the
    # facet edges instead of leaving a sawtooth.
    r = 0.3
    d = rmax(rmax(ax - (hx - r), az - (hz - r)), (ax + az - (hx + hz - c * math.sqrt(2))) / math.sqrt(2) + r)
    return d - r


def rhomb2(x, z, hx, hz, r):
    """Rhombus with half-diagonals hx (across) and hz (along the finger), tips rounded
    by r while keeping the overall size. Exact distance (after Inigo Quilez)."""
    L = math.hypot(hx, hz)
    bx, bz = hx - r * L / hz, hz - r * L / hx
    ax, az = np.abs(x), np.abs(z)
    h = np.clip(((bx - 2 * ax) * bx - (bz - 2 * az) * bz) / (bx * bx + bz * bz), -1.0, 1.0)
    d = np.hypot(ax - 0.5 * bx * (1 - h), az - 0.5 * bz * (1 + h))
    return d * np.sign(ax * bz + az * bx - bx * bz) - r


def face2d(spec, x, z):
    kind, *p = spec["face"]
    if kind == "oct":
        return oct2(x, z, *p)
    if kind == "rhomb":
        return rhomb2(x, z, *p)
    return rbox2(x, z, *p) if kind == "rbox" else ellipse2(x, z, *p)


def face_half(spec):
    return spec["face"][1], spec["face"][2]


def inlay_region(spec, x, z):
    xc, hw = spec["inlay"]
    hz = face_half(spec)[1]
    return np.maximum(rbox2(x - xc, z, hw, hz + 5, 0.0), face2d(spec, x, z) + INLAY_MARGIN)


def channel_region(spec, xc, x, z):
    if "stone_row" in spec:
        # A slot just long enough for the row of stones.
        count, r, pitch = spec["stone_row"]
        return rbox2(x - xc, z, r + 0.08, (count - 1) * pitch / 2 + r + 0.25, r * 0.6)
    return np.maximum(rbox2(x - xc, z, 0.65, 50.0, 0.0), face2d(spec, x, z) + 0.7)


def deck_top(spec, x, z):
    """Height of the top at (x, z): flat on the face, then falling away at the
    bevel slope outside it (UN-0091: the stones sit in the side bevels)."""
    H = deck_spec(spec)["H"]
    k = spec.get("bevel", 0.0)
    return H - k * np.maximum(face2d(spec, x, z), 0.0)


_SIDE_FRAMES = {}


def side_frame(spec, side):
    """UN-0091: the point on the curved side of the head where the stone row runs
    (`stone_drop` mm below the face, across the middle of the head), with the
    surface's outward normal and downhill tangent there, in (x, y)."""
    key = (repr(sorted(spec.items())), side)
    if key not in _SIDE_FRAMES:
        plain = {k: v for k, v in spec.items() if k not in ("stone_row", "stone_drop")}
        f = lambda x, y: float(metal_sdf(plain, np.array([x]), np.array([y]), np.array([0.0]))[0])
        y = spec["H"] - spec["stone_drop"]
        lo, hi = 0.0, 20.0
        for _ in range(60):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if f(mid, y) < 0 else (lo, mid)
        x, e = lo, 1e-3
        gx = (f(x + e, y) - f(x - e, y)) / (2 * e)
        gy = (f(x, y + e) - f(x, y - e)) / (2 * e)
        L = math.hypot(gx, gy)
        nx, ny = gx / L, gy / L
        _SIDE_FRAMES[key] = ((side * x, y), (side * nx, ny), (side * ny, -nx))
    return _SIDE_FRAMES[key]


def deck_spec(spec):
    """For a ring whose top outline is wider than its face (UN-0091): the ring as
    if its face were that outline, so the body, shoulders and channels are built
    on it. The face proper is flat; outside it the top bevels down."""
    if "deck" not in spec:
        return spec
    hx, hz, r = spec["deck"]
    return {**spec, "face": ("rbox", hx, hz, r)}


def top_of(spec):
    return spec["H"]


def wedge_half(spec, y):
    """Half-width of the ring along the finger axis at height y.

    Seen from the side, the reference rings taper in a near-straight line from the
    full face length at the top to the band width at the bottom.
    """
    wb2 = spec.get("band_w", BAND_W) / 2
    hz = spec.get("band_top", face_half(spec)[1])
    t = np.clip((y + R_IN + T_BAND) / (top_of(spec) + R_IN + T_BAND), 0.0, 1.0)
    return wb2 + (hz - wb2) * t ** spec.get("taper_pow", 1.15)


def head_profile(spec):
    """Centre height and radii of the superellipse outline seen along the finger.

    It passes through the face edges (hx, H), is W wide at its centre and reaches
    the bottom of the band, so the band is thin at the bottom and thick at the top.
    """
    hx = face_half(spec)[0]
    W, n, H = spec["W"], spec["n"], spec["H"]
    # How far below the centre the outline closes: by default at the bottom of the
    # band; a box head (UN-0085) closes higher and leaves the round band below.
    rb = spec.get("head_bottom", R_IN + T_BAND)
    q = (1 - (hx / W) ** n) ** (1 / n)
    c = (H - q * rb) / (1 + q)
    return c, W, c + rb


def body_sdf(spec, x, y, z):
    """The ring without face plane, finger hole or cut-outs: the outline seen along
    the finger, crowned across its width, cut to the tapering side profile, with
    the band's outer edges rounded by RB."""
    rho = np.hypot(x, y)
    w = wedge_half(spec, y)
    outer = rho - (R_IN + T_BAND)
    if spec.get("head") != "ellipsoid":
        c, rx, ry = head_profile(spec)
        outer = smin(superellipse(x, y - c, rx, ry, spec["n"]), outer, 1.5)
    rb = spec.get("rb", RB)
    outer = outer + spec.get("dome", DOME) * np.minimum(np.abs(z) / w, 1.2) ** 2
    return rmax(outer + rb, np.abs(z) - (w - rb)) - rb


def loft_sdf(spec, x, y, z):
    """The shoulders: a cone whose horizontal sections are the face outline,
    flaring out from the face edge at a steady angle across the finger and
    following the side taper along it. The outline seen along the finger trims it
    to width, so a round face sweeps down into the band in one curve."""
    hx, hz = face_half(spec)
    sx = 1 + spec.get("flare", LOFT_FLARE) * np.maximum(spec["H"] - y, 0.0)
    # A face set on its point (UN-0087) flares the same way along the finger, so
    # its facets shape the head and the side taper trims the band; otherwise the
    # outline follows the side taper.
    sz = sx if spec.get("facet_loft") else wedge_half(spec, y) / hz
    return face2d(spec, x / sx, z / sz) * np.minimum(sx, sz)


def ellipsoid_head_sdf(spec, x, y, z):
    """Round signets (UN-0088): an ellipsoid head, flat-cut by the face, flowing
    into a domed band. The ellipsoid is sized so the face plane cuts exactly the
    face oval out of it, and so it is `W` wide at its widest; its lower part fades
    into the band, so seen from above the shoulders are rounded all the way round
    and narrow smoothly into the band on either side."""
    hx, hz = face_half(spec)
    H, W, c = spec["H"], spec["W"], spec["head_c"]
    k = hx / W                           # the face plane cuts the ellipsoid at this fraction of its width
    ry = (H - c) / math.sqrt(1 - k * k)
    rz = hz / k
    head = ellipsoid(x, y - c, z, W, ry, rz)
    # Along the finger the head never reaches past the face: the side taper, which
    # is exactly the face length at the face plane, trims it with a soft edge.
    head = smax(head, np.abs(z) - wedge_half(spec, y), 1.5)
    head = smax(head, spec.get("head_cut", -4.0) - y, 3.0)
    band = body_sdf(spec, x, y, z)
    return smin(head, band, spec.get("blend", 2.5))


def metal_sdf(spec, x, y, z):
    """Distance to the metal. Everything is built inset by RO and offset at the
    end, so every convex edge is rounded by RO; the finger-hole rims get the
    larger comfort radius RC."""
    rho = np.hypot(x, y)
    band = body_sdf(spec, x, y, z) + RO
    if spec.get("head") == "ellipsoid":
        H, ro = spec["H"], spec.get("ro", RO)
        d = rmax(ellipsoid_head_sdf(spec, x, y, z) + ro, y - (H - ro)) - ro
    else:
        base = deck_spec(spec)
        H = base["H"]
        band = body_sdf(base, x, y, z) + RO
        top = y - (H - RO)
        if spec.get("bevel"):
            # Flat face, then bevels falling away on every side: no step.
            k = spec["bevel"]
            top = rmax(top, (top + k * face2d(spec, x, z)) / math.sqrt(1 + k * k))
        d = rmax(rmax(band, loft_sdf(base, x, y, z) + RO), top)
        # Cut-outs: the complement of a cut, inset by RO, is (RO - cut).
        if "inlay" in spec:
            groove = np.maximum(inlay_region(spec, x, z), (H - INLAY_DEPTH) - y)
            d = rmax(d, RO - groove)
        if "stone_drop" in spec:
            # A slot in each curved side, its floor parallel to the surface.
            count, r, pitch = spec["stone_row"]
            for side in (1, -1):
                (px, py), (nx, ny), (tx, ty) = side_frame(spec, side)
                u = (x - px) * tx + (y - py) * ty
                depth = (x - px) * nx + (y - py) * ny
                slot = rbox2(u, z, r + 0.08, (count - 1) * pitch / 2 + r + 0.25, r * 0.6)
                d = rmax(d, RO - np.maximum(slot, -0.55 - depth))
        for xc in spec.get("channels", []):
            seat = deck_top(spec, x, z) if "deck" in spec else H
            ch = np.maximum(channel_region(spec, xc, x, z), (seat - 0.55) - y)
            d = rmax(d, RO - ch)
        for cx, cz, r in spec.get("solo_stones", []):
            if spec.get("seat") == "square":
                # A shallow square bezel around the stone, like a box setting.
                seat = np.maximum(rbox2(x - cx, z - cz, r * 1.55, r * 1.55, 0.25), (H - 0.45) - y)
                d = rmax(d, RO - seat)
            seat = np.maximum(np.hypot(x - cx, z - cz) - r * 1.05, (H - 1.0) - y)
            d = rmax(d, RO - seat)
        d = d - RO
    # Finger hole, with its rims rounded by the comfort radius RC.
    return rmax(d + RC, (R_IN + RC) - rho) - RC


def inlay_sdf(spec, x, y, z):
    H, r = spec["H"], 0.08
    slab = np.maximum(y - (H - 0.03 - r), (H - INLAY_DEPTH - 0.1 + r) - y)
    return np.maximum(inlay_region(spec, x, z) + 0.01 + r, slab) - r


def face_dist(spec, p):
    return p[:, 1] - spec["H"]


# ---------------------------------------------------------------- meshing

def gradient(fn, p, eps=0.01):
    g = np.empty_like(p)
    for i in range(3):
        d = np.zeros(3)
        d[i] = eps
        a, b = p + d, p - d
        g[:, i] = fn(a[:, 0], a[:, 1], a[:, 2]) - fn(b[:, 0], b[:, 1], b[:, 2])
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)


def tri_normals(p, f):
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def surface_mesh(fn, lo, hi, h, target):
    axes = [np.arange(lo[i], hi[i] + h, h, dtype=np.float32) for i in range(3)]
    vol = np.empty([len(a) for a in axes], np.float32)
    X, Y, Z = np.meshgrid(axes[0], axes[1], axes[2][:16], indexing="ij")
    for k0 in range(0, len(axes[2]), 16):
        zs = axes[2][k0:k0 + 16]
        sl = slice(0, len(zs))
        vol[:, :, k0:k0 + len(zs)] = fn(X[:, :, sl], Y[:, :, sl],
                                        np.broadcast_to(zs, X[:, :, sl].shape))
    verts, faces, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h))
    verts = verts.astype(np.float64) + np.array(lo)
    faces = faces.astype(np.int64)

    if len(faces) > target:
        verts, faces = fast_simplification.simplify(verts, faces, target_count=target, agg=2)
        verts = np.asarray(verts, np.float64)
        faces = np.asarray(faces, np.int64)

    for _ in range(3):  # pull vertices back onto the exact surface
        d = fn(verts[:, 0], verts[:, 1], verts[:, 2])
        verts -= d[:, None] * gradient(fn, verts)

    cent = verts[faces].mean(axis=1)
    if np.mean(np.sum(tri_normals(verts, faces) * gradient(fn, cent), axis=1)) < 0:
        faces = faces[:, [0, 2, 1]]

    # Smooth shading uses the SDF gradient, except near sharp edges: there the
    # gradient jumps between neighbouring vertices and shades as a sawtooth, so
    # fall back to the area-weighted mesh normal.
    sdf_n = gradient(fn, verts)
    fn_raw = np.cross(verts[faces[:, 1]] - verts[faces[:, 0]], verts[faces[:, 2]] - verts[faces[:, 0]])
    mesh_n = np.zeros_like(verts)
    for k in range(3):
        np.add.at(mesh_n, faces[:, k], fn_raw)
    mesh_n /= np.maximum(np.linalg.norm(mesh_n, axis=1, keepdims=True), 1e-12)
    crease = np.sum(sdf_n * mesh_n, axis=1) < (math.cos(math.radians(CREASE_DEG)) if CREASE_DEG else -2)
    normals = np.where(crease[:, None], mesh_n, sdf_n)
    return verts, normals, faces


def submesh(p, n, f, mask):
    used, inv = np.unique(f[mask], return_inverse=True)
    return p[used], n[used], inv.reshape(-1, 3)


def split_at_z(p, n, f, z0):
    """Cut every triangle that crosses the plane z = z0, so that no triangle spans it.

    New vertices on the cut get interpolated positions and normals. Used to give a
    finish stripe straight edges instead of following the mesh's triangle edges.
    """
    p, n = list(p), list(n)
    out = []
    for tri in f:
        side = [p[i][2] >= z0 for i in tri]
        if all(side) or not any(side):
            out.append(tri)
            continue
        poly_a, poly_b = [], []
        for k in range(3):
            i, j = tri[k], tri[(k + 1) % 3]
            (poly_a if side[k] else poly_b).append(i)
            if side[k] != side[(k + 1) % 3]:
                t = (z0 - p[i][2]) / (p[j][2] - p[i][2])
                v = p[i] + t * (p[j] - p[i])
                nv = n[i] + t * (n[j] - n[i])
                p.append(v)
                n.append(nv / max(np.linalg.norm(nv), 1e-12))
                poly_a.append(len(p) - 1)
                poly_b.append(len(p) - 1)
        for poly in (poly_a, poly_b):
            for k in range(1, len(poly) - 1):
                out.append([poly[0], poly[k], poly[k + 1]])
    return np.array(p), np.array(n), np.array(out, dtype=f.dtype)


def orient_to(p, f, want):
    """Flip triangles whose geometric normal disagrees with the wanted direction."""
    bad = np.sum(tri_normals(p, f) * want, axis=1) < 0
    f = f.copy()
    f[bad] = f[bad][:, [0, 2, 1]]
    return f


def brilliant(r, n=16):
    """Simplified round brilliant: table, kite crown facets, pavilion to a culet."""
    ch, pd, rt = 0.32 * r, 0.86 * r, 0.56 * r
    a = np.arange(n) * 2 * np.pi / n
    g = np.stack([r * np.cos(a), np.zeros(n), r * np.sin(a)], 1)
    t = np.stack([rt * np.cos(a + np.pi / n), np.full(n, ch), rt * np.sin(a + np.pi / n)], 1)
    top, culet = np.array([0, ch, 0]), np.array([0, -pd, 0])
    tris = []
    for i in range(n):
        j = (i + 1) % n
        tris += [(top, t[i], t[j]), (g[i], g[j], t[i]), (t[i], g[j], t[j]), (g[i], culet, g[j])]
    tris = np.array(tris, np.float64)
    cent = tris.mean(axis=1)
    nrm = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    flip = np.sum(nrm * (cent - [0, ch * 0.3, 0]), axis=1) < 0
    tris[flip] = tris[flip][:, [0, 2, 1]]
    return tris, ch


def stones_mesh(spec):
    H = spec.get("H", 0)
    placed = []
    for cx, cz, r in spec.get("solo_stones", []):
        placed.append((cx, cz, r))
    hz = face_half(spec)[1]
    if "stone_row" in spec:
        count, r, pitch = spec["stone_row"]
        top = deck_spec(spec)["H"]
        for side in (1, -1):
            for k in range(count):
                placed.append((side, (k - (count - 1) / 2) * pitch, r))
        H = top
    for xc in spec.get("channels", []) if "stone_row" not in spec else []:
        r, pitch = 0.575, 1.3
        span = 2 * (hz - 1.4)
        count = int(span // pitch) + 1
        for k in range(count):
            placed.append((xc, -span / 2 + k * (span / max(count - 1, 1)), r))
    if not placed:
        return None
    all_tris = []
    k = spec.get("bevel", 0.0)
    for cx, cz, r in placed:
        tris, ch = brilliant(r)
        if "stone_drop" in spec:
            # Lying in the curved side, the table facing outwards along its normal.
            (px, py), (nx, ny), _ = side_frame(spec, cx)
            a = -math.copysign(math.atan2(abs(nx), ny), cx)
            c, s_ = math.cos(a), math.sin(a)
            rot = np.array([[c, -s_, 0], [s_, c, 0], [0, 0, 1]])
            tris = (tris.reshape(-1, 3) @ rot.T).reshape(tris.shape)
            off = -(0.1 + ch)
            all_tris.append(tris + np.array([px + nx * off, py + ny * off, cz]))
            continue
        top = deck_top(spec, np.array(cx), np.array(cz)) if "deck" in spec else H
        y0 = top - 0.1 - ch
        all_tris.append(tris + np.array([cx, float(y0), cz]))
    tris = np.concatenate(all_tris)
    p = tris.reshape(-1, 3)
    nrm = np.repeat(tri_normals(p, np.arange(len(p)).reshape(-1, 3)), 3, axis=0)
    return p, nrm, np.arange(len(p)).reshape(-1, 3), None


def face_engraving_area(model, spec):
    if model not in FACE_ENGRAVING:
        return None
    hx, hz = face_half(spec)
    frac = spec.get("face_area", 0.62 if spec["face"][0] == "ellipse" else 0.7)
    x0, x1 = spec.get("face_area_x", (-hx * frac, hx * frac))
    z0, z1 = -hz * frac, hz * frac
    y = spec["H"] + 0.02
    p = np.array([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], np.float64)
    uv = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float64)
    f = orient_to(p, np.array([[0, 1, 2], [0, 2, 3]]), np.array([0, 1, 0]))
    return p, np.tile([0.0, 1.0, 0.0], (4, 1)), f, uv


def face_image_area(model, spec, n=160):
    """The whole flat face, inset just inside its rounded edge: uploaded images are
    drawn over all of it. A fan of triangles from the centre (every face outline
    is convex); u runs along +X and v along +Z across the face's bounding box,
    as on EngravingArea_Face."""
    if model not in FACE_ENGRAVING:
        return None
    inset = RO + 0.1
    hx, hz = face_half(spec)
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    dx, dz = np.cos(a), np.sin(a)
    lo, hi = np.zeros(n), np.full(n, 2 * max(hx, hz) + 2)
    for _ in range(50):
        mid = (lo + hi) / 2
        inside = face2d(spec, dx * mid, dz * mid) < -inset
        lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
    y = spec["H"] + 0.02
    rim = np.stack([dx * lo, np.full(n, y), dz * lo], 1)
    p = np.vstack([[0.0, y, 0.0], rim])
    (x0, z0), (x1, z1) = p[:, [0, 2]].min(0), p[:, [0, 2]].max(0)
    uv = np.stack([(p[:, 0] - x0) / (x1 - x0), (p[:, 2] - z0) / (z1 - z0)], 1)
    f = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
    f = orient_to(p, f, np.array([0, 1, 0]))
    # Stones set in the face (UN-0086) stay clear of the image: their seats, as
    # rounded squares in UV units, which the viewer erases from the picture.
    holes = []
    for cx, cz, r in spec.get("solo_stones", []):
        h = r * 1.55 + 0.2
        holes.append([round((cx - h - x0) / (x1 - x0), 4), round((cz - h - z0) / (z1 - z0), 4),
                      round((cx + h - x0) / (x1 - x0), 4), round((cz + h - z0) / (z1 - z0), 4)])
    extras = {"holes": holes} if holes else None
    return (p, np.tile([0.0, 1.0, 0.0], (len(p), 1)), f, uv), extras


# Side areas: everything seen when looking at the ring from the right (+X) or
# left (-X), from just above the band text down below up to just under the face.
SIDE_GRID = 0.2       # mm between rays
SIDE_MIN_Y = -6.0     # the band text strip covers the bottom of the ring below this
SIDE_TOP_GAP = 0.7    # keep clear of the face's edge
SIDE_MIN_NX = 0.35    # how directly a surface must face sideways to be engraved


def side_engraving_area(spec, side):
    """The side of the ring as seen from the right (side=1) or left (side=-1):
    rays are cast straight at the ring from that side, so the UVs are a flat
    projection of the side view and a picture keeps its proportions. Only
    surfaces facing that way are kept (not the rounded edges, top or bottom), so
    the mesh outline trims a picture to the visible side. u runs upwards on the
    right and downwards on the left, and v from the front (+Z) to the back: a
    picture turned a quarter (clockwise on the right, anticlockwise on the left)
    stands upright when the ring is seen from that side, head up."""
    fn = lambda x, y, z: metal_sdf(spec, x, y, z)
    top = spec["H"] - SIDE_TOP_GAP
    if "stone_drop" in spec:
        # UN-0091's stone rows sit in the sides just under the face.
        count, r, pitch = spec["stone_row"]
        top = spec["H"] - spec["stone_drop"] - r - 1.0
    ys = np.arange(SIDE_MIN_Y, top + 1e-9, SIDE_GRID)
    zs = np.arange(-15.0, 15.0 + 1e-9, SIDE_GRID)
    Y, Z = np.meshgrid(ys, zs, indexing="ij")
    Y, Z = Y.ravel(), Z.ravel()

    def cast(Y, Z):
        """Hit point, normal and whether it faces this side, for rays along -X*side."""
        far, step = 30.0, 0.2
        hit = np.full(len(Y), np.nan)
        for d in np.arange(far, 0, -step):
            new = (fn(side * np.full(len(Y), d), Y, Z) < 0) & np.isnan(hit)
            hit[new] = d
            if not np.isnan(hit).any():
                break
        ok = ~np.isnan(hit)
        lo, hi = hit.copy(), hit + step  # lo inside, hi outside
        for _ in range(24):
            mid = (lo + hi) / 2
            inside = fn(side * np.where(ok, mid, far), Y, Z) < 0
            lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
        p = np.stack([side * np.where(ok, lo, far), Y, Z], 1)
        nrm = gradient(fn, p)
        return p, nrm, ok & (nrm[:, 0] * side > SIDE_MIN_NX)

    p, nrm, ok = cast(Y, Z)
    ny, nz = len(ys), len(zs)
    okg = ok.reshape(ny, nz)
    # Keep each column's one stretch of side that contains its middle, so
    # stray hits (inside the finger hole, under the head) are dropped.
    keep = np.zeros_like(okg)
    for i in range(ny):
        row = okg[i]
        if not row.any():
            continue
        cols = np.where(row)[0]
        c = cols[np.argmin(np.abs(cols - nz // 2))]
        a = b = c
        while a > 0 and row[a - 1]:
            a -= 1
        while b < nz - 1 and row[b + 1]:
            b += 1
        keep[i, a:b + 1] = True
    # Move each row's two end points from the grid onto the exact edge of the
    # side, so the outline is smooth rather than stepped.
    Zs = Z.reshape(ny, nz).copy()
    for end_dir in (-1, 1):
        rows, inner = [], []
        for i in range(ny):
            cols = np.where(keep[i])[0]
            if len(cols):
                rows.append(i)
                inner.append(cols[0] if end_dir < 0 else cols[-1])
        rows, inner = np.array(rows), np.array(inner)
        lo = zs[inner]                                       # on the side
        hi = np.clip(lo + end_dir * SIDE_GRID, zs[0], zs[-1])  # off it
        for _ in range(12):
            mid = (lo + hi) / 2
            good = cast(ys[rows], mid)[2]
            lo, hi = np.where(good, mid, lo), np.where(good, hi, mid)
        Zs[rows, inner] = lo
    Z = Zs.ravel()
    p, nrm, _ = cast(Y, Z)

    idx = -np.ones(ny * nz, int)
    flat = keep.ravel()
    idx[flat] = np.arange(flat.sum())
    f = []
    for i in range(ny - 1):
        for j in range(nz - 1):
            q = [i * nz + j, i * nz + j + 1, (i + 1) * nz + j + 1, (i + 1) * nz + j]
            if all(flat[k] for k in q):
                a, b, c, e = (idx[k] for k in q)
                f += [(a, b, c), (a, c, e)]
    f = np.array(f)
    p = p + nrm * 0.03
    P, N, Yk, Zk = p[flat], nrm[flat], Y[flat], Z[flat]
    y0, y1, z0, z1 = Yk.min(), Yk.max(), Zk.min(), Zk.max()
    u = (Yk - y0) / (y1 - y0) if side > 0 else (y1 - Yk) / (y1 - y0)
    uv = np.stack([u, (z1 - Zk) / (z1 - z0)], 1)
    # fit: share of the width (along the finger) that is metal halfway up, so a
    # new picture is sized to show whole there.
    mid = keep[np.argmin(np.abs(ys - (y0 + y1) / 2))]
    fv = (mid.sum() * SIDE_GRID) / (z1 - z0)
    extras = {"sizeMm": [round(float(y1 - y0), 3), round(float(z1 - z0), 3)],
              "fit": [0.9, round(float(min(1.0, fv)), 3)]}
    return (P, N, orient_to(P, f, N[f].mean(axis=1)), uv), extras


def band_engraving_area(spec, th=None, hz=None):
    """A strip on the outside of the band, centred on the bottom of the ring and
    following the band's real outer surface (its crown and taper), lifted just
    off it. u runs along +X (left to right seen from below the front of the ring),
    v runs from the front edge (+Z) to the back, so the text reads normally from
    below the front. th = (start, end) angles and hz = half-height place the
    strip elsewhere around the ring."""
    fn = lambda x, y, z: metal_sdf(spec, x, y, z)
    if hz is None:
        hz = spec.get("band_w", BAND_W) / 2 - spec.get("rb", RB) - 0.3
    span = math.radians(BAND_AREA_DEG)
    if th is None:
        th = (-math.pi / 2 - span, -math.pi / 2 + span)
    th = np.linspace(th[0], th[1], 97)
    zs = np.linspace(-hz, hz, 9)
    T, Zg = np.meshgrid(th, zs, indexing="ij")
    T, Zg = T.ravel(), Zg.ravel()
    d = np.stack([np.cos(T), np.sin(T), np.zeros_like(T)], 1)
    # Find the outer surface along each ray out from the finger axis.
    lo = np.full(len(T), R_IN + 1.0)   # inside the metal
    hi = np.full(len(T), R_IN + 15.0)  # outside it
    for _ in range(40):
        mid = (lo + hi) / 2
        q = d * mid[:, None]
        inside = fn(q[:, 0], q[:, 1], Zg) < 0
        lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
    p = d * lo[:, None]
    p[:, 2] = Zg
    nrm = gradient(fn, p)
    p = p + nrm * 0.03
    uv = np.stack([(T - th[0]) / (th[-1] - th[0]), (hz - Zg) / (2 * hz)], 1)
    rows = len(zs)
    f = []
    for i in range(len(th) - 1):
        for j in range(rows - 1):
            a, b, c, e = i * rows + j, i * rows + j + 1, (i + 1) * rows + j + 1, (i + 1) * rows + j
            f += [(a, b, c), (a, c, e)]
    f = np.array(f)
    return p, nrm, orient_to(p, f, nrm[f].mean(axis=1)), uv


def cylindrical_uv(p):
    return np.stack([np.arctan2(p[:, 1], p[:, 0]) / (2 * math.pi) + 0.5, p[:, 2] / 24.0 + 0.5], 1)


def planar_uv(p, hx, hz):
    return np.stack([0.5 + p[:, 0] / (2 * hx), 0.5 + p[:, 2] / (2 * hz)], 1)


# ---------------------------------------------------------------- GLB writer

MATERIALS = {
    "Metal_Polished": {"pbrMetallicRoughness": {"baseColorFactor": [0.95, 0.94, 0.92, 1],
                                                "metallicFactor": 1.0, "roughnessFactor": 0.1}},
    "Metal_Brushed": {"pbrMetallicRoughness": {"baseColorFactor": [0.95, 0.94, 0.92, 1],
                                               "metallicFactor": 1.0, "roughnessFactor": 0.38}},
    "Inlay_Onyx": {"pbrMetallicRoughness": {"baseColorFactor": [0.012, 0.012, 0.014, 1],
                                            "metallicFactor": 0.0, "roughnessFactor": 0.08}},
    "Stone_Diamond": {"pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1],
                                               "metallicFactor": 0.0, "roughnessFactor": 0.0},
                      "extensions": {"KHR_materials_transmission": {"transmissionFactor": 1.0},
                                     "KHR_materials_ior": {"ior": 2.42}}},
    "Engraving_Placeholder": {"pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 0],
                                                       "metallicFactor": 0.0, "roughnessFactor": 1.0},
                              "alphaMode": "BLEND"},
}


class GLB:
    def __init__(self):
        self.bin = bytearray()
        self.doc = {"asset": {"version": "2.0", "generator": "tools/generate_rings.py"},
                    "buffers": [], "bufferViews": [], "accessors": [], "meshes": [],
                    "materials": [], "nodes": [], "scenes": [], "scene": 0}
        self.mat_ids = {}

    def _view(self, data, target):
        while len(self.bin) % 4:
            self.bin += b"\0"
        self.doc["bufferViews"].append({"buffer": 0, "byteOffset": len(self.bin),
                                        "byteLength": len(data), "target": target})
        self.bin += data
        return len(self.doc["bufferViews"]) - 1

    def _accessor(self, arr, kind, target, minmax=False):
        arr = np.ascontiguousarray(arr)
        acc = {"bufferView": self._view(arr.tobytes(), target),
               "componentType": 5125 if arr.dtype == np.uint32 else 5126,
               "count": int(arr.shape[0]), "type": kind}
        if minmax:
            acc["min"] = [float(v) for v in arr.min(axis=0)]
            acc["max"] = [float(v) for v in arr.max(axis=0)]
        self.doc["accessors"].append(acc)
        return len(self.doc["accessors"]) - 1

    def material(self, name):
        if name not in self.mat_ids:
            self.doc["materials"].append({"name": name, **MATERIALS[name]})
            self.mat_ids[name] = len(self.doc["materials"]) - 1
        return self.mat_ids[name]

    def mesh_node(self, name, pos, nrm, faces, uv, material, extras=None):
        attrs = {"POSITION": self._accessor((pos * MM).astype(np.float32), "VEC3", 34962, True),
                 "NORMAL": self._accessor(nrm.astype(np.float32), "VEC3", 34962)}
        if uv is not None:
            attrs["TEXCOORD_0"] = self._accessor(uv.astype(np.float32), "VEC2", 34962)
        prim = {"attributes": attrs,
                "indices": self._accessor(faces.astype(np.uint32).ravel(), "SCALAR", 34963),
                "material": self.material(material)}
        self.doc["meshes"].append({"name": name, "primitives": [prim]})
        node = {"name": name, "mesh": len(self.doc["meshes"]) - 1}
        if extras:
            node["extras"] = extras
        self.doc["nodes"].append(node)
        return len(self.doc["nodes"]) - 1

    def write(self, path, children, extras):
        self.doc["nodes"].append({"name": "Ring", "children": children, "extras": extras})
        self.doc["scenes"].append({"name": "Scene", "nodes": [len(self.doc["nodes"]) - 1]})
        if "Stone_Diamond" in self.mat_ids:
            self.doc["extensionsUsed"] = ["KHR_materials_transmission", "KHR_materials_ior"]
        while len(self.bin) % 4:
            self.bin += b"\0"
        self.doc["buffers"].append({"byteLength": len(self.bin)})
        js = json.dumps(self.doc, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        with open(path, "wb") as fh:
            fh.write(struct.pack("<III", 0x46546C67, 2, total))
            fh.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
            fh.write(struct.pack("<II", len(self.bin), 0x004E4942) + self.bin)


# ---------------------------------------------------------------- build

def bounds(spec):
    rb = R_IN + T_BAND
    hx, hz = face_half(deck_spec(spec))
    hx = max(hx, spec["W"])
    top = top_of(spec)
    x = max(rb, hx) + 0.8
    z = max(hz, spec.get("band_w", BAND_W) / 2) + 0.8
    return (-x, -rb - 0.8, -z), (x, top + 0.8, z)


def build(model):
    spec = RINGS[model]
    fn = lambda x, y, z: metal_sdf(spec, x, y, z)
    p, n, f = surface_mesh(fn, *bounds(spec), spec.get("grid", GRID), spec.get("tris", TARGET_TRIS))

    on_face = np.abs(face_dist(spec, p)) < 0.03
    face_mask = on_face[f].all(axis=1)
    finish = spec.get("finish", {"face": "polished", "shank": "polished"})
    mat = {"polished": "Metal_Polished", "brushed": "Metal_Brushed"}
    hx, hz = face_half(spec)

    glb = GLB()
    children = []
    sp, sn, sf = submesh(p, n, f, ~face_mask)
    children.append(glb.mesh_node("Shank", sp, sn, sf, cylindrical_uv(sp), mat[finish["shank"]]))
    if "stripe" in spec:
        # A matte stripe round the outside of the shank, centred on the band. Cut the
        # mesh along its edges first so they are straight.
        keep = f[~face_mask]
        hw = spec["stripe"]
        sp0, sn0, sf0 = submesh(p, n, keep, np.ones(len(keep), bool))
        for z0 in (hw, -hw):
            sp0, sn0, sf0 = split_at_z(sp0, sn0, sf0, z0)
        cen = sp0[sf0].mean(axis=1)
        cn = sn0[sf0].mean(axis=1)
        rad = cen[:, :2] / np.maximum(np.linalg.norm(cen[:, :2], axis=1, keepdims=True), 1e-9)
        stripe_mask = (np.abs(cen[:, 2]) < hw) & ((cn[:, :2] * rad).sum(axis=1) > 0.3)
        sp, sn, sf = submesh(sp0, sn0, sf0, ~stripe_mask)
        children[-1] = glb.mesh_node("Shank", sp, sn, sf, cylindrical_uv(sp), mat[finish["shank"]])
        tp, tn, tf = submesh(sp0, sn0, sf0, stripe_mask)
        children.append(glb.mesh_node("Shank_Stripe", tp, tn, tf, cylindrical_uv(tp), "Metal_Brushed"))
    fp, fnrm, ff = submesh(p, n, f, face_mask)
    children.append(glb.mesh_node("Face", fp, fnrm, ff, planar_uv(fp, hx, hz), mat[finish["face"]]))

    if "inlay" in spec:
        xc, hw = spec["inlay"]
        H = spec["H"]
        ip, inn, iff = surface_mesh(lambda x, y, z: inlay_sdf(spec, x, y, z),
                                    (xc - hw - 0.3, H - INLAY_DEPTH - 0.4, -hz - 0.3),
                                    (xc + hw + 0.3, H + 0.3, hz + 0.3), 0.06, 8000)
        children.append(glb.mesh_node("Inlay", ip, inn, iff, planar_uv(ip, hx, hz), "Inlay_Onyx"))

    stones = stones_mesh(spec)
    if stones:
        children.append(glb.mesh_node("Stones", *stones, "Stone_Diamond"))

    area = face_engraving_area(model, spec)
    if area:
        children.append(glb.mesh_node("EngravingArea_Face", *area, "Engraving_Placeholder"))
    full = face_image_area(model, spec)
    if full:
        children.append(glb.mesh_node("EngravingArea_FaceImage", *full[0], "Engraving_Placeholder",
                                      extras=full[1]))
    children.append(glb.mesh_node("EngravingArea_Band", *band_engraving_area(spec),
                                  "Engraving_Placeholder"))
    for name, side in (("EngravingArea_Right", 1), ("EngravingArea_Left", -1)):
        mesh, side_extras = side_engraving_area(spec, side)
        children.append(glb.mesh_node(name, *mesh, "Engraving_Placeholder", extras=side_extras))

    extras = {
        "modelId": model,
        "placeholder": True,
        "units": "metres",
        "ringSize": "US 8",
        "capabilities": {
            "engravingZones": (["face"] if area else []) + ["band", "left", "right"],
            "hasInlay": "inlay" in spec,
            "hasStones": stones is not None,
            "defaultFinish": finish,
        },
        "uv": "EngravingArea_Face: u along +X, v along +Z. "
              "EngravingArea_Band: on the outside of the band, u along +X, v from +Z to -Z. "
              "EngravingArea_Right/Left: on the outside of the shank at +X/-X, u along the shank "
              "(upwards on the right, downwards on the left), v from +Z to -Z.",
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f"{model}.glb"
    glb.write(out, children, extras)
    tris = sum(glb.doc["accessors"][m["primitives"][0]["indices"]]["count"] // 3
               for m in glb.doc["meshes"])
    print(f"{model}: {out.stat().st_size / 1e6:.2f} MB, {tris} triangles, "
          f"nodes: {', '.join(glb.doc['nodes'][c]['name'] for c in children)}")


if __name__ == "__main__":
    for m in (sys.argv[1:] or RINGS):
        build(m)
