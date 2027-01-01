/**
 * Cabeçalho "chave: valor" entre linhas "---", no começo de um arquivo Markdown.
 * Só o que o manual e os especialistas usam: valores de uma linha, sem listas nem aninhamento.
 */
export interface FrontMatter {
  fields: Record<string, string>;
  body: string;
}

export function parseFrontMatter(content: string): FrontMatter | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(content.replace(/^\uFEFF/, ''));
  if (!match) return null;
  const fields: Record<string, string> = {};
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const separator = line.indexOf(':');
    if (separator === -1) return null;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^"(.*)"$/, '$1');
    if (!key) return null;
    fields[key] = value;
  }
  return { fields, body: match[2] ?? '' };
}
