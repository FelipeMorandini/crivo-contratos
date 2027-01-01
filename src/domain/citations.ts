/** Códigos de diretriz citados em um texto. Puro. */

/** "CT-01", e as grafias que um modelo às vezes usa: "ct-01" e "CT 01". */
const CODE = /\b([A-Za-z]{2})-(\d{2})\b|\b([A-Z]{2}) (\d{2})\b/g;

/** Códigos que aparecem no texto, na forma canônica XX-NN, sem repetição, na ordem em que aparecem. */
export function citedCodes(text: string): string[] {
  const codes = [...text.matchAll(CODE)].map((match) => `${(match[1] ?? match[3] ?? '').toUpperCase()}-${match[2] ?? match[4] ?? ''}`);
  return [...new Set(codes)];
}

/** Os códigos citados no texto que não estão entre os permitidos. */
export function foreignCodes(text: string, allowed: Iterable<string>): string[] {
  const set = new Set(allowed);
  return citedCodes(text).filter((code) => !set.has(code));
}

/** Verdadeiro se todo código citado no texto está entre os permitidos. */
export function citesOnly(text: string, allowed: Iterable<string>): boolean {
  return foreignCodes(text, allowed).length === 0;
}
