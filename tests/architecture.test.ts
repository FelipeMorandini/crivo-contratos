/**
 * Testes da estrutura: o que o plano e a constituição dizem sobre a organização do código
 * é conferido lendo os arquivos, para que a regra não dependa de alguém lembrar dela.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { readRequirements, readTests } from '../src/cli/traceability.js';

function files(dir: string, extension: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path, extension);
    return path.endsWith(extension) ? [path] : [];
  });
}

const sources = files('src', '.ts').map((path) => ({ path: relative('src', path), content: readFileSync(path, 'utf8') }));
const moduleOf = (path: string) => (path.includes('/') ? (path.split('/')[0] ?? '') : 'raiz');
const imports = (content: string) => [...content.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');

/** Dependências permitidas entre módulos, como no plano técnico. */
const ALLOWED: Record<string, string[]> = {
  domain: [],
  manual: ['domain'],
  contracts: ['domain'],
  knowledge: ['domain'],
  observability: ['domain'],
  storage: ['domain'],
  agents: ['domain', 'knowledge'],
  review: ['domain', 'agents', 'knowledge', 'observability'],
  consult: ['domain', 'agents', 'knowledge', 'observability'],
  evaluation: ['domain', 'review'],
  api: ['domain', 'manual', 'contracts', 'knowledge', 'observability', 'storage', 'agents', 'review', 'consult'],
  cli: ['domain', 'manual', 'contracts', 'knowledge', 'observability', 'storage', 'agents', 'review', 'consult', 'evaluation', 'api', 'raiz'],
  raiz: [],
};

/** Pacotes externos que só um conjunto de módulos pode usar: trocar a tecnologia mexe só neles. */
const EXCLUSIVE: { packages: RegExp; only: string[]; why: string }[] = [
  { packages: /^(weaviate-client|@langchain\/weaviate)$/, only: ['knowledge'], why: 'o banco vetorial fica atrás de GuidelineSearch' },
  { packages: /^@huggingface\//, only: ['knowledge'], why: 'o modelo de vetores fica atrás de Embeddings' },
  { packages: /^@langchain\/anthropic$/, only: ['agents'], why: 'o provedor do modelo fica em agents/model' },
  { packages: /^(langchain|@langchain\/core.*)$/, only: ['agents', 'knowledge', 'observability'], why: 'LangChain só onde há agente, busca ou rastro' },
  { packages: /^node:sqlite$/, only: ['storage'], why: 'o banco fica atrás do Store' },
  { packages: /^(fastify|@fastify\/.+)$/, only: ['api'], why: 'HTTP só na camada de API' },
  { packages: /^prom-client$/, only: ['observability'], why: 'métricas em um lugar só' },
  { packages: /^(mammoth|unpdf)$/, only: ['contracts'], why: 'extração de arquivo só em contracts' },
];

describe('arquitetura', () => {
  it('os módulos só dependem do que o plano permite', () => {
    const violations: string[] = [];
    for (const { path, content } of sources) {
      const from = moduleOf(path);
      for (const specifier of imports(content).filter((item) => item.startsWith('.'))) {
        const target = moduleOf(relative('src', join('src', path, '..', specifier)));
        if (target !== from && !(ALLOWED[from] ?? []).includes(target)) violations.push(`${path} importa de ${target} (${specifier})`);
      }
    }
    assert.deepEqual(violations, []);
  });

  it('todo módulo de src/ está no mapa de dependências', () => {
    const modules = [...new Set(sources.map(({ path }) => moduleOf(path)))].sort();
    assert.deepEqual(modules, Object.keys(ALLOWED).sort());
  });

  it('cada tecnologia externa fica confinada ao módulo que a esconde', () => {
    const violations: string[] = [];
    for (const { path, content } of sources) {
      for (const specifier of imports(content).filter((item) => !item.startsWith('.'))) {
        for (const rule of EXCLUSIVE) {
          if (rule.packages.test(specifier) && !rule.only.includes(moduleOf(path))) violations.push(`${path} importa ${specifier}: ${rule.why}`);
        }
      }
    }
    assert.deepEqual(violations, []);
  });

  it('o domínio é puro: não lê arquivo, não acessa rede nem relógio', () => {
    for (const { path, content } of sources.filter((item) => moduleOf(item.path) === 'domain')) {
      assert.deepEqual(imports(content).filter((item) => !item.startsWith('./')), [], `${path} importa algo de fora do domínio`);
      assert.ok(!/Date\.now|new Date\(|process\.|fetch\(/.test(content), `${path} depende do ambiente`);
    }
  });

  it('só o registro de evidências chama a conferência, e só ele alimenta a lista de achados aceitos (princípio 1)', () => {
    const callers = sources.filter(({ path, content }) => path !== 'review/verify.ts' && /\bverifyFinding\(/.test(content)).map(({ path }) => path);
    // A avaliação confere de novo, de fora do pipeline (CS-2). Dentro dele, só o registro de evidências.
    assert.deepEqual(callers.sort(), ['evaluation/score.ts', 'review/ledger.ts']);
    const ledger = sources.find(({ path }) => path === 'review/ledger.ts')?.content ?? '';
    assert.equal(ledger.match(/this\.accepted\.push\(/g)?.length, 1, 'um único ponto acrescenta achados aceitos');
    assert.ok(ledger.indexOf('verifyFinding(') < ledger.indexOf('this.accepted.push('), 'a conferência vem antes do aceite');
    const pipeline = sources.find(({ path }) => path === 'review/pipeline.ts')?.content ?? '';
    assert.ok(pipeline.includes('ledger.accepted') && !/accepted\.push\(/.test(pipeline), 'o pipeline só lê os aceitos do ledger');
  });

  it('RF-011: nenhuma ferramenta nem esquema de saída do modelo tem campo de severidade', () => {
    for (const { path, content } of sources.filter((item) => moduleOf(item.path) === 'agents')) {
      assert.ok(!/severidade\s*:\s*z\.|severity\s*:\s*z\./.test(content), `${path} pede severidade ao modelo`);
    }
  });

  it('RF-023: nenhum log do serviço recebe texto de contrato, trecho ou nota', () => {
    for (const { path, content } of sources.filter((item) => ['api', 'cli'].includes(moduleOf(item.path)))) {
      for (const call of content.matchAll(/\.log\.(?:info|warn|error)\(\{([^}]*)\}/g)) {
        assert.ok(!/\b(text|excerpt|note|question|answer|clauses:\s*clauses\b|explanation|suggestion)\b\s*[,:}]/.test(`${call[1]},`), `${path}: log com campo de conteúdo: ${call[1]}`);
      }
    }
  });

  it('a interface não monta HTML com texto vindo do servidor', () => {
    for (const path of files('web', '.js')) {
      const content = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(content), `${path} usa HTML a partir de texto`);
    }
  });
});

describe('rastreabilidade', () => {
  const requirements = readRequirements(readFileSync('specs/001-revisao-de-contratos/spec.md', 'utf8'));
  const tests = ['tests', 'tests/integration'].flatMap((dir) =>
    readdirSync(dir).filter((name) => name.endsWith('.test.ts')).flatMap((name) => readTests(join(dir, name), readFileSync(join(dir, name), 'utf8'))),
  );

  it('todo requisito funcional da especificação tem ao menos um teste que o cita', () => {
    assert.equal(requirements.length, 25);
    const uncovered = requirements.filter((requirement) => !tests.some((test) => test.ids.includes(requirement.id))).map((requirement) => requirement.id);
    assert.deepEqual(uncovered, []);
  });

  it('nenhum teste cita requisito que não existe', () => {
    const known = new Set(requirements.map((requirement) => requirement.id));
    assert.deepEqual([...new Set(tests.flatMap((test) => test.ids))].filter((id) => !known.has(id)), []);
  });

  it('todo requisito aparece em ao menos uma tarefa', () => {
    const tasks = readFileSync('specs/001-revisao-de-contratos/tarefas.md', 'utf8');
    assert.deepEqual(requirements.map((requirement) => requirement.id).filter((id) => !tasks.includes(id)), []);
  });
});
