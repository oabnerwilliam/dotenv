// Cadastros fictícios e uma API de configurações de mentira para os testes de tela.
import { slugify, type Environment, type EnvironmentInput, type Rules } from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

const BASE_URL = 'http://localhost:3333/projects/:project';

export const SERVICES_URL = `${BASE_URL}/services`;
export const ENVIRONMENTS_URL = `${BASE_URL}/environments`;
export const RULES_URL = `${BASE_URL}/rules`;

/** As regras de um projeto recém-criado. */
export const DEFAULT_RULES: Rules = {
  ticketRegex: '[A-Z]+-\\d+',
  defaultDuration: 'D1',
  validateConsistency: true,
};

export const HYDRA_ENV: Environment = {
  id: 'e1',
  slug: 'hydra',
  name: 'Hydra',
  type: 'external',
  githubEnvironment: null,
};
export const VEGA_ENV: Environment = {
  id: 'e2',
  slug: 'vega',
  name: 'Vega',
  type: 'internal',
  githubEnvironment: 'vega-hml',
};

type Settings = { environments?: Environment[]; rules?: Rules };

// A mesma ordem da API: por nome, nas regras do português.
const byName = (a: Environment, b: Environment) => a.name.localeCompare(b.name, 'pt-BR');

const notFound = (message: string) =>
  HttpResponse.json({ code: 'NOT_FOUND', message }, { status: 404 });

/** Uma API que guarda os cadastros do projeto, anota o que recebeu para gravar e conta leituras. */
export function settingsBackend(initial: Settings = {}) {
  const data = { environments: [], rules: DEFAULT_RULES, ...initial } as Required<Settings>;
  const writes: { method: string; path: string; body: unknown }[] = [];
  const reads = { rules: 0 };
  const noEnvironment = () => notFound('Ambiente não encontrado.');

  async function record(request: Request) {
    const text = await request.text();
    const body: unknown = text ? JSON.parse(text) : null;
    writes.push({ method: request.method, path: new URL(request.url).pathname, body });
    return body;
  }

  server.use(
    http.get(ENVIRONMENTS_URL, () => HttpResponse.json(data.environments)),
    http.post(ENVIRONMENTS_URL, async ({ request }) => {
      const input = (await record(request)) as EnvironmentInput;
      const slug = slugify(input.name);
      const created = { id: `novo-${slug}`, slug, ...input };
      data.environments = [...data.environments, created].sort(byName);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(`${ENVIRONMENTS_URL}/:env`, async ({ request, params }) => {
      const input = (await record(request)) as EnvironmentInput;
      const found = data.environments.find(({ slug }) => slug === params.env);
      if (!found) return noEnvironment();
      const changed = { ...found, ...input };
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
      return HttpResponse.json(data.rules);
    }),
    http.put(RULES_URL, async ({ request }) => {
      data.rules = (await record(request)) as Rules;
      return HttpResponse.json(data.rules);
    }),
  );

  return {
    writes,
    reads,
    /** Muda os cadastros por fora, como se outra pessoa tivesse mexido. */
    set: (next: Settings) => {
      Object.assign(data, next);
    },
  };
}
