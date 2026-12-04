/**
 * Removes the typographic tells that make generated text read as machine
 * written: emoji, decorative symbols, and em/en dashes used as punctuation.
 * Plain ASCII punctuation is substituted so meaning is preserved.
 */
const EMOJI =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu;
const DECORATIVE = /[•▪-◿←-⇿✓✔✖✨★☆]/gu;

export function plainText(value: string): string {
  return value
    .replace(EMOJI, "")
    .replace(DECORATIVE, "")
    // A spaced dash is a clause break: a comma reads naturally in its place.
    .replace(/\s+[—–]\s+/g, ", ")
    // An unspaced em dash joins clauses; an en dash joins ranges.
    .replace(/—/g, ", ")
    .replace(/[‐‑‒–−]/g, "-")
    .replace(/[  ]/g, " ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/[ \t]+,/g, ",")
    .replace(/,\s*,/g, ",")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[ \t]+|[ \t]+$/gm, "");
}

/** Style rule appended to every prompt whose output a person will send or read. */
export const PLAIN_STYLE_RULE =
  "Write in plain, natural professional English. Do not use emoji, decorative symbols (such as check marks, stars, arrows or bullet glyphs), or em/en dashes; use commas, full stops or hyphens instead.";
