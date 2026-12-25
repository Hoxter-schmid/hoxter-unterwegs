/* =====================================================================
   HOXTER – Materialübersicht: Was wurde in einem Monat verbaut?
   Liest nur (Ordner „Bogen-Dateien“ in Google Drive), ändert nichts.
   Quelle je Bogen: Feld „Material“; ist dort nichts Verwertbares, der Berichtstext.
   ===================================================================== */
'use strict';
const HXMat = (() => {
  const SIZE = /\b(ECKA|HAKA|UKA|BLOX|HE|GT)\b\s*([A-Z]?\d{2,3}[A-Z]?(?:\s*[\/x ]\s*\d{2,3}[A-Z]?){0,3})?/i;
  const NONE = /^(kein(s|e|en|er)?|kein(e|erlei)? material|nichts|ohne|[-–—.\/]+)[.!]?$/i;
  // „keins, da neue Lufthebeltechnik bereits verbaut“ ist kein Material; „keine Scheibe, nur Dichtung“ und „kein …, 2x …“ bleiben stehen
  const isNone = l => NONE.test(l) || (/^(kein(s|e|en|er|erlei)?|nichts)\b/i.test(l) && !/\b(nur|sondern|dafür|aber)\b|\d\s*[x×]|[x×]\s*\d/i.test(l));
  // Hinweise, die versehentlich im Materialfeld stehen („Hausnummer 2, nicht 4“)
  const isNote = l => /^(achtung[\s:!,]*)?(haus-?\s?(nummer|nr)|adresse|anschrift|telefon|tel\b)/i.test(l);
  /* Zugseile, Umlenkrollen, Laufrollen und Karabiner gehören immer zusammen → ein Satz je Bogen.
     Ein Satz = 2 Zugseile, 4 Umlenkrollen, 8 Laufrollen, 2 Karabiner (wie in der Packliste). */
  const SEIL = /(zugseil|seilzug|seilzüge|umlenkrolle|laufrolle|karabiner|schiebetechnik)/i, SEILNAME = 'Zugseil-Satz (Zugseile, Umlenkrollen, Laufrollen, Karabiner)';
  const seilSets = t => {
    const m = /(\d{1,2})\s*(?:x|×|mal\b|st(?:ü|k|\.))/i.exec(t) || /[x×]\s*(\d{1,2})\b/i.exec(t) || /^(\d{1,2})\s/.exec(t);
    if (/zugseil-?\s?s[aä]tze?\b/i.test(t)) return m ? Math.max(1, +m[1]) : 1;   // „2x Zugseil-Satz“ sind zwei Sätze
    return m ? Math.max(1, Math.round(+m[1] / (/laufrolle/i.test(t) ? 8 : /umlenkrolle/i.test(t) ? 4 : 2))) : 1;
  };
  const lines = s => String(s || '').split(/\r?\n/).map(x => x.replace(/^[\s•*\-–]+/, '').trim()).filter(Boolean);
  // Menge vorne („2x Scheibe“, „2 Stück …“) oder hinten („Laufrollen 8x“)
  function qty(s) {
    let m = /^(\d{1,3})\s*(?:x|×|mal|stück|stk\.?)\s+(.+)$/i.exec(s); if (m) return { n: +m[1], t: m[2].trim() };
    m = /^(.+?)\s+(\d{1,3})\s*[x×]$/i.exec(s); if (m) return { n: +m[2], t: m[1].trim() };
    return { n: 1, t: s, none: true };
  }
  /* Eine Zeile → [{name, n, known}]. inMat: steht im Feld „Material“, dann zählt auch Unbekanntes. */
  function parseLine(line, rec, inMat) {
    if (inMat && (isNone(line) || isNote(line))) return [];
    const q = qty(line), t = q.t.replace(/[.,;:]+$/, ''), out = [], add = (name, known = true, n = q.n) => out.push({ name, n, known });
    // Teile mit Artikelnummer je Gerät (teile.js): Gerät in der Zeile geht vor, sonst das Gerät aus dem Bogen
    const part = (name, n = q.n) => { const r = HXTeile.find(name, t, rec.typ); out.push({ name: name + (r && r.dev ? ' – ' + r.dev : ''), n, known: true, art: r ? r.art : '', base: name, p: r && r.ok ? r.p : null, chk: r && !r.ok }); };
    if (!inMat && /gereinigt|geprüft|eingestellt|bestellt|heizen|aushärten|benutzen|gesprungen|gebrochen|behoben|\bbitte\b|\bnicht\b|\bkeine?n?\b/i.test(t)) return out;
    const h = /^HOS\s*-?\s*(AWU|AW|AU|A|U)\b(.*)$/i.exec(t);
    if (h) {
      const T = 'HOS ' + h[1].toUpperCase(), r = h[2], st = /steuer/i.test(r), mo = /motor/i.test(r), parts = st || mo || /display|netzteil|kabel/i.test(r);
      const noDisp = /ohne\s+(funk)?display/i.test(r + '\n' + rec.notes + '\n' + rec.mat) || (st && mo && !/display/i.test(r));
      if (st && mo) add(T + (noDisp ? ' ohne Funkdisplay' : ''));
      else if (parts) add(T + ': nur ' + r.replace(/^[\s:–-]+/, ''));
      else if (inMat) { if (/^[\s:\d]*(mm|dm|ø|komplett|set|satz|ohne\s+(funk)?display|[\s\d:])*$/i.test(r)) add(T + (noDisp ? ' ohne Funkdisplay' : '')); else add(t, false); }
      return out;
    }
    const ps = line.split(/\s*[,;+]\s*/);   // „Umlenkrollen 4x, Zugseile 2x, …“ einzeln zählen
    if (ps.length > 1 && (ps.filter(p => !qty(p).none).length >= 2 || (inMat && SEIL.test(line)))) return ps.filter(Boolean).flatMap(p => parseLine(p, rec, true));
    if (SEIL.test(t)) {
      const neu = /getauscht|ersetzt|erneuert|verbaut/i.test(t);
      if (neu || (inMat ? !/gerissen|geprüft|geschmiert|gefettet|gereinigt|eingestellt|gespannt/i.test(t) : !q.none)) part(SEILNAME, seilSets(line));
      return out;
    }
    const dset = /dichtungs?-?\s?(set|satz)/i.test(t);   // „Dichtungsset Scheibe“ ist keine Scheibe
    const g = !dset && /(au(?:ß|ss)en|innen|seiten|front)?scheiben?(?!\S*(dichtung|bruch|reinig))/i.exec(t);
    if (g) {
      const a = SIZE.exec(HXTeile.fix(t)), b = SIZE.exec(HXTeile.fix(rec.typ)), s = a && a[2] ? a : b, art = !g[1] ? 'Scheibe' : g[1][0].toUpperCase() + g[1].slice(1).toLowerCase().replace('ss', 'ß') + 'scheibe';
      add(art + (s ? ' ' + s[1].toUpperCase() + (s[2] ? ' ' + s[2].trim().replace(/\s*[\/x ]\s*/gi, '/') : '') : '') + (/keramik/i.test(t) ? ' Keramik' : ''));
    }
    if (dset || /scheibendichtung/i.test(t)) add(HXTeile.DSATZ[/hauptdichtung/i.test(t) && !/ohne\s+(die\s+)?hauptdichtung/i.test(t) ? 0 : 1], true, g ? 1 : q.n);
    if (out.length) return out;
    if (HXTeile.kind(t) === 'u') part('Innere U-Schiene');
    else if (HXTeile.kind(t) === 'leiste') { const o = /leiste\s*([12])(?![\dx×])/i.exec(t); part(o ? 'Schutzleiste ' + o[1] : 'Schutzleisten'); }
    else if (/lufthebel.{0,3}spange/i.test(t)) add('Lufthebel-Spange + Schmiermittel');
    else if (inMat) add(t, false);
    else {   // Berichtstext: „Temperaturfühler getauscht.“
      const w = /^(.{3,50}?)\s+(?:wurden?\s+)?(getauscht|ausgetauscht|ersetzt|erneuert|verbaut)$/i.exec(t);
      if (w) add(w[1], false);
    }
    return out;
  }
  // Mehrere Teile aus dem Zugseil-Satz in einem Bogen sind zusammen ein Satz, nicht mehrere
  function oneSet(a) {
    const s = a.filter(x => x.base === SEILNAME); if (s.length < 2) return a;
    s[0].n = Math.max(...s.map(x => x.n)); return a.filter(x => x.base !== SEILNAME || x === s[0]);
  }
  function parse(rec) {
    const T = rec.teile || {};   // im Bogen aus der Artikelliste gewählt: Nummer steht fest
    const fest = l => { const nr = T[HXTeile.zeile(l)]; if (!nr) return null; const q = qty(l); return [{ name: q.t, n: q.n, known: true, art: 'Art.-Nr. ' + nr, p: HXTeile.nummer(nr, q.t) }]; };
    const ml = lines(rec.mat).map(HXTeile.strip), m = oneSet(ml.flatMap(l => fest(l) || parseLine(l, rec, true)));
    if (ml.length && ml.every(isNone)) return { items: [], none: true };
    if (m.some(x => x.known)) return { items: m };
    const b = oneSet(lines(rec.notes).flatMap(l => parseLine(l, rec, false))).filter(x => !m.some(y => y.name.toLowerCase() === x.name.toLowerCase()));
    return { items: m.concat(b.map(x => Object.assign(x, { rep: true }))) };
  }
  // Nur den Anfang der Datei lesen (dahinter kommen Unterschrift und Fotos)
  function head(txt) {
    const i = txt.indexOf('"f":{'), j = txt.indexOf('},"art":', i); if (i < 0 || j < 0) return null;
    const f = JSON.parse(txt.slice(i + 4, j + 1)), t = /"termin":"([^"]*)"/.exec(txt.slice(0, i));
    let teile = null; const w = /"teile":(\{.*\}),$/.exec(txt.slice(0, i)); if (w) try { teile = JSON.parse(w[1]); } catch (e) {}
    return { ...(teile ? { teile } : {}), termin: t ? t[1] : '', name: f.ek_name || '', plz: f.ek_plz || '', typ: f.typ || '', date: f.tdat || '', mat: f.mat || '', notes: f.notes || '', tech: f.tech || '' };
  }

  const KEY = 'hxp_mat2', FILES = 'https://www.googleapis.com/drive/v3/files';
  let C = {}; try { C = JSON.parse(localStorage.getItem(KEY)) || {}; localStorage.removeItem('hxp_mat'); } catch (e) {}
  const shift = (ym, d) => { const [y, m] = ym.split('-').map(Number), x = new Date(Date.UTC(y, m - 1 + d, 1)); return x.toISOString().slice(0, 7); };
  // Alle Bogen-Dateien (auch mehr als 100)
  async function inDir(G, id) {
    let files = [], tok = '';
    do {
      const p = new URLSearchParams({ q: `'${id}' in parents and trashed=false`, fields: 'nextPageToken,files(id,name,modifiedTime)', pageSize: '1000' }); if (tok) p.set('pageToken', tok);
      const j = await (await G.api(FILES + '?' + p)).json(); files = files.concat(j.files || []); tok = j.nextPageToken;
    } while (tok);
    return files;
  }
  async function bogenFiles(G) {
    const dirs = await G.list("name='Bogen-Dateien' and mimeType='application/vnd.google-apps.folder' and trashed=false", 'files(id)');
    let files = []; for (const d of dirs) files = files.concat(await inDir(G, d.id));
    return files.filter(f => /\.json$/i.test(f.name));
  }
  /* ym = ein Monat; mit ym2 alle Monate von ym bis ym2 (für „seit der letzten Bestellung“) */
  async function load(G, ym, ym2) {
    let files = await bogenFiles(G);
    const months = []; for (let m = ym; m <= (ym2 || ym) && months.length < 24; m = shift(m, 1)) months.push(m);
    const near = [shift(ym, -1), ...months, shift(ym2 || ym, 1)];
    files = files.filter(f => near.includes(f.name.slice(0, 7))).sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
    let i = 0, bad = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i < files.length) {
        const f = files[i++]; if (C[f.id] && C[f.id].m === f.modifiedTime) continue;
        try {
          let r = head(await (await G.api(`${FILES}/${f.id}?alt=media`, { cache: 'no-store', headers: { Range: 'bytes=0-9999' } })).text());
          if (!r) r = head(await G.readText(f.id));
          if (r) C[f.id] = { m: f.modifiedTime, r }; else bad++;
        } catch (e) { if (e.auth) throw e; bad++; }
      }
    }));
    try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {}
    // Derselbe Termin kann in zwei Dateien liegen: nur die neueste zählt
    const seen = new Set(), recs = [];
    for (const f of files) {
      const r = C[f.id] && C[f.id].r; if (!r) continue;
      const d = r.date || f.name.slice(0, 10), ks = [r.termin && 't' + r.termin, 'n' + r.name.toLowerCase() + r.plz.slice(0, 5) + d].filter(Boolean);
      const dup = ks.some(k => seen.has(k)); ks.forEach(k => seen.add(k));
      if (!dup && months.includes(d.slice(0, 7))) recs.push(Object.assign({}, r, { date: d }));
    }
    return { recs, bad };
  }
  function sum(recs) {
    const m = new Map(), empty = [];
    recs.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(r => {
      const p = parse(r); if (!p.items.length) { if (!p.none) empty.push(r); return; }
      p.items.forEach(x => {
        if (!x.art) {   // Scheiben und HOS-Teile, sonst freie Artikel aus der Artikelliste
          let f = HXTeile.find(x.name, x.name, r.typ); if (!f || !f.ok) f = HXTeile.artikel(x.name, r.typ) || f;
          if (f && f.ok) Object.assign(x, { art: f.art, p: f.p, unsure: f.unsure });
        }
        const k = x.name.toLowerCase(), e = m.get(k) || { name: x.name, art: x.art || '', p: x.p || null, chk: x.chk || !!x.unsure, why: x.unsure || '', n: 0, known: false, who: [] };
        e.n += x.n; e.known = e.known || x.known; e.who.push({ date: r.date, name: r.name, n: x.n, rep: !!x.rep }); m.set(k, e);
      });
    });
    const l = [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
    return { known: l.filter(e => e.known), other: l.filter(e => !e.known), empty };
  }
  return { inDir, bogenFiles, load, sum, parse, shift };
})();
