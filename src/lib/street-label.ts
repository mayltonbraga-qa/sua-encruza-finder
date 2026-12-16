// Turns raw OpenStreetMap data into something fit to show on screen, and decides which "ways"
// are not streets at all. Pure: no React, no network.

/** Name patterns of access roads. Only applied to service roads (driveways, shopping-centre accesses...). */
const ACCESS_NAME = /^(access to|access\b|acesso\b|entrada\b|sa[ií]da\b|entrance\b|exit\b|garagem\b|garage\b|estacionamento\b|parking\b)/i;

/**
 * Entrances to shopping centres, car parks and garages are NOT crossroads: they are the way into a
 * building. Such ways are removed before looking for junctions, so they neither create crossings
 * nor appear as streets in titles.
 */
export function isAccessWay(tags?: Record<string, string>): boolean {
  if (!tags) return false;
  if (tags.service && /^(driveway|parking_aisle|drive-through|emergency_access)$/.test(tags.service)) return true;
  if (tags.highway !== "service") return false;
  if (tags.access && /^(customers|delivery|permit|private)$/.test(tags.access)) return true;
  return !!tags.name && ACCESS_NAME.test(tags.name.trim());
}

const SMALL_WORDS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "em", "na", "no", "nas", "nos", "para", "por", "com", "ao", "aos", "à", "às"]);
const KEEP_ABBR: Record<string, string> = { dr: "Dr", sr: "Sr", dra: "Dra", sra: "Sra", prof: "Prof", eng: "Eng", cel: "Cel", gen: "Gen" };
const ROMAN = /^(?=[IVXLCDM]{2,}$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

function capitalizeWord(lower: string): string {
  // also after hyphen or apostrophe: "d'ávila" -> "D'Ávila", "são-paulo" -> "São-Paulo"
  return lower.replace(/(^|[-'’])(\p{L})/gu, (_m, p: string, c: string) => p + c.toUpperCase());
}

function titleCasePt(s: string): string {
  return s
    .split(" ")
    .map((w, i, all) => {
      if (/^[A-Z]{1,3}-?\d+/.test(w)) return w; // BR-116, SP-340 stay as they are
      const letters = w.replace(/[^\p{L}]/gu, "");
      if (ROMAN.test(letters) || (letters.length === 1 && /^[IVX]$/.test(letters) && i === all.length - 1 && i > 0)) return w; // "II", "Pedro I"
      const lower = w.toLowerCase();
      const bare = lower.replace(/[^\p{L}]/gu, "");
      if (i > 0 && SMALL_WORDS.has(bare)) return lower;
      if (KEEP_ABBR[bare]) return KEEP_ABBR[bare] + lower.slice(bare.length);
      if (!w.includes(".") && /^[^aeiouàáâãéêíóôõú]{2,4}$/i.test(letters)) return w; // acronyms: JK, PM, DNER
      return capitalizeWord(lower);
    })
    .join(" ");
}

/** Tidy a street name: single spaces, no stray punctuation at the ends, "RUA DAS FLORES" -> "Rua das Flores". */
export function cleanStreetName(raw: string): string {
  let s = raw.replace(/\s+/g, " ").trim().replace(/^[\s\-–—,;:]+|[\s\-–—,;:]+$/g, "");
  const letters = s.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "");
  // only fix names that are (almost) all capitals; mixed-case names are left exactly as mapped
  if (letters.length >= 4 && upper.length / letters.length > 0.8) s = titleCasePt(s);
  return s;
}
