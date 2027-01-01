import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { ContractError, readContractText } from '../src/contracts/intake.js';
import { segmentContract } from '../src/contracts/segment.js';
import { findClause, normalizeClauseRef } from '../src/domain/clauses.js';
import { canonical } from '../src/domain/text.js';

const example = (name: string) => readFileSync(`exemplos/${name}.txt`, 'utf8');
const fixture = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/${name}`));
const LIMITS = { maxChars: 200_000 };

describe('divisão do contrato em cláusulas', () => {
  it('RF-005: contrato com títulos numerados ("1. OBJETO") vira uma cláusula por número, com os subitens dentro', () => {
    const clauses = segmentContract(example('saas'));
    assert.deepEqual(clauses.map((c) => c.number), ['preâmbulo', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    const data = findClause(clauses, '7');
    assert.equal(data?.heading, '7. PROTEÇÃO DE DADOS');
    assert.ok(data?.text.includes('7.4. A CONTRATADA poderá utilizar os dados inseridos na plataforma'));
    assert.ok(!data?.text.includes('LIMITAÇÃO DE RESPONSABILIDADE'));
  });

  it('RF-005: contrato com "CLÁUSULA PRIMEIRA" converte o ordinal em número e guarda o título original', () => {
    const clauses = segmentContract(example('terceirizacao'));
    assert.deepEqual(clauses.map((c) => c.number), ['preâmbulo', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14']);
    assert.equal(findClause(clauses, '11')?.heading, 'CLÁUSULA DÉCIMA PRIMEIRA – DA VIGÊNCIA E DA RESCISÃO');
    assert.ok(findClause(clauses, '2')?.text.includes('Parágrafo segundo. A alocação de qualquer novo profissional'));
  });

  it('RF-005: o texto das cláusulas é o do contrato, sem perder nem alterar nada', () => {
    for (const name of ['saas', 'terceirizacao', 'consultoria-exterior', 'controle']) {
      const text = example(name);
      const rebuilt = segmentContract(text).map((c) => c.text).join('\n');
      assert.equal(canonical(rebuilt), canonical(text), name);
    }
  });

  it('RF-005: aceita as variações de numeração que aparecem em minutas', () => {
    const text = [
      'Cláusula 1ª - Objeto', 'Texto um.',
      '**CLÁUSULA 2 – PREÇO**', 'Texto dois.',
      '## Cláusula Terceira: Prazo', 'Texto três.',
      'CLÁUSULA VIGÉSIMA TERCEIRA. FORO', 'Texto final.',
    ].join('\n');
    assert.deepEqual(segmentContract(text).map((c) => c.number), ['1', '2', '3', '23']);
  });

  it('RF-005: lista numerada dentro de uma cláusula e números soltos não viram cláusulas', () => {
    const withList = ['CLÁUSULA PRIMEIRA – OBRIGAÇÕES', 'São obrigações:', '1. entregar;', '2. manter.', 'CLÁUSULA SEGUNDA – FORO', 'Foro de Campinas.'].join('\n');
    assert.deepEqual(segmentContract(withList).map((c) => c.number), ['1', '2']);

    const loose = ['1. OBJETO', 'Prazo de', '30 dias para entrega.', '5. este item não segue a sequência', '2. PREÇO', 'R$ 10,00.'].join('\n');
    assert.deepEqual(segmentContract(loose).map((c) => c.number), ['1', '2']);
  });

  it('RF-005: um salto na numeração (cláusula retirada na negociação) não engole as cláusulas seguintes', () => {
    const text = ['1. OBJETO', 'Serviços.', '2. PREÇO', 'R$ 10,00.', '4. PRAZO', 'Doze meses.', '5. FORO', 'Campinas.'].join('\n');
    assert.deepEqual(segmentContract(text).map((c) => c.number), ['1', '2', '4', '5']);
    assert.equal(segmentContract(text)[1]?.text, '2. PREÇO\nR$ 10,00.');
  });

  it('RF-005: uma frase que começa por "Cláusula 8 deste contrato" é texto, não o início de uma cláusula', () => {
    const numeric = ['1. OBJETO', 'Serviços, observado o limite da', 'Cláusula 8 deste contrato.', '2. PREÇO', 'R$ 10,00.'].join('\n');
    assert.deepEqual(segmentContract(numeric).map((c) => c.number), ['1', '2']);

    const worded = ['CLÁUSULA PRIMEIRA – OBJETO', 'Serviços, nos termos da', 'Cláusula 1 deste contrato e da', 'cláusula segunda abaixo.', 'CLÁUSULA SEGUNDA DO PREÇO', 'R$ 10,00.'].join('\n');
    const clauses = segmentContract(worded);
    assert.deepEqual(clauses.map((c) => c.number), ['1', '2'], 'sem número repetido');
    assert.equal(clauses[1]?.heading, 'CLÁUSULA SEGUNDA DO PREÇO', 'título em maiúsculas sem travessão também vale');
  });

  it('RF-005: contrato sem cláusulas numeradas é dividido por parágrafos', () => {
    const text = 'As partes ajustam a prestação de serviços de limpeza.\n\nO preço é de R$ 5.000,00 por mês.\n\n\nO foro é o de Santos.';
    const clauses = segmentContract(text);
    assert.deepEqual(clauses.map((c) => c.number), ['P1', 'P2', 'P3']);
    assert.equal(clauses[1]?.text, 'O preço é de R$ 5.000,00 por mês.');
  });

  it('RF-005: a referência a uma cláusula é reconhecida como o especialista a escreve', () => {
    assert.equal(normalizeClauseRef('7'), '7');
    assert.equal(normalizeClauseRef('Cláusula 7ª'), '7');
    assert.equal(normalizeClauseRef('7.4'), '7');
    assert.equal(normalizeClauseRef('cláusula décima primeira'), '11');
    assert.equal(normalizeClauseRef('CLÁUSULA NONA – DO NÃO ALICIAMENTO'), '9');
    assert.equal(normalizeClauseRef('p2'), 'P2');
    assert.equal(normalizeClauseRef('Preâmbulo'), 'preâmbulo');
    assert.equal(findClause(segmentContract(example('saas')), 'Cláusula 8.1')?.number, '8');
    assert.equal(findClause(segmentContract(example('saas')), '99'), undefined);
  });
});

describe('entrada do contrato', () => {
  it('RF-004: aceita texto colado e arquivos .txt e .md', async () => {
    assert.equal(await readContractText({ text: '  1. OBJETO\nServiços.  ' }, LIMITS), '1. OBJETO\nServiços.');
    const bytes = new TextEncoder().encode('\uFEFFCLÁUSULA PRIMEIRA – OBJETO\r\nServiços.');
    assert.equal(await readContractText({ file: { name: 'Minuta.TXT', data: bytes } }, LIMITS), 'CLÁUSULA PRIMEIRA – OBJETO\nServiços.');
    assert.equal(await readContractText({ file: { name: 'minuta.md', data: bytes } }, LIMITS), 'CLÁUSULA PRIMEIRA – OBJETO\nServiços.');
  });

  it('RF-004: arquivo de texto fora de UTF-8 (Windows-1252) é lido sem corromper os acentos', async () => {
    const latin1 = Uint8Array.from(Buffer.from('CLÁUSULA PRIMEIRA – OBJETO\nPrestação de serviços à CONTRATANTE.', 'latin1'));
    latin1[latin1.indexOf(0x13)] = 0x96; // o travessão não existe em Latin-1; em Windows-1252 ele é o byte 0x96
    assert.equal(await readContractText({ file: { name: 'minuta.txt', data: latin1 } }, LIMITS), 'CLÁUSULA PRIMEIRA – OBJETO\nPrestação de serviços à CONTRATANTE.');
  });

  it('RF-004: recusa contrato vazio, contrato grande demais e formato desconhecido, com mensagem clara', async () => {
    const rejection = async (input: Parameters<typeof readContractText>[0], limits = LIMITS) => {
      try {
        await readContractText(input, limits);
        return 'aceitou';
      } catch (error) {
        assert.ok(error instanceof ContractError);
        return `${error.code}: ${error.message}`;
      }
    };
    assert.equal(await rejection({ text: '   \n ' }), 'vazio: O contrato está vazio.');
    assert.equal(await rejection({}), 'vazio: Envie o texto do contrato ou um arquivo.');
    assert.equal(await rejection({ text: 'a'.repeat(51) }, { maxChars: 50 }), 'grande: O contrato tem 51 caracteres; o limite é 50.');
    assert.equal(await rejection({ file: { name: 'planilha.xlsx', data: new Uint8Array([1]) } }), 'formato: Formato ".xlsx" não aceito. Envie .txt, .md, .docx ou .pdf.');
  });

  it('RF-006: extrai o texto de um .docx', async () => {
    const text = await readContractText({ file: { name: 'contrato.docx', data: fixture('contrato.docx') } }, LIMITS);
    assert.ok(text.includes('CLÁUSULA PRIMEIRA – DO OBJETO'));
    assert.equal(segmentContract(text).length, 15, 'preâmbulo e 14 cláusulas');
  });

  it('RF-006: extrai o texto de um .pdf', async () => {
    const text = await readContractText({ file: { name: 'contrato.pdf', data: fixture('contrato.pdf') } }, LIMITS);
    assert.ok(text.includes('CLÁUSULA PRIMEIRA - DO OBJETO'));
    assert.deepEqual(segmentContract(text).map((c) => c.number), ['preâmbulo', '1', '2']);
  });

  it('RF-006: arquivo sem texto extraível, como um PDF digitalizado, é recusado com mensagem clara', async () => {
    await assert.rejects(
      readContractText({ file: { name: 'digitalizado.pdf', data: fixture('digitalizado.pdf') } }, LIMITS),
      (error: unknown) => error instanceof ContractError && error.code === 'sem_texto' && error.message === 'O arquivo não tem texto extraível. Se for um documento digitalizado, envie uma versão com texto.',
    );
    await assert.rejects(
      readContractText({ file: { name: 'quebrado.docx', data: new Uint8Array([1, 2, 3]) } }, LIMITS),
      (error: unknown) => error instanceof ContractError && error.code === 'sem_texto',
    );
  });
});
