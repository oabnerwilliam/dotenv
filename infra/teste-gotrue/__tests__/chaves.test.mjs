import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { escreverEnv, gerarSegredos } from '../chaves.mjs';

const UM_DIA = 86400;

function chaveDe(segredos) {
  return JSON.parse(segredos.GOTRUE_JWT_KEYS)[0];
}

function lerJwt(token) {
  const [cabecalho, corpo, assinatura] = token.split('.');
  const ler = (parte) => JSON.parse(Buffer.from(parte, 'base64url').toString());
  return { cabecalho: ler(cabecalho), claims: ler(corpo), assinado: `${cabecalho}.${corpo}`, assinatura };
}

test('a chave de servico e verificada pela parte publica', () => {
  const segredos = gerarSegredos();
  const { kty, crv, x, y, kid } = chaveDe(segredos);
  const { cabecalho, claims, assinado, assinatura } = lerJwt(segredos.SERVICE_ROLE_KEY);

  const publica = createPublicKey({ key: { kty, crv, x, y }, format: 'jwk' });
  const valida = verify(
    'sha256',
    Buffer.from(assinado),
    { key: publica, dsaEncoding: 'ieee-p1363' },
    Buffer.from(assinatura, 'base64url'),
  );

  assert.equal(valida, true);
  assert.equal(cabecalho.alg, 'ES256');
  assert.equal(cabecalho.kid, kid);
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

test('cada geracao e unica', () => {
  const primeira = gerarSegredos();
  const segunda = gerarSegredos();

  for (const nome of Object.keys(primeira)) assert.notEqual(primeira[nome], segunda[nome], nome);
  assert.notEqual(chaveDe(primeira).kid, chaveDe(segunda).kid);
});

test('o env escrito e lido de volta sem perder as chaves', (t) => {
  const pasta = mkdtempSync(join(tmpdir(), 'chaves-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  const caminho = join(pasta, '.env');

  escreverEnv(caminho);
  const lido = parseEnv(readFileSync(caminho, 'utf8'));

  assert.equal(chaveDe(lido).key_ops[0], 'sign');
  assert.equal(lido.SERVICE_ROLE_KEY.split('.').length, 3);
  assert.match(lido.AUTH_DB_PASSWORD, /^[0-9a-f]{64}$/);
});

test('nao sobrescreve um env existente', (t) => {
  const pasta = mkdtempSync(join(tmpdir(), 'chaves-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  const caminho = join(pasta, '.env');
  writeFileSync(caminho, 'JA=existia\n');

  assert.throws(() => escreverEnv(caminho), /já existe/);
  assert.equal(readFileSync(caminho, 'utf8'), 'JA=existia\n');
});
