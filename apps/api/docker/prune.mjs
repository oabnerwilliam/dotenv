// Tira do resultado do `pnpm deploy` o que a API não usa para rodar. O `@prisma/client` declara o
// `prisma` (o CLI) como dependência par opcional, e o pnpm o instala junto, com o Studio, o
// TypeScript e o React atrás dele. Aqui se percorre o que é de fato alcançável a partir das
// dependências de produção, sem seguir par opcional, e o resto é apagado.
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const readManifest = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));

/** Como o Node resolve: o `node_modules` mais próximo, subindo a partir de quem pede. */
function resolvePackage(from, name) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
    if (dirname(dir) === dir) return null;
  }
}

/** As dependências de um pacote: `required` diz se a falta dela é um erro. */
function dependenciesOf({ dependencies, optionalDependencies, peerDependencies, peerDependenciesMeta }) {
  const optional = (name) => peerDependenciesMeta?.[name]?.optional === true;
  return [
    ...Object.keys(dependencies ?? {}).map((name) => ({ name, required: true })),
    // Pacotes de outro sistema operacional não são instalados.
    ...Object.keys(optionalDependencies ?? {}).map((name) => ({ name, required: false })),
    ...Object.keys(peerDependencies ?? {})
      .filter((name) => !optional(name))
      .map((name) => ({ name, required: false })),
  ];
}

/** Remove os links que passaram a apontar para o nada. */
function removeDanglingLinks(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      if (!existsSync(path)) rmSync(path, { recursive: true, force: true });
    } else if (entry.isDirectory() && entry.name.startsWith('@')) {
      removeDanglingLinks(path);
    }
  }
}

/** Apaga de `node_modules/.pnpm` o que não é alcançável, e devolve o que saiu. */
export function prune(root) {
  const app = realpathSync(resolve(root));
  const store = join(app, 'node_modules', '.pnpm');
  const kept = new Set();
  const seen = new Set();
  const queue = [{ dir: app, manifest: { dependencies: readManifest(app).dependencies } }];

  while (queue.length > 0) {
    const { dir, manifest } = queue.pop();
    for (const { name, required } of dependenciesOf(manifest)) {
      const found = resolvePackage(dir, name);
      if (!found) {
        if (required) throw new Error(`Dependência obrigatória não encontrada: ${name}`);
        continue;
      }
      if (seen.has(found)) continue;
      seen.add(found);
      // O primeiro pedaço abaixo de `.pnpm` é a pasta do pacote nesta versão.
      kept.add(relative(store, found).split(sep)[0]);
      queue.push({ dir: found, manifest: readManifest(found) });
    }
  }

  const removed = readdirSync(store).filter(
    (id) => id !== 'node_modules' && lstatSync(join(store, id)).isDirectory() && !kept.has(id),
  );
  for (const id of removed) rmSync(join(store, id), { recursive: true, force: true });

  for (const id of readdirSync(store)) {
    const modules = id === 'node_modules' ? join(store, id) : join(store, id, 'node_modules');
    if (existsSync(modules)) removeDanglingLinks(modules);
  }
  removeDanglingLinks(join(app, 'node_modules'));
  return removed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const removed = prune(process.argv[2]);
  console.log(`prune: ${removed.length} pacotes fora da imagem.`);
}
