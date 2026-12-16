# Draft 2 (teal pentagon, cream rim) with a note head at the foot of the fork.
import os
from PIL import Image, ImageDraw
from make_icons import CREAM, S, TEAL, WALNUT, dot, here, pentagon, u

image = Image.new('RGB', (S, S), WALNUT)
d = ImageDraw.Draw(image)
pentagon(d, 512, 548, 490, CREAM)
pentagon(d, 512, 548, 440, TEAL)

# Fork: two prongs, a U bend and a stem.
top, bend, gap, width = 250, 510, 180, 76
for x in (512 - gap / 2, 512 + gap / 2):
    d.rectangle([u(x - width / 2), u(top), u(x + width / 2), u(bend)], fill=CREAM)
    dot(d, x, top, width / 2, CREAM)
outer, inner = gap / 2 + width / 2, gap / 2 - width / 2
d.pieslice([u(512 - outer), u(bend - outer), u(512 + outer), u(bend + outer)], 0, 180, fill=CREAM)
d.pieslice([u(512 - inner), u(bend - inner), u(512 + inner), u(bend + inner)], 0, 180, fill=TEAL)
d.rectangle([u(512 - width / 2), u(bend + outer - 10), u(512 + width / 2), u(770)], fill=CREAM)

# Note head: a tilted oval, as written music has it.
head = Image.new('L', (u(320), u(320)), 0)
ImageDraw.Draw(head).ellipse([u(160 - 122), u(160 - 90), u(160 + 122), u(160 + 90)], fill=255)
head = head.rotate(22, resample=Image.BICUBIC)
image.paste(CREAM, (u(512 - 160), u(775 - 160)), head)

image.resize((1024, 1024), Image.LANCZOS).save(os.path.join(here, 'icon-final.png'))
sheet = Image.new('RGB', (820, 640), '#808080')
im = Image.open(os.path.join(here, 'icon-final.png'))
sheet.paste(im.resize((600, 600), Image.LANCZOS), (20, 20))
sheet.paste(im.resize((120, 120), Image.LANCZOS), (660, 20))
sheet.paste(im.resize((58, 58), Image.LANCZOS), (660, 180))
sheet.save(os.path.join(here, 'icon-final-preview.png'))
