// Name matching shared by the browser and the server.
// Odds providers and ESPN spell the same player differently ("Luka Dončić" / "Luka Doncic",
// "P.J. Washington Jr." / "PJ Washington", "De'Aaron Fox" / "DeAaron Fox"). Two keys:
//  - exactKey keeps suffixes, so Jr./Sr. players stay distinct;
//  - looseKey drops a trailing generational suffix and is only used when it is unambiguous.
const SUFFIX = /\s+(?:jr|sr|ii|iii|iv|v)\.?$/i;
const fold = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`´]/g, "'");
export function exactKey(name) { return fold(name).toLowerCase().replace(/[^a-z0-9]/g, ''); }
export function looseKey(name) { return exactKey(fold(name).trim().replace(SUFFIX, '')); }
/** Returns the single item whose name matches, or null when none or several do. Exact beats loose. */
export function findUniqueByName(items, name, getName = x => x?.name) {
  const list = Array.isArray(items) ? items : [];
  const ek = exactKey(name);
  if (!ek) return null;
  const exact = list.filter(x => exactKey(getName(x)) === ek);
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  const lk = looseKey(name);
  const loose = list.filter(x => looseKey(getName(x)) === lk);
  return loose.length === 1 ? loose[0] : null;
}
