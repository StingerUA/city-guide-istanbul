#!/usr/bin/env python3
"""Prepares the pictures of a sight for the weather page (see lib/landmarks.ts).

  python3 scripts/landmark-pictures.py galata ~/Downloads/galata

The folder holds five pictures from the same camera, 21:9, named so that the time of day is in the
file name: dawn, morning, noon, evening, night. Needs Pillow, numpy and scipy.
Writes <phase>-1440.webp, <phase>-720.webp and sky-mask.png (alpha 255 = sky) and says which part
of the picture the sight takes, for `phone` in lib/landmarks.ts.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

PHASES = ('dawn', 'morning', 'noon', 'evening', 'night')
W, H = 1440, 617


def fitted(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    want = W / H
    if w / h > want:                      # too wide: cut the left side, the sight stands on the right
        im = im.crop((w - round(h * want), 0, w, h))
    elif w / h < want:                    # too tall: cut the sky
        im = im.crop((0, h - round(w / want), w, h))
    return im.resize((W, H), Image.LANCZOS)


def sky_of(im):
    """The even area that hangs from the top edge: a pixel is sky while it stays close to a smooth sky surface."""
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(.8))).astype(np.float32)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = x / W, y / H
    basis = np.stack([np.ones_like(x), x, y, x * y, x * x, y * y, y ** 3, x * y * y], -1)
    known = np.zeros((H, W), bool)
    known[:int(H * .12)] = True
    known[:int(H * .55), :int(W * .3)] = True
    for limit in (26, 22, 18, 18):
        pick = np.flatnonzero(known)[::23]
        b = basis.reshape(-1, basis.shape[-1])
        fit, *_ = np.linalg.lstsq(b[pick], a.reshape(-1, 3)[pick], rcond=None)
        near = np.abs(a - (b @ fit).reshape(H, W, 3)).max(-1) < limit
        label, _ = ndimage.label(near)
        top = np.unique(label[0])
        known = np.isin(label, top[top > 0])
    known = ndimage.binary_fill_holes(ndimage.binary_opening(known, iterations=1) | known)
    return known


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    name, folder = sys.argv[1], Path(sys.argv[2])
    out = Path('public/images/landmarks') / name
    files = {}
    for p in PHASES:
        found = [f for f in sorted(folder.iterdir()) if p in f.stem.lower() and f.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp')]
        if len(found) != 1:
            sys.exit(f'{p}: expected one picture, found {len(found)}')
        files[p] = fitted(found[0])
    out.mkdir(parents=True, exist_ok=True)
    for p, im in files.items():
        im.save(out / f'{p}-1440.webp', quality=84, method=6)
        im.resize((720, 309), Image.LANCZOS).save(out / f'{p}-720.webp', quality=82, method=6)
    # Noon has the clearest edge between a blue sky and the stone.
    sky = sky_of(files['noon'])
    alpha = Image.fromarray((sky * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.7)).resize((960, 411), Image.LANCZOS)
    mask = Image.new('RGBA', alpha.size, (255, 255, 255, 0))
    mask.putalpha(alpha)
    mask.save(out / 'sky-mask.png')
    solid = ~sky[:int(H * .62)]
    cols = np.flatnonzero(solid.sum(0) > 4)
    rows = np.flatnonzero(solid.sum(1) > 2)
    print(f'{name}: sky {sky.mean():.0%} of the picture, the sight stands from {cols.min() / W:.2f} to {cols.max() / W:.2f}, its top at {rows.min() / H:.2f}')
    print(f'phone:[{max(0, cols.min() / W - .07):.2f},{min(1, cols.max() / W + .05):.2f}]')


if __name__ == '__main__':
    main()
