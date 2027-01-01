import { resolve } from 'node:path';
import * as z from 'zod';

const EFFORTS = ['low', 'medium', 'high'] as const;

const schema = z.object({
  CRIVO_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  CRIVO_EFFORT: z.enum(EFFORTS).default('low'),
  CRIVO_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CRIVO_HOST: z.string().min(1).default('127.0.0.1'),
  CRIVO_DATA_DIR: z.string().min(1).default('data'),
  CRIVO_MANUAL_DIR: z.string().min(1).default('manual'),
  CRIVO_SPECIALISTS_DIR: z.string().min(1).default('especialistas'),
  WEAVIATE_HOST: z.string().min(1).default('127.0.0.1'),
  WEAVIATE_HTTP_PORT: z.coerce.number().int().default(8080),
  WEAVIATE_GRPC_PORT: z.coerce.number().int().default(50051),
  CRIVO_COLLECTION: z.string().regex(/^[A-Z][A-Za-z0-9_]*$/, 'precisa começar com maiúscula').default('Diretriz'),
  CRIVO_EMBEDDING_MODEL: z.string().min(1).default('Xenova/multilingual-e5-small'),
  CRIVO_MODEL_CACHE: z.string().min(1).default('.cache/models'),
  CRIVO_MAX_CONTRACT_CHARS: z.coerce.number().int().positive().default(200_000),
  CRIVO_LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).default('info'),
  CRIVO_PRICE_INPUT: z.coerce.number().nonnegative().default(0.1),
  CRIVO_PRICE_OUTPUT: z.coerce.number().nonnegative().default(0.5),
});

export type Effort = (typeof EFFORTS)[number];

export interface Config {
  model: string;
  effort: Effort;
  port: number;
  host: string;
  dataDir: string;
  manualDir: string;
  specialistsDir: string;
  weaviate: { host: string; httpPort: number; grpcPort: number; collection: string };
  embeddingModel: string;
  /** Onde o modelo de vetores fica guardado depois de baixado. */
  modelCacheDir: string;
  maxContractChars: number;
  logLevel: 'silent' | 'error' | 'warn' | 'info' | 'debug';
  /** Dólares por milhão de tokens. */
  price: { input: number; output: number };
}

export class ConfigError extends Error {}

/** Lê a configuração do ambiente. Falha com a lista de variáveis inválidas, não na primeira. */
export function loadConfig(env: Record<string, string | undefined> = process.env, cwd = process.cwd()): Config {
  // Variável definida como vazia conta como não definida: é o que um .env copiado do exemplo produz.
  const defined = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value !== ''));
  const parsed = schema.safeParse(defined);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new ConfigError(`Configuração inválida:\n- ${problems.join('\n- ')}`);
  }
  const value = parsed.data;
  return {
    model: value.CRIVO_MODEL,
    effort: value.CRIVO_EFFORT,
    port: value.CRIVO_PORT,
    host: value.CRIVO_HOST,
    dataDir: resolve(cwd, value.CRIVO_DATA_DIR),
    manualDir: resolve(cwd, value.CRIVO_MANUAL_DIR),
    specialistsDir: resolve(cwd, value.CRIVO_SPECIALISTS_DIR),
    weaviate: { host: value.WEAVIATE_HOST, httpPort: value.WEAVIATE_HTTP_PORT, grpcPort: value.WEAVIATE_GRPC_PORT, collection: value.CRIVO_COLLECTION },
    embeddingModel: value.CRIVO_EMBEDDING_MODEL,
    modelCacheDir: resolve(cwd, value.CRIVO_MODEL_CACHE),
    maxContractChars: value.CRIVO_MAX_CONTRACT_CHARS,
    logLevel: value.CRIVO_LOG_LEVEL,
    price: { input: value.CRIVO_PRICE_INPUT, output: value.CRIVO_PRICE_OUTPUT },
  };
}

/** Carrega o .env da pasta atual, se existir. Variáveis já definidas no ambiente prevalecem. */
export function loadEnvFile(): void {
  try {
    process.loadEnvFile();
  } catch {
    // Sem .env: segue com o ambiente.
  }
}
