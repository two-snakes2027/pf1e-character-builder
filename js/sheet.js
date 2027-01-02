/* Pathfinder 1E Character Builder — the printable character sheet.
   PF.SHEET.html(ch, d, ctx) returns the whole sheet as a string: ch is the character, d is
   E.derive(ch), ctx is { mysteries: [], claimed: E.claimedRows(ch, mysteries) }. It is printed,
   or saved as a PDF from the print dialog. Nothing here edits the character.

   A mystery item prints only what its player may see: its look and the effects already
   discovered. The DM's truth and undiscovered effects are never put in the string. */
(function () {
  const PF = (window.PF = window.PF || {});
  const E = PF.ENGINE, D = PF.DATA;
  const S = (PF.SHEET = {});

  const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

  const esc = function (v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  const sign = function (n) { return E.sign(Number(n) || 0); };
  const round = function (n) { return Math.round((Number(n) || 0) * 100) / 100; };
  const ordinal = function (n) {
    return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd'
      : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
  };

  /* ------------------------------------------------------------------ pieces */
  const section = function (title, body, cls) {
    return body ? '<section class="sh-sec ' + (cls || '') + '"><h2>' + esc(title) + '</h2>' + body + '</section>' : '';
  };
  /* `cells` are already HTML. */
  const table = function (heads, rows, cls) {
    if (!rows.length) return '';
    return '<table class="' + (cls || '') + '"><thead><tr>' + heads.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('')
      + '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + '>'
          + r.cells.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
  };
  /* One paragraph to a line. Only an entry of several may break across columns and pages. */
  const entry = function (name, meta, text) {
    const lines = text ? String(text).split('\n').filter(Boolean) : [];
    return '<div class="sh-entry' + (lines.length > 1 ? ' sh-long' : '') + '"><b>' + esc(name) + '</b>'
      + (meta ? ' <i>' + esc(meta) + '</i>' : '')
      + (lines.length ? '<div class="sh-text">' + lines.map(function (l) {
        /* a single paragraph has no named parts: a colon in it is only a colon */
        const h = esc(l);
        return '<div>' + (lines.length > 1 ? h.replace(/^[A-Z][^.:]{0,40}:(?= )/, '<b>$&</b>') : h) + '</div>';
      }).join('') + '</div>' : '') + '</div>';
  };
  const box = function (label, value, sub) {
    return '<div class="sh-box"><span class="sh-label">' + esc(label) + '</span><span class="sh-value">' + value + '</span>'
      + (sub ? '<span class="sh-sub">' + esc(sub) + '</span>' : '') + '</div>';
  };
  const line = function (label, value) {
    return value ? '<div><b>' + esc(label) + '</b> ' + esc(value) + '</div>' : '';
  };

  /* ------------------------------------------------------------------ header */
  function header(ch, d) {
    const classes = (ch.levels || []).map(function (l) {
      const arch = E.archetypesOf(ch, l.cls).map(function (a) { return a.name; });
      return l.cls + ' ' + l.n + (arch.length ? ' (' + arch.join(', ') + ')' : '');
    }).join(' / ');
    const facts = [['Player', ch.player], ['Level', String(d.level)], ['XP', String(ch.xp || 0)],
      ['Alignment', ch.alignment], ['Race', ch.race], ['Homeland', ch.homeland], ['Deity', ch.deity],
      ['Gender', ch.gender], ['Age', ch.age], ['Height', ch.height], ['Weight', ch.weight],
      ['Eyes', ch.eyes], ['Hair', ch.hair], ['Luck', ch.luck ? String(ch.luck) : '']];
    return '<header><div class="sh-title"><h1>' + esc(ch.name || 'Unnamed') + '</h1><div class="sh-class">'
      + esc(classes || 'No class levels') + '</div></div><div class="sh-facts">'
      + facts.map(function (f) {
        return '<div><span class="sh-label">' + f[0] + '</span><span>' + (esc(f[1]) || '&nbsp;') + '</span></div>';
      }).join('') + '</div></header>';
  }

  /* ------------------------------------------------------------------ numbers */
  function statistics(ch, d) {
    /* a number typed over by hand is starred, as it is not what the rules compute */
    const ov = function (key, shown) { return esc(shown) + (d.overridden && d.overridden[key] ? '*' : ''); };
    const abilities = '<div class="sh-row">' + ABIL.map(function (k) {
      return box(k.toUpperCase(), esc(d.abilities[k]), sign(d.mods[k]));
    }).join('') + '</div>';

    const ac = d.ac;
    const acParts = [['armor', ac.armor], ['shield', ac.shield], ['DEX', ac.dex], ['size', ac.size],
      ['natural', ac.natural], ['deflect', ac.deflection], ['dodge', ac.dodge], ['monk', ac.monk],
      ['rage', ac.rage], ['misc', ac.misc]].filter(function (p) { return p[1]; })
      .map(function (p) { return p[0] + ' ' + sign(p[1]); }).join(', ');
    const hpNow = ch.hp.current === null || ch.hp.current === undefined ? null : Number(ch.hp.current);
    const vitals = '<div class="sh-row">'
      + box('Hit Points', ov('hpMax', d.hp.max), hpNow !== null && hpNow !== d.hp.max ? 'now ' + hpNow : '')
      + box('Wounds / current', '&nbsp;', '')
      + box('Armor Class', ov('ac', ac.total))
      + box('Touch', ov('touch', ac.touch))
      + box('Flat-footed', ov('flatFooted', ac.flatFooted))
      + box('Initiative', ov('init', sign(d.init)))
      + box('Speed', ov('speed', d.speed) + ' <small>ft.</small>', 'run ' + d.speedRun + ' ft.')
      + '</div>';
    const defence = '<div class="sh-row">'
      + box('Fortitude', ov('fort', sign(d.saves.fort.total)))
      + box('Reflex', ov('ref', sign(d.saves.ref.total)))
      + box('Will', ov('will', sign(d.saves.will.total)))
      + box('Base Attack', ov('bab', sign(d.babBase)), d.attackSeq.map(sign).join(' / '))
      + box('Melee', sign(d.melee))
      + box('Ranged', sign(d.ranged))
      + box('CMB', ov('cmb', sign(d.cmb)))
      + box('CMD', ov('cmd', d.cmd), 'flat ' + E.flatCmd(d))
      + '</div>';
    const notes = [acParts ? 'AC: 10, ' + acParts : '']
      .concat(d.defense.dr ? ['DR ' + d.defense.dr + '/—'] : [], d.defense.ac, d.defense.saves,
        d.speedNote ? [d.speedNote] : [])
      .filter(Boolean);
    const starred = Object.keys(d.overridden || {}).length ? '<div class="sh-note">* set by hand</div>' : '';
    return abilities + vitals + defence
      + notes.map(function (n) { return '<div class="sh-note">' + esc(n) + '</div>'; }).join('') + starred;
  }

  function combat(ch, d, claimed) {
    const rows = (d.form ? [] : d.weapons).map(function (w, i) {
      const notes = [w.special, w.note, w.proficient ? '' : 'not proficient', w.seized ? 'seized' : '',
        claimed.weapons[i] ? 'effects undiscovered' : '',
        w.flurry ? 'flurry ' + w.flurry.seq.map(sign).join('/') + ' · ' + w.flurry.damage : '']
        .filter(function (x) { return x && x !== '—'; }).join(' · ');
      return { cls: w.seized ? 'sh-off' : '', cells: ['<b>' + esc(w.name) + '</b>', esc(w.attackSeq.map(sign).join('/')),
        esc(w.damage), esc(w.threat), esc(w.crit), esc(w.type), esc(w.range), '<small>' + esc(notes) + '</small>'] };
    });
    (d.natural || []).forEach(function (a) {
      rows.push({ cells: ['<b>' + esc((a.count > 1 ? a.count + ' × ' : '') + a.name) + '</b>', esc(sign(a.attack)),
        esc(a.damage), esc(a.threat || ''), esc(a.crit || ''), esc(a.type || ''), '', '<small>' + esc(['natural attack', a.note].filter(Boolean).join(' · ')) + '</small>'] });
    });
    const a = E.armorDef(ch), s = E.shieldDef(ch);
    const worn = function (name, enh, mw) {
      if (!name || name === 'None') return 'none';
      return name + (enh ? ' +' + enh : mw ? ' (masterwork)' : '');
    };
    const gear = '<div class="sh-note">Armor: ' + esc(worn(ch.armor, ch.armorEnh, ch.armorMw))
      + ' · Shield: ' + esc(worn(ch.shield, ch.shieldEnh, ch.shieldMw))
      + ' · Check penalty ' + esc(d.acp) + ' · Max DEX ' + (d.ac.maxDex === null ? 'none' : sign(d.ac.maxDex))
      + ' · Arcane failure ' + esc(d.asf) + '% · Worn ' + round((a.w || 0) + (s.w || 0)) + ' lb.'
      + (d.form ? ' · melded in wild shape' : '') + '</div>';
    return section('Attacks', table(['Weapon', 'Attack', 'Damage', 'Threat', 'Crit', 'Type', 'Range', 'Notes'], rows, 'sh-weapons')
      + gear);
  }

  /* Used ones print crossed, so the printout carries on from where the screen was. */
  function ticks(p) {
    return p.max <= 40 ? '<span class="sh-ticks">' + new Array(p.used + 1).join('☒') + new Array(p.left + 1).join('☐') + '</span>' : '';
  }

  const perDay = function (p) { return p.uses + ' ' + (p.uses === 1 ? p.unit.replace(/s$/, '') : p.unit) + ' a day'; };

  /* A domain's or bloodline's own text names every power it ever gives. The powers the character
     has are printed on their own, so the pick keeps only what is not a power. */
  const pickText = function (s) {
    const text = E.choiceText(s);
    if (s.list === 'bloodline') {
      return text.split('\n').filter(function (l) { return /^(Class skill:|Bonus spells:|Bonus feats:|\*)/.test(l); }).join('\n');
    }
    if (s.list === 'domain' || (s.list === 'natureBond' && s.value !== 'Animal companion')) {
      return text.split('\n').filter(function (l, i) { return i === 0 || /^Domain spells:/i.test(l); }).join('\n');
    }
    /* the companion's option text is about this app's screen, and it has its own section */
    return s.value === 'Animal companion' ? '' : text;
  };

  /* Class resources: a row of boxes to tick off for anything with a count per day. */
  function resources(ch, d) {
    const u = d.uses, out = [], pools = E.pools(ch, d);
    const add = function (text, key) {
      const p = pools.filter(function (x) { return x.key === key; })[0];
      out.push('<div class="sh-entry">' + esc(text) + ' ' + (p ? ticks(p) : '') + '</div>');
    };
    if (u.rageRounds !== undefined) add('Rage: ' + u.rageRounds + ' rounds a day', 'rage');
    if (u.performanceRounds !== undefined) add('Bardic performance: ' + u.performanceRounds + ' rounds a day', 'performance');
    if (u.bombs) {
      const b = u.bombs;
      add('Bombs ' + b.perDay + ' a day · ranged touch ' + sign(b.attack) + ' · ' + b.damage + ' fire · splash ' + b.splash
        + ' · Reflex DC ' + b.dc + ' · ' + b.range + ' ft.', 'bombs');
      b.kinds.forEach(function (k) { add(E.bombLine(k)); });
      if (b.kinds.length > 1) add('A bomb takes only one of these changes.');
      if (b.precise) add('Precise bombs: leave up to ' + b.precise + ' squares out of the splash.');
    }
    (u.daily || []).forEach(function (x) { add(x.line, x.key); });
    E.classNotes(ch, d).forEach(function (t) { add(t); });
    if (E.hasFeralMutagen(ch)) add(E.FERAL_HINT);
    if (u.wildShape) add('Wild shape ' + u.wildShape.perDay + ' a day, ' + u.wildShape.hours + ' hours each', 'wildShape');
    if (d.unarmed) {
      const un = d.unarmed;
      add('Unarmed strike ' + un.attackSeq.map(sign).join('/') + ' · ' + un.damage
        + (un.flurry ? ' · flurry of blows ' + un.flurry.seq.map(sign).join('/') + ' · ' + un.flurry.damage : ''));
    }
    if (u.ki) add('Ki pool ' + u.ki.points + ' points' + (u.ki.strike ? ' · ki strike: ' + u.ki.strike : ''), 'ki');
    if (u.stunningFist) {
      add('Stunning Fist ' + u.stunningFist.perDay + ' a day · Fortitude DC ' + u.stunningFist.dc, 'stunningFist');
    }
    (u.powers || []).forEach(function (p) {
      if (p.uses > 0) add(p.name + ' (' + p.from + '): ' + perDay(p) + (p.note ? ' · ' + p.note : ''), p.key);
    });
    (u.wildEmpathy || []).forEach(function (w) { add('Wild empathy ' + sign(w.total) + ' (' + w.cls + ')'); });
    if (d.form) add('In wild shape: these numbers are for the form now taken.');
    return section('Daily resources', out.join(''));
  }

  function skills(d) {
    const rows = d.skills.map(function (s) {
      const other = s.feat + s.item + s.misc + s.acp + s.size;
      return { cls: s.usable ? '' : 'sh-off', cells: [
        s.isClass ? '★' : '',
        esc(s.name + (s.spec ? ' (' + s.spec + ')' : '')) + (s.trainedOnly ? ' <small>trained</small>' : '')
          + (s.via ? ' <small>uses ' + esc(s.via) + '</small>' : '')
          + (s.note ? ' <small>' + esc(s.note) + '</small>' : ''),
        esc(s.ab.toUpperCase()), '<b>' + esc(sign(s.total)) + '</b>', s.ranks ? esc(s.ranks) : '',
        esc(sign(s.ability)), s.classBonus ? '+' + esc(s.classBonus) : '', other ? esc(sign(other)) : ''] };
    });
    return section('Skills', table(['', 'Skill', 'Abil.', 'Total', 'Ranks', 'Mod', 'Class', 'Other'], rows, 'sh-skills')
      + '<div class="sh-note">★ class skill · a grey row cannot be used now</div>', 'sh-skillsec');
  }

  /* ------------------------------------------------------------------ abilities */
  function feats(ch) {
    const out = [];
    E.freeFeats(ch).forEach(function (g) {
      const def = D.FEAT_BY_NAME[g.name];
      out.push(entry(g.name, 'free ' + g.cls + ' feat', g.text || (def && def.benefit)));
    });
    (ch.feats || []).forEach(function (f) {
      const def = D.FEAT_BY_NAME[f.name];
      out.push(entry(f.name + (f.choice ? ' (' + f.choice + ')' : ''), '', def && def.benefit));
    });
    return section('Feats', out.join(''));
  }

  function traitsAndLanguages(ch) {
    const traits = (ch.traits || []).filter(Boolean).map(function (t) {
      const def = E.traitByName(t);
      return def ? entry(def.name, def.type.toLowerCase(), def.text) : entry(t, '', '');
    }).join('');
    const tongues = [E.nativeLanguage(ch)]
      .concat(E.freeLanguages(ch).map(function (f) { return f.name; }), E.cleanLanguages(ch),
        E.classLanguages(ch).map(function (l) { return l.name; }))
      .filter(Boolean);
    return section('Traits', traits) + section('Languages', tongues.length ? '<div>' + esc(tongues.join(', ')) + '</div>' : '');
  }

  function classAbilities(ch, d) {
    const held = E.powers(ch, d);
    const features = (ch.levels || []).map(function (l) {
      const c = E.classDef(ch, l.cls);
      const got = ((c && c.features) || []).filter(function (f) { return f.lvl <= l.n; });
      if (!got.length) return '';
      return '<h3>' + esc(c.name + ' ' + l.n) + '</h3>' + got.map(function (f) {
        /* a named power is printed in full under its own heading, not twice */
        const shown = E.featureShown(ch, f, held);
        return entry(shown.name, 'level ' + f.lvl + (f.archetype ? ' · ' + f.archetype : ''),
          shown.found.length ? 'See Domain and bloodline powers.' : shown.text);
      }).join('');
    }).join('');
    const choices = E.choiceSlots(ch).filter(function (s) { return s.value; }).map(function (s) {
      return entry(s.label + ': ' + s.value + (s.detail ? ' (' + s.detail + ')' : ''), s.cls + ' ' + s.level, pickText(s));
    }).join('');
    const powers = held.map(function (p) {
      return entry(p.name, [p.from, 'level ' + p.level, p.uses === null ? '' : perDay(p), p.note]
        .filter(Boolean).join(' · '), p.text);
    }).join('');
    const a = ch.arduin;
    const arduin = a ? entry(a.title, (a.chartKey ? a.chartKey + ' chart' : '') + (a.roll ? ' · rolled ' + a.roll : ''), a.text) : '';
    const specials = (ch.specials || []).map(function (s) { return entry(s.name, '', s.text); }).join('');
    return section('Class features', features) + section('Domain and bloodline powers', powers)
      + section('Class choices', choices)
      + section('Arduin special ability', arduin) + section('Other special abilities', specials);
  }

  function companion(d) {
    const c = d.companion;
    if (!c) return '';
    const attacks = c.attacks.map(function (a) {
      return (a.count > 1 ? a.count + ' × ' : '') + a.name + ' ' + sign(a.attack) + ' · ' + a.damage;
    }).join('; ');
    const trained = (c.skills || []).filter(function (s) { return s.ranks; })
      .map(function (s) { return s.name + ' ' + sign(s.total); }).join(', ');
    const pick = d.companionPick || {};
    return section('Animal companion' + (pick.name ? ': ' + pick.name : ''),
      line(pick.type || 'Animal', c.sizeName + ' · ' + c.hd + ' HD · HP ' + c.hp + ' · Initiative ' + sign(c.init)
        + ' · Speed ' + c.speed + ' ft.' + (c.otherSpeed ? ', ' + c.otherSpeed : ''))
      + line('Abilities', ABIL.map(function (k) { return k.toUpperCase() + ' ' + c.abilities[k]; }).join(' · '))
      + line('Defense', 'AC ' + c.ac + ' (touch ' + c.touch + ', flat-footed ' + c.flatFooted + ') · Fort ' + sign(c.fort)
        + ' · Ref ' + sign(c.ref) + ' · Will ' + sign(c.will))
      + line('Offense', 'Base attack ' + sign(c.bab) + ' · CMB ' + sign(c.cmb) + ' · CMD ' + c.cmd)
      + line('Attacks', attacks)
      + line('Special', c.special.join(', ') + (c.qualities ? ' · ' + c.qualities : ''))
      + line('Feats', (pick.feats || []).filter(Boolean).join(', '))
      + line('Skills', trained)
      + line('Tricks', pick.tricks));
  }

  function eidolon(d) {
    const c = d.eidolon;
    if (!c || !c.form) return '';
    const pick = d.eidolonPick || {};
    const attacks = c.attacks.map(function (a) {
      return (a.count > 1 ? a.count + ' × ' : '') + a.name + ' ' + sign(a.attack) + ' · ' + a.damage
        + (a.grappled ? ' (on a grappled foe)' : '');
    }).join('; ');
    const trained = c.skills.filter(function (s) { return s.ranks || s.racial; })
      .map(function (s) { return s.name + ' ' + sign(s.total); }).join(', ');
    const evolutions = (pick.evolutions || []).filter(function (e) { return e && e.name; }).map(function (e) {
      const more = [e.pick, e.more ? (e.name === 'Flight' ? 'magical' : e.name === 'Poison' ? 'Con' : 'martial') : '']
        .filter(Boolean).join(', ');
      return e.name + (more ? ' (' + more + ')' : '');
    }).join(', ');
    return section('Eidolon' + (pick.name ? ': ' + pick.name : ''),
      line(c.formName, c.sizeName + ' outsider · ' + c.hd + ' HD · HP ' + c.hp + ' · Initiative ' + sign(c.init)
        + ' · Speed ' + c.speed + ' ft.' + (c.otherSpeed ? ', ' + c.otherSpeed : ''))
      + line('Abilities', ABIL.map(function (k) { return k.toUpperCase() + ' ' + c.abilities[k]; }).join(' · '))
      + line('Defense', 'AC ' + c.ac + ' (touch ' + c.touch + ', flat-footed ' + c.flatFooted + ') · Fort ' + sign(c.fort)
        + ' · Ref ' + sign(c.ref) + ' · Will ' + sign(c.will)
        + (c.defenses.length ? ' · ' + c.defenses.join(', ') : ''))
      + line('Offense', 'Base attack ' + sign(c.bab) + ' · CMB ' + sign(c.cmb) + ' · CMD ' + c.cmd)
      + line('Attacks', attacks)
      + line('Evolutions (' + c.spent + ' of ' + c.pool + ' points)', evolutions)
      + line('Special', c.special.join(', '))
      + line('Feats', (pick.feats || []).filter(Boolean).join(', '))
      + line('Skills', trained));
  }

  /* ------------------------------------------------------------------ spells */
  function spells(ch, d) {
    const cs = d.casting || [];
    const known = (ch.spells && ch.spells.known) || [];
    if (!cs.length && !known.length) return '';

    const slotPools = E.pools(ch, d).filter(function (p) { return p.group === 'slot'; });
    const casters = cs.map(function (c) {
      const slots = Object.keys(c.slots).map(Number).sort(function (a, b) { return a - b; }).map(function (L) {
        if (L === 0) return (c.zeroLabel || 'cantrips') + (c.cantripsAtWill ? ' at will' : ' ' + c.slots[L]);
        return ordinal(L) + ' ' + c.slots[L] + ' (DC ' + (c.saveDcBase + L) + ')';
      }).join(' · ');
      return '<div class="sh-entry"><b>' + esc(c.cls) + '</b> <i>' + esc(c.type + ' · ' + c.ability.toUpperCase() + ' '
        + sign(c.abilityMod) + ' · caster level ' + c.casterLevel + ' · concentration ' + sign(c.concentration)) + '</i>'
        + line('Per day', slots)
        + slotPools.filter(function (p) { return p.cls === c.cls; }).map(function (p) {
          return '<div class="sh-slots">' + ordinal(p.level) + '-level slots ' + ticks(p) + '</div>';
        }).join('')
        + (c.school ? line('School', c.school) : '')
        + (c.domain ? line(c.domain.name + ' domain', c.domain.spells.map(function (x) {
          return ordinal(x.level) + ' ' + x.name;
        }).join(' · ')) : '')
        + E.bonusSpellLines(c).map(function (b) { return line(b.label + ', known free', b.text); }).join('')
        + (c.spontaneous.length ? line('Spontaneous casting', 'lose a prepared spell (not an orison or the domain spell) '
          + 'to cast ' + c.spontaneous.join(' · ') + ', at its level or lower') : '')
        + '</div>';
    }).join('');

    /* An empty slot prints as a blank to write in. */
    const prepared = E.preparation(ch, cs).filter(function (p) { return p.rows.length; }).map(function (p) {
      return '<h3>' + esc(p.cls) + ': prepared</h3>' + table(['Level', 'Spell', 'Cast'], p.rows.map(function (r) {
        return { cells: [esc((r.level ? ordinal(r.level) : (p.zeroLabel || 'cantrip')) + (r.kind ? ' ' + r.kind : '')),
          esc(r.spell) || '&nbsp;', r.expendable ? (r.cast ? '☒' : '☐') : ''] };
      }), 'sh-prep');
    }).join('');

    const slots = E.inSlots(E.preparation(ch, cs));
    const names = known.concat(Object.keys(slots));
    E.preparation(ch, cs).forEach(function (p) {
      p.rows.forEach(function (r) { if (r.spell) names.push(r.spell); });
    });
    cs.forEach(function (c) { names.push.apply(names, c.spontaneous); });
    /* A bloodline spell sits at the level the bloodline gives it, on the sorcerer list or not. */
    const bloodLevel = {};
    cs.forEach(function (c) {
      c.bonusSpells.forEach(function (b) { names.push(b.name); bloodLevel[b.name] = b.level; });
    });
    const keys = cs.map(function (c) { return c.listKey; }).filter(Boolean);
    const levelOf = function (def) {
      if (!def) return 99;
      if (bloodLevel[def.name] !== undefined) return bloodLevel[def.name];
      const mine = keys.filter(function (k) { return def.lv[k] !== undefined; });
      return Math.min.apply(null, (mine.length ? mine : Object.keys(def.lv)).map(function (k) { return def.lv[k]; }));
    };
    const seen = {};
    const list = names.filter(function (n) { const had = seen[n]; seen[n] = true; return n && !had; })
      .map(function (n) { return { name: n, def: D.SPELL_BY_NAME[n], lv: levelOf(D.SPELL_BY_NAME[n]) }; })
      .sort(function (a, b) { return a.lv - b.lv || a.name.localeCompare(b.name); });
    let last = null;
    const details = list.map(function (s) {
      const head = s.lv === last ? '' : '<h3>' + (s.lv === 99 ? 'Other'
        : s.lv === 0 ? (cs[0] && cs[0].zeroLabel === 'orisons' ? 'Orisons' : 'Cantrips') : ordinal(s.lv) + '-level') + '</h3>';
      last = s.lv;
      const def = s.def;
      if (!def) return head + entry(s.name, '', '');
      const facts = [['Casting', def.ct], ['Range', def.rng], ['Duration', def.dur], ['Save', def.save], ['SR', def.sr],
        ['Comp.', def.comp]].filter(function (f) { return f[1]; }).map(function (f) { return f[0] + ' ' + f[1]; }).join(' · ');
      const owner = E.spellHolders(cs, def).length > 1 ? E.spellOwner(ch, cs, def) : '';
      return head + '<div class="sh-entry"><b>' + esc(s.name) + '</b> <i>' + esc(def.school + (owner ? ' · ' + owner : '')) + '</i>'
        + '<div class="sh-text">' + esc(def.desc) + '</div><small>' + esc(facts) + '</small></div>';
    }).join('');

    const notes = ch.spells && ch.spells.notes ? '<h3>Notes</h3><div class="sh-pre">' + esc(ch.spells.notes) + '</div>' : '';
    return section('Spells', casters + prepared + details + notes, 'sh-spells');
  }

  /* ------------------------------------------------------------------ possessions */
  function possessions(ch, d, ctx) {
    const claimed = ctx.claimed;
    const magic = (ch.magic || []).map(function (m, i) {
      if (claimed.magic[i]) return null;
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === m.name; });
      return { cls: m.seized ? 'sh-off' : '', cells: ['<b>' + esc(m.name) + '</b>' + (m.seized ? ' <small>seized</small>' : ''),
        esc(m.slot || (def && def.slot) || ''), esc(def ? def.w : ''), '<small>' + esc(m.note || (def && def.desc) || '') + '</small>'] };
    }).filter(Boolean);

    const mysteries = (ctx.mysteries || []).filter(function (it) { return it.visible; }).map(function (it) {
      const shown = (it.clues || []).filter(function (c) { return c.shown; });
      return '<div class="sh-entry"><b>' + esc(it.name) + '</b>'
        + (it.look ? '<div class="sh-pre">' + esc(it.look) + '</div>' : '')
        + shown.map(function (c) { return '<div class="sh-text">• ' + esc(c.text) + '</div>'; }).join('') + '</div>';
    }).join('');

    const gear = (ch.items || []).map(function (it, i) {
      if (claimed.items[i]) return null;
      return { cls: it.seized ? 'sh-off' : '', cells: [esc(it.name) + (it.seized ? ' <small>seized</small>' : ''),
        esc(it.qty === undefined ? 1 : it.qty), esc(round((Number(it.w) || 0) * (Number(it.qty) || 1))),
        '<small>' + esc(it.note) + '</small>'] };
    }).filter(Boolean);

    const w = ch.wealth, c = d.carry;
    const money = '<div class="sh-row">' + box('Platinum', esc(w.pp || 0)) + box('Gold', esc(w.gp || 0))
      + box('Silver', esc(w.sp || 0)) + box('Copper', esc(w.cp || 0))
      + box('Carried', esc(round(c.current)) + ' <small>lb.</small>', d.loadLevel + ' load')
      + box('Light / Med. / Heavy', esc(c.light + '/' + c.medium + '/' + c.heavy)) + '</div>';

    return section('Coin and load', money)
      + section('Magic items', table(['Item', 'Slot', 'Wt', 'Effect'], magic, 'sh-magic'))
      + section('Items with undiscovered effects', mysteries)
      + section('Equipment', table(['Item', 'Qty', 'Wt', 'Note'], gear, 'sh-gear'));
  }

  function background(ch) {
    const n = ch.notes || {};
    return [['Background', n.background], ['Appearance', n.appearance], ['Personality and goals', n.personality],
      ['Goals', n.goals], ['Allies, enemies and contacts', n.allies], ['Session notes', n.session]]
      .map(function (p) {
        return p[1] && String(p[1]).trim() ? section(p[0], '<div class="sh-pre">' + esc(p[1]) + '</div>') : '';
      }).join('');
  }

  S.html = function (ch, d, ctx) {
    const c = Object.assign({ mysteries: [], claimed: { magic: {}, items: {}, weapons: {} } }, ctx || {});
    d = Object.assign({}, d, { companionPick: ch.companion, eidolonPick: ch.eidolon });
    return header(ch, d)
      + statistics(ch, d)
      + combat(ch, d, c.claimed)
      + '<div class="sh-cols">' + skills(d) + '<div class="sh-side">'
      + resources(ch, d) + traitsAndLanguages(ch) + '</div></div>'
      + '<div class="sh-flow">' + feats(ch) + classAbilities(ch, d) + '</div>'
      + companion(d)
      + eidolon(d)
      + spells(ch, d)
      + possessions(ch, d, c)
      + background(ch);
  };

  /* The name the print dialog offers for the PDF. */
  S.fileName = function (ch) {
    return (String(ch.name || '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Character') + ' - character sheet';
  };
})();
