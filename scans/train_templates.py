"""Learn the digit templates from pages whose number is known.

Source: Pārājika (01-vin-parajika), PDF pages 24–200 = printed pages 2–178 (offset 22,
checked by eye at several points). Needs 01-vin-parajika/_raw/ (extract.py read).
Writes digit_templates.json."""
import collections, json
import glyphs
R = "01-vin-parajika/_raw/t0-%04d.png"
samples = collections.defaultdict(list)
for pdf in range(24, 201):
    n = pdf - 22
    s = str(n)
    c, _ = glyphs.candidates(R % pdf)
    g = c["left" if n % 2 == 0 else "right"]
    if len(g) == len(s):
        for t, d in zip(g, s):
            samples[d].append(t)
json.dump(glyphs.learn(samples), open(glyphs.TEMPLATES, "w"))
print({d: len(v) for d, v in sorted(samples.items())})
