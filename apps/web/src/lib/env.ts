import { z } from 'zod';

const httpUrl = z
  .url({ protocol: /^https?$/ })
  // Os caminhos começam com "/": sem isto, uma barra no fim viraria "//".
  .transform((url) => url.replace(/\/+$/, ''));

// O mesmo padrão que o build confere (`docker/csp.mjs`): o que passa lá precisa passar aqui.
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

// Variável em branco no `.env` conta como ausente: fora do build de produção vale o fictício.
const semBranco = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema,
  );

const envSchema = z.object({
  VITE_API_URL: httpUrl,
  VITE_SUPABASE_URL: httpUrl,
  // A chave publicável é feita para o navegador. A secreta nunca entra aqui.
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  // Quem responde pelo app, mostrado nas páginas públicas.
  VITE_CONTATO_NOME: semBranco(z.string().trim().default('Responsável de exemplo')),
  VITE_CONTATO_EMAIL: semBranco(z.string().regex(EMAIL).default('contato@acme.example')),
});

export function parseEnv(source: Record<string, unknown>): z.infer<typeof envSchema> {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Só os nomes: os valores não vão para a mensagem de erro.
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(
      `Configuração inválida: confira ${names}. Veja apps/web/.env.example.`,
    );
  }
  return result.data;
}

export const env = parseEnv(import.meta.env);
