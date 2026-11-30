# -*- coding: utf-8 -*-
"""Google Play 스토어 등록정보용 이미지를 만든다.

결정적인(deterministic) 변환만 여기서 한다 — 리사이즈와 프레임 채우기.
소스 아트(assets/icon.png)와 피처 그래픽은 게임의 캔버스 드로잉 코드로
브라우저에서 렌더한다. 절차는 marketing/googleplay/README.md §3 참고.

글자가 들어가는 컷(스크린샷·피처)은 언어별 폴더(en · ko)에 한 벌씩 있다.
아이콘은 글자가 없어 폴더 루트에 하나다.

사용법:  python tools/gen_play_assets.py
"""
import os
import re
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'marketing', 'googleplay')
ITCH = os.path.join(ROOT, 'marketing', 'itchio')
LANGS = ('en', 'ko')

# Play 는 9:16(0.5625)을 요구하는데 게임 캔버스는 3:5(0.600)다. 1080 폭에 맞추면
# 세로가 1800 이라 1920 프레임에서 위아래 60px 씩 남는다. 실제 기기에서 캔버스
# 밖으로 보이는 색과 같게 채운다 — 게임 중에는 그 방의 천장색(위)과 바닥색(아래)이다
# (main.js setup 의 backdrop). 색은 materials.js 에서 읽어 온다.
FRAME = (1080, 1920)
CANVAS = (1080, 1800)

# (itch 소스, Play 이름, 그 컷의 맵 id — tools/capture/scenes.js 와 짝)
SHOTS = [
    ('itch_s1_aim.png', 'play_s1_aim.png', 'room'),
    ('itch_s3_curve.png', 'play_s2_curve.png', 'room'),
    ('itch_s2_crawl.png', 'play_s3_crawl.png', 'chalk'),
    ('itch_s4_party.png', 'play_s4_party.png', 'room'),
    ('itch_s5_glass.png', 'play_s5_glass.png', 'glass'),
]


def scene_colors():
    """materials.js 에서 맵 id → (천장색, 바닥색). 바닥은 floor[1] — main.js 와 같은 선택."""
    src = open(os.path.join(ROOT, 'game', 'js', 'materials.js'), encoding='utf-8').read()
    out = {}
    pat = re.compile(r"id: '(\w+)'.*?scene: \{ ceil: '(#\w+)'.*?floor: \['#\w+', '(#\w+)'\]", re.S)
    for m in pat.finditer(src):
        out[m.group(1)] = (m.group(2), m.group(3))
    return out


def report(path, note=''):
    im = Image.open(path)
    print('%-34s %-11s %-5s %6.0f KB  %s' % (
        os.path.relpath(path, OUT), '%dx%d' % im.size, im.mode,
        os.path.getsize(path) / 1024, note))


def main():
    os.makedirs(OUT, exist_ok=True)

    # 앱 아이콘 512 — 투명 배경은 흰색으로 채워져 나오므로 불투명 소스를 쓴다.
    src = os.path.join(ROOT, 'assets', 'icon.png')
    if not os.path.exists(src):
        sys.exit('소스 없음: ' + src)
    dst = os.path.join(OUT, 'play_icon_512.png')
    Image.open(src).convert('RGB').resize((512, 512), Image.LANCZOS).save(dst, optimize=True)
    report(dst, '<= 1MB')

    colors = scene_colors()
    for lang in LANGS:
        out_dir = os.path.join(OUT, lang)
        os.makedirs(out_dir, exist_ok=True)

        # 휴대전화 스크린샷 — itch 용 960x1600 을 1080 폭으로 올리고 9:16 프레임에 앉힌다.
        for s, d, map_id in SHOTS:
            if map_id not in colors:
                sys.exit('materials.js 에서 맵 %s 의 scene 색을 못 찾았다' % map_id)
            ceil, floor = colors[map_id]
            p = os.path.join(ITCH, lang, s)
            if not os.path.exists(p):
                sys.exit('소스 없음: ' + p)
            im = Image.open(p).convert('RGB')
            if im.size != (960, 1600):
                sys.exit('%s 크기가 960x1600 이 아니다: %s' % (p, im.size))
            im = im.resize(CANVAS, Image.LANCZOS)
            frame = Image.new('RGB', FRAME, ceil)
            frame.paste(Image.new('RGB', (FRAME[0], FRAME[1] // 2), floor), (0, FRAME[1] // 2))
            frame.paste(im, (0, (FRAME[1] - CANVAS[1]) // 2))
            out = os.path.join(out_dir, d)
            frame.save(out, optimize=True)
            report(out)

        feat = os.path.join(out_dir, 'play_feature_1024x500.png')
        if not os.path.exists(feat):
            sys.exit('피처 그래픽 없음: %s — tools/capture/brand.js 로 렌더해야 한다' % feat)
        # 캔버스가 내보낸 PNG 는 RGBA 다. Play 는 피처 그래픽에 알파를 허용하지 않는다.
        im = Image.open(feat)
        if im.size != (1024, 500):
            sys.exit('피처 그래픽 크기가 1024x500 이 아니다: %s' % (im.size,))
        if im.mode != 'RGB':
            im.convert('RGB').save(feat, optimize=True)
        report(feat, '브라우저 렌더 (README §3)')


if __name__ == '__main__':
    main()
