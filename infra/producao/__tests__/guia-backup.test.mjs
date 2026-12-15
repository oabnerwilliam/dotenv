import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { comoTexto, PG_DUMP, PG_RESTORE } from '../backup-comandos.mjs';

const docs = fileURLToPath(new URL('../../../docs/operacao/', import.meta.url));
const ler = (nome) => readFileSync(resolve(docs, nome), 'utf8');
const GUIAS = ['backup.md', 'operacao.md', 'vps.md'];

test('o guia restaura com o mesmo comando que o smoke:stack executa', () => {
  const guia = ler('backup.md');
  assert.ok(guia.includes(`exec -T db ${comoTexto(PG_RESTORE)} /tmp/backup.dump`));
  assert.ok(guia.includes(`exec -T db ${comoTexto(PG_DUMP)}`));
});

test('o guia diz que a restauração começa num banco novo e que o .env vai junto', () => {
  const guia = ler('backup.md');
  assert.match(guia, /recém-criado pelo compose/);
  assert.match(guia, /CONNECTION_ENCRYPTION_KEY/);
  assert.match(guia, /supabase_auth_admin/);
});

test('os guias de operação não têm chave privada, e os links para outros arquivos existem', () => {
  for (const nome of GUIAS) {
    const texto = ler(nome);
    assert.doesNotMatch(texto, /AGE-SECRET-KEY-1[A-Z0-9]{20}/, nome);
    for (const [, alvo] of texto.matchAll(/\]\(((?!https?:|#)[^)\s]+?)(?:#[^)]*)?\)/g)) {
      assert.ok(existsSync(resolve(dirname(resolve(docs, nome)), alvo)), `${nome}: link para ${alvo}`);
    }
  }
});

test('os links para trechos (#…) dos guias apontam para um título que existe', () => {
  const titulo = (texto) =>
    [...texto.matchAll(/^#{1,6} (.+)$/gm)].map(([, t]) =>
      t
        .toLowerCase()
        .replace(/[`*]/g, '')
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .trim()
        .replaceAll(' ', '-'),
    );
  for (const nome of GUIAS) {
    const texto = ler(nome);
    for (const [, arquivo, ancora] of texto.matchAll(/\]\(((?:[\w.-]+\.md)?)#([^)\s]+)\)/g)) {
      const alvo = arquivo ? ler(arquivo) : texto;
      assert.ok(titulo(alvo).includes(ancora), `${nome}: #${ancora} não existe em ${arquivo || nome}`);
    }
  }
});
