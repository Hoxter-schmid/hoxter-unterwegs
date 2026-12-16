/* =====================================================================
   HOXTER – Fahrzeiten zwischen zwei Postleitzahlen
   Gesendet wird nur der ungefähre Mittelpunkt der Postleitzahl (keine Namen, keine Straßen)
   an den Routendienst des FOSSGIS e.V. (routing.openstreetmap.de, Daten © OpenStreetMap).
   Regeln des Dienstes: höchstens 1 Anfrage pro Sekunde – darum Warteschlange und Merkliste.
   Ohne Internet: Schätzung aus der Luftlinie (est: true).
   ===================================================================== */
'use strict';
const HXRoute = (() => {
  const URL0 = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/', KEY = 'hxp_route';
  const PUFFER = 1.1, MIN = 10;                 // 10 % Zuschlag für Verkehr, mindestens 10 Min. von Tür zu Tür
  let C = {}; try { C = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  let q = Promise.resolve(), last = 0; const run = {};
  const out = (sec, m, est) => ({ min: Math.max(MIN, Math.ceil(sec * PUFFER / 60)), km: Math.round(m / 1000), est: !!est });
  function estimate(a, b) {
    const r = Math.PI / 180, dp = (b[0] - a[0]) / 100 * r, dl = (b[1] - a[1]) / 100 * r;
    const h = Math.sin(dp / 2) ** 2 + Math.cos(a[0] / 100 * r) * Math.cos(b[0] / 100 * r) * Math.sin(dl / 2) ** 2;
    const km = 12742 * Math.asin(Math.sqrt(h)) * 1.3, v = km < 20 ? 45 : km < 80 ? 65 : 90;
    return out(km / v * 3600, km * 1000, true);
  }
  async function ask(a, b) {
    const w = last + 1100 - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); last = Date.now();
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000), p = x => (x[1] / 100).toFixed(2) + ',' + (x[0] / 100).toFixed(2);
    try {
      const r = await fetch(URL0 + p(a) + ';' + p(b) + '?overview=false', { signal: ctl.signal }), j = await r.json();
      if (j.code !== 'Ok') throw new Error(j.code || r.status);
      return [Math.round(j.routes[0].duration), Math.round(j.routes[0].distance)];
    } finally { clearTimeout(t); }
  }
  /* p1, p2 = Postleitzahlen, geo = Funktion PLZ → [Breite, Länge]×100. Ergebnis {min, km, est} oder null (PLZ unbekannt) */
  async function leg(p1, p2, geo) {
    const a = geo(p1), b = geo(p2); if (!a || !b) return null;
    if (p1 === p2) return out(0, 0);
    const k = p1 + '>' + p2; if (C[k]) return out(C[k][0], C[k][1]);
    if (!navigator.onLine) return estimate(a, b);
    if (!run[k]) { run[k] = q.then(() => ask(a, b)); q = run[k].catch(() => {}); run[k].then(() => delete run[k], () => delete run[k]); }
    try { C[k] = await run[k]; try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} return out(C[k][0], C[k][1]); }
    catch (e) { return estimate(a, b); }
  }
  return { leg };
})();
