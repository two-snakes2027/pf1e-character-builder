/* Pathfinder 1E Character Builder — server.
   Serves the builder and stores characters per player, so the nine players can build from any
   device and the DM can see the whole party.

       node server.js                        # port 8732, data in ./pf1cb_data.json
       PF1CB_PORT=8080 node server.js
       PF1CB_TS_ORIGIN=http://127.0.0.1:3000 node server.js

   IDENTITY IS DELEGATED TO TWO SNAKES. This app has no passwords of its own. It asks the game
   server "who is this?" by forwarding the caller's cookie to Two Snakes' /me, and trusts that
   answer. Consequences, all deliberate:

     - one login for both apps, and no second set of codes to hand out or leak
     - a player cannot claim to be someone else here without a valid game session
     - if the game is down nobody can authenticate here either, but every browser still holds
       its own working copy, so no one is blocked mid-build

   Deployed behind Caddy at /builder/ on the same origin as the game, which is what lets the
   ts_sess cookie reach both. The builder's own API paths are RELATIVE in the client, so they
   arrive here as /api/... after Caddy strips the prefix, and never collide with the game's
   own /api/chat.

   This server never reads two_snakes_data.json. The only thing it knows about the game is the
   answer to /me. */
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = Number(process.env.PF1CB_PORT || 8732);
const HOST = process.env.PF1CB_BIND || '127.0.0.1';
const ROOT = __dirname;
const DATA_FILE = process.env.PF1CB_DATA || path.join(ROOT, 'pf1cb_data.json');
const TS_ORIGIN = process.env.PF1CB_TS_ORIGIN || 'http://127.0.0.1:3000';

/* ------------------------------------------------------------------ storage */
let DATA = { characters: {} };

function loadData() {
  try { DATA = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch (e) { DATA = { characters: {} }; }
  if (!DATA.characters) DATA.characters = {};
  if (!DATA.picks) DATA.picks = {};          /* owner -> { id, at } */
  if (!DATA.items) DATA.items = {};          /* itemKey -> { rev, list }: the DM's hidden items */
}

let writeTimer = null;
function saveData() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(function () {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(DATA, null, 2));
    fs.renameSync(tmp, DATA_FILE);           /* atomic: never a half-written data file */
  }, 200);
}

/* ------------------------------------------------------------------ identity */
/* Ask Two Snakes who the caller is, forwarding their cookie. Nothing the client asserts about
   itself is trusted; the game's answer is the only source of identity. */
function whoAmI(req, cb) {
  const cookie = req.headers.cookie || '';
  if (cookie.indexOf('ts_sess=') < 0) return cb(null, null);

  let u;
  try { u = new URL('/me', TS_ORIGIN); } catch (e) { return cb(new Error('bad TS origin')); }
  const lib = u.protocol === 'https:' ? https : http;

  const r = lib.request({
    protocol: u.protocol, hostname: u.hostname,
    port: u.port || (u.protocol === 'https:' ? 443 : 80),
    path: '/me', method: 'GET',
    headers: { 'Cookie': cookie, 'Accept': 'application/json' }
  }, function (res) {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', function (c) { body += c; if (body.length > 8192) res.destroy(); });
    res.on('end', function () {
      if (res.statusCode !== 200) return cb(null, null);
      try {
        const j = JSON.parse(body);
        if (!j || !j.user) return cb(null, null);
        cb(null, { user: String(j.user).toLowerCase(), role: j.role === 'dm' ? 'dm' : 'player' });
      } catch (e) { cb(null, null); }
    });
  });
  r.setTimeout(4000, function () { r.destroy(new Error('game server timeout')); });
  r.on('error', function (e) { cb(e); });
  r.end();
}

/* ------------------------------------------------------------------ helpers */
function send(res, code, body, headers) {
  const h = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store'
  }, headers || {});
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(code, h);
  res.end(payload);
}

function readBody(req, cb) {
  let n = 0; const chunks = [];
  req.on('data', function (c) {
    n += c.length;
    if (n > 2 * 1024 * 1024) { req.destroy(); return; }   /* 2 MB cap */
    chunks.push(c);
  });
  req.on('end', function () {
    try { cb(null, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
    catch (e) { cb(new Error('bad json')); }
  });
  req.on('error', function (e) { cb(e); });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

/* Static serving is an ALLOWLIST, not a denylist. server.js, the data file, the test suites
   and the backups directory are unreachable because they are simply not on the list.
   (A denylist got this wrong once: /server.js was served as a script, disclosing source.) */
const SERVE_FILES = new Set(['/character_builder.html', '/favicon.ico', '/riddle.png', '/riddle-banner.png']);
const SERVE_DIRS = ['/js/', '/css/'];

function serveStatic(req, res, urlPath) {
  let rel = urlPath.split('?')[0];
  try { rel = decodeURIComponent(rel); } catch (e) { return send(res, 400, { error: 'bad path' }); }
  if (rel === '/' || rel === '') rel = '/character_builder.html';
  if (rel.indexOf('\0') >= 0) return send(res, 400, { error: 'bad path' });

  const norm = path.posix.normalize(rel);
  const allowed = SERVE_FILES.has(norm) || SERVE_DIRS.some(function (d) { return norm.indexOf(d) === 0; });
  if (!allowed) return send(res, 404, { error: 'not found' });

  const ext = path.extname(norm).toLowerCase();
  if (!MIME[ext]) return send(res, 404, { error: 'not found' });

  const full = path.normalize(path.join(ROOT, norm));
  if (full !== ROOT && full.indexOf(ROOT + path.sep) !== 0) {
    return send(res, 403, { error: 'forbidden' });      /* belt and braces */
  }

  fs.readFile(full, function (err, buf) {
    if (err) return send(res, 404, { error: 'not found' });
    res.writeHead(200, {
      'Content-Type': MIME[ext],
      'Content-Length': buf.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    });
    if (req.method === 'HEAD') return res.end();
    res.end(buf);
  });
}

/* ------------------------------------------------------------------ build stamp
   WHY THIS EXISTS. On 2026-09-09 a tab left open across a deploy imported a character three
   times using the previous version's code: all-10 ability scores, no spells, saved to the
   server twice more two hours after the fix was live. Nothing in the app could tell, and the
   reload was a spoken instruction — which is a hope, not a mechanism.

   Two Snakes already solved this for itself (GET /build, the served file's own md5). The
   difference here is that this app is NOT one file: the stale asset was js/ui.js and
   js/import_twosnakes.js, so hashing character_builder.html alone would have missed the very
   bug that motivated this. The stamp covers EVERY file this server will serve. */
let _buildCache = { key: '', hash: '' };

function servableFiles() {
  const out = [];
  SERVE_FILES.forEach(function (f) { out.push(path.join(ROOT, f)); });
  SERVE_DIRS.forEach(function (d) {
    const dir = path.join(ROOT, d);
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return; }
    names.forEach(function (n) {
      const full = path.join(dir, n);
      let st; try { st = fs.statSync(full); } catch (e) { return; }
      if (st.isDirectory()) {
        let sub = []; try { sub = fs.readdirSync(full); } catch (e) { return; }
        sub.forEach(function (m) { out.push(path.join(full, m)); });
      } else out.push(full);
    });
  });
  return out.sort();
}

function buildStamp() {
  try {
    const files = servableFiles();
    /* cheap key first: any change to any served file moves an mtime or a size */
    const key = files.map(function (f) {
      try { const st = fs.statSync(f); return f + ':' + st.mtimeMs + ':' + st.size; }
      catch (e) { return f + ':0'; }
    }).join('|');
    if (key === _buildCache.key) return _buildCache.hash;
    const h = crypto.createHash('md5');
    files.forEach(function (f) {
      try { h.update(f); h.update(fs.readFileSync(f)); } catch (e) { /* removed mid-scan */ }
    });
    _buildCache = { key: key, hash: h.digest('hex').slice(0, 12) };
    return _buildCache.hash;
  } catch (e) { return ''; }
}

/* ------------------------------------------------------------------ routes */
const server = http.createServer(function (req, res) {
  const url = req.url || '/';

  /* Pre-auth on purpose: a signed-out or long-idle tab is exactly the one most likely to be
     running old code, and it must be able to find that out. */
  if (url === '/api/build') {
    return send(res, 200, { build: buildStamp() });
  }

  if (url === '/api/health') {
    return send(res, 200, { ok: true, characters: Object.keys(DATA.characters).length });
  }

  /* Everything else under /api needs an identity from the game. */
  if (url.indexOf('/api/') === 0) {
    return whoAmI(req, function (err, who) {
      if (err) {
        return send(res, 503, {
          error: 'Cannot reach the Two Snakes server to check your sign-in. '
            + 'Your work is saved in this browser; try again shortly.'
        });
      }
      handleApi(req, res, url, who);
    });
  }

  /* HEAD is a legitimate way to inspect a static asset. It used to fall through to a 405,
     which quietly misled a `curl -I` check of the cache headers into reading an error
     response instead of the file's. */
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, { error: 'method not allowed' });
  }
  return serveStatic(req, res, url);
});

/* Total character level straight off the stored shape — the server has no engine and does
   not need one for this. */
function levelOf(ch) {
  return ((ch && ch.levels) || []).reduce(function (a, l) { return a + (Number(l.n) || 0); }, 0);
}

/* Same rule as E.pregameId in js/engine.js: player plus character name. The storage key alone
   names a slot, which holds a different character once the player starts another. */
function pregameId(ch) {
  const t = ch && ch.twoSnakes;
  if (!t || !t.key) return '';
  return String(t.key).split(':')[1] + '|' + String(t.charName || ch.name || '').trim().toLowerCase();
}

/* ------------------------------------------------------------------ hidden items
   Magic items the players have to figure out. They are kept HERE and never inside the character
   record: the record is sent whole to its player's browser and written back by it, so anything
   secret in it could be read there, and a stale copy would undo what the DM had revealed. */

/* An imported character is found by its pregame identity, so the items survive a re-import and
   reach the DM's own copy of it. A player cannot claim another player's pregame identity. */
function itemKey(c, who) {
  const pid = pregameId(c.data);
  if (pid && (who.role === 'dm' || pid.split('|')[0] === c.owner)) return 'ts|' + pid;
  return 'id|' + c.id;
}

/* Which row of the sheet an entry was moved from, so the sheet can stop listing it there. */
function cleanFrom(f) {
  if (!f || ['magic', 'items', 'weapons'].indexOf(f.list) < 0) return undefined;
  return { list: f.list, name: String(f.name || '').slice(0, 200), note: String(f.note || '').slice(0, 4000) };
}

function cleanItems(list) {
  const text = function (v, max) { return String(v === undefined || v === null ? '' : v).slice(0, max); };
  const newId = function () { return crypto.randomBytes(6).toString('hex'); };
  return (Array.isArray(list) ? list : []).slice(0, 40).map(function (it) {
    it = it || {};
    return {
      id: text(it.id, 40) || newId(),
      name: text(it.name, 120), look: text(it.look, 2000), truth: text(it.truth, 4000),
      visible: it.visible === true,
      from: cleanFrom(it.from),
      clues: (Array.isArray(it.clues) ? it.clues : []).slice(0, 30).map(function (cl) {
        cl = cl || {};
        const dc = Math.round(Number(cl.dc));
        return {
          id: text(cl.id, 40) || newId(), dc: dc > 0 && dc < 100 ? dc : '',
          text: text(cl.text, 2000), shown: cl.shown === true
        };
      })
    };
  });
}

/* What a player gets: only items the DM has put on their sheet, only clues the DM has revealed,
   and never the DCs or the truth. Built field by field so nothing new leaks by default. */
function playerView(list) {
  return list.filter(function (it) { return it.visible; }).map(function (it) {
    const out = {
      name: it.name, look: it.look,
      clues: it.clues.filter(function (cl) { return cl.shown; }).map(function (cl) { return { text: cl.text }; })
    };
    /* the player's own record already holds this name and note */
    if (it.from) out.from = it.from;
    return out;
  });
}

function handleApi(req, res, url, who) {
  if (url === '/api/me') {
    if (!who) return send(res, 401, { error: 'not signed in' });
    return send(res, 200, { user: who.user, role: who.role });
  }

  /* The character each player takes into the Riddle of Steel: one per player. */
  if (url.split('?')[0] === '/api/picks') {
    if (!who) return send(res, 401, { error: 'not signed in' });

    if (req.method === 'GET') {
      const picks = Object.keys(DATA.picks).filter(function (owner) {
        return (who.role === 'dm' || owner === who.user) && DATA.characters[DATA.picks[owner].id];
      }).sort().map(function (owner) {
        const p = DATA.picks[owner], d = DATA.characters[p.id].data || {};
        return {
          owner: owner, id: p.id, at: p.at, name: d.name || '(unnamed)', levels: d.levels || [],
          status: (d.twoSnakes && d.twoSnakes.status) || ''
        };
      });
      return send(res, 200, { picks: picks });
    }

    if (req.method === 'PUT') {
      return readBody(req, function (err, body) {
        const c = !err && body && Object.prototype.hasOwnProperty.call(DATA.characters, body.characterId)
          && DATA.characters[body.characterId];
        if (!c) return send(res, 404, { error: 'Save the character first, then choose it.' });
        if (who.role !== 'dm' && c.owner !== who.user) return send(res, 403, { error: 'not yours' });
        DATA.picks[c.owner] = { id: c.id, at: Date.now() };
        saveData();
        return send(res, 200, { ok: true, owner: c.owner });
      });
    }

    if (req.method === 'DELETE') {                       /* a player clears their own */
      delete DATA.picks[who.user];
      saveData();
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: 'method not allowed' });
  }

  if (url.indexOf('/api/items/') === 0) {
    if (!who) return send(res, 401, { error: 'not signed in' });
    const id = url.slice('/api/items/'.length).split('?')[0];
    const c = Object.prototype.hasOwnProperty.call(DATA.characters, id) && DATA.characters[id];
    if (!c) return send(res, 404, { error: 'not found' });
    if (who.role !== 'dm' && c.owner !== who.user) return send(res, 403, { error: 'not yours' });

    if (req.method === 'GET') {
      const kept = DATA.items[itemKey(c, who)] || { rev: 0, list: [] };
      if (who.role !== 'dm') return send(res, 200, { items: playerView(kept.list) });
      return send(res, 200, { items: kept.list, rev: kept.rev });
    }

    if (req.method === 'PUT') {
      if (who.role !== 'dm') return send(res, 403, { error: 'only the DM can do that' });
      return readBody(req, function (err, body) {
        if (err || !body || !Array.isArray(body.items)) return send(res, 400, { error: 'bad request' });
        const key = itemKey(c, who);
        const kept = DATA.items[key] || { rev: 0, list: [] };
        /* Two of the DM's devices: the older one must not silently undo a reveal. */
        if (body.rev !== kept.rev) {
          return send(res, 409, { error: 'These items changed elsewhere.', items: kept.list, rev: kept.rev });
        }
        DATA.items[key] = { rev: kept.rev + 1, list: cleanItems(body.items) };
        saveData();
        return send(res, 200, { items: DATA.items[key].list, rev: DATA.items[key].rev });
      });
    }
    return send(res, 405, { error: 'method not allowed' });
  }

  if (url.indexOf('/api/characters') === 0) {
    if (!who) return send(res, 401, { error: 'not signed in' });
    const id = url.replace(/^\/api\/characters\/?/, '').split('?')[0];

    if (req.method === 'GET' && !id) {
      const out = [];
      Object.keys(DATA.characters).forEach(function (k) {
        const c = DATA.characters[k];
        if (who.role !== 'dm' && c.owner !== who.user) return;
        out.push({
          id: c.id, owner: c.owner, name: (c.data && c.data.name) || '(unnamed)',
          levels: (c.data && c.data.levels) || [], savedAt: c.savedAt
        });
      });
      out.sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); });
      return send(res, 200, { characters: out });
    }

    if (req.method === 'GET' && id) {
      const c = DATA.characters[id];
      if (!c) return send(res, 404, { error: 'not found' });
      if (who.role !== 'dm' && c.owner !== who.user) return send(res, 403, { error: 'not yours' });
      return send(res, 200, { character: c.data, owner: c.owner, savedAt: c.savedAt });
    }

    if (req.method === 'PUT' && id) {
      return readBody(req, function (err, body) {
        if (err || !body || !body.character) return send(res, 400, { error: 'bad request' });
        const existing = DATA.characters[id];
        if (existing && who.role !== 'dm' && existing.owner !== who.user) {
          return send(res, 403, { error: 'not yours' });
        }

        /* ONE BUILD PER PREGAME CHARACTER, ENFORCED HERE RATHER THAN IN THE BROWSER.
           The client also checks, but it can only see its OWN localStorage: importing Rango
           on a laptop and again on a phone finds nothing locally either time and produced two
           server records. The server is the one place every device shares, so the rule lives
           here too. */
        const incoming = body.character || {};

        /* A CHARACTER MUST HAVE A NAME TO BE STORED. Owner, 2026-09-10: "Players shouldn't be
           able to save an unnamed character."

           Enforced here rather than only in the browser for the same reason the one-build rule
           is: the server is the only place every device shares, and a client check is a request,
           not a guarantee. An unnamed record is also indistinguishable from every other unnamed
           record in a picker — which is exactly the mess this is meant to prevent. */
        if (!String(incoming.name || '').trim()) {
          return send(res, 400, { error: 'A character needs a name before it can be saved.' });
        }

        const key = pregameId(incoming);
        const dupes = key ? Object.keys(DATA.characters).filter(function (k) {
          const c = DATA.characters[k];
          return k !== id && c.owner === (existing ? existing.owner : who.user)
            && pregameId(c.data) === key;
        }) : [];

        if (dupes.length && !body.force) {
          /* Same rule the client uses: a HIGHER-LEVEL build is never thrown away without
             the player saying so, because the pregame record cannot give those levels back. */
          const incomingLevel = levelOf(incoming);
          const higher = dupes.map(function (k) { return DATA.characters[k]; })
            .filter(function (c) { return levelOf(c.data) > incomingLevel; })
            .sort(function (a, b) { return levelOf(b.data) - levelOf(a.data); });
          if (higher.length) {
            return send(res, 409, {
              error: 'A higher-level build of this character already exists.',
              conflict: {
                id: higher[0].id,
                name: (higher[0].data && higher[0].data.name) || '(unnamed)',
                level: levelOf(higher[0].data),
                levels: (higher[0].data && higher[0].data.levels) || [],
                incomingLevel: incomingLevel
              }
            });
          }
        }

        DATA.characters[id] = {
          id: id,
          owner: existing ? existing.owner : who.user,
          data: body.character,
          savedAt: Date.now()
        };
        /* A pick follows the build that replaces the picked one. */
        Object.keys(DATA.picks).forEach(function (owner) {
          if (dupes.indexOf(DATA.picks[owner].id) >= 0) DATA.picks[owner].id = id;
        });
        /* Fold away the other copies of the same pregame character. */
        dupes.forEach(function (k) { delete DATA.characters[k]; });
        saveData();
        return send(res, 200, {
          ok: true, savedAt: DATA.characters[id].savedAt,
          merged: dupes.length ? dupes : undefined
        });
      });
    }

    if (req.method === 'DELETE' && id) {
      const c = DATA.characters[id];
      if (!c) return send(res, 404, { error: 'not found' });
      if (who.role !== 'dm' && c.owner !== who.user) return send(res, 403, { error: 'not yours' });
      delete DATA.characters[id];
      if (DATA.picks[c.owner] && DATA.picks[c.owner].id === id) delete DATA.picks[c.owner];
      saveData();
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: 'method not allowed' });
  }

  return send(res, 404, { error: 'not found' });
}

loadData();

server.listen(PORT, HOST, function () {
  console.log('Pathfinder 1E Character Builder listening on http://' + HOST + ':' + PORT);
  console.log('  data:        ' + DATA_FILE);
  console.log('  identity by: ' + TS_ORIGIN + '/me');
  console.log('  characters:  ' + Object.keys(DATA.characters).length);
});

module.exports = { server: server, _internals: { whoAmI: whoAmI } };
