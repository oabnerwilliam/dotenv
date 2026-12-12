// Confere o resultado do `vite build`. Roda dentro do `pnpm build`, então o CI também o roda.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist', import.meta.url));

// A CSP da publicação só aceita fontes do próprio app: nada embutido nem do Google.
// O título da vitrine denuncia que a página de desenvolvimento entrou no build.
const FORBIDDEN = ['data:font', 'fonts.googleapis', 'Vitrine de componentes'];

// O ponto em que o Vite avisa. Passou disso: separar uma tela (`router.tsx`) ou uma biblioteca
// (`vite.config.ts`).
const MAX_SCRIPT_BYTES = 500_000;

function fail(message) {
  console.error(`check-bundle: ${message}`);
  process.exit(1);
}

if (!existsSync(dist)) fail('a pasta dist não existe. Rode o `vite build` antes.');

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

if (!files.some((file) => file.endsWith('.woff2'))) fail('nenhum arquivo .woff2 foi emitido.');

const problems = files.flatMap((file) => {
  const content = readFileSync(file, 'utf8');
  return FORBIDDEN.filter((text) => content.includes(text)).map(
    (text) => `${relative(dist, file)} contém "${text}"`,
  );
});

for (const file of files.filter((name) => name.endsWith('.js'))) {
  const { size } = statSync(file);
  if (size > MAX_SCRIPT_BYTES) {
    problems.push(`${relative(dist, file)} tem ${size} bytes (máximo ${MAX_SCRIPT_BYTES})`);
  }
}

if (problems.length > 0) fail(problems.join('\n  '));

console.log(`check-bundle: ${files.length} arquivos conferidos, sem problemas.`);
