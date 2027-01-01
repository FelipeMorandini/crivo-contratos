import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildSpecialists, loadSpecialists, SpecialistError, unmatchedAreas } from '../src/agents/specialists.js';
import { loadManual } from '../src/manual/parser.js';

const file = (id: string, overrides: Record<string, string> = {}, body = 'Você revisa as cláusulas de preço e de tributos, com atenção ao que muda conforme a parte.') => {
  const fields = { id, nome: `Especialista ${id}`, area: id, descricao: 'Cláusulas de preço, tributos, retenções, faturamento e encargos por atraso.', ...overrides };
  return { file: `${id}.md`, content: `---\n${Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join('\n')}\n---\n\n${body}\n` };
};

function issuesOf(files: { file: string; content: string }[]): string[] {
  try {
    buildSpecialists(files);
    return [];
  } catch (error) {
    assert.ok(error instanceof SpecialistError);
    return error.issues;
  }
}

describe('definição dos especialistas', () => {
  it('RF-021: lê identificador, nome, área, descrição e instruções de cada arquivo', () => {
    const [specialist] = buildSpecialists([file('tributaria')]);
    assert.deepEqual(specialist, {
      id: 'tributaria',
      name: 'Especialista tributaria',
      area: 'tributaria',
      description: 'Cláusulas de preço, tributos, retenções, faturamento e encargos por atraso.',
      instructions: 'Você revisa as cláusulas de preço e de tributos, com atenção ao que muda conforme a parte.',
    });
  });

  it('RF-021: arquivo sem cabeçalho, sem campo ou com instruções curtas é recusado, dizendo qual', () => {
    assert.deepEqual(issuesOf([{ file: 'a.md', content: 'Sem cabeçalho.' }]), ['a.md: falta o cabeçalho entre linhas "---" no começo do arquivo']);
    assert.deepEqual(issuesOf([file('a', { descricao: '' })]), ['a.md: cabeçalho sem o campo "descricao"']);
    assert.deepEqual(issuesOf([file('a', {}, 'Revise.')]), ['a.md: instruções com 7 caracteres; o mínimo é 40']);
    assert.deepEqual(issuesOf([file('a', { descricao: 'Tributos.' })]), ['a.md: descrição com 9 caracteres; o mínimo é 30 (a triagem decide por ela)']);
  });

  it('RF-021: identificador inválido, repetido ou diferente do nome do arquivo é recusado', () => {
    assert.deepEqual(issuesOf([file('a', { id: 'Área Fiscal' })]), ['a.md: "id" precisa ser uma palavra em minúsculas, sem acento nem espaço']);
    const renamed = { ...file('a'), file: 'b.md' };
    assert.deepEqual(issuesOf([renamed]), ['b.md: o arquivo precisa se chamar a.md, como o "id"']);
    assert.deepEqual(issuesOf([]), ['nenhum especialista encontrado']);
    assert.deepEqual(issuesOf([file('geral')]), ['geral.md: o id "geral" é reservado para o generalista das consultas']);
  });

  it('RF-021: um especialista novo é só um arquivo a mais', () => {
    const specialists = buildSpecialists([file('tributaria'), file('societario')]);
    assert.deepEqual(specialists.map((s) => s.id), ['tributaria', 'societario']);
  });

  it('RF-021: os especialistas do repositório são válidos e cobrem exatamente as áreas do manual', () => {
    const specialists = loadSpecialists('especialistas');
    const manual = loadManual('manual');
    assert.deepEqual(specialists.map((s) => s.area).sort(), ['contratual', 'dados', 'trabalhista', 'tributaria']);
    assert.deepEqual(unmatchedAreas(manual, specialists), []);
  });

  it('RF-021: área do manual sem especialista e especialista sem diretriz são apontados', () => {
    const manual = loadManual('manual');
    const specialists = buildSpecialists([file('tributaria'), file('societario')]);
    assert.deepEqual(unmatchedAreas(manual, specialists), [
      'a área "contratual" do manual não tem especialista',
      'a área "dados" do manual não tem especialista',
      'a área "trabalhista" do manual não tem especialista',
      'o especialista "societario" é da área "societario", que não tem diretriz no manual',
    ]);
  });
});
