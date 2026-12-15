/* =====================================================================
   HOXTER – kleine Google-Drive-Bibliothek (Lesen UND Schreiben)
   Anmeldung über Google selbst; die App sieht kein Passwort.
   Der Zugangsschlüssel gilt 1 Stunde und bleibt nur auf diesem Gerät.
   ===================================================================== */
'use strict';
function GDrive({ clientId, scope, key }) {
  const API = 'https://www.googleapis.com/drive/v3/files';
  const UP = 'https://www.googleapis.com/upload/drive/v3/files';
  let S = {}; try { S = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(S)); } catch (e) {} };
  const tokenOk = () => !!S.token && S.exp > Date.now() + 60000;
  let gisP = null;

  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!gisP) gisP = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok;
      s.onerror = () => { gisP = null; no(new Error('Google-Anmeldung nicht erreichbar – bist du offline?')); };
      document.head.appendChild(s);
    });
    return gisP;
  }
  /* Direkt aus einem Klick aufrufen, sonst blockiert der Browser das Google-Fenster. */
  function login() {
    const go = () => new Promise((ok, no) => {
      google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope,
        callback: r => {
          if (r.error) return no(new Error(r.error_description || r.error));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, scope)) return no(new Error('Der Zugriff auf Google Drive wurde nicht vollständig erlaubt. Bitte beim Anmelden alle Häkchen setzen.'));
          S.token = r.access_token; S.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000; S.on = true; save(); ok();
        },
        error_callback: e => no(new Error(e && e.type === 'popup_closed' ? 'Anmeldung abgebrochen.'
          : e && e.type === 'popup_failed_to_open' ? 'Das Google-Fenster wurde blockiert. Bitte nochmal klicken.' : 'Anmeldung fehlgeschlagen.'))
      }).requestAccessToken({ prompt: S.on ? '' : 'consent' });
    });
    return (window.google && google.accounts && google.accounts.oauth2) ? go() : loadGis().then(go);
  }
  function logout() {
    try { if (S.token && window.google) google.accounts.oauth2.revoke(S.token, () => {}); } catch (e) {}
    S = {}; save();
  }
  async function api(url, opt = {}) {
    if (!tokenOk()) { const e = new Error('Nicht angemeldet.'); e.auth = true; throw e; }
    const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + S.token }, opt.headers || {}) }));
    if (r.status === 401) { S.token = ''; S.exp = 0; save(); const e = new Error('Anmeldung abgelaufen.'); e.auth = true; throw e; }
    if (!r.ok) { let m = ''; try { m = (await r.json()).error.message; } catch (x) {} const e = new Error('Google Drive: ' + (m || 'Fehler ' + r.status)); e.status = r.status; throw e; }
    return r;
  }
  const json = async (url, opt) => (await api(url, opt)).json();
  const qs = o => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

  return {
    loadGis, login, logout, tokenOk, api,
    get on() { return !!S.on; },
    list: (q, fields = 'files(id,name,modifiedTime,parents)', orderBy = 'modifiedTime desc') =>
      json(API + '?' + qs({ q, fields, orderBy, pageSize: 100 })).then(j => j.files || []),
    meta: (id, fields = 'id,name,modifiedTime,trashed,parents') => json(`${API}/${id}?fields=${fields}`),
    readText: async id => (await api(`${API}/${id}?alt=media`, { cache: 'no-store' })).text(),
    writeText: (id, text) => json(`${UP}/${id}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: text }),
    copy: (id, name, parent) => json(`${API}/${id}/copy?fields=id,name`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parents: [parent] }) }),
    trash: id => json(`${API}/${id}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }),
    async folder(parent, name, create) {
      const f = (await this.list(`'${parent}' in parents and name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false`, 'files(id,name)', 'name'))[0];
      if (f || !create) return f || null;
      return json(`${API}?fields=id,name`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }) });
    }
  };
}
