// O aviso do pipeline fictício e uma API de mentira para os testes de tela.
import type {
  DeployObservation,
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
  },
];

export const NEW_TOKEN = `envp_${'N'.repeat(43)}`;

type Notice = Partial<PipelineNoticeView>;

/** Uma API que guarda o estado do token e dos avisos e conta o que recebeu. */
export function noticeBackend(initial: Notice = {}) {
  const data: PipelineNoticeView = {
    token: NO_TOKEN,
    endpoint: ENDPOINT,
    observations: [],
    snippets: SNIPPETS,
    ...initial,
  };
  const calls = { generate: 0, reads: 0 };

  server.use(
    http.get(NOTICE_URL, () => {
      calls.reads += 1;
      return HttpResponse.json(data);
    }),
    http.post(`${NOTICE_URL}/token`, () => {
      calls.generate += 1;
      data.token = {
        exists: true,
        prefix: NEW_TOKEN.slice(0, 9),
        createdAt: '2026-12-06T12:00:00.000Z',
        lastUsedAt: null,
      };
      return HttpResponse.json({ token: NEW_TOKEN, state: data.token });
    }),
  );
  return { calls, data };
}
