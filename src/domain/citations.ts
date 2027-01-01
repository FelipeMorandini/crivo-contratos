/** Códigos de diretriz citados em um texto. Puro. */

const CODE = /\b[A-Z]{2}-\d{2}\b/g;

/** Códigos no formato XX-NN que aparecem no texto, sem repetição, na ordem em que aparecem. */
export function citedCodes(text: string): string[] {
  return [...new Set(text.match(CODE) ?? [])];
}

/** Verdadeiro se todo código citado no texto está entre os permitidos. */
export function citesOnly(text: string, allowed: Iterable<string>): boolean {
  const set = new Set(allowed);
  return citedCodes(text).every((code) => set.has(code));
}
