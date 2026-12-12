import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { prune } from '../prune.mjs';

const root = mkdtempSync(join(tmpdir(), 'prune-'));
after(() => rmSync(root, { recursive: true, force: true }));

const store = join(root, 'node_modules', '.pnpm');
const packageDir = (id, name) => join(store, id, 'node_modules', name);

function addPackage(id, name, manifest = {}) {
  mkdirSync(packageDir(id, name), { recursive: true });
  writeFileSync(join(packageDir(id, name), 'package.json'), JSON.stringify({ name, ...manifest }));
}

/** O link que o pnpm cria. `junction` dispensa permissão especial no Windows. */
function link(target, path) {
  mkdirSync(join(path, '..'), { recursive: true });
  symlinkSync(target, path, 'junction');
}

/** O link existe, mesmo apontando para o nada. */
const hasLink = (path) => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

test('tira o que só é alcançável por dependência par opcional', () => {
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ dependencies: { '@acme/a': '1' }, devDependencies: { ferramenta: '1' } }),
  );
  addPackage('@acme+a@1', '@acme/a', {
    dependencies: { b: '1' },
    peerDependencies: { exigida: '1', cli: '1' },
    peerDependenciesMeta: { cli: { optional: true } },
  });
  addPackage('b@1', 'b', { optionalDependencies: { nativa: '1', 'de-outro-sistema': '1' } });
  addPackage('exigida@1', 'exigida');
  addPackage('nativa@1', 'nativa');
  addPackage('cli@1', 'cli', { dependencies: { pesada: '1' } });
  addPackage('pesada@1', 'pesada');
  addPackage('ferramenta@1', 'ferramenta');

  link(packageDir('@acme+a@1', '@acme/a'), join(root, 'node_modules', '@acme', 'a'));
  const siblingsOfA = join(store, '@acme+a@1', 'node_modules');
  link(packageDir('b@1', 'b'), join(siblingsOfA, 'b'));
  link(packageDir('exigida@1', 'exigida'), join(siblingsOfA, 'exigida'));
  link(packageDir('cli@1', 'cli'), join(siblingsOfA, 'cli'));
  link(packageDir('nativa@1', 'nativa'), join(store, 'b@1', 'node_modules', 'nativa'));
  link(packageDir('pesada@1', 'pesada'), join(store, 'cli@1', 'node_modules', 'pesada'));
  // A pasta de atalhos do pnpm, que não é um pacote.
  link(packageDir('pesada@1', 'pesada'), join(store, 'node_modules', 'pesada'));

  const removed = prune(root);

  assert.deepEqual(removed.sort(), ['cli@1', 'ferramenta@1', 'pesada@1']);
  for (const id of ['@acme+a@1', 'b@1', 'exigida@1', 'nativa@1']) {
    assert.ok(existsSync(join(store, id)), `${id} deveria ficar`);
  }
  // Nenhum link sobra apontando para o que saiu.
  assert.equal(hasLink(join(siblingsOfA, 'cli')), false);
  assert.equal(hasLink(join(store, 'node_modules', 'pesada')), false);
  assert.ok(existsSync(join(siblingsOfA, 'b')));
});

test('uma dependência obrigatória que não foi instalada é erro', () => {
  const broken = mkdtempSync(join(tmpdir(), 'prune-'));
  mkdirSync(join(broken, 'node_modules', '.pnpm'), { recursive: true });
  writeFileSync(join(broken, 'package.json'), JSON.stringify({ dependencies: { sumiu: '1' } }));
  try {
    assert.throws(() => prune(broken), /sumiu/);
  } finally {
    rmSync(broken, { recursive: true, force: true });
  }
});
