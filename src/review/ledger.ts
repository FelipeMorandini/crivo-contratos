import type { EvidenceLedger, SubmitResult } from '../agents/tools.js';
import type { Clause, Guideline, ProposedFinding } from '../domain/types.js';
import { verifyFinding } from './verify.js';

export interface Rejection {
  proposal: ProposedFinding;
  reason: string;
}

/**
 * O que um especialista recebeu e o que registrou em uma revisão. Todo achado passa por
 * verifyFinding aqui; não há outro caminho para a lista de aceitos.
 */
export class ReviewLedger implements EvidenceLedger {
  readonly delivered = new Map<string, Guideline>();
  readonly accepted: ProposedFinding[] = [];
  readonly rejected: Rejection[] = [];

  constructor(private readonly clauses: Clause[]) {}

  deliver(guidelines: Guideline[]): void {
    for (const guideline of guidelines) this.delivered.set(guideline.code, guideline);
  }

  submit(proposal: ProposedFinding): SubmitResult {
    const verdict = verifyFinding(proposal, this.clauses, this.delivered);
    if (!verdict.ok) {
      this.rejected.push({ proposal, reason: verdict.reason });
      return { accepted: false, reason: verdict.reason };
    }
    const { finding } = verdict;
    const repeated = this.accepted.some((item) => item.kind === finding.kind && item.clause === finding.clause && item.guideline === finding.guideline);
    if (repeated) return { accepted: false, duplicate: true, reason: 'esse par de cláusula e diretriz já está registrado. Siga para o próximo ponto.' };
    this.accepted.push(finding);
    return { accepted: true, total: this.accepted.length };
  }
}
