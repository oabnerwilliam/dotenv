// Sobe a montagem de produção inteira, do zero, com dados fictícios, e a confere de dentro da rede.
// Uso: pnpm smoke:stack. Nunca lê nem escreve o `infra/producao/.env`, e apaga tudo ao sair.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarSegredos, preencherEnv } from '../infra/producao/chaves.mjs';

const PASTA = new URL('../infra/producao/', import.meta.url);
const arquivo = (nome) => fileURLToPath(new URL(nome, PASTA));

/** O `.env` de mentira: outro domínio, outras portas (80 e 443 podem estar ocupadas) e outra tag. */
function envDeConferencia() {
  const texto = preencherEnv(readFileSync(arquivo('.env.example'), 'utf8'), {
    ...gerarSegredos(),
    DOMINIO: 'env.test',
    OWNER_EMAIL: 'dono@acme.example',
    GOOGLE_CLIENT_ID: 'ficticio.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'ficticio',
    CADDY_CERTS: 'local_certs',
  });
  return `${texto}\nPORTA_HTTP=127.0.0.1:18080\nPORTA_HTTPS=127.0.0.1:18443\nTAG=conferencia\n`;
}

const pasta = mkdtempSync(join(tmpdir(), 'env-conferencia-'));
const env = join(pasta, '.env');
writeFileSync(env, envDeConferencia(), { mode: 0o600 });

const COMPOSE = [
  'compose',
  ...['-p', 'env-conferencia'],
  ...['-f', arquivo('compose.yml')],
  ...['-f', arquivo('compose.conferir.yml')],
  ...['--env-file', env],
];

const compose = (...args) => spawnSync('docker', [...COMPOSE, ...args], { stdio: 'inherit' }).status;

const apagar = () => compose('--profile', 'conferir', 'down', '-v', '--remove-orphans');

/** A saída de um comando do Docker, lida como JSON ou texto. */
function ler(...args) {
  const resultado = spawnSync('docker', args, { encoding: 'utf8' });
  if (resultado.status !== 0) throw new Error(`docker ${args[0]}: ${resultado.stderr}`);
  return resultado.stdout.trim();
}

// O que não pode chegar à API aqui: as opcionais que o `.env` não define e o modo de teste.
const OPCIONAIS_DA_API =
  /^(AUTH_TEST_MODE|CONNECTION_ENCRYPTION_(KEY_VERSION|OLD_KEYS)|RATE_LIMIT_PER_MINUTE|ALLOW_PRIVATE_BASE_URLS|(CODE_SYNC|TRACKER_SYNC|RELEASE_CHECK)_INTERVAL_SECONDS)=/;

/**
 * A VPS baixa as imagens pelo `REGISTRO`; aqui e no CI, sem ele, são as construídas na hora.
 * Só lê o compose: falha antes de subir qualquer coisa.
 */
function conferirImagens() {
  const problemas = [];
  for (const [registro, prefixo] of [
    ['', 'env-producao'],
    ['ghcr.io/acme/app', 'ghcr.io/acme/app'],
  ]) {
    const resultado = spawnSync('docker', [...COMPOSE, 'config', '--format', 'json'], {
      encoding: 'utf8',
      env: { ...process.env, REGISTRO: registro },
    });
    if (resultado.status !== 0) throw new Error(`docker compose config: ${resultado.stderr}`);
    const { services } = JSON.parse(resultado.stdout);
    for (const servico of ['api', 'migrate', 'web']) {
      const esperada = `${prefixo}-${servico}:conferencia`;
      const { image } = services[servico];
      if (image !== esperada) problemas.push(`${servico}: imagem ${image}, esperada ${esperada}`);
    }
  }
  if (problemas.length > 0) throw new Error(`Imagens:\n  ${problemas.join('\n  ')}`);
  console.log('OK      Nome das imagens, com e sem REGISTRO');
}

/** O que só se vê de fora dos contêineres: portas, redes, privilégios e logs. */
function conferirContainers() {
  const ids = ler(...COMPOSE, 'ps', '-a', '-q').split(/\s+/);
  const problemas = [];
  const servicos = JSON.parse(ler('inspect', ...ids));

  for (const { Config, HostConfig } of servicos) {
    const nome = Config.Labels['com.docker.compose.service'];
    const exigir = (condicao, motivo) => condicao || problemas.push(`${nome}: ${motivo}`);
    const portas = Object.keys(HostConfig.PortBindings ?? {}).sort().join(' ');
    exigir(portas === (nome === 'caddy' ? '443/tcp 80/tcp' : ''), `portas publicadas: ${portas}`);
    exigir(HostConfig.SecurityOpt?.includes('no-new-privileges:true'), 'sem no-new-privileges');
    const { Type, Config: log } = HostConfig.LogConfig;
    exigir(Type === 'json-file' && log['max-size'] && log['max-file'], 'log sem rotação');

    // O `db` troca de usuário na partida e o `migrate` roda uma vez: ficam como vêm.
    if (nome === 'db' || nome === 'migrate') continue;
    exigir(HostConfig.CapDrop?.join() === 'ALL', `cap_drop: ${HostConfig.CapDrop}`);
    const dadas = (HostConfig.CapAdd ?? []).map((cap) => cap.replace('CAP_', '')).join();
    const esperadas = nome === 'web' || nome === 'caddy' ? 'NET_BIND_SERVICE' : '';
    exigir(dadas === esperadas, `cap_add: ${dadas}`);
    // O Caddy da borda é o oficial, que roda como root (sem nenhuma outra capacidade).
    if (nome !== 'caddy') exigir(Config.User && !/^(root|0)(:|$)/.test(Config.User), 'roda como root');
  }

  for (const { Config, NetworkSettings } of servicos) {
    const nome = Config.Labels['com.docker.compose.service'];
    const redes = Object.keys(NetworkSettings.Networks).join(' ');
    // O banco e a migração só na rede sem saída.
    if ((nome === 'db' || nome === 'migrate') && redes !== 'env-conferencia_dados') {
      problemas.push(`${nome}: redes ${redes}`);
    }
    if (nome !== 'api') continue;
    // O `.env` daqui não define nenhuma opcional: nenhuma pode chegar, nem vazia.
    const indevidas = Config.Env.filter((linha) => OPCIONAIS_DA_API.test(linha) || /^\w+=$/.test(linha));
    if (indevidas.length > 0) problemas.push(`api: variáveis a mais: ${indevidas.join(', ')}`);
  }

  const { services } = JSON.parse(ler(...COMPOSE, 'config', '--format', 'json'));
  const espera = services.api.depends_on.migrate?.condition;
  if (espera !== 'service_completed_successfully') {
    problemas.push(`api: não espera a migração dar certo (${espera})`);
  }

  const interna = ler('network', 'inspect', '-f', '{{.Internal}}', 'env-conferencia_dados');
  if (interna !== 'true') problemas.push('a rede dos dados tem saída para a internet');
  if (problemas.length > 0) throw new Error(`Contêineres:\n  ${problemas.join('\n  ')}`);
  console.log(`OK      Portas, redes, privilégios e logs de ${servicos.length} contêineres`);
}

try {
  conferirImagens();
  apagar();
  if (compose('up', '-d', '--build', '--wait') !== 0) throw new Error('A montagem não subiu.');
  // Antes do `conferir`, para a lista ter só os serviços da montagem.
  conferirContainers();
  if (compose('run', '--rm', 'conferir') !== 0) throw new Error('A conferência falhou.');
  console.log('\n✔ A montagem de produção passou.');
} catch (erro) {
  compose('logs', '--tail', '40');
  console.error(`\n✖ ${erro.message}`);
  process.exitCode = 1;
} finally {
  apagar();
  rmSync(pasta, { recursive: true, force: true });
}
