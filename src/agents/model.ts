import { ChatAnthropic } from '@langchain/anthropic';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';

export type ChatModel = BaseChatModel;

export interface ModelOptions {
  model: string;
  effort: 'low' | 'medium' | 'high';
}

/**
 * O modelo de conversa usado por todos os agentes. O raciocínio fica no padrão do modelo
 * (adaptativo); o esforço controla quanto ele pensa e escreve.
 */
export function createChatModel(options: ModelOptions): ChatModel {
  return new ChatAnthropic({
    model: options.model,
    maxTokens: 8000,
    maxRetries: 2,
    outputConfig: { effort: options.effort },
  });
}

/** Mensagem de erro que aponta a causa provável, para quem opera o sistema. */
export function describeModelError(error: unknown, env: Record<string, string | undefined> = process.env): string {
  const message = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number } | null)?.status;
  if (status === 401 || /api[_ ]key|authentication|x-api-key/i.test(message)) {
    return 'Credencial do modelo ausente ou inválida. Defina ANTHROPIC_API_KEY no ambiente ou no arquivo .env.';
  }
  if (status === 404) return `Modelo não encontrado. Confira CRIVO_MODEL. (${message})`;
  if (env.ANTHROPIC_BASE_URL && /connection|fetch failed|ENOTFOUND|ECONNREFUSED/i.test(message)) {
    return `Falha de conexão com ${env.ANTHROPIC_BASE_URL}, definido em ANTHROPIC_BASE_URL. Remova a variável para usar a API oficial.`;
  }
  return message;
}
