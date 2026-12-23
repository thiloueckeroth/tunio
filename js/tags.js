// Liest Titel, Interpret, Jahr und Genre aus MP3 (ID3), M4A und FLAC.
const ID3_GENRES = ('Blues|Classic Rock|Country|Dance|Disco|Funk|Grunge|Hip-Hop|Jazz|Metal|New Age|Oldies|Other|Pop|R&B|Rap|Reggae|Rock|Techno|Industrial|' +
  'Alternative|Ska|Death Metal|Pranks|Soundtrack|Euro-Techno|Ambient|Trip-Hop|Vocal|Jazz+Funk|Fusion|Trance|Classical|Instrumental|Acid|House|Game|Sound Clip|Gospel|Noise|' +
  'AlternRock|Bass|Soul|Punk|Space|Meditative|Instrumental Pop|Instrumental Rock|Ethnic|Gothic|Darkwave|Techno-Industrial|Electronic|Pop-Folk|Eurodance|Dream|Southern Rock|Comedy|Cult|Gangsta|' +
  'Top 40|Christian Rap|Pop/Funk|Jungle|Native American|Cabaret|New Wave|Psychadelic|Rave|Showtunes|Trailer|Lo-Fi|Tribal|Acid Punk|Acid Jazz|Polka|Retro|Musical|Rock & Roll|Hard Rock').split('|');

const latin = b => new TextDecoder('windows-1252').decode(b);
const clean = s => (s || '').replace(/^\uFEFF/, '').split('\0')[0].trim();

function id3Text(b) {
  const enc = b[0], body = b.subarray(1);
  if (enc === 3) return clean(new TextDecoder('utf-8').decode(body));
  if (enc === 2) return clean(new TextDecoder('utf-16be').decode(body));
  if (enc === 1) return clean(new TextDecoder(body[0] === 0xFE && body[1] === 0xFF ? 'utf-16be' : 'utf-16le').decode(body));
  return clean(latin(body));
}

function genreName(g) {
  const m = /^\(?(\d+)\)?(.*)$/.exec(g || '');
  return m ? (m[2].trim() || ID3_GENRES[+m[1]] || '') : (g || '');
}

const bytes = async (file, from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer());
const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const synch = (b, o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];

async function readId3v2(file, head) {
  const ver = head[3];
  const b = await bytes(file, 0, 10 + synch(head, 6));
  const names = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TCON: 'genre', TCO: 'genre',
    TDRC: 'year', TYER: 'year', TYE: 'year', TDOR: 'orig', TORY: 'orig', TOR: 'orig' };
  const out = {};
  const old = ver === 2, hl = old ? 6 : 10;
  let p = 10;
  if (!old && head[5] & 0x40) p += ver === 4 ? synch(b, 10) : 4 + u32(b, 10);
  while (p + hl < b.length && b[p]) {
    const id = latin(b.subarray(p, p + (old ? 3 : 4)));
    const size = old ? (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5] : ver === 4 ? synch(b, p + 4) : u32(b, p + 4);
    if (size <= 0 || p + hl + size > b.length) break;
    // Verschluesselte/komprimierte Frames ueberspringen, Laengenfeld bei v2.4 abziehen
    const flags = old ? 0 : b[p + 9];
    const packed = ver === 4 ? flags & 0x0C : flags & 0xC0;
    const skip = ver === 4 && flags & 1 ? 4 : 0;
    if (names[id] && !packed) out[names[id]] = id3Text(b.subarray(p + hl + skip, p + hl + size));
    p += hl + size;
  }
  if (out.orig) out.year = out.orig;
  return out;
}

async function readId3v1(file) {
  if (file.size < 128) return {};
  const b = await bytes(file, file.size - 128, file.size);
  if (latin(b.subarray(0, 3)) !== 'TAG') return {};
  const f = (o, n) => clean(latin(b.subarray(o, o + n)));
  return { title: f(3, 30), artist: f(33, 30), year: f(93, 4), genre: ID3_GENRES[b[127]] || '' };
}

async function readMp4(file) {
  // moov kann am Dateiende liegen: oberste Ebene nur ueber die Kopfdaten ablaufen
  let p = 0, moov = null;
  while (p + 8 <= file.size) {
    const h = await bytes(file, p, p + 16);
    let size = u32(h, 0), type = latin(h.subarray(4, 8));
    if (size === 1) size = u32(h, 8) * 2 ** 32 + u32(h, 12);
    if (size === 0) size = file.size - p;
    if (size < 8) break;
    if (type === 'moov') { moov = await bytes(file, p + 8, p + size); break; }
    p += size;
  }
  const out = {};
  if (!moov) return out;
  const names = { '\u00A9nam': 'title', '\u00A9ART': 'artist', '\u00A9gen': 'genre', '\u00A9day': 'year' };
  const walk = (b, key) => {
    for (let o = 0; o + 8 <= b.length;) {
      const size = u32(b, o), type = latin(b.subarray(o + 4, o + 8));
      if (size < 8 || o + size > b.length) return;
      const body = b.subarray(o + 8, o + size);
      if (key && type === 'data') out[key] = clean(new TextDecoder().decode(body.subarray(8)));
      else if (!key && type === 'gnre' && body.length >= 18) out.genre = ID3_GENRES[((body[16] << 8) | body[17]) - 1] || '';
      else if (!key && ['udta', 'ilst'].includes(type)) walk(body);
      else if (!key && type === 'meta') walk(body.subarray(4));
      else if (!key && names[type]) walk(body, names[type]);
      o += size;
    }
  };
  walk(moov);
  return out;
}

async function readFlac(file) {
  const out = {};
  for (let p = 4; p + 4 < file.size;) {
    const h = await bytes(file, p, p + 4);
    const size = (h[1] << 16) | (h[2] << 8) | h[3];
    if ((h[0] & 0x7F) === 4) {
      const b = await bytes(file, p + 4, p + 4 + size);
      const v = new DataView(b.buffer);
      let o = 4 + v.getUint32(0, true);
      let n = v.getUint32(o, true); o += 4;
      while (n-- > 0) {
        const len = v.getUint32(o, true); o += 4;
        const s = new TextDecoder().decode(b.subarray(o, o + len)); o += len;
        const i = s.indexOf('='), k = { TITLE: 'title', ARTIST: 'artist', GENRE: 'genre', DATE: 'year' }[s.slice(0, i).toUpperCase()];
        if (k && !out[k]) out[k] = s.slice(i + 1).trim();
      }
      break;
    }
    if (h[0] & 0x80) break;
    p += 4 + size;
  }
  return out;
}

function fromName(name) {
  const base = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\d{1,3}\s*[.\-)]\s*/, '').trim();
  const m = /^(.+?)\s+[-\u2013]\s+(.+)$/.exec(base);
  return m ? { artist: m[1], title: m[2] } : { artist: '', title: base };
}

export async function readTags(file) {
  let t = {};
  try {
    const h = await bytes(file, 0, 12);
    const magic = latin(h.subarray(0, 4));
    if (magic.startsWith('ID3')) t = await readId3v2(file, h);
    else if (magic === 'fLaC') t = await readFlac(file);
    else if (latin(h.subarray(4, 8)) === 'ftyp') t = await readMp4(file);
    if (!t.title) t = { ...await readId3v1(file), ...t };
  } catch (e) { console.warn('Tags nicht lesbar:', file.name, e); }
  const f = fromName(file.name);
  const year = /\d{4}/.exec(t.year || '');
  return {
    title: t.title || f.title,
    artist: t.artist || (t.title ? '' : f.artist),
    year: year ? +year[0] : null,
    genre: genreName(t.genre)
  };
}
