// Constrói as três imagens de produção, sobe-as contra o Supabase local e o banco de testes e roda
// o Playwright no app publicado. Uso: pnpm smoke:images (com o `pnpm db:start` já rodando).
// As portas 3333 e 5173 precisam estar livres: pare o `pnpm dev` antes.
import { execSync, spawnSync } from 'node:child_process';
import { connect } from 'node:net';

const DEFAULT_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/env_test';
const API = 'env-smoke-api';
const WEB = 'env-smoke-web';
const IMAGES = ['env-api', 'env-migrate', 'env-web'];
// O Docker Desktop já tem este nome; no Linux (CI) ele precisa ser declarado.
const HOST = ['--add-host', 'host.docker.internal:host-gateway'];

class SmokeError extends Error {}

function run(command, args, { env, quiet = false } = {}) {
  if (!quiet) console.log(`\n▶ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    env: { ...process.env, ...env },
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new SmokeError(`Falhou: ${command} ${args[0]}\n${result.stderr ?? ''}`);
  }
  return result.stdout?.trim();
}

const docker = (...args) => run('docker', args, { quiet: true });

/** Endereço e chaves do Supabase local, lidos da CLI para não ficarem no repositório. */
function supabaseStatus() {
  const output = execSync('pnpm exec supabase status -o env', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const values = Object.fromEntries(
    [...output.matchAll(/^([A-Z_]+)="(.*)"\r?$/gm)].map(([, name, value]) => [name, value]),
  );
  for (const name of ['API_URL', 'PUBLISHABLE_KEY', 'SECRET_KEY']) {
    if (!values[name]) throw new SmokeError('O Supabase local está ligado? Rode `pnpm db:start`.');
  }
  return values;
}

/** A URL do banco de testes como um contêiner a alcança. Nunca outro banco. */
function containerDatabaseUrl() {
  const url = new URL(process.env.TEST_DATABASE_URL || DEFAULT_DB);
  if (!url.pathname.endsWith('_test')) {
    throw new SmokeError('TEST_DATABASE_URL precisa apontar para um banco terminado em _test.');
  }
  if (['127.0.0.1', 'localhost'].includes(url.hostname)) url.hostname = 'host.docker.internal';
  return url.href;
}

/** Alguém responde nesta porta? Em `localhost`, um `pnpm dev` convive com o contêiner. */
function inUse(port) {
  return new Promise((resolve) => {
    const socket = connect({ port, host: 'localhost' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

const showLogs = (name) =>
  spawnSync('docker', ['logs', '--tail', '50', name], { stdio: 'inherit' });

async function waitHealthy(name) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const status = docker('inspect', '-f', '{{.State.Health.Status}}', name);
    if (status === 'healthy') return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  showLogs(name);
  throw new SmokeError(`${name} não ficou saudável.`);
}

function checkImages() {
  for (const image of IMAGES) {
    const user = docker('image', 'inspect', '-f', '{{.Config.User}}', image);
    if (!user || /^(root|0)(:|$)/.test(user)) {
      throw new SmokeError(`A imagem ${image} roda como root.`);
    }
  }
  // A API não leva o CLI do Prisma nem o compilador.
  const extra = docker(
    'run',
    '--rm',
    'env-api',
    'sh',
    '-c',
    'ls node_modules/.pnpm | grep -E "^(prisma|typescript|jest|@nestjs\\+cli)@" || true',
  );
  if (extra) throw new SmokeError(`A imagem da API carrega o que não usa:\n${extra}`);
}

const supabase = supabaseStatus();
const databaseUrl = containerDatabaseUrl();
const containerSupabase = supabase.API_URL.replace(
  /127\.0\.0\.1|localhost/,
  'host.docker.internal',
);

// Valores que um contêiner herda pelo nome (`-e NOME`), sem aparecer na linha de comando.
const apiEnv = {
  DATABASE_URL: databaseUrl,
  WEB_ORIGIN: 'http://localhost:5173',
  SUPABASE_URL: containerSupabase,
  // O token sai com o endereço que o navegador usa, não com o que o contêiner usa.
  SUPABASE_JWT_ISSUER: `${supabase.API_URL}/auth/v1`,
  SUPABASE_SECRET_KEY: supabase.SECRET_KEY,
  OWNER_EMAIL: 'dono@acme.example',
  // 32 bytes fictícios em base64: só para os testes.
  CONNECTION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  // Login por senha para o teste. A API só aceita com `NODE_ENV=test`.
  NODE_ENV: 'test',
  AUTH_TEST_MODE: 'true',
  RATE_LIMIT_PER_MINUTE: '10000',
  CODE_SYNC_INTERVAL_SECONDS: '0',
  TRACKER_SYNC_INTERVAL_SECONDS: '0',
  RELEASE_CHECK_INTERVAL_SECONDS: '0',
};

const remove = () => spawnSync('docker', ['rm', '-f', API, WEB], { stdio: 'ignore' });

try {
  remove();
  // Com a porta ocupada, o teste falaria com o servidor de desenvolvimento e gravaria no banco dele.
  for (const port of [3333, 5173]) {
    if (await inUse(port)) {
      throw new SmokeError(`A porta ${port} está em uso. Pare o \`pnpm dev\` antes.`);
    }
  }
  run('docker', ['build', '-f', 'apps/api/Dockerfile', '-t', 'env-api', '.']);
  run('docker', [
    'build',
    '-f',
    'apps/api/Dockerfile',
    '--target',
    'migrate',
    '-t',
    'env-migrate',
    '.',
  ]);
  run('docker', [
    'build',
    '-f',
    'apps/web/Dockerfile',
    '-t',
    'env-web',
    '--build-arg',
    'VITE_API_URL=http://localhost:3333',
    '--build-arg',
    `VITE_SUPABASE_URL=${supabase.API_URL}`,
    '--build-arg',
    `VITE_SUPABASE_PUBLISHABLE_KEY=${supabase.PUBLISHABLE_KEY}`,
    '--build-arg',
    'VITE_CONTATO_NOME=Responsável de exemplo',
    '--build-arg',
    'VITE_CONTATO_EMAIL=contato@acme.example',
    '.',
  ]);
  checkImages();

  run('docker', ['run', '--rm', ...HOST, '-e', 'DATABASE_URL', 'env-migrate'], { env: apiEnv });
  const names = Object.keys(apiEnv).flatMap((name) => ['-e', name]);
  run(
    'docker',
    ['run', '-d', '--name', API, '-p', '127.0.0.1:3333:3333', ...HOST, ...names, 'env-api'],
    {
      env: apiEnv,
    },
  );
  run('docker', ['run', '-d', '--name', WEB, '-p', '127.0.0.1:5173:8080', 'env-web']);
  await waitHealthy(API);
  await waitHealthy(WEB);

  // `shell`: no Windows o `pnpm` é um .cmd.
  const tests = spawnSync('pnpm exec playwright test -c playwright.images.config.ts', {
    stdio: 'inherit',
    shell: true,
  });
  if (tests.status !== 0) {
    showLogs(API);
    throw new SmokeError('O Playwright falhou no app publicado.');
  }
  console.log('\n✔ As três imagens passaram.');
} catch (error) {
  console.error(`\n✖ ${error instanceof SmokeError ? error.message : error.stack}`);
  process.exitCode = 1;
} finally {
  remove();
}
