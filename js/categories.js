// Rubriken fuer beide Quellen: q oder artists = Spotify-Suche, genre/years = Filter fuer eigene Dateien.
// Spotify liefert bei reiner Jahressuche halbe Seiten, zusammen mit einem Genre dagegen bekannte Hits.
const hits = (from, to) => [`genre:pop year:${from}-${to}`, `genre:rock year:${from}-${to}`];
const now = new Date().getFullYear();
export const CATEGORIES = [
  { id: 'all', name: 'Alles', q: [...hits(1965, 1984), ...hits(1985, 2004), ...hits(2005, now)] },
  { id: 'hits', name: 'Aktuelle Hits', q: [`genre:pop year:${now - 1}-${now}`], years: [now - 1, now] },
  { id: 'pop', name: 'Pop', q: ['genre:pop'], genre: /pop|top 40/i },
  { id: 'rock', name: 'Rock', q: ['genre:rock', 'genre:"classic rock"'], genre: /rock|grunge|punk|alternativ/i },
  { id: 'oldies', name: 'Oldies', q: [...hits(1955, 1969), ...hits(1970, 1979)], years: [1900, 1979], genre: /oldies/i },
  { id: '80s', name: '80er', q: hits(1980, 1989), years: [1980, 1989] },
  { id: '90s', name: '90er', q: hits(1990, 1999), years: [1990, 1999] },
  { id: '00s', name: '2000er', q: hits(2000, 2009), years: [2000, 2009] },
  { id: '10s', name: '2010er', q: hits(2010, 2019), years: [2010, 2019] },
  { id: 'schlager', name: 'Schlager', artists: ['Helene Fischer', 'Andrea Berg', 'Roland Kaiser', 'Udo Jürgens', 'Wolfgang Petry', 'Matthias Reim', 'Marianne Rosenberg', 'Jürgen Drews', 'Howard Carpendale', 'Beatrice Egli', 'Maite Kelly', 'Vicky Leandros', 'Nino de Angelo', 'DJ Ötzi', 'Peter Maffay', 'Michelle', 'Costa Cordalis', 'Rex Gildo'], genre: /schlager|volksmusik/i },
  { id: 'hiphop', name: 'Hip-Hop', artists: ['Eminem', '2Pac', '50 Cent', 'Dr. Dre', 'Snoop Dogg', 'JAY-Z', 'Kanye West', 'Drake', 'Kendrick Lamar', 'OutKast', 'The Notorious B.I.G.', 'Coolio', 'Cypress Hill', 'Missy Elliott', 'Die Fantastischen Vier', 'Fettes Brot', 'Sido', 'Bushido', 'Peter Fox', 'Deichkind', 'Apache 207'], genre: /hip.?hop|\brap\b|gangsta/i },
  { id: 'dance', name: 'Dance & Techno', q: ['genre:dance', 'genre:techno', 'genre:house'], genre: /dance|techno|house|electro|trance|edm|rave/i },
  { id: 'soul', name: 'Soul & R&B', q: ['genre:soul', 'genre:r&b'], genre: /soul|r&b|rnb|funk|motown/i },
  { id: 'jazz', name: 'Jazz', artists: ['Louis Armstrong', 'Ella Fitzgerald', 'Frank Sinatra', 'Miles Davis', 'Dave Brubeck', 'Nina Simone', 'Billie Holiday', 'Duke Ellington', 'Glenn Miller', 'Nat King Cole', 'Norah Jones', 'Michael Bublé', 'Chet Baker', 'Benny Goodman'], genre: /jazz|swing/i },
  { id: 'metal', name: 'Metal', q: ['genre:metal'], genre: /metal/i },
  { id: 'country', name: 'Country', q: ['genre:country'], genre: /country/i },
  { id: 'reggae', name: 'Reggae', q: ['genre:reggae'], genre: /reggae|\bska\b|dancehall/i },
  { id: 'film', name: 'Filmmusik', q: ['genre:soundtrack year:1960-1995', 'genre:soundtrack year:1996-2010', 'genre:soundtrack year:2011-2022'], genre: /soundtrack|film|score|musical/i }
];

export function matches(cat, t) {
  if (cat.id === 'all') return true;
  if (cat.years && t.year >= cat.years[0] && t.year <= cat.years[1]) return true;
  return !!(cat.genre && cat.genre.test(t.genre || ''));
}

// Frei eingegebenes Jahrzehnt: versteht 1970, 1974, 70, 70er und 1970er. Sonst null.
export function parseDecade(text) {
  const m = /^\s*(\d{4}|\d{2})\s*(er)?(\s*jahre)?\s*$/i.exec(text || '');
  if (!m) return null;
  let y = +m[1];
  if (m[1].length === 2) y += y <= now % 100 ? 2000 : 1900;
  y -= y % 10;
  return y >= 1920 && y <= now ? y : null;
}
export function decadeCategory(d) {
  const to = Math.min(d + 9, now);
  // Vor 1960 gibt es kaum Lieder mit Pop- oder Rock-Einstufung
  return { id: 'decade', name: d + 'er', q: d < 1960 ? [`year:${d}-${to}`, ...hits(d, to)] : hits(d, to), years: [d, to] };
}
