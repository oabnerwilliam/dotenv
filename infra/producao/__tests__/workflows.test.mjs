// Os workflows Build e Deploy só rodam pelo botão, na main: o que der para conferir, confere aqui.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PACOTES } from '../conferir-pacotes.mjs';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const ler = (caminho) => readFileSync(join(RAIZ, caminho), 'utf8').replaceAll('\r\n', '\n');
const BUILD = ler('.github/workflows/build.yml');
const DEPLOY = ler('.github/workflows/deploy.yml');

/** O bloco `run: |` do passo com este nome, sem o recuo. */
function comandos(workflow, passo) {
  const inicio = workflow.indexOf(`- name: ${passo}`);
  assert.notEqual(inicio, -1, `não achei o passo "${passo}"`);
  const [, recuo, bloco] = /\n( +)run: \|\n((?:\1 +.*\n|\n)+)/.exec(workflow.slice(inicio));
  return bloco.replaceAll(new RegExp(`^${recuo}  `, 'gm'), '');
}

/** Todos os `run:`, de bloco ou de uma linha. */
const todosOsComandos = (workflow) =>
  [...workflow.matchAll(/\n( +)(?:- )?run: (\|\n(?:\1 .*\n|\n)+|.*)/g)].map(([, , texto]) => texto);

test('os VITE_* do Build são os mesmos do compose, com o domínio do segredo', () => {
  const compose = ler('infra/producao/compose.yml');
  const esperados = [...compose.matchAll(/^ +(VITE_\w+): (.+)$/gm)].map(
    ([, nome, valor]) => `${nome}=${valor.replace('${DOMINIO}', '${{ secrets.DOMINIO }}')}`,
  );
  const usados = [...BUILD.matchAll(/^ +(VITE_\w+=.+)$/gm)].map(([, linha]) => linha);
  assert.equal(esperados.length, 3);
  assert.deepEqual(usados, esperados);
});

test('Build, script e conferência dos pacotes falam das mesmas três imagens', () => {
  const script = ler('infra/producao/dotenv-deploy.sh');
  const [, registro] = /^registro=(.+)$/m.exec(script);
  const [, servicos] = /^for servico in (.+); do$/m.exec(script);
  const nomes = servicos.split(' ').map((servico) => `${registro}-${servico}`);
  const enviadas = [...BUILD.matchAll(/^ +tags: (.+):\$\{\{ github\.sha \}\}$/gm)].map(([, n]) => n);
  assert.deepEqual(enviadas, nomes);
  assert.deepEqual(
    PACOTES.map((pacote) => `ghcr.io/${pacote}`),
    nomes,
  );
});

test('o domínio não vaza pelo que o build publica', () => {
  assert.equal(BUILD.match(/^ +provenance: false$/gm)?.length, 3);
  assert.match(BUILD, /DOCKER_BUILD_SUMMARY: 'false'/);
  assert.match(BUILD, /DOCKER_BUILD_RECORD_UPLOAD: 'false'/);
  // O front é o último e não usa o cache do Actions, que PRs de fora conseguem ler.
  const front = BUILD.slice(BUILD.indexOf('file: apps/web/Dockerfile'), BUILD.indexOf('\n  deploy:'));
  assert.doesNotMatch(front, /cache-(to|from)/);
});

test('os pacotes são conferidos antes do primeiro envio', () => {
  const conferencia = BUILD.indexOf('node infra/producao/conferir-pacotes.mjs');
  assert.ok(conferencia > 0 && conferencia < BUILD.indexOf('docker/build-push-action'));
});

for (const [segredo, aceito] of [
  ['env.test', true],
  ['', false],
  ['https://env.test', false],
  ['env.test/', false],
  ['Env.test', false],
  ['env.test\n', false],
  ['env.test:443', false],
]) {
  test(`o Build ${aceito ? 'aceita' : 'recusa'} DOMINIO = ${JSON.stringify(segredo)}`, () => {
    const passo = comandos(BUILD, 'Conferir o segredo DOMINIO');
    const [, js] = /--eval '\n([\s\S]+)\n'/.exec(passo);
    const { status, stdout } = spawnSync(
      process.execPath,
      ['--input-type=module', '--eval', js],
      { cwd: RAIZ, encoding: 'utf8', env: { ...process.env, DOMINIO: segredo } },
    );
    assert.equal(status, aceito ? 0 : 1, stdout);
    if (!aceito) assert.match(stdout, /^::error::O segredo DOMINIO/);
  });
}

test('o Build recusa commit sem CI verde', () => {
  const bash =
    process.platform === 'win32'
      ? resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe')
      : 'bash';
  const pasta = mkdtempSync(join(tmpdir(), 'workflows-'));
  try {
    writeFileSync(join(pasta, 'gh'), '#!/usr/bin/env bash\necho "$RESULTADO"\n');
    chmodSync(join(pasta, 'gh'), 0o755);
    const passo = comandos(BUILD, 'O CI deste commit passou');
    for (const [resultado, esperado] of [
      ['success', 0],
      ['failure', 1],
      ['cancelled', 1],
      ['', 1],
    ]) {
      const { status } = spawnSync(bash, ['-e', '-c', passo], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${pasta}${delimiter}${process.env.PATH}`,
          RESULTADO: resultado,
          REPOSITORIO: 'acme/app',
          COMMIT: 'a'.repeat(40),
        },
      });
      assert.equal(status, esperado, `resultado "${resultado}"`);
    }
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('o Deploy confere de fora com os itens da versão publicada', () => {
  const troca = DEPLOY.indexOf('git checkout --quiet --detach "$COMMIT"');
  const conferencia = DEPLOY.indexOf('node infra/producao/conferir-publico.mjs "$DOMINIO"');
  assert.ok(troca > 0 && conferencia > troca);
});

test('nada entra num comando por ${{ }}: só por variável de ambiente', () => {
  for (const comando of [...todosOsComandos(BUILD), ...todosOsComandos(DEPLOY)]) {
    assert.doesNotMatch(comando, /\$\{\{/);
  }
});

test('os workflows começam sem permissão nenhuma e fixam as actions por SHA', () => {
  for (const workflow of [BUILD, DEPLOY]) {
    assert.match(workflow, /^permissions: \{\}$/m);
    for (const [, acao] of workflow.matchAll(/uses: (\S+)/g)) {
      if (!acao.startsWith('./')) assert.match(acao, /@[0-9a-f]{40}$/);
    }
  }
});
