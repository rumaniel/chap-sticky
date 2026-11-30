# -*- coding: utf-8 -*-
"""tools/capture/.frames/frame_*.png 를 marketing/itchio/itch_play.gif 로 묶는다.

프레임은 tools/capture/gif.js 가 게임 렌더러로 찍는다. 여기서는 팔레트를 하나로
고정하고(프레임마다 다르면 평평한 면이 깜빡인다) 디더링 없이 줄인다 — 면이 평평한
그림이라 디더링은 용량만 키운다.

사용법:  python tools/capture/make_gif.py
"""
import glob
import os
import sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(HERE, '.frames')
OUT = os.path.join(ROOT, 'marketing', 'itchio', 'itch_play.gif')
FRAME_MS = 80
COLORS = 128


def main():
    paths = sorted(glob.glob(os.path.join(SRC, 'frame_*.png')))
    if not paths:
        sys.exit('프레임 없음: ' + SRC)
    frames = [Image.open(p).convert('RGB') for p in paths]
    w, h = frames[0].size

    # 전 구간에서 고르게 뽑은 프레임을 이어 붙여 공용 팔레트를 만든다
    picks = frames[::max(1, len(frames) // 8)]
    strip = Image.new('RGB', (w * len(picks), h))
    for i, im in enumerate(picks):
        strip.paste(im, (i * w, 0))
    pal = strip.quantize(colors=COLORS, method=Image.MEDIANCUT, dither=Image.Dither.NONE)

    out = [im.quantize(palette=pal, dither=Image.Dither.NONE) for im in frames]
    out[0].save(OUT, save_all=True, append_images=out[1:], duration=FRAME_MS, loop=0, optimize=False)
    print('%s  %dx%d  %d frames  %.1fs  %d KB' % (
        os.path.relpath(OUT, ROOT), w, h, len(out), len(out) * FRAME_MS / 1000, os.path.getsize(OUT) // 1024))


if __name__ == '__main__':
    main()
