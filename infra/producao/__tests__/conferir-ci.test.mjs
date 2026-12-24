import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { conferirCi, consultarGitHub } from '../conferir-ci.mjs';

const COMMIT = 'a'.repeat(40);
const PONTA = 'b'.repeat(40);
const PAI = 'c'.repeat(40);

const VERDE = { status: 'completed', conclusion: 'success', run_attempt: 1 };
const VERMELHO = { status: 'completed', conclusion: 'failure', run_attempt: 1 };
const RODANDO = { status: 'in_progress', conclusion: null, run_attempt: 1 };

const PR = {
  number: 149,
  merged_at: '2026-01-01T00:00:00Z',
  merge_commit_sha: COMMIT,
  base: { ref: 'main' },
  head: { sha: PONTA },
};

/**
 * Um GitHub de mentira, pelo caminho pedido. Por padrão é o caso que se quer liberar: CI da `main`
 * rodando, PR em dia, mergeado com o mesmo conteúdo e com o CI verde.
 */
function github({
  main = RODANDO,
  pulls = [PR],
  arvore = 't1',
  arvoreDaPonta = 't1',
  atrasado = 0,
  doPr = VERDE,
} = {}) {
  const pedidos = [];
  const execucoes = (execucao) => ({ workflow_runs: execucao ? [execucao] : [] });
  const respostas = {
    [`actions/workflows/ci.yml/runs?head_sha=${COMMIT}&event=push&branch=main&per_page=1`]:
      execucoes(main),
    [`commits/${COMMIT}/pulls`]: pulls,
    [`git/commits/${COMMIT}`]: { tree: { sha: arvore }, parents: [{ sha: PAI }] },
    [`git/commits/${PONTA}`]: { tree: { sha: arvoreDaPonta } },
    [`compare/${PAI}...${PONTA}?per_page=1`]: { behind_by: atrasado },
    [`actions/workflows/ci.yml/runs?head_sha=${PONTA}&event=pull_request&per_page=1`]:
      execucoes(doPr),
  };
  const consultar = async (caminho) => {
    pedidos.push(caminho);
    assert.ok(caminho in respostas, `pedido inesperado: ${caminho}`);
    return respostas[caminho];
  };
  return { consultar, pedidos };
}

const conferir = (opcoes) => conferirCi(COMMIT, github(opcoes).consultar);

test('o CI da main verde basta, sem olhar o PR', async () => {
  const { consultar, pedidos } = github({ main: VERDE });
  assert.deepEqual(await conferirCi(COMMIT, consultar), { por: 'main' });
  assert.equal(pedidos.length, 1);
});

test('CI da main vermelho ou cancelado recusa, mesmo com o PR verde', async () => {
  await assert.rejects(conferir({ main: VERMELHO }), /CI da main .*failure/);
  await assert.rejects(
    conferir({ main: { ...VERDE, conclusion: 'cancelled' } }),
    /CI da main .*cancelled/,
  );
});

test('CI da main sendo rodado de novo recusa: a falha anterior não some', async () => {
  for (const status of ['queued', 'in_progress']) {
    await assert.rejects(
      conferir({ main: { ...RODANDO, status, run_attempt: 2 } }),
      /rodado de novo/,
    );
  }
});

test('sem o resultado da main, vale o CI do PR com o mesmo conteúdo', async () => {
  for (const main of [RODANDO, null]) {
    assert.deepEqual(await conferir({ main }), { por: 'pr', numero: 149 });
  }
});

test('recusa o commit que não é o merge de um PR para a main', async () => {
  for (const pulls of [
    [],
    [{ ...PR, merged_at: null }],
    [{ ...PR, base: { ref: 'outra' } }],
    [{ ...PR, merge_commit_sha: PONTA }],
  ]) {
    await assert.rejects(conferir({ pulls }), /não veio de um PR/);
  }
});

test('recusa quando o conteúdo da main difere do testado no PR', async () => {
  await assert.rejects(conferir({ arvoreDaPonta: 't2' }), /difere do PR #149/);
});

test('recusa o PR que estava atrás da main: o CI dele testou outra mistura', async () => {
  await assert.rejects(conferir({ atrasado: 1 }), /PR #149 estava desatualizado/);
});

test('recusa quando a última execução do CI no PR não está verde', async () => {
  for (const doPr of [VERMELHO, RODANDO, null]) {
    await assert.rejects(conferir({ doPr }), /CI do PR #149 não está verde/);
  }
});

test('toda recusa diz para esperar o CI da main', async () => {
  await assert.rejects(conferir({ pulls: [] }), /Espere o CI da main/);
});

test('resposta sem o campo esperado recusa', async () => {
  for (const vazia of [{}, []]) {
    await assert.rejects(conferirCi(COMMIT, async () => vazia));
  }
  await assert.rejects(conferir({ arvore: null, arvoreDaPonta: null }), /difere/);
});

test('como programa, sem as variáveis, sai com 1 e anota o erro', () => {
  const { status, stdout } = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('../conferir-ci.mjs', import.meta.url))],
    { encoding: 'utf8', env: { ...process.env, COMMIT: '', REPOSITORIO: '', GH_TOKEN: '' } },
  );
  assert.equal(status, 1, stdout);
  assert.match(stdout, /^::error::Faltam COMMIT, REPOSITORIO ou GH_TOKEN/);
});

test('consultarGitHub pede a API do repositório com o token', async () => {
  const consultar = consultarGitHub('acme/app', 'ghs_ficticio', async (url, opcoes) => {
    assert.equal(url, 'https://api.github.com/repos/acme/app/git/commits/abc');
    assert.equal(opcoes.headers.Authorization, 'Bearer ghs_ficticio');
    return { status: 200, json: async () => ({ tree: { sha: 't1' } }) };
  });
  assert.deepEqual(await consultar('git/commits/abc'), { tree: { sha: 't1' } });
});

test('na dúvida, recusa: erro ou limite de uso da API não passa', async () => {
  for (const status of [403, 404, 429, 500]) {
    const consultar = consultarGitHub('acme/app', 'x', async () => ({ status }));
    await assert.rejects(consultar('commits/abc/pulls'), new RegExp(`GitHub respondeu ${status}`));
  }
});
