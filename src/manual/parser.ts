import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontMatter } from '../domain/frontmatter.js';
import { fold } from '../domain/text.js';
import type { Guideline, Manual, ManualDocument, Severity } from '../domain/types.js';

export interface ManualIssue {
  file: string;
  /** Código da diretriz, ou o título dela quando o problema é justamente a falta do código. */
  guideline?: string;
  problem: string;
}

export class ManualError extends Error {
  constructor(readonly issues: ManualIssue[]) {
    super(`Manual inválido:\n${issues.map((issue) => `- ${issue.file}${issue.guideline ? ` (${issue.guideline})` : ''}: ${issue.problem}`).join('\n')}`);
    this.name = 'ManualError';
  }
}

const MIN_TEXT = 80;
const HEADING = /^([A-Z]{2}-\d{2})\s*[·:—–-]\s*(.+)$/;
const ATTRIBUTE = /^-?\s*\*{0,2}([A-Za-zÀ-ú]+)\*{0,2}\s*:\s*(.+?)\s*$/;
const SEVERITY_BY_LABEL: Record<string, Severity> = { alta: 'alta', media: 'media', baixa: 'baixa' };
const REQUIRED_FIELDS = ['area', 'titulo', 'versao', 'vigencia'] as const;

/** Lê um arquivo do manual. Não lança: devolve o que conseguiu ler e a lista de problemas. */
export function parseManualFile(file: string, content: string): { document: ManualDocument | null; issues: ManualIssue[] } {
  const issues: ManualIssue[] = [];
  const front = parseFrontMatter(content);
  if (!front) return { document: null, issues: [{ file, problem: 'falta o cabeçalho entre linhas "---" no começo do arquivo' }] };

  for (const field of REQUIRED_FIELDS) {
    if (!front.fields[field]) issues.push({ file, problem: `cabeçalho sem o campo "${field}"` });
  }
  const area = front.fields.area ?? '';
  if (area && !/^[a-z][a-z0-9_]*$/.test(area)) issues.push({ file, problem: '"area" precisa ser uma palavra em minúsculas, sem acento nem espaço' });
  const version = Number(front.fields.versao);
  if (front.fields.versao && (!Number.isInteger(version) || version < 1)) issues.push({ file, problem: '"versao" precisa ser um número inteiro a partir de 1' });
  const effective = front.fields.vigencia ?? '';
  if (effective && (!/^\d{4}-\d{2}-\d{2}$/.test(effective) || Number.isNaN(Date.parse(effective)))) {
    issues.push({ file, problem: '"vigencia" precisa ser uma data no formato AAAA-MM-DD' });
  }
  if (issues.length > 0) return { document: null, issues };

  // "##CT-02" sem espaço não abre seção: sem este aviso a diretriz sumiria dentro da anterior.
  for (const line of front.body.split(/\r?\n/)) {
    if (/^##[^#\s]/.test(line)) issues.push({ file, problem: `a linha "${line.trim()}" precisa de um espaço depois de "##"` });
  }

  const title = front.fields.titulo ?? '';
  const guidelines: Guideline[] = [];
  for (const section of splitSections(front.body)) {
    const parsed = parseGuideline(section);
    if ('problems' in parsed) {
      for (const problem of parsed.problems) issues.push({ file, guideline: parsed.label, problem });
    } else {
      guidelines.push({ ...parsed.guideline, area, document: title, version });
    }
  }
  if (guidelines.length === 0 && issues.length === 0) issues.push({ file, problem: 'nenhuma diretriz encontrada (seções "## CÓDIGO · Título")' });

  return { document: { file, area, title, version, effective, guidelines }, issues };
}

interface Section {
  heading: string;
  lines: string[];
}

/** Cada "## " abre uma diretriz. O que vem antes da primeira é apresentação e fica de fora. */
function splitSections(body: string): Section[] {
  const sections: Section[] = [];
  for (const line of body.split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) sections.push({ heading: heading[1] ?? '', lines: [] });
    else sections.at(-1)?.lines.push(line);
  }
  return sections;
}

type ParsedGuideline =
  | { guideline: Pick<Guideline, 'code' | 'title' | 'text' | 'severity' | 'mandatory'> }
  | { label: string; problems: string[] };

function parseGuideline(section: Section): ParsedGuideline {
  const heading = HEADING.exec(section.heading);
  if (!heading) return { label: section.heading, problems: ['o título precisa começar com o código, como "CT-01 · Título"'] };
  const code = heading[1] ?? '';
  const title = (heading[2] ?? '').trim();

  // Os atributos são as primeiras linhas "- Nome: valor" da seção; o texto é o que vem depois.
  const attributes: Record<string, string> = {};
  let index = 0;
  for (; index < section.lines.length; index += 1) {
    const line = section.lines[index] ?? '';
    if (!line.trim()) continue;
    const attribute = ATTRIBUTE.exec(line.trim());
    const key = attribute ? fold(attribute[1] ?? '') : '';
    if (key !== 'severidade' && key !== 'obrigatoria') break;
    attributes[key] = (attribute?.[2] ?? '').trim();
  }
  const text = section.lines.slice(index).join('\n').trim();

  const problems: string[] = [];
  let severity: Severity | undefined;
  if (attributes.severidade === undefined) problems.push('falta a linha "- Severidade: alta, média ou baixa"');
  else {
    severity = SEVERITY_BY_LABEL[fold(attributes.severidade)];
    if (!severity) problems.push(`severidade "${attributes.severidade}" não existe; use alta, média ou baixa`);
  }

  let mandatory: boolean | undefined;
  if (attributes.obrigatoria === undefined) problems.push('falta a linha "- Obrigatória: sim ou não"');
  else {
    const value = fold(attributes.obrigatoria);
    if (value === 'sim') mandatory = true;
    else if (value === 'nao') mandatory = false;
    else problems.push(`obrigatória "${attributes.obrigatoria}" não existe; use sim ou não`);
  }

  if (text.length < MIN_TEXT) problems.push(`texto com ${text.length} caracteres; o mínimo é ${MIN_TEXT}`);
  if (!title) problems.push('falta o título depois do código');

  if (problems.length > 0 || severity === undefined || mandatory === undefined) return { label: code, problems };
  return { guideline: { code, title, text, severity, mandatory } };
}

/** Junta os arquivos em um manual e confere o que só se vê olhando todos: códigos e prefixos. */
export function buildManual(files: { file: string; content: string }[]): Manual {
  const issues: ManualIssue[] = [];
  const documents: ManualDocument[] = [];
  const fileByCode = new Map<string, string>();
  const areaByPrefix = new Map<string, string>();

  for (const { file, content } of files) {
    const parsed = parseManualFile(file, content);
    issues.push(...parsed.issues);
    if (!parsed.document) continue;

    const kept: Guideline[] = [];
    for (const guideline of parsed.document.guidelines) {
      const previous = fileByCode.get(guideline.code);
      if (previous) {
        issues.push({ file, guideline: guideline.code, problem: `código repetido (já usado em ${previous})` });
        continue;
      }
      const prefix = guideline.code.slice(0, 2);
      const owner = areaByPrefix.get(prefix);
      if (owner && owner !== guideline.area) {
        issues.push({ file, guideline: guideline.code, problem: `o prefixo "${prefix}" já é da área "${owner}"; cada área usa um prefixo próprio` });
        continue;
      }
      fileByCode.set(guideline.code, file);
      areaByPrefix.set(prefix, guideline.area);
      kept.push(guideline);
    }
    documents.push({ ...parsed.document, guidelines: kept });
  }

  if (files.length === 0) issues.push({ file: '(manual)', problem: 'nenhum arquivo .md encontrado' });
  if (issues.length > 0) throw new ManualError(issues);
  return { documents, guidelines: documents.flatMap((document) => document.guidelines) };
}

/** Lê todos os .md de uma pasta, em ordem alfabética. Lança ManualError com todos os problemas. */
export function loadManual(dir: string): Manual {
  let names: string[];
  try {
    names = readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
  } catch {
    throw new ManualError([{ file: dir, problem: 'pasta do manual não encontrada' }]);
  }
  return buildManual(names.map((name) => ({ file: name, content: readFileSync(join(dir, name), 'utf8') })));
}
