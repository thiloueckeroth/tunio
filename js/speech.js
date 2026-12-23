// Spracherkennung des Browsers (Chrome auf Android, Safari auf iPhone).
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const supported = !!SR;
let active;

const ERRORS = {
  'not-allowed': 'Das Mikrofon ist nicht freigegeben. Bitte im Browser erlauben oder die Antwort eintippen.',
  'service-not-allowed': 'Spracherkennung ist hier nicht verfügbar. Bitte die Antwort eintippen.',
  'audio-capture': 'Kein Mikrofon gefunden. Bitte die Antwort eintippen.',
  'network': 'Die Spracherkennung braucht Internet. Bitte die Antwort eintippen.'
};

export const stop = () => active?.stop(); // beenden und auswerten
export function cancel() { const a = active; active = null; a?.abort(); }

// Liefert alle Lesarten des Gesagten, [] wenn nichts zu hoeren war und null bei Abbruch.
export function listen(lang, onText, goodEnough) {
  cancel();
  return new Promise((ok, no) => {
    const r = new SR();
    let heard = [], error, timer;
    active = r;
    r.lang = lang; r.interimResults = true; r.maxAlternatives = 5; r.continuous = false;
    r.onresult = e => {
      const results = [...e.results];
      const best = results.map(x => x[0].transcript).join(' ').trim();
      const last = results[results.length - 1], before = results.slice(0, -1).map(x => x[0].transcript).join(' ');
      heard = [best, ...[...last].map(a => (before + ' ' + a.transcript).trim())];
      onText(best);
      if (goodEnough(heard)) r.stop();
    };
    r.onerror = e => { error = e.error; };
    r.onend = () => {
      clearTimeout(timer);
      if (active !== r) return ok(null);
      active = null;
      if (ERRORS[error] && !heard.length) no(new Error(ERRORS[error])); else ok(heard);
    };
    timer = setTimeout(() => r.stop(), 10000);
    r.start(); // direkt im Fingertipp, sonst blockiert das iPhone
  });
}
