import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planGates } from '../lib/plan-gates.mjs';

const plan = (changedFiles, extra = {}) =>
  planGates({ changedFiles, e2eSpecs: [], all: false, ...extra });

test('sem mudanças: nada de testes de unidade', () => {
  assert.deepEqual(plan([]).unit, { api: false, web: false, infra: false });
});

test('só web', () => {
  assert.deepEqual(plan(['apps/web/src/a.tsx']).unit, { api: false, web: true, infra: false });
});

test('só API', () => {
  assert.deepEqual(plan(['apps/api/src/a.ts']).unit, { api: true, web: false, infra: false });
});

test('API e web', () => {
  assert.deepEqual(plan(['apps/api/src/a.ts', 'apps/web/src/b.ts']).unit, { api: true, web: true, infra: false });
});

test('só a montagem de produção', () => {
  assert.deepEqual(plan(['infra/producao/chaves.mjs']).unit, { api: false, web: false, infra: true });
});

// Os testes dos workflows do Build e do Deploy moram em `infra`.
test('só os workflows', () => {
  assert.deepEqual(plan(['.github/workflows/build.yml']).unit, { api: false, web: false, infra: true });
});

test('mudou o shared: roda tudo', () => {
  assert.equal(plan(['packages/shared/src/x.ts']).unit, 'all');
});

for (const file of [
  'pnpm-lock.yaml',
  'package.json',
  'tsconfig.base.json',
  'eslint.config.mjs',
  'apps/api/prisma/schema.prisma',
  'supabase/config.toml',
  'apps/web/package.json',
  'apps/api/jest.config.cjs',
  'apps/web/vitest.config.ts',
]) {
  test(`${file} roda tudo`, () => {
    assert.equal(plan([file]).unit, 'all');
  });
}

test('--all roda tudo, inclusive todos os e2e', () => {
  const p = plan([], { all: true });
  assert.equal(p.unit, 'all');
  assert.equal(p.e2e, 'all');
});

test('specs passados entram, com o health', () => {
  assert.deepEqual(plan([], { e2eSpecs: ['e2e/board.spec.ts'] }).e2e, [
    'e2e/board.spec.ts',
    'e2e/health.spec.ts',
  ]);
});

test('spec repetido ou o próprio health não duplica', () => {
  assert.deepEqual(
    plan([], { e2eSpecs: ['e2e/health.spec.ts', 'e2e/board.spec.ts', 'e2e/board.spec.ts'] }).e2e,
    ['e2e/health.spec.ts', 'e2e/board.spec.ts'],
  );
});

test('sem specs: e2e fica para o CI', () => {
  assert.equal(plan(['apps/web/src/a.tsx']).e2e, null);
});

test('lint, typecheck e build sempre completos', () => {
  const p = plan([]);
  assert.deepEqual([p.lint, p.typecheck, p.build], [true, true, true]);
});

test('config em qualquer pasta roda tudo', () => {
  for (const file of [
    'apps/api/tsconfig.json',
    'apps/web/vite.config.ts',
    'apps/api/nest-cli.json',
    'apps/web/src/test/setup.ts',
    'apps/api/test/support/auth.ts',
    'pnpm-workspace.yaml',
  ]) {
    assert.equal(plan([file]).unit, 'all', file);
  }
});

test('apoio do e2e muda: roda todos os e2e', () => {
  for (const file of [
    'e2e/support/db.ts',
    'playwright.config.ts',
    'apps/api/test/support/auth.ts',
  ]) {
    assert.equal(plan([file]).e2e, 'all', file);
  }
});

test('spec de e2e alterado entra sozinho, com o health', () => {
  assert.deepEqual(plan(['e2e/board.spec.ts']).e2e, ['e2e/board.spec.ts', 'e2e/health.spec.ts']);
});

test('arquivo movido para fora do shared ainda conta como shared (caminho antigo presente)', () => {
  assert.equal(plan(['packages/shared/src/x.ts', 'apps/web/src/x.ts']).unit, 'all');
});
