// Roda um comando do app apontado para o teste do GoTrue, sem editar nenhum `.env`.
//   node infra/teste-gotrue/rodar.mjs pnpm dev
// Variáveis já definidas valem mais que as dos arquivos `.env` de cada app.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const segredos = parseEnv(readFileSync(new URL('.env', import.meta.url), 'utf8'));

const env = {
  ...process.env,
  DATABASE_URL: `postgresql://postgres:${segredos.POSTGRES_PASSWORD}@127.0.0.1:55432/postgres`,
  // Como na VPS: a API chega ao GoTrue por um endereço (`localhost`) e o token é emitido com outro
  // (`127.0.0.1`, o que o navegador usa).
  SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_JWT_ISSUER: 'http://127.0.0.1:54321/auth/v1',
  SUPABASE_SECRET_KEY: segredos.SERVICE_ROLE_KEY,
};

const filho = spawn(process.argv.slice(2).join(' '), { shell: true, stdio: 'inherit', env });
filho.on('exit', (codigo) => {
  process.exitCode = codigo ?? 1;
});
