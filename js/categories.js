// Rubriken fuer beide Quellen: q = Spotify-Suche, genre/years = Filter fuer eigene Dateien.
const now = new Date().getFullYear();
export const CATEGORIES = [
  { id: 'all', name: 'Alles', q: [`year:1960-${now}`] },
  { id: 'hits', name: 'Aktuelle Hits', q: [`year:${now - 1}-${now}`], years: [now - 1, now] },
  { id: 'pop', name: 'Pop', q: ['genre:pop'], genre: /pop|top 40/i },
  { id: 'rock', name: 'Rock', q: ['genre:rock', 'genre:"classic rock"'], genre: /rock|grunge|punk|alternativ/i },
  { id: 'oldies', name: 'Oldies', q: ['year:1955-1969', 'year:1970-1979'], years: [1900, 1979], genre: /oldies/i },
  { id: '80s', name: '80er', q: ['year:1980-1989'], years: [1980, 1989] },
  { id: '90s', name: '90er', q: ['year:1990-1999'], years: [1990, 1999] },
  { id: '00s', name: '2000er', q: ['year:2000-2009'], years: [2000, 2009] },
  { id: '10s', name: '2010er', q: ['year:2010-2019'], years: [2010, 2019] },
  { id: 'classical', name: 'Klassik', q: ['genre:classical'], genre: /classical|klassi[ks]|baro(ck|que)|opera|oper\b/i },
  { id: 'schlager', name: 'Schlager', q: ['genre:schlager'], genre: /schlager|volksmusik/i },
  { id: 'hiphop', name: 'Hip-Hop', q: ['genre:hip-hop', 'genre:rap'], genre: /hip.?hop|\brap\b|gangsta/i },
  { id: 'dance', name: 'Dance & Techno', q: ['genre:dance', 'genre:techno', 'genre:house'], genre: /dance|techno|house|electro|trance|edm|rave/i },
  { id: 'soul', name: 'Soul & R&B', q: ['genre:soul', 'genre:r&b'], genre: /soul|r&b|rnb|funk|motown/i },
  { id: 'jazz', name: 'Jazz', q: ['genre:jazz'], genre: /jazz|swing/i },
  { id: 'metal', name: 'Metal', q: ['genre:metal'], genre: /metal/i },
  { id: 'country', name: 'Country', q: ['genre:country'], genre: /country/i },
  { id: 'reggae', name: 'Reggae', q: ['genre:reggae'], genre: /reggae|\bska\b|dancehall/i },
  { id: 'film', name: 'Filmmusik', q: ['genre:soundtrack'], genre: /soundtrack|film|score|musical/i }
];

export function matches(cat, t) {
  if (cat.id === 'all') return true;
  if (cat.years && t.year >= cat.years[0] && t.year <= cat.years[1]) return true;
  return !!(cat.genre && cat.genre.test(t.genre || ''));
}
