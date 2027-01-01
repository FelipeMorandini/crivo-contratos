import { tool } from 'langchain';
import * as z from 'zod';
import { TOOL } from '../domain/trace.js';
import { FINDING_KINDS, type Guideline, type ProposedFinding } from '../domain/types.js';
import type { GuidelineSearch } from '../knowledge/search.js';

export type SubmitResult = { accepted: true; total: number } | { accepted: false; reason: string; duplicate?: boolean };

/**
 * O que um especialista tem diante de si durante uma execução: as diretrizes que recebeu e
 * o lugar onde entrega os achados. Quem implementa decide como conferir (ver review/ledger).
 */
export interface EvidenceLedger {
  /** Registra que estas diretrizes foram entregues ao especialista. */
  deliver(guidelines: Guideline[]): void;
  /** Confere um achado e diz se foi aceito. */
  submit(proposal: ProposedFinding): SubmitResult;
}

export function formatGuideline(guideline: Guideline): string {
  return `[${guideline.code}] ${guideline.title}${guideline.mandatory ? ' (obrigatória)' : ''}\n${guideline.text}`;
}

export function formatGuidelines(guidelines: Guideline[]): string {
  return guidelines.map(formatGuideline).join('\n\n---\n\n');
}

/**
 * Busca no manual, restrita a uma área quando informada. Tudo o que volta conta como entregue.
 *
 * Devolve a ferramenta e `assertAvailable`, que quem executa o agente chama no fim: se alguma
 * busca falhou, a execução falha. Sem o manual o agente não tem como trabalhar, e devolver
 * "nada encontrado" seria o lado inseguro.
 */
export function createSearchTool(search: GuidelineSearch, ledger: Pick<EvidenceLedger, 'deliver'>, options: { area?: string } = {}) {
  let failure: Error | undefined;
  const searchTool = tool(
    async ({ consulta }) => {
      try {
        const hits = await search.search(consulta, options.area ? { area: options.area } : {});
        const guidelines = hits.map((hit) => hit.guideline);
        ledger.deliver(guidelines);
        return guidelines.length > 0 ? formatGuidelines(guidelines) : 'Nenhuma diretriz encontrada para essa consulta. Tente outras palavras.';
      } catch (error) {
        failure = error instanceof Error ? error : new Error(String(error));
        return 'A busca no manual está indisponível.';
      }
    },
    {
      name: TOOL.search,
      description:
        'Busca diretrizes no manual do escritório, por significado e por palavras-chave. Devolve o código, o título e o texto de cada diretriz encontrada. Em uma revisão de contrato, a busca alcança só as diretrizes da sua área.',
      schema: z.object({
        consulta: z.string().describe('O assunto a procurar, com as palavras que o manual usaria. Exemplo: "multa por rescisão antecipada".'),
      }),
    },
  );
  return {
    tool: searchTool,
    assertAvailable: () => {
      if (failure) throw new Error(`busca no manual indisponível: ${failure.message}`);
    },
  };
}

/** Registro de achado. A conferência acontece aqui, e o especialista recebe o resultado. */
export function createRegisterTool(ledger: Pick<EvidenceLedger, 'submit'>) {
  return tool(
    async (input) => {
      const result = ledger.submit({
        kind: input.tipo,
        clause: input.clausula,
        excerpt: input.trecho,
        guideline: input.diretriz,
        explanation: input.explicacao,
        suggestion: input.sugestao,
      });
      if (result.accepted) return `REGISTRADO. ${result.total} achado(s) registrado(s) até agora.`;
      return result.duplicate ? `JÁ REGISTRADO: ${result.reason}` : `REPROVADO: ${result.reason}`;
    },
    {
      name: TOOL.register,
      description:
        'Registra um ponto em que o contrato se afasta de uma diretriz do manual. A ferramenta confere o registro e responde REGISTRADO, REPROVADO com o motivo, ou JÁ REGISTRADO quando o par de cláusula e diretriz já existe. Um achado reprovado não conta.',
      schema: z.object({
        tipo: z.enum(FINDING_KINDS).describe('"desvio": uma cláusula do contrato contraria a diretriz. "ausencia": o contrato não tem a cláusula que uma diretriz obrigatória exige.'),
        clausula: z.string().describe('Número da cláusula, como aparece entre colchetes no contrato (por exemplo "8"). Deixe vazio em ausência.'),
        trecho: z.string().describe('Cópia exata das palavras do contrato que contrariam a diretriz. Pode omitir o meio com [...]. Deixe vazio em ausência.'),
        diretriz: z.string().describe('Código da diretriz contrariada, como "CT-01". Precisa ser uma diretriz que você recebeu.'),
        explicacao: z.string().describe('O que o contrato prevê e o que a diretriz exige, em uma ou duas frases, com os números.'),
        sugestao: z.string().describe('Redação que o advogado pode propor à outra parte.'),
      }),
    },
  );
}
