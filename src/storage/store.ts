import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DECISIONS, type Clause, type Decision, type Finding, type Guideline, type Party, type ReviewStatus, type Severity, type Usage } from '../domain/types.js';
import type { TraceEvent, TraceSink } from '../observability/trace.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  party TEXT NOT NULL,
  text TEXT NOT NULL,
  clauses TEXT NOT NULL,
  status TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  failures TEXT NOT NULL DEFAULT '[]',
  assignments TEXT NOT NULL DEFAULT '{}',
  triage_fallback INTEGER NOT NULL DEFAULT 0,
  rejected INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  model_calls INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES reviews(id),
  position INTEGER NOT NULL,
  specialist TEXT NOT NULL,
  kind TEXT NOT NULL,
  clause TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  guideline TEXT NOT NULL,
  guideline_title TEXT NOT NULL,
  guideline_text TEXT NOT NULL,
  severity TEXT NOT NULL,
  explanation TEXT NOT NULL,
  suggestion TEXT NOT NULL,
  decision TEXT NOT NULL DEFAULT 'pendente',
  note TEXT NOT NULL DEFAULT '',
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS findings_by_review ON findings(review_id, position);
CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  grounded INTEGER NOT NULL,
  specialist TEXT NOT NULL,
  citations TEXT NOT NULL,
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trace_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  agent TEXT NOT NULL,
  name TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cache_read_tokens INTEGER NOT NULL,
  cache_write_tokens INTEGER NOT NULL,
  cost_usd REAL NOT NULL,
  detail TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS trace_by_run ON trace_events(run_id, id);
`;

export interface ReviewRecord {
  id: string;
  name: string;
  party: Party;
  text: string;
  clauses: Clause[];
  status: ReviewStatus;
  summary: string;
  failures: { specialist: string; message: string }[];
  assignments: Record<string, string[]>;
  triageFallback: boolean;
  rejected: number;
  error: string;
  usage: Usage;
  costUsd: number;
  modelCalls: number;
  createdAt: string;
  finishedAt: string | null;
  findings: Finding[];
}

export interface ReviewSummary {
  id: string;
  name: string;
  party: Party;
  status: ReviewStatus;
  createdAt: string;
  costUsd: number;
  findings: Record<Severity, number>;
  pending: number;
}

export interface ReviewCompletion {
  status: Exclude<ReviewStatus, 'em_andamento'>;
  summary: string;
  failures: { specialist: string; message: string }[];
  assignments: Record<string, string[]>;
  triageFallback: boolean;
  rejected: number;
  findings: Finding[];
  usage: Usage;
  costUsd: number;
  modelCalls: number;
}

export interface QuestionRecord {
  id: string;
  question: string;
  answer: string;
  grounded: boolean;
  specialist: string;
  citations: Pick<Guideline, 'code' | 'title' | 'text'>[];
  costUsd: number;
  createdAt: string;
}

type Row = Record<string, unknown>;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const number = (value: unknown): number => (typeof value === 'number' ? value : Number(value ?? 0));
const json = <T>(value: unknown, fallback: T): T => {
  try {
    return JSON.parse(text(value)) as T;
  } catch {
    return fallback;
  }
};

function toFinding(row: Row): Finding {
  return {
    id: text(row.id),
    specialist: text(row.specialist),
    kind: text(row.kind) as Finding['kind'],
    clause: text(row.clause),
    excerpt: text(row.excerpt),
    guideline: text(row.guideline),
    guidelineTitle: text(row.guideline_title),
    guidelineText: text(row.guideline_text),
    severity: text(row.severity) as Severity,
    explanation: text(row.explanation),
    suggestion: text(row.suggestion),
    decision: text(row.decision) as Decision,
    note: text(row.note),
  };
}

/** Persistência em SQLite: revisões, achados com decisão, consultas e rastro. */
export class Store {
  private readonly db: DatabaseSync;

  /** `path` é um arquivo, ou ":memory:" para um banco que some com o processo. */
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
  }

  /** Revisões que ficaram "em andamento" de uma execução anterior não vão terminar: marca como falhas. */
  recoverInterrupted(now: string): number {
    const result = this.db
      .prepare("UPDATE reviews SET status = 'falhou', error = 'A revisão foi interrompida antes de terminar.', finished_at = ? WHERE status = 'em_andamento'")
      .run(now);
    return Number(result.changes);
  }

  createReview(review: { id: string; name: string; party: Party; text: string; clauses: Clause[]; createdAt: string }): void {
    this.db
      .prepare("INSERT INTO reviews (id, name, party, text, clauses, status, created_at) VALUES (?, ?, ?, ?, ?, 'em_andamento', ?)")
      .run(review.id, review.name, review.party, review.text, JSON.stringify(review.clauses), review.createdAt);
  }

  completeReview(id: string, completion: ReviewCompletion, finishedAt: string): void {
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `UPDATE reviews SET status = ?, summary = ?, failures = ?, assignments = ?, triage_fallback = ?, rejected = ?,
             input_tokens = ?, output_tokens = ?, cache_read_tokens = ?, cache_write_tokens = ?, cost_usd = ?, model_calls = ?, finished_at = ?
           WHERE id = ?`,
        )
        .run(
          completion.status,
          completion.summary,
          JSON.stringify(completion.failures),
          JSON.stringify(completion.assignments),
          completion.triageFallback ? 1 : 0,
          completion.rejected,
          completion.usage.inputTokens,
          completion.usage.outputTokens,
          completion.usage.cacheReadTokens,
          completion.usage.cacheWriteTokens,
          completion.costUsd,
          completion.modelCalls,
          finishedAt,
          id,
        );
      const insert = this.db.prepare(
        `INSERT INTO findings (id, review_id, position, specialist, kind, clause, excerpt, guideline, guideline_title, guideline_text, severity, explanation, suggestion)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      completion.findings.forEach((finding, position) => {
        insert.run(finding.id, id, position, finding.specialist, finding.kind, finding.clause, finding.excerpt, finding.guideline, finding.guidelineTitle, finding.guidelineText, finding.severity, finding.explanation, finding.suggestion);
      });
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  failReview(id: string, message: string, finishedAt: string): void {
    this.db.prepare("UPDATE reviews SET status = 'falhou', error = ?, finished_at = ? WHERE id = ?").run(message, finishedAt, id);
  }

  getReview(id: string): ReviewRecord | null {
    const row = this.db.prepare('SELECT * FROM reviews WHERE id = ?').get(id) as Row | undefined;
    if (!row) return null;
    const findings = (this.db.prepare('SELECT * FROM findings WHERE review_id = ? ORDER BY position').all(id) as Row[]).map(toFinding);
    return {
      id: text(row.id),
      name: text(row.name),
      party: text(row.party) as Party,
      text: text(row.text),
      clauses: json<Clause[]>(row.clauses, []),
      status: text(row.status) as ReviewStatus,
      summary: text(row.summary),
      failures: json(row.failures, []),
      assignments: json(row.assignments, {}),
      triageFallback: number(row.triage_fallback) === 1,
      rejected: number(row.rejected),
      error: text(row.error),
      usage: { inputTokens: number(row.input_tokens), outputTokens: number(row.output_tokens), cacheReadTokens: number(row.cache_read_tokens), cacheWriteTokens: number(row.cache_write_tokens) },
      costUsd: number(row.cost_usd),
      modelCalls: number(row.model_calls),
      createdAt: text(row.created_at),
      finishedAt: row.finished_at === null ? null : text(row.finished_at),
      findings,
    };
  }

  listReviews(): ReviewSummary[] {
    const rows = this.db
      .prepare(
        `SELECT r.id, r.name, r.party, r.status, r.created_at, r.cost_usd,
           COALESCE(SUM(f.severity = 'alta'), 0) AS alta, COALESCE(SUM(f.severity = 'media'), 0) AS media, COALESCE(SUM(f.severity = 'baixa'), 0) AS baixa,
           COALESCE(SUM(f.decision = 'pendente'), 0) AS pending
         FROM reviews r LEFT JOIN findings f ON f.review_id = r.id
         GROUP BY r.id ORDER BY r.created_at DESC, r.rowid DESC`,
      )
      .all() as Row[];
    return rows.map((row) => ({
      id: text(row.id),
      name: text(row.name),
      party: text(row.party) as Party,
      status: text(row.status) as ReviewStatus,
      createdAt: text(row.created_at),
      costUsd: number(row.cost_usd),
      findings: { alta: number(row.alta), media: number(row.media), baixa: number(row.baixa) },
      pending: number(row.pending),
    }));
  }

  /** Grava a decisão do advogado sobre um achado (RF-015). Devolve o achado atualizado, ou null se não existe. */
  decide(reviewId: string, findingId: string, decision: Decision, note: string, decidedAt: string): Finding | null {
    if (!DECISIONS.includes(decision)) throw new Error(`decisão inválida: ${decision}`);
    const result = this.db
      .prepare('UPDATE findings SET decision = ?, note = ?, decided_at = ? WHERE id = ? AND review_id = ?')
      .run(decision, note, decision === 'pendente' ? null : decidedAt, findingId, reviewId);
    if (Number(result.changes) === 0) return null;
    return toFinding(this.db.prepare('SELECT * FROM findings WHERE id = ?').get(findingId) as Row);
  }

  saveQuestion(record: QuestionRecord): void {
    this.db
      .prepare('INSERT INTO questions (id, question, answer, grounded, specialist, citations, cost_usd, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(record.id, record.question, record.answer, record.grounded ? 1 : 0, record.specialist, JSON.stringify(record.citations), record.costUsd, record.createdAt);
  }

  listQuestions(limit = 30): QuestionRecord[] {
    const rows = this.db.prepare('SELECT * FROM questions ORDER BY created_at DESC, rowid DESC LIMIT ?').all(limit) as Row[];
    return rows.map((row) => ({
      id: text(row.id),
      question: text(row.question),
      answer: text(row.answer),
      grounded: number(row.grounded) === 1,
      specialist: text(row.specialist),
      citations: json(row.citations, []),
      costUsd: number(row.cost_usd),
      createdAt: text(row.created_at),
    }));
  }

  /** Destino de rastro que grava cada evento ligado a uma execução (revisão ou consulta). */
  traceSink(runId: string): TraceSink {
    const insert = this.db.prepare(
      `INSERT INTO trace_events (run_id, at, kind, agent, name, duration_ms, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd, detail)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    return {
      record: (item) => {
        insert.run(runId, item.at, item.kind, item.agent, item.name, Math.round(item.durationMs), item.usage.inputTokens, item.usage.outputTokens, item.usage.cacheReadTokens, item.usage.cacheWriteTokens, item.costUsd, JSON.stringify(item.detail));
      },
    };
  }

  getTrace(runId: string): TraceEvent[] {
    const rows = this.db.prepare('SELECT * FROM trace_events WHERE run_id = ? ORDER BY id').all(runId) as Row[];
    return rows.map((row) => ({
      at: text(row.at),
      kind: text(row.kind) as TraceEvent['kind'],
      agent: text(row.agent),
      name: text(row.name),
      durationMs: number(row.duration_ms),
      usage: { inputTokens: number(row.input_tokens), outputTokens: number(row.output_tokens), cacheReadTokens: number(row.cache_read_tokens), cacheWriteTokens: number(row.cache_write_tokens) },
      costUsd: number(row.cost_usd),
      detail: json(row.detail, {}),
    }));
  }

  close(): void {
    this.db.close();
  }
}
