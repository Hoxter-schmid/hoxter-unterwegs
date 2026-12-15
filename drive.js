/* =====================================================================
   HOXTER – Google-Drive-Anbindung, Schritt 1: Tourenplan automatisch lesen
   - Nur LESEN (drive.readonly). Am bisherigen Programm ändert sich nichts.
   - Anmeldung über Google selbst; die App sieht kein Passwort.
   - Der Zugangsschlüssel gilt 1 Stunde und bleibt nur auf diesem Gerät.
   Benutzt aus index.html: load, store, toast, importTP, render, TP.
   ===================================================================== */
'use strict';
const HXD = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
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
        client_id: clientId(), scope: SCOPE,
        callback: r => {
          if (r.error) { no(new Error(r.error_description || r.error)); return; }
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) { no(new Error('Der Zugriff auf Google Drive wurde nicht erlaubt.')); return; }
          D.token = r.access_token; D.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000; D.on = true; D.err = ''; save(); ok();
        },
        error_callback: e => no(new Error(e && e.type === 'popup_closed' ? 'Anmeldung abgebrochen.'
          : e && e.type === 'popup_failed_to_open' ? 'Das Google-Fenster wurde blockiert. Bitte nochmal tippen.'
          : 'Anmeldung fehlgeschlagen.'))
      });
      tc.requestAccessToken({ prompt: D.on ? '' : 'consent' });
    });
    if (window.google && google.accounts && google.accounts.oauth2) return go();
    return loadGis().then(go);
  }

  async function api(url) {
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + D.token } });
    if (r.status === 401) { D.token = ''; D.exp = 0; save(); const e = new Error('Anmeldung abgelaufen.'); e.auth = true; throw e; }
    if (!r.ok) { const e = new Error('Google Drive antwortet nicht (' + r.status + ').'); e.status = r.status; throw e; }
    return r;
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

  return {
    connect, disconnect, sync, boxHtml,
    preload: () => loadGis().catch(() => {}),
    get on() { return !!D.on; },
    get ready() { return !!clientId(); },
    get tokenOk() { return tokenOk(); },
    get busy() { return busy; },
    get checkedAt() { return D.checkedAt || 0; },
    get err() { return D.err || ''; },
  };
})();
