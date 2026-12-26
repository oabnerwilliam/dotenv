// Cadastros fictícios e uma API de configurações de mentira para os testes de tela.
import {
  slugify,
  type Environment,
  type ProjectConnectionRef,
  type ProjectConnections,
  type RepositoryList,
  type EnvironmentInput,
  type EnvironmentUpdate,
  type Rules,
  type RulesStatuses,
  type RulesUpdate,
  type Service,
  type ServiceInput,
  type ServiceOrderInput,
  type ServiceUpdate,
} from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

const BASE_URL = 'http://localhost:3333/projects/:project';

export const SERVICES_URL = `${BASE_URL}/services`;
export const ENVIRONMENTS_URL = `${BASE_URL}/environments`;
export const RULES_URL = `${BASE_URL}/rules`;
export const RULES_STATUSES_URL = `${BASE_URL}/rules/statuses`;
export const PROJECT_CONNECTIONS_URL = `${BASE_URL}/connections`;
export const REPOSITORIES_URL = `${BASE_URL}/repositories`;

const repository = (name: string) => ({
  externalId: `acme/${name}`,
  name,
  url: `https://git.acme.example/acme/${name}`,
  defaultBranch: 'main',
});

/** Os repositórios que a conexão de código fictícia enxerga. */
export const REPOSITORIES: RepositoryList = {
  repositories: [repository('atlas-ui'), repository('atlas-server'), repository('atlas-batch')],
  complete: true,
};

/** As regras de um projeto recém-criado. */
export const DEFAULT_RULES: Rules = {
  ticketRegex: '[A-Z]+-\\d+',
  defaultDuration: 'D1',
  validateConsistency: true,
  releaseOnStatus: false,
  releaseStatuses: [],
  releaseOnMerge: false,
  trackerProjectKey: '',
  autoMarkInUse: true,
  autoFillTicket: true,
  autoFollowAssignee: true,
};

export const HYDRA_ENV: Environment = {
  id: 'e1',
  slug: 'hydra',
  name: 'Hydra',
  type: 'external',
  pipelineEnvironment: null,
  settingsVersion: 0,
};
export const VEGA_ENV: Environment = {
  id: 'e2',
  slug: 'vega',
  name: 'Vega',
  type: 'internal',
  pipelineEnvironment: 'vega-hml',
  settingsVersion: 0,
};

export const UI: Service = {
  id: 's1',
  name: 'ui',
  repositoryExternalId: 'acme/atlas-ui',
  repositoryUrl: null,
  baseBranch: 'main',
  order: 0,
  version: 0,
};
export const SERVER: Service = {
  id: 's2',
  name: 'server',
  repositoryExternalId: 'acme/atlas-server',
  repositoryUrl: null,
  baseBranch: 'main',
  order: 1,
  version: 0,
};
export const BATCH: Service = {
  id: 's3',
  name: 'batch',
  repositoryExternalId: null,
  repositoryUrl: null,
  baseBranch: 'master',
  order: 2,
  version: 0,
};

/** A conexão de código escolhida pelo projeto nos testes de tela. */
export const CODE_CONNECTION: ProjectConnectionRef = {
  id: 'c1',
  name: 'Código da Acme',
  provider: 'plataforma_a',
  providerName: 'Plataforma A',
};

/** A conexão de tarefas, para os testes em que a liberação por status pode ser ligada. */
export const TRACKER_CONNECTION: ProjectConnectionRef = {
  id: 'c2',
  name: 'Tarefas da Acme',
  provider: 'plataforma_b',
  providerName: 'Plataforma B',
};

type Settings = {
  services?: Service[];
  environments?: Environment[];
  rules?: Rules;
  /** O padrão que a conexão de tarefas do projeto sugere; sem ela, `null`. */
  suggestedTicketRegex?: string | null;
  /** As conexões escolhidas pelo projeto; por padrão, só a de código. */
  connections?: ProjectConnections;
  /** O que a plataforma lista; `null`: ela não respondeu (a API devolve conflito). */
  repositories?: RepositoryList | null;
  /** Os status da plataforma de tarefas para os chips da liberação automática. */
  statuses?: RulesStatuses;
};

// A mesma ordem da API: por nome, nas regras do português.
const byName = (a: Environment, b: Environment) => a.name.localeCompare(b.name, 'pt-BR');

const versionConflict = (message: string) =>
  HttpResponse.json({ code: 'VERSION_CONFLICT', message }, { status: 409 });

const notFound = (message: string) =>
  HttpResponse.json({ code: 'NOT_FOUND', message }, { status: 404 });

/** Uma API que guarda os cadastros do projeto, anota o que recebeu para gravar e conta leituras. */
export function settingsBackend(initial: Settings = {}) {
  const data: Required<Settings> = {
    services: [],
    environments: [],
    rules: DEFAULT_RULES,
    suggestedTicketRegex: null,
    connections: { code: CODE_CONNECTION, tracker: null },
    repositories: REPOSITORIES,
    statuses: { state: 'no_tracker', statuses: [], notFound: [] },
    ...initial,
  };
  // A versão das regras: sobe a cada gravação, como na API.
  let rulesVersion = 0;
  const writes: { method: string; path: string; body: unknown }[] = [];
  const reads = { rules: 0, repositories: 0, statuses: 0 };
  const noService = () => notFound('Serviço não encontrado.');
  const noEnvironment = () => notFound('Ambiente não encontrado.');

  async function record(request: Request) {
    const text = await request.text();
    const body: unknown = text ? JSON.parse(text) : null;
    writes.push({ method: request.method, path: new URL(request.url).pathname, body });
    return body;
  }

  server.use(
    http.get(SERVICES_URL, () => HttpResponse.json(data.services)),
    http.post(SERVICES_URL, async ({ request }) => {
      const input = (await record(request)) as ServiceInput;
      const order = data.services.length;
      const created = { id: `novo-${slugify(input.name)}`, order, ...input, version: 0 };
      data.services = [...data.services, created];
      return HttpResponse.json(created, { status: 201 });
    }),
    // Antes da rota com `:id`, senão "order" seria lido como um serviço.
    http.put(`${SERVICES_URL}/order`, async ({ request }) => {
      const { ids } = (await record(request)) as ServiceOrderInput;
      data.services = ids.map((id, order) => ({
        ...data.services.find((service) => service.id === id)!,
        order,
      }));
      return HttpResponse.json(data.services);
    }),
    http.patch(`${SERVICES_URL}/:id`, async ({ request, params }) => {
      const { version, ...input } = (await record(request)) as ServiceUpdate;
      const found = data.services.find(({ id }) => id === params.id);
      if (!found) return noService();
      // Como a API: a versão velha é recusada, e cada edição a faz subir.
      if (version !== found.version) return versionConflict('Outra pessoa alterou este serviço.');
      const changed = { ...found, ...input, version: found.version + 1 };
      data.services = data.services.map((item) => (item === found ? changed : item));
      return HttpResponse.json(changed);
    }),
    http.delete(`${SERVICES_URL}/:id`, async ({ request, params }) => {
      await record(request);
      const found = data.services.find(({ id }) => id === params.id);
      if (!found) return noService();
      data.services = data.services.filter((item) => item !== found);
      return HttpResponse.json(found);
    }),
    http.get(ENVIRONMENTS_URL, () => HttpResponse.json(data.environments)),
    http.post(ENVIRONMENTS_URL, async ({ request }) => {
      const input = (await record(request)) as EnvironmentInput;
      const slug = slugify(input.name);
      const created = { id: `novo-${slug}`, slug, ...input, settingsVersion: 0 };
      data.environments = [...data.environments, created].sort(byName);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(`${ENVIRONMENTS_URL}/:env`, async ({ request, params }) => {
      const { version, ...input } = (await record(request)) as EnvironmentUpdate;
      const found = data.environments.find(({ slug }) => slug === params.env);
      if (!found) return noEnvironment();
      if (version !== found.settingsVersion) {
        return versionConflict('Outra pessoa alterou este ambiente.');
      }
      const changed = { ...found, ...input, settingsVersion: found.settingsVersion + 1 };
      data.environments = data.environments
        .map((item) => (item === found ? changed : item))
        .sort(byName);
      return HttpResponse.json(changed);
    }),
    http.post(`${ENVIRONMENTS_URL}/:env/archive`, async ({ request, params }) => {
      await record(request);
      const found = data.environments.find(({ slug }) => slug === params.env);
      if (!found) return noEnvironment();
      data.environments = data.environments.filter((item) => item !== found);
      return HttpResponse.json(found);
    }),
    http.get(RULES_URL, () => {
      reads.rules += 1;
      return HttpResponse.json({
        ...data.rules,
        version: rulesVersion,
        suggestedTicketRegex: data.suggestedTicketRegex,
      });
    }),
    http.get(RULES_STATUSES_URL, () => {
      reads.statuses += 1;
      return HttpResponse.json(data.statuses);
    }),
    http.put(RULES_URL, async ({ request }) => {
      const { version, ...rules } = (await record(request)) as RulesUpdate;
      if (version !== rulesVersion) return versionConflict('Outra pessoa alterou as regras.');
      data.rules = rules;
      rulesVersion += 1;
      return HttpResponse.json({
        ...data.rules,
        version: rulesVersion,
        suggestedTicketRegex: data.suggestedTicketRegex,
      });
    }),
    http.get(PROJECT_CONNECTIONS_URL, () => HttpResponse.json(data.connections)),
    http.get(REPOSITORIES_URL, () => {
      reads.repositories += 1;
      if (!data.repositories) {
        return HttpResponse.json(
          { code: 'CONFLICT', message: 'A plataforma atingiu o limite de requisições.' },
          { status: 409 },
        );
      }
      return HttpResponse.json(data.repositories);
    }),
  );

  return {
    writes,
    reads,
    /** Muda os cadastros por fora, como se outra pessoa tivesse mexido. */
    set: (next: Settings) => {
      Object.assign(data, next);
      // Outras regras vindas de fora são uma gravação de outra pessoa: a versão sobe.
      if (next.rules) rulesVersion += 1;
    },
  };
}
