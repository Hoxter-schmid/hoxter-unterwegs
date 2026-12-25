/* =====================================================================
   HOXTER – Lager: Was ist gerade da?
   Bestand = Inventur + Lieferungen + eigene Korrekturen − Material aus den Bögen NACH dem Tag der Inventur.
   Gespeichert wird je Techniker in „Planer-Daten/lager_<Techniker>.json“ in Google Drive, nie hier im Programm.
     { v, start: {date, at, datei}, art: [{nr, bez, gr, n, txt}], bu: [{id, g, at, d, art: 'L'|'K', nr, bez, n, ls}] }
   n = Stück; txt = so in der Inventur geschrieben, wenn dort keine Zahl steht. Zugseile zählt der Techniker in Paaren (1 Paar = 2 Stück).
   ===================================================================== */
'use strict';
const HXLager = (() => {
  const roh = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  // Im Lager nur eine Nummer führen (Wunsch 25.12.2026): Steuereinheit HOS AU nur als h03-434.01
  const EINS = { 'h03-434.02': 'h03-434.01' };
  const norm = s => EINS[roh(s)] || roh(s);
  /* Nicht im Lager führen (Wunsch 25.12.2026): HOS U Set, drei „Leiste“, Isolierungspapier, T-Shirt, Sweatshirt, Sicherheitsspange,
     Gewichte und alle inneren U-Schienen. Ihr Verbrauch zählt nicht; erst eine eingebuchte Lieferung bringt sie zurück. */
  const WEG = new Set(['h1001642', 'h74-1401.00', 'h74-1402.00', 'h73-760.v00', 'dopl-534.00', 'm1000165', 'm1000276', 'h28-092.01', 'h19-215.00', 'h19-427.00', 'h39-049.00', 'h28-395.00', 'h59-1400.00']);
  const weg = r => WEG.has(norm(r.nr)) || /innere\s+u-?\s?schiene/i.test(r.bez || '');
  // Ohne Zahl in der Inventur, zählt als 0: obere Aufhängung
  const NULL0 = new Set(['h25-054.02', 'h25-254.02']);
  const ohneZahl = a => a.n == null && !weg(a) && !NULL0.has(norm(a.nr));
  const seil = bez => /seil/i.test(bez || '');
  const dicht = r => /dicht/i.test(r.gr || '') || /dichtung/i.test(r.bez || '');
  // Gleicher Artikel in anderer Ausführung: h03-434.01 / h03-434.02, h75-1500.00 / h75-1500.v00
  const stamm = nr => { const m = /^(h\d{2}-[a-z0-9]+)\.v?\d+/.exec(norm(nr)); return m ? m[1] : ''; };

  /* ---- Inventur aus Excel: eine oder mehrere Tabellen nebeneinander, Zwischenüberschriften ohne Bestand ---- */
  function menge(s) {
    s = String(s == null ? '' : s).trim(); let m;
    if (/^-?\d+([.,]\d+)?$/.test(s)) return { n: +s.replace(',', '.') };
    if ((m = /^mind(?:estens|\.)?\s*(\d+)$/i.exec(s))) return { n: +m[1], txt: s };
    return { n: null, txt: s || 'leer' };
  }
  function inventur(blaetter) {
    for (const rows of blaetter) {
      const h = rows.findIndex(r => r.c.some(x => /^artikel-?\s?(nummer|nr\.?)$/i.test(x || '')) && r.c.some(x => /bestand/i.test(x || ''))); if (h < 0) continue;
      const H = rows[h].c, cols = [...H.keys()].filter(i => /^artikel-?\s?(nummer|nr\.?)$/i.test(H[i] || '')), art = [], doppelt = [], da = new Map();
      cols.forEach((c0, x) => {
        const bis = cols[x + 1] || H.length, find = re => { for (let i = c0 + 1; i < bis; i++) if (re.test(H[i] || '')) return i; return -1; };
        const cb = find(/bezeichnung|kurztext/i), cg = find(/gezählt/i), cn = cg >= 0 ? cg : find(/bestand/i); let gr = ''; if (cn < 0) return;
        rows.slice(h + 1).forEach(r => {
          const nr = (r.c[c0] || '').trim(), bez = (cb < 0 ? '' : r.c[cb] || '').replace(/\s+/g, ' ').trim(), men = (r.c[cn] || '').trim();
          if (!nr) return; if (!bez && !men) { gr = nr; return; }
          const m = menge(men), a = { nr: nr.replace(/\s*\/\s*/g, '/'), bez, gr, n: m.n == null ? null : m.n * (seil(bez) ? 2 : 1), ...(m.txt ? { txt: m.txt } : {}) }, k = roh(nr);
          if (da.has(k)) { doppelt.push(a.nr); return; } da.set(k, a); art.push(a);
        });
      });
      if (art.length) return { art, doppelt };
    }
    throw new Error('In der Datei fehlen die Überschriften „Artikel-Nr.“ und „Bestand“.');
  }

  /* ---- Lieferschein: Text aus dem PDF → [{nr, bez, n}] ; n = null, wenn die Menge nicht zu erkennen ist ---- */
  const NR = /(?<![a-z0-9-])(?:(?:h\d{2}|hd|ht|hun|dopl|spoj|tes|att)-[a-z]?\d+[a-z]?(?:\.v?\d+)?(?:\s?\/\s?[a-z]{1,2}(?![a-z0-9]))?|[hm]1\d{6})(?![a-z0-9])/gi;
  const ME = '(?:stck|stk|stück|st|pcs|x|×)';
  function lieferschein(text) {
    const t = String(text || '').replace(/\u00a0/g, ' ').replace(/\r/g, ''), hits = [...t.matchAll(NR)], zahl = s => +String(s).replace(',', '.');
    const vorne = i => { const m = new RegExp('(?:^|\\s)(\\d{1,4}(?:[.,]\\d{1,3})?)\\s*' + ME + '\\.?\\s*$', 'i').exec(t.slice(Math.max(0, hits[i].index - 40), hits[i].index)); return m ? zahl(m[1]) : null; };
    const V = hits.length && vorne(0) != null, m = new Map();
    hits.forEach((h, i) => {
      const nach = t.slice(h.index + h[0].length, i + 1 < hits.length ? hits[i + 1].index : t.length), x = V ? null : new RegExp('(?:^|\\s)(\\d{1,4}(?:[.,]\\d{1,3})?)\\s*' + ME + '(?![a-zäöü])', 'i').exec(nach);
      const n = V ? vorne(i) : x ? zahl(x[1]) : null, nr = h[0].replace(/\s*\/\s*/g, '/'), k = norm(nr);
      const bez = (nach.split('\n').map(s => s.trim()).find(s => /[a-zäöü]{3}/i.test(s)) || '').replace(new RegExp('\\s\\d+(?:[.,]\\d+)?\\s*' + ME + '\\.?(\\s.*)?$', 'i'), '').trim().slice(0, 90);
      const o = m.get(k); if (o) { if (n != null) o.n = (o.n || 0) + n; } else m.set(k, { nr, bez, n });
    });
    const ls = /lieferschein\s*(?:-?\s?(?:nr\.?|nummer))?\s*:?\s*(\d{6,})/i.exec(t) || /nummer\s*:?\s*(\d{6,})/i.exec(t);
    return { ls: ls ? ls[1] : '', pos: [...m.values()] };
  }

  /* ---- Verbrauch: Ergebnis von HXMat.sum → einzelne Entnahmen und alles, was keine eindeutige Nummer hat ---- */
  function verbrauch(s) {
    const ent = [], offen = [];
    s.known.concat(s.other).forEach(e => {
      if (/scheibendichtung/i.test(e.name)) return;                         // Dichtungen zählt das Lager nicht mit
      if (e.p && e.p.length && !e.chk) e.who.forEach(w => e.p.forEach(([nr, bez, q]) => ent.push({ nr, bez, n: q * w.n, d: w.date, wer: w.name })));
      else offen.push(e);
    });
    return { ent, offen };
  }
  /* Bestand ausrechnen. Lieferungen und Entnahmen der Reihe nach; fehlt die genaue Ausführung, wird von der anderen genommen. */
  function bestand(L, ent) {
    const R = [], K = new Map(), neu = (nr, bez, x) => { const r = Object.assign({ nr: EINS[roh(nr)] || nr, bez: bez || '', gr: 'Neu dazugekommen', n: 0, start: 0, gel: 0, kor: 0, weg: 0, v: 0, log: [] }, x); R.push(r); K.set(norm(nr), r); return r; };
    (L.art || []).filter(a => !weg(a)).map(a => a.n == null && NULL0.has(norm(a.nr)) ? { ...a, n: 0, txt: '' } : a).forEach(a => { const d = K.get(norm(a.nr)); if (d) { if (a.n != null) { d.start = (d.start || 0) + a.n; d.v += a.n; d.offen = false; } return; } neu(a.nr, a.bez, { gr: a.gr || 'Lager', txt: a.txt, start: a.n, offen: a.n == null, v: a.n || 0 }); });
    const ev = (L.bu || []).map(b => ({ ...b, z: b.d + (b.art === 'L' ? 'a' : 'c') })).concat(ent.map(e => ({ ...e, art: 'V', z: e.d + 'b' }))).sort((a, b) => a.z < b.z ? -1 : a.z > b.z ? 1 : 0);
    ev.forEach(e => {
      const r = K.get(norm(e.nr));
      if (e.art === 'L') { const x = r || neu(e.nr, e.bez); x.gel += e.n; x.v += e.n; x.log.push(e); return; }
      if (e.art === 'K') { const x = r || neu(e.nr, e.bez); x.kor += e.n; x.offen = false; x.log.push(e); return; }
      let rest = e.n; const st = stamm(e.nr), sib = st ? R.filter(x => x !== r && stamm(x.nr) === st) : [], nimm = (x, n) => { x.weg += n; x.v -= n; rest -= n; x.log.push({ ...e, n }); };
      for (const x of [r, ...sib]) if (x && rest > 0 && x.v > 0) nimm(x, Math.min(rest, x.v));
      if (rest > 0) nimm(r || sib[0] || neu(e.nr, e.bez, { gr: 'Verbraucht, aber nicht in der Lagerliste' }), rest);
    });
    R.forEach(r => { r.n = r.offen ? null : (r.start || 0) + r.gel + r.kor - r.weg; r.seil = seil(r.bez); r.dicht = dicht(r); });
    return R.filter(r => !weg(r) || r.log.some(e => e.art !== 'V'));
  }
  const paar = n => { const h = Math.abs(n) % 2, g = Math.floor(Math.abs(n) / 2); return (n < 0 ? '−' : '') + (h ? (g || '') + '½' : g) + ' Paar'; };
  const text = (r, n) => r.seil ? paar(n) : String(n).replace('-', '−').replace('.', ',');

  /* ---- Google Drive ---- */
  const datei = t => 'lager_' + t;
  async function finden(G, dir, t) { return (await G.list(`'${dir}' in parents and name='${datei(t)}.json' and trashed=false`, 'files(id,name)', 'createdTime'))[0] || null; }
  async function laden(G, dir, t) { const f = await finden(G, dir, t); return f ? HXAuftrag.lesen(G, f.id) : null; }
  let Q = Promise.resolve();
  // Immer erst den neuesten Stand lesen, dann ändern: so geht nichts vom anderen Gerät verloren
  function aendern(G, dir, t, fn) {
    const p = Q.then(async () => { const f = await finden(G, dir, t), alt = f ? await HXAuftrag.lesen(G, f.id) : null, d = await fn(alt, f); if (!d) return alt; await HXAuftrag.schreiben(G, dir, datei(t), f && f.id, d); return d; });
    Q = p.catch(() => {}); return p;
  }
  async function sichern(G, dir, f, name) { if (f) await G.copy(f.id, name, (await G.folder(dir, 'Sicherung', true)).id); }
  return { norm, ohneZahl, seil, inventur, lieferschein, verbrauch, bestand, text, laden, aendern, sichern, datei };
})();
