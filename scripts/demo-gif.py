"""Draws the frames scripts/demo.ts prints into a GIF: bun scripts/demo.ts | python3 scripts/demo-gif.py docs/demo.gif"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

frames = json.load(sys.stdin)
font = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", 22)
symbols = ImageFont.truetype("/System/Library/Fonts/Apple Symbols.ttf", 24)
cw, ch = font.getlength("M"), 30
cols = max(sum(len(text) for text, _ in row) for frame in frames for row in frame) + 4
lines = max(len(frame) for frame in frames) + 1
images = []
for frame in frames:
    image = Image.new("RGB", (int(cols * cw), lines * ch), "#1e1e1e")
    draw = ImageDraw.Draw(image)
    for y, row in enumerate(frame):
        x = 2
        for text, color in row:
            for char in text:
                # Menlo has no notes; a symbol font draws those, and a star stands for the sparkle.
                char = "*" if char == "✦" else char
                draw.text((x * cw, y * ch + 10), char, font=symbols if char in "♪♫♥" else font, fill=color)
                x += 1
    images.append(image.quantize(colors=32))
images[0].save(sys.argv[1], save_all=True, append_images=images[1:], duration=170, loop=0, optimize=True)
