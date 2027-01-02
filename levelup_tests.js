/* Level order, level up / undo, pregame identity, and the generated feat and spell lists.
     node levelup_tests.js                      must pass
     node levelup_tests.js --mutate=<order|undo|identity|dupes|choices|switches|block>   must fail */
global.window = {};
['core', 'classes', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'choices', 'companions']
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
if (MUT === 'switches') { E.activeState = function () { return { rage: false, mutagen: '', powerAttack: false }; }; }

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
/* a 1st-level slot was still open, and 3 ranks fit a 3rd-level character: both stay */
eq('undo keeps what still fits one level lower', [ch.feats.length, (ch.skills.Heal || {}).ranks], [1, 3]);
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
eq('two domains for a cleric', labels(fresh([{ cls: 'Cleric', n: 1 }])), ['Domain 1', 'Domain 1', 'Channel energy 1']);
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

/* ---------------------------------------------- leftover faults, 2026-12-23 */
(function () {
  const make = function (cls, n, over) { return Object.assign(fresh([{ cls: cls, n: n }]), over || {}); };
  const profOf = function (cls, name) { return E.derive(make(cls, 1, { weapons: [{ name: name }] })).weapons[0].proficient; };

  /* 1 */
  eq('short sword by name', ['Rogue', 'Bard', 'Monk'].map(function (c) { return profOf(c, 'Sword, short'); }), [true, true, true]);
  eq('monk crossbows', ['Crossbow, light', 'Crossbow, heavy'].map(function (n) { return profOf('Monk', n); }), [true, true]);
  eq('rogue hand crossbow, wizard crossbows', [profOf('Rogue', 'Crossbow, hand'), profOf('Wizard', 'Crossbow, light'), profOf('Rogue', 'Shortbow, composite')], [true, true, true]);
  eq('a club is not the Greatclub, a spear not the Longspear', [profOf('Wizard', 'Greatclub'), profOf('Druid', 'Longspear')], [false, false]);

  /* 2 */
  const monk = make('Monk', 4); monk.abilities.base.wis = 16;
  const md = E.derive(monk);
  eq('monk bonus stays when flat-footed, and is in CMD', [md.ac.monk, md.ac.flatFooted, md.cmd - md.babBase], [4, 14, 15]);

  /* 3 */
  const acp = function (over) { return E.derive(make('Fighter', 3, over)).acp; };
  eq('armor training: armor only', [acp({ armor: 'Breastplate' }), acp({ shield: 'Shield, heavy wooden' }),
    acp({ armor: 'Breastplate', shield: 'Shield, heavy wooden' }), acp({ items: [{ name: 'x', qty: 1, w: 80 }] })], [-3, -2, -5, -3]);

  /* 4 */
  const barb = make('Barbarian', 4); barb.feats = [{ name: 'Extra Rage', choice: '' }, { name: 'Extra Rage', choice: '' }];
  const dup = function (c) { return E.derive(c).warnings.filter(function (w) { return /Duplicate feat/.test(w.msg); }).length; };
  eq('Extra Rage twice is allowed', dup(barb), 0);
  const tough = make('Barbarian', 3); tough.feats = [{ name: 'Toughness' }, { name: 'Toughness' }];
  eq('Toughness twice is not', dup(tough), 1);
  ['Extra Rage Power', 'Extra Bombs', 'Extra Discovery', 'Fleet', 'Extra Ki'].forEach(function (n) {
    eq(n + ' repeats', !!D.FEAT_BY_NAME[n].stacks, true);
  });
  const rogue = make('Rogue', 2); rogue.feats = [{ name: 'Extra Rogue Talent' }, { name: 'Extra Rogue Talent' }];
  eq('each Extra Rogue Talent adds a talent', E.choiceSlots(rogue).filter(function (s) { return s.list === 'rogueTalent'; }).length, 3);

  /* 5 */
  const late = make('Cleric', 1);
  eq('1st-level favored bonus is owed', E.favoredOwed(late), 1);
  eq('and said', E.derive(late).warnings.some(function (w) { return /Favored class bonus/.test(w.msg); }), true);
  E.levelUp(late, { cls: 'Cleric', favored: 'hp', first: 'rank' });
  eq('taken with the next level', [E.favoredOwed(late), late.hp.favoredHp, late.favoredSkillRanks], [0, 1, 1]);
  E.undoLevel(late);
  eq('undo keeps the 1st-level bonus', [late.hp.favoredHp, late.favoredSkillRanks], [0, 1]);

  /* 6 */
  const u = fresh();
  E.levelUp(u, { cls: 'Sorcerer', favored: 'hp' });
  E.levelUp(u, { cls: 'Sorcerer', hp: 4, favored: 'hp' });
  u.choices['Sorcerer|bloodline|1|0'] = 'Arcane';
  u.feats = [{ name: 'Toughness' }, { name: 'Dodge' }];
  u.skills.Spellcraft = { ranks: 2 };
  E.undoLevel(u);
  eq('a 1st-level choice and feats made since stay', [u.choices['Sorcerer|bloodline|1|0'], u.feats.length], ['Arcane', 2]);
  eq('ranks come down to the cap', (u.skills.Spellcraft || {}).ranks, 1);
  const t = fresh();
  E.levelUp(t, { cls: 'Barbarian' });
  E.levelUp(t, { cls: 'Barbarian' });
  t.feats = [{ name: 'Toughness' }, { name: 'Dodge' }];
  E.levelUp(t, { cls: 'Barbarian' });
  t.feats.push({ name: 'Power Attack' });
  t.choices['Barbarian|ragePower|2|0'] = 'Swift Foot';
  t.hp.current = 20;
  eq('the preview names what goes', E.undoPreview(t), ['Feats: Power Attack']);
  eq('the preview changes nothing', [E.totalLevel(t), t.feats.length], [3, 3]);
  E.undoLevel(t); E.undoLevel(t);
  eq('a choice goes with its own level', Object.keys(t.choices).length, 0);
  eq('and feats past the count', t.feats.map(function (f) { return f.name; }), ['Toughness', 'Dodge']);

  /* 8 */
  const sz = make('Fighter', 1, { weapons: [{ name: 'Sickle', seized: true }], items: [{ name: 'x (seized)', qty: 2, w: 10, c: 5, seized: true }],
    magic: [{ name: 'orb (seized)', w: 3, c: 100, seized: true }] });
  eq('seized gear weighs nothing and is worth nothing', [E.totalWeight(sz), E.gearValue(sz)], [0, 0]);

  /* 9 */
  const skill = function (choice, name) {
    const c = make('Wizard', 1); c.feats = [{ name: 'Skill Focus', choice: choice }];
    return E.derive(c).skills.filter(function (s) { return s.name === name; })[0].feat;
  };
  eq('Skill Focus by a loose name', [skill('perception', 'Perception'), skill(' Sense  motive ', 'Sense Motive'),
    skill('arcana', 'Knowledge (arcana)'), skill('Craft (alchemy)', 'Craft')], [3, 3, 3, 3]);
  eq('an unknown skill is said', /no skill is called/.test(E.featChoiceProblem(fresh(), { name: 'Skill Focus', choice: 'juggling' })), true);

  /* 10 */
  const over = function (lb) { return E.derive(make('Fighter', 1, { items: [{ name: 'x', qty: 1, w: lb }] })).warnings
    .filter(function (w) { return /over the heavy load/.test(w.msg); }).length; };
  eq('warns only above heavy', [over(130), over(131)], [0, 1]);   /* STR 12: heavy limit 130 */

  /* 11 */
  const blow = function (str, arduin) {
    const c = make('Fighter', 2); c.abilities.base.str = str - 2;
    c.feats = [{ name: 'Power Attack' }, { name: 'Improved Bull Rush' }];
    if (arduin) c.arduin = { title: 'Awesome Future', text: 'you can take the Awesome Blow monsterous feat', mods: {} };
    return E.featPrereqProblems(c, E.derive(c), { name: 'Awesome Blow' });
  };
  eq('Awesome Future opens Awesome Blow at STR 20', blow(20, true), []);
  eq('not below 20', blow(18, true), ['needs STR 20 (has 18).']);
  eq('without it, a Human cannot', blow(20, false), ['needs STR 25 (has 20).', 'needs Large size or larger.']);
  /* 16 */
  const axe = function (hands, arduin) {
    const c = make('Barbarian', 1, { weapons: [{ name: 'Greataxe', hands: hands }] });
    c.abilities.base.str = 16;
    if (arduin) c.arduin = { title: 'Big Hands', text: 'Gain the Jotungrip feature', mods: {} };
    const d = E.derive(c);
    return [d.weapons[0].attack, d.weapons[0].damage, d.warnings.some(function (w) { return /needs two hands/.test(w.msg); })];
  };
  eq('Jotungrip: one hand at -2, STR once', [axe('one', true), axe('two', true)], [[3, '1d12 +4', false], [5, '1d12 +6', false]]);
  eq('without it the sheet says why', axe('one', false)[2], true);

  /* 19 */
  eq('a Druid knows Druidic', [E.classLanguages(make('Druid', 1)).map(function (l) { return l.name; }), E.classLanguages(make('Cleric', 1))], [['Druidic'], []]);

  /* 20 */
  const ftr = make('Fighter', 1); ftr.feats = [{ name: 'Toughness' }, { name: 'Iron Will' }, { name: 'Great Fortitude' }];
  eq('a Fighter bonus slot takes combat feats only', E.derive(ftr).warnings.some(function (w) { return /not combat feats/.test(w.msg); }), true);
  ftr.feats[2] = { name: 'Dodge' };
  eq('and is content with one', [E.derive(ftr).warnings.some(function (w) { return /not combat feats/.test(w.msg); }), E.featSplit(ftr).bonusUsed], [false, 1]);
})();

/* ---- switches, daily uses, alchemist formulae (2026-12-23, leftover items 12-15, 21) ---- */
(function () {
  const t = function (label, fn, want) {
    let got; try { got = fn(); } catch (e) { got = 'threw: ' + e.message; }
    eq(label, got, want);
  };
  const pc = function (levels, abil, extra) {
    const c = fresh(levels);
    Object.assign(c.abilities.base, abil || {});
    return Object.assign(c, extra || {});
  };
  const on = function (c, active) { return Object.assign({}, c, { active: active }); };
  const skill = function (d, name) { return d.skills.filter(function (s) { return s.name === name; })[0]; };

  /* 13 rage */
  const barb = pc([{ cls: 'Barbarian', n: 7 }], { str: 14, con: 14 });
  const nums = function (c) { const d = E.derive(c);
    return [d.abilities.str, d.hp.max, d.melee, d.saves.fort.total, d.saves.will.total, d.ac.total, d.ac.touch, d.cmd]; };
  t('not raging', function () { return nums(barb); }, [16, 75, 10, 8, 2, 10, 10, 20]);
  t('raging', function () { return nums(on(barb, { rage: true })); }, [20, 89, 12, 10, 4, 8, 8, 20]);
  t('rage rounds: 4 + CON + 2 a level, +6 per Extra Rage, none from raging', function () {
    const c = pc([{ cls: 'Barbarian', n: 7 }], { con: 14 }, { feats: [{ name: 'Extra Rage' }, { name: 'Extra Rage' }] });
    return [E.derive(barb).uses.rageRounds, E.derive(c).uses.rageRounds, E.derive(on(c, { rage: true })).uses.rageRounds];
  }, [19, 31, 31]);
  t('Raging Vitality: +6 CON', function () {
    return E.derive(on(pc([{ cls: 'Barbarian', n: 3 }], { con: 14 }, { feats: [{ name: 'Raging Vitality' }] }), { rage: true })).abilities.con;
  }, 22);
  t('skills while raging', function () { const d = E.derive(on(barb, { rage: true }));
    return ['Perception', 'Intimidate', 'Ride', 'Stealth', 'Diplomacy'].map(function (n) { return skill(d, n).usable; });
  }, [true, true, true, false, false]);
  t('a prerequisite reads the unraged score', function () {
    const c = on(pc([{ cls: 'Barbarian', n: 1 }], { str: 9 }, { feats: [{ name: 'Power Attack' }] }), { rage: true });
    const d = E.derive(c);
    return [d.abilities.str, E.featPrereqProblems(c, d, c.feats[0]),
      d.warnings.some(function (w) { return /needs STR 13 \(has 11\)/.test(w.msg); })];
  }, [15, ['needs STR 13 (has 11).'], true]);
  t('current HP goes up with rage and back down', function () {
    const c = pc([{ cls: 'Barbarian', n: 7 }], { con: 14 });
    const step = function () { E.followMaxHp(c, E.derive(c).hp.max); return c.hp.current; };
    c.hp.current = 50; const a = step(); c.active = { rage: true }; const b = step(); c.active = {}; return [a, b, step()];
  }, [50, 64, 50]);
  t('DR 1 at 7th, Increased Damage Reduction only while raging', function () {
    const c = pc([{ cls: 'Barbarian', n: 7 }], {}, { choices: { 'Barbarian|ragePower|2|0': 'Increased Damage Reduction' } });
    return [E.derive(c).defense.dr, E.derive(on(c, { rage: true })).defense.dr, E.derive(pc([{ cls: 'Barbarian', n: 6 }])).defense.dr];
  }, [1, 2, 0]);
  t('the rage switch does nothing without rage', function () {
    return E.derive(on(pc([{ cls: 'Fighter', n: 1 }]), { rage: true })).abilities.str;
  }, 12);

  /* 12 bombs, 15 mutagen */
  const alc = pc([{ cls: 'Alchemist', n: 5 }], { int: 16, str: 14 });
  const bomb = function (c) { const b = E.derive(c).uses.bombs; return [b.perDay, b.attack, b.damage, b.splash, b.dc, b.range]; };
  t('bombs', function () { return bomb(alc); }, [8, 4, '3d6 +3', 6, 15, 20]);
  t('Extra Bombs and Weapon Focus (bomb)', function () {
    const c = pc([{ cls: 'Alchemist', n: 5 }], { int: 16 }, { feats: [{ name: 'Extra Bombs' }, { name: 'Weapon Focus', choice: 'Bombs' }] });
    return bomb(c).slice(0, 2).concat(E.featChoiceProblem(c, c.feats[1]));
  }, [10, 5, '']);
  t('a Strength mutagen: scores and natural armor', function () {
    const d = E.derive(on(alc, { mutagen: 'str' }));
    return [d.abilities.str, d.abilities.int, d.ac.total - E.derive(alc).ac.total, d.ac.touch - E.derive(alc).ac.touch];
  }, [20, 14, 2, 0]);
  t('bomb damage and DC follow the lowered INT, uses do not', function () { return bomb(on(alc, { mutagen: 'str' })); },
    [8, 4, '3d6 +2', 5, 14, 20]);
  t('nor do extract slots or skill ranks', function () {
    const c = pc([{ cls: 'Alchemist', n: 5 }], { int: 14 }), m = on(c, { mutagen: 'str' });
    return [JSON.stringify(E.derive(m).casting[0].slots) === JSON.stringify(E.derive(c).casting[0].slots),
      E.derive(m).skillRanks.total - E.derive(c).skillRanks.total, E.derive(m).casting[0].abilityMod];
  }, [true, 0, 1]);
  t('Poison Resistance, Bravery and trap sense', function () {
    return [E.defenses(pc([{ cls: 'Alchemist', n: 2 }])).saves, E.defenses(alc).saves,
      E.defenses(pc([{ cls: 'Fighter', n: 6 }])).saves,
      E.defenses(pc([{ cls: 'Barbarian', n: 3 }, { cls: 'Rogue', n: 6 }])).ac];
  }, [['+2 on saves against poison'], ['+4 on saves against poison'], ['+2 Will against fear'], ['+3 dodge AC against traps', 'cannot be flanked (improved uncanny dodge, from two classes)']]);

  /* 14 wild shape and wild empathy */
  t('wild shape uses', function () {
    return [3, 4, 6].map(function (n) { return E.derive(pc([{ cls: 'Druid', n: n }])).uses.wildShape || null; });
  }, [null, { perDay: 1, hours: 4 }, { perDay: 2, hours: 6 }]);
  t('wild empathy, each class on its own level', function () {
    return E.derive(pc([{ cls: 'Druid', n: 4 }, { cls: 'Ranger', n: 1 }], { cha: 14 })).uses.wildEmpathy;
  }, [{ cls: 'Druid', total: 6 }, { cls: 'Ranger', total: 3 }]);

  /* 15 Power Attack */
  const pa = pc([{ cls: 'Fighter', n: 4 }], { str: 14 }, { feats: [{ name: 'Power Attack' }], weapons: [
    { name: 'Longsword' }, { name: 'Greatsword' }, { name: 'Sword, short', offHand: true }, { name: 'Shortbow' },
    { name: 'Dagger', hands: 'two' }] });
  const lines = function (c) { return E.derive(c).weapons.map(function (w) { return [w.attack, w.damageBonus]; }); };
  t('Power Attack off', function () { return lines(pa); }, [[7, 3], [7, 4], [7, 1], [4, 0], [7, 4]]);
  t('Power Attack on', function () { return lines(on(pa, { powerAttack: true })); }, [[5, 7], [5, 10], [5, 3], [4, 0], [5, 8]]);
  t('it takes CMB, not CMD', function () { const a = E.derive(pa), b = E.derive(on(pa, { powerAttack: true }));
    return [a.cmb - b.cmb, a.cmd - b.cmd, a.melee - b.melee, a.ranged - b.ranged]; }, [2, 0, 2, 0]);
  t('a Jotungrip weapon counts as one-handed', function () {
    const c = pc([{ cls: 'Fighter', n: 4 }], { str: 14 }, { feats: [{ name: 'Power Attack' }], weapons: [{ name: 'Greataxe', hands: 'one' }],
      arduin: { title: 'Big Hands', text: 'Gain the Jotungrip feature', mods: {} } });
    return lines(on(c, { powerAttack: true }))[0][1];
  }, 7);

  /* 21 alchemist 4th-level formulae, against aonprd.com */
  const lvA = function (n) { const s = D.SPELL_BY_NAME[n]; return s && s.lv.A !== undefined ? s.lv.A : null; };
  t('wizard spells that are not formulae', function () {
    return ['Black Tentacles', 'Dimension Door', 'Enervation', 'Ice Storm', 'Resilient Sphere', 'Solid Fog', 'Wall of Fire', 'Wall of Ice'].map(lvA);
  }, [null, null, null, null, null, null, null, null]);
  t('4th-level formulae that were missing', function () {
    return ['Neutralize Poison', 'Air Walk', 'Death Ward', 'Discern Lies', 'Spell Immunity', 'Stoneskin'].map(lvA);
  }, [4, 4, 4, 4, 4, 4]);
})();

/* ---- wild shape forms (item 14): beast shape I and II, elemental body I ---- */
(function () {
  const t = function (label, fn, want) {
    let got; try { got = fn(); } catch (e) { got = 'threw: ' + e.message; }
    eq(label, got, want);
  };
  const druid = function (n, extra) {
    const c = fresh([{ cls: 'Druid', n: n }]);
    Object.assign(c.abilities.base, { str: 14, dex: 14, con: 12 });       /* 16, 14, 14 with the house +2s */
    c.armor = 'Hide'; c.shield = 'Shield, heavy wooden'; c.weapons = [{ name: 'Sickle' }];
    return Object.assign(c, extra || {});
  };
  const as = function (c, form, more) { return E.derive(Object.assign({}, c, { active: Object.assign({ form: form }, more || {}) })); };
  const nums = function (d) { return [d.abilities.str, d.abilities.dex, d.abilities.con, d.ac.total, d.ac.touch, d.ac.flatFooted,
    d.melee, d.ranged, d.cmb, d.cmd]; };
  const skill = function (d, name) { return d.skills.filter(function (s) { return s.name === name; })[0].total; };

  const d4 = druid(4);
  t('own shape', function () { return nums(as(d4, '')).concat([as(d4, '').speed, skill(as(d4, ''), 'Stealth')]); },
    [16, 14, 14, 18, 12, 16, 6, 5, 6, 18, 20, -3]);
  t('Medium animal: +2 STR, +2 natural, gear melded', function () {
    const d = as(d4, 'medium'); return nums(d).concat([d.speed, d.ac.armor, d.ac.shield, d.acp, d.asf, skill(d, 'Stealth')]);
  }, [18, 14, 14, 14, 12, 12, 7, 5, 7, 19, 30, 0, 0, 0, 0, 2]);
  t('Small animal: +2 DEX, +1 natural, size +1', function () {
    const d = as(d4, 'small'); return nums(d).concat([d.ac.size, skill(d, 'Stealth'), skill(d, 'Fly')]);
  }, [16, 16, 14, 15, 14, 12, 7, 7, 5, 18, 1, 7, 5]);
  t('a 4th-level druid has no Large form', function () { const d = as(d4, 'large'); return [d.on.form, d.abilities.str, d.ac.armor]; }, ['', 16, 4]);
  t('forms offered at 4th', function () { return E.formsAt(d4).map(function (f) { return f.key; }); }, ['small', 'medium']);

  const d6 = druid(6);
  t('Large animal', function () { const d = as(d6, 'large'); return nums(d).concat([skill(d, 'Stealth')]); },
    [20, 12, 14, 14, 10, 13, 8, 4, 10, 21, -3]);
  t('Tiny animal uses DEX for CMB', function () { const d = as(d6, 'tiny'); return nums(d).concat([skill(d, 'Stealth')]); },
    [14, 18, 14, 17, 16, 13, 8, 10, 6, 18, 12]);
  t('water elemental: +2 CON raises hit points', function () {
    const d = as(d6, 'water'); return [d.abilities.con, d.hp.max - as(d6, '').hp.max, d.ac.natural];
  }, [16, 6, 4]);
  t('air elemental: perfect flight', function () { return skill(as(d6, 'air'), 'Fly'); }, 13);

  t('form speed is what was typed, a blank one the character\'s own', function () {
    const c = druid(4, { forms: { medium: { speed: '40' }, small: { speed: '' } } });
    return [as(c, 'medium').speed, as(c, 'small').speed];
  }, [40, 30]);
  t('bracers of armor stop in a form, an amulet of natural armor stays', function () {
    const c = druid(4, { armor: 'None', shield: 'None', magic: [{ name: 'Bracers of Armor +2' }, { name: 'Amulet of Natural Armor +1' }] });
    return [as(c, '').ac.armor, as(c, 'medium').ac.armor, as(c, 'medium').ac.natural];
  }, [2, 0, 3]);
  t('mutagen and form natural armor do not add', function () {
    const c = fresh([{ cls: 'Druid', n: 6 }, { cls: 'Alchemist', n: 2 }]);
    return [as(c, 'large', { mutagen: 'str' }).ac.natural, as(c, '', { mutagen: 'str' }).ac.natural];
  }, [4, 2]);
  t('warnings are those of the character in their own shape', function () {
    const c = druid(4, { armor: 'Full plate' });
    return [as(c, 'small').warnings.length, as(c, 'small').warnings.filter(function (w) { return w.where === 'Armor'; }).length];
  }, [E.derive(druid(4, { armor: 'Full plate' })).warnings.length, 2]);   /* not proficient, and metal */

  const beast = function (attacks, extra) {
    return druid(6, Object.assign({ forms: { large: { attacks: attacks } } }, extra || {}));
  };
  const hits = function (d) { return d.natural.map(function (a) { return [a.name, a.count, a.attack, a.damage]; }); };
  const mixed = [{ name: 'bite', dmg: '1d8', count: 1 }, { name: 'claws', dmg: '1d6', count: 2 }, { name: 'hoof', dmg: '1d4', count: 1, secondary: true }];
  t('natural attacks, primary and secondary', function () { return hits(as(beast(mixed), 'large')); },
    [['bite', 1, 8, '1d8 +5'], ['claws', 2, 8, '1d6 +5'], ['hoof', 1, 3, '1d4 +2']]);
  t('a sole attack does half again', function () { return hits(as(beast([mixed[0]]), 'large')); }, [['bite', 1, 8, '1d8 +7']]);
  t('two of one kind are not sole', function () { return hits(as(beast([mixed[1]]), 'large')); }, [['claws', 2, 8, '1d6 +5']]);
  t('Power Attack on natural attacks', function () {
    const c = beast(mixed, { feats: [{ name: 'Power Attack' }] });
    const one = beast([mixed[0]], { feats: [{ name: 'Power Attack' }] });
    return hits(as(c, 'large', { powerAttack: true })).concat(hits(as(one, 'large', { powerAttack: true })));
  }, [['bite', 1, 6, '1d8 +9'], ['claws', 2, 6, '1d6 +9'], ['hoof', 1, 1, '1d4 +4'], ['bite', 1, 6, '1d8 +13']]);
  t('Weapon Focus (claw) counts for claws, and is not flagged', function () {
    const c = beast(mixed, { feats: [{ name: 'Weapon Focus', choice: 'claw' }] });
    return [as(c, 'large').natural.map(function (a) { return a.attack; }), E.featChoiceProblem(c, c.feats[0])];
  }, [[8, 9, 3], '']);
  t('Weapon Finesse uses DEX when higher, Amulet of Mighty Fists adds', function () {
    const c = druid(6, { feats: [{ name: 'Weapon Finesse' }], magic: [{ name: 'Amulet of Mighty Fists +1' }],
      forms: { tiny: { attacks: [{ name: 'bite', dmg: '1d3', count: 1 }] } } });
    return hits(as(c, 'tiny'));
  }, [['bite', 1, 11, '1d3 +4']]);
  t('no natural attacks in own shape', function () { return as(beast(mixed), '').natural; }, []);
  t('typed forms count as build work', function () {
    return E.hasBuildWork(Object.assign(fresh([{ cls: 'Druid', n: 1 }]), { forms: { medium: { speed: '40' } } }));
  }, true);
})();

/* ---- animal companion (item 17), against the CRB table and the Bestiary's wolf and pony ---- */
(function () {
  const t = function (label, fn, want) {
    let got; try { got = fn(); } catch (e) { got = 'threw: ' + e.message; }
    eq(label, got, want);
  };
  const owner = function (levels, comp, choices) {
    const c = fresh(levels);
    c.choices = choices === undefined ? { 'Druid|natureBond|1|0': 'Animal companion' } : choices;
    c.companion = comp;
    return c;
  };
  const comp = function (c) { return E.derive(c).companion; };
  const line = function (x) { return [x.sizeName, x.hd, x.hp, x.ac, x.touch, x.flatFooted, x.fort, x.ref, x.will, x.cmb, x.cmd, x.speed]; };
  const hits = function (x) { return x.attacks.map(function (a) { return [a.name, a.count, a.attack, a.damage]; }); };
  const wolf = function (n, more) { return comp(owner([{ cls: 'Druid', n: n }], Object.assign({ type: 'Wolf' }, more || {}))); };

  t('a 1st-level wolf is the Bestiary wolf', function () { return line(wolf(1)); },
    ['Medium', 2, 13, 14, 12, 12, 5, 5, 1, 2, 14, 50]);
  t('its bite does Strength and a half', function () { return hits(wolf(1)); }, [['bite', 1, 2, '1d6 +1']]);
  t('a 7th-level wolf grows Large', function () { return line(wolf(7, { abil: 'str' })); },
    ['Large', 6, 51, 19, 11, 17, 9, 7, 3, 12, 24, 50]);
  t('its bite at 7th', function () { return hits(wolf(7, { abil: 'str' })); }, [['bite', 1, 10, '1d8 +10']]);
  t('or takes DEX and CON +2 instead', function () {
    const x = wolf(7, { alt: true }); return [x.sizeName, x.abilities.str, x.abilities.dex, x.abilities.con, x.attacks[0].damage];
  }, ['Medium', 15, 19, 17, '1d6 +3']);
  t('no ability increase below 4th', function () { return [wolf(3, { abil: 'str' }).abilities.str, wolf(4, { abil: 'str' }).abilities.str]; }, [14, 15]);
  const pony = function (n) { return comp(owner([{ cls: 'Druid', n: n }], { type: 'Pony' })); };
  t('a pony\u2019s hooves are secondary', function () { return hits(pony(1)); }, [['hoof', 2, -3, '1d3']]);
  t('until it is combat trained at 4th', function () { return hits(pony(4)); }, [['hoof', 2, 6, '1d3 +3']]);
  t('a horse bites and kicks', function () { return hits(comp(owner([{ cls: 'Druid', n: 1 }], { type: 'Horse' }))); },
    [['bite', 1, 3, '1d4 +3'], ['hoof', 2, -2, '1d6 +1']]);
  t('feats that change numbers', function () {
    const x = wolf(3, { feats: ['Toughness', 'Dodge'] }), y = wolf(3, { feats: ['Weapon Focus (bite)', 'Weapon Finesse'] });
    const z = wolf(3);
    return [x.hp - z.hp, x.ac - z.ac, y.attacks[0].attack - z.attacks[0].attack];
  }, [3, 1, 2]);
  t('skills: class bonus, size, climb speed', function () {
    const x = comp(owner([{ cls: 'Druid', n: 4 }], { type: 'Ape', ranks: { Perception: 1, Stealth: 1 } }));
    const g = function (n) { return x.skills.filter(function (s) { return s.name === n; })[0]; };
    return [g('Perception').total, g('Stealth').total, g('Climb').total, g('Fly') || null];
  }, [5, 3, 14, null]);                    /* Large at 4th: STR 22, DEX 16 */
  t('a ranger is three levels behind', function () {
    return [E.companionLevel(owner([{ cls: 'Ranger', n: 3 }], null, {})), E.companionLevel(owner([{ cls: 'Ranger', n: 6 }], null, {}))];
  }, [0, 3]);
  t('druid and ranger levels stack', function () {
    return E.companionLevel(owner([{ cls: 'Druid', n: 3 }, { cls: 'Ranger', n: 4 }], null));
  }, 4);
  t('a druid with a domain has none, the Animal domain at 4th has', function () {
    return [E.companionLevel(owner([{ cls: 'Druid', n: 5 }], null, { 'Druid|natureBond|1|0': 'Fire' })),
      E.companionLevel(owner([{ cls: 'Druid', n: 5 }], null, { 'Druid|natureBond|1|0': 'Animal' }))];
  }, [0, 2]);
  t('a paladin mount from 5th has Intelligence 6', function () {
    const x = comp(owner([{ cls: 'Paladin', n: 5 }], { type: 'Horse' }, {}));
    return [E.companionLevel(owner([{ cls: 'Paladin', n: 4 }], null, {})), x.level, x.abilities.int];
  }, [0, 5, 6]);
  t('a type off the class list, too many feats and ranks are warned', function () {
    const c = owner([{ cls: 'Cavalier', n: 1 }], { type: 'Wolf', feats: ['Dodge', 'Toughness'], ranks: { Perception: 3 } }, {});
    return E.derive(c).warnings.filter(function (w) { return w.where === 'Companion'; }).length;
  }, 4);
  t('nothing without a class that grants one', function () {
    return comp(owner([{ cls: 'Fighter', n: 5 }], { type: 'Wolf' }, {}));
  }, null);
  t('a companion counts as build work', function () {
    return E.hasBuildWork(owner([{ cls: 'Druid', n: 1 }], { type: 'Wolf' }, {}));
  }, true);
})();

/* ---- spell preparation (item 18) ---- */
(function () {
  const t = function (label, fn, want) {
    let got; try { got = fn(); } catch (e) { got = 'threw: ' + e.message; }
    eq(label, got, want);
  };
  const caster = function (cls, n, abil, choices, known) {
    const c = fresh([{ cls: cls, n: n }]);
    Object.assign(c.abilities.base, abil);
    c.choices = choices || {};
    c.spells.known = known || [];
    return c;
  };
  const prep = function (c) { return E.preparation(c, E.derive(c).casting); };
  const rows = function (c) { return prep(c)[0].rows.map(function (r) { return r.level + (r.kind ? ':' + r.kind : ''); }); };
  const offered = function (r) { return [].concat.apply([], r.options.map(function (g) { return g.names; })); };
  const slot = function (c, key) { return prep(c)[0].rows.filter(function (r) { return r.key === key; })[0]; };

  const wiz = caster('Wizard', 3, { int: 16 }, { 'Wizard|school|1|0': 'Evocation' }, ['Magic Missile', 'Mage Armor', 'Web', 'Burning Hands']);
  t('a specialist wizard has one school slot a level', function () { return rows(wiz); },
    [ '0', '0', '0', '0', '1', '1', '1', '1:school', '2', '2', '2:school' ]);   /* INT 16: a bonus 1st and 2nd */
  t('a universalist has none', function () {
    return rows(caster('Wizard', 1, { int: 16 }, { 'Wizard|school|1|0': 'Universalist' })).filter(function (r) { return /:/.test(r); });
  }, []);
  t('a wizard is offered the spellbook, lower levels too, and every cantrip', function () {
    const two = offered(slot(wiz, 'Wizard|2|0')), one = offered(slot(wiz, 'Wizard|1|0'));
    return [two.indexOf('Web') >= 0, two.indexOf('Magic Missile') >= 0, two.indexOf('Detect Magic') >= 0,
      one.indexOf('Web') >= 0, two.indexOf('Fireball') >= 0, two.indexOf('Shield') >= 0];
  }, [true, true, true, false, false, false]);
  t('the school slot takes that school only', function () { return offered(slot(wiz, 'Wizard|2|school')).sort(); },
    ['Burning Hands', 'Magic Missile']);

  const druid = caster('Druid', 3, { wis: 16 }, { 'Druid|natureBond|1|0': 'Air' });
  t('a druid is offered the whole list', function () {
    const two = offered(slot(druid, 'Druid|2|0'));
    return [two.indexOf('Barkskin') >= 0, two.indexOf('Entangle') >= 0, two.indexOf('Magic Missile') >= 0];
  }, [true, true, false]);
  t('a domain slot takes domain spells of its level or lower', function () {
    return offered(slot(druid, 'Druid|2|domain')).sort();
  }, ['Obscuring Mist', 'Wind Wall']);
  const cleric = caster('Cleric', 1, { wis: 16 }, { 'Cleric|domain|1|0': 'Air', 'Cleric|domain|1|1': 'Community' });
  t('a cleric\u2019s domain slot takes either domain', function () { return offered(slot(cleric, 'Cleric|1|domain')).sort(); },
    ['Bless', 'Obscuring Mist']);
  t('no spell above casting ability - 10', function () {
    return offered(slot(caster('Druid', 3, { wis: 11 }), 'Druid|1|0')).length > 0
      && prep(caster('Druid', 3, { wis: 11 }))[0].rows.filter(function (r) { return r.level === 2; })
        .every(function (r) { return offered(r).indexOf('Barkskin') < 0; });
  }, true);
  t('a spontaneous caster prepares nothing', function () { return prep(caster('Sorcerer', 3, { cha: 16 })); }, []);
  t('preparing, casting and a new day', function () {
    const c = caster('Wizard', 1, { int: 16 }, {}, ['Magic Missile']);
    E.prepare(c, 'Wizard|1|0', 'Magic Missile'); c.spells.prepared['Wizard|1|0'].cast = true;
    const before = slot(c, 'Wizard|1|0'); E.newDay(c); const after = slot(c, 'Wizard|1|0');
    E.prepare(c, 'Wizard|1|0', '');
    return [before.spell, before.cast, after.spell, after.cast, Object.keys(c.spells.prepared).length];
  }, ['Magic Missile', true, 'Magic Missile', false, 0]);
  t('a cantrip is never used up', function () {
    const c = caster('Wizard', 1, { int: 16 });
    c.spells.prepared = { 'Wizard|0|0': { spell: 'Light', cast: true } };
    const r = slot(c, 'Wizard|0|0'); return [r.spell, r.expendable, r.cast];
  }, ['Light', false, false]);
  t('a spell that cannot go in its slot is warned', function () {
    const c = caster('Wizard', 1, { int: 16 });
    c.spells.prepared = { 'Wizard|1|0': { spell: 'Fireball', cast: false } };
    return E.derive(c).warnings.filter(function (w) { return /prepared/.test(w.msg); }).map(function (w) { return w.msg; });
  }, ['Wizard, prepared: Fireball cannot go in this slot.']);
  t('the save DC is shown', function () {
    const c = caster('Wizard', 1, { int: 16 }, {}, ['Sleep']);
    E.prepare(c, 'Wizard|1|0', 'Sleep'); return slot(c, 'Wizard|1|0').dc;
  }, 14);
  t('prepared spells count as build work', function () {
    const c = caster('Wizard', 1, {}); c.levels = []; c.spells.prepared = { 'Wizard|1|0': { spell: 'Sleep' } };
    return E.hasBuildWork(c);
  }, true);
})();

/* ---- Monk, from the Andhra run (2026-12-23) ---- */
(function () {
  const t = function (label, fn, want) {
    let got; try { got = fn(); } catch (e) { got = 'threw: ' + e.message; }
    eq(label, got, want);
  };
  const monk = function (n, extra) {
    const c = fresh([{ cls: 'Monk', n: n }]);
    Object.assign(c.abilities.base, { str: 18, dex: 14, con: 12, int: 13, wis: 16 });   /* STR 20 with the house +2 */
    return Object.assign(c, extra || {});
  };
  const all = [1, 2, 3, 4, 5, 6, 7];
  const fist = function (c) { return E.derive(c).unarmed; };
  t('unarmed die by level, lethal or nonlethal', function () {
    return all.map(function (n) { return fist(monk(n)).damage; }).concat([fist(monk(7)).special]);
  }, ['1d6 +5', '1d6 +5', '1d6 +5', '1d8 +5', '1d8 +5', '1d8 +5', '1d8 +5', 'lethal or nonlethal']);
  t('a listed unarmed strike is the same, and an off hand keeps full STR', function () {
    const w = E.derive(monk(4, { weapons: [{ name: 'Unarmed strike', offHand: true }] })).weapons[0]; return w.damage;
  }, '1d8 +5');
  t('anyone else still hits for 1d3', function () {
    const c = fresh([{ cls: 'Fighter', n: 1 }]); c.weapons = [{ name: 'Unarmed strike' }];
    return [E.derive(c).weapons[0].damage, E.derive(c).unarmed];
  }, ['1d3 +1', null]);
  t('flurry of blows by level', function () {
    return all.map(function (n) { return fist(monk(n)).flurry.seq.map(E.sign).join('/'); });
  }, ['+4/+4', '+5/+5', '+6/+6', '+7/+7', '+8/+8', '+9/+9/+4', '+10/+10/+5']);
  t('flurry with a quarterstaff uses STR once', function () {
    const w = E.derive(monk(7, { weapons: [{ name: 'Quarterstaff' }] })).weapons[0];
    return [w.damage, w.flurry.damage, w.flurry.seq];
  }, ['1d6/1d6 +7', '1d6/1d6 +5', [10, 10, 5]]);
  t('no flurry with a longsword, in armor or with a shield', function () {
    return [E.derive(monk(3, { weapons: [{ name: 'Longsword' }] })).weapons[0].flurry,
      fist(monk(3, { armor: 'Chain shirt' })).flurry, fist(monk(3, { shield: 'Buckler' })).flurry];
  }, [null, null, null]);
  t('Power Attack in a flurry goes by monk level', function () {
    const c = monk(4, { feats: [{ name: 'Power Attack' }], active: { powerAttack: true } });
    const u = fist(c); return [u.attack, u.damage, u.flurry.seq, u.flurry.damage];
  }, [7, '1d8 +7', [5, 5], '1d8 +9']);      /* base +3 is one step, flurry base +4 is two */
  t('flurry attack of a monk with another class adds its base attack', function () {
    const c = monk(3); c.levels.push({ cls: 'Fighter', n: 2 });
    return fist(c).flurry.seq;
  }, [8, 8]);
  t('maneuver training from 3rd, CMB only', function () {
    return all.map(function (n) { return E.derive(monk(n)).cmb; });
  }, [5, 6, 8, 9, 10, 11, 12]);
  t('and CMD stays on base attack', function () { return E.derive(monk(7)).cmd; }, 10 + 5 + 5 + 2 + 3 + 1);
  t('Improved Unarmed Strike and Stunning Fist are free', function () {
    const c = monk(1); return [E.hasFeat(c, 'Improved Unarmed Strike'), E.hasFeat(c, 'Stunning Fist')];
  }, [true, true]);
  const unmet = function (c) { const d = E.derive(c); return c.feats.map(function (f) { return E.featPrereqProblems(c, d, f).length; }); };
  t('monk bonus feats need no prerequisites', function () {
    return unmet(monk(6, { feats: [{ name: 'Improved Trip' }, { name: 'Gorgon’s Fist' }, { name: 'Deflect Arrows' }] }));
  }, [0, 2, 0]);   /* one of the two sixth-level-list feats has a slot */
  t('nor before its slot is there', function () { return unmet(monk(2, { feats: [{ name: 'Improved Trip' }] })); }, [1]);
  t('a feat being picked is not flagged while a slot is open', function () {
    const c = monk(6); const open = E.featPrereqProblems(c, E.derive(c), { name: 'Improved Disarm' }).length;
    const full = monk(6, { feats: [{ name: 'Improved Trip' }] });
    return [open, E.featPrereqProblems(full, E.derive(full), { name: 'Improved Disarm' }).length > 0];
  }, [0, true]);
  t('monk bonus slots take the monk list only', function () {
    const c = monk(2, { feats: [{ name: 'Toughness' }, { name: 'Iron Will' }, { name: 'Great Fortitude' }] });
    const fine = monk(2, { feats: [{ name: 'Toughness' }, { name: 'Iron Will' }, { name: 'Dodge' }] });
    const flag = function (x) { return E.derive(x).warnings.some(function (w) { return /Monk bonus slot/.test(w.msg); }); };
    return [flag(c), flag(fine), E.featSplit(fine, E.derive(fine)).monkUsed];
  }, [true, false, 1]);
  t('a shield stops fast movement', function () {
    return [E.derive(monk(7)).speed, E.derive(monk(7, { shield: 'Buckler' })).speed];
  }, [50, 30]);
  t('ki pool and ki strike', function () {
    return [E.derive(monk(3)).uses.ki || null, E.derive(monk(4)).uses.ki, E.derive(monk(7)).uses.ki,
      E.derive(monk(7, { feats: [{ name: 'Extra Ki' }] })).uses.ki.points];
  }, [null, { points: 5, strike: 'magic' }, { points: 6, strike: 'magic, cold iron and silver' }, 8]);
  t('Stunning Fist uses and DC', function () {
    const u = E.derive(monk(7)).uses.stunningFist; return [u.perDay, u.dc, u.fatigue];
  }, [7, 16, true]);
  t('Still Mind beside the saves', function () {
    return [E.derive(monk(2)).defense.saves.length, E.derive(monk(3)).defense.saves.some(function (s) { return /enchantment/.test(s); })];
  }, [0, true]);
  t('the free Stunning Fist gives the monk\u2019s own count', function () {
    const g = D.CLASS_BY_NAME.Monk.grants.filter(function (x) { return x[0] === 'Stunning Fist'; })[0];
    return /once per monk level/i.test(g[2]);
  }, true);
  t('the feature text names the right feats', function () {
    const f = D.CLASS_BY_NAME.Monk.features;
    const first = f.filter(function (x) { return x.name === 'Bonus Feat'; });
    return [/Throw Anything/.test(first[0].text), /Stunning Fist/.test(first[0].text),
      /-2/.test(f.filter(function (x) { return x.name === 'Flurry of Blows'; })[0].text)];
  }, [true, false, true]);
})();

/* ------------------------------------------------------------------ blocking illegal picks */
['traits', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
if (MUT === 'block') {                                   /* nothing is ever refused */
  E.choiceProblem = E.featBlock = E.traitBlock = E.companionProblem = function () { return ''; };
  E.styleBonusFeats = function () { return {}; };
}
(function () {
  const t = function (label, fn, want) {
    let got;
    try { got = fn(); } catch (e) { fails.push(label + '\n     threw ' + e.message); return; }
    eq(label, got, want);
  };
  const who = function (cls, n, over) {
    const c = fresh([{ cls: cls, n: n }]);
    ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(function (k) { c.abilities.base[k] = 12; });
    c.alignment = 'True Neutral';
    Object.assign(c, over || {});
    E.syncTrack(c);
    return c;
  };
  /* the reason `name` is refused in the slot at `key`, '' when it is allowed */
  const why = function (c, key, name) {
    const slot = E.choiceSlots(c).filter(function (x) { return x.key === key; })[0];
    return E.choiceProblem(c, slot, name);
  };
  const no = function (c, key, name) { return why(c, key, name) !== ''; };

  const rage = function (picks) {
    const ch2 = {};
    Object.keys(picks).forEach(function (lv) { ch2['Barbarian|ragePower|' + lv + '|0'] = picks[lv]; });
    return who('Barbarian', 6, { choices: ch2 });
  };
  const R = function (lv) { return 'Barbarian|ragePower|' + lv + '|0'; };
  t('a level 4 rage power is refused in the 2nd level pick', function () {
    return [no(rage({}), R(2), 'Renewed Vigor'), no(rage({}), R(4), 'Renewed Vigor')];
  }, [true, false]);
  t('a repeat is refused, a repeatable one is not', function () {
    const c = rage({ 2: 'Animal Fury', 4: 'Energy Resistance' });
    return [why(c, R(6), 'Animal Fury'), why(c, R(6), 'Energy Resistance'), why(c, R(2), 'Animal Fury')];
  }, ['Already chosen.', '', '']);
  t('one kind of totem', function () {
    const c = rage({ 2: 'Beast Totem, Lesser' });
    return [no(c, R(4), 'Chaos Totem, Lesser'), no(c, R(2), 'Chaos Totem, Lesser')];
  }, [true, false]);

  const rogue = function (int, picks) {
    const c = who('Rogue', 6, { choices: picks || {} });
    c.abilities.base.int = int;
    return c;
  };
  const T = function (lv) { return 'Rogue|rogueTalent|' + lv + '|0'; };
  t('Major Magic needs Minor Magic in an earlier pick', function () {
    const early = {}; early[T(2)] = 'Minor Magic';
    const late = {}; late[T(6)] = 'Minor Magic';
    return [no(rogue(12), T(4), 'Major Magic'), no(rogue(12, early), T(4), 'Major Magic'), no(rogue(12, late), T(4), 'Major Magic')];
  }, [true, false, true]);
  t('Minor Magic needs INT 10', function () {
    return [no(rogue(8), T(2), 'Minor Magic'), no(rogue(10), T(2), 'Minor Magic')];
  }, [true, false]);
  t('a stink bomb needs smoke bombs', function () {
    const a = who('Alchemist', 4), b = who('Alchemist', 4, { choices: { 'Alchemist|discovery|2|0': 'Smoke bomb' } });
    return [no(a, 'Alchemist|discovery|4|0', 'Stink bomb'), no(b, 'Alchemist|discovery|4|0', 'Stink bomb')];
  }, [true, false]);

  t('alignment domains need the alignment', function () {
    const le = who('Cleric', 1, { alignment: 'Lawful Evil' }), none = who('Cleric', 1, { alignment: '' });
    const inq = who('Inquisitor', 1, { alignment: 'Neutral Good' });
    return [no(le, 'Cleric|domain|1|0', 'Good'), no(le, 'Cleric|domain|1|0', 'Evil'), no(le, 'Cleric|domain|1|0', 'Law'),
      no(le, 'Cleric|domain|1|0', 'War'), no(none, 'Cleric|domain|1|0', 'Good'), no(inq, 'Inquisitor|domain|1|0', 'Chaos')];
  }, [true, false, false, false, true, true]);
  t('a school cannot oppose itself, either way round', function () {
    const s = who('Wizard', 1, { choices: { 'Wizard|school|1|0': 'Evocation' } });
    const o = who('Wizard', 1, { choices: { 'Wizard|opposition|1|0': 'Illusion' } });
    return [no(s, 'Wizard|opposition|1|0', 'Evocation'), no(s, 'Wizard|opposition|1|0', 'Illusion'),
      no(o, 'Wizard|school|1|0', 'Illusion')];
  }, [true, false, true]);
  t('Cinder Dance and the lame curse, either way round', function () {
    const base = { 'Oracle|mystery|1|0': 'Flame' };
    const lame = who('Oracle', 1, { choices: Object.assign({ 'Oracle|curse|1|0': 'Lame' }, base) });
    const dance = who('Oracle', 1, { choices: Object.assign({ 'Oracle|revelation|1|0': 'Cinder Dance' }, base) });
    return [no(lame, 'Oracle|revelation|1|0', 'Cinder Dance'), no(dance, 'Oracle|curse|1|0', 'Lame')];
  }, [true, true]);

  const said = function (c, re) {
    return E.derive(c).warnings.filter(function (w) { return w.where === 'Class' && re.test(w.msg); }).length;
  };
  t('a held pick that breaks a rule is flagged once and kept', function () {
    const wiz = who('Wizard', 1, { choices: { 'Wizard|school|1|0': 'Evocation', 'Wizard|opposition|1|0': 'Evocation' } });
    const two = rage({ 2: 'Beast Totem, Lesser', 4: 'Chaos Totem, Lesser' });
    const dom = who('Cleric', 1, { alignment: 'Lawful Evil', choices: { 'Cleric|domain|1|0': 'Good' } });
    const high = rage({ 2: 'Renewed Vigor' });
    return [said(wiz, /opposition school/), said(two, /one kind of totem/i), said(dom, /Good domain/),
      said(high, /Renewed Vigor needs/), high.choices[R(2)]];
  }, [1, 1, 1, 1, 'Renewed Vigor']);

  const block = function (c, name) { return E.featBlock(c, E.derive(c), name) !== ''; };
  const F = function (names) { return names.map(function (n) { return { name: n, choice: '' }; }); };
  t('an unmet or repeated feat is refused, a repeatable one is not', function () {
    const c = who('Fighter', 1, { feats: F(['Iron Will', 'Weapon Focus']) });
    return [block(c, 'Great Cleave'), block(c, 'Iron Will'), block(c, 'Weapon Focus'), block(c, 'Toughness')];
  }, [true, true, false, false]);
  t('a prerequisite only a person can judge does not refuse', function () {
    const c = who('Fighter', 7), d = E.derive(c);
    const hand = D.FEATS.filter(function (f) {
      const p = E.featPrereqProblems(c, d, { name: f.name, choice: '' });
      return p.length && p.every(function (x) { return x.indexOf('check by hand') === 0; });
    });
    return [hand.length > 0, hand.filter(function (f) { return E.featBlock(c, d, f.name); }).length];
  }, [true, 0]);
  const ranger = function (n, style, names) {
    const c = who('Ranger', n, { choices: style ? { 'Ranger|combatStyle|2|0': style } : {}, feats: F(names || []) });
    c.abilities.base.dex = 10;
    return c;
  };
  t('a ranger takes style feats without prerequisites', function () {
    return [block(ranger(2, 'Archery'), 'Rapid Shot'), block(ranger(2, ''), 'Rapid Shot'),
      block(ranger(2, 'Two-Weapon'), 'Rapid Shot'), block(ranger(2, 'Archery'), 'Manyshot'),
      block(ranger(6, 'Archery'), 'Manyshot'), block(ranger(2, 'Archery', ['Rapid Shot']), 'Far Shot'),
      block(ranger(6, 'Archery', ['Rapid Shot']), 'Manyshot')];
  }, [false, true, true, true, false, true, false]);
  t('and is not warned about the one taken', function () {
    return E.derive(ranger(2, 'Archery', ['Rapid Shot'])).warnings.filter(function (w) { return /^Rapid Shot:/.test(w.msg); }).length;
  }, 0);
  t('a revelation hands over its feat', function () {
    const c = who('Oracle', 7, { choices: { 'Oracle|mystery|1|0': 'Battle', 'Oracle|revelation|7|0': 'Resiliency' } });
    return [block(c, 'Diehard'), block(who('Oracle', 7), 'Diehard')];
  }, [false, true]);
  t('so does a zen archer\u2019s 6th level', function () {
    const c = who('Monk', 6, { archetypes: { Monk: ['Zen Archer'] } });
    return [block(c, 'Weapon Specialization'), block(who('Monk', 6), 'Weapon Specialization')];
  }, [false, true]);

  t('one trait from each list', function () {
    const list = D.TRAITS.filter(function (x) { return x.type === D.TRAITS[0].type; });
    const other = D.TRAITS.filter(function (x) { return x.type !== D.TRAITS[0].type; })[0];
    const c = who('Fighter', 1, { traits: [list[0].name] });
    return [E.traitBlock(c, list[1].name) !== '', E.traitBlock(c, other.name)];
  }, [true, '']);
  t('a companion off the class list', function () {
    const pal = who('Paladin', 5), dru = who('Druid', 1, { choices: { 'Druid|natureBond|1|0': 'Animal companion' } });
    return [E.companionProblem(pal, 'Ape') !== '', E.companionProblem(pal, 'Horse'), E.companionProblem(dru, 'Ape')];
  }, [true, '', '']);
})();

console.log('\nLevel-up tests' + (MUT ? '  [MUTATION: ' + MUT + ']' : ''));
console.log('  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); });
process.exit(fails.length ? 1 : 0);
