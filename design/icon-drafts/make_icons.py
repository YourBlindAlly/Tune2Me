import math, os
from PIL import Image, ImageDraw

S = 4096  # drawn large, then shrunk for smooth edges
WALNUT, CREAM, ORANGE, TEAL = '#1E140F', '#F3E6CC', '#B3470F', '#14736F'
here = os.path.dirname(os.path.abspath(__file__))

def u(v):  # units of a 1024 icon
    return int(v * S / 1024)

def pentagon(d, cx, cy, r, fill):
    d.polygon([(u(cx + r * math.sin(math.radians(72 * i))), u(cy - r * math.cos(math.radians(72 * i)))) for i in range(5)], fill=fill)

def dot(d, cx, cy, r, fill):
    d.ellipse([u(cx - r), u(cy - r), u(cx + r), u(cy + r)], fill=fill)

def fork(d, cx, top, color, gap=170, width=64, prong=300, stem=170):
    left, right = cx - gap / 2, cx + gap / 2
    bend = top + prong
    for x in (left, right):
        d.rectangle([u(x - width / 2), u(top), u(x + width / 2), u(bend)], fill=color)
        dot(d, x, top, width / 2, color)
    outer = gap / 2 + width / 2
    d.pieslice([u(cx - outer), u(bend - outer), u(cx + outer), u(bend + outer)], 0, 180, fill=color)
    inner = gap / 2 - width / 2
    hole = d._image.getpixel((u(cx), u(top + 20)))
    d.pieslice([u(cx - inner), u(bend - inner), u(cx + inner), u(bend + inner)], 0, 180, fill=hole)
    end = bend + outer + stem
    d.rectangle([u(cx - width / 2), u(bend + outer - 10), u(cx + width / 2), u(end)], fill=color)
    dot(d, cx, end, width * 0.75, color)

def arcs(d, cx, cy, color):
    for r in (175, 245):
        for start in (-32, 148):
            d.arc([u(cx - r), u(cy - r), u(cx + r), u(cy + r)], start, start + 64, fill=color, width=u(34))

def save(name, draw):
    image = Image.new('RGB', (S, S), WALNUT)
    d = ImageDraw.Draw(image)
    draw(d)
    image.resize((1024, 1024), Image.LANCZOS).save(os.path.join(here, name))

def one(d):
    pentagon(d, 512, 548, 480, ORANGE)
    fork(d, 512, 250, CREAM)

def two(d):
    pentagon(d, 512, 548, 490, CREAM)
    pentagon(d, 512, 548, 440, TEAL)
    fork(d, 512, 260, CREAM, gap=180, width=72, prong=290, stem=160)

def three(d):
    pentagon(d, 512, 548, 500, ORANGE)
    fork(d, 512, 270, CREAM, gap=130, width=54, prong=280, stem=160)
    arcs(d, 512, 420, CREAM)

save('icon-1-orange.png', one)
save('icon-2-teal-cream-rim.png', two)
save('icon-3-sound-waves.png', three)

sheet = Image.new('RGB', (1800, 800), '#808080')
for i, name in enumerate(['icon-1-orange.png', 'icon-2-teal-cream-rim.png', 'icon-3-sound-waves.png']):
    im = Image.open(os.path.join(here, name))
    sheet.paste(im.resize((560, 560), Image.LANCZOS), (30 + i * 590, 30))
    sheet.paste(im.resize((120, 120), Image.LANCZOS), (250 + i * 590, 640))
    ImageDraw.Draw(sheet).text((40 + i * 590, 600), str(i + 1), fill='black')
sheet.save(os.path.join(here, 'compare.png'))
