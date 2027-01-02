/* Pathfinder 1E Character Builder — the class numbers outside the Riddle of Steel party's rows:
   Ranger, Cleric, Oracle, Paladin, Cavalier, Inquisitor, Rogue, Summoner, Wizard, familiars and
   natural attacks.
   Run:  node other_classes_tests.js
   Numbers are worked by hand from the class text, not read back from the engine.
   --mutate=nofamiliar|nodaily|noschool|nofree|noclaws|notext|nofoes|nooracle each break one rule and
   must fail. --engine=path runs the suite against another engine.js. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
const arg = function (k) { return (process.argv.find(function (a) { return a.indexOf('--' + k + '=') === 0; }) || '').split('=')[1]; };
require(arg('engine') ? require('path').resolve(arg('engine')) : './js/engine.js');
require('./js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET;
const MUT = arg('mutate') || '';
if (MUT === 'nofamiliar') E.familiar = function () { return null; };
if (MUT === 'nodaily') E.classDaily = function () { return []; };
if (MUT === 'noschool') E.schoolEnhancement = function () { return {}; };
if (MUT === 'nofree') E.freeFeats = function () { return []; };
if (MUT === 'noclaws') E.ownAttacks = function () { return []; };
if (MUT === 'notext') E.choiceText = function (s) { return (s.option && s.option.text) || ''; };
if (MUT === 'nofoes') E.favoredEnemies = function () { return []; };
if (MUT === 'nooracle') E.classBonusSpells = function () { return []; };

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };
const pc = function (levels, scores, choices, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'M', race: 'Human', levels: levels.map(function (l) { return { cls: l[0], n: l[1] }; }),
    choices: choices || {} }, more || {});
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  ch.abilities.racial = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, scores || {});
  E.syncTrack(ch);
  return ch;
};
const pool = function (ch, key) {
  const p = E.pools(ch, E.derive(ch)).filter(function (x) { return x.key === key; })[0];
  return p ? p.max : 0;
};
const line = function (ch, key) {
  const x = (E.derive(ch).uses.daily || []).filter(function (u) { return u.key === key; })[0];
  return x ? x.line : '';
};
const has = function (text, bit) { return String(text).indexOf(bit) >= 0; };
const skill = function (ch, name) { return E.derive(ch).skills.filter(function (s) { return s.name === name; })[0]; };
const notes = function (ch) { return E.classNotes(ch, E.derive(ch)).join(' | '); };
const feat = function (name) { return { name: name, choice: '' }; };

part('paladin', function () {
  /* 5th: base saves 4/1/4, CHA +3 on each; smite 2; lay on hands 2+3; channel 3d6, DC 10+2+3 */
  const ch = pc([['Paladin', 5]], { cha: 16 });
  const s = E.derive(ch).saves;
  eq('divine grace', [s.fort.total, s.ref.total, s.will.total], [7, 4, 7]);
  eq('no grace at 1st', E.derive(pc([['Paladin', 1]], { cha: 16 })).saves.fort.total, 2);
  eq('smite and lay on hands', [pool(ch, 'smite'), pool(ch, 'layOnHands')], [2, 5]);
  eq('smite line', has(line(ch, 'smite'), '+3 attack') && has(line(ch, 'smite'), '+5 damage'), true);
  eq('channel at paladin level', has(line(ch, 'layOnHands'), '3d6, Will DC 15'), true);
  eq('extra lay on hands', pool(pc([['Paladin', 5]], { cha: 16 }, {}, { feats: [feat('Extra Lay On Hands')] }), 'layOnHands'), 7);
  const mount = function (c) { return E.companionSources(c).length; };
  const with_ = function (v) { return pc([['Paladin', 5]], {}, { 'Paladin|divineBond|5|0': v }); };
  eq('weapon bond: a use, no mount', [pool(with_('Weapon'), 'divineBond'), mount(with_('Weapon'))], [1, 0]);
  eq('mount bond', [pool(with_('Mount'), 'divineBond'), mount(with_('Mount'))], [0, 1]);
  eq('unchosen keeps the mount', mount(ch), 1);
});

part('cleric channel', function () {
  const ch = pc([['Cleric', 5]], { cha: 14 }, { 'Cleric|channel|1|0': 'Positive energy' });
  eq('uses', pool(ch, 'channel'), 5);
  eq('line', has(line(ch, 'channel'), 'Channel positive energy 5 a day · 3d6 · Will DC 14'), true);
  eq('extra channel', pool(pc([['Cleric', 5]], { cha: 14 }, {}, { feats: [feat('Extra Channel')] }), 'channel'), 7);
});

part('oracle', function () {
  const ch = pc([['Oracle', 4]], { cha: 16 }, { 'Oracle|healing|1|0': 'Cure' });
  eq('cure spells are known free', E.classBonusSpells(ch, 'Oracle', 2).map(function (b) { return b.name; }),
    ['Cure Light Wounds', 'Cure Moderate Wounds']);
});

part('ranger', function () {
  const a = D.CHOICES.favoredEnemy[0].name, b = D.CHOICES.favoredEnemy[1].name;
  const picks = function (bond) {
    return { 'Ranger|favoredEnemy|1|0': a, 'Ranger|favoredEnemy|5|0': b, 'Ranger|favoredEnemyBoost|5|0': a,
      'Ranger|huntersBond|4|0': bond };
  };
  const ch = pc([['Ranger', 5]], { wis: 14 }, picks('Companions'));
  eq('one enemy gains +2 more', E.favoredEnemies(ch).map(function (f) { return f.bonus; }), [4, 2]);
  eq('bond shared at half, WIS rounds', has(notes(ch), '+2 against one ' + a) && has(notes(ch), 'for 2 rounds'), true);
  eq('bond with allies: no animal', E.companionSources(ch).length, 0);
  eq('bond with an animal', E.companionSources(pc([['Ranger', 5]], {}, picks('Animal companion'))).length, 1);
  eq('endurance is free', E.grantedBy(ch, 'Endurance'), 'Ranger');
  eq('track', has(skill(ch, 'Survival').note, 'Track +2'), true);
  eq('caster level', E.derive(ch).casting[0].casterLevel, 2);
});

part('familiars', function () {
  const witch = function (pet) { return pc([['Witch', 3]], {}, pet ? { 'Witch|familiar|1|0': pet } : {}); };
  const plain = E.derive(witch(''));
  eq('toad: hit points', E.derive(witch('Toad')).hp.max - plain.hp.max, 3);
  eq('rat: Fortitude', E.derive(witch('Rat')).saves.fort.total - plain.saves.fort.total, 2);
  eq('weasel: Reflex', E.derive(witch('Weasel')).saves.ref.total - plain.saves.ref.total, 2);
  eq('raven: Appraise', skill(witch('Raven'), 'Appraise').total - skill(witch(''), 'Appraise').total, 3);
  eq('alertness is noted', has(notes(witch('Cat')), 'Alertness'), true);
  const other = pc([['Sorcerer', 1]], {}, { 'Sorcerer|familiar|1|0': 'Toad', 'Sorcerer|bloodline|1|0': 'Fey' });
  eq('no familiar for another bloodline', E.derive(other).hp.familiar || 0, 0);
});

part('wizard schools', function () {
  const wiz = function (school, n, more, extra) {
    return pc([['Wizard', n || 5]], { int: 16 }, Object.assign({ 'Wizard|school|1|0': school }, extra || {}), more);
  };
  eq('forewarned initiative', E.derive(wiz('Divination')).init, 2);
  eq('enchanting smile', [skill(wiz('Enchantment'), 'Bluff').total, skill(wiz('Enchantment'), 'Intimidate').total], [3, 3]);
  eq('force missile uses', pool(wiz('Evocation'), 'power|Wizard|Force Missile'), 6);
  eq('energy absorption from 6th', [pool(wiz('Abjuration', 5), 'power|Wizard|Energy Absorption'),
    pool(wiz('Abjuration', 6), 'power|Wizard|Energy Absorption')], [0, 18]);
  eq('hand of the apprentice', pool(wiz('Universalist'), 'power|Wizard|Hand of the Apprentice'), 6);
  const str = { 'Wizard|physical|1|0': 'Strength' };
  eq('physical enhancement at 5th', E.abilityScores(wiz('Transmutation', 5, {}, str)).str, 12);
  eq('and at 1st', E.abilityScores(wiz('Transmutation', 1, {}, str)).str, 11);
  const belt = { magic: [{ name: 'Belt of Giant Strength +2' }] };
  eq('it does not add to an item', [E.abilityScores(wiz('Transmutation', 5, belt, str)).str,
    E.abilityScores(wiz('Transmutation', 1, belt, str)).str], [12, 12]);
  eq('necromancer has one more feat', E.featsEarned(wiz('Necromancy')) - E.featsEarned(wiz('Evocation')), 1);
  eq('bonded object once a day', pool(wiz('Evocation', 5, {}, { 'Wizard|arcaneBond|1|0': 'Bonded object' }), 'bondedObject'), 1);
  eq('a familiar has no such use', pool(wiz('Evocation', 5, {}, { 'Wizard|arcaneBond|1|0': 'Familiar' }), 'bondedObject'), 0);
});

part('cavalier', function () {
  eq('teamwork feat at 1st', E.featsEarned(pc([['Cavalier', 1]])), 3);
  const ch = pc([['Cavalier', 5]]);
  eq('challenge and tactician', [pool(ch, 'challenge'), pool(ch, 'tactician')], [2, 2]);
  eq('tactician rounds', has(line(ch, 'tactician'), 'for 5 rounds'), true);
  eq('banner against fear', E.defenses(ch).saves.some(function (t) { return has(t, 'fear (banner)'); }), true);
});

part('inquisitor', function () {
  const ch = pc([['Inquisitor', 5]], { wis: 16 });
  eq('stern gaze', [skill(ch, 'Intimidate').total, skill(ch, 'Sense Motive').total - 3], [2, 2]);
  eq('judgement, bane, lies', [pool(ch, 'judgement'), pool(ch, 'bane'), pool(ch, 'discernLies')], [2, 5, 5]);
  eq('no bane at 4th', pool(pc([['Inquisitor', 4]]), 'bane'), 0);
  eq('monster lore', has(skill(ch, 'Knowledge (arcana)').note, 'Monster Lore +3'), true);
});

part('rogue', function () {
  eq('trapfinding', skill(pc([['Rogue', 4]]), 'Disable Device').total, 2);
  eq('finesse rogue', E.grantedBy(pc([['Rogue', 2]], {}, { 'Rogue|rogueTalent|2|0': 'Finesse Rogue' }), 'Weapon Finesse'), 'Rogue');
  const trick = pc([['Rogue', 2]], {}, { 'Rogue|rogueTalent|2|0': 'Combat Trick' });
  eq('combat trick is a combat feat slot', [E.featsEarned(trick) - E.featsEarned(pc([['Rogue', 2]])),
    E.featSplit(trick, E.derive(trick)).bonus], [1, 1]);
  const magic = pc([['Rogue', 4]], { int: 12 }, { 'Rogue|rogueTalent|2|0': 'Minor Magic', 'Rogue|rogueTalent|4|0': 'Major Magic' });
  eq('magic talents', [pool(magic, 'minorMagic'), pool(magic, 'majorMagic')], [3, 2]);
  /* each talent offers the sorcerer/wizard list of its level */
  const slots = function (c) { return E.choiceSlots(c).filter(function (s) { return /Magic$/.test(s.value); }); };
  eq('the spells offered', slots(magic).map(function (s) {
    return [s.detailOptions.indexOf('Detect Magic') >= 0, s.detailOptions.indexOf('Magic Missile') >= 0]; }),
  [[true, false], [false, true]]);
  magic.choiceDetails = { 'Rogue|rogueTalent|2|0': 'Detect Magic', 'Rogue|rogueTalent|4|0': 'Magic Missile' };
  eq('the picks are kept', slots(magic).map(function (s) { return s.detail; }), ['Detect Magic', 'Magic Missile']);
});

part('summoner and alchemist', function () {
  const ch = pc([['Summoner', 5]], { cha: 16 });
  eq('summon monster uses', pool(ch, 'summonMonster'), 6);
  eq('which spell', has(line(ch, 'summonMonster'), 'Summon monster III 6 a day'), true);
  eq('one mutagen', pool(pc([['Alchemist', 2]]), 'mutagen'), 1);
});

part('natural attacks', function () {
  const claws = function (c) {
    return E.derive(c).natural.map(function (a) { return [a.count, a.name, a.damage]; });
  };
  const blood = function (n) { return pc([['Sorcerer', n]], {}, { 'Sorcerer|bloodline|1|0': 'Abyssal' }); };
  eq('bloodline claws', claws(blood(1)), [[2, 'claw', '1d4']]);
  eq('bigger at 7th', claws(blood(7))[0][2], '1d6');
  const picks = { 'Barbarian|ragePower|2|0': 'Animal Fury' };
  const raging = pc([['Barbarian', 2]], { str: 14 }, picks, { active: { rage: true } });
  eq('animal fury bite is secondary', E.derive(raging).natural.map(function (a) { return [a.name, a.attack, a.damage]; }),
    [['bite', 1, '1d4 +2']]);
  eq('only while raging', claws(pc([['Barbarian', 2]], {}, picks)), []);
  const both = pc([['Barbarian', 2], ['Sorcerer', 1]], {}, { 'Barbarian|ragePower|2|0': 'Beast Totem, Lesser',
    'Sorcerer|bloodline|1|0': 'Abyssal' }, { active: { rage: true } });
  eq('two hands, the larger claws', claws(both).map(function (a) { return a.slice(0, 2); }), [[2, 'claw']]);
  eq('larger die', /^1d6/.test(claws(both)[0][2]), true);
});

part('banned spells in a pick\u2019s text', function () {
  const ch = pc([['Sorcerer', 1]], {}, { 'Sorcerer|bloodline|1|0': 'Arcane' });
  const text = E.choiceText(E.choiceSlots(ch).filter(function (s) { return s.list === 'bloodline'; })[0]);
  eq('substitutes named', has(text, 'comprehend languages (in place of identify) (3rd), blur (in place of invisibility)'), true);
  eq('others untouched', has(text, 'greater teleport (15th)'), true);
});

part('printed sheet', function () {
  const html = SH.html ? SH.html(pc([['Paladin', 5]], { cha: 16 }), E.derive(pc([['Paladin', 5]], { cha: 16 }))) : '';
  eq('the sheet prints the daily lines', has(html, 'Smite evil 2 a day'), true);
});

console.log('\nOther classes tests\n  pass ' + pass + '   fail ' + fails.length);
if (fails.length) { console.log('\nFailures:'); fails.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); }); process.exit(1); }
