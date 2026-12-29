#!/usr/bin/env python3
"""Adds the Core Rulebook and APG feats and spells (levels 0-4) that the builder lacks, from
SpoodBooter's Pathfinder 1E data (PSRD-Data, Open Game Content). Hand-written entries in
feats.js and spells.js always win; this only appends names they do not have.

    python3 tools/import_spoodbooter.py [path/to/spoodbooter_pf1e.json]

Writes js/data/feats_extra.js, js/data/spells_extra.js and js/data/ogl.html. GENERATED: do not edit."""
import ast, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser(
    '~/Documents/BardsBench/spoodbooter/data/spoodbooter_pf1e.json')
BOOKS = {'Core Rulebook': 'CRB', "Advanced Player's Guide": 'APG'}
LETTER = {'Sorcerer': 'W', 'Wizard': 'W', 'Cleric': 'C', 'Oracle': 'C', 'Druid': 'D', 'Bard': 'B',
          'Paladin': 'P', 'Ranger': 'R', 'Alchemist': 'A', 'Inquisitor': 'I', 'Summoner': 'S', 'Witch': 'H'}
ABIL = {'str': 'str', 'dex': 'dex', 'con': 'con', 'int': 'int', 'wis': 'wis', 'cha': 'cha'}


def hand_written():
    js = ("global.window=global;for(const f of ['core','classes','feats','spells'])require('%s/js/data/'+f+'.js');"
          "const D=window.PF.DATA;console.log(JSON.stringify({feats:D.FEATS.map(x=>x.name),"
          "spells:D.SPELLS.map(x=>x.name),skills:D.SKILLS.map(x=>x.name)}))") % ROOT
    return json.loads(subprocess.check_output(['node', '-e', js]))


def key(name):
    """'Greater Invisibility' and 'Invisibility, Greater' are one spell."""
    m = re.match(r'^(Greater|Lesser|Mass|Communal) (.+)$', name)
    if m:
        name = '%s, %s' % (m.group(2), m.group(1))
    words = re.sub(r'[^a-z ,]', '', name.lower().replace('’', '')).split(',')
    return ','.join(sorted(w.replace(' ', '') for w in words))


def text_of(html):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html or '')).strip()


def prereqs(line, feat_names, skills):
    """Only a clause understood WHOLE is checked by the engine; anything else is shown to the
    player to check by hand. A wrong warning is worse than an unchecked clause."""
    pre, rest = {}, []
    for clause in [c.strip() for c in re.split(r'[,;]', (line or '').rstrip('. ')) if c.strip()]:
        m = re.match(r'^(Str|Dex|Con|Int|Wis|Cha) (\d+)$', clause, re.I)
        if m:
            pre.setdefault('ab', {})[ABIL[m.group(1).lower()]] = int(m.group(2)); continue
        m = re.match(r'^base attack bonus \+(\d+)$', clause, re.I)
        if m:
            pre['bab'] = int(m.group(1)); continue
        m = re.match(r'^caster level (\d+)(?:st|nd|rd|th)$', clause, re.I)
        if m:
            pre['cl'] = int(m.group(1)); continue
        m = re.match(r'^character level (\d+)(?:st|nd|rd|th)$', clause, re.I)
        if m:
            pre['lvl'] = int(m.group(1)); continue
        m = re.match(r'^(.+?) (\d+) ranks?$', clause)
        if m and m.group(1) in skills:
            pre.setdefault('skills', {})[m.group(1)] = int(m.group(2)); continue
        named = next((n for n in feat_names if n.replace('-', ' ') == clause.replace('-', ' ')), None)
        if named:          # the source writes 'Point Blank Shot' for Point-Blank Shot
            pre.setdefault('feats', []).append(named); continue
        rest.append(clause)
    if rest:
        pre['text'] = ', '.join(rest)
    return pre


def main():
    d = json.load(open(SRC))
    have = hand_written()
    have_f = {key(n) for n in have['feats']}
    have_s = {key(n) for n in have['spells']}
    all_feats = set(have['feats']) | {f['name'] for f in d['feats'] if f['source'] in BOOKS}

    feats, seen = [], set()
    for f in sorted(d['feats'], key=lambda x: x['source'] != 'Core Rulebook'):
        k = key(f['name'])
        if f['source'] not in BOOKS or k in have_f or k in seen:
            continue
        seen.add(k)
        types = ast.literal_eval(f['types']) if isinstance(f['types'], str) else f['types']
        feats.append({'name': f['name'], 'src': BOOKS[f['source']],
                      'type': (types[0] if types else 'general').lower(),
                      'pre': prereqs(f['prereq'], all_feats, set(have['skills'])),
                      'benefit': text_of(f['short']) or text_of(f['text'])[:200]})

    spells, seen = [], set()
    for s in sorted(d['spells'], key=lambda x: x['source'] != 'Core Rulebook'):
        k = key(s['name'])
        if s['source'] not in BOOKS or k in have_s or k in seen:
            continue
        levels = ast.literal_eval(s['levels']) if isinstance(s['levels'], str) else s['levels']
        lv = {}
        for e in levels:
            if e['cls'] in LETTER and int(e['lvl']) <= 4:
                c = LETTER[e['cls']]
                lv[c] = min(int(e['lvl']), lv.get(c, 9))
        if not lv:
            continue
        seen.add(k)
        desc = text_of(s['short']) or text_of(s['text'])[:200]
        if s['source'] != 'Core Rulebook':
            desc = BOOKS[s['source']] + '. ' + desc
        spells.append({'name': s['name'], 'school': (s['school'] or 'universal').capitalize(), 'lv': lv,
                       'comp': s['components'] or '', 'ct': s['cast'] or '', 'rng': s['range'] or '—',
                       'dur': s['duration'] or '—', 'save': s['save'] or '—', 'sr': s['sr'] or '—', 'desc': desc})

    feats.sort(key=lambda x: x['name'])
    spells.sort(key=lambda x: x['name'])
    head = ('/* GENERATED by tools/import_spoodbooter.py. Do not edit: fix the script, or add a hand-written\n'
            '   entry to %s, which wins. Open Game Content (OGL 1.0a); notice in js/data/ogl.html. */\n')
    for fname, var, rows, byname, base in (
            ('feats_extra.js', 'FEATS', feats, 'FEAT_BY_NAME', 'feats.js'),
            ('spells_extra.js', 'SPELLS', spells, 'SPELL_BY_NAME', 'spells.js')):
        body = ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows)
        open(os.path.join(ROOT, 'js/data', fname), 'w').write(
            head % base + '(function () {\n  const D = window.PF.DATA;\n  [\n' + body +
            '\n  ].forEach(function (r) { D.%s.push(r); D.%s[r.name] = r; });\n})();\n' % (var, byname))

    # The licence and its Section 15 copyright list travel with the content.
    ogl = d['ogl'].split('<p><strong>Community Use License')[0]
    open(os.path.join(ROOT, 'js/data/ogl.html'), 'w').write(
        '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        '<title>Open Game License</title><body style="max-width:44em;margin:2em auto;padding:0 1em">\n' + ogl)
    print('feats +%d, spells +%d' % (len(feats), len(spells)))


if __name__ == '__main__':
    main()
