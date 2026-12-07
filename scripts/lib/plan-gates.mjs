// Decide o que rodar localmente a partir dos arquivos alterados. Não executa nada.

// O recorte por diff não enxerga estes arquivos: quando mudam, vale rodar tudo. O `shared` é
// consumido pelo `dist`, não por import direto, e os demais mudam o ambiente de todos os testes.
const RUN_EVERYTHING = [
  /^packages\/shared\//,
  /^pnpm-lock\.yaml$/,
  /(^|\/)package\.json$/,
  /^tsconfig[^/]*\.json$/,
  /^eslint\.config\./,
  /^apps\/api\/prisma\//,
  /^apps\/api\/jest\.config\./,
  /^apps\/web\/vitest\.config\./,
  /^supabase\//,
];

const HEALTH = 'e2e/health.spec.ts';

/**
 * @param {{ changedFiles: string[], e2eSpecs: string[], all: boolean }} input
 * @returns {{
 *   lint: true, typecheck: true, build: true,
 *   unit: 'all' | { api: boolean, web: boolean },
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
      };

  let e2e = null;
  if (all) e2e = 'all';
  else if (e2eSpecs.length > 0) e2e = [...new Set([...e2eSpecs, HEALTH])];

  return { lint: true, typecheck: true, build: true, unit, e2e };
}
