import * as local from './local.js';
import * as spotify from './spotify.js';
import * as L from './logic.js';
import * as speech from './speech.js';
import { parseDecade, decadeCategory } from './categories.js';

const $ = id => document.getElementById(id);
const ROUNDS = 10, PER_PLAYER = 5, MAX_PLAYERS = 8, TRIES = 2;
const set = Object.assign({ source: 'local', category: 'all', seconds: 3, position: 'start', answer: 'choice', mode: 'solo', players: ['Spieler 1', 'Spieler 2'], lang: 'de-DE', decade: '1970' }, JSON.parse(localStorage.getItem('settings') || '{}'));
const save = () => localStorage.setItem('settings', JSON.stringify(set));
const src = () => set.source === 'spotify' ? spotify : local;
let cats = [], game = null, catLoad = 0;

function show(screen) { for (const s of ['home', 'play', 'result']) $(s).hidden = s !== screen; document.body.dataset.screen = screen; document.querySelector('meta[name=theme-color]').content = { home: '#f6c3cf', play: '#12372a', result: '#d1261d' }[screen]; scrollTo(0, 0); }
function message(text = '', error = true) { $('msg').textContent = text; $('msg').className = error ? 'error' : 'info'; $('msg').hidden = !text; }
const guard = fn => async (...a) => { try { message(); await fn(...a); } catch (e) { console.error(e); message(e.message || String(e)); } };

function button(text, cls, onclick) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = text; b.className = cls; b.onclick = onclick;
  return b;
}
function choices(el, items, current, pick) {
  el.replaceChildren(...items.map(([value, text]) => {
    const b = button(text, 'chip', () => { pick(value); save(); renderHome(); });
    b.setAttribute('aria-pressed', String(value) === String(current));
    return b;
  }));
}

// Startseite: zwei Bereiche, beide Knoepfe zeigen die aktuelle Einstellung
let tab = 'Music';
function renderTabs() {
  for (const t of ['Music', 'Rules']) { $('panel' + t).hidden = t !== tab; $('tab' + t).setAttribute('aria-selected', t === tab); }
  const cat = cats.find(c => c.id === set.category), dec = parseDecade(set.decade);
  $('sumMusic').textContent = !cat ? 'Noch einrichten' : cat.id === 'decade' ? (dec ? decadeCategory(dec).name : 'Jahrzehnt fehlt') : cat.name;
  const who = set.mode === 'solo' ? 'Allein' : `${set.mode === 'buzz' ? 'Buzzer' : 'Reihum'} zu ${set.players.length}`;
  $('sumRules').textContent = [who, set.answer === 'pro' ? 'Profi' : 'Auswahl', set.seconds + ' Sek.', L.POSITIONS[set.position].name].join('\u00a0· ');
}
function standing() {
  const p = game.players;
  if (game.mode === 'solo') return `Dein Spiel wartet: ${p[0].score} Punkte`;
  return 'Punkte: ' + (p.length > 4 ? 'vorne ' + L.ranking(p)[0].name + ' mit ' + L.ranking(p)[0].score : p.map(q => `${q.name}\u00a0${q.score}`).join(' · '));
}
function openTab(t) { tab = t; renderTabs(); if ($('tabs').getBoundingClientRect().top <= 0) scrollTo(0, $('panel' + t).offsetTop - $('tabs').offsetHeight); }
$('tabMusic').onclick = () => openTab('Music');
$('tabRules').onclick = () => openTab('Rules');

function renderHome() {
  choices($('sources'), [['local', 'Eigene Musik'], ['spotify', 'Spotify']], set.source, v => { set.source = v; cats = []; refresh(); });
  choices($('durations'), Object.entries(L.DURATIONS).reverse().map(([s, d]) => [s, `${d.name}\n${s} Sek.`]), set.seconds, v => { set.seconds = +v; });
  choices($('positions'), Object.entries(L.POSITIONS).map(([k, p]) => [k, p.name]), set.position, v => { set.position = v; });
  choices($('answerModes'), [['choice', 'Auswahl'], ['pro', 'Profi 🎤']], set.answer, v => { set.answer = v; });
  choices($('modes'), [['solo', 'Allein'], ['turns', 'Reihum'], ['buzz', 'Buzzer']], set.mode, v => { set.mode = v; });
  $('proInfo').hidden = set.answer !== 'pro';
  $('proInfo').textContent = 'Ohne Vorschläge: Rufe die Lösung ins Mikrofon. Doppelte Punkte für den Titel, Bonus mit Interpret.' + (speech.supported ? ' Zur Erkennung geht deine Stimme an den Dienst des Browsers (meist Google oder Apple).' : ' Dieser Browser hat keine Spracherkennung, du kannst aber tippen.');
  $('playersBox').hidden = set.mode === 'solo';
  $('modeInfo').textContent = set.mode === 'buzz' ? 'Alle hören dasselbe Lied. Wer zuerst drückt, antwortet.' : `Das Handy geht herum, jeder bekommt bis zu ${PER_PLAYER} eigene Lieder.`;
  renderPlayers();
  renderWave();
  if (cats.length && !cats.some(c => c.id === set.category)) set.category = 'all';
  choices($('categories'), cats.filter(c => !c.playlist).map(c => [c.id, c.name + (c.count ? ` (${c.count})` : '')]), set.category, v => { set.category = v; });
  $('decadeBox').hidden = set.category !== 'decade';
  const lists = cats.filter(c => c.playlist);
  $('listBox').hidden = !lists.length;
  const group = (label, items) => {
    const g = document.createElement('optgroup');
    g.label = label;
    g.append(...items.map(c => new Option(c.name, c.id)));
    return items.length ? [g] : [];
  };
  $('lists').replaceChildren(new Option('Playlist wählen …', ''), ...group('Meine Playlists', lists.filter(c => c.own)), ...group('Playlists, denen ich folge', lists.filter(c => !c.own)));
  $('lists').value = lists.some(c => c.id === set.category) ? set.category : '';
  $('lists').classList.toggle('on', !!$('lists').value);
  if (document.activeElement !== $('decade')) $('decade').value = set.decade;
  const sp = set.source === 'spotify', on = spotify.connected();
  $('localBox').hidden = sp;
  $('spotifyBox').hidden = !sp;
  $('spSetup').hidden = on;
  $('spOn').hidden = !on;
  $('catBox').hidden = !cats.length;
  $('start').disabled = !cats.length;
  $('start').textContent = !game ? 'Spiel starten' : game.over ? 'Noch eine Runde' : 'Weiterspielen';
  $('newGame').hidden = !game;
  $('newGame').disabled = !cats.length;
  $('worth').textContent = game ? standing() : `Bis zu ${L.points(set.seconds, set.position, 0, set.answer === 'pro')} Punkte pro Lied`;
  renderTabs();
}

// Zeigt am Lied, welche Stelle gespielt wird und wie lang (nicht massstabsgetreu)
function renderWave() {
  const n = 48, len = set.seconds * 3, from = { start: 2, middle: Math.round((n - len) / 2), end: n - len - 2 }[set.position];
  $('wave').replaceChildren(...Array.from({ length: n }, (_, i) => {
    const bar = document.createElement('i');
    bar.style.height = 22 + 70 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .43 + 1)) + '%';
    if (i >= from && i < from + len) bar.className = 'on';
    return bar;
  }));
}

function renderPlayers() {
  $('players').replaceChildren(...set.players.map((name, i) => {
    const row = document.createElement('div'), input = document.createElement('input');
    input.type = 'text'; input.maxLength = 16; input.value = name; input.setAttribute('aria-label', `Name von Spieler ${i + 1}`);
    // Vorgegebener Name verschwindet beim Antippen und kommt zurueck, wenn das Feld leer bleibt
    input.onfocus = () => { if (/^Spieler \d+$/.test(input.value)) { input.dataset.old = input.value; input.value = ''; } };
    input.onchange = input.onblur = () => { set.players[i] = input.value.trim() || input.dataset.old || `Spieler ${i + 1}`; input.value = set.players[i]; save(); };
    row.append(input);
    if (set.players.length > 2) {
      const del = button('✕', 'link', () => { set.players.splice(i, 1); save(); renderPlayers(); });
      del.setAttribute('aria-label', name + ' entfernen');
      row.append(del);
    }
    return row;
  }));
  $('addPlayer').hidden = set.players.length >= MAX_PLAYERS;
  renderTabs();
}
$('addPlayer').onclick = () => {
  let n = set.players.length + 1;
  while (set.players.includes('Spieler ' + n)) n++;
  set.players.push('Spieler ' + n); save(); renderPlayers();
};

const refresh = guard(async () => {
  const my = ++catLoad;
  const all = await local.songs();
  $('songCount').textContent = all.length ? `${all.length} Lieder auf diesem Gerät` : 'Noch keine Lieder ausgewählt';
  $('clear').hidden = !all.length;
  const list = set.source === 'spotify' && !spotify.connected() ? [] : await src().categories();
  if (my !== catLoad) return;
  const mixed = list.filter(c => c.mix), rest = list.filter(c => !c.mix);
  cats = list.length ? [...rest, { id: 'decade', name: 'Jahrzehnt eingeben …' }, ...mixed] : [];
  renderHome();
});

$('lists').onchange = e => { set.category = e.target.value || 'all'; save(); renderHome(); };
$('decade').oninput = e => { set.decade = e.target.value.trim(); save(); renderTabs(); };

$('files').onchange = guard(async e => {
  const files = [...e.target.files];
  const r = await local.addFiles(files, (i, n) => message(`Lese Lied ${i} von ${n} …`, false));
  e.target.value = '';
  await refresh();
  message(`${r.added} Lieder übernommen.` + (r.skipped.length ? ` ${r.skipped.length} Dateien sind keine Musik.` : ''), false);
});
$('clear').onclick = guard(async () => { if (confirm('Alle Lieder aus dem Spiel entfernen? Deine Originaldateien bleiben erhalten.')) { await local.clear(); await refresh(); } });

$('connect').onclick = guard(() => spotify.login());
$('disconnect').onclick = () => { spotify.logout(); cats = []; refresh(); };

const musicKey = () => [set.source, set.category, set.category === 'decade' ? set.decade : ''].join('|');

async function loadMusic() {
  let cat = cats.find(c => c.id === set.category);
  if (cat.id === 'decade') {
    const d = parseDecade(set.decade);
    if (!d) openTab('Music');
    if (!d) throw new Error('Bitte ein Jahrzehnt ab 1920 eingeben, zum Beispiel 1970 oder 70er.');
    cat = decadeCategory(d);
  }
  const from = src(), key = musicKey(), { tracks, decoys } = await from.loadTracks(cat);
  const pool = L.unique(tracks);
  if (!pool.length) throw new Error('In dieser Rubrik wurden keine Lieder gefunden.');
  if (L.unique([...tracks, ...decoys]).length < 4) throw new Error('Für vier Antworten braucht das Spiel mindestens 4 verschiedene Lieder.');
  await from.prepare(pool[0]);
  return { src: from, key, name: cat.name, tracks, decoys, pool: L.shuffle(pool) };
}

const roundLength = () => set.mode === 'turns' ? PER_PLAYER * set.players.length : ROUNDS;
const FEW = 'In dieser Rubrik gibt es weniger Lieder als Spieler.';

async function newGame() {
  const { pool, ...music } = await loadMusic(), n = set.players.length;
  let total = Math.min(roundLength(), pool.length);
  if (set.mode === 'turns') total -= total % n; // gleich viele Lieder fuer alle
  if (!total) throw new Error(FEW);
  const roster = set.players.map(name => ({ name, score: 0, right: 0 }));
  game = { ...music, seconds: set.seconds, position: set.position, pro: set.answer === 'pro', mode: set.mode, clean: true, over: false,
    queue: pool.slice(0, total), spare: pool.slice(total), i: 0, base: 0, from: 0, total, roster, players: set.mode === 'solo' ? [roster[0]] : roster };
  message();
  show('play');
  await round();
}

// Spieler behalten ihre Punkte, auch wenn sie umbenannt werden oder jemand dazukommt oder geht
function newRoster(old) {
  const rest = [...old], take = p => rest.splice(rest.indexOf(p), 1)[0];
  const found = set.players.map(name => { const p = rest.find(q => q.name === name); return p && take(p); });
  return found.map((p, i) => p || (rest.includes(old[i]) ? take(old[i]) : { score: 0, right: 0 }));
}

// Weiterspielen: geaenderte Einstellungen gelten ab dem naechsten Lied, die Punkte bleiben
async function resume() {
  const g = game, pro = set.answer === 'pro', n = set.players.length;
  const lineup = g.over || g.mode !== set.mode || (set.mode !== 'solo' && g.players.length !== n), load = g.over || g.key !== musicKey();
  const changed = lineup || load || g.seconds !== set.seconds || g.position !== set.position || g.pro !== pro;
  let next;
  if (changed) {
    const heard = !g.over && (g.done || g.plays > 0), i = g.over ? g.i : g.i + (g.done ? 1 : 0), music = load ? await loadMusic() : null;
    const used = new Set(g.queue.slice(0, g.i + (heard ? 1 : 0)).map(t => t.id));
    let pool = load ? music.pool.filter(t => !used.has(t.id)) : [...g.queue.slice(g.i + (heard ? 1 : 0)), ...g.spare];
    if (!pool.length) pool = load ? music.pool : g.done ? [] : [g.track];
    const base = lineup ? i : g.base;
    let left = !lineup ? g.total - i : g.over ? roundLength() : Math.max(1, roundLength() - (i - g.from));
    if (lineup && set.mode === 'turns') left = Math.ceil(left / n) * n;
    left = Math.min(left, pool.length);
    if (set.mode === 'turns') while (left > 0 && (i - base + left) % n) left--;
    if (lineup && !left) throw new Error(pool.length ? FEW : 'Hier gibt es keine weiteren Lieder. Bitte wähle eine andere Musik.');
    if (music) delete music.pool;
    next = { ...music, i, base, from: g.over ? i : g.from, total: i + left, clean: false, over: false, seconds: set.seconds, position: set.position, pro, mode: set.mode,
      queue: [...g.queue.slice(0, i), ...pool.slice(0, left)], spare: pool.slice(left) };
  }
  g.roster = newRoster(g.roster).map((p, i) => Object.assign(p, { name: set.players[i] }));
  Object.assign(g, next);
  g.players = g.mode === 'solo' ? [g.roster[0]] : g.roster;
  message();
  if (changed && g.i >= g.total) return finish();
  show('play');
  if (changed) await round(); else renderPlay();
}

const launch = fn => guard(async () => {
  spotify.unlock();
  $('start').disabled = $('newGame').disabled = true;
  message('Lieder werden geladen …', false);
  try { await fn(); } finally { $('start').disabled = $('newGame').disabled = !cats.length; }
});
$('start').onclick = launch(() => game ? resume() : newGame());
$('again').onclick = launch(resume);
$('newGame').onclick = $('newGame2').onclick = launch(newGame);

// Zustand je Lied: who = Index des Antwortenden (null: Buzzer offen), out = wer schon falsch lag
async function round() {
  const g = game, t = g.track = g.queue[g.i];
  Object.assign(g, { plays: 0, tries: 0, done: false, busy: false, ready: false, out: new Set(), lastWrong: null, listening: false });
  g.who = g.mode === 'buzz' ? null : g.mode === 'turns' ? (g.i - g.base) % g.players.length : 0;
  $('progress').textContent = `${g.name} · Lied ${g.i + 1} von ${g.total}`;
  $('answer').hidden = true;
  $('heard').textContent = ''; $('typed').value = '';
  $('answers').replaceChildren(...(g.pro ? [] : L.options(t, g.tracks, g.decoys)).map(o => {
    const b = button(L.label(o), 'answer', () => pickOption(o, b));
    b.dataset.id = o.id;
    return b;
  }));
  $('buzzers').replaceChildren(...(g.mode === 'buzz' ? g.players : []).map((p, i) => button('', 'buzzer', () => buzz(i))));
  renderPlay();
  try {
    await g.src.prepare(t);
  } catch (e) {
    if (g !== game) return;
    message(`${e.message} Lied übersprungen.`);
    if (g.spare.length) g.queue[g.i] = g.spare.pop();
    else {
      g.queue.splice(g.i, 1); g.total--;
      if (g.mode === 'turns') g.total = Math.max(g.i, g.total - (g.total - g.base) % g.players.length);
    }
    return g.i < g.total ? round() : finish();
  }
  if (g !== game) return;
  g.ready = true;
  renderPlay();
}

const now = g => L.points(g.seconds, g.position, Math.max(0, g.plays - 1), g.pro);

function renderPlay() {
  const g = game, multi = g.mode !== 'solo', open = g.who === null, can = g.plays > 0 && !g.done && !open;
  $('play').classList.toggle('done', g.done);
  $('play').classList.toggle('pro', g.pro);
  $('score').textContent = multi ? '' : g.players[0].score + ' Punkte';
  $('turn').hidden = !multi;
  $('turn').textContent = g.done ? '' : open ? (g.plays ? 'Wer weiß es?' : 'Finger an die Buzzer!') : g.players[g.who].name + (g.mode === 'buzz' ? ' antwortet' : ' ist dran');
  $('board').hidden = !multi;
  $('board').replaceChildren(...g.players.map((p, i) => {
    const s = document.createElement('span');
    const pts = document.createElement('b');
    pts.textContent = p.score; s.append(p.name + ' ', pts); s.className = i === g.who ? 'now' : '';
    return s;
  }));
  $('playClip').disabled = !g.ready || g.busy || g.done || g.listening || (g.mode === 'buzz' && !open);
  $('playClip').textContent = g.plays ? '↻\nNoch mal' : '▶\nAbspielen';
  $('hint').textContent = !g.ready ? 'Lied wird geladen …' : `${g.seconds} Sek. · ${L.POSITIONS[g.position].name} · ` +
    (g.plays ? `jetzt ${now(g)} Punkte, nach Wiederholung ${L.points(g.seconds, g.position, g.plays, g.pro)}` : `${now(g)} Punkte`);
  $('buzzers').hidden = g.mode !== 'buzz' || g.done || !open;
  [...$('buzzers').children].forEach((b, i) => {
    b.textContent = g.players[i].name;
    b.disabled = !g.plays || !open || g.out.has(i);
  });
  $('answers').hidden = g.pro || (open && !g.done);
  $('answers').querySelectorAll('button').forEach(b => { b.disabled = !can || b.classList.contains('wrong'); });
  $('proBox').hidden = !g.pro || open || g.done;
  $('mic').hidden = !speech.supported;
  $('mic').disabled = !can;
  $('mic').textContent = g.listening ? 'Ich höre zu …\nTippen, wenn fertig' : 'Lösung\nsagen';
  $('mic').classList.toggle('on', g.listening);
  $('typed').disabled = $('send').disabled = !can || g.listening;
  choices($('langs'), [['de-DE', 'Deutsch'], ['en-US', 'Englisch']], set.lang, v => { set.lang = v; renderPlay(); });
  $('langs').hidden = !speech.supported;
  $('giveUp').hidden = g.done || !g.plays || (!g.pro && !open);
  $('giveUp').textContent = open ? 'Keiner weiß es: auflösen' : 'Weiß ich nicht';
}

$('playClip').onclick = guard(async () => {
  const g = game, t = g.track;
  if (g.busy || g.done) return;
  spotify.unlock();
  g.busy = true;
  $('playClip').disabled = true;
  try {
    await g.src.playClip(t, L.clipStart(g.position, t.duration, g.seconds), g.seconds, () => {
      if (g !== game || g.track !== t || g.done) return;
      g.plays++;
      $('disc').classList.add('on');
      renderPlay();
    });
  } finally {
    if (g === game && g.track === t) {
      g.busy = false;
      $('disc').classList.remove('on');
      renderPlay();
    }
  }
});

function silence() { game.src.stop(); $('disc').classList.remove('on'); }

function buzz(i) {
  const g = game;
  if (g.who !== null || g.done || !g.plays || g.out.has(i)) return;
  g.who = i; g.tries = 0;
  silence();
  navigator.vibrate?.(60);
  $('heard').textContent = ''; $('typed').value = '';
  renderPlay();
}

function pickOption(o, b) {
  if (game.done || game.who === null) return;
  const ok = o.id === game.track.id;
  if (!ok) b.classList.add('wrong');
  ok ? correct(1) : wrong();
}

// --- Profimodus ---
$('mic').onclick = guard(async () => {
  const g = game, t = g.track, who = g.who;
  if (g.listening) return speech.stop();
  silence();
  g.listening = true;
  $('heard').textContent = '';
  const valid = () => g === game && g.track === t && g.who === who && !g.done;
  try {
    const wait = speech.listen(set.lang, text => { if (valid()) $('heard').textContent = `„${text}“`; }, h => L.judge(h, t).share === 1.5);
    renderPlay();
    const heard = await wait;
    if (!valid() || !heard) return;
    g.listening = false;
    if (heard.length) checkText(heard); else $('heard').textContent = 'Nichts verstanden. Bitte noch einmal.';
  } finally {
    g.listening = false;
    if (g === game) renderPlay();
  }
});
$('typeForm').onsubmit = e => {
  e.preventDefault();
  const text = $('typed').value.trim();
  if (text && !game.done && game.plays && game.who !== null) { silence(); checkText([text]); }
};
function checkText(heard) {
  const g = game, r = L.judge(heard, g.track);
  if (r.share) return correct(r.share, r);
  g.tries++;
  if (g.tries < TRIES) {
    $('heard').textContent = `„${heard[0]}“ passt nicht. Ein Versuch noch.`;
    $('typed').value = '';
    return renderPlay();
  }
  wrong(heard[0]);
}

function correct(share, r) {
  const g = game, p = g.players[g.who], gain = Math.round(now(g) * share);
  p.score += gain; p.right++; g.lastWrong = null;
  const what = !r ? '' : r.title && r.artist ? ' Titel und Interpret!' : r.title ? '' : ' Interpret erkannt, halbe Punkte.';
  reveal(`${g.mode === 'solo' ? 'Richtig!' : p.name + ' hat recht!'} +${gain}${what}`);
}

function wrong(said) {
  const g = game, p = g.players[g.who];
  if (said) g.lastWrong = { who: g.who, said };
  g.out.add(g.who);
  if (g.mode === 'buzz' && g.out.size < g.players.length) {
    g.who = null;
    message(`${p.name}: leider falsch. Die anderen dürfen weiter raten.`, false);
    return renderPlay();
  }
  reveal(g.mode === 'solo' ? 'Leider falsch' : g.mode === 'buzz' ? 'Niemand hat es erkannt' : p.name + ': leider falsch');
}
$('giveUp').onclick = () => {
  silence(); speech.cancel(); game.listening = false;
  game.who === null ? reveal('Aufgelöst') : wrong();
};

// Die Spracherkennung verhoert sich, vor allem bei englischen Titeln: letztes Wort hat die Runde
$('accept').onclick = () => {
  const g = game, w = g.lastWrong;
  if (!w) return;
  g.lastWrong = null; g.who = w.who;
  correct(1);
};

function reveal(text) {
  const g = game;
  g.done = true;
  silence();
  message();
  $('answers').querySelectorAll('button').forEach(b => b.classList.toggle('right', b.dataset.id === g.track.id));
  $('verdict').textContent = text;
  $('solution').textContent = L.label(g.track) + (g.track.year ? ` (${g.track.year})` : '');
  $('accept').hidden = !g.lastWrong;
  if (g.lastWrong) $('accept').textContent = `Verhört („${g.lastWrong.said}“)? ${g.mode === 'solo' ? 'War richtig' : 'Für ' + g.players[g.lastWrong.who].name + ' werten'}`;
  $('cover').hidden = !g.track.cover;
  if (g.track.cover) $('cover').src = g.track.cover;
  $('spLink').hidden = !g.track.link;
  if (g.track.link) $('spLink').href = g.track.link;
  $('next').textContent = g.i + 1 < g.total ? 'Nächstes Lied' : 'Ergebnis ansehen';
  $('answer').hidden = false;
  renderPlay();
  $('next').focus();
}

$('next').onclick = guard(async () => { game.i++; game.i < game.total ? await round() : finish(); });

function finish() {
  const g = game, solo = g.mode === 'solo';
  g.over = true;
  $('ranking').hidden = solo;
  if (solo) {
    const p = g.players[0], k = `best_${g.seconds}_${g.position}${g.pro ? '_pro' : ''}`, best = +localStorage.getItem(k) || 0;
    if (g.clean && p.score > best) localStorage.setItem(k, p.score);
    $('finalScore').textContent = p.score + ' Punkte';
    $('finalText').textContent = g.clean ? `${p.right} von ${g.total} Liedern erkannt` : `${p.right} Lieder erkannt`;
    $('best').textContent = !g.clean ? '' : p.score > best ? 'Neuer Rekord für diese Schwierigkeit!' : `Rekord für diese Schwierigkeit: ${best}`;
  } else {
    const list = L.ranking(g.players), winners = list.filter(p => p.rank === 1);
    $('finalScore').textContent = winners.length > 1 ? 'Unentschieden!' : winners[0].name + ' gewinnt!';
    $('finalText').textContent = $('best').textContent = '';
    $('ranking').replaceChildren(...list.map(p => {
      const li = document.createElement('li'), name = document.createElement('span'), pts = document.createElement('strong');
      name.textContent = `${p.rank}. ${p.name} (${p.right} richtig)`; pts.textContent = p.score;
      li.append(name, pts);
      return li;
    }));
  }
  show('result');
}
// Zurueck beendet nichts: Das Spiel wartet mit allen Punkten, bis "Neues Spiel beginnen" gedrueckt wird
$('quit').onclick = $('home2').onclick = () => { speech.cancel(); game.listening = false; silence(); message(); show('home'); refresh(); };

(async () => {
  renderHome();
  let err;
  try { if (await spotify.handleRedirect()) { set.source = 'spotify'; save(); } } catch (e) { err = e; }
  await refresh();
  if (err) message(err.message);
  if (set.source === 'spotify' && spotify.connected()) spotify.connectPlayer().catch(e => message(e.message));
  navigator.serviceWorker?.register('sw.js').catch(console.warn);
})();
