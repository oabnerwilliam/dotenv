// Decide o que rodar localmente a partir dos arquivos alterados. Não executa nada.
// O local roda só os testes das pastas alteradas (no web, os da área inteira), sem seguir imports:
// quem consome o que mudou é testado no CI, que roda tudo.

// Os testes de integração ficam em `apps/api/test/`, fora das pastas do código. Aqui está quais
// cobrem cada pasta de `apps/api/src/`. O teste do script falha se um arquivo ficar de fora.
export const INTEGRATION_BY_FOLDER = {
  // `pipeline-identity` é o único que usa os provedores reais.
  adapters: ['connections', 'deploy-reader', 'import', 'tickets', 'pipeline-identity'],
  auth: ['auth', 'identity', 'team-guard'],
  board: ['board', 'board-perf'],
  // O limite de requisições (`rate-limit.guard`) é testado no `auth`.
  common: ['errors', 'auth'],
  connections: ['connections', 'project-connections'],
  'deploy-reader': ['deploy-reader', 'feature-branch'],
  environments: [
    'environments',
    'environment-edit',
    'reservations',
    'blocks',
    'use-environment',
    'expiration',
    // Afirmam o que o `held-environments` protege e o ambiente com ticket.
    'merge-release',
    'ticket-sync',
    'ticket-link',
  ],
  events: ['events'],
  health: ['health'],
  history: ['history'],
  import: ['import'],
  join: ['join-requests', 'received-invites'],
  me: ['me', 'members-resilience'],
  members: ['members', 'members-resilience'],
  'merge-release': ['merge-release', 'feature-branch'],
  'pipeline-notice': [
    'pipeline-notice',
    'pipeline-identity',
    'deploy-observations',
    'reserved-deploy',
  ],
  prisma: ['db', 'rls'],
  'project-services': ['project-services', 'settings-locks'],
  projects: ['projects', 'project-connections', 'project-repositories'],
  refresh: ['refresh'],
  rules: ['rules'],
  team: ['team', 'team-leave'],
  tickets: ['tickets', 'ticket-link', 'ticket-reading', 'ticket-sync'],
};

// Barato e olha o repositório inteiro, o que o recorte por pasta não pegaria.
const NEUTRALITY = 'packages/shared/src/__tests__/neutralidade.test.ts';
const LOW_MEMORY = 4 * 1024 ** 3;

const TEST_FILE = /\.(test|spec|int-spec)\.tsx?$/;
const SOURCE = /^(apps\/api|apps\/web|packages\/shared)\/src\//;
const DATABASE = /^(apps\/api\/prisma|supabase)\//;

// Mudam o ambiente de muitos testes de uma vez. Localmente não puxam nenhum: só o aviso.
const NOTICES = [
  {
    label: 'config alterada',
    patterns: [
      /^pnpm-lock\.yaml$/,
      /^pnpm-workspace\.yaml$/,
      /(^|\/)package\.json$/,
      /(^|\/)tsconfig[^/]*\.json$/,
      /(^|\/)[^/]*\.config\.[a-z]+$/,
      /(^|\/)nest-cli\.json$/,
    ],
  },
  {
    label: 'apoio de teste alterado',
    patterns: [/^apps\/api\/test\/(?!.*\.int-spec\.ts$)/, /^apps\/web\/src\/test\//],
  },
  { label: 'apoio do e2e alterado', patterns: [/^e2e\/support\//] },
];

const matches = (file, patterns) => patterns.some((re) => re.test(file));

const RUNS = [
  ['testes do shared', 'shared', 'packages/shared/', ['vitest', 'run']],
  ['testes da API', 'api', 'apps/api/', ['jest', '--runInBand', '--runTestsByPath']],
  ['testes do web', 'web', 'apps/web/', ['vitest', 'run']],
];

/**
 * Os comandos de unidade e integração. Sem arquivos, `args` é `null` e nada roda: o Jest e o
 * Vitest, sem arquivo, rodariam a suíte inteira.
 */
export function unitRuns(unit) {
  return RUNS.map(([label, workspace, dir, runner]) => {
    const paths = unit[workspace].map((f) => f.slice(dir.length));
    const args = ['--filter', `@env/${workspace}`, 'exec', ...runner, ...paths];
    return { label, args: paths.length > 0 ? args : null };
  });
}

/**
 * @param {{ changedFiles: string[], e2eSpecs: string[], all: boolean,
 *   testFiles: string[], freeMemory: number }} input
 *   `testFiles`: os testes que existem no disco; `freeMemory`: bytes livres.
 * @returns {{
 *   lint: true, typecheck: true, build: true,
 *   unit: 'all' | { api: string[], web: string[], shared: string[] },
 *   docker: ('api' | 'web')[], infra: boolean, scripts: boolean,
 *   maxWorkers: 3 | null, e2e: 'all' | string[] | null, notes: string[]
 * }}
 */
export function planGates({ changedFiles, e2eSpecs, all, testFiles, freeMemory }) {
  const always = {
    lint: true,
    typecheck: true,
    build: true,
    maxWorkers: freeMemory < LOW_MEMORY ? 3 : null,
  };
  // O `pnpm test` do `--all` já inclui os scripts das imagens, da montagem e do recorte.
  if (all) {
    return {
      ...always,
      unit: 'all',
      docker: [],
      infra: false,
      scripts: false,
      e2e: 'all',
      notes: [],
    };
  }

  const existing = new Set(testFiles);
  const selected = new Set([NEUTRALITY]);
  const untested = new Set();
  const select = (files) => files.filter((f) => existing.has(f)).forEach((f) => selected.add(f));
  const integration = (area) =>
    (INTEGRATION_BY_FOLDER[area] ?? []).map((name) => `apps/api/test/${name}.int-spec.ts`);

  for (const file of changedFiles) {
    if (DATABASE.test(file)) select(integration('prisma'));
    // Um teste entra sozinho. Apagado ou renomeado, não está em `existing` e fica de fora.
    if (TEST_FILE.test(file)) {
      select([file]);
      continue;
    }
    if (!SOURCE.test(file) || NOTICES.some(({ patterns }) => matches(file, patterns))) continue;

    const folder = file.slice(0, file.lastIndexOf('/')).replace(/\/__tests__(\/.*)?$/, '');
    // No web, a tela, os componentes, os hooks e o apoio de uma área ficam em subpastas, e o teste
    // de um arquivo pode estar em outra delas (ADR 0019): numa área, rodam os testes dela inteira.
    // Fora de `features/`, `hooks/` e `utils/` puxam os da pasta de cima.
    const area = file.match(/^apps\/web\/src\/features\/[^/]+\//)?.[0];
    const screen = folder.match(/^(apps\/web\/src\/.+)\/(?:hooks|utils)$/)?.[1];
    const unit = testFiles.filter((t) =>
      area
        ? t.startsWith(area) && TEST_FILE.test(t)
        : [folder, screen].some((f) => f && t.startsWith(`${f}/__tests__/`)),
    );
    const api = integration(file.match(/^apps\/api\/src\/([^/]+)\//)?.[1]);
    if (unit.length === 0 && api.length === 0) untested.add(folder);
    select([...unit, ...api]);
  }

  const inside = (prefix) => [...selected].filter((f) => f.startsWith(prefix)).sort();

  const notes = NOTICES.flatMap(({ label, patterns }) => {
    const files = changedFiles.filter((f) => matches(f, patterns));
    return files.length > 0 ? [`${label} (sem teste local extra): ${files.join(', ')}`] : [];
  });
  if (untested.size > 0) notes.push(`sem teste próprio: ${[...untested].sort().join(', ')}`);

  // Specs que a própria história mudou entram sozinhos, além dos passados à mão.
  const changedSpecs = changedFiles.filter(
    (f) => /^e2e\/[^/]+\.spec\.ts$/.test(f) && existing.has(f),
  );
  const specs = [...new Set([...e2eSpecs, ...changedSpecs])];

  return {
    ...always,
    unit: {
      api: inside('apps/api/'),
      web: inside('apps/web/'),
      shared: inside('packages/shared/'),
    },
    docker: ['api', 'web'].filter((app) =>
      changedFiles.some((f) => f.startsWith(`apps/${app}/docker/`)),
    ),
    // Os testes dos workflows do Build e do Deploy moram em `infra`.
    infra: changedFiles.some((f) => /^(infra|\.github\/workflows)\//.test(f)),
    scripts: changedFiles.some((f) => /^(scripts|\.claude\/hooks)\//.test(f)),
    e2e: specs.length > 0 ? specs : null,
    notes,
  };
}
