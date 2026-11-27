#!/usr/bin/env python3
"""Does every film on krovvi.com end where its end picture stands? (27 November 2026)
When a film ends the page shows <name>-end.webp over it. If the film's last frame is not that picture, something is
seen to jump or to change by a fade that the app itself animates (found on `flame`: in three colours the film was cut
before the streak's flame lights, and nothing noticed).
    ends-check.py [colour ...]          default: every colour in shots.json
For each film: the largest difference of any 24 x 24 point block between the film's last frame and the end picture
(0 = the same, 255 = black against white), and where that block is, in points. Over 12 is named."""
import json
import os
import subprocess
import sys

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'app')
W, H = 201, 437          # half points: enough to see a chip change, small enough to be quick
B = 12                   # a block of 12 x 12 of these = 24 x 24 points
# a film whose end picture is rightly another moment than its last frame
EXPECTED = {'voice': 'the film ends while the note plays, the end picture is the note after it has finished'}


def gray(args):
    raw = subprocess.run(['ffmpeg', '-v', 'error', *args, '-frames:v', '1', '-vf', f'scale={W}:{H}:flags=area,format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
    return raw if len(raw) == W * H else None


shots = json.load(open(f'{SITE}/shots.json'))
themes = sys.argv[1:] or list(shots['themes'])
bad = 0
for th in themes:
    films = shots['themes'][th].get('films', {})
    row = []
    for name in sorted(films):
        film, end = f'{SITE}/{th}/{name}.mp4', f'{SITE}/{th}/{name}-end.webp'
        if not os.path.exists(end):
            row.append(f'{name}: no end picture')
            continue
        a = gray(['-sseof', '-0.08', '-i', film])
        b = gray(['-i', end])
        if a is None or b is None:
            row.append(f'{name}: could not read')
            bad += 1
            continue
        worst, where = 0, (0, 0)
        for by in range(0, H - B + 1, B):
            for bx in range(0, W - B + 1, B):
                d = 0
                for y in range(by, by + B):
                    o = y * W
                    d += sum(abs(a[o + x] - b[o + x]) for x in range(bx, bx + B))
                d /= B * B
                if d > worst:
                    worst, where = d, (bx * 2, by * 2)
        expected = name in EXPECTED and worst > 12
        mark = '  (expected: ' + EXPECTED[name] + ')' if expected else '  <-- DIFFERS' if worst > 12 else ''
        if worst > 12 and not expected:
            bad += 1
        row.append(f'{name} {worst:.0f} at ({where[0]},{where[1]}){mark}')
    print(f'{th}:')
    for r in row:
        print('   ' + r)
print(f'{bad} film(s) end away from their end picture' if bad else 'every film ends on its end picture')
