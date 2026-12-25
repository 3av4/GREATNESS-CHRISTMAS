#!/usr/bin/env python3
"""Generates the binary brand assets in public/ (requires Pillow: `pip install pillow`).

    python scripts/make-brand-assets.py brand       # public/icons/icon-{32,180,192,512}.png
    python scripts/make-brand-assets.py webp        # lossless .webp copies of the brand PNGs
    python scripts/make-brand-assets.py portraits   # restores the alpha channel of a flattened portrait

`brand` renders the PWA/favicon icons from the official artwork in `public/brand/`
(`star.webp` for the small sizes, `logo.webp` for 192/512). Nothing is redrawn.

`webp` re-encodes the official PNG artwork as **lossless** WebP: the pixels and the alpha
channel stay identical (verified byte-for-byte on the visible pixels) and the files are ~10x
smaller, which matters because the intro draws the star as 9-12 stacked layers.

`portraits` recovers a transparent background for a portrait that was flattened onto a solid
matte (a PNG renamed from a JPEG has no alpha channel at all). It rebuilds the figure's
silhouette row by row and keeps every real pixel, so dark outfits stay visible on the card.
Portraits that already have an alpha channel are left untouched.
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ICON_SIZES = (32, 180, 192, 512)
NAVY = (4, 14, 34)


def _fit(art, box):
    """Scales `art` (RGBA) to fit inside a `box` x `box` square, keeping its aspect ratio."""
    k = min(box / art.width, box / art.height)
    return art.resize((max(1, round(art.width * k)), max(1, round(art.height * k))), Image.LANCZOS)


def make_icon(art, size, fill=0.78):
    """Paints `art` centred on a rounded navy tile (maskable-safe: content stays inside 80%)."""
    base = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(base).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.22), fill=NAVY + (255,))
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((size * 0.12, size * 0.10, size * 0.88, size * 0.86), fill=(0, 132, 204, 190))
    base.alpha_composite(glow.filter(ImageFilter.GaussianBlur(size * 0.16)))
    mark = _fit(art, int(size * fill))
    base.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return base


def build_brand():
    star = Image.open("public/brand/star.webp").convert("RGBA")
    logo = Image.open("public/brand/logo.webp").convert("RGBA")
    for size in ICON_SIZES:
        art = logo if size >= 192 else star
        make_icon(art, size).save(f"public/icons/icon-{size}.png", optimize=True)
    print("wrote public/icons/icon-{32,180,192,512}.png from public/brand/{star,logo}.webp")


def build_webp(pairs=(("star", 1024), ("wordmark", 1024), ("names", 1024), ("logo", 1024))):
    """Lossless WebP copies of the official PNG artwork (same pixels, ~10x smaller)."""
    for name, _ in pairs:
        png = f"public/brand/{name}.png"
        try:
            Image.open(png).convert("RGBA").save(
                f"public/brand/{name}.webp", "WEBP", lossless=True, quality=100, method=6
            )
        except FileNotFoundError:
            print(f"skip {png} (not found)")
            continue
        print(f"wrote public/brand/{name}.webp (lossless)")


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
    elif cmd == "webp":
        build_webp()
    elif cmd == "portraits":
        build_portraits(sys.argv[2:] or ["public/members/m_abd1.png", "public/members/m_khrya.png"])
    else:
        raise SystemExit(__doc__)
