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

console.log('\nLevel-up tests' + (MUT ? '  [MUTATION: ' + MUT + ']' : ''));
console.log('  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); });
process.exit(fails.length ? 1 : 0);
