// Quelle "Eigene Musik": Dateien liegen in IndexedDB und verlassen das Geraet nicht.
import { readTags } from './tags.js';
import { CATEGORIES, matches } from './categories.js';

let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('musikquiz', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('songs', { keyPath: 'id' });
    r.result.createObjectStore('files');
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function tx(mode, fn) {
  const t = (await db()).transaction(['songs', 'files'], mode);
  const req = fn(t.objectStore('songs'), t.objectStore('files'));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}

export const songs = () => tx('readonly', s => s.getAll());
export const clear = () => tx('readwrite', (s, f) => { s.clear(); f.clear(); });

export async function addFiles(files, onProgress) {
  navigator.storage?.persist?.();
  let added = 0, n = 0;
  const skipped = [];
  for (const file of files) {
    onProgress?.(++n, files.length);
    if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i.test(file.name)) { skipped.push(file.name); continue; }
    const song = { id: file.name + '|' + file.size, ...await readTags(file) };
    try {
      await tx('readwrite', (s, f) => { s.put(song); f.put(file, song.id); });
      added++;
    } catch (e) {
      if (e?.name === 'QuotaExceededError') throw new Error(`Speicher voll. ${added} Lieder wurden übernommen.`);
      throw e;
    }
  }
  return { added, skipped };
}

export async function categories() {
  const all = await songs();
  return CATEGORIES.map(c => ({ ...c, count: all.filter(t => matches(c, t)).length })).filter(c => c.count);
}

export async function loadTracks(cat) {
  const all = await songs();
  return { tracks: all.filter(t => matches(cat, t)), decoys: all };
}

const audio = new Audio();
audio.preload = 'auto';
let url, loaded, run = 0;
const once = (ev, ms = 10000) => new Promise((ok, no) => {
  const done = f => v => { clearTimeout(t); audio.removeEventListener(ev, good); audio.removeEventListener('error', bad); f(v); };
  const good = done(ok), bad = done(() => no(new Error('Diese Datei kann der Browser nicht abspielen (evtl. kopiergeschützt).')));
  const t = setTimeout(bad, ms);
  audio.addEventListener(ev, good);
  audio.addEventListener('error', bad);
});

export function stop() { run++; audio.pause(); }

export async function prepare(track) {
  stop();
  loaded = null;
  const file = await tx('readonly', (s, f) => f.get(track.id));
  if (!file) throw new Error('Datei nicht gefunden.');
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(file);
  const meta = once('loadedmetadata');
  audio.src = url;
  audio.load();
  await meta;
  track.duration = audio.duration;
  loaded = track.id;
}

export async function playClip(track, start, seconds, onStart) {
  const my = ++run;
  audio.pause();
  if (loaded !== track.id) throw new Error('Lied ist noch nicht geladen.');
  // Kein await vor play(): iPhones erlauben Ton nur direkt im Fingertipp
  if (Math.abs(audio.currentTime - start) > 0.01) audio.currentTime = start;
  await audio.play();
  onStart?.();
  // An der echten Abspielposition messen, nicht an der Uhr: Ladepausen verkuerzen den Ausschnitt nicht
  const limit = performance.now() + seconds * 1000 + 8000;
  while (my === run && audio.currentTime < start + seconds && !audio.ended && performance.now() < limit) {
    const left = (start + seconds - audio.currentTime) * 1000;
    await new Promise(r => setTimeout(r, Math.max(4, Math.min(left, 50))));
  }
  if (my === run) audio.pause();
}
