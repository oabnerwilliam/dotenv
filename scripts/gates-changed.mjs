// Portões locais recortados pelo diff contra a `origin/main`: só os testes das pastas alteradas.
// O CI roda tudo e é o portão final. `--all` roda a suíte inteira: só quando o usuário pedir.
// Uso: pnpm gates [--all] [e2e/<spec>.spec.ts ...]
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { freemem } from 'node:os';
import { planGates } from './lib/plan-gates.mjs';

const BASE = 'origin/main';
const args = process.argv.slice(2);
const all = args.includes('--all');
// O PowerShell completa com `\`; o Playwright trata o argumento como regex e quer `/`.
const e2eSpecs = args.filter((a) => a.endsWith('.spec.ts')).map((a) => a.replaceAll('\\', '/'));
const unknown = args.filter((a) => a !== '--all' && !a.endsWith('.spec.ts'));
if (unknown.length > 0) fail(`Argumento desconhecido: ${unknown.join(' ')}`);
const missing = e2eSpecs.filter((f) => !existsSync(f));
if (missing.length > 0) fail(`Spec não encontrado: ${missing.join(' ')}`);

const git = (...a) => spawnSync('git', a, { encoding: 'utf8' });

// Sem rede, segue com a `origin/main` que já existe, avisando que ela pode estar velha.
const fetched = git('fetch', '--quiet', 'origin', 'main');
if (fetched.status !== 0) {
  if (git('rev-parse', '--verify', '--quiet', BASE).status !== 0) {
    fail(`Não consegui atualizar nem achar ${BASE}: ${fetched.stderr.trim()}`);
  }
  console.warn(`⚠ Não consegui atualizar ${BASE}; usando a cópia local, que pode estar velha.`);
}

// `--no-renames`: um arquivo movido aparece com o caminho antigo e o novo, e o recorte vê os dois.
// Três pontos: o que a branch mudou desde que saiu da main. Mais o que ainda não foi commitado.
function changed(...gitArgs) {
  const result = git(...gitArgs);
  if (result.status !== 0) fail(`git ${gitArgs[0]} falhou: ${result.stderr.trim()}`);
  return result.stdout;
}
const changedFiles = [
  ...new Set(
    [
      changed('diff', '--name-only', '--no-renames', `${BASE}...HEAD`),
      changed('diff', '--name-only', '--no-renames', 'HEAD'),
      changed('ls-files', '--others', '--exclude-standard'),
    ]
      .join('\n')
      .split('\n')
      .filter(Boolean),
  ),
];

// Os testes que existem, inclusive os novos ainda fora do git. O `existsSync` tira os apagados.
const testFiles = changed('ls-files', '--cached', '--others', '--exclude-standard')
  .split('\n')
  .filter((f) => /\.(test|spec|int-spec)\.tsx?$/.test(f) && existsSync(f));

const plan = planGates({ changedFiles, e2eSpecs, all, testFiles, freeMemory: freemem() });
// O Vitest lê esta variável, inclusive dentro do `pnpm test`. O Jest já roda com `--runInBand`.
if (plan.maxWorkers) process.env.VITEST_MAX_WORKERS = String(plan.maxWorkers);
const ran = [];
const skipped = [];

function run(label, command, commandArgs) {
  console.log(`\n▶ ${label}: ${command} ${commandArgs.join(' ')}`);
  const result = spawnSync(command, commandArgs, { stdio: 'inherit', shell: true });
  if (result.status !== 0) fail(`Portão vermelho: ${label}`);
  ran.push(label);
}

// Os scripts das imagens (`apps/*/docker`) são testados com o `node --test`, que o Jest e o Vitest
// não enxergam. Rodam quando a pasta `docker` do app muda.
const dockerTests = (app) =>
  run(`scripts da imagem (${app})`, 'pnpm', [
    '--filter',
    `@env/${app}`,
    'exec',
    'node',
    '--test',
    '"docker/__tests__/*.test.mjs"',
  ]);

// Só com arquivos: sem nenhum, o Jest e o Vitest rodariam a suíte inteira.
function runTests(label, workspace, runner, files) {
  if (files.length === 0) {
    skipped.push(`${label} (nenhum teste nas pastas alteradas)`);
    return;
  }
  const dir = `${workspace === 'shared' ? 'packages' : 'apps'}/${workspace}/`;
  const paths = files.map((f) => f.slice(dir.length));
  run(label, 'pnpm', ['--filter', `@env/${workspace}`, 'exec', ...runner, ...paths]);
}

console.log(`Arquivos alterados desde ${BASE}: ${changedFiles.length}`);
if (plan.maxWorkers) console.log(`Pouca memória livre: Vitest com ${plan.maxWorkers} workers.`);

run('lint', 'pnpm', ['lint']);
run('typecheck', 'pnpm', ['typecheck']);

if (plan.unit === 'all') {
  run('testes (tudo)', 'pnpm', ['test']);
} else {
  runTests('testes do shared', 'shared', ['vitest', 'run'], plan.unit.shared);
  runTests('testes da API', 'api', ['jest', '--runInBand', '--runTestsByPath'], plan.unit.api);
  plan.docker.forEach(dockerTests);
  runTests('testes do web', 'web', ['vitest', 'run'], plan.unit.web);
  // Os scripts da montagem de produção e os do próprio recorte, no `node --test`.
  if (plan.infra)
    run('scripts da montagem (infra)', 'node', ['--test', '"infra/**/__tests__/*.test.mjs"']);
  if (plan.scripts)
    run('scripts dos portões', 'node', ['--test', '"scripts/__tests__/*.test.mjs"']);
}

if (plan.e2e === 'all') run('e2e (tudo)', 'pnpm', ['test:e2e']);
else if (plan.e2e)
  run('e2e (specs escolhidos)', 'pnpm', ['exec', 'playwright', 'test', ...plan.e2e]);
else skipped.push('e2e (nenhum spec indicado; o CI roda todos)');

run('build', 'pnpm', ['build']);

console.log(`\n✔ Rodou: ${ran.join(', ')}`);
if (skipped.length > 0) console.log(`• Ficou para o CI: ${skipped.join('; ')}`);
plan.notes.forEach((note) => console.log(`⚠ ${note}`));
console.log('• Depois do push: gh pr checks --watch; se falhar, gh run view --log-failed');

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}
