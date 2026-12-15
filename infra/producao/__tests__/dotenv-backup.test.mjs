import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const noWindows = process.platform === 'win32';
const barras = (caminho) => caminho.replaceAll('\\', '/');
// `C:/x` vira `/c/x`: o bash do Windows separa o PATH por ":", e o `C:` o quebraria.
const paraBash = (caminho) => barras(caminho).replace(/^([A-Za-z]):/, (_, letra) => `/${letra.toLowerCase()}`);
const SCRIPT = barras(fileURLToPath(new URL('../dotenv-backup.sh', import.meta.url)));
const RECIPIENTE = 'age1qyqszqgpqyqszqgpqyqszqgpqyqszqgpqyqszqgpqyqszqgpqyqs3290gq';
const DESTINO = 'dotenv:balde-ficticio/copias';
const PING = 'https://ping.acme.example/segredo-do-ping';
const DUMP = 'DUMP-FICTICIO com pessoa@acme.example';

// No Windows, o bash do Git: o `bash` do PATH pode ser o do WSL.
const BASH = noWindows
  ? resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe')
  : 'bash';

// O docker de mentira só sabe o `pg_dump`: escreve um dump fictício na saída padrão.
const DOCKER_FALSO = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_DIR/chamadas-docker"
if [[ "$*" == *pg_dump* ]]; then
  if [ -z "\${FAKE_DUMP_VAZIO:-}" ]; then printf '%s' "$FAKE_DUMP"; fi
  if [[ "\${FAKE_FALHA:-}" == *pg_dump* ]]; then echo 'erro do pg_dump falso' >&2; exit 1; fi
fi
exit 0
`;

// O age de mentira "cifra" em base64, para o teste achar texto claro onde ele não pode estar.
const AGE_FALSO = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_DIR/chamadas-age"
destino=''
recipiente=''
while [ $# -gt 0 ]; do
  case $1 in
    -o) destino=$2; shift 2 ;;
    -r) recipiente=$2; shift 2 ;;
    *) shift ;;
  esac
done
{ printf 'AGE:%s\\n' "$recipiente"; base64; } > "$destino"
if [[ "\${FAKE_FALHA:-}" == *age* ]]; then exit 1; fi
exit 0
`;

// O rclone de mentira usa uma pasta como se fosse o balde (tudo depois do ":" do destino).
const RCLONE_FALSO = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_DIR/chamadas-rclone"
caminho() { echo "$FAKE_DIR/balde/\${1#*:}"; }
if [[ "\${FAKE_FALHA:-}" == *"$1"* ]]; then echo 'erro do rclone falso' >&2; exit 1; fi
if [ -n "\${FAKE_FALHA_ARGS:-}" ] && [[ "$*" == *"$FAKE_FALHA_ARGS"* ]]; then echo 'erro do rclone falso' >&2; exit 1; fi
case $1 in
  copyto)
    if [[ $2 == *:* ]]; then origem=$(caminho "$2"); else origem=$2; fi
    mkdir -p "$(dirname "$(caminho "$3")")"
    cp "$origem" "$(caminho "$3")"
    ;;
  lsf)
    if [ -n "\${FAKE_LSF_VAZIO:-}" ]; then exit 0; fi
    [ -e "$(caminho "$2")" ] || exit 3
    for item in "$(caminho "$2")"/* "$(caminho "$2")"; do
      if [ -f "$item" ]; then basename "$item"; fi
    done | sort -u
    ;;
esac
exit 0
`;

const CURL_FALSO = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_DIR/chamadas-curl"
exit 0
`;

const temporarias = [];
after(() => {
  for (const pasta of temporarias) rmSync(pasta, { recursive: true, force: true });
});

function executavel(arquivo, texto) {
  writeFileSync(arquivo, texto);
  chmodSync(arquivo, 0o755);
}

/** A VPS de mentira: repositório, estado, conf e os quatro programas falsos no PATH. */
// Os testes rodam como uma pessoa comum, que pode apontar a conf e o dia por variável. Como `root` (na
// VPS) o script ignora as duas: o ambiente de quem chamou não escolhe a configuração. Isso não tem
// teste, porque exigiria `id -u` igual a 0; o `if` fica no começo do script, à vista.
function montar({ conf = {}, ocupado = false } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'dotenv-backup-'));
  temporarias.push(raiz);
  const fake = join(raiz, 'fake');
  const repo = join(raiz, 'repo');
  const estado = join(raiz, 'estado');
  const trabalho = join(raiz, 'tmp');
  for (const pasta of [fake, join(repo, 'infra/producao'), trabalho]) mkdirSync(pasta, { recursive: true });
  writeFileSync(join(repo, 'infra/producao/compose.yml'), 'name: env-producao\n');
  executavel(join(fake, 'docker'), DOCKER_FALSO);
  executavel(join(fake, 'age'), AGE_FALSO);
  executavel(join(fake, 'rclone'), RCLONE_FALSO);
  executavel(join(fake, 'curl'), CURL_FALSO);
  // Um `flock` que não consegue a trava. Sem ele vale o do sistema, que o Git Bash não tem.
  if (ocupado) executavel(join(fake, 'flock'), '#!/usr/bin/env bash\nexit 1\n');

  const valores = {
    REPO: barras(repo),
    ESTADO: barras(estado),
    AGE_RECIPIENTE: RECIPIENTE,
    DESTINO,
    TAMANHO_MINIMO: '100',
    ...conf,
  };
  const arquivoConf = join(raiz, 'dotenv-backup.conf');
  const texto = Object.entries(valores)
    .filter(([, valor]) => valor !== null)
    .map(([chave, valor]) => `${chave}=${valor}`)
    .join('\n');
  writeFileSync(arquivoConf, `${texto}\n`);

  const ler = (arquivo) => (existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '');
  const linhas = (arquivo) => ler(arquivo).split('\n').filter(Boolean);
  const lista = (pasta) => (existsSync(pasta) ? readdirSync(pasta) : []);

  function rodar({ variaveis = {} } = {}) {
    // O PATH muda por dentro do bash: o do Windows põe o `/mingw64/bin` na frente do que vem de fora,
    // e o `curl` verdadeiro passaria na frente do falso.
    const resultado = spawnSync(BASH, ['-c', 'PATH="$FAKE_BIN:$PATH"; exec "$BASH" "$0"', SCRIPT], {
      encoding: 'utf8',
      env: {
        ...process.env,
        FAKE_BIN: paraBash(fake),
        TMPDIR: barras(trabalho),
        FAKE_DIR: barras(fake),
        FAKE_DUMP: DUMP,
        DOTENV_BACKUP_CONF: barras(arquivoConf),
        DOTENV_BACKUP_DIA: '2',
        ...variaveis,
      },
    });
    return { ...resultado, saida: resultado.stdout + resultado.stderr };
  }

  return {
    rodar,
    docker: () => linhas(join(fake, 'chamadas-docker')),
    age: () => linhas(join(fake, 'chamadas-age')),
    rclone: () => linhas(join(fake, 'chamadas-rclone')),
    curl: () => linhas(join(fake, 'chamadas-curl')),
    diarios: () => lista(join(fake, 'balde/balde-ficticio/copias/diario')),
    semanais: () => lista(join(fake, 'balde/balde-ficticio/copias/semanal')),
    balde: (caminho) => ler(join(fake, 'balde/balde-ficticio/copias', caminho)),
    ultimoSucesso: () => ler(join(estado, 'ultimo-sucesso')),
    sobrasNoTmp: () => lista(trabalho),
    /** Tudo o que o script escreveu em disco, para procurar texto claro. */
    textoNoDisco: () =>
      [
        ...lista(join(fake, 'balde/balde-ficticio/copias/diario')).map((nome) => join(fake, 'balde/balde-ficticio/copias/diario', nome)),
        ...lista(estado).map((nome) => join(estado, nome)),
      ]
        .map((arquivo) => ler(arquivo))
        .join('\n'),
  };
}

test('faz o dump, cifra com a chave pública e envia para diario/', () => {
  const vps = montar();
  const resultado = vps.rodar();
  assert.equal(resultado.status, 0, resultado.saida);

  const [arquivo, ...outros] = vps.diarios();
  assert.deepEqual(outros, []);
  assert.match(arquivo, /^dotenv-\d{8}T\d{6}Z\.dump\.age$/);
  assert.match(vps.balde(`diario/${arquivo}`), new RegExp(`^AGE:${RECIPIENTE}\n`));
  assert.match(resultado.stdout, /✔/);

  // O pg_dump roda no contêiner `db`, em formato próprio (-Fc), com o compose do repositório.
  const [chamada, ...mais] = vps.docker();
  assert.deepEqual(mais, []);
  assert.match(chamada, /^compose -f .*infra\/producao\/compose\.yml exec -T db pg_dump -U postgres -Fc postgres$/);
});

// O que se prova aqui é o estado final (o tmp é apagado ao sair); que o dump não passa pelo disco
// é estrutural, e o teste seguinte confere o pipe no próprio script.
test('só texto cifrado chega ao balde e ao estado, e não sobra nada no tmp', () => {
  const vps = montar();
  const resultado = vps.rodar();
  assert.equal(resultado.status, 0, resultado.saida);
  assert.doesNotMatch(vps.textoNoDisco(), /pessoa@acme\.example/);
  assert.match(vps.textoNoDisco(), /AGE:/);
  assert.deepEqual(vps.sobrasNoTmp(), []);
});

test('o pg_dump segue direto para o age, sem arquivo no meio', () => {
  const script = readFileSync(SCRIPT, 'utf8');
  assert.match(script, /pg_dump [^\n]*<\/dev\/null \|\n\s+age -r /);
});

test('registra o último sucesso só depois de enviar', () => {
  const vps = montar();
  assert.equal(vps.rodar().status, 0);
  const [arquivo] = vps.diarios();
  assert.match(vps.ultimoSucesso(), new RegExp(`^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z ${arquivo}\n$`));
});

test('aos domingos copia também para semanal/, dentro do balde', () => {
  const vps = montar();
  const resultado = vps.rodar({ variaveis: { DOTENV_BACKUP_DIA: '7' } });
  assert.equal(resultado.status, 0, resultado.saida);
  const [arquivo] = vps.diarios();
  assert.deepEqual(vps.semanais(), [arquivo]);
  assert.ok(vps.rclone().some((chamada) => chamada === `copyto ${DESTINO}/diario/${arquivo} ${DESTINO}/semanal/${arquivo}`));
});

test('nos outros dias não cria semanal/', () => {
  const vps = montar();
  assert.equal(vps.rodar().status, 0);
  assert.deepEqual(vps.semanais(), []);
});

test('a retenção (14 dias e 8 semanas) roda depois de conferir o envio', () => {
  const vps = montar();
  assert.equal(vps.rodar().status, 0);
  const chamadas = vps.rclone();
  const verbos = chamadas.map((chamada) => chamada.split(' ')[0]);
  assert.deepEqual(verbos, ['copyto', 'lsf', 'delete', 'delete']);
  assert.equal(chamadas[2], `delete ${DESTINO}/diario --min-age 14d`);
  assert.equal(chamadas[3], `delete ${DESTINO}/semanal --min-age 56d`);
});

test('envio que falha não apaga nada, não registra sucesso e avisa o ping', () => {
  const vps = montar({ conf: { BACKUP_PING_URL: PING } });
  const resultado = vps.rodar({ variaveis: { FAKE_FALHA: 'copyto' } });
  assert.notEqual(resultado.status, 0);
  assert.ok(vps.rclone().every((chamada) => !chamada.startsWith('delete')));
  assert.equal(vps.ultimoSucesso(), '');
  assert.deepEqual(vps.sobrasNoTmp(), []);
  assert.deepEqual(vps.curl().map((chamada) => chamada.split(' ').at(-1)), [`${PING}/fail`]);
});

test('o envio que não aparece no balde não apaga nada e não conta como sucesso', () => {
  for (const variaveis of [{ FAKE_FALHA: 'lsf' }, { FAKE_LSF_VAZIO: '1' }]) {
    const vps = montar({ conf: { BACKUP_PING_URL: PING } });
    const resultado = vps.rodar({ variaveis });
    assert.notEqual(resultado.status, 0, JSON.stringify(variaveis));
    assert.match(resultado.stderr, /não apareceu no balde/, JSON.stringify(variaveis));
    assert.ok(vps.rclone().every((chamada) => !chamada.startsWith('delete')), JSON.stringify(variaveis));
    assert.equal(vps.ultimoSucesso(), '');
    assert.deepEqual(vps.curl().map((chamada) => chamada.split(' ').at(-1)), [`${PING}/fail`]);
  }
});

test('a cópia semanal que falha no domingo não apaga nada e não conta como sucesso', () => {
  const vps = montar();
  const resultado = vps.rodar({ variaveis: { DOTENV_BACKUP_DIA: '7', FAKE_FALHA_ARGS: '/semanal/' } });
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.stderr, /para semanal\//);
  assert.ok(vps.rclone().every((chamada) => !chamada.startsWith('delete')));
  assert.equal(vps.ultimoSucesso(), '');
});

test('uma limpeza que falha (chave sem permissão de apagar) só avisa: o backup foi feito', () => {
  const vps = montar({ conf: { BACKUP_PING_URL: PING } });
  const resultado = vps.rodar({ variaveis: { FAKE_FALHA: 'delete' } });
  assert.equal(resultado.status, 0, resultado.saida);
  assert.match(resultado.stderr, /não consegui limpar diario\//);
  assert.match(vps.ultimoSucesso(), /dotenv-/);
  assert.deepEqual(vps.curl().map((chamada) => chamada.split(' ').at(-1)), [PING]);
});

test('pg_dump que falha no meio não envia nada', () => {
  const vps = montar();
  const resultado = vps.rodar({ variaveis: { FAKE_FALHA: 'pg_dump' } });
  assert.notEqual(resultado.status, 0);
  assert.deepEqual(vps.rclone(), []);
  assert.equal(vps.ultimoSucesso(), '');
  assert.deepEqual(vps.sobrasNoTmp(), []);
});

test('dump vazio é recusado: backup de nada não conta', () => {
  const vps = montar();
  const resultado = vps.rodar({ variaveis: { FAKE_DUMP_VAZIO: '1' } });
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.saida, /pequeno demais/);
  assert.deepEqual(vps.rclone(), []);
});

test('o age que falha não envia nada', () => {
  const vps = montar();
  const resultado = vps.rodar({ variaveis: { FAKE_FALHA: 'age' } });
  assert.notEqual(resultado.status, 0);
  assert.deepEqual(vps.rclone(), []);
});

test('avisa o ping só no sucesso, e não o imprime', () => {
  const vps = montar({ conf: { BACKUP_PING_URL: PING } });
  const resultado = vps.rodar();
  assert.equal(resultado.status, 0, resultado.saida);
  assert.deepEqual(vps.curl().map((chamada) => chamada.split(' ').at(-1)), [PING]);
  assert.ok(!resultado.saida.includes('segredo-do-ping'));
});

test('sem ping configurado, não chama o curl', () => {
  const vps = montar();
  assert.equal(vps.rodar().status, 0);
  assert.deepEqual(vps.curl(), []);
});

test('recusa configuração incompleta ou chave que não é pública', () => {
  for (const conf of [
    { AGE_RECIPIENTE: null },
    { AGE_RECIPIENTE: 'AGE-SECRET-KEY-1QQQQQQQ' },
    { AGE_RECIPIENTE: 'age1; id' },
    { DESTINO: null },
    { DESTINO: 'sem-dois-pontos' },
  ]) {
    const vps = montar({ conf });
    const resultado = vps.rodar();
    assert.notEqual(resultado.status, 0, JSON.stringify(conf));
    assert.deepEqual(vps.docker(), [], JSON.stringify(conf));
    assert.ok(!resultado.saida.includes('AGE-SECRET-KEY'), 'não repete a chave');
  }
});

test('outro backup em andamento: para sem tocar em nada', () => {
  const vps = montar({ ocupado: true });
  const resultado = vps.rodar();
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.saida, /outro backup/);
  assert.deepEqual(vps.docker(), []);
});

test('não imprime o dump nem o conteúdo da conf', () => {
  const vps = montar({ conf: { BACKUP_PING_URL: PING } });
  const resultado = vps.rodar();
  assert.ok(!resultado.saida.includes('pessoa@acme.example'));
  assert.ok(!resultado.saida.includes(RECIPIENTE));
});
