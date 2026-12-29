import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { suiteReason } from '../lib/suite-guard.mjs';

const FULL = [
  'pnpm test',
  'pnpm run test',
  'pnpm -r --workspace-concurrency=1 run test',
  'pnpm --filter @env/web test',
  'pnpm codegen && pnpm test',
  'cd apps/web && pnpm exec vitest run',
  'pnpm test > saida.log 2>&1; rc=$?',
  'timeout 600 pnpm test',
  'time pnpm test',
  'pnpm test:e2e',
  'pnpm exec playwright test',
  'npx playwright test --headed',
  'pnpm exec vitest run',
  'pnpm --filter @env/web exec vitest run --maxWorkers=3',
  'vitest run --changed origin/main',
  'vitest run src/',
  'jest --runInBand',
  'jest --changedSince=origin/main',
  'VITEST_MAX_WORKERS=3 pnpm test',
  'pnpm gates --all',
  'pnpm gates --all e2e/board.spec.ts',
  'node scripts/gates-changed.mjs --all',
  // PowerShell e bash: a suíte dentro de bloco, atribuição ou laço.
  'pnpm codegen; if ($?) { pnpm test }',
  '$out = pnpm test 2>&1',
  'out=$(pnpm test 2>&1)',
  'for i in 1 2; do pnpm test; done',
  '{ pnpm test; }',
  'cd "d:\\ABNER\\dotenv\\"; pnpm test',
  'pnpm -r run --workspace-concurrency=1 test',
  // O valor de uma opção não é filtro de arquivo.
  'pnpm test:e2e --retries 0',
  'pnpm exec playwright test --timeout 60000 --max-failures 1',
  'pnpm exec vitest run --bail 1 --retry 2',
  'pnpm test:e2e --trace on',
  'pnpm exec vitest run *>&1',
  'corepack pnpm test',
  'npx -y vitest run',
];

const PARTIAL = [
  'pnpm gates',
  'pnpm gates e2e/board.spec.ts',
  'pnpm gates:test',
  'pnpm exec vitest run src/lib/__tests__/x.test.ts',
  'vitest run src\\lib\\__tests__\\x.test.ts',
  'vitest run src/features/board/',
  'jest --runInBand test/board.int-spec.ts',
  'jest --runInBand --runTestsByPath test/board.int-spec.ts',
  'pnpm --filter @env/api exec jest board',
  'pnpm test:e2e e2e/board.spec.ts',
  'pnpm exec playwright test e2e/board.spec.ts',
  'pnpm exec playwright install chromium',
  'node --test "scripts/__tests__/*.test.mjs"',
  'git commit -m "roda pnpm test no CI"',
  'grep -r "pnpm test" docs',
  'gh pr create --body "antes; pnpm test && pnpm build"',
  'pnpm lint',
  'pnpm build',
  'git commit -m "diz \\"pnpm test\\" no corpo"',
  'if ($?) { pnpm gates }',
  'pnpm test:e2e --retries 0 e2e/board.spec.ts',
];

for (const command of FULL) {
  test(`pergunta: ${command}`, () => assert.equal(typeof suiteReason(command), 'string'));
}

for (const command of PARTIAL) {
  test(`calado: ${command}`, () => assert.equal(suiteReason(command), null));
}

const hook = fileURLToPath(new URL('../../.claude/hooks/suite-guard.mjs', import.meta.url));
const runHook = (input) => spawnSync('node', [hook], { input, encoding: 'utf8' });

test('o hook pede confirmação para a suíte completa', () => {
  const r = runHook(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'pnpm test' } }));
  assert.equal(r.status, 0);
  const { hookSpecificOutput } = JSON.parse(r.stdout);
  assert.equal(hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(hookSpecificOutput.permissionDecision, 'ask');
  assert.match(hookSpecificOutput.permissionDecisionReason, /pnpm test/);
});

test('o hook fica calado para outro comando e para entrada ilegível', () => {
  for (const input of [
    JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'pnpm lint' } }),
    JSON.stringify({ tool_name: 'Read', tool_input: {} }),
    'isto não é json',
  ]) {
    const r = runHook(input);
    assert.deepEqual([r.status, r.stdout], [0, ''], input);
  }
});
