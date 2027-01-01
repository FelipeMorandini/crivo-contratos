/**
 * Rastreabilidade requisito → teste (princípio 9 da constituição).
 * Lê os requisitos funcionais da especificação e os nomes dos testes, escreve
 * docs/rastreabilidade.md e termina com erro se algum requisito não tiver teste que o cite.
 *
 *   npm run rastreabilidade
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SPEC = 'specs/001-revisao-de-contratos/spec.md';
const TEST_DIRS = ['tests', 'tests/integration'];
const OUTPUT = 'docs/rastreabilidade.md';

interface Requirement {
  id: string;
  text: string;
}

interface TestCase {
  file: string;
  title: string;
  ids: string[];
}

/** Requisitos no formato "- **RF-001** texto", com as linhas de continuação. */
export function readRequirements(spec: string): Requirement[] {
  const requirements: Requirement[] = [];
  const lines = spec.split('\n');
  lines.forEach((line, index) => {
    const match = /^- \*\*(RF-\d{3})\*\* (.+)$/.exec(line);
    if (!match) return;
    let text = match[2] ?? '';
    for (let next = index + 1; /^ {2}\S/.test(lines[next] ?? ''); next += 1) text += ` ${(lines[next] ?? '').trim()}`;
    requirements.push({ id: match[1] ?? '', text });
  });
  return requirements;
}

/** Testes declarados com it('RF-010, RF-011: ...'). Só o título conta, não o corpo. */
export function readTests(file: string, source: string): TestCase[] {
  const cases: TestCase[] = [];
  for (const match of source.matchAll(/\bit\(\s*(['"`])((?:\\.|(?!\1).)+)\1/g)) {
    const title = (match[2] ?? '').replace(/\\(['"`])/g, '$1');
    const prefix = title.split(':')[0] ?? '';
    const ids = prefix.match(/RF-\d{3}/g) ?? [];
    if (ids.length > 0) cases.push({ file, title, ids });
  }
  return cases;
}

function firstSentence(text: string): string {
  const end = text.search(/\.(\s|$)/);
  const sentence = end === -1 ? text : text.slice(0, end + 1);
  return sentence.length > 150 ? `${sentence.slice(0, 147)}...` : sentence;
}

function main(): number {
  const requirements = readRequirements(readFileSync(SPEC, 'utf8'));
  const tests = TEST_DIRS.flatMap((dir) =>
    readdirSync(dir)
      .filter((name) => name.endsWith('.test.ts'))
      .sort()
      .flatMap((name) => readTests(join(dir, name), readFileSync(join(dir, name), 'utf8'))),
  );

  const known = new Set(requirements.map((requirement) => requirement.id));
  const unknown = [...new Set(tests.flatMap((test) => test.ids))].filter((id) => !known.has(id)).sort();
  const uncovered = requirements.filter((requirement) => !tests.some((test) => test.ids.includes(requirement.id)));

  const rows = requirements.map((requirement) => {
    const covering = tests.filter((test) => test.ids.includes(requirement.id));
    const files = [...new Set(covering.map((test) => test.file.replace(/^tests\//, '')))];
    return `| ${requirement.id} | ${firstSentence(requirement.text)} | ${covering.length} | ${files.join(', ') || '**nenhum**'} |`;
  });
  const details = requirements.flatMap((requirement) => {
    const covering = tests.filter((test) => test.ids.includes(requirement.id));
    return [`### ${requirement.id}`, '', ...(covering.length > 0 ? covering.map((test) => `- \`${test.file}\`: ${test.title}`) : ['- nenhum teste cita este requisito']), ''];
  });

  const report = [
    '# Rastreabilidade: requisito → teste',
    '',
    `Gerado por \`npm run rastreabilidade\` a partir de \`${SPEC}\` e dos nomes dos testes. Um teste cobre um requisito quando o nome dele começa citando o número, como \`RF-010: ...\`.`,
    '',
    `${requirements.length} requisitos funcionais, ${requirements.length - uncovered.length} com teste, ${tests.length} testes ligados a requisitos.`,
    '',
    'Os testes em `integration/` precisam do Weaviate no ar (`npm run test:integracao`); os demais rodam sem rede (`npm test`).',
    '',
    '| Requisito | O que exige | Testes | Arquivos |',
    '| --- | --- | --- | --- |',
    ...rows,
    '',
    '## Testes por requisito',
    '',
    ...details,
  ].join('\n');

  mkdirSync('docs', { recursive: true });
  writeFileSync(OUTPUT, `${report.trimEnd()}\n`);
  console.log(`${requirements.length} requisitos, ${requirements.length - uncovered.length} com teste. Relatório em ${OUTPUT}.`);
  for (const id of unknown) console.error(`Teste cita ${id}, que não existe na especificação.`);
  for (const requirement of uncovered) console.error(`Sem teste: ${requirement.id} ${firstSentence(requirement.text)}`);
  return uncovered.length > 0 || unknown.length > 0 ? 1 : 0;
}

// Só executa quando chamado como script; os testes importam as funções acima.
if (process.argv[1]?.endsWith('traceability.ts') || process.argv[1]?.endsWith('traceability.js')) process.exitCode = main();
