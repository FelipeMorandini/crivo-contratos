import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildManual, loadManual, ManualError, parseManualFile } from '../src/manual/parser.js';

const HEADER = `---
area: contratual
titulo: Manual de contratos
versao: 3
vigencia: 2026-08-01
---
`;

const LONG = 'O escritório não aceita teto de indenização inferior a doze meses do valor pago no contrato, em nenhuma hipótese.';

const guideline = (code: string, extra = '') => `
## ${code} · Limitação de responsabilidade

- Severidade: alta
- Obrigatória: não
${extra}
${LONG}
`;

function issuesOf(files: { file: string; content: string }[]): string[] {
  try {
    buildManual(files);
    return [];
  } catch (error) {
    assert.ok(error instanceof ManualError);
    return error.issues.map((issue) => `${issue.file}${issue.guideline ? ` ${issue.guideline}` : ''}: ${issue.problem}`);
  }
}

describe('leitor do manual', () => {
  it('RF-001: lê o cabeçalho do arquivo e cada diretriz com código, título, severidade e obrigatoriedade', () => {
    const content = `${HEADER}
Texto de apresentação, que não é diretriz.
${guideline('CT-01')}
## CT-02 · Confidencialidade

- Severidade: média
- Obrigatória: sim

**Posição.** Todo contrato precisa de cláusula de confidencialidade com prazo de cinco anos após o término.

**Redação sugerida.** "As partes manterão sigilo."
`;
    const { document, issues } = parseManualFile('contratual.md', content);

    assert.deepEqual(issues, []);
    assert.deepEqual(
      { area: document?.area, title: document?.title, version: document?.version, effective: document?.effective },
      { area: 'contratual', title: 'Manual de contratos', version: 3, effective: '2026-08-01' },
    );
    assert.deepEqual(
      document?.guidelines.map((g) => [g.code, g.title, g.severity, g.mandatory, g.area, g.document, g.version]),
      [
        ['CT-01', 'Limitação de responsabilidade', 'alta', false, 'contratual', 'Manual de contratos', 3],
        ['CT-02', 'Confidencialidade', 'media', true, 'contratual', 'Manual de contratos', 3],
      ],
    );
    assert.equal(document?.guidelines[0]?.text, LONG);
    assert.ok(document?.guidelines[1]?.text.includes('**Redação sugerida.** "As partes manterão sigilo."'), 'o texto da diretriz mantém a formatação');
    assert.ok(!document?.guidelines[1]?.text.includes('Severidade'), 'os atributos não fazem parte do texto');
  });

  it('RF-001: arquivo sem cabeçalho ou com campo faltando é recusado, dizendo qual', () => {
    assert.deepEqual(issuesOf([{ file: 'a.md', content: guideline('CT-01') }]), ['a.md: falta o cabeçalho entre linhas "---" no começo do arquivo']);
    const noVersion = HEADER.replace('versao: 3\n', '');
    assert.deepEqual(issuesOf([{ file: 'a.md', content: noVersion + guideline('CT-01') }]), ['a.md: cabeçalho sem o campo "versao"']);
    const badDate = HEADER.replace('2026-08-01', '01/08/2026');
    assert.deepEqual(issuesOf([{ file: 'a.md', content: badDate + guideline('CT-01') }]), ['a.md: "vigencia" precisa ser uma data no formato AAAA-MM-DD']);
  });

  it('RF-001: diretriz sem código, sem severidade ou com severidade inválida é recusada, dizendo o arquivo e a diretriz', () => {
    const noCode = `${HEADER}\n## Limitação de responsabilidade\n\n- Severidade: alta\n- Obrigatória: não\n\n${LONG}\n`;
    assert.deepEqual(issuesOf([{ file: 'a.md', content: noCode }]), [
      'a.md Limitação de responsabilidade: o título precisa começar com o código, como "CT-01 · Título"',
    ]);

    const noSeverity = `${HEADER}\n## CT-01 · Limitação\n\n- Obrigatória: não\n\n${LONG}\n`;
    assert.deepEqual(issuesOf([{ file: 'a.md', content: noSeverity }]), ['a.md CT-01: falta a linha "- Severidade: alta, média ou baixa"']);

    const badSeverity = `${HEADER}\n## CT-01 · Limitação\n\n- Severidade: gravíssima\n- Obrigatória: não\n\n${LONG}\n`;
    assert.deepEqual(issuesOf([{ file: 'a.md', content: badSeverity }]), ['a.md CT-01: severidade "gravíssima" não existe; use alta, média ou baixa']);

    const noMandatory = `${HEADER}\n## CT-01 · Limitação\n\n- Severidade: alta\n\n${LONG}\n`;
    assert.deepEqual(issuesOf([{ file: 'a.md', content: noMandatory }]), ['a.md CT-01: falta a linha "- Obrigatória: sim ou não"']);
  });

  it('RF-001: texto curto demais e arquivo sem diretriz são recusados', () => {
    const short = `${HEADER}\n## CT-01 · Limitação\n\n- Severidade: alta\n- Obrigatória: não\n\nVer com o sócio.\n`;
    assert.deepEqual(issuesOf([{ file: 'a.md', content: short }]), ['a.md CT-01: texto com 16 caracteres; o mínimo é 80']);
    assert.deepEqual(issuesOf([{ file: 'a.md', content: `${HEADER}\nSó apresentação.\n` }]), ['a.md: nenhuma diretriz encontrada (seções "## CÓDIGO · Título")']);
  });

  it('RF-001: código repetido e prefixo usado por duas áreas são recusados', () => {
    const duplicated = issuesOf([{ file: 'a.md', content: HEADER + guideline('CT-01') + guideline('CT-01') }]);
    assert.deepEqual(duplicated, ['a.md CT-01: código repetido (já usado em a.md)']);

    const otherArea = HEADER.replace('area: contratual', 'area: dados');
    const clash = issuesOf([
      { file: 'a.md', content: HEADER + guideline('CT-01') },
      { file: 'b.md', content: otherArea + guideline('CT-02') },
    ]);
    assert.deepEqual(clash, ['b.md CT-02: o prefixo "CT" já é da área "contratual"; cada área usa um prefixo próprio']);
  });

  it('RF-001: título de diretriz sem espaço depois de "##" é erro, em vez de sumir dentro da diretriz anterior', () => {
    const content = `${HEADER}${guideline('CT-01')}\n##CT-02 · Confidencialidade\n\n- Severidade: média\n- Obrigatória: sim\n\n${LONG}\n`;
    assert.deepEqual(issuesOf([{ file: 'a.md', content }]), ['a.md: a linha "##CT-02 · Confidencialidade" precisa de um espaço depois de "##"']);
  });

  it('RF-001: todos os problemas aparecem de uma vez, não só o primeiro', () => {
    const content = `${HEADER}\n## CT-01 · A\n\n- Obrigatória: não\n\n${LONG}\n\n## CT-02 · B\n\n- Severidade: alta\n- Obrigatória: talvez\n\n${LONG}\n`;
    assert.equal(issuesOf([{ file: 'a.md', content }]).length, 2);
  });

  it('RF-001: o manual de exemplo do repositório é válido', () => {
    const manual = loadManual('manual');
    const areas = [...new Set(manual.guidelines.map((g) => g.area))].sort();
    assert.deepEqual(areas, ['contratual', 'dados', 'trabalhista', 'tributaria']);
    assert.ok(manual.guidelines.length >= 24, `poucas diretrizes: ${manual.guidelines.length}`);
    assert.ok(manual.guidelines.some((g) => g.mandatory), 'ao menos uma diretriz obrigatória');
    for (const area of areas) {
      assert.ok(manual.guidelines.filter((g) => g.area === area).length >= 4, `área ${area} com menos de quatro diretrizes`);
    }
  });
});
