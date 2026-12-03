/**
 * Matching rules for the header search. Kept free of React and of the catalogue fetch so the behaviour
 * is a plain function: hand it products and a query, get the matching products back in the order they
 * should be shown.
 *
 * The product name is the main thing a shopper types, so a name match always outranks anything else.
 * Category, pack sizes and the description are searched as well ("malt", "500 g") but those hits sort
 * below every product whose own name matched.
 */

/** The fields search reads. Structural, so a full Product can be passed as-is. */
export interface SearchableProduct {
  name: string;
  tag?: string;
  description: string;
  packSize: string | null;
  packSizes?: string[];
}

/**
 * Lowercase, accent- and punctuation-free, one space between words, and the unit kept against its
 * number: "Moringa-Powder (200 g)" → "moringa powder 200g", so "200g" and "200 g" are the same search
 * and "500g" never matches a 500 ml pack.
 */
export function plainText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/(\d)\s+([a-z])/g, "$1$2")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Example searches for the box's placeholder, taken from the products the page actually lists, so the
 * hint is always a search that returns something: ["moringa", "makana", "malt"].
 * The longest word of a name is used ("Moringa Powder" → "moringa", not "raw" from "Raw Moringa
 * Powder"), because it is the word that actually tells the products apart.
 */
export function searchHints(products: readonly SearchableProduct[], limit = 3): string[] {
  const hints: string[] = [];
  for (const product of products) {
    // A plain word from the name always matches its own product; a leading number ("5grain") reads
    // badly in a placeholder, so it is only used when the name has nothing else.
    const words = plainText(product.name).split(" ").filter(Boolean);
    const long = words.filter((w) => w.length >= 3);
    const plain = long.filter((w) => !/^\d/.test(w));
    const pool = plain.length ? plain : long.length ? long : words;
    const hint = pool.reduce((best, w) => (w.length > best.length ? w : best), "");
    if (hint && !hints.includes(hint)) hints.push(hint);
    if (hints.length === limit) break;
  }
  return hints;
}

/** How good a hit is. Lower sorts first. */
const RANK_NAME_EXACT = 0;
const RANK_NAME_START = 1;
const RANK_NAME_PHRASE = 2;
const RANK_NAME_WORDS = 3;
const RANK_CATEGORY = 4;
const RANK_PACK = 5;
const RANK_DESCRIPTION = 6;

/** True when every typed word appears in the given text. */
const hasAll = (text: string, terms: string[]) => terms.every((term) => text.includes(term));

export function searchProducts<T extends SearchableProduct>(products: readonly T[], query: string): T[] {
  const phrase = plainText(query);
  if (!phrase) return products.slice();

  const terms = phrase.split(" ");
  const matches: { product: T; rank: number }[] = [];

  for (const product of products) {
    const name = plainText(product.name);
    const tag = plainText(product.tag ?? "");
    const packs = plainText(
      [...(product.packSizes ?? []), product.packSize ?? ""].filter(Boolean).join(" "),
    );
    const description = plainText(product.description);

    // Every word has to appear somewhere, so "moringa oil" can't match everything that mentions oil.
    if (!hasAll(`${name} ${tag} ${packs} ${description}`, terms)) continue;

    matches.push({ product, rank: rankOf(phrase, terms, name, tag, packs) });
  }

  // Sort is stable, so products that match equally well keep the catalogue's own order.
  return matches.sort((a, b) => a.rank - b.rank).map((m) => m.product);
}

function rankOf(phrase: string, terms: string[], name: string, tag: string, packs: string): number {
  if (hasAll(name, terms)) {
    if (name === phrase) return RANK_NAME_EXACT;
    if (name.startsWith(phrase)) return RANK_NAME_START;
    if (name.includes(phrase)) return RANK_NAME_PHRASE;
    return RANK_NAME_WORDS;
  }
  if (hasAll(tag, terms)) return RANK_CATEGORY;
  if (hasAll(packs, terms)) return RANK_PACK;
  return RANK_DESCRIPTION;
}
