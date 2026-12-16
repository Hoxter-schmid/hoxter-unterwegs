'use strict';
/* HOXTER – Google-Anmeldung automatisch erneuern.
   Google gibt Browser-Apps nur einen Zugang für 1 Stunde, und das Google-Fenster darf nur aus einem
   Klick heraus aufgehen. Darum wird kurz vor Ablauf (oder danach) der nächste harmlose Klick genutzt.
   Nie bei Eingabefeldern, Links, Unterschrift oder Knöpfen, die selbst ein Fenster öffnen.
   ready()  – war schon einmal verbunden, Google-Bibliothek geladen
   exp()    – Ablaufzeit in ms (0 = abgelaufen)
   allow(t) – darf ein Klick auf dieses Element genutzt werden?
   done(x)  – nach Erfolg; x = true, wenn die Anmeldung schon abgelaufen war */
function HXAutoLogin({ ready, exp, login, allow, done }) {
  const EARLY = 15 * 60000, PAUSE = 10 * 60000;
  let busyUntil = 0, pause = 0;
  window.addEventListener('click', e => {
    const now = Date.now(), t = e.target;
    if (now < busyUntil || now < pause || !navigator.onLine || exp() - now > EARLY || !ready()) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return;   // Klick hat schon ein Fenster geöffnet
    if (!(t instanceof Element) || t.closest('a,textarea,select,canvas,[contenteditable],input:not([type=checkbox]):not([type=radio])') || !allow(t)) return;
    const was = exp() < now + 60000;
    busyUntil = now + 120000; pause = now + PAUSE;      // höchstens ein Versuch alle 10 Minuten
    login().then(() => done(was)).catch(err => console.warn('Automatische Anmeldung:', err.message)).finally(() => { busyUntil = 0; });
  });
}
