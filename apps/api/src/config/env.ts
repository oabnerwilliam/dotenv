import { normalizeEmail } from '@env/shared';
import { z } from 'zod';
import { parseKeyRing } from '../connections/crypto';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// Em produção, `http` só no próprio computador, para rodar as imagens localmente.
function isExposedHttp(url: string): boolean {
  // O `superRefine` roda mesmo com o campo já recusado: o que nem é URL já tem o seu erro.
  if (!URL.canParse(url)) return false;
  const { protocol, hostname } = new URL(url);
  return protocol === 'http:' && !LOCAL_HOSTS.has(hostname);
}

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
    // Fase 4: com ela ligada, qualquer pessoa com e-mail verificado e sem equipe pode criar a
    // sua. Desligada, só o `OWNER_EMAIL` cria equipe. Em produção, a API recusa subir com ela
    // ligada enquanto o aceite de convite por consentimento não existe (história 01c).
    OPEN_TEAMS: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    // Quantas equipes uma conta pode ter criado ao todo, mesmo que depois saia delas.
    TEAM_CREATION_LIMIT: z.coerce.number().int().min(1).default(3),
    AUTH_TEST_MODE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),
    // Quantos proxies há na frente da API (o Caddy é um). É o que diz de onde ler o IP do cliente
    // no `X-Forwarded-For`; com 0 o cabeçalho é ignorado, porque qualquer pessoa o inventa.
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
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
    // endereço da própria requisição; em produção ele é obrigatório e com https, porque a action
    // pública de aviso do pipeline recusa http fora de localhost. Ela também recusa `?` e `#`.
    PUBLIC_API_URL: z
      .url({ protocol: /^https?$/ })
      .refine((url) => !/[?#]/.test(url))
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
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    const invalid = (path: string) => ctx.addIssue({ code: 'custom', path: [path] });
    if (isExposedHttp(env.WEB_ORIGIN)) invalid('WEB_ORIGIN');
    if (!env.PUBLIC_API_URL || isExposedHttp(env.PUBLIC_API_URL)) invalid('PUBLIC_API_URL');
    // Até a história 01c, o convite vira vínculo sozinho no primeiro `GET /me`: com a criação
    // aberta, desconhecidos poderiam puxar qualquer e-mail para a equipe deles.
    if (env.OPEN_TEAMS) invalid('OPEN_TEAMS');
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
