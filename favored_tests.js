/* Pathfinder 1E Character Builder — human alternate favored class bonuses (APG).
   Run:  node favored_tests.js
   Numbers are worked by hand from the book text, not read back from the engine.
   --mutate=noeffects|anylevel|nocount|noundo each break one rule and must fail. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/storage.js');
require('./js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET, S = PF.STORE;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];
if (MUT === 'noeffects') E.favoredCount = function () { return 0; };
if (MUT === 'anylevel') E.favoredSpellRange = function () { return { min: 0, max: 9 }; };
if (MUT === 'nocount') {
  E.favoredOwed = function (ch) {
    const first = E.levelSequence(ch)[0];
    return first ? Math.max(0, E.classLevel(ch, first) - (ch.hp.favoredHp || 0) - (ch.favoredSkillRanks || 0)) : 0;
  };
}
if (MUT === 'noundo') {
  const undo = E.undoLevel;
  E.undoLevel = function (ch) { const had = ch.favoredAlt; const ok = undo(ch); ch.favoredAlt = had; return ok; };
}

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };
const pc = function (levels, scores, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'F', levels: levels.map(function (l) { return { cls: l[0], n: l[1] }; }) }, more || {});
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, scores || {});
  E.syncTrack(ch);
  return ch;
};
const take = function (ch, id, n, pick) {
  for (let i = 0; i < (n || 1); i++) {
    E.takeFavored(ch, 'alt:' + id);
    if (pick !== undefined) ch.favoredAlt[ch.favoredAlt.length - 1].pick = pick;
  }
  return ch;
};
const ids = function (ch, cls, at) {
  return E.favoredChoices(ch, cls, at).map(function (o) { return o[0]; }).filter(function (v) { return /^alt:/.test(v); });
};
const msgs = function (ch) { return E.validate(ch, E.derive(ch)).map(function (w) { return w.msg; }); };
const warned = function (ch, re) { return msgs(ch).some(function (m) { return re.test(m); }); };
const notes = function (ch) { return E.classNotes(ch, E.derive(ch)).filter(function (t) { return /^Favored class/.test(t); }).join('\n'); };
const has = function (list, text) { return list.indexOf(text) >= 0; };

/* --------------------------------------------------------------- every class has one */
part('coverage', function () {
  const missing = D.CLASSES.filter(function (c) { return !(E.HUMAN_FAVORED[c.name] || []).length; })
    .map(function (c) { return c.name; });
  eq('a human bonus for every class offered', [D.CLASSES.length, missing], [17, []]);
});

part('each class takes it at level-up, and undo gives it back', function () {
  D.CLASSES.forEach(function (c) {
    E.HUMAN_FAVORED[c.name].forEach(function (a) {
      const ch = pc([[c.name, 1]], { int: 16, wis: 16, cha: 16 });
      E.levelUp(ch, { cls: c.name, favored: 'alt:' + a.id });
      eq(c.name + ' ' + a.id + ' recorded', (ch.favoredAlt || []).map(function (x) { return [x.cls, x.opt, x.at]; }),
        [[c.name, a.id, 2]]);
      eq(c.name + ' ' + a.id + ' in place of hp and rank', [ch.hp.favoredHp || 0, ch.favoredSkillRanks || 0, E.favoredOwed(ch)],
        [0, 0, 1]);
      E.undoLevel(ch);
      eq(c.name + ' ' + a.id + ' undone', [ch.favoredAlt.length, E.totalLevel(ch)], [0, 1]);
    });
  });
});

part('only the favored class, and only humans', function () {
  const ch = pc([['Fighter', 1]]);
  E.levelUp(ch, { cls: 'Monk', favored: 'alt:ki' });
  eq('none for a level in another class', ch.favoredAlt.length, 0);
  eq('no other class\u2019s bonus', E.takeFavored(ch, 'alt:ki'), false);
  eq('an elf is offered none', ids(pc([['Bard', 1]], { cha: 16 }, { race: 'Elf' }), 'Bard', 1), []);

  const swap = take(pc([['Monk', 4]]), 'ki', 4);
  E.changeClass(swap, 0, 'Fighter');
  eq('after a change of class they are owed again', E.favoredOwed(swap), 4);
  eq('and the old ones are warned about', warned(swap, /4 favored class bonus\(es\) for Monk no longer count/), true);
});

part('older characters', function () {
  const old = pc([['Fighter', 3]]);
  delete old.favoredAlt;
  old.hp.favoredHp = 2;
  eq('owed as before', E.favoredOwed(old), 1);
  eq('nothing said about alternates', notes(old), '');
  const loaded = S.migrate(JSON.parse(JSON.stringify(old)));
  eq('loads with an empty list and the same counts', [loaded.favoredAlt, loaded.hp.favoredHp, E.favoredOwed(loaded)], [[], 2, 1]);
  eq('a saved bonus survives loading', S.migrate(JSON.parse(JSON.stringify(take(pc([['Monk', 4]]), 'ki')))).favoredAlt.length, 1);
});

part('the undo window names what goes', function () {
  const ch = pc([['Fighter', 1]]);
  E.levelUp(ch, { cls: 'Fighter', favored: 'alt:cmd' });
  ch.favoredAlt[0].pick = ['Trip', 'Disarm'];
  eq('listed', E.undoPreview(ch).filter(function (t) { return /^Favored/.test(t); }),
    ['Favored class bonus: +1 CMD against two combat maneuvers (Trip and Disarm)']);
});

/* --------------------------------------------------------------- numbers */
part('trap sense, superstitious, banner, ki', function () {
  const barb = take(pc([['Barbarian', 3]]), 'trapSense');
  const trap = function (ch) { return E.defenses(ch).saves.filter(function (t) { return /traps/.test(t); }); };
  eq('one half rounds down', trap(barb), ['+1 Reflex against traps']);
  eq('two make +1', trap(take(barb, 'trapSense')), ['+2 Reflex against traps']);
  eq('and in the AC note', E.defenses(barb).ac, ['+2 dodge AC against traps']);
  eq('not before trap sense', trap(take(pc([['Barbarian', 2]]), 'trapSense', 2)), []);
  eq('said so', /once you have trap sense/.test(notes(take(pc([['Barbarian', 2]]), 'trapSense', 2))), true);

  const sup = take(pc([['Barbarian', 4]], {}, { choices: { 'Barbarian|ragePower|2|0': 'Superstitious' } }), 'superstitious', 3);
  /* +2, +1 for 4 barbarian levels, +1 for three thirds */
  eq('superstitious', E.defenses(sup).saves.filter(function (t) { return /Superstitious/.test(t); }),
    ['+4 on saves against spells, supernatural and spell-like abilities while raging (Superstitious)']);

  const cav = take(pc([['Cavalier', 5]]), 'banner', 4);
  eq('banner saves', has(E.defenses(cav).saves, '+3 on saves against fear (banner)'), true);
  eq('banner charge', E.classNotes(cav, E.derive(cav)).some(function (t) {
    return /\+3 on saves against fear and \+2 to attack/.test(t);
  }), true);
  eq('three quarters are nothing yet', has(E.defenses(take(pc([['Cavalier', 5]]), 'banner', 3)).saves,
    '+2 on saves against fear (banner)'), true);

  const monk = take(pc([['Monk', 4]]), 'ki', 3);
  eq('ki before four', E.derive(monk).uses.ki.points, 2);
  eq('ki with four', E.derive(take(monk, 'ki')).uses.ki.points, 3);
});

part('notes for what is not a number on the sheet', function () {
  eq('outsiders', /\+3 on caster level checks/.test(notes(take(pc([['Cleric', 3]]), 'outsiders', 3))), true);
  eq('attitude', /\+1 on Diplomacy and Intimidate/.test(notes(take(pc([['Druid', 3]]), 'attitude', 3))), true);
});

part('fighter maneuvers', function () {
  const ch = pc([['Fighter', 3]]);
  take(ch, 'cmd', 1, ['Trip', 'Disarm']);
  take(ch, 'cmd', 1, ['Trip', 'Grapple']);
  eq('stacking by maneuver', E.defenses(ch).ac, ['+2 CMD against trip', '+1 CMD against disarm, grapple']);
  eq('unchosen is asked for', warned(take(ch, 'cmd'), /choose two different maneuvers/), true);
  const same = take(pc([['Fighter', 1]]), 'cmd', 1, ['Trip', 'Trip']);
  eq('the same one twice counts once and is asked again', [E.defenses(same).ac, warned(same, /two different/)],
    [['+1 CMD against trip'], true]);
});

part('paladin resistance', function () {
  const ch = pc([['Paladin', 3]]);
  take(ch, 'energy', 2, 'Fire');
  take(ch, 'energy', 1, 'Cold');
  eq('by kind', E.defenses(ch).saves.filter(function (t) { return /^resist/.test(t); }), ['resist fire 2', 'resist cold 1']);
  eq('ten at most', E.defenses(take(pc([['Paladin', 7]]), 'energy', 12, 'Acid')).saves, ['resist acid 10']);
});

part('animal companion', function () {
  const ch = pc([['Ranger', 4]], {}, { choices: { 'Ranger|huntersBond|4|0': 'Animal companion' }, companion: { type: D.COMPANIONS[0].name } });
  const before = E.companion(ch);
  take(ch, 'compHp', 2);
  take(ch, 'compRank', 1);
  const after = E.companion(ch);
  eq('hit points and ranks', [after.hp - before.hp, after.skillRanks.total - before.skillRanks.total], [2, 1]);
  ch.companion.hpMax = 30;
  eq('a typed total is left alone and said', [E.companion(ch).hp, /typed in/.test(notes(ch))], [30, true]);
  const bond = pc([['Ranger', 4]], {}, { choices: { 'Ranger|huntersBond|4|0': 'Companions' } });
  eq('waits without a companion', /once you have one/.test(notes(take(bond, 'compHp'))), true);
});

part('eidolon', function () {
  const ch = pc([['Summoner', 2]], {}, { eidolon: { form: 'quadruped', evolutions: [] } });
  const before = E.eidolon(ch);
  take(ch, 'eidHp', 2);
  take(ch, 'eidRank', 2);
  const after = E.eidolon(ch);
  eq('hit points and ranks', [after.hp - before.hp, after.skillRanks.total - before.skillRanks.total], [2, 2]);
});

part('rogue talent', function () {
  const ch = pc([['Rogue', 1]]);
  const extra = function () {
    return E.choiceSlots(ch).filter(function (s) { return s.key === 'Rogue|rogueTalent|favored|0'; });
  };
  for (let i = 0; i < 5; i++) E.levelUp(ch, { cls: 'Rogue', favored: 'alt:talent' });
  eq('five give nothing yet', [extra().length, /5 of the 6/.test(notes(ch))], [0, true]);
  E.levelUp(ch, { cls: 'Rogue', favored: 'alt:talent' });
  eq('the sixth gives a talent to choose', [extra().length, extra()[0] && extra()[0].options.length > 10], [1, true]);
  ch.choices['Rogue|rogueTalent|favored|0'] = 'Combat Trick';
  eq('it counts like any talent', E.talentSlots(ch), 1);
  E.undoLevel(ch);
  eq('undone with the level', [extra().length, ch.choices['Rogue|rogueTalent|favored|0']], [0, undefined]);
});

/* --------------------------------------------------------------- spells */
const opts = function (ch) {
  const a = ch.favoredAlt[ch.favoredAlt.length - 1];
  return E.favoredSpellOptions(ch, a);
};
const levels = function (ch) {
  return Array.from(new Set(opts(ch).map(function (s) { return s.level; }))).sort();
};

part('when a spell bonus is offered, and from which levels', function () {
  const smart = { int: 16, wis: 16, cha: 16 };
  const offered = function (cls, at) { return ids(pc([[cls, at]], smart), cls, at).length; };
  eq('bard, oracle, inquisitor, sorcerer from 1st', ['Bard', 'Oracle', 'Inquisitor', 'Sorcerer'].map(function (c) { return offered(c, 1); }), [1, 1, 1, 1]);
  eq('wizard and witch not before 2nd-level spells', ['Wizard', 'Witch'].map(function (c) { return [offered(c, 2), offered(c, 3)]; }), [[0, 1], [0, 1]]);
  eq('alchemist not before 2nd-level formulae', [offered('Alchemist', 3), offered('Alchemist', 4)], [0, 1]);
  eq('none for a caster too weak to cast above cantrips', ids(pc([['Sorcerer', 1]], { cha: 10 }), 'Sorcerer', 1), []);

  const sor = take(pc([['Sorcerer', 1]], smart), 'spell');
  eq('sorcerer 1: cantrips only', levels(sor), [0]);
  const sor4 = take(pc([['Sorcerer', 4]], smart), 'spell');
  eq('sorcerer 4: up to 1st', levels(sor4), [0, 1]);
  sor4.favoredAlt[0].at = 1;
  eq('judged at the level it was taken', levels(sor4), [0]);
  eq('wizard 3: 1st only', levels(take(pc([['Wizard', 3]], smart), 'bookSpell')), [1]);
  eq('alchemist 4: 1st only', levels(take(pc([['Alchemist', 4]], smart), 'formula')), [1]);
  eq('bard 7: up to 2nd', levels(take(pc([['Bard', 7]], smart), 'spell')), [0, 1, 2]);
});

part('a spell picked is known free', function () {
  const ch = take(pc([['Bard', 4]], { cha: 16 }), 'spell');
  const name = opts(ch).filter(function (s) { return s.level === 1; })[0].name;
  ch.spells.known = opts(ch).filter(function (s) { return s.level === 1 && s.name !== name; })
    .map(function (s) { return s.name; }).slice(0, 3);
  ch.favoredAlt[0].pick = name;
  const c = E.derive(ch).casting[0];
  eq('listed as a favored class spell', c.bonusSpells.filter(function (b) { return b.fcb; }).map(function (b) { return [b.name, b.level]; }), [[name, 1]]);
  ch.spells.known.push(name);
  eq('takes none of the spells known', E.spellsKnownOver(ch, E.derive(ch).casting), []);
  ch.spells.known.pop();
  eq('not offered a second time', opts(take(ch, 'spell')).some(function (s) { return s.name === name; }), false);
  eq('nor is one already known', opts(ch).some(function (s) { return s.name === ch.spells.known[0]; }), false);
  eq('shown on the printed sheet', /Favored class spells, known free/.test(SH.html(ch, E.derive(ch))), true);
});

part('a wizard prepares it', function () {
  const ch = take(pc([['Wizard', 3]], { int: 16 }), 'bookSpell');
  const name = opts(ch)[0].name;
  const book = function () { const d = E.derive(ch); return E.spellBudget(ch, d.casting)[0].book; };
  const free = book();
  ch.favoredAlt[0].pick = name;
  const prep = E.preparation(ch, E.derive(ch).casting)[0];
  eq('offered in a 1st-level slot', prep.rows.some(function (r) {
    return r.level === 1 && r.options.some(function (g) { return g.names.indexOf(name) >= 0; });
  }), true);
  eq('not one of the spellbook\u2019s free entries', [book().have, book().free], [free.have, free.free]);
});

part('a spell that no longer fits is warned', function () {
  const ch = take(pc([['Sorcerer', 4]], { cha: 16 }), 'spell');
  const high = D.SPELLS.filter(function (s) { return s.lv.W === 2 && !E.isBanned(s.name); })[0].name;
  ch.favoredAlt[0].pick = high;
  eq('too high', warned(ch, /is too high/), true);
  eq('unchosen is asked for', warned(take(ch, 'spell'), /choose the spell/), true);
});

part('printed sheet', function () {
  const ch = take(pc([['Cleric', 3]]), 'outsiders', 2);
  const html = SH.html(ch, E.derive(ch));
  eq('the note prints', /Favored class \(human, taken 2 times\): \+2 on caster level checks/.test(html), true);
});

console.log((fails.length ? '' : 'OK ') + pass + ' passed, ' + fails.length + ' failed');
fails.forEach(function (f) { console.log('  FAIL ' + f); });
process.exit(fails.length ? 1 : 0);
