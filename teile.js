/* =====================================================================
   HOXTER – Artikelnummern nach Gerät: Zugseil, U-Schiene, Schutzleisten
   Quelle: „Zugseil_Übersicht_2026“ (Stand Dezember 2026). U-Schienen und Schutzleisten gibt es nur für UKA.
   ===================================================================== */
'use strict';
const HXTeile = (() => {
  // Modell: [Zugseil-Nr., Länge mm]
  const SEIL = {
    HAKA: { '60/50': ['hun-0176.00', 782], '67/51': ['hun-0180.00', 830], '78/57': ['hun-0180.00', 830], '80/50': ['hun-0176.00', 782], '89/72': ['hun-0186.00', 1163], '110/51': ['hun-0180.00', 830], '150/51': ['hun-0180.00', 830] },
    ECKA: { '50/35/45': ['hun-0176.00', 782], '51/51/51': ['hun-0179.00', 815], '60/35/50': ['hun-0178.00', 690], '67/45/51': ['hun-0179.00', 815], '76/45/57': ['hun-0181.00', 867], '80/35/50': ['hun-0178.00', 690], '90/40/40': ['hun-0177.00', 730] },
    UKA: { '35/45': ['hun-0179.00', 815], '35/60': ['hun-0179.00', 815], '35/80': ['hun-0179.00', 815], '37/55': ['hun-0183.00', 984], '37/75': ['hun-0183.00', 984], '37/95': ['hun-0183.00', 984], '56/50': ['hun-0184.00', 1100], '69/48': ['hun-0185.00', 1140], '86/50': ['hun-0187.00', 1239] }
  };
  const S = [['H49-1500', 277], ['H49-1501', 383]], L37 = [['H61-1500', 292], ['H61-1501', 463]];
  // UKA-Modell: [U-Schiene, Schutzleisten 1 und 2 mit Länge mm]
  const UKA = {
    '35/45': ['h69-1400.00', S], '35/60': ['h49-073.01', S], '35/80': ['h59-1400.00', S],
    '37/55': ['h28-095.00', L37], '37/75': ['h28-395.00', L37], '37/95': ['h28-495.00', L37], '37/125': ['h61-1400.00', L37],
    '56/50': ['h39-049.00', [['H73-1500', 483], ['H73-1501', 419]]], '69/48': ['h28-795.00', [['H75-1500', 615], ['H75-1501', 403]]], '86/50': ['h40-049.00', [['H74-1500', 783], ['H73-1501', 419]]]
  };
  const RE = { seil: /zugseil|seilzug|seilzüge|umlenkrolle|laufrolle|karabiner|schiebetechnik/i, u: /(^|[^a-zäöüß])u-?\s?schiene/i, leiste: /schutzleiste|putzschutz(leiste|schiene)/i };
  // ECKA 76/45/51 gibt es nicht, richtig ist 76/45/57
  const fix = s => String(s == null ? '' : s).replace(/\b76(\s*[\/x]\s*)45(\s*[\/x]\s*)51(?!\d)/gi, '76$145$257');
  const kind = s => Object.keys(RE).find(k => RE[k].test(s)) || '';
  // „UKA 37/75/37/57“, „ECKA 60/35/50S“, „HAKA 110/51 Tunnel“ → Typ und Maß
  function model(s) {
    s = fix(s);
    const m = /\b(HAKA|ECKA|UKA|BLOX|HE|GT)\b\s*([A-Z]?\d{2,3}[A-Z]?(?:\s*[\/x \-]\s*\d{2,3}(?!\d)[A-Z]?){0,3})?/i.exec(String(s || '')); if (!m) return null;
    const T = m[1].toUpperCase(), size = (m[2] || '').trim().replace(/\s*[\/x \-]\s*/gi, '/'), num = size.replace(/[A-Z]/gi, '').split('/').filter(Boolean);
    return { T, size, key: num.slice(0, T === 'ECKA' ? 3 : 2).join('/'), name: T + (size ? ' ' + size : ''), rest: String(s).slice(m.index) };
  }
  /* Teil + Gerät → { kind, dev: „UKA 37/75“, art: „Art.-Nr. …“, ok } ; null, wenn es für das Teil keine Liste gibt.
     texts: der erste Text mit einer Gerätebezeichnung zählt. */
  function find(part, ...texts) {
    const k = kind(part); if (!k) return null;
    const M = texts.map(model).filter(Boolean), m = M.find(x => x.key) || M[0], dev = m ? m.name : '', no = art => ({ kind: k, dev, art, ok: false });
    if (!m) return no('Art.-Nr. offen: Gerät fehlt');
    if (k !== 'seil' && m.T !== 'UKA') return no('Art.-Nr. offen: gibt es nur für UKA, Gerät prüfen');
    if (!m.key) return no('Art.-Nr. offen: Maß fehlt');
    const yes = art => ({ kind: k, dev, art, ok: true });
    if (k === 'seil') {
      // In der Übersicht steht hun-0176.00 bei zwei Längen (782 und 880 mm)
      if (m.T === 'HAKA' && m.key === '89/45') return /89\s*\/\s*45\s*\(?a\b/i.test(m.rest) ? yes('Zugseil hun-0176.00') : no('Zugseil hun-0176.00 (Nummer bitte prüfen)');
      const z = (SEIL[m.T] || {})[m.key]; return z ? yes(`Zugseil ${z[0]}`) : no('Zugseil-Nr. steht nicht in der Übersicht');
    }
    const e = UKA[m.key]; if (!e) return no('Art.-Nr. steht nicht in der Übersicht');
    if (k === 'u') return yes('Art.-Nr. ' + e[0]);
    const one = /leiste\s*([12])(?![\dx×])/i.exec(part), l = one ? [e[1][one[1] - 1]] : e[1];
    return yes('Art.-Nr. ' + l.map(x => `${x[0]} (${x[1]} mm)`).join(' + '));
  }
  // Für Packlisten: „UKA 37/75: Art.-Nr. h28-395.00“
  const line = (part, a) => { const r = find(part, a.device, a.issue, a.desc); return r ? (r.dev ? r.dev + ': ' : '') + r.art : ''; };
  // Im Bogen angehängtes „ – UKA 37/75 – Art.-Nr. …“ wieder abnehmen; named: steht das Gerät schon in der Zeile?
  const strip = s => String(s).replace(/( – (?:HAKA|ECKA|UKA)\b[^–]*)? – (?:Art\.-Nr\. h\d|Zugseil hun-)[^–]*$/i, '');
  const named = s => !!(model(s) || {}).key;
  return { find, line, kind, strip, named, fix };
})();
