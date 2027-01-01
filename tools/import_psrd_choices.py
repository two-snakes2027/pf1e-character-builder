#!/usr/bin/env python3
"""Builds the class choice pick-lists (bloodlines, domains, rage powers, ...) from the PSRD-Data
databases of the Core Rulebook and Advanced Player's Guide (Open Game Content, OGL 1.0a).

    git source: github.com/devonjones/PSRD-Data, branch release: book-cr.db, book-apg.db
    python3 -I tools/import_psrd_choices.py <folder holding the two .db files>

Writes js/data/choices.js. GENERATED: do not edit, fix this script."""
import collections, html, json, os, re, sqlite3, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = sys.argv[1]
SKILLS = ['Acrobatics', 'Appraise', 'Bluff', 'Climb', 'Craft', 'Diplomacy', 'Disable Device', 'Disguise',
          'Escape Artist', 'Fly', 'Handle Animal', 'Heal', 'Intimidate', 'Linguistics', 'Perception', 'Perform',
          'Profession', 'Ride', 'Sense Motive', 'Sleight of Hand', 'Spellcraft', 'Stealth', 'Survival', 'Swim',
          'Use Magic Device'] + ['Knowledge (%s)' % k for k in (
              'arcana', 'dungeoneering', 'engineering', 'geography', 'history', 'local', 'nature', 'nobility',
              'planes', 'religion')]


def text(h):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h or ''))).strip()


def paras(h):
    """The same, one line to a paragraph, without the spaces that dropping a tag leaves behind."""
    h = re.sub(r'</i>(?=s\b)', '', h or '')
    parts = (text(x) for x in re.split(r'</(?:p|li)>|<br\s*/?>', h))
    return '\n'.join(re.sub(r'(?<=[—(]) | (?=[,.;:)])', '', x) for x in parts if x)


def table(h):
    """A table, one line to a row."""
    return '\n'.join(' — '.join(text(c) for c in re.findall(r'<t[hd]\b[^>]*>(.*?)</t[hd]>', row, re.S))
                     for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', h or '', re.S))


class Book:
    def __init__(self, name):
        db = sqlite3.connect('file:%s?mode=ro' % os.path.join(DIR, 'book-%s.db' % name), uri=True)
        self.rows = db.execute('select section_id,parent_id,type,name,body,description from sections order by lft').fetchall()
        self.kids = collections.defaultdict(list)
        self.by = {}
        for r in self.rows:
            self.kids[r[1]].append(r)
            self.by[r[0]] = r

    def path(self, r):
        p = []
        while r:
            p.append(r[3] or '')
            r = self.by.get(r[1])
        return ' > '.join(reversed(p[:-1]))

    def at(self, path):
        for r in self.rows:
            if self.path(r) == path:
                return r
        raise SystemExit('not found: ' + path)

    def children(self, r):
        return self.kids[r[0]]

    def child(self, r, name):
        for c in self.kids[r[0]]:
            if c[3] == name:
                return c
        return None

    def full(self, r):
        """A node's own text followed by everything under it, never shortened."""
        if r[2] == 'table':
            return table(r[4])
        return '\n'.join(filter(None, [paras(r[4]) or paras(r[5])] + [
            ((c[3] + ': ') if c[3] and c[2] != 'table' else '') + self.full(c) for c in self.kids[r[0]]]))


cr, apg = Book('cr'), Book('apg')


def option(name, body, **more):
    name = re.sub(r'\*+$', '', name).strip()
    o = {'name': name, 'text': body}
    m = re.search(r'(?:must|and) be at least (\d+)(?:st|nd|rd|th) level', body)
    if m:
        o['lvl'] = int(m.group(1))
    o.update(more)
    return o


def powers(pairs):
    """One option per name, first book wins, sorted."""
    seen, out = set(), []
    for book, path, src in pairs:
        for c in book.children(book.at(path)):
            if not c[3] or c[2] == 'table':
                continue
            o = option(c[3], book.full(c), src=src)
            if o['name'].lower() not in seen:
                seen.add(o['name'].lower())
                out.append(o)
    return sorted(out, key=lambda o: o['name'])


def skills_in(s):
    out = [k for k in SKILLS if re.search(r'\b' + re.escape(k) + r'(?![\w])', s)]
    if re.search(r'Knowledge \((any one|all)\)', s):
        pass                                             # the player's pick: not applied
    if re.search(r'all Knowledge skills', s):
        out += [k for k in SKILLS if k.startswith('Knowledge') and k not in out]
    return out


lists = {}
C, A = 'Classes > ', 'Rules > Core Classes > '

lists['ragePower'] = powers([(cr, C + 'Barbarian > Class Features > Rage Powers', 'CRB'),
                             (apg, A + 'Barbarian > Rage Powers', 'APG')])
lists['rogueTalent'] = powers([(cr, C + 'Rogue > Class Features > Rogue Talents', 'CRB'),
                               (apg, A + 'Rogue > Rogue Talents', 'APG')])
lists['discovery'] = powers([(apg, C + 'Alchemist > Class Features > Discovery', 'APG')])
lists['hex'] = powers([(apg, C + 'Witch > Class Features > Hex', 'APG')])
lists['curse'] = powers([(apg, C + "Oracle > Class Features > Oracle's Curse", 'APG')])
lists['mercy'] = []
for c in cr.children(cr.at(C + 'Paladin > Class Features > Mercy')):
    lists['mercy'].append(option(c[3], cr.full(c), src='CRB'))
# the mercy groups are introduced in text, not marked per entry
for names, lvl in ((('Dazed', 'Diseased', 'Staggered'), 6), (('Cursed', 'Exhausted', 'Frightened', 'Nauseated', 'Poisoned'), 9),
                   (('Blinded', 'Deafened', 'Paralyzed', 'Stunned'), 12)):
    for o in lists['mercy']:
        if o['name'] in names:
            o['lvl'] = lvl
lists['weaponTraining'] = powers([(cr, C + 'Fighter > Class Features > Weapon Training', 'CRB')])

domains = []
for c in cr.children(cr.at(C + 'Cleric > Class Features > Domains')):
    if not (c[3] or '').endswith(' Domain'):
        continue
    granted, spells = cr.child(c, 'Granted Powers'), cr.child(c, 'Domain Spells')
    body = cr.full(granted) if granted else cr.full(c)
    sp = paras(spells[4]) if spells else ''
    m = re.search(r'^(.*?), 5th', sp)
    # engine.js reads the spells from here to the end of the text: keep them last
    domains.append({'name': c[3][:-7], 'src': 'CRB', 'text': body + ('\nDomain spells: ' + m.group(1) + '.' if m else '')})
lists['domain'] = sorted(domains, key=lambda o: o['name'])

bloodlines = []
for book, path, src in ((cr, C + 'Sorcerer > Sorcerer Bloodlines', 'CRB'), (apg, A + 'Sorcerer > Bloodlines', 'APG')):
    for c in book.children(book.at(path)):
        skill, spells, feats, arcana, pw = (book.child(c, n) for n in (
            'Class Skill', 'Bonus Spells', 'Bonus Feats', 'Bloodline Arcana', 'Bloodline Powers'))
        if not pw:
            continue
        early = []
        for p in book.children(pw):
            body = book.full(p)
            if p[2] == 'table':
                # the introduction is what says what the table is for
                early += [paras(pw[4]), body]
                continue
            m = re.search(r'At (\d+)(?:st|nd|rd|th) level', body)
            if p[3] and (not m or int(m.group(1)) <= 7):
                early.append(p[3] + ': ' + body)
        for part, name in ((skill, 'Class Skill'), (spells, 'Bonus Spells'), (feats, 'Bonus Feats'),
                           (arcana, 'Bloodline Arcana')):
            if not part:
                raise SystemExit('%s bloodline has no %s' % (c[3], name))
        st = book.full(skill)
        bloodlines.append({'name': c[3], 'src': src, 'classSkills': skills_in(st),
                           'text': '\n'.join(['Class skill: ' + st,
                                              'Bonus spells: ' + book.full(spells).lstrip(': '),
                                              'Bonus feats: ' + book.full(feats),
                                              'Arcana: ' + book.full(arcana)] + early)})
lists['bloodline'] = sorted(bloodlines, key=lambda o: o['name'])

schools = []
for c in cr.children(cr.at(C + 'Wizard > Arcane Schools')):
    name = c[3] or ''
    if name.endswith(' School') or name == 'Universalist School':
        schools.append(option(name[:-7], cr.full(c), src='CRB'))
lists['school'] = sorted(schools, key=lambda o: o['name'])
lists['opposition'] = [o for o in lists['school'] if o['name'] != 'Universalist']

mysteries = []
for c in apg.children(apg.at(C + 'Oracle > Mysteries')):
    skill, spells, rev = (apg.child(c, n) for n in ('Class Skills', 'Bonus Spells', 'Revelations'))
    if not rev:
        continue
    st = apg.full(skill)
    mysteries.append({'name': c[3], 'src': 'APG', 'classSkills': skills_in(st),
                      'text': st + '\nBonus spells: ' + apg.full(spells)})
    lists['revelation:' + c[3]] = sorted([option(p[3], apg.full(p), src='APG') for p in apg.children(rev) if p[3]],
                                         key=lambda o: o['name'])
lists['mystery'] = sorted(mysteries, key=lambda o: o['name'])

orders = []
for c in apg.children(apg.at(C + 'Cavalier > Cavalier Orders')):
    parts = {n: apg.child(c, n) for n in ('Edicts', 'Challenge', 'Skills', 'Order Abilities')}
    if not parts['Skills']:
        continue
    st = apg.full(parts['Skills'])
    listed = st.split('class skills')[0]
    orders.append({'name': c[3].replace('Order of the ', ''), 'src': 'APG', 'classSkills': skills_in(listed),
                   'text': '\n'.join('%s: %s' % (label, apg.full(parts[n])) for label, n in (
                       ('Edicts', 'Edicts'), ('Challenge', 'Challenge'), ('Skills', 'Skills'),
                       ('Abilities', 'Order Abilities')) if parts[n])})
lists['order'] = sorted(orders, key=lambda o: o['name'])


def cells(book, name):
    for r in book.rows:
        if r[3] == name and r[2] == 'table':
            return [text(x) for x in re.findall(r'<td[^>]*>(.*?)</td>', r[4], re.S)]
    raise SystemExit('no table ' + name)


lists['favoredEnemy'] = [{'name': x, 'src': 'CRB', 'text': ''} for x in cells(cr, 'Ranger Favored Enemies')]
lists['favoredTerrain'] = [{'name': x, 'src': 'CRB', 'text': ''} for x in cells(cr, 'Favored Terrains')]

styles = []
base = cr.at(C + 'Ranger > Class Features > Combat Style Feat')
for c in cr.children(base):
    if c[3]:
        styles.append(option(c[3], cr.full(c), src='CRB'))
for c in apg.children(apg.at(A + 'Ranger > New Combat Styles')):
    styles.append(option(c[3], apg.full(c), src='APG'))
lists['combatStyle'] = styles

# Patrons: one child section per theme, holding its spells by witch level.
patron = next(r for r in apg.rows if r[3] == 'Patron Spells')
lists['patron'] = [{'name': c[3], 'src': 'APG', 'text': paras(c[4]).replace('*', '')}
                   for c in apg.children(patron) if c[3]]

lists['arcaneBond'] = [{'name': 'Familiar', 'src': 'CRB', 'text': 'A magical animal companion that grants a bonus. Record the animal under Other abilities.'},
                       {'name': 'Bonded object', 'src': 'CRB', 'text': 'An amulet, ring, staff, wand or weapon used to cast one known spell per day.'}]
lists['natureBond'] = [{'name': 'Animal companion', 'src': 'CRB', 'text': 'The sheet works out its statistics: pick it on the Animal Companion card.'}] + [
    o for o in lists['domain'] if o['name'] in ('Air', 'Animal', 'Earth', 'Fire', 'Plant', 'Water', 'Weather')]

for k, v in lists.items():
    if not v:
        raise SystemExit('empty list: ' + k)
open(os.path.join(ROOT, 'js/data/choices.js'), 'w').write(
    '/* GENERATED by tools/import_psrd_choices.py from PSRD-Data (CRB + APG). Do not edit.\n'
    '   Open Game Content (OGL 1.0a); notice in js/data/ogl.html. */\n'
    'window.PF.DATA.CHOICES = ' + json.dumps(lists, ensure_ascii=False, indent=0) + ';\n')
for k, v in lists.items():
    print('%-22s %3d  %s' % (k, len(v), ', '.join(o['name'] for o in v[:4])))
for k in ('bloodline', 'mystery', 'order'):
    print(k, {o['name']: o['classSkills'] for o in lists[k]})
