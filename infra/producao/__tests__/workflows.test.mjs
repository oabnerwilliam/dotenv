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

test('os VITE_* do Build são os mesmos do compose, com os valores dos segredos', () => {
  const compose = ler('infra/producao/compose.yml');
  const esperados = [...compose.matchAll(/^ +(VITE_\w+): (.+)$/gm)].map(
    ([, nome, valor]) => `${nome}=${valor.replace(/\$\{(\w+)(?::-)?\}/g, '${{ secrets.$1 }}')}`,
  );
  const usados = [...BUILD.matchAll(/^ +(VITE_\w+=.+)$/gm)].map(([, linha]) => linha);
  assert.equal(esperados.length, 5);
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
  test(`os workflows ${aceito ? 'aceitam' : 'recusam'} DOMINIO = ${JSON.stringify(segredo)}`, () => {
    const { status, stdout } = spawnSync(
      process.execPath,
      ['infra/producao/conferir-dominio.mjs'],
      { cwd: RAIZ, encoding: 'utf8', env: { ...process.env, DOMINIO: segredo } },
    );
    assert.equal(status, aceito ? 0 : 1, stdout);
    if (!aceito) assert.match(stdout, /^::error::O segredo DOMINIO/);
    // O log é público: a recusa não repete o valor.
    if (segredo.trim()) assert.doesNotMatch(stdout, /env\.test/i);
  });
}

test('o domínio é conferido antes de construir e antes de citar no log', () => {
  const comando = 'node infra/producao/conferir-dominio.mjs';
  const noBuild = BUILD.indexOf(comando);
  assert.ok(noBuild > 0 && noBuild < BUILD.indexOf('docker/build-push-action'));
  const noDeploy = DEPLOY.indexOf(comando);
  assert.ok(noDeploy > 0 && noDeploy < DEPLOY.indexOf('- name: Esconder os endereços do log'));
});

const BASH =
  process.platform === 'win32'
    ? resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe')
    : 'bash';

/** Roda o `run:` de um passo como o Actions roda, numa pasta temporária. */
function comPasta(usar) {
  const pasta = mkdtempSync(join(tmpdir(), 'workflows-'));
  const rodar = (passo, env, cwd = pasta) =>
    spawnSync(BASH, ['-e', '-c', passo], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  try {
    usar(pasta, rodar);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

test('o Build recusa commit sem CI verde', () => {
  comPasta((pasta, rodar) => {
    writeFileSync(join(pasta, 'gh'), '#!/usr/bin/env bash\necho "$RESULTADO"\n');
    chmodSync(join(pasta, 'gh'), 0o755);
    const passo = comandos(BUILD, 'O CI deste commit passou');
    for (const [resultado, esperado] of [
      ['success', 0],
      ['failure', 1],
      ['cancelled', 1],
      ['', 1],
    ]) {
      const { status } = rodar(passo, {
        PATH: `${pasta}${delimiter}${process.env.PATH}`,
        RESULTADO: resultado,
        REPOSITORIO: 'acme/app',
        COMMIT: 'a'.repeat(40),
      });
      assert.equal(status, esperado, `resultado "${resultado}"`);
    }
  });
});

test('o Build para antes de construir se faltar o contato', () => {
  const passo = comandos(BUILD, 'Conferir o contato');
  assert.ok(BUILD.indexOf('- name: Conferir o contato') < BUILD.indexOf('docker/build-push-action'));
  comPasta((_, rodar) => {
    for (const [CONTATO_NOME, CONTATO_EMAIL, esperado] of [
      ['Pessoa de Exemplo', 'pessoa@acme.example', 0],
      ['', 'pessoa@acme.example', 1],
      ['Pessoa de Exemplo', '', 1],
    ]) {
      const { status, stdout } = rodar(passo, { CONTATO_NOME, CONTATO_EMAIL });
      assert.equal(status, esperado, stdout);
      // O log é público: a recusa não repete os valores.
      assert.doesNotMatch(stdout, /Exemplo|acme/);
    }
  });
});

test('o Deploy para se faltar um segredo, dizendo qual', () => {
  const passo = comandos(DEPLOY, 'Conferir os segredos');
  const todos = { DOMINIO: 'a', VPS_HOST: 'b', VPS_SSH_KEY: 'c', VPS_KNOWN_HOSTS: 'd' };
  comPasta((_, rodar) => {
    assert.equal(rodar(passo, todos).status, 0);
    for (const nome of Object.keys(todos)) {
      const { status, stdout } = rodar(passo, { ...todos, [nome]: '' });
      assert.equal(status, 1, nome);
      assert.match(stdout, new RegExp(`Falta o segredo ${nome}`));
    }
  });
});

test('o Deploy só escolhe commit da main; vazio, o último dela', () => {
  const passo = comandos(DEPLOY, 'Escolher a versão');
  comPasta((pasta, rodar) => {
    const git = (...args) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@acme.example', ...args], {
        cwd: pasta,
        encoding: 'utf8',
      }).trim();
    git('init', '-q', '-b', 'main');
    const commit = (nome) => {
      git('commit', '-q', '--allow-empty', '-m', nome);
      return git('rev-parse', 'HEAD');
    };
    const primeiro = commit('v1');
    const ultimo = commit('v2');
    git('update-ref', 'refs/remotes/origin/main', ultimo);
    const fora = commit('fora');

    const escolher = (versao) => {
      const saida = join(pasta, 'saida');
      writeFileSync(saida, '');
      const { status } = rodar(passo, { VERSAO: versao, GITHUB_OUTPUT: saida.replaceAll('\\', '/') });
      return { status, saida: readFileSync(saida, 'utf8').trim() };
    };
    assert.deepEqual(escolher(''), { status: 0, saida: `commit=${ultimo}` });
    assert.deepEqual(escolher(primeiro.slice(0, 12)), { status: 0, saida: `commit=${primeiro}` });
    for (const versao of [fora, 'nao-existe', '--all']) {
      assert.deepEqual(escolher(versao), { status: 1, saida: '' }, versao);
    }
  });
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
