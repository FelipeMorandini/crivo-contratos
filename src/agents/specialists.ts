import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontMatter } from '../domain/frontmatter.js';
import type { Manual, Specialist } from '../domain/types.js';

export class SpecialistError extends Error {
  constructor(readonly issues: string[]) {
    super(`Especialistas inválidos:\n${issues.map((issue) => `- ${issue}`).join('\n')}`);
    this.name = 'SpecialistError';
  }
}

const REQUIRED_FIELDS = ['id', 'nome', 'area', 'descricao'] as const;
const IDENTIFIER = /^[a-z][a-z0-9_]*$/;
/** Nome de quem responde às consultas quando nenhum especialista é escolhido. */
const RESERVED_ID = 'geral';
const MIN_DESCRIPTION = 30;
const MIN_INSTRUCTIONS = 40;

function parseSpecialist(file: string, content: string): Specialist | string[] {
  const front = parseFrontMatter(content);
  if (!front) return [`${file}: falta o cabeçalho entre linhas "---" no começo do arquivo`];

  const issues: string[] = [];
  for (const field of REQUIRED_FIELDS) {
    if (!front.fields[field]) issues.push(`${file}: cabeçalho sem o campo "${field}"`);
  }
  if (issues.length > 0) return issues;

  const id = front.fields.id ?? '';
  const area = front.fields.area ?? '';
  const description = front.fields.descricao ?? '';
  const instructions = front.body.trim();
  if (!IDENTIFIER.test(id)) issues.push(`${file}: "id" precisa ser uma palavra em minúsculas, sem acento nem espaço`);
  else if (id === RESERVED_ID) issues.push(`${file}: o id "${RESERVED_ID}" é reservado para o generalista das consultas`);
  else if (file !== `${id}.md`) issues.push(`${file}: o arquivo precisa se chamar ${id}.md, como o "id"`);
  if (!IDENTIFIER.test(area)) issues.push(`${file}: "area" precisa ser uma palavra em minúsculas, sem acento nem espaço`);
  if (description.length < MIN_DESCRIPTION) issues.push(`${file}: descrição com ${description.length} caracteres; o mínimo é ${MIN_DESCRIPTION} (a triagem decide por ela)`);
  if (instructions.length < MIN_INSTRUCTIONS) issues.push(`${file}: instruções com ${instructions.length} caracteres; o mínimo é ${MIN_INSTRUCTIONS}`);
  if (issues.length > 0) return issues;

  return { id, name: front.fields.nome ?? '', area, description, instructions };
}

/** Monta a lista de especialistas a partir do conteúdo dos arquivos. Lança com todos os problemas. */
export function buildSpecialists(files: { file: string; content: string }[]): Specialist[] {
  const issues: string[] = [];
  const specialists: Specialist[] = [];
  const seen = new Set<string>();
  for (const { file, content } of files) {
    const parsed = parseSpecialist(file, content);
    if (Array.isArray(parsed)) {
      issues.push(...parsed);
      continue;
    }
    if (seen.has(parsed.id)) {
      issues.push(`${file}: identificador "${parsed.id}" repetido`);
      continue;
    }
    seen.add(parsed.id);
    specialists.push(parsed);
  }
  if (files.length === 0) issues.push('nenhum especialista encontrado');
  if (issues.length > 0) throw new SpecialistError(issues);
  return specialists;
}

export function loadSpecialists(dir: string): Specialist[] {
  let names: string[];
  try {
    names = readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
  } catch {
    throw new SpecialistError([`pasta de especialistas não encontrada: ${dir}`]);
  }
  return buildSpecialists(names.map((name) => ({ file: name, content: readFileSync(join(dir, name), 'utf8') })));
}

/** Desencontros entre o manual e os especialistas: área sem quem a revise, especialista sem o que consultar. */
export function unmatchedAreas(manual: Manual, specialists: Specialist[]): string[] {
  const manualAreas = [...new Set(manual.guidelines.map((guideline) => guideline.area))].sort();
  const covered = new Set(specialists.map((specialist) => specialist.area));
  const problems = manualAreas.filter((area) => !covered.has(area)).map((area) => `a área "${area}" do manual não tem especialista`);
  for (const specialist of specialists) {
    if (!manualAreas.includes(specialist.area)) {
      problems.push(`o especialista "${specialist.id}" é da área "${specialist.area}", que não tem diretriz no manual`);
    }
  }
  return problems;
}
