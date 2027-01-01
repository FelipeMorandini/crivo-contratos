/** Normalização de texto. Puro, sem dependências. */

/**
 * Forma canônica usada para comparar um trecho citado com o contrato: espaços e quebras de
 * linha viram um espaço, e aspas, apóstrofos e travessões tipográficos viram os simples.
 * Letras, números e pontuação não mudam: uma palavra diferente continua sendo diferente.
 */
export function canonical(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Minúsculas e sem acentos, para comparar rótulos e palavras-chave. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Palavras de um texto, dobradas, para busca por palavra-chave e para os dublês de teste. */
export function words(text: string): string[] {
  return fold(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);
}
