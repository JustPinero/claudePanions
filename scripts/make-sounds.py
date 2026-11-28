"""Writes each species' chirp to sounds/<id>.wav: a few sine notes, made here."""
import math, os, struct, sys, wave

RATE = 22050
# (frequency in Hz, seconds) per note; 0 Hz is a rest.
CHIRPS = {
    "snail": [(330, 0.16), (392, 0.22)],
    "cat": [(880, 0.07), (740, 0.18)],
    "duck": [(520, 0.06), (0, 0.03), (520, 0.09)],
    "coqui": [(1480, 0.09), (0, 0.03), (2100, 0.16)],
    "owl": [(294, 0.16), (0, 0.05), (262, 0.22)],
    "crab": [(1200, 0.03), (0, 0.04), (1200, 0.03)],
    "ghost": [(440, 0.12), (587, 0.12), (440, 0.16)],
    "robot": [(988, 0.07), (1319, 0.07), (1568, 0.1)],
    "dog": [(392, 0.09), (523, 0.2)],
}

def note(freq, seconds):
    count = int(RATE * seconds)
    for i in range(count):
        # A short fade at each end keeps the note from clicking.
        edge = min(1.0, i / 200, (count - i) / 400)
        yield 0.0 if freq == 0 else 0.45 * edge * math.sin(2 * math.pi * freq * i / RATE)

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
for name, notes in CHIRPS.items():
    samples = [s for freq, seconds in notes for s in note(freq, seconds)]
    with wave.open(os.path.join(out, f"{name}.wav"), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE)
        f.writeframes(b"".join(struct.pack("<h", int(s * 32767)) for s in samples))
