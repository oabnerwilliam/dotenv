import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const noWindows = process.platform === 'win32';
const barras = (caminho) => caminho.replaceAll('\\', '/');
const SCRIPT = barras(fileURLToPath(new URL('../dotenv-deploy.sh', import.meta.url)));
const REGISTRO = 'ghcr.io/oabnerwilliam/dotenv';
const TOKEN = 'ghs_token-ficticio';

// No Windows, o bash do Git: o `bash` do PATH pode ser o do WSL.
const BASH = noWindows
  ? resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe')
  : 'bash';

const DOCKER_FALSO = `#!/usr/bin/env bash
pasta=''
if [ "$1" = --config ]; then pasta=$2; shift 2; fi
echo "$*" >> "$FAKE_DIR/chamadas"
case $1 in
  login)
    cat > "$pasta/config.json"
    echo "$pasta" > "$FAKE_DIR/pasta-login"
    echo 'WARNING! Your password will be stored unencrypted' >&2
    ;;
  compose)
    echo "REGISTRO=\${REGISTRO:-} TAG=\${TAG:-}" >> "$FAKE_DIR/ambiente"
    case $* in
      *' run '*) echo 'SAIDA-DA-MIGRACAO pessoa@acme.example' ;;
      *' up '*) echo 'SAIDA-DO-UP' ;;
    esac
    ;;
  image)
    if [ "$2" = ls ]; then for tag in \${FAKE_TAGS:-}; do echo "$tag"; done; fi
    ;;
esac
if [ -n "\${FAKE_FALHA:-}" ] && [[ "$*" == *"$FAKE_FALHA"* ]]; then
  echo 'erro do docker falso' >&2
  exit 1
fi
exit 0
`;

const ENV_ANTES = "DOMINIO=env.test\nPOSTGRES_PASSWORD='segredo$ficticio'\n# TAG=comentada\n";

const temporarias = [];
after(() => {
  for (const pasta of temporarias) rmSync(pasta, { recursive: true, force: true });
});

const escrever = (arquivo, texto) => writeFileSync(arquivo, texto);

/** Uma origem com duas versões na main (e um commit fora dela), o clone da VPS e o docker falso. */
function montar({ env = ENV_ANTES, caminhoDoLog = 'deploy.log', ocupado = false } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'dotenv-deploy-'));
  temporarias.push(raiz);
  const origem = join(raiz, 'origem');
  const repo = join(raiz, 'vps');
  const fake = join(raiz, 'fake');
  const gitconfig = join(raiz, 'gitconfig');
  escrever(gitconfig, '[user]\n\tname = Teste\n\temail = teste@acme.example\n');

  const ambiente = { ...process.env, GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (pasta, ...args) =>
    execFileSync('git', ['-C', pasta, ...args], { encoding: 'utf8', env: ambiente }).trim();

  const versao = (nome) => {
    escrever(join(origem, 'infra/producao/Caddyfile'), `# ${nome}\n`);
    git(origem, 'add', '.');
    git(origem, 'commit', '-q', '-m', nome);
    return git(origem, 'rev-parse', 'HEAD');
  };

  mkdirSync(join(origem, 'infra/producao'), { recursive: true });
  git(origem, 'init', '-q', '-b', 'main');
  escrever(join(origem, '.gitignore'), '.env\n.env.*\n');
  escrever(join(origem, 'infra/producao/compose.yml'), 'name: env-producao\n');
  const v1 = versao('v1');
  git(origem, 'switch', '-q', '-c', 'outra');
  const foraDaMain = versao('fora');
  git(origem, 'switch', '-q', 'main');
  execFileSync('git', ['clone', '-q', origem, repo], { env: ambiente });
  const v2 = versao('v2');

  const arquivoEnv = join(repo, 'infra/producao/.env');
  escrever(arquivoEnv, env);

  mkdirSync(fake);
  escrever(join(fake, 'docker'), DOCKER_FALSO);
  chmodSync(join(fake, 'docker'), 0o755);
  // Um `flock` que não consegue a trava. Sem ele vale o do sistema, que o Git Bash não tem.
  if (ocupado) {
    escrever(join(fake, 'flock'), '#!/usr/bin/env bash\nexit 1\n');
    chmodSync(join(fake, 'flock'), 0o755);
  }
  const conf = join(raiz, 'dotenv-deploy.conf');
  const log = join(raiz, caminhoDoLog);
  escrever(conf, `REPO=${barras(repo)}\nLOG=${barras(log)}\n`);

  const ler = (arquivo) => (existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '');

  function rodar(entrada, { variaveis = {}, comando = ['"$0"'] } = {}) {
    const resultado = spawnSync(BASH, ['-c', `${comando.join(' ')}`, SCRIPT], {
      input: entrada,
      encoding: 'utf8',
      env: {
        ...ambiente,
        PATH: `${fake}${delimiter}${process.env.PATH}`,
        FAKE_DIR: barras(fake),
        DOTENV_DEPLOY_CONF: barras(conf),
        ...variaveis,
      },
    });
    return { ...resultado, saida: resultado.stdout + resultado.stderr };
  }

  return {
    v1,
    v2,
    foraDaMain,
    repo,
    log,
    rodar,
    publicar: (commit, opcoes) => rodar(`${commit}\n${TOKEN}\n`, opcoes),
    head: () => git(repo, 'rev-parse', 'HEAD'),
    /** A branch do clone; `HEAD` quando está solto. */
    branch: () => git(repo, 'rev-parse', '--abbrev-ref', 'HEAD'),
    env: () => ler(arquivoEnv),
    ambienteDoCompose: () => ler(join(fake, 'ambiente')).trim().split('\n').filter(Boolean),
    pastaDoLogin: () => ler(join(fake, 'pasta-login')).trim(),
    /** As chamadas ao docker, encurtadas. */
    chamadas: () =>
      ler(join(fake, 'chamadas'))
        .split('\n')
        .filter(Boolean)
        .map((linha) => {
          if (linha.startsWith('login ')) return 'login';
          if (linha.startsWith('pull ')) return `pull ${/dotenv-(\w+):/.exec(linha)[1]}`;
          if (linha.startsWith('compose ')) {
            if (linha.includes(' pull ')) return 'pull base';
            if (linha.includes(' run ')) return 'run migrate';
            return linha.endsWith(' caddy') ? 'up caddy' : 'up';
          }
          return linha;
        }),
  };
}

test('o docker dos testes é o falso', () => {
  const vps = montar();
  const { stdout } = vps.rodar('', { comando: ['command -v docker'] });
  assert.match(stdout.trim(), /fake\/docker$/);
});

test('recusa o que não é um commit inteiro', () => {
  const vps = montar();
  for (const commit of ['', 'main', 'abc1234', 'g'.repeat(40), `${vps.v2}; id`, `${vps.v2} x`]) {
    const { status, saida } = vps.publicar(commit);
    assert.notEqual(status, 0, commit);
    assert.match(saida, /commit inteiro/, commit);
  }
  assert.deepEqual(vps.chamadas(), []);
});

test('recusa sem token', () => {
  const vps = montar();
  const { status, saida } = vps.rodar(`${vps.v2}\n`);
  assert.notEqual(status, 0);
  assert.match(saida, /token/);
  assert.deepEqual(vps.chamadas(), []);
});

test('recusa commit fora da main', () => {
  const vps = montar();
  const { status, saida } = vps.publicar(vps.foraDaMain);
  assert.notEqual(status, 0);
  assert.match(saida, /não está na main/);
  assert.equal(vps.head(), vps.v1);
  assert.deepEqual(vps.chamadas(), []);
});

test('sem imagem, não muda nada', () => {
  const vps = montar();
  const { status, saida } = vps.publicar(vps.v2, { variaveis: { FAKE_FALHA: 'dotenv-web:' } });
  assert.notEqual(status, 0);
  assert.match(saida, /imagem web/);
  assert.equal(vps.head(), vps.v1);
  assert.equal(vps.env(), ENV_ANTES);
  assert.deepEqual(vps.chamadas(), ['login', 'pull api', 'pull migrate', 'pull web']);
});

test('publica na ordem', () => {
  const vps = montar();
  const { status, saida } = vps.publicar(vps.v2);
  assert.equal(status, 0, saida);
  assert.deepEqual(
    vps.chamadas().filter((chamada) => !chamada.startsWith('image ')),
    ['login', 'pull api', 'pull migrate', 'pull web', 'pull base', 'run migrate', 'up', 'up caddy'],
  );
  assert.equal(vps.head(), vps.v2);
  assert.equal(vps.env(), `${ENV_ANTES}REGISTRO=${REGISTRO}\nTAG=${vps.v2}\n`);
  const esperado = `REGISTRO=${REGISTRO} TAG=${vps.v2}`;
  assert.deepEqual(vps.ambienteDoCompose(), Array(4).fill(esperado));
  // O que o compose escreve fica na VPS: uma conexão cortada não o derruba no meio da troca.
  assert.doesNotMatch(saida, /SAIDA-DO-UP/);
  assert.match(readFileSync(vps.log, 'utf8'), /SAIDA-DO-UP/);
  assert.match(saida, /Versão anterior: local/);
  assert.match(saida, new RegExp(`Versão nova: ${vps.v2}`));
});

test('voltar troca a versão sem repetir as linhas do .env', () => {
  const vps = montar();
  assert.equal(vps.publicar(vps.v2).status, 0);
  const { status, saida } = vps.publicar(vps.v1);
  assert.equal(status, 0, saida);
  assert.equal(vps.head(), vps.v1);
  assert.equal(vps.env(), `${ENV_ANTES}REGISTRO=${REGISTRO}\nTAG=${vps.v1}\n`);
  assert.match(saida, new RegExp(`Versão anterior: ${vps.v2}`));
});

test('migração que falha deixa a versão anterior', () => {
  const vps = montar();
  const { status, saida } = vps.publicar(vps.v2, { variaveis: { FAKE_FALHA: 'run --rm' } });
  assert.notEqual(status, 0);
  assert.match(saida, /migração falhou/);
  assert.equal(vps.head(), vps.v1);
  // Na branch de antes: a volta à mão do primeiro Deploy conta com isso.
  assert.equal(vps.branch(), 'main');
  assert.equal(vps.env(), ENV_ANTES);
  assert.ok(!vps.chamadas().includes('up'));
  // A saída da migração fica na VPS: pode ter dado do banco, e o log do GitHub é público.
  assert.doesNotMatch(saida, /SAIDA-DA-MIGRACAO/);
  assert.match(readFileSync(vps.log, 'utf8'), /SAIDA-DA-MIGRACAO/);
});

test('app que não fica saudável sai com erro', () => {
  const vps = montar();
  const { status, saida } = vps.publicar(vps.v2, {
    variaveis: { FAKE_FALHA: 'up -d --wait' },
  });
  assert.notEqual(status, 0);
  assert.match(saida, /não ficou saudável/);
  assert.match(vps.env(), new RegExp(`^TAG=${vps.v2}$`, 'm'));
  assert.equal(vps.head(), vps.v2);
});

test('repetir a versão que não subiu não manda publicar ela mesma', () => {
  const vps = montar();
  const variaveis = { FAKE_FALHA: 'up -d --wait' };
  assert.notEqual(vps.publicar(vps.v2, { variaveis }).status, 0);
  const { saida } = vps.publicar(vps.v2, { variaveis });
  assert.doesNotMatch(saida, new RegExp(`anterior \\(${vps.v2}`));
  assert.match(saida, /primeira publicação desta versão/);
});

test('proxy que não volta diz como voltar', () => {
  const vps = montar({ env: `${ENV_ANTES}TAG=${'b'.repeat(40)}\n` });
  const { status, saida } = vps.publicar(vps.v2, {
    variaveis: { FAKE_FALHA: '--force-recreate' },
  });
  assert.notEqual(status, 0);
  assert.match(saida, /o proxy não voltou/);
  assert.match(saida, new RegExp(`anterior \\(${'b'.repeat(40)}\\)`));
});

for (const [nome, falha, motivo] of [
  ['login recusado', 'login', /recusou o token/],
  ['imagem do Docker Hub que não baixa', ' pull --policy', /banco, do login ou do proxy/],
]) {
  test(`${nome}: não muda nada`, () => {
    const vps = montar();
    const { status, saida } = vps.publicar(vps.v2, { variaveis: { FAKE_FALHA: falha } });
    assert.notEqual(status, 0);
    assert.match(saida, motivo);
    assert.equal(vps.head(), vps.v1);
    assert.equal(vps.branch(), 'main');
    assert.equal(vps.env(), ENV_ANTES);
    assert.ok(!vps.chamadas().includes('run migrate'));
  });
}

test('qualquer falha antes de trocar o .env devolve o código anterior', () => {
  // O log numa pasta que não existe: falha logo depois do checkout.
  const vps = montar({ caminhoDoLog: 'nao-existe/deploy.log' });
  const { status } = vps.publicar(vps.v2);
  assert.notEqual(status, 0);
  assert.equal(vps.head(), vps.v1);
  assert.equal(vps.branch(), 'main');
  assert.equal(vps.env(), ENV_ANTES);
});

test('com outro deploy em andamento na VPS, para antes de tudo', () => {
  const vps = montar({ ocupado: true });
  const { status, saida } = vps.publicar(vps.v2);
  assert.notEqual(status, 0);
  assert.match(saida, /outro deploy em andamento/);
  assert.equal(vps.head(), vps.v1);
  assert.deepEqual(vps.chamadas(), []);
});

test('alteração local no repositório para antes de migrar', () => {
  const vps = montar();
  escrever(join(vps.repo, 'infra/producao/compose.yml'), 'name: mexido\n');
  const { status, saida } = vps.publicar(vps.v2);
  assert.notEqual(status, 0);
  assert.match(saida, /alterados/);
  assert.equal(vps.head(), vps.v1);
  assert.deepEqual(vps.chamadas(), []);
});

test('arquivo baixado continua legível com umask 077', { skip: noWindows }, () => {
  const vps = montar();
  const { status, saida } = vps.publicar(vps.v2, { comando: ['umask 077;', 'bash "$0"'] });
  assert.equal(status, 0, saida);
  assert.equal(statSync(join(vps.repo, 'infra/producao/Caddyfile')).mode & 0o777, 0o644);
});

test('não imprime o token nem o .env', () => {
  const vps = montar();
  for (const falha of ['', 'login', 'dotenv-api:', 'run --rm', 'up -d']) {
    const { saida } = vps.publicar(vps.v2, { variaveis: { FAKE_FALHA: falha } });
    assert.doesNotMatch(saida, /ghs_token|segredo|env\.test|pessoa@/, falha);
  }
});

test('não deixa a credencial no disco', () => {
  const vps = montar();
  for (const falha of ['', 'dotenv-api:']) {
    vps.publicar(vps.v2, { variaveis: { FAKE_FALHA: falha } });
    assert.ok(vps.pastaDoLogin(), falha);
    const { status } = vps.rodar('', { comando: [`test -e '${vps.pastaDoLogin()}'`] });
    assert.notEqual(status, 0, `a pasta do login ficou (${falha || 'deu certo'})`);
  }
});

test('guarda só a imagem atual e a anterior', () => {
  const velha = 'a'.repeat(40);
  const vps = montar({ env: `${ENV_ANTES}TAG=${'b'.repeat(40)}\n` });
  const tags = `${vps.v2} ${'b'.repeat(40)} ${velha}`;
  const { status, saida } = vps.publicar(vps.v2, { variaveis: { FAKE_TAGS: tags } });
  assert.equal(status, 0, saida);
  assert.deepEqual(
    vps.chamadas().filter((chamada) => chamada.startsWith('image rm')),
    ['api', 'migrate', 'web'].map((servico) => `image rm ${REGISTRO}-${servico}:${velha}`),
  );
});

test('publicar de novo a mesma versão não apaga a anterior', () => {
  const vps = montar({ env: `${ENV_ANTES}TAG=${'c'.repeat(40)}\n` });
  assert.equal(vps.publicar(vps.v2).status, 0);
  const { status } = vps.publicar(vps.v2, { variaveis: { FAKE_TAGS: 'd'.repeat(40) } });
  assert.equal(status, 0);
  assert.ok(!vps.chamadas().some((chamada) => chamada.startsWith('image rm')));
});
