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

  // Hauptordner = der Ordner, in dem „Planer-Daten/tourenplaner.json“ liegt
  let rootP = null;
  function rootId() {
    if (!rootP) rootP = (async () => {
      const c = localStorage.getItem('hxb_root');
      if (c) { try { const m = await G.meta(c, 'id,trashed'); if (!m.trashed) return c; } catch (e) { if (e.auth || !e.status) throw e; } }
      const f = (await G.list("name='tourenplaner.json' and trashed=false"))[0];
      if (!f) throw fail('NotFoundError', 'tourenplaner.json wurde in Google Drive nicht gefunden.');
      const p = (await G.meta(f.parents[0], 'parents')).parents[0];
      localStorage.setItem('hxb_root', p);
      return p;
    })().catch(e => { rootP = null; throw e; });
    return rootP;
  }

  class Dir {
    constructor(name, id) { this.kind = 'directory'; this.name = name; this._id = id; }
    async id() { if (typeof this._id === 'function') this._id = await this._id(); return this._id; }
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
    async getFileHandle(name, o = {}) {
      const f = await this._find(name, false);
      if (!f && !o.create) throw fail('NotFoundError', name);
      return new FH(name, f && f.id, this, f);
    }
    async removeEntry(name) {
      const f = (await this._find(name, false)) || (await this._find(name, true));
      if (!f) throw fail('NotFoundError', name);
      await G.trash(f.id);
    }
    async *entries() {
      const id = await this.id(); let files = [], tok = '';
      do {
        const p = new URLSearchParams({ q: `'${id}' in parents and trashed=false`, fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,size)', pageSize: '1000' });
        if (tok) p.set('pageToken', tok);
        const j = await (await G.api(API + '?' + p)).json();
        files = files.concat(j.files || []); tok = j.nextPageToken;
      } while (tok);
      const hs = files.map(f => f.mimeType === FOLDER ? new Dir(f.name, f.id) : new FH(f.name, f.id, this, f));
      // Anfang jeder Bogen-Datei parallel laden (für die Liste „Bogen öffnen“)
      const js = hs.filter(h => h.kind === 'file' && /\.json$/i.test(h.name)); let i = 0;
      await Promise.all(Array.from({ length: 8 }, async () => {
        while (i < js.length) { const h = js[i++]; try { h._head = await (await G.api(`${API}/${h._fid}?alt=media`, { headers: { Range: 'bytes=0-5999' } })).text(); } catch (e) {} }
      }));
      for (const h of hs) yield [h.name, h];
    }
    async *values() { for await (const [, h] of this.entries()) yield h; }
  }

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

  const ROOT = new Dir('Google Drive', rootId);
  window.hxDirGet = async () => ROOT;
  window.HXROOT = ROOT;

  // Wird am Ende des Bogens aufgerufen: Knopf „Speicherordner“ wird zu „Google Drive“
  window.hxBogenAfter = function () {
    const b = document.getElementById('dirbtn'), c = document.getElementById('dirclr');
    updDir = function () {
      b.textContent = G.tokenOk() ? '✓ Google Drive' : '🔗 Mit Google Drive verbinden';
      b.title = G.tokenOk() ? 'Gespeichert wird automatisch in Google Drive' : 'Anmelden, damit der Bogen in Google Drive gespeichert wird';
      b.style.color = G.tokenOk() ? '#1b7a2f' : '#b00020'; b.style.borderColor = b.style.color; c.hidden = true;
    };
    const after = async () => {
      updDir(); dirH = ROOT;
      try { await linkFolder(); } catch (e) {}
      try { await autoFile(true); } catch (e) {}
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
    G.loadGis().catch(() => {});
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    updDir();
    if (!G.tokenOk()) st(G.on ? 'Die Google-Anmeldung ist abgelaufen. Oben „Mit Google Drive verbinden“ tippen – bis dahin bleibt alles auf diesem Gerät.' : 'Einmal oben „Mit Google Drive verbinden“ tippen, dann speichert der Bogen automatisch.');
  };
})();
