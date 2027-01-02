/* Pathfinder 1E Character Builder — cleric subdomains and APG wizard schools.
   Run:  node subschool_tests.js
   Expected values are worked by hand from the book text, not read back from the engine.
   --mutate=keepold|noclash|anyspell|nopowers each break one rule and must fail.
   --root=path runs the suite against another copy of js/. */
'use strict';
const path = require('path');
const arg = function (k) { return (process.argv.find(function (a) { return a.indexOf('--' + k + '=') === 0; }) || '').split('=')[1]; };
const ROOT = path.resolve(arg('root') || __dirname);
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require(ROOT + '/js/data/' + f + '.js'); });
require(ROOT + '/js/engine.js');
require(ROOT + '/js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET;
const MUT = arg('mutate') || '';
if (MUT === 'keepold') {                          /* a subdomain that takes nothing away */
  (D.CHOICES.domain || []).forEach(function (o) { o.replaces = 'nothing'; });
}
if (MUT === 'noclash') E.choiceProblem = function () { return ''; };
if (MUT === 'anyspell') E.schoolHolds = function () { return true; };
if (MUT === 'nopowers') E.powers = function () { return []; };

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };
const pc = function (levels, scores, choices, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'S', race: 'Human', levels: levels.map(function (l) { return { cls: l[0], n: l[1] }; }),
    choices: choices || {} }, more || {});
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  ch.abilities.racial = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, scores || {});
  E.syncTrack(ch);
  return ch;
};
const names = function (ch) { return E.powers(ch, E.derive(ch)).map(function (p) { return p.name; }).sort(); };
const power = function (ch, name) { return E.powers(ch, E.derive(ch)).filter(function (p) { return p.name === name; })[0] || {}; };
const cleric = function (n, a, b, scores, more) {
  return pc([['Cleric', n]], scores || { wis: 16 }, { 'Cleric|domain|1|0': a || '', 'Cleric|domain|1|1': b || '' }, more);
};
const domainSpells = function (ch) {
  const d = E.derive(ch).casting[0].domain;
  return d ? d.spells.map(function (x) { return x.level + ' ' + x.name; }) : [];
};
const why = function (ch, key, name) {
  const slot = E.choiceSlots(ch).filter(function (s) { return s.key === key; })[0];
  return slot ? E.choiceProblem(ch, slot, name) : 'no such slot';
};
const domain = function (name) { return D.CHOICES.domain.filter(function (o) { return o.name === name; })[0]; };
const school = function (name) { return D.CHOICES.school.filter(function (o) { return o.name === name; })[0]; };
const subs = D.CHOICES.domain.filter(function (o) { return o.sub; });

part('subdomain list', function () {
  /* 66 subdomains; Archon, Azata, Demon and Devil belong to two domains each */
  eq('70 options', subs.length, 70);
  eq('each takes one power of its domain and adds its own', subs.filter(function (o) {
    const parent = domain(o.of).text;
    return parent.indexOf(o.replaces + ':') < 0 || o.text.indexOf('\n' + o.replaces + ':') >= 0
      || o.text.indexOf('\n' + o.power + ':') < 0;
  }).map(function (o) { return o.name; }), []);
  eq('each has four domain spells the sheet knows', subs.filter(function (o) {
    const got = E.derive(cleric(7, o.name, '')).casting[0].domain.spells;
    return got.length !== 4 || got.some(function (x) { return !E.findSpell(x.name); });
  }).map(function (o) { return o.name; }), []);
});

part('spells', function () {
  /* Cloud swaps only Air's 4th (solid fog); Good is untouched */
  eq('Cloud and Good', domainSpells(cleric(7, 'Cloud', 'Good')), ['1 obscuring mist', '1 protection from evil',
    '2 wind wall', '2 align weapon (good only)', '3 gaseous form', '3 magic circle against evil', '4 solid fog', '4 holy smite']);
  eq('Feather takes the 2nd and 3rd', domainSpells(cleric(7, 'Feather', '')),
    ['1 calm animals', '2 feather fall', '3 fly', '4 summon nature\u2019s ally IV (animals only)'.replace('\u2019', '\'')]);
});

part('powers', function () {
  eq('Air 6', names(cleric(6, 'Air')), ['Electricity Resistance', 'Lightning Arc']);
  eq('Cloud 6 loses the resistance', names(cleric(6, 'Cloud')), ['Lightning Arc']);
  eq('Wind loses the arc, not the resistance', names(cleric(6, 'Wind')), ['Electricity Resistance', 'Wind Blast']);
  eq('Wind Blast: 3 + WIS', power(cleric(6, 'Wind'), 'Wind Blast').uses, 6);
  eq('from says subdomain', power(cleric(6, 'Wind'), 'Wind Blast').from, 'Wind subdomain');
  eq('Language 5', names(cleric(5, 'Language')), ['Blast Rune']);
  eq('Language 6', names(cleric(6, 'Language')), ['Blast Rune', 'Rune Shift']);
  eq('Storms gale from 6th, its rounds the level', [names(cleric(5, 'Storms')).indexOf('Gale Aura'),
    power(cleric(6, 'Storms'), 'Gale Aura').uses], [-1, 6]);
  /* Light blinding flash, DC 10 + 2 + 3 */
  eq('a save DC', power(cleric(5, 'Light'), 'Blinding Flash').note, 'Fortitude DC 15');
  const feather = E.derive(cleric(5, 'Feather', '', { wis: 14 }));
  const skill = function (n) { return feather.skills.filter(function (s) { return s.name === n; })[0]; };
  eq('Eyes of the Hawk: +2 Perception at 5th (WIS +2)', skill('Perception').total, 4);
  eq('Feather class skills', [skill('Fly').isClass, skill('Knowledge (nature)').isClass], [true, true]);
});

part('one domain or its subdomain', function () {
  const k = 'Cleric|domain|1|1';
  eq('Cloud then Air', /Air domain/.test(why(cleric(5, 'Cloud'), k, 'Air')), true);
  eq('Air then Cloud', /Air domain/.test(why(cleric(5, 'Air'), k, 'Cloud')), true);
  eq('two subdomains of Air', /Air domain/.test(why(cleric(5, 'Cloud'), k, 'Wind')), true);
  eq('a two-domain subdomain once', /one domain only/.test(why(cleric(5, 'Archon (Good)', '', null, { alignment: 'Lawful Good' }), k, 'Archon (Law)')), true);
  eq('a different domain is fine', why(cleric(5, 'Archon (Good)', '', null, { alignment: 'Lawful Good' }), k, 'Law'), '');
  eq('and so is a different subdomain', why(cleric(5, 'Cloud'), k, 'Fire'), '');
  eq('alignment goes by the domain', /Law domain needs/.test(why(cleric(5, '', '', {}, { alignment: 'Neutral Good' }), k, 'Archon (Law)')), true);
});

part('druid and inquisitor', function () {
  const druid = function (bond) { return pc([['Druid', 4]], { wis: 16 }, { 'Druid|natureBond|1|0': bond }); };
  const slot = E.choiceSlots(druid('Feather'))[0];
  const offered = slot.options.map(function (o) { return o.name; });
  eq('a druid may take Cloud and Feather, not Metal', ['Cloud', 'Feather', 'Metal', 'Luck'].map(function (n) { return offered.indexOf(n) >= 0; }),
    [true, true, false, false]);
  eq('Feather still gives the animal at 4th', E.companionSources(druid('Feather')).map(function (s) { return s.level; }), [1]);
  eq('druid Feather spells', E.derive(druid('Feather')).casting[0].domain.spells.map(function (x) { return x.name; }),
    ['calm animals', 'feather fall']);
  eq('an inquisitor takes a subdomain', names(pc([['Inquisitor', 3]], { wis: 16 }, { 'Inquisitor|domain|1|0': 'Smoke' })), ['Cloud of Smoke']);
});

part('school list', function () {
  eq('9 standard, 4 elemental, 16 focused', [D.CHOICES.school.filter(function (o) { return !o.of && !o.element; }).length,
    D.CHOICES.school.filter(function (o) { return o.element; }).length,
    D.CHOICES.school.filter(function (o) { return o.of; }).length], [9, 4, 16]);
  eq('opposition offers only the standard eight', D.CHOICES.opposition.length, 8);
  /* every elemental spell is a wizard spell of that level in the builder */
  const off = [];
  D.CHOICES.school.filter(function (o) { return o.element; }).forEach(function (o) {
    Object.keys(o.spells).forEach(function (lv) {
      o.spells[lv].forEach(function (n) {
        const sp = E.findSpell(n);
        if (!sp || sp.lv.W !== Number(lv)) off.push(o.name + ' ' + lv + ' ' + n);
      });
    });
  });
  eq('elemental spells are all there at their levels', off, []);
  /* the powers listed at each level are the ones the text gives by then */
  const wrong = [];
  D.CHOICES.school.filter(function (o) { return o.of || o.element; }).forEach(function (o) {
    for (let L = 1; L <= 7; L++) {
      const b = o.text.split('\n').map(function (l) {
        const m = /^([A-Z][A-Za-z' -]+): /.exec(l);
        const at = /At (\d+)(?:st|nd|rd|th) level, (?:you|as)/.exec(l.slice(0, 60));
        return m && (at ? Number(at[1]) : 1) <= L ? m[1] : null;
      }).filter(Boolean).sort();
      const a = names(pc([['Wizard', L]], { int: 16 }, { 'Wizard|school|1|0': o.name }));
      if (JSON.stringify(a) !== JSON.stringify(b)) wrong.push(o.name + ' ' + L + ': ' + a.join('/') + ' not ' + b.join('/'));
    }
  });
  eq('school powers by level', wrong.slice(0, 3), []);
});

const wiz = function (n, name, more, choices) {
  return pc([['Wizard', n]], { int: 16, dex: 14 }, Object.assign({ 'Wizard|school|1|0': name }, choices || {}), more);
};
const slotKinds = function (ch) { return E.choiceSlots(ch).map(function (s) { return s.list; }); };

part('what a school asks', function () {
  eq('an elemental school asks no opposition', slotKinds(wiz(5, 'Air')).indexOf('opposition'), -1);
  eq('a focused school asks two', slotKinds(wiz(5, 'Admixture')).filter(function (l) { return l === 'opposition'; }).length, 2);
  eq('Enhancement and Shapechange keep physical enhancement', ['Enhancement', 'Shapechange', 'Air'].map(function (n) {
    return slotKinds(wiz(5, n)).indexOf('physical') >= 0;
  }), [true, true, false]);
  const str = { 'Wizard|physical|1|0': 'Strength' };
  eq('and it counts: +2 at 5th', E.schoolEnhancement(wiz(5, 'Enhancement', {}, str)), { str: 2 });
  eq('its own school cannot be opposed', /Evocation cannot be both/.test(why(wiz(5, 'Admixture'), 'Wizard|opposition|1|0', 'Evocation')), true);
  eq('nor the other way round', /Evocation cannot be both/.test(why(wiz(5, '', {}, { 'Wizard|opposition|1|0': 'Evocation' }),
    'Wizard|school|1|0', 'Admixture')), true);
});

part('elemental powers', function () {
  const air = wiz(5, 'Air');
  eq('Air 5', names(air), ['Air Supremacy', 'Lightning Flash']);
  /* DEX +2, supremacy 2 + 1 */
  eq('Fly gets the enhancement', E.derive(air).skills.filter(function (s) { return s.name === 'Fly'; })[0].total, 5);
  eq('Lightning Flash: 3 + INT, DC 10 + 2 + 3', [power(air, 'Lightning Flash').uses, power(air, 'Lightning Flash').note],
    [6, '1d6 +2 electricity, Reflex DC 15']);
  eq('Water adds to Swim', E.derive(wiz(1, 'Water')).skills.filter(function (s) { return s.name === 'Swim'; })[0].total, 2);
});

part('focused powers', function () {
  eq('Admixture 5', names(wiz(5, 'Admixture')), ['Intense Spells', 'Versatile Evocation']);
  eq('Controller has no Enchanting Smile', E.derive(wiz(5, 'Controller')).skills.filter(function (s) { return s.name === 'Bluff'; })[0].total, 0);
  eq('Scryer keeps Forewarned: +2 initiative at 5th', E.derive(wiz(5, 'Scryer')).init - E.derive(wiz(5, 'Air')).init, 2);
  eq('Life gives no necromancy feat, Undead does', E.featsEarned(wiz(5, 'Undead')) - E.featsEarned(wiz(5, 'Life')), 1);
  eq('Counterspell 6th: the feat and one use', [E.hasFeat(wiz(6, 'Counterspell'), 'Improved Counterspell') ? 1 : 0,
    power(wiz(6, 'Counterspell'), 'Counterspell Mastery').uses], [1, 1]);
  eq('not at 5th', E.freeFeats(wiz(5, 'Counterspell')).filter(function (f) { return f.name === 'Improved Counterspell'; }).length, 0);
});

const book = { spells: { known: ['Feather Fall', 'Magic Missile', 'Grease', 'Resist Energy', 'Gust of Wind'], prepared: {}, notes: '' } };
const rows = function (ch) { return E.preparation(ch, E.derive(ch).casting)[0].rows; };
const offered = function (ch, level) {
  const r = rows(ch).filter(function (x) { return x.kind === 'school' && x.level === level; })[0];
  return r ? r.options.filter(function (g) { return g.level === level; }).reduce(function (a, g) { return a.concat(g.names); }, []) : null;
};
part('the school slot', function () {
  eq('Air: its own list only', offered(wiz(3, 'Air', book), 1), ['Feather Fall']);
  eq('Admixture: evocations', offered(wiz(3, 'Admixture', book), 1), ['Magic Missile']);
  eq('the casting line names both', E.derive(wiz(3, 'Admixture')).casting[0].school, 'Admixture (Evocation)');
  const with1 = function (spell, level) {
    const ch = wiz(3, 'Air', Object.assign({}, book));
    const key = rows(ch).filter(function (r) { return r.level === level && !r.kind; })[0].key;
    ch.spells = { known: book.spells.known, prepared: {}, notes: '' };
    ch.spells.prepared[key] = { spell: spell };
    return rows(ch).filter(function (r) { return r.key === key; })[0].note;
  };
  eq('an opposed spell takes two slots', with1('Grease', 1), 'opposed element: takes two slots');
  eq('a spell on both lists is left to the DM', /ask the DM/.test(with1('Resist Energy', 2)), true);
  eq('an own spell says nothing', with1('Gust of Wind', 2), '');
});

part('print', function () {
  const ch = cleric(5, 'Cloud', 'Good');
  const html = SH.html(ch, E.derive(ch));
  eq('the sheet prints the subdomain spells and power', [html.indexOf('solid fog') >= 0, html.indexOf('Cloud subdomain of Air') >= 0], [true, true]);
  const w = wiz(5, 'Air', book);
  eq('and the elemental school', SH.html(w, E.derive(w)).indexOf('Lightning Flash') >= 0, true);
});

console.log('\nSubdomain and school tests\n  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f) { console.log('  FAIL ' + f); });
process.exit(fails.length ? 1 : 0);
