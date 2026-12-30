import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { INTEGRATION_BY_FOLDER, planGates, unitRuns } from '../lib/plan-gates.mjs';

const NEUTRALITY = 'packages/shared/src/__tests__/neutralidade.test.ts';
const GiB = 1024 ** 3;
const int = (name) => `apps/api/test/${name}.int-spec.ts`;

// Os testes que "existem no disco" nestes casos.
const TESTS = [
  'apps/web/src/features/board/__tests__/Board.test.tsx',
  'apps/web/src/features/board/__tests__/Card.test.tsx',
  'apps/web/src/features/environment/__tests__/Modal.test.tsx',
  'apps/web/src/features/environment/inline/__tests__/Field.test.tsx',
  'apps/web/src/pages/__tests__/HomePage.test.tsx',
  'apps/api/src/environments/__tests__/expiry.spec.ts',
  'packages/shared/src/__tests__/board.test.ts',
  NEUTRALITY,
  int('environments'),
  int('environment-edit'),
  int('reservations'),
  int('blocks'),
  int('use-environment'),
  int('expiration'),
  int('merge-release'),
  int('ticket-sync'),
  int('ticket-link'),
  int('db'),
  int('rls'),
  'e2e/board.spec.ts',
  'e2e/health.spec.ts',
];

const plan = (changedFiles, extra = {}) =>
  planGates({
    changedFiles,
    e2eSpecs: [],
    all: false,
    testFiles: TESTS,
    freeMemory: 8 * GiB,
    ...extra,
  });

const BOARD_TESTS = [
  'apps/web/src/features/board/__tests__/Board.test.tsx',
  'apps/web/src/features/board/__tests__/Card.test.tsx',
];

test('fonte do web: os testes da área', () => {
  assert.deepEqual(plan(['apps/web/src/features/board/Card.tsx']).unit, {
    api: [],
    web: BOARD_TESTS,
    shared: [NEUTRALITY],
  });
});

// A tela e os componentes ficam em subpastas, e quem os testa pode estar em outra (ADR 0019).
for (const sub of ['ui', 'components', 'components/inline', 'hooks', 'utils']) {
  test(`fonte do web em features/<área>/${sub}/: puxa os testes da área inteira`, () => {
    assert.deepEqual(plan([`apps/web/src/features/environment/${sub}/arquivo.tsx`]).unit.web, [
      'apps/web/src/features/environment/__tests__/Modal.test.tsx',
      'apps/web/src/features/environment/inline/__tests__/Field.test.tsx',
    ]);
  });
}

for (const sub of ['hooks', 'utils']) {
  test(`fonte do web fora de features em ${sub}/: puxa os testes da pasta de cima`, () => {
    assert.deepEqual(plan([`apps/web/src/pages/${sub}/arquivo.ts`]).unit.web, [
      'apps/web/src/pages/__tests__/HomePage.test.tsx',
    ]);
  });
}

test('teste alterado entra sozinho', () => {
  assert.deepEqual(plan([BOARD_TESTS[1]]).unit.web, [BOARD_TESTS[1]]);
});

test('apoio dentro de __tests__ traz os testes daquela pasta', () => {
  assert.deepEqual(plan(['apps/web/src/features/board/__tests__/fixtures.ts']).unit.web, BOARD_TESTS);
});

test('teste apagado ou renomeado não vai para o runner', () => {
  const p = plan(['apps/web/src/features/board/__tests__/Antigo.test.tsx', 'e2e/antigo.spec.ts']);
  assert.deepEqual(p.unit.web, []);
  assert.equal(p.e2e, null);
});

test('fonte da API: unidade da pasta e integração da lista', () => {
  assert.deepEqual(plan(['apps/api/src/environments/x.ts']).unit.api, [
    'apps/api/src/environments/__tests__/expiry.spec.ts',
    int('blocks'),
    int('environment-edit'),
    int('environments'),
    int('expiration'),
    int('merge-release'),
    int('reservations'),
    int('ticket-link'),
    int('ticket-sync'),
    int('use-environment'),
  ]);
});

test('teste de integração alterado entra sozinho', () => {
  assert.deepEqual(plan([int('rls')]).unit.api, [int('rls')]);
});

test('shared: os testes dele, sem puxar API nem web', () => {
  assert.deepEqual(plan(['packages/shared/src/board.ts']).unit, {
    api: [],
    web: [],
    shared: ['packages/shared/src/__tests__/board.test.ts', NEUTRALITY],
  });
});

for (const file of ['apps/api/prisma/schema.prisma', 'supabase/config.toml']) {
  test(`${file}: testes de banco e de RLS`, () => {
    assert.deepEqual(plan([file]).unit.api, [int('db'), int('rls')]);
  });
}

for (const file of [
  'package.json',
  'pnpm-lock.yaml',
  'apps/web/vite.config.ts',
  'apps/api/tsconfig.json',
  'apps/web/src/test/setup.ts',
  'e2e/support/db.ts',
]) {
  test(`${file}: nenhum teste extra, só o aviso`, () => {
    const p = plan([file]);
    assert.deepEqual([p.unit.api, p.unit.web, p.e2e], [[], [], null]);
    assert.equal(p.notes.length, 1, p.notes.join(' | '));
    assert.match(p.notes[0], new RegExp(file.replaceAll('.', '\\.')));
  });
}

test('pasta sem teste próprio é avisada pelo nome', () => {
  const p = plan(['apps/web/src/features/join/JoinList.tsx']);
  assert.deepEqual(p.unit.web, []);
  assert.deepEqual(p.notes, ['sem teste próprio: apps/web/src/features/join']);
});

test('sem mudanças: só a neutralidade', () => {
  const p = plan([]);
  assert.deepEqual(p.unit, { api: [], web: [], shared: [NEUTRALITY] });
  assert.deepEqual([p.docker, p.infra, p.scripts, p.e2e, p.notes], [[], false, false, null, []]);
});

test('scripts da imagem só quando a pasta docker do app muda', () => {
  assert.deepEqual(plan(['apps/api/src/environments/x.ts']).docker, []);
  assert.deepEqual(plan(['apps/web/docker/a.mjs']).docker, ['web']);
});

test('montagem de produção, workflows, scripts e hooks', () => {
  assert.equal(plan(['infra/producao/chaves.mjs']).infra, true);
  assert.equal(plan(['.github/workflows/build.yml']).infra, true);
  assert.equal(plan(['scripts/lib/plan-gates.mjs']).scripts, true);
  assert.equal(plan(['.claude/hooks/suite-guard.mjs']).scripts, true);
});

test('--all roda tudo, inclusive todos os e2e', () => {
  const p = plan([], { all: true });
  assert.equal(p.unit, 'all');
  assert.equal(p.e2e, 'all');
});

test('e2e: os specs passados e os alterados, sem o health e sem repetir', () => {
  const p = plan(['e2e/board.spec.ts'], {
    e2eSpecs: ['e2e/history.spec.ts', 'e2e/board.spec.ts'],
  });
  assert.deepEqual(p.e2e, ['e2e/history.spec.ts', 'e2e/board.spec.ts']);
});

test('sem specs: e2e fica para o CI', () => {
  assert.equal(plan(['apps/web/src/features/board/Card.tsx']).e2e, null);
});

test('com menos de 4 GiB livres, 3 workers', () => {
  assert.equal(plan([], { freeMemory: 3 * GiB }).maxWorkers, 3);
  assert.equal(plan([], { freeMemory: 6 * GiB }).maxWorkers, null);
});

test('lint, typecheck e build sempre completos', () => {
  const p = plan([]);
  assert.deepEqual([p.lint, p.typecheck, p.build], [true, true, true]);
});

// Sem isto, um teste de integração novo nunca rodaria localmente pela mudança de uma pasta.
test('a lista por pasta cobre todos os testes de integração, e só os que existem', () => {
  const onDisk = readdirSync(fileURLToPath(new URL('../../apps/api/test/', import.meta.url)))
    .filter((f) => f.endsWith('.int-spec.ts'))
    .map((f) => f.replace('.int-spec.ts', ''))
    .sort();
  const listed = [...new Set(Object.values(INTEGRATION_BY_FOLDER).flat())].sort();
  assert.deepEqual(listed, onDisk);
});

for (const [folder, name] of [
  ['common', 'auth'],
  ['me', 'members-resilience'],
  ['adapters', 'pipeline-identity'],
]) {
  test(`${folder} cobre ${name}`, () => assert.ok(INTEGRATION_BY_FOLDER[folder].includes(name)));
}

test('cada chave da lista é uma pasta de apps/api/src', () => {
  for (const folder of Object.keys(INTEGRATION_BY_FOLDER)) {
    assert.ok(existsSync(new URL(`../../apps/api/src/${folder}/`, import.meta.url)), folder);
  }
});

// `jest` e `vitest run` sem arquivo rodam a suíte inteira.
test('lista vazia não vira comando', () => {
  const runs = unitRuns({ api: [], web: [], shared: [] });
  assert.deepEqual(
    runs.map((r) => r.args),
    [null, null, null],
  );
});

test('cada app recebe os seus arquivos, sem o prefixo da pasta', () => {
  const runs = unitRuns({ api: [int('rls')], web: [BOARD_TESTS[0]], shared: [NEUTRALITY] });
  assert.deepEqual(
    runs.map((r) => r.args.join(' ')),
    [
      '--filter @env/shared exec vitest run src/__tests__/neutralidade.test.ts',
      '--filter @env/api exec jest --runInBand --runTestsByPath test/rls.int-spec.ts',
      '--filter @env/web exec vitest run src/features/board/__tests__/Board.test.tsx',
    ],
  );
});
