"""Draws the mod's icon, the cat from its own art, to the path given: a square PNG."""
import sys
from PIL import Image, ImageDraw, ImageFont

SIZE = 1024
ART = [" /\\_/\\ ", "( o.o )", " > ^ < "]
BACK, INK, BLUSH = (27, 31, 46), (242, 166, 90), (235, 111, 146)

font = None
for path in ("/System/Library/Fonts/Menlo.ttc", "/System/Library/Fonts/Monaco.ttf",
             "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"):
    try:
        font = ImageFont.truetype(path, 190, index=1 if path.endswith(".ttc") else 0)
        break
    except OSError:
        continue
if font is None:
    sys.exit("no monospace font found")

image = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)
draw.rounded_rectangle((0, 0, SIZE - 1, SIZE - 1), radius=220, fill=BACK)

cell = draw.textlength("M", font=font)
line = 215
left = (SIZE - cell * len(ART[0])) / 2
top = (SIZE - line * len(ART)) / 2 + 25
for r, row in enumerate(ART):
    for c, char in enumerate(row):
        # The nose is the one touch of another colour.
        draw.text((left + c * cell, top + r * line), char, font=font,
                  fill=BLUSH if (r, char) == (2, "^") else INK)

image.save(sys.argv[1])
