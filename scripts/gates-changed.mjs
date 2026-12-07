// Portões locais recortados pelo diff contra a `origin/main`. O CI continua sendo o portão final.
// Uso: pnpm gates [--all] [e2e/<spec>.spec.ts ...]
import { spawnSync } from 'node:child_process';
import { planGates } from './lib/plan-gates.mjs';

const BASE = 'origin/main';
const args = process.argv.slice(2);
const all = args.includes('--all');
const e2eSpecs = args.filter((a) => a.endsWith('.spec.ts'));
const unknown = args.filter((a) => a !== '--all' && !a.endsWith('.spec.ts'));
if (unknown.length > 0) fail(`Argumento desconhecido: ${unknown.join(' ')}`);

const git = (...a) => spawnSync('git', a, { encoding: 'utf8' });

const fetched = git('fetch', '--quiet', 'origin', 'main');
if (fetched.status !== 0) fail(`Não consegui atualizar ${BASE}: ${fetched.stderr.trim()}`);

// Três pontos: o que a branch mudou desde que saiu da main. Mais o que ainda não foi commitado.
const committed = git('diff', '--name-only', `${BASE}...HEAD`);
const working = git('diff', '--name-only', 'HEAD');
const untracked = git('ls-files', '--others', '--exclude-standard');
if (committed.status !== 0) fail(`git diff falhou: ${committed.stderr.trim()}`);
const changedFiles = [
  ...new Set(
    [committed.stdout, working.stdout, untracked.stdout].join('\n').split('\n').filter(Boolean),
  ),
];

const plan = planGates({ changedFiles, e2eSpecs, all });
const ran = [];
const skipped = [];

function run(label, command, commandArgs) {
  console.log(`\n▶ ${label}: ${command} ${commandArgs.join(' ')}`);
  const result = spawnSync(command, commandArgs, { stdio: 'inherit', shell: true });
  if (result.status !== 0) fail(`Portão vermelho: ${label}`);
  ran.push(label);
}

console.log(`Arquivos alterados desde ${BASE}: ${changedFiles.length}`);

run('lint', 'pnpm', ['lint']);
run('typecheck', 'pnpm', ['typecheck']);

if (plan.unit === 'all') {
  run('testes (tudo)', 'pnpm', ['test']);
} else {
  if (plan.unit.api)
    run('testes da API (recortados)', 'pnpm', [
      '--filter',
      '@env/api',
      'exec',
      'jest',
      '--runInBand',
      `--changedSince=${BASE}`,
      '--passWithNoTests',
    ]);
  else skipped.push('testes da API (nada mudou em apps/api)');
  if (plan.unit.web)
    run('testes do web (recortados)', 'pnpm', [
      '--filter',
      '@env/web',
      'exec',
      'vitest',
      'run',
      '--changed',
      BASE,
      '--passWithNoTests',
    ]);
  else skipped.push('testes do web (nada mudou em apps/web)');
}

if (plan.e2e === 'all') run('e2e (tudo)', 'pnpm', ['test:e2e']);
else if (plan.e2e)
  run('e2e (specs escolhidos)', 'pnpm', ['exec', 'playwright', 'test', ...plan.e2e]);
else skipped.push('e2e (nenhum spec indicado; o CI roda todos)');

run('build', 'pnpm', ['build']);

console.log(`\n✔ Rodou: ${ran.join(', ')}`);
if (skipped.length > 0) console.log(`• Ficou para o CI: ${skipped.join('; ')}`);
console.log('• Depois do push: gh pr checks --watch; se falhar, gh run view --log-failed');

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}
