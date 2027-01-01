import type { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { BaseMessage } from '@langchain/core/messages';
import type { Clause } from '../domain/types.js';

/** Opções comuns às chamadas de agente: os callbacks de rastro. */
export interface RunOptions {
  callbacks?: BaseCallbackHandler[];
}

/** O texto de uma mensagem do modelo, sem os blocos de raciocínio e de ferramenta. */
export function messageText(message: BaseMessage | undefined): string {
  const content = message?.content;
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  return content
    .map((block) => (typeof block === 'object' && block !== null && 'type' in block && block.type === 'text' && 'text' in block ? String(block.text) : ''))
    .join('')
    .trim();
}

/** O "<" que abre ou fecha uma das marcas usadas nos prompts, com ou sem espaços: "</contrato>", "< / contrato >", "<diretrizes_obrigatorias>". */
const RESERVED_TAG = /<(?=\s*\/?\s*(?:contrato|diretrizes))/gi;

/**
 * O contrato como é entregue a um modelo: cada cláusula com o número entre colchetes, tudo
 * entre marcas. Uma marca de fechamento escrita dentro do contrato é desfeita, para que o
 * texto de terceiros não consiga "sair" da área delimitada.
 */
export function renderContract(clauses: Clause[]): string {
  const body = clauses.map((clause) => `[cláusula ${clause.number}]\n${clause.text.replace(RESERVED_TAG, '<\u200b')}`).join('\n\n');
  return `<contrato>\n${body}\n</contrato>`;
}
