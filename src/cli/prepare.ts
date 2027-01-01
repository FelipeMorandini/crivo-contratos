/** Baixa o modelo de vetores para a pasta de cache, para que o primeiro uso não espere por isso. */
import { loadConfig, loadEnvFile } from '../config.js';
import { LocalEmbeddings } from '../knowledge/embeddings.js';

loadEnvFile();
const config = loadConfig();
const embeddings = new LocalEmbeddings({ model: config.embeddingModel, cacheDir: config.modelCacheDir });
console.log(`Preparando o modelo de vetores ${config.embeddingModel} em ${config.modelCacheDir} (cerca de 144 MB na primeira vez)...`);
const started = Date.now();
const vector = await embeddings.embedQuery('teste');
console.log(`Pronto em ${((Date.now() - started) / 1000).toFixed(1)} s. Vetores de ${vector.length} dimensões.`);
