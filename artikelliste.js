/* =====================================================================
   HOXTER – Artikelliste aus Excel: liest „HOXTER Artikelliste.xlsx“ aus Google Drive (nur lesen).
   Der Techniker pflegt die Datei selbst. Ohne Internet gilt die zuletzt gelesene Fassung,
   ohne Datei die eingebaute Liste (artikel.js).
   ===================================================================== */
'use strict';
const HXArtikel = (() => {
  const KEY = 'hxp_artikel', NAME = 'HOXTER Artikelliste', FILES = 'https://www.googleapis.com/drive/v3/files';
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', GSHEET = 'application/vnd.google-apps.spreadsheet';
  const S = { src: 'eingebaut', n: 0, date: '', link: '', warn: [], err: '' };
  const builtin = () => typeof HX_ARTIKEL !== 'undefined' ? HX_ARTIKEL : [];
  function use(rows, src, more) { const w = HXTeile.setList(rows); Object.assign(S, { src, n: rows.length, date: '', link: '', warn: w, err: '' }, more); S.warn = ((more && more.warn) || []).concat(w); }
  const stored = () => { try { const c = JSON.parse(localStorage.getItem(KEY)); return c && Array.isArray(c.rows) && c.rows.length ? c : null; } catch (e) { return null; } };
  function start() { const c = stored(); if (c) use(c.rows, 'drive', { date: c.m, link: c.link, warn: c.w || [] }); else use(builtin(), 'eingebaut'); }

  /* ---- Excel-Datei (ZIP mit XML) ohne fremde Bibliothek lesen ---- */
  async function unzip(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf); let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Das ist keine Excel-Datei (.xlsx).');
    const out = new Map(); let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (!/^xl\/(sharedStrings|worksheets\/[^/]+)\.xml$/i.test(name)) continue;
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u8.slice(s, s + size);
      out.set(name, how ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw));
    }
    return out;
  }
  const kids = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  // Text einer Zelle, ohne Lautschrift-Zusätze
  const txt = n => kids(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const col = ref => [...ref.replace(/\d/g, '')].reduce((t, c) => t * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const clean = s => String(s == null ? '' : s).normalize('NFC').replace(/\u00a0/g, ' ').trim();
  // Alle Tabellenblätter als Text: [[{ no: Zeile, c: [Zellen] }, …], …]
  async function zellen(buf) {
    const z = await unzip(buf), xml = s => new DOMParser().parseFromString(s, 'application/xml');
    const ssx = [...z.keys()].find(k => /sharedStrings/i.test(k)), ss = ssx ? kids(xml(z.get(ssx)), 'si').map(txt) : [];
    return [...z.keys()].filter(k => /worksheets\//i.test(k)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(k => {
      let last = 0;
      return kids(xml(z.get(k)), 'row').map(r => {
        const no = +r.getAttribute('r') || last + 1, c = []; last = no; let next = 0;
        kids(r, 'c').forEach(x => {
          const ref = x.getAttribute('r'), i = ref ? col(ref) : next, t = x.getAttribute('t'), y = kids(x, 'v')[0]; next = i + 1;
          c[i] = clean(t === 's' ? ss[+(y || {}).textContent] : t === 'inlineStr' ? txt(x) : t === 'e' ? '' : y ? y.textContent : '');
        });
        return { no, c };
      });
    });
  }
  async function parse(buf) {
    for (const blatt of await zellen(buf)) {
      let H = null; const rows = [], warn = [];
      for (const { no, c } of blatt) {
        if (!H) {
          const find = re => c.findIndex(x => re.test(x || '')), nr = find(/^artikel-?\s?(nummer|nr\.?)$/i); if (nr < 0) { if (no > 15) break; continue; }
          H = [nr, find(/^bezeichnung$/i), find(/^teil$/i), find(/^ger(ä|ae)te?$/i), find(/^suchw(ö|oe)rter$/i)]; continue;
        }
        const f = H.map(i => (i < 0 ? '' : c[i] || '')); if (!f.some(Boolean)) continue;
        if (!f[0]) { warn.push(`Zeile ${no}${f[1] ? ' (' + f[1] + ')' : ''}: Artikelnummer fehlt`); continue; }
        rows.push(f.map((x, i) => i === 1 ? x.replace(/\s+/g, ' ') : x).concat(no));
      }
      if (H) { if (!rows.length) throw new Error('In der Artikelliste stehen keine Artikel.'); return { rows, warn }; }
    }
    throw new Error('Die Überschrift „Artikelnummer“ fehlt in der Artikelliste.');
  }

  // Gemeinsamer HOXTER-Ordner = Ordner über „Planer-Daten“
  async function home(G) {
    let r = localStorage.getItem('hxb_root');
    if (!r) try { const p = (JSON.parse(localStorage.getItem('hxp_cache')).meta || {}).parentId; r = p && ((await G.meta(p, 'parents')).parents || [])[0]; if (r) localStorage.setItem('hxb_root', r); } catch (e) { if (e.auth) throw e; }
    return r || '?';
  }
  /* Nachsehen, ob es eine neue Fassung gibt. Fehler halten die Bestellliste nie auf: dann gilt die letzte Fassung. */
  async function sync(G) {
    try {
      const all = await G.list(`name contains '${NAME}' and trashed=false`, 'files(id,name,modifiedTime,mimeType,webViewLink,ownedByMe,parents)'), haus = all.some(x => x.ownedByMe === false) ? await home(G) : '';
      const f = all.filter(x => x.ownedByMe !== false || (x.parents || []).includes(haus))   // eigene Datei oder die aus dem gemeinsamen HOXTER-Ordner
        .filter(x => new RegExp('^' + NAME + '(\\.xlsx)?$', 'i').test(x.name) && (x.mimeType === XLSX || x.mimeType === GSHEET || /\.xlsx$/i.test(x.name)))[0];
      if (!f) { try { localStorage.removeItem(KEY); } catch (e) {} use(builtin(), 'eingebaut'); return S; }
      const c = stored();
      if (c && c.id === f.id && c.m === f.modifiedTime) { S.err = ''; return S; }
      S.link = f.webViewLink || '';
      const r = await G.api(f.mimeType === GSHEET ? `${FILES}/${f.id}/export?mimeType=${encodeURIComponent(XLSX)}` : `${FILES}/${f.id}?alt=media`, { cache: 'no-store' });
      const { rows, warn } = await parse(await r.arrayBuffer());
      try { localStorage.setItem(KEY, JSON.stringify({ id: f.id, m: f.modifiedTime, link: f.webViewLink || '', rows, w: warn })); } catch (e) {}
      use(rows, 'drive', { date: f.modifiedTime, link: f.webViewLink || '', warn });
    } catch (e) { S.err = e.message || 'Fehler beim Lesen'; }
    return S;
  }
  start();
  return { sync, parse, zellen, state: S };
})();
