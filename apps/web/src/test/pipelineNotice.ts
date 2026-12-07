// O aviso do pipeline fictício e uma API de mentira para os testes de tela.
import type {
  DeployObservation,
  DeployReading,
  IngestTokenState,
  PipelineNoticeView,
  PipelineSnippet,
} from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const NOTICE_URL = 'http://localhost:3333/projects/:project/pipeline-notice';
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

export const NEW_TOKEN = `envp_${'N'.repeat(43)}`;

type Notice = Partial<PipelineNoticeView>;

/** Uma API que guarda o estado do token e dos avisos e conta o que recebeu. */
export function noticeBackend(initial: Notice = {}) {
  const data: PipelineNoticeView = {
    token: NO_TOKEN,
    endpoint: ENDPOINT,
    observations: [],
    reading: READING_OFF,
    snippets: SNIPPETS,
    ...initial,
  };
  const calls = { generate: 0, reads: 0, refresh: 0, generateBodies: [] as unknown[] };
  // O que "Atualizar agora" faz: troca a leitura por esta (ou recusa, se for um erro).
  const refresh: { next: DeployReading | null; fail: boolean } = { next: null, fail: false };

  server.use(
    http.get(NOTICE_URL, () => {
      calls.reads += 1;
      return HttpResponse.json(data);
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
      return HttpResponse.json(data.reading);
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
  return { calls, data, refresh };
}
