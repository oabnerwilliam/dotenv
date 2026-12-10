import { normalizeEmail } from '@env/shared';
import { z } from 'zod';
import { parseKeyRing } from '../connections/crypto';

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3333),
    DATABASE_URL: z.string().min(1),
    // Reduzida à origem (sem barra final nem caminho): é o que o navegador compara no CORS.
    WEB_ORIGIN: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
    // Sem barra no fim: o emissor do token é montado a partir dela e comparado texto a texto.
    SUPABASE_URL: z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, '')),
    // Emissor aceito nos tokens, para quando a API alcança o Supabase por um endereço diferente do
    // que o emite (ex.: dentro do Docker). Sem transformação: é comparado texto a texto.
    SUPABASE_JWT_ISSUER: z.url({ protocol: /^https?$/ }).optional(),
    // Chave com poder administrativo sobre o Auth.
    SUPABASE_SECRET_KEY: z.string().min(1),
    OWNER_EMAIL: z.string().transform(normalizeEmail).pipe(z.email()),
    AUTH_TEST_MODE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),
    // Cifra dos tokens das conexões (32 bytes em base64). Perder esta chave inutiliza todas as
    // conexões: guarde-a junto dos demais segredos.
    CONNECTION_ENCRYPTION_KEY: z.string().min(1),
    CONNECTION_ENCRYPTION_KEY_VERSION: z.coerce.number().int().min(1).default(1),
    // Chaves anteriores, `versão:chave,versão:chave`, para abrir o que foi cifrado antes de uma rotação.
    CONNECTION_ENCRYPTION_OLD_KEYS: z.string().optional(),
    // Libera endereços base em redes privadas (instalações próprias). Loopback e metadados de
    // nuvem continuam proibidos.
    ALLOW_PRIVATE_BASE_URLS: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    // Endereço público desta API, mostrado nos trechos do aviso do pipeline. Sem ele, vale o
    // endereço da própria requisição (atrás de um proxy, defina esta variável, com https: a action
    // pública de aviso do pipeline recusa http fora de localhost).
    PUBLIC_API_URL: z
      .url({ protocol: /^https?$/ })
      .transform((url) => url.replace(/\/+$/, ''))
      .optional(),
    // De quanto em quanto tempo cada serviço tem os deploys lidos na plataforma de código. 0 desliga
    // a leitura automática ("Atualizar agora" continua valendo). O mínimo evita martelar a plataforma.
    CODE_SYNC_INTERVAL_SECONDS: z.coerce
      .number()
      .int()
      .refine((value) => value === 0 || value >= 60, 'Use 0 (desligado) ou 60 segundos ou mais.')
      .default(300),
    // De quanto em quanto tempo os tickets ligados ao gerenciador têm título e status relidos, por
    // projeto. 0 desliga. O mínimo evita martelar a plataforma.
    TRACKER_SYNC_INTERVAL_SECONDS: z.coerce
      .number()
      .int()
      .refine((value) => value === 0 || value >= 60, 'Use 0 (desligado) ou 60 segundos ou mais.')
      .default(300),
    // De quanto em quanto tempo, por projeto, a plataforma de código é consultada para liberar os
    // ambientes cujos PRs foram mesclados (só projetos com essa regra ligada). 0 desliga.
    RELEASE_CHECK_INTERVAL_SECONDS: z.coerce
      .number()
      .int()
      .refine((value) => value === 0 || value >= 60, 'Use 0 (desligado) ou 60 segundos ou mais.')
      .default(300),
    NODE_ENV: z.string().optional(),
  })
  // O modo de teste aceita login por senha. Ligado no ar, seria uma porta aberta: a API só sobe
  // com ele quando `NODE_ENV` é exatamente `test`.
  .refine((env) => !env.AUTH_TEST_MODE || env.NODE_ENV === 'test', {
    path: ['AUTH_TEST_MODE'],
  })
  // A mensagem do erro de chave não é usada: `loadEnv` cita só o nome da variável.
  .superRefine((env, ctx) => {
    try {
      parseKeyRing(
        env.CONNECTION_ENCRYPTION_KEY,
        env.CONNECTION_ENCRYPTION_KEY_VERSION,
        env.CONNECTION_ENCRYPTION_OLD_KEYS,
      );
    } catch (error) {
      const old = (error as Error).message.includes('OLD_KEYS');
      ctx.addIssue({
        code: 'custom',
        path: [old ? 'CONNECTION_ENCRYPTION_OLD_KEYS' : 'CONNECTION_ENCRYPTION_KEY'],
        message: 'inválida',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

// A mensagem cita só os nomes das variáveis: os valores podem ser senhas e iriam para o log.
export function loadEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
  throw new Error(
    `Variáveis de ambiente ausentes ou inválidas: ${names.join(', ')}. ` +
      'Veja apps/api/.env.example.',
  );
}
