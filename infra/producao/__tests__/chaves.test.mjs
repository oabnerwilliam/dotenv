import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import {
  escreverEnv,
  gerarSegredos,
  preencherEnv,
  reemitirChaveDeServico,
  reemitirNoArquivo,
  validadeDaChave,
} from '../chaves.mjs';

const UM_DIA = 86400;
const MODELO = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');

const chaveDe = (env) => JSON.parse(env.GOTRUE_JWT_KEYS)[0];

function lerJwt(token) {
  const [cabecalho, corpo, assinatura] = token.split('.');
  const ler = (parte) => JSON.parse(Buffer.from(parte, 'base64url').toString());
  return { cabecalho: ler(cabecalho), claims: ler(corpo), assinado: `${cabecalho}.${corpo}`, assinatura };
}

/** O token confere com a parte pública da chave de assinatura? É o que o GoTrue faz. */
function assinaturaValida(token, env) {
  const { kty, crv, x, y } = chaveDe(env);
  const { assinado, assinatura } = lerJwt(token);
  return verify(
    'sha256',
    Buffer.from(assinado),
    { key: createPublicKey({ key: { kty, crv, x, y }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
    Buffer.from(assinatura, 'base64url'),
  );
}

function pastaTemporaria(t) {
  const pasta = mkdtempSync(join(tmpdir(), 'chaves-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

test('a chave de servico e verificada pela parte publica e vale um ano', () => {
  const segredos = gerarSegredos();
  const { cabecalho, claims } = lerJwt(segredos.SUPABASE_SECRET_KEY);

  assert.equal(assinaturaValida(segredos.SUPABASE_SECRET_KEY, segredos), true);
  assert.equal(cabecalho.alg, 'ES256');
  assert.equal(cabecalho.kid, chaveDe(segredos).kid);
  assert.equal(claims.role, 'service_role');
  assert.equal(claims.exp - claims.iat, 365 * UM_DIA);
});

test('a chave privada serve para assinar', () => {
  const chave = chaveDe(gerarSegredos());

  assert.ok(chave.d);
  assert.equal(chave.crv, 'P-256');
  assert.equal(chave.alg, 'ES256');
  assert.ok(chave.key_ops.includes('sign'));
});

test('a chave que cifra as conexoes tem 32 bytes', () => {
  assert.equal(Buffer.from(gerarSegredos().CONNECTION_ENCRYPTION_KEY, 'base64').length, 32);
});

test('cada geracao e unica', () => {
  const primeira = gerarSegredos();
  const segunda = gerarSegredos();

  for (const nome of Object.keys(primeira)) assert.notEqual(primeira[nome], segunda[nome], nome);
  assert.notEqual(chaveDe(primeira).kid, chaveDe(segunda).kid);
});

test('o modelo nao traz valor em nenhum segredo', () => {
  const modelo = parseEnv(MODELO);

  for (const nome of Object.keys(gerarSegredos())) assert.equal(modelo[nome], '', nome);
});

test('o modelo preenchido e lido de volta sem perder as chaves', () => {
  const segredos = gerarSegredos();
  const lido = parseEnv(preencherEnv(MODELO, segredos));

  for (const [nome, valor] of Object.entries(segredos)) assert.equal(lido[nome], valor, nome);
  // O que é da pessoa continua em branco.
  assert.equal(lido.DOMINIO, '');
});

test('um segredo sem linha no modelo e erro', () => {
  assert.throws(() => preencherEnv('OUTRA=\n', { POSTGRES_PASSWORD: 'x' }), /POSTGRES_PASSWORD/);
});

test('nao sobrescreve um env existente', (t) => {
  const caminho = join(pastaTemporaria(t), '.env');
  writeFileSync(caminho, 'JA=existia\n');

  assert.throws(() => escreverEnv(caminho, MODELO), /já existe/);
  assert.equal(readFileSync(caminho, 'utf8'), 'JA=existia\n');
});

test('cria o env com os segredos', (t) => {
  const caminho = join(pastaTemporaria(t), '.env');

  escreverEnv(caminho, MODELO);

  assert.equal(parseEnv(readFileSync(caminho, 'utf8')).SUPABASE_SECRET_KEY.split('.').length, 3);
});

for (const [nome, fim] of [
  ['LF', '\n'],
  ['CRLF', '\r\n'],
]) {
  test(`reemitir troca so a linha da chave de servico (${nome})`, () => {
    const antes = preencherEnv(MODELO.replace(/\r?\n/g, fim), gerarSegredos({ agora: 0 }))
      // Um segredo digitado pela pessoa, com `$`.
      .replace("GOOGLE_CLIENT_SECRET=''", "GOOGLE_CLIENT_SECRET='a$b$1'");

    const { texto, expiraEm } = reemitirChaveDeServico(antes, { agora: Date.UTC(2030, 0, 1) });

    const linhasAntes = antes.split(fim);
    const linhasDepois = texto.split(fim);
    const mudaram = linhasDepois.filter((linha, i) => linha !== linhasAntes[i]);
    assert.equal(linhasDepois.length, linhasAntes.length);
    assert.equal(mudaram.length, 1);
    assert.match(mudaram[0], /^SUPABASE_SECRET_KEY='/);
    assert.ok(!mudaram[0].includes('\r'));

    const env = parseEnv(texto);
    assert.equal(assinaturaValida(env.SUPABASE_SECRET_KEY, env), true);
    assert.equal(lerJwt(env.SUPABASE_SECRET_KEY).cabecalho.kid, chaveDe(env).kid);
    assert.equal(expiraEm.toISOString(), '2031-01-01T00:00:00.000Z');
    assert.equal(validadeDaChave(env.SUPABASE_SECRET_KEY).getTime(), expiraEm.getTime());
  });
}

test('reemitir sem a chave de assinatura e erro claro', () => {
  assert.throws(() => reemitirChaveDeServico(MODELO), /GOTRUE_JWT_KEYS/);
});

test('reemitir grava o arquivo inteiro de uma vez: se falhar, os segredos continuam la', (t) => {
  const caminho = join(pastaTemporaria(t), '.env');
  const antes = preencherEnv(MODELO, gerarSegredos({ agora: 0 }));
  writeFileSync(caminho, antes);
  // Uma pasta no lugar do arquivo temporario faz a gravacao falhar antes de tocar no .env.
  mkdirSync(`${caminho}.novo`);

  assert.throws(() => reemitirNoArquivo(caminho));
  assert.equal(readFileSync(caminho, 'utf8'), antes);

  rmSync(`${caminho}.novo`, { recursive: true });
  reemitirNoArquivo(caminho);
  assert.notEqual(readFileSync(caminho, 'utf8'), antes);
  assert.equal(existsSync(`${caminho}.novo`), false);
});
