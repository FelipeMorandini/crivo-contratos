/**
 * Comandos do manual:
 *   npm run manual:validar                      confere o formato, sem rede
 *   npm run manual:indexar                      grava as diretrizes no Weaviate
 *   npm run manual:buscar -- [--area x] "..."   mostra o que a busca devolve
 */
import { parseArgs } from 'node:util';
import { loadConfig, loadEnvFile } from '../config.js';
import { SEVERITY_LABEL } from '../domain/types.js';
import { LocalEmbeddings } from '../knowledge/embeddings.js';
import { WeaviateGuidelineIndex } from '../knowledge/weaviate-index.js';
import { loadManual, ManualError } from '../manual/parser.js';
import { loadSpecialists, SpecialistError, unmatchedAreas } from '../agents/specialists.js';

async function main(): Promise<number> {
  loadEnvFile();
  const config = loadConfig();
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { area: { type: 'string' }, limite: { type: 'string' } } });
  const [command, ...rest] = positionals;

  const manual = loadManual(config.manualDir);

  if (command === 'validar') {
    const specialists = loadSpecialists(config.specialistsDir);
    const byArea = new Map<string, number>();
    for (const guideline of manual.guidelines) byArea.set(guideline.area, (byArea.get(guideline.area) ?? 0) + 1);
    console.log(`Manual válido: ${manual.guidelines.length} diretrizes em ${manual.documents.length} documentos.`);
    for (const [area, total] of byArea) console.log(`  ${area}: ${total}`);
    const mandatory = manual.guidelines.filter((guideline) => guideline.mandatory);
    console.log(`Obrigatórias: ${mandatory.map((guideline) => guideline.code).join(', ') || 'nenhuma'}`);
    const problems = unmatchedAreas(manual, specialists);
    for (const problem of problems) console.error(`Atenção: ${problem}`);
    return problems.length > 0 ? 1 : 0;
  }

  const embeddings = new LocalEmbeddings({ model: config.embeddingModel, cacheDir: config.modelCacheDir });
  const index = await WeaviateGuidelineIndex.connect(config.weaviate, embeddings);
  try {
    if (command === 'indexar') {
      const report = await index.index(manual);
      console.log(`Indexadas ${report.indexed} diretrizes na coleção ${config.weaviate.collection}; ${report.removed} removida(s).`);
      for (const [area, total] of Object.entries(report.byArea)) console.log(`  ${area}: ${total}`);
      return 0;
    }
    if (command === 'buscar') {
      const query = rest.join(' ').trim();
      if (!query) {
        console.error('Uso: npm run manual:buscar -- [--area <area>] "texto a procurar"');
        return 2;
      }
      const limit = Number(values.limite ?? 5);
      const hits = await index.search(query, { ...(values.area ? { area: values.area } : {}), limit });
      if (hits.length === 0) console.log('Nenhuma diretriz encontrada. O manual foi indexado?');
      for (const { guideline, score } of hits) {
        console.log(`${score.toFixed(3)}  ${guideline.code} · ${guideline.title}  [${guideline.area}, severidade ${SEVERITY_LABEL[guideline.severity]}${guideline.mandatory ? ', obrigatória' : ''}]`);
      }
      return 0;
    }
  } finally {
    await index.close();
  }
  console.error('Comandos: validar, indexar, buscar');
  return 2;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    if (error instanceof ManualError || error instanceof SpecialistError) console.error(error.message);
    else console.error(`Falha: ${error instanceof Error ? error.message : String(error)}\nO Weaviate está no ar? (docker compose up -d)`);
    process.exitCode = 1;
  });
