'use strict';
/* HOXTER Bogen – Google Drive statt Speicherordner.
   Der Bogen arbeitet weiter mit „Ordnern“ und „Dateien“ wie bisher (Bogen-Dateien, PDF Kunde,
   PDF Innendienst, Papierkorb, bogen_status.json, hoxter_listen.json). Diese Datei bildet sie auf
   denselben Ordner in Google Drive ab, in dem auch „Planer-Daten“ liegt. Anmeldung wie im Planer. */
(function () {
  const G = GDrive({ clientId: '1065318840704-e5j0ad5588q7ue59cj1k45p5uq72r2ot.apps.googleusercontent.com', scope: 'https://www.googleapis.com/auth/drive', key: 'hxp_drive' });
  window.HXG = G;
  const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files', FOLDER = 'application/vnd.google-apps.folder';
  const q = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const fail = (name, msg) => { const e = new Error(msg); e.name = name; return e; };
  const inP = ids => ids.length > 1 ? '(' + ids.map(i => `'${i}' in parents`).join(' or ') + ')' : `'${ids[0]}' in parents`;

  // Hauptordner = der Ordner, in dem „Planer-Daten/tourenplaner.json“ liegt
  let rootP = null;
  function rootId() {
    if (!rootP) rootP = (async () => {
      const c = localStorage.getItem('hxb_root');
      if (c) { try { const m = await G.meta(c, 'id,trashed'); if (!m.trashed) return c; } catch (e) { if (e.auth || !e.status) throw e; } }
      const f = (await G.list("name='tourenplaner.json' and trashed=false"))[0];
      if (!f) throw fail('NotFoundError', 'tourenplaner.json wurde in Google Drive nicht gefunden.');
      const p = ((await G.meta(f.parents[0], 'parents')).parents || [])[0];
      if (!p) throw fail('NotFoundError', 'Der gemeinsame HOXTER-Ordner ist für dieses Google-Konto nicht freigegeben. Bitte den ganzen Ordner freigeben, nicht nur „Planer-Daten“.');
      localStorage.setItem('hxb_root', p);
      return p;
    })().catch(e => { rootP = null; throw e; });
    return rootP;
  }

  class Dir {
    constructor(name, id) { this.kind = 'directory'; this.name = name; this._id = id; }
    async id() { if (typeof this._id === 'function') this._id = await this._id(); return this._id; }
    async ids() { return [await this.id()]; }
    async queryPermission() { return G.tokenOk() ? 'granted' : 'prompt'; }
    async requestPermission() {
      if (G.tokenOk()) return 'granted';
      try { await G.login(); window.dispatchEvent(new Event('hx-login')); return 'granted'; } catch (e) { return 'denied'; }
    }
    async _find(name, folder) {
      return (await G.list(`'${await this.id()}' in parents and name='${q(name)}' and trashed=false and mimeType${folder ? '=' : '!='}'${FOLDER}'`, 'files(id,name,modifiedTime,size)', 'modifiedTime desc'))[0];
    }
    async getDirectoryHandle(name, o = {}) {
      let f = await this._find(name, true);
      if (!f) { if (!o.create) throw fail('NotFoundError', name); f = await G.folder(await this.id(), name, true); }
      return new Dir(name, f.id);
    }
    // fid: genau diese Datei nehmen, auch wenn es eine zweite mit demselben Namen gibt (gelöschte zählen nicht)
    async _exact(name, fid) {
      if (fid) { try { const m = await G.meta(fid, 'id,name,modifiedTime,size,trashed'); if (!m.trashed && m.name === name) return m; } catch (e) { if (e.status !== 404) throw e; } }
      return this._find(name, false);
    }
    async getFileHandle(name, o = {}) {
      const f = await this._exact(name, o.fid);
      if (!f && !o.create) throw fail('NotFoundError', name);
      return new FH(name, f && f.id, this, f);
    }
    async removeEntry(name, o = {}) {
      const f = (await this._exact(name, o.fid)) || (await this._find(name, true));
      if (!f) throw fail('NotFoundError', name);
      CREATING.delete(await this.id() + '/' + name);
      await G.trash(f.id);
    }
    async *entries(known) {   // known(f): Angaben zu dieser Datei sind schon bekannt, nichts laden
      const ids = await this.ids(); let files = [], tok = ''; if (!ids.length) return;
      do {
        const p = new URLSearchParams({ q: inP(ids) + ' and trashed=false', fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,size)', pageSize: '1000' });
        if (tok) p.set('pageToken', tok);
        const j = await (await G.api(API + '?' + p)).json();
        files = files.concat(j.files || []); tok = j.nextPageToken;
      } while (tok);
      const hs = files.map(f => f.mimeType === FOLDER ? new Dir(f.name, f.id) : new FH(f.name, f.id, this, f));
      // Anfang jeder Bogen-Datei parallel laden (für die Liste „Bogen öffnen“)
      const js = hs.filter(h => h.kind === 'file' && /\.json$/i.test(h.name) && !(known && known(h._m))); let i = 0;
      await Promise.all(Array.from({ length: 8 }, async () => {
        while (i < js.length) { const h = js[i++]; try { h._head = await (await G.api(`${API}/${h._fid}?alt=media`, { cache: 'no-store', headers: { Range: 'bytes=0-5999' } })).text(); } catch (e) {} }
      }));
      for (const h of hs) yield [h.name, h];
    }
    async *values() { for await (const [, h] of this.entries()) yield h; }
  }

  /* Zwei Speichervorgänge fast gleichzeitig dürfen eine neue Datei nicht zweimal anlegen:
     Der zweite wartet auf den ersten und überschreibt dann dieselbe Datei. */
  const CREATING = new Map();

  class FH {
    constructor(name, id, dir, meta) { this.kind = 'file'; this.name = name; this._fid = id; this._dir = dir; this._m = meta || {}; }
    async getFile() {
      if (!this._fid) throw fail('NotFoundError', this.name);
      const id = this._fid, self = this, full = () => G.api(`${API}/${id}?alt=media`, { cache: 'no-store' });
      return {
        name: this.name, lastModified: Date.parse(this._m.modifiedTime) || Date.now(), size: +this._m.size || 0,
        text: async () => (await full()).text(),
        arrayBuffer: async () => (await full()).arrayBuffer(),
        slice: (a, b) => ({ text: async () => (a === 0 && self._head != null && b <= 6000) ? self._head : (await G.api(`${API}/${id}?alt=media`, { headers: { Range: `bytes=${a}-${b - 1}` } })).text() })
      };
    }
    async createWritable() {
      const parts = [], self = this;
      return { write: async d => { parts.push(d); }, close: async () => { await self._put(new Blob(parts)); } };
    }
    async _put(blob) {
      if (this._fid) return this._send(blob);
      const key = await this._dir.id() + '/' + this.name, before = CREATING.get(key);
      const p = (async () => {
        if (before) { const id = await before.catch(() => ''); if (id) this._fid = id; }
        await this._send(blob); return this._fid;
      })();
      CREATING.set(key, p);
      const free = () => setTimeout(() => { if (CREATING.get(key) === p) CREATING.delete(key); }, 30000);
      p.then(free, () => { if (CREATING.get(key) === p) CREATING.delete(key); });
      await p;
    }
    async _send(blob) {
      const type = /\.json$/i.test(this.name) ? 'application/json' : /\.pdf$/i.test(this.name) ? 'application/pdf' : (blob.type || 'application/octet-stream');
      if (this._fid) {
        this._m = await (await G.api(`${UP}/${this._fid}?uploadType=media&fields=id,modifiedTime,size`, { method: 'PATCH', headers: { 'Content-Type': type }, body: blob })).json();
        return;
      }
      const b = 'hx' + Date.now().toString(36), meta = { name: this.name, parents: [await this._dir.id()] };
      const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`, blob, `\r\n--${b}--`]);
      this._m = await (await G.api(`${UP}?uploadType=multipart&fields=id,modifiedTime,size`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body })).json();
      this._fid = this._m.id;
    }
  }

  /* Jahresordner (Wunsch 02.01.2027): Bögen und PDFs liegen nach dem Datum im Dateinamen unter
     „HOXTER/<Jahr>/…“, alte Jahre unter „HOXTER/Archiv/<Jahr>/…“. Gesucht wird immer in allen Jahren und
     im früheren Platz „Daten/…“. Ein neues Jahr legt die App selbst an. Ist der HOXTER-Ordner für das
     Konto nicht sichtbar, bleibt alles wie früher in „Daten“. */
  const JAHR = ['Bogen-Dateien', 'PDF Kunde', 'PDF Innendienst'], JKEY = 'hxb_jahre';
  let jP = null, jAt = 0, legeQ = Promise.resolve();
  async function jahreLaden() {
    const daten = await rootId(), hox = ((await G.meta(daten, 'parents')).parents || [])[0] || '';
    const unter = async ids => ids.length ? G.list(`${inP(ids)} and mimeType='${FOLDER}' and trashed=false`, 'files(id,name,parents)', 'createdTime') : [];
    const oben = hox ? await unter([hox]) : [], istJahr = f => /^20\d\d$/.test(f.name);
    const jahre = oben.filter(istJahr).concat((await unter(oben.filter(f => f.name === 'Archiv').map(f => f.id))).filter(istJahr)).map(f => [f.name, f.id]);
    const plaetze = jahre.concat([['', daten]]), kinder = await unter(plaetze.map(x => x[1])), dirs = {};
    for (const k of JAHR) dirs[k] = plaetze.flatMap(([j, id]) => kinder.filter(f => f.name === k && f.parents[0] === id).map(f => [j, f.id]));
    const s = { daten, hox, jahre, dirs };
    try { localStorage.setItem(JKEY, JSON.stringify(s)); } catch (e) {}
    return s;
  }
  // frisch: neu nachsehen, wenn der letzte Blick älter als eine halbe Minute ist
  function jahre(frisch) {
    if (frisch ? Date.now() - jAt > 30000 : !jP) {
      const neu = () => { jAt = Date.now(); return jahreLaden(); };
      const p = jP = frisch ? neu() : rootId().then(id => { let c = null; try { c = JSON.parse(localStorage.getItem(JKEY)); } catch (e) {} return c && c.daten === id ? c : neu(); });
      p.catch(() => { if (jP === p) { jP = null; jAt = 0; } });
    }
    return jP;
  }
  function jahrVon(name) {
    const heute = new Date().getFullYear(), m = /(20\d\d)-\d\d-\d\d/.exec(name), j = m ? +m[1] : heute;
    return String(j < 2020 || j > heute + 1 ? heute : j);   // vertipptes Jahr: lieber ins laufende
  }
  // Ordner für ein Jahr holen oder anlegen; nacheinander, damit nichts doppelt entsteht
  function ordnerFuer(art, jahr) {
    const p = legeQ.then(async () => {
      const treffer = s => (s.dirs[art].find(x => x[0] === (s.hox ? jahr : '')) || [])[1];
      let s = await jahre(), id = treffer(s); if (id) return id;
      s = await jahre(true); id = treffer(s); if (id) return id;
      const eltern = !s.hox ? s.daten : (s.jahre.find(x => x[0] === jahr) || [])[1] || (await G.folder(s.hox, jahr, true)).id;
      id = (await G.folder(eltern, art, true)).id;
      jAt = 0; await jahre(true); return id;
    });
    legeQ = p.catch(() => {}); return p;
  }
  class JahrDir extends Dir {
    constructor(art) { super(art, () => ordnerFuer(art, jahrVon(''))); }
    async ids() { return (await jahre(true)).dirs[this.name].map(x => x[1]); }
    async _find(name, folder) {
      if (folder) return null;
      const suche = async s => { const ids = s.dirs[this.name].map(x => x[1]); return ids.length ? (await G.list(`${inP(ids)} and name='${q(name)}' and trashed=false and mimeType!='${FOLDER}'`, 'files(id,name,modifiedTime,size)', 'modifiedTime desc'))[0] : null; };
      const a = await jahre(); let f = null;
      try { f = await suche(a); } catch (e) { if (e.status !== 404) throw e; jAt = 0; }   // gemerkter Ordner ist weg
      if (f) return f;
      jAt = 0; return suche(await jahre(true));   // nicht gefunden: Ordner neu ansehen, vielleicht wurde archiviert
    }
    async getFileHandle(name, o = {}) {
      const f = await this._exact(name, o.fid);
      if (!f && !o.create) throw fail('NotFoundError', name);
      return new FH(name, f && f.id, new Dir(this.name, () => ordnerFuer(this.name, jahrVon(name))), f);
    }
    async removeEntry(name, o = {}) {
      const f = await this._exact(name, o.fid); if (!f) throw fail('NotFoundError', name);
      for (const k of [...CREATING.keys()]) if (k.endsWith('/' + name)) CREATING.delete(k);
      await G.trash(f.id);
    }
  }
  class Wurzel extends Dir {
    async getDirectoryHandle(name, o) { return JAHR.includes(name) ? new JahrDir(name) : super.getDirectoryHandle(name, o); }
  }

  /* Fotos vom Handy: Google Drive „HOXTER Fotos/<Termin-Nr> …“ – neue Bilder erscheinen unter „Fotos“
     und werden mit einem Tipp in den Bogen übernommen (verkleinert wie bisher). */
  function hxFotos() {
    const th = document.getElementById('thumbs'), box = document.createElement('div');
    box.id = 'hxfoto'; box.style.cssText = 'margin-top:12px'; th.after(box);
    const cache = {}; let busy = false, last = '';
    const taken = () => new Set(photos.map(p => p.src).filter(Boolean));
    async function list() {
      if (!bogenTermin) return null;
      const roots = await G.list(`name='HOXTER Fotos' and mimeType='${FOLDER}' and trashed=false`, 'files(id)', 'createdTime');   // jeder Techniker hat seinen eigenen Foto-Ordner
      if (!roots.length) return [];
      let dirs = [], out = [];
      for (const root of roots) dirs = dirs.concat((await G.list(`'${root.id}' in parents and name contains '${q(bogenTermin)}' and mimeType='${FOLDER}' and trashed=false`, 'files(id,name)', 'createdTime')).filter(d => d.name.split(' ')[0] === String(bogenTermin)));
      for (const d of dirs) out = out.concat(await G.list(`'${d.id}' in parents and mimeType contains 'image/' and trashed=false`, 'files(id,name,createdTime)', 'createdTime'));
      return out;
    }
    async function blobOf(id) { if (!cache[id]) cache[id] = (await G.api(`${API}/${id}?alt=media`)).blob(); return cache[id]; }
    async function take(f) {
      const b = await blobOf(f.id), p = await shrink(new File([b], f.name, { type: b.type || 'image/jpeg' }));
      p.src = f.id; photos.push(p); drawThumbs();
    }
    async function refresh(force) {
      if (busy || document.hidden || !G.tokenOk() || !navigator.onLine) { if (!bogenTermin) box.innerHTML = ''; return; }
      if (!bogenTermin) { box.innerHTML = ''; return; }
      busy = true;
      try {
        const fs = await list(), have = taken(), neu = (fs || []).filter(f => !have.has(f.id)), key = bogenTermin + '|' + neu.map(f => f.id).join(',');
        if (key === last && !force) return; last = key;
        box.innerHTML = '';
        if (!fs || !fs.length) { box.innerHTML = '<div style="font-size:13px;color:var(--mut)">📱 Noch keine Fotos vom Handy zu diesem Termin (Handy-App → „📷 Fotos für den Bogen“).</div>'; return; }
        const h = document.createElement('div'); h.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-weight:700';
        h.textContent = neu.length ? `📱 ${neu.length} neue${neu.length === 1 ? 's' : ''} Foto${neu.length === 1 ? '' : 's'} vom Handy – antippen zum Übernehmen` : `📱 Alle ${fs.length} Handy-Fotos sind im Bogen ✓`;
        if (neu.length > 1) { const all = document.createElement('button'); all.type = 'button'; all.className = 'btn small'; all.textContent = 'Alle übernehmen';
          all.onclick = async () => { all.disabled = true; for (const f of neu) { try { await take(f); } catch (e) {} } refresh(true); }; h.append(all); }
        box.append(h);
        const g = document.createElement('div'); g.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:8px';
        for (const f of neu) {
          const d = document.createElement('div'); d.className = 'th'; d.style.cssText = 'cursor:pointer;outline:3px dashed #3b82f6;outline-offset:-3px'; d.title = 'Antippen: in den Bogen übernehmen';
          const im = new Image(); blobOf(f.id).then(b => { im.src = URL.createObjectURL(b); }).catch(() => {});
          d.append(im); d.onclick = async () => { d.style.opacity = '.4'; try { await take(f); } catch (e) { st('Foto konnte nicht geladen werden.'); } refresh(true); };
          g.append(d);
        }
        box.append(g);
      } catch (e) { console.warn('Handy-Fotos', e); }
      finally { busy = false; }
    }
    setInterval(() => refresh(false), 15000);
    window.addEventListener('focus', () => refresh(false));
    window.addEventListener('hx-login', () => refresh(true));
    window.hxFotoRefresh = refresh;
    window.addEventListener('hashchange', () => setTimeout(() => refresh(true), 2500));
    setTimeout(() => refresh(true), 1500);
  }

  const ROOT = new Wurzel('Google Drive', rootId);
  window.hxDirGet = async () => ROOT;
  window.HXROOT = ROOT;

  /* Bogen geöffnet, ohne dass vorher der Planer lief: Team aus Google Drive holen, damit der richtige Name im Bogen steht */
  async function whoAmI() {
    if (localStorage.getItem('hx_me')) return;
    try {
      const f = (await G.list("name='tourenplaner.json' and trashed=false"))[0]; if (!f) return;
      HXTeam.keep(HXTeam.list(JSON.parse(await G.readText(f.id)))); if (window.hxTechNeu) window.hxTechNeu();
    } catch (e) { console.warn('Techniker', e); }
  }

  // Wird am Ende des Bogens aufgerufen: Knopf „Speicherordner“ wird zu „Google Drive“
  window.hxBogenAfter = function () {
    const b = document.getElementById('dirbtn'), c = document.getElementById('dirclr');
    updDir = function () {
      b.textContent = G.tokenOk() ? '✓ Google Drive' : '🔗 Mit Google Drive verbinden';
      b.title = G.tokenOk() ? 'Gespeichert wird automatisch in Google Drive' : 'Anmelden, damit der Bogen in Google Drive gespeichert wird';
      b.style.color = G.tokenOk() ? '#1b7a2f' : '#b00020'; b.style.borderColor = b.style.color; c.hidden = true;
    };
    let afterP = null;
    const after = () => afterP || (afterP = doAfter().finally(() => { afterP = null; }));
    const doAfter = async () => {
      updDir(); dirH = ROOT; whoAmI();
      try { await linkFolder(); } catch (e) {}
      try { await auftragZu(); await autoFile(true); } catch (e) {}
      HXArtikel.sync(G);   // Artikelliste für die Teile-Auswahl
      try { window.hxFotoRefresh(true); } catch (e) {}
      setTimeout(() => { if (G.tokenOk() && navigator.onLine) listBoegen().catch(() => {}); }, 8000);   // Liste „Bogen öffnen“ still vorbereiten
      st('Mit Google Drive verbunden – der Bogen wird automatisch gespeichert.');
    };
    b.onclick = async () => {
      if (G.tokenOk()) { st('Der Bogen wird automatisch in Google Drive gespeichert (Ordner „Bogen-Dateien“).'); return; }
      try { await G.login(); await after(); } catch (e) { st(e.message || 'Anmeldung fehlgeschlagen.'); }
    };
    window.addEventListener('hx-login', after);
    // Nachholen, was ohne Internet/Anmeldung nicht gespeichert werden konnte
    setInterval(() => { updDir(); if (G.tokenOk() && navigator.onLine) autoFile(); }, 60000);
    window.addEventListener('online', () => { if (G.tokenOk()) autoFile(); });
    hxFotos();
    // Anmeldung kurz vor Ablauf erneuern – nie, solange der Kunde die Vorschau zum Unterschreiben vor sich hat
    const shown = id => { const x = document.getElementById(id); return !!x && getComputedStyle(x).display !== 'none'; };
    HXAutoLogin({
      ready: () => G.on && !!(window.google && google.accounts && google.accounts.oauth2),
      exp: () => G.exp, login: () => G.login(),
      allow: t => !shown('prev') && !shown('olist') && (!t.closest('button') || !!t.closest('#themebtn,#statusbtn,#tpladd')) && !t.closest('#hxfoto'),
      done: was => { if (was) after(); else updDir(); }
    });
    G.loadGis().catch(() => {});
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    updDir();
    if (G.tokenOk() && navigator.onLine) { HXArtikel.sync(G); whoAmI(); setTimeout(() => auftragZu(), 400); }
    if (G.tokenOk()) setTimeout(() => { if (G.tokenOk() && navigator.onLine && dirH) listBoegen().catch(() => {}); }, 8000);
    if (!G.tokenOk()) st(G.on ? 'Die Google-Anmeldung ist abgelaufen. Oben „Mit Google Drive verbinden“ tippen – bis dahin bleibt alles auf diesem Gerät.' : 'Einmal oben „Mit Google Drive verbinden“ tippen, dann speichert der Bogen automatisch.');
  };
})();
