/* =====================================================================
   HOXTER – Aufträge einzeln speichern
   Jeder Auftrag ist eine eigene Datei „<Termin-Nr>.json“ im Ordner „Planer-Daten/Aufträge“:
     { v, id, termin: {…}, bogen: { file, status, … }, geloescht?, at, von }
   So können zwei Leute gleichzeitig speichern, ohne sich etwas wegzunehmen.
   tourenplaner.json bleibt die Gesamtliste (Handy, Sicherung, schneller Start) und wird daraus erneuert.
   Gelöschte Aufträge bleiben als Datei mit „geloescht“ stehen, damit jedes Gerät davon erfährt.
   ===================================================================== */
'use strict';
const HXAuftrag = (() => {
  const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const FOLDER = 'application/vnd.google-apps.folder', DIR = 'Aufträge', KEY = 'hx_adir';
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Kurze Prüfsumme, um Stände zu vergleichen
  const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; } return a.toString(36) + b.toString(36); };
  // Bremst Google (zu viele Anfragen) oder hakt es kurz: etwas warten und nochmal
  async function api(G, url, opt) {
    for (let i = 0; ; i++) {
      try { return await G.api(url, opt); }
      catch (e) { if (i >= 5 || !(e.status === 429 || e.status >= 500 || (e.status === 403 && /rate limit/i.test(e.message)))) throw e; await wait(Math.min(12000, 700 * 2 ** i) + Math.random() * 300); }
    }
  }
  const json = async (G, url, opt) => (await api(G, url, opt)).json();
  // Mehrere Dateien gleichzeitig, höchstens n auf einmal
  async function par(l, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, l.length) }, async () => { while (i < l.length) await fn(l[i++]); })); }

  async function ordner(G, parent, create) {
    const find = async () => (await G.list(`'${parent}' in parents and name='${DIR}' and mimeType='${FOLDER}' and trashed=false`, 'files(id,name)', 'createdTime'))[0];
    let f = await find();
    if (!f && create) { await json(G, API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: DIR, mimeType: FOLDER, parents: [parent] }) }).then(x => { f = x; }); f = (await find()) || f; }
    return f ? f.id : '';
  }
  /* Alle Dateien: { Termin-Nr: [Datei-ID, geändert am] }. seit = nur was danach geändert wurde.
     Gibt es zu einem Auftrag zwei Dateien, gilt die zuletzt geänderte. */
  async function liste(G, dir, seit) {
    const out = {}; let tok = '';
    do {
      const p = new URLSearchParams({ q: `'${dir}' in parents and trashed=false` + (seit ? ` and modifiedTime > '${seit}'` : ''), fields: 'nextPageToken,files(id,name,modifiedTime)', pageSize: '1000' }); if (tok) p.set('pageToken', tok);
      const j = await json(G, API + '?' + p); tok = j.nextPageToken || '';
      (j.files || []).forEach(f => { const m = /^(\d+)\.json$/.exec(f.name); if (!m) return; const o = out[m[1]]; if (!o || f.modifiedTime > o[1] || (f.modifiedTime === o[1] && f.id < o[0])) out[m[1]] = [f.id, f.modifiedTime]; });
    } while (tok);
    return out;
  }
  const lesen = async (G, fid) => JSON.parse(await (await api(G, `${API}/${fid}?alt=media`, { cache: 'no-store' })).text());
  // Gibt es die Datei noch? → geändert am, sonst ''
  async function da(G, fid) { try { const m = await json(G, `${API}/${fid}?fields=id,modifiedTime,trashed`); return m.trashed ? '' : m.modifiedTime; } catch (e) { if (e.status === 404) return ''; throw e; } }
  async function schreiben(G, dir, id, fid, obj) {
    const txt = JSON.stringify(obj, null, 1);
    if (fid) {
      try { const r = await json(G, `${UP}/${fid}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: txt }); return [r.id, r.modifiedTime]; }
      catch (e) { if (e.status !== 404) throw e; }          // Datei ist weg: neu anlegen
    }
    const b = 'hxa' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: id + '.json', parents: [dir] })}\r\n--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`, txt, `\r\n--${b}--`]);
    const r = await json(G, `${UP}?uploadType=multipart&fields=id,modifiedTime`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
    return [r.id, r.modifiedTime];
  }

  /* ---- Für den Bogen: genau einen Auftrag lesen oder ändern ---- */
  const merken = dir => { try { localStorage.setItem(KEY, dir); } catch (e) {} };
  async function finden(G, id) {
    let dir = localStorage.getItem(KEY) || '';
    if (!dir) {
      const t = (await G.list("name='tourenplaner.json' and trashed=false"))[0]; if (!t || !t.parents) return null;
      dir = await ordner(G, t.parents[0], false); if (!dir) return null; merken(dir);
    }
    try { return (await liste1(G, dir, id)) || null; } catch (e) { if (e.status === 404) localStorage.removeItem(KEY); throw e; }
  }
  const liste1 = async (G, dir, id) => { const f = (await G.list(`'${dir}' in parents and name='${id}.json' and trashed=false`))[0]; return f && { fid: f.id, dir }; };
  let Q = Promise.resolve();                               // nacheinander, damit sich zwei Speichervorgänge nicht überholen
  const holen = async (G, id) => { if (!/^\d+$/.test(id)) return null; const f = await finden(G, id); return f ? lesen(G, f.fid) : null; };
  // fn(auftrag) ändert den Auftrag; gibt es false zurück, wird nicht geschrieben
  function aendern(G, id, fn) {
    const p = Q.then(async () => {
      if (!/^\d+$/.test(id)) return null;
      const f = await finden(G, id); if (!f) return null;
      const d = await lesen(G, f.fid); if (d.geloescht || fn(d) === false) return d;
      d.at = Date.now(); await schreiben(G, f.dir, id, f.fid, d); return d;
    });
    Q = p.catch(() => {}); return p;
  }
  return { hash, par, ordner, liste, lesen, da, schreiben, merken, holen, aendern };
})();
