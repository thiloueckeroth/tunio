// Quelle "Spotify": Anmeldung (PKCE, ohne Geheimnis), Liedersuche und Web Playback SDK.
import { CATEGORIES } from './categories.js';

const API = 'https://api.spotify.com/v1', AUTH = 'https://accounts.spotify.com';
const SCOPES = 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative';
const store = (k, v) => v === undefined ? localStorage.getItem('sp_' + k) : v === null ? localStorage.removeItem('sp_' + k) : localStorage.setItem('sp_' + k, v);

export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
// Kennung der Spotify-App "Tunio". Kein Geheimnis: PKCE braucht kein Client Secret, und nur freigeschaltete Konten kommen hinein.
const DEFAULT_CLIENT = '1f93894fe7e14079ad7aeade1c0dbe7d';
export const customClient = v => store('client', v);
const clientId = () => store('client') || DEFAULT_CLIENT;
export const connected = () => !!store('refresh');
export function logout() { ['access', 'refresh', 'exp'].forEach(k => store(k, null)); player?.disconnect(); player = device = null; }

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(48)));

export async function login() {
  if (!crypto.subtle) throw new Error('Spotify braucht eine https-Adresse (oder http://127.0.0.1 am PC).');
  const verifier = random(), state = random();
  sessionStorage.sp_verifier = verifier; sessionStorage.sp_state = state;
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.href = AUTH + '/authorize?' + new URLSearchParams({
    client_id: clientId(), response_type: 'code', redirect_uri: redirectUri(), scope: SCOPES,
    state, code_challenge_method: 'S256', code_challenge: challenge });
}

async function token(params) {
  const r = await fetch(AUTH + '/api/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId(), ...params }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'invalid_grant') logout();
    throw new Error('Spotify-Anmeldung fehlgeschlagen: ' + (j.error_description || r.status));
  }
  store('access', j.access_token);
  store('exp', Date.now() + (j.expires_in - 60) * 1000);
  if (j.refresh_token) store('refresh', j.refresh_token);
}

// Rueckkehr von der Spotify-Anmeldung. Liefert true, wenn gerade verbunden wurde.
export async function handleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return false;
  history.replaceState(null, '', redirectUri());
  if (p.get('state') !== sessionStorage.sp_state) throw new Error('Ungültige Antwort bei der Anmeldung. Bitte noch einmal verbinden.');
  if (p.has('error')) throw new Error('Spotify-Anmeldung abgebrochen.');
  await token({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: redirectUri(), code_verifier: sessionStorage.sp_verifier });
  return true;
}

let refreshing;
async function access() {
  if (Date.now() > +store('exp')) {
    await (refreshing ||= token({ grant_type: 'refresh_token', refresh_token: store('refresh') }).finally(() => refreshing = null));
  }
  return store('access');
}

async function api(path, opt = {}, retry = true) {
  const r = await fetch(API + path, { ...opt, headers: { Authorization: 'Bearer ' + await access(), ...(opt.body && { 'Content-Type': 'application/json' }) } });
  if (r.ok) return r.json().catch(() => null);
  if (r.status === 401 && retry) { store('exp', 0); return api(path, opt, false); }
  if (r.status === 429) throw new Error(`Spotify-Limit erreicht. Bitte ${r.headers.get('Retry-After') || 'einige'} Sekunden warten.`);
  const msg = (await r.json().catch(() => null))?.error?.message;
  if (r.status === 403) throw new Error('Spotify lehnt ab: ' + (msg || 'Premium nötig, und dein Konto muss in der Spotify-App freigeschaltet sein.'));
  throw new Error('Spotify-Fehler ' + r.status + (msg ? ': ' + msg : ''));
}

const toTrack = t => t && t.type === 'track' && t.uri && !t.is_local && t.is_playable !== false ? {
  id: t.id, uri: t.uri, title: t.name, artist: (t.artists || []).map(a => a.name).join(', '),
  year: parseInt(t.album?.release_date) || null, duration: t.duration_ms / 1000,
  cover: t.album?.images?.[0]?.url, link: t.external_urls?.spotify } : null;

async function playlists() {
  const me = (await api('/me'))?.id, all = [];
  for (let offset = 0; offset < 500; offset += 50) {
    const page = await api(`/me/playlists?limit=50&offset=${offset}`);
    all.push(...(page?.items || []).filter(Boolean));
    if (!page?.next) break;
  }
  return all.map(p => ({ id: 'pl:' + p.id, name: p.name || 'Ohne Namen', playlist: p.id, own: p.collaborative || p.owner?.id === me }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export async function categories() {
  return [...CATEGORIES, ...await playlists().catch(e => { console.warn(e); return []; })];
}

// Hoerspiele, Zwischenstuecke und Karaoke sind keine ratbaren Lieder
const NO_SONG = /^(kapitel|teil|folge|chapter|intro|outro|skit|interlude)\b|\b(folge|teil|kapitel) \d+|\bskit\b|karaoke/i;

export async function loadTracks(cat) {
  let raw = [];
  if (cat.playlist) {
    for (let offset = 0; offset < 300; offset += 100) {
      const page = await api(`/playlists/${cat.playlist}/items?limit=100&offset=${offset}`);
      raw.push(...(page?.items || []).map(i => i.item || i.track));
      if (!page?.next) break;
    }
  } else {
    // Suche liefert hoechstens 10 Treffer: mehrere zufaellige Seiten mischen
    const get = async (q, offset) => (await api('/search?' + new URLSearchParams({ q, type: 'track', limit: 10, offset })))?.tracks?.items || [];
    const mix = list => [...list].sort(() => Math.random() - .5);
    const plain = s => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
    const pages = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
    // Die Suche nimmt es mit Namen nicht genau: nur Lieder behalten, an denen der Interpret beteiligt ist
    const byArtist = async a => (await get(`artist:"${a}"`, 0)).filter(t => t?.artists?.some(x => plain(x.name).includes(plain(a))));
    let jobs;
    if (cat.mix) jobs = mix(CATEGORIES.filter(c => !c.mix)).slice(0, 10).map(c => c.artists ? byArtist(mix(c.artists)[0]) : get(mix(c.q)[0], mix(pages.slice(0, 6))[0]));
    else if (cat.artists) jobs = mix(cat.artists).slice(0, 8).map(byArtist);
    else jobs = mix(pages).slice(0, 6).map((offset, i) => get(cat.q[i % cat.q.length], offset));
    raw = (await Promise.all(jobs)).flat();
    if (raw.length < 10 && cat.q) raw.push(...(await Promise.all(cat.q.map(q => get(q, 0)))).flat());
    raw = raw.filter(t => t && !NO_SONG.test(t.name));
  }
  const tracks = [...new Map(raw.map(toTrack).filter(Boolean).map(t => [t.id, t])).values()];
  return { tracks, decoys: tracks };
}

let player, device, connecting, lastError, run = 0;

export function connectPlayer() {
  if (device) return Promise.resolve();
  return connecting ||= new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error('Der Spotify-Player antwortet nicht. Werbeblocker aus? Premium aktiv?')), 20000);
    const start = () => {
      player = new Spotify.Player({ name: 'Tunio', volume: 0.8, getOAuthToken: cb => access().then(cb, no) });
      player.addListener('ready', e => { device = e.device_id; clearTimeout(timer); ok(); });
      player.addListener('not_ready', () => { device = null; });
      const fail = text => e => { clearTimeout(timer); lastError = new Error(text + ' ' + (e?.message || '')); no(lastError); };
      player.addListener('initialization_error', fail('Dieser Browser kann Spotify nicht abspielen. Bitte Tunio in Chrome, Edge oder Safari öffnen.'));
      player.addListener('authentication_error', fail('Bitte Spotify neu verbinden.'));
      player.addListener('account_error', fail('Dafür ist Spotify Premium nötig.'));
      player.addListener('playback_error', e => { lastError = new Error('Wiedergabefehler: ' + e.message); });
      player.addListener('autoplay_failed', () => { lastError = new Error('Der Browser hat den Ton blockiert. Bitte noch einmal auf Abspielen tippen.'); });
      player.connect();
    };
    if (window.Spotify) return start();
    window.onSpotifyWebPlaybackSDKReady = start;
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.onerror = () => { s.remove(); clearTimeout(timer); no(new Error('Spotify-Player konnte nicht geladen werden.')); };
    document.head.append(s);
  }).finally(() => connecting = null);
}

export function stop() { run++; player?.pause().catch(() => {}); }
export async function prepare() { await connectPlayer(); }

// Muss direkt im Klick aufgerufen werden, sonst blockieren Handys den Ton.
export const unlock = () => player?.activateElement?.();

export async function playClip(track, start, seconds, onStart) {
  const my = ++run;
  lastError = null;
  await connectPlayer();
  const from = Math.round(start * 1000);
  await api('/me/player/play?device_id=' + encodeURIComponent(device), { method: 'PUT', body: JSON.stringify({ uris: [track.uri], position_ms: from }) });
  const limit = performance.now() + 12000 + seconds * 1000;
  let started = false;
  while (my === run) {
    if (lastError) throw lastError;
    if (performance.now() > limit) { await player.pause(); throw new Error('Spotify hat das Lied nicht gestartet. Bitte noch einmal versuchen.'); }
    const s = await player.getCurrentState();
    if (s && !s.paused && !s.loading && s.position >= from) {
      // Uhr startet erst, wenn sich die Position wirklich bewegt
      if (!started && s.position > from) { started = true; onStart?.(); }
      if (started) {
        const left = from + seconds * 1000 - s.position;
        if (left <= 60) break;
        await new Promise(r => setTimeout(r, Math.min(left - 40, 80)));
        continue;
      }
    }
    await new Promise(r => setTimeout(r, 30));
  }
  if (my === run) await player.pause();
}
