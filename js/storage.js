/* Pathfinder 1E Character Builder — persistence.
   Characters live in localStorage under one key per character. Every accessor is wrapped:
   a private window, cleared site data, or a browser that blocks storage must degrade to an
   in-memory session rather than throwing on load.

   When the page is served by server.js the remote-sync block at the bottom of this file
   layers server persistence on top, without changing any caller above it. */
(function () {
  const PF = (window.PF = window.PF || {});
  const S = (PF.STORE = {});
  const KEY = 'pf1cb:char:';
  const LAST = 'pf1cb:last';
  const memory = {};                     /* fallback when localStorage is unavailable */
  let storageOk = true;

  try {
    const probe = '__pf1cb_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
  } catch (e) { storageOk = false; }

  S.available = function () { return storageOk; };

  function lsSet(k, v) {
    if (!storageOk) { memory[k] = v; return; }
    try { window.localStorage.setItem(k, v); } catch (e) { storageOk = false; memory[k] = v; }
  }
  function lsGet(k) {
    if (!storageOk) return memory[k] === undefined ? null : memory[k];
    try { return window.localStorage.getItem(k); } catch (e) { return memory[k] === undefined ? null : memory[k]; }
  }
  function lsDel(k) {
    if (!storageOk) { delete memory[k]; return; }
    try { window.localStorage.removeItem(k); } catch (e) { delete memory[k]; }
  }
  function lsKeys() {
    if (!storageOk) return Object.keys(memory);
    try { return Object.keys(window.localStorage); } catch (e) { return Object.keys(memory); }
  }

  /* Local drafts are per-BROWSER, and more than one person signs in from the same browser —
     the DM and a player at the same table, most obviously. A draft therefore records who was
     signed in when it was written, and the picker shows only the current person's. Drafts from
     before this existed carry no owner and are shown to everyone rather than hidden, because
     hiding somebody's unsaved work is worse than showing one stale row. */
  S.currentUser = function () {
    /* S.remote is defined further down this file (the remote-sync block); by the time anything
       calls this, it exists. Guarded anyway so a local-only page — no server behind it — reports
       "nobody signed in" and shows every draft rather than none. */
    return String((S.remote && S.remote.user) || '').toLowerCase();
  };

  function draftOwner(c) { return String((c && c.localOwner) || '').toLowerCase(); }

  /* A copy of another person's saved character, as the DM's pull leaves it. */
  S.isOthers = function (c) {
    const me = S.currentUser();
    return !!(me && c && c.remoteOwner && String(c.remoteOwner).toLowerCase() !== me);
  };

  S.visibleToCurrentUser = function (c) {
    const me = S.currentUser();
    const owner = draftOwner(c);
    if (!me || !owner) return true;          /* signed out, or a draft from before owners existed */
    if (owner === me) return true;
    /* The DM sees every character saved on the server. A draft never saved stays private. */
    return !!(S.remote && S.remote.role === 'dm') && S.isOthers(c);
  };

  /* An EMPTY, UNNAMED draft is a husk: pressing "New" and walking away leaves one, and they
     accumulate into a column of identical "(unnamed)" rows nobody can tell apart. They hold
     nothing, so they are dropped rather than listed. An unnamed draft that DOES hold work is
     kept and labelled by what is in it — losing somebody's unsaved character to tidy a menu
     would be a far worse bug than the one being fixed. */
  S.isHusk = function (c) {
    if (!c) return true;
    if (String(c.name || '').trim()) return false;
    const E = PF.ENGINE;
    return E && typeof E.isPristine === 'function' ? E.isPristine(c) : false;
  };

  S.describe = function (c) {
    const name = String(c.name || '').trim();
    if (name) return name;
    const lv = (c.levels || []).filter(function (l) { return l.n > 0; })
      .map(function (l) { return l.cls + ' ' + l.n; }).join('/');
    const when = c.savedAt ? new Date(c.savedAt).toLocaleString(undefined,
      { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    /* Never two bare "(unnamed)" rows: whatever is in the draft is what tells them apart. */
    return '(unnamed' + (lv ? ' · ' + lv : '') + (when ? ' · ' + when : '') + ')';
  };

  S.rawList = function () {
    return lsKeys()
      .filter(function (k) { return k.indexOf(KEY) === 0; })
      .map(function (k) { try { return JSON.parse(lsGet(k)); } catch (e) { return null; } })
      .filter(Boolean);
  };

  /* Delete the empty husks, except the one currently open. Returns how many went. */
  S.pruneHusks = function (keepId) {
    let n = 0;
    S.rawList().forEach(function (c) {
      if (!c.id || c.id === keepId) return;
      if (!S.visibleToCurrentUser(c)) return;     /* never touch another person's drafts */
      if (S.isHusk(c)) { lsDel(KEY + c.id); n++; }
    });
    return n;
  };

  S.list = function () {
    return S.rawList()
      .filter(function (c) { return S.visibleToCurrentUser(c); })
      .map(function (c) {
        return { id: c.id, name: S.describe(c), unnamed: !String(c.name || '').trim(),
                 savedAt: c.savedAt || 0, levels: c.levels || [],
                 owner: S.isOthers(c) ? c.remoteOwner : '' };
      })
      .sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); });
  };

  S.load = function (id) {
    const raw = lsGet(KEY + id);
    if (!raw) return null;
    try { return S.migrate(JSON.parse(raw)); } catch (e) { return null; }
  };

  S.save = function (ch) {
    ch.savedAt = Date.now();
    /* Stamp the draft with whoever is signed in, so the picker can scope it later. */
    const me = S.currentUser();
    if (me && !ch.localOwner) ch.localOwner = me;
    lsSet(KEY + ch.id, JSON.stringify(ch));
    lsSet(LAST, ch.id);
    return ch.savedAt;
  };

  /* Write a record back without touching savedAt or "last opened": bookkeeping, not an edit. */
  S.write = function (ch) { lsSet(KEY + ch.id, JSON.stringify(ch)); };
  S.hasDraft = function (id) { return lsGet(KEY + id) !== null; };

  /* A character's content as a comparable string: key order and bookkeeping fields ignored. */
  const BOOKKEEPING = ['savedAt', 'unsaved', 'localOwner', 'remoteOwner'];
  S.contentOf = function (ch) {
    function stable(v) {
      if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
      if (v && typeof v === 'object') {
        return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; })
          .map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
      }
      return JSON.stringify(v === undefined ? null : v);
    }
    const copy = Object.assign({}, ch);
    BOOKKEEPING.forEach(function (k) { delete copy[k]; });
    return stable(copy);
  };

  S.remove = function (id) {
    lsDel(KEY + id);
    if (lsGet(LAST) === id) lsDel(LAST);
  };

  /* Every imported build records which Two Snakes record it came from. That makes a
     re-import detectable, which is what stops the same character quietly accumulating one
     new file per attempt. */
  S.findByPregame = function (identity) {
    if (!identity) return [];
    /* The DM's import must never match, and so replace or delete, a player's character. */
    return S.list().map(function (row) { return S.load(row.id); })
      .filter(function (c) { return c && !S.isOthers(c) && PF.ENGINE.pregameId(c) === identity; });
  };

  S.lastId = function () { return lsGet(LAST); };
  S.setLast = function (id) { lsSet(LAST, id); };

  /* Fill in any field a newer version of the app added, so an old save still opens. */
  S.migrate = function (ch) {
    const blank = PF.ENGINE.blankCharacter();
    const out = Object.assign({}, blank, ch);
    /* deep-fill the nested objects */
    ['abilities', 'hp', 'wealth', 'acMisc', 'saveMisc', 'notes', 'spells'].forEach(function (k) {
      out[k] = Object.assign({}, blank[k], ch[k] || {});
    });
    ['base', 'racial', 'house', 'levelUp', 'misc'].forEach(function (k) {
      out.abilities[k] = Object.assign({}, blank.abilities[k], (ch.abilities && ch.abilities[k]) || {});
    });
    ['levels', 'track', 'history', 'feats', 'specials', 'weapons', 'items', 'magic', 'traits', 'languages', 'favoredAlt'].forEach(function (k) {
      if (!Array.isArray(out[k])) out[k] = [];
    });
    if (!out.skills || typeof out.skills !== 'object') out.skills = {};
    if (!out.choices || typeof out.choices !== 'object') out.choices = {};
    if (!out.used || typeof out.used !== 'object' || Array.isArray(out.used)) out.used = {};
    if (!out.classSkillPicks || typeof out.classSkillPicks !== 'object') out.classSkillPicks = {};
    if (!out.archetypes || typeof out.archetypes !== 'object') out.archetypes = {};
    if (!out.archetypePicks || typeof out.archetypePicks !== 'object') out.archetypePicks = {};
    /* A build saved before the Luck box existed gets the pregame's roll. A box the player has
       emptied is null, not missing, and stays empty. */
    if (ch.luck === undefined) out.luck = PF.ENGINE.pregameLuck(ch);
    out.race = 'Human';                                /* house rule: humans only */
    out.languages = PF.ENGINE.cleanLanguages(out);     /* saves made before 'Common' was dropped */
    PF.ENGINE.syncTrack(out);
    return out;
  };

  /* ------------------------------------------------------------------ file export */
  S.exportBlob = function (ch) {
    return new Blob([JSON.stringify(ch, null, 2)], { type: 'application/json' });
  };

  S.download = function (ch) {
    const name = (ch.name || 'character').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_');
    const url = URL.createObjectURL(S.exportBlob(ch));
    const a = document.createElement('a');
    a.href = url; a.download = 'pf1e_' + name + '.json';
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 0);
  };

  S.readFile = function (file, cb) {
    const r = new FileReader();
    r.onload = function () {
      try {
        const parsed = JSON.parse(r.result);
        cb(null, S.migrate(parsed));
      } catch (e) { cb(new Error('That file is not a character export this app can read.')); }
    };
    r.onerror = function () { cb(new Error('Could not read that file.')); };
    r.readAsText(file);
  };
})();

/* ====================================================================== remote sync
   The app is offline-first on purpose: localStorage is the working copy, so a dropped
   connection at the table never blocks a player mid-build. When the page is served by
   server.js, every local save is also queued to the server, and a boot pull merges the
   server's copies in (newest savedAt wins). A static/file:// deployment simply never
   finds /api/me and stays local, with no error shown. */
(function () {
  const PF = window.PF, S = PF.STORE;
  const R = (S.remote = {
    active: false, user: null, role: null, status: 'local', lastError: null, pending: 0
  });
  const listeners = [];
  S.onRemoteChange = function (fn) { listeners.push(fn); };
  function announce() { listeners.forEach(function (f) { try { f(R); } catch (e) { /* ignore */ } }); }

  /* The builder is served under /builder/ on the same origin as the game, so its own API
     must be addressed RELATIVELY: an absolute '/api/me' would leave the builder entirely and
     land on the game's router next to /api/chat. Derive the base from the current path so it
     works at the site root during local development and under /builder/ in production. */
  const API_BASE = (function () {
    try { return window.location.pathname.replace(/[^/]*$/, ''); }
    catch (e) { return '/'; }
  })();
  S.apiBase = function () { return API_BASE; };

  function api(method, path, body) {
    return fetch(API_BASE + path, {
      method: method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin'
    });
  }

  /* Is there a server behind this page at all? */
  S.probe = function () {
    return api('GET', 'api/me').then(function (res) {
      if (res.status === 200) {
        return res.json().then(function (j) {
          R.active = true; R.user = j.user; R.role = j.role; R.status = 'signed-in';
          announce(); return R;
        });
      }
      if (res.status === 401) { R.active = true; R.status = 'signed-out'; announce(); return R; }
      R.active = false; R.status = 'local'; announce(); return R;
    }).catch(function () {
      R.active = false; R.status = 'local'; announce(); return R;
    });
  };

  /* There is no login here. Identity comes from the Two Snakes session, which the server
     verifies by asking the game. Signing in and out both happen in the game. */
  S.gameUrl = function () {
    const base = API_BASE;
    /* /builder/ -> /   ·  / -> /  */
    return base.replace(/builder\/?$/, '') || '/';
  };

  /* The DM's hidden items for a saved character. A player gets only what has been revealed. */
  S.loadItems = function (id) {
    return api('GET', 'api/items/' + encodeURIComponent(id)).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        j.status = res.status; return j;
      });
    });
  };
  S.saveItems = function (id, items, rev) {
    return api('PUT', 'api/items/' + encodeURIComponent(id), { items: items, rev: rev }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        j.status = res.status; return j;
      });
    });
  };

  /* Pull every character this account can see and merge by savedAt. */
  S.pullAll = function () {
    if (!R.active || R.status !== 'signed-in') return Promise.resolve(0);
    R.status = 'syncing'; announce();
    return api('GET', 'api/characters').then(function (res) {
      if (res.status !== 200) throw new Error('list failed');
      return res.json();
    }).then(function (j) {
      if (R.role === 'dm') dropGone(j.characters || []);
      return Promise.all((j.characters || []).map(function (row) {
        const localRaw = S.load(row.id);
        if (localRaw && (localRaw.savedAt || 0) >= (row.savedAt || 0)) return null;  /* ours is newer */
        return api('GET', 'api/characters/' + encodeURIComponent(row.id))
          .then(function (r) { return r.status === 200 ? r.json() : null; })
          .then(function (d) {
            if (!d || !d.character) return null;
            const ch = S.migrate(d.character);
            ch.savedAt = d.savedAt;
            ch.remoteOwner = d.owner;
            ch.unsaved = false;
            window.localStorage && S.saveLocalOnly(ch);
            return ch.id;
          });
      })).then(function (ids) {
        return markLegacyDrafts(j.characters || []).then(function () { return ids; });
      });
    }).then(function (ids) {
      R.status = 'signed-in'; R.lastError = null; announce();
      return ids.filter(Boolean).length;
    }).catch(function (e) {
      R.status = 'error'; R.lastError = e.message; announce();
      return 0;
    });
  };

  /* Drafts written before `unsaved` was stored carry no answer, so work one out: not on the
     server at all, or different from the server's copy, means unsaved. Never guesses "saved"
     for a build the server does not hold. */
  /* The DM is sent every saved character, so a copy of a player's that is no longer listed was
     deleted or replaced. Only this browser's copy goes, and not one with unsaved edits. */
  function dropGone(rows) {
    const onServer = {};
    rows.forEach(function (row) { onServer[row.id] = true; });
    S.rawList().forEach(function (c) {
      if (c.id && !onServer[c.id] && c.unsaved === false && S.isOthers(c)) localRemove(c.id);
    });
  }

  function markLegacyDrafts(rows) {
    const onServer = {};
    rows.forEach(function (row) { onServer[row.id] = true; });
    return Promise.all(S.rawList()
      .filter(function (c) {
        return c.id && c.unsaved === undefined && S.visibleToCurrentUser(c) && !PF.ENGINE.isPristine(c);
      })
      .map(function (c) {
        if (!onServer[c.id]) { c.unsaved = true; S.write(c); return null; }
        return api('GET', 'api/characters/' + encodeURIComponent(c.id))
          .then(function (r) { return r.status === 200 ? r.json() : null; })
          .then(function (d) {
            if (!d || !d.character) return;           /* unknown stays unknown; ask next time */
            const now = S.load(c.id);
            if (!now || now.unsaved !== undefined) return;
            now.unsaved = S.contentOf(now) !== S.contentOf(S.migrate(d.character));
            S.write(now);
          });
      }));
  }

  /* SAVING IS EXPLICIT. It used to push to the server on a 900ms debounce after every edit,
     which meant the status badge churned on every keystroke and the server copy moved under
     the player while they were still deciding. Now the server is written only by S.commit(),
     which the Save button calls.

     The browser still keeps a working DRAFT on every edit — that is a crash/refresh net, not a
     save, and the UI labels it "unsaved". What another device sees, and what you get back next
     time you sign in, is the last COMMITTED version. */
  S.commit = function (ch, force) {
    /* With no server behind the page, this browser is the only place to save to. */
    if (!R.active) { ch.unsaved = false; S.write(ch); return Promise.resolve({ local: true }); }
    if (R.status === 'signed-out') return Promise.resolve({ local: true, signedOut: true });
    if (PF.ENGINE.isPristine(ch)) return Promise.resolve({ local: true, empty: true });
    R.status = 'syncing'; announce();
    const body = Object.assign({}, ch);
    delete body.unsaved;
    const payload = { character: body };
    if (force) payload.force = true;
    const sent = S.contentOf(ch);
    return api('PUT', 'api/characters/' + encodeURIComponent(ch.id), payload)
      .then(function (res) {
        if (res.status !== 200) {
          return res.json().catch(function () { return {}; }).then(function (j) {
            /* 409: another device already holds a HIGHER-level build of this same pregame
               character. Carry the details up so the UI can ask rather than silently pick. */
            if (res.status === 409 && j.conflict) {
              const e = new Error(j.error || 'A higher-level build already exists.');
              e.code = 'CONFLICT'; e.conflict = j.conflict;
              R.status = 'signed-in'; announce();
              throw e;
            }
            throw new Error(j.error || ('the server answered ' + res.status));
          });
        }
        return res.json().catch(function () { return {}; }).then(function (j) {
          R.status = 'signed-in'; R.lastError = null; R.pending = 0; announce();
          /* Saved only if nothing was edited while the request was in flight. */
          if (S.contentOf(ch) === sent) {
            ch.unsaved = false;
            if (S.hasDraft(ch.id)) S.write(ch);
          }
          return { saved: true, merged: j.merged };
        });
      })
      .catch(function (e) {
        R.status = 'error'; R.lastError = e.message; announce();
        throw e;
      });
  };

  /* The one character each player takes into the Riddle of Steel. Held by the server apart
     from the builds, so that saving an old copy of another character can never take it back. */
  S.picks = function () {
    return api('GET', 'api/picks').then(function (res) {
      if (res.status !== 200) throw new Error('the server answered ' + res.status);
      return res.json();
    }).then(function (j) { return j.picks || []; });
  };
  S.setPick = function (characterId) {
    return api(characterId ? 'PUT' : 'DELETE', 'api/picks',
      characterId ? { characterId: characterId } : undefined).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (res.status !== 200) throw new Error(j.error || ('the server answered ' + res.status));
        return j;
      });
    });
  };

  /* Kept so nothing else has to know the push is gone. */
  S.push = function () { /* explicit save only — see S.commit */ };

  S.removeRemote = function (id) {
    if (!R.active || R.status !== 'signed-in') return Promise.resolve();
    return api('DELETE', 'api/characters/' + encodeURIComponent(id)).catch(function () { /* local delete stands */ });
  };

  /* S.save writes the local draft only. Committing to the server is S.commit(). */
  S.saveLocalOnly = S.save;
  const localRemove = S.remove;
  S.remove = function (id) { localRemove(id); S.removeRemote(id); };
})();
