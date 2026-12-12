// Sobe a montagem de produção inteira, do zero, com dados fictícios, e a confere de dentro da rede.
// Uso: pnpm smoke:stack. Nunca lê nem escreve o `infra/producao/.env`, e apaga tudo ao sair.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarSegredos, preencherEnv } from '../infra/producao/chaves.mjs';

const PASTA = new URL('../infra/producao/', import.meta.url);
const arquivo = (nome) => fileURLToPath(new URL(nome, PASTA));

/** O `.env` de mentira: outro domínio, outras portas (80 e 443 podem estar ocupadas) e outra tag. */
function envDeConferencia() {
  const texto = preencherEnv(readFileSync(arquivo('.env.example'), 'utf8'), {
    ...gerarSegredos(),
    DOMINIO: 'env.test',
    OWNER_EMAIL: 'dono@acme.example',
    GOOGLE_CLIENT_ID: 'ficticio.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'ficticio',
    CADDY_CERTS: 'local_certs',
  });
  return `${texto}\nPORTA_HTTP=127.0.0.1:18080\nPORTA_HTTPS=127.0.0.1:18443\nTAG=conferencia\n`;
}

const pasta = mkdtempSync(join(tmpdir(), 'env-conferencia-'));
const env = join(pasta, '.env');
writeFileSync(env, envDeConferencia(), { mode: 0o600 });

const COMPOSE = [
  'compose',
  ...['-p', 'env-conferencia'],
  ...['-f', arquivo('compose.yml')],
  ...['-f', arquivo('compose.conferir.yml')],
  ...['--env-file', env],
];

const compose = (...args) => spawnSync('docker', [...COMPOSE, ...args], { stdio: 'inherit' }).status;

const apagar = () => compose('--profile', 'conferir', 'down', '-v', '--remove-orphans');

try {
  apagar();
  if (compose('up', '-d', '--build', '--wait') !== 0) throw new Error('A montagem não subiu.');
  if (compose('run', '--rm', 'conferir') !== 0) throw new Error('A conferência falhou.');
  console.log('\n✔ A montagem de produção passou.');
} catch (erro) {
  compose('logs', '--tail', '40');
  console.error(`\n✖ ${erro.message}`);
  process.exitCode = 1;
} finally {
  apagar();
  rmSync(pasta, { recursive: true, force: true });
}
