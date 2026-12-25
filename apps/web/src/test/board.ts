// Um board fictício, com um ambiente em cada status, e uma API de mentira para os testes de tela.
import {
  type BoardRefresh,
  editEnvironmentSchema,
  resolveDeploys,
  diffEnvironment,
  dropOrphanStatus,
  type EditEnvironment,
  type EnvironmentServiceView,
  type EnvironmentView,
} from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const BOARD_URL = 'http://localhost:3333/projects/:project/board';
export const REFRESH_URL = 'http://localhost:3333/projects/:project/refresh';
export const DETAILS_URL = 'http://localhost:3333/projects/:project/environments/:env/details';

/** A hora em que a API de mentira "responde": as outras datas daqui são anteriores a ela. */
export const GENERATED_AT = '2026-11-29T12:00:00.000Z';

// Identificadores no formato que o schema de edição exige (guid).
export const SERVICE_UI = '00000000-0000-4000-8000-00000000a001';
export const SERVICE_SERVER = '00000000-0000-4000-8000-00000000a002';
export const SERVICE_BATCH = '00000000-0000-4000-8000-00000000a003';

const SERVICES = [
  { serviceId: SERVICE_UI, name: 'ui', baseBranch: 'main', order: 0 },
  { serviceId: SERVICE_SERVER, name: 'server', baseBranch: 'main', order: 1 },
  { serviceId: SERVICE_BATCH, name: 'batch', baseBranch: 'master', order: 2 },
];

/**
 * Os três serviços do Atlas num ambiente. `branches` segue a ordem deles; `null` é serviço sem
 * branch registrada, que também não tem data de deploy.
 */
export function boardServices(
  branches: (string | null)[],
  deployedAt: string | null = '2026-11-29T09:00:00.000Z',
): EnvironmentServiceView[] {
  return SERVICES.map((service, index) => {
    const branch = branches[index] ?? null;
    return {
      ...service,
      branch,
      deployedAt: branch === null ? null : deployedAt,
      origin: 'manual',
      detected: null,
    };
  });
}

/** Livre, sem ticket nem pessoas, com todos os serviços nas próprias bases. */
export const BOARD_VEGA: EnvironmentView = {
  id: 'e1',
  slug: 'vega',
  name: 'Vega',
  type: 'internal',
  pipelineEnvironment: 'vega-hml',
  version: 1,
  status: 'livre',
  statusSince: '2026-11-27T12:00:00.000Z',
  usage: 'free',
  ticket: null,
  dev: null,
  devDetected: null,
  qa: null,
  services: boardServices(['main', 'main', 'master'], '2026-11-27T12:00:00.000Z'),
  mainServiceId: SERVICE_UI,
  lastDeployAt: '2026-11-27T12:00:00.000Z',
  consistency: { total: 3, alinhados: 3, divergentes: [] },
  ticketNotice: null,
  reservation: null,
  reservedDeployAt: null,
  block: null,
};

/** Reservado três horas antes de `GENERATED_AT`, com ticket, Dev e nota. */
export const BOARD_TEMP: EnvironmentView = {
  ...BOARD_VEGA,
  id: 'e2',
  slug: 'temp',
  name: 'Temp',
  pipelineEnvironment: null,
  status: 'reservado',
  statusSince: '2026-11-29T09:00:00.000Z',
  ticket: { key: 'AC-1301', title: 'Ajuste de filtros', status: null, origin: 'manual' },
  dev: { name: 'Sofia N.', origin: 'manual' },
  services: boardServices(['main', 'main', 'master'], '2026-11-28T12:00:00.000Z'),
  lastDeployAt: '2026-11-28T12:00:00.000Z',
  reservation: {
    id: 'r1',
    by: { userId: 'u2', name: 'Sofia N.', avatarUrl: null },
    expiresAt: '2026-11-30T09:00:00.000Z',
    note: 'Validar os filtros antes da demonstração.',
    createdAt: '2026-11-29T09:00:00.000Z',
  },
};

/** Em uso, com o serviço `batch` fora da branch dos outros. */
export const BOARD_HYDRA: EnvironmentView = {
  ...BOARD_VEGA,
  id: 'e3',
  slug: 'hydra',
  name: 'Hydra',
  type: 'external',
  pipelineEnvironment: null,
  status: 'uso',
  statusSince: '2026-11-29T08:00:00.000Z',
  usage: 'in_use',
  ticket: {
    key: 'AC-88',
    title: 'Pagamento recorrente',
    status: 'Em teste',
    origin: 'manual',
  },
  dev: { name: 'Caio F.', origin: 'manual' },
  qa: { name: 'Marina T.', origin: 'manual' },
  services: boardServices(['feat/AC-88-recorrencia', 'feat/AC-88-recorrencia', 'main']),
  lastDeployAt: '2026-11-29T09:00:00.000Z',
  consistency: { total: 3, alinhados: 2, divergentes: ['batch'] },
};

/** Bloqueado, com um serviço sem branch. */
export const BOARD_HOMOLOG: EnvironmentView = {
  ...BOARD_VEGA,
  id: 'e4',
  slug: 'homolog',
  name: 'Homolog',
  type: 'base',
  pipelineEnvironment: null,
  status: 'bloqueado',
  statusSince: '2026-11-29T10:00:00.000Z',
  services: boardServices(['release/4.2', 'release/4.2', null], '2026-11-23T12:00:00.000Z'),
  lastDeployAt: '2026-11-23T12:00:00.000Z',
  consistency: { total: 2, alinhados: 2, divergentes: [] },
  block: {
    // No formato de UUID que o `unblockSchema` confere.
    id: '00000000-0000-4000-8000-0000000000b1',
    by: { userId: 'u3', name: 'Bruno M.', avatarUrl: null },
    reason: 'db_migration',
    description: 'Migração de banco em andamento.',
    forecast: '2026-11-29T18:00:00.000Z',
    createdAt: '2026-11-29T10:00:00.000Z',
  },
};

/** Um ambiente de cada status, por nome, como a API devolve. */
export const BOARD_ENVIRONMENTS = [BOARD_HOMOLOG, BOARD_HYDRA, BOARD_TEMP, BOARD_VEGA];

/** O ambiente depois da edição, como a API o devolveria (só o que a tela mostra). */
function applyEdit(before: EnvironmentView, input: EditEnvironment): EnvironmentView {
  const resolved = dropOrphanStatus(before, resolveDeploys(before, input, new Date(GENERATED_AT)));
  const sent = new Map(resolved.services.map((service) => [service.serviceId, service]));
  const { key, title, status } = resolved.ticket;
  const services = before.services.map((service) => {
    const next = sent.get(service.serviceId);
    return next
      ? { ...service, branch: next.branch, deployedAt: next.deployedAt, origin: 'manual' as const }
      : service;
  });
  const exposed = before.status === 'livre' || before.status === 'uso';
  const changedUsage = resolved.usage !== before.usage;
  return {
    ...before,
    version: before.version + 1,
    usage: resolved.usage,
    status: exposed ? (resolved.usage === 'in_use' ? 'uso' : 'livre') : before.status,
    statusSince: changedUsage && exposed ? GENERATED_AT : before.statusSince,
    ticket: key || title || status ? { key, title, status, origin: 'manual' as const } : null,
    dev: resolved.devName ? { name: resolved.devName, origin: 'manual' as const } : null,
    qa: resolved.qaName ? { name: resolved.qaName, origin: 'manual' as const } : null,
    services,
  };
}

/**
 * Uma API de board de mentira, que anota o projeto de cada consulta. A rota de edição valida o
 * corpo com o schema de verdade, confere a `version` e devolve o ambiente editado.
 */
export function boardBackend(initial: EnvironmentView[] = BOARD_ENVIRONMENTS) {
  let environments = initial;
  let failure: { status: number; body: object } | null = null;
  let gate: Promise<void> | null = null;
  let editFailure: { status: number; body: object } | null = null;
  let editGate: Promise<void> | null = null;
  // O que a conferência pedida pelo admin responde; um número é a falha do pedido.
  let outcome: BoardRefresh | number = { released: [], failed: [] };
  let refreshGate: Promise<void> | null = null;
  const refreshes: string[] = [];
  const slugs: string[] = [];
  /** Os corpos que a rota de edição recebeu, já validados. */
  const edits: EditEnvironment[] = [];

  server.use(
    http.get(BOARD_URL, async ({ params }) => {
      slugs.push(String(params.project));
      await gate;
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      return HttpResponse.json({ environments, generatedAt: GENERATED_AT });
    }),
    http.post(REFRESH_URL, async ({ params }) => {
      refreshes.push(String(params.project));
      await refreshGate;
      return typeof outcome === 'number'
        ? HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: outcome })
        : HttpResponse.json(outcome);
    }),
    http.patch(DETAILS_URL, async ({ params, request }) => {
      const parsed = editEnvironmentSchema.safeParse(await request.json());
      if (!parsed.success) {
        return HttpResponse.json(
          { code: 'VALIDATION', message: 'Dados inválidos.', fields: {} },
          { status: 400 },
        );
      }
      edits.push(parsed.data);
      await editGate;
      if (editFailure) return HttpResponse.json(editFailure.body, { status: editFailure.status });
      const current = environments.find((environment) => environment.slug === params.env);
      if (!current) {
        return HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Ambiente não encontrado.' },
          { status: 404 },
        );
      }
      if (parsed.data.version !== current.version) {
        return HttpResponse.json(
          { code: 'VERSION_CONFLICT', message: 'Outra pessoa alterou este ambiente.' },
          { status: 409 },
        );
      }
      if (
        diffEnvironment(current, resolveDeploys(current, parsed.data, new Date(GENERATED_AT)))
          .length === 0
      ) {
        return HttpResponse.json(current);
      }
      const saved = applyEdit(current, parsed.data);
      environments = environments.map((environment) =>
        environment === current ? saved : environment,
      );
      return HttpResponse.json(saved);
    }),
  );

  return {
    slugs,
    edits,
    /** Os projetos cuja conferência foi pedida, na ordem. */
    refreshes,
    /** As próximas conferências respondem isto; um número é o status de uma falha. */
    answerRefresh(next: BoardRefresh | number) {
      outcome = next;
    },
    /** Segura as próximas conferências até o teste liberar. */
    holdRefresh() {
      let release = () => {};
      refreshGate = new Promise<void>((resolve) => (release = resolve));
      return () => {
        refreshGate = null;
        release();
      };
    },
    /** Segura as respostas da edição até o teste liberar. */
    holdEdit() {
      let release = () => {};
      editGate = new Promise<void>((resolve) => (release = resolve));
      return () => {
        editGate = null;
        release();
      };
    },
    /** As próximas edições recebem este erro; `null` desfaz. */
    failEdit(failure: { status: number; body: object } | null) {
      editFailure = failure;
    },
    /** Muda os ambientes por fora, como se outra pessoa tivesse mexido. Também encerra a falha. */
    set(next: EnvironmentView[]) {
      environments = next;
      failure = null;
    },
    /** Segura as próximas respostas até o teste liberar, para ver a tela durante a busca. */
    hold() {
      let release = () => {};
      gate = new Promise<void>((resolve) => (release = resolve));
      return () => {
        gate = null;
        release();
      };
    },
    /** As próximas consultas recebem este erro. */
    fail(status: number, body: object) {
      failure = { status, body };
    },
  };
}
