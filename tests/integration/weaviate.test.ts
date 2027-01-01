/**
 * Testes de integração: Weaviate real (docker compose up -d) e o modelo de vetores real.
 * Rodam com `npm run test:integracao`. Cada execução usa uma coleção própria e a apaga no fim.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { loadConfig } from '../../src/config.js';
import type { Manual } from '../../src/domain/types.js';
import { LocalEmbeddings } from '../../src/knowledge/embeddings.js';
import { WeaviateGuidelineIndex } from '../../src/knowledge/weaviate-index.js';
import { loadManual } from '../../src/manual/parser.js';

const config = loadConfig();
const collection = `CrivoTeste${Date.now()}`;
let index: WeaviateGuidelineIndex;
let manual: Manual;

before(async () => {
  const embeddings = new LocalEmbeddings({ model: config.embeddingModel, cacheDir: config.modelCacheDir });
  index = await WeaviateGuidelineIndex.connect({ ...config.weaviate, collection }, embeddings);
  manual = loadManual(config.manualDir);
});

after(async () => {
  await index.drop();
  await index.close();
});

/** Cláusulas como aparecem em contratos, e a diretriz que a busca precisa trazer entre as três primeiras. */
const EXPECTED: { area: string; clause: string; code: string }[] = [
  { area: 'contratual', clause: 'A responsabilidade total da CONTRATADA por quaisquer danos fica limitada ao valor pago pela CONTRATANTE nos três meses anteriores ao evento danoso.', code: 'CT-01' },
  { area: 'contratual', clause: 'A CONTRATANTE poderá denunciar o contrato a qualquer tempo, sem ônus, mediante comunicação com dez dias de antecedência.', code: 'CT-02' },
  { area: 'contratual', clause: 'Caso a CONTRATANTE encerre o contrato antes do prazo, pagará à CONTRATADA todas as parcelas vincendas até o final da vigência.', code: 'CT-03' },
  { area: 'contratual', clause: 'Os preços serão corrigidos a cada seis meses pelo índice que a CONTRATADA indicar, acrescido de 5%.', code: 'CT-05' },
  { area: 'contratual', clause: 'Todo o código-fonte desenvolvido no âmbito deste contrato permanecerá de propriedade exclusiva da CONTRATADA.', code: 'CT-06' },
  { area: 'contratual', clause: 'A CONTRATADA envidará seus melhores esforços para manter a plataforma disponível.', code: 'CT-09' },
  { area: 'dados', clause: 'A CONTRATADA poderá utilizar os dados inseridos na plataforma, de forma anonimizada, para aprimorar seus produtos e treinar seus modelos.', code: 'PD-06' },
  { area: 'dados', clause: 'Em caso de vazamento de dados, a CONTRATADA informará a CONTRATANTE em prazo razoável.', code: 'PD-02' },
  { area: 'dados', clause: 'Os dados poderão ser armazenados em servidores localizados em qualquer país, a critério da CONTRATADA.', code: 'PD-04' },
  { area: 'trabalhista', clause: 'Os profissionais da CONTRATADA cumprirão o horário definido pela CONTRATANTE e registrarão ponto no sistema dela.', code: 'TR-01' },
  { area: 'trabalhista', clause: 'A CONTRATADA não poderá prestar serviços a quaisquer outros clientes durante a vigência deste contrato.', code: 'TR-06' },
  { area: 'tributaria', clause: 'Todos os pagamentos serão feitos livres de quaisquer retenções ou deduções, devendo a CONTRATANTE acrescer os valores retidos.', code: 'TB-02' },
  { area: 'tributaria', clause: 'O atraso no pagamento sujeitará a CONTRATANTE a multa de 10% e juros de 3% ao mês.', code: 'TB-05' },
];

describe('índice de diretrizes no Weaviate', () => {
  it('RF-002: indexa todas as diretrizes do manual, com a contagem por área', async () => {
    const report = await index.index(manual);
    assert.equal(report.indexed, manual.guidelines.length);
    assert.equal(report.removed, 0);
    assert.equal(await index.count(), manual.guidelines.length);
    assert.deepEqual(Object.keys(report.byArea).sort(), ['contratual', 'dados', 'trabalhista', 'tributaria']);
    assert.equal(await index.ready(), true);
  });

  it('RF-003: a busca traz a diretriz certa para cláusulas reais, entre as três primeiras', async () => {
    const misses: string[] = [];
    for (const { area, clause, code } of EXPECTED) {
      const hits = await index.search(clause, { area, limit: 3 });
      if (!hits.some((hit) => hit.guideline.code === code)) misses.push(`${code}: veio ${hits.map((hit) => hit.guideline.code).join(', ')}`);
    }
    assert.deepEqual(misses, []);
  });

  it('RF-003: devolve código, título, texto, severidade e pontuação, e respeita o filtro de área', async () => {
    const hits = await index.search('teto de indenização', { limit: 3 });
    const first = hits[0];
    assert.equal(first?.guideline.code, 'CT-01');
    assert.equal(first?.guideline.title, 'Limitação de responsabilidade');
    assert.equal(first?.guideline.severity, 'alta');
    assert.equal(first?.guideline.mandatory, false);
    assert.ok(first?.guideline.text.includes('doze meses'));
    assert.ok((first?.score ?? 0) > 0);

    const onlyData = await index.search('responsabilidade', { area: 'dados', limit: 5 });
    assert.ok(onlyData.length > 0);
    assert.ok(onlyData.every((hit) => hit.guideline.area === 'dados'));
  });

  it('RF-003: a busca é híbrida: acha por significado sem palavra em comum e por palavra-chave exata', async () => {
    // "LGPD" não aparece em nenhuma diretriz: só a parte vetorial pode levar à área de dados.
    const semantic = await index.search('LGPD', { limit: 3 });
    assert.ok(semantic.length > 0 && semantic.every((hit) => hit.guideline.area === 'dados'), `veio ${semantic.map((hit) => hit.guideline.code).join(', ')}`);
    // "gross-up" aparece em uma diretriz só: a parte de palavra-chave a põe em primeiro.
    assert.equal((await index.search('gross-up', { limit: 1 }))[0]?.guideline.code, 'TB-02');
  });

  it('RF-003: acha uma diretriz pelo código, e consulta vazia não devolve nada', async () => {
    assert.equal((await index.search('TB-05', { limit: 1 }))[0]?.guideline.code, 'TB-05');
    assert.deepEqual(await index.search('   '), []);
  });

  it('RF-002: indexar de novo substitui a diretriz alterada e remove a que saiu do manual', async () => {
    const changed: Manual = {
      documents: manual.documents,
      guidelines: manual.guidelines
        .filter((guideline) => guideline.code !== 'CT-04')
        .map((guideline) => (guideline.code === 'CT-08' ? { ...guideline, text: 'O foro é sempre o da comarca de Campinas, sem exceção, para todos os contratos do escritório.' } : guideline)),
    };
    const report = await index.index(changed);

    assert.equal(report.removed, 1);
    assert.equal(await index.count(), manual.guidelines.length - 1);
    const forum = await index.search('CT-08', { limit: 1 });
    assert.ok(forum[0]?.guideline.text.includes('Campinas'));
    const renewal = await index.search('renovação automática prorrogação tácita', { area: 'contratual', limit: 10 });
    assert.ok(!renewal.some((hit) => hit.guideline.code === 'CT-04'));
  });
});
