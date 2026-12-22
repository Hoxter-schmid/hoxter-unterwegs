/* =====================================================================
   HOXTER Planer – Tour planen
   Mehrere Termine sammeln (wie gewohnt im Formular, nur ohne Datum und Uhrzeit),
   beste Reihenfolge suchen, auf Tage verteilen (mit Hotel), prüfen, auf der Karte zeigen.
   Gesammelte Termine bleiben nur auf diesem Gerät (hxp_tour), bis „Übernehmen“ gedrückt wird.
   Die Karte zeigt nur die Mitte der Postleitzahl. Kartenbilder: © OpenStreetMap.
   ===================================================================== */
'use strict';
window.HXTour = (() => {
  const KEY = 'hxp_tour', COL = ['#3b82f6', '#f59e0b', '#10b981', '#a855f7', '#ef4444', '#14b8a6'];
  const FIELDS = ['dealer', 'bv', 'customer', 'address', 'phone', 'email', 'device', 'issue', 'desc', 'note'];
  const isOn = () => document.body.classList.contains('tm');
  const nextWork = ymd => { let d = ymd; do { d = addDays(d, 1); } while (/^(Samstag|Sonntag)$/.test(wdOf(d))); return d; };
  const firstWork = () => { const t = todayYmd(); return nextWork(t); };
  let T = load(), TEDIT = null, PLAN = null, calcNo = 0, MAP = null, LAYER = null;
  function load() {
    let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    o = o || {}; return { start: o.start || startLoc(), end: o.end || startLoc(), date: o.date || firstWork(), dep: o.v >= 2 && o.dep || '08:00', fin: o.fin || '18:00', stops: Array.isArray(o.stops) ? o.stops : [], hotels: o.hotels || {}, manual: !!o.manual, breaks: Array.isArray(o.breaks) ? o.breaks : [], v: 2 };
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) {} };
  const nameOf = s => s.bv || s.customer || s.dealer || 'Termin';
  const placeOf = s => (/\b\d{5}\b.*/.exec(s.address || '') || [''])[0];
  const locPlz = s => plzIn(s) || (/betzigau/i.test(s || '') ? '87488' : '');

  /* ---------- Prüfliste ---------- */
  function checks(s) {
    const w = [], pz = plzIn(s.address), bad = [];
    if (!s.address) bad.push('Adresse fehlt – ohne PLZ kann die Tour nicht berechnet werden');
    else if (!pz) bad.push('In der Adresse steht keine 5-stellige PLZ');
    else if (typeof PLZ_GEO !== 'undefined' && !PLZ_GEO[pz]) (plzGeo(pz) ? w : bad).push(`PLZ ${pz} kenne ich nicht – Tippfehler?`);
    if (s.address && pz) { const before = s.address.split(pz)[0].replace(/[,\s]+$/, ''); if (!/\d/.test(before) || !/[a-zäöüß]{3}/i.test(before)) w.push('Straße oder Hausnummer fehlt'); }
    if (!s.phone) w.push('Telefonnummer fehlt'); else if (s.phone.split(' / ').some(x => x.replace(/\D/g, '').length < 8)) w.push('Telefonnummer zu kurz');
    if (!s.customer && !s.bv) w.push('Kunde fehlt');
    const c = HXTeile.check(s.device); if (c) w.push(c.msg + (c.fix ? ' – meintest du ' + c.fix + '?' : ''));
    if (!s.device) w.push('Gerät fehlt');
    const far = farCheck(s.dealer, s.address, ''); if (far) w.push(farText(far));
    const dup = findDupes(s, null).filter(a => a.date >= todayYmd()); if (dup.length) w.push('Schon eingeplant: ' + dupeText(dup));
    return { bad, w };
  }

  /* ---------- Reihenfolge: kürzeste Fahrt von Start über alle Termine zum Ziel (geschätzt über Luftlinie) ---------- */
  function estMin(p1, p2) {
    if (p1 === p2) return 0;
    const a = plzGeo(p1), b = plzGeo(p2); if (!a || !b) return 999;
    const km = plzKm(p1, p2) * 1.3, v = km < 20 ? 45 : km < 80 ? 65 : 90; return km / v * 60;
  }
  function bestOrder(list, sp, ep) {
    const n = list.length; if (n < 2) return list.slice();
    const P = [sp, ...list.map(s => plzIn(s.address)), ep], D = P.map(a => P.map(b => estMin(a, b)));
    let ord;
    if (n <= 11) {   // genau: alle Möglichkeiten (Held-Karp)
      const N = 1 << n, dp = new Float64Array(N * n).fill(Infinity), pr = new Int8Array(N * n).fill(-1);
      for (let j = 0; j < n; j++) dp[(1 << j) * n + j] = D[0][j + 1];
      for (let m = 1; m < N; m++) for (let j = 0; j < n; j++) {
        const v = dp[m * n + j]; if (!(m & (1 << j)) || v === Infinity) continue;
        for (let k = 0; k < n; k++) { if (m & (1 << k)) continue; const m2 = m | (1 << k), c = v + D[j + 1][k + 1]; if (c < dp[m2 * n + k]) { dp[m2 * n + k] = c; pr[m2 * n + k] = j; } }
      }
      let m = N - 1, j = 0, b = Infinity; for (let k = 0; k < n; k++) { const c = dp[m * n + k] + D[k + 1][n + 1]; if (c < b) { b = c; j = k; } }
      ord = []; while (j >= 0) { ord.unshift(j); const p = pr[m * n + j]; m &= ~(1 << j); j = p; }
    } else {         // viele Termine: nächster Nachbar, dann Abschnitte umdrehen, solange es kürzer wird
      const left = new Set(list.map((_, i) => i)); ord = []; let cur = 0;
      while (left.size) { let b = null; left.forEach(k => { if (b === null || D[cur][k + 1] < D[cur][b + 1]) b = k; }); ord.push(b); left.delete(b); cur = b + 1; }
      const len = o => o.reduce((t, k, i) => t + D[i ? o[i - 1] + 1 : 0][k + 1], 0) + D[o[o.length - 1] + 1][n + 1];
      for (let better = true, g = 0; better && g < 50; g++) { better = false; for (let i = 0; i < n - 1; i++) for (let k = i + 1; k < n; k++) { const o2 = ord.slice(0, i).concat(ord.slice(i, k + 1).reverse(), ord.slice(k + 1)); if (len(o2) < len(ord) - 0.01) { ord = o2; better = true; } } }
    }
    return ord.map(i => list[i]);
  }
  function sortStops() {
    const ok = T.stops.filter(s => plzGeo(plzIn(s.address))), rest = T.stops.filter(s => !ok.includes(s));
    T.stops = bestOrder(ok, locPlz(T.start), locPlz(T.end)).concat(rest); T.manual = false; save();
  }

  /* ---------- Zeiten ausrechnen; neue Tage nur dort, wo der Techniker „Hier Tag beenden“ gesetzt hat ---------- */
  const tourList = () => T.stops.filter(s => plzGeo(plzIn(s.address)));
  function fixBreaks() { const n = tourList().length; T.breaks = [...new Set(T.breaks.map(Number))].filter(i => i > 0 && i < n).sort((a, b) => a - b); }
  async function plan() {
    const n = ++calcNo, sp = locPlz(T.start), ep = locPlz(T.end), dep = toMin(T.dep); fixBreaks();
    const days = []; let day = null, cur = sp, t = dep, date = T.date;
    const newDay = (from, label) => { day = { date, from, label, items: [], col: COL[days.length % COL.length] }; days.push(day); t = dep; };
    newDay(sp, T.start.split(',')[0]);
    const list = tourList(), brk = new Set(T.breaks);
    for (let i = 0; i < list.length; i++) {
      const s = list[i], pz = plzIn(s.address), last = i === list.length - 1;
      if (i && brk.has(i)) {                                    // Übernachtung, am nächsten Arbeitstag weiter
        const prev = day.items[day.items.length - 1], hotel = T.hotels[days.length - 1] || '';
        day.hotel = hotel; day.hotelPlz = locPlz(hotel) || plzIn(prev.s.address);
        if (locPlz(hotel)) { const hb = await legTo(plzIn(prev.s.address), locPlz(hotel)); day.endLeg = hb; day.endAt = prev.end + (hb ? planD(hb) : 0); } else day.endAt = prev.end;
        date = nextWork(date); newDay(day.hotelPlz, hotel ? hotel : 'Hotel bei ' + placeOf(prev.s)); cur = day.from;
      }
      const l = cur ? await legTo(cur, pz) : null, arr = up30(t + (l ? planD(l) : 0)), end = arr + (+s.dur || 60);
      const back = last && ep ? await legTo(pz, ep) : null;
      if (n !== calcNo) return null;
      day.items.push({ s, l, arr, end, home: end + (back ? planD(back) : 0), back, idx: i });
      cur = pz; t = end;
    }
    const lastDay = days[days.length - 1], li = lastDay.items[lastDay.items.length - 1];
    if (li) { lastDay.endLeg = li.back; lastDay.endAt = li.home; lastDay.final = true; } else lastDay.final = true;
    return n === calcNo ? days : null;
  }

  /* ---------- Anzeige ---------- */
  function open() {
    T = load(); document.body.classList.add('tm'); showForm(true); clearForm(false);
    if (T.start !== startLoc() && !T.stops.length) { T.start = T.end = startLoc(); }
    if (!T.manual) sortStops();
    render(); $('#raw').focus({ preventScroll: true });
  }
  function close() { document.body.classList.remove('tm'); TEDIT = null; clearForm(false); render(); destroyMap(); }
  function reset() { TEDIT = null; }
  function add(o) {
    const s = { k: Math.max(Date.now(), ...T.stops.map(x => x.k + 1)), dur: o.dur }; FIELDS.forEach(f => s[f] = o[f] || '');
    if (TEDIT) { const i = T.stops.findIndex(x => x.k === TEDIT); if (i >= 0) { s.k = TEDIT; T.stops[i] = s; } TEDIT = null; toast('✓ Geändert'); }
    else { T.stops.push(s); toast('➕ ' + nameOf(s) + ' zur Tour hinzugefügt – ' + T.stops.length + ' Termine'); }
    if (!T.manual) sortStops(); save(); clearForm(false); render(); $('#raw').focus({ preventScroll: true });
  }
  function edit(k) {
    const s = T.stops.find(x => x.k === k); if (!s) return;
    clearForm(false); TEDIT = k; FIELDS.forEach(f => $('#f-' + f).value = s[f] || ''); setPhones(s.phone); FDUR = +s.dur || null; FAUTO = false; drawDurs();
    $('#formT').textContent = '✏️ Tour-Termin ändern'; $('#fsave').textContent = 'Änderung übernehmen'; $('#fclear').textContent = 'Abbrechen';
    devCheck(); $('#formPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); $('#f-customer').focus({ preventScroll: true });
  }
  const durSel = s => `<select data-tour="dur" data-k="${s.k}" title="Dauer vor Ort">${[...new Set([...DURS, +s.dur || 60])].sort((x, y) => x - y).map(m => `<option value="${m}" ${m === (+s.dur || 60) ? 'selected' : ''}>${durTxt(m)}</option>`).join('')}</select>`;
  const legTxt = l => l ? '🚗 ' + esc(planTxt(l)) : '';
  function stopHtml(it, no, col) {
    const s = it.s, c = checks(s), i = T.stops.indexOf(s);
    return `${it.l ? `<div class="tr-leg">${legTxt(it.l)}</div>` : ''}<div class="tr-st${c.bad.length ? ' bad' : ''}">
      <span class="tr-no" style="background:${col}">${no}</span>
      <div class="tr-t"><b class="tr-time">${it.arr != null ? hm(it.arr) : '–'}</b><small>${it.arr != null ? 'bis ' + hm(it.end) : ''}</small></div>
      <div class="tr-m"><b>${esc(nameOf(s))}</b>${s.dealer && (s.bv || s.customer) ? ` <span class="src">${esc(s.dealer)}</span>` : ''}<br><span class="src">${esc(placeOf(s) || s.address || 'keine Adresse')}${s.device ? ' · ' + esc(s.device) : ''}${s.phone ? ' · ' + esc(s.phone) : ''}</span>
        ${c.bad.concat(c.w).map(x => `<div class="tr-w${c.bad.includes(x) ? ' b' : ''}">⚠ ${esc(x)}</div>`).join('')}</div>
      <div class="tr-b">${durSel(s)}<button class="nb" data-tour="up" data-i="${i}" title="Früher" ${i ? '' : 'disabled'}>↑</button><button class="nb" data-tour="dn" data-i="${i}" title="Später" ${i < T.stops.length - 1 ? '' : 'disabled'}>↓</button><button class="nb" data-tour="edit" data-k="${s.k}" title="Ändern">✎</button><button class="nb" data-tour="del" data-k="${s.k}" title="Aus der Tour nehmen">✕</button></div></div>`;
  }
  function render() {
    if (!isOn()) return;
    if (!$('#tour-root')) {
      $('#week').innerHTML = `<div id="tour-root" class="panel tour"><div class="fhead"><h2>🧭 Tour planen</h2><span class="sp"></span><button class="btn sm" data-tour="close" title="Tour bleibt auf diesem Gerät gemerkt">✕ Schließen</button></div>
        <p class="hint">Links wie gewohnt Termine erfassen, nur ohne Datum und Uhrzeit – „Zur Tour hinzufügen“. Die App sucht die kürzeste Reihenfolge und rechnet die Uhrzeiten aus. Die Tage teilst du selbst ein: nach dem letzten Termin des Tages „🌙 Hier Tag beenden“ drücken. Erst mit „Tour übernehmen“ werden es echte Termine.</p>
        <div class="tr-set">
          <label>Start<input data-tour="start" value=""></label><label>Ziel<input data-tour="end" value=""></label>
          <label>Erster Tag<input type="date" data-tour="date"></label><label>Abfahrt<input type="time" data-tour="dep"></label><label>Hinweis, wenn später als<input type="time" data-tour="fin" title="Nur ein Hinweis – die Tage teilst du selbst ein"></label>
        </div>
        <div class="tr-cols"><div id="tour-list"></div><div class="tr-mapw"><div id="tour-map"></div><div class="src" id="tour-mapn"></div></div></div></div>`;
    }
    const r = $('#tour-root'); [['start', T.start], ['end', T.end], ['date', T.date], ['dep', T.dep], ['fin', T.fin]].forEach(([k, v]) => { const i = r.querySelector(`[data-tour="${k}"]`); if (document.activeElement !== i) i.value = v; });
    PLAN = null; drawList(null); calc();
  }
  async function calc() {
    const d = await plan().catch(e => { console.warn('Tour', e); return null; });
    if (!d || !isOn()) return; PLAN = d; drawList(d); drawMap(d);
  }
  function drawList(days) {
    const box = $('#tour-list'); if (!box) return;
    if (!T.stops.length) { box.innerHTML = '<div class="panel empty">Noch keine Termine in der Tour. Links den Ticket-Text einfügen, Dauer wählen, „Zur Tour hinzufügen“.</div>'; drawMap([]); return; }
    if (!days) { const ok = box.querySelector('[data-tour=ok]'); if (ok) ok.disabled = true; else box.innerHTML = '<div class="hint">🚗 Fahrzeiten werden berechnet …</div>'; return; }
    const noPlz = T.stops.filter(s => !plzGeo(plzIn(s.address)));
    const allW = T.stops.reduce((t, s) => t + checks(s).w.length, 0), bad = T.stops.reduce((t, s) => t + checks(s).bad.length, 0);
    let no = 0, h = `<div class="tr-sum">${T.stops.length} Termine · ${days.length} ${days.length === 1 ? 'Tag' : 'Tage'}${allW ? ` · <span class="cw">⚠ ${allW} Hinweis${allW === 1 ? '' : 'e'}</span>` : ' · ✓ alles vollständig'}
      <span class="sp"></span><button class="btn sm" data-tour="sort" title="Kürzeste Reihenfolge suchen">🔀 Beste Reihenfolge</button>${T.manual ? '<span class="src">Reihenfolge von Hand</span>' : ''}</div>`;
    days.forEach((d, di) => {
      const other = ALL.filter(a => a.date === d.date);
      h += `<div class="tr-day" style="border-color:${d.col}"><div class="tr-dh"><b style="color:${d.col}">Tag ${di + 1} · ${esc(fmtLong(d.date))}</b><span class="src">Abfahrt ${esc(T.dep)} Uhr in ${esc(d.label)}</span>${di ? `<span class="sp"></span><button class="btn sm" data-tour="join" data-i="${d.items[0].idx}" title="Diesen Tag an den Tag davor hängen">⤴ Mit Vortag zusammenlegen</button>` : ''}</div>
        ${other.length ? `<div class="tr-w">⚠ An diesem Tag stehen schon ${other.length} Termin${other.length === 1 ? '' : 'e'} im Planer (${esc(other.map(a => a.time + ' ' + (a.bv || a.customer || a.dealer)).join(', '))}). Die Tour rechnet sie nicht mit ein.</div>` : ''}
        ${d.items.map((it, j) => stopHtml(it, ++no, d.col) + (j < d.items.length - 1 ? `<div class="tr-brk"><button class="btn sm" data-tour="brk" data-i="${it.idx + 1}" title="Übernachtung nach diesem Termin, am nächsten Arbeitstag weiter">🌙 Hier Tag beenden</button></div>` : '')).join('')}
        ${d.endAt > toMin(T.fin) ? `<div class="tr-w">⚠ Dieser Tag geht bis ca. ${hm(d.endAt)} Uhr – später als ${esc(T.fin)}. Willst du nach einem Termin „🌙 Hier Tag beenden“ drücken?</div>` : ''}
        ${d.final ? `<div class="tr-leg">${d.endLeg ? legTxt(d.endLeg) + ' nach ' + esc(T.end.split(',')[0]) : ''}${d.endAt != null && d.items.length ? ` · <b>zurück ca. ${hm(d.endAt)} Uhr</b>` : ''}</div>`
          : `<div class="tr-hotel">🏨 Übernachtung <input data-tour="hotel" data-d="${di}" value="${esc(T.hotels[di] || '')}" placeholder="PLZ Ort vom Hotel – leer: Gegend ${esc(placeOf(d.items[d.items.length - 1].s))}">${d.endLeg ? `<div class="src" style="margin-top:4px">${legTxt(d.endLeg)} · dort ca. ${hm(d.endAt)} Uhr</div>` : ''}${T.hotels[di] && !locPlz(T.hotels[di]) ? '<div class="tr-w">⚠ Beim Hotel fehlt die PLZ</div>' : ''}</div>`}</div>`;
    });
    if (noPlz.length) h += `<div class="tr-day" style="border-color:#c0392b"><div class="tr-dh"><b style="color:#ff8a80">Ohne Ort – nicht eingeplant</b></div>${noPlz.map(s => stopHtml({ s, arr: null }, '?', '#c0392b')).join('')}</div>`;
    h += `<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn pr" data-tour="ok" style="flex:1" ${bad || noPlz.length ? 'disabled title="Erst die rot markierten Termine korrigieren"' : ''}>✓ Tour übernehmen (${T.stops.length - noPlz.length} Termine)</button><button class="btn" data-tour="drop">Tour verwerfen</button></div>${OSM}`;
    box.innerHTML = h;
  }

  /* ---------- Karte ---------- */
  let LL = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve(); if (LL) return LL;
    LL = new Promise((ok, no) => {
      const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'leaflet.css'; document.head.appendChild(c);
      const s = document.createElement('script'); s.src = 'leaflet.js'; s.onload = ok; s.onerror = () => { LL = null; no(new Error('Karte nicht geladen')); }; document.head.appendChild(s);
    });
    return LL;
  }
  function destroyMap() { if (MAP) { MAP.remove(); MAP = null; LAYER = null; } }
  const ll = p => { const g = plzGeo(p); return g ? [g[0] / 100, g[1] / 100] : null; };
  async function drawMap(days) {
    const el = $('#tour-map'); if (!el) return;
    try { await loadLeaflet(); } catch (e) { $('#tour-mapn').textContent = 'Die Karte konnte nicht geladen werden.'; return; }
    if (!$('#tour-map')) return;
    if (MAP && MAP.getContainer() !== $('#tour-map')) destroyMap();
    if (!MAP) {
      MAP = L.map('tour-map', { zoomControl: true, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(MAP);
      LAYER = L.layerGroup().addTo(MAP); MAP.setView([47.72, 10.31], 8);
    }
    LAYER.clearLayers(); const pts = [], seen = {};
    const pin = (p, html, col, tip, big) => { let x = ll(p); if (!x) return null; const k = x.join(); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) x = [x[0] + 0.006 * (seen[k] - 1), x[1] + 0.008 * (seen[k] - 1)]; pts.push(x);
      L.marker(x, { icon: L.divIcon({ className: 'tr-pin', html: `<span style="background:${col}${big ? ';width:30px;height:30px;font-size:16px' : ''}">${html}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).bindTooltip(tip).addTo(LAYER); return x; };
    const home = locPlz(T.start), hx = pin(home, '🏠', '#1f2937', 'Start: ' + esc(T.start), true);
    if (locPlz(T.end) && locPlz(T.end) !== home) pin(locPlz(T.end), '🏁', '#1f2937', 'Ziel: ' + esc(T.end), true);
    let no = 0;
    days.forEach((d, di) => {
      const line = [ll(d.from) || hx].filter(Boolean);
      d.items.forEach(it => { const x = pin(plzIn(it.s.address), ++no, d.col, `<b>${no}. ${esc(nameOf(it.s))}</b><br>${esc(fmtNum(d.date))} ${hm(it.arr)} Uhr · ${durTxt(+it.s.dur || 60)}<br>${esc(placeOf(it.s))}${it.s.device ? '<br>' + esc(it.s.device) : ''}`); if (x) line.push(x); });
      if (!d.final && d.items.length) { const x = pin(d.hotelPlz, '🏨', d.col, 'Übernachtung ' + esc(T.hotels[di] || 'Gegend ' + placeOf(d.items[d.items.length - 1].s))); if (x) line.push(x); }
      if (d.final) { const e = ll(locPlz(T.end)); if (e) line.push(e); }
      if (line.length > 1) L.polyline(line, { color: d.col, weight: 4, opacity: .85, dashArray: '8 6' }).addTo(LAYER);
    });
    if (pts.length > 1) MAP.fitBounds(pts, { padding: [30, 30], maxZoom: 11 }); else if (pts.length) MAP.setView(pts[0], 10);
    setTimeout(() => MAP && MAP.invalidateSize(), 50);
    $('#tour-mapn').textContent = 'Punkte = Mitte der Postleitzahl, Linien = Luftlinie in Fahrreihenfolge. Farbe = Tag.';
  }

  /* ---------- Übernehmen ---------- */
  function commit() {
    if (!PLAN) return; const items = []; PLAN.forEach(d => d.items.forEach(it => items.push({ d: d.date, it })));
    const warn = T.stops.map(s => [nameOf(s), checks(s).w]).filter(x => x[1].length);
    if (warn.length && !confirm('Noch offene Hinweise:\n\n' + warn.map(([n, w]) => '• ' + n + ': ' + w.join('; ')).join('\n') + '\n\nTrotzdem übernehmen?')) return;
    if (!confirm(`${items.length} Termine an ${PLAN.length} ${PLAN.length === 1 ? 'Tag' : 'Tagen'} in den Planer übernehmen?\n\n` + PLAN.map(d => fmtLong(d.date) + ': ' + d.items.map(it => hm(it.arr) + ' ' + nameOf(it.s)).join(', ')).join('\n'))) return;
    const base = Date.now(), ids = [];
    change(() => items.forEach(({ d, it }, i) => { const o = { id: base + i, date: d, time: hm(it.arr), dur: +it.s.dur || 60, status: 'none' }; FIELDS.forEach(f => o[f] = it.s[f] || ''); ALL.push(normApp(o)); ids.push(o.id); }), `🧭 ${items.length} Termine übernommen`);
    T = { start: T.start, end: T.end, date: firstWork(), dep: T.dep, fin: T.fin, stops: [], hotels: {}, manual: false, breaks: [], v: 2 }; save(); PLAN = null;
    document.body.classList.remove('tm'); destroyMap(); clearForm(false); showForm(false); WEEK = weekKeyOfDate(items[0].d); window.render(); flash(ids[0]);
  }

  /* ---------- Ereignisse ---------- */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-tour]'); if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
    const a = el.dataset.tour, k = Number(el.dataset.k), i = Number(el.dataset.i);
    if (a === 'close') close();
    else if (a === 'sort') { sortStops(); render(); }
    else if (a === 'up' || a === 'dn') { const j = i + (a === 'up' ? -1 : 1); if (j >= 0 && j < T.stops.length) { [T.stops[i], T.stops[j]] = [T.stops[j], T.stops[i]]; T.manual = true; save(); render(); } }
    else if (a === 'edit') edit(k);
    else if (a === 'del') { const s = T.stops.find(x => x.k === k); if (s && confirm(nameOf(s) + ' aus der Tour nehmen?')) { const li = tourList().indexOf(s); T.stops = T.stops.filter(x => x !== s); if (li >= 0) T.breaks = T.breaks.map(b => b > li ? b - 1 : b); if (TEDIT === k) clearForm(false); save(); render(); } }
    else if (a === 'brk') { T.breaks.push(i); save(); render(); }
    else if (a === 'join') { T.breaks = T.breaks.filter(b => b !== i); save(); render(); }
    else if (a === 'drop') { if (confirm('Die ganze Tour verwerfen? Die gesammelten ' + T.stops.length + ' Termine sind dann weg (im Planer ist noch nichts eingetragen).')) { T.stops = []; T.hotels = {}; T.breaks = []; T.manual = false; save(); PLAN = null; render(); } }
    else if (a === 'ok') commit();
  });
  document.addEventListener('change', e => {
    const t = e.target, a = t.dataset && t.dataset.tour; if (!a) return;
    if (a === 'dur') { const s = T.stops.find(x => x.k === Number(t.dataset.k)); if (s) s.dur = +t.value; }
    else if (a === 'hotel') { const v = t.value.trim(); if (v) T.hotels[t.dataset.d] = v; else delete T.hotels[t.dataset.d]; }
    else if (a === 'date' || a === 'dep' || a === 'fin') { if (!t.value) return; T[a] = t.value; }
    else if (a === 'start' || a === 'end') { T[a] = t.value.trim() || startLoc(); if (!T.manual) sortStops(); }
    save(); render();
  });
  return { open, close, add, reset, render, isOn, _plan: plan, _best: bestOrder, _T: () => T };
})();
