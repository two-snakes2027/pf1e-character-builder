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
        self.db = db = sqlite3.connect('file:%s?mode=ro' % os.path.join(DIR, 'book-%s.db' % name), uri=True)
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

# Cleric subdomains (APG). Each is its domain's powers with one swapped, and its spell list with some
# levels swapped, offered beside the domains. A subdomain of two domains is one option for each.
SPELL_AT = r'(\d)(?:st|nd|rd|th)(?: level)?\s*—\s*([^,]+)'


def domain_spells(s):
    return {int(n): re.sub(r'\s+', ' ', x.replace('*', '')).strip(' .') for n, x in re.findall(SPELL_AT, s)}


def domain_powers(name):
    """(introduction, [(power, text)]) of a Core domain. Darkness is laid out unlike the rest."""
    c = cr.child(cr.at(C + 'Cleric > Class Features > Domains'), name + ' Domain')
    granted = cr.child(c, 'Granted Powers')
    intro, out = paras((granted or c)[4]) or paras((granted or c)[5]), []

    def walk(r):
        nonlocal intro
        for k in cr.children(r):
            if k[3] == 'Domain Spells':
                continue
            if k[3] == 'Granted Power':
                intro = '\n'.join(filter(None, [intro, paras(k[4]) or paras(k[5])]))
                walk(k)
            elif k[3]:
                out.append((k[3], cr.full(k)))
    walk(granted or c)
    return intro, out


def singular(s):
    return ' '.join(w.rstrip('s') for w in s.lower().split())


by_domain = {o['name']: o for o in domains}
subdomains = []
for c in apg.children(apg.at(A + 'Cleric > Subdomains')):
    if not (c[3] or '').endswith(' Subdomain'):
        continue
    sub = c[3][:-10]
    parts = apg.children(c)
    assoc = next(k for k in parts if k[3].startswith('Associated Domain'))
    rp = next(k for k in parts if k[3].startswith('Replacement Power'))
    sp = next(k for k in parts if k[3].endswith('Spells'))
    assoc_text = paras(assoc[4])
    parents = [x.strip() for x in assoc_text.split('.')[0].split(',')]
    extra = assoc_text.split('.', 1)[1].strip()
    new = apg.children(rp)[0]
    sentence = singular(paras(rp[4]))
    for of in parents:
        intro, pw = domain_powers(of)
        old = [n for n, _ in pw if re.search(r'\bthe %s power\b' % re.escape(singular(n)), sentence)]
        if len(old) != 1:
            raise SystemExit('%s subdomain of %s replaces %r' % (sub, of, old))
        spells = domain_spells(by_domain[of]['text'].split('Domain spells:')[-1])
        spells.update({n: x for n, x in domain_spells(paras(sp[4])).items() if n <= 4})
        ordinal = ['', '1st', '2nd', '3rd', '4th']
        head = '%s subdomain of %s. %s replaces %s.%s' % (sub, of, new[3], old[0], ' ' + extra if extra else '')
        body = [head, intro] + [(new[3] + ': ' + apg.full(new)) if n == old[0] else n + ': ' + t for n, t in pw]
        # the builder carries this spell only against evil; the others read the same
        spells = {n: 'protection from evil (or chaos/good/law)' if x == 'protection from chaos/evil/good/law' else x
                  for n, x in spells.items()}
        body.append('Domain spells: ' + ', '.join('%s—%s' % (ordinal[n], spells[n]) for n in sorted(spells)) + '.')
        o = {'name': '%s (%s)' % (sub, of) if len(parents) > 1 else sub, 'src': 'APG', 'sub': sub, 'of': of,
             'replaces': old[0], 'power': new[3], 'text': '\n'.join(filter(None, body))}
        if 'Fly to your list of class skills' in extra:
            o['classSkills'] = ['Fly']
        subdomains.append(o)
lists['domain'] += sorted(subdomains, key=lambda o: o['name'])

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

# APG wizard schools. The four elemental schools each have their own spell list and one opposed
# element. The database holds the four lists only as one ("Elementalist Wizard"), so which spell is
# on which is written here, as read on aonprd.com/SchoolDisplay.aspx 2027-01-01 (Core and APG
# spells to 4th level), and checked below against the database's combined list.
ELEMENT_SPELLS = {
    'Air': ['Message', 'Alter Winds; Feather Fall; Shocking Grasp',
            'Elemental Speech; Elemental Touch; Glide; Gust of Wind; Levitate; Resist Energy; Summon Monster II; Whispering Wind',
            'Cloak of Winds; Draconic Reservoir; Elemental Aura; Fly; Gaseous Form; Lightning Bolt; Protection from Energy; Wind Wall',
            "Ball Lightning; Detonate; Dragon's Breath; Elemental Body I; River of Wind; Shout; Summon Monster IV"],
    'Earth': ['Acid Splash', 'Expeditious Excavation; Grease; Stone Fist',
              'Acid Arrow; Create Pit; Elemental Speech; Elemental Touch; Glitterdust; Resist Energy; Shatter; Stone Call; Summon Monster II',
              'Draconic Reservoir; Elemental Aura; Protection from Energy; Shifting Sand; Spiked Pit; Stinking Cloud',
              "Acid Pit; Calcific Touch; Detonate; Dragon's Breath; Elemental Body I; Stone Shape; Stoneskin; Summon Monster IV"],
    'Fire': ['Spark', 'Burning Hands; Dancing Lantern',
             'Burning Gaze; Elemental Speech; Elemental Touch; Fire Breath; Flaming Sphere; Pyrotechnics; Resist Energy; Scorching Ray; Summon Monster II',
             'Campfire Wall; Draconic Reservoir; Elemental Aura; Fireball; Flame Arrow; Protection from Energy',
             "Detonate; Dragon's Breath; Elemental Body I; Fire Shield; Fire Trap; Firefall; Summon Monster IV; Wall of Fire"],
    'Water': ['Ray of Frost', 'Hydraulic Push; Obscuring Mist; Touch of the Sea',
              'Accelerate Poison; Elemental Speech; Elemental Touch; Fog Cloud; Resist Energy; Slipstream; Summon Monster II',
              'Aqueous Orb; Draconic Reservoir; Elemental Aura; Hydraulic Torrent; Protection from Energy; Sleet Storm; Water Breathing',
              "Detonate; Dragon's Breath; Elemental Body I; Ice Storm; Solid Fog; Summon Monster IV; Wall of Ice"]}
OPPOSES = {'Air': 'Earth', 'Earth': 'Air', 'Fire': 'Water', 'Water': 'Fire'}

in_books = set()
for book in (cr, apg):
    for n, lv in book.db.execute("select s.name, l.level from spell_lists l join sections s on s.section_id=l.section_id "
                                 "where l.class='Elementalist Wizard' and l.level<=4"):
        in_books.add((lv, n.lower()))
listed = {(lv, n.lower()) for e in ELEMENT_SPELLS.values() for lv, s in enumerate(e) for n in s.split('; ')}
if listed != in_books:
    raise SystemExit('elemental spell lists differ from the books: %r / %r' % (sorted(listed - in_books), sorted(in_books - listed)))

elemental, focused = [], []
for c in apg.children(apg.at(A + 'Wizard > Elemental Arcane Schools')):
    name = c[3][:-7]
    pw = [k for k in apg.children(c) if k[3]]
    spells = {str(lv): s.split('; ') for lv, s in enumerate(ELEMENT_SPELLS[name])}
    head = ('%s elemental school. Opposed element: %s. The school slot takes a spell from this list: %s.'
            % (name, OPPOSES[name], '; '.join('%s: %s' % (lv, ', '.join(x.lower() for x in spells[lv])) for lv in sorted(spells))))
    elemental.append({'name': name, 'src': 'APG', 'element': True, 'opposes': OPPOSES[name], 'spells': spells,
                      'text': '\n'.join([head, paras(c[4])] + [k[3] + ': ' + apg.full(k) for k in pw])})
for c in apg.children(apg.at(A + 'Wizard > Focused Arcane Schools')):
    if not (c[3] or '').endswith(' School'):
        continue
    parts = apg.children(c)
    of = paras(next(k for k in parts if k[3] == 'Associated School')[4]).rstrip('.')
    rp = next(k for k in parts if k[3].startswith('Replacement Power'))
    base = next(k for k in cr.children(cr.at(C + 'Wizard > Arcane Schools')) if k[3] == of + ' School')
    own = [k for k in cr.children(base) if k[3]]
    gone = [k[3] for k in own if re.search(r'\b%s\b' % re.escape(k[3].lower()), paras(rp[4]).lower().rsplit(' of the ', 1)[0])]
    if not gone:
        raise SystemExit('focused school %s replaces nothing' % c[3])
    head = '%s, a focused school of %s: it replaces %s.' % (c[3][:-7], of, ' and '.join(gone))
    body = [head, paras(base[4]) or paras(base[5])]
    body += [k[3] + ': ' + cr.full(k) for k in own if k[3] not in gone]
    # the new powers sit beside the "Replacement Powers" section, not under it
    new = [k for k in parts if k[2] == 'ability']
    if not new:
        raise SystemExit('focused school %s adds nothing' % c[3])
    body += [k[3] + ': ' + apg.full(k) for k in new]
    focused.append({'name': c[3][:-7], 'src': 'APG', 'of': of, 'replaces': gone,
                    'text': '\n'.join(filter(None, body))})
lists['school'] += sorted(elemental, key=lambda o: o['name']) + sorted(focused, key=lambda o: o['name'])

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


# Summoner evolutions open by 7th level (the ones needing 8th or more are left out).
evolutions = []
for cost in (1, 2, 3, 4):
    for c in apg.children(apg.at(C + 'Summoner > Evolutions > %d-Point Evolutions' % cost)):
        if not c[3]:
            continue
        body = apg.full(c).replace('toward te ', 'toward the ')
        m = re.search(r'summoner must be at least (\d+)(?:st|nd|rd|th) level before selecting this evolution', body)
        lv = int(m.group(1)) if m else 1
        if lv <= 7:
            evolutions.append({'name': c[3], 'src': 'APG', 'cost': cost, 'lvl': lv, 'text': body})
lists['evolution'] = evolutions

lists['arcaneBond'] = [{'name': 'Familiar', 'src': 'CRB', 'text': 'A magical animal companion that grants a bonus. Record the animal under Other abilities.'},
                       {'name': 'Bonded object', 'src': 'CRB', 'text': 'An amulet, ring, staff, wand or weapon used to cast one known spell per day.'}]
lists['natureBond'] = [{'name': 'Animal companion', 'src': 'CRB', 'text': 'The sheet works out its statistics: pick it on the Animal Companion card.'}] + [
    o for o in lists['domain'] if o.get('of', o['name']) in ('Air', 'Animal', 'Earth', 'Fire', 'Plant', 'Water', 'Weather')
    and o['name'] != 'Metal']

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
