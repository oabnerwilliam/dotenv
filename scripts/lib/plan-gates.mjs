// Decide o que rodar localmente a partir dos arquivos alterados. Não executa nada.

// O recorte por diff não enxerga estes arquivos: quando mudam, vale rodar tudo. O `shared` é
// consumido pelo `dist`, não por import direto; os demais mudam o ambiente de todos os testes ou
// não estão no grafo de imports de nenhum teste (configs, setup, apoio dos testes de integração).
const RUN_EVERYTHING = [
  /^packages\/shared\//,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /(^|\/)package\.json$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)[^/]*\.config\.[a-z]+$/,
  /(^|\/)nest-cli\.json$/,
  /^apps\/api\/prisma\//,
  /^apps\/api\/test\/support\//,
  /^apps\/web\/src\/test\//,
  /^supabase\//,
];

// Apoio do e2e que nenhum spec importa de forma que o recorte enxergue: mudou, roda todos.
const E2E_EVERYTHING = [
  /^e2e\/support\//,
  /^playwright\.config\./,
  /^apps\/api\/test\/support\//,
  /^tsconfig\.e2e\.json$/,
];

const HEALTH = 'e2e/health.spec.ts';

/**
 * @param {{ changedFiles: string[], e2eSpecs: string[], all: boolean }} input
 * @returns {{
 *   lint: true, typecheck: true, build: true,
 *   unit: 'all' | { api: boolean, web: boolean, infra: boolean },
 *   e2e: 'all' | string[] | null
 * }}
 */
export function planGates({ changedFiles, e2eSpecs, all }) {
  const everything = all || changedFiles.some((f) => RUN_EVERYTHING.some((re) => re.test(f)));
  const unit = everything
    ? 'all'
    : {
        api: changedFiles.some((f) => f.startsWith('apps/api/')),
        web: changedFiles.some((f) => f.startsWith('apps/web/')),
        // Os testes dos workflows do Build e do Deploy moram em `infra`.
        infra: changedFiles.some((f) => /^(infra|\.github\/workflows)\//.test(f)),
      };

  // Specs que a própria história mudou entram sozinhos, além dos passados à mão.
  const changedSpecs = changedFiles.filter((f) => /^e2e\/[^/]+\.spec\.ts$/.test(f));
  const specs = [...new Set([...e2eSpecs, ...changedSpecs])];

  let e2e = null;
  if (all || changedFiles.some((f) => E2E_EVERYTHING.some((re) => re.test(f)))) e2e = 'all';
  else if (specs.length > 0) e2e = [...new Set([...specs, HEALTH])];

  return { lint: true, typecheck: true, build: true, unit, e2e };
}
