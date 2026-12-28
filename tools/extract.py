"""Extract selected isolated poses from the supplied RGBA atlas."""
import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageFilter
root = Path(__file__).resolve().parents[1]
out = root / 'public' / 'shiba'
sheet = np.asarray(Image.open(root / '柴犬动画精灵图集.png'))
assert sheet.shape == (1297, 1213, 4)
_, labels, stats, _ = cv2.connectedComponentsWithStats((sheet[:, :, 3] >= 173).astype('uint8'))
poses = {
    'idle': [(173,50,1), (247,52,1,-6)],
    'blink': [(833,670,1.10,-7)],
    'look': [(700,688,1.11), (163,680,1.11,-2), (276,678,1.11,-2), (492,680,1.11), (378,680,1.1,-6)],
    'wag': [(173,766,1.18), (280,766,1.18), (389,764,1.18), (500,764,1.18)],
    'happy': [(635,580,1.08), (750,590,1.09)],
    'play': [(167,853,1.16), (262,851,1.16), (378,842,1.16,-3)],
    'walk': [(263,160,1.08), (378,161,1.08), (495,165,1.08), (630,161,1.08), (772,168,1.08)],
    'run': [(165,264,1.1), (266,263,1.1), (390,258,1.1), (506,258,1.1), (652,258,1.1), (782,250,1.1)],
    'jump': [(280,360,1.1), (390,350,1.1), (520,347,1.1), (650,350,1.1), (780,358,1.1)],
    'lie': [(163,425,1.1), (275,426,1.1), (388,428,1.1), (505,430,1.1)],
    'sleep': [(830,514,1.18), (634,509,1.17)],
    'rise': [(173,595,1.15), (271,581,1.14), (405,594,1.12), (518,598,1.1)],
    'eat': [(175,927,1), (301,926,1), (406,922,1), (507,924,1), (624,922,1), (742,925,1), (949,929,1)],
}
items = {
    'bowls/food-bowl': (165, 1218), 'bowls/water-bowl': (247, 1217),
    'toys/bone': (316, 1215), 'toys/ball': (363, 1219),
    'toys/rope': (414, 1233), 'toys/frisbee': (531, 1221),
    'toys/teddy': (604, 1227), 'furniture/bed': (685, 1230),
    'furniture/sign': (778, 1227), 'furniture/plant': (843, 1224),
    'furniture/doghouse': (907, 1237), 'furniture/fence': (970, 1234),
    'furniture/tree': (1038, 1222),
}

# The two close-ups include a painted bowl. Trace the muzzle and paws
# in cropped frame coordinates so the scene can supply the bowl instead.
bowl_masks = {
    'eat/1': [(42,38),(46,37),(51,39),(65,39),(72,37),(74,33),(81,32),
              (81,51),(39,51),(39,47),(44,45),(44,41)],
    'eat/2': [(8,41),(13,40),(16,41),(15,44),(22,45),(31,46),(39,44),
              (38,41),(41,40),(44,42),(46,48),(52,50),(52,58),(8,58)],
}

seen = set()


def extract(name, sx, sy, folder):
    label = labels[sy, sx]
    x, y, w, h, area = map(int, stats[label])
    assert label and label not in seen and 600 < area < 7800, (name, area)
    seen.add(label)
    box = np.s_[y-2:y+h+2, x-2:x+w+2]
    pixels = sheet[box].copy()
    edge = cv2.dilate((labels[box] == label).astype('uint8'), np.ones((3,3),'uint8'))
    if name in bowl_masks:
        cv2.fillPoly(edge, [np.array(bowl_masks[name], dtype=np.int32)], 0)
    alpha = pixels[:,:,3].astype(float)
    pixels[:,:,3] = np.clip((alpha-62)*255/182, 0, 255) * edge
    pixels[pixels[:,:,3] == 0] = 0
    pixels[:,:,:3] = np.asarray(Image.fromarray(pixels[:,:,:3]).filter(
        ImageFilter.UnsharpMask(radius=0.75, percent=100, threshold=3)))
    path = folder / f'{name}.png'
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(pixels).save(path, optimize=True)
    return w+4, h+4


frames = {}
for action, points in poses.items():
    for index, (sx, sy, _source_scale, *adjust) in enumerate(points):
        name = f'{action}/{index}'
        width, height = extract(name, sx, sy, out)
        frames[name] = dict(x=width/2 + sum(adjust), y=height-2, scale=1)
# The three retouched standing poses share one ground anchor.
for pose in ('ready', 'bite', 'chew'):
    name = f'eat/{pose}'
    assert Image.open(out / f'{name}.png').size == (124, 84)
    frames[name] = dict(x=49, y=80, scale=1)
(out / 'frames.json').write_text(json.dumps(frames, indent=2) + chr(10))
for name, (x, y) in items.items():
    extract(name, x, y, root / 'public' / 'items')
print(f'Extracted {len(frames)} poses and {len(items)} shared items at native pixel size')
