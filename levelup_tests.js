/* Level order, level up / undo, pregame identity, and the generated feat and spell lists.
     node levelup_tests.js                      must pass
     node levelup_tests.js --mutate=<order|undo|identity|dupes>   must fail */
global.window = {};
['core', 'classes', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'choices']
  .forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1] || null;

if (MUT === 'order') {                                   /* the old grouped order */
  E.trackView = function (ch) {
    const out = [];
    (ch.levels || []).forEach(function (l) { for (let i = 0; i < l.n; i++) out.push({ cls: l.cls, hp: ch.hp.rolls[out.length] }); });
    return out;
  };
}
if (MUT === 'undo') { E.undoLevel = function () { return true; }; }
if (MUT === 'identity') { E.pregameId = function (ch) { return ch.twoSnakes ? ch.twoSnakes.key : ''; }; }
if (MUT === 'dupes') { D.SPELLS.push(D.SPELLS[0]); }
if (MUT === 'choices') { E.choiceSlots = function () { return []; }; }

let pass = 0; const fails = [];
function eq(label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + '\n     expected ' + JSON.stringify(b) + '\n     actual   ' + JSON.stringify(a));
}
const rolls = function (ch) { return E.hitPoints(ch, 0).detail.map(function (d) { return d.cls + ':' + d.roll; }); };
function fresh(levels, hpRolls) {
  const ch = E.blankCharacter();
  ch.levels = levels || []; ch.hp.rolls = hpRolls || [];
  return ch;
}

/* an old record, rolls indexed by the grouped list */
let ch = fresh([{ cls: 'Fighter', n: 1 }, { cls: 'Wizard', n: 2 }], [undefined, 6, 5]);
eq('old record reads as it did', rolls(ch), ['Fighter:10', 'Wizard:6', 'Wizard:5']);
E.levelUp(ch, { cls: 'Fighter', hp: 9 });
eq('a later Fighter level goes on the end and moves no roll', rolls(ch),
  ['Fighter:10', 'Wizard:6', 'Wizard:5', 'Fighter:9']);
eq('one row per class', ch.levels, [{ cls: 'Fighter', n: 2 }, { cls: 'Wizard', n: 2 }]);

/* editing the rows by hand */
ch.levels[1].n = 1; E.syncTrack(ch);
eq('removing a level takes the last of that class', rolls(ch), ['Fighter:10', 'Wizard:6', 'Fighter:9']);
E.changeClass(ch, 1, 'Rogue');
eq('changing a class keeps position and roll', rolls(ch), ['Fighter:10', 'Rogue:6', 'Fighter:9']);
ch = fresh([{ cls: 'Fighter', n: 1 }, { cls: 'Fighter', n: 1 }]); E.syncTrack(ch);
eq('two rows of one class fold into one', ch.levels, [{ cls: 'Fighter', n: 2 }]);

/* level up and undo */
ch = fresh();
E.levelUp(ch, { cls: 'Cleric', favored: 'hp' });
E.levelUp(ch, { cls: 'Cleric', hp: 7, favored: 'rank' });
E.levelUp(ch, { cls: 'Rogue', hp: 3 });
eq('three levels taken', [E.totalLevel(ch), ch.hp.favoredHp, ch.favoredSkillRanks], [3, 1, 1]);
ch.items.push({ name: 'rope' });
E.levelUp(ch, { cls: 'Cleric', ability: 'wis', favored: 'hp' });
eq('+1 ability at 4th', ch.abilities.levelUp.wis, 1);
ch.feats.push({ name: 'Toughness' }); ch.skills.Heal = { ranks: 4 };
ch.items.push({ name: 'lamp' });
E.undoLevel(ch);
eq('undo restores the level', [E.totalLevel(ch), ch.abilities.levelUp.wis, ch.hp.favoredHp], [3, 0, 1]);
eq('undo removes what was chosen at that level', [ch.feats.length, Object.keys(ch.skills).length], [0, 0]);
eq('undo keeps the gear', ch.items.length, 2);
eq('and the earlier rolls', rolls(ch), ['Cleric:8', 'Cleric:7', 'Rogue:3']);
for (let i = 0; i < 9; i++) E.levelUp(ch, { cls: 'Cleric' });
eq('stops at 7', E.totalLevel(ch), 7);
ch = fresh();
eq('nothing to undo', E.undoLevel(ch), false);

/* a slot is not a character */
const from = function (key, name) { return { name: name, twoSnakes: { key: key, charName: name } }; };
eq('two characters from one slot differ', E.pregameId(from('ts_char:bill', 'Zhoo')) === E.pregameId(from('ts_char:bill', 'Gus')), false);
eq('slot and archive of one run match', E.pregameId(from('ts_char:bill', 'Zhoo')), E.pregameId(from('ts_hist:bill:zhoo', 'Zhoo')));
eq('a renamed build keeps its identity',
  E.pregameId({ name: 'Zhoo the Bold', twoSnakes: { key: 'ts_char:bill', charName: 'Zhoo' } }), 'bill|zhoo');

/* the generated lists */
const unique = function (list) { return new Set(list.map(function (x) { return x.name.toLowerCase(); })).size === list.length; };
eq('no duplicate feats', unique(D.FEATS), true);
eq('no duplicate spells', unique(D.SPELLS), true);
eq('lists grew', [D.FEATS.length > 300, D.SPELLS.length > 500], [true, true]);
/* a few hand-written rows also list a class at 5th, which is right; none may be ONLY above 4th */
eq('every spell is castable by someone at 4th level or below', D.SPELLS.filter(function (s) {
  return !Object.keys(s.lv).some(function (k) { return D.SPELL_CLASS_KEYS[k] && s.lv[k] <= 4; });
}).map(function (s) { return s.name; }), []);
eq('every feat prerequisite names a real feat', D.FEATS.reduce(function (a, f) {
  return a.concat((f.pre.feats || []).filter(function (n) { return !D.FEAT_BY_NAME[n]; }));
}, []), []);
eq('every skill prerequisite names a real skill', D.FEATS.every(function (f) {
  return Object.keys(f.pre.skills || {}).every(function (k) { return D.SKILLS.some(function (s) { return s.name === k; }); });
}), true);

/* class choices */
const labels = function (c) { return E.choiceSlots(c).map(function (s) { return s.label + ' ' + s.level; }); };
ch = fresh([{ cls: 'Barbarian', n: 3 }]);
eq('a 3rd level barbarian has one rage power', labels(ch), ['Rage power 2']);
eq('two domains for a cleric', labels(fresh([{ cls: 'Cleric', n: 1 }])), ['Domain 1', 'Domain 1']);
ch = fresh([{ cls: 'Sorcerer', n: 1 }]);
const perceives = function (c) { return !!E.classSkillSet(c).Perception; };
eq('no bloodline, no extra skill', perceives(ch), false);
ch.choices['Sorcerer|bloodline|1|0'] = 'Draconic';
eq('a draconic bloodline adds Perception', perceives(ch), true);
const dragon = function (c) { return E.choiceSlots(c).filter(function (s) { return s.label === 'Dragon type'; })[0]; };
eq('draconic asks for a dragon type, all ten offered', dragon(ch) && dragon(ch).options.length, 10);
ch.choices['Sorcerer|dragonType|1|0'] = 'Red';
eq('a red dragon is fire in a cone', dragon(ch) && dragon(ch).option && dragon(ch).option.text,
  'Energy type: Fire. Breath weapon: 30-foot cone.');
ch.choices['Sorcerer|bloodline|1|0'] = 'Fey';
eq('other bloodlines do not ask', dragon(ch), undefined);
const element = function (c) { return E.choiceSlots(c).filter(function (s) { return s.label === 'Element'; })[0]; };
eq('a fey bloodline asks for no element', element(ch), undefined);
ch.choices['Sorcerer|bloodline|1|0'] = 'Elemental';
eq('elemental asks for one of four elements', element(ch) && element(ch).options.map(function (o) { return o.name; }),
  ['Air', 'Earth', 'Fire', 'Water']);
ch.choices['Sorcerer|element|1|0'] = 'Water';
eq('water is cold and swims', element(ch) && element(ch).option && element(ch).option.text,
  'Energy type: Cold. Movement, from 15th level: Swim 60 feet.');
ch = fresh([{ cls: 'Oracle', n: 3 }]); ch.choices['Oracle|mystery|1|0'] = 'Battle';
eq('revelations come from the mystery', E.choiceSlots(ch).filter(function (s) { return s.label === 'Revelation'; })
  .map(function (s) { return s.options.length > 0 && s.list; }), ['revelation:Battle', 'revelation:Battle']);
ch = fresh([{ cls: 'Wizard', n: 1 }]); ch.choices['Wizard|school|1|0'] = 'Universalist';
eq('a universalist has no opposition schools', labels(ch), ['Arcane school 1', 'Arcane bond 1']);
const warns = function (c) { return E.validate(c, E.derive(c)).filter(function (w) { return w.sev === 'warn' && w.where === 'Class'; }).length; };
ch = fresh([{ cls: 'Cleric', n: 1 }]); ch.choices = { 'Cleric|domain|1|0': 'Air', 'Cleric|domain|1|1': 'Air' };
eq('the same domain twice is warned', warns(ch), 1);
ch = fresh();
E.levelUp(ch, { cls: 'Rogue' }); E.levelUp(ch, { cls: 'Rogue' }); ch.choices['Rogue|rogueTalent|2|0'] = 'Fast Stealth';
E.undoLevel(ch);
eq('undo drops the choice made at that level', ch.choices, {});
const missing = [];
['Alchemist', 'Barbarian', 'Cavalier', 'Cleric', 'Druid', 'Fighter', 'Inquisitor', 'Oracle', 'Paladin', 'Ranger', 'Rogue',
  'Sorcerer', 'Witch', 'Wizard'].forEach(function (cls) {
  const c = fresh([{ cls: cls, n: 7 }]); c.choices['Oracle|mystery|1|0'] = 'Life';
  const slots = E.choiceSlots(c);
  if (!slots.length || slots.some(function (s) { return !s.options.length; })) missing.push(cls);
});
eq('every choosing class has options to choose from', missing, []);

/* ---- the druid run with Hakim ---- */
const druid = function (n, bond) {
  const c = fresh([{ cls: 'Druid', n: n }]);
  c.abilities.base = { str: 11, dex: 8, con: 13, int: 13, wis: 17, cha: 15 };
  if (bond) c.choices['Druid|natureBond|1|0'] = bond;
  return c;
};
const skill = function (c, name) { return E.derive(c).skills.filter(function (s) { return s.name === name; })[0]; };

ch = druid(7);
ch.skills = { Survival: { ranks: 7 }, Perception: { ranks: 7 } };
eq('Nature Sense adds 2 to Survival', skill(ch, 'Survival').total, 7 + 3 + 3 + 2);
eq('and to Knowledge (nature) with no ranks', skill(ch, 'Knowledge (nature)').total, 1 + 2);
eq('but to nothing else', skill(ch, 'Perception').total, 7 + 3 + 3);
eq('no Nature Sense without a druid level', skill(fresh([{ cls: 'Ranger', n: 2 }]), 'Survival').classBonus, 0);

const slots = function (c) { return E.derive(c).casting[0].slots; };
eq('a druid with no domain', slots(druid(7)), { 0: 4, 1: 5, 2: 4, 3: 3, 4: 1 });
eq('a companion gives no domain slot', slots(druid(7, 'Animal companion')), { 0: 4, 1: 5, 2: 4, 3: 3, 4: 1 });
eq('a domain gives one more slot a level', slots(druid(7, 'Weather')), { 0: 4, 1: 6, 2: 5, 3: 4, 4: 2 });
eq('and lists its spells up to the level castable', E.derive(druid(5, 'Weather')).casting[0].domain.spells,
  [{ level: 1, name: 'obscuring mist' }, { level: 2, name: 'fog cloud' }, { level: 3, name: 'call lightning' }]);
eq('every druid domain lists four spells', ['Air', 'Animal', 'Earth', 'Fire', 'Plant', 'Water', 'Weather']
  .filter(function (d) { return E.druidDomain(druid(7, d)).spells.length !== 4; }), []);

ch = druid(3);
const dcOf = function (c, name) { return E.spellDC(c, E.derive(c).casting[0], D.SPELL_BY_NAME[name]); };
ch.feats = [{ name: 'Spell Focus', choice: ' conjuration ' }];
eq('Spell Focus raises its school', dcOf(ch, 'Cure Light Wounds'), 15);
eq('and no other', dcOf(ch, 'Entangle'), 14);
ch.feats.push({ name: 'Greater Spell Focus', choice: 'Conjuration' });
eq('Greater Spell Focus raises it again', dcOf(ch, 'Cure Light Wounds'), 16);

eq('flat-footed keeps a Dexterity penalty', E.derive(druid(1)).ac.flatFooted, 9);
ch = druid(1); ch.abilities.base.dex = 16;
eq('and still loses a Dexterity bonus', [E.derive(ch).ac.total, E.derive(ch).ac.flatFooted], [13, 10]);

const problems = function (c, name, choice) { return E.featPrereqProblems(c, E.derive(c), { name: name, choice: choice || '' }); };
eq('a druid can cast, so Spell Focus is met', problems(druid(3), 'Spell Focus'), []);
eq('a fighter cannot', problems(fresh([{ cls: 'Fighter', n: 3 }]), 'Spell Focus'), ['needs the ability to cast spells.']);
eq('Natural Spell is met with wild shape', problems(druid(5), 'Natural Spell'), []);
eq('and not before it', problems(druid(3), 'Natural Spell'), ['needs the wild shape class feature.']);
ch = druid(7); ch.feats = [{ name: 'Spell Focus', choice: 'Conjuration' }];
eq('Augment Summoning is met', problems(ch, 'Augment Summoning'), []);
ch.feats[0].choice = 'Evocation';
eq('the wrong school is named', problems(ch, 'Augment Summoning'), ['needs Spell Focus (conjuration).']);
eq('with no Spell Focus it is said once', problems(druid(7), 'Augment Summoning'), ['needs the Spell Focus feat.']);

ch = druid(1); ch.hp.current = 5;
const hurt = function () { return E.derive(ch).hp.max - ch.hp.current; };
const before = hurt();
E.levelUp(ch, { cls: 'Druid', favored: 'hp' });
eq('a typed current total rises with the level', hurt(), before);
ch = druid(1); E.levelUp(ch, { cls: 'Druid' });
eq('a blank one stays blank', ch.hp.current, null);

/* ---- Alchemist (2026-12-23, found levelling Brock) ---- */
const alch = function (n) { const c = fresh([{ cls: 'Alchemist', n: n }]); c.abilities.base.int = 16; return c; };
const feature = function (name) { return D.CLASS_BY_NAME.Alchemist.features.filter(function (f) { return f.name === name; })[0]; };
eq('mutagen gives +2 natural armor', /\+2 natural armor/.test(feature('Mutagen').text), true);
eq('Brew Potion is a listed feature', !!feature('Brew Potion'), true);
eq('and counts as a feat held', [E.hasFeat(alch(1), 'Brew Potion'), E.hasFeat(alch(1), 'Throw Anything')], [true, true]);
eq('taking no slot', E.featsEarned(alch(1)), 2);
eq('not for another class', E.hasFeat(druid(3), 'Brew Potion'), false);
eq('picking it again is named', problems(alch(1), 'Brew Potion'), ['is already a free Alchemist feat, so it needs no slot.']);
eq('a druid still needs caster level for it', problems(druid(1), 'Brew Potion'), ['needs caster level 3 (highest is 1).']);

const onList = function (n) { const s = D.SPELL_BY_NAME[n]; return s && s.lv.A !== undefined ? s.lv.A : null; };
eq('no alchemist cantrips', D.SPELLS.filter(function (s) { return s.lv.A === 0; }).map(function (s) { return s.name; }), []);
eq('spells that are not formulae', ['Burning Hands', 'Grease', 'Web', 'Scorching Ray', 'Dispel Magic', 'Slow'].map(onList),
  [null, null, null, null, null, null]);
eq('formulae that were missing', ['Shield', 'Detect Undead', 'Detect Thoughts', 'Undetectable Alignment', 'Heroism', 'Rage',
  'Remove Curse', 'Remove Disease', 'Remove Blindness/Deafness'].map(onList), [1, 1, 2, 2, 3, 3, 3, 3, 3]);
eq('the others stay', ['Cure Light Wounds', 'Barkskin', 'Haste'].map(onList), [1, 2, 3]);

const discoveries = function (c) { return E.choiceSlots(c).filter(function (s) { return s.list === 'discovery'; }); };
ch = alch(5); eq('two discoveries at 5th', discoveries(ch).length, 2);
ch.feats = [{ name: 'Extra Discovery', choice: '' }];
eq('Extra Discovery adds a pick', discoveries(ch).map(function (s) { return s.key; }),
  ['Alchemist|discovery|2|0', 'Alchemist|discovery|4|0', 'Alchemist|discovery|feat|0']);
ch.feats.push({ name: 'Extra Discovery', choice: '' });
eq('once per copy', discoveries(ch).length, 4);
ch = alch(1); ch.feats = [{ name: 'Extra Discovery', choice: '' }];
eq('none before the class has discoveries', discoveries(ch).length, 0);
eq('and the feat says why', problems(ch, 'Extra Discovery'), ['needs the discovery class feature.']);
eq('Extra Discovery is met at 2nd', problems(alch(2), 'Extra Discovery'), []);
eq('Extra Bombs is met', problems(alch(1), 'Extra Bombs'), []);
eq('and not without bombs', problems(druid(3), 'Extra Bombs'), ['needs the bomb class feature.']);
ch = alch(5); ch.skills.Craft = { ranks: 5 };
eq('Master Alchemist is met with 5 Craft ranks', problems(ch, 'Master Alchemist'), []);
ch.skills.Craft.ranks = 4;
eq('and counts them', problems(ch, 'Master Alchemist'), ['needs 5 rank(s) in Craft (has 4).']);

/* a typed current total is damage taken, whatever moves the maximum */
const follow = function (c) { E.followMaxHp(c, E.derive(c).hp.max); return E.derive(c).hp.max - c.hp.current; };
ch = alch(7); ch.hp.current = 30; const dmg = follow(ch); const max0 = E.derive(ch).hp.max;
ch.magic = [{ name: 'Belt of Mighty Constitution +2' }];
eq('a CON item raises the maximum', E.derive(ch).hp.max - max0, 7);
eq('and current follows it', follow(ch), dmg);
eq('once only', follow(ch), dmg);
ch.magic = []; eq('taking it off gives it back', [follow(ch), ch.hp.current], [dmg, 30]);
E.levelUp(ch, { cls: 'Rogue' }); eq('a level does not move it twice', E.derive(ch).hp.max - ch.hp.current, dmg);
E.undoLevel(ch); eq('undo restores the total', [ch.hp.current, follow(ch)], [30, dmg]);
ch = alch(3); ch.hp.current = null; eq('a blank total is left blank', [E.followMaxHp(ch, 40), ch.hp.current], [false, null]);
ch = alch(3); ch.hp.current = 9; E.followMaxHp(ch, 40);
eq('an older record is measured, not moved', [ch.hp.current, ch.hp.currentOf], [9, 40]);

/* ---- Fighter (2026-12-23, found levelling Testikles) ---- */
const fighter = function (n) {
  const c = fresh([{ cls: 'Fighter', n: n }]);
  c.abilities.base.str = 16; c.abilities.base.dex = 16; c.abilities.base.con = 14;
  return c;
};
const sheet = function (c) { return E.derive(c); };

/* undo keeps what has happened to the character since the level was taken */
ch = fighter(6); E.levelUp(ch, { cls: 'Fighter', favored: 'hp' });
ch.hp.current = sheet(ch).hp.max - 10; ch.hp.currentOf = sheet(ch).hp.max;
ch.hp.temp = 4; ch.hp.nonlethal = 3;
E.undoLevel(ch);
eq('undo keeps the damage', sheet(ch).hp.max - ch.hp.current, 10);
eq('and temporary and nonlethal', [ch.hp.temp, ch.hp.nonlethal], [4, 3]);
eq('and still takes back the favored hp', ch.hp.favoredHp, 0);
ch = fighter(1); ch.hp.current = 5; E.followMaxHp(ch, sheet(ch).hp.max);
E.levelUp(ch, { cls: 'Fighter' }); ch.hp.current = null; delete ch.hp.currentOf; E.undoLevel(ch);
eq('healed since the level stays healed', ch.hp.current, null);

/* armor training */
const worn = function (n, armor) { const c = fighter(n); c.armor = armor; return sheet(c); };
eq('no training at 2nd', [worn(2, 'Half-plate').ac.maxDex, worn(2, 'Breastplate').speed], [0, 20]);
eq('max dex rises at 3rd and 7th',
  [worn(3, 'Half-plate').ac.maxDex, worn(6, 'Half-plate').ac.maxDex, worn(7, 'Half-plate').ac.maxDex], [1, 1, 2]);
eq('and reaches AC', worn(7, 'Half-plate').ac.dex, 2);
eq('medium armor at full speed from 3rd', [worn(3, 'Breastplate').speed, worn(3, 'Half-plate').speed], [30, 20]);
eq('heavy from 7th', [worn(6, 'Full plate').speed, worn(7, 'Full plate').speed], [20, 30]);
eq('no armor, no cap', worn(7, 'None').ac.maxDex, null);
ch = fighter(7); ch.armor = 'Breastplate'; ch.items = [{ name: 'anvil', qty: 1, w: 120 }];
eq('a load still slows', sheet(ch).speed, 20);
ch = fresh([{ cls: 'Barbarian', n: 2 }]); ch.armor = 'Breastplate';
eq('a barbarian keeps fast movement in medium', sheet(ch).speed, 30);
ch = fresh([{ cls: 'Cleric', n: 7 }]); ch.armor = 'Breastplate';
eq('a cleric stays slowed', sheet(ch).speed, 20);

/* weapon training */
const armed = function (n, group, names) {
  const c = fighter(n);
  c.weapons = names.map(function (x) { return { name: x, qty: 1 }; });
  if (group) c.choices = { 'Fighter|weaponTraining|5|0': group };
  return sheet(c).weapons.map(function (w) { return [w.attack, w.damageBonus]; });
};
const plain = armed(5, '', ['Spear', 'Longsword', 'Shortbow']);
eq('weapon training adds to its own group', armed(5, 'Spears', ['Spear', 'Longsword', 'Shortbow']),
  [[plain[0][0] + 1, plain[0][1] + 1], plain[1], plain[2]]);
eq('ranged groups too', armed(5, 'Bows', ['Shortbow'])[0], [plain[2][0] + 1, plain[2][1] + 1]);
eq('not before 5th', armed(4, 'Spears', ['Spear']), armed(4, '', ['Spear']));
eq('every group offered has weapons', D.CHOICES.weaponTraining.map(function (o) { return o.name; })
  .filter(function (g) { return !((D.WEAPON_GROUPS || {})[g] || []).length; }), []);
eq('and every one is in the weapon table', [].concat.apply([], Object.keys(D.WEAPON_GROUPS || {})
  .map(function (g) { return D.WEAPON_GROUPS[g]; })).filter(function (n) { return !D.WEAPON_BY_NAME[n]; }), []);

/* Fighter level prerequisites */
ch = fighter(4); ch.feats = [{ name: 'Weapon Focus', choice: 'Spear' }];
eq('fighter level 4 is checked', problems(ch, 'Weapon Specialization', 'Spear'), []);
ch = fighter(3); ch.feats = [{ name: 'Weapon Focus', choice: 'Spear' }];
eq('and refused below it', problems(ch, 'Weapon Specialization', 'Spear'), ['needs Fighter level 4 (is 3).']);
eq('6th', [problems(fighter(6), 'Disruptive'), problems(fighter(5), 'Disruptive')],
  [[], ['needs Fighter level 6 (is 5).']]);

/* class proficiency counts as the proficiency feat */
eq('a fighter has Shield Proficiency', problems(fighter(1), 'Shield Focus'), []);
eq('and tower shields, and armor', [problems(fighter(1), 'Tower Shield Proficiency'),
  problems(fighter(1), 'Armor Proficiency, Heavy')], [[], []]);
eq('a wizard does not', problems(fresh([{ cls: 'Wizard', n: 3 }]), 'Shield Focus'),
  ['needs the Shield Proficiency feat.']);
eq('a cleric has no tower shields', problems(fresh([{ cls: 'Cleric', n: 3 }]), 'Tower Shield Proficiency'), []);

/* the weapon typed beside Weapon Focus */
const focused = function (choice) {
  const c = fighter(4); c.weapons = [{ name: 'Spear', qty: 1 }, { name: 'Sword, short', qty: 1 }];
  c.feats = [{ name: 'Weapon Focus', choice: choice }, { name: 'Weapon Specialization', choice: choice }];
  return c;
};
const hit = function (choice, i) { const w = sheet(focused(choice)).weapons[i]; return [w.attack, w.damageBonus]; };
eq('case and spaces do not matter', [hit('spear', 0), hit(' SPEAR ', 0)], [hit('Spear', 0), hit('Spear', 0)]);
eq('either word order', [hit('short sword', 1), hit('shortsword', 1)], [hit('Sword, short', 1), hit('Sword, short', 1)]);
eq('and it does add', [hit('spear', 0)[0] - hit('', 0)[0], hit('spear', 0)[1] - hit('', 0)[1]], [1, 2]);
eq('spear is not shortspear', hit('shortspear', 0), hit('', 0));
const said = function (choice) {
  const c = focused(choice); c.feats.length = 1;
  return E.validate(c, sheet(c)).filter(function (w) { return /adds nothing/.test(w.msg || w.text || ''); }).length;
};
eq('a blank or unknown weapon is pointed out', [said(''), said('pointy stick')], [1, 1]);
eq('a real one is not', [said('spear'), said('Longbow'), said('ray')], [0, 0, 0]);
ch = fighter(1); ch.weapons = [{ name: 'Whip', qty: 1 }]; ch.feats = [{ name: 'Exotic Weapon Proficiency', choice: 'whip' }];
eq('proficiency by typed name too', sheet(ch).weapons[0].proficient, true);

/* Shield Focus is a shield bonus: nothing without a shield, and never against touch */
const shielded = function (shield, names) {
  const c = fighter(8); c.shield = shield; c.feats = names.map(function (n) { return { name: n, choice: '' }; });
  const a = sheet(c).ac; return [a.total, a.touch, a.flatFooted];
};
const bare = shielded('None', []), held = shielded('Shield, heavy steel', []);
eq('no shield, no bonus', shielded('None', ['Shield Focus']), bare);
eq('with a shield it adds 1, not to touch', shielded('Shield, heavy steel', ['Shield Focus']), [held[0] + 1, held[1], held[2] + 1]);
eq('greater adds another', shielded('Shield, heavy steel', ['Shield Focus', 'Greater Shield Focus']),
  [held[0] + 2, held[1], held[2] + 2]);
eq('Dodge still counts', shielded('None', ['Dodge']), [bare[0] + 1, bare[1] + 1, bare[2]]);

/* ---- Barbarian run (Laaar), 2026-12-23 ---- */
(function () {
  const barb = function (n, over) {
    const c = fresh([{ cls: 'Barbarian', n: n }]);
    c.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 };
    return Object.assign(c, over || {});
  };
  const warns = function (c, re) {
    return E.derive(c).warnings.map(function (w) { return w.msg; }).filter(function (m) { return re.test(m); });
  };

  /* uncanny dodge */
  let d = E.derive(barb(2, { armor: 'Chain shirt' }));
  eq('uncanny dodge keeps DEX flat-footed', [d.ac.total, d.ac.flatFooted], [16, 16]);
  eq('and in flat CMD', E.flatCmd ? E.flatCmd(d) : null, d.cmd);
  d = E.derive(barb(1, { armor: 'Chain shirt' }));
  eq('a 1st level Barbarian has none yet', [d.ac.flatFooted, E.flatCmd ? E.flatCmd(d) : null], [14, d.cmd - 2]);
  const dodger = barb(2); dodger.feats = [{ name: 'Dodge' }];
  d = E.derive(dodger);
  eq('dodge bonuses stay with DEX', d.ac.flatFooted, 13);
  eq('Rogue 4 has it too', E.derive(Object.assign(fresh([{ cls: 'Rogue', n: 4 }]),
    { abilities: barb(1).abilities })).ac.flatFooted, 12);

  /* Extra Rage Power and the three rage prerequisites */
  const extra = barb(2);
  extra.feats = [{ name: 'Extra Rage Power' }, { name: 'Extra Rage' }, { name: 'Raging Vitality' }];
  extra.abilities.base.con = 15;
  eq('Extra Rage Power adds a pick', E.choiceSlots(extra).filter(function (s) { return s.list === 'ragePower'; }).length, 2);
  eq('rage prerequisites are settled', warns(extra, /check by hand/), []);
  extra.levels = [{ cls: 'Barbarian', n: 1 }];
  eq('rage power feat wants Barbarian 2', warns(extra, /rage power class feature/i).length, 1);
  eq('rage is there at 1st', warns(extra, /needs the rage class feature/), []);

  /* repeats */
  const picks = function (n, names) {
    const c = barb(n); c.choices = {};
    names.forEach(function (v, i) { c.choices['Barbarian|ragePower|' + (2 * i + 2) + '|0'] = v; });
    return c;
  };
  eq('Swift Foot three times is legal', warns(picks(6, ['Swift Foot', 'Swift Foot', 'Swift Foot']), /Swift Foot/), []);
  const four = picks(6, ['Swift Foot', 'Swift Foot', 'Swift Foot']);
  four.feats = [{ name: 'Extra Rage Power' }]; four.choices['Barbarian|ragePower|feat|0'] = 'Swift Foot';
  eq('a fourth is not', warns(four, /3 times at most/).length, 1);
  eq('Superstition twice still warns', warns(picks(4, ['Superstition', 'Superstition']), /chosen twice/).length, 1);

  /* chains and levels */
  eq('a totem needs its lesser', warns(picks(6, ['Beast Totem']), /needs Beast Totem, Lesser/).length, 1);
  eq('and is quiet with it', warns(picks(6, ['Beast Totem, Lesser', 'Superstition', 'Beast Totem']), /first\./), []);
  eq('Witch Hunter needs Superstition', warns(picks(2, ['Witch Hunter']), /needs Superstition/).length, 1);
  eq('Spellbreaker is 12th', warns(picks(6, ['Spellbreaker']), /level 12/).length, 1);
  eq('Greater Spirit Totem is 10th', warns(picks(6, ['Spirit Totem, Greater']), /level 10/).length, 1);
  const names = D.CHOICES.ragePower.map(function (o) { return o.name; });
  Object.keys(E.CHOICE_NEEDS ? E.CHOICE_NEEDS.ragePower : { missing: 'table' }).forEach(function (k) {
    eq('chain names are on the list: ' + k, [names.indexOf(k) >= 0, names.indexOf((E.CHOICE_NEEDS || { ragePower: {} }).ragePower[k]) >= 0], [true, true]);
  });

  /* gear without proficiency */
  const atk = function (c) { const x = E.derive(c); return [x.melee, x.ranged, x.cmb, x.weapons[0].attack]; };
  const axe = [{ name: 'Greataxe' }];
  const bare = atk(barb(4, { weapons: axe }));
  const less = function (n) { return bare.map(function (v) { return v - n; }); };
  eq('full plate without proficiency', atk(barb(4, { weapons: axe, armor: 'Full plate' })), less(6));
  eq('masterwork eases it by 1', atk(barb(4, { weapons: axe, armor: 'Full plate', armorMw: true })), less(5));
  const trained = barb(4, { weapons: axe, armor: 'Full plate' }); trained.feats = [{ name: 'Armor Proficiency, Heavy' }];
  eq('the feat removes it', atk(trained), bare);
  eq('medium armor costs a Barbarian nothing', atk(barb(4, { weapons: axe, armor: 'Breastplate' })), bare);
  eq('tower shield: -10 untrained and its own -2', atk(barb(4, { weapons: axe, shield: 'Shield, tower' })), less(12));
  eq('tower shield is warned', warns(barb(4, { shield: 'Shield, tower' }), /Not proficient with this shield/).length, 1);
  const fighter = fresh([{ cls: 'Fighter', n: 4 }]); fighter.shield = 'Shield, tower'; fighter.weapons = axe;
  d = E.derive(fighter);
  eq('a Fighter only takes the -2', d.melee, d.babBase + d.mods.str - 2);
  eq('a Druid may carry a wooden shield', warns(Object.assign(fresh([{ cls: 'Druid', n: 1 }]),
    { shield: 'Shield, heavy wooden' }), /Not proficient/), []);

  /* thrown weapons; STR is 18 here, the 16 above plus the blank sheet's +2 */
  const dmg = function (w, over) { return E.derive(barb(1, Object.assign({ weapons: [w] }, over || {}))).weapons[0].damage; };
  eq('a javelin adds STR', dmg({ name: 'Javelin' }), '1d6 +4');
  eq('half in the off hand', dmg({ name: 'Dart', offHand: true }), '1d4 +2');
  eq('a longbow still does not', dmg({ name: 'Longbow' }), '1d8');
  eq('a composite bow adds it once', dmg({ name: 'Longbow, composite' }), '1d8 +4');
  eq('a sling adds it once', dmg({ name: 'Sling' }), '1d4 +4');

  /* two hands */
  const prof = function (name, hands) { return E.derive(barb(1, { weapons: [{ name: name, hands: hands }] })).weapons[0].proficient; };
  eq('bastard sword', [prof('Sword, bastard', 'one'), prof('Sword, bastard', 'two')], [false, true]);
  eq('dwarven waraxe', [prof('Waraxe, dwarven', 'one'), prof('Waraxe, dwarven', 'two')], [false, true]);
  eq('two hands do not teach a Wizard', E.derive(Object.assign(fresh([{ cls: 'Wizard', n: 1 }]),
    { weapons: [{ name: 'Sword, bastard', hands: 'two' }] })).weapons[0].proficient, false);

  /* Fleet */
  const fleet = function (over) { const c = barb(1, over); c.feats = [{ name: 'Fleet' }]; return E.derive(c).speed; };
  eq('Fleet unarmored and light', [fleet({}), fleet({ armor: 'Chain shirt' })], [45, 45]);
  eq('not in medium or heavy', [fleet({ armor: 'Breastplate' }), fleet({ armor: 'Full plate' })], [30, 20]);
  eq('not under a load', fleet({ items: [{ name: 'stones', qty: 1, w: 150 }] }), 30);

  /* Intimidating Prowess */
  const loud = barb(1); loud.feats = [{ name: 'Intimidating Prowess' }];
  eq('Intimidating Prowess adds STR', E.derive(loud).skills.filter(function (s) { return s.name === 'Intimidate'; })[0].total, 4);
})();

console.log('\nLevel-up tests' + (MUT ? '  [MUTATION: ' + MUT + ']' : ''));
console.log('  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); });
process.exit(fails.length ? 1 : 0);
