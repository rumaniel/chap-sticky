# -*- coding: utf-8 -*-
"""tools/capture/.frames/trailer_<lang>/ 의 프레임과 소리를 mp4 로 묶는다.

재료는 tools/capture/trailer.js 가 게임 렌더러와 게임 신스로 만든다. 여기서는 ffmpeg 로
H.264 + AAC 인코딩만 한다. 영상 길이는 소리 길이에 맞춘다(-shortest) — 소리는 프레임 수에
정확히 맞춰 렌더되므로, 이전에 더 길게 찍은 프레임이 폴더에 남아 있어도 잘려 나간다.

사용법:  python tools/capture/make_trailer.py [lang] [꼬리표]     (기본 en, 꼬리표 없음)
출력  :  marketing/trailer/<lang>/trailer_1080x1920[_꼬리표].mp4   (커밋하지 않는다 — .gitignore)
"""
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
FPS = 30


def main():
    lang = sys.argv[1] if len(sys.argv) > 1 else 'en'
    src = os.path.join(HERE, '.frames', 'trailer_' + lang)
    wav = os.path.join(src, 'trailer.wav')
    if not os.path.exists(os.path.join(src, 'tframe_0000.jpg')):
        sys.exit('프레임 없음: ' + src)
    if not shutil.which('ffmpeg'):
        sys.exit('ffmpeg 가 PATH 에 없다')
    out_dir = os.path.join(ROOT, 'marketing', 'trailer', lang)
    os.makedirs(out_dir, exist_ok=True)
    # 둘째 인자는 파일 이름 꼬리표 (음악 A·B 판을 나란히 둘 때)
    tail = '_' + sys.argv[2] if len(sys.argv) > 2 else ''
    dst = os.path.join(out_dir, 'trailer_1080x1920%s.mp4' % tail)

    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS),
           '-i', os.path.join(src, 'tframe_%04d.jpg')]
    if os.path.exists(wav):
        # 게임 소리는 잔잔한 배경음 위에 효과음이 튀는 구성이라 평균이 낮다. 영상 플랫폼
        # 기준(-16 LUFS 근처)으로 올리고 최대치는 -1.5dB 아래로 누른다.
        cmd += ['-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000',
                '-c:a', 'aac', '-b:a', '192k', '-shortest']
    else:
        print('trailer.wav 없음 — 무음으로 만든다')
    # yuv420p + faststart: YouTube·브라우저·폰 어디서나 바로 재생되는 조합
    cmd += ['-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
            '-movflags', '+faststart', dst]
    subprocess.run(cmd, check=True)
    print('%s  %.1f MB' % (os.path.relpath(dst, ROOT), os.path.getsize(dst) / 1e6))


if __name__ == '__main__':
    main()
