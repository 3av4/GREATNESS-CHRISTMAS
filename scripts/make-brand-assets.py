#!/usr/bin/env python3
"""Generates the binary brand assets in public/ (requires Pillow: `pip install pillow`).

    python scripts/make-brand-assets.py brand      # public/brand/star.webp + public/icons/*
    python scripts/make-brand-assets.py portraits   # restores the alpha channel of the portraits

`brand` rebuilds the chrome star mark and the PWA icons from code, so they never have to be
hand-drawn and stay consistent with the site palette.

`portraits` recovers a transparent background for member portraits that were flattened onto a
solid black matte (a PNG renamed from a JPEG has no alpha channel at all). It rebuilds each
figure's silhouette row by row and keeps every real pixel, so dark outfits stay visible on the
card. Pass source paths as extra arguments to override the defaults.
"""
import math
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SS = 3  # supersampling for the star mark


def star_points(size, outer=0.46, inner=0.185, points=8, rot=0.0):
    cx = cy = size / 2
    R, r = size * outer, size * inner
    return [
        (
            cx + (R if i % 2 == 0 else r) * math.cos(rot + i * math.pi / points - math.pi / 2),
            cy + (R if i % 2 == 0 else r) * math.sin(rot + i * math.pi / points - math.pi / 2),
        )
        for i in range(points * 2)
    ]


def vertical_gradient(size, stops):
    img = Image.new("RGB", (1, size))
    px = img.load()
    for y in range(size):
        t = y / max(1, size - 1)
        for i in range(len(stops) - 1):
            (p0, c0), (p1, c1) = stops[i], stops[i + 1]
            if p0 <= t <= p1:
                k = (t - p0) / max(1e-6, p1 - p0)
                px[0, y] = tuple(round(c0[j] + (c1[j] - c0[j]) * k) for j in range(3))
                break
    return img.resize((size, size))


def make_star(size=1024):
    S = size * SS
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).polygon(star_points(S), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(SS * 0.35))

    chrome = vertical_gradient(S, [
        (0.00, (255, 255, 255)), (0.18, (232, 250, 255)), (0.38, (150, 214, 240)),
        (0.52, (74, 118, 148)), (0.62, (168, 214, 236)), (0.80, (240, 252, 255)), (1.00, (120, 168, 196)),
    ]).convert("RGBA")
    chrome.putalpha(mask)

    glow = Image.new("L", (S, S), 0)
    gr = S * 0.30
    ImageDraw.Draw(glow).ellipse((S / 2 - gr, S / 2 - gr, S / 2 + gr, S / 2 + gr), fill=140)
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.11))
    glow_layer = Image.new("RGBA", (S, S), (116, 232, 255, 0))
    glow_layer.putalpha(glow)

    bevel = vertical_gradient(S, [(0.0, (30, 74, 104)), (1.0, (12, 32, 48))]).convert("RGBA")
    bevel.putalpha(mask)

    shade = Image.new("L", (S, S), 0)
    ImageDraw.Draw(shade).polygon(star_points(S, outer=0.40, inner=0.15), fill=255)
    shade = shade.filter(ImageFilter.GaussianBlur(SS * 0.6))

    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.alpha_composite(glow_layer)
    out.alpha_composite(bevel, (0, int(S * 0.012)))
    out.alpha_composite(chrome)
    out.alpha_composite(Image.merge("RGBA", (*(Image.new("L", (S, S), v) for v in (6, 26, 40)), shade.point(lambda x: x * 150 // 255))))
    return out.resize((size, size), Image.LANCZOS)


def make_icon(star, size):
    base = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(base).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.22), fill=(4, 14, 34, 255))
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((size * 0.12, size * 0.10, size * 0.88, size * 0.86), fill=(0, 132, 204, 200))
    base.alpha_composite(glow.filter(ImageFilter.GaussianBlur(size * 0.16)))
    ImageDraw.Draw(base).ellipse(
        (size * 0.055, size * 0.055, size * 0.945, size * 0.945),
        outline=(120, 232, 255, 90), width=max(1, int(size * 0.012)),
    )
    mark = star.resize((int(size * 0.62), int(size * 0.62)), Image.LANCZOS)
    base.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return base


def build_brand():
    star = make_star(1024)
    star.save("public/brand/star.webp", "WEBP", lossless=True, quality=100, method=6)
    for s in (32, 180, 192, 512):
        make_icon(star, s).save(f"public/icons/icon-{s}.png", optimize=True)
    print("wrote public/brand/star.webp and public/icons/icon-{32,180,192,512}.png")


def _dilate_axis(m, k, axis):
    r, out = k // 2, m.copy()
    for d in range(1, r + 1):
        if axis == 0:
            out[d:, :] |= m[:-d, :]
            out[:-d, :] |= m[d:, :]
        else:
            out[:, d:] |= m[:, :-d]
            out[:, :-d] |= m[:, d:]
    return out


def restore_alpha(path, eps=3, vclose=121, hclose=7, smooth=1.3):
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(np.float32)
    nz = a.max(axis=2) > eps                       # a flattened matte is pure black
    h, w = nz.shape
    mask = np.zeros((h, w), bool)
    rows = np.where(nz.any(axis=1))[0]
    top, bot = rows.min(), rows.max()
    for y in range(top, bot + 1):
        xs = np.where(nz[y])[0]
        if xs.size:
            mask[y, xs.min():xs.max() + 1] = True
    # closing bridges the vertical gaps left by black-on-black clothing
    mask = _dilate_axis(mask, vclose, 0)
    mask = ~_dilate_axis(~mask, vclose, 0)
    mask = _dilate_axis(mask, hclose, 1)
    mask = ~_dilate_axis(~mask, hclose, 1)
    soft = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(smooth)))
    alpha = np.maximum(soft.astype(np.float32) / 255.0, nz.astype(np.float32) * (soft > 0))
    out = Image.fromarray(np.dstack([a.astype(np.uint8), (np.clip(alpha, 0, 1) * 255).astype(np.uint8)]), "RGBA")
    bbox = out.getbbox()
    if bbox:
        l, t, r, b = bbox
        out = out.crop((max(0, l - 6), max(0, t - 6), min(w, r + 6), min(h, b + 6)))
    # keep the framing of the original square artwork (figure height ~88% of the box)
    padded = Image.new("RGBA", (out.width, round(out.height / 0.88)), (0, 0, 0, 0))
    padded.alpha_composite(out, (0, (padded.height - out.height) // 2))
    return padded


def build_portraits(paths):
    for p in paths:
        restore_alpha(p).save(p, optimize=True)
        print(f"restored transparency: {p}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "brand"
    if cmd == "brand":
        build_brand()
    elif cmd == "portraits":
        build_portraits(sys.argv[2:] or ["public/members/m_abd1.png", "public/members/m_khrya.png"])
    else:
        raise SystemExit(__doc__)
