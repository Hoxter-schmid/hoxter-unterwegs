/* =====================================================================
   HOXTER – Artikelnummern nach Gerät: Zugseil, U-Schiene, Schutzleisten, Scheiben, HOS-Teile
   Die Nummern selbst stehen in artikel.js bzw. in der Excel-Artikelliste in Google Drive.
   U-Schienen und Schutzleisten gibt es nur für UKA.
   ===================================================================== */
'use strict';
const HXTeile = (() => {
  /* Alle Nummern kommen aus EINER Liste: [Nummer, Bezeichnung, Teil, Gerät, Suchwörter].
     Eingebaut ist artikel.js; liegt in Google Drive eine „HOXTER Artikelliste.xlsx“, gilt diese (artikelliste.js). */
  const TEILE = { zugseil: 'seil', uschiene: 'u', innereuschiene: 'u', schutzleiste1: 'l1', schutzleiste2: 'l2', aussenscheibe: 'ga', aussenglas: 'ga', innenscheibe: 'gi', innenglas: 'gi',
    hossteuereinheit: 'hos', steuereinheit: 'hos', hosdisplay: 'disp', hosnetzteil: 'netz', hoskabel: 'kabel', umlenkrolle: 'ur', laufrolle: 'lr', karabiner: 'ka' };
  const EINZELN = ['disp', 'netz', 'kabel', 'ur', 'lr', 'ka'];                       // diese Teile hängen an keinem Gerät
  const FEST = { disp: 'h03-399a.02', netz: 'Dopl-344.01', kabel: 'Dopl-343.01', ur: 'hun-0167.00', lr: 'hun-0294.00', ka: 'Spoj-Z005' };   // falls in der Liste gelöscht
  let D = {}, E = {}, ALLE = [];
  const teilKey = s => TEILE[String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9äöü]/g, '')] || '';
  // „HAKA 60/50; 80/50, ECKA 50/35/45“ → ['HAKA 60/50', 'HAKA 80/50', 'ECKA 50/35/45']
  function geraete(s, hos) {
    const ok = [], bad = []; let typ = '';
    String(s || '').split(/[;,\n]+/).map(x => x.trim()).filter(Boolean).forEach(x => {
      if (hos) { const t = hosType(/hos/i.test(x) ? x : 'HOS ' + x); (t ? ok : bad).push(t || x); return; }
      const m = model(x) || (typ && model(typ + ' ' + x)); if (m) typ = m.T;
      if (m && m.key) ok.push(m.T + ' ' + m.key); else bad.push(x);
    });
    return { ok, bad };
  }
  /* Liste übernehmen; zurück kommen Hinweise auf Zeilen, die nicht passen. r[5] = Zeile in Excel */
  function setList(rows) {
    const w = [], hint = (r, t) => w.push((r[5] ? 'Zeile ' + r[5] + ' (' + r[0] + '): ' : r[0] + ': ') + t);
    D = { seil: {}, u: {}, l1: {}, l2: {}, ga: {}, gi: {}, hos: {} }; E = {}; ALLE = [];
    rows.forEach(r => {
      const [nr, bez, teil, ger, such] = r, k = teilKey(teil), g = geraete(ger, k === 'hos');
      if (teil && !k) hint(r, `Teil „${teil}“ kenne ich nicht`);
      if (g.bad.length) hint(r, `Gerät „${g.bad.join(', ')}“ verstehe ich nicht`);
      if (EINZELN.includes(k)) { if (E[k] && E[k] !== nr) hint(r, `„${teil}“ steht schon mit ${E[k]} in der Liste, die erste Zeile gilt`); else E[k] = nr; }
      else if (k) {
        if (!g.ok.length && !g.bad.length) hint(r, `bei „${teil}“ fehlt das Gerät`);
        g.ok.forEach(d => { if (D[k][d] && D[k][d][0] !== nr) hint(r, `„${teil}“ für ${k === 'hos' ? 'HOS ' + d : d} steht schon mit ${D[k][d][0]} in der Liste, die erste Zeile gilt`); else D[k][d] = [nr, bez]; });
      }
      const ph = String(such || '').split(/[;\n]+/).map(woerter).filter(x => x.length);
      ALLE.push({ nr, ger: String(ger || ''), bez: bez || nr, dev: k ? [] : g.ok, frei: !k, k, such: String(such || ''), ph: ph.length ? ph : [woerter(bez)].filter(x => x.length) });
    });
    return w;
  }
  /* Auswahl im Bogen: [{ t: Text für die Materialzeile, dev: Gerät, s: Suchtext, nr }].
     Teile je Gerät brauchen keine feste Nummer (der Text ist eindeutig), alle anderen Artikel bringen ihre Nummer mit. */
  // Dichtungen nur als Satz, einzelne Dichtungen stehen nicht zur Auswahl (Wunsch 25.12.2026)
  const DSATZ = ['Scheibendichtungen komplett mit Hauptdichtung', 'Scheibendichtungen komplett ohne Hauptdichtung'];
  // Eigene Materialliste im Bogen: statt der alten Dichtungszeilen die zwei Sätze (die gespeicherte Liste bleibt, wie sie ist)
  const matListe = l => DSATZ.concat(l.filter(x => !DSATZ.includes(x) && !/^(alle\s+scheibendichtungen?|(scheiben|haupt)dichtung(en)?(\s+(und|\+)\s+dichtungskleber)?)$/i.test(x.trim())));
  // Nicht zur Auswahl anbieten (Wunsch 25.12.2026); in der Bestellliste gelten die Nummern weiter
  const NICHT = new Set(['h1001642', 'h1001568', 'h03-399a.02', 'dopl-344.01', 'dopl-343.01', 'h03-434.01']);
  function wahl() {
    const l = [], je = [['seil', 'Zugseil-Satz '], ['ga', 'Außenscheibe '], ['gi', 'Innenscheibe '], ['u', 'Innere U-Schiene '], ['l1', 'Schutzleiste 1 '], ['l2', 'Schutzleiste 2 ']];
    Object.keys(D.hos).forEach(k => l.push({ t: `HOS ${k} komplett`, dev: 'HOS ' + k, s: 'steuereinheit klappenmotor', nr: '' }));
    je.forEach(([k, n]) => Object.keys(D[k]).forEach(d => l.push({ t: n + d, dev: d, s: D[k][d].join(' '), nr: '' })));
    DSATZ.forEach(t => l.push({ t, dev: '*', s: 'dichtungsset dichtungssatz satz set', nr: '' }));   // '*' = passt zu jedem Ofen
    const X = ALLE.filter(a => (a.frei || EINZELN.includes(a.k)) && !NICHT.has(a.nr.toLowerCase()) && !/dichtung/i.test(a.bez)), n = {}; X.forEach(a => { const k = a.bez.toLowerCase(); n[k] = (n[k] || 0) + 1; });
    X.forEach(a => l.push({ t: a.bez + (n[a.bez.toLowerCase()] > 1 ? ` (${a.nr})` : ''), dev: a.dev.join(';'), s: a.nr + ' ' + a.such, nr: a.nr }));
    return l;
  }
  // Im Bogen ausgewählter Artikel: Nummer → Eintrag für die Bestellliste
  function nummer(nr, name) {
    const a = ALLE.find(x => x.nr === nr);
    return [[nr, a ? a.bez : name, 1].concat(a && ['disp', 'netz', 'kabel'].includes(a.k) ? ['hos'] : [])];
  }
  const zeile = s => String(s || '').replace(/^[\s•*\-–]+/, '').replace(/^\d{1,3}\s*[x×]\s+/i, '').trim().toLowerCase();   // Materialzeile ohne Menge
  const FUELL = new Set(['für', 'mit', 'und', 'der', 'die', 'das', 'von']);
  function woerter(s) {
    return String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1x').replace(/(\d)(mm|cm|kg|m|g)(?![a-zäöü0-9])/g, '$1 $2').split(/[^a-z0-9äöü]+/).filter(x => x && !FUELL.has(x));
  }
  /* Freier Text → Artikel aus der Liste: erst eine getippte Nummer, sonst der Eintrag, bei dem die meisten Suchwörter passen.
     Alle Wörter eines Suchbegriffs müssen vorkommen; passen zwei Artikel gleich gut, bleibt es „bitte prüfen“. */
  function artikel(text, ...texts) {
    const low = String(text || '').toLowerCase(), treffer = a => ({ kind: 'art', dev: '', art: 'Art.-Nr. ' + a.nr, ok: true, p: [[a.nr, a.bez, 1]] });
    const nr = ALLE.filter(a => { const i = low.indexOf(a.nr.toLowerCase()), v = low[i - 1] || ' ', n = low[i + a.nr.length] || ' '; return i >= 0 && !/[a-z0-9]/.test(v) && !/[a-z0-9]/.test(n); }).sort((a, b) => b.nr.length - a.nr.length)[0];
    if (nr) return treffer(nr);
    const T = woerter(text), has = x => x.length < 4 || /\d/.test(x) ? T.includes(x) : T.some(t => t.includes(x));
    const m = [text].concat(texts).map(model).find(x => x && x.key), dev = m ? m.T + ' ' + m.key : '';
    let best = 0, l = [];
    ALLE.forEach(a => {
      if (!a.frei || (a.dev.length && !a.dev.includes(dev))) return;
      const n = Math.max(0, ...a.ph.filter(p => p.every(has)).map(p => p.length)); if (!n || n < best) return;
      if (n > best) { best = n; l = []; } if (!l.some(x => x.nr === a.nr)) l.push(a);
    });
    if (!l.length) return null;
    return l.length === 1 ? treffer(l[0]) : { kind: 'art', dev: '', art: 'Art.-Nr. ' + l.slice(0, 4).map(a => a.nr).join(' oder '), ok: true, p: null, unsure: 'mehrere Artikel passen' };
  }
  // Bekannte Geräte (wie die Typenliste im Bogen), für die Warnung bei Tippfehlern
  const SIZES = {
    HAKA: ['32/44', '37/50', '60/50', '63/51', '67/38', '67/51', '78/57', '80/50', '89/45', '89/72', '110/51', '150/51'],
    ECKA: ['50/35/45', '51/51/51', '60/35/50', '67/45/51', '70/40/38', '76/45/57', '80/35/50', '90/40/40'],
    UKA: ['35/45/35/50', '35/60/35/50', '35/80/35/50', '37/55/37/57', '37/75/37/57', '37/95/37/57', '37/125/37/57', '56/50/56/52', '69/48/69/51', '86/50/86/52'],
    HE: ['37/50', '50/35/45'], GT: ['32/44', '37/50', '50/37', '60/50', '63/51', '67/38', '50/35/45', '51/51/51', '70/40/38']
  };
  const RE = {
    seil: /zugseil|seilzug|seilzüge|umlenkrolle|laufrolle|karabiner|schiebetechnik/i, u: /(^|[^a-zäöüß])u-?\s?schiene/i, leiste: /schutzleiste|putzschutz(leiste|schiene)/i,
    hos: /\bHOS\b|steuereinheit|funkdisplay|kabelloses display|netzteil|zuluftklappe/i, glas: /(scheibe|glas)(?!n?(dichtung|halter|reinig|bruch))/i
  };
  // ECKA 76/45/51 gibt es nicht, richtig ist 76/45/57
  const fix = s => String(s == null ? '' : s).replace(/\b76(\s*[\/x]\s*)45(\s*[\/x]\s*)51(?!\d)/gi, '76$145$257');
  const kind = s => Object.keys(RE).find(k => RE[k].test(s)) || '';
  // „UKA 37/75/37/57“, „ECKA 60/35/50S“, „HAKA 110/51 Tunnel“ → Typ und Maß
  function model(s) {
    s = fix(s);
    const m = /\b(HAKA|ECKA|UKA|BLOX|HE|GT)\b\s*([A-Z]?\d{2,3}[A-Z]?(?:\s*[\/x \-]\s*\d{2,3}(?!\d)[A-Z]?){0,3})?/i.exec(String(s || '')); if (!m) return null;
    const T = m[1].toUpperCase(), size = (m[2] || '').trim().replace(/\s*[\/x \-]\s*/gi, '/'), num = size.replace(/[A-Z]/gi, '').split('/').filter(Boolean);
    return { T, size, key: num.slice(0, T === 'ECKA' ? 3 : 2).join('/'), name: T + (size ? ' ' + size : ''), rest: String(s).slice(m.index), at: m.index, len: m[0].length };
  }
  const hosType = s => { const m = /\bHOS\s*-?\s*(AWU|AW|AU|A|U)\b/i.exec(String(s || '')); return m ? m[1].toUpperCase() : ''; };
  // HOS-Zeile → Teile mit Nummer. Nur „HOS A“ (ohne Einzelteile) heißt: alles getauscht
  function hos(part, texts) {
    const T = hosType(part) || texts.map(hosType).find(Boolean) || '', dev = T ? 'HOS ' + T : '', p = part.replace(/\bHOS\s*-?\s*(AWU|AW|AU|A|U)\b/i, '');
    const st = /steuer/i.test(p), di = /display/i.test(p) && !/ohne\s+(funk)?display/i.test(p), nt = /netzteil/i.test(p), kb = /kabel(?!los)/i.test(p), kl = /zuluftklappe/i.test(p), one = k => E[k] || FEST[k];
    const all = !(st || di || nt || kb || kl) && /\bHOS\b/i.test(part), l = [];
    const su = T && D.hos[T]; if (T && !su && (st || all)) return { kind: 'hos', dev, art: 'Art.-Nr. offen: Steuereinheit nicht in der Artikelliste', ok: false };
    if (st || all) l.push(T ? [su[0], 'Steuereinheit', 'Steuereinheit ' + dev, 1] : '');
    // Zu jeder Steuereinheit gehören immer Netzteil und Kabel, fast immer auch das Funkdisplay (Regel des Technikers) – außer es steht „ohne …“ da
    const ganz = all || st, oh = w => new RegExp('ohne\\s+(funk|netz)?' + w, 'i').test(p);
    // Display, Netzteil und Kabel: in der Bestellliste als Block „HOS-Satz“, die Teile untereinander (letzter Wert = Gruppe)
    if (di || (ganz && !oh('display'))) l.push([one('disp'), 'Display', 'Kabelloses Display HOS', 1, 'hos']);
    if (nt || (ganz && !oh('teil'))) l.push([one('netz'), 'Netzteil', 'Netzteil 3-adrig 24 V HOS, 2 m', 1, 'hos']);
    if (kb || (ganz && !oh('kabel'))) l.push([one('kabel'), 'Kabel', 'Kabel 3-adrig mit Netzstecker für Netzteil 24 V HOS, 1,7 m', 1, 'hos']);
    const kk = kl && artikel(part); if (kk && kk.p) l.push([kk.p[0][0], 'Zuluftklappe', kk.p[0][1], 1]);
    if (!l.length) return { kind: 'hos', dev, art: 'Art.-Nr. offen: Teil nicht in der Liste', ok: false };
    if (l.includes('')) return { kind: 'hos', dev, art: 'Art.-Nr. offen: HOS-Typ fehlt', ok: false };
    // Bestellliste: [Nummer, Bezeichnung, Stück je Eintrag, Gruppe]
    return { kind: 'hos', dev, art: 'Art.-Nr. ' + l.map(x => `${x[0]} (${x[1]})`).join(', '), ok: true, p: l.map(x => [x[0], ...x.slice(2)]) };
  }
  /* Teil + Gerät → { kind, dev: „UKA 37/75“, art: „Art.-Nr. …“, ok } ; null, wenn es für das Teil keine Liste gibt.
     texts: der erste Text mit einer Gerätebezeichnung zählt. */
  function find(part, ...texts) {
    part = fix(part); const k = kind(part); if (!k) return null;
    if (k === 'hos') return hos(part, texts);
    const M = [part].concat(k === 'glas' ? texts : []).map(model).filter(Boolean), M2 = M.length ? M : texts.map(model).filter(Boolean);
    const m = M2.find(x => x.key) || M2[0], dev = m ? m.name : '', no = art => ({ kind: k, dev, art, ok: false });
    if (!m) return no('Art.-Nr. offen: Gerät fehlt');
    if (k === 'glas') {
      const gk = m.T + ' ' + m.key, g = { a: (D.ga[gk] || [])[0], i: (D.gi[gk] || [])[0] }; if (!g.a && !g.i) return no('Art.-Nr. offen: Scheibe nicht in der Liste');
      const a = /au(ß|ss)en/i.test(part), i = /innen/i.test(part), L = s => g[s];
      const gp = s => [g[s], (s === 'a' ? 'Außenglas ' : 'Innenglas ') + gk, 1];
      if (a || i) return (a ? g.a : g.i) ? { kind: k, dev, art: 'Art.-Nr. ' + L(a ? 'a' : 'i'), ok: true, p: [gp(a ? 'a' : 'i')] } : no(`Art.-Nr. offen: ${a ? 'Außen' : 'Innen'}glas nicht in der Liste`);
      // Ohne „außen“ oder „innen“ steht nicht fest, welche Scheibe es war → in der Bestellliste unter „Bitte prüfen“
      return { kind: k, dev, art: 'Art.-Nr. ' + ['a', 'i'].filter(s => g[s]).map(s => (s === 'a' ? 'außen ' : 'innen ') + L(s)).join(', '), ok: true, unsure: 'außen oder innen?' };
    }
    if (k !== 'seil' && m.T !== 'UKA') return no('Art.-Nr. offen: gibt es nur für UKA, Gerät prüfen');
    if (!m.key) return no('Art.-Nr. offen: Maß fehlt');
    const yes = (art, p) => ({ kind: k, dev, art, ok: true, p });
    if (k === 'seil') {
      // Ein Satz = 2 Zugseile, 4 Umlenkrollen, 8 Laufrollen (Bolzen + Lagerung), 2 Karabiner
      const e1 = k => E[k] || FEST[k], set = z => [[z, 'Zugseil', 2, 'seil'], [e1('ur'), 'Umlenkrolle', 4, 'seil'], [e1('lr'), 'Laufrolle', 8, 'seil'], [e1('ka'), 'Karabiner', 2, 'seil']];
      const z = D.seil[m.T + ' ' + m.key]; return z ? yes(`Zugseil ${z[0]}`, set(z[0])) : no('Zugseil-Nr. steht nicht in der Übersicht');
    }
    const dk = m.T + ' ' + m.key;
    if (k === 'u') { const e = D.u[dk]; return e ? yes('Art.-Nr. ' + e[0], [[e[0], 'Innere U-Schiene ' + dk, 1]]) : no('Art.-Nr. steht nicht in der Übersicht'); }
    const one = /leiste\s*([12])(?![\dx×])/i.exec(part), l = (one ? [one[1]] : ['1', '2']).map(n => D['l' + n][dk]);
    if (l.some(x => !x)) return no('Art.-Nr. steht nicht in der Übersicht');
    const mm = x => (/\d+\s*mm/.exec(x[1]) || [''])[0];
    return yes('Art.-Nr. ' + l.map(x => x[0] + (mm(x) ? ` (${mm(x)})` : '')).join(' + '), l.map(x => [x[0], x[1] || 'Schutzleiste', 1]));
  }
  // Für Packlisten: „UKA 37/75: Art.-Nr. h28-395.00“ (Scheiben und HOS nur, wenn die Nummer bekannt ist)
  const line = (part, a) => { const r = find(part, a.device, a.issue, a.desc); return r && (r.ok || !/glas|hos/.test(r.kind)) ? (r.dev ? r.dev + ': ' : '') + r.art : ''; };
  // Im Bogen angehängtes „ – UKA 37/75 – Art.-Nr. …“ wieder abnehmen; named: steht das Gerät schon in der Zeile?
  const strip = s => String(s).replace(/( – (?:HAKA|ECKA|UKA|HOS)\b[^–]*)? – (?:Art\.-Nr\. |Zugseil hun-)[^–]*$/i, '');
  const named = s => !!((model(s) || {}).key || hosType(s));
  /* Gerät prüfen: null = in Ordnung oder kein Ofen (HOS, BLOX …); sonst { msg, fix } mit dem ähnlichsten bekannten Gerät */
  function check(s) {
    s = String(s || ''); const f = fix(s);
    if (f !== s) return { msg: 'ECKA 76/45/51 gibt es nicht', fix: f };
    const m = model(s); if (!m || !SIZES[m.T]) return null;
    if (!m.key) return { msg: `Beim ${m.T} fehlt das Maß`, fix: '' };
    const N = m.T === 'ECKA' ? 3 : 2, key = x => x.split('/').slice(0, N).join('/'), L = SIZES[m.T];
    if (L.some(x => key(x) === m.key)) return null;
    // Abstand je Zahl: gleich 0, Ziffern vertauscht (15/51) 1, sonst Unterschied + 2; die erste Zahl zählt doppelt
    const a = m.key.split('/'), rev = s => s.split('').reverse().join(''), dz = (v, w) => v === w ? 0 : rev(v) === w ? 1 : Math.abs(+v - +w) + 2;
    const d = x => { const b = key(x).split('/'); return a.reduce((t, v, i) => t + dz(v, b[i] || '0') * (i ? 1 : 2), 0) + (b.length !== a.length ? 99 : 0); };
    const best = L.slice().sort((x, y) => d(x) - d(y))[0];
    return { msg: `${m.T} ${m.key} gibt es nicht`, fix: s.slice(0, m.at) + m.T + ' ' + best + s.slice(m.at + m.len) };
  }
  return { find, line, kind, strip, named, fix, check, setList, artikel, info: nr => { const k = String(nr || '').toLowerCase().replace(/\s+/g, ''); return ALLE.find(a => a.nr.toLowerCase().replace(/\s+/g, '') === k) || null; }, wahl, DSATZ, matListe, nummer, zeile, geraet: s => { const h = hosType(s), m = model(s); return h ? 'HOS ' + h : m && m.key ? m.T + ' ' + m.key : ''; } };
})();
