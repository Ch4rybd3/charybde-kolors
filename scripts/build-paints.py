#!/usr/bin/env python3
"""Build src/data/paints.json from the Arcturus5404/miniature-paints dataset (MIT)
plus hand-added ranges that the dataset lacks (Kaleido ColorWorks).

Usage: python3 scripts/build-paints.py <path-to-miniature-paints/paints> <out.json>
"""
import json, re, sys, os

SRC, OUT = sys.argv[1], sys.argv[2]

BRANDS = {
    'Citadel_Colour': ('citadel', 'Citadel'),
    'Army_Painter': ('armypainter', 'The Army Painter'),
    'AK': ('ak', 'AK Interactive'),
    'Vallejo': ('vallejo', 'Vallejo'),
    'Golden': ('golden', 'Golden'),
    'KimeraKolors': ('kimera', 'Kimera Kolors'),
    'Monument': ('proacryl', 'Pro Acryl (Monument)'),
    'Scale75': ('scale75', 'Scale75'),
    'GreenStuffWorld': ('gsw', 'Green Stuff World'),
    'Reaper': ('reaper', 'Reaper'),
    'P3': ('p3', 'P3 (Privateer Press)'),
    'TurboDork': ('turbodork', 'Turbo Dork'),
}

# Lines dropped: sets of paints already listed individually, or not paint.
SKIP_LINE = re.compile(r'(^Set$|Paint Set|Speedpaint Set$|Undead Set|Underdark Set|Primary Colors Set)', re.I)


def ptype(line, name):
    l, n = line.lower(), name.lower()
    if re.search(r'primer|surface', l + ' ' + n): return 'primer'
    if 'spray' in l: return 'spray'
    if re.search(r'shade|wash|quickshade|\btone\b|dipping', l): return 'wash'
    if re.search(r'contrast|speedpaint|xpress|instant colors', l): return 'contrast'
    if re.search(r'\bink\b|inktensity|intensity ink|candy', l): return 'ink'
    if re.search(r'metal|metallic|liquid gold|alchemy|chameleon', l): return 'metallic'
    if re.search(r'fluor|phosphor', l): return 'fluo'
    if re.search(r'technical|texture|soil works|weathering|fx|effect|glaze|\bdry\b', l): return 'technical'
    if re.search(r'\bwash\b|[a-z]shade$', n): return 'wash'
    if re.search(r'\b(gold|silver|bronze|copper|brass|metallic|chrome|gunmetal|gun metal)\b', n) and not re.search(r'grey|gray|ochre|yellow', n): return 'metallic'
    if re.search(r'steel|iron|mithril|chainmail|leadbelcher|retributor|balthasar|runefang|stormhost|auric|liberator|sycorax|hashut|gehenna|castellax|warplock|fulgurite|canoptek|alloy|pewter|platinum|aluminium|aluminum|plate mail|gunmetal|metal', n) and not re.search(r'oxide|grey|gray|blue|titanium white|drab|legion', n): return 'metallic'
    if re.search(r'fluor|fluo', n): return 'fluo'
    if re.search(r'\bair\b|airbrush|high flow|rapidair', l): return 'air'
    return 'opaque'


def parse(path):
    rows = []
    header = None
    for raw in open(path, encoding='utf-8'):
        if not raw.startswith('|'):
            continue
        cells = [c.strip() for c in raw.strip().strip('|').split('|')]
        if header is None:
            header = cells
            continue
        if set(cells[0]) <= {'-'}:
            continue
        row = dict(zip(header, cells))
        m = re.search(r'#([0-9A-Fa-f]{6})', row.get('Hex', ''))
        if not m:
            continue
        row['hex'] = '#' + m.group(1).upper()
        rows.append(row)
    return rows


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


paints, seen = [], set()
for fname, (bid, bname) in BRANDS.items():
    for r in parse(os.path.join(SRC, fname + '.md')):
        line = r.get('Set', '').strip()
        if SKIP_LINE.search(line):
            continue
        name = r['Name'].strip()
        code = (r.get('Code') or '').strip()
        if code.lower() in ('null', '0', '-'):
            code = ''
        line_clean = line.replace('Monument ', '').replace('Kimera Kolors ', '').replace('  ', ' ')
        pid = f'{bid}:{slug(line_clean)}:{slug(code or name)}'
        if pid in seen:
            pid += '-' + slug(name)
        if pid in seen:
            continue
        seen.add(pid)
        p = {'id': pid, 'b': bid, 'l': line_clean, 'n': name, 'h': r['hex'], 't': ptype(line, name)}
        if code: p['c'] = code
        if 'discontinued' in line.lower(): p['x'] = 1
        paints.append(p)

# Kaleido ColorWorks (Gaahleri) — primary series. Names/codes from gaahleri.com;
# hex values are visual estimates (flag a=1), to be calibrated in the app.
KALEIDO = [
    ('K001', 'White', '#F4F4F1'), ('K002', 'Black', '#1B1B1D'), ('K003', 'Red', '#C8102E'),
    ('K004', 'Orange', '#F2701E'), ('K005', 'Yellow', '#F7D117'), ('K006', 'Green', '#1E8A3C'),
    ('K007', 'Blue', '#1F4FA8'), ('K008', 'Purple', '#5B2C83'), ('K009', 'Off White', '#E9E4D6'),
    ('K010', 'Gray', '#8A8D8F'), ('K011', 'Shine Red', '#E2232B'), ('K012', 'Orange Yellow', '#F9A51A'),
    ('K013', 'Emerald Green', '#00936E'), ('K014', 'Cobalt Blue', '#0047AB'), ('K015', 'Violet', '#7B3FA0'),
    ('K016', 'Pink', '#F28AB2'), ('K017', 'Russet', '#80461B'), ('K018', 'Brown', '#5C3A21'),
    ('K019', 'Salmon Pink', '#F4A28C'), ('K020', 'Cream Yellow', '#F3E5AB'), ('K021', 'Lime Green', '#9BCB3B'),
    ('K022', 'Dark Green', '#24462F'), ('K023', 'Sky Blue', '#73B7E6'), ('K024', 'Blue Gray', '#66788A'),
    ('K025', 'Purple Red', '#8E1F4F'), ('K026', 'Magenta', '#C8247D'), ('K027', 'Ocher', '#C68A2B'),
    ('K028', 'Ivory', '#F1EBD8'), ('K029', 'Yellow Green', '#B8C934'), ('K030', 'Teal', '#00827F'),
    ('K031', 'Ultramarine', '#2A3DA8'), ('K032', 'Cobalt Violet', '#8D4FA3'), ('K033', 'Flesh', '#E8B496'),
]
for code, name, hx in KALEIDO:
    paints.append({'id': f'kaleido:colorworks:{code.lower()}', 'b': 'kaleido', 'l': 'ColorWorks RapidAir',
                   'n': name, 'c': code, 'h': hx, 't': 'opaque', 'a': 1})

brands = {bid: bname for bid, bname in BRANDS.values()}
brands['kaleido'] = 'Kaleido ColorWorks'
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({'brands': brands, 'paints': paints}, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)

from collections import Counter
print(len(paints), 'paints')
print(Counter(p['b'] for p in paints))
print(Counter(p['t'] for p in paints))
