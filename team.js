/* =====================================================================
   HOXTER – Techniker: wer gehört zum Team, und wer arbeitet an diesem Gerät?
   Die Liste steht in tourenplaner.json (Feld „team“) in Google Drive, nie hier im Programm.
   Termine ohne Feld „tech“ gehören dem ersten Techniker (t1). Solange es nur einen gibt, ändert sich nichts.
   ===================================================================== */
'use strict';
const HXTeam = (() => {
  const T1 = 't1', NAME1 = 'Aaron Schmid', START1 = 'Betzigau, Deutschland', KM1 = 'Haidmühlweg 5, 92665 Altenstadt an der Waldnaab';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const low = s => String(s || '').trim().toLowerCase();
  // x = alles aus tourenplaner.json außer den Terminen
  function list(x) {
    x = x || {}; const l = (Array.isArray(x.team) ? x.team : []).filter(t => t && t.id).map(t => ({ id: String(t.id), name: t.name || '', mail: t.mail || '', start: t.start || '', km: t.km || '' }));
    if (!l.some(t => t.id === T1)) l.unshift({ id: T1, name: '', mail: '', start: '', km: '' });
    const a = l.find(t => t.id === T1); a.name = a.name || x.techName || NAME1; a.start = a.start || x.startLocation || START1;
    l.forEach(t => { t.start = t.start || a.start; t.km = t.km || KM1; });
    return l;
  }
  const mails = () => ['hxp_drive', 'hxu_drive'].map(k => low((get(k) || {}).mail)).filter(Boolean);
  /* Wer bin ich? Erst die Wahl an diesem Gerät, dann das Google-Konto. '' = bitte fragen */
  function me(l) {
    if (l.length < 2) return T1;
    const w = get('hx_ich'); if (l.some(t => t.id === w)) return w;
    const m = mails(), t = l.find(t => t.mail && m.includes(low(t.mail))); if (t) { put('hx_ich', t.id); return t.id; }
    return '';
  }
  // Für den Bogen merken, der die Terminliste sonst nicht braucht
  function keep(l) { const t = l.find(x => x.id === me(l)), n = t ? { id: t.id, name: t.name, km: t.km } : null; if (JSON.stringify(get('hx_me')) !== JSON.stringify(n)) put('hx_me', n); return n; }
  const stored = () => get('hx_me') || { id: T1, name: NAME1, km: KM1 };
  const owner = a => a.tech || T1;
  const choose = id => put('hx_ich', id);
  return { T1, list, me, keep, stored, owner, choose };
})();
