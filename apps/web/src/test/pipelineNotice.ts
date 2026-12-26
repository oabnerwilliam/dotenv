// O aviso do pipeline fictício e uma API de mentira para os testes de tela.
import {
  OBSERVATIONS_PAGE_SIZE,
  type AddIngestRepository,
  type DeployObservation,
  type DeployReading,
  type IngestRepository,
  type IngestTokenState,
  type ObservationPage,
  type PipelineIdentity,
  type PipelineNoticeView,
  type PipelineSnippet,
  type RefreshStep,
} from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const NOTICE_URL = 'http://localhost:3333/projects/:project/pipeline-notice';
export const OBSERVATIONS_URL = 'http://localhost:3333/projects/:project/deploy-observations';
export const ENDPOINT = 'https://api.acme.example/ingest/deploys';

export const NO_TOKEN: IngestTokenState = {
  exists: false,
  prefix: null,
  createdAt: null,
  lastUsedAt: null,
};
export const HAS_TOKEN: IngestTokenState = {
  exists: true,
  prefix: 'envp_ab12',
  createdAt: '2026-12-06T10:00:00.000Z',
  lastUsedAt: null,
};

export const SNIPPETS: PipelineSnippet[] = [
  {
    id: 'plataforma_a',
    label: 'Plataforma A',
    language: 'yaml',
    code: 'passo-a: curl ENV_INGEST_TOKEN',
  },
  {
    id: 'plataforma_b',
    label: 'Plataforma B',
    language: 'yaml',
    code: 'passo-b: curl ENV_INGEST_TOKEN',
  },
];

export const OBSERVATIONS: DeployObservation[] = [
  {
    id: 'o1',
    receivedAt: '2026-12-06T11:00:00.000Z',
    deployedAt: '2026-12-06T11:00:00.000Z',
    environment: 'lyra',
    service: 'api',
    branch: 'feat/ABC-12-frete',
    commit: null,
    environmentMatched: true,
    serviceMatched: true,
    source: 'pipeline',
  },
  {
    id: 'o2',
    receivedAt: '2026-12-06T09:00:00.000Z',
    deployedAt: '2026-12-06T09:00:00.000Z',
    environment: 'hml-2',
    service: 'web',
    branch: 'main',
    commit: 'abc1234',
    environmentMatched: false,
    serviceMatched: true,
    source: 'code',
  },
];

/** `count` deploys, do mais novo (`feat/ABC-1`) ao mais antigo. */
export const manyObservations = (count: number): DeployObservation[] =>
  Array.from({ length: count }, (_, i) => ({
    ...OBSERVATIONS[0]!,
    id: `d${i + 1}`,
    branch: `feat/ABC-${i + 1}`,
  }));

/** A página pedida, como a API responde: além do fim vem a última. */
export function observationPage(all: DeployObservation[], requested = 1): ObservationPage {
  const pages = Math.max(1, Math.ceil(all.length / OBSERVATIONS_PAGE_SIZE));
  const page = Math.min(requested, pages);
  const first = (page - 1) * OBSERVATIONS_PAGE_SIZE;
  return {
    items: all.slice(first, first + OBSERVATIONS_PAGE_SIZE),
    page,
    pageSize: OBSERVATIONS_PAGE_SIZE,
    total: all.length,
    pages,
  };
}

// A leitura da plataforma de código: sem conexão, e com três serviços em estados diferentes.
export const READING_OFF: DeployReading = { available: false, services: [] };
export const READING: DeployReading = {
  available: true,
  services: [
    {
      serviceId: 's1',
      name: 'api',
      repository: 'acme/atlas-server',
      status: 'ok',
      reason: null,
      readAt: '2026-12-06T11:55:00.000Z',
    },
    {
      serviceId: 's2',
      name: 'ui',
      repository: 'acme/atlas-ui',
      status: 'error',
      reason: 'rate_limited',
      readAt: '2026-12-06T11:50:00.000Z',
    },
    {
      serviceId: 's3',
      name: 'docs',
      repository: 'acme/atlas-docs',
      status: 'pending',
      reason: null,
      readAt: null,
    },
  ],
};

export const PROJECT_ID = '3f2b8c1e-5d4a-4e7b-9c6d-1a2b3c4d5e6f';

// A identidade do pipeline (aviso sem token): indisponível por padrão; os testes dela ligam.
export const IDENTITY_OFF: PipelineIdentity = {
  available: false,
  projectId: PROJECT_ID,
  providers: [],
  repositories: [],
};
export const REPOSITORY_NEW: IngestRepository = {
  id: 'r1',
  provider: 'a',
  providerLabel: 'Plataforma A',
  name: 'Acme/Atlas-API',
  createdAt: '2026-12-21T10:00:00.000Z',
  lastUsedAt: null,
  confirmed: false,
};
export const REPOSITORY_USED: IngestRepository = {
  id: 'r2',
  provider: 'a',
  providerLabel: 'Plataforma A',
  name: 'Acme/Atlas-UI',
  createdAt: '2026-12-20T10:00:00.000Z',
  lastUsedAt: '2026-12-21T11:55:00.000Z',
  confirmed: true,
};
export const identityOn = (
  repositories: IngestRepository[] = [],
  providers = [{ id: 'a', label: 'Plataforma A' }],
): PipelineIdentity => ({ available: true, projectId: PROJECT_ID, providers, repositories });

export const NEW_TOKEN = `envp_${'N'.repeat(43)}`;

type Notice = Partial<PipelineNoticeView> & { observations?: DeployObservation[] };

/** Uma API que guarda o estado do token e dos avisos e conta o que recebeu. */
export function noticeBackend({ observations = [], ...initial }: Notice = {}) {
  const data: PipelineNoticeView = {
    token: NO_TOKEN,
    endpoint: ENDPOINT,
    reading: READING_OFF,
    snippets: SNIPPETS,
    identity: IDENTITY_OFF,
    ...initial,
  };
  // Os deploys ficam à parte, como na API. `failing`: as páginas que respondem erro.
  // `hold`: enquanto houver, as respostas das páginas esperam por ela.
  const deploys: {
    all: DeployObservation[];
    failing: Set<number>;
    hold: Promise<void> | null;
  } = { all: observations, failing: new Set(), hold: null };
  const calls = {
    generate: 0,
    reads: 0,
    pages: [] as number[],
    refresh: 0,
    generateBodies: [] as unknown[],
    add: 0,
    addBodies: [] as AddIngestRepository[],
    remove: 0,
    removedIds: [] as string[],
  };
  // Se preenchido, o próximo cadastro é recusado assim.
  const addFailure: { current: { status: number; body: object } | null } = { current: null };
  // O que "Atualizar agora" faz: troca a leitura por esta (ou recusa, se for um erro), e diz o que
  // a regra do merge liberou e o que não foi conferido.
  const refresh: {
    next: DeployReading | null;
    fail: boolean;
    released: string[];
    failed: RefreshStep[];
  } = { next: null, fail: false, released: [], failed: [] };

  server.use(
    http.get(NOTICE_URL, () => {
      calls.reads += 1;
      return HttpResponse.json(data);
    }),
    http.get(OBSERVATIONS_URL, async ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page') ?? 1);
      calls.pages.push(page);
      await deploys.hold;
      if (deploys.failing.has(page)) {
        return HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 });
      }
      return HttpResponse.json(observationPage(deploys.all, page));
    }),
    http.post('http://localhost:3333/projects/:project/deploy-reading/refresh', async () => {
      calls.refresh += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (refresh.fail) {
        return HttpResponse.json(
          { code: 'CONFLICT', message: 'Não foi possível atualizar agora.' },
          { status: 409 },
        );
      }
      if (refresh.next) data.reading = refresh.next;
      return HttpResponse.json({
        ...data.reading,
        released: refresh.released,
        failed: refresh.failed,
      });
    }),
    http.post(`${NOTICE_URL}/repositories`, async ({ request }) => {
      calls.add += 1;
      const body = (await request.json()) as AddIngestRepository;
      calls.addBodies.push(body);
      // Dá tempo de um segundo clique chegar antes da resposta.
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (addFailure.current) {
        return HttpResponse.json(addFailure.current.body, { status: addFailure.current.status });
      }
      const created: IngestRepository = {
        id: `novo-${calls.add}`,
        provider: body.provider,
        providerLabel: 'Plataforma A',
        name: body.name.trim(),
        createdAt: '2026-12-21T12:00:00.000Z',
        lastUsedAt: null,
        confirmed: false,
      };
      data.identity = { ...data.identity, repositories: [...data.identity.repositories, created] };
      return HttpResponse.json(created, { status: 201 });
    }),
    http.delete(`${NOTICE_URL}/repositories/:id`, ({ params }) => {
      calls.remove += 1;
      calls.removedIds.push(String(params.id));
      data.identity = {
        ...data.identity,
        repositories: data.identity.repositories.filter((item) => item.id !== params.id),
      };
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${NOTICE_URL}/token`, async ({ request }) => {
      calls.generate += 1;
      calls.generateBodies.push(await request.json());
      data.token = {
        exists: true,
        prefix: NEW_TOKEN.slice(0, 9),
        createdAt: '2026-12-06T12:00:00.000Z',
        lastUsedAt: null,
      };
      return HttpResponse.json({ token: NEW_TOKEN, state: data.token });
    }),
  );
  return { calls, data, deploys, refresh, addFailure };
}
