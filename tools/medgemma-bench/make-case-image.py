"""Regenerates case.png. The pattern is synthetic on purpose: this benchmark tests whether the model
runs and answers in the expected shape on a machine, not whether it reads radiographs well."""
from PIL import Image, ImageDraw

W, H = 768, 768
img = Image.new('L', (W, H), 12)
d = ImageDraw.Draw(img)
for side in (-1, 1):
    cx = W // 2 + side * 150
    for i in range(9):
        y = 180 + i * 52
        d.arc([cx - 150, y - 70, cx + 150, y + 70], start=200 if side < 0 else 340, end=340 if side < 0 else 480, fill=150, width=6)
    d.ellipse([cx - 140, 150, cx + 140, 600], outline=90, width=4)
d.rectangle([W // 2 - 55, 90, W // 2 + 55, 640], fill=70)
d.ellipse([W // 2 - 70, 40, W // 2 + 70, 150], fill=95)
d.rectangle([0, 0, W - 1, H - 1], outline=255, width=3)
d.text((18, H - 28), 'SYNTHETIC PATTERN - not a radiograph', fill=255)
img.save('case.png')
