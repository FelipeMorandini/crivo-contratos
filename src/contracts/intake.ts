import { extname } from 'node:path';

export type ContractErrorCode = 'vazio' | 'grande' | 'formato' | 'sem_texto';

/** Problema com o contrato enviado. A mensagem é escrita para quem enviou. */
export class ContractError extends Error {
  constructor(
    readonly code: ContractErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ContractError';
  }
}

export interface ContractInput {
  text?: string;
  file?: { name: string; data: Uint8Array };
}

const NO_TEXT = 'O arquivo não tem texto extraível. Se for um documento digitalizado, envie uma versão com texto.';
/** Abaixo disso, o que saiu de um .docx ou .pdf não é um contrato: é ruído de um arquivo sem texto. */
const MIN_EXTRACTED = 20;

async function fromDocx(data: Uint8Array): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  const result = await mammoth.extractRawText({ buffer: Buffer.from(data) });
  return result.value;
}

async function fromPdf(data: Uint8Array): Promise<string> {
  const { extractText } = await import('unpdf');
  // A biblioteca pode tomar posse do buffer; passa uma cópia para não invalidar o de quem chamou.
  const result = await extractText(new Uint8Array(data), { mergePages: true });
  return result.text;
}

const EXTRACTORS: Record<string, (data: Uint8Array) => Promise<string>> = { '.docx': fromDocx, '.pdf': fromPdf };
const PLAIN = new Set(['.txt', '.md']);

/**
 * Arquivo de texto salvo em Windows-1252, comum em minutas antigas, não é UTF-8 válido. Lido
 * como UTF-8 ele perderia os acentos sem aviso, e nenhum trecho citado bateria com o contrato.
 */
function decodeText(data: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('windows-1252').decode(data);
  }
}

function tidy(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
}

/** Devolve o texto do contrato, venha ele colado ou em arquivo, já conferido contra os limites. */
export async function readContractText(input: ContractInput, limits: { maxChars: number }): Promise<string> {
  let text: string;
  if (input.file) {
    const extension = extname(input.file.name).toLowerCase();
    const extractor = EXTRACTORS[extension];
    if (extractor) {
      try {
        text = tidy(await extractor(input.file.data));
      } catch {
        throw new ContractError('sem_texto', NO_TEXT);
      }
      if (text.length < MIN_EXTRACTED) throw new ContractError('sem_texto', NO_TEXT);
    } else if (PLAIN.has(extension)) {
      text = tidy(decodeText(input.file.data));
    } else {
      throw new ContractError('formato', `Formato "${extension || input.file.name}" não aceito. Envie .txt, .md, .docx ou .pdf.`);
    }
  } else if (input.text !== undefined) {
    text = tidy(input.text);
  } else {
    throw new ContractError('vazio', 'Envie o texto do contrato ou um arquivo.');
  }

  if (!text) throw new ContractError('vazio', 'O contrato está vazio.');
  if (text.length > limits.maxChars) throw new ContractError('grande', `O contrato tem ${text.length} caracteres; o limite é ${limits.maxChars}.`);
  return text;
}
