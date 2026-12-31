/**
 * Tamil Unicode normalization & Tanglish phonetic transliteration helpers
 * so counter search works across Tamil script, English, and phonetic typing
 * (e.g. "meena" matches "மீனா", "blouse" matches "ரவிக்கை" / "பிளவுஸ்").
 */

const TAMIL_PHONETIC_MAP: Record<string, string> = {
  // Independent vowels
  'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ii', 'உ': 'u', 'ஊ': 'uu',
  'எ': 'e', 'ஏ': 'ee', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'oo', 'ஔ': 'au', 'ஃ': 'h',
  // Consonants (inherent 'a' handled below)
  'க': 'k', 'ங': 'ng', 'ச': 's', 'ஞ': 'nj', 'ட': 't', 'ண': 'n',
  'த': 'th', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r',
  'ல': 'l', 'வ': 'v', 'ழ': 'zh', 'ள': 'l', 'ற': 'r', 'ன': 'n',
  'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h', 'ஶ': 's',
};

const VOWEL_SIGNS: Record<string, string> = {
  'ா': 'aa', 'ி': 'i', 'ீ': 'ii', 'ு': 'u', 'ூ': 'uu',
  'ெ': 'e', 'ே': 'ee', 'ை': 'ai', 'ொ': 'o', 'ோ': 'oo', 'ௌ': 'au',
  '்': '', // pulli removes inherent 'a'
};

export function hasTamilScript(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

/**
 * Simple deterministic Tamil-to-Latin phonetic transliteration for search indexing.
 */
export function transliterateTamil(input: string): string {
  const normalized = input.normalize('NFC');
  let out = '';
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];
    if (TAMIL_PHONETIC_MAP[ch]) {
      const base = TAMIL_PHONETIC_MAP[ch];
      if (next && VOWEL_SIGNS[next] !== undefined) {
        out += base + VOWEL_SIGNS[next];
        i++;
      } else {
        out += base + 'a';
      }
    } else if (VOWEL_SIGNS[ch] !== undefined) {
      out += VOWEL_SIGNS[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Collapse phonetic spelling variations in Tanglish / English / transliterated Tamil
 * so "meena", "mina", "மீனா" and "kavitha", "kavita", "கவிதா" match reliably.
 */
export function normalizeSearchKey(input: string): string {
  if (!input) return '';
  const base = hasTamilScript(input) ? transliterateTamil(input) : input;
  return base
    .normalize('NFC')
    .toLowerCase()
    .replace(/aa/g, 'a')
    .replace(/ee|ii/g, 'i')
    .replace(/oo|uu/g, 'u')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/bh/g, 'b')
    .replace(/ph/g, 'p')
    .replace(/kh/g, 'k')
    .replace(/sh/g, 's')
    .replace(/ch/g, 's')
    .replace(/zh/g, 'l')
    .replace(/w/g, 'v')
    .replace(/z/g, 's')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesTamilSearch(query: string, candidates: Array<string | undefined>): boolean {
  const qRaw = query.normalize('NFC').toLowerCase().trim();
  if (!qRaw) return true;
  const qNorm = normalizeSearchKey(qRaw);
  const qDigits = qRaw.replace(/\D/g, '');

  for (const cand of candidates) {
    if (!cand) continue;
    const cRaw = cand.normalize('NFC').toLowerCase();
    if (cRaw.includes(qRaw)) return true;
    if (qDigits.length >= 3) {
      const cDigits = cRaw.replace(/\D/g, '');
      if (cDigits.includes(qDigits)) return true;
    }
    if (qNorm.length >= 2) {
      const cNorm = normalizeSearchKey(cand);
      if (cNorm.includes(qNorm)) return true;
    }
  }
  return false;
}
