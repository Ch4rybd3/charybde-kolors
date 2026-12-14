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


# ── Golden SoFlat: the 20 colours added in 2023 (codes/names from Golden's
# catalogue via retailers); hex values are estimates (a=1).
SOFLAT_NEW = [
    ('6535', 'Medium Orange', '#F0782A'), ('6540', 'Light Orange', '#F7A35C'), ('6560', 'Quinacridone Red', '#B8203F'),
    ('6575', 'Light Magenta', '#E58FC0'), ('6580', 'Crimson', '#9E1B32'), ('6585', 'Quinacridone Magenta', '#8E2350'),
    ('6590', 'Light Violet', '#B49ACB'), ('6615', 'Light Ultramarine Blue', '#8FA2D8'), ('6725', 'Cobalt Blue', '#1F4CA3'),
    ('6625', 'Light Phthalo Blue', '#7FB3DB'), ('6635', 'Medium Phthalo Blue', '#2268A8'), ('6655', 'Light Phthalo Green', '#7CC6B0'),
    ('6670', 'Light Green Yellow', '#D4E07A'), ('6680', 'Olive', '#6E6B2F'), ('6685', 'Titan Green Pale', '#C6D8B4'),
    ('6690', 'Titan Buff', '#E3D6BC'), ('6710', 'Titan Mars Pale', '#E4C2A6'), ('6715', 'Titan Violet Pale', '#C9BFD4'),
    ('6760', 'Neutral Gray 5', '#777777'), ('6765', 'Neutral Gray 8', '#C4C4C4'),
]
for code, name, hx in SOFLAT_NEW:
    paints.append({'id': f'golden:soflat-matte-acrylic-colors:{code}', 'b': 'golden', 'l': 'SoFlat Matte Acrylic Colors',
                   'n': name, 'c': code, 'h': hx, 't': 'fluo' if 'Fluorescent' in name else 'opaque', 'a': 1})

# ── AK Quick Gen (contrast-type range, 2025). Codes/names from AK's dossier;
# hex = estimated mid-tone over white primer (a=1).
QUICKGEN = [
 ('AK17001','Space Magenta','#A2246E'),('AK17002','Pink Flesh','#D98A86'),('AK17003','Purple Flesh','#9B6A86'),('AK17004','Lavender','#9A86C2'),
 ('AK17005','Necromancer Purple','#5B2E6E'),('AK17006','Demon Purple','#6E2450'),('AK17007','Dirty Yellow','#B89A3A'),('AK17008','Bile Yellow','#C2B23A'),
 ('AK17009','Warm Orange','#E07A2A'),('AK17010','Warm Yellow','#E8B42E'),('AK17011','Space Yellow','#F0C52A'),('AK17012','Solar Yellow','#F5D640'),
 ('AK17013','Plague Yellow','#C9B860'),('AK17014','Light Yellow','#F4E27A'),('AK17015','Jade Green','#2F9A78'),('AK17016','Spectral Green','#6CC2A4'),
 ('AK17017','Space Green','#2C7A3A'),('AK17018','Vivid Green','#3FA83C'),('AK17019','Space Dark Green','#1E4A2C'),('AK17020','Leaf Green','#5C8E34'),
 ('AK17021','Forest Green','#2E5A34'),('AK17022','Rotten Green','#7A8A3A'),('AK17023','Orc Flesh','#5E8A3A'),('AK17024','Ice Blue','#8CC2E0'),
 ('AK17025','Night Blue','#1E2E5A'),('AK17026','Power Blue','#2A5AB4'),('AK17027','Ultramarine Blue','#24409A'),('AK17028','Spectral Blue','#5AA0D0'),
 ('AK17029','Turquoise Blue','#1E8AA8'),('AK17030','Turquoise Green','#1E9A8E'),('AK17031','Crimson Red','#A01E32'),('AK17032','Dwarf Flesh','#C27A5A'),
 ('AK17033','Orange','#E86A22'),('AK17034','Space Red','#C0242A'),('AK17035','Reddish Orange','#D8482A'),('AK17036','Vivid Flesh','#E0966E'),
 ('AK17037','Infernal Red','#8E1A22'),('AK17038','Night Blood','#5A121E'),('AK17039','Light Grey Shadow','#B4B8BC'),('AK17040','Grey Shadow','#7E8488'),
 ('AK17041','Winter Grey','#9CA6AE'),('AK17042','Bluish Grey','#6E7E8E'),('AK17043','White Shadow','#D2D4D2'),('AK17044','Strong Grey','#5A5E60'),
 ('AK17045','Space Grey','#46505A'),('AK17046','Dirty Grey','#7A7462'),('AK17047','Brown Black','#3A2C24'),('AK17048','Dark Leather','#5A3622'),
 ('AK17049','Black','#22232A'),('AK17050','Soft Black','#3A3C40'),('AK17051','Blue Black','#24283A'),('AK17052','Night Black','#2A2A32'),
 ('AK17053','Leather','#8A5A34'),('AK17054','Orange Brown','#A8622E'),('AK17055','Putrid White','#D8D2B0'),('AK17056','Reddish Flesh','#C27264'),
 ('AK17057','Human Flesh','#D49A78'),('AK17058','Bone Brown','#A88E62'),('AK17059','Camel Brown','#B08450'),('AK17060','Light Leather','#B88A5E'),
 ('AK17061','Dark Flesh','#8A5038'),('AK17062','Wood','#7A5634'),('AK17063','Desert Yellow','#C8A868'),('AK17064','Vampire Flesh','#C8B8B8'),
 ('AK17065','Gold','#B8922E'),('AK17066','Copper','#A8643A'),('AK17067','Dark Steel','#5A5E64'),('AK17068','Old Gold','#8E7432'),
 ('AK17069','Bronze','#8A6234'),('AK17070','Cold Steel','#8E969E'),
 ('AK17071','German Grey','#4A5054'),('AK17072','Field Grey','#5E6450'),('AK17073','DAK Green','#6A6A4A'),('AK17074','US Olive Uniform','#5E5A3A'),
 ('AK17075','Ochre Green','#8A7E4A'),('AK17076','British Uniform','#7A6A44'),('AK17077','Russian Uniform','#6E6A48'),('AK17078','Russian Blue','#3E4A6A'),
 ('AK17079','Desert Sand','#C2A876'),
]
for code, name, hx in QUICKGEN:
    n = int(code[2:])
    t = 'metallic' if 17065 <= n <= 17070 else 'contrast'
    paints.append({'id': f'ak:quick-gen:{code.lower()}', 'b': 'ak', 'l': 'Quick Gen', 'n': name, 'c': code, 'h': hx, 't': t, 'a': 1})

# AK11073 Purple (in the NMM Gold set) is missing from the source dataset.
paints.append({'id': 'ak:standard-3rd-gen:ak11073', 'b': 'ak', 'l': 'Standard (3rd Gen)', 'n': 'Purple', 'c': 'AK11073', 'h': '#5A2E6A', 't': 'opaque', 'a': 1})

# ── Pigment hazards (artist ranges only: on hobby paints "Cadmium Red" is a
# colour name, not a pigment). Golden marks cadmium colours "do not spray";
# cobalt, nickel, chromium compounds are on its Prop 65 list.
def hazard(p):
    if p['b'] != 'golden':
        return None
    n = p['n'].lower()
    if ' hue' in n or n.endswith('hue'):
        return None
    if 'cadmium' in n: return 'cd'
    if 'cobalt' in n or 'cerulean' in n: return 'co'
    if 'nickel' in n: return 'ni'
    if 'manganese' in n: return 'mn'
    if 'chrom' in n: return 'cr'
    if 'lead' in n or 'flake white' in n or 'naples yellow' == n: return 'pb'
    return None
for p in paints:
    hz = hazard(p)
    if hz: p['z'] = hz

# ── Sets (manufacturer packs). Contents from manufacturer / retailer listings.
SETS = [
  ('golden', 'soflat-pop', 'SoFlat Pop Set', '974-0', 'SoFlat Matte Acrylic Colors',
   ['6505', '6550', '6610', '6660', '6745', '6755']),
  ('golden', 'soflat-zing', 'SoFlat Zing Set', '975-0', 'SoFlat Matte Acrylic Colors',
   ['6510', '6530', '6570', '6595', '6645', '6675']),
  ('ak', 'ak11600', 'Orcs & Green Creatures', 'AK11600', '3rd Gen', ['AK11133', 'AK11146', 'AK11142', 'AK11141', 'AK11147', 'AK11139']),
  ('ak', 'ak11601', 'NMM — Non Metallic Metal Steel', 'AK11601', '3rd Gen', ['AK11001', 'AK11029', 'AK11006', 'AK11019', 'AK11167', 'AK11173']),
  ('ak', 'ak11602', 'Night Creatures Flesh Tones', 'AK11602', '3rd Gen', ['AK11002', 'AK11026', 'AK11057', 'AK11067', 'AK11074', 'AK11095']),
  ('ak', 'ak11603', 'Human Flesh Tones', 'AK11603', '3rd Gen', ['AK11064', 'AK11055', 'AK11052', 'AK11098', 'AK11075', 'AK11096']),
  ('ak', 'ak11604', 'Inferno & Red Creatures', 'AK11604', '3rd Gen', ['AK11092', 'AK11088', 'AK11085', 'AK11077', 'AK11042', 'AK11097']),
  ('ak', 'ak11605', 'Rust & Abandoned', 'AK11605', '3rd Gen', ['AK11101', 'AK11103', 'AK11105', 'AK11107', 'AK11108', 'AK11113']),
  ('ak', 'ak11606', 'NMM — Non Metallic Metal Gold', 'AK11606', '3rd Gen', ['AK11004', 'AK11035', 'AK11036', 'AK11040', 'AK11073', 'AK11108']),
  ('ak', 'ak11607', 'Pastel Colors', 'AK11607', '3rd Gen', ['AK11037', 'AK11059', 'AK11069', 'AK11076', 'AK11131', 'AK11168']),
  ('ak', 'ak11608', 'Metallics', 'AK11608', '3rd Gen', ['AK11192', 'AK11194', 'AK11197', 'AK11209', 'AK11210', 'AK11212']),
  ('ak', 'ak11621', 'Flesh & Skin Colors (Figures)', 'AK11621', '3rd Gen', ['AK11405', 'AK11404', 'AK11401', 'AK11402', 'AK11403', 'AK11406']),
  ('ak', 'ak1077', 'Wargame — NMM Gold', 'AK1077', '3rd Gen', ['AK11098', 'AK11127', 'AK11042', 'AK11004']),
  ('ak', 'ak17501', 'German Uniforms', 'AK17501', 'Quick Gen', ['AK17071', 'AK17072', 'AK17049']),
  ('ak', 'ak17502', 'DAK Uniforms', 'AK17502', 'Quick Gen', ['AK17073', 'AK17079', 'AK17053']),
  ('ak', 'ak17503', 'British Uniforms', 'AK17503', 'Quick Gen', ['AK17076', 'AK17079', 'AK17059']),
  ('ak', 'ak17504', 'Soviet Uniforms', 'AK17504', 'Quick Gen', ['AK17077', 'AK17078', 'AK17047']),
  ('ak', 'ak17505', 'US Uniforms', 'AK17505', 'Quick Gen', ['AK17074', 'AK17075', 'AK17048']),
  ('ak', 'ak17506', 'Human Flesh', 'AK17506', 'Quick Gen', ['AK17002', 'AK17056', 'AK17057', 'AK17061']),
  ('ak', 'ak17507', 'Green Skins', 'AK17507', 'Quick Gen', ['AK17022', 'AK17023', 'AK17067', 'AK17053']),
  ('ak', 'ak17508', 'Zombies', 'AK17508', 'Quick Gen', ['AK17003', 'AK17005', 'AK17055', 'AK17064']),
  ('ak', 'ak17509', 'Demons', 'AK17509', 'Quick Gen', ['AK17006', 'AK17033', 'AK17037', 'AK17051']),
  ('ak', 'ak17510', 'Dwarfs', 'AK17510', 'Quick Gen', ['AK17029', 'AK17032', 'AK17040', 'AK17048']),
  ('ak', 'ak17511', 'Skeletons', 'AK17511', 'Quick Gen', ['AK17043', 'AK17047', 'AK17058', 'AK17060']),
  ('ak', 'ak17512', 'Elves', 'AK17512', 'Quick Gen', ['AK17014', 'AK17030', 'AK17036', 'AK17039']),
  ('ak', 'ak17513', 'Forest & Jungle', 'AK17513', 'Quick Gen', ['AK17021', 'AK17020', 'AK17062']),
  ('ak', 'ak17514', 'Desert', 'AK17514', 'Quick Gen', ['AK17054', 'AK17059', 'AK17063']),
  ('ak', 'ak17515', 'Dark Soldiers', 'AK17515', 'Quick Gen', ['AK17049', 'AK17038', 'AK17050', 'AK17067']),
  ('ak', 'ak17516', 'Blue Soldiers', 'AK17516', 'Quick Gen', ['AK17026', 'AK17027', 'AK17034', 'AK17065']),
  ('ak', 'ak17517', 'Green Soldiers', 'AK17517', 'Quick Gen', ['AK17017', 'AK17052', 'AK17067', 'AK17068']),
  ('ak', 'ak17518', 'Red Soldiers', 'AK17518', 'Quick Gen', ['AK17037', 'AK17049', 'AK17067', 'AK17069']),
  ('ak', 'ak17519', 'Yellow Soldiers', 'AK17519', 'Quick Gen', ['AK17011', 'AK17034', 'AK17046', 'AK17049']),
  ('ak', 'ak17520', 'Creatures & Witches', 'AK17520', 'Quick Gen', ['AK17001', 'AK17029', 'AK17043', 'AK17062']),
  ('ak', 'ak17521', 'Rocks', 'AK17521', 'Quick Gen', ['AK17044', 'AK17045', 'AK17047']),
  ('ak', 'ak17522', 'Metallics', 'AK17522', 'Quick Gen', ['AK17065', 'AK17066', 'AK17067', 'AK17068', 'AK17069', 'AK17070']),
  ('ak', 'ak17523', 'Purple Soldiers', 'AK17523', 'Quick Gen', ['AK17005', 'AK17002', 'AK17017', 'AK17049']),
]
by_code = {}
for p in paints:
    if p.get('c'):
        by_code.setdefault((p['b'], p['c'].upper()), []).append(p)
def resolve(b, code, line_hint):
    cands = by_code.get((b, code.upper()), [])
    if not cands: return None
    # prefer the brush (non-air) range matching the set's range
    cands = sorted(cands, key=lambda q: (q['t'] == 'air', 'Air' in q['l'], line_hint.split()[0] not in q['l']))
    return cands[0]['id']
sets_out, missing = [], []
for b, sid, name, ref, line, codes in SETS:
    ids = []
    for c in codes:
        r = resolve(b, c, line)
        if r: ids.append(r)
        else: missing.append(f'{ref}:{c}')
    sets_out.append({'id': f'{b}:{sid}', 'b': b, 'n': name, 'ref': ref, 'l': line, 'p': ids})
print('unresolved set paints:', missing)

brands = {bid: bname for bid, bname in BRANDS.values()}
brands['kaleido'] = 'Kaleido ColorWorks'
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({'brands': brands, 'paints': paints, 'sets': sets_out}, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)

from collections import Counter
print(len(paints), 'paints')
print(Counter(p['b'] for p in paints))
print(Counter(p['t'] for p in paints))
