/* =====================================================================
   HOXTER – Artikelnummern nach Gerät: Zugseil, U-Schiene, Schutzleisten, Scheiben, HOS-Teile
   Quellen: „Zugseil_Übersicht_2026“ (Stand Dezember 2026), Schutzleisten-Mail vom 26.08.2024
   und die Liste der meistverwendeten Artikel des Technikers (20.12.2026).
   U-Schienen und Schutzleisten gibt es nur für UKA.
   ===================================================================== */
'use strict';
const HXTeile = (() => {
  // Modell: [Zugseil-Nr., Länge mm]
  const SEIL = {
    HAKA: { '60/50': ['hun-0176.00', 782], '67/51': ['hun-0180.00', 830], '78/57': ['hun-0180.00', 830], '80/50': ['hun-0176.00', 782], '89/72': ['hun-0186.00', 1163], '110/51': ['hun-0180.00', 830], '150/51': ['hun-0180.00', 830] },
    ECKA: { '50/35/45': ['hun-0176.00', 782], '51/51/51': ['hun-0179.00', 815], '60/35/50': ['hun-0178.00', 690], '67/45/51': ['hun-0179.00', 815], '76/45/57': ['hun-0181.00', 867], '80/35/50': ['hun-0178.00', 690], '90/40/40': ['hun-0177.00', 730] },
    UKA: { '35/45': ['hun-0179.00', 815], '35/60': ['hun-0179.00', 815], '35/80': ['hun-0179.00', 815], '37/55': ['hun-0183.00', 984], '37/75': ['hun-0183.00', 984], '37/95': ['hun-0183.00', 984], '56/50': ['hun-0184.00', 1100], '69/48': ['hun-0185.00', 1140], '86/50': ['hun-0187.00', 1239] }
  };
  const S = [['H49-1500', 277], ['H49-1501', 383]], L37 = [['h61-1500.02', 292], ['h61-1501.02', 463]];
  // UKA-Modell: [U-Schiene, Schutzleisten 1 und 2 mit Länge mm]
  const UKA = {
    '35/45': ['h69-1400.00', S], '35/60': ['h49-073.01', S], '35/80': ['h59-1400.00', S],
    '37/55': ['h28-095.00', L37], '37/75': ['h28-395.00', L37], '37/95': ['h28-495.00', L37], '37/125': ['h61-1400.00', L37],
    '56/50': ['h39-049.00', [['H73-1500', 483], ['H73-1501', 419]]], '69/48': ['h28-795.00', [['H75-1500', 615], ['H75-1501', 403]]], '86/50': ['h40-049.00', [['H74-1500', 783], ['H73-1501', 419]]]
  };
  // Scheiben: Gerät → außen / innen (aus der Artikelliste; die zweiteiligen Maße sind HAKA)
  const GLAS = {
    'ECKA 50/35/45': { a: 'h23-050.01' }, 'ECKA 51/51/51': { a: 'h35-050.01' }, 'ECKA 60/35/50': { a: 'h47-042.01' },
    'ECKA 67/45/51': { a: 'h19-042.01', i: 'h19-424.00' }, 'ECKA 76/45/57': { a: 'hd-264.01' }, 'ECKA 80/35/50': { a: 'h50-5000.00' },
    'HAKA 60/50': { a: 'h48-029.01', i: 'h48-033.01' }, 'HAKA 63/51': { a: 'h07-084.03', i: 'h07-090.01' }, 'HAKA 78/57': { i: 'hd-157.00' }, 'HAKA 89/45': { a: 'h18-033.00' }
  };
  // HOS: Steuereinheit je Typ, die anderen Teile passen zu allen
  const HOS = { A: 'h03-441.02', AW: 'h03-447.02', AU: 'h03-434.02', AWU: 'h03-428.02', U: 'h03-437.02' };
  const DISP = 'h03-399a.02', NETZ = 'Dopl-344.01', KABEL = 'Dopl-343.01', KLAPPE = 'h03-367.03/A';
  // Auswahl beim Material: die meistverwendeten Artikel
  const KAT = [
    ['h03-441.02', 'Steuereinheit HOS A'], ['h03-447.02', 'Steuereinheit HOS AW'], ['h03-434.02', 'Steuereinheit HOS AU'], ['h03-434.01', 'Steuereinheit HOS AU (gesperrt)'],
    ['h03-428.02', 'Steuereinheit HOS AWU'], ['h03-437.02', 'Steuereinheit HOS U'], ['h03-700.00', 'STE HOS AWU mit einstellbarer Temperatur'],
    ['h03-399a.02', 'Kabelloses Display HOS'], ['Dopl-344.01', 'Netzteil 3-adrig 24 V HOS, 2 m'], ['Dopl-343.01', 'Kabel 3-adrig mit Netzstecker für Netzteil 24 V HOS, 1,7 m'],
    ['h03-367.03/A', 'Zuluftklappe Ø 125 mm, 5 m'], ['H1001568', 'HOS A ohne Türkontakt, Set Zuluftklappe DN 150 mm'], ['dopl-345.00', 'Servomotor Siemens GPC161.1D/50S mit Kabel 5 m'],
    ['Dopl-346.01', 'Kontaktloser Türsensor (Leitungslänge 4 m)'], ['dopl-093.00', 'Abgastemperaturfühler mit Keramikschutzhülle'], ['h03-398.01', 'Netzstecker-Schalter für Kesselkreispumpe'],
    ['h03-425.01', 'DIN-Leiste für Lüftungsanlage'], ['H1002378', 'Servicepaket für Luftregelung'],
    ['h23-050.01', 'Außenglas 50/35/45 (473 x 323 x 404 x 4)'], ['h35-050.01', 'Außenglas 51/51/51 (473 x 473 x 463 x 4)'], ['h47-042.01', 'Außenglas 60/35/50 (574 x 324 x 456 x 4)'],
    ['h19-042.01', 'Außenglas 67/45/51 (660 x 440 x 463 x 4)'], ['h19-424.00', 'Innenglas 67/45/51 (624 x 404 x 419 x 4)'], ['hd-264.01', 'Außenglas 76/45/57 (723 x 423 x 523 x 4)'],
    ['h50-5000.00', 'Außenglas 80/35/50 (765 x 326 x 456 x 4)'], ['h48-029.01', 'Außenglas 60/50 (564 x 453 x 4)'], ['h48-033.01', 'Innenglas 60/50 (519 x 408 x 4)'],
    ['h07-084.03', 'Außenglas 63/51 (587 x 481 x 4)'], ['h07-090.01', 'Innenglas 63/51 (542 x 436 x 4)'], ['hd-157.00', 'Innenglas 78/57 (689 x 479 x 4)'], ['h18-033.00', 'Außenglas 89/45 (858 x 406 x 4)'],
    ['hun-0165.02', 'Universal-Glashalter ECKA + HAKA'],
    ['hun-0176.00', 'Zugseil (HAKA 60/50, 80/50, 89/45, ECKA 50/35/45)'], ['hun-0177.00', 'Zugseil (ECKA 90/40/40)'], ['hun-0178.00', 'Zugseil (ECKA 60/35/50, 80/35/50)'],
    ['hun-0179.00', 'Zugseil (ECKA 51/51/51, 67/45/51, UKA 35er)'], ['hun-0180.00', 'Zugseil (HAKA 67/51, 78/57, 110/51, 150/51)'], ['hun-0181.00', 'Zugseil (ECKA 76/45/57)'],
    ['hun-0183.00', 'Zugseil (UKA 37/55, 37/75, 37/95)'], ['hun-0186.00', 'Zugseil (HAKA 89/72)'],
    ['hun-0167.00', 'Umlenkrolle Schiebesystem'], ['hun-0294.00', 'Bolzen + Lagerung (Laufrolle)'], ['Spoj-Z005', 'Karabinerhaken DIN 5299, 5 x 50 mm'],
    ['h03-543A', 'Zusatzgewicht UKA 35/60/35/50h'], ['h03-543B', 'Zusatzgewicht UKA 35/45/35/50h'], ['h03-543C', 'Zusatzgewicht UKA 35/80/35/50h'],
    ['h19-215.00', 'Gewicht 0,2 kg'], ['h19-427.00', 'Gewicht 0,1 kg'],
    ['H1000595', 'Lufthebel schwarz'], ['H1001499', 'Abdeckkappe für Lufthebel schwarz'], ['h28-092.01', 'Sicherheitsspange'],
    ['h25-254.02', 'Obere Aufhängung links'], ['h25-054.02', 'Obere Aufhängung'], ['h47-760L.02', 'Türzarge 60/35/50L'], ['h48-921L.02', 'Türrahmen 60/50 Doppelverglasung links'],
    ['H1001419', 'Blendrahmen 60/50 4-seitig 80 mm 2 x 45° schwarz'], ['h48-1430.00', 'Profilleiste 1 60/50 (Profil HP-057)'], ['h58-1431.01', 'Profilleiste 2 80/50 (Profil HP-057)'],
    ['H1000291', 'Türgriff schwarz klappbare Tür'], ['H1000292', 'Türgriff schwarz klappbare Ecktür rechts'], ['H1000293', 'Türgriff schwarz klappbare Ecktür links'], ['H1000944', 'Flachgriff schwarz klappbare Tür'],
    ['Spoj-S125', 'Schraube Blendrahmen TORX M5 x 6 schwarz (BN 9524)'], ['Spoj-S029', 'Schraube TORX M4 x 25 schwarz 8.8 (ISO 14581)'],
    ['H1001928', 'Servicepaket Heiztüren ECK-Geräte Einfachverglasung'], ['H1001926', 'Servicepaket Heiztüren ECK-Geräte Doppelverglasung'], ['H1001919', 'Servicepaket Heiztüren Front-Geräte S (neues Profil)'],
    ['tes-015', 'Thermischer Kleber 1100 °C, 500 g'], ['tes-013', 'Klebeband 25 mm / 50 m schwarz'], ['tes-077', 'Klebeband ALU 25 mm / 25 m schwarz'], ['Dopl-534.00', 'Klebeband Isolierungspapier'],
    ['h49-8003.00', 'BLOX U77 Part 3'], ['h49-8005.00', 'BLOX U77 Part 5'], ['h47-8006.00', 'BLOX E75 Part 6'],
    ['H1002436', 'BETONTEC Set Anthrazit'], ['H1002437', 'BETONTEC Set Bronze'], ['H1002432', 'BETONTEC Set Quarz'], ['H1002434', 'BETONTEC Set Olive'], ['H1002433', 'BETONTEC Set Gold']
  ];
  const NAME = {}; KAT.forEach(([n, t]) => { NAME[n] = t; });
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
    const st = /steuer/i.test(p), di = /display/i.test(p) && !/ohne\s+(funk)?display/i.test(p), nt = /netzteil/i.test(p), kb = /kabel(?!los)/i.test(p), kl = /zuluftklappe/i.test(p);
    const all = !(st || di || nt || kb || kl) && /\bHOS\b/i.test(part), l = [];
    if (st || all) l.push(T ? HOS[T] + ' (Steuereinheit)' : '');
    // Zu jeder Steuereinheit gehören immer Netzteil und Kabel, fast immer auch das Funkdisplay (Regel des Technikers) – außer es steht „ohne …“ da
    const ganz = all || st, oh = w => new RegExp('ohne\\s+(funk|netz)?' + w, 'i').test(p);
    if (di || (ganz && !oh('display'))) l.push(DISP + ' (Display)');
    if (nt || (ganz && !oh('teil'))) l.push(NETZ + ' (Netzteil)');
    if (kb || (ganz && !oh('kabel'))) l.push(KABEL + ' (Kabel)');
    if (kl && /125/.test(p)) l.push(KLAPPE + ' (Zuluftklappe)');
    if (!l.length) return { kind: 'hos', dev, art: 'Art.-Nr. offen: Teil nicht in der Liste', ok: false };
    if (l.includes('')) return { kind: 'hos', dev, art: 'Art.-Nr. offen: HOS-Typ fehlt', ok: false };
    // Bestellliste: [Nummer, Bezeichnung, Stück je Eintrag]
    const pp = l.map(x => { const [nr, w] = x.split(' ('); return [nr, w.slice(0, -1) === 'Steuereinheit' ? 'Steuereinheit ' + dev : NAME[nr] || w.slice(0, -1), 1]; });
    // Display, Netzteil und Kabel gibt es nur zusammen: in der Bestellliste ein Satz
    const SET = [DISP, NETZ, KABEL], ps = SET.every(n => pp.some(x => x[0] === n)) ? pp.filter(x => !SET.includes(x[0])).concat([['HOS-Satz Display + Netzteil + Kabel', `je Satz: ${DISP} Display · ${NETZ} Netzteil · ${KABEL} Kabel`, 1]]) : pp;
    return { kind: 'hos', dev, art: 'Art.-Nr. ' + l.join(', '), ok: true, p: ps };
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
      const g = GLAS[m.T + ' ' + m.key]; if (!g) return no('Art.-Nr. offen: Scheibe nicht in der Liste');
      const a = /au(ß|ss)en/i.test(part), i = /innen/i.test(part), L = s => (s === 'a' ? g.a : g.i) + (s === 'a' && g.an ? ` (für ${g.an})` : '');
      const gp = s => [g[s], (s === 'a' ? 'Außenglas ' : 'Innenglas ') + (g.an && s === 'a' ? 'ECKA ' + g.an : m.T + ' ' + m.key), 1];
      if (a || i) return (a ? g.a : g.i) ? { kind: k, dev, art: 'Art.-Nr. ' + L(a ? 'a' : 'i'), ok: true, p: [gp(a ? 'a' : 'i')] } : no(`Art.-Nr. offen: ${a ? 'Außen' : 'Innen'}glas nicht in der Liste`);
      // Ohne „außen“ oder „innen“ steht nicht fest, welche Scheibe es war → in der Bestellliste unter „Bitte prüfen“
      return { kind: k, dev, art: 'Art.-Nr. ' + ['a', 'i'].filter(s => g[s]).map(s => (s === 'a' ? 'außen ' : 'innen ') + L(s)).join(', '), ok: true, unsure: 'außen oder innen?' };
    }
    if (k !== 'seil' && m.T !== 'UKA') return no('Art.-Nr. offen: gibt es nur für UKA, Gerät prüfen');
    if (!m.key) return no('Art.-Nr. offen: Maß fehlt');
    const yes = (art, p) => ({ kind: k, dev, art, ok: true, p });
    if (k === 'seil') {
      // Ein Satz = 2 Zugseile, 4 Umlenkrollen, 8 Laufrollen (Bolzen + Lagerung), 2 Karabiner
      const set = z => [['Zugseil-Satz ' + z, `je Satz: 2× Zugseil ${z} · 4× Umlenkrolle hun-0167.00 · 8× Laufrolle hun-0294.00 · 2× Karabiner Spoj-Z005`, 1]];
      // HAKA 89/45: beide Längen (782 und 880 mm) haben laut Techniker hun-0176.00
      if (m.T === 'HAKA' && m.key === '89/45') return yes('Zugseil hun-0176.00', set('hun-0176.00'));
      const z = (SEIL[m.T] || {})[m.key]; return z ? yes(`Zugseil ${z[0]}`, set(z[0])) : no('Zugseil-Nr. steht nicht in der Übersicht');
    }
    const e = UKA[m.key]; if (!e) return no('Art.-Nr. steht nicht in der Übersicht');
    if (k === 'u') return yes('Art.-Nr. ' + e[0], [[e[0], 'Innere U-Schiene UKA ' + m.key, 1]]);
    const one = /leiste\s*([12])(?![\dx×])/i.exec(part), l = one ? [e[1][one[1] - 1]] : e[1];
    return yes('Art.-Nr. ' + l.map(x => `${x[0]} (${x[1]} mm)`).join(' + '), l.map(x => [x[0], `Schutzleiste ${x[1]} mm`, 1]));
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
  return { find, line, kind, strip, named, fix, check, KAT: KAT.map(([n, t]) => t + ' – Art.-Nr. ' + n) };
})();
