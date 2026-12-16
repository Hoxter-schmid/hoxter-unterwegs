/* =====================================================================
   HOXTER – Google-Drive-Anbindung, Schritt 1: Tourenplan automatisch lesen
   - Nur LESEN (drive.readonly). Am bisherigen Programm ändert sich nichts.
   - Anmeldung über Google selbst; die App sieht kein Passwort.
   - Der Zugangsschlüssel gilt 1 Stunde und bleibt nur auf diesem Gerät.
   Benutzt aus index.html: load, store, toast, importTP, render, TP.
   ===================================================================== */
'use strict';
const HXD = (() => {
  // Lesen + eigene Dateien anlegen (nur für die Fotos; fremde Dateien bleiben schreibgeschützt)
  const SC_READ = 'https://www.googleapis.com/auth/drive.readonly', SC_FILE = 'https://www.googleapis.com/auth/drive.file';
  const SCOPE = SC_READ + ' ' + SC_FILE;
  const BUILTIN_CLIENT_ID = '1065318840704-e5j0ad5588q7ue59cj1k45p5uq72r2ot.apps.googleusercontent.com';   // Google Cloud Projekt „HOXTER Unterwegs“
  const API = 'https://www.googleapis.com/drive/v3/files';
  const FILE = 'tourenplaner.json';
  const POLL_MS = 3 * 60000;               // alle 3 Minuten nachsehen, solange die App offen ist

  let D = load('hxu_drive', {});           // { clientId, on, fileId, modified, checkedAt, token, exp, err }
  let gisP = null, busy = false;
  const save = () => store('hxu_drive', D);
  const clientId = () => String(D.clientId || BUILTIN_CLIENT_ID).trim();
  const tokenOk = () => !!D.token && D.exp > Date.now() + 60000;

  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!gisP) gisP = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = ok;
      s.onerror = () => { gisP = null; no(new Error('Google-Anmeldung nicht erreichbar – bist du offline?')); };
      document.head.appendChild(s);
    });
    return gisP;
  }

  /* Muss direkt aus einem Tippen kommen, sonst blockiert der Browser das Google-Fenster.
     Darum wird die Google-Bibliothek schon vorher geladen (preload). */
  function login() {
    if (!clientId()) return Promise.reject(new Error('Es fehlt noch die Client-ID (⚙ Einstellungen → Google Drive).'));
    const go = () => new Promise((ok, no) => {
      const tc = google.accounts.oauth2.initTokenClient({
        client_id: clientId(), scope: SCOPE, login_hint: D.mail || undefined,
        callback: r => {
          if (r.error) { no(new Error(r.error_description || r.error)); return; }
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, SC_READ)) { no(new Error('Der Zugriff auf Google Drive wurde nicht erlaubt.')); return; }
          D.file = google.accounts.oauth2.hasGrantedAllScopes(r, SC_FILE);
          D.token = r.access_token; D.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000; D.on = true; D.err = ''; save(); rememberMail(); ok();
        },
        error_callback: e => no(new Error(e && e.type === 'popup_closed' ? 'Anmeldung abgebrochen.'
          : e && e.type === 'popup_failed_to_open' ? 'Das Google-Fenster wurde blockiert. Bitte nochmal tippen.'
          : 'Anmeldung fehlgeschlagen.'))
      });
      tc.requestAccessToken({ prompt: D.on && D.file ? '' : 'consent' });
    });
    if (window.google && google.accounts && google.accounts.oauth2) return go();
    return loadGis().then(go);
  }

  async function api(url, opt = {}) {
    const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + D.token }, opt.headers || {}) }));
    if (r.status === 401) { D.token = ''; D.exp = 0; save(); const e = new Error('Anmeldung abgelaufen.'); e.auth = true; throw e; }
    if (!r.ok) { const e = new Error('Google Drive antwortet nicht (' + r.status + ').'); e.status = r.status; throw e; }
    return r;
  }

  // Konto merken (nur auf diesem Gerät), damit Google beim Erneuern nicht jedes Mal nach dem Konto fragt
  async function rememberMail() {
    if (D.mail || !tokenOk()) return;
    try { const m = (await (await api('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).json()).user.emailAddress; if (m && D.on) { D.mail = m; save(); } } catch (e) {}
  }

  // Die aktuelle tourenplaner.json = die zuletzt geänderte (der Tourenplaner speichert laufend)
  async function findFile() {
    const q = encodeURIComponent(`name='${FILE}' and trashed=false`);
    const j = await (await api(`${API}?q=${q}&orderBy=modifiedTime desc&pageSize=10&fields=files(id,modifiedTime)`)).json();
    return (j.files || [])[0] || null;
  }
  async function meta() {
    if (D.fileId) {
      try {
        const m = await (await api(`${API}/${D.fileId}?fields=id,modifiedTime,trashed`)).json();
        if (!m.trashed) return m;
      } catch (e) { if (e.status !== 404) throw e; }
    }
    const f = await findFile();
    if (!f) throw new Error('Die Datei tourenplaner.json wurde in deinem Google Drive nicht gefunden.');
    D.fileId = f.id; D.modified = ''; save();
    return f;
  }

  /* manual = vom Nutzer angetippt (darf das Google-Fenster öffnen, zeigt Meldungen) */
  async function sync(manual) {
    if (!D.on && !manual) return;
    if (busy) return;
    if (!tokenOk()) {
      if (!manual) { refreshUi(); return; }
      try { await login(); } catch (e) { D.err = e.message; save(); toast(e.message); refreshUi(); return; }
    }
    busy = true; refreshUi();
    try {
      const m = await meta();
      if (m.modifiedTime !== D.modified || !TP) {
        const txt = await (await api(`${API}/${D.fileId}?alt=media`)).text();
        if (importTP(txt, { auto: !manual })) D.modified = m.modifiedTime;
      } else if (manual) toast('Tourenplan ist aktuell ✓');
      D.checkedAt = Date.now(); D.err = '';
    } catch (e) {
      if (!e.auth) D.err = e.message;          // abgelaufene Anmeldung ist kein Fehler: einmal tippen genügt
      if (manual) toast(e.message);
    } finally { busy = false; save(); refreshUi(); }
  }

  function connect(newClientId) {
    if (newClientId != null && String(newClientId).trim() !== String(D.clientId || '')) {
      D = { clientId: String(newClientId).trim() }; save();   // neue Client-ID = neu anmelden
    }
    return sync(true);
  }
  function disconnect() {
    try { if (D.token && window.google) google.accounts.oauth2.revoke(D.token, () => {}); } catch (e) {}
    D = { clientId: D.clientId || '' }; save(); refreshUi();
    toast('Google Drive getrennt. Der Tourenplan auf dem Handy bleibt erhalten.');
  }

  function refreshUi() { try { if (!document.querySelector('#sheet .in')) render(); else if (document.querySelector('#drv-box')) document.querySelector('#drv-box').innerHTML = boxHtml(); } catch (e) {} }

  const t = ts => ts ? new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–';
  function statusText() {
    if (!clientId()) return 'Noch nicht eingerichtet.';
    if (!D.on) return 'Nicht verbunden.';
    if (busy) return 'Wird abgeglichen …';
    if (D.err) return '⚠ ' + D.err;
    return '✓ Verbunden · zuletzt geprüft ' + t(D.checkedAt) + (tokenOk() ? '' : ' · zum Aktualisieren einmal tippen');
  }
  // Inhalt des Bereichs „Google Drive“ in den Einstellungen
  function boxHtml() {
    const esc2 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let h = `<div class="hint" style="margin-top:0">${esc2(statusText())}</div><div class="stack">`;
    if (!clientId()) {
      h += `<input id="set-cid" placeholder="Client-ID … .apps.googleusercontent.com" autocomplete="off" spellcheck="false">
            <button class="btn pr" data-act="drive-connect">🔗 Speichern und verbinden</button>`;
    } else if (!D.on) {
      h += `<button class="btn pr" data-act="drive-connect">🔗 Mit Google Drive verbinden</button>`;
    } else {
      h += `<button class="btn" data-act="drive-sync">🔄 Jetzt aktualisieren</button>
            <button class="btn" data-act="drive-off">Verbindung trennen</button>`;
    }
    h += `</div>`;
    if (clientId() && !BUILTIN_CLIENT_ID) h += `<details><summary>Client-ID ändern</summary><input id="set-cid" value="${esc2(D.clientId || '')}" spellcheck="false" style="margin-top:6px"><div class="stack"><button class="btn" data-act="drive-connect">Speichern und verbinden</button></div></details>`;
    return h;
  }

  /* ---------------- Fotos für den Bogen ----------------
     Jedes Foto wird verkleinert (max. 1600 px), auf dem Handy zwischengespeichert und dann nach
     Google Drive geladen: Ordner „HOXTER Fotos“ / „<Termin-Nr> <Name>“. Der Bogen am Surface holt sie dort ab.
     Ohne Netz oder Anmeldung bleiben sie in der Warteschlange und gehen später raus. */
  const FROOT = 'HOXTER Fotos', FOLDER = 'application/vnd.google-apps.folder', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  let FC = load('hxu_fcount', {}), PEND = {}, upBusy = false, dbP = null;
  function db() {
    if (!dbP) dbP = new Promise((ok, no) => { const r = indexedDB.open('hxu_fotos', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'key' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    return dbP;
  }
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('q', mode), s = t.objectStore('q'), r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); };
  async function countPending() { const all = await tx('readonly', s => s.getAll()); PEND = {}; (all || []).forEach(x => { PEND[x.tid] = (PEND[x.tid] || 0) + 1; }); return all || []; }
  function shrink(f) {
    return new Promise((ok, no) => {
      const u = URL.createObjectURL(f), i = new Image();
      i.onload = () => { const s = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * s); c.height = Math.round(i.height * s); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('Bild')), 'image/jpeg', 0.85); };
      i.onerror = () => { URL.revokeObjectURL(u); no(new Error('Das Bild konnte nicht gelesen werden.')); };
      i.src = u;
    });
  }
  const q = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  async function findOrMake(name, parent, contains) {
    const cond = contains ? `name contains '${q(name)}'` : `name='${q(name)}'`;
    const j = await (await api(`${API}?q=${encodeURIComponent(`'${parent}' in parents and ${cond} and mimeType='${FOLDER}' and trashed=false`)}&fields=files(id,name)&orderBy=createdTime`)).json();
    const f = (j.files || []).find(x => !contains || x.name.split(' ')[0] === name);
    if (f) return f.id;
    return null;
  }
  async function mkFolder(name, parent) {
    return (await (await api(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) })).json()).id;
  }
  async function termFolder(tid, label) {
    const fc = load('hxu_fdirs', {}); if (fc[tid]) return fc[tid];
    const root = (await findOrMake(FROOT, 'root')) || await mkFolder(FROOT, 'root');
    const id = (await findOrMake(String(tid), root, true)) || await mkFolder((String(tid) + ' ' + String(label || '').replace(/[\\/:*?"<>|]+/g, ' ')).trim(), root);
    fc[tid] = id; store('hxu_fdirs', fc); return id;
  }
  async function upload(manual) {
    if (upBusy) return;
    const all = await countPending(); refreshUi();
    if (!all.length) return;
    if (!tokenOk() || !D.file) {
      if (!manual) return;
      try { await login(); } catch (e) { toast(e.message); return; }
      if (!D.file) { toast('Für die Fotos bitte beim Anmelden auch „Dateien erstellen“ erlauben.'); return; }
    }
    upBusy = true; refreshUi(); let n = 0;
    try {
      for (const x of all) {
        const dir = await termFolder(x.tid, x.label), b = 'hxf' + Date.now().toString(36);
        const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: x.name, parents: [dir] })}\r\n--${b}\r\nContent-Type: image/jpeg\r\n\r\n`, x.blob, `\r\n--${b}--`]);
        try { await api(`${UP}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body }); }
        catch (e) { if (e.status === 404) { const fc = load('hxu_fdirs', {}); delete fc[x.tid]; store('hxu_fdirs', fc); } throw e; }
        await tx('readwrite', s => s.delete(x.key));
        FC[x.tid] = (FC[x.tid] || 0) + 1; store('hxu_fcount', FC); n++;
      }
      toast('📷 ' + n + ' Foto' + (n === 1 ? '' : 's') + ' hochgeladen – im Bogen am Surface abrufbar');
    } catch (e) { if (manual || !e.auth) toast(n ? n + ' Fotos hochgeladen, der Rest folgt: ' + e.message : 'Fotos noch nicht hochgeladen: ' + e.message); }
    finally { upBusy = false; await countPending(); refreshUi(); }
  }
  async function addFotos(a, files) {
    let k = 0;
    for (const f of files) {
      try {
        const blob = await shrink(f), ts = new Date(), nm = 'Foto_' + ts.toISOString().slice(0, 19).replace(/[-:T]/g, '') + '_' + (++k) + '.jpg';
        await tx('readwrite', s => s.put({ key: Date.now() + '_' + k, tid: String(a.id), label: a.bv || a.customer || '', name: nm, blob }));
      } catch (e) { toast(e.message); }
    }
    await countPending(); refreshUi();
    if (k) toast('📷 ' + k + ' Foto' + (k === 1 ? '' : 's') + ' gespeichert' + (tokenOk() && D.file ? ' – wird hochgeladen …' : ' – zum Hochladen auf „⬆ hochladen“ tippen'));
    upload(false);
  }
  countPending().then(refreshUi).catch(() => {});
  window.addEventListener('online', () => upload(false));
  setInterval(() => upload(false), 60000);

  /* Automatik: beim Öffnen, beim Zurückkehren in die App und alle 3 Minuten */
  function auto(force) {
    if (!D.on || !tokenOk() || document.hidden) return;
    if (force || Date.now() - (D.checkedAt || 0) > 60000) sync(false);
  }
  if (clientId()) loadGis().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) auto(false); });
  window.addEventListener('online', () => auto(true));
  setInterval(() => auto(true), POLL_MS);
  setTimeout(() => auto(true), 300);
  setTimeout(rememberMail, 1500);
  HXAutoLogin({
    ready: () => D.on && D.file && !busy && !upBusy && !!(window.google && google.accounts && google.accounts.oauth2),
    exp: () => D.token ? D.exp || 0 : 0,
    login,
    allow: t => { const x = t.closest('[data-act]'); return x ? /^(status|done|goto|pack-range|day-ok|close)$/.test(x.dataset.act) : !t.closest('button') || !!t.closest('#prev,#next'); },
    done: was => { if (was) sync(false); upload(false); }
  });

  return {
    connect, disconnect, sync, boxHtml, addFotos, upload,
    fotoCount: id => FC[String(id)] || 0, fotoPending: id => PEND[String(id)] || 0, get uploading() { return upBusy; },
    preload: () => loadGis().catch(() => {}),
    get on() { return !!D.on; },
    get ready() { return !!clientId(); },
    get tokenOk() { return tokenOk(); },
    get busy() { return busy; },
    get checkedAt() { return D.checkedAt || 0; },
    get err() { return D.err || ''; },
  };
})();
