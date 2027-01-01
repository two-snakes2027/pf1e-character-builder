#!/usr/bin/env python3
"""Builds the Advanced Player's Guide class archetypes from the PSRD-Data database (Open Game
Content, OGL 1.0a).

    git source: github.com/devonjones/PSRD-Data, branch release: book-apg.db
    python3 -I tools/import_psrd_archetypes.py <folder holding book-apg.db>

Writes js/data/archetypes.js. GENERATED: do not edit, fix this script.

The words come from the book. What each archetype DOES to the sheet is the table below, written
from those words by hand. Only features of 7th level and lower are kept (the class tables stop
there), but what an archetype replaces at any level is kept, because two archetypes of one class
may not replace the same thing."""
import collections, html, json, os, re, sqlite3, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
db = sqlite3.connect('file:%s?mode=ro' % os.path.join(sys.argv[1], 'book-apg.db'), uri=True)
rows = db.execute('select section_id,parent_id,type,name,body,description,subtype from sections order by lft').fetchall()
by = {r[0]: r for r in rows}
kids = collections.defaultdict(list)
for r in rows:
    kids[r[1]].append(r)


def text(r):
    """A node's own words, one line to a paragraph."""
    h = re.sub(r'</i>(?=s\b)', '', r[4] or r[5] or '')
    parts = (re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip()
             for x in re.split(r'</(?:p|li)>|<br\s*/?>', h))
    return '\n'.join(re.sub(r'(?<=[—(]) | (?=[,.;:)])', '', x) for x in parts if x)


KN = lambda *k: ['Knowledge (%s)' % x for x in k]
BRAVERY = r'^Bravery'
AT = r'^Armor Training'
AT1, AT2 = r'^Armor Training 1$', r'^Armor Training 2$'
WT = r'^Weapon Training'
UD = r'Uncanny Dodge$'    # the Improved one goes with it
TRAP = r'^Trap Sense'
RAGEMOVE = r'^Fast Movement$'
STRIDE, STEP, LURE = r'^Woodland Stride$', r'^Trackless Step$', r'Nature.s Lure$'
SHAPE = r'^Wild Shape'


def monk_fist(feat, **more):
    d = dict(removes=[r'^Stunning Fist$'] + more.pop('also', []), dropGrants=['Stunning Fist'],
             grants=[[feat, 1]] + more.pop('grants', []))
    d.update(more)
    return d



def shaped(offset=-2, **more):
    d = dict(removes=[STRIDE, STEP, LURE, SHAPE], wildShape=offset)
    d.update(more)
    return d


SHAMAN = dict(removes=[SHAPE], wildShape=-2, alters=['wild shape', 'a thousand faces', 'venom immunity',
                                                    'nature bond', 'wild empathy'])


def rogue(*also, **more):
    d = dict(removes=list(also))
    d.update(more)
    return d


TF = r'^Trapfinding$'

# (class, archetype): what it does. A feature with no level in its words takes it from LEVELS.
M = {
    ('Barbarian', 'Breaker'): dict(removes=[RAGEMOVE, TRAP]),
    ('Barbarian', 'Brutal Pugilist'): dict(removes=[UD, TRAP]),
    ('Barbarian', 'Drunken Brute'): dict(removes=[RAGEMOVE]),
    ('Barbarian', 'Elemental Kin'): dict(removes=[TRAP]),
    ('Barbarian', 'Hurler'): dict(removes=[RAGEMOVE]),
    ('Barbarian', 'Invulnerable Rager'): dict(removes=[UD, TRAP, r'^Damage Reduction'],
                                             dr=dict(at=2, half=True)),
    ('Barbarian', 'Mounted Fury'): dict(removes=[RAGEMOVE, UD], mount=dict(at=5, offset=-4)),
    ('Barbarian', 'Savage Barbarian'): dict(
        removes=[TRAP, r'^Damage Reduction'],
        dodge=[dict(at=3, base=1, every=6, when='unarmored')],
        natural=[dict(at=7, base=1, every=3, when='unarmored')],
        saves=[dict(at=3, base=1, every=6, when='unarmored', against='fear')]),
    ('Barbarian', 'Superstitious'): dict(removes=[TRAP, r'^Damage Reduction'],
                                        init=dict(at=3, base=1, every=3)),
    ('Barbarian', 'Totem Warrior'): dict(),

    ('Bard', 'Arcane Duelist'): dict(
        removes=[r'^Bardic Knowledge', r'^Versatile Performance', r'^Well-Versed', r'^Lore Master',
                 r'^Suggestion'],
        grants=[['Arcane Strike', 1], ['Combat Casting', 2], ['Disruptive', 6]],
        alters=['countersong', 'suggestion', 'mass suggestion']),
    ('Bard', 'Archivist'): dict(
        removes=[r'^Versatile Performance', r'^Well-Versed', r'^Lore Master', r'^Inspire Courage',
                 r'^Suggestion']),
    ('Bard', 'Court Bard'): dict(
        removes=[r'^Bardic Knowledge', r'^Lore Master', r'^Inspire Courage', r'^Inspire Competence'],
        bonus=[dict(skills=['Diplomacy'] + KN('history', 'local', 'nobility'), half=True)]),
    ('Bard', 'Detective'): dict(
        removes=[r'^Bardic Knowledge', r'^Well-Versed', r'^Versatile Performance', r'^Inspire Courage'],
        bonus=[dict(skills=['Perception', 'Sense Motive'] + KN('local'), half=True)]),
    ('Bard', 'Magician'): dict(
        removes=[r'^Bardic Knowledge', r'^Well-Versed', r'^Versatile Performance', r'^Lore Master',
                 r'^Inspire Courage'],
        grants=[['Improved Counterspell', 1]],
        bonus=[dict(skills=['Spellcraft', 'Use Magic Device'] + KN('arcana'), half=True)]),
    ('Bard', 'Sandman'): dict(
        removes=[r'^Bardic Knowledge', r'^Versatile Performance', r'^Inspire Competence', r'^Lore Master',
                 r'^Inspire Courage', r'^Suggestion'],
        bonus=[dict(skills=['Bluff', 'Sleight of Hand', 'Stealth'], half=True)],
        trap=dict(at=3, every=3)),
    ('Bard', 'Savage Skald'): dict(removes=[r'^Suggestion'], alters=['fascinate', 'suggestion']),
    ('Bard', 'Sea Singer'): dict(
        removes=[r'^Bardic Knowledge', r'^Versatile Performance', r'^Well-Versed', r'^Inspire Competence',
                 r'^Suggestion'],
        bonus=[dict(skills=['Linguistics'] + KN('geography', 'local', 'nature'), half=True)]),
    ('Bard', 'Street Performer'): dict(
        removes=[r'^Bardic Knowledge', r'^Lore Master', r'^Inspire Courage', r'^Inspire Competence'],
        bonus=[dict(skills=['Bluff', 'Disguise', 'Sleight of Hand'] + KN('local'), half=True)]),

    ('Druid', 'Aquatic Druid'): shaped(),
    ('Druid', 'Arctic Druid'): shaped(),
    ('Druid', 'Blight Druid'): dict(removes=[r'^Wild Empathy$', STEP, LURE], noCompanion=True,
                                   alters=['nature bond']),
    ('Druid', 'Cave Druid'): dict(
        removes=[r'^Nature Sense$', STRIDE, STEP, LURE],
        skillsAdd=KN('dungeoneering'), skillsRemove=KN('geography'),
        bonus=[dict(skills=['Survival'] + KN('dungeoneering'), flat=2)]),
    ('Druid', 'Desert Druid'): dict(removes=[STRIDE, STEP, LURE]),
    ('Druid', 'Jungle Druid'): shaped(),
    ('Druid', 'Mountain Druid'): shaped(),
    ('Druid', 'Plains Druid'): shaped(),
    ('Druid', 'Swamp Druid'): shaped(),
    ('Druid', 'Urban Druid'): dict(
        removes=[STRIDE, STEP, LURE, SHAPE, r'^Spontaneous Casting$'], wildShape=-4, noCompanion=True,
        skillsAdd=['Diplomacy'] + KN('history', 'local', 'nobility'),
        bonus=[dict(at=2, skills=['Diplomacy'] + KN('history', 'local', 'nobility'), flat=2)],
        alters=['nature bond', 'spontaneous casting']),
    ('Druid', 'Bear Shaman'): SHAMAN, ('Druid', 'Eagle Shaman'): SHAMAN, ('Druid', 'Lion Shaman'): SHAMAN,
    ('Druid', 'Serpent Shaman'): SHAMAN, ('Druid', 'Wolf Shaman'): SHAMAN,

    ('Fighter', 'Archer'): dict(
        removes=[BRAVERY, AT, WT], weapon=dict(at=5, every=4, groups=['Bows']),
        bonus=[dict(at=2, skills=['Perception'], base=1, every=4)]),
    ('Fighter', 'Crossbowman'): dict(removes=[AT, WT],
                                    weapon=dict(at=5, every=4, groups=['Crossbows'])),
    ('Fighter', 'Free Hand Fighter'): dict(removes=[BRAVERY, AT, WT],
                                          dodge=[dict(at=3, base=1, every=4, offset=2, when='light')]),
    ('Fighter', 'Mobile Fighter'): dict(removes=[BRAVERY, WT]),
    ('Fighter', 'Phalanx Soldier'): dict(removes=[BRAVERY, AT, WT]),
    ('Fighter', 'Polearm Master'): dict(removes=[BRAVERY, AT, WT],
                                       weapon=dict(at=5, every=4, groups=['Pole Arms', 'Spears'])),
    ('Fighter', 'Roughrider'): dict(removes=[BRAVERY, AT, WT]),
    ('Fighter', 'Savage Warrior'): dict(removes=[BRAVERY, r'^Weapon Training 1$'],
                                       alters=['weapon training 1']),
    ('Fighter', 'Shielded Fighter'): dict(removes=[AT, WT]),
    ('Fighter', 'Two-Handed Fighter'): dict(removes=[BRAVERY, AT], twoHanded=True,
                                           alters=['weapon training 1']),
    ('Fighter', 'Two-Weapon Warrior'): dict(removes=[AT, WT]),
    ('Fighter', 'Weapon Master'): dict(removes=[BRAVERY, AT, WT], weapon=dict(at=3, every=4, pick=True),
                                      pick=dict(label='chosen weapon', options='any')),

    ('Monk', 'Drunken Master'): dict(removes=[r'^Still Mind$', r'^Purity of Body$']),
    ('Monk', 'Hungry Ghost Monk'): monk_fist('Punishing Kick', also=[r'^Purity of Body$', r'^Wholeness of Body$']),
    ('Monk', 'Ki Mystic'): dict(removes=[r'^Still Mind$', r'^Purity of Body$'], ki=dict(bonus=2, early=3)),
    ('Monk', 'Monk of the Empty Hand'): dict(
        removes=[r'^Still Mind$', r'^Purity of Body$'], weaponsSet=['shuriken'],
        flurry=['Unarmed strike'],
        monkFeats6=['Improved Dirty Trick', 'Improved Steal', 'Improvised Weapon Mastery'],
        alters=['flurry of blows', 'weapon proficiencies']),
    ('Monk', 'Monk of the Four Winds'): monk_fist('Elemental Fist'),
    ('Monk', 'Monk of the Healing Hand'): dict(removes=[r'^Wholeness of Body$']),
    ('Monk', 'Monk of the Lotus'): monk_fist('Touch of Serenity'),
    ('Monk', 'Monk of the Sacred Mountain'): dict(
        removes=[r'^Evasion$', r'^Slow Fall', r'^High Jump$'], grants=[['Toughness', 2]],
        natural=[dict(at=2, base=1)]),
    ('Monk', 'Weapon Adept'): monk_fist('Perfect Strike', also=[r'^Evasion$'], featSlots=[2, 6]),
    ('Monk', 'Zen Archer'): monk_fist(
        'Perfect Strike', also=[r'^Evasion$', r'^Maneuver Training$', r'^Still Mind$', r'^Purity of Body$'],
        grants=[['Point-Blank Master', 3]], featSlots=[2, 6],
        weaponsAdd=['longbow', 'shortbow'], zenArchery=True,
        flurry=['Longbow', 'Longbow, composite', 'Shortbow', 'Shortbow, composite'],
        monkFeats=['Combat Reflexes', 'Deflect Arrows', 'Dodge', 'Far Shot', 'Point-Blank Shot',
                   'Precise Shot', 'Rapid Shot'],
        monkFeats6=['Focused Shot', 'Improved Precise Shot', 'Manyshot', 'Mobility', 'Parting Shot'],
        alters=['flurry of blows', 'weapon proficiencies', 'bonus feats']),

    ('Paladin', 'Divine Defender'): dict(removes=[r'^Mercy$', r'^Divine Bond$'], noCompanion=True),
    ('Paladin', 'Hospitaler'): dict(removes=[r'^Channel Positive Energy$', r'^Smite Evil [23]/day$'],
                                   alters=['smite evil']),
    ('Paladin', 'Sacred Servant'): dict(removes=[r'^Divine Bond$', r'^Smite Evil [23]/day$'],
                                       noCompanion=True, alters=['spells']),
    ('Paladin', 'Shining Knight'): dict(removes=[r'^Divine Health$', r'^Divine Bond$']),
    ('Paladin', 'Undead Scourge'): dict(alters=['smite evil']),
    ('Paladin', 'Warrior of the Holy Light'): dict(noSpells=True),

    ('Ranger', 'Beast Master'): dict(
        removes=[r'^Hunter.s Bond$'], featsLost=[6], alters=['combat style feat 6', 'class skills'],
        skillsSet=['Acrobatics', 'Climb', 'Craft', 'Escape Artist', 'Handle Animal', 'Heal', 'Intimidate',
                   'Perception', 'Ride', 'Stealth', 'Survival', 'Swim'] + KN('nature')),
    ('Ranger', 'Guide'): dict(removes=[r'^Favored Enemy$', r'^Hunter.s Bond$'], noCompanion=True),
    ('Ranger', 'Horse Lord'): dict(removes=[r'^Hunter.s Bond$'], alters=['combat style']),
    ('Ranger', 'Infiltrator'): dict(removes=[r'^Favored Terrain$']),
    ('Ranger', 'Shapeshifter'): dict(removes=[r'^Favored Terrain$'], alters=['combat style']),
    ('Ranger', 'Skirmisher'): dict(noSpells=True),
    ('Ranger', 'Spirit Ranger'): dict(removes=[r'^Hunter.s Bond$'], noCompanion=True),
    ('Ranger', 'Urban Ranger'): dict(
        removes=[r'^Favored Terrain$', r'^Endurance$', r'^Woodland Stride$'], featsLost=[3],
        skillsAdd=['Disable Device'] + KN('local'), skillsRemove=['Handle Animal'] + KN('nature')),

    ('Rogue', 'Acrobat'): rogue(TF, TRAP, acrobat=True),
    ('Rogue', 'Burglar'): rogue(UD),
    ('Rogue', 'Cutpurse'): rogue(TF, TRAP),
    ('Rogue', 'Investigator'): rogue(TF),
    ('Rogue', 'Poisoner'): rogue(TF, TRAP),
    ('Rogue', 'Rake'): rogue(TF, TRAP, bonus=[dict(at=3, skills=['Bluff', 'Diplomacy'], base=1, every=3)]),
    ('Rogue', 'Scout'): rogue(UD),
    ('Rogue', 'Sniper'): rogue(TF, TRAP),
    ('Rogue', 'Spy'): rogue(TF, TRAP),
    ('Rogue', 'Swashbuckler'): rogue(
        TF, TRAP, pick=dict(label='martial weapon', options='martial', proficiency=True),
        bonus=[dict(at=3, skills=['Acrobatics'], base=1, every=3)],
        saves=[dict(at=3, base=1, every=3, against='fear')]),
    ('Rogue', 'Thug'): rogue(TF, TRAP),
    ('Rogue', 'Trapsmith'): rogue(UD),
}

# Levels for features whose words give none. 20 means "not before the tables end".
LEVELS = {
    'Destructive': 1, 'Raging Drunk': 1, 'Skilled Thrower': 1, 'Fast Rider': 1, 'Arcane Strike': 1,
    'Bonus Feats': 2, 'Naturalist': 1, 'Satire': 1, 'Heraldic Expertise': 1, 'Careful Teamwork': 1,
    'Eye for Detail': 1, 'Arcane Investigation': 2, 'Dweomercraft': 1, 'Magical Talent': 1,
    'Improved Counterspell': 1, 'Stealspell': 1, 'Greater Stealspell': 15, 'Master of Deception': 1,
    'Inspiring Blow': 1, 'Sea Shanty': 1, 'World Traveler': 1, 'Disappearing Act': 1, 'Gladhanding': 1,
    'Streetwise': 1, 'Wild Empathy': 1, 'Vermin Empathy': 1, 'Cavesense': 1, 'Nature Bond': 1,
    'Spontaneous Casting': 1, 'A Thousand Faces': 6, 'Wild Shape': 6, 'Weapon Mastery': 20,
    'Weapon Training': 5, 'Weapon and Armor Proficiency': 1, 'Bonus Feat': 6, 'Smite Evil': 1,
    'Channel Positive Energy': 4, 'Class Skills': 1, 'Animal Companion': 4, 'Improved Empathic Link': 6,
    'Measure the Mark': 1, 'Follow Up': 1, "Bravado's Blade": 1, 'Skilled Liar': 1, 'Frightening': 1,
    'Woodland Stride': 3,
}
LEVEL_OF = {('Urban Druid', 'Wild Shape'): 8, ('Urban Druid', 'A Thousand Faces'): 6,
            ('Zen Archer', 'Bonus Feats'): 1}


def level_of(arch, name, t):
    if (arch, name) in LEVEL_OF:
        return LEVEL_OF[(arch, name)]
    m = (re.search(r'(?:At|Starting at|Beginning at|Upon reaching) (\d+)(?:st|nd|rd|th)[- ]level', t[:220])
         or re.search(r'of (\d+)(?:st|nd|rd|th) level or higher', t[:220])
         or re.search(r'^A (\d+)(?:st|nd|rd|th) level', t))
    if m:
        return int(m.group(1))
    if name in LEVELS:
        return LEVELS[name]
    raise SystemExit('no level for %s / %s: %s' % (arch, name, t[:120]))


def replaced(t):
    """The names a feature says it replaces, for telling which archetypes clash."""
    out = []
    for m in re.finditer(r'(?:[Tt]his (?:class )?(?:ability |performance |feature )?|It )replaces ([^.]+)\.', t):
        s = m.group(1).lower()
        s = re.sub(r"\b(the|a|an|both|druid's|paladin's|ranger's|monk's|bard's|standard|class feature|class|ability|abilities|feat)\b", ' ', s)
        s = re.sub(r'\s+', ' ', s).strip()
        series = re.match(r'(armor training|weapon training) (\d)', s)
        if series:
            out += ['%s %s' % (series.group(1), n) for n in re.findall(r'\d', s)]
            continue
        out += [p.strip(' ,') for p in re.split(r',| and ', s) if p.strip(' ,')]
    return out


def flat(node):
    for c in kids[node[0]]:
        if c[2] == 'table' or c[3] in ('Rage Powers', 'Rogue Talents', 'Advanced Talents'):
            continue
        if c[3] == 'Bardic Performance':
            yield from flat(c)
        else:
            yield c


def whole(c):
    """A feature's own words; where it is only a list, the list's."""
    return text(c) or '\n'.join('%s: %s' % (k[3], text(k)) for k in kids[c[0]] if k[3])


def shown(c):
    """All of a feature: its own words and every part under it (hunter's tricks, shifter's forms).
    What the feature does to the sheet is still read from whole(), its own words."""
    return '\n'.join(filter(None, [text(c)] + ['%s: %s' % (k[3], shown(k)) for k in kids[c[0]] if k[3]]))


def nodes():
    for r in rows:
        if r[2] != 'class_archetype' or not (by[r[1]][3] or '').endswith('Archetypes'):
            continue
        cls = r[6].capitalize()
        if r[3] == 'Animal Shamans':
            for s in kids[r[0]]:
                yield cls, s[3], s
        else:
            yield cls, r[3], r


out, seen = [], set()
for cls, name, node in nodes():
    seen.add((cls, name))
    if (cls, name) not in M:
        raise SystemExit('no entry in M for %s %s' % (cls, name))
    mech = dict(M[(cls, name)])
    features, clash = [], set(mech.pop('alters', []))
    for c in flat(node):
        t = whole(c)
        names = replaced(t)
        clash.update(names)
        lvl = level_of(name, c[3], t)
        if lvl <= 7:
            f = {'name': c[3], 'lvl': lvl, 'text': shown(c)}
            if names:
                f['replaces'] = ', '.join(names)
            features.append(f)
    a = {'cls': cls, 'name': name, 'text': text(node), 'features': features,
         'clash': sorted(clash)}
    a.update(mech)
    a.setdefault('removes', [])
    out.append(a)
missing = set(M) - seen
if missing:
    raise SystemExit('in M but not in the book: %s' % sorted(missing))
out.sort(key=lambda a: (a['cls'], a['name']))
with open(os.path.join(ROOT, 'js/data/archetypes.js'), 'w') as f:
    f.write('/* GENERATED by tools/import_psrd_archetypes.py from PSRD-Data (APG). Do not edit.\n'
            '   Open Game Content (OGL 1.0a); notice in js/data/ogl.html. */\n'
            'window.PF = window.PF || {}; window.PF.DATA = window.PF.DATA || {};\n'
            'window.PF.DATA.ARCHETYPES = ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
print(len(out), collections.Counter(a['cls'] for a in out))
