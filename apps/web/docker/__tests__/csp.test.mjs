import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildCsp } from '../csp.mjs';

const SCRIPT = fileURLToPath(new URL('../csp.mjs', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'csp-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const VARS = {
  VITE_API_URL: 'https://api.acme.example',
  VITE_SUPABASE_URL: 'https://auth.acme.example',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'chave-ficticia',
  VITE_CONTATO_NOME: 'Pessoa de Exemplo',
  VITE_CONTATO_EMAIL: 'pessoa@acme.example',
};

const run = (vars) => {
  const file = join(dir, `${Math.random().toString(36).slice(2)}.caddy`);
  const result = spawnSync(process.execPath, [SCRIPT, file], {
    env: { PATH: process.env.PATH, ...vars },
    encoding: 'utf8',
  });
  return { ...result, file };
};

test('a política libera só o app, a API, o login e o avatar do Google', () => {
  assert.equal(
    buildCsp({ apiUrl: VARS.VITE_API_URL, supabaseUrl: VARS.VITE_SUPABASE_URL }),
    "default-src 'self'; style-src 'self' 'nonce-{http.request.uuid}'; " +
      "img-src 'self' https://*.googleusercontent.com; " +
      "connect-src 'self' https://api.acme.example https://auth.acme.example; " +
      "base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  );
});

test('de cada endereço fica só a origem', () => {
  const policy = buildCsp({
    apiUrl: 'https://api.acme.example/',
    supabaseUrl: 'http://127.0.0.1:54321/auth/v1',
  });

  assert.match(policy, /connect-src 'self' https:\/\/api\.acme\.example http:\/\/127\.0\.0\.1:54321;/);
});

for (const [name, apiUrl] of [
  ['ausente', undefined],
  ['vazio', ''],
  ['sem protocolo', 'api.acme.example'],
  ['que não é http', 'ftp://api.acme.example'],
]) {
  test(`recusa um endereço ${name}`, () => {
    assert.throws(
      () => buildCsp({ apiUrl, supabaseUrl: VARS.VITE_SUPABASE_URL }),
      /VITE_API_URL/,
    );
  });
}

test('grava o trecho que o Caddyfile importa', () => {
  const { status, file } = run(VARS);

  assert.equal(status, 0);
  assert.equal(
    readFileSync(file, 'utf8'),
    `header Content-Security-Policy "${buildCsp({
      apiUrl: VARS.VITE_API_URL,
      supabaseUrl: VARS.VITE_SUPABASE_URL,
    })}"\n`,
  );
});

// Sem isto o build passaria, e o app só quebraria no navegador.
for (const missing of Object.keys(VARS)) {
  test(`o build para sem ${missing}`, () => {
    const { status, stderr } = run({ ...VARS, [missing]: '' });

    assert.equal(status, 1);
    assert.match(stderr, new RegExp(missing));
  });
}

// As páginas públicas mostram o contato: publicar sem ele, ou com um que não é contato, não serve.
for (const [caso, variavel, valor] of [
  ['um nome só com espaços', 'VITE_CONTATO_NOME', '   '],
  ['um e-mail sem @', 'VITE_CONTATO_EMAIL', 'sem-arroba'],
]) {
  test(`o build para com ${caso}`, () => {
    const { status, stderr, file } = run({ ...VARS, [variavel]: valor });

    assert.equal(status, 1);
    assert.match(stderr, new RegExp(variavel));
    assert.throws(() => readFileSync(file), { code: 'ENOENT' });
  });
}
