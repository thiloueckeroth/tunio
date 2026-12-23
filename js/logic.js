// Reine Spielregeln, ohne Oberflaeche.
export const DURATIONS = { 3: { name: 'Leicht', points: 100 }, 2: { name: 'Mittel', points: 200 }, 1: { name: 'Schwer', points: 300 } };
export const POSITIONS = { start: { name: 'Anfang', factor: 1 }, middle: { name: 'Mitte', factor: 1.5 }, end: { name: 'Ende', factor: 2 } };
const END_GAP = 6; // Abstand zum Schluss, weil dort meist nur Stille oder Ausblenden kommt
const START_GAP = 3; // die ersten Sekunden sind oft nur Rauschen oder Stille

export function clipStart(position, duration, seconds) {
  const last = Math.max(0, duration - seconds);
  if (position === 'middle') return Math.min(last, Math.max(0, duration / 2 - seconds / 2));
  if (position === 'end') return Math.max(0, last - Math.min(END_GAP, last * 0.1));
  return Math.min(last, START_GAP);
}

export const PRO_FACTOR = 2;

export function points(seconds, position, replays, pro = false) {
  return Math.round(DURATIONS[seconds].points * POSITIONS[position].factor * Math.max(0.4, 1 - 0.2 * replays) * (pro ? PRO_FACTOR : 1));
}

export const shortTitle = t => t
  .replace(/\s*[([](?=[^)\]]*(remaster|feat|ft\.|with |live|version|mix|edit|mono|stereo))[^)\]]*[)\]]/gi, '')
  .replace(/\s+-\s+[^-]*(remaster|version|mix|edit|live|mono|stereo)[^-]*$/i, '').trim() || t;

export const label = t => shortTitle(t.title) + (t.artist ? ' – ' + t.artist : '');
const key = t => label(t).toLowerCase();

export function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const unique = list => [...new Map(list.map(t => [key(t), t])).values()];

// Vier Antworten: falsche bevorzugt aus derselben Rubrik
export function options(track, tracks, decoys) {
  const wrong = unique([...shuffle(unique(tracks)), ...shuffle(unique(decoys))]).filter(t => key(t) !== key(track)).slice(0, 3);
  return shuffle([track, ...wrong]);
}

// --- Profimodus: gesprochene oder getippte Antwort pruefen ---
const FILLER = new Set(['the', 'a', 'an', 'der', 'die', 'das', 'und', 'and', 'von', 'by']);
// Klassik heisst bei Spotify englisch, gesagt wird es deutsch
const SAME = { sinfonie: 'symphony', symphonie: 'symphony', nummer: 'no', nr: 'no', number: 'no', konzert: 'concerto', sonate: 'sonata', klavier: 'piano', violine: 'violin', dur: 'major', moll: 'minor' };
function words(s) {
  const all = s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/['’`]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => SAME[w] || w);
  const main = all.filter(w => !FILLER.has(w));
  return main.length ? main : all;
}
function similarity(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}
// Kommt das Gesuchte irgendwo im Gesagten vor? Kurze Namen muessen genauer stimmen.
function contains(spoken, target) {
  const s = words(spoken), t = words(target), want = t.join('');
  if (!want) return false;
  const need = want.length <= 4 ? 1 : want.length <= 7 ? 0.8 : 0.74;
  for (let len = Math.max(1, t.length - 1); len <= t.length + 2; len++)
    for (let i = 0; i + len <= s.length; i++)
      if (similarity(s.slice(i, i + len).join(''), want) >= need) return true;
  return false;
}
function titleForms(title) {
  const t = shortTitle(title), forms = [t, t.replace(/\s*[([].*?[)\]]/g, ''), ...[...t.matchAll(/[([](.*?)[)\]]/g)].map(m => m[1])];
  if (t.length > 25) forms.push(...t.split(/[:;,]|\s-\s/), ...t.split(/ in [A-H]\b/).slice(0, 1)); // lange Klassik-Titel
  return forms.filter(f => f.trim().length > 1 || f === t);
}
export function judge(heard, track) {
  const texts = [].concat(heard);
  const hit = targets => texts.some(x => targets.some(t => contains(x, t)));
  const title = hit(titleForms(track.title));
  const artist = !!track.artist && hit([track.artist, ...track.artist.split(/,| & | feat\.? | ft\.? | x /i)].filter(a => a.trim().length > 1));
  return { title, artist, share: title ? (artist ? 1.5 : 1) : artist ? 0.5 : 0 };
}

export function ranking(players) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return sorted.map(p => ({ ...p, rank: sorted.findIndex(q => q.score === p.score) + 1 }));
}
