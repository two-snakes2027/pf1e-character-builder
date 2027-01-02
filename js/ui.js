/* Pathfinder 1E Character Builder — UI.
   Renders the four tabs from a character object and writes edits straight back into it.
   All rules maths lives in engine.js; nothing here recomputes a number itself. */
(function () {
  const PF = window.PF, D = PF.DATA, E = PF.ENGINE, S = PF.STORE, IMP = PF.IMPORT;

  let CH = null;            /* current character */
  let DER = null;           /* last derivation */
  let onlyRanked = false;
  let picks = [];             /* who plays what in the Riddle of Steel, from the server */
  let saving = false;
  /* "Unsaved" travels with the character, so a reload or a switch in the picker cannot
     turn work the server never received into "saved". */
  const isDirty = function () { return !!(CH && CH.unsaved); };
  /* Collapsed state for the Rules Check panel. Kept outside render, because the panel is
     rebuilt on every recompute and would otherwise spring open on each keystroke. */
  let warnsCollapsed = (function () {
    try { return window.localStorage.getItem('pf1cb:warnsCollapsed') === '1'; }
    catch (e) { return false; }
  })();

  const $ = function (id) { return document.getElementById(id); };
  const el = function (tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = txt;
    return n;
  };
  /* Rules text from the books: one paragraph to a line, with the name it opens on in bold. */
  const bookText = function (cls, text) {
    const box = el('div', 'booktext ' + cls), lines = String(text || '').split('\n');
    lines.forEach(function (line) {
      /* a single paragraph has no named parts: a colon in it is only a colon */
      const p = el('p'), name = lines.length > 1 && /^[A-Z][^.:]{0,40}:(?= )/.exec(line);
      if (name) p.appendChild(el('strong', '', name[0]));
      p.appendChild(document.createTextNode(name ? line.slice(name[0].length) : line));
      box.appendChild(p);
    });
    return box;
  };
  const sign = E.sign;
  /* "1th 2 (DC 14)" was on the live sheet: the level was being concatenated with a hardcoded
     "th". Spell levels only run 0-9 here, so a small table is enough and cannot go wrong. */
  const ORDINAL = ['0th', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
  const ordinal = function (n) { return ORDINAL[n] || (n + 'th'); };
  const esc = function (s) { return String(s === undefined || s === null ? '' : s); };

  /* ================================================================ boot */
  function boot() {
    fillStaticSelects();
    wireChrome();
    wireBindings();
    wireTabs();
    wireTab1(); wireTab2(); wireTab3();

    wireAuth();

    const last = S.lastId();
    const loaded = last ? S.load(last) : null;
    /* Do not persist the boot placeholder. It is written on the first real edit, and this
       leaves the sync pull free to replace it with the player's actual character. */
    CH = loaded || E.blankCharacter();
    if (!S.available()) {
      toast('This browser is not storing data, so work here lasts only for this tab. Use Export to keep a character.', 'warn', 9000);
    }
    render();

    /* Is there a server behind this page? If so, sign in and pull; if not, stay local
       and say nothing — a file:// or static deployment is a supported way to run this. */
    if (PF.STALE) PF.STALE.start();

    S.probe().then(function (r) {
      renderSync();
      /* Sweep the empty husks AFTER identity is known, never before: the sweep is scoped to the
         signed-in person, and running it while nobody is identified would reach into drafts
         belonging to whoever used this browser last. Husks hold nothing, but that is still not
         ours to delete. */
      const gone = S.pruneHusks(CH.id);
      if (gone) { renderPicker(); }
      if (r.active && r.status === 'signed-out') openLogin();
      else if (r.active && r.status === 'signed-in') {
        S.pullAll().then(function (n) { afterPull(n); });
        loadPicks();
      }
    });
  }

  /* If this device was empty and the pull brought characters in, open the newest instead of
     leaving the player looking at a blank placeholder. */
  function afterPull(n) {
    if (n && E.isPristine(CH)) {
      const list = S.list();
      if (list.length) {
        const c = S.load(list[0].id);
        if (c) { CH = c; S.setLast(c.id); render(); }
      }
    }
    /* The pull may have replaced the open character, or settled whether it is saved. */
    const stored = S.load(CH.id);
    if (stored && !CH.unsaved) {
      const changed = S.contentOf(stored) !== S.contentOf(CH);
      CH = stored;
      /* Redraw even when nothing differs: this is a new object, and whatever was drawn from the
         old one would still be holding it. */
      if (changed) render(); else draw();
    }
    renderPicker();
    renderSync();
    if (n) toast('Loaded ' + n + ' saved character(s) from the server.', 'info');
  }

  /* What the DM may do differs from what a player may, so draw again once the role is known. */
  let roleShown = null;
  function wireAuth() {
    S.onRemoteChange(function () {
      renderSync();
      if (S.remote.role !== roleShown && DER) { roleShown = S.remote.role; MYST = { id: null, data: null }; draw(); }
    });
    /* A clue the DM reveals reaches an open sheet without a reload. */
    window.addEventListener('focus', function () { loadMysteries(true); });
    setInterval(function () {
      if (document.visibilityState === 'visible') loadMysteries(true);
    }, 20000);
    $('btnAuth').onclick = function () {
      if (S.remote.status === 'signed-in') { window.location.href = S.gameUrl(); }
      else { openLogin(); }
    };
  }

  function renderSync() {
    const R = S.remote, badge = $('syncBadge'), btn = $('btnAuth');
    if (!R.active) { badge.hidden = true; btn.hidden = true; return; }
    badge.hidden = false; btn.hidden = false;
    let label, cls;
    if (saving) { label = 'saving…'; cls = 'warn'; }
    else if (R.status === 'signed-out') { label = 'not signed in'; cls = 'warn'; }
    else if (R.status === 'error') { label = 'save failed'; cls = 'bad'; }
    else if (isDirty()) { label = 'unsaved changes'; cls = 'warn'; }
    else { label = 'saved'; cls = 'ok'; }
    badge.textContent = label + (R.user ? ' · ' + R.user + (R.role === 'dm' ? ' (DM)' : '') : '');
    badge.className = 'badge ' + cls;
    const sv = $('btnSave');
    if (sv) { sv.textContent = saving ? 'Saving…' : (isDirty() ? 'Save *' : 'Save'); sv.disabled = !!saving; }
    badge.title = R.lastError ? R.lastError + ' — your local copy is safe; it will retry on the next edit.' : '';
    btn.textContent = R.status === 'signed-in' ? 'Back to Two Snakes' : 'Sign in to Two Snakes';
  }

  /* There is no password here. The builder trusts the Two Snakes session, so signing in
     means signing in to the game and coming back. */
  function openLogin() {
    modal('Sign in through Two Snakes', function (body) {
      body.appendChild(el('p', '',
        'The character builder uses your Two Snakes sign-in — there is no second password. '
        + 'Sign in to the game, then come back here.'));
      body.appendChild(el('p', 'tiny',
        'Until you do, you can still build a character from scratch: it is saved in this '
        + 'browser and will sync once you are signed in. Importing a pregame character needs '
        + 'the sign-in, because the list comes from your own Two Snakes records.'));
      const a = document.createElement('a');
      a.href = S.gameUrl();
      a.className = 'btn primary';
      a.textContent = 'Go to Two Snakes →';
      a.style.display = 'inline-block';
      a.style.textDecoration = 'none';
      body.appendChild(a);
    }, [{ label: 'Work offline for now', fn: function (close) { close(); } }]);
  }

  function fillStaticSelects() {
    const al = $('fAlign');
    al.appendChild(new Option('—', ''));
    D.ALIGNMENTS.forEach(function (a) { al.appendChild(new Option(a, a)); });

    const hl = $('fHome');
    hl.appendChild(new Option('—', ''));
    D.HOMELANDS.forEach(function (h) { hl.appendChild(new Option(h, h)); });

    const nl = $('fNative');
    nl.appendChild(new Option('— choose —', ''));
    D.LANGUAGES.forEach(function (l) {
      if (D.DEAD_LANGUAGES.indexOf(l) < 0) nl.appendChild(new Option(l, l));
    });

    const ar = $('selArmor');
    D.ARMOR.forEach(function (a) {
      ar.appendChild(new Option(a.name + (a.type !== 'none' ? '  (' + a.type + ', +' + a.ac + ')' : ''), a.name));
    });
    const sh = $('selShield');
    D.SHIELDS.forEach(function (s) {
      sh.appendChild(new Option(s.name + (s.ac ? '  (+' + s.ac + ')' : ''), s.name));
    });
    [$('selArmorEnh'), $('selShieldEnh')].forEach(function (sel) {
      for (let i = 0; i <= 5; i++) sel.appendChild(new Option(i ? '+' + i : '—', i));
    });
  }

  /* ================================================================ chrome */
  function wireChrome() {
    $('btnNew').onclick = function () {
      /* Pressing New on a character you have not touched yet used to mint ANOTHER empty draft,
         and every one of them shows up in the picker as "(unnamed)". If the current sheet is
         already blank, this IS the new character. */
      if (E.isPristine(CH) && !String(CH.name || '').trim()) {
        toast('This character is already new and empty — give it a name to keep it.', 'info', 4000);
        return;
      }
      S.pruneHusks(CH.id);
      CH = E.blankCharacter(); render(); renderSync();
      toast('New character started. Name it, then press Save to keep it.', 'info', 5000);
    };
    $('btnExport').onclick = function () { S.download(CH); };
    $('btnPrint').onclick = function () { window.print(); };
    /* Hung on the print events, not the button, so the browser's own Print command gives the
       same sheet. The title is the file name the print dialog offers. */
    let appTitle = null;
    window.addEventListener('beforeprint', function () {
      $('sheet').innerHTML = PF.SHEET.html(CH, E.derive(CH),
        { mysteries: myData() ? myData().items : [], claimed: claimedRows() });
      if (appTitle === null) appTitle = document.title;
      document.title = PF.SHEET.fileName(CH);
    });
    window.addEventListener('afterprint', function () {
      if (appTitle !== null) document.title = appTitle;
      appTitle = null;
    });
    $('btnDelete').onclick = function () {
      confirmModal('Delete this character?',
        'This removes "' + (CH.name || 'the unnamed character') + '" from this browser. '
        + 'Export first if you want to keep a copy — this cannot be undone.',
        function () {
          S.remove(CH.id);
          const rest = S.list();
          CH = rest.length ? S.load(rest[0].id) : E.blankCharacter();
          if (!rest.length) S.saveLocalOnly(CH);
          render(); renderSync(); toast('Character deleted.', 'info');
        });
    };
    $('btnTheme').onclick = function () {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : (cur === 'light' ? '' : 'dark');
      if (next) document.documentElement.setAttribute('data-theme', next);
      else document.documentElement.removeAttribute('data-theme');
    };
    $('btnLoad').onclick = function () {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = function () {
        if (!inp.files || !inp.files[0]) return;
        S.readFile(inp.files[0], function (err, ch) {
          if (err) { toast(err.message, 'warn', 7000); return; }
          ch.id = ch.id || E.blankCharacter().id;
          CH = ch; CH.unsaved = true; S.saveLocalOnly(CH); render(); renderSync();
          toast('Loaded ' + (CH.name || 'character') + '. Press Save to keep it on the server.', 'info', 6000);
        });
      };
      inp.click();
    };
    $('btnSave').onclick = doSave;
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); doSave(); }
    });
    window.addEventListener('beforeunload', function (e) {
      if (!isDirty()) return;
      e.preventDefault(); e.returnValue = '';   /* browsers show their own wording */
    });
    $('btnImport').onclick = openImport;
    $('charPicker').onchange = function () {
      const id = $('charPicker').value;
      if (id === '__new__') { CH = E.blankCharacter(); render(); renderSync(); return; }
      const c = S.load(id);
      if (c) { CH = c; S.setLast(id); render(); renderSync(); }
    };
    $('btnEditLevels').onclick = openLevels;
    $('btnLevelUp').onclick = openLevelUp;
    $('btnPick').onclick = openPick;
  }

  function wireTabs() {
    document.querySelectorAll('.tab').forEach(function (t) {
      t.onclick = function () {
        document.querySelectorAll('.tab').forEach(function (x) { x.setAttribute('aria-selected', 'false'); });
        document.querySelectorAll('.panel').forEach(function (x) { x.classList.remove('active'); });
        t.setAttribute('aria-selected', 'true');
        $(t.dataset.panel).classList.add('active');
      };
    });
  }

  /* Two-way binding for plain fields, including dotted paths like notes.background. */
  function wireBindings() {
    document.querySelectorAll('[data-bind]').forEach(function (node) {
      node.addEventListener('input', function () {
        const path = node.dataset.bind.split('.');
        let o = CH;
        for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
        let v = node.value;
        if (node.type === 'number') v = v === '' ? 0 : Number(v);
        o[path[path.length - 1]] = v;
        persist();
        if (node.dataset.bind === 'name') {
          /* The name feeds a rules-check line ("has no name yet"), so it needs a full
             recompute, not just a redraw of the identity strip — otherwise the warning
             sits there stale while the player looks straight at the name they typed. */
          recompute(); renderPicker();
        } else if (/^wealth\.|^xp$|^alignment$|^homeland$|^nativeLanguage$/.test(node.dataset.bind)) { recompute(); }
      });
    });
  }

  function readBindings() {
    document.querySelectorAll('[data-bind]').forEach(function (node) {
      const path = node.dataset.bind.split('.');
      let o = CH;
      for (let i = 0; i < path.length - 1; i++) o = o[path[i]] || {};
      const v = o[path[path.length - 1]];
      node.value = v === undefined || v === null ? '' : v;
    });
  }

  let saveTimer = null;
  /* Local draft only — a refresh/crash net. The server is written by doSave(). */
  function persist() {
    if (!E.isPristine(CH)) markDirty();
    saveDraft();
  }

  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { S.saveLocalOnly(CH); }, 250);
  }

  function markDirty() {
    if (CH.unsaved) return;            /* only re-render the badge on the transition */
    CH.unsaved = true; renderSync();
  }

  function doSave() {
    if (saving) return;
    /* Unlike import, a save is NOT refused — the character on screen is the player's real work
       and losing it would be worse than storing an old-shaped record. Warn, then save. */
    if (PF.STALE && PF.STALE.isStale()) {
      toast('Heads up: this tab is running an older version. Saving anyway so nothing is lost — '
        + 'reload afterwards.', 'warn', 9000);
    }
    clearTimeout(saveTimer);
    S.saveLocalOnly(CH);
    if (E.isPristine(CH)) { toast('Nothing to save yet.', 'info'); return; }
    /* A NAME IS REQUIRED (owner, 2026-09-10). The server refuses an unnamed record too — this
       check exists to say so in words rather than showing a 400. The work is already safe in the
       local draft either way, so nothing is lost by refusing here. */
    if (!String(CH.name || '').trim()) {
      toast('Give the character a name before saving — unnamed characters cannot be stored.', 'warn', 6000);
      const f = $('fName');
      if (f) { f.focus(); f.select && f.select(); }
      return;
    }
    /* Players must say what they grew up speaking. The DM is let through, so that saving
       someone else's sheet never waits on a choice that is theirs to make. */
    if (!E.nativeLanguage(CH) && S.remote.role !== 'dm') {
      toast('Choose a homeland or a native language before saving.', 'warn', 6000);
      $('fHome').focus();
      return;
    }
    commitNow(false);
  }

  function commitNow(force) {
    saving = true; renderSync();
    S.commit(CH, force).then(function (r) {
      saving = false; renderSync(); renderPicker(); loadMysteries(true);
      if (r && r.saved) {
        toast(r.merged && r.merged.length
          ? 'Saved — and folded in ' + r.merged.length + ' duplicate build(s) of this character '
            + 'left behind on another device.'
          : 'Saved.', 'info', r.merged && r.merged.length ? 7000 : 2200);
      } else if (r && r.signedOut) {
        toast('Saved in this browser. Sign in to Two Snakes to keep it on the server.', 'warn', 7000);
      } else toast('Saved in this browser.', 'info', 3000);
    }).catch(function (e) {
      saving = false; renderSync();
      if (e && e.code === 'CONFLICT') return conflictModal(e.conflict);
      toast('Could not save to the server: ' + e.message
        + ' Your work is still here in this browser — try Save again.', 'warn', 9000);
    });
  }

  /* Raised when ANOTHER device already holds a higher-level build of the same pregame
     character. The local check cannot see that, which is why the server also enforces it. */
  function conflictModal(c) {
    modal('A higher-level ' + c.name + ' already exists', function (body) {
      body.appendChild(el('p', '',
        'Another device has already saved a build of this same Two Snakes character at level '
        + c.level + ' — ' + (c.levels || []).map(function (l) { return l.cls + ' ' + l.n; }).join(' / ')
        + '. What you have here is level ' + c.incomingLevel + '.'));
      body.appendChild(el('p', 'tiny',
        'Saving over it throws away that levelling, and the pregame record cannot give it back. '
        + 'If you would rather keep it, cancel — nothing here is lost, your copy stays in this '
        + 'browser — then pick that character from the list in the top bar to carry on with it.'));
    }, [
      { label: 'Cancel', fn: function (close) { close(); CH.unsaved = true; renderSync(); } },
      {
        label: 'Replace the level ' + c.level + ' build', primary: true,
        fn: function (close) { close(); commitNow(true); }
      }
    ]);
  }

  /* Re-rendering a panel replaces the very input the user is typing into, which would drop
     focus mid-keystroke. Capture who had focus and where the caret was, then put it back.
     Every dynamically built input carries a stable data-fk for this. */
  function captureFocus() {
    const a = document.activeElement;
    if (!a || !a.dataset || !a.dataset.fk) return null;
    return {
      fk: a.dataset.fk,
      start: a.selectionStart === undefined ? null : a.selectionStart,
      end: a.selectionEnd === undefined ? null : a.selectionEnd
    };
  }
  function restoreFocus(f) {
    if (!f) return;
    const n = document.querySelector('[data-fk="' + f.fk.replace(/"/g, '\\"') + '"]');
    if (!n) return;
    n.focus();
    if (f.start !== null && n.setSelectionRange && n.type !== 'number') {
      try { n.setSelectionRange(f.start, f.end); } catch (e) { /* unsupported input type */ }
    }
  }

  function draw() {
    const f = captureFocus();
    E.syncTrack(CH);
    DER = E.derive(CH);
    if (E.followMaxHp(CH, DER.hp.max)) DER.hp.current = CH.hp.current;
    renderAll();
    restoreFocus(f);
  }

  /* After an EDIT. Opening or switching a character is render(), which is not one. */
  function recompute() { draw(); persist(); }

  /* ================================================================ render */
  function render() { readBindings(); renderPicker(); draw(); saveDraft(); }

  function renderAll() {
    renderIdentity();
    renderWarnings();
    renderAbilities();
    renderVitals();
    renderPlay();
    renderCompanion();
    renderEidolon();
    renderSaves();
    renderAC();
    renderArmorControls();
    renderWeapons();
    renderCasting();
    renderSkills();
    renderFeats();
    renderClassFeatures();
    renderChoices();
    renderArduin();
    renderTraitsAndLanguages();
    renderSpecials();
    renderSpells();
    renderLoad();
    renderMysteries();
    renderMagic();
    renderGear();
    renderProvenance();
  }

  function renderPicker() {
    const sel = $('charPicker');
    const list = S.list();
    sel.innerHTML = '';
    list.forEach(function (c) {
      const lv = c.levels.reduce(function (s, l) { return s + l.n; }, 0);
      /* S.describe already folds the level into an unnamed draft's label, so adding it again
         would read "(unnamed · Sorcerer 1)  (1)". */
      sel.appendChild(new Option(c.name + (lv && !c.unnamed ? '  (' + lv + ')' : '')
        + (c.owner ? ' — ' + c.owner : ''), c.id));
    });
    if (!list.some(function (c) { return c.id === CH.id; })) {
      sel.appendChild(new Option(S.describe(CH), CH.id));
    }
    sel.appendChild(new Option('— New character —', '__new__'));
    sel.value = CH.id;
  }

  function renderIdentity() {
    const parts = (CH.levels || []).filter(function (l) { return l.n > 0; })
      .map(function (l) { return l.cls + ' ' + l.n; });
    $('classLine').textContent = parts.length ? parts.join(' / ') : 'No class levels';
    const lv = E.totalLevel(CH);
    $('levelBadge').textContent = 'Level ' + lv;
    $('levelBadge').className = 'badge' + (lv >= 1 && lv <= 7 ? ' ok' : (lv > 7 ? ' warn' : ''));
    renderPick();
    $('xpBadge').textContent = (CH.xp || 0).toLocaleString() + ' XP';
  }

  /* ================================================== the Riddle of Steel character */
  function renderPick() {
    const b = $('btnPick');
    b.hidden = !(S.remote.active && S.remote.status !== 'signed-out' && S.remote.user);
    const chosen = picks.some(function (p) { return CH && p.id === CH.id; });
    b.textContent = chosen ? '★ Riddle character' : (S.remote.role === 'dm' ? '☆ Riddle party' : '☆ Riddle character');
  }

  function loadPicks() {
    return S.picks().then(function (list) { picks = list; renderPick(); return list; })
      .catch(function () { return picks; });
  }

  function levelText(levels) {
    return (levels || []).map(function (l) { return l.cls + ' ' + l.n; }).join(' / ') || 'no class levels';
  }

  function openPick() {
    loadPicks().then(function () {
      modal('Riddle of Steel', function (body, close) {
        const dm = S.remote.role === 'dm';
        body.appendChild(el('p', '',
          'Each player takes one captured character into the game.'));
        if (!picks.length) body.appendChild(el('div', 'emptystate',
          dm ? 'Nobody has chosen yet.' : 'You have not chosen yet.'));
        picks.forEach(function (p) {
          const row = el('div', 'picker-item');
          const nm = el('div', 'pi-name', p.name + ' ');
          nm.appendChild(el('span', 'badge' + (p.status === 'captured' ? ' ok' : ' warn'),
            p.status || 'capture not recorded'));
          row.appendChild(nm);
          row.appendChild(el('div', 'pi-meta', (dm ? p.owner + ' · ' : '') + levelText(p.levels)));
          row.onclick = function () {
            const c = S.load(p.id);
            if (c) { close(); CH = c; S.setLast(p.id); render(); renderSync(); }
          };
          body.appendChild(row);
        });

        const mine = picks.filter(function (p) { return p.owner === S.remote.user; })[0];
        const actions = el('div', 'row');
        actions.style.marginTop = '12px';
        if (!(CH && picks.some(function (p) { return p.id === CH.id; }))) {
          const pick = el('button', 'btn primary', 'Choose ' + (CH.name || 'this character'));
          pick.onclick = function () { close(); choosePick(); };
          actions.appendChild(pick);
        }
        if (mine) {
          const clear = el('button', 'btn', 'Clear my choice');
          clear.onclick = function () {
            S.setPick(null).then(loadPicks).then(function () { close(); toast('Choice cleared.', 'info'); })
              .catch(function (e) { toast('Could not clear it: ' + e.message, 'warn', 6000); });
          };
          actions.appendChild(clear);
        }
        body.appendChild(actions);
      }, [{ label: 'Close', fn: function (close) { close(); } }]);
    });
  }

  /* Saves first, so what was chosen is what the server holds. */
  function choosePick() {
    if (!String(CH.name || '').trim()) { toast('Give the character a name first.', 'warn', 5000); return; }
    const chosen = CH;
    function send() {
      S.setPick(chosen.id).then(loadPicks).then(function () {
        toast(chosen.name + ' is the Riddle of Steel character. You can change it here.', 'info', 5000);
      }).catch(function (e) { toast('Could not choose: ' + e.message, 'warn', 7000); });
    }
    function saveThenSend() {
      S.saveLocalOnly(chosen);
      S.commit(chosen, false).then(function (r) {
        if (!r || !r.saved) { toast('Sign in to Two Snakes first.', 'warn', 6000); return; }
        renderSync(); renderPicker(); send();
      }).catch(function (e) {
        if (e && e.code === 'CONFLICT') return conflictModal(e.conflict);
        toast('Could not save, so nothing was chosen: ' + e.message, 'warn', 8000);
      });
    }
    /* Warn, never block: a player with a written background has no captured run. */
    function confirmStatus(status) {
      if (chosen.twoSnakes) chosen.twoSnakes.status = status || chosen.twoSnakes.status || '';
      if (status === 'captured') return saveThenSend();
      modal('Not recorded as captured', function (body) {
        body.appendChild(el('p', '', (status
          ? 'Two Snakes records this run as "' + status + '", not captured.'
          : 'There is no record that this character was captured in Two Snakes.')
          + ' The Riddle of Steel starts its characters on the Wheel. Talk to the DM.'));
      }, [
        { label: 'Cancel', fn: function (close) { close(); } },
        { label: 'Choose anyway', primary: true, fn: function (close) { close(); saveThenSend(); } }
      ]);
    }
    const t = chosen.twoSnakes;
    if (!t) return confirmStatus('');
    /* Ask the game for the run's status now: it may have changed since the import. */
    IMP.fetchLive().then(function (roster) {
      const id = E.pregameId(chosen);
      const rec = roster.filter(function (r) {
        return String(r.player || '') + '|' + String(r.name || '').trim().toLowerCase() === id;
      })[0];
      confirmStatus(rec ? rec.status : t.status);
    }).catch(function () { confirmStatus(t.status); });
  }

  /* ================================================== levelling up */
  function ladderNote(next) {
    if (next <= 3) return 'Day 1 is played at 3rd level: build a legal 1st, then raise it to 3rd.';
    if (next === 7) return '7th level is earned after Doom, at the close of the adventure.';
    return next + 'th level is reached at the end of day ' + (next - 3) + '.';
  }

  function selectOf(options, value) {
    const sel = document.createElement('select');
    sel.className = 'btn';
    options.forEach(function (o) { sel.appendChild(new Option(o[1], o[0])); });
    sel.value = value;
    return sel;
  }

  function labelled(body, text, node) {
    const f = el('div', 'field');
    f.style.marginBottom = '10px';
    f.appendChild(el('label', '', text));
    f.appendChild(node);
    body.appendChild(f);
    return f;
  }

  function openLevelUp() {
    E.syncTrack(CH);
    const next = E.totalLevel(CH) + 1;
    if (next > E.MAX_LEVEL) {
      return modal('Level ' + E.MAX_LEVEL + ' is the top', function (body) {
        body.appendChild(el('p', '', 'The class tables here stop at ' + E.MAX_LEVEL + ', where the Riddle of Steel ends.'));
        undoButton(body);
      });
    }
    const first = CH.track.length ? CH.track[0].cls : '';
    const last = CH.track.length ? CH.track[CH.track.length - 1].cls : '';
    modal('Level up to ' + next, function (body, close) {
      body.appendChild(el('p', 'tiny', ladderNote(next)));

      const cls = selectOf(D.CLASSES.map(function (c) { return [c.name, c.name + '  (d' + c.hd + ')']; }),
        last || (CH.twoSnakes && CH.levels[0] && CH.levels[0].cls) || 'Fighter');
      labelled(body, 'Class', cls);

      const hp = document.createElement('input');
      hp.type = 'number'; hp.min = 1; hp.className = 'btn';
      const hpField = labelled(body, 'Hit points rolled (blank takes the average)', hp);

      const fav = selectOf([], '');
      labelled(body, 'Favored class bonus', fav);
      /* what can be taken depends on the class and the level it reaches */
      const fillFav = function () {
        const mine = !first || cls.value === first;
        const options = (mine ? E.favoredChoices(CH, cls.value, E.classLevel(CH, cls.value) + 1) : [])
          .concat([['', 'Nothing (not my favored class)']]);
        fav.innerHTML = '';
        options.forEach(function (o) { fav.appendChild(new Option(o[1], o[0])); });
        fav.value = mine ? 'hp' : '';
        fav.disabled = !mine;
      };

      let ab = null;
      if (next % 4 === 0) {
        /* Nothing preselected: a default here hands out Strength to anyone who clicks past. */
        ab = selectOf([['', '— choose later —'], ['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'],
          ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']], '');
        labelled(body, '+1 to one ability score', ab);
      }

      let owed = null;
      if (first && E.favoredOwed(CH) > 0) {
        owed = selectOf([['', '— choose later —']].concat(E.favoredChoices(CH, first, E.classLevel(CH, first))), '');
        labelled(body, 'Favored class bonus still owed for an earlier ' + first + ' level', owed);
      }

      function sync() {
        const c = D.CLASS_BY_NAME[cls.value];
        hp.max = c.hd;
        hpField.style.display = next === 1 && CH.hp.maxFirst ? 'none' : '';
        fillFav();
      }
      cls.onchange = sync; sync();

      const go = el('button', 'btn primary', 'Take level ' + next);
      go.onclick = function () {
        const before = E.derive(CH);
        if (!E.levelUp(CH, { cls: cls.value, hp: next === 1 && CH.hp.maxFirst ? '' : hp.value,
          favored: fav.value, ability: ab ? ab.value : '', first: owed ? owed.value : '' })) return;
        close();
        recompute();
        showGains(before, DER, cls.value);
      };
      body.appendChild(go);
      undoButton(body, close);
    }, [{ label: 'Cancel', fn: function (close) { close(); } }]);
  }

  function undoButton(body, close) {
    if (!(CH.history || []).length) return;
    const u = el('button', 'btn', 'Undo the last level');
    u.style.marginLeft = '8px';
    u.onclick = function () {
      const lost = E.undoPreview(CH) || [];
      modal('Undo level ' + E.totalLevel(CH) + '?', function (b) {
        b.appendChild(el('p', '', 'The class level and its hit points come off. Whatever still fits one level '
          + 'lower stays, including class choices and feats made since. Damage taken, gear, coin and notes stay.'));
        b.appendChild(el('p', '', lost.length ? 'Also taken back:' : 'Nothing else is taken back.'));
        const ul = el('ul');
        lost.forEach(function (line) { ul.appendChild(el('li', '', line)); });
        b.appendChild(ul);
      }, [
        { label: 'Cancel', fn: function (c) { c(); } },
        { label: 'Undo it', primary: true, fn: function (c) {
          document.querySelectorAll('.modal-back').forEach(function (n) { n.remove(); });
          E.undoLevel(CH); recompute();
          toast('Back to level ' + E.totalLevel(CH) + '. Press Save to keep it.', 'info', 5000);
        } }
      ]);
    };
    body.appendChild(u);
  }

  /* Only what this level changed, then what is still to be chosen. */
  function showGains(before, after, cls) {
    const n = E.classLevel(CH, cls), def = E.classDef(CH, cls);
    modal('Level ' + after.level + ': ' + cls + ' ' + n, function (body, close) {
      const list = el('ul');
      function change(label, a, b, fmt) {
        if (a !== b) list.appendChild(el('li', '', label + ' ' + (fmt ? fmt(a) : a) + ' → ' + (fmt ? fmt(b) : b)));
      }
      change('Hit points', before.hp.max, after.hp.max);
      change('Base attack bonus', before.babBase, after.babBase, sign);
      change('Fortitude', before.saves.fort.total, after.saves.fort.total, sign);
      change('Reflex', before.saves.ref.total, after.saves.ref.total, sign);
      change('Will', before.saves.will.total, after.saves.will.total, sign);
      body.appendChild(list);

      const features = (def.features || []).filter(function (f) { return f.lvl === n; });
      if (features.length) {
        body.appendChild(el('strong', '', 'New from ' + cls));
        features.forEach(function (f) {
          body.appendChild(el('p', '')).appendChild(el('strong', '', f.name));
          body.appendChild(bookText('new-feature', f.text));
        });
      }

      const todo = el('ul');
      const ranks = after.skillRanks.total - after.skillRanks.spent;
      if (ranks > 0) todo.appendChild(el('li', '', ranks + ' skill rank(s) to spend'));
      const feats = E.featsEarned(CH) - CH.feats.length;
      if (feats > 0) todo.appendChild(el('li', '', feats + ' feat(s) to choose'));
      after.casting.filter(function (c) { return c.cls === cls; }).forEach(function (c) {
        const per = Object.keys(c.slots).sort().map(function (lv) {
          return (lv === '0' ? c.zeroLabel : ordinal(Number(lv))) + ' ' + c.slots[lv];
        }).join(', ');
        if (per) todo.appendChild(el('li', '', 'Spells per day: ' + per));
        if (c.known) {
          todo.appendChild(el('li', '', 'Spells known: ' + Object.keys(c.known).sort().map(function (lv) {
            return (lv === '0' ? c.zeroLabel : ordinal(Number(lv))) + ' ' + c.known[lv];
          }).join(', ')));
        }
      });
      const raises = E.abilityIncreasesEarned(CH) - E.abilityIncreasesSpent(CH);
      if (raises > 0) todo.appendChild(el('li', '', '+1 to an ability score (' + raises + ' to assign)'));
      E.choiceSlots(CH).filter(function (x) { return !x.value; }).forEach(function (x) {
        todo.appendChild(el('li', '', x.label + ' (' + x.cls + ' ' + x.level + ')'));
      });
      const bonusOpen = E.favoredAlts(CH).filter(function (a) { return !a.pick && E.favoredDef(CH, a.cls, a.opt).kind; });
      if (bonusOpen.length) todo.appendChild(el('li', '', 'Favored class bonus: what it applies to'));
      const eidolon = cls === 'Summoner' && after.eidolon;
      if (eidolon) {
        todo.appendChild(el('li', '', !eidolon.form ? 'Eidolon: its base form and evolutions'
          : 'Eidolon: evolutions may be changed (' + eidolon.pool + ' points)'));
      }
      if (todo.children.length) { body.appendChild(el('strong', '', 'Still to choose')); body.appendChild(todo); }

      const go = el('div', 'row');
      function jump(label, panel, then) {
        const b = el('button', 'btn', label);
        b.onclick = function () {
          close();
          const tab = document.querySelector('.tab[data-panel="' + panel + '"]');
          tab.click(); tab.scrollIntoView();
          if (then) then();
        };
        go.appendChild(b);
      }
      if (bonusOpen.length || E.choiceSlots(CH).some(function (x) { return !x.value; })) jump('Make class choices', 'p2', function () { $('choiceCard').scrollIntoView(); });
      if (eidolon) jump('Change the eidolon', 'p1', function () { $('eidolonCard').scrollIntoView(); });
      if (raises > 0) jump('Raise an ability', 'p1');
      if (ranks > 0) jump('Spend skill ranks', 'p2');
      if (feats > 0) jump('Add a feat', 'p2', toggleFeatPicker);
      if (after.casting.length) jump('Add a spell', 'p1', toggleSpellPicker);
      body.appendChild(go);
      body.appendChild(el('p', 'tiny', 'Press Save when you are done.'));
    }, [{ label: 'Done', primary: true, fn: function (close) { close(); } }]);
  }

  function renderChoices() {
    const slots = E.choiceSlots(CH), owed = E.favoredOwed(CH);
    $('choiceCard').hidden = !slots.length && !owed && !(CH.favoredAlt || []).length;
    const host = $('choiceList');
    host.innerHTML = '';
    if (owed) {
      const box = el('div', 'field');
      box.style.marginBottom = '12px';
      box.appendChild(el('label', '', 'Favored class bonus (' + E.levelSequence(CH)[0] + ') — ' + owed + ' not taken'));
      const first = E.levelSequence(CH)[0];
      const sel = selectOf([['', '— choose —']].concat(E.favoredChoices(CH, first, E.classLevel(CH, first))), '');
      sel.className = 'btn no-print';
      sel.dataset.fk = 'favored';
      sel.onchange = function () { E.takeFavored(CH, sel.value); recompute(); };
      box.appendChild(sel);
      host.appendChild(box);
    }
    renderFavoredAlts(host);
    slots.forEach(function (slot) {
      const box = el('div', 'field');
      box.style.marginBottom = '12px';
      const at = slot.cls + ' ' + slot.level;
      box.appendChild(el('label', '', slot.label + ' (' + at + ')' + (slot.value ? ': ' + slot.value : '')
        + (slot.detail ? ' (' + slot.detail + ')' : '')));
      const sel = document.createElement('select');
      sel.className = 'btn no-print';
      sel.dataset.fk = 'choice:' + slot.key;
      sel.appendChild(new Option(slot.list === 'revelation:' ? 'Choose a mystery first' : '— choose —', ''));
      slot.options.forEach(function (o) {
        /* what is already chosen stays choosable: nothing on a sheet is taken away */
        const why = o.name === slot.value ? '' : E.choiceProblem(CH, slot, o.name, slots);
        const kind = (o.sub ? '  · ' + o.of + ' subdomain' : o.element ? '  · elemental' : o.replaces && o.of ? '  · focused ' + o.of : '');
        const opt = new Option(o.name + (o.lvl ? '  (level ' + o.lvl + '+)' : '') + kind + (o.src ? '  · ' + o.src : '')
          + (why ? '  — ' + (isDM() ? 'DM only: ' : '') + why : ''), o.name);
        opt.disabled = !!why && !isDM();
        sel.appendChild(opt);
      });
      sel.value = slot.value;
      sel.onchange = function () {
        if (!CH.choices) CH.choices = {};
        if (sel.value) CH.choices[slot.key] = sel.value; else delete CH.choices[slot.key];
        recompute();
      };
      box.appendChild(sel);
      if (slot.detailOptions) {
        const kind = document.createElement('select');
        kind.className = 'btn no-print';
        kind.dataset.fk = 'detail:' + slot.key;
        kind.setAttribute('aria-label', slot.label + ': ' + slot.detailLabel);
        kind.appendChild(new Option('— ' + slot.detailLabel + ' —', ''));
        slot.detailOptions.forEach(function (t) {
          const taken = t !== slot.detail && slots.some(function (o) { return o.value === slot.value && o.detail === t; });
          const opt = new Option(t + (taken ? '  — ' + (isDM() ? 'DM only: ' : '') + 'already taken' : ''), t);
          opt.disabled = taken && !isDM();
          kind.appendChild(opt);
        });
        kind.value = slot.detail;
        kind.onchange = function () {
          if (!CH.choiceDetails) CH.choiceDetails = {};
          if (kind.value) CH.choiceDetails[slot.key] = kind.value; else delete CH.choiceDetails[slot.key];
          recompute();
        };
        box.appendChild(kind);
      }
      if (slot.option && slot.option.text) box.appendChild(bookText('choice-text', E.choiceText(slot)));
      host.appendChild(box);
    });
  }

  /* Each alternate favored class bonus taken, with what it asks the player to name. */
  function renderFavoredAlts(host) {
    const first = E.levelSequence(CH)[0];
    (CH.favoredAlt || []).forEach(function (entry, i) {
      if (!entry) return;
      const def = (E.HUMAN_FAVORED[entry.cls] || []).filter(function (a) { return a.id === entry.opt; })[0];
      if (!def) return;
      const box = el('div', 'field');
      box.style.marginBottom = '12px';
      box.appendChild(el('label', '', 'Favored class bonus (' + entry.cls + ' ' + entry.at + '): ' + def.name
        + (entry.cls === first ? '' : ' — no longer counts')));
      const pick = function (value, options, key, label, set) {
        const sel = document.createElement('select');
        sel.className = 'btn no-print';
        sel.dataset.fk = 'alt:' + i + ':' + key;
        sel.setAttribute('aria-label', label);
        sel.appendChild(new Option('— ' + label + ' —', ''));
        options.forEach(function (o) {
          const opt = new Option(o.text, o.value);
          opt.disabled = !!o.locked;
          sel.appendChild(opt);
        });
        sel.value = value || '';
        sel.onchange = function () { set(sel.value); recompute(); };
        box.appendChild(sel);
      };
      const plain = function (list) { return list.map(function (t) { return { value: t, text: t }; }); };
      if (entry.cls === first && def.kind === 'spell') {
        const options = E.favoredSpellOptions(CH, entry).map(function (s) {
          return { value: s.name, locked: spellLocked(s.name), text: (s.level ? ordinal(s.level) + ' · ' : '0-level · ')
            + s.name + (E.isBanned(s.name) ? '  — not for players' : '') };
        });
        /* what is already chosen stays shown, even where it no longer fits */
        if (entry.pick && !options.some(function (o) { return o.value === entry.pick; })) {
          options.push({ value: entry.pick, text: entry.pick + '  — does not fit' });
        }
        pick(entry.pick, options, 'spell', 'choose the spell', function (v) { entry.pick = v; });
        const why = entry.pick ? E.favoredSpellProblem(CH, entry, entry.pick) : '';
        if (why) box.appendChild(el('div', 'tiny form-warn', why));
        else if (entry.pick) box.appendChild(el('div', 'tiny dim', (D.SPELL_BY_NAME[entry.pick] || {}).desc || ''));
      }
      if (entry.cls === first && def.kind === 'energy') {
        pick(entry.pick, plain(E.ENERGY_TYPES), 'energy', 'kind of energy', function (v) { entry.pick = v; });
      }
      if (entry.cls === first && def.kind === 'maneuvers') {
        const two = Array.isArray(entry.pick) ? entry.pick : ['', ''];
        [0, 1].forEach(function (k) {
          const options = plain(E.MANEUVERS).map(function (o) { o.locked = o.value === two[1 - k]; return o; });
          pick(two[k], options, 'maneuver' + k, 'maneuver ' + (k + 1), function (v) {
            const next = [two[0] || '', two[1] || ''];
            next[k] = v;
            entry.pick = next;
          });
        });
      }
      const off = el('button', 'btn no-print', 'Take it back');
      off.dataset.fk = 'alt:' + i + ':remove';
      off.style.alignSelf = 'flex-start';
      off.onclick = function () {
        CH.favoredAlt = CH.favoredAlt.filter(function (a) { return a !== entry; });
        recompute();
      };
      box.appendChild(off);
      host.appendChild(box);
    });
  }

  function renderWarnings() {
    const host = $('warnbar');
    host.innerHTML = '';
    const ws = DER.warnings || [];
    if (!ws.length) return;
    const hard = ws.filter(function (w) { return w.sev === 'warn'; });
    const soft = ws.filter(function (w) { return w.sev !== 'warn'; });

    const card = el('div', 'card' + (warnsCollapsed ? ' collapsed' : ''));
    const h = el('h2');
    h.appendChild(document.createTextNode('Rules Check'));
    const b = el('span', 'badge ' + (hard.length ? 'warn' : 'ok'),
      hard.length ? hard.length + ' to look at' : 'nothing blocking');
    h.appendChild(b);
    if (warnsCollapsed && soft.length) {
      h.appendChild(el('span', 'badge', soft.length + ' note' + (soft.length === 1 ? '' : 's')));
    }
    h.appendChild(el('span', 'spacer'));
    if (!warnsCollapsed) {
      h.appendChild(el('span', 'hint', 'flags for you and the DM to settle'));
    }

    const list = el('div', 'warnlist');
    hard.concat(soft).forEach(function (w) {
      const row = el('div', 'wmsg ' + (w.sev === 'warn' ? 'warn' : 'info'));
      row.appendChild(el('span', 'wtag', w.where));
      row.appendChild(el('span', '', w.msg));
      list.appendChild(row);
    });
    list.hidden = warnsCollapsed;

    const toggle = el('button', 'warn-toggle no-print');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', String(!warnsCollapsed));
    toggle.setAttribute('aria-controls', 'warnList');
    list.id = 'warnList';
    const setLabel = function () {
      toggle.innerHTML = '';
      toggle.appendChild(el('span', 'caret', '▾'));
      toggle.appendChild(document.createTextNode(warnsCollapsed ? 'Show' : 'Hide'));
    };
    setLabel();
    toggle.onclick = function () {
      warnsCollapsed = !warnsCollapsed;
      try { window.localStorage.setItem('pf1cb:warnsCollapsed', warnsCollapsed ? '1' : '0'); }
      catch (e) { /* storage unavailable; the choice just will not persist */ }
      renderWarnings();
    };
    h.appendChild(toggle);

    card.appendChild(h);
    card.appendChild(list);
    host.appendChild(card);
  }

  /* ---------------------------------------------------------------- tab 1 */
  /* Luck is the group's own stat: rolled on 3d6 and typed in. No modifier, nothing adds to it. */
  function luckBox() {
    const box = el('div', 'abil');
    box.appendChild(el('div', 'ab-name', 'LUCK'));
    const score = el('div', 'ab-score', CH.luck || '—');
    box.appendChild(score);
    box.appendChild(el('div', 'ab-mod', ' '));

    const inp = document.createElement('input');
    inp.type = 'number'; inp.value = CH.luck || '';
    inp.min = 3; inp.max = 18; inp.className = 'no-print';
    inp.dataset.fk = 'ab:luck';
    inp.title = 'Roll 3d6 and type the total.';
    inp.oninput = function () {
      CH.luck = Number(inp.value) || null;
      recompute();
    };
    box.appendChild(inp);
    box.appendChild(el('div', 'ab-parts', CH.luck && CH.luck === E.pregameLuck(CH) ? 'from pregame' : 'roll 3d6'));
    return box;
  }

  function renderAbilities() {
    const host = $('abilityGrid');
    host.innerHTML = '';
    D.ABILITIES.forEach(function (a) {
      const box = el('div', 'abil');
      box.appendChild(el('div', 'ab-name', a.abbr));
      box.appendChild(el('div', 'ab-score', DER.abilities[a.key]));
      box.appendChild(el('div', 'ab-mod', sign(DER.mods[a.key])));

      const inp = document.createElement('input');
      inp.type = 'number'; inp.value = CH.abilities.base[a.key];
      inp.min = 3; inp.max = 20; inp.className = 'no-print';
      inp.dataset.fk = 'ab:' + a.key;
      inp.title = 'Base score. Level-up points go on the + and − buttons below.';
      inp.oninput = function () {
        CH.abilities.base[a.key] = Number(inp.value) || 0;
        recompute();
      };
      box.appendChild(inp);

      const bits = [];
      const h = CH.abilities.house[a.key], lu = CH.abilities.levelUp[a.key];
      const item = E.enhancementBonuses(CH)[a.key] || 0;
      const ard = (CH.arduin && CH.arduin.mods && CH.arduin.mods[a.key]) || 0;
      if (h) bits.push('wheel ' + sign(h));
      if (lu) bits.push('lvl ' + sign(lu));
      if (item) bits.push((E.magicAbilityBonuses(CH)[a.key] === item ? 'item ' : 'school ') + sign(item));
      if (ard) bits.push('arduin ' + sign(ard));
      if (DER.on.rage && (a.key === 'str' || a.key === 'con')) bits.push('raging');
      if (DER.on.mutagen && (DER.on.mutagen === a.key || E.MUTAGEN_PAIR[DER.on.mutagen] === a.key)) {
        bits.push('mutagen ' + (DER.on.mutagen === a.key ? '+4' : '−2'));
      }
      box.appendChild(el('div', 'ab-parts', bits.join(' · ') || ' '));

      /* level-up increase stepper */
      const st = el('div', 'row no-print');
      st.style.justifyContent = 'center'; st.style.gap = '4px'; st.style.marginTop = '4px';
      const minus = el('button', 'btn sm', '−');
      minus.onclick = function () {
        CH.abilities.levelUp[a.key] = Math.max(0, (CH.abilities.levelUp[a.key] || 0) - 1); recompute();
      };
      const plus = el('button', 'btn sm', '+');
      plus.onclick = function () {
        CH.abilities.levelUp[a.key] = (CH.abilities.levelUp[a.key] || 0) + 1; recompute();
      };
      st.appendChild(minus); st.appendChild(plus);
      box.appendChild(st);

      host.appendChild(box);
    });
    host.appendChild(luckBox());

    const earned = E.abilityIncreasesEarned(CH), used = E.abilityIncreasesSpent(CH);
    $('incHint').textContent = 'level-up increases: ' + used + ' of ' + earned + ' used';
  }

  /* Click a derived number to type your own. Added 2026-09-10 — the owner wanted every field
     editable, and a computed total is the one kind of field that has no box by nature.

     The typed value is stored on the character (CH.overrides), never on the derived object, so
     it survives a recompute and a reload. Clearing the box REMOVES the override rather than
     storing 0 — otherwise "I changed my mind" would silently become "my AC is zero". The engine
     applies these last, so an overridden BAB does not drag CMB and the attack routine with it. */
  function makeOverridable(node, ovKey, label) {
    const isOn = !!(DER.overridden && DER.overridden[ovKey]);
    node.classList.add('ov-target');
    if (isOn) node.classList.add('ov-on');
    node.title = isOn
      ? label + ' set by hand. The sheet computes ' + DER.computed[ovKey] + '. Click to change, ↺ to go back.'
      : 'Click to set ' + label + ' by hand';
    node.onclick = function (ev) {
      if (ev.target.tagName === 'BUTTON' || node.querySelector('input')) return;
      const cur = CH.overrides && CH.overrides[ovKey];
      const shown = node.textContent;
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.value = cur === undefined || cur === null ? '' : cur;
      inp.className = 'ov-input';
      let done = false;
      const commit = function () {
        if (done) return; done = true;
        CH.overrides = CH.overrides || {};
        if (inp.value === '') delete CH.overrides[ovKey];
        else CH.overrides[ovKey] = Number(inp.value);
        recompute();
      };
      inp.onblur = commit;
      /* Enter commits DIRECTLY rather than by calling blur() and hoping the blur handler runs.
         blur() is a no-op on an element that never took focus, which strands the typed value in
         a box nobody will look at again — `done` keeps the subsequent real blur from
         double-committing. `change` is belt and braces for the same reason. */
      inp.onchange = commit;
      inp.onkeydown = function (e) {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        if (e.key === 'Escape') { e.preventDefault(); done = true; node.textContent = shown; recompute(); }
      };
      node.textContent = '';
      node.appendChild(inp);
      inp.focus(); inp.select();
    };
    return node;
  }

  function resetButton(ovKey) {
    const b = el('button', 'btn sm no-print ov-reset', '↺');
    b.title = 'Back to the computed value';
    b.onclick = function (e) {
      e.stopPropagation();
      if (CH.overrides) delete CH.overrides[ovKey];
      recompute();
    };
    return b;
  }

  function renderVitals() {
    const host = $('vitals');
    host.innerHTML = '';
    const hp = DER.hp;
    const add = function (label, value, sub, hero, ovKey) {
      const v = el('div', 'vital' + (hero ? ' hero' : ''));
      v.appendChild(el('div', 'v-label', label));
      const valNode = el('div', 'v-value', value);
      if (ovKey) makeOverridable(valNode, ovKey, label);
      v.appendChild(valNode);
      if (sub) v.appendChild(el('div', 'v-sub', sub));
      if (ovKey && DER.overridden && DER.overridden[ovKey]) {
        const foot = el('div', 'v-sub ov-note');
        foot.appendChild(document.createTextNode('by hand · computes ' + DER.computed[ovKey] + ' '));
        foot.appendChild(resetButton(ovKey));
        v.appendChild(foot);
      }
      host.appendChild(v);
      return v;
    };
    add('Hit Points', hp.max, 'rolls ' + hp.fromLevels
      + (hp.toughness ? ' · tough +' + hp.toughness : '')
      + (hp.favored ? ' · fav +' + hp.favored : '') + (hp.familiar ? ' · familiar +' + hp.familiar : '')
      + (hp.arduin ? ' · Arduin ' + sign(hp.arduin) : ''), true, 'hpMax');
    add('Armor Class', DER.ac.total, 'touch ' + DER.ac.touch + ' · flat ' + DER.ac.flatFooted, true, 'ac');
    add('Initiative', sign(DER.init), 'DEX ' + sign(DER.mods.dex)
      + (DER.bloodInit ? ' · class powers ' + sign(DER.bloodInit) : ''), false, 'init');
    add('Speed', DER.speed + ' ft.', 'run ' + DER.speedRun + ' ft.' + (DER.speedNote ? ' · ' + DER.speedNote : '')
      + (DER.form && (CH.forms || {})[DER.form.key] && CH.forms[DER.form.key].other
        ? ' · ' + CH.forms[DER.form.key].other : ''), false, 'speed');
    add('Base Attack', sign(DER.babBase), DER.attackSeq.map(sign).join(' / '), false, 'bab');
    add('CMB', sign(DER.cmb), (E.hasFeat(CH, 'Agile Maneuvers') ? 'DEX (agile)'
      : (DER.form && DER.form.size >= 2 ? 'DEX (tiny)' : 'STR'))
      + (DER.maneuverTraining ? ' · monk level' : ''), false, 'cmb');
    add('CMD', DER.cmd, 'flat ' + E.flatCmd(DER), false, 'cmd');
    const gear = (DER.attackPenalty ? ' · gear ' + sign(DER.attackPenalty) : '')
      + (DER.ac.size ? ' · size ' + sign(DER.ac.size) : '');
    add('Melee', sign(DER.melee), 'BAB + STR' + gear
      + (DER.powerAttack ? ' · power −' + DER.powerAttack : ''));
    add('Ranged', sign(DER.ranged), 'BAB + DEX' + gear);

    /* current HP tracker */
    const v = el('div', 'vital');
    v.appendChild(el('div', 'v-label', 'Current HP'));
    const inp = document.createElement('input');
    inp.type = 'number'; inp.value = hp.current; inp.dataset.fk = 'hp:current';
    inp.style.cssText = 'width:100%;font-family:var(--serif);font-size:19px;font-weight:600;'
      + 'background:var(--paper);border:1px solid var(--line);border-radius:5px;padding:1px 5px';
    inp.oninput = function () {
      CH.hp.current = inp.value === '' ? null : Number(inp.value);
      CH.hp.currentOf = CH.hp.current === null ? undefined : hp.max;
      persist();
    };
    v.appendChild(inp);
    v.appendChild(el('div', 'v-sub', 'of ' + hp.max));
    host.appendChild(v);
  }

  function unitWord(p) { return p.max === 1 ? p.unit.replace(/s$/, '') : p.unit; }

  /* One box for each use of a pool, ticked from the left: ticking a box marks it and all before it
     as used, clearing one gives it and all after it back. */
  function useRow(host, p) {
    const row = el('div', 'use-row');
    const spend = function (n) { E.setUsed(CH, p.key, n); recompute(); };
    const boxes = el('span', 'use-boxes');
    for (let i = 0; i < p.max; i++) {
      const box = document.createElement('input');
      box.type = 'checkbox'; box.checked = i < p.used; box.dataset.fk = 'use:' + p.key + ':' + i;
      box.setAttribute('aria-label', p.name + ' ' + (i + 1) + ' of ' + p.max + ' used');
      box.onchange = function () { spend(box.checked ? i + 1 : i); };
      boxes.appendChild(box);
    }
    row.appendChild(boxes);
    row.appendChild(el('span', 'tiny dim', p.left + ' of ' + p.max + ' ' + unitWord(p) + ' left'));
    const reset = el('button', 'btn sm no-print', 'Reset');
    reset.dataset.fk = 'use:' + p.key + ':reset';
    reset.setAttribute('aria-label', 'Reset ' + p.name);
    reset.disabled = !p.used;
    reset.onclick = function () { spend(0); };
    row.appendChild(reset);
    host.appendChild(row);
  }

  function newDayButton(host) {
    const again = el('button', 'btn sm no-print', 'New day: restore all uses, slots and cast ticks');
    again.onclick = function () { E.newDay(CH); recompute(); };
    host.appendChild(again);
  }

  /* Domain and bloodline powers the character has now, each opening to its text. Which ones are
     open outlasts a redraw, so ticking a box does not close them. */
  const openPowers = {};
  function renderPowers(host, powers, line, ticks) {
    let from = '';
    powers.forEach(function (p) {
      const head = p.from + ' — ' + p.cls + ' ' + p.classLevel;
      if (head !== from) { from = head; host.appendChild(el('div', 'play-line power-from', head)); }
      const box = el('details', 'play-line power'), top = el('summary');
      top.appendChild(el('strong', '', p.name));
      top.appendChild(el('span', '', (p.uses === null ? '' : ' · ' + p.uses + ' '
        + unitWord({ max: p.uses, unit: p.unit }) + ' a day') + (p.note ? ' · ' + p.note : '')));
      top.dataset.fk = 'power:' + p.key;
      box.appendChild(top);
      box.appendChild(el('div', 'tiny dim', 'From level ' + p.level));
      if (p.text) box.appendChild(bookText('choice-text', p.text));
      box.open = !!openPowers[p.key];
      box.ontoggle = function () { openPowers[p.key] = box.open; };
      host.appendChild(box);
      ticks(p.key);
    });
  }

  /* Switches for what is on right now, and what each class has so many of a day. */
  function renderPlay() {
    const host = $('playBody');
    host.innerHTML = '';
    const uses = DER.uses, on = DER.on;
    const pools = E.pools(CH, DER);
    const line = function (text) { host.appendChild(el('div', 'play-line', text)); };
    const ticks = function (key) {
      pools.forEach(function (p) { if (p.key === key) useRow(host, p); });
    };
    const flip = function (key, value) {
      CH.active = CH.active || {};
      if (value) CH.active[key] = value; else delete CH.active[key];
      recompute();
    };
    const check = function (key, label) {
      const row = el('label', 'play-line play-switch');
      const box = document.createElement('input');
      box.type = 'checkbox'; box.checked = !!on[key]; box.dataset.fk = 'play:' + key;
      box.onchange = function () { flip(key, box.checked); };
      row.appendChild(box);
      row.appendChild(el('span', '', label));
      host.appendChild(row);
    };

    if (uses.rageRounds !== undefined) {
      check('rage', 'Raging — ' + uses.rageRounds + ' rounds a day');
      ticks('rage');
    }
    if (uses.performanceRounds !== undefined) {
      line('Bardic performance ' + uses.performanceRounds + ' rounds a day');
      ticks('performance');
    }
    if (E.classLevel(CH, 'Alchemist')) {
      const row = el('label', 'play-line play-switch');
      row.appendChild(el('span', '', 'Mutagen (' + uses.mutagenMinutes + ' min.) '));
      const sel = selectOf([['', 'not taken'], ['str', 'Strength +4, INT −2'], ['dex', 'Dexterity +4, WIS −2'],
        ['con', 'Constitution +4, CHA −2']], on.mutagen);
      sel.className = 'btn'; sel.dataset.fk = 'play:mutagen';
      sel.onchange = function () { flip('mutagen', sel.value); };
      row.appendChild(sel);
      host.appendChild(row);
      ticks('mutagen');
      if (E.hasFeralMutagen(CH)) line(E.FERAL_HINT);
    }
    if (E.hasFeat(CH, 'Power Attack')) {
      const step = 1 + Math.floor(Math.max(0, DER.babBase) / 4);
      check('powerAttack', 'Power Attack — −' + step + ' to hit, +' + (2 * step) + ' damage (+'
        + (3 * step) + ' two-handed)');
    }
    if (uses.bombs) {
      const b = uses.bombs;
      line('Bombs ' + b.perDay + ' a day · ranged touch ' + sign(b.attack) + ' · ' + b.damage + ' fire · splash '
        + b.splash + ' · Reflex DC ' + b.dc + ' · ' + b.range + ' ft.');
      b.kinds.forEach(function (k) { line(E.bombLine(k)); });
      if (b.kinds.length > 1) line('A bomb takes only one of these changes.');
      if (b.precise) line('Precise bombs: leave up to ' + b.precise + ' squares out of the splash.');
      ticks('bombs');
    }
    uses.daily.forEach(function (x) {
      if (x.key === 'mutagen') return;          /* shown with its switch above */
      line(x.line);
      ticks(x.key);
    });
    E.classNotes(CH, DER).forEach(line);
    if (uses.wildShape) {
      line('Wild shape ' + uses.wildShape.perDay + ' a day, ' + uses.wildShape.hours + ' hours each');
      ticks('wildShape');
      renderForm(host, flip, line);
    }
    if (DER.unarmed) {
      const u = DER.unarmed;
      line('Unarmed strike ' + u.attackSeq.map(sign).join('/') + ' · ' + u.damage
        + (u.flurry ? ' · flurry of blows ' + u.flurry.seq.map(sign).join('/') + ' · ' + u.flurry.damage
          : ' · no flurry in armor, with a shield or over a light load'));
    }
    if (uses.ki) {
      line('Ki pool ' + uses.ki.points + ' points' + (uses.ki.strike ? ' · ki strike: ' + uses.ki.strike : ''));
      ticks('ki');
    }
    if (uses.stunningFist) {
      const st = uses.stunningFist;
      line('Stunning Fist ' + st.perDay + ' a day · Fortitude DC ' + st.dc
        + (st.fatigue ? ' · may fatigue instead of stun' : ''));
      ticks('stunningFist');
    }
    renderPowers(host, uses.powers, line, ticks);
    uses.wildEmpathy.forEach(function (w) {
      line('Wild empathy ' + sign(w.total) + ' (' + w.cls + ')');
    });
    if (pools.some(function (p) { return p.group !== 'slot'; })) newDayButton(host);
    $('playCard').hidden = !host.childNodes.length;
  }

  /* Wild shape: which form is taken, and what the player types about it. */
  function renderForm(host, flip, line) {
    const row = el('label', 'play-line play-switch');
    row.appendChild(el('span', '', 'Shape '));
    const sel = selectOf([['', 'own shape']].concat(E.formsAt(CH).map(function (f) { return [f.key, f.label]; })),
      DER.on.form);
    sel.dataset.fk = 'play:form';
    sel.onchange = function () { flip('form', sel.value); };
    row.appendChild(sel);
    host.appendChild(row);
    const form = DER.form;
    if (!form) return;

    CH.forms = CH.forms || {};
    const kept = CH.forms[form.key] || { speed: '', other: '', attacks: [] };
    const keep = function () { CH.forms[form.key] = kept; recompute(); };
    const field = function (fk, type, value, placeholder, onInput) {
      const inp = document.createElement('input');
      inp.type = type; inp.value = value === undefined || value === null ? '' : value;
      inp.placeholder = placeholder; inp.dataset.fk = 'form:' + form.key + ':' + fk;
      inp.setAttribute('aria-label', placeholder);
      inp.className = 'form-field form-' + type;
      inp.oninput = function () { onInput(inp.value); keep(); };
      return inp;
    };

    line('Gear melds into the form: armor, shield, bracers of armor and weapons do nothing. '
      + 'Items with a constant bonus still work.' + (form.gives ? ' Gives ' + form.gives + '.' : ''));
    const move = el('div', 'play-line play-switch');
    move.appendChild(el('span', '', 'Speed'));
    move.appendChild(field('speed', 'number', kept.speed, 'land speed', function (v) { kept.speed = v; }));
    move.appendChild(field('other', 'text', kept.other, 'other movement and senses', function (v) { kept.other = v; }));
    host.appendChild(move);

    line('Natural attacks, as the form has them:');
    (kept.attacks || []).forEach(function (a, i) {
      const atk = el('div', 'play-line play-switch');
      atk.appendChild(field('a' + i + ':count', 'number', a.count || 1, 'how many', function (v) { a.count = v; }));
      atk.appendChild(field('a' + i + ':name', 'text', a.name, 'attack (bite, claw)', function (v) { a.name = v; }));
      atk.appendChild(field('a' + i + ':dmg', 'text', a.dmg, 'damage dice (1d6)', function (v) { a.dmg = v; }));
      const second = el('label', 'play-switch');
      const box = document.createElement('input');
      box.type = 'checkbox'; box.checked = !!a.secondary; box.dataset.fk = 'form:' + form.key + ':a' + i + ':sec';
      box.onchange = function () { a.secondary = box.checked; keep(); };
      second.appendChild(box); second.appendChild(el('span', '', 'secondary'));
      atk.appendChild(second);
      const got = DER.natural[i];
      atk.appendChild(el('strong', 'form-result', (got.count > 1 ? got.count + ' × ' : '') + got.name
        + ' ' + sign(got.attack) + ' · ' + got.damage));
      const x = el('button', 'btn sm no-print', '×');
      x.title = 'Remove this attack';
      x.onclick = function () { kept.attacks.splice(i, 1); keep(); };
      atk.appendChild(x);
      host.appendChild(atk);
    });
    const add = el('button', 'btn sm no-print', '+ Natural attack');
    add.onclick = function () {
      kept.attacks = (kept.attacks || []).concat([{ name: '', dmg: '', count: 1, secondary: false }]);
      keep();
    };
    host.appendChild(add);
  }

  /* The animal companion: what the player picks, then the animal's own little sheet. */
  function renderCompanion() {
    const card = $('companionCard'), host = $('companionBody');
    const sources = E.companionSources(CH);
    card.hidden = !sources.length;
    host.innerHTML = '';
    if (!sources.length) return;
    const pick = CH.companion || {};
    const keep = function () { CH.companion = pick; recompute(); };
    const row = function () { const r = el('div', 'play-line play-switch'); host.appendChild(r); return r; };
    const line = function (text, cls) { host.appendChild(el('div', 'play-line' + (cls ? ' ' + cls : ''), text)); };
    const field = function (parent, fk, type, value, label, onInput) {
      const wrap = el('label', 'play-switch');
      wrap.appendChild(el('span', '', label));
      const inp = document.createElement('input');
      inp.type = type; inp.value = value === undefined || value === null ? '' : value;
      inp.dataset.fk = 'comp:' + fk; inp.className = 'form-field form-' + type;
      inp.oninput = function () { onInput(inp.value); keep(); };
      wrap.appendChild(inp);
      parent.appendChild(wrap);
      return inp;
    };
    const choose = function (parent, fk, options, value, label, onPick) {
      const wrap = el('label', 'play-switch');
      if (label) wrap.appendChild(el('span', '', label));
      const sel = selectOf(options, value || '');
      sel.dataset.fk = 'comp:' + fk;
      if (label === '') sel.setAttribute('aria-label', fk.replace(/:/g, ' '));
      sel.onchange = function () { onPick(sel.value); keep(); };
      wrap.appendChild(sel);
      parent.appendChild(wrap);
      return sel;
    };

    const top = row();
    const animals = choose(top, 'type', [['', 'no companion']].concat(D.COMPANIONS.map(function (c) { return [c.name, c.name]; })),
      pick.type, 'Animal', function (v) { pick.type = v; });
    Array.prototype.forEach.call(animals.options, function (opt) {
      const why = opt.value === pick.type ? '' : E.companionProblem(CH, opt.value);
      if (!why) return;
      opt.text += isDM() ? '  — DM only: not on the list' : '  — not on the list';
      opt.disabled = !isDM();
    });
    field(top, 'name', 'text', pick.name, 'Name', function (v) { pick.name = v; });
    line('Effective druid level ' + E.companionLevel(CH) + ' (' + sources.map(function (s) {
      return s.cls + ' ' + s.what + ' ' + s.level;
    }).join(', ') + ').', 'tiny dim');
    const c = DER.companion;
    if (!c) return;

    const opts = row();
    if (c.increaseDue) {
      choose(opts, 'abil', [['', 'not chosen'], ['str', 'STR'], ['dex', 'DEX'], ['con', 'CON'], ['int', 'INT'],
        ['wis', 'WIS'], ['cha', 'CHA']], pick.abil, '+1 ability', function (v) { pick.abil = v; });
    }
    if (c.reached) {
      choose(opts, 'alt', [['', 'the animal’s own advancement'], ['1', 'DEX +2 and CON +2 instead']],
        pick.alt ? '1' : '', 'At ' + c.advancesAt + 'th', function (v) { pick.alt = !!v; });
    }

    line(c.sizeName + ' animal · ' + c.hd + ' HD · HP ' + c.hp + (c.hp !== c.hpComputed ? ' (computes ' + c.hpComputed + ')' : '')
      + ' · Initiative ' + sign(c.init) + ' · Speed ' + c.speed + ' ft.' + (c.otherSpeed ? ', ' + c.otherSpeed : ''));
    line(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(function (k) {
      return k.toUpperCase() + ' ' + c.abilities[k];
    }).join(' · '));
    line('AC ' + c.ac + ' (touch ' + c.touch + ', flat-footed ' + c.flatFooted + ') · Fort ' + sign(c.fort)
      + ' · Ref ' + sign(c.ref) + ' · Will ' + sign(c.will));
    line('Base attack ' + sign(c.bab) + ' · CMB ' + sign(c.cmb) + ' · CMD ' + c.cmd);
    c.attacks.forEach(function (a) {
      host.appendChild(el('div', 'play-line form-result', (a.count > 1 ? a.count + ' × ' : '') + a.name + ' '
        + sign(a.attack) + ' · ' + a.damage + (a.secondary ? ' · secondary' : '')));
    });
    line(c.special.join(', ') + (c.qualities ? ' · ' + c.qualities : ''), 'tiny');

    const hp = row();
    field(hp, 'hp', 'number', pick.hp === undefined || pick.hp === null || pick.hp === '' ? c.hp : pick.hp,
      'Current HP', function (v) { pick.hp = v; });
    field(hp, 'hpMax', 'number', pick.hpMax, 'Max HP by hand', function (v) { pick.hpMax = v; });
    field(hp, 'acMisc', 'number', pick.acMisc, 'AC from barding, other', function (v) { pick.acMisc = v; });

    const chosen = (pick.feats || []).slice();
    const slots = Math.max(c.feats, chosen.length);
    const options = [['', 'open']].concat(D.COMPANION_FEATS.map(function (n) { return [n, n]; }))
      .concat(c.attacks.map(function (a) { return ['Weapon Focus (' + a.name + ')', 'Weapon Focus (' + a.name + ')']; }));
    line('Feats (' + c.feats + '). Toughness, Dodge, the save feats, Improved Initiative, Improved Natural Armor, '
      + 'Agile Maneuvers, Weapon Finesse, Weapon Focus, Acrobatic, Athletic and Stealthy change the numbers.', 'tiny dim');
    const feats = row();
    for (let i = 0; i < slots; i++) {
      (function (n) {
        const have = chosen[n] || '';
        const list = !have || options.some(function (o) { return o[0] === have; }) ? options : options.concat([[have, have]]);
        choose(feats, 'feat:' + n, list, have, '', function (v) { chosen[n] = v; pick.feats = chosen; });
      })(i);
    }

    line('Skill ranks ' + c.skillRanks.spent + ' of ' + c.skillRanks.total + ' · bonus tricks ' + c.tricks, 'tiny dim');
    const skills = row();
    c.skills.forEach(function (s) {
      field(skills, 'skill:' + s.name, 'number', s.ranks || '', s.name + ' ' + sign(s.total), function (v) {
        pick.ranks = pick.ranks || {};
        if (Number(v) > 0) pick.ranks[s.name] = Number(v); else delete pick.ranks[s.name];
      });
    });
    field(row(), 'tricks', 'text', pick.tricks, 'Tricks', function (v) { pick.tricks = v; });
    c.warnings.forEach(function (w) { line(w, 'form-warn'); });
  }

  /* The summoner's eidolon: its base form, the evolutions bought with the pool, and its sheet. */
  function renderEidolon() {
    const card = $('eidolonCard'), host = $('eidolonBody');
    const c = DER.eidolon;
    card.hidden = !c;
    host.innerHTML = '';
    if (!c) return;
    const pick = CH.eidolon || {};
    const keep = function () { CH.eidolon = pick; recompute(); };
    const row = function () { const r = el('div', 'play-line play-switch'); host.appendChild(r); return r; };
    const line = function (text, cls) { host.appendChild(el('div', 'play-line' + (cls ? ' ' + cls : ''), text)); };
    const labelled = function (parent, label, control) {
      const wrap = el('label', 'play-switch');
      if (label) wrap.appendChild(el('span', '', label));
      wrap.appendChild(control);
      parent.appendChild(wrap);
      return control;
    };
    const field = function (parent, fk, type, value, label, onInput) {
      const inp = document.createElement('input');
      inp.type = type; inp.value = value === undefined || value === null ? '' : value;
      inp.dataset.fk = 'eid:' + fk; inp.className = 'form-field form-' + type;
      inp.oninput = function () { onInput(inp.value); keep(); };
      return labelled(parent, label, inp);
    };
    const check = function (parent, fk, on, label, onChange) {
      const inp = document.createElement('input');
      inp.type = 'checkbox'; inp.checked = !!on; inp.dataset.fk = 'eid:' + fk;
      inp.onchange = function () { onChange(inp.checked); keep(); };
      const wrap = el('label', 'play-switch');
      wrap.appendChild(inp);
      wrap.appendChild(el('span', '', label));
      parent.appendChild(wrap);
    };
    const choose = function (parent, fk, options, value, label, onPick) {
      const sel = selectOf(options, value || '');
      sel.dataset.fk = 'eid:' + fk;
      if (!label) sel.setAttribute('aria-label', fk.replace(/:/g, ' '));
      sel.onchange = function () { onPick(sel.value); keep(); };
      return labelled(parent, label, sel);
    };
    const pairs = function (list) { return list.map(function (x) { return [x, x]; }); };

    const top = row();
    choose(top, 'form', [['', 'not chosen']].concat(D.EIDOLON_FORMS.map(function (f) { return [f.key, f.name]; })),
      pick.form, 'Base form', function (v) { pick.form = v; });
    choose(top, 'small', [['', 'Medium'], ['1', 'Small']], pick.small ? '1' : '', 'Size', function (v) { pick.small = !!v; });
    field(top, 'name', 'text', pick.name, 'Name', function (v) { pick.name = v; });
    line('Summoner level ' + c.level + ' · ' + c.hd + ' Hit ' + (c.hd === 1 ? 'Die' : 'Dice') + ' (d10) · evolution points '
      + c.spent + ' of ' + c.pool + (c.form ? ' · natural attacks ' + c.attackCount + ' of ' + c.maxAttacks : '')
      + ' · its alignment is yours' + (CH.alignment ? ' (' + CH.alignment + ')' : ''), 'tiny dim');
    if (!c.form) { line('Choose a base form to see its numbers.', 'tiny dim'); return; }

    const form = D.EIDOLON_FORMS.filter(function (f) { return f.key === c.form; })[0];
    line('Free with the form: ' + form.free.map(function (e) {
      return e.name.toLowerCase() + (e.pick ? ' (' + e.pick + ')' : '');
    }).join(', ') + '.', 'tiny dim');

    /* one row for each evolution bought, and one to add another */
    const bought = (pick.evolutions || []).filter(function (e) { return e && e.name; });
    const defs = (D.CHOICES.evolution || []);
    const offer = function (parent, fk, at, value, onPick) {
      const sel = choose(parent, fk, [['', at < 0 ? 'add an evolution…' : '— remove —']].concat(defs.map(function (d) {
        return [d.name, d.name + ' (' + d.cost + ')'];
      })), value, '', onPick);
      Array.prototype.forEach.call(sel.options, function (opt) {
        const why = !opt.value || opt.value === value ? '' : E.evolutionProblem(CH, opt.value, at);
        if (!why) return;
        opt.text += '  — ' + (isDM() ? 'DM only: ' : '') + why;
        opt.disabled = !isDM();
      });
    };
    bought.forEach(function (e, i) {
      const rule = E.EVOLUTION_RULES[e.name] || {};
      const def = defs.filter(function (d) { return d.name === e.name; })[0];
      const r = row();
      offer(r, 'evo:' + i, i, e.name, function (v) {
        if (v) bought[i] = { name: v }; else bought.splice(i, 1);
        pick.evolutions = bought;
      });
      if (rule.pick) {
        const picks = E.evolutionPicks(CH, e.name);
        const list = !e.pick || picks.indexOf(e.pick) >= 0 ? picks : picks.concat([e.pick]);
        const sel = choose(r, 'evo:' + i + ':pick', [['', 'choose…']].concat(pairs(list)), e.pick, '', function (v) {
          e.pick = v; pick.evolutions = bought;
        });
        Array.prototype.forEach.call(sel.options, function (opt) {
          const why = !opt.value || opt.value === e.pick ? '' : E.evolutionProblem(CH, e.name, i, opt.value);
          if (!why) return;
          opt.text += '  — ' + (isDM() ? 'DM only: ' : '') + why;
          opt.disabled = !isDM();
        });
      }
      if (rule.more) check(r, 'evo:' + i + ':more', e.more, rule.more, function (v) { e.more = v; pick.evolutions = bought; });
      if (rule.extra) {
        field(r, 'evo:' + i + ':extra', 'number', e.extra || '', rule.extra, function (v) {
          e.extra = Math.max(0, Number(v) || 0); pick.evolutions = bought;
        });
      }
      if (rule.swap && form.free.some(function (f) { return f.name === 'Claws'; })) {
        check(r, 'evo:' + i + ':swap', e.swap, 'in place of the form’s claws', function (v) { e.swap = v; pick.evolutions = bought; });
      }
      r.appendChild(el('span', 'tiny dim', E.evolutionCost(e) + ' point' + (E.evolutionCost(e) === 1 ? '' : 's')));
      if (def) host.appendChild(bookText('choice-text', def.text));
    });
    offer(row(), 'evo:add', -1, '', function (v) { if (v) { pick.evolutions = bought.concat([{ name: v }]); } });

    line(c.sizeName + ' outsider · ' + c.formName.toLowerCase() + ' · HP ' + c.hp
      + (c.hp !== c.hpComputed ? ' (computes ' + c.hpComputed + ')' : '') + ' · Initiative ' + sign(c.init)
      + ' · Speed ' + c.speed + ' ft.' + (c.otherSpeed ? ', ' + c.otherSpeed : ''));
    line(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(function (k) {
      return k.toUpperCase() + ' ' + c.abilities[k];
    }).join(' · '));
    line('AC ' + c.ac + ' (touch ' + c.touch + ', flat-footed ' + c.flatFooted + '; armor ' + sign(c.armor) + ' and natural '
      + sign(c.natural) + ') · Fort ' + sign(c.fort) + ' · Ref ' + sign(c.ref) + ' · Will ' + sign(c.will));
    line('Base attack ' + sign(c.bab) + ' · CMB ' + sign(c.cmb) + ' · CMD ' + c.cmd);
    c.attacks.forEach(function (a) {
      host.appendChild(el('div', 'play-line form-result', (a.count > 1 ? a.count + ' × ' : '') + a.name + ' '
        + sign(a.attack) + ' · ' + a.damage + (a.secondary ? ' · secondary' : '')
        + (a.grappled ? ' · only on a grappled foe' : '')));
    });
    line(c.special.concat(c.defenses).join(', '), 'tiny');

    const hp = row();
    field(hp, 'hp', 'number', pick.hp === undefined || pick.hp === null || pick.hp === '' ? c.hp : pick.hp,
      'Current HP', function (v) { pick.hp = v; });
    field(hp, 'hpMax', 'number', pick.hpMax, 'Max HP by hand', function (v) { pick.hpMax = v; });
    field(hp, 'acMisc', 'number', pick.acMisc, 'AC from other', function (v) { pick.acMisc = v; });
    if (c.increaseDue) {
      choose(row(), 'abil', [['', 'not chosen'], ['str', 'STR'], ['dex', 'DEX'], ['con', 'CON'], ['int', 'INT'],
        ['wis', 'WIS'], ['cha', 'CHA']], pick.abil, '+1 ability (5th level)', function (v) { pick.abil = v; });
    }

    const own = (pick.skills || []).slice();
    line('Class skills: ' + D.EIDOLON_CLASS_SKILLS.join(', ') + ', Fly if it flies, and four you choose.', 'tiny dim');
    const extra = row();
    for (let i = 0; i < 4; i++) {
      (function (n) {
        const names = D.SKILLS.map(function (s) { return s.name; }).filter(function (s) {
          return s === own[n] || (D.EIDOLON_CLASS_SKILLS.indexOf(s) < 0 && own.indexOf(s) < 0);
        });
        choose(extra, 'class:' + n, [['', 'class skill…']].concat(pairs(names)), own[n], '', function (v) {
          own[n] = v; pick.skills = own;
        });
      })(i);
    }

    const chosen = (pick.feats || []).slice();
    const slots = Math.max(c.feats, chosen.length);
    const featNames = D.COMPANION_FEATS.concat(['Multiattack'])
      .concat(c.attacks.map(function (a) { return 'Weapon Focus (' + a.name + ')'; })).sort();
    line('Feats (' + c.feats + '). Toughness, Dodge, the save feats, Improved Initiative, Improved Natural Armor, '
      + 'Multiattack, Agile Maneuvers, Weapon Finesse, Weapon Focus, Acrobatic, Athletic and Stealthy change the numbers.',
      'tiny dim');
    const feats = row();
    for (let i = 0; i < slots; i++) {
      (function (n) {
        const have = chosen[n] || '';
        const list = !have || featNames.indexOf(have) >= 0 ? featNames : featNames.concat([have]);
        choose(feats, 'feat:' + n, [['', 'open']].concat(pairs(list)), have, '', function (v) { chosen[n] = v; pick.feats = chosen; });
      })(i);
    }

    line('Skill ranks ' + c.skillRanks.spent + ' of ' + c.skillRanks.total + ' · at most ' + c.hd + ' in one skill', 'tiny dim');
    const skills = row();
    c.skills.forEach(function (s) {
      field(skills, 'skill:' + s.name, 'number', s.ranks || '',
        s.name + ' ' + (s.untrained ? '—' : sign(s.total)) + (s.classSkill ? ' •' : ''), function (v) {
          pick.ranks = pick.ranks || {};
          if (Number(v) > 0) pick.ranks[s.name] = Number(v); else delete pick.ranks[s.name];
        });
    });
    c.warnings.forEach(function (w) { line(w, 'form-warn'); });
  }

  function renderSaves() {
    const tb = $('savesTable').querySelector('tbody');
    tb.innerHTML = '';
    [['Fortitude', 'fort', 'CON'], ['Reflex', 'ref', 'DEX'], ['Will', 'will', 'WIS']].forEach(function (row) {
      const s = DER.saves[row[1]];
      const tr = el('tr');
      tr.appendChild(el('td', '', row[0] + ' ('+ row[2] + ')' + (s.temp ? ' · rage +' + s.temp : '') + (s.clsNote ? ' · ' + s.clsNote : '')));
      [s.base, s.ability, s.feat, s.item].forEach(function (n) {
        tr.appendChild(el('td', 'num', sign(n)));
      });
      const miscTd = el('td', 'num');
      const mi = document.createElement('input');
      mi.type = 'number'; mi.value = s.misc; mi.dataset.fk = 'save:' + row[1];
      mi.oninput = function () { CH.saveMisc[row[1]] = Number(mi.value) || 0; recompute(); };
      miscTd.appendChild(mi); tr.appendChild(miscTd);
      const totTd = el('td', 'num tot', sign(s.total));
      makeOverridable(totTd, row[1], row[0]);
      if (DER.overridden && DER.overridden[row[1]]) totTd.appendChild(resetButton(row[1]));
      tr.appendChild(totTd);
      tb.appendChild(tr);
    });
    $('saveNotes').textContent = DER.defense.saves.join(' · ');
  }

  function renderAC() {
    const tb = $('acTable').querySelector('tbody');
    tb.innerHTML = '';
    const ac = DER.ac;
    const rows = [
      ['Base', 10, null], ['Armor', ac.armor, null], ['Shield', ac.shield, null],
      ['Dexterity', ac.dex, ac.maxDex !== null ? 'capped at +' + ac.maxDex : null],
      ['Size', ac.size, null], ['Natural armor', ac.natural, 'natural'], ['Deflection', ac.deflection, 'deflection'],
      ['Dodge', ac.dodge, 'dodge'], ['Monk', ac.monk, null], ['Rage', ac.rage, null], ['Misc', ac.misc, 'misc']
    ];
    rows.forEach(function (r) {
      if (!r[1] && r[0] !== 'Base' && r[0] !== 'Armor' && r[0] !== 'Dexterity' && !r[2]) return;
      const tr = el('tr');
      tr.appendChild(el('td', '', r[0]));
      if (r[2] === 'natural' || r[2] === 'deflection' || r[2] === 'dodge' || r[2] === 'misc') {
        const td = el('td', 'num');
        const inp = document.createElement('input');
        inp.type = 'number'; inp.value = CH.acMisc[r[2]] || 0; inp.dataset.fk = 'ac:' + r[2];
        inp.oninput = function () { CH.acMisc[r[2]] = Number(inp.value) || 0; recompute(); };
        td.appendChild(inp); tr.appendChild(td);
        tr.appendChild(el('td', 'tiny dim',
          r[1] !== (CH.acMisc[r[2]] || 0)
            ? 'with feats, items' + (DER.on.mutagen ? ' & mutagen' : '') + (DER.on.form ? ' & form' : '')
              + (r[2] === 'natural' && DER.bloodNatural ? ' & bloodline' : '')
              + ': ' + sign(r[1]) : ''));
      } else {
        tr.appendChild(el('td', 'num', sign(r[1])));
        tr.appendChild(el('td', 'tiny dim', r[2] || ''));
      }
      tb.appendChild(tr);
    });
    const tot = el('tr');
    tot.appendChild(el('td', '', 'Total'));
    const acTd = el('td', 'num tot', ac.total);
    makeOverridable(acTd, 'ac', 'AC');
    if (DER.overridden && DER.overridden.ac) acTd.appendChild(resetButton('ac'));
    tot.appendChild(acTd);
    /* touch and flat-footed are overridable too — they are separate numbers on the sheet and a
       DM ruling can move one without the other. */
    const sub = el('td', 'tiny dim');
    sub.appendChild(document.createTextNode('touch '));
    const tch = el('span', 'ov-inline', String(ac.touch));
    makeOverridable(tch, 'touch', 'Touch AC'); sub.appendChild(tch);
    sub.appendChild(document.createTextNode(' · flat-footed '));
    const ff = el('span', 'ov-inline', String(ac.flatFooted));
    makeOverridable(ff, 'flatFooted', 'Flat-footed AC'); sub.appendChild(ff);
    tot.appendChild(sub);
    tb.appendChild(tot);
    $('acNotes').textContent = (DER.defense.dr ? ['DR ' + DER.defense.dr + '/—'] : [])
      .concat(DER.defense.ac).join(' · ');
  }

  function wireTab1() {
    $('btnAdjust').onclick = openAdjustments;
    $('selArmor').onchange = function () { CH.armor = $('selArmor').value; recompute(); };
    $('selShield').onchange = function () { CH.shield = $('selShield').value; recompute(); };
    $('selArmorEnh').onchange = function () { CH.armorEnh = Number($('selArmorEnh').value); recompute(); };
    $('selShieldEnh').onchange = function () { CH.shieldEnh = Number($('selShieldEnh').value); recompute(); };
    $('ckArmorMw').onchange = function () { CH.armorMw = $('ckArmorMw').checked; recompute(); };
    $('ckShieldMw').onchange = function () { CH.shieldMw = $('ckShieldMw').checked; recompute(); };
    $('btnAddWeapon').onclick = function () { toggleWeaponPicker(); };
  }

  function renderArmorControls() {
    $('selArmor').value = CH.armor; $('selShield').value = CH.shield;
    $('selArmorEnh').value = CH.armorEnh || 0; $('selShieldEnh').value = CH.shieldEnh || 0;
    $('selArmorEnh').disabled = $('selShieldEnh').disabled = !isDM();      /* magic is the DM's to give */
    $('ckArmorMw').checked = !!CH.armorMw; $('ckShieldMw').checked = !!CH.shieldMw;
    const a = E.armorDef(CH), s = E.shieldDef(CH);
    $('armorParts').innerHTML = '<b>Armor check penalty</b> ' + DER.acp
      + ' &nbsp;·&nbsp; <b>Max DEX</b> ' + (DER.ac.maxDex === null ? 'none' : '+' + DER.ac.maxDex)
      + ' &nbsp;·&nbsp; <b>Arcane spell failure</b> ' + DER.asf + '%'
      + ' &nbsp;·&nbsp; <b>Worn weight</b> ' + ((a.w || 0) + (s.w || 0)) + ' lb.'
      + (DER.form ? ' &nbsp;·&nbsp; melded in wild shape: no effect now' : '');
  }

  function renderWeapons() {
    const tb = $('weaponTable').querySelector('tbody');
    tb.innerHTML = '';
    const ws = DER.weapons || [];
    const feral = DER.form ? [] : DER.natural || [];   /* a form's attacks are shown under In Play */
    const claimed = claimedRows().weapons, canMove = isDM() && !!myData();
    $('weaponEmpty').hidden = ws.length > 0 || feral.length > 0 || !!DER.form;
    $('weaponTable').hidden = (ws.length === 0 && feral.length === 0) || !!DER.form;
    $('weaponMelded').hidden = !DER.form;

    ws.forEach(function (w, i) {
      const tr = el('tr');
      const eqTd = el('td');
      const eq = document.createElement('input');
      eq.type = 'checkbox'; eq.checked = w.equipped; eq.title = 'Equipped';
      eq.onchange = function () { CH.weapons[i].equipped = eq.checked; recompute(); };
      eqTd.appendChild(eq); tr.appendChild(eqTd);

      const nameTd = el('td');
      nameTd.appendChild(el('span', w.equipped ? 'rowmark' : '', w.name));
      /* A weapon keeps its rulebook name, so the seizure has to be shown rather than spelled
         into the name the way an item's is. */
      if (w.seized) {
        nameTd.appendChild(el('span', ' badge warn', 'seized'));
        nameTd.appendChild(recoverButton(CH.weapons[i]));
      }
      if (!w.proficient) nameTd.appendChild(el('span', ' badge warn', 'not proficient'));
      if (w.jotun) nameTd.appendChild(el('span', ' tiny dim', ' one hand, −2 (Jotungrip)'));
      if (w.usesDex && w.hand !== 'ranged') nameTd.appendChild(el('span', ' tiny dim', ' finesse'));
      if (w.flurry) {
        nameTd.appendChild(el('div', 'tiny', 'Flurry of blows ' + w.flurry.seq.map(sign).join('/') + ' · ' + w.flurry.damage));
      }
      if (claimed[i]) nameTd.appendChild(el('span', ' badge warn', 'effects undiscovered'));
      if (w.note) nameTd.appendChild(el('div', 'tiny dim', w.note));
      tr.appendChild(nameTd);

      tr.appendChild(el('td', 'num tot', sign(w.attack)));
      tr.appendChild(el('td', 'num', w.attackSeq.map(sign).join(' / ')));
      tr.appendChild(el('td', '', w.damage));
      tr.appendChild(el('td', 'num', w.threat));
      tr.appendChild(el('td', 'num', w.crit));
      tr.appendChild(el('td', '', w.type));
      tr.appendChild(el('td', 'num', w.range));
      tr.appendChild(el('td', 'tiny dim', w.special));

      const act = el('td', 'no-print');
      const cfg = el('button', 'btn sm', '⚙');
      cfg.title = 'Enhancement, masterwork, two-handed';
      cfg.onclick = function () { openWeaponConfig(i); };
      const x = el('button', 'btn sm', '×');
      x.onclick = function () { CH.weapons.splice(i, 1); recompute(); };
      act.appendChild(cfg); act.appendChild(x);
      if (canMove && !claimed[i]) act.appendChild(moveButton('weapons', CH.weapons[i]));
      tr.appendChild(act);
      tb.appendChild(tr);
    });

    /* Feral mutagen's claws and bite, while the mutagen is taken: nothing to equip or remove. */
    feral.forEach(function (a) {
      const tr = el('tr');
      tr.appendChild(el('td'));
      const nameTd = el('td', '', (a.count > 1 ? a.count + ' × ' : '') + a.name);
      nameTd.appendChild(el('div', 'tiny dim', a.note));
      tr.appendChild(nameTd);
      [['num tot', sign(a.attack)], ['num', sign(a.attack)], ['', a.damage], ['num', a.threat], ['num', a.crit],
        ['', a.type], ['num', '—'], ['tiny dim', 'natural, ' + a.from.toLowerCase()],
        ['no-print', '']].forEach(function (c) { tr.appendChild(el('td', c[0], c[1])); });
      tb.appendChild(tr);
    });
  }

  /* A spell the DM has ruled out: shown greyed, and only the DM may choose it (for an NPC). */
  function spellLocked(name) { return E.isBanned(name) && S.remote.role !== 'dm'; }

  function renderCasting() {
    const card = $('castingCard'), body = $('castingBody');
    const cs = DER.casting || [];
    const known = (CH.spells && CH.spells.known) || [];
    /* Show it when there are spells even without caster levels — an imported character has
       its spells before its class levels are rebuilt. */
    card.hidden = cs.length === 0 && known.length === 0;
    if (card.hidden) return;
    body.innerHTML = '';
    const slotPools = E.pools(CH, DER).filter(function (p) { return p.group === 'slot'; });

    cs.forEach(function (c) {
      const box = el('div', 'entry');
      const head = el('div', 'e-head');
      head.appendChild(el('span', 'e-name', c.cls));
      head.appendChild(el('span', 'e-meta',
        c.type + ' · ' + c.ability.toUpperCase() + ' ' + sign(c.abilityMod)
        + ' · CL ' + c.casterLevel + ' · concentration ' + sign(c.concentration)));
      if (c.unverified) head.appendChild(el('span', ' badge warn', 'verify vs. APG'));
      box.appendChild(head);

      const slots = Object.keys(c.slots).map(Number).sort(function (a, b) { return a - b; });
      const line = slots.map(function (L) {
        const n = c.slots[L];
        if (L === 0) return c.cantripsAtWill ? (c.zeroLabel || 'cantrips') + ' at will'
                                             : (c.zeroLabel || 'cantrips') + ' ' + n;
        return ordinal(L) + ' ' + n + ' (DC ' + (c.saveDcBase + L) + ')';
      }).join('  ·  ');
      box.appendChild(el('div', 'e-body', line || 'No spell slots at this level.'));
      if (c.school) {
        box.appendChild(el('div', 'tiny dim', c.school + ' school: one of each level’s slots takes a spell of this school.'));
      }
      if (c.domain) {
        box.appendChild(el('div', 'tiny dim', c.domain.name + ' domain (one of each level’s slots) — '
          + c.domain.spells.map(function (x) { return ordinal(x.level) + ' ' + x.name; }).join('  ·  ')));
      }
      if (c.known) {
        const kn = Object.keys(c.known).map(Number).sort(function (a, b) { return a - b; })
          .map(function (L) { return (L ? ordinal(L) : (c.zeroLabel || 'cantrips')) + ' ' + c.known[L]; }).join('  ·  ');
        box.appendChild(el('div', 'tiny dim', 'spells known — ' + kn));
      }
      E.bonusSpellLines(c).forEach(function (b) {
        box.appendChild(el('div', 'tiny dim', b.label + ', known free: ' + b.text));
      });
      if (c.spontaneous.length) {
        box.appendChild(el('div', 'tiny dim', 'Spontaneous casting: lose a prepared spell (not an orison or the '
          + 'domain spell) to cast ' + c.spontaneous.join('  ·  ') + ', at its level or lower.'));
      }
      slotPools.filter(function (p) { return p.cls === c.cls; }).forEach(function (p) {
        box.appendChild(el('div', 'play-line', ordinal(p.level) + '-level slots used today'));
        useRow(box, p);
      });
      body.appendChild(box);
    });

    renderPreparation(body);
    if (slotPools.length || body.querySelector('.prep-row')) newDayButton(body);
  }

  /* What is in each slot today, and which have been cast. */
  function renderPreparation(body) {
    const all = E.preparation(CH, DER.casting || []).filter(function (p) { return p.rows.length; });
    if (!all.length) return;
    all.forEach(function (p) {
      const box = el('div', 'entry');
      const head = el('div', 'e-head');
      head.appendChild(el('span', 'e-name', p.cls + ': prepared today'));
      box.appendChild(head);
      p.rows.forEach(function (r) {
        const row = el('div', 'play-line play-switch prep-row' + (r.cast ? ' prep-cast' : ''));
        row.appendChild(el('span', 'prep-level', (r.level ? ordinal(r.level) : (p.zeroLabel || 'cantrips'))
          + (r.kind ? ' ' + r.kind : '')));
        const sel = document.createElement('select');
        sel.className = 'btn'; sel.dataset.fk = 'prep:' + r.key;
        sel.setAttribute('aria-label', 'Spell in ' + p.cls + ' slot ' + r.key.split('|').slice(1).join(' '));
        sel.appendChild(new Option('empty', ''));
        let listed = false;
        r.options.forEach(function (g) {
          const group = document.createElement('optgroup');
          group.label = g.level ? ordinal(g.level) + ' level' : (p.zeroLabel || 'cantrips');
          g.names.forEach(function (n) {
            if (n === r.spell) listed = true;
            const opt = new Option(E.isBanned(n) ? n + ' (not for players)' : n, n);
            opt.disabled = spellLocked(n) && n !== r.spell;
            group.appendChild(opt);
          });
          sel.appendChild(group);
        });
        if (r.spell && !listed) sel.appendChild(new Option(r.spell, r.spell));
        sel.value = r.spell;
        sel.onchange = function () { E.prepare(CH, r.key, sel.value); recompute(); };
        row.appendChild(sel);
        if (r.expendable && r.spell) {
          const tick = el('label', 'play-switch');
          const c = document.createElement('input');
          c.type = 'checkbox'; c.checked = r.cast; c.dataset.fk = 'cast:' + r.key;
          c.onchange = function () { CH.spells.prepared[r.key].cast = c.checked; recompute(); };
          tick.appendChild(c); tick.appendChild(el('span', '', 'cast'));
          row.appendChild(tick);
        }
        if (r.dc !== null) row.appendChild(el('span', 'tiny dim', 'DC ' + r.dc));
        if (r.note) row.appendChild(el('span', 'tiny form-warn', r.note));
        if (r.problem) row.appendChild(el('span', 'tiny form-warn', r.problem));
        box.appendChild(row);
      });
      body.appendChild(box);
    });
    body.appendChild(el('div', 'tiny dim', 'A wizard, witch or alchemist is offered what is recorded under Spells '
      + '(and every cantrip); a cleric, druid, paladin or ranger the whole class list.'));
  }

  /* ---------------------------------------------------------------- tab 2 */
  function wireTab2() {
    $('ckOnlyRanked').onchange = function () { onlyRanked = $('ckOnlyRanked').checked; renderSkills(); };
    $('btnAddFeat').onclick = function () { toggleFeatPicker(); };
    $('btnAddSpecial').onclick = function () {
      CH.specials.push({ name: 'New ability', text: '' }); recompute();
    };
    $('btnArduin').onclick = openArduin;
    $('btnAddTrait').onclick = function () {
      if ($('traitPicker').hidden && traitsFull()) return;
      toggleTraitPicker();
    };
    $('btnCustomTrait').onclick = function () {
      if (traitsFull()) return;
      CH.traits = CH.traits || []; CH.traits.push(''); recompute();
    };
    $('btnAddLanguage').onclick = function () {
      CH.languages = CH.languages || [];
      /* Blank rows count here, so a row cannot be added past the allowance. The DM may go over. */
      const allowed = E.languageBudget(CH).total;
      if (CH.languages.length >= allowed && !isDM()) {
        toast(!allowed ? 'No extra languages to choose: they come from INT above 11 or ranks in Linguistics.'
          : 'You have no more extra languages to choose (' + allowed + ' in all).', 'warn', 4000);
        return;
      }
      CH.languages.push(''); recompute();
    };
    $('btnAddSpell').onclick = function () { toggleSpellPicker(); };
  }

  /* True, and says why, when no more traits may be added. Blank rows count, so a row cannot be
     added past the allowance. The DM may go over. */
  function traitsFull() {
    const allowed = E.traitBudget(CH).total;
    if ((CH.traits || []).length < allowed || isDM()) return false;
    toast('You have no more traits to choose (' + allowed + ' in all).', 'warn', 4000);
    return true;
  }

  /* At the top of the Spells card: per class and spell level, what can be chosen and what is open. */
  function renderSpellBudget(cs) {
    const host = $('spellBudget');
    host.innerHTML = '';
    E.spellBudget(CH, cs).forEach(function (b) {
      const box = el('div', 'spell-budget');
      const note = function (text) { box.appendChild(el('div', 'tiny dim', text)); };
      const label = function (L) { return L ? ordinal(L) : (b.zeroLabel || 'cantrips'); };
      const table = function (title, heads, rows) {
        box.appendChild(el('div', 'budget-title', b.cls + ': ' + title));
        const t = el('table', 'grid budget'), head = el('tr');
        ['Level'].concat(heads, 'Open').forEach(function (h, i) { head.appendChild(el('th', i ? 'num' : '', h)); });
        t.appendChild(head);
        rows.forEach(function (r) {
          const tr = el('tr');
          tr.appendChild(el('td', '', label(r.level)));
          tr.appendChild(el('td', 'num', String(r.total)));
          tr.appendChild(el('td', 'num', String(r.used)));
          tr.appendChild(el('td', 'num' + (r.why || r.open < 0 ? ' form-warn' : (r.open ? ' tot' : ' dim')),
            r.why || (r.open < 0 ? (-r.open) + ' over' : String(r.open))));
          t.appendChild(tr);
        });
        box.appendChild(t);
      };

      if (b.known) {
        table('spells known', ['Can choose', 'Chosen'], b.known.map(function (r) {
          return { level: r.level, total: r.allowed, used: r.have, open: r.open, why: r.why };
        }));
        if (b.cls === 'Sorcerer') {
          note('Bloodline bonus spells are known free and are not counted here.');
        }
        if (b.cls === 'Oracle') {
          note('Mystery and cure or inflict spells are known free and are not counted here.');
        }
      }
      if (b.book) {
        const what = b.book.name === 'formula book' ? 'formulae' : 'spells';
        const left = b.book.free - b.book.have;
        box.appendChild(el('div', 'budget-title', b.cls + ': ' + b.book.name));
        box.appendChild(el('div', 'budget-line', left >= 0
          ? b.book.have + ' of ' + b.book.free + ' free ' + what + ' chosen, ' + left + ' left.'
          : b.book.have + ' ' + what + ' recorded, ' + b.book.free + ' free: the other ' + (-left) + ' must be copied in during play.'));
        note((b.book.name === 'formula book'
          ? 'Free: 2 + INT modifier at 1st level, then 1 per level.'
          : 'Free: every cantrip, 3 + INT modifier 1st-level spells at 1st level, then 2 per level.')
          + ' ' + what.charAt(0).toUpperCase() + what.slice(1) + ' copied in during play are extra, with no limit.');
      }
      if (b.uncounted) note(b.uncounted + ' recorded spell(s) also on another of your class lists are not counted here.');
      if (b.prepared) {
        if (!b.prepared.length) {
          box.appendChild(el('div', 'budget-title', b.cls + ': no spell slots at this level yet'));
        } else {
          table('prepared today', ['Slots', 'Filled'], b.prepared.map(function (r) {
            return { level: r.level, total: r.slots, used: r.filled, open: r.open, why: r.why };
          }));
          note(b.book ? 'Fill these slots under Casting, above.'
            : 'Fill these slots with + Add spell, or with the drop-downs under Casting, above.');
        }
      }
      host.appendChild(box);
    });
  }

  function renderSkills() {
    const tb = $('skillTable').querySelector('tbody');
    tb.innerHTML = '';
    const picks = $('classSkillPicks');
    picks.innerHTML = '';
    E.classSkillGrants(CH).forEach(function (g) {
      if (!g.options) return;
      const row = el('div', 'row');
      row.appendChild(el('div', 'tiny', g.from + ' — class skill:'));
      const sel = document.createElement('select');
      sel.appendChild(new Option('— choose —', ''));
      g.options.forEach(function (n) { sel.appendChild(new Option(n, n)); });
      sel.value = g.picked;
      sel.onchange = function () {
        CH.classSkillPicks = CH.classSkillPicks || {};
        CH.classSkillPicks[g.from] = sel.value;
        recompute();
      };
      row.appendChild(sel);
      picks.appendChild(row);
    });
    const budget = DER.skillRanks;
    $('skillHint').textContent = budget.spent + ' of ' + budget.total + ' ranks spent'
      + (budget.left < 0 ? ' — ' + (-budget.left) + ' over' : ', ' + budget.left + ' left')
      + (budget.free ? ' · ' + budget.free + ' of the total free from the pregame' : '');
    const meter = $('skillMeter');
    const pct = budget.total ? Math.min(100, budget.spent / budget.total * 100) : 0;
    meter.className = 'meter no-print' + (budget.left < 0 ? ' over' : '');
    meter.firstElementChild.style.width = pct + '%';

    /* A stored record for one skill row, made when it is first written to. */
    const skillRec = function (key) {
      if (!CH.skills[key]) CH.skills[key] = { ranks: 0, misc: 0 };
      return CH.skills[key];
    };
    DER.skills.forEach(function (s) {
      /* an added Perform stays in view, or it would vanish as soon as it was added */
      if (onlyRanked && !s.ranks && !s.extra && !s.via) return;
      const tr = el('tr');
      if (!s.usable) tr.className = 'muted-row';
      tr.appendChild(el('td', 'rowmark', s.isClass ? '★' : ''));
      const nm = el('td', '', s.name);
      if (s.trainedOnly) nm.appendChild(el('span', ' tiny dim', ' trained'));
      if (s.size) nm.appendChild(el('span', ' tiny dim', ' size ' + sign(s.size)));
      if (s.noRage) nm.appendChild(el('span', ' tiny dim', ' not while raging'));
      if (/^(Craft|Profession)$/.test(s.name)) {
        const sp = document.createElement('input');
        sp.type = 'text'; sp.value = s.spec; sp.placeholder = 'which?'; sp.dataset.fk = 'sk:' + s.key + ':s';
        sp.style.cssText = 'width:96px;margin-left:6px;font-size:12px';
        sp.oninput = function () { skillRec(s.key).spec = sp.value; persist(); };
        if (s.note) sp.onchange = recompute;
        nm.appendChild(sp);
      }
      if (s.name === 'Perform') {
        /* one of the nine kinds; something typed before this list existed stays as it is */
        const kinds = D.PERFORM_TYPES.map(function (t) { return t.name; });
        const opts = [['', 'which?']].concat(kinds.map(function (k) { return [k, k]; }));
        if (s.spec && kinds.indexOf(s.spec) < 0) opts.push([s.spec, s.spec]);
        const sel = selectOf(opts, s.spec);
        sel.dataset.fk = 'sk:' + s.key + ':s';
        sel.style.cssText = 'width:130px;margin-left:6px;font-size:12px';
        sel.onchange = function () { skillRec(s.key).spec = sel.value; recompute(); };
        nm.appendChild(sel);
        const btn = el('button', 'btn sm no-print', s.extra ? '✕' : '+ Perform');
        btn.type = 'button';
        btn.title = s.extra ? 'Remove this Perform skill; its ranks are free again' : 'Add another kind of Perform';
        btn.setAttribute('aria-label', btn.title);
        btn.dataset.fk = 'sk:' + s.key + ':b';
        btn.style.marginLeft = '6px';
        btn.onclick = function () {
          if (s.extra) E.removePerform(CH, s.key); else E.addPerform(CH);
          recompute();
        };
        nm.appendChild(btn);
      }
      if (s.via) nm.appendChild(el('span', ' tiny dim', ' uses ' + s.via));
      if (s.note) nm.appendChild(el('div', 'tiny dim', s.note));
      tr.appendChild(nm);
      tr.appendChild(el('td', 'tiny dim', s.ab.toUpperCase()));

      const rk = el('td', 'num');
      const inp = document.createElement('input');
      inp.type = 'number'; inp.min = 0; inp.max = E.rankLimit(CH, s.key); inp.value = s.ranks; inp.dataset.fk = 'sk:' + s.key + ':r';
      inp.oninput = function () {
        const rec = skillRec(s.key);
        const ranks = E.cappedRanks(CH, s.key, inp.value), level = E.totalLevel(CH);
        if (Number(inp.value) > ranks) {
          inp.value = ranks;
          const total = E.skillRankBudget(CH).total;
          toast(!level ? 'Add a class level first: you have no skill ranks to spend yet.'
            : ranks >= level ? 'A skill can hold no more ranks than your level (' + level + ').'
              : 'You have no more skill ranks to spend (' + total + ' in all).', 'warn', 4000);
        }
        rec.ranks = ranks;
        recompute();
      };
      rk.appendChild(inp); tr.appendChild(rk);

      tr.appendChild(el('td', 'num', sign(s.ability)));
      tr.appendChild(el('td', 'num', s.classBonus ? '+' + s.classBonus : '—'));
      tr.appendChild(el('td', 'num', s.feat ? sign(s.feat) : '—'));
      tr.appendChild(el('td', 'num', s.item ? sign(s.item) : '—'));

      const ms = el('td', 'num');
      const mi = document.createElement('input');
      mi.type = 'number'; mi.value = s.misc; mi.dataset.fk = 'sk:' + s.key + ':m';
      mi.oninput = function () {
        skillRec(s.key).misc = Number(mi.value) || 0;
        recompute();
      };
      ms.appendChild(mi); tr.appendChild(ms);

      tr.appendChild(el('td', 'num', s.acp ? String(s.acp) : '—'));
      tr.appendChild(el('td', 'num tot', sign(s.total)));
      tb.appendChild(tr);
    });
  }

  /* Feat expanders: which are open, so that a redraw leaves them open. */
  const featOpen = {};
  let featQualifiedOnly = false;

  /* The chain under a feat: the feats it rests on, theirs, and what else each step asks. */
  function prereqList(node, held) {
    const ul = el('ul', 'pre-tree');
    node.feats.forEach(function (f) {
      const li = el('li', f.have ? 'met' : 'unmet');
      li.appendChild(el('span', '', (f.have ? '✓ ' : '✗ ') + f.name));
      const sub = prereqList(f, f.have);
      if (sub) li.appendChild(sub);
      ul.appendChild(li);
    });
    /* What a feat already held asked for no longer matters. */
    if (!held) node.lines.forEach(function (l) {
      ul.appendChild(el('li', l.state, (l.state === 'met' ? '✓ ' : l.state === 'unmet' ? '✗ ' : '? ') + l.text));
    });
    return ul.firstChild ? ul : null;
  }

  /* The "prereq" and "full description" expanders under a feat, in the list and in the picker. */
  function featMore(host, where, name, withPrereq) {
    const def = D.FEAT_BY_NAME[name];
    if (!def) return;
    const wrap = el('div', 'feat-more no-print');
    const bar = el('div', 'fm-bar');
    wrap.appendChild(bar);
    /* Reading is not choosing: a click in here must not add the feat from the picker. */
    wrap.onclick = function (e) { e.stopPropagation(); };
    const add = function (what, label, fill) {
      const key = where + '|' + name + '|' + what;
      const btn = el('button', 'btn sm');
      btn.type = 'button';
      const panel = el('div', 'fm-panel');
      const show = function () {
        const on = !!featOpen[key];
        btn.textContent = (on ? '▾ ' : '▸ ') + label;
        btn.setAttribute('aria-expanded', String(on));
        panel.hidden = !on;
        if (on && !panel.firstChild) fill(panel);
      };
      btn.onclick = function () { featOpen[key] = !featOpen[key]; show(); };
      bar.appendChild(btn);
      wrap.appendChild(panel);
      show();
    };
    if (withPrereq && Object.keys(def.pre || {}).length) {
      add('pre', 'prereq', function (panel) {
        const tree = prereqList(E.featTree(CH, DER, name), false);
        if (tree) panel.appendChild(tree);
        panel.appendChild(el('div', 'tiny dim', '✓ met · ✗ still needed · ? check by hand'));
      });
    }
    const full = (D.FEAT_TEXT || {})[name];
    if (full) add('full', 'full description', function (panel) { panel.appendChild(el('div', 'fm-full', full)); });
    if (bar.firstChild) host.appendChild(wrap);
  }

  function renderFeats() {
    const host = $('featList');
    host.innerHTML = '';
    const earned = E.featsEarned(CH);
    const split = E.featSplit(CH, DER);
    $('featHint').textContent = CH.feats.length + ' of ' + earned + ' slots used'
      + (split.bonus ? ' · Bonus combat feats (combat only) ' + split.bonusUsed + ' of ' + split.bonus : '')
      + (split.monk ? ' · Monk bonus (no prerequisites) ' + split.monkUsed + ' of ' + split.monk : '')
      + (split.blood ? ' · Bloodline feat ' + split.bloodUsed + ' of ' + split.blood + ' (from: '
        + E.bloodlineFeats(CH).map(function (l) { return l.name + (l.skill ? ' (' + l.skill + ')' : ''); }).join(', ')
        + ')' : '');

    /* Feats a class hands out free: they take no slot and cannot be removed. */
    const free = E.freeFeats(CH);
    $('featEmpty').hidden = CH.feats.length > 0 || free.length > 0;
    free.forEach(function (g) {
      const def = D.FEAT_BY_NAME[g.name];
      const box = el('div', 'entry');
      const head = el('div', 'e-head');
      head.appendChild(el('span', 'e-name', g.name));
      head.appendChild(el('span', 'e-meta', 'free ' + g.cls + ' feat'));
      box.appendChild(head);
      if (g.text || def) box.appendChild(el('div', 'e-body', g.text || def.benefit));
      featMore(box, 'free', g.name, false);
      host.appendChild(box);
    });

    CH.feats.forEach(function (f, i) {
      const def = D.FEAT_BY_NAME[f.name];
      const box = el('div', 'entry');
      const head = el('div', 'e-head');
      head.appendChild(el('span', 'e-name', f.name + (f.choice ? ' (' + f.choice + ')' : '')));
      if (def) head.appendChild(el('span', 'e-meta', def.src + ' · ' + def.type));
      if (i === split.bloodAt) head.appendChild(el('span', 'e-meta', 'bloodline slot'));
      const problems = E.featPrereqProblems(CH, DER, f);
      if (problems.length) head.appendChild(el('span', ' badge warn', 'unmet'));
      const x = el('button', 'btn sm e-x no-print', '×');
      x.onclick = function () { CH.feats.splice(i, 1); recompute(); };
      head.appendChild(x);
      box.appendChild(head);
      if (def) box.appendChild(el('div', 'e-body', def.benefit));
      featMore(box, 'held', f.name, true);
      if (def && def.multi) {
        const row = el('div', 'row no-print');
        row.style.marginTop = '5px';
        const inp = document.createElement('input');
        inp.placeholder = 'choice (weapon, skill, school…)';
        inp.value = f.choice || ''; inp.dataset.fk = 'feat:' + i + ':choice';
        inp.style.cssText = 'flex:1;background:var(--paper);border:1px solid var(--line);border-radius:5px;padding:3px 7px;font-size:12px';
        inp.oninput = function () { CH.feats[i].choice = inp.value; persist(); };
        inp.onchange = function () { recompute(); };
        row.appendChild(inp);
        box.appendChild(row);
      }
      const idle = E.featChoiceProblem(CH, f);
      problems.concat(idle ? [idle] : []).forEach(function (p) {
        box.appendChild(el('div', 'tiny', '⚠ ' + p));
      });
      host.appendChild(box);
    });
  }

  function renderClassFeatures() {
    const host = $('classFeatures');
    host.innerHTML = '';
    let any = false;
    const powers = E.powers(CH, DER);
    (CH.levels || []).forEach(function (entry) {
      const c = E.classDef(CH, entry.cls);
      if (!c) return;
      const got = (c.features || []).filter(function (f) { return f.lvl <= entry.n; });
      const offered = E.archetypesFor(c.name);
      if (!got.length && !offered.length) return;
      any = true;
      const taken = E.archetypesOf(CH, c.name);
      const h = el('div', 'row');
      h.appendChild(el('strong', '', c.name + ' ' + entry.n
        + (taken.length ? ' (' + taken.map(function (a) { return a.name; }).join(', ') + ')' : '')));
      h.appendChild(el('span', 'tiny dim', c.src + ' · d' + c.hd + ' · '
        + (c.bab === 'full' ? 'full BAB' : c.bab === 'threeq' ? '3/4 BAB' : '1/2 BAB')
        + ' · ' + c.skillRanks + '+INT skills'));
      host.appendChild(h);
      if (offered.length) renderArchetypes(host, c, taken);
      got.forEach(function (f) {
        const box = el('div', 'entry');
        const head = el('div', 'e-head');
        const shown = E.featureShown(CH, f, powers);
        head.appendChild(el('span', 'e-name', shown.name));
        head.appendChild(el('span', 'e-meta', 'level ' + f.lvl + (f.archetype ? ' · ' + f.archetype : '')));
        box.appendChild(head);
        if (!shown.found.length) box.appendChild(bookText('e-body', shown.text));
        shown.found.forEach(function (p) {
          const meta = [p.uses === null ? '' : p.uses + ' ' + unitWord({ max: p.uses, unit: p.unit }) + ' a day', p.note]
            .filter(Boolean).join(' · ');
          if (meta) box.appendChild(el('div', 'tiny dim', meta));
          box.appendChild(bookText('e-body', p.text));
        });
        if (f.replaces) box.appendChild(el('div', 'tiny dim', 'Replaces: ' + f.replaces));
        host.appendChild(box);
      });
    });
    if (!any) host.appendChild(el('div', 'emptystate', 'Add class levels to see the features they grant.'));
  }

  /* Picking a class's archetypes: what is taken, what each asks to have chosen, and the rest. */
  function renderArchetypes(host, c, taken) {
    const cls = c.name;
    const set = function (names) {
      CH.archetypes = CH.archetypes || {};
      if (names.length) CH.archetypes[cls] = names; else delete CH.archetypes[cls];
      recompute();
    };
    const names = taken.map(function (a) { return a.name; });
    taken.forEach(function (a) {
      const box = el('div', 'entry');
      const head = el('div', 'e-head');
      head.appendChild(el('span', 'e-name', a.name));
      head.appendChild(el('span', 'e-meta', 'APG archetype'));
      const x = el('button', 'btn sm e-x no-print', '×');
      x.title = 'Remove this archetype';
      x.onclick = function () { set(names.filter(function (n) { return n !== a.name; })); };
      head.appendChild(x);
      box.appendChild(head);
      box.appendChild(bookText('e-body', a.text));
      if (a.pick) {
        const weapons = D.WEAPONS.filter(function (w) { return a.pick.options !== 'martial' || w.cat === 'martial'; });
        const sel = selectOf([['', '— choose the ' + a.pick.label + ' —']]
          .concat(weapons.map(function (w) { return [w.name, w.name]; })), E.archetypePick(CH, a.name));
        sel.dataset.fk = 'arch:' + a.name;
        sel.style.maxWidth = '100%';
        sel.onchange = function () {
          CH.archetypePicks = CH.archetypePicks || {};
          CH.archetypePicks[a.name] = sel.value;
          recompute();
        };
        box.appendChild(sel);
      }
      host.appendChild(box);
    });
    if (taken.length && c.prof.weapons.join() !== D.CLASS_BY_NAME[cls].prof.weapons.join()) {
      host.appendChild(el('div', 'tiny', cls + ' weapon proficiencies: ' + c.prof.weapons.join(', ')));
    }
    const rest = E.archetypesFor(cls).filter(function (a) { return names.indexOf(a.name) < 0; });
    if (!rest.length) return;
    const add = selectOf([['', '+ ' + cls + ' archetype']].concat(rest.map(function (a) { return [a.name, a.name]; })), '');
    add.classList.add('no-print');
    add.dataset.fk = 'arch:add:' + cls;
    add.style.cssText = 'max-width:100%;margin-bottom:8px';   /* the conflict notes are long */
    rest.forEach(function (a, i) {
      const clash = taken.filter(function (t) { return E.archetypeConflict(a, t); })[0];
      if (!clash) return;
      add.options[i + 1].disabled = true;
      add.options[i + 1].text = a.name + ' (conflicts with ' + clash.name + ')';
    });
    add.onchange = function () { if (add.value) set(names.concat([add.value])); };
    host.appendChild(add);
  }

  function renderArduin() {
    const host = $('arduinBox');
    host.innerHTML = '';
    if (!CH.arduin) { host.appendChild(arduinRollBox()); return; }
    const a = CH.arduin;
    const box = el('div', 'arduin');
    box.appendChild(el('div', 'a-roll',
      (a.chartKey ? a.chartKey + ' chart' : 'Arduin') + (a.roll ? ' · rolled ' + a.roll : '')));
    box.appendChild(el('div', 'a-title', a.title));
    box.appendChild(el('div', 'a-text', a.text || ''));
    if (a.mods && Object.keys(a.mods).length) {
      box.appendChild(el('div', 'tiny', 'Applied to the sheet: '
        + Object.keys(a.mods).map(function (k) { return k.toUpperCase() + ' ' + sign(a.mods[k]); }).join(', ')));
    }
    if (a.needsDM) box.appendChild(el('div', 'tiny', 'This one has a choice or a further roll: settle it with your DM.'));
    const row = el('div', 'row no-print'); row.style.marginTop = '8px';
    const clr = el('button', 'btn sm', 'Clear');
    clr.onclick = function () { CH.arduin = null; recompute(); };
    row.appendChild(clr);
    box.appendChild(row);
    host.appendChild(box);
  }

  let arduinPick = null;          /* {id, key}: the chart chosen for the character on screen */
  function arduinRollBox() {
    const who = CH, id = CH.id, box = el('div', 'no-print');
    box.appendChild(el('div', 'emptystate', who.arduinRolled
      ? 'Cleared. Your roll is kept: one roll per character.'
      : 'No Arduin yet. Every character has one special ability: roll it here, or press "Set / roll" to type one in.'));
    const row = el('div', 'row'); row.style.marginTop = '8px';
    const sel = document.createElement('select');
    Object.keys(E.ARDUIN_CHART_NAMES).forEach(function (k) {
      sel.appendChild(new Option(E.ARDUIN_CHART_NAMES[k] + ' chart', k));
    });
    const first = (who.levels || [])[0];
    sel.value = (arduinPick && arduinPick.id === id && arduinPick.key)
      || (first && E.ARDUIN_CHART_FOR[first.cls]) || 'Warrior';
    sel.onchange = function () { arduinPick = { id: id, key: sel.value }; };
    const btn = el('button', 'btn sm', who.arduinRolled ? 'Put back my roll' : 'Roll Arduin');
    const note = el('div', 'tiny', who.arduinRolled ? '' :
      'One roll, and it is permanent. It is saved in the Builder only; the game is not changed.');
    btn.onclick = function () {
      if (CH.arduinRolled) { E.rollArduin(CH); recompute(); return; }
      btn.disabled = true;
      IMP.fetchArduinCharts().then(function (charts) {
        /* By id: a sync may have replaced the object while the charts were on their way. */
        if (CH.id !== id || CH.arduin) return;
        if (E.rollArduin(CH, charts, sel.value)) recompute();
        else { btn.disabled = false; note.textContent = 'The dice would not fall. Try again.'; }
      }).catch(function (e) {
        btn.disabled = false;
        note.textContent = (e.code === 'AUTH' ? 'Sign in to Two Snakes first: the charts live in the game.'
          : 'Could not read the charts from the game. ' + e.message);
      });
    };
    if (!who.arduinRolled) row.appendChild(sel);
    row.appendChild(btn);
    box.appendChild(row);
    box.appendChild(note);
    return box;
  }

  function renderSpecials() {
    const host = $('specialList');
    host.innerHTML = '';
    $('specialEmpty').hidden = CH.specials.length > 0;
    CH.specials.forEach(function (sp, i) {
      const box = el('div', 'entry');
      const head = el('div', 'e-head');
      const nm = document.createElement('input');
      nm.value = sp.name; nm.dataset.fk = 'sp:' + i + ':name';
      nm.style.cssText = 'font-weight:650;background:transparent;border:none;flex:1;padding:0';
      nm.oninput = function () { CH.specials[i].name = nm.value; persist(); };
      head.appendChild(nm);
      const x = el('button', 'btn sm no-print', '×');
      x.onclick = function () { CH.specials.splice(i, 1); recompute(); };
      head.appendChild(x);
      box.appendChild(head);
      const ta = document.createElement('textarea');
      ta.value = sp.text; ta.rows = 2; ta.dataset.fk = 'sp:' + i + ':text';
      ta.style.cssText = 'width:100%;background:var(--paper);border:1px solid var(--line);border-radius:5px;padding:5px 8px;font-size:12.5px;margin-top:4px;resize:vertical';
      ta.oninput = function () { CH.specials[i].text = ta.value; persist(); };
      box.appendChild(ta);
      host.appendChild(box);
    });
  }

  function renderSpells() {
    const card = $('spellsCard');
    const cs = DER.casting || [];
    const list = (CH.spells && CH.spells.known) || [];
    /* Show the card whenever there are spells to show, even if the class levels do not
       currently grant casting — an imported character has spells before it has a caster level. */
    card.hidden = cs.length === 0 && list.length === 0;
    if (card.hidden) return;

    const maxLv = cs.reduce(function (a, c) { return Math.max(a, c.maxSpellLevel); }, 0);
    /* One entry per recorded spell, plus one per spell that is only in a slot. A spell from a
       whole-list class is shown once however often it was picked, with how many slots hold it. */
    const slots = E.inSlots(E.preparation(CH, cs));
    const entries = [], named = {};
    list.forEach(function (nm, i) {
      const slotOnly = E.slotOnly(cs, D.SPELL_BY_NAME[nm]);
      if (slotOnly && named[nm]) return;
      entries.push({ nm: nm, i: i, slotOnly: slotOnly, held: named[nm] ? [] : (slots[nm] || []) });
      named[nm] = true;
    });
    Object.keys(slots).forEach(function (nm) {
      if (!named[nm]) entries.push({ nm: nm, i: -1, slotOnly: true, held: slots[nm] });
    });

    const prepared = Object.keys(slots).reduce(function (a, nm) { return a + slots[nm].length; }, 0);
    const unprepared = entries.filter(function (e) { return e.slotOnly && !e.held.length; }).length;
    const recorded = entries.filter(function (e) { return !e.slotOnly; }).length;
    const counts = [];
    if (prepared) counts.push(prepared + ' prepared');
    if (unprepared) counts.push(unprepared + ' not prepared');
    if (recorded || !counts.length) counts.push(recorded + ' recorded');
    $('spellHint').textContent = counts.join(' · ')
      + (cs.length ? ' · castable up to level ' + maxLv : ' · no caster levels yet');
    renderSpellBudget(cs);

    const host = $('spellList');
    host.innerHTML = '';
    if (!entries.length) {
      host.appendChild(el('div', 'emptystate', 'No spells prepared or recorded yet.'));
      return;
    }

    /* The class letters this character actually casts from, used to decide a spell's level. */
    const keys = cs.map(function (c) { return c.listKey; }).filter(Boolean);

    const byLevel = {};
    entries.forEach(function (entry) {
      const nm = entry.nm, def = D.SPELL_BY_NAME[nm];
      let lv = null;
      if (def) {
        /* prefer this character's own lists; fall back to the lowest level any class gets it */
        keys.forEach(function (k) {
          if (def.lv[k] !== undefined) lv = lv === null ? def.lv[k] : Math.min(lv, def.lv[k]);
        });
        /* a domain spell from off the class list takes the level of its slot */
        if (lv === null && entry.held.length) lv = entry.held[0].level;
        if (lv === null) {
          Object.keys(def.lv).forEach(function (k) {
            lv = lv === null ? def.lv[k] : Math.min(lv, def.lv[k]);
          });
        }
      }
      const bucket = lv === null ? 'x' : lv;
      (byLevel[bucket] = byLevel[bucket] || []).push({ nm: nm, def: def, lv: lv,
        i: entry.i, slotOnly: entry.slotOnly, held: entry.held });
    });

    const order = Object.keys(byLevel).filter(function (k) { return k !== 'x'; })
      .map(Number).sort(function (a, b) { return a - b; });
    if (byLevel.x) order.push('x');

    order.forEach(function (lv) {
      const heading = lv === 'x' ? 'Not found in the Core / APG data'
        : (lv === 0 ? ((cs[0] && cs[0].zeroLabel === 'orisons') ? 'Orisons' : 'Cantrips')
                    : ordinal(lv) + '-level spells');
      const h = el('div', 'tiny', heading);
      h.style.cssText = 'margin:10px 0 4px;font-weight:700;letter-spacing:.06em;text-transform:uppercase';
      host.appendChild(h);

      byLevel[lv].forEach(function (row) {
        const banned = E.isBanned(row.nm);
        const box = el('div', 'entry' + (banned ? ' spell-banned' : ''));
        const head = el('div', 'e-head');
        head.appendChild(el('span', 'e-name', row.nm));
        if (row.def) head.appendChild(el('span', 'e-meta', row.def.school));
        const holders = row.slotOnly ? [] : E.spellHolders(cs, row.def);
        if (holders.length > 1) {
          const who = selectOf([['', 'which class?']].concat(holders.map(function (h) { return [h, h]; }), [['Both', 'Both']]),
            E.spellOwner(CH, cs, row.def));
          who.className = 'btn sm no-print';
          who.setAttribute('aria-label', 'Which class knows ' + row.nm);
          who.dataset.fk = 'owner:' + row.nm;
          who.onchange = function () { E.setSpellOwner(CH, row.nm, who.value); recompute(); };
          head.appendChild(who);
        }
        if (banned) head.appendChild(el('span', ' badge bad', 'not for players'));
        if (lv !== 'x' && cs.length && lv > maxLv) {
          head.appendChild(el('span', ' badge warn', 'above your caster level'));
        }
        if (row.held.length) {
          head.appendChild(el('span', ' badge ok', 'prepared' + (row.held.length > 1 ? ' ×' + row.held.length : '')));
        } else if (row.slotOnly && !banned) {
          head.appendChild(el('span', ' badge warn', 'not prepared'));
        }
        const x = el('button', 'btn sm e-x no-print', '×');
        x.title = row.held.length ? 'Take out of a slot' : 'Remove';
        x.onclick = function () {
          if (row.held.length) E.prepare(CH, row.held[row.held.length - 1].key, '');
          else if (row.slotOnly) CH.spells.known = CH.spells.known.filter(function (n) { return n !== row.nm; });
          else CH.spells.known.splice(row.i, 1);
          recompute();
        };
        head.appendChild(x);
        box.appendChild(head);

        if (row.def) {
          /* The essential line: what it does, then the numbers you need at the table. */
          box.appendChild(el('div', 'e-body', row.def.desc));
          const facts = el('div', 'spellfacts');
          [['Casting', row.def.ct], ['Range', row.def.rng], ['Duration', row.def.dur],
           ['Save', row.def.save], ['SR', row.def.sr], ['Comp.', row.def.comp]
          ].forEach(function (pair) {
            if (!pair[1]) return;
            const f = el('span', 'sf');
            f.appendChild(el('b', '', pair[0]));
            f.appendChild(document.createTextNode(' ' + pair[1]));
            facts.appendChild(f);
          });
          box.appendChild(facts);
          if (cs.length) {
            const dcs = cs.filter(function (c) { return c.listKey && row.def.lv[c.listKey] !== undefined; })
              .map(function (c) {
                return c.cls + ' DC ' + E.spellDC(CH, c, row.def)
                  + (E.spellFocusBonus(CH, row.def.school) ? ' (Spell Focus)' : '');
              });
            if (dcs.length) box.appendChild(el('div', 'tiny dim', 'Save DC — ' + dcs.join(' · ')));
          }
        } else {
          box.appendChild(el('div', 'tiny dim',
            'No Core or APG entry with this name, so there is no summary to show. '
            + 'Kept exactly as the pregame recorded it.'));
        }
        host.appendChild(box);
      });
    });
  }

  /* ---------------------------------------------------------------- tab 3 */
  function wireTab3() {
    $('btnAddMystery').onclick = function () { editMystery(null); };
    $('btnAddMagic').onclick = function () { toggleMagicPicker(); };
    $('btnAddGear').onclick = function () { toggleGearPicker(); };
    $('btnAddCustom').onclick = function () {
      CH.items.push({ name: 'New item', qty: 1, w: 0, c: 0, note: '' }); recompute();
    };
  }

  function renderLoad() {
    const host = $('loadVitals');
    host.innerHTML = '';
    const c = DER.carry;
    const add = function (label, value, sub) {
      const v = el('div', 'vital');
      v.appendChild(el('div', 'v-label', label));
      v.appendChild(el('div', 'v-value', value));
      if (sub) v.appendChild(el('div', 'v-sub', sub));
      host.appendChild(v);
    };
    add('Carried', c.current + ' lb.', c.current > c.heavy ? 'over a heavy load' : DER.loadLevel + ' load');
    add('Light Load', c.light + ' lb.', 'no penalty');
    add('Medium Load', c.medium + ' lb.', 'max DEX +3, ACP −3');
    add('Heavy Load', c.heavy + ' lb.', 'max DEX +1, ACP −6');
    add('Wealth', Math.round(DER.wealthGp * 100) / 100 + ' gp', 'coin on hand');
    add('Gear Value', Math.round(DER.gearValueGp) + ' gp', 'everything owned');
    const wbl = D.WEALTH_BY_LEVEL[DER.level];
    if (wbl) add('Level Guideline', wbl + ' gp', 'wealth by level ' + DER.level);

    const meter = $('loadMeter');
    const pct = c.heavy ? Math.min(100, c.current / c.heavy * 100) : 0;
    meter.className = 'meter' + (DER.loadLevel === 'heavy' ? ' over' : '');
    meter.firstElementChild.style.width = pct + '%';

    $('wealthParts').innerHTML = '<b>Total worth</b> '
      + Math.round((DER.wealthGp + DER.gearValueGp) * 100) / 100 + ' gp'
      + (wbl ? ' &nbsp;of a ' + wbl + ' gp guideline' : '');
  }

  /* A trait is stored as its name. One from the list shows the book's text; anything else is a
     box to type in, so a trait the DM invented works the same as before. Languages are picked from
     the kingdom list; one typed on an older save is shown as it was. */
  function renderTraitsAndLanguages() {
    const th = $('traitList'), lh = $('languageList');
    if (!th || !lh) return;
    th.innerHTML = ''; lh.innerHTML = '';
    /* Redrawn in place while a trait of one's own is typed, which does not redraw the box. */
    const tally = el('div', 'tiny dim no-print');
    const retally = function () {
      const picks = E.traitBudget(CH);
      const more = picks.from.map(function (f) { return f.label + ' +' + f.n; }).join(', ');
      tally.textContent = 'Traits: ' + picks.used + ' of ' + picks.total + ' chosen'
        + (more ? ' (2, ' + more + ')' : '')
        + (picks.left < 0 ? ' — ' + (-picks.left) + ' over' : '');
      tally.style.color = picks.left < 0 ? 'var(--warn)' : '';
    };
    const rowFor = function (arr, i, host, placeholder) {
      const row = el('div', 'row');
      const inp = document.createElement('input');
      inp.type = 'text'; inp.value = arr[i]; inp.placeholder = placeholder;
      inp.style.flex = '1';
      inp.oninput = function () { arr[i] = inp.value; persist(); if (arr === CH.traits) retally(); };
      const x = el('button', 'btn sm no-print', '×');
      x.onclick = function () { arr.splice(i, 1); recompute(); };
      row.appendChild(inp); row.appendChild(x);
      host.appendChild(row);
    };
    CH.traits = CH.traits || [];
    CH.languages = E.cleanLanguages(CH);
    CH.traits.forEach(function (t, i) {
      const def = E.traitByName(t);
      if (!def) return rowFor(CH.traits, i, th, 'Trait');
      const item = el('div');
      const row = el('div', 'row');
      const name = el('div', '', def.name + ' (' + def.type.toLowerCase() + ')');
      name.style.cssText = 'flex:1;font-weight:600';
      const x = el('button', 'btn sm no-print', '×');
      x.onclick = function () { CH.traits.splice(i, 1); recompute(); };
      row.appendChild(name); row.appendChild(x);
      item.appendChild(row);
      item.appendChild(el('div', 'tiny dim', def.text));
      th.appendChild(item);
    });
    retally();
    th.appendChild(tally);
    /* With nothing chosen in the box, it says what the homeland gives. */
    const native = E.nativeLanguage(CH), home = E.homelandLanguage(CH);
    $('fNative').options[0].text = home ? home + ' (homeland)' : '— choose —';
    if (native) lh.appendChild(el('div', 'row', native + ' (native)'));
    const free = E.freeLanguages(CH);
    free.forEach(function (f) { lh.appendChild(el('div', 'row', f.name + ' (' + f.from + ')')); });
    const taken = [native].concat(free.map(function (f) { return f.name; }), CH.languages);
    CH.languages.forEach(function (l, i) {
      const row = el('div', 'row');
      let field;
      if (l && D.LANGUAGES.indexOf(l) < 0) {
        field = el('div', '', l);
      } else {
        field = document.createElement('select');
        field.appendChild(new Option('— choose a language —', ''));
        D.LANGUAGES.forEach(function (n) {
          if (n !== l && taken.indexOf(n) >= 0) return;
          field.appendChild(new Option(D.DEAD_LANGUAGES.indexOf(n) < 0 ? n : n + ' (no longer spoken)', n));
        });
        field.value = l;
        field.onchange = function () { CH.languages[i] = field.value; recompute(); };
      }
      field.style.flex = '1';
      const x = el('button', 'btn sm no-print', '×');
      x.onclick = function () { CH.languages.splice(i, 1); recompute(); };
      row.appendChild(field); row.appendChild(x);
      lh.appendChild(row);
    });
    E.classLanguages(CH).forEach(function (l) {
      lh.appendChild(el('div', 'row', l.name + ' (' + l.from + ')'));
    });
    const tongues = E.languageBudget(CH);
    const from = tongues.from.map(function (f) { return f.label + ' ' + f.n; }).join(', ');
    const count = el('div', 'tiny dim no-print', 'Extra languages: ' + tongues.used + ' of ' + tongues.total
      + ' chosen' + (from ? ' (' + from + ')' : ' (from INT above 11 or ranks in Linguistics)')
      + (tongues.left < 0 ? ' — ' + (-tongues.left) + ' over' : ''));
    if (tongues.left < 0) count.style.color = 'var(--warn)';
    lh.appendChild(count);
    const empty = $('traitEmpty');
    if (empty) empty.hidden = !!native || (free.length + CH.traits.length + CH.languages.length) > 0;
  }

  /* Every remaining stored number that had no box. Five of these — init, speed, BAB, CMB, CMD —
     were already read by the engine and simply unreachable from the page: the sheet would honour
     `babMisc` if something set it, and nothing ever could. */
  function openAdjustments() {
    modal('Manual adjustments', function (body) {
      const section = function (title, hint) {
        body.appendChild(el('h4', '', title));
        if (hint) body.appendChild(el('div', 'tiny dim', hint));
        const g = el('div', 'adjust-grid');
        body.appendChild(g);
        return g;
      };
      const numField = function (host, label, get, set, hint) {
        const f = el('div', 'field');
        f.appendChild(el('label', '', label));
        const i = document.createElement('input');
        i.type = 'number'; i.value = get();
        i.oninput = function () { set(i.value === '' ? 0 : Number(i.value)); recompute(); };
        f.appendChild(i);
        if (hint) f.appendChild(el('div', 'tiny dim', hint));
        host.appendChild(f);
      };

      const g1 = section('Modifiers the sheet adds in',
        'These are added to the computed total, so the number keeps tracking the rest of the sheet. To replace a total outright, click it on the card instead.');
      numField(g1, 'Initiative', function () { return CH.initMisc || 0; }, function (v) { CH.initMisc = v; });
      numField(g1, 'Speed (ft.)', function () { return CH.speedMisc || 0; }, function (v) { CH.speedMisc = v; });
      numField(g1, 'Base attack', function () { return CH.babMisc || 0; }, function (v) { CH.babMisc = v; });
      numField(g1, 'CMB', function () { return CH.cmbMisc || 0; }, function (v) { CH.cmbMisc = v; });
      numField(g1, 'CMD', function () { return CH.cmdMisc || 0; }, function (v) { CH.cmdMisc = v; });
      numField(g1, 'Max HP', function () { return CH.hp.misc || 0; }, function (v) { CH.hp.misc = v; });

      const g2 = section('Hit point state', 'Temporary hit points are lost first; nonlethal is tracked separately.');
      numField(g2, 'Temporary HP', function () { return CH.hp.temp || 0; }, function (v) { CH.hp.temp = v; });
      numField(g2, 'Nonlethal damage', function () { return CH.hp.nonlethal || 0; }, function (v) { CH.hp.nonlethal = v; });
      numField(g2, 'Favoured-class HP', function () { return CH.hp.favoredHp || 0; }, function (v) { CH.hp.favoredHp = v; });
      numField(g2, 'Favoured-class ranks', function () { return CH.favoredSkillRanks || 0; }, function (v) { CH.favoredSkillRanks = v; });

      const g3 = section('Ability score adjustments',
        'Base scores are on tab 1. The wheel bump is the campaign\'s +2 STR / +2 CON — editable, but it is a rule, not a preference.');
      [['str', 'STR'], ['dex', 'DEX'], ['con', 'CON'], ['int', 'INT'], ['wis', 'WIS'], ['cha', 'CHA']].forEach(function (a) {
        numField(g3, a[1] + ' wheel bump', function () { return CH.abilities.house[a[0]] || 0; },
          function (v) { CH.abilities.house[a[0]] = v; });
      });
      [['str', 'STR'], ['dex', 'DEX'], ['con', 'CON'], ['int', 'INT'], ['wis', 'WIS'], ['cha', 'CHA']].forEach(function (a) {
        numField(g3, a[1] + ' misc', function () { return CH.abilities.misc[a[0]] || 0; },
          function (v) { CH.abilities.misc[a[0]] = v; });
      });

      const on = Object.keys(CH.overrides || {});
      if (on.length) {
        body.appendChild(el('h4', '', 'Totals you have set by hand'));
        const list = el('div', '');
        on.forEach(function (k) {
          const def = E.OVERRIDABLE.find(function (o) { return o.key === k; }) || { label: k };
          const row = el('div', 'row');
          row.appendChild(el('span', '', def.label + ': ' + CH.overrides[k]
            + (DER.computed && DER.computed[k] !== undefined ? '  (computes ' + DER.computed[k] + ')' : '')));
          const x = el('button', 'btn sm', 'reset');
          x.onclick = function () { delete CH.overrides[k]; recompute(); openAdjustments(); };
          row.appendChild(x);
          list.appendChild(row);
        });
        body.appendChild(list);
      }
    });
  }

  function renderMagic() {
    /* Nobody buys magic: only the DM adds it. */
    $('btnAddMagic').hidden = !isDM();
    if (!isDM()) $('magicPicker').hidden = true;
    const tb = $('magicTable').querySelector('tbody');
    tb.innerHTML = '';
    const claimed = claimedRows().magic, canMove = isDM() && !!myData();
    const none = CH.magic.every(function (m, i) { return claimed[i]; });
    $('magicEmpty').hidden = !none;
    $('magicTable').hidden = none;
    CH.magic.forEach(function (m, i) {
      if (claimed[i]) return;
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === m.name; });
      const tr = el('tr');
      /* Name, slot and effect are all typeable. An imported magic item arrives with a name and a
         note written from the story; both are somebody's reading of it, and the DM's word beats
         both. A catalogue item keeps its definition for cost/weight but the name is still yours
         to rename. */
      const nameTd = el('td', '');
      const nameIn = document.createElement('input');
      nameIn.type = 'text'; nameIn.value = m.name; nameIn.className = 'cell-input';
      nameIn.oninput = function () { CH.magic[i].name = nameIn.value; persist(); };
      nameIn.onchange = function () { recompute(); };
      nameTd.appendChild(nameIn);
      if (m.seized) nameTd.appendChild(recoverButton(m));
      tr.appendChild(nameTd);

      const slotTd = el('td', 'tiny dim');
      const slotIn = document.createElement('input');
      slotIn.type = 'text'; slotIn.className = 'cell-input';
      slotIn.value = m.slot || (def && def.slot) || '';
      slotIn.placeholder = '—';
      slotIn.oninput = function () { CH.magic[i].slot = slotIn.value; persist(); };
      slotTd.appendChild(slotIn); tr.appendChild(slotTd);
      tr.appendChild(el('td', 'num', def ? def.c : '—'));
      tr.appendChild(el('td', 'num', def ? def.w : '—'));
      /* An item picked from the catalogue has a def with a game effect. One carried in from a
         Two Snakes import has no def and never will — nobody has cast detect magic on it — so
         the Effect column shows what the story established, held on the row as `note`. Before
         2026-09-10 this cell rendered '' for those rows, which made an imported magic item look
         like it did nothing at all. */
      /* The cell shows the first few lines; the whole text opens in a pop-up. */
      const effTd = el('td', 'tiny dim');
      const peek = el('button', 'note-peek');
      peek.type = 'button'; peek.title = 'Read or edit the whole effect';
      const show = function () {
        const text = m.note || (def ? def.desc : '');
        peek.textContent = text || 'What does it do?';
        peek.classList.toggle('empty', !text);
      };
      show();
      peek.onclick = function () { openEffect(m, def, show); };
      effTd.appendChild(peek); tr.appendChild(effTd);
      const act = el('td', 'no-print');
      const x = el('button', 'btn sm', '×');
      x.onclick = function () { CH.magic.splice(i, 1); recompute(); };
      act.appendChild(x);
      if (canMove) act.appendChild(moveButton('magic', m));
      tr.appendChild(act);
      tb.appendChild(tr);
    });
  }

  /* A magic item's whole effect, in a box that grows to fit it. */
  function openEffect(m, def, changed) {
    const box = el('textarea', 'notes note-full');
    box.value = m.note || (def ? def.desc : '');
    box.placeholder = def ? def.desc : 'What does it do?';
    box.setAttribute('aria-label', 'Effect');
    const fit = function () {
      box.style.height = 'auto';
      box.style.height = (box.scrollHeight + 2) + 'px';
    };
    box.oninput = function () { m.note = box.value; persist(); changed(); fit(); };
    modal(m.name || 'Magic item', function (body) { body.appendChild(box); });
    fit();                              /* only measurable once it is on the page */
  }

  /* ---------------------------------------------------------------- hidden items
     Magic the players have to figure out. It lives on the server and never in CH (see server.js),
     and what arrives here is already cut down to what this viewer may see. */
  let MYST = { id: null, data: null };

  function isDM() { return S.remote.role === 'dm'; }
  function copyOf(x) { return JSON.parse(JSON.stringify(x)); }

  /* `again` asks once more for the character already shown, keeping it on screen meanwhile. */
  function loadMysteries(again) {
    if (!CH || !S.remote.role) return;
    const id = CH.id;
    if (!again && MYST.id === id) return;
    if (MYST.id !== id) MYST = { id: id, data: null };
    S.loadItems(id).then(function (j) {
      if (CH.id !== id || JSON.stringify(j) === JSON.stringify(MYST.data)) return;
      MYST = { id: id, data: j };
      renderHeld();
    }).catch(function () { /* offline: what is on screen stays */ });
  }

  function saveMysteries(id, items, rev) {
    return S.saveItems(id, items, rev).then(function (j) {
      if ((j.status === 200 || j.status === 409) && CH.id === id) {
        MYST = { id: id, data: { status: 200, items: j.items, rev: j.rev } };
        renderHeld();
      }
      if (j.status !== 200) {
        toast(j.status === 409 ? 'These items had changed elsewhere and were reloaded. Try again.'
          : (j.error || 'Could not save the items.'), 'warn', 7000);
      }
      return j.status === 200;
    }).catch(function () {
      toast('Could not reach the server, so nothing was changed.', 'warn', 7000);
      return false;
    });
  }

  function changeMysteries(change) {
    const items = copyOf(MYST.data.items);
    change(items);
    saveMysteries(CH.id, items, MYST.data.rev);
  }

  function myData() { return CH && MYST.id === CH.id && MYST.data && MYST.data.status === 200 ? MYST.data : null; }
  function claimedRows() { const d = myData(); return E.claimedRows(CH, d ? d.items : []); }

  /* Everything that depends on what the card holds. */
  function renderHeld() {
    const f = captureFocus();
    renderWeapons(); renderMysteries(); renderMagic(); renderGear();
    restoreFocus(f);
  }

  /* The DM's button on a weapon, magic item or gear row. */
  function moveButton(list, row) {
    const b = el('button', 'btn sm no-print', 'Undiscovered');
    b.title = list === 'weapons'
      ? 'Add to Items with undiscovered effects (the weapon stays here for its attack line)'
      : 'Move to Items with undiscovered effects';
    b.onclick = function () { moveToUndiscovered(list, row); };
    return b;
  }

  function moveToUndiscovered(list, row) {
    if (!myData()) return;
    const it = { name: String(row.name || '').trim() || 'Unnamed item', look: '', truth: '', visible: true,
      from: { list: list, name: row.name || '', note: row.note || '' }, clues: [] };
    const effect = function (text) { it.clues.push({ dc: '', text: text, shown: false }); };
    if (list === 'magic') {
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === row.name; });
      const parts = E.splitEffects(row.note || (def ? def.desc : ''));
      parts.effects.forEach(effect);
      it.truth = parts.aside;
    } else {
      it.look = row.note || '';
      if (list === 'weapons' && row.enh) effect('+' + row.enh + ' enhancement bonus');
    }
    const id = CH.id, items = copyOf(MYST.data.items);
    items.push(it);
    saveMysteries(id, items, MYST.data.rev).then(function (saved) {
      if (saved) {
        toast('"' + it.name + '" is now under Items with undiscovered effects.'
          + (CH.unsaved ? ' Press Save so the item itself is on their character.' : ''), 'info', 5000);
      }
    });
  }

  function renderMysteries() {
    const card = $('mysteryCard'), body = $('mysteryBody');
    const dm = isDM();
    body.innerHTML = '';
    $('btnAddMystery').hidden = true;
    if (!S.remote.role) { card.hidden = true; return; }
    loadMysteries(false);
    const d = MYST.id === CH.id ? MYST.data : null;
    if (!d || d.status !== 200) {
      card.hidden = !(dm && d && d.status === 404);
      if (!card.hidden) {
        body.appendChild(el('div', 'emptystate no-print', 'Press Save first; then you can add items here.'));
      }
      return;
    }
    const items = d.items || [];
    card.hidden = !dm && !items.length;
    $('btnAddMystery').hidden = !dm;
    /* the DM's working notes never print */
    card.classList.toggle('no-print', !items.some(function (it) { return !dm || it.visible; }));
    if (!items.length) body.appendChild(el('div', 'emptystate no-print', 'No items with undiscovered effects.'));

    const button = function (label, fn) {
      const b = el('button', 'btn sm no-print', label); b.onclick = fn; return b;
    };
    items.forEach(function (it, i) {
      const box = el('div', 'entry' + (dm && !it.visible ? ' no-print' : ''));
      const head = el('div', 'e-head');
      head.appendChild(el('span', 'e-name', it.name));
      if (dm) {
        head.appendChild(el('span', ' no-print badge ' + (it.visible ? 'ok' : 'warn'),
          it.visible ? 'on their sheet' : 'hidden from player'));
        /* A moved item is one they are carrying: it can go back, but not be hidden. */
        if (!it.from) {
          const show = button(it.visible ? 'Hide' : 'Show to player', function () {
            changeMysteries(function (list) { list[i].visible = !list[i].visible; });
          });
          show.classList.add('e-x');
          head.appendChild(show);
        }
        const edit = button('Edit', function () { editMystery(i); });
        if (it.from) edit.classList.add('e-x');
        head.appendChild(edit);
        const drop = function () { changeMysteries(function (list) { list.splice(i, 1); }); };
        if (it.from) {
          head.appendChild(button('Put back', function () {
            if (!it.clues.length && !it.truth) { drop(); return; }
            confirmModal('Put it back?', '"' + it.name + '" goes back to their ordinary list. The effects '
              + 'listed here, and your notes, will be deleted.', drop, 'Put back');
          }));
        } else {
          head.appendChild(button('×', function () {
            confirmModal('Delete this item?', '"' + it.name + '", its effects and its truth will be gone.', drop);
          }));
        }
      }
      box.appendChild(head);
      if (it.look) box.appendChild(el('div', 'e-body myst-text', it.look));

      if (dm) {
        it.clues.forEach(function (cl, n) {
          const row = el('label', 'myst-clue' + (cl.shown ? '' : ' no-print'));
          const tick = document.createElement('input');
          tick.type = 'checkbox'; tick.className = 'no-print'; tick.checked = cl.shown;
          tick.onchange = function () {
            changeMysteries(function (list) {
              list[i].clues[n].shown = tick.checked;
              /* a checked effect must reach their sheet */
              if (tick.checked) list[i].visible = true;
            });
          };
          row.appendChild(tick);
          row.appendChild(el('span', 'myst-dc no-print', cl.dc ? 'Perception ' + cl.dc : 'No roll'));
          row.appendChild(el('span', 'myst-text', cl.text));
          box.appendChild(row);
        });
        if (!it.clues.length) box.appendChild(el('div', 'tiny dim no-print', 'No effects listed yet. Press Edit to add them.'));
        if (it.truth) box.appendChild(el('div', 'myst-truth myst-text no-print', 'Only you: ' + it.truth));
      } else if (it.clues.length) {
        box.appendChild(el('div', 'tiny dim', 'What you have discovered'));
        it.clues.forEach(function (cl) { box.appendChild(el('div', 'myst-clue myst-text', cl.text)); });
      }
      body.appendChild(box);
    });
  }

  /* index null = a new item. */
  function editMystery(index) {
    const id = CH.id;
    const blank = function (dc) { return { dc: dc, text: '', shown: false }; };
    const it = index === null
      ? { name: '', look: '', truth: '', visible: false, clues: [blank(15), blank(20), blank(25)] }
      : copyOf(MYST.data.items[index]);
    const field = function (label, value, rows, set) {
      const f = el('div', 'field');
      f.appendChild(el('label', '', label));
      const inp = document.createElement(rows ? 'textarea' : 'input');
      if (rows) inp.rows = rows; else inp.type = 'text';
      inp.value = value; inp.oninput = function () { set(inp.value); };
      f.appendChild(inp);
      return f;
    };
    modal(index === null ? 'New item with undiscovered effects' : 'Edit item', function (body) {
      body.appendChild(field('What the player calls it', it.name, 0, function (v) { it.name = v; }));
      body.appendChild(field('What they can see', it.look, 3, function (v) { it.look = v; }));
      body.appendChild(el('div', 'tiny dim', 'Effects. Each stays off their sheet until you check it. The number is the Perception roll that finds it; leave it empty for one found through use.'));
      const rows = el('div');
      const draw = function () {
        rows.innerHTML = '';
        it.clues.forEach(function (cl, n) {
          const row = el('div', 'myst-edit');
          const dc = document.createElement('input');
          dc.type = 'number'; dc.min = 1; dc.value = cl.dc; dc.setAttribute('aria-label', 'Perception number');
          dc.oninput = function () { cl.dc = dc.value; };
          const tx = document.createElement('textarea');
          tx.rows = 2; tx.value = cl.text; tx.setAttribute('aria-label', 'Effect');
          tx.oninput = function () { cl.text = tx.value; };
          const x = el('button', 'btn sm', '×');
          x.onclick = function () { it.clues.splice(n, 1); draw(); };
          row.appendChild(dc); row.appendChild(tx); row.appendChild(x);
          rows.appendChild(row);
        });
      };
      draw();
      body.appendChild(rows);
      const add = el('button', 'btn sm', '+ Add effect');
      add.onclick = function () { it.clues.push(blank('')); draw(); };
      body.appendChild(add);
      body.appendChild(field('The truth (only you ever see this)', it.truth, 5, function (v) { it.truth = v; }));
    }, [
      { label: 'Cancel', fn: function (close) { close(); } },
      { label: 'Save', primary: true, fn: function (close) {
        if (!it.name.trim()) { toast('Give the item a name first.', 'warn', 4000); return; }
        it.clues = it.clues.filter(function (cl) { return cl.text.trim(); });
        /* Put it into the newest list, so a change made meanwhile is not undone. */
        S.loadItems(id).then(function (j) {
          if (j.status !== 200) throw new Error();
          const list = j.items;
          const at = it.id ? list.map(function (x) { return x.id; }).indexOf(it.id) : -1;
          if (at < 0) list.push(it);
          else {
            it.visible = list[at].visible;
            it.clues.forEach(function (cl) {
              const now = list[at].clues.filter(function (x) { return x.id === cl.id; })[0];
              if (now) cl.shown = now.shown;
            });
            list[at] = it;
          }
          return saveMysteries(id, list, j.rev).then(function (saved) { if (saved) close(); });
        }).catch(function () { toast('Could not reach the server, so nothing was saved.', 'warn', 7000); });
      } }
    ]);
    /* a stray click beside the box must not throw away what has been typed */
    $('modalHost').lastChild.onclick = null;
  }

  /* Seized gear counts for nothing until the character gets it back. */
  function recoverButton(thing) {
    const b = el('button', 'btn sm no-print', 'Got it back');
    b.title = 'Count its weight and value again';
    b.onclick = function () {
      delete thing.seized;
      if (thing.name) thing.name = thing.name.replace(/ \(seized\)$/, '');
      recompute();
    };
    return b;
  }

  function renderGear() {
    const tb = $('gearTable').querySelector('tbody');
    tb.innerHTML = '';
    const seizedCount = (CH.items || []).filter(function (i) { return i.seized; }).length
      + (CH.weapons || []).filter(function (w) { return w.seized; }).length
      + (CH.magic || []).filter(function (m) { return m.seized; }).length;
    let banner = $('seizedBanner');
    if (seizedCount) {
      if (!banner) {
        banner = el('div', 'wmsg warn');
        banner.id = 'seizedBanner';
        banner.style.marginBottom = '10px';
        $('gearTable').parentNode.parentNode.insertBefore(banner, $('gearTable').parentNode);
      }
      banner.innerHTML = '';
      banner.appendChild(el('span', 'wtag', 'Seized'));
      banner.appendChild(el('span', '', seizedCount + ' item(s) came from the pregame and were '
        + 'taken when this character was captured. They are listed so the gear that mattered is '
        + 'not forgotten, but they add no weight or value until you press "Got it back".'));
    } else if (banner) { banner.remove(); }
    const claimed = claimedRows().items, canMove = isDM() && !!myData();
    const none = CH.items.every(function (it, i) { return claimed[i]; });
    $('gearEmpty').hidden = !none;
    $('gearTable').hidden = none;
    CH.items.forEach(function (it, i) {
      if (claimed[i]) return;
      const tr = el('tr');
      const nmTd = el('td');
      const nm = document.createElement('input');
      nm.type = 'text'; nm.value = it.name; nm.dataset.fk = 'it:' + i + ':name';
      nm.oninput = function () { CH.items[i].name = nm.value; persist(); };
      nmTd.appendChild(nm);
      if (it.seized) nmTd.appendChild(recoverButton(it));
      tr.appendChild(nmTd);

      [['qty', 1], ['w', 0], ['c', 0]].forEach(function (f) {
        const td = el('td', 'num');
        const inp = document.createElement('input');
        inp.type = 'number'; inp.step = '0.01'; inp.value = it[f[0]] === undefined ? f[1] : it[f[0]];
        inp.dataset.fk = 'it:' + i + ':' + f[0];
        inp.oninput = function () { CH.items[i][f[0]] = Number(inp.value) || 0; recompute(); };
        td.appendChild(inp); tr.appendChild(td);
      });

      tr.appendChild(el('td', 'num', Math.round((Number(it.w) || 0) * (Number(it.qty) || 1) * 100) / 100));

      const noteTd = el('td');
      const note = document.createElement('input');
      note.type = 'text'; note.value = it.note || ''; note.dataset.fk = 'it:' + i + ':note';
      note.oninput = function () { CH.items[i].note = note.value; persist(); };
      noteTd.appendChild(note); tr.appendChild(noteTd);

      const act = el('td', 'no-print');
      const x = el('button', 'btn sm', '×');
      x.onclick = function () { CH.items.splice(i, 1); recompute(); };
      act.appendChild(x);
      if (canMove) act.appendChild(moveButton('items', it));
      tr.appendChild(act);
      tb.appendChild(tr);
    });
  }

  function renderProvenance() {
    const card = $('provenanceCard'), body = $('provenanceBody');
    card.hidden = !CH.twoSnakes;
    if (!CH.twoSnakes) return;
    const t = CH.twoSnakes;
    body.innerHTML = '';
    const p = t.pregameStats || {};
    const line = ['str', 'dex', 'con', 'int', 'wis', 'cha']
      .filter(function (k) { return p[k] !== undefined; })
      .map(function (k) { return k.toUpperCase() + ' ' + p[k]; }).join('  ');
    const box = el('div', 'entry');
    box.appendChild(el('div', 'e-name', 'Imported from the Two Snakes pregame'
      + (t.pregameClass ? ' — played as a ' + t.pregameClass : '')));
    box.appendChild(el('div', 'e-body',
      'These are the numbers the pregame app carried. They were characterization, not a PF1E '
      + 'stat block, and are shown for reference only — the build above is a fresh, legal one, '
      + 'per §2 of the Riddle of Steel ("rebuild to PF1E-legal, keeping identity and named gear").'));
    if (line) box.appendChild(el('div', 'mono tiny', 'Pregame abilities: ' + line
      + (p.luck !== undefined ? '   LUCK ' + p.luck : '')));
    if (t.pregameSheet) {
      const s = t.pregameSheet;
      box.appendChild(el('div', 'mono tiny', 'Pregame sheet: HP ' + s.hp + ' · AC ' + s.ac
        + ' · BAB ' + s.bab + ' · Fort ' + s.fort + ' · Ref ' + s.ref + ' · Will ' + s.will));
    }
    if (t.skillHints && t.skillHints.length) {
      box.appendChild(el('div', 'tiny dim', 'Known for: ' + t.skillHints.join(', ')));
    }
    if (t.unmatchedSkills && t.unmatchedSkills.length) {
      box.appendChild(el('div', 'tiny dim', 'No PF1E equivalent: ' + t.unmatchedSkills.join(', ')));
    }
    box.appendChild(el('div', 'tiny dim', 'Imported ' + new Date(t.importedAt).toLocaleString()));
    body.appendChild(box);
  }

  /* ================================================================ pickers */
  function buildPicker(hostId, items, onPick, opts) {
    const host = $(hostId);
    host.hidden = false;
    host.innerHTML = '';
    const wrap = el('div', 'picker');
    const inp = document.createElement('input');
    inp.className = 'picker-input';
    inp.placeholder = (opts && opts.placeholder) || 'Type to search…';
    inp.style.cssText = 'width:100%;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:7px 10px';
    wrap.appendChild(inp);
    const list = el('div', 'picker-list' + (opts && opts.listClass ? ' ' + opts.listClass : ''));
    if (opts && opts.controls) wrap.appendChild(opts.controls(function () { draw(); }));
    wrap.appendChild(list);
    host.appendChild(wrap);

    function draw() {
      const q = inp.value.toLowerCase().trim();
      list.innerHTML = '';
      const hits = items.filter(function (it) {
        return (!q || it.search.indexOf(q) >= 0) && (!(opts && opts.filter) || opts.filter(it));
      });
      if (!hits.length) { list.appendChild(el('div', 'picker-item dim', 'Nothing matches.')); return; }
      hits.forEach(function (it) {
        const row = el('div', 'picker-item' + (it.blocked ? ' blocked' : '') + (it.locked ? ' locked' : '')
          + (it.faded ? ' faded' : ''));
        row.appendChild(el('div', 'pi-name', it.label));
        if (it.meta) row.appendChild(el('div', 'pi-meta', it.meta));
        if (it.desc) row.appendChild(el('div', 'pi-desc', it.desc));
        if (opts && opts.extra) opts.extra(row, it);
        if (it.locked) row.setAttribute('aria-disabled', 'true');
        else row.onclick = function () { host.hidden = true; onPick(it.value); };
        list.appendChild(row);
      });
    }
    inp.oninput = draw;
    inp.onkeydown = function (e) { if (e.key === 'Escape') host.hidden = true; };
    draw();
    inp.focus();
  }

  function toggleWeaponPicker() {
    const host = $('weaponPicker');
    if (!host.hidden) { host.hidden = true; return; }
    const items = D.WEAPONS.map(function (w) {
      return {
        value: w.name, search: (w.name + ' ' + w.cat + ' ' + w.t).toLowerCase(),
        label: w.name,
        meta: w.cat + ' · ' + w.hand + ' · ' + w.dmg + ' · ' + (w.cr === 20 ? '20' : w.cr + '-20') + '/x' + w.cm
          + ' · ' + w.t + (w.rng ? ' · ' + w.rng + ' ft.' : '') + ' · ' + w.w + ' lb. · ' + w.c + ' gp',
        desc: (w.sp || []).join(', ')
      };
    });
    buildPicker('weaponPicker', items, function (name) {
      const def = D.WEAPON_BY_NAME[name];
      CH.weapons.push({
        name: name, enh: 0, mw: false, equipped: CH.weapons.length === 0,
        hands: def.hand === 'two' ? 'two' : 'one', qty: 1, note: ''
      });
      recompute();
    }, { placeholder: 'Search 73 weapons…' });
  }

  function toggleFeatPicker() {
    const host = $('featPicker');
    if (!host.hidden) { host.hidden = true; return; }
    const items = D.FEATS.map(function (f) {
      const all = E.featPrereqProblems(CH, DER, { name: f.name, choice: '' });
      const problems = all.filter(function (p) { return p.indexOf('check by hand') < 0; });
      const hand = all.filter(function (p) { return p.indexOf('check by hand') === 0; });
      const taken = !f.multi && !f.stacks && (CH.feats || []).some(function (x) { return x.name === f.name; });
      const why = E.featBlock(CH, DER, f.name);
      return {
        value: f.name, search: (f.name + ' ' + f.type + ' ' + f.src + ' ' + f.benefit).toLowerCase(),
        label: f.name, blocked: problems.length > 0, taken: taken, locked: !!why && !isDM(),
        meta: f.src + ' · ' + f.type + (taken ? ' · already taken' : '')
          + (problems.length ? ' · ' + problems[0] : hand.length ? ' · ? ' + hand[0] : '')
          + (why && isDM() ? ' · DM may add it anyway' : ''),
        byHand: !problems.length && hand.length > 0,
        desc: f.benefit
      };
    }).sort(function (a, b) { return (a.blocked === b.blocked) ? 0 : (a.blocked ? 1 : -1); });
    const qualifies = function (it) { return !it.blocked && !it.taken; };
    const many = items.filter(qualifies).length;
    const unsure = items.filter(function (it) { return qualifies(it) && it.byHand; }).length;
    buildPicker('featPicker', items, function (name) {
      /* the sheet may have changed while the list was open */
      const why = !isDM() && E.featBlock(CH, DER, name);
      if (why) { toast(name + ': ' + why, 'warn', 4000); return; }
      CH.feats.push({ name: name, choice: '' });
      recompute();
    }, {
      placeholder: 'Search ' + D.FEATS.length + ' feats…', listClass: 'feat-list',
      controls: function (redraw) {
        const row = el('div', 'picker-controls');
        const lab = el('label', '');
        const box = document.createElement('input');
        box.type = 'checkbox'; box.checked = featQualifiedOnly;
        box.onchange = function () { featQualifiedOnly = box.checked; redraw(); };
        lab.appendChild(box);
        lab.appendChild(el('span', '', 'Only feats I qualify for (' + many + (unsure ? ', ' + unsure + ' marked ? to check by hand' : '') + ')'));
        row.appendChild(lab);
        const close = el('button', 'btn sm', 'Close');
        close.type = 'button';
        close.onclick = function () { host.hidden = true; };
        row.appendChild(close);
        return row;
      },
      filter: function (it) { return !featQualifiedOnly || qualifies(it); },
      extra: function (row, it) { featMore(row, 'pick', it.value, true); }
    });
  }

  function toggleTraitPicker() {
    const host = $('traitPicker');
    if (!host.hidden) { host.hidden = true; return; }
    const held = (CH.traits || []).map(E.traitByName).filter(Boolean);
    const items = (D.TRAITS || []).filter(function (t) { return held.indexOf(t) < 0; }).map(function (t) {
      const same = held.filter(function (h) { return h.type === t.type; })[0];
      return {
        locked: !!same && !isDM(),
        value: t.name, search: (t.name + ' ' + t.type + ' ' + t.text).toLowerCase(), label: t.name,
        meta: t.type + (t.from ? ' · raised in ' + t.from : '')
          + (same ? ' · you already have a ' + t.type.toLowerCase() + ' trait (' + same.name + ')' : ''),
        desc: t.text, _taken: same ? 1 : 0
      };
    }).sort(function (a, b) { return a._taken - b._taken; });
    buildPicker('traitPicker', items, function (name) {
      if (traitsFull()) return;                 /* a custom row may have filled it while open */
      const why = !isDM() && E.traitBlock(CH, name);
      if (why) { toast(why, 'warn', 4000); return; }
      CH.traits = CH.traits || [];
      CH.traits.push(name);
      recompute();
    }, { placeholder: 'Search ' + items.length + ' traits — usually two, from different lists…' });
  }

  function toggleSpellPicker() {
    const host = $('spellPicker');
    if (!host.hidden) { host.hidden = true; return; }
    const casting = DER.casting || [];
    const keys = casting.map(function (c) { return c.listKey; });
    /* A spell this character cannot cast is listed with the reason and cannot be chosen (owner). */
    const prep = E.preparation(CH, casting);
    const items = D.SPELLS.filter(function (s) {
      return keys.some(function (k) { return s.lv[k] !== undefined; });
    }).map(function (s) {
      const a = E.spellAccess(CH, casting, s);
      /* for a whole-list class a pick fills a slot, so it needs an open one */
      let why = a.why;
      if (a.ok && E.slotOnly(casting, s) && !E.openSlot(prep, s)) {
        why = 'no open ' + (a.level ? ordinal(a.level) + '-level' : 'orison') + ' slot';
      }
      const banned = E.isBanned(s.name);
      /* a bloodline spell is not picked again, unless another class could hold it */
      const has = function (c) { return c.bonusSpells.some(function (b) { return b.name === s.name; }); };
      const free = casting.some(has) && !casting.some(function (c) { return !has(c) && s.lv[c.listKey] !== undefined; });
      if (free) why = 'already known free from your ' + casting.filter(has)[0].cls + ' levels';
      if (spellLocked(s.name)) why = 'not allowed for players in this adventure';
      return {
        value: s.name, search: (s.name + ' ' + s.school + ' ' + s.desc).toLowerCase(),
        label: s.name, locked: !!why, faded: banned,
        meta: 'level ' + a.level + ' · ' + s.school + ' · ' + s.ct + ' · ' + s.rng + ' · ' + s.dur
          + (why ? ' · ' + why : (banned ? ' · not for players' : '')),
        desc: s.desc, _lv: a.level
      };
    }).sort(function (a, b) { return (a.locked - b.locked) || a._lv - b._lv || a.label.localeCompare(b.label); });
    const open = items.filter(function (x) { return !x.locked; }).length;
    buildPicker('spellPicker', items, function (name) {
      const sp = D.SPELL_BY_NAME[name];
      if (E.slotOnly(casting, sp)) {
        const slot = E.openSlot(prep, sp);
        if (slot) E.prepare(CH, slot.key, name);
      } else {
        if (!CH.spells.known) CH.spells.known = [];
        CH.spells.known.push(name);
      }
      recompute();
    }, { placeholder: 'Search your class spell lists — ' + open + ' you can choose now…' });
  }

  function toggleMagicPicker() {
    const host = $('magicPicker');
    if (!host.hidden) { host.hidden = true; return; }
    const items = D.MAGIC_ITEMS.map(function (m) {
      return {
        value: m.name, search: (m.name + ' ' + m.slot + ' ' + m.desc).toLowerCase(),
        label: m.name, meta: m.slot + ' · ' + m.c + ' gp · ' + m.w + ' lb.', desc: m.desc
      };
    });
    buildPicker('magicPicker', items, function (name) {
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === name; });
      CH.magic.push({ name: name, slot: def.slot, note: '' });
      recompute();
    }, { placeholder: 'Search magic items…' });
  }

  function toggleGearPicker() {
    const host = $('gearPicker');
    if (!host.hidden) { host.hidden = true; return; }
    const items = D.GEAR.map(function (g) {
      return { value: g.name, search: g.name.toLowerCase(), label: g.name, meta: g.c + ' gp · ' + g.w + ' lb.' };
    });
    buildPicker('gearPicker', items, function (name) {
      const def = D.GEAR.find(function (x) { return x.name === name; });
      CH.items.push({ name: name, qty: 1, w: def.w, c: def.c, note: '' });
      recompute();
    }, { placeholder: 'Search adventuring gear…' });
  }

  /* Replaces every build previously imported from this same Two Snakes record, reusing the
     first one's id so the stored file is overwritten instead of multiplied. */
  function adoptImport(rec, existing) {
    existing = existing || [];
    const ch = IMP.toCharacter(rec);
    let replaced = 0;

    if (existing.length) {
      ch.id = existing[0].id;                 /* overwrite the file already on record */
      /* The game records no languages, so a re-import must not wipe the ones chosen here. */
      ch.nativeLanguage = existing[0].nativeLanguage || '';
      ch.languages = (existing[0].languages || []).slice();
      existing.slice(1).forEach(function (c) { S.remove(c.id); replaced++; });
      replaced++;
    }

    CH = ch; CH.unsaved = true; S.saveLocalOnly(CH); S.setLast(CH.id);
    S.pruneHusks(CH.id);                      /* the blank sheet that was open before the import */
    document.querySelectorAll('.modal-back').forEach(function (n) { n.remove(); });
    render();
    renderSync();       /* renderAll does not touch the badge; without this it reads stale */
    renderPicker();
    toast((replaced ? 'Replaced your existing ' + (CH.name || 'character') + ' build'
                    : 'Imported ' + (CH.name || 'character'))
      + '. ' + IMP.describeImport(CH) + 'Press Save to keep it.', 'info', 11000);
  }

  function confirmReimport(rec, existing, higher, incomingLevel) {
    const lv = E.totalLevel(higher);
    modal('Replace a level ' + lv + ' ' + rec.name + '?', function (body) {
      body.appendChild(el('p', '',
        'The ' + rec.name + ' already on file is level ' + lv + ' — '
        + (higher.levels || []).map(function (l) { return l.cls + ' ' + l.n; }).join(' / ')
        + (higher.feats && higher.feats.length ? ', ' + higher.feats.length + ' feat(s)' : '')
        + '. A fresh import arrives at level ' + incomingLevel
        + ', so replacing it throws away that levelling. The pregame record cannot give it back.'));
      body.appendChild(el('p', 'tiny',
        'If you only meant to get back to that character, cancel and pick it from the '
        + 'character list in the top bar instead.'));
    }, [
      { label: 'Cancel', fn: function (close) { close(); } },
      {
        label: 'Replace it', primary: true, fn: function (close) {
          close(); adoptImport(rec, existing);
        }
      }
    ]);
  }

  /* ================================================================ modals */
  function modal(title, buildBody, buttons) {
    const back = el('div', 'modal-back');
    const m = el('div', 'modal');
    const head = el('div', 'modal-head');
    head.appendChild(el('h3', '', title));
    const xb = el('button', 'btn sm', '×');
    xb.onclick = close;
    head.appendChild(xb);
    m.appendChild(head);
    const body = el('div', 'modal-body');
    buildBody(body, close);
    m.appendChild(body);
    const foot = el('div', 'modal-foot');
    (buttons || [{ label: 'Close', primary: true, fn: close }]).forEach(function (b) {
      const btn = el('button', 'btn' + (b.primary ? ' primary' : ''), b.label);
      btn.onclick = function () { b.fn(close); };
      foot.appendChild(btn);
    });
    m.appendChild(foot);
    back.appendChild(m);
    back.onclick = function (e) { if (e.target === back) close(); };
    document.addEventListener('keydown', onKey);
    $('modalHost').appendChild(back);
    function close() {
      document.removeEventListener('keydown', onKey);
      if (back.parentNode) back.parentNode.removeChild(back);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    return close;
  }

  function confirmModal(title, text, onYes, yes) {
    modal(title, function (body) { body.appendChild(el('p', '', text)); }, [
      { label: 'Cancel', fn: function (close) { close(); } },
      { label: yes || 'Delete', primary: true, fn: function (close) { close(); onYes(); } }
    ]);
  }

  function openLevels() {
    modal('Classes & Levels', function (body, close) {
      const info = el('p', 'tiny',
        'The Riddle of Steel starts at 3rd (a fully realised 1st, then levelled) and ends at 7th. '
        + 'Multiclassing is free — add as many class rows as you like.');
      body.appendChild(info);

      const listHost = el('div');
      body.appendChild(listHost);

      function draw() {
        listHost.innerHTML = '';
        CH.levels.forEach(function (l, i) {
          const row = el('div', 'row');
          row.style.marginBottom = '6px';
          const sel = document.createElement('select');
          sel.style.cssText = 'flex:1;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:5px 8px';
          D.CLASSES.forEach(function (c) {
            const o = new Option(c.name + '  (' + c.src + ', d' + c.hd + ')', c.name);
            sel.appendChild(o);
          });
          sel.value = l.cls;
          sel.onchange = function () { CH.history = []; E.changeClass(CH, i, sel.value); recompute(); draw(); };
          const num = document.createElement('input');
          num.type = 'number'; num.min = 1; num.max = 20; num.value = l.n;
          num.style.cssText = 'width:70px;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:5px 8px;text-align:right';
          /* 'change', not 'input': typing over the number passes through empty, which would
             drop every level of this class, and its hit point rolls with them. */
          num.onchange = function () { CH.history = []; CH.levels[i].n = Number(num.value) || 0; recompute(); draw(); };
          const x = el('button', 'btn sm', '×');
          x.onclick = function () { CH.history = []; CH.levels.splice(i, 1); recompute(); draw(); };
          row.appendChild(sel); row.appendChild(num); row.appendChild(x);
          listHost.appendChild(row);
        });
        if (!CH.levels.length) listHost.appendChild(el('div', 'emptystate', 'No class levels yet.'));
        if (drawHpLater) drawHpLater();
      }
      let drawHpLater = null;
      draw();

      const add = el('button', 'btn', '+ Add a class');
      add.onclick = function () {
        const taken = CH.levels.map(function (l) { return l.cls; });
        const next = D.CLASSES.filter(function (c) { return taken.indexOf(c.name) < 0; })[0];
        if (!next) return;
        CH.history = []; CH.levels.push({ cls: next.name, n: 1 }); recompute(); draw();
      };
      body.appendChild(add);

      body.appendChild(el('hr', 'hr'));
      const hpHead = el('div', 'row');
      hpHead.appendChild(el('strong', '', 'Hit points per level'));
      body.appendChild(hpHead);
      const hpNote = el('p', 'tiny',
        'Level 1 takes the full hit die. Leave a level blank to use the Pathfinder average '
        + '(half the die, rounded up), or type the die you actually rolled.');
      body.appendChild(hpNote);

      const hpHost = el('div', 'row');
      body.appendChild(hpHost);
      function drawHp() {
      hpHost.innerHTML = '';
      E.levelSequence(CH).forEach(function (cls, i) {
        const c = D.CLASS_BY_NAME[cls];
        const f = el('div', 'field');
        f.style.maxWidth = '86px';
        f.appendChild(el('label', '', (i + 1) + '. ' + cls.slice(0, 4) + ' d' + (c ? c.hd : 8)));
        const inp = document.createElement('input');
        inp.type = 'number';
        if (i === 0 && CH.hp.maxFirst) { inp.value = c ? c.hd : 8; inp.disabled = true; inp.title = 'Max at 1st level'; }
        else { const r = CH.track[i].hp; inp.value = r === undefined || r === null ? '' : r; }
        inp.oninput = function () { CH.track[i].hp = inp.value === '' ? undefined : Number(inp.value); recompute(); };
        f.appendChild(inp);
        hpHost.appendChild(f);
      });
      }
      drawHp();
      drawHpLater = drawHp;

      const favRow = el('div', 'row');
      favRow.style.marginTop = '10px';
      const fh = el('div', 'field'); fh.style.maxWidth = '150px';
      fh.appendChild(el('label', '', 'Favored class HP'));
      const fhi = document.createElement('input'); fhi.type = 'number'; fhi.value = CH.hp.favoredHp || 0;
      fhi.oninput = function () { CH.hp.favoredHp = Number(fhi.value) || 0; recompute(); };
      fh.appendChild(fhi); favRow.appendChild(fh);
      const fs = el('div', 'field'); fs.style.maxWidth = '170px';
      fs.appendChild(el('label', '', 'Favored class skill ranks'));
      const fsi = document.createElement('input'); fsi.type = 'number'; fsi.value = CH.favoredSkillRanks || 0;
      fsi.oninput = function () { CH.favoredSkillRanks = Number(fsi.value) || 0; recompute(); };
      fs.appendChild(fsi); favRow.appendChild(fs);
      body.appendChild(favRow);
      body.appendChild(el('p', 'tiny',
        'Each level in your favored class grants either +1 hp or +1 skill rank. Split them here. A human may take '
        + 'the class\u2019s alternate bonus instead, under Class Choices.'));
    }, [{ label: 'Done', primary: true, fn: function (close) { close(); } }]);
  }

  function openWeaponConfig(i) {
    const w = CH.weapons[i];
    modal('Configure ' + w.name, function (body) {
      const g = el('div', 'identity-grid');

      const enhF = el('div', 'field');
      enhF.appendChild(el('label', '', 'Enhancement'));
      const enh = document.createElement('select');
      for (let n = 0; n <= 5; n++) enh.appendChild(new Option(n ? '+' + n : '—', n));
      enh.value = w.enh || 0;
      enh.disabled = !isDM();
      enh.onchange = function () { CH.weapons[i].enh = Number(enh.value); recompute(); };
      enhF.appendChild(enh); g.appendChild(enhF);

      const handF = el('div', 'field');
      handF.appendChild(el('label', '', 'Held in'));
      const hand = document.createElement('select');
      hand.appendChild(new Option('One hand', 'one'));
      hand.appendChild(new Option('Two hands (×1.5 STR)', 'two'));
      hand.appendChild(new Option('Off hand (×0.5 STR)', 'off'));
      /* an imported two-handed weapon records no grip, and is held in two */
      const two = w.hands === 'two' || (!w.hands && (D.WEAPON_BY_NAME[w.name] || {}).hand === 'two');
      hand.value = w.offHand ? 'off' : (two ? 'two' : 'one');
      hand.onchange = function () {
        CH.weapons[i].hands = hand.value === 'two' ? 'two' : 'one';
        CH.weapons[i].offHand = hand.value === 'off';
        recompute();
      };
      handF.appendChild(hand); g.appendChild(handF);

      const mwF = el('div', 'field');
      mwF.appendChild(el('label', '', 'Masterwork'));
      const mw = document.createElement('input'); mw.type = 'checkbox'; mw.checked = !!w.mw;
      mw.onchange = function () { CH.weapons[i].mw = mw.checked; recompute(); };
      mwF.appendChild(mw); g.appendChild(mwF);

      const keenF = el('div', 'field');
      keenF.appendChild(el('label', '', 'Keen'));
      const keen = document.createElement('input'); keen.type = 'checkbox'; keen.checked = !!w.keen;
      keen.onchange = function () { CH.weapons[i].keen = keen.checked; recompute(); };
      keenF.appendChild(keen); g.appendChild(keenF);

      body.appendChild(g);

      const noteF = el('div', 'field'); noteF.style.marginTop = '10px';
      noteF.appendChild(el('label', '', 'Note'));
      const note = document.createElement('input'); note.value = w.note || '';
      note.oninput = function () { CH.weapons[i].note = note.value; persist(); };
      noteF.appendChild(note); body.appendChild(noteF);

      body.appendChild(el('p', 'tiny',
        'Masterwork gives +1 on attack rolls and does not stack with an enhancement bonus. '
        + 'Keen and Improved Critical both double the threat range and do not stack with each other.'));
    }, [{ label: 'Done', primary: true, fn: function (close) { close(); recompute(); } }]);
  }

  function openArduin() {
    modal('Arduin Special Ability', function (body) {
      body.appendChild(el('p', 'tiny',
        'Two Snakes rolled these from four d100 charts at character creation. If you imported a '
        + 'captured character the roll came across with it. Otherwise, paste or type the entry '
        + 'your DM gives you.'));
      const a = CH.arduin || { title: '', text: '', roll: '', chartKey: '', mods: {} };

      const g = el('div', 'identity-grid');
      const tF = el('div', 'field wide');
      tF.appendChild(el('label', '', 'Title'));
      const t = document.createElement('input'); t.value = a.title;
      tF.appendChild(t); g.appendChild(tF);

      const cF = el('div', 'field');
      cF.appendChild(el('label', '', 'Chart'));
      const c = document.createElement('select');
      ['', 'Warrior', 'Mage', 'HolyMan', 'SneakyType'].forEach(function (k) {
        c.appendChild(new Option(k || '—', k));
      });
      c.value = a.chartKey || '';
      cF.appendChild(c); g.appendChild(cF);

      const rF = el('div', 'field');
      rF.appendChild(el('label', '', 'Roll (d100)'));
      const r = document.createElement('input'); r.type = 'number'; r.value = a.roll || '';
      rF.appendChild(r); g.appendChild(rF);
      body.appendChild(g);

      const xF = el('div', 'field'); xF.style.marginTop = '10px';
      xF.appendChild(el('label', '', 'Text'));
      const x = document.createElement('textarea'); x.rows = 5; x.value = a.text;
      x.style.cssText = 'width:100%;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:7px 9px';
      xF.appendChild(x); body.appendChild(xF);

      const mF = el('div', 'field'); mF.style.marginTop = '10px';
      mF.appendChild(el('label', '', 'Numeric modifiers applied to the sheet'));
      const m = document.createElement('input');
      m.placeholder = 'e.g.  str +2, con -1';
      m.value = Object.keys(a.mods || {}).map(function (k) { return k + ' ' + sign(a.mods[k]); }).join(', ');
      mF.appendChild(m); body.appendChild(mF);
      body.appendChild(el('p', 'tiny',
        'Only clean flat numbers go here (str, dex, con, int, wis, cha, fort, ref, will, maxHp). Anything conditional '
        + 'stays in the text for the DM to adjudicate.'));

      /* Left empty, the count is read from the text (E.arduinTraits), so nothing is stored. */
      const nF = el('div', 'field'); nF.style.marginTop = '10px';
      nF.appendChild(el('label', '', 'Extra traits'));
      const n = document.createElement('input'); n.type = 'number'; n.min = 0;
      n.value = typeof a.traits === 'number' ? a.traits : '';
      const hint = function () { n.placeholder = String(E.arduinTraits({ text: x.value })); };
      x.oninput = hint; hint();
      nF.appendChild(n); body.appendChild(nF);

      body._collect = function () {
        const mods = {};
        m.value.split(',').forEach(function (part) {
          const mm = /^\s*(str|dex|con|int|wis|cha|fort|ref|will|maxhp)\s*([+-]?\d+)\s*$/i.exec(part);
          if (mm) mods[mm[1].toLowerCase() === 'maxhp' ? 'maxHp' : mm[1].toLowerCase()] = Number(mm[2]);
        });
        const out = {
          title: t.value.trim(), text: x.value.trim(),
          roll: r.value ? Number(r.value) : null, chartKey: c.value, mods: mods
        };
        if (n.value !== '') out.traits = Number(n.value);
        return out;
      };
      body._clear = function () { CH.arduin = null; };
    }, [
      { label: 'Clear', fn: function (close) { CH.arduin = null; close(); recompute(); } },
      {
        label: 'Save', primary: true, fn: function (close) {
          const body = document.querySelector('.modal-body');
          const v = body._collect();
          CH.arduin = v.title ? v : null;
          close(); recompute();
        }
      }
    ]);
  }

  /* Import is Two Snakes characters ONLY. There is no paste box: the list is fetched live
     from the game with the player's own session, so the game's canRead() decides what may be
     seen — your own current and archived characters, or everyone's if you are the DM. Building
     from scratch stays available through New. */
  function openImport() {
    /* An import from a stale tab is what produced three wrong Rangos on 2026-09-09: it looks
       like it worked and silently writes a character with no ability scores and no spells.
       This is the one place worth refusing rather than warning. */
    if (PF.STALE && PF.STALE.isStale()) return refuseStale('import');
    if (PF.STALE) {
      PF.STALE.check().then(function (isStale) {
        if (isStale) refuseStale('import'); else reallyOpenImport();
      });
      return;
    }
    reallyOpenImport();
  }

  function refuseStale(what) {
    modal('Reload before you ' + what, function (body) {
      body.appendChild(el('p', '',
        'This tab loaded an older version of the builder, and a stale tab ' + what + 's '
        + 'characters wrongly — it looks like it worked and quietly leaves out ability scores '
        + 'and spells.'));
      body.appendChild(el('p', 'tiny',
        'Nothing you have on screen is lost by reloading: the draft is kept in this browser.'));
      const b = el('button', 'btn primary', 'Reload now');
      b.onclick = function () { window.location.reload(true); };
      body.appendChild(b);
    }, [{ label: 'Not now', fn: function (close) { close(); } }]);
  }

  function reallyOpenImport() {
    modal('Import a Two Snakes character', function (body) {
      const status = el('div', 'tiny', 'Reading your Two Snakes characters…');
      body.appendChild(status);
      const results = el('div');
      results.style.marginTop = '10px';
      body.appendChild(results);

      IMP.fetchLive({ capturedOnly: true }).then(function (roster) {
        status.remove();
        if (!roster.length) {
          results.appendChild(el('div', 'wmsg info',
            'You have no captured characters in Two Snakes, and only captured ones can be imported. '
            + 'If you are bringing a written background instead, press New.'));
          return;
        }
        const mine = S.remote.role === 'dm';
        results.appendChild(el('div', 'tiny',
          roster.length + ' captured character' + (roster.length === 1 ? '' : 's')
          + (mine ? ' (you are the DM, so this is the whole table)' : '')
          + '. Characters still being played, and those who died, are not listed.'));

        roster.forEach(function (rec) {
          const row = el('div', 'picker-item');
          const nm = el('div', 'pi-name', rec.name + ' ');
          nm.appendChild(el('span', 'badge ok', 'captured'));
          if (rec.archived) nm.appendChild(el('span', 'badge', ' archived'));
          row.appendChild(nm);
          row.appendChild(el('div', 'pi-meta',
            [rec.cls, rec.land, mine && rec.player ? 'player: ' + rec.player : '',
             rec.encounterCount ? rec.encounterCount + ' encounters' : ''].filter(Boolean).join(' · ')));
          row.onclick = function () {
            /* One Two Snakes character should not become a pile of near-identical files.
               If a build from this exact record already exists, say so and let the player
               choose — opening it is almost always what they meant. A second build is still
               allowed, because the same character at two different levels is legitimate. */
            /* A re-import REPLACES the build already on file for this character rather than
               adding another near-identical one (owner) — UNLESS the build on file is a
               HIGHER LEVEL than the import would produce, in which case replacing it would
               throw away levelling that the pregame record cannot give back, so it has to be
               a confirmed choice (owner). An import always arrives at level 1. */
            const fresh = IMP.toCharacter(rec);
            const existing = S.findByPregame(E.pregameId(fresh));
            const incomingLevel = E.totalLevel(fresh);
            const higher = existing.filter(function (c) { return E.totalLevel(c) > incomingLevel; })
              .sort(function (a, b) { return E.totalLevel(b) - E.totalLevel(a); });
            document.querySelectorAll('.modal-back').forEach(function (n) { n.remove(); });
            if (higher.length) return confirmReimport(rec, existing, higher[0], incomingLevel);
            adoptImport(rec, existing);
          };
          results.appendChild(row);
        });
      }).catch(function (e) {
        status.remove();
        if (e && e.code === 'AUTH') {
          const w = el('div', 'wmsg warn');
          w.appendChild(el('span', 'wtag', 'Sign in'));
          w.appendChild(el('span', '',
            'You are not signed in to Two Snakes, so there is nothing to import from. '
            + 'Sign in to the game and come back — or press New to build from scratch.'));
          results.appendChild(w);
          const a = document.createElement('a');
          a.href = S.gameUrl(); a.className = 'btn primary';
          a.textContent = 'Go to Two Snakes →';
          a.style.cssText = 'display:inline-block;text-decoration:none;margin-top:10px';
          results.appendChild(a);
        } else {
          const w = el('div', 'wmsg warn');
          w.appendChild(el('span', 'wtag', 'Problem'));
          w.appendChild(el('span', '', 'Could not read your Two Snakes characters. '
            + (e && e.message ? e.message : '') + ' Your own work here is unaffected.'));
          results.appendChild(w);
        }
      });
    }, [{ label: 'Close', fn: function (close) { close(); } }]);
  }

  /* ================================================================ toast */
  function toast(msg, kind, ms) {
    const n = el('div', 'wmsg ' + (kind === 'warn' ? 'warn' : 'info'));
    n.appendChild(el('span', 'wtag', kind === 'warn' ? 'Note' : 'OK'));
    n.appendChild(el('span', '', msg));
    n.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:200;'
      + 'box-shadow:var(--shadow);max-width:min(560px,92vw)';
    document.body.appendChild(n);
    setTimeout(function () { n.remove(); }, ms || 4200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
